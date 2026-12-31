// Run: node tests/money-w39-test.js [screenshot folder]
// fixw39 money (anchor 27): one set of money numbers. Demo store, Wisconsin, no register sync, clock Mon Dec 28 2026.
//   1. (a07) Money's staff pay for days in a cut week counts those days' punches, as Payroll does (no share of the week).
//   2. (a03) The Weekly set-aside has the payroll tax (tips too) in its figure, as Money's "Move $X to taxes" adds it.
//   3. (a03) Money's fold names Free to spend as cash (rent in full), not "rent as the week's share".
//   4. (a04) Last week's Free to spend says money paid after the week ended ("You also paid $2,200 rent on Dec 28").
//   5. (a01) "You also owe $850 (..., due Jan 27)" sits under Free to spend on the Weekly summary.
//   6. (a04) A $0 rough income tax figure says why, never "Too high".
//   7. (a06) Expenses with no store: Money's line has "See them and choose ›".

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
  let page = await open(new Date(2026, 11, 28, 19));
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

  // A store with no register sync, opened `op`, sales typed for the given days; Sam and Kayla hourly.
  const reset = (op, days, st) =>
    page.evaluate(
      async ([op, ds, st]) => {
        if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
        await SSApp.facts.set('business.state', st || 'wisconsin');
        await SSApp.facts.set('business.year_started', 2026);
        SSApp.setStoreTax(5.5);
        const S = SSApp.state(),
          site = S.site;
        S.setup[site] = Object.assign({}, S.setup[site], { pos: 'none', quick: { done: true } });
        S.exp = [];
        S.cashflow = S.cashflow || {};
        S.cashflow[site] = Object.assign(S.cashflow[site] || {}, { days: {}, accounts: [], demoSeeded: true });
        S.tax = Object.assign({}, S.tax, { filed: {}, opened: op });
        S.payroll = { settings: {}, runs: [], people: {}, est: [], estNo: [] };
        S.duties = S.duties || {};
        S.duties[site] = { a: { salesTax: 'quarter' }, stPaid: [], stAsked: true, taxBefore: 'no' };
        const own = (S.shifts.team[site] || []).filter(p => p.tier === 'owner');
        S.shifts.team[site] = own.concat([
          { id: 'w39s', n: 'Sam', tier: 'staff' },
          { id: 'w39k', n: 'Kayla', tier: 'staff' },
        ]);
        S.pay = { people: { w39s: { rate: 15 }, w39k: { rate: 12.5 } } };
        S.shifts.punches[site] = [];
        S.shifts.sched[site] = [];
        S.shifts.away = S.shifts.away || {};
        S.shifts.away[site] = [];
        S.shifts.closed = {};
        const d = S.cashflow[site].days;
        ds.forEach(k => (d[k] = { total: 1055, tax: 55, cash: 400, card: 655 }));
        SSApp.save(true);
      },
      [op, days, st],
    );
  const dec = (a, z) => Array.from({ length: z - a + 1 }, (_, i) => '2026-12-' + String(a + i).padStart(2, '0'));
  const money = async () => {
    await go('#/money', 'owner', 1500);
    await page
      .waitForFunction(
        () => /income tax/.test((document.querySelector('main .head .biglabel') || {}).textContent || ''),
        null,
        { timeout: 20000 },
      )
      .catch(() => {});
    await page.waitForTimeout(1200);
  };
  const ex = (id, date, cat, amt, more) => Object.assign({ id, date, cat, amt, payee: cat }, more || {});
  const addEx = l =>
    page.evaluate(l => {
      const S = SSApp.state();
      l.forEach(x => S.exp.push(Object.assign({ site: S.site }, x)));
      SSApp.save(true);
    }, l);

  const num = s2 => +String(s2).replace(/[$,]/g, '');
  const T = () => page.evaluate(() => SSApp.PAYROLL_TAX);
  const punch = (id, who, pid, d, a, z) =>
    page.evaluate(
      ([id, who, pid, d, a, z]) => {
        const S = SSApp.state(),
          [y, m, dd] = d.split('-').map(Number);
        S.shifts.punches[S.site].push({
          id,
          pid,
          who,
          in: new Date(y, m - 1, dd, a).toISOString(),
          out: new Date(y, m - 1, dd, z).toISOString(),
          brk: 0,
          via: 'phone',
        });
        SSApp.save(true);
      },
      [id, who, pid, d, a, z],
    );

  // ---------- 1. a cut week counts its own days ----------
  await step('1', async () => {
    await reset('2026-12-01', dec(1, 27));
    await page.evaluate(() => {
      const S = SSApp.state();
      S.pay.period = { freq: 'semimonthly', anchor: '2026-01-01', lag: 5, ok: true };
      SSApp.save(true);
    });
    // Dec 13-19 week: 9 h on Mon Dec 14 (Dec 1-15 run), 4 h on Wed Dec 16 (Dec 16-31 run); more on Dec 22
    await punch('p1', 'Sam', 'w39s', '2026-12-14', 8, 17);
    await punch('p2', 'Sam', 'w39s', '2026-12-16', 10, 14);
    await punch('p3', 'Kayla', 'w39k', '2026-12-22', 9, 15);
    const r = await page.evaluate(() => {
      const T = SSApp.PAYROLL_TAX;
      return {
        part: SSApp.daySales.monthPay('2026-12-16', '2026-12-28').cost / (1 + T),
        all: SSApp.laborDetail('2026-12-01', '2026-12-28').cost / (1 + T),
      };
    });
    ok(
      Math.abs(r.part - (4 * 15 + 6 * 12.5)) < 0.01,
      "1. Dec 16-28 pay is only those days' punches: " + r.part.toFixed(2) + ' (want 135.00)',
    );
    ok(
      Math.abs(r.all - (13 * 15 + 6 * 12.5)) < 0.01,
      '1. Dec 1-28 counts every punch once: ' + r.all.toFixed(2) + ' (want 270.00)',
    );
    await go('#/payroll/2026-12-16', 'owner', 3000);
    const g = (await all('main')).match(/Gross pay: (\$[\d,.]+)/);
    ok(
      !!g && Math.abs(num(g[1]) - r.part) < 0.01,
      '1. Payroll Dec 16-31 gross ' + (g ? g[1] : '?') + " = Money's " + r.part.toFixed(2),
    );
  });

  // ---------- 2, 3. one set-aside with payroll tax and tips; Free to spend is cash ----------
  await step('2', async () => {
    await reset('2026-12-27', ['2026-12-27']);
    await page.evaluate(() => {
      const S = SSApp.state();
      S.cashflow[S.site].days['2026-12-27'].tips = 95;
      SSApp.save(true);
    });
    await punch('p4', 'Sam', 'w39s', '2026-12-27', 9, 17);
    await addEx([ex('r39', '2026-12-27', 'Rent or mortgage', 1800, { payee: 'Landlord' })]);
    const pt = await T();
    await go('#/week/2026-12-27', 'owner', 4000);
    const wt = await all('main .weektax');
    const tot = num((wt.match(/^Set aside about (\$[\d,.]+) for this week/) || [])[1] || 'x'),
      st = num((wt.match(/: (\$[\d,.]+) sales tax collected/) || [])[1] || 'x'),
      pr = num((wt.match(/Plus payroll taxes: about (\$[\d,.]+) on this week's pay and tips/) || [])[1] || 'x');
    const want = Math.round((8 * 15 * pt + 95 * pt) * 100) / 100;
    ok(Math.abs(pr - want) < 0.02, '2. payroll tax with tips ' + pr + ' (want ' + want + ')');
    ok(Math.abs(tot - (st + pr)) < 0.02 && !/already taken off/.test(wt), '2. the figure has it in: "' + wt + '"');
    await shot('2-week', 'main .card');
    await money();
    // 6. (a04) Money's $0 income tax line says why and offers nothing that "goes down"
    const sa = await all('main .setaside');
    ok(
      /Put aside \$0 for income tax by Jan 15\. \$0: your costs so far, rent included, are more than your sales\./.test(
        sa,
      ) &&
        !/Goes down when/.test(sa) &&
        !/Too high/.test(sa),
      '6. Money: "' + (sa.match(/Put aside \$0 for income tax[^.]*\.[^.]*\./) || [sa.slice(0, 200)])[0] + '"',
    );
    const mp = num((sa.match(/Put aside (\$[\d,]+) for payroll taxes/) || [])[1] || 'x');
    ok(mp === Math.round(pr), "2. Money's payroll tax " + mp + ' = the weekly ' + pr);
    const mv = await all('main .samove');
    if (mv)
      ok(
        Math.round(num((mv.match(/\$[\d,.]+/) || [''])[0])) === Math.round(tot),
        '2. Money "' + mv + '" = weekly ' + tot,
      );
    const hw = await all('main .headwk');
    ok(!/^Free to spend/.test(hw) || /\(cash: rent in full on the day paid\)/.test(hw), '3. Money fold: "' + hw + '"');
    ok(/^Free to spend/.test(hw), '3. the fold has Free to spend');
  });

  // ---------- 4, 5. paid after the week ended; bills due later ----------
  await step('4', async () => {
    await reset('2026-12-01', dec(1, 26));
    await addEx([ex('r39b', '2026-12-28', 'Rent or mortgage', 2200, { payee: 'Landlord', covers: '2027-01' })]);
    await page.evaluate(() => {
      const S = SSApp.state();
      S.cashflow[S.site].accounts = [
        { id: 'bf', kind: 'vendor', name: 'Buckeye Fiber Supply', balance: 850, due: '2027-01-27' },
      ];
      SSApp.save(true);
    });
    await go('#/week/2026-12-20', 'owner', 4000);
    const f = await all('main .weekfree');
    ok(
      /You also paid \$2,200 rent on Dec 28 after this week ended\./.test(f),
      '4. "' + (await all('main .weeksince')) + '"',
    );
    await shot('4-week', 'main .weekfree');
    ok(
      /You also owe \$850 \(Buckeye Fiber Supply, due Jan 27\)\./.test(f),
      '5. also owe under Free to spend: "' + (await all('main .weekfree .alsoowe')) + '"',
    );
  });

  // ---------- 6. $0 rough income tax says why ----------
  await step('6', async () => {
    const r = await page.evaluate(() => [
      SSApp.books.roughSay({ rough: 0, roughLoss: true, date: '2027-01-15' }),
      SSApp.books.roughSay({ rough: 0, roughLoss: false, date: '2027-01-15' }),
      SSApp.books.roughSay({ rough: 120, date: '2027-01-15' }),
    ]);
    ok(
      /^Rough, from sales minus logged costs: \$0 by Jan 15, 2027\. Your costs so far, rent included, are more than your sales\.$/.test(
        r[0],
      ),
      '6. "' + r[0] + '"',
    );
    ok(!/Too high/.test(r[0] + r[1]) && /covers it/.test(r[1]), '6. "' + r[1] + '"');
    ok(/Too high while supplier costs are missing\.$/.test(r[2]), '6. a real figure keeps its warning: "' + r[2] + '"');
  });

  // ---------- 7. no-store expenses have a list to sort ----------
  await step('7', async () => {
    await reset('2026-12-01', dec(1, 27));
    await addEx([
      ex('s1', '2026-12-10', 'Supplies', 62, { site: '' }),
      ex('s2', '2026-12-11', 'Supplies', 62, { site: '' }),
      ex('s3', '2026-12-12', 'Supplies', 62, { site: 'gone' }),
    ]);
    await money();
    await page.waitForTimeout(1500);
    const t = await all('main .stray-exp');
    ok(
      /^3 expenses \(\$186\.00\) have no store/.test(t) &&
        (await page.locator('main .stray-exp button.linkbtn:visible').count()) === 1,
      '7. "' + t.slice(0, 120) + '"',
    );
  });

  if (errs.length) ok(false, 'page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
