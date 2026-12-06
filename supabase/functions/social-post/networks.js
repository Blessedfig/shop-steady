// The three networks' official posting APIs, kept apart from the function so tests can run them with a fake fetch.
//   Facebook Page:  Graph API  POST /{page-id}/photos (url + message), or /{page-id}/feed with no photo
//   Instagram:      Graph API  POST /{ig-user-id}/media (image_url + caption) -> wait until FINISHED -> /media_publish
//   Pinterest:      API v5     POST /v5/pins (board_id, title, description, link, media_source image_url)
// Each returns {ok:true, id, url} or {ok:false, error}. Tokens go in the request body or header, never in a URL.
export const GRAPH = "https://graph.facebook.com/v23.0";
export const PINTEREST = "https://api.pinterest.com/v5";
export const LIMITS = { facebook: 5000, instagram: 2200, pinterest: 500 };

const cut = (s, n) => {
  s = String(s || "");
  return s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…";
};
const form = o => {
  const b = new URLSearchParams();
  for (const k in o) if (o[k] != null && o[k] !== "") b.set(k, String(o[k]));
  return b;
};
async function read(res) {
  let j = null;
  try {
    j = await res.json();
  } catch {
    /* not JSON */
  }
  if (!res.ok || (j && j.error)) {
    const e = j && j.error;
    const msg = (e && (e.error_user_msg || e.message)) || (j && j.message) || "HTTP " + res.status;
    return { error: String(msg).slice(0, 300) };
  }
  return j || {};
}

export async function facebook(fetch, acct, p) {
  const msg = cut(p.caption, LIMITS.facebook);
  const res = p.imageUrl
    ? await fetch(`${GRAPH}/${acct.account_id}/photos`, {
        method: "POST",
        body: form({ url: p.imageUrl, message: msg, access_token: acct.token }),
      })
    : await fetch(`${GRAPH}/${acct.account_id}/feed`, {
        method: "POST",
        body: form({ message: msg, link: p.link, access_token: acct.token }),
      });
  const j = await read(res);
  if (j.error) return { ok: false, error: j.error };
  const id = j.post_id || j.id;
  return { ok: true, id, url: "https://www.facebook.com/" + id };
}

export async function instagram(fetch, acct, p, sleep = ms => new Promise(r => setTimeout(r, ms))) {
  if (!p.imageUrl) return { ok: false, error: "Instagram needs a photo" };
  const c = await read(
    await fetch(`${GRAPH}/${acct.account_id}/media`, {
      method: "POST",
      body: form({ image_url: p.imageUrl, caption: cut(p.caption, LIMITS.instagram), access_token: acct.token }),
    }),
  );
  if (c.error) return { ok: false, error: c.error };
  for (let i = 0; i < 6; i++) {
    // the photo is fetched and checked first; usually ready in a second or two
    const s = await read(
      await fetch(`${GRAPH}/${c.id}?fields=status_code`, { headers: { Authorization: "Bearer " + acct.token } }),
    );
    if (s.error) return { ok: false, error: s.error };
    if (s.status_code === "FINISHED") break;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED")
      return { ok: false, error: "Instagram could not use the photo (" + s.status_code + ")" };
    if (i === 5) return { ok: false, error: "Instagram is still processing the photo. Try again in a minute." };
    await sleep(1500);
  }
  const m = await read(
    await fetch(`${GRAPH}/${acct.account_id}/media_publish`, {
      method: "POST",
      body: form({ creation_id: c.id, access_token: acct.token }),
    }),
  );
  if (m.error) return { ok: false, error: m.error };
  const l = await read(
    await fetch(`${GRAPH}/${m.id}?fields=permalink`, { headers: { Authorization: "Bearer " + acct.token } }),
  );
  return { ok: true, id: m.id, url: l.permalink || "https://www.instagram.com/" };
}

export async function pinterest(fetch, acct, p) {
  if (!p.imageUrl) return { ok: false, error: "Pinterest needs a photo" };
  const body = {
    board_id: acct.account_id,
    title: cut(p.title || p.caption.split("\n")[0], 100),
    description: cut(p.caption, LIMITS.pinterest),
    media_source: { source_type: "image_url", url: p.imageUrl },
  };
  if (/^https:\/\//.test(p.link || "")) body.link = p.link;
  const j = await read(
    await fetch(`${PINTEREST}/pins`, {
      method: "POST",
      headers: { Authorization: "Bearer " + acct.token, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  if (j.error) return { ok: false, error: j.error };
  return { ok: true, id: j.id, url: "https://www.pinterest.com/pin/" + j.id + "/" };
}

export const POSTERS = { facebook, instagram, pinterest };

// Checks what the app sent. Returns {error} or the cleaned values.
export function check(b) {
  const nets = Array.isArray(b && b.nets) ? [...new Set(b.nets.filter(n => n in POSTERS))] : [];
  if (!/^[a-z0-9_-]{1,30}$/.test(String((b && b.site) || ""))) return { error: "bad-site" };
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(String(b.post_id || ""))) return { error: "bad-post" };
  if (!nets.length) return { error: "no-networks" };
  const caption = String(b.caption || "").trim();
  if (!caption || caption.length > 5000) return { error: "caption" };
  let image = null;
  if (b.image) {
    const m = String(b.image).match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/);
    if (!m) return { error: "image-type" };
    if (m[2].length > 7_000_000) return { error: "image-size" };
    image = { type: m[1], b64: m[2] };
  }
  const link = /^https:\/\/[^\s]{3,300}$/.test(String(b.link || "")) ? b.link : "";
  return { site: b.site, post_id: b.post_id, nets, caption, title: String(b.title || "").slice(0, 100), link, image };
}
