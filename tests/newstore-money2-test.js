// Run: node tests/newstore-money2-test.js [screenshot folder]
// A brand-new store's numbers agree from screen to screen. Made-up names and numbers.
//   1. One day of sales: the income tax is one number on Money and Weekly, and nothing is stretched to a year
//   2. Pay for hours brought in comes off as an estimate, once, and never lands in the books
//   3, 4, 11. Another state: no Wisconsin unemployment rate, its own sales tax words, its usual due day
//   5, 6. The first drawer count is not judged; no missed counts from before the store used the app
//   7. A total typed before sales tax is kept with the tax in it; typed cash beside the drawer's
//   8, 9. Not open yet: no months to chase, and stock on the shelf is not a cost; one tax rate
//   10. A closed day says so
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
  let s, t;

  // ---------- 1: one sales day ----------
  s = await store('2027-01-02', { state: 'Wisconsin', opened: '2027-01-02', days: { '2027-01-02': { total: 441.2, tax: 23 } } });
  await js(s, () => {
    const S = SSApp.state();
    S.shifts.punches[S.site] = [];
    S.shifts.sched[S.site] = [];
  });
  const money = await s.go('#/money');
  await s.go('#/week');
  const now = s.page.locator('main button, main a', { hasText: 'This week so far' });
  if (await now.count()) await now.first().click();
  await s.page.waitForTimeout(2500);
  const week = flat(await s.page.locator('main').innerText());
  await s.shot('1-weekly');
  const say = x => (x.match(/(?:Put aside|about|:|and|\+) \$([\d,]+(?:\.\d\d)?) (?:for )?income tax/) || [])[1] || '';
  console.log('   Money: ' + say(money) + ' | Weekly: ' + say(week));
  const near = (a, c) => Math.abs(Math.round(parseFloat(a)) - Math.round(parseFloat(c))) <= 1;
  ok(say(money) && say(week) && near(say(money), say(week)), '1. Money and Weekly say the same income tax');
  ok(parseFloat(say(money)) < 418 * 0.5, '1. it is a share of one day, not of a stretched year');
  await s.done();

  // ---------- 2: hours brought in ----------
  s = await store('2027-01-02', { opened: '2026-12-01', days: { '2026-12-05': { total: 10700, tax: 700 } } });
  const pay = await js(s, () => {
    SSApp.demo = false;
    const S = SSApp.state(),
      x = S.site;
    S.shifts.punches[x] = [];
    S.pay = Object.assign({}, S.pay, { oldHours: { [x]: { jo: { n: 'Jo Test', d: { '2026-12-05': 8, '2026-12-06': 8 }, p: { '2026-12-05': 120, '2026-12-06': 120 } } } } });
    const ask = () => SSApp.bringPay('2026-12-01', '2026-12-31', x),
      a = ask();
    S.exp = [{ id: 'p', site: x, date: '2026-12-31', cat: 'Payroll', amt: 240 }];
    const b = ask();
    S.exp = [];
    S.tier = 'staff';
    const c = ask();
    S.tier = 'owner';
    return { a, b, c, say: SSApp.oldPaySay(a) };
  });
  ok(pay.a.pay === 240 && pay.a.hours === 16, '2. 16 hours brought in are about $240');
  ok(pay.b === null, '2. not when Payroll is logged for the month');
  ok(pay.c === null, '2. not for someone who may not see pay');
  ok(/^about \$240 pay for the hours you brought in/.test(pay.say), '2. it says what it is: ' + pay.say);
  await js(s, () => SSApp.daySales.showLast());
  t = await s.go('#/money');
  await s.shot('2-money');
  ok(/Taken off as an estimate:[^.]*about \$240 pay for the hours you brought in/.test(t), '2. Money takes it off, labelled');
  ok(await js(s, () => SSApp.state().exp.length === 0), '2. nothing is added to Expenses');
  await s.done();

  // ---------- 3, 4, 11: other states ----------
  s = await store('2027-01-10', { state: 'Minnesota', opened: '2027-01-02', days: { '2027-01-09': { total: 214, tax: 14 } } });
  const su = await js(s, async () => {
    const mn = SSApp.payroll.suiNow();
    SSApp.state().payroll.settings = Object.assign({}, SSApp.state().payroll.settings, { sui: 1.2, suiSet: true });
    const own = SSApp.payroll.suiNow();
    delete SSApp.state().payroll.settings.suiSet;
    SSApp.state().payroll.settings.sui = 3.05;
    await SSApp.facts.set('business.state', 'Wisconsin');
    return { mn: mn.pct, own: own.pct, wi: SSApp.payroll.suiNow() };
  });
  ok(su.mn == null && su.own === 1.2, '3. Minnesota: no unemployment rate until the owner types one');
  ok(su.wi.pct === 3.05 && su.wi.base === 14000, '3. Wisconsin keeps its own');
  const rs = await js(s, () => ['MI', 'MN', 'IA'].map(SSApp.stateRateSay));
  ok(/6%/.test(rs[0]) && /No city or county/.test(rs[0]), '4. ' + rs[0]);
  ok(/your county or city/.test(rs[1]) && /your county or city/.test(rs[2]), '4. ' + rs[1] + ' ' + rs[2]);
  const days = {};
  for (const st of ['Minnesota', 'Michigan', 'Iowa']) {
    await js(s, x => SSApp.facts.set('business.state', x), st);
    days[st] = await js(s, () => SSApp.daySales.stDueOn('2027-02-01'));
  }
  ok(
    days.Minnesota === '2027-04-20' && days.Michigan === '2027-04-20' && days.Iowa === '2027-04-30',
    '11. the first quarter is due: ' + JSON.stringify(days),
  );
  await s.go('#/money');
  t = flat(await js(s, () => document.querySelector('main').textContent));
  await s.shot('11-salestax');
  ok(/usual date, check your letter/.test(t), '11. shown as the usual date');
  await s.done();

  // ---------- 5, 6: the first drawer count ----------
  s = await store('2027-01-02', { opened: '2026-12-01' });
  await js(s, () => {
    const S = SSApp.state();
    S.till.sites = {};
    S.cashflow[S.site].days = { '2026-12-28': { total: 100, cash: 50, via: 'import', src: 'import' } };
  });
  t = await s.go('#/till');
  await s.shot('5-till');
  ok(!/should (start with|hold|be)[^.]*\$150/.test(t), '5. nobody set $150, so it is not asked for');
  ok((await js(s, () => SSApp.tillMissedCounts().length)) === 0, '6. no missed counts before the first day here');
  await s.done();

  // ---------- 7: before sales tax ----------
  const sess = { id: 's1', who: 'Owner', inAt: '2027-01-09T18:00:00.000Z', closeAt: '2027-01-09T21:00:00.000Z', inTotal: 150, inWant: 150, sales: 80, diff: 0, events: [] };
  s = await store('2027-01-09', { opened: '2027-01-02', sessions: [sess] });
  await s.go('#/sales');
  const f = s.page.locator('main form.card').first();
  await f.locator('input[name=total]').fill('200');
  await f.locator('input[name=cash]').fill('140');
  ok(/has \$80\.00 in cash sales\. You typed \$140\.00/.test(flat(await f.innerText())), '7. a cash that differs from the drawer is pointed out');
  await f.locator('input[name=cash]').fill('80');
  ok(!/in cash sales\. You typed/.test(flat(await f.innerText())), '7. and not when it agrees');
  await f.locator('input[name=preTax]').check();
  ok(/\$200\.00 \+ \$14\.00 sales tax = \$214\.00/.test(flat(await f.innerText())), '7. before tax: it shows the sum');
  await s.shot('7-sales');
  await f.locator('button[type=submit]').click();
  await s.page.waitForTimeout(1500);
  const kept = await js(s, () => SSApp.state().cashflow[SSApp.state().site].days['2027-01-09']);
  ok(kept && kept.total === 214 && kept.tax === 14, '7. kept with the tax in it: ' + JSON.stringify(kept));
  await s.done();

  // ---------- 8, 9: not open yet ----------
  s = await store('2027-02-03', { exp: [{ date: '2027-01-05', cat: 'Inventory purchases', amt: 3000, payee: 'Ingram' }] });
  const no = await js(s, async () => {
    SSApp.state().tax.notOpen = '2027-01-01';
    const c = await SSApp.books.compute(2027, 'all');
    return { open: SSApp.books.notOpenYet(), miss: c.monthsMissing.length, cogs: c.cogs, src: c.cogsSrc, rate: Math.round(SSApp.books.defaultRate() * 100) };
  });
  ok(no.open && no.miss === 0, '8. no "No sales yet for" months');
  ok(no.cogs === 0 && no.src === 'unsold', '9. $3,000 on the shelf is not a cost yet');
  t = await s.go('#/money');
  ok(!/Close January/.test(t), '8. Money does not ask to close January');
  t = await s.go('#/home');
  ok(!/Yesterday.s sales show here|Close January/.test(t), '8. nor does Today');
  t = await s.go('#/books');
  await s.shot('9-books');
  ok(!/every dollar of stock you bought this year counts/.test(t) && /counts when it sells/.test(t), '9. Tax year says one thing about stock');
  await js(s, () => (SSApp.state().decisions = []));
  await s.go('#/decide/open');
  const rate = await js(s, () => ((SSApp.state().decisions || [])[0] || { nums: {} }).nums.rate);
  ok(rate === no.rate, '9. the opening plan starts from the same tax rate: ' + rate + '%');
  await s.done();

  // ---------- 10: closed on Sunday and Monday ----------
  s = await store('2027-01-10', { opened: '2027-01-02' });
  const shut = await js(s, async () => {
    SSApp.state().shifts.punches[SSApp.state().site] = [];
    const h = ['10:00', '18:00'];
    await SSApp.facts.set('hours.week', { sun: null, mon: null, tue: h, wed: h, thu: h, fri: h, sat: h });
    SSApp.setRegister('other');
    return SSApp.daySales.soFar();
  });
  ok(shut && shut.t === 'Closed today. Next open Tuesday at 10 AM.', '10. ' + (shut && shut.t));
  await s.done();

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
