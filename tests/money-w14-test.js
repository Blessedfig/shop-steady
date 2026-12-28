// Run: node tests/money-w14-test.js [screenshot folder]
// Set-aside is one traceable sum (Dec 26 anchor 3 playtests a02, a05, a06), demo app on Dec 26 2026, an Ohio store
// that opened Apr 1 2025, quarterly sales tax filer:
//   1. Money's "Set aside for tax" = sales tax not paid (every open period) + income tax for the year - estimated
//      payments recorded, shown as parts that link to their boxes; recording a payment makes it drop by that amount;
//      the Tax year card shows the same sum (a05, a06)
//   2. "Already filed these before using the app? Mark them paid" opens a checklist, all ticked, "Mark these N paid",
//      Undo (a06)
//   3. Lender package: unpaid sales tax and this year's estimated tax not recorded are liabilities and other debts;
//      "Before you print" says "Back sales tax: $X not marked paid"; no profit: cash flow lines say "not entered" (a02)
//   4. Money's sales tax rate Save redraws at once and says "Saved: 7.25%" (a02)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); process.exit(0); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-26T15:00:00'));
  await c.route('https://shop.test/**', rt => { let q = decodeURIComponent(new URL(rt.request().url()).pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.daySales, null, { timeout: 30000 });
  const go = async (hs, w) => { await page.evaluate(x => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = x; }, hs); await page.waitForTimeout(w || 3500); await page.evaluate(() => document.querySelectorAll('details.taxcatch').forEach(d => (d.open = true))); }; // ownmoney-w21: the catch-up card is folded
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, SSApp.state().site); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  const num = x => +((String(x).match(/\$([\d,]+(?:\.\d+)?)/) || [0, '0'])[1].replace(/,/g, ''));
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv; delete Y.plan;';
  const months = (y, list, a) => "Object.fromEntries(" + JSON.stringify(list) + ".map(m => ['" + y + "-' + m, " + a + "]))";
  const M25 = ['04', '05', '06', '07', '08', '09', '10', '11', '12'], M26 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'];
  await page.evaluate(async () => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); await SSApp.facts.set('business.state', 'Ohio'); SSApp.setStoreTax(7.25);
    const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.exp = []; S.cashflow = S.cashflow || {}; S.cashflow[S.site] = Object.assign(S.cashflow[S.site] || {}, { days: {} });
    S.tax = Object.assign({}, S.tax, { opened: '2025-04-01', filed: {} }); S.payroll = Object.assign({}, S.payroll, { est: [] });
    S.loanready = {}; S.booksSite = S.site; delete S.booksYear;
    S.duties = S.duties || {}; S.duties[S.site] = { a: { salesTax: 'quarter' }, stPaid: [], stAsked: true }; SSApp.save(true); });
  // 2025: Apr-Dec; 2026: Jan-Nov. Sales tax typed $1,000 a month, so Q2 2025 to Q3 2026 are past due ($3,000 each)
  await setYear(2025, clean + 'Y.salesTypedBy = { [site]: ' + months(2025, M25, 20000) + ' }; Y.taxTypedBy = { [site]: ' + months(2025, M25, 1000) + ' }; Y.stockTypedBy = { [site]: ' + months(2025, M25, 12000) + ' }; Y.begInv = 0; Y.endInv = 10000;');
  await setYear(2026, clean + 'Y.salesTypedBy = { [site]: ' + months(2026, M26, 20000) + ' }; Y.taxTypedBy = { [site]: ' + months(2026, M26, 1000) + ' }; Y.stockTypedBy = { [site]: ' + months(2026, M26, 12000) + ' };');

  // ---------- 1. one sum, in parts ----------
  await go('#/money', 5000);
  const parts = async () => (await page.locator('.setaside .saparts').innerText().catch(() => '')).trim();
  const head = async () => (await page.locator('.setaside p b').first().innerText().catch(() => '')).trim();
  let p1 = await parts(), h1 = await head();
  const o1 = await page.evaluate(async () => { const o = await SSApp.daySales.taxOwed(); return { sales: o.sales, inc: o.inc, incLeft: o.incLeft, paid: o.paid, left: o.left, lo: o.lo, hi: o.hi, late: o.lateAmt, held: o.st.total, pt: SSApp.daySales.payTaxNow().amt }; });
  ok(o1.late === 18000 && o1.held === 2000, '1. sales tax not paid: 6 past-due quarters ($18,000) + Q4 so far ($2,000) (' + JSON.stringify(o1) + ')');
  // taxfix-w20 (a06): while payments are not recorded the headline is a range; its top is the sum
  // ownmoney-w21 (a07): until answered, one figure "if your earlier taxes were paid": the earlier payments come off
  h1 = (h1.match(/\$[\d,.]+/g) || ['']).shift();
  // money4-w22 (a05, a06, a07): nothing unrecorded comes off: the headline is the recorded sum, then both answers
  // fixw29 (anchor 17): while estimated payments are not answered, the headline is what is surely owed, and the rest
  // is its own "Tell us which past taxes you paid (…) ›" line
  // fixw37 (a03): the employer payroll taxes on pay so far are in the sum too
  ok(Math.abs(num(h1) - o1.left - o1.pt) < 0.01 && o1.hi > o1.left && Math.abs(o1.left - (o1.sales + o1.incLeft)) < 0.01, '1. headline is sales tax + income tax surely owed (' + h1 + ')');
  ok(/^\$20,000\.00 sales tax not paid \+ \$[\d,.]+ 2026 income tax not in those(?: \+ \$[\d,.]+ payroll taxes)? = \$[\d,.]+ still to set aside, if the periods not answered were paid\. Tell us which past taxes you paid \(\d estimates\) ›$/.test(p1.replace(/\s+/g, ' ')), '1. the parts line: "' + p1 + '"');
  ok((await page.locator('.setaside .saparts a').count()) === 3, '1. each part is a link to its box');
  // the sales tax part opens the period list
  await page.evaluate(() => { const d = document.querySelector('.setaside .stlist'); if (d) d.open = false; });
  await page.locator('.setaside .saparts a', { hasText: 'sales tax not paid' }).click();
  ok(await page.evaluate(() => document.querySelector('.setaside .stlist').open), '1. the sales tax part opens "Sales tax by period"');
  if (OUT) await page.locator('.setaside').screenshot({ path: path.join(OUT, 'money-w14-setaside.png') });
  // the Tax year card on Money shows the same sum
  await page.waitForTimeout(1500);
  const card = await page.evaluate(() => [...document.querySelectorAll('main .saparts')].filter(x => !x.closest('.setaside')).map(x => x.innerText.trim()));
  ok(card.length === 1 && card[0] === p1, '1. the Tax year card shows the same parts (' + card.join(' | ') + ')');
  // record an estimated payment: the set-aside drops by that amount
  await page.evaluate(() => { const S = SSApp.state(); S.payroll.est = [{ id: 'w14', y: 2026, q: 'Q1', to: 'fed', date: '2026-04-15', amt: 1500 }]; S.payroll.estNo = ['2026-Q2', '2026-Q3']; SSApp.save(true); });
  await go('#/money', 5000);
  const p2 = await parts(), h2 = await head();
  ok(Math.abs(o1.sales + o1.inc + o1.pt - num(h2) - 1500) < 0.01, '1. recording $1,500 paid (the rest answered not paid): the whole year less $1,500 (' + (o1.sales + o1.inc) + ' -> ' + h2 + ')');
  ok(/ − \$1,500\.00 estimated tax paid(?: \+ \$[\d,.]+ payroll taxes)? = /.test(p2), '1. the paid part shows: "' + p2 + '"');
  const taxbox = await page.locator('main .taxblock').innerText().catch(() => '');
  const boxAmt = num((taxbox.match(/Pay about \$[\d,]+/) || [''])[0]);
  ok(boxAmt > 0 && Math.abs(boxAmt - (o1.inc - 1500)) <= 1, '1. on Dec 26 the income part left equals the estimated tax box (' + boxAmt + ' / ' + (o1.inc - 1500) + ')');
  await page.evaluate(() => { const S = SSApp.state(); S.payroll.est = []; delete S.payroll.estNo; delete S.duties[S.site].stAsked; SSApp.save(true); });

  // ---------- 2. the "already filed?" checklist ----------
  await go('#/money', 5000);
  // fixw29 (anchor 17): one question per year; "Some" lists that year's periods and payments, none ticked
  ok((await page.locator('.catchtop .yrask').count()) === 1, '2. the question shows');
  await page.locator('.catchtop .yrrow[data-y="2025"] button:has-text("Some")').click();
  // fixw30 (a07): Paid / Not paid / Don't know yet, starting at Don't know yet
  const boxes = page.locator('.catchtop .yrrow[data-y="2025"] .yrsome > label > select');
  ok((await boxes.count()) >= 3 && (await boxes.evaluateAll(l => l.every(x => x.value === ''))), '2. a checklist of 2025, none answered');
  ok(/Sales tax Q2 2025 \(\$3,000\.00 collected\)/.test(await page.locator('.catchtop .yrrow[data-y="2025"] .yrsome').innerText()), '2. each with its name and amount');
  ok((await page.evaluate(() => SSApp.state().duties[SSApp.state().site].stPaid.length)) === 0, '2. nothing marked before Save');
  for (let i = 0; i < (await boxes.count()); i++) await boxes.nth(i).selectOption(i < 2 ? 'paid' : 'no');
  if (OUT) await page.locator('.catchtop').screenshot({ path: path.join(OUT, 'money-w14-checklist.png') });
  await page.locator('.catchtop .yrsome > button').click();
  await page.waitForTimeout(2500);
  let rec = await page.evaluate(() => SSApp.state().duties[SSApp.state().site].stPaid.map(x => x.from));
  ok(rec.join() === '2025-04-01,2025-07-01', '2. the 2 ticked marked paid, Q4 2025 left unpaid (' + rec.join(' ') + ')');
  ok((await page.locator('.stlate').innerText().catch(() => '')) === '+ $3,000.00 from earlier periods not marked paid.', '2. the one left still counts in the set-aside');
  await page.locator('#toasttray .toast button:has-text("Undo")').click();
  await page.waitForTimeout(2500);
  rec = await page.evaluate(() => [SSApp.state().duties[SSApp.state().site].stPaid.length, !!(SSApp.state().duties[SSApp.state().site].yrPaid || {})[2025]]);
  ok(rec[0] === 0 && !rec[1] && (await page.locator('.catchtop .yrrow[data-y="2025"]').count()) === 1, '2. Undo takes them off and asks again (' + rec + ')');

  // ---------- 3. lender package ----------
  await go('#/loanpack', 5000);
  // w16 (a02): back taxes with no payment are asked about first; "Still owed" puts them in the package
  for (let i = 0; i < 4 && (await page.locator('.lr-missing button:has-text("Still owed")').count()); i++) { await page.locator('.lr-missing button:has-text("Still owed")').first().click(); await page.waitForTimeout(400); }
  let pk = await page.locator('.lr-pack').innerText();
  const miss = await page.locator('.lr-missing').innerText().catch(() => '');
  ok(/Sales tax collected, not paid yet \(Q2 2025, Q3 2025, Q4 2025, Q1 2026, Q2 2026, Q3 2026 past due\)\s+\$20,000/.test(pk), '3. balance sheet: sales tax not paid, $20,000');
  const inc26 = (pk.match(/Estimated income tax for 2026, not recorded paid\s+(\$[\d,]+)/) || [])[1];
  ok(inc26 && Math.abs(num(inc26) - o1.inc) <= 1, '3. balance sheet: 2026 estimated tax not recorded (' + inc26 + ' / ' + o1.inc + ')');
  const liab = num((pk.match(/Total liabilities\s+(\$[\d,]+)/) || [])[1]);
  ok(liab >= 20000 + num(inc26) - 1, '3. total liabilities include both (' + liab + ')');
  ok(/Other debts owed: sales tax collected, not paid yet[^\n]*\$20,000; estimated income tax for 2026, not recorded paid \$[\d,]+\./.test(pk), '3. the debt box lists them under Other debts owed');
  ok(/Back sales tax: \$18,000 not marked paid \(Q2 2025[^)]*\)\. Explain it, or mark it paid on Money\./.test(miss), '3. Before you print: back sales tax line (' + (miss.match(/Back sales tax[^\n]*/) || [''])[0] + ')');
  ok(/Add back depreciation\s+\$0/.test(pk) && /Cash flow available for debt\s+\$[\d,]+/.test(pk), '3. cash flow lines are filled from the books');
  if (OUT) await page.locator('.lr-pack section').nth(3).screenshot({ path: path.join(OUT, 'money-w14-balance.png') });
  // no books for the year and nothing typed: "not entered", never $0 or a dash
  await setYear(2025, clean); await setYear(2026, clean);
  await go('#/loanpack', 4000);
  pk = await page.locator('.lr-pack').innerText();
  ok(/Net profit\s+not entered/.test(pk) && /Add back depreciation\s+not entered/.test(pk) && /Cash flow available for debt\s+not entered/.test(pk), '3. no profit known: the cash flow lines say "not entered" (' + (pk.match(/Net profit[^\n]*\n[^\n]*\n[^\n]*\n[^\n]*/) || [''])[0].replace(/\n/g, ' | ') + ')');

  // ---------- 4. sales tax rate Save ----------
  await page.evaluate(() => { SSApp.setStoreTax(null); const S = SSApp.state(); S.duties[S.site].stAsked = true; SSApp.save(true); });
  await go('#/money', 5000);
  ok(/no sales tax rate yet/.test(await page.locator('.setaside .taxfor').innerText()), '4. no rate: "no sales tax rate yet"');
  const inp = page.locator('.setaside input[aria-label="Your sales tax rate (%)"]').last();
  await inp.fill('7.25');
  await page.locator('.setaside .raterow button:has-text("Save")').last().click();
  await page.waitForTimeout(300);
  const toastT = await page.locator('#toasttray').innerText().catch(() => '');
  ok(/Saved: 7\.25%/.test(toastT), '4. toast "Saved: 7.25%" (' + toastT.trim() + ')');
  await page.waitForTimeout(2500);
  const tf = await page.locator('.setaside .taxfor').innerText();
  ok(/Taxes for Ohio, sales tax 7\.25%\. Saved: 7\.25%\./.test(tf), '4. the card redraws at once and says Saved: "' + tf.trim() + '"');

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL ' + ((e && e.stack) || e)); process.exit(1); });
