// Run: node tests/allin-test.js
// "Are my orders all in?" without a browser: the email readers on real (redacted) vendor emails, and the matching:
//   A. PRH ship notice, PRH credit-card cancellation, Amazon, eBay and AbeBooks emails are read into notices
//   B. Amazon shipped + delivered emails are one package (not counted twice); a cancelled line leaves nothing backordered
//   C. a delivered box shows "check it in" with a claim date; once checked in, a special order asks "tell the customer"
//      (matched by its order number) and the rest asks "add to Shopify counts"
//   D. claim windows: PRH 10 days, eBay 30, unknown vendor 5
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const ROOT = path.join(__dirname, '..'),
  FX = path.join(__dirname, 'fixtures', 'allin');
// The sample emails are from December 2 to 13, 2026, and a box stops being expected 21 days after it shipped, so this
// test runs on December 14, 2026 whatever the real date is.
const RealDate = Date,
  shift = Date.UTC(2026, 11, 14, 18) - Date.now();
globalThis.Date = class extends RealDate {
  constructor(...a) {
    super(...(a.length ? a : [RealDate.now() + shift]));
  }
  static now() {
    return RealDate.now() + shift;
  }
};
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const fx = n => fs.readFileSync(path.join(FX, n), 'utf8');

const state = { site: 's1', tier: 'owner', arrivals: [], receiving: [], people: { customers: { s1: [] } } };
const iso = d => d.toISOString().slice(0, 10);
const A = {
  state: () => state,
  isoDay: iso,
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
  h: (tag, attrs, ...kids) => ({ tag, attrs: attrs || {}, kids }),
  head: () => ({}),
  toast: () => {},
  fmtDate: d => d,
  register: () => {},
  homeHooks: [],
  ownerHooks: [],
  VIEWS: {},
  viewOn: () => true,
  addScreenTips: () => {},
  download: () => {},
  demo: true,
};
const ctx = {
  window: { SSApp: A },
  document: { addEventListener: () => {} },
  console,
  Date,
  Set,
  Object,
  Array,
  String,
  Math,
  JSON,
  RegExp,
  Promise,
  encodeURIComponent,
  decodeURIComponent,
};
ctx.window.window = ctx.window;
ctx.SSApp = A;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'allin.js'), 'utf8'), ctx);
const X = ctx.window.SSAllIn;
ok(!!X, 'allin.js loads and exposes SSAllIn');

// A
const asn = X.readNotices(fx('prh-asn-dolly.html'));
ok(
  asn.length === 1 &&
    asn[0].kind === 'ship' &&
    asn[0].po === '12220260001' &&
    asn[0].tracking === '1Z0000000000000002' &&
    asn[0].lines[0].code === '9780593853979' &&
    asn[0].lines[0].qty === 3 &&
    asn[0].lines[0].t === 'DOLLY ALL THE TIME',
  'PRH ship notice: PO, UPS tracking, ISBN, title and quantity',
);
const asn2 = X.readNotices(fs.readFileSync(path.join(__dirname, 'fixtures', 'prh-asn.html'), 'utf8'));
ok(
  asn2.length >= 1 &&
    asn2.every(
      n =>
        n.kind === 'ship' && n.lines.length && n.lines.every(l => /^97[89]\d{10}$/.test(l.code) && !/NAME:/.test(l.t)),
    ),
  "the damage thread's PRH ship notice reads too (" + asn2.map(n => n.lines.length).join('+') + ' lines)',
);
const can = X.readNotices(fx('prh-card-cancel.txt'));
ok(
  can.length === 1 &&
    can[0].kind === 'cancel' &&
    can[0].order === '8000001' &&
    can[0].lines.length === 7 &&
    /credit card/i.test(can[0].why),
  'PRH card cancellation: 7 lines on order 8000001',
);
const ao = X.readNotices(fx('amazon-ordered.txt'));
ok(
  ao.length === 1 &&
    ao[0].kind === 'order' &&
    ao[0].ven === 'Amazon' &&
    ao[0].order === '114-0000001-0000001' &&
    ao[0].lines.length === 3 &&
    ao[0].lines[0].qty === 2,
  'Amazon order: 3 titles with quantities',
);
const as = X.readNotices(fx('amazon-shipped.txt')),
  ad = X.readNotices(fx('amazon-delivered.txt')),
  ac = X.readNotices(fx('amazon-cancelled.txt'));
ok(as[0] && as[0].kind === 'ship' && !as[0].deliveredOn, 'Amazon shipped email is a package on the way');
ok(ad[0] && ad[0].kind === 'ship' && !!ad[0].deliveredOn, 'Amazon delivered email marks it delivered');
ok(ac[0] && ac[0].kind === 'cancel' && ac[0].lines.length === 1, 'Amazon cancelled email');
const eb = X.readNotices(fx('ebay-confirmed.txt')),
  eo = X.readNotices(fx('ebay-out-for-delivery.txt'));
ok(
  eb[0] && eb[0].kind === 'order' && eb[0].order === '10-00000-00001' && /Diana Dors/.test(eb[0].lines[0].t),
  'eBay order confirmed: order number and item',
);
ok(
  eo[0] && eo[0].kind === 'ship' && eo[0].lines[0].code === eb[0].lines[0].code,
  'eBay out for delivery: same item key as the order',
);
const ab = X.readNotices(fx('abebooks-tracking.txt'));
ok(
  ab[0] &&
    ab[0].kind === 'ship' &&
    ab[0].order === '700000001' &&
    ab[0].tracking === '9400000000000000000001' &&
    /Norsk Nightingale/.test(ab[0].lines[0].t),
  'AbeBooks tracking email: order, USPS tracking, title',
);

// B
X.addNotices([...ao, ...as], 'test');
X.addNotices(ad, 'test');
X.addNotices(ac, 'test');
ok(state.arrivals.filter(n => n.kind === 'ship').length === 1, 'shipped + delivered emails are one package');
let r = X.check();
ok(r.back.length === 0, 'nothing backordered: 2 titles shipped, 1 cancelled (got ' + r.back.length + ')');
ok(r.cancelled.length === 1, 'the cancellation is listed until cleared');
ok(
  r.tocheck.length === 1 && r.tocheck[0].left >= 29,
  'delivered box asks to be checked in, claim window about 30 days for Amazon',
);

// C
state.people.customers.s1.push({
  id: 'c1',
  n: 'Pat Reader',
  orders: [
    {
      id: 'o1',
      item: 'Berserk Deluxe Volume 2',
      ven: 'Amazon',
      status: 'Ordered',
      orderRef: '114-0000001-0000001',
      at: iso(new Date()),
    },
  ],
});
const sh = state.arrivals.find(n => n.kind === 'ship');
state.receiving.push({
  id: 'rc1',
  site: 's1',
  ven: 'Amazon',
  ref: sh.order,
  status: 'done',
  fromArrival: sh.id,
  lines: sh.lines.map(l => ({ id: A.uid(), code: l.code, t: l.t, qty: l.qty, got: l.qty, bad: 0 })),
});
r = X.check();
ok(r.tocheck.length === 0, 'checked in with everything there: nothing left to check');
ok(
  r.after.length === 1 && r.after[0].specials.length === 1 && r.after[0].specials[0].c.n === 'Pat Reader',
  'special order found by its Amazon order number: tell the customer',
);
ok(
  r.after[0].stock.length === 1 && /Perks/.test(r.after[0].stock[0].t),
  'the other title asks to be added to Shopify counts',
);
state.people.customers.s1[0].orders[0].status = 'Arrived';
sh.counted = { at: 'now' };
r = X.check();
ok(r.after.length === 0, 'customer told + Shopify counts added: the box is done');

// E. Faire: order followed as a whole; Faire's Shopify app adds the stock itself, so no "add to Shopify counts"
const fo = X.readNotices(fx('faire-will-ship.html'));
ok(
  fo.length === 1 &&
    fo[0].kind === 'order' &&
    fo[0].ven === 'Faire' &&
    fo[0].order === 'TESTORD456' &&
    fo[0].ref === 'HarperCollins' &&
    fo[0].lines.length === 3 &&
    !fo[0].lines.some(l => /Twix/.test(l.t)),
  'Faire order email: order number, brand, its 3 products (not the ads)',
);
state.arrivals = [];
state.receiving = [];
state.people.customers.s1 = [
  {
    id: 'c2',
    n: 'Sam Lee',
    orders: [
      {
        id: 'o2',
        item: 'The Screwtape Letters Deluxe Edition',
        ven: 'Faire',
        status: 'Ordered',
        orderRef: 'TESTORD456',
        at: iso(new Date()),
      },
    ],
  },
];
X.addNotices(fo, 'test');
r = X.check();
ok(r.back.length === 3, 'Faire order not shipped yet: shows as waiting');
X.addNotices(
  [
    {
      kind: 'ship',
      ven: 'Faire',
      order: 'TESTORD456',
      ref: 'HarperCollins',
      whole: true,
      autoCounted: true,
      lines: [],
      deliveredOn: iso(new Date()),
      merge: true,
    },
  ],
  'test',
);
r = X.check();
ok(r.back.length === 0 && r.tocheck.length === 0, 'Faire delivered (no product list): whole order counts as in');
ok(
  r.after.length === 1 &&
    r.after[0].specials.length === 1 &&
    r.after[0].specials[0].c.n === 'Sam Lee' &&
    r.after[0].stock.length === 0,
  'Faire delivered: tell the special-order customer, no Shopify-count prompt',
);

// F. The list fills itself: Check in a delivery shows every box an email says is coming, with what should be inside.
//    A Faire order page pasted from faire.com gives the whole list, and replaces the email's first-5 list.
const fp = X.readNotices(fx('faire-order-page.txt'));
ok(
  fp.length === 1 &&
    fp[0].full &&
    fp[0].order === 'TESTORD123' &&
    fp[0].ref === 'Sample Book Clearance' &&
    fp[0].lines.length === 3 &&
    fp[0].lines.map(l => l.qty).join() === '3,2,4' &&
    fp[0].lines[0].code === '9781800694651' &&
    fp[0].lines[0].t === 'Book of Bears: Small and Mighty' &&
    !fp[0].lines.some(l => /Kitten/.test(l.t)),
  'Faire order page: every product with ISBN/UPC and quantity, removed (0) ones left out',
);
state.arrivals = [];
state.receiving = [];
X.addNotices(
  [
    {
      kind: 'order',
      ven: 'Faire',
      order: 'TESTORD123',
      ref: 'Sample Book Clearance',
      whole: true,
      autoCounted: true,
      size: 9,
      lines: [{ code: 't:book of bears', t: 'Book of Bears', qty: 3 }],
      date: iso(new Date()),
    },
  ],
  'test',
);
X.addNotices(
  [
    {
      kind: 'ship',
      ven: 'Faire',
      order: 'TESTORD123',
      ref: 'Sample Book Clearance',
      whole: true,
      autoCounted: true,
      lines: [],
      tracking: '1Z0000000000000003',
      merge: true,
      date: iso(new Date()),
    },
  ],
  'test',
);
let ex = X.expected();
ok(
  ex.length === 1 &&
    ex[0].partial &&
    ex[0].lines.length === 1 &&
    ex[0].size === 9 &&
    ex[0].tracking === '1Z0000000000000003',
  'Faire shipped email alone: the box is expected, marked as a partial list (' +
    (ex[0] && ex[0].units) +
    ' of 9 items)',
);
X.addNotices(fp, 'test');
ex = X.expected();
ok(
  ex.length === 1 &&
    !ex[0].partial &&
    ex[0].units === 9 &&
    ex[0].lines.length === 3 &&
    !ex[0].lines.some(l => /^t:/.test(l.code)),
  'Faire order page pasted: the expected box now lists all 9 items, and the email items are not counted twice',
);
ok(X.check().back.length === 0, 'Faire shipped whole: nothing shows as backordered');
// The fixture's notice is dated Dec 3 2026, and the expected list drops boxes older than 21 days, so the test dates it
// today: this check is about the ISBN and quantity, not the age.
X.addNotices(
  X.readNotices(fx('prh-asn-dolly.html')).map(n => Object.assign(n, { date: new Date().toISOString().slice(0, 10) })),
  'test',
);
ex = X.expected();
const prhBox = ex.find(e => /penguin|prh/i.test(e.ven));
ok(
  !!prhBox && prhBox.lines[0].code === '9780593853979' && prhBox.lines[0].qty === 3 && prhBox.ref === '12220260001',
  'PRH ship notice: the box is expected with its ISBN and quantity',
);
const rid = X.startCheckIn(prhBox.sh, prhBox.lines, true);
ok(
  state.receiving.some(x => x.id === rid && x.fromArrival === prhBox.sh.id && x.lines[0].qty === 3) &&
    !X.expected().some(e => e.sh === prhBox.sh),
  'Opening it starts the check-in with that list, and it leaves the expected list (no double entry)',
);
ok(
  X.linesFor(ex.find(e => e.ven === 'Faire').sh.id).length === 3,
  'a check-in started from the partial email can pick up the full list later',
);

// Dec 31 2026 counter lesson: "call only" customers get a Call button, never a text
{
  const mk = reach => ({
    c: { n: 'Pat Sample', phone: '715-555-0100', reach },
    o: { price: 20, paid: 20 },
    line: { t: 'A Book' },
  });
  const call = X.tellSpecial(mk('call')),
    text = X.tellSpecial(mk(undefined));
  ok(
    /^tel:/.test(call.kids[0].attrs.href) && /^sms:/.test(text.kids[0].attrs.href),
    'came in: a call-only customer gets Call (tel:), everyone else gets Text (sms:)',
  );
}

// D
ok(X.claimDays('Penguin Random House').days === 10, 'PRH reminds at 10 days');
ok(X.claimDays('eBay').days === 30, 'eBay 30 days');
ok(X.claimDays('Some Small Press').days === 5, 'unknown vendor: 5 days');

// E (Dec 18 counter lesson: a paid order rung as a short custom sale was never placed, and its vendor order was cancelled)
{
  const t0 = iso(new Date()),
    old = A.addDays(t0, -4),
    arr = state.arrivals.slice();
  state.people.customers.s1 = [
    {
      n: 'Paid Pat',
      orders: [{ id: 'p1', at: t0, item: "Kiki's Delivery Service (9781984896698)", paid: 9.99, status: 'To order' }],
    },
    { n: 'Unpaid Una', orders: [{ id: 'u1', at: old, item: 'Some Book', paid: 0, status: 'To order' }] },
    { n: 'Fresh Fay', orders: [{ id: 'f1', at: t0, item: 'Other Book', paid: 0, status: 'To order' }] },
    {
      n: 'Cancel Cal',
      orders: [
        { id: 'c1', at: old, item: 'The First Wall', status: 'Ordered', orderRef: '8724134', when: { Ordered: old } },
      ],
    },
    {
      n: 'Title Tia',
      orders: [
        {
          id: 't1',
          at: old,
          item: 'Saturnine (9781800261136)',
          status: 'Ordered',
          orderRef: '',
          when: { Ordered: old },
        },
      ],
    },
  ];
  state.arrivals.push(
    {
      id: 'n1',
      site: 's1',
      kind: 'cancel',
      ven: 'Penguin Random House',
      order: '8724134',
      date: t0,
      lines: [{ code: '9999', t: 'X', qty: 1 }],
    },
    {
      id: 'n2',
      site: 's1',
      kind: 'cancel',
      ven: 'Faire',
      order: 'R1',
      date: t0,
      lines: [{ code: '9781800261136', t: 'Saturnine', qty: 1 }],
    },
  );
  state.wants = {
    list: [
      {
        id: 'w1',
        site: 's1',
        status: 'request',
        name: 'Wanda',
        title: 'Echoes of Eternity',
        paid: 10,
        at: new Date().toISOString(),
      },
    ],
  };
  state.listorders = {
    s1: {
      lists: [
        {
          id: 'l1',
          cust: 'Lena',
          paid: 20,
          at: t0,
          lines: [
            { do: 'order', title: 'A', placed: false },
            { do: 'order', title: 'B', placed: true },
          ],
        },
      ],
    },
  };
  const k = X.orderRisks();
  ok(
    k.paid.some(x => x.c.n === 'Paid Pat') &&
      k.paid.some(x => x.c.n === 'Wanda') &&
      k.paid.some(x => x.c.n === 'Lena' && x.o.item === 'A'),
    'paid but never ordered: a special order, an Order-a-book request and an unplaced customer-list line all flag',
  );
  ok(
    k.late.some(x => x.c.n === 'Unpaid Una') &&
      !k.late.some(x => x.c.n === 'Fresh Fay') &&
      !k.paid.some(x => /Una|Fay/.test(x.c.n)),
    'unpaid and not ordered: only after 3 days, and never as "paid"',
  );
  ok(
    k.cancelled.some(x => x.c.n === 'Cancel Cal') && k.cancelled.some(x => x.c.n === 'Title Tia'),
    'a vendor cancellation finds the customer order by order number, or by title when it has no number',
  );
  ok(k.count === k.paid.length + k.cancelled.length && k.count === 5, 'count = promises at risk (5)');
  state.arrivals.length = 0;
  arr.forEach(x => state.arrivals.push(x));
  state.people.customers.s1 = [];
  delete state.wants;
  delete state.listorders;
  ok(X.orderRisks().count === 0, 'nothing open: no alarm');
}

console.log(fails ? fails + ' failed' : 'All passed');
process.exit(fails ? 1 : 0);
