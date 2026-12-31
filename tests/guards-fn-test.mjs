// Run: node --experimental-strip-types --no-warnings tests/guards-fn-test.mjs   (Node 22+)
// Who gets through the server functions, and what leaves them. The real index.ts files run with a fake database, a fake
// Claude and a fake internet: someone who left the team (site-publish, social-feed), Team voice and the AI (hear-out),
// phone alerts (push-send), connecting Shopify (shopify-auth), joining rewards (rewards), what a pay link really brought
// in (shopify-sync) and the front desk's photo allowance (doc-import).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';

const FN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'supabase', 'functions');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'guards-'));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// ---------- the fakes ----------
const G = { db: {}, who: null, role: null, rpc: {}, rpcs: [], ai: [], reply: {}, pushed: [], fetched: [], net: async () => ({ ok: false, status: 404, json: async () => ({}) }) };
globalThis.__G = G;
const ENV = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'server', ANTHROPIC_API_KEY: 'k', SHOPIFY_CLIENT_ID: 'cid', SHOPIFY_CLIENT_SECRET: 'sec' };
let handler = null;
globalThis.Deno = { env: { get: k => ENV[k] }, serve: f => { handler = f; } };
globalThis.fetch = async (u, o) => { G.fetched.push([String(u), o]); return G.net(String(u), o); };
function from(table) {
  const all = (G.db[table] = G.db[table] || []);
  const tests = [], t = f => (tests.push(f), q);
  let act = null, one = false, max = 1e9, val = null;
  const run = () => {
    const rows = all.filter(r => tests.every(f => f(r))).slice(0, max);
    if (act === 'insert') { if (G.noInsert === table) return { data: null, error: { message: 'down' } }; [].concat(val).forEach(v => all.push({ at: new Date().toISOString(), ...v })); return { data: null, error: null }; }
    if (act === 'update') rows.forEach(r => Object.assign(r, val));
    if (act === 'delete') rows.forEach(r => all.splice(all.indexOf(r), 1));
    return { data: one ? rows[0] || null : rows, count: rows.length, error: null };
  };
  const like = p => new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$');
  const q = {
    select: () => q, order: () => q, limit: n => ((max = n), q), single: () => ((one = true), q), maybeSingle: () => ((one = true), q),
    eq: (k, v) => t(r => r[k] === v), is: (k, v) => t(r => (r[k] ?? null) === v), in: (k, v) => t(r => v.includes(r[k])), gte: (k, v) => t(r => r[k] >= v), lt: (k, v) => t(r => r[k] < v),
    like: (k, p) => t(r => like(p).test(r[k])), contains: (k, v) => t(r => v.every(x => r[k].includes(x))),
    insert: v => ((act = 'insert'), (val = v), q), update: v => ((act = 'update'), (val = v), q), delete: () => ((act = 'delete'), q),
    then: (a, b) => Promise.resolve(run()).then(a, b),
  };
  return q;
}
globalThis.__createClient = () => ({
  from,
  auth: { getUser: async () => ({ data: { user: G.who ? { id: 'u', email: G.who } : null } }), admin: { createUser: async ({ email }) => { const had = (G.db.users = G.db.users || []).includes(email); if (!had) G.db.users.push(email); return { error: had ? { message: 'already registered' } : null }; } } },
  rpc: async (fn, a) => {
    G.rpcs.push([fn, a]);
    if (fn in G.rpc) return { data: typeof G.rpc[fn] === 'function' ? G.rpc[fn](a) : G.rpc[fn], error: null };
    if (fn === 'my_role') return { data: G.role, error: null };
    if (fn === 'is_desk_member') return { data: !!G.role, error: null };
    if (fn === 'ai_take') return { data: { ok: true }, error: null };
    return { data: null, error: { message: 'no such function ' + fn } };
  },
});
class Claude {
  constructor() {
    const create = async p => { G.ai.push(p); return { model: p.model, usage: {}, stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(G.reply) }] }; };
    this.messages = { create };
    this.beta = { messages: { create } };
  }
}
for (const e of ['APIError', 'RateLimitError', 'AuthenticationError']) Claude[e] = class extends Error {};
globalThis.__Anthropic = Claude;
globalThis.__webpush = { generateVAPIDKeys: () => ({ publicKey: 'p', privateKey: 'q' }), setVapidDetails() {}, sendNotification: async (s, body) => void G.pushed.push([s.endpoint, JSON.parse(body)]) };

async function load(name) {
  const src = fs.readFileSync(path.join(FN, name, 'index.ts'), 'utf8')
    .replace(/^import Anthropic from ["']npm:[^"']+["'];/m, 'const Anthropic = (globalThis as any).__Anthropic;')
    .replace(/^import webpush from ["']npm:[^"']+["'];/m, 'const webpush = (globalThis as any).__webpush;')
    .replace(/^import \{ createClient \} from ["']npm:[^"']+["'];/m, 'const createClient = (globalThis as any).__createClient;')
    .replace(/from (["'])(\.\.?\/[^"']+)\1/g, (_, q, p) => `from "${pathToFileURL(path.join(FN, name, p)).href}"`);
  assert.ok(!/["']npm:/.test(src), name + ': a new npm: import needs a stand-in in this test');
  const f = path.join(TMP, name + '.mts');
  fs.writeFileSync(f, src);
  await import(pathToFileURL(f).href);
  const h = handler;
  return async (body, headers = {}) => { const r = await h(new Request('https://fn/' + name, { method: 'POST', headers: { Authorization: 'Bearer x', ...headers }, body: JSON.stringify(body) })); return { status: r.status, j: await r.json() }; };
}
const as = (role, who = role + '@test.local') => { G.role = role; G.who = who; };

// ---------- 1. someone who left, still on the social team list ----------
{
  const publish = await load('site-publish'), feed = await load('social-feed');
  G.db = { social_team: [{ site: 'main', email: 'gone@test.local', active: true, can_site: true, can_reply: true }], site_settings: [{ site: 'main', repo: 'a/b', branch: 'main', token: 't' }], social_accounts: [{ site: 'main', network: 'facebook', account_id: '1', token: 't' }] };
  as(null, 'gone@test.local');
  let r = await publish({ site: 'main', notice: { text: 'We are closed for good' } });
  ok(r.status === 403 && !G.fetched.length, 'site-publish: someone who left changes nothing');
  r = await feed({ site: 'main', action: 'reply', network: 'facebook', comment_id: '123', message: 'hi' });
  const r2 = await feed({ site: 'main', action: 'summary' });
  ok(r.status === 403 && r2.status === 403 && !G.fetched.length, 'social-feed: and answers or reads nothing');
  as('staff', 'gone@test.local');
  const site = { sections: [{ id: 'visit', t: 'Visit' }] };
  G.net = async (u, o) => (o.method === 'PUT' ? { ok: true, status: 200, json: async () => ({ commit: { html_url: 'c' } }) } : { ok: true, status: 200, json: async () => ({ sha: 's', content: btoa(JSON.stringify(site)) }) });
  r = await publish({ site: 'main', notice: { text: 'Closed Monday' } });
  ok(r.j.ok && !/@/.test(JSON.parse(G.fetched.at(-1)[1].body).message), 'site-publish: still on the team works, and the public commit holds no email');
}

// ---------- 2. Team voice and the AI ----------
{
  const hear = await load('hear-out');
  as('manager');
  const post = (by, said, more) => ({ by, said, fix: null, topic: 'other', kind: 'gripe', serious: null, status: 'open', ...more });
  G.rpc.voice_list = [
    post('Kayla', 'the printer jams'), post('Mo', 'the printer is stuck'), post(null, 'SECRET the back door sticks'), post('', 'SECRET empty name'), post('Store tablet', 'SECRET nobody tapped in'),
    post('Kayla', 'SECRET Max put his hand on my leg'), post('Mo', 'SECRET marked', { serious: 'danger' }), post('Mo', 'stool wobbles', { fix: 'SECRET he keeps asking me out' }),
  ];
  G.reply = { groups: [{ what: 'printer', cause: 'old', try: 'fix', posts: [1, 2] }] };
  let r = await hear({ mode: 'patterns', site: 'main' });
  const sent = JSON.stringify(G.ai);
  ok(r.status === 200 && r.j.groups[0].n === 2 && /printer jams/.test(sent), 'patterns: named everyday posts are read together');
  ok(!/SECRET|Kayla|Mo\b/.test(sent), 'patterns: posts with no name, serious words the phone missed, and names stay here');
  G.ai.length = 0;
  r = await hear({ mode: 'read', text: 'He grabbed me in the back room' });
  ok(r.status === 200 && r.j.serious === 'harass' && !G.ai.length, 'read: a serious post from an older app is marked, and never reaches the AI');
  G.reply = { heard: 'x', topic: 'equipment', serious: 'none', rule: '', cost: 'unknown', undo: 'unknown', helps: 'unknown', fit: 'unknown' };
  r = await hear({ mode: 'read', text: 'The printer jams' });
  ok(r.j.topic === 'equipment' && G.ai.length === 1, 'read: an everyday one is sorted as before');
  G.rpc.ai_reserve = a => (assert.equal(a.p_email, 'manager@test.local'), { ok: false, why: 'share', left: 0 });
  r = await hear({ mode: 'read', text: 'The printer jams' });
  ok(r.status === 402 && r.j.error === 'ai-share' && G.ai.length === 1, 'over their share of the month: a clear answer and no call');
  G.rpc = {};
}

// ---------- 3. phone alerts ----------
{
  const push = await load('push-send');
  const sub = (id, endpoint) => ({ id, email: 'mgr@test.local', endpoint, p256dh: 'p', auth: 'a', kinds: ['team', 'reports', 'ownerq'] });
  const good = ['https://fcm.googleapis.com/fcm/send/1', 'https://updates.push.services.mozilla.com/wpush/v2/1', 'https://web.push.apple.com/1', 'https://wns2-by3p.notify.windows.com/w/?token=1'];
  const bad = ['https://10.0.0.5:8443/internal', 'https://evil.test/', 'https://fcm.googleapis.com.evil.test/', 'https://fcm.googleapis.com:8443/', 'https://x@fcm.googleapis.com/', 'https://evilpush.apple.com/', 'http://web.push.apple.com/'];
  G.db = { push_keys: [{ id: 1, public_key: 'p', private_key: 'q' }], desk_members: [{ email: 'mgr@test.local', role: 'manager' }], push_subs: [...good, ...bad].map((e, i) => sub(i, e)) };
  as('staff');
  let r = await push({ action: 'send', kind: 'reports', title: 'Your bank account is locked', body: 'Sign in at https://evil.test/x now or www.evil.test', href: '#/checklists' });
  ok(r.j.sent === 4 && G.pushed.map(p => p[0]).join() === good.join(), 'only the four real push services are called');
  ok(G.pushed[0][1].title === 'Step not done' && !/evil/.test(G.pushed[0][1].body), 'front desk: a made-up title becomes the usual one, and links are taken out');
  G.pushed.length = 0;
  await push({ action: 'send', kind: 'reports', title: 'Something broke', body: 'The till (front)' });
  ok(G.pushed[0][1].title === 'Something broke' && G.pushed[0][1].body === 'The till (front)', 'front desk: the app\'s own alerts are unchanged');
  // An owner-only safety alert sent from a tablet signed in as the owner still reaches the owner's own phone;
  // an ordinary alert still skips whoever caused it.
  const own = (id, email) => ({ id, email, endpoint: good[id % 4], p256dh: 'p', auth: 'a', kinds: ['team'] });
  G.db = { push_keys: [{ id: 1, public_key: 'p', private_key: 'q' }], desk_members: [{ email: 'owner@test.local', role: 'owner' }, { email: 'mgr@test.local', role: 'manager' }], push_subs: [own(0, 'owner@test.local'), own(1, 'mgr@test.local')] };
  as('owner'); G.pushed.length = 0;
  r = await push({ action: 'send', kind: 'team', title: 'A PIN was set', body: 'On the store tablet', to: 'owner' });
  ok(r.j.sent === 1 && G.pushed.length === 1 && G.pushed[0][0] === good[0], "to:'owner' from the owner's own login reaches the owner's phone (and only the owner's)");
  G.pushed.length = 0;
  r = await push({ action: 'send', kind: 'team', title: 'Note', body: 'x' });
  ok(r.j.sent === 1 && G.pushed[0][0] === good[1], 'an ordinary alert still skips the person who sent it');
}

// ---------- 4. connecting Shopify ----------
{
  await load('shopify-auth');
  const h = handler;
  const link = (shop, more = {}, age = 5) => {
    const p = Object.entries({ shop, timestamp: String(Math.floor(Date.now() / 1000) - age), ...more }).sort(([a], [b]) => (a < b ? -1 : 1));
    const hmac = crypto.createHmac('sha256', 'sec').update(p.map(([k, v]) => k + '=' + v).join('&')).digest('hex');
    return 'https://fn/shopify-auth?' + new URLSearchParams([...p, ['hmac', hmac]]);
  };
  const open = async u => (await h(new Request(u))).headers.get('location');
  const GOOD = 'good.myshopify.com', EVIL = 'evil.myshopify.com', stateOf = u => new URL(u).searchParams.get('state');
  const conn = (o = {}) => ({ id: 1, shop: GOOD, access_token: 'GOODTOKEN', oauth_state: null, state_at: null, ...o });
  G.net = async () => ({ ok: true, json: async () => ({ access_token: 'NEW', scope: 's' }) });
  G.db = { shopify_conn: [conn()] };
  const row = () => G.db.shopify_conn[0];
  ok(/different-shop/.test(await open(link(EVIL))) && row().shop === GOOD && !row().oauth_state, 'a signed link for another shop changes nothing');
  ok(/expired/.test(await open(link(GOOD, {}, 3600))), 'an hour-old link is refused');
  ok(/bad-signature/.test(await open(link(GOOD).replace('good', 'evil'))), 'a changed link is refused');
  let u = await open(link(GOOD));
  ok(u.startsWith('https://' + GOOD + '/admin/oauth/authorize') && row().shop === GOOD && row().access_token === 'GOODTOKEN', 'the same shop can approve again');
  ok(/connected/.test(await open(link(GOOD, { code: 'c', state: stateOf(u) }))) && row().access_token === 'NEW', 'and finishes');
  ok(/expired/.test(await open(link(GOOD, { code: 'c', state: stateOf(u) }))), 'an answer works once');
  as('manager');
  const start = shop => h(new Request('https://fn/', { method: 'POST', body: JSON.stringify({ shop }) }));
  ok((await start(EVIL)).status === 403, 'only the owner starts it');
  as('owner');
  u = (await (await start('second.myshopify.com')).json()).url;
  ok(row().shop === GOOD, 'the owner started a move to another shop: until it is approved, the old one stays connected');
  ok(/expired|different-shop/.test(await open(link(EVIL, { code: 'c', state: stateOf(u) }))) && row().shop === GOOD, 'a third shop can\'t finish it');
  await open(link('second.myshopify.com', { code: 'c', state: stateOf(u) }));
  ok(row().shop === 'second.myshopify.com', 'the owner can move to another shop');
  G.db.shopify_conn[0] = conn({ shop: null, access_token: null });
  u = await open(link(GOOD));
  await open(link(GOOD, { code: 'c', state: stateOf(u) }));
  ok(row().shop === GOOD && row().access_token === 'NEW', 'a new store connects from its install link');
}

// ---------- 5. joining rewards ----------
{
  const rewards = await load('rewards');
  const join = (email, ip) => rewards({ action: 'join', email }, ip ? { 'x-forwarded-for': ip + ', 10.0.0.1' } : {});
  G.db = { rewards_members: [{ user_id: 'u', email: 'regular@test.local' }], rewards_join_log: [] };
  let n = 0;
  for (let i = 0; i < 60; i++) if ((await join('fake' + i + '@test.local', '203.0.113.9')).status === 200) n++;
  ok(n === 40 && G.db.users.length === 40, 'one address: 40 new sign-ups an hour, then it waits');
  ok((await join('new@test.local', '203.0.113.10')).status === 200, 'another address is fine');
  ok(!JSON.stringify(G.db.rewards_join_log).includes('203.0.113'), 'the address is never kept as it is');
  for (let i = 0; i < 120; i++) G.db.rewards_join_log.push({ email: 'flood' + i + '@test.local', at: new Date().toISOString() });
  const before = G.db.users.length;
  ok((await join('new2@test.local', '203.0.113.11')).status === 429 && (await join('regular@test.local', '203.0.113.12')).status === 200 && G.db.users.length === before, 'during a flood a member still gets in, and new ones wait');
  for (let i = 0; i < 3; i++) await join('regular@test.local');
  ok((await join('regular@test.local')).status === 429, 'one email still gets 4 tries an hour');
}

// ---------- 6. what a pay link brought in ----------
{
  const sync = await load('shopify-sync');
  as('staff');
  G.db = { shopify_conn: [{ id: 1, shop: 'good.myshopify.com', access_token: 't', scope: '' }], pay_links: [] };
  const id = 'gid://shopify/DraftOrder/7';
  G.net = async () => { const data = { nodes: [{ id, status: 'COMPLETED', order: { name: '#9', createdAt: '2026-12-24', displayFinancialStatus: 'PAID', netPaymentSet: { shopMoney: { amount: '0.01' } } } }] }; const t = JSON.stringify({ data }); return { ok: true, status: 200, headers: new Headers(), json: async () => ({ data }), text: async () => t }; };
  const r = await sync({ action: 'paylink-check', ids: [id] });
  ok(r.j.paid && JSON.stringify(r.j.paid[id]) === '{"order":"#9","at":"2026-12-24","status":"PAID","paid":0.01}', 'paylink-check: says how many dollars came in, next to what it said before');
  // a whole order taken in the app: one draft order, a line per book, and it can be taken back until it is paid
  G.db = { shopify_conn: [{ id: 1, shop: 'good.myshopify.com', access_token: 't', scope: 'write_draft_orders' }], pay_links: [], shopify_sync_log: [] };
  const sent = [];
  let draft = { status: 'OPEN', order: null };
  G.net = async (u, o) => {
    const q = JSON.parse(o.body), x = q.query;
    sent.push(q);
    const data = /draftOrderCreate/.test(x) ? { draftOrderCreate: { draftOrder: { id, name: '#D7', invoiceUrl: 'https://good.myshopify.com/1/invoices/abc', totalPriceSet: { shopMoney: { amount: '31.65' } } }, userErrors: [] } }
      : /draftOrderDelete/.test(x) ? { draftOrderDelete: { deletedId: id, userErrors: [] } }
        : /draftOrder\(/.test(x) ? { draftOrder: draft } : { shop: { currencyCode: 'USD' } };
    return { ok: true, status: 200, headers: new Headers(), json: async () => ({ data }), text: async () => JSON.stringify({ data }) };
  };
  const lines = [{ title: 'Special order (paid in full): Hatchet', qty: 2, price: 9.99, taxable: true }, { title: 'Special order deposit: Holes', qty: 1, price: 5, taxable: false }];
  as('staff');
  let p = await sync({ action: 'paylink', lines, note: 'Special order for Pat' });
  const li = sent.at(-1).variables.input.lineItems;
  ok(p.j.id === id && p.j.total === 31.65 && li.length === 2 && li[0].quantity === 2 && li[0].taxable && !li[1].taxable && li.every(l => l.requiresShipping === false && l.customAttributes[0].key === '_order'), 'paylink: a whole order is one draft with a line per book, no tax on a deposit');
  ok(G.db.pay_links.length === 1 && G.db.pay_links[0].price === 24.98, 'paylink: and it is written down once, with the sum');
  await sync({ action: 'paylink', lines: [{ ...lines[0], taxable: false }] });
  ok(sent.at(-1).variables.input.lineItems[0].taxable === true, 'paylink: a book paid in full always has tax, whatever the browser says');
  G.noInsert = 'pay_links';
  p = await sync({ action: 'paylink', lines });
  G.noInsert = '';
  ok(p.status === 502 && !p.j.url && /draftOrderDelete/.test(sent.at(-1).query), 'paylink: one that can’t be written down is undone, not handed out');
  const n = sent.length, bad = [];
  for (const l of [[], [{ title: 'Gift card', qty: 1, price: 5 }], [{ ...lines[0], price: -1 }], [{ ...lines[0], qty: 0.5 }], [{ ...lines[0], qty: 20, price: 99 }], [null], Array(41).fill(lines[1])]) bad.push((await sync({ action: 'paylink', lines: l })).status);
  ok(bad.every(x => x === 400) && sent.length === n, 'paylink: odd lines never reach Shopify ' + bad);
  ok((await sync({ action: 'paylink-cancel', id: 'gid://shopify/DraftOrder/8' })).status === 404 && (await sync({ action: 'paylink-cancel', id: '8' })).status === 400 && sent.length === n, 'paylink-cancel: only links made here');
  ok((await sync({ action: 'paylink-cancel', id })).j.ok && /draftOrderDelete/.test(sent.at(-1).query), 'paylink-cancel: an unpaid one is taken back');
  draft = { status: 'COMPLETED', order: { name: '#9' } };
  p = await sync({ action: 'paylink-cancel', id });
  ok(p.status === 409 && p.j.error === 'paid' && !/draftOrderDelete/.test(sent.at(-1).query), 'paylink-cancel: a paid one is left alone');
  as(null);
  ok((await sync({ action: 'paylink-cancel', id })).status === 403, 'paylink-cancel: not without the team');
}

// ---------- 7. the front desk's photo allowance ----------
{
  const doc = await load('doc-import');
  const kind = async (role, mode) => { as(role); G.rpcs.length = 0; await doc({ mode, image: 'data:image/jpeg;base64,AAAA' }); return (G.rpcs.find(x => x[0] === 'ai_take') || [])[1]?.p_kind; };
  ok((await kind('staff', 'stack')) === 'counter-photo' && (await kind('staff', 'newitem')) === 'counter-photo', 'front desk photos use their own small allowance');
  ok((await kind('lead', 'stack')) === 'shelf' && (await kind('lead', 'shelf')) === 'shelf' && (await kind('staff', 'receipt')) === 'receipt', 'everything else counts as before');
}

fs.rmSync(TMP, { recursive: true, force: true });
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
