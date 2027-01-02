// Run: node tests/tax-w5-test.js [screenshot folder]
// Wave 5 (Dec 24 playtests zv287, zv288; council r123 item 1), demo app on Dec 24, no Shopify:
//   1. One tax figure and due date everywhere: Today, Tax year and Year-end plan say the same "Pay about $X by Jan 15"
//      once money is owed (Today worked it out once a day and kept "covers it"); the savings goal aims at that date;
//      no write-off "savings" on a loss; missed Apr, Jun and Sep payments are named
//   2. Tax year month boxes: two quick edits both save, each box says "Saved" or "Not saved, try again"
//   3. Lender package: Borrower lines come from Business details
//   4. Pasted totals with no tax column: asked once per store, the store's rate taken off, the math in the preview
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
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.bizDetails, null, { timeout: 20000 });
  const txt = () => page.locator('main').innerText();
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 1200); };
  const num = s => +String(s || '').replace(/[^\d.-]/g, '');
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } }); // no Shopify, set up
    S.cashflow = S.cashflow || {}; S.cashflow[S.site] = Object.assign({}, S.cashflow[S.site], { days: { '2026-12-23': { total: 845, tax: 18.4, at: 'x' } } });
    S.booksSite = S.site; SSApp.save(true); });
  const needTax = () => page.evaluate(() => ((SSAreas.needsList().find(x => x.href === '#/ownerpay')) || {}).t || '');

  // ---------- 1a. one day of sales: nothing owed yet ----------
  await go('#/home', 1800);
  ok(/covers it|^No income tax shows yet, and that is likely too low: all the stock you bought counts as a cost until your Dec 31 stock count\. Next estimated tax is due Jan 15, 2027\.$/.test(await needTax()), // w23 (a04): no profit, nothing paid says so
     'Today with one day of sales: next payment Jan 15, paid covers it (' + await needTax() + ')');

  // ---------- 2. month boxes: quick edits all save ----------
  await go('#/books', 1500);
  const box = m => page.locator('input[aria-label="Sales typed for ' + m + '"]');
  for (const [m, v] of [['Aug', 12000], ['Sep', 13000], ['Nov', 14000], ['Oct', 13500]]) { await box(m).fill(String(v)); await box(m).press('Tab'); }
  await page.waitForTimeout(400);
  const notes = await page.evaluate(() => [...document.querySelectorAll('.monthsave')].map(x => x.textContent).filter(Boolean));
  ok(notes.length === 4 && notes.every(t => /^(✓ Saved|Saved|Saving…)$/.test(t)), 'each typed box says Saving… or Saved (' + notes.join(', ') + ')');
  await page.waitForTimeout(1500);
  let Y = await page.evaluate(async () => { const Y = await SSApp.books.DB.year(2026); return (Y.salesTypedBy || {})[SSApp.state().site] || {}; });
  ok(Y['2026-08'] === 12000 && Y['2026-09'] === 13000 && Y['2026-10'] === 13500 && Y['2026-11'] === 14000, 'all four quick edits are saved (' + JSON.stringify(Y) + ')');
  await go('#/books', 1500);
  ok(await box('Nov').inputValue() === '14000' && await box('Oct').inputValue() === '13500', 'after a redraw Nov and Oct are both in their boxes');
  ok(await page.locator('.monthsave', { hasText: 'Saved' }).count() >= 4, '"Saved" stays next to the boxes just saved');
  // a save that fails says so on its box
  await page.evaluate(() => { const D = SSApp.books.DB, real = D.saveYear; D.saveYear = async () => { D.saveYear = real; throw new Error('offline'); }; });
  await box('Jul').fill('9000'); await box('Jul').press('Tab'); await page.waitForTimeout(1500);
  ok(/Not saved, try again/.test(await page.locator('tr', { has: box('Jul') }).innerText()), 'a failed save says "Not saved, try again" on that box');
  Y = await page.evaluate(async () => (await SSApp.books.DB.year(2026)).salesTypedBy[SSApp.state().site]);
  ok(Y['2026-07'] == null && Y['2026-11'] === 14000, 'the failed month is not kept, the others are untouched');

  // ---------- 1b. money owed: one figure and date everywhere ----------
  // wave 7: stock bought typed too (with none, the tax bill is held back: tests/tax-w7-test.js)
  await page.evaluate(async () => { const Y = await SSApp.books.DB.year(2026); Y.stockTypedBy = { [SSApp.state().site]: { '2026-08': 1500, '2026-09': 1500, '2026-10': 1500, '2026-11': 1500 } }; await SSApp.books.DB.saveYear(2026, Y); });
  const due = await page.evaluate(async () => (await SSApp.books.taxDue()));
  ok(due.amount > 0 && due.date === '2027-01-15', 'tax is owed for Jan 15 (' + due.amount + ')');
  const want = '$' + due.amount.toLocaleString('en-US');
  await go('#/home', 2200);
  const td = await needTax();
  // w23 (a02): Jan to Jul have no sales typed, so the figure is marked partial
  ok(td.includes('Income tax estimate: next payment about ' + want + ' by Jan 15, 2027 (partial, if the earlier ones were paid). Jan to Jul 2026 aren\'t typed yet'), 'Today now says "Income tax estimate: next payment about ' + want + ' by Jan 15" (' + td + ')');
  ok(/Income tax estimate/.test(await page.locator('main .needs').innerText()), 'and it shows in Needs you on screen');
  await go('#/books', 1800);
  let t = await txt();
  ok(t.includes('Next payment: about ' + want + ' by Jan 15, 2027'), 'Tax year shows the same amount at the top');
  // anchor 14 (a02): Apr and Jun cover Jan to May, with no sales typed: not sized or asked; Sep (Jun to Aug) is
  ok(/Not recorded: Sep 15\. Already paid\?/.test(t), 'only the Sep payment (Aug typed) is named, "not recorded yet"');
  ok(/Set aside for tax[^\n]*this store only/.test(t), 'the one-store set-aside says it is this store only');
  if (OUT) await page.locator('main .taxdue').first().screenshot({ path: path.join(OUT, 'w5-taxhead.png') });
  await go('#/yearend', 1800);
  t = await txt();
  const pays = [...t.matchAll(/(?:Pay about|Next payment: about) (\$[\d,]+)/g)].map(x => x[1]);
  ok(pays.length >= 1 && pays.every(x => x === want), 'Year-end plan: every "Pay about" is ' + want + ' (' + pays.join(', ') + ')');
  const still = (t.match(/(\$[\d,]+)\s*Still to pay/) || [])[1];
  // wave 12: with nothing recorded, "Pay about" is this payment; "Still to pay for the year" is the whole year so far
  ok(still === '$' + due.total.toLocaleString('en-US'), 'Year-end "Still to pay for the year" is the year so far $' + due.total + ' (' + still + ')');
  ok(new RegExp('a week into a separate tax savings account gets you to \\' + want + ' by Jan 15, 2027').test(t) && !/by Apr 15/.test(t.split('Savings goal')[1].split('\n')[0]), 'the savings goal aims at Jan 15, not Apr 15');
  ok(/this plan adds up all your stores/.test(t), 'it says the plan adds up all stores');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'w5-yearend.png') });

  // ---------- 1c. a loss: write-offs save $0 ----------
  await page.evaluate(async () => { const Y = await SSApp.books.DB.year(2026); Y.salesTypedBy = {}; await SSApp.books.DB.saveYear(2026, Y); });
  await go('#/books', 1800);
  const cc = await page.evaluate(async () => { const c = await SSApp.books.compute(2026); return { profit: c.profit, ded: c.deductions }; });
  t = await txt();
  const save = (t.match(/(-?\$[\d,.]+)\s*Tax the write-offs save/) || [])[1];
  ok(cc.profit < 0 && cc.ded > 0 && num(save) === 0, 'a loss: write-offs save $0, not a positive number (' + save + ', profit ' + Math.round(cc.profit) + ')');

  // ---------- 1d. owed but more than 3 weeks out: Today still shows it ----------
  await page.evaluate(async () => { const Y = await SSApp.books.DB.year(2026); Y.salesTypedBy = { [SSApp.state().site]: { '2026-08': 12000, '2026-09': 13000, '2026-10': 13500 } }; await SSApp.books.DB.saveYear(2026, Y); });
  await page.clock.setFixedTime(new Date('2026-11-20T15:00:00'));
  await go('#/home', 2500);
  const early = await needTax();
  ok(/^Income tax estimate: next payment about \$[\d,]+ by Jan 15, 2027/.test(early), 'Nov 20 (8 weeks out) with money owed: Today shows the income tax estimate (' + early + ')');
  await page.evaluate(async () => { const Y = await SSApp.books.DB.year(2026); Y.salesTypedBy = {}; await SSApp.books.DB.saveYear(2026, Y); });
  await page.waitForTimeout(1600);
  await go('#/home', 2500);
  ok(!(await needTax()), 'Nov 20 with nothing owed: no tax line yet');
  await page.clock.setFixedTime(new Date('2026-12-24T15:00:00'));

  // ---------- 3. lender package from Business details ----------
  await go('#/bizinfo', 1500);
  // fixw35: Business type is a choice (select)
  const put = async (k, v) => (k === 'entity_type' ? page.locator('#bizinfo [name=' + k + ']').selectOption(v) : page.locator('#bizinfo [name=' + k + ']').fill(v));
  await put('legal_name', 'Sample Antiques LLC'); await put('entity_type', 'Sole proprietor'); await put('year_started', '1987');
  await put('ein', '12-3456789'); await put('contact_name', 'Pat Sample'); await put('street', '1 Main St'); await put('city', 'Anytown');
  await put('state', 'WI'); await put('zip', '54999'); await put('phone', '(715) 555-0100');
  await page.locator('.bizsave button, #bizinfo button[type=submit]').first().click(); await page.waitForTimeout(800);
  await go('#/bizinfo', 1200);
  ok(await page.locator('#bizinfo [name=ein]').inputValue() === '12-3456789', 'Business details keep the EIN after a redraw (demo)');
  await page.evaluate(() => { const S = SSApp.state(); const m = (S.loanready = S.loanready || {})[S.site]; if (m) delete m.yearsIn; SSApp.save(true); });
  await go('#/loanpack', 1800);
  const bor = await page.locator('.lr-pack section').first().innerText();
  ok(/Years open\s+39 \(since 1987\)/.test(bor), 'Years open from the year started (' + bor.replace(/\n/g, ' | ') + ')');
  ok(/Owner\(s\) and share\s+Pat Sample, 100%/.test(bor), 'Owner(s) and share filled');
  ok(/Legal form and EIN\s+Sole proprietor · EIN 12-3456789/.test(bor), 'Legal form and EIN filled');
  ok(/Address and phone\s+1 Main St, Anytown, WI 54999 · \(715\) 555-0100/.test(bor), 'Address and phone filled');
  ok(!/______/.test(bor), 'no blank lines left in Borrower');

  // ---------- 4. pasted totals with no tax column ----------
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow[S.site].days = {}; delete S.cashflow[S.site].importTax; S.cashflow[S.site].taxPct = 5.5;
    const r = ((S.register || {}).sites || {})[S.site]; if (r && r.set) delete r.set.tax; SSApp.save(true); });
  const paste = async v => { await page.evaluate(t => { const ta = document.querySelector('textarea[aria-label="Paste the days here"]'); ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true })); }, v); await page.waitForTimeout(700); };
  await go('#/sales/import', 1000);
  await paste('Date,Total\n2026-11-02,"$1,055.00"\n2026-11-03,"$2,110.00"');
  let pv = await page.locator('.importpv').innerText();
  ok(/Do these totals include sales tax\?/.test(pv) && !(await page.locator('.importpv button:has-text("Save")').count()), 'no tax column: it asks first, and Save waits for the answer');
  await page.locator('.importpv button:has-text("Yes, take it out")').click(); await page.waitForTimeout(500);
  pv = await page.locator('.importpv').innerText();
  ok(/2 days, \$3,000\.00 for the books/.test(pv), 'the headline is after tax: $3,000.00 (' + pv.split('\n')[0] + ')');
  ok(/\$3,165\.00 ÷ 1\.055 = \$3,000\.00 for the books, and \$165\.00 sales tax/.test(pv), 'the preview shows the math: $3,165.00 ÷ 1.055 = $3,000.00');
  if (OUT) await page.locator('#salesimport').screenshot({ path: path.join(OUT, 'w5-import.png') });
  await page.locator('.importpv button:has-text("Save")').click(); await page.waitForTimeout(800);
  const sv = await page.evaluate(async () => { const c = await SSApp.books.compute(2026); return { nov: c.months[10].sales, d: SSApp.state().cashflow[SSApp.state().site].days['2026-11-02'] }; });
  ok(sv.nov === 3000 && sv.d.tax === 55, 'Tax year counts $3,000 for Nov, sales tax $55 kept on the day (' + JSON.stringify(sv) + ')');
  await go('#/sales/import', 1000);
  await paste('Date,Total\n2026-11-04,"$211.00"');
  pv = await page.locator('.importpv').innerText();
  ok(await page.locator('.importpv button:has-text("Save")').count() === 1 && /\$200\.00 for the books/.test(pv), 'the answer is remembered for this store: Save is there and tax comes out ($200.00)');
  await paste('Date,Net Sales,Tax\n2026-11-05,100,5.50');
  ok(!/Do these totals include sales tax/.test(await page.locator('.importpv').innerText()), 'a paste with a tax column is not asked');

  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
