// Stock in a coffee shop, a game shop and a cleaning company, round 3 (Jan 1 2027): waste comes off the count, rows open and
// save, slow costly things don't pile up, one count to reorder, orders copied and marked, a buying budget without book
// words, help me pick by players, customer orders found here. A bookstore reads as before.
// Run: node tests/kinds3-stock-test.js [screenshot folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 600, height: 960 }, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-25T12:00:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/x'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(400); };
  const main = () => page.locator('main').innerText();
  const set = (kind, inv, more) => page.evaluate(([kind, inv, more]) => { const S = SSApp.state(); SSApp.setSiteType('main', kind); S.inv.main = inv; S.oneoff = {}; S.scans = undefined; Object.assign(S, more || {}); SSApp.save(true); }, [kind, inv, more]);
  const it = (sku, t, cat, have, min, sold30, cost, price, lead, vendor) => ({ sku, t, cat, have, min, sold30, cost, price, lead, vendor, src: 'stock' });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.VIEWS.count && SSApp.VIEWS.keepstock && SSApp.VIEWS.buybudget && SSApp.VIEWS.trace && SSApp.VIEWS.oneoff && SSApp.stockOwn, null, { timeout: 15000 });
  await page.evaluate(() => { SSApp.state().tier = 'owner'; const r = (SSApp.state().register || {}).sites; if (r && r.main) r.main.set = {}; SSApp.save(true); });


  const tier = x => page.evaluate(x => { SSApp.state().tier = x; SSApp.save(true); }, x);
  const have = sku => page.evaluate(s => SSApp.state().inv.main.find(x => x.sku === s).have, sku);

  // ---------- café: waste ----------
  const CAFE = [it('M', 'Whole milk, gallon', 'Dairy', 7, 10, 90, 4, 0, 1, 'Dairy A'), it('C', 'Paper cups', 'Paper goods', 3, 8, 30, 5, 0, 5, 'Supplier B'), it('PABCD1234', 'Grinder, home', 'Gear', 2, 2, 1, 120, 200, 7, 'Maker G')];
  await set('cafe', CAFE, { cover: 14, receiving: [], upkeep: {} });
  await go('#/stock'); ok(await page.locator('main .up-wastelog').count() === 1, 'café: Log waste is on Stock');
  await page.locator('main .up-wastelog .cl-waste summary').click();
  const w = page.locator('main .up-wastelog .cl-waste input'); await w.nth(0).fill('whole milk'); await w.nth(1).fill('2 gallons'); await w.nth(2).fill('8'); await page.locator('main .up-wastelog').getByRole('button', { name: 'Save' }).click();
  ok(await have('M') === 7, 'nothing comes off by itself');
  await page.getByRole('button', { name: /^Take 2 Whole milk/ }).first().click(); ok(await have('M') === 5, 'one tap takes it off');
  await page.locator('#toasttray').getByRole('button', { name: 'Undo' }).click(); ok(await have('M') === 7, 'Undo puts it back');
  await go('#/stock'); ok(/Thrown out, last 7 days/.test(await main()) && /about \$8/.test(await main()), 'the week\'s waste total is there for the owner');
  await tier('staff'); await go('#/stock'); ok(await page.getByRole('button', { name: /^Take 2/ }).count() === 0, 'staff can\'t change the count'); await tier('owner');

  // ---------- café: reorder, one count, rows ----------
  const order = k => page.evaluate(k => SSApp.orderQty(SSApp.state().inv.main.find(x => x.sku === k)), k);
  ok(await order('PABCD1234') === 0, 'a grinder that sells one a month: 2 on hand is enough');
  await go('#/inventory'); let t = await main();
  ok(!/PABCD1234/.test(t), 'a made-up code is not shown'); ok(/2\s*items to reorder/.test(t), 'Inventory: 2 items to reorder');
  await page.screenshot({ path: path.join(OUT || require('os').tmpdir(), 'kinds3-inventory.png'), fullPage: true });
  ok(await page.evaluate(() => SSApp.toReorder().length) === 2, 'the same count everywhere');
  await page.getByRole('button', { name: 'Change Paper cups' }).click(); const f = page.locator('main form.stockedit');
  await f.getByLabel(/How many/).fill('4'); await f.getByLabel(/costs you/).fill('6'); await f.getByLabel('Barcode').fill('012345'); await f.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(200);
  ok(await page.evaluate(() => { const x = SSApp.state().inv.main[1]; return [x.have, x.cost, x.barcode, x.vendor].join(); }) === '4,6,012345,Supplier B', 'a row opens and saves');
  await page.getByRole('button', { name: 'Mark ordered, Supplier B' }).click(); await page.waitForTimeout(200);
  ok(await order('C') === 0 && /23 on the way/.test(await main()) && await page.evaluate(() => SSApp.state().receiving[0].lines[0].qty) === 23, 'marked ordered: it waits in Receiving and comes off the suggestion');
  ok(await page.getByRole('button', { name: 'Copy order text, Dairy A' }).count() === 1, 'each vendor\'s order can be copied');

  // ---------- café: buying budget, orders ----------
  await page.evaluate(() => { const S = SSApp.state(); S.mods.main = S.mods.main || {}; S.mods.main.buybudget = { on: true, tiers: ['manager', 'owner'] }; S.receiving = []; SSApp.save(true); });
  await go('#/buybudget'); t = await main();
  ok(/Buy back first/.test(t) && /8 × Whole milk, gallon/.test(t) && !/book|Faire|publisher|series|title/i.test(t.replace(/lantern row books/gi, '')), 'Buying budget: Inventory\'s amounts, no book words'); await shot('kinds3-budget');
  const fit = await page.evaluate(() => SSBuyBudget.spendFirst([{ t: 'a', q: 4, cost: 10, sold: 2 }, { t: 'b', q: 3, cost: 10, sold: 9 }, { t: 'c', q: 2, cost: 0, sold: 1 }], 50));
  ok(fit.list.map(x => x.t + x.fit).join() === 'b3,a2,cnull' && fit.left === 0 && fit.need === 70, 'best sellers get the money first');
  await page.evaluate(() => { const S = SSApp.state(); const C = SSApp.peopleData();
    C.customers = C.customers || {};
    C.customers.main = [{ id: 'c1', n: 'Robin Test', phone: '555-0100', orders: [{ id: 'o', item: 'Two dozen scones', status: 'To order', at: '2026-12-24', price: 0, paid: 0 }] }];
    S.wants = { list: [{ id: 'w', site: 'main', status: 'new', text: 'Birthday cake', name: 'Sam Test', contact: '555-0101', at: '2026-12-24T12:00:00Z' }] }; SSApp.save(true); });
  await go('#/pickup'); t = await main(); ok(/Not made yet/.test(t) && !/Not ordered yet/.test(t), 'pickup: made here is "Not made yet"');
  await page.getByRole('button', { name: 'It\'s ready: Birthday cake' }).click(); ok(/Ready/.test(await main()) && await page.evaluate(() => !!SSApp.state().wants.list[0].ready), 'then Ready');
  await page.evaluate(() => { const S = SSApp.state(); S.mods.main.orders = { on: true, tiers: ['manager', 'owner'] }; SSApp.save(true); });
  await go('#/orders'); await page.getByLabel('Find a customer order').fill('scones'); await page.getByRole('button', { name: 'Find', exact: true }).click();
  ok(/For Robin Test/.test(await main()) && /Not made yet/.test(await main()), 'Find a customer\'s order looks in this app');
  await page.evaluate(() => { const S = SSApp.state(); S.register = S.register || {}; S.register.sites = S.register.sites || {}; const r = S.register.sites.main = S.register.sites.main || {}; r.sales = [{ id: 's', day: '2026-12-24', at: '2026-12-24T12:00:00Z', lines: [{ code: 'M', t: 'Whole milk, gallon', qty: 3, stock: true }], refunds: [], pay: {} }]; SSApp.save(true); });
  await go('#/orders'); ok(/sold 3 · 7 left/.test(await main()), 'Restock what sold reads the app\'s own sales');

  // ---------- games ----------
  const g = (sku, t, price, more) => Object.assign(it(sku, t, 'Board games', 2, 0, 0, 10, price, 0, ''), more);
  await set('games', [g('A', 'Duel game', 25, { pmin: 2, pmax: 2, age: 10, mins: 30 }), g('B', 'Party game', 28, { pmin: 4, pmax: 8, age: 12, mins: 30 }), g('D', 'Plain game', 20), g('E', 'Big game', 90, { pmin: 1, pmax: 4, age: 14, mins: 120 })]);
  ok(await page.evaluate(() => { const r = SSApp.gamePicks({ players: 2, max: 30 }); return r.list.map(x => x.sku) + '|' + r.unknown.map(x => x.sku); }) === 'A|D', 'two players under $30: the duel game, and the one with no players typed apart');
  await go('#/cwant'); await page.locator('main .pickgame summary').first().click(); await page.getByLabel('How many will play').fill('5');
  ok(/Party game/.test(await page.locator('main .pickgame').innerText()) && !/Duel game/.test(await page.locator('main .pickgame').innerText()), 'Help me pick uses it');
  await page.evaluate(() => { const S = SSApp.state(), a = S.inv.main; a.forEach(x => { x.sold30 = 0; }); a[0].sold30 = 30; a[1].at = '2026-12-20'; SSApp.save(true); });
  await go('#/inventory'); const nm = await page.locator('main .notmoving').evaluate(e => e.textContent);
  ok(!/Party game/.test(nm) && /Big game/.test(nm), 'Not moving leaves out what was added this month');
  const says = s => page.evaluate(s => SSApp.ownWords(s), s);
  ok(/which edition, base game/.test(await says('Write it down (edition, format, volume).')), 'a game shop writes down edition and expansion');
  ok(!await page.evaluate(() => SSApp.viewOn('pricecheck') || SSApp.viewOn('productfix')), 'no Shopify: the two Shopify-only screens are off');

  // ---------- cleaning ----------
  await set('cleaning', [], { upkeep: { main: { units: ['Oak St'], info: { 'Oak St': { name: 'Oak St' } } } }, stays: {} });
  ok(await page.evaluate(() => SSApp.hasRental()) === false && await page.evaluate(() => { SSApp.state().upkeep.main.info['Oak St'].kind = 'rental'; return SSApp.hasRental(); }), 'cleaning: rental jobs wait until a house is marked as a rental');

  // ---------- bookstore ----------
  await set('bookstore', [it('B1', 'A novel', 'Fiction', 1, 3, 12, 50, 100, 5, 'Vendor V')]);
  ok(await says('each series (edition, format, volume), cover-out') === 'each series (edition, format, volume), cover-out', 'a bookstore keeps its words');
  await go('#/inventory'); t = await main(); ok(/at or below minimum/.test(t) && await page.locator('main .stockrow').count() === 0 && !/Mark ordered/.test(t), 'a bookstore\'s Inventory is as it was');
  await go('#/buybudget'); await page.waitForTimeout(600); ok(/Move it and watch/.test(await main()), 'and its Buying budget');
  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
