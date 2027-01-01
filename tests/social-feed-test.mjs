// The social-feed function's readers (Facebook Page, Instagram, Pinterest), replies, input check and who-may-use rule,
// with a fake fetch. Run: node tests/social-feed-test.mjs
import assert from 'assert';
import * as F from '../supabase/functions/social-feed/feed.js';

const calls = [];
const reply = (status, body) => ({ ok: status < 300, status, json: async () => body });
function fake(routes) { return async (url, opt = {}) => { calls.push({ url, opt }); for (const [re, fn] of routes) if (re.test(url)) return fn(url, opt); return reply(404, { error: { message: 'no route' } }); }; }
const acct = { account_id: '111', token: 'SECRET-TOKEN-abc' };
const noToken = () => calls.forEach(c => assert(!c.url.includes('SECRET'), 'token must never be in a URL: ' + c.url));

// Facebook: page, posts with counts, the Page's own reply left out, viewers from the new metric
let r = await F.facebook(fake([
  [/\/111\?fields=name/, (u, o) => { assert.strictEqual(o.headers.Authorization, 'Bearer ' + acct.token); return reply(200, { name: 'Fig', link: 'https://facebook.com/fig', followers_count: 4236 }); }],
  [/published_posts.*insights/, () => reply(200, { data: [{ id: '111_1', insights: { data: [{ values: [{ value: 3007 }] }] } }] })],
  [/published_posts/, () => reply(200, { data: [
    { id: '111_1', message: 'Nobody steals the books.', created_time: '2026-12-10T15:24:00+0000', permalink_url: 'https://fb/p1', full_picture: 'https://img/1', shares: { count: 1 },
      reactions: { summary: { total_count: 154 } }, comments: { summary: { total_count: 13 }, data: [
        { id: '111_1_9', message: 'Thank you!', created_time: '2026-12-10T16:00:00+0000', from: { id: '111', name: 'Fig' } },
        { id: '111_1_8', message: 'Love this store', created_time: '2026-12-10T15:50:00+0000', from: { id: '5', name: 'Pat Reader' } }] } },
    { id: '111_2', message: 'Holiday hours', created_time: '2026-12-16T15:00:00+0000', permalink_url: 'https://fb/p2' }] })]
]), acct);
assert(r.ok && r.followers === 4236 && r.name === 'Fig', 'facebook page read');
assert.strictEqual(r.posts[0].id, '111_2', 'newest post first');
const p1 = r.posts.find(p => p.id === '111_1');
assert.deepStrictEqual([p1.likes, p1.comments, p1.shares, p1.views], [154, 13, 1, 3007], 'facebook counts + viewers');
assert.strictEqual(r.posts[0].views, null, 'no viewer number = null, not 0');
assert.strictEqual(r.comments.length, 1, "the Page's own reply is not a comment to answer");
assert.deepStrictEqual([r.comments[0].who, r.comments[0].postUrl], ['Pat Reader', 'https://fb/p1']);
// viewers call failing does not break the rest
r = await F.facebook(fake([[/\?fields=name/, () => reply(200, { name: 'Fig' })], [/insights/, () => reply(400, { error: { message: 'metric gone' } })], [/published_posts/, () => reply(200, { data: [] })]]), acct);
assert(r.ok, 'viewers failing is fine');
// expired token comes back readable
r = await F.facebook(fake([[/\?fields=name/, () => reply(400, { error: { message: 'x', error_user_msg: 'Your token has expired.' } })]]), acct);
assert.deepStrictEqual(r, { ok: false, error: 'Your token has expired.' });

// Instagram: media, comments only fetched for posts that have some, own username left out
let cmtCalls = 0;
r = await F.instagram(fake([
  [/\/111\?fields=username/, () => reply(200, { username: 'blessedfig', followers_count: 900 })],
  [/\/111\/media/, () => reply(200, { data: [
    { id: 'M1', caption: 'Book jar', media_type: 'IMAGE', media_url: 'https://img/m1', permalink: 'https://ig/p/1', timestamp: '2026-12-18T12:00:00+0000', like_count: 40, comments_count: 2 },
    { id: 'M2', caption: 'Rooms', media_type: 'VIDEO', thumbnail_url: 'https://img/m2', permalink: 'https://ig/p/2', timestamp: '2026-12-17T12:00:00+0000', like_count: 10, comments_count: 0 }] })],
  [/\/M1\/comments/, () => { cmtCalls++; return reply(200, { data: [{ id: '901', text: 'Where do I donate?', username: 'kim', timestamp: '2026-12-18T13:00:00+0000' }, { id: '902', text: 'At the counter!', username: 'blessedfig', timestamp: '2026-12-18T14:00:00+0000' }] }); }],
  [/\/M2\/comments/, () => { cmtCalls++; return reply(200, { data: [] }); }]
]), acct);
assert(r.ok && r.followers === 900 && r.name === '@blessedfig' && r.url === 'https://www.instagram.com/blessedfig/', 'instagram account');
assert.strictEqual(cmtCalls, 1, 'comments read only where there are some');
assert.strictEqual(r.posts[1].img, 'https://img/m2', 'video uses its thumbnail');
assert.deepStrictEqual(r.comments.map(c => c.who), ['@kim'], 'own replies left out');

// Pinterest: followers + pins, no comments
r = await F.pinterest(fake([
  [/user_account/, () => reply(200, { username: 'blessedfig', follower_count: 120 })],
  [/boards\/220\/pins/, () => reply(200, { items: [{ id: 'P1', title: 'Manga guide', created_at: '2026-12-01T00:00:00', media: { images: { '400x300': { url: 'https://img/p1' } } } }] })]
]), { account_id: '220', token: acct.token });
assert(r.ok && r.followers === 120 && r.posts[0].img === 'https://img/p1' && r.comments.length === 0, 'pinterest');

// Replies
r = await F.reply(fake([[/\/111_1_8\/comments$/, (u, o) => { assert.strictEqual(o.method, 'POST'); assert.strictEqual(o.body.get('message'), 'Thanks, Pat!'); return reply(200, { id: '111_1_10' }); }]]), 'facebook', acct, '111_1_8', 'Thanks, Pat!');
assert.deepStrictEqual(r, { ok: true, id: '111_1_10' });
r = await F.reply(fake([[/\/901\/replies$/, () => reply(200, { id: '903' })]]), 'instagram', acct, '901', 'At the counter!');
assert(r.ok, 'instagram reply');
r = await F.reply(fake([]), 'pinterest', acct, '1', 'x');
assert(!r.ok, 'no pinterest replies');
noToken();

// Input check
assert.deepStrictEqual(F.check({ site: 'main', action: 'summary' }), { site: 'main', action: 'summary' });
assert.strictEqual(F.check({ site: 'Main!', action: 'summary' }).error, 'bad-site');
assert.strictEqual(F.check({ site: 'main', action: 'delete' }).error, 'bad-action');
assert.strictEqual(F.check({ site: 'main', action: 'reply', network: 'pinterest', comment_id: '123', message: 'x' }).error, 'bad-network');
assert.strictEqual(F.check({ site: 'main', action: 'reply', network: 'facebook', comment_id: '../me', message: 'x' }).error, 'bad-comment');
assert.strictEqual(F.check({ site: 'main', action: 'reply', network: 'facebook', comment_id: '111_1', message: '  ' }).error, 'message');
assert.strictEqual(F.check({ site: 'main', action: 'reply', network: 'instagram', comment_id: '901', message: ' Hi ' }).message, 'Hi');

// Who may use it
assert(F.allowed('owner', null, 'reply') && F.allowed('manager', null, 'reply'), 'owner and managers');
assert(!F.allowed('staff', null, 'summary'), 'staff not on the team: no');
assert(F.allowed('staff', { active: true, can_reply: false }, 'summary') && !F.allowed('staff', { active: true, can_reply: false }, 'reply'), 'team member without reply');
assert(F.allowed('lead', { active: true, can_reply: true }, 'reply'), 'team member with reply');
assert(!F.allowed('staff', { active: false, can_reply: true }, 'summary'), 'switched off');
assert(!F.allowed(null, { active: true, can_reply: true }, 'reply') && !F.allowed(undefined, { active: true, can_reply: true }, 'summary'), 'someone who left, still on the social team list: no');
console.log('social-feed: all passed');
