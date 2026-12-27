// Wave 3 (Dec 24, bot reports zv277 lead closing alone, zv274 clerk, zv273 manager, zv271 owner; council r121):
//   1. after a real count-out (login name on the drawer, team name on the clock), Home says "Drawer done", also after a reload
//   2. Clock out with the drawer still counted in asks "Count it out first?" (warn, don't block); Today says "Drawer still open"
//   4. the "worked, no drawer count" alert: Drawer counts lists each day with "Add a late count" and "Give a reason"
//   9. shift-lead jobs: each button names its job, a marked row folds, "All N marked ✓", one tap on Done counts;
//      at closing with nothing counted in, the closing-count box is in the count form
//  22. the owner marks someone as already cash-trained; no "train tomorrow"
// Run: node tests/drawer-w3-test.js [screenshot folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return done(); }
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
  await page.clock.install({ time: new Date('2026-12-24T09:05:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/home'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(400); };
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  const ready = () => page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.tillNext && SSApp.tillStillOpen && window.SSUpkeep, null, { timeout: 15000 });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view')); await ready();
  const sessions = () => page.evaluate(() => { const S = SSApp.state(); return ((S.till.sites || {})[S.site] || {}).sessions || []; });
  const myPunch = () => page.evaluate(() => { const S = SSApp.state(), me = SSShifts.meName(); return (S.shifts.punches[S.site] || []).find(p => !p.out && p.who === me) || null; });
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    S.shifts.lists[S.site] = { open: ['Clock in', 'Count the drawer in'], close: ['Count the drawer out', 'Clock out'] }; S.shifts.checks = {};
    S.shifts.punches[S.site] = (S.shifts.punches[S.site] || []).map(p => Object.assign(p, { out: p.out || p.in }));
    S.till = S.till || {}; S.till.trained = {}; delete S.till.vouched; SSApp.tillSeedDemo && SSApp.tillSeedDemo(); ((S.till.sites || {})[S.site] || {}).sessions = []; SSApp.save(true); });

  // ---------- 22. the owner marks someone as already trained ----------
  await go('#/cashtrain');
  const lead = await page.evaluate(() => { SSApp.state().tier = 'lead'; const n = SSShifts.meName(); SSApp.state().tier = 'owner'; return n; });
  const row = page.locator('main .whopassed li', { hasText: lead });
  ok(await row.locator('button.vouch').count() === 1 && /Mark .* as already trained/.test(await row.locator('button.vouch').getAttribute('aria-label')), 'owner sees "Already trained" next to ' + lead);
  await row.locator('button.vouch').click(); await page.waitForTimeout(300);
  const vo = await page.evaluate(n => { const t = SSApp.state().till; return { tr: t.trained[n], vo: (t.vouched || {})[n] }; }, lead);
  ok(vo.tr && vo.vo && vo.vo.by && vo.vo.at, 'marked trained, with who and when: ' + JSON.stringify(vo.vo));
  ok(/marked trained by/.test(await page.locator('main .whopassed li', { hasText: lead }).innerText()), 'the list says "marked trained by"');
  ok(!/train tomorrow/i.test(await page.locator('main').innerText()), 'no "train tomorrow" bypass');

  // ---------- 9b + 1. lead closing alone: closing box in the form, count in, count out, reload, "Drawer done" ----------
  await page.clock.setSystemTime(new Date('2026-12-24T20:46:00'));
  await page.evaluate(() => { SSApp.state().tier = 'lead'; SSApp.save(true); });
  await page.reload(); await ready();
  await go('#/home');
  await page.locator('main .myclock button:text-is("Clock in")').click(); await page.waitForTimeout(300);
  ok(!!(await myPunch()), 'clocked in from the clock card');
  await go('#/till');
  ok(!(await page.locator('main h2:text-is("Cash training first")').count()), 'marked trained by the owner: no training wall');
  const inForm = page.locator('main form input.closingin');
  ok(await inForm.count() === 1 && await inForm.isVisible(), 'at 8:46 PM with nothing counted in, the closing-count box is in the count form');
  ok(await page.locator('main details.tillclose[open]').count() === 1 && /just above Start my drawer/.test(await page.locator('main details.tillclose').innerText()), 'the steps are open and point to the box');
  await clearToasts(); await shot('drawer-w3-closing-box');
  await inForm.check();
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1');
  for (let i = 0; i < 3 && !(await sessions()).length; i++) { await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(300); }
  let ss = await sessions();
  ok(ss.length === 1 && ss[0].closingIn && ss[0].who !== lead, 'closing count saved under the login name (' + (ss[0] || {}).who + '), not the clock name (' + lead + ')');
  const outF = page.locator('main form:has(button:text-is("Finish my drawer"))');
  await page.locator('main input[name="sales"]').fill('225');
  await outF.locator('input[name="b20"]').fill('18'); await outF.locator('input[name="b10"]').fill('1');
  await outF.locator('input[name="b5"]').fill('1'); await outF.locator('input[name="b1"]').fill('0');
  for (let i = 0; i < 4 && !(await sessions()).every(x => x.closeAt); i++) { await outF.locator('button:text-is("Finish my drawer")').click(); await page.waitForTimeout(300);
  }
  ss = await sessions();
  ok(ss[0] && ss[0].closeAt && ss[0].toSafe > 0, 'counted out: ' + JSON.stringify({ out: (ss[0] || {}).outTotal, toSafe: (ss[0] || {}).toSafe }));
  await page.reload(); await ready(); await go('#/home');
  let nx = await page.locator('main .myclock .tillnext').innerText().catch(() => '');
  ok(/Drawer done: \$[\d.,]+ deposit, \$150\.00 stays in the drawer/.test(nx) && !/count your drawer in/i.test(nx), 'after a reload, Home says "Drawer done": ' + nx);
  await clearToasts(); await shot('drawer-w3-drawer-done');

  // ---------- 2. Clock out with the drawer open: warn, don't block ----------
  await page.evaluate(() => { const S = SSApp.state(); S.till.sites[S.site].sessions = [{ id: 'w3', site: S.site, who: SSApp.me(), inAt: new Date(Date.now() - 36e5).toISOString(), inTotal: 150, events: [] }]; SSApp.save(true); });
  await page.clock.fastForward(3000); await go('#/home');
  await page.locator('main .myclock button:text-is("Clock out")').click(); await page.waitForTimeout(300);
  const ask = page.locator('main .myclock .drawerask');
  ok(await ask.count() === 1 && /Your drawer is still open\. Count it out first\?/.test(await ask.innerText()), 'Clock out asks: "Your drawer is still open. Count it out first?"');
  ok(!!(await myPunch()), 'not clocked out yet');
  ok(await ask.locator('a:text-is("Count out now")').getAttribute('href') === '#/till/out' && await ask.locator('button:text-is("Clock out anyway")').count() === 1, 'two choices: Count out now (Cash drawer) and Clock out anyway');
  await clearToasts(); await shot('drawer-w3-clockout-ask');
  await ask.locator('button:text-is("Clock out anyway")').click(); await page.waitForTimeout(300);
  ss = await sessions();
  ok(!(await myPunch()) && ss[0].leftOpen && !ss[0].closeAt, 'Clock out anyway clocks out and marks the drawer: ' + JSON.stringify(ss[0].leftOpen));
  await page.reload(); await ready(); await go('#/home');
  ok(/Drawer still open/.test(await page.locator('main .myclock').innerText()), 'the clock card says "Drawer still open"');
  ok(/Drawer still open: .* clocked out at .* without counting it out/.test(await page.locator('main').innerText()), 'Today lists "Drawer still open"');
  await page.evaluate(() => { const S = SSApp.state(), x = S.till.sites[S.site].sessions[0]; Object.assign(x, { closeAt: new Date().toISOString(), closedBy: SSApp.me(), outTotal: 150, left: 150, toSafe: 0, diff: 0, expected: 150 }); SSApp.save(true); });
  await go('#/home');
  ok(!/Drawer still open/.test(await page.locator('main').innerText()), 'counted out: "Drawer still open" is gone');
  // the checklist "Clock out" step asks the same
  await page.evaluate(() => { const S = SSApp.state(); S.till.sites[S.site].sessions = [{ id: 'w3b', site: S.site, who: SSApp.me(), inAt: new Date().toISOString(), inTotal: 150, events: [] }]; S.shifts.checks = {}; SSApp.save(true); SSApp.clockInNow(); });
  await go('#/checklists'); await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(300);
  await page.locator('main .cl-steps .checkrow', { hasText: 'Clock out' }).locator('input[type=checkbox]').click(); await page.waitForTimeout(300);
  ok(await page.locator('main .cl-steps .drawerask').count() === 1 && !!(await myPunch()), 'ticking "Clock out" on the checklist asks first too');

  // ---------- 4. missing drawer counts: list, late count, reason ----------
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'manager'; S.till.sites[S.site].sessions = [];
    const p = S.shifts.team[S.site].find(x => x.tier === 'staff'), at = d => new Date('2026-12-' + d + 'T10:00:00').toISOString(), out = d => new Date('2026-12-' + d + 'T16:00:00').toISOString();
    S.shifts.punches[S.site] = S.shifts.punches[S.site].filter(x => !x.out).concat([21, 22].map(d => ({ id: 'm' + d, pid: p.id, who: p.n, in: at(d), out: out(d), brk: 0 }))); SSApp.save(true); });
  const missed = () => page.evaluate(() => SSApp.tillMissedCounts().map(x => x.d));
  ok(JSON.stringify(await missed()) === '["2026-12-22","2026-12-21"]', 'two days with no count: ' + JSON.stringify(await missed()));
  await go('#/home');
  ok(/worked, no drawer count \(and 1 more day\)/.test(await page.locator('main').innerText()), 'Today has the alert');
  await go('#/drawerlog');
  const days = page.locator('main .missedcounts .missday');
  ok(await days.count() === 2, 'Drawer counts lists each missing day (' + await days.count() + ')');
  await clearToasts(); await shot('drawer-w3-missing-days');
  const d1 = page.locator('main .missday[data-day="2026-12-22"]');
  await d1.locator(':scope > summary').click(); // Dec 27 (a06): each day is a folded row
  await d1.locator('summary:text-is("Add a late count")').click();
  await d1.locator('input[aria-label="Cash counted ($)"]').fill('362.50'); await d1.locator('input[type=text]').first().fill('counted the deposit envelope in the safe');
  await d1.locator('button:text-is("Add the late count")').click(); await page.waitForTimeout(300);
  const d2 = page.locator('main .missday[data-day="2026-12-21"]');
  await d2.locator(':scope > summary').click();
  await d2.locator('summary:text-is("Give a reason")').click();
  await d2.locator('input[aria-label="Reason"]').fill('store closed early, cash stayed in the safe');
  await d2.locator('button:text-is("Add the reason")').click(); await page.waitForTimeout(300);
  const mf = await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].missFix; });
  ok(mf['2026-12-22'][0].kind === 'late' && mf['2026-12-22'][0].amt === 362.5 && mf['2026-12-22'][0].by && mf['2026-12-22'][0].at, 'late count kept with who and when');
  ok(mf['2026-12-21'][0].kind === 'reason' && mf['2026-12-21'][0].by && mf['2026-12-21'][0].at, 'reason kept with who and when');
  ok((await missed()).length === 0, 'both days are off the alert');
  await page.reload(); await ready(); await go('#/drawerlog');
  // wave 7 (zv306 #5): a reason-only day's row holds an "Add a late count" form with its own step list, so count rows only
  ok(await page.locator('main .missdone > li').count() === 1 && await page.locator('main .drawerlog .lateitem').count() === 1 && !(await page.locator('main .missday').count()), 'after a reload: both shown as fixed (the late count in the list, wave 4), none missing');
  await go('#/home');
  ok(!/no drawer count/.test(await page.locator('main').innerText()), 'Today alert is gone');

  // ---------- 9. shift-lead jobs on the closing list ----------
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.upkeep = S.upkeep || {}; S.upkeep[S.site] = { done: { mats: { d: '2026-11-01', by: 'Sample' } }, hist: {}, every: {}, off: {}, left: {} };
    (S.shifts.punches[S.site] || []).forEach(p => { if (!p.out) p.out = new Date().toISOString(); }); SSApp.save(true); });
  await go('#/checklists'); await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(300);
  const box = page.locator('main .up-notyours');
  await box.locator('summary').click(); await page.waitForTimeout(150);
  const N = await box.locator('li').count();
  const labels = await box.locator('button').evaluateAll(bs => bs.map(x => x.getAttribute('aria-label') || ''));
  ok(N > 1 && labels.length && labels.every(l => /^(Done|Left for the owner|How to do it): \S/.test(l)), 'each button names its job: ' + labels.slice(0, 2).join(' | '));
  const firstDone = box.locator('li button:text-is("Done")').first();
  const doneName = (await firstDone.getAttribute('aria-label')).replace(/^Done: /, '');
  await firstDone.click(); await page.waitForTimeout(250);
  const doneOk = await page.evaluate(n => { const S = SSApp.state(), x = S.upkeep[S.site].done; return Object.values(x).some(e => e.d === '2026-12-24'); }, doneName);
  ok(doneOk, 'one tap on Done counts');
  const mk = box.locator('li.up-marked', { hasText: doneName });
  ok(await mk.count() === 1 && await mk.locator('button').count() === 0 && /done by/.test(await mk.innerText()), 'the marked row folds to one line: ' + await mk.innerText().catch(() => ''));
  ok(await box.locator('li').count() === N, 'the done job stays on the list');
  await clearToasts(); await shot('drawer-w3-lead-jobs');
  for (let i = 0; i < 20; i++) { const bt = box.locator('button:text-is("Left for the owner")').first(); if (!await bt.count()) break; await bt.click(); await page.waitForTimeout(80); }
  const sm = await box.locator('summary').innerText();
  // wave 4 (zv284): closing steps still open, so it says how many are left instead of "Nothing more"
  ok(/^All \d+ marked: 1 done ✓, \d+ left for the owner ↷\. Nothing more before you leave\.$/.test(sm) || /^All \d+ lead jobs marked: 1 done ✓, \d+ left for the owner ↷\. \d+ closing steps? left\.$/.test(sm), 'header: ' + sm);
  await go('#/checklists'); await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(300);
  ok((await page.locator('main .up-notyours summary').innerText()) === sm && await page.locator('main .up-notyours li').count() === N, 'after a redraw the count holds (done jobs stay counted)');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); fails++; done(); });
function done(){ console.log(fails ? fails + ' FAILED' : 'drawer-w3: all passed'); process.exit(fails ? 1 : 0); }
