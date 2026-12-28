// Run: node tests/tax-w30-test.js [screenshot folder]
// fixw30 tax (anchor 18). Demo store, Sunday Dec 27, 2026, Wisconsin, a lived store (every day since Jan 2025).
//   1. (a07) "Some" for 2026: each line is Paid / Not paid / Don't know yet (the start). Q3 sales tax Paid, the rest
//      left: they stay not answered (no estNo), and the toast says "Jan 15 stays $X". Then Q1, Q2 estimates Not
//      paid: "This adds $N to Jan 15 (Q1, Q2 marked not paid)", N = the new figure less the old.
//   2. (a06) Today's Needs you line is Money's "Tell us which past taxes you paid (…) ›" sentence (fixw31).
//   3. (a05, a06) No filing schedule picked: "Monthly (our guess)? Yes · Change" by "Still to send" (fixw33: this
//      store's pace is over Wisconsin's monthly line), the sales tax due date says "(guess)"; Yes saves monthly.
//   4. (a05) Recent changes: estimated tax answers changed in place read "Estimated income tax payments recorded:
//      $3,400", not "amounts changed by".
//   5. (a02) Lender package Print with over $1,000 not answered: two buttons, "Answer "Paid these?" first ›" (no
//      print) and "Print anyway". Tax year for 2025 asks "Did you pay sales tax for these quarters? ›".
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
    await page.evaluate(() => document.querySelectorAll('details.safold').forEach(d => (d.open = true))); // fixw38: folded parts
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
  const nextPay = () => page.evaluate(async () => { const d = await SSApp.books.taxDue(); return { amount: d.amount, date: d.date }; });
  const row26 = 'main .catchtop .yrrow[data-y="2026"]';

  // ---------- 1. Some: three choices, Don't know yet stays not answered ----------
  await store({});
  await go('#/money', 8000);
  const p0 = await nextPay();
  await page.locator(row26 + ' button', { hasText: /^Some$/ }).click();
  await page.waitForTimeout(300);
  const sel = page.locator(row26 + ' .yrsome > label > select');
  const labs = await page.locator(row26 + ' .yrsome > label').evaluateAll(l => l.map(x => x.textContent.replace(/\s+/g, ' ')));
  ok((await sel.count()) === 6 && (await sel.evaluateAll(l => l.every(x => x.value === '' && x.options[x.selectedIndex].text === "Don't know yet"))), '1. 6 lines, each starts "Don\'t know yet"');
  ok((await sel.first().evaluate(x => [...x.options].map(o => o.text).join('|'))) === "Don't know yet|Paid|Not paid", '1. three choices');
  const q3 = labs.findIndex(t => /Sales tax Q3 2026/.test(t));
  await sel.nth(q3).selectOption('paid');
  await shot('tax-w30-somelist', row26 + ' .yrsome');
  await page.locator(row26 + ' .yrsome > button', { hasText: 'Save' }).click();
  await page.waitForTimeout(6000);
  const t1 = await g('#toasttray .toast');
  const p1 = await nextPay();
  const day = 'Jan 15';
  const usd = n => '$' + Math.round(n).toLocaleString('en-US');
  ok(p0.amount > 0 && p1.amount === p0.amount, '1. Jan 15 did not move (' + p0.amount + ' -> ' + p1.amount + ')');
  ok(new RegExp('^Saved: Sales tax Q1 2026 not answered · Q2 2026 not answered · Q3 2026 paid · Estimated tax Q1 2026 not answered · Q2 2026 not answered · Q3 2026 not answered\\. ' + day + ' payment stays \\' + usd(p1.amount) + '\\.').test(t1), '1. toast: "' + t1 + '"');
  const s1 = await page.evaluate(() => ({ no: SSApp.state().payroll.estNo.slice(), st: SSApp.state().duties.main.stPaid.map(x => x.from), unk: SSApp.state().duties.main.yrPaid[2026].unk }));
  ok(!s1.no.length && s1.st.join() === '2026-07-01' && s1.unk.join() === '2026-01-01,2026-04-01', '1. saved: Q3 paid; Q1, Q2 sales tax and the estimates not answered (' + JSON.stringify(s1) + ')');
  const un1 = await g('main .setaside .unans');
  ok(/^Tell us which past taxes you paid \(6 sales tax quarters, 7 estimates\)/.test(un1), '1. still in the not answered line: "' + un1 + '"');
  ok(/Did you pay 2026's taxes so far\? 2 sales tax quarters and 3 estimated income tax payments\./.test(await g(row26)), '1. 2026 is still asked for the rest');
  // the estimates Q1, Q2 not paid: Jan 15 grows, and says by how much
  await page.locator(row26 + ' button', { hasText: /^Some$/ }).click();
  await page.waitForTimeout(300);
  const labs2 = await page.locator(row26 + ' .yrsome > label').evaluateAll(l => l.map(x => x.textContent.replace(/\s+/g, ' ')));
  for (const q of ['Q1', 'Q2']) await sel.nth(labs2.findIndex(t => new RegExp('Estimated income tax ' + q + ' 2026').test(t))).selectOption('no');
  await page.locator(row26 + ' .yrsome > button', { hasText: 'Save' }).click();
  await page.waitForTimeout(6000);
  const t2 = await g('#toasttray .toast');
  const p2 = await nextPay();
  ok(p2.amount > p1.amount && t2.includes('This adds ' + usd(p2.amount - p1.amount) + ' to the ' + day + ' payment (Q1, Q2 marked not paid).'), '1. toast: "' + t2 + '" (' + p1.amount + ' -> ' + p2.amount + ')');
  const s2 = await page.evaluate(() => ({ no: SSApp.state().payroll.estNo.slice(), r: SSApp.state().duties.main.yrPaid[2026] }));
  ok(s2.no.join() === '2026-Q1,2026-Q2' && s2.r.st.length === 1 && s2.r.no.length === 2, '1. both answers kept in one record, for Undo/Change (' + JSON.stringify(s2) + ')');
  await shot('tax-w30-some', 'main .catchtop');

  // ---------- 2. Today says Money's sentence ----------
  await store({});
  await go('#/money', 8000);
  const mon = (await g('main .setaside .unans')) || '';
  await go('#/home', 6000);
  const needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t));
  const tl = needs.find(t => /^Tell us which past taxes/.test(t)) || '';
  ok(mon && tl === mon, '2. Today: "' + tl + '" | Money: "' + mon + '"');
  ok(!needs.some(t => /no payment answer for/.test(t)), '2. no second number on Today');

  // ---------- 3. filing schedule: quarterly, our guess ----------
  await store({ freq: null });
  await page.evaluate(() => {
    const d = SSApp.state().duties.main;
    d.yrPaid = { 2025: { a: 'yes', st: [], est: [], no: [] }, 2026: { a: 'yes', st: [], est: [], no: [] } };
    SSApp.save(true);
  });
  await go('#/money', 9000);
  const send = await g('main .head .headsend');
  // fixw33 (a04): at this store's pace Wisconsin has it file monthly (over $1,200 a quarter), so the guess is monthly
  ok(/^Still to send: .*\$[\d,]+ sales tax by Dec 31 \(guess\)/.test(send) && /Do you file sales tax every month\? Yes · No, change/.test(send), '3. "' + send.slice(0, 200) + '"');
  ok(/We guessed monthly: at your pace, about \$[\d,]+ sales tax a quarter; Wisconsin has you file monthly from \$1,201 a quarter\./.test(await g('main .stfreqask')), '3. the filing question says the guess and why');
  await page.locator('main .head .stfreqguess button', { hasText: 'Yes' }).click();
  await page.waitForTimeout(6000);
  const f3 = await page.evaluate(() => SSApp.state().duties.main.a.salesTax);
  const send3 = await g('main .head .headsend');
  ok(f3 === 'month' && !/guess/.test(send3) && /sales tax by Dec 31/.test(send3), '3. Yes saves monthly; no more "(guess)" ("' + send3.slice(0, 120) + '")');

  // ---------- 4. Recent changes ----------
  await page.waitForFunction(() => SSApp.changeWords && SSApp.changeWords.moneyName, null, { timeout: 10000 }).catch(() => {});
  const nm = await page.evaluate(() => {
    const S = SSApp.state(), at = '2026-12-27T19:07:00.000Z';
    S.payroll.est = [{ id: 'a', y: 2026, q: 'Q1', to: 'both', date: '', amt: 1700, before: true, at }, { id: 'b', y: 2026, q: 'Q2', to: 'both', date: '', amt: 1700, before: true, at }];
    SSApp.save(true);
    const W = SSApp.changeWords;
    return [W.moneyName({ tbl: 'app_docs', ref: 'payroll', op: 'update', at: '2026-12-27T21:50:00.000Z', n_before: 3, n_after: 3, amt_before: 0, amt_after: 3400 }),
      W.moneyName({ tbl: 'app_docs', ref: 'payroll', op: 'update', at: '2026-12-27T21:50:00.000Z', n_before: 3, n_after: 3, amt_before: 0, amt_after: 900 })].join(' | ');
  });
  ok(nm === 'Estimated income tax payments recorded: $3,400 (before the app) | ', '4. "' + nm + '"');

  // ---------- 5. lender package and Tax year ----------
  await store({});
  await go('#/money', 8000);
  await go('#/loanpack', 6000);
  await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; window.confirm = () => true; });
  await page.locator('button:has-text("Print or save as PDF")').click();
  await page.waitForTimeout(400);
  const ask5 = await g('main .lr-ncask');
  // fixw34 (a02): the answer buttons for each period come up under Print; "Print now" prints with them off the sheet
  const amt5 = +((ask5.match(/\$([\d,]+) of tax is not answered/) || ['', '0'])[1].replace(/,/g, ''));
  ok(/^Paid, still owed, or don't know\? \$[\d,]+ of tax is not answered yet\./.test(ask5) && /Print now$/.test(ask5) && amt5 > 1000 && (await page.locator('main .lr-ncask .lr-answer li.lr-ask').count()) >= 1 && (await page.evaluate(() => window.__printed)) === 0, '5. "' + ask5.slice(0, 200) + '"');
  await shot('tax-w30-print', 'main .lr-ncask');
  await page.locator('main .lr-ncask button', { hasText: 'Print now' }).click();
  await page.waitForTimeout(300);
  ok((await page.evaluate(() => window.__printed)) === 1, '5. "Print now" prints');
  await page.evaluate(() => { SSApp.state().booksYear = 2025; delete SSApp.state().booksYearAt; SSApp.save(true); });
  await go('#/books', 8000);
  const lk = page.locator('main #salesbymonth .bkstask a');
  ok((await lk.count()) === 1 && (await lk.innerText()) === 'Did you pay sales tax for these quarters? ›' && (await lk.getAttribute('href')) === '#/money/stbefore', '5. Tax year 2025: the question link');
  await page.evaluate(() => { SSApp.state().duties.main.yrPaid = { 2025: { a: 'yes', st: [], est: [], no: [] } }; SSApp.save(true); });
  await go('#/books', 8000);
  ok(!(await page.locator('main #salesbymonth .bkstask').count()), '5. answered: no link');

  ok(!errs.length, 'No page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
