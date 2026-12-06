// Supabase Edge Function "setup-check": tells the owner's "Finish setup" screen (app/golive.js) which keys are saved
// in Supabase > Edge Functions > Secrets. It answers yes/no per key name only; it never returns a key's value.
// Owner only (public.my_role() = 'owner'). That it answers at all also shows the functions were deployed.
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Keys the app can use. "need" ones are on the owner's setup list; the rest show as optional extras.
const KEYS: Record<string, string[]> = {
  shopify: ["SHOPIFY_CLIENT_ID", "SHOPIFY_CLIENT_SECRET"],
  ai: ["ANTHROPIC_API_KEY"],
  email_orders: ["RESEND_API_KEY", "ORDER_FROM"],
  zoho_watch: ["ZOHO_CLIENT_ID", "ZOHO_CLIENT_SECRET", "ZOHO_REFRESH_TOKEN", "ZOHO_ACCOUNT_ID"],
  gmail_watch: ["GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN"],
  phone: ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "PHONE_STRIPE_KEY"],
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: u } = await asUser.auth.getUser();
  if (!u?.user?.email) return json({ error: "signin" }, 401);
  const { data: role } = await asUser.rpc("my_role");
  if (role !== "owner") return json({ error: "owner-only" }, 403);
  const set: Record<string, Record<string, boolean>> = {};
  for (const [group, names] of Object.entries(KEYS)) {
    set[group] = {};
    for (const n of names) set[group][n] = !!(Deno.env.get(n) ?? "").trim();
  }
  return json({ ok: true, keys: set, version: "2026-12-06" });
});
