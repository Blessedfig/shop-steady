// Run: node tests/lender-w10-test.js [screenshot folder]
// Wave 10 lender and tax figures (Dec 25 playtest zv333, council r127 C), demo app on Dec 25 2026, no Shopify. A store
// that opened Apr 1 2025: 2025 typed for Apr to Dec, nothing yet for 2026.
//   1. Get loan-ready and the lender package use Tax year 2025 as it is (no dashes, no $0 cash flow, the stock count);
//      a loan amount set on Get loan-ready brings the rate, years and use shown with it
//   2. "I paid it" asks which payment, the day and the amount, saves an Owner pay record, and first offers a record
//      already there (a Jan 15 payment saved under the new year) so nothing counts twice
//   3. Estimated tax: the year is spread over the payments due after opening; Owner pay's lines add up to the year
//   4. The loan sliders on Loans and capital start from the books' margin and sales; Get loan-ready shows the same margin
//   5. No "No sales yet" for months before opening; Money's Tax year card says "No 2026 sales yet; 2025 has $X"
//   6. An inventory number typed on Tax year survives a redraw of the screen
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-25T15:00:00'));
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.ripplePanel, null, { timeout: 20000 });
  const txt = () => page.locator('main').innerText();
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 1500); };
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, SSApp.state().site); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv; delete Y.plan;';
  const AD = ['04', '05', '06', '07', '08', '09', '10', '11', '12'];
  await page.evaluate(() => { const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.exp = []; S.cashflow = S.cashflow || {}; S.cashflow[S.site] = { days: {} };
    S.tax = Object.assign({}, S.tax, { opened: '2025-04-01' }); delete S.tax.paidOut;
    S.payroll = Object.assign({}, S.payroll, { est: [] }); S.ripple = {};
    S.loanready = {}; S.booksSite = S.site; delete S.booksYear; SSApp.save(true); });
  // 2025: $20,000 sales a month, stock bought $12,000 a month, Jan 1 stock 0, Dec 31 count $10,000 (margin 43.9%), rent and pay typed
  await setYear(2025, clean + "const o = a => Object.fromEntries(" + JSON.stringify(AD) + ".map(m => ['2025-' + m, a])); Y.salesTypedBy = { [site]: o(20000) }; Y.stockTypedBy = { [site]: o(12000) }; Y.rentTypedBy = { [site]: o(1500) }; Y.payTypedBy = { [site]: o(3000) }; Y.begInv = 0; Y.endInv = 10000;");
  await setYear(2026, clean);

  // ---------- 1. the numbers come from Tax year 2025, as they are ----------
  const N = await page.evaluate(async () => { const n = await SSApp.capital.storeNumbers(); return { year: n.year, src: n.src, sales: n.sales, cogs: n.cogs, inv: n.inv, scaled: !!n.scaled }; });
  ok(N.year === 2025 && N.sales === 180000 && N.cogs === 98000 && N.inv === 10000 && !N.scaled, 'loan numbers: Tax year 2025 as it is, 9 months, not scaled (' + JSON.stringify(N) + ')');
  ok(/Tax year 2025 \(9 months of sales, open from Apr 1, 2025\)/.test(N.src), 'it says the months and the opening day (' + N.src + ')');
  await page.evaluate(() => { const S = SSApp.state(), m = SSApp.capital.LR(); m.amount = 30000; m.set = { amount: true }; m.rate = 9.25; m.years = 5; m.purpose = 3; m.pfs = Object.assign({}, m.pfs, { living: 20000 }); SSApp.save(true); }); // w17: coverage waits for household costs
  await go('#/loanready', 3000);
  let t = await txt();
  ok(/your 46% margin/.test(t) && !/45% margin/.test(t), 'Get loan-ready: the margin is the books\' (46% after the stock count)');
  await go('#/loanpack', 3000);
  let pk = await page.locator('.lr-pack').innerText();
  ok(/Sales\s+\$180,000/.test(pk) && /Cost of goods sold\s+\$98,000/.test(pk) && !/Cash flow available for debt\s+\$0\b/.test(pk), 'package: sales and cost of goods from Tax year 2025, cash flow not $0');
  ok(/Inventory at cost, Dec 31, 2025[^\n]*\s+\$10,000/.test(pk), 'package: the Dec 31 stock count, not "not entered"');
  ok(/Amount\s+\$30,000/.test(pk) && /Payment at 9\.25%\s+\$[\d,]+ a month/.test(pk) && /Term asked\s+5 years/.test(pk) && !/not set yet/.test(pk), 'package: the loan set on Get loan-ready, rate and term included, no "not set yet"');
  ok(/Coverage[^\n\t]*\s+[\d.]+x/.test(pk), 'package: coverage uses that loan');
  if (OUT) await page.locator('.lr-pack').screenshot({ path: path.join(OUT, 'lender-w10-pack.png') });

  // ---------- 3. estimated tax spread over the payments due after opening ----------
  const q = await page.evaluate(async () => { const B = SSApp.books, c = await B.compute(2025, 'all'), d = B.taxDueFor(c, B.taxDates(2025)[3]);
    return { set: Math.round(d.set), q: d.quarters.map(x => [x.q, x.before, x.suggest]), total: d.total, missed: d.notRec.map(x => x.q) }; });
  const sum = q.q.reduce((a, x) => a + x[2], 0);
  ok(q.q[0][1] && q.q[0][2] === 0 && q.q.slice(1).every(x => !x[1] && x[2] > 0) && Math.abs(sum - q.set) <= 2, 'Q1 not due; Q2 to Q4 each a third, adding up to the year (' + JSON.stringify(q) + ')');
  ok(q.missed.join() === '2,3,4' && q.total === q.set, 'not recorded yet: Q2 to Q4; the year so far: the whole year');

  // ---------- 2. "I paid it" ----------
  // a Q4 2025 payment made Jan 15 2026 but saved under 2026
  await page.evaluate(() => { SSApp.state().payroll.est = [{ id: 'w10e', y: 2026, q: 'Q4', to: 'fed', date: '2026-01-15', amt: 700 }]; SSApp.save(true); });
  await go('#/money', 3000);
  const line = page.locator('main .taxmissedpast');
  ok(await line.count() === 1 && /(?:Not recorded: |Not answered: did you pay 2025\? Due )Jun 16, Sep 15, Jan 15, 2026 \(about \$[\d,]+ each\)/.test(await line.innerText()) && !/Apr 15/.test(await line.innerText()), 'Money: 2025 payments not recorded from Q2 on, not Q1 (' + (await line.innerText().catch(() => '')) + ')');
  await line.locator('button:has-text("Record it")').click(); await page.waitForTimeout(300);
  ok(await line.locator('select[aria-label="Which payment"] option').count() === 3 && await page.locator('main .taxmissedpast').count() === 1, '"Record it" asks which of the three; none hidden');
  await line.locator('select[aria-label="Which payment"]').selectOption({ label: 'Q4 2025, due Jan 15, 2026' });
  await page.waitForTimeout(200);
  const found = await line.innerText();
  ok(/Already recorded: \$700 on Jan 15, 2026, saved for Q4 2026/.test(found), 'it finds the payment already saved under 2026 first (' + found.replace(/\n/g, ' / ') + ')');
  if (OUT) await line.screenshot({ path: path.join(OUT, 'lender-w10-ipaid.png') });
  await line.locator('button:has-text("Yes, it is for Q4")').click(); await page.waitForTimeout(2500);
  let est = await page.evaluate(() => SSApp.state().payroll.est);
  ok(est.length === 1 && est[0].y === 2025 && est[0].q === 'Q4', 'moved to Q4 2025, not added twice (' + JSON.stringify(est) + ')');
  const l2 = page.locator('main .taxmissedpast');
  // w15 (a06): still "not recorded" (asked), not called missed, after one is recorded
  ok(await l2.count() === 1 && /(?:Not recorded: |Not answered: did you pay 2025\? Due )Jun 16, Sep 15 /.test(await l2.innerText()), 'the other two are still asked about');
  await l2.locator('button:has-text("Record it")').click(); await page.waitForTimeout(300);
  await l2.locator('input[aria-label="Day you paid"]').fill('2025-06-13'); await l2.locator('input[aria-label="Amount paid ($)"]').fill('900');
  await l2.locator('button:has-text("Save payment")').click(); await page.waitForTimeout(2500);
  est = await page.evaluate(() => SSApp.state().payroll.est);
  ok(est.length === 2 && est[1].y === 2025 && est[1].q === 'Q2' && est[1].amt === 900 && est[1].date === '2025-06-13', 'a new payment is saved on Owner pay with its day and amount');
  const q2 = await page.evaluate(async () => { const B = SSApp.books, c = await B.compute(2025, 'all'), d = B.taxDueFor(c, B.taxDates(2025)[3]); return { set: Math.round(d.set), amount: d.total, missed: d.notRec.map(x => x.q) }; });
  ok(q2.missed.join() === '3' && Math.abs(q2.amount - (q2.set - 1600)) <= 1, 'totals count the payments: Q3 still not recorded, $1,600 less owed (' + JSON.stringify(q2) + ')');

  // Owner pay for 2025: the per-payment lines add up to the year
  await page.evaluate(() => { SSApp.state().payYear = 2025; SSApp.save(true); });
  await go('#/ownerpay', 3000);
  t = await txt();
  const shares = [...t.matchAll(/(?:of about|about) \$([\d,]+(?:\.\d\d)?) was due|paid \$[\d,.]+ of about \$([\d,]+(?:\.\d\d)?)/g)].length;
  ok(/Q1 due[^\n]*none due, the store was not open yet/.test(t) && shares >= 1, 'Owner pay: Q1 none due, the others a share');
  await page.evaluate(() => { delete SSApp.state().payYear; SSApp.save(true); });

  // ---------- 4. loan sliders from the books ----------
  await go('#/loans', 3500);
  const sl = await page.evaluate(() => [...document.querySelectorAll('main input[type=range]')].map(r => [(r.closest('label, .rp-sl, div') || r).textContent.trim().slice(0, 40), r.value]));
  const sales = (sl.find(x => /sales a month/i.test(x[0])) || [])[1];
  ok(sales === '20000', 'Loans and capital: sales a month starts at the books\' $20,000 (' + JSON.stringify(sl) + ')');
  t = await txt();
  ok(/46% margin/.test(t) && !/42% margin/.test(t), 'Loans and capital: the books\' margin, not 42%');

  // ---------- 5. months before opening, and the empty year ----------
  await page.evaluate(() => { SSApp.state().booksYear = 2025; SSApp.save(true); });
  await go('#/books', 3000);
  t = await txt();
  ok(!/No sales yet for Jan/.test(t), 'Tax year 2025: no "No sales yet" for Jan to Mar');
  const card = await page.evaluate(async () => { const box = document.createElement('div'); document.body.append(box); SSApp.ownerHooks.forEach(f => { try { f(box); } catch (e) {} });
    await new Promise(r => setTimeout(r, 2500)); const t2 = box.innerText; box.remove(); return t2; });
  ok(/No 2026 sales yet; 2025 has \$180,000/.test(card) && !/No sales are in the app yet/.test(card), 'Money card: "No 2026 sales yet; 2025 has $180,000"');

  // ---------- 6. a typed inventory number survives a redraw ----------
  const box = page.locator('main input[name="end"]');
  await box.fill('12345');
  await page.evaluate(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); SSApp.route(); });
  await page.waitForTimeout(2500);
  ok(await page.locator('main input[name="end"]').inputValue() === '12345', 'Tax year: a typed Dec 31 value is still there after a redraw');
  await page.locator('main input[name="end"]').locator('xpath=ancestor::form').locator('button:has-text("Save")').click(); await page.waitForTimeout(2500);
  const endInv = await page.evaluate(async () => (await SSApp.books.DB.year(2025)).endInv);
  ok(endInv === 12345, 'Save keeps it (' + endInv + ')');

  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
