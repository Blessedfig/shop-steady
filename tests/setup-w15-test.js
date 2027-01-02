// Fixw15 (Dec 26 anchor 4 playtests a01-a04): what you type in setup is kept and shown back.
//  1. Quick start step 1: the sales tax rate box shows for every state, right under it, and stays through a redraw
//     (a sync landing put the state back but hid the box, so the rate was lost). Next saves the rate at once,
//     Done says "Sales tax: 8.25%", and "Change" opens step 1 with the saved state and rate filled.
//  2. The state's own rate is words only ("state 5.75% + your county or city"), no one-tap state-only rate.
//  3. "When did the store open?" in step 1 (or "Not open yet"), the same day Business details keeps. With no day:
//     no empty earlier sales tax periods, and no "$X for earlier ones" estimated tax.
//  4. The owner name typed in Quick start shows in Business details and on the lender package; so do the name and kind.
//  5. A kind picked on Today's card shows folded in Quick start, with Change.
// Run: node tests/setup-w15-test.js [screenshot folder]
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
  await page.clock.install({ time: new Date('2026-12-27T09:05:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/home'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(500); };
  const txt = () => page.locator('main').innerText();
  const redraw = async () => { await page.evaluate(() => { SSApp.keepTyped = true; SSApp.route(); }); await page.waitForTimeout(300); }; // what a sync landing does
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.facts && SSApp.VIEWS.start && SSApp.VIEWS.bizinfo && SSApp.books && SSApp.daySales && SSApp.storeWay && SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); SSApp.save(true); });
  const fresh = () => page.evaluate(async () => { const S = SSApp.state(); SSApp.setStoreTax(null); await SSApp.facts.set('business.state', null);
    S.setup.main = { name: '', quick: { step: 0 }, way: Object.assign({}, SSApp.storeWay.DEFAULT) }; S.tax = Object.assign({}, S.tax); delete S.tax.opened; delete S.tax.notOpen; SSApp.save(true); SSApp.fillSwitchers(); });
  const box = () => page.locator('main .qs input[aria-label="Sales tax rate (%), optional"]');
  const sel = () => page.locator('main .qs select[aria-label="State the store is in"]');

  // ---------- 1, 2. the rate is kept ----------
  await fresh(); await go('#/start');
  ok(await box().isVisible(), '1. the rate box shows before a state is picked');
  await sel().selectOption('OH'); await page.waitForTimeout(200);
  const hint = await page.locator('main .qs label:has(input[aria-label="Sales tax rate (%), optional"])').innerText();
  ok(/Ohio: state 5\.75% \+ your county or city\. Look up your total rate\./.test(hint), '2. Ohio: the state rate is words, plus county or city (' + hint.replace(/\n/g, ' ') + ')');
  ok(await page.locator('main .qs button', { hasText: /^Use \d/ }).count() === 0, '2. no one-tap state-only rate in step 1');
  await sel().selectOption('TX'); await page.waitForTimeout(200);
  await page.fill('main .qs input[aria-label="Business name"]', 'Corner Tacos');
  await page.locator('main .qs .qstype[data-kind=diner]').click();
  await redraw();
  ok(await sel().inputValue() === 'TX' && await box().isVisible(), '1. after a redraw: Texas still picked and the rate box still shows');
  ok(await page.getAttribute('main .qs .qstype[data-kind=diner]', 'aria-checked') === 'true', '1. after a redraw: the picked kind is still picked');
  await box().fill('8.25'); await redraw();
  ok(await box().inputValue() === '8.25', '1. after a redraw: the typed rate is still there');
  await page.locator('main .qs label.checkrow:has-text("Open now") input').check();
  await page.locator('main .qs input[aria-label="Day the store opened"]').fill('2026-11-02');
  await shot('setup-w15-step1');
  await page.locator('main .qs .row .btn', { hasText: 'Next' }).click(); await page.waitForTimeout(300);
  let r = await page.evaluate(() => ({ tax: SSApp.storeTax('main'), st: SSApp.taxState().code, type: SSApp.setupOf('main').type, name: SSApp.setupOf('main').name, opened: SSApp.state().tax.opened, step: SSApp.state().setup.main.quick.step }));
  ok(r.tax === 8.25 && r.st === 'TX', '1. Next saves the rate and the state at once (' + JSON.stringify(r) + ')');
  ok(r.type === 'diner' && r.name === 'Corner Tacos' && r.step === 1, '1. and the name and kind; on to step 2');
  ok(r.opened === '2026-11-02', '3. the opening day is saved where Business details keeps it');
  await page.evaluate(() => { SSApp.state().setup.main.quick.step = 4; SSApp.save(true); }); await go('#/start');
  const said = await page.locator('main .qstax').innerText();
  ok(/^Sales tax: 8\.25%/.test(said), '1. Done says the rate back (' + said + ')');
  await page.locator('main .qstax button').click(); await page.waitForTimeout(400);
  ok(await sel().inputValue() === 'TX' && await box().inputValue() === '8.25', '1. Change opens step 1 with the saved state and rate');
  ok(await page.locator('main .qs input[aria-label="Day the store opened"]').inputValue() === '2026-11-02', '3. and the saved opening day');
  // no rate typed: Done says so, and "Type it" opens step 1 with the state kept
  await page.evaluate(() => SSApp.setStoreTax(null)); await page.evaluate(() => { SSApp.state().setup.main.quick.step = 4; SSApp.save(true); }); await go('#/start');
  ok(/no rate yet/.test(await page.locator('main .qstax').innerText()), '1. no rate: Done says "no rate yet"');
  await page.locator('main .qstax button', { hasText: 'Type it' }).click(); await page.waitForTimeout(400);
  ok(await sel().inputValue() === 'TX' && await box().isVisible() && await box().inputValue() === '', '1. "Type it": step 1 with Texas picked and the box ready');

  // ---------- 3. Business details shows the day; "Not open yet" ----------
  await page.evaluate(() => { const S = SSApp.state(); S.bizDemo = {}; SSApp.save(true); });
  await go('#/bizinfo'); await page.waitForTimeout(600);
  ok(await page.locator('#bizinfo input[aria-label="Day the store opened"]').inputValue() === '2026-11-02', '3. Business details shows the day typed in Quick start');
  await page.evaluate(() => { SSApp.state().setup.main.quick.step = 0; SSApp.save(true); }); await go('#/start');
  await page.locator('main .qs label.checkrow:has-text("Not open yet") input').check();
  await page.locator('main .qs .row .btn', { hasText: 'Next' }).click(); await page.waitForTimeout(300);
  r = await page.evaluate(() => ({ t: SSApp.state().tax, o: SSApp.books.openedFor(2026) }));
  ok(!r.t.opened && r.t.notOpen === '2026-12-27' && r.o === '2026-12-27', '3. "Not open yet": nothing counts before today (' + JSON.stringify(r) + ')');
  // no day known (a real store; the demo counts as open since 2022)
  r = await page.evaluate(async () => { const S = SSApp.state(); delete S.tax.notOpen; delete S.tax.opened;
    const c = await SSApp.books.compute(2026, 'all'); SSApp.demo = false;
    try { const ps = SSApp.daySales.stPeriods(), d = SSApp.books.taxDueFor(c);
      return { old: ps.filter(p => p.due < '2026-12-27' && !(p.tax.amt > 0) && !p.paid).map(p => p.name), text: d.text, ask: d.askOpen.length, opened: d.opened };
    } finally { SSApp.demo = true; } });
  ok(r.old.length === 0, '3. no day known: no empty earlier sales tax periods (' + r.old.join(', ') + ')');
  ok(!/for earlier ones/.test(r.text) && (!r.ask || /tell us when you opened/.test(r.text)), '3. no day known: no "$X for earlier ones" (' + r.text + ')');

  // ---------- 4. owner name, store name, kind ----------
  await page.evaluate(async () => { const S = SSApp.state(); S.tax.opened = '2026-11-02'; S.setup.main.quick = { done: true };
    S.shifts.team.main = (S.shifts.team.main || []).filter(p => p.tier !== 'owner'); SSApp.save(true);
    await SSApp.teamAdd({ n: 'Robin Tester', tier: 'owner', pin: '4821' }); });
  await go('#/bizinfo'); await page.waitForTimeout(600);
  const f = await page.evaluate(() => Object.fromEntries(['dba', 'store_type', 'contact_name'].map(k => [k, (document.querySelector('#bizinfo [name=' + k + ']') || {}).value])));
  ok(f.dba === 'Corner Tacos' && f.store_type === 'Restaurant or diner', '4. Business details shows the store name and kind from setup (' + JSON.stringify(f) + ')');
  ok(f.contact_name === 'Robin Tester', '4. and the owner name typed in setup');
  await go('#/loanpack'); await page.waitForTimeout(2500);
  const own = ((await page.locator('main .lr-pack').innerText().catch(() => '')).match(/Owner\(s\) and share[^\n]*/) || [''])[0];
  ok(/Robin Tester/.test(own), '4. the lender package names the owner (' + own + ')');

  // ---------- 5. a kind picked on Today is not asked again ----------
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main = { name: '', quick: { step: 0 }, way: Object.assign({}, SSApp.storeWay.DEFAULT) }; SSApp.save(true); SSApp.fillSwitchers(); });
  await go('#/home');
  await page.fill('main .sitesetup input', 'Shear Joy'); await page.locator('main .sitesetup .qstype[data-kind=salon]').click();
  await page.locator('main .sitesetup .sitesave').click(); await page.waitForTimeout(400);
  await go('#/start');
  ok(await page.locator('main .qs .qstype[data-kind]').count() === 0 && /Salon, barber/.test(await page.locator('main .qs .qskind').innerText()), '5. Quick start shows the kind from Today folded, no tiles');
  await shot('setup-w15-folded');
  await page.locator('main .qs .qskind button', { hasText: 'Change' }).click(); await page.waitForTimeout(300);
  ok(await page.locator('main .qs .qstype[data-kind]').count() > 10 && await page.getAttribute('main .qs .qstype[data-kind=salon]', 'aria-checked') === 'true', '5. Change opens the tiles, salon picked');
  await page.evaluate(async () => { await SSApp.facts.set('business.state', 'MN'); }); await go('#/start');
  await page.locator('main .qs .row .btn', { hasText: 'Next' }).click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => SSApp.setupOf('main').type === 'salon' && !SSApp.state().setup.main.kindOnToday), '5. Next keeps the kind; the next visit shows every kind');
  ok(!/null|undefined|NaN/.test(await txt()), 'no "null" or "undefined" on screen');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); fails++; done(); });
function done(){ console.log(fails ? fails + ' FAILED' : 'setup-w15: all passed'); process.exit(fails ? 1 : 0); }
