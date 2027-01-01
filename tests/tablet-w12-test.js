// Run: node tests/tablet-w12-test.js [screenshot folder]
// Store tablet staff flows from the Dec 26 anchor playtest (a10, a11), in the demo app:
//   1. store mode with no PINs: the owner's (or a manager's) login sets its own PIN on the pad, then opens Team;
//      a Front desk login is told to ask the owner (no link to a Team screen it can't open)
//   2. Clock out locks the tablet at once (Dec 27 anchor 8), and Done locks it too ("Who's working?")
//   3. a cash refund under the limit never says both "get someone to hand over the cash" and "nobody needs to call anyone"
//   4. Check my limit: the answer shows right under the button, and the same amount and answer sent again
//      within a minute (another note) is not saved twice
//   5. closing alone: a safety check above your level has "Left for the owner" as the main button
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); process.exit(0); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('dialog', d => d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && window.SSUpkeep && SSApp.upkeepDueLine, null, { timeout: 20000 });
  await page.evaluate(() => { SSShifts.ensure(); if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, wait) => { await page.evaluate(x => { location.hash = '#/x'; location.hash = x; SSApp.route(); }, hash); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));

  // ---------- 3 and 4. refund card ----------
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.handbook = S.handbook || {}; const hb = (S.handbook[S.site] = S.handbook[S.site] || {});
    hb.awayLog = []; hb.away = Object.assign({}, hb.away, { on: false, lim: Object.assign({}, (hb.away || {}).lim, { refund: 25 }) });
    if (S.till) { S.till.trained = {}; if (S.till.sites && S.till.sites[S.site]) S.till.sites[S.site].sessions = []; } SSApp.save(true); });
  await go('#/away/refund');
  const answer = async pairs => { for (const [g, v] of pairs) await page.locator('main [aria-label="' + g + '"] button', { hasText: v }).first().click(); await page.waitForTimeout(150); };
  await answer([['Did they buy it here?', 'Yes'], ['How is it?', 'Like new or unopened'], ['When did they buy it?', 'In the last 30 days'], ['Proof they bought it here?', 'Receipt, or I found it under their name'], ['How did they pay?', 'Cash']]);
  const card = await page.locator('main .card.away').innerText();
  // the cash-training rule (wave 10) stays: store policy. What a11 hit was "Nobody needs to call anyone" next to it.
  ok(/yours to decide/.test(card), 'under the limit: "yours to decide"');
  if (await page.evaluate(() => SSApp.drawerOn())) ok(!/Get .* to hand over/.test(card) || !/Nobody needs to call anyone/.test(card), 'never both "get someone to hand over the cash" and "nobody needs to call anyone"');
  await page.locator('main .card.away input[type=number]').fill('24');
  await page.locator('main .card.away input[maxlength="200"]').fill('book like new');
  await page.locator('main button', { hasText: 'Check my limit' }).click(); await page.waitForTimeout(500);
  const res = page.locator('main .awayres');
  const resTxt = await res.innerText();
  // pass 7/8: a cash refund written down while cash is blocked (no training here) now says "Written down, not given yet:
  // the cash waits for …" in place of "Get … to hand over"
  ok(/Sent to the owner's list|✓ Written down at/.test(resTxt) && /Nobody needs to call anyone/.test(resTxt) !== /Get .* to hand over|Written down, not given yet: the cash waits for/.test(resTxt), 'the answer: sent to the owner\'s list, and not both "nobody to call" and "get someone": ' + resTxt.slice(0, 120));
  ok(await page.evaluate(() => { const r = document.querySelector('main .awayres'), btn = [...document.querySelectorAll('main button')].find(x => x.textContent === 'Check my limit');
    return btn.nextElementSibling === r && r.getBoundingClientRect().top < innerHeight && r.getBoundingClientRect().bottom > 0; }), 'the answer is right under the button, on screen');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'tablet-w12-refund.png') });
  ok(await page.locator('main .card.away input[type=number]').inputValue() === '24', 'the amount stays with its answer (anchor 4, a08)');
  await page.locator('main .card.away input[type=number]').fill('24');
  await page.locator('main .card.away input[maxlength="200"]').fill('like new, receipt');
  await clearToasts();
  await page.locator('main button', { hasText: 'Check my limit' }).click(); await page.waitForTimeout(500);
  const n = await page.evaluate(() => { const S = SSApp.state(); return S.handbook[S.site].awayLog.filter(x => x.sit === 'refund').length; });
  ok(n === 1 && /already recorded/.test(await toasts()), 'the same $24 cash refund again within a minute (another note): not saved twice, it asks (' + n + ')');

  // ---------- 5. safety check above your level ----------
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff';
    (S.shifts.punches[S.site] || []).forEach(p => { if (!p.out) p.out = new Date().toISOString(); });
    S.upkeep = S.upkeep || {}; S.upkeep[S.site] = { done: { smoke: { d: '2026-10-01', by: 'Sample' } }, hist: {}, every: {}, off: {}, left: {} }; SSApp.save(true); });
  // Dec 27 anchor 11 (a10): the alarm test has its own row in the safety box; neither button looks already picked
  const cls = await page.evaluate(() => { const el = SSApp.upkeepDueLine('close'); if (!el) return null;
    const p = [...el.querySelectorAll('.up-safety p')].find(x => /smoke and CO alarms/.test(x.textContent)); if (!p) return null;
    const bt = t => [...p.querySelectorAll('button')].find(x => x.textContent === t || x.textContent.startsWith(t + ': '));
    return { left: bt('Leave for the owner') && bt('Leave for the owner').className, done: bt('Done') && bt('Done').className }; });
  // Dec 27 anchor 14 (a10, a12): a front desk closer gets no Done on a lead check, only Left for the owner
  ok(cls && /quiet/.test(cls.left || '') && !cls.done, 'closing alone, the alarm test: its own Left for the owner (quiet), no Done: ' + JSON.stringify(cls));

  // ---------- 2. Done after Clock out locks ----------
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap(); await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(600); };
  await page.evaluate(() => { const S = SSApp.state(), site = S.site, a = S.shifts.team[site].find(p => p.n === 'Alex (sample)');
    S.tier = 'owner'; S.shifts.punches[site] = (S.shifts.punches[site] || []).filter(p => p.pid !== a.id);
    localStorage.setItem('shop-steady-kiosk', site); document.body.classList.add('kiosk'); S.kioskWho = null; SSApp.save(true); });
  await go('#/kiosk');
  await page.locator('main .whotile', { hasText: 'Alex' }).first().tap(); await pad('1111');
  await go('#/kiosk', 2700);
  await page.locator('main .kioskin').tap(); await page.waitForTimeout(2700);
  await page.locator('main .kioskmain', { hasText: 'Clock out' }).tap(); await page.waitForTimeout(800); if (await page.locator('main .stepsask').count()) { await page.locator('main .stepsask button', { hasText: 'Clock out, ' }).tap(); await page.waitForTimeout(800); } // w28: closing steps not done are asked first
  const anyway = page.locator('main button', { hasText: /out anyway/i });
  if (await anyway.count()) { await anyway.first().tap(); await page.waitForTimeout(800); }
  // Dec 27 anchor 8 (a10): Clock out itself locks now; Done still locks after tapping in again
  ok(await page.evaluate(() => !SSApp.whoNow()) && /Who.s working\?/.test(await main()) && /Clocked out at .*\. Locked\./.test(await toasts()), 'Clock out locks it at once: "Clocked out at … Locked."');
  await page.locator('main .whotile', { hasText: 'Alex' }).first().tap(); await pad('1111'); await go('#/kiosk', 900);
  ok(await page.evaluate(() => !!SSApp.whoNow()) && /You are clocked out/.test(await main()), 'tapped in again: "You are clocked out"');
  await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  await page.locator('main .kioskdone').tap(); await page.waitForTimeout(600);
  ok(await page.evaluate(() => !SSApp.whoNow()) && /Who.s working\?/.test(await main()) && !/Hi, Alex/.test(await main()) && /Locked/.test(await toasts()), 'Done locks it: "Who\'s working?", nobody tapped in, "Locked"');

  // ---------- 1. no PINs yet ----------
  const saved = await page.evaluate(() => { const S = SSApp.state(), t = S.shifts.team[S.site], was = t.map(p => p.pinHash); t.forEach(p => { delete p.pinHash; }); S.kioskWho = null; SSApp.save(true); return was; });
  await page.evaluate(() => { SSApp.state().ownTier = 'staff'; SSApp.save(true); });
  await go('#/kiosk', 1000);
  ok(await page.locator('main .nopins').count() === 1 && !(await page.locator('main .ownpinbtn').count()) && /Ask the owner/.test(await page.locator('main .nopins').innerText()), 'a Front desk login: "Ask the owner", no way to set a manager PIN here');
  await page.evaluate(() => { SSApp.state().ownTier = 'owner'; SSApp.save(true); });
  await go('#/kiosk', 1000);
  ok(await page.locator('main .nopins .ownpinbtn').count() === 1 && await page.locator('main .ownpinbtn').count() === 1 && !(await page.locator('main .nopins a[href="#/team"]').count()), 'the owner\'s login: "Owner or manager: set your PIN", no link to the locked Team screen');
  await shot('tablet-w12-nopins');
  await page.locator('main .ownpinbtn').first().tap(); await page.waitForTimeout(400);
  const form = page.locator('main form.mgrpin');
  ok(await form.count() === 1, 'it asks for the owner\'s own PIN right here');
  const sel = form.locator('select[name=who]');
  if (await sel.count()) { const opts = await sel.locator('option').allInnerTexts(); await sel.selectOption({ index: opts.findIndex(t => /Owner/.test(t)) < 0 ? 0 : opts.findIndex(t => /Owner/.test(t)) }); }
  const nm = form.locator('input[name=n]'); if (await nm.count()) await nm.fill('Sample Owner');
  await form.locator('input[name=pin]').fill('4826');
  await form.locator('button[type=submit]').click(); await page.waitForTimeout(1200);
  const tile = page.locator('main .whotile:not(.else)');
  ok(await tile.count() >= 1 && !(await page.locator('main .nopins').count()), 'PIN saved: the name tiles show');
  await page.locator('main .whotile.else').tap(); await pad('4826');
  await go('#/team', 1200);
  ok(!/A manager opens this one|Only the owner opens this one/.test(await main()), 'tapped in with the new PIN, Team opens to set the others');
  await page.evaluate(was => { const S = SSApp.state(); S.shifts.team[S.site].forEach((p, i) => { if (was[i]) p.pinHash = was[i]; }); localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); S.kioskWho = null; SSApp.save(true); }, saved);

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
