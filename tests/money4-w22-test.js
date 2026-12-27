// Run: node tests/money4-w22-test.js [screenshot folder]
// Dec 27 anchor 11 playtests (a02, a05, a06, a07): money numbers an owner can trust.
//   1. Money: the tax set-aside never takes off estimated payments nobody recorded. Until "before the app?" is
//      answered: the recorded sum, then "If those were paid: $X · if not: $Y" and one "Answer 2 questions ›" link that
//      opens the before-the-app card, which sits at the top of Money until answered
//   2. The earlier-taxes Save says "Save answers" until an amount is typed
//   3. Tax year's building table: per month = per month open (opened Apr 12: 9 months), not the year / 12. The lender
//      package and Get loan-ready say "8.6 months" everywhere (no "9 months" next to "8.6 months")
//   4. Months typed on Tax year count as sales in "What fills this screen" (last year too); Money with an empty month
//      shows "Last year: $X sales · Tax year ›"
//   5. Get loan-ready: "Open my lender package" and what is missing first, each item opening its section; the
//      tutorial folded at the bottom
//   6. "Mark them paid" with every payment ticked asks "Mark all 3 as paid in full?" first; Tax year's due days are
//      the real ones (Jun 16, 2025, a Sunday moved to Monday), the same as the table
//   7. Income tax the app can't split (or split from one typed amount) is owed to "federal + <State>", not "IRS"
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [], dialogs = [];
  page.on('pageerror', x => errs.push(x.message));
  let answer = true;
  page.on('dialog', d => { dialogs.push(d.message()); answer ? d.accept() : d.dismiss(); });
  await page.clock.install({ time: new Date('2026-12-27T15:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.daySales && SSApp.books.monthsOpen, null, { timeout: 20000 });
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 2500); };
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, 'main'); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv; delete Y.rate;';
  const ms = (y, list, v) => '{' + list.map(m => "'" + y + '-' + m + "': " + v).join(', ') + '}';
  const m$ = v => '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = s => s.replace(/[$.()?+]/g, '\\$&');
  const M25 = ['04', '05', '06', '07', '08', '09', '10', '11', '12'], M26 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'];

  // ---------- the store: a Wisconsin bookstore, opened Apr 12, 2025, months typed, nothing paid or answered ----------
  const store = async (with26) => {
    await page.evaluate(() => { const S = SSApp.state(); S.site = 'main'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
      S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
      const day = (t, tax) => ({ total: t, tax, at: '2026-11-30T21:00:00Z' });
      S.exp = [{ id: 'nov-stock', site: 'main', date: '2026-11-10', cat: 'Inventory purchases', amt: 900, payee: 'Book supplier' }];
      S.cashflow = S.cashflow || {}; S.cashflow.main = { bank: 20000, accounts: [], days: { '2026-12-21': day(1055, 55), '2026-12-22': day(1055, 55) } };
      S.tax = Object.assign({}, S.tax, { opened: '2025-04-12', filed: {} }); delete S.tax.paidOut;
      S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] }); delete S.payroll.rateSeen;
      S.duties = { main: { a: { salesTax: 'quarter' }, stPaid: [] } };
      S.loanready = {}; S.booksSite = 'all'; delete S.booksYear; SSApp.save(true); });
    await setYear(2025, clean + 'Y.salesTypedBy = { [site]: ' + ms(2025, M25, 30000) + ' }; Y.taxTypedBy = { [site]: ' + ms(2025, M25, 1650) + ' }; Y.stockTypedBy = { [site]: ' + ms(2025, M25, 15000) + ' }; Y.rentTypedBy = { [site]: ' + ms(2025, M25, 2500) + ' }; Y.begInv = 0; Y.endInv = 20000;');
    await setYear(2026, clean + (with26 ? 'Y.salesTypedBy = { [site]: ' + ms(2026, M26, 30000) + ' }; Y.taxTypedBy = { [site]: ' + ms(2026, M26, 1650) + ' }; Y.stockTypedBy = { [site]: ' + ms(2026, M26, 15000) + ' }; Y.rentTypedBy = { [site]: ' + ms(2026, M26, 2500) + ' };' : ''));
  };
  await store(true);

  // ---------- 1. Money: nothing unrecorded taken off ----------
  await go('#/money', 6000);
  const o = await page.evaluate(async () => { const x = await SSApp.daySales.taxOwed(); return { lo: x.lo, hi: x.hi, left: x.left, sales: x.sales, inc: x.inc, paid: x.paid, asks: x.asks, nr: x.d.notRec.map(q => q.suggest) }; });
  ok(o.nr.length >= 2 && o.lo < o.left && o.asks === 2 && Math.abs(o.left - (o.sales + o.inc - o.paid)) < 0.01, '1. payments not recorded exist, and the sum is sales tax + income tax - recorded paid (' + JSON.stringify(o) + ')');
  const head = (await page.locator('.setaside > p b').first().innerText().catch(() => '')).trim();
  ok(head === 'Set aside for tax: about ' + m$(o.left) + ' (answer the 2 questions above to be sure)', '1. headline: "' + head + '"');
  const parts = (await page.locator('.setaside .saparts').innerText().catch(() => '')).trim();
  ok(new RegExp('^' + esc(m$(o.sales)) + ' sales tax not paid \\+ ' + esc(m$(o.inc)) + ' income tax for 2026 = ' + esc(m$(o.left)) + ' still to set aside\\. If the 3 estimated payments for 2026 (?:were made|and the 2025 tax were paid) and the earlier sales tax was filed: ' + esc(m$(o.lo)) + ' · if not: ' + esc(m$(o.hi)) + '\\. Answer 2 questions ›$').test(parts), '1. parts line: "' + parts + '"');
  ok(!/earlier payments, if made|−/.test(parts), '1. no unrecorded payment is subtracted');
  // a timesheet change moves the estimate, never the sum's recorded part
  const order = await page.evaluate(() => { const t = document.querySelector('main .catchtop'), m = document.querySelector('main .thismonth');
    return !!(t && m && !t.hidden && t.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING && t.querySelector('details.taxcatch') && !document.querySelector('.setaside details.taxcatch')); });
  ok(order, '1. the before-the-app card is at the top of Money, above the month, and not repeated under the sum');
  ok(!(await page.locator('main .catchtop details.taxcatch').evaluate(d => d.open).catch(() => true)), '1. it starts folded');
  await page.locator('.setaside .saparts a.askbefore').click(); await page.waitForTimeout(600);
  ok(await page.locator('main .catchtop details.taxcatch').evaluate(d => d.open).catch(() => false), '1. "Answer 2 questions" opens it');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'money4-w22-top.png') });

  // ---------- 2. "Save answers" until something is typed ----------
  const save = page.locator('main .catchtop .estbefore > button');
  const s0 = (await save.innerText().catch(() => '')).trim();
  ok(s0 === 'Save answers', '2. before any amount: "' + s0 + '"');
  await page.locator('main .catchtop .estbefore input[type=number]').first().fill('1800'); await page.waitForTimeout(200);
  const s1 = (await save.innerText().catch(() => '')).trim();
  ok(/^Save: 1 paid, \d+ not paid$/.test(s1), '2. after typing one: "' + s1 + '"');
  await page.locator('main .catchtop .estbefore input[type=number]').first().fill(''); await page.waitForTimeout(200);
  ok((await save.innerText().catch(() => '')).trim() === 'Save answers', '2. cleared again: "Save answers"');
  if (OUT) await page.locator('main .catchtop').screenshot({ path: path.join(OUT, 'money4-w22-save.png') });

  // ---------- 6. "Mark them paid" asks first; one due day everywhere ----------
  await page.evaluate(() => { SSApp.state().booksYear = 2025; SSApp.save(true); });
  await go('#/money', 5000);
  const block = page.locator('main .taxblock .taxnotrec').first();
  await block.locator('button:has-text("Mark them paid")').click(); await page.waitForTimeout(300);
  const ins = block.locator('.estpick input[type=number]'), nIn = await ins.count();
  const sug = await page.evaluate(async () => (await SSApp.daySales.taxOwed()).d.notRec.map(q => q.suggest));
  for (let i = 0; i < nIn; i++) await ins.nth(i).fill(String(sug[i] || 1000));
  answer = false; dialogs.length = 0;
  await block.locator('.esttick > button.btn').last().click(); await page.waitForTimeout(800);
  ok(dialogs.length === 1 && dialogs[0] === 'Mark all ' + nIn + ' as paid in full?', '6. asks first: "' + dialogs[0] + '" (' + nIn + ' payments)');
  ok(await page.evaluate(() => !(SSApp.state().payroll.est || []).length), '6. "Cancel" saves nothing');
  answer = true;
  const ty = await page.evaluate(() => { const p = [...document.querySelectorAll('main p')].find(x => /^Estimated tax payments for 2025 are due/.test(x.textContent)); return p ? p.textContent : ''; });
  await go('#/books', 5000);
  const ty2 = await page.evaluate(() => { const p = [...document.querySelectorAll('main p')].find(x => /^Estimated tax payments for 2025 are due/.test(x.textContent)); return p ? p.textContent : ''; });
  ok(/^Estimated tax payments for 2025 are due Apr 15, Jun 16 and Sep 15, and Jan 15, 2026 \(federal and Wisconsin\)\.$/.test(ty2 || ty), '6. Tax year says the real days: "' + (ty2 || ty) + '"');
  const tbl = await page.evaluate(() => [...document.querySelectorAll('main .esttable td:first-child')].map(x => x.textContent));
  ok(tbl.includes('Jun 16'), '6. the same Jun 16 as the table (' + tbl.join(', ') + ')');

  // ---------- 3. Tax year building per month, and 8.6 months on the lender screens ----------
  const rent = await page.evaluate(() => { const r = [...document.querySelectorAll('main tr')].find(x => /^Rent or mortgage/.test(x.textContent)); const t = r && r.closest('table');
    return r ? { cells: [...r.children].map(x => x.textContent), head: t ? [...t.querySelectorAll('th')].map(x => x.textContent) : [] } : null; });
  ok(rent && rent.cells[1] === '$22,500.00' && rent.cells[2] === '$2,500.00', '3. rent per month is per month open, not / 12 (' + JSON.stringify(rent && rent.cells.slice(0, 3)) + ')');
  ok(rent && rent.head.includes('Per month (9 months open)'), '3. the column says the months (' + JSON.stringify(rent && rent.head) + ')');
  ok(await page.evaluate(() => SSApp.books.monthsOpen(2025) === 8.6 && SSApp.books.monthsOpen(2025, true) === 9 && SSApp.books.monthsOpen(2026) === 12), '3. months open: 8.6 (part April), 9 calendar months, 12 this year');
  await page.evaluate(() => { const S = SSApp.state(); S.loanready = { main: { year: 2025 } }; SSApp.save(true); });
  await go('#/loanpack', 6000);
  const pk = await page.evaluate(() => document.querySelector('main').innerText);
  ok(/Tax year 2025 \(8\.6 months of sales, open from Apr 12, 2025\)/.test(pk) && /8\.6 months of cash flow times 12\/8\.6/.test(pk) && !/\b9 months of sales\b/.test(pk), '3. the package says 8.6 months in each place (' + (pk.match(/Tax year 2025 \([^)]*\)/) || [''])[0] + ')');
  const opt = await page.evaluate(() => [...document.querySelectorAll('main select[aria-label="Year the numbers come from"] option')].map(x => x.textContent));
  ok(opt.some(x => x === '2025 (8.6 months of sales)'), '3. the year picker says the same (' + opt.join(', ') + ')');

  // ---------- 5. Get loan-ready: the package and what is missing first ----------
  await page.evaluate(() => { const S = SSApp.state(); delete S.cashflow.main.bank; SSApp.save(true); });
  await go('#/loanready', 6000);
  const first = await page.evaluate(() => { const c = [...document.querySelectorAll('main .view > .card, main .view > details.card')]; return c.length ? c[0].id + '|' + c[c.length - 1].className : ''; });
  ok(/^lr-pack\|.*lr-path/.test(first), '5. the package card comes first and the tutorial last (' + first + ')');
  const top = (await page.locator('#lr-pack').innerText().catch(() => '')).replace(/\n+/g, ' | ');
  ok(/Open my lender package/.test(top) && await page.locator('#lr-pack a[href="#/loanpack"]').count() === 1, '5. "Open my lender package" at the top');
  ok(/Missing before you print:/.test(top) && /Household costs: lenders count what your household lives on\./.test(top) && /Cash in the bank: not entered\./.test(top), '5. the missing list: "' + top + '"');
  ok(await page.locator('.lr-path').evaluate(d => !d.open).catch(() => false), '5. the tutorial is folded');
  await page.locator('#lr-pack a:has-text("Household costs")').click(); await page.waitForTimeout(600);
  ok(await page.locator('#lr-pfs').evaluate(d => d.open).catch(() => false), '5. "Household costs" opens Your personal statement');
  await page.locator('#lr-pack a:has-text("Cash in the bank")').click(); await page.waitForTimeout(600);
  ok(await page.locator('#lr-num').evaluate(d => d.open).catch(() => false), '5. "Cash in the bank" opens Your numbers');
  if (OUT) await page.locator('#lr-pack').screenshot({ path: path.join(OUT, 'money4-w22-loan.png') });
  // typing the household costs takes it off the list
  await page.locator('#lr-pfs input[aria-label="Household living costs (yearly)"]').fill('30000');
  await page.locator('#lr-pfs input[aria-label="Household living costs (yearly)"]').dispatchEvent('change'); await page.waitForTimeout(1500);
  ok(!/Household costs:/.test(await page.locator('#lr-pack').innerText().catch(() => '')), '5. once typed, household costs leave the list');

  // ---------- 4. months typed count; Money's empty month says last year ----------
  await store(false);
  await page.evaluate(() => { SSApp.state().booksYear = 2025; SSApp.state().cashflow.main.days = {}; SSApp.save(true); });
  await go('#/books', 5000);
  const fillTxt = await page.evaluate(() => document.querySelector('main').innerText);
  ok(/Typed as month totals on Tax year: 9 months of 2025\./.test(fillTxt) && !/no sales are typed yet/i.test(fillTxt), '4. last year\'s typed months count as sales in');
  await go('#/money', 6000);
  const yl = (await page.locator('main .thismonth .yearline').innerText().catch(() => '')).trim();
  ok(yl === 'Last year: $270,000 sales · Tax year ›', '4. one line on an empty month: "' + yl + '"');
  ok(await page.locator('main .thismonth .yearline a[href="#/books"]').count() === 1, '4. Tax year is a link');

  // ---------- 7. federal + state, not IRS ----------
  await store(true);
  await go('#/money', 6000);
  await page.evaluate(() => { const d = document.querySelector('main .catchtop details.taxcatch'); if (d) d.open = true; }); await page.waitForTimeout(300);
  const amts = page.locator('main .catchtop .estbefore input[type=number]'), na = await amts.count();
  const sug2 = await page.evaluate(async () => (await SSApp.daySales.taxOwed()).d.notRec.map(q => q.suggest));
  for (let i = 0; i < na; i++) await amts.nth(i).fill(String(Math.max(1, (sug2[i] || 1000) - 200)));
  await page.locator('main .catchtop .estbefore > button').click(); await page.waitForTimeout(1500);
  await go('#/money', 5000);
  const owed = await page.evaluate(() => [...document.querySelectorAll('main .esttable tbody tr td:last-child')].map(x => x.textContent));
  const nsplit = await page.evaluate(() => [...document.querySelectorAll('main .esttable thead th')].some(x => x.textContent === 'Not split'));
  // anchor 14 (a05): one amount typed is never split; it sits in its own "Not split" column and is never owed to "IRS"
  ok(nsplit && !owed.some(x => /\(IRS\)$/.test(x)), '7. a short payment typed as one amount is not split and not owed to "IRS" (' + owed.join(', ') + ')');
  await page.evaluate(async () => { await SSApp.facts.set('business.state', 'Ohio'); }); await page.waitForTimeout(300);
  const oh = await page.evaluate(() => ({ to: SSApp.books.payTo({ to: 'fed', before: true }), typed: SSApp.books.payTo({ to: 'fed' }), saidOh: SSApp.books.estSaid({ to: 'fed', before: true, amt: 500, q: 'Q2', y: 2026 }), short: SSApp.books.shortWho([{ suggest: 1000, paid: 500, paidSt: 0 }]) }));
  ok(oh.to === 'federal + Ohio' && oh.typed === 'IRS' && /\(federal \+ Ohio\)$/.test(oh.saidOh) && oh.short[0] === 'federal + Ohio about $500', '7. Ohio (no split known): "' + oh.saidOh + '", "' + oh.short[0] + '"; a payment typed to the IRS stays IRS');
  await page.evaluate(async () => { await SSApp.facts.set('business.state', 'Texas'); }); await page.waitForTimeout(300);
  ok(await page.evaluate(() => SSApp.books.payTo({ to: 'fed', before: true }) === 'IRS'), '7. a state with no income tax: IRS');
  await page.evaluate(async () => { await SSApp.facts.set('business.state', 'Wisconsin'); });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  done();
})().catch(e => { console.log('FAIL crashed: ' + (e && e.stack || e)); process.exit(1); });
