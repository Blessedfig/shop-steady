// Run: node tests/sched-w17-test.js [screenshot folder]
// Time off and open shifts, from anchor 6 bots a08 and a09 (Dec 27), in the demo app:
//   1. "Time off" keeps a day-off record; after the open shift is gone the day still says "Alex: off"
//   2. an open shift has "Give to": the same shift changes hands (no second shift); Remove says whose shift
//   3. adding Alex on a day off asks first ("Add it anyway"); Copy last week keeps that shift open
//   4. a covered sick shift says "Alex out sick, covered by Jordan" on the day; the cover link opens the cover panel
//   5. staff ask for a day off; a manager taps Approve under Asked of you; it becomes the day off and staff see "approved"
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const pickDay = async (f, d) => { while (await f.locator('input[name=rep]:checked').count()) await f.locator('input[name=rep]:checked').first().uncheck(); await f.locator('input[name=rep][value="' + d + '"]').check(); }; // anchor 10: the day boxes are the Day

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  await page.clock.install({ time: new Date('2027-01-06T10:00:00') }); // a Wednesday: on a Saturday tomorrow is in another week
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

  const set = (fn, arg) => page.evaluate(fn, arg);
  const tom = await page.evaluate(() => SSApp.addDays(SSApp.isoDay(new Date()), 1));
  const nextWk = await page.evaluate(d => new Date(d + 'T12:00:00').getDay() === 0, tom); // tomorrow starts a new week
  const sched = () => page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site]; });
  const awayL = () => page.evaluate(() => { const s = SSApp.state(); return (s.shifts.away || {})[s.site] || []; });
  const toSched = async () => { await go('#/schedule'); if (nextWk) { await page.locator('button[aria-label="Next week"]').click(); await page.waitForTimeout(600); } };
  const dayCard = () => page.locator('.grid.g3 > .card').filter({ has: page.locator('h3', { hasText: new RegExp(dayRe) }) });
  const dayRe = await page.evaluate(d => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(d + 'T12:00:00').getDay()] + ' ' + SSApp.fmtDate(d).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), tom);

  // ---------- 1. time off is its own record ----------
  await set(d => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w1', date: d, start: '10:00', end: '16:00', who: 'Alex (sample)' }]; s.shifts.away = {}; SSApp.save(true); }, tom);
  await toSched();
  await dayCard().locator('button.outoff').click(); await page.waitForTimeout(700);
  let card = await dayCard().innerText();
  ok(/Open shift \(Alex time off\)/.test(card), 'Time off makes it an open shift with why');
  ok((await awayL()).filter(r => r.who === 'Alex (sample)' && r.date === tom && r.why === 'off').length === 1, 'a day-off record is saved on its own');

  // ---------- 2. Give to ----------
  ok(await dayCard().locator('button[aria-label^="Remove open shift"]').count() === 1, 'the open shift\'s Remove says "Remove open shift"');
  await dayCard().locator('select.givepick').selectOption('Sam (sample)'); await page.waitForTimeout(700);
  let L = await sched();
  ok(L.length === 1 && L[0].id === 'w1' && L[0].who === 'Sam (sample)', 'Give to: the same shift goes to Sam, no second shift (' + L.length + ')');
  card = await dayCard().innerText();
  ok(/Alex time off, covered by Sam/.test(card), 'the day says "Alex time off, covered by Sam"');
  ok(/Remove Sam's shift/.test(card), 'Remove names whose shift: "Remove Sam\'s shift"');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'sched-w17-give.png') });
  await dayCard().locator('button', { hasText: 'Remove Sam\'s shift' }).click(); await page.waitForTimeout(700);
  card = await dayCard().innerText();
  ok(/Alex: off/.test(card), 'after removing the shift the day still says "Alex: off" (' + card.replace(/\n/g, ' | ').slice(0, 120) + ')');

  // ---------- 3. warn before scheduling on a day off ----------
  const f = page.locator('form', { has: page.locator('h2', { hasText: 'Add a shift' }) });
  await pickDay(f, tom); await page.waitForTimeout(200);
  ok(/Alex \(sample\) \(off this day\)/.test(await f.locator('select[name=who]').innerText()), 'the Who list marks Alex "(off this day)"');
  await f.locator('select[name=who]').selectOption('Alex (sample)');
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(500);
  ok(/Alex is off/.test(await f.locator('.offwarn').innerText().catch(() => '')) && (await sched()).length === 0, 'adding Alex on the day off asks first, nothing added yet');
  await f.locator('.offwarn button', { hasText: 'Add it anyway' }).click(); await page.waitForTimeout(700);
  L = await sched();
  ok(L.length === 1 && L[0].who === 'Alex (sample)', 'Add it anyway adds it (warn, not block)');
  // Copy last week: last week Alex worked that day; this week she is off
  await set(d => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'p1', date: SSApp.addDays(d, -7), start: '10:00', end: '16:00', who: 'Alex (sample)' }, { id: 'p2', date: SSApp.addDays(d, -7), start: '12:00', end: '17:00', who: 'Sam (sample)' }]; SSApp.save(true); }, tom);
  await toSched();
  await page.locator('button', { hasText: 'Copy last week' }).click(); await page.waitForTimeout(700);
  L = (await sched()).filter(x => x.date === tom);
  const ax = L.find(x => x.out && x.out.who === 'Alex (sample)');
  ok(L.length === 2 && ax && ax.who === null && L.some(x => x.who === 'Sam (sample)'), 'Copy last week: Alex\'s shift on her day off comes over open, Sam\'s as usual');
  ok(/Alex is off/.test(await lastToast()), 'and the toast says so: "' + (await lastToast()) + '"');

  // ---------- 4. sick cover shows on the day; cover link ----------
  await set(d => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'c1', date: d, start: '10:00', end: '15:00', who: 'Alex (sample)' }]; s.shifts.away = {}; SSApp.save(true); }, today);
  await go('#/schedule');
  await page.locator('a', { hasText: 'Someone called in sick' }).click(); await page.waitForTimeout(900);
  ok(await page.locator('#sched-cover').count() === 1 && await page.evaluate(() => location.hash) === '#/schedule/cover', 'the "Someone called in sick?" link opens the cover panel');
  ok(await page.locator('#sched-cover .sickpick button.btn:not(.ghost)', { hasText: 'Alex is sick' }).count() === 1, 'with one shift today, that person is the first, picked-looking choice');
  await page.locator('#sched-cover button', { hasText: 'Alex is sick' }).click(); await page.waitForTimeout(800);
  await page.locator('#sched-cover button', { hasText: 'Jordan: cover' }).click(); await page.waitForTimeout(800);
  await go('#/schedule');
  const tRe = await page.evaluate(d => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(d + 'T12:00:00').getDay()] + ' ' + SSApp.fmtDate(d), today);
  card = await page.locator('.grid.g3 > .card').filter({ has: page.locator('h3', { hasText: tRe }) }).innerText();
  ok(/Alex out sick, covered by Jordan/.test(card), 'today\'s card says "Alex out sick, covered by Jordan"');
  // a manager is not told to "call the manager on duty"
  await set(d => { const s = SSApp.state(); const t = s.shifts.team[s.site].filter(p => p.tier !== 'owner' && !p.left);
    s.shifts.sched[s.site] = t.map((p, i) => ({ id: 'e' + i, date: d, start: '09:00', end: '17:00', who: p.n })); s.shifts.away = {}; SSApp.save(true); }, today);
  await go('#/schedule/cover');
  const cv = await page.locator('#sched-cover').innerText();
  ok(/Everyone is already working today\. Ask someone to come in early or stay late, or call the owner\./.test(cv) && !/manager on duty/.test(cv), 'manager reads "Ask someone to come in early or stay late, or call the owner."');

  // ---------- 5. staff ask for a day off ----------
  await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; SSApp.save(true); });
  await go('#/schedule', 'staff');
  const me = await page.evaluate(() => SSShifts.meName());
  await page.evaluate(n => { SSApp.myName = n; }, me); // a staff login linked on Team: its name is the team name (the asker is checked against the day-off pid)
  const ask = page.locator('details.offask');
  ok(await ask.count() === 1, 'staff Schedule has "Need a day off? Ask here" (as ' + me + ')');
  if (await ask.count()) {
    const off = await page.evaluate(() => SSApp.addDays(SSApp.isoDay(new Date()), 5));
    await set(([d, n]) => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'o1', date: d, start: '10:00', end: '16:00', who: n }]; SSApp.save(true); }, [off, me]);
    await go('#/schedule', 'staff');
    await ask.locator('summary').click();
    await ask.locator('input[name=off]').fill(off); await ask.locator('button', { hasText: 'Ask' }).click(); await page.waitForTimeout(600);
    ok(/waiting for an answer/.test(await page.locator('details.offask').innerText()), 'staff see their ask as waiting');
    await page.evaluate(() => { SSApp.myName = undefined; });
    await go('#/asked', 'manager');
    const row = page.locator('.askrow', { hasText: 'TIME OFF' });
    ok(await row.locator('button', { hasText: 'Approve' }).count() === 1 && await row.locator('button', { hasText: 'Decline' }).count() === 1, 'Asked of you shows Approve and Decline');
    if (OUT) await page.screenshot({ path: path.join(OUT, 'sched-w17-asked.png') });
    await row.locator('button', { hasText: 'Approve' }).click(); await page.waitForTimeout(200); await row.locator('button.offsend').click(); await page.waitForTimeout(900); // round 22: the message shows first, then Send the OK
    ok((await awayL()).some(r => r.date === off && r.why === 'off'), 'Approve saves the day off');
    ok((await sched()).find(x => x.id === 'o1').who === null, 'their shift that day goes open');
    await page.evaluate(n => { SSApp.myName = n; }, me);
    await go('#/schedule', 'staff');
    ok(/approved/.test(await page.locator('details.offask').innerText()), 'staff see "approved"');
    // Security read Dec 27: a made-up pid can't put a coworker off; the person who asked is the one changed.
    const off2 = await page.evaluate(() => SSApp.addDays(SSApp.isoDay(new Date()), 6));
    const other = await page.evaluate(n => { const T = (Object.values(SSApp.state().shifts.team || {})[0] || []).filter(p => p.n && !SSApp.samePerson(p.n, n)); return T[0] ? { id: T[0].id, n: T[0].n } : null; }, me);
    if (other) {
      await page.evaluate(([d, n, pid]) => { SSApp.state().tier = 'manager'; SSApp.offAnswer({ id: 'qx', q: 'TIME OFF: ' + n + ' asks for a day off.', by: n, off: d, pid }, true); }, [off2, me, other.id]);
      await page.waitForTimeout(900);
      const recs = (await awayL()).filter(r => r.date === off2);
      ok(recs.length === 1 && recs[0].who === me, 'a pid that is not the asker\'s is ignored: ' + me + ' is off, not ' + other.n + ' (' + JSON.stringify(recs) + ')');
    } else ok(false, 'test team has a second person');
  }

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
function done(){ console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0); }
