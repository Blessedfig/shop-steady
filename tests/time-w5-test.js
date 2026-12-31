// Wave 5 (Dec 24, bot reports zv291 covering manager, zv293 clerk on a shared tablet; council r123 #4, #5):
//   1. Timesheets: the owner or a manager adds a missed clock-in (who, day, in, out, why). It is marked as added, with
//      who and why, counts in hours, and shows in Pay period and its payroll file. A manager's own waits for the owner's OK (wave 6).
//   2. A manager's own "Forgot to clock in" reaches the owner (Asked of you), never their own list; once the owner fixes
//      the time, "Waiting for the owner" goes away.
//   3. Store mode: Clock in says "Using the app as <name>. Not you?" with a way back to the PIN pad, and warns harder when
//      that person has no shift today. On a shared device, pay waits behind "Show my pay" and the card doesn't say
//      "Only you... can see this". The clock-in step on the checklist matches the device (PIN or not).
// Run: node tests/time-w5-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, hasTouch: true, acceptDownloads: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  // Late evening of today, so the screens don't change with the hour the test is run.
  await ctx.clock.install({ time: new Date(new Date().setHours(21, 0, 0, 0)) });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.allLoaded && SSApp.allLoaded() && SSApp.payPeriods, null, { timeout: 30000 });
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (tier, hash, wait) => {
    await page.evaluate(([t, hs]) => { SSApp.state().tier = t; location.hash = hs; SSApp.route(); }, [tier, hash]);
    await page.waitForTimeout(wait || 900);
  };
  const main = () => page.locator('main').innerText();
  const pad = async pin => {
    for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap();
    await page.locator('main .pinkeys button[aria-label="Enter"]').tap();
  };
  const day = await page.evaluate(() => SSApp.isoDay(new Date()));
  const yest = await page.evaluate(d => SSApp.addDays(d, -1), day);
  // A clean start: no punches, no asks, nobody on the schedule today.
  await page.evaluate(() => {
    const S = SSApp.state();
    S.shifts.punches[S.site] = [];
    S.shifts.sched[S.site] = (S.shifts.sched[S.site] || []).filter(s => s.date !== SSApp.isoDay(new Date()));
    if (S.knowhow && S.knowhow.asks) S.knowhow.asks.length = 0;
    SSApp.save(true);
  });

  // ---------- 1. Add a missed clock-in ----------
  await go('manager', '#/timesheets', 1200);
  const card = page.locator('main details.addmissedcard');
  ok((await card.count()) === 1, 'Timesheets has "Add a missed clock-in" for a manager');
  await card.locator('summary').click();
  const opts = await card.locator('select[name=who] option').allInnerTexts();
  // wave 6 (council r124 A2): a manager may ask for their own; it waits for the owner's OK (tests/roles-w6-test.js)
  ok(opts.includes('Alex (sample)') && opts[0] === 'Pick who' && !opts.includes('Owner'), 'a manager can add for staff, not the owner; Who starts empty');
  await card.locator('select[name=who]').selectOption({ label: 'Alex (sample)' });
  await card.locator('input[name=date]').fill(yest);
  await card.locator('input[name=in]').fill('09:00');
  await card.locator('input[name=out]').fill('13:00');
  await card.locator('input[name=why]').fill('Forgot to clock in');
  await card.locator('button[type=submit]').click();
  await page.waitForTimeout(600);
  const pu = await page.evaluate(() => { const S = SSApp.state(); return (S.shifts.punches[S.site] || []).find(p => p.added); });
  ok(pu && pu.who === 'Alex (sample)' && pu.via === 'added' && pu.added.why === 'Forgot to clock in' && pu.added.by && pu.out, 'the punch is saved, marked added, with who added it and why');
  const mins = await page.evaluate(() => { const S = SSApp.state(), d = SSApp.isoDay(new Date()), wk = SSApp.addDays(SSApp.addDays(d, -1), -new Date(SSApp.addDays(d, -1) + 'T12:00:00').getDay()); return SSShifts.weekHours(S.site, wk)['Alex (sample)']; });
  ok(mins === 240, 'the 4 added hours count in that week\'s hours (' + mins + ' min)');
  let t = await main();
  ok(/Added/.test(t) && /Clock-in added \(was missing\), by [^,]+, [A-Z][a-z]{2} \d+: Forgot to clock in/.test(t), 'Timesheets show it as added, by whom and why');
  await shot('time-w5-added');
  // the same time again is refused
  await card.locator('summary').click().catch(() => {});
  if (!(await card.locator('select[name=who]').isVisible())) await card.locator('summary').click();
  await card.locator('select[name=who]').selectOption({ label: 'Alex (sample)' });
  await card.locator('input[name=date]').fill(yest);
  await card.locator('input[name=in]').fill('10:00');
  await card.locator('input[name=out]').fill('11:00');
  await card.locator('input[name=why]').fill('again');
  await card.locator('button[type=submit]').click();
  await page.waitForTimeout(400);
  ok((await page.evaluate(() => { const S = SSApp.state(); return S.shifts.punches[S.site].filter(p => p.added).length; })) === 1 && /already has a clock-in then/.test(await page.locator('.toast').last().innerText()), 'an overlapping added time is refused, pointing to Fix times');

  // Pay period and the payroll file
  await page.evaluate(d => { SSApp.payPeriods.setSched({ freq: 'weekly', anchor: d, lag: 5 }); SSApp.save(true); }, yest);
  const pp = await page.evaluate(d => { const P = SSApp.payPeriods, f = P.figure(P.periodOf(d)), r = f.rows.find(x => x.p.n === 'Alex (sample)'); return r ? { n: r.fixed.length, reg: r.reg, lines: [].concat(...r.fixed.map(SSShifts.fixText)) } : null; }, yest);
  ok(pp && pp.n === 1 && pp.reg >= 240 && /Clock-in added \(was missing\)/.test(pp.lines.join(' ')), 'Pay period counts the added hours and lists the addition');
  // the screen shows the period due for payday: pick the payday lag that makes that the one with the added day
  await page.evaluate(d => { const P = SSApp.payPeriods;
    for (const lag of [0, 6]) { P.setSched({ freq: 'weekly', anchor: d, lag }); const p = P.duePeriod(); if (p.start <= d && p.end >= d) break; }
    SSApp.save(true); }, yest);
  await go('manager', '#/payperiod', 1200);
  if (/Fixes and days off this period/.test(await main())) {
    const t2 = await main();
    const dl = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    await page.locator('main button', { hasText: 'Download for payroll (.csv)' }).click().catch(() => {});
    const d = await dl;
    const csv = d ? fs.readFileSync(await d.path(), 'utf8') : '';
    ok(/Time fix: Clock-in added \(was missing\)/.test(t2) || /Clock-in added \(was missing\)/.test(csv), 'Pay period screen or payroll file shows the added clock-in');
    ok(/Clock-in added \(was missing\)/.test(csv), 'the payroll .csv carries the added clock-in under Time fixes');
  } else ok(false, 'Pay period opened with the period figures');

  // A manager's own punch: no Fix times for them; the owner can fix it
  await page.evaluate(() => {
    const S = SSApp.state(), j = S.shifts.team[S.site].find(p => p.tier === 'manager'), d = SSApp.isoDay(new Date());
    S.shifts.punches[S.site].push({ id: 'w5mgr', pid: j.id, who: j.n, in: new Date(d + 'T00:05:00').toISOString(), out: null, brk: 0, via: 'phone' });
    SSApp.save(true);
  });
  await go('manager', '#/timesheets', 1200);
  const jit = page.locator('main .item', { hasText: 'Jordan (sample)' }).first();
  ok(/the owner OKs it before it counts in pay/.test(await jit.locator('form', { hasText: 'Save the fix' }).innerText().catch(() => '')) || /the owner OKs it before it counts in pay/.test(await jit.innerHTML()), 'a manager\'s Fix times on their own clock-in waits for the owner\'s OK');
  await go('owner', '#/timesheets', 1200);
  ok((await page.locator('main .item', { hasText: 'Jordan (sample)' }).first().locator('summary:has-text("Fix times")').count()) === 1, 'the owner can fix the manager\'s clock-in');

  // ---------- 2. The manager's own time fix ----------
  await page.evaluate(() => { SSApp.state().tier = 'manager'; SSApp.knowAsk(SSApp.startFixText('') .replace('__', '8:00 AM')); SSApp.save(true); });
  await go('manager', '#/asked', 900);
  t = await main();
  ok(!/I forgot to clock in/.test(t) && /Your time fix/.test(t) && /went to the owner/.test(t), 'the manager\'s own time fix is not in their own list; it says it went to the owner');
  await shot('time-w5-own-fix');
  await go('owner', '#/asked', 900);
  t = await main();
  ok(/I forgot to clock in/.test(t) && /Fix or add the time on Timesheets/.test(t), 'the owner sees it under Asked of you, with a link to Timesheets');
  await go('manager', '#/clock', 1200);
  ok(/Waiting for the owner/.test(await main()), 'before the fix: the manager\'s clock card says "Waiting for the owner"');
  // the owner fixes the time on Timesheets
  await go('owner', '#/timesheets', 1200);
  const jo = page.locator('main .item', { hasText: 'Jordan (sample)' }).first();
  await jo.locator('summary:has-text("Fix times")').click();
  await jo.locator('input[name=in]').fill(day + 'T00:01');
  await jo.locator('input[name=why]').fill('Forgot to clock in');
  await jo.locator('button:has-text("Save the fix")').click();
  await page.waitForTimeout(600);
  await go('manager', '#/clock', 1200);
  t = await main();
  ok(!/Waiting for the owner/.test(t) && /Your time was fixed/.test(t), 'after the owner\'s fix: "Waiting for the owner" is gone and it says the time was fixed');
  await shot('time-w5-fixed');
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site].forEach(p => { if (!p.out) p.out = new Date().toISOString(); }); SSApp.save(true); });

  // ---------- 3. Store mode: Not you? ----------
  await page.evaluate(() => { localStorage.setItem('shop-steady-kiosk', SSApp.state().site); document.body.classList.add('kiosk'); SSApp.state().kioskWho = null; SSApp.save(true); });
  await go('owner', '#/kiosk', 1200);
  await pad('1111');
  await page.waitForTimeout(600);
  const as = page.locator('main .clockas');
  // w32 (a11): right after your own PIN, no "Not you?"; that line is for a device left signed in
  ok((await as.count()) === 1 && !/Using the app as/.test(await as.innerText()), 'Store mode, right after the PIN: no "Using the app as Alex. Not you?"');
  ok(/Not on today's schedule\. That's OK, your hours still count/.test(await as.innerText()) && !/warn/.test((await as.getAttribute('class')) || ''), 'no shift today: a calm line (anchor 22: the warning box read as "you shouldn\'t be here")');
  // left signed in as Alex (this page saw no PIN for it): the line and its way out
  await page.evaluate(() => { const S = SSApp.state(), k = S.kioskWho; S.kioskWho = null; SSApp.save(true); window.__k = k; });
  await go('owner', '#/kiosk', 900); await pad('3333'); await page.waitForTimeout(400);
  await page.evaluate(() => { SSApp.state().kioskWho = Object.assign(window.__k, { at: Date.now() }); SSApp.save(true); location.hash = '#/x'; location.hash = '#/kiosk'; SSApp.route(); });
  await page.waitForTimeout(900);
  ok((await as.count()) === 1 && /Using the app as Alex\. Not you\?/.test(await as.innerText()), 'left signed in: "Using the app as Alex. Not you?"');
  await shot('time-w5-notyou');
  await as.locator('button', { hasText: 'Enter my own PIN' }).tap();
  await page.waitForTimeout(500);
  ok((await page.locator('main .pinkeys').count()) === 1 && !(await page.evaluate(() => SSApp.state().kioskWho)), '"Enter my own PIN" goes back to the PIN pad, nobody tapped in');
  // with a shift today, a plain line
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.sched[S.site].push({ id: 'w5s', date: SSApp.isoDay(new Date()), who: 'Alex (sample)', start: '00:00', end: '23:59' }); SSApp.save(true); });
  await pad('1111');
  await page.waitForTimeout(600);
  ok((await as.count()) === 0, 'with a shift today, right after the PIN: no line at all');
  await page.locator('main button.kioskin').tap();
  await page.waitForTimeout(600);
  ok((await page.locator('main .clockas').count()) === 0, 'after Clock in the line is gone');
  t = await main();
  ok(/Clock in with your PIN/.test(t) || !/tap your PIN on the store tablet/.test(t), 'Store mode checklist: the clock-in step says "with your PIN", not both ways');
  await page.locator('main .kioskcard .kioskdone').tap();
  await page.waitForTimeout(300);
  await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); SSApp.state().kioskWho = null; SSApp.save(true); SSApp.route(); }); // leaving store mode brings this device's own level back

  // Own phone: the clock screen and the checklist agree (no PIN), and "Not you?" is there too
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site].forEach(p => { if (!p.out) p.out = new Date().toISOString(); }); SSApp.save(true); });
  await go('staff', '#/clock', 1200);
  t = await main();
  ok(/No PIN needed/.test(t) && !/tap your PIN on the store tablet/.test(t), 'own phone: "No PIN needed" and the checklist no longer says to tap a PIN');
  ok(/Using the app as Alex\. Not you\?/.test(t) && (await page.locator('main .clockas button', { hasText: 'Sign out' }).count()) === 1, 'own phone: "Not you?" with Sign out');

  // Shared device: pay behind "Show my pay", no "Only you" promise
  await page.evaluate(() => localStorage.setItem('shop-steady-shared', '1'));
  await go('staff', '#/schedule', 1000);
  if (await page.locator('main .pingate button', { hasText: 'Show it (PIN)' }).count()) {
    await page.locator('main .pingate button', { hasText: 'Show it (PIN)' }).tap();
    await pad('1111');
    await page.waitForTimeout(700);
  }
  const mp = page.locator('main details.mypay');
  t = await main();
  ok((await mp.count()) === 1 && !(await mp.evaluate(d => d.open)) && !/\$13\.00\/h/.test(t), 'shared device: hours and pay wait behind "Show my pay"');
  ok(!/Only you, managers and the owner can see this/.test(t) && /This is a shared device/.test(t), 'shared device: no "Only you can see this"');
  await mp.locator('summary').tap();
  ok(/13\.00\/h|h worked this week/.test(await mp.innerText()), 'a tap on "Show my pay" shows it');
  await shot('time-w5-mypay');
  await page.evaluate(() => localStorage.removeItem('shop-steady-shared'));
  await go('staff', '#/schedule', 1000);
  ok(/Only you, managers and the owner can see this/.test(await main()) && (await page.locator('main details.mypay').count()) === 0, 'own phone: pay shows as before');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
