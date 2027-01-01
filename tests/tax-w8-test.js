// Run: node tests/tax-w8-test.js [screenshot folder]
// Wave 8 tax trust (Dec 24 playtests zv315, zv318, zv319, zv320; council r125 A + B), demo app on Dec 24, no Shopify:
//   1. No missed estimated payments for months before the store opened; with no opening day, the tax line asks
//   2. Sales by month has the year in its heading; an earlier year shows that year's payments, not this year's bill
//   3. A day's sales with sales tax left empty: an estimate at the store's rate, labelled; "No sales tax" allowed;
//      a typed amount is kept
//   4. Stock bought typed on Tax year counts on Money once, also after the same bill goes in Expenses; Money's
//      "Add stock bought" opens Expenses with Inventory purchases picked
//   5. Money never shows "can't tell yet" and a set-aside figure together
//   6. State: Quick start asks it; outside Wisconsin with no rate, sales tax is "can't tell yet" (never 5.5%), the rate
//      can be typed on Money, and the state shows beside the tax numbers
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-24T15:00:00'));
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales && SSApp.facts, null, { timeout: 20000 });
  const txt = () => page.locator('main').innerText();
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 1200); await page.evaluate(() => document.querySelectorAll('details.safold').forEach(d => (d.open = true))); }; // fixw38: folded parts
  const setYear = (y, f) => page.evaluate(async ([y, src]) => { const Y = await SSApp.books.DB.year(y); new Function('Y', 'site', src)(Y, SSApp.state().site); await SSApp.books.DB.saveYear(y, Y); }, [y, f]);
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.cashflow = S.cashflow || {}; S.cashflow[S.site] = Object.assign({}, S.cashflow[S.site], { days: {} });
    S.exp = (S.exp || []).filter(x => !String(x.date).startsWith('2026'));
    S.payroll = S.payroll || {}; S.payroll.est = [];
    S.booksSite = S.site; SSApp.save(true); });
  const MONTHS = ['01','02','03','04','05','06','07','08','09','10','11'];
  await setYear(2026, "Y.salesTypedBy = { [site]: Object.fromEntries(" + JSON.stringify(MONTHS) + ".map(m => ['2026-' + m, 30000])) }; Y.stockTypedBy = { [site]: Object.fromEntries(" + JSON.stringify(MONTHS) + ".map(m => ['2026-' + m, 18000])) }; delete Y.taxTypedBy;");

  // ---------- 1. opening day ----------
  let d = await page.evaluate(async () => { const d = await SSApp.books.taxDue(); return { amount: d.amount, missed: d.notRec.map(x => x.q), ask: d.askOpen.length }; });
  ok(d.amount > 0 && d.missed.join() === '1,2,3' && !d.ask, 'an older store (the sample) still names Apr, Jun and Sep, as not recorded yet (' + JSON.stringify(d) + ')');
  await page.evaluate(() => { const S = SSApp.state(); S.tax = Object.assign({}, S.tax, { opened: '2026-12-22' }); SSApp.save(true); });
  d = await page.evaluate(async () => { const d = await SSApp.books.taxDue(); return { amount: d.amount, missed: d.missed.length, ask: d.askOpen.length }; });
  ok(d.missed === 0 && d.ask === 0, 'opened Dec 22: no payment before it is named as missed (' + JSON.stringify(d) + ')');
  await go('#/books', 2200);
  let t = await txt();
  ok(!/No payment is recorded/.test(t) && !/late charge/.test(t), 'Tax year: no missed-payment line for a store that just opened');
  await go('#/ownerpay', 2200);
  t = await txt();
  ok(/Q1 due Apr 15, 2026[^\n]*none due, the store was not open yet/.test(t) && !/was due/.test(t), 'Owner pay: Q1 to Q3 "none due, the store was not open yet"');
  // opened in the year with no day known: ask, don't scold
  await page.evaluate(async () => { const S = SSApp.state(); delete S.tax.opened; SSApp.save(true); await SSApp.facts.set('business.year_started', 2026); });
  d = await page.evaluate(async () => { const d = await SSApp.books.taxDue(); return { missed: d.missed.length, ask: d.askOpen.length }; });
  ok(d.missed === 0 && d.ask === 3, 'started this year, day unknown: asks instead of naming 3 missed payments (' + JSON.stringify(d) + ')');
  await go('#/books', 2200);
  t = await txt();
  ok(/When did it open\?/.test(t) && !/No payment is recorded/.test(t), 'Tax year asks when the store opened');
  if (OUT) await page.locator('main .taxdue').first().screenshot({ path: path.join(OUT, 'tax-w8-askopen.png') });
  await page.locator('.taxopen input[type=date]').fill('2026-03-02');
  await page.locator('.taxopen button').click(); await page.waitForTimeout(1500);
  d = await page.evaluate(async () => { const d = await SSApp.books.taxDue(); return { missed: d.notRec.map(x => x.q).join(), opened: SSApp.state().tax.opened }; });
  ok(d.opened === '2026-03-02' && d.missed === '1,2,3', 'opened Mar 2: Apr, Jun and Sep payments really were due and are named (' + JSON.stringify(d) + ')');
  await page.evaluate(async () => { await SSApp.facts.set('business.year_started', null); const S = SSApp.state(); S.tax.opened = '2026-12-22'; SSApp.save(true); });

  // ---------- 2. the year in the heading; an earlier year shows its own payments ----------
  await go('#/books', 2200);
  // lender2-w24 (a02): one year picker (Tax year, at the top); the heading names the year and links to it
  ok((await page.locator('#salesbymonth h2').innerText()).trim() === 'Sales by month for 2026' && await page.locator('#salesbymonth a.bkyearlink').count() === 1, 'Sales by month: the year is in the heading (2026), with a link to the year picker');
  await page.locator('main select.bkyear').selectOption('2025'); await page.waitForTimeout(2500);
  t = await txt();
  ok((await page.locator('#salesbymonth h2').innerText()).trim() === 'Sales by month for 2025' && /These boxes are for 2025/.test(t), 'picking 2025 makes the boxes 2025');
  ok(/2025 at a glance/.test(t) && !/by Jan 15, 2027/.test(t) && !/Next estimated tax is due Jan 15, 2027/.test(t), 'the tax line follows 2025, not the 2026 bill');
  await page.evaluate(() => { SSApp.state().booksYear = 2026; SSApp.save(true); });

  // ---------- 3. a day with sales tax left empty ----------
  await go('#/sales/2026-12-23', 1500);
  await page.locator('input[name=total]').fill('1055');
  await page.waitForTimeout(200);
  const say = await page.locator('.taxest').innerText();
  ok(/About \$55\.00 of it is sales tax \(estimate at 5\.5%, Wisconsin\)/.test(say), 'empty sales tax: a labelled estimate (' + say + ')');
  ok(await page.locator('input[name=tax]').getAttribute('placeholder') === '55.00' && await page.locator('input[name=tax]').inputValue() === '', 'shown as a suggestion, the box stays empty');
  await page.locator('form.card button[type=submit]').click(); await page.waitForTimeout(800);
  let day = await page.evaluate(() => SSApp.state().cashflow[SSApp.state().site].days['2026-12-23']);
  ok(day.tax === 55 && day.taxEst === true, 'saved with $55 sales tax marked estimate (' + JSON.stringify(day) + ')');
  await go('#/sales/2026-12-22', 1500);
  await page.locator('input[name=total]').fill('400');
  await page.locator('input[name=noTax]').check();
  await page.locator('form.card button[type=submit]').click(); await page.waitForTimeout(800);
  day = await page.evaluate(() => SSApp.state().cashflow[SSApp.state().site].days['2026-12-22']);
  ok(day.noTax === true && day.tax == null, '"No sales tax on these": none taken out (' + JSON.stringify(day) + ')');
  await go('#/sales/2026-12-21', 1500);
  await page.locator('input[name=total]').fill('300'); await page.locator('input[name=tax]').fill('12.5');
  await page.locator('form.card button[type=submit]').click(); await page.waitForTimeout(800);
  // w32 (a04): Dec 21 is before the opening day (Dec 22): it asks first
  if (await page.locator('.salesask').isVisible()) { await page.locator('.salesask button', { hasText: 'Save anyway' }).click(); await page.waitForTimeout(800); }
  day = await page.evaluate(() => SSApp.state().cashflow[SSApp.state().site].days['2026-12-21']);
  ok(day.tax === 12.5 && !day.taxEst, 'a typed sales tax is kept as typed (' + JSON.stringify(day) + ')');

  // ---------- 4. stock bought: one total ----------
  const spent = async () => { await go('#/money', 2500); return +((await page.locator('.thismonth .stat:has-text("Spent") b').innerText()).replace(/[^\d.]/g, '')); };
  const s0 = await spent();
  await setYear(2026, "Y.stockTypedBy[site]['2026-12'] = 410;");
  const s1 = await spent();
  ok(Math.abs(s1 - s0 - 410) < 0.01, 'stock bought typed on Tax year for December counts on Money (' + s0 + ' -> ' + s1 + ')');
  ok(/410\.00 stock bought typed on Tax year/.test(await page.locator('.thismonth').innerText()), 'and Money says where it came from');
  await page.evaluate(() => { const S = SSApp.state(); S.exp.push({ id: 'w8stock', site: S.site, date: '2026-12-20', cat: 'Inventory purchases', amt: 410, payee: 'Supplier', note: '' }); SSApp.save(true); });
  const s2 = await spent();
  ok(Math.abs(s2 - s1) < 0.01, 'the same $410 logged in Expenses is not counted twice (' + s1 + ' -> ' + s2 + ')');
  // the link: unsure (no stock bought) shows "Add stock bought", which opens Expenses with Inventory purchases picked
  await page.evaluate(() => { const S = SSApp.state(); S.exp = S.exp.filter(x => x.id !== 'w8stock'); SSApp.save(true); });
  await setYear(2026, 'delete Y.stockTypedBy;');
  await go('#/money', 2500);
  let sa = await page.locator('.setaside').innerText();
  const link = page.locator('.setaside a:has-text("Add stock bought")');
  ok(await link.count() === 1 && await link.getAttribute('href') === '#/expenses', 'Money: "Add stock bought" goes to Expenses');
  await link.click(); await page.waitForTimeout(1500);
  ok(await page.locator('main select[name=cat]').inputValue() === 'Inventory purchases' && /Stock bought: what you paid a supplier/.test(await txt()), 'Expenses opens with Inventory purchases picked');

  // ---------- 5. one answer on Money ----------
  await go('#/money', 2800);
  sa = await page.locator('.setaside').innerText();
  t = await txt();
  // Dec 27 (a01): the rough figure is the one number, labelled rough, never under "can't tell yet"
  ok(/Put aside \$[\d,]+ for income tax (by|for) /.test(sa) && !/Set aside for tax: can't tell/.test(sa) && !/set aside about \$/i.test(t), 'Money: one rough set-aside figure, no "can\'t tell yet" above it');
  await setYear(2026, "Y.stockTypedBy = { [site]: Object.fromEntries(" + JSON.stringify(MONTHS) + ".map(m => ['2026-' + m, 18000])) };");

  // ---------- 6. state ----------
  await go('#/money', 2800);
  ok(/Taxes for Wisconsin, sales tax 5\.5%/.test(await page.locator('.setaside').innerText()), 'Money says which state the taxes are for');
  await page.evaluate(async () => { await SSApp.facts.set('business.state', 'TX'); });
  ok(await page.evaluate(() => SSApp.daySales.storeTaxPct(SSApp.state().site)) === null, 'Texas with no rate: no rate (not 5.5%)');
  await go('#/sales/2026-12-19', 1500);
  await page.locator('input[name=total]').fill('500'); await page.waitForTimeout(200);
  ok(/can't tell yet/.test(await page.locator('.taxest').innerText()), 'the day form says "can\'t tell yet" for sales tax');
  await page.locator('form.card button[type=submit]').click(); await page.waitForTimeout(800);
  if (await page.locator('.salesask').isVisible()) { await page.locator('.salesask button', { hasText: 'Save anyway' }).click(); await page.waitForTimeout(800); } // w32: before opening day
  day = await page.evaluate(() => SSApp.state().cashflow[SSApp.state().site].days['2026-12-19']);
  ok(day.taxAsk === true && day.tax == null, 'saved, marked to ask the rate (' + JSON.stringify(day) + ')');
  await go('#/money', 2800);
  sa = await page.locator('.setaside').innerText();
  ok(/Set aside for tax: (can't tell yet: type your sales tax rate|at least \$[\d,.]+ \(some sales tax not counted: type your rate\))/.test(sa) && !/Wisconsin/.test(sa) && /Taxes for Texas, no sales tax rate yet/.test(sa), 'Money: can\'t tell yet, no Wisconsin, "Taxes for Texas" (' + sa.split('\n')[0] + ')');
  if (OUT) await page.locator('.setaside').screenshot({ path: path.join(OUT, 'tax-w8-texas.png') });
  await page.locator('.setaside .raterow input').fill('6.25'); await page.locator('.setaside .raterow button').click(); await page.waitForTimeout(2500);
  day = await page.evaluate(() => SSApp.state().cashflow[SSApp.state().site].days['2026-12-19']);
  ok(day.taxEst && Math.abs(day.tax - 29.41) < 0.01 && !day.taxAsk, 'typing 6.25% works out the asked day (' + JSON.stringify(day) + ')');
  sa = await page.locator('.setaside').innerText();
  ok(/Set aside for tax: about \$/.test(sa) && /Taxes for Texas, sales tax 6\.25%/.test(sa), 'then Money gives one figure (' + sa.split('\n')[0] + ')');
  // Quick start asks the state (Texas now picked; Wisconsin hides the rate box)
  await page.evaluate(() => { const S = SSApp.state(); S.setup[S.site].quick = { step: 0 }; SSApp.save(true); });
  await go('#/start', 1500);
  t = await txt();
  const sel = page.locator('select[aria-label="State the store is in"]');
  ok(/Which state is it in\?/.test(t) && await sel.inputValue() === 'TX', 'Quick start step 1 asks the state (TX picked)');
  await sel.selectOption('WI');
  // wave 10 (zv331): every state has the rate box; Wisconsin's own rate is no longer assumed
  ok(await page.locator('input[aria-label="Sales tax rate (%), optional"]').isVisible(), 'Wisconsin: the rate box shows too');
  await page.locator('.card.qs button.btn:has-text("Next")').first().click(); await page.waitForTimeout(800);
  ok(await page.evaluate(() => SSApp.taxState().wi && SSApp.facts.get('business.state') === 'WI'), 'Next saves Wisconsin');

  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
