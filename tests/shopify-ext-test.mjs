// Run: node tests/shopify-ext-test.mjs
// The plain-words helpers the Shopify POS buttons use (shopify-app/shared/api.js): talking to the backend, the quote
// screen's choices and words, the deposit. The buttons themselves are checked by bundling them (tools in CI) and on a
// real iPad (shopify app dev).
import { call, optionLine, quoteView, depositFor, day, money, NEXT, orderLine, tileLine, returnPlan, openSummary, openCheck, stockRows, hereWords } from '../shopify-app/shared/api.js';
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
// self-checking opening check (Dec 20 2026): green/yellow/red per item, by itself where it can
const NOW = Date.parse('2026-12-21T15:00:00Z');
const HEALTH = { shopify: { ok: true, name: 'The Blessed Fig Tree', syncAt: '2026-12-21T14:40:00Z' }, list: { total: 5, done: 1 }, sched: { n: 1, lines: ['Sam 10am–5pm'] },
  desk: { used: true, seen: '2026-12-21T14:59:30Z' }, backup: { at: '2026-12-21T08:00:00Z' } };
const good = { internet: true, ping: { ms: 420 }, health: HEALTH, printers: [{ name: 'Star TSP143', connected: true }], sources: ['camera', 'external'], scanned: true, reader: true, drawer: true };
let oc = openCheck(good, NOW);
const stOf = (r, k) => (r.items.find(i => i.k === k) || {}).st;
ok(oc.ready && !oc.bad.length && !oc.warn.length && /All set/.test(oc.line) && oc.items.length === 12, 'self-check: everything green = all set (12 items)');
ok(['internet', 'speed', 'server', 'shopify', 'printer', 'list', 'sched', 'desk', 'backup'].every(k => oc.items.find(i => i.k === k).auto) && !oc.items.find(i => i.k === 'reader').auto, 'self-check: what it tests by itself vs the card reader by hand');
ok(/Blessed Fig Tree/.test(oc.items.find(i => i.k === 'shopify').line) && /20 min ago/.test(oc.items.find(i => i.k === 'shopify').line) && /Sam 10am/.test(oc.items.find(i => i.k === 'sched').line), 'self-check: Shopify shop name + stock count age, who is on today');
oc = openCheck(Object.assign({}, good, { reader: null, drawer: null, scanned: false }), NOW);
ok(!oc.ready && !oc.bad.length && oc.hand.join() === 'reader,scanner,drawer' && /3 things to check by hand/.test(oc.line) && /paired/.test(oc.items.find(i => i.k === 'scanner').line), 'self-check: card reader, drawer and a real scan stay by hand (scanner seen paired)');
oc = openCheck(Object.assign({}, good, { printers: [{ name: 'Star', connected: false }], ping: { ms: 5200 } }), NOW);
ok(oc.bad.join() === 'speed,printer' && /Printers/.test(oc.items.find(i => i.k === 'printer').fix) && /2 problems/.test(oc.line), 'self-check: printer not connected + very slow internet are red, with the fix');
oc = openCheck(Object.assign({}, good, { ping: { ms: 2500 }, sources: ['camera'], scanned: false, printers: [],
  health: Object.assign({}, HEALTH, { shopify: { ok: true, name: 'X', syncAt: '2026-12-18T10:00:00Z' }, sched: { n: 0 }, backup: { at: '' }, desk: { used: true, seen: '2026-12-21T09:00:00Z' } }) }), NOW);
ok(oc.ready && !oc.bad.length && ['speed', 'shopify', 'scanner', 'printer', 'sched', 'desk', 'backup'].every(k => stOf(oc, k) === 'warn') && /Ready to open\. 7 things to look at/.test(oc.line), 'self-check: slow, old stock counts, no scanner/printer, empty schedule, desk closed, no backup = yellow, still ready');
ok(/Sync now/.test(oc.items.find(i => i.k === 'shopify').fix) && oc.items.find(i => i.k === 'backup').owner, 'self-check: old stock counts say how to sync; backups are an owner item');
oc = openCheck({ internet: true, ping: { ms: 300, error: 'The store\'s server isn\'t set up' }, health: null, printers: [], sources: [] }, NOW);
ok(stOf(oc, 'server') === 'bad' && stOf(oc, 'shopify') === 'hand' && stOf(oc, 'list') === 'hand' && !oc.items.some(i => i.k === 'backup'), 'self-check: server down = red, Shopify/checklist/schedule fall back to by hand');
oc = openCheck({ internet: false, ping: { ms: null, error: 'No internet' } }, NOW);
ok(stOf(oc, 'internet') === 'bad' && stOf(oc, 'speed') === 'bad' && /Wi-Fi/.test(oc.fixes[0]), 'self-check: offline = red with the Wi-Fi fix');
oc = openCheck({ internet: true }, NOW);
ok(!oc.ready && oc.line === 'Checking…' && stOf(oc, 'server') === 'wait', 'self-check: while it is still checking, it says so');
oc = openCheck(Object.assign({}, good, { drawerTry: 'fail', drawer: null, health: Object.assign({}, HEALTH, { desk: { used: false }, shopify: { ok: false, why: 'Shopify turned the app\'s key down.' } }) }), NOW);
ok(oc.bad.join() === 'shopify,drawer' && !oc.items.some(i => i.k === 'desk') && /connect again/.test(oc.items.find(i => i.k === 'shopify').fix), 'self-check: Shopify key refused + drawer failed to open = red; no desk station = not shown');
// stock check from POS's own search
const prods = [{ title: 'Dune', hasOnlyDefaultVariant: true, variants: [{ title: 'Default Title', price: '18.99', barcode: '9780441013593', inventoryIsTracked: true, inventoryAtLocation: 0, inventoryAtAllLocations: 3 }] },
  { title: 'Dune Messiah', hasOnlyDefaultVariant: true, variants: [{ title: 'Default Title', price: '17.00', barcode: '9780593098233', inventoryIsTracked: true, inventoryAtLocation: 2 }] }];
let sr = stockRows(prods, '978-0441013593');
ok(sr[0].title === 'Dune' && sr[0].exact && sr[0].price === 18.99 && hereWords(sr[0]) === 'none here (3 at other locations)', 'stock check: scanned ISBN first, live count for this location');
sr = stockRows(prods, 'dune');
ok(sr[0].title === 'Dune Messiah' && hereWords(sr[0]) === '2 here' && hereWords({ here: null }) === 'not counted', 'stock check: in-stock first when typed; untracked says so');
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
