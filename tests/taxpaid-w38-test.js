// Run: node tests/taxpaid-w38-test.js [screenshot folder]
// fixw38: never print a debt the owner didn't say (anchor 26: a02, a05, a06, a07). Monday Dec 28, 2026, Wisconsin.
//   1. (a02) New store (opened Apr 12, 2025, 2025 typed by month): the lender package asks "Did you file your 2025
//      return and pay what it said? Yes · Some · Not yet" first and prints nothing as owed until then ("Not included"
//      line kept). The bulk "Not paid" on Tax year asks before it saves. "Not yet" there: "You said not paid", and the
//      rows ask "Did you file 2025?" with no penalty words. "Yes": settled on Tax year (rows and "at a glance"), Money.
//   2. (a02) A part payment not split: "Short $X (IRS about $a · Wisconsin about $b)".
//   3. (a05, a06, a07) Lived store, first visit: one boxed "Move $X to taxes this week", how it adds up folded under it,
//      each part named in plain words; no "up to $X" before the owner answers.
//   4. (a05) Yes for 2026 with amounts over the shares: the Jan 15 row says the headline's figure and why.
//   5. (a05, a06) fixw39: an answer never moves the top figure (no "raised this month's figure" toast).
//   6. (a05) "Do you file sales tax every month? Yes": the question and "(guess)" go at once.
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
const num = s => +String(s).replace(/[^\d.]/g, '');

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
  await page.clock.install({ time: new Date('2026-12-28T15:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales && SSApp.daySales.yrAnswer,
    null,
    { timeout: 20000 },
  );
  const go = async (hash, wait) => {
    await page.evaluate(hs => {
      SSApp.state().tier = 'owner';
      SSApp.save(true);
      location.hash = '#/x';
      location.hash = hs;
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

  // ---------- a02: a new store, 2025 typed by month ----------
  await page.evaluate(async () => {
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    await SSApp.facts.set('business.state', 'wisconsin');
    await SSApp.facts.set('business.year_started', 2025);
    SSApp.setStoreTax(5.5);
    const S = SSApp.state(),
      site = S.site;
    S.tier = 'owner';
    S.setup[site] = Object.assign({}, S.setup[site], { pos: 'none', quick: { done: true } });
    S.exp = [];
    S.cashflow = S.cashflow || {};
    S.cashflow[site] = Object.assign(S.cashflow[site] || {}, { days: {}, accounts: [], demoSeeded: true });
    S.tax = Object.assign({}, S.tax, { filed: {}, opened: '2025-04-12' });
    S.payroll = { settings: {}, runs: [], people: {}, est: [], estNo: [] };
    S.duties = { [site]: {} };
    const d = S.cashflow[site].days;
    for (let i = 1; i <= 27; i++) d['2026-12-' + String(i).padStart(2, '0')] = { total: 1055, tax: 55, cash: 400, card: 655 };
    S.booksYear = 2025;
    delete S.booksYearAt;
    SSApp.save(true);
  });
  await go('#/books', 6000);
  const ms = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const sales = [18000, 32000, 36000, 38000, 37000, 34000, 33000, 35000, 41000];
  for (let i = 0; i < ms.length; i++)
    for (const [lab, v] of [
      ['Sales typed for', sales[i]],
      ['Stock bought for', Math.round(sales[i] * 0.58)],
      ['Rent for', 3200],
      ['Payroll for', 4800],
    ]) {
      const l = page.locator('input[aria-label="' + lab + ' ' + ms[i] + '"]').first();
      await l.fill(String(v));
      await l.dispatchEvent('change');
      await page.waitForTimeout(200);
    }
  await page.waitForTimeout(3000);

  // ---------- 1. the lender package asks first and prints nothing owed ----------
  await go('#/loanpack', 9000);
  const q1 = await g('main .lr-answer li.lr-yrq[data-y="2025"]');
  const first = await page.evaluate(() => (document.querySelector('main .lr-answer li') || {}).className || '');
  ok(/^Did you file your 2025 return and pay what it said\? Yes Some Not yet$/.test(q1) && /lr-yrq/.test(first), '1. one plain question first: "' + q1 + '"');
  const bs1 = await g('main .lr-pack');
  ok(
    !/Income tax owed for 2025|You said not paid|Back sales tax: \$[\d,]+ not marked paid/.test(bs1 + (await g('main .lr-missing'))) &&
      /Not included: about \$[\d,]+ of taxes not yet confirmed as paid/.test(bs1),
    '1. nothing printed as owed; the "Not included" line stays',
  );
  await shot('taxpaid-w38-lender', 'main .lr-missing');

  // the bulk "Not paid" on Tax year asks before it saves
  await go('#/books', 9000);
  await page.locator('main .taxnotrec .esttick button', { hasText: /^Not paid$/ }).click();
  await page.waitForTimeout(300);
  const ask1 = await g('main .taxnotrec .esttick');
  const no0 = await page.evaluate(() => (SSApp.state().payroll.estNo || []).length);
  ok(/^Save Jun 16, Sep 15, Jan 15, 2026 as not paid\? Yes, not paid Cancel$/.test(ask1) && no0 === 0, '1. bulk Not paid asks first: "' + ask1 + '" (' + no0 + ' saved)');
  await page.locator('main .taxnotrec .esttick button', { hasText: 'Cancel' }).click();
  ok((await g('main .taxnotrec .esttick')).startsWith('Mark them paid'), '1. Cancel puts the buttons back');
  // the day on a row is its own text (a tap on it never lands on a button)
  ok((await page.locator('main .esttable tr[data-q="2025-Q3"] .rowday').innerText()) === 'Sep 15', '1. the row day is its own text');

  // "Not yet" on the package: answered, so it is owed and said so; rows ask "filed?" with no penalty words
  await go('#/loanpack', 9000);
  await page.locator('main li.lr-yrq[data-y="2025"] button', { hasText: 'Not yet' }).click();
  await page.waitForTimeout(9000);
  const no1 = await page.evaluate(() => (SSApp.state().payroll.estNo || []).sort().join());
  const yr1 = await page.evaluate(() => (SSApp.state().duties[SSApp.state().site].yrPaid || {})[2025]);
  ok(no1 === '2025-Q2,2025-Q3,2025-Q4' && yr1 && yr1.a === 'no', '1. Not yet saves the same answer as Money: ' + no1);
  const miss2 = await g('main .lr-missing');
  ok(/You said not paid/.test(miss2) && !(await page.locator('main li.lr-yrq').count()), '1. now "You said not paid", question gone');
  ok(/Tax: The 2025 tax return was due Apr 15, 2026\. Did you file 2025\?/.test(miss2), '1. "Did you file 2025?" leads the tax line: "' + (miss2.match(/Tax: .{0,120}/) || [''])[0] + '"');
  await go('#/books', 9000);
  const rows3 = await page.locator('main .esttable tbody tr').allInnerTexts();
  ok(rows3.length === 3 && rows3.every(t => /You said not paid\. Did you file 2025\? See below\./.test(t) && !/Past due|penalt/.test(t)), '1. rows ask "filed?" first: ' + flat(rows3[0]));
  const td3 = await g('main .taxdue');
  ok(!/settles it/.test(td3) && /did you file your return\?/.test(td3) && /Did you file 2025\? If you did, its return settled these/.test(td3), '1. no "the return settles it" next to past due: "' + td3.slice(0, 160) + '"');
  await shot('taxpaid-w38-filedq', 'main .taxdue');

  // "Yes" on the package: settled everywhere
  await page.evaluate(() => {
    SSApp.daySales.yrUndo(2025);
    SSApp.save(true);
  });
  await go('#/loanpack', 9000);
  await page.locator('main li.lr-yrq[data-y="2025"] button', { hasText: /^Yes$/ }).click();
  await page.waitForTimeout(9000);
  const f1 = await page.evaluate(() => (SSApp.state().duties[SSApp.state().site].filed || {})[2025]);
  ok(!!(f1 && f1.yes) && !/estimated tax 2025/.test(await g('main .lr-pack')), '1. Yes: 2025 filed and off the package');
  await go('#/books', 9000);
  const rowsY = await page.locator('main .esttable tbody tr').allInnerTexts();
  const glance = flat(await page.locator('main .stat', { hasText: 'Income tax for 2025' }).first().innerText().catch(() => ''));
  ok(rowsY.length === 3 && rowsY.every(t => /Settled$/.test(flat(t))) && /^Settled Income tax for 2025: filed and settled/.test(glance) && !(await page.locator('main .settleline').count()), '1. Tax year shows 2025 settled: ' + flat(rowsY[0]) + ' / ' + glance);
  await go('#/money', 10000);
  ok(!/2025 estimated tax|2025 income tax still owed/.test(await g('main')), '1. Money has nothing open for 2025');

  // ---------- 2. Short splits IRS / Wisconsin ----------
  await page.evaluate(() => {
    SSApp.daySales.yrUndo(2025);
    SSApp.state().payroll.est = [{ id: 'w38a', y: 2025, q: 'Q2', to: 'both', date: '2025-06-12', amt: 1500, before: true, at: '2026-12-28T15:00:00Z' }];
    SSApp.save(true);
  });
  await go('#/books', 9000);
  const sh = await g('main .esttable tr[data-q="2025-Q2"] .rowshort');
  const m2 = sh.match(/^Short \$([\d,]+) \(IRS about \$([\d,]+) · Wisconsin about \$([\d,]+)\): pay the rest\?/);
  ok(!!m2 && Math.abs(num(m2[1]) - num(m2[2]) - num(m2[3])) <= 1, '2. "' + sh + '"');

  // ---------- 3-6: the lived store ----------
  const seed = M.make('2026-12-28');
  await page.evaluate(
    async ([m]) => {
      const S = SSApp.state();
      S.site = 'main';
      S.tier = 'owner';
      await SSApp.facts.set('business.state', 'wisconsin');
      await SSApp.facts.set('business.year_started', 2017);
      S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
      S.cashflow = S.cashflow || {};
      S.cashflow.main = Object.assign({}, S.cashflow.main, { days: JSON.parse(JSON.stringify(m.days)) });
      S.exp = (S.exp || []).filter(e => e.site !== 'main').concat(m.exp.map((e, i) => Object.assign({ id: 'e' + i }, e)));
      S.duties = { main: { stPaid: [] } };
      S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
      S.tax = Object.assign({}, S.tax, { filed: {} });
      delete S.tax.opened;
      delete S.booksYear;
      SSApp.setStoreTax(5.5, 'main');
      SSApp.save(true);
    },
    [seed],
  );
  await go('#/money', 12000);
  const mv = await g('main .setaside .samove');
  const sa = flat(await page.evaluate(() => document.querySelector('main .setaside').textContent));
  const parts = await page.evaluate(() => {
    const p = document.querySelector('main .setaside .safold .saparts');
    return p ? [...p.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').replace(/\s+/g, ' ') : '';
  });
  const o3 = await page.evaluate(async () => {
    const o = await SSApp.daySales.taxOwed();
    return Math.round(o.left + SSApp.daySales.payTaxNow().amt);
  });
  // fixp4 (p09): the box also says what is in it ("= sales tax $X + income tax $Y")
  ok(/^Move \$[\d,]+ to taxes this week( = .+)?$/.test(mv) && Math.abs(num(mv.split(' = ')[0]) - o3) <= 1, '3. one boxed line: "' + mv + '" (' + o3 + ')');
  ok(!(await page.locator('main .setaside details.safold').evaluate(d => d.open)) && (await page.locator('main .setaside .safold .samain').count()) === 1, '3. how it adds up is folded under it');
  ok(/\$[\d,.]+ sales tax not paid \+ \$[\d,.]+ 2026 income tax not in those \+ \$[\d,.]+ payroll taxes = \$[\d,.]+ still to set aside/.test(parts), '3. every part named in plain words: "' + parts + '"');
  ok(!/up to \$/.test(sa) && /past taxes not answered yet/.test(sa), '3. no "up to $X" before an answer: ' + (sa.match(/.{60}up to \$.{40}/) || [''])[0]);
  await shot('taxpaid-w38-move', 'main .setaside');

  // ---------- 5. the toast says how the answer moved the top figure ----------
  // fixw39 (a05): past answers never move this month's top figure (one rule: this month's share), so no such toast
  await page.locator('main .catchtop .yrrow[data-y="2025"] button', { hasText: 'Yes, all of 2025' }).click();
  await page.waitForTimeout(9000);
  const big5 = await g('main .head .headline .bignum');
  await page.locator('main .catchtop .yrrow[data-y="2026"] button', { hasText: 'Yes, all of 2026' }).click();
  await page.waitForTimeout(800);
  const ins = page.locator('main .catchtop .yrrow[data-y="2026"] label.yesamt input');
  for (let i = 0; i < (await ins.count()); i++) await ins.nth(i).fill('2100');
  await page.locator('main .catchtop .yrrow[data-y="2026"] button.yessave').click();
  await page.waitForTimeout(9000);
  const t5 = await toasts();
  ok(!/this month's figure/.test(t5) && (await g('main .head .headline .bignum')) === big5, '5. the top figure stays ' + big5 + ': "' + t5 + '"');
  ok(!/up to \$[\d,]+/.test(await page.evaluate(() => document.querySelector('main .setaside').textContent)), '3. still no "up to" after Yes');

  // ---------- 4. one Jan 15 figure ----------
  const head4 = await g('main .head .headsend');
  const row4 = await g('main .esttable tr[data-q="2026-Q4"]');
  const hv = (head4.match(/\$([\d,]+) 2026 income tax by Jan 15/) || [])[1];
  const m4 = row4.match(/\$([\d,]+) \$([\d,]+) less: paid ahead earlier$/);
  ok(!!hv && !!m4 && m4[1] === hv, '4. Jan 15 row = headline ' + hv + ': "' + row4 + '"');
  await shot('taxpaid-w38-jan15', 'main .esttable');

  // ---------- 6. the sales tax schedule answer redraws at once ----------
  const yes6 = page.locator('main .head .stfreqguess button', { hasText: 'Yes' });
  ok((await yes6.count()) === 1, '6. the schedule question is there');
  await yes6.click();
  await page.waitForTimeout(2500);
  ok(!(await page.locator('main .stfreqguess').count()) && !/\(guess\)/.test(await g('main .head')), '6. question and "(guess)" gone at once');

  ok(!errs.length, 'No page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
