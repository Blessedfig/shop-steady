// Run: node tests/payroll3-w25-test.js [screenshot folder]
// Dec 27 (anchor 14, a07): payroll you can write checks from.
//   1. Doing it yourself: take-home is "not ready" until federal and state withholding is typed or "No withholding"
//      is ticked; "Write each check" waits for it.
//   2. Bank holidays on a Sunday move to Monday (Jul 5, 2027); IRS holidays on a Saturday move to Friday.
//   3. A saved payday gap stays when the payroll service changes, and the screen says so.
//   4. A pay run marked paid replaces the time-clock estimate for its days in the month (not both).
//   5. "Fill in a guess" for wages before the app says "Guess: split by hours" by each box.
//   6. People > Pay tiles are named by their job.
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
  // every two weeks from Nov 29 (payday 5 days after), doing payroll ourselves, one person worked Dec 1 and Dec 8
  const setup = extra =>
    page.evaluate(extra => {
      const S = SSApp.state(),
        site = S.site;
      S.pay = S.pay || {};
      S.pay.period = { freq: 'biweekly', anchor: '2026-11-29', lag: 5, at: '2026-12-27', ok: true };
      S.payPer = { start: '2026-11-29', end: '2026-12-12' };
      S.payroll = { settings: { provider: 'self', picked: true }, runs: [], people: {} };
      S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll' && x.cat !== 'Payroll taxes');
      if (extra) S.exp.push(extra);
      const p = S.shifts.team[site].filter(x => x.tier !== 'owner')[0];
      const pn = (id, a, b) => ({ id, pid: p.id, who: p.n, in: a, out: b, brk: 0 });
      S.shifts.punches[site] = [
        pn('w2', '2026-12-01T09:00:00', '2026-12-01T17:00:00'),
        pn('w3', '2026-12-08T09:00:00', '2026-12-08T17:00:00'),
        pn('w4', '2026-12-15T09:00:00', '2026-12-15T17:00:00'),
      ];
      SSApp.save();
    }, extra || null);

  // ---------- 2. holidays ----------
  const hol = await page.evaluate(() => {
    const B = SSApp.payPeriods.bankHoliday,
      F = SSApp.payroll.fedHoliday;
    return {
      jul5: B('2027-07-05'), // Jul 4, 2027 is a Sunday
      jul5irs: F('2027-07-05'),
      dec24bank: B('2027-12-24'), // Dec 25, 2027 is a Saturday
      dec24irs: F('2027-12-24'),
      dec31irs: F('2027-12-31'), // Jan 1, 2028 is a Saturday
      jun18irs: F('2027-06-18'), // Jun 19, 2027 is a Saturday
      jun18bank: B('2027-06-18'),
      plainMon: B('2027-07-12'),
      plainFri: F('2027-07-09'),
      mlk: B('2027-01-18'),
      payOn: SSApp.payPeriods.payOn('2027-06-30', 5), // Jul 5 (Mon, holiday) moves to Fri Jul 2
    };
  });
  ok(hol.jul5 && hol.jul5irs, 'Jul 4, 2027 is a Sunday: Monday Jul 5 is a bank and IRS holiday');
  ok(!hol.dec24bank && hol.dec24irs, 'Dec 25, 2027 is a Saturday: banks stay open Friday Dec 24, the IRS keeps it that Friday');
  ok(hol.dec31irs && hol.jun18irs && !hol.jun18bank, 'Jan 1, 2028 and Jun 19, 2027 on a Saturday: IRS Friday before, not banks');
  ok(!hol.plainMon && !hol.plainFri && hol.mlk, 'ordinary days are not holidays; MLK Day still is');
  ok(hol.payOn === '2027-07-02', 'a payday on Monday Jul 5, 2027 moves to Friday Jul 2: ' + hol.payOn);

  // ---------- 6. People > Pay tiles ----------
  await setup();
  await go('#/people');
  const tiles = await page.locator('main a.tile b').allInnerTexts();
  ok(tiles.includes('Pay the team (Payroll)') && tiles.includes('Hours for this pay period'), 'tiles by job: ' + tiles.filter(x => /pay/i.test(x)).join(' | '));
  ok(!tiles.includes('Payroll') && !tiles.includes('Pay period'), 'no lookalike "Payroll" / "Pay period" tiles');

  // ---------- 5. Fill in a guess ----------
  await setup({ id: 'old1', site: await page.evaluate(() => SSApp.state().site), date: '2026-03-01', cat: 'Payroll', amt: 5000, payee: 'Old payroll', status: 'ok' });
  await go('#/payroll');
  await page.waitForTimeout(500);
  ok(await page.locator('main .beforestep').count(), 'Before this pay run card shows');
  ok(!(await page.locator('main .beforestep .guesstag:visible').count()), 'no guess label before the tap');
  await page.click('main .beforestep button:has-text("Fill in a guess")');
  const tag = await page.locator('main .beforestep .guesstag:visible').allInnerTexts();
  ok(tag.length > 0 && tag.every(x => x === 'Guess: split by hours. Type real year-to-date wages from your records.'), 'a guess label by each box: ' + tag[0]);
  await shot('w25-payroll3-guess');
  const box = page.locator('main .beforestep input[type=number]').first();
  await box.fill('1234');
  ok((await page.locator('main .beforestep .guesstag:visible').count()) === tag.length - 1, 'typing a real figure takes the label away');
  await box.fill(String(await page.evaluate(() => 0)));
  // saved as a guess: the label stays on Payroll setup
  await page.click('main .beforestep button:has-text("Fill in a guess")');
  await page.click('main .beforestep button:has-text("Save wages before the app")');
  await page.waitForTimeout(600);
  await go('#/payrollpaid');
  await page.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true)));
  t = await text();
  ok(/Guess\. Type real year-to-date wages from your records\./.test(t), 'a saved guess keeps its label on Paid');

  // ---------- 1. take-home not ready until withholding is typed ----------
  await setup();
  await go('#/payroll');
  await page.click('main button:has-text("Save this pay run")');
  await page.waitForTimeout(700);
  t = await text();
  const wi = await page.evaluate(() => SSApp.taxState());
  const need = wi.noIncome
    ? 'fill federal withholding (IRS Pub 15-T)'
    : wi.wi
      ? 'fill federal and Wisconsin withholding (IRS Pub 15-T, DOR Publication W-166)'
      : "fill federal and state withholding (IRS Pub 15-T, your state's tables)";
  ok(t.includes('Take-home not ready: ' + need + '.'), 'blank withholding: "Take-home not ready: ' + need + '"');
  ok(!/Write each check/.test(t), 'no "Write each check" yet');
  ok(t.includes('Take-home: not ready'), 'the take-home figure is not shown as final');
  ok(!(await page.locator('main button:has-text("Print pay stub")').count()), 'no pay stub yet');
  await shot('w25-payroll3-notready');
  // Save with the boxes still blank: still not ready
  await page.click('main form.takehome button[type=submit]');
  await page.waitForTimeout(600);
  t = await text();
  ok(t.includes('Take-home not ready') && !/Write each check/.test(t), 'saving blank boxes does not make it final');
  // typed federal (and state): ready
  await page.fill('main form.takehome input[name$=":fit"]', '30');
  if (!wi.noIncome) await page.fill('main form.takehome input[name$=":sit"]', '12');
  t = await text();
  ok(/Take-home: \$\d/.test(t), 'typing withholding shows the take-home figure');
  await page.click('main form.takehome button[type=submit]');
  await page.waitForTimeout(600);
  t = await text();
  ok(/Write each check for the take-home pay/.test(t) && !t.includes('Take-home not ready'), 'typed and saved: "Write each check" is back');
  ok(await page.locator('main button:has-text("Print pay stub")').count(), 'pay stub button shows');
  // exempt on purpose: blank boxes with "No withholding" ticked
  await page.fill('main form.takehome input[name$=":fit"]', '');
  if (!wi.noIncome) await page.fill('main form.takehome input[name$=":sit"]', '');
  t = await text();
  ok(t.includes('Take-home: not ready'), 'emptied again: not ready');
  await page.check('main form.takehome input[name$=":none"]');
  await page.click('main form.takehome button[type=submit]');
  await page.waitForTimeout(600);
  t = await text();
  ok(/Write each check/.test(t), '"No withholding: their W-4 says exempt" ticked: ready');
  ok(await page.locator('main form.takehome input[name$=":none"]:checked').count(), 'the tick is kept');
  // an older save (no whOk) asks again
  await page.evaluate(() => {
    SSApp.state().payroll.runs[0].rows.forEach(x => {
      delete x.whOk;
      delete x.whNone;
    });
    SSApp.save();
    SSApp.route();
  });
  await page.waitForTimeout(600);
  ok((await text()).includes('Take-home not ready'), 'an older save with no answer asks again');

  // ---------- 4. a run marked paid replaces the clock estimate for its days ----------
  const before = await page.evaluate(() => SSApp.daySales.thisMonth());
  await page.fill('main form.paidform input[name=on]', '2026-12-17');
  await page.click('main form.paidform button[type=submit]');
  await page.waitForTimeout(700);
  const after = await page.evaluate(async () => {
    const m = await SSApp.daySales.thisMonth(),
      run = SSApp.state().payroll.runs[0];
    return {
      m,
      paid: run.paid.gross + run.paid.tax,
      runEst: SSApp.laborDetail('2026-12-01', '2026-12-12').cost,
      restEst: SSApp.laborDetail('2026-12-13', '2026-12-27').cost,
    };
  });
  ok(JSON.stringify(after.m.payGaps) === JSON.stringify([['2026-12-13', '2026-12-27']]), 'the clock estimate covers only the days after the run: ' + JSON.stringify(after.m.payGaps));
  ok(Math.abs(after.m.pay - after.restEst) < 0.01, 'pay estimate is for Dec 13 to 27 only: ' + after.m.pay);
  ok(Math.abs(after.m.spent - before.spent - after.paid) < 0.01, 'Spent adds the recorded run once: +' + (after.m.spent - before.spent).toFixed(2));
  ok(before.pay - after.m.pay > after.runEst * 0.9 && before.pay - after.m.pay < after.runEst * 1.1, 'and the estimate for the run\'s days left: ' + (before.pay - after.m.pay).toFixed(2));

  // ---------- 3. a saved payday gap stays on a service switch ----------
  await setup();
  await page.evaluate(() => {
    const S = SSApp.state();
    S.payroll.settings = { provider: 'gusto', picked: true };
    S.pay.period.lag = 10;
    SSApp.save();
  });
  await go('#/payrollsetup');
  ok((await page.inputValue('main form input[name=lag]')) === '10', 'saved payday gap shows: 10');
  await page.selectOption('main form select[name=provider]', 'self');
  await page.waitForTimeout(300);
  ok((await page.inputValue('main form input[name=lag]')) === '10', 'switching to "We do payroll ourselves" keeps 10');
  t = await text();
  ok(/Payday stays 10 days after \(yourself: any\)/.test(t), 'and says it stays: ' + ((t.match(/Payday stays[^\n]*/) || [''])[0]));
  await page.selectOption('main form select[name=provider]', 'quickbooks');
  await page.waitForTimeout(300);
  ok((await page.inputValue('main form input[name=lag]')) === '10', 'switching to QuickBooks keeps 10');
  await page.click('main form button:has-text("Save")');
  await page.waitForTimeout(500);
  ok(await page.evaluate(() => SSApp.state().pay.period.lag === 10), 'saved: still 10');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
