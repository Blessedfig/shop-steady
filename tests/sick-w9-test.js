// Run: node tests/sick-w9-test.js [screenshot folder]
// Sick calls and Today, from bot wave 9 (Dec 24; zv329; council r126 D), in the demo app:
//   1. "Someone called in sick?": first who is sick, then who covers or "No one yet"; the same shift changes hands
//   2. the sick record stays on Timesheets after its open shift is removed
//   3. Today (manager, owner): "Working today: ..." or "Nobody on the schedule today", with a link to Schedule
//   4. a manager's "Owner only" note shows to the sender under Recent notes as "Sent to the owner", not to staff
//   5. staff with no shift: "Not on the schedule today. Working anyway? Clock in below."
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const txt = () => page.innerText('main');
  const lastToast = () => page.evaluate(() => { const l = [...document.querySelectorAll('.toast')]; return l.length ? l[l.length - 1].textContent : ''; });
  const today = await page.evaluate(() => SSApp.isoDay(new Date()));
  const todayShifts = () => page.evaluate(d => { const s = SSApp.state(); return s.shifts.sched[s.site].filter(x => x.date === d); }, today);

  // ---------- 1. who is sick, then who covers ----------
  await page.evaluate(d => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'sk1', date: d, start: '10:00', end: '15:00', who: 'Alex (sample)' }, { id: 'sk2', date: d, start: '14:00', end: '19:00', who: 'Sam (sample)' }];
    s.shifts.away = {}; SSApp.save(true); }, today);
  await go('#/schedule/cover');
  let card = await page.locator('#sched-cover').innerText();
  ok(/Who is sick\?/.test(card) && /Alex is sick \(10am to 3pm\)/.test(card) && /Sam is sick \(2pm to 7pm\)/.test(card), 'the cover card first asks who is sick, one button per shift today');
  ok(await page.locator('#sched-cover .list button').count() === 0 && /Tap who is sick first/.test(card), 'no cover buttons before someone is marked sick, so no extra shift can be added');
  await page.locator('#sched-cover button', { hasText: 'Alex is sick' }).click(); await page.waitForTimeout(800);
  ok(await page.evaluate(() => { const s = SSApp.state(), x = s.shifts.sched[s.site].find(y => y.id === 'sk1'); return x.who === null && x.out && x.out.who === 'Alex (sample)'; }), 'Alex\'s shift is open, with who is out');
  ok(await page.evaluate(d => { const s = SSApp.state(); return (s.shifts.away[s.site] || []).filter(r => r.who === 'Alex (sample)' && r.date === d && r.why === 'sick').length === 1; }, today), 'a sick record is saved on its own');
  card = await page.locator('#sched-cover').innerText();
  ok(/No one yet/.test(card) && /Jordan: cover 10am to 3pm/.test(card), 'then: who covers, or No one yet');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'sick-w9-cover.png') });
  await page.locator('#sched-cover button', { hasText: 'Jordan: cover' }).click(); await page.waitForTimeout(700);
  let list = await todayShifts();
  ok(list.length === 2 && list.find(x => x.id === 'sk1').who === 'Jordan (sample)', 'Jordan takes the same shift: still 2 shifts today, no duplicate (' + list.length + ')');

  // "No one yet" leaves it open
  await go('#/schedule/cover');
  await page.locator('#sched-cover button', { hasText: 'Sam is sick' }).click(); await page.waitForTimeout(800);
  await page.locator('#sched-cover button', { hasText: 'No one yet' }).click(); await page.waitForTimeout(700);
  list = await todayShifts();
  ok(list.length === 2 && list.find(x => x.id === 'sk2').who === null && /stays open/.test(await lastToast()), 'No one yet: the shift stays open, nothing added');

  // ---------- 2. the record survives removing the shift ----------
  await page.evaluate(() => { const s = SSApp.state(); s.shifts.sched[s.site] = s.shifts.sched[s.site].filter(x => x.id !== 'sk2'); SSApp.save(true); });
  await go('#/timesheets'); await page.waitForTimeout(600);
  const away = await page.locator('.awaycard').innerText().catch(() => '');
  ok(/Sam \(sample\): /.test(away) && /Alex \(sample\): /.test(away) && /Sick/.test(away), 'Timesheets "Out sick and time off" still shows both after the shift is removed and filled');

  // ---------- 3. Today: who works today ----------
  await go('#/home');
  let wl = await page.locator('.workingline').innerText().catch(() => '');
  ok(/^Working today: Jordan 10am to 3pm/.test(wl) && /Schedule ›/.test(wl), 'manager Today: "' + wl + '"');
  ok(await page.locator('.workingline a[href="#/schedule"]').count() === 1, 'the line links to Schedule');
  await page.evaluate(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; SSApp.save(true); });
  await go('#/home', 'owner');
  wl = await page.locator('.workingline').innerText().catch(() => '');
  ok(/^Nobody on the schedule today\./.test(wl), 'owner Today, empty day: "' + wl + '"');

  // ---------- 4. an owner-only note, read again by the sender ----------
  await go('#/handoff');
  await page.locator('textarea[name=odd]').fill('The safe sticks a bit.');
  await page.locator('input[name=to][value=owner]').check();
  await page.locator('button', { hasText: 'Pass it on' }).click(); await page.waitForTimeout(600);
  await go('#/handoff');
  const recent = await page.locator('.card', { has: page.locator('h2', { hasText: 'Recent notes' }) }).innerText();
  ok(/Sent to the owner/.test(recent) && /The safe sticks a bit/.test(recent), 'the sender sees it under Recent notes as "Sent to the owner"');
  await go('#/handoff', 'staff');
  ok(!/The safe sticks a bit/.test(await txt()), 'other staff do not see it');

  // ---------- 5. staff with no shift ----------
  await go('#/home', 'staff');
  const line = await page.evaluate(() => SSApp.badges._today());
  ok(/^Not on the schedule today\. Working anyway\? Clock in below\.$/.test(line) || /Clocked in|You worked/.test(line), 'staff Home with no shift: "' + line + '"');
  ok(!/No shift for you today/.test(await txt()), 'no "No shift for you today"');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
function done(){ console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0); }
