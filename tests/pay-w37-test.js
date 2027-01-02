// Run: node tests/pay-w37-test.js [screenshot folder]
// fixw37 (anchor 25: a06, a07, a09): payroll that never asks to pay twice. In the demo store, Monday Dec 28, 2026.
//   1. A payday from before the pay schedule was saved is never on Needs you; Payroll says "Pay before Dec 28 is in
//      Expenses ($X)". "Paid outside the app on <day>" marks a period paid and adds nothing to Expenses (Undo too).
//      Pay dated payday counts when payday is the period's last day (paid the 15th for the 1st to 15th).
//   2. First pay setup asks the guessed schedule in plain words: "We think you pay on the 15th and the last day".
//   3. After payday: "Paid to staff on" and "Taxes deposited on (can be later)"; the taxes keep their own day.
//   4. "Before this pay run" leads with what it changes, and "Later" folds it away.
//   5. A regular closed day someone clocked in on is still asked; Close <Month> marks only that month's days, and
//      "Every Sunday from now on" is a tick, off.
//   6. A fix over 12 h asks first ("That's 20 h … Right? Save anyway · Fix the date"); over 12 h is on Needs you.
//   7. "These hours look right" on Pay period, stamped; staff see "Checked by …" on their hours.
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
  // Monday Dec 28, 2026, 10 AM
  await ctx.clock.install({ time: new Date(2026, 11, 28, 10) });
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

  // Twice a month, paid on the period's last day, saved today. Payroll expenses Nov 15 and Nov 30 (paid outside the
  // app), clock-ins Dec 1 to 15 and Dec 16 to 26.
  const setup = (at, extra) =>
    page.evaluate(
      ([at, extra]) => {
        const S = SSApp.state(),
          site = S.site;
        S.pay = S.pay || {};
        S.pay.period = { freq: 'semimonthly', anchor: '2026-11-01', lag: 0, at, ok: true };
        delete S.payPer;
        S.payroll = Object.assign({ settings: { provider: 'gusto', picked: true }, runs: [], people: {} }, extra || {});
        S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll' && x.cat !== 'Payroll taxes');
        S.exp.push({ id: 'e1', site, date: '2026-11-15', cat: 'Payroll', amt: 1500, payee: 'Payroll' });
        S.exp.push({ id: 'e2', site, date: '2026-11-30', cat: 'Payroll', amt: 1600, payee: 'Payroll' });
        const T = S.shifts.team[site].filter(x => x.tier !== 'owner');
        const pn = (id, p, a, b) => ({ id, pid: p.id, who: p.n, in: a, out: b, brk: 0 });
        S.shifts.punches[site] = [
          pn('w1', T[0], '2026-12-02T09:00:00', '2026-12-02T17:00:00'),
          pn('w2', T[1], '2026-12-10T09:00:00', '2026-12-10T15:00:00'),
          pn('w3', T[0], '2026-12-17T09:00:00', '2026-12-17T17:00:00'),
        ];
        S.shifts.closed = {};
        SSApp.save();
        return T.map(p => ({ id: p.id, n: p.n }));
      },
      [at, extra],
    );
  const ppl = await setup('2026-12-28');

  // ---------- 1. no alarm for paydays before the schedule was saved; paid outside the app ----------
  let od = await page.evaluate(() => SSApp.payroll.overdue().map(x => x.t));
  ok(!od.length, 'saved Dec 28: "Payday Dec 15 has passed" is not on Needs you: ' + od.join(' | '));
  ok(
    !(await page.evaluate(() => SSAreas.needsList().some(x => /Payday Dec 15.* has passed/.test(x.t)))),
    'nor anywhere on Today',
  );
  const lag0 = await page.evaluate(() => {
    const P = SSApp.payPeriods,
      per = { start: '2026-11-16', end: '2026-11-30' };
    return P.paidOut(per, P.payday(per));
  });
  ok(lag0, 'pay dated Nov 30 counts for Nov 16-30 (payday is the last day)');
  await go('#/payroll');
  let t = await text();
  ok(/December 16, 2026 to December 31, 2026|Dec 16, 2026 to Dec 31, 2026/.test(t), 'Payroll opens on Dec 16-31, not the past-due Dec 1-15');
  await go('#/payroll/per.2026-12-01');
  t = await text();
  ok(/Dec 1, 2026 to Dec 15, 2026/.test(t), '#/payroll/per.2026-12-01 opens Dec 1-15');
  ok(
    /Pay through Nov 30, 2026 is in Expenses \(\$3,100\.00 in 2026\)\./.test(t),
    'says "Pay through Nov 30, 2026 is in Expenses ($3,100.00 in 2026)." (fixw39: the real cut-off)',
  );
  ok(await page.locator('main form.outsideform').isVisible(), 'a "Paid outside the app" form sits by Save this pay run');
  ok(
    /Paid outside the app \(payroll service or bank\) on/.test(t) &&
      (await page.inputValue('main form.outsideform input[name=on]')) === '2026-12-15',
    'its day starts on payday (Dec 15)',
  );
  await shot('w37-outside', 'main form.outsideform');
  const nExp = await page.evaluate(() => SSApp.state().exp.length);
  await page.click('main form.outsideform button[type=submit]');
  await page.waitForTimeout(600);
  t = await text();
  ok(/Paid outside the app/.test(t) && /Paid Dec 15, 2026\. Nothing was added to Expenses/.test(t), 'marked: the period says paid outside the app');
  ok((await page.evaluate(() => SSApp.state().exp.length)) === nExp, 'no expense added');
  ok(!(await page.locator('main button:has-text("Save this pay run")').count()), 'no Save this pay run for a period paid outside');
  await page.click('main .outsidecard button:has-text("Not paid after all")');
  await page.waitForTimeout(500);
  ok(!(await page.evaluate(() => (SSApp.state().payroll.outside || []).length)), '"Not paid after all" takes the mark away');

  // the schedule was saved before that payday: the alarm shows, says the other way, and opens that period
  await setup('2026-12-01');
  od = await page.evaluate(() => SSApp.payroll.overdue());
  ok(
    od.length &&
      /^Payday Dec 15, 2026 has passed: no pay run saved for Dec 1, 2026 to Dec 15, 2026\. Pay your team, or mark it paid outside the app\.$/.test(
        od[0].t,
      ) &&
      od[0].href === '#/payroll/per.2026-12-01',
    'saved Dec 1: the alarm offers "mark it paid outside the app" and opens Dec 1-15: ' + (od[0] || {}).t,
  );
  await page.evaluate(() => {
    const S = SSApp.state();
    S.payroll.outside = [{ site: S.site, start: '2026-12-01', end: '2026-12-15', on: '2026-12-15', by: 'x', at: '' }];
    SSApp.save();
  });
  od = await page.evaluate(() => SSApp.payroll.overdue().map(x => x.t));
  ok(!od.length, 'marked paid outside the app: the alarm is gone: ' + od.join(' | '));

  // ---------- 3. after payday: two days ----------
  await setup('2026-12-28', { settings: { provider: 'self', picked: true } });
  await page.evaluate(() => {
    const S = SSApp.state(),
      f = SSApp.payroll.figure({ start: '2026-12-01', end: '2026-12-15' });
    S.payroll.runs.push({
      id: 'run-x',
      site: S.site,
      start: '2026-12-01',
      end: '2026-12-15',
      payday: '2026-12-15',
      rows: f.rows,
      status: 'ready',
      made: new Date().toISOString(),
      provider: 'self',
      rule: 'days',
    });
    S.payroll.ytdSet = { [S.site + ':2026']: '2026-12-28' };
    S.payPer = null;
    SSApp.save();
  });
  await go('#/payroll/per.2026-12-01');
  t = await text();
  ok(/Paid to staff on/.test(t) && /(Federal deposit sent on|Taxes deposited on) \(can be later\)/.test(t), 'After payday: "Paid to staff on" and the deposit day (can be later)');
  ok(/federal deposit is due by Jan 15, 2027/.test(t), 'and when the federal deposit is due');
  await page.fill('main form.paidform input[name=on]', '2026-12-15');
  await page.fill('main form.paidform input[name=taxOn]', '2027-01-15');
  await page.click('main form.paidform button[type=submit]');
  await page.waitForTimeout(600);
  const ex = await page.evaluate(() =>
    SSApp.state()
      .exp.filter(x => /^payroll:run-x/.test(x.src || ''))
      .map(x => x.cat + '@' + x.date),
  );
  ok(ex.includes('Payroll@2026-12-15') && ex.includes('Payroll taxes@2027-01-15'), 'wages dated Dec 15, taxes Jan 15: ' + ex.join(', '));
  // fixw39 (a07): a day still ahead is "to deposit by"
  ok(/to deposit by Jan 15, 2027/.test(await text()), 'Recorded says when the taxes are to be deposited');

  // ---------- 4. before this pay run: what it changes first, and Later ----------
  await setup('2026-12-28', { settings: { provider: 'self', picked: true } });
  await go('#/payroll/per.2026-12-16');
  const bs = page.locator('main .beforestep');
  ok(await bs.count(), '"Before this pay run" shows (Payroll in Expenses, wages before the app not typed)');
  ok(/^If it's off, only the unemployment tax lines change, usually by a few dollars/.test(await bs.locator('p').first().innerText()), 'it leads with what it changes');
  await bs.locator('button:has-text("Later")').click();
  await page.waitForTimeout(600);
  ok(await page.locator('main details.beforelater').count(), '"Later" folds it away');
  ok(!(await page.locator('main details.beforelater').getAttribute('open')), 'closed');

  // ---------- 2. first setup: the guess in plain words ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    delete S.pay.period;
    S.payroll.settings = { provider: 'gusto', picked: true };
    SSApp.save();
  });
  await go('#/payroll');
  const ga = page.locator('main .guessask');
  ok(await ga.count(), 'first setup asks the guess first');
  ok(/We think you pay on the 15th and the last day of each month\. Right\?/.test(await ga.innerText()), '"We think you pay on the 15th and the last day of each month. Right?"');
  await shot('w37-guess', 'main form');
  await ga.locator('button:has-text("Change")').click();
  ok(/Change the boxes below/.test(await ga.innerText()), 'Change: points to the boxes');
  await go('#/payroll');
  await page.locator('main .guessask button:has-text("Yes")').click();
  await page.waitForTimeout(800);
  ok((await page.evaluate(() => (SSApp.state().pay.period || {}).freq)) === 'semimonthly', 'Yes (service picked): the guess is saved');

  // ---------- 5. a regular closed day someone worked ----------
  await setup('2026-12-28');
  await page.evaluate(async () => {
    const S = SSApp.state(),
      site = S.site,
      T = S.shifts.team[site].filter(x => x.tier !== 'owner');
    S.setup = S.setup || {};
    S.setup[site] = Object.assign(S.setup[site] || {}, { pos: 'none' });
    S.shifts.punches[site].push({ id: 'sun', pid: T[1].id, who: T[1].n, in: '2026-12-27T12:00:00', out: '2026-12-27T17:00:00', brk: 0 });
    S.shifts.punches[site].push({ id: 'sunN', pid: T[1].id, who: T[1].n, in: '2026-11-08T12:00:00', out: '2026-11-08T17:00:00', brk: 0 });
    S.cashflow = S.cashflow || {};
    S.cashflow[site] = S.cashflow[site] || {};
    const days = (S.cashflow[site].days = S.cashflow[site].days || {});
    Object.keys(days)
      .filter(d => d.startsWith('2026-11') || d.startsWith('2026-12-2'))
      .forEach(d => delete days[d]);
    for (let i = 1; i <= 30; i++) {
      const d = '2026-11-' + String(i).padStart(2, '0');
      if (new Date(d + 'T12:00:00').getDay() !== 0) days[d] = { total: 400 };
    }
    ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-26'].forEach(d => (days[d] = { total: 300 }));
    SSApp.save();
    await SSApp.facts.setClosedDays(['sun']);
  });
  let nl = await page.evaluate(() => SSAreas.needsList().map(x => x.t));
  ok(
    nl.some(x => /^Sun Dec 27 is marked closed, but .+ worked · Sales or no sales\?$/.test(x)),
    'Sunday is a regular closed day, but someone clocked in Dec 27: still asked: ' + nl.filter(x => /Dec 27/.test(x)).join(' | '),
  );
  await page.evaluate(() => SSApp.facts.setClosedDays([]));
  await go('#/money');
  await page.click('main .thismonth button:has-text("Last month")');
  await page.waitForSelector('main #monthclose .closedays', { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(500);
  const cl = page.locator('main #monthclose');
  t = await cl.innerText().catch(() => '');
  ok(/Closed these 4 Sundays in November\? Yes, closed these 4 Sundays/.test(t), '"Closed these 4 Sundays in November?" (Nov 8 had a clock-in): ' + t.slice(0, 500));
  ok(/Sun, Nov 8: someone clocked in, so answer that day one at a time\./.test(t), 'the worked Sunday is left to answer alone');
  ok(await cl.locator('input.wkalways').count() && !(await cl.locator('input.wkalways').isChecked()), '"Every Sunday from now on" is a tick, off');
  await shot('w37-close', 'main #monthclose');
  await cl.locator('button:has-text("Yes, closed these 4 Sundays")').click();
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => {
    const S = SSApp.state(),
      c = Object.keys((S.shifts.closed || {})[S.site] || {}).sort();
    return { c, keys: SSApp.facts.closedKeys() };
  });
  ok(after.c.join(',') === '2026-11-01,2026-11-15,2026-11-22,2026-11-29', 'only those 4 November days are marked closed: ' + after.c.join(','));
  ok(!after.keys.includes('sun'), 'Sunday is not a regular closed day');

  // ---------- 6. a fix over 12 h ----------
  await setup('2026-12-28');
  const sunId = await page.evaluate(() => {
    const S = SSApp.state(),
      T = S.shifts.team[S.site].filter(x => x.tier !== 'owner');
    S.shifts.punches[S.site].push({ id: 'long1', pid: T[1].id, who: T[1].n, in: '2026-12-27T09:56:00', out: '2026-12-27T18:00:00', brk: 0 });
    SSApp.save();
    return 'long1';
  });
  await go('#/timesheets/fix.' + sunId);
  await page.evaluate(() => document.querySelectorAll('main [data-pu="long1"] details, main details.tsmore').forEach(d => (d.open = true)));
  const rec = page.locator('main [data-pu="long1"]');
  const fx = rec.locator('form').first();
  await fx.locator('input[name=out]').fill('2026-12-28T08:00');
  await fx.locator('input[name=why]').fill('test typo');
  await fx.locator('button[type=submit]').click();
  await page.waitForTimeout(300);
  const la = fx.locator('.longask');
  ok(await la.isVisible(), 'over 12 h: asks in the page');
  ok(/That's 22 h 4 min \(Sun 9:56 AM to Mon 8:00 AM\)\. Right\?/.test(await la.innerText()), '"That\'s 22 h 4 min (Sun 9:56 AM to Mon 8:00 AM). Right?": ' + (await la.innerText()));
  ok((await page.evaluate(() => SSApp.state().shifts.punches[SSApp.state().site].find(p => p.id === 'long1').out)) === '2026-12-27T18:00:00', 'nothing saved yet');
  await shot('w37-long', 'main [data-pu="long1"]');
  await la.locator('button:has-text("Fix the date")').click();
  ok(!(await fx.locator('.longask').count()), '"Fix the date" closes the question');
  await fx.locator('button[type=submit]').click();
  await page.waitForTimeout(300);
  await fx.locator('.longask button:has-text("Save anyway")').click();
  await page.waitForTimeout(700);
  const p1 = await page.evaluate(() => SSApp.state().shifts.punches[SSApp.state().site].find(p => p.id === 'long1'));
  ok(new Date(p1.out).getDate() === 28 && (p1.edits || []).length === 1, '"Save anyway" saves the fix');
  let cc = await page.evaluate(() => SSApp.clockChecks().map(x => x.p.id + ':' + x.f));
  ok(!cc.some(x => /^long1:/.test(x)), 'the owner said Save anyway: not asked again');
  await page.evaluate(() => {
    const o = SSApp.state().shifts.opts[SSApp.state().site].longOk.long1;
    o.tier = 'manager';
    SSApp.save();
  });
  cc = await page.evaluate(() => SSApp.clockChecks().map(x => x.p.id + ':' + x.f));
  ok(cc.some(x => /^long1:Long: 22/.test(x)), 'a manager\'s Save anyway: the owner still sees it in Check these: ' + cc.join(' | '));
  nl = await page.evaluate(() => SSAreas.needsList().map(x => x.t));
  ok(nl.some(x => /long: 22/.test(x) || /clock times to check/.test(x)), 'and on Needs you: ' + nl.slice(0, 3).join(' | '));
  await go('#/timesheets');
  await page.locator('main .clockcheck button.longok').first().click();
  await page.waitForTimeout(500);
  cc = await page.evaluate(() => SSApp.clockChecks().map(x => x.p.id));
  ok(!cc.includes('long1'), '"These hours are right" clears it');

  // ---------- 7. these hours look right ----------
  await setup('2026-12-28');
  await go('#/payperiod');
  await page.locator('main button:has-text("Earlier")').first().click();
  await page.waitForTimeout(500);
  ok(/Dec 1 to Dec 15/.test(await text()), 'Pay period: Dec 1 to 15');
  await page.locator('main .hrsok button:has-text("These hours look right")').click();
  await page.waitForTimeout(600);
  t = await page.locator('main .hrsok').innerText();
  ok(/✓ Checked by .+, Dec 28$/.test(t.trim()), 'stamped with name and day: ' + t);
  const st = await page.evaluate(() => {
    const o = SSApp.hoursOk.of('2026-12-06', '2026-12-12');
    return o ? o.from + '|' + o.to + '|' + SSApp.hoursOk.say(o) : '';
  });
  ok(/^2026-12-01\|2026-12-15\|Checked by .+, Dec 28$/.test(st), 'the week of Dec 6 is inside it: ' + st);
  await page.evaluate(() => {
    const p = SSApp.state().shifts.punches[SSApp.state().site].find(x => x.id === 'w2');
    (p.edits = p.edits || []).push({ at: new Date(Date.now() + 60000).toISOString(), by: 'x', was: { in: p.in, out: p.out }, why: 'y' });
    SSApp.save();
  });
  ok(/changed since/.test(await page.evaluate(() => SSApp.hoursOk.say(SSApp.hoursOk.of('2026-12-01', '2026-12-15')))), 'a fix after the check: "changed since"');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
