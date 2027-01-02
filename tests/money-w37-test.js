// Run: node tests/money-w37-test.js [screenshot folder]
// fixw37 money (anchor 25): Free to spend that matches the bank. Demo store, Wisconsin, no register sync.
//   1. (a04) December rent ($2,400) paid this week: Free to spend takes it off in full ("Paid out this week: $2,400.00
//      (December rent)"); the week's rent share is a smaller line "Left over (rent as the week's share)" (fixw38) that says where
//      the rest went; the steps add up; one method sentence with the dollar difference. (a01) "You also owe $860
//      (Sysco, due Jan 7)" right under it. (a06) Monday: this week's page leads with last week's result.
//   2. (a06) This week's Free to spend takes off pay only for days so far, not shifts later in the week.
//   3. (a03) Money's set-aside has the employer payroll taxes on pay so far (tips as wages) on its own line and in
//      the sum; doing payroll yourself it names the withholding.
//   4. (a03) Staff with pay rates, no hours yet: Today's headline says "before staff pay".
//   5. (a05) One list of names: a missed clock-out is not also "no clock-ins"; this week says "not clocked in yet".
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
          { id: 'w37s', n: 'Sam', tier: 'staff' },
          { id: 'w37k', n: 'Kayla', tier: 'staff' },
        ]);
        S.pay = { people: { w37s: { rate: 15 }, w37k: { rate: 12.5 } } };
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

  const num = s2 => +String(s2).replace(/[$,]/g, '');

  // ---------- 1. rent paid this week: Free to spend is cash ----------
  await step('1', async () => {
    await reset('2026-12-21', dec(21, 28));
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp.push({ id: 'r37', site: S.site, date: '2026-12-28', cat: 'Rent or mortgage', amt: 2400, payee: 'Landlord', covers: '2026-12' });
      SSApp.billAdd({ name: 'Sysco', amt: 860, due: '2027-01-07', cat: 'Food and ingredients' });
      SSApp.save(true);
    });
    await go('#/week/2026-12-27', 'owner', 4000);
    const fr = await all('main .weekfree'),
      head = await all('main .weekfree > p'),
      also = await all('main .weekfree .weekalso'),
      tc = await all('main .weekfree .weektrue');
    const st = fr.match(/Left over \$([\d,.]+) \+ rent share in it \$([\d,.]+) − paid out this week \$([\d,.]+)(?: − income tax \$([\d,.]+))? = (−?)\$([\d,.]+)\./);
    const hv = head.match(/^Free to spend: (−?)\$([\d,]+) this week so far \(Dec 27–28\), after what you paid out this week/);
    ok(!!st && num(st[3]) === 2400 && Math.abs(num(st[2]) - 387.1) < 0.01, '1. the steps put the share back and take $2,400 off: "' + fr.slice(0, 300) + '"');
    const v = st ? Math.round(num(st[1]) + num(st[2]) - num(st[3]) - num(st[4] || 0)) : NaN;
    ok(!!hv && !!st && (hv[1] ? -1 : 1) * num(hv[2]) === v && (st[5] ? -1 : 1) * Math.round(num(st[6])) === v, '1. Free to spend is cash (' + v + '): "' + head + '"');
    ok(/Paid out this week: \$2,400\.00 \(December rent\)\./.test(fr), '1. paid out line names the rent');
    ok(also === 'You also owe $860 (Sysco, due Jan 7).', '1. bill after 7 days, same size, under it: "' + also + '"');
    // fixw38 (a04): named Left over; the parts add up to the bill (days before opening are a part of their own)
    ok(/^Left over \(rent as the week's share\): −?\$[\d,]+ \(December rent \$2,400\.00 = \$1,548\.38 for days before you opened \+ \$464\.52 before this week \+ \$387\.10 this week\)\.$/.test(tc), '1. Left over line says where the rest went: "' + tc + '"');
    const t = await all('main');
    ok(/Money takes the whole month's rent off that month instead\. Counted as cash \(rent in full on the day paid\), this week comes out \$2,013 lower: that is Free to spend\./.test(t), '1. one method sentence with the difference');
    const lr = await all('main .weeklastres');
    ok(/^Last week, (free to spend|left over): −?\$[\d,]+ \(Dec 20–26\)\. See last week ›$/.test(lr), '1. Monday: last week leads: "' + lr + '"');
    const first = await page.evaluate(() => {
      const c = document.querySelector('main .card');
      return c && c.firstElementChild && c.firstElementChild.className;
    });
    ok(first === 'weeklastres', '1. it is first on the card');
    await shot('1-week', 'main .card');
    // last week (rent not paid in it): the share is put back, rent was paid after
    await go('#/week/2026-12-20', 'owner', 3000);
    const tc2 = await all('main .weekfree .weektrue');
    ok(/^Left over \(rent as the week's share\): −?\$[\d,]+ \(December rent was paid after this week, on Dec 28\)\.$/.test(tc2), '1. last week: "' + tc2 + '"');
  });

  // ---------- 2. Monday: pay still to come only for days so far ----------
  await step('2', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(),
        sh = (d, a, z) => ({ id: 'f' + d, date: d, who: 'Kayla', start: a, end: z });
      S.shifts.sched[S.site] = [sh('2026-12-28', '20:00', '22:00'), sh('2026-12-29', '09:00', '17:00'), sh('2026-12-30', '09:00', '17:00'), sh('2026-12-31', '09:00', '17:00')];
      SSApp.save(true);
    });
    await go('#/week/2026-12-27', 'owner', 4000);
    const fr = await all('main .weekfree'),
      plan = await page.evaluate(() => {
        const r = [...document.querySelectorAll('main table.tbl tr')].find(tr => /^Planned pay/.test(tr.cells[0].textContent));
        return r ? r.cells[1].textContent : '';
      });
    const p = (fr.match(/− pay still to come this week \$([\d,.]+)/) || [])[1];
    const want = await page.evaluate(() => Math.round(2 * 12.5 * (1 + SSApp.PAYROLL_TAX) * 100) / 100);
    ok(!!plan && !!p && num(p) === want, '2. only tonight\'s shift comes off (' + p + ' = ' + want + '), not the week\'s (' + plan.slice(0, 12) + ')');
  });

  // ---------- 3. Money set-aside with payroll taxes ----------
  await step('3', async () => {
    await reset('2026-12-01', dec(1, 27));
    await page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site;
      S.shifts.punches[site].push({ id: 'p37', pid: 'w37s', who: 'Sam', in: new Date(2026, 11, 22, 10).toISOString(), out: new Date(2026, 11, 22, 16).toISOString(), brk: 0, via: 'phone' });
      S.cashflow[site].days['2026-12-22'].tips = 20;
      SSApp.save(true);
    });
    await money();
    await page.waitForFunction(() => /payroll taxes/.test((document.querySelector('main .setaside') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
    const pt = await all('main .paytaxplus'),
      want = await page.evaluate(() => {
        const l = SSApp.laborDetail('2026-12-01', '2026-12-28').cost,
          T = SSApp.PAYROLL_TAX;
        return Math.round((l - l / (1 + T) + 20 * T) * 100) / 100;
      });
    const m = pt.match(/^Payroll tax still to send: \$([\d,.]+) \(employer share \$[\d,.]+ on pay since the last pay run, tips staff got count as wages\)\.$/);
    ok(!!m && Math.abs(num(m[1]) - want) < 0.01, '3. own line (' + want + '): "' + pt + '"');
    // no supplier costs yet: one "Put aside" line per tax
    const lead = await all('main .setaside .salead');
    ok(new RegExp('Put aside \\$' + Math.round(want) + ' for payroll taxes').test(lead), '3. a Put aside line of its own: "' + lead.slice(0, 200) + '"');
    await shot('3-lead', 'main .setaside');
    // stock bought this month: the sum in parts
    await addEx([ex('inv37', '2026-12-05', 'Inventory purchases', 9000)]);
    await money();
    await page.waitForFunction(() => /payroll taxes =/.test((document.querySelector('main .setaside') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
    const parts = await all('main .setaside .saparts');
    const pm = parts.match(/\+ \$([\d,.]+) payroll taxes = \$([\d,.]+) still to set aside/);
    ok(!!pm && Math.abs(num(pm[1]) - want) < 0.01, '3. in the sum: "' + parts.slice(0, 200) + '"');
    const bold = await all('main .setaside p b');
    const bm = bold.match(/Set aside for tax: (?:about|at least) \$([\d,.]+)/);
    ok(!!bm && !!pm && bm[1] === pm[2], '3. the bold figure is that sum: "' + bold + '"');
    ok(/^Payroll tax still to send: \$[\d,.]+ \(employer share/.test(await all('main .setaside .paytaxplus')), '3. its own line under the sum');
    await shot('3-setaside', 'main .setaside');
    await page.evaluate(() => {
      SSApp.state().payroll.settings.provider = 'self';
      SSApp.save(true);
    });
    await money();
    await page.waitForFunction(() => document.querySelector('main .paytaxplus'), null, { timeout: 15000 }).catch(() => {});
    ok(/Keep the withholding you took from paychecks too\.$/.test(await all('main .paytaxplus')), '3. doing payroll yourself: names the withholding');
  });

  // ---------- 4. before staff pay (Wednesday) ----------
  await page.close();
  page = await open(new Date(2026, 11, 30, 15));
  await step('4', async () => {
    await reset('2026-12-01', dec(30, 30));
    await go('#/home', 'owner', 1500);
    await page.waitForFunction(() => /taken in today|in sales today/.test((document.querySelector('main .head') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
    const hd = await text('main .head');
    ok(/taken in today \(\$1,000 after sales tax, before stock and staff costs\)/.test(hd), '4. Today: "' + hd.slice(0, 120) + '"');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.shifts.punches[S.site].push({ id: 'p4', pid: 'w37s', who: 'Sam', in: new Date(2026, 11, 30, 9).toISOString(), out: new Date(2026, 11, 30, 13).toISOString(), brk: 0, via: 'phone' });
      SSApp.save(true);
    });
    await go('#/home', 'owner', 1500);
    await page.waitForFunction(() => /taken in today|in sales today/.test((document.querySelector('main .head') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
    ok(!/before staff pay/.test(await text('main .head')), '4. once hours count, it goes');
  });

  // ---------- 5. one list of names ----------
  await step('5', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site;
      S.shifts.team[site].push({ id: 'w37m', n: 'Max', tier: 'staff' });
      S.pay.people.w37m = { rate: 14 };
      const pu = S.shifts.punches[site];
      S.shifts.punches[site] = pu.filter(p => p.id !== 'p4');
      // Max worked last Sunday; Sam left a clock-in open on Monday; Kayla has never worked
      S.shifts.punches[site].push({ id: 'pm', pid: 'w37m', who: 'Max', in: new Date(2026, 11, 20, 10).toISOString(), out: new Date(2026, 11, 20, 16).toISOString(), brk: 0, via: 'phone' });
      S.shifts.punches[site].push({ id: 'po', pid: 'w37s', who: 'Sam', in: new Date(2026, 11, 28, 10).toISOString(), brk: 0, via: 'phone' });
      SSApp.save(true);
    });
    await go('#/week/2026-12-27', 'owner', 4000);
    const t = await all('main');
    const left = await page.evaluate(() => {
      const r = [...document.querySelectorAll('main table.tbl tr')].find(tr => /^Left over/.test(tr.cells[0].textContent));
      return r ? r.cells[1].textContent.replace(/\s+/g, ' ') : '';
    });
    ok(/⚠ Not clocked in yet this week: Max\. Their pay is not in Left over\./.test(left) && !/pay missing/.test(t), '5. this week: "not clocked in yet": "' + left.slice(0, 140) + '"');
    ok(/Kayla: not clocked in yet this week, so their pay is not in Left over\./.test(t), '5. the rest named once');
    ok(/Not counted: Sam's missing clock-out\./.test(t) && !/Sam[^.]*(no clock-ins|not clocked in yet)/.test(t) && !/Max[^.]*Kayla[^.]*not clocked in yet this week, so/.test(t), '5. Sam only on the missing clock-out line');
    await shot('5-names', 'main .card');
  });

  if (errs.length) ok(false, 'page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
