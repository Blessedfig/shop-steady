// Supabase Edge Function "shopify-hub": the one address Shopify knows for the public Downtown Stube app. It works out
// which store is asking and passes the call to that store's own database. docs/SHOPIFY-HUB.md has the whole picture.
// It runs in its own small Supabase project and is the only place that holds the public app's secret.
//
//   POST /shopify-hub            from the POS buttons and the page inside Shopify admin, with Shopify's session token:
//        {action:"hub-status"}               is this shop linked, and to which store?
//        {action:"hub-link", code, yes?}     link it with the connect code from the store's app. Without yes it only says
//                                            which store the code is for, so nobody links the wrong one.
//        {action:"hub-renew", force?}        hand the store fresh access if what it has stopped working. The page asks each
//                                            time it opens. force: always (the owner just allowed one more permission)
//        anything else                       passed to that store's pos-api, and its answer passed back
//   POST /shopify-hub/webhooks   Shopify's own messages: app removed, and the three privacy requests every public app
//                                must answer. Signed by Shopify; a bad signature gets 401.
//   POST /shopify-hub/store      from a store's own functions, with that store's key: a connect code, or an access renewal
//   POST /shopify-hub/billing    from our own billing (its key: HUB_BILLING_KEY): {code} -> which shop that store linked
//   POST /shopify-hub/tick       the timer: hand over messages a store could not take earlier
// Secrets: HUB_SHOPIFY_CLIENT_ID, HUB_SHOPIFY_CLIENT_SECRET, and HUB_BILLING_KEY once Shopify charges stores. "Verify JWT" must be OFF; every path checks its own caller.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const enc = new TextEncoder(), dec = new TextDecoder();
const SHOP_RE = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;
const TOPICS: Record<string, string> = { "app/uninstalled": "uninstalled", "customers/data_request": "data", "customers/redact": "erase", "shop/redact": "shop" };
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 letters nobody mixes up: no 0/O, no 1/I
const MAX = 200000;

function sameText(a: string, b: string) { // constant-time compare
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const hmacKey = (secret: string, use: "sign" | "verify") => crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [use]);
const b64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const hash = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))).map((b) => b.toString(16).padStart(2, "0")).join("");

// Shopify's session token: signed with our app's secret, for our app, for one shop, good for a minute.
async function session(token: string, secret: string, clientId: string): Promise<{ shop: string; sub: string } | null> {
  const p = token.split(".");
  if (p.length !== 3) return null;
  try {
    if (JSON.parse(dec.decode(b64u(p[0]))).alg !== "HS256") return null;
    if (!(await crypto.subtle.verify("HMAC", await hmacKey(secret, "verify"), b64u(p[2]), enc.encode(p[0] + "." + p[1])))) return null;
    const c = JSON.parse(dec.decode(b64u(p[1]))), now = Math.floor(Date.now() / 1000);
    if (!(c.exp > now - 5) || (c.nbf && c.nbf > now + 5) || c.aud !== clientId) return null;
    const shop = String(c.dest ?? "").replace(/^https:\/\//, "").replace(/\/.*$/, "");
    return SHOP_RE.test(shop) ? { shop, sub: String(c.sub ?? "") } : null;
  } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const clientId = Deno.env.get("HUB_SHOPIFY_CLIENT_ID"), secret = Deno.env.get("HUB_SHOPIFY_CLIENT_SECRET");
  if (!clientId || !secret) return json({ error: "not-configured" }, 503);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const path = new URL(req.url).pathname.replace(/\/+$/, "").split("/shopify-hub").pop() || "/";
  const raw = await req.text();
  if (raw.length > MAX) return json({ error: "too-big" }, 413);

  // deno-lint-ignore no-explicit-any
  type Row = any;
  const shopRow = async (shop: string): Promise<Row> => (await db.from("hub_shops").select("*").eq("shop", shop).maybeSingle()).data;
  const storeRow = async (ref: string): Promise<Row> => (await db.from("hub_stores").select("*").eq("ref", ref).maybeSingle()).data;
  // A store's address is built from its project id, never taken from a message.
  const toStore = (st: Row, fn: string, headers: Record<string, string>, body: string, ms: number) =>
    fetch(`https://${st.ref}.supabase.co/functions/v1/${fn}`, { method: "POST", headers: { "Content-Type": "application/json", "x-hub-key": st.key, ...headers }, body, signal: AbortSignal.timeout(ms) });
  const tell = async (st: Row, body: Record<string, unknown>) => {
    try { const r = await toStore(st, "shopify-link", {}, JSON.stringify(body), 25000); let j: Row = {}; try { j = await r.json(); } catch { /* no body */ } return { ok: r.ok && !j.error, error: String(j.error ?? r.status), skip: j.skip === true }; }
    catch { return { ok: false, error: "no-answer", skip: false }; }
  };
  // deno-lint-ignore no-explicit-any
  const askShopify = async (shop: string, body: Record<string, string>): Promise<any> => {
    try {
      const r = await fetch(`https://${shop}/admin/oauth/access_token`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ client_id: clientId, client_secret: secret, ...body }), signal: AbortSignal.timeout(15000) });
      const j = await r.json();
      return r.ok && j.access_token ? j : { error: j.error ?? String(r.status) };
    } catch { return { error: "no-answer" }; }
  };

  // ---------- Shopify's own messages ----------
  if (path === "/webhooks") {
    const sig = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret, "sign"), enc.encode(raw)))));
    if (!sameText(sig, req.headers.get("x-shopify-hmac-sha256") ?? "")) return json({ error: "bad-signature" }, 401);
    const topic = (req.headers.get("x-shopify-topic") ?? "").toLowerCase(), shop = (req.headers.get("x-shopify-shop-domain") ?? "").toLowerCase();
    if (!TOPICS[topic] || !SHOP_RE.test(shop)) return json({ ok: true }); // signed, but nothing we act on
    let payload: Row; try { payload = JSON.parse(raw); } catch { return json({ error: "bad-json" }, 400); }
    const at = new Date(req.headers.get("x-shopify-triggered-at") ?? ""), triggered = isNaN(at.getTime()) ? new Date() : at;
    const id = (req.headers.get("x-shopify-webhook-id") ?? "").slice(0, 100) || await hash(topic + shop + raw);
    // Saved first, so Shopify hears "got it" quickly and nothing is lost if the store is down.
    const { error } = await db.from("hub_events").insert({ id, topic, shop, payload: topic === "app/uninstalled" ? null : payload, triggered_at: triggered.toISOString() });
    if (error) return error.code === "23505" ? json({ ok: true }) : json({ error: "try-again" }, 500);
    const work = handle({ id, topic, shop, payload, triggered_at: triggered.toISOString(), tries: 0 }).catch(() => {}); // the timer tries again
    const rt = (globalThis as Row).EdgeRuntime;
    if (rt?.waitUntil) rt.waitUntil(work); else await work;
    return json({ ok: true });
  }

  async function handle(ev: Row): Promise<boolean> {
    const done = async (note: string) => { await db.from("hub_events").update({ done_at: new Date().toISOString(), payload: null, note, tries: ev.tries + 1 }).eq("id", ev.id); return true; };
    const row = await shopRow(ev.shop);
    if (!row) return done("shop not linked: nothing held");
    const removing = ev.topic === "app/uninstalled" || ev.topic === "shop/redact";
    // A late "removed" message must not undo a shop that has installed the app again since.
    if (removing && !row.uninstalled_at && new Date(row.linked_at) > new Date(ev.triggered_at)) return done("installed again since: nothing to do");
    if (ev.topic === "shop/redact" && !row.uninstalled_at) return done("the app is still installed: nothing to do");
    const st = await storeRow(row.ref);
    if (ev.topic === "app/uninstalled") await db.from("hub_shops").update({ uninstalled_at: ev.triggered_at }).eq("shop", ev.shop);
    const c = ev.payload?.customer ?? {};
    const r = await tell(st, { do: TOPICS[ev.topic], id: ev.id, shop: ev.shop, at: ev.triggered_at,
      ...(removing ? {} : { customer: { id: c.id ?? null, email: c.email ?? "", phone: c.phone ?? "" }, orders: ev.payload?.orders_requested ?? ev.payload?.orders_to_redact ?? [] }) });
    if (!r.ok) { await db.from("hub_events").update({ tries: ev.tries + 1, note: r.error.slice(0, 200) }).eq("id", ev.id); return false; }
    if (ev.topic === "shop/redact") await db.from("hub_shops").delete().eq("shop", ev.shop);
    return done("handled by the store");
  }

  let body: Row; try { body = JSON.parse(raw || "{}"); } catch { return json({ error: "bad-json" }, 400); }
  if (!body || typeof body !== "object") return json({ error: "bad-json" }, 400);

  if (path === "/tick") {
    const { data: h } = await db.from("hub_home").select("key").eq("id", 1).maybeSingle();
    if (!h?.key || !sameText(req.headers.get("x-tick-key") ?? "", h.key)) return json({ error: "bad-key" }, 401);
    const { data: wait } = await db.from("hub_events").select("*").is("done_at", null).order("got_at").limit(20);
    let n = 0; for (const ev of wait ?? []) if (await handle(ev)) n++;
    return json({ waiting: (wait ?? []).length, done: n });
  }

  // ---------- our own billing ----------
  // The shop's id comes from Shopify through the hub, never from a store, so no store can claim another shop's plan.
  if (path === "/billing") {
    const key = Deno.env.get("HUB_BILLING_KEY") ?? "";
    if (key.length < 32) return json({ error: "not-configured" }, 503);
    if (!sameText(req.headers.get("x-billing-key") ?? "", key)) return json({ error: "bad-key" }, 401);
    const { data: st, error } = await db.from("hub_stores").select("*").eq("code", String(body.code ?? "")).maybeSingle();
    const got = st ? await db.from("hub_shops").select("*").eq("ref", st.ref).maybeSingle() : { data: null, error: null };
    if (error || got.error) return json({ error: "try-again" }, 500);
    if (!got.data) return json({ linked: false });
    return json({ linked: !st.stopped && !got.data.uninstalled_at, shop: got.data.shop, shop_id: got.data.shop_id ?? null });
  }

  // ---------- a store's own functions ----------
  if (path === "/store") {
    const st = await storeRow(String(req.headers.get("x-store") ?? ""));
    if (!st || st.stopped || !sameText(req.headers.get("x-hub-key") ?? "", st.key)) return json({ error: "bad-key" }, 401);
    if (body.action === "code") {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(8))).map((x) => ALPHA[x % 32]).join("");
      await db.from("hub_codes").delete().eq("ref", st.ref); // a new code replaces the last one
      const { error } = await db.from("hub_codes").insert({ hash: await hash(code), ref: st.ref, expires_at: new Date(Date.now() + 15 * 60000).toISOString() });
      return error ? json({ error: "try-again" }, 500) : json({ code: code.slice(0, 4) + "-" + code.slice(4), minutes: 15 });
    }
    if (body.action === "refresh") {
      const { data: row } = await db.from("hub_shops").select("*").eq("ref", st.ref).maybeSingle();
      if (!row || row.uninstalled_at || row.shop !== body.shop) return json({ error: "not-linked" }, 409);
      const t = await askShopify(row.shop, { grant_type: "refresh_token", refresh_token: String(body.refresh_token ?? "") });
      return t.error ? json({ error: "shopify-" + String(t.error).slice(0, 60) }, 502) : json(t);
    }
    return json({ error: "action" }, 400);
  }
  if (path !== "/") return json({ error: "not-found" }, 404);

  // ---------- the POS buttons and the page inside Shopify admin ----------
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const who = await session(token, secret, clientId);
  if (!who) return json({ error: "signin" }, 401);
  const row = await shopRow(who.shop), st = row ? await storeRow(row.ref) : null, on = !!st && !st.stopped && !row.uninstalled_at;

  const keepId = async (access: string) => { // only billing needs it, so a miss doesn't stop anything; the page asks again next time
    try {
      const r = await fetch(`https://${who.shop}/admin/api/2026-10/graphql.json`, { method: "POST", headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": access }, body: JSON.stringify({ query: "{ shop { id } }" }), signal: AbortSignal.timeout(8000) });
      const id = String((await r.json())?.data?.shop?.id ?? "");
      if (/^gid:\/\/shopify\/Shop\/\d+$/.test(id)) await db.from("hub_shops").update({ shop_id: id }).eq("shop", who.shop);
    } catch { /* next time */ }
  };
  // Swap this person's session for the store's own lasting access and hand it to that store. The hub keeps no copy.
  const deliver = async (store: Row, force: boolean) => {
    const wrong = (e: string) => e === "other-shop" ? "store-taken" : e === "busy" ? "busy" : "store-down";
    let h = await tell(store, { do: "hold", shop: who.shop, force });
    for (let i = 0; i < 3 && h.error === "busy"; i++) { await new Promise((r) => setTimeout(r, 700)); h = await tell(store, { do: "hold", shop: who.shop, force }); }
    if (!h.ok) return wrong(h.error);
    if (h.skip) return "";
    const t = await askShopify(who.shop, { grant_type: "urn:ietf:params:oauth:grant-type:token-exchange", subject_token: token, subject_token_type: "urn:ietf:params:oauth:token-type:id_token",
      requested_token_type: "urn:shopify:params:oauth:token-type:offline-access-token", expiring: "1" });
    if (t.error) { await tell(store, { do: "release", shop: who.shop }); return "token-failed"; }
    const r = await tell(store, { do: "connect", shop: who.shop, token: t });
    if (r.ok) await keepId(t.access_token);
    return r.ok ? "" : wrong(r.error);
  };

  if (body.action === "hub-status") return json({ linked: on, store: on ? st.name : "", code: on ? st.code : "", again: !on && st && !st.stopped ? st.name : "" });
  if (body.action === "hub-renew") {
    if (!on) return json({ error: "not-linked" }, 409);
    const e = await deliver(st, body.force === true || !row.shop_id);
    return e ? json({ error: e }, 502) : json({ ok: true });
  }
  if (body.action === "hub-link") {
    if (on) return json({ linked: true, store: st.name, code: st.code });
    let to = st && !st.stopped ? st : null, codeHash = "";
    if (!to || body.code) { // the app was here before and came back: same shop, same store, no code needed
      const since = new Date(Date.now() - 15 * 60000).toISOString();
      const { count } = await db.from("hub_tries").select("id", { count: "exact", head: true }).eq("shop", who.shop).gte("at", since);
      if ((count ?? 0) >= 8) return json({ error: "slow-down" }, 429);
      codeHash = await hash(String(body.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, ""));
      const { data: c } = await db.from("hub_codes").select("*").eq("hash", codeHash).gt("expires_at", new Date().toISOString()).maybeSingle();
      to = c ? await storeRow(c.ref) : null;
      if (!to || to.stopped) { await db.from("hub_tries").insert({ shop: who.shop }); return json({ error: "bad-code" }, 400); }
      if (row && row.ref !== to.ref) return json({ error: "shop-taken" }, 409); // its old store still holds this shop's data
      const { data: other } = await db.from("hub_shops").select("shop").eq("ref", to.ref).maybeSingle();
      if (other && other.shop !== who.shop) return json({ error: "store-taken" }, 409);
    }
    if (body.yes !== true) return json({ confirm: to.name });
    if (codeHash) { // one use, even if two people press at once
      const { data: used } = await db.from("hub_codes").delete().eq("hash", codeHash).select("ref");
      if (!used?.length) return json({ error: "bad-code" }, 400);
    }
    const { error } = await db.from("hub_shops").upsert({ shop: who.shop, ref: to.ref, linked_at: new Date().toISOString(), uninstalled_at: null });
    if (error) return json({ error: "store-taken" }, 409);
    const e = await deliver(to, true);
    if (e) { // not linked after all: put it back as it was
      if (row) await db.from("hub_shops").update({ linked_at: row.linked_at, uninstalled_at: row.uninstalled_at }).eq("shop", who.shop); else await db.from("hub_shops").delete().eq("shop", who.shop);
      return json({ error: e }, 502);
    }
    return json({ linked: true, store: to.name, code: to.code });
  }

  if (!on) return json({ error: "not-linked" }, 409);
  try {
    const r = await toStore(st, "pos-api", { "x-hub-shop": who.shop, "x-hub-staff": who.sub.replace(/[^\w-]/g, "").slice(0, 30) }, raw, 30000);
    return new Response(await r.text(), { status: r.status, headers: { ...cors, "Content-Type": "application/json" } });
  } catch { return json({ error: "store-down" }, 502); }
});
