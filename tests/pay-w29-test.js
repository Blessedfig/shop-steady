// Run: node tests/pay-w29-test.js [screenshot folder]
// Dec 27 (anchor 17): payroll gaps, round 9.
//   1. (a07) A switched pay schedule: the days between the last pay and the new first day get one pay run
//      ("1 pay period not paid: Dec 1-12" on Today and Payroll), never days paid before; or "We paid these another way".
//   2. (a09) A manager, no pay schedule: "Ask the owner to set it" and the last 14 days' hours.
//   3. (a05) Money's clock estimate says it goes once the month's payroll is typed, and it does (never both).
//   4. (a05) The pay schedule guess takes payday from past pay dated the period's last day (0 days after).
//   5. (a09) People on a Sunday: "This week so far: 0 h"; who is on the clock, one tap away.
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
  const errs = [];
  await ctx.clock.install({ time: new Date(2026, 11, 27, 21) }); // Sunday Dec 27, 2026, 9 PM
  const page = await ctx.newPage();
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

  const go = async (hash, tier) => {
    await page.evaluate(
      ([h, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = h;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(900);
  };
  const text = () => page.locator('main').innerText();
  const shot = async n => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
  };
  // one person worked Nov 29 to Dec 3 (10 h a day) and Dec 8, 15, 22 (8 h); pay typed on the 15th and last day
  const setup = (sched, exp) =>
    page.evaluate(
      ([sched, exp]) => {
        const S = SSApp.state(),
          site = S.site;
        S.pay = S.pay || {};
        if (sched) S.pay.period = sched;
        else delete S.pay.period;
        delete S.pay.bridgeOff;
        delete S.payPer;
        S.payroll = { settings: { provider: 'gusto' }, runs: [], people: {} };
        S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll' && x.cat !== 'Payroll taxes');
        (exp || ['2026-10-15', '2026-10-31', '2026-11-15', '2026-11-30']).forEach((d, i) =>
          S.exp.push({ id: 'w29p' + i, site, date: d, cat: 'Payroll', amt: 1800, payee: 'Payroll', note: '' }),
        );
        const p = S.shifts.team[site].filter(x => x.tier !== 'owner')[0];
        const pn = (id, d, a, b) => ({ id, pid: p.id, who: p.n, in: d + 'T' + a + ':00', out: d + 'T' + b + ':00', brk: 0 });
        S.shifts.punches[site] = ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03']
          .map((d, i) => pn('w29a' + i, d, '08:00', '18:00'))
          .concat(['2026-12-08', '2026-12-15', '2026-12-22'].map((d, i) => pn('w29b' + i, d, '09:00', '17:00')));
        SSApp.save();
        return p.n.replace(/ \(sample\)$/, '');
      },
      [sched || null, exp || null],
    );
  const SW = { freq: 'biweekly', anchor: '2026-12-13', lag: 10, at: '2026-12-27', ok: true };

  // ---------- 1. the days between ----------
  const who = await setup(SW);
  let br = await page.evaluate(() => SSApp.payPeriods.bridge());
  ok(br && br.start === '2026-12-01' && br.end === '2026-12-12', 'one pay run for Dec 1 to Dec 12 only (' + JSON.stringify(br) + ')');
  const need = await page.evaluate(() => SSApp.payroll.bridgeNeed().map(x => x.t + ' ' + x.href).join(' | '));
  ok(need === '1 pay period not paid: Dec 1–12 #/payroll/bridge', 'Today: ' + need);
  const f = await page.evaluate(() => SSApp.payroll.figure({ start: '2026-12-01', end: '2026-12-12', bridge: true }).rows);
  // week of Nov 29: 50 h, 20 h of it paid already (Nov 29-30) -> 30 h here, 10 h overtime; week of Dec 6: 8 h
  ok(
    f.length === 1 && f[0].reg === 28 * 60 && f[0].ot === 10 * 60,
    'its hours: Dec 1-3 and Dec 8 only, overtime by the whole week (' + (f[0] ? f[0].reg / 60 + ' h + ' + f[0].ot / 60 + ' h' : 'none') + ')',
  );
  await go('#/payroll');
  let t = await text();
  ok(/1 pay period not paid: Dec 1–12\./.test(t), 'Payroll says it at the top');
  await page.locator('main button', { hasText: 'Open the pay run for Dec 1–12' }).click();
  await page.waitForTimeout(700);
  t = await text();
  ok(/Dec 1, 2026 to Dec 12, 2026 · payday .*one-time pay run/.test(t), 'the run is Dec 1 to Dec 12');
  await shot('1-bridge');
  // the old period next to it is switched off (Nov 29-30 were paid in November's pay)
  await page.evaluate(() => {
    SSApp.state().payPer = { start: '2026-11-29', end: '2026-12-12' };
    SSApp.route();
  });
  await page.waitForTimeout(700);
  t = await text();
  ok(/you paid on a different schedule, so some of these days are paid already/.test(t), 'Nov 29 to Dec 12: says why it is off');
  ok(await page.locator('main button', { hasText: 'Save this pay run' }).isDisabled(), 'and Save is off there');
  await page.locator('main button', { hasText: 'Open the pay run for Dec 1–12' }).click();
  await page.waitForTimeout(700);
  await page.locator('main button', { hasText: 'Save this pay run' }).click();
  await page.waitForTimeout(700);
  const saved = await page.evaluate(() => SSApp.state().payroll.runs.map(r => r.start + '..' + r.end).join(','));
  ok(saved === '2026-12-01..2026-12-12', 'saved: ' + saved);
  ok(!(await page.evaluate(() => SSApp.payPeriods.bridge())), 'saved: the line goes');
  // "We paid these another way", with Undo
  await setup(SW);
  await go('#/payroll');
  await page.locator('main button', { hasText: 'We paid these another way' }).click();
  await page.waitForTimeout(500);
  ok(!(await page.evaluate(() => SSApp.payPeriods.bridge())) && !/not paid: Dec 1/.test(await text()), '"We paid these another way": gone');
  await page.locator('.toast button', { hasText: /Undo/ }).first().click();
  await page.waitForTimeout(500);
  ok(!!(await page.evaluate(() => SSApp.payPeriods.bridge())), 'Undo brings it back');
  // already paid: a Payroll expense typed Dec 12, or a run on the old days, or nobody worked
  await setup(SW, ['2026-11-30', '2026-12-12']);
  ok(!(await page.evaluate(() => SSApp.payPeriods.bridge())), 'pay typed Dec 12: no days left');
  await setup(SW, ['2026-11-30', '2027-01-05']);
  br = await page.evaluate(() => SSApp.payPeriods.bridge());
  ok(br && br.start === '2026-12-01', 'pay dated on the new first payday is not old pay');
  await setup(SW);
  await page.evaluate(() => {
    const S = SSApp.state();
    S.payroll.runs.push({ id: 'r', site: S.site, start: '2026-11-16', end: '2026-12-05', rows: [], status: 'paid' });
  });
  br = await page.evaluate(() => SSApp.payPeriods.bridge());
  ok(br && br.start === '2026-12-06' && br.end === '2026-12-12', 'a saved run to Dec 5: only Dec 6 to 12 (' + JSON.stringify(br) + ')');
  await setup({ freq: 'biweekly', anchor: '2026-11-29', lag: 5, at: '2026-12-27', ok: true });
  ok(!(await page.evaluate(() => SSApp.payPeriods.bridge())), 'a schedule right after the last pay: nothing to bridge');
  // the form says it as the owner types
  await setup();
  await go('#/payperiod');
  await page.evaluate(() => {
    const f = document.querySelector('main form select[name=freq]').form;
    f.elements.freq.value = 'biweekly';
    f.elements.anchor.value = '2026-12-13';
    f.elements.anchor.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(300);
  ok(/Not paid yet: Dec 1–12\./.test(await page.locator('main .ppsplit').innerText()), 'the schedule form names Dec 1–12');

  // ---------- 4. the guess keeps payday on the period's last day ----------
  const g = await page.evaluate(() => SSApp.payPeriods.guess());
  ok(g && g.freq === 'semimonthly' && g.lag === 0, 'guess: twice a month, payday 0 days after (' + JSON.stringify(g) + ')');
  ok(
    (await page.locator('main input[name=lag]').inputValue()) === '0' && /paid on the period’s last day/.test(await text()),
    'the form starts at 0 days and says why',
  );
  await setup(null, ['2026-11-20', '2026-12-05']);
  ok((await page.evaluate(() => SSApp.payPeriods.guess().lag)) === 5, 'pay dated the 5th and 20th: 5 days after');

  // ---------- 2. a manager, no schedule ----------
  await setup();
  await go('#/payperiod', 'manager');
  t = await text();
  ok(/Hours, Dec 14 to Dec 27/.test(t) && new RegExp(who + ': 16 h').test(t), 'manager: the last 14 days\' hours (' + t.slice(0, 300) + ')');
  await shot('2-manager');
  await page.locator('main button', { hasText: 'Ask the owner to set it' }).click();
  await page.waitForTimeout(900);
  const note = await page.evaluate(() => [location.hash, (document.querySelector('main textarea') || {}).value || ''].join(' '));
  ok(/^#\/needowner .*Please set the pay schedule/.test(note), 'Ask the owner to set it: Note to the owner, written (' + note + ')');

  // ---------- 3. the clock estimate and typed pay ----------
  await setup(SW);
  await go('#/money');
  await page.waitForTimeout(1500);
  let mt = await page.locator('main').textContent();
  ok(/Estimate from the time clock; replaced once you log December’s payroll/.test(mt), 'Money: the estimate says it goes');
  const before = await page.evaluate(() => SSApp.daySales.monthPay('2026-12-01', '2026-12-27').cost);
  await setup(SW, ['2026-11-30', '2026-12-15']);
  const after = await page.evaluate(() => SSApp.daySales.monthPay('2026-12-01', '2026-12-27').cost);
  ok(before > 0 && after === 0, 'Dec 15 payroll typed: the estimate is gone, never both (' + before + ' -> ' + after + ')');
  await go('#/money');
  await page.waitForTimeout(1500);
  mt = await page.locator('main').textContent();
  ok(!/Estimate from the time clock; replaced/.test(mt), 'and the line goes with it');

  // ---------- 5. People on a Sunday ----------
  await setup(SW);
  await go('#/people', 'manager');
  t = await text();
  ok(/Week started today\. Last week: [\d.]+ hours\. This week so far: 0 h\./.test(t), 'People: "This week so far: 0 h"');
  await page.evaluate(() => {
    const S = SSApp.state(),
      p = S.shifts.team[S.site].filter(x => x.tier !== 'owner')[0];
    S.shifts.punches[S.site].push({ id: 'w29on', pid: p.id, who: p.n, in: '2026-12-27T20:30:00', brk: 0 });
    SSApp.save();
  });
  await go('#/people', 'manager');
  const lk = page.locator('main .headlink a');
  ok((await lk.count()) && new RegExp('Who: ' + who).test(await lk.innerText()) && (await lk.getAttribute('href')) === '#/timesheets', '1 on the clock: "Who: ' + who + ' ›" opens Timesheets');
  await shot('5-people');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
