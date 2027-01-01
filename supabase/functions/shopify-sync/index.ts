// Supabase Edge Function "shopify-sync": keeps the app's copy of the Shopify store current, and sends approved
// changes back.
//   tick   (every 15 minutes from the database timer, header x-sync-key) or sync (a manager or owner taps
//          "Sync now"):
//            1. Products and stock: a Shopify bulk export of every variant (title, codes, vendor, price, cost,
//               available, on hand). It runs on Shopify's side; a later run collects it. Repeats hourly.
//               Shopify keeps bulk exports switched off until someone enables them for the app, and switches them off
//               again after 31 quiet days. When it says no, the same products load page by page instead (PAGE below):
//               slower, but nobody has to find a switch. Each run saves its place in shopify_conn.bulk_id ("page:<cursor>").
//            2. Sales: orders changed since the last run (Shopify allows the last 60 days), line by line, and
//               each order as a receipt for the Checkout screen (checkout.sql): tax, discounts, tips, refunds
//               and how it was paid. Orders also feed store rewards (rewards.sql): points for members, reward codes marked used.
//   products (a manager or owner, from the Shopify screen while products load page by page): the next pages only.
//   orders (a manager or owner, from the Checkout screen): step 2 only, so the screen is near live.
//            3. Shopify Capital repayments from Shopify Payments balance transactions (books.sql), when the
//               payments scopes were granted.
//   count  (manager or owner, from Shelf count): sets the on-hand count of each ticked title to what was counted on the
//          shelf. Skips a title whose Shopify count moved since the photo (a sale), logged once per count in stock_counts.
//   create (manager or owner): makes a Shopify product from a catalog title (Title search > Create in Shopify).
//   paylink (anyone at the desk): a customer's checkout link for one special-order book (draft order, pickup, logged).
//   paylink-check (anyone at the desk): which of those links were paid, so the app can order the book by itself.
//   intake-draft (owner only): an old or rare book from Book Intake (app/intake.js), always as a DRAFT product with its photos.
//   apply  (owner only): sends pending changes (cost, vendor, barcode, price, product type, stock tracking) from
//          shopify_changes to Shopify, one by one, and records what happened.
//   apply-auto (the product-fix timer, header x-sync-key): sends only changes made by a product-fix rule the owner
//          switched to automatic (see supabase/product-fix.sql).
//   online (owner only): switches products on or off for the Online Store channel to match the owner's rules
//          (online-store.sql); online-undo reverses chosen changes. With the rules on "Run on its own", each
//          product export is followed by the same step.
// The access token lives only in shopify_conn (see supabase/shopify.sql) and in this function's memory.
// "Verify JWT with legacy secret" must be OFF: the timer has no sign-in; this code checks the key or the person.
import { createClient } from "npm:@supabase/supabase-js@2";
import { WB } from "../_shared/orderrules.js";
import { freshToken, noToken } from "../_shared/shopify-token.ts";

const API = Deno.env.get("SHOPIFY_API_VERSION") ?? "2026-07";
const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const num = (gid: string | null | undefined) => (gid ? Number(String(gid).split("/").pop()) : null);
const sameText = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

// pub: the Online Store channel's publication id (online-store.sql); with it the export also says whether each
// product is on the online store.
const bulkQuery = (pub: string | null) => `{ productVariants { edges { node { id title sku barcode price
  product { id title vendor productType status tags category { fullName } featuredMedia { id }${pub ? ` publishedOnPublication(publicationId: "${pub}")` : ""} }
  inventoryItem { id tracked unitCost { amount }
    inventoryLevels { edges { node { location { id } quantities(names: ["available", "on_hand"]) { name quantity } } } } } } } } }`;
// The same fields one page at a time, for when bulk exports are switched off. levels: how many places can hold stock.
const PAGE = "page:";
const pageQuery = (pub: string | null, levels: number) => `query($n: Int!, $after: String) {
  productVariants(first: $n, after: $after) { pageInfo { hasNextPage endCursor } nodes { id title sku barcode price
    product { id title vendor productType status tags category { fullName } featuredMedia { id }${pub ? ` publishedOnPublication(publicationId: "${pub}")` : ""} }
    inventoryItem { id tracked unitCost { amount }
      inventoryLevels(first: ${levels}) { pageInfo { hasNextPage } nodes { quantities(names: ["available", "on_hand"]) { name quantity } } } } } } }`;
const PUBLISH = `mutation($id: ID!, $pub: ID!) { publishablePublish(id: $id, input: [{ publicationId: $pub }]) { userErrors { message } } }`;
const UNPUBLISH = `mutation($id: ID!, $pub: ID!) { publishableUnpublish(id: $id, input: [{ publicationId: $pub }]) { userErrors { message } } }`;
const TAGS_ADD = `mutation($id: ID!, $tags: [String!]!) { tagsAdd(id: $id, tags: $tags) { userErrors { message } } }`;
// customer: email, phone and the customer (store rewards and Checkout names) need read_customers and Shopify's
// protected customer data approval; without them the sync carries on with no names and rewards can't match members.
// Shopify refuses a query that could cost over 1,000 points, and every money field and line item counts, so a page
// is 5 orders of up to 20 lines each. Actual cost is charged on what comes back, which is far less.
const M = "{ shopMoney { amount } }";
const ORDERS = (customer: boolean) => `query($q: String, $after: String) { shop { ianaTimezone }
  orders(first: 5, after: $after, query: $q, sortKey: UPDATED_AT) { pageInfo { hasNextPage endCursor }
    edges { node { id name createdAt updatedAt cancelledAt sourceName paymentGatewayNames
      discountCodes displayFinancialStatus currentSubtotalLineItemsQuantity retailLocation { name }${customer ? " email phone customer { id displayName }" : ""}
      currentSubtotalPriceSet ${M} currentTotalDiscountsSet ${M} currentTotalTaxSet ${M} currentTotalPriceSet ${M}
      totalTipReceivedSet ${M} totalRefundedSet ${M} currentShippingPriceSet ${M}
      transactions(first: 5) { kind status gateway formattedGateway amountSet ${M} }
      lineItems(first: 20) { edges { node { id title currentQuantity variant { id }
        originalTotalSet ${M} discountedTotalSet ${M} } } } } } } }`;
// How it was paid, in words people use at the counter.
const payName = (t: { gateway?: string; formattedGateway?: string }) => {
  const g = String(t.gateway ?? "").toLowerCase();
  if (/cash/.test(g)) return "Cash";
  if (g === "shopify_payments" || /card|stripe|square/.test(g)) return "Card";
  if (/gift/.test(g)) return "Gift card";
  if (/store.?credit/.test(g)) return "Store credit";
  return t.formattedGateway || t.gateway || "Other";
};

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const began = Date.now();
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: conn } = await admin.from("shopify_conn").select("*").eq("id", 1).single();
  // deno-lint-ignore no-explicit-any
  let body: any;
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const action = String(body.action ?? "sync");

  // who is calling: the timer (key) or a signed-in manager / owner
  let who = "timer",
    role = "";
  const key = req.headers.get("x-sync-key");
  if (key) {
    if (!conn?.cron_key || !sameText(key, conn.cron_key)) return json({ error: "bad-key" }, 401);
  } else {
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: u } = await asUser.auth.getUser();
    if (!u?.user?.email) return json({ error: "signin" }, 401);
    const { data: r } = await asUser.rpc("my_role");
    role = String(r ?? "");
    // "order-check" (Guide me in POS, "Done right?") is read-only and returns no customer details, so anyone on the team may run it.
    // paylink: anyone at the desk can make a customer's checkout link for a special order (logged in pay_links).
    const deskOk =
      ["order-check", "paylink", "paylink-check", "paylink-cancel"].includes(action) &&
      ["lead", "staff"].includes(role ?? "");
    if (role !== "owner" && role !== "manager" && !deskOk) return json({ error: "manager-only" }, 403);
    who = u.user.email.toLowerCase();
  }
  if (!conn?.access_token || !conn.shop) return json({ error: "not-connected" }, 409);
  const token = await freshToken(admin, conn); // some links last an hour and are renewed here
  if (!token) return json({ error: noToken(conn) }, 409);
  const log = (kind: string, ok: boolean, note: string) =>
    admin.from("shopify_sync_log").insert({ kind, ok, note: note.slice(0, 500) });

  // deno-lint-ignore no-explicit-any
  async function gql(query: string, variables: Record<string, unknown> = {}, tries = 0): Promise<any> {
    const r = await fetch(`https://${conn.shop}/admin/api/${API}/graphql.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
      body: JSON.stringify({ query, variables }),
    });
    if (r.status === 401 || r.status === 403)
      throw new Error("Shopify refused the connection (" + r.status + "). Connect the store again.");
    if (!r.ok) throw new Error("Shopify answered " + r.status);
    const j = await r.json();
    if (j.errors) {
      // Shopify's cost bucket ran low: wait a moment and ask again (up to 3 times).
      if (JSON.stringify(j.errors).includes("THROTTLED") && tries < 3) {
        await new Promise(r => setTimeout(r, 2000 * (tries + 1)));
        return gql(query, variables, tries + 1);
      }
      // Shopify's own sentences, not the raw JSON around them: people read this on the Shopify screen
      const said = (Array.isArray(j.errors) ? j.errors : [j.errors])
        .map((e: { message?: string } | string) => (typeof e === "string" ? e : (e?.message ?? JSON.stringify(e))))
        .join(" ");
      throw new Error(said.slice(0, 300));
    }
    return j.data;
  }

  // A finished register sale marks the customer orders it paid for (the Customer order button in POS puts them in the cart;
  // WB.paidFromSales does the matching). Never stops the sync: an order missed here shows "no payment seen" on the board.
  // deno-lint-ignore no-explicit-any
  async function markPaid(orders: any[]): Promise<number> {
    try {
      const mine = orders.filter(o =>
        o.lineItems.edges.some((e: { node: { title: string } }) => /^Special order/.test(e.node.title ?? "")),
      );
      if (!mine.length) return 0;
      const lines: unknown[] = [];
      for (const o of mine) {
        // the hidden tags are asked for only here: on the big sales query they could pass Shopify's cost limit
        const tags: Record<string, string> = {};
        try {
          const t = await gql(
            `query($id: ID!) { order(id: $id) { lineItems(first: 50) { nodes { id customAttributes { key value } } } } }`,
            { id: o.id },
          );
          for (const l of t?.order?.lineItems?.nodes ?? [])
            for (const a of l.customAttributes ?? []) if (a.key === "_order") tags[l.id] = String(a.value ?? "");
        } catch (_) {
          /* matched by title instead */
        }
        for (const { node: l } of o.lineItems.edges)
          lines.push({
            title: l.title,
            qty: l.currentQuantity ?? 0,
            at: o.createdAt,
            order: o.name,
            cancelled: !!o.cancelledAt,
            status: o.displayFinancialStatus,
            tag: tags[l.id] ?? "",
          });
      }
      for (let i = 0; i < 6; i++) {
        const { data: row, error } = await admin
          .from("app_docs")
          .select("data,version")
          .eq("key", "wants")
          .maybeSingle();
        if (error || !row) return 0;
        const n = WB.paidFromSales(row.data?.list ?? [], lines);
        if (!n) return 0;
        const { data: ok } = await admin
          .from("app_docs")
          .update({
            data: row.data,
            version: row.version + 1,
            updated_at: new Date().toISOString(),
            updated_by: "shopify-sync",
          })
          .eq("key", "wants")
          .eq("version", row.version)
          .select("version");
        if (ok?.length) return n;
      }
    } catch (e) {
      console.error("markPaid", (e as Error).message);
    }
    return 0;
  }

  // ---------- read one order back after a return or exchange (app/posguide.js "Done right?"), anyone on the team ----------
  // body: { action:"order-check", name:"#1042" }. Read-only: the order's payments, refunds (lines, restock, how the money
  // went back) and return reasons. No customer name, email or address leaves Shopify. Return reasons need the read_returns
  // scope; a store that connected before it was added gets returns:null and the app says to connect again once.
  if (action === "order-check") {
    const name = String(body.name ?? "")
      .replace(/[^0-9A-Za-z#-]/g, "")
      .slice(0, 30);
    const digits = name.replace(/^#/, "");
    if (!digits) return json({ error: "no-order" }, 400);
    const money = "amountSet { shopMoney { amount } }";
    const ORDER = `query($q: String!) { orders(first: 1, query: $q, sortKey: CREATED_AT, reverse: true) { nodes { id name createdAt
      transactions { kind status gateway ${money} }
      refunds { createdAt note transactions(first: 20) { nodes { kind status gateway ${money} } }
        refundLineItems(first: 50) { nodes { quantity restockType lineItem { title } subtotalSet { shopMoney { amount } } } } } } } }`;
    // deno-lint-ignore no-explicit-any
    let o: any;
    try {
      o = (await gql(ORDER, { q: `name:${digits}` })).orders.nodes[0];
    } catch (e) {
      return json({ error: (e as Error).message }, 502);
    }
    if (!o) return json({ order: null });
    const amt = (x: { amountSet?: { shopMoney?: { amount?: string } } }) =>
      Number(x?.amountSet?.shopMoney?.amount ?? 0);
    // deno-lint-ignore no-explicit-any
    let returns: any = null;
    try {
      const r = await gql(
        `query($id: ID!) { order(id: $id) { returns(first: 10) { nodes { status returnLineItems(first: 50) { nodes { ... on ReturnLineItem { quantity returnReason } } } } } } }`,
        { id: o.id },
      );
      // deno-lint-ignore no-explicit-any
      returns = (r.order?.returns?.nodes ?? []).map((x: any) => ({
        status: x.status,
        lines: (x.returnLineItems?.nodes ?? []).map((l: any) => ({ qty: l.quantity, reason: l.returnReason ?? "" })),
      }));
    } catch (_) {
      returns = null;
    }
    await log("order-check", true, `${o.name} checked by ${who}`);
    return json({
      order: {
        name: o.name,
        createdAt: o.createdAt,
        // deno-lint-ignore no-explicit-any
        transactions: (o.transactions ?? []).map((t: any) => ({
          kind: t.kind,
          status: t.status,
          gateway: t.gateway,
          amount: amt(t),
        })),
        // deno-lint-ignore no-explicit-any
        refunds: (o.refunds ?? []).map((r: any) => ({
          createdAt: r.createdAt,
          note: String(r.note ?? "").slice(0, 200),
          // deno-lint-ignore no-explicit-any
          transactions: (r.transactions?.nodes ?? []).map((t: any) => ({
            kind: t.kind,
            status: t.status,
            gateway: t.gateway,
            amount: amt(t),
          })),
          // deno-lint-ignore no-explicit-any
          lines: (r.refundLineItems?.nodes ?? []).map((l: any) => ({
            qty: l.quantity,
            restock: l.restockType,
            title: String(l.lineItem?.title ?? "").slice(0, 120),
            amount: Number(l.subtotalSet?.shopMoney?.amount ?? 0),
          })),
        })),
        returns,
      },
    });
  }

  // ---------- a customer's pay link for a special order (anyone at the desk) ----------
  // body: { action:"paylink", title:"The Salt Door", author, isbn, price: 20, note:"Special order for Ana, in ~Dec 22-26" }
  // A Shopify draft order with one
  // custom line (taxable, no shipping: picked up at the store) and its checkout link, which the person texts or emails
  // to the customer. Shopify works out the tax. Needs the write_draft_orders permission (connect Shopify again once).
  if (action === "paylink") {
    if (!/write_draft_orders/.test(conn.scope ?? ""))
      return json(
        {
          error: "scope",
          hint: "Shopify needs one more permission for pay links: Stock > Shopify > Connect again.",
        },
        409,
      );
    const clean = (x: unknown) =>
      String(x ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 200);
    const cents = (x: unknown) => Math.round(Number(x) * 100);
    // lines: a whole order taken in the app (app/paylink.js), one line per book, in full or as deposits. A deposit has no tax.
    const many = Array.isArray(body.lines)
      ? body.lines.slice(0, 41).map((l: Record<string, unknown> | null) => ({
          title: clean(l?.title),
          qty: Number(l?.qty),
          price: cents(l?.price) / 100,
          // decided here, not by the browser: only a deposit goes without tax
          taxable: !/^Special order deposit\b/.test(clean(l?.title)),
        }))
      : null;
    if (
      many &&
      (!many.length ||
        many.length > 40 ||
        many.some(
          (l: { title: string; qty: number; price: number }) =>
            !/^Special order/.test(l.title) || !(l.price > 0) || !(Number.isInteger(l.qty) && l.qty > 0 && l.qty <= 20),
        ))
    )
      return json({ error: "bad-input" }, 400);
    const title = many
      ? (many.length > 1 ? many.length + " books: " + many[0].title : many[0].title).slice(0, 200)
      : clean(body.title);
    const price = many
      ? many.reduce((a: number, l: { price: number; qty: number }) => a + cents(l.price) * l.qty, 0) / 100
      : cents(body.price) / 100;
    if (!title || !(price > 0 && price < 1000)) return json({ error: "bad-input" }, 400);
    const isbn = String(body.isbn ?? "")
      .replace(/[^0-9X]/gi, "")
      .slice(0, 13);
    const line = [title, body.author ? String(body.author).slice(0, 80) : "", isbn ? "ISBN " + isbn : ""]
      .filter(Boolean)
      .join(" · ");
    const note = String(body.note ?? "").slice(0, 400);
    try {
      const shop = await gql(`{ shop { currencyCode } }`);
      const d = await gql(
        `mutation($input: DraftOrderInput!) { draftOrderCreate(input: $input) {
          draftOrder { id name invoiceUrl totalPriceSet { shopMoney { amount } } } userErrors { message } } }`,
        {
          input: {
            lineItems: (many ?? [{ title: "Special order: " + line, qty: 1, price, taxable: true }]).map(
              (l: { title: string; qty: number; price: number; taxable: boolean }) => ({
                title: l.title,
                quantity: l.qty,
                taxable: l.taxable,
                requiresShipping: false,
                originalUnitPriceWithCurrency: {
                  amount: l.price.toFixed(2),
                  currencyCode: shop?.shop?.currencyCode ?? "USD",
                },
                // hidden from the customer: markPaid must not match this by title to someone else's order at the register
                ...(many ? { customAttributes: [{ key: "_order", value: "app" }] } : {}),
              }),
            ),
            note: (note ? note + " · " : "") + "Made in Downtown Stube by " + who,
            tags: ["special-order", "downtown-stube"],
          },
        },
      );
      const r = d?.draftOrderCreate;
      if (r?.userErrors?.length) throw new Error(r.userErrors.map((e: { message: string }) => e.message).join("; "));
      const draft = r?.draftOrder;
      if (!draft?.invoiceUrl) throw new Error("Shopify made no checkout link");
      const { error: unsaved } = await admin.from("pay_links").insert({
        by_email: who,
        title,
        isbn: isbn || null,
        price,
        draft_name: draft.name,
        draft_id: draft.id,
        url: draft.invoiceUrl,
        note,
      });
      // not written down, it could never be taken back from the app: undo it, so the person can try again
      if (unsaved) {
        await gql(
          `mutation($input: DraftOrderDeleteInput!) { draftOrderDelete(input: $input) { deletedId userErrors { message } } }`,
          { input: { id: draft.id } },
        );
        throw new Error("the pay link could not be saved");
      }
      await log("paylink", true, `${draft.name} ${title} $${price.toFixed(2)} by ${who}`);
      return json({
        url: draft.invoiceUrl,
        name: draft.name,
        id: draft.id,
        total: Number(draft.totalPriceSet?.shopMoney?.amount ?? price),
      });
    } catch (e) {
      await log("paylink", false, `${title}: ${(e as Error).message}`);
      return json({ error: "shopify", hint: (e as Error).message }, 502);
    }
  }

  // ---------- take back a pay link nobody paid (anyone at the desk) ----------
  // body: { action:"paylink-cancel", id:"gid://shopify/DraftOrder/..." }. Only links made here (pay_links), and never a paid
  // one: a completed draft is a real order, and Shopify keeps it.
  if (action === "paylink-cancel") {
    const id = String(body.id ?? "");
    if (!/^gid:\/\/shopify\/DraftOrder\/\d+$/.test(id)) return json({ error: "bad-input" }, 400);
    const { data: mine } = await admin.from("pay_links").select("draft_name").eq("draft_id", id).maybeSingle();
    if (!mine) return json({ error: "not-ours" }, 404);
    try {
      const d = await gql(`query($id: ID!) { draftOrder(id: $id) { status order { name } } }`, { id });
      if (d?.draftOrder?.order || d?.draftOrder?.status === "COMPLETED") return json({ error: "paid" }, 409);
      if (d?.draftOrder) {
        const r = await gql(
          `mutation($input: DraftOrderDeleteInput!) { draftOrderDelete(input: $input) { deletedId userErrors { message } } }`,
          { input: { id } },
        );
        const bad = r?.draftOrderDelete?.userErrors ?? [];
        if (bad.length) throw new Error(bad.map((e: { message: string }) => e.message).join("; "));
      }
      await log("paylink", true, `${mine.draft_name} taken back by ${who}`);
      return json({ ok: true });
    } catch (e) {
      await log("paylink", false, `cancel ${mine.draft_name}: ${(e as Error).message}`);
      return json({ error: "shopify", hint: (e as Error).message }, 502);
    }
  }

  // ---------- were these pay links paid? (anyone at the desk; the app asks when the order screen opens) ----------
  // body: { action:"paylink-check", ids:["gid://shopify/DraftOrder/..."] }  ->  { paid: { id: { order:"#1234", at, paid: 21.10 } } }
  // paid = the dollars that really came in (tax included, refunds taken off), so a tiny link can't pass as paid in full.
  // A paid link turns the
  // draft into a real Shopify order; the app then puts the book on the order list by itself.
  if (action === "paylink-check") {
    const ids = (Array.isArray(body.ids) ? body.ids : [])
      .map((x: unknown) => String(x))
      .filter((x: string) => /^gid:\/\/shopify\/DraftOrder\/\d+$/.test(x))
      .slice(0, 50);
    if (!ids.length) return json({ paid: {} });
    try {
      const d = await gql(
        `query($ids: [ID!]!) { nodes(ids: $ids) { ... on DraftOrder { id status order { name createdAt displayFinancialStatus netPaymentSet { shopMoney { amount } } } } } }`,
        { ids },
      );
      const paid: Record<string, { order: string; at: string; status: string; paid: number }> = {};
      for (const n of d?.nodes ?? []) {
        if (!n?.order) continue;
        const st = String(n.order.displayFinancialStatus ?? "");
        if (!/^(PAID|PARTIALLY_PAID|PARTIALLY_REFUNDED)$/.test(st)) continue;
        paid[n.id] = {
          order: n.order.name,
          at: n.order.createdAt,
          status: st,
          paid: Math.round(Number(n.order.netPaymentSet?.shopMoney?.amount ?? 0) * 100) / 100 || 0,
        };
        await admin
          .from("pay_links")
          .update({ paid_at: n.order.createdAt, order_name: n.order.name })
          .eq("draft_id", n.id)
          .is("paid_at", null);
      }
      return json({ paid });
    } catch (e) {
      return json({ error: "shopify", hint: (e as Error).message }, 502);
    }
  }

  // ---------- add a checked-in box to Shopify's counts (manager or owner, one press per box) ----------
  // body: { action:"receive", box:"<arrival or Receiving id>", ref:"Faire ABCD123456", lines:[{code:"978...", qty:3}] }
  // Only stock someone counted in the app arrives here. Each box + title is logged in stock_adds, so a second press
  // (or a retry) never adds twice; Shopify's own idempotency key and changeFromQuantity check guard the same thing there.
  if (action === "receive") {
    if (who === "timer") return json({ error: "manager-only" }, 403);
    const box = String(body.box ?? "").slice(0, 80),
      ref = String(body.ref ?? "").slice(0, 120);
    // deno-lint-ignore no-explicit-any
    const lines = (Array.isArray(body.lines) ? body.lines : [])
      .slice(0, 200)
      .map((l: any) => ({
        code: String(l.code ?? "")
          .replace(/[\s-]/g, "")
          .slice(0, 60),
        qty: Math.round(Number(l.qty)),
      }))
      .filter((l: { code: string; qty: number }) => /^[A-Za-z0-9._]{1,60}$/.test(l.code) && l.qty > 0 && l.qty < 10000); // safe inside the .or() filter below
    if (!box || !lines.length) return json({ error: "nothing-to-add" }, 400);
    const locs = await gql(
      `{ locations(first: 10, includeInactive: false) { nodes { id name isActive fulfillsOnlineOrders } } }`,
    );
    const loc =
      (locs.locations.nodes ?? []).find(
        (l: { id: string }) => body.location && l.id.endsWith("/" + String(body.location)),
      ) ?? locs.locations.nodes?.[0];
    if (!loc) return json({ error: "No Shopify location found." }, 409);
    const out: { code: string; qty: number; ok: boolean; note: string }[] = [];
    for (const l of lines) {
      const key = (box + ":" + l.code).slice(0, 200);
      const { data: done } = await admin.from("stock_adds").select("ok,note").eq("key", key).maybeSingle();
      if (done?.ok) {
        out.push({ ...l, ok: true, note: "already added" });
        continue;
      }
      const { data: v } = await admin
        .from("shopify_variants")
        .select("variant_id,inventory_item_id,product_title,tracked")
        .or(`barcode.eq.${l.code},sku.eq.${l.code}`)
        .limit(1)
        .maybeSingle();
      if (!v?.inventory_item_id) {
        out.push({ ...l, ok: false, note: "not in Shopify yet: add the product first" });
        continue;
      }
      let note = "",
        ok = false,
        before: number | null = null;
      try {
        const item = "gid://shopify/InventoryItem/" + v.inventory_item_id;
        const q = await gql(
          `query($id: ID!, $loc: ID!) { inventoryItem(id: $id) { tracked inventoryLevel(locationId: $loc) { quantities(names: ["available"]) { name quantity } } } }`,
          { id: item, loc: loc.id },
        );
        if (q.inventoryItem && q.inventoryItem.tracked === false)
          throw new Error("Shopify isn't tracking this item's stock");
        before = q.inventoryItem?.inventoryLevel?.quantities?.[0]?.quantity ?? null;
        if (before === null) throw new Error("not stocked at " + loc.name);
        const d = await gql(
          `mutation($input: InventoryAdjustQuantitiesInput!, $key: String!) {
          inventoryAdjustQuantities(input: $input) @idempotent(key: $key) { inventoryAdjustmentGroup { id } userErrors { code field message } } }`,
          {
            key,
            input: {
              name: "available",
              reason: "received",
              referenceDocumentUri:
                "downtown-stube://box/" + encodeURIComponent(box) + (ref ? "?ref=" + encodeURIComponent(ref) : ""),
              changes: [{ delta: l.qty, inventoryItemId: item, locationId: loc.id, changeFromQuantity: before }],
            },
          },
        );
        note = (d.inventoryAdjustQuantities.userErrors ?? []).map((e: { message: string }) => e.message).join("; ");
        ok = !note;
        if (ok)
          await admin
            .from("shopify_variants")
            .update({ available: before + l.qty })
            .eq("variant_id", v.variant_id);
      } catch (e) {
        note = (e as Error).message;
      }
      await admin.from("stock_adds").upsert({
        key,
        item_key: l.code,
        qty: l.qty,
        ref,
        variant_id: v.variant_id,
        before_qty: before,
        ok,
        note: (ok ? "" : note).slice(0, 300),
        by_email: who,
      });
      out.push({ ...l, ok, note: ok ? `${before} → ${before! + l.qty}` : note });
    }
    await log(
      "receive",
      out.every(x => x.ok),
      `${out.filter(x => x.ok).length} of ${out.length} titles added to ${loc.name} from ${ref || box}, by ${who}`,
    );
    return json({ location: loc.name, lines: out });
  }

  // ---------- set counted stock from a shelf count (manager or owner, after they review the list) ----------
  // body: { action:"count", count:"<shelf count id>", section:"Manga", lines:[{code:"978...", qty:2, was:4}] }
  // qty is what was on the shelf; was is the Shopify on-hand number the person saw when they ticked it. If Shopify
  // no longer says that (a sale or a delivery since), the title is skipped and flagged: recount it rather than guess.
  // Logged once per count and title in stock_counts, so a second press or a retry never changes a count twice.
  if (action === "count") {
    if (who === "timer") return json({ error: "manager-only" }, 403);
    const cid = String(body.count ?? "")
        .replace(/[^\w-]/g, "")
        .slice(0, 60),
      section = String(body.section ?? "").slice(0, 80);
    const lines = (Array.isArray(body.lines) ? body.lines : [])
      .slice(0, 300)
      // deno-lint-ignore no-explicit-any
      .map((l: any) => ({
        code: String(l.code ?? "")
          .replace(/[\s-]/g, "")
          .slice(0, 60),
        qty: Math.round(Number(l.qty)),
        was: Math.round(Number(l.was)),
      }))
      .filter(
        (l: { code: string; qty: number; was: number }) =>
          /^[A-Za-z0-9._]{1,60}$/.test(l.code) && l.qty >= 0 && l.qty < 10000 && Number.isFinite(l.was),
      );
    if (!cid || !lines.length) return json({ error: "nothing-to-set" }, 400);
    const locs = await gql(`{ locations(first: 10, includeInactive: false) { nodes { id name } } }`);
    const loc =
      (locs.locations.nodes ?? []).find(
        (l: { id: string }) => body.location && l.id.endsWith("/" + String(body.location)),
      ) ?? locs.locations.nodes?.[0];
    if (!loc) return json({ error: "No Shopify location found." }, 409);
    const out: { code: string; qty: number; ok: boolean; note: string }[] = [];
    for (const l of lines) {
      const key = ("shelf:" + cid + ":" + l.code).slice(0, 200);
      const { data: done } = await admin.from("stock_counts").select("ok").eq("key", key).maybeSingle();
      if (done?.ok) {
        out.push({ code: l.code, qty: l.qty, ok: true, note: "already set" });
        continue;
      }
      const { data: v } = await admin
        .from("shopify_variants")
        .select("variant_id,inventory_item_id")
        .or(`barcode.eq.${l.code},sku.eq.${l.code}`)
        .limit(1)
        .maybeSingle();
      if (!v?.inventory_item_id) {
        out.push({ code: l.code, qty: l.qty, ok: false, note: "not in Shopify" });
        continue;
      }
      let note = "",
        ok = false,
        onHand: number | null = null;
      try {
        const item = "gid://shopify/InventoryItem/" + v.inventory_item_id;
        const q = await gql(
          `query($id: ID!, $loc: ID!) { inventoryItem(id: $id) { tracked inventoryLevel(locationId: $loc) { quantities(names: ["available", "on_hand"]) { name quantity } } } }`,
          { id: item, loc: loc.id },
        );
        if (q.inventoryItem && q.inventoryItem.tracked === false)
          throw new Error("Shopify isn't tracking this item's stock");
        const qs = q.inventoryItem?.inventoryLevel?.quantities ?? [];
        const avail = qs.find((x: { name: string }) => x.name === "available")?.quantity ?? null;
        onHand = qs.find((x: { name: string }) => x.name === "on_hand")?.quantity ?? avail;
        if (avail === null || onHand === null) throw new Error("not stocked at " + loc.name);
        if (onHand !== l.was)
          throw new Error(
            `Shopify now says ${onHand}, not ${l.was} (a sale or delivery since the photo): recount this one`,
          );
        const delta = l.qty - onHand;
        if (delta === 0) {
          ok = true;
          note = "already right";
        } else {
          // moving "available" by the difference moves on hand to the counted number; copies held for orders stay held
          const d = await gql(
            `mutation($input: InventoryAdjustQuantitiesInput!, $key: String!) {
            inventoryAdjustQuantities(input: $input) @idempotent(key: $key) { inventoryAdjustmentGroup { id } userErrors { code field message } } }`,
            {
              key,
              input: {
                name: "available",
                reason: "correction",
                referenceDocumentUri:
                  "downtown-stube://shelf-count/" +
                  encodeURIComponent(cid) +
                  (section ? "?section=" + encodeURIComponent(section) : ""),
                changes: [{ delta, inventoryItemId: item, locationId: loc.id, changeFromQuantity: avail }],
              },
            },
          );
          note = (d.inventoryAdjustQuantities.userErrors ?? []).map((e: { message: string }) => e.message).join("; ");
          ok = !note;
          if (ok)
            await admin
              .from("shopify_variants")
              .update({ available: avail + delta, on_hand: l.qty })
              .eq("variant_id", v.variant_id);
        }
      } catch (e) {
        note = (e as Error).message;
      }
      await admin.from("stock_counts").upsert({
        key,
        item_key: l.code,
        section,
        counted: l.qty,
        before_qty: onHand,
        variant_id: v.variant_id,
        ok,
        note: note.slice(0, 300),
        by_email: who,
      });
      out.push({ code: l.code, qty: l.qty, ok, note: ok ? note || `${onHand} → ${l.qty}` : note });
    }
    await log(
      "count",
      out.every(x => x.ok),
      `${out.filter(x => x.ok).length} of ${out.length} shelf counts set at ${loc.name}${section ? " (" + section + ")" : ""}, by ${who}`,
    );
    return json({ location: loc.name, lines: out });
  }
  // ---------- customer-push (manager or owner, from Customer memory) ----------
  // Adds a customer the store met at the counter to Shopify, or adds the app's groups to them as Shopify tags, so POS can
  // attach them at checkout and their purchases fill in. Sends only name, email, phone and group tags: never notes.
  if (action === "customer-push") {
    if (who === "timer") return json({ error: "manager-only" }, 403);
    if (!/write_customers/.test(conn.scope ?? ""))
      return json({ error: "Connect Shopify again to allow adding customers (new permission: write customers)." }, 409);
    const clean = (x: unknown, n: number) =>
      String(x ?? "")
        .trim()
        .slice(0, n);
    const tags = (Array.isArray(body.tags) ? body.tags : [])
      .map((t: unknown) => clean(t, 40))
      .filter(Boolean)
      .slice(0, 20);
    const id = Number(body.shopify_id) || 0;
    if (id) {
      if (tags.length) {
        const r = await gql(TAGS_ADD, { id: "gid://shopify/Customer/" + id, tags });
        const e = r.tagsAdd?.userErrors?.[0];
        if (e) return json({ error: e.message }, 400);
      }
      return json({ ok: true, id });
    }
    const name = clean(body.name, 80);
    if (!name) return json({ error: "A name is needed." }, 400);
    const parts = name.split(/\s+/),
      email = clean(body.email, 120),
      digits = clean(body.phone, 30).replace(/\D/g, "");
    const input: Record<string, unknown> = {
      firstName: parts.length > 1 ? parts.slice(0, -1).join(" ") : name,
      lastName: parts.length > 1 ? parts[parts.length - 1] : "",
      tags,
    };
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) input.email = email;
    if (digits.length >= 10) input.phone = "+1" + digits.slice(-10);
    const r = await gql(
      `mutation($input: CustomerInput!) { customerCreate(input: $input) { customer { id } userErrors { field message } } }`,
      { input },
    );
    const e = r.customerCreate?.userErrors?.[0];
    if (e) return json({ error: e.message }, 400);
    await log("customer", true, "Added a customer to Shopify, by " + who);
    return json({ ok: true, id: num(r.customerCreate?.customer?.id) });
  }

  // ---------- apply approved changes (owner) ----------
  if (action === "apply" || action === "apply-auto") {
    const KINDS = ["cost", "vendor", "barcode", "price", "type", "tracked"];
    let q = admin.from("shopify_changes").select("*").eq("status", "pending").in("kind", KINDS).order("id").limit(200);
    if (action === "apply") {
      if (role !== "owner") return json({ error: "owner-only" }, 403);
      const ids: number[] = Array.isArray(body.ids) ? body.ids.map(Number).filter(Boolean).slice(0, 200) : [];
      if (ids.length) q = q.in("id", ids);
    } else {
      if (who !== "timer") return json({ error: "timer-only" }, 403);
      const { data: on } = await admin.from("product_fix_rules").select("rule").eq("auto", true);
      const rules = (on ?? []).map(r => r.rule);
      if (!rules.length) return json({ applied: 0, failed: 0 });
      q = q.in("auto_rule", rules);
      who = "automatic rule";
    }
    const { data: list } = await q;
    let done = 0,
      failed = 0;
    for (const c of list ?? []) {
      const { data: v } = await admin
        .from("shopify_variants")
        .select("product_id,inventory_item_id")
        .eq("variant_id", c.variant_id)
        .maybeSingle();
      let err = "";
      try {
        if (!v) err = "That item is not in the synced product list.";
        else if (c.kind === "barcode" || c.kind === "price") {
          const val = String(c.new_value).trim();
          if (c.kind === "price" && !(Number(val) > 0)) err = "Price must be more than 0.";
          else if (c.kind === "barcode" && !/^[0-9A-Za-z-]{0,40}$/.test(val)) err = "That is not a barcode.";
          else {
            const d = await gql(
              `mutation($p: ID!, $v: [ProductVariantsBulkInput!]!) { productVariantsBulkUpdate(productId: $p, variants: $v) { userErrors { message } } }`,
              {
                p: "gid://shopify/Product/" + v.product_id,
                v: [
                  c.kind === "price"
                    ? { id: "gid://shopify/ProductVariant/" + c.variant_id, price: Number(val).toFixed(2) }
                    : { id: "gid://shopify/ProductVariant/" + c.variant_id, barcode: val },
                ],
              },
            );
            err = (d.productVariantsBulkUpdate.userErrors ?? []).map((e: { message: string }) => e.message).join("; ");
            if (!err)
              await admin
                .from("shopify_variants")
                .update(c.kind === "price" ? { price: Number(val) } : { barcode: val })
                .eq("variant_id", c.variant_id);
          }
        } else if (c.kind === "type") {
          const productType = String(c.new_value).trim().slice(0, 255);
          const d = await gql(
            `mutation($p: ProductUpdateInput!) { productUpdate(product: $p) { userErrors { message } } }`,
            { p: { id: "gid://shopify/Product/" + v.product_id, productType } },
          );
          err = (d.productUpdate.userErrors ?? []).map((e: { message: string }) => e.message).join("; ");
          if (!err)
            await admin.from("shopify_variants").update({ product_type: productType }).eq("product_id", v.product_id);
        } else if (c.kind === "tracked") {
          const tracked = String(c.new_value) === "true";
          const d = await gql(
            `mutation($id: ID!, $t: Boolean) { inventoryItemUpdate(id: $id, input: { tracked: $t }) { userErrors { message } } }`,
            { id: "gid://shopify/InventoryItem/" + v.inventory_item_id, t: tracked },
          );
          err = (d.inventoryItemUpdate.userErrors ?? []).map((e: { message: string }) => e.message).join("; ");
          if (!err) await admin.from("shopify_variants").update({ tracked }).eq("variant_id", c.variant_id);
        } else if (c.kind === "cost") {
          const cost = Number(c.new_value);
          if (!(cost >= 0)) err = "Cost must be a number.";
          else {
            const d = await gql(
              `mutation($id: ID!, $cost: Decimal) { inventoryItemUpdate(id: $id, input: { cost: $cost }) { userErrors { message } } }`,
              { id: "gid://shopify/InventoryItem/" + v.inventory_item_id, cost: cost.toFixed(2) },
            );
            err = (d.inventoryItemUpdate.userErrors ?? []).map((e: { message: string }) => e.message).join("; ");
            if (!err)
              await admin
                .from("shopify_costs")
                .upsert({ inventory_item_id: v.inventory_item_id, cost, updated_at: new Date().toISOString() });
          }
        } else {
          const vendor = String(c.new_value).trim().slice(0, 255);
          const d = await gql(
            `mutation($p: ProductUpdateInput!) { productUpdate(product: $p) { userErrors { message } } }`,
            { p: { id: "gid://shopify/Product/" + v.product_id, vendor } },
          );
          err = (d.productUpdate.userErrors ?? []).map((e: { message: string }) => e.message).join("; ");
          if (!err) await admin.from("shopify_variants").update({ vendor }).eq("product_id", v.product_id);
        }
      } catch (e) {
        err = (e as Error).message;
      }
      await admin
        .from("shopify_changes")
        .update(
          err
            ? { status: "failed", error: err.slice(0, 300) }
            : { status: "applied", applied_by: who, applied_at: new Date().toISOString(), error: null },
        )
        .eq("id", c.id);
      if (err) failed++;
      else done++;
    }
    if (done || failed || action === "apply")
      await log(action, failed === 0, `${done} applied, ${failed} failed, by ${who}`);
    return json({ applied: done, failed });
  }

  // ---------- online store (owner): apply the rules now, or undo changes ----------
  if (action === "online" || action === "online-undo") {
    if (role !== "owner") return json({ error: "owner-only" }, 403);
    const pub = await onlinePub();
    if (!pub)
      return json(
        { error: "Connect Shopify again so the app may publish to the Online Store (Shopify page > Reconnect)." },
        409,
      );
    if (action === "online") return json(await applyOnline(pub, who, 0));
    const ids: number[] = Array.isArray(body.ids) ? body.ids.map(Number).filter(Boolean).slice(0, 200) : [];
    const { data: list } = await admin.from("online_changes").select("*").in("id", ids).eq("status", "applied");
    let done = 0;
    const errs: string[] = [];
    for (const c of list ?? []) {
      try {
        const gid = "gid://shopify/Product/" + c.product_id,
          show = c.action === "hide";
        // the tag keeps the next run from switching it back
        await gql(TAGS_ADD, { id: gid, tags: [show ? "online" : "not-online"] });
        const d = await gql(show ? PUBLISH : UNPUBLISH, { id: gid, pub });
        const e = (d[show ? "publishablePublish" : "publishableUnpublish"].userErrors ?? [])
          .map((x: { message: string }) => x.message)
          .join("; ");
        if (e) throw new Error(e);
        await admin.from("shopify_variants").update({ online: show }).eq("product_id", c.product_id);
        await admin.from("online_changes").update({ status: "undone" }).eq("id", c.id);
        done++;
      } catch (e) {
        errs.push((e as Error).message);
      }
    }
    await log("online-undo", !errs.length, `${done} undone by ${who}` + (errs.length ? " · " + errs[0] : ""));
    return json({ undone: done, failed: errs.length });
  }

  // ---------- used books from "Price used books" (app/usedin.js), manager or owner, one press per pile ----------
  // body: { action:"used-add", batch:"<pile id>", lines:[{code:"U9780140449136G", isbn, title, author, cond:"Good", price, qty, cost}] }
  // One Shopify product per book and condition, SKU and barcode = the sticker code, Point of Sale only. A code already in
  // Shopify just gets its copies added. Logged per pile and code in stock_adds, so a second press never adds twice.
  if (action === "used-add") {
    if (who === "timer") return json({ error: "manager-only" }, 403);
    const batch = String(body.batch ?? "").slice(0, 60);
    const lines = (Array.isArray(body.lines) ? body.lines : [])
      .slice(0, 300)
      // deno-lint-ignore no-explicit-any
      .map((l: any) => ({
        code: String(l.code ?? "").toUpperCase(),
        isbn: String(l.isbn ?? "")
          .replace(/\D/g, "")
          .slice(0, 13),
        title: String(l.title ?? "")
          .trim()
          .slice(0, 200),
        author: String(l.author ?? "")
          .trim()
          .slice(0, 120),
        cond: String(l.cond ?? "Used").slice(0, 30),
        price: Number(l.price),
        qty: Math.round(Number(l.qty)),
        cost: l.cost == null || l.cost === "" ? null : Number(l.cost),
      }))
      .filter(
        (l: { code: string; price: number; qty: number; title: string }) =>
          /^U97[89]\d{10}[LVGFR]$/.test(l.code) &&
          l.price > 0 &&
          l.price < 10000 &&
          l.qty > 0 &&
          l.qty < 1000 &&
          l.title,
      );
    if (!batch || !lines.length) return json({ error: "nothing-to-add" }, 400);
    const locs = await gql(`{ locations(first: 10, includeInactive: false) { nodes { id name } } }`);
    const loc = locs.locations.nodes?.[0];
    if (!loc) return json({ error: "No Shopify location found." }, 409);
    let pos: { id: string }[] = [];
    try {
      pos = (
        (await gql(`{ publications(first: 20) { nodes { id name } } }`)).publications.nodes as {
          id: string;
          name: string;
        }[]
      ).filter(x => /point of sale/i.test(x.name));
    } catch (_) {
      /* reconnect for channels */
    }
    const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const out: { code: string; qty: number; ok: boolean; note: string }[] = [];
    for (const l of lines) {
      const key = ("used:" + batch + ":" + l.code).slice(0, 200);
      const { data: done } = await admin.from("stock_adds").select("ok").eq("key", key).maybeSingle();
      if (done?.ok) {
        out.push({ code: l.code, qty: l.qty, ok: true, note: "already added" });
        continue;
      }
      let ok = false,
        note = "",
        variantId: number | null = null,
        before: number | null = null;
      try {
        let { data: v } = await admin
          .from("shopify_variants")
          .select("variant_id,inventory_item_id")
          .eq("sku", l.code)
          .limit(1)
          .maybeSingle();
        let made = false;
        if (!v) {
          const input = {
            title: `${l.title} (used, ${l.cond})`.slice(0, 255),
            vendor: "Used books",
            productType: "Used book",
            status: "ACTIVE",
            descriptionHtml:
              (l.author ? `<p>By ${esc(l.author)}</p>` : "") + `<p>Used, ${esc(l.cond.toLowerCase())}.</p>`,
            tags: ["used", "condition:" + l.cond.toLowerCase()],
            productOptions: [{ name: "Title", values: [{ name: "Default Title" }] }],
            variants: [
              {
                optionValues: [{ optionName: "Title", name: "Default Title" }],
                price: l.price.toFixed(2),
                sku: l.code,
                barcode: l.code,
                inventoryPolicy: "DENY",
                inventoryItem: {
                  tracked: true,
                  requiresShipping: true,
                  ...(l.cost != null && l.cost >= 0 && l.cost < 10000 ? { cost: l.cost.toFixed(2) } : {}),
                },
              },
            ],
          };
          const d = await gql(
            `mutation($input: ProductSetInput!) { productSet(synchronous: true, input: $input) {
            product { id title variants(first: 1) { nodes { id inventoryItem { id } } } } userErrors { message } } }`,
            { input },
          );
          const errs = (d.productSet.userErrors ?? []).map((e: { message: string }) => e.message).join("; ");
          if (errs || !d.productSet.product) throw new Error(errs || "Shopify did not create the product.");
          const p = d.productSet.product,
            pv = p.variants.nodes[0];
          v = { variant_id: num(pv.id), inventory_item_id: num(pv.inventoryItem.id) };
          await admin.from("shopify_variants").upsert({
            variant_id: v.variant_id,
            product_id: num(p.id),
            inventory_item_id: v.inventory_item_id,
            product_title: p.title,
            variant_title: "Default Title",
            sku: l.code,
            barcode: l.code,
            vendor: "Used books",
            product_type: "Used book",
            status: "ACTIVE",
            price: l.price,
            tracked: true,
            available: 0,
            on_hand: 0,
            updated_at: new Date().toISOString(),
          });
          if (pos.length) {
            try {
              await gql(
                `mutation($id: ID!, $input: [PublicationInput!]!) { publishablePublish(id: $id, input: $input) { userErrors { message } } }`,
                { id: p.id, input: pos.map(x => ({ publicationId: x.id })) },
              );
            } catch (_) {
              /* still sellable once added to POS by hand */
            }
          }
          made = true;
        }
        variantId = v.variant_id;
        const item = "gid://shopify/InventoryItem/" + v.inventory_item_id;
        const q = await gql(
          `query($id: ID!, $loc: ID!) { inventoryItem(id: $id) { inventoryLevel(locationId: $loc) { quantities(names: ["available"]) { quantity } } } }`,
          { id: item, loc: loc.id },
        );
        before = q.inventoryItem?.inventoryLevel?.quantities?.[0]?.quantity ?? null;
        if (before === null) {
          const a = await gql(
            `mutation($id: ID!, $loc: ID!) { inventoryActivate(inventoryItemId: $id, locationId: $loc) { inventoryLevel { id } userErrors { message } } }`,
            { id: item, loc: loc.id },
          );
          const ae = (a.inventoryActivate.userErrors ?? []).map((e: { message: string }) => e.message).join("; ");
          if (ae) throw new Error(ae);
          before = 0;
        }
        const d = await gql(
          `mutation($input: InventoryAdjustQuantitiesInput!, $key: String!) {
          inventoryAdjustQuantities(input: $input) @idempotent(key: $key) { inventoryAdjustmentGroup { id } userErrors { message } } }`,
          {
            key,
            input: {
              name: "available",
              reason: "received",
              referenceDocumentUri: "downtown-stube://used/" + encodeURIComponent(batch),
              changes: [{ delta: l.qty, inventoryItemId: item, locationId: loc.id, changeFromQuantity: before }],
            },
          },
        );
        note = (d.inventoryAdjustQuantities.userErrors ?? []).map((e: { message: string }) => e.message).join("; ");
        ok = !note;
        if (ok) {
          await admin
            .from("shopify_variants")
            .update({ available: before + l.qty })
            .eq("variant_id", v.variant_id);
          note = (made ? "new in Shopify, " : "") + `${before} → ${before + l.qty}`;
        }
      } catch (e) {
        note = (e as Error).message;
      }
      await admin.from("stock_adds").upsert({
        key,
        item_key: l.code,
        qty: l.qty,
        ref: "Used books",
        variant_id: variantId,
        before_qty: before,
        ok,
        note: (ok ? "" : note).slice(0, 300),
        by_email: who,
      });
      out.push({ code: l.code, qty: l.qty, ok, note });
    }
    await log(
      "used-add",
      out.every(x => x.ok),
      `${out.filter(x => x.ok).length} of ${out.length} used books into ${loc.name}, by ${who}`,
    );
    return json({ location: loc.name, lines: out });
  }

  // ---------- price-tier items for used books with no ISBN ("Used book $4", SKU UT0400), once ----------
  // Not tracked: the sticker says the price, Shopify rings it up, nobody counts $1 paperbacks one by one.
  if (action === "used-tiers") {
    if (who === "timer") return json({ error: "manager-only" }, 403);
    const tiers = (Array.isArray(body.tiers) ? body.tiers : [])
      .map(Number)
      .filter((p: number) => p > 0 && p < 1000)
      .slice(0, 30);
    if (!tiers.length) return json({ error: "nothing-to-add" }, 400);
    let pos: { id: string }[] = [];
    try {
      pos = (
        (await gql(`{ publications(first: 20) { nodes { id name } } }`)).publications.nodes as {
          id: string;
          name: string;
        }[]
      ).filter(x => /point of sale/i.test(x.name));
    } catch (_) {
      /* */
    }
    let made = 0,
      had = 0;
    const errs: string[] = [];
    for (const p of tiers) {
      const code = "UT" + String(Math.round(p * 100)).padStart(4, "0");
      const { data: v } = await admin
        .from("shopify_variants")
        .select("variant_id")
        .eq("sku", code)
        .limit(1)
        .maybeSingle();
      if (v) {
        had++;
        continue;
      }
      try {
        const d = await gql(
          `mutation($input: ProductSetInput!) { productSet(synchronous: true, input: $input) { product { id title variants(first: 1) { nodes { id inventoryItem { id } } } } userErrors { message } } }`,
          {
            input: {
              title: `Used book $${p}`,
              vendor: "Used books",
              productType: "Used book",
              status: "ACTIVE",
              tags: ["used", "price-tier"],
              productOptions: [{ name: "Title", values: [{ name: "Default Title" }] }],
              variants: [
                {
                  optionValues: [{ optionName: "Title", name: "Default Title" }],
                  price: p.toFixed(2),
                  sku: code,
                  barcode: code,
                  inventoryItem: { tracked: false },
                },
              ],
            },
          },
        );
        const e = (d.productSet.userErrors ?? []).map((x: { message: string }) => x.message).join("; ");
        if (e || !d.productSet.product) throw new Error(e || "not created");
        const pr = d.productSet.product,
          pv = pr.variants.nodes[0];
        await admin.from("shopify_variants").upsert({
          variant_id: num(pv.id),
          product_id: num(pr.id),
          inventory_item_id: num(pv.inventoryItem.id),
          product_title: pr.title,
          variant_title: "Default Title",
          sku: code,
          barcode: code,
          vendor: "Used books",
          product_type: "Used book",
          status: "ACTIVE",
          price: p,
          tracked: false,
          updated_at: new Date().toISOString(),
        });
        if (pos.length)
          await gql(
            `mutation($id: ID!, $input: [PublicationInput!]!) { publishablePublish(id: $id, input: $input) { userErrors { message } } }`,
            { id: pr.id, input: pos.map(x => ({ publicationId: x.id })) },
          );
        made++;
      } catch (e) {
        errs.push(code + ": " + (e as Error).message);
      }
    }
    await log(
      "used-tiers",
      !errs.length,
      `${made} made, ${had} already there, by ${who}` + (errs.length ? " · " + errs[0] : ""),
    );
    return json({ made, had, failed: errs.length, error: errs.length && !made ? errs[0] : undefined });
  }

  // ---------- one-off items from "Add a one-off item" (app/oneoff.js), manager or owner ----------
  // body: { action:"oneoff-add", lines:[{code:"Q2612170423", title, price, qty, cost, cat, details, online, weight_lb, photo:"data:image/jpeg;base64,..."}] }
  // weight_lb (optional, the item's own weight, often the photo reader's guess checked by a person) goes on the inventory
  // item, so Shopify can work out shipping rates for the item later.
  // One Shopify product per item: SKU and barcode = the tag code, vendor "One-off items", product type = the kind, count set
  // at the store's location, Point of Sale (and the Online Store when asked). The photo goes up through Shopify's staged
  // upload. A code already in Shopify that this app didn't make comes back as taken, and the app makes a new one.
  // Logged per code in stock_adds, so a second press never makes a second product.
  if (action === "oneoff-add") {
    if (who === "timer") return json({ error: "manager-only" }, 403);
    // deno-lint-ignore no-explicit-any
    const lines = (Array.isArray(body.lines) ? body.lines : [])
      .slice(0, 10)
      .map((l: any) => ({
        code: String(l.code ?? "").toUpperCase(),
        title: String(l.title ?? "")
          .trim()
          .slice(0, 120),
        price: Number(l.price),
        qty: Math.round(Number(l.qty)),
        cost: l.cost == null || l.cost === "" ? null : Number(l.cost),
        cat: String(l.cat ?? "")
          .trim()
          .slice(0, 40),
        details: String(l.details ?? "")
          .trim()
          .slice(0, 1000),
        online: l.online === true,
        weight:
          Number(l.weight_lb) > 0 && Number(l.weight_lb) < 500 ? Math.round(Number(l.weight_lb) * 100) / 100 : null,
        photo:
          typeof l.photo === "string" &&
          /^data:image\/(jpeg|png|webp);base64,/.test(l.photo) &&
          l.photo.length < 3_000_000
            ? l.photo
            : "",
      }))
      .filter(
        (l: { code: string; price: number; qty: number; title: string }) =>
          /^Q\d{10}$/.test(l.code) && l.title && l.price > 0 && l.price < 100000 && l.qty > 0 && l.qty < 1000,
      );
    if (!lines.length) return json({ error: "nothing-to-add" }, 400);
    const locs = await gql(`{ locations(first: 10, includeInactive: false) { nodes { id name } } }`);
    const loc = locs.locations.nodes?.[0];
    if (!loc) return json({ error: "No Shopify location found." }, 409);
    let pubs: { id: string; name: string }[] = [];
    try {
      pubs = (await gql(`{ publications(first: 20) { nodes { id name } } }`)).publications.nodes;
    } catch (_) {
      /* reconnect for channels */
    }
    const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    // a photo from the device -> Shopify's staged upload -> a URL productSet can attach
    async function stage(dataUrl: string, name: string): Promise<string | null> {
      const m = /^data:(image\/[a-z]+);base64,(.*)$/.exec(dataUrl);
      if (!m) return null;
      const bytes = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0));
      const ext = m[1].split("/")[1].replace("jpeg", "jpg");
      const s = await gql(
        `mutation($input: [StagedUploadInput!]!) { stagedUploadsCreate(input: $input) { stagedTargets { url resourceUrl parameters { name value } } userErrors { message } } }`,
        {
          input: [
            {
              resource: "IMAGE",
              filename: `${name}.${ext}`,
              mimeType: m[1],
              httpMethod: "POST",
              fileSize: String(bytes.length),
            },
          ],
        },
      );
      const t = s.stagedUploadsCreate.stagedTargets?.[0];
      if (!t || (s.stagedUploadsCreate.userErrors ?? []).length) return null;
      const form = new FormData();
      for (const p of t.parameters) form.append(p.name, p.value);
      form.append("file", new Blob([bytes], { type: m[1] }), `${name}.${ext}`);
      const up = await fetch(t.url, { method: "POST", body: form });
      return up.ok ? t.resourceUrl : null;
    }
    const out: { code: string; ok: boolean; taken?: boolean; note: string; admin_url?: string }[] = [];
    for (const l of lines) {
      const key = ("oneoff:" + l.code).slice(0, 200);
      const { data: done } = await admin.from("stock_adds").select("ok,variant_id").eq("key", key).maybeSingle();
      if (done?.ok) {
        out.push({ code: l.code, ok: true, note: "already in Shopify" });
        continue;
      }
      const { data: dup } = await admin
        .from("shopify_variants")
        .select("product_id")
        .or(`sku.eq.${l.code},barcode.eq.${l.code}`)
        .limit(1);
      if (dup?.length) {
        out.push({ code: l.code, ok: false, taken: true, note: "code already used in Shopify" });
        continue;
      }
      let ok = false,
        note = "",
        variantId: number | null = null,
        adminUrl = "";
      try {
        let photoNote = "";
        let source: string | null = null;
        if (l.photo) {
          try {
            source = await stage(l.photo, l.code.toLowerCase());
          } catch (_) {
            source = null;
          }
          if (!source) photoNote = ", photo not attached";
        }
        const input: Record<string, unknown> = {
          title: l.title,
          vendor: "One-off items",
          productType: l.cat || "Other",
          status: "ACTIVE",
          descriptionHtml: l.details ? `<p>${esc(l.details).replace(/\n+/g, "</p><p>")}</p>` : "",
          tags: ["one-off", ...(l.cat ? ["kind:" + l.cat.toLowerCase()] : [])],
          productOptions: [{ name: "Title", values: [{ name: "Default Title" }] }],
          variants: [
            {
              optionValues: [{ optionName: "Title", name: "Default Title" }],
              price: l.price.toFixed(2),
              sku: l.code,
              barcode: l.code,
              inventoryPolicy: "DENY",
              inventoryItem: {
                tracked: true,
                requiresShipping: true,
                ...(l.cost != null && l.cost >= 0 && l.cost < 100000 ? { cost: l.cost.toFixed(2) } : {}),
                ...(l.weight ? { measurement: { weight: { unit: "POUNDS", value: l.weight } } } : {}),
              },
              inventoryQuantities: [{ locationId: loc.id, name: "available", quantity: l.qty }],
            },
          ],
        };
        if (source) input.files = [{ originalSource: source, contentType: "IMAGE", alt: l.title.slice(0, 200) }];
        const d = await gql(
          `mutation($input: ProductSetInput!) { productSet(synchronous: true, input: $input) {
          product { id title variants(first: 1) { nodes { id inventoryItem { id } } } } userErrors { message } } }`,
          { input },
        );
        const errs = (d.productSet.userErrors ?? []).map((e: { message: string }) => e.message).join("; ");
        if (errs || !d.productSet.product) throw new Error(errs || "Shopify did not create the product.");
        const p = d.productSet.product,
          pv = p.variants.nodes[0];
        variantId = num(pv.id);
        await admin.from("shopify_variants").upsert({
          variant_id: variantId,
          product_id: num(p.id),
          inventory_item_id: num(pv.inventoryItem.id),
          product_title: p.title,
          variant_title: "Default Title",
          sku: l.code,
          barcode: l.code,
          vendor: "One-off items",
          product_type: l.cat || "Other",
          status: "ACTIVE",
          price: l.price,
          tracked: true,
          available: l.qty,
          on_hand: l.qty,
          updated_at: new Date().toISOString(),
        });
        if (l.cost != null)
          await admin.from("shopify_costs").upsert({
            inventory_item_id: num(pv.inventoryItem.id),
            cost: l.cost,
            updated_at: new Date().toISOString(),
          });
        const want = pubs.filter(x => /point of sale/i.test(x.name) || (l.online && /online store/i.test(x.name)));
        let chan = "";
        if (want.length) {
          try {
            const r = await gql(
              `mutation($id: ID!, $input: [PublicationInput!]!) { publishablePublish(id: $id, input: $input) { userErrors { message } } }`,
              { id: p.id, input: want.map(x => ({ publicationId: x.id })) },
            );
            if ((r.publishablePublish.userErrors ?? []).length)
              chan = ", not on Point of Sale yet (add it there by hand)";
          } catch (_) {
            chan = ", not on Point of Sale yet (connect Shopify again to allow it)";
          }
        } else chan = ", not on Point of Sale yet (connect Shopify again to allow it)";
        adminUrl = `https://${conn.shop}/admin/products/${num(p.id)}`;
        ok = true;
        note = `${l.qty} at ${loc.name}` + photoNote + chan;
      } catch (e) {
        note = (e as Error).message;
      }
      await admin.from("stock_adds").upsert({
        key,
        item_key: l.code,
        qty: l.qty,
        ref: "One-off items",
        variant_id: variantId,
        before_qty: 0,
        ok,
        note: (ok ? "" : note).slice(0, 300),
        by_email: who,
      });
      out.push({ code: l.code, ok, note, ...(adminUrl ? { admin_url: adminUrl } : {}) });
    }
    await log(
      "oneoff-add",
      out.every(x => x.ok),
      `${out.filter(x => x.ok).length} of ${out.length} one-off items into ${loc.name}, by ${who}`,
    );
    return json({ location: loc.name, lines: out });
  }

  // ---------- an old or rare book from Book Intake (app/intake.js), OWNER ONLY, always as a DRAFT ----------
  // body: { action:"intake-draft", book:{ code:"BK-0042", title, html, type, tags[], handle, price, cost, weight, qty, isbn,
  //         photos:[{ path:"photos/<id>/<slot>.jpg", alt }] } }
  // Christian's rule: a book from Book Intake is created as a DRAFT, never live; he sets it Active in Shopify himself.
  // Photos come from the private book-intake bucket through 15-minute signed links that Shopify copies.
  // The BK number is the SKU, so a second press finds the first product instead of making another one.
  if (action === "intake-draft") {
    if (role !== "owner") return json({ error: "owner-only" }, 403);
    // deno-lint-ignore no-explicit-any
    const b: any = body.book ?? {};
    const code = String(b.code ?? "").toUpperCase();
    const price = Number(b.price),
      cost = b.cost == null || b.cost === "" ? null : Number(b.cost),
      qty = Math.max(1, Math.min(50, Math.round(Number(b.qty) || 1)));
    const title = String(b.title ?? "")
      .trim()
      .slice(0, 255);
    if (!/^BK-\d{1,6}$/.test(code) || !title) return json({ error: "The book needs a title and its BK number." }, 400);
    if (!(price > 0 && price < 1000000)) return json({ error: "Set a final price first." }, 400);
    if (cost != null && !(cost >= 0 && cost < 1000000)) return json({ error: "Cost must be a number." }, 400);
    const { data: dup } = await admin
      .from("shopify_variants")
      .select("product_id,product_title")
      .eq("sku", code)
      .limit(1);
    if (dup?.length)
      return json({
        already: true,
        product_id: dup[0].product_id,
        admin_url: `https://${conn.shop}/admin/products/${dup[0].product_id}`,
      });
    // deno-lint-ignore no-explicit-any
    const paths = (Array.isArray(b.photos) ? b.photos : [])
      .slice(0, 20)
      .filter((p: any) => /^photos\/[A-Za-z0-9_-]{1,40}\/[A-Za-z0-9._-]{1,80}$/.test(String(p?.path ?? "")));
    const files: { originalSource: string; contentType: string; alt: string }[] = [];
    for (const p of paths) {
      const { data: su } = await admin.storage.from("book-intake").createSignedUrl(String(p.path), 900);
      if (su?.signedUrl)
        files.push({ originalSource: su.signedUrl, contentType: "IMAGE", alt: String(p.alt ?? title).slice(0, 250) });
    }
    const isbn = String(b.isbn ?? "").replace(/[^0-9X]/gi, "");
    const tags = (Array.isArray(b.tags) ? b.tags : [])
      .map((t: unknown) => String(t).replace(/,/g, "").trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 40);
    const weight = Number(b.weight);
    const locs = await gql(`{ locations(first: 10, includeInactive: false) { nodes { id name } } }`);
    const loc = locs.locations.nodes?.[0];
    const variant: Record<string, unknown> = {
      optionValues: [{ optionName: "Title", name: "Default Title" }],
      price: price.toFixed(2),
      sku: code,
      inventoryPolicy: "DENY",
      ...(/^\d{10}(\d{3})?$|^\d{9}X$/.test(isbn) ? { barcode: isbn } : {}),
      inventoryItem: {
        tracked: true,
        requiresShipping: true,
        ...(cost != null ? { cost: cost.toFixed(2) } : {}),
        ...(weight > 0 && weight < 100000 ? { measurement: { weight: { value: weight, unit: "GRAMS" } } } : {}),
      },
      ...(loc ? { inventoryQuantities: [{ locationId: loc.id, name: "available", quantity: qty }] } : {}),
    };
    const input: Record<string, unknown> = {
      title,
      descriptionHtml: String(b.html ?? "").slice(0, 20000),
      vendor:
        String(b.vendor ?? "")
          .trim()
          .slice(0, 255) || "Bookstore",
      productType: String(b.type ?? "Books").slice(0, 255),
      tags,
      status: "DRAFT",
      ...(b.handle
        ? {
            handle: String(b.handle)
              .replace(/[^a-z0-9-]/g, "")
              .slice(0, 200),
          }
        : {}),
      productOptions: [{ name: "Title", values: [{ name: "Default Title" }] }],
      variants: [variant],
      ...(files.length ? { files } : {}),
    };
    let made;
    try {
      const d = await gql(
        `mutation($input: ProductSetInput!) { productSet(synchronous: true, input: $input) {
        product { id title status variants(first: 1) { nodes { id inventoryItem { id } } } } userErrors { field message } } }`,
        { input },
      );
      const errs = (d.productSet.userErrors ?? []).map((e: { message: string }) => e.message).join("; ");
      if (errs || !d.productSet.product) throw new Error(errs || "Shopify did not create the product.");
      made = d.productSet.product;
    } catch (e) {
      await log("intake-draft", false, `${code}: ${(e as Error).message}`);
      return json({ error: (e as Error).message }, 502);
    }
    const v = made.variants.nodes[0];
    await admin.from("shopify_variants").upsert({
      variant_id: num(v.id),
      product_id: num(made.id),
      inventory_item_id: num(v.inventoryItem.id),
      product_title: made.title,
      variant_title: "Default Title",
      sku: code,
      barcode: isbn || null,
      vendor: input.vendor,
      product_type: input.productType,
      status: made.status,
      price,
      tracked: true,
      available: qty,
      on_hand: qty,
      updated_at: new Date().toISOString(),
    });
    if (cost != null)
      await admin
        .from("shopify_costs")
        .upsert({ inventory_item_id: num(v.inventoryItem.id), cost, updated_at: new Date().toISOString() });
    await log("intake-draft", true, `Draft ${made.title} (${code}), ${files.length} photo(s), by ${who}`);
    return json({
      product_id: num(made.id),
      admin_url: `https://${conn.shop}/admin/products/${num(made.id)}`,
      photos: files.length,
    });
  }

  // ---------- create a product from a catalog title (manager or owner) ----------
  // The title must already be in catalog_titles (Title search). One variant: ISBN as barcode, price, cost, tracked stock
  // at 0 (Receiving or Shopify adds the copies). Publishes to Point of Sale, and to the Online Store unless pos_only.
  if (action === "create") {
    if (who === "timer") return json({ error: "manager-only" }, 403);
    const key = String(body.item_key ?? "");
    const { data: t } = await admin.from("catalog_titles").select("*").eq("item_key", key).maybeSingle();
    if (!t) return json({ error: "That title is not in the catalog." }, 404);
    const isbn = t.isbn13 as string | null;
    const sku = isbn ?? key.replace(/^sku:/, "");
    const { data: dup } = await admin
      .from("shopify_variants")
      .select("product_id,product_title")
      .or(isbn ? `barcode.eq.${isbn},sku.eq.${isbn}` : `sku.eq.${sku}`)
      .limit(1);
    if (dup?.length)
      return json({ error: `Already in Shopify as "${dup[0].product_title}".`, product_id: dup[0].product_id }, 409);
    const price = Number(body.price),
      cost = body.cost == null || body.cost === "" ? null : Number(body.cost);
    if (!(price > 0 && price < 10000)) return json({ error: "Enter a shelf price." }, 400);
    if (cost != null && !(cost >= 0 && cost < 10000)) return json({ error: "Cost must be a number." }, 400);
    const vendor =
      String(body.vendor || t.publisher || t.imprint || "")
        .trim()
        .slice(0, 255) || "Unknown";
    const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const lines = [
      t.contributors ? `By ${t.contributors}` : "",
      [t.imprint || t.publisher, t.format, t.pub_date ? String(t.pub_date).slice(0, 4) : ""]
        .filter(Boolean)
        .join(" · "),
      t.series ? `Series: ${t.series}` : "",
      t.pages ? `${t.pages} pages` : "",
    ].filter(Boolean);
    const html =
      (t.description ? `<p>${esc(String(t.description)).replace(/\n+/g, "</p><p>")}</p>` : "") +
      (lines.length ? `<p>${lines.map(esc).join("<br>")}</p>` : "");
    const cover =
      t.cover_url && /^https:\/\//.test(t.cover_url)
        ? t.cover_url
        : isbn
          ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`
          : null;
    const tags = [
      t.product_class,
      t.format,
      t.series ? "series:" + t.series : null,
      body.special_order ? "special order" : null,
    ]
      .filter(Boolean)
      .map(x => String(x).slice(0, 40));
    const input: Record<string, unknown> = {
      title: (t.title + (t.subtitle ? ": " + t.subtitle : "")).slice(0, 255),
      descriptionHtml: html,
      vendor,
      productType: String(t.product_class || t.format || "Book").slice(0, 255),
      status: body.status === "DRAFT" ? "DRAFT" : "ACTIVE",
      tags,
      productOptions: [{ name: "Title", values: [{ name: "Default Title" }] }],
      variants: [
        {
          optionValues: [{ optionName: "Title", name: "Default Title" }],
          price: price.toFixed(2),
          sku,
          ...(isbn ? { barcode: isbn } : {}),
          inventoryItem: { tracked: true, requiresShipping: true, ...(cost != null ? { cost: cost.toFixed(2) } : {}) },
        },
      ],
    };
    if (cover) input.files = [{ originalSource: cover, contentType: "IMAGE", alt: String(t.title).slice(0, 200) }];
    let made;
    try {
      const d = await gql(
        `mutation($input: ProductSetInput!) { productSet(synchronous: true, input: $input) {
        product { id title status variants(first: 1) { nodes { id inventoryItem { id } } } } userErrors { field message } } }`,
        { input },
      );
      const errs = (d.productSet.userErrors ?? []).map((e: { message: string }) => e.message).join("; ");
      if (errs || !d.productSet.product) throw new Error(errs || "Shopify did not create the product.");
      made = d.productSet.product;
    } catch (e) {
      await log("create", false, `${key}: ${(e as Error).message}`);
      return json({ error: (e as Error).message }, 502);
    }
    const variant = made.variants.nodes[0];
    const row = {
      variant_id: num(variant.id),
      product_id: num(made.id),
      inventory_item_id: num(variant.inventoryItem.id),
      product_title: made.title,
      variant_title: "Default Title",
      sku,
      barcode: isbn,
      vendor,
      product_type: input.productType,
      status: made.status,
      price,
      tracked: true,
      available: 0,
      on_hand: 0,
      updated_at: new Date().toISOString(),
    };
    await admin.from("shopify_variants").upsert(row);
    if (cost != null)
      await admin
        .from("shopify_costs")
        .upsert({ inventory_item_id: row.inventory_item_id, cost, updated_at: new Date().toISOString() });
    if (body.vendor_id)
      await admin
        .from("vendor_aliases")
        .upsert(
          { shopify_vendor: vendor, vendor_id: String(body.vendor_id) },
          { onConflict: "shopify_vendor", ignoreDuplicates: true },
        );
    // sales channels: needs the read/write_publications permission (added Nov 2026; reconnect Shopify once if missing)
    let channels = "";
    try {
      const p = await gql(`{ publications(first: 20) { nodes { id name } } }`);
      const want = (p.publications.nodes as { id: string; name: string }[]).filter(
        x => /point of sale/i.test(x.name) || (!body.pos_only && /online store/i.test(x.name)),
      );
      if (want.length) {
        const r = await gql(
          `mutation($id: ID!, $input: [PublicationInput!]!) { publishablePublish(id: $id, input: $input) { userErrors { message } } }`,
          { id: made.id, input: want.map(x => ({ publicationId: x.id })) },
        );
        const pe = (r.publishablePublish.userErrors ?? []).map((e: { message: string }) => e.message).join("; ");
        channels = pe ? "not added to sales channels: " + pe : "on " + want.map(x => x.name).join(" and ");
      }
    } catch (_) {
      channels = "not added to sales channels (connect Shopify again to allow it)";
    }
    await log("create", true, `Created ${made.title} (${sku}) by ${who}; ${channels}`);
    return json({
      created: true,
      product_id: row.product_id,
      variant_id: row.variant_id,
      admin_url: `https://${conn.shop}/admin/products/${row.product_id}`,
      channels,
    });
  }

  // ---------- sync ----------
  const notes: string[] = [];
  let ok = true,
    more = false,
    loaded = 0;
  if (action === "products") {
    // the Shopify screen asks for the next pages while someone watches; the timer does the same when nobody does
    try {
      if (String(conn.bulk_id ?? "").startsWith(PAGE)) await loadPages(35000);
    } catch (e) {
      ok = false;
      notes.push((e as Error).message);
    }
    if (!ok || !more) await log("sync", ok, notes.join(" · ") || "Products are up to date");
    return json({ ok, notes, more, loaded });
  }
  try {
    // 1. products and stock through a bulk export (not for the Checkout screen's quick "orders" run)
    if (action === "orders") {
      /* sales only */
    } else if (String(conn.bulk_id ?? "").startsWith(PAGE)) {
      /* loading page by page: step 5 carries on after the sales are in */
    } else if (conn.bulk_id) {
      const d = await gql(
        `query($id: ID!) { node(id: $id) { ... on BulkOperation { status url errorCode objectCount } } }`,
        { id: conn.bulk_id },
      );
      const b = d.node;
      if (b?.status === "COMPLETED") {
        const n = b.url ? await ingest(b.url) : 0;
        await admin.from("shopify_conn").update({ bulk_id: null, full_at: new Date().toISOString() }).eq("id", 1);
        notes.push(`${n} products and stock updated`);
        await onlineAfterProducts();
      } else if (!b || ["FAILED", "CANCELED", "EXPIRED"].includes(b.status)) {
        await admin.from("shopify_conn").update({ bulk_id: null }).eq("id", 1);
        notes.push("Product export " + (b?.status ?? "missing") + (b?.errorCode ? " (" + b.errorCode + ")" : ""));
        ok = false;
      } else notes.push("Product export still running");
    } else if (!conn.full_at || Date.now() - new Date(conn.full_at).getTime() > 55 * 60 * 1000 || action === "full") {
      // deno-lint-ignore no-explicit-any
      let r: any = null;
      try {
        const d = await gql(
          `mutation($q: String!) { bulkOperationRunQuery(query: $q) { bulkOperation { id status } userErrors { message } } }`,
          { q: bulkQuery(await onlinePub()) },
        );
        r = d.bulkOperationRunQuery;
      } catch (e) {
        if (!/access denied|bulk (queries|operations)/i.test((e as Error).message)) throw e;
      }
      const start = r?.bulkOperation?.id ?? PAGE;
      if (r?.userErrors?.length) {
        notes.push("Export not started: " + r.userErrors.map((e: { message: string }) => e.message).join("; "));
        ok = false;
      } else {
        const at = new Date().toISOString();
        await admin.from("shopify_conn").update({ bulk_id: start, bulk_started: at }).eq("id", 1);
        conn.bulk_id = start;
        conn.bulk_started = at;
        if (start !== PAGE) notes.push("Product export started");
      }
    }

    // 2. sales since the last run
    // Receipts (checkout.sql) start empty: the first run after it goes back 59 days once to fill them in.
    const back59 = new Date(Date.now() - 59 * 864e5).toISOString();
    const receiptsOn = "checkout_from" in conn,
      backfill = receiptsOn && !conn.checkout_from;
    const since = backfill ? back59 : (conn.orders_at ?? back59);
    let after: string | null = null,
      pages = 0,
      lines = 0,
      receipts = 0,
      newest = since,
      rewarded = 0,
      paidOrders = 0,
      rewardsOn = true;
    let withCustomer = /read_customers/.test(conn.scope ?? ""),
      custIdOn = true;
    const t0 = Date.now();
    do {
      // deno-lint-ignore no-explicit-any
      let d: any;
      try {
        d = await gql(ORDERS(withCustomer), { q: `updated_at:>'${since}'`, after });
      } catch (e) {
        // customer names need Shopify's protected-data approval; carry on without them
        if (!withCustomer || !/customer|email|phone|access denied/i.test((e as Error).message)) throw e;
        withCustomer = false;
        d = await gql(ORDERS(false), { q: `updated_at:>'${since}'`, after });
      }
      const tz = d.shop.ianaTimezone || "America/Chicago";
      const dayOf = (iso: string) =>
        new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(
          new Date(iso),
        );
      const rows = [],
        orders = [],
        earn = [];
      const amt = (x: { shopMoney?: { amount?: string } } | null | undefined) => Number(x?.shopMoney?.amount ?? 0);
      for (const e of d.orders.edges) {
        const o = e.node;
        // store rewards (rewards.sql): who bought it and the net after discounts and refunds, before tax
        earn.push({
          order_id: num(o.id),
          order_name: o.name,
          at: o.createdAt,
          email: o.email ?? "",
          phone: o.phone ?? "",
          customer_id: num(o.customer?.id),
          net: Number(o.currentSubtotalPriceSet?.shopMoney?.amount ?? 0),
          cancelled: !!o.cancelledAt,
          used_codes: o.discountCodes ?? [],
        });
        const cash = (o.paymentGatewayNames ?? []).some((g: string) => /cash/i.test(g));
        if (o.updatedAt > newest) newest = o.updatedAt;
        // how it was paid: sales and captures in, change given and refunds out
        const pay: Record<string, number> = {};
        for (const t of o.transactions ?? []) {
          if (t.status !== "SUCCESS") continue;
          const sign =
            t.kind === "SALE" || t.kind === "CAPTURE" ? 1 : t.kind === "CHANGE" || t.kind === "REFUND" ? -1 : 0;
          if (!sign) continue;
          const k = payName(t);
          pay[k] = Math.round(((pay[k] ?? 0) + sign * amt(t.amountSet)) * 100) / 100;
        }
        orders.push({
          order_id: num(o.id),
          name: o.name,
          day: dayOf(o.createdAt),
          at: o.createdAt,
          updated_at: o.updatedAt,
          source: o.sourceName ?? "",
          location: o.retailLocation?.name ?? null,
          customer: o.customer?.displayName ?? null,
          ...(custIdOn ? { customer_id: num(o.customer?.id) } : {}),
          items: o.currentSubtotalLineItemsQuantity ?? 0,
          sales: amt(o.currentSubtotalPriceSet),
          discounts: amt(o.currentTotalDiscountsSet),
          tax: amt(o.currentTotalTaxSet),
          tips: amt(o.totalTipReceivedSet),
          shipping: amt(o.currentShippingPriceSet),
          total: amt(o.currentTotalPriceSet),
          refunded: amt(o.totalRefundedSet),
          status: o.displayFinancialStatus ?? null,
          cancelled: !!o.cancelledAt,
          codes: o.discountCodes ?? [],
          payments: Object.entries(pay)
            .filter(([, a]) => a !== 0)
            .map(([method, amount]) => ({ method, amount })),
        });
        for (const le of o.lineItems.edges) {
          const l = le.node,
            qty = l.currentQuantity ?? 0;
          const gross = Number(l.originalTotalSet?.shopMoney?.amount ?? 0),
            net = Number(l.discountedTotalSet?.shopMoney?.amount ?? 0);
          rows.push({
            line_id: num(l.id),
            order_id: num(o.id),
            order_name: o.name,
            day: dayOf(o.createdAt),
            at: o.createdAt,
            variant_id: num(l.variant?.id),
            title: l.title,
            qty,
            gross: qty ? gross : 0,
            net: qty ? net : 0,
            source: o.sourceName ?? "",
            cash,
            cancelled: !!o.cancelledAt,
          });
        }
      }
      if (rows.length) {
        const { error } = await admin.from("shopify_order_lines").upsert(rows);
        if (error) throw new Error(error.message);
      }
      paidOrders += await markPaid(d.orders.edges.map((e: { node: unknown }) => e.node));
      if (orders.length && receiptsOn) {
        let { error } = await admin.from("shopify_orders").upsert(orders);
        // customer_id comes with customers.sql; before that has run, save the receipts without it
        if (error && /customer_id/.test(error.message)) {
          custIdOn = false;
          orders.forEach(x => delete (x as Record<string, unknown>).customer_id);
          ({ error } = await admin.from("shopify_orders").upsert(orders));
        }
        if (error) throw new Error(error.message);
      }
      if (earn.length && rewardsOn) {
        const { data: n, error } = await admin.rpc("rewards_earn", { orders: earn });
        if (error) {
          rewardsOn = false;
          if (!/rewards_earn/.test(error.message)) notes.push("Rewards: " + error.message);
        } else rewarded += n ?? 0;
      }
      lines += rows.length;
      receipts += orders.length;
      pages++;
      after = d.orders.pageInfo.hasNextPage ? d.orders.pageInfo.endCursor : null;
    } while (after && pages < 150 && Date.now() - t0 < 60000);
    // orders come oldest change first, so "newest" is where the next run picks up, even mid-backfill
    await admin
      .from("shopify_conn")
      .update(backfill ? { orders_at: newest, checkout_from: back59 } : { orders_at: newest })
      .eq("id", 1);
    notes.push(
      `${lines} sales lines` +
        (receiptsOn ? `, ${receipts} receipts` : "") +
        (after ? " (more next run)" : "") +
        (rewarded ? `, ${rewarded} rewards orders` : "") +
        (paidOrders ? `, ${paidOrders} customer orders paid` : ""),
    );

    // 3. Shopify Capital repayments out of Shopify Payments (needs the payments scopes; reconnect to grant them).
    //    Stored in shopify_capital_txns; books_capital_from_shopify() adds new ones to the owner's loan records.
    if (action !== "orders" && /read_shopify_payments/.test(conn.scope ?? "")) {
      try {
        const csince = conn.capital_at ?? "2025-01-01T00:00:00Z";
        let cafter: string | null = null,
          cpages = 0,
          cn = 0,
          cnewest = csince;
        do {
          const d = await gql(
            `query($q: String, $after: String) { shopifyPaymentsAccount { balanceTransactions(first: 100, after: $after, query: $q, hideTransfers: true, sortKey: PROCESSED_AT) {
            pageInfo { hasNextPage endCursor } nodes { id type test transactionDate amount { amount } } } } }`,
            { q: `processed_at:>'${csince}'`, after: cafter },
          );
          const bt = d.shopifyPaymentsAccount?.balanceTransactions;
          if (!bt) break;
          const rows = [];
          for (const t of bt.nodes) {
            if (t.transactionDate > cnewest) cnewest = t.transactionDate;
            if (t.test || !String(t.type).startsWith("LENDING_CAPITAL")) continue;
            rows.push({ id: num(t.id), at: t.transactionDate, type: t.type, amount: Number(t.amount?.amount ?? 0) });
          }
          if (rows.length) {
            const { error } = await admin.from("shopify_capital_txns").upsert(rows);
            if (error) throw new Error(error.message);
          }
          cn += rows.length;
          cpages++;
          cafter = bt.pageInfo.hasNextPage ? bt.pageInfo.endCursor : null;
        } while (cafter && cpages < 20);
        await admin.from("shopify_conn").update({ capital_at: cnewest }).eq("id", 1);
        const { data: added } = await admin.rpc("books_capital_from_shopify");
        notes.push(`${cn} Capital repayments` + (added ? `, ${added} added to Loans` : ""));
      } catch (e) {
        notes.push("Capital: " + (e as Error).message);
      }
    }

    // 4. Customers (customers.sql): Shopify's customer list for the customer memory screen. Name, email, phone, tags,
    //    order count and total spent; never Shopify's customer note. Needs read_customers + protected customer data.
    if (action !== "orders" && /read_customers/.test(conn.scope ?? "")) {
      try {
        const csince = conn.customers_at ?? "2000-01-01T00:00:00Z";
        let cafter: string | null = null,
          cpages = 0,
          cn = 0,
          cnewest = csince;
        do {
          const d = await gql(
            `query($q: String, $after: String) { customers(first: 100, after: $after, query: $q, sortKey: UPDATED_AT) {
            pageInfo { hasNextPage endCursor } nodes { id displayName firstName lastName tags numberOfOrders amountSpent { amount } createdAt updatedAt
            defaultEmailAddress { emailAddress } defaultPhoneNumber { phoneNumber } } } }`,
            { q: `updated_at:>'${csince}'`, after: cafter },
          );
          const cs = d.customers;
          if (!cs) break;
          // deno-lint-ignore no-explicit-any
          const rows = cs.nodes.map((c: any) => {
            if (c.updatedAt > cnewest) cnewest = c.updatedAt;
            return {
              id: num(c.id),
              name: c.displayName ?? null,
              first_name: c.firstName ?? null,
              last_name: c.lastName ?? null,
              email: c.defaultEmailAddress?.emailAddress ?? null,
              phone: c.defaultPhoneNumber?.phoneNumber ?? null,
              tags: c.tags ?? [],
              orders: Number(c.numberOfOrders ?? 0),
              spent: Number(c.amountSpent?.amount ?? 0),
              created_at: c.createdAt,
              updated_at: c.updatedAt,
            };
          });
          if (rows.length) {
            const { error } = await admin.from("shopify_customers").upsert(rows);
            if (error) throw new Error(error.message);
          }
          cn += rows.length;
          cpages++;
          cafter = cs.pageInfo.hasNextPage ? cs.pageInfo.endCursor : null;
        } while (cafter && cpages < 30);
        await admin.from("shopify_conn").update({ customers_at: cnewest }).eq("id", 1);
        if (cn) notes.push(`${cn} customers`);
      } catch (e) {
        notes.push("Customers: " + (e as Error).message);
      }
    }

    // 5. products page by page, with the time that is left (the whole run has to end within 150 seconds)
    if (action !== "orders" && String(conn.bulk_id ?? "").startsWith(PAGE))
      await loadPages(who === "timer" ? Math.max(10000, 110000 - (Date.now() - began)) : 30000);
  } catch (e) {
    ok = false;
    notes.push((e as Error).message);
  }
  await log(action === "tick" ? "auto" : "sync", ok, notes.join(" · "));
  return json({ ok, notes, more, loaded });

  // Rules on "Run on its own": switch the Online Store to match, right after the products are fresh.
  async function onlineAfterProducts() {
    const { data: rules } = await admin.from("online_rules").select("enabled,auto").eq("id", 1).maybeSingle();
    const pub = rules?.enabled && rules?.auto ? await onlinePub() : null;
    if (!pub) return;
    const r = await applyOnline(pub, "rules (on its own)", 45000);
    notes.push(
      `Online store: ${r.shown} shown, ${r.hidden} hidden` +
        (r.failed ? `, ${r.failed} failed` : "") +
        (r.left ? `, ${r.left} next run` : ""),
    );
  }

  // Loads products and stock one page after another until done or out of time, saving its place after every page.
  // Each save only lands if nobody else moved the place first, so the timer and an open screen never undo each other.
  async function loadPages(budget: number) {
    const t0 = Date.now(),
      since = conn.bulk_started ?? new Date().toISOString();
    const pub = await onlinePub();
    let levels = 10;
    try {
      const l = await gql(`{ locations(first: 100) { nodes { id } } }`);
      levels = Math.max(1, l.locations.nodes.length);
    } catch {
      /* 10 places is plenty for a small store */
    }
    // Shopify refuses a page that could cost over 1,000 points; this stays under, and halves if Shopify disagrees
    let size = Math.max(1, Math.min(100, Math.floor(900 / (9 + 4 * levels)))),
      place = String(conn.bulk_id),
      done = false;
    more = true;
    while (!done && Date.now() - t0 < budget) {
      // deno-lint-ignore no-explicit-any
      let page: any;
      try {
        page = (await gql(pageQuery(pub, levels), { n: size, after: place.slice(PAGE.length) || null }))
          .productVariants;
      } catch (e) {
        const m = (e as Error).message;
        if (/throttled/i.test(m)) break; // Shopify wants a rest: carry on next run
        if (/cost/i.test(m) && size > 1) {
          size = Math.floor(size / 2);
          continue;
        }
        // a saved place Shopify no longer knows: start over next time
        if (/cursor/i.test(m)) await admin.from("shopify_conn").update({ bulk_id: null }).eq("bulk_id", place);
        throw e;
      }
      const vars = [],
        costs = new Map<number, number | null>();
      for (const o of page.nodes) {
        const v = variantRow(o),
          lv = o.inventoryItem?.inventoryLevels;
        if (lv?.pageInfo?.hasNextPage)
          throw new Error("This store keeps stock in more places than the app can add up.");
        for (const l of lv?.nodes ?? []) addStock(v, l.quantities);
        vars.push(v);
        if (v.inventory_item_id) costs.set(v.inventory_item_id, costOf(o));
      }
      await saveProducts(vars, costs);
      done = !page.pageInfo.hasNextPage;
      const next = done ? null : PAGE + page.pageInfo.endCursor;
      const { data: moved, error } = await admin
        .from("shopify_conn")
        .update(done ? { bulk_id: null, full_at: new Date().toISOString() } : { bulk_id: next })
        .eq("id", 1)
        .eq("bulk_id", place)
        .select("id");
      if (error) throw new Error(error.message);
      if (!moved?.length) {
        done = false;
        break; // another run is on it
      }
      if (next) place = next;
    }
    const { count } = await admin
      .from("shopify_variants")
      .select("variant_id", { count: "exact", head: true })
      .gte("updated_at", since);
    loaded = count ?? 0;
    if (!done) {
      notes.push(`${loaded} products loaded so far, the rest are on their way`);
      return;
    }
    more = false;
    // variants deleted in Shopify were not on any page
    if (loaded > 100) await admin.from("shopify_variants").delete().lt("updated_at", since);
    notes.push(`${loaded} products and stock updated`);
    await onlineAfterProducts();
  }

  // The Online Store channel's publication id, looked up once (needs the read_publications permission).
  async function onlinePub(): Promise<string | null> {
    if (conn.online_pub_id) return conn.online_pub_id;
    if (!/read_publications/.test(conn.scope ?? "")) return null;
    try {
      const d = await gql(`{ publications(first: 30) { nodes { id name } } }`);
      const p = (d.publications.nodes ?? []).find((x: { name: string }) => /^online store$/i.test(x.name));
      if (!p) return null;
      conn.online_pub_id = p.id;
      await admin.from("shopify_conn").update({ online_pub_id: p.id }).eq("id", 1);
      return p.id;
    } catch {
      return null;
    }
  }

  // Switches products on or off for the Online Store where Shopify differs from the rules. Stops after per_run
  // changes or the time budget (ms; 0 = 60 s), and records each one so the owner can undo it.
  async function applyOnline(pub: string, by: string, budget: number) {
    const t0 = Date.now(),
      limit = budget || 60000;
    const { data: rules } = await admin.from("online_rules").select("per_run").eq("id", 1).maybeSingle();
    const { data: rows, error } = await admin.rpc("online_plan_rows");
    if (error) throw new Error(error.message);
    // deno-lint-ignore no-explicit-any
    const todo = (rows ?? []).filter((r: any) => r.online !== null && r.want !== r.online);
    // hide first: those are the ones customers could wrongly order
    // deno-lint-ignore no-explicit-any
    todo.sort((a: any, b: any) => Number(a.want) - Number(b.want));
    let shown = 0,
      hidden = 0,
      failed = 0,
      i = 0;
    for (; i < todo.length && i < (rules?.per_run ?? 300) && Date.now() - t0 < limit; i++) {
      const r = todo[i],
        gid = "gid://shopify/Product/" + r.product_id;
      let err = "";
      try {
        const d = await gql(r.want ? PUBLISH : UNPUBLISH, { id: gid, pub });
        err = (d[r.want ? "publishablePublish" : "publishableUnpublish"].userErrors ?? [])
          .map((x: { message: string }) => x.message)
          .join("; ");
      } catch (e) {
        err = (e as Error).message;
      }
      if (!err) {
        await admin.from("shopify_variants").update({ online: r.want }).eq("product_id", r.product_id);
        if (r.want) shown++;
        else hidden++;
      } else failed++;
      await admin.from("online_changes").insert({
        product_id: r.product_id,
        title: r.title,
        action: r.want ? "show" : "hide",
        reason: r.reason,
        status: err ? "failed" : "applied",
        error: err ? err.slice(0, 300) : null,
        by_whom: by,
      });
    }
    await log(
      "online",
      failed === 0,
      `${shown} shown, ${hidden} hidden, ${failed} failed, ${todo.length - i} left, by ${by}`,
    );
    return { shown, hidden, failed, left: todo.length - i };
  }

  // one Shopify variant as a row of the app's copy; the stock is added up by addStock
  // deno-lint-ignore no-explicit-any
  function variantRow(o: any) {
    const ii = o.inventoryItem ?? {};
    return {
      variant_id: num(o.id),
      product_id: num(o.product?.id),
      inventory_item_id: num(ii.id),
      product_title: o.product?.title ?? "",
      variant_title: o.title ?? "",
      sku: (o.sku ?? "").replace(/^'/, ""),
      barcode: o.barcode ?? "",
      vendor: o.product?.vendor ?? "",
      product_type: o.product?.productType ?? "",
      status: o.product?.status ?? "",
      price: o.price == null ? null : Number(o.price),
      tracked: !!ii.tracked,
      available: 0,
      on_hand: 0,
      updated_at: new Date().toISOString(),
      tags: (o.product?.tags ?? []).join(", "),
      category: o.product?.category?.fullName ?? "",
      has_photo: !!o.product?.featuredMedia?.id,
      online: typeof o.product?.publishedOnPublication === "boolean" ? o.product.publishedOnPublication : null,
    };
  }
  // deno-lint-ignore no-explicit-any
  function costOf(o: any): number | null {
    const c = o.inventoryItem?.unitCost?.amount;
    return c == null ? null : Number(c);
  }
  function addStock(
    v: { available: number; on_hand: number },
    quantities: { name: string; quantity: number | null }[] | null | undefined,
  ) {
    for (const q of quantities ?? []) {
      if (q.name === "available") v.available += q.quantity ?? 0;
      if (q.name === "on_hand") v.on_hand += q.quantity ?? 0;
    }
  }
  // deno-lint-ignore no-explicit-any
  async function saveProducts(all: any[], costs: Map<number, number | null>) {
    for (let i = 0; i < all.length; i += 1000) {
      const { error } = await admin.from("shopify_variants").upsert(all.slice(i, i + 1000));
      if (error) throw new Error(error.message);
    }
    const cs = [...costs.entries()].map(([k, c]) => ({
      inventory_item_id: k,
      cost: c,
      updated_at: new Date().toISOString(),
    }));
    for (let i = 0; i < cs.length; i += 1000) {
      const { error } = await admin.from("shopify_costs").upsert(cs.slice(i, i + 1000));
      if (error) throw new Error(error.message);
    }
  }

  // reads the bulk export (one JSON object per line: variants, then their stock levels) into the tables
  async function ingest(fileUrl: string) {
    const text = await (await fetch(fileUrl)).text();
    // deno-lint-ignore no-explicit-any
    const vars = new Map<string, any>(),
      costs = new Map<number, number | null>();
    for (const line of text.split("\n")) {
      if (!line) continue;
      const o = JSON.parse(line);
      if (o.__parentId && o.quantities) {
        // a stock level row for the variant above it
        const v = vars.get(o.__parentId);
        if (!v) continue;
        addStock(v, o.quantities);
        continue;
      }
      if (!String(o.id ?? "").includes("ProductVariant")) continue;
      const v = variantRow(o);
      vars.set(o.id, v);
      if (v.inventory_item_id) costs.set(v.inventory_item_id, costOf(o));
    }
    const all = [...vars.values()];
    await saveProducts(all, costs);
    // variants deleted in Shopify drop out of the copy
    const seen = new Set(all.map(v => v.variant_id));
    const { data: old } = await admin
      .from("shopify_variants")
      .select("variant_id")
      .lt("updated_at", new Date(Date.now() - 2 * 3600 * 1000).toISOString())
      .limit(5000);
    const gone = (old ?? []).map(r => r.variant_id).filter(id => !seen.has(id));
    if (gone.length && all.length > 100) await admin.from("shopify_variants").delete().in("variant_id", gone);
    return all.length;
  }
});
