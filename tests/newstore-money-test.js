// Run: node tests/newstore-money-test.js [screenshot folder]
// A brand-new store's money and tax words. Made-up numbers, demo store.
//   1. Stock bought: Money, Tax year and the log-stock form agree, and say profit and tax look too low before a count
//   2. Opened Jan 2, 2027: no Jan 15, 2027 payment for 2026; the question fits someone who took a store over
//   3. Cash paid out of the drawer: one tap to Expenses, counted once
//   4. Close December with nothing logged: no ticks for bills and pay
//   5. Sales tax with no known due day: on Today, and the owner types the letter's date once
//   6-8. Today's headline, the drawer's "sales tax included", and links to Cash drawer
//   9. Pay under the store's state minimum wage asks first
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

  // ---------- 1 and 2: opened Jan 2, 2027, $300 of stock, $200 of sales ----------
  let s = await store('2027-01-10', {
    opened: '2027-01-02',
    days: { '2027-01-09': { total: 214, tax: 14 } },
    exp: [{ date: '2027-01-05', cat: 'Inventory purchases', amt: 300, payee: 'Ingram' }],
  });
  const due = await s.page.evaluate(() => SSApp.books.taxDue().then(d => ({ date: d.date, text: d.text })));
  ok(due.date === '2027-04-15', '2. the first payment is April 15, 2027, not one for 2026: ' + due.date);
  ok(/likely too low/.test(due.text) && !/Nothing owed/.test(due.text), '1. "' + due.text + '"');
  let t = await s.go('#/money');
  await s.shot('1-money');
  ok(!/Jan 15, 2027/.test(t), '2. Money names no Jan 15, 2027 payment');
  ok(/estimate is probably too LOW/.test(t), '1. Money warns next to the income tax');
  t = await s.go('#/home');
  ok(!/Jan 15, 2027/.test(t), '2. nor does Today');
  const own = flat(
    await s.page.evaluate(async () => {
      const v = document.createElement('div');
      SSApp.ownerHooks.forEach(f => f(v));
      await new Promise(r => setTimeout(r, 1500));
      return v.innerText;
    }),
  );
  ok(/Profit so far about -\$[\d,.]+/.test(own) && /likely too low\. All the stock/.test(own), '1. the Tax year card warns beside "Profit so far": "' + own.slice(own.indexOf('Tax year 2027'), own.indexOf('Tax year 2027') + 400) + '"');
  await s.page.evaluate(() => sessionStorage.setItem('ss-exp-prefill', JSON.stringify({ cat: 'Inventory purchases', from: 'stock' })));
  t = await s.go('#/expenses');
  ok(!/counts it when it sells/.test(t) && /until it has your Dec 31 stock count/.test(t), '1. the log-stock form says the same');
  await s.done();

  s = await store('2027-01-10', { days: {} });
  const old = await s.page.evaluate(() => SSApp.books.nextTaxDate('2027-01-10').date);
  ok(old === '2027-01-15', '2. a store open in 2026 keeps its Jan 15 payment: ' + old);
  await s.done();

  // ---------- 3, 7, 8: $12.40 of tape from the drawer ----------
  const sess = {
    id: 's1',
    who: 'Owner',
    inAt: '2027-01-09T15:00:00.000Z',
    closeAt: '2027-01-09T22:00:00.000Z',
    inTotal: 150,
    inWant: 150,
    diff: 0,
    events: [
      { id: 'p1', k: 'payout', amt: 12.4, note: 'Tape', at: '2027-01-09T18:00:00.000Z' },
      { id: 'p2', k: 'payout', amt: 5, note: 'Refund for Marge', at: '2027-01-09T18:30:00.000Z' },
    ],
  };
  const drawer = { opened: '2027-01-02', days: { '2027-01-09': { total: 214, tax: 14 } } };
  s = await store('2027-01-10', Object.assign({ sessions: [sess] }, drawer));
  t = await s.go('#/money');
  await s.shot('3-money');
  ok(/not in Spent yet: Tape: \$12\.40/.test(t) && !/Marge/.test(t), '3. Money lists the tape, not the refund');
  await s.page.locator('main .paidadd').first().click();
  await s.page.waitForTimeout(3000);
  let ex = await s.page.evaluate(() => SSApp.state().exp);
  ok(ex.length === 1 && ex[0].amt === 12.4 && ex[0].src === 'payout:p1', '3. one tap adds it once');
  t = await s.go('#/money');
  ok(/Spent:? \$12\.40|\$12\.40 Spent/.test(t) && !/not in Spent yet/.test(t), '3. Spent has it, and it is not asked again');
  t = await s.go('#/drawerlog');
  ok((await s.page.locator('main a[href="#/till"]').count()) > 0, '8. Drawer counts links to Cash drawer');
  await s.done();
  s = await store(
    '2027-01-10',
    Object.assign({ sessions: [sess], exp: [{ date: '2027-01-09', cat: 'Supplies', amt: 12.4, payee: 'Hardware store' }] }, drawer),
  );
  t = await s.go('#/money');
  ok(/Expenses already has \$12\.40 \(Hardware store/.test(t), '3. logged by hand too: asks if it is the same one');
  await s.page.locator('main .paidsame').click();
  await s.page.waitForTimeout(2500);
  ex = await s.page.evaluate(() => SSApp.state().exp);
  ok(ex.length === 1 && ex[0].src === 'payout:p1', '3. Yes, the same: still one expense');
  await s.done();

  // ---------- 7: the count-out ----------
  s = await store(
    '2027-01-10',
    Object.assign({}, drawer, {
      sessions: [Object.assign({}, sess, { closeAt: null, events: [], inAt: '2027-01-10T15:00:00.000Z' })],
    }),
  );
  t = flat((await s.go('#/till')) + ' ' + (await s.page.evaluate(() => document.querySelector('main').textContent)));
  ok(/Cash sales [^.]*\(\$\), sales tax included/.test(t), '7. the drawer says sales tax is included');
  await s.done();

  // ---------- 4: nothing logged in December ----------
  s = await store('2027-01-02', { opened: '2026-12-01', days: { '2026-12-05': { total: 107, tax: 7 } } });
  t = await s.go('#/money/close');
  await s.shot('4-close');
  ok(!/The usual monthly bills are logged/.test(t) && /No bills are logged for December yet/.test(t), '4. bills: not a tick');
  ok(!/✓ Pay runs/.test(t) && /! No pay is logged for December yet/.test(t), '4. pay: not a tick');
  await s.page.locator('main .nobills').first().click();
  await s.page.waitForTimeout(2500);
  await s.page.locator('main .nopay').first().click();
  await s.page.waitForTimeout(2500);
  t = flat(await s.page.locator('main').innerText());
  ok(!/No bills are logged for December yet|No pay is logged for December yet/.test(t), '4. the owner can say there was none');
  await s.done();

  // ---------- 5: Kansas, Q1 over, no due day known ----------
  s = await store('2027-04-25', { state: 'Kansas', opened: '2027-01-02', days: { '2027-03-10': { total: 214, tax: 14 } } });
  t = await s.go('#/home');
  await s.shot('5-today');
  ok(/Sales tax for Q1 2027: about \$14\.00 to send to the state/.test(t), '5. Today has the sales tax');
  await s.go('#/money');
  const box = s.page.locator('main .stletter');
  await box.locator('input').fill('2027-05-31');
  await box.locator('button').click();
  ok(!(await s.page.evaluate(() => SSApp.state().duties[SSApp.state().site].a.salesDay)), '5. another month is not saved as a day');
  await box.locator('input').fill('2027-04-30');
  await box.locator('button').click();
  await s.page.waitForTimeout(2000);
  await s.shot('5-money');
  const day = await s.page.evaluate(() => [
    SSApp.state().duties[SSApp.state().site].a.salesDay,
    SSApp.daySales.stDueOn('2027-02-01'),
  ]);
  ok(day[0] === 'last' && day[1] === '2027-04-30', '5. the date is kept: ' + day.join(', '));
  ok((await box.count()) === 0, '5. and not asked again');
  t = await s.go('#/home');
  ok(/send about \$14\.00 to the state by Apr 30, 2027/.test(t), '5. Today has the date');
  await s.done();

  // ---------- 6: a day just typed ----------
  s = await store('2027-01-10', { opened: '2027-01-02', days: { '2027-01-10': { total: 447.47, tax: 29.27 } } });
  t = await s.go('#/home');
  ok(/\$418 after sales tax, before stock( and staff)? costs/.test(t) && !/\$418 yours/.test(t), '6. the headline says what it is');
  await s.done();

  // ---------- 9: Michigan ----------
  s = await store('2027-01-10', { state: 'Michigan', opened: '2027-01-02' });
  const add = rate => s.page.evaluate(r => SSApp.teamAdd({ n: 'Jo' + r, pin: '77' + r, rate: r }), rate);
  await add(12);
  ok(/\$12\.00\/h is below Michigan's minimum wage of \$15\.00/.test(s.asked[0] || ''), '9. $12 in Michigan asks: "' + s.asked[0] + '"');
  await add(15);
  ok(s.asked.length === 1, '9. $15 does not');
  await s.page.evaluate(() => SSApp.facts.set('business.state', 'Iowa'));
  await add(13);
  ok(s.asked.length === 1, '9. a state we have not read stays quiet');
  await s.done();

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
