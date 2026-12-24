// Supabase Edge Function "page-assist": the browser helper's "Bring this page into the app" button.
// The helper (extension/) sends the text of the vendor page the person is looking at. Claude says what kind of page it
// is and pulls out what the app could save: the items with codes, quantities and costs, the vendor's order number and
// date, totals, and vendor terms. NOTHING is saved here: the helper shows the result, the person checks and edits it,
// and only their button press saves it (ext_record_order, ext_add_to_order, ext_save_costs in supabase/extension.sql).
//   - Shift leads and up. Each read takes one from the store's daily allowance (page_assist_take), so cost is capped.
//   - Social Security, tax id, card and bank-style numbers are removed before the model sees the text (ISBNs stay).
//   - The Anthropic API key lives only here, as the secret ANTHROPIC_API_KEY (the same one ask and records-import use).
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

// Default Claude Opus 5.5. Set PAGE_MODEL=claude-haiku-5-5 to cut the cost per page a lot if its reading is good enough.
const MODEL = Deno.env.get("PAGE_MODEL") ?? "claude-opus-5-5";
// Server-side refusal fallbacks exist for Opus/Sonnet/Fable, not Haiku.
const FALLBACKS = !/haiku/.test(MODEL);
// The app's own site, plus browser extensions (Chrome/Edge: chrome-extension://<id>, Firefox: moz-extension://<id>).
// Set EXTENSION_IDS (comma separated) to allow only your installed helper's id; when unset any extension origin may call,
// which is still safe because every call needs a signed-in staff member's token.
const APP_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
const EXT_IDS = (Deno.env.get("EXTENSION_IDS") ?? "")
  .split(",")
  .map(s => s.trim())
  .filter(Boolean);
function corsFor(origin: string | null) {
  let ok = origin === APP_ORIGIN;
  const m = /^(chrome|moz|safari-web)-extension:\/\/([a-z0-9-]+)$/i.exec(origin ?? "");
  if (m) ok = !EXT_IDS.length || EXT_IDS.includes(m[2]);
  return {
    "Access-Control-Allow-Origin": ok && origin ? origin : APP_ORIGIN,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

const SYSTEM = `You help a small independent store (usually a bookstore that also sells gifts) bring what is on a supplier's
web page into its store management app. You get the page's address, title and visible text. Decide what the page is:
- "order": an order confirmation, order detail, invoice, packing slip or shipping notice for an order the store placed.
- "cart": a shopping cart or checkout page not yet placed.
- "product": one product's page.
- "list": search results, a catalog, a price list, a new-releases list or a category page with several products.
- "vendor": account terms, a credit application result, a rep's page, shipping or minimum-order rules.
- "form": a form asking for the store's business details (account application, tax-exempt form, sign-up).
- "other": anything else.
Pull out the items: for each, the code exactly as printed (ISBN-13 or ISBN-10 for books, else UPC, else the supplier's
SKU or item number), title, author or brand, quantity ordered (orders and carts only, else null), the store's unit
cost (wholesale, net or "your price"; null if not shown) and list or retail price (MSRP, list, retail; null if not shown).
Give the supplier's own order or invoice number and the order date (YYYY-MM-DD) when printed, and the totals.
For "vendor" pages give the terms you see. Never invent numbers, codes or dates: leave them empty or null.
Never output Social Security numbers, tax ids, card or bank numbers, passwords or personal addresses of customers.
"summary": one plain sentence a busy store owner understands, like "Faire order #ABC123 from Nov 30: 6 items, $212.40".
"tips": up to 3 short, specific things the store's data could tell them here, phrased as what the helper will show
(for example "Check which of these 40 titles you already have on the shelf" or "Compare this cost with what you paid last time").`;

const str = { type: "string" };
const num = { type: ["number", "null"] };
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["kind", "summary", "vendor", "order_ref", "order_date", "items", "totals", "terms", "tips"],
  properties: {
    kind: { type: "string", enum: ["order", "cart", "product", "list", "vendor", "form", "other"] },
    summary: str,
    vendor: str,
    order_ref: str,
    order_date: str,
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["code", "title", "by", "qty", "cost", "list_price"],
        properties: { code: str, title: str, by: str, qty: { type: ["integer", "null"] }, cost: num, list_price: num },
      },
    },
    totals: {
      type: "object",
      additionalProperties: false,
      required: ["subtotal", "shipping", "tax", "total"],
      properties: { subtotal: num, shipping: num, tax: num, total: num },
    },
    terms: {
      type: "object",
      additionalProperties: false,
      required: ["payment", "minimum", "free_freight", "returns"],
      properties: { payment: str, minimum: str, free_freight: str, returns: str },
    },
    tips: { type: "array", items: str },
  },
};

const PRIVATE = /\b\d{3}-\d{2}-\d{4}\b|\b\d{2}-\d{7}\b|\b(?:\d[ -]?){15,19}\b/g;
const unprivate = (t: string) =>
  t.replace(PRIVATE, m => (/^97[89]\d{10}$/.test(m.replace(/\D/g, "")) ? m : "[removed]"));
const clip = (s: unknown, n: number) =>
  unprivate(String(s ?? ""))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, n);
const money = (n: unknown) =>
  typeof n === "number" && isFinite(n) && n >= 0 && n < 1e7 ? Math.round(n * 100) / 100 : null;

Deno.serve(async req => {
  const cors = corsFor(req.headers.get("Origin"));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: u } = await db.auth.getUser();
  if (!u?.user?.email) return json({ error: "signin" }, 401);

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
  const host = clip(body.host, 200),
    url = clip(body.url, 400),
    title = clip(body.title, 300);
  const text = unprivate(String(body.text ?? "")).slice(0, 30000);
  if (text.trim().length < 20) return json({ error: "no-input" }, 400);

  const { data: left, error: tErr } = await db.rpc("page_assist_take", { p_site: host, p_kind: null });
  if (tErr)
    return json(
      {
        error: /daily-limit/.test(tErr.message)
          ? "daily-limit"
          : /lead-only/.test(tErr.message)
            ? "lead-only"
            : "not-set-up",
      },
      403,
    );

  const client = metered(
    new Anthropic({ apiKey }),
    createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    }),
    "page-assist",
    u.user.email,
  );
  try {
    // deno-lint-ignore no-explicit-any
    const params: any = {
      model: MODEL,
      max_tokens: 16000,
      ...(FALLBACKS ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: `Address: ${url}\nPage title: ${title}\nThe store calls this supplier: ${clip(body.vendor, 80) || "(not linked yet)"}\n\nPage text:\n${text}`,
        },
      ],
    };
    const res = FALLBACKS ? await client.beta.messages.create(params) : await client.messages.create(params);
    if (res.stop_reason === "refusal") return json({ error: "refused" }, 422);
    if (res.stop_reason === "max_tokens") return json({ error: "too-long" }, 502);
    const block = res.content.find(b => b.type === "text");
    if (!block) return json({ error: "no-output" }, 502);
    // deno-lint-ignore no-explicit-any
    const o = JSON.parse((block as any).text);
    return json({
      kind: o.kind,
      summary: clip(o.summary, 240),
      vendor: clip(o.vendor, 80),
      order_ref: clip(o.order_ref, 60),
      order_date: /^\d{4}-\d{2}-\d{2}$/.test(o.order_date) ? o.order_date : "",
      // deno-lint-ignore no-explicit-any
      items: (o.items || []).slice(0, 200).map((i: any) => ({
        code: clip(i.code, 80),
        title: clip(i.title, 300),
        by: clip(i.by, 200),
        qty: Number.isInteger(i.qty) && i.qty > 0 && i.qty < 10000 ? i.qty : null,
        cost: money(i.cost),
        list_price: money(i.list_price),
      })),
      totals: {
        subtotal: money(o.totals?.subtotal),
        shipping: money(o.totals?.shipping),
        tax: money(o.totals?.tax),
        total: money(o.totals?.total),
      },
      terms: {
        payment: clip(o.terms?.payment, 200),
        minimum: clip(o.terms?.minimum, 120),
        free_freight: clip(o.terms?.free_freight, 120),
        returns: clip(o.terms?.returns, 200),
      },
      tips: (o.tips || []).slice(0, 3).map((t: string) => clip(t, 160)),
      cut: String(body.text ?? "").length > 30000,
      left,
    });
  } catch (e) {
    if (e instanceof SyntaxError) return json({ error: "bad-output" }, 502);
    if (e instanceof AiCapError) return json({ error: e.code }, e.status);
    if (e instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "bad-key" }, 503);
    if (e instanceof Anthropic.APIError) return json({ error: "api", status: e.status }, 502);
    return json({ error: "server" }, 500);
  }
});
