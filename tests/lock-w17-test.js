// Dec 27 anchor 6 playtest (a10): Lock really means locked.
//   1. Store tablet, nobody tapped in: Back after Lock lands on "Who's working?", and every screen but the time clock,
//      the customer note and I need the owner shows it too (Checklists, Cash drawer, Cash training were open)
//   2. Unticking a step someone else ticked asks for their PIN or a manager's; the owner sees who took it off
// Run: node tests/lock-w17-test.js [screenshot folder]
// Run: node tests/tablet-w12-test.js [screenshot folder]
// Store tablet staff flows from the Dec 26 anchor playtest (a10, a11), in the demo app:
//   1. store mode with no PINs: the owner's (or a manager's) login sets its own PIN on the pad, then opens Team;
//      a Front desk login is told to ask the owner (no link to a Team screen it can't open)
//   2. Done after Clock out locks the tablet ("Who's working?")
//   3. a cash refund under the limit never says both "get someone to hand over the cash" and "nobody needs to call anyone"
//   4. Check and tell the owner: the answer shows right under the button, and the same amount and answer sent again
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
  const pad = async (pin, scope) => { const s = scope || page.locator('main'); for (const k of pin) await s.locator('.pinkeys button[aria-label="' + k + '"]').first().tap(); await s.locator('.pinkeys button[aria-label="Enter"]').first().tap(); await page.waitForTimeout(700); };
  const hash = () => page.evaluate(() => location.hash);
  // a plain step (not a clock or drawer step) on the opening list
  const step = await page.evaluate(() => { const L = SSShifts.lists().open; const i = L.findIndex(t => !/clock|drawer|till/i.test(t)); return { i, t: L[i] }; });
  ok(step.i >= 0, 'a plain opening step to tick: ' + step.t);
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null; SSApp.save(true); });
  await page.goto('https://shop.test/shop-steady/app/?demo#/kiosk');
  await page.waitForFunction(() => window.SSShifts && document.querySelector('main .whotile'), null, { timeout: 30000 });

  // ---------- 1. Back after Lock ----------
  await page.locator('main .whotile', { hasText: 'Alex' }).first().tap(); await pad('1111');
  await page.evaluate(() => { location.hash = '#/checklists'; }); await page.waitForTimeout(1200);
  ok(/Today's checklist/.test(await main()) && await page.locator('.whobar').count() === 1, 'tapped in: Checklists opens with the name bar');
  await page.locator('.whobar .whoswitch').click(); await page.waitForTimeout(800);
  ok(await hash() === '#/kiosk', 'Lock goes to Who\'s working?');
  await page.goBack(); await page.waitForTimeout(1200);
  ok(await hash() === '#/kiosk' && /Who's working\?/.test(await main()) && !/Today's checklist/.test(await main()), 'Back after Lock: still the lock screen, not Checklists (' + await hash() + ')');
  await shot('lock-w17-back');
  for (const hs of ['#/checklists', '#/till', '#/cashtrain', '#/myhours', '#/handoff', '#/home']) {
    await go(hs, 900);
    ok(await hash() === '#/kiosk' && !(await page.locator('main input[type=checkbox]').count()), 'locked: ' + hs + ' shows the lock screen');
  }
  for (const hs of ['#/jot', '#/needowner']) { await go(hs, 900); ok(await hash() === hs, 'locked: ' + hs + ' still opens (add only)'); }
  // the auto-lock after the lock time, then Back
  await go('#/kiosk', 600);
  await page.locator('main .whotile', { hasText: 'Alex' }).first().tap(); await pad('1111');
  await go('#/till', 900);
  await page.evaluate(() => { SSApp.state().kioskWho.at = Date.now() - 3600e3; SSApp.save(true); });
  await page.waitForTimeout(5600);
  ok(await hash() === '#/kiosk', 'the auto-lock goes to Who\'s working?');
  await page.goBack(); await page.waitForTimeout(1000);
  ok(await hash() === '#/kiosk', 'Back after the auto-lock: still the lock screen');

  // ---------- 2. someone else's tick ----------
  await page.evaluate(s => { const S = SSApp.state(), d = new Date(), key = S.site + ':' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    S.shifts.checks[key] = { ['open' + s.i]: { t: s.t, by: 'Sam (sample)', at: new Date(Date.now() - 600e3).toISOString(), photo: null } }; SSApp.save(true); }, step);
  await go('#/kiosk', 600);
  await page.locator('main .whotile', { hasText: 'Alex' }).first().tap(); await pad('1111');
  await go('#/checklists', 1200);
  await page.locator('main .seg button[data-part="open"]').click(); await page.waitForTimeout(500);
  const row = page.locator('main label.checkrow', { hasText: step.t }).first();
  const box = () => row.locator('input[type=checkbox]');
  const tickNow = () => page.evaluate(s => { const S = SSApp.state(); return Object.entries(S.shifts.checks).filter(([k]) => k.startsWith(S.site + ':')).some(([, d]) => Object.keys(d).some(k => k.startsWith('open') && d[k] && d[k].t === s.t)); }, step);
  await box().click(); await page.waitForTimeout(500);
  const ask = page.locator('main .cl-offask');
  ok(await ask.count() === 1 && /Sam ticked this/.test(await ask.innerText()), 'untick Sam\'s step as Alex: asks for Sam\'s or a manager\'s PIN');
  ok(await box().isChecked() && await tickNow(), 'it stays ticked until then');
  await shot('lock-w17-pin');
  await pad('1111', ask);
  ok(await tickNow() && await ask.count() === 1 && /not Sam's or a manager's/.test(await toasts()), 'Alex\'s own PIN does not take it off');
  await clearToasts();
  await pad('3333', ask);
  ok(!(await tickNow()) && await ask.count() === 0 && !(await box().isChecked()), 'a manager\'s PIN takes it off');
  const off = await page.evaluate(() => { const S = SSApp.state(); return Object.values(S.shifts.checks).map(d => d._off).filter(Boolean).flat().pop(); });
  ok(off && off.by === 'Sam (sample)' && off.off === 'Alex (sample)' && off.ok === 'Jordan (sample)' && off.offAt && off.at, 'the record keeps who ticked it, who took it off and whose PIN: ' + JSON.stringify(off));
  // your own tick comes off as before
  await clearToasts();
  await box().click(); await page.waitForTimeout(500);
  ok(await tickNow(), 'Alex ticks it again');
  await box().click(); await page.waitForTimeout(500);
  ok(!(await tickNow()) && await ask.count() === 0 && /Unticked/.test(await toasts()), 'Alex unticks their own tick with no PIN, with Undo');
  // the owner sees it
  await page.locator('.whobar .whoswitch').click(); await page.waitForTimeout(500);
  await page.evaluate(() => { const S = SSApp.state(); localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); S.kioskWho = null; S.tier = 'owner'; SSApp.save(true); });
  await go('#/checklists', 1200);
  await page.locator('main .seg button[data-part="open"]').click(); await page.waitForTimeout(500);
  const ol = await page.locator('main .cl-off').allInnerTexts();
  ok(ol.some(t => /Unticked by Alex .* with Jordan's PIN \(ticked by Sam /.test(t)), 'the owner sees "Unticked by Alex … with Jordan\'s PIN (ticked by Sam …)": ' + ol.join(' | '));

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All lock-w17 checks passed');
  process.exit(fails ? 1 : 0);
})();
