// Run: node tests/pay3-w22-test.js [screenshot folder]
// Dec 27 (a07): paying people when the owner does payroll themselves. In the demo store, Sunday Dec 27, 2026.
//   1. Picking "ourselves" says in one line what the app does (pay before taxes and the store's taxes, not
//      withholding) with "Use a payroll service instead"; a saved run has Take-home boxes per person and a pay stub;
//      the deposit line reads "employer share + withholding you typed = deposit" with its date.
//   2. Today's Needs you: the federal deposit, Wisconsin WT-6, and the quarter's 941 and UCT-101, with dates.
//   3. The header follows the choice before Save; the why line covers doing it yourself.
//   4. Guessed earlier wages stay "estimated" until "These are right".
//   5. One "Download November (.csv)" on Money once November is closed.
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


  // No pay schedule, Gusto, no pay runs. Two people with hours Dec 14 and 15 (the period Dec 13 to 26), and Payroll
  // in Expenses from before the app (so "Before this pay run" asks).
  const ppl = await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site;
    S.pay = S.pay || {};
    delete S.pay.period;
    delete S.payPer;
    S.payroll = { settings: { provider: 'gusto', picked: true }, runs: [] };
    S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll' && x.cat !== 'Payroll taxes');
    S.exp.push({ id: 'old1', site, date: '2026-06-30', cat: 'Payroll', amt: 3000, payee: 'Old payroll', status: 'ok' });
    const T = S.shifts.team[site].filter(x => x.tier !== 'owner').slice(0, 2);
    const pn = (id, p, a, b) => ({ id, pid: p.id, who: p.n, in: a, out: b, brk: 0 });
    S.shifts.punches[site] = [
      pn('w1', T[0], '2026-12-14T09:00:00', '2026-12-14T17:00:00'),
      pn('w2', T[1], '2026-12-15T09:00:00', '2026-12-15T15:00:00'),
    ];
    S.shifts.closed = {};
    SSApp.save();
    return T.map(p => ({ id: p.id, n: p.n }));
  });
  const wi = await page.evaluate(() => SSApp.taxState().wi);
  ok(wi, 'the demo store is in Wisconsin');

  // ---------- 3 + 1a. picking "ourselves" on setup: the header follows at once, and one line says what the app does ----------
  await go('#/payroll');
  const lede = () => page.locator('main .head p.muted').innerText();
  ok(/Gusto withholds the taxes/.test(await lede()), 'Gusto: the header says Gusto withholds');
  ok(!(await page.locator('main .diynote').count()), 'Gusto: no doing-it-yourself line');
  await page.selectOption('main select[name=provider]', 'self');
  await page.waitForTimeout(200);
  ok(/^Hours from the time clock become a pay run\. You withhold the taxes/.test(await lede()), 'ourselves: the header changes before Save: ' + (await lede()));
  let note = await page.locator('main .diynote').innerText();
  ok(/works out pay before taxes and the store's share of taxes, not withholding/.test(note), 'one line up front: ' + note);
  ok(/Use a payroll service instead/.test(note), 'with "Use a payroll service instead"');
  await page.click('main .diynote button');
  // fixp15 (p33): it now shows the services; a pick sets the setup box and focuses it
  ok(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label') === 'Payroll service'), 'it shows the service choice');
  await page.selectOption('main select[aria-label="Payroll service"]', 'gusto');
  await page.waitForTimeout(200);
  ok(await page.evaluate(() => document.activeElement && document.activeElement.name === 'provider' && document.activeElement.value === 'gusto'), 'it goes to the service choice');
  await page.selectOption('main select[name=provider]', 'self'); // back to ourselves for the rest
  await page.waitForTimeout(200);
  await page.fill('main input[name=anchor]', '2026-12-13');
  await page.fill('main input[name=lag]', '5');
  await page.click('main button:has-text("Save")');
  await page.waitForTimeout(800);
  ok(await page.evaluate(() => SSApp.state().payroll.settings.provider === 'self'), 'saved as ourselves');
  ok(/You withhold the taxes/.test(await lede()), 'the header after Save');
  ok(/not withholding/.test(await text()), 'the unsaved run says it too');

  // ---------- 4. the earlier-wages guess stays "estimated" until confirmed ----------
  await page.click('main .beforestep button:has-text("Fill in a guess")');
  await page.click('main .beforestep button:has-text("Save wages before the app")');
  await page.waitForTimeout(700);
  const est = await page.evaluate(ids => ids.map(p => !!((SSApp.state().payroll.people[p.id] || {}).beforeEst || {})['2026']), ppl);
  ok(est.some(Boolean), 'the guessed wages are kept as estimated (' + est + ')');
  ok(/Earlier wages are a guess/.test(await text()), 'the pay run says the earlier wages are a guess');

  // ---------- 1b. saved run: take-home boxes and a pay stub ----------
  await page.click('main button:has-text("Save this pay run")');
  await page.waitForTimeout(700);
  let t = await text();
  ok(/Take-home \(from your tables or accountant\)/.test(t), 'the saved run has the Take-home card');
  ok(!/Pub 15-T tables give take-home pay/.test(t), 'the old dead end is gone');
  const g0 = await page.evaluate(() => SSApp.state().payroll.runs[0].rows[0].gross);
  const id0 = await page.evaluate(() => SSApp.state().payroll.runs[0].rows[0].id);
  const fica0 = +(await page.inputValue('main input[name="' + id0 + ':fica"]'));
  ok(Math.abs(fica0 - Math.round(g0 * 0.0765 * 100) / 100) < 0.011, 'Social Security and Medicare filled in at 7.65% (' + fica0 + ' of ' + g0 + ')');
  ok(!(await page.locator('main button:has-text("Print pay stub")').count()), 'no stub before the take-home is saved');
  let due = await page.locator('main .taxdue').first().innerText();
  ok(/the withholding \(type it under Take-home\)/.test(due), 'before typing: the deposit line asks for the withholding: ' + due);
  await page.fill('main input[name="' + id0 + ':fit"]', '40');
  await page.fill('main input[name="' + id0 + ':sit"]', '15');
  await page.waitForTimeout(100);
  const net0 = Math.round((g0 - 40 - 15 - fica0) * 100) / 100;
  ok((await page.locator('main .takehome .net').first().innerText()) === '$' + net0.toFixed(2), 'take-home works out as you type ($' + net0.toFixed(2) + ')');
  await page.click('main button:has-text("Save take-home")');
  await page.waitForTimeout(700);
  // w25 (a07): the second person's withholding is still blank, so only the first gets a stub until it is typed
  ok((await page.locator('main button:has-text("Print pay stub")').count()) === 1, 'a Print pay stub button for the person whose withholding is typed');
  const stub = await page.evaluate(() => {
    const r = SSApp.state().payroll.runs[0];
    return SSApp.payroll.stubHtml(r, r.rows[0]);
  });
  ok(
    stub.includes('Pay before taxes') && stub.includes('Federal income tax') && stub.includes('$40.00') &&
      stub.includes('Take-home pay') && stub.includes('$' + net0.toFixed(2)) && /Pay period Dec 13, 2026 to Dec 26, 2026/.test(stub) &&
      /Pay date Dec 31, 2026/.test(stub) && /employer taxes/.test(stub),
    'the stub: gross, each withholding, net, employer taxes, period and pay date',
  );
  const bad = await page.evaluate(() => {
    const r = JSON.parse(JSON.stringify(SSApp.state().payroll.runs[0]));
    r.rows[0].name = '<img src=x onerror=alert(1)>';
    return SSApp.payroll.stubHtml(r, r.rows[0]);
  });
  ok(!bad.includes('<img'), 'a name cannot put code on the stub');

  // ---------- 1c. the deposit line ----------
  due = await page.locator('main .taxdue').first().innerText();
  const m = due.match(/federal deposit by Jan 15, 2027 \(monthly depositor: by the 15th of next month\): employer share \$([\d.,]+) \+ withholding you typed \$([\d.,]+) = deposit \$([\d.,]+)/);
  ok(!!m, 'employer share + withholding you typed = deposit, with its date: ' + due);
  if (m) {
    const n = s => +s.replace(/,/g, '');
    ok(Math.abs(n(m[1]) + n(m[2]) - n(m[3])) < 0.011, 'the sum adds up');
    const fica1 = await page.evaluate(() => SSApp.state().payroll.runs[0].rows[1].wh.fica);
    ok(Math.abs(n(m[2]) - (40 + fica0 + fica1)) < 0.011, 'withholding = federal income tax + their Social Security and Medicare');
  }
  ok(/Wisconsin withholding \$15\.00 \(WT-6\) by Feb 1, 2027/.test(due), 'Wisconsin withholding (WT-6) by the end of next month (Jan 31 is a Sunday)');

  // ---------- 2. Today's Needs you ----------
  const needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t));
  ok(needs.some(x => /^Payroll tax: federal deposit about \$[\d.,]+ by Jan 15, 2027$/.test(x)), 'Needs you: the federal deposit and date');
  ok(needs.some(x => /^Wisconsin withholding \$15\.00 \(WT-6\) by Feb 1, 2027$/.test(x)), 'Needs you: the WT-6 deposit');
  ok(needs.some(x => /^Form 941 for Q4 about \$[\d.,]+.* by Feb 1, 2027$/.test(x)) && needs.some(x => /^Wisconsin unemployment \(UCT-101\) for Q4 about \$[\d.,]+.* by Feb 1, 2027$/.test(x)), 'Needs you: the 941 and UCT-101, with amounts'); // fixw34: amounts
  const semi = await page.evaluate(() => {
    const st = SSApp.state().payroll.settings;
    st.wt6 = 'semimonthly';
    const a = SSApp.payroll.taxDates(SSApp.state().payroll.runs[0]).wt6;
    st.wt6 = 'yearly';
    const b = SSApp.payroll.taxDates(SSApp.state().payroll.runs[0]).wt6;
    delete st.wt6;
    return [a, b];
  });
  ok(semi[0] === '2027-01-15' && semi[1] === '2027-02-01', 'WT-6 twice a month: the 15th; once a year: Jan 31 (Monday Feb 1): ' + semi);
  const gusto = await page.evaluate(() => {
    const r = SSApp.state().payroll.runs[0];
    r.provider = 'gusto';
    const n = SSApp.payroll.taxNeeds().length;
    r.provider = 'self';
    return n;
  });
  ok(gusto === 0, 'with a payroll service: no tax lines (the service pays them)');

  // ---------- 4. "These are right" ----------
  await go('#/payrollpaid');
  ok(/Estimated, check against your old payroll/.test(await text()), 'Paid tab: estimated, check against your old payroll');
  await page.click('main button:has-text("These are right")');
  await page.waitForTimeout(600);
  ok(!/Estimated, check against your old payroll/.test(await text()), 'one tap clears it');

  // ---------- 3. text follows the choice ----------
  const why = await page.evaluate(() => SSApp.whyLine('payroll'));
  ok(!/payroll service handles/.test(why) && /or by you/.test(why), 'the why line covers doing it yourself: ' + why);
  await go('#/payroll');
  await shot('w22-pay3-run');
  await page.selectOption('main select[name=howpay]', 'gusto');
  await page.waitForTimeout(500);
  ok(/Gusto withholds the taxes/.test(await lede()), 'switching on the run: the header follows');
  ok(!/Take-home \(from your tables/.test(await text()), 'Gusto: no take-home boxes');

  // ---------- 5. one "Download November (.csv)" on Money once November is closed ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    S.duties = S.duties || {};
    const d = (S.duties[S.site] = S.duties[S.site] || {});
    (d.closed = d.closed || {})['2026-11'] = { at: '2026-12-27T12:00:00', by: 'Owner' };
    SSApp.save();
  });
  await go('#/money/close');
  await page.waitForSelector('main .monthclose', { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(800);
  const nDl = await page.locator('main button:has-text("Download November (.csv)")').count();
  ok(nDl === 1, 'one Download November button (' + nDl + ')');
  ok(/November is closed/.test(await text()), 'it is in the "November is closed" card');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
