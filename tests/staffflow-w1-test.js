// Round 56 (Dec 24, bot wave 1: zv261 new hire, zv259 manager, zv262 retiree; council r119 items 3, 12, 13, 15):
//   1. two fast ticks in a row on the checklist both land (the second tap used to hit a screen being redrawn),
//      ticks run in order, and a save this device can't keep says so on the row
//   2. after clock-in the clock card says "Next: count your drawer in ($150)", with the cash training first when
//      it isn't done; the training gate has an opening shortcut that leads only to the opening list and the owner;
//      managers aren't asked to take the training
//   3. steps that name a screen link to it; lead and owner upkeep jobs are "not yours" on a new hire's checklist
//   4. the help level (Show me around / I know my way) follows the person, not the device, also on a shared tablet
//   5. the weekly check-in shows "Your check-in, <date>" with what was written
// Run: node tests/staffflow-w1-test.js [screenshot folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const txt = () => page.locator('main').innerText();
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/home'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(500); };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.tillNext && window.SSRamp, null, { timeout: 15000 });
  const STEPS = ['Count the drawer out on the Cash drawer screen', 'Reshelve books left out', 'Tidy the register area', 'Check the special-order and holds shelf', 'Note anything sold out for reordering', 'Check messages and online orders', 'Wipe the counter'];
  await page.evaluate(st => { const S = SSApp.state(); S.tier = 'staff'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    S.shifts.lists[S.site] = { open: st, close: st }; S.shifts.checks = {}; SSApp.save(true); }, STEPS);

  // ---------- 1. ticks are never swallowed ----------
  await go('#/checklists');
  const rows = page.locator('main .cl-steps .checkrow');
  ok(await rows.count() === STEPS.length, 'the checklist shows the steps (' + await rows.count() + ')');
  const box = i => rows.nth(i).locator('input[type=checkbox]');
  // Finger down on step 3 while step 2's tick is saving and redrawing, then finger up: both must tick.
  await box(2).scrollIntoViewIfNeeded(); const bb = await box(2).boundingBox();
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down();
  await page.evaluate(() => document.querySelectorAll('main .cl-steps .checkrow input[type=checkbox]')[1].click());
  await page.waitForTimeout(60); await page.mouse.up(); await page.waitForTimeout(400);
  const ticked = () => page.evaluate(() => { const S = SSApp.state(), k = Object.keys(S.shifts.checks)[0]; return k ? Object.keys(S.shifts.checks[k]) : []; });
  let tk = await ticked();
  ok(tk.some(k => /1$/.test(k)) && tk.some(k => /2$/.test(k)), 'two fast taps in a row (the second during the first one\'s save) both tick: ' + tk.join(','));
  ok(await box(1).isChecked() && await box(2).isChecked() && await rows.nth(2).evaluate(e => e.classList.contains('done')), 'both rows show ticked, without a redraw');
  ok(/2 of 7 done/.test(await page.locator('main .cl-progress b').innerText()), 'the count updates in place: ' + await page.locator('main .cl-progress b').innerText());
  // three taps in one go, faster than any save
  await page.evaluate(() => { const bx = document.querySelectorAll('main .cl-steps .checkrow input[type=checkbox]'); bx[3].click(); bx[4].click(); bx[5].click(); });
  await page.waitForTimeout(400);
  // w28: the sold-out step asks what sold out before it ticks
  if (await page.locator('main .cl-soldbox').count()) { await page.locator('main .cl-soldbox button', { hasText: 'Nothing sold out' }).click(); await page.waitForTimeout(400); }
  tk = await ticked();
  ok(['3', '4', '5'].every(n => tk.some(k => k.endsWith(n))) && /5 of 7 done/.test(await page.locator('main .cl-progress b').innerText()), 'three taps at once all tick, in order (' + tk.length + ' ticked)');
  // a failed save says so and leaves the step unticked
  await page.evaluate(() => { window.__save = SSApp.save; SSApp.save = () => false; document.querySelectorAll('main .cl-steps .checkrow input[type=checkbox]')[6].click(); });
  await page.waitForTimeout(300);
  ok(await rows.nth(6).locator('.cl-fail').count() === 1 && /Not saved/.test(await rows.nth(6).innerText()) && !(await box(6).isChecked()), 'a save the device can\'t keep: "Not saved…" on the row, and the box stays empty');
  await page.evaluate(() => { SSApp.save = window.__save; document.querySelectorAll('main .cl-steps .checkrow input[type=checkbox]')[6].click(); });
  await page.waitForTimeout(300);
  ok(await box(6).isChecked() && await rows.nth(6).locator('.cl-fail').count() === 0, 'tapping again saves it and the warning goes');

  // ---------- 3. links and upkeep ----------
  const hrefs = i => rows.nth(i).locator('a.cl-go').evaluateAll(a => a.map(x => x.getAttribute('href')));
  ok((await hrefs(0)).some(x => /^#\/till(\/out)?$/.test(x)), 'the count-out step links to Cash drawer');
  ok((await hrefs(3)).includes('#/pickup'), 'the special-order and holds step links to Customer pickup');
  ok((await hrefs(4)).includes('#/out'), 'the sold-out step links to the reorder list (We\'re out of…)');
  ok((await hrefs(5)).length >= 1, 'the messages and online orders step links somewhere: ' + (await hrefs(5)).join(', '));
  ok((await hrefs(1)).length === 0, 'a step that names no screen has no link');
  const up = await page.evaluate(() => { if (!window.SSUpkeep) return null; const all = SSUpkeep.dueList(); return { all: all.length, staff: all.filter(o => o.t.who === 'staff').length }; });
  if (up && up.all > up.staff) {
    const line = await page.locator('main .up-dueline').innerText().catch(() => '');
    ok(/Not yours|Nobody above you is clocked in|Left for (a|the)|Who: /.test(line) /* w25: lead safety checks read "Left for ..." */ && !new RegExp('\\b' + up.all + ' things? due for you').test(line), 'upkeep on a new hire\'s checklist: the lead and owner jobs are "not yours": ' + line);
    await page.evaluate(() => { SSApp.state().tier = 'owner'; SSApp.save(true); }); await go('#/checklists');
    ok(!/Not yours/.test(await page.locator('main .up-dueline').innerText().catch(() => '')), 'the owner sees all of them as theirs');
    await page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.save(true); });
  } else ok(true, 'upkeep: nothing for a lead or owner due in the demo today (skipped)');
  await shot('staffflow-checklist');

  // ---------- 2. after clock-in, and the training gate ----------
  await page.evaluate(() => { const S = SSApp.state(); S.till = S.till || {}; S.till.trained = {}; ((S.till.sites || {})[S.site] || {}).sessions = []; SSApp.save(true); });
  await go('#/home');
  const inErr = await page.evaluate(() => SSApp.clockInNow());
  await go('#/home');
  let nx = await page.locator('main .myclock .tillnext').innerText().catch(() => '');
  ok(!inErr && /Next: take the cash training .*then count your drawer in \(\$150/.test(nx), 'clocked in, not trained: "Next: take the cash training…, then count your drawer in ($150)": ' + (inErr || nx));
  ok(await page.locator('main .myclock .tillnext a').getAttribute('href') === '#/cashtrain', 'it opens the cash training');
  await shot('staffflow-next');
  await page.evaluate(() => { const S = SSApp.state(); S.till.trained[SSApp.me()] = new Date().toISOString(); SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(300);
  nx = await page.locator('main .myclock .tillnext').innerText().catch(() => '');
  ok(/Next: count your drawer in \(\$150/.test(nx) && await page.locator('main .myclock .tillnext a').getAttribute('href') === '#/till', 'trained: "Next: count your drawer in ($150)" opens Cash drawer');
  await page.evaluate(() => { const S = SSApp.state(); S.till.trained = {}; SSApp.save(true); });
  await go('#/till');
  let t = await txt();
  ok(/Cash training first/.test(t), 'untrained staff on Cash drawer: the training card');
  await page.locator('main details.tillcant > summary').click(); await page.waitForTimeout(150); // Dec 27 anchor 11: folded under "Can't do it now? ›"
  const op = page.locator('main details.tillopen');
  ok(await op.count() === 1 && /Opening up right now, with no time for the training\?/.test(await op.locator('summary').innerText()), 'it offers "Opening up right now…" next to "Closing up right now…" (' + await page.locator('main details.tillclose').count() + ')');
  await op.evaluate(d => { d.open = true; });
  const opLinks = await op.locator('a').evaluateAll(a => a.map(x => x.getAttribute('href')));
  ok(opLinks.includes('#/checklists') && opLinks.includes('#/needowner') && !opLinks.some(h => h === '#/till'), 'the opening shortcut leads to the opening checklist and the owner, never to the cash drawer: ' + opLinks.join(', '));
  ok(/Leave the cash drawer closed/.test(await op.innerText()), 'it says to leave the drawer closed until trained');
  ok(await page.locator('main input[name="b20"]').count() === 0, 'no count-in form for untrained staff');
  await op.locator('a.tillopen-ask').click(); await page.waitForTimeout(500);
  ok(/haven't done the cash training/.test(await page.locator('main textarea').first().inputValue().catch(() => '')), 'the owner message comes written');
  await shot('staffflow-gate');
  await page.evaluate(() => { SSApp.state().tier = 'manager'; SSApp.save(true); }); await go('#/till');
  ok(!/Cash training first/.test(await txt()) && await page.locator('main input[name="b20"]').count() > 0, 'a manager isn\'t asked to take the cash training and can count in');
  await page.evaluate(() => { SSApp.state().tier = 'owner'; SSApp.save(true); }); await go('#/till');
  ok(!/Cash training first/.test(await txt()), 'nor is the owner');

  // ---------- 4. help level follows the person ----------
  const hl = await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.kioskWho = null; (S.ramp = S.ramp || {})[S.site] = [];
    SSApp.setHelpLevel('new'); const me = SSApp.me().trim().toLowerCase(), saved = (S.ramp.modes || {})[me];
    localStorage.removeItem('shop-steady-mode'); // a second device: the shared copy, nothing on this device
    const r = { saved: saved && saved.m, level: SSApp.helpLevel(), ask: !!SSRamp.askMode() };
    const sam = S.shifts.team[S.site].find(p => /^Sam/.test(p.n)); S.kioskWho = { n: sam.n, id: sam.id, at: Date.now() };
    r.samAsk = !!SSRamp.askMode(); SSApp.setHelpLevel('expert'); r.sam = SSApp.helpLevel();
    S.kioskWho = null; r.back = SSApp.helpLevel(); r.devAfterSam = localStorage.getItem('shop-steady-mode'); SSApp.save(true); return r; });
  ok(hl.saved === 'new', 'the help choice is saved on the person in the synced area (ramp.modes)');
  ok(hl.level === 'new' && !hl.ask, 'on a second device it is already chosen: "Show me around", not asked again');
  ok(hl.samAsk && hl.sam === 'expert', 'on the shared tablet, someone else tapped in is asked for their own choice');
  ok(hl.back === 'new' && hl.devAfterSam === null, 'and their choice doesn\'t change the first person\'s, or stick to the device');
  const sync = fs.readFileSync(path.join(ROOT, 'app', 'sync.js'), 'utf8').match(/const SHARED = \[[^\]]*\]/)[0];
  ok(/'ramp'/.test(sync), '"ramp" is a synced area, so the choice reaches every device');

  // ---------- 5. weekly check-in ----------
  await page.evaluate(() => { SSApp.setHelpLevel('expert'); }); await go('#/teamvoice');
  ok(!(await page.locator('main .mycheckin').count()), 'before sending: no check-in of yours yet');
  const ci = page.locator('main form', { hasText: 'Weekly check-in' });
  await ci.locator('select[name=q0]').selectOption('4'); await ci.locator('input[name=q1]').fill('The register printer jammed twice');
  await ci.locator('button[type=submit]').click(); await page.waitForTimeout(500);
  const mc = await page.locator('main .mycheckin').innerText().catch(() => '');
  ok(/Your check-in, /.test(mc) && /The register printer jammed twice/.test(mc) && /4 of 5/.test(mc), 'after sending: "Your check-in, <date>" with what was written: ' + mc.replace(/\s+/g, ' ').slice(0, 120));
  await page.locator('main details', { hasText: 'Send another check-in' }).locator('summary').click();
  const ci2 = page.locator('main form', { hasText: 'Weekly check-in' });
  await ci2.locator('input[name=q2]').fill('A step stool'); await ci2.locator('input[name=anon]').check(); await ci2.locator('button[type=submit]').click(); await page.waitForTimeout(500);
  const mc2 = await page.locator('main .mycheckin').innerText().catch(() => '');
  ok(/A step stool/.test(mc2) && /Sent anonymously/.test(mc2), 'an anonymous check-in shows to its sender on this device too');
  await shot('staffflow-checkin');
  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
