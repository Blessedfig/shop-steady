// Run: node tests/mgr7-w27-test.js [screenshot folder]
// Round 27 manager day, from anchor 15 bots a04, a05, a08 and a09 (Sun Dec 27), in the demo app:
//   1. Schedule: "+ Add shift" opens Add a shift under that day with only that day ticked; it goes back after a save
//      or Close. An empty day is one line: "No shifts · + Add shift".
//   2. A Tell note whose day a later note covers says "(replaced)"
//   3. Today on an empty week: "Probably working today (from last week): Alex 9am to 5pm, ..."
//   4. Refund limits: clerk and manager side by side for a manager, no "raise the limit" tip; the refund verdict
//      follows the amount as typed, and a redraw keeps the typed amount
//   5. Count-out: a manager writes a note "for the owner"
//   6. "Tell everyone their new shifts": people with no login are not called sent
//   7. Bottom bar: Note to the owner opened from People lights People
//   8. "Nobody yet: ..." is one piece with its days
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
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const sched = () => page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site]; });
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const reset = () => set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.tell = {}; s.shifts.log = {}; s.shifts.tellWk = {}; s.shifts.punches[s.site] = []; sessionStorage.removeItem('ss-tellq'); SSApp.save(true); });
  const dayCard = d => page.locator('main .grid.g3 > .card[data-day="' + d + '"]');

  // ---------- 1. Add a shift under the day ----------
  await step('1', async () => {
    await reset();
    await go('#/schedule');
    const f = page.locator('form', { has: page.locator('h2', { hasText: 'Add a shift' }) });
    const tue = dayCard('2026-12-29');
    ok(/^No shifts · \+ Tue shift$/.test((await tue.locator('.emptyline').innerText()).trim()), '1. an empty day is one line: ' + (await tue.locator('.emptyline').innerText()).trim());
    ok(await page.locator('main button.addonday').count() === 7, '1. each day from today has "+ Add shift"');
    await f.locator('input[name=rep][value="2026-12-27"]').check(); // a stray tick from before
    await tue.locator('button.addonday').click(); await page.waitForTimeout(400);
    ok(await tue.locator('form.inday').count() === 1, '1. the form opens inside Tuesday');
    ok(/Add a shift on Tue Dec 29/.test(await f.locator('h2').innerText()), '1. it says which day');
    const on = await f.locator('input[name=rep]:checked').evaluateAll(xs => xs.map(x => x.value));
    ok(on.join() === '2026-12-27,2026-12-29', '1. Tuesday is added to the day already ticked (w30): ' + on.join());
    await f.locator('input[name=rep][value="2026-12-27"]').evaluate(x => { x.checked = false; x.dispatchEvent(new Event('change', { bubbles: true })); });
    ok(await page.evaluate(() => document.activeElement && document.activeElement.name === 'start'), '1. Start has the focus');
    const box = await f.boundingBox();
    ok(box && box.y > -5 && box.y < 844, '1. the form is in view (top at ' + Math.round(box ? box.y : -1) + ')');
    await shot('mgr7-w27-inday');
    await f.locator('input[name=start]').fill('10:00'); await f.locator('input[name=end]').fill('14:00');
    await f.locator('select[name=who]').selectOption('Alex (sample)');
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(500); // a sync redraw keeps it open there
    ok(await dayCard('2026-12-29').locator('form.inday').count() === 1, '1. a redraw keeps it under Tuesday');
    await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
    const s = await sched();
    ok(s.length === 1 && s[0].date === '2026-12-29' && s[0].who === 'Alex (sample)', '1. the shift is saved on Tuesday');
    ok(await page.locator('main .grid.g3 form').count() === 0 && await f.count() === 1, '1. after the save the form is back at its place');
    await dayCard('2026-12-30').locator('button.addonday').click(); await page.waitForTimeout(300);
    ok(await dayCard('2026-12-30').locator('form.inday').count() === 1, '1. Wednesday opens it there');
    await f.locator('button.addclose').click(); await page.waitForTimeout(300);
    ok(await page.locator('main .grid.g3 form').count() === 0 && /^Add a shift$/.test(await f.locator('h2').innerText()), '1. Close puts it back');
  });

  // ---------- 8. "Nobody yet" in one piece ----------
  await step('8', async () => {
    const cov = page.locator('main .covered');
    const t = (await cov.innerText()).replace(/\s+/g, ' ');
    ok(/^Nobody yet: Sun Dec 27, Mon Dec 28, Wed Dec 30/.test(t) && await cov.locator('b').count() === 1 && /^Nobody yet: Sun/.test(await cov.locator('b').innerText()), '8. the days are in the same piece as "Nobody yet": ' + t);
  });

  // ---------- 2 + 6. Tell everyone; replaced notes; no login ----------
  await step('2', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), site = s.site, T = s.shifts.team[site], alex = T.find(x => x.n === 'Alex (sample)');
      s.shifts.sched[site] = [{ id: 'w27a', date: '2027-01-02', start: '10:00', end: '16:00', who: 'Alex (sample)' }, { id: 'w27b', date: '2026-12-29', start: '10:00', end: '16:00', who: 'Alex (sample)' },
        { id: 'w27c', date: '2026-12-30', start: '12:00', end: '17:00', who: 'Sam (sample)' }];
      s.shifts.tellWk = { [site]: { '2026-12-27': { at: new Date().toISOString() } } };
      const pay = s.pay || (s.pay = {}); pay.people = pay.people || {}; // Alex has a login; Sam doesn't (Jordan is the demo manager)
      (pay.people[alex.id] = pay.people[alex.id] || {}).email = 'alex@example.com';
      SSApp.save(true); });
    await go('#/schedule');
    await clearToasts();
    await page.locator('main button.tellall').click(); await page.waitForTimeout(700);
    const tt = (await toasts()).replace(/\s+/g, ' ');
    ok(/Sent to Alex\./.test(tt) && /Sam has no login yet: print or text the schedule, or link their logins/.test(tt) && !/Sent to[^.]*Sam/.test(tt), '6. only people with a login count as sent: ' + tt);
    ok(await page.locator('#toasttray button', { hasText: 'Link their logins' }).count() === 1, '6. a link to their logins');
    await clearToasts();
    const notes = await page.evaluate(() => { const s = SSApp.state(); return s.shifts.tell[s.site].map(n => n.to + '|' + (n.days || []).join(',')); });
    ok(notes.some(n => /^Alex.*\|2026-12-29,2027-01-02$/.test(n)), '2. the week note keeps its days: ' + notes.join(' / '));
    // Alex asks for Saturday off; the manager approves it
    await page.evaluate(() => SSApp.offAnswer({ id: 'w27k', off: '2027-01-02', by: 'Alex (sample)' }, true, ''));
    await page.waitForTimeout(700);
    await go('#/schedule');
    await page.locator('main details.tellsent summary').click(); await page.waitForTimeout(200);
    const lis = await page.locator('main details.tellsent li').allInnerTexts();
    const wkNote = lis.find(x => /Your shifts for the week/.test(x) && /^Alex/.test(x)) || '';
    ok(/\(Sat Jan 2 changed later\)/.test(wkNote), '2. the week note says Saturday changed: ' + wkNote);
    ok(!lis.some(x => /approved/.test(x) && /replaced|changed later/.test(x)), '2. the approval itself is not marked');
    // a "You work" note that a time change replaces in full
    await set(() => { const s = SSApp.state(), site = s.site, T = s.shifts.team[site], sam = T.find(x => x.n === 'Sam (sample)');
      const at = Date.now(); s.shifts.tell[site].unshift({ id: 't1', to: sam.n, pid: sam.id, text: 'Schedule change: your shift Wed Dec 30 is now 1 PM to 5 PM (was 12 PM to 5 PM). From Max.', at: new Date(at).toISOString(), days: ['2026-12-30'] });
      SSApp.save(true); });
    await go('#/schedule');
    await page.locator('main details.tellsent summary').click(); await page.waitForTimeout(200);
    const samOld = page.locator('main details.tellsent li', { hasText: /^Sam: Your shifts/ });
    ok(await samOld.locator('s').count() === 1 && /\(replaced\)/.test(await samOld.innerText()), '2. Sam\'s week note is struck through: (replaced)');
    await shot('mgr7-w27-replaced');
  });

  // ---------- 3. Today on an empty week ----------
  await step('3', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), site = s.site;
      s.shifts.sched[site] = [{ id: 'w27p', date: '2026-12-20', start: '09:00', end: '17:00', who: 'Alex (sample)' }, { id: 'w27q', date: '2026-12-20', start: '10:00', end: '16:00', who: 'Sam (sample)' },
        { id: 'w27r', date: '2026-12-21', start: '10:00', end: '16:00', who: 'Jordan (sample)' }];
      SSApp.save(true); });
    await go('#/home', 'manager');
    const pl = (await page.locator('main .workingline .probline').innerText().catch(() => '')).replace(/\s+/g, ' ');
    ok(/^Last [A-Z][a-z]+day: Alex worked 9am to 5pm, Sam worked 10am to 4pm\.\s*$/.test(pl), '3. Today says who probably works: ' + pl);
    ok(!/Jordan/.test(pl), '3. only last week\'s same day');
    await go('#/home', 'staff');
    ok(await page.locator('main .probline').count() === 0, '3. not for staff');
    // no schedule last week: from last week's clock-ins that day
    await set(() => { const s = SSApp.state(), site = s.site, T = s.shifts.team[site], sam = T.find(x => x.n === 'Sam (sample)');
      s.shifts.sched[site] = []; s.shifts.punches[site] = [{ id: 'w27z', pid: sam.id, who: sam.n, in: new Date('2026-12-20T10:07:00').toISOString(), out: new Date('2026-12-20T15:52:00').toISOString(), brk: 0 }]; SSApp.save(true); });
    await go('#/home', 'manager');
    // fixw37 (anchor 25, a08): last week's clock-ins are one "Last week:" line (it replaces the one-day guess)
    const pl2 = (await page.locator('main .workingline .lastwk').innerText().catch(() => '')).replace(/\s+/g, ' ');
    ok(/^Usually here \(from last week\): Sam Sun 10am to 3:45pm\.\s*$/.test(pl2), '3. from last week\'s clock-ins when there was no schedule: ' + pl2);
    ok(await page.locator('main .workingline .fromclock button').count() === 1, '3. next to the one-tap "Start this week" button');
    await shot('mgr7-w27-probably');
    await reset();
  });

  // ---------- 4. Refund limits ----------
  await step('4', async () => {
    await go('#/away', 'manager');
    const lt = page.locator('main .mylimits table.limtable');
    ok(await lt.count() === 1, '4. the manager sees a limits table');
    const head = (await lt.locator('thead').innerText()).replace(/\s+/g, ' ');
    const row = (await lt.locator('tbody tr').first().innerText()).replace(/\s+/g, ' ');
    ok(/A clerk/.test(head) && /You \(manager\)/.test(head) && /Refunds and returns[^$]*\$25\.00 \$25\.00/.test(row), '4. clerk and manager side by side: ' + head + ' / ' + row);
    ok(!/raise the limit/.test(await page.locator('main').innerText()), '4. no "raise the limit" tip for a manager');
    await go('#/away', 'owner');
    const hasTip = /raise the limit/.test(await page.locator('main').innerText());
    const anyLog = await page.evaluate(() => { const s = SSApp.state(); return !!(((s.handbook || {})[s.site] || {}).awayLog || []).length; });
    ok(hasTip || !anyLog, '4. the owner still gets the tip (when there is a list)');
    await go('#/away/refund', 'manager');
    const card = page.locator('main .away-ans');
    for (const [g, t] of [['Did they buy it here?', 'Yes'], ['How is it?', 'Like new or unopened'], ['When did they buy it?', /^In the last/], ['Proof they bought it here?', /^Receipt/], ['How did they pay?', 'Card']])
      await card.locator('.seg[aria-label="' + g + '"] button', { hasText: t }).first().click();
    await page.waitForTimeout(300);
    const amt = card.locator('input[aria-label="Amount in dollars"]');
    await amt.click(); await amt.pressSequentially('62.50'); await page.waitForTimeout(200);
    const pin = (await page.locator('main .retpin').innerText()).replace(/\s+/g, ' ');
    ok(/Over your limit/.test(pin) && !/You can do this/.test(pin), '4. typing $62.50 turns the verdict to over the limit before Check: ' + pin);
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(500);
    ok(await page.locator('main input[aria-label="Amount in dollars"]').inputValue() === '62.50', '4. a redraw keeps the typed amount');
    ok(/Over your limit/.test(await page.locator('main .retpin').innerText()), '4. and its verdict');
    await page.locator('main input[aria-label="Amount in dollars"]').fill('20'); await page.waitForTimeout(200);
    ok(/You can do this/.test(await page.locator('main .retpin').innerText()), '4. $20 says you can do this');
    await page.locator('main input[aria-label="Amount in dollars"]').fill(''); await page.waitForTimeout(100);
  });

  // ---------- 5. Count-out note for the owner ----------
  await step('5', async () => {
    const lim = async (tier, who) => {
      await set(([who]) => { const S = SSApp.state(), site = S.site; SSApp.tillSeedDemo && SSApp.tillSeedDemo(); const t = S.till.sites[site]; t.allow = 5; t.float = 150;
        S.till.trained = S.till.trained || {}; S.till.trained[SSApp.me()] = true;
        t.sessions = [{ id: 'w27s', site, who: who || SSApp.me(), inAt: new Date(Date.now() - 5 * 36e5).toISOString(), inTotal: 150, inCount: {}, inWant: 150, events: [], sales: null, refunds: null }];
        SSApp.save(true); }, [who]);
      await go('#/till/out', tier);
      return (await page.locator('main .drawlimit').innerText().catch(() => '')).replace(/\s+/g, ' ');
    };
    const m = await lim('manager');
    ok(/write a note for the owner\./.test(m), '5. a manager: "for the owner": ' + m);
    const st = await lim('staff');
    ok(/write a note for the manager\./.test(st) || st === '', '5. staff: still "for the manager": ' + st);
  });

  // ---------- 7. Bottom bar follows where you came from ----------
  await step('7', async () => {
    await go('#/people', 'manager');
    await page.evaluate(() => { location.hash = '#/needowner'; }); await page.waitForTimeout(800);
    ok(await page.locator('main a.crumb').innerText() === '← People', '7. the back link says People');
    const cur = () => page.locator('nav a[aria-current="page"]').innerText().catch(() => '');
    ok(/People/.test(await cur()), '7. the bottom bar lights People: ' + await cur());
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(300);
    ok(/People/.test(await cur()), '7. a redraw keeps it');
    await go('#/money', 'manager');
    await page.evaluate(() => { location.hash = '#/drawerlog'; }); await page.waitForTimeout(800);
    ok(/Money/.test(await cur()), '7. Drawer counts from Money lights Money: ' + await cur());
    await go('#/home', 'manager');
    await page.evaluate(() => { location.hash = '#/needowner'; }); await page.waitForTimeout(800);
    ok(/Today/.test(await cur()), '7. from Today it stays Today: ' + await cur());
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
function done(){ console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
