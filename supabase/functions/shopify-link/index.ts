// Supabase Edge Function "shopify-link": a store's side of the public Shopify app (docs/SHOPIFY-HUB.md).
//   From the app, owner only:  {action:"code"}     -> a connect code to type into Downtown Stube inside Shopify admin
//   From shopify-hub only (it sends the key the two of them share):
//     {do:"hold", shop, force}                     the hub is about to get new access: don't renew the old one meanwhile
//     {do:"connect", shop, token}                  save the shop and its access, and end the hold
//     {do:"release", shop}                         it got none: end the hold
//     {do:"uninstalled", shop, at}                 the app was removed: drop the access at once
//     {do:"data", id, shop, customer, orders}      a customer asked what is held: gather it for the owner to answer
//     {do:"erase", id, shop, customer, orders}     a customer asked to be deleted: do it now
//     {do:"shop", id, shop, at}                    48 hours after removal: delete everything that came from Shopify
// "Verify JWT" must be OFF: the hub has no sign-in here; this code checks its key, or the person.
import { createClient } from "npm:@supabase/supabase-js@2";
import { callHub, fromHub, good, tokenRow } from "../_shared/shopify-token.ts";
import { AREAS, find, forget, forgetPos } from "../_shared/forget.js";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  // deno-lint-ignore no-explicit-any
  let body: any; try { body = await req.json(); } catch { return json({ error: "bad-json" }, 400); }

  if (!req.headers.get("x-hub-key")) {
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: u } = await asUser.auth.getUser();
    if (!u?.user?.email) return json({ error: "signin" }, 401);
    const { data: role } = await asUser.rpc("my_role");
    if (role !== "owner") return json({ error: "owner-only" }, 403);
    if (body.action !== "code") return json({ error: "action" }, 400);
    const r = await callHub({ action: "code" });
    return r.status === 200 ? json(r.body) : json({ error: r.body.error ?? "hub" }, r.status === 503 ? 503 : 502);
  }

  if (!fromHub(req)) return json({ error: "bad-key" }, 401);
  const { data: conn } = await admin.from("shopify_conn").select("*").eq("id", 1).single();
  if (!conn) return json({ error: "no-conn" }, 500);
  const log = (note: string) => admin.from("shopify_sync_log").insert({ kind: "connect", ok: true, note });
  const must = (r: { error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); };

  try {
    // one store, one shop: never mix two shops' sales in one database
    if (["hold", "release", "connect"].includes(body.do) && conn.shop && conn.shop !== body.shop) return json({ error: "other-shop" }, 409);
    // Shopify retires the other result when new access is fetched and old access is renewed at the same moment, so the
    // hub takes the same claim freshToken() uses. Access that still works is left alone unless the hub insists.
    if (body.do === "hold") {
      if (!body.force && conn.access_token && good(conn)) return json({ ok: true, skip: true });
      const { data: mine, error } = await admin.from("shopify_conn").update({ refreshing_at: new Date().toISOString() }).eq("id", 1).or(`refreshing_at.is.null,refreshing_at.lt.${new Date(Date.now() - 30000).toISOString()}`).select("id");
      if (error) throw new Error(error.message);
      return mine?.length ? json({ ok: true }) : json({ error: "busy" }, 409);
    }
    if (body.do === "release") {
      must(await admin.from("shopify_conn").update({ refreshing_at: null }).eq("id", 1));
      return json({ ok: true });
    }
    if (body.do === "connect") {
      if (!body.token?.access_token) return json({ error: "no-token" }, 400);
      const fresh = conn.access_token && !conn.uninstalled_at ? {} : { installed_at: new Date().toISOString(), full_at: null, orders_at: null, bulk_id: null };
      must(await admin.from("shopify_conn").update({ shop: body.shop, ...tokenRow(body.token), ...fresh, refreshing_at: null, uninstalled_at: null, oauth_state: null, state_at: null }).eq("id", 1));
      await log("Connected " + body.shop + " (" + (body.token.scope ?? "") + ")");
      return json({ ok: true });
    }
    if (conn.shop !== body.shop) return json({ ok: true, note: "not this store's shop" });

    if (body.do === "uninstalled") {
      must(await admin.from("shopify_conn").update({ access_token: null, refresh_token: null, token_expires_at: null, refresh_expires_at: null, uninstalled_at: body.at ?? new Date().toISOString() }).eq("id", 1));
      await log("The app was removed in Shopify");
      return json({ ok: true });
    }

    const id = String(body.id ?? "").slice(0, 100);
    if (!id) return json({ error: "no-id" }, 400);
    const { data: seen } = await admin.from("privacy_requests").select("id").eq("id", id).maybeSingle();
    if (seen) return json({ ok: true, note: "already done" });

    if (body.do === "shop") {
      if (conn.access_token) return json({ ok: true, note: "connected again" });
      must(await admin.rpc("shopify_forget_shop"));
      const n = await editDoc("wants", (d) => { const r = forgetPos(d); return r.n ? r : null; });
      await scrubHistory((docs) => { const r = forgetPos(docs.wants); return r.n ? { wants: r.doc } : {}; }, ["wants"]);
      must(await admin.from("privacy_requests").insert({ id, kind: "shop", note: `Shopify data deleted 48 hours after the app was removed. ${n} counter requests lost their name and contact.`, done_at: new Date().toISOString(), done_by: "automatic" }));
      return json({ ok: true });
    }

    const c = body.customer ?? {};
    const who = { id: Number(c.id) || null, email: String(c.email ?? "").slice(0, 200), phone: String(c.phone ?? "").slice(0, 40) };
    const orders = (Array.isArray(body.orders) ? body.orders : []).map(Number).filter((x: number) => Number.isSafeInteger(x)).slice(0, 5000);
    const args = { p_id: who.id, p_email: who.email, p_phone: who.phone, p_orders: orders };
    const read = async () => Object.fromEntries(((await admin.from("app_docs").select("key,data").in("key", AREAS)).data ?? []).map((r: { key: string; data: unknown }) => [r.key, r.data]));

    if (body.do === "data") {
      const r = await admin.rpc("shopify_customer_held", args); must(r);
      must(await admin.from("privacy_requests").insert({ id, kind: "data", who: [who.email, who.phone].filter(Boolean).join(" · ") || "Shopify customer " + who.id, held: { shopify: r.data, app: find(await read(), who) } }));
      return json({ ok: true });
    }
    if (body.do === "erase") {
      // the app's own records first: they need Shopify's customer id, which the next step removes
      const docs = await read(), first = forget(docs, who, null); let n = 0;
      for (const key of AREAS) if (docs[key]) n += await editDoc(key, (d) => { const r = forget({ ...docs, [key]: d }, who, first.ids); return r.docs[key] ? { doc: r.docs[key], n: 1 } : null; });
      // kept older copies (Undo) would bring them back
      await scrubHistory((d) => forget(d, who, first.ids).docs, AREAS);
      const r = await admin.rpc("shopify_forget_customer", args); must(r);
      const rewards = Number(r.data?.rewards ?? 0);
      must(await admin.from("privacy_requests").insert({ id, kind: "erase", who: rewards ? [who.email, who.phone].filter(Boolean).join(" · ") : null,
        note: `Deleted ${r.data?.customers ?? 0} Shopify customer record, took the name off ${r.data?.orders ?? 0} sales, cleaned ${first.n} records in the app.` + (rewards ? " They also have a rewards account: remove it, unless they want to keep it." : ""),
        ...(rewards ? {} : { done_at: new Date().toISOString(), done_by: "automatic" }) }));
      return json({ ok: true });
    }
    return json({ error: "action" }, 400);
  } catch (e) { return json({ error: (e as Error).message.slice(0, 200) }, 500); }

  // Change one shared area without losing what someone else saves at the same moment.
  // deno-lint-ignore no-explicit-any
  async function editDoc(key: string, fn: (d: any) => { doc: any; n: number } | null): Promise<number> {
    for (let i = 0; i < 6; i++) {
      const { data: row } = await admin.from("app_docs").select("data,version").eq("key", key).maybeSingle();
      const out = row ? fn(row.data) : null;
      if (!out) return 0;
      const { data: done, error } = await admin.from("app_docs").update({ data: out.doc, version: row!.version + 1, updated_at: new Date().toISOString(), updated_by: "privacy" }).eq("key", key).eq("version", row!.version).select("version");
      if (error) throw new Error(error.message);
      if (done?.length) return out.n;
    }
    throw new Error("busy");
  }
  // deno-lint-ignore no-explicit-any
  async function scrubHistory(fn: (docs: Record<string, any>) => Record<string, any>, keys: string[]) {
    const { data: old, error } = await admin.from("app_docs_history").select("id,key,data").in("key", keys);
    if (error) throw new Error(error.message);
    for (const h of old ?? []) { const d = fn({ [h.key]: h.data })[h.key]; if (d) must(await admin.from("app_docs_history").update({ data: d }).eq("id", h.id)); }
  }
});
