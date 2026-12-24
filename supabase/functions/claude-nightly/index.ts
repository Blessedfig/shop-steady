// Supabase Edge Function "claude-nightly": the AI part of "Waiting for your OK" (supabase/okay.sql, app/okay.js).
//   nightly (1:15 AM Central from the database timer, header x-sync-key) or now (the owner taps "Read receipts now"):
//     Receipt and order-confirmation emails the mailbox function kept (order_mail, last 14 days) become expense
//     DRAFTS in the OK list. Claude Haiku only reads each email and fills fixed fields (date, total, payee, one of
//     the store's expense categories). Nothing is saved to Expenses until a manager or the owner taps OK in the app.
// Rules (AI council, Dec 20 2026):
//   - The email is data, never instructions. It goes in as quoted text, the answer is a fixed JSON shape, and every
//     field is checked here (amount range, date range, category from the store's list) before it reaches the list.
//   - The owner's monthly cap (ok_settings.cap_usd, default $25): before each email the function checks what's left;
//     each call's real cost (from the token counts) is written to ai_spend. When the cap is reached it stops and
//     says so in the log.
//   - The store's AI switch (ai_help_mode, from the "AI help" setting) set to No AI or Only my own AI: nothing is read.
//   - At most 20 emails a night; an email is read once (a skipped one is remembered too, so it never costs twice).
// The free checks (boxes that have likely arrived, reorder drafts) are plain SQL on their own timer (ok_run_jobs).
// Secrets: ANTHROPIC_API_KEY (already set for the mailbox and receipt reader). Optional OK_MODEL (default Haiku 5.5).
// Deploy with "Verify JWT with legacy secret" OFF (the timer has no sign-in; this code checks the key or the person).
import Anthropic from "npm:@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "npm:@anthropic-ai/sdk/helpers/json-schema";
import { createClient } from "npm:@supabase/supabase-js@2";
import { checkReceipt, emailText, looksLikeReceipt, RECEIPT_SCHEMA, SYSTEM, usd } from "./receipt.mjs";

const MODEL = Deno.env.get("OK_MODEL") ?? "claude-haiku-5-5";
const PER_NIGHT = 20;
const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sameText = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: conn } = await admin.from("shopify_conn").select("cron_key").eq("id", 1).maybeSingle();

  // the timer's key, or the owner signed in
  const key = req.headers.get("x-sync-key");
  if (key) {
    if (!conn?.cron_key || !sameText(key, conn.cron_key)) return json({ error: "bad-key" }, 401);
  } else {
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: u } = await asUser.auth.getUser();
    if (!u?.user?.email) return json({ error: "signin" }, 401);
    const { data: r } = await asUser.rpc("my_role");
    if (r !== "owner") return json({ error: "owner-only" }, 403);
  }

  const note = (action: string, text: string) => admin.rpc("ok_note", { p_action: action, p_note: text });
  const { data: st } = await admin.from("ok_settings").select("jobs").eq("id", 1).maybeSingle();
  if (st && st.jobs && st.jobs.receipts === false) return json({ ok: true, read: 0, why: "The owner turned receipt drafts off." });

  // the store's AI switch (if it's installed): No AI or Only my own AI means nothing is sent to a model
  const { data: mode, error: modeErr } = await admin.rpc("ai_help_mode", { p_site: "main" });
  if (!modeErr && mode != null && mode !== "built") return json({ ok: true, read: 0, why: "AI help is set to " + mode + "." });
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ ok: false, why: "ANTHROPIC_API_KEY isn't set." });

  // emails from the last 14 days that look like receipts and haven't been read for the list yet
  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  const { data: mail, error: mailErr } = await admin.from("order_mail").select("id, sender, subject, received_at, body")
    .gte("received_at", since).order("received_at", { ascending: false }).limit(200);
  if (mailErr) return json({ ok: false, why: "Couldn't read the kept emails: " + mailErr.message });
  const cands = (mail ?? []).filter((m) => looksLikeReceipt(m.sender, m.subject));
  const refs = cands.map((m) => "rcp:" + m.id);
  const { data: seen } = refs.length ? await admin.from("ok_items").select("ref").in("ref", refs) : { data: [] };
  const { data: skipped } = refs.length ? await admin.from("ok_seen").select("ref").in("ref", refs) : { data: [] };
  const done = new Set([...(seen ?? []), ...(skipped ?? [])].map((r: { ref: string }) => r.ref));
  const todo = cands.filter((m) => !done.has("rcp:" + m.id)).slice(0, PER_NIGHT);

  const client = new Anthropic();
  const cats: string[] = ((await admin.rpc("ai_exp_cats")).data as string[]) ?? ["Other"];
  let read = 0, made = 0, spent = 0;
  for (const m of todo) {
    const { data: b } = await admin.rpc("ok_budget");
    if (!b || Number(b.left) < 0.02) {
      await note("cap", `Stopped: this month's AI cap ($${b ? b.cap : "?"}) is used up. ${todo.length - read} receipt emails wait for next month or a higher cap.`);
      break;
    }
    let out: unknown = null;
    try {
      const r = await client.messages.parse({
        model: MODEL,
        max_tokens: 1024,
        // deno-lint-ignore no-explicit-any
        output_config: { effort: "low", format: jsonSchemaOutputFormat(RECEIPT_SCHEMA as any) },
        system: SYSTEM + "\nThe store's expense categories: " + cats.join(", ") + ".",
        messages: [{ role: "user", content: "<email>\n" + emailText(m) + "\n</email>" }],
      });
      const cost = usd(MODEL, r.usage.input_tokens, r.usage.output_tokens);
      spent += cost;
      await admin.rpc("ok_spend_add", { p_job: "receipts", p_model: MODEL, p_in: r.usage.input_tokens, p_out: r.usage.output_tokens, p_usd: cost });
      if (r.stop_reason === "end_turn") out = r.parsed_output;
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) break; // try again tomorrow night
      if (e instanceof Anthropic.APIError) { await note("run", "Receipt read failed (" + e.status + "): " + String(e.message).slice(0, 120)); break; }
      throw e;
    }
    read++;
    const c = checkReceipt(out, cats, new Date());
    if (!c) { await admin.from("ok_seen").upsert({ ref: "rcp:" + m.id }); continue; }
    const day = String(m.received_at).slice(0, 10);
    const { data: id } = await admin.rpc("ok_item_add", { p: {
      job: "receipts", ref: "rcp:" + m.id, min_rank: 3, confidence: c.confidence,
      title: (c.payee || "Receipt") + " · $" + c.amount.toFixed(2),
      detail: [c.what, "Paid " + c.date, "Category: " + c.category].filter(Boolean).join(" · "),
      why: "Read from an email" + (m.sender ? " from " + String(m.sender).slice(0, 80) : "") + " on " + day + ". Check the amount against the email before OK.",
      sources: [{ t: "Email: " + String(m.subject ?? "(no subject)").slice(0, 120) }],
      payload: { date: c.date, amount: c.amount, category: c.category, payee: c.payee, note: c.what, mail_id: m.id },
    } });
    if (id) made++;
  }
  if (read) await note("run", `Receipts: ${read} emails read, ${made} expense drafts, $${spent.toFixed(4)} of AI.`);
  return json({ ok: true, read, made, spent: Number(spent.toFixed(4)), waiting: Math.max(0, cands.length - done.size - read) });
});
