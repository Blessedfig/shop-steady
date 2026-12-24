// Run: node tests/wantbook-test.js
// "Order a book for a customer" (app/wantbook.js), the rules only. The case is real: Dec 5 2026, a customer asked for
// "A Tale of Two Rivers" (Schiffer, 9780764344404, $34.99), showed a Google answer naming two different books, and said no
// because about a week was too slow.
const path = require('path');
const W = require(path.join(__dirname, '..', 'app', 'wantbook.js'));
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

// A. reading the screenshot text
const shot =
  '"A Tale of Two Rivers" most commonly refers to Ronald F. Lasko\'s 2013 book on fly fishing Cape Cod\'s Quashnet and Mashpee rivers, though the phrase also titles several other works. Fly Fishing Book (Ronald F. Lasko): Focuses on sea-run brook trout. Arizona History Book (Stanley C. Brown): The Tale of Two Rivers covers settler history along the East Verde River.';
const p = W.parseAsk(shot);
ok(p.title === 'A Tale of Two Rivers', 'quoted title read from the search text');
ok(p.author === 'Ronald F. Lasko' && p.year === '2013', 'author and year from "Ronald F. Lasko\'s 2013 book"');
ok(
  p.others.length === 1 && p.others[0].author === 'Stanley C. Brown' && p.others[0].title === 'The Tale of Two Rivers',
  'the other book with the same name is noticed',
);
ok(W.parseAsk('tale of two rivers by Lasko').author === 'Lasko', '"by Author" typed at the counter');
ok(W.parseAsk('she wants 9780764344404').isbn === '9780764344404', 'an ISBN anywhere in the text');
ok(
  W.ambiguous([{ author: 'Ronald F. Lasko' }, { author: 'Stanley C. Brown' }]) &&
    !W.ambiguous([{ author: 'Ronald F. Lasko' }, { author: 'Ronald F. Lasko' }]),
  'two authors = ask which one',
);

// B. small press
ok(W.pressOf('9780764344404').id === 'schiffer', 'Schiffer found from the ISBN');
ok(W.pressOf('', 'Schiffer Publishing, Ltd.').id === 'schiffer', '... and from the publisher name');
ok(W.pressOf('9780593135204') === null, 'a PRH book is not a small press');

// C. options for the real case: needed in 3 days, Amazon typed at $31.50
const set = { target: 0.5, channels: {} };
const o = W.options({
  isbn: '9780764344404',
  list: 34.99,
  today: '2026-12-05',
  needBy: '2026-12-08',
  set,
  typed: { amazon: 31.5 },
});
const by = id => o.find(x => x.id === id);
ok(
  by('direct') && by('direct').email === 'customercare@schifferbooks.com' && by('direct').cost == null,
  'publisher direct offered, cost waits for their quote',
);
ok(by('faire') && by('faire').min === 150, "Faire's Schiffer shop with its $150 minimum");
ok(by('amazonFast').at === '2026-12-07' && by('amazonFast').fit === 'ok', 'fastest Amazon arrives in 2 days, in time');
ok(by('faire').fit === 'late', 'Faire is too late for a 3-day need');
ok(!o.some(x => x.used), 'no used sellers unless the customer says used is fine');
const r = W.rank(o);
ok(r.fastest.id === 'amazonFast' && r.pick.id === 'amazonFast', 'in time beats margin: Amazon fastest recommended');
ok(r.best.id === 'faire', 'best margin is still shown (Faire)');
ok(r.noneOk, 'nothing reaches 50%: the screen says so');
ok(
  Math.abs(by('amazonFast').margin - 0.0997) < 0.001 && by('amazonFast').need === 63,
  'Amazon margin ~10%; $63.00 would hit 50%',
);
const o2 = W.options({
  isbn: '9780764344404',
  list: 34.99,
  today: '2026-12-05',
  needBy: '',
  set,
  typed: { amazon: 31.5, direct: 17.5 },
});
ok(W.rank(o2).pick.id === 'direct', 'no rush + a 50% quote from the publisher: publisher recommended');
ok(/\$34\.99 new/.test(W.quoteText(W.rank(o2).pick, 34.99)), 'the words to say: price and "new"');

// D. used, only when OK
const u = W.options({
  isbn: '9780764344404',
  list: 34.99,
  today: '2026-12-05',
  set,
  typed: { u_thriftbooks: 9.5, u_thriftbooksCond: 'Very good' },
  usedOk: true,
});
const tb = u.find(x => x.id === 'u_thriftbooks');
ok(u.filter(x => x.used).length === 5, 'used: AbeBooks, eBay, ThriftBooks, Biblio, Alibris');
ok(
  tb.cost === 9.5 && tb.cond === 'Very good' && /thriftbooks\.com/.test(tb.site),
  'used price with shipping, condition and a search link',
);
ok(/used copy in very good condition/.test(W.quoteText(tb, 20)), 'the words say used and the condition');

// E. who may order on their own
const perm = { who: 'Sam', on: true, maxOrder: 40, maxDay: 100, vendors: ['amazon'], used: false };
ok(W.canBuy(perm, by('amazonFast'), 34.99, 0).ok, 'Sam may order a $31.50 Amazon copy');
ok(!W.canBuy(perm, by('amazonFast'), 34.99, 80).ok, '... but not past his $100 day');
ok(!W.canBuy(perm, by('faire'), 34.99, 0).ok, '... and not from Faire (not his vendor)');
ok(!W.canBuy(perm, tb, 20, 0).ok, '... and not used without the owner');
ok(
  !W.canBuy({ who: 'Sam', on: false }, by('amazonFast'), 34.99, 0).ok && !W.canBuy(null, by('amazonFast'), 34.99, 0).ok,
  'no permission: it goes to the owner',
);
ok(
  !W.canBuy({ who: 'Sam', on: true, maxOrder: 20 }, by('amazonFast'), 34.99, 0).ok,
  'over the per-order limit goes to the owner',
);

// F. declines are counted
const list = [
  { status: 'declined', why: 'slow', at: '2026-12-05T22:08:00Z' },
  { status: 'declined', why: 'slow', at: '2026-11-20T10:00:00Z' },
  { status: 'declined', why: 'price', at: '2026-12-01T10:00:00Z' },
  { status: 'declined', why: 'slow', at: '2026-05-01T10:00:00Z' },
  { status: 'request', at: '2026-12-05T10:00:00Z' },
];
const st = W.declineStats(list, '2026-12-05', 90);
ok(st[0].k === 'slow' && st[0].n === 2 && st[1].k === 'price', 'declines by reason, last 90 days, biggest first');
ok(
  W.needDate('2026-12-05', '2d') === '2026-12-07' && W.needDate('2026-12-05', 'none') === '',
  'needed-by buttons become dates',
);
const e = W.directEmail(
  {
    email: 'customercare@schifferbooks.com',
    title: 'A Tale of Two Rivers',
    isbn: '9780764344404',
    needBy: '2026-12-10',
  },
  { name: 'The Store', addr: '1 Main St' },
);
ok(
  /9780764344404/.test(e.subject) && /2026-12-10/.test(e.body) && !/\n\n\n/.test(e.body),
  'publisher email drafted with ISBN and needed-by',
);

// G. Which book, which edition: the real Huck Finn test at the counter (Dec 9 2026). The old screen showed the 1885 first
// edition with three random ISBNs, Tom Sawyer Detective and a two-novel collection as if they were the same book.
const HF = require(path.join(__dirname, 'fixtures', 'huckfinn-openlibrary.json'));
const ws = W.worksFrom(HF.search.docs, 'Huckleberry Finn');
ok(
  ws[0].title === 'Adventures of Huckleberry Finn' && ws[0].same && ws[0].keys.length === 2,
  'the book itself is first; its duplicate record is folded in',
);
ok(
  ws.filter(w => w.same).length === 1,
  'only one "same book": Tom Sawyer Detective, the collection, the study guide and Huck Finn\'s America are other books',
);
ok(ws.find(w => /Novels/.test(w.title)).collection, 'the two-novel volume is marked as a collection');
ok(!W.ambiguous(ws.filter(w => w.same)), 'one author: no "which book?" question, editions open straight away');
const set2 = { target: 0.5, channels: {} };
const ed = W.cleanEditions(HF.editions.entries, {}, set2);
const isb = ed.top.map(x => x.isbn);
ok(
  ed.top[0].isbn === '9780143107323' && ed.top[0].fmt === 'Paperback',
  'best pick: Penguin Classics paperback (PRH account, 50% off)',
);
ok(
  isb.includes('9780553210798') && isb.includes('9780451530943'),
  'Bantam and Signet mass market (also PRH) are on top',
);
ok(ed.top.length <= 4, 'at most 4 cards up top; the rest are one tap away');
ok(
  ![...ed.top, ...ed.more].some(x => /^979885|^9781505|^978849|^9781101663950/.test(x.isbn)),
  'no print-on-demand, Spanish or ebook editions',
);
ok(
  ed.hidden.noIsbn === 1 && ed.hidden.pod === 2 && ed.hidden.lang === 1 && ed.hidden.notPrint === 1,
  'what was left out is counted, with the reason',
);
ok(
  ed.hidden.old === 0 && isb.length + ed.more.length === 6,
  'older printings from known publishers (Dover 1994, Wordsworth 1992) are kept, just lower',
);
ok(
  W.cleanEditions([{ isbn_13: ['9781234567897'], publishers: ['Some Small House'], publish_date: '1971' }], {}, set2)
    .hidden.old === 1,
  'an old printing from an unknown publisher is left out',
);
ok(
  /Penguin Random House \(our account\) · 50% off/.test(W.whyEd(ed.top[0])),
  'the card says why: our PRH account, 50% off',
);
const shelf = W.cleanEditions(
  HF.editions.entries,
  { 9780486280615: { title: 'Adventures of Huckleberry Finn', onhand: 2, price: 4.99, offers: [] } },
  set2,
);
ok(
  shelf.top[0].isbn === '9780486280615' && /2 on our shelf/.test(W.whyEd(shelf.top[0])) && shelf.top[0].list === 4.99,
  'our shelf comes first, even for an older printing',
);
const feed = W.cleanEditions(
  HF.editions.entries,
  {
    9780393966404: {
      title: 'Adventures of Huckleberry Finn',
      offers: [{ vendor: 'Bookazine', availability: 'in_stock' }],
    },
  },
  set2,
);
ok(
  feed.top.some(x => x.isbn === '9780393966404' && /In stock at Bookazine/.test(W.whyEd(x))),
  'an edition in our own vendor list is kept and says where',
);

// special-order tracker + paid-never-ordered alarm (Christian approved Dec 19 2026)
const NOW = Date.parse('2026-12-19T15:00:00Z');
const T = W.track(
  [
    {
      id: 'a',
      site: 'm',
      status: 'request',
      at: '2026-12-17T10:00:00Z',
      paid: true,
      paidAt: '2026-12-17T10:00:00Z',
      name: 'Heidi',
    },
    { id: 'b', site: 'm', status: 'special', at: '2026-12-01', pick: { at: '2026-12-10' } },
    { id: 'c', site: 'm', status: 'special', arrivedAt: '2026-12-17T00:00:00Z' },
    { id: 'd', site: 'm', status: 'special', pickedAt: '2026-12-18' },
    { id: 'e', site: 'other', status: 'request', at: '2026-12-01' },
  ],
  NOW,
  {},
  'm',
);
ok(
  T.open.map(r => r.x.id).join() === 'a,b,c' && T.open[0].alarms[0].k === 'paid' && T.red === 1,
  'board: paid-but-not-ordered on top in red; picked-up and other stores left out',
);
ok(
  T.open[1].alarms.some(a => a.k === 'late') && T.open[2].alarms.some(a => a.k === 'tell'),
  'late from the seller, and here but nobody told them',
);
ok(
  W.move({ status: 'request' }, 'here', 'x') === null && W.move({ status: 'special' }, 'here', 't').arrivedAt === 't',
  'moves only fit the stage',
);
ok(
  W.planOf(['Pro']) === 'pro' &&
    W.planOf(['Special orders']) === 'orders' &&
    W.planOf([], 'pro') === 'pro' &&
    !W.allows('orders', 'quote') &&
    W.allows('free', 'stock'),
  'plans: Free stock, $14 tracker, $29 Customer order',
);
// Dec 18 counter lesson: nicknames and misheard titles are learned from the store's own saved asks
{
  let L = [];
  L = W.learnHeard(L, 'Kirby', "Kiki's Delivery Service", '9781984896698');
  L = W.learnHeard(L, 'the warped and the wicked necron book', 'The Infinite and the Divine', '9781789998320');
  L = W.learnHeard(L, 'stalking jack the ripper box set', 'Stalking Jack the Ripper', '');
  ok(L.length === 2, 'a nickname is kept; an ask that already names the book is not');
  ok(W.heardAs(L, 'kirby').title === "Kiki's Delivery Service", '"Kirby" next time suggests Kiki\'s');
  ok(
    W.heardAs(L, 'Warped and the Wicked').title === 'The Infinite and the Divine',
    'the misheard Warhammer title is found from part of the words',
  );
  ok(W.heardAs(L, 'wicked') === null && W.heardAs(L, 'kirby air riders') === null, 'one shared word is not enough');
  const G = require(path.join(__dirname, '..', 'app', 'listorder.js'));
  const st = { target: 0.5, gameTarget: 0.4, channels: {} };
  ok(
    G.targetFor({ title: 'The Infinite and the Divine', pub: 'Black Library' }, st) === 0.4 &&
      G.targetFor({ title: 'Dog Man 15' }, st) === 0.5 &&
      G.targetFor({ pub: 'Black Library' }, { target: 0.5 }) === 0.5,
    'game books use the lower target only when the owner set one',
  );
}

console.log(fails ? fails + ' failed' : 'All passed');
process.exit(fails ? 1 : 0);
