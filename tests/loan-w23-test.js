// Run: node tests/loan-w23-test.js [screenshot folder]
// Round 23 (anchor 12, a02): loan papers a banker believes. Demo app on Dec 27, 2026, no Shopify; a store open since
// 2024 with all of 2025 typed on Tax year, no estimated tax recorded for 2025, household costs typed in the statement:
//   1. Coverage and the most you could borrow take the estimated income tax off the cash flow first (or owner draws
//      when they were more, store side only); the package shows that line
//   2. One "Unpaid or back taxes" box in the personal statement, filled from the books until typed ("check it"); the
//      "Tax lien or back taxes" line is ticked and links to it; an older "Back taxes owed" answer moves over
//   3. The loan amount box applies while typing; dependent figures follow
//   4. One rounding rule for rates: 9.25% in the compare list and the package
//   5. Tax year: stock typed by month reads as typed (no "Expenses … plus $X more"); a Dec 31 count fills the
//      Inventory Dec 31 box (one figure)
//   6. Sales by month opens on this year when the remembered year is from an earlier visit
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); };
const near = (a, b, d) => Math.abs(a - b) <= (d == null ? 1 : d);
const num = s => +String(s || '').replace(/[^\d.-]/g, '');

// ---------- 1. pure: coverage takes the tax (or larger draws) off first ----------
{
  const ctx = { window: {}, console }; ctx.window.window = ctx.window; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'capital-data.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'capital.js'), 'utf8'), ctx);
  const X = ctx.window.SSCapital;
  const a = X.coverage({ profit: 100000, interest: 0, dep: 0, debtYear: 0, newYear: 20000, tax: 30000, living: 40000 });
  ok(a.pre === 100000 && a.cf === 70000 && near(a.store, 3.5, 1e-9) && near(a.global, (100000 - 30000 - 40000) / 20000, 1e-9), '1. tax comes off the store and the household cash flow (' + a.store + ', ' + a.global + ')');
  const b = X.coverage({ profit: 100000, debtYear: 0, newYear: 20000, tax: 30000, draws: 50000, living: 40000 });
  ok(b.cf === 50000 && b.byDraws && near(b.global, 1.5, 1e-9), '1. draws larger than the tax: the store side takes off draws, the household side the tax and living costs');
  const c = X.coverage({ profit: 100000, debtYear: 0, newYear: 20000 });
  ok(c.cf === 100000 && c.out === 0, '1. no tax known: nothing taken off (older callers)');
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
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 1500); };
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, SSApp.state().site); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv;';
  const ms = JSON.stringify(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12']);

  // Open since 2024; 2025: $30,000 sales, $15,000 stock bought, $2,000 rent a month; shelf $40,000 Jan 1, $48,000 Dec 31
  await page.evaluate(() => { const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.exp = []; S.cashflow = S.cashflow || {}; S.cashflow[S.site] = { bank: 20000 };
    S.tax = Object.assign({}, S.tax, { opened: '2024-01-02' }); delete S.tax.paidOut;
    S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
    S.household = { costs: [] };
    S.loanready = { [S.site]: { noPay: true, amount: 25000, rate: 9.25, years: 5, purpose: 3, set: { amount: true }, pfs: { living: 40000, taxdue: 500 } } };
    S.booksSite = S.site; delete S.booksYear; delete S.booksYearAt; SSApp.save(true); });
  await setYear(2025, clean + "const ms = " + ms + "; Y.salesTypedBy = { [site]: Object.fromEntries(ms.map(m => ['2025-' + m, 30000])) }; Y.stockTypedBy = { [site]: Object.fromEntries(ms.map(m => ['2025-' + m, 15000])) }; Y.rentTypedBy = { [site]: Object.fromEntries(ms.map(m => ['2025-' + m, 2000])) }; Y.begInv = 40000; Y.endInv = 48000;");
  await setYear(2026, clean + "Y.salesTypedBy = { [site]: { '2026-01': 30000 } };");
  const c25 = await page.evaluate(async () => { const c = await SSApp.books.compute(2025, 'all'); const d = await SSApp.books.missedPast(2025); return { profit: c.profit, rate: c.rate, owed: d && d.owed }; });
  // the loan screens use storeNumbers (wages estimated from the demo team list come off the profit)
  const N = await page.evaluate(async () => { const n = await SSApp.capital.storeNumbers(); return { profit: n.profit, rate: n.c.rate, year: n.year }; });
  const taxWant = Math.round(N.profit * N.rate);
  ok(c25.profit > 0 && c25.owed > 0, 'setup: 2025 profit ' + c25.profit + ', estimated tax not recorded ' + c25.owed);

  // ---------- 1. the lender package ----------
  await go('#/loanpack', 3000);
  const rows = await page.evaluate(() => [...document.querySelectorAll('.lr-pack tr')].map(x => x.innerText.replace(/\s+/g, ' ')));
  const row = re => rows.find(x => re.test(x)) || '';
  const pre = num(row(/^Cash flow available, before income tax/).split('tax')[1]), less = num(row(/^Less estimated income tax/).split('tax')[1]), after = num(row(/^Cash flow after income tax/).split('tax')[1]);
  ok(near(less, -taxWant) && near(after, pre - taxWant), '1. package: estimated income tax comes off the cash flow (' + [row(/, before income tax/), row(/^Less/), row(/^Cash flow after/)].join(' | ') + ')');
  const pay12 = await page.evaluate(() => SSApp.capital.pmt(25000, 9.25, 5) * 12);
  const covS = num(row(/^Coverage, the store/).split('store')[1]), covH = num(row(/^Coverage with household/).split('costs')[1]);
  ok(near(covS, (pre - taxWant) / pay12, 0.01) && near(covH, (pre - taxWant - 40000) / pay12, 0.01), '1. store and household coverage both after the tax, a typed living box too (' + covS + ', ' + covH + ')');
  if (OUT) { await page.setViewportSize({ width: 390, height: 844 }); await page.locator('.lr-pack section', { hasText: '6. Debt service coverage' }).screenshot({ path: path.join(OUT, 'loan-w23-pack-phone.png') }); await page.setViewportSize({ width: 1366, height: 900 }); }

  // ---------- 2. one tax box in the personal statement, from the books ----------
  const pf = await page.evaluate(() => { const m = SSApp.state().loanready[SSApp.state().site]; return m.pfs; });
  ok(pf.taxes === 500 && !('taxdue' in pf), '2. an older "Back taxes owed" answer moved into the one box (' + JSON.stringify(pf) + ')');
  await page.evaluate(() => { const S = SSApp.state(); S.loanready[S.site].pfs.taxes = null; S.loanready[S.site].packPfs = true; SSApp.save(true); });
  // w29 (a02): the box is the lender package's own back-tax total (past estimated tax, this year's, sales tax)
  const btA = await page.evaluate(async () => (await SSApp.capital.backTaxes(await SSApp.capital.storeNumbers())).amt);
  await go('#/loanpack', 3000);
  const pk = await page.locator('.lr-pack').innerText();
  // fixw34 (a02): what is not answered is left out of it (it is on the "To check before the bank" page)
  const btP = +((pk.match(/Unpaid or back taxes \(from the books[^)]*; to be checked\)\s+\$([\d,]+)/) || ['', '0'])[1].replace(/,/g, ''));
  ok(/To check before the bank/.test(pk) ? btP < btA : btP === btA, '2. the package statement lists the books figure less what is not answered (' + btP + ' of ' + btA + ')');
  await go('#/loanready', 3500);
  await page.evaluate(() => { document.querySelector('#lr-pfs').open = true; document.querySelectorAll('#lr-odds details').forEach(d => (d.open = true)); });
  const taxBox = page.locator('input[aria-label="Unpaid or back taxes"]');
  ok(await page.locator('input[aria-label="Back taxes owed"]').count() === 0 && (await taxBox.getAttribute('placeholder') || '').startsWith(String(btA)), '2. one box, its hint from the books (' + await taxBox.getAttribute('placeholder') + ')');
  ok(/From your books, check it: \$[\d,]+ of 2025 estimated income tax with no payment recorded, and sales tax collected and not marked paid\. Type the real amount \(0 if it is paid\)\./.test(await page.locator('.lr-btax').innerText()), '2. the box says it is from the books, check it');
  const lien = page.locator('.lr-derog label', { hasText: 'Tax lien or back taxes' });
  // lender2-w24 (a02): the books' estimate never ticks it; it asks, with a link to the box
  ok(!(await lien.locator('input').isChecked()) && !(await lien.locator('input').isDisabled()) && await page.locator('.lr-derog .lr-btask a', { hasText: /\(not answered\) ›$/ }).count() === 1, '2. the "Tax lien or back taxes" line is not ticked from the books and links to the box');
  await taxBox.fill('0'); await taxBox.dispatchEvent('change'); await page.waitForTimeout(500);
  ok(!(await page.locator('.lr-derog label', { hasText: 'Tax lien or back taxes' }).locator('input').isChecked()) && (await page.locator('.lr-btax').innerText()) === '', '2. typing 0 (paid) unticks it and drops the books note');

  // ---------- 1, 3. Get loan-ready: most you could borrow, and the amount box while typing ----------
  const top = async () => page.locator('#lr-loan .lr-answer').innerText();
  const most = num(((await top()).match(/most you could borrow: about (\$[\d,]+)/) || [])[1]);
  const mostWant = await page.evaluate(([p, t]) => { const room = Math.min((p - t) / 1.25, (p - t - 40000) / 1.25); const n = 60, i = 9.25 / 1200; return room / 12 * (1 - Math.pow(1 + i, -n)) / i; }, [pre, taxWant]);
  ok(near(most, mostWant, 2), '1. the most you could borrow is figured after the income tax (' + most + ' vs ' + Math.round(mostWant) + ')');
  if (OUT) { await page.setViewportSize({ width: 390, height: 844 }); await page.locator('#lr-loan').screenshot({ path: path.join(OUT, 'loan-w23-loan-phone.png') }); await page.setViewportSize({ width: 1366, height: 900 }); }
  ok(/Taken off the cash flow first: about \$[\d,]+ a year of estimated income tax/.test(await page.locator('#lr-loan').innerText()), '1. Get loan-ready says the tax came off first');
  const amt = page.locator('input[aria-label="Amount in dollars"]');
  const pay0 = (await top()).match(/\$[\d,]+ a month/)[0];
  await amt.click(); await amt.fill(''); await amt.pressSequentially('30000', { delay: 40 }); await page.waitForTimeout(900);
  const pay1 = (await top()).match(/\$[\d,]+ a month/)[0], want30 = await page.evaluate(() => '$' + Math.round(SSApp.capital.pmt(30000, 9.25, 5)).toLocaleString('en-US') + ' a month');
  ok(pay0 !== pay1 && pay1 === want30 && await amt.inputValue() === '30000', '3. typing 30000 (no Enter) changes the payment (' + pay0 + ' -> ' + pay1 + ')');
  ok(/Ways to fund \$30,000/.test(await page.locator('#lr-opts').innerText()) && await page.evaluate(() => SSApp.state().loanready[SSApp.state().site].amount) === 30000, '3. the compare list and the saved amount follow');

  // ---------- 4. one rounding rule ----------
  const opts = await page.locator('#lr-opts').innerText();
  ok(/9\.25%\s*a year/.test(opts) && !/9\.3%/.test(opts), '4. the credit union rate shows 9.25%, as the loan does');
  await go('#/loanpack', 3000);
  ok(/Payment at 9\.25%/.test(await page.locator('.lr-pack').innerText()), '4. the package says 9.25% too');

  // ---------- 5. Tax year inventory ----------
  await page.evaluate(() => { const S = SSApp.state(); S.booksYear = 2025; delete S.booksYearAt; SSApp.save(true); });
  await go('#/books', 3500);
  let t = await page.locator('main').innerText();
  ok(/Typed as Stock bought by month/.test(t) && !/Expenses marked Inventory purchases[^\n]*plus \$180,000 more/.test(t), '5. stock typed by month reads as typed, no "Expenses … plus $180,000 more"');
  await page.evaluate(() => { const d = [...document.querySelectorAll('main details')].find(x => /Type a counted value/.test(x.querySelector('summary').textContent)); d.open = true; });
  const one = await page.locator('main .invone').innerText().catch(e => 'ERR ' + e.message.slice(0, 80));
  ok(/Inventory Dec 31 is \$48,000(\.00)? \(the box above\)/.test(one), '5. the count form shows the Dec 31 figure it shares (' + one + ')');
  const form = page.locator('main details', { hasText: 'Type a counted value' }).locator('form');
  await form.locator('input[name=d]').fill('2025-12-31'); await form.locator('input[name=v]').fill('51000');
  await form.locator('button[type=submit]').click(); await page.waitForTimeout(1500);
  const endInv = await page.evaluate(async () => (await SSApp.books.DB.year(2025)).endInv);
  ok(endInv === 51000, '5. a Dec 31 count saves into Inventory Dec 31 (' + endInv + ')');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'loan-w23-books.png'), fullPage: false });

  // ---------- 6. the remembered year ----------
  await page.evaluate(() => { const S = SSApp.state(); S.booksYear = 2025; S.booksYearAt = { y: 2025, at: 'an earlier visit' }; SSApp.save(true); });
  await go('#/books', 3000);
  let h2 = await page.evaluate(() => { const s = document.querySelector('main select.bkyear'); return s && s.value; });
  t = await page.locator('main').innerText();
  ok(h2 === '2026' && /Check the year first\. These boxes are for 2026\./.test(t), '6. a year from an earlier visit: Sales by month opens on 2026 (' + h2 + ')');
  await page.selectOption('main select.bkyear', '2025'); await page.waitForTimeout(2500);
  h2 = await page.evaluate(() => document.querySelector('main select.bkyear').value);
  ok(h2 === '2025' && /These boxes are for 2025\./.test(await page.locator('main').innerText()), '6. picking 2025 now keeps 2025');
  await go('#/home', 800); await go('#/books', 3000);
  ok(await page.evaluate(() => document.querySelector('main select.bkyear').value) === '2025', '6. ...while the app stays open');

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close();
  done();
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); fails++; done(); });
