// Run: node tests/paydate-w24-test.js [screenshot folder]
// Dec 27 (a07): pay dates that can't put money in the wrong month or year.
//   1. "Day it left the bank" starts on payday (empty before payday); a day before payday asks first and says the year.
//   2. A payday on a weekend or bank holiday moves to the business day before, and the screens say so.
//   3. Pay logged once a month in Expenses counts for its month; with none, a soft "check it covers" line.
//   4. Needs you: "Payday Dec 31: save the pay run by …" when payday is within 7 days and no run is saved.
//   5. Sales tax: "I paid November 2026" on each button; the latest period to pay shows outside the fold.
//   6. Payroll asks "Who pays your team?" until the owner picks (Gusto is only the stored default).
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
  let answer = true,
    t = '';
  async function open(time) {
    await ctx.clock.install({ time });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(e.message));
    page.on('dialog', d => {
      said.push(d.message());
      if (answer) d.accept();
      else d.dismiss();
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
  // every two weeks, periods Dec 13-26; one person worked in each of the last periods
  const setup = (lag, extra) =>
    page.evaluate(
      ([lag, extra]) => {
        const S = SSApp.state(),
          site = S.site;
        S.pay = S.pay || {};
        S.pay.period = { freq: 'biweekly', anchor: '2026-11-29', lag, at: '2026-12-27', ok: true };
        delete S.payPer;
        S.payroll = Object.assign({ settings: { provider: 'gusto' }, runs: [], people: {} }, extra || {});
        S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll' && x.cat !== 'Payroll taxes');
        const p = S.shifts.team[site].filter(x => x.tier !== 'owner')[0];
        const pn = (id, a, b) => ({ id, pid: p.id, who: p.n, in: a, out: b, brk: 0 });
        S.shifts.punches[site] = [
          pn('w1', '2026-11-16T09:00:00', '2026-11-16T17:00:00'),
          pn('w2', '2026-12-01T09:00:00', '2026-12-01T17:00:00'),
          pn('w3', '2026-12-15T09:00:00', '2026-12-15T17:00:00'),
        ];
        SSApp.save();
      },
      [lag, extra],
    );

  // ---------- 2. a weekend or bank holiday payday moves to the business day before ----------
  await setup(8);
  const mv = await page.evaluate(() => {
    const P = SSApp.payPeriods,
      per = { start: '2026-12-13', end: '2026-12-26' };
    return {
      pd: P.payday(per),
      note: P.movedNote(per),
      mon: P.payOn('2026-12-26', 9),
      zero: P.payOn('2026-12-19', 0),
      thx: P.bankHoliday('2026-11-26'),
      mlk: P.bankHoliday('2027-01-18'),
      // the IRS dates in payroll.js still move off holidays (MLK Day 2027 is Jan 18)
      lag: SSApp.payroll.lagFor('gusto', 'biweekly', '2026-12-13'),
    };
  });
  ok(mv.pd === '2026-12-31', '8 days after Dec 26 is Sunday Jan 3: paid Thursday Dec 31 (Jan 1 is a bank holiday): ' + mv.pd);
  ok(/moved from Sun, Jan 3: a weekend; this pay counts in 2026/.test(mv.note), 'and it says so: ' + mv.note);
  ok(mv.mon === '2027-01-04', 'a Monday payday stays: ' + mv.mon);
  ok(mv.zero === '2026-12-21', 'payday on the last day (a Saturday) never moves into the period: Monday after: ' + mv.zero);
  ok(mv.thx && mv.mlk, 'Thanksgiving and MLK Day are bank holidays');
  ok(mv.lag >= 5 && mv.lag <= 31, "the payday gap for Gusto's lead still works: " + mv.lag);
  await go('#/payperiod', 'owner');
  await page.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true)));
  t = await text();
  ok(/payday Dec 31 \(moved from Sun, Jan 3: a weekend; this pay counts in 2026\)/.test(t) || /moved from Sun, Jan 3/.test(t), 'Pay period shows the moved payday');
  ok(/business day before\)/.test(t), 'the schedule line says the rule');

  // ---------- 4. Needs you: "Payday Dec 31: save the pay run by …" ----------
  let needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t));
  const pn = needs.find(x => /^Payday Dec 31: save the pay run by/.test(x)) || '';
  ok(/save the pay run by Dec 27$/.test(pn), 'Gusto: payday within 7 days and no run: on Needs you, by today (its 4-day lead): ' + pn);
  await page.evaluate(() => {
    SSApp.state().payroll.settings = { provider: 'self', picked: true };
    SSApp.save();
  });
  needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t));
  ok(needs.includes('Payday Dec 31: save the pay run by Dec 31'), 'doing it yourself: by payday');
  needs = await page.evaluate(() => {
    SSApp.state().tier = 'manager';
    return SSAreas.needsList().map(x => x.t);
  });
  ok(!needs.some(x => /save the pay run/.test(x)), 'not for a manager');
  await setup(16);
  needs = await page.evaluate(() => {
    SSApp.state().tier = 'owner';
    return SSAreas.needsList().map(x => x.t);
  });
  ok(!needs.some(x => /save the pay run/.test(x)), 'payday more than 7 days away: not yet');

  // ---------- 6. "Who pays your team?" until the owner picks ----------
  await setup(8);
  await page.evaluate(() => {
    SSApp.state().payPer = { start: '2026-12-13', end: '2026-12-26' };
    SSApp.save();
  });
  await go('#/payroll');
  await page.click('main button:has-text("Save this pay run")');
  await page.waitForTimeout(700);
  t = await text();
  ok(/1\. Who pays your team\?/.test(t) && !/In Gusto:/.test(t), 'nothing picked: asks "Who pays your team?", no Gusto steps');
  ok(/Your payroll service withholds the taxes/.test(t), 'the header names no service yet');
  ok((await page.locator('main .whopay button').allInnerTexts()).join('|') === 'Gusto|QuickBooks Payroll|We do payroll ourselves|Another payroll service', 'four answers');
  await shot('w24-paydate-who');
  await page.click('main .whopay button:has-text("QuickBooks Payroll")');
  await page.waitForTimeout(600);
  t = await text();
  ok(/1\. Send the hours to QuickBooks Payroll/.test(t) && /In QuickBooks: Payroll/.test(t), 'after picking, the steps follow it');
  ok(await page.evaluate(() => SSApp.state().payroll.settings.picked === true && SSApp.state().payroll.runs[0].provider === 'quickbooks'), 'kept on settings and the run');

  // ---------- 1. Day it left the bank: payday, not today; early asks first ----------
  const day = await page.inputValue('main form.paidform input[name=on]');
  ok(day === '', 'payday (Dec 31) is after today: the day box starts empty, not Dec 27: "' + day + '"');
  await page.evaluate(() => {
    const r = SSApp.state().payroll.runs[0];
    r.payday = '2027-01-04'; // a January payday
    SSApp.save();
    SSApp.route();
  });
  await page.waitForTimeout(600);
  await page.fill('main form.paidform input[name=on]', '2026-12-27');
  said.length = 0;
  answer = false;
  await page.click('main form.paidform button:has-text("Mark as paid")');
  await page.waitForTimeout(500);
  ok(/^Paid early, on Dec 27, 2026\? Payday is Jan 4, 2027\. This counts in 2026, not 2027\.$/.test(said[0] || ''), 'asks first: ' + said[0]);
  ok(await page.evaluate(() => SSApp.state().payroll.runs[0].status !== 'paid'), 'Cancel: not saved');
  answer = true;
  await page.click('main form.paidform button:has-text("Mark as paid")');
  await page.waitForTimeout(600);
  ok(await page.evaluate(() => { const r = SSApp.state().payroll.runs[0]; return r.status === 'paid' && r.paid.on === '2026-12-27'; }), 'OK: saved on the day typed');
  // a payday that has passed starts on payday
  await page.evaluate(() => {
    const S = SSApp.state(),
      r = S.payroll.runs[0];
    r.status = 'ready';
    delete r.paid;
    r.payday = '2026-12-24';
    S.exp = S.exp.filter(x => !/^payroll:/.test(String(x.src || '')));
    SSApp.save();
    SSApp.route();
  });
  await page.waitForTimeout(600);
  // w33 (a07): payday passed: today (the day it is marked), with "It left on payday" one tap away
  ok((await page.inputValue('main form.paidform input[name=on]')) === (await page.evaluate(() => SSApp.isoDay(new Date()))), 'payday passed: starts on today');
  await page.click('main form.paidform button:has-text("It left on payday")');
  ok((await page.inputValue('main form.paidform input[name=on]')) === '2026-12-24', '"It left on payday" fills payday');

  // ---------- 3. pay logged monthly in Expenses before the schedule ----------
  await setup(5, { settings: { provider: 'gusto', picked: true } });
  const mo = await page.evaluate(() => {
    const S = SSApp.state(),
      add = (id, date) => S.exp.push({ id, site: S.site, date, cat: 'Payroll', amt: 2000 });
    add('m1', '2026-10-31');
    add('m2', '2026-11-30');
    const st = { freq: 'biweekly', anchor: '2026-11-29', lag: 5 };
    const a = SSApp.payPeriods.splitOf(st).missed.map(m => m.per.start + ':' + !!m.monthly);
    S.exp = S.exp.filter(x => x.id !== 'm2');
    add('m0', '2026-09-30');
    const b = SSApp.payPeriods.splitOf(st).missed.map(m => m.per.start + ':' + !!m.monthly);
    const od = SSApp.payroll.overdue().map(x => x.t);
    return { a, b, od };
  });
  ok(!mo.a.some(x => /^2026-11-29/.test(x)) && !mo.a.some(x => /^2026-11-15/.test(x)), 'a monthly Payroll expense in November counts for Nov 15-28 and Nov 29-Dec 12: ' + mo.a.join(','));
  // Dec 27 (a07, anchor 16): Nov 15-28 starts before the schedule's first day (Nov 29), so it is not flagged at all
  ok(!mo.b.some(x => /^2026-11-15/.test(x)) && mo.b.includes('2026-11-29:true'), 'no November expense, but pay was logged monthly: flagged softly: ' + mo.b.join(','));
  // fixw37 (a06): saved Dec 27, after that payday: not on Needs you at all (Payroll says what Expenses hold)
  ok(!mo.od.length, 'a payday from before the schedule was saved is not on Needs you: ' + mo.od.join(' | '));
  await go('#/payperiod');
  await page.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true)));
  if (await page.locator('main input[name=anchor]').count()) {
    await page.fill('main input[name=anchor]', '2026-11-29');
    await page.dispatchEvent('main input[name=anchor]', 'change');
    await page.waitForTimeout(200);
    const sp = await page.locator('main .ppsplit').first().innerText();
    ok(/Earlier pay was logged monthly; check it covers Nov 29–Dec 12\./.test(sp) && !/No pay recorded: Nov 29/.test(sp), 'the schedule form says it softly: ' + sp);
  } else ok(false, 'the schedule form is on Pay period');
  // a single biweekly expense is not "monthly": the strict rule stands
  const one = await page.evaluate(() => {
    const S = SSApp.state();
    S.exp = S.exp.filter(x => x.cat !== 'Payroll');
    S.exp.push({ id: 'b1', site: S.site, date: '2026-12-04', cat: 'Payroll', amt: 300 });
    return SSApp.payPeriods.splitOf({ freq: 'biweekly', anchor: '2026-11-29', lag: 5 }).missed.map(m => m.per.start + ':' + !!m.monthly);
  });
  ok(one.includes('2026-11-29:false'), 'one Payroll expense in December does not cover Nov 29-Dec 12: ' + one.join(','));

  // ---------- 5. sales tax: "I paid <period>", and the latest period to pay outside the fold ----------
  await page.evaluate(async () => {
    const S = SSApp.state(),
      cf = (S.cashflow = S.cashflow || {}),
      c = (cf[S.site] = cf[S.site] || {});
    c.days = Object.assign(c.days || {}, { '2026-11-10': { total: 1070, tax: 70, at: '2026-11-10' } });
    S.duties = S.duties || {};
    const d = (S.duties[S.site] = S.duties[S.site] || {});
    d.a = Object.assign(d.a || {}, { salesTax: 'month', salesDay: 28 });
    d.stAsked = true;
    d.stPaid = [];
    // every period already due is paid; November (due Dec 28) is not due yet
    SSApp.daySales
      .stPeriods()
      .filter(p => p.due < '2026-12-27' && p.tax.amt > 0)
      .forEach(p => d.stPaid.push({ id: 'x' + p.from, from: p.from, to: p.to, d: p.due, amt: p.tax.amt }));
    d.taxBefore = d.taxBefore || 'yes';
    SSApp.save(true);
  });
  await go('#/money');
  await page.waitForTimeout(2500);
  const nx = await page.evaluate(() => {
    const t = document.querySelector('main .stnext'),
      det = document.querySelector('main details.stlist');
    return {
      row: t ? t.innerText : '',
      open: det ? det.open : null,
      btns: [...document.querySelectorAll('main .stnext button, main details.stlist button')].map(b => b.textContent),
      dup: det ? /November 2026/.test(det.innerText) : null,
    };
  });
  ok(/November 2026/.test(nx.row) && nx.btns.includes('I paid November 2026'), 'the latest period to pay is outside the fold, its button names it: ' + nx.row.replace(/\s+/g, ' '));
  ok(nx.open === false && nx.dup === false, 'the rest stays folded, November is not listed twice');
  ok(!nx.btns.includes('I paid it'), 'no bare "I paid it" in the sales tax list: ' + nx.btns.join(' | '));
  await shot('w24-paydate-salestax');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
