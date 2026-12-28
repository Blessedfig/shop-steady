// Run: node tests/payfix-w23-test.js [screenshot folder]
// Dec 27 (a07): payroll math and pay periods, in the demo store.
//   1. Wage caps count every earlier run of the year, saved or paid; a January payday starts the caps over.
//   2. A payday that passed with no pay run and no Payroll expense is on Today's Needs you, also from before the
//      schedule was set; the schedule form says it as you type, and days a new schedule would pay twice.
//      Every two weeks is offered on both weeks.
//   3. "Start this run over" names what it clears (typed take-home) and has Undo.
//   5. Doing payroll yourself: one plain line and an "Example ›" fold.
//   4. Days 1-10: "Close <last month>: N of 5 checks done" at the top of Money.
//   6. Money keeps its place when the month card redraws; "I paid it" opens on screen with the cursor in it.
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
  async function open(time) {
    await ctx.clock.install({ time });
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
    return page;
  }
  const said = [];
  // Sunday Dec 27, 2026, 9 PM
  let page = await open(new Date(2026, 11, 27, 21));
  const go = async (hash, tier) => {
    await page.evaluate(
      ([h, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = h;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(800);
  };
  const text = () => page.locator('main').innerText();
  const shot = async n => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
  };

  // Every two weeks from Dec 13, Gusto, no runs; one person with hours in each of the last three periods.
  const who = await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site;
    S.pay = S.pay || {};
    S.pay.period = { freq: 'biweekly', anchor: '2026-11-29', lag: 7, at: '2026-12-27', ok: true };
    delete S.payPer;
    S.payroll = { settings: { provider: 'gusto' }, runs: [], people: {} };
    S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll' && x.cat !== 'Payroll taxes');
    const p = S.shifts.team[site].filter(x => x.tier !== 'owner')[0];
    const pn = (id, a, b) => ({ id, pid: p.id, who: p.n, in: a, out: b, brk: 0 });
    S.shifts.punches[site] = [
      pn('w1', '2026-11-16T09:00:00', '2026-11-16T17:00:00'),
      pn('w2', '2026-12-01T09:00:00', '2026-12-01T17:00:00'),
      pn('w3', '2026-12-15T09:00:00', '2026-12-15T17:00:00'),
    ];
    SSApp.save();
    return { id: p.id, n: p.n };
  });

  // ---------- 1. wage caps: earlier runs count, saved or paid; a January payday starts the year over ----------
  const caps = await page.evaluate(id => {
    const P = SSApp.payroll,
      S = SSApp.state(),
      rows = g => [{ id, n: 'x', gross: g, rows: [] }];
    S.payroll.people[id] = { before: { 2026: 6000 } };
    const early = { id: 'r1', site: S.site, start: '2026-11-15', end: '2026-11-28', payday: '2026-12-05', rows: rows(900), status: 'ready' };
    const later = { id: 'r2', site: S.site, start: '2026-11-29', end: '2026-12-12', payday: '2026-12-19', rows: rows(500), status: 'ready' };
    S.payroll.runs = [early, later];
    const a = P.employerCost(later.rows, '2026', later);
    early.status = 'paid';
    const b = P.employerCost(later.rows, '2026', later);
    const c = P.employerCost(early.rows, '2026', early); // the later run never counts toward an earlier one
    const jan = P.employerCost(rows(500), '2027', { start: '2026-12-13', end: '2026-12-26', payday: '2027-01-02', rows: rows(500) });
    S.payroll.runs = [];
    delete S.payroll.people[id];
    return { a, b, c, jan };
  }, who.id);
  ok(Math.abs(caps.a.futa - 0.6) < 0.001, 'a saved (not paid) earlier run counts: $6,900 before, $100 left under $7,000 (FUTA $0.60): ' + caps.a.futa);
  ok(Math.abs(caps.b.futa - 0.6) < 0.001, 'and the same once it is paid');
  ok(Math.abs(caps.c.futa - 5.4) < 0.001, 'the later run never counts toward the earlier one (0.6% of $900 = $5.40): ' + caps.c.futa);
  ok(caps.jan.futa === 3, 'a January payday: the caps start over (0.6% of $500 = $3): ' + caps.jan.futa);

  // ---------- 2. a payday passed with no pay: on Today, and on the schedule form as you type ----------
  const od = await page.evaluate(() => SSApp.payroll.overdue().map(x => x.t));
  // fixw37 (a06): a payday from before the schedule was saved (Dec 27) is never on Needs you
  ok(!od.length, 'paydays from before the schedule was saved are not on Needs you: ' + od.join(' | '));
  const odA = await page.evaluate(() => {
    const st = SSApp.state().pay.period,
      was = st.at;
    st.at = '2026-12-01';
    const o = SSApp.payroll.overdue().map(x => x.t);
    st.at = was;
    return o;
  });
  // Dec 27 (a07, anchor 16): a period that starts before the schedule's first day (Nov 29) is never flagged
  ok(
    odA.some(t => /Nov 29, 2026 to Dec 12, 2026/.test(t)) && !odA.some(t => /Nov 15, 2026 to Nov 28, 2026/.test(t)),
    'saved Dec 1: paydays from the schedule\'s first day, with hours and no pay in Expenses, are on Needs you (none from before it): ' +
      odA.join(' | '),
  );
  await page.evaluate(() => {
    SSApp.state().exp.push({ id: 'px', site: SSApp.state().site, date: '2026-12-04', cat: 'Payroll', amt: 300 });
    SSApp.save();
  });
  const od2 = await page.evaluate(() => SSApp.payroll.overdue().map(x => x.t));
  ok(!od2.some(t => /Nov 15, 2026 to Nov 28/.test(t)), 'a Payroll expense after that period counts as paid');
  await go('#/payperiod');
  await page.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true)));
  await page.fill('main input[name=anchor]', '2026-12-06');
  await page.dispatchEvent('main input[name=anchor]', 'change');
  await page.waitForTimeout(200);
  let sp = await page.locator('main .ppsplit').first().innerText();
  // w24: Saturday Dec 26 moves back past Christmas to Thursday Dec 24
  ok(/No pay recorded: Dec 6 to Dec 19, payday Dec 24 passed\./.test(sp), 'the form says which payday passed with no pay: ' + sp);
  // a saved run Dec 13-26 and a schedule that starts Dec 20: those days would be in two periods
  await page.evaluate(() => {
    const S = SSApp.state();
    S.payroll.runs = [{ id: 'r9', site: S.site, start: '2026-12-13', end: '2026-12-26', payday: '2027-01-02', rows: [], status: 'ready' }];
  });
  await page.fill('main input[name=anchor]', '2026-12-20');
  await page.dispatchEvent('main input[name=anchor]', 'change');
  await page.waitForTimeout(200);
  sp = await page.locator('main .ppsplit').first().innerText();
  ok(/In two pay periods: Dec 20 to Dec 26 is already in the pay run Dec 13 to Dec 26\./.test(sp), 'days in two periods: ' + sp);
  // no schedule yet: every two weeks is offered on both weeks
  await page.evaluate(() => {
    const S = SSApp.state();
    delete S.pay.period;
    S.payroll.runs = [];
  });
  await go('#/home');
  await go('#/payperiod');
  const two = await page.locator('main .ppdates label').allInnerTexts();
  const bi = two.filter(t => /Every two weeks:/.test(t));
  ok(bi.length === 2 && bi.some(t => /Dec 13–26/.test(t)) && bi.some(t => /Dec 6–19/.test(t)), 'both two-week choices: ' + bi.join(' | '));
  await page.locator('main .ppdates label', { hasText: 'Dec 6–19' }).locator('input').check();
  ok((await page.inputValue('main input[name=anchor]')) === '2026-12-06', 'picking Dec 6-19 sets Dec 6');
  await page.locator('main .ppdates label', { hasText: 'Dec 13–26' }).locator('input').check();
  const anc = await page.inputValue('main input[name=anchor]');
  ok(anc === '2026-12-13', 'picking Dec 13-26 sets the first day: ' + anc);
  await shot('w23-payfix-dates');

  // ---------- 3. Start this run over says what it clears, and Undo puts it back ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    S.pay.period = { freq: 'biweekly', anchor: '2026-11-29', lag: 7, at: '2026-12-27', ok: true };
    S.payPer = { start: '2026-11-29', end: '2026-12-12' };
    S.payroll.settings.provider = 'self';
    SSApp.save();
  });
  await go('#/payroll');
  await page.click('main button:has-text("Save this pay run")');
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    const r = SSApp.state().payroll.runs[0];
    r.rows[0].wh = { fit: 20, sit: 5, fica: 9.18, other: 0 };
    SSApp.save();
    SSApp.route();
  });
  await page.waitForTimeout(500);
  let t = await text();
  ok(/Pay before taxes: .+ \$[\d.,]+\. Under Take-home below, type the taxes you hold back from each pay\./.test(t), 'doing it yourself: one plain line');
  await page.click('main details.diyeg summary');
  ok(/Sam takes home \$416\.75/.test(await page.locator('main details.diyeg').innerText()), 'a worked example under "Example ›"');
  said.length = 0;
  await page.click('main button:has-text("Start this run over")');
  await page.waitForTimeout(600);
  ok(/the take-home you typed/.test(said[0] || ''), 'the question names the typed take-home: ' + said[0]);
  ok(await page.evaluate(() => !SSApp.state().payroll.runs.length), 'the run is cleared');
  await page.click('#toasttray button:has-text("Undo")');
  await page.waitForTimeout(600);
  ok(
    await page.evaluate(() => {
      const r = SSApp.state().payroll.runs;
      return r.length === 1 && r[0].rows[0].wh && r[0].rows[0].wh.fit === 20;
    }),
    'Undo puts the run back with its take-home',
  );

  // ---------- 4 and 6. Jan 4: "Close December" at the top of Money; Money keeps its place ----------
  await page.close();
  page = await open(new Date(2027, 0, 4, 10));
  await go('#/money');
  await page.waitForTimeout(1500);
  const top = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('main .view .card')];
    const c = document.querySelector('main .closetop');
    return { idx: cards.indexOf(c), t: c ? c.innerText : '', thismonth: cards.indexOf(document.querySelector('main .thismonth')) };
  });
  ok(/^Close December: [0-5] of 5 checks done/.test(top.t), 'Money, Jan 4: ' + top.t.split('\n')[0]);
  ok(top.idx >= 0 && top.idx < top.thismonth, 'it sits above the month card');
  await shot('w23-payfix-closetop');
  await page.click('main .closetop button:has-text("Check them")');
  await page.waitForTimeout(1500);
  ok(await page.locator('main #monthclose').isVisible(), '"Check them" opens Last month at the Close card');
  // a redraw of the month (as after "Closed that day") keeps the Close card where it was on screen
  const moved = await page.evaluate(async () => {
    const c = document.getElementById('monthclose');
    window.scrollTo(0, window.scrollY + c.getBoundingClientRect().top - 40);
    await new Promise(r => setTimeout(r, 300));
    const was = document.getElementById('monthclose').getBoundingClientRect().top;
    // the same redraw as "Yes, closed every Sunday": the month card adds up again
    const btn = document.querySelector('main .closedays .linkbtn');
    if (btn) btn.click();
    await new Promise(r => setTimeout(r, 1500));
    return { was, now: document.getElementById('monthclose').getBoundingClientRect().top, clicked: !!btn };
  });
  ok(moved.clicked && Math.abs(moved.now - moved.was) < 40, 'the Close card stays put after "Closed that day" (' + Math.round(moved.was) + ' → ' + Math.round(moved.now) + ')');
  // "I paid it" opens in view with the cursor in it
  const paid = await page.evaluate(async () => {
    const b = [...document.querySelectorAll('main button')].find(x => /^I paid /.test(x.textContent));
    if (!b) return null;
    const d = b.closest('details');
    if (d) d.open = true;
    b.click();
    await new Promise(r => setTimeout(r, 300));
    const a = document.activeElement,
      r = a.getBoundingClientRect();
    return { date: a.type === 'date', inView: r.top >= 0 && r.bottom <= innerHeight };
  });
  ok(!paid || (paid.date && paid.inView), '"I paid it" puts the cursor in its day box, on screen' + (paid ? '' : ' (no period to pay here)'));

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
