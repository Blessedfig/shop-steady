// The store's Shopify access, always fresh. A store on its own private app has access that doesn't run out: it is
// returned as it is. A store on the public app has access that lasts an hour; shopify-hub renews it, because only the
// hub holds the app's secret. Two functions can ask at the same moment, and each renewal replaces the last one, so one
// claims the job and the other waits for its result.
// Pass the whole shopify_conn row (select "*"). null means the store has to be connected again.
// deno-lint-ignore-file no-explicit-any
const SOON = 5 * 60 * 1000;
export const good = (c: any) => c?.access_token && (!c.refresh_token || new Date(c.token_expires_at ?? 0).getTime() - Date.now() > SOON);
const still = (c: any) => c?.access_token && new Date(c.token_expires_at ?? 0).getTime() > Date.now() + 10000;

export async function freshToken(admin: any, conn: any): Promise<string | null> {
  if (!conn?.access_token) return null;
  if (good(conn)) return conn.access_token;
  const read = async () => (await admin.from("shopify_conn").select("*").eq("id", 1).single()).data;
  const stale = new Date(Date.now() - 30000).toISOString(), now = new Date().toISOString();
  const { data: mine } = await admin.from("shopify_conn").update({ refreshing_at: now }).eq("id", 1).eq("refresh_token", conn.refresh_token)
    .or(`refreshing_at.is.null,refreshing_at.lt.${stale}`).select("id");
  if (!mine?.length) {
    for (let i = 0; i < 20; i++) {
      const c = await read();
      if (good(c)) return c.access_token;
      if (!c?.access_token) return null;
      await new Promise((r) => setTimeout(r, Number(Deno.env.get("TOKEN_WAIT_MS") ?? 500)));
    }
    const c = await read();
    return still(c) ? c.access_token : null;
  }
  let note = "";
  try {
    const r = await callHub({ action: "refresh", shop: conn.shop, refresh_token: conn.refresh_token });
    if (r.status === 200 && r.body.access_token) {
      const { error } = await admin.from("shopify_conn").update({ ...tokenRow(r.body), refreshing_at: null }).eq("id", 1).eq("refresh_token", conn.refresh_token);
      if (error) throw new Error(error.message);
      return r.body.access_token;
    }
    note = r.body.error ?? String(r.status);
  } catch (e) { note = (e as Error).message; }
  await admin.from("shopify_conn").update({ refreshing_at: null }).eq("id", 1);
  await admin.from("shopify_sync_log").insert({ kind: "connect", ok: false, note: "Could not renew Shopify's permission: " + note.slice(0, 200) });
  return still(conn) ? conn.access_token : null; // a few minutes are left on the old one; the next run tries again
}

export const tokenRow = (t: any) => ({
  access_token: t.access_token, scope: t.scope ?? "", refresh_token: t.refresh_token ?? null,
  token_expires_at: t.expires_in ? new Date(Date.now() + Number(t.expires_in) * 1000).toISOString() : null,
  refresh_expires_at: t.refresh_token_expires_in ? new Date(Date.now() + Number(t.refresh_token_expires_in) * 1000).toISOString() : null,
});

// Secrets on each store (tools/shopify-hub.mjs sets them): HUB_URL, HUB_KEY, STORE_REF.
export async function callHub(body: Record<string, unknown>): Promise<{ status: number; body: any }> {
  const url = Deno.env.get("HUB_URL"), key = Deno.env.get("HUB_KEY"), ref = Deno.env.get("STORE_REF");
  if (!url || !key || !ref) return { status: 503, body: { error: "not-configured" } };
  const r = await fetch(url + "/functions/v1/shopify-hub/store", { method: "POST", headers: { "Content-Type": "application/json", "x-hub-key": key, "x-store": ref },
    body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  let j: any; try { j = await r.json(); } catch { j = {}; }
  return { status: r.status, body: j };
}

export function sameText(a: string, b: string) { // constant-time compare
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
// Is this call from shopify-hub? It sends the key only the hub and this store hold.
export function fromHub(req: Request) {
  const key = Deno.env.get("HUB_KEY") ?? "", got = req.headers.get("x-hub-key") ?? "";
  return key.length >= 40 && sameText(got, key);
}
