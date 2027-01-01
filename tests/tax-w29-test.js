// Run: node tests/tax-w29-test.js [screenshot folder]
// fixw29 tax (anchor 17): undo the round-28 scare without hiding anything. Demo store, Sunday Dec 27, 2026, Wisconsin.
//   1. A lived store (every day since Jan 2025 in the app, nothing answered): ONE question at the top of Money, per
//      year, "Were your past taxes filed and paid?" with "Yes, all of 2025" / "Some" / "Not yet". No "overdue".
//   2. The set-aside is what is surely owed; "Tell us which past taxes you paid (…) ›" is a visible line under
//      it and in the headline, never folded.
//   3. "Yes, all of 2025" settles 2025 sales tax too (filed and settled), and Undo takes it back.
//   4. "Some" starts unanswered and says back exactly what it saved: "Q2, Q3 2025 marked paid; Q1, Q4 not paid."
//   5. "Yes, all of 2026": paid with no amount ("marked paid (amount not entered)"), and the set-aside drops to the
//      quarter still to come.
//   6. "Not yet" then "I filed and paid all of these on time": no invented amounts or days. "late" once the filing
//      schedule is picked; "past the usual due date?" and "?" before.
//   7. A new store with 2025 typed on Tax year (a02): 2025 is shown as not answered, not left out.
//   8. Estimated payments $2 under their share: no "is short", no "for earlier ones".
//   9. Weekly summary: a capped income tax line says what it is.
//  10. First-year store: the safe harbor fold, and one clear Needs you line about the supplier bill.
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
  const owed = () =>
    page.evaluate(async () => {
      const x = await SSApp.daySales.taxOwed();
      return { left: x.left, lo: x.lo, hi: x.hi, asks: x.asks, inc: x.inc, paid: x.paid, sales: x.sales };
    });


  const g = async s => flat(await page.locator(s).first().innerText().catch(() => ''));
  const lived = { estNo: [] };

  // ---------- 1, 2. the lived store, nothing answered ----------
  await store({});
  await go('#/money', 8000);
  const o1 = await owed();
  const card = await g('main .catchtop');
  const order = await page.evaluate(() => {
    const t = document.querySelector('main .catchtop'),
      m = document.querySelector('main .thismonth');
    return !!t && !t.hidden && !!(t.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  ok(
    order && /^Were your past taxes filed and paid\?/.test(card) && /Did you file and pay 2025's taxes\? 4 sales tax quarters and 4 estimated income tax payments\. Yes, all of 2025 Some Not yet/.test(card) && /Did you pay 2026's taxes so far\? 3 sales tax quarters and 3 estimated income tax payments\. Yes, all of 2026 Some Not yet/.test(card),
    '1. one question per year at the top of Money: "' + card.slice(0, 260) + '"',
  );
  ok(!/overdue/i.test(await g('main')), '1. no "overdue" anywhere on Money');
  ok((await page.locator('main .sttop').getAttribute('hidden')) !== null && !(await g('main .sttop')), '1. no "Sales tax to pay: Q3 2026" card while 2026 is not answered');
  const sa = await g('main .setaside');
  const lead = (sa.match(/Set aside for tax: about \$([\d,]+\.\d\d)/) || [])[1];
  // fixw37 (a03): plus the employer payroll taxes on pay so far
  const pt1 = await page.evaluate(() => SSApp.daySales.payTaxNow().amt);
  ok(lead && Math.abs(+lead.replace(/,/g, '') - o1.left - pt1) < 0.005 && o1.left < 8000, '2. the set-aside is what is surely owed ($' + lead + ', left ' + o1.left + ')');
  const un = await g('main .setaside .unans');
  ok(/^Tell us which past taxes you paid \(7 sales tax quarters, 7 estimates\) ›$/.test(un), '2. the not answered line: "' + un + '"');
  // fixw31: the "up to" amount is only in the past-taxes card, small
  // fixw33: before a Not yet / Some answer the card counts the periods instead of the worst case
  ok(/^14 periods not answered yet\.$/.test(await g('main .catchtop .unupto')), '2. a calm count before any answer ("' + (await g('main .catchtop .unupto')) + '")');
  ok(await page.locator('main .setaside .unans').first().isVisible() && !(await page.evaluate(() => !!document.querySelector('main .setaside .unans').closest('details'))), '2. visible, not in a fold');
  const head = await g('main .head .headline');
  ok(/Tell us which past taxes you paid \(/.test(head) && !/answer \d questions? to see/.test(head), '2. the headline shows it too: "' + head.slice(0, 260) + '"');
  await shot('tax-w29-ask', 'main .catchtop');
  await shot('tax-w29-setaside', 'main .setaside');

  // ---------- 3. Yes, all of 2025: filed and settled, sales tax too; Undo ----------
  await page.locator('main .catchtop button', { hasText: 'Yes, all of 2025' }).click();
  await page.waitForTimeout(5000);
  const f25 = await page.evaluate(() => (SSApp.state().duties.main.filed || {})[2025]);
  const rows = async () =>
    page.locator('main .stlist tbody tr').evaluateAll(l => l.map(tr => [...tr.cells].map(c => c.textContent.replace(/\s+/g, ' ').trim()).join(' ')));
  let r3 = await rows();
  ok(f25 && f25.settled && r3.filter(r => /2025/.test(r.split(' ')[1] || '') && /Settled with 2025 \(you said so\)/.test(r)).length === 4, '3. 2025 filed and settled, its 4 quarters settled (' + r3.slice(0, 4).join(' | ') + ')');
  const card3 = await g('main .catchtop');
  ok(!/2025's taxes/.test(card3) && /2026's taxes/.test(card3), '3. only 2026 is still asked');
  ok(/You said for 2025: all of 2025 filed and paid/.test(await g('main .setaside .yrsaid')), '3. the answer is said back, with Change');
  await page.locator('#toasttray button', { hasText: 'Undo' }).click();
  await page.waitForTimeout(5000);
  ok(!(await page.evaluate(() => (SSApp.state().duties.main.filed || {})[2025])) && /2025's taxes/.test(await g('main .catchtop')), '3. Undo asks 2025 again');

  // ---------- 4. Some: unticked, and says back exactly ----------
  await page.locator('main .catchtop .yrrow[data-y="2025"] button', { hasText: /^Some$/ }).click();
  await page.waitForTimeout(300);
  // fixw30 (a07): each line is Paid / Not paid / Don't know yet (the start); here every line gets an answer
  const bx = page.locator('main .catchtop .yrrow[data-y="2025"] .yrsome > label > select');
  ok((await bx.count()) === 8 && (await bx.evaluateAll(l => l.every(x => x.value === ''))), '4. Some lists 8 lines, none answered');
  for (let i = 0; i < 8; i++) await bx.nth(i).selectOption([1, 2, 5].includes(i) ? 'paid' : 'no');
  await page.evaluate(() => SSApp.route());
  await page.waitForTimeout(6000);
  const kept = await page.locator('main .catchtop .yrrow[data-y="2025"] .yrsome > label > select').evaluateAll(l => l.map(x => x.value === 'paid'));
  ok(kept.join() === 'false,true,true,false,false,true,false,false', '4. picks kept across a redraw (' + kept + ')');
  await page.locator('main .catchtop .yrrow[data-y="2025"] .yrsome > button', { hasText: 'Save' }).click();
  await page.waitForTimeout(5000);
  const said = await g('main .setaside .yrsaid');
  ok(/You said for 2025: Sales tax: Q2, Q3 2025 marked paid; Q1, Q4 not paid\. Estimated tax: Q2 2025 marked paid; Q1, Q3, Q4 not paid\./.test(said), '4. said back exactly: "' + said + '"');
  const toast = await g('#toasttray .toast');
  // fixw39 (a07): the toast names every period's new state in one line
  ok(/Saved: Sales tax Q1 2025 not paid · Q2 2025 paid · Q3 2025 paid · Q4 2025 not paid · Estimated tax Q1 2025 not paid · Q2 2025 paid · Q3 2025 not paid · Q4 2025 not paid\./.test(toast), '4. the toast says it too: "' + toast + '"');
  r3 = await rows();
  const q2 = r3.find(r => /^Q2 2025/.test(r)) || '',
    q1 = r3.find(r => /^Q1 2025/.test(r)) || '';
  // fixw32 (a07): Paid in "Some" saves the amount shown (the tax collected, unless changed)
  ok(/Paid \$2,691\.78 \(day not given\)/.test(q2) && /Not paid/.test(q1) && /late/.test(q1), '4. rows: "' + q2 + '" | "' + q1 + '"');
  const rec4 = await page.evaluate(() => ({ st: SSApp.state().duties.main.stPaid.map(x => x.from + ':' + x.amt + ':' + x.d), no: SSApp.state().payroll.estNo }));
  ok(rec4.st.join() === '2025-04-01:2691.78:,2025-07-01:3095.31:' && rec4.no.join() === '2025-Q1,2025-Q3,2025-Q4', '4. saved: amounts shown, unticked estimates not paid (' + JSON.stringify(rec4) + ')');

  // ---------- 5. Yes, all of 2026: no amount; the set-aside is the quarter still to come ----------
  await page.locator('main .catchtop button', { hasText: 'Yes, all of 2026' }).click();
  // fixw37 (a05): the amounts it will record show first, in boxes; Save keeps what they say (typed, never assumed)
  // fixw39 (a05): the boxes start empty; here the owner types what was sent
  const yi = page.locator('main .catchtop label.yesamt input');
  for (let i = 0; i < (await yi.count()); i++) await yi.nth(i).fill('1900');
  await page.locator('main .catchtop button.yessave').click();
  await page.waitForTimeout(6000);
  const o5 = await owed();
  const est5 = await page.evaluate(() => SSApp.state().payroll.est.filter(x => x.y === 2026).map(x => x.q + ':' + (x.amt > 0) + ':' + !!x.noAmt));
  ok(est5.join() === 'Q1:true:false,Q2:true:false,Q3:true:false', '5. estimates saved paid at the amounts shown (' + est5 + ')');
  const tb = await g('main .taxblock');
  ok(!/assumed \$/.test(tb), '5. the estimated tax table has no assumed amounts ("' + tb.slice(0, 200) + '")');
  ok(!(await page.locator('main .setaside .unans').count()) && await page.locator('main .catchtop').isHidden(), '5. nothing left to answer: no question, no line');
  ok(o5.left > 0 && o5.hi - o5.left < 1 && o5.left > o1.left, '5. one figure now: 2025 said not paid counts, nothing is "up to" (' + o5.left + ', hi ' + o5.hi + ')');
  const r5 = (await rows()).find(r => /^Q3 2026/.test(r)) || '';
  ok(/Marked paid \(amount not entered\)/.test(r5), '5. "' + r5 + '"');

  // ---------- 6. Not yet, then the one-tap "all on time": no invented amounts ----------
  await store({});
  await go('#/money', 8000);
  for (const y of ['2025', '2026']) {
    await page.locator('main .catchtop .yrrow[data-y="' + y + '"] button', { hasText: 'Not yet' }).click();
    await page.waitForTimeout(5000);
  }
  const o6 = await owed();
  ok(o6.left > 25000 && !(await page.locator('main .setaside .unans').count()), '6. Not yet: they count as owed (' + o6.left + ')');
  r3 = await rows();
  ok(r3.filter(r => /Not paid I paid/.test(r) && / late[ :]/.test(r + ' ')).length === 7, '6. "late" plainly once the schedule is picked (' + r3[0] + ')');
  ok(/Sales tax to pay/.test(await g('main .sttop')) && /Q3 2026 .* late/.test(await g('main .sttop')), '6. Q3 2026 is the card to pay');
  await page.evaluate(() => (document.querySelector('main details.stlist').open = true));
  await page.locator('main .stallok button').click();
  await page.waitForTimeout(5000);
  const rec6 = await page.evaluate(() => SSApp.state().duties.main.stPaid.map(x => x.amt + ':' + x.d));
  ok(rec6.length === 7 && rec6.every(x => x === 'null:'), '6. all on time: no amounts, no days (' + rec6.slice(0, 2) + ')');
  const all6 = await rows(),
    r6 = all6.find(r => /^Q3 2025/.test(r)) || all6.join(' | ');
  ok(/Marked paid \(amount not entered\)/.test(r6) && !/\$3,095\.31 on/.test(r6), '6. "' + r6 + '"');
  // no schedule picked: past the usual due date? and the quarterly date marked "(guess)" (fixw30, a05/a06)
  await store({ freq: null });
  await go('#/money', 8000);
  await page.locator('main .catchtop .yrrow[data-y="2026"] button', { hasText: 'Not yet' }).click();
  await page.waitForTimeout(5000);
  // fixw33 (a04): at this store's pace the guess is monthly (Wisconsin's line), so June 2026 is the row due Jul 31
  const r7 = (await rows()).find(r => /^June 2026/.test(r)) || '';
  // fixw32 (a02): answered Not yet and months gone by: plainly late, even with the date a guess
  ok(/^June 2026 \$[\d,.]+ Jul 31, 2026 \(guess\) \d+ months late: file and pay now; penalties grow Not paid/.test(r7), '6. no schedule: "' + r7 + '"');

  // ---------- 7. a new store with 2025 typed on Tax year (a02) ----------
  await page.evaluate(async () => {
    const S = SSApp.state();
    S.site = 'main';
    await SSApp.facts.set('business.year_started', 2025);
    S.tax = Object.assign({}, S.tax, { filed: {}, opened: '2025-06-01' });
    S.cashflow.main = Object.assign({}, S.cashflow.main, { days: {} });
    const d = S.cashflow.main.days;
    for (let i = 1; i <= 26; i++) d['2026-12-' + String(i).padStart(2, '0')] = { total: 1055, tax: 55, cash: 300, card: 755 };
    S.exp = (S.exp || []).filter(e => e.site !== 'main');
    S.duties = { main: { a: { salesTax: 'quarter' }, stPaid: [] } };
    S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
    SSApp.save(true);
    const Y = await SSApp.books.DB.year(2025);
    Y.salesTypedBy = { main: { '2025-06': 22000, '2025-07': 23000, '2025-08': 22500, '2025-09': 21000, '2025-10': 22000, '2025-11': 26000, '2025-12': 35000 } };
    Y.stockTypedBy = { main: { '2025-06': 9000, '2025-07': 9000, '2025-08': 9000, '2025-09': 9000, '2025-10': 9000, '2025-11': 9000, '2025-12': 9000 } };
    delete Y.taxTypedBy;
    await SSApp.books.DB.saveYear(2025, Y);
    for (const y of [2026]) {
      const Z = await SSApp.books.DB.year(y);
      Z.salesTypedBy = {};
      delete Z.salesTyped;
      delete Z.stockTypedBy;
      await SSApp.books.DB.saveYear(y, Z);
    }
  });
  await go('#/money', 8000);
  const o7 = await owed();
  const un7 = await g('main .setaside .unans');
  ok(/^Tell us which past taxes you paid \(\d sales tax quarters?, \d estimates?\)/.test(un7) && o7.hi - o7.left > 1000, '7. typed 2025 is shown, not left out: "' + un7 + '"');
  ok(/2025's taxes/.test(await g('main .catchtop')), '7. and asked at the top');
  await shot('tax-w29-new2025', 'main .setaside');

  // ---------- 8. paid $2 under each share: about even ----------
  await store({ settle: true });
  const sh = await page.evaluate(async () => (await SSApp.books.taxDue()).quarters.map(x => x.suggest));
  await page.evaluate(sh => {
    const S = SSApp.state();
    S.payroll.est = [1, 2, 3].map(q => ({ id: 'e' + q, y: 2026, q: 'Q' + q, amt: sh[q - 1] - 2, to: 'both', date: '2026-0' + (q + 3) + '-10' }));
    const d = S.duties.main;
    d.stPaid = ['2026-01-01', '2026-04-01', '2026-07-01'].map((f, i) => ({ id: 'p' + i, from: f, to: ['2026-04-01', '2026-07-01', '2026-10-01'][i], d: '2026-10-20', amt: 1 }));
    SSApp.save(true);
  }, sh);
  await go('#/money', 8000);
  const m8 = await g('main');
  ok(!/is short/.test(m8) && !/for earlier ones/.test(m8), '8. no "short $2", no "for earlier ones" on Money');
  await go('#/home', 8000);
  ok(!/for earlier ones|is short/.test(await g('main')), '8. nor on Today');

  // ---------- 9. Weekly: the capped line says what it is ----------
  const o9 = await owed();
  await page.evaluate(left => {
    const S = SSApp.state();
    S.payroll.est.push({ id: 'big', y: 2026, q: 'Q4', amt: Math.max(0, left - 100), to: 'both', date: '2026-12-20' });
    SSApp.save(true);
  }, o9.inc - o9.paid);
  await go('#/week/2026-12-20', 7000);
  const wk = await g('main .weektax');
  const inc9 = +(wk.match(/\+ \$([\d,]+\.\d\d) income tax/) || wk.match(/about \$([\d,]+\.\d\d) income tax/) || ['', '0'])[1].replace(/,/g, '');
  ok(inc9 > 0 && inc9 <= 101 && /all that 2026 income tax still needs, from Money/.test(wk) && !/% of this week/.test(wk), '9. "' + wk + '"');

  // ---------- 10. first-year store, one day of sales ----------
  await page.evaluate(async () => {
    const S = SSApp.state();
    await SSApp.facts.set('business.year_started', 2026);
    S.tax = Object.assign({}, S.tax, { filed: {}, opened: '2026-12-26' });
    S.cashflow.main = Object.assign({}, S.cashflow.main, { days: { '2026-12-26': { total: 4220, tax: 220, cash: 900, card: 3320 } }, accounts: [{ id: 'lk', kind: 'vendor', name: 'Lakeside', balance: 640 }] });
    S.exp = (S.exp || []).filter(e => e.site !== 'main');
    S.duties = { main: { a: { salesTax: 'quarter' }, stPaid: [] } };
    S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
    SSApp.save(true);
    for (const y of [2025, 2026]) {
      const Z = await SSApp.books.DB.year(y);
      Z.salesTypedBy = {};
      delete Z.salesTyped;
      delete Z.stockTypedBy;
      await SSApp.books.DB.saveYear(y, Z);
    }
  });
  await go('#/money', 8000);
  const fy = page.locator('main .setaside details.firstyr');
  ok((await fy.count()) === 1 && !(await fy.evaluate(d => d.open)) && /^First year\? You may not owe an estimated payment if you owed no income tax last year \(IRS safe harbor\) ›$/.test(flat(await fy.locator('summary').innerText())), '10. the safe harbor line, folded');
  ok((await fy.locator('a[href="https://www.irs.gov/forms-pubs/about-form-1040-es"]').count()) === 1, '10. with the IRS Form 1040-ES source');
  ok(/Put aside \$[\d,]+ for income tax/.test(await g('main .setaside')), '10. the set-aside stays');
  await go('#/home', 9000);
  const need = await page.evaluate(() => [...document.querySelectorAll('main a')].map(a => a.textContent.replace(/\s+/g, ' ').trim()).find(t => /Lakeside|supplier bill/.test(t)) || '');
  ok(/^Income tax estimate firms up when you mark the Lakeside bill paid\. Next estimated tax is due Jan 15, 2027\./.test(need) && !/Can't tell yet/.test(need), '10. Needs you: "' + need + '"');

  ok(!errs.length, 'No page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
