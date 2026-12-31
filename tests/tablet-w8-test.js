// Wave 8 (Dec 24, bot reports zv317, zv322, zv319, zv315; council r125 G): the store tablet.
//   1. Owner Today: a "Set up the store tablet" card while a helper exists and no store tablet is set up; the
//      Quick start done screen has a real Store mode button.
//   2. "Under 16" in the Add someone form and the Quick start helper step.
//   3. On the shared tablet the Team list hides each hourly rate until "Show pay".
//   4. The owner tapped in on the store tablet is locked on a fresh open of the app, and is told how it locks.
//   5. Typed text in Add someone stays after a redraw (the PIN only while you stay on Team, saves-w28).
// Run: node tests/tablet-w8-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1, null, { timeout: 15000 });

  const go = async (hash, wait) => { await page.evaluate(hs => { location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap(); await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(600); };
  const tapIn = async (n, pin) => { await go('#/kiosk', 900); await page.locator('main .whotile', { hasText: n }).first().tap(); await pad(pin); };
  const kioskOn = () => page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null; SSApp.save(true); });
  const kioskOff = () => page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); localStorage.removeItem('shop-steady-shared'); document.body.classList.remove('kiosk'); const S = SSApp.state(); S.kioskWho = null; S.tier = 'owner'; SSApp.save(true); });

  // ---------- 1. the store tablet card on Today ----------
  await page.evaluate(() => { const S = SSApp.state(), site = S.site; S.tier = 'owner'; S.shifts.punches[site] = (S.shifts.punches[site] || []).filter(p => p.via !== 'tablet');
    S.shifts.opts = S.shifts.opts || {}; S.shifts.opts[site] = Object.assign(S.shifts.opts[site] || {}, { tabletSet: null });
    localStorage.setItem('stube-quickstart-hidden', site); SSApp.save(true); });
  await go('#/home');
  ok(!(await page.locator('main .tabletcard').count()), 'no tablet card while only sample people are on the team');
  const added = await page.evaluate(() => SSApp.teamAdd({ n: 'Kit W8', tier: 'staff', pin: '483920', rate: 12, under16: true }));
  ok(added === 'ok', 'teamAdd adds a helper: ' + added);
  ok(await page.evaluate(() => SSApp.teamNow().find(p => p.n === 'Kit W8').under16 === true), 'teamAdd keeps "Under 16"');
  await go('#/home');
  ok(/Set up the store tablet/.test(await page.locator('main .tabletcard').innerText().catch(() => '')), 'Today shows "Set up the store tablet" once a helper is on the team');
  ok((await page.locator('main .tabletcard a[href="#/kiosk"]').count()) === 1, 'the card has a real Store mode button');
  await shot('tablet-w8-card');
  await page.locator('main .tabletcard a[href="#/kiosk"]').click(); await page.waitForTimeout(600);
  ok(/Make this the store tablet\?/.test(await main()), 'the button opens Store mode (asks first)');
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.opts[S.site].tabletSet = '2026-12-24'; SSApp.save(true); });
  await go('#/home');
  ok(!(await page.locator('main .tabletcard').count()), 'the card goes once the store tablet is set up');
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.opts[S.site].tabletSet = null; SSApp.save(true); });
  await go('#/home'); await page.locator('main .tabletcard button', { hasText: 'Not now' }).click(); await go('#/home');
  ok(!(await page.locator('main .tabletcard').count()), '"Not now" hides the card');
  // the Quick start done screen
  await page.evaluate(() => { const S = SSApp.state(); S.setup[S.site] = S.setup[S.site] || {}; S.setup[S.site].quick = { step: 4 }; SSApp.save(true); });
  await go('#/start');
  ok((await page.locator('main .qsnext a[href="#/kiosk"]').count()) === 1, 'the Quick start done screen has a Store mode button');
  await page.evaluate(() => { const S = SSApp.state(); S.setup[S.site].quick = { step: 2 }; SSApp.save(true); });
  await go('#/start');
  ok((await page.locator('main .qs input[type=checkbox][data-k="u16"]').count()) === 1 && /Under 16/.test(await main()), 'Quick start helper step has "Under 16"');
  await page.evaluate(() => { const S = SSApp.state(); S.setup[S.site].quick = { step: 4, done: true }; SSApp.save(true); });

  // ---------- 2 and 5. Add someone: Under 16, and typed text stays after a redraw ----------
  await go('#/team', 1200);
  ok((await page.locator('main form.addperson input[name="u16"]').count()) === 1, 'Add someone has an "Under 16" box');
  const f = page.locator('main form.addperson');
  await f.locator('input[name="n"]').fill('Robin W8'); await f.locator('input[name="rate"]').fill('11.5');
  await f.locator('input[name="u16"]').check(); await f.locator('input[name="pin"]').fill('571946');
  await go('#/team', 1200); // a redraw, like a row's PIN or a sync
  ok(await f.locator('input[name="n"]').inputValue() === 'Robin W8' && await f.locator('input[name="rate"]').inputValue() === '11.5' && await f.locator('input[name="u16"]').isChecked(), 'name, pay and Under 16 stay after a redraw');
  // saves-w28 (a03): the PIN is held in memory (never saved) while you stay on Team, so a sync can't empty it
  ok(await f.locator('input[name="pin"]').inputValue() === '571946', 'the PIN stays through a redraw on Team (memory only)');
  await go('#/home', 400); await go('#/team', 1200);
  ok(await f.locator('input[name="pin"]').inputValue() === '', 'leaving Team drops the PIN');
  await f.locator('input[name="pin"]').fill('571946'); await f.locator('button[type=submit]').click(); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => { const p = SSApp.teamNow().find(x => x.n === 'Robin W8'); return !!(p && p.under16); }), 'Add to team saves Under 16');
  ok(await f.locator('input[name="n"]').inputValue() === '', 'the form is empty after the person is added');

  // ---------- 3. Team on the shared tablet: rates wait for a tap ----------
  await go('#/team', 1200);
  ok(/\$12\.00\/h/.test(await main()), 'on the owner\'s own phone the Team list shows rates');
  await kioskOn(); await tapIn('Owner', '9999');
  await go('#/team', 1200);
  const vis = await page.evaluate(() => [...document.querySelectorAll('main .list .item')].map(it => { const c = it.cloneNode(true); c.querySelectorAll('details:not([open]) > :not(summary)').forEach(x => x.remove());
    c.querySelectorAll('details:not([open])').forEach(d => { [...d.childNodes].forEach(n => { if (n.nodeType === 3) n.remove(); }); }); return c.textContent; }).join(' '));
  ok(!/\$\d+\.\d\d\/h/.test(vis), 'on the store tablet no rate shows before "Show pay"');
  ok((await page.locator('main details.teampay summary', { hasText: 'Show pay' }).count()) > 0, 'each rate sits under "Show pay"');
  await page.locator('main details.teampay summary').first().click();
  ok(/\$\d+\.\d\d\/h/.test(await page.locator('main details.teampay').first().innerText()), 'tapping "Show pay" shows the rate');
  await shot('tablet-w8-teampay');

  // ---------- 4. the owner tapped in: how it locks, and a fresh open locks ----------
  await go('#/kiosk', 900);
  ok(/lock again when you tap Done or Lock \/ switch person, after 2 minutes with no tap, or when the app is closed/.test(await main()), 'the owner is told how the tablet locks');
  await shot('tablet-w8-lockhow');
  await page.reload(); await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  ok(await page.evaluate(() => !SSApp.whoNow()), 'a reload locks the owner out too (anchor 5, a01: rules-w16-test)');
  const p2 = await ctx.newPage(); p2.on('pageerror', e => errs.push(e.message));
  await page.close();
  await p2.goto('https://shop.test/shop-steady/app/?demo#/home'); await p2.locator('main .view').first().waitFor(); await p2.waitForTimeout(800);
  ok(await p2.evaluate(() => !SSApp.whoNow() && !SSApp.state().kioskWho), 'opening the app again locks the owner out (back to Who\'s working)');
  ok(/Who.s working\?/.test(await p2.locator('main').innerText()), 'it opens on Who\'s working?');
  // fixw33 (anchor 21, a10): a clerk tapped in is asked for the PIN again on a fresh open too
  await p2.evaluate(() => { const S = SSApp.state(), a = S.shifts.team[S.site].find(p => p.tier === 'staff' && !p.left); S.kioskWho = { n: a.n, id: a.id, at: Date.now(), since: Date.now() }; SSApp.save(true); });
  const p3 = await ctx.newPage(); await p2.close();
  await p3.goto('https://shop.test/shop-steady/app/?demo#/home'); await p3.locator('main .view').first().waitFor(); await p3.waitForTimeout(800);
  ok(await p3.evaluate(() => !SSApp.state().kioskWho), 'a clerk tapped in is asked for the PIN again on a fresh open');
  await p3.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); const S = SSApp.state(); S.kioskWho = null; SSApp.save(true); });

  ok(!errs.length, 'no page errors: ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
