// Run: node --experimental-strip-types --no-warnings tests/pos-paid-test.mjs
// Dec 24 2026 stress test, the last two serious findings. Both run the real server functions on made-up data:
//   A. an order reads paid only once its sale is finished in Shopify (shopify-sync), not when it goes in the cart
//   B. a new Send to desk question reaches the phones that ticked it, once, and no others (push-send)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pospaid-'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// ---------- a small made-up database ----------
const DB = { shopify_conn: [{ id: 1, shop: 'made-up.myshopify.com', access_token: 't', cron_key: 'timer-key', orders_at: '2026-12-24T00:00:00Z', checkout_from: 'x', full_at: new Date().toISOString(), scope: '' }],
  app_docs: [], shopify_order_lines: [], shopify_orders: [], shopify_sync_log: [], push_keys: [{ id: 1, public_key: 'pub', private_key: 'priv' }],
  desk_members: [{ email: 'owner@x', role: 'owner' }, { email: 'mgr@x', role: 'manager' }, { email: 'clerk@x', role: 'staff' }],
  push_subs: [{ id: 1, email: 'owner@x', endpoint: 'https://fcm.googleapis.com/owner', kinds: ['desk', 'orders'] }, { id: 2, email: 'mgr@x', endpoint: 'https://fcm.googleapis.com/mgr-off', kinds: ['orders'] }, { id: 3, email: 'clerk@x', endpoint: 'https://fcm.googleapis.com/clerk', kinds: ['desk'] }] };
let clash = 0; // how many saves of the orders list lose the race to someone else first
function from(table) {
  let rows = (DB[table] ||= []).slice(), patch = null; const eqs = [];
  const run = () => { if (patch) { if (table === 'app_docs' && clash > 0) { clash--; rows.forEach(r => r.version++); return { data: [], error: null }; } rows.forEach(r => Object.assign(r, patch)); } return { data: structuredClone(rows), error: null }; };
  const q = { select: () => q, gte: () => q, ilike: () => q, order: () => q, limit: () => q, eq(k, v) { eqs.push([k, v]); rows = rows.filter(r => r[k] === v); return q; }, in(k, v) { rows = rows.filter(r => v.includes(r[k])); return q; }, contains(k, v) { rows = rows.filter(r => v.every(x => r[k].includes(x))); return q; },
    update(v) { patch = structuredClone(v); return q; }, delete: () => q, async upsert() { return { error: null }; }, async insert(v) { DB[table].push(structuredClone(v)); return { error: null }; },
    async single() { return { data: run().data[0] ?? null, error: null }; }, async maybeSingle() { return { data: run().data[0] ?? null, error: null }; }, then: (a, b) => Promise.resolve(run()).then(a, b) };
  return q;
}
globalThis.__sb = { from, rpc: async () => ({ data: 0, error: null }) };
const __sent = (globalThis.__sent = []);
fs.writeFileSync(path.join(TMP, 'sb.mjs'), 'export const createClient = () => globalThis.__sb;');
fs.writeFileSync(path.join(TMP, 'wp.mjs'), 'export default { setVapidDetails() {}, async sendNotification(s, p, o) { globalThis.__sent.push([s.endpoint, JSON.parse(p), o]); } };');
const env = { SUPABASE_URL: 'https://fn', SUPABASE_SERVICE_ROLE_KEY: 'k', SUPABASE_ANON_KEY: 'a', SHOPIFY_CLIENT_SECRET: 's', SHOPIFY_CLIENT_ID: 'c' };
const fns = {}; let cur = '';
globalThis.Deno = { env: { get: k => env[k] }, serve: f => { fns[cur] = f; } };
for (const n of ['pos-api', 'shopify-sync', 'push-send']) {
  cur = n;
  const shared = f => { fs.copyFileSync(path.join(ROOT, 'supabase/functions/_shared', f), path.join(TMP, f.replace('.js', '.mjs'))); return '"./' + f.replace('.js', '.mjs') + '"'; };
  const src = fs.readFileSync(path.join(ROOT, 'supabase/functions', n, 'index.ts'), 'utf8').replace(/"npm:@supabase[^"]*"/, '"./sb.mjs"').replace(/"npm:web-push[^"]*"/, '"./wp.mjs"').replace(/"\.\.\/_shared\/(\w+\.js)"/g, (m, f) => shared(f)).replace('"../_shared/shopify-token.ts"', '"./token.mts"');
  fs.copyFileSync(path.join(ROOT, 'supabase/functions/_shared/shopify-token.ts'), path.join(TMP, 'token.mts'));
  fs.writeFileSync(path.join(TMP, n + '.mts'), src);
  await import(path.join(TMP, n + '.mts'));
}
// Shopify, and the call from pos-api to push-send
let shopOrders = [], tagsWork = true, pushDown = false, tagAsks = 0;
globalThis.fetch = async (url, o) => {
  if (String(url).endsWith('/functions/v1/push-send')) { if (pushDown) throw new Error('down'); return fns['push-send'](new Request('https://fn/x', o)); }
  const { query, variables } = JSON.parse(o.body), m = a => ({ shopMoney: { amount: String(a) } });
  if (/customAttributes/.test(query)) { tagAsks++; if (!tagsWork) return { ok: true, status: 200, json: async () => ({ errors: [{ message: 'no' }] }) };
    const s = shopOrders.find(x => x.id === variables.id); return { ok: true, status: 200, json: async () => ({ data: { order: { lineItems: { nodes: s.lines.map((l, i) => ({ id: s.id + i, customAttributes: l.tag ? [{ key: '_order', value: l.tag }] : [] })) } } } }) }; }
  return { ok: true, status: 200, json: async () => ({ data: { shop: { ianaTimezone: 'America/Chicago' }, orders: { pageInfo: { hasNextPage: false }, edges: shopOrders.map(s => ({ node: { id: s.id, name: s.name, createdAt: s.at, updatedAt: s.at, cancelledAt: s.cancelled ? s.at : null, displayFinancialStatus: s.status || 'PAID', transactions: [],
    lineItems: { edges: s.lines.map((l, i) => ({ node: { id: s.id + i, title: l.title, currentQuantity: l.qty ?? 1, originalTotalSet: m(6), discountedTotalSet: m(6) } })) } } })) } } }) };
};
const b64 = x => Buffer.from(x).toString('base64url');
async function token() { const now = Math.floor(Date.now() / 1000), h = b64('{"alg":"HS256","typ":"JWT"}'), p = b64(JSON.stringify({ iss: 'https://made-up.myshopify.com/admin', dest: 'https://made-up.myshopify.com', aud: 'c', sub: '9', exp: now + 60, nbf: now - 5 }));
  const { createHmac } = await import('node:crypto'); return h + '.' + p + '.' + createHmac('sha256', 's').update(h + '.' + p).digest('base64url'); }
const pos = async b => (await fns['pos-api'](new Request('https://fn/x', { method: 'POST', headers: { Authorization: 'Bearer ' + (await token()) }, body: JSON.stringify(b) }))).json();
const sync = async () => (await fns['shopify-sync'](new Request('https://fn/x', { method: 'POST', headers: { 'x-sync-key': 'timer-key' }, body: '{"action":"orders"}' }))).json();
const list = () => DB.app_docs.find(d => d.key === 'wants').data.list, get = id => list().find(x => x.id === id);
const now = new Date().toISOString(), line = t => ({ title: t, order: 1, state: 'ok', price: 20, list: 20, isbn: '', pick: { id: 'direct', t: 'PRH', cost: 10, at: '2027-01-02' } });
const save = async (rid, ...t) => (await pos({ action: 'saveall', rid, name: 'Pat', lines: t.map(line) })).ids;
const dep = t => 'Special order deposit: ' + t + ', about Sat Jan 2';
const open = async id => (await pos({ action: 'track' })).open.find(o => o.id === id);

// ---------- A. paid means paid ----------
{ const [a, b] = await save('aaa', 'Dune', 'Emma');
  await pos({ action: 'move', ids: [a, b], to: 'cart', titles: [dep('Dune'), dep('Emma')] });
  ok(get(a).cartAt && !get(a).paid && !(await open(a)).paid, 'in the cart, checkout not finished: the order does not read paid');
  shopOrders = [{ id: 'gid://shopify/Order/1', name: '#1', at: now, lines: [{ title: 'Bookmark' }] }]; tagAsks = 0; await sync();
  ok(!get(a).paid && tagAsks === 0, 'someone else\'s sale changes nothing, and costs Shopify no extra question');
  clash = 2;
  shopOrders = [{ id: 'gid://shopify/Order/2', name: '#2', at: now, lines: [{ title: dep('Dune'), tag: a }, { title: dep('Emma'), tag: b + ':full' }] }];
  const r = await sync();
  ok(get(a).paid && !get(a).paidFull && get(b).paid && get(b).paidFull && get(a).sale === '#2' && /2 customer orders paid/.test(r.notes.join()), 'the finished sale marks both paid, deposit and in full told apart, even when others are saving');
  const v = DB.app_docs[0].version; await sync(); ok(DB.app_docs[0].version === v, 'the same sale read again writes nothing');
  await pos({ action: 'move', ids: [a], to: 'cart', titles: ['x'] }); ok(get(a).paid && get(a).cartTitle !== 'x', 'a late "in the cart" can\'t undo paid'); }
{ const [a] = await save('bbb', 'Hobbit'), [b] = await save('ccc', 'Hobbit'), [c] = await save('ddd', 'Lone Title');
  await pos({ action: 'move', ids: [a], to: 'cart', titles: [dep('Hobbit')] }); await pos({ action: 'move', ids: [b], to: 'cart', titles: [dep('Hobbit')] }); await pos({ action: 'move', ids: [c], to: 'cart', titles: [dep('Lone Title')] });
  tagsWork = false; shopOrders = [{ id: 'gid://shopify/Order/3', name: '#3', at: now, lines: [{ title: dep('Hobbit') }, { title: dep('Lone Title') }] }]; await sync();
  ok(get(c).paid && !get(a).paid && !get(b).paid, 'no hidden tag: the exact title finds the order, and two that look alike are left for a person');
  tagsWork = true; for (const bad of [{ cancelled: true }, { status: 'PENDING' }, { status: 'VOIDED' }]) { shopOrders = [{ id: 'gid://shopify/Order/4', name: '#4', at: now, lines: [{ title: dep('Hobbit'), tag: a }], ...bad }]; await sync(); }
  ok(!get(a).paid, 'a cancelled, unpaid or voided sale never marks an order paid');
  get(a).cartAt = new Date(Date.now() - 2 * 36e5).toISOString();
  ok((await open(a)).alarms.some(x => /no payment seen/.test(x.t)) && !(await open(b)).alarms.length, 'backed out: after an hour the board says no payment was seen');
  await pos({ action: 'move', id: a, to: 'paid' }); ok(!(await open(a)).alarms.length && (await open(a)).paid, 'a person can still mark the deposit paid by hand'); }

// ---------- B. the phone alert ----------
{ __sent.length = 0;
  const one = { action: 'desk-ask', rid: 'q1', kind: 'ok', text: 'Dune 10% off? call 715-555-0100' };
  const r = await pos(one); await pos(one);
  ok(r.ok && __sent.length === 1 && __sent[0][0] === 'https://fcm.googleapis.com/owner', 'one question, one alert, only to the phone that ticked it; a repeat doesn\'t buzz again');
  ok(/needs an OK/.test(__sent[0][1].title) && __sent[0][1].href === '#/desk' && !/0100/.test(__sent[0][1].body) && __sent[0][2].urgency === 'high', 'the alert says what it is about, opens the Desk screen, and carries no phone number');
  DB.push_subs[0].kinds = ['orders']; await pos({ ...one, rid: 'q2' }); ok(__sent.length === 1, 'unticked: no alert');
  DB.push_subs[0].kinds = ['desk']; pushDown = true; const d = await pos({ ...one, rid: 'q3' }); ok(d.ok && d.id, 'alerts down: the question still goes through');
  const bad = await fns['push-send'](new Request('https://fn/x', { method: 'POST', headers: { 'x-sync-key': 'guess' }, body: '{"action":"desk","text":"x"}' })); ok(bad.status === 401 && __sent.length === 1, 'nobody without the server\'s key can send one'); }
{ const lists = ['push.sql', 'go-live-everything.sql'].map(f => /push_subs_kinds_check\s+check \(kinds <@ array\[([^\]]*)\]/.exec(fs.readFileSync(path.join(ROOT, 'supabase', f), 'utf8'))[1]);
  ok(lists.every(l => /'desk'/.test(l)) && /\['desk',/.test(fs.readFileSync(path.join(ROOT, 'app/notify.js'), 'utf8')), 'the on/off tick is on the Alerts screen and the database accepts it'); }

fs.rmSync(TMP, { recursive: true, force: true });
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
