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
        const r = await fetch("https://openlibrary.org/search.json?limit=6&fields=title,author_name,isbn,publisher,first_publish_year&q=" + encodeURIComponent(q), { signal: AbortSignal.timeout(8000) });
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
    return json({ open, last30: { asked: recent.length, declined } });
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
      list: Number(r.list) || 0, price: Number(r.price) || 0, deposit: Number(r.deposit) || 0, needBy: clip(r.needBy, 10), why: "", pick, seen: [], said: clip(r.said, 2000), agreed: !!r.agreed };
    // add to the shared "wants" list; a few tries in case a phone saves the same list at the same moment
    for (let i = 0; i < 4; i++) {
      const { data: row } = await admin.from("app_docs").select("data,version").eq("key", "wants").maybeSingle();
      const doc = (row?.data ?? { list: [] }) as { list: unknown[] };
      if (!Array.isArray(doc.list)) doc.list = [];
      doc.list.unshift(x);
      if (!row) { const { error } = await admin.from("app_docs").insert({ key: "wants", data: doc, version: 1, updated_by: "shopify-pos" }); if (!error) return json({ ok: true, id: x.id }); continue; }
      const { data: upd, error } = await admin.from("app_docs").update({ data: doc, version: row.version + 1, updated_at: new Date().toISOString(), updated_by: "shopify-pos" }).eq("key", "wants").eq("version", row.version).select("version");
      if (!error && upd && upd.length) return json({ ok: true, id: x.id });
    }
    return json({ error: "busy" }, 409);
  }
  return json({ error: "unknown-action" }, 400);
});
