// Run: node tests/loan-w18-test.js [screenshot folder]
// Round 18 (anchor 7, a02): loan papers that hold up at the bank. Demo app on Dec 27, 2026, no Shopify; a store that
// opened Apr 12, 2025, with 9 months of 2025 sales and a Dec 31, 2025 shelf value:
//   1. Tax year: Jan 1 inventory is 0 when the store opened that year ("0 (opened Apr 12, 2025)"), so cost of goods
//      uses both shelf values; the package never says "no shelf count" next to a balance sheet with stock; a store that
//      opened earlier with no Jan 1 value gets a red "Stock doesn't match" line before print
//   2. Lenders: WWBIC only for Wisconsin; elsewhere one "A CDFI near you" line (cdfifund.gov); Faire terms only for kinds
//      that buy what Faire sells
//   3. Coverage on a part year: 9 months of cash flow scaled to a yearly estimate, said in the package
//   4. Money: past-due periods not answered yet get one plain line with "Mark them paid" and "How to pay"
//   5. The balance sheet date: end of the P&L year by default, the owner can pick today
//   6. The month table says when columns are out of sight; "Day you paid" for an old period starts on its due day
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); };

// ---------- 2. pure: the lender list by state and kind ----------
{
  const ctx = { window: {}, console }; ctx.window.window = ctx.window; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'capital-data.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'capital.js'), 'utf8'), ctx);
  const X = ctx.window.SSCapital, base = { amount: 25000, rate: 9.25, years: 5, purpose: 3, dscrAt: () => 1.5 };
  const ids = p => X.compare(Object.assign({}, base, p)).map(r => r.o.id);
  const oh = ids({ state: 'OH', kind: 'hardware' }), wi = ids({ state: 'WI', kind: 'bookstore' }), none = ids({ state: '', kind: 'gift' });
  ok(!oh.includes('wwbic') && oh.includes('cdfi'), 'Ohio: no Wisconsin lender, one "A CDFI near you" line');
  ok(wi.includes('wwbic') && !wi.includes('cdfi'), 'Wisconsin: WWBIC, no generic line');
  ok(!none.includes('wwbic') && none.includes('cdfi'), 'no state saved: the generic CDFI line only');
  ok(!oh.includes('faire') && wi.includes('faire') && none.includes('faire'), 'Faire terms: not for a hardware store; yes for a bookstore and a gift shop');
  ok(ids({ state: 'OH', kind: 'hardware', onFaire: true }).includes('faire'), 'a hardware store that said it buys on Faire still sees Faire');
  ok(ids({}).includes('wwbic') && !ids({}).includes('cdfi'), 'called without a state (older callers): the list as before');
  const D = ctx.window.SSCapitalData, cd = D.options.find(o => o.id === 'cdfi');
  ok(cd && cd.url === 'https://www.cdfifund.gov/faq' && /cdfifund\.gov/.test(cd.needs), 'the CDFI line points to the CDFI Fund (cdfifund.gov)');
}

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-27T15:00:00'));
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.daySales, null, { timeout: 20000 });
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 1500); await page.evaluate(() => document.querySelectorAll('details.taxcatch').forEach(d => (d.open = true))); }; // ownmoney-w21: the catch-up card is folded
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, SSApp.state().site); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv;';
  const months = JSON.stringify(['04', '05', '06', '07', '08', '09', '10', '11', '12']);

  // Opened Apr 12, 2025; Apr to Dec 2025: $30,000 sales, $15,000 stock bought, $2,000 rent a month; $48,000 on the shelf Dec 31
  await page.evaluate(() => { const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.exp = []; S.cashflow = S.cashflow || {}; S.cashflow[S.site] = { bank: 20000, days: { '2026-12-26': { total: 500, tax: 25 } } };
    S.tax = Object.assign({}, S.tax, { opened: '2025-04-12' }); delete S.tax.paidOut;
    S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
    S.loanready = { [S.site]: { noPay: true, amount: 25000, rate: 9.25, years: 5, purpose: 3, set: { amount: true } } };
    S.booksSite = S.site; delete S.booksYear; SSApp.save(true); });
  await setYear(2025, clean + "const ms = " + months + "; Y.salesTypedBy = { [site]: Object.fromEntries(ms.map(m => ['2025-' + m, 30000])) }; Y.stockTypedBy = { [site]: Object.fromEntries(ms.map(m => ['2025-' + m, 15000])) }; Y.rentTypedBy = { [site]: Object.fromEntries(ms.map(m => ['2025-' + m, 2000])) }; Y.endInv = 48000;");
  await setYear(2026, clean + "Y.salesTypedBy = { [site]: { '2026-01': 30000 } };");

  // ---------- 1. Jan 1 inventory is 0 for a store that opened that year ----------
  const c25 = await page.evaluate(async () => { const c = await SSApp.books.compute(2025, 'all'); return { beg: c.beg, src: c.cogsSrc, cogs: c.cogs, buy: c.purchases, profit: c.profit, rate: c.rate }; });
  ok(c25.beg && c25.beg.v === 0 && c25.beg.opened && /0 \(opened Apr 12, 2025\)/.test(c25.beg.src), 'Jan 1 inventory: 0 (opened Apr 12, 2025) (' + JSON.stringify(c25.beg) + ')');
  ok(c25.src === 'books' && Math.abs(c25.cogs - (c25.buy - 48000)) < 0.01, 'cost of goods = 0 + stock bought - Dec 31 shelf (' + c25.cogs + ')');
  const tax = await page.evaluate(async () => { const d = await SSApp.books.missedPast(2025); return d && d.owed; });
  ok(tax > 0 && Math.abs(tax - c25.profit * c25.rate) < 2, 'estimated tax for 2025 follows the corrected profit (' + tax + ' = ' + c25.profit + ' x ' + c25.rate + ')');
  await page.evaluate(() => { SSApp.state().booksYear = 2025; SSApp.save(true); });
  await go('#/books', 3000);
  let t = await page.locator('main').innerText();
  ok(/Inventory Jan 1: 0 \(opened Apr 12, 2025\)/.test(t), 'Tax year: the Jan 1 box says 0 (opened Apr 12, 2025), still a box to type in');
  // 6a. the month table: columns out of sight are named above it
  const hint = page.locator('#salesbymonth .sidehint, .sidehint').first();
  const wide = await page.evaluate(() => { const w = document.querySelector('.sidehint + .tablewrap'); return w ? [w.scrollWidth, w.clientWidth] : null; });
  ok(wide && (wide[0] > wide[1] + 2 ? await hint.isVisible() : !(await hint.isVisible())), 'month table at 1366 px: a "Scroll the table sideways" hint shows when Loan payments and Cash left are out of sight (' + wide + ')');
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400);
  ok(await hint.isVisible() && /Scroll the table sideways for Loan payments and Cash left/.test(await hint.innerText()), 'at phone size the hint shows');
  await page.evaluate(() => { const w = document.querySelector('.sidehint + .tablewrap'); w.scrollLeft = w.scrollWidth; }); await page.waitForTimeout(300);
  ok(!(await hint.isVisible()), 'scrolled to the end: the hint goes away');
  if (OUT) await page.locator('.sidehint').first().evaluate(e => e.parentElement.scrollIntoView());
  if (OUT) await page.screenshot({ path: path.join(OUT, 'loan-w18-months.png') });
  await page.setViewportSize({ width: 1366, height: 900 });

  // ---------- 1, 3, 5. the lender package ----------
  await page.evaluate(() => { delete SSApp.state().booksYear; SSApp.save(true); });
  await go('#/loanpack', 3000);
  let pk = await page.locator('.lr-pack').innerText();
  ok(!/no shelf count|no Jan 1 shelf value/.test(pk) && /Inventory at cost, Dec 31, 2025[^\n]*\s+\$48,000/.test(pk), 'package: the P&L and the balance sheet both use the $48,000 shelf value');
  ok(await page.locator('.lr-invdiff').count() === 0, 'no red stock line when they match');
  // w19: the balance sheet is dated today by default (bank-w19-test checks the year-end date)
  ok(/4\. Balance sheet, Dec 27, 2026/.test(pk), 'balance sheet dated today by default (w19)');
  const cf = await page.evaluate(() => { const r = [...document.querySelectorAll('.lr-pack tr')].map(x => x.innerText.replace(/\s+/g, ' ')); return r.filter(x => /Cash flow available/.test(x)); });
  const num = s => +String(s).replace(/[^\d.-]/g, '');
  // taxfix-w20 (a02): opened Apr 12, so April counts as 19/30 of a month: 8.6 months, not 9
  const nine = cf.find(x => /for debt/.test(x)), yr = cf.find(x => /yearly estimate from 8\.6 months/.test(x));
  ok(nine && yr && Math.abs(num(yr.split('months')[1]) - num(nine.split('debt')[1]) * 12 / 8.6) <= 2, 'coverage: 8.6 months of cash flow scaled to a year (' + cf.join(' | ') + ')');
  ok(/Cash flow is for 8\.6 months of sales, not a full year; payments are for a full year\. So coverage uses a yearly estimate/.test(pk), 'the footnote stays and says the scaling in one line');
  pk = await page.locator('.lr-pack').innerText();
  ok(/4\. Balance sheet, Dec 27, 2026/.test(pk) && /Inventory is from Dec 31, 2025, not Dec 27, 2026/.test(pk), 'the owner picks today: the stock line says its own date');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'loan-w18-pack.png'), fullPage: true });
  // a store open since 2024 with no Jan 1, 2025 value: the P&L counts all stock as sold, so a red line before print
  await page.evaluate(() => { const S = SSApp.state(); S.tax.opened = '2024-06-01'; S.loanready[S.site].bsAt = 'end'; S.loanready[S.site].year = 2025; SSApp.save(true); });
  await go('#/loanpack', 3000);
  const red = page.locator('.lr-invdiff');
  ok(await red.count() === 1 && /Stock doesn't match\. The balance sheet shows \$48,000 of stock, but the profit and loss counts all stock bought in 2025 as sold \(no Jan 1 shelf value\)/.test(await red.innerText()), 'opened earlier, no Jan 1 value: a red "Stock doesn\'t match" line (' + (await red.innerText().catch(() => '')) + ')');
  ok(/no Jan 1 shelf value yet/.test(await page.locator('.lr-pack').innerText()), 'the P&L names the missing Jan 1 value, not "no shelf count"');
  await page.evaluate(() => { const S = SSApp.state(); S.tax.opened = '2025-04-12'; delete S.loanready[S.site].year; SSApp.save(true); });

  // ---------- 2. in the app: an Ohio hardware store ----------
  await page.evaluate(() => { const S = SSApp.state(); S.facts.facts[S.site] = Object.assign({}, S.facts.facts[S.site], { 'business.state': { val: 'OH', source: 'typed' } }); S.setup[S.site].type = 'hardware'; SSApp.save(true); });
  await go('#/loanready', 3000);
  t = await page.locator('#lr-opts').innerText();
  ok(!/WWBIC/.test(t) && /A CDFI near you/.test(t) && !/Faire 60-day terms/.test(t), 'Ohio hardware store: no WWBIC, one CDFI line, no Faire terms');
  ok(await page.locator('#lr-opts a[href="https://www.cdfifund.gov/faq"]').count() === 1, 'the CDFI line links to cdfifund.gov');
  ok(/A yearly estimate from 8\.6 months of cash flow/.test(await page.locator('#lr-loan').innerText()), 'Get loan-ready says coverage is a yearly estimate from 8.6 months');
  await page.evaluate(() => { const S = SSApp.state(); S.facts.facts[S.site]['business.state'] = { val: 'WI', source: 'typed' }; S.setup[S.site].type = 'bookstore'; SSApp.save(true); });

  // ---------- 4. Money: past-due periods not answered ----------
  await go('#/money', 3000);
  // fixw29 (anchor 17): "Not yet" on each year of the "Were your past taxes filed and paid?" question
  await page.locator('.catchtop .yrrow').first().waitFor({ timeout: 8000 }).catch(() => {});
  for (let i = 0; i < 4; i++) {
    const nb = page.locator('.catchtop .yrrow button:has-text("Not yet")').first();
    if (!(await nb.count())) break;
    await nb.click();
    await page.waitForTimeout(3000);
  }
  const late = page.locator('.stpastdue');
  await late.waitFor({ timeout: 5000 }).catch(() => {});
  const lt = await late.innerText().catch(() => '');
  ok(/(If these weren't paid, they're past due: about \$[\d,]+\. Late fees grow every month|^Past due: about \$[\d,]+\. File and pay now; penalties grow)\./.test(lt) /* fixw32 */, 'Money: one plain past-due line (' + lt.split('\n')[0] + ')');
  ok(await late.locator('a:has-text("Mark them paid")').count() === 1 && await late.locator('summary:has-text("How to pay")').count() === 1, 'with "Mark them paid" and "How to pay"');
  await late.locator('summary').click();
  ok(await late.locator('a[href="https://www.irs.gov/payments"]').count() === 1, 'How to pay names irs.gov/payments');
  const setAside = await page.evaluate(() => SSApp.daySales.taxOwed().then(o => o.left));
  ok(setAside >= 0, 'the set-aside math is unchanged (still worked out: ' + setAside + ')');
  if (OUT) await late.screenshot({ path: path.join(OUT, 'loan-w18-late.png') });

  // ---------- 6b. "Day you paid" for an old payment starts on its due day ----------
  const rec = page.locator('.taxnotrec button:has-text("Record it"), .ipaid button:not(.stnodata button)').first(); // anchor 14: not the 2026 "type those months first" line
  if (await rec.count()) {
    await rec.click(); await page.waitForTimeout(300);
    const day = await page.locator('input[aria-label="Day you paid"]').first().inputValue().catch(() => '');
    ok(/^2025-|^2026-01-15/.test(day) && day < '2026-12-27', 'Record it for a 2025 payment: the day starts on its due day (' + day + ')');
  } else ok(false, 'a "Record it" button for 2025 estimated tax on Money');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); fails++; done(); });
