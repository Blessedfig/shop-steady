// Run: node tests/taxpaid-w35-test.js [screenshot folder]
// fixw35 tax answers owners can trust (anchor 23). Demo store, Sunday Dec 27, 2026, Wisconsin, a lived store.
//   1. (a06) "Yes, all of 2026" with no amounts, then one more day of sales: no quarter is "short", no "Late fees?",
//      no "$X for earlier ones"; the Jan 15 figure is that payment's own share, on Money, the table and Today.
//   2. (a06) After "Yes, all of 2025" the card waits ("Adding up…", buttons off), then "Yes, all of 2026" saves too.
//   3. (a06) The assumed amount names both parts, IRS + WI, the same shares as the estimate.
//   4. (a02, a05, a06, a07) Rows not answered say "Not recorded yet: did you pay this? Paid · Not paid", never past
//      due; Not paid makes it past due. Tax year 2025: "filed and settled" comes before the table.
//   5. (a05, a06) "December's sales tax so far: $X (due Feb 1, guess)"; "Do you file sales tax every month? Yes · No,
//      change" with no stray " · .".
//   6. (a07) Quarterly picked at a monthly pace: "At your sales, Wisconsin usually wants monthly. Check your permit letter."
//   7. (a04) Can I pay my bills? names the sales tax parts: "$X so far + about $Y expected by Dec 31".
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
  const row26 = 'main .catchtop .yrrow[data-y="2026"]';
  const row25 = 'main .catchtop .yrrow[data-y="2025"]';
  const due = () =>
    page.evaluate(async () => {
      const d = await SSApp.books.taxDue();
      return { amount: d.amount, qAmt: d.qAmt, paid: d.paid, assumed: d.assumed, short: d.short.length, text: d.text };
    });
  const usd = n => '$' + Math.round(n).toLocaleString('en-US');

  // ---------- 1, 3. Yes, all of 2026, then one more day of sales ----------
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
  const d0 = await due();
  await page.evaluate(() => { SSApp.state().cashflow.main.days['2026-12-27'] = { total: 610.4, cash: 210.4, card: 400, refunds: 0, tax: 33.57 }; SSApp.save(true); });
  await go('#/money', 9000);
  const d1 = await due();
  ok(d1.paid === d0.paid && d1.assumed === d0.assumed, '1. assumed stays frozen (' + d0.paid + ' -> ' + d1.paid + ')');
  ok(d1.short === 0 && d1.amount === d1.qAmt && d1.amount > d0.amount && !/earlier ones/.test(d1.text), '1. never short; Jan 15 is its own share: ' + d0.amount + ' -> ' + d1.amount + ' "' + d1.text + '"');
  const tb1 = await g('main .taxblock');
  ok(!/is short|Late fees\?/.test(tb1), '1. no "short" or "Late fees?" in the tax block');
  const owed1 = await page.evaluate(() => [...document.querySelectorAll('main .taxblock .esttable tbody tr')].map(r => r.lastElementChild.textContent));
  ok(owed1.slice(0, 3).every(t => t === '$0') && owed1[3] === usd(d1.amount), '1. Still owed: ' + JSON.stringify(owed1));
  const o1 = await page.evaluate(async () => { const o = await SSApp.daySales.taxOwed(); return { inc: o.inc, paid: o.paid }; });
  ok(Math.abs(o1.inc - o1.paid - d1.amount) <= 1, '1. set-aside income tax left = the Jan 15 figure (' + (o1.inc - o1.paid).toFixed(2) + ' vs ' + d1.amount + ')');
  const cells = await page.locator('main .taxblock td.noamt').allInnerTexts();
  const m3 = flat(cells[0]).match(/^assumed \$([\d,]+): IRS \$([\d,]+) \+ WI \$([\d,]+) \(you didn't type the amount\)/);
  const n3 = m3 ? m3.slice(1).map(x => +x.replace(/,/g, '')) : [];
  ok(m3 && Math.abs(n3[1] + n3[2] - n3[0]) <= 1 && n3[2] > 0, '3. "' + flat(cells[0]) + '"');
  await shot('taxpaid-w35-assumed', 'main .taxblock');
  await go('#/home', 8000);
  const inc1 = (await page.evaluate(() => SSAreas.needsList().map(x => x.t))).find(t => /Income tax estimate/.test(t)) || '';
  ok(inc1.includes(usd(d1.amount) + ' by Jan 15') && !/earlier ones/.test(inc1), '1. Today: "' + inc1 + '"');

  // ---------- 2. a second year answered while the first adds up ----------
  await store({});
  await go('#/money', 8000);
  await page.evaluate(() => {
    window.__busy = [];
    new MutationObserver(() => {
      const b = document.querySelector('main .catchtop .yrbusy');
      if (b && !window.__busy.length)
        window.__busy.push(b.textContent + '|' + [...b.parentNode.querySelectorAll('button')].every(x => x.disabled));
    }).observe(document.querySelector('main'), { childList: true, subtree: true });
  });
  await page.locator(row25 + ' button', { hasText: 'Yes, all of 2025' }).click();
  await page.waitForTimeout(300);
  const busy = await page.evaluate(() => window.__busy[0] || '');
  ok(busy === 'Saved. Adding up… one moment.|true', '2. the card waits and says so: "' + busy + '"');
  await page.locator(row26 + ' button', { hasText: 'Yes, all of 2026' }).click({ timeout: 15000 });
  await page.locator(row26 + ' button.yessave').click({ timeout: 5000 }); // fixw37: the amounts show first
  await page.waitForTimeout(6000);
  const ys2 = await page.evaluate(() => Object.keys(SSApp.state().duties.main.yrPaid || {}).join());
  ok(ys2 === '2025,2026', '2. both answers saved (' + ys2 + ')');

  // ---------- 4. not answered rows are asked, not called late ----------
  await store({});
  await page.evaluate(() => { SSApp.state().duties.main.yrPaid = { 2025: { a: 'yes', st: [], est: [], no: [] } }; SSApp.save(true); });
  await go('#/money', 9000);
  const rows4 = await page.locator('main .taxblock .esttable tbody tr').allInnerTexts();
  ok(rows4.length === 4 && rows4.slice(0, 3).every(t => /Not recorded yet: did you pay this\? Paid · Not paid/.test(flat(t)) && !/Past due|penalt/.test(t)), '4. rows asked: ' + JSON.stringify(rows4.map(flat).slice(0, 1)));
  await shot('taxpaid-w35-ask', 'main .taxblock');
  await page.locator('main .taxblock .esttable tr[data-q="2026-Q1"] .rowask button', { hasText: 'Not paid' }).click();
  await page.waitForTimeout(7000);
  const no4 = await page.evaluate(() => SSApp.state().payroll.estNo.join());
  const r4 = flat(await page.locator('main .taxblock .esttable tr[data-q="2026-Q1"]').innerText().catch(() => ''));
  ok(no4 === '2026-Q1' && /Past due since Apr 15, 2026: pay now; penalties grow monthly/.test(r4), '4. Not paid -> past due (' + no4 + ', "' + r4 + '")');
  await page.locator('main .taxblock .esttable tr[data-q="2026-Q2"] .rowask button', { hasText: /^Paid$/ }).click();
  // fixw37 (a02): Paid opens the day and amount, filled in
  await page.locator('main .taxblock .esttable tr[data-q="2026-Q2"] .rowpaid button', { hasText: 'Save' }).click();
  await page.waitForTimeout(7000);
  const q2 = await page.evaluate(() => SSApp.state().payroll.est.filter(r => r.y === 2026).map(r => r.q + ':' + (r.noAmt ? 'na' : r.amt > 0 ? 'amt' : r.amt)).join());
  ok(q2 === 'Q2:amt', '4. Paid saves the amount and day shown (' + q2 + ')');
  // Tax year 2025, nothing answered: "filed and settled" first, rows not called late (fixw36: each row asks Paid · Not paid)
  await store({});
  await page.evaluate(() => { const S = SSApp.state(); S.booksYear = 2025; delete S.booksYearAt; SSApp.save(true); });
  await go('#/books', 9000);
  const ty = await page.evaluate(() => {
    // fixw37 (a02): "filed and settled" moved to its own line under the rows
    const t = document.querySelector('main .esttable'), n = document.querySelector('main .settleline .settleyr');
    return { before: !!(t && n && t.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING), rows: t ? [...t.querySelectorAll('tbody tr')].map(r => r.innerText.replace(/\s+/g, ' ')) : [] };
  });
  ok(ty.before && ty.rows.length && ty.rows.every(t => /Not recorded yet: did you pay this\? Paid · Not paid/.test(t) && !/Past due|penalt/.test(t)), '4. Tax year 2025: ' + JSON.stringify(ty).slice(0, 220));

  // ---------- 5. Still to send words ----------
  await store({ freq: null });
  await page.evaluate(() => { SSApp.state().duties.main.yrPaid = { 2025: { a: 'yes', st: [], est: [], no: [] }, 2026: { a: 'yes', st: [], est: [], no: [] } }; SSApp.save(true); });
  await go('#/money', 9000);
  const send5 = await g('main .head .headsend');
  ok(/December's sales tax so far: \$[\d,]+ \(due Feb 1, guess\)/.test(send5) && !/building/.test(send5), '5. "' + send5.slice(0, 240) + '"');
  ok(/Do you file sales tax every month\? Yes · No, change( |$)/.test(send5) && !/ · \.|our guess/.test(send5), '5. the question reads whole');
  await shot('taxpaid-w35-send', 'main .head');

  // ---------- 6. quarterly picked at a monthly pace ----------
  await store({ freq: 'quarter' });
  await go('#/money', 9000);
  const w6 = await g('main .stfreqwarn');
  ok(w6 === 'At your sales, Wisconsin usually wants monthly. Check your permit letter.', '6. "' + w6 + '"');
  await store({ freq: 'month' });
  await go('#/money', 9000);
  ok(!(await page.locator('main .stfreqwarn').count()), '6. not shown when monthly is picked');

  // ---------- 7. Can I pay my bills? says the parts ----------
  await store({ freq: 'month' });
  await page.evaluate(() => {
    const S = SSApp.state();
    S.cashflow.main = Object.assign(S.cashflow.main || {}, { bank: 5000, bankAt: '2026-12-27' });
    SSApp.save(true);
  });
  await go('#/cashflow', 6000);
  const big = await page.locator('main .cfevents li').allInnerTexts();
  const dec = flat(big.find(t => /Sales tax, December 2026/.test(t)) || '');
  ok(/^Feb 1, 2027 · Sales tax, December 2026 \(\$[\d,]+ so far \+ about \$[\d,]+ expected by Dec 31\)/.test(dec), '7. "' + dec + '"');

  ok(!errs.length, 'No page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
