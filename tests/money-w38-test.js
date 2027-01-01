// Run: node tests/money-w38-test.js [screenshot folder]
// fixw38 money (anchor 26): every split adds back up. Demo store, Wisconsin, no register sync, clock Mon Dec 28 2026.
//   1. (a04) Weekly rent split: days before opening are a part of their own; the parts add to the $2,400 bill.
//   2. (a04, a06) "Left over (rent as the week's share)", not "True cost"; Today's Monday card leads with Free to spend.
//   3. (a04) Tips count as wages only on days staff clocked in; unsure days are said as "if ... went to staff".
//   4. (a07) One "Payroll tax still to send: $X by <date>" with its parts; 941 and UCT count pay in Expenses.
//   5. (a05) Last month says "before income tax" and its after-tax figure; each month says where staff pay comes from.
//   6. (a06) Money's spending list shows staff pay from the time clock, so it meets Money's Spent.
//   7. (a01) Weekly set-aside amounts have their due dates; Today's estimate line never points at a bill due later.
//   8. (a01) Today's sales split says "(with tax)"; the Weekly summary's Products say "(before tax)".
//   9. (a03) Someone on Team with no pay set is named on the Weekly summary.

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
          { id: 'w38s', n: 'Sam', tier: 'staff' },
          { id: 'w38k', n: 'Kayla', tier: 'staff' },
        ]);
        S.pay = { people: { w38s: { rate: 15 }, w38k: { rate: 12.5 } } };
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

  const money2 = v => '$' + (+v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const tableRow = t =>
    page.evaluate(t => {
      const r = [...document.querySelectorAll('main table.tbl tr')].find(tr => tr.cells[0] && tr.cells[0].textContent.trim().startsWith(t));
      return r ? [...r.cells].map(c => c.textContent.replace(/\s+/g, ' ').trim()) : [];
    }, t);

  // ---------- 1, 2. rent split adds up; Left over named; Today leads with Free to spend ----------
  await step('1', async () => {
    await reset('2026-12-21', dec(21, 26));
    await addEx([ex('r38', '2026-12-21', 'Rent or mortgage', 2400, { payee: 'Landlord', covers: '2026-12' })]);
    await go('#/week/2026-12-20', 'owner', 4000);
    const tc = await all('main .weekfree .weektrue');
    const m = tc.match(/^Left over \(rent as the week's share\): (−?)\$([\d,]+) \(December rent \$2,400\.00 = (.*)\)\.$/);
    const parts = m ? [...m[3].matchAll(/\$([\d,.]+) ([a-z ]+?)(?: \+|$)/g)].map(x => [num(x[1]), x[2]]) : [];
    const sum = Math.round(parts.reduce((a, x) => a + x[0], 0) * 100) / 100;
    ok(!!m && sum === 2400 && parts.some(x => x[1] === 'for days before you opened' && Math.abs(x[0] - 1548.39) < 0.02), '1. the parts add to $2,400 (' + sum + '): "' + tc + '"');
    const share = await tableRow('Other costs');
    ok(parts.some(x => x[1] === 'this week' && share.join(' ').includes(money2(x[0]))), '1. "this week" is the share the table counts: ' + share.join(' | '));
    ok(!/True cost/.test(await all('main')), '2. no "True cost" left');
    const lo = await tableRow('Left over');
    ok(!!m && !!lo[1] && Math.round(num((lo[1].match(/\$[\d,.]+/) || [''])[0])) === num('$' + m[2]), '2. that line is the table\'s Left over (' + lo[1] + ')');
    const free = await all('main .weekfree > p');
    const fv = (free.match(/^Free to spend: (−?\$[\d,]+)/) || [])[1];
    await shot('1-week', 'main .card');
    // Today, Monday: Free to spend first, Left over second, by the same name
    await go('#/home', 'owner', 1500);
    await page.waitForFunction(() => /last week/.test((document.querySelector('main .head') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
    const hd = await text('main .head .headline');
    ok(!!fv && hd.startsWith(fv.replace('$', '$')) && /free to spend last week/.test(hd), '2. Today leads with Free to spend (' + fv + '): "' + hd.slice(0, 160) + '"');
    ok(new RegExp("Left over \\(rent as the week's share\\): −?\\$" + (m ? m[2] : 'x').replace(/,/g, ',') + '\\.').test(hd), '2. Left over second, same name: "' + hd.slice(0, 200) + '"');
    await shot('2-today', 'main .head');
  });

  // ---------- 3. tips are wages only on staff days ----------
  await step('3', async () => {
    await reset('2026-12-01', dec(1, 27));
    const pt = () => page.evaluate(() => SSApp.daySales.payTaxNow());
    await page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site;
      ['2026-12-22', '2026-12-23', '2026-12-24'].forEach(d => (S.cashflow[site].days[d].tips = 50));
      // staff are on the schedule from Dec 29 only: the owner worked those days alone
      S.shifts.sched[site] = [{ id: 's38', date: '2026-12-29', who: 'Kayla', start: '09:00', end: '17:00' }];
      SSApp.save(true);
    });
    let p = await pt();
    ok(p.emp === 0 && p.tipsQ === 0 && p.amt === 0, '3. owner alone: no payroll tax on tips (' + JSON.stringify(p) + ')');
    await money();
    ok(!/tips/.test(await all('main .setaside')), '3. Money says nothing about tips as wages');
    // Kayla was scheduled on Dec 23 but nobody clocked in: unsure, said as "if"
    await page.evaluate(() => {
      const S = SSApp.state();
      S.shifts.sched[S.site].push({ id: 's38b', date: '2026-12-23', who: 'Kayla', start: '09:00', end: '17:00' });
      SSApp.save(true);
    });
    p = await pt();
    ok(p.tipsQ === 50 && p.tips === 0, '3. scheduled day, no clock-in: unsure (' + JSON.stringify(p) + ')');
    await money();
    await page.waitForFunction(() => document.querySelector('main .paytaxplus'), null, { timeout: 15000 }).catch(() => {});
    const t = await all('main .paytaxplus');
    ok(/(^About|Plus about) \$[\d.]+ payroll tax if the \$50\.00 of tips on days no staff clocked in went to staff\.$/.test(t), '3. "if these went to staff": "' + t + '"');
    // Sam clocked in on Dec 24: those tips are wages
    await page.evaluate(() => {
      const S = SSApp.state();
      S.shifts.punches[S.site].push({ id: 'p38', pid: 'w38s', who: 'Sam', in: new Date(2026, 11, 24, 10).toISOString(), out: new Date(2026, 11, 24, 14).toISOString(), brk: 0, via: 'phone' });
      SSApp.save(true);
    });
    p = await pt();
    const want = await page.evaluate(() => {
      const l = SSApp.laborDetail('2026-12-01', '2026-12-28').cost,
        T = SSApp.PAYROLL_TAX;
      return Math.round((l - l / (1 + T) + 50 * T) * 100) / 100;
    });
    ok(Math.abs(p.emp - want) < 0.01 && p.tips === 50 && p.tipsQ === 50, '3. staff day: its tips count (' + JSON.stringify(p) + ', want ' + want + ')');
  });

  // ---------- 4. one payroll tax figure; 941 and UCT count pay in Expenses ----------
  await step('4', async () => {
    await reset('2026-12-01', dec(1, 27));
    const r = await page.evaluate(() => {
      const S = SSApp.state();
      S.payroll = { settings: { provider: 'self', picked: true, dep: 'monthly' }, runs: [], people: {}, est: [], estNo: [] };
      S.payroll.runs.push({
        id: 'run-w38', site: S.site, start: '2026-12-01', end: '2026-12-26', payday: '2026-12-26', provider: 'self',
        status: 'paid', paid: { gross: 1000, tax: 110, on: '2026-12-26' },
        rows: [{ id: 'w38s', n: 'Sam', name: 'Sam', rate: 15, reg: 4000, ot: 0, gross: 1000, wh: { fit: 100, sit: 30, fica: 76.51, other: 0 }, whOk: true }],
      });
      S.exp.push({ id: 'pe38', site: S.site, date: '2026-11-15', cat: 'Payroll', amt: 2000, payee: 'Old payroll' });
      S.exp.push({ id: 'pt38', site: S.site, date: '2026-12-10', cat: 'Payroll taxes', amt: 157.74, payee: 'IRS' });
      SSApp.save(true);
      return SSApp.payroll.taxDue().map(e => ({ k: e.k, amt: e.amt, due: e.due, say: e.say(e.amt, e) }));
    });
    const q = r.find(e => e.k === 'q'),
      u = r.find(e => e.k === 'uct');
    ok(!!q && q.amt === 559.01 && /\(with the \$2,000\.00 of pay in Expenses\)/.test(q.say) && !/add the/.test(q.say), '4. 941 counts the pay in Expenses: ' + (q && q.say));
    const sui = await page.evaluate(() => +SSApp.state().payroll.settings.sui || 3.05);
    ok(!!u && Math.abs(u.amt - Math.round((1000 * sui) / 100 * 100) / 100 - Math.round((2000 * sui) / 100 * 100) / 100) < 0.02, '4. UCT too: ' + (u && u.say));
    await money();
    await page.waitForFunction(() => /still to send/.test((document.querySelector('main .paytaxplus') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
    const t = await all('main .paytaxplus');
    const mm = t.match(/^Payroll tax still to send: \$([\d,.]+) by (\w+ \d+) \((.*?)\)\./);
    const ps = mm ? [...mm[3].matchAll(/\$([\d,.]+)/g)].map(x => num(x[0])) : [];
    const dues = r.filter(e => e.k !== 'q').map(e => e.due).sort();
    const first = await page.evaluate(d => SSApp.fmtDate(d).replace(/, \d{4}$/, ''), dues[0] || '');
    ok(!!mm && Math.abs(ps.reduce((a, x) => a + x, 0) - num('$' + mm[1])) < 0.02 && mm[2] === first, '4. one figure, its parts add up, first due date (' + first + '): "' + t + '"');
    ok(/federal deposit \$[\d.,]+ by Jan 15/.test(t) && /Wisconsin unemployment \$[\d.,]+ by Feb 1/.test(t), '4. each part with its date');
    ok(/Already sent this month: \$157\.74 \(Payroll taxes in Expenses\)\./.test(t), '4. what was already sent this month is named');
    await shot('4-paytax', 'main .setaside');
  });

  // ---------- 5, 6. last month on the same basis; spending list meets Spent ----------
  await step('5', async () => {
    await reset('2026-11-01', dec(1, 27));
    await page.evaluate(() => {
      const S = SSApp.state(),
        d = S.cashflow[S.site].days;
      for (let i = 1; i <= 30; i++) d['2026-11-' + String(i).padStart(2, '0')] = { total: 1055, tax: 55, cash: 400, card: 655 };
      S.exp.push({ id: 'np38', site: S.site, date: '2026-11-27', cat: 'Payroll', amt: 3000, payee: 'Payroll' });
      S.exp.push({ id: 'dx38', site: S.site, date: '2026-12-05', cat: 'Utilities', amt: 400, payee: 'Power' });
      S.shifts.punches[S.site].push({ id: 'p5', pid: 'w38s', who: 'Sam', in: new Date(2026, 11, 22, 9).toISOString(), out: new Date(2026, 11, 22, 17).toISOString(), brk: 0, via: 'phone' });
      SSApp.save(true);
    });
    await money();
    await page.waitForFunction(() => document.querySelector('main .monthbasis'), null, { timeout: 15000 }).catch(() => {});
    const cur = await all('main .monthbasis');
    ok(/^Before bills due and income tax: \$[\d,]+\. Staff pay here: from the time clock\.$/.test(cur), '5. this month: "' + cur + '"');
    const sp = await all('main .monthspend .spendpay');
    const pay = await page.evaluate(() => Math.round(SSApp.daySales.monthPay('2026-12-01', '2026-12-28').cost * 100) / 100);
    ok(new RegExp('^Plus staff pay from the time clock \\(not in Expenses\\): ' + money2(pay).replace(/[$.]/g, '\\$&') + '\\. With it: \\$400\\.00|^Plus staff pay').test(sp) && sp.includes(money2(Math.round((400 + pay) * 100) / 100)), '6. spending list adds staff pay (' + pay + '): "' + sp + '"');
    const spent = await page.evaluate(() => {
      const s = [...document.querySelectorAll('main .thismonth .stat')].find(x => /^Spent/.test(x.textContent));
      return s ? s.querySelector('b').textContent : '';
    });
    ok(sp.includes(spent), '6. it meets Money\'s Spent (' + spent + ')');
    await page.locator('main .thismonth .seg button', { hasText: 'Last month' }).click();
    await page.waitForTimeout(2500);
    const lab = await all('main .head .biglabel'),
      basis = await all('main .monthbasis');
    ok(/^left in November.*, before income tax/.test(lab), '5. last month says before income tax: "' + lab + '"');
    ok(/^After income tax at your [\d.]+% Tax year rate: about \$[\d,]+( \(\$[\d,]+ is [\d.]+% of \w+'s left, its share of the year's tax[^)]*\))?\. Staff pay here: from Payroll expenses\.$/.test(basis), '5. and its after-tax figure and pay source: "' + basis + '"');
    await shot('5-nov', 'main .head');
  });

  // ---------- 7, 8, 9. due dates on Weekly; Today estimate line; products labels; no pay set ----------
  await step('7', async () => {
    await reset('2026-12-01', dec(1, 27));
    await page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site;
      S.shifts.team[site].push({ id: 'w38j', n: 'Jordan', tier: 'staff' });
      S.cashflow[site].days['2026-12-22'] = { total: 1255, untaxed: 200, tax: 55, cash: 400, card: 855 };
      SSApp.save(true);
    });
    await go('#/week/2026-12-20', 'owner', 4000);
    const wt = await all('main .weektax');
    ok(/sales tax collected \(not yours, due \w+ \d+\)/.test(wt) && /income tax, due Jan 15/.test(wt), '7. each set-aside amount has its due date: "' + wt + '"');
    const pr = await tableRow('· Products');
    ok(pr[0] === '· Products (before tax)', '8. weekly: "' + pr[0] + '"');
    const t = await all('main');
    ok(/Jordan has no pay set, so their pay is not counted\. Set pay on Team ›/.test(t), '9. Jordan is named');
    await shot('7-week', 'main .card');
    await go('#/sales', 'owner', 2500);
    const sp = await all('main .daysplit');
    ok(/^Not taxed \$200\.00 · Taxed \$1,055\.00 \(with tax\)$|\(with tax\)$/.test(sp), '8. Today\'s sales: "' + sp + '"');
    // Today's estimate line: a supplier bill due after Jan 15 is not what firms it up
    const d = await page.evaluate(async () => {
      const S = SSApp.state();
      const Y = await SSApp.books.DB.year(2026);
      Y.salesTypedBy = { [S.site]: Object.fromEntries(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'].map(m => ['2026-' + m, 20000])) };
      delete Y.stockTypedBy;
      await SSApp.books.DB.saveYear(2026, Y);
      S.cashflow[S.site].accounts = [{ id: 'yc', kind: 'vendor', name: 'Yarn Co', balance: 640, due: '2027-01-27' }];
      SSApp.save(true);
      const r = await SSApp.books.taxDue();
      return { text: r.text, unsure: r.unsure };
    });
    ok(!d.unsure || (/^Next estimated tax is due Jan 15, 2027: about \$[\d,]+ \(rough\)\. Pay that by then\. Your Yarn Co bill is due after it, so it counts once paid\.$/.test(d.text) && !/firms up/.test(d.text)), '7. Today: "' + d.text + '" (unsure ' + d.unsure + ')');
    ok(d.unsure, '7. that store is unsure (no supplier costs)');
  });

  if (errs.length) ok(false, 'page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
