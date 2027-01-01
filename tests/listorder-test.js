// Run: node tests/listorder-test.js
// Order a customer's list (app/listorder.js), the rules only, no browser and no AI. The books and the expected
// answers are examples worked by hand; the names are made up.
//   A. reading the list: "Name: title", ISBNs, x2, "by Author", a pasted spreadsheet
//   B. publisher from the ISBN (Disney Hyperion -> PRH, VIZ, Yen, Macmillan, Sourcebooks, Harper) and from the name
//   C. routing: PRH direct; Faire paused -> Amazon; Macmillan/Sourcebooks -> Amazon; never Ingram or Book Outlet
//   D. cost and margin: PRH 50% off list; typed Amazon prices; under 50% flagged with the price that reaches it
//   E. arrival vs needed-by; order sheets (PRH paste file, Amazon cart with ISBN-10, two copies merged)
//   F. what must be fixed before the owner can place an order
const path = require('path');
const L = require(path.join(__dirname, '..', 'app', 'listorder.js'));
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

// A. reading
const typed = `Kid A: Heroes of Olympus House of Hades
Kid B - Complete Tales and Poems 9780394716787
9780345539809
Kid C: To All the Boys I've Loved Before x2
Red Rising by Pierce Brown
- Kid D: Jujutsu Kaisen 10`;
const rows = L.parseList(typed);
ok(rows.length === 6, 'six lines read from a typed list');
ok(rows[0].forWho === 'Kid A' && /House of Hades/.test(rows[0].title), '"Kid A: …" is who it\'s for');
ok(
  rows[1].forWho === 'Kid B' && rows[1].isbn === '9780394716787' && rows[1].title === 'Complete Tales and Poems',
  '" - " works too, and the ISBN is pulled out of the title',
);
ok(rows[2].isbn === '9780345539809' && !rows[2].forWho, 'a bare ISBN line');
ok(rows[3].qty === 2 && !/x2/.test(rows[3].title), '"x2" is two copies');
ok(rows[4].title === 'Red Rising' && rows[4].author === 'Pierce Brown', '"by Author" is split off');
ok(rows[5].forWho === 'Kid D' && rows[5].title === 'Jujutsu Kaisen 10', 'a bullet dash in front is ignored');
ok(
  L.isbn13('0-394-71678-7') === '9780394716787' && L.isbn13('9780394716788') === '',
  'ISBN-10 becomes 13; a bad check digit is refused',
);
ok(
  L.isbn10('9781974720750') === '1974720756' && L.isbn10('9781338735673') === '1338735675',
  'Amazon numbers (ISBN-10) match the hand-made cart list',
);

const sheet = `For,Ask,Pick,ISBN,Publisher,List price
Kid E,JJK volume 10,"Jujutsu Kaisen, Vol. 10",9781974720750,VIZ (S&S),9.99
Kid F,Hardy Boys (any book),The Tower Treasure #1 (hardcover),9780448489520,Grosset & Dunlap (PRH),10.99
Kid G,Girl manga (pick for her),Pick A: Witch Hat Atelier 1 / Pick B: A Sign of Affection 1,9781632367709 / 9781646511846,Kodansha (PRH),12.99 each`;
const sr = L.parseList(sheet);
ok(
  sr.length === 3 && sr[0].forWho === 'Kid E' && sr[0].isbn === '9781974720750' && sr[0].list === 9.99,
  'a pasted spreadsheet: For, ISBN and list price columns',
);
ok(sr[2].isbn === '9781632367709' && sr[2].list === 12.99, 'two ISBNs in one cell: the first is used');

// B. publisher groups
const g = i => L.groupOf(i).g;
ok(g('9781368051712') === 'prh', 'House of Hades (Disney Hyperion) -> PRH');
ok(g('9781974720750') === 'viz' && g('9781591164418') === 'viz', 'Jujutsu Kaisen and Bleach -> VIZ');
ok(g('9781975347840') === 'yen', 'Alya (Yen Press) -> Yen');
ok(
  g('9781250187642') === 'macmillan' && g('9781250895554') === 'macmillan',
  'Meet Me at Midnight, Gilded -> Macmillan',
);
ok(g('9781464230226') === 'sourcebooks', 'My Return to the Walter Boys -> Sourcebooks');
ok(
  g('9780062871558') === 'harper' && g('9780063459861') === 'harper',
  "Wrath & Mercy, Darktail's Judgment -> HarperCollins",
);
ok(
  g('9781442426719') === 'ss' && g('9781338735673') === 'scholastic',
  'To All the Boys -> S&S; Two Degrees -> Scholastic',
);
ok(g('9781632367709') === 'prh' && g('9780448489520') === 'prh', 'Kodansha and Grosset -> PRH');
ok(
  L.groupOf('', 'Tor Teen').g === 'macmillan' && L.groupOf('9799999999999', 'Yen Press').g === 'yen',
  'no known prefix: the publisher name decides',
);

// C. routing
const open = { target: 0.5, channels: {} };
const paused = { target: 0.5, channels: { faire: { open: false, why: 'paused until $500.00 is paid' } } };
ok(L.routeOf('prh', open).pick === 'prh', 'PRH books go PRH direct');
ok(
  L.routeOf('viz', open).pick === 'faire' && L.routeOf('viz', paused).pick === 'amazon',
  'VIZ goes through Faire; Faire paused -> Amazon',
);
ok(
  L.routeOf('viz', paused).skipped.find(x => x.id === 'faire').why === 'paused until $500.00 is paid',
  'the reason Faire was skipped is kept',
);
ok(
  L.routeOf('macmillan', open).pick === 'faire' && L.routeOf('sourcebooks', open).pick === 'amazon',
  'Macmillan: its Faire shop until the direct account is signed; Sourcebooks: Amazon (no account)',
);
ok(L.routeOf('other', open).pick === 'amazon', 'unknown publisher: Bookazine not open yet, so Amazon');
ok(
  !!L.blocked('Ingram Content') &&
    !!L.blocked('Book Outlet') &&
    !!L.blocked('bookoutlet_store') &&
    !L.blocked('Penguin Random House'),
  'Ingram and Book Outlet are blocked',
);

// D. cost and margin (the hand-made sheet's numbers)
const line = o => Object.assign({ do: 'order', qty: 1 }, o);
let m = L.marginOf(line({ ch: 'prh', list: 9.99 }), open);
ok(
  m.cost === 5 && Math.round(m.margin * 100) === 50 && m.ok,
  'House of Hades: PRH 50% -> cost $5.00, 50% margin at $9.99',
);
m = L.marginOf(line({ ch: 'amazon', list: 16.99, costTyped: 10.11 }), open);
ok(
  Math.round(m.margin * 100) === 40 && !m.ok && m.need === 20.22,
  'Meet Me at Midnight: Amazon $10.11 -> 40%, $20.22 reaches 50%',
);
m = L.marginOf(line({ ch: 'amazon', list: 9.99, costTyped: 7.19 }), open);
ok(Math.round(m.margin * 100) === 28 && m.need === 14.38, 'Jujutsu Kaisen 10 on Amazon: 28%, $14.38 reaches 50%');
m = L.marginOf(line({ ch: 'amazon', list: 17.99, costTyped: 6.46 }), open);
ok(Math.round(m.margin * 100) === 64 && m.ok, 'Two Degrees hc at the Amazon Business price: 64%');
m = L.marginOf(line({ ch: 'amazon', list: 16.99 }), open);
ok(m.cost == null, 'Amazon with no typed price: cost unknown (never guessed)');
m = L.marginOf(line({ ch: 'amazon', list: 16.99, costTyped: 10.11, price: 20.22 }), open);
ok(m.ok, 'charging $20.22 clears the flag');

// E. arrival and sheets
ok(
  L.arrival('2026-12-05', 5, '2026-12-12').fit === 'ok' &&
    L.arrival('2026-12-05', 7, '2026-12-12').fit === 'tight' &&
    L.arrival('2026-12-05', 14, '2026-12-12').fit === 'late',
  'arrival vs needed-by: in time, tight, late',
);
ok(
  L.leadFor(open, 'faire', 'harper') === 14 && L.leadFor(open, 'prh', 'prh') === 5,
  'Faire/Harper about 14 days; PRH 5',
);
const lines = [
  line({ id: '1', forWho: 'A', title: 'House of Hades', isbn: '9781368051712', ch: 'prh', list: 9.99 }),
  line({ id: '2', forWho: 'B', title: 'Complete Tales and Poems', isbn: '9780394716787', ch: 'prh', list: 21 }),
  line({ id: '3', forWho: 'C', title: 'Red Rising', isbn: '9780345539809', ch: 'prh', list: 18 }),
  line({
    id: '4',
    forWho: 'D',
    title: "To All the Boys I've Loved Before",
    isbn: '9781442426719',
    ch: 'amazon',
    list: 13.99,
    costTyped: 4.99,
  }),
  line({
    id: '5',
    forWho: 'E',
    title: "To All the Boys I've Loved Before",
    isbn: '9781442426719',
    ch: 'amazon',
    list: 13.99,
    costTyped: 4.99,
  }),
  line({ id: '6', forWho: 'F', title: 'Hardy Boys', isbn: '9780448489520', do: 'shelf', list: 10.99 }),
  line({
    id: '7',
    forWho: 'G',
    title: 'Placed already',
    isbn: '9781250895554',
    ch: 'amazon',
    list: 14.99,
    costTyped: 9.4,
    placed: true,
  }),
];
const sh = L.sheets(lines, open);
ok(sh.prh.paste === '9781368051712,1\n9780394716787,1\n9780345539809,1', 'PRH paste file matches the hand-made one');
ok(sh.prh.cost === 24.5 && sh.prh.sales === 48.99, 'PRH sheet: cost $24.50, sales $48.99');
ok(
  sh.amazon.rows.length === 1 &&
    sh.amazon.rows[0].qty === 2 &&
    sh.amazon.cart === "1442426713\tTo All the Boys I've Loved Before\tx2",
  'two kids, same book: one Amazon line × 2 with the ISBN-10',
);
ok(
  !sh.amazon.rows.some(r => r.isbn === '9781250895554') &&
    !Object.values(sh).some(s => s.rows.some(r => r.isbn === '9780448489520')),
  'shelf lines and already-placed lines are not on any sheet',
);

// F. before placing
let p = L.problems(
  line({ ch: 'ebay', title: 'Wrath & Mercy', isbn: '9780062871558', list: 17.99, costTyped: 10.8 }),
  open,
);
ok(
  p.some(x => /no remainder mark/.test(x)) && p.some(x => /Under 50%/.test(x)),
  'eBay line: needs the new-copy tick, and 40% is flagged',
);
p = L.problems(
  line({
    ch: 'ebay',
    title: 'Wrath & Mercy',
    isbn: '9780062871558',
    list: 17.99,
    costTyped: 10.8,
    newOk: true,
    price: 21.6,
    checks: { prh: { r: 'no' }, faire: { r: 'no' }, amazon: { r: 'no' } },
  }),
  open,
);
ok(p.length === 0, 'ticked new + charged $21.60: ready');
p = L.problems(line({ ch: 'amazon', title: 'Meet Me', list: 16.99 }), open);
ok(p.some(x => /No ISBN/.test(x)) && p.some(x => /Type your cost/.test(x)), 'no ISBN and no Amazon price: both said');
p = L.problems(line({ ch: 'amazon', isbn: '9781974720750', list: 9.99, costTyped: 7.19, underOk: true }), paused);
ok(
  p.length === 1 && /Check Penguin Random House first/.test(p[0]),
  "Amazon line: PRH not checked yet, so it can't be ordered (Faire is paused, so it doesn't count)",
);
p = L.problems(
  line({
    ch: 'amazon',
    isbn: '9781974720750',
    list: 9.99,
    costTyped: 7.19,
    underOk: true,
    checks: { prh: { r: 'no', from: 'hand', on: '2026-12-05' } },
  }),
  paused,
);
ok(p.length === 0, '"OK under target" lets a low-margin line through on purpose');
const t = L.totals(
  lines.filter(l => !l.placed),
  open,
);
ok(t.cost === 34.48 && t.sales === 76.97, 'list totals: cost $34.48, sales $76.97 (ordered lines)');

// G. the checked trail (Christian: "Like checked penguin house and faire?")
let tr = L.trail(
  line({
    ch: 'amazon',
    isbn: '9781250187642',
    checks: { prh: { r: 'no', from: 'hand', by: 'Owner', on: '2026-12-05' } },
  }),
  open,
);
ok(
  tr.map(x => x.id).join(',') === 'prh,ssd,hbg,scholastic,faire,bookazine,amazon,ebay,abebooks',
  'trail order: PRH, S&S, Hachette, Scholastic (direct), Faire, Bookazine, Amazon, eBay, AbeBooks',
);
ok(
  tr[0].state === 'no' && /checked by Owner, 2026-12-05/.test(tr[0].why),
  "PRH: doesn't have it, checked by the owner on Dec 5",
);
ok(
  tr[4].state === 'open' && tr[4].before && tr[1].state === 'closed',
  'S&S direct: account not open; Faire not checked yet, and it comes before Amazon',
);
ok(tr[5].state === 'closed' && tr[6].state === 'pick', 'Bookazine: account not open; Amazon: buying here');
ok(
  L.unchecked(line({ ch: 'amazon', checks: { prh: { r: 'no' } } }), open)
    .map(x => x.id)
    .join() === 'faire',
  'only Faire still needs a look',
);
tr = L.trail(line({ ch: 'faire', checks: { faire: { r: 'yes', from: 'feed', on: '2026-12-04', cost: 5.39 } } }), open);
ok(
  /vendor feed, 2026-12-04/.test(tr[4].why) && tr[4].state === 'pick',
  'a vendor feed answer is dated and says where it came from',
);
ok(
  L.marginOf(line({ ch: 'faire', list: 9.99, checks: { faire: { r: 'yes', from: 'feed', cost: 5.39 } } }), open).src ===
    'vendor feed',
  'cost from the vendor feed wins over the discount guess',
);
p = L.problems(line({ ch: 'prh', isbn: '9781368051712', list: 9.99, checks: { prh: { r: 'no' } } }), open);
ok(
  p.some(x => /marked as not having it/.test(x)),
  "can't order from a vendor marked as not having it",
);
ok(
  L.trail(line({ ch: 'amazon' }), { channels: { ingram: {} } }).every(x => !/ingram/i.test(x.t)),
  'Ingram never appears in the trail',
);

// A publisher's own counter is asked only about the publishers it ships for (bot pass 11: a VIZ book said "check PRH")
const ask = (g, ch, set) =>
  L.unchecked(line({ g, ch }), set || open)
    .map(x => x.id)
    .join();
ok(
  ask('viz', 'faire') === '' && ask('yen', 'faire') === '',
  'VIZ and Yen Press from Faire: nothing else to check first',
);
ok(
  ask('viz', 'amazon') === 'faire' && ask('harper', 'amazon') === 'faire',
  'VIZ or Harper from Amazon: only Faire first',
);
ok(ask('prh', 'amazon') === 'prh,faire', 'a PRH book from Amazon: PRH and Faire first, as before');
ok(
  ask('other', 'amazon') === 'prh,faire' && ask('', 'amazon') === 'prh,faire',
  'publisher not known: every open vendor, as before',
);
const direct = { channels: { ssd: { open: true }, hbg: { open: true }, scholastic: { open: true } } };
ok(
  ask('viz', 'faire', direct) === 'ssd' &&
    ask('yen', 'faire', direct) === 'hbg' &&
    ask('scholastic', 'faire', direct) === 'scholastic',
  'once the direct accounts open, each is asked only about its own publishers',
);
ok(ask('viz', 'faire', { channels: {}, routes: { viz: ['prh', 'faire'] } }) === 'prh', "the owner's own route wins");
tr = L.trail(line({ g: 'viz', ch: 'faire', checks: { prh: { r: 'no', from: 'hand', on: '2026-12-05' } } }), open);
ok(tr[0].state === 'no' && tr[2].state === 'na' && tr[1].state === 'closed', 'an answer already given still shows');

// H. the running order list
const sheetText = `Route,Source,ISBN,Title,Qty,Status,Note
Faire (Hachette / S&S) — PAUSED,Counter ask Dec 3,9781974768639,"After God, Vol. 10",1,Check Faire order first,"may be on TESTORD789"
PRH direct,Nov 27 restock,9781646516568,My Dress-Up Darling 01,2,Order,
Already ordered,Counter ask Dec 3,9781421597713,Death Note All-in-One,1,On the way,
Bookazine pending → Amazon if needed now,Nov 27 restock,9781638589679,Some Seven Seas book,1,Order,`;
const q = L.importRows(sheetText, open);
ok(q.length === 3, 'restock sheet: 3 lines, the "Already ordered" one left out');
ok(
  q[0].ch === 'faire' && q[1].ch === 'prh' && q[1].qty === 2 && q[2].ch === 'bookazine',
  'each line waits under the vendor its Route names (Faire, PRH, Bookazine)',
);
ok(
  L.preferred('9781974720750', '', open) === 'ssd' && L.routeOf('viz', open).pick === 'faire',
  'VIZ: preferred is S&S direct (waits there); buying now still falls to Faire/Amazon',
);
const gq = L.queueGroups(
  [
    { ch: 'prh', qty: 3, cost: 5 },
    { ch: 'faire', qty: 2, cost: null },
    { ch: 'scholastic', qty: 100, cost: 9 },
    { ch: 'amazon', qty: 1, cost: 7.19 },
  ],
  { target: 0.5, channels: { faire: { open: false, why: 'paused until $500.00 is paid' }, scholastic: { min: 1500 } } },
);
ok(gq[0].ch === 'prh' && gq[0].open && gq[0].cost === 15, 'open vendors first: PRH ready, 3 books, $15.00');
const sch = gq.find(x => x.ch === 'scholastic'),
  fa = gq.find(x => x.ch === 'faire');
ok(
  !sch.open && sch.min === 1500 && sch.toMin === 600 && sch.books === 100,
  'Scholastic waits for its account, $900 of a $1,500 minimum: $600 to go',
);
ok(
  !fa.open && fa.why === 'paused until $500.00 is paid' && fa.unpriced === 1,
  'Faire lines wait, with the reason; unpriced lines counted',
);
ok(
  L.vendorOf('Faire (Hachette / S&S)') === 'faire' &&
    L.vendorOf('Simon & Schuster (direct)') === 'ssd' &&
    L.vendorOf('Amazon UK') === 'amazon',
  'vendor names map to the right account',
);

// Dec 18 counter lesson: a series ask becomes one line per volume, minus the ones they have
{
  const ex = L.parseList('Siege of Terra 1-4, 7\nAjin vol 1, 3, 4 (has 2)\nDog Man 15\nMia - Death Note 1 & 2');
  ok(ex.length === 11, 'series asks expand to one line per volume (' + ex.length + ')');
  ok(
    ex.filter(l => /Ajin/.test(l.raw)).length === 3 && !ex.some(l => /Ajin vol 2/.test(l.raw)),
    'volumes they have are left out',
  );
  ok(ex.filter(l => l.forWho === 'Mia').length === 2, 'the "for" name stays on each volume');
  ok(
    L.expandSeries('Fahrenheit 451').length === 1 && L.expandSeries('Catch-22').length === 1,
    'a title ending in a number stays one book',
  );
}

// Dec 19 counter lesson: a line that names no book must be pinned down before the customer leaves
{
  const v = L.parseList(
    'Sweetest Fig\ntwo more\nthe third one\ndad book\nsomething for my niece\nThe Farmer\nOne More Thing\nAnother Country\nSomething Wicked This Way Comes\nAnything Is Possible',
  );
  const vague = v.filter(L.isVague).map(l => l.ask);
  ok(
    vague.length === 4 && vague.includes('two more') && vague.includes('dad book'),
    'vague lines are caught (' + vague.join(' | ') + ')',
  );
  ok(
    !v.some(l => /One More Thing|Another Country|Farmer|Wicked|Possible/.test(l.ask) && L.isVague(l)),
    'real titles are not called vague',
  );
}

console.log(fails ? fails + ' FAILED' : 'All passed');
process.exit(fails ? 1 : 0);
