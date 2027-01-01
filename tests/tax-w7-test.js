// Run: node tests/tax-w7-test.js [screenshot folder]
// Wave 7 tax and money (Dec 24 playtests zv308, zv306, zv313; council r124 B13 "never guess on money"), demo app on
// Dec 24, no Shopify, a store that types sales by month:
//   1. Sales in but stock bought under a tenth of sales: no income-tax bill on Tax year, Tax summary, Owner pay,
//      Year-end plan, Money or Today; "Can't tell yet: add what you paid suppliers"; Stock bought box per month
//   2. A sales tax box per typed month; left empty, the store's rate is used and said
//   3. The sales tax due date once a filing frequency is picked (quarterly Q4: Jan 31, a Sunday, so Feb 1)
//   4. Money with no sales: "unknown until sales are in", not $0.00
//   5. Tax summary counts typed months
//   6. A short quarterly payment says so
//   7. Last month's staff pay counts only that month's days; the set-aside under a past month says it is for all months
//   8. Lender package: high coverage alone is no warning when there is no other debt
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
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 1200); };
  const num = s => +String(s || '').replace(/[^\d.-]/g, '');
  const statFor = label => page.evaluate(l => { const s = [...document.querySelectorAll('main .stat')].find(x => x.textContent.includes(l)); return s ? s.querySelector('b').textContent : null; }, label);
  const setYear = f => page.evaluate(async src => { const Y = await SSApp.books.DB.year(2026); new Function('Y', 'site', src)(Y, SSApp.state().site); await SSApp.books.DB.saveYear(2026, Y); }, f);
  const needs = () => page.evaluate(() => SSAreas.needsList().map(x => x.t + ' @' + x.href).join(' | '));
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } }); // no Shopify, set up
    S.cashflow = S.cashflow || {}; S.cashflow[S.site] = Object.assign({}, S.cashflow[S.site], { days: {} });
    S.exp = (S.exp || []).filter(x => !String(x.date).startsWith('2026'));
    S.payroll = S.payroll || {}; S.payroll.est = [];
    S.booksSite = S.site; SSApp.save(true); });
  await setYear('Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.begInv; delete Y.endInv;');

  // ---------- 4. no sales: unknown, not $0.00 ----------
  await go('#/money', 2200);
  let sa = await page.locator('.setaside').innerText().catch(() => '');
  ok(/Set aside for tax: unknown until sales are in/.test(sa) && !/about \$0\.00/.test(sa), 'Money with no sales: "unknown until sales are in" (' + sa.split('\n')[0] + ')');
  ok(await page.locator('.setaside a.btn:text-matches("Add sales by month|Type 20[0-9][0-9] by month")').count() === 1, 'and a button to add sales by month');

  // ---------- 1. sales typed, no stock bought: no tax bill anywhere ----------
  const MONTHS = ['01','02','03','04','05','06','07','08','09','10','11'];
  await setYear("Y.salesTypedBy = { [site]: Object.fromEntries(" + JSON.stringify(MONTHS) + ".map(m => ['2026-' + m, 34000])) };");
  let d = await page.evaluate(async () => { const d = await SSApp.books.taxDue(); return { unsure: d.unsure, amount: d.amount, text: d.text }; });
  ok(d.unsure && d.amount == null && /^Can't tell yet: add what you paid suppliers/.test(d.text), 'taxDue holds back the bill (' + d.text + ')');
  await go('#/books', 2200);
  let t = await txt();
  ok(/Your supplier costs are missing, so profit shows far too high/.test(t), 'Tax year: says supplier costs are missing');
  ok(/too high until you add stock bought/.test(t) && !/low until you add shelf value/.test(t), 'Tax year: profit is "too high", not "low"');
  ok(await statFor('Set aside for tax') === "Can't tell yet", 'Tax year: set-aside stat is "Can\'t tell yet"');
  ok(!/Pay about \$/.test(t) && !/was due for each/.test(t), 'Tax year: no "Pay about" or "was due" figures');
  ok(await page.locator('input[aria-label="Stock bought for Nov"]').count() === 1 && await page.locator('input[aria-label="Sales tax for Nov"]').count() === 1, 'Tax year: Stock bought and Sales tax boxes next to each month');
  if (OUT) await page.locator('.card', { has: page.locator('.cogslow') }).first().screenshot({ path: path.join(OUT, 'tax-w7-glance.png') });
  await go('#/taxsum', 2200);
  t = await txt();
  ok(/Can't tell yet: add what you paid suppliers/.test(t), 'Tax summary: no bill, asks for supplier costs');
  // 5. Tax summary counts the typed months
  ok(!/No sales are in the app for 2026/.test(t) && /Typed as month totals on Tax year for 2026: \$374,000\.00 \(11 months\)/.test(t), 'Tax summary: typed months count as sales');
  await go('#/ownerpay', 2200);
  t = await txt();
  ok(/Can't tell yet: add what you paid suppliers/.test(t) && !/still to cover about/.test(t) && !/was due/.test(t), 'Owner pay: no bill, no "still to cover"');
  await go('#/yearend', 2500);
  ok(await statFor('Set aside for tax') === "Can't tell yet" && await statFor('Still to pay') === "Can't tell yet", 'Year-end plan: set-aside and still to pay say "Can\'t tell yet"');
  await go('#/money', 2500);
  sa = await page.locator('.setaside').innerText().catch(() => '');
  // Dec 27 (a01): one figure, the rough one, labelled rough (no "can't tell yet" above a figure lower down)
  ok(/Put aside \$[\d,]+ for income tax (by|for) /.test(sa) && /Goes down when you|Your item costs are a guess here/.test(sa) && !/can't tell yet/i.test(sa.split('Income tax')[0]) && !/Income tax for 2026: about/.test(sa), 'Money: one rough figure, no income tax figure of its own (' + (sa.match(/Set aside[^\n]*/) || [''])[0] + ')');
  await go('#/home', 2500);
  const nd = await needs();
  ok(/Can't tell yet: add what you paid suppliers[^|]*@#\/books/.test(nd), 'Today: the tax line asks for supplier costs and goes to Tax year');

  // ---------- 2. sales tax for typed months ----------
  // at the store's rate when no box is typed: Q4 so far is Oct + Nov
  ok(/Sales tax you collected \(not yours[^)]*\): \$[\d,]+\.\d\d/.test(sa) && !/collected[^:]*: \$0\.00/.test(sa) && /use your store's rate/.test(sa), 'Money: sales tax from typed months is not $0.00, at the store rate (' + (sa.match(/Sales tax[^\n]*/) || [''])[0] + ')');
  await go('#/books', 2200);
  await page.locator('input[aria-label="Sales tax for Nov"]').fill('1900'); await page.locator('input[aria-label="Sales tax for Nov"]').press('Tab');
  await page.locator('input[aria-label="Stock bought for Nov"]').fill('20000'); await page.locator('input[aria-label="Stock bought for Nov"]').press('Tab');
  await page.waitForTimeout(1500);
  const Y = await page.evaluate(async () => { const Y = await SSApp.books.DB.year(2026), s = SSApp.state().site; return { st: (Y.stockTypedBy || {})[s], tx: (Y.taxTypedBy || {})[s] }; });
  ok(Y.st && Y.st['2026-11'] === 20000 && Y.tx && Y.tx['2026-11'] === 1900, 'the two boxes save (' + JSON.stringify(Y) + ')');

  // ---------- 3. sales tax due date once a frequency is picked ----------
  await go('#/money', 2500);
  await page.locator('.setaside .stfreqask .stfreqchange').click(); // fixw40: the choices sit behind Change
  await page.locator('.setaside .stfreqask button:has-text("Quarterly")').click(); await page.waitForTimeout(1500);
  sa = await page.locator('.setaside').innerText();
  ok(/of it for Q4 2026 \(Oct–Dec\) due Feb 1, 2027/.test(sa), 'quarterly: Q4 sales tax due Feb 1, 2027 (Jan 31 is a Sunday) (' + (sa.match(/Sales tax[^\n]*/) || [''])[0] + ')');
  const st = await page.evaluate(() => SSApp.daySales.salesTaxHeld());
  ok(st.amt > 1900 && st.amt < 1900 + 34000 * 0.06, 'Q4 amount: Nov typed $1,900 plus Oct at the store rate (' + st.amt + ')');

  // ---------- 1b. with stock bought, the bill is back ----------
  await setYear("Y.stockTypedBy = { [site]: Object.fromEntries(" + JSON.stringify(MONTHS) + ".map(m => ['2026-' + m, 20000])) };");
  d = await page.evaluate(async () => { const d = await SSApp.books.taxDue(); return { unsure: d.unsure, amount: d.amount, set: d.set }; });
  ok(!d.unsure && d.amount > 0, 'with stock bought typed, the bill shows (' + d.amount + ')');
  // 6. a short payment says so
  await page.evaluate(() => { const S = SSApp.state(); S.payroll.est = [{ id: 'q3', y: 2026, q: 'Q3', to: 'fed', date: '2026-09-12', amt: 500 }]; S.payroll.estNo = ['2026-Q1', '2026-Q2']; SSApp.save(true); }); // w15: Q1, Q2 said not paid
  await go('#/ownerpay', 2200);
  t = await txt();
  ok(/paid \$500\.00 of about \$[\d,.]+, short (about|IRS about|Wisconsin about) \$[\d,.]+/.test(t), 'Owner pay: Q3 "paid $500.00 of about $X, short (who) about $Y"');
  await go('#/books', 2200);
  // w19 (a05): the estimated tax table row says it
  ok(/Sep 15(\s+Past due since [^$]*?monthly|\s+Short \$[\d,]+( \([^)]*\))?: pay the rest\? I paid more)?\s+\$[\d,]+\s+\$500\s+(—\s+)?\$[\d,]+/.test(await page.locator('main .esttable').first().innerText().catch(() => '')), 'Tax year: the table row "Sep 15 | $X | $500 | still owed"');

  // ---------- 7. last month: staff pay counts only that month's days; the tax line says it is not just that month ----------
  // a steady day of pay: one clock-in a day, every day from late September into December. November alone is 30 days
  // of it, not 5 whole weeks and not December's days. fixw39 (d91d08e9, a07): a week cut by the range counts its own
  // days' punches (Payroll's rule), so the hours are real punches here, not a stubbed weekly total.
  const lab = await page.evaluate(() => { const S = SSApp.state(), site = S.site, team = S.shifts.team = S.shifts.team || {}, keep = team[site],
      pun = S.shifts.punches = S.shifts.punches || {}, keepP = pun[site];
    team[site] = [{ n: 'Test clerk', id: 'w7x', tier: 'staff' }]; S.pay = S.pay || {}; S.pay.people = S.pay.people || {}; S.pay.people.w7x = { rate: 15 };
    const L = []; for (let d = '2026-09-27'; d <= '2026-12-12'; d = SSApp.addDays(d, 1))
      L.push({ id: 'w7p' + d, pid: 'w7x', who: 'Test clerk', in: d + 'T10:00:00', out: d + 'T11:00:00', brk: 0 });
    pun[site] = L;
    try { return [SSApp.laborBetween('2026-11-01', '2026-11-07'), SSApp.laborBetween('2026-11-01', '2026-11-30'), SSApp.laborBetween('2026-10-01', '2026-10-31'), SSApp.laborBetween('2026-10-01', '2026-11-30')]; }
    finally { team[site] = keep; pun[site] = keepP; delete S.pay.people.w7x; } });
  ok(lab[0] > 0 && Math.abs(lab[1] - (lab[0] * 30) / 7) < 0.05, 'Nov staff pay counts 30 days, not into December (' + lab.map(x => Math.round(x)).join(', ') + ')');
  ok(Math.abs(lab[2] + lab[1] - lab[3]) < 0.05, 'past months add up: Oct + Nov = Oct-Nov');
  await go('#/money', 1800);
  await page.locator('.thismonth .seg button:has-text("Last month")').click(); await page.waitForTimeout(2200);
  sa = await page.locator('.setaside').evaluate(e => e.textContent); // fixw38: the old line sits in the "What is in it" fold
  ok(/Set aside for tax \(all months still open, not just November\): about/.test(sa), 'Last month: the set-aside says it is for all open months');

  // ---------- 8. lender package: high coverage alone is no warning with no debt ----------
  await page.evaluate(() => { const S = SSApp.state(); const m = (S.loanready = S.loanready || {})[S.site]; if (m) m.over = {}; SSApp.save(true); });
  const loans = await page.evaluate(async () => { const L = await SSApp.books.DB.loans(); return L.loans.filter(l => l.kind !== 'owner' && !l.closed_on).length; });
  await go('#/loanpack', 2500);
  const pk = await page.locator('.lr-pack').innerText();
  const cov = +((pk.match(/(\d+(?:\.\d+)?)x/) || [])[1] || 0);
  const warn = await page.locator('.lr-sane').innerText().catch(() => '');
  ok(loans > 0 || !/Coverage shows/.test(warn), 'no "Coverage shows" warning with no other debt (loans ' + loans + ', coverage ' + cov + 'x, warning: ' + (warn.split('\n')[1] || 'none') + ')');

  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
