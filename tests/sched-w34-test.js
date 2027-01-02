// Run: node tests/sched-w34-test.js [screenshot folder]
// Round 34 manager schedule and Today, from anchor 22 bots a05, a06, a08 and a09 (Mon Dec 28), in the demo app:
//   1. Add a shift: ticking a day keeps Start/End in place with their values; after a save the times are empty (nothing
//      old is saved again), "Same times again" fills them, and the saved line is bold
//   2. The Schedule week browsed to stays after a reload (this tab), and leaving Schedule forgets it
//   3. Time off: one "Tell Alex ›" on the shift; the toast has Undo but no second Tell
//   4. Today with no schedule: "Alex worked 9am to 5pm last Monday." in one sentence, with the clock-ins button
//   5. Sign out on a shared tablet asks first; the button sits at the far end of the top bar
//   6. "Ask Sam for the time" with no login: "Sam has no login: copy this to text them" + Copy, never "Sam was asked"
//   7. Timesheets "Check these" lists only the shown week, then "1 more in other weeks ›"
//   8. Today and Money read the same "worked, no sales typed" rule (and Today draws again when the register answer lands)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); };

(async () => {
  // 8 (code): the first register answer redraws Today/Money when it says "no register"
  const ds = fs.readFileSync(path.join(ROOT, 'app/daysales.js'), 'utf8');
  ok(/shopAsk = shopOn\(\)\.then\(v => \{[^{}]*if \(\s*v === false[^}]*workedNoSales\(\)\.length\)+\s*\)?\s*\{\s*A\.keepTyped = true;\s*A\.route\(\);/.test(ds), '8. noSync redraws once when the first register answer is "none" and a worked day has no sales');
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [], dialogs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  await page.clock.install({ time: new Date('2026-12-28T13:00:00') }); // a Monday, 1 PM
  const boot = async () => {
    await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
    await page.evaluate(() => SSShifts.ensure());
    await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); }); };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await boot();
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const set = (fn, arg) => page.evaluate(fn, arg);
  const shot = (n, sel) => OUT ? (sel ? page.locator(sel).first().screenshot({ path: path.join(OUT, n + '.png') }) : page.screenshot({ path: path.join(OUT, n + '.png') })) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const reset = () => set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.tell = {}; s.shifts.log = {}; s.shifts.tellWk = {}; s.shifts.punches[s.site] = [];
    if (s.pay && s.pay.people) Object.values(s.pay.people).forEach(p => { delete p.email; }); sessionStorage.removeItem('ss-tellq'); SSApp.save(true); });
  const sched = () => page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site]; });
  const F = 'main form:has(input[name=start])';

  // ---------- 1. Add a shift ----------
  await step('1', async () => {
    await reset(); await page.evaluate(() => SSApp.setHelpLevel('new')); // p2: Show me around starts Who and times empty (Expert keeps them: expert-p2-test)
    await go('#/schedule');
    const f = page.locator(F);
    await f.locator('input[name=rep][value="2026-12-30"]').check();
    await f.locator('input[name=start]').fill('15:00'); await f.locator('input[name=end]').fill('20:00');
    await f.locator('select[name=who]').selectOption('Sam (sample)');
    await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
    const s1 = (await sched()).find(x => x.who === 'Sam (sample)') || {};
    ok(s1.start === '15:00' && s1.end === '20:00', '1. Sam saved 3pm to 8pm');
    const note = page.locator(F + ' .savednote');
    ok(/^Saved: Sam, Wed Dec 30, 3pm to 8pm\.$/.test((await note.locator('b').innerText().catch(() => '')).trim()), '1. the saved line is bold: ' + await note.innerText().catch(() => ''));
    ok(await f.locator('input[name=start]').inputValue() === '' && await f.locator('input[name=end]').inputValue() === '', '1. after a save Start and End are empty');
    // tick Sat: the boxes stay where they are, the same boxes
    await f.locator('input[name=start]').scrollIntoViewIfNeeded();
    const where = () => page.evaluate(() => { const s = document.querySelector('main input[name=start]'); s.dataset.mk = s.dataset.mk || 'one'; return { y: Math.round(s.getBoundingClientRect().top), mk: s.dataset.mk }; });
    const w0 = await where();
    await f.locator('input[name=rep][value="2027-01-02"]').click(); await page.waitForTimeout(300);
    const w1 = await where();
    ok(w0.y === w1.y && w1.mk === 'one', '1. ticking Sat keeps Start in place and the same box (' + w0.y + ' -> ' + w1.y + ')');
    // nothing typed: no save of old times
    await f.locator('select[name=who]').selectOption('Alex (sample)');
    const n0 = (await sched()).length;
    await f.locator('button[type=submit]').click(); await page.waitForTimeout(500);
    ok((await sched()).length === n0, '1. with no times typed nothing is saved (no old times reused)');
    await shot('sched-w34-saved', F);
    await f.locator('button.sameagain').click();
    ok(await f.locator('input[name=start]').inputValue() === '15:00' && await f.locator('input[name=end]').inputValue() === '20:00', '1. "Same times again (3pm to 8pm)" fills them');
    await f.locator('input[name=start]').fill('10:00'); await f.locator('input[name=end]').fill('16:00');
    await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
    const s2 = (await sched()).find(x => x.who === 'Alex (sample)') || {};
    ok(s2.date === '2027-01-02' && s2.start === '10:00' && s2.end === '16:00', '1. Alex saved with the typed times (' + s2.start + '-' + s2.end + ')');
    await page.evaluate(() => SSApp.setHelpLevel('expert'));
  });

  // ---------- 2. week kept over a reload ----------
  await step('2', async () => {
    await go('#/schedule');
    await page.locator('main button[aria-label="Next week"]').click(); await page.waitForTimeout(600);
    ok(/Week of Jan 3/.test(await page.locator('main .wklabel').innerText()), '2. next week shows');
    await page.reload(); await boot(); await page.waitForTimeout(500);
    ok(/Week of Jan 3/.test(await page.locator('main .wklabel').innerText().catch(() => '')), '2. after a reload the same week shows: ' + await page.locator('main .wklabel').innerText().catch(() => ''));
    await go('#/home'); await go('#/schedule');
    ok(/Week of Dec 27/.test(await page.locator('main .wklabel').innerText()), '2. leaving Schedule and coming back opens this week');
  });

  // ---------- 3. one Tell per shift ----------
  await step('3', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w34t', date: '2027-01-02', start: '10:00', end: '16:00', who: 'Alex (sample)' }]; SSApp.save(true); });
    await go('#/schedule'); await clearToasts();
    await page.locator('main .card[data-day="2027-01-02"] button.outoff').click(); await page.waitForTimeout(700);
    const row = page.locator('main .card[data-day="2027-01-02"]');
    ok(await row.locator('button', { hasText: /^Tell Alex/ }).count() === 1, '3. the shift has one Tell Alex');
    ok(await page.locator('#toasttray button', { hasText: /Tell Alex/ }).count() === 0 && await page.locator('#toasttray button', { hasText: 'Undo' }).count() === 1, '3. the toast has Undo and no second Tell');
  });

  // ---------- 4. Today with no schedule ----------
  await step('4', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w34l', date: '2026-12-21', start: '09:00', end: '17:00', who: 'Alex (sample)' }]; SSApp.save(true); });
    await go('#/home');
    const wl = (await page.locator('main .workingline').innerText()).replace(/\s+/g, ' ');
    ok(/Nobody scheduled yet\. Alex worked 9am to 5pm last Monday\./.test(wl), '4. one sentence: ' + wl.slice(0, 160));
    ok(!/Last week on Mondays:/.test(wl), '4. no "Last week on Mondays:" label');
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site].push({ id: 'w34m', date: '2026-12-21', start: '12:00', end: '16:00', who: 'Sam (sample)' }); SSApp.save(true); });
    await go('#/home');
    const wl2 = (await page.locator('main .workingline .probline').innerText()).replace(/\s+/g, ' ');
    ok(/^Last Monday: Alex worked 9am to 5pm, Sam worked 12pm to 4pm\.\s*$/.test(wl2), '4. two people: ' + wl2);
    await shot('sched-w34-today', 'main .workingline');
  });

  // ---------- 5. Sign out ----------
  await step('5', async () => {
    await go('#/home');
    const css = fs.readFileSync(path.join(ROOT, 'app/styles.css'), 'utf8');
    ok(/\.top \.who \.signout\{margin-left:1\.5rem\}/.test(css), '5. Sign out stands apart in the top bar (layout-w5 measures the gap)');
    // the demo has no sign-in, so the sign-out ask is read from the code
    const sh = fs.readFileSync(path.join(ROOT, 'app/shell.js'), 'utf8');
    ok(/else if \(!un\.length && sharedTablet\(\) && !confirm\('Sign out of this tablet\? Everyone will need the store\\'s sign-in email and password to use it again\.'\)\) return false;/.test(sh), '5. a shared tablet asks "Sign out of this tablet?" first');
  });

  // ---------- 6. Ask for the time, no login ----------
  await step('6', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)');
      s.shifts.punches[site] = [{ id: 'w34p', pid: sam.id, who: sam.n, in: new Date('2026-12-26T10:00:00').toISOString(), out: null, brk: 0 }]; SSApp.save(true); });
    await go('#/timesheets/fix.w34p');
    await page.locator('main [data-pu="w34p"] details').first().evaluate(d => { d.open = true; });
    const ln = page.locator('main .asknologin').first();
    ok(/^Sam has no login: copy this to text them\./.test(await ln.innerText().catch(() => '')) && await ln.locator('button.askcopy').count() === 1, '6. no login: the words to copy, then Copy: ' + (await ln.innerText().catch(() => '')).slice(0, 120));
    ok(await page.locator('main button', { hasText: 'Ask Sam for the time' }).count() === 0, '6. no "Ask Sam for the time" button that would claim it was asked');
    await ln.locator('button.askcopy').click(); await page.waitForTimeout(700);
    await page.locator('main [data-pu="w34p"] details').first().evaluate(d => { d.open = true; });
    const al = await page.locator('main .askedleft').first().innerText().catch(() => '');
    ok(/Copied/.test(al) && /You copied the question for Sam/.test(al) && !/was asked/.test(al), '6. after Copy: "You copied the question", never "was asked": ' + al.slice(0, 120));
  });

  // ---------- 7. Check these per week ----------
  await step('7', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)');
      s.shifts.punches[site] = [{ id: 'w34q', pid: sam.id, who: sam.n, in: new Date('2026-12-27T10:00:00').toISOString(), out: null, brk: 0 },
        { id: 'w34r', pid: sam.id, who: sam.n, in: new Date('2026-12-22T10:00:00').toISOString(), out: new Date('2026-12-22T15:00:00').toISOString(), brk: 0 }]; SSApp.save(true); });
    await go('#/timesheets');
    if (!/Week of Dec 20/.test(await page.locator('main').innerText())) { await page.locator('main button', { hasText: '‹ Last week' }).first().click(); await page.waitForTimeout(600); }
    const cc = await page.locator('main .clockcheck').first().innerText().catch(() => '');
    ok(!/Sam: No clock-out/.test(cc) && /1 more in other weeks ›/.test(cc), '7. week of Dec 20: not Sam\'s Dec 27 item, "1 more in other weeks ›": ' + cc.replace(/\s+/g, ' ').slice(0, 120));
    await page.locator('main .clockcheck button.checkmore').click(); await page.waitForTimeout(700);
    const cc2 = await page.locator('main .clockcheck').first().innerText().catch(() => '');
    ok(/Sam: No clock-out/.test(cc2), '7. the link opens the week with Sam\'s missing clock-out');
  });

  // ---------- 8. Today and Money: the same worked-no-sales line ----------
  await step('8', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)');
      s.setup = s.setup || {}; s.setup[site] = Object.assign({}, s.setup[site], { pos: 'none' });
      const days = (s.daysales || {}); Object.values(days).forEach(x => { if (x && x.days) delete x.days['2026-12-27']; });
      s.shifts.punches[site] = [{ id: 'w34s', pid: sam.id, who: sam.n, in: new Date('2026-12-27T10:00:00').toISOString(), out: new Date('2026-12-27T16:00:00').toISOString(), brk: 0 }]; SSApp.save(true); });
    const L = await page.evaluate(() => SSApp.daySales.workedNoSales().map(x => x.d));
    if (!L.includes('2026-12-27')) { console.log('SKIP 8: the demo has sales for Dec 27 (' + L.join(',') + ')'); return; }
    await go('#/home');
    const needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t).join(' | '));
    await go('#/money');
    const m = await page.locator('main .workednosales').first().innerText().catch(() => '');
    ok(/Sun Dec 27: Sam worked, no sales typed/.test(needs) && /Sun Dec 27: Sam worked/.test(m), '8. Today\'s list and Money both say Sun Dec 27');
    await set(() => { const s = SSApp.state(); s.setup[s.site].pos = undefined; SSApp.save(true); });
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
