// Run: node tests/lender3-w27-test.js [screenshot folder]
// Dec 27 anchor 15 (a02 hardware store, a04 taco counter): papers a banker can trust; screens that fit the store's kind.
//   1. Lender package: unanswered back taxes are asked right in the package ("Answer these before the bank sees them")
//      with Yes/No buttons; "Sales tax: yes, all paid" takes the "not confirmed" line off; "Record it" opens the row
//   2. How you compare, hardware store: no Airbnb block without rentals; the retail group's figures (one step looser);
//      gross margin and payroll show the same rough range Get loan-ready uses, never "No checked public number"
//   3. Payroll typed by the month on Tax year counts as payroll on How you compare
//   4. Lender P&L: no depreciation reads "$0 (none recorded)"; a past P&L year starts the balance sheet on Dec 31
//      (the owner's pick is kept)
//   5. "Another register": the Tax year tip and "What good looks like" have no Shopify words
//   6. A café's Expenses starts on "Food and ingredients" (Inventory purchases still in the list)
//   7. Household "Start with the usual list": Utilities starts on Personal; Store rent on Business
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); };
const num = s => +String(s || '').replace(/[^\d.-]/g, '');

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-27T15:00:00') });
  const boot = async () => {
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.daySales && SSApp.books.monthsOpen, null, { timeout: 20000 });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await boot();
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 3000); };
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, 'main'); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv; delete Y.rate;';
  const ms = (y, list, v) => '{' + list.map(m => "'" + y + '-' + m + "': " + v).join(', ') + '}';
  const ALL = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];

  // ---------- the loan store: a hardware store open since 2024, all of 2025 typed (payroll too), no estimated tax ----------
  const loanStore = async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.site = 'main';
      S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', type: 'hardware', quick: { done: true } });
      S.exp = []; S.cashflow = { main: { bank: 20000, accounts: [], days: {} } };
      S.tax = Object.assign({}, S.tax, { opened: '2024-01-02', filed: {} }); delete S.tax.paidOut;
      S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
      S.duties = { main: { a: { salesTax: 'quarter' }, stPaid: [] } };
      S.household = { costs: [] };
      S.loanready = { main: { noPay: true, credit: 720, equity: 10, relation: 1, amount: 25000, rate: 9.25, years: 5, purpose: 3, set: { amount: true }, over: {}, pfs: { living: 30000 } } };
      S.booksSite = 'main'; delete S.booksYear; delete S.booksYearAt; SSApp.save(true); });
    await setYear(2025, clean + 'Y.salesTypedBy = { [site]: ' + ms(2025, ALL, 30000) + ' }; Y.taxTypedBy = { [site]: ' + ms(2025, ALL, 1650) + ' }; Y.stockTypedBy = { [site]: ' + ms(2025, ALL, 15000) + ' }; Y.rentTypedBy = { [site]: ' + ms(2025, ALL, 2000) + ' }; Y.payTypedBy = { [site]: ' + ms(2025, ALL, 4000) + ' }; Y.begInv = 40000; Y.endInv = 48000;');
    await setYear(2026, clean + "Y.salesTypedBy = { [site]: { '2026-01': 30000 } };");
  };
  await loanStore();
  const pg = await page.evaluate(async () => { const d = SSApp.demo; SSApp.demo = false; try { const g = await SSApp.compare.gather(2025); return { p: g.payroll, from: g.so.payroll.from }; } catch (e) { return { err: String(e) }; } finally { SSApp.demo = d; } });
  // ---------- 3. payroll typed by the month on Tax year counts ----------
  ok(Math.abs(pg.p - 48000 / 360000 * 100) < 0.01 && pg.from === 'Payroll and payroll taxes from the months typed on Tax year', '3. typed payroll counts on How you compare (' + JSON.stringify(pg) + ')');

  // ---------- 1. the package asks before the bank sees the taxes ----------
  await go('#/loanpack', 5000);
  const miss = await page.locator('.lr-missing').innerText();
  const bsTxt = () => page.locator('.lr-pack section', { hasText: '4. Balance sheet' }).innerText();
  ok(/^Answer these before the bank sees them:/.test(miss.trim()) && await page.locator('.lr-answer li.lr-ask').count() === 2, '1. one list "Answer these before the bank sees them" with the two tax asks');
  // fixw34 (a02): not answered is off the balance sheet, on its own "To check before the bank" page
  const chkTxt = () => page.locator('.lr-pack section.lr-check').innerText().catch(() => '');
  const chk0 = await chkTxt();
  ok(!/not confirmed|Back sales tax/.test((await bsTxt()).replace(/Not included:.*$/m, '')) && /Not included: about \$[\d,]+ of taxes not yet confirmed as paid \(.*back sales tax/.test(await bsTxt()) && /^To check before the bank/.test(chk0.trim()) && /Back sales tax/.test(chk0) && /Estimated tax 2025/.test(chk0), '1. setup: unanswered taxes are off the balance sheet, on the check page');
  // security v414: dated Dec 31 with the personal statement on, the line, the check page and the ask still print
  await page.evaluate(() => { const m0 = SSApp.capital.LR(); m0.bsAt = 'end'; m0.packPfs = true; SSApp.save(true); });
  await go('#/loanpack', 5000);
  const pfsE = await page.locator('.lr-pack section.lr-pfs').innerText().catch(() => '');
  const bsE = await bsTxt();
  ok(/Taxes not yet confirmed as paid: about \$[\d,]+ \(.*\)\. Check they are in the debts figure\./.test(bsE) && /Taxes not yet confirmed as paid: about \$[\d,]+/.test(pfsE) && /^To check before the bank/.test((await chkTxt()).trim()) && /Answer these before the bank sees them/.test(await page.locator('.lr-missing').innerText()),
    '1. Dec 31 papers: the line on both statements, the check page and the ask (' + bsE.slice(-160).replace(/\s+/g, ' ') + ')');
  await page.evaluate(() => { const m0 = SSApp.capital.LR(); delete m0.bsAt; m0.packPfs = false; SSApp.save(true); });
  await go('#/loanpack', 5000);
  const st = page.locator('.lr-answer li.lr-backst');
  ok(await st.locator('button', { hasText: 'Sales tax: yes, all paid' }).count() === 1 && await st.locator('a[href="#/money/stbefore"]').count() === 1 && await st.locator('button', { hasText: 'No, still owed' }).count() === 1, '1. sales tax row: "Sales tax: yes, all paid", "Some: pick them", "No, still owed"');
  // the estimated tax "Yes: record it" opens the form on those payments
  const est = page.locator('.lr-answer li.lr-ask', { hasText: 'Estimated tax 2025' });
  await est.locator('button', { hasText: 'Yes: record it' }).click(); await page.waitForTimeout(300);
  ok(await est.locator('select[aria-label="Which payment"] option').count() === 4 && await est.locator('button.settleyr').count() === 1, '1. estimated tax: "Yes: record it" opens the 4 payments right there; "2025 is filed and settled" beside it');
  // "Some: pick them" opens Money on the list, one row a period
  await st.locator('a[href="#/money/stbefore"]').click(); await page.waitForTimeout(6000);
  // fixw29 (anchor 17): the year question at the top of Money, "Some" open on the first year, one row a period
  const rowsN = await page.locator('main .catchtop .yrsome label').count();
  ok(/#\/money\/stbefore$/.test(page.url()) && rowsN >= 1, '1. "Some: pick them" opens Money on the year question\'s list, one row a period (' + rowsN + ')');
  if (OUT) await page.locator('main .catchtop').screenshot({ path: path.join(OUT, 'lender3-w27-stbefore.png') });
  // back in the package: "Sales tax: yes, all paid" saves and the line goes
  await go('#/loanpack', 5000);
  if (OUT) await page.locator('.lr-missing').screenshot({ path: path.join(OUT, 'lender3-w27-answer.png') });
  await page.locator('.lr-answer li.lr-backst button', { hasText: 'Sales tax: yes, all paid' }).click(); await page.waitForTimeout(5000);
  const paid = await page.evaluate(() => { const d = SSApp.state().duties.main; return { n: (d.stPaid || []).length, asked: !!d.stAsked, tb: d.taxBefore }; });
  const bs1 = await bsTxt();
  ok(paid.n === 5 && paid.asked && paid.tb === 'yes', '1. saved as paid, as on Money (' + JSON.stringify(paid) + ')');
  const chk1 = await chkTxt();
  ok(!/back sales tax/i.test(bs1) && !/Back sales tax/.test(chk1) && /Estimated tax 2025/.test(chk1) && await page.locator('.lr-answer li.lr-backst').count() === 0, '1. the back sales tax leaves the check page and the list');

  // ---------- 4. a $0 says why ----------
  const pl = await page.locator('.lr-pack section', { hasText: '3. Profit and loss' }).innerText();
  ok(/Add back depreciation\s+\$0 \(none recorded\)/.test(pl) && /Add back interest\s+\$0 \(none recorded\)/.test(pl) && /Cash flow available for debt\s+\$116,000/.test(pl), '4. no depreciation or interest reads "$0 (none recorded)"; cash flow is filled');

  // ---------- 2. How you compare, a hardware store with no rentals ----------
  await page.evaluate(() => { const S = SSApp.state(); S.stays = {}; delete (S.compare || {}).type; SSApp.save(true); });
  await go('#/compare', 4000);
  await page.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true))); await page.waitForTimeout(300);
  const cm = await page.locator('main').innerText();
  const card = t => page.locator('main details.cmpcard', { has: page.locator('summary b', { hasText: t }) }).innerText();
  const gm = await card('Gross margin'), pay = await card('Payroll as a share of sales'), sales = await card('Sales for the year');
  ok(!/Short-term rental \(Airbnb, Vrbo\)/.test(cm) && !/Rental occupancy/.test(cm), '2. no rental block or rental rows without rentals set up');
  ok(/35–45% · usual for hardware stores\. A rough trade rule, not a checked study; Get loan-ready uses the same range/.test(gm) && !/No checked public number/.test(gm), '2. gross margin: the range Get loan-ready uses');
  ok(/12–22% · usual for hardware stores/.test(pay) && !/No checked public number/.test(pay), '2. payroll: the same range as Get loan-ready');
  ok(/All one-owner retail/.test(sales) && !/Close match/.test(sales) && !/bookstore/i.test(gm + pay + sales), '2. sales: the retail group\'s figures, never a close match, no bookstore study');
  const rg = await page.evaluate(() => { const S = SSApp.state(); S.setup.main.type = 'hardware'; return SSCompareData.rangeFor('hardware').gm.join('-'); });
  ok(rg === '35-45', '2. one table shared with Get loan-ready (SSCompareData.RANGES)');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'lender3-w27-compare.png') });
  // a store with rentals still sees them
  await page.evaluate(() => { const S = SSApp.state(); S.stays = { main: { units: ['Unit A'] } }; SSApp.save(true); });
  await go('#/compare', 4000);
  ok(/Short-term rental \(Airbnb, Vrbo\)/.test(await page.locator('main').innerText()), '2. with a rental unit set up, the rental block is back');

  // ---------- 5. another register: no Shopify words on Tax year ----------
  await page.evaluate(() => SSApp.setRegister('other'));
  const tip = await page.evaluate(() => [SSApp.registerKind(), SSRamp.helpLines().books]);
  ok(tip[0] === 'other' && tip[1] === 'The tax year in one place, from the days you type.', '5. Tax year tip for another register: "' + tip[1] + '"');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await go('#/books', 5000);
  await page.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true))); await page.waitForTimeout(300);
  const why = await page.locator('main .fillwhy, main [class*="fillwhy"]').first().innerText().catch(() => '');
  ok(/All twelve, from the days you type/.test(why) && !/Shopify/.test(why), '5. "What good looks like" has no Shopify words (' + why.replace(/\s+/g, ' ').slice(0, 120) + ')');
  await page.evaluate(() => SSApp.setRegister('shopify'));
  ok(await page.evaluate(() => SSRamp.helpLines().books) === 'The tax year in one place, tied to Shopify sales.', '5. a Shopify store keeps its words');

  // ---------- 6. a café's Expenses starts on Food and ingredients ----------
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main.type = 'cafe'; S.exp = []; SSApp.save(true); });
  await go('#/expenses', 2500);
  const cat = await page.evaluate(() => { const s = document.querySelector('main select[name="cat"]'); return { v: s.value, opts: [...s.options].map(o => o.value) }; });
  // fixw36 (a07): nothing is picked for you; the kind's own category is first in the list
  ok(cat.v === '' && cat.opts[1] === 'Food and ingredients' && cat.opts.includes('Inventory purchases'), '6. café: "Food and ingredients" first; Inventory purchases still there (' + cat.v + ')');
  await page.selectOption('main select[name="cat"]', 'Food and ingredients');
  ok(await page.locator('main form span.small.muted', { hasText: 'Food cost (cost of goods)' }).isVisible(), '6. its "where it counts" line shows once picked');
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main.type = 'hardware'; SSApp.save(true); });
  await go('#/expenses', 2500);
  ok(await page.evaluate(() => { const s = document.querySelector('main select[name="cat"]'); return s.value === '' && s.options[1].value === 'Inventory purchases'; }), '6. a hardware store still lists Inventory purchases first');

  // ---------- 7. household starters ----------
  await page.evaluate(() => { const S = SSApp.state(); S.household = { costs: [], tab: 'basics' }; SSApp.save(true); });
  await go('#/household', 2000);
  await page.locator('button:has-text("Start with the usual list")').click(); await page.waitForTimeout(800);
  const side = await page.evaluate(() => Object.fromEntries((SSApp.state().household.costs || []).map(x => [x.t, x.side])));
  ok(side['Utilities (heat, electric, water)'] === 'home' && side['Phone and internet'] === 'home' && side['Store rent'] === 'biz' && side['Store software (POS, apps)'] === 'biz', '7. Utilities and phone start on Personal; store bills on Business (' + JSON.stringify(side) + ')');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  done();
})().catch(e => { console.log('FAIL crashed: ' + (e && e.stack || e)); process.exit(1); });
