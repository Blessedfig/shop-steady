// Run: node tests/bksched-w42-test.js [screenshot folder]
// Round 42, bookstore bots b04 (manager) and b01 (owner), Thu Dec 31, in the demo app:
//   1. A day note on the Schedule ("Book club 6:30"): the manager adds it on the day; staff see it on their shift that
//      day (Schedule, next shift) and on Today; the manager's Today line says it; Change note / Remove note
//   2. Close <day> sits at the far right of the day's last row (away from "+ Sun shift") and its ask names the shifts
//   3. Start this week from last week's clock-ins: the list and its tick stay over a redraw; with only usual shifts they
//      are the list (no tick to tap off); Add counts what it adds
//   4. Bills: after Net 60 moves the card, "Change the details" stays open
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
  const dialogs = []; page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  await page.clock.install({ time: new Date('2026-12-31T14:30:00') }); // a Thursday, 2:30 PM (the b04 day)
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(900); };
  const set = (fn, arg) => page.evaluate(fn, arg);
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const main = async () => flat(await page.locator('main').innerText());
  const toasts = async () => flat(await page.locator('#toasttray').innerText().catch(() => ''));
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));

  const sched = () => page.evaluate(() => { const s = SSApp.state(); return (s.shifts.sched[s.site] || []).map(x => ({ date: x.date, who: x.who, start: x.start, end: x.end })); });
  const staffN = await page.evaluate(() => { const s = SSApp.state(); s.tier = 'staff'; const t = s.shifts.team[s.site].filter(p => !p.left && p.tier === 'staff'); return t[0] && t[0].n; });
  const reset = () => set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.tell = {}; s.shifts.tellWk = {}; s.shifts.punches[s.site] = []; s.shifts.dayNote = {}; s.shifts.closed = {};
    sessionStorage.removeItem('ss-tellq'); SSApp.save(true); });
  const addSh = (who, date, a, z) => set(([w, d, x, y]) => { const s = SSApp.state(); s.shifts.sched[s.site].push({ id: 'k' + Math.random().toString(36).slice(2, 8), who: w, date: d, start: x, end: y }); SSApp.save(true); }, [who, date, a, z]);
  const dayCard = d => page.locator('main .grid.g3 > .card[data-day="' + d + '"]');

  // ---------- 1. Day note ----------
  await step('1', async () => {
    await reset(); await addSh(staffN, '2027-01-02', '17:30', '21:00'); await addSh(staffN, '2026-12-31', '10:00', '15:00');
    await go('#/schedule');
    const c = dayCard('2027-01-02');
    ok(flat(await c.locator('button.daynotebtn').innerText()) === '+ Note', '1. each day has "+ Note"');
    await c.locator('button.daynotebtn').click(); await page.waitForTimeout(400);
    const box = dayCard('2027-01-02').locator('input[name=daynote]');
    ok(await box.isVisible() && /no private reasons/.test(flat(await dayCard('2027-01-02').locator('.daynotebox').innerText())), '1. the box opens on the day and says everyone sees it');
    await set(() => SSApp.route()); await page.waitForTimeout(500);
    ok(await dayCard('2027-01-02').locator('input[name=daynote]').count() === 1, '1. the box stays open over a redraw');
    await dayCard('2027-01-02').locator('input[name=daynote]').fill('Book club 6:30');
    await dayCard('2027-01-02').locator('button', { hasText: 'Save note' }).click(); await page.waitForTimeout(600);
    const st = await page.evaluate(() => { const s = SSApp.state(); return s.shifts.dayNote && s.shifts.dayNote[s.site] && s.shifts.dayNote[s.site]['2027-01-02']; });
    ok(st && st.t === 'Book club 6:30', '1. saved with the schedule: ' + JSON.stringify(st));
    ok(/Note: Book club 6:30/.test(flat(await dayCard('2027-01-02').innerText())) && flat(await dayCard('2027-01-02').locator('button.daynotebtn').innerText()) === 'Change note', '1. the day shows it, with Change note');
    ok(/Note on Sat Jan 2: Book club 6:30\. Staff see it on that day\./.test(await toasts()), '1. the toast says it: ' + (await toasts()).slice(0, 100));
    await shot('bksched-w42-note');
    // today's note too
    await clearToasts();
    await dayCard('2026-12-31').locator('button.daynotebtn').click(); await page.waitForTimeout(300);
    await dayCard('2026-12-31').locator('input[name=daynote]').fill('Author signing 4 PM'); await dayCard('2026-12-31').locator('input[name=daynote]').press('Enter'); await page.waitForTimeout(500);
    await go('#/home');
    ok(/Today: Author signing 4 PM\./.test(flat(await page.locator('main .workingline').first().innerText())), '1. the manager\'s Today line says the note');
    // staff
    await go('#/schedule', 'staff');
    const t = await main();
    ok(/Note: Book club 6:30/.test(t) && /Note: Author signing 4 PM/.test(t), '1. staff see the notes on their shifts: ' + t.slice(0, 300));
    const td = await page.evaluate(() => SSApp.badges._today());
    ok(/Note: Author signing 4 PM/.test(td), '1. staff Today line has the note: ' + td);
    ok(await page.locator('main button.daynotebtn').count() === 0, '1. staff can\'t change notes');
    // change and remove
    await go('#/schedule');
    await dayCard('2027-01-02').locator('button.daynotebtn').click(); await page.waitForTimeout(300);
    ok(await dayCard('2027-01-02').locator('input[name=daynote]').inputValue() === 'Book club 6:30', '1. Change note opens with the note');
    await dayCard('2027-01-02').locator('button', { hasText: 'Remove note' }).click(); await page.waitForTimeout(500);
    ok(!/Book club/.test(flat(await dayCard('2027-01-02').innerText())) && !(await page.evaluate(() => { const s = SSApp.state(); return s.shifts.dayNote[s.site]['2027-01-02']; })), '1. Remove note takes it off');
  });

  // ---------- 2. Close <day>: far from + shift, and its ask names the shifts ----------
  await step('2', async () => {
    await reset(); await addSh(staffN, '2027-01-01', '10:00', '15:00');
    await go('#/schedule');
    const c = dayCard('2027-01-02'), add = await c.locator('button.addonday').boundingBox(), cl = await c.locator('button.closetoggle').boundingBox(), nb = await c.locator('button.daynotebtn').boundingBox();
    ok(add && cl && cl.y > add.y + add.height + 8 && cl.x > add.x + add.width + 20, '2. Close Sat is below and well to the right of "+ Sat shift": ' + JSON.stringify([add, cl].map(r => r && [Math.round(r.x), Math.round(r.y)])));
    ok(nb && cl && Math.abs(nb.y - cl.y) < 6 && cl.x > nb.x, '2. "+ Note" left, Close right, one row');
    await page.evaluate(() => document.querySelector('main .card[data-day="2027-01-02"]').scrollIntoView({ block: 'center' })); await clearToasts(); await shot('bksched-w42-close');
    dialogs.length = 0;
    await dayCard('2027-01-01').locator('button.closetoggle').click(); await page.waitForTimeout(500);
    const nm = staffN.replace(' (sample)', '');
    ok(dialogs.length === 1 && dialogs[0].includes('Shifts that day: ' + nm + ' 10am to 3pm. It stays on the schedule'), '2. the ask names the shift: ' + dialogs[0]);
    await page.locator('#toasttray button', { hasText: /Undo/ }).first().click().catch(() => {}); await page.waitForTimeout(400);
  });

  // ---------- 3. Start this week from last week's clock-ins ----------
  const punch = (rows) => set(rows => { const s = SSApp.state(), site = s.site, T = s.shifts.team[site];
    s.shifts.punches[site] = rows.map(([n, d, a, z], i) => { const p = T.find(x => x.n === n); return { id: 'p' + i, pid: p.id, who: p.n, in: new Date(d + 'T' + a + ':00').toISOString(), out: new Date(d + 'T' + z + ':00').toISOString(), brk: 0 }; }); SSApp.save(true); }, rows);
  await step('3', async () => {
    const other = await page.evaluate(n => { const s = SSApp.state(); const p = s.shifts.team[s.site].find(x => !x.left && x.tier !== 'owner' && x.n !== n); return p && p.n; }, staffN);
    // only usual Saturdays (2 and 3 weeks ago), nobody last week
    await reset(); await punch([[staffN, '2026-12-19', '10:00', '16:00'], [staffN, '2026-12-12', '10:00', '16:00']]);
    await go('#/schedule');
    await page.locator('main .fromclock button', { hasText: 'Start this week' }).click(); await page.waitForTimeout(300);
    let box = page.locator('main .fromclockask');
    ok(await box.locator('input.fromusual').count() === 0 && /Add these 1 shift\? Who usually works Saturdays/.test(flat(await box.innerText())), '3. only usual shifts: they are the list, no tick: ' + flat(await box.innerText()).slice(0, 140));
    await set(() => SSApp.route()); await page.waitForTimeout(500);
    box = page.locator('main .fromclockask');
    ok(await box.count() === 1, '3. the list stays open over a redraw');
    ok(flat(await box.locator('button.fromclockyes').innerText()) === 'Add 1 shift', '3. Add counts');
    await box.locator('button.fromclockyes').click(); await page.waitForTimeout(700);
    ok((await sched()).some(x => x.date === '2027-01-02' && x.who === staffN && x.start === '10:00'), '3. the usual Saturday is added: ' + JSON.stringify(await sched()));
    // last week's clock-in plus usual Saturdays: tick, redraw, Add
    await reset(); await punch([[other, '2026-12-24', '09:00', '17:00'], [staffN, '2026-12-19', '10:00', '16:00'], [staffN, '2026-12-12', '10:00', '16:00']]);
    await go('#/schedule');
    await page.locator('main .fromclock button', { hasText: 'Start this week' }).click(); await page.waitForTimeout(300);
    box = page.locator('main .fromclockask');
    ok(!(await box.locator('input.fromusual').isChecked()), '3. the usual tick starts off');
    await box.locator('input.fromusual').check();
    ok(flat(await box.locator('button.fromclockyes').innerText()) === 'Add 2 shifts', '3. the tick shows on Add');
    await set(() => SSApp.route()); await page.waitForTimeout(500);
    box = page.locator('main .fromclockask');
    ok(await box.count() === 1 && await box.locator('input.fromusual').isChecked(), '3. after a redraw the list and the tick are still there');
    await box.locator('button.fromclockyes').click(); await page.waitForTimeout(700);
    const s = await sched();
    ok(s.length === 2 && s.some(x => x.date === '2026-12-31' && x.who === other) && s.some(x => x.date === '2027-01-02' && x.who === staffN), '3. both added: ' + JSON.stringify(s));
    // Cancel forgets it
    await reset(); await punch([[other, '2026-12-24', '09:00', '17:00']]);
    await go('#/schedule');
    await page.locator('main .fromclock button', { hasText: 'Start this week' }).click(); await page.waitForTimeout(300);
    await page.locator('main .fromclockask button', { hasText: 'Cancel' }).click(); await page.waitForTimeout(200);
    await set(() => SSApp.route()); await page.waitForTimeout(500);
    ok(await page.locator('main .fromclockask').count() === 0 && await page.locator('main .fromclock button', { hasText: 'Start this week' }).count() === 1, '3. after Cancel a redraw shows the button');
  });

  // ---------- 4. Bills: Change the details stays open after Net 60 ----------
  await step('4', async () => {
    await go('#/bills', 'owner');
    const card = () => page.locator('main details.billacct').filter({ has: page.locator('summary b', { hasText: 'Faire' }) });
    if ((await card().getAttribute('open')) === null) await card().locator('summary').first().click();
    await page.waitForTimeout(300);
    const inner = () => card().locator('details').filter({ has: page.locator('summary', { hasText: 'Change the details' }) });
    await inner().locator('summary').click(); await page.waitForTimeout(300);
    const before = await page.locator('main details.billacct').evaluateAll(xs => xs.map(x => x.querySelector('summary b').textContent));
    await card().locator('button', { hasText: 'Net 60' }).click(); await page.waitForTimeout(800);
    const after = await page.locator('main details.billacct').evaluateAll(xs => xs.map(x => x.querySelector('summary b').textContent));
    ok((await card().getAttribute('open')) !== null && (await inner().getAttribute('open')) !== null, '4. after Net 60 the card and Change the details are open (order ' + before.indexOf(before.find(x => /Faire/.test(x))) + ' -> ' + after.indexOf(after.find(x => /Faire/.test(x))) + ')');
    await card().locator('button', { hasText: 'Net 30' }).click(); await page.waitForTimeout(800);
    ok((await inner().getAttribute('open')) !== null && /net 30/.test(await toasts()), '4. the next tap (Net 30) works too');
  });

  ok(errs.length === 0, 'no page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'All passed'); process.exit(fails ? 1 : 0); }
