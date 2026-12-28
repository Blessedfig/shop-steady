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
    gte(k, v) { rows = rows.filter(r => r[k] >= v); return api; },
    or(expr) { if (/\.in\.\(/.test(expr)) { const sets = [...expr.matchAll(/(\w+)\.in\.\(([^)]*)\)/g)]; rows = rows.filter(r => sets.some(m => m[2].split(',').includes(String(r[m[1]])))); return api; }
      const alts = expr.split(',').map(x => x.split('.eq.')); rows = rows.filter(r => alts.some(([k, v]) => String(r[k]) === v)); return api; },
    ilike(k, pat) { const re = new RegExp(pat.replace(/%/g, '').replace(/_/g, '.'), 'i'); rows = rows.filter(r => re.test(String(r[k]))); return api; },
    order() { return api; }, limit(n) { rows = rows.slice(0, n); return api; },
    single() { return Promise.resolve({ data: rows[0] || null }); }, in(k, vs) { rows = rows.filter(r => vs.includes(r[k])); return api; }, like(k, p) { const w = p.replace(/%/g, ''); rows = rows.filter(r => String(r[k]).startsWith(w)); return api; },
    maybeSingle() { return Promise.resolve({ data: rows[0] || null }); },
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
let olCalls = 0;
let SUBS = [];
globalThis.fetch = async url => {
  if (String(url).includes('/admin/api/')) return { json: async () => ({ data: { currentAppInstallation: { activeSubscriptions: SUBS },
    order: { name: '#1050', createdAt: '2026-12-01T10:00:00Z', displayFinancialStatus: 'PAID', returns: { nodes: [] },
      lineItems: { nodes: [{ title: 'Dune', variantTitle: 'Default Title', quantity: 2, refundableQuantity: 1, originalUnitPriceSet: { shopMoney: { amount: '10.00' } } }] },
      transactions: [{ kind: 'SALE', status: 'SUCCESS', gateway: 'cash', amountSet: { shopMoney: { amount: '21.10' } } }, { kind: 'SALE', status: 'FAILURE', gateway: 'shopify_payments', amountSet: { shopMoney: { amount: '21.10' } } }] } } }) };
  if (String(url).includes('openlibrary.org')) { olCalls++; } if (String(url).includes('openlibrary.org')) return { ok: true, json: async () => ({ docs: [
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
ok(r.status === 200 && Q.isbn === '9781982143695' && Q.said.usedOk && Q.said.name === 'Heidi' && /^\d{4}-12-2[2-5]$/.test(Q.needBy), 'spoken ask -> ISBN from Open Library, used OK, name, needed-by Christmas');
ok(Q.options.length >= 2 && Q.options.every(o => 'ship' in o && 'charge' in o && 'fit' in o), 'every option has shipping, a price to charge and in-time');
ok(Q.options.some(o => o.used), 'used sellers listed because used is fine');
ok(Q.price >= 24.99 && Math.abs(Q.deposit - Q.price / 2) < 0.01, 'price never under list; deposit = store setting (50%)');
ok(/special order/.test(Q.readBack.text) && /Used books vary/.test(Q.readBack.text) === !!(Q.options.find(o => o.id === Q.pick) || {}).used, 'read-back has the statement (used line only for a used pick)');
{ const before = olCalls; const again = await call({ action: 'quote', text: 'she wants the first wandering inn by christmas, used is fine, for Heidi', list: 24.99 });
  ok(again.j.isbn && olCalls === before, 'the same words again: Open Library answer reused, no second wait'); }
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
ok(r.status === 400 && r.j.code === 'needs-ok' && /owner's OK/.test(r.j.error) && saved.status === 'request' && !saved.orderedAt, 'waiting for the owner\'s OK: a register can\'t mark it ordered');
saved.status = 'buying'; // the owner says OK in the app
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
// ---------- plans (billing on, like an App Store store) ----------
ENV.POS_BILLING = 'on'; DB.shopify_conn[0].access_token = 'shpat_x';
SUBS = [{ name: 'Special orders', status: 'ACTIVE' }];
ok((await call({ action: 'track' })).status === 200, 'Special orders plan: tracker works');
r = await call({ action: 'quote', text: 'red rising' });
ok(r.status === 402 && r.j.needs === 'pro', 'Special orders plan: Customer order needs Pro (402)');
SUBS = [];
ok((await call({ action: 'stock', q: 'red' })).status === 200 && (await call({ action: 'track' })).status === 402, 'no plan: Stock check free, tracker locked');
ok((await call({ action: 'fast', text: 'dune' })).status === 402 && (await call({ action: 'saveall', lines: [] })).status === 402, 'no plan: the fast order needs Pro too');
SUBS = [{ name: 'Pro', status: 'ACTIVE' }];
ok((await call({ action: 'quote', text: 'red rising', isbn: '9780345539786' })).status === 200, 'Pro: Customer order works');
// plan is remembered for a while so lookups don't wait on Shopify every time
ENV.POS_PLAN_CACHE_MS = '600000'; SUBS = [{ name: 'Pro', status: 'ACTIVE' }];
await call({ action: 'track' }); SUBS = [];
ok((await call({ action: 'track' })).status === 200, 'plan remembered between calls (no second Shopify call)');
ENV.POS_PLAN_CACHE_MS = '0';
ENV.POS_BILLING = 'off';

// the customer's "No thanks" is saved as a decline with its reason (counted on the app's declines card)
r = await call({ action: 'save', req: { title: 'Dune Messiah', name: 'Pat', declined: true, why: 'slow', price: 20 } });
{ const w = DB.app_docs.find(d => d.key === 'wants').data.list.find(x => x.id === r.j.id); ok(r.status === 200 && w.status === 'declined' && w.why === 'slow' && !w.agreed, 'No thanks: saved as declined, reason kept, not agreed'); }
r = await call({ action: 'save', req: { title: 'Dune Messiah', declined: true, why: 'nonsense' } });
ok(DB.app_docs.find(d => d.key === 'wants').data.list.find(x => x.id === r.j.id).why === 'other', 'No thanks: unknown reason becomes other');

// desk station: the counter asks, the desk answers, the counter gets only its own answers back
r = await call({ action: 'desk-ask', kind: 'ok', text: 'Heidi (715) 555-0142 wants The Wandering Inn, $24.99 at 46%', device: 'Counter iPad' });
ok(r.status === 200 && r.j.id, 'desk-ask saves a question and returns its id');
const deskDoc = () => DB.app_docs.find(d => d.key === 'posdesk').data;
const asked = deskDoc().list.find(a => a.id === r.j.id);
ok(asked && !/555/.test(asked.text) && /\[phone\]/.test(asked.text) && asked.staff === '42', 'desk-ask takes the phone number out and keeps the POS staff id');
await call({ action: 'desk-ask', kind: 'stuck', text: 'gift card' });
let rc = await call({ action: 'desk-check', ids: [r.j.id] });
ok(rc.status === 200 && rc.j.replies.length === 1 && rc.j.replies[0].status === 'open', 'desk-check: only the asked id, still open');
asked.status = 'answered'; asked.answer = 'Yes, go ahead'; asked.by = 'Christian';
rc = await call({ action: 'desk-check', ids: [r.j.id] });
ok(rc.j.replies[0].answer === 'Yes, go ahead', 'desk-check returns the desk answer');
ok((await call({ action: 'desk-check', ids: [] })).j.replies.length === 0, 'desk-check with no ids returns nothing');

// ---------- fast order: a whole spoken order at once ----------
const vol = (n, have) => ({ variant_id: 9000 + n, product_id: 800, inventory_item_id: 700 + n, product_title: 'Star Kitchen, Vol. ' + n, variant_title: 'Default Title', price: 10.99, available: have, barcode: LOx('9781421500' + String(n).padStart(2, '0')), sku: '', vendor: 'VIZ', product_type: 'Manga', status: 'ACTIVE' });
function LOx(c12) { let s = 0; [...c12].forEach((d, i) => { s += +d * (i % 2 ? 3 : 1); }); return c12 + (10 - s % 10) % 10; }
DB.shopify_variants.push(vol(1, 2), vol(2, 0), vol(3, 0)); DB.shopify_costs = [1, 2, 3].map(n => ({ inventory_item_id: 700 + n, cost: 5.4 }));
Object.assign(DB.shopify_variants[0], { variant_id: 9100, inventory_item_id: 710 });
r = await call({ action: 'fast', text: 'star kitchen one through three and red rising by christmas for Pat' });
const F = r.j;
ok(r.status === 200 && F.lines.length === 4 && F.name === 'Pat' && /^\d{4}-12-2[2-5]$/.test(F.needBy), 'fast: one sentence -> four books, the name and the date');
ok(F.lines[0].shelf === 1 && F.lines[0].variantId === 9001 && F.lines[1].order === 1 && F.lines[1].pick && F.lines[1].pick.cost > 0 && F.lines[3].shelf === 1, 'fast: shelf books and ones to order are told apart, with where from and our cost');
ok(F.totals.pull === 2 && F.totals.get === 2 && F.totals.today === +(10.99 + 18.99 + F.totals.deposit).toFixed(2) && /right here/.test(F.say) && /special order/i.test(F.statement.all), 'fast: one total, deposit and shelf books due today, the words to say and the statement');
r = await call({ action: 'fast', text: 'star kitchen 1', live: { 9001: 0 } });
ok(r.j.lines[0].shelf === 0 && r.j.lines[0].order === 1, 'fast: Shopify\'s count on the iPad beats ours');
r = await call({ action: 'fast', text: 'star kitchen 2', fix: { [F.lines[1].key]: { qty: 3 } } });
ok(r.j.lines[0].qty === 3 && r.j.lines[0].order === 3, 'fast: a change on one line sticks');
r = await call({ action: 'fast', text: 'the wandering inn' });
ok(r.j.looking && r.j.lines[0].look && !r.j.lines[0].isbn, 'fast: never carried -> answers at once and says it is still looking');
r = await call({ action: 'fast', text: 'the wandering inn', find: true });
ok(!r.j.looking && r.j.lines[0].isbn === '9781982143695' && r.j.lines[0].state === 'price', 'fast: the outside look fills in the ISBN and asks for the cover price');
ok((await call({ action: 'fast', text: ' ' })).status === 400, 'fast: nothing said: 400');
const before = DB.app_docs.find(d => d.key === 'wants').data.list.length;
r = await call({ action: 'saveall', lines: F.lines, name: 'Pat', contact: '715-555-0199', needBy: F.needBy, agreedBy: 'customer tapped I agree', said: F.say });
{ const L = DB.app_docs.find(d => d.key === 'wants').data.list, mine = L.filter(x => r.j.ids.includes(x.id));
  ok(r.j.ids.length === 2 && L.length === before + 2 && mine.every(x => x.status === 'request' && x.agreed && x.deposit === 6 && x.pick.cost > 0 && x.isbn && x.group === mine[0].group), 'saveall: only the books to order are saved, together, each with its deposit');
  const m = await call({ action: 'move', ids: r.j.ids, to: 'paid', full: true });
  ok(m.j.ok && mine.every(x => x.paid && x.paidFull), 'move: the whole order marked paid at once');
  ok((await call({ action: 'move', ids: [r.j.ids[0], 'nope'], to: 'ordered' })).status === 400 && !mine[0].orderedAt && mine[0].status === 'request', 'move: one unknown order stops all of it'); }
r = await call({ action: 'saveall', lines: F.lines, name: 'Pat', declined: true, why: 'slow' });
ok(DB.app_docs.find(d => d.key === 'wants').data.list.filter(x => r.j.ids.includes(x.id)).every(x => x.status === 'declined' && x.why === 'slow' && !x.agreed && x.deposit === 0), 'saveall: No thanks keeps the reason');

// ---------- prices, how often, and who says it's paid ----------
const wantsNow = () => DB.app_docs.find(d => d.key === 'wants').data.list;
const n0 = wantsNow().length;
for (const bad of [{ price: -5 }, { price: 24, deposit: -500 }, { price: 99999 }, { price: '1e999' }, { price: 'abc' }, { price: 10, deposit: 11 }, { price: 10, pick: { id: 'x', cost: -1 } }])
  ok((await call({ action: 'save', req: { title: 'T', ...bad } })).j.code === 'bad-price', 'save refused: ' + JSON.stringify(bad));
ok((await call({ action: 'saveall', lines: [F.lines[1], { ...F.lines[2], price: -1 }], name: 'Pat' })).status === 400 && wantsNow().length === n0, 'saveall: one bad price stops it, and nothing was saved');
ok((await call({ action: 'save', req: { title: 'No price yet' } })).status === 200, 'save with no price still works');

const said = (await call({ action: 'saveall', lines: F.lines, name: 'Ann' }, tok({ sub: '50' }))).j.ids;
const row = id => wantsNow().find(x => x.id === id);
await call({ action: 'move', ids: said, to: 'paid' }, tok({ sub: '50' }));
ok(said.every(id => row(id).paid && row(id).paidSaid === 'POS staff 50' && !row(id).paidOrder), 'paid before checkout: kept as said by staff');
const later = new Date(Date.now() + 1000).toISOString(), sale = (title, net, name) => ({ order_name: name, title, net, qty: 1, at: later, day: later.slice(0, 10), cancelled: false });
DB.shopify_order_lines = [sale('Special order deposit: ' + F.lines[1].title + ' (' + F.lines[1].isbn + '), about Tue', 6, '#2001'), sale('Special order deposit: ' + F.lines[2].title + ' (' + F.lines[2].isbn + '), about Tue', 0.01, '#2002')];
r = await call({ action: 'track' });
const onBoard = id => r.j.open.find(x => x.id === id);
ok(onBoard(said[0]).paidOrder === '#2001' && !onBoard(said[0]).paidSaid && onBoard(said[1]).paidSaid && !onBoard(said[1]).paidOrder, 'board: the sale that covers the deposit confirms it; a 1 cent sale doesn\'t');
await call({ action: 'move', id: said[0], to: 'paid' });
ok(row(said[0]).paidOrder === '#2001' && !row(said[0]).paidSaid, 'Deposit paid tapped after the sale came in: the Shopify order is written down');
Object.assign(row(said[1]), { paid: 12.5 }); await call({ action: 'move', id: said[1], to: 'paid' });
ok(row(said[1]).paid === 12.5, 'an amount the app wrote down is kept');

for (let i = 0; i < 60; i++) wantsNow().push({ id: 'r' + i, by: 'POS staff 60', via: 'Shopify POS', at: new Date().toISOString() });
r = await call({ action: 'save', req: { title: 'One more' } }, tok({ sub: '60' }));
ok(r.status === 429 && r.j.code === 'limit' && (await call({ action: 'saveall', lines: F.lines }, tok({ sub: '60' }))).status === 429, '60 saves in an hour: that person waits');
ok((await call({ action: 'save', req: { title: 'One more' } }, tok({ sub: '61' }))).status === 200, 'and nobody else has to');
// ---------- Dec 24 2026 button stress test: a repeat of the same save, and a database that doesn't answer ----------
{ const L = () => DB.app_docs.find(d => d.key === 'wants').data.list, n0 = L().length;
  const same = { action: 'saveall', rid: 'r1abc', lines: F.lines, name: 'Ann', needBy: F.needBy, said: '' };
  const a = await call(same), b = await call(same);
  ok(L().length === n0 + 2 && a.j.ids.join() === b.j.ids.join(), 'repeat: the same save twice keeps one copy of each book, same ids');
  await call({ ...same, name: 'Anna' });
  ok(L().length === n0 + 2 && L().filter(x => x.name === 'Anna').length === 2, 'repeat: changed before it was paid -> the newer version, still one copy');
  await call({ action: 'move', ids: a.j.ids, to: 'paid' });
  await call(same);
  ok(L().length === n0 + 2 && L().filter(x => x.rid === 'r1abc').every(x => x.paid && x.name === 'Anna'), 'repeat: a late one can\'t undo a paid order');
  L().find(y => y.id === a.j.ids[0]).status = 'buying'; // the owner OK'd it in the app
  await call({ action: 'move', id: a.j.ids[0], to: 'ordered', ref: 'A1' });
  const again = await call({ action: 'move', id: a.j.ids[0], to: 'ordered', ref: 'A1' }), x = L().find(y => y.id === a.j.ids[0]);
  ok(again.j.ok && x.log.length === 2, 'repeat: a move that already happened answers OK and is logged once');
  const q1 = await call({ action: 'desk-ask', rid: 'q9', kind: 'ok', text: 'ISBN 9780345539786 at 46%? call 715-555-0100' }), q2 = await call({ action: 'desk-ask', rid: 'q9', kind: 'ok', text: 'same' });
  const D = DB.app_docs.find(d => d.key === 'posdesk').data.list.filter(y => y.id === q1.j.id);
  ok(q1.j.id === q2.j.id && D.length === 1 && /9780345539786/.test(D[0].text) && /\[phone\]/.test(D[0].text) && !/0100/.test(D[0].text), 'repeat: one question to the desk stays one; the ISBN stays, the phone number goes');
  const real = globalThis.__fakeFrom, broken = t => { const api = real(t), dead = { data: null, error: { code: '57014' } }; api.maybeSingle = api.single = () => Promise.resolve(dead); return api; };
  globalThis.__fakeFrom = t => t === 'app_docs' ? broken(t) : real(t);
  const down = await call({ action: 'track' }); globalThis.__fakeFrom = real;
  ok(down.status === 503 && !down.j.error, 'database not answering: "try again", never an empty board'); }

console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
