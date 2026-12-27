// Run: node tests/pay-w3-test.js [screenshot folder]
// Wave 3 (zv273 items 3 and 4, zv263 F4; council r121 item 17), in the demo store:
//   A. The owner with no pay schedule is asked for it once on Pay period (a manager is told it isn't set); it is saved in 'pay' (one copy) and an older
//      Payroll setup moves there. Staff can't open Pay period.
//   B. Pay period adds up both weeks of an every-two-weeks period per person, with overtime by week, a period total,
//      out-sick days and fixes, and one "Download for payroll (.csv)" for the whole period.
//   C. A time fix shows before and after on Timesheets: "Clock-out changed: 8:00 PM → 7:30 PM, by <who>, <date>: <reason>".
//   D. On payday, "Payday today" leads Today's list for a manager and the owner, not for staff.
//   E. Payroll (owner) uses the same pay schedule and periods.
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
  // The shifts it makes end at 8 PM today: run at 9 PM, so the test doesn't depend on the hour it is run.
  // w24: a fixed Tuesday: a payday on a weekend or bank holiday now moves to the business day before
  await ctx.clock.install({ time: new Date(2026, 11, 29, 21) });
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

  // Every two weeks, so the period that just ended has its payday today: anchor two Sundays back, payday
  // (weekday + 1) days after the period's Saturday.
  const plan = await page.evaluate(() => {
    const t = SSApp.isoDay(new Date()),
      dow = new Date(t + 'T12:00:00').getDay(),
      sun = SSApp.addDays(t, -dow),
      start = SSApp.addDays(sun, -14);
    return { today: t, start, wk2: SSApp.addDays(start, 7), end: SSApp.addDays(start, 13), lag: dow + 1 };
  });

  // ---------- A. the pay schedule, once ----------
  await page.evaluate(() => {
    const s = SSApp.state();
    delete (s.pay || {}).period;
    if (s.payroll && s.payroll.settings) ['freq', 'anchor', 'lag'].forEach(k => delete s.payroll.settings[k]);
  });
  await go('#/payperiod', 'staff');
  ok(!/First, the pay schedule/.test(await text()), 'staff do not get the Pay period screen');
  await go('#/payperiod', 'manager');
  let t = await text();
  // Dec 27 (a09): the pay schedule is the owner's call; a manager is told it isn't set
  ok(/The owner hasn't set the pay schedule yet/.test(t) && !/First, the pay schedule/.test(t), 'a manager with no pay schedule is told the owner sets it');
  await go('#/payperiod', 'owner');
  t = await text();
  ok(/First, the pay schedule/.test(t), 'the owner with no pay schedule is asked for it first');
  await shot('w3-pay-schedule');
  await page.selectOption('main select[name=freq]', 'biweekly');
  await page.fill('main input[name=anchor]', plan.start);
  await page.fill('main input[name=lag]', String(plan.lag));
  await page.click('main button:has-text("Save the pay schedule")');
  await page.waitForTimeout(500);
  const per = await page.evaluate(() => SSApp.state().pay.period);
  ok(per && per.freq === 'biweekly' && per.anchor === plan.start && per.lag === plan.lag, 'the schedule is kept in pay');

  // an older Payroll setup moves into 'pay' once, and the old copy goes
  const mig = await page.evaluate(() => {
    const s = SSApp.state(),
      keep = s.pay.period;
    delete s.pay.period;
    s.payroll = s.payroll || {};
    s.payroll.settings = Object.assign(s.payroll.settings || {}, { freq: 'weekly', anchor: '2026-11-29', lag: 3 });
    const got = SSApp.payPeriods.sched(),
      left = ['freq', 'anchor', 'lag'].filter(k => k in s.payroll.settings);
    s.pay.period = keep;
    return { got, left };
  });
  ok(mig.got.freq === 'weekly' && mig.got.anchor === '2026-11-29' && !mig.left.length, 'an older Payroll setup moves');

  // ---------- B. the whole period ----------
  // Alex: 42 h in week 1 (2 h overtime) and 10 h in week 2. A fixed punch in week 2 and an out-sick shift.
  await page.evaluate(p => {
    const S = SSApp.state(),
      site = S.site,
      X = S.shifts,
      alex = X.team[site].find(x => x.n === 'Alex (sample)');
    X.punches[site] = X.punches[site].filter(x => {
      const d = SSShifts.dayOf(x.in);
      return d < p.start || d > p.end;
    });
    const at = (d, hh, mm) => new Date(d + 'T' + String(hh).padStart(2, '0') + ':' + (mm || '00') + ':00').toISOString();
    const add = (d, a, z, extra) =>
      X.punches[site].push(
        Object.assign({ id: 'w3' + d + a, pid: alex.id, who: alex.n, in: at(d, a), out: at(d, z), brk: 0 }, extra || {}),
      );
    for (let i = 1; i <= 6; i++) add(SSApp.addDays(p.start, i), 9, 16); // 6 x 7 h = 42 h
    add(SSApp.addDays(p.wk2, 1), 10, 15); // 5 h
    add(SSApp.addDays(p.wk2, 2), 10, 15, {
      edits: [
        {
          at: new Date().toISOString(),
          by: 'Jordan (sample)',
          was: { in: at(SSApp.addDays(p.wk2, 2), 10), out: at(SSApp.addDays(p.wk2, 2), 20) },
          why: 'Forgot to clock out',
        },
      ],
    });
    X.sched[site].push({
      id: 'w3sick',
      date: SSApp.addDays(p.wk2, 3),
      start: '10:00',
      end: '16:00',
      who: null,
      out: { who: alex.n, why: 'sick', at: new Date().toISOString() },
    });
    SSApp.save();
  }, plan);
  await go('#/payperiod', 'manager');
  t = await text();
  const row = await page.locator('main table tr', { hasText: 'Alex (sample)' }).first().innerText();
  ok(/52 h|50 h/.test(row) && /2 h/.test(row), 'both weeks add up for Alex, overtime by week (' + row.replace(/\s+/g, ' ') + ')');
  ok(/Period total: \$/.test(t), 'there is a period total');
  ok(/payday .*\(today\)/i.test(t), 'the period to pay now is shown, with payday today');
  ok(/Out sick /.test(t), 'the out-sick day shows');
  ok(/Time fix, [A-Z][a-z]+, shift [A-Z][a-z]{2} \d+: Clock-out changed: 8:00\s?PM → 3:00\s?PM, by Jordan, /.test(t) && /Forgot to clock out/.test(t), 'the fix shows before and after');
  ok(/People, then Pay/.test(t), "a manager is told where the owner's Payroll is");
  await shot('w3-pay-period');
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.click('main button:has-text("Download for payroll (.csv)")'),
  ]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok(dl.suggestedFilename() === 'payroll-' + plan.start + '-to-' + plan.end + '.csv', 'one file for the whole period');
  ok(
    /Pay period start,Pay period end/.test(csv) && /Alex \(sample\),50,2,/.test(csv) && /Out sick/.test(csv),
    'the file has each person with hours, overtime, days out and fixes',
  );
  // earlier periods are one tap away
  await page.click('main button:has-text("‹ Earlier")');
  await page.waitForTimeout(300);
  ok(/Back to the period to pay now/.test(await text()), 'earlier periods, with a way back');

  // ---------- C. a fix on Timesheets ----------
  await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site,
      X = S.shifts,
      sam = X.team[site].find(x => x.n === 'Sam (sample)'),
      d = SSApp.isoDay(new Date());
    X.punches[site].push({
      id: 'w3fix',
      pid: sam.id,
      who: sam.n,
      in: new Date(d + 'T09:00:00').toISOString(),
      out: new Date(d + 'T20:00:00').toISOString(),
      brk: 0,
    });
    SSApp.save();
  });
  await go('#/timesheets', 'manager');
  ok(/Pay period .* ›/.test(await text()), 'Timesheets link to the pay period');
  const it = page.locator('main .item', { hasText: 'Sam (sample)' }).filter({ hasText: '8:00' }).first();
  await it.locator('summary:has-text("Fix times")').click();
  await it.locator('input[name=out]').fill(plan.today + 'T19:30');
  await it.locator('input[name=why]').fill('Left early');
  await it.locator('button:has-text("Save the fix")').click();
  await page.waitForTimeout(500);
  t = await text();
  ok(/Clock-out changed: 8:00\s?PM → 7:30\s?PM, by [^,]+, [A-Z][a-z]{2} \d+: Left early/.test(t), 'Timesheets show the fix before and after');
  await shot('w3-timesheet-fix');

  // ---------- D. payday on Today ----------
  for (const tier of ['manager', 'owner']) {
    await go('#/home', tier);
    const first = await page
      .locator('main .needs .needlist li')
      .first()
      .innerText()
      .catch(() => '');
    // the demo owner still has the quick start on Today, which comes before the list: check the list itself
    // the owner's tax-due line (money-w3) may sit beside it at the top: payday is in the first two
    const top = await page.evaluate(() => SSAreas.needsList().slice(0, 2).map(x => x.t).join(' | '));
    ok(/Payday today/.test(tier === 'owner' ? top : first), 'payday is at the top of Today for the ' + tier);
  }
  await go('#/home', 'staff');
  ok(!/Payday today/.test(await text()), 'staff do not see payday');

  // ---------- E. Payroll uses the same periods ----------
  await go('#/payroll', 'owner');
  t = await text();
  ok(!/Set up pay periods/.test(t) && /payday/.test(t), 'Payroll uses the same pay schedule');
  const same = await page.evaluate(() => {
    const a = SSApp.payroll.periodOf(SSApp.isoDay(new Date())),
      b = SSApp.payPeriods.periodOf(SSApp.isoDay(new Date()));
    return a.start === b.start && a.end === b.end;
  });
  ok(same, 'Payroll and Pay period agree on the period');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
