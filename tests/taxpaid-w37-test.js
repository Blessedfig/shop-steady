// Run: node tests/taxpaid-w37-test.js [screenshot folder]
// fixw37 tax answers that never invent amounts (anchor 25: a02, a05, a06). Demo store, Monday Dec 28, 2026, Wisconsin,
// a lived store (books-seed.js), quarterly, nothing paid.
//   1. (a05) "Yes, all of 2026" shows a box per estimate first (fixw39: empty); Save keeps what the boxes say (typed
//      amounts; empty = amount not entered). A payment gone by keeps its estimate after more sales (frozen), and stays $0 owed.
//   2. (a02) No sales this year, past taxes not answered: "Possibly still owed: $X (not answered yet). Tell us what you
//      paid ›", never "unknown until sales are in".
//   3. (a02) Paid on one estimated tax row opens the day and amount, filled in; Save keeps them.
//   4. (a02) Tax year 2025: "filed and settled" is its own quiet line under the rows, and asks in the page first.
//   5. (a05) No Dec 31 stock count: "Our income tax estimate is probably too LOW…" and "(may be low)" on the income tax.
//   6. (a06) Money's top figure never shows one number and then another while it adds up.
//   7. (a06) "Put aside $X for income tax for December so far", never "tonight".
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
const flat = s =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .trim();

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    const fl = path.join(ROOT, f);
    if (!fs.existsSync(fl)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({
      status: 200,
      body: fs.readFileSync(fl),
      contentType: types[path.extname(fl)] || 'application/octet-stream',
    });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const dialogs = [];
  page.on('dialog', d => (dialogs.push(d.message()), d.accept()));
  await page.clock.install({ time: new Date('2026-12-28T15:00:00') });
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
    await page.waitForTimeout(wait == null ? 6000 : wait);
  };
  const shot = async (n, sel) => {
    if (OUT)
      await page
        .locator(sel)
        .first()
        .screenshot({ path: path.join(OUT, n + '.png') })
        .catch(() => {});
  };
  const seed = M.make('2026-12-28');
  const store = (o = {}) =>
    page.evaluate(
      async ([m, o]) => {
        const S = SSApp.state();
        S.site = 'main';
        S.tier = 'owner';
        if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
        await SSApp.facts.set('business.state', 'wisconsin');
        await SSApp.facts.set('business.year_started', 2017);
        S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
        const days = JSON.parse(JSON.stringify(m.days));
        if (o.no2026) Object.keys(days).forEach(d => d >= '2026' && delete days[d]);
        S.cashflow = S.cashflow || {};
        S.cashflow.main = Object.assign({}, S.cashflow.main, { days });
        S.exp = (S.exp || [])
          .filter(e => e.site !== 'main')
          .concat(m.exp.filter(e => !(o.no2026 && e.date >= '2026')).map((e, i) => Object.assign({ id: 'e' + i }, e)));
        S.duties = { main: { a: { salesTax: 'quarter' }, stPaid: [] } };
        if (o.yr) S.duties.main.yrPaid = o.yr;
        S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
        S.tax = Object.assign({}, S.tax, { filed: {} });
        delete S.tax.opened;
        if (SSApp.setStoreTax) SSApp.setStoreTax(5.5, 'main');
        SSApp.save(true);
        try {
          sessionStorage.removeItem('ss-st-ticks');
          sessionStorage.removeItem('ss-est-before');
        } catch (e) {}
      },
      [seed, o],
    );
  const g = async s =>
    flat(
      await page
        .locator(s)
        .first()
        .innerText()
        .catch(() => ''),
    );
  const yes25 = { 2025: { a: 'yes', st: [], est: [], no: [] } };
  const row26 = 'main .catchtop .yrrow[data-y="2026"]';

  // ---------- 6. the top figure waits for the tax ----------
  await store({ yr: yes25 });
  await page.reload();
  await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => {
    window.__big = [];
    new MutationObserver(() => {
      const t = (document.querySelector('main .head .headline .bignum') || {}).textContent;
      if (t && window.__big[window.__big.length - 1] !== t) window.__big.push(t);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await go('#/money', 10000);
  const bigs = await page.evaluate(() => window.__big.slice());
  const nums = [...new Set(bigs.filter(t => /\d/.test(t)))];
  ok(nums.length === 1, '6. one figure once it is in: ' + JSON.stringify(bigs));

  // ---------- 1. Yes, all of 2026 shows the amounts first ----------
  await page.waitForSelector(row26 + ' button', { timeout: 15000 }).catch(() => {});
  await page.locator(row26 + ' button', { hasText: 'Yes, all of 2026' }).click();
  await page.waitForTimeout(500);
  const est0 = await page.evaluate(() => SSApp.state().payroll.est.length);
  const rows1 = await page.locator(row26 + ' label.yesamt').allInnerTexts();
  const vals1 = await page.locator(row26 + ' label.yesamt input').evaluateAll(l => l.map(i => i.value));
  ok(
    // fixw39 (a05, a06): the boxes start empty (never today's figure as a payment)
    est0 === 0 && rows1.length === 3 && /^Apr 15: \$$/.test(flat(rows1[0])) && vals1.every(v => v === ''),
    '1. the amounts show before anything is saved: ' + JSON.stringify(rows1.map(flat)) + ' ' + JSON.stringify(vals1),
  );
  await shot('taxpaid-w37-yes', row26);
  await page.locator(row26 + ' label.yesamt input').first().fill('1500');
  await page.locator(row26 + ' button.yessave').click();
  await page.waitForTimeout(8000);
  const est1 = await page.evaluate(() =>
    SSApp.state()
      .payroll.est.filter(r => r.y === 2026)
      .map(r => ({ q: r.q, amt: r.amt, na: !!r.noAmt, sug: r.sug })),
  );
  ok(
    est1.length === 3 &&
      est1.find(r => r.q === 'Q1').amt === 1500 &&
      !est1.find(r => r.q === 'Q1').na &&
      est1.filter(r => r.q !== 'Q1').every(r => r.na),
    '1. typed saved as typed; empty saved as amount not entered: ' + JSON.stringify(est1),
  );
  const said1 = await page.evaluate(() => SSApp.state().duties.main.yrPaid[2026].said);
  ok(/^all of 2026 paid \(\$1,500 estimated tax recorded; the rest: amount not entered\)\.$/.test(said1), '1. "You said": ' + said1);
  const q2a = await page.evaluate(async () => (await SSApp.books.taxDue()).quarters[1].suggest);
  await page.evaluate(() => {
    const d = SSApp.state().cashflow.main.days;
    d['2026-12-28'] = { total: 4210.4, cash: 210.4, card: 4000, refunds: 0, tax: 219.5 };
    SSApp.save(true);
  });
  await go('#/money', 9000);
  const dq = await page.evaluate(async () => {
    const d = await SSApp.books.taxDue();
    return { q2: d.quarters[1].suggest, fresh: d.quarters[3].fresh || 0, short: d.short.map(x => x.q) };
  });
  ok(dq.q2 === q2a && dq.fresh > 0 && !dq.short.includes(2), '1. Q2 2026 stays ' + q2a + ' after more sales: ' + JSON.stringify(dq));
  const owedQ2 = await page.evaluate(
    () => (document.querySelector('main .esttable tr[data-q="2026-Q2"]') || {}).lastElementChild?.textContent,
  );
  ok(owedQ2 === '$0', '1. Q2 row still owed: ' + owedQ2);

  // ---------- 7. "for December so far" ----------
  const send7 = await g('main .head .headsend');
  ok(!/tonight/.test(send7), '7. never "tonight": "' + send7.slice(0, 200) + '"');
  const tn = await g('main .head .inctonight');
  ok(!tn || /^Put aside \$[\d,]+ for income tax for December so far/.test(tn), '7. "' + tn + '"');

  // ---------- 5. no Dec 31 stock count ----------
  const d5 = await page.evaluate(async () => (await SSApp.books.taxDue()).noShelf);
  const low = await g('main .head .shelflow');
  const send5 = await g('main .head .headsend');
  ok(
    d5 === true &&
      low === 'Our income tax estimate is probably too LOW until you count your stock on Dec 31 (what it cost you) ›',
    '5. "' + low + '"',
  );
  ok(/income tax by Jan 15 \(may be low\)/.test(send5), '5. Jan 15 tagged: "' + send5.slice(0, 260) + '"');
  ok(!tn || /\(may be low\)/.test(tn), '5. Put aside tagged: "' + tn + '"');
  await shot('taxpaid-w37-send', 'main .head');

  // ---------- 3. Paid on one row opens the day and amount ----------
  await store({ yr: yes25 });
  await go('#/money', 9000);
  await page.locator('main .esttable tr[data-q="2026-Q2"] .rowask button', { hasText: /^Paid$/ }).click();
  await page.waitForTimeout(300);
  const f3 = await page.evaluate(() => {
    const r = document.querySelector('main .esttable tr[data-q="2026-Q2"] .rowpaid');
    return r ? { amt: r.querySelector('input[type=number]').value, day: r.querySelector('input[type=date]').value } : null;
  });
  ok(f3 && +f3.amt > 0 && f3.day === '2026-06-15', '3. the form opens filled in: ' + JSON.stringify(f3));
  await shot('taxpaid-w37-rowpaid', 'main .esttable');
  await page.locator('main .esttable tr[data-q="2026-Q2"] .rowpaid input[type=number]').fill('1800');
  await page.locator('main .esttable tr[data-q="2026-Q2"] .rowpaid button', { hasText: 'Save' }).click();
  await page.waitForTimeout(7000);
  const r3 = await page.evaluate(() =>
    SSApp.state()
      .payroll.est.filter(r => r.y === 2026)
      .map(r => r.q + ':' + r.amt + ':' + r.date + ':' + !!r.noAmt)
      .join(),
  );
  ok(r3 === 'Q2:1800:2026-06-15:false', '3. saved with its day and amount: ' + r3);

  // ---------- 4. Tax year 2025: filed and settled apart, asked in the page ----------
  await store({});
  await page.evaluate(() => {
    const S = SSApp.state();
    S.booksYear = 2025;
    delete S.booksYearAt;
    SSApp.save(true);
  });
  await go('#/books', 9000);
  const pos4 = await page.evaluate(() => {
    const t = document.querySelector('main .esttable'),
      n = document.querySelector('main .settleline .settleyr');
    return {
      after: !!(t && n && t.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING),
      inRows: !!document.querySelector('main .taxnotrec .settleyr'),
    };
  });
  ok(pos4.after && !pos4.inRows, '4. "filed and settled" on its own line under the rows ' + JSON.stringify(pos4));
  const nd = dialogs.length;
  await page.locator('main .settleline .settleyr').click();
  await page.waitForTimeout(300);
  const ask4 = await g('main .settleask');
  const f4 = await page.evaluate(() => !!(SSApp.state().duties.main.filed || {})[2025]);
  ok(
    /^Mark all of 2025 filed and settled\? This hides \$[\d,]+ of open estimates\. Yes · Cancel$/.test(ask4) &&
      !f4 &&
      dialogs.length === nd,
    '4. asks in the page: "' + ask4 + '"',
  );
  await shot('taxpaid-w37-settle', 'main .settleline');
  await page.locator('main .settleask button', { hasText: 'Cancel' }).click();
  ok((await page.locator('main .settleline .settleyr').count()) === 1, '4. Cancel puts the link back');
  await page.locator('main .settleline .settleyr').click();
  await page.locator('main .settleask button.settleyes').click();
  await page.waitForTimeout(4000);
  const f4b = await page.evaluate(() => (SSApp.state().duties.main.filed || {})[2025]);
  ok(!!(f4b && f4b.settled), '4. Yes settles 2025');

  // ---------- 2. no sales this year, past taxes not answered ----------
  await store({ no2026: true });
  await go('#/money', 10000);
  const sa2 = await g('main .setaside');
  ok(
    /Possibly still owed: \$[\d,]+ \(not answered yet\)\. Tell us what you paid ›/.test(sa2) &&
      !/Set aside for tax: unknown/.test(sa2) &&
      (sa2.match(/Tell us/g) || []).length === 1,
    '2. "' + sa2.slice(0, 200) + '"',
  );
  await shot('taxpaid-w37-possibly', 'main .setaside');

  ok(!errs.length, 'No page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
