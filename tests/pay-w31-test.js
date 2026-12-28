// Run: node tests/pay-w31-test.js [screenshot folder]
// Dec 28 (anchor 19, a09): a pay rate never rewrites the past.
//   1. Change pay "Today": last week's Timesheets, labor and pay run stay at the old rate; today's hours use the new one.
//   2. "Next pay period (Jan 10)" (the default with a pay schedule): the new rate starts that day; Team says "then $X".
//   3. Two rates in one week: each day at its own rate, overtime's extra half at the week's average rate.
//   4. A big jump asks first ("$110.00/h is 10x ..."); No keeps the old pay; the save has Undo.
//   5. A manager's change: the owner's Needs you and Team say it, with Undo; Recent changes logs it.
//   6. A saved pay run never changes.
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
  const errs = [],
    asked = [];
  let answer = true;
  await ctx.clock.install({ time: new Date(2026, 11, 28, 18) }); // Monday Dec 28, 2026, 6 PM
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => {
    asked.push(d.message());
    return answer ? d.accept() : d.dismiss();
  });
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
  // one clerk at $11.00: 8 h a day Dec 21-25 (last week), and 8 h today
  const who = await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site;
    S.pay = S.pay || {};
    S.pay.period = { freq: 'biweekly', anchor: '2026-12-13', lag: 5, at: '2026-12-01', ok: true };
    S.payroll = { settings: { provider: 'gusto', picked: true }, runs: [], people: {} };
    const team = S.shifts.team[site],
      p = team.find(x => x.tier === 'clerk' || x.tier === 'staff') || team.find(x => x.tier !== 'owner' && x.tier !== 'manager');
    team.forEach(x => {
      if (x.id !== p.id && S.pay.people[x.id]) S.pay.people[x.id] = { rate: 0 };
    });
    S.pay.people[p.id] = { rate: 11 };
    const pn = (id, d) => ({ id, pid: p.id, who: p.n, in: d + 'T09:00:00', out: d + 'T17:00:00', brk: 0 });
    S.shifts.punches[site] = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-28'].map((d, i) =>
      pn('w31p' + i, d),
    );
    S.shifts.sched[site] = [];
    SSApp.save();
    return { id: p.id, n: p.n.replace(/ \(sample\)$/, '') };
  });
  const nums = () =>
    page.evaluate(id => {
      const row = wk => SSShifts.weekPay(wk).find(r => r.p.id === id) || { x: { pay: 0 } };
      const run = SSApp.payroll.figure({ start: '2026-12-13', end: '2026-12-26' }).rows.find(r => r.id === id) || {};
      return {
        last: row('2026-12-20').x.pay,
        now: row('2026-12-27').x.pay,
        labor: Math.round(SSApp.laborDetail('2026-12-20', '2026-12-26').cost * 100) / 100,
        run: run.gross,
        rate: SSApp.rateOn(id),
      };
    }, who.id);
  const before = await nums();
  ok(before.last === 440 && before.now === 88 && before.run === 440, 'start: $440 last week, $88 today at $11.00 (' + JSON.stringify(before) + ')');

  const openPay = async () => {
    await go('#/team');
    await page.locator('main button[aria-label="Change pay for ' + who.n + '"], main button[aria-label="Change pay for ' + who.n + ' (sample)"]').first().click();
    await page.waitForTimeout(300);
  };
  const savePay = async (amt, how) => {
    await page.locator('main .paybox input[name=rate]').fill(String(amt));
    if (how) await page.locator('main .paybox input[name=paystart][value=' + how + ']').check();
    await page.locator('main .paybox button[type=submit]').click();
    await page.waitForTimeout(700);
  };

  // ---------- 1. Today ----------
  await openPay();
  const box = await page.locator('main .paybox').innerText();
  ok(/Starts/.test(box) && /Next pay period \(Jan 10\)/.test(box) && /Today/.test(box) && /Pick a day/.test(box), 'Change pay asks Starts (' + box.replace(/\n/g, ' | ') + ')');
  ok(await page.locator('main .paybox input[value=next]').isChecked(), 'default: the next pay period');
  await shot('1-starts');
  await savePay(12, 'today');
  let a = await nums();
  ok(a.last === 440 && a.labor === before.labor && a.run === 440, 'Today: last week unchanged (' + JSON.stringify(a) + ')');
  ok(a.now === 96 && a.rate === 12, "Today: today's hours at $12.00 ($96)");
  const hist = await page.evaluate(id => JSON.stringify(SSApp.state().pay.people[id].hist), who.id);
  ok(hist === '[{"rate":11,"from":""},{"rate":12,"from":"2026-12-28"}]', 'history kept: ' + hist);

  // ---------- 2. next pay period ----------
  await openPay();
  await savePay(13);
  a = await nums();
  const r2 = await page.evaluate(id => [SSApp.rateOn(id, '2027-01-09'), SSApp.rateOn(id, '2027-01-10')], who.id);
  ok(r2[0] === 12 && r2[1] === 13 && a.rate === 12 && a.now === 96, 'next pay period: $12.00 until Jan 9, $13.00 from Jan 10 (' + r2 + ')');
  await go('#/team');
  ok(/then \$13\.00\/h from Jan 10/.test(await text()), 'Team says "then $13.00/h from Jan 10"');
  // the person's own week (My hours and pay) prices by day too
  await page.evaluate(id => {
    const S = SSApp.state(),
      p = S.shifts.team[S.site].find(x => x.id === id);
    S.shifts.punches[S.site].push({ id: 'w31f', pid: id, who: p.n, in: '2027-01-10T09:00:00', out: '2027-01-10T17:00:00', brk: 0 });
  }, who.id);
  const fut = await page.evaluate(id => SSShifts.weekPay('2027-01-10').find(r => r.p.id === id).x.pay, who.id);
  ok(fut === 104, 'a Jan 10 shift at $13.00 ($104): ' + fut);
  await page.evaluate(() => {
    const S = SSApp.state();
    S.shifts.punches[S.site] = S.shifts.punches[S.site].filter(x => x.id !== 'w31f');
  });

  // ---------- 3. two rates in one week ----------
  const mixed = await page.evaluate(
    id => SSShifts.payDays({ id }, { '2027-01-08': 1500, '2027-01-10': 1500 }, '2027-01-04'),
    who.id,
  );
  ok(mixed.pay === 687.5 && mixed.ot === 600 && mixed.rates.join() === '12,13', 'two rates, 50 h: 25 h x $12 + 25 h x $13 + 10 h x $6.25 = $687.50 (' + JSON.stringify(mixed) + ')');

  // ---------- 4. typo guard and Undo ----------
  asked.length = 0;
  answer = false;
  await openPay();
  await savePay(110, 'today');
  ok(asked.some(m => /\$110\.00\/h is 10x .*\$11\.00|\$110\.00\/h is 9\.2x .*\$12\.00/.test(m) && /Save anyway\?/.test(m)), 'big jump asks: ' + asked.join(' | '));
  a = await nums();
  ok(a.rate === 12 && /Not saved/.test(await page.locator('main .paybox').innerText()), 'No: not saved');
  answer = true;
  asked.length = 0;
  await savePay(80, 'today');
  ok(asked.some(m => /\$80\.00\/h is 6\.7x/.test(m)), 'asks again: ' + asked.join(' | '));
  a = await nums();
  ok(a.rate === 80, 'Yes: saved');
  await page.locator('.toast button', { hasText: 'Undo' }).first().click();
  await page.waitForTimeout(500);
  a = await nums();
  const h2 = await page.evaluate(id => SSApp.rateOn(id, '2027-01-10'), who.id);
  ok(a.rate === 12 && h2 === 13 && a.last === 440, 'Undo puts the pay back, the Jan 10 change too');
  asked.length = 0;
  await openPay();
  await savePay(90, 'today');
  ok(asked.some(m => /over \$75|7\.5x/.test(m)), 'over $75 asks');
  await page.locator('.toast button', { hasText: 'Undo' }).first().click();
  await page.waitForTimeout(400);

  // ---------- 6. a saved pay run never changes ----------
  await page.evaluate(id => {
    const S = SSApp.state(),
      f = SSApp.payroll.figure({ start: '2026-12-13', end: '2026-12-26' });
    S.payroll.runs.push({ id: 'run-x', site: S.site, start: '2026-12-13', end: '2026-12-26', payday: '2026-12-31', rows: f.rows, status: 'paid', paid: { gross: 440, tax: 40, on: '2026-12-28' } });
    SSApp.save();
    return id;
  }, who.id);
  await openPay();
  await page.locator('main .paybox input[name=paystart][value=pick]').check();
  await page.locator('main .paybox input[name=payfrom]').fill('2026-12-01');
  await savePay(12.5);
  const run = await page.evaluate(() => SSApp.state().payroll.runs[0].rows[0].gross);
  ok(run === 440, 'a raise back-dated to Dec 1: the paid run still says $440 (' + run + ')');
  ok((await nums()).last === 500, 'and Timesheets shows last week at the back-dated rate ($500)');
  await page.locator('.toast button', { hasText: 'Undo' }).first().click();
  await page.waitForTimeout(400);

  // ---------- 5. a manager's change ----------
  await go('#/team', 'manager');
  await page.locator('main button[aria-label="Change pay for ' + who.n + '"], main button[aria-label="Change pay for ' + who.n + ' (sample)"]').first().click();
  await page.waitForTimeout(300);
  await savePay(14);
  const mlog = await page.evaluate(id => SSApp.state().pay.people[id].log[0], who.id);
  ok(mlog && mlog.mgr && mlog.now === 14 && mlog.from === '2027-01-10', 'manager change logged with its start day');
  await go('#/home');
  const needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t).join(' | '));
  ok(new RegExp('changed ' + who.n + '[’\']s pay: \\$13\\.00 → \\$14\\.00 from Jan 10').test(needs), 'owner Needs you: ' + needs.slice(0, 400));
  await go('#/team');
  const card = await page.locator('main .paytold').innerText();
  ok(/Pay changed by a manager/.test(card), 'Team: owner card (' + card.replace(/\n/g, ' | ') + ')');
  await shot('5-told');
  await page.locator('main .paytold button', { hasText: 'Undo' }).click();
  await page.waitForTimeout(600);
  const back = await page.evaluate(id => [SSApp.rateOn(id, '2027-01-10'), SSApp.rateOn(id)], who.id);
  ok(back[0] === 13 && back[1] === 12, 'owner Undo: back to $13.00 from Jan 10 (' + back + ')');
  ok(!(await page.evaluate(() => SSAreas.needsList().some(x => /pay: \$13\.00 → \$14\.00/.test(x.t)))), 'the line goes');
  await go('#/changes');
  const ch = await text();
  ok(new RegExp('Changed pay for ' + who.n + ': \\$13\\.00 to \\$14\\.00 an hour from Jan 10, 2027 \\(put back by').test(ch), 'Changes logs it with its start day and the Undo');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
