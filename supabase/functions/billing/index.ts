// Supabase Edge Function "billing": how a store pays for the app. One flat monthly fee per store, never per person.
// It runs in ONE project (window.STUBE_BILLING in app/config.js) and serves every store; docs/BILLING.md has the setup.
//   status    anyone signed in to a store: is the app open or paused? The owner also gets the dates and amounts.
//   checkout  owner: the page to start paying, Stripe's or Shopify's. With Stripe, days left in the free trial are kept.
//   portal    owner: a Stripe page to change the card, see receipts or cancel.
//   cancel    owner of a store Shopify bills: stop at the end of the days paid for.
//   stores    home store's owner: every store and where it stands.
//   set       home store's owner: a longer trial, or who bills a store (stripe, shopify, free).
//   A call with a "stripe-signature" header is Stripe telling us something changed.
// Who is asking: the app sends the store code and that person's sign-in. The store's address comes from our own list
// (app/stores/<code>.json), never from the caller, and the store's own database says who they are and their role.
// What Stripe says is read back from Stripe each time, so late, repeated or out-of-order messages can't do harm.
// The price lives in Stripe (lookup key below), set with tools/stripe-setup.mjs. Until there is a key and a price, this
// answers {on:false} and the app stays free.
// Stores marked "shopify" pay on their Shopify bill instead (Shopify App Pricing). Shopify runs the plan page and the charge.
// We ask two places: our own shopify-hub which shop the store linked, never the store itself, or it could name a shop that
// pays; then Shopify's Partner API whether that shop has our plan. Off until all six SHOP settings below are saved.
// Secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET; optional STRIPE_TAX=on once Stripe Tax is set up.
// For Shopify: SHOPIFY_PARTNER_ID, SHOPIFY_PARTNER_TOKEN, SHOPIFY_APP_ID (numbers), SHOPIFY_APP_HANDLE, HUB_URL, HUB_BILLING_KEY;
// optional SHOPIFY_PLAN, the plan's handle, if it isn't "downtown-stube".
// "Verify JWT" must be OFF: sign-ins come from other stores' projects, and Stripe has none. This code checks both.
import Stripe from "npm:stripe@23.4.0";
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string) => Deno.env.get(k) ?? "";
const ORIGIN = env("ALLOWED_ORIGIN") || "https://blessedfig.github.io";
const APP = (env("APP_BASE") || "https://blessedfig.github.io/shop-steady/app/").replace(/\/?$/, "/");
const PRICE = "stube_store_monthly";
const DAY = 86400000;
const TRIAL_GRACE = 7;   // days the app stays open after a trial ends with no plan
const UNPAID_GRACE = 14; // days it stays open after a payment fails
const CODE = /^[a-z0-9][a-z0-9-]{2,23}$/;

const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

type Row = {
  code: string; billed_by: string; trial_ends: string; customer: string | null; subscription: string | null; status: string | null; renews_at: string | null;
  cancel_at: string | null; ended_at: string | null; unpaid_since: string | null; synced_at: string | null;
  shop: string | null; shop_id: string | null;
};

const key = env("STRIPE_SECRET_KEY");
const stripe = key ? new Stripe(key, { httpClient: Stripe.createFetchHttpClient(), maxNetworkRetries: 1 }) : null;
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const must = <T>(r: { data: T; error: { message: string } | null }): T => { if (r.error) throw new Error(r.error.message); return r.data; };
const SHOP = { org: env("SHOPIFY_PARTNER_ID"), token: env("SHOPIFY_PARTNER_TOKEN"), app: env("SHOPIFY_APP_ID"), handle: env("SHOPIFY_APP_HANDLE"), hub: env("HUB_URL"), hubKey: env("HUB_BILLING_KEY") };
const shopOn = Object.values(SHOP).every(Boolean);
const SHOP_PLAN = env("SHOPIFY_PLAN") || "downtown-stube";
const byShopify = (r: Row) => shopOn && r.billed_by === "shopify";
const iso = (s: number | null | undefined) => s ? new Date(s * 1000).toISOString() : null;
const ms = (t: string | null) => t ? Date.parse(t) : 0;

// Kept for 10 minutes: the price, the portal settings and store addresses change rarely.
const kept = new Map<string, { at: number; v: unknown }>();
async function keep<T>(k: string, get: () => Promise<T | null>): Promise<T | null> {
  const c = kept.get(k);
  if (c && Date.now() - c.at < 600000) return c.v as T;
  const v = await get();
  if (v) kept.set(k, { at: Date.now(), v });
  return v;
}
const price = () => !stripe ? null : keep("price", async () => (await stripe.prices.list({ lookup_keys: [PRICE], active: true, limit: 1 })).data[0] ?? null);

// ---------- who is asking ----------
async function storeOf(code: string): Promise<{ url: string; key: string } | null> {
  if (code === "home") return { url: env("SUPABASE_URL"), key: env("SUPABASE_ANON_KEY") };
  if (!CODE.test(code)) return null;
  return await keep("store:" + code, async () => {
    const r = await fetch(APP + "stores/" + code + ".json");
    if (r.status === 404) return null;
    if (!r.ok) throw new Error("store list answered " + r.status);
    const s = await r.json();
    return s.code === code && /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(s.url) && s.url !== env("SUPABASE_URL") ? { url: s.url, key: s.key } : null;
  });
}
async function whoIs(store: { url: string; key: string }, auth: string): Promise<{ email: string; role: string } | null> {
  const headers = { apikey: store.key, Authorization: auth, "Content-Type": "application/json" };
  const u = await fetch(store.url + "/auth/v1/user", { headers });
  if (u.status >= 500) throw new Error("sign-in check answered " + u.status);
  const email = u.ok ? (await u.json()).email : "";
  if (!email) return null;
  const r = await fetch(store.url + "/rest/v1/rpc/my_role", { method: "POST", headers, body: "{}" });
  if (!r.ok) throw new Error("role check answered " + r.status);
  const role = await r.json();
  return role ? { email, role } : null;
}

// ---------- where a store stands ----------
function standing(r: Row, now = Date.now()) {
  if (r.billed_by !== "stripe" && !byShopify(r)) return { state: r.billed_by, paused: false, pause_on: null };
  if (r.status === "active" || r.status === "trialing") return { state: r.cancel_at ? "ending" : "paid", paused: false, pause_on: null };
  let state: string, stop: number;
  if (r.unpaid_since) { state = "unpaid"; stop = ms(r.unpaid_since) + UNPAID_GRACE * DAY; }
  else if (r.status === "canceled") { state = "ended"; stop = Math.max(ms(r.ended_at), ms(r.trial_ends)); }
  else { state = now < ms(r.trial_ends) ? "trial" : "trial-over"; stop = ms(r.trial_ends) + TRIAL_GRACE * DAY; }
  return { state, paused: now >= stop, pause_on: new Date(stop).toISOString() };
}

// Reads the store's subscription from Stripe and saves it.
async function sync(r: Row): Promise<Row> {
  if (!stripe || !r.customer) return r;
  let subs: Stripe.Subscription[];
  try { subs = (await stripe.subscriptions.list({ customer: r.customer, status: "all", limit: 100 })).data; }
  catch (e) { // the customer belongs to another mode (test, then live) or was deleted: start clean
    if ((e as { code?: string }).code !== "resource_missing") throw e;
    return await save(r, { customer: null, subscription: null, status: null, renews_at: null, cancel_at: null, ended_at: null, unpaid_since: null });
  }
  // A checkout nobody finished ("incomplete") isn't a plan. The best one counts; among equals, the newest.
  const rank = ["active", "trialing", "past_due", "unpaid", "canceled"];
  const s = subs.filter((x) => rank.includes(x.status)).sort((a, b) => rank.indexOf(a.status) - rank.indexOf(b.status) || b.created - a.created)[0];
  const end = s?.items.data[0]?.current_period_end ?? null;
  const behind = s?.status === "past_due" || s?.status === "unpaid";
  return await save(r, {
    subscription: s?.id ?? null, status: s?.status ?? null,
    renews_at: s && s.status !== "canceled" ? iso(end) : null,
    cancel_at: s && s.status !== "canceled" ? iso(s.cancel_at ?? (s.cancel_at_period_end ? end : null)) : null,
    ended_at: iso(s?.ended_at),
    // Kept when Stripe gives up and cancels, so the store still gets its full grace days.
    unpaid_since: behind ? r.unpaid_since ?? new Date().toISOString() : s?.status === "canceled" ? r.unpaid_since : null,
  });
}
// ---------- Shopify ----------
// deno-lint-ignore no-explicit-any
async function partner(query: string, variables: Record<string, unknown>): Promise<any> {
  const r = await fetch(`https://partners.shopify.com/${SHOP.org}/api/2026-10/graphql.json`, { method: "POST", headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": SHOP.token },
    body: JSON.stringify({ query, variables: { app: "gid://shopify/App/" + SHOP.app, ...variables } }), signal: AbortSignal.timeout(10000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.errors || !j.data) throw new Error("Shopify answered " + r.status + " " + JSON.stringify(j.errors ?? "").slice(0, 200));
  return j.data;
}
// Which shop this store linked, from the hub. The hub forgets a shop about 48 hours after the app is removed, but the paid
// days run on, so we keep the last one until the plan is over (syncShop then drops it).
async function linkedShop(r: Row): Promise<{ linked: boolean; known: boolean; shop: string | null; shop_id: string | null }> {
  const a = await fetch(SHOP.hub.replace(/\/$/, "") + "/functions/v1/shopify-hub/billing", { method: "POST", headers: { "Content-Type": "application/json", "x-billing-key": SHOP.hubKey }, body: JSON.stringify({ code: r.code }), signal: AbortSignal.timeout(10000) });
  if (!a.ok) throw new Error("the Shopify hub answered " + a.status);
  const j = await a.json();
  if (!j.shop) return { linked: false, known: false, shop: r.shop, shop_id: r.shop_id };
  if (!j.shop_id && j.shop === r.shop) j.shop_id = r.shop_id;
  if (!j.shop_id) throw new Error("the Shopify hub doesn't have this shop's id yet"); // not the same as "no plan"
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(j.shop) || !/^gid:\/\/shopify\/Shop\/\d+$/.test(j.shop_id)) throw new Error("the Shopify hub sent a shop that isn't one");
  return { linked: j.linked === true, known: true, shop: j.shop, shop_id: j.shop_id };
}
// Reads the store's plan from Shopify and saves it. Shopify says to trust only activeSubscription: the plan paid for now.
async function syncShop(r: Row): Promise<Row & { linked: boolean; cents?: number }> {
  const { linked, known, ...at } = await linkedShop(r);
  const s = at.shop_id ? (await partner(`query($app: ID!, $shop: ID!) { activeSubscription(appId: $app, shopId: $shop) { cancelAtEndOfCycle trialEndsAt currentBillingCycle { endTime }
    items { handle price { ... on FlatRatePrice { amount } } } pendingUpdate { items { handle } } } }`, { shop: at.shop_id })).activeSubscription : null;
  type Item = { handle: string; price?: { amount?: string } };
  const ours = (l: Item[] | undefined) => (l ?? []).find((i) => i.handle === SHOP_PLAN), item = ours(s?.items), live = r.status === "active";
  if (item) {
    const end = s.trialEndsAt ?? s.currentBillingCycle?.endTime ?? null, ends = s.cancelAtEndOfCycle || (s.pendingUpdate && !ours(s.pendingUpdate.items));
    const saved = await save(r, { ...at, status: "active", renews_at: end, cancel_at: ends ? end : null, ended_at: null, unpaid_since: null });
    return { ...saved, linked, cents: Math.round(Number(item.price?.amount ?? NaN) * 100) };
  }
  const rest = known ? at : { shop: null, shop_id: null };
  if (!live) return { ...await save(r, rest), linked };
  // It had a plan and now it doesn't. If the owner canceled, that is the end. If not, Shopify may have frozen it over an
  // unpaid Shopify bill, so the store gets the same days to fix it as after a failed card.
  const now = new Date().toISOString();
  return { ...await save(r, { ...rest, status: "canceled", renews_at: null, cancel_at: null, ended_at: r.cancel_at ?? now, unpaid_since: r.cancel_at ? null : now }), linked };
}
const planPage = (r: Row) => `https://admin.shopify.com/store/${r.shop!.replace(".myshopify.com", "")}/charges/${SHOP.handle}/pricing_plans`;
async function cancelShop(r: Row) {
  const d = await partner(`mutation($app: ID!, $shop: ID!) { appSubscriptionCancel(appId: $app, shopId: $shop, prorate: false, skipFinalUsageCharge: false, deferCancellation: true) { userErrors { message } } }`, { shop: r.shop_id });
  const e = d.appSubscriptionCancel?.userErrors ?? [];
  if (e.length) throw new Error("Shopify wouldn't cancel: " + e[0].message);
}
const refresh = (r: Row): Promise<Row> => byShopify(r) ? syncShop(r) : sync(r);

async function save(r: Row, v: Partial<Row>): Promise<Row> {
  const next = { ...v, synced_at: new Date().toISOString() };
  must(await db.from("store_billing").update(next).eq("code", r.code));
  return { ...r, ...next };
}
const rowOf = async (code: string): Promise<Row | null> => must(await db.from("store_billing").select("*").eq("code", code).maybeSingle());
async function firstRow(code: string): Promise<Row> {
  must(await db.from("store_billing").upsert({ code }, { onConflict: "code", ignoreDuplicates: true }));
  return (await rowOf(code))!;
}
// Stripe won't start a subscription trial that ends within 48 hours, so by then the first charge is today.
const firstCharge = (r: Row) => !r.status && ms(r.trial_ends) - Date.now() > 49 * 3600000 ? Math.floor(ms(r.trial_ends) / 1000) : null;

async function ownerView(r: Row & { linked?: boolean; cents?: number }) {
  if (byShopify(r)) return { on: true, via: "shopify", test: r.cents === 0, ...standing(r), trial_ends: r.trial_ends, renews_at: r.renews_at, cancel_at: r.cancel_at, ended_at: r.ended_at, amount: r.cents ?? null, currency: "usd", linked: r.linked, restart: r.status === "canceled" };
  const p = (await price())!, st = standing(r);
  let next: number | null = null; // with any discount and tax, straight from Stripe
  if (st.state === "paid" && r.subscription) {
    try { next = (await stripe!.invoices.createPreview({ subscription: r.subscription })).amount_due; } catch (e) { console.error("preview", (e as Error).message); }
  }
  return { on: true, test: key.includes("_test_"), ...st, trial_ends: r.trial_ends, renews_at: r.renews_at, cancel_at: r.cancel_at, ended_at: r.ended_at,
    amount: p.unit_amount, currency: p.currency, next_amount: next, first_charge: iso(firstCharge(r)), restart: r.status === "canceled" };
}

// ---------- Stripe pages ----------
async function closePages(r: Row) {
  const open = await stripe!.checkout.sessions.list({ customer: r.customer!, status: "open", limit: 20 });
  for (const s of open.data) await stripe!.checkout.sessions.expire(s.id);
}
async function checkout(r: Row, email: string) {
  const p = (await price())!;
  if (!r.customer) {
    const c = await stripe!.customers.create({ email, metadata: { store: r.code } }, { idempotencyKey: `store-${r.code}-${email}` });
    r = await save(r, { customer: c.id });
  }
  await closePages(r); // one open payment page at a time, so two tabs can't start two plans
  const back = `${APP}?store=${r.code}#/billing`, first = firstCharge(r), tax = env("STRIPE_TAX") === "on";
  const s = await stripe!.checkout.sessions.create({
    mode: "subscription", customer: r.customer!, client_reference_id: r.code, line_items: [{ price: p.id, quantity: 1 }],
    subscription_data: { metadata: { store: r.code }, ...(first ? { trial_end: first } : {}) },
    allow_promotion_codes: true, success_url: back + "/paid", cancel_url: back,
    ...(tax ? { automatic_tax: { enabled: true }, customer_update: { address: "auto", name: "auto" } } : {}),
  });
  return s.url;
}
async function portal(r: Row) {
  const conf = await keep("portal", async () => (await stripe!.billingPortal.configurations.list({ active: true, limit: 100 })).data.find((c) => c.metadata?.app === "stube") ?? null);
  return (await stripe!.billingPortal.sessions.create({ customer: r.customer!, return_url: `${APP}?store=${r.code}#/billing`, ...(conf ? { configuration: conf.id } : {}) })).url;
}

// ---------- Stripe calling us ----------
async function hook(req: Request, sig: string) {
  const secret = env("STRIPE_WEBHOOK_SECRET");
  if (!stripe || !secret) return json({ error: "not-configured" }, 503);
  let ev: Stripe.Event;
  try { ev = await stripe.webhooks.constructEventAsync(await req.text(), sig, secret, undefined, Stripe.createSubtleCryptoProvider()); }
  catch { return json({ error: "bad-signature" }, 400); }
  const c = (ev.data.object as { customer?: string | { id: string } | null }).customer, id = typeof c === "string" ? c : c?.id;
  if (!id) return json({ ok: true });
  const r: Row | null = must(await db.from("store_billing").select("*").eq("customer", id).maybeSingle());
  if (r && r.billed_by !== "shopify") await sync(r); // Stripe has no say over a store Shopify bills
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const sig = req.headers.get("stripe-signature");
    if (sig) return await hook(req, sig); // an error answers 500 and Stripe tries again

    // deno-lint-ignore no-explicit-any
    const b: any = await req.json().catch(() => ({}));
    const stripeOn = !!(await price());
    if (!stripeOn && !shopOn) return json({ on: false });
    const code = String(b.store ?? ""), store = await storeOf(code);
    if (!store) return json({ error: "no-store" }, 404);
    const me = await whoIs(store, req.headers.get("Authorization") ?? "");
    if (!me) return json({ error: "signin" }, 401);
    const owner = me.role === "owner";

    if (code === "home") { // the home store never pays; its owner runs the list
      if (b.action === "status") return json({ on: true, state: "home", paused: false });
      if (!owner) return json({ error: "owner-only" }, 403);
      if (b.action === "set") {
        const r = CODE.test(String(b.code)) ? await rowOf(String(b.code)) : null;
        if (!r) return json({ error: "no-store" }, 404);
        const v: Partial<Row> = {};
        if (b.billed_by !== undefined) {
          if (!["stripe", "shopify", "free"].includes(b.billed_by)) return json({ error: "bad-input" }, 400);
          // Changing the word here doesn't stop Stripe or Shopify charging the store. Cancel there first.
          if (b.billed_by !== r.billed_by) {
            if (!["canceled", null].includes((await refresh(r)).status)) return json({ error: "cancel-first" }, 409);
            if (stripe && r.customer) await closePages(r); // or a payment page left open could still start a plan
            // With no Stripe price the trial meant nothing yet, so it starts now.
            if (b.billed_by === "shopify" && shopOn && !stripeOn && !r.status) v.trial_ends = new Date(Date.now() + 14 * DAY).toISOString();
          }
          v.billed_by = b.billed_by;
        }
        if (b.trial_days !== undefined) {
          if (!Number.isInteger(b.trial_days) || b.trial_days < 1 || b.trial_days > 90) return json({ error: "bad-input" }, 400);
          v.trial_ends = new Date(Math.max(Date.now(), ms(r.trial_ends)) + b.trial_days * DAY).toISOString();
        }
        if (!Object.keys(v).length) return json({ error: "bad-input" }, 400);
        must(await db.from("store_billing").update(v).eq("code", r.code));
      } else if (b.action !== "stores") return json({ error: "bad-action" }, 400);
      const p = await price(), rows: Row[] = must(await db.from("store_billing").select("*").order("code")) ?? [];
      return json({ on: true, test: key.includes("_test_"), amount: p?.unit_amount ?? null, currency: p?.currency ?? "usd",
        stores: rows.map((r) => ({ code: r.code, billed_by: r.billed_by, trial_ends: r.trial_ends, renews_at: r.renews_at, cancel_at: r.cancel_at, ...standing(r) })) });
    }

    let r = await rowOf(code);
    if (!r && owner) r = await firstRow(code);
    if (!r) return json({ on: true, paused: false }); // the owner hasn't opened the app yet: no trial running
    if (r.billed_by === "stripe" && !stripeOn) return json({ on: false }); // no way to pay yet, so nothing to pause for
    // Look at Stripe or Shopify again when the owner is on the billing screen, twice a day in case a message got lost, and always before pausing.
    if ((byShopify(r) || r.customer) && (b.fresh || b.action !== "status" || Date.now() - ms(r.synced_at) > DAY / 2 || standing(r).paused)) r = await refresh(r);

    if (b.action === "status") return json(owner ? await ownerView(r) : { on: true, paused: standing(r).paused });
    if (!owner) return json({ error: "owner-only" }, 403);
    if (byShopify(r)) {
      if (!r.shop || !(r as { linked?: boolean }).linked) return json({ error: "link-first" }, 409);
      if (b.action === "checkout") return r.status === "active" && !r.cancel_at ? json({ error: "has-plan" }, 409) : json({ url: planPage(r) });
      if (b.action !== "cancel") return json({ error: "bad-action" }, 400);
      if (r.status !== "active") return json({ error: "no-plan" }, 409);
      if (!r.cancel_at) { await cancelShop(r); r = await syncShop(r); }
      return json(await ownerView(r));
    }
    if (r.billed_by !== "stripe") return json({ error: "billed-elsewhere" }, 409);
    if (b.action === "checkout") {
      if (["active", "trialing", "past_due", "unpaid"].includes(r.status ?? "")) return json({ error: "has-plan" }, 409);
      return json({ url: await checkout(r, me.email) });
    }
    if (b.action === "portal") return r.customer ? json({ url: await portal(r) }) : json({ error: "no-plan" }, 409);
    return json({ error: "bad-action" }, 400);
  } catch (e) {
    console.error("billing", (e as Error).message);
    return json({ error: "try-again" }, 500);
  }
});
