// Run: node tests/talkorder-test.js
// "Talk it through" (app/talkorder.js), the rules only: reading a counter conversation, picking the lane for each book,
// postage at cost, one dollar amount, and the auto-order limit. Christian's choices (Dec 7 2026): drop-ship floor 35%,
// customers pay postage only when it's mailed and only what it costs, prices never above list, auto-order under a limit.
const path = require('path');
const T = require(path.join(__dirname, '..', 'app', 'talkorder.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const today = '2026-12-07'; // a Monday

// A. reading what was said
const talk = 'Hi! So my grandson is really into manga. He wants volumes one through three of Chainsaw Man, and also a book called The Hobbit by Tolkien. ' +
  'We need them by Christmas. Can you mail them to my house? My name is Linda, 715-555-0134.';
const r = T.read(talk, today);
ok(r.books.length === 4, '4 books heard: 3 volumes + The Hobbit (' + r.books.map(b => b.title).join(' | ') + ')');
ok(r.books[0].title === 'Chainsaw Man, Vol. 1' && r.books[2].title === 'Chainsaw Man, Vol. 3', 'volumes one through three of Chainsaw Man, spelled-out numbers');
const hob = r.books.find(b => /hobbit/i.test(b.title));
ok(hob && hob.title === 'The Hobbit' && hob.author === 'Tolkien', '"a book called The Hobbit by Tolkien"');
ok(r.need.by === '2026-12-24' && r.need.said === 'by Christmas', 'by Christmas = Dec 24');
ok(r.how === 'mail', '"mail them to my house" = mailed');
ok(r.who.name === 'Linda' && r.who.phone === '715-555-0134', 'name and phone heard');
ok(!r.used, 'used not mentioned = new copies');

ok(T.asks('One Piece volume 105 please').map(b => b.title).join() === 'One Piece, Vol. 105', '"One Piece volume 105"');
ok(T.asks('do you have 9780593135204').map(b => b.isbn).join() === '9780593135204', 'an ISBN read out');
ok(T.asks('I need two copies of Wonder for my class').map(b => b.title + ' x' + b.qty).join() === 'Wonder x2', '"two copies of Wonder"');
ok(T.asks('I\'m just looking, thanks').length === 0, 'small talk is not a book');
ok(T.needBy('no rush at all', today).by === '', 'no rush');
ok(T.needBy('can I get it by Friday', today).by === '2026-12-11', 'by Friday = this Friday');
ok(T.needBy('next week is fine', today).by === '2026-12-14', 'next week');
ok(T.needBy('in two weeks', today).by === '2026-12-21', 'in two weeks');
ok(T.delivery('I\'ll come by and get it, I can pick it up') === 'pickup' && T.delivery('volume 4 please') === 'pickup', 'pickup is the default');
ok(T.usedOk('a used copy is fine') && T.usedOk('it doesn\'t have to be new'), 'used is fine, two ways');

// B. lanes: a PRH book picked up, then mailed with Bookazine open
const set = {target:0.5, channels:{}, talk:{drop:{open:true}}};
const prhBook = {isbn:'9780593135204', title:'Project Hail Mary', list:18, qty:1}; // PRH ISBN prefix
const pick = T.lanes(prhBook, {set, today, needBy:'', how:'pickup'});
ok(!pick.some(l => l.lane === 'drop'), 'pickup never drop-ships');
const bp = T.best(pick);
ok(bp.id === 'prh' && Math.abs(bp.margin - 0.5) < 0.001 && bp.ok, 'PRH to the store at 50%, best lane for pickup');
const mail = T.lanes({isbn:'9781250000001', title:'Some Other Book', list:18, qty:1}, {set, today, needBy:'', how:'mail'});
const drop = mail.find(l => l.lane === 'drop');
ok(drop && drop.cost === 11.8 && Math.abs(drop.margin - 0.3444) < 0.001, 'Bookazine drop-ship: 40% off + $1 fee = $11.80, 34%');
ok(drop.floor === 0.35 && drop.ok === false, '... just under the 35% drop-ship floor, so it says so');
const set2 = {target:0.5, channels:{}, talk:{drop:{open:true, fee:0.5}}};
const d2 = T.lanes({isbn:'9781250000001', list:18}, {set:set2, today, how:'mail'}).find(l => l.lane === 'drop');
ok(d2.ok === true, 'with a 50c fee it clears 35%');
ok(!T.lanes({isbn:'9781250000001', list:18}, {set:{target:0.5, channels:{}}, today, how:'mail'}).some(l => l.lane === 'drop'), 'no drop-ship lane until the Bookazine account is marked open');
ok(T.best(T.lanes(Object.assign({shelf:2}, prhBook), {set, today, how:'pickup'})).lane === 'shelf', 'on the shelf wins');

// C. postage at cost, and the dollar amount
ok(T.shipCost(1, {}) === 5.03, 'one book mailed: $4.63 + $0.40 mailer = $5.03');
ok(T.shipCost(3, {}) === 6.73, 'three books: 3 lb = $6.73');
ok(T.shipCost(3, {talk:{freeShipOver:50}}, 60) === 0 && T.shipCost(3, {talk:{freeShipOver:50}}, 40) === 6.73, 'free postage only over the line the owner sets');
ok(T.shipCost(0, {}) === 0, 'pickup: no postage');
const lines = [{title:'Chainsaw Man, Vol. 1', qty:1, list:9.99, pick:{lane:'store', cost:5, margin:0.5, ok:true, at:'2026-12-12'}},
  {title:'Chainsaw Man, Vol. 2', qty:1, list:9.99, price:12, pick:{lane:'store', cost:5, margin:0.5, ok:true, at:'2026-12-12'}},
  {title:'The Hobbit', qty:1, list:14.99, pick:{lane:'shelf', at:today}}];
const qm = T.quote(lines, 'mail', {});
ok(qm.books === 34.97, 'books at list; a typed price above list is cut back to list ($34.97)');
ok(qm.ship === 6.73 && qm.total === 41.7, 'mailed: postage at cost $6.73, total $41.70');
const qp = T.quote(lines, 'pickup', {});
ok(qp.ship === 0 && qp.total === 34.97, 'pickup: no postage');
ok(/\$34\.97/.test(T.words(qm)) && /just what the postage costs us/.test(T.words(qm)) && /by about 2026-12-12/.test(T.words(qm)), 'the words: books, postage at cost, the date');
ok(/pick them up/.test(T.words(qp)), 'pickup words');

// D. auto-order limit
ok(T.settings({}).autoLimit === 75 && T.settings({}).dropFloor === 0.35, 'defaults: auto-order up to $75 of our cost, drop-ship floor 35%');
ok(T.autoOk({lane:'store', cost:9, ok:true, floor:0.5}, 2, {}).ok, '$18 of cost, at the floor: orders by itself');
ok(!T.autoOk({lane:'store', cost:40, ok:true, floor:0.5}, 2, {}).ok, '$80 of cost: waits for the owner');
ok(!T.autoOk({lane:'drop', cost:11.8, ok:false, floor:0.35}, 1, {}).ok, 'under its floor: waits for the owner');
ok(!T.autoOk({lane:'store', cost:9, ok:true}, 1, {talk:{autoLimit:0}}).ok, 'limit 0 = always ask');
ok(!T.autoOk({lane:'shelf'}, 1, {}).ok, 'shelf books are pulled, not ordered');

// Dec 24 2026 button stress test: what a customer says out loud at the counter (fastorder.js, wantbook.js)
{
  const FO = require(path.join(__dirname, '..', 'app', 'fastorder.js')), WB = require(path.join(__dirname, '..', 'app', 'wantbook.js'));
  const said = t => Object.values(FO.parse(t, '2026-12-24')).find(Array.isArray).map(b => (b.title || b.ask) + b.vols.map(v => ' ' + v).join('') + ' x' + b.qty).join(' | ');
  ok(said('I need three copies of The Hobbit and one copy of Emma') === 'The Hobbit x3 | Emma x1', 'the book before "and one copy of" is kept');
  ok(said('Dune two copies') === 'Dune x2', '"Dune two copies" is two of Dune');
  ok(said('one piece volume twenty one') === 'One Piece 21 x1', '"volume twenty one" is 21, not 20 and 1');
  const by = d => WB.parseSpoken('dune by christmas', d).needBy;
  ok(by('2026-12-10') === '2026-12-22' && by('2026-12-23') === '2026-12-25' && by('2026-12-25') === '2026-12-25', '"by Christmas" in the last days is this Christmas, not next year\'s');
}

console.log(fails ? fails + ' FAILED' : 'All talk-it-through tests passed');
process.exit(fails ? 1 : 0);
