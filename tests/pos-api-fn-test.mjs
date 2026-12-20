// Run: node --experimental-strip-types tests/pos-api-fn-test.mjs   (Node 22+)
// The "pos-api" Edge Function (Shopify POS buttons) with a fake database, a fake Open Library and Shopify-style session
// tokens: only our app's tokens for this store get in; a spoken ask becomes a quote with shipping, margin, arrival and the
// read-back; stock check finds by ISBN and by words; save puts the request on the shared "wants" list.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// ---------- fakes ----------
const DB = {
  shopify_conn: [{ id: 1, shop: 'blessed-fig.myshopify.com' }],
  app_docs: [{ key: 'listorders', version: 3, data: { main: { set: { target: 0.5, channels: {}, deposit: 0.5 } } } }, { key: 'wants', version: 7, data: { list: [{ id: 'old', title: 'Old one' }] } }],
  shopify_variants: [
    { product_title: 'Red Rising', variant_title: 'Default Title', price: 18.99, available: 2, barcode: '9780345539786', sku: '', status: 'ACTIVE' },
    { product_title: 'Spy x Family, Vol. 3', variant_title: 'Default Title', price: 9.99, available: 0, barcode: '9781974718214', sku: '', status: 'ACTIVE' }],
};
function q(table) {
  let rows = (DB[table] || []).slice(); const st = { table, write: null };
  const api = {
    select() { return api; }, eq(k, v) { rows = rows.filter(r => r[k] === v); st.eq = st.eq || []; st.eq.push([k, v]); return api; },
    or(expr) { const alts = expr.split(',').map(x => x.split('.eq.')); rows = rows.filter(r => alts.some(([k, v]) => String(r[k]) === v)); return api; },
    ilike(k, pat) { const w = pat.replace(/%/g, '').toLowerCase(); rows = rows.filter(r => String(r[k]).toLowerCase().includes(w)); return api; },
    order() { return api; }, limit(n) { rows = rows.slice(0, n); return api; },
    single() { return Promise.resolve({ data: rows[0] || null }); }, maybeSingle() { return Promise.resolve({ data: rows[0] || null }); },
    then(res) { return Promise.resolve({ data: rows }).then(res); },
    update(v) { const f = []; const u = { eq(k, val) { f.push([k, val]); return u; }, select() { const r = DB[table].find(x => f.every(([k, val]) => x[k] === val)); if (r) Object.assign(r, v); return Promise.resolve({ data: r ? [r] : [], error: null }); } }; return u; },
    insert(v) { DB[table].push(v); return Promise.resolve({ error: null }); },
  };
  return api;
}
fs.writeFileSync('/tmp/pos-fake-sb.mjs', 'export const createClient = () => ({ from: globalThis.__fakeFrom });');
globalThis.__fakeFrom = q;
const SECRET = 'shpss_test_secret', CLIENT = 'client123';
let handler = null;
const ENV = { POS_PLAN_CACHE_MS: '0', SHOPIFY_CLIENT_SECRET: SECRET, SHOPIFY_CLIENT_ID: CLIENT, SUPABASE_URL: 'x', SUPABASE_SERVICE_ROLE_KEY: 'y' };
globalThis.Deno = { env: { get: k => ENV[k] }, serve: fn => { handler = fn; } };
const realFetch = globalThis.fetch;
let SUBS = [];
globalThis.fetch = async url => {
  if (String(url).includes('/admin/api/')) return { status: 200, json: async () => ({ data: { shop: { name: 'The Blessed Fig Tree' }, currentAppInstallation: { activeSubscriptions: SUBS },
    order: { name: '#1050', createdAt: '2026-12-01T10:00:00Z', displayFinancialStatus: 'PAID', returns: { nodes: [] },
      lineItems: { nodes: [{ title: 'Dune', variantTitle: 'Default Title', quantity: 2, refundableQuantity: 1, originalUnitPriceSet: { shopMoney: { amount: '10.00' } } }] },
      transactions: [{ kind: 'SALE', status: 'SUCCESS', gateway: 'cash', amountSet: { shopMoney: { amount: '21.10' } } }, { kind: 'SALE', status: 'FAILURE', gateway: 'shopify_payments', amountSet: { shopMoney: { amount: '21.10' } } }] } } }) };
  if (String(url).includes('openlibrary.org')) return { json: async () => ({ docs: [
    { title: 'The Wandering Inn', author_name: ['pirateaba'], isbn: ['9781982143695', '1982143692'], publisher: ['Simon & Schuster'], first_publish_year: 2022 },
    { title: 'Wandering Inn fan guide', author_name: ['Someone'], isbn: [], publisher: [] }] }) };
  return realFetch(url);
};
// build the module with test imports
const src = fs.readFileSync(path.join(ROOT, 'supabase/functions/pos-api/index.ts'), 'utf8')
  .replace('"npm:@supabase/supabase-js@2"', '"/tmp/pos-fake-sb.mjs"').replace('"../_shared/orderrules.js"', '"/tmp/pos-orderrules.mjs"');
fs.copyFileSync(path.join(ROOT, 'supabase/functions/_shared/orderrules.js'), '/tmp/pos-orderrules.mjs');
fs.writeFileSync('/tmp/pos-api.mts', src);
await import('/tmp/pos-api.mts');

const b64u = b => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const tok = (o = {}) => { const h = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' })), now = Math.floor(Date.now() / 1000);
  const p = b64u(JSON.stringify(Object.assign({ iss: 'https://blessed-fig.myshopify.com/admin', dest: 'https://blessed-fig.myshopify.com', aud: CLIENT, sub: '42', exp: now + 60, nbf: now - 5 }, o)));
  const sig = b64u(crypto.createHmac('sha256', o.__secret || SECRET).update(h + '.' + p).digest()); return h + '.' + p + '.' + sig; };
const call = async (body, token = tok()) => { const r = await handler(new Request('https://fn/pos-api', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(body) })); return { status: r.status, j: await r.json() }; };

// ---------- who gets in ----------
ok((await call({ action: 'stock', q: 'red' }, 'nope')).status === 401, 'no token: 401');
ok((await call({ action: 'stock', q: 'red' }, tok({ __secret: 'other' }))).status === 401, 'token signed with another secret: 401');
ok((await call({ action: 'stock', q: 'red' }, tok({ aud: 'someone-else' }))).status === 401, 'token for another app: 401');
ok((await call({ action: 'stock', q: 'red' }, tok({ exp: Math.floor(Date.now() / 1000) - 100 }))).status === 401, 'expired token: 401');
ok((await call({ action: 'stock', q: 'red' }, tok({ dest: 'https://other-store.myshopify.com' }))).status === 403, 'token for another store: 403');

// ---------- stock check ----------
let r = await call({ action: 'stock', q: '978-0-345-53978-6' });
ok(r.status === 200 && r.j.items.length === 1 && r.j.items[0].here === 2 && r.j.items[0].price === 18.99, 'stock by ISBN with dashes: 2 here at $18.99');
r = await call({ action: 'stock', q: 'spy family' });
ok(r.j.items.length === 1 && r.j.items[0].here === 0 && /Spy x Family/.test(r.j.items[0].title), 'stock by words: Spy x Family, 0 here');

// ---------- quote from spoken words ----------
r = await call({ action: 'quote', text: 'she wants the first wandering inn by christmas, used is fine, for Heidi', list: 24.99 });
const Q = r.j;
ok(r.status === 200 && Q.isbn === '9781982143695' && Q.said.usedOk && Q.said.name === 'Heidi' && /^\d{4}-12-2[23]$/.test(Q.needBy), 'spoken ask -> ISBN from Open Library, used OK, name, needed-by Christmas');
ok(Q.options.length >= 2 && Q.options.every(o => 'ship' in o && 'charge' in o && 'fit' in o), 'every option has shipping, a price to charge and in-time');
ok(Q.options.some(o => o.used), 'used sellers listed because used is fine');
ok(Q.price >= 24.99 && Math.abs(Q.deposit - Q.price / 2) < 0.01, 'price never under list; deposit = store setting (50%)');
ok(/special order/.test(Q.readBack.text) && /Used books vary/.test(Q.readBack.text) === !!(Q.options.find(o => o.id === Q.pick) || {}).used, 'read-back has the statement (used line only for a used pick)');
r = await call({ action: 'quote', text: 'red rising by pierce brown', isbn: '9780345539786' });
ok(r.j.shelf && r.j.shelf.here === 2 && r.j.list === 18.99, 'already on the shelf: count shown, list price from Shopify');

// ---------- save ----------
r = await call({ action: 'save', req: { title: 'The Wandering Inn', isbn: '9781982143695', name: 'Heidi', contact: '715-555-0100', price: 24.99, deposit: 12.5, said: Q.readBack.text, agreed: true, pick: { id: 'faire', t: 'Faire', cost: 13.49 } } });
const wants = DB.app_docs.find(x => x.key === 'wants');
ok(r.j.ok && wants.version === 8 && wants.data.list[0].title === 'The Wandering Inn' && wants.data.list[0].status === 'request' && wants.data.list[0].via === 'Shopify POS' && wants.data.list[0].by === 'POS staff 42' && wants.data.list[1].id === 'old', 'save: request on top of the shared list, version bumped, staff id not name, old items kept');
ok((await call({ action: 'save', req: {} })).status === 400, 'save without a title: 400');
ok((await call({ action: 'nope' })).status === 400, 'unknown action: 400');
DB.app_docs.find(x => x.key === 'wants').data.list.forEach(x => { x.site = x.site || 'main'; });
r = await call({ action: 'summary' });
ok(r.j.open.length === 1 && r.j.open[0].title === 'The Wandering Inn' && r.j.open[0].name === 'Heidi' && !('contact' in r.j.open[0]), 'summary for the admin page: open requests, no phone numbers');

// ---------- special-order tracker + alarm ----------
r = await call({ action: 'plan' });
ok(r.j.plan === 'pro' && r.j.has.includes('quote'), 'billing off (our own store): Pro, everything unlocked');
const saved = DB.app_docs.find(x => x.key === 'wants').data.list[0];
r = await call({ action: 'move', id: saved.id, to: 'paid' });
ok(r.j.ok && saved.paid && saved.paidAt && saved.log[0].by === 'POS staff 42', 'deposit rung: marked paid, logged by staff id');
r = await call({ action: 'guide-ev', g: 'giftcard', s: 'code', k: 'stuck', d: 'p1' });
const pg = DB.app_docs.find(x => x.key === 'posguide');
ok(r.j.ok && pg.data.ev[0].g === 'giftcard' && pg.data.ev[0].k === 'stuck' && pg.data.ev[0].r === 'pos', 'Help me: stuck step counted for the owner (no names)');
ok((await call({ action: 'guide-ev', g: 'x', k: 'hack' })).status === 400, 'Help me: unknown event refused');
saved.paidAt = new Date(Date.now() - 30 * 3600000).toISOString();
r = await call({ action: 'track' });
const first = r.j.open[0];
ok(first.id === saved.id && first.alarms.some(a => a.k === 'paid' && a.level === 'red') && r.j.red === 1, 'PAID but not ordered after a day: red alarm on top');
ok((await call({ action: 'move', id: saved.id, to: 'told' })).status === 400, 'can\'t mark "told" before it is here');
ok((await call({ action: 'move', id: 'nope', to: 'here' })).status === 400, 'unknown order: 400');
r = await call({ action: 'move', id: saved.id, to: 'ordered', ref: 'Faire YV9' });
ok(r.j.stage === 'ordered' && saved.status === 'special' && saved.ref === 'Faire YV9', 'marked ordered with the order number: same status the app uses');
r = await call({ action: 'track' });
ok(!r.j.open[0].alarms.some(a => a.k === 'paid') && r.j.red === 0, 'alarm clears once ordered');
for (const to of ['here', 'told', 'picked']) await call({ action: 'move', id: saved.id, to });
r = await call({ action: 'track' });
ok(saved.pickedAt && !r.j.open.some(x => x.id === saved.id), 'here -> told -> picked up: off the board');
r = await call({ action: 'summary' });
ok(Array.isArray(r.j.alarms) && r.j.alarms.every(a => a.contact === ''), 'admin summary alarms carry no phone numbers');
// ---------- return guide + opening check ----------
DB.shopify_conn[0].access_token = 'shpat_x';
r = await call({ action: 'order', id: 'gid://shopify/Order/5551234' });
ok(r.status === 200 && r.j.order.lines[0].left === 1 && r.j.order.lines[0].title === 'Dune' && r.j.order.paid.length === 1 && r.j.order.paid[0].gateway === 'cash' && r.j.days === 30, 'order for the return guide: returnable count, successful payments only, store days');
ok(!JSON.stringify(r.j).match(/email|phone/i), 'order for the return guide: no customer contact');
ok((await call({ action: 'order', id: '' })).status === 400, 'order without an id: 400');
r = await call({ action: 'opened', checks: { internet: true, reader: false }, device: 'Counter iPad' });
const po = DB.app_docs.find(x => x.key === 'posopen');
ok(r.j.ok && po && po.data.list[0].reader === false && po.data.list[0].printer === null && po.data.list[0].device === 'Counter iPad', 'opening check saved for the owner (unchecked stays empty)');
r = await call({ action: 'opened', checks: { internet: true }, st: { printer: 'bad', backup: 'warn', 'x y': 'ok', list: 'evil' } });
ok(r.j.ok && JSON.stringify(po.data.list[0].st) === '{"printer":"bad","backup":"warn"}', 'opening check keeps the green/yellow/red per item (only known words)');
// self-check from the server side
const tday = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
DB.shopify_sync_log = [{ at: '2026-12-21T14:40:00Z', ok: true }];
DB.app_docs.push({ key: 'shifts', version: 1, data: { v: 1, team: { main: [] }, lists: {}, checks: { ['main:' + tday]: { open0: true, open2: true, close0: true } },
  sched: { main: [{ id: 'a', date: tday, start: '14:00', end: '19:00', who: 'Sam Lee' }, { id: 'b', date: tday, start: '10:00', end: '15:30', who: 'June Park' }, { id: 'c', date: '2020-01-01', start: '10:00', end: '11:00', who: 'Old' }] } } });
DB.app_docs.push({ key: 'backupran', version: 1, data: { at: '2026-12-21T08:00:00Z' } });
r = await call({ action: 'health' });
ok(r.status === 200 && r.j.shopify.ok && r.j.shopify.name === 'The Blessed Fig Tree' && r.j.shopify.syncAt === '2026-12-21T14:40:00.000Z', 'health: Shopify link checked live + last stock sync');
ok(r.j.list.std && r.j.list.done === 2 && r.j.sched.n === 2 && r.j.sched.lines.join('|') === 'June 10am–3:30pm|Sam 2pm–7pm', 'health: standard opening list with 2 ticked, today\'s shifts by first name in time order');
ok(r.j.backup.at === '2026-12-21T08:00:00Z' && r.j.desk.used === false && !/Lee|Park/.test(JSON.stringify(r.j)), 'health: last backup, no desk station yet, first names only');
DB.shopify_conn[0].access_token = '';
r = await call({ action: 'health' });
ok(!r.j.shopify.ok && /isn't connected/.test(r.j.shopify.why), 'health: no Shopify token = not connected, said plainly');
DB.shopify_conn[0].access_token = 'shpat_x';
// ---------- plans (billing on, like an App Store store) ----------
ENV.POS_BILLING = 'on'; DB.shopify_conn[0].access_token = 'shpat_x';
SUBS = [{ name: 'Special orders', status: 'ACTIVE' }];
ok((await call({ action: 'track' })).status === 200, 'Special orders plan: tracker works');
r = await call({ action: 'quote', text: 'red rising' });
ok(r.status === 402 && r.j.needs === 'pro', 'Special orders plan: Customer order needs Pro (402)');
SUBS = [];
ok((await call({ action: 'stock', q: 'red' })).status === 200 && (await call({ action: 'track' })).status === 402, 'no plan: Stock check free, tracker locked');
SUBS = [{ name: 'Pro', status: 'ACTIVE' }];
ok((await call({ action: 'quote', text: 'red rising', isbn: '9780345539786' })).status === 200, 'Pro: Customer order works');
// plan is remembered for a while so lookups don't wait on Shopify every time
ENV.POS_PLAN_CACHE_MS = '600000'; SUBS = [{ name: 'Pro', status: 'ACTIVE' }];
await call({ action: 'track' }); SUBS = [];
ok((await call({ action: 'track' })).status === 200, 'plan remembered between calls (no second Shopify call)');
ENV.POS_PLAN_CACHE_MS = '0';
ENV.POS_BILLING = 'off';

console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
