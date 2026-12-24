// Supabase Edge Function "meeting-notes": sorts the words of an ordinary meeting into decisions, to-dos, open questions
// and other points (app/meetings.js). Managers and the owner only.
//   - HR and one-on-one talks are refused here too, not only in the app (ALLOWED_KINDS in shape.mjs).
//   - It gets words, never sound, and stores nothing. The person checks the notes before the app saves them.
//   - The app has a no-AI way that always works (app/lib/minutes.js); this is an extra.
//   - The Anthropic API key lives only here, as the secret ANTHROPIC_API_KEY.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";
import { AiCapError, metered } from "../_shared/aimeter.mjs";
import { ALLOWED_KINDS, checkNotes, SCHEMA, SYSTEM } from "./shape.mjs";

const MODEL = Deno.env.get("NOTE_MODEL") ?? "claude-sonnet-5-5";
const MAX_CHARS = 60_000; // about an hour of talk
const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: user } = await db.auth.getUser();
  if (!user?.user?.email) return json({ error: "signin" }, 401);
  const { data: role } = await db.rpc("my_role");
  if (role !== "manager" && role !== "owner") return json({ error: "manager-only" }, 403);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad-json" }, 400);
  }
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (body?.ping) return json({ ok: !!apiKey });
  if (!apiKey) return json({ error: "not-configured" }, 503);
  if (!ALLOWED_KINDS.includes(String(body?.kind))) return json({ error: "private-talk" }, 403);

  // The store's AI switch (supabase/facts.sql): "No AI" and "Only my own AI" both mean nothing is sent from here.
  const site =
    String(body.site ?? "main")
      .replace(/[^a-z0-9_-]/gi, "")
      .slice(0, 40) || "main";
  const { data: mode, error: modeErr } = await db.rpc("ai_help_mode", { p_site: site });
  if (!modeErr && mode != null && mode !== "built") return json({ error: "ai-off" }, 403);

  const words = String(body.words ?? "").trim();
  if (!words) return json({ error: "no-input" }, 400);
  if (words.length > MAX_CHARS) return json({ error: "too-long" }, 413);
  const people = (Array.isArray(body.people) ? body.people : []).slice(0, 40).map(n => String(n).slice(0, 60));
  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(body.today))
    ? String(body.today)
    : new Date().toISOString().slice(0, 10);

  // Daily limit per person (supabase/secure.sql), so a stolen login can't run up the bill.
  const { data: take, error: takeErr } = await db.rpc("ai_take", { p_kind: "meeting-notes" });
  if (takeErr) return json({ error: "not-set-up", hint: "Run supabase/secure.sql in Supabase once." }, 503);
  if (!take?.ok) return json({ error: "limit", limit: take?.limit ?? 0 }, 429);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const client = metered(new Anthropic({ apiKey }), admin, "meeting-notes", user?.user?.email);
  try {
    // deno-lint-ignore no-explicit-any
    const params: any = {
      model: MODEL,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: `Today is ${today}. People there: ${people.join(", ") || "not listed"}.\n\n<words>\n${words.replace(/[<>]/g, " ")}\n</words>`,
        },
      ],
    };
    const res = await client.beta.messages.create(params);
    if (res.stop_reason === "refusal") return json({ error: "refused" }, 422);
    // deno-lint-ignore no-explicit-any
    const block = res.content.find((b: any) => b.type === "text");
    if (!block) return json({ error: "no-output" }, 502);
    // deno-lint-ignore no-explicit-any
    return json(checkNotes(JSON.parse((block as any).text), people));
  } catch (e) {
    if (e instanceof SyntaxError) return json({ error: "bad-output" }, 502);
    if (e instanceof AiCapError) return json({ error: e.code }, e.status);
    if (e instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "bad-key" }, 503);
    if (e instanceof Anthropic.APIError) return json({ error: "api", status: e.status }, 502);
    return json({ error: "server" }, 500);
  }
});
