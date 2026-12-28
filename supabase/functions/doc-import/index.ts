// Supabase Edge Function "doc-import": (mode "vendors": supplier notes or applications -> vendor records, managers only;
// mode "shelf": a photo of one store shelf -> the spines on it, left to right, for app/shelf.js;
// mode "stack": a photo of a stack of used books a customer brings to the counter -> each book in it, for app/stack.js;
// mode "searchshot": a screenshot of a web or AI search a customer shows at the counter -> the books named in it, for app/wantbook.js;
// mode "receipt": a photo of one store receipt -> the fields of the expense form, for app/receiptread.js;
// mode "newitem": a photo of one thing for sale (antique, gift, used goods) -> a name, kind, details and a weight guess
//   for "Add a one-off item", app/oneoff.js. A person checks every field and types the price.)
// turn a document's text (distributor invoice, packing slip,
// publisher catalog, consignment agreement list, vendor price sheet) into structured inventory rows.
// Pattern reused from Steady Shift's procedure import:
//   - The page extracts text in the browser (pdf.js for PDF, mammoth for Word) and strips phone numbers,
//     emails and card-like numbers before sending.
//   - The AI only extracts. The app checks every row (ISBN checksum, quantities, prices) in code and a
//     person approves before anything is saved, so a model mistake never changes stock by itself.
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

const MODEL = Deno.env.get("IMPORT_MODEL") ?? "claude-opus-5-5";
const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SYSTEM = `You read one document from a bookstore's suppliers and list its line items.
For each line item give: isbn (13 or 10 digits, no dashes, "" if none is printed), title, author ("" if not printed),
quantity (number shipped or offered; null if not printed), unit_cost (what the store pays, null if not printed),
list_price (retail or cover price, null if not printed), condition ("new", "used", or "" if unclear),
and a short quote (under 150 characters) copied from the line so a person can check it.
Never invent numbers or ISBNs. Put anything that is not a product line (shipping, fees, discounts, totals) in "other_charges".`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["supplier", "document_date", "items", "other_charges"],
  properties: {
    supplier: { type: "string" },
    document_date: { type: "string" },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["isbn", "title", "author", "quantity", "unit_cost", "list_price", "condition", "quote"],
        properties: {
          isbn: { type: "string" },
          title: { type: "string" },
          author: { type: "string" },
          quantity: { type: ["number", "null"] },
          unit_cost: { type: ["number", "null"] },
          list_price: { type: ["number", "null"] },
          condition: { type: "string", enum: ["new", "used", ""] },
          quote: { type: "string" },
        },
      },
    },
    other_charges: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "amount"],
        properties: { label: { type: "string" }, amount: { type: ["number", "null"] } },
      },
    },
  },
};

// mode "vendors": notes, research, terms or an application about suppliers -> vendor records and a setup checklist.
const VENDOR_SYSTEM = `You read a retail or service business owner's notes, research, terms sheets or account applications about
suppliers (manufacturers, brands, publishers, distributors, wholesalers, marketplaces) and turn them into vendor records the store can act on.
For each supplier named: its name; kind; which publishers, imprints or lines it covers; website; how the store orders
from it and the ordering link or order email; a stock check link if one is given; its usual discount off list (as a
fraction, 0.46 for 46%), terms, minimum order and returnability if stated; where the store is in opening an account
(status); the application link or email; what the application asks for (needs); and a short checklist of the next steps,
each marked by who does it: "owner" (only the owner can: signatures, resale certificate, tax id, references, payment
choice, captchas), "app" (filling and sending forms or emails that need no private data) or "vendor" (waiting on them).
Opening an account: the supplier's own online application or sign-up form always comes first. Put its link in apply_url
and make the first step "Fill in the online application"; give apply_email and an email step only when no online form
is known, and then add a step to check the supplier's website for one.
Use status "Active" only for suppliers the store already orders from. If the document says the store will not use a
supplier, give status "Not using" and the reason in notes.
Never output passwords, account numbers, tax ids, social security numbers, bank or card numbers, or signatures, even if
the document contains them. Never invent links, emails or discounts: leave a field empty when the document does not give it.
Give a short quote (under 150 characters) from the document for each supplier so a person can check it.`;
const VENDOR_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["vendors"],
  properties: {
    vendors: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "name",
          "kind",
          "covers",
          "website",
          "how_to_order",
          "order_method",
          "order_url",
          "order_email",
          "stock_check_url",
          "default_discount",
          "returnable",
          "terms",
          "min_order",
          "status",
          "apply_url",
          "apply_email",
          "needs",
          "steps",
          "notes",
          "quote",
        ],
        properties: {
          name: { type: "string" },
          kind: {
            type: "string",
            enum: [
              "publisher",
              "distributor",
              "wholesaler",
              "marketplace",
              "audiobook",
              "general",
              "consignor",
              "other",
            ],
          },
          covers: { type: "string" },
          website: { type: "string" },
          how_to_order: { type: "string" },
          order_method: { type: "string", enum: ["file", "email", "site", "phone", "edi", "marketplace", ""] },
          order_url: { type: "string" },
          order_email: { type: "string" },
          stock_check_url: { type: "string" },
          default_discount: { type: ["number", "null"] },
          returnable: { type: ["boolean", "null"] },
          terms: { type: "string" },
          min_order: { type: "string" },
          status: {
            type: "string",
            enum: ["To apply", "Applying", "Approved, not ordering yet", "Active", "Paused", "Not using"],
          },
          apply_url: { type: "string" },
          apply_email: { type: "string" },
          needs: { type: "string" },
          steps: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["step", "who", "done"],
              properties: {
                step: { type: "string" },
                who: { type: "string", enum: ["owner", "app", "vendor"] },
                done: { type: "boolean" },
              },
            },
          },
          notes: { type: "string" },
          quote: { type: "string" },
        },
      },
    },
  },
};
// mode "shelf": one photo of one shelf -> every spine on it, left to right. The app does the matching and counting.
const SHELF_SYSTEM = `You read a photo of one bookstore shelf and list every book on it, in order from left to right
(top shelf first if more than one shelf shows). For each spine you can read give: pos (1, 2, 3... in shelf order),
title (the series or book title as printed, without the volume number), vol (the volume number printed on the spine as
a whole number, or null), author ("" if not readable), publisher ("" if not readable; a logo counts), isbn (only if an
ISBN is printed and fully readable, else ""), copies (how many copies of exactly this book stand side by side; count each
physical book: two identical spines next to each other are copies 2), sure ("high" when the title and volume are clearly
readable, "medium" when you read it from partial text or a known spine design, "low" when it is mostly a guess), and seen
(the exact words you can read on the spine, under 80 characters, so a person can check you).
Books you cannot read at all (glare, too thin, turned away, blurry, cut off at the edge of the photo) go in "unread":
pos, where (e.g. "between Vol. 3 and Vol. 5 of Blue Lock", "far right, cut off"), and why.
Books lying flat on top of others or face out also count; say so in seen. Never invent a title or volume number: a wrong
guess makes the store's counts wrong. Spine text often runs top to bottom; manga volume numbers are often at the top or
bottom of the spine.`;
const SHELF_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["spines", "unread", "note"],
  properties: {
    spines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["pos", "title", "vol", "author", "publisher", "isbn", "copies", "sure", "seen"],
        properties: {
          pos: { type: "integer" },
          title: { type: "string" },
          vol: { type: ["integer", "null"] },
          author: { type: "string" },
          publisher: { type: "string" },
          isbn: { type: "string" },
          copies: { type: "integer" },
          sure: { type: "string", enum: ["high", "medium", "low"] },
          seen: { type: "string" },
        },
      },
    },
    unread: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["pos", "where", "why"],
        properties: { pos: { type: "integer" }, where: { type: "string" }, why: { type: "string" } },
      },
    },
    note: { type: "string" }, // photo quality advice, e.g. "glare on the right third; retake from a little to the left"
  },
};
// mode "stack": a photo of a pile of used books at the counter (spines toward the camera, usually stacked flat).
// Same answer shape as "shelf", so the app reads both the same way. Any team member may use it: it only reads the photo.
const STACK_SYSTEM = `You read a photo of a stack of used books that a customer brought to a bookstore counter. List every book
in it from the top of the stack down (or left to right if they stand up). For each book give: pos (1, 2, 3... top first),
title (the book's own title as printed, e.g. "Holocaust for Hire"; put the character or series line, e.g. "Captain America",
in front with a colon when the spine shows one), vol (a series number printed on the spine or cover, e.g. "#4" -> 4, or
null), author ("" if not readable), publisher ("" if not readable; an imprint logo counts), isbn (the ISBN only if every
digit is printed and readable, no dashes; older paperbacks print a 10-digit ISBN on the spine, often followed by the cover
price, e.g. "0-671-82086-9 195" -> isbn "0671820869"; else ""), copies (how many copies of exactly this book are in the
stack: count each physical book, they may be far apart in the pile), sure ("high" when title is clearly readable, "medium"
from partial text or a known cover, "low" when mostly a guess), and seen (the exact words you can read on that book, under
80 characters, so a person can check you). When copies > 1, list the book once, at the first place it shows.
Books you cannot read at all go in "unread": pos, where (e.g. "third from the bottom"), and why.
Never invent a title, number or ISBN: the store prices from what you say.`;
// mode "searchshot": a phone screenshot of a search (Google, an AI answer, Amazon, Goodreads) that a customer shows at the
// counter -> every distinct book it names. A person picks the edition afterwards; the app looks up ISBNs itself.
const SHOT_SYSTEM = `You read a screenshot of a search result that a bookstore customer is showing to staff. List every distinct
book the screenshot names, most prominent first. For each: title (as printed), author ("" if not shown), year (a 4-digit
year if shown, else ""), publisher ("" if not shown), isbn (only if an ISBN is printed and fully readable, else ""), and
about (under 100 characters: what the screenshot says the book is about, so staff can ask the customer "this one?").
Skip things that are not books (articles, web features, films) unless the screenshot calls them a book. Never invent an
author, year or ISBN.`;
const SHOT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["books", "note"],
  properties: {
    books: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "author", "year", "publisher", "isbn", "about"],
        properties: {
          title: { type: "string" },
          author: { type: "string" },
          year: { type: "string" },
          publisher: { type: "string" },
          isbn: { type: "string" },
          about: { type: "string" },
        },
      },
    },
    note: { type: "string" },
  },
};
// mode "receipt": one photo of one purchase receipt -> the fixed fields of an expense. The app checks the math, the date
// and the category in code, fills the form, and a person saves it. Nothing is saved from here.
const RECEIPT_SYSTEM = `You read a photo of one purchase receipt (or an invoice) for a small store's expense log.
Copy what is printed; never guess. Give: payee (the business that was paid, as printed at the top), date (YYYY-MM-DD,
the purchase date; "" if not printed or unreadable), subtotal, tax (sales tax; add up several tax lines), tip, total
(the amount actually paid, after discounts; for a card slip with a tip line, the final amount), each a number or null if
not printed, paid_with ("card", "cash", "check", "gift_card", "other" or "" if not shown), items (each product or service
line: desc as printed, shortened to under 80 characters, and amount, the line's price or null; leave out tax, totals,
change and payment lines; at most 40 lines, the biggest ones if there are more), category (the ONE best fit from the list
you are given for what was bought, or "" if you cannot tell), category_why (one short sentence: which items point there),
meal ("yes" if this is restaurant food or drink), sure ("high" when the total, date and payee are all clearly printed,
"medium" when one of them is hard to read, "low" when the photo is mostly unreadable), quotes (the exact printed words you
read the payee, date and total from, each under 60 characters), and note (photo advice if anything was hard to read).
NEVER copy card numbers, account numbers, approval codes or a person's name from the receipt: write "" instead.`;
const receiptSchema = (cats: string[]) => ({
  type: "object",
  additionalProperties: false,
  required: [
    "payee",
    "date",
    "subtotal",
    "tax",
    "tip",
    "total",
    "paid_with",
    "items",
    "category",
    "category_why",
    "meal",
    "sure",
    "quotes",
    "note",
  ],
  properties: {
    payee: { type: "string" },
    date: { type: "string" },
    subtotal: { type: ["number", "null"] },
    tax: { type: ["number", "null"] },
    tip: { type: ["number", "null"] },
    total: { type: ["number", "null"] },
    paid_with: { type: "string", enum: ["card", "cash", "check", "gift_card", "other", ""] },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["desc", "amount"],
        properties: { desc: { type: "string" }, amount: { type: ["number", "null"] } },
      },
    },
    category: { type: "string", enum: [...cats, ""] },
    category_why: { type: "string" },
    meal: { type: "string", enum: ["yes", "no"] },
    sure: { type: "string", enum: ["high", "medium", "low"] },
    quotes: {
      type: "object",
      additionalProperties: false,
      required: ["payee", "date", "total"],
      properties: { payee: { type: "string" }, date: { type: "string" }, total: { type: "string" } },
    },
    note: { type: "string" },
  },
});
// mode "newitem": one photo of one thing a store is about to sell -> the fields Shopify's Add product page asks for, so a
// person checks instead of types. Christian, Dec 19 2026: "Most of the time, that can be inferred from a picture and
// populated." No price: the person sets it (the app links to sold listings to compare). The weight is a guess, labelled so.
const ITEM_SYSTEM = `You look at a photo of ONE item a small Midwest shop (books, antiques, gifts, used goods) is about to put
on the shelf, and fill in its product listing for a clerk to check. Give:
title: what a shopper would call it, under 60 characters, most telling words first (e.g. "Brass oil lamp, 1920s style",
  "Pyrex Butterprint mixing bowl, 2.5 qt"). Say "style" or "about" unless a mark or label proves the age or maker.
kind: the ONE best fit from the store's list you are given, or "" if none fits.
details: 1 to 3 short plain sentences for the listing: what it is, material and color, any maker's mark or label you can
  read, rough size, and visible condition (chips, wear, missing parts). Never claim value, rarity or authenticity.
marks: printed, stamped or written words you can actually read on it, copied exactly ("" if none).
barcode: the digits of a barcode or ISBN printed on it, only if every digit is readable ("" otherwise).
condition: "new" (sealed or tagged), "like new", "good", "fair" or "worn".
size_in: rough longest side in inches, a number (null if the photo gives no sense of scale).
weight_lb: your best guess of the item's own weight in pounds without packaging, to 0.1 lb (null if you cannot judge).
weight_why: a few words on what the guess is based on (e.g. "small glass bowl, about 1.5 lb").
check: up to 3 things the clerk should check by hand before pricing (e.g. "look for chips under the rim",
  "see if the lamp wiring works"). sure: "high" when the item is plain to see, "medium", or "low" when the photo is blurry,
  dark or shows several things. note: photo advice if it would help ("" otherwise).
Never copy a person's name, address, phone or any account number written on the item.`;
const itemSchema = (cats: string[]) => ({
  type: "object",
  additionalProperties: false,
  required: [
    "title",
    "kind",
    "details",
    "marks",
    "barcode",
    "condition",
    "size_in",
    "weight_lb",
    "weight_why",
    "check",
    "sure",
    "note",
  ],
  properties: {
    title: { type: "string" },
    kind: { type: "string", enum: [...cats, ""] },
    details: { type: "string" },
    marks: { type: "string" },
    barcode: { type: "string" },
    condition: { type: "string", enum: ["new", "like new", "good", "fair", "worn"] },
    size_in: { type: ["number", "null"] },
    weight_lb: { type: ["number", "null"] },
    weight_why: { type: "string" },
    check: { type: "array", items: { type: "string" } },
    sure: { type: "string", enum: ["high", "medium", "low"] },
    note: { type: "string" },
  },
});

// Anything shaped like a tax id, SSN or card/bank number is removed before and after the model sees the text.
const PRIVATE = /\b\d{3}-\d{2}-\d{4}\b|\b\d{2}-\d{7}\b|\b(?:\d[ -]?){12,19}\b/g;
const unprivate = (t: string) =>
  t.replace(PRIVATE, m => (/^97[89]\d{10}$/.test(m.replace(/\D/g, "")) ? m : "[removed]"));

// ISBN checks run in code, never trusted from the model.
function isbnOk(s: string): boolean {
  if (/^\d{13}$/.test(s)) {
    let t = 0;
    for (let i = 0; i < 13; i++) t += +s[i] * (i % 2 ? 3 : 1);
    return t % 10 === 0;
  }
  if (/^\d{9}[\dX]$/.test(s)) {
    let t = 0;
    for (let i = 0; i < 10; i++) t += (s[i] === "X" ? 10 : +s[i]) * (10 - i);
    return t % 11 === 0;
  }
  return false;
}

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
  const text = String(body.text ?? "");
  // A photo of a packing slip or invoice also works: a JPEG data URL from the phone camera, shrunk in the browser.
  const img = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.image ?? ""));
  if (!text.trim() && !img) return json({ error: "no-input" }, 400);
  if (text.length > 200000) return json({ error: "too-long", hint: "Split the document and send it in parts." }, 413);
  // daily limit per person (supabase/secure.sql): a stolen or runaway login can't run up the AI bill
  // Front desk may photograph a customer's stack or a new item, but on its own small allowance ("counter-photo", 20 a
  // day in ai_take); the shelf count's big one is for shift leads and up.
  const counterPhoto = body.mode === "stack" || body.mode === "newitem";
  const { data: level } = counterPhoto ? await db.rpc("my_role") : { data: null };
  const { data: take, error: takeErr } = await db.rpc("ai_take", {
    p_kind:
      counterPhoto && !["owner", "manager", "lead"].includes(String(level))
        ? "counter-photo"
        : body.mode === "shelf" || counterPhoto
          ? "shelf"
          : body.mode === "receipt"
            ? "receipt"
            : "doc-import",
  });
  if (takeErr) return json({ error: "not-set-up", hint: "Run supabase/secure.sql in Supabase once." }, 503);
  if (!take?.ok)
    return json(
      { error: "limit", limit: take?.limit ?? 0, hint: "That's today's limit for this login. It resets tomorrow." },
      429,
    );
  if (img && img[2].length > 6_000_000)
    return json({ error: "too-long", hint: "Take the photo again a little farther away." }, 413);

  const client = metered(
    new Anthropic({ apiKey }),
    createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    }),
    "doc-import",
    u.user.email,
  );
  if (body.mode === "searchshot") {
    if (!img) return json({ error: "no-input" }, 400);
    try {
      // deno-lint-ignore no-explicit-any
      const params: any = {
        model: MODEL,
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: { type: "json_schema", schema: SHOT_SCHEMA } },
        system: [{ type: "text", text: SHOT_SYSTEM, cache_control: { type: "ephemeral" } }],
        messages: [
          {
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: `image/${img[1]}`, data: img[2] } },
              { type: "text", text: "Which books does this screenshot name?" },
            ],
          },
        ],
      };
      const res = await client.beta.messages.create(params);
      if (res.stop_reason === "refusal") return json({ error: "refused" }, 422);
      const block = res.content.find(b => b.type === "text");
      if (!block) return json({ error: "no-output" }, 502);
      // deno-lint-ignore no-explicit-any
      const out = JSON.parse((block as any).text);
      const clip = (x: unknown, n: number) =>
        unprivate(
          String(x ?? "")
            .replace(/[\u0000-\u001f]/g, " ")
            .trim()
            .slice(0, n),
        );
      // deno-lint-ignore no-explicit-any
      const books = (out.books ?? [])
        .slice(0, 12)
        .map((x: any) => {
          const isbn = clip(x.isbn, 20).replace(/[\s-]/g, "");
          return {
            title: clip(x.title, 160),
            author: clip(x.author, 80),
            year: /^\d{4}$/.test(String(x.year)) ? String(x.year) : "",
            publisher: clip(x.publisher, 60),
            isbn: isbn && isbnOk(isbn) ? isbn : "",
            about: clip(x.about, 120),
          };
        })
        .filter((x: { title: string }) => x.title);
      return json({ books, note: clip(out.note, 300) });
    } catch (e) {
      if (e instanceof SyntaxError) return json({ error: "bad-output" }, 502);
      if (e instanceof AiCapError) return json({ error: e.code }, e.status);
      if (e instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 429);
      if (e instanceof Anthropic.AuthenticationError) return json({ error: "bad-key" }, 503);
      if (e instanceof Anthropic.APIError) return json({ error: "api", status: e.status }, 502);
      return json({ error: "server" }, 500);
    }
  }
  if (body.mode === "shelf" || body.mode === "stack") {
    const stack = body.mode === "stack";
    const { data: role } = await db.rpc("my_role");
    if (!stack && !["owner", "manager", "lead"].includes(String(role))) return json({ error: "lead-only" }, 403);
    if (!img) return json({ error: "no-input" }, 400);
    try {
      // deno-lint-ignore no-explicit-any
      const params: any = {
        model: MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium", format: { type: "json_schema", schema: SHELF_SCHEMA } },
        system: [{ type: "text", text: stack ? STACK_SYSTEM : SHELF_SYSTEM, cache_control: { type: "ephemeral" } }],
        messages: [
          {
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: `image/${img[1]}`, data: img[2] } },
              {
                type: "text",
                text: stack
                  ? "A customer's stack of used books at the counter. List every book, top first, with copies."
                  : `Shelf in the "${String(body.section ?? "")
                      .replace(/[^\w &',.-]/g, "")
                      .slice(0, 60)}" section. List every book, left to right.`,
              },
            ],
          },
        ],
      };
      const res = await client.beta.messages.create(params);
      if (res.stop_reason === "refusal") return json({ error: "refused" }, 422);
      if (res.stop_reason === "max_tokens")
        return json({ error: "too-long", hint: "Photograph half the shelf at a time." }, 413);
      const block = res.content.find(b => b.type === "text");
      if (!block) return json({ error: "no-output" }, 502);
      // deno-lint-ignore no-explicit-any
      const out = JSON.parse((block as any).text);
      const clip = (x: unknown, n: number) =>
        String(x ?? "")
          .replace(/[\u0000-\u001f]/g, " ")
          .trim()
          .slice(0, n);
      // deno-lint-ignore no-explicit-any
      const spines = (out.spines ?? [])
        .slice(0, 400)
        .map((x: any, i: number) => {
          const isbn = clip(x.isbn, 20).replace(/[\s-]/g, "");
          return {
            pos: Number.isInteger(x.pos) ? x.pos : i + 1,
            title: clip(x.title, 160),
            vol: Number.isInteger(x.vol) && x.vol >= 0 && x.vol < 1000 ? x.vol : null,
            author: clip(x.author, 80),
            publisher: clip(x.publisher, 60),
            isbn: isbn && isbnOk(isbn) ? isbn : "",
            copies: Math.min(Math.max(Number.isInteger(x.copies) ? x.copies : 1, 1), 50),
            sure: ["high", "medium", "low"].includes(x.sure) ? x.sure : "low",
            seen: clip(x.seen, 100),
          };
        })
        .filter((x: { title: string }) => x.title);
      // deno-lint-ignore no-explicit-any
      const unread = (out.unread ?? []).slice(0, 200).map((x: any, i: number) => ({
        pos: Number.isInteger(x.pos) ? x.pos : 900 + i,
        where: clip(x.where, 120),
        why: clip(x.why, 120),
      }));
      return json({ spines, unread, note: clip(out.note, 300) });
    } catch (e) {
      if (e instanceof SyntaxError) return json({ error: "bad-output" }, 502);
      if (e instanceof AiCapError) return json({ error: e.code }, e.status);
      if (e instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 429);
      if (e instanceof Anthropic.AuthenticationError) return json({ error: "bad-key" }, 503);
      if (e instanceof Anthropic.APIError) return json({ error: "api", status: e.status }, 502);
      return json({ error: "server" }, 500);
    }
  }
  if (body.mode === "receipt") {
    if (!img) return json({ error: "no-input" }, 400);
    // the store's own category list (app/data.js EXP_CATS + books.js), cleaned; the model may only pick one of these
    const cats = [
      ...new Set(
        (Array.isArray(body.cats) ? body.cats : [])
          .map((c: unknown) =>
            String(c ?? "")
              .replace(/[^\w &'(),./-]/g, "")
              .trim()
              .slice(0, 60),
          )
          .filter(Boolean),
      ),
    ].slice(0, 80) as string[];
    try {
      // deno-lint-ignore no-explicit-any
      const params: any = {
        model: MODEL,
        max_tokens: 8000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: { type: "json_schema", schema: receiptSchema(cats) } },
        system: [{ type: "text", text: RECEIPT_SYSTEM, cache_control: { type: "ephemeral" } }],
        messages: [
          {
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: `image/${img[1]}`, data: img[2] } },
              { type: "text", text: `Categories to pick from: ${cats.join(" | ") || "(none)"}. Read this receipt.` },
            ],
          },
        ],
      };
      const res = await client.beta.messages.create(params);
      if (res.stop_reason === "refusal") return json({ error: "refused" }, 422);
      const block = res.content.find(b => b.type === "text");
      if (!block) return json({ error: "no-output" }, 502);
      // deno-lint-ignore no-explicit-any
      const out = JSON.parse((block as any).text);
      const clip = (x: unknown, n: number) =>
        unprivate(
          String(x ?? "")
            .replace(/[\u0000-\u001f]/g, " ")
            .trim(),
        ).slice(0, n);
      const num = (x: unknown) =>
        typeof x === "number" && isFinite(x) && Math.abs(x) < 1e6 ? Math.round(x * 100) / 100 : null;
      // deno-lint-ignore no-explicit-any
      const q = out.quotes ?? {};
      return json({
        payee: clip(out.payee, 80),
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(out.date)) ? out.date : "",
        subtotal: num(out.subtotal),
        tax: num(out.tax),
        tip: num(out.tip),
        total: num(out.total),
        paid_with: ["card", "cash", "check", "gift_card", "other"].includes(out.paid_with) ? out.paid_with : "",
        // deno-lint-ignore no-explicit-any
        items: (out.items ?? [])
          .slice(0, 40)
          .map((x: any) => ({ desc: clip(x.desc, 80), amount: num(x.amount) }))
          .filter((x: { desc: string }) => x.desc),
        category: cats.includes(out.category) ? out.category : "",
        category_why: clip(out.category_why, 160),
        meal: out.meal === "yes",
        sure: ["high", "medium", "low"].includes(out.sure) ? out.sure : "low",
        quotes: { payee: clip(q.payee, 60), date: clip(q.date, 60), total: clip(q.total, 60) },
        note: clip(out.note, 200),
      });
    } catch (e) {
      if (e instanceof SyntaxError) return json({ error: "bad-output" }, 502);
      if (e instanceof AiCapError) return json({ error: e.code }, e.status);
      if (e instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 429);
      if (e instanceof Anthropic.AuthenticationError) return json({ error: "bad-key" }, 503);
      if (e instanceof Anthropic.APIError) return json({ error: "api", status: e.status }, 502);
      return json({ error: "server" }, 500);
    }
  }
  if (body.mode === "newitem") {
    if (!img) return json({ error: "no-input" }, 400);
    // the store's own kinds (Add a one-off item settings), cleaned; the model may only pick one of these
    const cats = [
      ...new Set(
        (Array.isArray(body.cats) ? body.cats : [])
          .map((c: unknown) =>
            String(c ?? "")
              .replace(/[^\w &'(),./-]/g, "")
              .trim()
              .slice(0, 40),
          )
          .filter(Boolean),
      ),
    ].slice(0, 20) as string[];
    try {
      // deno-lint-ignore no-explicit-any
      const params: any = {
        model: MODEL,
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: { type: "json_schema", schema: itemSchema(cats) } },
        system: [{ type: "text", text: ITEM_SYSTEM, cache_control: { type: "ephemeral" } }],
        messages: [
          {
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: `image/${img[1]}`, data: img[2] } },
              {
                type: "text",
                text: `The store's kinds: ${cats.join(" | ") || "(none)"}. Fill in this item's listing.`,
              },
            ],
          },
        ],
      };
      const res = await client.beta.messages.create(params);
      if (res.stop_reason === "refusal") return json({ error: "refused" }, 422);
      const block = res.content.find(b => b.type === "text");
      if (!block) return json({ error: "no-output" }, 502);
      // deno-lint-ignore no-explicit-any
      const out = JSON.parse((block as any).text);
      const clip = (x: unknown, n: number) =>
        unprivate(
          String(x ?? "")
            .replace(/[\u0000-\u001f]/g, " ")
            .trim(),
        ).slice(0, n);
      const pos = (x: unknown, max: number) =>
        typeof x === "number" && isFinite(x) && x > 0 && x < max ? Math.round(x * 10) / 10 : null;
      // barcodes: digits only; an ISBN must pass its check digit, other codes 8 to 14 digits
      const bc = clip(out.barcode, 20).replace(/[\s-]/g, "");
      const barcode = /^97[89]\d{10}$|^\d{9}[\dX]$/.test(bc) ? (isbnOk(bc) ? bc : "") : /^\d{8,14}$/.test(bc) ? bc : "";
      return json({
        title: clip(out.title, 120),
        kind: cats.includes(out.kind) ? out.kind : "",
        details: clip(out.details, 600),
        marks: clip(out.marks, 160),
        barcode,
        condition: ["new", "like new", "good", "fair", "worn"].includes(out.condition) ? out.condition : "",
        size_in: pos(out.size_in, 200),
        weight_lb: pos(out.weight_lb, 500),
        weight_why: clip(out.weight_why, 120),
        check: (Array.isArray(out.check) ? out.check : [])
          .slice(0, 3)
          .map((x: unknown) => clip(x, 120))
          .filter(Boolean),
        sure: ["high", "medium", "low"].includes(out.sure) ? out.sure : "low",
        note: clip(out.note, 200),
      });
    } catch (e) {
      if (e instanceof SyntaxError) return json({ error: "bad-output" }, 502);
      if (e instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 429);
      if (e instanceof Anthropic.AuthenticationError) return json({ error: "bad-key" }, 503);
      if (e instanceof Anthropic.APIError) return json({ error: "api", status: e.status }, 502);
      return json({ error: "server" }, 500);
    }
  }
  if (body.mode === "vendors") {
    const { data: role } = await db.rpc("my_role");
    if (role !== "owner" && role !== "manager") return json({ error: "manager-only" }, 403);
    if (!text.trim()) return json({ error: "no-input" }, 400);
    try {
      // deno-lint-ignore no-explicit-any
      const params: any = {
        model: MODEL,
        max_tokens: 32000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium", format: { type: "json_schema", schema: VENDOR_SCHEMA } },
        system: [{ type: "text", text: VENDOR_SYSTEM, cache_control: { type: "ephemeral" } }],
        messages: [
          { role: "user", content: `Document "${String(body.source ?? "").slice(0, 120)}":\n\n${unprivate(text)}` },
        ],
      };
      const res = await client.beta.messages.create(params);
      if (res.stop_reason === "refusal") return json({ error: "refused" }, 422);
      if (res.stop_reason === "max_tokens")
        return json({ error: "too-long", hint: "Split the document and send it in parts." }, 413);
      const block = res.content.find(b => b.type === "text");
      if (!block) return json({ error: "no-output" }, 502);
      // deno-lint-ignore no-explicit-any
      const out = JSON.parse((block as any).text);
      const okUrl = (u: string) => (/^https:\/\/[^\s]+$/.test(u) ? u.slice(0, 300) : "");
      const okMail = (m: string) => (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(m) ? m.slice(0, 120) : "");
      // deno-lint-ignore no-explicit-any
      const vendors = (out.vendors ?? [])
        .slice(0, 60)
        .map((v: any) => ({
          ...v,
          name: String(v.name).trim().slice(0, 80),
          website: okUrl(v.website),
          order_url: okUrl(v.order_url),
          stock_check_url: okUrl(v.stock_check_url),
          apply_url: okUrl(v.apply_url),
          order_email: okMail(v.order_email),
          apply_email: okMail(v.apply_email),
          notes: unprivate(String(v.notes ?? "")),
          needs: unprivate(String(v.needs ?? "")),
          terms: unprivate(String(v.terms ?? "")),
          default_discount:
            typeof v.default_discount === "number" && v.default_discount > 0 && v.default_discount < 0.95
              ? v.default_discount
              : null,
        }))
        .filter((v: { name: string }) => v.name);
      return json({ vendors });
    } catch (e) {
      if (e instanceof SyntaxError) return json({ error: "bad-output" }, 502);
      if (e instanceof AiCapError) return json({ error: e.code }, e.status);
      if (e instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 429);
      if (e instanceof Anthropic.AuthenticationError) return json({ error: "bad-key" }, 503);
      if (e instanceof Anthropic.APIError) return json({ error: "api", status: e.status }, 502);
      return json({ error: "server" }, 500);
    }
  }
  try {
    // deno-lint-ignore no-explicit-any
    const params: any = {
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: img
            ? [
                { type: "image", source: { type: "base64", media_type: `image/${img[1]}`, data: img[2] } },
                {
                  type: "text",
                  text: `Photo of a document from "${String(body.source ?? "").slice(0, 120)}". Read every line item.`,
                },
              ]
            : `Document "${String(body.source ?? "").slice(0, 120)}":\n\n${text}`,
        },
      ],
    };
    const res = await client.beta.messages.create(params);
    if (res.stop_reason === "refusal") return json({ error: "refused" }, 422);
    if (res.stop_reason === "max_tokens")
      return json({ error: "too-long", hint: "Split the document and send it in parts." }, 413);
    const block = res.content.find(b => b.type === "text");
    if (!block) return json({ error: "no-output" }, 502);
    // deno-lint-ignore no-explicit-any
    const out = JSON.parse((block as any).text);
    // deno-lint-ignore no-explicit-any
    const items = (out.items ?? []).map((it: any) => ({ ...it, isbn_valid: it.isbn ? isbnOk(it.isbn) : false }));
    return json({
      supplier: out.supplier,
      document_date: out.document_date,
      items,
      other_charges: out.other_charges ?? [],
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
