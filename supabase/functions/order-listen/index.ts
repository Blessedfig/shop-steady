// Supabase Edge Function "order-listen": the second, optional reading of a counter conversation for app/listen.js.
//   - A long, messy talk comes in; only the order comes out, in the same fixed fields the rules look for (FIELDS in
//     app/listen.js, merge() there reads this shape). The rules' answer is already on the screen: this one only fills gaps.
//   - It never prices, orders or messages anyone.
//   - Counter talk is private: nothing here is logged or stored, and no fact about a person beyond the order comes back.
//   - The Anthropic API key lives only here, as the secret ANTHROPIC_API_KEY. Never put it in the repo or page.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";
import { AiCapError, metered } from "../_shared/aimeter.mjs";
import { ask } from "./reader.mjs";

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

const MODEL = Deno.env.get("LISTEN_MODEL") ?? "claude-sonnet-5-5";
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
  const { data: take, error: takeErr } = await db.rpc("ai_take", { p_kind: "order-listen" });
  if (takeErr) return json({ error: "not-set-up", hint: "Run supabase/secure.sql in Supabase once." }, 503);
  if (!take?.ok)
    return json(
      { error: "limit", limit: take?.limit ?? 0, hint: "That's today's limit for this login. It resets tomorrow." },
      429,
    );
  if (text.length > 20000) return json({ error: "too-long", hint: "That is too long to read in one go." }, 413);
  const today = /^\d{4}-\d\d-\d\d$/.test(String(body.today))
    ? String(body.today)
    : new Date().toISOString().slice(0, 10);
  const client = metered(
    new Anthropic({ apiKey }),
    createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    }),
    "order-listen",
    u.user.email,
  );
  try {
    // deno-lint-ignore no-explicit-any
    const res: any = await client.beta.messages.create(ask(text, today, body.kind, MODEL) as any);
    if (res.stop_reason === "refusal") return json({ error: "refused" }, 422);
    const block = res.content.find((b: { type: string }) => b.type === "text");
    if (res.stop_reason === "max_tokens" || !block) return json({ error: "no-output" }, 502);
    // deno-lint-ignore no-explicit-any
    return json(JSON.parse((block as any).text));
  } catch (e) {
    if (e instanceof SyntaxError) return json({ error: "bad-output" }, 502);
    if (e instanceof AiCapError) return json({ error: e.code }, e.status);
    if (e instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "bad-key" }, 503);
    if (e instanceof Anthropic.APIError) return json({ error: "api", status: e.status }, 502);
    return json({ error: "server" }, 500);
  }
});
