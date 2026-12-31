// Run: node tests/payroll-w14-test.js [screenshot folder]
// Anchor 3 (a07): payroll for a store that paid people before the app, in the demo store.
//   1. Wages paid before the app: until known, totals say "pay runs in this app only" and unemployment "May be high";
//      Payroll expenses from the old payroll are named; typed amounts count toward the FUTA and state caps.
//   2. A payday that passed with no pay run saved leads Today's Needs you.
//   3. Mark as paid asks the day it left the bank; the expenses use that day.
//   4. A time fix line on Pay period names the person and the shift date.
//   5. No developer text on Setup; the "run the store alone" line only with no team.
//   6. A saved run shows one due line for its taxes (federal deposit by schedule, 941 by quarter).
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
  // Wednesday Dec 23, 2026, 9 PM: the sample shifts before today are clock punches.
  await ctx.clock.install({ time: new Date(2026, 11, 23, 21) });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, {
    timeout: 60000,
  });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.payroll && SSApp.payPeriods, null, {
    timeout: 20000,
  });
  await page.evaluate(() => SSShifts.ensure());
  const go = async hash => {
    await page.evaluate(h => {
      SSApp.state().tier = 'owner';
      location.hash = h;
      SSApp.route();
    }, hash);
    await page.waitForTimeout(600);
  };
  const text = () => page.locator('main').innerText();
  const shot = async n => {
    if (OUT) {
      fs.mkdirSync(OUT, { recursive: true });
      await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
    }
  };

  // Weekly pay, Sunday Dec 13 to Saturday Dec 19, payday Monday Dec 21 (2 days): passed, nothing saved.
  // The schedule was set before that payday. Old payroll shows as a Payroll expense in March.
  await page.evaluate(() => {
    const S = SSApp.state();
    S.pay = S.pay || {};
    S.pay.period = { freq: 'weekly', anchor: '2026-12-13', lag: 2, at: '2026-12-01', ok: true };
    delete S.payPer;
    S.payroll = { settings: { provider: 'self' }, runs: [] };
    S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll');
    S.exp.push({ id: 'old1', site: S.site, date: '2026-03-31', cat: 'Payroll', amt: 9000, payee: 'Old payroll', status: 'ok' });
    SSApp.save();
  });

  // ---------- 2. overdue payday on Today ----------
  let t0;
  const needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t));
  ok(/^Payday Dec 21.* has passed: no pay run saved/.test(needs[0] || ''), 'overdue payday leads Needs you (' + needs[0] + ')');
  await go('#/home');
  // a brand-new demo store shows only Connect Shopify until the quick start is hidden
  if (await page.locator('main button:has-text("Hide the quick start")').count()) {
    await page.click('main button:has-text("Hide the quick start")');
    await go('#/home');
  }
  t0 = await page.locator('main .needs').first().innerText();
  ok(/Payday Dec 21.* has passed/.test(t0), 'and shows on Today');

  // ---------- 1. year-to-date before the app ----------
  await go('#/payroll');
  let t = await text();
  // anchor 7 (a07): with old Payroll expenses, a step at the top asks first, and both lines say "not final"
  ok((t.match(/Not final until "Before this pay run"/g) || []).length === 2 && /Before this pay run/.test(t), 'both unemployment lines say "not final" until earlier wages are in');
  await go('#/payrollpaid');
  t = await text();
  ok(/Wages so far this year \(pay runs in this app only\)/.test(t), 'the year total says pay runs in this app only');
  ok(/Expenses show \$9,000\.00 of Payroll in 2026 that no pay run here made/.test(t), 'old Payroll expenses are named');
  await shot('w14-before-app');
  const ids = await page.evaluate(() => {
    const S = SSApp.state();
    return S.shifts.team[S.site].filter(p => p.tier !== 'owner').map(p => p.id);
  });
  // first person past both caps, the rest at 0
  for (const id of ids) await page.fill('main .beforeapp input[name="' + id + '"]', id === ids[0] ? '15000' : '0');
  await page.click('main button:has-text("Save wages before the app")');
  await page.waitForTimeout(500);
  t = await text();
  ok(/^Wages so far this year$/m.test(t) && !/pay runs in this app only\)/.test(t.split('By quarter')[0]), 'saved: the plain title is back');
  ok(/\$15,000\.00 \(\$15,000\.00 before the app/.test(t), 'the person shows the wages before the app');
  const cost = await page.evaluate(id => {
    const P = SSApp.payroll;
    return P.employerCost([{ id, gross: 500 }], '2026', null);
  }, ids[0]);
  ok(cost.futa === 0 && cost.suta === 0, 'past both caps: no FUTA or state unemployment on more pay');
  await go('#/payroll');
  ok(!/May be high|Not final until/.test(await text()), 'no "not final" once the year is known');

  // ---------- 6 and 3. save, due line, mark as paid ----------
  await page.click('main button:has-text("Save this pay run")');
  await page.waitForTimeout(500);
  t = await text();
  ok(
    /Taxes for this pay: federal deposit by Jan 15, 2027 \(monthly depositor: by the 15th of next month\)(: employer share [^·]+)? · Form 941 for Q4 by Feb 1, 2027/.test(t), // w22: doing it yourself adds the deposit sum
    'one due line: monthly deposit and 941 by quarter',
  );
  ok(await page.locator('main input[name=on]').count(), 'Mark as paid asks the day it left the bank');
  await shot('w14-run-due');
  await page.fill('main input[name=on]', '2026-12-22');
  await page.click('main button:has-text("Mark as paid")');
  await page.waitForTimeout(500);
  const ex = await page.evaluate(() => SSApp.state().exp.filter(x => String(x.src || '').startsWith('payroll:')).map(x => x.date));
  ok(ex.length && ex.every(d => d === '2026-12-22'), 'expenses use the day it left the bank (' + ex.join(',') + ')');
  ok(/Paid Dec 22, 2026 \(payday Dec 21, 2026\)/.test(await text()), 'the run says when it was paid and its payday');
  const sw = await page.evaluate(() => {
    const P = SSApp.state().payroll;
    P.settings.dep = 'semiweekly';
    // Tuesday payday -> the next Friday; Thursday -> the next Wednesday
    const a = SSApp.payroll.taxDueLine({ payday: '2026-12-22' }).textContent,
      b = SSApp.payroll.taxDueLine({ payday: '2026-12-17' }).textContent;
    delete P.settings.dep;
    return [a, b];
  });
  ok(/deposit by Dec 28, 2026/.test(sw[0]) && /deposit by Dec 23, 2026/.test(sw[1]), 'semiweekly dates (' + sw.join(' | ') + ')');
  ok(!(await page.evaluate(() => SSApp.payroll.overdue().length)), 'the overdue line is gone once saved');

  // ---------- 4. time fix line ----------
  await page.evaluate(() => {
    const S = SSApp.state(),
      pu = S.shifts.punches[S.site].find(p => p.out && SSShifts.dayOf(p.in) >= '2026-12-20');
    pu.edits = [{ was: { in: pu.in, out: new Date(new Date(pu.out).getTime() + 3600000).toISOString() }, by: 'Owner', at: new Date().toISOString() }];
    SSApp.save();
  });
  await go('#/payperiod');
  if (!/Time fix/.test(await text())) {
    await page.click('main button:has-text("Later ›")').catch(() => {});
    await page.waitForTimeout(400);
  }
  const fix = await page.locator('main .fixline').first().innerText().catch(() => '');
  ok(/^Time fix, [A-Z][a-z]+, shift Dec 2\d: Clock-out /.test(fix), 'the fix line has the name and shift date (' + fix + ')');

  // ---------- 5. no developer text; the alone line ----------
  await go('#/payrollsetup');
  t = await text();
  ok(!/app\/payroll\.js|RATES/.test(t), 'no developer text on Setup');
  ok(/Federal deposit schedule/.test(t), 'Setup asks the deposit schedule');
  await go('#/payroll');
  ok(!/run the store alone/.test(await text()), 'with a team, no "run the store alone" line');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
