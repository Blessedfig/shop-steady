// Run: node tests/taxpaid-w39-test.js [screenshot folder]
// fixw39 past tax answers (anchor 27: a05, a06, a07). Demo store, Monday Dec 28, 2026, Wisconsin, a lived store
// (books-seed.js), quarterly, nothing paid.
//   1. (a05, a06) "Yes, all of 2026": the amount boxes start EMPTY ("Type what you sent (your IRS account shows it)");
//      Save with them empty records "paid, amount not entered" (noAmt), never a made-up amount.
//   2. (a05) Answering past questions never moves this month's top figure (one rule: this month's income tax share).
//   3. (a07) "Some": picking Paid on a sales tax line opens its boxes without pushing the rows below down; the toast
//      names every period's new state in one line ("… paid · … not answered").
//   4. (a07) A pay run's taxes: a future day says "to deposit by", empty says "not deposited yet" and is not "sent".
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
  await page.clock.install({ time: new Date('2026-12-28T15:00:00') });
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

  const seed = M.make('2026-12-28');
  const store = () =>
    page.evaluate(
      async ([m]) => {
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
        S.duties = { main: { stPaid: [] } };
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
      [seed],
    );
  const row = y => 'main .catchtop .yrrow[data-y="' + y + '"]';

  // ---------- 2. past answers never move this month's top figure ----------
  await store();
  await go('#/money', 12000);
  const h0 = await head();
  ok(/^\$[\d,]+$/.test(h0), '2. the top figure is in: ' + h0);
  await page.locator(row(2025) + ' button', { hasText: 'Yes, all of 2025' }).click();
  await page.waitForTimeout(9000);
  const h1 = await head();
  ok(h1 === h0, '2. "Yes, all of 2025" leaves it: ' + h0 + ' -> ' + h1);
  await page.locator(row(2026) + ' button', { hasText: /^Some$/ }).click();
  await page.waitForTimeout(400);
  const labs = page.locator(row(2026) + ' .yrsome > label');
  const n2 = await labs.count();
  for (let k = 0; k < n2; k++)
    if (/Estimated income tax Q[12] 2026/.test(await labs.nth(k).innerText()))
      await labs.nth(k).locator(':scope > select').selectOption('paid');
  await page.locator(row(2026) + ' .yrsome > button', { hasText: 'Save' }).click();
  await page.waitForTimeout(9000);
  const h2 = await head();
  ok(h2 === h0, '2. marking Apr and Jun paid leaves it too: ' + h0 + ' -> ' + h2);
  const how = flat(await page.evaluate(() => (document.querySelector('main .head .headhow') || {}).textContent || ''));
  ok(/income tax \([\d.]+% of Left, your Tax year rate\)/.test(how), '2. How we got this names the one rule: ' + (how.match(/− \$[\d,]+ income tax \([^)]*\)/) || [''])[0]);

  // ---------- 1. Yes, all of 2026: empty boxes, saved as amount not entered ----------
  await store();
  await go('#/money', 12000);
  await page.locator(row(2026) + ' button', { hasText: 'Yes, all of 2026' }).click();
  await page.waitForTimeout(600);
  const vals = await page.locator(row(2026) + ' label.yesamt input').evaluateAll(l => l.map(i => i.value));
  const t1 = await g(row(2026) + ' .yrsome');
  ok(vals.length === 3 && vals.every(v => v === ''), '1. the amount boxes start empty: ' + JSON.stringify(vals));
  ok(/Type what you sent \(your IRS account shows it\)/.test(t1) && !/We'll record/.test(t1), '1. it asks for what was sent: "' + t1.slice(0, 140) + '"');
  await shot('taxpaid-w39-yes', row(2026));
  await page.locator(row(2026) + ' label.yesamt input').first().fill('1500');
  await page.locator(row(2026) + ' button.yessave').click();
  await page.waitForTimeout(9000);
  const est1 = await page.evaluate(() =>
    (SSApp.state().payroll.est || [])
      .filter(x => x.y === 2026)
      .map(x => x.q + ':' + (x.noAmt ? 'noAmt' : x.amt))
      .sort()
      .join(),
  );
  ok(/^Q1:1500,Q2:noAmt,Q3:noAmt$/.test(est1), '1. typed kept, empty saved as "amount not entered": ' + est1);
  ok(!(await page.locator(row(2026)).count()), '1. 2026 answered: ' + (await toasts()).slice(0, 160));

  // 2 again: "Yes, all of 2026" with amounts over the shares (the switch was the Jan 15 payment) leaves it too
  await store();
  await go('#/money', 12000);
  const h3 = await head();
  await page.locator(row(2026) + ' button', { hasText: 'Yes, all of 2026' }).click();
  await page.waitForTimeout(600);
  const ins = page.locator(row(2026) + ' label.yesamt input');
  for (let i = 0; i < (await ins.count()); i++) await ins.nth(i).fill('2600');
  await page.locator(row(2026) + ' button.yessave').click();
  await page.waitForTimeout(9000);
  const h4 = await head();
  const t4 = await toasts();
  ok(h3 === h4 && !/this month's figure/.test(t4), '2. typed 2026 payments leave it: ' + h3 + ' -> ' + h4);

  // ---------- 3. Some: Paid opens boxes without moving the rows below; one line of every state ----------
  await store();
  await go('#/money', 12000);
  await page.locator(row(2025) + ' button', { hasText: /^Some$/ }).click();
  await page.waitForTimeout(400);
  const l3 = page.locator(row(2025) + ' .yrsome > label');
  const n3 = await l3.count();
  const y0 = await l3.nth(n3 - 1).evaluate(e => e.getBoundingClientRect().top);
  await l3.nth(0).locator(':scope > select').selectOption('paid');
  await page.waitForTimeout(200);
  const y1 = await l3.nth(n3 - 1).evaluate(e => e.getBoundingClientRect().top);
  ok(Math.abs(y1 - y0) < 1, '3. the rows below hold still (' + y0 + ' -> ' + y1 + ')');
  ok((await page.locator(row(2025) + ' .yrsome .stpaidbox:visible').count()) === 1, '3. its "Sent $" boxes show');
  await shot('taxpaid-w39-some', row(2025) + ' .yrsome');
  await l3.nth(1).locator(':scope > select').selectOption('no');
  await page.locator(row(2025) + ' .yrsome > button', { hasText: 'Save' }).click();
  let t3 = '';
  for (let i = 0; i < 20 && !/Saved/.test(t3); i++) {
    await page.waitForTimeout(300);
    t3 = await toasts();
  }
  ok(
    /^Saved: Sales tax January 2025 paid · February 2025 not paid · March 2025 not answered · .* · Estimated tax Q1 2025 not answered · /.test(t3),
    '3. every period in one line: "' + t3.slice(0, 220) + '"',
  );
  await page.waitForTimeout(6000);

  // ---------- 4. pay run taxes: "to deposit by" and "not deposited yet" ----------
  const run = taxOn =>
    page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site;
      S.pay = S.pay || {};
      S.pay.period = { freq: 'semimonthly', anchor: '2026-11-01', lag: 0, at: '2026-11-01', ok: true };
      delete S.payPer;
      S.payroll = { settings: { provider: 'self', picked: true }, runs: [], people: {}, est: [], estNo: [] };
      S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll' && x.cat !== 'Payroll taxes');
      const T = S.shifts.team[site].filter(x => x.tier !== 'owner');
      S.shifts.punches[site] = [
        { id: 'w1', pid: T[0].id, who: T[0].n, in: '2026-12-02T09:00:00', out: '2026-12-02T17:00:00', brk: 0 },
      ];
      const f = SSApp.payroll.figure({ start: '2026-12-01', end: '2026-12-15' });
      S.payroll.runs.push({
        id: 'run-x',
        site,
        start: '2026-12-01',
        end: '2026-12-15',
        payday: '2026-12-15',
        rows: f.rows,
        status: 'ready',
        made: new Date().toISOString(),
        provider: 'self',
        rule: 'days',
      });
      S.payroll.ytdSet = { [site + ':2026']: '2026-12-28' };
      SSApp.save(true);
    });
  await page.evaluate(() => SSShifts.ensure());
  await run();
  await go('#/payroll/per.2026-12-01', 1500);
  const say4 = await g('main .taxonsay');
  ok(/^Empty: not deposited yet\./.test(say4), '4. empty means not deposited yet: "' + say4 + '"');
  await page.fill('main form.paidform input[name=on]', '2026-12-15');
  await page.fill('main form.paidform input[name=taxOn]', '2027-01-15');
  await page.click('main form.paidform button[type=submit]');
  await page.waitForTimeout(800);
  const rec4 = await g('main');
  ok(/\(to deposit by Jan 15, 2027\)/.test(rec4) && !/deposited Jan 15, 2027/.test(rec4), '4. a future day: "to deposit by Jan 15, 2027"');
  await run();
  await go('#/payroll/per.2026-12-01', 1500);
  await page.fill('main form.paidform input[name=on]', '2026-12-15');
  await page.click('main form.paidform button[type=submit]');
  await page.waitForTimeout(800);
  const rec5 = await g('main');
  const m5 = rec5.match(/employer taxes \$[\d,.]+ \([^)]*\)/);
  ok(!!m5 && /not deposited yet/.test(m5[0]), '4. empty: "' + (m5 || [''])[0] + '"');
  const sent = await page.evaluate(() =>
    SSApp.state()
      .exp.filter(x => x.cat === 'Payroll taxes' && /^payroll:run-x/.test(x.src || ''))
      .map(x => x.date + ':' + !!x.notSent)
      .join(),
  );
  ok(sent === '2026-12-15:true', '4. the expense keeps the pay day, marked not sent (not "Already sent"): ' + sent);
  const due = await page.evaluate(() => SSApp.payroll.taxDue().map(e => e.k + '@' + e.due).join());
  ok(/fed@2027-01-15/.test(due), '4. still listed to send: ' + due);
  await shot('taxpaid-w39-payrec', 'main');

  ok(!errs.length, 'No page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
