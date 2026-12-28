// Run: node tests/trace-test.js [screenshot folder]
// Where is it? (#/trace). Every name and order number here is made up.
//   A. without a browser: orders, wants, vendor emails and check-ins joined into one answer; misspelled and
//      half-remembered titles; a stopped vendor order is never reported as coming; whose is it
//   B. in the demo app: a vendor's real-format emails are pasted in and the front desk searches; no page errors
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const ctx = { window: {}, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'trace.js'), 'utf8'), ctx);
const T = ctx.window.SSTrace;

const KIKI = '9780000000011',
  FERN = '9780000000028';
const group = x =>
  Object.assign({ ven: 'Big Publisher', po: '', order: '', date: '', orders: [], ships: [], cancels: [], pays: [] }, x);
const line = (code, t, qty) => ({ code, t, qty });
const DVD = 't:the-hollybrook-collection-dvd';
const groups = [
  group({
    order: '7000111',
    date: '2026-12-01',
    orders: [
      {
        date: '2026-12-01',
        lines: [line(KIKI, "Kiki's Delivery Service", 3), line(FERN, 'Fern Hollow Mysteries, Vol. 2', 1)],
      },
    ],
    pays: [{ order: '7000111', cancelOn: '2026-12-14', lines: [line(KIKI, "Kiki's Delivery Service", 3)] }],
  }),
  group({
    ven: 'Amazon',
    order: '113-0000001-0000001',
    date: '2026-12-15',
    orders: [{ date: '2026-12-15', lines: [line(DVD, 'The Hollybrook Collection (DVD)', 1)] }],
    ships: [
      {
        id: 's1',
        date: '2026-12-18',
        eta: '2026-12-29',
        tracking: '1Z999',
        carrier: 'UPS',
        lines: [line(DVD, 'The Hollybrook Collection (DVD)', 1)],
      },
    ],
  }),
  group({
    ven: 'Amazon',
    order: '113-0000002-0000002',
    date: '2026-12-16',
    ships: [
      { id: 's2', date: '2026-12-19', deliveredOn: '2026-12-21', lines: [line('t:quiet-harbor', 'Quiet Harbor', 3)] },
    ],
  }),
];
const base = {
  today: '2026-12-22',
  groups,
  receiving: [],
  customers: [
    {
      id: 'c1',
      n: 'Pat Sample',
      phone: '555-010-1234',
      orders: [
        {
          id: 'o1',
          at: '2026-12-01',
          item: "Kiki's Delivery Service (novel)",
          ven: 'Big Publisher',
          paid: 9.99,
          price: 9.99,
          status: 'Ordered',
          orderRef: '7000111',
          when: { Ordered: '2026-12-01' },
        },
        {
          id: 'o2',
          at: '2026-11-02',
          item: 'Old Barns of the North',
          ven: 'Amazon',
          paid: 20,
          status: 'Picked up',
          when: { 'Picked up': '2026-11-20' },
        },
      ],
    },
    {
      id: 'c2',
      n: 'Robin Example',
      phone: '555-010-9876',
      orders: [
        {
          id: 'o3',
          at: '2026-12-15',
          item: 'Hollybrook Collection DVD',
          ven: 'Amazon',
          paid: 30,
          status: 'Ordered',
          orderRef: '113-0000001-0000001',
        },
      ],
    },
  ],
  wants: [
    {
      id: 'w1',
      title: 'Clockwork Orchard',
      name: 'Lee Demo',
      contact: '555-010-5555',
      status: 'buying',
      paid: 18,
      at: '2026-12-17T15:00:00Z',
    },
    {
      id: 'w2',
      title: 'Hollybrook Collection DVD',
      name: 'Robin Example',
      status: 'special',
      at: '2026-12-15T15:00:00Z',
    },
    {
      id: 'w3',
      text: 'Hold: Little Tin Boat',
      name: 'Kim Test',
      status: 'new',
      hold: true,
      at: '2026-12-20T15:00:00Z',
    },
    { id: 'w4', text: 'more cookbooks please', status: 'new', at: '2026-12-20T15:00:00Z' },
  ],
};
const run = x => T.gather(Object.assign({}, JSON.parse(JSON.stringify(base)), x));
let d = run({});
const find = (q, data) => T.search(q, data || d);
const first = q => find(q).items[0];

// the order the vendor stopped
let it = first("where is Kiki's delivery service");
ok(it && it.who === 'Pat Sample' && it.verdict.level === 'red', 'a stopped order comes up in red, with who it is for');
ok(
  /would cancel on Dec 14 unless it was paid/.test(it.verdict.now) &&
    /Nothing here shows it was paid or shipped/.test(it.verdict.now),
  'past the cancel date it says what is known and what is not: ' + it.verdict.now,
);
ok(
  !/coming|on its way|is ordered/i.test(it.verdict.say) && /call you back today/.test(it.verdict.say),
  'the words for the customer never promise a stopped order',
);
// misspelled, spoken, part of a name, numbers
ok(
  first('the huglets, I mean Holybrok collection') === undefined && first('Holybrook DVD').who === 'Robin Example',
  'a letter off still finds the DVD',
);
ok(first('did Hollybrok come in for Robin').id === 'o3', 'a spoken question works, misspelled title plus first name');
ok(
  first('0109876').id === 'o3' && first('(555) 010-9876').id === 'o3' && first('order 7000111').id === 'o1',
  'a phone number, part of one, or an order number works',
);
let r = find('Kirby');
ok(
  !r.items.length && r.maybe[0].startsWith("Kiki's"),
  'the wrong name (Kirby) offers the title that starts the same way: ' + r.maybe[0],
);
ok(!find('zzzz').maybe.length, 'nothing alike: no made-up suggestion');
ok(!find('fern hollow 3').rows.length && find('fern hollow 2').rows.length === 1, 'volume 3 is not volume 2');
// on the way
it = first('hollybrook');
ok(
  it.verdict.level === 'good' &&
    /On the way from Amazon order 113-0000001-0000001, shipped Dec 18\. Due Dec 29\./.test(it.verdict.now) &&
    /due Dec 29/.test(it.verdict.say),
  'on the way, with the date: ' + it.verdict.now,
);
ok(find('hollybrook').items.length === 1, 'a want that became a special order shows once');
ok(
  T.steps(it)
    .filter(s => s[1])
    .map(s => s[0])
    .join() === 'Asked,Paid,Ordered,Shipped',
  'the steps stop where the order is',
);
ok(
  first('hollybrook') && run({ today: '2027-01-05' }).items.find(x => x.id === 'o3').verdict.level === 'amber',
  'past its due date it turns to "do this next"',
);
// paid, never ordered
it = first('clockwork');
ok(
  it.verdict.level === 'red' && /They paid, 5 days ago, and nothing shows it was ordered/.test(it.verdict.now),
  'paid and never ordered is red: ' + it.verdict.now,
);
// arrived with nobody's name on it
r = find('quiet harbor');
ok(
  !r.items.length &&
    r.rows.length === 1 &&
    /3 copies came from Amazon .* on Dec 21\. No customer's name is on it\./.test(T.boxSays(r.rows[0])),
  'a delivered book with no name says so: ' + T.boxSays(r.rows[0]),
);
const sales = [
  { at: '2026-12-04T18:13:00Z', net: 9.99, name: '#1' },
  { at: '2026-12-05T18:13:00Z', net: 24, name: '#2' },
  { at: '2026-12-22T18:13:00Z', net: 9.99, name: '#3' },
];
ok(
  T.whose(r.rows[0], 9.99, sales)
    .map(s => s.name)
    .join() === '#1',
  'whose is it: only a hand-typed sale near the price, before it came',
);
// arrived, matched by title only, and more people than copies
const ask = (id, n) => ({ id, title: 'Quiet Harbor', name: n, status: 'buying', at: '2026-12-10T10:00:00Z' });
d = run({ wants: [ask('a', 'Ann Sample'), ask('b', 'Bo Sample'), ask('c', 'Cy Sample'), ask('e', 'Di Sample')] });
it = first('quiet harbor');
ok(
  find('quiet harbor').items.length === 4 &&
    /matches by title only/.test(it.verdict.now) &&
    /4 people are waiting for 3/.test(it.verdict.now),
  'a title-only match says to check, and that 4 people want 3 copies',
);
d = run({ wants: [Object.assign(ask('a', 'Ann Sample'), { at: '2026-12-22T10:00:00Z' })] });
ok(!first('quiet harbor').row, 'a copy that came before they asked is not called theirs');
d = run({
  customers: [
    {
      id: 'c',
      n: 'Pat Sample',
      orders: [{ id: 'z', at: '2026-12-10', item: 'Quiet Harbor', status: 'Ordered', orderRef: '999' }],
    },
  ],
});
ok(!first('quiet harbor').row, 'a different order number is a different copy');
// paid in time, then it shipped
const g2 = JSON.parse(JSON.stringify(groups));
g2[0].ships.push({ id: 's9', date: '2026-12-16', lines: [line(KIKI, "Kiki's Delivery Service", 3)] });
ok(
  run({ groups: g2 }).items.find(x => x.id === 'o1').verdict.level === 'good',
  'once it ships, the old payment warning no longer counts',
);
// the list with nothing typed
d = run({});
const w = T.waiting(d);
ok(
  w.map(x => x.id).join() === 'o1,w1,w3,o3',
  'nothing typed: everyone waiting, trouble first (' + w.map(x => x.id).join() + ')',
);
ok(/on hold for them/.test(w[2].verdict.now) && !/told them yet/.test(w[2].verdict.now), 'a hold is here, not late');
ok(find('barns').items[0].verdict.now === 'Picked up on Nov 20.', 'a finished order still answers "did they get it?"');
ok(
  T.search('', d).items.length === 0 && T.gather({}).items.length === 0,
  'an empty search and an empty store are fine',
);
const big = Array.from({ length: 3000 }, (_, i) => ({
  id: 'x' + i,
  n: 'Person ' + i,
  orders: [{ id: 'y' + i, at: '2026-12-01', item: 'Book number ' + i + ' of the long shelf', status: 'Ordered' }],
}));
const t0 = Date.now();
T.search('long shelf person', T.gather(Object.assign({}, base, { customers: big })));
ok(Date.now() - t0 < 1500, '3,000 orders answer in ' + (Date.now() - t0) + ' ms');

// ---------- B: in the demo app ----------
(async () => {
  const { chromium } = require('playwright');
  const types = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.webmanifest': 'application/json',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
  };
  const b = await chromium.launch();
  const c = await b.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: OUT ? 2 : 1,
    serviceWorkers: 'block',
  });
  await c.route('https://shop.test/**', rt => {
    let q = decodeURIComponent(new URL(rt.request().url()).pathname.replace(/^\/shop-steady/, ''));
    if (q.endsWith('/')) q += 'index.html';
    const f = path.join(ROOT, q);
    if (!fs.existsSync(f)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({
      status: 200,
      body: fs.readFileSync(f),
      contentType: types[path.extname(f)] || 'application/octet-stream',
    });
  });
  const page = await c.newPage(),
    errs = [];
  page.on('pageerror', x => errs.push(x.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSTrace && window.SSAllIn && window.SSWantBook && document.querySelector('main .view'),
    null,
    { timeout: 15000 },
  );
  await page.evaluate(() => {
    const A = SSApp,
      S = A.state(),
      ago = n => A.addDays(A.isoDay(new Date()), -n),
      us = iso => iso.slice(5, 7) + '/' + iso.slice(8) + '/' + iso.slice(0, 4);
    S.tier = 'staff';
    // the vendor's own email wording, read by the same reader the store uses
    SSAllIn.addNotices(
      SSAllIn.readNotices(
        'Your order requires prepayment. Order #: 7000111 PO #: 555 If payment is not received the order will cancel on ' +
          us(ago(8)) +
          " Please call customer service at 800-555-0100 | Qty: 3 | ISBN: 9780000000011 | Title: KIKI'S DELIVERY SERVICE | ",
      ),
      'paste',
    );
    A.peopleData().customers[S.site] = [
      {
        id: 'c1',
        n: 'Pat Sample',
        phone: '555-010-1234',
        orders: [
          {
            id: 'o1',
            at: ago(20),
            item: "Kiki's Delivery Service",
            ven: 'Penguin Random House',
            paid: 9.99,
            price: 9.99,
            status: 'Ordered',
            orderRef: '7000111',
          },
        ],
      },
      {
        id: 'c2',
        n: 'Robin Example',
        orders: [
          {
            id: 'o2',
            at: ago(3),
            item: 'The Hollybrook Collection',
            ven: 'Amazon',
            paid: 30,
            status: 'Ordered',
            when: { Ordered: ago(3) },
          },
        ],
      },
    ];
    A.save(true);
    location.hash = '#/trace';
  });
  await page.waitForSelector('text=Needs help now');
  const txt = () => page.innerText('main');
  let t = await txt();
  ok(
    /Pat Sample/.test(t) && /Nothing here shows it was paid or shipped/.test(t),
    "before anything is typed, the front desk sees the stuck order, read from the vendor's email",
  );
  ok(!/cost|margin/i.test(t), 'no costs or margins on the screen');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'trace-1-open.png'), fullPage: true });
  await page.fill('input[type=search]', 'Hollybrok');
  await page.waitForSelector('text=One order fits');
  t = await txt();
  ok(/Robin Example/.test(t) && !/Pat Sample/.test(t), 'a misspelled search shows only the order that fits');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'trace-2-found.png'), fullPage: true });
  await page.fill('input[type=search]', 'Kirby');
  await page.waitForSelector('text=Did they mean');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'trace-3-maybe.png'), fullPage: true });
  await page.click('main button:has-text("Kiki")');
  t = await txt();
  ok(/One order fits/.test(t) && /Pat Sample/.test(t), 'tapping the suggestion opens the right order');
  ok(
    (await page.locator('main button:has-text("Can’t get it")').count()) === 1,
    'the next step is a button on the order itself',
  );
  await page.evaluate(() => (location.hash = '#/pickup'));
  await page.waitForFunction(
    () => location.hash === '#/pickup' && /Pat Sample/.test(document.querySelector('main').innerText),
  );
  await page.goBack();
  await page.waitForFunction(() => location.hash === '#/trace' && document.querySelector('main input[type=search]'));
  ok(/Kiki/.test(await page.inputValue('main input[type=search]')), 'going back keeps the search');
  await page.fill('input[type=search]', 'spy family');
  await page.waitForSelector('text=On our shelf');
  ok(true, 'what is on the shelf shows under the answer');
  await page.evaluate(() => {
    SSApp.state().tier = 'owner';
    SSApp.save(true);
  });
  const need = await page.evaluate(() => SSAreas.needs.flatMap(f => f()).find(x => x.href === '#/trace'));
  // Pat's vendor stopped the order; Robin's paid order was marked ordered with no order number
  ok(need && /2 customer orders in trouble/.test(need.t), 'the owner is told on Today without searching');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(wide <= 0, 'nothing runs off a phone screen');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
})()
  .catch(e => {
    console.error(e);
    fails++;
  })
  .finally(() => {
    console.log(fails ? fails + ' FAILED' : 'ALL PASS');
    process.exit(fails ? 1 : 0);
  });
