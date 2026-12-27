// Run: node tests/owner-w30-test.js [screenshot folder]
// fixw30 owner (anchor 18): owner setup and books. Demo store, Sunday Dec 27, 2026.
//   1. (a02) Tax year with nothing typed for 2026 opens on 2025 (9 months typed); on 2026 a line says
//      "Your 2025 is saved: 9 months typed. Show 2025 ›".
//   2. (a01-a03) "Starter version" says what is coming (kind checklists and guides), and that money and tax work the same.
//   3. (a01) Finish setup says in one line where records are kept, no backup promise.
//   4. (a03) Expenses: Rent asks "Which month is this rent for?" (no guess), and Add expense never moves.
//   5. (a03) Quick start: after adding a helper, "Add another" in the same step.
//   6. (a07) Wages before the app: a guess says what an error changes (only the unemployment tax lines).
//   7. (a07) Pay schedule: picking a line fills the payday days box from it; no lead warning until a service is picked.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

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

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.clock.install({ time: new Date(2026, 11, 27, 10) });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, {
    timeout: 60000,
  });
  await page.waitForFunction(
    () => SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales && SSApp.facts && SSApp.books && window.SSJune,
    null,
    { timeout: 20000 },
  );
  await page.evaluate(() => SSShifts.ensure());
  const go = async (hash, tier, wait) => {
    await page.evaluate(
      ([h, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = '#/x';
        location.hash = h;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(wait || 1000);
  };
  const text = () => page.locator('main').innerText();
  const shot = async (n, sel) => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    if (sel)
      await page
        .locator(sel)
        .first()
        .screenshot({ path: path.join(OUT, n + '.png') })
        .catch(() => {});
    else await page.screenshot({ path: path.join(OUT, n + '.png') });
  };
  const flat = x => String(x || '').replace(/\s+/g, ' ').trim();
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };

  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  await page.evaluate(async () => {
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    await SSApp.facts.set('business.state', 'WI');
    await SSApp.facts.set('business.year_started', 2025);
    const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.cashflow = S.cashflow || {};
    S.cashflow[S.site] = Object.assign(S.cashflow[S.site] || {}, { days: {}, demoSeeded: true });
    SSApp.save(true);
  });

  // ---------- 1. Tax year opens on the year with typed months ----------
  await step('1', async () => {
    await page.evaluate(async () => {
      const S = SSApp.state();
      delete S.booksYear;
      delete S.booksYearAt;
      const by = {};
      // a02: opened April 2025, every month since typed (round 29 only moved to last year when it had empty months)
      S.tax = Object.assign({}, S.tax, { opened: '2025-04-01' });
      for (let m = 4; m <= 12; m++) by['2025-' + String(m).padStart(2, '0')] = 20000;
      for (const y of [2024, 2025, 2026]) {
        const Y = await SSApp.books.DB.year(y);
        Y.salesTypedBy = y === 2025 ? { [S.site]: by } : {};
        delete Y.salesTyped;
        await SSApp.books.DB.saveYear(y, Y);
      }
      SSApp.save(true);
    });
    await go('#/books', 'owner', 2500);
    const yr = await page.inputValue('main select.bkyear');
    ok(yr === '2025', '1. nothing typed for 2026: Tax year opens on 2025 (' + yr + ')');
    ok(/Sales by month for 2025/.test(await text()), '1. Sales by month for 2025');
    ok((await page.locator('main .bkother').count()) === 0, '1. no "is saved" line on the year with the months');
    await page.selectOption('main select.bkyear', '2026');
    await page.waitForTimeout(2500);
    const line = flat(await page.locator('main .bkother').innerText().catch(() => ''));
    ok(line === 'Your 2025 is saved: 9 months typed. Show 2025 ›', '1. on 2026: "' + line + '"');
    await shot('owner-w30-year', 'main .bkother');
    await page.locator('main .bkother button').click();
    await page.waitForTimeout(2500);
    ok((await page.inputValue('main select.bkyear')) === '2025' && /Sales by month for 2025/.test(await text()), '1. Show 2025 opens 2025');
    await page.evaluate(async () => {
      const Y = await SSApp.books.DB.year(2025);
      Y.salesTypedBy = {};
      await SSApp.books.DB.saveYear(2025, Y);
      delete SSApp.state().booksYear;
      delete SSApp.state().booksYearAt;
    });
  });

  // ---------- 2. Starter version ----------
  await step('2', async () => {
    await go('#/whatittakes', 'owner', 1000);
    const t = await text();
    ok(/Starter version: checklists and guides made for that kind of business are coming\. Money and tax numbers work the same for every store\./.test(t), '2. What it takes says what is coming');
    ok(!/money numbers/i.test(t), '2. no "money numbers ... still being written"');
    const id = await page.evaluate(() => Object.keys(SSApp.D.BUSINESS_TYPES).find(k => SSApp.D.BUSINESS_TYPES[k].depth === 'starter'));
    if (id) {
      await go('#/whatittakes/' + id, 'owner', 1000);
      const p = await text();
      ok(/Checklists, guides and startup numbers made for this kind of business are coming/.test(p) && /Money and tax numbers in the app work the same for every store/.test(p), '2. a starter kind page says the same');
    }
  });

  // ---------- 4. Expenses: rent month asked, Add expense still ----------
  await step('4', async () => {
    await go('#/expenses', 'owner', 1500);
    const y = () => page.evaluate(() => document.querySelector('main form button[type=submit]').getBoundingClientRect().top + scrollY);
    await shot('owner-w30-expense-other', 'main form');
    const y0 = await y();
    await page.selectOption('main form select[name=cat]', 'Rent or mortgage');
    await page.waitForTimeout(200);
    const y1 = await y();
    ok(y0 === y1, '4. picking Rent does not move Add expense (' + y0 + ', ' + y1 + ')');
    ok((await page.locator('main label.covers').innerText()).startsWith('Which month is this rent for?'), '4. asks "Which month is this rent for?"');
    ok((await page.inputValue('main select[name=covers]')) === '', '4. no month picked for you');
    await page.locator('main .covslot').scrollIntoViewIfNeeded();
    await page.evaluate(() => scrollBy(0, 200));
    await shot('owner-w30-expense-rent');
    await page.fill('main form input[name=amt]', '1850');
    const n = await page.evaluate(() => SSApp.state().exp.length);
    await clearToasts();
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(500);
    ok((await page.evaluate(() => SSApp.state().exp.length)) === n && /Which month is this rent for\?/.test(await toasts()), '4. no month: not saved, it asks (' + (await toasts()) + ')');
    await page.selectOption('main select[name=covers]', '2027-01');
    await page.click('main form button[type=submit]');
    await page.waitForTimeout(800);
    const x = await page.evaluate(() => SSApp.state().exp.slice(-1)[0]);
    ok(x.cat === 'Rent or mortgage' && x.covers === '2027-01', '4. saved for January 2027');
    await page.selectOption('main form select[name=cat]', 'Utilities');
    await page.waitForTimeout(200);
    ok((await page.locator('main label.covers').innerText()).startsWith('Which month is this bill for?'), '4. utilities: "Which month is this bill for?"');
  });

  // ---------- 5. Quick start: Add another ----------
  await step('5', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.setup[S.site].quick = { step: 2 }; SSApp.save(true); });
    await go('#/start', 'owner', 1200);
    await page.fill('main input[aria-label="Their name"]', 'Kylie');
    await page.fill('main input[aria-label^="Their PIN"]', '4826');
    await page.locator('main button', { hasText: /^Add$/ }).click();
    await page.waitForTimeout(800);
    const t = await text();
    ok(/Added Kylie ✓/.test(t) && (await page.locator('main button', { hasText: 'Add another' }).count()) === 1, '5. "Added Kylie ✓" with Add another');
    await shot('owner-w30-another');
    await page.locator('main button', { hasText: 'Add another' }).click();
    await page.waitForTimeout(600);
    ok(/Add another person who helps you/.test(await text()) && (await page.inputValue('main input[aria-label="Their name"]')) === '', '5. Add another opens an empty form in the same step');
    await page.fill('main input[aria-label="Their name"]', 'Theo');
    await page.fill('main input[aria-label^="Their PIN"]', '5937');
    await page.locator('main button', { hasText: /^Add$/ }).click();
    await page.waitForTimeout(800);
    ok(/Added Theo ✓/.test(await text()) && /Kylie/.test(await text()), '5. second helper added, both named');
    await page.locator('main button', { hasText: 'Next ›' }).click();
    await page.waitForTimeout(600);
    ok(/What rings up your sales\?/.test(await text()), '5. Next goes on to the register step');
    await page.evaluate(() => { const S = SSApp.state(); S.setup[S.site].quick = { step: 4, done: true }; SSApp.save(true); });
  });

  // ---------- 6. Wages before the app: what a wrong guess changes ----------
  await step('6', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(), p = S.shifts.team[S.site].find(x => x.tier !== 'owner');
      S.payroll = S.payroll || {};
      S.payroll.people = S.payroll.people || {};
      S.payroll.people[p.id] = Object.assign({}, S.payroll.people[p.id], { before: { 2026: 900 }, beforeEst: { 2026: true } });
      SSApp.save(true);
    });
    await go('#/payrollpaid', 'owner', 1500);
    await page.evaluate(() => { const d = document.querySelector('main details.beforeapp'); if (d) d.open = true; });
    const est = flat(await page.locator('main .beforeest').innerText().catch(() => ''));
    ok(/only the unemployment tax lines change, usually by a few dollars\. Pay and take-home don't\./.test(est), '6. the estimate says what an error changes: "' + est.slice(0, 160) + '"');
  });

  // ---------- 7. Pay schedule ----------
  await step('7', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      delete S.pay.period;
      delete S.payPer;
      S.payroll = Object.assign({}, S.payroll, { settings: { provider: 'gusto' }, runs: [] });
      // the a07 store: pay typed in Expenses on Nov 15 and Nov 30 (a guess of twice a month, paid on the last day)
      S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll');
      ['2026-11-15', '2026-11-30'].forEach((d, i) => S.exp.push({ id: 'ow30p' + i, site: S.site, date: d, cat: 'Payroll', amt: 2400 }));
      SSApp.save(true);
    });
    await go('#/payperiod', 'owner', 1500);
    await page.evaluate(() => { document.querySelectorAll('main details').forEach(d => d.querySelector('form.grid') && (d.open = true)); });
    const lines = await page.locator('main fieldset.ppdates label').allInnerTexts();
    const i = lines.findIndex(l => /Every two weeks: Dec 13–26, payday Dec 28/.test(l));
    ok(i >= 0, '7. a line "Every two weeks: Dec 13–26, payday Dec 28" (' + lines.join(' / ') + ')');
    if (i >= 0) {
      await page.locator('main fieldset.ppdates input').nth(i).check();
      await page.waitForTimeout(300);
      const lag = await page.inputValue('main input[name=lag]');
      ok(lag === '2', '7. picking it fills "days after" with 2 (' + lag + ')');
    }
    await page.fill('main input[name=lag]', '0');
    await page.dispatchEvent('main input[name=lag]', 'input');
    await page.waitForTimeout(300);
    ok(!flat(await page.locator('main .leadwarn').innerText().catch(() => '')), '7. no payroll service picked: no lead warning');
    await shot('owner-w30-paysched');
    await page.evaluate(() => { SSApp.state().payroll.settings.picked = true; SSApp.save(true); });
    await go('#/payperiod', 'owner', 1500);
    await page.fill('main input[name=lag]', '0');
    await page.dispatchEvent('main input[name=lag]', 'input');
    await page.waitForTimeout(300);
    ok(/Gusto's 4-day lead/.test(await page.locator('main .leadwarn').textContent()), '7. Gusto picked: the lead warning shows');
    await page.evaluate(() => { SSApp.state().payroll.settings.provider = 'self'; SSApp.save(true); });
    await go('#/payperiod', 'owner', 1500);
    await page.fill('main input[name=lag]', '0');
    await page.dispatchEvent('main input[name=lag]', 'input');
    await page.waitForTimeout(300);
    ok(!flat(await page.locator('main .leadwarn').textContent()), '7. "We do payroll ourselves": no lead warning');
  });

  // ---------- 3. Finish setup: one line on where records are kept (a signed-in store, faked) ----------
  await step('3', async () => {
    const t0 = await (async () => { await go('#/golive', 'owner', 1200); return text(); })();
    ok(!/saved on/.test(t0), '3. the sample store says nothing about a server');
    await page.evaluate(() => {
      window.__sb = SSApp.sb;
      window.__demo = SSApp.demo;
      SSApp.sb = { rpc: async () => ({ data: null, error: { message: 'x' } }), functions: { invoke: async () => ({ error: { message: 'x' } }) } };
      SSApp.demo = false;
      SSApp.myRole = 'owner';
    });
    await go('#/golive', 'owner', 1500);
    const line = flat(await page.locator('main .gosafe').innerText().catch(() => ''));
    ok(/^Your store's records are saved on (our|your store's) server, so every signed-in phone sees them\. Download a copy is an extra copy for you\.$/.test(line), '3. "' + line + '"');
    ok(!/backup/i.test(line), '3. no backup promise');
    ok((await page.locator('main details.techfold').count()) === 0 || !(await page.locator('main details.techfold').getAttribute('open')), '3. the tech fold stays closed');
    await shot('owner-w30-golive');
    await page.evaluate(() => { SSApp.sb = window.__sb; SSApp.demo = window.__demo; delete SSApp.myRole; });
  });

  ok(!errs.length, 'no page errors (' + errs.join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
