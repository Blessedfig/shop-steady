// Supabase Edge Function "site-publish": saves the store website's home page settings (site.json: section order,
// hidden sections, top notice) from the app's Website screen (app/website.js) to the website's GitHub repository,
// as one commit; GitHub Pages then puts it live in about a minute.
// Who: the owner, or a person on the store's social team with "may change the website" (supabase/social-hub.sql).
// The GitHub token (fine-grained, Contents read and write on that one repository only) is saved by the owner in
// site_settings and read here with the server key; it never reaches a phone.
// Optional: ALLOWED_ORIGIN (the app's web address; default https://blessedfig.github.io).
import { createClient } from "npm:@supabase/supabase-js@2";
import { allowed, check, load, merge, save } from "./site.js";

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
  const { data: team } = await admin.from("social_team").select("active, can_site").eq("site", p.site).eq("email", email).maybeSingle();
  if (!allowed(role, team)) return json({ error: "no-site" }, 403);
  const { data: cfg } = await admin.from("site_settings").select("repo, branch, token").eq("site", p.site).maybeSingle();
  if (!cfg) return json({ error: "not-set-up" }, 400);

  const cur = await load(fetch, cfg);
  if ("error" in cur) return json({ ok: false, error: cur.error });
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date());
  const next = merge(cur.json, p.edits, today);
  if ("error" in next) return json({ ok: false, error: next.error });
  const r = await save(fetch, cfg, cur.sha, next, email);
  return json(r);
});
