// The store website's home page settings (site.json) and the GitHub call that saves them, kept apart from the
// function so tests can run them. site.json is read by the website (blessedfig-shop: site-layout.js):
//   {updated, sections:[{id, t}], order:[id], hidden:[id], notice:{text, link, until}}
// The app may only change order, hidden and notice; "sections" (what exists on the page) stays whatever the site says.
// GitHub: GET then PUT /repos/{repo}/contents/site.json with the file's sha (contents API). The token goes in a header.
export const GITHUB = 'https://api.github.com';
const ID = /^[a-z0-9-]{1,40}$/;
const safeLink = s => { s = String(s || '').trim(); return /^https:\/\/[^\s"'<>]{3,300}$/.test(s) || /^(\/|#)[^\s"'<>]{0,200}$/.test(s) || /^[a-z0-9-]+\/[^\s"'<>]{0,200}$/i.test(s) ? s : ''; };

// current: the site.json now on the site (parsed). edits: {order, hidden, notice}. today: 'YYYY-MM-DD'.
// Returns {error} or the new file contents (object).
export function merge(current, edits, today) {
  const sections = Array.isArray(current && current.sections) ? current.sections.filter(s => s && ID.test(s.id)) : [];
  if (!sections.length) return { error: 'site.json has no sections list' };
  const ids = sections.map(s => s.id), e = edits || {};
  const order = Array.isArray(e.order) ? [...new Set(e.order.filter(id => ids.includes(id)))] : [];
  ids.forEach(id => { if (!order.includes(id)) order.push(id); });
  const hidden = Array.isArray(e.hidden) ? [...new Set(e.hidden.filter(id => ids.includes(id)))] : [];
  if (hidden.length === ids.length) return { error: 'Keep at least one section showing' };
  const n = e.notice || {}, text = String(n.text || '').replace(/\s+/g, ' ').trim();
  if (text.length > 240) return { error: 'The notice is over 240 letters' };
  if (n.link && !safeLink(n.link)) return { error: 'The notice link must start with https:// or be a page on the site' };
  const until = /^\d{4}-\d{2}-\d{2}$/.test(String(n.until || '')) ? n.until : '';
  return { updated: today, sections, order, hidden, notice: { text, link: text ? safeLink(n.link) : '', until: text ? until : '' } };
}

const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(String(s).replace(/\n/g, '')), c => c.charCodeAt(0)));
async function read(res) { let j = null; try { j = await res.json(); } catch { /* */ } return res.ok ? (j || {}) : { error: (j && j.message) || 'HTTP ' + res.status }; }

// Read site.json from the repo. Returns {sha, json} or {error}.
export async function load(fetch, cfg) {
  const h = { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json' };
  const j = await read(await fetch(`${GITHUB}/repos/${cfg.repo}/contents/site.json?ref=${encodeURIComponent(cfg.branch)}`, { headers: h }));
  if (j.error) return { error: j.error };
  try { return { sha: j.sha, json: JSON.parse(unb64(j.content)) }; } catch { return { error: 'site.json is not valid JSON' }; }
}
// Save it (one commit). The message names nobody: the website's repository, and its history, can be public. Returns {ok, url} or {ok:false, error}.
export async function save(fetch, cfg, sha, json) {
  const h = { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' };
  const body = { message: 'Home page settings from the store app', content: b64(JSON.stringify(json, null, 2) + '\n'), sha, branch: cfg.branch };
  const j = await read(await fetch(`${GITHUB}/repos/${cfg.repo}/contents/site.json`, { method: 'PUT', headers: h, body: JSON.stringify(body) }));
  return j.error ? { ok: false, error: j.error } : { ok: true, url: (j.commit && j.commit.html_url) || '' };
}

export function check(b) {
  if (!/^[a-z0-9_-]{1,30}$/.test(String(b && b.site || ''))) return { error: 'bad-site' };
  return { site: b.site, edits: { order: b.order, hidden: b.hidden, notice: b.notice } };
}
// Who may publish: the owner, or someone on the store's social team with "may change the website". role is empty for
// someone who no longer works here, and then the social team row doesn't count.
export const allowed = (role, teamRow) => !!role && (role === 'owner' || !!(teamRow && teamRow.active && teamRow.can_site));

// ---------- "Is it up?" look (council r113, Dec 21) ----------
// The app's content policy only lets the page talk to itself and the database, so every check of an outside site
// failed in the browser and the tile always said "Not answering" (round 55, zv252). The look runs here instead, on the
// address the store saved (read on the server, never taken from the caller), and never says "down" when it only
// couldn't check. Results: up | down (no answer, twice) | error (the site answered with a server error) | blocked
// (it answered but turned the check away: 401/403/429) | unknown (bad address, private address, or a fault here).
export function privateIp(ip) {
  ip = String(ip || '').toLowerCase();
  if (ip.includes(':')) return ip === '::1' || ip === '::' || /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(ip) || /^::ffff:/.test(ip) || /^64:ff9b:/.test(ip);
  const p = ip.split('.').map(Number); if (p.length !== 4 || p.some(n => !(n >= 0 && n <= 255))) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
}
// A public https address: no user name, no port, a real host name (not an IP, localhost or an internal name).
export function safeUrl(u) {
  let x; try { x = new URL(String(u || '').trim()); } catch { return null; }
  if (x.protocol !== 'https:' || x.username || x.password || x.port) return null;
  const host = x.hostname.toLowerCase();
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) || /(^|\.)(localhost|local|internal|lan|home|corp|intranet)$/.test(host)) return null;
  return x.origin + (x.pathname.replace(/\/+$/, '') || '');
}
// Only the fields the app shows from site.json.
export function cleanSiteJson(j) {
  if (!j || typeof j !== 'object') return null;
  const ID = /^[a-z0-9-]{1,40}$/, str = (s, n) => String(s == null ? '' : s).slice(0, n);
  const sections = Array.isArray(j.sections) ? j.sections.filter(s => s && ID.test(s.id)).slice(0, 40).map(s => ({ id: s.id, t: str(s.t, 80) })) : [];
  const ids = sections.map(s => s.id), only = a => Array.isArray(a) ? a.filter(id => ids.includes(id)) : [];
  const n = j.notice || {};
  return { updated: /^\d{4}-\d{2}-\d{2}$/.test(String(j.updated || '')) ? j.updated : '', sections, order: only(j.order), hidden: only(j.hidden),
    notice: { text: str(n.text, 240), link: safeLink(n.link), until: /^\d{4}-\d{2}-\d{2}$/.test(String(n.until || '')) ? n.until : '' } };
}
// resolve(host) -> list of IPs (Deno.resolveDns); fetch is injectable for tests. Follows at most 3 redirects, each
// checked the same way; 5 seconds per try; reads at most 200 KB.
async function getOnce(fetch, resolve, url, ms) {
  let u = url;
  for (let hop = 0; hop < 4; hop++) {
    const safe = safeUrl(u); if (!safe) return { kind: 'unknown', why: 'address' };
    const host = new URL(u).hostname; let ips = [];
    try { ips = await resolve(host); } catch { return { kind: 'down', why: 'dns' }; }
    if (!ips.length) return { kind: 'down', why: 'dns' };
    if (ips.some(privateIp)) return { kind: 'unknown', why: 'private' };
    const t0 = Date.now(); let res;
    try { res = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(ms), headers: { 'User-Agent': 'StoreAppSiteCheck/1' } }); }
    catch { return { kind: 'down', why: 'no answer' }; }
    if (res.status >= 300 && res.status < 400 && res.headers && res.headers.get && res.headers.get('location')) { u = new URL(res.headers.get('location'), u).href; continue; }
    return { kind: res.status < 300 ? 'up' : [401, 403, 429].includes(res.status) ? 'blocked' : res.status >= 500 ? 'error' : 'up', status: res.status, ms: Date.now() - t0, res };
  }
  return { kind: 'unknown', why: 'redirects' };
}
async function readCapped(res, max) {
  try { const t = await res.text(); return t.length > max ? null : t; } catch { return null; }
}
export async function lookSite(fetch, resolve, url, ms = 5000) {
  const base = safeUrl(url); if (!base) return { status: 'unknown', why: 'address', at: new Date().toISOString() };
  let r = await getOnce(fetch, resolve, base + '/', ms);
  if (r.kind === 'down') r = await getOnce(fetch, resolve, base + '/', ms); // check twice before saying it's down
  const out = { status: r.kind, http: r.status || null, ms: r.ms || null, why: r.why || null, at: new Date().toISOString(), json: null };
  if (r.kind === 'up' || r.kind === 'blocked' || r.kind === 'error') {
    const s = await getOnce(fetch, resolve, base + '/site.json', ms);
    if (s.kind === 'up' && s.status === 200) { const t = await readCapped(s.res, 200000); try { out.json = t ? cleanSiteJson(JSON.parse(t)) : null; } catch { out.json = null; } }
  }
  return out;
}
// The address the store saved (social hub settings in the shared app data; else the Website store fact).
export function savedAddress(socialDoc, factVal, site) {
  const w = socialDoc && socialDoc.settings && socialDoc.settings[site] && socialDoc.settings[site].hub && socialDoc.settings[site].hub.web;
  return safeUrl((w && w.url) || factVal || '');
}
