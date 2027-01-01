// Run: node tests/money-w9-test.js [screenshot folder]
// Wave 9 money honesty (Dec 24 playtests zv324, zv325, zv328, zv329, zv330; council r126 B), demo app on Dec 24, no Shopify:
//   1. Money: one typed day of 24 says "Sales missing for 23 of 24 days", not a short figure; sales tax unknown says
//      the left figure is before sales tax
//   2. Get loan-ready: rent and payroll missing from the books says "can't tell" (the lender package's rule), no
//      "most you could borrow", with a link to type them
//   3. Tax year: Rent, Payroll and Other bills typed by the month count in profit only for months with nothing of
//      that kind logged in Expenses; a blank box says "not entered"
//   4. Last year's missed estimated tax: one line on Money home with "I paid it"; tax possibly owed in the lender package
//   5. Labor with employer taxes is said as "$X pay + about $Y employer taxes"; one 11% everywhere
//   6. Timesheets: "No clock-ins" names only the people at 0 h and never says "everyone"
//   7. Lender package: the stock count's date, "10 months" not "a year", years open from the opening day
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-24T15:00:00')); // a Thursday; this week starts Sun Dec 20
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.daySales && window.SSShifts && SSApp.laborDetail, null, { timeout: 20000 });
  const txt = () => page.locator('main').innerText();
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 1500); };
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, SSApp.state().site); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv;';
  const M = n => Array.from({ length: n }, (_, i) => String(i + 1).padStart(2, '0'));

  // A store with no Shopify, opened Mar 1 2025: 2025 sales and stock typed for Mar to Dec (10 months), no rent, no wages
  await page.evaluate(() => { const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.exp = []; S.cashflow = S.cashflow || {}; S.cashflow[S.site] = { days: { '2026-12-24': { total: 500, tax: 25 } } };
    S.shifts.team[S.site] = [{ id: 'w9a', n: 'Pat', tier: 'staff' }, { id: 'w9b', n: 'Sam', tier: 'staff' }];
    S.shifts.sched[S.site] = []; S.shifts.punches[S.site] = [{ id: 'w9p', pid: 'w9a', who: 'Pat', in: '2026-12-21T09:00:00', out: '2026-12-21T17:00:00', brk: 0 }];
    S.pay = { people: { w9a: { rate: 15 }, w9b: { rate: 15 } } };
    S.tax = Object.assign({}, S.tax, { opened: '2025-03-01' }); delete S.tax.paidOut;
    S.payroll = Object.assign({}, S.payroll, { est: [] });
    S.loanready = {}; S.booksSite = S.site; delete S.booksYear; SSApp.save(true); });
  await setYear(2025, clean + "Y.salesTypedBy = { [site]: Object.fromEntries(" + JSON.stringify(M(12).slice(2)) + ".map(m => ['2025-' + m, 24000])) }; Y.stockTypedBy = { [site]: Object.fromEntries(" + JSON.stringify(M(12).slice(2)) + ".map(m => ['2025-' + m, 14000])) }; Y.endInv = 38000;");
  await setYear(2026, clean);

  // ---------- 1. Money: sales missing for most days ----------
  await go('#/money', 2500);
  let t = await txt();
  const head = await page.locator('main .head .headline').innerText().catch(() => '');
  ok((/23\s+of 24 days have no sales so far/.test(head) || /(free to spend|left over) this week so far \(Dec \d+–\d+\), only 1 day of sales typed/.test(head)) && /Sales missing for 23 of 24 days: connect your register or type them/.test(head), 'headline leads with the missing days (' + head.replace(/\n/g, ' / ') + ')');
  ok(/Sales missing for 23 of 24 days/.test(await page.locator('main .thismonth').innerText()) && !/\bShort\b/.test(await page.locator('main .thismonth').innerText()), 'card: no Short figure, it says what is missing');
  if (OUT) await page.locator('main .thismonth').screenshot({ path: path.join(OUT, 'money-w9-gap.png') });
  // most days typed, some with no sales tax and no rate: the left figure says it is before sales tax
  await page.evaluate(() => { const S = SSApp.state(), d = {}; for (let i = 1; i <= 24; i++) d['2026-12-' + String(i).padStart(2, '0')] = { total: 400, taxAsk: true };
    S.cashflow[S.site].days = d; S.setup[S.site].state = 'OH'; SSApp.save(true); });
  const m1 = await page.evaluate(() => SSApp.daySales.thisMonth());
  await go('#/money', 2500);
  ok(!m1.gap && m1.taxUnknown && /before sales tax/.test(await page.locator('main .head .headline').innerText()), 'tax unknown: the headline says the figure is before sales tax');
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow[S.site].days = { '2026-12-24': { total: 500, tax: 25 } }; SSApp.save(true); });

  // ---------- 2. Get loan-ready: can't tell with rent and payroll missing ----------
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.team[S.site] = []; SSApp.save(true); });
  await go('#/loanready', 3000);
  const lr = await page.locator('#lr-loan').innerText();
  ok(/can't tell: rent and payroll missing from the books for 2025/.test(lr) && !/most you could borrow/i.test(lr) && !/You're at or above that/.test(lr), 'loan-ready: "can\'t tell: rent and payroll missing", no borrowing figure (' + lr.split('\n').slice(1, 2).join(' ') + ')');
  ok(await page.locator('#lr-loan a:has-text("Add last year\'s rent, pay and bills")').count() >= 1, 'a link to type last year\'s rent, pay and bills');
  ok(/Not enough to tell yet/.test(await page.locator('#lr-odds').innerText()), 'the odds card says not enough to tell');

  // ---------- 3. Tax year: typed rent, payroll, other bills ----------
  await setYear(2025, "Y.rentTypedBy = { [site]: Object.fromEntries(" + JSON.stringify(M(12).slice(2)) + ".map(m => ['2025-' + m, 2000])) }; Y.payTypedBy = { [site]: { '2025-03': 3000 } };");
  await page.evaluate(() => { const S = SSApp.state(); S.exp.push({ id: 'w9r', date: '2025-04-01', site: S.site, cat: 'Rent or mortgage', amt: 2500 }); SSApp.save(true); });
  const c25 = await page.evaluate(async () => { const c = await SSApp.books.compute(2025); return { rent: c.lines['20b'], pay: c.lines['26'], apr: c.months[3].costs.rentTypedBy, profit: c.profit, sales: c.salesTotal, cogs: c.cogs }; });
  ok(c25.rent === 2000 * 9 + 2500, 'rent: 9 typed months + the logged April bill, April\'s typed box not counted twice (' + c25.rent + ')');
  ok(c25.apr.typed === 2000 && c25.apr.logged === 2500 && c25.apr.counts === 0, 'April: typed and logged, only the logged bill counts');
  ok(c25.pay === 3000 && Math.abs(c25.profit - (c25.sales - c25.cogs - c25.rent - c25.pay)) < 0.01, 'payroll typed for March counts in profit (' + c25.pay + ')');
  await page.evaluate(() => { SSApp.state().booksYear = 2025; SSApp.save(true); });
  await go('#/books', 3000);
  // w28 (a02): months before the Mar 1 opening show "Before you opened", so the box check uses May
  const jan = page.locator('input[aria-label="Rent for May"]'), aprNote = await page.locator('#salesbymonth tbody tr').nth(3).innerText();
  ok(await jan.count() === 1 && await jan.getAttribute('placeholder') === 'not entered' && await page.locator('input[aria-label="Payroll for May"]').count() === 1 && await page.locator('input[aria-label="Other bills for May"]').count() === 1 && /Before you opened/.test(await page.locator('#salesbymonth tbody tr').nth(0).innerText()), 'month table: Rent, Payroll and Other bills boxes; a blank one says "not entered"');
  ok(/In Expenses: \$2,500\.00, so the box is not counted/.test(aprNote), 'April says the Expenses bill counts instead of the box');
  // Money counts a typed month too, once (this month: payroll typed, no pay from the time clock)
  await setYear(2026, "Y.billsTypedBy = { [site]: { '2026-12': 400 } };");
  const m2 = await page.evaluate(() => SSApp.daySales.thisMonth());
  ok(m2.costs === 400 && m2.spent >= 400, 'Money: bills typed for December count in Spent (' + m2.costs + ')');
  await page.evaluate(() => { const S = SSApp.state(); S.exp.push({ id: 'w9u', date: '2026-12-02', site: S.site, cat: 'Utilities', amt: 150 }); SSApp.save(true); });
  const m3 = await page.evaluate(() => SSApp.daySales.thisMonth());
  ok(m3.costs === 0 && m3.spent === 150, 'Money: a logged bill that month replaces the typed one, never both (' + m3.spent + ')');
  if (OUT) await page.locator('#salesbymonth').screenshot({ path: path.join(OUT, 'money-w9-months.png') });

  // ---------- 7. Lender package: stock date, 10 months, years open ----------
  await page.evaluate(() => { const S = SSApp.state(); S.loanready[S.site].noPay = true; delete S.booksYear; SSApp.save(true); });
  await go('#/loanpack', 3000);
  let pk = await page.locator('.lr-pack').innerText();
  ok(/Years open\s+1 year 9 months \(since Mar 1, 2025\)/.test(pk), 'years open from the opening day (' + (pk.match(/Years open[^\n]*\n?[^\n]*/) || [''])[0].replace(/\n/g, ' ') + ')');
  ok(/Inventory at cost, Dec 31, 2025 \(you typed it\)\s+\$38,000/.test(pk) && /4\. Balance sheet, Dec 24, 2026/.test(pk) && /Inventory is from Dec 31, 2025, not Dec 24, 2026/.test(pk), 'balance sheet: dated today (w19), the stock line says its own date');
  ok(/Cash flow available, yearly estimate from 10 months/.test(pk) && /Cash flow is for 10 months of sales, not a full year/.test(pk), 'coverage says 10 months, scaled to a year (w18)');
  // ---------- 4. missed estimated tax ----------
  // w16 (a02): asked first ("Record it / Still owed"); "Still owed" puts it in the package
  ok(/Estimated tax 2025: no payment recorded for/.test(await page.locator('.lr-missing').innerText().catch(() => '')) && !/possibly owed/.test(pk), 'package: not answered yet, so asked and not a debt');
  await page.locator('.lr-missing .lr-ask', { hasText: 'Estimated tax 2025' }).locator('button:has-text("Still owed")').click(); await page.waitForTimeout(500);
  pk = await page.locator('.lr-pack').innerText();
  ok(/Income tax possibly owed for 2025 \(no estimated payment recorded for [^)]+\)\s+\$[\d,]+/.test(pk) && /Tax possibly owed: about \$[\d,]+ income tax for 2025/.test(pk), 'package: tax possibly owed in the liabilities and debts');
  ok(/Tax: no estimated payment recorded for 2025|Did you file your 2025 return/.test(await page.locator('.lr-missing').innerText().catch(() => '')), 'package: the missing list names it, with "I paid it"');
  await go('#/money', 3000);
  const line = page.locator('main .taxmissedpast');
  // wave 12 (a05, a06): nothing recorded for 2025 at all: "not recorded yet", not missed
  ok(await line.count() === 1 && /2025 estimated tax\n(?:Not recorded: |Not answered: did you pay 2025\? Due )Apr 15, Jun 16, Sep 15, Jan 15, 2026 \(about \$[\d,]+ each\)\./.test(await line.innerText()), 'Money home: one line for 2025 (' + (await line.innerText().catch(() => '')) + ')');
  ok(await line.locator('button:has-text("Record it")').count() === 1 && await line.locator('a[href="#/books"]').count() === 1, 'the line has "Record it" and a link to Tax year');
  if (OUT) await line.screenshot({ path: path.join(OUT, 'money-w9-missed.png') });
  // wave 10 (zv333 #2): "I paid it" asks which payment, the day and the amount, and saves an Owner pay record each
  await line.locator('button:has-text("Record it")').click(); await page.waitForTimeout(300);
  ok(await line.locator('select[aria-label="Which payment"]').count() === 1, '"Record it" asks which payment, nothing hidden yet');
  for (let i = 0; i < 8; i++){ const l2 = page.locator('main .taxmissedpast'); if (!await l2.count()) break;
    if (!await l2.locator('select[aria-label="Which payment"]').count()) await l2.locator('.ipaid button').first().click();
    await l2.locator('input[aria-label="Day you paid"]').fill('2025-06-01'); await l2.locator('input[aria-label="Amount paid ($)"]').fill('100');
    await l2.locator('button:has-text("Save payment")').click(); await page.waitForTimeout(2000); }
  ok(await page.locator('main .taxmissedpast').count() === 0, 'each payment saved: the line goes away');
  await go('#/loanpack', 3000);
  pk = await page.locator('.lr-pack').innerText();
  ok(!/possibly owed/.test(pk), 'marked paid: no tax possibly owed in the package');

  // ---------- 5. pay + employer taxes ----------
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.team[S.site] = [{ id: 'w9a', n: 'Pat', tier: 'staff' }, { id: 'w9b', n: 'Sam', tier: 'staff' }]; S.exp = []; SSApp.save(true); });
  await go('#/week/2026-12-20', 2500);
  t = await txt();
  ok(/Labor \(8 h\)\s+\$133\.20\s+\$120\.00 pay \+ about \$13\.20 employer taxes/.test(t), 'weekly: labor $133.20 = $120.00 pay + about $13.20 employer taxes');
  await go('#/timesheets', 2500);
  t = await txt();
  ok(/Employer taxes add about 11% on top/.test(t) && /this week costs about \$133\.20: \$120\.00 pay \+ about \$13\.20 employer taxes/.test(t) && !/8 to 10%/.test(t), 'timesheets: the same 11%, in dollars');
  // ---------- 6. no clock-ins: only the people at 0 h ----------
  const nc = await page.locator('main .noclock').innerText().catch(() => '');
  ok(/Sam: 0 h/.test(nc) && !/Pat/.test(nc) && !/everyone/i.test(nc) && /the person with 0 h/.test(nc), 'no clock-ins: names Sam only, never "everyone" (' + nc.replace(/\n/g, ' / ') + ')');
  if (OUT) await page.locator('main .noclock').screenshot({ path: path.join(OUT, 'money-w9-noclock.png') });

  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
