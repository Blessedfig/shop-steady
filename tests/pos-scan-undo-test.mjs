// Run: node --experimental-strip-types --no-warnings tests/pos-scan-undo-test.mjs
// Special orders button: scan a book that came in and its customer comes up (with and without an ISBN on the order), and
// undo a wrong tap. The real server function on made-up data, and the button's own matching rules.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHmac } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { bookCode, didLine, matesLine, nextFor, onScan, sameTitle, scanHits } from '../shopify-app/shared/api.js';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'posscan-'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// ---------- the matching rules ----------
ok(bookCode('978044101359351799') === '9780441013593' && bookCode('0-441-01359-7') === '9780441013593' && bookCode('012345678905') === '012345678905', 'code: price add-on cut off, old ISBNs turned into 13 digits, other barcodes left alone');
const T = [['Naruto, Vol. 3', 'naruto volume three', 2], ['Naruto, Vol. 3', 'Naruto, Vol. 13', 0], ['Naruto 3', 'Naruto, Vol. 3 (3)', 2], ['The Hobbit', 'Hobbit', 2], ['1984', '1984 (Signet Classics)', 2], ['1984', 'Dune', 0],
  ['Dune', 'Dune Messiah', 1], ['Emma', 'Dilemma', 0], ['Demon Slayer: Kimetsu no Yaiba, Vol. 1', 'Demon Slayer: Kimetsu no Yaiba, Vol. 2', 0], ['Wandring Inn', 'The Wandering Inn', 2],
  ['Frieren: Beyond Journey’s End, Vol. 2', "Frieren Beyond Journey's End 2", 2], ['Pokémon Adventures', 'Pokemon Adventures', 2], ['', 'Dune', 0], ['Fahrenheit 451', 'Catch-22', 0], ['It', 'It Ends with Us', 1], ['The Women', 'Little Women', 0],
  ['The Giver', 'The River', 1], ['Dogman Unleashed', 'Dog Man Unleashed: A Graphic Novel (Dog Man #2)', 1], ['My Hero Academia 7', 'My Hero Academia: Vigilantes, Vol. 7', 1], ['One Piece volume eleven', 'ONE PIECE GN VOL 11', 2], ['One Piece volume twelve', 'One Piece, Vol. 2', 0]];
T.forEach(([a, b, n]) => ok(sameTitle(a, b) === n && sameTitle(b, a) === n, 'titles: "' + a + '" and "' + b + '" = ' + ['no', 'could be', 'yes'][n]));
const O = (id, x) => ({ id, title: 'Dune', stage: 'ordered', isbn: '', at: '2026-12-0' + id, ...x });
const D = '9780441013593', D2 = '9780441172719';
let h = scanHits([O(1, { isbn: D2 }), O(2), O(3, { isbn: D }), O(4, { isbn: D, needBy: '2026-12-30' }), O(5, { isbn: D, paid: true }), O(6, { isbn: D, stage: 'told' }), O(7, { title: 'Emma', isbn: '9780141439587' })], { isbn: D, title: 'Dune' });
ok(h.map(x => x.o.id + x.how).join() === '5isbn,4isbn,3isbn,2title,1edition,6isbn', 'order of the matches: paid, needed soonest, then by title only, another edition, and the one already here last');
h = scanHits([O(1, { title: 'Birthday book for Max' }), O(2, { title: 'Emma', isbn: '9780141439587' }), O(3, { title: 'Something', stage: 'told' })], { isbn: D, title: 'Dune' });
ok(h.length === 1 && h[0].how === 'check' && h[0].o.id === 1, 'no match: offers the waiting order that has no ISBN, nothing else');
ok(scanHits([O(2, { title: 'Emma', isbn: '9780141439587' })], { isbn: D, title: 'Dune' }).length === 0, 'no match and every order has an ISBN: nobody');
ok(nextFor(O(1, { stage: 'request' }), true)[0][0] === 'here' && !nextFor(O(1, { stage: 'request' })).length && /All 3/.test(nextFor(O(1, { qty: 3 }), true)[0][1]), 'a scanned order offers "It came in"; the plain list keeps its first step');
ok(matesLine([O(1, { group: 'g' }), O(2, { group: 'g' }), O(3, { group: 'g', stage: 'here' }), O(4)], O(1, { group: 'g', name: 'Nora' })) === 'Nora has 1 more on the way and 1 already here.', 'says what else that customer is waiting for');
{ const got = []; let cb; const s = { scannerData: { current: { subscribe(f) { f({ data: 'old' }); cb = f; return () => { cb = null; }; } } } };
  const off = onScan(s, x => got.push(x)); cb({ data: 'new' }); cb({ data: 'new' }); cb({}); off();
  ok(got.join() === 'new,new' && cb === null && typeof onScan(null, () => {}) === 'function', 'scanner: the last scan from an earlier screen is skipped, two copies of one book count twice'); }

// ---------- the server ----------
const DB = { shopify_conn: [{ id: 1, shop: 'made-up.myshopify.com' }], app_docs: [], shopify_variants: [{ product_title: 'Dune', variant_title: 'Default Title', barcode: D, sku: '' }], catalog_titles: [{ item_key: D2, title: 'Dune (old cover)' }] };
let race = 0;
globalThis.__sb2 = t => { let rows = (DB[t] ||= []).slice(), patch = null; const run = () => { if (patch && race > 0) { race--; rows.forEach(r => r.version++); return { data: [], error: null }; } if (patch) rows.forEach(r => Object.assign(r, patch)); return { data: structuredClone(rows), error: null }; };
  const q = { select: () => q, gte: () => q, ilike: () => q, order: () => q, limit(n) { rows = rows.slice(0, n); return q; }, eq(k, v) { rows = rows.filter(r => r[k] === v); return q; }, or(e) { const a = e.split(',').map(x => x.split('.eq.')); rows = rows.filter(r => a.some(([k, v]) => r[k] === v)); return q; },
    update(v) { patch = structuredClone(v); return q; }, async insert(v) { DB[t].push(structuredClone(v)); return { error: null }; }, async single() { return { data: run().data[0] ?? null, error: null }; }, async maybeSingle() { return { data: run().data[0] ?? null, error: null }; }, then: (a, b) => Promise.resolve(run()).then(a, b) }; return q; };
fs.writeFileSync(path.join(TMP, 'sb.mjs'), 'export const createClient = () => ({ from: globalThis.__sb2 });');
fs.copyFileSync(path.join(ROOT, 'supabase/functions/_shared/orderrules.js'), path.join(TMP, 'rules.mjs'));
fs.writeFileSync(path.join(TMP, 'api.mts'), fs.readFileSync(path.join(ROOT, 'supabase/functions/pos-api/index.ts'), 'utf8').replace(/"npm:@supabase[^"]*"/, '"./sb.mjs"').replace('"../_shared/orderrules.js"', '"./rules.mjs"').replace('"../_shared/shopify-token.ts"', '"./token.mts"'));
fs.copyFileSync(path.join(ROOT, 'supabase/functions/_shared/shopify-token.ts'), path.join(TMP, 'token.mts'));
const env = { SHOPIFY_CLIENT_SECRET: 's', SHOPIFY_CLIENT_ID: 'c', SUPABASE_URL: 'https://fn', SUPABASE_SERVICE_ROLE_KEY: 'k' };
let fn, web = true; globalThis.Deno = { env: { get: k => env[k] }, serve: f => { fn = f; } };
globalThis.fetch = async u => { if (!web) throw new Error('down'); return { ok: true, json: async () => ({ docs: /9780141439587/.test(u) ? [{ title: 'Emma' }] : [] }) }; };
await import(path.join(TMP, 'api.mts'));
const b64 = x => Buffer.from(x).toString('base64url');
const pos = async b => { const now = Math.floor(Date.now() / 1000), t = b64('{"alg":"HS256","typ":"JWT"}') + '.' + b64(JSON.stringify({ iss: 'https://made-up.myshopify.com/admin', dest: 'https://made-up.myshopify.com', aud: 'c', sub: '9', exp: now + 60, nbf: now - 5 }));
  return (await fn(new Request('https://fn/x', { method: 'POST', headers: { Authorization: 'Bearer ' + t + '.' + createHmac('sha256', 's').update(t).digest('base64url') }, body: JSON.stringify(b) }))).json(); };
const at = new Date(Date.now() - 3600000).toISOString();
const reset = () => { DB.app_docs = [{ key: 'wants', version: 1, data: { list: [
  { id: 'a', site: 'main', at, status: 'special', title: 'Dune', name: 'Nora', isbn: D }, { id: 'b', site: 'main', at, status: 'request', title: 'dune', name: 'Max' }, { id: 'c', site: 'main', at, status: 'special', title: 'Dune', name: 'Pat', isbn: D2 }] } }]; };
const get = id => DB.app_docs[0].data.list.find(x => x.id === id), snap = id => { const { log: _l, ...x } = get(id); return JSON.stringify(x, Object.keys(x).sort()); };
reset();
let r = await pos({ action: 'scan', code: '978-0-441-01359-3' });
ok(r.title === 'Dune' && r.isbn === D && r.open.length === 3 && r.open.find(o => o.id === 'a').isbn === D, 'scan: the title from our own list, and the newest board with it');
ok((await pos({ action: 'scan', code: D2 })).title === 'Dune (old cover)' && (await pos({ action: 'scan', code: '9780141439587' })).title === 'Emma', 'scan: not in Shopify, then the vendors\' lists, then Open Library');
web = false; r = await pos({ action: 'scan', code: '9780141182605' }); web = true;
ok(r.title === '' && r.open.length === 3 && !r.error && (await pos({ action: 'scan', code: '<x>' })).error === 'bad-code', 'scan: a title nobody knows still brings the board; a bad code says so');
ok((await pos({ action: 'move', id: 'b', to: 'here', rid: 'm0' })).error === 'bad-move', 'without a scan, an order nobody placed still can\'t come in');
let before = snap('b');
r = await pos({ action: 'move', id: 'b', to: 'here', scan: true, isbn: D, rid: 'm1' });
ok(r.stage === 'here' && get('b').isbn === D && get('b').status === 'special' && get('b').orderedAt, 'scanned: the order by title is here, and has its ISBN from now on');
r = await pos({ action: 'track' });
ok(r.recent.length === 1 && r.recent[0].m === 'm1' && didLine(r.recent[0]) === 'dune for Max: came in', 'the board lists that tap for undo');
r = await pos({ action: 'undo', id: 'b', m: 'm1', rid: 'u1' });
ok(r.ok && snap('b') === before && (await pos({ action: 'undo', id: 'b', m: 'm1', rid: 'u2' })).ok && get('b').log.filter(l => l.to === 'undo').length === 1, 'undo: exactly as before, and a repeat changes nothing');
await pos({ action: 'move', id: 'b', to: 'here', scan: true, isbn: D, rid: 'm1' });
ok(get('b').status === 'request' && !get('b').arrivedAt, 'a late repeat of the undone tap does not bring it back');
await pos({ action: 'move', id: 'c', to: 'here', scan: true, isbn: D, rid: 'm2' });
ok(get('c').isbn === D2 && get('c').gotIsbn === D, 'another edition came: the ordered ISBN stays, what came is noted');
for (const [to, id] of [['here', 'a'], ['told', 'a'], ['picked', 'a']]) await pos({ action: 'move', id, to, rid: 'n' + to });
ok((await pos({ action: 'undo', id: 'a', m: 'nhere' })).error === 'moved-on' && get('a').pickedAt, 'an older tap can\'t be undone under a newer one');
race = 2; r = await pos({ action: 'undo', id: 'a', m: 'npicked' });
ok(r.stage === 'told' && !get('a').pickedAt && (await pos({ action: 'track' })).open.some(o => o.id === 'a'), 'undo a pickup, while someone else is saving: back on the board, still told');
ok((await pos({ action: 'undo', id: 'a', m: 'ntold' })).stage === 'here' && (await pos({ action: 'undo', id: 'a', m: 'nhere' })).stage === 'ordered', 'then the ones before it, one at a time');
await pos({ action: 'move', id: 'a', to: 'here', rid: 'k1' }); get('a').arrivedAt = '2026-12-01T00:00:00Z';
ok((await pos({ action: 'undo', id: 'a', m: 'k1' })).error === 'moved-on' && (await pos({ action: 'undo', id: 'zz', m: 'k1' })).error === 'not-found', 'changed in the app since: left alone');
const { default: WBm } = await import(path.join(TMP, 'rules.mjs')).then(m => ({ default: m.default?.WB || m.WB }));
reset(); await pos({ action: 'move', id: 'a', to: 'paid', rid: 'p1' });
ok(WBm.paidFromSales(DB.app_docs[0].data.list, [{ title: 'x', qty: 1, at, order: '#1001', status: 'PAID', tag: 'a' }]) === 1, 'a sale behind a hand-tapped deposit counts as a change, so it is saved');
ok((await pos({ action: 'undo', id: 'a', m: 'p1' })).error === 'moved-on' && get('a').paid, 'a deposit with a finished sale behind it can\'t be undone');
reset(); await pos({ action: 'move', id: 'a', to: 'here', rid: 'w1' }); await pos({ action: 'move', id: 'a', to: 'picked', rid: 'w2' });
WBm.paidFromSales(DB.app_docs[0].data.list, [{ title: 'x', qty: 1, at, order: '#1002', status: 'PAID', tag: 'a' }]); await pos({ action: 'undo', id: 'a', m: 'w2' });
ok(get('a').paid && get('a').sale === '#1002' && !get('a').pickedAt, 'a sale that lands while the order is wrongly marked picked up is kept through the undo');
reset(); await pos({ action: 'move', id: 'a', to: 'here', rid: 'i1' }); await pos({ action: 'move', id: 'a', to: 'here', rid: 'i2' }); await pos({ action: 'undo', id: 'a', m: 'i1' }); await pos({ action: 'move', id: 'a', to: 'here', rid: 'i2' });
ok(!get('a').arrivedAt, 'the other iPad\'s late repeat does not bring back an undone step');
reset(); await pos({ action: 'move', id: 'b', to: 'here', scan: true, rid: 'z1' }); get('b').list = 'L9';
ok((await pos({ action: 'undo', id: 'b', m: 'z1' })).error === 'moved-on', 'approved in the app since: undo leaves it alone');
r = await pos({ action: 'move', id: 'c', to: 'here', rid: 'q1' });
ok(r.ok && r.open.find(o => o.id === 'c').stage === 'here' && (await pos({ action: 'move', ids: [], to: 'here' })).error === 'not-found' && (await pos({ action: 'move', id: 'c', to: '__proto__' })).error === 'bad-move', 'a tap brings the new list back with it; nonsense is refused');
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
