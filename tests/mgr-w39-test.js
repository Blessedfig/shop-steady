// Run: node tests/mgr-w39-test.js [screenshot folder]
// Round 39 manager day, from anchor 27 bots a08 and a09 (Mon Dec 28), in the demo app:
//   1. Note to the owner: a "?" in an FYI stops with the choice in view, Send says "Choose one first", and the note
//      (with its FYI tick) is kept as a draft when the manager leaves and comes back
//   2. Tell Sam (no PIN, no login): the message has no "Set a PIN now" of its own; the page has the one PIN button
//   3. The "Not told yet" bar steps out of sight while every Tell in it is on screen on its shift
//   4. Clock in more than 15 min before your shift asks "Your shift starts at 2:00 PM. Clock in now anyway?" (Not yet / Clock in)
//   5. HR file: "Out sick and time off" lines, read only, from Timesheets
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
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(900); };
  const set = (fn, arg) => page.evaluate(fn, arg);
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const main = async () => flat(await page.locator('main').innerText());
  const toasts = async () => flat(await page.locator('#toasttray').innerText().catch(() => ''));
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const reset = () => set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.tell = {}; s.shifts.log = {}; s.shifts.tellWk = {}; s.shifts.punches[s.site] = [];
    sessionStorage.removeItem('ss-tellq'); SSApp.save(true); });
  const notNow = async () => { const b = page.locator('main .tellcard button', { hasText: 'Not now' }); if (await b.count()){ await b.click(); await page.waitForTimeout(400); } };
  const dayCard = d => page.locator('main .grid.g3 > .card[data-day="' + d + '"]');
  // Sam with no PIN and no login (put back with samBack)
  const samBare = () => set(() => { const s = SSApp.state(), p = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)'); if (p.pinHash){ p._pin = p.pinHash; delete p.pinHash; }
    if (s.pay && s.pay.people && s.pay.people[p.id]) delete s.pay.people[p.id].email; SSApp.save(true); });
  const samBack = () => set(() => { const s = SSApp.state(), p = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)'); if (p._pin){ p.pinHash = p._pin; delete p._pin; } SSApp.save(true); });


  // ---------- 1. Note to the owner: the choice, and the draft ----------
  await step('1', async () => {
    await set(() => { Object.keys(localStorage).filter(k => /^ss-needowner-draft/.test(k)).forEach(k => localStorage.removeItem(k)); });
    await go('#/needowner');
    const T = 'Drawer $1 short, recounted. Nobody on Fri Jan 1 (holiday) - are we closed?';
    await page.locator('main textarea').fill(T);
    const fy = page.locator('main .checkrow', { hasText: 'Just so you know' }).locator('input');
    await fy.check();
    const send = page.locator('main button', { hasText: /^Send to the owner$/ });
    await send.click(); await page.waitForTimeout(400);
    const ask = page.locator('main .fyask');
    ok(await ask.isVisible() && /This has a question: want an answer\? Your note is kept until you choose\./.test(flat(await ask.innerText())), '1. the choice shows: ' + flat(await ask.innerText()));
    ok(await page.locator('main button', { hasText: /^Choose one first$/ }).count() === 1, '1. Send says "Choose one first"');
    const r = await page.evaluate(() => { const b = document.querySelector('main .fyask'), x = b.getBoundingClientRect(); return { inView: x.top >= 0 && x.bottom <= innerHeight, focus: document.activeElement && document.activeElement.textContent }; });
    ok(r.inView && r.focus === 'Ask for an answer', '1. the choice is in view, first button focused: ' + JSON.stringify(r));
    await shot('mgr-w39-fyask');
    await go('#/home'); await go('#/needowner');
    ok(await page.locator('main textarea').inputValue() === T && await fy.isChecked(), '1. after leaving: the note and the FYI tick are back');
    await send.click(); await page.waitForTimeout(400);
    await page.locator('main .fyask button', { hasText: 'Send as FYI' }).click(); await page.waitForTimeout(700);
    const sent = await page.evaluate(() => (SSApp.knowMine() || []).find(a => /are we closed\?/.test(a.q)));
    ok(sent && sent.fyi, '1. Send as FYI sends it as a note');
    ok(await page.evaluate(() => localStorage.getItem(SSApp.needOwnerKey())) === null, '1. the draft is gone once sent');
    // typing again after the choice showed hides it and puts Send back
    await page.locator('main textarea').fill('Can you OK the refund?'); await fy.check();
    await send.click(); await page.waitForTimeout(300);
    await page.locator('main textarea').type(' Thanks'); await page.waitForTimeout(200);
    ok(!(await page.locator('main .fyask').isVisible()) && await page.locator('main button', { hasText: /^Send to the owner$/ }).count() === 1, '1. typing again puts Send back');
    await set(() => { localStorage.removeItem(SSApp.needOwnerKey()); });
  });

  // ---------- 2 and 3. Tell Sam: one PIN button, and the bar steps aside ----------
  await step('2', async () => {
    await reset(); await samBare();
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w39a', date: '2026-12-30', start: '10:00', end: '16:00', who: 'Alex (sample)' }]; SSApp.save(true); });
    await go('#/schedule'); await notNow();
    const wed = dayCard('2026-12-30');
    await wed.locator('button.outoff').click(); await page.waitForTimeout(800);
    await wed.locator('select.givepick').selectOption('Sam (sample)'); await page.waitForTimeout(900);
    // 3: the bar, with both Tells on screen and not
    const bar = page.locator('main .tellbar');
    await wed.locator('button.shifttell').first().scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
    const inv = await page.evaluate(() => [...document.querySelectorAll('main .shifttell')].every(b => { const r = b.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }));
    ok(inv && await bar.evaluate(b => b.classList.contains('tellbar-off')), '3. both Tells on screen: the bar steps aside');
    await clearToasts(); await shot('mgr-w39-tellbar-off');
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(500);
    ok(!(await bar.evaluate(b => b.classList.contains('tellbar-off'))) && await bar.isVisible(), '3. scrolled away from the shift: the bar is back');
    // 2: Tell Sam from the shift
    await clearToasts();
    await wed.locator('button.shifttell', { hasText: 'Tell Sam' }).click(); await page.waitForTimeout(900);
    const t = await toasts();
    ok(/Sam can't clock in yet \(no PIN, no login\)\. Set a PIN now on this page\./.test(t), '2. the message points to the page: ' + t.slice(0, 160));
    ok(await page.locator('#toasttray button', { hasText: 'Set a PIN' }).count() === 0, '2. no PIN button inside the message');
    const pb = page.locator('main .noclockline[data-pid] button', { hasText: 'Set a PIN now' });
    ok(await pb.count() >= 1, '2. the page has the PIN button (' + await pb.count() + ')');
    await pb.first().click(); await page.waitForTimeout(300);
    ok(await page.locator('main .noclockline .pinbox input').count() === 1, '2. one tap opens the PIN box');
    await samBack();
  });

  // ---------- 4. Clock in early ----------
  await step('4', async () => {
    await reset();
    const me = await page.evaluate(() => SSShifts.meName());
    await set(n => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w39e', date: '2026-12-28', start: '14:00', end: '18:00', who: n }]; SSApp.save(true); }, me);
    await go('#/clock');
    const card = page.locator('main .myclock');
    await card.locator('button', { hasText: /^Clock in$/ }).click(); await page.waitForTimeout(400);
    const ea = page.locator('main .earlyask');
    ok(await ea.count() === 1 && /^Your shift starts at 2:00 PM\. Clock in now anyway\? Clock in Not yet$/.test(flat(await ea.innerText())), '4. asks first: ' + (await ea.count() ? flat(await ea.innerText()) : 'none'));
    await shot('mgr-w39-early');
    const open = () => page.evaluate(n => { const s = SSApp.state(); return (s.shifts.punches[s.site] || []).some(p => !p.out && SSApp.samePerson(p.who, n)); }, me);
    await ea.locator('button', { hasText: 'Not yet' }).click(); await page.waitForTimeout(400);
    ok(!(await open()) && await page.locator('main .earlyask').count() === 0, '4. Not yet: not clocked in');
    await page.waitForTimeout(2600); // the clock button takes one tap per 2.5 s
    await card.locator('button', { hasText: /^Clock in$/ }).click(); await page.waitForTimeout(300);
    await page.locator('main .earlyask button', { hasText: 'Clock in' }).click(); await page.waitForTimeout(800);
    ok(await open(), '4. Clock in: clocked in');
    // a shift that starts within 15 minutes: no ask
    await set(() => { const s = SSApp.state(); s.shifts.punches[s.site] = []; s.shifts.sched[s.site][0].start = '13:10'; SSApp.save(true); });
    await go('#/clock'); await page.waitForTimeout(2600);
    await card.locator('button', { hasText: /^Clock in$/ }).click(); await page.waitForTimeout(800);
    ok(await page.locator('main .earlyask').count() === 0 && await open(), '4. 10 minutes early: clocks in, no ask');
    await set(() => { const s = SSApp.state(); s.shifts.punches[s.site] = []; SSApp.save(true); });
  });

  // ---------- 5. HR file: out sick and time off ----------
  await step('5', async () => {
    await reset();
    const id = await set(() => { const s = SSApp.state(), p = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)');
      s.shifts.away = { [s.site]: [{ id: 'w39s', who: p.n, pid: p.id, date: '2026-12-21', why: 'sick', at: new Date().toISOString() }, { id: 'w39o', who: p.n, pid: p.id, date: '2026-12-24', why: 'off', hours: 4, at: new Date().toISOString() }] };
      s.shifts.sched[s.site] = [{ id: 'w39x', date: '2026-12-26', start: '10:00', end: '14:00', who: null, out: { who: p.n, why: 'sick', at: new Date().toISOString() } }];
      SSApp.save(true); return p.id; });
    await go('#/hrfile/' + id);
    const c = page.locator('main .hraway');
    const t = await c.count() ? flat(await c.innerText()) : '';
    ok(/^Out sick and time off 2026: 2 sick, 1 time off\./.test(t), '5. the card and the count: ' + t.slice(0, 120));
    ok(/Sick · .*Dec 26.*Time off · .*Dec 24.* · 4 h paid.*Sick · .*Dec 21/.test(t), '5. newest first, with paid hours');
    ok(/Read only\. Add or remove these on Timesheets\./.test(t) && await c.locator('input,button').count() === 0, '5. read only');
    await c.scrollIntoViewIfNeeded(); await shot('mgr-w39-hr');
    await go('#/hrfile/' + id, 'staff');
    ok(await page.locator('main .hraway').count() === 0, '5. not for front desk');
  });

  ok(errs.length === 0, 'no page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'All passed'); process.exit(fails ? 1 : 0); }
