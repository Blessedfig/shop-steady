// Dec 27 anchor 11 playtests (a02, a03, a06, a09, a10, a11, a12): staff on the store tablet.
//   1. Untrained on Cash drawer: one big "Take the 5-minute cash training now" button, the rest under "Can't do it now? ›";
//      Your first week says "Take the cash training before your first shift"
//   2. Closing, nobody counted in: one button goes straight to one full count from the float, marked a closing count
//   3. A tap whose press takes focus from a typed box still lands (the box's redraw waits for the finger to lift)
//   4. Store tablet, on the clock: Clock out at the top of the "Good evening" Home, with My hours and pay
//   5. Lock / switch person: the same person's PIN goes back to their screen; someone else's doesn't
//   6. "A new version is ready" waits while typed text isn't saved, and says nothing typed is lost
//   7. Safety checks: each has its own Done / Left for the owner, none looks picked, not counted again below
//   8. A note about Sam's open clock-in reads "1 note about Sam's clock-in sent", not "1 time fix"
//   9. Rude customer: staff's card starts kind, the "no rule yet" line is for managers and the owner
//  10. "Read the notes from the last shift" opens the last notes to read; the checklist tile shows closing progress
// Run: node tests/staff3-w22-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const T0 = new Date('2026-12-28T17:30:00');

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: OUT ? 2 : 1 });
  let release = null;
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    let body = fs.readFileSync(f);
    if (release && f.endsWith(path.join('app', 'sw.js'))) body = String(body).replace(/CACHE = '[^']+'/, "CACHE = '" + release + "'");
    r.fulfill({ status: 200, body, contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: T0 });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.tillMissedCounts && SSApp.upkeepDueLine && SSApp.learnThis && window.SSUpdate, null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const resetTill = () => page.evaluate(() => { const S = SSApp.state(); S.till = S.till || {}; S.till.sites = S.till.sites || {}; S.till.trained = {};
    S.till.sites[S.site] = { float: 150, cap: 300, allow: 5, seeded: true, sessions: [] }; Object.keys(localStorage).filter(k => k.startsWith('ss-till-')).forEach(k => localStorage.removeItem(k)); SSApp.save(true); });
  const sessions = () => page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions; });
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });
  await resetTill();

  // ---------- 1. untrained: one button first ----------
  await go('staff', '#/till');
  const card = page.locator('main .card', { has: page.locator('h2', { hasText: 'Cash training first' }) });
  const first = card.locator('a, button, summary').first();
  ok(await first.evaluate(x => x.classList.contains('cashtrainnow')) && /Take the 5-minute cash training now|Take the 5-min quiz/.test(await first.innerText()) /* w28: at closing it says quiz */, 'untrained: "Take the 5-minute cash training now" comes first');
  ok(!(await card.locator('details.tillcant').evaluate(d => d.open)) && !(await page.locator('main details.tillclose').isVisible()), 'the paper count and other ways wait under "Can\'t do it now? ›"');
  ok(await card.locator('a').evaluateAll(as => as.every(a => a.textContent.trim() && a.getAttribute('href'))), 'no blank links on the card');
  await card.locator('details.tillcant > summary').click(); await page.waitForTimeout(150);
  ok(await page.locator('main details.tillclose').isVisible() && await page.locator('main button.paperdone').count() === 1, 'opened: the closing-without-training steps are there');
  await shot('w22-untrained');
  await go('staff', '#/home');
  ok(/(Do the 5-minute|Take the) cash training before your first shift|Cash training \(5 min\)\. Do this before your first shift/.test(await page.locator('main .firstweek').innerText().catch(() => '')), 'Your first week: "Take the cash training before your first shift"');

  // ---------- 2. closing, nobody counted in ----------
  await page.evaluate(() => { const S = SSApp.state(); S.till.trained[SSApp.me()] = new Date().toISOString(); SSApp.save(true); });
  await go('staff', '#/till');
  const cb = page.locator('main button.closeallbtn');
  ok(await cb.count() === 1 && await page.locator('main input.closingin').count() === 0, '5:30 PM, nothing counted in: one "Closing, and nobody counted in?" button, no box to tick');
  await cb.click(); await page.waitForTimeout(600);
  let ss = await sessions();
  ok(ss.length === 1 && ss[0].closingIn && ss[0].noCountIn && ss[0].inTotal === 150 && ss[0].inWant === 150, 'it starts a closing count from the $150.00 float');
  ok(/Cash sales for the whole day \(\$\)/.test(await main()) && /Closing count: nobody counted in/.test(await main()), 'straight to the count-out: whole day\'s cash sales, "Closing count: nobody counted in"');
  const outF = page.locator('main form').filter({ has: page.locator('button', { hasText: 'Finish my drawer' }) });
  await page.locator('main input[name=sales]').fill('212.50');
  await outF.locator('input[name=b100]').fill('3'); await outF.locator('input[name=b20]').fill('3'); await outF.locator('input[name=c25]').fill('10');
  for (let i = 0; i < 3 && !(await sessions())[0].closeAt; i++) { await outF.locator('button', { hasText: 'Finish my drawer' }).click(); await page.waitForTimeout(400); }
  ss = await sessions();
  ok(ss[0].closeAt && ss[0].expected === 362.5 && ss[0].diff === 0, 'the same math as before: expected $362.50 = float + cash sales (' + ss[0].expected + ', ' + ss[0].diff + ')');
  await shot('w22-closeall');
  await resetTill();

  // ---------- 3. a tap that takes focus from a box still lands ----------
  await page.evaluate(() => { window.__hits = 0; window.__val = ''; window.__realR = SSApp.R.checklists;
    SSApp.R.checklists = v => v.append(SSApp.h('input', { type: 'text', 'aria-label': 'Box', value: window.__val, onchange: e => { window.__val = e.target.value; SSApp.save(); SSApp.route(); } }),
      SSApp.h('button', { class: 'btn tbtn', type: 'button', onclick: () => { window.__hits++; } }, 'Next')); });
  await go('staff', '#/checklists');
  await page.locator('main input[aria-label=Box]').fill('hello');
  const bb = await page.locator('main .tbtn').boundingBox();
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down(); await page.waitForTimeout(120); await page.mouse.up(); await page.waitForTimeout(500);
  ok(await page.evaluate(() => window.__hits === 1 && window.__val === 'hello'), 'typed, then a finger-speed tap on Next: the box saves and the tap counts');
  ok(await page.locator('main .tbtn').count() === 1 && await page.locator('main input[aria-label=Box]').inputValue() === 'hello', 'the screen still redraws after the tap');
  await page.evaluate(() => { SSApp.R.checklists = window.__realR; });

  // ---------- 7, 10. closing list: safety box, messages link, tile ----------
  await page.evaluate(() => { const S = SSApp.state(); S.upkeep = S.upkeep || {};
    S.upkeep[S.site] = { done: { smoke: { d: '2026-10-01', by: 'Sample' }, extmonth: { d: '2026-10-01', by: 'Sample' }, emlights: { d: '2026-10-01', by: 'Sample' } }, hist: {}, every: {}, off: {}, left: {} }; S.shifts.checks = {}; SSApp.save(true); });
  await go('staff', '#/checklists');
  await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
  const sb = page.locator('main .up-safety');
  const leads = ['Test the smoke and CO alarms', 'Look over the fire extinguishers', 'Test the exit signs and emergency lights (30 seconds)'];
  const rows = await Promise.all(leads.map(t => sb.locator('p', { hasText: t }).first().locator('.up-safebtns button').evaluateAll(bs => bs.map(x => x.textContent + ':' + x.className))));
  // Dec 27 anchor 14 (a10, a12): below the check's level there is no Done, only Left for the owner
  ok(rows.every(r => r.length === 1 && /^Leave for the owner:.*quiet/.test(r[0])), 'each lead safety check has its own Left for the owner (quiet), no Done: ' + JSON.stringify(rows[0]));
  const dl = await page.locator('main .up-dueline').innerText();
  ok(await page.locator('main .up-notyours').count() === 0 && !/more for the shift lead or owner|things? for the shift lead/.test(dl), 'no second closed row counting the same checks again');
  ok(/do yours, and tap Leave for the owner on the others/.test(dl) && !/below/.test(dl), 'the line says to tap each one, not "below"');
  await sb.locator('button[aria-label="Leave for the owner: Test the smoke and CO alarms"]').click(); await page.waitForTimeout(300);
  ok(/↷ Test the smoke and CO alarms/.test(await page.locator('main .up-safety').innerText()), 'Left for the owner marks that one row ↷');
  await shot('w22-safety');
  await page.clock.setSystemTime(new Date('2026-12-28T11:00:00'));
  const tile = await page.evaluate(() => { const S = SSApp.state(), k = S.site + ':' + SSApp.isoDay(new Date()), c = {};
    for (let i = 0; i < 30; i++) c['open' + i] = { by: 'x', at: new Date().toISOString() };
    c.close1 = { by: 'x', at: new Date().toISOString() }; S.shifts.checks[k] = c; SSApp.save(true); return (SSApp.badges.checklists() || {}).t; });
  ok(/^Opening done ✓ · Closing: 1 of \d+$/.test(tile || ''), 'closing steps ticked in the morning: the tile shows closing progress (' + tile + ')');
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.checks = {}; SSApp.save(true); });
  await go('staff', '#/checklists');
  await page.locator('main .seg button[data-part="open"]').click(); await page.waitForTimeout(300);
  // fixw39 (anchor 27, a12): the bookstore step "Check messages and online orders" is now "Read the notes from the last shift"
  const msg = page.locator('main .cl-steps .checkrow', { hasText: 'Read the notes from the last shift' }).locator('a.cl-go').first();
  ok(await msg.getAttribute('href') === '#/handoff/read' && /Notes from the last shift/.test(await msg.innerText()), '"Read the notes from the last shift" links to the last shift\'s notes');
  await go('staff', '#/handoff/read');
  ok(await page.evaluate(() => { const r = document.querySelector('main .handrecent'), f = document.querySelector('main form'); return !!r && !!f && !!(r.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING); }), 'read mode: Recent notes first, the form under them');
  await page.clock.setSystemTime(T0);

  // ---------- 8. a note about Sam ----------
  await page.evaluate(() => SSApp.ownerAsk("TIME FIX: Sam's clock-in from Sun Dec 27, 12:02 PM is still open at closing today, and Sam is not here. Told by Alex. Please add their end time."));
  await page.waitForTimeout(200);
  const bd = await page.evaluate(() => (SSApp.badges.needowner() || {}).t);
  ok(bd === "1 note about Sam's clock-in sent, waiting for the owner", 'Home: "' + bd + '"');
  await page.evaluate(() => SSApp.ownerAsk('TIME FIX: I did not clock out on Sun. Please add my end time.'));
  const bd2 = await page.evaluate(() => (SSApp.badges.needowner() || {}).t);
  ok(/^1 time fix and 1 note about Sam's clock-in sent/.test(bd2 || ''), 'with a fix of your own too: "' + bd2 + '"');

  // ---------- 9. rude customer ----------
  await go('staff', '#/away/rudeme');
  let t = await main();
  ok(/Sorry that happened\. You did nothing wrong\./.test(t) && !/hasn't written their own rule/.test(t), 'staff: starts "Sorry that happened. You did nothing wrong.", no "the owner hasn\'t written" line');
  ok(await page.locator('main .rudekind').count() === 1, 'the kind line is on the card');
  await go('owner', '#/away/rudeme');
  ok(/hasn't written their own rule/.test(await main()), 'the owner still sees the "no rule yet" line, with the way to write one');

  // ---------- 6. the update bar waits ----------
  await go('staff', '#/handoff');
  release = 'shop-steady-v99999';
  await page.locator('main textarea').first().fill('Half a note');
  ok(await page.evaluate(() => SSUpdate.check()), 'a newer release is noticed');
  await page.waitForTimeout(300);
  let bar = page.locator('.ss-update');
  ok(/Nothing you typed is lost/.test(await bar.innerText()) && !(await bar.locator('button', { hasText: 'Update now' }).isVisible()), 'typed text not saved: the bar waits, "Nothing you typed is lost", no Update button');
  ok(await bar.evaluate(x => !x.closest('main') && getComputedStyle(x).position === 'sticky' && x.getBoundingClientRect().top < 200), 'it sits at the top, not over the bottom buttons and messages');
  await page.locator('main textarea').first().fill(''); await page.clock.runFor(3500);
  ok(await bar.locator('button', { hasText: 'Update now' }).isVisible(), 'nothing typed: Update now shows again');
  await page.evaluate(() => document.querySelectorAll('.ss-update').forEach(x => x.remove()));
  release = null;

  // ---------- 4, 5. store tablet ----------
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null; S.tier = 'owner'; SSApp.save(true); });
  const tapIn = async (tile, pin) => { await page.locator('main .whotile', { hasText: tile }).first().tap(); await page.waitForTimeout(300);
    for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap();
    await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(1000); };
  await go('owner', '#/kiosk');
  await tapIn('Alex', '1111');
  await page.locator('main .kioskcard button.kioskmain', { hasText: 'Clock in' }).tap(); await page.waitForTimeout(800);
  await page.clock.runFor(3000);
  await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(800);
  const ho = page.locator('main .homeout');
  ok(await ho.count() === 1 && await page.evaluate(() => { const v = document.querySelector('main .view'), h = v.querySelector('.homeout'), t = v.querySelector('.bigtiles'); return !!h && !!t && !!(h.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING); }), '"Good evening" Home on the clock: Clock out at the top, above the tiles');
  ok(await ho.locator('a.myhourslink').getAttribute('href') === '#/myhours', 'with "My hours and pay ›" going to the hours screen');
  await shot('w22-home-clockout');
  // 5. Lock / switch person, then the same PIN goes back
  await page.evaluate(() => { location.hash = '#/checklists'; }); await page.waitForTimeout(800);
  await page.locator('main .whoswitch').click(); await page.waitForTimeout(600);
  ok(await page.evaluate(() => location.hash) === '#/kiosk', 'Lock / switch person goes to Who\'s working?');
  await tapIn('Alex', '1111');
  ok(await page.evaluate(() => location.hash) === '#/checklists', 'Alex\'s PIN goes back to Checklists');
  await page.locator('main .whoswitch').click(); await page.waitForTimeout(600);
  await tapIn('Sam', '2222');
  ok(await page.evaluate(() => location.hash) === '#/kiosk' && /Sam/.test(await page.evaluate(() => (SSApp.whoNow() || {}).n || '')), 'someone else\'s PIN stays on their own Hi card');
  await page.locator('main .kioskdone').tap(); await page.waitForTimeout(500);
  await tapIn('Alex', '1111');
  await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(800);
  await page.clock.runFor(3000);
  await page.locator('main .homeout button', { hasText: 'Clock out' }).click(); await page.waitForTimeout(800); if (await page.locator('main .stepsask').count()) { await page.locator('main .stepsask button', { hasText: 'Clock out, ' }).click(); await page.waitForTimeout(700); } // w28: closing steps not done are asked first
  const open = await page.evaluate(() => { const S = SSApp.state(); return S.shifts.punches[S.site].filter(p => !p.out).length; });
  ok(open === 0 && await page.evaluate(() => location.hash) === '#/kiosk' && !(await page.evaluate(() => SSApp.whoNow())), 'Clock out at the top of Home clocks out and locks, like the Hi card');
  await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); SSApp.state().kioskWho = null; SSApp.save(true); });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
