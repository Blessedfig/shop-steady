// Run: node tests/sale-ask-test.js [screenshot folder]
// A register sale with no order behind it gets asked about (sale-ask.js). Made-up names throughout.
//   A. without a browser: which sales are asked about, which are quiet, and what the Shopify button saves
//   B. the morning alert's copy of the rules
//   C. in the demo app: ask, turn a sale into an order, tie one to an order, dismiss; the whole order at a glance;
//      a basket, "Pay for this", the order number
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
['customer-order.js', 'sale-ask.js', 'trace.js'].forEach(f =>
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', f), 'utf8'), ctx),
);
const T = ctx.window.SSTrace,
  Q = ctx.window.SSSaleAsk;
const NOW = Date.parse('2026-12-24T18:00:00Z');
const row = x =>
  Object.assign(
    {
      order_id: '1',
      receipt: '#1001',
      at: '2026-12-17T20:00:00Z',
      day: '2026-12-17',
      title: 'Custom sale',
      net: 46.38,
      qty: 1,
      customer: '',
      total: 48.93,
      only_custom: true,
    },
    x,
  );
const book = x =>
  Object.assign({ id: 'b', at: '2026-12-17', item: 'Quiet Harbor', price: 10, paid: 10, status: 'To order' }, x);
const docs = (orders, wants, lists) => ({
  people: { customers: { shop: [{ id: 'c', n: 'Robin Example', phone: '555-010-9876', orders: orders || [] }] } },
  wants: { list: wants || [] },
  listorders: { shop: { lists: lists || [] } },
});
const asks = (rows, d, answers, now) => Q.ask(rows, T.everyOrder(d || docs()), answers || [], now || NOW, 5.5);

// ---------- A ----------
let a = asks([row()]);
ok(a.length === 1 && a[0].net === 46.38 && a[0].total === 48.93, 'paid as one nameless custom sale, no order: asked');
const four = [15.99, 9.99, 9.99, 7.99].map((p, i) =>
  book({ id: 'b' + i, grp: 'g', item: 'Lantern Saga ' + (i + 1), price: p, paid: p }),
);
ok(!asks([row()], docs(four)).length, 'the four books add up to it, tax typed in: quiet');
ok(!asks([row({ net: 43.96 })], docs(four)).length, 'the same before tax: quiet');
ok(
  asks([row(), row({ order_id: '2', receipt: '#1002' })], docs(four)).length === 1,
  'one order explains one sale, not two',
);
ok(asks([row({ net: 27.41 })], docs(four)).length === 1, 'an amount that fits nothing is asked about');
ok(!asks([row({ net: 27.41 })], docs([book({ sale: '1001' })])).length, 'the receipt number on an order settles it');
ok(
  asks([row()], docs(four.map(o => Object.assign({}, o, { at: '2026-11-01' })))).length === 1,
  'an old order does not explain a new sale',
);
ok(
  !asks([row({ net: 27, customer: 'robin example' })], docs([book({ price: 20, paid: 20 })])).length,
  'their name on the sale and a paid order that day: quiet',
);
ok(
  !asks([row({ net: 5 })], docs([book({ at: '2026-11-20', price: 10, paid: 5, status: 'Customer told' })])).length,
  'the rest paid at pickup: quiet',
);
ok(
  !asks([row({ title: 'Tip' }), row({ order_id: '3', net: 1.5 }), row({ order_id: '4', qty: 0 })]).length,
  'tips, small change and returned sales: quiet',
);
ok(
  !asks([row({ at: '2026-12-24T17:55:00Z', day: '2026-12-24' })]).length,
  'five minutes old: they may still be writing it down',
);
ok(!asks([row({ at: '2026-12-01T17:55:00Z', day: '2026-12-01' })]).length, 'three weeks old: too late to ask');
ok(!asks([row()], docs(), [{ id: '1', k: 'no' }]).length, 'answered: not asked again');
ok(!asks([row({ title: 'Hot cocoa' })], docs(), [{ id: 't:hot cocoa', k: 'never' }]).length, 'never ask about cocoa');
ok(asks([row()], docs(), [{ id: 't:', k: 'never' }]).length === 1, 'a blank sale can never be silenced for good');
// what the Shopify Customer order button saves
const want = x =>
  Object.assign(
    {
      id: 'w1',
      site: 'shop',
      at: '2026-12-17T19:58:00Z',
      via: 'Shopify POS',
      group: 'gg',
      status: 'request',
      name: 'Sam Sample',
      title: 'Quiet Harbor',
      price: 20,
      qty: 1,
      deposit: 10,
      paid: true,
    },
    x,
  );
let it = T.everyOrder(docs([], [want()]))[0];
ok(it.paid === 10 && it.price === 20 && it.site === 'shop', 'button order: the deposit shows as $10, not $1');
ok(T.everyOrder(docs([], [want({ paidFull: true })]))[0].paid === 20, 'paid in full: the full price');
ok(T.everyOrder(docs([], [want({ paid: undefined })]))[0].paid === 0, 'not paid yet: nothing');
ok(
  !asks([row({ title: 'Special order deposit: Quiet Harbor, about Dec 28', net: 10 })], docs([], [want()])).length,
  'the button’s own sale matches its order',
);
ok(
  asks([row({ title: 'Special order deposit: Other Title, about Dec 28', net: 12 })], docs([], [want()])).length === 1,
  'a deposit with no order saved is asked about',
);
const g = T.gather({ wants: [want()], today: '2026-12-24' }).items[0];
ok(
  g.verdict.level === 'red' && /They paid/.test(g.verdict.now),
  'a paid button order nobody placed is red in Where is it?',
);
// the glance
const look = os => T.glance(T.gather({ customers: docs(os).people.customers.shop, today: '2026-12-24' }).items);
ok(look(four).say === 'None of the 4 are ordered yet.', 'none of the 4');
const done = { status: 'Ordered', orderRef: '900100', expected: '2026-12-29' };
ok(
  look(four.map((o, i) => (i < 2 ? Object.assign({}, o, done) : o))).say === '2 of 4 ordered. 2 still to order.',
  '2 of 4',
);
ok(look(four.map(o => Object.assign({}, o, done))).say === 'Yes, all 4 are ordered.', 'yes, all 4');
ok(
  /None/.test(look(four.map(o => Object.assign({}, o, { status: 'Ordered' }))).say),
  'marked ordered without a number is not a yes',
);
ok(
  ctx.window.SSCustomerOrder.payLink({ ven: 'AbeBooks', url: 'javascript:alert(1)' }) ===
    'https://www.abebooks.com/checkout/basket',
  'only a real web address is opened',
);

// ---------- B ----------
(async () => {
  const src = fs.readFileSync(path.join(ROOT, 'supabase/functions/_shared/orderwatch.js'), 'utf8');
  const mod = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  const recent = { at: '2026-12-23T20:00:00Z', day: '2026-12-23' };
  ok(
    mod.salesToName(docs(), [row(recent)], NOW) === 1 && mod.salesToName(docs(four), [row()], NOW) === 0,
    'the morning alert uses the same rules',
  );
  ok(mod.salesToName(docs(), [row()], NOW) === 0, 'and only speaks up about the last 3 days');

  // ---------- C ----------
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
      window.SSSaleAsk &&
      window.SSSaleAsk.feed &&
      document.querySelector('main .view'),
  );
  const shot = async n =>
    OUT && (await page.screenshot({ path: path.join(OUT, 'sale-' + n + '.png'), fullPage: true }));
  const txt = () => page.innerText('main');
  const robin = () =>
    page.evaluate(
      () => SSApp.peopleData().customers[SSApp.state().site].find(x => x.n === 'Robin Example')?.orders || [],
    );
  await page.evaluate(() => {
    const A = SSApp,
      ago = n => new Date(Date.now() - n * 864e5).toISOString();
    A.state().tier = 'staff';
    const r = (id, n, net, title, total) => ({
      order_id: id,
      receipt: '#' + id,
      at: ago(n),
      day: ago(n).slice(0, 10),
      title,
      net,
      qty: 1,
      customer: '',
      total,
      only_custom: true,
    });
    A.peopleData().customers[A.state().site].push({
      id: 'sam',
      n: 'Sam Sample',
      phone: '555-010-1111',
      orders: [{ id: 's1', at: ago(1).slice(0, 10), item: 'Quiet Harbor', price: 25, paid: 0, status: 'To order' }],
    });
    SSSaleAsk.feed([
      r('5001', 7, 46.38, 'Custom sale', 48.93),
      r('5002', 1, 12, 'Custom sale', 12.66),
      r('5003', 2, 4.5, 'Hot cocoa', 4.75),
      r('5004', 9, 8, 'Custom sale', 8.44),
    ]);
    A.save(true);
    location.hash = '#/trace';
  });
  const sale = t => page.locator('main .item.trace', { hasText: 'Receipt #' + t });
  await page.waitForSelector('text=Was this an order?');
  ok(
    (await sale('5001').count()) === 1 && /no name on the sale/.test(await sale('5001').innerText()),
    'the nameless sale is asked about',
  );
  await shot('1-ask');
  await sale('5003')
    .getByRole('button', { name: /Never ask about/ })
    .click();
  ok(!(await sale('5003').count()), 'cocoa is never asked about again');
  await page.click('button:has-text("Undo")');
  ok((await sale('5003').count()) === 1, 'and that can be taken back');
  await sale('5003').getByRole('button', { name: 'Not an order' }).click();
  ok(!(await sale('5003').count()), 'not an order: gone');
  // tie one to the order that is already there
  await sale('5002').getByRole('button', { name: 'It’s already on the list' }).click();
  const opts = await sale('5002').locator('option').allInnerTexts();
  await sale('5002')
    .locator('select')
    .selectOption({ label: opts.find(x => /Sam Sample/.test(x)) });
  await sale('5002').getByRole('button', { name: 'That’s the one' }).click();
  const sam = await page.evaluate(
    () => SSApp.peopleData().customers[SSApp.state().site].find(x => x.id === 'sam').orders[0],
  );
  ok(sam.sale === '#5002' && sam.paid === 12, 'the payment and its receipt are on that order now');
  // the nameless sale becomes an order of four books
  await sale('5001').getByRole('button', { name: 'It was an order' }).click();
  await page.waitForSelector('input[name=n]');
  ok(/\$46\.38 already paid, receipt #5001/.test(await txt()), 'the form knows it is already paid');
  await page.fill('input[name=n]', 'Robin Example');
  await page.fill('input[name=contact]', '555-010-9876');
  for (let i = 0; i < 4; i++) {
    if (i) await page.click('button:has-text("+ Another")');
    await page
      .locator('input[name=item]')
      .nth(i)
      .fill('Lantern Saga ' + (i + 1));
    await page
      .locator('input[name=price]')
      .nth(i)
      .fill(String([15.99, 9.99, 9.99, 7.99][i]));
  }
  ok(/\$2\.55 too much: the tax was added twice/.test(await txt()), 'and finds the double tax from the receipt');
  await shot('2-form');
  await page.check('input[name=norush]');
  await page.check('input[name=used]');
  await page.click('main button:has-text("Save the order")');
  await page.waitForSelector('text=Saved for Robin Example');
  let os = await robin();
  ok(
    os.length === 4 && os.every(o => o.sale === '#5001' && o.at < new Date().toISOString().slice(0, 10)),
    'four books on the day they were paid for',
  );
  await page.evaluate(() => (location.hash = '#/trace'));
  await page.waitForSelector('text=None of the 4 are ordered yet.');
  ok(!(await sale('5001').count()), 'and the sale is no longer asked about');
  // a basket, from anywhere, to the page to pay on
  const card = n => page.locator('main .item.trace', { hasText: 'Lantern Saga ' + n });
  await card(1).getByRole('button', { name: 'It’s in a basket' }).click();
  await card(1).locator('label:has-text("Lantern Saga 2") input').check();
  await card(1).locator('button[type=submit]').click();
  ok(
    /In the AbeBooks basket since .* not paid for, so it is not ordered/.test(await card(2).innerText()),
    'a basket says it is not ordered',
  );
  const pay = card(1).getByRole('link', { name: 'Pay for this' });
  ok((await pay.getAttribute('href')) === 'https://www.abebooks.com/checkout/basket', 'Pay for this opens the basket');
  await shot('3-basket');
  await c.route('https://www.abebooks.com/**', rt => rt.fulfill({ body: 'basket', contentType: 'text/html' }));
  await pay.click();
  await card(1).locator('input[name=ref]').fill('900100');
  ok(
    (await card(1).locator('input[name=ven]').inputValue()) === 'AbeBooks',
    'and the order number box is ready, seller filled in',
  );
  await card(1).locator('input[name=due]').fill('2099-01-04');
  await card(1).locator('label:has-text("Lantern Saga 2") input').check();
  await card(1).locator('button[type=submit]').click();
  ok(/2 of 4 ordered\. 2 still to order\./.test(await txt()), 'the glance counts it: 2 of 4');
  os = await robin();
  ok(!os[0].basket && !os[1].basket, 'ordered: out of the basket');
  await shot('4-glance');
  await page.fill('input[type=search]', 'robin');
  ok(/Robin Example: 2 of 4 ordered/.test(await txt()), 'searching the name answers it in one line');
  // the counter listener hands over an order it worked out
  await page.evaluate(day => {
    SSCustomerOrder.start({
      n: 'Pat Sample',
      contact: 'pat@example.com',
      needBy: day,
      usedOk: true,
      pay: 'part',
      dep: 6,
      why: 'gift',
      items: [
        { item: 'Copper Lake', price: 12, qty: 2, ven: 'Used Seller', cost: 5.5, ship: 0 },
        { item: 'Shelf Copy', price: 9, qty: 1, shelf: true },
      ],
    });
  }, '2099-01-04');
  await page.waitForSelector('text=Taking home today');
  ok((await page.locator('input[name=item]').count()) === 2, 'two copies are two lines, and the shelf copy is not one');
  await page.click('main button:has-text("Save the order")');
  await page.waitForSelector('text=Saved for Pat Sample');
  const pat = await page.evaluate(
    () => SSApp.peopleData().customers[SSApp.state().site].find(x => x.n === 'Pat Sample').orders,
  );
  ok(
    pat.length === 2 &&
      pat.every(o => o.ven === 'Used Seller' && o.cost === 5.5 && o.paid === 3 && o.status === 'To order'),
    'saved with the seller and cost it found, and the deposit split',
  );
  await page.evaluate(() => (location.hash = '#/trace'));
  await page.evaluate(() => (location.hash = '#/neworder'));
  await page.waitForSelector('input[name=n]');
  ok(!(await page.inputValue('input[name=n]')), 'the next order starts empty');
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
