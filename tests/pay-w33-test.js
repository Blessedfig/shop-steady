// Run: node tests/pay-w33-test.js [screenshot folder]
// Dec 28 (anchor 21, a07): a pay run counts its own dates.
//   1. Twice a month: Dec 1-15 pays the punches dated Dec 1-15 (Dec 14-15 no longer slide into the next run) and
//      Dec 16-31 holds Dec 27. Pay period, See the days and the payroll file agree. Every two weeks and every week too.
//   2. Overtime by workweek, a week split by two runs: the hours after the 40th, each counted once, said on the run.
//   3. A run saved under the old rule never changes: "Saved with 45 h; the days in Dec 1–15 add up to 60 h" and
//      "Pay the difference" adds "Correction for Dec 1–15" to the next open run.
//   4. Mark as paid after payday: "Paid on" starts on today, by the button; "It left on payday" is one tap.
//   5. A missed clock-out shows on its run: "1 open clock-in not counted: Fix it ›" (Payroll and Pay period).
//   6. Payroll opens on the oldest unpaid period whose payday passed, not the last one looked at.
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
    said = [];
  await ctx.clock.install({ time: new Date(2026, 11, 28, 18) }); // Monday Dec 28, 2026, 6 PM
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => {
    said.push(d.message());
    d.accept();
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

  // Max at $17.00: 7 h 30 a day on Dec 1, 2, 3, 7, 8, 10, 14, 15 (60 h in Dec 1-15) and Dec 27.
  // Sam at $15.00: Sun Dec 13 to Tue Dec 15 10 h each, Wed Dec 16 12 h, Thu Dec 17 10 h (52 h that week).
  const who = await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site,
      team = S.shifts.team[site],
      staff = team.filter(x => x.tier !== 'owner'),
      max = staff[0],
      sam = staff[1];
    S.pay = S.pay || {};
    S.pay.people = S.pay.people || {};
    team.forEach(x => {
      S.pay.people[x.id] = { rate: 0 };
    });
    S.pay.people[max.id] = { rate: 17 };
    S.pay.people[sam.id] = { rate: 15 };
    S.pay.period = { freq: 'semimonthly', anchor: '2026-12-01', lag: 5, at: '2026-11-01', ok: true };
    S.payroll = { settings: { provider: 'gusto', picked: true }, runs: [], people: {} };
    const pn = (p, id, d, a, z) => ({ id, pid: p.id, who: p.n, in: d + 'T' + a + ':00', out: d + 'T' + z + ':00', brk: 0 });
    S.shifts.punches[site] = [
      ...['01', '02', '03', '07', '08', '10', '14', '15', '27'].map(d => pn(max, 'm' + d, '2026-12-' + d, '09:00', '16:30')),
      pn(sam, 's13', '2026-12-13', '08:00', '18:00'),
      pn(sam, 's14', '2026-12-14', '08:00', '18:00'),
      pn(sam, 's15', '2026-12-15', '08:00', '18:00'),
      pn(sam, 's16', '2026-12-16', '07:00', '19:00'),
      pn(sam, 's17', '2026-12-17', '08:00', '18:00'),
    ];
    S.shifts.sched[site] = [];
    S.shifts.away = {};
    delete S.payPer;
    SSApp.save();
    return { max: max.id, sam: sam.id, maxN: max.n.replace(/ \(sample\)$/, ''), samN: sam.n.replace(/ \(sample\)$/, '') };
  });
  const nums = (start, end) =>
    page.evaluate(
      ([w, start, end]) => {
        const run = SSApp.payroll.figure({ start, end }).rows,
          pp = SSApp.payPeriods.figure({ start, end }).rows,
          r = id => run.find(x => x.id === id) || { reg: 0, ot: 0, gross: 0 },
          q = id => pp.find(x => x.p.id === id) || { reg: 0, ot: 0, pay: 0 };
        return {
          max: [(r(w.max).reg + r(w.max).ot) / 60, r(w.max).gross, (q(w.max).reg + q(w.max).ot) / 60, q(w.max).pay],
          sam: [r(w.sam).reg / 60, r(w.sam).ot / 60, r(w.sam).gross, q(w.sam).ot / 60, q(w.sam).pay],
        };
      },
      [who, start, end],
    );

  // ---------- 1. twice a month ----------
  let a = await nums('2026-12-01', '2026-12-15'),
    c = await nums('2026-12-16', '2026-12-31');
  ok(a.max.join() === '60,1020,60,1020', 'Dec 1-15 pays Max 60 h, $1,020.00, on Payroll and Pay period (' + a.max + ')');
  ok(c.max.join() === '7.5,127.5,7.5,127.5', 'Dec 16-31 holds Dec 27: 7 h 30 (' + c.max + ')');
  // ---------- 2. overtime in the split week ----------
  ok(a.sam.join() === '30,0,450,0,450', 'Sam, Dec 13-15 (30 h): no overtime yet (' + a.sam + ')');
  ok(c.sam.join() === '10,12,420,12,420', 'Sam, Dec 16-17: 12 h overtime (past the 40th hour), 10 h regular, $420.00 (' + c.sam + ')');
  ok(a.sam[0] + c.sam[0] + c.sam[1] === 52 && c.sam[1] === 12, 'the week is 52 h with 12 h overtime, counted once');

  await page.evaluate(() => {
    SSApp.state().payPer = { start: '2026-12-16', end: '2026-12-31' };
  });
  await go('#/payroll');
  let t = await text();
  ok(
    new RegExp(who.samN + ': the week of Dec 13–19 is split between two pay runs\\. It went over 40 h on Dec 16, so its 12 ?h overtime is in this run\\.').test(t),
    'the run says where the split week\'s overtime is (' + (t.match(/[^\n]*split between[^\n]*/) || [''])[0] + ')',
  );
  await shot('1-split-week');
  // See the days: the same total as the run
  await go('#/timesheets/who.' + who.max + '.2026-12-01.2026-12-15', 'manager');
  t = await page.locator('main .whodays').innerText();
  ok((t.match(/·/g) || []).length >= 16 && /Total: 60 ?h/.test(t), 'See the days: 8 shifts, Total 60 h (' + (t.match(/Total[^\n]*/) || [''])[0] + ')');
  await go('#/timesheets/who.' + who.sam + '.2026-12-16.2026-12-31', 'manager');
  t = await page.locator('main .whodays').innerText();
  ok(/Total: 22 ?h \(12 ?h overtime\)/.test(t), 'See the days says the overtime (' + (t.match(/Total[^\n]*/) || [''])[0] + ')');

  // the payroll file names only this run's days of a split week
  const csv = await page.evaluate(id => {
    const SP = SSApp.payroll,
      f = SP.figure({ start: '2026-12-01', end: '2026-12-15' });
    return JSON.stringify(f.rows.find(x => x.id === id).weeks.map(w => [w.from, w.to]));
  }, who.max);
  ok(csv === '[["2026-12-01","2026-12-05"],["2026-12-06","2026-12-12"],["2026-12-13","2026-12-15"]]', 'workweek lines clipped to the run: ' + csv);

  // every two weeks and every week: runs line up with workweeks, so nothing moves
  const other = await page.evaluate(w => {
    const S = SSApp.state(),
      out = {};
    S.pay.period = { freq: 'biweekly', anchor: '2026-11-29', lag: 5, at: '2026-11-01', ok: true };
    const g = (s, e) => (SSApp.payroll.figure({ start: s, end: e }).rows.find(x => x.id === w.max) || { reg: 0 }).reg / 60;
    out.bi = [g('2026-11-29', '2026-12-12'), g('2026-12-13', '2026-12-26'), g('2026-12-27', '2027-01-09')];
    S.pay.period = { freq: 'weekly', anchor: '2026-12-13', lag: 2, at: '2026-11-01', ok: true };
    out.wk = [g('2026-12-06', '2026-12-12'), g('2026-12-13', '2026-12-19'), g('2026-12-27', '2027-01-02')];
    out.ts = SSShifts.weekPay('2026-12-13').find(r => r.p.id === w.sam).x.ot / 60;
    S.pay.period = { freq: 'semimonthly', anchor: '2026-12-01', lag: 5, at: '2026-11-01', ok: true };
    return out;
  }, who);
  ok(other.bi.join() === '45,15,7.5', 'every two weeks: 45 h, 15 h, 7 h 30 (' + other.bi + ')');
  ok(other.wk.join() === '22.5,15,7.5', 'every week: 22 h 30, 15 h, 7 h 30 (' + other.wk + ')');
  ok(other.ts === 12, 'Timesheets, week of Dec 13: the same 12 h overtime');

  // ---------- 3. a run saved under the old rule ----------
  await page.evaluate(w => {
    const S = SSApp.state(),
      wk = (d, m) => ({ wk: d, reg: m * 60, ot: 0, off: 0, rate: 17, gross: m * 17 });
    S.payroll.runs.push({
      id: 'run-old',
      site: S.site,
      start: '2026-12-01',
      end: '2026-12-15',
      payday: '2026-12-21',
      rows: [{ id: w.max, n: 'Max', name: w.maxN, rate: 17, reg: 45 * 60, ot: 0, gross: 765, weeks: [wk('2026-11-29', 22.5), wk('2026-12-06', 22.5)] }],
      status: 'paid',
      paid: { gross: 765, tax: 60, fee: 0, on: '2026-12-21' },
      made: '2026-12-18T10:00:00',
      provider: 'gusto',
    });
    S.payPer = { start: '2026-12-01', end: '2026-12-15' };
    SSApp.save();
  }, who);
  await go('#/payroll');
  t = await text();
  ok(/Saved with 45 ?h; the days in Dec 1–15 add up to 90 ?h/.test(t), 'saved run: "Saved with 45 h; the days in Dec 1–15 add up to …" (' + (t.match(/Saved with[^\n]*/) || [''])[0] + ')');
  ok(new RegExp('Not paid yet: ' + who.maxN + ' \\+15 ?h, \\$255\\.00').test(t), 'Max is owed 15 h, $255.00 (Dec 14-15)');
  ok(await page.evaluate(() => SSApp.state().payroll.runs[0].rows[0].reg === 2700), 'the saved run is not rewritten');
  await shot('3-saved-gap');
  await page.click('main .rungap button:has-text("Pay the difference in the Dec 16–31 run")');
  await page.waitForTimeout(600);
  ok(/Added to the Dec 16–31 pay run/.test(await text()), 'the card says where it went');
  const cr = await page.evaluate(id => {
    const r = SSApp.payroll.figure({ start: '2026-12-16', end: '2026-12-31' }).rows.find(x => x.id === id);
    return { gross: r.gross, corr: r.corr };
  }, who.max);
  ok(cr.gross === 382.5 && cr.corr && cr.corr[0].label === 'Correction for Dec 1–15', 'Dec 16-31 run: $127.50 + $255.00 correction (' + JSON.stringify(cr) + ')');
  await page.evaluate(() => {
    SSApp.state().payPer = { start: '2026-12-16', end: '2026-12-31' };
  });
  await go('#/payroll');
  ok(/incl\. \$255\.00 correction for Dec 1–15/.test(await text()), 'the run shows the correction line');
  await page.evaluate(() => {
    SSApp.state().payroll.corr = [];
    SSApp.state().payroll.runs = [];
    SSApp.save();
  });

  // ---------- 5. a missed clock-out on its run ----------
  await page.evaluate(w => {
    const S = SSApp.state(),
      max = S.shifts.team[S.site].find(x => x.id === w.max);
    S.shifts.punches[S.site].push({ id: 'open14', pid: max.id, who: max.n, in: '2026-12-11T09:00:00', brk: 0 });
    S.payPer = { start: '2026-12-01', end: '2026-12-15' };
    SSApp.save();
  }, who);
  await go('#/payroll');
  t = await text();
  ok(/1 open clock-in not counted/.test(t) && (await page.locator('main .openline a[href="#/timesheets/fix.open14"]').count()) === 1, 'Payroll: "1 open clock-in not counted: Fix it ›"');
  await shot('5-open');
  await page.evaluate(() => SSApp.payPeriods && (SSApp.state().payPer = null));
  await go('#/payperiod', 'manager');
  // the manager's Pay period opens on the period to pay now (Dec 16-31): step back one
  if (!/Dec 1 to Dec 15/.test(await text())) {
    await page.click('main .ppnav button:has-text("Earlier")');
    await page.waitForTimeout(600);
  }
  ok((await page.locator('main .openline a[href="#/timesheets/fix.open14"]').count()) === 1, 'Pay period (manager) shows it too');
  await page.evaluate(() => {
    const S = SSApp.state();
    S.shifts.punches[S.site] = S.shifts.punches[S.site].filter(p => p.id !== 'open14');
    SSApp.save();
  });

  // ---------- 6. opens on the oldest unpaid period ----------
  await page.evaluate(() => {
    SSApp.state().payPer = { start: '2026-11-16', end: '2026-11-30', sess: 'an-earlier-visit' };
  });
  await go('#/payroll');
  t = await text();
  ok(/Dec 1, 2026 to Dec 15, 2026 · payday/.test(t), 'opens on Dec 1–15 (payday passed, not paid), not the last period looked at');

  // ---------- 4. Mark as paid ----------
  await page.click('main button:has-text("Save this pay run")');
  await page.waitForTimeout(600);
  ok(/Dec 1, 2026 to Dec 15, 2026/.test(await text()), 'saving stays on the same period');
  ok((await page.inputValue('main form.paidform .paidrow input[name=on]')) === '2026-12-28', '"Paid on" starts on today (Dec 28), by the button');
  ok((await page.locator('main form.paidform .paidrow button:has-text("Mark as paid")').count()) === 1, 'the day box and Mark as paid sit together');
  await page.click('main form.paidform button:has-text("It left on payday")');
  ok((await page.inputValue('main form.paidform input[name=on]')) === '2026-12-18', '"It left on payday" fills Dec 18 (Dec 20 is a Sunday)');
  await shot('4-paid-on');
  await page.fill('main form.paidform input[name=on]', '2026-12-28');
  await page.click('main form.paidform button:has-text("Mark as paid")');
  await page.waitForTimeout(700);
  t = await text();
  ok(/Paid Dec 28, 2026 \(payday Dec 18, 2026\)/.test(t), 'paid on the day typed');
  await page.evaluate(() => {
    SSApp.state().payPer = { start: '2026-12-01', end: '2026-12-15', sess: 'an-earlier-visit' };
  });
  await go('#/payroll');
  ok(/Dec 16, 2026 to Dec 31, 2026 · payday/.test(await text()), 'all paid: opens on the period to pay now (Dec 16–31)');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
