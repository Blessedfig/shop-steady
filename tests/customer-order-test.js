// Run: node tests/customer-order-test.js [screenshot folder]
// A customer's order can't stall in silence (customer-order.js on top of trace.js). Made-up names throughout.
//   A. without a browser: the tax-twice check, deposits, and every way a promise can break turning red
//   B. the morning alert's copy of the rules (supabase/functions/_shared/orderwatch.js) counts the same orders
//   C. in the demo app: take an order for four used books, find the double tax, order two, one late, one sold out,
//      two arrive, tell, pick up, refund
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
['customer-order.js', 'trace.js'].forEach(f =>
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', f), 'utf8'), ctx),
);
const O = ctx.window.SSCustomerOrder,
  T = ctx.window.SSTrace;

// ---------- A: money ----------
const four = [15.99, 9.99, 9.99, 7.99];
let m = O.checkCharge(four, 5.5, 48.93);
ok(m.due === 46.38 && m.owed === 2.55 && /tax was added twice/.test(m.why), 'tax added twice is caught: $2.55 owed');
ok(!O.checkCharge(four, 5.5, 46.38).owed && !O.checkCharge(four, 5.5, 46.38).short, 'the right total passes');
m = O.checkCharge(four, 5.5, 27.41);
ok(m.short === 18.97 && !m.owed, 'a sale that covers fewer books than the order says so');
ok(/charged too much/.test(O.checkCharge([10], 5.5, 20).why), 'another wrong total is not blamed on tax');
const parts = O.spread([10, 10, 10], 10);
ok(parts.join() === '3.33,3.33,3.34', 'a deposit is spread to the cent: ' + parts.join());
ok(O.spread([5, 5], 50).join() === '5,5', 'a deposit never puts more on a book than its price');

// ---------- A: promises ----------
const TODAY = '2026-12-24';
const order = x =>
  Object.assign({ id: 'o', at: '2026-12-17', item: 'Quiet Harbor', price: 10, paid: 10, status: 'To order' }, x);
const see = (o, data) => {
  const all = T.gather(
    Object.assign(
      {
        today: TODAY,
        groups: [],
        customers: [{ id: 'c', n: 'Pat Sample', phone: '555-010-1234', orders: [order(o)] }],
      },
      data,
    ),
  );
  return Object.assign({ open: T.waiting(all).length }, all.items[0].verdict);
};
const is = (v, level, code, m2) => ok(v.level === level && v.code === code, m2 + ': ' + v.now);
const placed = { status: 'Ordered', when: { Ordered: '2026-12-18' }, orderRef: '555', expected: '2026-12-23' };
is(see({}), 'red', 'paid', 'paid and not ordered');
is(
  see(Object.assign({}, placed, { orderRef: '' })),
  'red',
  'noref',
  'paid and "ordered" with no order number is a basket',
);
ok(
  see(Object.assign({}, placed, { orderRef: '', phoned: 'Sue', expected: '2026-12-30' })).level === 'good',
  'a phone order with a name on it is fine',
);
is(
  see(Object.assign({}, placed, { needBy: '2026-12-24', expected: '2026-12-28' })),
  'red',
  'late',
  'due after the day they need it, known before that day',
);
ok(
  see(Object.assign({}, placed, { needBy: '2026-12-31', expected: '2026-12-28' })).level === 'good',
  'due in time stays quiet',
);
const told = Object.assign({}, placed, {
  needBy: '2026-12-24',
  expected: '2026-12-28',
  lateTold: { eta: '2026-12-28' },
});
ok(see(told).level === 'good', 'once they are told the new day, it calms down');
is(see(told, { today: '2026-12-29' }), 'red', 'late', 'and comes back if the new day slips too');
is(see({ paid: 0, needBy: '2026-12-27' }), 'red', 'soon', 'needed in days and not ordered');
ok(see({ paid: 0, needBy: '2027-02-27' }).level === 'amber', 'needed in months is not an alarm');
is(
  see({ status: 'Arrived', when: { Arrived: '2026-12-23' } }),
  'red',
  'untold',
  'here since yesterday, nobody told them',
);
ok(see({ status: 'Arrived', when: { Arrived: TODAY } }).level === 'amber', 'here today: tell them, no alarm yet');
is(see({ status: 'Customer told', when: { 'Customer told': '2026-12-14' } }), 'amber', 'remind', 'told and never came');
const owe = { amt: 2.55, why: 'the tax was added twice' };
let v = see({ status: 'Picked up', owe });
ok(v.code === 'owed' && v.open === 1, 'money we owe stays on the list even after pickup');
v = see({ status: 'Picked up', owe: Object.assign({ doneAt: TODAY }, owe) });
ok(v.level === 'grey' && v.open === 0, 'and leaves once it is given back');
const box = {
  ven: 'Used Seller',
  order: '555',
  orders: [],
  cancels: [],
  pays: [],
  ships: [
    { id: 's', date: '2026-12-19', deliveredOn: '2026-12-23', lines: [{ code: 't:q', t: 'Quiet Harbor', qty: 1 }] },
  ],
};
is(
  see(placed, { groups: [box] }),
  'red',
  'unfound',
  'the mail says it was delivered yesterday and the order is still open',
);
is(
  T.gather({ today: TODAY, customers: [{ n: 'Walk-in (no name)', orders: [order({})] }] }).items[0].verdict,
  'red',
  'noname',
  'a paid order with no name',
);
// an approved counter request waits on the order list: it is not ordered yet, and shows once
const want = { id: 'w', name: 'Lee Demo', title: 'Tin Boat', status: 'special', at: '2026-12-20T10:00:00Z', paid: 12 };
const listed = {
  id: 'l',
  cust: 'Lee Demo',
  at: '2026-12-20',
  paid: 12,
  fromWant: 'w',
  lines: [{ id: '1', do: 'order', title: 'Tin Boat', price: 12 }],
};
let all = T.gather({ today: TODAY, wants: [want], lists: [listed] });
ok(
  all.items.length === 1 && all.items[0].verdict.code === 'paid',
  'approved but not placed is not "ordered": ' + all.items[0].verdict.now,
);
const text = O.receiptText(
  'Test Books',
  { n: 'Pat Sample' },
  four.map((p, i) => ({ item: 'Book ' + (i + 1), price: p, paid: p, needBy: TODAY })),
  5.5,
);
ok(
  /Book 1 \$15\.99; Book 2/.test(text) && /Paid in full, \$46\.38 with tax/.test(text) && /by Dec 24/.test(text),
  'the order text lists every book: ' + text,
);

// ---------- B: the morning alert ----------
async function morning() {
  const src = fs.readFileSync(path.join(ROOT, 'supabase/functions/_shared/orderwatch.js'), 'utf8');
  const W = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  const docs = {
    people: {
      customers: { s1: [{ id: 'c', n: 'Pat Sample', orders: [order({}), order({ id: 'o2', status: 'Picked up' })] }] },
    },
    wants: { list: [Object.assign({ site: 's2' }, want)] },
    listorders: { s2: { lists: [listed] } },
  };
  ok(W.ordersInTrouble(docs, TODAY) === 2, 'the morning alert counts the stuck orders in every location');
  ok(W.ordersInTrouble({}, TODAY) === 0, 'a new store has nothing to alert about');
}

// ---------- C: the whole order in the app ----------
(async () => {
  await morning();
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
  page.setDefaultTimeout(10000);
  page.on('pageerror', x => errs.push(x.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () =>
      window.SSTrace &&
      window.SSAllIn &&
      window.SSCustomerOrder &&
      window.SSCustomerOrder.form &&
      document.querySelector('main .view'),
  );
  const day = n => page.evaluate(k => SSApp.addDays(SSApp.isoDay(new Date()), k), n);
  await page.evaluate(() => {
    SSApp.state().tier = 'staff';
    SSApp.save(true);
    location.hash = '#/neworder';
  });
  await page.waitForSelector('input[name=n]');
  const shot = async n =>
    OUT && (await page.screenshot({ path: path.join(OUT, 'order-' + n + '.png'), fullPage: true }));
  const txt = () => page.innerText('main');
  const orders = () =>
    page.evaluate(
      () => SSApp.peopleData().customers[SSApp.state().site].find(x => x.n === 'Robin Example')?.orders || [],
    );
  const save = () => page.click('main button:has-text("Save the order")');
  // the front desk types it in; each missing piece is asked for
  await page.fill('input[name=n]', 'Robin Example');
  for (let i = 0; i < 4; i++) {
    if (i) await page.click('button:has-text("+ Another")');
    await page
      .locator('input[name=item]')
      .nth(i)
      .fill('Lantern Saga ' + (i + 1));
    await page.locator('input[name=price]').nth(i).fill(String(four[i]));
  }
  await save();
  ok(!(await orders()).length, 'no phone, no order');
  await page.fill('input[name=contact]', '555-010-9876');
  await save();
  ok(!(await orders()).length, 'no needed-by answer, no order');
  await page.fill('input[name=need]', await day(1));
  await page.fill('input[name=staffnote]', 'her bike is on hook 3');
  await page.selectOption('select[name=pay]', 'full');
  ok(
    /Ring up \$43\.96 before tax/.test(await txt()) && /should be \$46\.38/.test(await txt()),
    'it says what to ring up, tax once',
  );
  await page.fill('input[name=charged]', '48.93');
  ok(
    /\$2\.55 too much: the tax was added twice/.test(await txt()),
    'the double tax shows while they are still at the counter',
  );
  await shot('1-form');
  await save();
  await page.waitForSelector('text=Saved for Robin Example');
  ok(/Lantern Saga 4 \$7\.99/.test(await txt()), 'the order text is ready to send');
  ok(!/hook 3/.test(await page.content()), 'the staff note is not in anything written for the customer');
  await shot('2-saved');
  let os = await orders();
  ok(
    os.length === 4 && os.every(o => o.status === 'To order' && o.paid === o.price),
    'four books, four lines, each paid',
  );

  await page.evaluate(() => (location.hash = '#/trace'));
  await page.waitForSelector('text=Needs help now');
  const card = n => page.locator('main .item.trace', { hasText: 'Lantern Saga ' + n });
  ok(/Staff note: her bike is on hook 3/.test(await card(1).innerText()), 'staff see the note on the order');
  ok(
    /We owe them \$2\.55/.test(await card(1).innerText()) &&
      /nothing shows it was ordered/.test(await card(2).innerText()),
    'all four are red until dealt with',
  );
  await shot('3-red');
  await card(1).getByRole('button', { name: 'Refund given' }).click();
  // two on one seller order, due after the day they need it
  await card(1).getByRole('button', { name: 'I ordered it' }).click();
  await card(1).locator('input[name=ven]').fill('Used Seller');
  await card(1)
    .locator('input[name=due]')
    .fill(await day(4));
  await card(1).locator('label:has-text("Lantern Saga 2") input').check();
  await card(1).locator('button[type=submit]').click();
  ok((await orders())[0].status === 'To order', 'a basket is not an order: no number, not saved');
  await card(1).locator('input[name=ref]').fill('900100');
  await shot('4-ordered');
  await card(1).locator('button[type=submit]').click();
  os = await orders();
  ok(
    os[0].status === 'Ordered' && os[1].orderRef === '900100' && os[2].status === 'To order',
    'one order number covers both books, not the others',
  );
  ok(/It won’t make it/.test(await card(1).innerText()), 'late is known the minute it is ordered');
  await card(1).getByRole('button', { name: 'Tell them it’s late' }).click();
  ok(
    /running late/.test(await card(1).innerText()) &&
      /^sms:/.test(await card(1).locator('a:has-text("Text it")').getAttribute('href')),
    'the text to send is written',
  );
  await shot('5-late');
  await card(1).getByRole('button', { name: 'I told them' }).click();
  ok((await orders())[0].lateTold.eta === (await day(4)), 'the new promise is kept');
  ok(
    (await orders())[1].lateTold && !(await orders())[3].lateTold,
    'one text covers both books on that seller order, and only those',
  );
  // one sold out: money back, and it stays until given
  await card(3).getByRole('button', { name: 'Can’t get it' }).click();
  await card(3).getByRole('button', { name: 'Give back $10.54' }).click();
  ok(/We owe them \$10\.54/.test(await card(3).innerText()), 'a book we can’t get turns into money owed, with its tax');
  await shot('6-owed');
  await card(3).getByRole('button', { name: 'Refund given' }).click();
  ok((await card(3).count()) === 0, 'refund given: off the list');
  // it arrives: tell, pick up
  await page.evaluate(() => {
    const o = SSApp.peopleData().customers[SSApp.state().site].find(x => x.n === 'Robin Example').orders[0];
    o.status = 'Arrived';
    o.when.Arrived = SSApp.isoDay(new Date());
    SSApp.save(true);
    location.hash = '#/pickup';
  });
  await page.waitForSelector('text=Here, not told yet');
  ok(/Robin Example/.test(await txt()), 'Customer pickup finds a book that is here but not told yet');
  await page.evaluate(() => (location.hash = '#/trace'));
  await card(1).getByRole('button', { name: 'Tell them it’s in' }).click();
  ok(
    /Lantern Saga 1 is in/.test(await card(1).innerText()) &&
      /Still on the way: Lantern Saga 2 and Lantern Saga 4/.test(await card(1).innerText()),
    'the text says what is here and what is still coming',
  );
  await card(1).getByRole('button', { name: 'I told them' }).click();
  await page.locator('summary:has-text("On track")').click();
  await card(1).getByRole('button', { name: 'Picked up' }).click();
  ok((await orders())[0].status === 'Picked up', 'picked up');
  await page.click('button:has-text("Undo")');
  ok((await orders())[0].status === 'Customer told', 'a wrong tap can be taken back');

  // the same person, the same book, twice (playtest, Jan 1)
  const fillIn = async (n, contact, item) => {
    await page.evaluate(() => (location.hash = '#/home'));
    await page.waitForFunction(() => !document.querySelector('input[name=need]'));
    await page.evaluate(() => (location.hash = '#/neworder'));
    await page.fill('input[name=n]', n);
    await page.fill('input[name=contact]', contact);
    await page.locator('input[name=item]').first().fill(item);
    await page.check('input[name=norush]');
  };
  const count = n =>
    page.evaluate(
      k =>
        SSApp.peopleData()
          .customers[SSApp.state().site].filter(x => x.n === k)
          .flatMap(x => x.orders).length,
      n,
    );
  const warned = () => page.locator('form .card.warn', { hasText: 'already has' });
  await fillIn('Jo Madeup', '555-010-2222', 'Tin Robot Vol. 2');
  await save();
  await page.waitForSelector('text=Saved for Jo Madeup');
  ok((await count('Jo Madeup')) === 1, 'a first order saves with no question');
  await fillIn('Jo Madeup', '555-010-2222', 'Tin Robot Vol. 2');
  await save();
  ok(/asked for on .*not ordered yet/.test(await warned().innerText()), 'the same again, not ordered yet: it says so');
  await page.evaluate(() => {
    const o = SSApp.peopleData().customers[SSApp.state().site].find(x => x.n === 'Jo Madeup').orders[0];
    Object.assign(o, { status: 'Ordered', ven: 'Big House', orderRef: '700200', paid: 5 });
    o.when.Ordered = SSApp.isoDay(new Date());
    SSApp.save(true);
  });
  await fillIn('jo madeup', '(555) 010-2222', 'tin robot, volume 2: The Spring');
  await save();
  const said = await warned().innerText();
  ok(
    /Jo Madeup already has this one/.test(said) && /ordered from Big House on .*order 700200.*\$5\.00 paid/.test(said),
    'already ordered: who from, when, the number and what was paid: ' + said.replace(/\s+/g, ' '),
  );
  await shot('7-twice');
  await save();
  ok((await count('Jo Madeup')) === 1, 'tapping Save again does not slip a second one through');
  await warned().getByRole('button', { name: 'No, don’t save it' }).click();
  await page.waitForFunction(() => location.hash === '#/trace');
  ok((await count('Jo Madeup')) === 1, 'not wanted: nothing is saved');
  await fillIn('Jo Madeup', '555-010-2222', 'Tin Robot Vol. 2');
  await page.click('button:has-text("+ Another")');
  await page.locator('input[name=item]').nth(1).fill('Paper Moon Street');
  await save();
  await warned().getByRole('button', { name: 'No, take that one off' }).click();
  ok(
    (await page.locator('input[name=item]').count()) === 1 &&
      (await page.locator('input[name=item]').first().inputValue()) === 'Paper Moon Street',
    'only the repeated book comes off the order',
  );
  await save();
  await page.waitForSelector('text=Saved for Jo Madeup');
  await fillIn('Jo Madeup', '555-010-2222', 'Tin Robot Vol. 2');
  await save();
  await warned().getByRole('button', { name: 'Yes, add another copy' }).click();
  await page.waitForSelector('text=Saved for Jo Madeup');
  ok((await count('Jo Madeup')) === 3, 'a second copy on purpose is one tap');
  // what does and doesn't count as the same
  const asks = await page.evaluate(() => {
    const s = SSApp.state(),
      cs = SSApp.peopleData().customers[s.site],
      o = (id, item, status) => ({ id, item, status, at: '2026-12-20', price: 9, when: {} });
    cs.push({
      id: 'dx',
      n: 'Lee Pretend',
      phone: '555-010-3333',
      orders: [
        o('d1', 'Star Cadets Vol. 0', 'Ordered'),
        o('d2', 'Dune', 'Arrived'),
        o('d3', 'Old Lighthouse', 'Picked up'),
        o('d4', 'Blue Kite (9780000000019)', 'To order'),
        o('d5', 'Saga of Salt: Part One', 'To order'),
        o('d6', 'The Farmer by Ann Oak', 'To order'),
        o('d7', 'Lost Map', 'Not coming'),
      ],
    });
    (s.wants = s.wants || { list: [] }).list.push({
      id: 'dw',
      site: s.site,
      name: 'Lee Pretend',
      contact: '555-010-3333',
      title: 'Green Door',
      status: 'new',
      at: new Date().toISOString(),
    });
    const hit = (item, contact, n) =>
      SSCustomerOrder.already({
        n: n || 'Lee Pretend',
        contact: contact === undefined ? '555-010-3333' : contact,
        items: [{ item }],
      }).length;
    return {
      yes: [
        hit('Star Cadets 0'),
        hit('Dune by F. Herbert'),
        hit('Blue Kite: a novel'),
        hit('Something else 978-0-00-000001-9'),
        hit('Farmer'),
        hit('Green Door'),
        hit('Dune', ''),
        hit('Dune', 'lee@example.com'),
        hit('Dune', '5550103333', 'Leigh Pretend'),
      ],
      no: [
        hit('Star Cadets Vol. 1'),
        hit('Star Cadets'),
        hit('Dune Messiah'),
        hit('Old Lighthouse'),
        hit('Lost Map'),
        hit('Blue Kite 9780000000026'),
        hit('Saga of Salt: Part Two'),
        hit('The Farmer by Bo Reed'),
        hit('Dune', '555-010-4444'),
        hit('Dune', '555-010-4444', 'Lee'),
        hit('Dune', '', 'Lee'),
      ],
    };
  });
  ok(
    asks.yes.every(n => n === 1),
    'found: volume 0, subtitles, ISBN, requests, a new email, a misheard name: ' + asks.yes,
  );
  ok(
    asks.no.every(n => n === 0),
    'left alone: other volumes, finished orders, another author, another person: ' + asks.no,
  );
  // heard at the counter: the filled-in form says it straight away
  await page.evaluate(() =>
    SSCustomerOrder.start({
      n: 'Lee Pretend',
      contact: '555-010-3333',
      norush: true,
      items: [{ item: 'Dune', price: 9 }],
    }),
  );
  await warned().waitFor();
  ok(/here, and they have not been told yet/.test(await warned().innerText()), 'a book that is here says so');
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
