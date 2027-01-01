// Supabase Edge Function "push-send": phone alerts that arrive even with the app closed (Web Push).
//   {action:"key"}  -> {key}  the store's public push key (the app needs it to turn alerts on). The key pair is made
//                     here the first time and kept in public.push_keys, which only the server can read.
//   {action:"send", kind, title, body, href}  -> {sent}  the device where something happened calls this; every OTHER
//                     person whose level gets that kind and who turned it on gets it. Who gets what:
//                       pickup  (a special order is on the hold shelf)  shift lead and up
//                       reports (a checklist step reported not done)    manager and owner
//                       team    (a new team post)                       manager and owner; with to:"owner", the
//                                                                       owner alone (a post meant only for them)
//                       ownerq  (someone needs the owner)               manager and owner
//                       desk    (Send to desk in Shopify POS)            manager and owner
//   {action:"desk", id, kind, text}  -> {sent}  a new question from the counter, sent on by pos-api (header x-sync-key).
//                     Phone numbers and emails were already taken out of the text.
//   {action:"orders"}  -> {sent}  the database's morning timer (header x-sync-key, see push.sql): counts the customer
//                     orders in trouble with the app's own rules (app/customer-order.js) and tells the people who
//                     turned on the "orders" alert (shift lead and up). A count only, never a name or a title.
// Apart from the timer, only signed-in people on the staff list can call it. Text is cut short and never includes customer details
// beyond what the caller sends (the app sends a book title, not a customer's name). A front desk login picks from the app's
// own titles and can't put a link in the words.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { ordersInTrouble, salesToName } from "../_shared/orderwatch.js";

const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const RANK: Record<string, number> = { staff: 1, lead: 2, manager: 3, owner: 4 };
const MIN: Record<string, number> = { pickup: 2, orders: 2, reports: 3, team: 3, ownerq: 3, desk: 3 };
const DESK: Record<string, string> = { ok: "The counter needs an OK", stuck: "Someone at the counter is stuck", return: "A return needs you", price: "A price question", other: "A question from the counter" };
const cut = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

const sameText = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
// The push services phones and browsers really use: Google, Mozilla, Apple, Microsoft. A device row can hold any https
// address, and this server must not be sent to knock on others.
const PUSH_HOST = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/;
function pushHost(endpoint: string) {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.port && !u.username && !u.password && PUSH_HOST.test(u.hostname);
  } catch {
    return false;
  }
}
// What a front desk login may put in big letters on a manager's phone: the titles the app itself uses. Anything else
// becomes the first one for that kind, so an alert can't pretend to be from the bank.
const TITLES: Record<string, string[]> = {
  pickup: ["A special order arrived"],
  orders: ["A customer order needs you"],
  reports: ["Step not done", "Something broke"],
  team: ["New in Team voice", "Someone needs you to read this today"],
  ownerq: ["A question for the owner", "Needed today"],
};
const noLinks = (s: string) => s.replace(/(https?:\/\/|www\.)\S*/gi, "").replace(/\s+/g, " ").trim();
type Admin = ReturnType<typeof createClient>;

async function pushKeys(admin: Admin) {
  let { data: keys } = await admin.from("push_keys").select("public_key, private_key").eq("id", 1).maybeSingle();
  if (!keys) {
    const k = webpush.generateVAPIDKeys();
    await admin.from("push_keys").insert({ id: 1, public_key: k.publicKey, private_key: k.privateKey });
    ({ data: keys } = await admin.from("push_keys").select("public_key, private_key").eq("id", 1).maybeSingle());
  }
  return keys as { public_key: string; private_key: string } | null;
}

// To everyone whose level gets this kind and who turned it on, except the person who caused it.
async function sendAll(admin: Admin, keys: { public_key: string; private_key: string }, kind: string, payload: string, except = "", min = MIN[kind]) {
  const { data: people } = await admin.from("desk_members").select("email, role");
  const ok = new Set((people ?? []).filter((p) => (RANK[p.role] ?? 1) >= min && p.email !== except).map((p) => p.email));
  const { data: subs } = await admin.from("push_subs").select("id, email, endpoint, p256dh, auth, kinds").contains("kinds", [kind]);
  webpush.setVapidDetails(Deno.env.get("PUSH_CONTACT") ?? "mailto:alerts@example.com", keys.public_key, keys.private_key);
  let sent = 0;
  for (const s of (subs ?? []).filter((s) => ok.has(s.email) && pushHost(s.endpoint))) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload,
        kind === "desk" ? { TTL: 1800, urgency: "high" } : { TTL: 6 * 3600, urgency: "normal" }); // a customer is standing there
      sent++;
      await admin.from("push_subs").update({ last_ok: new Date().toISOString() }).eq("id", s.id);
    } catch (e) {
      // 404/410: the device turned alerts off or the app was removed; forget it
      // deno-lint-ignore no-explicit-any
      const code = (e as any)?.statusCode;
      if (code === 404 || code === 410) await admin.from("push_subs").delete().eq("id", s.id);
    }
  }
  return sent;
}

// Hand-typed register sales that match no order (app/sale-ask.js). If they can't be read, the order alert still goes out.
// deno-lint-ignore no-explicit-any
async function unexplainedSales(admin: Admin, docs: Record<string, any>) {
  const from = new Date(Date.now() - 4 * 864e5).toISOString();
  const { data: lines, error } = await admin.from("shopify_order_lines").select("order_id, order_name, at, day, title, net, qty")
    .is("variant_id", null).eq("cancelled", false).eq("source", "pos").gt("qty", 0).gte("at", from).limit(500);
  if (error || !lines?.length) return 0;
  const { data: orders } = await admin.from("shopify_orders").select("order_id, customer").in("order_id", [...new Set(lines.map((l) => l.order_id))]);
  const who = new Map((orders ?? []).map((o) => [o.order_id, o.customer]));
  return salesToName(docs, lines.map((l) => ({ ...l, receipt: l.order_name, customer: who.get(l.order_id) ?? "" })), Date.now());
}

// A question from the counter, to whoever ticked it on their own device.
// deno-lint-ignore no-explicit-any
async function deskAsk(admin: Admin, body: any) {
  const keys = await pushKeys(admin);
  if (!keys) return json({ error: "no-keys" }, 500);
  const payload = JSON.stringify({ title: DESK[String(body.kind)] ?? DESK.other, body: cut(body.text, 140), href: "#/desk", tag: "desk-" + cut(body.id, 40) });
  return json({ sent: await sendAll(admin, keys, "desk", payload) });
}

// The morning look at every customer order, for the days nobody opens the app.
async function ordersMorning(admin: Admin) {
  const { data: docs, error } = await admin.from("app_docs").select("key, data").in("key", ["people", "wants", "listorders"]);
  if (error) return json({ error: "read" }, 500);
  const n = ordersInTrouble(Object.fromEntries((docs ?? []).map((d) => [d.key, d.data])), new Date().toISOString().slice(0, 10));
  const sales = await unexplainedSales(admin, Object.fromEntries((docs ?? []).map((d) => [d.key, d.data])));
  if (!n && !sales) return json({ sent: 0, trouble: 0, sales: 0 });
  const keys = await pushKeys(admin);
  if (!keys) return json({ error: "no-keys" }, 500);
  const payload = JSON.stringify({
    title: n ? (n === 1 ? "1 customer order needs you" : `${n} customer orders need you`) : "Was this an order?",
    body: n
      ? "Someone is counting on it. Open the app to see the next step."
      : (sales === 1 ? "1 sale was" : `${sales} sales were`) + " rung up by hand with no order to match. Was someone waiting for something?",
    href: "#/trace",
    tag: "orders",
  });
  return json({ sent: await sendAll(admin, keys, "orders", payload), trouble: n, sales });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const timer = req.headers.get("x-sync-key");
  if (timer) {
    const { data: conn } = await admin.from("shopify_conn").select("cron_key").eq("id", 1).maybeSingle();
    if (!conn?.cron_key || !sameText(timer, conn.cron_key)) return json({ error: "bad-key" }, 401);
    const b = await req.json().catch(() => ({}));
    return b?.action === "desk" ? deskAsk(admin, b) : ordersMorning(admin);
  }
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: u } = await asUser.auth.getUser();
  const me = u?.user?.email?.toLowerCase();
  if (!me) return json({ error: "signin" }, 401);
  const { data: member } = await asUser.rpc("is_desk_member");
  if (!member) return json({ error: "not-staff" }, 403);
  // deno-lint-ignore no-explicit-any
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "bad-json" }, 400); }

  const keys = await pushKeys(admin);
  if (!keys) return json({ error: "no-keys", detail: "Run the one-paste SQL (push.sql part) first." }, 500);
  if (body.action === "key") return json({ key: keys.public_key });
  if (body.action !== "send") return json({ error: "action" }, 400);

  const kind = String(body.kind ?? "");
  if (!(kind in MIN)) return json({ error: "kind" }, 400);
  const { data: role } = await asUser.rpc("my_role");
  const desk = (RANK[role] ?? 1) < 2;
  const title = cut(body.title, 60);
  const payload = JSON.stringify({
    title: (desk && !TITLES[kind].includes(title) ? TITLES[kind][0] : title) || "Downtown Stube",
    body: desk ? noLinks(cut(body.body, 140)) : cut(body.body, 140),
    href: /^#\/[a-z]+(\/[\w-]*)?$/.test(String(body.href ?? "")) ? body.href : "#/home",
    tag: kind,
  });
  // to:'owner' (first PIN set on the tablet, wrong-PIN lock) is a safety alert for the owner. When the tablet is signed in
  // as the owner, the sender IS the owner, so skipping the sender would skip every owner phone: send to them too.
  const toOwner = body.to === "owner";
  return json({ sent: await sendAll(admin, keys, kind, payload, toOwner ? "" : me, toOwner ? 4 : MIN[kind]) });
});
