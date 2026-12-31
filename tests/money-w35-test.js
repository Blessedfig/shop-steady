// Run: node tests/money-w35-test.js [screenshot folder]
// fixw35 money (anchor 23): one money story. Demo store, Wisconsin, no register sync.
//   1. (a03, a04, a05) Money: ONE figure on top (after spending, bills due and income tax), its span said
//      ("so far this month (Dec 1–28)"); the other figures under "How we got this ›". Today's tile is the same figure,
//      the Weekly summary's month line is the same figure, and Money's week line is the Weekly summary's top figure.
//   2. (a05) Stock bought with no shelf value: Money and Tax year say the same sentence (it counts the day you paid).
//   3. (a05, a07) Weekly cost estimate: "Make this real: type your shelf value ›" on its row.
//   4. (a04) Cash forecast from 3 days of sales: "Based on 3 days of sales: rough until 4 weeks."; payroll on Fri Jan 1
//      (a bank holiday) is paid Thu Dec 31; the Jan 15 income tax is in Big payments.
//   5. (a07) A pay period not paid after a schedule change: "This gap appeared when you changed the pay schedule." with
//      the Payroll expenses it checked.
//   6. (a07) Form 941 and the federal deposit are the same sum (no cent apart); 941 says when it counts app runs only.
//   7. (a07) "Spending changed: staff pay now uses the … pay run" shows once, not again on the next Money visit.
//   8. (a06) Today's "Labor so far this week" is Timesheets' Total.
//   9. (a04, a06) Today's sales: the "so far today" line is under the form; tips more than the total ask first.
//  10. (a03) Staff with pay rates and no hours: "Pay not counted yet: … Type hours ›" by Money's figure; it opens
//      the Weekly summary's hours box.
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
          { id: 'w35s', n: 'Sam', tier: 'staff' },
          { id: 'w35k', n: 'Kayla', tier: 'staff' },
        ]);
        S.pay = { people: { w35s: { rate: 15 }, w35k: { rate: 12.5 } } };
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
  const punch = (id, pid, who, a, z) => ({ id, pid, who, in: new Date(a).toISOString(), out: z ? new Date(z).toISOString() : undefined, brk: 0, via: 'phone' });
  const money = async () => {
    await go('#/money', 'owner', 1500);
    await page.waitForFunction(() => /income tax/.test((document.querySelector('main .head .biglabel') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(800);
  };
  const big = s => (/−/.test(s) ? -1 : 1) * +String(s).replace(/[^\d.]/g, '');

  // ---------- 1. one figure on top, the same on Today and the Weekly summary ----------
  await step('1', async () => {
    await reset('2026-12-01', dec(1, 28));
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp.push({ id: 'w35r', site: S.site, date: '2026-12-01', cat: 'Rent or mortgage', amt: 1800, payee: 'Landlord' });
      S.exp.push({ id: 'w35j', site: S.site, date: '2026-12-27', cat: 'Rent or mortgage', amt: 1800, payee: 'Landlord', covers: '2027-01' });
      S.shifts.punches[S.site].push({ id: 'w35p0', pid: 'w35s', who: 'Sam', in: new Date(2026, 11, 27, 10).toISOString(), out: new Date(2026, 11, 27, 16).toISOString(), brk: 0, via: 'phone' });
      SSApp.billAdd({ name: 'Paper Co', amt: 300, due: '2027-01-10', cat: 'Supplies' });
      SSApp.save(true);
    });
    await money();
    const hd = await page.evaluate(() => {
      const x = document.querySelector('main .head .headline');
      return {
        n: x.querySelector('.bignum').textContent,
        label: x.querySelector('.biglabel').textContent,
        bigs: x.querySelectorAll('.bignum').length,
        how: !!x.querySelector('details.headhow'),
        howOpen: (x.querySelector('details.headhow') || {}).open,
        act: (x.querySelector('a.act') || {}).textContent || '',
        line2: x.querySelectorAll('.line2').length,
      };
    });
    ok(/^left so far this month \(Dec 1–28\), after bills due and income tax \(full rent, estimate\)$/.test(hd.label), '1. one definition with its span: "' + hd.n + ' ' + hd.label + '"');
    ok(!/·|\$/.test(hd.label) && hd.bigs === 1 && !hd.line2, '1. no other figure in the top line');
    ok(hd.how && !hd.howOpen && hd.act === 'Weekly summary ›', '1. "How we got this ›" folded, Weekly summary › next to it');
    const how = await all('main .head .headhow');
    const m = how.match(/= (−?)\$([\d,]+) left .*− \$300 bills due in the next month \(Owed soon\) = (−?)\$([\d,]+)\. ?− \$([\d,]+) income tax \(.*\) = (−?)\$([\d,]+): the top figure\./);
    ok(!!m && (m[6] ? '−' : '') + '$' + m[7] === hd.n, '1. the steps add up to the top figure: "' + how.slice(0, 300) + '"');
    ok(/Paid out this month: \$3,600, incl\. January rent \(counts in January\)\. Cash after what you paid this month: /.test(how), '1. the cash line is under How we got this');
    await shot('1-money', 'main .head');
    // Money's week line = the Weekly summary's top figure, same span
    const wk = (how.match(/(Free to spend|Left over) (this week so far \(Dec 27–28\)): (−?\$[\d,]+), the Weekly summary’s top figure/) || []).slice(1);
    await go('#/week/2026-12-27', 'owner', 3000);
    const fr = await all('main .weekfree p');
    ok(wk.length === 3 && wk[0] === 'Free to spend' && fr.startsWith('Free to spend: ' + wk[2] + ' ' + wk[1] + ', after '), '1. Weekly top: "' + fr + '" = Money\'s "' + wk.join(' ') + '"');
    ok((await page.locator('main .weekfree details.weekhow').count()) === 1 && !(await page.locator('main .afterbills').count()), '1. Weekly: the parts are under How we got this');
    const ml = await text('main .monthlink');
    ok(ml === 'Money, Dec 1–28: ' + hd.n + ' left after bills due and income tax ›', '1. Weekly names Money\'s figure: "' + ml + '"');
    await shot('1-week', 'main .card');
    await go('#/home', 'owner', 1500);
    await page.waitForFunction(() => /left after/.test((document.querySelector('main a.tile.door[href="#/money"]') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
    const tile = await text('main a.tile.door[href="#/money"]');
    ok(tile.includes(hd.n + ' left after bills and income tax'), '1. Today\'s tile: "' + tile + '"');
  });

  // ---------- 2. stock bought, no shelf value: one sentence on Money and Tax year ----------
  const SAY = 'Money, the Weekly summary and Tax year all count stock the day you paid for it, until you count your stock on Dec 31 (what it cost you) on Tax year.';
  await step('2', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp.push({ id: 'w35st', site: S.site, date: '2026-12-21', cat: 'Inventory purchases', amt: 2500, payee: 'Book supplier' });
      S.exp.push({ id: 'w35st2', site: S.site, date: '2026-12-14', cat: 'Inventory purchases', amt: 9000, payee: 'Book supplier' });
      SSApp.save(true);
    });
    await money();
    const card = await text('main .thismonth');
    ok(card.includes('with $11,500.00 stock bought, counted the day you paid') && card.includes(SAY) && !/counts it when it sells/.test(card), '2. Money: "' + (card.match(/with \$11,500.*?Tax year\./) || [''])[0] + '"');
    await go('#/books', 'owner', 3000);
    const ns = await all('main .noshelf');
    ok(ns.includes(SAY), '2. Tax year says the same: "' + ns.slice(0, 220) + '"');
    await go('#/week/2026-12-20', 'owner', 3000);
    ok((await text('main')).includes(SAY), '2. the Weekly summary says the same');
  });

  // ---------- 3. Weekly estimate: make it real ----------
  await step('3', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp = S.exp.filter(x => !/^w35st/.test(x.id));
      SSApp.save(true);
    });
    await go('#/week/2026-12-20', 'owner', 3000);
    const a = page.locator('main table.tbl a.shelflink');
    ok((await a.count()) === 1 && (await a.innerText()) === 'Make this real: type your shelf value ›' && (await a.getAttribute('href')) === '#/books', '3. the link sits on the estimate row');
    const row = await page.evaluate(() => { const l = document.querySelector('main table.tbl a.shelflink'); return l ? l.closest('tr').cells[0].textContent : ''; });
    ok(/^Cost of items sold/.test(row), '3. ...on "' + row + '"');
    await shot('3-est', 'main table.tbl');
  });

  // ---------- 4. cash forecast from 3 days ----------
  await step('4', async () => {
    await reset('2026-12-26', dec(26, 28), 'texas');
    await page.evaluate(() => {
      const S = SSApp.state(),
        c = S.cashflow[S.site];
      SSApp.setStoreTax(8.25);
      Object.assign(c, { bank: 6000, bills: [{ t: 'Rent', amt: 1500, every: 'month', next: '2027-01-27' }], restockPct: 30, payroll: 900, payEvery: '2weeks', noRent: false });
      Object.values(c.days).forEach(d => Object.assign(d, { total: 1300, tax: 99 }));
      SSApp.save(true);
    });
    await money();
    await go('#/cashflow', 'owner', 3500);
    const t = await text('main');
    ok(/Based on 3 days of sales: rough until 4 weeks\./.test(t) && !/✓ You can pay every bill/.test(t), '4. rough until 4 weeks: "' + ((t.match(/\S*[^.]*?every bill[^.]*\.[^.]*\./) || [''])[0]) + '"');
    const ev = await page.evaluate(() => [...document.querySelectorAll('main .cfevents li')].map(l => l.innerText.replace(/\s+/g, ' ')));
    ok(ev.some(e => /^Dec 31, 2026 · Payroll/.test(e)) && !ev.some(e => /^Jan 1, 2027 · Payroll/.test(e)), '4. Fri Jan 1 payroll paid Thu Dec 31: ' + ev.slice(0, 3).join(' | '));
    ok(ev.some(e => /^Jan 15, 2027 · Estimated income tax/.test(e)), '4. Jan 15 income tax in Big payments: ' + ev.join(' | '));
    await shot('4-cash');
  });

  // ---------- 5. pay period not paid after a schedule change ----------
  await step('5', async () => {
    await reset('2026-11-01', dec(1, 28));
    await page.evaluate(() => {
      const S = SSApp.state();
      S.pay.period = { freq: 'biweekly', anchor: '2026-12-13', lag: 5, at: '2026-12-20', ok: true };
      S.payroll.settings = { provider: 'self', picked: true, dep: 'monthly' };
      S.exp.push({ id: 'w35pe', site: S.site, date: '2026-12-05', cat: 'Payroll', amt: 3000, payee: 'Payroll for November', covers: '2026-11' });
      S.shifts.punches[S.site].push({ id: 'w35b1', pid: 'w35s', who: 'Sam', in: new Date(2026, 11, 3, 9).toISOString(), out: new Date(2026, 11, 3, 17).toISOString(), brk: 0, via: 'phone' });
      SSApp.save(true);
    });
    await go('#/payroll', 'owner', 2500);
    const c = await text('main .ppbridge');
    ok(/^1 pay period not paid: Dec 1.12\./.test(c) && /This gap appeared when you changed the pay schedule\./.test(c), '5. said why: "' + c.slice(0, 200) + '"');
    ok(/Payroll expenses checked: none covers Dec 1.12\./.test(c) && /Dec 5 · \$3,000\.00 · Payroll for November · for November/.test(c), '5. with the Payroll expenses checked');
    await shot('5-bridge', 'main .ppbridge');
  });

  // ---------- 6. Form 941 = the deposit ----------
  await step('6', async () => {
    const r = await page.evaluate(() => {
      const S = SSApp.state();
      S.exp = [];
      S.payroll = { settings: { provider: 'self', picked: true, dep: 'monthly' }, runs: [], people: {}, est: [], estNo: [] };
      S.payroll.runs.push({
        id: 'run-w35', site: S.site, start: '2026-12-01', end: '2026-12-12', payday: '2026-12-18', provider: 'self',
        status: 'paid', paid: { gross: 1000, tax: 110, on: '2026-12-18' },
        rows: [{ id: 'w35s', n: 'Sam', name: 'Sam', rate: 15, reg: 4000, ot: 0, gross: 1000, wh: { fit: 100, sit: 30, fica: 76.51, other: 0 }, whOk: true }],
      });
      SSApp.save(true);
      return SSApp.payroll.taxDue().map(e => ({ k: e.k, amt: e.amt, say: e.say(e.amt, e) }));
    });
    const fed = r.find(e => e.k === 'fed'),
      q = r.find(e => e.k === 'q');
    ok(fed && q && fed.amt === q.amt && /about \$253\.01/.test(fed.say) && /^Form 941 for Q4 about \$253\.01 by /.test(q.say), '6. one sum: ' + (fed && fed.say) + ' | ' + (q && q.say));
    const r2 = await page.evaluate(() => {
      const S = SSApp.state();
      S.exp.push({ id: 'w35pe2', site: S.site, date: '2026-11-15', cat: 'Payroll', amt: 2000, payee: 'Old payroll' });
      SSApp.save(true);
      return SSApp.payroll.taxDue().map(e => e.say(e.amt, e));
    });
    // fixw38 (a07): the 941 counts the pay in Expenses itself: $253.01 + 15.3% of $2,000 ($306.00) = $559.01
    ok(r2.some(t => /^Form 941 for Q4 about \$559\.01 \+ income tax withheld \(with the \$2,000\.00 of pay in Expenses\)/.test(t)), '6. counts the pay in Expenses: ' + r2.find(t => /^Form 941/.test(t)));
  });

  // ---------- 7. "Spending changed" once ----------
  await step('7', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(),
        r = S.payroll.runs[0];
      r.paid = Object.assign({}, r.paid, { was: 950, at: new Date().toISOString(), on: '2026-12-18' });
      SSApp.save(true);
    });
    await money();
    await page.waitForSelector('main .paychanged', { timeout: 8000 }).catch(() => {});
    const t1 = await text('main .paychanged');
    ok(/^Spending changed: staff pay now uses the Dec 1–12 pay run/.test(t1), '7. shown: "' + t1.slice(0, 90) + '"');
    // a redraw of the same visit keeps it
    await page.evaluate(() => SSApp.route());
    await page.waitForTimeout(1500);
    ok((await page.locator('main .paychanged').count()) === 1, '7. still there after a redraw on the same visit');
    await go('#/home', 'owner', 800);
    await money();
    await page.waitForTimeout(1500);
    ok(!(await page.locator('main .paychanged').count()), '7. not again on the next Money visit');
  });

  // ---------- 8. Today's labor = Timesheets ----------
  await step('8', async () => {
    await page.close();
    page = await open(new Date(2026, 11, 28, 15));
    await reset('2026-12-01', dec(1, 27));
    await page.evaluate(() => {
      const S = SSApp.state();
      S.shifts.punches[S.site].push({ id: 'w35o', pid: 'w35s', who: 'Sam', in: new Date(2026, 11, 28, 9).toISOString(), brk: 0, via: 'phone' });
      S.shifts.away[S.site].push({ id: 'w35off', who: 'Kayla', pid: 'w35k', date: '2026-12-27', why: 'sick', hours: 4 });
      SSApp.save(true);
    });
    await go('#/timesheets', 'owner', 2500);
    const ts = (await text('main')).match(/Total: (\$[\d,.]+)/);
    await go('#/home', 'owner', 2500);
    await page.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true)));
    await page.waitForTimeout(500);
    const lab = (await text('main')).match(/Labor so far this week: (\$[\d,.]+) before taxes, as on Timesheets/);
    ok(ts && lab && ts[1] === lab[1], '8. Today ' + (lab && lab[1]) + ' = Timesheets ' + (ts && ts[1]));
  });

  // ---------- 9. Today's sales: the line under the form; tips over the total ----------
  await step('9', async () => {
    await go('#/sales', 'owner', 2000);
    const pos = await page.evaluate(() => {
      const f = document.querySelector('main form.card'),
        so = document.querySelector('main .sofar');
      return { so: !!so, after: !!(f && so && f.compareDocumentPosition(so) & Node.DOCUMENT_POSITION_FOLLOWING) };
    });
    ok(pos.so && pos.after, '9. "Sales so far today" sits under the form: ' + JSON.stringify(pos));
    const y0 = await page.locator('main form input[name=total]').boundingBox();
    await page.fill('main form input[name=d]', '2026-12-27');
    await page.locator('main form input[name=d]').dispatchEvent('change');
    await page.waitForTimeout(1500);
    const y1 = await page.locator('main form input[name=total]').boundingBox();
    ok(y0 && y1 && Math.abs(y0.y - y1.y) < 2, '9. the Total box did not move when the day changed (' + (y0 && y0.y) + ' → ' + (y1 && y1.y) + ')');
    await go('#/sales/2026-12-28', 'owner', 1500);
    await page.fill('main form input[name=tips]', '640');
    await page.locator('main form input[name=tips]').dispatchEvent('input');
    ok(/Tips are more than the total\. Did the total go in the Tips box\?/.test(await text('main .ccoff')), '9. warned while typing');
    await page.fill('main form input[name=total]', '120');
    await page.locator('main form button[type=submit]').first().click();
    await page.waitForTimeout(600);
    const ask = await text('main .salesask');
    const saved = await page.evaluate(() => !!SSApp.state().cashflow[SSApp.state().site].days['2026-12-28']);
    ok(/^Tips \(\$640\.00\) are more than the total \(\$120\.00\)\. Is that right\?/.test(ask) && !saved, '9. asked before saving: "' + ask + '"');
    await shot('9-tips', 'main form.card');
  });

  // ---------- 10. pay not counted yet ----------
  await step('10', async () => {
    await page.close();
    page = await open(new Date(2026, 11, 28, 19));
    await reset('2026-12-26', dec(26, 28));
    await money();
    const pw = await text('main .head .paywait');
    ok(pw === 'Pay not counted yet: Sam and Kayla (pay rate, no hours). Type hours ›', '10. next to the figure: "' + pw + '"');
    const pos = await page.evaluate(() => {
      const a = document.querySelector('main .head .biglabel'),
        b2 = document.querySelector('main .head .paywait'),
        h = document.querySelector('main .head .headhow');
      return !!(a && b2 && h && a.compareDocumentPosition(b2) & Node.DOCUMENT_POSITION_FOLLOWING && b2.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    ok(pos, '10. right under the figure, above How we got this');
    await shot('10-pay', 'main .head');
    await page.click('main .head .paywait a');
    await page.waitForTimeout(3000);
    ok(/^#\/week\/2026-12-27$/.test(await page.evaluate(() => location.hash)) && (await page.locator('details.weekhrsbox').first().evaluate(d => d.open).catch(() => false)), '10. Type hours › opens the hours box on this week');
  });

  if (errs.length) ok(false, 'page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
