// Run: node tests/restock-test.js [screenshot folder]
// Restock (#/restock), one list to approve. All titles, sales and orders are made up.
//   A. without a browser: twins in Shopify, minus counts, already ordered, margin, money, skipped titles, idle keep series
//   B. in the demo app: untick, change a count, OK, Undo; nothing doubles
//   C. as a signed-in store with a stand-in for the database: live counts beat the device's list, a draft order is
//      taken off, old counts stop the list, a failed read never falls back to old numbers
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
['buybudget.js', 'restock.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', f), 'utf8'), ctx));
const R = ctx.window.SSRestock,
  plan = ctx.window.SSBuyBudget.plan;
const code = n => '97800000' + String(n).padStart(5, '0');
const sold = (n, title, qty, available, x) =>
  Object.assign(
    { key: String(n), isbn: code(n), title, qty, net: qty * 20, available, cost: 9, price: 20, vendor: 'Faire' },
    x,
  );
const list = (n, title, available, x) =>
  Object.assign({ isbn: code(n), title, available, price: 20, vendor: 'Faire' }, x);
const keep = { 'Moss Knight': 3 };
const run = x =>
  R.build(
    Object.assign(
      {
        plan,
        days: 30,
        needIsbn: true,
        today: '2026-12-22',
        margins: { book: 0.5, game: 0.4 },
        growPct: 25,
        targetFor: t => (Object.keys(keep).some(k => t.startsWith(k)) ? { keep: 3 } : null),
        sold: [
          sold(1, 'Harbor Lights', 4, 0),
          sold(2, 'Twin Pines', 3, 0),
          sold(3, 'Minus Manor', 3, -2),
          sold(4, 'Thin Slice', 3, 0, { cost: 14 }),
          sold(5, 'Only Once', 1, 0),
          sold(6, 'Coming Soon', 3, 0),
          sold(7, 'No Code', 3, 0, { isbn: '' }),
          sold(8, 'Never Again', 3, 0),
        ],
        shelf: [
          list(1, 'Harbor Lights', 0),
          list(2, 'Twin Pines', 0),
          list(2, 'Twin Pines (old listing)', 5),
          list(3, 'Minus Manor', -2),
          list(20, 'Moss Knight, Vol. 4', 1),
          list(21, 'Moss Knight, Vol. 5', 3),
          list(22, 'Not On Any List', 0),
        ],
        onOrder: l => (l.title === 'Coming Soon' ? 3 : 0),
        queued: () => 0,
        skip: { [code(8)]: '9999-12-31', [code(1)]: '2026-12-01' },
      },
      x,
    ),
  );
let d = run();
const names = xs => xs.map(l => l.title).join(', '),
  why = t => (d.look.concat(d.off).find(l => l.title === t) || {}).note;
ok(
  names(d.ready) === 'Moss Knight, Vol. 4, Harbor Lights',
  'ready: the keep series that ran low without a sale, then what sold (' + names(d.ready) + ')',
);
ok(d.ready[0].qty === 2 && d.ready[0].why === 'Keep 3, 1 left', 'keep 3 with 1 left: 2 copies');
ok(
  !names(d.ready.concat(d.look, d.off)).includes('Twin Pines'),
  'a book with a second Shopify listing holding 5 is not reordered',
);
ok(/Shopify says -2/.test(why('Minus Manor')), 'a minus count asks for a look at the shelf');
ok(
  /30% margin/.test(why('Thin Slice')) && /Sold one/.test(why('Only Once')) && /No ISBN/.test(why('No Code')),
  'thin margin, sold once and no ISBN wait for a person',
);
ok(/3 already ordered/.test(why('Coming Soon')), 'what is already ordered is left off, and says so');
ok(
  /stop restocking/.test(why('Never Again')) && names(d.ready).includes('Harbor Lights'),
  'a stopped title stays off; a skip that ran out comes back',
);
ok(!names(d.look).includes('Not On Any List'), 'an empty listing with no sale and no keep number is not suggested');
d = run({ committed: 1e6 });
ok(
  !d.ready.length && /Past this month/.test(why('Harbor Lights')),
  "when the month's money is spent, nothing is ticked",
);
ok(
  R.total([
    { qty: 2, cost: 9 },
    { qty: 1, cost: 4.5 },
  ]) === 22.5,
  'the total is copies times cost',
);
const now = Date.parse('2026-12-22T18:00:00Z');
ok(
  R.stale('', now) && R.stale('2026-12-22T15:00:00Z', now) && !R.stale('2026-12-22T17:45:00Z', now),
  'counts older than 2 hours are old; 15 minutes are fine',
);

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
    () =>
      window.SSRestock &&
      window.SSBuyBudget &&
      window.SSListOrder &&
      SSListOrder.ui &&
      window.SSKeep &&
      document.querySelector('main .view'),
    null,
    { timeout: 15000 },
  );
  const txt = () => page.innerText('main');
  const Q = () =>
    page.evaluate(() =>
      SSListOrder.ui
        .Q()
        .filter(x => !x.gone)
        .map(x => x.title + ' x' + x.qty),
    );
  await page.evaluate(() => {
    const S = SSApp.state();
    S.tier = 'owner';
    S.inv[S.site].find(x => x.t === 'Little Women').cost = 8;
    S.keep = [{ id: 'k1', site: S.site, series: 'Spy x Family', v1: 8, other: 2, tier: 'Core' }];
    SSApp.save(true);
    location.hash = '#/restock';
  });
  await page.waitForSelector('.restockok');
  let t = await txt();
  ok(
    /Spy x Family, Vol\. 1/.test(t) && /Keep 8, 6 left/.test(t) && /Little Women/.test(t),
    'the list shows what is under its number and what sold, with why',
  );
  const had = (await Q()).length;
  if (OUT) await page.screenshot({ path: path.join(OUT, 'restock-1.png'), fullPage: true });
  await page.uncheck('input[aria-label="Restock Little Women"]');
  await page.fill('input[aria-label="Copies of Spy x Family, Vol. 1"]', '3');
  ok(
    /put 3 copies on the order list/.test(await page.innerText('.restockok')),
    'unticking and changing a count changes the total at once',
  );
  await page.click('.restockok');
  await page.waitForSelector('text=Nothing is bought yet');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'restock-2-ok.png') });
  let q = await Q();
  ok(
    q.length === had + 1 && q.includes('Spy x Family, Vol. 1 x3'),
    'OK puts only the ticked line on the order list (' + q.join(', ') + ')',
  );
  await page.click('button:has-text("Undo")');
  await page.waitForSelector('.restockok');
  ok((await Q()).length === had, 'Undo takes it back off');
  await page.uncheck('input[aria-label="Restock Little Women"]');
  await page.click('.restockok');
  await page.waitForSelector('text=Nothing is bought yet');
  await page.evaluate(() => (location.hash = '#/home'));
  await page.evaluate(() => (location.hash = '#/restock'));
  await page.waitForSelector('text=Left off');
  ok(
    !(await page.$('input[aria-label="Restock Spy x Family, Vol. 1"]')),
    'opening it again does not offer the same copies twice',
  );
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(wide <= 0, 'nothing runs off a phone screen');

  // C: signed in, with a stand-in database
  const live = (at, fail) =>
    page.evaluate(
      ([at, fail]) => {
        const S = SSApp.state(),
          tables = {
            shopify_variants: [
              { variant_id: 1, product_title: 'Little Women', barcode: '9780000000101', available: 0, price: 18 },
              {
                variant_id: 2,
                product_title: 'Little Women',
                barcode: null,
                sku: '9780000000101',
                available: 7,
                price: 18,
              },
              { variant_id: 3, product_title: 'Harbor Lights', barcode: '9780000000901', available: 0, price: 20 },
              { variant_id: 4, product_title: 'On A Draft', barcode: '9780000000902', available: 0, price: 20 },
            ],
            shopify_sync_log: [{ at }],
          };
        const row = (id, title, barcode, qty) => ({
          variant_id: id,
          title,
          barcode,
          qty,
          net: qty * 20,
          available: 0,
          cost: 8,
          price: 20,
          vendor: 'Faire',
        });
        SSApp.demo = false;
        SSApp.sb = {
          // the order tables are closed to every login: list_orders is the only way in (catalog.sql)
          rpc: async fn => ({
            data:
              fn === 'list_orders'
                ? [{ id: 'p1', status: 'draft', lines: [{ item_key: '9780000000902', qty: 4 }] }]
                : [
                    row(1, 'Little Women', '9780000000101', 5),
                    row(3, 'Harbor Lights', '9780000000901', 4),
                    row(4, 'On A Draft', '9780000000902', 4),
                  ],
          }),
          from: t => {
            const r = /^purchase_order/.test(t)
                ? { data: null, error: { code: '42501', message: 'permission denied' } }
                : { data: tables[t] || [], error: fail && t === fail ? { code: 'x', message: 'down' } : null },
              p = new Proxy({}, { get: (_, k) => (k === 'then' ? (f, g) => Promise.resolve(r).then(f, g) : () => p) });
            return p;
          },
          functions: { invoke: async () => ({ data: {} }) },
        };
        S.inv[S.site] = [{ t: 'Harbor Lights', isbn: '9780000000901', have: 99, price: 20 }]; // an old list on this device
        location.hash = '#/away';
      },
      [at, fail],
    );
  const open = async sel => {
    await page.evaluate(() => (location.hash = '#/restock'));
    await page.waitForSelector(sel);
    return txt();
  };
  const ready = () =>
    page.waitForFunction(
      () =>
        window.SSRestock &&
        window.SSBuyBudget &&
        window.SSListOrder &&
        SSListOrder.ui &&
        window.SSKeep &&
        document.querySelector('main .view'),
      null,
      { timeout: 15000 },
    );
  await page.evaluate(() => (location.hash = '#/home'));
  await page.reload(); // sales already read are kept for 5 minutes
  await ready();
  await page.evaluate(() => (SSApp.state().tier = 'owner'));
  await live(new Date(Date.now() - 10 * 60e3).toISOString());
  t = await open('main .restockok, main .card.soft');
  ok(
    /Harbor Lights/.test(t) && !/Restock Little Women/.test(await page.innerHTML('main')),
    'live counts win: the device\'s old "99 left" is ignored, and a twin listing with 7 is counted',
  );
  ok(
    !(await page.$('input[aria-label="Restock On A Draft"]')) && /Left off/.test(t),
    'a book on a draft order in the catalog is left off',
  );
  await live(new Date(Date.now() - 5 * 36e5).toISOString());
  t = await open("text=Shopify's counts are old");
  ok(!/order list/.test(t) && /Refresh Shopify/.test(t), 'counts from 5 hours ago: refresh first, no list to approve');
  await live(new Date().toISOString(), 'shopify_variants');
  t = await open('text=Could not read Shopify');
  ok(!(await page.$('.restockok')), 'a failed read shows no list, instead of one from old numbers');
  await live(new Date().toISOString());
  await page.evaluate(() => (SSApp.state().tier = 'lead'));
  await page.evaluate(() => (location.hash = '#/restock'));
  await page.waitForTimeout(400);
  ok(!/Harbor Lights/.test(await txt()), 'a shift lead sees no costs or list');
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
