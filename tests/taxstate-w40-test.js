// Run: node tests/taxstate-w40-test.js [screenshot folder]
// fixw40 state facts and tax dates (Dec 31 bots r01, r03, r07, r11). Demo store, Thursday Dec 31, 2026 (clock pinned),
// a lived store (books-seed.js), nothing paid.
//   1. (r01, r03) Minnesota quarterly: Q4 2026 sales tax due Jan 20, 2027 on Money's table, the Weekly line and
//      stDueOn alike; a yearly return Feb 5; Illinois the 20th too.
//   2. (r01) A state with no checked day (Nevada): "see your permit letter", never a made-up end-of-month date.
//   3. (r07) Wisconsin, guessed monthly: November's sales tax due today leads Needs you, says the schedule is a guess,
//      and opens its filing step (fixp1: #/money/stfile.<period>, where to file and Mark paid).
//   4. (r11) "Tell us which past taxes you paid" opens Money at the past-tax questions, the filing schedule asked first.
//   5. (r01) Hiring true cost for Minnesota: no Wisconsin forms or agencies; Minnesota's minimum wage; Wisconsin keeps WT-4.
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
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-31T10:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales && SSApp.payroll,
    null,
    { timeout: 20000 },
  );
  const go = async (hash, wait) => {
    await page.evaluate(hs => {
      SSApp.state().tier = 'owner';
      SSApp.save(true);
      location.hash = '#/x';
      location.hash = hs;
      SSApp.route();
    }, hash);
    await page.waitForTimeout(wait == null ? 8000 : wait);
  };
  const shot = async (n, sel) => {
    if (OUT)
      await page
        .locator(sel)
        .first()
        .screenshot({ path: path.join(OUT, n + '.png') })
        .catch(() => {});
  };
  const g = async s =>
    flat(
      await page
        .locator(s)
        .first()
        .innerText()
        .catch(() => ''),
    );
  const toasts = async () => flat((await page.locator('.toast').allInnerTexts()).join(' | '));
  const head = () => g('main .head .headline .bignum');


  const seed = M.make('2026-12-31');
  const store = (st, freq) =>
    page.evaluate(
      async ([m, st, freq]) => {
        const S = SSApp.state();
        S.site = 'main';
        S.tier = 'owner';
        if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
        await SSApp.facts.set('business.state', st);
        await SSApp.facts.set('business.year_started', 2017);
        S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
        S.cashflow = S.cashflow || {};
        S.cashflow.main = Object.assign({}, S.cashflow.main, { days: JSON.parse(JSON.stringify(m.days)) });
        S.exp = (S.exp || []).filter(e => e.site !== 'main').concat(m.exp.map((e, i) => Object.assign({ id: 'e' + i }, e)));
        S.duties = { main: { stPaid: [], a: freq ? { salesTax: freq } : {} } };
        S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
        S.tax = Object.assign({}, S.tax, { filed: {} });
        delete S.tax.opened;
        delete S.booksYear;
        SSApp.setStoreTax(5.5, 'main');
        try {
          sessionStorage.clear();
        } catch (e) {}
        SSApp.save(true);
      },
      [seed, st, freq || ''],
    );
  const weekTax = async () => {
    await go('#/week/2026-12-27', 12000);
    return g('main .weektax');
  };
  const dueCell = async name => {
    const r = page.locator('main tr', { has: page.locator('td', { hasText: new RegExp('^' + name + '$') }) });
    return flat(await r.first().locator('td').nth(2).innerText().catch(() => ''));
  };

  // ---------- 1. Minnesota: the 20th everywhere; yearly Feb 5; Illinois the 20th ----------
  await store('minnesota', 'quarter');
  await go('#/money', 12000);
  const c1 = await dueCell('Q4 2026');
  ok(/^Jan 20, 2027/.test(c1), '1. Money: Q4 2026 due "' + c1 + '"');
  const d1 = await page.evaluate(() => [
    SSApp.daySales.stDueOn('2026-12-30'),
    SSApp.daySales.stPeriod('2026-05-01', 'year').due,
    SSApp.daySales.stPeriod('2026-05-01', 'month').due,
  ]);
  ok(d1[0] === '2027-01-20', '1. stDueOn (Today, Ask) for December: ' + d1[0]);
  ok(d1[1] === '2027-02-05', '1. a yearly 2026 return is due Feb 5, 2027: ' + d1[1]);
  ok(d1[2] === '2026-06-22', '1. May 2026 monthly: Jun 20 is a Saturday, so Jun 22 (as the state lists it): ' + d1[2]);
  const w1 = await weekTax();
  ok(/sales tax collected \(not yours, due Jan 20\)/.test(w1) && !/Feb 1/.test(w1), '1. Weekly says the same day: "' + w1.slice(0, 160) + '"');
  await shot('taxstate-w40-mn-week', 'main .weektax');
  await store('illinois', 'quarter');
  const d1b = await page.evaluate(() => [SSApp.daySales.stDueOn('2026-12-30'), SSApp.daySales.stPeriod('2026-05-01', 'year').due]);
  ok(d1b[0] === '2027-01-20' && d1b[1] === '2027-01-20', '1. Illinois: quarter and year due Jan 20: ' + d1b.join(', '));

  // ---------- 2. a state with no checked day: the permit letter, no made-up date ----------
  await store('nevada', 'quarter');
  const w2 = await weekTax();
  ok(/not yours; due date: see your permit letter/.test(w2) && !/Feb 1|due Jan 31/.test(w2), '2. Weekly: "' + w2.slice(0, 160) + '"');
  await go('#/money', 12000);
  const c2 = await dueCell('Q4 2026');
  ok(c2 === 'See your permit letter', '2. Money table: "' + c2 + '"');

  // ---------- 3. a tax due today leads Needs you ----------
  await store('wisconsin', '');
  await go('#/home', 12000);
  const n3 = await page.evaluate(() => SSAreas.needsList().map(x => x.t + ' => ' + x.href));
  ok(
    /^Sales tax for November 2026: send about \$[\d,.]+ to the state by Dec 31, 2026 \(today; schedule is our guess; not your money\)\. File and mark paid › => #\/money\/stfile\.2026-11-01$/.test(n3[0] || ''),
    '3. first in Needs you: "' + (n3[0] || '') + '"',
  );
  await shot('taxstate-w40-needs', 'main .card.needs');

  // ---------- 4. "Tell us which past taxes you paid" opens the questions, schedule first ----------
  const l4 = n3.find(t => /^Tell us which past taxes you paid/.test(t)) || '';
  ok(/=> #\/money\/pastq$/.test(l4), '4. the Needs you line goes to #/money/pastq: "' + l4 + '"');
  await page.evaluate(() => {
    location.hash = '#/money/pastq';
  });
  await page.waitForTimeout(12000);
  const top4 = await page.evaluate(() => {
    const c = document.querySelector('main .catchtop');
    return c && !c.hidden ? Math.round(c.getBoundingClientRect().top) : null;
  });
  ok(top4 != null && top4 >= -5 && top4 < 300, '4. the past-tax card is scrolled into view (top ' + top4 + ')');
  const t4 = await g('main .catchtop .yrask');
  ok(/^Were your past taxes filed and paid\? Do you file sales tax every month\? Yes · No, change/.test(t4), '4. the schedule question comes first: "' + t4.slice(0, 120) + '"');
  await shot('taxstate-w40-pastq', 'main .catchtop');

  // ---------- 5. hiring true cost follows the store's state ----------
  const hire = async st => {
    await store(st, 'quarter');
    await go('#/hire', 3000);
    await page.locator('main button', { hasText: 'See the true cost per hour' }).first().evaluate(b => b.click());
    await page.waitForTimeout(1500);
    return flat(await page.evaluate(() => [...document.querySelectorAll('main .rp-learn, main .hint')].map(x => x.textContent).join(' | ')));
  };
  const h5 = await hire('minnesota');
  ok(!/Wisconsin|WT-4|Workforce Development/.test(h5), '5. Minnesota: no Wisconsin forms or agencies');
  ok(/Minnesota's minimum wage is \$11\.41 \(\$11\.87 from Jan 1, 2027\)\. Your city may be higher\./.test(h5), "5. Minnesota's minimum wage, city note");
  ok(/your state's withholding form, if it has one\. Send your state's new-hire report .*Minnesota's tax department ↗/.test(h5), "5. the state's form and new-hire report, with its tax department link");
  // Jan 1 2027: every state's figure is in the app now (US Department of Labor list); Nevada is $12.00
  const h5b = await hire('nevada');
  ok(/Nevada's minimum wage (is|goes to) \$12\.00/.test(h5b) && !/Wisconsin/.test(h5b), "5. Nevada's minimum wage");
  const h5c = await hire('wisconsin');
  ok(/WT-4/.test(h5c) && /Wisconsin's minimum wage is \$7\.25/.test(h5c), '5. Wisconsin keeps its WT-4 and $7.25');
  await shot('taxstate-w40-hire', 'main');

  ok(!errs.length, 'No page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
