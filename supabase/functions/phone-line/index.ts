// Supabase Edge Function "phone-line": the store's phone order robot (setup: docs/PHONE-LINE.md, data: supabase/phone.sql).
//
// Twilio answers the store's order number and calls this function at each step of the call:
//   ?step=voice    a call comes in: the robot says it's a robot (a fixed, honest greeting) and listens
//   ?step=turn     the caller said something: Claude decides what to say, looks titles up, saves requests
//   ?step=vm-done / ?step=vm-text   a voicemail finished / its transcript is ready (becomes a request too)
//   ?step=status   the call ended: requests that are priced and OK to text get a deposit link by text
//   ?step=dial-done   day-off mode rang the owner's cell (emergency or an always-ring caller): answered, or back to
//                     the robot for an urgent message (and a text to the owner)
// Also:
//   ?step=tick       every 5 minutes (pg_cron, supabase/phone.sql): sends waiting texts and "it's here" robo-calls
//   ?step=test       the app's "Try the robot" box (owner or store manager signed in): same robot, by typing, saves nothing
//   ?step=send-link  the app's "Text deposit link" button (owner or store manager)
//   ?step=stripe     Stripe says a deposit was paid (checked with Stripe's signature): marks it paid, which orders it
//                    by itself when the owner's rules allow, and thanks the caller
//
// Every Twilio call is checked with Twilio's signature, so nobody else can feed it fake calls. Deploy with
// "Verify JWT" OFF (Twilio has no Supabase login); the app steps check the signed-in person's level themselves.
// Secrets: ANTHROPIC_API_KEY (already set for Ask), TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, PHONE_FN_URL (this function's
// public address, e.g. https://<project>.supabase.co/functions/v1/phone-line). For deposit links: PHONE_STRIPE_KEY and
// PHONE_STRIPE_WEBHOOK_SECRET from the STORE's own Stripe account (not the app's subscription account, so deposits land
// in the store's bank). Optional: PHONE_PAID_URL (page shown after paying), PHONE_MODEL, PHONE_VOICE.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";
import { metered } from "../_shared/aimeter.mjs";
import * as P from "./persona.js";

const MODEL = Deno.env.get("PHONE_MODEL") ?? "claude-haiku-5-5"; // fast: callers are waiting on every reply
const VOICE = Deno.env.get("PHONE_VOICE") ?? "Polly.Matthew-Neural";
const FN_URL = (Deno.env.get("PHONE_FN_URL") ?? "").replace(/\/$/, "");
const SID = Deno.env.get("TWILIO_ACCOUNT_SID") ?? "",
  TOKEN = Deno.env.get("TWILIO_AUTH_TOKEN") ?? "";
const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
const MAX_TURNS = 24;
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const xmlRes = (body: string) => new Response(body, { headers: { "Content-Type": "text/xml" } });
const url = (step: string, extra = "") => `${FN_URL}?step=${step}${extra}`;
// deno-lint-ignore no-explicit-any
type Any = any;
type Line = { role: "robot" | "caller" | "lookup" | "note"; text: string; q?: string };

// ---------- Twilio ----------
async function twilioSignatureOk(req: Request, params: URLSearchParams): Promise<boolean> {
  const sig = req.headers.get("x-twilio-signature") ?? "";
  if (!sig || !TOKEN || !FN_URL) return false;
  const u = new URL(req.url);
  let data = FN_URL + u.search; // Twilio signs the exact address it called
  [...params.keys()].sort().forEach(k => params.getAll(k).forEach(v => (data += k + v)));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(TOKEN),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data)));
  const want = btoa(String.fromCharCode(...mac));
  if (want.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}
async function twilioApi(path: string, form: Record<string, string>) {
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${SID}/${path}`, {
    method: "POST",
    body: new URLSearchParams(form),
    headers: { Authorization: "Basic " + btoa(`${SID}:${TOKEN}`), "Content-Type": "application/x-www-form-urlencoded" },
  });
  if (!r.ok) throw new Error(`twilio ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

// ---------- store data ----------
async function settingsFor(number: string) {
  const { data } = await admin.from("phone_settings").select("*").eq("line_number", number).maybeSingle();
  return data as Any;
}
async function settingsForSite(site: string) {
  const { data } = await admin.from("phone_settings").select("*").eq("site", site).maybeSingle();
  return (data ?? { site }) as Any;
}
async function callerFor(site: string, phone: string | null, bump: boolean) {
  if (!phone) return null;
  let { data: c } = await admin.from("phone_callers").select("*").eq("site", site).eq("phone", phone).maybeSingle();
  if (!c && bump) ({ data: c } = await admin.from("phone_callers").insert({ site, phone }).select("*").single());
  if (!c) return null;
  const { data: recent } = await admin
    .from("phone_requests")
    .select("item,title,status,created_at")
    .eq("caller_id", c.id)
    .eq("kind", "order")
    .order("created_at", { ascending: false })
    .limit(3);
  const out = {
    ...c,
    recent: (recent ?? []).map((r: Any) => ({
      item: r.item,
      title: r.title,
      status: r.status,
      at: String(r.created_at).slice(0, 10),
    })),
  };
  if (bump)
    await admin
      .from("phone_callers")
      .update({ calls: (c.calls ?? 0) + 1, last_call: new Date().toISOString() })
      .eq("id", c.id);
  return out;
}
const today = () =>
  new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "America/Chicago",
  });

async function lookUp(site: string, q: string, qty = 1) {
  const { data } = await admin.rpc("phone_lookup", { p_site: site, p_q: q });
  const s = await settingsForSite(site);
  return ((data ?? []) as Any[]).map(m => ({
    item_key: m.item_key,
    title: m.title,
    by: m.by,
    format: m.format,
    on_our_shelf: m.in_store ?? 0,
    can_order: !!m.vendor_id && m.price != null,
    price_each: m.price,
    ...(m.price != null ? { for_qty: qty, ...P.feeMath(s, m.price, qty) } : {}),
    usual_wait_days: m.lead_days ?? null,
  }));
}

// ---------- the AI turn ----------
async function think(s: Any, caller: Any, lines: Line[], site: string, lookups: Map<string, Any>, d: Any = null) {
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) throw new Error("no-key");
  const client = metered(new Anthropic({ apiKey }), admin, "phone-line");
  for (let hop = 0; hop < 3; hop++) {
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 600,
      output_config: { effort: "low" },
      system: [
        {
          type: "text",
          text: P.systemPrompt(s, caller, today(), d, P.knows(caller, lines)),
          cache_control: { type: "ephemeral" },
        },
      ],
      tools: [P.RESPOND_TOOL as Any],
      tool_choice: { type: "tool", name: "respond" },
      messages: P.toMessages(lines) as Any,
    } as Any);
    const use = res.content.find((b: Any) => b.type === "tool_use") as Any;
    const out = (use?.input ?? { say: "", action: "voicemail" }) as Any;
    if (out.action === "look_up" && out.look_up && hop < 2) {
      const found = await lookUp(site, String(out.look_up).slice(0, 200), Number(out.request?.qty) || 1);
      found.forEach(f => lookups.set(f.item_key, f));
      if (out.say) lines.push({ role: "robot", text: out.say });
      lines.push({
        role: "lookup",
        q: out.look_up,
        text: found.length ? JSON.stringify(found) : "nothing found in the catalog",
      });
      continue;
    }
    if (out.action === "look_up") out.action = "continue";
    return out;
  }
  return { say: "", action: "voicemail" };
}

async function saveRequest(
  s: Any,
  site: string,
  callSid: string | null,
  caller: Any,
  fromPhone: string | null,
  r: Any,
  lookups: Map<string, Any>,
  callerName?: string,
  away = false,
) {
  const qty = Math.min(99, Math.max(1, Number(r.qty) || 1));
  const phone = r.callback && !/caller/i.test(String(r.callback)) ? (P.e164(r.callback) ?? fromPhone) : fromPhone;
  // Texts only go to the number they called from. For any other number a person checks it and sends the link.
  const textOk = r.text_ok === true && !!fromPhone && phone === fromPhone;
  const m = r.item_key ? lookups.get(String(r.item_key)) : null;
  let match: Any = null;
  if (m) {
    const { data } = await admin.rpc("phone_lookup", { p_site: site, p_q: m.item_key });
    match = (data ?? []).find((x: Any) => x.item_key === m.item_key) ?? null;
  }
  const { data: money } =
    match?.price != null
      ? await admin.rpc("phone_money", { p_site: site, p_price: match.price, p_qty: qty })
      : { data: null };
  const row = {
    site,
    kind: "order",
    call_sid: callSid,
    caller_id: caller?.id ?? null,
    while_away: away,
    name: String(callerName ?? caller?.name ?? "").slice(0, 80) || null,
    phone,
    item: String(r.item ?? "").slice(0, 400) || "(not clear, listen to the call)",
    qty,
    budget: Number.isFinite(Number(r.budget)) && r.budget ? Number(r.budget) : null,
    need_by: r.need_by ? String(r.need_by).slice(0, 80) : null,
    notes: r.notes ? String(r.notes).slice(0, 600) : null,
    text_ok: textOk,
    item_key: match?.item_key ?? null,
    title: match?.title ?? null,
    vendor_id: match?.vendor_id ?? null,
    in_store: match?.in_store ?? null,
    unit_cost: match?.cost ?? null,
    price: match?.price ?? null,
    fee: money?.fee ?? null,
    total: money?.total ?? null,
    deposit: money?.deposit ?? null,
    status: match?.price != null && !(match?.in_store > 0) ? "quoted" : "new",
    auto_note:
      match?.in_store > 0
        ? "On the shelf when they called: pull it and set it aside."
        : match
          ? r.text_ok === true && !textOk
            ? "They asked for a text at another number. Check the number, then send the deposit link yourself."
            : null
          : "No catalog match: find it and call back with a price.",
  };
  const { error } = await admin.from("phone_requests").insert(row);
  if (error) console.error("save request", error.message);
  if (caller?.id && phone === fromPhone && (r.text_ok === true || r.text_ok === false))
    await admin.from("phone_callers").update({ text_ok: r.text_ok }).eq("id", caller.id);
}

// ---------- day off: messages, sales calls, ringing the owner ----------
// A message the robot took (kind message), a sales call it turned away (kind pitch, filed as done so it never nags),
// or an emergency (urgent). On a day off each one is marked while_away for the "While you were away" list.
async function saveMessage(
  site: string,
  callSid: string,
  caller: Any,
  fromPhone: string | null,
  kind: "message" | "pitch",
  m: Any,
  away: boolean,
  urgent = false,
  name?: string,
) {
  const phone = m?.callback && !/caller/i.test(String(m.callback)) ? (P.e164(m.callback) ?? fromPhone) : fromPhone;
  const notes = [
    m?.call_back_when ? `Call back: ${m.call_back_when}` : "",
    m?.said_important ? "They said it's important (not an emergency)." : "",
  ]
    .filter(Boolean)
    .join(" ");
  const row = {
    site,
    kind,
    call_sid: callSid,
    caller_id: caller?.id ?? null,
    name: String(name ?? caller?.name ?? "").slice(0, 80) || null,
    phone: kind === "pitch" ? fromPhone : phone,
    item: String(m?.about ?? "").slice(0, 400) || "(listen to the call)",
    notes: notes.slice(0, 600) || null,
    status: kind === "pitch" ? "done" : "new",
    urgent: urgent || m?.urgent === true,
    while_away: away,
  };
  const { data, error } = await admin.from("phone_requests").insert(row).select("id").single();
  if (error) console.error("save message", error.message);
  return data?.id as string | undefined;
}
// Text the owner's cell right away (and keep a copy in the outbox), for an urgent message nobody answered.
async function textOwner(s: Any, body: string) {
  if (!s.ring_number || s.ring_for === "nothing") return;
  const row: Any = { site: s.site, to_phone: s.ring_number, channel: "sms", body: body.slice(0, 900) };
  try {
    if (!s.line_number || !SID) throw new Error("no line");
    await twilioApi("Messages.json", { To: s.ring_number, From: s.line_number, Body: row.body });
    row.sent_at = new Date().toISOString();
    row.tries = 1;
  } catch (e) {
    row.error = String((e as Error).message).slice(0, 300);
  }
  await admin.from("phone_outbox").insert(row);
}

// ---------- deposit links ----------
async function depositLink(req: Any, s: Any) {
  const stripe: Any = await stripeClient();
  if (!stripe || !(req.deposit > 0)) return null;
  const back = Deno.env.get("PHONE_PAID_URL") ?? "https://blessedfig.github.io/shop-steady/";
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: Math.round(Number(req.deposit) * 100),
          product_data: {
            name: `Deposit: ${String(req.title ?? req.item).slice(0, 120)}${req.qty > 1 ? ` (x${req.qty})` : ""}`,
            description: `${s.store_name ?? "Store"} special order. The rest (plus tax) is due at pickup.`,
          },
        },
      },
    ],
    metadata: { kind: "phone_deposit", request_id: req.id },
    payment_intent_data: { metadata: { kind: "phone_deposit", request_id: req.id } },
    success_url: back,
    cancel_url: back,
    expires_at: Math.floor(Date.now() / 1000) + 23 * 3600,
  });
  await admin
    .from("phone_requests")
    .update({
      pay_session: session.id,
      pay_url: session.url,
      link_sent_at: new Date().toISOString(),
      status: "awaiting_deposit",
      updated_at: new Date().toISOString(),
    })
    .eq("id", req.id);
  return session.url as string;
}
async function stripeClient() {
  const key = Deno.env.get("PHONE_STRIPE_KEY");
  if (!key) return null;
  const { default: Stripe } = await import("npm:stripe@17");
  return new Stripe(key);
}
async function stripeStep(req: Request) {
  const stripe: Any = await stripeClient();
  const whsec = Deno.env.get("PHONE_STRIPE_WEBHOOK_SECRET") ?? "";
  if (!stripe || !whsec) return new Response("not set up", { status: 503 });
  const raw = await req.text();
  let event: Any;
  try {
    event = await stripe.webhooks.constructEventAsync(raw, req.headers.get("stripe-signature") ?? "", whsec);
  } catch (_e) {
    return new Response("Bad signature", { status: 400 });
  }
  const s = event.data?.object ?? {};
  if (
    event.type !== "checkout.session.completed" ||
    s.metadata?.kind !== "phone_deposit" ||
    s.payment_status !== "paid"
  )
    return json({ received: true });
  const id = String(s.metadata?.request_id ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id)) return json({ received: true });
  const { data: res, error } = await admin.rpc("phone_after_paid", { p_id: id, p_how: "link" });
  if (error) return new Response("Error", { status: 500 }); // Stripe retries
  if (res === "already" || res === "missing") return json({ received: true });
  const { data: r } = await admin.from("phone_requests").select("title,item").eq("id", id).maybeSingle();
  const what = r?.title ?? r?.item ?? "your order";
  await admin.rpc("phone_tell", {
    p_id: id,
    p_sms:
      res === "ordered"
        ? `Deposit received, thank you! ${what} is ordered. I'll text again when it lands. (Beep boop, from the order robot.)`
        : `Deposit received, thank you! A real human will place the order for ${what} shortly. (Beep boop, from the order robot.)`,
    p_call: `Hello, this is the order robot. Your deposit came through. Thank you. We'll call again when ${what} arrives.`,
  });
  return json({ received: true });
}
async function textDepositLink(req: Any, s: Any) {
  const link = await depositLink(req, s);
  if (!link || !req.phone) return link;
  const left = Number(req.total) - Number(req.deposit);
  await admin.from("phone_outbox").insert({
    site: req.site,
    request_id: req.id,
    to_phone: req.phone,
    channel: "sms",
    body:
      `Hi${P.textName(req.name) ? " " + P.textName(req.name) : ""}, it's the order robot from ${s.store_name ?? "the store"}. ${req.title ?? req.item}: deposit $${Number(req.deposit).toFixed(2)}` +
      `${left > 0 ? `, then $${left.toFixed(2)} plus tax at pickup` : ""}. Pay here (good for 23 hours): ${link} Rather pay at the counter? That works too.`,
  });
  return link;
}

// After a call: one deposit link by text, to the number that called. The rest of the call's orders, and any past the
// day's limit, wait on the Requests screen with a note, and a person sends those.
const TEXTS_A_DAY = 20,
  TEXTS_A_NUMBER = 3;
async function textAfterCall(callSid: string, from: string | null, s: Any) {
  const { data: all } = await admin.from("phone_requests").select("*").eq("call_sid", callSid).order("created_at");
  const quoted = ((all ?? []) as Any[]).filter(r => r.status === "quoted" && r.text_ok === true && r.phone === from);
  if (!from || !quoted.length) return;
  // Twilio may tell us twice that the call ended, even at the same moment. A key can go in only once, so one of them sends.
  const { error: taken } = await admin.from("ok_seen").insert({ ref: "phone-text:" + callSid.slice(0, 80) });
  if (taken?.code === "23505") return;
  const { data: day, error } = await admin
    .from("phone_requests")
    .select("phone")
    .eq("site", s.site)
    .gte("link_sent_at", new Date(Date.now() - 864e5).toISOString())
    .limit(TEXTS_A_DAY);
  const full =
    !!taken ||
    !!error ||
    (day ?? []).length >= TEXTS_A_DAY ||
    (day ?? []).filter(r => r.phone === from).length >= TEXTS_A_NUMBER;
  let texted = (all ?? []).some((r: Any) => r.link_sent_at);
  for (const r of quoted) {
    if (!texted && !full) {
      texted = true;
      try {
        if (await textDepositLink(r, s)) continue;
      } catch (e) {
        console.error("deposit link", (e as Error).message);
      }
    }
    if (!r.auto_note)
      await admin
        .from("phone_requests")
        .update({ auto_note: "No deposit link was texted for this one. Send it yourself with the button here." })
        .eq("id", r.id);
  }
}

// ---------- outbox ----------
async function tick() {
  const { data: rows } = await admin
    .from("phone_outbox")
    .select("*")
    .is("sent_at", null)
    .lt("tries", 3)
    .order("created_at")
    .limit(30);
  let sent = 0;
  for (const m of (rows ?? []) as Any[]) {
    const s = await settingsForSite(m.site);
    const from = s.line_number;
    try {
      if (!from || !SID) throw new Error("no line number yet");
      if (m.channel === "sms") await twilioApi("Messages.json", { To: m.to_phone, From: from, Body: m.body });
      else
        await twilioApi("Calls.json", {
          To: m.to_phone,
          From: from,
          Twiml: `<Response><Pause length="1"/><Say voice="${P.xml(VOICE)}">${P.xml(m.body)}</Say><Pause length="1"/><Say voice="${P.xml(VOICE)}">Once more. ${P.xml(m.body)}</Say></Response>`,
        });
      await admin
        .from("phone_outbox")
        .update({ sent_at: new Date().toISOString(), tries: m.tries + 1, error: null })
        .eq("id", m.id);
      sent++;
    } catch (e) {
      await admin
        .from("phone_outbox")
        .update({ tries: m.tries + 1, error: String((e as Error).message).slice(0, 300) })
        .eq("id", m.id);
    }
  }
  return sent;
}

// ---------- app steps (signed-in owner or store manager) ----------
async function managerSite(req: Request, body: Any) {
  const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: role } = await asUser.rpc("my_role");
  if (!["manager", "owner"].includes(String(role))) return null;
  return (
    String(body.site ?? "main")
      .replace(/[^a-z0-9_-]/gi, "")
      .slice(0, 30) || "main"
  );
}

async function appStep(req: Request, step: string) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const body = await req.json().catch(() => ({}));
  const site = await managerSite(req, body);
  if (!site) return json({ error: "manager-only" }, 403);
  const s = await settingsForSite(site);
  if (step === "send-link") {
    const { data: r } = await admin
      .from("phone_requests")
      .select("*")
      .eq("id", String(body.id ?? ""))
      .eq("site", site)
      .maybeSingle();
    if (!r) return json({ error: "missing" }, 404);
    if (!(r.deposit > 0)) return json({ error: "no-price" }, 400);
    if (!Deno.env.get("PHONE_STRIPE_KEY")) return json({ error: "no-stripe" }, 503);
    const link = r.text_ok ? await textDepositLink(r, s) : await depositLink(r, s);
    return json({ ok: true, url: link, texted: !!r.text_ok });
  }
  // step === "test": the robot by typing. Nothing is saved; look-ups are real.
  {
    const { data: aiMode, error: aiErr } = await admin.rpc("ai_help_mode", { p_site: site });
    if (!aiErr && aiMode != null && aiMode !== "built") return json({ error: "ai-off" }, 403);
  }
  const lines: Line[] = (Array.isArray(body.lines) ? body.lines : [])
    .slice(-40)
    .map((l: Any) => ({ role: l.role, text: String(l.text ?? "").slice(0, 600), q: l.q }))
    .filter((l: Line) => ["robot", "caller", "lookup", "note"].includes(l.role));
  const caller = body.as_name ? { name: String(body.as_name).slice(0, 40), calls: 3, recent: [] } : null;
  // "Try it as my day off" previews day-off mode whatever today is.
  const d = body.dayoff
    ? { on: true, why: "switch", back: P.dayOff({ ...s, dayoff_on: true }).back ?? s.back_note ?? null }
    : P.dayOff(s);
  if (!lines.length)
    return json({
      lines: [{ role: "robot", text: d.on ? P.dayOffGreeting(s, d) : P.greeting(s) }],
      action: "continue",
    });
  const lookups = new Map<string, Any>();
  try {
    const out = await think(s, caller, lines, site, lookups, d);
    if (out.say) lines.push({ role: "robot", text: out.say });
    if (["take_message", "pitch", "ring_owner"].includes(out.action) && out.message) {
      lines.push({
        role: "note",
        text: `${out.action === "pitch" ? "Sales call turned away (test, not saved)" : out.action === "ring_owner" ? "Would ring the owner's cell now (test, nothing rang)" : "Message saved (test, not really)"}: ${out.message.about}`,
      });
    }
    if (out.action === "save_request" && out.request) {
      const r = out.request;
      const m = r.item_key ? (lookups.get(String(r.item_key)) ?? null) : null;
      lines.push({
        role: "note",
        text: `Saved (test, not really): ${r.qty ?? 1} x ${m?.title ?? r.item}${m?.total ? `, total $${m.total}, deposit $${m.deposit}` : ", price to follow"}${r.text_ok ? ", text OK" : ""}`,
      });
    }
    if (out.action === "voicemail") lines.push({ role: "robot", text: P.VOICEMAIL(s) });
    return json({ lines, action: out.action });
  } catch (e) {
    return json({ error: (e as Error).message === "no-key" ? "no-key" : "ai" }, 503);
  }
}

// ---------- the call ----------
async function callStep(req: Request, step: string) {
  const params = new URLSearchParams(await req.text());
  if (!(await twilioSignatureOk(req, params))) return new Response("Bad signature", { status: 403 });
  const callSid = params.get("CallSid") ?? "";
  const to = params.get("To") ?? params.get("Called") ?? "",
    from = P.e164(params.get("From")) ?? null;

  if (step === "voice") {
    const s = await settingsFor(to);
    if (!s || !s.line_on) return xmlRes(P.sayAndHangUp(VOICE, P.LINE_OFF(s ?? {})));
    // AI help switch (Dec 18 2026): the robot is AI, so a store set to "No AI" or "Only my own AI" gets the line-off message.
    const { data: aiMode, error: aiErr } = await admin.rpc("ai_help_mode", { p_site: s.site });
    if (!aiErr && aiMode != null && aiMode !== "built") return xmlRes(P.sayAndHangUp(VOICE, P.LINE_OFF(s)));
    const caller = await callerFor(s.site, from, true);
    const d = P.dayOff(s);
    const vip = d.on && caller?.vip && P.mayRing(s, "vip");
    const hello = vip ? P.vipRing(s) : d.on ? P.dayOffGreeting(s, d) : P.greeting(s);
    await admin.from("phone_calls").upsert({
      sid: callSid,
      site: s.site,
      caller_id: caller?.id ?? null,
      from_phone: from,
      messages: [
        { role: "note", text: `Call from ${from ?? "a hidden number"}${d.on ? " (day off)" : ""}` },
        { role: "robot", text: hello },
      ],
      ...(vip ? { outcome: "rang-owner" } : {}),
    });
    if (vip) return xmlRes(P.sayAndDial(VOICE, hello, s.ring_number, url("dial-done", "&why=vip"), s.line_number));
    return xmlRes(P.sayAndListen(VOICE, hello, url("turn")));
  }

  const { data: call } = await admin.from("phone_calls").select("*").eq("sid", callSid).maybeSingle();
  if (!call) return xmlRes(P.sayAndHangUp(VOICE, "Sorry, I lost track of this call. Please call back. Goodbye!"));
  const s = await settingsForSite(call.site);
  const lines: Line[] = Array.isArray(call.messages) ? call.messages : [];
  const save = (patch: Any) =>
    admin
      .from("phone_calls")
      .update({ messages: lines, ...patch })
      .eq("sid", callSid);

  if (step === "turn") {
    const heard = (params.get("SpeechResult") ?? "").trim();
    if (!heard) {
      const quiet = (call.quiet ?? 0) + 1;
      if (quiet >= 3) {
        lines.push({ role: "robot", text: P.BYE_QUIET });
        await save({ quiet, outcome: call.outcome ?? "no-speech" });
        return xmlRes(P.sayAndHangUp(VOICE, P.BYE_QUIET));
      }
      await save({ quiet });
      return xmlRes(P.sayAndListen(VOICE, P.NOBODY, url("turn")));
    }
    lines.push({ role: "caller", text: heard.slice(0, 600) });
    const d = P.dayOff(s);
    const alarm = P.looksUrgent(heard);
    if (alarm)
      lines.push({
        role: "note",
        text: "The caller may be describing an emergency. If anyone could be in danger, tell them to call 911 first.",
      });
    const caller = call.caller_id ? await callerFor(call.site, from, false) : null;
    const lookups = new Map<string, Any>();
    lines
      .filter(l => l.role === "lookup")
      .forEach(l => {
        try {
          (JSON.parse(l.text) as Any[]).forEach(f => lookups.set(f.item_key, f));
        } catch (_) {
          /* "nothing found" */
        }
      });
    let out: Any;
    try {
      out = await think(s, caller, lines, call.site, lookups, d);
    } catch (e) {
      console.error("think", (e as Error).message);
      out = { say: P.HICCUP.replace("{owner}", s.owner_name ?? "the owner"), action: "voicemail" };
    }
    if (out.caller_name && call.caller_id)
      await admin
        .from("phone_callers")
        .update({ name: String(out.caller_name).slice(0, 80) })
        .eq("id", call.caller_id)
        .is("name", null);
    if (out.nickname && call.caller_id)
      await admin
        .from("phone_callers")
        .update({ nickname: String(out.nickname).slice(0, 40) })
        .eq("id", call.caller_id);
    if (out.action === "save_request" && out.request)
      await saveRequest(s, call.site, callSid, caller, from, out.request, lookups, out.caller_name, d.on);
    if (out.say) lines.push({ role: "robot", text: out.say });
    const turns = (call.turns ?? 0) + 1;
    // Day off: a message (keep talking), a sales call (polite goodbye) or an emergency (ring the owner's cell).
    if (out.action === "ring_owner" && !(d.on && P.mayRing(s, "emergency"))) out.action = "take_message"; // not allowed: urgent message instead
    if (out.action === "pitch" && !d.on) out.action = "take_message";
    if (["take_message", "pitch", "ring_owner"].includes(out.action)) {
      const m = out.message ?? { about: heard };
      const urgent = out.action === "ring_owner" || m.urgent === true;
      await saveMessage(
        call.site,
        callSid,
        caller,
        from,
        out.action === "pitch" ? "pitch" : "message",
        m,
        d.on,
        urgent,
        out.caller_name,
      );
      if (out.action === "pitch") {
        await save({ turns, quiet: 0, outcome: "pitch" });
        return xmlRes(
          P.sayAndHangUp(
            VOICE,
            out.say ||
              "Thanks for calling. We don't buy anything over the phone, but you're welcome to send something by mail. Goodbye!",
          ),
        );
      }
      if (out.action === "ring_owner") {
        const ring = P.RING_EMERGENCY(s);
        lines.push({ role: "robot", text: ring });
        await save({ turns, quiet: 0, outcome: "rang-owner" });
        return xmlRes(
          P.sayAndDial(
            VOICE,
            (out.say ? out.say + " " : "") + ring,
            s.ring_number,
            url("dial-done", "&why=emergency"),
            s.line_number,
          ),
        );
      }
      if (urgent && d.on)
        await textOwner(
          s,
          `URGENT from the order line: ${out.caller_name ?? caller?.name ?? from ?? "a caller"}: ${m.about}`.slice(
            0,
            300,
          ),
        );
      await save({ turns, quiet: 0, outcome: call.outcome === "request" ? "request" : "message" });
      return xmlRes(P.sayAndListen(VOICE, out.say || "Got it. I've written that down. Anything else?", url("turn")));
    }
    if (out.action === "voicemail" || turns >= MAX_TURNS) {
      const lead = out.action === "voicemail" && out.say ? out.say + " " : "That's a lot of talking, even for me. ";
      lines.push({ role: "robot", text: P.VOICEMAIL(s) });
      await save({ turns, quiet: 0 });
      return xmlRes(P.voicemail(VOICE, lead + P.VOICEMAIL(s), url("vm-done"), url("vm-text")));
    }
    if (out.action === "save_request") await save({ turns, quiet: 0, outcome: "request" });
    else await save({ turns, quiet: 0 });
    if (out.action === "goodbye") return xmlRes(P.sayAndHangUp(VOICE, out.say || "Thanks for calling. Goodbye!"));
    return xmlRes(P.sayAndListen(VOICE, out.say || "Go ahead, I'm listening.", url("turn")));
  }

  if (step === "dial-done") {
    const status = params.get("DialCallStatus") ?? "";
    const why = new URL(req.url).searchParams.get("why") === "vip" ? "vip" : "emergency";
    if (status === "completed") {
      lines.push({
        role: "note",
        text: `Rang the owner (${why === "vip" ? "always-ring caller" : "emergency"}): they talked.`,
      });
      await save({ outcome: "rang-owner" });
      return xmlRes(P.sayAndHangUp(VOICE, "Thanks for calling. Goodbye!"));
    }
    lines.push({
      role: "note",
      text: `Rang the owner (${why === "vip" ? "always-ring caller" : "emergency"}): no answer (${status || "unknown"}).`,
    });
    let say: string;
    if (why === "emergency") {
      const { data: last } = await admin
        .from("phone_requests")
        .select("item,name,phone")
        .eq("call_sid", callSid)
        .eq("kind", "message")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      await textOwner(
        s,
        `URGENT from the order line, you didn't pick up: ${last?.name ?? last?.phone ?? from ?? "a caller"}: ${last?.item ?? "listen to the call"}`.slice(
          0,
          300,
        ),
      );
      say = P.NO_ANSWER(s);
    } else say = P.NO_ANSWER_VIP(s);
    lines.push({ role: "robot", text: say });
    await save({});
    return xmlRes(P.sayAndListen(VOICE, say, url("turn")));
  }

  if (step === "vm-done") {
    await save({ outcome: call.outcome === "request" ? "request" : "voicemail" });
    return xmlRes(P.sayAndHangUp(VOICE, P.VM_THANKS));
  }

  if (step === "vm-text") {
    const text = (params.get("TranscriptionText") ?? "").trim();
    const rec = params.get("RecordingUrl") ?? "";
    const caller = call.caller_id
      ? (await admin.from("phone_callers").select("name").eq("id", call.caller_id).maybeSingle()).data
      : null;
    await admin.from("phone_requests").insert({
      site: call.site,
      kind: "voicemail",
      call_sid: callSid,
      caller_id: call.caller_id,
      name: caller?.name ?? null,
      phone: from,
      while_away: P.dayOff(s).on,
      item: (text || "Voicemail (no transcript). Listen in Twilio.").slice(0, 400),
      notes: rec ? `Recording: ${rec}`.slice(0, 600) : null,
      status: "new",
    });
    lines.push({ role: "note", text: `Voicemail: ${text || "(no transcript)"}` });
    await save({});
    return new Response("ok");
  }

  if (step === "status") {
    await save({ ended_at: new Date().toISOString(), outcome: call.outcome ?? "hangup" });
    if (s.texts_on !== false && Deno.env.get("PHONE_STRIPE_KEY")) await textAfterCall(callSid, call.from_phone, s);
    return new Response("ok");
  }
  return new Response("unknown step", { status: 404 });
}

Deno.serve(async req => {
  const step = new URL(req.url).searchParams.get("step") ?? "";
  try {
    if (step === "test" || step === "send-link") return await appStep(req, step);
    if (step === "stripe") return await stripeStep(req);
    if (step === "tick") {
      const { data: c } = await admin.from("shopify_conn").select("cron_key").eq("id", 1).maybeSingle();
      if (!c?.cron_key || req.headers.get("x-sync-key") !== c.cron_key) return new Response("no", { status: 403 });
      return json({ sent: await tick() });
    }
    if (req.method !== "POST") return new Response("POST only", { status: 405 });
    return await callStep(req, step);
  } catch (e) {
    console.error("phone-line", step, (e as Error).message);
    if (["voice", "turn"].includes(step))
      return xmlRes(
        P.sayAndHangUp(
          VOICE,
          "Sorry, the order robot tripped over its own cord. Please call the store directly. Goodbye!",
        ),
      );
    return new Response("error", { status: 500 });
  }
});
