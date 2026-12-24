// Supabase Edge Function "social-feed": the Social hub's live view of the store's own Facebook Page, Instagram and
// Pinterest board (app/socialhub.js), using the tokens the owner saved for "Post now" (supabase/social.sql).
//   action "summary": followers, the latest posts with their numbers, and the newest comments from customers
//   action "reply":   answers one Facebook or Instagram comment as the store, and logs it (social_log)
// Who: the owner and store managers, plus anyone the owner put on the store's social team (supabase/social-hub.sql);
// replying needs the team's "may reply" tick. Tokens are read here with the server key and never leave.
// No secrets of its own: SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are set by Supabase.
// Optional: ALLOWED_ORIGIN (the app's web address; default https://blessedfig.github.io).
import { createClient } from "npm:@supabase/supabase-js@2";
import { allowed, check, READERS, reply } from "./feed.js";

const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: u } = await asUser.auth.getUser();
  const email = u?.user?.email?.toLowerCase();
  if (!email) return json({ error: "signin" }, 401);

  // deno-lint-ignore no-explicit-any
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "bad-json" }, 400); }
  const p = check(body);
  if ("error" in p && p.error) return json({ error: p.error }, 400);

  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: role } = await asUser.rpc("my_role");
  if (!role) return json({ error: "not-on-team" }, 403); // left the team: a social team row left behind doesn't count
  const { data: team } = await admin.from("social_team").select("active, can_reply").eq("site", p.site).eq("email", email).maybeSingle();
  if (!allowed(role, team, p.action)) return json({ error: p.action === "reply" ? "no-reply" : "not-on-team" }, 403);

  const { data: accts, error } = await admin.from("social_accounts").select("network, account_id, token").eq("site", p.site);
  if (error) return json({ error: "accounts", detail: error.message }, 502);

  if (p.action === "reply") {
    const a = (accts ?? []).find((x: { network: string }) => x.network === p.network);
    if (!a) return json({ error: "not-connected" }, 400);
    let r;
    try { r = await reply(fetch, p.network, a, p.comment_id, p.message); }
    catch (e) { r = { ok: false, error: "could not reach " + p.network + ": " + String((e as Error).message || e).slice(0, 120) }; }
    await admin.from("social_log").insert({ site: p.site, post_id: "reply-" + p.comment_id.slice(0, 50), network: p.network, ok: !!r.ok, url: null, detail: r.ok ? "reply " + r.id : r.error, by_email: email });
    return json(r);
  }

  // deno-lint-ignore no-explicit-any
  const nets: Record<string, any> = {};
  await Promise.all((accts ?? []).map(async (a: { network: string }) => {
    const read = READERS[a.network as keyof typeof READERS];
    if (!read) return;
    try { nets[a.network] = await read(fetch, a); }
    catch (e) { nets[a.network] = { ok: false, error: "could not reach " + a.network + ": " + String((e as Error).message || e).slice(0, 120) }; }
  }));
  return json({ at: new Date().toISOString(), nets });
});
