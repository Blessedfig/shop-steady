// Run: node tests/sched2-w20-test.js [screenshot folder]
// Round 20 schedule and clock for managers, from anchor 9 bots a04, a05, a08, a09 (Dec 27), in the demo app:
//   1. Add a shift: Day's own Repeat box is ticked where you can see it; only ticked days are added; an untouched form
//      asks before it saves an open shift
//   2. after a save Day stays and Who is cleared ("Saved: Alex, Tue Dec 29 ...")
//   3. a manager's refused clock-in: "Log my start (…) now: the owner OKs it", never "a manager"; Timesheets takes a
//      start alone for yourself, waiting for the owner's OK; the owner's OK opens the clock-in
//   4. Sunday evening, nobody clocked in this week: Timesheets opens on last week and says so; no "No clock-ins" nag;
//      People says last week's hours
//   5. "Message the owner" among a manager's everyday buttons; Ask the app sends "leave a note for the owner" there
//   6. I need the owner on a manager's phone: no "Who are you?" or end time fields unless they apply
//   7. a shift later today is "Planned pay (not yet worked)", not spent (Money and Weekly)
//   8. Tell <name> has an optional line, sent with the note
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
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [], dialogs = []; let dismiss = false;
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => { dialogs.push(d.message()); return dismiss ? d.dismiss() : d.accept(); });
  await page.clock.install({ time: new Date('2026-12-28T10:00:00') }); // a Monday
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const main = () => page.locator('main').innerText();
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
  const set = (fn, arg) => page.evaluate(fn, arg);
  const sched = () => page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site]; });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;

  // ---------- 1. Repeat on: what's ticked is what's added ----------
  await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.tell = {}; SSApp.save(true); });
  await go('#/schedule');
  const f = page.locator('form', { has: page.locator('h2', { hasText: 'Add a shift' }) });
  const ticked = () => f.locator('input[name=rep]:checked').evaluateAll(l => l.map(x => x.value));
  ok((await ticked()).length === 0 && await f.locator('select[name=date]').count() === 0, 'the form opens with no day box ticked (w23), and no Day dropdown (' + (await ticked()).join(',') + ')');
  await pickDay(f, '2026-12-28');
  ok(JSON.stringify(await ticked()) === '["2026-12-28"]', 'changing Day moves the tick to Monday');
  await f.locator('select[name=who]').selectOption('Alex (sample)');
  await f.locator('input[name=rep][value="2026-12-30"]').check(); await f.locator('input[name=rep][value="2026-12-31"]').check();
  await f.locator('input[name=rep][value="2026-12-28"]').uncheck();
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(700);
  let L = (await sched()).filter(s => s.who === 'Alex (sample)').map(s => s.date).sort();
  ok(L.join(',') === '2026-12-30,2026-12-31', 'Day Monday unticked, Wed and Thu ticked: only Wed and Thu are added (' + L.join(',') + ')');
  // an untouched form: Who empty asks first
  await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; SSApp.save(true); });
  await go('#/home'); await page.evaluate(() => { sessionStorage.removeItem('ss-tellq'); location.reload(); }); // w25: an untold Tell is kept through a reload
  await page.waitForTimeout(500); await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 }); await page.evaluate(() => SSShifts.ensure());
  await go('#/schedule');
  dismiss = true; dialogs.length = 0;
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(600);
  ok(dialogs.length === 0 && /Tick a day for the shift first/.test(await toasts()) && (await sched()).length === 0, 'an untouched form adds nothing: "Tick a day" (w23: no day is ticked on its own)');
  dismiss = false;

  // ---------- 2. after a save: Day stays, Who is cleared ----------
  await page.evaluate(() => SSApp.setHelpLevel('new')); // p2: Show me around starts Who and times empty (Expert keeps them: expert-p2-test)
  await pickDay(f, '2026-12-29');
  await f.locator('input[name=start]').fill('10:00'); await f.locator('input[name=end]').fill('14:00');
  await f.locator('select[name=who]').selectOption('Alex (sample)');
  dialogs.length = 0;
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(700);
  ok((await sched()).length === 1 && dialogs.length === 0, 'Alex Tue 10 to 2 is saved, with no question');
  // fixw37 (anchor 25, a09): Who is empty again (the day boxes still clear, so a second tap adds nothing)
  ok(JSON.stringify(await ticked()) === '[]' && await f.locator('select[name=who]').inputValue() === '', 'after the save the day boxes clear (w23) and Who is empty (fixw37)');
  ok(/Saved: Alex, Tue Dec 29, 10am to 2pm\. Tick the days and type the times for the next one\./.test(await f.innerText()), 'the form says "Saved: Alex, Tue Dec 29, 10am to 2pm. Tick the days and type the times for the next one."');
  await shot('sched2-saved');
  dismiss = true; dialogs.length = 0;
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(600);
  ok((await sched()).length === 1 && dialogs.length === 0, 'a second tap saves nothing (no day ticked) instead of another Alex shift');
  dismiss = false;

  await page.evaluate(() => SSApp.setHelpLevel('expert'));
  // ---------- 8. Tell has an optional line ----------
  await go('#/schedule');
  const tue = page.locator('.grid.g3 > .card').filter({ has: page.locator('h3', { hasText: /^Tue Dec 29/ }) });
  await tue.locator('button.outoff').click(); await page.waitForTimeout(700);
  const tc = page.locator('main .tellcard');
  ok(await tc.locator('input.tellextra').count() === 1 && await tc.locator('button.tellbtn', { hasText: 'Tell Alex' }).count() === 1, 'Tell Alex has a line box next to it');
  await tc.locator('input.tellextra').fill('Sure, enjoy!');
  await tc.locator('button.tellbtn', { hasText: 'Tell Alex' }).click(); await page.waitForTimeout(600);
  const note = await page.evaluate(() => { const s = SSApp.state(); return (((s.shifts.tell || {})[s.site] || [])[0] || {}).text || ''; });
  ok(/^Approved: you're off Tue Dec 29 \(10 AM to 2 PM\)\. Sure, enjoy! From .+\.$/.test(note) && !/sick|health/i.test(note), 'the note carries the line: ' + note);

  // ---------- 3. a manager's refused clock-in ----------
  await set(() => { const s = SSApp.state(); s.shifts.punches[s.site] = []; s.shifts.pendOK = {}; SSApp.state().tier = 'manager'; SSApp.save(true);
    SSApp.clockLive = true; window.__drop = true;
    SSApp.sync.flush = async () => { await new Promise(r => setTimeout(r, 400)); if (window.__drop){ const L = s.shifts.punches[s.site]; const i = L.findIndex(p => !p.out); if (i >= 0) L.splice(i, 1); } return 0; };
    SSApp.sync.onServer = () => true; });
  await go('#/clock');
  const err = await page.evaluate(() => SSApp.clockInNow());
  await page.waitForTimeout(1600);
  const box = page.locator('main .inrefused').first();
  const bt = await box.innerText().catch(() => '');
  ok(!err && /NOT saved/.test(bt), 'the manager\'s clock-in is turned down (red note on the clock card)');
  ok(/Log my start \(\d{1,2}:\d\d [AP]M\) now: the owner OKs it/.test(bt) && !/a manager/i.test(bt), 'the button is "Log my start (…) now: the owner OKs it", with no "a manager" anywhere: ' + bt.replace(/\s+/g, ' ').slice(0, 220));
  await shot('sched2-refused');
  await box.locator('button.inrefsend').click(); await page.waitForTimeout(500);
  const fixQ = await page.evaluate(() => (SSApp.knowMine().find(a => /^TIME FIX: The app did not save my clock-in/.test(a.q)) || {}).q || '');
  ok(/I started at \d{1,2}:\d\d [AP]M\. Please add my start time\.$/.test(fixQ), 'it sends the same TIME FIX as staff, to the owner: ' + fixQ);
  await page.evaluate(() => { window.__drop = false; });
  // Timesheets: a start alone for yourself
  await go('#/timesheets');
  const card = page.locator('main details.addmissedcard'); await card.locator('summary').click();
  const meId = await page.evaluate(() => { const s = SSApp.state(), n = SSShifts.meName(); return (s.shifts.team[s.site].find(p => p.n === n) || {}).id; });
  ok(!!meId, 'the demo manager has a clock card');
  await card.locator('select[name=who]').selectOption(meId);
  await card.locator('input[name=in]').fill('09:48');
  await card.locator('input[name=why]').fill('Phone clock was off; clock-in turned down');
  await card.locator('button[type=submit]').click(); await page.waitForTimeout(600);
  const ask = await page.evaluate(() => { const s = SSApp.state(); return ((s.shifts.pendOK || {})[s.site] || []).find(o => o.kind === 'add'); });
  ok(ask && ask.out === null && !ask.done && /9:48 AM/.test(await toasts()) && /waits for the owner's OK/.test(await toasts()), 'a start with no stop time goes to the owner, waiting for an OK (' + (await toasts()).slice(-140) + ')');
  ok(/Waiting for the owner's OK/.test(await main()), 'Timesheets shows it as waiting for the owner\'s OK');
  // someone else still needs a stop time
  // fixw30: a redraw of Timesheets keeps an open section open (it used to fold it by accident)
  if (!(await card.evaluate(d => d.open))) await card.locator('summary').click();
  const other = await page.evaluate(() => { const s = SSApp.state(); return s.shifts.team[s.site].find(p => p.n === 'Sam (sample)').id; });
  await page.locator('main details.addmissedcard select[name=who]').selectOption(other);
  await page.locator('main details.addmissedcard input[name=in]').fill('09:00');
  await page.locator('main details.addmissedcard input[name=why]').fill('forgot');
  await page.locator('main details.addmissedcard button[type=submit]').click(); await page.waitForTimeout(500);
  ok(/Pick the stop time\./.test(await toasts()) && !(await page.evaluate(() => { const s = SSApp.state(); return s.shifts.punches[s.site].some(p => p.who === 'Sam (sample)'); })), 'for someone else the stop time is still needed');
  // the owner OKs: the clock-in opens
  await go('#/timesheets', 'owner');
  await page.locator('main .okcard .okrow', { hasText: 'no clock-out' }).locator('button', { hasText: 'OK it' }).click(); await page.waitForTimeout(500);
  const open = await page.evaluate(id => { const s = SSApp.state(); return s.shifts.punches[s.site].filter(p => p.pid === id && !p.out).length; }, meId);
  ok(open === 1, 'the owner\'s OK opens the manager\'s clock-in (9:48 AM, no stop yet)');

  // ---------- 6. I need the owner on a manager's own phone ----------
  await go('#/needowner', 'manager');
  await page.locator('main textarea').fill('FYI no action needed: posted next week.');
  await page.locator('main textarea').dispatchEvent('input'); await page.waitForTimeout(200);
  ok(!(await page.locator('main .whofix').isVisible()) && !(await page.locator('main .endfix').isVisible()) && !(await page.locator('main .startfix').isVisible()), 'a plain note: no "Who are you?", start or end time fields');
  await page.locator('main textarea').fill(''); await page.locator('main details.mgrown summary').click(); await page.locator('main .dayfixlink').click(); // w23: a manager's own time is folded under the note await page.waitForTimeout(200);
  ok(await page.locator('main .endfix').isVisible() && !(await page.locator('main .whofix').isVisible()), '"My time is wrong today": the end time shows, "Who are you?" does not (own phone)');
  await shot('sched2-needowner');

  // ---------- 5. Message the owner on a manager's Today; Ask sends notes there ----------
  await go('#/home', 'manager');
  const daily = () => page.locator('main section.areagroup[aria-label="Every day"]').innerText().catch(() => '');
  ok(/Message the owner/.test(await daily()) && await page.locator('main section.areagroup[aria-label="Every day"] a[href="#/needowner"]').count() === 1, 'a manager\'s Every day has "Message the owner"');
  if (OUT) await page.locator('main section.areagroup[aria-label="Every day"]').screenshot({ path: path.join(OUT, 'sched2-today.png') });
  await go('#/home', 'owner');
  ok(!/Message the owner/.test(await daily()), 'not for the owner');
  const asks = await page.evaluate(() => ['leave a note for the owner', 'can I leave a note for the owner?', 'how do I tell the owner something', 'send a message to the boss'].map(q => { const l = SSApp.askLocal(q); return l && !l.maybe ? l.href : 'none'; }));
  ok(asks.every(x => x === '#/needowner'), 'Ask: notes and messages for the owner open I need the owner (' + asks.join(', ') + ')');
  ok(await page.evaluate(() => { const l = SSApp.askLocal('customer wants a refund, tell the owner'); return l && l.href === '#/away/refund'; }), 'a refund question still gets the refund answer');

  // ---------- 7. planned pay is not spent ----------
  await page.clock.setSystemTime(new Date('2026-12-28T07:30:00'));
  await set(() => { const s = SSApp.state(), T = SSApp.isoDay(new Date()); s.shifts.punches[s.site] = []; s.shifts.pendOK = {};
    s.shifts.sched[s.site] = [{ id: 'pl1', date: T, start: '10:00', end: '18:00', who: 'Alex (sample)' }]; SSApp.save(true); });
  const ld = await page.evaluate(() => { const T = SSApp.isoDay(new Date()), x = SSApp.laborDetail(T, T); return { cost: x.cost, plan: x.plan }; });
  ok(ld.cost === 0 && ld.plan > 0, 'at 7:30 AM a 10 to 6 shift is planned pay, not spent (cost ' + ld.cost + ', planned ' + Math.round(ld.plan) + ')');
  await go('#/money', 'owner'); await page.waitForTimeout(1500);
  const mc = await page.locator('main .thismonth').innerText().catch(() => '');
  ok(/Planned pay \(not yet worked\): \$\d/.test(mc) && /Not in Spent yet/.test(mc), 'Money says "Planned pay (not yet worked)" (' + (mc.match(/Planned pay[^\n]*/) || [''])[0] + ')');
  await shot('sched2-money');
  const wkL = await page.evaluate(async () => { const l = await (async () => { const sh = window.SSShifts; return sh ? SSApp.laborDetail(SSApp.addDays(SSApp.isoDay(new Date()), -1), SSApp.isoDay(new Date())) : null; })(); return l; });
  ok(wkL && wkL.cost === 0, 'Sunday plus Monday morning: still nothing spent');
  await page.clock.setSystemTime(new Date('2026-12-28T18:30:00'));
  const ld2 = await page.evaluate(() => { const T = SSApp.isoDay(new Date()), x = SSApp.laborDetail(T, T); return { cost: x.cost, plan: x.plan, est: x.est }; });
  ok(ld2.cost > 0 && ld2.plan === 0 && ld2.est > 0, 'once the shift has ended (6:30 PM), the schedule estimate counts as before, nothing planned');
  await page.clock.setSystemTime(new Date('2026-12-28T07:30:00'));
  await go('#/week/2026-12-27', 'owner'); await page.waitForTimeout(1500);
  const wt = await main();
  ok(/Labor \(0 h\)\s+\$0\.00/.test(wt) && /Planned pay \(not yet worked\)\s+\$\d[\d.,]*\s+\$[\d.,]+ pay \+ about \$[\d.,]+ employer taxes \(estimate\)\s+shifts still to come; not in Labor or Left over/.test(wt), 'Weekly this week: Labor $0.00 and a "Planned pay (not yet worked)" row of its own (' + (wt.match(/Planned pay[^\n]*\n?[^\n]*/) || [''])[0].replace(/\s+/g, ' ') + ')');

  // ---------- 4. Sunday evening ----------
  await page.clock.setSystemTime(new Date('2027-01-03T19:00:00')); // a Sunday
  await set(() => { const s = SSApp.state(), id = n => s.shifts.team[s.site].find(p => p.n === n).id, at = x => new Date(x).toISOString();
    s.shifts.sched[s.site] = [];
    s.shifts.punches[s.site] = [{ id: 'k1', pid: id('Alex (sample)'), who: 'Alex (sample)', in: at('2026-12-30T10:00:00'), out: at('2026-12-30T16:00:00'), brk: 0 },
      { id: 'k2', pid: id('Sam (sample)'), who: 'Sam (sample)', in: at('2027-01-02T09:00:00'), out: at('2027-01-02T13:30:00'), brk: 0 }]; SSApp.save(true); });
  await go('#/timesheets');
  let t = await main();
  ok(/Week of Dec 27, 2026/.test(t) && /Week started today; showing last week\./.test(t), 'Timesheets opens on last week: "Week started today; showing last week."');
  ok(!/No clock-ins this week/.test(t), 'no "No clock-ins this week" nag');
  ok(/Alex \(sample\)[^$]{0,30}\s6 h/.test(t), 'last week\'s hours show (Alex 6 h)');
  await shot('sched2-sunday');
  await page.locator('main button', { hasText: 'Back to this week' }).click(); await page.waitForTimeout(500);
  t = await main();
  ok(/This week, /.test(t) && !/No clock-ins this week/.test(t), 'Back to this week stays on this week, and the first day has no nag');
  await go('#/people');
  t = await main();
  ok(/Week started today\. Last week: 10\.5 hours\./.test(t), 'People: "Week started today. Last week: 10.5 hours."');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
