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
//   {action:"stock", q}  -> up to 8 matching items: title, price, how many here. Read-only.
//   {action:"save", req:{...quote fields, name, contact, pick, price, deposit, said}}  -> the request goes on the
//        store's "Order a book" list in the app for the owner's OK (the same list the app's own screen uses).
//   {action:"plan"}  -> which plan this store has and what it unlocks (Free: stock; Special orders $14: track; Pro $29: quote).
//   {action:"track"}  -> open special orders by stage, alarms first (PAID but never ordered, late, not told, not picked up).
//   {action:"order", id}  -> one order for the Return/exchange guide: items with what's still returnable, how it was paid,
//        age, open returns, the store's return-days rule. Read-only; no customer name/phone/email.
//   {action:"health"}  -> what "Ready to open?" checks by itself on the server side: the Shopify link (a tiny call with the
//        store's token) and when stock counts last synced, today's opening checklist and schedule (shared area 'shifts'),
//        the desk station's last sign of life ('posdesk'.seen), the last nightly backup ('backupran'). Read-only.
//   {action:"opened", checks, st?}  -> the "Ready to open?" result (st = green/yellow/red per item), kept (last 60) for
//        the owner. No customer data.
//   {action:"guide-ev", g, s, k, d}  -> one "Help me" event (start/step/stuck/done) for the Where-people-get-stuck map.
//   {action:"move", id, to:"paid"|"ordered"|"here"|"told"|"picked"|"cancel", ref?, why?}  -> moves one order along.
// Billing: Shopify bills App Store plans (Managed Pricing, plan names "Special orders" / "Pro"). POS_BILLING=on makes
// the server read the store's active subscription; off (our own store, the default) means everything is unlocked.
// Rules: supabase/functions/_shared/orderrules.js, generated from app/listorder.js + app/wantbook.js.
import { createClient } from "npm:@supabase/supabase-js@2";
import { LO, WB } from "../_shared/orderrules.js";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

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
    if (!(p.exp > now - 5) || (p.nbf && p.nbf > now + 5)) return null;
    if (p.aud !== clientId) return null;
    const shop = String(p.dest ?? "").replace(/^https:\/\//, "").replace(/\/.*$/, "");
    if (!/^[a-z0-9-]+\.myshopify\.com$/.test(shop)) return null;
    return { shop, sub: String(p.sub ?? "") };
  } catch (_) { return null; }
}

const PLAN_CACHE = new Map<string, { plan: string; until: number }>();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const secret = Deno.env.get("SHOPIFY_CLIENT_SECRET"), clientId = Deno.env.get("SHOPIFY_CLIENT_ID");
  if (!secret || !clientId) return json({ error: "not-configured" }, 503);
  const who = await verify((req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, ""), secret, clientId);
  if (!who) return json({ error: "signin" }, 401);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: conn } = await admin.from("shopify_conn").select("shop").eq("id", 1).single();
  if (!conn?.shop || conn.shop !== who.shop) return json({ error: "wrong-store" }, 403);
  // deno-lint-ignore no-explicit-any
  let body: any; try { body = await req.json(); } catch { return json({ error: "bad-json" }, 400); }
  const action = String(body.action ?? "");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }); // YYYY-MM-DD, store time

  // the store's own ordering settings (vendors open, discounts, shipping, margin target, statement words) from the app
  async function settings() {
    const { data } = await admin.from("app_docs").select("data").eq("key", "listorders").maybeSingle();
    const all = (data?.data ?? {}) as Record<string, { set?: Record<string, unknown> }>;
    const site = all.main ? "main" : Object.keys(all)[0] || "main";
    const set = Object.assign({ target: 0.5, channels: {} }, all[site]?.set ?? {});
    return { site, set };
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
  const NEEDS: Record<string, string> = { health: "stock", "guide-ev": "stock", order: "quote", opened: "stock", quote: "quote", save: "quote", track: "track", move: "track", stock: "stock", summary: "stock", plan: "stock" };
  const myPlan = await plan();
  if (NEEDS[action] && !WB.allows(myPlan, NEEDS[action])) return json({ error: "plan", plan: myPlan, needs: NEEDS[action] === "quote" ? "pro" : "orders" }, 402);
  if (action === "plan") return json({ plan: myPlan, t: WB.PLANS[myPlan].t, has: WB.PLANS[myPlan].has, plans: WB.PLANS });

  // read and write the shared "wants" list (the app's "Order a book" list) with an optimistic version check
  // deno-lint-ignore no-explicit-any
  async function editWants(fn: (doc: { list: any[] }) => unknown): Promise<unknown> { return editDoc("wants", fn); }
  // deno-lint-ignore no-explicit-any
  async function editDoc(key: string, fn: (doc: any) => unknown): Promise<unknown> {
    for (let i = 0; i < 4; i++) {
      const { data: row } = await admin.from("app_docs").select("data,version").eq("key", key).maybeSingle();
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
  const card = (r: any) => ({ id: r.x.id, stage: r.stage, stageT: WB.STAGES[r.stage], title: r.x.title || r.x.text, name: r.x.name || "", contact: r.x.contact || "", price: r.x.price || 0,
    deposit: r.x.deposit || 0, paid: !!r.x.paid, needBy: r.x.needBy || "", due: r.x.pick?.at || "", from: r.x.pick?.t || "", ref: r.x.ref || "", at: r.x.at, alarms: r.alarms });
  const clip = (x: unknown, n: number) => String(x ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);

  if (action === "stock") {
    const q = clip(body.q, 80);
    if (q.length < 2) return json({ items: [] });
    const code = q.replace(/[\s-]/g, "");
    let rows: { product_title: string; variant_title: string; price: number; available: number; barcode: string; sku: string }[] = [];
    const cols = "product_title,variant_title,price,available,barcode,sku";
    if (/^[A-Za-z0-9._]{4,40}$/.test(code)) {
      const isbn = LO.isbn13(code) || code;
      const r = await admin.from("shopify_variants").select(cols).or(`barcode.eq.${isbn},sku.eq.${isbn},barcode.eq.${code},sku.eq.${code}`).limit(8);
      rows = r.data ?? [];
    }
    if (!rows.length) {
      const words = q.replace(/[%_,()]/g, " ").split(/\s+/).filter((w) => w.length > 1).slice(0, 5);
      let r = admin.from("shopify_variants").select(cols).eq("status", "ACTIVE");
      for (const w of words) r = r.ilike("product_title", `%${w}%`);
      rows = (await r.order("available", { ascending: false }).limit(8)).data ?? [];
    }
    return json({ items: rows.map((x) => ({ title: x.product_title + (x.variant_title && x.variant_title !== "Default Title" ? " · " + x.variant_title : ""), price: Number(x.price), here: Number(x.available ?? 0), code: x.barcode || x.sku || "" })) });
  }

  if (action === "quote") {
    const { set } = await settings();
    const said = WB.parseSpoken(clip(body.text, 600), today);
    const ask = WB.parseAsk(said.ask);
    // editions: the ISBN if one was said or scanned, else Open Library's best matches that have an ISBN
    let isbn = LO.isbn13(clip(body.isbn, 20)) || ask.isbn || "";
    // deno-lint-ignore no-explicit-any
    let cands: any[] = [];
    if (!isbn && (ask.title || said.ask)) {
      try {
        const q = [ask.title || said.ask, ask.author].filter(Boolean).join(" ");
        const r = await fetch("https://openlibrary.org/search.json?limit=6&fields=title,author_name,isbn,publisher,first_publish_year&q=" + encodeURIComponent(q), { signal: AbortSignal.timeout(5000) });
        const j = await r.json();
        // deno-lint-ignore no-explicit-any
        cands = (j.docs ?? []).map((d: any) => ({ title: d.title, author: (d.author_name ?? [])[0] ?? "", year: d.first_publish_year ?? "", pub: (d.publisher ?? [])[0] ?? "",
          isbn: ((d.isbn ?? []).map((x: string) => LO.isbn13(x)).filter(Boolean).find((x: string) => x.startsWith("978")) ?? "") })).filter((c: { isbn: string }) => c.isbn).slice(0, 5);
      } catch (_) { cands = []; }
      if (cands[0]) isbn = cands[0].isbn;
    }
    const pick = cands.find((c) => c.isbn === isbn) ?? { title: ask.title || said.ask, author: ask.author, pub: "", isbn };
    // the shelf: Shopify's count and price for that ISBN
    let shelf: { here: number; price: number; title: string } | null = null;
    if (isbn) {
      const r = await admin.from("shopify_variants").select("product_title,price,available").or(`barcode.eq.${isbn},sku.eq.${isbn}`).limit(1);
      const v = (r.data ?? [])[0]; if (v) shelf = { here: Number(v.available ?? 0), price: Number(v.price), title: v.product_title };
    }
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
    const { site } = await settings();
    const { data: row } = await admin.from("app_docs").select("data").eq("key", "wants").maybeSingle();
    // deno-lint-ignore no-explicit-any
    const list = ((row?.data as any)?.list ?? []).filter((x: any) => x && x.site === site);
    // deno-lint-ignore no-explicit-any
    const open = list.filter((x: any) => x.status === "request").slice(0, 30).map((x: any) => ({ id: x.id, at: x.at, title: x.title, name: x.name, price: x.price, deposit: x.deposit || 0,
      needBy: x.needBy, via: x.via || "", pick: x.pick ? { t: x.pick.t, cost: x.pick.cost, margin: x.pick.margin, at: x.pick.at, used: !!x.pick.used } : null }));
    // deno-lint-ignore no-explicit-any
    const since = new Date(Date.now() - 30 * 86400000).toISOString(), recent = list.filter((x: any) => String(x.at) >= since);
    // deno-lint-ignore no-explicit-any
    const declined = recent.filter((x: any) => x.status === "declined").length;
    const { set } = await settings(), board = WB.track(list, Date.now(), set, site);
    const { data: po } = await admin.from("app_docs").select("data").eq("key", "posopen").maybeSingle();
    // deno-lint-ignore no-explicit-any
    const opened = ((po?.data as any)?.list ?? [])[0] ?? null;
    return json({ open, last30: { asked: recent.length, declined }, alarms: board.open.filter((r: { alarms: unknown[] }) => r.alarms.length).slice(0, 30).map((r: unknown) => ({ ...card(r), contact: "" })), count: board.count, plan: myPlan, opened });
  }

  if (action === "save") {
    const r = body.req ?? {};
    const title = clip(r.title, 200);
    if (!title) return json({ error: "no-title" }, 400);
    const { site } = await settings();
    // deno-lint-ignore no-explicit-any
    const pick = r.pick && typeof r.pick === "object" ? { id: clip(r.pick.id, 30), t: clip(r.pick.t, 80), cost: Number(r.pick.cost) || null, margin: Number(r.pick.margin) || null, at: clip(r.pick.at, 10), used: !!r.pick.used, cond: clip(r.pick.cond, 30) } : null;
    const x = { id: "p" + crypto.randomUUID().slice(0, 12), site, at: new Date().toISOString(), by: "POS staff " + clip(who.sub, 30), via: "Shopify POS", text: clip(r.text, 600),
      name: clip(r.name, 80), contact: clip(r.contact, 120), status: "request", title, author: clip(r.author, 120), isbn: LO.isbn13(clip(r.isbn, 20)) || "", pub: clip(r.pub, 80),
      list: Number(r.list) || 0, price: Number(r.price) || 0, deposit: Number(r.deposit) || 0, needBy: clip(r.needBy, 10), why: "", pick, seen: [], said: clip(r.said, 2000), agreed: !!r.agreed, agreedBy: clip(r.agreedBy, 40), agreedAt: r.agreed ? new Date().toISOString() : "" };
    const out = await editWants((doc) => { doc.list.unshift(x); return { ok: true, id: x.id }; });
    // deno-lint-ignore no-explicit-any
    return (out as any).error ? json(out, 409) : json(out);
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
        body: JSON.stringify({ query: Q, variables: { id: "gid://shopify/Order/" + id } }), signal: AbortSignal.timeout(10000) });
      o = (await r.json())?.data?.order ?? null;
    } catch (_) { o = null; }
    if (!o) return json({ error: "no-order" }, 404);
    const { data: pg } = await admin.from("app_docs").select("data").eq("key", "posguide").maybeSingle();
    // deno-lint-ignore no-explicit-any
    const days = Number((pg?.data as any)?.set?.days) || 30;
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
    if (!["start", "step", "stuck", "ask", "done"].includes(k)) return json({ error: "bad-event" }, 400);
    const e = { g: clip(body.g, 20), s: clip(body.s, 20), k, d: clip(body.d, 20), at: new Date().toISOString(), r: "pos" };
    // deno-lint-ignore no-explicit-any
    const out = await editDoc("posguide", (doc: any) => { doc.ev = Array.isArray(doc.ev) ? doc.ev : []; doc.ev.push(e); if (doc.ev.length > 3000) doc.ev.splice(0, doc.ev.length - 3000); return { ok: true }; });
    // deno-lint-ignore no-explicit-any
    return (out as any).error ? json(out, 409) : json(out);
  }

  if (action === "health") {
    // deno-lint-ignore no-explicit-any
    const doc = async (key: string) => ((await admin.from("app_docs").select("data").eq("key", key).maybeSingle()).data?.data ?? null) as any;
    const [sh, desk, bk, sync, tok] = await Promise.all([doc("shifts"), doc("posdesk"), doc("backupran"),
      admin.from("shopify_sync_log").select("at,ok").eq("ok", true).order("at", { ascending: false }).limit(1),
      admin.from("shopify_conn").select("access_token").eq("id", 1).single()]);
    // Shopify: one tiny call with the store's own token proves the link still works
    const shopify: { ok: boolean; name?: string; why?: string; syncAt?: string } = { ok: false };
    if (!tok.data?.access_token) shopify.why = "The app isn't connected to Shopify yet.";
    else {
      try {
        const r = await fetch(`https://${who.shop}/admin/api/2026-10/graphql.json`, { method: "POST", headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": tok.data.access_token },
          body: JSON.stringify({ query: "{ shop { name } }" }), signal: AbortSignal.timeout(6000) });
        const j = await r.json();
        if (j?.data?.shop?.name) { shopify.ok = true; shopify.name = clip(j.data.shop.name, 60); }
        else shopify.why = r.status === 401 || r.status === 403 ? "Shopify turned the app's key down." : "Shopify didn't answer the app.";
      } catch (_) { shopify.why = "Shopify didn't answer the app in time."; }
    }
    const last = (sync.data ?? [])[0];
    if (last?.at) shopify.syncAt = new Date(last.at).toISOString();
    // today's opening checklist and schedule from the app's shared 'shifts' area (main location)
    const site = "main", lists = sh?.lists?.[site] ?? null, checks = sh?.checks?.[site + ":" + today] ?? {};
    // no list of their own yet = the app's standard list for the business type (only the app knows its length)
    const open: string[] = Array.isArray(lists?.open) ? lists.open : [];
    const listOut = { total: open.length, std: !!sh && !lists, done: Object.keys(checks).filter((k) => /^open\d+$/.test(k) && checks[k]).length };
    const first = (n: unknown) => clip(String(n ?? "").split(/\s+/)[0], 20);
    const hm = (t: string) => { const [a, b] = String(t || "0:0").split(":").map(Number); return (a % 12 || 12) + (b ? ":" + String(b).padStart(2, "0") : "") + (a < 12 ? "am" : "pm"); };
    // deno-lint-ignore no-explicit-any
    const todays = ((sh?.sched?.[site] ?? []) as any[]).filter((x) => x && x.date === today).sort((a, b) => String(a.start).localeCompare(String(b.start)));
    const sched = { n: todays.length, lines: todays.slice(0, 6).map((x) => (first(x.who) || "Open shift") + " " + hm(x.start) + "–" + hm(x.end)) };
    return json({ at: new Date().toISOString(), shopify, list: listOut, sched,
      desk: { used: !!desk, seen: desk?.seen ? String(desk.seen) : "" }, backup: { at: bk?.at ? String(bk.at) : "" } });
  }

  if (action === "opened") {
    const ch = body.checks && typeof body.checks === "object" ? body.checks : {};
    const rec = { at: new Date().toISOString(), by: "POS staff " + clip(who.sub, 30), device: clip(body.device, 60),
      internet: !!ch.internet, printer: ch.printer == null ? null : !!ch.printer, scanner: ch.scanner == null ? null : !!ch.scanner, reader: ch.reader == null ? null : !!ch.reader, drawer: ch.drawer == null ? null : !!ch.drawer, note: clip(body.note, 200),
      st: Object.fromEntries(Object.entries(body.st && typeof body.st === "object" ? body.st : {}).filter(([k, v]) => /^[a-z]{2,12}$/.test(k) && ["ok", "warn", "bad", "hand", "wait"].includes(String(v))).slice(0, 20)) };
    for (let i = 0; i < 4; i++) {
      const { data: row } = await admin.from("app_docs").select("data,version").eq("key", "posopen").maybeSingle();
      const doc = (row?.data ?? { list: [] }) as { list: unknown[] };
      if (!Array.isArray(doc.list)) doc.list = [];
      doc.list = [rec, ...doc.list].slice(0, 60);
      if (!row) { const { error } = await admin.from("app_docs").insert({ key: "posopen", data: doc, version: 1, updated_by: "shopify-pos" }); if (!error) return json({ ok: true }); continue; }
      const { data: upd, error } = await admin.from("app_docs").update({ data: doc, version: row.version + 1, updated_at: new Date().toISOString(), updated_by: "shopify-pos" }).eq("key", "posopen").eq("version", row.version).select("version");
      if (!error && upd && upd.length) return json({ ok: true });
    }
    return json({ error: "busy" }, 409);
  }

  if (action === "track") {
    const { site, set } = await settings();
    const { data: row } = await admin.from("app_docs").select("data").eq("key", "wants").maybeSingle();
    // deno-lint-ignore no-explicit-any
    const board = WB.track(((row?.data as any)?.list ?? []), Date.now(), set, site);
    return json({ open: board.open.slice(0, 80).map(card), count: board.count, red: board.red, amber: board.amber, stages: WB.STAGES });
  }

  if (action === "move") {
    const id = clip(body.id, 40), to = clip(body.to, 10), when = new Date().toISOString();
    const out = await editWants((doc) => {
      const x = doc.list.find((w) => w && w.id === id);
      if (!x) return { error: "not-found" };
      const ch = WB.move(x, to, when, { ref: clip(body.ref, 60), why: clip(body.why, 20) });
      if (ch && to === "paid" && body.full) Object.assign(ch, { paidFull: true });
      if (!ch) return { error: "bad-move" };
      Object.assign(x, ch, { log: [...(Array.isArray(x.log) ? x.log : []), { to, at: when, by: "POS staff " + clip(who.sub, 30) }].slice(-20) });
      return { ok: true, stage: WB.stageOf(x) };
    });
    // deno-lint-ignore no-explicit-any
    const o = out as any;
    return o.error ? json(o, o.error === "busy" ? 409 : 400) : json(o);
  }
  return json({ error: "unknown-action" }, 400);
});
