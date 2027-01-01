// Run: node tests/mgr-w38-test.js [screenshot folder]
// Round 38 manager day, from anchor 26 bots a05, a06, a08 and a09 (Mon Dec 28), in the demo app:
//   1. Add a shift: a redraw keeps "Same times on more days" open and "Same again" in place; typed times stay
//   2. Sam (no PIN, no login) put on a shift: "Sam can't clock in yet" after Add a shift, under Planned hours, in the
//      Copy last week message, and on People for next week's shifts
//   3. Notes for this week: a note with no words is left out; no login reads "Not sent: text it to Sam"
//   4. "Add today's changes" lists "Set a PIN for Sam"
//   5. Today: shifts later this week but none today says "Nobody scheduled today."
//   6. Schedule: nothing planned last week, clock-ins last week: no "Copy last week", only the clock-ins button
//   7. Pass it on to the owner: "Sent to the owner ✓" stays first over a later message
//   8. A refund over the limit: "Send to the owner ›" at once; the result opens "Over your $25.00 limit: send it to the owner"
//   9. Counted out with more than $300 left in the drawer: "Drop large bills to the safe"
//  10. Drawer counts: "Last 7 days" line first; each late-count/reason fold names its day; the net is never blank
//  11. Timesheets: "Not a real shift" takes a clock-in out of pay and keeps the record; never on your own clock-in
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

  // ---------- 2. Who is empty after a save ----------
  const F = () => page.locator('form', { has: page.locator('h2', { hasText: /Add a shift/ }) });

  // ---------- 1. Add a shift holds still ----------
  await step('1', async () => {
    await reset();
    await page.evaluate(() => SSApp.setHelpLevel('new')); // p2: Show me around starts Who and times empty (Expert keeps them: expert-p2-test)
    await go('#/schedule'); await notNow();
    await dayCard('2026-12-30').locator('button.addonday').click(); await page.waitForTimeout(300);
    await F().locator('input[name=start]').fill('12:00'); await F().locator('input[name=end]').fill('16:00');
    await F().locator('button.moredaysbtn').click(); await page.waitForTimeout(300);
    await F().locator('input[name=rep][value="2026-12-31"]').check(); await page.waitForTimeout(300);
    const y0 = await page.evaluate(() => Math.round(document.querySelector('form input[name=rep][value="2026-12-31"]').getBoundingClientRect().top));
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(800);
    const r = await page.evaluate(() => { const f = [...document.querySelectorAll('form')].find(x => x.querySelector('h2') && /Add a shift/.test(x.querySelector('h2').textContent)), b = f.querySelector('input[name=rep][value="2026-12-31"]');
      return {more:f.classList.contains('moredays'), y:Math.round(b.getBoundingClientRect().top), vis:b.offsetParent !== null, start:f.elements.start.value, end:f.elements.end.value, on:new FormData(f).getAll('rep').join()}; });
    ok(r.more && r.vis, '1. after a redraw the day boxes stay open (Same times on more days)');
    ok(Math.abs(r.y - y0) < 3, '1. Thu\'s box did not move: ' + y0 + ' → ' + r.y);
    ok(r.start === '12:00' && r.end === '16:00' && r.on === '2026-12-30,2026-12-31', '1. typed times and ticks kept: ' + JSON.stringify(r));
    // after a save: "Same again" stays put through typing, a tick and a redraw
    await F().locator('select[name=who]').selectOption('Alex (sample)');
    await F().locator('button[type=submit]').click(); await page.waitForTimeout(900); await notNow();
    ok(await F().locator('.sameagain').count() === 1, '1. after the save: "Same again" is there');
    await F().locator('input[name=start]').fill('09:00'); await F().locator('input[name=end]').fill('13:00');
    await F().locator('input[name=rep][value="2027-01-01"]').check(); await page.waitForTimeout(300);
    const y1 = await page.evaluate(() => Math.round(document.querySelector('form select[name=who]').getBoundingClientRect().top));
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(800);
    const y2 = await page.evaluate(() => Math.round(document.querySelector('form select[name=who]').getBoundingClientRect().top));
    ok(await F().locator('.sameagain').count() === 1 && Math.abs(y1 - y2) < 3, '1. a redraw neither adds nor drops "Same again" (Who stays at ' + y1 + ' → ' + y2 + ')');
    ok(await F().locator('input[name=start]').inputValue() === '09:00' && await F().locator('input[name=end]').inputValue() === '13:00', '1. the times typed after the save are kept');
    await shot('mgr-w38-addshift');
    await page.evaluate(() => SSApp.setHelpLevel('expert'));
  });

  // ---------- 2. Sam can't clock in yet, on any shift ----------
  await step('2', async () => {
    await reset(); await samBare();
    await go('#/schedule'); await notNow();
    await dayCard('2026-12-31').locator('button.addonday').click(); await page.waitForTimeout(300);
    await F().locator('select[name=who]').selectOption('Sam (sample)');
    await F().locator('input[name=start]').fill('10:00'); await F().locator('input[name=end]').fill('14:00');
    await F().locator('button[type=submit]').click(); await page.waitForTimeout(1000);
    ok(/Sam can't clock in yet \(no PIN, no login\)\. Set a PIN now/.test(flat(await F().locator('.dupwarn').innerText())), '2. after Add a shift: Sam can\'t clock in yet, with Set a PIN now');
    await notNow();
    const pc = page.locator('main .card', { has: page.locator('h2', { hasText: 'Planned hours this week' }) });
    ok(/Sam can't clock in yet/.test(flat(await pc.innerText())), '2. and under Planned hours this week');
    // Copy last week
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w38c', date: '2026-12-22', start: '10:00', end: '14:00', who: 'Sam (sample)' }]; SSApp.save(true); });
    await go('#/schedule'); await notNow(); await clearToasts();
    await page.locator('main button.copylast').click(); await page.waitForTimeout(700);
    ok(/Copied 1 shifts.*Sam can't clock in yet \(no PIN\)/.test(await toasts()), '2. Copy last week says it too: ' + (await toasts()).slice(0, 160));
    // People: a shift next week
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w38n', date: '2027-01-05', start: '10:00', end: '14:00', who: 'Sam (sample)' }]; SSApp.save(true); });
    await go('#/people'); await page.waitForTimeout(500);
    ok(/Sam can't clock in yet/.test(await main()), '2. People: a shift next week counts too');
    await samBack();
  });

  // ---------- 3. Notes for this week ----------
  await step('3', async () => {
    await reset(); await samBare();
    await set(() => { const s = SSApp.state(), T = s.shifts.team[s.site], Sm = T.find(x => x.n === 'Sam (sample)'), K = T.find(x => x.n === 'Alex (sample)');
      s.shifts.sched[s.site] = [{ id: 'w38t', date: '2026-12-30', start: '10:00', end: '14:00', who: Sm.n }];
      s.shifts.tell = s.shifts.tell || {}; s.shifts.tell[s.site] = [
        { id: 'w38n1', to: Sm.n, pid: Sm.id, text: 'You work Wed Dec 30, 10 AM to 2 PM. From Jordan.', at: new Date().toISOString(), by: 'Jordan', days: ['2026-12-30'] },
        { id: 'w38n2', to: K.n, pid: K.id, text: '', at: new Date().toISOString(), by: 'Jordan', days: ['2026-12-30'] }];
      SSApp.save(true); });
    await go('#/schedule'); await notNow();
    const sent = page.locator('main details.tellsent'); await sent.locator('summary').click(); await page.waitForTimeout(200);
    const t = flat(await sent.innerText());
    ok(!/Alex:/.test(t), '3. a note with no words is left out: ' + t.slice(0, 200));
    ok(/Sam: .*Not sent: text it to Sam/.test(t), '3. no login: "Not sent: text it to Sam"');
    await samBack();
  });

  // ---------- 4. Add today's changes: PIN set ----------
  await step('4', async () => {
    await reset();
    const L = await set(() => { const s = SSApp.state(), p = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)'); p.pinSet = { by: SSApp.me(), at: new Date().toISOString() }; SSApp.save(true); return SSApp.todayChanges(); });
    ok(L.includes('Set a PIN for Sam'), '4. today\'s changes: ' + JSON.stringify(L));
  });

  // ---------- 5. Today: shifts later this week, none today ----------
  await step('5', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w38f', date: '2027-01-01', start: '10:00', end: '14:00', who: 'Alex (sample)' }]; SSApp.save(true); });
    await go('#/home');
    const w = page.locator('main .workingline');
    ok(await w.count() && /^Nobody scheduled today\./.test(flat(await w.first().innerText())), '5. ' + (await w.count() ? flat(await w.first().innerText()).slice(0, 120) : 'no line'));
  });

  // ---------- 6. Copy last week hides when last week had no plan ----------
  await step('6', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), A = s.shifts.team[s.site].find(x => x.n === 'Alex (sample)');
      s.shifts.punches[s.site] = ['2026-12-22', '2026-12-23'].map(d => ({ id: 'w38p' + d, pid: A.id, who: A.n, in: new Date(d + 'T09:00:00').toISOString(), out: new Date(d + 'T17:00:00').toISOString(), via: 'tablet' }));
      SSApp.save(true); });
    await go('#/schedule'); await notNow();
    ok(await page.locator('main button.copylast').count() === 0, '6. no "Copy last week" (nothing planned last week)');
    ok(await page.locator('main .fromclock button', { hasText: "Start this week from last week's clock-ins" }).count() === 1, '6. the clock-ins button is there');
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w38l', date: '2026-12-22', start: '10:00', end: '14:00', who: 'Alex (sample)' }]; SSApp.save(true); });
    await go('#/schedule'); await notNow();
    ok(await page.locator('main button.copylast').count() === 1, '6. with last week planned, Copy last week is back');
  });

  // ---------- 7. Pass it on to the owner: the confirmation first ----------
  await step('7', async () => {
    await go('#/handoff');
    const f = page.locator('main form').first();
    await f.locator('textarea').first().fill('Back door sticks, I called the landlord.');
    const own = f.locator('input[name=to][value=owner]');
    if (await own.count()) await own.check();
    await clearToasts();
    await f.locator('button[type=submit]', { hasText: 'Pass it on' }).click(); await page.waitForTimeout(300);
    await page.evaluate(() => SSApp.toast('Something else on Today.')); await page.waitForTimeout(200);
    const first = flat(await page.locator('#toasttray .toast').first().innerText().catch(() => ''));
    ok(/^(Sent to the owner ✓|Passed on ✓)/.test(first), '7. the confirmation stays first: ' + first.slice(0, 80) + ' (owner choice ' + (await own.count()) + ')');
    await clearToasts();
  });

  // ---------- 8. Over the limit: Send at once ----------
  await step('8', async () => {
    await go('#/away/refund');
    const pick = { 'Did they buy it here?': /^Yes$/, 'How is it?': 'Like new', 'When did they buy it?': /In the last/, 'Proof they bought it here?': /Receipt/, 'How did they pay?': 'Card' };
    for (const q of Object.keys(pick)){ const g = page.locator('[aria-label="' + q + '"] button', { hasText: pick[q] }).first(); if (await g.count()) await g.click(); await page.waitForTimeout(120); }
    await page.locator('main input[aria-label="Amount in dollars"]').fill('64.50'); await page.waitForTimeout(300);
    const b = page.locator('main .retpin button.sendnext');
    ok(await b.count() === 1 && /Send to the owner ›/.test(await b.innerText()), '8. over the limit: "Send to the owner ›" right on the line');
    await b.click(); await page.waitForTimeout(700);
    const r = flat(await page.locator('main .awayres').innerText());
    ok(/^Over your \$25\.00 limit: send it to the owner\./.test(r) && !/not given/.test(r), '8. the result opens with what to do: ' + r.slice(0, 90));
    ok(await page.locator('main button.sendown').count() === 1, '8. and the Send button with the phone box is there');
    await shot('mgr-w38-refund');
  });

  // ---------- 9. More than the safe-drop amount left ----------
  await step('9', async () => {
    await go('#/till', 'manager');
    const ok9 = await set(() => { const s = SSApp.state(), T = s.till && s.till.sites && s.till.sites[s.site]; if (!T) return 'no till';
      (T.sessions = T.sessions || []).filter(x => !x.closeAt).forEach(x => { x.closeAt = new Date(Date.now() - 36e5).toISOString(); x.closedBy = 'someone'; });
      const now = new Date().toISOString();
      T.sessions.push({ id: 'w38q', who: SSApp.me(), inAt: null, inTotal: 150, inWant: 150, events: [], sales: 300, refunds: 0, outTotal: 450, left: 450, toSafe: 0, closeAt: now, closedBy: SSApp.me(), expected: 450, diff: 0 });
      SSApp.save(true); return 'ok'; });
    await go('#/till', 'manager');
    const sb = page.locator('main .tillresult .safebig');
    ok(ok9 === 'ok' && await sb.count() === 1 && /^Drop large bills to the safe: more than \$300\.00 stays in the drawer\.$/.test(flat(await sb.innerText())), '9. ' + (await sb.count() ? flat(await sb.innerText()) : ok9 + ': no line'));
  });

  // ---------- 10. Drawer counts ----------
  await step('10', async () => {
    await set(() => { const s = SSApp.state(), A = s.shifts.team[s.site].find(x => x.n === 'Alex (sample)');
      s.shifts.punches[s.site] = ['2026-12-24', '2026-11-12'].map(d => ({ id: 'w38d' + d, pid: A.id, who: A.n, in: new Date(d + 'T09:00:00').toISOString(), out: new Date(d + 'T17:00:00').toISOString(), via: 'tablet' }));
      SSApp.save(true); });
    await go('#/drawerlog', 'owner');
    const wl = page.locator('main .drawerwk7');
    ok(await wl.count() === 1 && /^Last 7 days: \d+ days? counted( · \d+ not counted)? · net (even|unknown|\$[\d,.]+ (over|short))$/.test(flat(await wl.innerText())), '10. ' + (await wl.count() ? flat(await wl.innerText()) : 'no week line'));
    const sum = page.locator('main .drawersum');
    if (await sum.count()) ok(!/net\s*(·|$)/.test(flat(await sum.innerText())), '10. the header net is never blank: ' + flat(await sum.innerText()));
    const unnamed = await page.evaluate(() => [...document.querySelectorAll('main details.missfix > summary')].filter(s => !/ for /.test(s.getAttribute('aria-label') || '')).length);
    const n = await page.locator('main details.missfix > summary').count();
    ok(n >= 4 && unnamed === 0, '10. every late-count / reason fold names its day (' + n + ' folds)');
    ok(await page.locator('main details.missearlier').count() === 1 && !(await page.locator('main details.missearlier').evaluate(d => d.open)), '10. earlier days stay folded');
    await shot('mgr-w38-drawer');
  });

  // ---------- 11. Not a real shift ----------
  await step('11', async () => {
    await reset();
    const ids = await set(() => { const s = SSApp.state(), T = s.shifts.team[s.site], Sm = T.find(x => x.n === 'Sam (sample)'), J = T.find(x => x.n === 'Jordan (sample)');
      s.shifts.punches[s.site] = [
        { id: 'w38r', pid: Sm.id, who: Sm.n, in: new Date('2026-12-28T08:00:00').toISOString(), out: new Date('2026-12-28T08:30:00').toISOString(), via: 'tablet' },
        { id: 'w38j', pid: J.id, who: J.n, in: new Date('2026-12-28T09:00:00').toISOString(), out: new Date('2026-12-28T12:00:00').toISOString(), via: 'tablet' }];
      SSApp.save(true); return { j: J.id }; });
    await go('#/timesheets', 'manager');
    const rec = page.locator('main [data-pu="w38r"]');
    ok(await rec.locator('details.notreal').count() === 1, '11. a coworker\'s clock-in has "Not a real shift?"');
    await rec.locator('details.notreal > summary').click(); await page.waitForTimeout(200);
    await rec.locator('details.notreal button[type=submit]').click(); await page.waitForTimeout(400);
    ok(await page.evaluate(() => !SSApp.state().shifts.punches[SSApp.state().site].find(p => p.id === 'w38r').notReal), '11. no reason: not marked');
    await rec.locator('input[name=nrwhy]').fill('Test clock-in while setting up the tablet');
    await rec.locator('details.notreal button[type=submit]').click(); await page.waitForTimeout(900);
    const st = await page.evaluate(() => { const p = SSApp.state().shifts.punches[SSApp.state().site].find(x => x.id === 'w38r'); return { kept: !!p, nr: p && p.notReal, mins: SSShifts.minutesOf(p) }; });
    ok(st.kept && st.nr && st.mins === 0, '11. the record stays and counts 0 min: ' + JSON.stringify(st));
    const rt = flat(await page.locator('main [data-pu="w38r"]').innerText());
    ok(/Not a real shift \(not in pay\), by .*: Test clock-in while setting up the tablet/.test(rt) && /Not a real shift: 0 h in pay/.test(rt), '11. who, when and why on the record: ' + rt.slice(0, 220));
    await shot('mgr-w38-notreal');
    await page.locator('main [data-pu="w38r"] button', { hasText: 'Count it in pay again' }).click(); await page.waitForTimeout(800);
    ok(await page.evaluate(() => SSShifts.minutesOf(SSApp.state().shifts.punches[SSApp.state().site].find(x => x.id === 'w38r')) === 30), '11. Count it in pay again: 30 min');
    ok(/Counted in pay again, by /.test(flat(await page.locator('main [data-pu="w38r"]').innerText())), '11. and that is kept too');
    // a manager's own clock-in: not offered; a mark by themselves never counts
    await page.evaluate(id => { SSApp.state().shifts.punches[SSApp.state().site].find(x => x.id === 'w38j').notReal = { by: 'Jordan', byId: id, at: new Date().toISOString(), why: 'x' }; }, ids.j);
    ok(await page.evaluate(() => SSShifts.minutesOf(SSApp.state().shifts.punches[SSApp.state().site].find(x => x.id === 'w38j')) === 180), '11. a mark on your own clock-in never takes it out of pay');
  });

  ok(errs.length === 0, 'no page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close(); done();
})().catch(e => { console.log('FAIL crashed: ' + (e && e.stack || e)); process.exit(1); });
function done(){ console.log(fails ? fails + ' failed' : 'All passed'); process.exit(fails ? 1 : 0); }
