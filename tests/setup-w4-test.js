// Wave 4 (Dec 24, bot reports zv280 hardware owner, zv279 coffee shop on Square, zv285 two locations, zv286 owner;
// council r122 items 10, 11, 18, 20):
//  10. Store facts links "Kind of business" to Settings › Setup; Setup keeps a type pick when the name is typed after it;
//      Quick start steps already done open again; Business details offers the real kind for "Hardware store"
//  11. a location with no name or kind gets a banner on Money and Today; Business details edits the picked store only,
//      says which one, has a Save that stays in view and says "Not saved yet" until it is
//  18. a Square store gets plain register steps and no "Guide me in Shopify POS"; Shopify keeps its own steps
//  20. View as Front desk says "Previewing as Front desk (example)" with a way back, and the shift is an example
// Run: node tests/setup-w4-test.js [screenshot folder]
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
  const txt = () => page.locator('main').innerText();
  const ready = () => page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.siteSetupBanner && SSApp.setRegister && SSApp.facts && SSApp.VIEWS.bizinfo && SSApp.VIEWS.start, null, { timeout: 15000 });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view')); await ready();
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); SSApp.save(true); });

  // ---------- 10a. Store facts: Kind of business links to where it is changed ----------
  await go('#/facts');
  const kind = page.locator('main .factrow', { hasText: 'Kind of business' }).first();
  ok(await kind.locator('a[href="#/setup"]', { hasText: 'Change' }).count() === 1, 'Kind of business has a "Change" link to Setup');
  ok(/Changed on Settings › Setup/.test(await kind.innerText()), 'and names the screen: ' + (await kind.innerText()).replace(/\s+/g, ' '));

  // ---------- 10b. Setup: the type pick holds when the name is typed after it ----------
  await go('#/setup');
  await page.selectOption('main select[name=type]', 'cafe'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => SSApp.state().setup.main.type) === 'cafe', 'picking a business type saves it at once');
  ok(/Barista/.test(await txt()), 'the usual role names follow the pick right away');
  await page.fill('main input[name=name]', 'Bean There');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(300); // a redraw (sync, a pull) before Save
  ok(await page.inputValue('main select[name=type]') === 'cafe' && await page.inputValue('main input[name=name]') === 'Bean There', 'after a redraw: still Coffee shop, and the typed name is kept');
  await page.locator('main form button[type=submit]').click(); await page.waitForTimeout(300);
  const st = await page.evaluate(() => SSApp.state().setup.main);
  ok(st.name === 'Bean There' && st.type === 'cafe', 'Save setup keeps both: ' + JSON.stringify({ name: st.name, type: st.type }));

  // ---------- 10c. Quick start: done steps open again ----------
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main.quick = { step: 4 }; SSApp.save(true); });
  await go('#/start');
  ok(await page.locator('main .qsdot').count() === 4, 'the four done steps are buttons');
  ok(/Change a step: Your store · You · A helper · Your register/.test(await txt()), 'the last screen lists each step to change');
  ok(/Change any checklist step/.test(await txt()), '"Change any step" now says it means the checklist');
  await page.locator('main .qsreopen button', { hasText: 'Your register' }).click(); await page.waitForTimeout(300);
  ok(/Step 4 of 5/i.test(await txt()) && /What rings up your sales/.test(await txt()), 'tapping "Your register" opens that step');
  ok(await page.locator('main .qsback').count() === 1, 'with a way back to the step before');
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main.quick = { step: 4, done: true }; SSApp.save(true); });

  // ---------- 10d. Business details: "Hardware store" offers the real kind ----------
  ok(await page.evaluate(() => [SSApp.typeFromWords('Hardware store'), SSApp.typeFromWords('Independent bookstore with gifts'), SSApp.typeFromWords('coffee and local gifts'), SSApp.typeFromWords('Gift shop'), SSApp.typeFromWords('xyz')].join()) === 'hardware,bookstore,cafe,gift,',
    'kind-of-store words match the app\'s kinds');
  await go('#/bizinfo'); await page.waitForSelector('main input[name=store_type]');
  await page.fill('main input[name=store_type]', 'Hardware store'); await page.waitForTimeout(200);
  ok(/That sounds like: Hardware store\. The app is set up as: Coffee shop/.test(await page.locator('main .kindoffer').innerText()), 'Business details offers to set the kind');
  await page.locator('main .kindoffer button').click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => SSApp.state().setup.main.type) === 'hardware', 'one tap makes the store a hardware store');

  // ---------- 11b. Business details: per store, says which, sticky Save, honest status ----------
  ok(await page.locator('main .bizwhich').count() === 1 && /You are editing: Bean There/.test(await page.locator('main .bizwhich').innerText()), 'says which store is being edited');
  const status = page.locator('main .savestate');
  ok(/Not saved yet/.test(await status.innerText()), 'typing says "Not saved yet", not "Saved"');
  const bar = page.locator('main .bizsave');
  ok(await bar.evaluate(el => getComputedStyle(el).position) === 'sticky', 'the Save bar stays in view while scrolling');
  await page.evaluate(() => window.scrollTo(0, 0));
  const bb = await bar.boundingBox();
  ok(bb && bb.y + bb.height <= 844 + 1, 'Save is on screen at the top of the page (y ' + Math.round(bb.y) + ')');
  await bar.locator('button').click(); await page.waitForTimeout(400);
  ok(/✓ Saved/.test(await status.innerText()), 'after Save: "✓ Saved"');
  ok(await page.evaluate(() => SSApp.facts.get('business.store_type', 'main')) === 'Hardware store', 'saved for this store');
  // the second store: its own boxes, the first store left alone
  await page.evaluate(() => { const S = SSApp.state(); S.site = 'stays'; SSApp.save(true); SSApp.fillSwitchers(); });
  await go('#/bizinfo'); await page.waitForSelector('main input[name=store_type]');
  ok(/You are editing: Upstairs stays/.test(await page.locator('main .bizwhich').innerText()), 'the other store says its own name');
  ok(await page.inputValue('main input[name=dba]') === 'Upstairs stays' && await page.inputValue('main input[name=store_type]') === '', 'its own name, and not the first store\'s kind');
  await page.fill('main input[name=store_type]', 'Gift shop'); await page.locator('main .bizsave button').click(); await page.waitForTimeout(400);
  ok(await page.evaluate(() => [SSApp.facts.get('business.store_type', 'stays'), SSApp.facts.get('business.store_type', 'main')].join('|')) === 'Gift shop|Hardware store', 'the gift shop\'s kind did not overwrite the first store');
  ok(await page.evaluate(() => SSApp.state().setup.main.name) === 'Bean There', 'and the first store keeps its name');

  // ---------- 11a. A location with no name or kind: banner on Money and Today ----------
  await page.evaluate(() => { const S = SSApp.state(); S.setup.stays = { name: '' }; SSApp.save(true); SSApp.fillSwitchers(); });
  await go('#/money');
  ok(/This location isn't set up yet: name and kind/.test(await txt()), 'Money: "This location isn\'t set up yet"');
  await go('#/home');
  ok(await page.locator('main .sitesetup').count() === 1, 'Today shows it too');
  await shot('setup-w4-banner');
  await page.locator('main .sitesetup .sitesave').click(); await page.waitForTimeout(200);
  ok(await page.locator('main .sitesetup').count() === 1, 'no name typed: nothing saved, the banner stays');
  await page.fill('main .sitesetup input', 'Main Street Gifts'); await page.locator('main .sitesetup .qstype[data-kind=gift]').click();
  await page.locator('main .sitesetup .sitesave').click(); await page.waitForTimeout(400);
  const s2 = await page.evaluate(() => SSApp.state().setup.stays);
  ok(s2.name === 'Main Street Gifts' && s2.type === 'gift', 'name and kind saved: ' + JSON.stringify({ name: s2.name, type: s2.type }));
  ok(await page.locator('main .sitesetup').count() === 0, 'and the banner is gone');
  await page.evaluate(() => { const S = SSApp.state(); S.site = 'main'; SSApp.save(true); SSApp.fillSwitchers(); });

  // ---------- 18. Square: plain steps, no Shopify guide; Shopify unchanged ----------
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main.type = 'bookstore'; delete S.mods.main; S.tier = 'staff'; SSApp.save(true); });
  await go('#/ringup');
  let t = await txt();
  ok(/Shopify POS/.test(t) && /Tap Checkout/.test(t), 'Shopify store: the Shopify POS steps as before');
  await go('#/home');
  ok(await page.locator('main a[href="#/posguide"]').count() === 1, 'Shopify store: "Guide me in Shopify POS" is on Home');
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; SSApp.setRegister('square'); S.tier = 'staff'; SSApp.save(true); });
  await go('#/ringup');
  t = await txt();
  ok(!/Shopify|Tap Checkout|Split payment|partially paid|Apply custom discount/.test(t), 'Square store: no Shopify button names on Ring up a sale');
  ok(/On Square, step by step/.test(t) && /Read the total out loud/.test(t), 'plain register steps: the total, then how they pay');
  await page.locator('main button[data-k="cash"]').click(); await page.waitForTimeout(100);
  ok(/Count the change into their hand/.test(await txt()) && /receipt/i.test(await txt()), 'cash: take payment, count the change back, receipt');
  await shot('setup-w4-square-ringup');
  await go('#/home');
  ok(await page.locator('main a[href="#/posguide"]').count() === 0, 'Square store: no "Guide me in Shopify POS" on Home');
  ok(await page.evaluate(() => !/Shopify/.test(SSApp.ringSteps.start.join(' '))), 'Ask reads the same plain steps');
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; SSApp.setRegister('shopify'); SSApp.save(true); });

  // ---------- 20. View as Front desk: a clear preview, an example shift ----------
  await go('#/home');
  await page.evaluate(() => { const s = document.getElementById('tierSel'); s.value = 'staff'; s.dispatchEvent(new Event('change')); }); await page.waitForTimeout(500);
  t = await txt();
  ok(/Previewing as .* \(example\)/.test(t) && await page.locator('main .previewbar button').count() === 1, 'banner: "Previewing as … (example)" with a way back');
  ok(!/Your shift today/.test(t), 'no other person\'s shift shown as "Your shift today"');
  ok(/Example: a .* person's shift/.test(t), 'the shift reads as an example');
  await shot('setup-w4-preview');
  await page.locator('main .previewbar button').click(); await page.waitForTimeout(400);
  ok(await page.evaluate(() => SSApp.state().tier) === 'owner' && await page.locator('main .viewbar').count() === 0, 'Back to Owner: the owner view, no banner');
  // a clerk's own app (no preview from a higher level) has no banner
  await page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.save(true); }); await go('#/home');
  ok(await page.locator('main .previewbar').count() === 0, 'set straight to Front desk (a clerk\'s device): no preview banner');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); fails++; done(); });
function done(){ console.log(fails ? fails + ' FAILED' : 'setup-w4: all passed'); process.exit(fails ? 1 : 0); }
