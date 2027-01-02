// Run: node tests/newstore-money3-test.js [screenshot folder]
// A brand-new store's money, third round. Made-up names; every expected figure is worked out by hand in a comment.
//   1. Pay handed over from the drawer and then put on a pay run counts once
//   2. Free to spend takes off the stock bought that week
//   3. Payroll tax already sent leaves "still to send"; the day typed shows; state withholding is named
//   4. The first income tax payment stays the same when only the month turns
//   5, 13. Pay in a paid pay run is not "not counted"; the printed month has no $0.00 pay line
//   6. Close month and Tax year say why their profits differ
//   7. Timesheets, Weekly and the pay run add the same employer taxes
//   8. Hours in the payroll file give the pay beside them; the pay stub shows rate, overtime and the year so far
//   9. A scheduled shift with no clock-in is said next to the number
//   10. One month of rent typed is that month's rent, not a fifth of it
//   11. Two owners: Form 1065, no Schedule C
//   12. A usual week leaves out days nobody typed; the headline names the month the card shows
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

  // ---------- 1, 7: $48 from the drawer, then the pay run ----------
  // Sales 86.50, used books 12.00, pay 48.00, employer taxes 48 x 8.25% (7.65% + 0.6%) = 3.96.
  // Left: 86.50 - 12 - 48 - 3.96 = 22.54. Form 941: 48 x 15.3% = 7.34 (it said 14.68).
  const ana = { id: 'ana', n: 'Ana', rate: 12 };
  s = await store('2027-01-08', {
    opened: '2027-01-02',
    days: { '2027-01-02': { total: 86.5, tax: 0 } },
    exp: [
      { date: '2027-01-02', cat: 'Inventory purchases', amt: 12 },
      { date: '2027-01-02', cat: 'Payroll', amt: 48, note: 'Ana (cash from the drawer)', src: 'payout:1' },
    ],
  });
  await staff(s, {
    team: [ana],
    period: { freq: 'weekly', anchor: '2026-12-27', lag: 5, at: '2026-12-27' },
    punches: [['ana', '2027-01-02T10:00:00', '2027-01-02T14:00:00']],
  });
  r = await js(s, () => ({ k: SSApp.PAYROLL_TAX, w: SSApp.withTax(48) }));
  ok(r.k === 0.0825 && r.w === 51.96, '7. $48 costs $51.96 before there is a pay run, as on the pay run: ' + JSON.stringify(r));
  t = await s.go('#/payroll/per.2026-12-27');
  has(t, /asks if it is the same pay/, '1. the pay run says the $48 will be asked about');
  ok(!/Before this pay run/.test(t), '1. and does not read it as pay from before the app');
  await s.page.locator('main button', { hasText: 'Save this pay run' }).click();
  await s.page.waitForTimeout(800);
  t = flat(await s.page.locator('main').innerText());
  await s.shot('1-ask');
  has(t, /Is this \$48\.00 the pay for this run\?/, '1. it asks');
  await s.page.locator('main form.paidform button[type=submit]').click();
  ok(await js(s, () => SSApp.state().payroll.runs[0].status === 'ready'), '1. it is not marked paid before the answer');
  await s.page.locator('main button', { hasText: 'Yes, same pay' }).click();
  await s.page.waitForTimeout(500);
  const left = () => js(s, async () => (await SSApp.daySales.thisMonth(false)).left);
  ok((await left()) === 22.54, '1. left is $22.54 once it is the same pay: ' + (await left()));
  await s.page.locator('main form.paidform button[type=submit]').click();
  await s.page.waitForTimeout(800);
  r = await js(s, () => ({
    wages: SSApp.state().exp.filter(x => x.cat === 'Payroll').reduce((a, x) => a + x.amt, 0),
    q: SSApp.payroll.taxDue().find(e => e.k === 'q').amt,
  }));
  ok(r.wages === 48 && r.q === 7.34, '1. Payroll is $48 and Form 941 $7.34: ' + JSON.stringify(r));
  ok((await left()) === 22.54, '1. and left is still $22.54 once paid: ' + (await left()));
  t = await s.go('#/payroll/per.2026-12-27');
  has(t, /was already in Expenses/, '1. the paid run says so');
  await s.page.locator('main .samepay button', { hasText: 'Undo' }).click();
  await s.page.waitForTimeout(500);
  ok(
    (await js(s, () => SSApp.state().exp.filter(x => x.cat === 'Payroll').reduce((a, x) => a + x.amt, 0))) === 96,
    '1. Undo makes them two pays again',
  );
  await s.done();

  // ---------- 2: stock bought and Free to spend ----------
  // 3,355.02 - 2,300 stock - 1,400 rent - 793.01 pay = -1,137.99. The week before has no stock bought.
  s = await store('2027-01-09', {
    opened: '2027-01-01',
    days: { '2027-01-02': { total: 500, tax: 0 }, '2027-01-05': { total: 3355.02, tax: 0 } },
    exp: [
      { date: '2027-01-06', cat: 'Inventory purchases', amt: 2300, payee: 'Ingram' },
      { date: '2027-01-05', cat: 'Rent or mortgage', amt: 1400 },
      { date: '2027-01-08', cat: 'Payroll', amt: 793.01 },
    ],
  });
  await staff(s, {});
  r = await js(s, () => SSApp.weekFree());
  ok(r && Math.abs(r.v + 1137.99) < 0.006, '2. free to spend is -$1,137.99: ' + JSON.stringify(r));
  await js(s, () => (location.hash = '#/week/2027-01-03'));
  await s.page.waitForTimeout(3000);
  t = flat(await s.page.locator('main').evaluate(e => e.textContent));
  await s.shot('2-week');
  has(t, /Paid out this week: \$3,700\.00 \(January rent; stock bought \$2,300\.00\)/, '2. the stock is named');
  await s.done();

  // ---------- 3, 5, 6, 8, 13: a paid pay run, state rate 1% ----------
  // June: gross 1,426.30. Store's share: 1,426.30 x 7.65% = 109.11,
  // x 0.6% = 8.56, x 1% = 14.26; together 131.93. Held back: 87.31 federal + 109.11 = 196.42, and 36.00 state.
  // Deposited: the store's share. Still to send: 196.42 + 36.00 = 232.42.
  // Jan 4 to 21: 17 days x 380 + 495.02 = 6,955.02
  const sold = {};
  for (let d = 4; d <= 21; d++) sold['2027-01-' + String(d).padStart(2, '0')] = { total: d === 21 ? 495.02 : 380, tax: 0 };
  const june = { id: 'june', n: 'June Ferris', rate: 17 },
    run = {
      id: 'r1',
      start: '2027-01-03',
      end: '2027-01-16',
      payday: '2027-01-21',
      status: 'paid',
      paid: { gross: 1426.3, tax: 131.93, fee: 0, on: '2027-01-21', taxOn: '2027-01-21', at: '2027-01-21T15:00:00Z' },
      rows: [
        {
          id: 'june',
          n: 'June Ferris',
          name: 'June Ferris',
          rate: 17,
          // 80 h x 17 = 1,360.00, and 2 h 36 min x 25.50 = 66.30
          reg: 4800,
          ot: 156,
          gross: 1426.3,
          weeks: [{ wk: '2027-01-03', reg: 4800, ot: 156, rate: 17, gross: 1426.3 }],
          wh: { fit: 87.31, sit: 36, fica: 109.11, other: 0 },
          whOk: true,
        },
      ],
    },
    granite = {
      state: 'Vermont',
      opened: '2027-01-04',
      days: sold,
      exp: [
        { date: '2027-01-06', cat: 'Inventory purchases', amt: 2300, payee: 'Ingram' },
        { date: '2027-01-05', cat: 'Rent or mortgage', amt: 1400 },
        { date: '2027-01-21', cat: 'Payroll', amt: 1426.3, src: 'payroll:r1' },
        { date: '2027-01-21', cat: 'Payroll taxes', amt: 131.93, src: 'payroll:r1' },
      ],
    },
    hal = async day => {
      s = await store(day, granite);
      await staff(s, {
        team: [june],
        period: { freq: 'biweekly', anchor: '2027-01-03', lag: 5, at: '2027-01-03' },
        runs: [run],
        settings: { sui: 1, suiSet: true },
      });
    };
  await hal('2027-01-21');
  r = await js(s, () => ({
    due: SSApp.payroll.taxDue().filter(e => e.k !== 'q').map(e => [e.k, e.amt]),
    k: SSApp.withTax(1426.3),
  }));
  ok(JSON.stringify(r.due) === '[["fed",196.42],["sit",36]]', '3. still to send: $196.42 and $36.00 state: ' + JSON.stringify(r.due));
  ok(r.k === 1558.23, '7. $1,426.30 with $131.93 of taxes, as on the pay run: ' + r.k);
  const jan = await js(s, async () => (await SSApp.books.taxDue()).amount);
  t = await s.go('#/payroll/per.2027-01-03');
  await s.shot('3-paid');
  has(t, /\(deposited Jan 21, 2027\)/, '3. the day typed shows');
  await s.page.locator('.sentrow button', { hasText: 'I sent it' }).first().click();
  await s.page.waitForTimeout(500);
  await s.page.locator('.sentrow button', { hasText: 'I sent it' }).first().click();
  await s.page.waitForTimeout(500);
  ok(await js(s, () => !SSApp.payroll.taxDue().filter(e => e.k !== 'q').length), '3. marked sent, nothing is left to send');
  // 8: 156 min is 2.60 h; 2.60 x 25.50 + 80 x 17 = 66.30 + 1,360 = 1,426.30. 83 min is 1.38 h (it read 1.4)
  r = await js(s, () => {
    const run = SSApp.state().payroll.runs[0],
      two = JSON.parse(JSON.stringify(run));
    two.rows[0].weeks[0].ot = 83;
    return { csv: SSApp.payroll.byWeekCsv(two), stub: SSApp.payroll.stubHtml(run, run.rows[0]) };
  });
  has(r.csv, /,80,1\.38,/, '8. overtime hours to two decimals');
  const stub = flat(r.stub.replace(/<[^>]+>/g, ' '));
  has(stub, /Regular: 80 hours at \$17\.00 an hour \$1,360\.00/, '8. the stub has the rate');
  has(stub, /Overtime: 2\.6 hours at \$25\.50 an hour \$66\.30/, '8. and the overtime');
  has(stub, /This year so far \(2027\) Pay before taxes \$1,426\.30/, '8. and the year so far');
  await s.done();
  await hal('2027-02-01');
  // 6,955.02 - 2,300 - 1,400 - 1,426.30 - 131.93 = 1,696.79 profit; the same sales, so the same payment
  const feb = await js(s, async () => (await SSApp.books.taxDue()).amount);
  ok(jan > 300 && feb === jan, '4. April: ' + jan + ' in January, ' + feb + ' on Feb 1');
  await js(s, () => SSApp.daySales.showLast());
  t = await s.go('#/money');
  await s.shot('5-money');
  has(t, /\$1,697\s*left in January/, '5. January is $1,697');
  ok(!/no clock-ins or shifts/.test(t), '5. June is not "not in Left over"');
  has(t, /Tax year takes off the \$2,300\.00 of stock you bought instead, so its profit is higher/, '6. Close says why Tax year differs');
  r = await js(s, async () => {
    let out = '';
    window.open = () => ({ document: { write: x => (out += x), close() {} }, focus() {}, print() {} });
    document.querySelector('main .monthprint').click();
    return out;
  });
  r = flat(r.replace(/<[^>]+>/g, ' '));
  has(r, /Payroll \$1,426\.30/, '13. the print has the payroll');
  ok(!/Pay \(with employer taxes\) \$0\.00/.test(r), '13. and no $0.00 pay line');
  t = await s.go('#/books');
  await s.shot('6-books');
  // usual item costs on 6,955.02 (46.6% kept) are 3,713.98, more than the 2,300 bought: profit is not "too low"
  ok(!/show low\.|low until you add shelf/.test(t) && /so profit may show high/.test(t), '6. Tax year does not call it low');
  t = await s.go('#/money');
  ok(!/likely too low|probably too LOW/.test(t), '6. nor does Money');
  await s.done();

  // ---------- 9: two shifts, one clock-in ----------
  // Lund, $22: clocked in Monday 8 h; scheduled Tuesday 8.5 h and Wednesday 8.5 h too: 17 h x 22 x 1.0825 = 404.86
  s = await store('2027-01-08', { opened: '2027-01-02', days: { '2027-01-04': { total: 4000, tax: 0 } } });
  await staff(s, {
    team: [{ id: 'lund', n: 'Lund', rate: 22 }],
    punches: [['lund', '2027-01-04T09:00:00', '2027-01-04T17:00:00']],
    sched: [
      ['Lund', '2027-01-04', '09:00', '17:00'],
      ['Lund', '2027-01-05', '09:00', '17:30'],
      ['Lund', '2027-01-06', '09:00', '17:30'],
    ],
  });
  t = await s.go('#/money');
  has(t, /2 scheduled shifts have no clock-in \(17 h, about \$405 with employer taxes\)/, '9. Money says so');
  await s.go('#/week/2027-01-03');
  t = flat(await s.page.locator('main').innerText());
  await s.shot('9-week');
  has(t, /2 scheduled shifts have no clock-in \(17 h, about \$405 with employer taxes\)/, '9. Weekly says so');
  await s.done();

  // ---------- 10, 11: rent for one month; two owners ----------
  s = await store('2026-12-31', { opened: '2026-08-01', exp: [{ date: '2026-12-01', cat: 'Rent or mortgage', amt: 1850 }] });
  t = await s.go('#/books');
  const rent = () => s.page.evaluate(() => [...document.querySelectorAll('main tr')].map(x => x.innerText.replace(/\s+/g, ' ')).find(x => /^Rent or mortgage \$1,850\.00/.test(x)) || '');
  ok(/^Rent or mortgage \$1,850\.00 \$1,850\.00 Only 1 month typed\./.test(await rent()), '10. rent is $1,850 a month: ' + (await rent()));
  has(t, /Schedule C/, '11. one owner keeps Schedule C');
  await js(s, () => {
    const S = SSApp.state();
    S.duties[S.site].a = { entity: 'llc', owners: 'more' };
  });
  t = await s.go('#/books');
  await s.shot('11-books');
  has(t, /files Form 1065 and pays no income tax itself/, '11. two owners: Form 1065');
  ok(!/Write-offs by tax line \(Schedule C\)|Saves about/.test(t), '11. no Schedule C table');
  await s.done();

  // ---------- 12: a usual week; the month in the headline ----------
  // Open Mon to Sat, $100 each day, Dec 7 to 30; Dec 31 and Jan 1 not typed: 6 x 100 = 600
  const days = {};
  for (let d = new Date('2026-12-07T12:00:00Z'); d <= new Date('2026-12-30T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1))
    if (d.getUTCDay()) days[d.toISOString().slice(0, 10)] = { total: 100, tax: 0 };
  days['2027-01-02'] = { total: 100, tax: 0 };
  s = await store('2027-01-02', { opened: '2026-12-07', days });
  await staff(s, {});
  r = await js(s, () => SSApp.daySales.weekly());
  ok(r === 600, '12. a usual week is $600: ' + r);
  await js(s, () => {
    window.seen = [];
    new MutationObserver(() => {
      const x = document.querySelector('main .head .headline');
      const m = x && (x.innerText.match(/in December|this month \(Jan/) || [])[0];
      if (m && window.seen[window.seen.length - 1] !== m) window.seen.push(m);
    }).observe(document.body, { childList: true, subtree: true });
    location.hash = '#/money';
  });
  await s.page.waitForTimeout(5000);
  r = await js(s, () => window.seen);
  ok(r.length === 1, '12. the headline names one month: ' + JSON.stringify(r));
  await s.done();

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
