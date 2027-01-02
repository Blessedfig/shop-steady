// Run: node tests/sched-w30-test.js [screenshot folder]
// Round 30 schedule and manager day, from anchor 18 bots a04, a06, a08 and a09 (Sun Dec 27), in the demo app:
//   1. Add a shift: the save button says "Save shift"; each day's button names the day ("+ Tue shift"); a day's
//      button adds its day to the days already ticked
//   2. Time off, then Give to: "Tell Alex ›" and "Tell Sam ›" stay on the shift until told; a bar at the bottom
//      ("Not told yet: ...") stays on screen and sends them
//   3. Ask Sam for the time (no login): the "Copy the message" pop-up closes when the question is closed
//   4. Start this week from clock-ins: an empty day offers "Who usually works Sundays (last 4 weeks)"
//   5. Refund over the limit: a manager is told "Ask the owner", never "or the person in charge"
//   6. Opening alone not filled in: "Not filled in yet: call the owner" (with the emergency number); owner Needs you line
//   7. "Go" on Today's opening card opens #/checklists/open and scrolls to the list
//   8. Sales so far today with no register: "check the register's X report"
//   9. Store mode: who can't clock in (no PIN, no login), with Set a PIN; owner Needs you line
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
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const set = (fn, arg) => page.evaluate(fn, arg);
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const sched = () => page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site]; });
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const reset = () => set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.tell = {}; s.shifts.log = {}; s.shifts.tellWk = {}; s.shifts.punches[s.site] = [];
    if (s.pay && s.pay.people) Object.values(s.pay.people).forEach(p => { delete p.email; }); sessionStorage.removeItem('ss-tellq'); SSApp.save(true); });
  const dayCard = d => page.locator('main .grid.g3 > .card[data-day="' + d + '"]');
  const needs = () => page.evaluate(() => SSAreas.needsList().map(x => x.t));

  // ---------- 1. Save shift; "+ Tue shift"; ticked days kept ----------
  await step('1', async () => {
    await reset(); await go('#/schedule');
    const f = page.locator('form', { has: page.locator('h2', { hasText: 'Add a shift' }) });
    ok((await f.locator('button[type=submit]').innerText()).trim() === 'Save shift', '1. the form\'s button says "Save shift"');
    ok((await dayCard('2026-12-29').locator('button.addonday').innerText()).trim() === '+ Tue shift', '1. the day button says "+ Tue shift"');
    await dayCard('2027-01-02').locator('button.addonday').click(); await page.waitForTimeout(300);
    await dayCard('2026-12-29').locator('button.addonday').click(); await page.waitForTimeout(300);
    const on = await f.locator('input[name=rep]:checked').evaluateAll(xs => xs.map(x => x.value));
    ok(on.join() === '2026-12-29,2027-01-02', '1. Saturday stays ticked when Tuesday is tapped: ' + on.join());
    ok(/Days: Tue, Sat/.test(await f.locator('.daysline').innerText()), '1. "Days: Tue, Sat"');
    await f.locator('select[name=who]').selectOption('Alex (sample)');
    await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
    const s = await sched();
    ok(s.length === 2 && s.every(x => x.who === 'Alex (sample)'), '1. both days saved for Alex');
  });

  // ---------- 2. Tell buttons stay; the bottom bar ----------
  await step('2', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w30a', date: '2027-01-02', start: '10:00', end: '16:00', who: 'Alex (sample)' }]; SSApp.save(true); });
    await go('#/schedule');
    const sat = dayCard('2027-01-02');
    await sat.locator('button.outoff').click(); await page.waitForTimeout(700);
    ok(await sat.locator('button.shifttell', { hasText: 'Tell Alex' }).count() === 1, '2. after Time off: "Tell Alex ›" on the shift');
    await sat.locator('select.givepick').selectOption('Sam (sample)'); await page.waitForTimeout(800);
    const tb = await sat.locator('button.shifttell').allInnerTexts();
    ok(tb.some(t => /Tell Alex/.test(t)) && tb.some(t => /Tell Sam/.test(t)), '2. after Give to Sam: both Tell buttons stay: ' + tb.join(' | '));
    const bar = page.locator('main .tellbar');
    // fixw39: while both shift Tells are on screen the bar steps aside; read it scrolled away from the shift
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
    ok(await bar.count() === 1 && /Not told yet: Alex, Sam/.test(await bar.innerText()), '2. the bottom bar says who is not told: ' + (await bar.count() ? await bar.innerText() : 'none'));
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(200);
    const bb = await bar.boundingBox();
    ok(bb && bb.y > 400 && bb.y + bb.height < 844, '2. the bar stays on screen near the bottom (top ' + Math.round(bb ? bb.y : -1) + ')');
    const tabs = await page.locator('nav.side').boundingBox().catch(() => null);
    ok(!tabs || !bb || bb.y + bb.height <= tabs.y + 1, '2. the bar sits above the tabs');
    const fabs = await page.locator('.fab:visible, .notefab:visible').evaluateAll(xs => xs.map(x => x.getBoundingClientRect()).map(r => ({ y: r.top, b: r.bottom })));
    ok(!bb || fabs.every(r => r.b <= bb.y + 1 || r.y >= bb.y + bb.height - 1), '2. no round button covers the bar');
    await clearToasts(); await shot('sched-w30-tellbar');
    await bar.locator('button.tellbarbtn').click(); await page.waitForTimeout(800);
    const told = await page.evaluate(() => { const s = SSApp.state(); return (s.shifts.tell[s.site] || []).map(n => n.to); });
    ok(told.includes('Alex (sample)') && told.includes('Sam (sample)'), '2. the bar sends both notes: ' + told.join(', '));
    ok(await page.locator('main .tellbar').count() === 0 && await dayCard('2027-01-02').locator('button.shifttell').count() === 0, '2. once told, the bar and the Tell buttons go');
    // a week of new shifts: the bar offers "Tell everyone their new shifts"
    // (nobody told yet: once each shift is in a note they were sent, there is nothing left to tell)
    await set(() => { const s = SSApp.state(); s.shifts.tell = {}; s.shifts.tellWk = { [s.site]: { '2026-12-27': { at: new Date().toISOString() } } }; SSApp.save(true); });
    await go('#/schedule');
    ok(/Tell everyone their new shifts/.test(await page.locator('main .tellbar').innerText()), '2. new week shifts: the bar has "Tell everyone their new shifts"');
  });

  // ---------- 3. The no-login pop-up closes with the question ----------
  await step('3', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)');
      s.shifts.punches[site] = [{ id: 'w30f', pid: sam.id, who: sam.n, in: new Date('2026-12-26T09:02:00').toISOString(), brk: 0 }]; SSApp.save(true); });
    await go('#/home', 'manager');
    await page.locator('main .needs a', { hasText: 'Sam: no clock-out' }).click(); await page.waitForTimeout(1200);
    const rec = page.locator('main [data-pu="w30f"]');
    await clearToasts();
    await rec.locator('button.askleft').click(); await page.waitForTimeout(700);
    ok(/Sam has no login/.test(await toasts()), '3. asking Sam with no login shows the words to copy');
    await rec.locator('summary', { hasText: 'Fix times' }).evaluate(s => { s.parentNode.open = true; });
    const f = rec.locator('form').filter({ has: page.locator('input[name=out]') }).first();
    await f.locator('input[name=out]').fill('2026-12-26T18:00'); await f.locator('input[name=why]').fill('Sam said 6 PM');
    await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
    const t = (await toasts()).replace(/\s+/g, ' ');
    ok(/Your question to Sam is closed/.test(t) && !/has no login/.test(t), '3. after the fix only "closed" shows, the copy pop-up is gone: ' + t.slice(0, 120));
  });

  // ---------- 4. Who usually works Sundays ----------
  await step('4', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), site = s.site, T = s.shifts.team[site], sam = T.find(p => p.n === 'Sam (sample)'), alex = T.find(p => p.n === 'Alex (sample)');
      const pu = (id, p, d, a, z) => ({ id, pid: p.id, who: p.n, in: new Date(d + 'T' + a + ':00').toISOString(), out: new Date(d + 'T' + z + ':00').toISOString(), brk: 0 });
      // last week: Alex on Monday only (nobody last Sunday); Sam on the Sundays before that
      s.shifts.punches[site] = [pu('m1', alex, '2026-12-21', '10:00', '16:00'), pu('u1', sam, '2026-12-13', '11:00', '17:00'), pu('u2', sam, '2026-12-06', '11:00', '17:00')]; SSApp.save(true); });
    await go('#/schedule');
    await page.locator('main .fromclock button', { hasText: 'Start this week' }).click(); await page.waitForTimeout(300);
    const box = page.locator('main .fromclockask');
    const ut = (await box.locator('.usualadd').innerText()).replace(/\s+/g, ' ');
    ok(/Who usually works Sundays \(last 4 weeks\): Sam Sun 11am to 5pm/i.test(ut), '4. an empty Sunday offers who usually works Sundays: ' + ut);
    ok(!(await box.locator('input.fromusual').isChecked()), '4. not ticked until the manager ticks it');
    await box.locator('input.fromusual').check(); await box.locator('button.fromclockyes').click(); await page.waitForTimeout(800);
    const s = await sched();
    ok(s.some(x => x.date === '2026-12-27' && x.who === 'Sam (sample)' && x.start === '11:00') && s.some(x => x.date === '2026-12-28' && x.who === 'Alex (sample)'), '4. Sunday (Sam) and Monday (Alex) are added: ' + s.map(x => x.date + ' ' + x.who).join(', '));
  });

  // ---------- 5. Refund over the limit, a manager ----------
  await step('5', async () => {
    await go('#/away/refund', 'manager');
    const card = page.locator('main .away-ans');
    for (const [g, t] of [['Did they buy it here?', 'Yes'], ['How is it?', 'Like new or unopened'], ['When did they buy it?', /^In the last/], ['Proof they bought it here?', /^Receipt/], ['How did they pay?', 'Card']])
      await card.locator('.seg[aria-label="' + g + '"] button', { hasText: t }).first().click();
    await page.waitForTimeout(300);
    const amt = page.locator('main input[aria-label="Amount in dollars"]');
    await amt.fill('42.80'); await page.locator('main button.chkbtn').click(); await page.waitForTimeout(700);
    const t = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    ok(/Ask the owner before you say yes|Ask [A-Z][a-z]+ before you say yes/.test(t) && !/or the person in charge/.test(t), '5. a manager over the limit: "Ask the owner", not "or the person in charge"');
    await page.locator('main button', { hasText: /^Undo/ }).first().click().catch(() => {});
    await go('#/away/refund', 'staff');
  });

  // ---------- 6. Opening alone not filled in ----------
  await step('6', async () => {
    await set(() => { const s = SSApp.state(); (s.shifts.openNote = s.shifts.openNote || {})[s.site] = {}; s.handbook = s.handbook || {}; const hb = s.handbook[s.site] = s.handbook[s.site] || {};
      hb.away = Object.assign({}, hb.away, { phone: '555-0142' }); SSApp.save(true); });
    await go('#/checklists', 'manager');
    const sum = (await page.locator('main .openalone > summary').innerText()).replace(/\s+/g, ' ');
    ok(/Not filled in yet: call the owner at 555-0142\./.test(sum), '6. the folded box says it is not filled in, with the number: ' + sum);
    await go('#/home', 'owner');
    ok((await needs()).some(t => /^Opening alone isn't filled in yet/.test(t)), '6. owner Needs you: "Opening alone isn\'t filled in yet"');
    await go('#/home', 'manager');
    ok(!(await needs()).some(t => /^Opening alone isn't filled in/.test(t)), '6. not on a manager\'s list');
    await set(() => { const s = SSApp.state(); s.shifts.openNote[s.site] = { key: 'Back door, key in the lockbox' }; SSApp.save(true); });
    await go('#/home', 'owner');
    ok(!(await needs()).some(t => /^Opening alone/.test(t)), '6. filled in: the line goes');
  });

  // ---------- 7. Go: Open the store ----------
  await step('7', async () => {
    await go('#/home', 'manager');
    const href = await page.evaluate(() => { const a = document.querySelector('main .nextup a.nextgo'); return a ? a.getAttribute('href') : ''; });
    if (/^#\/checklists/.test(href)) ok(href === '#/checklists/open', '7. Today\'s opening card links to #/checklists/open: ' + href);
    await go('#/checklists/open', 'manager'); await page.waitForTimeout(300);
    const y = await page.evaluate(() => { const c = document.querySelector('main .cl-progress'); return c ? c.closest('.card').getBoundingClientRect().top : -999; });
    ok(y > -10 && y < 200, '7. #/checklists/open scrolls to the opening list (top ' + Math.round(y) + ')');
    ok(await page.locator('main .seg button[data-part="open"][aria-pressed="true"]').count() === 1, '7. the opening list is the one shown');
    await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(500);
    ok(await page.locator('main .seg button[data-part="close"][aria-pressed="true"]').count() === 1, '7. tapping Closing there still switches lists');
    await page.locator('main .seg button[data-part="open"]').click(); await page.waitForTimeout(300);
  });

  // ---------- 8. Sales so far today ----------
  await step('8', async () => {
    // a store whose register sends nothing in (as in the a08 report): setup says no POS link
    const x = await page.evaluate(async () => { const s = SSApp.state(); s.setup = s.setup || {}; const was = s.setup[s.site]; s.setup[s.site] = Object.assign({}, was, { pos: 'none' });
      const r = await SSApp.daySales.soFar(); s.setup[s.site] = was; return r && r.t; });
    ok(/^Sales so far today: (Shopify isn't linked: see Orders › Today in Shopify POS|check your register's daily report \(X report\)), and type today's total at close\./.test(x || ''), '8. the line points to the register\'s X report: ' + x);
  });

  // ---------- 9. Who can't clock in ----------
  await step('9', async () => {
    await reset();
    await set(() => { const S = SSApp.state(); S.shifts.team[S.site].forEach(p => { if (/^Sam/.test(p.n)) delete p.pinHash; else if (p.tier !== 'owner') p.pinHash = 'x' + p.id; }); SSApp.save(true); });
    await go('#/home', 'owner');
    const L = await needs();
    ok(L.some(t => /^Sam can't clock in on the tablet: no PIN$/.test(t)), '9. owner Needs you: "Sam can\'t clock in on the tablet: no PIN": ' + L.filter(t => /clock in/.test(t)).join(' | '));
    await go('#/home', 'manager');
    ok(!(await needs()).some(t => /can't clock in on the tablet/.test(t)), '9. not on a manager\'s list');
    await go('#/kiosk', 'owner'); await page.waitForTimeout(500);
    const nb = page.locator('main .noclock');
    ok(await nb.count() === 1 && /Sam can't clock in on the tablet: no PIN\./.test(await nb.innerText()), '9. before store mode goes on: who can\'t clock in');
    ok(await nb.locator('button.noclockpin').count() === 1 && await page.locator('main input[type=password]').count() === 0, '9. a Set a PIN button, and no password box until tapped');
    await nb.locator('button.noclockpin').click(); await page.waitForTimeout(200);
    await nb.locator('.pinbox input[name=pin]').fill('4826'); await nb.locator('.pinbox button[type=submit]').click(); await page.waitForTimeout(800);
    const has = await page.evaluate(() => { const S = SSApp.state(); return !!S.shifts.team[S.site].find(p => /^Sam/.test(p.n)).pinHash; });
    ok(has, '9. Set a PIN saves Sam\'s PIN right there');
    // a linked login with phone clock-in counts as able to clock in
    await set(() => { const S = SSApp.state(), sam = S.shifts.team[S.site].find(p => /^Sam/.test(p.n)); delete sam.pinHash; const pay = S.pay || (S.pay = {}); pay.people = pay.people || {};
      (pay.people[sam.id] = pay.people[sam.id] || {}).email = 'sam@example.com'; SSApp.save(true); });
    await go('#/home', 'owner');
    ok(!(await needs()).some(t => /can't clock in/.test(t)), '9. Sam with a linked login is not listed');
    await reset();
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
function done(){ console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
