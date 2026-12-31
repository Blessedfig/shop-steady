// Run: node tests/sched-w1-test.js [screenshot folder]
// Schedule and timesheets fixes from bot wave 1 (Dec 24; council r119 items 4 and 5), in the demo app:
//   1. adding an overlapping shift for the same person warns ("already on Wed ...") and can still be added on purpose
//   2. Schedule and Timesheets open on this week every time you arrive; browsing other weeks works while you stay
//   3. "See who could cover" opens today with who isn't working, one tap to cover; "Mark out sick" frees a shift;
//      a cover shift added the same day has no two-weeks'-notice line
//   4. Timesheets: the hours table comes before the explanations; odd punches are flagged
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
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'manager'; SSApp.save(true); });
  const go = async hash => { await page.evaluate(x => { location.hash = x; }, hash); await page.waitForTimeout(700); };
  const txt = () => page.innerText('main');
  const wk0 = await page.evaluate(() => { const t = SSApp.isoDay(new Date()), d = new Date(t + 'T12:00:00'); return SSApp.addDays(t, -d.getDay()); });
  const label = await page.evaluate(w => SSApp.fmtDate(w).replace(/, \d{4}$/, ''), wk0);
  await go('#/schedule'); await page.waitForSelector('text=Add a shift', { timeout: 10000 });
  await page.evaluate(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(500);

  // 1. overlap
  const wed = await page.evaluate(w => SSApp.addDays(w, 3), wk0);
  const fill = async (date, st, en, who) => { const f = page.locator('form', { hasText: 'Add a shift' });
    await pickDay(f, date); await f.locator('input[name=start]').fill(st); await f.locator('input[name=end]').fill(en);
    await f.locator('select[name=who]').selectOption(who); await f.locator('button[type=submit]').click(); await page.waitForTimeout(500); };
  const count = () => page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site].length; });
  await fill(wed, '06:30', '12:30', 'Alex (sample)');
  ok(await count() === 1, 'first Wed 6:30 to 12:30 shift is added');
  await fill(wed, '06:30', '12:30', 'Alex (sample)');
  let t = await txt();
  ok(await count() === 1 && /Alex is already on Wed 6:30am to 12:30pm/.test(t), 'the same shift again warns "already on Wed 6:30am to 12:30pm" and is not added yet');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'sched-overlap-phone.png') });
  await page.locator('button', { hasText: 'Add it anyway' }).click(); await page.waitForTimeout(500);
  ok(await count() === 2, '"Add it anyway" adds it on purpose');
  await fill(wed, '13:00', '17:00', 'Alex (sample)');
  ok(await count() === 3, 'a shift that doesn\'t overlap adds with no warning');

  // 2. this week on every arrival
  await page.locator('button[aria-label="Next week"]').click(); await page.waitForTimeout(400);
  ok(!(await txt()).includes('Week of ' + label), 'browsing to next week works while you stay');
  await go('#/home'); await go('#/schedule');
  ok((await txt()).includes('Week of ' + label), 'leaving and coming back opens this week again');
  await go('#/timesheets'); await page.locator('h2', { hasText: /^Clock-ins( this week|, week of)/ }).waitFor({ timeout: 8000 });
  await page.locator('button', { hasText: '‹ Last week' }).click(); await page.waitForTimeout(400); await page.locator('button', { hasText: '‹ Last week' }).click(); await page.waitForTimeout(400);
  ok(/Back to this week/.test(await txt()), 'timesheets browse to an older week, with a way back');
  await go('#/home'); await go('#/timesheets');
  ok(/This week, |; showing last week\./.test(await txt()), 'timesheets open on this week again when you come back (or last week, said so, before anyone clocks in: anchor 9)');
  ok(await page.evaluate(() => !('tsWeek' in SSApp.state()) && !('schedWeek' in SSApp.state())), 'the browsed week isn\'t saved');

  // 3. sick call
  const today = await page.evaluate(() => SSApp.isoDay(new Date()));
  await page.evaluate(d => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'sk1', date: d, start: '10:00', end: '15:00', who: 'Alex (sample)' }, { id: 'sk2', date: d, start: '14:00', end: '19:00', who: 'Sam (sample)' }]; SSApp.save(true); }, today);
  await go('#/away/sick'); await page.waitForTimeout(500);
  ok(await page.locator('a[href="#/schedule/cover"]', { hasText: 'See who could cover' }).count() >= 1, 'the sick-call card links to who could cover');
  await go('#/home'); await go('#/schedule');
  await page.locator('.item', { hasText: 'Alex (sample)' }).filter({ hasText: '10am to 3pm' }).locator('button.outsick').click(); await page.waitForTimeout(900);
  t = await txt();
  ok(await page.evaluate(() => location.hash) === '#/schedule/cover', 'marking today\'s shift out sick opens who could cover');
  ok(await page.evaluate(() => { const s = SSApp.state(), x = s.shifts.sched[s.site].find(y => y.id === 'sk1'); return x.who === null && x.out && x.out.who === 'Alex (sample)'; }), 'the shift stays on the schedule as open, with who is out');
  const coverTxt = await page.locator('#sched-cover').innerText();
  ok(/Who could cover today/.test(coverTxt) && /Open \(Alex out sick\) 10am to 3pm/.test(coverTxt) && /1 shift needs someone|✓ 1\. Alex is out sick today/.test(coverTxt), 'the cover card shows today and the open shift');
  const freeT = await page.locator('#sched-cover .list').innerText();
  ok(/Jordan \(sample\)/.test(freeT) && !/Sam|Alex/.test(freeT), 'it lists who isn\'t working today (Jordan), not who is (Sam) or who is out sick (Alex)');
  ok((await page.locator('main .view > *').evaluateAll(ns => ns.findIndex(n => n.id === 'sched-cover'))) <= 2, 'the cover card is at the top of the screen');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'sched-cover-phone.png') });
  await page.locator('#sched-cover button', { hasText: 'Cover 10am to 3pm' }).click(); await page.waitForTimeout(500);
  ok(await page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site].find(y => y.id === 'sk1').who === 'Jordan (sample)'; }), 'one tap puts Jordan on the open shift');
  await go('#/home'); await go('#/schedule');
  await fill(today, '15:00', '19:00', 'Jordan (sample)');
  const toastT = await page.evaluate(() => [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' | '));
  ok(/Saved: /.test(toastT) && !/two weeks/.test(toastT), 'a shift added for today says no two-weeks\'-notice line (' + toastT + ')');

  // 4. timesheets flags and order
  await page.evaluate(() => { const s = SSApp.state(), site = s.site, T = SSApp.isoDay(new Date()), y = SSApp.addDays(T, -1);
    const id = n => s.shifts.team[site].find(p => p.n === n).id, at = (d, hm) => new Date(d + 'T' + hm + ':00').toISOString();
    s.shifts.sched[site] = [{ id: 'a', date: y, start: '10:00', end: '15:00', who: 'Alex (sample)' }, { id: 'b', date: y, start: '10:00', end: '14:00', who: 'Sam (sample)' }, { id: 'c', date: y, start: '09:00', end: '13:00', who: 'Jordan (sample)' }];
    s.shifts.punches[site] = [{ id: 'p1', pid: id('Alex (sample)'), who: 'Alex (sample)', in: at(y, '10:00'), out: null, brk: 0 },
      { id: 'p2', pid: id('Sam (sample)'), who: 'Sam (sample)', in: at(y, '10:00'), out: at(y, '21:00'), brk: 0 }];
    SSApp.save(true); });
  await go('#/home'); await go('#/timesheets'); await page.locator('h2', { hasText: /^Clock-ins( this week|, week of)/ }).waitFor({ timeout: 8000 });
  t = await txt();
  // w15: an open clock-in from an earlier day is listed under "Check these" at the top (.clockcheck), whatever week shows
  const fl = await page.locator('main .clockcheck').innerText().catch(() => '');
  ok(/^Check these:/.test(fl) && /Alex( \(sample\))?: No clock-out/.test(fl), 'a missing clock-out is flagged (' + fl.replace(/\s+/g, ' ').slice(0, 120) + ')');
  // the other flags stay on that week's "Check these before payroll" card; yesterday may fall in last week on a Sunday
  if (!(await page.locator('.tsflags').count())) { await page.locator('button', { hasText: '‹ Last week' }).click(); await page.waitForTimeout(500); }
  const tsf = await page.locator('.tsflags').innerText().catch(() => '');
  ok(/Sam \(sample\): Long: 11 h, scheduled 4 h/.test(tsf), 'a punch much longer than the scheduled shift is flagged');
  ok(/Jordan \(sample\): Scheduled .*never clocked in/.test(tsf), 'a scheduled shift with no clock-in is flagged');
  ok(await page.locator('.item .chip.amber', { hasText: 'No clock-out' }).count() === 1, 'the punch itself carries the flag');
  const order = await page.evaluate(() => { const m = document.querySelector('main'), tb = m.querySelector('[aria-label=Timesheet]'), why = [...m.querySelectorAll('summary')].find(x => /Why Timesheets is here/.test(x.textContent));
    return { tb: !!tb, before: !why || !!(tb.compareDocumentPosition(why) & Node.DOCUMENT_POSITION_FOLLOWING) }; });
  ok(order.tb && order.before, 'the hours table comes before the "Why Timesheets is here" explanation');
  ok(await page.locator('details summary', { hasText: 'About these records' }).count() === 1, 'the record-keeping explanation is folded');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'timesheets-flags-phone.png'), fullPage: true });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
