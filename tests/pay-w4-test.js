// Run: node tests/pay-w4-test.js [screenshot folder]
// Wave 4 (zv281, zv283, zv285, zv286; council r122 item 19), in the demo store:
//   A. A sick day recorded on Timesheets shows on Pay period and in its file once, with paid sick hours in the pay.
//   B. Wording: a manager who set the pay schedule is told "Set by you on <date>. ... To change it, ask the owner.";
//      the owner is never told to ask the owner; a period with no hours asks "Was the time clock in use then?".
//   C. Drawer counts: a late count shows in the list, marked late, with the expected cash and over or short when that
//      day's cash sales were typed; the time prints once; the Show picker lists people.
//   D. Someone who left stays on Pay period through the period with their last day; the leaving checklist's
//      "Final pay and their file" opens a final pay card for them.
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  // The shifts it makes end at 8 PM, and the last pay period stops being the one to pay after its payday (a Thursday):
  // run on a Wednesday at 9 PM, whatever the real day is.
  await ctx.clock.install({ time: new Date(2026, 11, 23, 21) });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, {
    timeout: 60000,
  });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.payPeriods, null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  const go = async (hash, tier) => {
    await page.evaluate(
      ([h, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = h;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(500);
  };
  const text = () => page.locator('main').innerText();
  const shot = async n => {
    if (OUT) {
      fs.mkdirSync(OUT, { recursive: true });
      await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
    }
  };

  // Every two weeks; the period running now is the one we look at (Later › from the period to pay now).
  const plan = await page.evaluate(() => {
    const t = SSApp.isoDay(new Date()),
      dow = new Date(t + 'T12:00:00').getDay(),
      sun = SSApp.addDays(t, -dow);
    // lag 13: the last period's payday (its Saturday + 13) is always today or later, so the period to pay now is the
    // empty last one on any weekday (with lag 5 the test failed on Fridays and Saturdays, when that payday had passed)
    return { today: t, start: sun, end: SSApp.addDays(sun, 13), lag: 13, mon: SSApp.addDays(sun, 1) };
  });

  // ---------- B. the pay schedule wording ----------
  await page.evaluate(() => {
    const s = SSApp.state();
    delete (s.pay || {}).period;
    if (s.payroll && s.payroll.settings) ['freq', 'anchor', 'lag'].forEach(k => delete s.payroll.settings[k]);
  });
  await go('#/payperiod', 'owner');
  let t = await text();
  ok(/First, the pay schedule/.test(t) && !/Ask the owner/i.test(t), 'the owner is not told to ask the owner');
  await go('#/payperiod', 'manager');
  // Dec 27 (a09): the pay schedule is the owner's call: a manager gets no picker
  ok(/The owner hasn't set the pay schedule yet/.test(await text()) && !(await page.locator('main select[name=freq]').count()), 'a manager is told the owner sets it');
  // a schedule a manager set before (not confirmed yet), with no clock-ins before this period
  await page.evaluate(p => {
    const S = SSApp.state();
    S.shifts.punches[S.site] = S.shifts.punches[S.site].filter(x => SSShifts.dayOf(x.in) >= p.start);
    SSApp.payPeriods.setSched({ freq: 'biweekly', anchor: p.start, lag: p.lag });
  }, plan);
  await go('#/payperiod', 'manager');
  t = await page.locator('main').textContent();
  ok(/Set by you on .*\. Not confirmed by the owner yet\. To change it, ask the owner\./.test(t), 'the manager sees who set it and that the owner changes it');
  ok(!(await page.locator('main button', { hasText: 'Save the pay schedule' }).count()), 'no Save the pay schedule for a manager');
  ok(!/Only the owner can change/.test(t), 'the old line is gone');
  ok(/No clock-ins in .*Was the time clock in use then\?/.test(t), 'an empty period asks if the time clock was in use');
  await go('#/payperiod', 'owner');
  t = await text();
  ok(!/ask the owner/i.test(t), 'the owner is never told to ask the owner on Pay period');
  await go('#/timesheets', 'owner');
  ok(!/ask the owner/i.test(await text()), 'nor on Timesheets');

  // ---------- A. a sick day from Timesheets ----------
  const rate = await page.evaluate(p => {
    const S = SSApp.state(),
      site = S.site,
      X = S.shifts,
      sam = X.team[site].find(x => x.n === 'Sam (sample)');
    X.punches[site] = X.punches[site].filter(x => SSShifts.dayOf(x.in) < p.start || SSShifts.dayOf(x.in) > p.end);
    X.away = X.away || {};
    X.away[site] = [{ id: 'w4s', who: sam.n, pid: sam.id, date: p.mon, why: 'sick', hours: 4, at: new Date().toISOString() }];
    // the same day also marked out on the schedule: still one record
    X.sched[site].push({
      id: 'w4sh',
      date: p.mon,
      start: '10:00',
      end: '14:00',
      who: null,
      out: { who: sam.n, why: 'sick', at: new Date().toISOString() },
    });
    SSApp.save();
    return sam.rate || (S.pay && S.pay.people && S.pay.people[sam.id] && S.pay.people[sam.id].rate) || 0;
  }, plan);
  // the period running now, one tap from the period to pay
  await go('#/payperiod', 'manager');
  if (!/This pay period/.test(await text())) {
    await page.click('main button:has-text("Later ›")');
    await page.waitForTimeout(400);
  }
  t = await text();
  const fx = await page.locator('main .card', { hasText: 'Fixes and days off' }).last().innerText();
  ok((fx.match(/Out sick /g) || []).length === 1, 'the sick day shows once in Fixes and days off');
  const row = await page.locator('main table tr', { hasText: 'Sam (sample)' }).first().innerText();
  ok(/Sick|Out sick/.test(row) && /4 h paid/.test(row), 'the table row says sick, with paid hours (' + row.replace(/\s+/g, ' ') + ')');
  ok(row.includes('$' + (4 * rate).toFixed(2)) || rate === 0, 'paid sick hours are in the pay');
  await shot('w4-pay-sick');
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.click('main button:has-text("Download for payroll (.csv)")'),
  ]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok(/Paid sick or time off hours/.test(csv), 'the file has a paid sick hours column');
  const samLine = csv.split('\n').find(l => l.includes('Sam (sample)')) || '';
  ok(/,0,0,4,/.test(samLine) && /Out sick/.test(samLine), 'the file has the sick day and its paid hours (' + samLine + ')');

  // ---------- C. drawer counts ----------
  const day = await page.evaluate(() => {
    const S = SSApp.state(),
      d = SSApp.addDays(SSApp.isoDay(new Date()), -2);
    SSApp.tillSeedDemo && SSApp.tillSeedDemo();
    const st = S.till.sites[S.site];
    st.missFix = { [d]: [{ kind: 'late', amt: 212.4, why: 'counted the envelope', by: 'Max (sample)', at: new Date().toISOString() }] };
    S.cashflow = S.cashflow || {};
    S.cashflow[S.site] = S.cashflow[S.site] || {};
    S.cashflow[S.site].days = Object.assign(S.cashflow[S.site].days || {}, { [d]: { total: 100, cash: 60, at: new Date().toISOString() } });
    SSApp.save();
    return { d, float: st.float };
  });
  await go('#/drawerlog', 'manager');
  t = await text();
  const late = (await page.locator('main .drawerlog .lateitem').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
  ok(/late/.test(late) && /Late count \$212\.40/.test(late), 'the late count is in the list, marked late (' + late + ')');
  const want = day.float + 60,
    diff = Math.round((212.4 - want) * 100) / 100;
  ok(
    late.includes('should be $' + want.toFixed(2)) &&
      late.includes('$' + Math.abs(diff).toFixed(2) + (diff > 0 ? ' over' : ' short')),
    'it shows the expected cash and over or short',
  );
  ok(!/\d{4} [A-Z][a-z]{2} \d+, \d/.test(t), 'the date prints once');
  const opts = await page.locator('main select[aria-label="Whose counts"] option').count();
  ok(opts > 1, 'the Show picker lists people (' + opts + ' choices)');
  await shot('w4-drawer-late');
  // no typed cash for the day: says so, no guess
  await page.evaluate(d => {
    const S = SSApp.state();
    delete S.cashflow[S.site].days[d];
    SSApp.save();
  }, day.d);
  await go('#/drawerlog', 'manager');
  ok(/Over or short: not known/.test(await text()), 'with no cash sales typed, it says over or short is not known');

  // ---------- D. someone who left ----------
  await page.evaluate(p => {
    const S = SSApp.state(),
      X = S.shifts,
      alex = X.team[S.site].find(x => x.n === 'Alex (sample)');
    X.punches[S.site] = X.punches[S.site].filter(x => x.pid !== alex.id && x.who !== alex.n);
    X.punches[S.site].push({
      id: 'w4alex',
      pid: alex.id,
      who: alex.n,
      in: new Date(p.mon + 'T09:00:00').toISOString(),
      out: new Date(p.mon + 'T15:00:00').toISOString(),
      brk: 0,
    });
    alex.left = p.mon;
    SSApp.save();
    window.SSAccess && SSAccess.leftSweep && SSAccess.leftSweep();
  }, plan);
  await go('#/payperiod', 'manager');
  if (!/This pay period/.test(await text())) {
    await page.click('main button:has-text("Later ›")');
    await page.waitForTimeout(400);
  }
  const arow = await page.locator('main table tr', { hasText: 'Alex (sample)' }).first().innerText().catch(() => '');
  ok(/Last day/.test(arow) && /6 h/.test(arow), 'the leaver stays in the period with their last day (' + arow.replace(/\s+/g, ' ') + ')');
  await page.click('main button:has-text("Later ›")');
  await page.waitForTimeout(400);
  ok(!(await page.locator('main table tr', { hasText: 'Alex (sample)' }).count()), 'and is gone from the period after');
  await go('#/access', 'manager');
  const href = await page.locator('main a[href^="#/payperiod/final:"]').first().getAttribute('href').catch(() => '');
  ok(/final:Alex/.test(href || ''), 'the leaving checklist links final pay to that person (' + href + ')');
  await go(href || '#/payperiod/final:Alex', 'manager');
  t = await text();
  ok(/Final pay: Alex/.test(t) && /Last day:/.test(t) && /Not paid yet: 6 h/.test(t), 'the final pay card has last day and unpaid hours');
  ok(/Wisconsin: by the next regular payday/.test(t) && /Starter: owner to confirm/.test(t), 'the state rule is a starter for the owner');
  await shot('w4-final-pay');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All pay w4 checks passed');
  process.exit(fails ? 1 : 0);
})();
