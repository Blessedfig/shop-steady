// Supabase Edge Function "billing": how a store pays for the app. One flat monthly fee per store, never per person.
// It runs in ONE project (window.STUBE_BILLING in app/config.js) and serves every store; docs/BILLING.md has the setup.
//   status    anyone signed in to a store: is the app open or paused? The owner also gets the dates and amounts.
//   checkout  owner: a Stripe page to start paying. Days left in the free trial are kept.
//   portal    owner: a Stripe page to change the card, see receipts or cancel.
//   stores    home store's owner: every store and where it stands.
//   set       home store's owner: a longer trial, or who bills a store (stripe, shopify, free).
//   A call with a "stripe-signature" header is Stripe telling us something changed.
// Who is asking: the app sends the store code and that person's sign-in. The store's address comes from our own list
// (app/stores/<code>.json), never from the caller, and the store's own database says who they are and their role.
// What Stripe says is read back from Stripe each time, so late, repeated or out-of-order messages can't do harm.
// The price lives in Stripe (lookup key below), set with tools/stripe-setup.mjs. Until there is a key and a price, this
// answers {on:false} and the app stays free.
// Secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET; optional STRIPE_TAX=on once Stripe Tax is set up.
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
};

const key = env("STRIPE_SECRET_KEY");
const stripe = key ? new Stripe(key, { httpClient: Stripe.createFetchHttpClient(), maxNetworkRetries: 1 }) : null;
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const must = <T>(r: { data: T; error: { message: string } | null }): T => { if (r.error) throw new Error(r.error.message); return r.data; };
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
const price = () => keep("price", async () => (await stripe!.prices.list({ lookup_keys: [PRICE], active: true, limit: 1 })).data[0] ?? null);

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
  if (r.billed_by !== "stripe") return { state: r.billed_by, paused: false, pause_on: null };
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

async function ownerView(r: Row) {
  const p = (await price())!, st = standing(r);
  let next: number | null = null; // with any discount and tax, straight from Stripe
  if (st.state === "paid" && r.subscription) {
    try { next = (await stripe!.invoices.createPreview({ subscription: r.subscription })).amount_due; } catch (e) { console.error("preview", (e as Error).message); }
  }
  return { on: true, test: key.includes("_test_"), ...st, trial_ends: r.trial_ends, renews_at: r.renews_at, cancel_at: r.cancel_at, ended_at: r.ended_at,
    amount: p.unit_amount, currency: p.currency, next_amount: next, first_charge: iso(firstCharge(r)), restart: r.status === "canceled" };
}

// ---------- Stripe pages ----------
async function checkout(r: Row, email: string) {
  const p = (await price())!;
  if (!r.customer) {
    const c = await stripe!.customers.create({ email, metadata: { store: r.code } }, { idempotencyKey: `store-${r.code}-${email}` });
    r = await save(r, { customer: c.id });
  }
  // One open payment page at a time, so two tabs can't start two plans.
  const open = await stripe!.checkout.sessions.list({ customer: r.customer!, status: "open", limit: 20 });
  for (const s of open.data) await stripe!.checkout.sessions.expire(s.id);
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
  if (r) await sync(r);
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
    if (!stripe || !(await price())) return json({ on: false });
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
          // Marking a store free doesn't stop Stripe charging it. Cancel there first.
          if (b.billed_by !== "stripe" && !["canceled", null].includes((await sync(r)).status)) return json({ error: "cancel-first" }, 409);
          v.billed_by = b.billed_by;
        }
        if (b.trial_days !== undefined) {
          if (!Number.isInteger(b.trial_days) || b.trial_days < 1 || b.trial_days > 90) return json({ error: "bad-input" }, 400);
          v.trial_ends = new Date(Math.max(Date.now(), ms(r.trial_ends)) + b.trial_days * DAY).toISOString();
        }
        if (!Object.keys(v).length) return json({ error: "bad-input" }, 400);
        must(await db.from("store_billing").update(v).eq("code", r.code));
      } else if (b.action !== "stores") return json({ error: "bad-action" }, 400);
      const p = (await price())!, rows: Row[] = must(await db.from("store_billing").select("*").order("code")) ?? [];
      return json({ on: true, test: key.includes("_test_"), amount: p.unit_amount, currency: p.currency,
        stores: rows.map((r) => ({ code: r.code, billed_by: r.billed_by, trial_ends: r.trial_ends, renews_at: r.renews_at, cancel_at: r.cancel_at, ...standing(r) })) });
    }

    let r = await rowOf(code);
    if (!r && owner) r = await firstRow(code);
    if (!r) return json({ on: true, paused: false }); // the owner hasn't opened the app yet: no trial running
    // Look at Stripe again when the owner is on the billing screen, twice a day in case a message got lost, and always before pausing.
    if (r.customer && (b.fresh || b.action !== "status" || Date.now() - ms(r.synced_at) > DAY / 2 || standing(r).paused)) r = await sync(r);

    if (b.action === "status") return json(owner ? await ownerView(r) : { on: true, paused: standing(r).paused });
    if (!owner) return json({ error: "owner-only" }, 403);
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
