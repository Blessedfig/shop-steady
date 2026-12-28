// Reading the store's own social accounts for the Social hub (app/socialhub.js), kept apart from the function so tests
// can run it with a fake fetch. Official APIs only, with the tokens the owner saved for "Post now" (social.sql):
//   Facebook Page:  GET /{page}?fields=name,link,followers_count
//                   GET /{page}/published_posts with likes/comments/shares counts and the newest comments inline
//                   GET /{page}/published_posts?fields=insights.metric(post_total_media_view_unique)   (viewers; optional)
//                   reply: POST /{comment-id}/comments   (token needs pages_read_engagement + pages_manage_engagement)
//   Instagram:      GET /{ig-user}?fields=username,followers_count ; GET /{ig-user}/media ; GET /{media}/comments
//                   reply: POST /{comment-id}/replies    (token needs instagram_basic + instagram_manage_comments)
//   Pinterest:      GET /v5/user_account ; GET /v5/boards/{board}/pins   (read only; Pinterest has no comment API)
// Meta retired the old "reach" numbers (post_impressions_unique) in Graph API v25; post_total_media_view_unique is
// the replacement, so the hub calls it "viewers". If that call fails the rest still shows.
// Each reader returns {ok:true, name, url, followers, posts:[post], comments:[comment]} or {ok:false, error}.
//   post    {id, at, text, img, url, likes, comments, shares, views}
//   comment {id, at, who, text, postId, postText, postUrl, img}
// Tokens go in a header or the request body, never in a URL.
import { GRAPH, PINTEREST } from '../social-post/networks.js';

const POSTS = 10, MEDIA_WITH_COMMENTS = 5;
const cut = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n - 1).trimEnd() + '…'; };
const auth = t => ({ headers: { Authorization: 'Bearer ' + t } });
async function read(res) {
  let j = null; try { j = await res.json(); } catch { /* not JSON */ }
  if (!res.ok || (j && j.error)) {
    const e = j && j.error; const msg = (e && (e.error_user_msg || e.message)) || (j && j.message) || ('HTTP ' + res.status);
    return { error: String(msg).slice(0, 300) };
  }
  return j || {};
}
const newestFirst = (a, b) => String(b.at).localeCompare(String(a.at));

export async function facebook(fetch, acct) {
  const t = acct.token, id = acct.account_id;
  const pg = await read(await fetch(`${GRAPH}/${id}?fields=name,link,followers_count,fan_count`, auth(t)));
  if (pg.error) return { ok: false, error: pg.error };
  const f = 'id,message,created_time,permalink_url,full_picture,shares,reactions.summary(total_count).limit(0),'
    + 'comments.summary(total_count).order(reverse_chronological).limit(10){id,message,created_time,from}';
  const pp = await read(await fetch(`${GRAPH}/${id}/published_posts?limit=${POSTS}&fields=${encodeURIComponent(f)}`, auth(t)));
  if (pp.error) return { ok: false, error: pp.error };
  const views = {};
  const iv = await read(await fetch(`${GRAPH}/${id}/published_posts?limit=${POSTS}&fields=${encodeURIComponent('id,insights.metric(post_total_media_view_unique)')}`, auth(t)));
  if (!iv.error) (iv.data || []).forEach(p => { const m = ((p.insights || {}).data || [])[0]; const v = m && m.values && m.values[0] && m.values[0].value; if (typeof v === 'number') views[p.id] = v; });
  const posts = [], comments = [];
  (pp.data || []).forEach(p => {
    const c = p.comments || {}, text = cut(p.message, 280);
    posts.push({ id: p.id, at: p.created_time, text, img: p.full_picture || '', url: p.permalink_url || 'https://www.facebook.com/' + p.id,
      likes: ((p.reactions || {}).summary || {}).total_count || 0, comments: (c.summary || {}).total_count || 0,
      shares: (p.shares || {}).count || 0, views: views[p.id] ?? null });
    (c.data || []).forEach(x => {
      if (x.from && String(x.from.id) === String(id)) return; // the Page's own replies
      comments.push({ id: x.id, at: x.created_time, who: (x.from && x.from.name) || 'Someone', text: cut(x.message, 500), postId: p.id, postText: cut(p.message, 80), postUrl: p.permalink_url || '', img: p.full_picture || '' });
    });
  });
  return { ok: true, name: pg.name || '', url: pg.link || 'https://www.facebook.com/' + id, followers: pg.followers_count ?? pg.fan_count ?? null,
    posts: posts.sort(newestFirst), comments: comments.sort(newestFirst) };
}

export async function instagram(fetch, acct) {
  const t = acct.token, id = acct.account_id;
  const me = await read(await fetch(`${GRAPH}/${id}?fields=username,followers_count`, auth(t)));
  if (me.error) return { ok: false, error: me.error };
  const md = await read(await fetch(`${GRAPH}/${id}/media?limit=${POSTS}&fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count`, auth(t)));
  if (md.error) return { ok: false, error: md.error };
  const posts = (md.data || []).map(m => ({ id: m.id, at: m.timestamp, text: cut(m.caption, 280), img: m.media_type === 'VIDEO' ? (m.thumbnail_url || '') : (m.media_url || ''),
    url: m.permalink || '', likes: m.like_count || 0, comments: m.comments_count || 0, shares: null, views: null })).sort(newestFirst);
  const comments = [];
  for (const p of posts.filter(p => p.comments > 0).slice(0, MEDIA_WITH_COMMENTS)) {
    const c = await read(await fetch(`${GRAPH}/${p.id}/comments?limit=10&fields=id,text,username,timestamp`, auth(t)));
    if (c.error) continue;
    (c.data || []).forEach(x => { if (me.username && x.username === me.username) return;
      comments.push({ id: x.id, at: x.timestamp, who: x.username ? '@' + x.username : 'Someone', text: cut(x.text, 500), postId: p.id, postText: cut(p.text, 80), postUrl: p.url, img: p.img }); });
  }
  return { ok: true, name: me.username ? '@' + me.username : '', url: me.username ? 'https://www.instagram.com/' + me.username + '/' : 'https://www.instagram.com/',
    followers: me.followers_count ?? null, posts, comments: comments.sort(newestFirst) };
}

export async function pinterest(fetch, acct) {
  const t = acct.token;
  const me = await read(await fetch(`${PINTEREST}/user_account`, auth(t)));
  if (me.error) return { ok: false, error: me.error };
  const pins = await read(await fetch(`${PINTEREST}/boards/${encodeURIComponent(acct.account_id)}/pins?page_size=${POSTS}`, auth(t)));
  if (pins.error) return { ok: false, error: pins.error };
  const img = m => { const i = (m && m.images) || {}; const b = i['400x300'] || i['600x'] || i['236x'] || Object.values(i)[0]; return (b && b.url) || ''; };
  const posts = (pins.items || []).map(p => ({ id: p.id, at: p.created_at, text: cut(p.title || p.description, 280), img: img(p.media),
    url: 'https://www.pinterest.com/pin/' + p.id + '/', likes: null, comments: null, shares: null, views: null })).sort(newestFirst);
  return { ok: true, name: me.username || '', url: me.username ? 'https://www.pinterest.com/' + me.username + '/' : 'https://www.pinterest.com/',
    followers: me.follower_count ?? null, posts, comments: [] };
}

export const READERS = { facebook, instagram, pinterest };

// Replying to one comment, as the store.
const form = o => { const b = new URLSearchParams(); for (const k in o) b.set(k, String(o[k])); return b; };
export async function reply(fetch, network, acct, commentId, message) {
  const path = network === 'facebook' ? 'comments' : network === 'instagram' ? 'replies' : '';
  if (!path) return { ok: false, error: 'Replies work on Facebook and Instagram only' };
  const j = await read(await fetch(`${GRAPH}/${commentId}/${path}`, { method: 'POST', body: form({ message, access_token: acct.token }) }));
  return j.error ? { ok: false, error: j.error } : { ok: true, id: j.id };
}

// Checks what the app sent. Returns {error} or the cleaned values.
export function check(b) {
  if (!/^[a-z0-9_-]{1,30}$/.test(String(b && b.site || ''))) return { error: 'bad-site' };
  const action = b.action === 'reply' ? 'reply' : b.action === 'summary' ? 'summary' : '';
  if (!action) return { error: 'bad-action' };
  if (action === 'summary') return { site: b.site, action };
  if (!['facebook', 'instagram'].includes(b.network)) return { error: 'bad-network' };
  if (!/^[0-9_]{3,80}$/.test(String(b.comment_id || ''))) return { error: 'bad-comment' };
  const message = String(b.message || '').trim(); if (!message || message.length > 1000) return { error: 'message' };
  return { site: b.site, action, network: b.network, comment_id: b.comment_id, message };
}

// Who may use the hub on the server. Owner and store managers always; anyone else only if the owner put their sign-in
// on the store's social team (social_team), and replying needs can_reply too.
// role is empty for someone who no longer works here, and then the social team row doesn't count.
export function allowed(role, teamRow, action) {
  if (!role) return false;
  if (role === 'owner' || role === 'manager') return true;
  if (!teamRow || !teamRow.active) return false;
  return action === 'summary' || !!teamRow.can_reply;
}
