// The tools the store-mcp server offers to a connected Claude or ChatGPT (see index.ts for the protocol and sign-in).
// Every read goes through the person's own sign-in (`db` carries their token), so the database rules decide what
// comes back, exactly as in the app. On top of that, `lvl` is the person's level after the owner's AI cap
// (ai_check() in supabase/ai-connect.sql): tools above that level refuse, and when the cap is below manager,
// costs, margins and discounts are scrubbed from anything returned.
// Changes: an AI can only SUGGEST three kinds (customer note, order line, expense). They wait in ai_drafts until a
// person taps Accept in the app (Settings > Connect your AI), Christian's data rule.
// No imports, so tests/store-mcp-test.mjs can run it in Node with a fake database.

// deno-lint-ignore no-explicit-any
type Db = any;
export type Ctx = { db: Db; lvl: number; listed: number; name: string; today: string };
type Out = { data: unknown; error?: string };
const RANKS = ["", "Front desk", "Shift lead", "Store manager", "Owner"];

const str = (v: unknown, n = 200) => String(v ?? "").replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, n);
const site = (v: unknown) => (/^[a-z0-9_-]{1,30}$/.test(String(v ?? "")) ? String(v) : "main");
const norm = (s: unknown) => String(s ?? "").toLowerCase().replace(/[^a-z0-9@.]+/g, " ").trim();
const digits = (s: unknown) => String(s ?? "").replace(/\D/g, "");
const addDays = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);

// strip costs, margins and discounts when the AI acts below manager (the database already does this for Front desk
// logins; this covers a manager or owner whose AI the owner capped lower)
export function scrub(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(scrub);
  if (x && typeof x === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(x)) if (!/cost|margin|discount|profit|terms|wholesale/i.test(k)) o[k] = scrub(v);
    return o;
  }
  return x;
}

async function docs(db: Db, keys: string[]): Promise<Record<string, unknown>> {
  const { data, error } = await db.rpc("read_docs", { p_keys: keys });
  if (error) throw new Error("read");
  const out: Record<string, unknown> = {};
  for (const r of data ?? []) out[r.key] = r.data;
  return out;
}
// deno-lint-ignore no-explicit-any
const here = (x: any, s: string) => (x && typeof x === "object" && !Array.isArray(x) ? x[s] : undefined);

const need = (c: Ctx, r: number, what: string): Out | null =>
  c.lvl >= r ? null : { data: null, error: `${what} needs the ${RANKS[r]} level or higher. ` +
    (c.listed >= r ? "The owner has limited what AI connections can see (Settings > Connect your AI)." : "Ask a manager or the owner.") };

type Tool = {
  name: string; title: string; description: string; min: number; write?: boolean;
  // deno-lint-ignore no-explicit-any
  inputSchema: any; run: (c: Ctx, a: Record<string, unknown>) => Promise<Out>;
};
const LOC = { type: "string", description: "Location id, for stores with more than one (default \"main\").", pattern: "^[a-z0-9_-]{1,30}$" };

export const TOOLS: Tool[] = [
  {
    name: "get_today", title: "What's on today", min: 1,
    description: "Today at the store: who is working, the opening and closing checklists, customer requests waiting to be sorted, special orders that arrived and wait for pickup or are not in yet, and changes your AI suggested that wait for a person. Managers and the owner also get yesterday's and this week's sales.",
    inputSchema: { type: "object", properties: { location: LOC }, additionalProperties: false },
    async run(c, a) {
      const s = site(a.location), t = c.today;
      const d = await docs(c.db, ["setup", "shifts", "wants", "people"]);
      // deno-lint-ignore no-explicit-any
      const setup: any = d.setup ?? {}, shifts: any = d.shifts ?? {}, wants: any = d.wants ?? {}, people: any = d.people ?? {};
      const sched = (here(shifts.sched, s) ?? []) as Array<Record<string, string>>;
      const lists = here(shifts.lists, s);
      const newWants = ((wants.list ?? []) as Array<Record<string, string>>).filter((w) => (w.site ?? "main") === s && w.status === "new");
      const custs = (here(people.customers, s) ?? []) as Array<{ n: string; orders?: Array<Record<string, unknown>> }>;
      const so = custs.flatMap((cu) => (cu.orders ?? []).map((o) => ({ customer: c.lvl >= 2 ? cu.n : undefined, item: o.item, status: o.status, since: o.at })));
      // deno-lint-ignore no-explicit-any
      const out: any = {
        date: t, location: setup?.[s]?.name ?? s,
        locations: Object.entries(setup).filter(([, v]) => v && typeof v === "object" && (v as { name?: string }).name).map(([k, v]) => ({ id: k, name: (v as { name: string }).name })),
        working_today: sched.filter((x) => x.date === t).sort((x, y) => String(x.start).localeCompare(String(y.start))).map((x) => ({ who: x.who || "(open shift)", start: x.start, end: x.end, role: x.role })),
        working_tomorrow: sched.filter((x) => x.date === addDays(t, 1)).map((x) => ({ who: x.who || "(open shift)", start: x.start, end: x.end })),
        checklists: lists ?? null,
        customer_requests_waiting: { count: newWants.length, newest: newWants.slice(0, 8).map((w) => ({ text: w.text, customer: c.lvl >= 2 ? w.name : undefined, at: w.at })) },
        special_orders: {
          waiting_for_pickup: so.filter((o) => /^(Arrived|Customer told|Arrived, customer told)$/.test(String(o.status))),
          not_in_yet: so.filter((o) => /^(To order|Ordered)$/.test(String(o.status))).slice(0, 20),
        },
      };
      if (c.lvl >= 2) {
        const { data } = await c.db.rpc("ai_drafts_list", { p_site: s });
        out.suggestions_waiting_for_a_person = (data ?? []).length;
      }
      if (c.lvl >= 3) {
        const { data } = await c.db.from("shopify_sales_day").select("*").order("day", { ascending: false }).limit(8);
        if (data?.length) out.sales_by_day = data;
      }
      return { data: out };
    },
  },
  {
    name: "get_reorder_list", title: "What needs reordering", min: 2,
    description: "What is low or sold out and should be reordered: items under their minimum in the app's inventory, and (managers and owner) Shopify items that sold in the last 30 days, are at or under the minimum and are not already on an order, grouped by vendor. Also lists customer requests waiting to be ordered.",
    inputSchema: { type: "object", properties: { location: LOC, at_or_under: { type: "integer", minimum: 0, maximum: 50, description: "Count as low when on hand is at or under this (default 1)." } }, additionalProperties: false },
    async run(c, a) {
      const s = site(a.location);
      const d = await docs(c.db, ["inv", "wants"]);
      // deno-lint-ignore no-explicit-any
      const inv = (here(d.inv, s) ?? []) as Array<any>;
      // deno-lint-ignore no-explicit-any
      const out: any = {
        under_minimum: inv.filter((x) => +x.min > 0 && +x.have < +x.min).map((x) => ({ title: x.t, author: x.a || undefined, isbn: x.isbn || undefined, sku: x.sku || undefined, on_hand: +x.have, minimum: +x.min, sold_30_days: x.sold30, vendor: x.vendor })),
        // deno-lint-ignore no-explicit-any
        customer_requests_waiting: (((d.wants as any)?.list ?? []) as Array<any>).filter((w) => (w.site ?? "main") === s && w.status === "new").slice(0, 20).map((w) => ({ text: w.text, at: w.at })),
      };
      if (c.lvl >= 3) {
        const { data, error } = await c.db.rpc("reorder_suggestions", { p_min: Math.max(0, Math.min(50, Number(a.at_or_under ?? 1) | 0)) });
        if (!error) out.shopify_by_vendor = data;
      }
      return { data: out };
    },
  },
  {
    name: "find_customer", title: "Who's this customer", min: 2,
    description: "Find a customer from any scrap you remember: part of a name, a phone number, an email, something they like or a note. Returns their card: contact preference, what they like, special orders and their status. Managers and the owner also get the customer memory notes (nicknames, what they are waiting for, anything not paid). Never includes private details.",
    inputSchema: { type: "object", properties: { query: { type: "string", minLength: 2, maxLength: 120, description: "Anything you remember about them." }, location: LOC }, required: ["query"], additionalProperties: false },
    async run(c, a) {
      const s = site(a.location), q = norm(a.query), qd = digits(a.query);
      if (q.length < 2) return { data: null, error: "Type at least two letters." };
      const d = await docs(c.db, c.lvl >= 3 ? ["people", "custmem"] : ["people"]);
      // deno-lint-ignore no-explicit-any
      const custs = (here((d.people as any)?.customers, s) ?? []) as Array<any>;
      // deno-lint-ignore no-explicit-any
      const cards = ((here(d.custmem, s) as any)?.cards ?? {}) as Record<string, any>;
      const words = q.split(" ").filter(Boolean);
      const scored = custs.map((cu) => {
        const cd = cards[cu.id] ?? {};
        const hay = norm([cu.n, cu.email, cu.likes, cu.notes, ...(cd.aka ?? []), ...(cd.likes ?? []).map((l: { t: string }) => l.t), ...(cd.tags ?? [])].join(" "));
        let sc = words.filter((w) => hay.includes(w)).length / words.length;
        if (qd.length >= 4 && digits(cu.phone).endsWith(qd)) sc += 2;
        if (norm(cu.n) === q) sc += 1;
        return { cu, cd, sc };
      }).filter((x) => x.sc >= 0.5).sort((x, y) => y.sc - x.sc).slice(0, 5);
      return {
        data: {
          matches: scored.map(({ cu, cd }) => ({
            name: cu.n, phone: cu.phone || undefined, email: cu.email || undefined, likes: cu.likes || undefined, notes: cu.notes || undefined,
            customer_since: cu.since, marketing_ok: !!cu.consent,
            special_orders: (cu.orders ?? []).map((o: Record<string, unknown>) => ({ item: o.item, status: o.status, ordered: o.at, price: o.price, paid: o.paid })),
            ...(c.lvl >= 3 ? {
              also_known_as: cd.aka?.length ? cd.aka : undefined, how_to_reach: cd.pref || undefined,
              likes_list: (cd.likes ?? []).map((l: { t: string }) => l.t),
              waiting_for: (cd.watch ?? []).filter((w: { status: string }) => w.status === "waiting").map((w: { t: string }) => w.t),
              not_paid: (cd.owes ?? []).filter((o: { status: string }) => o.status === "open" || o.status === "check").map((o: { t: string }) => o.t),
              memory_notes: (cd.notes ?? []).slice(-8).map((n: { t: string; at: string }) => ({ note: n.t, at: n.at })),
            } : {}),
          })),
          ...(scored.length ? {} : { tip: "No match. Try fewer words, the last 4 digits of their phone, or something they like." }),
        },
      };
    },
  },
  {
    name: "search_titles", title: "Search titles and vendor stock", min: 1,
    description: "Search the store's title catalog by title, author, series or ISBN: what is on the shelf here, and which vendors have it in stock. Managers and the owner also see cost and the special-order price.",
    inputSchema: { type: "object", properties: { query: { type: "string", minLength: 2, maxLength: 120 }, limit: { type: "integer", minimum: 1, maximum: 20 } }, required: ["query"], additionalProperties: false },
    async run(c, a) {
      const { data, error } = await c.db.rpc("search_titles", { p_q: str(a.query, 120), p_limit: Math.max(1, Math.min(20, Number(a.limit ?? 8) | 0)) });
      if (error) return { data: null, error: "The title catalog isn't set up yet, or the search failed." };
      // deno-lint-ignore no-explicit-any
      return { data: { titles: (data ?? []).map((r: any) => ({ title: r.title, subtitle: r.subtitle || undefined, by: r.contributors, isbn: r.isbn13, publisher: r.publisher, format: r.format, published: r.pub_date, list_price: r.list_price, here: r.store, vendors: r.offers })) } };
    },
  },
  {
    name: "list_vendor_orders", title: "Orders to vendors", min: 2,
    description: "Orders to vendors made in the app: drafts being built, sent, confirmed and received, with their lines and expected dates.",
    inputSchema: { type: "object", properties: { status: { type: "string", enum: ["draft", "sent", "confirmed", "received", "cancelled"] } }, additionalProperties: false },
    async run(c, a) {
      const { data, error } = await c.db.rpc("list_orders", { p_status: a.status ? str(a.status, 20) : null });
      if (error) return { data: null, error: "Orders aren't set up yet, or the list failed." };
      return { data: { orders: (data ?? []).slice(0, 40) } };
    },
  },
  {
    name: "get_store_facts", title: "Store facts", min: 1,
    description: "The store's own facts as the owner typed them once: address, open hours, rooms and their size and use, daily routines with their steps, and (by level) settings like the margin the store aims for.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    async run(c) {
      const { data, error } = await c.db.rpc("ai_facts");
      if (error) return { data: null, error: "Store facts aren't set up yet." };
      return { data };
    },
  },
  {
    name: "get_expenses", title: "Expenses", min: 3,
    description: "Expenses logged in the app between two dates: each one (date, category, amount, payee, note) and totals by category.",
    inputSchema: { type: "object", properties: { from: { type: "string", format: "date" }, to: { type: "string", format: "date" }, location: LOC }, additionalProperties: false },
    async run(c, a) {
      const s = site(a.location), to = /^\d{4}-\d{2}-\d{2}$/.test(String(a.to)) ? String(a.to) : c.today;
      const from = /^\d{4}-\d{2}-\d{2}$/.test(String(a.from)) ? String(a.from) : to.slice(0, 8) + "01";
      const d = await docs(c.db, ["exp"]);
      // deno-lint-ignore no-explicit-any
      const list = ((Array.isArray(d.exp) ? d.exp : []) as Array<any>).filter((e) => (e.site ?? "main") === s && e.date >= from && e.date <= to && e.status !== "draft");
      const by: Record<string, number> = {};
      list.forEach((e) => { by[e.cat] = Math.round(((by[e.cat] ?? 0) + (+e.amt || 0)) * 100) / 100; });
      return { data: { from, to, total: Math.round(list.reduce((n, e) => n + (+e.amt || 0), 0) * 100) / 100, by_category: by,
        expenses: list.sort((x, y) => String(y.date).localeCompare(String(x.date))).slice(0, 100).map((e) => ({ date: e.date, category: e.cat, amount: +e.amt, payee: e.payee || undefined, note: e.note || undefined })) } };
    },
  },
  {
    name: "get_sales", title: "Sales and top sellers", min: 3,
    description: "Sales from the store's Shopify: orders, units and net sales by day, and the top sellers of the last 30 days with how many are left.",
    inputSchema: { type: "object", properties: { days: { type: "integer", minimum: 1, maximum: 60 } }, additionalProperties: false },
    async run(c, a) {
      const n = Math.max(1, Math.min(60, Number(a.days ?? 14) | 0));
      const [days, sellers] = await Promise.all([
        c.db.from("shopify_sales_day").select("*").order("day", { ascending: false }).limit(n),
        c.db.from("shopify_sellers_30").select("title,qty30,net30,available,vendor").order("qty30", { ascending: false }).limit(25),
      ]);
      if (days.error && sellers.error) return { data: null, error: "Shopify isn't connected yet." };
      return { data: { sales_by_day: days.data ?? [], top_sellers_30_days: sellers.data ?? [] } };
    },
  },
  // ---------- suggested changes: wait for a person in the app ----------
  {
    name: "suggest_customer_note", title: "Suggest a customer note", min: 1, write: true,
    description: "Suggest a 'customer wants' note (a title they asked for, a question, something to follow up). It does not go into the store's list by itself: it waits under Settings > Connect your AI until a shift lead, manager or the owner taps Accept, then it joins the Quick notes list like one typed at the counter.",
    inputSchema: { type: "object", properties: { text: { type: "string", minLength: 1, maxLength: 400, description: "What they want, in plain words." }, customer: { type: "string", maxLength: 80 }, contact: { type: "string", maxLength: 120, description: "Phone or email, only if they gave it." }, location: LOC }, required: ["text"], additionalProperties: false },
    async run(c, a) { return draft(c, "note", { site: site(a.location), text: str(a.text, 400), customer: str(a.customer, 80), contact: str(a.contact, 120) }); },
  },
  {
    name: "suggest_order_line", title: "Suggest an item for the order list", min: 2, write: true,
    description: "Suggest one item for the next order to a vendor. It waits under Settings > Connect your AI until a person taps Accept, then it is added to that vendor's draft order in Orders to vendors. Nothing is ever sent to a vendor by this.",
    inputSchema: { type: "object", properties: { item: { type: "string", maxLength: 200, description: "Title (and volume or edition)." }, isbn: { type: "string", maxLength: 20 }, qty: { type: "integer", minimum: 1, maximum: 500 }, vendor: { type: "string", maxLength: 120, description: "Who to order from, if known." }, customer: { type: "string", maxLength: 80, description: "If it is for a customer." }, why: { type: "string", maxLength: 300 }, location: LOC }, additionalProperties: false },
    async run(c, a) {
      if (!str(a.item) && !digits(a.isbn)) return { data: null, error: "Give a title or an ISBN." };
      return draft(c, "order_line", { site: site(a.location), item: str(a.item), isbn: str(a.isbn, 20), qty: a.qty ?? 1, vendor: str(a.vendor, 120), customer: str(a.customer, 80), why: str(a.why, 300) });
    },
  },
  {
    name: "suggest_expense", title: "Suggest an expense from a receipt", min: 3, write: true,
    description: "Suggest one expense, for example from a receipt the person photographed or described. It waits under Settings > Connect your AI until a manager or the owner checks it and taps Accept, then it is added to Expenses. Category must be one of the store's expense categories.",
    inputSchema: { type: "object", properties: {
      amount: { type: "number", exclusiveMinimum: 0, maximum: 99999 }, date: { type: "string", format: "date" },
      category: { type: "string", enum: ["Inventory purchases", "Supplies", "Shipping and postage", "Rent or mortgage", "Utilities", "Phone and internet", "Payroll", "Payroll taxes", "Insurance", "Licenses and permits", "Card processing fees", "Software and subscriptions", "Marketing and events", "Meals (business)", "Travel", "Vehicle (actual costs)", "Professional fees", "Education and training", "Repairs", "Other"] },
      payee: { type: "string", maxLength: 120 }, note: { type: "string", maxLength: 300, description: "What it was for." }, location: LOC,
    }, required: ["amount", "category"], additionalProperties: false },
    async run(c, a) {
      return draft(c, "expense", { site: site(a.location), amount: Number(a.amount), date: /^\d{4}-\d{2}-\d{2}$/.test(String(a.date)) ? a.date : c.today, category: str(a.category, 40), payee: str(a.payee, 120), note: str(a.note, 300) });
    },
  },
];

const WHY: Record<string, string> = {
  "suggest-off": "The owner has turned off suggested changes from AI connections.",
  "daily-limit": "That's 60 suggestions today, the daily limit. Try again tomorrow.",
  "bad-isbn": "That ISBN doesn't look right (10 or 13 digits).",
  "bad-category": "Use one of the store's expense categories.",
  "bad-date": "The date should be within the last year and not in the future.",
  "amount-missing": "The amount is missing.",
  "note-empty": "The note is empty.",
  "item-empty": "Give a title or an ISBN.",
  "lead-only": "That needs the Shift lead level or higher.",
  "manager-only": "That needs the Store manager level or higher.",
  "off": "The owner hasn't turned on AI connections yet (Settings > Connect your AI).",
};
async function draft(c: Ctx, kind: string, p: Record<string, unknown>): Promise<Out> {
  const { data, error } = await c.db.rpc("ai_draft_add", { p_kind: kind, p });
  if (error) {
    const code = Object.keys(WHY).find((k) => String(error.message ?? "").includes(k));
    return { data: null, error: code ? WHY[code] : "Couldn't save the suggestion. Try again, or add it in the app." };
  }
  const who = kind === "expense" ? "a manager or the owner" : "a shift lead, manager or the owner";
  return { data: { saved_as_suggestion: data?.id, waiting_for: who,
    tell_the_person: `Saved as a suggestion. It goes into the store's records only after ${who} taps Accept in the app (Settings > Connect your AI > Waiting for you).` } };
}

// the tools/list entries: only what this person's AI may use, each with the annotations both directories require
export function listFor(lvl: number) {
  return TOOLS.filter((t) => lvl >= t.min).map((t) => ({
    name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema,
    annotations: { title: t.title, readOnlyHint: !t.write, destructiveHint: false, idempotentHint: !t.write, openWorldHint: false },
  }));
}

export async function call(c: Ctx, name: string, args: Record<string, unknown>) {
  const t = TOOLS.find((x) => x.name === name);
  if (!t) return { unknown: true as const };
  const blocked = need(c, t.min, t.title);
  let out: Out;
  try {
    out = blocked ?? await t.run(c, args && typeof args === "object" ? args : {});
  } catch (_e) {
    out = { data: null, error: "Something went wrong reading the store's data. Try again in a minute." };
  }
  if (out.error) return { result: { content: [{ type: "text", text: out.error }], isError: true }, ok: false };
  const data = c.lvl < 3 ? scrub(out.data) : out.data;
  return { result: { content: [{ type: "text", text: JSON.stringify(data, null, 1) }], structuredContent: data as Record<string, unknown> }, ok: true };
}
