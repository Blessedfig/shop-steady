// Run: node tests/money-w36-test.js [screenshot folder]
// fixw36 money (anchor 24): one honest money headline. Demo store, Wisconsin, no register sync, Mon Dec 28 2026.
//   1. (a02) No rent or payroll logged this month while earlier months had them: "Not counting rent or payroll yet
//      (usually about $6,700 a month: rent $2,500, payroll $4,200)" next to Money's figure.
//   2. (a04) January rent paid now: "+ $2,400 paid now for January" under Spent.
//   3. (a04) Cash forecast payroll from the schedule counts only its pay period, and opens "Sam 6 h worked … + Sam 16 h × $15.00
//      + … employer taxes"; before rent and stock share are answered the chart is grey ("Not a forecast yet"); rent in
//      Expenses fills the rent question by itself.
//   4. (a01, a03) Weekly: the later-bills line says it is later bills; one rule sentence; rent sentences agree.
//   5. (a05) Weekly Labor row and Today's labor open Timesheets on that week; Today's estimate line names the margin.
//   6. (a07) Employer tax lines rounded first, then added.
//   7. (a07) Expenses: no category picked for you; the last picked comes back. A store-less December expense is not
//      under November's spending.
//   8. (a04) Money tiles: four first, the rest under "More (N)".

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
const flat = x => String(x || '').replace(/\s+/g, ' ').trim();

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
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(e.message));
    page.on('dialog', d => d.accept());
    await page.clock.install({ time: when });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(
      () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales && SSApp.books && window.SSShifts && SSApp.payroll,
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
  const text = async s => flat(await page.locator(s || 'main').first().innerText().catch(() => ''));
  const all = async s => flat(await page.locator(s).first().textContent().catch(() => ''));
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
  const toastT = () => page.evaluate(() => [...document.querySelectorAll('#toasttray .toast, .toast')].map(t => t.innerText).join(' | '));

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
          { id: 'w36s', n: 'Sam', tier: 'staff' },
          { id: 'w36k', n: 'Kayla', tier: 'staff' },
        ]);
        S.pay = { people: { w36s: { rate: 15 }, w36k: { rate: 12.5 } } };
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
    await page.waitForFunction(() => /income tax/.test((document.querySelector('main .head .biglabel') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1200);
  };
  const ex = (id, date, cat, amt, more) => Object.assign({ id, date, cat, amt, payee: cat }, more || {});
  const addEx = l =>
    page.evaluate(l => {
      const S = SSApp.state();
      l.forEach(x => S.exp.push(Object.assign({ site: S.site }, x)));
      SSApp.save(true);
    }, l);

  // ---------- 1. not counting rent or payroll yet ----------
  await step('1', async () => {
    await reset('2026-09-01', dec(1, 27));
    await page.evaluate(() => {
      SSApp.state().pay = { people: {} };
      SSApp.save(true);
    });
    await addEx(['09', '10', '11'].flatMap(m => [ex('r' + m, '2026-' + m + '-01', 'Rent or mortgage', 2500), ex('p' + m, '2026-' + m + '-15', 'Payroll', 4200)]));
    await money();
    const u = await text('main .head .usualcost');
    ok(u === 'Not counting rent or payroll yet (usually about $6,700 a month: rent $2,500, payroll $4,200). Add them in Expenses ›', '1. next to the figure: "' + u + '"');
    const pos = await page.evaluate(() => {
      const a = document.querySelector('main .head .biglabel'),
        b2 = document.querySelector('main .head .usualcost');
      return !!(a && b2 && a.compareDocumentPosition(b2) & Node.DOCUMENT_POSITION_FOLLOWING) && document.querySelectorAll('main .head .bignum').length === 1;
    });
    ok(pos, '1. under the one figure (still one headline)');
    await shot('1-usual', 'main .head');
    // December's rent logged: only payroll is said
    await addEx([ex('r12', '2026-12-01', 'Rent or mortgage', 2500)]);
    await money();
    const u2 = await text('main .head .usualcost');
    ok(u2 === 'Not counting payroll yet (usually about $4,200 a month). Add them in Expenses ›', '1. rent logged: "' + u2 + '"');
  });

  // ---------- 2. paid now for January ----------
  await step('2', async () => {
    await addEx([ex('rj', '2026-12-27', 'Rent or mortgage', 2400, { covers: '2027-01' })]);
    await money();
    const sp = await page.evaluate(() => {
      const s = [...document.querySelectorAll('main .thismonth .stat')].find(x => /^Spent/.test(x.textContent));
      return s ? s.innerText.replace(/\s+/g, ' ') : '';
    });
    ok(/^Spent: \$[\d,.]+ \+ \$2,400 paid now for January$/.test(sp), '2. under Spent: "' + sp + '"');
    await shot('2-spent', 'main .thismonth');
  });

  // ---------- 3. cash forecast ----------
  await step('3', async () => {
    await reset('2026-11-01', dec(1, 27));
    await page.evaluate(() => {
      const S = SSApp.state(),
        c = S.cashflow[S.site];
      Object.assign(c, { bank: 9000, bills: [], payEvery: '2weeks' });
      delete c.restockPct;
      delete c.payroll;
      delete c.noRent;
      S.exp.push({ id: 'cfr', site: S.site, date: '2026-12-01', cat: 'Rent or mortgage', amt: 1800, payee: 'Landlord' });
      const sh = (date, a, z) => ({ id: 'sc' + date, date, who: 'Sam', start: a, end: z });
      S.shifts.sched[S.site] = [sh('2026-12-29', '09:00', '17:00'), sh('2026-12-30', '09:00', '17:00')];
      S.shifts.punches[S.site].push({ id: 'cfp', pid: 'w36s', who: 'Sam', in: new Date(2026, 11, 27, 10).toISOString(), out: new Date(2026, 11, 27, 16).toISOString(), brk: 0, via: 'phone' });
      SSApp.save(true);
    });
    await go('#/cashflow', 'owner', 3500);
    const auto = await text('main .cfrentauto');
    ok(/^Rent: \$1,800 a month, from Expenses, next due Jan 1, 2027\. Wrong\? Remove it under the bills below and add your own\.$/.test(auto), '3. rent filled from Expenses: "' + auto + '"');
    const grey = await page.evaluate(() => {
      const c = document.querySelector('main .cfnot');
      return c ? c.querySelector('h2').textContent : '';
    });
    ok(grey === 'Not a forecast yet: 1 answer missing', '3. grey chart until the stock share is answered: "' + grey + '"');
    await shot('3-grey', 'main .cfnot');
    const pay = await page.evaluate(() => {
      const li = [...document.querySelectorAll('main .cfevents li')].find(l => /Payroll/.test(l.textContent));
      return li ? { t: li.innerText.replace(/\s+/g, ' '), how: (li.querySelector('details p') || {}).textContent || '', tax: SSApp.PAYROLL_TAX, h6: SSApp.fmtHrs(360), h16: SSApp.fmtHrs(960) } : null;
    });
    await page.evaluate(() => document.querySelectorAll('main .cfevents details').forEach(d => (d.open = true)));
    await shot('3-pay', 'main .cfevents');
    const want = pay ? Math.round(330 * (1 + pay.tax)) : -1;
    ok(!!pay && pay.t.startsWith('Dec 31, 2026 · Payroll ›') && pay.t.endsWith('$' + want.toLocaleString()), '3. payroll counts only this pay period (' + want + '): "' + (pay && pay.t) + '"');
    ok(!!pay && pay.how.startsWith('Pay for Dec 18 to Dec 31: Sam ' + pay.h6 + ' worked $90.00 + Sam ' + pay.h16 + ' × $15.00 + $') && / employer taxes\.$/.test(pay.how), '3. it opens: "' + (pay && pay.how) + '"');
    await page.evaluate(() => {
      SSApp.state().cashflow[SSApp.state().site].restockPct = 55;
      SSApp.save(true);
    });
    await go('#/cashflow', 'owner', 3000);
    ok(!(await page.locator('main .cfnot').count()) && (await text('main .card h2 >> nth=0')) !== '', '3. answered: the chart is a forecast');
  });

  // ---------- 4. Weekly words ----------
  await step('4', async () => {
    await reset('2026-12-01', dec(1, 28));
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp.push({ id: 'wr', site: S.site, date: '2026-12-01', cat: 'Rent or mortgage', amt: 1800, payee: 'Landlord' });
      S.exp.push({ id: 'wj', site: S.site, date: '2026-12-27', cat: 'Rent or mortgage', amt: 1800, payee: 'Landlord', covers: '2027-01' });
      SSApp.billAdd({ name: 'Paper Co', amt: 300, due: '2027-01-02', cat: 'Supplies' });
      SSApp.billAdd({ name: 'Yarn Co', amt: 500, due: '2027-01-27', cat: 'Supplies' });
      SSApp.save(true);
    });
    await go('#/week/2026-12-27', 'owner', 3500);
    const ab = await all('main .weekallbills'),
      lt = await all('main .weeklater'),
      t = await all('main');
    ok(/^If you also paid the bills due after Jan 4 \(\$500\): −?\$[\d,]+$/.test(ab), '4. later bills named as later: "' + ab + '"');
    ok(/Free to spend takes off only bills due in the next 7 days\.$/.test(lt) && !/After bills you've logged/.test(t), '4. one rule: "' + lt + '"');
    ok(/January rent, paid Dec 27: counts in January's weeks here and in January on Money\. Your tax return counts it the day you paid\./.test(t) && !/Money counts it in full, so the two differ/.test(t), '4. the rent sentences agree');
    await go('#/week/2026-12-20', 'owner', 3000);
    ok(/Rent is this week's share: .* Money takes the whole month's rent off that month instead\./.test(await all('main')), '4. rent share sentence');
  });

  // ---------- 5. labor opens Timesheets; estimate wording ----------
  await step('5', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.shifts.punches[S.site].push({ id: 'lp', pid: 'w36s', who: 'Sam', in: new Date(2026, 11, 22, 10).toISOString(), out: new Date(2026, 11, 22, 16).toISOString(), brk: 0, via: 'phone' });
      SSApp.save(true);
    });
    await go('#/week/2026-12-20', 'owner', 3000);
    const a = page.locator('main a.weeklabor');
    ok((await a.count()) === 1 && (await a.getAttribute('href')) === '#/timesheets/wk.2026-12-20', '5. Weekly Labor row links to Timesheets for that week');
    await a.click();
    await page.waitForTimeout(2500);
    const top = await text('main .ts-top');
    ok(/Week of Dec 20, 2026/.test(top) && (await page.evaluate(() => location.hash)) === '#/timesheets', '5. Timesheets opens on that week: "' + top.slice(0, 80) + '"');
    await go('#/home', 'owner', 1500);
    await page.waitForFunction(() => /left over last week|in sales last week/.test((document.querySelector('main .head') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
    const hd = await text('main .head');
    ok(/Item costs use a typical bookstore's 46\.6% margin until you count your stock\./.test(hd), '5. Today names the estimate: "' + hd.slice(0, 260) + '"');
    ok((await page.locator('main .head a[href="#/timesheets/wk.2026-12-20"]').count()) === 1, '5. Today\'s labor links to that week on Timesheets');
    await shot('5-today', 'main .head');
  });

  // ---------- 6. employer tax lines add up ----------
  await step('6', async () => {
    const bad = await page.evaluate(() => {
      const out = [];
      for (let g = 100; g < 2400; g += 7.37) {
        const c = SSApp.payroll.employerCost([{ id: 'x', gross: Math.round(g * 100) / 100 }], 2026);
        if (Math.round((c.fica + c.futa + c.suta) * 100) !== Math.round(c.total * 100)) out.push(g);
      }
      return out.length;
    });
    ok(bad === 0, '6. lines add up to the total (' + bad + ' off by a cent)');
  });

  // ---------- 7. expense category; store-less by month ----------
  await step('7', async () => {
    await go('#/expenses', 'owner', 2000);
    const v0 = await page.locator('main form select[name=cat]').inputValue();
    ok(v0 === '', '7. no category picked for you ("' + v0 + '")');
    await page.fill('main form input[name=amt]', '42');
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(600);
    const n0 = await page.evaluate(() => SSApp.state().exp.filter(x => +x.amt === 42).length);
    ok(n0 === 0, '7. not saved without a category');
    await page.selectOption('main form select[name=cat]', 'Supplies');
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(1500);
    ok((await page.evaluate(() => SSApp.state().exp.filter(x => +x.amt === 42 && x.cat === 'Supplies').length)) === 1, '7. saved once picked');
    ok((await page.locator('main form select[name=cat]').inputValue()) === 'Supplies', '7. the last one picked comes back');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp.push({ id: 'st1', site: '', date: '2026-12-05', cat: 'Supplies', amt: 77, payee: 'Towels' });
      S.exp.push({ id: 'st2', site: '', date: '2026-11-05', cat: 'Supplies', amt: 33, payee: 'Soap' });
      SSApp.save(true);
    });
    await money();
    const now = await all('main .monthspend .stray-exp p');
    await page.click('main .thismonth button:has-text("Last month")');
    await page.waitForTimeout(2500);
    const last = await all('main .monthspend .stray-exp p');
    ok(/^1 expense \(\$77\.00\)/.test(now) && /^1 expense \(\$33\.00\)/.test(last), '7. each month lists its own: "' + now + '" / "' + last + '"');
  });

  // ---------- 8. Money tiles ----------
  await step('8', async () => {
    await go('#/money', 'owner', 2000);
    const r = await page.evaluate(() => {
      const top = [...document.querySelectorAll('main .areatop a.tile')].map(a => a.getAttribute('href')),
        more = document.querySelector('main details.areamore');
      return { top, sum: more ? more.querySelector('summary').textContent : '', n: more ? more.querySelectorAll('a.tile').length : 0, open: more && more.open, need: !!(more && more.querySelector('section.areagroup[aria-label="Cash"] .drawertop, section.areagroup[aria-label="Cash"] p')) };
    });
    ok(r.top.join() === '#/sales,#/expenses,#/week,#/books', '8. four first: ' + r.top.join());
    ok(r.sum === 'More (' + r.n + ')' && r.n > 4 && r.open === r.need, '8. the rest folded (open only for a drawer line: ' + r.need + '): "' + r.sum + '"');
    await page.evaluate(() => document.querySelector('main .areatop').scrollIntoView());
    await shot('8-tiles');
  });

  if (errs.length) ok(false, 'page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
