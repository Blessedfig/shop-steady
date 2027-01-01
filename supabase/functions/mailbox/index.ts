// Supabase Edge Function "mailbox": reads the store mailbox for the buying side. Read only.
//   tick  (every 30 minutes from the database timer, header x-sync-key):
//         1. Shipping emails -> record_shipment_notice, which attaches carrier and tracking to the matching order.
//            PRH "Email ASN" messages are read exactly in code; other vendors' shipping emails (Amazon, Faire...)
//            are read by the AI, which only extracts.
//         2. Supplier replies: mail from the domains of vendors you are opening accounts with (and bounces of mail
//            sent to them) is filed in vendor_mail, so Vendor setup shows what is waiting on you.
//         3. Order, shipping, receipt and bill emails (Faire, PRH, Amazon, eBay, AbeBooks, U.S. Bank, credit unions,
//            Shopify Capital, the utility) are kept once each in order_mail, from Zoho and from Gmail when connected.
//            The app reads them with its own readers when a manager opens it (app/mailwatch.js, supabase/order-watch.sql).
//   paste (manager or owner): the same for a shipping email or notice pasted on the Orders screen.
//   now   (manager or owner): step 3 right away ("Check email now" on the Email watch screen).
// Secrets: ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN (a Zoho "Self Client" with scope
// ZohoMail.messages.READ; see supabase/CATALOG.md), optional ZOHO_DC (default "com"), ANTHROPIC_API_KEY for non-PRH emails.
// Gmail (optional, a second mailbox): GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, a Google OAuth client
// with only the scope https://www.googleapis.com/auth/gmail.readonly (steps on the Email watch screen).
// The function only reads mail. It never sends, moves or deletes anything in the mailbox.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";
import { AiCapError, metered } from "../_shared/aimeter.mjs";
import { parsePrhAsn } from "./prh.js";

const MODEL = Deno.env.get("IMPORT_MODEL") ?? "claude-opus-5-5";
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

export type Notice = {
  source_id?: string;
  vendor_name: string;
  po_ref: string | null;
  order_ref: string | null;
  carrier: string;
  tracking: string[];
  ship_date: string | null;
  lines: { isbn: string; qty: number; unit_price: number | null; title: string }[];
};

// ---------- any other shipping email (AI extracts, code checks) ----------
const SYSTEM = `You read one shipping or order-status email sent to a bookstore by a supplier (publisher, distributor,
Amazon, Faire or similar). Give the supplier name, the store's purchase order number if shown (po_ref), the supplier's
own order number (order_ref), the carrier, every package tracking number, the ship date (YYYY-MM-DD) and the items with
ISBN (13 digits, "" if none), title and quantity. If the email is not about a shipment, return an empty tracking list.
Never invent numbers.`;
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["vendor_name", "po_ref", "order_ref", "carrier", "tracking", "ship_date", "lines"],
  properties: {
    vendor_name: { type: "string" },
    po_ref: { type: "string" },
    order_ref: { type: "string" },
    carrier: { type: "string" },
    tracking: { type: "array", items: { type: "string" } },
    ship_date: { type: "string" },
    lines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["isbn", "title", "qty"],
        properties: { isbn: { type: "string" }, title: { type: "string" }, qty: { type: "number" } },
      },
    },
  },
};
// AI help switch (Dec 18 2026, supabase/facts.sql ai_help_mode): with "No AI" or "Only my own AI", other vendors'
// emails aren't read by AI; PRH emails are still read exactly in code, and the rest can be pasted by hand.
let aiAllowed = true;
// deno-lint-ignore no-explicit-any
async function aiOff(db: any): Promise<boolean> {
  const { data, error } = await db.rpc("ai_help_mode", { p_site: "main" });
  return !error && data != null && data !== "built";
}
// null: read, and it holds no tracking number. undefined: not read (AI is off, or the month's budget is used up).
async function aiRead(text: string): Promise<Notice | null | undefined> {
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey || !aiAllowed) return undefined;
  const client = metered(
    new Anthropic({ apiKey }),
    createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    }),
    "mailbox",
  );
  // deno-lint-ignore no-explicit-any
  const params: any = {
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: "user", content: text.slice(0, 60000) }],
  };
  let res;
  try {
    res = await client.beta.messages.create(params);
  } catch (e) {
    // the month's AI budget is used up: stop reading other vendors' emails with AI until next month (PRH still read in code)
    if (e instanceof AiCapError) {
      aiAllowed = false;
      return undefined;
    }
    throw e;
  }
  const block = res.content.find(b => b.type === "text");
  if (!block) return null;
  // deno-lint-ignore no-explicit-any
  const o = JSON.parse((block as any).text);
  const tracking = (o.tracking ?? [])
    .map((t: string) => String(t).replace(/\s/g, "").toUpperCase())
    .filter((t: string) => /^[A-Z0-9]{8,40}$/.test(t));
  if (!tracking.length) return null;
  return {
    vendor_name: String(o.vendor_name ?? "").slice(0, 80),
    po_ref: o.po_ref || null,
    order_ref: o.order_ref || null,
    carrier: String(o.carrier ?? "").slice(0, 60),
    tracking,
    ship_date: /^\d{4}-\d{2}-\d{2}$/.test(o.ship_date) ? o.ship_date : null,
    lines: (o.lines ?? [])
      .filter((l: { isbn: string }) => /^97[89]\d{10}$/.test(l.isbn))
      .map((l: { isbn: string; title: string; qty: number }) => ({
        isbn: l.isbn,
        title: l.title,
        qty: l.qty,
        unit_price: null,
      })),
  };
}
const htmlToText = (h: string) =>
  h
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|tr|div)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .trim();

// ---------- who sent it ----------
// A mailbox search for "usbank.com" can also find that text in a name or inside a longer domain, so the sender is checked
// here too. The address is the part in the last < >; the name in front of it is whatever the sender typed.
// A line that lists a second sender counts as nobody. app/mailwatch.js checks the same way (tests/mailbox-fn-test.mjs runs both on the same list).
export function addressOf(from: unknown): string {
  const s = String(from ?? "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
  const m = /<([^<>]*)>$/.exec(s);
  const a = (m ? m[1] : s).trim().toLowerCase();
  const name = m ? s.slice(0, m.index).replace(/"(?:[^"\\]|\\.)*"/g, " ") : "";
  const others = name.match(/[^\s@,;:"()]+@[^\s@,;:"()]+/g) ?? [];
  if (/[<>]/.test(name) || others.some(x => x.split("@")[1].toLowerCase() !== a.split("@")[1])) return "";
  return /^[^\s@<>,;:"()]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(a) ? a : "";
}
// Addresses these shops lend to their sellers and buyers: the words in that mail are a stranger's, not the shop's.
const LENT = ["marketplace.amazon.com", "members.ebay.com"];
// who: a domain ("faire.com", also mail.faire.com) or one whole address ("automated@airbnb.com").
export function isFrom(from: unknown, who: string): boolean {
  const a = addressOf(from),
    d = a.split("@")[1] ?? "",
    at = (x: string) => d === x || d.endsWith("." + x);
  who = who.toLowerCase();
  return !!a && (who.includes("@") ? a === who : at(who)) && !LENT.some(at);
}

// ---------- Zoho Mail (read only) ----------
const SEARCHES = [
  { key: "sender:sdbatch@prh.com", who: "sdbatch@prh.com", exact: true }, // PRH Email ASN
  { key: "sender:shipment-tracking@amazon.com", who: "shipment-tracking@amazon.com", exact: false }, // Amazon shipped
  { key: "subject:shipped AND sender:faire.com", who: "faire.com", exact: false }, // Faire shipped
];
const AI_A_DAY = 20; // emails read by AI in a day, so odd mail can never use up the month's AI budget
async function zoho() {
  const id = Deno.env.get("ZOHO_CLIENT_ID"),
    secret = Deno.env.get("ZOHO_CLIENT_SECRET"),
    refresh = Deno.env.get("ZOHO_REFRESH_TOKEN");
  if (!id || !secret || !refresh) return null;
  const dc = Deno.env.get("ZOHO_DC") ?? "com";
  const t = await fetch(
    `https://accounts.zoho.${dc}/oauth/v2/token?` +
      new URLSearchParams({
        refresh_token: refresh,
        client_id: id,
        client_secret: secret,
        grant_type: "refresh_token",
      }),
    { method: "POST" },
  ).then(r => r.json());
  if (!t.access_token) throw new Error("Zoho sign-in failed: " + (t.error ?? "no token"));
  const api = `https://mail.zoho.${dc}/api`,
    h = { Authorization: "Zoho-oauthtoken " + t.access_token };
  const acct =
    Deno.env.get("ZOHO_ACCOUNT_ID") ??
    (await fetch(`${api}/accounts`, { headers: h }).then(r => r.json())).data?.[0]?.accountId;
  if (!acct) throw new Error("No Zoho mail account found");
  return {
    // deno-lint-ignore no-explicit-any
    search: async (key: string): Promise<any[]> =>
      (
        await fetch(`${api}/accounts/${acct}/messages/search?` + new URLSearchParams({ searchKey: key, limit: "25" }), {
          headers: h,
        }).then(r => r.json())
      ).data ?? [],
    content: async (folderId: string, messageId: string) =>
      (
        await fetch(`${api}/accounts/${acct}/folders/${folderId}/messages/${messageId}/content`, { headers: h }).then(
          r => r.json(),
        )
      ).data?.content ?? "",
  };
}

// ---------- Gmail (read only, optional) ----------
async function gmail() {
  const id = Deno.env.get("GMAIL_CLIENT_ID"),
    secret = Deno.env.get("GMAIL_CLIENT_SECRET"),
    refresh = Deno.env.get("GMAIL_REFRESH_TOKEN");
  if (!id || !secret || !refresh) return null;
  const t = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: id,
      client_secret: secret,
      refresh_token: refresh,
      grant_type: "refresh_token",
    }),
  }).then(r => r.json());
  if (!t.access_token) throw new Error("Gmail sign-in failed: " + (t.error ?? "no token"));
  const api = "https://gmail.googleapis.com/gmail/v1/users/me",
    h = { Authorization: "Bearer " + t.access_token };
  const b64 = (s: string) => {
    try {
      return new TextDecoder().decode(
        Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)),
      );
    } catch {
      return "";
    }
  };
  // deno-lint-ignore no-explicit-any
  const bodyOf = (p: any): { html: string; text: string } => {
    const out = { html: "", text: "" };
    // deno-lint-ignore no-explicit-any
    const walk = (x: any) => {
      if (!x) return;
      if (x.body?.data) {
        if (x.mimeType === "text/html" && !out.html) out.html = b64(x.body.data);
        else if (x.mimeType === "text/plain" && !out.text) out.text = b64(x.body.data);
      }
      (x.parts ?? []).forEach(walk);
    };
    walk(p);
    return out;
  };
  return {
    // deno-lint-ignore no-explicit-any
    list: async (q: string): Promise<any[]> =>
      (
        await fetch(`${api}/messages?` + new URLSearchParams({ q, maxResults: "50" }), { headers: h }).then(r =>
          r.json(),
        )
      ).messages ?? [],
    get: async (mid: string) => {
      const m = await fetch(`${api}/messages/${mid}?format=full`, { headers: h }).then(r => r.json());
      const hd = (n: string) =>
        (m.payload?.headers ?? []).find((x: { name: string }) => x.name.toLowerCase() === n)?.value ?? "";
      const b = bodyOf(m.payload);
      return {
        // a mail with two From lines is from nobody we know
        sender:
          (m.payload?.headers ?? []).filter((x: { name: string }) => x.name.toLowerCase() === "from").length === 1
            ? hd("from")
            : "",
        subject: hd("subject"),
        at: Number(m.internalDate) || Date.now(),
        body: b.html || b.text,
      };
    },
  };
}

// Who sends order, shipping, receipt and bill emails. One list for both mailboxes; the app decides what each one says.
export const WATCH = [
  "faire.com",
  "prh.com",
  "penguinrandomhouse.com",
  "amazon.com",
  "ebay.com",
  "abebooks.com",
  "usbank.com",
  // credit unions (statement notices): add a store's own here
  "covantagecu.org",
  "summitcreditunion.com",
  "uwcu.org",
  "shopify.com",
  "paymentservicenetwork.com",
  "automated@airbnb.com",
]; // room bookings (glance.js reads "Reservation confirmed" and cancellations)
const DAYS = 45;
// deno-lint-ignore no-explicit-any
async function collectOrderMail(admin: any, mail: any, gm: any, cap = 80) {
  let kept = 0;
  const since = Date.now() - DAYS * 864e5;
  const keep = async (
    source_id: string,
    mailbox: string,
    sender: string,
    subject: string,
    at: number,
    body: () => Promise<string>,
  ) => {
    if (kept >= cap || at < since || !WATCH.some(w => isFrom(sender, w))) return;
    const { data: seen } = await admin.from("order_mail").select("id").eq("source_id", source_id).maybeSingle();
    if (seen) return;
    const text = String(await body()).slice(0, 300000);
    const { error } = await admin.from("order_mail").insert({
      source_id,
      mailbox,
      sender: sender.slice(0, 200),
      subject: subject.slice(0, 300),
      received_at: new Date(at).toISOString(),
      body: text,
    });
    if (!error) kept++;
  };
  if (mail)
    for (const d of WATCH) {
      // deno-lint-ignore no-explicit-any
      for (const m of (await mail.search("sender:" + d)) as any[]) {
        await keep(
          "zoho:" + m.messageId,
          "zoho",
          String(m.fromAddress ?? ""),
          String(m.subject ?? ""),
          Number(m.receivedTime),
          () => mail.content(m.folderId, m.messageId),
        );
      }
    }
  if (gm) {
    for (const m of await gm.list(`from:(${WATCH.join(" OR ")}) newer_than:${DAYS}d`)) {
      const sid = "gmail:" + m.id;
      const { data: seen } = await admin.from("order_mail").select("id").eq("source_id", sid).maybeSingle();
      if (seen || kept >= cap) continue;
      const g = await gm.get(m.id);
      await keep(sid, "gmail", g.sender, g.subject, g.at, async () => g.body);
    }
  }
  return kept;
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  aiAllowed = !(await aiOff(admin));
  // deno-lint-ignore no-explicit-any
  let body: any;
  try {
    body = (await req.json()) ?? {};
  } catch {
    body = {};
  }

  if (body.action === "paste") {
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: role } = await asUser.rpc("my_role");
    if (role !== "owner" && role !== "manager") return json({ error: "manager-only" }, 403);
    const text = String(body.text ?? "").slice(0, 200000);
    if (!text.trim()) return json({ error: "no-input" }, 400);
    let n: Notice | null | undefined = parsePrhAsn(text);
    try {
      if (!n) n = await aiRead(/<[a-z][\s\S]*>/i.test(text) ? htmlToText(text) : text);
    } catch (e) {
      return json({ error: "ai", detail: (e as Error).message }, 502);
    }
    if (!n || !n.tracking.length) return json({ error: "no-tracking" }, 422);
    const { data, error } = await asUser.rpc("record_shipment_notice", { p: n });
    if (error) return json({ error: error.message }, 400);
    return json({ notice: n, result: data });
  }

  if (body.action === "now") {
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: role } = await asUser.rpc("my_role");
    if (role !== "owner" && role !== "manager") return json({ error: "manager-only" }, 403);
    let mail,
      gm,
      err = "";
    try {
      mail = await zoho();
    } catch (e) {
      err += (e as Error).message + " ";
    }
    try {
      gm = await gmail();
    } catch (e) {
      err += (e as Error).message;
    }
    if (!mail && !gm) return json({ error: err.trim() || "No mailbox is connected yet" }, err ? 502 : 409);
    const kept = await collectOrderMail(admin, mail, gm);
    return json({ kept, zoho: !!mail, gmail: !!gm, error: err.trim() || undefined });
  }

  // timer
  const { data: conn } = await admin.from("shopify_conn").select("cron_key").eq("id", 1).maybeSingle();
  const key = req.headers.get("x-sync-key") ?? "";
  if (!conn?.cron_key || !sameText(key, conn.cron_key)) return json({ error: "bad-key" }, 401);
  let mail, gm;
  try {
    mail = await zoho();
  } catch (e) {
    return json({ error: (e as Error).message }, 502);
  }
  try {
    gm = await gmail();
  } catch (_) {
    gm = null;
  }
  // 3. order, shipping, receipt and bill emails for the app to read (both mailboxes)
  let kept = 0;
  try {
    kept = await collectOrderMail(admin, mail, gm);
  } catch (_) {
    /* the other steps still run */
  }
  if (!mail) return json({ kept, skipped: "Zoho Mail is not connected" });
  // One check at a time from here, so two at once can't read the same email twice or go past the day's limit. The turn is
  // a row whose time is moved on in one step; one that stopped halfway gives its turn up after 10 minutes.
  const TURN = "mailbox-turn",
    free = new Date(0).toISOString();
  await admin.from("ok_seen").upsert({ ref: TURN, at: free }, { onConflict: "ref", ignoreDuplicates: true });
  const { data: turn } = await admin
    .from("ok_seen")
    .update({ at: new Date().toISOString() })
    .eq("ref", TURN)
    .lt("at", new Date(Date.now() - 6e5).toISOString())
    .select("ref");
  if (!turn?.length) return json({ kept, skipped: "Another check is running" });
  try {
    return json({ kept, ...(await readShipping(admin, mail)) });
  } finally {
    await admin.from("ok_seen").update({ at: free }).eq("ref", TURN);
  }
});

// The timer's steps 1 and 2 (top of this file).
// deno-lint-ignore no-explicit-any
async function readShipping(admin: any, mail: any) {
  let read = 0,
    matched = 0,
    ai = 0;
  const { count } = await admin
    .from("ai_spend")
    .select("id", { count: "exact", head: true })
    .eq("job", "mailbox")
    .gte("at", new Date(Date.now() - 864e5).toISOString());
  const aiMax = Math.min(10, AI_A_DAY - (count ?? 0));
  for (const s of SEARCHES) {
    for (const m of await mail.search(s.key)) {
      if (!isFrom(m.fromAddress, s.who)) continue;
      const sid = "zoho:" + m.messageId;
      const { data: seen } = await admin.from("shipment_notices").select("id").eq("source_id", sid).maybeSingle();
      if (seen) continue;
      if (Date.now() - Number(m.receivedTime) > 45 * 864e5) continue;
      // An email the AI found nothing in is not read again; one where the call failed gets a second try, then no more.
      const ref = "mail:" + sid,
        failed = "mail-try:" + sid;
      let tried = false;
      if (!s.exact) {
        if (ai >= aiMax || !aiAllowed) continue;
        const { data: before } = await admin.from("ok_seen").select("ref").in("ref", [ref, failed]);
        if ((before ?? []).some((x: { ref: string }) => x.ref === ref)) continue;
        tried = !!before?.length;
      }
      const done = (r: string) => admin.from("ok_seen").upsert({ ref: r });
      const html = await mail.content(m.folderId, m.messageId);
      let n: Notice | null | undefined = null;
      if (s.exact) n = parsePrhAsn(html);
      else {
        ai++;
        try {
          n = await aiRead(htmlToText(html));
        } catch (_) {
          await done(tried ? ref : failed);
          continue;
        }
        if (n === null) await done(ref);
      }
      if (!n) continue;
      const { data, error } = await admin.rpc("record_shipment_notice", { p: { ...n, source_id: sid } });
      if (error) {
        if (!s.exact) await done(tried ? ref : failed);
        continue;
      }
      read++;
      if (data?.matched) matched++;
    }
  }
  // 2. supplier replies and bounces
  const { data: watch } = await admin.from("vendor_mail_watch").select("vendor_id,domain");
  let filed = 0;
  const since = Date.now() - 60 * 864e5;
  const file = async (
    m: {
      messageId: string;
      fromAddress?: string;
      sender?: string;
      subject?: string;
      summary?: string;
      receivedTime: string;
    },
    vendor_id: string,
    kind: string,
  ) => {
    const { error } = await admin.from("vendor_mail").insert({
      source_id: "zoho:" + m.messageId,
      vendor_id,
      kind,
      sender: String(m.fromAddress ?? m.sender ?? "").slice(0, 200),
      subject: String(m.subject ?? "").slice(0, 300),
      summary: String(m.summary ?? "")
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, "&")
        .slice(0, 600),
      received_at: new Date(Number(m.receivedTime)).toISOString(),
    });
    if (!error) filed++;
  };
  const AUTO =
    /ticket|received your|we have received|thank you for (contacting|reaching)|out of (the )?office|closure|automatic|auto-?reply|do not reply/i;
  for (const d of [...new Set<string>((watch ?? []).map((w: { domain: string }) => w.domain))]) {
    const vid = watch!.find((w: { domain: string }) => w.domain === d)!.vendor_id;
    for (const m of await mail.search("sender:" + d)) {
      if (Number(m.receivedTime) < since || !isFrom(m.fromAddress, d)) continue;
      await file(
        m,
        vid,
        AUTO.test(`${m.subject} ${m.summary}`) || /no-?reply/i.test(m.fromAddress ?? "") ? "auto" : "reply",
      );
    }
  }
  for (const m of await mail.search("sender:mailer-daemon")) {
    if (Number(m.receivedTime) < since) continue;
    const to = /([\w.+-]+@([\w-]+\.[\w.-]+))/.exec(String(m.summary ?? ""));
    const w = to && (watch ?? []).find((x: { domain: string }) => x.domain === to[2].toLowerCase().replace(/\.+$/, ""));
    if (w) await file({ ...m, subject: "Bounced: " + to![1] }, w.vendor_id, "bounce");
  }
  return { read, matched, filed };
}
