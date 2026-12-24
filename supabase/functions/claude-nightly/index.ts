// Supabase Edge Function "claude-nightly": the AI part of "Waiting for your OK" (supabase/okay.sql, app/okay.js).
//   nightly (1:15 AM Central from the database timer, header x-sync-key) or now (the owner taps "Read receipts now"):
//     Receipt and order-confirmation emails the mailbox function kept (order_mail, last 14 days) become expense
//     DRAFTS in the OK list. Claude Haiku only reads each email and fills fixed fields (date, total, payee, one of
//     the store's expense categories). Nothing is saved to Expenses until a manager or the owner taps OK in the app.
//     Emails from suppliers that ask for something become ready ANSWERS in the OK list (ok_items job 'replies').
//     The usual asks (resale certificate, address, a damage photo...) are answered by plain rules for free
//     (_shared/okdrafts.js); Claude only writes the ones no rule covers. OK opens the answer in the person's own email.
//   reply (a manager or the owner pastes an email no rule covers): Claude's answer comes straight back to the screen;
//     nothing pasted is kept.
//   This function has no way to send an email.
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
import { DR } from "../_shared/okdrafts.js";
import { checkReply, REPLY_SCHEMA, REPLY_SYSTEM } from "./reply.mjs";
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

// One answer from Claude: metered, and every field checked (reply.mjs). null = nothing usable.
// deno-lint-ignore no-explicit-any
async function answer(client: Anthropic, admin: any, m: { sender?: string; subject?: string; body?: string }) {
  const r = await client.messages.parse({
    model: MODEL,
    max_tokens: 1024,
    // deno-lint-ignore no-explicit-any
    output_config: { effort: "low", format: jsonSchemaOutputFormat(REPLY_SCHEMA as any) },
    system: REPLY_SYSTEM,
    messages: [{ role: "user", content: "<email>\n" + emailText(m) + "\n</email>" }],
  });
  await admin.rpc("ok_spend_add", { p_job: "replies", p_model: MODEL, p_in: r.usage.input_tokens, p_out: r.usage.output_tokens, p_usd: usd(MODEL, r.usage.input_tokens, r.usage.output_tokens) });
  return r.stop_reason === "end_turn" ? checkReply(r.parsed_output, DR.cleanReply) : null;
}

// Supplier emails (vendor_mail, kind 'reply') nobody has dealt with yet, last 14 days. Rules first, then Claude.
// deno-lint-ignore no-explicit-any
async function replies(admin: any, note: (a: string, t: string) => PromiseLike<unknown>, ai: boolean) {
  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  const { data: mail, error } = await admin.from("vendor_mail").select("id, sender, subject, summary, received_at")
    .eq("kind", "reply").eq("done", false).gte("received_at", since).order("received_at", { ascending: false }).limit(60);
  if (error || !mail || !mail.length) return { replies: 0 };
  const refs = mail.map((m: { id: string }) => "rep:" + m.id);
  const { data: had } = await admin.from("ok_items").select("ref").in("ref", refs);
  const { data: skip } = await admin.from("ok_seen").select("ref").in("ref", refs);
  const done = new Set([...(had ?? []), ...(skip ?? [])].map((r: { ref: string }) => r.ref));
  let made = 0, asked = 0;
  for (const row of mail) {
    if (done.has("rep:" + row.id) || made >= PER_NIGHT) continue;
    const m = { sender: row.sender, subject: row.subject, body: row.summary, received_at: row.received_at };
    const d = DR.reply(m, {});
    let text = "", ask = DR.labels(d.kinds).join(" and ");
    if (!d.scam && !d.known) {
      if (ai) {
        const { data: b } = await admin.rpc("ok_budget");
        if (!b || Number(b.left) < 0.02) { ai = false; await note("cap", "This month's AI is used up. Unusual emails wait with a blank answer to fill in."); }
      }
      if (ai) {
        try {
          asked++;
          const a = await answer(new Anthropic(), admin, m);
          if (a && !a.needs_reply) { await admin.from("ok_seen").upsert({ ref: "rep:" + row.id }); continue; }
          if (a) { text = a.reply; ask = a.ask; }
        } catch (e) {
          if (!(e instanceof Anthropic.APIError)) throw e;
          ai = false; // the rules still run for the rest tonight
        }
      }
      if (!text && !d.wants) continue;
    }
    const from = String(row.sender ?? "").replace(/[<>]/g, " ").trim().slice(0, 80) || "a supplier";
    const { data: id } = await admin.rpc("ok_item_add", { p: {
      job: "replies", ref: "rep:" + row.id, min_rank: 3, confidence: d.scam ? "low" : d.known ? "medium" : "low",
      title: (d.scam ? "Call before you answer: " : "Answer ") + from,
      detail: d.scam ? "It asks for money details or a sign-in, or says bank details changed." : ask ? "They want " + ask + "." : "It looks like they're asking you something.",
      why: d.scam ? "Scammers copy real suppliers to get paid. Call a number you already have, not one in the email." : "Only the first lines of the email are kept here. Read the whole email before you send.",
      sources: [{ t: "Email: " + String(row.subject ?? "(no subject)").slice(0, 120) + " · " + String(row.received_at).slice(0, 10) }],
      payload: { mail_id: row.id, sender: row.sender, subject: row.subject, body: row.summary, text, scam: d.scam },
    } });
    if (id) made++;
  }
  if (made) await note("run", `Email answers: ${made} drafted, ${asked} with AI. None sent.`);
  return { replies: made };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: conn } = await admin.from("shopify_conn").select("cron_key").eq("id", 1).maybeSingle();

  // the timer's key, the owner signed in, or a manager asking for one answer
  let body: { action?: string; text?: string } = {};
  try { body = await req.json(); } catch { /* the timer may send nothing */ }
  const one = body.action === "reply";
  const key = req.headers.get("x-sync-key");
  if (key) {
    if (!conn?.cron_key || !sameText(key, conn.cron_key)) return json({ error: "bad-key" }, 401);
  } else {
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: u } = await asUser.auth.getUser();
    if (!u?.user?.email) return json({ error: "signin" }, 401);
    const { data: r } = await asUser.rpc("my_role");
    if (r !== "owner" && !(one && r === "manager")) return json({ error: "owner-only" }, 403);
  }

  const note = (action: string, text: string) => admin.rpc("ok_note", { p_action: action, p_note: text });
  // the store's AI switch (if it's installed): No AI or Only my own AI means nothing is sent to a model
  const { data: mode, error: modeErr } = await admin.rpc("ai_help_mode", { p_site: "main" });
  const noAi = !modeErr && mode != null && mode !== "built" ? "AI help is set to " + mode + "." : !Deno.env.get("ANTHROPIC_API_KEY") ? "ANTHROPIC_API_KEY isn't set." : "";

  if (one) {
    const m = DR.parsePaste(body.text);
    if (m.body.length < 10) return json({ error: "no-input" }, 400);
    if (DR.asks(m).scam) return json({ scam: true });
    if (noAi) return json({ error: "ai-off" }, 409);
    const { data: b } = await admin.rpc("ok_budget");
    if (!b || Number(b.left) < 0.02) return json({ error: "ai-cap" }, 402);
    try {
      const a = await answer(new Anthropic(), admin, m);
      return json(a && a.reply ? { reply: a.reply, ask: a.ask } : { error: "no-output" }, a && a.reply ? 200 : 422);
    } catch (e) {
      if (e instanceof Anthropic.APIError) return json({ error: "api", status: e.status }, 502);
      throw e;
    }
  }

  const { data: st } = await admin.from("ok_settings").select("jobs").eq("id", 1).maybeSingle();
  const off = (k: string) => !!(st && st.jobs && st.jobs[k] === false);
  const rep = off("replies") ? { replies: 0 } : await replies(admin, note, !noAi);
  if (off("receipts")) return json({ ok: true, read: 0, ...rep, why: "The owner turned receipt drafts off." });
  if (noAi) return json({ ok: mode != null && mode !== "built", read: 0, ...rep, why: noAi });

  // emails from the last 14 days that look like receipts and haven't been read for the list yet
  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  const { data: mail, error: mailErr } = await admin.from("order_mail").select("id, sender, subject, received_at, body")
    .gte("received_at", since).order("received_at", { ascending: false }).limit(200);
  if (mailErr) return json({ ok: false, ...rep, why: "Couldn't read the kept emails: " + mailErr.message });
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
  return json({ ok: true, read, made, ...rep, spent: Number(spent.toFixed(4)), waiting: Math.max(0, cands.length - done.size - read) });
});
