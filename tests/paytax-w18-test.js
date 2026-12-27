// Run: node tests/paytax-w18-test.js [screenshot folder]
// Anchor 7 (a05, a06, a07, a09): payroll numbers an owner can check by hand, in the demo store.
//   1. Payroll expenses no pay run covers: "Before this pay run" asks the earlier wages at the top (a guess from
//      clock-ins, "None of them were paid before"); the unemployment lines say "not final" until then.
//   2. A saved run's due line has the Wisconsin unemployment report (UCT-101) date; another state is told to check.
//   3. Hours next to pay are to the minute ("9 h 58 min"), so hours x rate matches the pay.
//   4. Gusto's 4-day lead before payday: the pay schedule form and the run warn when the submit day is before the
//      period ends, with the smallest payday gap that works. Doing it yourself: no warning.
//   5. Past estimated tax payments: the amount boxes start empty ("what you paid").
//   6. First pay schedule on a store with past payroll: the first day is guessed from the Payroll expenses.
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
  // Sunday Dec 27, 2026, 9 PM: the period Dec 13 to 26 is over; payday 5 days after is Thursday Dec 31.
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
  const go = async hash => {
    await page.evaluate(h => {
      SSApp.state().tier = 'owner';
      location.hash = h;
      SSApp.route();
    }, hash);
    await page.waitForTimeout(700);
  };
  const text = () => page.locator('main').innerText();
  const shot = async (n, sel) => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    if (sel) await page.locator(sel).first().screenshot({ path: path.join(OUT, n + '.png') });
    else await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
  };

  // Old payroll: Payroll expenses every two weeks (paydays Dec 3 and Dec 17), no pay schedule yet, Gusto.
  // The first staff member has a 9 h 58 min day in the period; one punch in March is earlier in the year.
  const who = await page.evaluate(() => {
    const S = SSApp.state();
    S.pay = S.pay || {};
    delete S.pay.period;
    delete S.payPer;
    S.payroll = { settings: { provider: 'gusto' }, runs: [] };
    S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll');
    S.exp.push({ id: 'o1', site: S.site, date: '2026-12-03', cat: 'Payroll', amt: 19000, payee: 'Old payroll', status: 'ok' });
    S.exp.push({ id: 'o2', site: S.site, date: '2026-12-17', cat: 'Payroll', amt: 19983, payee: 'Old payroll', status: 'ok' });
    const p = S.shifts.team[S.site].filter(x => x.tier !== 'owner')[0];
    S.shifts.punches[S.site] = (S.shifts.punches[S.site] || []).filter(x => !(x.in < '2026-12-27' && x.out == null));
    S.shifts.punches[S.site].push({ id: 'w18a', pid: p.id, who: p.n, in: '2026-12-15T08:00:00', out: '2026-12-15T17:58:00' });
    S.shifts.punches[S.site].push({ id: 'w18b', pid: p.id, who: p.n, in: '2026-03-10T09:00:00', out: '2026-03-10T17:00:00' });
    SSApp.save();
    return { id: p.id, n: p.n };
  });

  // ---------- 6 and 4. first pay schedule: guessed from the Payroll expenses; Gusto's lead ----------
  await go('#/payroll');
  let t = await text();
  ok(/Set up pay periods/.test(t), 'no schedule yet: Payroll asks for it');
  const anchor = await page.inputValue('main input[name=anchor]');
  ok(anchor === '2026-11-29', 'first day guessed from the Dec 17 payday, 5 days after, every two weeks (' + anchor + ')');
  ok((await page.inputValue('main select[name=freq]')) === 'biweekly', 'how often guessed from the gap: every two weeks');
  ok(/A guess from your Payroll expense on Dec 17, 2026/.test(t), 'the guess says where it came from');
  await page.fill('main input[name=lag]', '5');
  await page.dispatchEvent('main input[name=lag]', 'input');
  await page.waitForTimeout(200);
  const lw = await page.locator('main .leadwarn').innerText();
  ok(
    /^With Gusto's 4-day lead, you'd have to submit before the period ends\. Pick payday at least \d+ days after the period ends\.$/.test(lw),
    'Gusto: payday 5 days after warns (' + lw + ')',
  );
  const need = +(lw.match(/at least (\d+)/) || [])[1];
  ok(need >= 6 && need <= 8, 'the smallest gap that works is 6 to 8 days (' + need + ')');
  await page.fill('main input[name=lag]', String(need));
  await page.dispatchEvent('main input[name=lag]', 'input');
  await page.waitForTimeout(200);
  ok(!(await page.locator('main .leadwarn').innerText()), 'at that gap: no warning');
  await page.selectOption('main select[name=provider]', 'self');
  await page.fill('main input[name=lag]', '0');
  await page.dispatchEvent('main input[name=lag]', 'input');
  await page.waitForTimeout(200);
  ok(!(await page.locator('main .leadwarn').innerText()), 'doing it yourself: no warning, even at 0 days');
  const qb = await page.evaluate(() => SSApp.payroll.leadSay('quickbooks', 0, ['2026-12-26']));
  ok(/^With QuickBooks Payroll's 1-day lead/.test(qb), 'QuickBooks: payday on the last day warns too (' + qb + ')');
  await page.selectOption('main select[name=provider]', 'gusto');
  await page.fill('main input[name=anchor]', '2026-12-13');
  await page.fill('main input[name=lag]', '5');
  await shot('w18-setup', 'main form');
  await page.click('main button:has-text("Save")');
  await page.waitForTimeout(800);

  // ---------- 1. before this pay run ----------
  t = await text();
  ok(/Dec 13, 2026 to Dec 26, 2026 · payday Dec 31, 2026/.test(t), 'the run is Dec 13 to 26, payday Dec 31');
  ok(t.indexOf('Before this pay run') >= 0 && t.indexOf('Before this pay run') < t.indexOf('Hours and gross pay'), 'the step is at the top, above the hours');
  ok(/Type what each person was paid earlier this year \(from your old payroll or bank\), so unemployment tax stops when it should\./.test(t), 'it says why');
  ok(/Expenses show \$38,983\.00 of Payroll in 2026 that no pay run here made/.test(t), 'it names the old payroll in Expenses');
  ok((t.match(/Not final until "Before this pay run" above is answered\./g) || []).length === 2, 'both unemployment lines: not final');
  ok(await page.locator('main .beforestep button:has-text("None of them were paid before")').count(), 'a "None of them were paid before" choice');
  await shot('w18-before', 'main .beforestep');
  await page.click('main .beforestep button:has-text("Fill in a guess from clock-ins")');
  const g = await page.inputValue('main .beforestep input[name="' + who.id + '"]');
  const rate = await page.evaluate(id => {
    const S = SSApp.state(),
      p = S.shifts.team[S.site].find(x => x.id === id),
      e = ((S.pay || {}).people || {})[id] || {};
    return e.rate != null ? +e.rate : +(p.rate || 0);
  }, who.id);
  ok(+g >= 8 * rate - 0.01 && +g > 0, 'the guess counts clock-ins before Dec 13 x pay rate, not this period (' + g + ' at ' + rate + '/h)');
  ok(/A guess: check it against your old payroll\./.test(await text()), 'the guess is labelled a guess');
  await page.fill('main .beforestep input[name="' + who.id + '"]', '15000');
  await page.click('main .beforestep button:has-text("Save wages before the app")');
  await page.waitForTimeout(700);
  t = await text();
  ok(!/Before this pay run|Not final until|May be high/.test(t), 'answered: the step and "not final" are gone');
  ok(await page.evaluate(id => SSApp.state().payroll.people[id].before[2026] === 15000, who.id), 'saved as wages before the app');
  // "None of them were paid before" also answers it
  await page.evaluate(() => {
    const P = SSApp.state().payroll;
    P.ytdSet = {};
    Object.values(P.people).forEach(x => delete x.before);
    SSApp.save();
  });
  await go('#/payroll');
  await page.click('main .beforestep button:has-text("None of them were paid before")');
  await page.waitForTimeout(700);
  ok(!/Before this pay run/.test(await text()), '"None of them were paid before" answers it');

  // ---------- 3. hours to the minute ----------
  ok((await page.evaluate(() => [SSApp.fmtHrs(598), SSApp.fmtHrs(7), SSApp.fmtHrs(600)].join('|'))) === '9 h 58 min|7 min|10 h', 'fmtHrs: 9 h 58 min, 7 min, 10 h');
  const row = (await page.locator('main table.t tr', { hasText: who.n.replace(/ \(sample\)$/, '') }).first().innerText()).replace(/\s+/g, ' ');
  const mins = await page.evaluate(id => SSApp.payroll.figure(SSApp.payPeriods.periodOf('2026-12-15')).rows.find(r => r.id === id).reg, who.id);
  const H = Math.floor(mins / 60),
    M = mins % 60;
  ok(row.includes(M ? H + ' h ' + M + ' min' : H + ' h'), 'Payroll shows the hours to the minute (' + row + ', ' + mins + ' min)');
  await go('#/timesheets');
  t = await text();
  ok(!/\d\.\d h\b/.test(t.split('Download')[0]), 'Timesheets has no hours rounded to a tenth');
  await go('#/payperiod');
  t = await text();
  ok(!/\d\.\d h\b/.test(t), 'Pay period has no hours rounded to a tenth');

  // ---------- 4 and 2. the saved run: Gusto's deadline before the period ended; state unemployment line ----------
  await go('#/payroll');
  await page.click('main button:has-text("Save this pay run")');
  await page.waitForTimeout(700);
  t = await text();
  ok(/Submit by Dec 24, 2026/.test(t) && /That is before this period ended\. Pick payday at least \d+ days after the period ends\./.test(t), 'the run says the submit day is before the period ended (' + (t.match(/Submit by[^\n]*/) || [''])[0] + ')');
  ok(/Wisconsin unemployment \(UCT-101 report and payment\) for Q4 by Feb 1, 2027/.test(t), 'Wisconsin unemployment due date on the run');
  await shot('w18-run');
  await page.evaluate(async () => {
    await SSApp.facts.set('business.state', 'IA');
  });
  const ia = await page.evaluate(() => SSApp.payroll.taxDueLine({ payday: '2026-12-31', provider: 'gusto' }).textContent);
  ok(/Check your state's unemployment quarterly due date/.test(ia) && !/Wisconsin/.test(ia), 'another state: check your state (' + ia + ')');
  await page.evaluate(async () => {
    await SSApp.facts.set('business.state', 'WI');
  });

  // ---------- 5. past estimated tax payments: empty boxes ----------
  await page.evaluate(() => {
    const p = SSApp.state().payroll;
    p.est = [];
    delete p.estNo;
    SSApp.state().tax = Object.assign(SSApp.state().tax || {}, { opened: '2022-01-01' });
    SSApp.save();
  });
  await go('#/money');
  const mark = page.locator('main button:has-text("Mark them paid")').first();
  if (await mark.count()) {
    await mark.click();
    const boxes = page.locator('main .estpick input[type=number]');
    const vals = await boxes.evaluateAll(l => l.map(i => [i.value, i.placeholder]));
    ok(vals.length && vals.every(([v, ph]) => v === '' && ph === 'what you paid'), 'paid boxes start empty: "what you paid" (' + JSON.stringify(vals) + ')');
  } else ok(false, 'Money offers "Mark them paid" for the earlier estimated tax payments');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
