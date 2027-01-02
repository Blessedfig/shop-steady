// Run: node tests/keepstock-test.js
// Keep in stock, the order log, the "already ordered" guard and Email watch, without a browser:
//   A. a Faire order email (made-up, in Faire's Dec 2026 layout) is read with its quantities and order size
//   B. the guard: a restock line for a title already on a Faire order goes down and says when and where it was ordered;
//      a PO counted by the database is not taken off twice; past the keep-in-stock number says so
//   C. the keep-in-stock spreadsheet loads (quoted commas too) and vol 1 vs later volumes get their own numbers
//   D. Email watch: one reader feeds orders AND bills, an email read days later keeps its own date, a Gmail
//      forwarding code is picked out, the same email twice is kept once
//   E. Faire orders whose emails name only some products are listed until the full list is pasted
//   F. "Add to Shopify now" sends only what was counted at check-in, never what the email said
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const ROOT = path.join(__dirname, '..');
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

const state = {
  site: 's1',
  tier: 'owner',
  arrivals: [],
  receiving: [],
  keep: [],
  cashflow: {},
  people: { customers: { s1: [] } },
};
const iso = d => d.toISOString().slice(0, 10);
const A = {
  state: () => state,
  isoDay: iso,
  dayOf: t => (!t ? '' : /^\d{4}-\d\d-\d\d$/.test(t) ? t : iso(new Date(t))),
  addDays: (d, n) => {
    const x = new Date(d + 'T12:00:00');
    x.setDate(x.getDate() + n);
    return iso(x);
  },
  uid: (() => {
    let i = 0;
    return () => 'id' + ++i;
  })(),
  me: () => 'Tester',
  save: () => {},
  route: () => {},
  go: () => {},
  param: () => '',
  site: () => ({ name: 'Test' }),
  h: () => ({ append() {}, addEventListener() {} }),
  head: () => ({}),
  toast: () => {},
  fmtDate: d => d,
  fmtTime: d => d,
  register: () => {},
  homeHooks: [],
  ownerHooks: [],
  VIEWS: {},
  viewOn: () => true,
  addScreenTips: () => {},
  download: () => {},
  toCsv: r => r.map(x => x.join(',')).join('\n'),
  D: { BUSINESS_TYPES: {} },
  demo: true,
};
const ctx = {
  window: { SSApp: A },
  document: { addEventListener: () => {} },
  location: { hash: '#/' },
  console,
  Date,
  Set,
  Object,
  Array,
  String,
  Math,
  JSON,
  RegExp,
  Number,
  Promise,
  isFinite,
  Infinity,
  parseInt,
  encodeURIComponent,
  decodeURIComponent,
};
ctx.window.window = ctx.window;
ctx.SSApp = A;
vm.createContext(ctx);
['allin.js', 'bills.js', 'keepstock.js', 'mailwatch.js'].forEach(f =>
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', f), 'utf8'), ctx),
);
const X = ctx.window.SSAllIn,
  K = ctx.window.SSKeep,
  M = ctx.window.SSMailWatch;
ok(!!(X && K && M && ctx.window.SSBills), 'allin, bills, keepstock and mailwatch load together');

// A. a Faire order email, same shape as Faire's "Thanks for your order" (products made up)
const faireOrder = `<html><body><p>Thanks! We’ve received your order</p><p>We’ll let you know as soon as Hachette Book Group confirms your order and finalizes the shipping and tracking details.</p>
<p>Order summary</p><p>#ABCD123456</p><p>Hachette Book Group</p><p>41 items · $369.13</p><p>Est. Nov 14</p>
<img alt="Moon Garden, Vol. 2: Trade Paperback"><p>Moon Garden, Vol. 2: Trade Paperback $19.50 Qty: 3</p>
<img alt="Paper Lantern Puzzle"><p>Paper Lantern Puzzle $22.00 Qty: 2</p>
<p>View all products</p><p>Ideas for you</p><img alt="Something Else Entirely"><p>faire.com</p></body></html>`;
const fo = X.readNotices(faireOrder);
ok(
  fo.length === 1 && fo[0].kind === 'order' && fo[0].order === 'ABCD123456' && fo[0].size === 41,
  'Faire order email: order number and "41 items"',
);
ok(
  fo[0] && fo[0].lines.length === 2 && fo[0].lines[0].qty === 3 && fo[0].lines[1].qty === 2,
  'Faire order email: quantities read next to each product (3 and 2), "Ideas for you" ignored',
);

// D (first half). Email watch reads it, as if it came in on Nov 4 and was read today
const r = M.readEmail(faireOrder, { at: '2026-11-04T15:10:00Z', from: 'updates@info.faire.com' });
ok(
  r.notices.length === 1 && r.notices[0].date === '2026-11-04',
  'an email read later keeps the day it came (Nov 4), not today',
);
const n1 = M.useEmail(r, 'Zoho Mail'),
  n2 = M.useEmail(M.readEmail(faireOrder, { at: '2026-11-04T15:10:00Z' }), 'Gmail');
ok(n1 === 1 && n2 === 0 && state.arrivals.length === 1, 'the same email from two mailboxes is kept once');

// B. the guard on a restock line for the same title
let g = K.guard({ code: '9798855441499', title: 'Moon Garden, Vol. 2', want: 3, shelf: 0, po: 0 });
ok(
  g.already.length === 1 && g.already[0].qty === 3 && g.suggest === 0,
  'restock wanted 3 Moon Garden 2: already ordered 3, suggestion goes to 0',
);
ok(
  /Already ordered 3 on 2026-11-04 \(Faire ABCD123456\)/.test(K.lineText(g.already[0])) &&
    /not shipped yet/.test(K.lineText(g.already[0])),
  'the warning says how many, when and where: "' + K.lineText(g.already[0]) + '"',
);
g = K.guard({ code: '', title: 'Moon Garden, Vol. 3', want: 2, shelf: 0, po: 0 });
ok(g.already.length === 0 && g.suggest === 2, 'volume 3 is a different book: nothing taken off');
g = K.guard({ code: '', title: 'Moon Garden, Vol. 2', want: 5, shelf: 0, po: 3 });
ok(g.suggest === 5 && g.onOrder === 3, 'a sent PO the database already counted (3) is not taken off a second time');

// C. keep-in-stock spreadsheet
const csv =
  'Series,Order through,Vol 1 keep,Other vols keep,Reorder when below,Why,Tier,Last reviewed\r\nMoon Garden,Faire (Hachette / S&S),3,1,keep number,"sold 5, asked twice",Core,2026-12-04\r\n"Lantern Tales, The",PRH direct,2,1,keep number,,Carry,2026-12-04\r\n';
const im = K.importKeep(csv);
ok(
  im.added === 2 &&
    state.keep.find(x => x.series === 'Lantern Tales, The') &&
    state.keep.find(x => x.series === 'Moon Garden').why === 'sold 5, asked twice',
  'spreadsheet loads, quoted commas kept (' + im.added + ' added)',
);
ok(K.importKeep(csv).updated === 2 && state.keep.length === 2, 'loading it again updates, never duplicates');
ok(
  K.targetFor('Moon Garden, Vol. 1').keep === 3 &&
    K.targetFor('Moon Garden, Vol. 7').keep === 1 &&
    !K.targetFor('Sun Garden, Vol. 1'),
  'vol 1 keeps 3, later volumes 1, other series no number',
);
g = K.guard({ code: '', title: 'Moon Garden, Vol. 2', want: 2, shelf: 1, po: 0 });
ok(
  g.keep === 1 && g.suggest === 0 && g.over === 3,
  'keep 1, shelf 1, 3 already on order: nothing to buy, and it says the shelf will be 3 over',
);
g = K.guard({ code: '', title: 'Moon Garden, Vol. 1', want: 4, shelf: 1, po: 0 });
ok(g.over === 2, 'ordering 4 of vol 1 with 1 on the shelf goes 2 past the keep number of 3');

// D (second half). one reader for bills too, and codes
const bill = fs.readFileSync(path.join(__dirname, 'fixtures', 'bills', 'faire-overdue.txt'), 'utf8');
const rb = M.readEmail(bill, { at: '2026-11-20' });
ok(rb.bills.length >= 1 && rb.notices.length === 0, 'a Faire overdue email goes to Bills, not to orders');
M.useEmail(rb, 'Zoho Mail');
ok(
  (state.cashflow.s1 || {}).accounts && state.cashflow.s1.accounts.some(a => a.preset === 'faire'),
  'Bills now has the Faire account from that email',
);
const code = M.readEmail(
  'From Gmail Team <forwarding-noreply@google.com>: Confirmation code: 381947620 to forward mail to the store address',
  { from: 'forwarding-noreply@google.com' },
);
ok(code.code === '381947620', 'a Gmail forwarding confirmation code is picked out');

// E. Faire orders with only some products named
let p = K.openLines().partial;
ok(
  p.length === 1 && p[0].order === 'ABCD123456' && p[0].size === 41 && p[0].known === 2,
  'open Faire order listed: 41 items, 2 named in the emails',
);
const list = K.readFaireList(
  'Moon Garden, Vol. 2: Trade Paperback $19.50 Qty: 3\nPaper Lantern Puzzle $22.00 Qty: 2\nMoon Garden, Vol. 4 $13.00 Qty: 1\nStar Atlas $9.00 Qty: 4',
);
ok(list.length === 4 && list[3].qty === 4, 'the full list pasted from Faire is read (4 titles)');
K.fillFaireOrder('ABCD123456', list);
p = K.openLines().partial;
ok(p.length === 0, 'after the full list is pasted, the order is no longer "check on Faire"');
g = K.guard({ code: '', title: 'Moon Garden, Vol. 4', want: 1, shelf: 0, po: 0 });
ok(g.already.length === 1 && g.suggest === 0, 'a title only in the pasted list is caught too');
ok(
  K.guard({ code: '', title: 'Moon Garden, Vol. 2', want: 3, shelf: 0, po: 0 }).already.reduce(
    (a, l) => a + l.qty,
    0,
  ) === 3,
  "pasting the full list doesn't double what the email already named",
);
const rows = K.logRows();
ok(rows.length >= 1 && rows[0].s === 'waiting', 'order log: the Faire order shows "not shipped yet"');

// F. Shopify gets only what was counted
const sh = {
  id: 'box1',
  kind: 'ship',
  ven: 'Penguin Random House',
  order: '7000001',
  po: 'P1',
  lines: [
    { code: '9780000000011', t: 'Book One', qty: 3 },
    { code: '9780000000028', t: 'Book Two', qty: 2 },
  ],
};
const x = {
  sh,
  g: { order: '7000001' },
  stock: sh.lines,
  recs: [
    {
      status: 'done',
      lines: [
        { code: '978-0000000011', got: 3, bad: 1 },
        { code: '9780000000028', got: 0, bad: 0 },
      ],
    },
  ],
};
const cl = X.countedLines(x);
ok(
  cl.length === 1 && cl[0].code === '9780000000011' && cl[0].qty === 2,
  'only counted copies go to Shopify: 3 got minus 1 damaged = 2; the title counted 0 is left out',
);

console.log(fails ? fails + ' failed' : 'All passed');
process.exit(fails ? 1 : 0);
