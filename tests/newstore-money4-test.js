// Run: node tests/newstore-money4-test.js [screenshot folder]
// A brand-new store's money, fourth round. Made-up names; every expected figure is worked out by hand in a comment.
//   1. A small payroll expense is added to the clocked pay; only pay the owner calls the same counts once
//   2. Federal deposit, state unemployment and federal unemployment are each sent on their own
//   3. Drawer pay matched to a pay run is not offered to Expenses again
//   4. Form 940 shows its year
//   5. One guess for how often sales tax is filed; one next estimated tax date
//   6. Money's three figures add up on sight
//   7. Team and Timesheets use one employer tax rate; half a cent rounds one way
//   8. "Before the app", "earlier months" and California only where they are true; the close line follows at once
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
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
const flat = s =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .trim();

(async () => {
  const b = await chromium.launch(),
    errs = [];
  // a store on `day`: o = {state, opened, days, exp, duties, sessions}
  const store = async (day, o) => {
    const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
    await ctx.route('https://shop.test/**', r => {
      let f = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''));
      if (f.endsWith('/')) f += 'index.html';
      f = path.join(ROOT, f);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const page = await ctx.newPage(),
      asked = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('dialog', d => (asked.push(d.message()), d.dismiss()));
    await page.clock.install({ time: new Date(day + 'T17:00:00') });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(
      () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales && window.SSShifts,
      null,
      { timeout: 30000 },
    );
    await page.evaluate(async o => {
      await SSShifts.ensure();
      const S = SSApp.state(),
        s = S.site;
      S.tier = 'owner';
      if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
      await SSApp.facts.set('business.state', o.state || 'Iowa');
      await SSApp.facts.set('business.year_started', +(o.opened || '2017').slice(0, 4));
      SSApp.setStoreTax(7);
      S.setup[s] = Object.assign({}, S.setup[s], { pos: 'none', quick: { done: true } });
      S.exp = (o.exp || []).map((x, i) => Object.assign({ id: 'e' + i, site: s, payee: '', note: '' }, x));
      S.cashflow = { [s]: { days: o.days || {}, accounts: [], demoSeeded: true } };
      S.tax = Object.assign({}, S.tax, { filed: {} });
      delete S.tax.notOpen;
      if (o.opened) S.tax.opened = o.opened;
      else delete S.tax.opened;
      S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [], runs: [] });
      S.duties = { [s]: { stPaid: [], a: { salesTax: 'quarter' } } };
      S.writeoffs = [];
      S.trips = [];
      S.receiving = [];
      S.till = { sites: { [s]: { float: 150, sessions: o.sessions || [] } }, trained: {} };
      SSApp.save(true);
    }, o);
    const go = async hash => {
      await page.evaluate(h => {
        if (location.hash === h) SSApp.route();
        else location.hash = h;
      }, hash);
      await page.waitForTimeout(3500);
      return flat(await page.locator('main').innerText());
    };
    const shot = async n => OUT && page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
    return { page, go, shot, asked, done: () => ctx.close() };
  };

  const js = (s, f, a) => s.page.evaluate(f, a);
  const has = (t, re, m) => ok(re.test(t), m + (re.test(t) ? '' : ' | ' + t.slice(0, 1200)));
  // team: [{id, n, rate}], punches: [[id, in, out]], sched: [[name, date, start, end]], runs, settings
  const staff = (s, o) =>
    js(
      s,
      async o => {
        const S = SSApp.state(),
          x = S.site;
        S.shifts.team[x] = (o.team || []).map(p => ({ id: p.id, n: p.n, tier: 'staff', on: true }));
        S.pay = { people: {}, period: o.period };
        (o.team || []).forEach(p => (S.pay.people[p.id] = { rate: p.rate }));
        S.shifts.punches[x] = (o.punches || []).map(([pid, a, b], i) => ({
          id: 'k' + i,
          pid,
          who: o.team.find(p => p.id === pid).n,
          in: new Date(a).toISOString(),
          out: new Date(b).toISOString(),
        }));
        S.shifts.sched[x] = (o.sched || []).map(([who, date, start, end], i) => ({ id: 's' + i, who, date, start, end }));
        S.shifts.away = { [x]: [] };
        S.payroll = {
          people: {},
          bonuses: [],
          corr: [],
          est: [],
          estNo: [],
          runs: (o.runs || []).map(r => Object.assign({ site: x, provider: 'self', rule: 'days' }, r)),
          settings: Object.assign({ provider: 'self', ownerMode: 'draws' }, o.settings),
        };
        SSApp.save(true);
      },
      o,
    );
  let s, t, r;
  const near = (a, b) => Math.abs(a - b) < 0.005;
  const wait = (s, ms) => s.page.waitForTimeout(ms);
  const tap = async (s, where, words) => {
    await s.page.locator(where, { hasText: words }).first().click();
    await wait(s, 900);
  };

  // ---------- the Georgia store: Ned at $14.25, 7.65% + 0.6% + 2.7% = 10.95% employer taxes ----------
  // Week of Jan 3: 485 + 480 + 483 + 482 + 361 = 2,291 minutes x $14.25 / 60 = $544.11; taxes $59.58; cost $603.69.
  // Week of Jan 10: 480 + 477 + 480 + 361 = 1,798 minutes = $427.025, so $427.03. Both weeks: $971.14.
  const ned = { id: 'ned', n: 'Ned Oakes', rate: 14.25 },
    shifts = [
      ['2027-01-05', 485],
      ['2027-01-06', 480],
      ['2027-01-07', 483],
      ['2027-01-08', 482],
      ['2027-01-09', 361],
      ['2027-01-11', 480],
      ['2027-01-12', 477],
      ['2027-01-15', 480],
      ['2027-01-16', 361],
    ],
    days = { '2027-01-05': { total: 1000, tax: 70 }, '2027-01-09': { total: 1309.46, tax: 90 } },
    errand = { date: '2027-01-09', cat: 'Payroll', amt: 30, note: 'Ned, Saturday errand', src: 'payout:x1' };
  const grace = async (day, exp, o = {}) => {
    const s = await store(day, { state: 'Georgia', opened: '2009-06-01', days, exp });
    await staff(s, {
      team: [ned],
      period: { freq: 'biweekly', anchor: '2027-01-03', lag: 5, at: '2027-01-02' },
      punches: o.noClock
        ? []
        : shifts
            .filter(x => x[0] < day)
            .map(([d, m]) => ['ned', d + 'T10:00:00', new Date(Date.parse(d + 'T10:00:00') + m * 6e4).toISOString()]),
      settings: { sui: 2.7, suiSet: true, suiBase: 9500 },
    });
    await js(s, () => {
      const S = SSApp.state();
      S.duties[S.site].a = {};
      SSApp.save(true);
    });
    return s;
  };
  const labor = async s => {
    await s.go('#/week/2027-01-03');
    await s.page.waitForSelector('main table', { timeout: 30000 });
    t = flat(await s.page.locator('main').innerText());
    return +(/Labor(?: \([^)]*\))? \$([\d,.]+)/.exec(t) || [0, '-1'])[1].replace(/,/g, '');
  };
  const pay = s => js(s, () => SSApp.daySales.monthPay('2027-01-01', '2027-01-10').cost);

  // ---------- 1 ----------
  s = await grace('2027-01-10', [errand]);
  r = await labor(s);
  ok(near(r, 633.69), '1. $603.69 of clocked labor + $30.00 = $633.69, not $30.00: ' + r);
  has(t, /\$30\.00 is added on top of the time clock/, '1. Weekly says so');
  ok(near(await pay(s), 603.69), '1. Money keeps the clocked $603.69 next to the $30.00 in Expenses: ' + (await pay(s)));
  await tap(s, 'main .payask button', 'Yes, same pay');
  r = await labor(s);
  ok(near(r, 603.69), '1. the same pay counts once: $603.69: ' + r);
  // the $30.00 is in Spent already, so $603.69 - $30.00 = $573.69 is added to it
  ok(near(await pay(s), 573.69), '1. and once on Money: ' + (await pay(s)));
  await tap(s, 'main .payexpsay button', 'Undo');
  await tap(s, 'main .payask button', 'No, it is other pay');
  ok(near(await labor(s), 633.69), '1. "No, it is other pay" keeps both');
  await s.done();
  // typed as an expense and clocked: $560 is about the week's $544.11, so it stands for it, once
  s = await grace('2027-01-10', [{ date: '2027-01-09', cat: 'Payroll', amt: 560, note: 'Weekly pay' }]);
  ok(near(await labor(s), 560), '1. a payroll expense the size of the pay is not added to the clock');
  ok((await pay(s)) === 0, '1. nor on Money');
  await s.done();
  // a store that never uses the clock
  s = await grace('2027-01-10', [{ date: '2027-01-09', cat: 'Payroll', amt: 30 }], { noClock: true });
  ok(near(await labor(s), 30), '1. with no time clock the expense is the labor');
  await s.done();

  // ---------- 2, 4, 8: two weeks on a pay run, paid, then the taxes ----------
  s = await grace('2027-01-22', [errand]);
  t = await s.go('#/payroll/per.2027-01-03');
  ok(!/2\.1% in California/.test(t), '8. no California rate in a Georgia pay run');
  ok(!/before the app/i.test(t), '8. $30.00 paid in the app is not pay from before it');
  await tap(s, 'main button', 'Save this pay run');
  await tap(s, 'main button', 'No, it is other pay');
  t = flat(await s.page.locator('main').innerText());
  ok(!/before the app|Before this pay run/i.test(t), '8. nor once it is other pay');
  await js(s, () => {
    const x = SSApp.state().payroll.runs[0].rows[0];
    x.wh = { fit: 38.12, fica: 74.29, sit: 42.1 };
    x.whOk = true;
  });
  await s.page.locator('main form.paidform button[type=submit]').click();
  await wait(s, 900);
  const due = () =>
    js(s, () => Object.fromEntries(SSApp.payroll.taxDue().map(e => [e.k, [e.amt, e.due, e.say(e.amt, e)]])));
  const taxes = () =>
    js(s, () =>
      SSApp.state()
        .exp.filter(x => x.cat === 'Payroll taxes')
        .map(x => [x.amt, !x.notSent]),
    );
  r = await due();
  // $74.29 + $38.12 + $74.29 = $186.70. Other pay: $30 x 15.3% = $4.59.
  ok(r.fed[0] === 186.7 && r.fed[1] === '2027-02-16', '2. federal deposit $186.70 by Feb 16: ' + r.fed);
  ok(r.more && r.more[0] === 4.59, '2. Social Security and Medicare on the $30.00: $4.59: ' + r.more);
  // $971.14 x 2.7% = $26.22, and $30.00 x 2.7% = $0.81
  ok(r.sui && r.sui[0] === 27.03 && r.sui[1] === '2027-04-30', '2. state unemployment $27.03 by Apr 30: ' + r.sui);
  // ($971.14 + $30.00) x 0.6% = $6.01
  ok(r[940][0] === 6.01 && r[940][1] === '2028-01-31', '2. federal unemployment $6.01: ' + r[940]);
  has(r[940][2], /for 2027 by Jan 31, 2028/, '4. Form 940 for 2027 is due in 2028');
  t = flat(await s.page.locator('main').innerText());
  has(t, /\$74\.29 of it not deposited yet; due by Feb 16, 2027; \$32\.05 of unemployment taxes go later/, '2. what is due Feb 16');
  await tap(s, '.sentrow button', 'I sent it');
  r = await due();
  ok(!r.fed && r.sui[0] === 27.03 && r[940][0] === 6.01, '2. the federal deposit sent leaves both unemployment taxes');
  ok(JSON.stringify(await taxes()) === '[[74.29,true],[26.22,false],[5.83,false]]', '2. Expenses: ' + JSON.stringify(await taxes()));
  // $186.70 + $4.59 = $191.29 for the quarter
  has(r.q[2], /about \$191\.29 \(with the \$30\.00 of pay in Expenses\) by Apr 30, 2027 \(\$186\.70 of it is already sent\)/, '2. Form 941');
  await s.shot('2-sent');
  const row = re => s.page.locator('.sentrow').filter({ hasText: re });
  await row(/State unemployment/).getByText('I sent it').click();
  await wait(s, 900);
  r = await due();
  ok(!r.sui && r[940][0] === 6.01, '2. state unemployment sent leaves the federal one');
  ok(JSON.stringify(await taxes()) === '[[74.29,true],[26.22,true],[5.83,false]]', '2. its expense is sent too');
  await row(/State unemployment/).getByText('Undo').click();
  await wait(s, 900);
  await row(/Federal deposit/).getByText('Undo').click();
  await wait(s, 900);
  r = await due();
  ok(r.fed[0] === 186.7 && r.sui[0] === 27.03, '2. Undo puts both back');
  ok((await taxes()).every(x => !x[1]), '2. and marks the expenses not sent');
  t = await s.go('#/money');
  ok(!/from earlier months/.test(t), '8. no "earlier months" for a store with none here');
  await s.done();

  // ---------- 3: Joy, 5 hours at $15 = $75 from the drawer; 7.65% + 0.6% = $6.19 ----------
  s = await store('2027-01-08', {
    state: 'New Hampshire',
    opened: '2026-12-12',
    days: { '2027-01-02': { total: 100, tax: 0 } },
    exp: [{ date: '2027-01-02', cat: 'Payroll', amt: 75, note: 'Joy helped 5 hours (cash from the drawer)', src: 'payout:j1' }],
    sessions: [{ id: 'd1', who: 'Lena', inAt: '2027-01-02T09:00:00', outAt: '2027-01-02T17:00:00', events: [{ id: 'j1', k: 'payout', amt: 75, note: 'Joy helped 5 hours', at: '2027-01-02T15:00:00' }] }],
  });
  await staff(s, {
    team: [{ id: 'joy', n: 'Joy Park', rate: 15 }],
    period: { freq: 'weekly', anchor: '2026-12-27', lag: 5, at: '2026-12-27' },
    punches: [['joy', '2027-01-02T10:00:00', '2027-01-02T15:00:00']],
  });
  const box = () =>
    js(s, () => {
      const was = SSApp.drawerOn();
      const x = SSApp.drawerPaidBox('2027-01-01', '2027-01-31', () => 0);
      return [was, x ? x.textContent : ''];
    });
  await s.go('#/payroll/per.2026-12-27');
  await tap(s, 'main button', 'Save this pay run');
  await tap(s, 'main button', 'Yes, same pay');
  r = await box();
  ok(r[0] && r[1] === '', '3. nothing to add again once it is a pay run\'s: ' + JSON.stringify(r));
  t = await s.go('#/money');
  has(t, /\$0\.00 pay \+ about \$6\.19 employer taxes/, '3. what is left is $6.19 of taxes');

  // ---------- 6: Money's figures add up ----------
  await js(s, () => {
    const S = SSApp.state();
    S.tax.opened = '2027-01-02';
    for (let d = 2; d < 9; d++) S.cashflow[S.site].days['2027-01-0' + d] = { total: 100, tax: 0 };
    SSApp.save(true);
  });
  await s.go('#/home');
  await s.go('#/money');
  r = await js(s, () => [...document.querySelectorAll('main .grid.g3 .stat')].map(x => x.innerText.replace(/\s+/g, ' ')));
  const num = re => +((r.find(x => re.test(x)) || '').match(/\$([\d,.]+)/) || [0, 'NaN'])[1].replace(/,/g, '');
  const cost = num(/^Cost of what you sold/);
  ok(cost > 0 && near(num(/^Sales in/) - num(/^Spent/) - cost, num(/^Left/)), '6. sales - spent - item costs = left: ' + r);
  await s.done();

  // ---------- 5, 8: Feb 1 ----------
  s = await grace('2027-02-01', [errand]);
  r = await js(s, () => ({
    f: SSApp.daySales.stFreqUse(),
    d: SSDuties.dueDates(SSDuties.duties().find(x => x.id === 'salestaxother'), '2027-02-01', '2027-04-30'),
  }));
  // Georgia: the 20th of the next month; Feb 20 and Mar 20, 2027 are Saturdays
  ok(r.f === 'month' && r.d.join() === '2027-02-22,2027-03-22,2027-04-20', '5. Owner duties use the same monthly guess: ' + JSON.stringify(r));
  await s.go('#/money/close');
  await wait(s, 2500);
  has(flat(await s.page.locator('main .monthclose').innerText()), /Only \$30\.00 of other pay is logged for January/, '8. the errand is not January\'s pay');
  ok((await s.page.locator('main .closetop').count()) === 1, '8. the line at the top before closing');
  await tap(s, 'main .closebtn', 'Close January');
  if (await s.page.locator('main .closeask button').count()) await tap(s, 'main .closeask button', 'Close anyway');
  await wait(s, 2500);
  t = flat(await s.page.locator('main').innerText());
  ok(!/Close January: \d of 5/.test(t) && /January closed/.test(t), '8. it follows the close with no reload');
  await s.done();
  s = await store('2027-01-04', { state: 'Minnesota', opened: '2027-01-02', days: { '2027-01-02': { total: 86.5, tax: 0 } } });
  r = await js(s, async () => {
    const v = document.createElement('div');
    SSApp.ownerHooks.forEach(f => {
      try {
        f(v);
      } catch (e) {}
    });
    await new Promise(r => setTimeout(r, 1500));
    return [v.textContent, SSApp.books.nextTaxDate('2027-01-04').date];
  });
  ok(r[1] === '2027-04-15' && /Next estimated tax payment \(Q1\): Apr 15, 2027/.test(r[0]), '5. People says Money\'s next date: ' + r[1]);

  // ---------- 7: 7 hours a week at $14: $98 x 52 / 12 = $424.67, x 1.0825 = $459.70 ----------
  await staff(s, {
    team: [{ id: 'sky', n: 'Sky', rate: 14 }],
    period: { freq: 'weekly', anchor: '2027-01-03', lag: 5, at: '2027-01-03' },
    sched: [['Sky', '2027-01-05', '11:00', '18:00']],
  });
  t = await s.go('#/team');
  has(t, /About \$460 a month with employer taxes/, '7. Team uses the Timesheets rate');
  r = await js(s, () => SSShifts.payFor(14.25, 1798).pay);
  ok(r === 427.03, '7. half a cent rounds up: ' + r);
  await s.done();

  ok(!errs.length, 'no script errors: ' + errs.join(' | '));
  await b.close();
  process.exit(fails ? 1 : 0);
})();
