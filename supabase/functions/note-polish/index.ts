// Supabase Edge Function "note-polish": turn a quick note written in someone's own words
// ("edna ate here, went out w guardian 3-5") into a clear, factual, professional note for the record.
//   - The AI only rewrites. It must not add facts, guesses or opinions. Anything a good report needs
//     that the note doesn't say (who, when, where, what happened next) comes back as questions in "missing".
//   - The app always keeps the original words next to the polished version, and the person picks which to save.
//   - The Anthropic API key lives only here, as the secret ANTHROPIC_API_KEY. Never put it in the repo or page.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";
import { AiCapError, metered } from "../_shared/aimeter.mjs";

// AI help switch (Dec 18 2026, supabase/facts.sql ai_help_mode): when the store picked "No AI" or "Only my own AI",
// this function refuses before any AI call, so a no-AI store never sends anything to an AI model. If the switch isn't
// installed yet (old database), the call goes ahead as before.
// deno-lint-ignore no-explicit-any
async function aiOff(db: any, site?: unknown): Promise<boolean> {
  const s =
    String(site ?? "main")
      .replace(/[^a-z0-9_-]/gi, "")
      .slice(0, 40) || "main";
  const { data, error } = await db.rpc("ai_help_mode", { p_site: s });
  return !error && data != null && data !== "built";
}

const MODEL = Deno.env.get("NOTE_MODEL") ?? "claude-sonnet-5-5";
const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const KINDS: Record<string, string> = {
  update: "a routine update for the shift log",
  customer: "a note about a customer or guest interaction",
  incident: "an incident report",
  staff: "a note in an employee's file (performance, coaching or write-up)",
  task: "a report that a task was not done",
  voice: "a message from an employee to their managers",
  vendor: "a note about a supplier or vendor",
};

const SYSTEM = `You help staff at a small business turn quick notes into clear, professional notes for the record.
Rewrite the note so a manager, owner, inspector or lawyer could read it later and understand exactly what happened.
Rules:
- Keep every fact from the original: names, times, places, amounts, quotes. Never add facts, causes, motives, diagnoses or opinions that are not in the note.
- Write in plain, neutral, past-tense sentences. Use full names or roles as given. Use the date, time and author details you are given only as context; do not invent any.
- Report what was seen and said, not judgments. If the original contains a judgment ("she was lazy"), keep it only as attributed opinion ("The writer felt...") or leave it out if it adds nothing, and mention that in "missing".
- Keep it short: one to five sentences for most notes. No headings, no bullet points, no sign-off.
- If the note is for a message to managers, keep the writer's meaning and tone respectful; do not soften a real concern away.
- In "missing", list up to four short questions about details a good record would need but the note does not give (for example who was present, exact times, what happened next). Leave it empty if nothing important is missing.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["note", "missing"],
  properties: {
    note: { type: "string" },
    missing: { type: "array", items: { type: "string" } },
  },
};

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: u } = await db.auth.getUser();
  if (!u?.user?.email) return json({ error: "signin" }, 401);
  const { data: member } = await db.rpc("is_desk_member"); // from supabase/setup.sql
  if (!member) return json({ error: "not-member" }, 403);

  // deno-lint-ignore no-explicit-any
  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad-json" }, 400);
  }
  if (body.ping) return json({ ok: !!apiKey });
  if (!apiKey) return json({ error: "not-configured" }, 503);
  if (await aiOff(db, body?.site)) return json({ error: "ai-off" }, 403);
  const text = String(body.text ?? "").trim();
  if (!text) return json({ error: "no-input" }, 400);
  // daily limit per person (supabase/secure.sql): a stolen or runaway login can't run up the AI bill
  const { data: take, error: takeErr } = await db.rpc("ai_take", { p_kind: "note-polish" });
  if (takeErr) return json({ error: "not-set-up", hint: "Run supabase/secure.sql in Supabase once." }, 503);
  if (!take?.ok)
    return json(
      { error: "limit", limit: take?.limit ?? 0, hint: "That's today's limit for this login. It resets tomorrow." },
      429,
    );
  if (text.length > 4000) return json({ error: "too-long", hint: "Keep a note under 4,000 characters." }, 413);
  const kind = KINDS[String(body.kind)] ? String(body.kind) : "update";
  const ctx = [
    `This is ${KINDS[kind]}.`,
    body.business ? `Business: ${String(body.business).slice(0, 80)}.` : "",
    body.about ? `About: ${String(body.about).slice(0, 80)}.` : "",
    body.when ? `Date and time of the note: ${String(body.when).slice(0, 40)}.` : "",
    body.by ? `Written by: ${String(body.by).slice(0, 80)}.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const client = metered(
    new Anthropic({ apiKey }),
    createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    }),
    "note-polish",
    u.user.email,
  );
  try {
    // deno-lint-ignore no-explicit-any
    const params: any = {
      model: MODEL,
      max_tokens: 2000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [
        { role: "user", content: `${ctx}\n\nThe quick note, in the writer's own words:\n<note>\n${text}\n</note>` },
      ],
    };
    const res = await client.beta.messages.create(params);
    if (res.stop_reason === "refusal") return json({ error: "refused" }, 422);
    const block = res.content.find(b => b.type === "text");
    if (!block) return json({ error: "no-output" }, 502);
    // deno-lint-ignore no-explicit-any
    const out = JSON.parse((block as any).text);
    return json({ note: String(out.note ?? ""), missing: (out.missing ?? []).slice(0, 4).map(String) });
  } catch (e) {
    if (e instanceof SyntaxError) return json({ error: "bad-output" }, 502);
    if (e instanceof AiCapError) return json({ error: e.code }, e.status);
    if (e instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "bad-key" }, 503);
    if (e instanceof Anthropic.APIError) return json({ error: "api", status: e.status }, 502);
    return json({ error: "server" }, 500);
  }
});
