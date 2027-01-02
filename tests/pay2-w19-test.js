// Run: node tests/pay2-w19-test.js [screenshot folder]
// Anchor 8 (a04, a05, a07): a safe first payroll, in the demo store.
//   1. "Fill in a guess" for wages before the app splits the Payroll expenses by hours x rate (adds up to the total);
//      with no Payroll expenses it is clock-ins only and says since when.
//   2. After "Save wages before the app", "Save this pay run" is still there.
//   3. A new pay schedule with Gusto starts with a payday gap that meets Gusto's lead (no warning); "I do it myself": 5.
//   4. A saved run: the tax due dates sit under "What it costs the store".
//   5. Close <Month>: Payroll expenses and no pay runs: "Pay: $3,252.00 logged as expenses (paid outside the app)".
//   6. A month with clock-ins and a Payroll expense counts pay once (from the expense), and Money says so.
//   7. Tips typed on Today's sales: "Tips to hand out and report" on Payroll and the weekly summary.
//   8. Weekly: typed sales on 1 of 7 days: labor % waits for sales on 6 days (w22); all 7 typed: the % shows.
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
  // Sunday Dec 27, 2026, 9 PM: the period Dec 13 to 26 is over.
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

  // Old payroll: $38,983 in Payroll expenses (Dec 3, Dec 17), no pay schedule yet, Gusto. Three people with clock-ins
  // before Dec 13 (10 h, 20 h, 0 h) and in the Dec 13 to 26 period. Sales typed Dec 22 with $40 tips.
  const ppl = await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site;
    S.pay = S.pay || {};
    delete S.pay.period;
    delete S.payPer;
    S.payroll = { settings: { provider: 'gusto', picked: true }, runs: [] };
    S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll');
    S.exp.push({ id: 'o1', site, date: '2026-12-03', cat: 'Payroll', amt: 19000, payee: 'Old payroll', status: 'ok' });
    S.exp.push({ id: 'o2', site, date: '2026-12-17', cat: 'Payroll', amt: 19983, payee: 'Old payroll', status: 'ok' });
    const T = S.shifts.team[site].filter(x => x.tier !== 'owner').slice(0, 3);
    const pn = (id, p, a, b) => ({ id, pid: p.id, who: p.n, in: a, out: b, brk: 0 });
    S.shifts.punches[site] = [
      pn('g1', T[0], '2026-12-01T08:00:00', '2026-12-01T18:00:00'),
      pn('g2', T[1], '2026-12-02T08:00:00', '2026-12-02T18:00:00'),
      pn('g3', T[1], '2026-12-03T08:00:00', '2026-12-03T18:00:00'),
      pn('p1', T[0], '2026-12-15T08:00:00', '2026-12-15T16:00:00'),
      pn('p2', T[2], '2026-12-16T08:00:00', '2026-12-16T16:00:00'),
    ];
    S.shifts.closed = {};
    S.cashflow = S.cashflow || {};
    S.cashflow[site] = S.cashflow[site] || {};
    S.cashflow[site].days = { '2026-12-22': { total: 500, tips: 40 } };
    S.setup = S.setup || {};
    S.setup[site] = Object.assign(S.setup[site] || {}, { pos: 'none' });
    SSApp.save();
    const rate = p => {
      const e = ((S.pay || {}).people || {})[p.id] || {};
      return e.rate != null ? +e.rate : +(p.rate || 0);
    };
    return T.map(p => ({ id: p.id, n: p.n, rate: rate(p) }));
  });

  // ---------- 3. first pay schedule with Gusto ----------
  await go('#/payroll');
  ok(/Set up pay periods/.test(await text()), 'no schedule yet: Payroll asks for it');
  const lag0 = +(await page.inputValue('main input[name=lag]'));
  ok(lag0 >= 6 && lag0 <= 8, 'Gusto: the payday gap starts at what its lead needs (' + lag0 + ' days, not 5)');
  await page.waitForTimeout(200);
  ok(!(await page.locator('main .leadwarn').innerText()), 'so no lead warning before the first save');
  await page.selectOption('main select[name=provider]', 'self');
  await page.waitForTimeout(200);
  ok((await page.inputValue('main input[name=lag]')) === '5', '"I do it myself": back to the usual 5 days');
  await page.selectOption('main select[name=provider]', 'gusto');
  await page.waitForTimeout(200);
  ok(+(await page.inputValue('main input[name=lag]')) === lag0, 'Gusto again: the gap follows');
  await page.fill('main input[name=lag]', '5');
  await page.dispatchEvent('main input[name=lag]', 'input');
  await page.waitForTimeout(200);
  ok(/Gusto's 4-day lead/.test(await page.locator('main .leadwarn').innerText()), 'a gap typed too short still warns');
  await page.selectOption('main select[name=freq]', 'weekly');
  await page.waitForTimeout(200);
  ok((await page.inputValue('main input[name=lag]')) === '5', 'a gap the owner typed is kept when another choice changes');
  await page.selectOption('main select[name=freq]', 'biweekly');
  await page.fill('main input[name=anchor]', '2026-12-13');
  await page.fill('main input[name=lag]', '5');
  await page.click('main button:has-text("Save")');
  await page.waitForTimeout(800);

  // ---------- 1. the guess: a split of the Payroll expenses by hours x rate ----------
  let t = await text();
  ok(/Dec 13, 2026 to Dec 26, 2026/.test(t) && /Before this pay run/.test(t), 'the run asks for the wages before the app');
  ok(/A split of the \$38,983 in Expenses by hours: about right\?/.test(t), 'the guess says it splits the $38,983 in Expenses by hours');
  await page.click('main .beforestep button:has-text("Fill in a guess")');
  const g = await Promise.all(ppl.map(p => page.inputValue('main .beforestep input[name="' + p.id + '"]').then(Number)));
  const w = [10 * ppl[0].rate, 20 * ppl[1].rate, 0],
    tw = w[0] + w[1];
  ok(Math.abs(g.reduce((a, x) => a + x, 0) - 38983) < 0.005, 'the guesses add up to $38,983 (' + g.join(' + ') + ')');
  ok(Math.abs(g[0] - (38983 * w[0]) / tw) < 0.02 && Math.abs(g[1] - (38983 * w[1]) / tw) < 0.02 && g[2] === 0, 'each share is hours x rate before Dec 13 (the period itself not counted)');
  await shot('w19-guess', 'main .beforestep');
  const fb = await page.evaluate(ids => {
    const S = SSApp.state(),
      keep = S.exp;
    S.exp = keep.filter(x => x.cat !== 'Payroll');
    const who = S.shifts.team[S.site].filter(p => ids.includes(p.id)),
      r = SSApp.payroll.clockGuess(2026, who, '2026-12-13');
    S.exp = keep;
    return r;
  }, ppl.map(p => p.id));
  ok(fb && !fb.out && fb.since === '2026-12-01' && Math.abs(fb.g.find(x => x[0] === ppl[0].id)[1] - 10 * ppl[0].rate) < 0.01, 'no Payroll expenses: clock-ins only, since the first one (' + JSON.stringify(fb) + ')');
  const ev = await page.evaluate(ids => {
    const S = SSApp.state(),
      who = S.shifts.team[S.site].filter(p => ids.includes(p.id)),
      keep = S.shifts.punches[S.site];
    S.shifts.punches[S.site] = [];
    const r = SSApp.payroll.clockGuess(2026, who, '2026-12-13');
    S.shifts.punches[S.site] = keep;
    return r;
  }, ppl.map(p => p.id));
  ok(ev && ev.even && ev.g.every(x => Math.abs(x[1] - 38983 / 3) < 0.02), 'no clock-ins at all: the same for each person');

  // ---------- 2. after saving wages, "Save this pay run" is still there ----------
  await page.click('main .beforestep button:has-text("Save wages before the app")');
  await page.waitForTimeout(800);
  ok((await page.locator('main .beforestep').count()) === 0, 'saved: the step is gone');
  ok((await page.locator('main button:has-text("Save this pay run")').count()) === 1, '"Save this pay run" is still there, without reopening');

  // ---------- 7. tips on Payroll ----------
  t = await text();
  ok(/Tips to hand out and report this period: \$40\.00\. Tips count as wages for payroll taxes\. Give your payroll service the tips per person\./.test(t), 'Payroll: tips to hand out and report this period');

  // ---------- 4. the saved run: due dates under the costs ----------
  await page.click('main button:has-text("Save this pay run")');
  await page.waitForTimeout(800);
  const cost = page.locator('main .card', { has: page.locator('h2', { hasText: 'What it costs the store' }) });
  const ct = await cost.innerText();
  ok(/Taxes for this pay: federal deposit by Jan 15, 2027/.test(ct) && /Wisconsin unemployment \(UCT-101 report and payment\) for Q4 by Feb 1, 2027/.test(ct) && /Gusto does these/.test(ct), 'the due dates sit under "What it costs the store"');
  ok((await page.locator('main .taxdue').count()) === 1, 'said once, not twice');
  await shot('w19-cost', 'main .card:has(h2:has-text("What it costs the store"))');

  // ---------- 6. clock-ins and a Payroll expense in the same month: pay counts once ----------
  const dc = await page.evaluate(async () => {
    const S = SSApp.state(),
      keep = S.exp;
    S.exp = keep.filter(x => x.cat !== 'Payroll');
    const clock = await SSApp.daySales.thisMonth();
    S.exp = S.exp.concat([{ id: 'dec31', site: S.site, date: '2026-12-26', cat: 'Payroll', amt: 1200, payee: 'Payroll check', status: 'ok' }]);
    const both = await SSApp.daySales.thisMonth();
    S.exp = keep;
    return { clock: [clock.pay, clock.spent], both: [both.pay, both.spent] };
  });
  ok(dc.clock[0] > 0 && dc.both[0] === 0 && Math.abs(dc.both[1] - dc.clock[1] - 1200) < 0.005, 'a Payroll expense replaces the clock pay for the month: counted once (' + JSON.stringify(dc) + ')');
  await go('#/money');
  t = await page.locator('main .thismonth').innerText();
  ok(/staff pay is from Payroll expenses, not the time clock, so it counts once/.test(t), 'Money says the pay comes from Payroll expenses');

  // ---------- 5. Close November: pay logged as expenses ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    S.exp.push({ id: 'nov', site: S.site, date: '2026-11-20', cat: 'Payroll', amt: 3252, payee: 'Old payroll', status: 'ok' });
    SSApp.save();
  });
  await go('#/money');
  await page.locator('main .thismonth .seg button', { hasText: 'Last month' }).click();
  await page.waitForTimeout(1800);
  const cl = await page.locator('main .monthclose').innerText();
  ok(/✓ Pay: \$3,252\.00 logged as expenses \(paid outside the app\)\./.test(cl) && !/Pay runs: none/.test(cl), 'Close November: pay logged as expenses ✓ (' + (cl.match(/.*Pay.*/) || [''])[0] + ')');

  // ---------- 8 and 7. weekly summary: labor % and tips ----------
  await go('#/week/2026-12-20');
  await page.waitForTimeout(800);
  t = await text();
  const lab = (t.match(/Labor as % of sales[^\n]*/) || [''])[0];
  ok(/waits for sales on 6 days/.test(lab) && !/\d%/.test(lab.split('\t')[1] || ''), 'one typed day: labor % waits (' + lab + ')');
  ok(/Labor as % of sales waits until every open day has its sales typed/.test(t) && (await page.locator('main .weekmiss li').count()) === 6, 'with a short note naming the 6 days (w21)');
  ok(/Tips to hand out and report this week: \$40\.00\./.test(t) && /Give your payroll service the tips per person\./.test(t), 'weekly: tips to hand out and report');
  await page.evaluate(() => {
    const S = SSApp.state();
    ['20', '21', '23', '24', '25', '26'].forEach(d => (S.cashflow[S.site].days['2026-12-' + d] = { total: 300 }));
    SSApp.save();
  });
  await go('#/week/2026-12-20');
  await page.waitForTimeout(800);
  const lab2 = ((await text()).match(/Labor as % of sales[^\n]*/) || [''])[0];
  ok(/\d+(\.\d)?%/.test(lab2) && !/waits/.test(lab2), 'all 7 days typed: the % shows (' + lab2 + ')');
  await shot('w19-week');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
