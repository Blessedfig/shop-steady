// Run: node tests/mgr6-w25-test.js [screenshot folder]
// Round 25 manager day, from anchor 14 bots a05, a06, a08 and a09 (Sun Dec 27), in the demo app:
//   1. Schedule: "+ Add shift" on a day ticks that day in Add a shift and goes there; Who stays after a save
//   2. the week says "Week of Dec 27 (starts today)" with the days under it
//   3. Today: "Nobody on the schedule today" says who clocked in today; the offer uses today's clock-ins too
//   4. "Start this week from last week's clock-ins" lists the shifts first: Add or Cancel
//   5. a cover's "Tell Sam" (and its typed line) stays after a reload; "Not told yet" by the shift until sent
//   6. Notes "Shift log update" reaches Note for next shift; Ask "note for next shift" opens it
//   7. the back link goes to the tab you came from (Money > Drawer counts says "← Money")
//   8. drawer review: the date once; "Mark reviewed" starts with the counter's note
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
  await page.clock.install({ time: new Date('2026-12-27T09:00:00') }); // a Sunday
  const boot = async () => {
    await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
    await page.evaluate(() => SSShifts.ensure());
    await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await boot();
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const set = (fn, arg) => page.evaluate(fn, arg);
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const sched = () => page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site]; });
  const reset = () => set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.tell = {}; s.shifts.log = {}; s.shifts.tellWk = {}; s.shifts.punches[s.site] = []; sessionStorage.removeItem('ss-tellq'); SSApp.save(true); });

  // ---------- 1 + 2. "+ Add shift" on a day; the week label ----------
  await reset();
  await page.evaluate(() => SSApp.setHelpLevel('new')); // p2: Show me around starts Who and times empty (Expert keeps them: expert-p2-test)
  await go('#/schedule');
  const nav = await page.locator('main .weeknav').innerText();
  ok(/Week of Dec 27 \(starts today\)/.test(nav) && /Sun Dec 27 to Sat Jan 2/.test(nav), '2. the week says it starts today, with its days: ' + nav.replace(/\s+/g, ' '));
  const tue = page.locator('.grid.g3 > .card').filter({ has: page.locator('h3', { hasText: /^Tue Dec 29/ }) });
  ok(await page.locator('main button.addonday').count() === 7, '1. each day from today has "+ Add shift"');
  await tue.locator('button.addonday').click(); await page.waitForTimeout(400);
  const f = page.locator('form', { has: page.locator('h2', { hasText: 'Add a shift' }) });
  ok(await f.locator('input[name=rep][value="2026-12-29"]').isChecked(), '1. Tuesday is ticked in Add a shift');
  ok(await page.evaluate(() => document.activeElement && document.activeElement.name === 'start'), '1. Start has the focus');
  const top = await f.evaluate(el => el.getBoundingClientRect().top);
  ok(top >= -2 && top < 700, '1. the form is in view (top at ' + Math.round(top) + ')'); // w27: it opens under the day
  ok(/Days: Tue/.test(await f.locator('.daysline').innerText()), '1. the days line says Tue');
  await f.locator('input[name=start]').fill('10:00'); await f.locator('input[name=end]').fill('14:00');
  await f.locator('select[name=who]').selectOption('Alex (sample)'); await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
  ok((await sched()).length === 1, '1. the shift is saved');
  ok(await f.locator('select[name=who]').inputValue() === '' && await f.locator('input[name=rep]:checked').count() === 0, '1. Who is empty again (fixw37); the days clear');
  await page.locator('.grid.g3 > .card').filter({ has: page.locator('h3', { hasText: /^Wed Dec 30/ }) }).locator('button.addonday').click(); await page.waitForTimeout(300);
  // anchor 22 (a09): times are empty after a save (old times were saved by mistake); "Same times again" is one tap
  ok(/^Same again \(Alex, 10am to 2pm\)$/.test(await f.locator('button.sameagain').innerText()), '1. "Same again (Alex, 10am to 2pm)" names the person too');
  await f.locator('button.sameagain').click();
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
  const s1 = (await sched()).find(s => s.date === '2026-12-30') || {};
  ok(s1.who === 'Alex (sample)' && s1.start === '10:00' && s1.end === '14:00', '1. a second day for Alex is three taps (day, Same times again, Save)');
  await shot('mgr6-w25-addonday');
  await page.evaluate(() => SSApp.setHelpLevel('expert'));

  // ---------- 5. Tell after a cover stays; "Not told yet" ----------
  await reset();
  await go('#/schedule/cover');
  const cv = page.locator('#sched-cover');
  await cv.locator('button.sicknoshift', { hasText: 'Alex' }).click(); await page.waitForTimeout(700);
  await page.locator('#sched-cover button', { hasText: 'Add Sam to cover' }).click(); await page.waitForTimeout(800);
  await go('#/schedule');
  const tc = page.locator('main .tellcard');
  ok(await tc.locator('button.tellbtn', { hasText: 'Tell Sam' }).count() === 1, '5. Tell Sam is offered');
  await tc.locator('input.tellextra[aria-label^="Add a line for Sam"]').fill('Thanks for coming in');
  const samItem = () => page.locator('main .grid.g3 .item', { has: page.locator('b', { hasText: 'Sam (sample)' }) }).first();
  ok(await samItem().locator('.nottold').count() === 1, '5. the cover shift says "Not told yet"');
  await page.reload(); await boot(); await go('#/schedule');
  ok(await tc.locator('button.tellbtn', { hasText: 'Tell Sam' }).count() === 1 && await tc.locator('input.tellextra[aria-label^="Add a line for Sam"]').inputValue() === 'Thanks for coming in', '5. after a reload Tell Sam and the typed line are still there');
  ok(await samItem().locator('.nottold').count() === 1, '5. still "Not told yet" after the reload');
  await shot('mgr6-w25-nottold');
  await tc.locator('button.tellbtn', { hasText: 'Tell Sam' }).click(); await page.waitForTimeout(700);
  const t5 = await page.evaluate(() => { const s = SSApp.state(); return ((s.shifts.tell || {})[s.site] || []).map(n => n.text); });
  ok(t5.length === 1 && /covering for Alex/.test(t5[0]) && /Thanks for coming in\./.test(t5[0]), '5. the note went with the line: ' + t5[0]);
  // fixp6 (p13): someone with no login stays "Not told yet" until a manager says they told them
  await page.evaluate(() => { const b = [...document.querySelectorAll('main button')].find(x => /^I told them/.test(x.textContent.trim())); if (b) b.click(); }); await page.waitForTimeout(700);
  ok(await samItem().locator('.nottold').count() === 0 && await page.evaluate(() => !/Sam/.test(sessionStorage.getItem('ss-tellq') || '')), '5. once sent, "Not told yet" and Sam\'s kept copy are gone');

  // ---------- 3 + 4. Today: who clocked in; clock-ins listed first ----------
  await reset();
  await set(() => { const s = SSApp.state(), site = s.site, T = s.shifts.team[site], p = n => T.find(x => x.n === n);
    const sam = p('Sam (sample)'), alex = p('Alex (sample)'), jo = p('Jordan (sample)');
    s.shifts.punches[site] = [
      { id: 'w25a', pid: sam.id, who: sam.n, in: new Date('2026-12-21T10:07:00').toISOString(), out: new Date('2026-12-21T15:52:00').toISOString(), brk: 0 },
      { id: 'w25b', pid: alex.id, who: alex.n, in: new Date('2026-12-27T07:02:00').toISOString(), out: new Date('2026-12-27T08:58:00').toISOString(), brk: 0 },
      { id: 'w25c', pid: jo.id, who: jo.n, in: new Date('2026-12-27T08:17:00').toISOString(), brk: 0 }];
    SSApp.save(true); });
  await go('#/home', 'manager');
  const wl = page.locator('main .workingline');
  const wlt = (await wl.innerText().catch(() => '')).replace(/\s+/g, ' ');
  ok(/Nobody scheduled yet\. (Clocked in|Working) today: Alex \(7:02\sAM to 8:58\sAM\), Jordan \(since 8:17\sAM\)\./.test(wlt), '3. Today says who clocked in today: ' + wlt);
  await wl.locator('.fromclock button', { hasText: "Start this week from last week's clock-ins" }).click(); await page.waitForTimeout(400);
  const ask = wl.locator('.fromclockask');
  const askT = (await ask.innerText().catch(() => '')).replace(/\s+/g, ' ');
  ok(/Add these \d+ shifts\?/.test(askT) && /Alex: Sun Dec 27, 7am to 9am/.test(askT) && /Sam: Mon Dec 28, 10am to 3:45pm/.test(askT), '4. the shifts are listed first, today\'s included: ' + askT);
  ok((await sched()).length === 0, '4. nothing is added yet');
  await shot('mgr6-w25-fromclock');
  await ask.locator('button', { hasText: 'Cancel' }).click(); await page.waitForTimeout(300);
  ok(await wl.locator('.fromclockask').count() === 0 && await wl.locator('.fromclock button').count() === 1 && (await sched()).length === 0, '4. Cancel puts the button back and adds nothing');
  await wl.locator('.fromclock button').click(); await page.waitForTimeout(300);
  await wl.locator('.fromclockask button.fromclockyes').click(); await page.waitForTimeout(800);
  const made = (await sched()).map(s => s.date + ' ' + s.start + ' ' + s.who.replace(' (sample)', '')).sort();
  ok(made.includes('2026-12-27 07:00 Alex') && made.includes('2026-12-28 10:00 Sam'), '4. Add puts them on the schedule: ' + made.join(', '));
  ok(/Working today: Alex/.test(await page.locator('main .workingline').innerText().catch(() => '')), '4. Today then says who works today');

  // ---------- 6. Notes shift log reaches the next shift; Ask ----------
  await go('#/notes', 'manager');
  const nf = page.locator('main form').first();
  ok(await nf.locator('select[name=kind]').inputValue() === 'update' && await nf.locator('input[name=tonext]').isChecked(), '6. Shift log update has "Also show it to the next shift" ticked');
  await nf.locator('select[name=kind]').selectOption('incident');
  ok(await nf.locator('.tonext').isHidden(), '6. another type hides it');
  await nf.locator('select[name=kind]').selectOption('update');
  await nf.locator('textarea[name=text]').fill('Max: the window sign is in the back room');
  await nf.locator('button[type=submit]').click(); await page.waitForTimeout(700);
  const ho = await page.evaluate(() => { const s = SSApp.state(); return (s.handoff || []).filter(n => n.site === s.site)[0] || {}; });
  ok(ho.log === 'Max: the window sign is in the back room', '6. the note is on Note for next shift');
  await go('#/handoff', 'manager');
  ok(/From the shift log: Max: the window sign is in the back room/.test(await page.locator('main .handrecent').innerText()), '6. Recent notes shows it');
  ok(await page.locator('main textarea[name=log]').count() === 0, '6. no extra box on Note for next shift');
  const asks = await page.evaluate(() => ['note for next shift', 'leave a note for Max for tomorrow morning', 'when is my next shift', 'leave a note for the owner'].map(q => (SSApp.askLocal(q) || {}).href || ''));
  ok(asks[0] === '#/handoff' && asks[1] === '#/handoff' && asks[2] !== '#/handoff' && asks[3] === '#/needowner', '6. Ask: next-shift notes open Note for next shift (' + asks.join(', ') + ')');

  // ---------- 7. back link to where you came from ----------
  await go('#/money', 'manager');
  await page.evaluate(() => { location.hash = '#/drawerlog'; }); await page.waitForTimeout(800);
  const cr = page.locator('main a.crumb');
  ok(await cr.innerText() === '← Money' && await cr.getAttribute('href') === '#/money', '7. Drawer counts from Money goes back to Money (' + await cr.innerText() + ')');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(300);
  ok(await page.locator('main a.crumb').innerText() === '← Money', '7. a redraw keeps it');
  await go('#/people', 'manager');
  await page.evaluate(() => { location.hash = '#/needowner'; }); await page.waitForTimeout(800);
  ok(await page.locator('main a.crumb').innerText() === '← People', '7. Note to the owner from People goes back to People');

  // ---------- 8. drawer review ----------
  await set(() => { const s = SSApp.state(), site = s.site, now = new Date('2026-12-26T18:00:00').toISOString();
    s.till = s.till || {}; s.till.sites = s.till.sites || {}; const st = s.till.sites[site] = s.till.sites[site] || {}; st.sessions = (st.sessions || []).filter(x => !/^w25/.test(x.id));
    st.sessions.push({ id: 'w25t', site, who: 'Sam (sample)', inAt: now, inTotal: 150, closeAt: now, closedBy: 'Sam (sample)', outTotal: 140, expected: 160, diff: -20, sales: 10, events: [], outNote: 'Counted twice, same' });
    st.sessions.push({ id: 'w25u', site, who: 'Alex (sample)', inAt: now, inTotal: 150, closeAt: now, closedBy: 'Alex (sample)', outTotal: 140, expected: 170, diff: -30, sales: 20, events: [], outNote: 'Gave wrong change' });
    SSApp.save(true); });
  await go('#/till', 'manager');
  const box = page.locator('main input[aria-label="What happened"]');
  const vals = await box.evaluateAll(xs => xs.map(x => x.value));
  // fixw31 (anchor 19, a05): the review box starts empty (it used to copy the counter's note in)
  ok(vals.length >= 2 && vals.every(v => v === ''), '8. "What happened" starts empty: ' + vals.join(' | '));
  await page.locator('main button.outreviewed').first().click(); await page.waitForTimeout(700);
  const notes = await page.evaluate(() => { const s = SSApp.state(); return s.till.sites[s.site].sessions.filter(x => /^w25/.test(x.id)).map(x => x.note || ''); });
  const rn = notes.find(Boolean) || '';
  ok(/^Reviewed by .+, Dec 27, 9:00\sAM$/.test(rn) && (rn.match(/Dec 27/g) || []).length === 1, '8. the review line has the date once: ' + rn);
  await shot('mgr6-w25-drawer');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
function done(){ console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
