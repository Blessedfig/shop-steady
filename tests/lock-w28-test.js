// Dec 27 anchor 16 playtest (a10): the store tablet locks itself.
//   The bot "left the tablet 7 minutes" but its wait command stops at 15 s, so it waited about 30 s: the old 5-minute
//   lock never had a chance. This test moves a fake clock instead (page.clock), so the app's own timers really run.
//   1. no tap for 2 minutes (the new default): a "Still here? Locking in 10 s" bar, then the lock (ss-lock fires)
//   2. My hours and pay with pay showing: the bar after 20 s, "I'm here" keeps it open, the lock after 30 s, and the
//      next PIN never opens pay again
//   3. leaving that screen after 30 s locks at once when not clocked in; clocked in it does not
//   4. the drawer count: the bar says typed counts stay; the same person picks up the count, the next person starts empty
//   5. the owner's own lock time (5 minutes) still counts
//   (fixw33: someone not working locks after 30 s, so 1 and 5 are for someone on the clock)
// Run: node tests/lock-w28-test.js [screenshot folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); process.exit(0); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-28T11:00:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.state().shifts && SSApp.state().shifts.v === 1, null, { timeout: 15000 });
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, wait) => { await page.evaluate(x => { location.hash = x; }, hash); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const who = () => page.evaluate(() => (SSApp.state().kioskWho || {}).n || null);
  const hash = () => page.evaluate(() => location.hash);
  const bar = () => page.locator('.lockwarn');
  const ff = async t => { await page.clock.fastForward(t); await page.waitForTimeout(400); };
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').first().tap(); await page.locator('main .pinkeys button[aria-label="Enter"]').first().tap(); await page.waitForTimeout(700); };
  const tapIn = async (n, pin) => { if (await hash() !== '#/kiosk') await go('#/kiosk', 700);
    await page.locator('main .whotile', { hasText: n }).first().tap(); await pad(pin); };
  // store mode on, nobody clocked in or tapped in
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null;
    (S.shifts.punches[S.site] || []).forEach(p => { if (!p.out) p.out = p.in; }); SSApp.save(true);
    window.__locks = 0; document.addEventListener('ss-lock', () => window.__locks++); });
  await go('#/kiosk', 1200);

  // ---------- 1. 2 minutes with no tap ----------
  await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.team[S.site].find(x => /^Sam/.test(x.n));
    S.shifts.punches[S.site].push({ id: 'lk28b', pid: p.id, who: p.n, in: new Date(Date.now() - 600e3).toISOString() }); SSApp.save(true); }); // fixw33: not working locks after 30 s
  await tapIn('Sam', '2222');
  ok(await who() === 'Sam (sample)', 'Sam is tapped in');
  await go('#/checklists', 1000);
  await ff('01:45');
  ok(await who() === 'Sam (sample)' && await bar().count() === 0, 'after 1:45 with no tap: still open, no bar');
  await ff('00:06');
  ok(await bar().count() === 1 && /Still here\? Locking in \d+ s/.test(await bar().innerText()), 'at 1:51: "Still here? Locking in N s" (' + (await bar().count() ? await bar().innerText() : '') + ')');
  ok(await bar().locator('button', { hasText: "I'm here" }).count() === 1, 'the bar has "I\'m here"');
  await shot('lock-w28-bar');
  const locks0 = await page.evaluate(() => window.__locks);
  await ff('00:12');
  ok(await who() === null && await hash() === '#/kiosk', 'after 2 minutes: locked, back on Who\'s working?');
  ok(await page.evaluate(() => window.__locks) > locks0, 'the lock fires ss-lock (held drafts clear)');
  ok(await bar().count() === 0, 'the bar is gone after the lock');

  // ---------- 2. pay showing: 30 s ----------
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = S.shifts.punches[S.site].filter(p => p.id !== 'lk28b'); SSApp.save(true); });
  await page.evaluate(() => localStorage.removeItem('ss-lockback'));
  await tapIn('Sam', '2222');
  await go('#/myhours', 1200);
  await page.locator('main details.mypay summary').first().tap(); await page.waitForTimeout(300);
  ok(await page.locator('main details.mypay[open]').count() >= 1, 'Show my pay opens');
  await ff('00:15');
  ok(await bar().count() === 0 && await who() === 'Sam (sample)', 'pay showing, 15 s: no bar yet');
  await ff('00:07');
  ok(await bar().count() === 1, 'pay showing, 22 s with no tap: the "Still here?" bar');
  await bar().locator('button').tap(); await page.waitForTimeout(300);
  ok(await bar().count() === 0 && await who() === 'Sam (sample)', '"I\'m here" keeps Sam tapped in');
  await ff('00:22');
  ok(await bar().count() === 1, 'the bar comes back after another 22 s');
  await ff('00:09');
  ok(await who() === null && await hash() === '#/kiosk', 'pay showing: locked 30 s after the last tap');
  ok(await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('ss-lockback') || 'null'); return !d || !/myhours/.test(d.hash); }), 'the lock does not remember the pay screen');
  await tapIn('Sam', '2222');
  ok(!/#\/myhours/.test(await hash()) && await page.locator('main details.mypay[open]').count() === 0, 'Sam\'s PIN again: pay is not showing (' + await hash() + ')');

  // ---------- 3. leaving the pay screen ----------
  await go('#/myhours', 1200);
  await page.locator('main details.mypay summary').first().tap(); await page.waitForTimeout(300);
  for (let i = 0; i < 3; i++) { await ff('00:11'); await page.locator('main h1').first().tap(); await page.waitForTimeout(200); }
  ok(await who() === 'Sam (sample)', 'tapping on the pay screen keeps it open past 30 s');
  await go('#/checklists', 900);
  ok(await who() === null && await hash() === '#/kiosk', 'not clocked in: leaving the pay screen after 30 s locks at once');
  // clocked in: no lock on leaving
  await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.team[S.site].find(x => /^Sam/.test(x.n));
    S.shifts.punches[S.site].push({ id: 'lk28', pid: p.id, who: p.n, in: new Date(Date.now() - 600e3).toISOString() }); SSApp.save(true); });
  ok(await page.evaluate(() => { const S = SSApp.state(); return SSShifts.inNow(S.shifts.team[S.site].find(x => /^Sam/.test(x.n)).id); }), 'Sam is on the clock now');
  await tapIn('Sam', '2222');
  await go('#/myhours', 1200);
  await page.locator('main details.mypay summary').first().tap(); await page.waitForTimeout(300);
  for (let i = 0; i < 3; i++) { await ff('00:11'); await page.locator('main h1').first().tap(); await page.waitForTimeout(200); }
  await go('#/checklists', 900);
  ok(await who() === 'Sam (sample)' && await hash() === '#/checklists', 'clocked in: leaving the pay screen does not lock');
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = S.shifts.punches[S.site].filter(p => p.id !== 'lk28'); SSApp.save(true); });
  await page.locator('.whobar .whoswitch').tap(); await page.waitForTimeout(600);

  // ---------- 4. a drawer count ----------
  const draft = await page.evaluate(() => { const S = SSApp.state();
    const k = Object.keys(localStorage).find(x => x.startsWith('ss-till-')); return k || ''; });
  ok(!draft, 'no drawer draft yet');
  await page.evaluate(() => localStorage.removeItem('ss-lockback'));
  await tapIn('Jordan', '3333');
  await go('#/till', 1500);
  const box = page.locator('main form input[name="b20"]').first();
  const hasBox = await box.count();
  ok(hasBox === 1, 'the drawer screen has a count box for Jordan');
  if (hasBox) {
    await box.fill('3'); await box.dispatchEvent('input'); await page.waitForTimeout(300);
    await ff('01:51');
    ok(await bar().count() === 1 && /typed counts stay/.test(await bar().innerText()), 'mid-count: the bar says the typed counts stay');
    await shot('lock-w28-till');
    await ff('00:12');
    ok(await who() === null, 'mid-count: locked after the bar');
    const by = await page.evaluate(() => { const k = Object.keys(localStorage).find(x => x.startsWith('ss-till-')); return k ? JSON.parse(localStorage.getItem(k))._by : ''; });
    ok(/^id:/.test(by), 'the kept count names who typed it (' + by + ')');
    await tapIn('Sam', '2222');
    await go('#/till', 1500);
    const sb = page.locator('main form input[name="b20"]').first();
    ok(!(await sb.count()) || (await sb.inputValue()) === '', 'another person on the drawer: the count starts empty');
    ok(!/Picked up where you left off/.test(await main()), 'another person: no "Picked up where you left off"');
    await page.locator('.whobar .whoswitch').tap(); await page.waitForTimeout(600);
    await page.evaluate(() => localStorage.removeItem('ss-lockback'));
    await tapIn('Jordan', '3333');
    await go('#/till', 1500);
    ok((await page.locator('main form input[name="b20"]').first().inputValue()) === '3' && /Picked up where you left off/.test(await main()), 'Jordan again: "Picked up where you left off" with the 3 kept');
    await page.locator('.whobar .whoswitch').tap(); await page.waitForTimeout(600);
  }

  // ---------- 5. the owner's own lock time ----------
  await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.team[S.site].find(x => /^Sam/.test(x.n));
    S.shifts.punches[S.site].push({ id: 'lk28b', pid: p.id, who: p.n, in: new Date(Date.now() - 600e3).toISOString() }); SSApp.save(true); }); // fixw33: not working locks after 30 s
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.opts = S.shifts.opts || {}; (S.shifts.opts[S.site] = S.shifts.opts[S.site] || {}).lockMin = 5; SSApp.save(true); });
  await tapIn('Sam', '2222');
  await go('#/checklists', 900);
  await ff('02:30');
  ok(await who() === 'Sam (sample)' && await bar().count() === 0, 'lock time set to 5 minutes: still open after 2:30');
  await ff('02:25');
  ok(await bar().count() === 1, '4:55: the bar');
  await ff('00:10');
  ok(await who() === null, 'locked after 5 minutes');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
