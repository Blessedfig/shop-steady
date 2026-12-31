// Run: node tests/money-w40-test.js [screenshot folder]
// fixw40 money (Dec 31 bots r01, r04): money screens hold still. Demo store, Wisconsin, clock Thu Dec 31 2026.
//   1. (r04) Monthly dates stay on their day: Jan 31 -> Feb 28 -> Mar 31 (A.addMonths), in the cash forecast too.
//   2. (r04) Money's sales tax schedule buttons sit behind "Change", and every change says so with Undo.
//   3. (r01, r04) Today's sales shows no "null" (paperLine() went straight into append).
//   4. (r04) "You can pay every bill" says what it is based on, and how long the bank balance lasts.
//   5. (r01) Big payments coming lists the sales tax collected and the scheduled staff pay, whatever their size.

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
  const errs = [];
  const open = async when => {
    const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url());
      let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (f.endsWith('/')) f += 'index.html';
      f = path.join(ROOT, f);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({
        status: 200,
        body: fs.readFileSync(f),
        contentType: types[path.extname(f)] || 'application/octet-stream',
      });
    });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(e.message));
    page.on('dialog', d => d.accept());
    await page.clock.install({ time: when });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(
      () =>
        window.SSApp &&
        SSApp.allLoaded &&
        SSApp.allLoaded() &&
        SSApp.daySales &&
        SSApp.books &&
        window.SSShifts &&
        SSApp.payroll,
      null,
      { timeout: 60000 },
    );
    await page.evaluate(() => SSShifts.ensure());
    return page;
  };
  let page = await open(new Date(2026, 11, 31, 10));
  const go = async (hash, tier, wait) => {
    await page.evaluate(
      ([hs, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(wait || 1500);
  };
  const text = async s =>
    flat(
      await page
        .locator(s || 'main')
        .first()
        .innerText()
        .catch(() => ''),
    );
  const all = async s =>
    flat(
      await page
        .locator(s)
        .first()
        .textContent()
        .catch(() => ''),
    );
  const shot = async (n, sel) => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    if (sel)
      await page
        .locator(sel)
        .first()
        .screenshot({ path: path.join(OUT, n + '.png') })
        .catch(() => {});
    else await page.screenshot({ path: path.join(OUT, n + '.png') });
  };
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const toastT = () =>
    page.evaluate(() => [...document.querySelectorAll('#toasttray .toast, .toast')].map(t => t.innerText).join(' | '));
  const reset = () =>
    page.evaluate(async () => {
      if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
      await SSApp.facts.set('business.state', 'wisconsin');
      await SSApp.facts.set('business.year_started', 2026);
      SSApp.setStoreTax(5.5);
      const S = SSApp.state(),
        site = S.site;
      S.setup[site] = Object.assign({}, S.setup[site], { pos: 'none', quick: { done: true } });
      S.exp = [];
      S.cashflow = S.cashflow || {};
      S.cashflow[site] = { days: { '2026-11-20': { total: 105.5, tax: 5.5 } }, accounts: [], bills: [], demoSeeded: true };
      S.tax = Object.assign({}, S.tax, { filed: {}, opened: '2026-11-01' });
      S.payroll = { settings: {}, runs: [], people: {}, est: [], estNo: [] };
      S.duties = S.duties || {};
      S.duties[site] = { a: { salesTax: 'quarter' }, stPaid: [], stAsked: true, taxBefore: 'no' };
      const own = (S.shifts.team[site] || []).filter(p => p.tier === 'owner');
      S.shifts.team[site] = own.concat([{ id: 'w40s', n: 'Sam', tier: 'staff' }]);
      S.pay = { people: { w40s: { rate: 15 } } };
      S.shifts.punches[site] = [];
      S.shifts.sched[site] = [];
      SSApp.save(true);
    });
  const cf = o =>
    page.evaluate(o => {
      const S = SSApp.state();
      Object.assign(S.cashflow[S.site], o);
      SSApp.save(true);
    }, o);

  // ---------- 1. monthly dates keep their day ----------
  await step('1', async () => {
    const r = await page.evaluate(() => [
      SSApp.addMonths('2027-01-31', 1),
      SSApp.addMonths('2027-02-28', 1, 31),
      SSApp.addMonths('2028-01-29', 1),
      SSApp.addMonths('2027-01-30', 1),
      SSApp.addMonths('2026-12-31', 2),
      SSApp.addMonths('2028-02-29', 12),
      SSApp.addMonths('2026-11-30', 3),
    ]);
    ok(
      r.join() === '2027-02-28,2027-03-31,2028-02-29,2027-02-28,2027-02-28,2029-02-28,2027-02-28',
      '1. addMonths keeps the day or the last day: ' + r.join(),
    );
    await reset();
    for (const day of [29, 30, 31]) {
      await cf({ bills: [{ id: 'r', t: 'Rent', amt: 1850, every: 'month', next: '2027-01-' + day }] });
      const d = await page.evaluate(() => SSApp.billDates('2026-12-31', '2027-04-01').map(x => x.d));
      ok(
        d.join() === ['2027-01-' + day, '2027-02-28', '2027-03-' + day].join(),
        '1. rent due Jan ' + day + ': ' + d.join(),
      );
    }
    const q = await page.evaluate(() => {
      const S = SSApp.state();
      S.cashflow[S.site].bills = [{ id: 'q', t: 'Insurance', amt: 900, every: 'quarter', next: '2026-11-30' }];
      return SSApp.billDates('2026-11-01', '2027-09-01').map(x => x.d);
    });
    ok(q.join() === '2026-11-30,2027-02-28,2027-05-30,2027-08-30', '1. a quarterly bill on the 30th: ' + q.join());
  });

  // ---------- 2. schedule buttons behind Change, every change with Undo ----------
  await step('2', async () => {
    await reset();
    await page.evaluate(() => {
      const S = SSApp.state();
      delete S.duties[S.site].a.salesTax;
      delete S.duties[S.site].stGuess;
      SSApp.save(true);
    });
    await go('#/money', 'owner', 4000);
    const ask = page.locator('main .setaside .stfreqask');
    ok((await ask.count()) === 1, '2. the schedule question is there');
    ok(
      (await ask.locator('button.btn:visible').count()) === 0 &&
        (await ask.locator('button.stfreqchange:visible').count()) === 1,
      '2. no schedule buttons until "Change ›"',
    );
    await shot('2-ask', 'main .setaside .stfreqask');
    await ask.locator('button.stfreqchange').click();
    ok((await ask.locator('button.btn:visible', { hasText: 'Quarterly' }).count()) === 1, '2. Change shows them');
    await ask.locator('button.btn', { hasText: 'Quarterly' }).click();
    await page.waitForTimeout(800);
    const f = () => page.evaluate(() => ((SSApp.state().duties[SSApp.state().site] || {}).a || {}).salesTax || null);
    ok((await f()) === 'quarter' && /Saved: you file sales tax every quarter\./.test(await toastT()), '2. saved, with a message: ' + (await toastT()));
    await page.locator('#toasttray .toast button', { hasText: 'Undo' }).click();
    await page.waitForTimeout(1200);
    ok((await f()) === null && (await page.locator('main .setaside .stfreqask').count()) === 1, '2. Undo puts it back to not picked');
    // picked: one line, the dropdown behind Change
    await page.evaluate(() => {
      const S = SSApp.state();
      S.duties[S.site].a.salesTax = 'quarter';
      SSApp.save(true);
    });
    await go('#/money', 'owner', 4000);
    const now = page.locator('main .setaside .stfreqnow');
    ok(/^You file sales tax every quarter\. Change$/.test(flat(await now.innerText())), '2. "' + flat(await now.innerText()) + '"');
    ok((await now.locator('select:visible').count()) === 0, '2. the dropdown waits behind Change');
    await now.locator('button.stfreqchange').click();
    await now.locator('select').selectOption('month');
    await page.waitForTimeout(800);
    ok((await f()) === 'month' && /every month/.test(await toastT()), '2. a dropdown change says so too');
    await page.locator('#toasttray .toast button', { hasText: 'Undo' }).click();
    await page.waitForTimeout(800);
    ok((await f()) === 'quarter', '2. and Undo puts quarterly back');
  });

  // ---------- 3. no "null" on Today's sales ----------
  await step('3', async () => {
    await reset();
    for (const hs of ['#/sales', '#/sales/2026-12-27']) {
      await go(hs, 'owner', 2500);
      const t = await text();
      ok(/Sales for one day/.test(t) && !/\bnull\b/.test(t), '3. ' + hs + ' shows no "null"');
    }
  });

  // ---------- 4, 5. the forecast says what it is based on; big payments ----------
  await step('4', async () => {
    await reset();
    await cf({
      bank: 12000,
      sales: '0',
      payroll: '0',
      restockPct: '50',
      bills: [{ id: 'r', t: 'Rent', amt: 1850, every: 'month', next: '2027-01-31' }],
    });
    await go('#/cashflow', 'owner', 3000);
    const big = await all('main .cfbig');
    ok(/You can pay every bill for the next 90 days, based only on what you've entered \(rent\)\./.test(big), '4. "' + big + '"');
    const rw = await all('main .cfrunway');
    ok(/^At about \$[\d,]+ a month going out, your \$12,000 lasts about \d+ months\.$/.test(rw), '4. "' + rw + '"');
    await shot('4-cashflow', 'main .cfhead');
    const ev = await all('main .cfevents');
    ok(/Feb 28, 2027 · Rent/.test(ev) && !/Mar 3, 2027/.test(ev), '4. February rent is in Big payments');
  });
  await step('5', async () => {
    await reset();
    await page.evaluate(() => {
      const S = SSApp.state();
      S.shifts.sched[S.site] = [{ id: 'w40a', date: '2027-01-08', who: 'Sam', start: '10:00', end: '14:00' }];
      SSApp.save(true);
    });
    await cf({ bank: 12000, sales: '0', restockPct: '50', bills: [{ id: 'r', t: 'Rent', amt: 1850, every: 'month', next: '2027-01-31' }] });
    await go('#/cashflow', 'owner', 3000);
    const ev = await all('main .cfevents');
    ok(/Sales tax, Q4 2026[^$]*\$6/.test(ev), '5. the Q4 sales tax collected is listed: ' + ev.slice(0, 200));
    ok(/Payroll/.test(ev), '5. the scheduled staff pay is listed');
    const big = await all('main .cfbig');
    ok(!/based only/.test(big) || /staff pay/.test(big), '5. staff pay counts as entered: "' + big + '"');
  });

  if (errs.length) ok(false, 'page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
