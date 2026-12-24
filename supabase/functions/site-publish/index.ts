// Supabase Edge Function "site-publish": saves the store website's home page settings (site.json: section order,
// hidden sections, top notice) from the app's Website screen (app/website.js) to the website's GitHub repository,
// as one commit; GitHub Pages then puts it live in about a minute.
// Who: the owner, or a person on the store's social team with "may change the website" (supabase/social-hub.sql).
// The GitHub token (fine-grained, Contents read and write on that one repository only) is saved by the owner in
// site_settings and read here with the server key; it never reaches a phone.
// Optional: ALLOWED_ORIGIN (the app's web address; default https://blessedfig.github.io).
import { createClient } from "npm:@supabase/supabase-js@2";
import { allowed, check, load, lookSite, merge, save, savedAddress } from "./site.js";

const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const lookAt = new Map<string, number>(); // one look per store every 15 seconds (per server copy)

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
  // "Is it up?" (council r113): any member of the store; the address comes from the store's saved data, not the caller.
  if (body && body.look) {
    if (!/^[a-z0-9_-]{1,30}$/.test(String(body.site || ""))) return json({ error: "bad-site" }, 400);
    const { data: role } = await asUser.rpc("my_role");
    if (!role) return json({ error: "members-only" }, 403);
    const last = lookAt.get(body.site) ?? 0;
    if (Date.now() - last < 15000) return json({ status: "unknown", why: "too-soon", at: new Date().toISOString() });
    lookAt.set(body.site, Date.now());
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: doc } = await admin.from("app_docs").select("data").eq("key", "social").maybeSingle();
    const { data: fact } = await admin.from("store_facts").select("val").eq("site", body.site).eq("key", "business.website").maybeSingle();
    const addr = savedAddress(doc?.data, typeof fact?.val === "string" ? fact.val : "", body.site);
    if (!addr) return json({ status: "unknown", why: "address", at: new Date().toISOString() });
    const resolve = async (h: string) => {
      const a = await Deno.resolveDns(h, "A").catch(() => [] as string[]);
      const b = await Deno.resolveDns(h, "AAAA").catch(() => [] as string[]);
      return [...a, ...b];
    };
    const out = await lookSite(fetch, resolve, addr);
    // the last change, from GitHub, when the owner connected the repository (token stays here)
    const { data: cfg } = await admin.from("site_settings").select("repo, branch, token").eq("site", body.site).maybeSingle();
    if (cfg && /^[\w.-]+\/[\w.-]+$/.test(cfg.repo)) {
      try {
        const r = await fetch(`https://api.github.com/repos/${cfg.repo}/commits?per_page=1&sha=${encodeURIComponent(cfg.branch || "main")}`,
          { headers: { Authorization: "Bearer " + cfg.token, Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(5000) });
        if (r.ok) { const j = (await r.json())[0]; if (j) Object.assign(out, { last: { at: j.commit.committer.date, msg: String(j.commit.message || "").split("\n")[0].slice(0, 90), url: j.html_url } }); }
      } catch { /* no last change */ }
    }
    return json(out);
  }
  const p = check(body);
  if ("error" in p && p.error) return json({ error: p.error }, 400);

  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: role } = await asUser.rpc("my_role");
  if (!role) return json({ error: "no-site" }, 403); // left the team: a social team row left behind doesn't count
  const { data: team } = await admin.from("social_team").select("active, can_site").eq("site", p.site).eq("email", email).maybeSingle();
  if (!allowed(role, team)) return json({ error: "no-site" }, 403);
  const { data: cfg } = await admin.from("site_settings").select("repo, branch, token").eq("site", p.site).maybeSingle();
  if (!cfg) return json({ error: "not-set-up" }, 400);

  const cur = await load(fetch, cfg);
  if ("error" in cur) return json({ ok: false, error: cur.error });
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date());
  const next = merge(cur.json, p.edits, today);
  if ("error" in next) return json({ ok: false, error: next.error });
  const r = await save(fetch, cfg, cur.sha, next);
  return json(r);
});
