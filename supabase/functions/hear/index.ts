// Supabase Edge Function "hear": one stretch of counter talk in, its words out, for app/hearing.js.
//   - The sound goes to OpenAI's transcription service and is gone when the answer is back. Nothing here saves or logs
//     sound or words. OpenAI's data page (checked Dec 26 2026) lists /v1/audio/transcriptions as not used for training
//     and not kept. Check it again before switching this on: https://developers.openai.com/api/docs/guides/your-data
//   - The key lives only here, as the secret OPENAI_API_KEY. Without it the app uses the device's own listening.
//   - $0.0045 a minute (Dec 2026). It counts against the same monthly AI budget as everything else.
import { createClient } from "npm:@supabase/supabase-js@2";
import { AiCapError, gate } from "../_shared/aimeter.mjs";

const MODEL = "gpt-transcribe";
const USD_A_MINUTE = 0.0045;
const MOST = 1_500_000; // bytes: 20 seconds is 640,000
const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// The store's AI help switch, as in order-listen: with "No AI" or "Only my own AI" nothing is sent.
// deno-lint-ignore no-explicit-any
async function aiOff(db: any, site?: unknown): Promise<boolean> {
  const s =
    String(site ?? "main")
      .replace(/[^a-z0-9_-]/gi, "")
      .slice(0, 40) || "main";
  const { data, error } = await db.rpc("ai_help_mode", { p_site: s });
  return !error && data != null && data !== "built";
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const key = Deno.env.get("OPENAI_API_KEY");
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: u } = await db.auth.getUser();
  if (!u?.user?.email) return json({ error: "signin" }, 401);
  const { data: member } = await db.rpc("is_desk_member"); // from supabase/setup.sql
  if (!member) return json({ error: "not-member" }, 403);
  if (Number(req.headers.get("content-length") ?? 0) > MOST + 20_000) return json({ error: "too-long" }, 413);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ error: "bad-form" }, 400);
  }
  if (await aiOff(db, form.get("site"))) return json({ error: "ai-off" }, 403);
  if (form.get("ping")) return json({ ok: !!key });
  if (!key) return json({ error: "not-configured" }, 503);
  const sound = form.get("sound");
  if (!(sound instanceof File) || sound.size < 1000) return json({ error: "no-input" }, 400);
  if (sound.size > MOST) return json({ error: "too-long" }, 413);
  const bytes = new Uint8Array(await sound.arrayBuffer());
  const tag = (a: number) => String.fromCharCode(...bytes.slice(a, a + 4));
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return json({ error: "no-input" }, 400);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  try {
    await gate(admin);
  } catch (e) {
    if (e instanceof AiCapError) return json({ error: e.code }, e.status);
    return json({ error: "server" }, 500);
  }
  // daily limit per person (supabase/secure.sql)
  const { data: take, error: takeErr } = await db.rpc("ai_take", { p_kind: "hear" });
  if (takeErr) return json({ error: "not-set-up" }, 503);
  if (!take?.ok) return json({ error: "limit", limit: take?.limit ?? 0 }, 429);

  const out = new FormData();
  out.append("model", MODEL);
  out.append("file", new File([bytes], "talk.wav", { type: "audio/wav" }));
  out.append("languages[]", "en");
  out.append(
    "prompt",
    "Two or more people talking at a bookstore counter. Book and series titles, authors, volume numbers, people's names, dates and phone numbers come up.",
  );
  String(form.get("terms") ?? "")
    .split("\n")
    .map(t => t.replace(/[<>\r]/g, " ").trim().slice(0, 50))
    .filter(Boolean)
    .slice(0, 40)
    .forEach(t => out.append("keywords[]", t));
  try {
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: "Bearer " + key },
      body: out,
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 401) return json({ error: "bad-key" }, 503);
    if (res.status === 429) return json({ error: "busy" }, 429);
    if (!res.ok) return json({ error: "api", status: res.status }, 502);
    const { text } = await res.json();
    // 16 bit at 16,000 a second is 32,000 bytes a second
    const usd = ((bytes.length - 44) / 32_000 / 60) * USD_A_MINUTE;
    try {
      await admin.rpc("ok_spend_add", { p_job: "hear", p_model: MODEL, p_in: 0, p_out: 0, p_usd: usd });
    } catch {
      /* never lose the words because the meter couldn't write */
    }
    return json({ text: String(text ?? "").slice(0, 4000) });
  } catch {
    return json({ error: "api" }, 502);
  }
});
