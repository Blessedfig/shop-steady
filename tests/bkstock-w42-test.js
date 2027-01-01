// Run: node tests/bkstock-w42-test.js [screenshot folder]
// fixw42 (bookstore bots b01, b03), demo store, Thursday Dec 31, 2026:
//   1. Reorder and reinvest / Restock with no stock in the app: "I can't see your stock yet" with Connect Shopify and
//      Count a shelf, never a 🎉 "all good". Nothing sold: says so, not "everything still has enough".
//   2. Choosing what to sell: no "null" under Size the first order; the money you have caps the first order; a used
//      bookstore starts from used-book numbers (65% kept, 2 turns), said to be starting guesses, with a source.
//   3. A store marked "Not open yet" with nothing owed: the estimated tax line is calm and last in Needs you, and
//      Connect Shopify is no longer the first setup step.
//   4. Get loan-ready: the starting loan is marked "Example, not saved" with "Use these numbers"; after the tap the
//      lender package has the same loan.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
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
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const flat = x =>
  String(x || '')
    .replace(/\s+/g, ' ')
    .trim();

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.route('https://shop.test/**', r => {
    let p = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''));
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-31T20:30:00') });
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(
    () => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.firststock && window.SSReinvest,
    null,
    { timeout: 20000 },
  );
  await page.evaluate(() => {
    const S = SSApp.state();
    S.tier = 'owner';
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    SSApp.save(true);
  });
  const go = async (hash, wait) => {
    await page.evaluate(hs => {
      location.hash = '#/x';
      location.hash = hs;
      SSApp.route();
    }, hash);
    await page.waitForTimeout(wait || 900);
  };
  const txt = async () => flat(await page.locator('main').innerText());

  // ---------- 1. no stock: never "all good" ----------
  const saved = await page.evaluate(() => {
    const S = SSApp.state(),
      k = S.site,
      o = { inv: S.inv[k], keep: S.keep };
    S.inv[k] = [];
    S.keep = (S.keep || []).filter(x => x.site !== k);
    SSApp.demo = false; // a real store with nothing in yet (the demo always has stock)
    SSApp.save(true);
    return o;
  });
  await go('#/reinvest', 1200);
  let t = await txt();
  ok(/I can't see your stock yet/.test(t), '1. Reinvest: no stock says "I can\'t see your stock yet"');
  ok(!/🎉/.test(t) && !/no new volumes in your series right now/.test(t), '1. Reinvest: no celebration with no data');
  ok(
    (await page.locator('main .rv-nostock a[href="#/shopify"]').count()) === 1 &&
      (await page.locator('main .rv-nostock a[href="#/count"]').count()) === 1,
    '1. Reinvest: Connect Shopify and Count a shelf',
  );
  await shot('bkstock-1-reinvest');
  await go('#/restock', 1500);
  t = await txt();
  ok(
    /I can't see your stock yet/.test(t) && !/Everything that sold still has enough/.test(t),
    '1. Restock: no stock says so, not "everything still has enough"',
  );
  // stock on the shelf, nothing sold: says nothing sold
  await page.evaluate(() => {
    const S = SSApp.state();
    S.inv[S.site] = [{ sku: 'T1', t: 'A Quiet Book', have: 3, min: 1, sold30: 0, cost: 5, price: 12, vendor: 'V', src: 'stock' }];
    SSApp.save(true);
  });
  await go('#/restock', 1500);
  t = await txt();
  ok(/Nothing sold in the last 30 days/.test(t) && !/can't see your stock/.test(t), '1. Restock: stock, no sales: says nothing sold');
  await go('#/reinvest', 1200);
  t = await txt();
  ok(!/can't see your stock/.test(t) && !/🎉/.test(t), '1. Reinvest: with stock, no "can\'t see" and no 🎉');
  await page.evaluate(o => {
    const S = SSApp.state();
    S.inv[S.site] = o.inv;
    S.keep = o.keep;
    SSApp.demo = true;
    SSApp.save(true);
  }, saved);

  // ---------- 2. Choosing what to sell ----------
  const fill = async (label, value) => {
    await page.getByLabel(label).fill(value);
    await page.getByLabel(label).press('Tab');
    await page.waitForTimeout(250);
  };
  await go('#/firststock');
  await fill('Sales in a year, your low guess ($)', '120000');
  t = await txt();
  ok(!/\bnull\b/.test(t), '2. no "null" with only sales typed');
  ok(/Type the money you have for stock to see if this fits/.test(t), '2. asks for the money you have');
  await fill('Money you have for stock ($)', '25000');
  await fill('What one regular buyer spends in a year ($)', '300');
  t = await txt();
  ok(!/\bnull\b/.test(t), '2. no "null" after sales, money and buyer (b03 saw "null null")');
  ok(/Left from your stock money \$8,500/.test(t), '2. money left over shown ($25,000 - $16,500)');
  await fill('Money you have for stock ($)', '8250');
  t = await txt();
  ok(
    /Your first order, to fit your money \$5,775 \(cut from \$11,550\)/.test(t) && /\$8,250 more than you have/.test(t),
    '2. the money you have caps the first order: ' + (t.match(/Your first order[^$]*\$[\d,]+[^)]*\)?/) || [''])[0],
  );
  ok(!/\bnull\b/.test(t), '2. no "null" when capped');
  const fit = await page.evaluate(() =>
    SSApp.firststock.sizeOrder({ sales: 100000, margin: 45, turns: 4, hold: 30, cash: 6875 }),
  );
  ok(
    Math.round(fit.fitFirst + fit.fitBack) === 6875 && Math.round(fit.fitBack / (fit.fitFirst + fit.fitBack) * 100) === 30 && fit.left === null,
    '2. sizeOrder fits the money, keeping 30% back',
  );
  await shot('bkstock-2-firststock');
  // a used bookstore
  await page.evaluate(async () => {
    const S = SSApp.state();
    delete S.cashflow[S.site].firstLines.order;
    await SSApp.facts.set('business.store_type', 'Used bookstore');
    SSApp.save(true);
  });
  await go('#/firststock');
  t = await txt();
  ok(
    /What you keep from each sale: 65%/.test(t) && /Times your stock sells through in a year: 2/.test(t),
    '2. used bookstore starts at 65% kept and 2 turns',
  );
  ok(
    /Starting guesses for a used bookstore/.test(t) &&
      /rough guide/.test(t) &&
      (await page.locator('main .fs-used a[href*="bookweb.org"]').count()) === 1,
    '2. said to be starting guesses, with a source and "rough guide"',
  );
  await page.evaluate(async () => {
    await SSApp.facts.set('business.store_type', null);
    SSApp.save(true);
  });
  await go('#/firststock');
  ok(/What you keep from each sale: 45%/.test(await txt()), '2. other stores keep the 45% example');

  // ---------- 3. Not open yet ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    S.tax = Object.assign({}, S.tax);
    delete S.tax.opened;
    S.tax.notOpen = '2026-12-31';
    S.booksLocal = S.booksLocal || { years: {}, assets: [], inv: [] };
    S.booksLocal.years[2026] = Object.assign({}, S.booksLocal.years[2026] || {}, { rate: 0 }); // nothing owed
    SSApp.save(true);
  });
  await go('#/home', 2500);
  await go('#/home', 1500);
  const nl = await page.evaluate(() => SSAreas.needsList().map(x => x.t));
  const calm = nl.findIndex(x => /No income tax to pay before you open/.test(x));
  ok(calm >= 0 && calm === nl.length - 1, '3. not open, nothing owed: the calm tax line is last (' + calm + ' of ' + nl.length + ')');
  ok(!nl.some(x => /^Next estimated tax is due|^Estimated tax is due/.test(x)), '3. no "estimated tax is due" line');
  const steps = await page.evaluate(() => {
    const S = SSApp.state();
    S.setup[S.site].quick = { done: true, doneAt: '2026-12-31', step: 5 };
    SSApp.save(true);
    return null;
  });
  void steps;
  await go('#/home', 1200);
  const setup = await page.evaluate(() =>
    [...document.querySelectorAll('main .setuplist li')].map(li => li.textContent.trim()),
  );
  ok(
    !setup.length || !/Shopify/.test(setup[0]),
    '3. Connect Shopify is not the first setup step for a store not open yet: ' + JSON.stringify(setup.slice(0, 3)),
  );
  await shot('bkstock-3-today');
  await page.evaluate(() => {
    const S = SSApp.state();
    delete S.tax.notOpen;
    S.tax.opened = '2022-01-01';
    delete S.booksLocal.years[2026].rate;
    SSApp.save(true);
  });

  // ---------- 4. Get loan-ready: example until chosen ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    S.loanready = S.loanready || {};
    delete S.loanready[S.site];
    SSApp.save(true);
  });
  await go('#/loanready', 2000);
  t = await txt();
  ok(/Example, not saved/.test(t) && /\$522 a month/.test(t), '4. the starting loan is marked "Example, not saved"');
  await go('#/loanpack', 1500);
  ok(/not set yet/.test(await txt()), '4. before choosing, the package says the loan is not set');
  await go('#/loanready', 2000);
  await page.getByRole('button', { name: 'Use these numbers' }).click();
  await page.waitForTimeout(400);
  ok(!/Example, not saved/.test(await txt()), '4. after Use these numbers, the example line is gone');
  const set = await page.evaluate(() => {
    const S = SSApp.state();
    return S.loanready[S.site].set || {};
  });
  ok(set.amount && set.rate && set.years && set.purpose, '4. amount, rate, years and use are saved');
  await go('#/loanpack', 1500);
  t = await txt();
  ok(/\$25,000/.test(t) && !/Amount not set yet|amount[^.]*not set yet/i.test(t), '4. the package shows the $25,000 the screen showed');
  // moving the amount slider also clears the example
  await page.evaluate(() => {
    const S = SSApp.state();
    delete S.loanready[S.site];
    SSApp.save(true);
  });
  await go('#/loanready', 2000);
  await page.locator('main input.lr-amt').fill('30000');
  await page.locator('main input.lr-amt').press('Tab');
  await page.waitForTimeout(600);
  ok(!/Example, not saved/.test(await txt()), '4. typing an amount clears the example line');

  ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    'nothing runs off the side on a phone',
  );
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
