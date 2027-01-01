// Run: node tests/owner-w39-test.js [screenshot folder]
// fixw39 (anchor 27: a02, a05, a07 + security follow-ups), in the demo store, Monday Dec 28, 2026:
//   1. (a02) Today's sales, for a store open before this month with no earlier days typed: "Have last year on paper by
//      month? Type month totals ›" (#/books/months). Quick start step 1 says it when the opening day is before this year.
//   2. (a02) Start here: "I use another register or paper" is a button beside Connect Shopify.
//   3. (a05) A clock-in on a day with no shift (in a store that uses the Schedule) and no sales: "clock-in on a day with
//      no shift (Sam): real?" with "Not a real shift ›" and "It was open: type sales ›". A clock-in marked not real
//      is not a worked day.
//   4. (security) a clock-in marked not real never holds a pay run (figure().open); marking it after "These hours look
//      right" says "changed since".
//   5. (a07) A run paid after payday: "Paid 13 days after payday."
//   6. (a07) "Pay through Nov 30, 2026 is in Expenses" (the last payroll expense), not the day the schedule was saved.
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
const flat = x => String(x || '').replace(/\s+/g, ' ').trim();

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date(2026, 11, 28, 10) });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales && SSApp.books && window.SSShifts && SSApp.payroll,
    null,
    { timeout: 60000 },
  );
  await page.evaluate(() => SSShifts.ensure());
  const go = async (hash, tier, wait) => {
    await page.evaluate(
      ([hs, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(wait || 1500);
  };
  const text = async s => flat(await page.locator(s || 'main').first().innerText().catch(() => ''));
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
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const needs = () => page.evaluate(() => SSAreas.needsList().map(x => x.t));

  // A store with no register sync, opened in 2024, no sales typed; Sam and Kayla hourly.
  const reset = () =>
    page.evaluate(async () => {
      if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
      await SSApp.facts.set('business.state', 'wisconsin');
      const S = SSApp.state(),
        site = S.site;
      S.setup[site] = Object.assign({}, S.setup[site], { pos: 'none', quick: { done: true } });
      S.exp = [];
      S.cashflow = S.cashflow || {};
      Object.keys(S.cashflow).forEach(k => S.cashflow[k] && (S.cashflow[k].days = {}));
      S.cashflow[site] = Object.assign(S.cashflow[site] || {}, { days: {}, accounts: [], demoSeeded: true });
      S.tax = Object.assign({}, S.tax, { opened: '2024-03-01' });
      const own = (S.shifts.team[site] || []).filter(p => p.tier === 'owner');
      S.shifts.team[site] = own.concat([
        { id: 'w39s', n: 'Sam', tier: 'staff' },
        { id: 'w39k', n: 'Kayla', tier: 'staff' },
      ]);
      S.pay = Object.assign({}, S.pay, { people: { w39s: { rate: 15 }, w39k: { rate: 14 } } });
      S.shifts.punches[site] = [];
      S.shifts.sched[site] = [];
      S.shifts.closed = {};
      SSApp.save(true);
    });

  // ---------- 1. month totals from Today's sales and Quick start ----------
  await step('1', async () => {
    await reset();
    await go('#/sales', 'owner', 2000);
    const pl = await text('main .paperline');
    ok(pl === 'Have last year on paper by month? Type month totals ›', '1. Today\'s sales: "' + pl + '"');
    ok((await page.locator('main .paperline a').getAttribute('href')) === '#/books/months', '1. it opens the month boxes');
    await shot('w39-paper', 'main .paperline');
    await go('#/sales', 'manager', 1500);
    ok((await page.locator('main .paperline').count()) === 0, '1. not for managers (Tax year is the owner\'s)');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.cashflow[S.site].days['2026-11-20'] = { total: 300, tax: 15 };
      SSApp.save(true);
    });
    await go('#/sales', 'owner', 1500);
    ok((await page.locator('main .paperline').count()) === 0, '1. gone once an earlier day is typed');
    // Quick start step 1
    await page.evaluate(() => {
      const S = SSApp.state(),
        st = (S.setup[S.site] = S.setup[S.site] || {});
      st.quick = { step: 0, way: 0 };
      SSApp.save(true);
    });
    await go('#/start', 'owner', 1500);
    const od = page.locator('main input[aria-label="Day the store opened"]');
    if (await od.count()) {
      await page.locator('main .qs label.checkrow:has-text("Open now") input').check();
      await od.fill('2025-04-01');
      await od.dispatchEvent('change');
      await page.waitForTimeout(200);
      ok(await page.locator('main .qspaper').isVisible(), '1. Quick start: opened before this year shows the line');
      ok(/Have last year on paper by month\? Type month totals ›/.test(await text('main .qspaper')), '1. same words');
      await od.fill('2026-06-01');
      await od.dispatchEvent('change');
      await page.waitForTimeout(200);
      ok(!(await page.locator('main .qspaper').isVisible()), '1. opened this year: no line');
    } else ok(false, '1. Quick start step 1 has the opening day box');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.setup[S.site].quick = { done: true };
      SSApp.save(true);
    });
  });

  // ---------- 2. Start here: an equal button beside Connect Shopify ----------
  await step('2', async () => {
    const r = await page.evaluate(() => {
      const S = SSApp.state(),
        st = (S.setup[S.site] = S.setup[S.site] || {}),
        was = { pos: st.pos, type: st.type, quick: st.quick },
        q = SSApp.quickStartLeft;
      st.type = 'bookstore';
      delete st.pos;
      SSApp.quickStartLeft = () => ({ step: 0, of: 5 });
      const x = SSRamp.nextUp();
      SSApp.quickStartLeft = q;
      Object.assign(st, was);
      if (was.pos === undefined) delete st.pos;
      return x && { t: x.t, choices: (x.choices || []).map(c => c[0] + ' ' + c[1]) };
    });
    ok(
      r && r.t === 'Which register do you use?' && r.choices.join('|') === 'Shopify #/shopify|Another register or paper #/start|None yet #/start',
      '2. Which register: three equal choices: ' + JSON.stringify(r),
    );
    const js = fs.readFileSync(path.join(ROOT, 'app/june.js'), 'utf8');
    ok(/x\.altBtn \? 'btn ghost nextalt'/.test(js), '2. drawn as a button the same size');
  });

  // ---------- 3. a clock-in on a day with no shift ----------
  await step('3', async () => {
    await reset();
    await page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site;
      // the store uses the Schedule (shifts on other days), none on Sun Dec 27; sales typed for Dec 1 to 26
      S.shifts.sched[site] = [{ id: 'w39a', date: '2026-12-26', start: '10:00', end: '16:00', who: 'Kayla' }];
      for (let d = 1; d <= 26; d++) S.cashflow[site].days['2026-12-' + String(d).padStart(2, '0')] = { total: 500, tax: 25 };
      S.shifts.punches[site].push({
        id: 'w39p1',
        pid: 'w39s',
        who: 'Sam',
        in: new Date(2026, 11, 27, 12, 2).toISOString(),
        out: new Date(2026, 11, 27, 12, 9).toISOString(),
        brk: 0,
        via: 'tablet',
      });
      SSApp.save(true);
    });
    await go('#/home', 'owner', 2000);
    const want = 'Sun Dec 27: clock-in on a day with no shift (Sam): real?';
    const n = await needs();
    ok(n.includes(want), '3. Needs you: "' + (n.find(t => /Dec 27/.test(t)) || n.slice(0, 3).join(' | ')) + '"');
    ok(!n.some(t => /Sam worked, no sales typed/.test(t)), '3. not "Sam worked, no sales typed"');
    await go('#/money', 'owner', 3000);
    const ml = await text('main .workednoshift');
    ok(ml === want + ' Not a real shift › / It was open: type sales ›', '3. Money: "' + ml + '"');
    ok(
      (await page.locator('main .workednoshift a').first().getAttribute('href')) === '#/timesheets/fix.w39p1' &&
        (await page.locator('main .workednoshift a').nth(1).getAttribute('href')) === '#/sales/2026-12-27',
      '3. Not a real shift opens that clock-in; It was open opens that day',
    );
    await shot('w39-noshift', 'main .workednoshift');
    await page.locator('main .workednoshift a', { hasText: 'Not a real shift' }).click();
    await page.waitForTimeout(1500);
    ok(await page.locator('main details.notreal').first().evaluate(d => d.open).catch(() => false), '3. Timesheets opens with "Not a real shift?" unfolded');
    await page.fill('main details.notreal input[name=nrwhy]', 'Test tap');
    await page.locator('main details.notreal button[type=submit]').click();
    await page.waitForTimeout(800);
    ok(!(await needs()).some(t => /Dec 27/.test(t)), '3. marked not real: no line for Dec 27');
    // a day with a shift keeps the old words
    await page.evaluate(() => {
      const S = SSApp.state();
      delete S.shifts.punches[S.site][0].notReal;
      S.shifts.sched[S.site].push({ id: 'w39b', date: '2026-12-27', start: '12:00', end: '16:00', who: 'Sam' });
      SSApp.save(true);
    });
    await go('#/home', 'owner', 1500);
    ok((await needs()).includes('Sun Dec 27: Sam worked, no sales typed · Type them'), '3. with a shift that day: "Sam worked, no sales typed"');
  });

  // ---------- 4. security: not-real clock-ins and pay ----------
  await step('4', async () => {
    const r = await page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site,
        pu = S.shifts.punches[site];
      pu.length = 0;
      // an open clock-in from Dec 2, never clocked out, marked not real
      pu.push({ id: 'w39o', pid: 'w39s', who: 'Sam', in: new Date(2026, 11, 2, 9).toISOString(), out: null, brk: 0 });
      pu.push({ id: 'w39c', pid: 'w39k', who: 'Kayla', in: new Date(2026, 11, 3, 9).toISOString(), out: new Date(2026, 11, 3, 15).toISOString(), brk: 0 });
      const per = { start: '2026-12-01', end: '2026-12-15' };
      const before = SSApp.payroll.figure(per).open.length;
      pu[0].notReal = { by: 'Owner', byId: null, at: new Date().toISOString(), why: 'test' };
      const after = SSApp.payroll.figure(per).open.length;
      // "These hours look right" at 9 AM, then marked not real at 10 AM
      const o = { from: '2026-12-01', to: '2026-12-15', by: 'Owner', at: new Date(2026, 11, 28, 9).toISOString() };
      const say0 = SSApp.hoursOk.say(o);
      pu[1].notRealLog = [{ on: true, by: 'Owner', at: new Date(2026, 11, 28, 10).toISOString(), why: 'test' }];
      pu[1].notReal = { by: 'Owner', byId: null, at: new Date(2026, 11, 28, 10).toISOString(), why: 'test' };
      const say1 = SSApp.hoursOk.say(o);
      pu.length = 0;
      SSApp.save(true);
      return { before, after, say0, say1 };
    });
    ok(r.before === 1 && r.after === 0, '4. a not-real open clock-in no longer holds the pay run (' + r.before + ' -> ' + r.after + ')');
    ok(!/changed since/.test(r.say0) && /changed since$/.test(r.say1), '4. marking it after the check: "' + r.say1 + '"');
  });

  // ---------- 5 and 6. payroll: paid late, and the real cut-off ----------
  await step('5', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site;
      S.pay.period = { freq: 'semimonthly', anchor: '2026-11-01', lag: 0, at: '2026-12-28', ok: true };
      delete S.payPer;
      S.payroll = { settings: { provider: 'gusto', picked: true }, runs: [], people: {} };
      S.exp = [
        { id: 'e1', site, date: '2026-11-15', cat: 'Payroll', amt: 1500, payee: 'Payroll' },
        { id: 'e2', site, date: '2026-11-30', cat: 'Payroll', amt: 1600, payee: 'Payroll' },
      ];
      SSApp.save(true);
    });
    await go('#/payroll/per.2026-12-01', 'owner', 1500);
    const t = await text();
    ok(/Pay through Nov 30, 2026 is in Expenses \(\$3,100\.00 in 2026\)\./.test(t) && !/Pay before Dec 28/.test(t), '6. "Pay through Nov 30, 2026 is in Expenses"');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.payroll.runs.push({
        id: 'w39r',
        site: S.site,
        start: '2026-12-01',
        end: '2026-12-15',
        payday: '2026-12-15',
        rows: [],
        made: new Date(2026, 11, 28, 9).toISOString(),
        status: 'paid',
        paid: { gross: 1000, tax: 110, fee: 0, on: '2026-12-28', at: new Date().toISOString() },
      });
      SSApp.save(true);
    });
    await go('#/payroll/per.2026-12-01', 'owner', 1500);
    const pl = await text('main .paidlate');
    ok(pl === 'Paid 13 days after payday.', '5. "' + pl + '"');
    await shot('w39-paidlate', 'main .paidlate');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.payroll.runs[0].paid.on = '2026-12-15';
      SSApp.save(true);
    });
    await go('#/payroll/per.2026-12-01', 'owner', 1500);
    ok((await page.locator('main .paidlate').count()) === 0, '5. paid on payday: no line');
  });

  ok(!errs.length, 'no page errors (' + errs.join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
