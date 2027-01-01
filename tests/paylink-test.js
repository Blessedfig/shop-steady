// Run: node tests/paylink-test.js [screenshot folder]. "Pay on their phone" on Listen for an order (app/paylink.js): the
// lines Shopify gets, what a payment means for the books, and the screen from the talk to Paid with a pretend Shopify.
// The server half is in guards-fn-test.mjs. Made-up books and people only.
const http = require('http'),
  fs = require('fs'),
  path = require('path'),
  pw = require('playwright'),
  P = require('../app/paylink.js');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) bad++;
};

// ---------- the lines and the money ----------
const items = [
  { item: 'Hatchet (9781416936473)', price: 9.99, qty: 2, dep: 5, due: '2027-01-04' },
  { item: 'Holes', price: 10.99, qty: 1, dep: 6, due: '' },
  { item: 'Off the shelf', price: 8, qty: 1, shelf: true },
];
const full = P.bill(items, true, d => d),
  dep = P.bill(items, false, d => d);
ok(
  full.sum === 30.97 && full.lines.length === 2 && full.lines.every(l => l.taxable),
  'bill: paid in full, taxed, no shelf copies',
);
ok(
  full.lines[0].title === 'Special order (paid in full): Hatchet (9781416936473), about 2027-01-04',
  'bill: the same words as at the register',
);
ok(dep.sum === 16 && dep.lines.every(l => !l.taxable), 'bill: deposits, no tax');
const books = b => P.shares(b).map((amt, i) => ({ id: 'o' + i, paid: 0, pay: { id: 'x', amt, sum: b.sum } }));
let o = books(full);
ok(
  o.length === 3 && P.settle(o, { order: '#9', at: 'now', paid: 32.67 }) === 'paid',
  'settle: three copies, paid with tax',
);
ok(
  o.map(x => x.paid).join() === '9.99,9.99,10.99' && o.every(x => x.sale === '#9' && !P.isOpen(x)),
  'settle: each book has its own amount and the Shopify order number',
);
o = books(full);
ok(
  P.settle(o, { order: '#9', paid: 10 }) === 'short' && o.every(x => !x.paid && P.isOpen(x)),
  'settle: too little is not paid',
);
ok(P.settle(o, { order: '#9', paid: 10 }) === '', 'settle: and it says so once');
ok(
  P.settle(books(full), { order: '#9', paid: null }) === 'short',
  'settle: an amount Shopify did not give is not paid',
);

// ---------- the screen ----------
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
};
(async () => {
  const server = http.createServer((q, a) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return a.writeHead(404).end();
    a.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }).end(fs.readFileSync(f));
  });
  await new Promise(z => server.listen(0, '127.0.0.1', z));
  const HOME = 'http://127.0.0.1:' + server.address().port,
    b = await pw.chromium.launch(),
    LINK = 'https://good-books.myshopify.com/61234567890/invoices/0123456789abcdef0123456789abcdef';
  const open = async (text, reply, shelf = 1) => {
    const ctx = await b.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message));
    await page.goto(HOME + '/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && window.SSPayLink && document.querySelector('main .view'));
    await page.evaluate(
      ({ reply, LINK, shelf }) => {
        const s = SSApp.state();
        s.tier = 'owner';
        s.inv[s.site] = [
          { t: 'After God, Vol. 1', isbn: '9781974700004', have: 0, price: 14.99, cost: 7, vendor: 'VIZ' },
          { t: 'Ready Player One', isbn: '9780307887443', have: shelf, price: 18, cost: 9, vendor: 'Crown' },
        ];
        SSApp.save(true);
        window.__calls = [];
        window.__paid = null;
        const none = new Proxy(function () {}, {
          get: (x, k) => (k === 'then' ? z => z({ data: [], error: null }) : none),
          apply: () => none,
        });
        const invoke = async (fn, { body }) => {
          if (fn !== 'shopify-sync' || !/^paylink/.test(body.action)) return { data: null, error: new Error('off') };
          window.__calls.push(body);
          if (body.action === 'paylink')
            return reply === 'scope'
              ? { data: null, error: { context: { json: async () => ({ error: 'scope' }) } } }
              : { data: { url: LINK, name: '#D1', id: 'gid://shopify/DraftOrder/1', total: 15.81 } };
          if (body.action === 'paylink-check') return { data: { paid: window.__paid || {} } };
          return { data: { ok: true } };
        };
        SSApp.sb = { from: () => none, rpc: () => none, functions: { invoke } };
        location.hash = '#/fast';
      },
      { reply, LINK, shelf },
    );
    await page.getByLabel('What do they want').fill(text);
    await page.waitForSelector('.fastsay');
    // the rest runs as a signed-in store
    await page.evaluate(() => (SSApp.demo = false));
    return page;
  };
  const talk =
    'Can you order After God volume one for me?\nNo rush.\nMy name is Pat.\nMy number is 715-555-0100.\nUsed is not okay, new please.\nYes, go ahead.';
  const orders = page =>
    page.evaluate(() =>
      (SSApp.peopleData().customers[SSApp.state().site] || []).flatMap(c => c.orders || []).filter(x => x.pay),
    );
  const pay = page => page.getByRole('button', { name: /^Pay on their phone/ });

  let page = await open(talk);
  if (OUT) await page.screenshot({ path: path.join(OUT, 'pay-1-ask.png'), fullPage: true });
  ok(/\$14\.99 plus tax/.test(await pay(page).innerText()), 'screen: the button says the amount');
  await pay(page).click();
  await page.locator('.paycode').waitFor();
  if (OUT) await page.screenshot({ path: path.join(OUT, 'pay-2-code.png'), fullPage: true });
  ok(/To pay: \$15\.81/.test(await page.locator('main').innerText()), 'screen: the total with tax is Shopify’s');
  ok(
    !/Order from/.test(await page.locator('main').innerText()),
    'screen: nothing to order from the seller before it is paid',
  );
  // the app's own barcode reader reads the code back
  const read = await page.evaluate(async () => {
    await new Promise((y, n) => {
      const s = Object.assign(document.createElement('script'), {
        src: 'vendor/barcode-detector.js',
        onload: y,
        onerror: n,
      });
      document.head.append(s);
    });
    const D = window.BarcodeDetectionAPI || window.BarcodeDetector;
    const make = D.BarcodeDetector || D;
    if (D.prepareZXingModule)
      D.prepareZXingModule({ overrides: { locateFile: f => new URL('vendor/zxing_reader.wasm', location.href).href } });
    const found = await new make({ formats: ['qr_code'] }).detect(
      await createImageBitmap(document.querySelector('.paycode')),
    );
    return found.map(x => x.rawValue).join();
  });
  ok(read === LINK, 'screen: a camera reads the right link from the code');
  let mine = await orders(page);
  ok(mine.length === 1 && !mine[0].paid && mine[0].pay.sum === 14.99, 'screen: the order is saved, not paid');
  // a sync swaps the list for a newer copy while the code is up; then the money comes in
  await page.evaluate(() => {
    const p = SSApp.peopleData(),
      k = SSApp.state().site;
    p.customers[k] = JSON.parse(JSON.stringify(p.customers[k]));
    window.__paid = { 'gid://shopify/DraftOrder/1': { order: '#1042', at: '2026-12-26T20:00:00Z', paid: 15.81 } };
  });
  await page.getByText('It is in Shopify as order #1042').waitFor({ timeout: 9000 });
  mine = await orders(page);
  ok(mine[0].paid === 14.99 && mine[0].sale === '#1042', 'screen: it turns to Paid by itself');
  ok(/Order from/.test(await page.locator('main').innerText()), 'screen: now the seller’s order is ready');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'pay-3-paid.png'), fullPage: true });
  ok(!page.errs.length, 'screen: no errors ' + page.errs.join(' | '));
  await page.context().close();

  // the same book again for the same person: asked before a link is made
  const calls = pg => pg.evaluate(() => window.__calls.filter(c => c.action === 'paylink').length);
  const had = pg =>
    pg.evaluate(() => {
      SSApp.peopleData().customers[SSApp.state().site].push({
        id: 'had',
        n: 'Pat',
        phone: '715-555-0100',
        orders: [
          {
            id: 'h1',
            item: 'After God, Vol. 1 (9781974700004)',
            status: 'Ordered',
            ven: 'Big House',
            orderRef: '700300',
            at: '2026-12-28',
            when: { Ordered: '2026-12-29' },
            price: 14.99,
          },
        ],
      });
      SSApp.save(true);
    });
  const ask = pg => pg.locator('.card.warn', { hasText: 'already has' });
  page = await open(talk);
  await had(page);
  await pay(page).click();
  await ask(page).waitFor();
  await pay(page).click();
  if (OUT) await page.screenshot({ path: path.join(OUT, 'pay-4-twice.png'), fullPage: true });
  ok(
    /ordered from Big House on Dec 29, order 700300/.test(await ask(page).innerText()) &&
      (await ask(page).count()) === 1 &&
      (await calls(page)) === 0,
    'repeat: the first order shows, and no link is made yet, even on a second tap',
  );
  await ask(page).getByRole('button', { name: 'Yes, add another copy' }).click();
  await page.locator('.paycode').waitFor();
  ok((await calls(page)) === 1 && (await orders(page)).length === 1, 'repeat: a second copy on purpose gets its link');
  ok(!page.errs.length, 'repeat: no errors ' + page.errs.join(' | '));
  await page.context().close();

  page = await open(talk);
  await had(page);
  await pay(page).click();
  await ask(page).getByRole('button', { name: 'No, don’t save it' }).click();
  await page.waitForFunction(() => location.hash === '#/trace');
  ok((await calls(page)) === 0 && !(await orders(page)).length, 'repeat: not wanted, so no link and nothing saved');
  await page.context().close();

  page = await open(talk);
  await had(page);
  const till = pg => pg.evaluate(() => ((SSApp.state().wants || {}).till || []).length);
  await page.getByRole('button', { name: 'Send to the register' }).click();
  await ask(page).waitFor();
  const before = await till(page);
  await ask(page).getByRole('button', { name: 'Yes, add another copy' }).click();
  await page.getByText('Waiting at the register').waitFor();
  ok(before === 0 && (await till(page)) === 1, 'repeat: the register gets it only after the same question');
  await page.context().close();

  page = await open(
    talk.replace('volume one for me', 'volume one and Ready Player One for me'),
    '',
    0, // none on the shelf, so both are ordered
  );
  await had(page);
  await pay(page).click();
  await page.evaluate(() => (SSApp.demo = true)); // the prices are looked up again from the sample stock
  await ask(page).getByRole('button', { name: 'No, take that one off' }).click();
  await ask(page).waitFor({ state: 'detached' });
  await page.waitForSelector('.fastsay');
  await page.evaluate(() => (SSApp.demo = false));
  await pay(page).click();
  await page.locator('.paycode').waitFor();
  mine = await orders(page);
  ok(
    mine.length > 0 && mine.every(x => /Ready Player One/.test(x.item)),
    'repeat: only that book comes off: ' + mine.map(x => x.item).join(', '),
  );
  ok(!page.errs.length, 'repeat: no errors ' + page.errs.join(' | '));
  await page.context().close();

  page = await open(talk);
  await pay(page).click();
  await page.getByRole('button', { name: 'Not paying this way' }).click();
  await page.getByText('Order from').first().waitFor();
  ok(
    (await page.evaluate(() => window.__calls.map(c => c.action).join())).includes('paylink-cancel') &&
      !(await orders(page)).some(x => P.isOpen(x)),
    'screen: a link can be taken back, and the order stays',
  );
  await page.context().close();

  page = await open(talk);
  await pay(page).click();
  await page.locator('.paycode').waitFor();
  await page.evaluate(() => {
    const was = SSApp.sb.functions.invoke;
    SSApp.sb.functions.invoke = (fn, o) =>
      o.body.action === 'paylink-cancel'
        ? { data: null, error: { context: { json: async () => ({ error: 'paid' }) } } }
        : was(fn, o);
  });
  await page.getByRole('button', { name: 'Not paying this way' }).click();
  await page.getByText('still working on the payment').waitFor();
  ok((await orders(page)).every(P.isOpen), 'screen: a payment still going through keeps its link, and it says so');
  await page.context().close();

  page = await open(talk, 'scope');
  await pay(page).click();
  await page.getByText('one more permission').waitFor();
  ok(
    !(await orders(page)).length && (await pay(page).isEnabled()),
    'screen: no permission yet: it says so and saves nothing',
  );
  await page.context().close();

  page = await open(
    'Do you have Ready Player One?\nYes I want that. Also order After God volume one.\nMy name is Pat.',
  );
  ok((await pay(page).count()) === 0, 'screen: with a copy off the shelf, the register rings it up');
  await page.context().close();

  await b.close();
  server.close();
  console.log(bad ? bad + ' failed' : 'all passed');
  process.exit(bad ? 1 : 0);
})();
