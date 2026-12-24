// Supabase Edge Function "amazon-business-order": places a batch from the running order list on the store's Amazon
// Business account through Amazon's Ordering API (docs.business.amazon.com, "Placing an order"). Owner only.
// Amazon charges the payment method set on the store's Amazon Business group; this function never sees a card.
// Not live until Amazon approves the app (developer profile + AmazonBusinessOrderPlacement role, about 4-6 weeks) and
// the owner authorizes it. Secrets:
//   AMAZON_LWA_CLIENT_ID, AMAZON_LWA_CLIENT_SECRET : the app client from Amazon's Solution Provider Portal
//   AMAZON_REFRESH_TOKEN : from the owner's Login with Amazon authorization of the app
//   AMAZON_GROUP_ID      : the group identifier from the group's purchasing system settings
//   AMAZON_BUYER_EMAIL   : the buyer in that group (the owner's Amazon Business login email)
// body: { id:"stube-...", lines:[{asin:"1442426713", qty:2, price:4.99}], trial:true|false }
// trial:true sends Amazon's TrialMode attribute: Amazon checks the order and places nothing.
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://blessedfig.github.io";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const API = "https://na.business-api.amazon.com/ordering/2022-10-30/orders";

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const env = (k: string) => Deno.env.get(k) ?? "";
  const [cid, secret, refresh, group, buyer] = [
    "AMAZON_LWA_CLIENT_ID",
    "AMAZON_LWA_CLIENT_SECRET",
    "AMAZON_REFRESH_TOKEN",
    "AMAZON_GROUP_ID",
    "AMAZON_BUYER_EMAIL",
  ].map(env);
  if (!cid || !secret || !refresh || !group || !buyer) return json({ error: "not-configured" }, 503);
  const asUser = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: u } = await asUser.auth.getUser();
  if (!u?.user) return json({ error: "signin" }, 401);
  const { data: role } = await asUser.rpc("my_role");
  if (role !== "owner") return json({ error: "owner-only" }, 403);

  // deno-lint-ignore no-explicit-any
  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad-json" }, 400);
  }
  const id = String(body.id ?? "")
    .replace(/[^A-Za-z0-9._-]/g, "")
    .slice(0, 60);
  // deno-lint-ignore no-explicit-any
  const lines = (Array.isArray(body.lines) ? body.lines : [])
    .slice(0, 100)
    .map((l: any) => ({
      asin: String(l.asin ?? "")
        .toUpperCase()
        .replace(/[^0-9A-Z]/g, ""),
      qty: Math.round(Number(l.qty)),
      price: l.price == null ? null : Number(l.price),
    }))
    .filter((l: { asin: string; qty: number }) => /^[0-9A-Z]{10}$/.test(l.asin) && l.qty > 0 && l.qty <= 50);
  if (!id || !lines.length) return json({ error: "nothing-to-order" }, 400);

  // Login with Amazon: refresh token -> access token
  const tok = await fetch("https://api.amazon.com/auth/o2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refresh,
      client_id: cid,
      client_secret: secret,
    }),
  });
  const t = await tok.json().catch(() => ({}));
  if (!tok.ok || !t.access_token)
    return json({ error: "amazon-sign-in", detail: t.error_description ?? t.error ?? tok.status }, 502);

  const order = {
    externalId: id,
    lineItems: lines.map((l: { asin: string; qty: number; price: number | null }, i: number) => ({
      externalId: id + "-" + (i + 1),
      quantity: l.qty,
      attributes: [
        {
          attributeType: "SelectedProductReference",
          productReference: { productReferenceType: "ProductIdentifier", id: l.asin },
        },
      ],
      expectations: l.price
        ? [{ expectationType: "ExpectedUnitPrice", amount: { currencyCode: "USD", amount: l.price } }]
        : [],
    })),
    attributes: [
      { attributeType: "PurchaseOrderNumber", purchaseOrderNumber: id.slice(0, 30) },
      { attributeType: "BuyerReference", userReference: { userReferenceType: "UserEmail", emailAddress: buyer } },
      {
        attributeType: "BuyingGroupReference",
        groupReference: { groupReferenceType: "GroupIdentity", identifier: group },
      },
      { attributeType: "Region", region: "US" },
      {
        attributeType: "SelectedPaymentMethodReference",
        paymentMethodReference: { paymentMethodReferenceType: "StoredPaymentMethod" },
      },
      ...(body.trial ? [{ attributeType: "TrialMode" }] : []),
    ],
    expectations: [],
  };
  const r = await fetch(API, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json", "x-amz-access-token": t.access_token },
    body: JSON.stringify(order),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: out?.errors?.[0]?.message ?? out?.message ?? "Amazon " + r.status }, 502);
  // Amazon answers per line (accepted or rejected, e.g. over the price safeguard); pass it back as is
  // deno-lint-ignore no-explicit-any
  const rejected = (out?.lineItems ?? []).filter(
    (x: any) => /REJECT/i.test(JSON.stringify(x?.acceptedItems ?? x?.status ?? "")) && !(x?.acceptedItems ?? []).length,
  );
  return json({
    ok: true,
    trial: !!body.trial,
    orderId: id,
    rejected: rejected.length,
    note: rejected.length ? rejected.length + " line(s) rejected by Amazon" : "",
    amazon: out,
  });
});
