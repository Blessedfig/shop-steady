// Run: node tests/taxfreq-w36-test.js [screenshot folder]
// fixw36 tax answers that stay put (anchor 24). Wisconsin, Dec 2026.
//   1. (a02) A new store (opened Apr 2025, months typed on Tax year): the sales tax guess is kept (no flip to
//      quarterly on a reload), and months marked paid count for the quarter holding them (and the other way).
//   2. (a06) After "Yes, all of 2026", new profit is held at the full rate in the Jan 15 payment, and "How we got
//      this" says so.
//   3. (a05) "How we got this": "− $Y income tax (28% of Left, your Tax year rate)" with Y = 28% of Left (fixw39).
//   4. (a05, a06) "Yes, all of 2026" tapped 0.5, 2 and 5 s after "Yes, all of 2025", while Money adds up: saved.
//   5. (a02) A past year's estimated tax rows each have Paid · Not paid; a part payment reads "Short $X: pay the
//      rest?", never "Past due".
//   6. (a05) No Dec 31 stock count: "likely low" link next to the income tax to send; late December asks for the count.
//   7. (a07) Sales tax paid less than collected asks "retailer's discount? Yes · No, I still owe it".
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
const num = s => +String(s).replace(/[$,]/g, '');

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
  const ready = () =>
    page.waitForFunction(
      () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales && SSApp.books.monthsOpen,
      null,
      { timeout: 30000 },
    );
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await ready();
  const go = async (hash, wait) => {
    await page.evaluate(hs => {
      const S = SSApp.state();
      S.tier = 'owner';
      SSApp.save(true);
      location.hash = '#/x';
      location.hash = hs;
    }, hash);
    await page.waitForTimeout(wait || 8000);
  };
  const shot = async (n, sel) => {
    if (OUT) await page.locator(sel).first().screenshot({ path: path.join(OUT, n + '.png') }).catch(() => {});
  };
  const g = async s => flat(await page.locator(s).first().innerText().catch(() => ''));

  // the lived store: every day from Jan 2025 typed in the app (books-seed.js), nothing paid
  const seed = M.make('2026-12-27');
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
        S.cashflow = S.cashflow || {};
        S.cashflow.main = Object.assign({}, S.cashflow.main, { days: JSON.parse(JSON.stringify(m.days)) });
        S.exp = (S.exp || []).filter(e => e.site !== 'main').concat(m.exp.map((e, i) => Object.assign({ id: 'e' + i }, e)));
        S.duties = { main: { a: o.freq === null ? {} : { salesTax: o.freq || 'quarter' }, stPaid: [] } };
        S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
        S.tax = Object.assign({}, S.tax, { filed: {} });
        delete S.tax.opened;
        if (SSApp.setStoreTax) SSApp.setStoreTax(5.5, 'main');
        SSApp.save(true);
        try {
          sessionStorage.clear();
        } catch (e) {}
      },
      [seed, o],
    );
  const row26 = 'main .catchtop .yrrow[data-y="2026"]';
  const row25 = 'main .catchtop .yrrow[data-y="2025"]';
  const due = () =>
    page.evaluate(async () => {
      const d = await SSApp.books.taxDue();
      return { amount: d.amount, set: d.set, rate: d.rate };
    });

  // ---------- 1. the guess stays put; months answered count for quarters ----------
  // a new store: opened Apr 1, 2025, months typed on Tax year (no days in the app)
  const fresh = async () => {
    await page.evaluate(async () => {
      const S = SSApp.state();
      S.site = 'main';
      S.tier = 'owner';
      await SSApp.facts.set('business.state', 'wisconsin');
      S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
      S.cashflow = { main: { days: {} } };
      S.exp = [];
      S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
      S.duties = { main: { a: {} } };
      S.tax = Object.assign({}, S.tax, { opened: '2025-04-01', filed: {} });
      if (SSApp.setStoreTax) SSApp.setStoreTax(5.5, 'main');
      const ms = (y, l) => Object.fromEntries(l.map(m => [y + '-' + m, 30000]));
      const l5 = ['04', '05', '06', '07', '08', '09', '10', '11', '12'],
        l6 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'];
      await SSApp.books.DB.saveYear(2025, { salesTypedBy: { main: ms(2025, l5) }, stockTypedBy: { main: Object.fromEntries(l5.map(m => ['2025-' + m, 15000])) } });
      await SSApp.books.DB.saveYear(2026, { salesTypedBy: { main: ms(2026, l6) }, stockTypedBy: { main: Object.fromEntries(l6.map(m => ['2026-' + m, 15000])) } });
      SSApp.save(true);
    });
  };
  // Tax year as the demo has it, put back after this part
  const yrs = await page.evaluate(async () => ({ 2025: await SSApp.books.DB.year(2025), 2026: await SSApp.books.DB.year(2026) }));
  await fresh();
  await go('#/books', 6000);
  await go('#/money', 9000);
  const say = async () => ({
    f: await page.evaluate(() => SSApp.daySales.stFreqUse()),
    card: await g('main .catchtop'),
  });
  const s1 = await say();
  await page.reload();
  await ready();
  await go('#/money', 9000);
  const s2 = await say();
  const kept = await page.evaluate(() => SSApp.state().duties.main.stGuess || null);
  ok(s1.f === 'month' && s2.f === 'month' && kept && kept.f === 'month', '1. guess kept on reload: ' + s1.f + ' -> ' + s2.f + ' (kept ' + JSON.stringify(kept) + ')');
  ok(/9 sales tax months/.test(s1.card) && /9 sales tax months/.test(s2.card), '1. the card asks by month both times');
  // Apr, May, Jun 2025 marked paid by month; then the owner says quarterly: Q2 2025 counts paid (their sum)
  const roll = await page.evaluate(() => {
    const d = SSApp.state().duties.main,
      at = new Date().toISOString();
    d.stPaid = [
      { id: 'm4', from: '2025-04-01', to: '2025-05-01', d: '2025-05-30', amt: 1650, at },
      { id: 'm5', from: '2025-05-01', to: '2025-06-01', d: '2025-06-30', amt: 1650, at },
      { id: 'm6', from: '2025-06-01', to: '2025-07-01', d: '2025-07-31', amt: 1650, at },
      { id: 'q3', from: '2025-07-01', to: '2025-10-01', d: '2025-10-31', amt: 4950, at },
    ];
    d.a.salesTax = 'quarter';
    SSApp.save(true);
    const q = SSApp.daySales.stPeriods().filter(p => p.y === '2025').map(p => p.name + ':' + (p.paid ? p.paid.amt + '/' + (p.paid.parts || []).length : 'no'));
    d.a.salesTax = 'month';
    const m = SSApp.daySales.stPeriods().filter(p => /^(July|August) 2025/.test(p.name)).map(p => p.name + ':' + (p.paid ? p.paid.with : 'no'));
    SSApp.save(true);
    return { q, m };
  });
  ok(roll.q.includes('Q2 2025:4950/3') && roll.q.includes('Q3 2025:4950/0'), '1. months add up to their quarter: ' + roll.q.join(', '));
  ok(roll.m.join() === 'July 2025:Q3 2025,August 2025:Q3 2025', '1. a quarter paid covers its months: ' + roll.m.join(', '));
  // one source: the set-aside's late periods and the table agree
  const one = await page.evaluate(async () => {
    SSApp.state().duties.main.a.salesTax = 'quarter';
    SSApp.state().duties.main.yrPaid = { 2025: { a: 'some', st: [], est: [], no: [] } };
    SSApp.save(true);
    const o = await SSApp.daySales.taxOwed();
    return {
      late: o.late.map(p => p.name),
      table: SSApp.daySales.stPeriods().filter(p => p.y === '2025' && p.due < '2026-12-27' && !p.paid && p.tax.amt > 0).map(p => p.name),
    };
  });
  ok(!one.late.includes('Q2 2025') && one.late.join() === one.table.join(), '1. set-aside late = table not paid: ' + one.late.join(', '));
  await page.evaluate(async y => {
    await SSApp.books.DB.saveYear(2025, y[2025] || {});
    await SSApp.books.DB.saveYear(2026, y[2026] || {});
  }, yrs);

  // ---------- 2, 3. Yes, all of 2026, then a Sunday's sales: held at the full rate ----------
  await store({});
  await page.evaluate(() => {
    SSApp.state().duties.main.yrPaid = { 2025: { a: 'yes', st: [], est: [], no: [] } };
    SSApp.save(true);
  });
  await go('#/money', 9000);
  // fixw37: "Yes, all of 2026" now saves the amounts shown (typed). Marked paid with no amount stays for answers saved
  // before it: made here as that older answer did (books.estMark)
  await page.evaluate(async () => {
    const d = await SSApp.books.taxDue(), S = SSApp.state(), r = SSApp.books.estMark(d.notRec);
    S.duties.main.yrPaid[2026] = { a: 'yes', st: [], est: r.map(x => x.id), no: [] };
    SSApp.save(true);
  });
  await go('#/money', 7000);
  const d0 = await due();
  await page.evaluate(() => {
    SSApp.state().cashflow.main.days['2026-12-27'] = { total: 1180.4, cash: 300, card: 880.4, refunds: 0, tax: 61.54 };
    SSApp.save(true);
  });
  await go('#/money', 9000);
  const d1 = await due();
  const dSet = d1.set - d0.set,
    dAmt = d1.amount - d0.amount;
  ok(dSet > 50 && Math.abs(dAmt - dSet) <= 2, '2. Jan 15 grows by the full tax on new profit: +' + dAmt.toFixed(0) + ' for +' + dSet.toFixed(0) + ' of year tax');
  await page.evaluate(() => document.querySelectorAll('main details.headhow').forEach(d => (d.open = true)));
  const how = await g('main details.headhow');
  ok(/The Jan 15 payment \(\$[\d,]+\) includes \$[\d,]+ for profit made after the payments you marked paid \(\d+(\.\d)?% of that profit\)\./.test(how), '2. How we got this says so');
  // fixw39 (a05): one rule on top, this month's share ("− $Y income tax (28% of Left, your Tax year rate)")
  const m3 = how.match(/− (\$[\d,]+) income tax \((\d+(?:\.\d)?)% of Left, your Tax year rate\)/),
    left = how.match(/= (−?\$[\d,]+) left/);
  ok(
    m3 && left && Math.abs(num(m3[1]) - Math.round((num(left[1].replace('−', '-')) * +m3[2]) / 100)) <= 1 && !/it is more than/.test(how),
    '3. "' + (m3 ? m3[0] : how.slice(0, 200)) + '" (Left ' + (left && left[1]) + ')',
  );
  await shot('taxfreq-w36-how', 'main .head');

  // ---------- 4. the second answer always saves ----------
  for (const wait of [500, 2000, 5000]) {
    await store({});
    await go('#/money', 9000);
    // Money adding up slowly (a store with years of months): the card stays on screen for a while
    await page.evaluate(() => {
      window.__c = window.__c || SSApp.books.compute;
      SSApp.books.compute = (...a) => new Promise(r => setTimeout(r, 7000)).then(() => window.__c(...a));
    });
    await page.locator(row25 + ' button', { hasText: 'Yes, all of 2025' }).click();
    await page.waitForTimeout(wait);
    const bt = page.locator(row26 + ' button', { hasText: 'Yes, all of 2026' }).first();
    await bt.evaluate(e => e.scrollIntoView({ block: 'center' })).catch(() => null);
    const bb = await bt.boundingBox().catch(() => null);
    // a finger on the screen, not a click that waits for the button
    if (bb) await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.locator(row26 + ' button.yessave').click({ timeout: 5000 }).catch(() => null); // fixw37: amounts first
    await page.waitForTimeout(16000);
    await page.evaluate(() => (SSApp.books.compute = window.__c));
    await page.reload();
    await ready();
    const ys = await page.evaluate(() => Object.keys(SSApp.state().duties.main.yrPaid || {}).join());
    ok(!!bb && ys === '2025,2026', '4. tap after ' + wait + ' ms saved (' + ys + ')');
  }

  // ---------- 5. a past year's rows: Paid · Not paid on each; a part payment is calm ----------
  await store({});
  await page.evaluate(() => {
    const S = SSApp.state();
    S.payroll.est = [{ id: 'p2', y: 2025, q: 'Q2', to: 'fed', date: '2025-06-16', amt: 1000, at: new Date().toISOString() }];
    S.booksYear = 2025;
    delete S.booksYearAt;
    SSApp.save(true);
  });
  await go('#/books', 9000);
  const rows5 = await page.evaluate(() => [...document.querySelectorAll('main .esttable tbody tr')].map(r => ({ q: r.dataset.q, t: r.innerText.replace(/\s+/g, ' '), b: [...r.querySelectorAll('.rowask button')].map(x => x.textContent).join('|') })));
  const asked = rows5.filter(r => r.q !== '2025-Q2');
  const q2 = rows5.find(r => r.q === '2025-Q2') || { t: '' };
  ok(asked.length === 3 && asked.every(r => r.b === 'Paid|Not paid'), '5. each row asks Paid · Not paid: ' + JSON.stringify(asked.map(r => r.b)));
  ok(/Short \$[\d,]+ \(IRS about \$[\d,]+ · Wisconsin about \$[\d,]+\): pay the rest\? I paid more/ /* fixw38: split */.test(q2.t) && !/Past due|penalt/.test(q2.t), '5. part payment: "' + q2.t + '"');
  const top5 = await g('main .taxnotrec');
  ok(/Answer each row below, or all at once:/.test(top5) && !/Or each one:/.test(top5), '5. "' + top5.slice(0, 160) + '"');
  await shot('taxfreq-w36-rows', 'main .esttable');
  await page.locator('main .esttable tr[data-q="2025-Q3"] .rowask button', { hasText: /^Paid$/ }).click();
  // fixw37 (a02): Paid opens the day and amount, filled in
  await page.locator('main .esttable tr[data-q="2025-Q3"] .rowpaid button', { hasText: 'Save' }).click();
  await page.waitForTimeout(5000);
  const q3 = await page.evaluate(() => SSApp.state().payroll.est.filter(r => r.y === 2025 && r.q === 'Q3').map(r => (r.noAmt ? 'na' : r.amt > 0 ? 'amt' : r.amt)).join());
  ok(q3 === 'amt', '5. Paid on a 2025 row saves the amount shown (' + q3 + ')');

  // ---------- 6. no Dec 31 stock count: likely low, and late December asks for it ----------
  await store({});
  await page.evaluate(() => {
    SSApp.state().duties.main.yrPaid = { 2025: { a: 'yes', st: [], est: [], no: [] }, 2026: { a: 'yes', st: [], est: [], no: [] } };
    SSApp.save(true);
  });
  await go('#/money', 9000);
  const shelf = await page.evaluate(async () => (await SSApp.books.taxDue()).noShelf);
  const low = await g('main .head .shelflow');
  ok(shelf === true && low === 'Our income tax estimate is probably too LOW until you count your stock on Dec 31 (what it cost you) ›', '6. "' + low + '" (noShelf ' + shelf + ')');

  // ---------- 7. sales tax paid less than collected ----------
  await store({});
  await page.evaluate(() => {
    SSApp.state().duties.main.yrPaid = { 2025: { a: 'yes', st: [], est: [], no: [] } };
    SSApp.save(true);
  });
  await go('#/money', 9000);
  const pick = await page.evaluate(() => {
    const p = SSApp.daySales.stPeriods().find(x => x.name === 'Q3 2026');
    return p ? p.tax.amt : null;
  });
  await page.evaluate(() => {
    const l = document.querySelector('main details.stlist');
    if (l) l.open = true;
  });
  const btn = page.locator('main button.stpaybtn[data-from="2026-07-01"]').first();
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await page.locator('main input[aria-label="Amount paid ($)"]').first().fill(String(Math.round((pick - 10) * 100) / 100));
  await page.locator('main td button.btn.sm', { hasText: 'Save' }).first().click();
  await page.waitForTimeout(300);
  const ask7 = await g('main .stless');
  ok(/^\$10\.00 less than collected: retailer's discount\? Yes · No, I still owe it$/.test(ask7), '7. "' + ask7 + '" (collected ' + pick + ')');
  const before7 = await page.evaluate(async () => (await SSApp.daySales.taxOwed()).lateAmt);
  await page.locator('main .stless button', { hasText: 'No, I still owe it' }).click();
  await page.waitForTimeout(6000);
  const after7 = await page.evaluate(async () => {
    const o = await SSApp.daySales.taxOwed(),
      r = SSApp.state().duties.main.stPaid.find(x => x.from === '2026-07-01');
    return { late: o.lateAmt, owe: r && r.owe };
  });
  ok(after7.owe === 10 && Math.abs(after7.late - before7 - 10) < 0.01, '7. still owed $10 is in the set-aside (' + before7 + ' -> ' + after7.late + ')');
  const row7 = await page.evaluate(() => {
    const b = document.querySelector('main details.stlist');
    const tr = b && [...b.querySelectorAll('tr')].find(r => /Q3 2026/.test(r.textContent));
    return tr ? tr.innerText.replace(/\s+/g, ' ') : '';
  });
  ok(/\$10\.00 still owed/.test(row7), '7. the row says it: "' + row7 + '"');

  ok(!errs.length, 'No page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
