// Run: node tests/money-p1-test.js [screenshot folder]
// fixp1 money (Dec 31 pass bot p03, owner closing December 2026): one set of month and year numbers. Demo store,
// Wisconsin, clock Thu Dec 31 2026.
//   1. An owner draw leaves Money's income tax set-aside alone (it was taken as a write-off); managers don't see draws.
//   2. The Year-end summary has Tax year's numbers (wages with the time clock's pay, cost of goods, profit) for the
//      year picked, and its income tax block follows that year.
//   3. Where your money is: December's time clock pay counts; typed sales are "Sales", not "Shopify sales".
//   4. Free to use lists what is behind "Bills and pay due in 30 days", with staff pay today and the Jan 15 tax.
//   5. Employer payroll tax from Payroll's own figure once wages before the app are saved (not a flat 11%).
//   6. Owner pay: the next payment's IRS / state split matches the rows; the prior-year safe harbor is named.
//   7. A pay period that ends on its payday can be saved that day.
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
  const reset = () =>
    page.evaluate(async () => {
      if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
      await SSApp.facts.set('business.state', 'wisconsin');
      const S = SSApp.state();
      S.exp = (S.exp || []).filter(x => x.cat !== 'Owner draw or personal');
      SSApp.save(true);
    });
  const howTax = async () => {
    await page
      .locator('main .headhow summary')
      .first()
      .click()
      .catch(() => {});
    const t = await all('main .headhow');
    const m = t.match(/− \$([\d,]+) income tax/);
    return m ? +m[1].replace(/,/g, '') : null;
  };

  // ---------- 1. an owner draw is not a write-off ----------
  await step('1', async () => {
    await reset();
    await go('#/money', 'owner', 5000);
    const before = await howTax();
    const mgr0 = await page.evaluate(() => SSApp.daySales.thisMonth(false).then(m => m.spent));
    await go('#/week/2026-12-27', 'owner', 5000);
    const wk0 = await all('main .weektax');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp.push({ id: 'p1dr', site: S.site, date: '2026-12-30', cat: 'Owner draw or personal', amt: 1500, payee: 'Owner', status: 'ok' });
      SSApp.save(true);
    });
    await go('#/week/2026-12-27', 'owner', 5000);
    const wk1 = await all('main .weektax'),
      inc = t => (t.match(/\$([\d,.]+) income tax/) || [])[1];
    ok(inc(wk0) && inc(wk1) === inc(wk0), '1. the Weekly summary\'s income tax stays $' + inc(wk0) + ' (now $' + inc(wk1) + ')');
    // fixp12 (p28 #1): the draw has its own row on the Weekly summary, not in Left over
    ok(/Owner draws \(not a cost\) \$1,500\.00/.test(await text()), '1. the Weekly summary shows the draw on its own row');
    await go('#/week/2026-12-27', 'manager', 5000);
    ok(!/1,500/.test(await text()), '1. the manager\'s Weekly summary has no draw in it');
    await go('#/money', 'owner', 5000);
    const after = await howTax(),
      how = await all('main .headhow');
    ok(before > 0 && after === before, '1. income tax on Money stays ' + before + ' after a $1,500 draw (now ' + after + ')');
    ok(!/owner draw/.test(how), '1. "How we got this" has no draw in it (Left never had it: fixp12)');
    ok(/Owner draws this month: \$1,500\.00\. Cash you took out, not a cost/.test(await text()), '1. the month card says the draw under cash');
    await shot('p1-money-how', 'main .headhow');
    const m = await page.evaluate(() =>
      SSApp.daySales.thisMonth(false).then(m => ({ spent: m.spent, draws: m.draws })),
    );
    ok(m.draws === 1500 && m.spent === mgr0, '1. the draw is kept apart, not in Spent (fixp12): draws ' + m.draws + ', spent ' + m.spent);
    await page.evaluate(() => (SSApp.state().tier = 'manager'));
    const mg = await page.evaluate(() => SSApp.daySales.thisMonth(false).then(m => ({ spent: m.spent, draws: m.draws })));
    ok(mg.spent === mgr0 && !mg.draws, '1. a manager\'s Spent leaves the draw out: ' + mg.spent + ' (was ' + mgr0 + ')');
    await go('#/money', 'manager', 4000);
    ok(!/1,500|draw/i.test(await text('main .head')), '1. no draw on the manager\'s Money headline');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp = S.exp.filter(x => x.id !== 'p1dr');
      SSApp.save(true);
    });
  });

  // ---------- 2. Year-end summary = Tax year ----------
  await step('2', async () => {
    await reset();
    await page.evaluate(() => {
      const S = SSApp.state();
      S.taxYear = 2026;
      S.exp.push({ id: 'p1st', site: '', date: '2025-06-02', cat: 'Supplies', amt: 80, payee: 'Old shop' });
      SSApp.save(true);
    });
    await go('#/taxsum', 'owner', 6000);
    const c = await page.evaluate(() =>
      SSApp.books.compute(2026, 'all').then(c => ({ w: c.lines['26'], p: c.profit, cp: c.clockPay, cogs: c.cogs })),
    );
    const yr = await all('main .yrnums');
    const usd = n => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    ok(/Your 2026 in numbers/.test(yr), '2. "Your 2026 in numbers" card');
    ok(yr.includes('Wages (incl. time clock pay)' + usd(c.w)), '2. wages = Tax year line 26 (' + usd(c.w) + ')');
    ok(yr.includes('Profit' + usd(c.p)) || yr.includes('Loss'), '2. profit = Tax year (' + usd(c.p) + ')');
    ok(yr.includes('Cost of goods sold' + usd(c.cogs)) && /Jan 1 stock/.test(yr), '2. cost of goods with the stock values');
    ok(c.cp > 0 && (await all('main .clockpay')).includes(usd(c.cp)), '2. the time clock pay not in Expenses is named under Expenses');
    const ts = await text();
    ok(!/have no store|has no store/.test(ts), "2. 2026 picked: 2025's expense with no store is not named");
    ok(!/\(\$80\.00\)/.test(ts), "2. the 2025 expense with no store is not on 2026's summary");
    const t26 = await all('main .taxdue-box');
    ok(/2026 estimated tax/.test(t26), '2. 2026 picked: the 2026 estimated tax block');
    await shot('p1-yearend', 'main .yrnums');
    await page.evaluate(() => {
      SSApp.state().taxYear = 2025;
      SSApp.save(true);
    });
    await go('#/taxsum', 'owner', 6000);
    const t25 = await all('main .taxdue-box'),
      y25 = await all('main .yrnums');
    ok(!/Jan 15, 2027/.test(t25), '2. 2025 picked: the income tax block is not 2026\'s Jan 15, 2027 payment: ' + t25.slice(0, 120));
    ok(/Your 2025 in numbers/.test(y25), '2. the numbers card follows the year picked');
    // (the demo has two stores; sites-w29 checks a one-store owner's words: "aren't marked for <store> yet")
    ok(/1 expense \(\$80\.00\) has no store/.test(await text()), "2. 2025 picked: 2025's expense with no store is named");
    await page.evaluate(() => {
      const S = SSApp.state();
      S.taxYear = 2026;
      S.exp = S.exp.filter(x => x.id !== 'p1st');
      SSApp.save(true);
    });
  });

  // ---------- 4 + 3. Where your money is ----------
  await step('4', async () => {
    await reset();
    await page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site;
      S.cashflow = S.cashflow || {};
      S.cashflow[site] = Object.assign({}, S.cashflow[site], { bank: 14200, bankAt: '2026-12-31', bankFromMap: true, bills: [] });
      SSApp.moneymap.M().accts.push({ id: 'p1ac', t: 'Store checking', use: 'spend', bal: 14200, at: '2026-12-31' });
      SSApp.save(true);
    });
    await go('#/moneymap', 'owner', 5000);
    await go('#/moneymap', 'owner', 3000);
    await page.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true)));
    const t = await text();
    ok(/Staff pay \$[1-9]/.test(t) && /Staff pay from the time clock/.test(t), '3. December staff pay from the time clock counts');
    ok(/Shopify sales/.test(t), '3. Shopify months still say "Shopify sales"');
    const due = await all('main .cfdue');
    ok(/today · Staff pay \(with employer taxes\)/.test(due), '4. staff pay due today is listed: ' + due.slice(0, 120));
    const tx = await all('main .cftax');
    ok(/Jan 15 · Estimated income tax/.test(tx), '4. the Jan 15 estimated tax is listed: ' + tx.slice(0, 120));
    ok(/if sales match last year’s January/.test(await all('main .cfhead')), '4. the forecast uses last year\'s months and says so');
    await shot('p1-free', 'main .cfhead');
  });
  // ---------- 5. employer payroll tax from Payroll ----------
  await step('5', async () => {
    const r = await page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site,
        T = S.shifts.team[site].filter(p => p.tier !== 'owner');
      S.payroll = { settings: {}, runs: [], people: {}, est: [], estNo: [] };
      const was = SSApp.PAYROLL_TAX;
      T.forEach(p => (S.payroll.people[p.id] = { before: { 2026: 30000 } }));
      const now = SSApp.PAYROLL_TAX;
      S.payroll.people = {};
      return [was, now];
    });
    ok(r[0] === 0.11 && r[1] > 0.07 && r[1] < 0.08, '5. wages before the app past the caps: ' + r[1] + ' (was ' + r[0] + ')');
  });

  // ---------- 6. one IRS / state split ----------
  await step('6', async () => {
    await reset();
    await page.evaluate(() => {
      const S = SSApp.state();
      S.payroll = { settings: {}, runs: [], people: {}, estNo: [] };
      S.payroll.est = [
        { id: 'q1f', y: 2026, q: 'Q1', to: 'fed', amt: 2800, date: '2026-04-10', at: '2026-04-10T10:00:00Z' },
        { id: 'q1w', y: 2026, q: 'Q1', to: 'wi', amt: 100, date: '2026-04-10', at: '2026-04-10T10:00:01Z' },
      ];
      SSApp.save(true);
    });
    await go('#/ownerpay', 'owner', 5000);
    const t = await text();
    const top = t.match(/Jan 15: IRS about \$([\d,]+) · Wisconsin about \$([\d,]+)/),
      row = t.match(/Apr 15 Short \$([\d,]+) \(IRS about \$([\d,]+) · Wisconsin about \$([\d,]+)\)/),
      n = s => +String(s).replace(/,/g, '');
    const q4 = await page.evaluate(() => SSApp.books.incSplit(3515));
    ok(!!top && !!row, '6. both the top split and the Apr 15 row: ' + (top || [''])[0] + ' | ' + (row || [''])[0] + (top && row ? '' : t.slice(t.indexOf('Quarterly'), t.indexOf('Quarterly') + 1500)));
    if (top && row) {
      // fixp13 (p28): Jan 15's figure is its own share only ("if the earlier ones were paid"), so Apr 15's short part
      // is not in it: the rate's shares (Apr 15's short row keeps its own split, mostly Wisconsin)
      ok(!!q4 && Math.abs(n(top[1]) - q4.fed) <= 1 && Math.abs(n(top[2]) - q4.st) <= 1, '6. Jan 15 alone goes by the rate (' + top[0] + ' vs ' + (q4 && q4.fed) + ' / ' + (q4 && q4.st) + ')');
      ok(/the same shares as your rate/.test(t) && n(row[3]) > n(row[2]), '6. said how it is split; the short row keeps its own');
    }
    ok(!!q4, '6. the state split is known');
    ok(/whole 2025 tax/.test(t) && (await page.locator('main a[href="https://www.irs.gov/instructions/i2210"]').count()) > 0, '6. prior-year safe harbor next to "short", with the IRS Form 2210 link');
    await shot('p1-ownerpay', 'main .esttable');
  });

  // ---------- 7. save a pay run on payday ----------
  await step('7', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site;
      S.pay = S.pay || {};
      S.pay.period = { freq: 'semimonthly', anchor: '2026-11-01', lag: 0, at: '2026-11-01', ok: true };
      delete S.payPer;
      S.payroll = { settings: { provider: 'gusto', picked: true }, runs: [], people: {}, est: [], estNo: [] };
      const T = S.shifts.team[site].filter(x => x.tier !== 'owner');
      S.shifts.punches[site] = [{ id: 'p1a', pid: T[0].id, who: T[0].n, in: '2026-12-21T09:00:00', out: '2026-12-21T17:00:00', brk: 0 }];
      SSApp.save(true);
    });
    await go('#/payroll/per.2026-12-16', 'owner', 4000);
    const t = await text();
    ok(/ends today, its payday/.test(t) && !/is not over yet/.test(t), '7. "ends today, its payday", not "not over yet"');
    const b = page.locator('main button:has-text("Save this pay run")');
    ok((await b.count()) === 1 && !(await b.isDisabled()), '7. Save this pay run can be tapped on payday');
  });

  // ---------- 3. typed sales ----------
  await step('3', async () => {
    page = await open(new Date(2026, 11, 31, 10)); // a fresh page: Where your money is keeps the year's months it read
    await page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site;
      S.cashflow = S.cashflow || {};
      S.cashflow[site] = S.cashflow[site] || {};
      S.setup[site] = Object.assign({}, S.setup[site], { pos: 'none', quick: { done: true } });
      S.cashflow[site].days = { '2026-12-02': { total: 1055, tax: 55 }, '2026-12-03': { total: 1055, tax: 55 } };
      SSApp.save(true);
    });
    await go('#/moneymap', 'owner', 5000);
    const t = await text();
    const came = t.slice(t.indexOf('Came in'), t.indexOf('Came in') + 200);
    ok(/Sales \$2,000/.test(came) && !/Shopify sales/.test(t), '3. typed sales are "Sales": ' + came.slice(0, 80));
  });

  if (errs.length) ok(false, 'page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
