// Run: node tests/money-w17-test.js [screenshot folder]
// Money numbers that never look rosier than the data (Dec 27 anchor 6 playtests a01, a02, a05, a06, a08). Demo app
// on Sunday Dec 27 2026, a Wisconsin bookstore with no register connected, opened Apr 1 2025, quarterly sales tax:
//   1. Weekly summary: a week of typed sales with no stock bought estimates item costs from the 46.6% a typical
//      bookstore keeps, marked "estimate"; Today's "Last week" says the same; stock bought takes over again (a05, a06)
//   2. Money: no stock bought this month: Left takes off estimated item costs too; bills due soon are said next to
//      the headline as "after bills due" (a01)
//   3. Set aside for tax: one rough number when supplier costs are missing, not "can't tell" above "about $X" (a01)
//   4. Sales tax by period: a period with no sales typed says so, with a link, and in orange once it is due (a02)
//   5. Lender package: back taxes not answered print as "Taxes owed, not confirmed"; coverage and the most you could
//      borrow wait for household costs (a02)
//   6. "Sales so far today" on Today's sales and Today when no register sends sales in (a06, a08)
//   7. Tax wording: Q4 says "Oct–Dec" on Money; last year's estimated tax gets its own card on Tax year (a05, a06)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); process.exit(0); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-27T13:00:00'));
  await c.route('https://shop.test/**', rt => { let q = decodeURIComponent(new URL(rt.request().url()).pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.daySales && window.SSCompareData, null, { timeout: 30000 });
  const go = async (hs, w) => { await page.evaluate(x => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = x; }, hs); await page.waitForTimeout(w || 3500); };
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, SSApp.state().site); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  const num = x => +((String(x).match(/\$([\d,]+(?:\.\d+)?)/) || [0, '0'])[1].replace(/,/g, ''));
  const flat = x => String(x || '').replace(/\s+/g, ' ').trim();
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv; delete Y.plan;';
  const months = (y, list, a) => "Object.fromEntries(" + JSON.stringify(list) + ".map(m => ['" + y + "-' + m, " + a + "]))";
  const M25 = ['04', '05', '06', '07', '08', '09', '10', '11', '12'], M26 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'];
  await page.evaluate(async () => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); await SSApp.facts.set('business.state', 'Wisconsin'); SSApp.setStoreTax(5.5);
    const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.exp = []; S.cashflow = S.cashflow || {}; S.cashflow[S.site] = Object.assign(S.cashflow[S.site] || {}, { days: {}, accounts: [], demoSeeded: true });
    S.tax = Object.assign({}, S.tax, { opened: '2025-04-01', filed: {} }); S.payroll = Object.assign({}, S.payroll, { est: [] }); delete S.payroll.estNo;
    S.loanready = {}; S.household = { costs: [] }; S.booksSite = S.site; delete S.booksYear;
    S.duties = S.duties || {}; S.duties[S.site] = { a: { salesTax: 'quarter' }, stPaid: [] }; SSApp.save(true); });
  await setYear(2025, clean + 'Y.salesTypedBy = { [site]: ' + months(2025, M25, 20000) + ' }; Y.taxTypedBy = { [site]: ' + months(2025, M25, 1000) + ' }; Y.stockTypedBy = { [site]: ' + months(2025, M25, 12000) + ' }; Y.rentTypedBy = { [site]: ' + months(2025, M25, 3200) + ' }; Y.payTypedBy = { [site]: ' + months(2025, M25, 2000) + ' }; Y.begInv = 0;');
  await setYear(2026, clean + 'Y.salesTypedBy = { [site]: ' + months(2026, M26, 20000) + ' }; Y.taxTypedBy = { [site]: ' + months(2026, M26, 1000) + ' }; Y.stockTypedBy = { [site]: ' + months(2026, M26, 12000) + ' };');
  // typed days: Mon Dec 21 to Fri Dec 25 ($1,200 each before tax), Dec 13 to 19 the week before
  const days = (from, n, amt) => page.evaluate(([f, nn, a]) => { const S = SSApp.state(), d = S.cashflow[S.site].days;
    for (let i = 0; i < nn; i++){ const k = SSApp.addDays(f, i); d[k] = { total: a * 1.055, tax: Math.round(a * 5.5) / 100, cash: a / 2, card: a * 0.555 }; } SSApp.save(true); }, [from, n, amt]);
  await days('2026-12-21', 5, 1200); await days('2026-12-14', 5, 1000); await days('2026-12-01', 12, 500);

  // ---------- 1. Weekly summary: no stock bought, item costs estimated ----------
  const wk = async () => { await go('#/week/2026-12-20', 5000); return page.evaluate(() => ({ rows: [...document.querySelectorAll('main table.tbl tbody tr')].map(r => [...r.cells].map(x => x.innerText.replace(/\s+/g, ' ').trim())), notes: document.querySelector('main ul.small') ? document.querySelector('main ul.small').innerText : '' })); };
  let w = await wk();
  const row = (w0, t) => (w0.rows.find(r => r[0].startsWith(t)) || []);
  ok(row(w, 'Sales')[1] === '$6,000.00', '1. sales for the week: ' + row(w, 'Sales')[1]);
  ok(/^\$3,204\.00 estimate( Make this real: type your shelf value ›)?$/.test(row(w, 'Cost of items sold')[1] || ''), '1. item costs: $6,000 x 53.4%, marked estimate (' + row(w, 'Cost of items sold')[1] + ')');
  ok(/^\$2,796\.00 estimate$/.test(row(w, 'Gross profit')[1] || '') && /^46\.6%: typical bookstore, not yours yet \(add item costs\)$/.test(row(w, 'Gross margin')[1] || ''), '1. gross profit $2,796, margin 46.6%, both estimates (' + row(w, 'Gross profit')[1] + ' / ' + row(w, 'Gross margin')[1] + ')');
  const left1 = num(row(w, 'Left over')[1]);
  ok(left1 < 2796 && /estimate/.test(row(w, 'Left over')[1]), '1. Left over is under gross profit and says estimate (' + row(w, 'Left over')[1] + ')');
  ok(/so they are an estimate: the 46\.6% a typical independent bookstore keeps \(2018 data\)\./.test(w.notes) && !/stands in for them/.test(w.notes), '1. one line says why (' + flat(w.notes).slice(0, 220) + ')');
  if (OUT) await page.locator('main .card', { hasText: 'Left over' }).first().screenshot({ path: path.join(OUT, 'money-w17-weekly.png') });
  // Today's "Last week" card (under More on Today; the headline on Mondays, below) says the same
  await go('#/home', 6000);
  const lw = flat(await page.evaluate(() => { const x = [...document.querySelectorAll('main .card')].find(c => c.querySelector('h2') && c.querySelector('h2').textContent === 'Last week'); return x ? x.textContent : ''; }));
  ok(/left over \$[\d,.]+ \(estimate: no item costs\)/.test(lw) && Math.abs(num(lw.split('left over')[1]) - left1) < 0.01, '1. Today\'s Last week: "' + lw + '"');
  // stock bought that week: it stands in again, no estimate
  await page.evaluate(() => { const S = SSApp.state(); S.exp.push({ id: 'stk17', site: S.site, date: '2026-12-22', cat: 'Inventory purchases', amt: 2500, payee: 'Supplier' }); SSApp.save(true); });
  w = await wk();
  // w18 (a05, a06): the week before has no stock bought (estimate), so both weeks use the estimate and stock bought is its own row
  ok(row(w, 'Stock bought (Expenses), not taken off above')[1] === '$2,500.00' && /^\$3,204\.00 estimate( Make this real: type your shelf value ›)?$/.test(row(w, 'Cost of items sold (estimate, both weeks)')[1] || ''), '1. with stock bought and a week before on the estimate, both use the estimate: ' + JSON.stringify(row(w, 'Stock bought')));
  await page.evaluate(() => { const S = SSApp.state(); S.exp = S.exp.filter(x => x.id !== 'stk17'); SSApp.save(true); });

  // ---------- 2. Money: the same rule for the month; bills due said next to the headline ----------
  const m = await page.evaluate(async () => { const x = await SSApp.daySales.thisMonth(); return { sales: x.sales, spent: x.spent, pay: x.pay, left: x.left, est: x.cogsEst && x.cogsEst.amt }; });
  ok(m.sales === 17000 && Math.abs(m.est - 17000 * 0.534) < 0.01 && Math.abs(m.left - (m.sales - m.spent - m.pay - m.est)) < 0.01, '2. this month: no stock bought, Left takes off estimated item costs (' + JSON.stringify(m) + ')');
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow[S.site].accounts = [{ id: 'sup17', name: 'Book supplier', kind: 'vendor', balance: 12400, min: 12400, due: '2027-01-26', every: 'once' }]; SSApp.save(true); });
  await go('#/money', 6000);
  const hd = flat(await page.locator('main .head .headline').innerText());
  const card = flat(await page.locator('main .thismonth').innerText());
  // fixw35: one figure on top (after bills due and income tax), the bills step under "How we got this ›"
  const how17 = flat(await page.locator('main .head .headhow').textContent());
  ok(/short so far this month \(Dec 1–27\), after bills due( and income tax)? \(estimate\)/.test(hd) && new RegExp('− \\$12,400 bills due in the next month \\(Owed soon\\) = −\\$' + Math.round(12400 - m.left).toLocaleString('en-US') + '\\b').test(how17), '2. headline: "' + hd.slice(0, 140) + '" / ' + how17.slice(0, 200));
  ok(/Left, estimate:/.test(card) && /No stock bought, so Left takes off about \$9,078\.00 item costs, an estimate: the 46\.6% a typical independent bookstore keeps/.test(card), '2. card: Left says estimate, one line says why');
  ok(/Owed soon: \$12,400\.00 \(Book supplier, due Jan 26\)/.test(card), '2. the Owed soon line is still there');
  if (OUT) await page.locator('main .head').screenshot({ path: path.join(OUT, 'money-w17-head.png') });
  // stock bought this month: no estimate
  await page.evaluate(() => { const S = SSApp.state(); S.exp.push({ id: 'stk17b', site: S.site, date: '2026-12-02', cat: 'Inventory purchases', amt: 4000, payee: 'Supplier' }); S.cashflow[S.site].accounts = []; SSApp.save(true); });
  const m2 = await page.evaluate(async () => { const x = await SSApp.daySales.thisMonth(); return { left: x.left, est: x.cogsEst, sales: x.sales, spent: x.spent, pay: x.pay }; });
  ok(!m2.est && Math.abs(m2.left - (m2.sales - m2.spent - m2.pay)) < 0.01, '2. stock bought this month: no estimate (' + JSON.stringify(m2) + ')');

  // ---------- 3. Set aside: one number when supplier costs are missing ----------
  await setYear(2026, clean + 'Y.salesTypedBy = { [site]: ' + months(2026, M26, 20000) + ' }; Y.taxTypedBy = { [site]: ' + months(2026, M26, 1000) + ' };');
  await page.evaluate(() => { const S = SSApp.state(); S.duties[S.site].stAsked = true; S.exp = []; SSApp.save(true); });
  await go('#/money', 6000);
  const sa = flat(await page.locator('.setaside .salead').first().innerText().catch(() => ''));
  const d3 = await page.evaluate(async () => { const o = await SSApp.daySales.taxOwed(); return { unsure: o.d.unsure, rough: o.d.rough, sales: o.sales }; });
  // w25 (a01): one number and day per tax, then what brings it down
  const wh = v => '\\$' + Math.round(v).toLocaleString('en-US');
  ok(d3.unsure && d3.rough > 0 && new RegExp('^(Put aside ' + wh(d3.sales) + ' for sales tax )?Put aside ' + wh(d3.rough) + ' for income tax by Jan 15 (Put aside \\$[\\d,]+ for payroll taxes Payroll tax still to send: \\$[\\d,.]+ \\([^)]*\\)\\.(?: Keep [^.]*\\.)? )?(?:Goes down when you |Your item costs are a guess here )').test(sa), '3. "' + sa + '" (' + JSON.stringify(d3) + ')');
  ok(!/can't tell/i.test(sa), '3. no "can\'t tell" above a figure');

  // ---------- 4. Sales tax by period: no sales typed ----------
  await setYear(2026, clean + "Y.salesTypedBy = { [site]: { '2026-10': 20000, '2026-11': 20000 } }; Y.taxTypedBy = { [site]: { '2026-10': 1000, '2026-11': 1000 } }; Y.stockTypedBy = { [site]: { '2026-10': 12000, '2026-11': 12000 } };");
  await go('#/money', 6000);
  const st = await page.evaluate(() => ({ sum: document.querySelector('.setaside .stlist summary').innerText, open: document.querySelector('.setaside .stlist').open,
    rows: [...document.querySelectorAll('.setaside .stlist tbody tr')].map(r => ({ t: [...r.cells].map(x => x.innerText.trim()).join(' | '), warn: !!r.querySelector('.stnosales.warnc'), link: !!r.querySelector('a[href="#/books"]') })) }));
  const sr = n => st.rows.find(r => r.t.startsWith(n + ' |')) || {};
  ok(['Q1 2026', 'Q2 2026', 'Q3 2026'].every(n => /No sales typed for this period Add them · We were closed$/.test(sr(n).t) && sr(n).warn && sr(n).link), '4. Q1 to Q3 2026: "No sales typed", in orange, with a link (' + sr('Q1 2026').t + ')');
  ok(!st.rows.some(r => /Nothing to pay/.test(r.t)) && /Paid\?|Not due yet/.test(sr('Q4 2026').t), '4. none says "Nothing to pay"; Q4 2026 is not due yet');
  ok(/3 with no sales typed/.test(st.sum) && st.open, '4. the folded list opens and says so: "' + st.sum + '"');
  if (OUT) await page.locator('.setaside .stlist').screenshot({ path: path.join(OUT, 'money-w17-stlist.png') });
  // the "Add them" link goes to Tax year for that year
  await page.locator('.setaside .stlist tbody tr', { hasText: 'Q1 2026' }).locator('a[href="#/books"]').click();
  await page.waitForTimeout(2500);
  ok(/#\/books/.test(page.url()) && (await page.evaluate(() => SSApp.state().booksYear)) === 2026, '4. "Add them" opens Tax year on 2026');
  // a typed $0 month is still "Nothing to pay"
  await setYear(2026, clean + "Y.salesTypedBy = { [site]: { '2026-01': 0, '2026-02': 0, '2026-03': 0, '2026-10': 20000 } }; Y.taxTypedBy = { [site]: { '2026-10': 1000 } }; Y.stockTypedBy = { [site]: { '2026-10': 12000 } };");
  await go('#/money', 6000);
  const q1 = await page.locator('.setaside .stlist tbody tr', { hasText: 'Q1 2026' }).innerText().catch(() => '');
  ok(/Nothing to pay/.test(q1), '4. a quarter typed as $0 says "Nothing to pay" (' + flat(q1) + ')');
  await page.evaluate(() => { const S = SSApp.state(); delete S.booksYear; SSApp.save(true); });

  // ---------- 5. Lender package ----------
  await setYear(2026, clean + 'Y.salesTypedBy = { [site]: ' + months(2026, M26, 20000) + ' }; Y.taxTypedBy = { [site]: ' + months(2026, M26, 1000) + ' }; Y.stockTypedBy = { [site]: ' + months(2026, M26, 12000) + ' };');
  await page.evaluate(() => { const S = SSApp.state(); delete S.duties[S.site].stAsked; S.loanready = {}; SSApp.save(true); });
  await page.evaluate(() => { const m0 = SSApp.capital.LR(); Object.assign(m0, { amount: 20000, rate: 9, years: 5, purpose: 1, set: { amount: true } }); m0.over = Object.assign({}, m0.over, { inv: 15000, cash: 8000 }); SSApp.save(true); });
  await go('#/loanpack', 7000);
  let bal = flat(await page.locator('.lr-pack section', { hasText: '4. Balance sheet' }).innerText().catch(() => ''));
  // fixw34 (a02): not answered is off the balance sheet, on its own "To check before the bank" page
  const chk = flat(await page.locator('.lr-pack section.lr-check').innerText().catch(() => ''));
  const tl = num((bal.match(/Total liabilities \$[\d,]+/) || [''])[0]);
  ok(!/not confirmed/.test(bal) && /Back sales tax/.test(chk) && /Estimated tax 2025/.test(chk) && tl > 0, '5. balance sheet without them, check page with them: "' + chk.slice(0, 200) + '", total liabilities $' + tl);
  const asks = flat(await page.locator('.lr-missing').innerText().catch(() => ''));
  ok(/Not answered, so it stays off the balance sheet \(listed on its own page to check\)\./.test(asks), '5. "Before you print" says where they are');
  const cov = flat(await page.locator('.lr-pack section', { hasText: '6. Debt service coverage' }).innerText().catch(() => ''));
  // w37 (a02): the business-only coverage shows now; the household one is "to follow"
  ok(/Coverage about [\d.]+x from the business alone; with household costs: to follow/.test(cov) && !/\dx \(/.test(cov), '5. coverage waits for household costs: "' + cov.slice(-120) + '"');
  if (OUT) await page.locator('.lr-pack section', { hasText: '4. Balance sheet' }).screenshot({ path: path.join(OUT, 'money-w17-balance.png') });
  // "Still owed" moves it to a confirmed line
  await page.locator('.lr-missing .lr-backst.lr-ask button:has-text("Still owed")').click();
  await page.waitForTimeout(800);
  bal = flat(await page.locator('.lr-pack section', { hasText: '4. Balance sheet' }).innerText());
  ok(/Sales tax collected, not paid yet \(.*past due\)/.test(bal) && !/not confirmed \(back sales tax/.test(bal), '5. "Still owed": back sales tax leaves the not-confirmed line');
  await go('#/loanready', 6000);
  const top = flat(await page.locator('.lr-answer').first().innerText().catch(() => ''));
  ok(/from the business alone · with your household: add your household costs/.test(top) && !/most you could borrow: about/.test(top) && !/for each \$1/.test(top), '5. Get loan-ready: "' + top + '"');
  const out1 = flat(await page.locator('.lr-out').first().innerText().catch(() => ''));
  ok(/Can the store carry it\? about [\d.]+x from the business alone\. With your household: not counted yet\. Add your household costs first/.test(out1) && !/Most you could borrow/.test(out1), '5. no coverage or most-you-could-borrow line yet');
  // typed household costs: the coverage comes back
  await page.evaluate(() => { const m0 = SSApp.capital.LR(); m0.pfs = Object.assign({}, m0.pfs, { living: 36000 }); SSApp.save(true); });
  await go('#/loanready', 6000);
  const top2 = flat(await page.locator('.lr-answer').first().innerText().catch(() => ''));
  ok(/Store: [\d.]+x \(\$[\d.]+ per \$1\)( ✓)?\. After your household costs and income tax: /.test(top2), '5. with household costs: "' + top2 + '"');

  // ---------- 6. Sales so far today ----------
  await go('#/sales', 4000);
  const sf = flat(await page.locator('main .sofar').innerText().catch(() => ''));
  ok(/^Sales so far today: (Shopify isn't linked: see Orders › Today in Shopify POS|check your register's daily report \(X report\)), and type today's total at close\. (Connect Shopify|Bring in from your register)$/.test(sf), '6. Today\'s sales: "' + sf + '"');
  await go('#/home', 5000);
  const th = flat(await page.locator('main .head .headline').textContent().catch(() => '')); // p2: in Expert the how-to is behind "?" (still in the page)
  ok(/Sales so far today: (Shopify isn't linked: see Orders › Today in Shopify POS|check your register's daily report)/.test(th), '6. Today: "' + th.slice(0, 160) + '"');
  // typed today: the number shows, no "isn't connected"
  await days('2026-12-27', 1, 300);
  await go('#/sales', 4000);
  ok((await page.locator('main .sofar').count()) === 0, '6. today typed: the line is not on Today\'s sales (the form shows it)');
  await go('#/home', 5000);
  const th2 = flat(await page.locator('main .head .headline').innerText().catch(() => ''));
  ok(/^(\$300 in sales today|\$317 taken in today \(\$300 after sales tax, before stock( and staff)? costs\))/.test(th2) && !/isn't connected/.test(th2), '6. Today: "' + th2.slice(0, 160) + '"');

  // ---------- 7. tax wording ----------
  await go('#/money', 6000);
  const li = flat(await page.locator('.setaside li', { hasText: 'Sales tax you collected' }).innerText().catch(() => ''));
  ok(/Q4 2026 \(Oct–Dec\) due Feb 1, 2027/.test(li) && /Due day from Wisconsin's tax site, checked/.test(li), '7. "' + li.slice(0, 200) + '"');
  await go('#/books', 7000);
  const past = await page.evaluate(() => { const p = document.querySelector('main .taxpastyr'); const g = [...document.querySelectorAll('main .card')].find(x => /at a glance/.test(x.querySelector('h2') ? x.querySelector('h2').innerText : ''));
    return { t: p && !p.hidden ? p.innerText : '', inGlance: g ? /(?:Not recorded: |Not answered: did you pay 2025\? Due )Jun 16/.test(g.innerText) : null, after: !!(p && g && (g.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING)) }; /* round 24: below Sales by month */ });
  ok(/^2025 estimated tax\s+(?:Not recorded: |Not answered: did you pay 2025\? Due )Jun 16, Sep 15, Jan 15, 2026/.test(past.t) && past.inGlance === false && past.after, '7. Tax year: 2025 has its own card after "2026 at a glance" (' + JSON.stringify(past).slice(0, 200) + ')');
  if (OUT) await page.locator('main .taxpastyr').screenshot({ path: path.join(OUT, 'money-w17-past.png') });

  // Monday: Today leads with last week, and says the item costs are an estimate
  await page.clock.setFixedTime(new Date('2026-12-28T10:00:00'));
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow[S.site].days = Object.fromEntries(Object.entries(S.cashflow[S.site].days).filter(([k]) => k < '2026-12-27')); SSApp.save(true); });
  await go('#/home', 6000);
  const mon = flat(await page.locator('main .head .headline').innerText().catch(() => ''));
  // fixw38 (a04, a06): Free to spend leads; Left over second, by the Weekly summary's name
  const lo = (mon.match(/Left over(?: \(rent as the week's share\))?: (−?\$[\d,]+)/) || [])[1];
  ok(/(free to spend|left over) last week \(estimate\)/.test(mon) && /Item costs use a typical bookstore's 46\.6% margin until you count your stock\./.test(mon) && (lo ? Math.abs(num(lo) - Math.round(left1)) <= 1 : Math.abs(num(mon) - Math.round(left1)) <= 1), '1. Monday on Today: "' + mon.slice(0, 200) + '"');
  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
