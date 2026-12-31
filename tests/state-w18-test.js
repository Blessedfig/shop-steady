// Run: node tests/state-w18-test.js [screenshot folder]
// Anchor 7 (a01, a03, a05, a06): every screen uses the store's own state and kind.
//   1. The "Sales tax: collect, file, pay" lesson for a Minnesota salon: Minnesota and 6.875%, no Wisconsin, ST-12,
//      5.5% or "printed price". A Wisconsin store keeps its Wisconsin lines. Wisconsin-only comic numbers are hidden.
//   2. "Can I pay my bills?": sales tax leaves on the filing periods and due dates Money uses (quarterly here, not
//      every month end), and the next estimated income tax payment is in it.
//   3. The restocking hint: no book figure for a salon, and no 55% guess.
//   4. Business details has the sales tax rate next to the state (the same one rate); Settings says it in one line.
//   5. Weekly summary: when one week uses the cost estimate and the other stock bought, both use the estimate and
//      stock bought is its own row; the part not taxed (services) is its own line; columns say their week.
//   6. Payroll setup for a Minnesota store: no Wisconsin forms.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: OUT ? 2 : 1 });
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
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-27T10:00:00') }); // a Sunday, four days before Q4 ends
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForTimeout(1200);
  const go = async (hash, wait) => {
    await page.evaluate(hs => {
      SSApp.state().tier = 'owner';
      SSApp.save(true);
      location.hash = '#/x';
      location.hash = hs;
      SSApp.route();
    }, hash);
    await page.waitForTimeout(wait || 1200);
  };
  const main = () => page.locator('main').innerText();
  const openAll = () => page.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true)));

  // ---------- 1. the sales tax lesson follows the store's state and kind ----------
  await page.evaluate(async () => {
    await SSApp.facts.set('business.state', 'MN');
    SSApp.setSiteType(SSApp.state().site, 'salon');
    SSApp.save(true);
  });
  await go('#/lesson/salestax', 1800);
  await openAll();
  await page.waitForTimeout(400);
  let t = await main();
  ok(/collect sales tax for Minnesota/.test(t), 'lesson: "you collect sales tax for Minnesota"');
  ok(/Minnesota state rate\s*6\.875%/.test(t), 'lesson: Minnesota state rate 6.875% from the state table');
  ok(!/Wisconsin|ST-12|5\.5%|Department of Revenue|My Tax Account/.test(t), 'lesson: no Wisconsin, ST-12, 5.5% or DOR for a Minnesota store');
  ok(!/printed price/.test(t), 'lesson: no "books with a printed price" for a salon');
  // fixw40 (r01): Minnesota's day is now read on its own site (facts.js DUE): the 20th
  ok(/In Minnesota, most returns are due by the 20th of the month after the period ends/.test(t), "lesson: Minnesota's own due day (read on its site)");
  await shot('1-lesson-mn');
  await page.evaluate(async () => {
    await SSApp.facts.set('business.state', 'WI');
  });
  await go('#/lesson/salestax', 1500);
  await openAll();
  t = await main();
  ok(/Form ST-12/.test(t) && /Wisconsin state rate/.test(t), 'lesson: a Wisconsin store keeps Form ST-12 and its Wisconsin rates');
  await page.evaluate(async () => {
    await SSApp.facts.set('business.state', 'MN');
  });

  // ---------- 2. forecast: the same periods and due dates as Money, plus estimated income tax ----------
  await go('#/money', 1500);
  const fc = await page.evaluate(() => {
    const S = SSApp.state(), site = S.site;
    S.duties = S.duties || {};
    S.duties[site] = S.duties[site] || {};
    S.duties[site].a = Object.assign(S.duties[site].a || {}, { salesTax: 'quarter', salesDay: '25' });
    S.cashflow = S.cashflow || {};
    S.cashflow[site] = Object.assign(S.cashflow[site] || {}, { bank: 5000, sales: 700, restockPct: 50 });
    SSApp.setStoreTax(6.875);
    const f = SSApp.cashForecast({ tax: { date: '2027-01-15', amount: 420, quarters: [] } });
    const ps = SSApp.daySales.stPeriods().filter(p => p.due >= '2026-12-27' && !p.paid);
    return { ev: f ? f.events.filter(e => /tax/i.test(e.t)) : null, q4: ps.map(p => [p.name, p.due, p.tax.amt]) };
  });
  const st = (fc.ev || []).filter(e => /^Sales tax/.test(e.t));
  ok(st.length > 0 && st.every(e => /Q\d 2027|Q4 2026/.test(e.t)), 'forecast: sales tax named by its quarter (' + st.map(e => e.t + ' ' + e.d).join(', ') + ')');
  ok(!st.some(e => /-(31|28)$/.test(e.d)), 'forecast: no month-end sales tax for a quarterly filer');
  const q4 = st.find(e => /Q4 2026/.test(e.t)), mq4 = fc.q4.find(p => p[0] === 'Q4 2026');
  ok(q4 && mq4 && q4.d === mq4[1], 'forecast: Q4 due on the day Money shows (' + (q4 && q4.d) + ' / ' + (mq4 && mq4[1]) + ')');
  ok(q4 && mq4 && Math.abs(q4.amt - (mq4[2] + ((700 / 7) * 6.875) / 100 * 5)) < 0.05, 'forecast: Q4 = collected so far + the rest of the quarter (' + (q4 && q4.amt.toFixed(2)) + ')');
  ok((fc.ev || []).some(e => /Estimated income tax/.test(e.t) && e.d === '2027-01-15' && e.amt === 420), 'forecast: the Jan 15 estimated income tax is in it');

  // ---------- 3. restocking hint fits the kind ----------
  await page.evaluate(() => {
    delete SSApp.state().cashflow[SSApp.state().site].restockPct;
    SSApp.save(true);
  });
  await go('#/cashflow', 1800);
  await openAll();
  t = await main();
  ok(!/New books usually cost/.test(t), 'forecast: no book figure for a salon');
  ok(/Type what your stock usually costs/.test(t), 'forecast: asks what the stock usually costs');
  ok((await page.evaluate(() => SSApp.cashNumbers().restockPct)) === 0, 'forecast: no 55% guess for a salon');
  await shot('3-forecast');

  // ---------- 4. the rate next to the state; one line in Settings ----------
  await page.evaluate(() => SSApp.setStoreTax(null));
  await go('#/bizinfo', 1800);
  const box = page.locator('#taxrate input[type=number]');
  ok((await box.count()) === 1, 'Business details: a sales tax rate box next to the state');
  ok(/Minnesota's state rate is 6\.875%/.test(await page.locator('#taxrate').innerText()), 'Business details: the state rate offered to confirm');
  await box.fill('7.875');
  await box.dispatchEvent('change');
  await page.waitForTimeout(300);
  ok((await page.evaluate(() => SSApp.storeTax())) === 7.875, 'Business details: the rate saves to the one store rate');
  ok(/Saved: sales tax 7\.875%/.test(await page.locator('#taxrate').innerText()), 'Business details: says it is saved');
  await shot('4-bizinfo');
  await go('#/settings', 1200);
  ok(/Sales tax rate: 7\.875%/.test(await main()), 'Settings: one "Sales tax rate" line');

  // ---------- 5. weekly summary: one yardstick, services apart, weeks labelled ----------
  await go('#/week', 1800);
  const wk = await page.evaluate(() => {
    const A = SSApp, l = { cost: 300, hours: 20, est: 0, noPay: [], unknown: [] };
    const mk = (wk, s) => ({ wk, s, l: Object.assign({}, l), o: 50, rent: { amt: 0 }, gross: s.net - s.cogs, left: s.net - s.cogs - 300 - 50 });
    A.setSiteType(A.state().site, 'bookstore');
    const g = A.cogsGuess(1000);
    const a = mk('2026-12-20', { net: 1000, cogs: g.amt, cogsEst: g, cogsFrom: 'exp', typedNet: 1000, typedDays: 3, lines: 3, covered: 0 });
    const b = mk('2026-12-13', { net: 1000, cogs: 5371, cogsFrom: 'exp', typedNet: 1000, typedDays: 3, lines: 3, covered: 0 });
    A.weekAlign(a, b);
    const tb = A.weekTable(a, b, false);
    // a salon week: $640 of services not taxed, $180 of products
    A.setSiteType(A.state().site, 'salon');
    const c = mk('2026-12-20', { net: 820, cogs: 420, cogsFrom: 'exp', typedNet: 820, typedUntaxed: 640, typedDays: 1, lines: 1, covered: 0 });
    const d = mk('2026-12-13', { net: 0, cogs: 0, lines: 0, covered: 0 });
    const tc = A.weekTable(c, d, false);
    return { same: !!a.same, bCogs: b.s.cogs, bBought: b.s.bought, bLeft: b.left, aLeft: a.left, ta: tb.innerText, tc: tc.innerText };
  });
  ok(wk.same && Math.abs(wk.bCogs - wk.aLeft * 0 - (1000 * (1 - 0.466))) < 1, 'weekly: the week with stock bought uses the estimate too (' + wk.bCogs + ')');
  ok(wk.bBought === 5371 && Math.abs(wk.aLeft - wk.bLeft) < 0.01, 'weekly: same sales, same costs, same Left over; stock bought kept apart');
  ok(/Cost of items sold \(estimate, both weeks\)/.test(wk.ta) && /Stock bought \(Expenses\), not taken off above[^\n]*\$5,371/.test(wk.ta), 'weekly: labelled, and stock bought is its own row');
  ok(/Week before \(week of /.test(wk.ta) && /week of Dec 13/i.test(wk.ta), 'weekly: every column says its week');
  ok(/Products \(before tax\)\s*\$180/.test(wk.tc) && /Services \(part not taxed\)\s*\$640/.test(wk.tc), 'weekly: a salon sees products and services on their own lines');
  ok(/Gross margin on products/.test(wk.tc), 'weekly: margin is on products');

  // ---------- 1b. Wisconsin-only comic numbers stay hidden outside Wisconsin ----------
  const nums = await page.evaluate(() => {
    const n = SSApp.sitcomAt && SSApp.sitcomAt('lesson:salestax', 'now');
    return n ? n.innerText : '';
  });
  ok(!/Wisconsin|5\.5%/.test(nums), 'lesson: Wisconsin comic numbers hidden for a Minnesota store');

  // ---------- 6. payroll setup in plain words outside Wisconsin ----------
  await go('#/payrollsetup', 1800);
  await openAll();
  t = await main();
  ok(/State withholding account/.test(t) && /New-hire report to your state/.test(t), 'payroll setup: state words for a Minnesota store');
  ok(!/WT-4|UCT-101|Wisconsin withholding|Wisconsin new-hire/.test(t), 'payroll setup: no Wisconsin forms');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
