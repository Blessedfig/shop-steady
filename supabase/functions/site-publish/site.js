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
// Save it (one commit). Returns {ok, url} or {ok:false, error}.
export async function save(fetch, cfg, sha, json, who) {
  const h = { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' };
  const body = { message: 'Home page settings from the store app (' + String(who || 'owner').slice(0, 60) + ')', content: b64(JSON.stringify(json, null, 2) + '\n'), sha, branch: cfg.branch };
  const j = await read(await fetch(`${GITHUB}/repos/${cfg.repo}/contents/site.json`, { method: 'PUT', headers: h, body: JSON.stringify(body) }));
  return j.error ? { ok: false, error: j.error } : { ok: true, url: (j.commit && j.commit.html_url) || '' };
}

export function check(b) {
  if (!/^[a-z0-9_-]{1,30}$/.test(String(b && b.site || ''))) return { error: 'bad-site' };
  return { site: b.site, edits: { order: b.order, hidden: b.hidden, notice: b.notice } };
}
// Who may publish: the owner, or someone on the store's social team with "may change the website".
export const allowed = (role, teamRow) => role === 'owner' || !!(teamRow && teamRow.active && teamRow.can_site);
