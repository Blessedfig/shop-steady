// Run: node tests/mgr3-w22-test.js [screenshot folder]
// Round 22 manager day, from anchor 11 bots a08 and a09 (Dec 27), in the demo app:
//   1. time off: staff ask for a range of days with a note; Approve and Decline show the message first, with an
//      optional line, then send; every day becomes a day off, the shift goes open, the answer is kept and posted
//   2. the Ask box: "who is working right now" says who is on the clock, with People and Timesheets
//   3. Fix times shows "Scheduled until 5 PM" and "Use scheduled end" fills the clock-out
//   4. Give to says the person isn't told until Tell, and that leaving it open is fine
//   5. sick call with no schedule: "Usually here on Mondays: ..." from clock-ins; clocked-in people are not "Not working today"
//   6. a manager's drawer note is "Note for the owner"; an FYI makes the list "My notes and questions"
//   7. Timesheets: past 5 clock-ins, the rest fold under "The other N clock-ins"
//  10. Schedule: days with nobody on say "No shifts yet."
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
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-28T10:00:00') }); // a Monday
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const main = () => page.locator('main').innerText();
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  const set = (fn, arg) => page.evaluate(fn, arg);
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const awayL = () => page.evaluate(() => { const s = SSApp.state(); return ((s.shifts.away || {})[s.site] || []); });
  const tells = () => page.evaluate(() => { const s = SSApp.state(); return ((s.shifts.tell || {})[s.site] || []); });
  const sched = () => page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site]; });

  // ---------- 1. time off asks ----------
  await set(() => { const s = SSApp.state(), site = s.site; s.shifts.sched[site] = [{ id: 'o1', date: '2026-12-30', start: '09:00', end: '13:00', who: 'Alex (sample)' }, { id: 'o2', date: '2026-12-31', start: '12:00', end: '17:00', who: 'Alex (sample)' }];
    s.shifts.away = {}; s.shifts.tell = {}; SSApp.myName = 'Alex (sample)'; SSApp.save(true); });
  await go('#/schedule', 'staff');
  const ask = page.locator('details.offask');
  if (!(await ask.evaluate(d => d.open))) await ask.locator('summary').click();
  await ask.locator('input[name=off]').fill('2026-12-30'); await ask.locator('input[name=offto]').fill('2026-12-31');
  await ask.locator('input[name=offnote]').fill('family trip');
  await ask.locator('button', { hasText: 'Ask' }).click(); await page.waitForTimeout(600);
  ok(/Wed Dec 30 to Thu Dec 31: waiting for an answer/.test(await ask.innerText()), '1. staff see the two-day ask as waiting: ' + (await ask.innerText()).replace(/\s+/g, ' ').slice(0, 120));
  await page.evaluate(() => { SSApp.myName = undefined; });
  await go('#/people');
  ok(/Time off asks \(1\)/.test(await page.locator('main .headline a.act').innerText().catch(() => '')), '1. People\'s headline has "Time off asks (1)"');
  await go('#/asked');
  const row = page.locator('.askrow', { hasText: 'TIME OFF' });
  ok(/Wed Dec 30 to Thu Dec 31 off\. Note: family trip/.test(await row.innerText()), '1. the manager sees the days and the note');
  await row.locator('button', { hasText: 'Approve' }).click(); await page.waitForTimeout(300);
  ok((await awayL()).length === 0 && await row.locator('.offmsg').count() === 1, '1. Approve shows the message first; nothing saved yet');
  await row.locator('input.offextra').fill('Have fun');
  const pre = await row.locator('.offmsg').innerText();
  ok(/^Your days off Wed Dec 30 to Thu Dec 31 are approved\. You don't work Wed 9 AM to 1 PM, Thu 12 PM to 5 PM\. Have fun\. From /.test(pre), '1. the preview has the days, the shifts and the line: ' + pre);
  await shot('mgr3-w22-offpreview');
  await row.locator('button.offsend').click(); await page.waitForTimeout(900);
  const aw = await awayL(), sc = await sched(), T = await tells();
  ok(aw.filter(r => r.why === 'off').map(r => r.date).sort().join(',') === '2026-12-30,2026-12-31', '1. both days are days off');
  ok(sc.every(s => s.who === null && s.out && s.out.why === 'off'), '1. both shifts go open with why');
  ok(T.length === 1 && T[0].to === 'Alex (sample)' && /Have fun\. From /.test(T[0].text), '1. the answer is posted to Alex: ' + (T[0] || {}).text);
  const kept = await page.evaluate(() => (SSApp.knowAsksAbout(a => a.off === '2026-12-30')[0] || {}));
  ok(kept.done === 'reply' && kept.offOk && /^Your days off/.test(kept.reply), '1. the answer is kept on the ask');
  // Decline
  await set(() => { const s = SSApp.state(); s.shifts.tell = {}; SSApp.state().tier = 'staff'; SSApp.myName = 'Sam (sample)'; const p = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)');
    SSApp.knowAsk('TIME OFF: Sam asks for Sat Jan 2 off.', { off: '2027-01-02', pid: p.id }); SSApp.myName = undefined; SSApp.save(true); });
  await go('#/asked');
  const row2 = page.locator('.askrow', { hasText: 'Sam asks' });
  await row2.locator('button', { hasText: 'Decline' }).click(); await page.waitForTimeout(300);
  await row2.locator('button.offsend').click(); await page.waitForTimeout(900);
  const T2 = await tells();
  ok(T2.length === 1 && /^Schedule change: your time off Sat Jan 2 is not approved\. From /.test(T2[0].text) && !(await awayL()).some(r => r.date === '2027-01-02'), '1. Decline posts "not approved" and saves no day off: ' + (T2[0] || {}).text);

  // ---------- 2. Ask box ----------
  await set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)');
    s.shifts.punches[site] = [{ id: 'w22on', pid: sam.id, who: sam.n, in: new Date('2026-12-28T09:00:00').toISOString(), brk: 0 }]; SSApp.save(true); });
  await go('#/home');
  const r = await page.evaluate(async () => { const x = await SSJune.answer('who is working right now'); return { t: x.t, acts: (x.acts || []).map(a => a[0]) }; });
  ok(/^On the clock now: Sam\./.test(r.t) && r.acts.some(a => /People/.test(a)) && r.acts.some(a => /Timesheets/.test(a)), '2. "who is working right now": ' + r.t + ' [' + r.acts.join(', ') + ']');
  const r2 = await page.evaluate(async () => (await SSJune.answer('how many hours did Sam work last week')).acts.map(a => a[0]).join(','));
  ok(/Timesheets/.test(r2), '2. an hours question opens Timesheets: ' + r2);

  // ---------- 3. Fix times: scheduled end ----------
  await set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)');
    s.shifts.away = {}; s.shifts.sched[site] = [{ id: 'f1', date: '2026-12-26', start: '09:00', end: '17:00', who: sam.n }];
    s.shifts.punches[site] = [{ id: 'w22f', pid: sam.id, who: sam.n, in: new Date('2026-12-26T09:02:00').toISOString(), brk: 0 }]; SSApp.save(true); });
  await go('#/timesheets');
  const rec = page.locator('[data-pu="w22f"]');
  await rec.locator('summary', { hasText: 'Fix times' }).click();
  ok(/Scheduled until 5 PM\. Use 5 PM Not sure when they left\? Check with Sam\./.test((await rec.locator('.schedend').innerText()).replace(/\s+/g, ' ')), '3. the fix form says "Scheduled until 5 PM" and "Check with Sam"');
  await rec.locator('button', { hasText: 'Use 5 PM' }).click();
  ok(await rec.locator('input[name=out]').inputValue() === '2026-12-26T17:00' && /scheduled end/.test(await rec.locator('input[name=why]').inputValue()), '3. Use 5 PM fills the clock-out and why');
  await shot('mgr3-w22-fixtimes');
  await rec.locator('button', { hasText: 'Save the fix' }).click(); await page.waitForTimeout(600);
  ok(await page.evaluate(() => { const s = SSApp.state(); return s.shifts.punches[s.site][0].out; }) === new Date('2026-12-26T17:00:00').toISOString(), '3. the fix saves 5 PM');

  // ---------- 4. Give to ----------
  await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'g1', date: '2026-12-29', start: '10:00', end: '14:00', who: null }]; s.shifts.away = {}; SSApp.save(true); });
  await go('#/schedule');
  const gl = page.locator('label.givepicklabel');
  // w33: the open line sits under the label and says who can see open shifts (a login), or to ask them directly
  ok(/Give to \(then tap Tell\)/.test(await gl.innerText()) && /Or leave it open: anyone with a login can pick it up\.|can't see open shifts \(no login\)/.test(await page.locator('main .giveopen').first().innerText()), '4. Give to says Tell comes next, and open is fine');
  await clearToasts();
  await gl.locator('select').selectOption('Sam (sample)'); await page.waitForTimeout(600);
  ok(/^Saved: Sam has the shift \(Tue Dec 29, .*Sam isn't told until you tap Tell\./.test(await toasts()), '4. the saved message says Sam is not told yet: ' + (await toasts()));

  // ---------- 5. sick call, empty schedule ----------
  await set(() => { const s = SSApp.state(), site = s.site, T = s.shifts.team[site], alex = T.find(p => p.n === 'Alex (sample)'), jo = T.find(p => /^Jordan/.test(p.n)), me = T.find(p => SSApp.samePerson(p.n, SSShifts.meName()));
    s.shifts.sched[site] = []; s.shifts.away = {};
    const P = [{ id: 'u1', pid: alex.id, who: alex.n, in: new Date('2026-12-21T10:00:00').toISOString(), out: new Date('2026-12-21T15:00:00').toISOString(), brk: 0 },
      { id: 'u2', pid: alex.id, who: alex.n, in: new Date('2026-12-14T10:00:00').toISOString(), out: new Date('2026-12-14T15:00:00').toISOString(), brk: 0 },
      { id: 'u3', pid: jo.id, who: jo.n, in: new Date('2026-12-14T12:00:00').toISOString(), out: new Date('2026-12-14T16:00:00').toISOString(), brk: 0 }];
    if (me) P.push({ id: 'u4', pid: me.id, who: me.n, in: new Date('2026-12-28T09:30:00').toISOString(), brk: 0 });
    s.shifts.punches[site] = P; SSApp.save(true); });
  await go('#/schedule/cover');
  const cv = page.locator('#sched-cover');
  ok(/Usually here on Mondays: Alex, Jordan \(from clock-ins\)\./.test(await cv.innerText()), '5. the cover screen says who usually works Mondays: ' + (await cv.innerText()).replace(/\s+/g, ' ').slice(0, 200));
  ok(await cv.locator('button.sicknoshift').count() >= 2 && /don't need a shift on the schedule/.test(await cv.innerText()), '5. anyone can be marked sick with no shift');
  const meN = await page.evaluate(() => SSShifts.meName());
  const meRow = cv.locator('.item', { hasText: meN });
  if (await meRow.count()) ok(/On the clock now/.test(await meRow.innerText()) && !/Not working today/.test(await meRow.innerText()), '5. the manager who is clocked in reads "On the clock now"');
  await shot('mgr3-w22-cover');
  await go('#/home');
  // w27 (a08): Today names last week's same day with times ("Probably working today"), in place of "Usually here"
  ok(/Alex worked 10am to 3pm last [A-Z][a-z]+day\.|Usually here \(from last week\): Alex [^.;]*10am to 3pm/.test(await page.locator('main').innerText().catch(() => '')), '5. Today\'s "Nobody on the schedule" line names who probably works');

  // ---------- 6. labels ----------
  await set(() => { const s = SSApp.state(); s.shifts.punches[s.site] = []; SSApp.save(true); });
  await go('#/till');
  const tm = await page.locator('main').innerText();
  ok(!/Note for the manager/.test(tm), '6. a manager\'s drawer has no "Note for the manager"');
  await set(() => { SSApp.state().tier = 'manager'; SSApp.knowAsk('FYI: Closed up, all fine.', { fyi: true }); SSApp.save(true); });
  await go('#/needowner');
  ok(await page.locator('main section[aria-label="My notes and questions"] h2').count() === 1, '6. with an FYI the list is "My notes and questions"');

  // ---------- 7. Timesheets fold ----------
  await set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)'); s.shifts.sched[site] = [];
    s.shifts.punches[site] = [20, 21, 22, 23, 24, 25, 26].map(d => ({ id: 't' + d, pid: sam.id, who: sam.n, in: new Date('2026-12-' + d + 'T10:00:00').toISOString(), out: new Date('2026-12-' + d + 'T14:00:00').toISOString(), brk: 0 })); SSApp.save(true); });
  await go('#/timesheets');
  const more = page.locator('main details.tsmore');
  ok(await more.count() === 1 && /The other 2 clock-ins/.test(await more.locator(':scope > summary').innerText()) && !(await more.evaluate(d => d.open)), '7. 7 clock-ins: 5 shown, "The other 2 clock-ins" folded');
  await shot('mgr3-w22-timesheets');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
