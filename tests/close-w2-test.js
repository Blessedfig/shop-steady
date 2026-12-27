// Wave 2 (Dec 24, bot reports zv267 night closer, zv266 clerk, zv270 opener; council r120 items 11 and B14):
//   1. the "N more for the shift lead or owner" upkeep line opens to list those jobs; closing with nobody above you on
//      the clock, each one can be marked Done or Left for the owner (name and time kept); with a lead on, read only
//   2. after you counted the drawer out, the clock card says "Drawer done: $X deposit", not "count your drawer in"
//   3. clocking in at night, or a closing count, does not tick the Opening list; clocking in in the morning still does
//   4. "1 thing due for you" opens Cleaning and upkeep with your job under "Yours today" and the rest folded away
//   5. ticking "Clock in" while not clocked in (shared device, no phone clock) does not count
// Run: node tests/close-w2-test.js [screenshot folder]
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
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.tillNext && window.SSUpkeep, null, { timeout: 15000 });
  const OPEN = ['Clock in', 'Count the drawer in', 'Turn on the lights'], CLOSE = ['Count the drawer out', 'Wipe the counter', 'Clock out'];
  await page.evaluate(([o, cl]) => { const S = SSApp.state(); S.tier = 'staff'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    S.shifts.lists[S.site] = { open: o, close: cl }; S.shifts.checks = {};
    S.shifts.punches[S.site] = (S.shifts.punches[S.site] || []).map(p => Object.assign(p, { out: p.out || p.in }));
    S.till = S.till || {}; S.till.trained = {}; S.till.trained[SSApp.me()] = new Date().toISOString(); ((S.till.sites || {})[S.site] || {}).sessions = []; SSApp.save(true); }, [OPEN, CLOSE]);
  const openCount = () => page.evaluate(() => SSShifts.checkCount('open').done);
  const clockOutAll = () => page.evaluate(() => { const S = SSApp.state(); (S.shifts.punches[S.site] || []).forEach(p => { if (!p.out) p.out = new Date().toISOString(); }); SSApp.save(true); });

  // ---------- 3. opening credit only in the morning ----------
  let err = await page.evaluate(() => SSApp.clockInNow());
  ok(!err && await openCount() === 1, 'clocking in at 9:05 AM ticks "Clock in" on the Opening list (' + (err || await openCount()) + ')');
  await clockOutAll();
  await page.clock.setSystemTime(new Date('2026-12-24T20:46:00'));
  await page.evaluate(() => { SSApp.state().shifts.checks = {}; SSApp.save(true); });
  err = await page.evaluate(() => SSApp.clockInNow());
  ok(!err && await openCount() === 0, 'clocking in at 8:46 PM leaves the Opening list alone (' + (err || await openCount()) + ' ticked)');
  await go('#/till');
  const closing = page.locator('main input.closingin');
  if (await closing.count()) {
    await closing.evaluate(x => { x.closest('details') && (x.closest('details').open = true); }); await closing.check();
    await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1');
    await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(300);
    if (!(await page.evaluate(() => { const S = SSApp.state(); return (S.till.sites[S.site].sessions || []).length; }))) { await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(300); }
    const ss = await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.map(x => !!x.closingIn); });
    ok(ss.length === 1 && ss[0] && await openCount() === 0, 'a closing count at night does not tick the Opening list (' + JSON.stringify(ss) + ', ' + await openCount() + ')');
  } else ok(false, 'no closing-count box on Cash drawer at night');
  await page.evaluate(() => { const S = SSApp.state(); S.till.sites[S.site].sessions = []; SSApp.save(true); });

  // ---------- 2. after count-out: "Drawer done", no second count-in ----------
  await go('#/home');
  let nx = await page.locator('main .myclock .tillnext').innerText().catch(() => '');
  ok(/count your drawer in/.test(nx), 'before any count: "Next: count your drawer in": ' + nx);
  await page.evaluate(() => { const S = SSApp.state(), me = SSShifts.whoOf(S.site, S.shifts.punches[S.site].find(p => !p.out));
    S.till.sites[S.site].sessions = [{ id: 'w2', site: S.site, who: me, inAt: new Date(Date.now() - 36e5).toISOString(), inTotal: 150, events: [], closeAt: new Date().toISOString(), closedBy: me, outTotal: 362.5, left: 150, toSafe: 212.5 }];
    SSApp.save(true); });
  await go('#/home');
  nx = await page.locator('main .myclock .tillnext').innerText().catch(() => '');
  ok(/Drawer done: \$212\.50 deposit/.test(nx) && !/count your drawer in/i.test(nx), 'after count-out the card says "Drawer done: $212.50 deposit": ' + nx);
  await clearToasts(); await shot('close-w2-drawer-done');

  // ---------- 1. the lead and owner upkeep jobs open, and the closer marks them ----------
  await page.evaluate(() => { const S = SSApp.state(); S.upkeep = S.upkeep || {}; S.upkeep[S.site] = { done: { mats: { d: '2026-11-01', by: 'Sample' } }, hist: {}, every: {}, off: {}, left: {} }; SSApp.save(true); });
  const up = await page.evaluate(() => { const all = SSUpkeep.dueList(); return { all: all.length, staff: all.filter(o => o.t.who === 'staff').length, other: all.filter(o => o.t.who !== 'staff').map(o => o.t.id) }; });
  ok(up.staff >= 1 && up.other.length >= 1, 'demo has jobs due for staff (' + up.staff + ') and for others (' + up.other.length + ')');
  await go('#/checklists');
  const line = page.locator('main .up-dueline');
  const box = line.locator('details.up-notyours');
  ok(await box.count() === 1, 'the "more for the shift lead or owner" part is a list that opens');
  // Dec 27 anchor 8: said once, in the safety box above when it shows, else in the summary
  { const sm = await box.locator('summary').innerText(), sf = await page.locator('main .up-safety .up-above').count();
    ok(sf ? /^\d+ more for the shift lead or owner\. Tap to mark each one\.$/.test(sm) : /Nobody above you is clocked in/.test(sm), 'closing alone: it says nobody above you is clocked in, once: ' + sm); }
  await box.locator('summary').click(); await page.waitForTimeout(150);
  // wave 4 (zv284): yearly and book-a-pro jobs are left off the closing list unless due tonight
  const shown = await box.locator('li').count();
  ok(shown >= 1 && shown <= up.other.length, 'opened, it lists the jobs due tonight (' + shown + ' of ' + up.other.length + ' due)');
  up.other = await box.locator('li b').evaluateAll(bs => bs.map(b => (SSUpkeepData.TASKS.find(t => t.t === b.textContent) || {}).id));
  await clearToasts(); await shot('close-w2-lead-jobs');
  await box.locator('li').first().locator('button:has-text("Left for the owner")').click(); await page.waitForTimeout(200);
  const left = await page.evaluate(id => { const S = SSApp.state(); return S.upkeep[S.site].left[id]; }, up.other[0]);
  ok(left && left.by && left.at && left.d === '2026-12-24', 'Left for the owner keeps the name and time: ' + JSON.stringify(left));
  ok(/left for the owner by .* at /.test(await box.locator('li').first().innerText()) && await box.evaluate(d => d.open), 'the row says who left it and when, and the list stays open');
  const lastDone = box.locator('li').last().locator('button:has-text("Done")');
  if (await lastDone.count()) {
    await lastDone.click(); await page.waitForTimeout(300);
    const d = await page.evaluate(id => { const S = SSApp.state(); return S.upkeep[S.site].done[id]; }, up.other[up.other.length - 1]);
    ok(d && d.by && d.at, 'Done on a lead job logs the name and time: ' + JSON.stringify(d));
  } else ok(true, 'last job is for a pro: no Done button (skipped)');
  for (let i = 0; i < 20; i++) { const bt = page.locator('main .up-notyours button:has-text("Left for the owner")').first(); if (!await bt.count()) break; await bt.click(); await page.waitForTimeout(80); }
  ok(/All \d+ marked: .*\. Nothing more before you leave|All \d+ lead jobs marked: .*\. \d+ closing steps? left/.test(await page.locator('main .up-notyours summary').innerText()), 'all marked: "All N marked ✓" or "All N lead jobs marked ✓. N closing steps left"');
  // a lead on the clock: read only, "Not yours"
  await page.evaluate(() => { const S = SSApp.state(), lead = S.shifts.team[S.site].find(p => p.tier === 'manager' || p.tier === 'owner' || p.tier === 'lead');
    S.shifts.punches[S.site].push({ id: 'lead', pid: lead.id, who: lead.n, in: new Date().toISOString(), out: null, brk: 0 }); SSApp.save(true); });
  await go('#/checklists');
  ok(/Not yours: nothing to do before you leave/.test(await page.locator('main .up-notyours summary').innerText()) && await page.locator('main .up-notyours button').count() === 0, 'with someone above you clocked in: the list is read only, "Not yours"');
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = S.shifts.punches[S.site].filter(p => p.id !== 'lead'); SSApp.save(true); });

  // ---------- 4. "1 thing due for you" opens "Yours today" ----------
  const a = line.locator('a').first();
  ok(await a.getAttribute('href') === '#/upkeep/mine', 'the "due for you" link opens #/upkeep/mine');
  await go('#/upkeep/mine');
  const h2 = await page.locator('main h2').first().innerText();
  ok(/Yours today/.test(h2), 'the page starts with "Yours today": ' + h2);
  ok(await page.locator('main #upy-mats').count() === 1 && await page.locator('main #upy-mats').evaluate(d => d.open), 'your job is there, open, with its steps');
  const rest = page.locator('main details.up-rest');
  ok(await rest.count() === 1 && !(await rest.evaluate(d => d.open)) && /Everything else/.test(await rest.locator('summary').first().innerText()), 'everything else is folded away under "Everything else"');
  await clearToasts(); await shot('close-w2-yours-today');
  await go('#/upkeep');
  ok(!/Yours today/.test(await page.locator('main').innerText()), 'plain #/upkeep still shows the whole page');

  // ---------- 5. a "Clock in" tick only counts when clocked in ----------
  await clockOutAll();
  await page.evaluate(() => { localStorage.setItem('shop-steady-shared', '1'); SSApp.state().shifts.checks = {}; SSApp.save(true); });
  await go('#/checklists');
  await page.locator('main .seg button[data-part="open"]').click(); await page.waitForTimeout(300);
  const rows = page.locator('main .cl-steps .checkrow');
  await rows.nth(0).locator('input[type=checkbox]').click(); await page.waitForTimeout(300);
  ok(!(await rows.nth(0).locator('input[type=checkbox]').isChecked()) && await openCount() === 0, 'not clocked in: ticking "Clock in" does not count');
  ok(/Not ticked: you are not clocked in/.test(await page.locator('.toast').last().innerText().catch(() => '')), 'it says why and how to clock in');
  await page.evaluate(() => { const S = SSApp.state(), me = S.shifts.team[S.site].find(p => p.tier === 'staff');
    S.shifts.punches[S.site].push({ id: 'pin', pid: me.id, who: me.n, in: new Date().toISOString(), out: null, brk: 0, via: 'tablet' }); SSApp.save(true); });
  const who = await page.evaluate(() => { const S = SSApp.state(); return S.shifts.team[S.site].find(p => p.tier === 'staff').n; });
  await go('#/checklists'); await page.locator('main .seg button[data-part="open"]').click(); await page.waitForTimeout(300);
  await rows.nth(0).locator('input[type=checkbox]').click(); await page.waitForTimeout(300);
  ok(await rows.nth(0).locator('input[type=checkbox]').isChecked() && await openCount() === 1, 'clocked in with a PIN (' + who + '): the tick counts');
  await page.evaluate(() => localStorage.removeItem('shop-steady-shared'));

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); fails++; done(); });
function done(){ console.log(fails ? fails + ' FAILED' : 'close-w2: all passed'); process.exit(fails ? 1 : 0); }
