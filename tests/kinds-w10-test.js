// Wave 10 (Dec 25, bot reports zv337 salon, zv334 taco and coffee, zv333 hardware; council r127 G):
//   1. Today's "name and kind" card shows the same tiles as Quick start: every kind (salon too), on a narrow tablet
//      and in an empty signed-in store
//   2. the picked kind is checked (aria-checked) and said ("Picked: ..."); Quick start's last step says "Set up as:";
//      Business details fills an empty "Kind of store" with the kind picked
//   3. Expenses has "Food and ingredients" for food kinds only, and says where it counts
//   4. Quick start step 1 shows the saved tax rate when you come back
//   5. signed in, the backup reminder is one line on Today, not another card on Money
// Run: node tests/kinds-w10-test.js [screenshot folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 600, height: 960 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-25T12:00:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/x'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(400); };
  const main = () => page.locator('main').innerText();
  const kind = k => page.evaluate(k => { SSApp.setSiteType('main', k); SSApp.save(true); }, k);
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.siteSetupBanner && SSApp.kindPicker && SSApp.VIEWS.start && SSApp.VIEWS.expenses && SSApp.VIEWS.bizinfo, null, { timeout: 15000 });
  await page.evaluate(() => { SSApp.state().tier = 'owner'; SSApp.save(true); });
  const all = await page.evaluate(() => Object.keys(SSApp.D.BUSINESS_TYPES));

  // ---------- 1 + 2. Today's card: every kind, as tiles, the pick checked and said ----------
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main = { name: '' }; SSApp.save(true); SSApp.fillSwitchers(); });
  await go('#/home');
  const tiles = await page.evaluate(() => [...document.querySelectorAll('main .sitesetup [role=radiogroup] .qstype[role=radio]')].map(x => x.dataset.kind));
  ok(tiles.length === all.length && all.every(k => tiles.includes(k)) && tiles.includes('salon'), '1. 600 wide: the Today card shows every kind as tiles (' + tiles.length + ' of ' + all.length + ')');
  ok(await page.locator('main .sitesetup select').count() === 0, '1. no drop-down list that hides half the kinds');
  await page.fill('main .sitesetup input', 'Shear Joy');
  await page.locator('main .sitesetup .qstype[data-kind=salon]').click();
  const checked = await page.evaluate(() => [...document.querySelectorAll('main .sitesetup .qstype[aria-checked=true]')].map(x => x.dataset.kind));
  ok(checked.length === 1 && checked[0] === 'salon', '2. only the salon tile is checked');
  ok(/Picked: Salon, barber, spa or other service/.test(await page.locator('main .sitesetup .kindsaid').innerText()), '2. "Picked: Salon, barber, spa or other service" is said');
  ok(await page.getAttribute('main .sitesetup .kindsaid', 'aria-live') === 'polite', '2. the line is read out by a screen reader');
  const tick = await page.evaluate(() => getComputedStyle(document.querySelector('main .sitesetup .qstype[aria-checked=true]'), '::after').content);
  ok(/✓/.test(tick), '2. the picked tile shows a check mark');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(300);
  ok(await page.inputValue('main .sitesetup input') === 'Shear Joy' && await page.getAttribute('main .sitesetup .qstype[data-kind=salon]', 'aria-checked') === 'true', '1. a redraw keeps the name and the pick');
  await shot('kinds-w10-today-card');
  await page.locator('main .sitesetup .sitesave').click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => { const s = SSApp.setupOf('main'); return s.name === 'Shear Joy' && s.type === 'salon'; }), '1. Save keeps the name and the kind');

  // narrow tablet portrait
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main = { name: '' }; SSApp.save(true); SSApp.fillSwitchers(); });
  await go('#/home');
  ok(await page.locator('main .sitesetup .qstype').count() === all.length, '1. 768 wide tablet: every kind too');

  // Quick start: the same tiles; the last step says what it was set up as
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main = { name: 'Shear Joy', type: 'retail', quick: { step: 0 } }; SSApp.save(true); SSApp.fillSwitchers(); });
  await go('#/start');
  ok(await page.locator('main .qs .qstype').count() === all.length, '2. Quick start lists the same ' + all.length + ' kinds');
  await page.locator('main .qs .qstype[data-kind=diner]').click();
  ok(/Picked: Restaurant or diner/.test(await page.locator('main .qs .kindsaid').innerText()), '2. Quick start says "Picked: Restaurant or diner"');
  await kind('salon');
  await page.evaluate(() => { SSApp.state().setup.main.quick = { step: 4 }; SSApp.save(true); }); await go('#/start');
  ok(/Set up as: Salon, barber, spa or other service\./.test(await main()), '2. the last step says "Set up as: Salon, barber, spa or other service."');
  await shot('kinds-w10-start-done');

  // Business details: an empty "Kind of store" shows the kind picked
  await page.evaluate(() => { SSApp.state().bizDemo = { legal_name: 'Shear Joy LLC' }; SSApp.save(true); });
  await go('#/bizinfo'); await page.waitForTimeout(500);
  ok(await page.inputValue('main input[name=store_type]') === 'Salon, barber, spa or other service', '2. Business details: Kind of store shows the kind picked in Quick start');
  await page.evaluate(() => { SSApp.state().bizDemo = { store_type: 'Hair and nails' }; SSApp.save(true); });
  await go('#/bizinfo'); await page.waitForTimeout(500);
  ok(await page.inputValue('main input[name=store_type]') === 'Hair and nails', '2. what the owner typed there stays');

  // ---------- 3. Food and ingredients ----------
  await kind('diner'); await go('#/expenses');
  let opts = await page.$$eval('main select[name=cat] option', os => os.map(o => o.textContent));
  ok(opts.includes('Food and ingredients') && opts.includes('Inventory purchases'), '3. a restaurant sees "Food and ingredients"');
  await page.selectOption('main select[name=cat]', 'Food and ingredients');
  let t = await main();
  ok(/Food cost \(cost of goods\)\. Money counts it the week you pay\. Tax year counts it in cost of goods sold/.test(t), '3. it says where it counts');
  await shot('kinds-w10-expenses-food');
  await page.selectOption('main select[name=cat]', 'Supplies');
  ok(!/Food cost \(cost of goods\)/.test(await main()), '3. the line goes away for other categories');
  await kind('hardware'); await go('#/expenses');
  opts = await page.$$eval('main select[name=cat] option', os => os.map(o => o.textContent));
  ok(!opts.includes('Food and ingredients'), '3. a hardware store does not');

  // ---------- 4. the saved tax rate on coming back to step 1 ----------
  await page.evaluate(async () => { const S = SSApp.state(); S.setup.main.quick = { step: 0 }; await SSApp.facts.set('business.state', 'MN', { site: 'main' }); SSApp.setStoreTax(7.875, 'main'); SSApp.save(true); /* the state first: a new state drops the old state's rate */ });
  await go('#/start');
  const rate = page.locator('main input[aria-label^="Sales tax rate"]');
  ok(await rate.inputValue() === '7.875' && await rate.isVisible(), '4. Minnesota: the saved rate 7.875 shows on step 1');
  await page.evaluate(async () => { await SSApp.facts.set('business.state', null, { site: 'main' }).catch(() => {}); });
  await go('#/start');
  ok(await rate.inputValue() === '7.875' && await rate.isVisible(), '4. state not saved yet: the saved rate still shows');

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();

  // ---------- 5. signed in: one backup line on Today, no card on Money ----------
  const { open } = require('./helpers-signedin.js');
  const tt = await open({ roles: { 'me@t.local': 'owner' }, docs: {}, pins: {}, levels: {}, rpc: { safekeep_status: () => ({ last_backup: null }) } }, {});
  await tt.p.setViewportSize({ width: 600, height: 960 });
  await tt.start('me@t.local');
  const sgo = async hs => { await tt.p.evaluate(x => { location.hash = x; SSApp.route(); }, hs); await tt.p.waitForTimeout(900); };
  await sgo('#/home');
  ok(await tt.p.locator('main .sitesetup .qstype').count() === all.length, '1. empty signed-in store: Today shows every kind');
  ok(await tt.p.locator('main .backupline').count() === 0, '5. Today: no backup line while the store is empty');
  await tt.p.evaluate(() => { SSApp.state().exp = [{ id: 'e1', site: 'main', date: '2026-12-02', cat: 'Supplies', amt: 9 }]; SSApp.save(true); });
  await sgo('#/home');
  ok(await tt.p.locator('main .backupline').count() === 1, '5. Today: one backup line until backups run');
  await sgo('#/money');
  ok(!/Back up your data/.test(await tt.p.locator('main').innerText()), '5. Money: no second backup card');
  await tt.b.close();

  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
