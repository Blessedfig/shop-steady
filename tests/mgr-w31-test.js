// Run: node tests/mgr-w31-test.js [screenshot folder]
// Round 31 manager and schedule, from anchor 19 bots a03, a04, a06, a08 and a09 (Mon Dec 28), in the demo app:
//   1. PIN status from one source: no PIN and no login says "Sam has no PIN or login yet: text Sam"; a tablet punch of
//      someone with no PIN now says "(PIN since removed)"
//   2. Each shift's buttons name the person ("Alex: time off")
//   3. "No clock-ins this week": nobody on a Monday at 1 PM with no shifts; only shifts that have ended; folded on a redraw
//   4. Short notice: once a week for each manager; a shift starting today says "Starts today: no notice"
//   5. Add today's changes names the week ("Week of Jan 3: ...")
//   6. Drawer counts: "We didn't count per shift before <first count>: close these" (owner), with Undo
//   7. Who's working: someone who sent a start time is working (Today, Who could cover, the closing list rule)
//   8. "Add a second location" is on Setup (asks first, Remove there), not in the top bar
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
    if (s.knowhow && s.knowhow.asks) s.knowhow.asks = s.knowhow.asks.filter(a => !/^TIME FIX/.test(a.q || ''));
    if (s.pay && s.pay.people) Object.values(s.pay.people).forEach(p => { delete p.email; }); sessionStorage.removeItem('ss-tellq'); SSApp.save(true); });
  const dayCard = d => page.locator('main .grid.g3 > .card[data-day="' + d + '"]');

  // ---------- 1. PIN status from one source ----------
  await step('1', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)'); delete sam.pinHash;
      s.shifts.punches[site] = [{ id: 'w31p', pid: sam.id, who: sam.n, via: 'tablet', in: new Date('2026-12-27T09:00:00').toISOString(), brk: 0 }]; SSApp.save(true); });
    await go('#/timesheets/fix.w31p', 'manager');
    const rec = page.locator('main [data-pu="w31p"]');
    ok(/🔢 tablet PIN \(PIN since removed\)/.test(await rec.innerText()), '1. a tablet punch of someone with no PIN now says "(PIN since removed)"');
    await clearToasts();
    await rec.locator('details').first().evaluate(d => { d.open = true; });
    await rec.locator('button.askleft').click(); await page.waitForTimeout(700);
    const t = (await toasts()).replace(/\s+/g, ' ');
    ok(/^Not sent: text it to Sam\. Sam can't clock in yet \(no PIN, no login\)\./.test(t) && !/tap their PIN/.test(t) && /Copy the message/.test(t), '1. no PIN, no login: "Sam has no PIN or login yet: text Sam" with the words to copy: ' + t.slice(0, 110));
    // with a PIN, the tablet line comes back
    await set(() => { const s = SSApp.state(), sam = s.shifts.team[s.site].find(p => p.n === 'Sam (sample)'); sam.pinHash = 'x'; const pu = s.shifts.punches[s.site][0]; delete pu.asked; SSApp.save(true); });
    await go('#/timesheets/fix.w31p', 'manager');
    ok(!/PIN since removed/.test(await rec.innerText()), '1. with a PIN set, no "(PIN since removed)"');
    await clearToasts(); await rec.locator('details').first().evaluate(d => { d.open = true; }); await rec.locator('button.askleft').click(); await page.waitForTimeout(700);
    ok(/It shows on the store tablet when they tap their PIN/.test(await toasts()), '1. with a PIN: "It shows on the store tablet when they tap their PIN"');
    await set(() => { const s = SSApp.state(), sam = s.shifts.team[s.site].find(p => p.n === 'Sam (sample)'); delete sam.pinHash; SSApp.save(true); });
  });

  // ---------- 2. Per-shift buttons name the person ----------
  await step('2', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w31a', date: '2026-12-30', start: '10:00', end: '16:00', who: 'Alex (sample)' }, { id: 'w31b', date: '2026-12-30', start: '12:00', end: '17:00', who: 'Sam (sample)' }]; SSApp.save(true); });
    await go('#/schedule');
    const wed = dayCard('2026-12-30');
    const off = await wed.locator('button.outoff').allInnerTexts(), sick = await wed.locator('button.outsick').allInnerTexts(), tm = await wed.locator('button.shifttime').allInnerTexts();
    ok(off.join('|') === 'Alex: time off|Sam: time off', '2. Time off names the person: ' + off.join(' | '));
    ok(sick.join('|') === 'Alex: out sick|Sam: out sick' && tm[0] === 'Alex: change time', '2. Out sick and Change time too: ' + sick.concat(tm).join(' | '));
    await shot('mgr-w31-shiftbtns');
  });

  // ---------- 3. No clock-ins this week ----------
  await step('3', async () => {
    await reset();
    // Kayla-like: one person clocked in today, so Timesheets opens on this week
    await set(() => { const s = SSApp.state(), site = s.site, T = s.shifts.team[site], o = T.find(p => p.tier !== 'owner' && !/^(Sam|Alex) /.test(p.n)) || T.find(p => p.n === 'Sam (sample)');
      s.shifts.punches[site] = [{ id: 'w31n', pid: o.id, who: o.n, in: new Date('2026-12-28T12:00:00').toISOString(), brk: 0 }]; SSApp.save(true); });
    await go('#/timesheets', 'manager');
    ok(await page.locator('main .noclock').count() === 0, '3. Monday 1 PM with no shifts: no "No clock-ins" list');
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w31c', date: '2026-12-28', start: '08:00', end: '12:00', who: 'Alex (sample)' }, { id: 'w31d', date: '2026-12-28', start: '12:00', end: '17:00', who: 'Sam (sample)' }]; SSApp.save(true); });
    await go('#/timesheets', 'manager');
    const box = page.locator('main .msg.noclock');
    const tx = await box.count() ? await box.innerText() : '';
    ok(/Alex/.test(tx) && !/Sam/.test(tx), '3. only Alex (shift ended at noon) is listed, not Sam (on until 5): ' + tx.replace(/\s+/g, ' ').slice(0, 90));
    await page.clock.runFor(4000); await page.evaluate(() => SSApp.route()); await page.waitForTimeout(600);
    ok(await page.locator('main .msg.noclock').count() === 0 && await page.locator('main details.noclockfold').count() === 1, '3. on the next redraw (a save) it is folded, not shown again');
  });

  // ---------- 4. Short notice ----------
  await step('4', async () => {
    await reset();
    await page.evaluate(() => Object.keys(localStorage).filter(k => /^ss-noticeseen/.test(k)).forEach(k => localStorage.removeItem(k)));
    await go('#/schedule');
    const f = page.locator('form', { has: page.locator('h2', { hasText: 'Add a shift' }) });
    const add = async (d, who, a, z) => { await dayCard(d).locator('button.addonday').click(); await page.waitForTimeout(300);
      await f.locator('input[name=start]').fill(a); await f.locator('input[name=end]').fill(z);
      await f.locator('select[name=who]').selectOption(who); await clearToasts();
      await f.locator('button[type=submit]').click(); await page.waitForTimeout(800); return (await toasts()).replace(/\s+/g, ' '); };
    let t = await add('2026-12-30', 'Sam (sample)', '10:00', '14:00');
    ok(/Only 2 days' notice\. Check it works for Sam/.test(t), '4. the first save this week says the notice: ' + t.slice(0, 120));
    t = await add('2027-01-01', 'Alex (sample)', '10:00', '14:00');
    ok(!/notice/.test(t), '4. the second save the same week does not: ' + t.slice(0, 100));
    t = await add('2026-12-28', 'Alex (sample)', '15:00', '18:00');
    ok(/Starts today: no notice\. Check it works for Alex/.test(t) && !/1 day's/.test(t), '4. a shift starting today: "Starts today: no notice": ' + t.slice(0, 120));
  });

  // ---------- 5. Add today's changes names the week ----------
  await step('5', async () => {
    await go('#/needowner', 'manager');
    await page.locator('main button.addchg').click(); await page.waitForTimeout(900);
    const note = await page.locator('main textarea').first().inputValue();
    ok(/Week of Dec 27: /.test(note) && /Sam Wed 10am–2pm/.test(note), '5. the note names the week: ' + note.slice(0, 140));
    await page.locator('main textarea').first().fill('');
  });

  // ---------- 6. Drawer counts from before the first count ----------
  await step('6', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)');
      const st = s.till.sites[site]; st.sessions = [{ id: 'w31s', site, who: 'Sam (sample)', inAt: new Date('2026-12-26T09:00:00').toISOString(), inTotal: 150, closeAt: new Date('2026-12-26T17:00:00').toISOString(), closedBy: 'Sam (sample)', outTotal: 300, expected: 300, diff: 0 }];
      st.missFix = {};
      const pu = (id, d) => ({ id, pid: sam.id, who: sam.n, in: new Date(d + 'T09:00:00').toISOString(), out: new Date(d + 'T17:00:00').toISOString(), brk: 0 });
      s.shifts.punches[site] = [pu('e1', '2026-11-10'), pu('e2', '2026-11-12'), pu('e3', '2026-12-01'), pu('e4', '2026-12-27')]; SSApp.save(true); });
    await go('#/drawerlog', 'owner');
    const btn = page.locator('main button.precountbtn');
    ok(await btn.count() === 1 && /We didn't count per shift before Sat Dec 26: close these \(3\)/.test(await btn.innerText()), '6. the owner sees "We didn\'t count per shift before Sat Dec 26: close these (3)"');
    await shot('mgr-w31-precount');
    await btn.click(); await page.waitForTimeout(800);
    const mf = await page.evaluate(() => { const s = SSApp.state(), st = s.till.sites[s.site]; return Object.keys(st.missFix || {}).sort(); });
    ok(mf.join() === '2026-11-10,2026-11-12,2026-12-01', '6. the 3 days before the first count get one reason; Dec 27 (after it) stays: ' + mf.join());
    ok(/Closed 3 days before Sat Dec 26/.test(await toasts()), '6. the toast says so, with Undo');
    await page.locator('#toasttray button', { hasText: 'Undo' }).click(); await page.waitForTimeout(600);
    const back = await page.evaluate(() => { const s = SSApp.state(); return Object.keys(s.till.sites[s.site].missFix || {}).length; });
    ok(back === 0, '6. Undo takes the reasons back');
    await go('#/drawerlog', 'manager');
    ok(await page.locator('main button.precountbtn').count() === 0, '6. a manager does not get the button (owner only)');
  });

  // ---------- 7. Who's working ----------
  await step('7', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), dl = new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
      s.knowhow = s.knowhow || {}; s.knowhow.asks = s.knowhow.asks || [];
      s.knowhow.asks.push({ id: 'w31k', site: s.site, by: 'Alex (sample)', q: 'TIME FIX: I forgot to clock in on ' + dl + '. I started at 9:00 AM. Please fix my start time.', at: new Date().toISOString() });
      s.shifts.sched[s.site] = [{ id: 'w31e', date: '2026-12-21', start: '09:00', end: '17:00', who: 'Sam (sample)' }]; SSApp.save(true); });
    ok(await page.evaluate(() => { const s = SSApp.state(); return SSShifts.workState(s.shifts.team[s.site].find(p => p.n === 'Alex (sample)')); }) === 'sent', '7. Alex sent a start time: working ("sent")');
    await go('#/home', 'manager');
    const wl = (await page.locator('main .workingline').innerText()).replace(/\s+/g, ' ');
    ok(/Working today: Alex \(start sent: 9:00 AM\)/.test(wl) && !/Probably working today[^.]*Alex/.test(wl), '7. Today: "Working today: Alex (start sent: 9:00 AM)", and the "Probably working" guess leaves Alex out: ' + wl.slice(0, 140));
    await go('#/schedule/cover', 'manager');
    const row = page.locator('#sched-cover .item', { hasText: 'Alex' }).first();
    ok(/Working today: start time sent/.test(await row.innerText()) && !/Not working today/.test(await row.innerText()), '7. Who could cover: Alex is not "Not working today"');
    const names = await page.evaluate(() => SSShifts.workingNow().map(p => p.n));
    ok(names.includes('Alex (sample)'), '7. the closing list rule (workingNow) counts Alex: ' + names.join(', '));
  });

  // ---------- 8. Add a second location ----------
  await step('8', async () => {
    await set(() => { const s = SSApp.state(); s.setup.main = Object.assign(s.setup.main || {}, { name: 'Pine Books' }); s.setup.stays = Object.assign(s.setup.stays || {}, { name: '' }); s.site = 'main'; SSApp.save(true); SSApp.fillSwitchers(); });
    ok(await page.locator('#addSite').count() === 0, '8. no "Add a second location" in the top bar');
    await go('#/setup', 'owner');
    const card = page.locator('main .placescard');
    ok(await card.locator('button.placeadd').count() === 1, '8. Setup has "Add a second location"');
    await card.locator('button.placeadd').click(); await page.waitForTimeout(800);
    ok(await page.evaluate(() => SSApp.state().site) === 'stays', '8. after the question, the second location is open to name');
    ok(await page.locator('main .placescard button.placerm').count() === 1, '8. and "Remove …" is there');
    await page.locator('main .placescard button.placerm').click(); await page.waitForTimeout(800);
    ok(await page.evaluate(() => SSApp.state().site) === 'main', '8. Remove goes back to the first store');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });

function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
