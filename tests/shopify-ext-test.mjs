// Run: node tests/shopify-ext-test.mjs
// The plain-words helpers the Shopify POS buttons use (shopify-app/shared/api.js): talking to the backend, the quote
// screen's choices and words, the deposit. The buttons themselves are checked by bundling them (tools in CI) and on a
// real iPad (shopify app dev).
import { call, optionLine, depositFor, day, money, NEXT, orderLine, tileLine, returnPlan, openSummary, stockRows, hereWords, deskAdd, deskMerge, deskWaiting, deskAnswered, deskDrop, deskNext, DESK_MAX_PENDING, coverUrl, customerChoices, lineView, cartPlan, fillCart, liveCounts, bookCount, isbn13 } from '../shopify-app/shared/api.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

ok(day('2026-12-24') === 'Thu Dec 24' && money(13.5) === '$13.50' && money(null) === '?', 'dates and money read plainly');
ok(optionLine({t:'Faire', cost:13.49, ship:0, margin:0.46, at:'2027-01-02', fit:'late'}) === 'Faire · costs $13.49 with shipping · 46% margin (under 50%) · here about Sat Jan 2 · TOO LATE', 'one option in one line, flags under 50% and too late');
ok(/type the price with shipping/.test(optionLine({t:'eBay (used)', cost:null})), 'an option without a price says to type it');
// ---------- fast order: the talked-in list on the screen and in the cart ----------
const pick = { id: 'direct', t: 'Penguin Random House', cost: 5.5, margin: 0.5, at: '2026-12-28', fit: 'ok' };
const FA = { lines: [
  { key: 'a', title: 'After God, Vol. 1', isbn: '9781974700001', qty: 2, shelf: 1, order: 1, have: 1, variantId: 11, price: 10.99, list: 10.99, deposit: 6, state: 'ok', lastCost: 5.5, notes: [], pick },
  { key: 'b', title: 'Dune', isbn: '9780441013593', qty: 1, shelf: 1, order: 0, have: 3, variantId: 22, price: 18, list: 18, deposit: 0, state: 'ok', notes: [] },
  { key: 'c', ask: 'mystery book', qty: 1, shelf: 0, order: 1, price: 0, state: 'price', notes: [], pick: null }], totals: { pull: 2, get: 1 } };
let lv = lineView(FA.lines[0]);
ok(lv.name === 'After God, Vol. 1 × 2' && lv.price === '$10.99' && /^1 on the shelf · order 1 from Penguin Random House · costs us \$5\.50 \(50% at cover price\) · here about Mon Dec 28$/.test(lv.detail) && !lv.alert, 'fast order: shelf copies, where to order the rest, our cost, arrival, in one line');
lv = lineView(FA.lines[2]);
ok(lv.price === '?' && lv.alert && /tap to add/.test(lv.detail), 'fast order: a book with no price says what to tap');
ok(lineView(Object.assign({}, FA.lines[0], { shelf: 0, order: 2, pick: Object.assign({}, pick, { fit: 'late' }) })).alert, 'fast order: too late stands out');
let cp = cartPlan(FA, false);
ok(cp.length === 3 && cp[0].variantId === 11 && cp[0].qty === 1 && cp[1].title === 'Special order deposit: After God, Vol. 1 (9781974700001), about Mon Dec 28' && cp[1].price === 6 && cp[1].taxable === false && cp[2].variantId === 22, 'cart: shelf books as real products, the ordered one as an untaxed deposit with its full title and ISBN, the unpriced one left out');
cp = cartPlan(FA, true);
ok(/paid in full/.test(cp[1].title) && cp[1].price === 10.99 && cp[1].taxable === true, 'cart: paying in full charges the price, taxed');
const fakeCart = bad => { const c = { in: [], n: 0, async addLineItem(v) { if (v === bad) return ''; c.in.push('L' + v); return 'L' + v; }, async addCustomSale(x) { if (bad === 'throw') throw new Error('no'); const id = 'S' + (++c.n); c.in.push(id); c.last = x; return id; }, async removeLineItem(id) { c.in = c.in.filter(x => x !== id); } }; return c; };
let fc = fakeCart(); let fr = await fillCart(fc, cp);
ok(fr.ok && fc.in.length === 3 && fc.last.price === '10.99', 'cart: everything goes in, prices as Shopify wants them');
fc = fakeCart(22); fr = await fillCart(fc, cp);
ok(!fr.ok && fr.failed === 'Dune' && fr.left === 0 && fc.in.length === 0, 'cart: one that won\'t go in takes the others back out, and is named');
fc = fakeCart('throw'); fr = await fillCart(fc, cp);
ok(!fr.ok && fc.in.length === 0, 'cart: an error is handled the same way');
const lc = liveCounts([{ id: 11, inventoryIsTracked: true, inventoryAtLocation: 0 }, { id: 22, inventoryIsTracked: true, inventoryAtLocation: 3 }, { id: 33, inventoryAtLocation: 9 }], FA.lines);
ok(JSON.stringify(lc) === '{"11":0}', 'live count: only the one that changed since the last sync');
ok(Object.keys(liveCounts([{ id: 11, inventoryIsTracked: false, inventoryAtLocation: 0 }, { id: 22, inventoryIsTracked: true, inventoryAtLocation: 3 }], FA.lines)).length === 0 && bookCount({ pull: 1, get: 0 }) === '1 book', 'live count: untracked items are left alone');
ok(depositFor(24.99, 0.5) === 13 && depositFor(5, 2) === 5 && depositFor(31.99) === 16, 'deposit: whole dollars, never more than the price');

// the backend call
const fake = (status, body) => async () => ({ ok: status < 400, status, json: async () => body });
ok((await call(async () => '', {})).error.includes('sign-in'), 'no Shopify token: plain message');
ok((await call(async () => 't', {}, fake(403, {error:'wrong-store'}))).error.includes('different store'), 'server error codes become plain words');
ok((await call(async () => 't', {}, async () => { throw new Error('offline'); })).error.includes('No internet'), 'offline: write it down and try again');
const got = await call(async () => 'tok', {action:'stock'}, async (url, o) => ({ ok: true, status: 200, json: async () => ({ items: [], auth: o.headers.Authorization }) }));
ok(got.auth === 'Bearer tok', 'sends Shopify\'s token as Bearer');
ok(tileLine({ red: 1, amber: 2, open: [1, 2, 3] }) === '1 needs you now, 2 to check' && tileLine({ red: 0, amber: 0, open: [1] }) === '1 open, all on track' && /start to pickup/.test(tileLine({ error: 'x' })), 'tile words: alarms first, else open count');
ok(/deposit \$10\.00 not paid/.test(orderLine({ name: 'Heidi', price: 20, deposit: 10, paid: false, stage: 'request' })) && /Faire #A1/.test(orderLine({ from: 'Faire', ref: 'A1', stage: 'ordered', due: '2026-12-22' })), 'order line: who, price, deposit paid or not, seller and order number');
ok(NEXT.ordered[0][0] === 'here' && NEXT.here.some(n => n[0] === 'told') && !NEXT.done && !NEXT.request.some(n => n[0] === 'ordered'), 'next steps per stage; nothing after pickup; ordering waits for the owner');
ok((await call(async () => 't', {}, fake(400, {error:'waiting for the owner\'s OK', code:'needs-ok'}))).error.includes('OK it in the app'), 'a refusal with a code gets its own words');
// return guide
const ord = { name: '#1050', createdAt: '2026-10-01T10:00:00Z', openReturns: 0, paid: [{ gateway: 'gift_card', amount: 15 }, { gateway: 'shopify_payments', amount: 10 }],
  lines: [{ title: 'Dune', qty: 2, left: 2, price: 10 }, { title: 'Map', qty: 1, left: 0, price: 5 }, { title: 'Bookmark', qty: 1, left: 1, price: 5 }] };
let rp = returnPlan(ord, '2026-12-20', 30, 'all');
ok(rp.taps.map(t => t.t).join('|') === 'Dune: tap + 2 times|Bookmark: tap + 1 time' && rp.total === 25, 'return all: exact taps per item, already-returned left out, total');
ok(rp.warn.some(w => /gift card/.test(w.t) && w.level === 'red') && rp.warn.some(w => /two ways/.test(w.t)) && rp.warn.some(w => /80 days/.test(w.t)), 'warns: gift card, split payment, past the store days');
ok(rp.steps.some(s => /Refund to store credit/.test(s)) && rp.can, 'steps point to Shopify\'s own Refund to store credit option');
rp = returnPlan(Object.assign({}, ord, { openReturns: 1 }), '2026-12-20', 30, 'exchange');
ok(!rp.can && rp.warn[0].t.includes('open return') && rp.steps.some(s => /new sale/.test(s)) && /Shopify admin/.test(rp.alt), 'open return blocks; exchange on Basic = store credit then a new sale, or the admin exchange path');
ok(!returnPlan({ lines: [{ title: 'A', left: 0 }] }, '2026-12-20', 30).can, 'nothing left to return: can\'t');
// opening check
let os = openSummary({ internet: true, reader: false, scanner: true, printer: true, drawer: true });
ok(!os.ready && os.bad[0] === 'reader' && /Card readers/.test(os.fixes[0]), 'opening check: card reader problem with the fix');
ok(openSummary({ internet: true, reader: true, scanner: true, printer: true, drawer: true }).ready && openSummary({ internet: true }).left.length === 4, 'all OK = ready; unchecked counted');
// stock check from POS's own search
const prods = [{ title: 'Dune', hasOnlyDefaultVariant: true, variants: [{ title: 'Default Title', price: '18.99', barcode: '9780441013593', inventoryIsTracked: true, inventoryAtLocation: 0, inventoryAtAllLocations: 3 }] },
  { title: 'Dune Messiah', hasOnlyDefaultVariant: true, variants: [{ title: 'Default Title', price: '17.00', barcode: '9780593098233', inventoryIsTracked: true, inventoryAtLocation: 2 }] }];
let sr = stockRows(prods, '978-0441013593');
ok(sr[0].title === 'Dune' && sr[0].exact && sr[0].price === 18.99 && hereWords(sr[0]) === 'none here (3 at other locations)', 'stock check: scanned ISBN first, live count for this location');
sr = stockRows(prods, 'dune');
ok(sr[0].title === 'Dune Messiah' && hereWords(sr[0]) === '2 here' && hereWords({ here: null }) === 'not counted', 'stock check: in-stock first when typed; untracked says so');
// Send to desk: the iPad keeps what it asked until "Got it"; only new answers pop up once
let dp = deskAdd([], { id: 'a', kind: 'ok', text: 'Wandering Inn for Heidi at 46%?' });
dp = deskAdd(dp, { id: 'b', kind: 'stuck', text: 'gift card' });
ok(deskWaiting(dp) === 2 && deskAnswered(dp).length === 0, 'desk: two asks waiting');
let dm = deskMerge(dp, [{ id: 'a', status: 'answered', answer: 'Yes, go ahead', by: 'Christian' }, { id: 'b', status: 'open' }, { id: 'zzz', status: 'answered', answer: 'x' }]);
ok(dm.fresh.length === 1 && dm.fresh[0].answer === 'Yes, go ahead' && deskWaiting(dm.pending) === 1, 'desk: one fresh answer, the other still waiting, unknown ids ignored');
ok(deskMerge(dm.pending, [{ id: 'a', status: 'answered', answer: 'Yes, go ahead' }]).fresh.length === 0, 'desk: an answer pops up only once');
ok(/Customer order button/.test(deskNext(dm.fresh[0])) && /Call the owner/.test(deskNext({ answer: 'Call me' })) && /store credit/.test(deskNext({ answer: 'Store credit is OK' })), 'desk: each answer says what to do next');
ok(deskDrop(dm.pending, 'a').length === 1, 'desk: Got it clears the answer');
let many = []; for (let i = 0; i < 20; i++) many = deskAdd(many, { id: 'm' + i, kind: 'other', text: 'q' });
ok(many.length === DESK_MAX_PENDING && many[0].id === 'm8', 'desk: the iPad keeps only the last ' + DESK_MAX_PENDING);
// customer's screen: cover by ISBN, new + used choices
ok(coverUrl('978-1-9821-4369-5') === 'https://covers.openlibrary.org/b/isbn/9781982143695-M.jpg?default=false' && coverUrl('') === '' && coverUrl('123') === '', 'cover: Open Library by ISBN, none without a real ISBN');
const cq = { pick: 'prh', usedOk: true, options: [{ id: 'prh', t: 'PRH', cost: 12.5, charge: 24.99, at: '2026-12-28', fit: 'ok' }, { id: 'u_abe', t: 'AbeBooks (used)', used: true, cost: 7, charge: 14, at: '2026-12-30' }, { id: 'u_ebay', used: true, cost: null, charge: 0 }] };
let ch = customerChoices(cq);
ok(ch.length === 2 && ch[0].k === 'new' && ch[0].charge === 24.99 && ch[1].k === 'used' && ch[1].charge === 14, 'customer sees new and the priced used copy');
ok(customerChoices(Object.assign({}, cq, { usedOk: false })).length === 1, 'used hidden when they want new only');
ok(customerChoices(cq, 'u_abe')[1].id === 'u_abe' && customerChoices(cq, 'u_abe')[0].id === 'prh', 'picking used still offers new');
// ---------- Dec 24 2026 button stress test ----------
// Shopify can answer "could not confirm" although the item went in: nothing stays behind, so Try again can't double a deposit
{ const items = [{ uuid: 'theirs' }]; let n = 0, flaky = true;
  const c = { current: { get value() { return { lineItems: items }; } }, async addCustomSale(x) { items.push({ uuid: 'n' + (++n), t: x.title }); if (flaky) { flaky = false; throw new Error('could not confirm'); } return 'n' + n; }, async removeLineItem(id) { items.splice(items.findIndex(i => i.uuid === id), 1); } };
  const plan2 = [{ title: 'Deposit', price: 6, qty: 1 }], a = await fillCart(c, plan2);
  ok(!a.ok && a.left === 0 && items.length === 1 && items[0].uuid === 'theirs', 'cart: an unconfirmed item is found and taken back out; what was there stays');
  ok((await fillCart(c, plan2)).ok && items.length === 2, 'cart: trying again puts in one deposit, not two'); }
{ const paid = [{ gateway: 'shopify_payments', amount: 10 }], lines = [{ title: 'Dune', left: 1, price: 10 }];
  ok(!returnPlan({ lines, paid }, '2026-12-24', 30, 'exchange').say.length && returnPlan({ lines, paid }, '2026-12-24', 30, 'all').say.length === 1, 'exchange: never says the money goes back to the card');
  ok(!returnPlan({ lines, status: 'VOIDED' }, '2026-12-24', 30).can && !returnPlan({ lines, paid, createdAt: '2026-01-01T12:00:00Z' }, '2026-12-24', 0).warn.length, 'return: no payment = nothing to refund; 0 days = no limit');
  ok(returnPlan({ lines, paid: [{ gateway: 'Cash App', amount: 5 }] }, '2026-12-24', 30).ways[0] === 'other', 'return: Cash App isn\'t cash from the drawer'); }
ok(deskNext({ kind: 'return', answer: 'No store credit' }) === '' && /store credit/.test(deskNext({ kind: 'return', answer: 'Store credit is OK' })) && deskNext({ kind: 'ok', answer: 'no problem, do it' }) === '', 'desk: only the ready-made answers bring steps; a typed "No store credit" doesn\'t');
ok(isbn13('0-441-01359-7') === '9780441013593' && isbn13('978-0-441-01359-3') === '9780441013593' && isbn13('dune') === 'dune', 'stock check: old and dashed ISBNs become the barcode');
{ const ids = []; let n = 0; await call(async () => 't', { action: 'x' }, async (u, o) => { ids.push(JSON.parse(o.body).rid); if (!n++) throw new Error('lost'); return { ok: true, status: 200, json: async () => ({}) }; });
  ok(ids.length === 2 && ids[0] && ids[0] === ids[1], 'a retry carries the same id, so the server can tell it\'s a repeat');
  ok((await call(async () => 't', {}, async () => ({ ok: true, status: 200, json: () => new Promise(() => {}) }), 60)).retry && (await call(() => new Promise(() => {}), {}, null, 60)).retry, 'an answer or a sign-in that never finishes still ends with words on the screen'); }

{ const set = [], c = { async addLineItem() { return 'L'; }, async addCustomSale() { return 'S'; }, async bulkAddLineItemProperties(x) { set.push(...x); } };
  const tagged = cartPlan(FA, true, ['p1']), none = cartPlan(FA, true, ['p1', 'p2']);
  await fillCart(c, tagged);
  ok(set.length === 1 && set[0].lineItemUuid === 'S' && set[0].properties._order === 'p1:full' && !none.some(x => x.tag), 'cart: the ordered book carries its order\'s id, hidden; ids that don\'t line up are left off');
  ok((await fillCart({ ...c, async bulkAddLineItemProperties() { throw new Error('no'); } }, tagged)).ok, 'cart: a tag that won\'t stick never stops the sale'); }
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
