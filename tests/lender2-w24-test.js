// Run: node tests/lender2-w24-test.js [screenshot folder]
// Dec 27 anchor 13 (a02): lender papers that say only what the numbers show. Demo app on Dec 27, 2026, no Shopify:
//   1. "What would raise it most" words each reason from its number: a store with a profit whose household costs use
//      up the cash flow reads "after household costs, nothing is left each month", never "why last year lost money"
//   2. The books' unconfirmed estimated tax never ticks "Tax lien or back taxes" (no score cap); it is a link that
//      asks ("The app sees possible back taxes of $X (not answered) ›", w29). A typed amount still ticks it.
//   3. Lender balance sheet: each line rounded once, equity = the rounded totals' difference; a payment answered
//      "not paid" reads "You said not paid", not "Not answered, so ... not confirmed"
//   4. Household starter list: store lines say "skip if the store pays it"; home lines don't
//   5. "Yes, all paid" in Taxes from before the app saves at once and says so on the card (with Undo); it stays saved
//      after the income tax answers are saved and the page reloads
//   6. Tax year: Sales by month comes right under "<year> at a glance"; the rate and due days are folded; one year
//      picker on the page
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

  // ---------- the loan store: open since 2024, all of 2025 typed, no 2025 estimated tax recorded ----------
  const loanStore = async (pfs) => {
    await page.evaluate(p => { const S = SSApp.state(); S.site = 'main';
      S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
      S.exp = []; S.cashflow = { main: { bank: 20000.6, accounts: [], days: {} } };
      S.tax = Object.assign({}, S.tax, { opened: '2024-01-02', filed: {} }); delete S.tax.paidOut;
      S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
      S.duties = { main: { a: { salesTax: 'quarter' }, stPaid: [], stAsked: true } };
      S.household = { costs: [] };
      S.loanready = { main: { noPay: true, credit: 720, equity: 10, relation: 1, amount: 25000, rate: 9.25, years: 5, purpose: 3, set: { amount: true }, over: { otherLiab: 1234.6 }, pfs: p } };
      S.booksSite = 'main'; delete S.booksYear; delete S.booksYearAt; SSApp.save(true); }, pfs);
    await setYear(2025, clean + 'Y.salesTypedBy = { [site]: ' + ms(2025, ALL, 30000) + ' }; Y.stockTypedBy = { [site]: ' + ms(2025, ALL, 15000) + ' }; Y.rentTypedBy = { [site]: ' + ms(2025, ALL, 2000) + ' }; Y.begInv = 40000; Y.endInv = 48000;');
    await setYear(2026, clean + "Y.salesTypedBy = { [site]: { '2026-01': 30000 } };");
  };

  // ---------- 1. reasons from their own numbers ----------
  await loanStore({ living: 400000 });
  const N = await page.evaluate(async () => { const n = await SSApp.capital.storeNumbers(); return { profit: n.profit }; });
  await go('#/loanready', 4000);
  const odds = await page.locator('#lr-odds').innerText();
  ok(N.profit > 0, '1. setup: the store made a profit (' + N.profit + ')');
  ok(/Coverage: after household costs, nothing is left each month \(-\$[\d,]+ a month\)/.test(odds), '1. the reason names household costs: "' + ((odds.match(/Coverage: after household[^\n]*/) || [''])[0]) + '"');
  ok(!/lost money/.test(odds), '1. no "why last year lost money" for a store with a profit');
  // a real loss still says so
  await page.evaluate(() => { const S = SSApp.state(); S.loanready.main.over.profit = -5000; S.loanready.main.pfs.living = 30000; SSApp.save(true); });
  await go('#/loanready', 4000);
  ok(/Coverage: the store lost money \(-\$5,000 profit\)/.test(await page.locator('#lr-odds').innerText()), '1. a loss year says "the store lost money (-$5,000 profit)"');

  // ---------- 2. the books' estimate asks, never ticks ----------
  await loanStore({ living: 30000 });
  // w29 (a02): the same back-tax total as the lender package (estimated tax and sales tax not recorded paid)
  const bt = await page.evaluate(async () => { const d = await SSApp.capital.backTaxes(await SSApp.capital.storeNumbers()); return d && d.amt; });
  await go('#/loanready', 4000);
  await page.evaluate(() => document.querySelectorAll('#lr-odds details').forEach(d => (d.open = true)));
  const lien = page.locator('.lr-derog label', { hasText: 'Tax lien or back taxes' });
  const ask = (await page.locator('.lr-derog .lr-btask').innerText().catch(() => '')).trim();
  ok(bt > 0 && ask === 'The app sees possible back taxes of $' + bt.toLocaleString('en-US') + ' (not answered) ›', '2. the books figure is a question: "' + ask + '"');
  ok(!(await lien.locator('input').isChecked()) && !(await lien.locator('input').isDisabled()), '2. the tick is left to the owner');
  ok(!/A judgment, lien, back taxes/.test(await page.locator('#lr-odds').innerText()), '2. no lien cap on the score from the books');
  if (OUT) await page.locator('.lr-derog').screenshot({ path: path.join(OUT, 'lender2-w24-derog.png') });
  await page.locator('.lr-derog .lr-btask a').click(); await page.waitForTimeout(800);
  ok(await page.evaluate(() => document.querySelector('#lr-pfs').open), '2. the link opens Your personal statement');
  const taxBox = page.locator('input[aria-label="Unpaid or back taxes"]');
  await taxBox.fill('500'); await taxBox.dispatchEvent('change'); await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelectorAll('#lr-odds details').forEach(d => (d.open = true)));
  const lien2 = page.locator('.lr-derog label', { hasText: 'Tax lien or back taxes' });
  ok(await lien2.locator('input').isChecked() && /A judgment, lien, back taxes/.test(await page.locator('#lr-odds').innerText()), '2. an amount the owner typed ticks it and counts');

  // ---------- 3. the balance sheet adds rounded lines; "You said not paid" ----------
  await loanStore({ living: 30000 });
  await page.evaluate(() => { SSApp.state().payroll.estNo = ['2025-Q1', '2025-Q2', '2025-Q3', '2025-Q4']; SSApp.save(true); });
  await go('#/loanpack', 4000);
  const rows = await page.evaluate(() => [...document.querySelectorAll('.lr-pack tr')].map(x => [...x.children].map(td => td.innerText.trim())));
  const val = re => { const r = rows.find(x => re.test(x[0])); return r ? num(r[1]) : NaN; };
  const ta = val(/^Total assets/), tl = val(/^Total liabilities/), eq = val(/^Owner's equity/);
  ok(ta > 0 && tl > 0 && eq === ta - tl, '3. equity is the shown totals\' difference: ' + ta + ' - ' + tl + ' = ' + eq);
  const lines = rows.slice(rows.findIndex(x => /^Cash in bank/.test(x[0])), rows.findIndex(x => /^Total assets/.test(x[0]))).reduce((a, x) => a + num(x[1]), 0);
  ok(lines === ta, '3. total assets is the sum of the shown lines (' + lines + ')');
  const miss = await page.locator('.lr-missing').innerText().catch(() => '');
  ok(/You said not paid, so about \$[\d,]+ shows as owed/.test(miss) && !/Estimated tax 2025:[^\n]*Not answered/.test(miss), '3. a payment answered "not paid" says so (' + ((miss.match(/You said not paid[^\n]*/) || ['none'])[0]).slice(0, 90) + ')');
  ok(rows.some(x => /^Income tax owed for 2025 \(estimated payments not paid: Apr 15, Jun 16, Sep 15 and Jan 15, 2026\)$/.test(x[0])) && !rows.some(x => /^Taxes owed, not confirmed.*estimated tax 2025/.test(x[0])), '3. the balance sheet line reads owed, not "not confirmed"');

  // ---------- 4. household starters ----------
  await page.evaluate(() => { const S = SSApp.state(); S.household = { costs: [], tab: 'basics' }; SSApp.save(true); });
  await go('#/household', 2000);
  await page.locator('button:has-text("Start with the usual list")').click(); await page.waitForTimeout(800);
  const hh = await page.evaluate(() => [...document.querySelectorAll('main input[aria-label="What"]')].map(i => [i.value, /skip if the store pays it/.test(i.closest('label').textContent)]));
  const rent = hh.find(x => x[0] === 'Store rent'), food = hh.find(x => x[0] === 'Food and gas');
  ok(rent && rent[1] && food && !food[1], '4. "Store rent" says skip if the store pays it; "Food and gas" doesn\'t');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'lender2-w24-household.png') });

  // ---------- 5. Yes, all paid sticks and says so ----------
  const taxStore = async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.site = 'main';
      S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
      S.exp = []; S.cashflow = { main: { bank: 20000, accounts: [], days: {} } };
      S.tax = Object.assign({}, S.tax, { opened: '2025-04-12', filed: {} });
      S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
      S.duties = { main: { a: { salesTax: 'quarter' }, stPaid: [] } }; S.booksSite = 'all'; delete S.booksYear; SSApp.save(true); });
    const M25 = ['04', '05', '06', '07', '08', '09', '10', '11', '12'], M26 = ALL.slice(0, 10);
    await setYear(2025, clean + 'Y.salesTypedBy = { [site]: ' + ms(2025, M25, 30000) + ' }; Y.taxTypedBy = { [site]: ' + ms(2025, M25, 1650) + ' }; Y.stockTypedBy = { [site]: ' + ms(2025, M25, 15000) + ' }; Y.rentTypedBy = { [site]: ' + ms(2025, M25, 2500) + ' }; Y.begInv = 0; Y.endInv = 20000;');
    await setYear(2026, clean + 'Y.salesTypedBy = { [site]: ' + ms(2026, M26, 30000) + ' }; Y.taxTypedBy = { [site]: ' + ms(2026, M26, 1650) + ' }; Y.stockTypedBy = { [site]: ' + ms(2026, M26, 15000) + ' }; Y.rentTypedBy = { [site]: ' + ms(2026, M26, 2500) + ' };');
  };
  const st = () => page.evaluate(() => { const d = SSApp.state().duties.main; return { tb: d.taxBefore || '', n: (d.stPaid || []).length }; });
  await taxStore();
  await go('#/money', 6000);
  await page.evaluate(() => { const d = document.querySelector('main .catchtop details.taxcatch'); if (d) d.open = true; }); await page.waitForTimeout(300); // anchor 16: it stays open for the tab
  await page.locator('main .catchtop button:has-text("Yes, all paid")').click(); await page.waitForTimeout(2500);
  const said = (await page.locator('main .catchtop .styessaid').innerText().catch(() => '')).trim();
  ok(said === 'Sales tax: saved as all paid ✓. Undo', '5. the card says the Yes is saved: "' + said + '"');
  const s1 = await st();
  ok(s1.tb === 'yes' && s1.n === 6, '5. saved at once (' + JSON.stringify(s1) + ')');
  if (OUT) await page.locator('main .catchtop').screenshot({ path: path.join(OUT, 'lender2-w24-yes.png') });
  const est = page.locator('main .catchtop .estbefore input[type=number]');
  for (let i = 0; i < await est.count(); i++) await est.nth(i).fill('1500');
  await page.locator('main .catchtop .estbefore > button').click(); await page.waitForTimeout(2500);
  await page.reload(); await boot(); await page.waitForTimeout(3000);
  const s2 = await st();
  ok(s2.tb === 'yes' && s2.n === 6 && await page.evaluate(() => (SSApp.state().payroll.est || []).length) > 0, '5. after Save answers and a reload, still saved (' + JSON.stringify(s2) + ')');
  // the card's Undo takes it back
  await taxStore();
  await go('#/money', 6000);
  await page.evaluate(() => { const d = document.querySelector('main .catchtop details.taxcatch'); if (d) d.open = true; }); await page.waitForTimeout(300); // anchor 16: it stays open for the tab
  await page.locator('main .catchtop button:has-text("Yes, all paid")').click(); await page.waitForTimeout(2500);
  await page.locator('main .catchtop .styessaid button:has-text("Undo")').click(); await page.waitForTimeout(2500);
  const s3 = await st();
  ok(s3.tb === '' && s3.n === 0 && await page.locator('main .catchtop button:has-text("Yes, all paid")').count() === 1, '5. Undo on the card takes it back (' + JSON.stringify(s3) + ')');

  // ---------- 6. Tax year order and one year picker ----------
  await page.evaluate(() => { const S = SSApp.state(); S.booksYear = 2025; delete S.booksYearAt; SSApp.save(true); });
  await go('#/books', 5000);
  const h2s = await page.evaluate(() => [...document.querySelectorAll('main .card')].filter(x => x.offsetParent).map(x => (x.querySelector('h2') || {}).textContent || '').filter(Boolean));
  const gi = h2s.findIndex(x => /^2025 at a glance/.test(x));
  ok(gi >= 0 && h2s[gi + 1] === 'Sales by month for 2025', '6. Sales by month comes right after the glance (' + h2s.slice(gi, gi + 3).join(' | ') + ')');
  const fold = page.locator('main details.taxratefold');
  ok(await fold.count() === 1 && !(await fold.evaluate(d => d.open)) && /(Tax figures use|We guessed|Your rate:) \d+%/.test(await fold.textContent()) && /Estimated tax payments for 2025 are due/.test(await fold.textContent()), '6. the rate and due days are folded');
  ok(await page.locator('main select[aria-label="Which year these months are for"]').count() === 0 && await page.locator('main select.bkyear').count() === 1, '6. one year picker on the page');
  await page.locator('#salesbymonth a.bkyearlink').click(); await page.waitForTimeout(800);
  ok(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('bkyear')), '6. "Change the year ›" goes to the picker');
  ok(await page.evaluate(() => [...document.querySelectorAll('main .card.taxpastyr')].every(x => !x.hidden || getComputedStyle(x).display === 'none')), '6. no empty card for an empty year-before line');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'lender2-w24-books.png') });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  done();
})().catch(e => { console.log('FAIL crashed: ' + (e && e.stack || e)); process.exit(1); });
