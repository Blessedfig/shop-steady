// Run: node tests/seams196-test.js
// Where separately built fixes meet (Dec 24 2026):
//   1. Days typed and a month total typed for one month: whichever the owner picks counts, for sales and for sales tax,
//      never both.
//   2. A new person who waited for the owner's OK is refused if someone took that name in the meantime.
//   3. Customer pickup says what is still owed with tax to come, and takes no more from someone who paid in full.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.webmanifest': 'application/json',
};
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-24T15:00:00'));
  await c.route('https://shop.test/**', r => {
    let f = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({
      status: 200,
      body: fs.readFileSync(f),
      contentType: types[path.extname(f)] || 'application/octet-stream',
    });
  });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(),
    errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && SSApp.allLoaded() && SSApp.books && SSApp.daySales && SSApp.state().shifts,
    null,
    { timeout: 30000 },
  );

  // ---------- 1. days or the month total, never both ----------
  const r = await page.evaluate(async () => {
    const S = SSApp.state(),
      B = SSApp.books,
      site = S.site;
    S.tier = 'owner';
    S.setup[site] = Object.assign({}, S.setup[site], { pos: 'none', quick: { done: true } }); // no Shopify: sales are typed
    Object.values(S.cashflow || {}).forEach(x => (x.days = {}));
    S.cashflow = S.cashflow || {};
    S.cashflow[site] = Object.assign({}, S.cashflow[site], {
      days: {
        '2026-12-01': { total: 105.5, refunds: 0, tax: 5.5 },
        '2026-12-02': { total: 105.5, refunds: 0, tax: 5.5 },
      },
    });
    const read = async wins => {
      const Y = await B.DB.year(2026);
      Y.salesTypedBy = { [site]: { '2026-12': 1000 } };
      Y.taxTypedBy = { [site]: { '2026-12': 55 } };
      Y.monthWins = { [site + '|2026-12']: wins };
      await B.DB.saveYear(2026, Y);
      const m = (await B.compute(2026, 'all')).months.find(x => x.k === '2026-12');
      return {
        typedDays: SSApp.daySales.typed('2026-12-01', '2026-12-32', site).length,
        sales: m.sales,
        synced: m.synced,
        held: SSApp.daySales.salesTaxHeld().total,
      };
    };
    return { days: await read(false), month: await read(true) };
  });
  ok(r.days.typedDays === 2, 'the two typed days are there');
  ok(
    r.days.sales === 200 && r.days.held === 11,
    'days count: $200 of sales, $11 of sales tax ' + JSON.stringify(r.days),
  );
  ok(
    r.month.sales === 1000 && r.month.held === 55,
    'month total counts: $1,000 and $55, the days are not added on top ' + JSON.stringify(r.month),
  );

  // ---------- 2. a name taken while the add waited ----------
  await page.evaluate(() => {
    const S = SSApp.state(),
      T = S.shifts.team[S.site];
    T.push({ id: 'first', n: 'Riley', tier: 'staff' });
    S.pay = S.pay || {};
    S.pay.teamOK = {
      [S.site]: [
        {
          id: 'ask',
          kind: 'add',
          np: { id: 'second', n: 'Riley', tier: 'staff' },
          rate: 30,
          em: '',
          t: 'Add Riley?',
          by: 'A manager',
          at: new Date().toISOString(),
        },
      ],
    };
    SSApp.save(true);
    location.hash = '#/asked';
    SSApp.route();
  });
  await page.locator('main .teamok button', { hasText: 'OK it' }).click();
  await page.waitForTimeout(400);
  const team = await page.evaluate(() => ({
    n: SSApp.state().shifts.team[SSApp.state().site].filter(p => p.n === 'Riley').length,
    done: SSApp.state().pay.teamOK[SSApp.state().site][0].done || null,
  }));
  ok(team.n === 1 && !team.done, 'a second Riley is not added, and the ask is still waiting');

  // ---------- 3. what to collect ----------
  const due = await page.evaluate(() => {
    const P = SSApp.peopleData(),
      was = P.margin.taxPct,
      f = SSApp.pickupDue,
      out = {};
    P.margin.taxPct = 5.5;
    out.part = f({ price: 64, paid: 0 });
    out.full = f({ price: 64, paid: 64 });
    out.withTax = f({ price: 64, paid: 67.52 });
    out.over = f({ price: 64, paid: 70 });
    P.margin.taxPct = 0;
    out.none = f({ price: 64, paid: 0 });
    P.margin.taxPct = was;
    return out;
  });
  ok(
    due.part.collect === 'Collect $67.52 (tax included)' && /\$64\.00 plus \$3\.52 tax/.test(due.part.note),
    'a $64 part: ' + due.part.collect + ', ' + due.part.note,
  );
  ok(
    due.full.collect === 'Collect $0.00' && due.withTax.collect === 'Collect $0.00' && !/refund/.test(due.withTax.note),
    'paid in full, tax included or not: nothing to collect, nothing to refund',
  );
  ok(/refund \$6\.00/.test(due.over.note), 'really overpaid still says so');
  ok(due.none.collect === 'Collect $64.00' && !/tax/.test(due.none.note), 'no sales tax: no word of it');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
