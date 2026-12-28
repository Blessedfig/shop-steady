// Supabase Edge Function "pos-api": the backend for the Downtown Stube buttons inside Shopify POS (and the page inside
// Shopify admin). Christian, Dec 19 2026: a "Customer order" button in Shopify that listens to what the customer asks
// for and "immediately starts researching it": where it can be ordered from, the margin with shipping, the arrival date.
// Plus a stock check that doesn't touch the cart.
//
// Who may call: a Shopify POS or admin extension of OUR app, on the store this app is connected to. Shopify signs a
// session token (a JWT) with the app's secret for every call; we check the signature, that it is for our app (aud) and
// for this store (dest), and that it hasn't expired. No Supabase login is involved: the staff member is already signed
// in to Shopify POS. Shopify's staff id (sub) is kept on saved requests as "POS staff <id>", never a name.
//
// Actions (POST JSON):
//   {action:"quote", text, isbn?, list?, typed?, usedOk?, needBy?}  -> what was asked, the editions found, the shelf
//        count, every way to get it (cost with shipping, margin, arrival, in time?), the recommended one, the price to
//        charge, the deposit, and the read-back words. Read-only.
//   {action:"fast", text, fix?, live?, needBy?, usedOk?, find?}  -> a whole spoken order at once: every book as shelf or order,
//        our cost, where from, arrival, one total and the words to say (app/fastorder.js). Without find it reads only the
//        store's own data; with find it also looks up books the store never carried. Read-only.
//   {action:"saveall", lines, text, name, contact, needBy, agreedBy, said}  -> the books to order from a "fast" answer, one request each.
//   {action:"stock", q}  -> up to 8 matching items: title, price, how many here. Read-only.
//   {action:"save", req:{...quote fields, name, contact, pick, price, deposit, said, declined?, why?}}  -> the request goes on the
//        store's "Order a book" list in the app for the owner's OK (the same list the app's own screen uses).
//   {action:"plan"}  -> which plan this store has and what it unlocks (Free: stock; Special orders $14: track; Pro $29: quote).
//   {action:"track"}  -> open special orders by stage, alarms first (PAID but never ordered, late, not told, not picked up).
//   {action:"order", id}  -> one order for the Return/exchange guide: items with what's still returnable, how it was paid,
//        age, open returns, the store's return-days rule. Read-only; no customer name/phone/email.
//   {action:"opened", checks}  -> the "Ready to open?" result, kept (last 60) for the owner. No customer data.
//   {action:"guide-ev", g, s, k, d}  -> one "Help me" event (start/step/stuck/done) for the Where-people-get-stuck map.
//   {action:"desk-ask", kind, text, ref?, device?}  -> sends a question from the counter to the desk station (shared area
//        'posdesk'; phone numbers and emails are taken out; first name only). Returns {id}.
//   {action:"desk-check", ids:[...]}  -> the desk's answers to those asks (only those). Read-only.
//   {action:"scan", code}  -> the title of a book that just arrived, and the board, so the button can find its customer.
//   {action:"undo", id, m}  -> puts back one tap (m = that tap's rid), unless the order has moved on since.
//   {action:"move", id (or ids), to:"cart"|"paid"|"ordered"|"here"|"told"|"picked"|"cancel", ref?, why?}  -> moves one order along.
//        "ordered" waits for the owner's OK. "paid" is kept as said by staff (paidSaid) until a Shopify sale matches it (paidOrder).
// A refusal is {error: words, code}: the buttons already on the store iPad show the words as they are.
// Billing: Shopify bills App Store plans (Managed Pricing, plan names "Special orders" / "Pro"). POS_BILLING=on makes
// the server read the store's active subscription; off (our own store, the default) means everything is unlocked.
// Rules: supabase/functions/_shared/orderrules.js, generated from app/listorder.js + app/wantbook.js.
import { createClient } from "npm:@supabase/supabase-js@2";
import { FO, LO, WB } from "../_shared/orderrules.js";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

// A new question also goes to the phones of the owner and managers who ticked "A question from the counter" on the Alerts
// screen (push-send). The clerk never waits on it for more than 2.5 seconds, and a failed alert never fails the question.
// ---------- Shopify session token ----------
const b64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
async function verify(token: string, secret: string, clientId: string): Promise<{ shop: string; sub: string } | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("HMAC", key, b64u(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
    if (!ok) return null;
    const head = JSON.parse(new TextDecoder().decode(b64u(parts[0])));
    if (head.alg !== "HS256") return null;
    const p = JSON.parse(new TextDecoder().decode(b64u(parts[1])));
    const now = Math.floor(Date.now() / 1000);
    // 60 s of slack each way: an older counter iPad's clock can drift, and a 5 s window made taps fail now and then
    // (Christian, Dec 24 2026). The token is still signed for this app and this store, and lives only a minute.
    if (!(p.exp > now - 60) || (p.nbf && p.nbf > now + 60)) return null;
    if (p.aud !== clientId) return null;
    const shop = String(p.dest ?? "").replace(/^https:\/\//, "").replace(/\/.*$/, "");
    if (!/^[a-z0-9-]+\.myshopify\.com$/.test(shop)) return null;
    return { shop, sub: String(p.sub ?? "") };
  } catch (_) { return null; }
}

// Outside book lists, remembered per server instance: the same title is often asked twice in a day.
const BOOKS = new Map<string, unknown>();
async function bookList(url: string): Promise<unknown> {
  if (BOOKS.has(url)) return BOOKS.get(url);
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) return null;
    const j = await r.json();
    if (BOOKS.size > 500) BOOKS.clear();
    BOOKS.set(url, j);
    return j;
  } catch (_) { return null; }
}
// A price or deposit someone could really charge for one book. Not sent = 0, like before.
const MOST = 5000;
const okMoney = (v: unknown) => v == null || v === "" || (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= MOST);
const BAD_PRICE = { error: "the price looks wrong", code: "bad-price" };
const NEEDS_OK = { error: "waiting for the owner's OK", code: "needs-ok" };
// Far more than one busy person at a counter needs in an hour; it only stops a runaway button or someone filling the list.
const SAVES_AN_HOUR = 60, BOOKS_AN_HOUR = 600;
// deno-lint-ignore no-explicit-any
function tooMany(list: any[], by: string, now: number) {
  const mine = list.filter((x) => x && x.by === by && x.via === "Shopify POS" && now - Date.parse(x.at) < 3600000);
  const saves = new Set(mine.map((x) => x.group || x.id)).size;
  return saves >= SAVES_AN_HOUR || mine.length >= BOOKS_AN_HOUR ? { error: "too many saves this hour", code: "limit" } : null;
}
const PLAN_CACHE = new Map<string, { plan: string; until: number }>();
// Speed (Christian, Dec 26: "Customer order ... takes forever to load"): the store's ordering settings are kept a
// minute per server instance, and Open Library answers for the same words are kept 30 minutes, so a lookup doesn't
// wait on the same slow calls again.
// deno-lint-ignore no-explicit-any
const SET_CACHE = new Map<string, { v: any; until: number }>();
// deno-lint-ignore no-explicit-any
const OL_CACHE = new Map<string, { v: any[]; until: number }>();

// A read that failed is not "nothing there": stop, and let the button try again (a 5xx with no error word is retried).
// deno-lint-ignore no-explicit-any
const must = async (q: PromiseLike<any>): Promise<any> => { const r = await q; if (r?.error && r.error.code !== "PGRST116") throw new Error("db"); return r; };
Deno.serve(async (req) => { try { return await handle(req); } catch (_) { return json({}, 503); } });
async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const secret = Deno.env.get("SHOPIFY_CLIENT_SECRET"), clientId = Deno.env.get("SHOPIFY_CLIENT_ID");
  if (!secret || !clientId) return json({ error: "not-configured" }, 503);
  const who = await verify((req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, ""), secret, clientId);
  if (!who) return json({ error: "signin" }, 401);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: conn } = await must(admin.from("shopify_conn").select("shop").eq("id", 1).single());
  if (!conn?.shop || conn.shop !== who.shop) return json({ error: "wrong-store" }, 403);
  // deno-lint-ignore no-explicit-any
  let body: any; try { body = await req.json(); } catch { return json({ error: "bad-json" }, 400); }
  if (!body || typeof body !== "object") return json({ error: "bad-json" }, 400);
  const action = String(body.action ?? "");
  // the button's id for this one save; the same id again is a repeat of it, not a new one
  const rid = String(body.rid ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 24);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }); // YYYY-MM-DD, store time

  // one shared area of the app, read-only. Areas a screen needs together are read side by side, so a tap waits once.
  const readDoc = (key: string) => must(admin.from("app_docs").select("data").eq("key", key).maybeSingle());
  // the store's own ordering settings (vendors open, discounts, shipping, margin target, statement words) from the app
  async function settings() {
    const hit = SET_CACHE.get(who!.shop);
    if (hit && hit.until > Date.now()) return hit.v;
    const v = await settingsLive();
    SET_CACHE.set(who!.shop, { v, until: Date.now() + 60000 });
    return v;
  }
  async function settingsLive() {
    const { data } = await readDoc("listorders");
    const all = (data?.data ?? {}) as Record<string, { set?: Record<string, unknown>; seen?: Record<string, unknown> }>;
    const site = all.main ? "main" : Object.keys(all)[0] || "main";
    const set = Object.assign({ target: 0.5, channels: {} }, all[site]?.set ?? {});
    return { site, set, seen: all[site]?.seen ?? {} };
  }
  // which plan: Shopify's active subscription when billing is on; otherwise Pro (our own store). Kept 10 minutes per
  // server instance so a lookup doesn't wait on a second call to Shopify every time.
  async function plan(): Promise<string> {
    if ((Deno.env.get("POS_BILLING") ?? "off") !== "on") return "pro";
    const hit = PLAN_CACHE.get(who!.shop);
    if (hit && hit.until > Date.now()) return hit.plan;
    const p = await planLive();
    PLAN_CACHE.set(who!.shop, { plan: p, until: Date.now() + Number(Deno.env.get("POS_PLAN_CACHE_MS") ?? 600000) });
    return p;
  }
  async function planLive(): Promise<string> {
    const { data: c } = await admin.from("shopify_conn").select("access_token").eq("id", 1).single();
    if (!c?.access_token) return "free";
    try {
      const r = await fetch(`https://${who!.shop}/admin/api/2026-10/graphql.json`, { method: "POST", headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": c.access_token },
        body: JSON.stringify({ query: "{ currentAppInstallation { activeSubscriptions { name status } } }" }), signal: AbortSignal.timeout(8000) });
      const j = await r.json();
      // deno-lint-ignore no-explicit-any
      const subs = (j?.data?.currentAppInstallation?.activeSubscriptions ?? []).filter((x: any) => x.status === "ACTIVE").map((x: any) => String(x.name));
      return WB.planOf(subs, "free");
    } catch (_) { return "free"; }
  }
  const NEEDS: Record<string, string> = { "desk-ask": "stock", "desk-check": "stock", "guide-ev": "stock", order: "quote", opened: "stock", fast: "quote", saveall: "quote", till: "quote", "till-done": "quote", quote: "quote", save: "quote", track: "track", move: "track", scan: "track", undo: "track", stock: "stock", summary: "stock", plan: "stock" };
  const myPlan = await plan();
  if (NEEDS[action] && !WB.allows(myPlan, NEEDS[action])) return json({ error: "plan", plan: myPlan, needs: NEEDS[action] === "quote" ? "pro" : "orders" }, 402);
  if (action === "plan") return json({ plan: myPlan, t: WB.PLANS[myPlan].t, has: WB.PLANS[myPlan].has, plans: WB.PLANS });

  // read and write the shared "wants" list (the app's "Order a book" list) with an optimistic version check
  // deno-lint-ignore no-explicit-any
  async function editWants(fn: (doc: { list: any[] }) => unknown): Promise<unknown> { return editDoc("wants", fn); }
  // deno-lint-ignore no-explicit-any
  async function editDoc(key: string, fn: (doc: any) => unknown): Promise<unknown> {
    for (let i = 0; i < 4; i++) {
      const { data: row } = await must(admin.from("app_docs").select("data,version").eq("key", key).maybeSingle());
      // deno-lint-ignore no-explicit-any
      const doc = (row?.data ?? { list: [] }) as { list: any[] };
      if (key === "wants" && !Array.isArray(doc.list)) doc.list = [];
      const out = fn(doc);
      if (out && typeof out === "object" && "error" in (out as object)) return out;
      if (!row) { const { error } = await admin.from("app_docs").insert({ key, data: doc, version: 1, updated_by: "shopify-pos" }); if (!error) return out; continue; }
      const { data: upd, error } = await admin.from("app_docs").update({ data: doc, version: row.version + 1, updated_at: new Date().toISOString(), updated_by: "shopify-pos" }).eq("key", key).eq("version", row.version).select("version");
      if (!error && upd && upd.length) return out;
    }
    return { error: "busy" };
  }
  // deno-lint-ignore no-explicit-any
  const card = (r: any) => ({ id: r.x.id, stage: r.stage, stageT: WB.STAGES[r.stage], title: (r.x.title || r.x.text) + (r.x.qty > 1 ? " (" + r.x.qty + " copies)" : ""), name: r.x.name || "", contact: r.x.contact || "", price: r.x.price || 0,
    deposit: r.x.deposit || 0, paid: !!r.x.paid, needBy: r.x.needBy || "", due: r.x.pick?.at || "", from: r.x.pick?.t || "", ref: r.x.ref || "", at: r.x.at, isbn: r.x.isbn || "", group: r.x.group || "", qty: r.x.qty || 1, alarms: r.alarms,
    paidSaid: !!r.x.paidSaid, paidOrder: r.x.paidOrder || r.x.payOrder || "" });
  // Shopify sales that pay for these orders: {request id: "#1234"}. The Customer order button rings each book as "Special
  // order deposit: <title> (<isbn>), ..." or "Special order (paid in full): ...". One sale line pays for one order.
  // deno-lint-ignore no-explicit-any
  async function salesFor(rows: any[]): Promise<Record<string, string>> {
    const hit: Record<string, string> = {}, want = rows.filter((x) => x && x.id && Date.parse(x.at));
    if (!want.length) return hit;
    const from = new Date(Math.min(...want.map((x) => Date.parse(x.at)))).toISOString();
    const { data } = await admin.from("shopify_order_lines").select("order_name,title,net,qty,at").ilike("title", "Special order%").eq("cancelled", false)
      .gte("day", from.slice(0, 10)).gte("at", from).limit(500);
    const lines = (data ?? []).slice(), plain = (s: unknown) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    for (const x of want) {
      const need = (Number(x.paidFull ? x.price * (x.qty || 1) : x.deposit) || 0) - 0.01, name = plain(x.title);
      const i = lines.findIndex((l) => Number(l.qty) > 0 && need > 0 && Date.parse(l.at) >= Date.parse(x.at) && Number(l.net) >= need &&
        (x.isbn ? String(l.title).includes(x.isbn) : name.length > 3 && plain(l.title).includes(name)));
      if (i >= 0) { hit[x.id] = String(lines[i].order_name || "yes"); lines.splice(i, 1); }
    }
    return hit;
  }
  const clip = (x: unknown, n: number) => String(x ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);

  if (action === "stock") {
    const q = clip(body.q, 80);
    if (q.length < 2) return json({ items: [] });
    const code = q.replace(/[\s-]/g, "");
    let rows: { product_title: string; variant_title: string; price: number; available: number; barcode: string; sku: string }[] = [];
    const cols = "product_title,variant_title,price,available,barcode,sku";
    if (/^[A-Za-z0-9._]{4,40}$/.test(code)) {
      const isbn = LO.isbn13(code) || code;
      const r = await must(admin.from("shopify_variants").select(cols).or(`barcode.eq.${isbn},sku.eq.${isbn},barcode.eq.${code},sku.eq.${code}`).limit(8));
      rows = r.data ?? [];
    }
    if (!rows.length) {
      const words = q.replace(/[%_,()]/g, " ").split(/\s+/).filter((w) => w.length > 1).slice(0, 5);
      let r = admin.from("shopify_variants").select(cols).eq("status", "ACTIVE");
      for (const w of words) r = r.ilike("product_title", `%${w}%`);
      rows = (await must(r.order("available", { ascending: false }).limit(8))).data ?? [];
    }
    return json({ items: rows.map((x) => ({ title: x.product_title + (x.variant_title && x.variant_title !== "Default Title" ? " · " + x.variant_title : ""), price: Number(x.price), here: Number(x.available ?? 0), code: x.barcode || x.sku || "" })) });
  }

  // orders talked in on a phone (app #/fast, "Send to the register") and waiting to be rung up
  if (action === "till") {
    const { data: row } = await must(admin.from("app_docs").select("data").eq("key", "wants").maybeSingle());
    // deno-lint-ignore no-explicit-any
    return json({ list: FO.tillOpen(row?.data).slice(0, 20).map((x: any) => ({ id: x.id, at: x.at, by: x.by, name: x.name, contact: x.contact, needBy: x.needBy, norush: !!x.norush, cond: x.cond, paid: x.paid, count: x.count, total: x.total, today: x.today, fix: x.fix ?? {} })) });
  }
  if (action === "till-done") {
    const out = await editWants((doc) => { const e = FO.tillDone(doc, clip(body.id, 40), rid, new Date().toISOString()); return e ? { error: e } : { ok: true }; });
    // deno-lint-ignore no-explicit-any
    return (out as any).error ? json(out, 409) : json(out);
  }

  if (action === "fast") {
    const t0 = Date.now(), text = String(body.text ?? "").replace(/[^\S\n]+/g, " ").slice(0, 1500);
    if (!text.trim() && !body.till) return json({ error: "no-title" }, 400);
    const { set, seen } = await settings();
    // deno-lint-ignore no-explicit-any
    let from: any = null;
    if (body.till) {
      const { data: row } = await must(admin.from("app_docs").select("data").eq("key", "wants").maybeSingle());
      from = FO.tillOpen(row?.data).find((x: { id: string }) => x.id === body.till);
      if (!from) return json({ error: "gone" }, 409);
    }
    // only the fields a person can change on a line, by the line's own key
    const fix: Record<string, unknown> = {};
    for (const [k, f] of Object.entries((body.fix ?? {}) as Record<string, Record<string, unknown>>).slice(0, 80)) {
      if (!f || typeof f !== "object") continue;
      const typed = Object.fromEntries(Object.entries((f.typed ?? {}) as Record<string, unknown>).filter(([c, v]) => /^\w{1,24}$/.test(c) && Number(v) > 0).slice(0, 20).map(([c, v]) => [c, Number(v)]));
      fix[k.slice(0, 200)] = { off: !!f.off, orderAll: !!f.orderAll, cover: !!f.cover, qty: Number(f.qty) || 0, list: Number(f.list) || 0, pick: clip(f.pick, 30), isbn: clip(f.isbn, 20), typed };
    }
    const live = Object.fromEntries(Object.entries((body.live ?? {}) as Record<string, unknown>).filter(([k, v]) => /^\d{1,20}$/.test(k) && typeof v === "number").slice(0, 80));
    const ans = await FO.answer(from ? FO.tillAsks(from, text, today) : text, FO.dbReader(admin), { today, set, seen, fix, live, needBy: body.needBy != null ? clip(body.needBy, 10) : null, usedOk: body.usedOk != null ? !!body.usedOk : null,
      find: body.find ? bookList : null, key: Deno.env.get("GOOGLE_BOOKS_KEY") ?? "" });
    const target = LO.marginOf({}, set).target;
    return json({ ...ans, target, statement: Object.assign({}, WB.STATEMENT, set.statement ?? {}), ms: Date.now() - t0 });
  }

  if (action === "saveall") {
    const { site, set } = await settings(), share = set.deposit != null ? Number(set.deposit) : 0.5;
    // deno-lint-ignore no-explicit-any
    const sent = (Array.isArray(body.lines) ? body.lines : []).slice(0, FO.MAX_BOOKS) as any[];
    if (sent.some((l) => ![l?.list, l?.price, l?.pick?.cost].every(okMoney))) return json(BAD_PRICE, 400);
    // deno-lint-ignore no-explicit-any
    const lines = sent.map((l: any) => ({ said: clip(l?.said, 300), ask: clip(l?.ask, 200), title: clip(l?.title, 200), author: clip(l?.author, 120), isbn: LO.isbn13(clip(l?.isbn, 20)) || "", pub: clip(l?.pub, 80),
      list: Number(l?.list) || 0, price: Number(l?.price) || 0, order: Math.min(99, Math.max(0, Math.round(Number(l?.order) || 0))),
      pick: l?.pick ? { id: clip(l.pick.id, 30), t: clip(l.pick.t, 80), cost: Number(l.pick.cost) || null, margin: Number(l.pick.margin) || null, at: clip(l.pick.at, 10), used: !!l.pick.used } : null })).filter((l: { title: string; ask: string }) => l.title || l.ask);
    const when = new Date().toISOString(), declined = !!body.declined, why = String(body.why);
    const base = { site, at: when, by: "POS staff " + clip(who.sub, 30), via: "Shopify POS", said: clip(body.said, 2000), agreed: !declined, agreedBy: clip(body.agreedBy, 40), agreedAt: declined ? "" : when, group: "g" + crypto.randomUUID().slice(0, 12) };
    let n = 0; // the ids come from rid, so a repeat of this save lands on the same orders
    const list = FO.wants({ lines, needBy: clip(body.needBy, 10) }, { name: clip(body.name, 80), contact: clip(body.contact, 120) }, base, () => rid ? "p" + rid + "x" + n++ : "p" + crypto.randomUUID().slice(0, 12))
      // deno-lint-ignore no-explicit-any
      .map((x: any) => ({ ...x, deposit: declined ? 0 : FO.depositOf(x.price, share) * x.qty, ...(declined ? { status: "declined", why: ["slow", "price", "used", "elsewhere", "browsing", "other"].includes(why) ? why : "other" } : {}) }));
    if (!list.length) return json({ error: "no-title" }, 400);
    const till = clip(body.till, 40);
    const out = await editWants((doc) => {
      if (till) { // talked in on a phone: ring it once, and keep what the register screen doesn't show
        // deno-lint-ignore no-explicit-any
        const e = ((doc as any).till ?? []).find((x: any) => x && x.id === till), gone = FO.tillDone(doc, till, rid, when);
        if (gone) return { error: gone };
        // deno-lint-ignore no-explicit-any
        const was = doc.list.find((x: any) => x && rid && x.rid === rid), src = e.done ? { site: was?.site, why: was?.note, cond: was?.pick?.cond } : e;
        // deno-lint-ignore no-explicit-any
        list.forEach((x: any) => { x.via = "phone, then Shopify POS"; if (src.site) x.site = src.site; if (src.why) x.note = clip(src.why, 200); if (x.pick?.used) x.pick.cond = clip(src.cond, 30); });
      }
      const old = rid ? doc.list.filter((x) => x && x.rid === rid) : [];
      // already saved and moved on (paid, ordered, declined): leave it. Still just a request: this is the newer version of it.
      if (old.some((x) => x.paid || x.status !== "request")) return { ok: true, ids: old.map((x) => x.id) };
      const full = tooMany(doc.list.filter((x) => !old.includes(x)), base.by, Date.now()); if (full) return full;
      doc.list = [...list.map((x: object) => rid ? { ...x, rid } : x), ...doc.list.filter((x) => !old.includes(x))];
      return { ok: true, ids: list.map((x: { id: string }) => x.id) };
    });
    // deno-lint-ignore no-explicit-any
    return (out as any).error ? json(out, (out as any).code === "limit" ? 429 : 409) : json(out);
  }

  if (action === "quote") {
    const setP = settings(); // starts now, runs alongside the Open Library search below
    setP.catch(() => {});
    const said = WB.parseSpoken(clip(body.text, 600), today);
    const ask = WB.parseAsk(said.ask);
    // editions: the ISBN if one was said or scanned, else Open Library's best matches that have an ISBN
    let isbn = LO.isbn13(clip(body.isbn, 20)) || ask.isbn || "";
    // deno-lint-ignore no-explicit-any
    let cands: any[] = [];
    if (!isbn && (ask.title || said.ask)) {
      const q = [ask.title || said.ask, ask.author].filter(Boolean).join(" ");
      const key = q.toLowerCase().replace(/\s+/g, " ").trim();
      const hit = OL_CACHE.get(key);
      if (hit && hit.until > Date.now()) cands = hit.v;
      else try {
        const r = await fetch("https://openlibrary.org/search.json?limit=6&fields=title,author_name,isbn,publisher,first_publish_year&q=" + encodeURIComponent(q), { signal: AbortSignal.timeout(5000) });
        const j = await r.json();
        // deno-lint-ignore no-explicit-any
        cands = (j.docs ?? []).map((d: any) => ({ title: d.title, author: (d.author_name ?? [])[0] ?? "", year: d.first_publish_year ?? "", pub: (d.publisher ?? [])[0] ?? "",
          isbn: ((d.isbn ?? []).map((x: string) => LO.isbn13(x)).filter(Boolean).find((x: string) => x.startsWith("978")) ?? "") })).filter((c: { isbn: string }) => c.isbn).slice(0, 5);
        if (OL_CACHE.size > 500) OL_CACHE.clear();
        OL_CACHE.set(key, { v: cands, until: Date.now() + 30 * 60000 });
      } catch (_) { cands = []; }
      if (cands[0]) isbn = cands[0].isbn;
    }
    const pick = cands.find((c) => c.isbn === isbn) ?? { title: ask.title || said.ask, author: ask.author, pub: "", isbn };
    // the shelf: Shopify's count and price for that ISBN
    let shelf: { here: number; price: number; title: string } | null = null;
    const [{ set }, shelfRows] = await Promise.all([setP, isbn
      ? admin.from("shopify_variants").select("product_title,price,available").or(`barcode.eq.${isbn},sku.eq.${isbn}`).limit(1)
      : Promise.resolve({ data: [] })]);
    { const v = (shelfRows.data ?? [])[0]; if (v) shelf = { here: Number(v.available ?? 0), price: Number(v.price), title: v.product_title }; }
    const list = Number(body.list) > 0 ? Number(body.list) : shelf?.price ?? 0;
    const usedOk = body.usedOk != null ? !!body.usedOk : said.usedOk;
    const needBy = clip(body.needBy, 10) || said.needBy;
    const typed = (body.typed && typeof body.typed === "object") ? Object.fromEntries(Object.entries(body.typed).filter(([k, v]) => /^[\w]{1,24}$/.test(k) && (typeof v === "number" || typeof v === "string")).slice(0, 40)) : {};
    const opts = WB.options({ isbn, pub: pick.pub, title: pick.title, list, today, needBy, set, typed, usedOk });
    const rank = WB.rank(opts);
    const target = Number(set.target) || 0.5;
    const rec = rank.pick;
    const price = WB.chargeFor(rec, list, target);
    const depPct = set.deposit != null ? Number(set.deposit) : 0.5;
    const deposit = Math.round(price * depPct * 100) / 100;
    const back = WB.readBack({ title: pick.title, author: pick.author, isbn }, rec, price, deposit, null, set.statement);
    return json({
      said, ask: pick.title, author: pick.author, isbn, cands, shelf, list, needBy, usedOk, target,
      // deno-lint-ignore no-explicit-any
      options: opts.filter((o: any) => o.open).map((o: any) => ({ id: o.id, t: o.t, cost: o.cost, ship: o.ship, margin: o.margin, ok: o.ok, at: o.at, fit: o.fit, used: !!o.used, typeIt: !!o.typeIt, site: o.site || "", note: o.note || "", charge: WB.chargeFor(o, list, target) })),
      pick: rec ? rec.id : "", fastest: rank.fastest?.id ?? "", best: rank.best?.id ?? "", noneOk: rank.noneOk, noneInTime: rank.noneInTime,
      price, deposit, readBack: back,
    });
  }

  // the page inside Shopify admin: what's waiting on the owner (customer orders from POS and the app), read-only
  if (action === "summary") {
    const [{ site, set }, { data: row }, { data: po }] = await Promise.all([settings(), readDoc("wants"),
      admin.from("app_docs").select("data").eq("key", "posopen").maybeSingle()]);
    // deno-lint-ignore no-explicit-any
    const list = ((row?.data as any)?.list ?? []).filter((x: any) => x && x.site === site);
    // deno-lint-ignore no-explicit-any
    const open = list.filter((x: any) => x.status === "request").slice(0, 30).map((x: any) => ({ id: x.id, at: x.at, title: x.title, name: x.name, price: x.price, deposit: x.deposit || 0,
      needBy: x.needBy, via: x.via || "", pick: x.pick ? { t: x.pick.t, cost: x.pick.cost, margin: x.pick.margin, at: x.pick.at, used: !!x.pick.used } : null }));
    // deno-lint-ignore no-explicit-any
    const since = new Date(Date.now() - 30 * 86400000).toISOString(), recent = list.filter((x: any) => String(x.at) >= since);
    // deno-lint-ignore no-explicit-any
    const declined = recent.filter((x: any) => x.status === "declined").length;
    const board = WB.track(list, Date.now(), set, site);
    // deno-lint-ignore no-explicit-any
    const opened = ((po?.data as any)?.list ?? [])[0] ?? null;
    return json({ open, last30: { asked: recent.length, declined }, alarms: board.open.filter((r: { alarms: unknown[] }) => r.alarms.length).slice(0, 30).map((r: unknown) => ({ ...card(r), contact: "" })), count: board.count, plan: myPlan, opened });
  }

  if (action === "save") {
    const r = body.req ?? {};
    const title = clip(r.title, 200);
    if (!title) return json({ error: "no-title" }, 400);
    if (![r.list, r.price, r.deposit, r.pick?.cost].every(okMoney) || (Number(r.price) > 0 && Number(r.deposit) > Number(r.price))) return json(BAD_PRICE, 400);
    const { site } = await settings();
    // deno-lint-ignore no-explicit-any
    const pick = r.pick && typeof r.pick === "object" ? { id: clip(r.pick.id, 30), t: clip(r.pick.t, 80), cost: Number(r.pick.cost) || null, margin: Number(r.pick.margin) || null, at: clip(r.pick.at, 10), used: !!r.pick.used, cond: clip(r.pick.cond, 30) } : null;
    const x = { id: "p" + (rid || crypto.randomUUID().slice(0, 12)), site, at: new Date().toISOString(), by: "POS staff " + clip(who.sub, 30), via: "Shopify POS", text: clip(r.text, 600),
      name: clip(r.name, 80), contact: clip(r.contact, 120), status: r.declined ? "declined" : "request", title, author: clip(r.author, 120), isbn: LO.isbn13(clip(r.isbn, 20)) || "", pub: clip(r.pub, 80),
      list: Number(r.list) || 0, price: Number(r.price) || 0, deposit: Number(r.deposit) || 0, needBy: clip(r.needBy, 10),
      why: r.declined ? (["slow", "price", "used", "elsewhere", "browsing", "other"].includes(String(r.why)) ? String(r.why) : "other") : "", pick, seen: [], said: clip(r.said, 2000), agreed: !!r.agreed, agreedBy: clip(r.agreedBy, 40), agreedAt: r.agreed ? new Date().toISOString() : "" };
    const out = await editWants((doc) => {
      if (doc.list.some((y) => y && y.id === x.id)) return { ok: true, id: x.id }; // a repeat of one already saved
      const full = tooMany(doc.list, x.by, Date.now()); if (full) return full;
      doc.list.unshift(x); return { ok: true, id: x.id }; });
    // deno-lint-ignore no-explicit-any
    return (out as any).error ? json(out, (out as any).code === "limit" ? 429 : 409) : json(out);
  }
  if (action === "order") {
    const id = String(body.id ?? "").replace(/\D/g, "").slice(0, 20);
    if (!id) return json({ error: "no-order" }, 400);
    const { data: c } = await admin.from("shopify_conn").select("access_token").eq("id", 1).single();
    if (!c?.access_token) return json({ error: "not-connected" }, 409);
    const money = "amountSet { shopMoney { amount } }";
    const Q = `query($id: ID!) { order(id: $id) { name createdAt displayFinancialStatus
      lineItems(first: 60) { nodes { title variantTitle sku quantity refundableQuantity originalUnitPriceSet { shopMoney { amount } } } }
      transactions { kind status gateway ${money} }
      returns(first: 10) { nodes { status } } } }`;
    // deno-lint-ignore no-explicit-any
    let o: any = null;
    try {
      const r = await fetch(`https://${who.shop}/admin/api/2026-10/graphql.json`, { method: "POST", headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": c.access_token },
        body: JSON.stringify({ query: Q, variables: { id: "gid://shopify/Order/" + id } }), signal: AbortSignal.timeout(4000) });
      const j = await r.json();
      o = j?.data?.order ?? null;
      if (!o && (!r.ok && r.status !== 404 || j?.errors)) return json({}, 503); // Shopify is busy, which isn't "no such order"
    } catch (_) { return json({}, 503); }
    if (!o) return json({ error: "no-order" }, 404);
    const { data: pg } = await must(admin.from("app_docs").select("data").eq("key", "posguide").maybeSingle());
    // deno-lint-ignore no-explicit-any
    const setDays = (pg?.data as any)?.set?.days, days = setDays == null || setDays === "" || isNaN(Number(setDays)) ? 30 : Number(setDays); // 0 = no limit
    // deno-lint-ignore no-explicit-any
    const amt = (x: any) => Number(x?.amountSet?.shopMoney?.amount ?? x?.originalUnitPriceSet?.shopMoney?.amount ?? 0);
    return json({ order: { name: o.name, createdAt: o.createdAt, status: o.displayFinancialStatus,
      // deno-lint-ignore no-explicit-any
      lines: (o.lineItems?.nodes ?? []).map((l: any) => ({ title: l.title + (l.variantTitle && l.variantTitle !== "Default Title" ? " · " + l.variantTitle : ""), qty: l.quantity, left: l.refundableQuantity ?? l.quantity, price: amt(l) })),
      // deno-lint-ignore no-explicit-any
      paid: (o.transactions ?? []).filter((t: any) => (t.kind === "SALE" || t.kind === "CAPTURE") && t.status === "SUCCESS").map((t: any) => ({ gateway: String(t.gateway ?? ""), amount: amt(t) })),
      // deno-lint-ignore no-explicit-any
      openReturns: (o.returns?.nodes ?? []).filter((r: any) => r.status === "OPEN" || r.status === "REQUESTED").length }, days, today });
  }

  if (action === "guide-ev") {
    const k = clip(body.k, 8);
    if (!["start", "step", "stuck", "ask", "done", "miss"].includes(k)) return json({ error: "bad-event" }, 400);
    // "miss" keeps what was said (80 chars, no names asked for) so the owner can see phrasings Help me didn't understand.
    const e = { ...(rid ? { i: rid } : {}), g: clip(body.g, 20), s: clip(body.s, k === "miss" ? 80 : 20), k, d: clip(body.d, 20), at: new Date().toISOString(), r: "pos" };
    // deno-lint-ignore no-explicit-any
    const out = await editDoc("posguide", (doc: any) => { doc.ev = Array.isArray(doc.ev) ? doc.ev : []; if (rid && doc.ev.slice(-50).some((x: { i?: string }) => x && x.i === rid)) return { ok: true }; doc.ev.push(e); if (doc.ev.length > 3000) doc.ev.splice(0, doc.ev.length - 3000); return { ok: true }; });
    // deno-lint-ignore no-explicit-any
    return (out as any).error ? json(out, 409) : json(out);
  }

  if (action === "opened") {
    const ch = body.checks && typeof body.checks === "object" ? body.checks : {};
    const rec = { ...(rid ? { rid } : {}), at: new Date().toISOString(), by: "POS staff " + clip(who.sub, 30), device: clip(body.device, 60),
      internet: ch.internet == null ? null : !!ch.internet, printer: ch.printer == null ? null : !!ch.printer, scanner: ch.scanner == null ? null : !!ch.scanner, reader: ch.reader == null ? null : !!ch.reader, drawer: ch.drawer == null ? null : !!ch.drawer, note: clip(body.note, 200) };
    for (let i = 0; i < 4; i++) {
      const { data: row } = await must(admin.from("app_docs").select("data,version").eq("key", "posopen").maybeSingle());
      const doc = (row?.data ?? { list: [] }) as { list: unknown[] };
      if (!Array.isArray(doc.list)) doc.list = [];
      if (rid && (doc.list as { rid?: string }[]).some((x) => x && x.rid === rid)) return json({ ok: true });
      doc.list = [rec, ...doc.list].slice(0, 60);
      if (!row) { const { error } = await admin.from("app_docs").insert({ key: "posopen", data: doc, version: 1, updated_by: "shopify-pos" }); if (!error) return json({ ok: true }); continue; }
      const { data: upd, error } = await admin.from("app_docs").update({ data: doc, version: row.version + 1, updated_at: new Date().toISOString(), updated_by: "shopify-pos" }).eq("key", "posopen").eq("version", row.version).select("version");
      if (!error && upd && upd.length) return json({ ok: true });
    }
    return json({ error: "busy" }, 409);
  }

  async function boardNow() {
    const [{ site, set }, { data: row }] = await Promise.all([settings(), readDoc("wants")]);
    // deno-lint-ignore no-explicit-any
    const list = (row?.data as any)?.list ?? [], board = WB.track(list, Date.now(), set, site);
    // staff said paid: does a Shopify sale say so too? (only asked when there is one to check)
    const open = board.open.slice(0, 1000);
    // deno-lint-ignore no-explicit-any
    const said = open.filter((r: any) => r.x.paidSaid).map((r: any) => r.x), sales = said.length ? await salesFor(said) : {};
    // deno-lint-ignore no-explicit-any
    const shown = open.map((r: any) => { const c = card(r); return sales[c.id] ? { ...c, paidSaid: false, paidOrder: sales[c.id] } : c; });
    return { open: shown, count: board.count, red: board.red, amber: board.amber, stages: WB.STAGES,
      // deno-lint-ignore no-explicit-any
      recent: WB.recentMoves(list, Date.now(), site).map((r: any) => ({ id: r.x.id, m: r.m, to: r.to, at: r.at, title: r.x.title || r.x.text || "", name: r.x.name || "" })) };
  }
  if (action === "track") return json(await boardNow());

  // A book in someone's hand: what is it called? Our own Shopify list first, then the vendors' lists, then Open Library.
  if (action === "scan") {
    const raw = clip(body.code, 40).replace(/[\s-]/g, "");
    if (!/^[A-Za-z0-9._]{4,40}$/.test(raw)) return json({ error: "bad-code" }, 400);
    const isbn = LO.isbn13(raw) || "", code = isbn || raw;
    const [board, shop, cat] = await Promise.all([boardNow(),
      must(admin.from("shopify_variants").select("product_title,variant_title").or(`barcode.eq.${code},sku.eq.${code},barcode.eq.${raw},sku.eq.${raw}`).limit(1)),
      isbn ? must(admin.from("catalog_titles").select("title").eq("item_key", isbn).limit(1)) : Promise.resolve({ data: [] })]);
    const s = (shop.data ?? [])[0];
    let title = s ? s.product_title + (s.variant_title && s.variant_title !== "Default Title" ? " " + s.variant_title : "") : (cat.data ?? [])[0]?.title ?? "";
    // deno-lint-ignore no-explicit-any
    if (!title && isbn) title = ((await bookList("https://openlibrary.org/search.json?limit=1&fields=title&q=isbn:" + isbn)) as any)?.docs?.[0]?.title ?? "";
    return json({ ...board, isbn, title: clip(title, 200) });
  }

  if (action === "undo") {
    const out = await editWants((doc) => {
      const x = doc.list.find((w) => w && w.id === clip(body.id, 40));
      const r = x ? WB.undoMove(x, clip(body.m, 24), new Date().toISOString(), "POS staff " + clip(who.sub, 30)) : "gone";
      return r === "ok" ? { ok: true, stage: WB.stageOf(x) } : { error: r === "gone" ? "not-found" : "moved-on" };
    });
    // deno-lint-ignore no-explicit-any
    const o = out as any;
    return o.error ? json(o, o.error === "busy" ? 409 : 400) : json({ ...(await boardNow().catch(() => ({}))), ...o });
  }

  // the alert for a new question: push-send does the sending, called with the same server key as the database's timers
  async function buzz(ask: { id: string; kind: string; text: string }) {
    try {
      const { data: c } = await admin.from("shopify_conn").select("cron_key").eq("id", 1).maybeSingle();
      if (!c?.cron_key) return;
      await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/push-send", { method: "POST", headers: { "Content-Type": "application/json", "x-sync-key": c.cron_key },
        body: JSON.stringify({ action: "desk", id: ask.id, kind: ask.kind, text: ask.text }), signal: AbortSignal.timeout(2500) });
    } catch (_) { /* the question is on the Desk screen either way */ }
  }

  if (action === "desk-ask") {
    let saved: unknown = null, isNew = false;
    // deno-lint-ignore no-explicit-any
    const out = await editDoc("posdesk", (doc: any) => {
      const id = rid ? "d" + rid : undefined;
      // deno-lint-ignore no-explicit-any
      saved = id && Array.isArray(doc?.list) && doc.list.find((a: any) => a && a.id === id);
      isNew = !saved;
      if (saved) return { ok: true };
      saved = WB.deskAsk(doc, { kind: clip(body.kind, 10), text: body.text, ref: body.ref, staff: clip(who.sub, 30), device: body.device }, Date.now(), id);
      return { ok: true };
    });
    // deno-lint-ignore no-explicit-any
    if ((out as any).error) return json(out, 409);
    // deno-lint-ignore no-explicit-any
    const ask = saved as any;
    if (isNew) await buzz(ask);
    return json({ ok: true, id: ask.id });
  }

  if (action === "desk-check") {
    const ids = (Array.isArray(body.ids) ? body.ids : []).slice(0, 20).map((x: unknown) => clip(x, 40));
    if (!ids.length) return json({ replies: [] });
    const { data: row } = await must(admin.from("app_docs").select("data").eq("key", "posdesk").maybeSingle());
    return json({ replies: WB.deskReplies(row?.data ?? {}, ids) });
  }

  if (action === "move") {
    const THERE: Record<string, string> = { ordered: "ordered", here: "here", told: "told", picked: "done" };
    const ids = (Array.isArray(body.ids) ? body.ids.slice(0, 80) : [body.id]).map((i: unknown) => clip(i, 40)), to = clip(body.to, 10), when = new Date().toISOString();
    if (!ids.length) return json({ error: "not-found" }, 400);
    if (!Object.hasOwn(WB.MOVES, to)) return json({ error: "bad-move" }, 400);
    const by = "POS staff " + clip(who.sub, 30);
    // One order marked paid by hand: the sale may be in already. A whole order (ids) is marked before Checkout, so there is
    // nothing to look for yet; "track" looks later.
    let sales: Record<string, string> = {};
    if (to === "paid" && ids.length === 1) {
      const { data: row } = await admin.from("app_docs").select("data").eq("key", "wants").maybeSingle();
      // deno-lint-ignore no-explicit-any
      const x = ((row?.data as any)?.list ?? []).find((w: any) => w && w.id === ids[0]);
      if (x) sales = await salesFor([{ ...x, paidFull: !!body.full }]);
    }
    const out = await editWants((doc) => {
      // all of them, or none: every move is checked before any is made
      // deno-lint-ignore no-explicit-any
      const moves: any[][] = [], same: any[] = [];
      for (const [i, id] of ids.entries()) {
        const x = doc.list.find((w) => w && w.id === id);
        if (!x) return { error: "not-found" };
        // this very tap was already saved (and maybe undone since): never do it again
        if (rid && Array.isArray(x.log) && x.log.some((l: { m?: string }) => l && l.m === rid)) continue;
        const seen = () => { if (rid) same.push(x); };
        // already there: a repeat after a lost answer, or the other iPad got to it first
        if (to === "cart" && x.paid) { seen(); continue; }
        if (to === "paid" && x.paid && x.paidSaid && sales[id]) { moves.push([x, { paidOrder: sales[id], paidSaid: "" }]); continue; } // paid before, and now the sale is in
        if (to === "paid" ? x.paid && (!body.full || x.paidFull) : THERE[to] && WB.stageOf(x) === THERE[to]) { seen(); continue; }
        if (to === "ordered" && WB.stageOf(x) === "request") return NEEDS_OK;
        const ch = WB.move(x, to, when, { ref: clip(body.ref, 60), why: clip(body.why, 20), scan: !!body.scan, isbn: clip(body.isbn, 20), title: Array.isArray(body.titles) ? clip(body.titles[i], 300) : "" });
        if (!ch) return { error: "bad-move" };
        if (to === "paid") {
          if (body.full) Object.assign(ch, { paidFull: true });
          if (typeof x.paid === "number" && x.paid > 0) Object.assign(ch, { paid: x.paid }); // the app wrote how much: keep it
          if (sales[id]) Object.assign(ch, { paidOrder: sales[id], paidSaid: "" });
          else if (!x.payOrder) Object.assign(ch, { paidSaid: by });
        }
        moves.push([x, ch]);
      }
      // a tap that found it already done is remembered too, so its late repeat can't redo what was undone since
      for (const x of same) WB.applyMove(x, {}, { to: "seen", at: when, m: rid });
      if (!moves.length) return { ok: true, stage: WB.stageOf(doc.list.find((w) => w && w.id === ids[0])) };
      let stage = "";
      for (const [x, ch] of moves) {
        WB.applyMove(x, ch, { to, at: when, by: "POS staff " + clip(who.sub, 30), ...(rid ? { m: rid } : {}) });
        stage = WB.stageOf(x);
      }
      return { ok: true, stage };
    });
    // deno-lint-ignore no-explicit-any
    const o = out as any;
    return o.error ? json(o, o.error === "busy" ? 409 : 400) : json({ ...(to === "cart" ? {} : await boardNow().catch(() => ({}))), ...o });
  }
  return json({ error: "unknown-action" }, 400);
}
