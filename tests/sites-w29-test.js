// Run: node tests/sites-w29-test.js [screenshot folder]
// Dec 27 anchor 17 (a02, a03, a05): stores, years and loan papers that agree. Demo app on Dec 27, 2026, no Shopify,
// one named store (the second place left unnamed):
//   1. Money's spending card has no "All stores together" line; expenses saved for the unnamed place say so with
//      "Move to <store> ›"; the year-end summary leaves them out (it equals the store's own figures); Move moves them
//   2. Tax year: no "Location" picker and no "The boxes are for this store" picker with one named store (both with two)
//   3. Tax year keeps the picked year after a reload (this tab); a store opened last year with empty months opens on
//      last year; a link from Money for a year lands on that year's month boxes
//   4. Get loan-ready's back-tax figure is the lender package's (estimated and sales tax); "Tax lien or back taxes"
//      shows "The app sees possible back taxes of $X (not answered) ›"
//   5. Cash left on Tax year follows each save while you type down the table; Money's hidden sales tax slot takes no room
//   6. Weekly: a store with no opening day given takes no rent share in weeks before its first record; Money's month
//      rent follows "This covers"
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); };
const num = s => +String(s || '').replace(/[^\d.-]/g, '');

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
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
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.daySales && SSApp.weekRent, null, { timeout: 20000 });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await boot();
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 3000); };
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, 'main'); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv;';
  const ms = (y, list, v) => '{' + list.map(m => "'" + y + '-' + m + "': " + v).join(', ') + '}';
  const ALL = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
  // one named store; the demo's second place has no name (as a real owner's never-made second location)
  const oneStore = (extra) => page.evaluate(x => { const S = SSApp.state(); S.site = 'main';
    S.setup.main = Object.assign({}, S.setup.main, { name: 'Pine Street Books', pos: 'none', quick: { done: true } });
    S.setup.stays = { name: '' }; S.booksSite = 'all'; delete S.booksYear; delete S.booksYearAt;
    S.duties = { main: { a: { salesTax: 'quarter' }, stPaid: [], stAsked: true } };
    if (x) new Function('S', x)(S); SSApp.save(true); SSApp.fillSwitchers(); }, extra || '');

  // ---------- 1. no "All stores" line; expenses with no store; year-end summary = the store ----------
  await oneStore("S.exp = [{id:'e1', site:'main', date:'2026-12-05', cat:'Supplies', amt:100, note:'Tape'}, {id:'e2', site:'stays', date:'2026-12-10', cat:'Supplies', amt:96, note:'Towels'}, {id:'e3', site:'stays', date:'2026-12-12', cat:'Cleaning and janitorial', amt:90, note:'Clean'}];");
  await setYear(2026, clean);
  await go('#/money', 4000);
  const sp = await page.locator('main .monthspend').innerText().catch(() => '');
  ok(sp && !/All stores together/.test(sp), '1. one named store: no "All stores together" line');
  ok(/2 expenses \(\$186\.00\) have no store \(not in Spent until moved\): See them and choose ›/.test(sp), '1. "2 expenses ($186.00) have no store (not in Spent until moved): See them and choose ›" (w32 list) (' + ((sp.match(/\d+ expenses?[^\n]*/) || ['none'])[0]) + ')');
  ok(!/All stores\./.test(await page.locator('main').innerText()), '1. the estimated tax line does not say "All stores" for one store');
  await go('#/taxsum', 3000);
  const ts = await page.locator('main').innerText();
  ok(/Tax records · Pine Street Books/i.test(ts), '1. the year-end summary names the store, not "all locations"');
  const cats = await page.locator('main .card', { hasText: 'Expenses by category' }).innerText();
  ok(/Supplies: \$100\.00/.test(cats) && !/Cleaning/.test(cats), '1. the year-end summary counts only the store (' + cats.replace(/\s+/g, ' ').slice(0, 120) + ')');
  // fixp1 (p03): a one-store owner reads "aren't marked for <store> yet", not "have no store"
  ok(/aren't marked for Pine Street Books yet: See them and choose/.test(cats), '1. the summary names the expenses with no store too');
  const c1 = await page.evaluate(async () => { const a = await SSApp.books.compute(2026, 'all'), m = await SSApp.books.compute(2026, 'main'); return [a.deductions + a.cogs, m.deductions + m.cogs]; });
  ok(Math.abs(c1[0] - c1[1]) < 0.01, '1. Tax year "all" equals the store (' + c1.join(' = ') + ')');
  await go('#/money', 4000);
  // w32 (a07): a list with a choice for each, then Save (it used to move all with one tap)
  await page.locator('main .monthspend button', { hasText: 'See them and choose' }).click();
  await page.locator('main .monthspend .straylist input[value=here]').evaluateAll(l => l.forEach(i => i.click()));
  await page.locator('main .monthspend .straylist button', { hasText: 'Save' }).click(); await page.waitForTimeout(2000);
  const moved = await page.evaluate(() => SSApp.state().exp.filter(x => x.site === 'main').length);
  const sp2 = await page.locator('main .monthspend').innerText().catch(() => '');
  ok(moved === 3 && /Total: \$286\.00/.test(sp2) && !/no store/.test(sp2), '1. Move puts them in the store (' + moved + ' expenses, ' + ((sp2.match(/Total: [^\n]*/) || ['?'])[0]) + ')');
  // two named stores: the line stays
  await page.evaluate(() => { const S = SSApp.state(); S.setup.stays = { name: 'Upstairs stays', type: 'services' }; S.exp.push({ id: 'e4', site: 'stays', date: '2026-12-11', cat: 'Supplies', amt: 50 }); SSApp.save(true); });
  await go('#/money', 4000);
  ok(/All stores together: \$336\.00/.test(await page.locator('main .monthspend').innerText()), '1. two named stores: "All stores together" stays');

  // ---------- 2. Tax year pickers ----------
  await go('#/books', 4000);
  ok(await page.locator('main label.f', { hasText: 'Location' }).isVisible(), '2. two named stores: Location picker shows');
  await oneStore();
  await go('#/books', 4000);
  ok(!(await page.locator('main label.f', { hasText: 'Location' }).isVisible()), '2. one named store: no Location picker');
  const opts = await page.evaluate(() => [...document.querySelectorAll('main select')].flatMap(s => [...s.options].map(o => o.textContent)));
  ok(!opts.includes('Second location') && !opts.includes('Upstairs stays'), '2. no unnamed place in any picker');
  ok(await page.locator('main label', { hasText: 'The boxes are for this store' }).count() === 0, '2. no "The boxes are for this store" picker');

  // ---------- 3. the year stays; last year first; links land on that year ----------
  await oneStore("S.tax = Object.assign({}, S.tax, {opened:'2025-04-12'}); S.exp = []; S.cashflow = {main:{days:{}}};");
  await setYear(2025, clean); await setYear(2026, clean);
  await go('#/books', 4000);
  const yr = () => page.locator('main select.bkyear').inputValue();
  ok(await yr() === '2025', '3. opened last year, last year empty: Tax year opens on 2025 (' + await yr() + ')');
  await page.locator('main select.bkyear').selectOption('2026'); await page.waitForTimeout(3000);
  await page.reload(); await boot(); await go('#/books', 4000);
  ok(await yr() === '2026', '3. the picked year (2026) stays after a reload (' + await yr() + ')');
  await page.evaluate(() => SSApp.books.toMonths(null, null, 2025)); await page.waitForTimeout(4000);
  ok(await yr() === '2025' && /Sales by month for 2025/.test(await page.locator('#salesbymonth').innerText()), '3. a link for 2025 lands on the 2025 month boxes');
  await setYear(2025, clean + 'Y.salesTypedBy = { [site]: ' + ms(2025, ALL.slice(3), 30000) + ' };');
  await page.evaluate(() => { delete SSApp.state().booksYear; delete SSApp.state().booksYearAt; sessionStorage.removeItem('ss-books-session'); SSApp.save(true); });
  await page.reload(); await boot(); await go('#/books', 4000);
  // fixw30 (a02): last year all typed and nothing for this year yet: last year, with nothing to hide it
  ok(await yr() === '2025', '3. last year all typed, this year empty: opens on 2025 (w30) (' + await yr() + ')');
  await setYear(2026, clean + "Y.salesTypedBy = { [site]: { '2026-01': 30000 } };");
  await page.evaluate(() => { delete SSApp.state().booksYear; delete SSApp.state().booksYearAt; sessionStorage.removeItem('ss-books-session'); SSApp.save(true); });
  await page.reload(); await boot(); await go('#/books', 4000);
  ok(await yr() === '2026', '3. last year all typed, this year started: opens on this year (' + await yr() + ')');

  // ---------- 4. one back-tax figure ----------
  await oneStore("S.exp = []; S.cashflow = { main: { bank: 20000, accounts: [], days: {} } }; S.tax = Object.assign({}, S.tax, { opened: '2025-04-12', filed: {} }); delete S.tax.paidOut; S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] }); S.household = { costs: [] }; S.loanready = { main: { noPay: true, credit: 720, amount: 25000, rate: 9.25, years: 5, purpose: 3, set: { amount: true }, over: {}, pfs: { living: 30000 } } };");
  const M25 = ALL.slice(3);
  await setYear(2025, clean + 'Y.salesTypedBy = { [site]: ' + ms(2025, M25, 30000) + ' }; Y.taxTypedBy = { [site]: ' + ms(2025, M25, 1650) + ' }; Y.stockTypedBy = { [site]: ' + ms(2025, M25, 15000) + ' }; Y.rentTypedBy = { [site]: ' + ms(2025, M25, 2500) + ' }; Y.begInv = 0; Y.endInv = 20000;');
  await setYear(2026, clean + 'Y.salesTypedBy = { [site]: ' + ms(2026, ALL.slice(0, 11), 30000) + ' }; Y.taxTypedBy = { [site]: ' + ms(2026, ALL.slice(0, 11), 1650) + ' };');
  const bt = await page.evaluate(async () => SSApp.capital.backTaxes(await SSApp.capital.storeNumbers()));
  ok(bt && bt.st > 0 && bt.amt > bt.st, '4. the back-tax figure counts sales tax too (' + JSON.stringify(bt) + ')');
  await go('#/loanready', 5000);
  await page.evaluate(() => document.querySelectorAll('#lr-odds details').forEach(d => (d.open = true)));
  const ask = (await page.locator('.lr-derog .lr-btask').innerText().catch(() => '')).trim();
  ok(ask === 'The app sees possible back taxes of $' + bt.amt.toLocaleString('en-US') + ' (not answered) ›', '4. "Tax lien or back taxes": "' + ask + '"');
  ok((await page.locator('input[aria-label="Unpaid or back taxes"]').getAttribute('placeholder') || '').startsWith(String(bt.amt)), '4. the "Unpaid or back taxes" box shows the same figure');
  await go('#/loanpack', 5000);
  const rows = await page.evaluate(() => [...document.querySelectorAll('.lr-pack tr')].map(x => [...x.children].map(td => td.innerText.trim())));
  const taxRows = rows.filter(x => /^(Income tax (possibly )?owed|Sales tax collected, not paid|Estimated income tax for|Taxes owed, not confirmed|Back sales tax$|Estimated tax \d{4}$)/.test(x[0])); // fixw34: not answered is on the check page
  const pkTot = taxRows.reduce((a, x) => a + num(x[1]), 0);
  ok(taxRows.length && Math.abs(pkTot - bt.amt) <= taxRows.length, '4. the lender package lists the same taxes (' + pkTot + ' vs ' + bt.amt + ')');

  // ---------- 5. Cash left follows each save; no empty white box ----------
  await oneStore("S.tax = Object.assign({}, S.tax, {opened:'2025-04-12'}); S.exp = []; S.cashflow = {main:{days:{}}}; S.booksYear = 2025;");
  await setYear(2025, clean); await setYear(2026, clean);
  await go('#/books', 4000);
  const box = n => page.locator('#salesbymonth input[aria-label="' + n + '"]');
  await box('Sales typed for May').fill('26300');
  await box('Stock bought for May').fill('17800');
  await box('Sales typed for Jun').fill('29800'); // focus stays in the table, so the page itself does not redraw
  await page.waitForTimeout(3000);
  const cl = await page.locator('#salesbymonth td.bknet[data-k="2025-05"]').innerText();
  ok(cl === '$8,500.00', '5. Cash left for May follows the saves while typing (' + cl + ')');
  await go('#/money', 6000);
  const empty = await page.evaluate(() => [...document.querySelectorAll('main .card')].filter(e => e.offsetHeight > 0 && !e.textContent.trim()).map(e => e.className));
  ok(!empty.length, '5. no empty card on Money (' + empty.join(', ') + ')');

  // ---------- 6. rent before the first record; Money follows "This covers" ----------
  await oneStore("S.tax = {}; S.exp = [{id:'r1', site:'main', date:'2026-12-27', cat:'Rent or mortgage', amt:2200, covers:'2026-12'}]; S.cashflow = {main:{days:{}}}; S.shifts.punches = {main:[]};");
  await page.evaluate(() => { try { SSApp.facts.set('business.year_started', 2026); } catch (e) {} });
  const r = await page.evaluate(() => [SSApp.weekRent('2026-12-20').amt, SSApp.weekRent('2026-12-27').amt]);
  ok(r[0] === 0, '6. no rent share in the week before the first record (' + r[0] + ')');
  ok(Math.abs(r[1] - 2200 / 31 * 5) < 0.02, '6. the first week takes its days only (' + r[1] + ')');
  await page.evaluate(() => { const S = SSApp.state(); S.exp[0].covers = '2027-01'; SSApp.save(true); });
  const m = await page.evaluate(async () => (await SSApp.daySales.thisMonth(false)).rent);
  ok(m === 0, '6. rent marked for January is not December\'s rent on Money (' + m + ')');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
