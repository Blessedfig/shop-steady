// Run: node tests/money-w6-test.js [screenshot folder]
// Wave 6 money (Dec 24 playtests zv297, zv301, zv303; council r124 A4, A5, B15), demo app on Dec 24, no Shopify:
//   1. Money > Last month uses a month total typed on Tax year when no days are typed; the headline follows the month
//      picked; Money's income-tax set-aside is the same figure as Tax year
//   2. Each quarter of estimated tax on its own: one payment doesn't hide the other missed quarters; Record payment
//      starts on the next quarter due
//   3. Set aside = sales tax collected (not yours) + income tax, each with its due date; the owner sets how often sales
//      tax is filed; the sales tax due date shows in Needs you when 10 days away or less
//   4. Lender package: plain expense names, and a soft "these numbers look off" note with what to fill first
//   5. Tax year month boxes save when the page is hidden or closed; "Type it here" lands on the table; boxes show
//      without picking a store first
//   6. A store that rings up in the app: "No sales rung up yet this month"
//   7. Tax summary counts Square's Returns column as refunds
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
  const boot = async () => {
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.daySales, null, { timeout: 20000 });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await boot();
  const txt = () => page.locator('main').innerText();
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 1200); await page.evaluate(() => document.querySelectorAll('details.safold').forEach(d => (d.open = true))); }; // fixw38: folded parts
  const num = s => +String(s || '').replace(/[^\d.-]/g, '');
  const statFor = label => page.evaluate(l => { const s = [...document.querySelectorAll('main .stat')].find(x => x.textContent.includes(l)); return s ? s.querySelector('b').textContent : null; }, label);
  const setYear = f => page.evaluate(async src => { const Y = await SSApp.books.DB.year(2026); new Function('Y', 'site', src)(Y, SSApp.state().site); await SSApp.books.DB.saveYear(2026, Y); }, f);
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } }); // no Shopify, set up
    S.cashflow = S.cashflow || {}; S.cashflow[S.site] = Object.assign({}, S.cashflow[S.site], { days: {} });
    S.booksSite = S.site; SSApp.save(true); });
  await setYear('Y.salesTypedBy = {}; delete Y.salesTyped;');

  // ---------- 6. rings up in the app, nothing yet this month ----------
  await page.evaluate(() => { const S = SSApp.state(); S.register = S.register || {}; S.register.sites = S.register.sites || {};
    const r = (S.register.sites[S.site] = S.register.sites[S.site] || {}); r.set = Object.assign({}, r.set, { kind: 'none' }); SSApp.save(true); });
  await go('#/money', 1800);
  let t = await txt();
  ok(/No sales rung up yet this month/.test(t) && !/No sales typed in/.test(t), 'own register: "No sales rung up yet this month"');
  await page.evaluate(() => { const S = SSApp.state(); S.register.sites[S.site].set.kind = 'square'; SSApp.save(true); });

  // ---------- 1. Last month from a typed month total; the headline follows ----------
  await setYear("Y.salesTypedBy = { [site]: { '2026-11': 23600 } };");
  const mb = await page.evaluate(() => SSApp.daySales.thisMonth(true));
  ok(mb.src === 'month' && mb.sales === 23600, 'last month = the Nov total typed on Tax year (' + mb.src + ', ' + mb.sales + ')');
  await go('#/money', 1800);
  const headNow = await page.locator('main .head .headline').innerText();
  await page.locator('.thismonth button:has-text("Last month")').click(); await page.waitForTimeout(1500);
  t = await txt();
  ok(num(await statFor('Sales in')) === 23600, 'Last month card: Sales in $23,600.00 (' + await statFor('Sales in') + ')');
  ok(/Sales typed as a month total on Tax year/.test(t), 'it says the sales were typed as a month total');
  const headBack = await page.locator('main .head .headline').innerText();
  ok(/(left|short) in November/.test(headBack) && headBack !== headNow, 'the headline follows: "' + headBack.split('\n').slice(0, 2).join(' ') + '"');
  await page.locator('.thismonth button:has-text("This month")').click(); await page.waitForTimeout(1500);
  ok(/this month/.test(await page.locator('main .head .headline').innerText()), 'back on This month, the headline says this month again');

  // ---------- 3. set aside: sales tax (not yours) + income tax ----------
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow[S.site].days = {
    '2026-11-10': { total: 1055, tax: 55, at: 'x' }, '2026-12-05': { total: 2110, tax: 110, at: 'x' }, '2026-09-10': { total: 527.5, tax: 27.5, at: 'x' } };
    S.duties = S.duties || {}; S.duties[S.site] = S.duties[S.site] || {}; S.duties[S.site].a = Object.assign({}, S.duties[S.site].a, { salesTax: 'month' }); SSApp.save(true); });
  await go('#/money', 2200);
  const due = await page.evaluate(async () => SSApp.books.taxDue());
  const sa = await page.locator('.setaside').innerText();
  // fixw34 (a05, a06): each period with its own due day
  ok(/Sales tax you collected \(not yours[^)]*\): \$165\.00: \$55\.00 for November 2026, due Dec 31, 2026 \+ \$110\.00 for December 2026 so far, due Feb 1, 2027/.test(sa), 'monthly filer: Nov + Dec sales tax held, Nov due Dec 31 (' + sa.replace(/\n/g, ' ') + ')');
  const incTxt = (sa.match(/Income tax for 2026: about (\$[\d,.]+)/) || [])[1];
  ok(Math.abs(num(incTxt) - due.set) < 0.01, 'income tax part is the tax headline figure (' + incTxt + ' / ' + due.set + ')');
  // fixw29 (anchor 17): September has no payment answer: out of the set-aside, on its own "Not answered" line
  const ow = await page.evaluate(async () => { const o = await SSApp.daySales.taxOwed(); return { left: o.left, sales: o.sales, incLeft: o.incLeft, back: o.backAmt, pt: SSApp.daySales.payTaxNow().amt }; });
  ok(Math.abs(num((sa.match(/Set aside for tax: about (\$[\d,.]+)/) || [])[1]) - ow.left - ow.pt) < 0.02 && ow.sales === 165 && Math.abs(ow.left - (165 + ow.incLeft + ow.back)) < 0.02, 'one set-aside: sales tax held + income tax surely owed (' + JSON.stringify(ow) + ')');
  ok(/Tell us which past taxes you paid \(1 sales tax month/.test(sa), 'September on its own line, not answered (fixw29)');
  await page.waitForFunction(() => /Jan 15, 2027/.test((document.querySelector('main .taxblock') || {}).innerText || ''), null, { timeout: 8000 }).catch(() => {});
  ok(/Income tax for 2026: [^\n]*about \$[\d,.]+ (for the year|so far\. [^\n]* 2026 aren't typed yet)/.test(sa) /* w23: partial when months are missing */ && /by Jan 15, 2027|due Jan 15, 2027/.test(await page.locator('main .taxblock').innerText()), 'income tax for the year, and the due date in the tax block below');
  if (OUT) await page.locator('main .thismonth').screenshot({ path: path.join(OUT, 'w6-money.png') });
  const needs = () => page.evaluate(() => SSAreas.needsList().map(x => x.t).join(' | '));
  ok(/Sales tax( for [^:]+)?: send about \$55\.00 to the state by Dec 31, 2026/.test(await needs()), 'Needs you: sales tax due in 7 days');
  // the owner changes it to quarterly, here on Money: Oct-Dec is due Jan 31 (a Sunday, so Feb 1), not in 10 days
  await page.locator('.setaside .stfreqnow .stfreqchange').click(); // fixw40: the dropdown sits behind Change
  await page.locator('.setaside select').selectOption('quarter'); await page.waitForTimeout(800);
  ok(await page.evaluate(() => SSApp.state().duties[SSApp.state().site].a.salesTax) === 'quarter', 'the choice is saved as the Owner duties answer');
  const sa2 = await page.locator('.setaside').innerText();
  ok(/: \$165\.00, \$165\.00 of it for Q4 2026 \(Oct–Dec\) due Feb 1, 2027/.test(sa2), 'quarterly: Q4 held, due Feb 1 (' + sa2.replace(/\n/g, ' ') + ')');
  ok(!/Sales tax: send/.test(await needs()), 'not in Needs you while more than 10 days away');
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow[S.site].days = {}; SSApp.save(true); });

  // ---------- 1b. one set-aside figure: Money = Tax year (all stores) ----------
  // wave 7: with stock bought typed too (with none, the tax bill is held back: tests/tax-w7-test.js)
  await setYear("Y.salesTypedBy = { [site]: { '2026-08': 30000, '2026-09': 30000, '2026-10': 30000, '2026-11': 30000 } }; Y.stockTypedBy = { [site]: { '2026-08': 16000, '2026-09': 16000, '2026-10': 16000, '2026-11': 16000 } };");
  await go('#/money', 2200);
  const moneyInc = num(((await page.locator('.setaside').innerText()).match(/Income tax for 2026: about (\$[\d,.]+)/) || [])[1]);
  await page.evaluate(() => { SSApp.state().booksSite = 'all'; SSApp.save(true); });
  await go('#/books', 1800);
  const tyAll = num(await statFor('Set aside for tax'));
  ok(moneyInc > 0 && Math.abs(moneyInc - tyAll) < 0.01, 'Money and Tax year (all stores) show one set-aside (' + moneyInc + ' / ' + tyAll + ')');

  // ---------- 5c. boxes show for this store without picking one ----------
  const box = m => page.locator('input[aria-label="Sales typed for ' + m + '"]');
  ok(await page.evaluate(() => SSApp.D.SITES.length) < 2 || ((await box('Dec').count()) === 1 && /The boxes are for this store/.test(await txt())), 'All locations: the month boxes are there for this store');
  await page.evaluate(() => { SSApp.state().booksSite = SSApp.state().site; SSApp.save(true); });

  // ---------- 2. each quarter on its own ----------
  // anchor 14 (a02): a payment whose months have no sales typed is not asked about, so every month is typed here
  await setYear("Y.salesTypedBy = { [site]: Object.fromEntries(['01','02','03','04','05','06','07','08','09','10','11'].map(m => ['2026-' + m, 30000])) }; Y.stockTypedBy = { [site]: Object.fromEntries(['01','02','03','04','05','06','07','08','09','10','11'].map(m => ['2026-' + m, 16000])) };");
  await page.evaluate(() => { const S = SSApp.state(); S.payroll = S.payroll || {}; S.payroll.est = [{ id: 'q1', y: 2026, q: 'Q1', to: 'fed', date: '2026-04-14', amt: 500 }]; SSApp.save(true); });
  // w15 (a06): with no record they are asked about ("not recorded"); once the owner says not paid, they are missed
  const d1 = await page.evaluate(async () => SSApp.books.taxDue());
  ok(d1.notRec.map(x => x.q).join() === '2,3' && !d1.missed.length, 'one Q1 payment: Q2 and Q3 not recorded, not assumed missed (' + d1.notRec.map(x => x.q) + ')');
  await page.evaluate(() => { SSApp.state().payroll.estNo = ['2026-Q2', '2026-Q3']; SSApp.save(true); });
  const d2 = await page.evaluate(async () => SSApp.books.taxDue());
  ok(d2.amount > 0 && d2.missed.map(x => x.q).join() === '2,3', 'said not paid: Q2 and Q3 missed (' + d2.missed.map(x => x.q) + ')');
  ok(d2.quarters[0].paid === 500 && d2.quarters[1].paid === 0 && d2.quarters[1].suggest > 0, 'each quarter: paid or not, with a suggested amount');
  await go('#/books', 1800);
  t = await txt();
  // w19 (a05): the amounts are in the estimated tax table (Due | Estimate | Paid | Still owed)
  ok(/Jun 15, \d{4} \(\$[\d,]+\) and Sep 15, \d{4} \(\$[\d,]+\) are past due; Q1 \d{4} is short \$[\d,]+\. Pay at/.test(t) && /Apr 15(\s+Past due since [^$]*?monthly|\s+Short \$[\d,]+( \([^)]*\))?: pay the rest\? I paid more)?\s+\$[\d,]+\s+\$500\s+—\s+\$[\d,]+/.test(t), 'Tax year names the two missed quarters and the one paid');
  await go('#/ownerpay', 2000);
  ok(await page.locator('form select[name=q]').inputValue() === 'Q4', 'Record payment starts on Q4 (the next one due)');
  t = await txt();
  ok(/Q1 due Apr 15, 2026[^\n]*paid \$500\.00/.test(t) && /Q2 due Jun 15, 2026[^\n]*no payment recorded yet, about \$[\d,.]+ was due/.test(t), 'Owner pay: Q1 paid, Q2 no payment recorded with the amount');
  await page.evaluate(() => { SSApp.state().payroll.est = []; delete SSApp.state().payroll.estNo; SSApp.save(true); });

  // ---------- 5. month boxes save when the page is hidden, or on the next open ----------
  await setYear("Y.salesTypedBy = { [site]: { '2026-08': 30000 } };");
  await go('#/books', 1800);
  await box('Sep').fill('31000'); // typed, never left the box
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(1200);
  let Y = await page.evaluate(async () => (await SSApp.books.DB.year(2026)).salesTypedBy[SSApp.state().site]);
  ok(Y['2026-09'] === 31000, 'a box typed in and not left is saved when the app is hidden (' + JSON.stringify(Y) + ')');
  await page.evaluate(() => { delete document.visibilityState; });
  await go('#/books', 1500);
  await box('Oct').fill('32000');
  await page.evaluate(() => SSApp.save(true));
  await page.reload(); await boot(); await page.waitForTimeout(1500);
  Y = await page.evaluate(async () => (await SSApp.books.DB.year(2026)).salesTypedBy[SSApp.state().site]);
  ok(Y['2026-10'] === 32000, 'a box typed just before the app closed is saved (' + JSON.stringify(Y) + ')');
  ok(await page.evaluate(() => localStorage.getItem('ssMonthPending')) === '{}', 'nothing left waiting once saved');
  // "Type it here" lands on the month table
  await go('#/books', 1800);
  const link = page.locator('main p:has-text("No sales yet for") a:has-text("Type it here ›")');
  ok(await link.count() > 0, 'missing months have a "Type it here" link');
  await page.evaluate(() => window.scrollTo(0, 0));
  await link.click(); await page.waitForTimeout(800);
  const inView = await page.evaluate(() => { const r = document.getElementById('salesbymonth').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && Math.abs(r.top) < 200; });
  ok(inView, '"Type it here" lands on Sales by month');
  ok(await page.evaluate(() => (document.activeElement.getAttribute('aria-label') || '').startsWith('Sales typed for')), 'and puts the cursor in the first empty month');

  // ---------- 4. lender package: plain names and a soft warning ----------
  await setYear("Y.salesTypedBy = { [site]: Object.fromEntries(['01','02','03','04','05','06','07','08','09','10','11'].map(m => ['2026-' + m, 22000])) }; delete Y.begInv; delete Y.endInv; delete Y.stockTypedBy;");
  await page.evaluate(() => { const S = SSApp.state(); S.exp = (S.exp || []).filter(x => !String(x.date).startsWith('2026'));
    S.exp.push({ id: 'w6a', site: S.site, date: '2026-03-02', cat: 'Utilities', amt: 900, status: 'ok' }, { id: 'w6b', site: S.site, date: '2026-03-03', cat: 'Inventory purchases', amt: 450, status: 'ok' });
    const m = (S.loanready = S.loanready || {})[S.site]; if (m) m.over = {}; SSApp.save(true); });
  await go('#/loanpack', 2500);
  const pk = await page.locator('.lr-pack').innerText();
  ok(!/Schedule C line/.test(pk), 'no "Schedule C line" in the package');
  ok(/\bUtilities\b/.test(pk), 'expenses by plain name (Utilities)');
  const warn = await page.locator('.lr-sane').innerText().catch(() => '');
  ok(/These numbers look off/.test(warn) && /usually keeps about 38-46%/.test(warn), 'soft warning: margin far outside a bookstore\'s 38-46% (' + warn.split('\n')[0] + ')');
  ok(/Fill these first/.test(warn) && /Dec 31 shelf value/.test(warn), '"Fill these first" names the shelf value');
  ok(await page.locator('button:has-text("Print or save as PDF")').isEnabled(), 'printing is never blocked');
  ok(await page.evaluate(() => getComputedStyle(document.querySelector('.lr-sane').parentElement).display) !== 'none' && await page.evaluate(() => document.querySelector('.lr-sane').closest('.noprint') !== null), 'the warning is left out of the printout');
  await go('#/loanready', 2500);
  ok(/These numbers look off/.test(await txt()), 'Get loan-ready shows the same note');

  // ---------- 7. Square returns reach the Tax summary ----------
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow[S.site].days = {}; SSApp.save(true); });
  await go('#/sales/import', 1000);
  await page.evaluate(t => { const ta = document.querySelector('textarea[aria-label="Paste the days here"]'); ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true })); },
    'Date,Gross Sales,Returns,Net Sales,Tax,Total Collected\n12/01/2026,"$1,104.20",($42.49),"$1,061.71",$58.39,"$1,120.10"\n12/02/2026,$500.00,($40.00),$460.00,$25.30,$485.30');
  await page.waitForTimeout(800);
  await page.locator('.importpv button:has-text("Save")').click(); await page.waitForTimeout(800);
  const dd = await page.evaluate(() => SSApp.state().cashflow[SSApp.state().site].days['2026-12-01']);
  ok(dd && dd.returned === 42.49 && !dd.refunds && Math.abs(dd.total - dd.tax - 1061.71) < 0.01, 'the Returns column is kept, not taken off twice (' + JSON.stringify(dd) + ')');
  await go('#/taxsum', 1500);
  t = await txt();
  ok(/refunds \$82\.49 \(\$82\.49 already taken out by the other register\)/.test(t), 'Tax summary: refunds $82.49, not $0.00');

  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
