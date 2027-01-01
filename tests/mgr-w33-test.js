// Run: node tests/mgr-w33-test.js [screenshot folder]
// Round 33 manager day, from anchor 21 bots a06, a08 and a09 (Mon Dec 28), in the demo app:
//   1. A "just so you know" note with a "?" asks first: Ask for an answer / Send as FYI
//   2. Every Tell button shows the exact message first (toast, Tell card, the shift row)
//   3. An open shift when nobody free has a login: "Sam can't see open shifts (no login): ask Sam directly?" + Copy
//   4. Notes are filed under the week they are about (not the same notes on every week)
//   5. Short notice only under 7 days, once per week of shifts, no lecture; the timing line on Schedule is in "?"
//   6. Manager Today: the ask box and "Need a decision?" near the top; What I can do › Returns shows the limits table
//   7. Team one-tap switches (Photo proof, Under 16, 16 or 17) have Undo
//   8. No ".." in the read-out answer; Weekly "week of Dec 20" keeps its capital; an unplanned worked day names who clocked in
//   9. Ask "who is working today and how much have we sold": today's schedule and a sales line (staff still get no names)
//  10. People shows who is scheduled today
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
  await page.clock.install({ time: new Date('2026-12-28T13:00:00') }); // a Monday, 1 PM
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const set = (fn, arg) => page.evaluate(fn, arg);
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const reset = () => set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.tell = {}; s.shifts.log = {}; s.shifts.tellWk = {}; s.shifts.punches[s.site] = [];
    if (s.pay && s.pay.people) Object.values(s.pay.people).forEach(p => { delete p.email; }); sessionStorage.removeItem('ss-tellq'); SSApp.save(true); });
  const dayCard = d => page.locator('main .grid.g3 > .card[data-day="' + d + '"]');

  // ---------- 1. FYI with a question ----------
  await step('1', async () => {
    await go('#/needowner', 'manager');
    const box = page.locator('main textarea').first();
    await box.fill('Kayla is off Sat Jan 9. Can you cover or should I ask Sam?');
    await page.locator('main input.fyibox').check();
    const n0 = await page.evaluate(() => SSApp.knowMine().length);
    await page.locator('main button', { hasText: 'Send to the owner' }).click(); await page.waitForTimeout(300);
    const ask = page.locator('main .fyask');
    ok(await ask.isVisible() && /This has a question: want an answer\?/.test(await ask.innerText()), '1. a FYI note with "?" asks first: "This has a question: want an answer?"');
    ok(await page.evaluate(() => SSApp.knowMine().length) === n0, '1. nothing is sent before the answer');
    await shot('mgr-w33-fyiask');
    await ask.locator('button', { hasText: 'Ask for an answer' }).click(); await page.waitForTimeout(500);
    const a = await page.evaluate(() => SSApp.knowMine().find(x => /Can you cover/.test(x.q)));
    ok(a && !a.fyi && !/^FYI/.test(a.q), '1. "Ask for an answer" sends it as a question (no FYI)');
    await go('#/needowner', 'manager');
    await page.locator('main textarea').first().fill('Fixed the clock-out. Sam was fine with it?');
    await page.locator('main input.fyibox').check();
    await page.locator('main button', { hasText: 'Send to the owner' }).click(); await page.waitForTimeout(300);
    await page.locator('main .fyask button', { hasText: 'Send as FYI' }).click(); await page.waitForTimeout(500);
    const f = await page.evaluate(() => SSApp.knowMine().find(x => /Fixed the clock-out/.test(x.q)));
    ok(f && f.fyi, '1. "Send as FYI" sends it as a note');
    await go('#/needowner', 'manager');
    await page.locator('main textarea').first().fill('Closed up fine tonight.');
    await page.locator('main input.fyibox').check();
    await page.locator('main button', { hasText: 'Send to the owner' }).click(); await page.waitForTimeout(500);
    ok(await page.evaluate(() => !!SSApp.knowMine().find(x => /Closed up fine/.test(x.q) && x.fyi)), '1. no "?": sent as FYI at once');
  });

  // ---------- 2 + 3. Tell shows the words; open shift with no login ----------
  await step('2', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w33a', date: '2027-01-02', start: '10:00', end: '16:00', who: 'Alex (sample)' }]; SSApp.save(true); });
    await go('#/schedule');
    await clearToasts();
    await page.locator('main .grid.g3 > .card[data-day="2027-01-02"] button.outoff').click(); await page.waitForTimeout(700);
    const t = (await toasts()).replace(/\s+/g, ' ');
    ok(/Alex will get: "Approved: you're off Sat Jan 2 \(10 AM to 4 PM\)\./.test(t), '2. the time-off toast shows the message before Tell: ' + t.slice(0, 160));
    const pv = page.locator('main .tellcard .tellprev').first();
    ok(/^Alex gets: .?Approved: you're off Sat Jan 2/.test(await pv.innerText()), '2. the Tell card shows the message above the Tell button');
    await page.locator('main .tellcard input.tellextra').first().fill('Enjoy!'); await page.waitForTimeout(200);
    ok(/Enjoy!/.test(await pv.innerText()), '2. a typed line shows in the message at once');
    const row = dayCard('2027-01-02');
    ok(/Approved: you're off/.test(await row.locator('q.tellq').first().innerText().catch(() => '')) && await row.locator('button.shifttell').count() === 1, '2. the shift row shows the words next to its Tell');
    // 3: the open shift
    const oa = row.locator('.openask');
    ok(await oa.count() === 1 && /can't see open shifts \(no login\): ask .+ directly\?/.test(await oa.innerText()) && /Can you work Sat Jan 2, 10 AM to 4 PM\?/.test(await oa.innerText()), '3. nobody free has a login: ask directly, with the words: ' + (await oa.innerText().catch(() => '')).slice(0, 160));
    ok(await oa.locator('button.openaskcopy').count() === 1, '3. a Copy the message button');
    ok(!/anyone can pick it up/.test(await row.innerText()), '3. no "anyone can pick it up"');
    await shot('mgr-w33-tellprev');
    await set(() => { const s = SSApp.state(); Object.keys(s.pay.people).forEach(k => { s.pay.people[k].email = 'x' + k + '@example.com'; }); SSApp.save(true); });
    await go('#/schedule');
    ok(/Or leave it open: anyone with a login can pick it up\./.test(await dayCard('2027-01-02').innerText()), '3. with logins: "anyone with a login can pick it up"');
  });

  // ---------- 4. Notes filed by week ----------
  await step('4', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), at = new Date().toISOString();
      s.shifts.tell[s.site] = [{ id: 'n1', to: 'Alex (sample)', text: 'Schedule change: you work Wed Dec 30.', at, days: ['2026-12-30'] },
        { id: 'n2', to: 'Sam (sample)', text: 'Schedule change: you work Tue Jan 5.', at, days: ['2027-01-05'] },
        { id: 'n3', to: 'Sam (sample)', text: 'Schedule change: your shifts for the week of Jan 3: Mon.', at, days: ['2027-01-04'], wk: '2027-01-03' },
        { id: 'n4', to: 'Alex (sample)', text: 'Approved: a note with no shift day.', at }]; SSApp.save(true); });
    await go('#/schedule');
    const sum = () => page.locator('main .tellsent summary').innerText().catch(() => '');
    ok(/Notes for this week \(2\)/.test(await sum()), '4. week of Dec 27: its own 2 notes (' + await sum() + ')');
    await page.locator('main button[aria-label="Next week"]').click(); await page.waitForTimeout(600);
    ok(/Notes for this week \(2\)/.test(await sum()), '4. week of Jan 3: its own 2 notes, not the same ones (' + await sum() + ')');
    await page.locator('main .tellsent').evaluate(d => { d.open = true; });
    const tx = await page.locator('main .tellsent').innerText();
    ok(/Tue Jan 5/.test(tx) && !/Wed Dec 30/.test(tx) && !/no shift day/.test(tx), '4. the Jan 3 week shows only notes about it');
  });

  // ---------- 5. Short notice, timing line ----------
  await step('5', async () => {
    await reset();
    await set(() => Object.keys(localStorage).filter(k => /^ss-noticeseen/.test(k)).forEach(k => localStorage.removeItem(k)));
    await go('#/home'); await go('#/schedule'); // back on this week
    const f = page.locator('form', { has: page.locator('h2', { hasText: 'Add a shift' }) });
    const add = async (d, who) => { await dayCard(d).locator('button.addonday').click(); await page.waitForTimeout(300);
      await f.locator('input[name=start]').fill('10:00'); await f.locator('input[name=end]').fill('14:00');
      await f.locator('select[name=who]').selectOption(who); await clearToasts();
      await f.locator('button[type=submit]').click(); await page.waitForTimeout(800); return (await toasts()).replace(/\s+/g, ' '); };
    // eleven days ahead: no notice line (two weeks' notice is no longer asked)
    await page.locator('main button[aria-label="Next week"]').click(); await page.waitForTimeout(500);
    let t = await add('2027-01-08', 'Sam (sample)');
    ok(/^Saved: Sam/.test(t) && !/notice/.test(t), '5. 11 days ahead: no notice line (' + t.slice(0, 100) + ')');
    await page.locator('main button[aria-label="Last week"]').click(); await page.waitForTimeout(500);
    t = await add('2026-12-30', 'Sam (sample)');
    ok(/Only 2 days' notice\. Check it works for Sam\./.test(t) && !/two weeks/.test(t), '5. 2 days ahead: "Only 2 days\' notice. Check it works for Sam." and no lecture (' + t.slice(0, 120) + ')');
    t = await add('2026-12-31', 'Alex (sample)');
    ok(!/notice/.test(t), '5. said once for this week of shifts');
    ok(!/Good practice is to post the schedule/.test(await page.locator('main').innerText()), '5. no "post the schedule two weeks ahead" paragraph');
    const tm = await page.evaluate(() => { const was = SSApp.demo; SSApp.demo = false; Object.keys(localStorage).filter(k => k.startsWith('ss-timingseen')).forEach(k => localStorage.removeItem(k));
      const d = document.createElement('div'); SSApp.timing.decorate(d, 'schedule'); const line = SSApp.timing.helpLine('schedule'); SSApp.demo = was;
      return [d.querySelectorAll('.timingnote').length, line ? line.textContent : '']; });
    ok(tm[0] === 0 && /This screen also times how long the task takes/.test(tm[1]), '5. the timing line is not on Schedule; it is in "?" (' + JSON.stringify(tm) + ')');
  });

  // ---------- 6. Manager Today; Returns limits ----------
  await step('6', async () => {
    await go('#/home', 'manager');
    const pos = await page.evaluate(() => { const y = s => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top + scrollY : -1; };
      return { ask: y('main form.askline'), dec: y('main .decideline'), every: y('main section.areagroup[aria-label="Every day"]'), clock: y('main .clockcard, main .myclock') }; });
    ok(pos.ask > 0 && pos.dec > pos.ask && pos.dec < pos.every, '6. the ask box, then "Need a decision?", near the top of the manager\'s Today (' + JSON.stringify(pos) + ')');
    ok(/A refund or a discount\? Need a decision\? ›/.test(await page.locator('main .decideline').innerText()), '6. the line names refunds and discounts');
    await shot('mgr-w33-today');
    await go('#/home', 'owner');
    ok(await page.locator('main .decideline').count() === 0, '6. not on the owner\'s Today');
    await go('#/skills', 'manager');
    const ret = page.locator('main details.skill', { hasText: 'Returns and exchanges' }).first();
    await ret.evaluate(d => { d.open = true; });
    ok(await ret.locator('table.limtable').count() === 1 && /A clerk/.test(await ret.locator('table.limtable').innerText()) && /You \(manager\)/.test(await ret.locator('table.limtable').innerText()), '6. What I can do › Returns shows the limits table');
    ok(await ret.locator('a[href="#/away/refund"]').count() === 1, '6. with the refund answer one tap away');
  });

  // ---------- 7. Team switches have Undo ----------
  await step('7', async () => {
    await go('#/team', 'manager');
    const was = await page.evaluate(() => { const s = SSApp.state(); return !!s.shifts.team[s.site].find(p => p.n === 'Sam (sample)').photoProof; });
    await clearToasts();
    await page.locator('main button[aria-label="Photo proof: Sam"]').click(); await page.waitForTimeout(500);
    const t = await toasts();
    ok(/Photo proof is (on|off) for Sam/.test(t) && await page.locator('#toasttray button', { hasText: 'Undo' }).count() === 1, '7. Photo proof toast has Undo: ' + t.slice(0, 80));
    await page.locator('#toasttray button', { hasText: 'Undo' }).click(); await page.waitForTimeout(500);
    ok(await page.evaluate(() => { const s = SSApp.state(); return !!s.shifts.team[s.site].find(p => p.n === 'Sam (sample)').photoProof; }) === was, '7. Undo puts Photo proof back');
    await clearToasts();
    await page.locator('main button[aria-label="16 or 17: Sam"]').click(); await page.waitForTimeout(500);
    ok(await page.locator('#toasttray button', { hasText: 'Undo' }).count() === 1, '7. 16 or 17 has Undo too');
    await page.locator('#toasttray button', { hasText: 'Undo' }).click(); await page.waitForTimeout(500);
    ok(await page.evaluate(() => { const s = SSApp.state(); return s.shifts.team[s.site].find(p => p.n === 'Sam (sample)').band; }) !== '16-17', '7. Undo takes back 16 or 17');
  });

  // ---------- 8. "..", Weekly capital, unplanned worked day ----------
  await step('8', async () => {
    await go('#/handbook', 'manager');
    await page.locator('button.junefab').click(); await page.waitForTimeout(400);
    const inp = page.locator('.junesheet input[type=text], .junesheet textarea').first();
    await inp.fill('A clerk wants to do a return bigger than her limit. What is the limit and can I approve it?'); await inp.press('Enter'); await page.waitForTimeout(1500);
    const said = (await page.locator('.junesheet').innerText()).replace(/\.\.\./g, '');
    ok(!/\.\./.test(said), '8. no ".." in the answer read-out');
    await page.keyboard.press('Escape');
    await go('#/weekly', 'owner');
    const wk = await page.locator('main').innerText();
    ok(!/week of (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec) /.test(wk), '8. Weekly: "week of Dec 20", not "dec 20"');
    await reset();
    await set(() => { const s = SSApp.state(), sam = s.shifts.team[s.site].find(p => p.n === 'Sam (sample)');
      s.shifts.punches[s.site] = [{ id: 'w33p', pid: sam.id, who: sam.n, in: new Date('2026-12-27T10:00:00').toISOString(), out: new Date('2026-12-27T15:00:00').toISOString(), brk: 0 }]; SSApp.save(true); });
    await go('#/schedule', 'manager');
    ok(/No shifts planned · Sam clocked in/.test(await dayCard('2026-12-27').innerText()), '8. Sun Dec 27: "No shifts planned · Sam clocked in"');
    ok(/^No shifts/.test(await dayCard('2026-12-29').locator('.emptyline').innerText()) && !/clocked in/.test(await dayCard('2026-12-29').innerText()), '8. a day nobody worked: "No shifts"');
  });

  // ---------- 9 + 10. Who is working today ----------
  await step('9', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w33t', date: '2026-12-28', start: '09:00', end: '17:00', who: 'Alex (sample)' }]; SSApp.save(true); });
    await go('#/home', 'manager');
    const r = await page.evaluate(async () => (await SSJune.answer('who is working today and how much have we sold')).t);
    ok(/Scheduled today: Alex 9(:00)? ?(AM|am)? to 5/.test(r), '9. names today\'s schedule: ' + r.replace(/\n/g, ' / '));
    ok(/Sales today: |Sales so far today: /.test(r), '9. answers the sales part too');
    const r2 = await page.evaluate(async () => (await SSJune.answer('who is working today')).t);
    ok(/Scheduled today: Alex/.test(r2) && !/Sales/.test(r2), '9. without a sales word, no sales line');
    await page.evaluate(() => { SSApp.state().tier = 'staff'; });
    const r3 = await page.evaluate(async () => (await SSJune.answer('who is working today and how much have we sold')).t);
    // pass 13 (p29): staff see who is working today by name (Today's team), still no hours, clock times or sales
    ok(!/on the clock| h |Sales/.test(r3) && !/\d(:\d\d)? ?(AM|am|PM|pm)/.test(r3), '9. staff: no hours, times or sales (' + r3 + ')');
    await go('#/people', 'manager');
    ok(/Working today: Alex/.test(await page.locator('main .workingline').innerText().catch(() => '')), '10. People shows who is scheduled today');
    await shot('mgr-w33-people');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
