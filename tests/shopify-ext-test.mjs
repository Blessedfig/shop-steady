// Run: node tests/shopify-ext-test.mjs
// The plain-words helpers the Shopify POS buttons use (shopify-app/shared/api.js): talking to the backend, the quote
// screen's choices and words, the deposit. The buttons themselves are checked by bundling them (tools in CI) and on a
// real iPad (shopify app dev).
import { call, optionLine, quoteView, depositFor, day, money, NEXT, orderLine, tileLine, returnPlan, openSummary, stockRows, hereWords, deskAdd, deskMerge, deskWaiting, deskAnswered, deskDrop, deskNext, DESK_MAX_PENDING, coverUrl, customerChoices } from '../shopify-app/shared/api.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

ok(day('2026-12-24') === 'Thu Dec 24' && money(13.5) === '$13.50' && money(null) === '?', 'dates and money read plainly');
ok(optionLine({t:'Faire', cost:13.49, ship:0, margin:0.46, at:'2027-01-02', fit:'late'}) === 'Faire · costs $13.49 with shipping · 46% margin (under 50%) · here about Sat Jan 2 · TOO LATE', 'one option in one line, flags under 50% and too late');
ok(/type the price with shipping/.test(optionLine({t:'eBay (used)', cost:null})), 'an option without a price says to type it');
const q = {ask:'The Wandering Inn', list:24.99, needBy:'2026-12-22', usedOk:true, pick:'prh', noneOk:false, noneInTime:false, shelf:{here:0},
  options:[{id:'prh', t:'PRH', cost:12.5, ship:0, margin:0.5, at:'2026-12-21', fit:'ok', charge:24.99}, {id:'amazonFast', t:'Amazon fast', cost:16, ship:0, margin:0.36, at:'2026-12-20', fit:'ok', charge:31.99}]};
let v = quoteView(q);
ok(v.chosen.id === 'prh' && v.charge === 24.99 && /\$24\.99 new/.test(v.say) && v.others.length === 1 && !v.raised && v.tags.join() === 'Needs it by Tue Dec 22,Used is OK', 'recommended first, the words to say, the others below');
v = quoteView(q, 'amazonFast');
ok(v.chosen.id === 'amazonFast' && v.charge === 31.99 && v.raised, 'picking the fast one raises the price to keep the margin, and says so');
ok(/2 on the shelf/.test(quoteView(Object.assign({}, q, {shelf:{here:2}})).shelf), 'on the shelf: walk them to it first');
ok(/Nothing gets here by/.test(quoteView(Object.assign({}, q, {noneInTime:true})).warn), 'nothing in time: says so');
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
ok(NEXT.ordered[0][0] === 'here' && NEXT.here.some(n => n[0] === 'told') && !NEXT.done, 'next steps per stage; nothing after pickup');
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
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
