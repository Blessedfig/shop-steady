// Dec 27 anchor 13 playtests (a10, a11, a12): staff day, round 5.
//   1. "How much help would you like?" is asked once per person: kept on the device under the person too
//   2. Staff Home on a phone, clocked out with no shift today: a Clock in button in the greeting
//   3. Closing with nothing counted in: the closing count leads, also when the Closing checklist is open; after a
//      closing count (anyone's) the count-in folds under "Someone starting a new shift? Count the drawer in ›"
//   4. Count-out fold: opening it brings it into view; typed cash sales survive a redraw
//   5. Surprise box: Start with no name stays on the screen with the box shown; typed names are kept
//   6. Home "Clock in or out" badge: one count per person, an old open clock-in said apart
//   7. "Who to ask": a stand-in owner name like "Store Owner" says "the owner"
//   8. Clock out with the opening steps untouched: one "steps not done" line (no stop)
//   9. Let it out: one sentence on who reads it, a bigger box, the rest under "Your rights ›"
// Run: node tests/staff5-w24-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const MORNING = new Date('2026-12-28T10:00:00');
const EVENING = new Date('2026-12-28T16:30:00');

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: OUT ? 2 : 1 });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: MORNING });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && window.SSRamp && SSApp.closingPicked, null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | '));
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  const resetTill = sessions => page.evaluate(ss => { const S = SSApp.state(); S.till = S.till || {}; S.till.sites = S.till.sites || {}; S.till.trained = {};
    S.till.trained[SSApp.me()] = new Date().toISOString();
    S.till.sites[S.site] = { float: 150, cap: 300, allow: 5, seeded: true, sessions: ss || [] }; Object.keys(localStorage).filter(k => k.startsWith('ss-till-')).forEach(k => localStorage.removeItem(k)); SSApp.save(true); }, sessions);
  const tapIn = async (tile, pin) => { await page.locator('main .whotile', { hasText: tile }).first().tap(); await page.waitForTimeout(300);
    for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap();
    await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(1000); };

  // ---------- 1. help level, store tablet ----------
  await page.evaluate(() => { const S = SSApp.state(); localStorage.removeItem('shop-steady-mode'); localStorage.removeItem('shop-steady-helpwho'); S.ramp = S.ramp || {}; S.ramp.modes = {};
    S.shifts.punches[S.site] = []; localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null; SSApp.save(true); });
  await go('owner', '#/kiosk');
  await tapIn('Sam', '2222');
  await go('staff', '#/home');
  ok(await page.locator('main .modeask').count() === 1, 'tablet, Sam tapped in, never picked: asked once');
  await page.locator('main .modeask button').nth(1).tap(); await page.waitForTimeout(700);
  const lo = await page.evaluate(() => JSON.parse(localStorage.getItem('shop-steady-helpwho') || '{}'));
  ok(Object.values(lo).includes('expert') && Object.keys(lo).every(k => !/@/.test(k)), 'kept on this device under Sam\'s key (' + JSON.stringify(lo) + ')');
  await page.evaluate(() => { SSApp.state().ramp.modes = {}; SSApp.save(true); }); // the synced copy is gone (or not here yet)
  await go('staff', '#/till'); await go('staff', '#/home');
  ok(await page.locator('main .modeask').count() === 0, 'back on Home without the synced copy: not asked again');
  await page.reload(); await page.locator('main .view').first().waitFor(); await page.waitForTimeout(1200);
  await go('staff', '#/home');
  ok(await page.locator('main .modeask').count() === 0, 'after a reload: not asked again');
  await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); SSApp.state().kioskWho = null; SSApp.setHelpLevel('expert'); SSApp.save(true); });

  // ---------- 7. who to ask ----------
  await page.evaluate(() => { const S = SSApp.state(); const t = S.shifts.team[S.site]; const o = t.find(p => p.tier === 'owner'); window.__ownN = o.n; o.n = 'Store Owner';
    Object.keys(localStorage).filter(k => k.startsWith('ss-firstweek-hide')).forEach(k => localStorage.removeItem(k)); S.till = S.till || {}; S.till.trained = {}; SSApp.save(true); });
  await go('staff', '#/home');
  const fw = await page.locator('main .firstweek').innerText().catch(() => '');
  ok(/Who to ask: the owner/.test(fw) && !/Store \(owner\)/.test(fw), '"Who to ask: the owner", not "Store (owner)" (' + (fw.match(/Who to ask:[^\n]*/) || [''])[0] + ')');
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.team[S.site].find(p => p.tier === 'owner').n = window.__ownN; SSApp.save(true); });

  // ---------- 2. Clock in in the greeting ----------
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; const me = SSApp.me(); S.shifts.sched = S.shifts.sched || {};
    Object.keys(S.shifts.sched).forEach(k => { if (Array.isArray(S.shifts.sched[k])) S.shifts.sched[k] = S.shifts.sched[k].filter(s => !(s.who === me && s.date === '2026-12-28')); }); SSApp.save(true); });
  await go('staff', '#/home');
  const cs = await page.evaluate(() => { const c = SSApp.clockState && SSApp.clockState(); return c ? { in: c.in, shift: c.shiftToday } : null; });
  const hi = page.locator('main .simplehead button.hiclockin');
  ok(cs && !cs.in && !cs.shift && await hi.count() === 1, 'clocked out, no shift today: Clock in sits in the greeting (' + JSON.stringify(cs) + ')');
  const hiTop = await hi.evaluate(e => e.getBoundingClientRect().top).catch(() => 9999);
  ok(hiTop < 400, 'near the top of a phone screen (' + Math.round(hiTop) + 'px)');
  await shot('w24-hiclockin');
  await hi.tap(); await page.waitForTimeout(900);
  ok(await page.evaluate(() => SSApp.clockState().in) && await page.locator('main .simplehead button.hiclockin').count() === 0, 'one tap clocks in; then it is gone');

  // ---------- 8. clock out, opening steps untouched ----------
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.checks = {}; SSApp.save(true); });
  await go('staff', '#/clock', 600); await page.waitForTimeout(2600); await clearToasts();
  await page.locator('main .myclock button', { hasText: /^Clock out$/ }).click(); await page.waitForTimeout(700);
  const t8 = await toasts();
  ok(/Still open: \d+ steps? not done on Today's checklist/.test(t8), 'the clock-out message says the opening steps are not done (' + t8.slice(0, 160) + ')');
  ok(!/Undo/.test(t8) || /Undo clock out/.test(t8), 'no new confirm or undo for it');
  const so = page.locator('main .myclock .stillopen');
  ok(await so.locator('a[href="#/checklists"]', { hasText: "Today's checklist ›" }).count() === 1, 'the card links "Today\'s checklist ›"');
  ok(await page.evaluate(() => !SSApp.clockState().in), 'the clock-out went through');

  // ---------- 6. clock badge ----------
  const badge = await page.evaluate(() => { const S = SSApp.state(), t = S.shifts.team[S.site].filter(p => p.tier !== 'owner'), now = Date.now();
    S.shifts.punches[S.site] = [
      { id: 'b1', pid: t[0].id, who: t[0].n, in: new Date(now - 3600e3).toISOString(), out: null, brk: 0 },
      { id: 'b2', pid: t[1].id, who: t[1].n, in: new Date(now - 30 * 3600e3).toISOString(), out: null, brk: 0 }];
    localStorage.setItem('shop-steady-kiosk', S.site); const r = SSApp.badges.clock(); localStorage.removeItem('shop-steady-kiosk');
    S.shifts.punches[S.site] = []; SSApp.save(true); return r && r.t; });
  ok(badge === '1 on the clock · 1 clock-out missing', 'tablet badge: "' + badge + '"');

  // ---------- 9. Let it out ----------
  await go('staff', '#/teamvoice');
  const hw = page.locator('main .heardwho');
  ok(/^Who reads this: the store manager and the owner/.test(await hw.locator('p').first().innerText()), 'one sentence on who reads it');
  ok(await hw.locator('details.heardrights').count() === 1 && !(await hw.locator('details.heardrights').evaluate(d => d.open)) && /Your rights ›/.test(await hw.locator('details.heardrights > summary').innerText()), 'the rest folds under "Your rights ›"');
  ok(!/owed an answer/.test(await hw.innerText()), 'the long list is folded');
  ok(await page.locator('main textarea[name=what]').getAttribute('rows') === '8', 'a bigger box');
  await shot('w24-letitout');

  // ---------- 5. surprise box ----------
  await go('staff', '#/checkin');
  const sb = page.locator('main details.surprisebox');
  if (!(await sb.evaluate(d => d.open))) await sb.locator('summary').click();
  const before = await page.evaluate(() => (SSApp.state().receiving || []).length);
  await sb.locator('button', { hasText: 'Start checking it in' }).tap(); await page.waitForTimeout(500);
  ok(await page.evaluate(() => location.hash) === '#/checkin' && await page.locator('main .fromneed').isVisible() && await page.evaluate(() => (SSApp.state().receiving || []).length) === before, 'no name: stays here with the box shown, nothing started');
  await sb.locator('input').click(); await page.keyboard.type('Ingram', { delay: 110 }); await page.waitForTimeout(50);
  await sb.locator('button', { hasText: 'Start checking it in' }).tap(); await page.waitForTimeout(900);
  ok(/From: Ingram/.test(await page.locator('main .fromline').innerText().catch(() => '')), 'typed slowly, tapped at once: "From: Ingram"');
  await go('staff', '#/checkin');
  if (!(await sb.evaluate(d => d.open))) await sb.locator('summary').click();
  await sb.locator('button', { hasText: 'Start checking it in' }).tap(); await page.waitForTimeout(300);
  await page.locator('main .fromneed button', { hasText: 'No name on it? Start anyway' }).tap(); await page.waitForTimeout(800);
  ok(/^#\/checkin\/./.test(await page.evaluate(() => location.hash)) && /not written yet/.test(await page.locator('main .fromline').innerText().catch(() => '')), 'a box with no label can still start');

  // ---------- 4. count-out fold ----------
  await resetTill([]);
  await page.evaluate(() => { const S = SSApp.state(); S.till.sites[S.site].sessions.push({ id: 'w24s', site: S.site, who: SSApp.me(), inAt: new Date(Date.now() - 3600e3).toISOString(), inTotal: 150, inWant: 150, events: [], sales: null, refunds: null }); SSApp.save(true); });
  await go('staff', '#/till');
  const fold = page.locator('main details.tillout-fold');
  ok(await fold.count() === 1, 'morning: the count-out waits folded');
  await fold.locator('> summary').click(); await page.waitForTimeout(500);
  const top = await fold.evaluate(d => d.getBoundingClientRect().top);
  ok(top >= -2 && top < 120, 'opening it brings it to the top of the screen (' + Math.round(top) + 'px)');
  await page.locator('main input[name=sales]').fill('42.50'); await page.waitForTimeout(200);
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
  ok(await page.locator('main input[name=sales]').inputValue() === '42.50', 'typed cash sales kept through a redraw');
  await resetTill([]);

  // ---------- 3. closing: the closing count leads ----------
  await page.evaluate(() => SSApp.route());
  await go('staff', '#/checklists');
  await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(300);
  await go('staff', '#/till');
  ok(await page.locator('main .closeall.card button.closeallbtn').count() === 1, 'morning, Closing checklist open, nothing counted in: the closing count leads');
  await go('staff', '#/checklists');
  await page.locator('main .seg button[data-part="open"]').click(); await page.waitForTimeout(300);
  await page.clock.setSystemTime(EVENING);
  await resetTill([]);
  await go('staff', '#/till');
  const order = await page.evaluate(() => { const c = document.querySelector('main button.closeallbtn'), h2 = [...document.querySelectorAll('main h2')].find(x => /Count the drawer in/.test(x.textContent));
    return { c: !!c, before: !!(c && h2 && (c.compareDocumentPosition(h2) & Node.DOCUMENT_POSITION_FOLLOWING)), fold: !!document.querySelector('main details.tillinfold') }; });
  // fixw35 (anchor 23, a10): after 2 PM the count-in waits in a fold under the closing count
  ok(order.c && order.before && order.fold, '4:30 PM, nothing counted in: the closing count leads; the count-in is folded under it (' + JSON.stringify(order) + ')');
  await shot('w24-closing');
  await page.locator('main button.closeallbtn').click(); await page.waitForTimeout(600);
  const outF = page.locator('main form').filter({ has: page.locator('button', { hasText: 'Finish my drawer' }) });
  await page.locator('main input[name=sales]').fill('86');
  await outF.locator('input[name=b100]').fill('2'); await outF.locator('input[name=b20]').fill('1'); await outF.locator('input[name=b10]').fill('1'); await outF.locator('input[name=b5]').fill('1'); await outF.locator('input[name=b1]').fill('1');
  const done = () => page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.every(x => x.closeAt); });
  for (let i = 0; i < 4 && !(await done()); i++) { await outF.locator('button', { hasText: 'Finish my drawer' }).click(); await page.waitForTimeout(400); }
  ok(await done(), 'closing count finished');
  await page.evaluate(() => { const S = SSApp.state(); const x = S.till.sites[S.site].sessions[0]; x.closedBy = 'Someone else'; SSApp.save(true); });
  await go('staff', '#/till');
  ok(await page.locator('main details.tillnext').count() === 1 && /^Someone starting a new shift\? Count the drawer in ›/.test(await page.locator('main details.tillnext > summary').innerText()) && !(await page.locator('main details.tillnext').evaluate(d => d.open)) && await page.evaluate(() => [...document.querySelectorAll('main .closeall')].every(c => c.closest('details.tillnext'))), 'after a closing count (anyone\'s): the count-in stays folded');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
