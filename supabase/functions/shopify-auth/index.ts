// Supabase Edge Function "shopify-auth": connects the store's own Shopify app (made in Shopify's Dev Dashboard,
// custom distribution to this one store) and keeps the access token on the server.
//   POST {action:"start", shop}  from the app, owner only: returns Shopify's approval page URL.
//   GET  ?shop&hmac&...           Shopify opens this when the app is installed from its install link: we check
//                                 Shopify's signature and send the owner on to the approval page.
//   GET  ?code&state&hmac&shop    Shopify's answer after the owner approves: we check the signature and the
//                                 one-time state, swap the code for an access token, and store it in
//                                 shopify_conn (no one can read that table from the web).
// Apps made since December 1, 2026 must ask for access that ends (expiring=1): it lasts an hour and comes with a key
// that renews it, kept beside it. ../_shared/shopify-token.ts renews it. Shopify gives these to older apps too.
// https://shopify.dev/changelog/posts/expiring-offline-access-tokens-required-for-new-custom-apps-as-of-december-1-2026
// The shop being connected waits inside the one-time state until Shopify hands over its token; until then the store that
// is connected now stays as it is. Changing to a different shop only works when the owner started it in the app, and
// a signed link older than 10 minutes is refused, so an old install link can't move the store somewhere else.
// Secrets (Supabase > Edge Functions > Secrets, added by the owner): SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET.
// "Verify JWT with legacy secret" must be OFF: Shopify's redirects carry no sign-in; this code checks everything.
import { createClient } from "npm:@supabase/supabase-js@2";
import { askShopify, tokenRow } from "../_shared/shopify-token.ts";

const APP_URL = Deno.env.get("APP_URL") ?? "https://blessedfig.github.io/shop-steady/app/";
const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
// read_shopify_payments_accounts + _payouts: Shopify Capital repayments for the owner's books (books.sql).
// read/write_publications: the online-store rules (online-store.sql) publish and unpublish listings.
// write_customers: Customer memory adds counter customers (name, email, phone, group tags; never notes) to Shopify.
// read_customers + read/write_discounts: store rewards (rewards.sql) match sales to members and make single-use reward codes.
// write_draft_orders: a customer's pay link for a special order (shopify-sync paylink, Dec 11 2026).
// Stores that connected before must connect again once to grant the new scopes; the sync skips those parts until then.
const SCOPES =
  "read_products,write_products,read_inventory,write_inventory,read_orders,read_returns,read_locations,read_shopify_payments_accounts,read_shopify_payments_payouts,read_publications,write_publications,read_customers,write_customers,read_discounts,write_discounts,write_draft_orders";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const back = (msg: string) => Response.redirect(APP_URL + "#/shopify/" + encodeURIComponent(msg), 302);
const SHOP_RE = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;

async function hmacHex(secret: string, msg: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}
function sameText(a: string, b: string) {
  // constant-time compare
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
// Shopify signs the query string: every parameter except hmac, sorted, joined as k=v&k=v.
async function signedByShopify(u: URL, secret: string) {
  const hmac = u.searchParams.get("hmac") ?? "";
  const parts = [...u.searchParams.entries()]
    .filter(([k]) => k !== "hmac" && k !== "signature")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  return hmac.length === 64 && sameText(await hmacHex(secret, parts), hmac.toLowerCase());
}
// Shopify stamps every link it signs with the time, in seconds.
const freshLink = (u: URL) => {
  const age = Date.now() / 1000 - Number(u.searchParams.get("timestamp") || NaN);
  return age < 10 * 60 && age > -5 * 60;
};
// oauth_state holds "<random>|<shop>|<owner or link>": who asked for which shop.
type Pending = { state: string; shop: string; byOwner: boolean };
const readPending = (c: { oauth_state?: string; state_at?: string } | null): Pending | null => {
  const [state, shop, from] = String(c?.oauth_state ?? "").split("|");
  const live = c?.state_at && Date.now() - new Date(c.state_at).getTime() < 15 * 60 * 1000;
  return state && shop && live ? { state, shop, byOwner: from === "owner" } : null;
};
const randomState = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(24)))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const clientId = Deno.env.get("SHOPIFY_CLIENT_ID"),
    secret = Deno.env.get("SHOPIFY_CLIENT_SECRET");
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const self = url + "/functions/v1/shopify-auth";
  const approveUrl = (shop: string, state: string) =>
    `https://${shop}/admin/oauth/authorize?client_id=${encodeURIComponent(clientId!)}&scope=${encodeURIComponent(SCOPES)}&redirect_uri=${encodeURIComponent(self)}&state=${state}`;
  const newState = async (shop: string, byOwner: boolean) => {
    const state = randomState();
    await admin
      .from("shopify_conn")
      .update({ oauth_state: [state, shop, byOwner ? "owner" : "link"].join("|"), state_at: new Date().toISOString() })
      .eq("id", 1);
    return state;
  };

  if (req.method === "POST") {
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: u } = await asUser.auth.getUser();
    if (!u?.user?.email) return json({ error: "signin" }, 401);
    const { data: role } = await asUser.rpc("my_role");
    if (role !== "owner") return json({ error: "owner-only" }, 403);
    if (!clientId || !secret) return json({ error: "not-configured" }, 503);
    // deno-lint-ignore no-explicit-any
    let body: any;
    try {
      body = await req.json();
    } catch {
      return json({ error: "bad-json" }, 400);
    }
    const shop = String(body.shop ?? "")
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, "");
    if (!SHOP_RE.test(shop)) return json({ error: "bad-shop", hint: "Use the store's .myshopify.com address." }, 400);
    await admin.from("shopify_conn").update({ installed_by: u.user.email.toLowerCase() }).eq("id", 1);
    return json({ url: approveUrl(shop, await newState(shop, true)) });
  }
  if (req.method !== "GET") return json({ error: "method" }, 405);
  if (!clientId || !secret) return back("not-configured");

  const u = new URL(req.url),
    shop = (u.searchParams.get("shop") ?? "").toLowerCase();
  if (!SHOP_RE.test(shop) || !(await signedByShopify(u, secret))) return back("bad-signature");
  if (!freshLink(u)) return back("expired");
  const { data: conn } = await admin
    .from("shopify_conn")
    .select("oauth_state,state_at,shop,access_token")
    .eq("id", 1)
    .single();
  const pending = readPending(conn);
  const ownerAsked = !!pending?.byOwner && pending.shop === shop;
  // connected already: only the same shop again, unless the owner asked for this one
  if (conn?.access_token && conn.shop && conn.shop !== shop && !ownerAsked) return back("different-shop");
  const code = u.searchParams.get("code");
  if (!code) return Response.redirect(approveUrl(shop, await newState(shop, ownerAsked)), 302); // opened from the install link

  if (!pending || pending.shop !== shop || !sameText(pending.state, u.searchParams.get("state") ?? ""))
    return back("expired");
  // A database one update behind has nowhere to keep the renewal key: ask the old way then (42703 = no such column).
  const { error: old } = await admin.from("shopify_conn").select("refresh_token,relink_at").eq("id", 1).single();
  if (old && old.code !== "42703") return back("not-saved");
  const asked = Date.now();
  // deno-lint-ignore no-explicit-any
  let t: any = null;
  try {
    const r = await askShopify(shop, old ? { code } : { code, expiring: "1" });
    if (r.ok) t = await r.json();
  } catch {
    /* no answer: said below */
  }
  if (!t?.access_token) return back("token-failed");
  const { error } = await admin
    .from("shopify_conn")
    .update({
      shop,
      ...(old ? { access_token: t.access_token } : tokenRow(t, asked)),
      scope: t.scope ?? "",
      installed_at: new Date().toISOString(),
      oauth_state: null,
      state_at: null,
      full_at: null,
      orders_at: null,
      bulk_id: null,
    })
    .eq("id", 1);
  if (error) return back("not-saved");
  await admin
    .from("shopify_sync_log")
    .insert({ kind: "connect", ok: true, note: "Connected " + shop + " (" + (t.scope ?? "") + ")" });
  return back("connected");
});
