// Wave 6 (Dec 24, bot report zv293 and three waves before it; Christian picked "Build it next"):
//   "Who's working?" on the shared store tablet. A tile per person, tap your name, then your PIN; the app acts as that
//   person ("<Name> · Switch" on every screen) until Switch or the auto-lock (owner setting, 2 minutes by default).
//   1. tiles show (on the clock or working today first, then Someone else), big enough to tap, phone and tablet
//   2. a wrong PIN for the name tapped is turned down; the right one taps that person in
//   3. clock-in, a checklist tick and a drawer count are saved under the person tapped in, not the login
//   4. owner screens stay locked for a clerk; schedule and pay show only theirs
//   5. Switch goes back to Who's working; pay waits for a PIN
//   6. auto-lock after the idle time (faked clock), with typed text kept as a draft
//   7. a manager PIN opens owner screens, and Switch locks them again; the lock time setting
//   8. no PINs set yet: the screen says so and links to Team
// Run: node tests/whos-w6-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-28T11:00:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1, null, { timeout: 15000 });
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, wait) => { await page.evaluate(hs => { SSApp.state().tier = 'owner'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const lastToast = () => page.locator('.toast').last().innerText().catch(() => '');
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap(); await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(500); };
  const who = () => page.evaluate(() => (SSApp.state().kioskWho || {}).n || null);
  const tile = n => page.locator('main .whotile', { hasText: n }).first();
  const ids = await page.evaluate(() => { const S = SSApp.state(), t = S.shifts.team[S.site]; return Object.fromEntries(t.map(p => [p.n.split(' ')[0], p.id])); });

  // store mode on, nobody clocked in, nobody tapped in; Sam works today
  await page.evaluate(() => { const S = SSApp.state(); localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null;
    (S.shifts.punches[S.site] || []).forEach(p => { if (!p.out) p.out = p.in; });
    const d = SSApp.isoDay(new Date()), sch = S.shifts.sched[S.site] = S.shifts.sched[S.site] || [];
    S.shifts.sched[S.site] = sch.filter(s => s.date !== d); S.shifts.sched[S.site].push({ id: 'w6', date: d, start: '09:00', end: '17:00', who: 'Sam (sample)' }); SSApp.save(true); });

  // ---------- 1. tiles ----------
  await go('#/home', 1200);
  let t = await main();
  const names = await page.locator('main .whotile b').allInnerTexts();
  ok(/#\/kiosk/.test(page.url()) && /Who's working\?/.test(t), 'Store mode: Today opens "Who\'s working?"');
  ok(names.length === 5 && names[0] === 'Sam' && names[4] === 'Someone else', 'a tile per person, the one working today first, Someone else last: ' + names.join(', '));
  ok(/manager/i.test(await tile('Jordan').innerText()) && /works today/.test(await tile('Sam').innerText()), 'tiles show the level and "works today"');
  const small = await page.$$eval('main .whotile, main .pinkeys button', els => els.filter(e => e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44).length);
  ok(small === 0, 'phone: every tile and PIN key is at least 44px');
  await shot('whos-w6-phone');
  await page.setViewportSize({ width: 820, height: 1180 }); await page.waitForTimeout(300);
  const tb = await page.$$eval('main .whotile', els => els.map(e => e.getBoundingClientRect()).map(r => [Math.round(r.width), Math.round(r.height), Math.round(r.right)]));
  ok(tb.every(([w, hh, r]) => w >= 44 && hh >= 44 && r <= 820) && new Set(tb.map(x => x[2])).size > 1, 'tablet 820x1180: tiles fit, more than one per row');
  await shot('whos-w6-tablet');
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);

  // ---------- 2. PIN wrong and right ----------
  await tile('Alex').tap(); await page.waitForTimeout(200);
  ok(/Alex: your PIN/.test(await page.locator('main .pinout').innerText()) && await tile('Alex').getAttribute('aria-pressed') === 'true', 'tapping a name asks for that person\'s PIN');
  await pad('2222');
  ok(!(await who()) && /did not match/.test(await lastToast()), 'another person\'s PIN for Alex is turned down, without saying it is someone\'s (wave 11, like the server)');
  await pad('0000');
  ok(!(await who()) && /did not match/.test(await lastToast()), 'a wrong PIN is turned down');
  await pad('1111');
  ok((await who()) === 'Alex (sample)', 'the right PIN taps Alex in');
  ok(await page.locator('main .whobar', { hasText: 'Alex' }).count() === 1 && await page.locator('main .whobar .whoswitch').count() === 1, 'the top says "Alex · Switch"');

  // ---------- 3. records under Alex ----------
  await page.locator('main button.kioskin').tap(); await page.waitForTimeout(700);
  const punch = await page.evaluate(() => { const S = SSApp.state(); return (S.shifts.punches[S.site] || []).filter(p => !p.out).map(p => p.pid); });
  ok(punch.length === 1 && punch[0] === ids.Alex, 'clock-in saved under Alex');
  const rows = page.locator('main .checkrow:not(.done)').filter({ hasNotText: /clock|drawer/i });
  const stepText = await rows.first().innerText();
  await rows.first().locator('input[type=checkbox]').check(); await page.waitForTimeout(500);
  const by = await page.evaluate(st => { const S = SSApp.state(), d = S.shifts.checks[S.site + ':' + SSApp.isoDay(new Date())] || {};
    return Object.values(d).filter(x => x && !x.auto).map(x => x.by); }, stepText);
  ok(by.length === 1 && by[0] === 'Alex (sample)', 'a checklist tick saved under Alex: ' + by.join(', '));
  await page.evaluate(() => { const S = SSApp.state(); S.till.trained['Alex (sample)'] = true; SSApp.save(true); });
  await go('#/till');
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1');
  const sess = () => page.evaluate(() => { const S = SSApp.state(); return ((S.till.sites[S.site] || {}).sessions || []).filter(x => !x.closeAt).map(x => x.who); });
  for (let i = 0; i < 3 && !(await sess()).length; i++) { await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(400); }
  const ss = await sess();
  ok(ss.length === 1 && ss[0] === 'Alex (sample)', 'the drawer count-in saved under Alex: ' + ss.join(', '));
  ok(await page.locator('main .whobar', { hasText: 'Alex' }).count() === 1, '"Alex · Switch" shows on the Cash drawer screen too');

  // ---------- 4. owner screens locked for a clerk; schedule and pay are Alex's ----------
  for (const v of ['#/money', '#/team', '#/taxlog']) { await go(v); ok(/A manager opens this one/.test(await main()), v + ' stays locked while a clerk is tapped in'); }
  await go('#/schedule', 1200);
  t = await main();
  ok(/Your next shift/.test(t) && !/Sam \(sample\)|Jordan/.test(t), 'Schedule shows only Alex\'s shifts');
  await page.locator('main details.mypay summary').click().catch(() => {});
  ok(/Your hours and pay/.test(t) && /\$13\.00\/h|h worked this week/.test(await main()) && !/\$13\.50/.test(await main()), 'pay is Alex\'s, not Sam\'s');

  // ---------- 5. Switch, and pay waits for a PIN ----------
  await page.locator('main .whoswitch').tap(); await page.waitForTimeout(800);
  ok(!(await who()) && /#\/kiosk/.test(page.url()) && await page.locator('main .whotile').count() === 5, 'Switch goes back to Who\'s working, nobody tapped in');
  await go('#/schedule', 1200);
  t = await main();
  // Dec 27 (lock-w17): with nobody tapped in, the schedule is behind "Who's working?" itself
  ok(/#\/kiosk/.test(page.url()) && !/Your hours and pay|Your next shift/.test(t), 'with nobody tapped in, schedule and pay wait for a PIN');
  await tile('Sam').tap(); await pad('2222'); await go('#/schedule', 1200);
  t = await main();
  ok((await who()) === 'Sam (sample)' && /Your next shift/.test(t) && !/Alex/.test(t), 'after Sam\'s PIN: Sam\'s schedule only, and Sam is tapped in');

  // ---------- 6. auto-lock (faked clock), typed text kept ----------
  await go('#/needowner', 1000);
  const box = page.locator('main textarea').first();
  await box.fill('The shelf by the window is loose');
  await page.locator('main h1').first().click();
  await page.clock.fastForward('05:30'); await page.waitForTimeout(700);
  ok(!(await who()) && /#\/kiosk/.test(page.url()), 'after the lock time with no tap it goes back to Who\'s working');
  ok(await page.evaluate(() => !!localStorage.getItem('ss-lockdraft')), 'what was typed was kept as a draft first');
  await tile('Sam').tap(); await pad('2222');
  await go('#/needowner', 1000);
  ok(/shelf by the window/.test(await page.locator('main textarea').first().inputValue()), 'Sam comes back: the typed text is back');
  await page.locator('main textarea').first().fill('');
  await page.locator('main .whoswitch').tap(); await page.waitForTimeout(500);

  // ---------- 7. a manager opens owner screens; Switch locks them; the lock setting ----------
  await tile('Jordan').tap(); await pad('3333');
  await go('#/money'); ok(!/A manager opens this one/.test(await main()), 'manager tapped in: Money opens');
  await page.locator('main .whoswitch').tap(); await page.waitForTimeout(500);
  await go('#/money'); ok(/A manager opens this one/.test(await main()), 'after Switch, Money is locked again');
  await page.evaluate(() => localStorage.removeItem('ss-lockback')); // Dec 27 anchor 11: Switch keeps the screen for the same PIN; start on the Hi card here
  await go('#/kiosk'); await tile('Jordan').tap(); await pad('3333');
  const sel = page.locator('main select[aria-label="Lock after"]');
  ok(await sel.count() === 1 && await sel.inputValue() === '2', 'the manager sees the lock time, 2 minutes by default (anchor 16)');
  await sel.selectOption('5'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => { const S = SSApp.state(); return S.shifts.opts[S.site].lockMin; }) === 5, 'the lock time is saved');
  await page.clock.fastForward('02:10'); await page.waitForTimeout(700);
  ok(!!(await who()), 'with 5 minutes set, still open after 2 minutes');
  await page.clock.fastForward('03:00'); await page.waitForTimeout(700);
  ok(!(await who()), 'with 5 minutes set, it locks after 5 minutes');

  // ---------- 8. no PINs yet ----------
  const saved = await page.evaluate(() => { const S = SSApp.state(), t = S.shifts.team[S.site], was = t.map(p => p.pinHash); t.forEach(p => { delete p.pinHash; }); SSApp.save(true); return was; });
  await go('#/kiosk', 1000);
  // wave 12 (a10, a11): Team waits for a manager PIN here, so the way on is "set your PIN" for the owner's login (no Team link)
  ok(await page.locator('main .nopins').count() === 1 && (await page.locator('main .nopins .ownpinbtn').count() === 1 || /Ask the owner/.test(await page.locator('main .nopins').innerText())) && !(await page.locator('main .whotile').count()), 'no PINs yet: it says so, with the way to set one');
  await page.evaluate(was => { const S = SSApp.state(); S.shifts.team[S.site].forEach((p, i) => { if (was[i]) p.pinHash = was[i]; }); localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); SSApp.save(true); }, saved);

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
