// Supabase Edge Function "rewards": the two customer steps that need the server (supabase/rewards.sql has the rest).
//   POST {action:"join", email}   no sign-in yet: makes the customer's sign-in if it does not exist, so the page can
//                                 email them a code. Open sign-ups in Supabase can stay off. Slowed down per email
//                                 and per hour (rewards_join_log).
//   POST {action:"redeem", reward_id}   signed-in customer: takes the points and makes a single-use Shopify discount
//                                 code (needs the write_discounts scope: reconnect Shopify once in the app). If Shopify
//                                 says no, the points go straight back.
// "Verify JWT with legacy secret" must be OFF: "join" has no sign-in; this code checks the person for "redeem".
import { createClient } from "npm:@supabase/supabase-js@2";
import { freshToken } from "../_shared/shopify-token.ts";

const API = Deno.env.get("SHOPIFY_API_VERSION") ?? "2026-07";
const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
// codes people can read out loud: no 0/O or 1/I
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => {
  const b = crypto.getRandomValues(new Uint8Array(8));
  return "FIG-" + [...b].map(x => ALPHA[x % ALPHA.length]).join("");
};

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  // deno-lint-ignore no-explicit-any
  let body: any;
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const action = String(body.action ?? "");

  if (action === "join") {
    const email = String(body.email ?? "")
      .trim()
      .toLowerCase();
    if (!EMAIL_RE.test(email)) return json({ error: "Check the email address" }, 400);
    const hourAgo = new Date(Date.now() - 3600e3).toISOString();
    const [{ count: all }, { count: mine }] = await Promise.all([
      admin.from("rewards_join_log").select("id", { count: "exact", head: true }).gte("at", hourAgo),
      admin.from("rewards_join_log").select("id", { count: "exact", head: true }).gte("at", hourAgo).eq("email", email),
    ]);
    if ((all ?? 0) > 120 || (mine ?? 0) >= 4) return json({ error: "Too many tries. Wait a bit and try again." }, 429);
    await admin.from("rewards_join_log").insert({ email });
    const { error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    // "already registered" is fine: a returning customer (or a staff member) just signs in
    if (error && !/already|exists|registered/i.test(error.message))
      return json({ error: "Could not start sign-up: " + error.message }, 500);
    return json({ ok: true });
  }

  if (action === "redeem") {
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: u } = await asUser.auth.getUser();
    if (!u?.user) return json({ error: "Sign in first" }, 401);
    const { data: conn } = await admin.from("shopify_conn").select("*").eq("id", 1).single();
    const token = await freshToken(admin, conn);
    if (!token) return json({ error: "The store has not connected Shopify yet. Ask at the counter." }, 409);
    if (!/write_discounts/.test(conn.scope ?? ""))
      return json(
        { error: "The store needs to reconnect Shopify before rewards can be used. Ask at the counter." },
        409,
      );

    const code = newCode();
    const { data: start, error: e1 } = await admin.rpc("rewards_start_redeem", {
      p_user: u.user.id,
      p_reward_id: String(body.reward_id ?? ""),
      p_code: code,
    });
    if (e1) return json({ error: e1.message }, 400);
    const r = start.reward;
    const value =
      r.kind === "percent"
        ? { percentage: Math.min(Number(r.value), 50) / 100 }
        : { discountAmount: { amount: Number(r.value).toFixed(2), appliesOnEachItem: false } };
    const input = {
      title: `${start.program}: ${r.title} (${code})`,
      code,
      startsAt: new Date(Date.now() - 60e3).toISOString(),
      endsAt: start.expires_at,
      context: { all: "ALL" },
      usageLimit: 1,
      appliesOncePerCustomer: false,
      customerGets: { value, items: { all: true } },
      combinesWith: { orderDiscounts: false, productDiscounts: false, shippingDiscounts: true },
    };
    let shopifyId: string | null = null,
      why = "";
    try {
      const res = await fetch(`https://${conn.shop}/admin/api/${API}/graphql.json`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
        body: JSON.stringify({
          query: `mutation($d: DiscountCodeBasicInput!) { discountCodeBasicCreate(basicCodeDiscount: $d) {
          codeDiscountNode { id } userErrors { field message } } }`,
          variables: { d: input },
        }),
      });
      const j = await res.json();
      const out = j.data?.discountCodeBasicCreate;
      shopifyId = out?.codeDiscountNode?.id ?? null;
      why =
        out?.userErrors?.map((x: { message: string }) => x.message).join("; ") ||
        j.errors?.map((x: { message: string }) => x.message).join("; ") ||
        (res.ok ? "" : "HTTP " + res.status);
    } catch (e) {
      why = (e as Error).message;
    }
    await admin.rpc("rewards_finish_redeem", { p_id: start.id, p_ok: !!shopifyId, p_shopify_id: shopifyId });
    if (!shopifyId) {
      await admin
        .from("shopify_sync_log")
        .insert({ kind: "rewards", ok: false, note: ("Reward code failed: " + why).slice(0, 500) });
      return json(
        { error: "Shopify could not make the code, so your points are back. Try again later or ask at the counter." },
        502,
      );
    }
    return json({ ok: true, code, title: r.title, expires_at: start.expires_at });
  }

  return json({ error: "unknown action" }, 400);
});
