// Wave 5 (Dec 24, bot reports zv294 new bookstore, zv287 salon; council r123 items 11 and B16):
//  1. Store facts › Open hours: Add opens a weekly grid that stays open through a redraw; Save says how it went;
//     the own-words reader reads "noon" as 12 PM
//  2. Quick start "A helper": the typed name stays through a redraw; optional hourly pay; the Team card shows pay or
//     "No pay yet", and pay is changed in a box on the card (no browser pop-up)
//  3. "Salon, barber, spa or other service": book, shelf, Shopify-only and rental tools start off; clients, not
//     customers; with another register, no "Connect Shopify" where typing sales works
//  4. "Room bookings from Airbnb emails" shows on Everything at a glance only for a store with rentals on
//  5. the chosen business-type card has a check mark and aria-checked
// Run: node tests/setup-w5-test.js [screenshot folder]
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
  const page = await c.newPage(); const errs = []; let dialogs = 0;
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => { dialogs++; d.accept(); });
  await page.clock.install({ time: new Date('2026-12-24T09:05:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/home'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(400); };
  const txt = () => page.locator('main').innerText();
  const toasts = () => page.locator('.toast').allInnerTexts().then(x => x.join(' | '));
  const ready = () => page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.facts && SSApp.usesShopify && SSApp.VIEWS.start && SSApp.VIEWS.glance && SSApp.VIEWS.team, null, { timeout: 15000 });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view')); await ready();
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); SSApp.save(true); });

  // ---------- 1. Open hours ----------
  ok(await page.evaluate(() => { const r = SSApp.facts.parse('Monday to Saturday 10 to 6, Sunday noon to 5pm', {})[0]; return r && JSON.stringify(r.val.sun) === '["12:00","17:00"]' && JSON.stringify(r.val.mon) === '["10:00","18:00"]'; }),
    '"Sunday noon to 5pm" reads as Sunday 12 PM to 5 PM, not closed');
  await page.evaluate(() => { const S = SSApp.state(); S.facts = null; SSApp.save(true); });
  await go('#/facts');
  const hrs = () => page.locator('main .factrow', { hasText: 'Open hours' }).first();
  await hrs().locator('button', { hasText: 'Add' }).click(); await page.waitForTimeout(200);
  ok(await page.locator('main .hohours').count() === 1, 'Add opens the weekly grid');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
  ok(await page.locator('main .hohours').count() === 1 && /Close/.test(await hrs().locator('button').first().innerText()), 'the grid stays open after a redraw, and the button says Close');
  await shot('setup-w5-hours');
  await hrs().locator('button', { hasText: 'Save hours' }).click(); await page.waitForTimeout(400);
  ok(/Hours saved/.test(await toasts()), 'Save hours says it saved: ' + await toasts());
  ok(/Mon–Fri 10 AM–6 PM/.test(await hrs().innerText()) && await page.locator('main .hohours').count() === 0, 'the hours show, and the grid closes');
  await page.fill('main .factsay textarea', 'Sunday noon to 5pm'); await page.locator('main .factsay button', { hasText: 'Read it' }).click(); await page.waitForTimeout(200);
  ok(/Sun 12 PM–5 PM/.test(await page.locator('main .factsay').innerText()), 'the own-words reader shows Sunday 12 PM to 5 PM');
  await page.locator('main .factsay input[type=checkbox]').first().uncheck();
  await page.locator('main .factsay button', { hasText: 'Save these' }).click();
  for (let i = 0; i < 30 && !/Nothing saved/.test(await toasts()); i++) await page.waitForTimeout(100); // a busy machine can take longer than one short wait
  ok(/Nothing saved: tick a line first/.test(await toasts()), 'Save with nothing ticked says so');

  // ---------- 2. Quick start: a helper ----------
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main = S.setup.main || {}; S.setup.main.quick = { step: 2 }; SSApp.save(true); });
  await go('#/start');
  await page.fill('main input[aria-label="Their name"]', 'Riley');
  await page.fill('main input[aria-label^="Their hourly pay"]', '16');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
  ok(await page.inputValue('main input[aria-label="Their name"]') === 'Riley' && await page.inputValue('main input[aria-label^="Their hourly pay"]') === '16', 'after a redraw: the typed name and pay are still there');
  await shot('setup-w5-helper');
  await page.fill('main input[aria-label^="Their PIN"]', '4826');
  await page.locator('main button', { hasText: 'Add and go on' }).click(); await page.waitForTimeout(500);
  const riley = await page.evaluate(() => { const p = SSApp.teamNow().find(x => x.n === 'Riley'); return p ? ((SSApp.state().pay.people || {})[p.id] || {}).rate : null; });
  ok(riley === 16, 'Riley is on the team with $16 an hour: ' + riley);
  await page.evaluate(() => SSApp.teamAdd({ n: 'Sam', tier: 'staff', pin: '5937' }));
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main.quick = { step: 4, done: true }; SSApp.save(true); });
  await go('#/team'); await page.waitForSelector('main .item');
  const row = n => page.locator('main .item', { has: page.locator('b', { hasText: new RegExp('^' + n + '$') }) }).first();
  ok(/\$16\.00\/h/.test(await row('Riley').innerText()) && await row('Riley').locator('.nopay').count() === 0, 'Team card shows Riley\'s pay');
  ok(await row('Sam').locator('.nopay', { hasText: 'No pay yet' }).count() === 1, 'Sam has a "No pay yet" badge');
  const d0 = dialogs;
  await row('Sam').locator('button', { hasText: 'Set pay' }).click(); await page.waitForTimeout(200);
  ok(await row('Sam').locator('.paybox input').count() === 1 && dialogs === d0, 'Set pay opens a box on the card, no pop-up');
  await row('Sam').locator('.paybox input').fill('15.5'); await row('Sam').locator('.paybox button[type=submit]').click(); await page.waitForTimeout(400);
  ok(/\$15\.50\/h/.test(await row('Sam').innerText()) && await row('Sam').locator('.nopay').count() === 0, 'saved: Sam shows $15.50/h and the badge is gone');
  ok(/Pay saved for Sam/.test(await toasts()), 'and it says so');

  // ---------- 3. Salon, barber, spa or other service ----------
  ok(await page.evaluate(() => [SSApp.typeFromWords('Day spa'), SSApp.typeFromWords('Barber shop'), SSApp.typeFromWords('Hair salon')].join()) === 'salon,salon,salon', 'spa, barber and salon words pick the service kind');
  await page.evaluate(() => { const S = SSApp.state(); S.inv.main = []; SSApp.save(true); });
  await go('#/stock');
  ok(/Connect Shopify/.test(await txt()), 'a Shopify bookstore with no stock still gets "Connect Shopify"');
  ok(await page.evaluate(() => SSApp.D.BUSINESS_TYPES.salon.name) === 'Salon, barber, spa or other service', 'the kind is named "Salon, barber, spa or other service"');
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main.type = 'salon'; delete S.mods.main; SSApp.setRegister('other'); SSApp.save(true); SSApp.fillSwitchers(); });
  ok(await page.evaluate(() => ['shopify', 'posguide', 'titles', 'stays', 'keepstock', 'receive'].filter(v => SSApp.VIEWS[v] && SSApp.viewOn(v)).join()) === '', 'Shopify, POS guide, title search, rentals and shelf tools start off');
  ok(await page.evaluate(() => { const w = SSApp.words(); return w.who === 'client' && w.whos === 'clients' && w.services === 'services' && w.so === 'client order'; }), 'words(): client, clients, services, "client order"');
  ok(await page.evaluate(() => SSApp.ownWords('Ask the customer for their name')) === 'Ask the client for their name', 'shared lines say client');
  ok(await page.evaluate(() => SSApp.usesShopify()) === false, 'another register: not a Shopify store');
  await go('#/home');
  let t = await txt();
  ok(!/once Shopify sales come in|Connect Shopify/.test(t), 'Today: no "Connect Shopify" or "once Shopify sales come in"');
  await go('#/stock');
  t = await txt();
  ok(!/Connect Shopify|in from Shopify/.test(t), 'Stock: no "Connect Shopify"');
  ok(await page.evaluate(async () => (await SSApp.fillIn.status('books')).map(x => x.id).join()) === 'sales,expenses', 'Tax year: no Shopify or "Older months from Shopify" rows');
  await shot('setup-w5-salon-stock');
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main.type = 'bookstore'; delete S.mods.main; SSApp.setRegister('shopify'); SSApp.save(true); SSApp.fillSwitchers(); });
  ok(await page.evaluate(() => SSApp.usesShopify() && SSApp.words().who === 'customer'), 'back to a Shopify bookstore: Shopify and customer words as before');

  // ---------- 4. Airbnb emails only with rentals ----------
  await go('#/glance');
  ok(!/Room bookings from Airbnb emails/.test(await txt()), 'bookstore: no "Room bookings from Airbnb emails"');
  await page.evaluate(() => { const S = SSApp.state(); S.site = 'stays'; SSApp.save(true); SSApp.fillSwitchers(); });
  await go('#/glance');
  ok(/Room bookings from Airbnb emails/.test(await txt()), 'rentals store: the line shows');
  await page.evaluate(() => { const S = SSApp.state(); S.site = 'main'; SSApp.save(true); SSApp.fillSwitchers(); });

  // ---------- 5. the chosen business-type card ----------
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main.quick = { step: 0 }; SSApp.save(true); });
  await go('#/start');
  const cafe = page.locator('main .qstype', { hasText: 'Coffee shop' }).first();
  await cafe.click(); await page.waitForTimeout(100);
  ok(await cafe.getAttribute('aria-checked') === 'true' && await page.locator('main .qstype[aria-checked="true"]').count() === 1, 'the picked card is aria-checked, and only that one');
  ok(await cafe.evaluate(el => getComputedStyle(el, '::after').content) === '"✓"', 'and shows a check mark');
  await shot('setup-w5-type');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); fails++; done(); });
function done(){ console.log(fails ? fails + ' FAILED' : 'setup-w5: all passed'); process.exit(fails ? 1 : 0); }
