// Run: node tests/weekfix-w21-test.js [screenshot folder]
// Anchor 10 (a01, a02, a03, a04, a05, a07, a09): weekly numbers and setup that agree. In the demo store.
//   1. Rent: a store that opened Dec 27 takes 5/31 of December's rent in the week of Dec 27 (not all of it).
//   2. Expenses: "This covers" stays after a redraw, sits after Note, and saves the month picked.
//   3. Expenses: leaving mid-entry keeps a draft; coming back says "Your unsaved expense is back" with Clear.
//   4. Weekly: the days with no sales are named, each with "Closed that day" (owner).
//   5. Store facts: "open 10 to 6 Monday to Saturday and closed on Sundays" is read.
//   6. Holidays named: Schedule day and "Nobody yet: ... Fri Jan 1 (New Year's Day)".
//   7. Business details: after Save and a redraw the status still says Saved.
//   9. Bills: a supplier bill shows one amount, a due date and Net 15/30/60, outside Change the details.
//  10. Ohio: city income tax on the tax due block; vendor's license by the sales tax rate.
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
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales && SSApp.facts, null, {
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
  const shot = async n => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
  };

  // ---------- 1. rent from the opening day ----------
  const rent = await page.evaluate(() => {
    const S = SSApp.state();
    S.exp = S.exp.filter(x => x.cat !== 'Rent or mortgage' && x.cat !== 'Utilities');
    S.exp.push({ id: 'r21', site: S.site, date: '2026-12-27', cat: 'Rent or mortgage', amt: 2100, payee: 'Landlord', note: '' });
    S.tax = Object.assign(S.tax || {}, { opened: '2026-12-27' });
    SSApp.save();
    return [SSApp.weekRent('2026-12-20').amt, SSApp.weekRent('2026-12-27').amt];
  });
  ok(rent[0] === 0, 'before the opening day: no rent share (' + rent[0] + ')');
  ok(rent[1] === Math.round((5 / 31) * 2100 * 100) / 100, 'week of Dec 27: 5/31 of $2,100 (' + rent[1] + ')');
  await go('#/week/2026-12-27');
  await page.waitForTimeout(800);
  ok(/Rent is this week's share: \$338\.71 = the Dec 27–31 share of December rent \(\$2,100\.00\)/.test(await text()), 'Weekly says $338.71 of $2,100.00');
  await page.evaluate(() => {
    const S = SSApp.state();
    S.exp = S.exp.filter(x => x.id !== 'r21');
    S.tax.opened = '2022-01-01';
    SSApp.save();
  });

  // ---------- 2. "This covers" ----------
  await go('#/expenses');
  await page.selectOption('main form select[name=cat]', 'Rent or mortgage');
  ok(await page.locator('main label.covers').isVisible(), 'rent: "This covers" shows');
  // w28 (a03): under Note, so picking Rent never moves Amount, Paid to or Note
  const after = await page.evaluate(() => {
    const c = document.querySelector('main label.covers'), n = document.querySelector('main form [name=note]');
    return !!(c && n && (n.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING));
  });
  ok(after, '"This covers" sits after Note (w28)');
  await page.selectOption('main select[name=covers]', '2027-01');
  await page.evaluate(() => SSApp.route()); // a redraw (a sync)
  await page.waitForTimeout(400);
  ok(
    (await page.locator('main label.covers').isVisible()) &&
      (await page.locator('main select[name=covers]').inputValue()) === '2027-01',
    'after a redraw: still shown, still January',
  );
  await page.fill('main form input[name=amt]', '1500');
  await page.click('main form button:has-text("Add expense")');
  await page.waitForTimeout(600);
  const x = await page.evaluate(() => SSApp.state().exp.find(e => e.cat === 'Rent or mortgage' && e.amt === 1500));
  ok(x && x.covers === '2027-01', 'saved with the month it covers');
  ok(/Rent or mortgage[\s\S]*covers January 2027/.test(await text()), 'the line says "covers January 2027"');

  // ---------- 3. a draft that waits ----------
  ok(!(await page.locator('main .expdraft').count()), 'after Add expense: no draft');
  await page.selectOption('main form select[name=cat]', 'Utilities');
  await page.fill('main form input[name=amt]', '88.40');
  await page.fill('main form input[name=payee]', 'Power company');
  await page.fill('main form input[name=note]', 'December bill');
  await go('#/home');
  await go('#/expenses');
  const back = await page.evaluate(() => {
    const f = document.querySelector('main form select[name=cat]').form;
    return [f.cat.value, f.amt.value, f.payee.value, f.note.value, !document.querySelector('main label.covers').hidden];
  });
  ok(
    JSON.stringify(back) === JSON.stringify(['Utilities', '88.40', 'Power company', 'December bill', true]),
    'every box is back: ' + JSON.stringify(back),
  );
  ok(/Your unsaved expense is back\./.test(await text()), 'it says "Your unsaved expense is back."');
  await shot('w21-expense-draft');
  await page.click('main .expdraft button:has-text("Clear")');
  await page.waitForTimeout(400);
  const cleared = await page.evaluate(() => {
    const f = document.querySelector('main form select[name=cat]').form;
    return [f.amt.value, f.payee.value, f.note.value, !!document.querySelector('main .expdraft')];
  });
  ok(JSON.stringify(cleared) === JSON.stringify(['', '', '', false]), 'Clear empties it: ' + JSON.stringify(cleared));

  // ---------- 4. Weekly: the days with no sales ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    S.cashflow = S.cashflow || {};
    S.cashflow[S.site] = S.cashflow[S.site] || {};
    S.cashflow[S.site].days = { '2026-12-22': { total: 500 } };
    S.shifts.closed = {};
    // Dec 27 (anchor 16): someone clocked in every day, so no day counts as closed for labor % (no clock-ins, no sales)
    const p = S.shifts.team[S.site].filter(x => x.tier !== 'owner')[0];
    for (let i = 20; i <= 26; i++)
      S.shifts.punches[S.site].push({ id: 'w21d' + i, pid: p.id, who: p.n, in: '2026-12-' + i + 'T10:00:00', out: '2026-12-' + i + 'T12:00:00', brk: 0 });
    S.setup[S.site] = Object.assign(S.setup[S.site] || {}, { pos: 'none' }); // typed sales only, no register
    SSApp.save();
  });
  await go('#/week/2026-12-20');
  await page.waitForTimeout(800);
  const miss = await page.locator('main .weekmiss li').count();
  ok(miss === 6, 'six days named (' + miss + ')');
  ok(/Mon, Dec 21/.test(await page.locator('main .weekmiss').innerText()), 'by day: "Mon, Dec 21"');
  ok((await page.locator('main .weekmiss li button:has-text("Closed that day")').count()) === 6, 'each with "Closed that day"');
  const noHours = await page.evaluate(() => SSApp.daySales.noHours());
  ok((await page.locator('main a.hourslink').count()) === (noHours ? 1 : 0), '"Write your store hours" only when none are written');
  await page.locator('main .weekmiss li[data-day="2026-12-21"] button').click();
  await page.waitForTimeout(800);
  ok((await page.locator('main .weekmiss li').count()) === 5, 'a closed day drops off the list');
  await shot('w21-weekly-miss');
  await page.evaluate(() => {
    const S = SSApp.state();
    [S.shifts && S.shifts.closed && S.shifts.closed[S.site], ((S.duties || {})[S.site] || {}).shut].forEach(o => o && delete o['2026-12-21']);
    S.cashflow[S.site].days = {};
    SSApp.save();
  });
  await go('#/week/2026-12-20', 'manager');
  await page.waitForTimeout(800);
  const mgrBtn = await page.locator('main .weekmiss li button').count();
  const sched = await page.evaluate(() => (SSApp.state().shifts || {}).v === 1);
  ok(mgrBtn === 0 || sched, 'a manager gets the button only where the store has a schedule');

  // ---------- 5. store hours, times first ----------
  const hrs = await page.evaluate(() => {
    const r = SSApp.facts.parse('We are open 10 to 6 Monday to Saturday and closed on Sundays', {});
    return (r.find(x => x.key === 'hours.week') || {}).val || null;
  });
  ok(
    hrs && hrs.mon && hrs.mon[0] === '10:00' && hrs.mon[1] === '18:00' && hrs.sat && hrs.sat[1] === '18:00' && hrs.sun === null,
    'times before days: Mon to Sat 10:00 to 18:00, Sunday closed: ' + JSON.stringify(hrs),
  );
  const hrs2 = await page.evaluate(() => {
    const r = SSApp.facts.parse('Monday through Friday 10 to 6, Saturday 10 to 4, closed Sunday', {});
    return (r.find(x => x.key === 'hours.week') || {}).val || null;
  });
  ok(hrs2 && hrs2.fri[1] === '18:00' && hrs2.sat[1] === '16:00' && hrs2.sun === null, 'days first still works: ' + JSON.stringify(hrs2));

  // ---------- 6. holidays ----------
  const names = await page.evaluate(() =>
    ['2027-01-01', '2026-12-25', '2026-11-26', '2027-07-04', '2027-05-31', '2027-09-06', '2027-01-02'].map(SSApp.holidayName),
  );
  ok(
    JSON.stringify(names) ===
      JSON.stringify(["New Year's Day", 'Christmas', 'Thanksgiving', 'Fourth of July', 'Memorial Day', 'Labor Day', '']),
    'one holiday helper: ' + JSON.stringify(names),
  );
  await page.evaluate(() => {
    const S = SSApp.state();
    S.shifts.sched[S.site] = (S.shifts.sched[S.site] || []).filter(s => s.date < '2026-12-27' || s.date > '2027-01-02');
    if (S.shifts.closed) delete (S.shifts.closed[S.site] || {})['2027-01-01'];
    SSApp.save();
  });
  await go('#/schedule');
  await page.waitForSelector('main .covered', { timeout: 5000 }).catch(() => {});
  const cov = await page.locator('main .covered').innerText().catch(() => '');
  ok(/Nobody yet: .*Fri Jan 1 \(New Year's Day\)/.test(cov), 'coverage line names the holiday: ' + cov);
  ok(/Fri Jan 1, 2027 \(New Year's Day\)/.test(await text()), 'the day card too');
  await shot('w21-schedule-holiday');

  // ---------- 7. Business details ----------
  await go('#/bizinfo');
  await page.waitForSelector('main .savestate', { timeout: 8000 });
  await page.fill('main form#bizinfo input[name=phone]', '555-0100');
  await page.click('main form#bizinfo button[type=submit]');
  await page.waitForTimeout(800);
  ok(/Saved/.test(await page.locator('main .savestate').innerText()), 'after Save: Saved');
  await page.evaluate(() => SSApp.route());
  await page.waitForTimeout(800);
  const st = await page.locator('main .savestate').innerText();
  ok(/Saved/.test(st) && !/Nothing changed/.test(st), 'after a redraw: still Saved (' + st + ')');

  // ---------- 9. supplier bill ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    S.cashflow = S.cashflow || {};
    const cf = (S.cashflow[S.site] = S.cashflow[S.site] || {});
    cf.accounts = (cf.accounts || []).filter(a => a.id !== 'v21');
    cf.accounts.push({ id: 'v21', preset: 'other', name: 'Paper supplier', who: '', kind: 'vendor', every: 'once', login: '', phone: '', autopay: '?', remind: 5, history: [], made: '2026-12-27' });
    SSApp.save();
  });
  await go('#/bills');
  const card = page.locator('main details.billacct', { hasText: 'Paper supplier' });
  if (!(await card.evaluate(e => e.open))) await card.locator('summary').first().click();
  const amt = card.locator('.termsbox input[aria-label="Amount you owe them ($)"]');
  ok(await amt.isVisible(), 'the amount is in sight, not behind Change the details');
  ok(!/Invoice amount|Total you owe them/.test(await card.innerText()), 'one amount box, not two');
  await amt.fill('640');
  await amt.press('Tab');
  await card.locator('.termsbox button:has-text("Net 30")').click();
  await page.waitForTimeout(500);
  const acc = await page.evaluate(() => {
    const S = SSApp.state(),
      a = S.cashflow[S.site].accounts.find(x => x.id === 'v21');
    return { balance: a.balance, min: a.min, due: a.due };
  });
  ok(acc.balance === 640 && acc.min === 640 && acc.due === '2027-01-26', 'amount kept as balance and invoice; Net 30 = Jan 26: ' + JSON.stringify(acc));
  await shot('w21-supplier-bill');

  // ---------- 10. Ohio ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    S.facts.facts[S.site] = Object.assign({}, S.facts.facts[S.site], { 'business.state': { val: 'OH', source: 'typed' } });
    SSApp.save(true);
  });
  ok(
    await page.evaluate(() => SSApp.taxState().code === 'OH' && /vendor's license/.test(SSApp.stateTaxHelp('OH').license)),
    'Ohio: the state table has the license line',
  );
  await go('#/ownerpay');
  await page.waitForTimeout(2500);
  ok(/City income tax: most Ohio cities tax business profit/.test(await text()), 'Owner pay: the city income tax line');
  const wi = await page.evaluate(() => SSApp.stateTaxHelp('WI'));
  ok(!wi.city && !wi.license, 'other states: no extra lines');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
