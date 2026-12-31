// Run: node tests/payline-w20-test.js [screenshot folder]
// Anchor 9 (a01, a03, a04, a05, a07): one payroll timeline, and money that explains itself. In the demo store.
//   1. One payday number: Pay period and Payroll's setup fill the same gap (Gusto's lead), drop the "5 days" hint,
//      and the lead warnings on Pay period and on a saved run's submit line say that same number.
//   3. A waiting run whose payday has gone by asks "Already paid?" first; "Yes" fills the payday; "Not yet" shows
//      the steps with one line.
//   4. "How you pay" on the waiting run: doing it yourself lists the checks to write (gross per person, Pub 15-T);
//      another service: no Gusto file steps or deadline.
//   2. "Mark as paid": the estimate rate becomes the run's real share; Money says once what changed ("Got it").
//   9. Today: "in sales yesterday" says "For the books (no sales tax)".
//  10. Close <Month>: closed weekdays and Thanksgiving: "Closed that day" in sight on each day, Thanksgiving named,
//      "Closed these 5 Sundays in November?" when no store hours are written.
//   8. Money's set-aside repeats Tax year's shelf value warning near year end.
//   7. Today's Needs you: one "Drawer: ..." line near the top, to Drawer counts.
//   6. Weekly summary: "Owed for stock, not yet paid" from a supplier on terms.
//   5. Expenses: rent "This covers" next month; the Weekly summary spreads it over that month from the opening day.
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
  // Sunday Dec 27, 2026, 9 PM
  await ctx.clock.install({ time: new Date(2026, 11, 27, 21) });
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
  const shot = async (n, sel) => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    if (sel) await page.locator(sel).first().screenshot({ path: path.join(OUT, n + '.png') });
    else await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
  };

  // No pay schedule, Gusto, no pay runs. Two people with hours Dec 14 and 15 (the period Dec 13 to 26).
  const ppl = await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site;
    S.pay = S.pay || {};
    delete S.pay.period;
    delete S.payPer;
    S.payroll = { settings: { provider: 'gusto', picked: true }, runs: [] };
    S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll' && x.cat !== 'Payroll taxes');
    const T = S.shifts.team[site].filter(x => x.tier !== 'owner').slice(0, 2);
    const pn = (id, p, a, b) => ({ id, pid: p.id, who: p.n, in: a, out: b, brk: 0 });
    S.shifts.punches[site] = [
      pn('w1', T[0], '2026-12-14T09:00:00', '2026-12-14T17:00:00'),
      pn('w2', T[1], '2026-12-15T09:00:00', '2026-12-15T15:00:00'),
    ];
    S.shifts.closed = {};
    SSApp.save();
    return T.map(p => p.n);
  });

  // ---------- 1. one payday number ----------
  const need = await page.evaluate(() => SSApp.payroll.lagFor('gusto', 'biweekly', '2026-12-13'));
  ok(need > 5, 'Gusto with paydays after Dec 26 needs more than 5 days (' + need + ')');
  await go('#/payperiod');
  const lagPP = +(await page.inputValue('main input[name=lag]'));
  let t = await text();
  ok(lagPP > 5, 'Pay period fills the gap Gusto needs, not 5 (' + lagPP + ')');
  ok(!/Friday after \(5 days\)/.test(t), 'Pay period drops "Most stores pay … (5 days)" when Gusto needs more');
  await go('#/payroll');
  const lagPR = +(await page.inputValue('main input[name=lag]'));
  ok(lagPR === lagPP, 'Payroll setup fills the same number (' + lagPR + ')');
  ok(!/following Friday \(5 days\)/.test(await text()), 'Payroll setup drops the "5 days" hint too');
  await page.fill('main input[name=anchor]', '2026-12-13');
  await page.fill('main input[name=lag]', '5');
  await page.dispatchEvent('main input[name=lag]', 'input');
  await page.waitForTimeout(200);
  const warnPR = await page.locator('main .leadwarn').innerText();
  ok(new RegExp('at least ' + need + ' days').test(warnPR), 'Payroll setup warns with that number: ' + warnPR);
  await page.click('main button:has-text("Save")');
  await page.waitForTimeout(800);
  await go('#/payperiod');
  await page.waitForTimeout(300);
  const warnPP = await page.locator('main .leadwarn').textContent(); // in the folded "change the schedule" row
  ok(new RegExp('at least ' + need + ' days').test(warnPP), 'Pay period warns with the same number: ' + warnPP);
  await go('#/payroll');
  await page.click('main button:has-text("Save this pay run")');
  await page.waitForTimeout(700);
  t = await text();
  ok(
    /Submit by Dec 24, 2026/.test(t) && new RegExp('before this period ended\\. Pick payday at least ' + need + ' days').test(t),
    'the saved run (payday Dec 31) says the same number on its submit line',
  );
  ok(!/Already paid\?/.test(t), 'payday still ahead: no "Already paid?"');

  // ---------- 4. how you pay ----------
  await page.selectOption('main select[name=howpay]', 'self');
  await page.waitForTimeout(500);
  t = await text();
  ok(/1\. Pay your team/.test(t) && !/In Gusto/.test(t) && !/Submit by/.test(t), 'doing it yourself: no Gusto upload or deadline');
  const checks = await page.locator('main .paysteps li').first().innerText();
  ok(
    /^Pay before taxes: .+ \$[\d,.]+, .+ \$[\d,.]+\. Under Take-home below, type the taxes you hold back from each pay\./.test(checks) &&
      ppl.every(n => checks.includes(n.replace(/ \(sample\)$/, ''))),
    'the checks to write, gross per person: ' + checks,
  );
  ok(/not withholding \(IRS Publication 15-T/.test(t) && /Take-home \(from your tables or accountant\)/.test(t), 'the withholding note (w22: and the Take-home boxes)');
  ok(await page.evaluate(() => SSApp.state().payroll.settings.provider === 'self'), 'the choice is kept for next time');
  await shot('w20-payline-self');
  await page.selectOption('main select[name=howpay]', 'other');
  await page.waitForTimeout(500);
  t = await text();
  ok(/In your payroll service/.test(t) && !/In Gusto/.test(t) && !/Submit by/.test(t), 'another service: its own steps, no Gusto deadline');
  await page.selectOption('main select[name=howpay]', 'gusto');
  await page.waitForTimeout(500);

  // ---------- 3. payday gone by ----------
  await page.evaluate(() => {
    SSApp.state().payroll.runs[0].payday = '2026-12-20';
    SSApp.save();
  });
  await go('#/payroll');
  t = await text();
  ok(/Payday was Dec 20, 2026\. Already paid\?/.test(t), 'payday gone by: "Already paid?" first');
  ok(
    (await page.locator('main .pastpay').evaluate(e => e === document.querySelector('main .card'))) === true,
    'it is the first card of the run',
  );
  ok(!/two business days before payday/.test(t), 'no "have it in the bank two business days before payday"');
  await shot('w20-payline-pastpay');
  await page.click('main button:has-text("Yes: mark it paid")');
  await page.waitForTimeout(300);
  // w33 (a07): the day starts on today; payday is one tap ("It left on payday")
  ok((await page.inputValue('main form.paidform input[name=on]')) === '2026-12-27', '"Yes": the day it left the bank starts on today');
  await page.click('main button:has-text("Not yet")');
  await page.waitForTimeout(500);
  t = await text();
  ok(!/Already paid\?/.test(t) && /Not paid yet: pay your team as soon as you can/.test(t), '"Not yet": the steps, with one line');

  // ---------- 2. Mark as paid: real rate, and Money says what changed ----------
  // Dec 27 (a07): before it is paid, the saved run's figured share (Timesheets said 11% while the run said 8.9%)
  ok(await page.evaluate(() => { const S = SSApp.state(), r = S.payroll.runs.filter(x => x.site === S.site && x.status !== 'paid').pop(), g = r.rows.reduce((t, x) => t + x.gross, 0);
    return Math.abs(SSApp.PAYROLL_TAX - SSApp.payroll.employerCost(r.rows, r.payday.slice(0, 4), r).total / g) < 0.001; }), 'before a paid run: the saved run\'s figured share');
  const was = await page.evaluate(() => Math.round(SSApp.laborDetail('2026-12-13', '2026-12-26').cost * 100) / 100);
  await page.fill('main form.paidform input[name=gross]', '200');
  await page.fill('main form.paidform input[name=tax]', '18');
  await page.fill('main form.paidform input[name=on]', '2026-12-20');
  await page.click('main button:has-text("Mark as paid")');
  await page.waitForTimeout(600);
  ok((await page.evaluate(() => SSApp.PAYROLL_TAX)) === 0.09, 'after: the estimate uses the run\'s real share (9%)');
  ok(/about \$9\.00 employer taxes/.test(await page.evaluate(() => SSApp.payTax(109))), 'Money\'s words use it too');
  await go('#/money');
  await page.waitForSelector('main .paychanged', { timeout: 8000 }).catch(() => {});
  const ch = await page
    .locator('main .paychanged')
    .innerText()
    .catch(() => '');
  ok(
    ch.includes('Spending changed: staff pay now uses the Dec 13–26 pay run ($218.00) instead of the time-clock estimate (') &&
      ch.includes(
        '$' +
          was.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
          ')',
      ),
    'Money says once what changed: ' + ch,
  );
  await shot('w20-payline-changed', 'main .thismonth');
  await page.click('main .paychanged button:has-text("Got it")');
  await page.waitForTimeout(800);
  ok(!(await page.locator('main .paychanged').count()), '"Got it": the line goes');

  // ---------- 9. Today: for the books ----------
  await go('#/home');
  ok(/in sales yesterday\s+Sales without the tax\./.test(await text()), 'Today: "Sales without the tax" (w25)');

  // ---------- 8. set-aside: the shelf value warning ----------
  await page.evaluate(() => {
    const o = (window.realTaxDue = SSApp.books.taxDue);
    SSApp.books.taxDue = async () => Object.assign(await o(), { noShelf: true });
  });
  await go('#/money');
  await page.waitForSelector('main .setaside li', { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(500);
  ok(
    /Our income tax estimate is probably too LOW until you count your stock on Dec 31 \(what it cost you\) ›/.test(await text()),
    'Money\'s set-aside: "probably too LOW until you count your stock on Dec 31" (fixw37 words)',
  );
  await page.evaluate(() => {
    SSApp.books.taxDue = window.realTaxDue;
  });

  // ---------- 10. Close November: closed days ----------
  await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site;
    S.cashflow = S.cashflow || {};
    S.cashflow[site] = S.cashflow[site] || {};
    const days = (S.cashflow[site].days = S.cashflow[site].days || {});
    Object.keys(days)
      .filter(d => d.startsWith('2026-11'))
      .forEach(d => delete days[d]);
    // open every day but Sundays and Thanksgiving (Nov 26)
    for (let i = 1; i <= 30; i++) {
      const d = '2026-11-' + String(i).padStart(2, '0');
      if (new Date(d + 'T12:00:00').getDay() !== 0 && d !== '2026-11-26') days[d] = { total: 400 };
    }
    if (S.shifts.closed) S.shifts.closed[site] = {};
    // sales typed by hand, no register sending them
    S.setup = S.setup || {};
    S.setup[site] = Object.assign(S.setup[site] || {}, { pos: 'none' });
    SSApp.save();
  });
  await go('#/money');
  await page.click('main .thismonth button:has-text("Last month")');
  await page.waitForSelector('main #monthclose .closedays', { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(500);
  const cl = page.locator('main #monthclose');
  t = await cl.innerText().catch(() => '');
  ok(/6 days with no sales typed/.test(t), 'Close November: 5 Sundays and Thanksgiving listed (6 days)');
  ok(await cl.locator('.closedays button:has-text("Closed that day")').first().isVisible(), '"Closed that day" in sight on each day, not folded');
  ok(/Thu, Nov 26 \(Thanksgiving\)/.test(t), 'Thanksgiving is named');
  // fixw37 (a07): the answer is for November's Sundays; "Every Sunday from now on" is its own tick
  ok(/Closed these 5 Sundays in November\? Yes, closed these 5 Sundays/.test(t), 'no store hours: "Closed these 5 Sundays in November?" with a one-tap answer: ' + t.slice(0, 600));
  await shot('w20-payline-close', 'main #monthclose');
  await cl.locator('li[data-day="2026-11-26"] button:has-text("Closed that day")').click();
  await page.waitForTimeout(800);
  ok(/5 days with no sales typed/.test(await page.locator('main #monthclose').innerText()), 'marked closed: 5 left');

  // ---------- 7. drawer on Today ----------
  await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site,
      T = S.shifts.team[site].filter(x => x.tier !== 'owner');
    S.shifts.punches[site] = ['21', '22', '23', '24', '26'].map((d, i) => ({
      id: 'q' + i,
      pid: T[i % T.length].id,
      who: T[i % T.length].n,
      in: '2026-12-' + d + 'T09:00:00',
      out: '2026-12-' + d + 'T17:00:00',
      brk: 0,
    }));
    S.till = S.till || {};
    S.till.sites = S.till.sites || {};
    S.till.sites[site] = {
      float: 150,
      allow: 5,
      sessions: [],
      missFix: { '2026-12-26': [{ kind: 'late', amt: 640, cash: 500.87, start: 150, why: 'counted late', by: 'Owner', at: '2026-12-27T19:00:00' }] },
    };
    SSApp.save();
  });
  const needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t + ' > ' + x.href));
  const di = needs.findIndex(x => x.startsWith('Drawer: '));
  ok(
    di >= 0 && needs[di] === 'Drawer: 4 worked days not counted, 1 count short past the limit > #/drawerlog',
    'one drawer line: ' + needs[di],
  );
  // Round 28 (0062b48f, w28 a05): with 2+ worked days not counted, the owner's Today shows the drawer line in the top
  // block (A.drawerTop), above Needs you, and leaves it out of the list. Lines marked first (worked days with no sales,
  // a clock-in with no shift) come later in the list order, so look where an owner sees it: on Today.
  await go('#/home');
  const top = await page.evaluate(() => {
    const d = document.querySelector('main .drawertop'),
      n = document.querySelector('main .card.needs');
    return {
      t: d ? d.innerText : '',
      above: !!(d && (!n || d.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING)),
      inList: !!(n && /Drawer: /.test(n.innerText)),
    };
  });
  ok(
    /^Drawer: 4 worked days not counted, 1 count short past the limit\. Drawer counts ›/.test(top.t) && top.above && !top.inList,
    'at the top of Today, above Needs you, not again in the list (' + JSON.stringify(top) + ')',
  );
  ok(needs.filter(x => /drawer count/.test(x)).length === 0, 'the old separate drawer lines are gone');
  await page.evaluate(() => {
    SSApp.state().tier = 'staff';
  });
  ok(!(await page.evaluate(() => SSAreas.needsList().some(x => /^Drawer: /.test(x.t)))), 'staff don\'t get it');

  // ---------- 6. weekly: owed for stock ----------
  await page.evaluate(() => {
    const S = SSApp.state(),
      cf = ((S.cashflow = S.cashflow || {})[S.site] = S.cashflow[S.site] || {});
    cf.accounts = (cf.accounts || []).filter(a => a.id !== 'pl20');
    cf.accounts.push({ id: 'pl20', name: 'Yarn supplier', kind: 'vendor', balance: 640, due: '2027-01-26', history: [] });
    SSApp.save();
  });
  await go('#/week');
  await page.waitForSelector('main .owedstock', { timeout: 8000 }).catch(() => {});
  ok(
    /Owed for stock, not yet paid: \$640\.00 \(Yarn supplier, due Jan 26\)/.test(await text()),
    'Weekly: "Owed for stock, not yet paid: $640.00 (Yarn supplier, due Jan 26)"',
  );

  // ---------- 5. rent paid ahead ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    S.exp = S.exp.filter(x => x.cat !== 'Rent or mortgage');
    SSApp.save();
  });
  await go('#/expenses');
  ok(await page.locator('main label.covers').isHidden(), '"This covers" only for rent and utilities');
  await page.selectOption('main form select[name=cat]', 'Rent or mortgage');
  await page.dispatchEvent('main form select[name=cat]', 'input');
  ok(await page.locator('main label.covers').isVisible(), 'rent: "This covers" shows');
  const opts = await page.locator('main select[name=covers] option').allInnerTexts();
  ok(JSON.stringify(opts) === '["Pick a month","December 2026","January 2027"]', 'asked (w30), this month or next: ' + JSON.stringify(opts));
  await page.selectOption('main select[name=covers]', '2027-01');
  await page.fill('main form input[name=amt]', '1500');
  await page.click('main form button:has-text("Add expense")');
  await page.waitForTimeout(600);
  const x = await page.evaluate(() => SSApp.state().exp.find(e => e.cat === 'Rent or mortgage'));
  ok(x && x.covers === '2027-01' && x.date === '2026-12-27', 'saved with the month it covers');
  ok(/covers January 2027/.test(await text()), 'the list says so');
  // The store opens Jan 4: each day is 1/31 of January rent (w21: days before opening are dropped), nothing in December's weeks
  const sh = await page.evaluate(() => {
    SSApp.state().tax = Object.assign(SSApp.state().tax || {}, { opened: '2027-01-04' });
    return [SSApp.weekRent('2026-12-20'), SSApp.weekRent('2026-12-27'), SSApp.weekRent('2027-01-03')];
  });
  ok(sh[0].amt === 0 && sh[1].amt === 0, 'nothing before the opening day or in December (' + sh[0].amt + ', ' + sh[1].amt + ')');
  ok(Math.abs(sh[2].amt - (1500 / 31) * 6) < 0.02, 'Jan 4 to 9: 6 of 31 days (' + sh[2].amt + ')');
  await page.evaluate(() => {
    SSApp.state().tax.opened = '2022-01-01';
  });
  ok(
    (await page.evaluate(() => SSApp.weekRent('2026-12-27').amt)) === Math.round((1500 / 31) * 2 * 100) / 100,
    'open all month: Jan 1 and 2 take 2 of 31 days in the week of Dec 27',
  );
  await go('#/week/2026-12-27');
  await page.waitForTimeout(500);
  ok(
    /January rent, paid Dec 27: counts in January's weeks here and in January on Money\. Your tax return counts it the day you paid\./.test(await text()),
    'Weekly says it in one line',
  );

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
