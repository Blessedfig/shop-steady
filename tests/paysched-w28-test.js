// Run: node tests/paysched-w28-test.js [screenshot folder]
// Dec 27 (anchor 16): pay and weekly numbers, round 8.
//   1. (a07) A new pay schedule never flags periods that start before its first day; one line says so instead.
//   2. (a09) A manager on Pay period sees hours only: no schedule picker, no pay-missing alarm.
//   3. (a07) No payroll service is named before "Who pays your team?" is answered.
//   4. (a07) A pay run saved, not paid: "Pay the team by Jan 5 · have $X in the bank 2 business days before".
//   5. (a04) Planned pay says wages and employer taxes apart.
//   6. (a04, a06, a08) Weekly labor %: a day with no clock-ins and no sales counts as closed.
//   7. (a04) Rent with no receipt: the toast says a lease or bank statement is the proof.
//   8. (a05) Recent changes names a clock-out fix and "2025 settled", with the record's own time.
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
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | '));
  const shot = async n => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
  };
  // no pay schedule yet; one person worked Dec 1, Dec 8, Dec 15 and Dec 22; pay typed once, on Nov 30
  const setup = (sched, settings) =>
    page.evaluate(
      ([sched, settings]) => {
        const S = SSApp.state(),
          site = S.site;
        S.pay = S.pay || {};
        if (sched) S.pay.period = sched;
        else delete S.pay.period;
        delete S.payPer;
        S.payroll = { settings: settings || { provider: 'gusto' }, runs: [], people: {} };
        S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll' && x.cat !== 'Payroll taxes');
        S.exp.push({ id: 'w28p', site, date: '2026-11-30', cat: 'Payroll', amt: 1800, payee: 'Payroll', note: '' });
        const p = S.shifts.team[site].filter(x => x.tier !== 'owner')[0];
        const pn = (id, d) => ({ id, pid: p.id, who: p.n, in: d + 'T09:00:00', out: d + 'T17:00:00', brk: 0 });
        S.shifts.punches[site] = ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22'].map((d, i) => pn('w28' + i, d));
        SSApp.save();
      },
      [sched || null, settings || null],
    );

  // ---------- 1. a new schedule from Dec 13 ----------
  await setup();
  await go('#/payperiod');
  const typeSched = (freq, anchor) =>
    page.evaluate(
      ([freq, anchor]) => {
        const f = document.querySelector('main form select[name=freq]').form;
        f.elements.freq.value = freq;
        f.elements.anchor.value = anchor;
        f.elements.anchor.dispatchEvent(new Event('input', { bubbles: true }));
      },
      [freq, anchor],
    );
  await typeSched('biweekly', '2026-12-13');
  await page.waitForTimeout(300);
  let sp = await page.locator('main .ppsplit').innerText();
  ok(!/No pay recorded: Nov 29/.test(sp), 'every two weeks from Dec 13: no "No pay recorded: Nov 29 to Dec 12" (' + sp + ')');
  ok(/Before Dec 13 you paid on a different schedule\./.test(sp), 'one line instead: "Before Dec 13 you paid on a different schedule."');
  await shot('1-schedule');
  await typeSched('biweekly', '2026-11-29');
  await page.waitForTimeout(300);
  sp = await page.locator('main .ppsplit').innerText();
  ok(/No pay recorded: Nov 29 to Dec 12/.test(sp), 'from Nov 29 that period is real, and still flagged (' + sp + ')');
  // saved from Dec 13: Today's Needs you has no payday from before it
  await setup({ freq: 'biweekly', anchor: '2026-12-13', lag: 5, at: '2026-12-27', ok: true });
  const od = await page.evaluate(() => SSApp.payroll.overdue().map(x => x.t).join(' | '));
  ok(!/Nov 29|Dec 12/.test(od), 'saved from Dec 13: no overdue payday for Nov 29 to Dec 12 (' + od + ')');

  // ---------- 2. a manager on Pay period ----------
  await setup();
  await go('#/payperiod', 'manager');
  let t = await text();
  ok(/The owner hasn't set the pay schedule yet\./.test(t), 'manager, no schedule: "The owner hasn\'t set the pay schedule yet."');
  ok(!/First, the pay schedule/.test(t) && !(await page.locator('main select[name=freq]').count()), 'manager: no schedule picker');
  ok(!/No pay recorded|payday .* passed/.test(t), 'manager: no pay-missing alarm');
  await shot('2-manager');
  await setup({ freq: 'biweekly', anchor: '2026-11-29', lag: 5, at: '2026-12-20', by: 'Morgan', ok: false });
  await go('#/payperiod', 'manager');
  t = await text();
  ok(
    !(await page.locator('main button', { hasText: 'Save the pay schedule' }).count()) && !/No pay recorded/.test(t),
    'manager, schedule set: hours only, no Save the pay schedule',
  );
  ok(/To change it, ask the owner\./.test(t), 'manager: "To change it, ask the owner."');
  await go('#/payperiod');
  ok((await page.locator('main button', { hasText: 'Save the pay schedule' }).count()) === 1, 'the owner still has the form');

  // ---------- 3 and 4. a saved run, the service not picked yet ----------
  await setup({ freq: 'biweekly', anchor: '2026-11-29', lag: 10, at: '2026-12-27', ok: true });
  await page.evaluate(() => {
    const S = SSApp.state(),
      P = SSApp.payPeriods,
      per = { start: '2026-12-13', end: '2026-12-26' },
      f = SSApp.payroll.figure(per);
    S.payroll.runs.push({
      id: 'run-w28',
      site: S.site,
      start: per.start,
      end: per.end,
      payday: P.payday(per),
      rows: f.rows,
      status: 'ready',
      made: new Date().toISOString(),
      provider: 'gusto',
    });
    S.payPer = per; // w33: Payroll opens on the oldest unpaid period (Nov 29-Dec 12 here); this checks the saved one
    SSApp.save();
  });
  await go('#/payroll');
  t = await text();
  ok(!/Gusto does these/.test(t) && !/Gusto/.test(await page.locator('main .taxdue').allInnerTexts().then(x => x.join(' '))), 'not picked: the tax line names no service');
  ok(/Who files these follows your answer/.test(t), 'the tax line points to "Who pays your team?"');
  const pd = await page.evaluate(() => SSApp.payroll.payDue().map(x => x.t).join(' | '));
  ok(/^Pay the team by Jan 5 · have \$[\d,]+ in the bank 2 business days before$/.test(pd), 'Needs you: ' + pd);
  await page.evaluate(() => {
    const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { quick: { done: true } });
    SSApp.save();
  });
  await go('#/home');
  await page.waitForTimeout(1500);
  ok(
    (await page.evaluate(() => [...document.querySelectorAll('main .card.needs')].map(c => c.textContent).join(' '))).includes(pd),
    'the payday line is in Today\'s Needs you',
  );
  await page.evaluate(() => {
    SSApp.state().payroll.runs[0].status = 'paid';
    SSApp.save();
  });
  ok((await page.evaluate(() => SSApp.payroll.payDue().length)) === 0, 'marked paid: the line goes');

  // ---------- 5. planned pay ----------
  const pl = await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site,
      p = S.shifts.team[site].filter(x => x.tier !== 'owner')[1] || S.shifts.team[site].filter(x => x.tier !== 'owner')[0];
    S.pay = S.pay || {};
    S.pay.people = S.pay.people || {};
    S.pay.people[p.id] = Object.assign({}, S.pay.people[p.id], { rate: 14 });
    S.shifts.punches[site] = S.shifts.punches[site].filter(x => x.pid !== p.id);
    S.shifts.sched[site] = (S.shifts.sched[site] || []).filter(s => s.date < '2026-12-27' || s.date > '2027-01-02');
    S.shifts.sched[site].push({ id: 'w28s', who: p.n, date: '2026-12-29', start: '10:00', end: '17:00' });
    SSApp.save(true);
    return p.n;
  });
  await go('#/week/2026-12-27');
  const ps = await page.locator('main .plansplit').allInnerTexts();
  ok(ps.length === 1 && /^\$[\d,.]+ pay \+ about \$[\d,.]+ employer taxes \(estimate\)$/.test(ps[0]), 'Planned pay for ' + pl + ': ' + ps.join(' | '));

  // ---------- 6. labor %: no clock-ins and no sales counts as closed ----------
  const setWeek = (days, punchDays) =>
    page.evaluate(
      ([d, pds]) => {
        const S = SSApp.state(),
          site = S.site,
          p = S.shifts.team[site].filter(x => x.tier !== 'owner')[0];
        S.cashflow = S.cashflow || {};
        S.cashflow[site] = { days: d };
        S.setup[site] = Object.assign(S.setup[site] || {}, { pos: 'none' });
        S.shifts.punches[site] = pds.map((x, i) => ({ id: 'w28w' + i, pid: p.id, who: p.n, in: x + 'T10:00:00', out: x + 'T16:00:00', brk: 0 }));
        if (S.shifts.closed) delete S.shifts.closed[site];
        SSApp.save(true);
      },
      [days, punchDays],
    );
  const sales = {},
    worked = [];
  ['21', '22', '23', '24', '26'].forEach(d => {
    sales['2026-12-' + d] = { total: 400 };
    worked.push('2026-12-' + d);
  });
  await setWeek(sales, worked);
  await go('#/week/2026-12-20');
  t = await text();
  let lab = (t.match(/Labor as % of sales[^\n]*/) || [''])[0];
  ok(/\d%/.test(lab) && !/waits for/.test(lab), 'Sun Dec 20 and Christmas: nobody clocked in, no sales: labor % shows (' + lab + ')');
  await setWeek(sales, worked.concat('2026-12-25'));
  await go('#/week/2026-12-20');
  lab = ((await text()).match(/Labor as % of sales[^\n]*/) || [''])[0];
  ok(/waits for sales on Fri, Dec 25/.test(lab), 'someone clocked in on Christmas: labor % waits for its sales (' + lab + ')');
  await go('#/week/2026-12-27');
  const cell = await page.evaluate(() => {
    const r = [...document.querySelectorAll('main table.tbl tr')].find(x => /^Labor as % of sales/.test(x.cells[0].textContent));
    return r ? r.cells[1].textContent : 'no row';
  });
  ok(cell !== 'no row' && !/Dec 2[0-6]/.test(cell), 'this week (Dec 27) never waits for a day of last week (' + cell + ')');
  await shot('6-week');

  // ---------- 7. rent with no receipt ----------
  await go('#/expenses');
  await page.selectOption('main select[name=cat]', 'Rent or mortgage');
  await page.fill('main input[name=amt]', '1200');
  await page.selectOption('main select[name=covers]', { index: 1 }); // w30: the month is asked
  await page.locator('main form button[type=submit]').click();
  await page.waitForTimeout(700);
  const ts = await toasts();
  ok(/^Saved: .* on \w+, \w+ \d+\. A lease or bank statement is your proof for rent\./.test(ts) && !/everything the IRS asks for/.test(ts), 'rent toast: ' + ts);

  // ---------- 8. Recent changes ----------
  const nm = await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site,
      p = S.shifts.team[site].filter(x => x.tier !== 'owner')[0],
      at = '2026-12-27T20:10:00.000Z',
      at2 = '2026-12-27T20:30:00.000Z';
    S.shifts.punches[site] = [
      {
        id: 'w28f',
        pid: p.id,
        who: p.n,
        in: '2026-12-26T10:00:00',
        out: '2026-12-26T18:00:00',
        brk: 0,
        edits: [{ at, by: 'Owner', was: { in: '2026-12-26T10:00:00' }, why: 'forgot' }],
      },
    ];
    S.duties = S.duties || {};
    S.duties[site] = S.duties[site] || {};
    S.duties[site].filed = { 2025: { yes: true, settled: true, at: at2 } };
    const W = SSApp.changeWords,
      row = (ref, op, t) => ({ tbl: 'app_docs', ref, op, at: t, n_before: null, n_after: 1 });
    return {
      who: p.n.replace(/ \(sample\)$/, ''),
      fix: W.moneyName(row('payroll', 'insert', '2026-12-27T20:10:40.000Z')),
      fixAt: W.moneyAt(row('payroll', 'insert', '2026-12-27T20:10:40.000Z')),
      tax: W.moneyName(row('tax', 'insert', '2026-12-27T20:30:20.000Z')),
      duty: W.moneyName(row('duties', 'update', '2026-12-27T20:30:20.000Z')),
      far: W.moneyName(row('payroll', 'insert', '2026-12-27T23:00:00.000Z')),
      notes: W.moneyName(row('notes', 'update', '2026-12-27T20:10:40.000Z')),
    };
  });
  ok(nm.fix === 'Fixed ' + nm.who + "'s clock-out Dec 26", 'clock-out fix: ' + nm.fix);
  ok(nm.fixAt === '2026-12-27T20:10:00.000Z', 'its time is the fix record\'s own (' + nm.fixAt + ')');
  ok(nm.tax === 'Marked 2025 filed and settled' && nm.duty === nm.tax, '2025 settled: ' + nm.tax + ' / ' + nm.duty);
  ok(!nm.far && !nm.notes, 'nothing near, or another area changed: no borrowed name');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
