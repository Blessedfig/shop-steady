// Supabase Edge Function "social-post": sends one OK'd post from the app to the store's Facebook Page, Instagram
// business account and/or Pinterest board, through each network's official API (data: supabase/social.sql).
// Only the owner, signed in, can call it: staff and managers can draft and OK posts in the app, but nothing goes
// public from here unless the owner taps "Post now". The tokens are read here with the server key and never leave.
// Steps: check the owner and the post > put the photo in the public social-photos bucket (Instagram and Pinterest
// fetch it from there) > post to each network > write each result to social_log > tell the app what happened.
// No secrets of its own: SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are set by Supabase.
// Optional: ALLOWED_ORIGIN (the app's web address; default https://blessedfig.github.io).
import { createClient } from "npm:@supabase/supabase-js@2";
import { check, POSTERS } from "./networks.js";

const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: u } = await asUser.auth.getUser();
  const email = u?.user?.email;
  if (!email) return json({ error: "signin" }, 401);
  const { data: role } = await asUser.rpc("my_role");
  if (role !== "owner") return json({ error: "owner-only" }, 403);

  // deno-lint-ignore no-explicit-any
  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad-json" }, 400);
  }
  const p = check(body);
  if ("error" in p && p.error) return json({ error: p.error }, 400);

  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: accts, error } = await admin
    .from("social_accounts")
    .select("network, account_id, token")
    .eq("site", p.site)
    .in("network", p.nets);
  if (error) return json({ error: "accounts", detail: error.message }, 502);
  // deno-lint-ignore no-explicit-any
  const byNet: Record<string, any> = {};
  (accts ?? []).forEach((a: any) => {
    byNet[a.network] = a;
  });

  // The photo goes up once; every network gets the same public address.
  let imageUrl = "";
  if (p.image) {
    const bin = Uint8Array.from(atob(p.image.b64), c => c.charCodeAt(0));
    const path = `${p.site}/${p.post_id}-${Date.now()}.${p.image.type === "png" ? "png" : "jpg"}`;
    const up = await admin.storage
      .from("social-photos")
      .upload(path, bin, { contentType: "image/" + p.image.type, upsert: false });
    if (up.error) return json({ error: "photo-upload", detail: up.error.message }, 502);
    imageUrl = admin.storage.from("social-photos").getPublicUrl(path).data.publicUrl;
  }

  // deno-lint-ignore no-explicit-any
  const results: Record<string, any> = {};
  for (const n of p.nets) {
    const a = byNet[n];
    // deno-lint-ignore no-explicit-any
    let r: any;
    if (!a) r = { ok: false, error: "not connected" };
    else {
      try {
        r = await POSTERS[n as keyof typeof POSTERS](fetch, a, {
          caption: p.caption,
          title: p.title,
          link: p.link,
          imageUrl,
        });
      } catch (e) {
        r = { ok: false, error: "could not reach " + n + ": " + String((e as Error).message || e).slice(0, 120) };
      }
    }
    results[n] = r;
    await admin.from("social_log").insert({
      site: p.site,
      post_id: p.post_id,
      network: n,
      ok: !!r.ok,
      url: r.url ?? null,
      detail: r.ok ? r.id : r.error,
      by_email: email.toLowerCase(),
    });
  }
  return json({ results });
});
