// The store's Shopify access, ready to use. Every function that calls Shopify asks freshToken() for it and never reads
// shopify_conn.access_token by itself.
//   A link with no end date stored (apps made before December 1, 2026): handed back as it is. Never renewed or swapped.
//   A link with an end date (apps made since then must use these): the access lasts an hour and comes with a renewal key
//   that lasts 90 days. Each renewal brings a new pair. This renews it ahead of time and keeps the new pair.
// Two functions can need that at the same moment, and Shopify asks that only one renews at a time. So one claims the
// job in shopify_conn.refreshing_at; the others keep using the old access (good until its own end time), or wait.
// Shopify's rules: https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens#token-refresh
// Nothing here logs or returns a token in a message.
// deno-lint-ignore-file no-explicit-any
const SOON = 20 * 60e3; // the sync timer comes by every 15 minutes, so it renews while the old access still works
const TRY_MS = 10e3; // how long to wait for Shopify, twice at most
export const CLAIM_MS = 45e3; // a claim older than this was left behind by a function that stopped

const msLeft = (c: any) => new Date(c?.token_expires_at ?? 0).getTime() - Date.now();
const works = (c: any) => !!c?.access_token && (!c.token_expires_at || msLeft(c) > 30e3);
// Nothing to renew yet?
export const good = (c: any) => !!c?.access_token && (!c.token_expires_at || msLeft(c) > SOON);
const pause = (ms: number) => new Promise(r => setTimeout(r, ms));

// What Shopify's token answer becomes in shopify_conn. from: when we asked, so the end is never put too late.
export const tokenRow = (t: any, from = Date.now()) => {
  const end = (secs: unknown) => (Number(secs) > 0 ? new Date(from + Number(secs) * 1000).toISOString() : null);
  return {
    access_token: t.access_token,
    refresh_token: t.refresh_token ?? null,
    token_expires_at: end(t.expires_in),
    refresh_expires_at: end(t.refresh_token_expires_in),
    refreshing_at: null,
    relink_at: null,
  };
};

// Ask Shopify's token address, as the store's own app.
export function askShopify(shop: string, fields: Record<string, string>) {
  return fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      client_id: Deno.env.get("SHOPIFY_CLIENT_ID") ?? "",
      client_secret: Deno.env.get("SHOPIFY_CLIENT_SECRET") ?? "",
      ...fields,
    }).toString(),
    signal: AbortSignal.timeout(TRY_MS),
  });
}

// One renewal. token: Shopify's answer. over: Shopify said no for good. Neither: try again later (why: for the log).
// A lost answer does no harm: the key we hold keeps working until the new one is used.
async function renew(conn: any): Promise<{ token?: any; over?: boolean; why?: string }> {
  if (!Deno.env.get("SHOPIFY_CLIENT_ID") || !Deno.env.get("SHOPIFY_CLIENT_SECRET"))
    return { why: " (the app's Shopify keys are missing)" };
  let why = "";
  for (let i = 0; i < 2; i++) {
    try {
      const r = await askShopify(conn.shop, { grant_type: "refresh_token", refresh_token: conn.refresh_token });
      const t = await r.json().catch(() => null);
      if (r.ok && t?.access_token) return { token: t };
      if (r.status === 401) return { over: true };
      why = ` (Shopify said ${r.status})`;
      if (r.status < 500 && r.status !== 429 && !r.ok) break;
    } catch {
      /* no answer in time */
    }
    if (!i) await pause(500);
  }
  return { why };
}

export const RELINK = "Shopify needs to be connected again. The owner can do it on the Shopify screen.";
export const BUSY = "Shopify didn't answer. Try again in a few minutes.";
// Why freshToken() had nothing to give, in words for the person on the screen.
export const noToken = (conn: any) => (conn?.relink_at ? RELINK : BUSY);

// Pass the shopify_conn row, read with select("*") (a database that hasn't had the newest columns yet works too).
// null: there is no access to use; noToken(conn) says why.
export async function freshToken(admin: any, conn: any): Promise<string | null> {
  if (!conn?.access_token) return null;
  if (good(conn)) return conn.access_token;
  const table = () => admin.from("shopify_conn");
  const read = async () => (await table().select("*").eq("id", 1).single()).data;
  const say = (note: string) => admin.from("shopify_sync_log").insert({ kind: "connect", ok: false, note });
  const whatIsLeft = (c: any) => {
    Object.assign(conn, c); // the caller reads the shop and relink_at from here
    return works(c) ? c.access_token : null;
  };
  // the link can't be renewed any more. Only if the row still holds the key Shopify refused: the owner may have
  // connected again a moment ago.
  const over = async () => {
    const mark = table().update({ relink_at: new Date().toISOString(), refreshing_at: null }).eq("id", 1);
    const { data } = await (
      conn.refresh_token ? mark.eq("refresh_token", conn.refresh_token) : mark.eq("access_token", conn.access_token)
    ).select("id");
    if (data?.length) await say(RELINK);
    return whatIsLeft(await read());
  };

  if (conn.relink_at) return whatIsLeft(conn);
  if (!conn.refresh_token) return works(conn) ? conn.access_token : await over();

  // claim it: only from the row exactly as we read it, so two can't both win
  const now = new Date().toISOString(),
    held = conn.refreshing_at;
  let mine = false;
  if (!held || Date.now() - new Date(held).getTime() > CLAIM_MS) {
    const claim = table().update({ refreshing_at: now }).eq("id", 1).eq("refresh_token", conn.refresh_token);
    const { data } = await (held ? claim.eq("refreshing_at", held) : claim.is("refreshing_at", null)).select("id");
    mine = !!data?.length;
  }
  if (!mine) {
    if (works(conn)) return conn.access_token;
    for (let i = 0; i < 50; i++) {
      const c = await read();
      if (works(c) || c?.relink_at || !c?.refreshing_at) return whatIsLeft(c);
      await pause(500);
    }
    return whatIsLeft(await read());
  }

  const asked = Date.now(),
    { token, over: refused, why } = await renew(conn);
  const ended = conn.refresh_expires_at && new Date(conn.refresh_expires_at).getTime() < asked;
  if (refused || (!token && ended)) return await over();
  if (!token) {
    await table().update({ refreshing_at: null }).eq("id", 1).eq("refreshing_at", now);
    if (!works(conn)) await say(BUSY + why);
    return whatIsLeft(conn);
  }
  const { data: kept, error } = await table()
    .update({ ...tokenRow(token, asked), ...(token.scope ? { scope: token.scope } : {}) })
    .eq("id", 1)
    .eq("refresh_token", conn.refresh_token)
    .select("id");
  // not saved: the new access still works for this run, and the old key renews again next time
  if (error || kept?.length) return token.access_token;
  return whatIsLeft(await read()); // the owner connected again meanwhile: theirs is the one to use
}
