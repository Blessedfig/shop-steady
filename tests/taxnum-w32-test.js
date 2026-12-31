// Run: node tests/taxnum-w32-test.js [screenshot folder]
// fixw32 tax numbers (anchor 20). Demo store, Sunday Dec 27, 2026, Wisconsin, a lived store (books-seed.js).
//   1. (a05, a06) "Yes, all of 2026" with no amounts: each payment's assumed amount is frozen at the answer
//      (est[].assumed). An expense added later never moves "paid so far". The table says "assumed $X (you didn't
//      type the amount) · Type the real amount"; that link opens the amounts form; typing one keeps the others.
//   2. (a05, a06) One next payment: Money's "Still to send" and Today name "Jan 15 payment" with taxDue()'s amount;
//      the headline's month figure is "December's share of the year's tax" (or "the rest of 2026's income tax").
//   3. (a02) Only December typed for 2026, nothing paid: the Jan 15 payment is the year so far (catch-up), with
//      "3 earlier payments have no payment saved: paying now limits the penalty".
//   4. (a02) 2025 estimates and Q4 2025 sales tax answered Not paid: in the set-aside; "Past due" (no "If");
//      the sales tax row says "N months late: file and pay now".
//   5. (a02) The lender package does not ask again about a period Money's answer said Not paid.
//   6. (a02) Tax year 2026 Jan 1 inventory comes from 2025's typed Dec 31 ("from your Dec 31, 2025 count · Change").
//   7. (a07) Sales tax "Paid" in "Some" shows amount (prefilled) and day boxes; empty saves "amount not entered".
//   8. (a05) "How we got this ›" opens the sum in parts, under the line.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const M = require('./playtest/books-seed.js');

const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const flat = s => String(s || '').replace(/\s+/g, ' ').trim();

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    const fl = path.join(ROOT, f);
    if (!fs.existsSync(fl)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-27T15:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales && SSApp.books.monthsOpen,
    null,
    { timeout: 20000 },
  );
  const go = async (hash, wait) => {
    await page.evaluate(hs => {
      const S = SSApp.state();
      S.tier = 'owner';
      SSApp.save(true);
      location.hash = '#/x';
      location.hash = hs;
    }, hash);
    await page.waitForTimeout(wait || 6000);
  };
  const shot = async (n, sel) => {
    if (OUT) await page.locator(sel).first().screenshot({ path: path.join(OUT, n + '.png') }).catch(() => {});
  };
  // the lived store: every day from Jan 2025 typed in the app (books-seed.js), quarterly, nothing paid
  const seed = M.make('2026-12-27');
  const store = (o = {}) =>
    page.evaluate(
      async ([m, o]) => {
        const S = SSApp.state();
        S.site = 'main';
        S.tier = 'owner';
        if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
        await SSApp.facts.set('business.state', o.state || 'wisconsin');
        await SSApp.facts.set('business.year_started', 2017);
        S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
        const days = JSON.parse(JSON.stringify(m.days));
        if (o.importBefore) Object.keys(days).forEach(d => d < o.importBefore && (days[d].via = 'import'));
        S.cashflow = S.cashflow || {};
        S.cashflow.main = Object.assign({}, S.cashflow.main, { days });
        S.exp = (S.exp || [])
          .filter(e => e.site !== 'main')
          .concat(m.exp.map((e, i) => Object.assign({ id: 'e' + i }, e)))
          .concat(o.exp || []);
        S.duties = { main: { a: o.freq === null ? {} : { salesTax: o.freq || 'quarter' }, stPaid: [] } };
        S.payroll = Object.assign({}, S.payroll, { est: o.est || [], estNo: o.estNo || [] });
        if (o.settle) S.duties.main.filed = { 2025: { yes: true, settled: true } };
        S.tax = Object.assign({}, S.tax, { filed: {} });
        delete S.tax.opened;
        if (SSApp.setStoreTax) SSApp.setStoreTax(o.state === 'ohio' ? 5.75 : 5.5, 'main');
        SSApp.save(true);
        try {
          sessionStorage.removeItem('ss-st-ticks');
          sessionStorage.removeItem('ss-catch-open');
        } catch (e) {}
      },
      [seed, o],
    );

  const g = async s => flat(await page.locator(s).first().innerText().catch(() => ''));
  const nextPay = () => page.evaluate(async () => { const d = await SSApp.books.taxDue(); return { amount: d.amount, date: d.date, paid: d.paid, assumed: d.assumed }; });
  const row26 = 'main .catchtop .yrrow[data-y="2026"]';
  const usd = n => '$' + Math.round(n).toLocaleString('en-US');

  // ---------- 1. Yes, all of 2026: frozen ----------
  await store({});
  await page.evaluate(() => { SSApp.state().duties.main.yrPaid = { 2025: { a: 'yes', st: [], est: [], no: [] } }; SSApp.save(true); });
  await go('#/money', 8000);
  // fixw37: "Yes, all of 2026" now saves the amounts shown (typed). Marked paid with no amount stays for answers saved
  // before it: made here as that older answer did (books.estMark)
  await page.evaluate(async () => {
    const d = await SSApp.books.taxDue(), S = SSApp.state(), r = SSApp.books.estMark(d.notRec);
    S.duties.main.yrPaid[2026] = { a: 'yes', st: [], est: r.map(x => x.id), no: [] };
    SSApp.save(true);
  });
  await go('#/money', 6000);
  const est1 = await page.evaluate(() => SSApp.state().payroll.est.filter(r => r.y === 2026 && r.noAmt).map(r => r.assumed));
  const p1 = await nextPay();
  ok(est1.length === 3 && est1.every(a => a > 0) && Math.abs(p1.paid - est1.reduce((a, b) => a + b, 0)) < 0.01, '1. three frozen amounts ' + JSON.stringify(est1) + ', paid ' + p1.paid);
  ok(Math.abs(p1.assumed - p1.paid) < 0.01, '1. all of it assumed');
  await page.evaluate(() => { const S = SSApp.state(); S.exp.push({ id: 'w32x', site: 'main', date: '2026-12-20', cat: 'Supplies', amt: 900, note: 'test' }); SSApp.save(true); });
  await go('#/money', 8000);
  const p1b = await nextPay();
  ok(p1b.paid === p1.paid && p1b.amount !== p1.amount, '1. a new expense: paid stays ' + p1.paid + ' -> ' + p1b.paid + '; Jan 15 moves ' + p1.amount + ' -> ' + p1b.amount);
  const li1 = await g('main .setaside li:has-text("Income tax for 2026")');
  ok(/paid so far, \$[\d,.]+ of it assumed: you didn't type the amount\)/.test(li1) && /Type the real amounts ›/.test(li1), '1. Money: "' + li1.slice(0, 220) + '"');
  const cell = await g('main .taxblock td.noamt');
  ok(/^assumed \$[\d,]+(: IRS \$[\d,]+ \+ [A-Z]{2} \$[\d,]+)? \(you didn't type the amount\) · Type the real amount$/.test(cell), '1. table: "' + cell + '"');
  await shot('taxnum-w32-assumed', 'main .taxblock');
  await page.locator('main .taxblock td.noamt a.realamt').first().click();
  await page.waitForTimeout(800);
  ok(await page.locator('main details.estchange[open]').count() === 1, '1. "Type the real amount" opens the amounts form');
  const boxes = page.locator('main details.estchange .estbefore input[type=number]');
  const vals = await boxes.evaluateAll(l => l.map(x => x.value + '|' + x.placeholder));
  ok(vals.length >= 3 && vals.slice(-3).every(v => /^\|assumed \$/.test(v)), '1. boxes empty with "assumed $X": ' + JSON.stringify(vals));
  await boxes.nth(vals.length - 3).fill('1500');
  await page.locator('main details.estchange .estbefore > button').click();
  await page.waitForTimeout(6000);
  const s1 = await page.evaluate(() => SSApp.state().payroll.est.filter(r => r.y === 2026).map(r => r.q + ':' + (r.noAmt ? 'na' : r.amt)).sort().join());
  ok(s1 === 'Q1:1500,Q2:na,Q3:na', '1. Q1 typed, Q2 and Q3 stay marked paid (' + s1 + ')');
  const no1 = await page.evaluate(() => SSApp.state().payroll.estNo.filter(k => k.startsWith('2026')));
  ok(!no1.length, '1. nothing saved as not paid');


  // ---------- 2. one next payment, one label ----------
  await store({});
  await page.evaluate(() => { SSApp.state().duties.main.yrPaid = { 2025: { a: 'yes', st: [], est: [], no: [] }, 2026: { a: 'yes', st: [], est: [], no: [] } }; SSApp.save(true); });
  await go('#/money', 9000);
  const p2 = await nextPay();
  const send2 = await g('main .head .headsend');
  const lab2 = await g('main .head .biglabel'),
    how2 = (await page.locator('main .head .headhow').textContent().catch(() => '')).replace(/\s+/g, ' ');
  ok(p2.amount > 0 && (send2.includes(usd(p2.amount) + ' 2026 income tax by Jan 15') || send2.includes('(Jan 15 payment: ' + usd(p2.amount) + ')')), '2. Still to send names the Jan 15 payment, ' + usd(p2.amount) + ': "' + send2.slice(0, 200) + '"');
  // fixw35: the top figure says what it is after; the income tax step is under How we got this
  ok(/, after (bills due and )?income tax/.test(lab2) && /− \$[\d,]+ income tax \(/.test(how2), '2. headline month figure says what it is: "' + lab2 + '"');
  await go('#/home', 8000);
  const needs2 = await page.evaluate(() => SSAreas.needsList().map(x => x.t));
  const inc2 = needs2.find(t => /Income tax estimate/.test(t)) || '';
  ok(inc2.includes(usd(p2.amount)) && /Jan 15/.test(inc2), '2. Today: the same figure "' + inc2 + '"');

  // ---------- 3. catch-up: only December typed, nothing paid ----------
  await store({});
  await page.evaluate(() => {
    const S = SSApp.state(), d = S.cashflow.main.days;
    Object.keys(d).forEach(k => k >= '2026-01-01' && k < '2026-12-01' && delete d[k]);
    S.exp = S.exp.filter(e => !(e.site === 'main' && e.date >= '2026-01-01' && e.date < '2026-12-01'));
    S.tax.opened = '2025-04-05';
    S.duties.main.yrPaid = { 2025: { a: 'yes', st: [], est: [], no: [] } };
    SSApp.save(true);
  });
  await go('#/money', 9000);
  const d3 = await page.evaluate(async () => { const d = await SSApp.books.taxDue(); return { amount: d.amount, total: d.total, qAmt: d.qAmt, text: d.text, catchUp: d.catchUp }; });
  ok(d3.total > 0 && d3.amount === d3.total && d3.amount > d3.qAmt, '3. Jan 15 is the year so far: ' + d3.amount + ' (total ' + d3.total + ', this payment alone ' + d3.qAmt + ')');
  ok(/3 earlier payments have no payment saved: paying now limits the penalty\./.test(d3.text), '3. "' + d3.text + '"');

  // ---------- 4, 5. 2025 not paid: in the set-aside, plainly past due; the lender knows ----------
  await store({});
  await go('#/money', 8000);
  await page.locator('main .catchtop .yrrow[data-y="2025"] button', { hasText: 'Not yet' }).click();
  await page.waitForTimeout(5000);
  await page.locator(row26 + ' button', { hasText: 'Yes, all of 2026' }).click();
  await page.locator(row26 + ' button.yessave').click(); // fixw37: the amounts show first
  await page.waitForTimeout(6000);
  const o4 = await page.evaluate(async () => { const o = await SSApp.daySales.taxOwed(); return { left: o.left, backAmt: o.backAmt, lateAmt: o.lateAmt, sales: o.sales, inc: o.inc, paid: o.paid }; });
  ok(o4.backAmt > 0 && o4.lateAmt > 0 && Math.abs(o4.left - (o4.sales + o4.inc - o4.paid + o4.backAmt)) < 0.02, '4. 2025 income tax and sales tax said not paid are in the set-aside (' + JSON.stringify(o4) + ')');
  const pd = await g('main .stpastdue');
  ok(/^Past due: about \$[\d,]+\. File and pay now; penalties grow\. How ›/.test(pd) && !/If these weren't paid/.test(pd), '4. "' + pd.slice(0, 120) + '"');
  await page.locator('main .stpastdue button.howlate').click();
  await page.waitForTimeout(500);
  ok(await page.locator('main .stpastdue details.howpay[open] .latecost').isVisible(), '4. How › opens How to pay with the late fees line');
  await page.evaluate(() => (document.querySelector('main details.stlist').open = true));
  const q4 = await page.locator('main details.stlist tr', { hasText: 'Q4 2025' }).first().innerText().catch(() => '');
  ok(/\d+ months late: file and pay now; penalties grow/.test(flat(q4)), '4. Q4 2025: "' + flat(q4) + '"');
  await shot('taxnum-w32-pastdue', 'main .stpastdue');
  await go('#/loanpack', 8000);
  const miss5 = await g('main .lr-missing');
  ok(!/Back sales tax: \$[\d,.]+ with no payment saved/.test(miss5) && !(await page.locator('main .lr-backst.lr-ask').count()), '5. lender package does not ask about sales tax answered Not paid ("' + miss5.slice(0, 200) + '")');
  const pk5 = await g('main .lr-pack');
  ok(/Sales tax collected, not paid yet \([^)]*Q4 2025[^)]*past due\)/.test(pk5), '5. it is on the balance sheet as owed');

  // ---------- 6. Jan 1 inventory from last year's Dec 31 ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    S.booksLocal = S.booksLocal || { years: {}, assets: [], inv: [] };
    S.booksLocal.years[2025] = Object.assign({}, S.booksLocal.years[2025], { endInv: 32000 });
    if (S.booksLocal.years[2026]) delete S.booksLocal.years[2026].begInv;
    S.booksYear = 2026;
    delete S.booksYearAt;
    SSApp.save(true);
  });
  await go('#/books', 8000);
  const jan = flat(await page.locator('main tr', { hasText: 'Inventory Jan 1' }).first().innerText().catch(() => ''));
  ok(/^Inventory Jan 1 \$32,000\.00 from your Dec 31, 2025 count · Change$/.test(jan), '6. "' + jan + '"');

  // ---------- 7. sales tax Paid: amount and day ----------
  await store({});
  await go('#/money', 8000);
  await page.locator(row26 + ' button', { hasText: /^Some$/ }).click();
  await page.waitForTimeout(300);
  const labs7 = await page.locator(row26 + ' .yrsome > label').evaluateAll(l => l.map(x => x.textContent.replace(/\s+/g, ' ')));
  const i7 = labs7.findIndex(t => /Sales tax Q3 2026/.test(t));
  const box7 = page.locator(row26 + ' .yrsome .stpaidbox');
  ok(!(await box7.first().isVisible()), '7. no amount boxes until Paid');
  await page.locator(row26 + ' .yrsome > label > select').nth(i7).selectOption('paid');
  const vis = page.locator(row26 + ' .yrsome .stpaidbox:visible');
  const pre = await vis.locator('input[type=text]').inputValue().catch(() => '');
  ok((await vis.count()) === 1 && /^3\d{3}(\.\d+)?$/.test(pre), '7. Paid shows the amount, filled with what was collected (' + pre + ')');
  await vis.locator('input[type=text]').fill('3000');
  await vis.locator('input[type=date]').fill('2026-11-01');
  await shot('taxnum-w32-stpaid', row26 + ' .yrsome');
  await page.locator(row26 + ' .yrsome > button', { hasText: 'Save' }).click();
  await page.waitForTimeout(6000);
  const r7 = await page.evaluate(() => SSApp.state().duties.main.stPaid.map(x => x.from + ':' + x.amt + ':' + x.d).join());
  ok(r7 === '2026-07-01:3000:2026-11-01', '7. saved what was typed (' + r7 + ')');
  // empty amount: "amount not entered"
  await store({});
  await go('#/money', 8000);
  await page.locator(row26 + ' button', { hasText: /^Some$/ }).click();
  await page.waitForTimeout(300);
  await page.locator(row26 + ' .yrsome > label > select').nth(i7).selectOption('paid');
  await page.locator(row26 + ' .yrsome .stpaidbox:visible input[type=text]').fill('');
  await page.locator(row26 + ' .yrsome > button', { hasText: 'Save' }).click();
  await page.waitForTimeout(6000);
  const r7b = await page.evaluate(() => SSApp.state().duties.main.stPaid.map(x => x.from + ':' + x.amt).join());
  ok(r7b === '2026-07-01:null', '7. empty saves no amount (' + r7b + ')');

  // ---------- 8. How we got this ----------
  await store({});
  await page.evaluate(() => { SSApp.state().duties.main.yrPaid = { 2025: { a: 'yes', st: [], est: [], no: [] }, 2026: { a: 'yes', st: [], est: [], no: [] } }; SSApp.save(true); });
  await go('#/money', 9000);
  // fixw35: one "How we got this ›" fold under the top figure, with the steps and the taxes in parts
  await page.locator('main .head details.headhow summary').click();
  await page.waitForTimeout(500);
  const hg = await g('main .head details.headhow');
  ok(/= \$[\d,]+ left .* income tax \(.*\) = −?\$[\d,]+: the top figure\./.test(hg) && /still to set aside(, if the periods not answered were paid)?\./.test(hg), '8. "' + hg.slice(0, 260) + '"');
  ok(/#\/money$/.test(page.url()) && (await page.locator('main .head details.headhow').evaluate(d => d.open)), '8. opens under the line (no jump to the questions)');
  await page.locator('main .head details.headhow summary').click();
  ok(!(await page.locator('main .head details.headhow').evaluate(d => d.open)), '8. a second tap folds it');

  ok(!errs.length, 'No page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
