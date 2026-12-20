// Run: node tests/wantbook-test.js
// "Order a book for a customer" (app/wantbook.js), the rules only. The case is real: Dec 5 2026, a customer asked for
// "A Tale of Two Rivers" (Schiffer, 9780764344404, $34.99), showed a Google answer naming two different books, and said no
// because about a week was too slow.
const path = require('path');
const W = require(path.join(__dirname, '..', 'app', 'wantbook.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// A. reading the screenshot text
const shot = '"A Tale of Two Rivers" most commonly refers to Ronald F. Lasko\'s 2013 book on fly fishing Cape Cod\'s Quashnet and Mashpee rivers, though the phrase also titles several other works. Fly Fishing Book (Ronald F. Lasko): Focuses on sea-run brook trout. Arizona History Book (Stanley C. Brown): The Tale of Two Rivers covers settler history along the East Verde River.';
const p = W.parseAsk(shot);
ok(p.title === 'A Tale of Two Rivers', 'quoted title read from the search text');
ok(p.author === 'Ronald F. Lasko' && p.year === '2013', 'author and year from "Ronald F. Lasko\'s 2013 book"');
ok(p.others.length === 1 && p.others[0].author === 'Stanley C. Brown' && p.others[0].title === 'The Tale of Two Rivers', 'the other book with the same name is noticed');
ok(W.parseAsk('tale of two rivers by Lasko').author === 'Lasko', '"by Author" typed at the counter');
ok(W.parseAsk('she wants 9780764344404').isbn === '9780764344404', 'an ISBN anywhere in the text');
ok(W.ambiguous([{author:'Ronald F. Lasko'},{author:'Stanley C. Brown'}]) && !W.ambiguous([{author:'Ronald F. Lasko'},{author:'Ronald F. Lasko'}]), 'two authors = ask which one');

// B. small press
ok(W.pressOf('9780764344404').id === 'schiffer', 'Schiffer found from the ISBN');
ok(W.pressOf('', 'Schiffer Publishing, Ltd.').id === 'schiffer', '... and from the publisher name');
ok(W.pressOf('9780593135204') === null, 'a PRH book is not a small press');

// C. options for the real case: needed in 3 days, Amazon typed at $31.50
const set = {target:0.5, channels:{}};
const o = W.options({isbn:'9780764344404', list:34.99, today:'2026-12-05', needBy:'2026-12-08', set, typed:{amazon:31.5}});
const by = id => o.find(x => x.id === id);
ok(by('direct') && by('direct').email === 'customercare@schifferbooks.com' && by('direct').cost == null, 'publisher direct offered, cost waits for their quote');
ok(by('faire') && by('faire').min === 150, 'Faire\'s Schiffer shop with its $150 minimum');
ok(by('amazonFast').at === '2026-12-07' && by('amazonFast').fit === 'ok', 'fastest Amazon arrives in 2 days, in time');
ok(by('faire').fit === 'late', 'Faire is too late for a 3-day need');
ok(!o.some(x => x.used), 'no used sellers unless the customer says used is fine');
const r = W.rank(o);
ok(r.fastest.id === 'amazonFast' && r.pick.id === 'amazonFast', 'in time beats margin: Amazon fastest recommended');
ok(r.best.id === 'faire', 'best margin is still shown (Faire)');
ok(r.noneOk, 'nothing reaches 50%: the screen says so');
ok(Math.abs(by('amazonFast').margin - 0.0997) < 0.001 && by('amazonFast').need === 63, 'Amazon margin ~10%; $63.00 would hit 50%');
const o2 = W.options({isbn:'9780764344404', list:34.99, today:'2026-12-05', needBy:'', set, typed:{amazon:31.5, direct:17.5}});
ok(W.rank(o2).pick.id === 'direct', 'no rush + a 50% quote from the publisher: publisher recommended');
ok(/\$34\.99 new/.test(W.quoteText(W.rank(o2).pick, 34.99)), 'the words to say: price and "new"');

// D. used, only when OK
const u = W.options({isbn:'9780764344404', list:34.99, today:'2026-12-05', set, typed:{u_thriftbooks:9.5, u_thriftbooksCond:'Very good'}, usedOk:true});
const tb = u.find(x => x.id === 'u_thriftbooks');
ok(u.filter(x => x.used).length === 5, 'used: AbeBooks, eBay, ThriftBooks, Biblio, Alibris');
ok(tb.cost === 9.5 && tb.cond === 'Very good' && /thriftbooks\.com/.test(tb.site), 'used price with shipping, condition and a search link');
ok(/used copy in very good condition/.test(W.quoteText(tb, 20)), 'the words say used and the condition');

// E. who may order on their own
const perm = {who:'Sam', on:true, maxOrder:40, maxDay:100, vendors:['amazon'], used:false};
ok(W.canBuy(perm, by('amazonFast'), 34.99, 0).ok, 'Sam may order a $31.50 Amazon copy');
ok(!W.canBuy(perm, by('amazonFast'), 34.99, 80).ok, '... but not past his $100 day');
ok(!W.canBuy(perm, by('faire'), 34.99, 0).ok, '... and not from Faire (not his vendor)');
ok(!W.canBuy(perm, tb, 20, 0).ok, '... and not used without the owner');
ok(!W.canBuy({who:'Sam', on:false}, by('amazonFast'), 34.99, 0).ok && !W.canBuy(null, by('amazonFast'), 34.99, 0).ok, 'no permission: it goes to the owner');
ok(!W.canBuy({who:'Sam', on:true, maxOrder:20}, by('amazonFast'), 34.99, 0).ok, 'over the per-order limit goes to the owner');

// F. declines are counted
const list = [{status:'declined', why:'slow', at:'2026-12-05T22:08:00Z'}, {status:'declined', why:'slow', at:'2026-11-20T10:00:00Z'}, {status:'declined', why:'price', at:'2026-12-01T10:00:00Z'}, {status:'declined', why:'slow', at:'2026-05-01T10:00:00Z'}, {status:'request', at:'2026-12-05T10:00:00Z'}];
const st = W.declineStats(list, '2026-12-05', 90);
ok(st[0].k === 'slow' && st[0].n === 2 && st[1].k === 'price', 'declines by reason, last 90 days, biggest first');
ok(W.needDate('2026-12-05', '2d') === '2026-12-07' && W.needDate('2026-12-05', 'none') === '', 'needed-by buttons become dates');
const e = W.directEmail({email:'customercare@schifferbooks.com', title:'A Tale of Two Rivers', isbn:'9780764344404', needBy:'2026-12-10'}, {name:'The Store', addr:'1 Main St'});
ok(/9780764344404/.test(e.subject) && /2026-12-10/.test(e.body) && !/\n\n\n/.test(e.body), 'publisher email drafted with ISBN and needed-by');

// special-order tracker + paid-never-ordered alarm (Christian approved Dec 19 2026)
const NOW = Date.parse('2026-12-19T15:00:00Z');
const T = W.track([{id:'a', site:'m', status:'request', at:'2026-12-17T10:00:00Z', paid:true, paidAt:'2026-12-17T10:00:00Z', name:'Heidi'},
  {id:'b', site:'m', status:'special', at:'2026-12-01', pick:{at:'2026-12-10'}}, {id:'c', site:'m', status:'special', arrivedAt:'2026-12-17T00:00:00Z'},
  {id:'d', site:'m', status:'special', pickedAt:'2026-12-18'}, {id:'e', site:'other', status:'request', at:'2026-12-01'}], NOW, {}, 'm');
ok(T.open.map(r => r.x.id).join() === 'a,b,c' && T.open[0].alarms[0].k === 'paid' && T.red === 1, 'board: paid-but-not-ordered on top in red; picked-up and other stores left out');
ok(T.open[1].alarms.some(a => a.k === 'late') && T.open[2].alarms.some(a => a.k === 'tell'), 'late from the seller, and here but nobody told them');
ok(W.move({status:'request'}, 'here', 'x') === null && W.move({status:'special'}, 'here', 't').arrivedAt === 't', 'moves only fit the stage');
ok(W.planOf(['Pro']) === 'pro' && W.planOf(['Special orders']) === 'orders' && W.planOf([], 'pro') === 'pro' && !W.allows('orders', 'quote') && W.allows('free', 'stock'), 'plans: Free stock, $14 tracker, $29 Customer order');
console.log(fails ? fails + ' failed' : 'All passed'); process.exit(fails ? 1 : 0);
