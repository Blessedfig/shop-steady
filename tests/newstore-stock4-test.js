// New stores, round 4, stock (Jan 2 2027): Lena's gift shop and Vic and Sky's comics shop, both with no register but this app.
// What is checked in is on the count; a deposit and the rest are rung up from the order; series holds are on Customer pickup.
// Demo app, clock pinned to Mon Jan 4 2027, 9:31 PM in Chicago. Made-up names, 555 numbers.
// Run: node tests/newstore-stock4-test.js [screenshot folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m, got) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || got === undefined ? '' : ' | got: ' + String(got).replace(/\s+/g, ' ').slice(0, 700))); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 960 }, serviceWorkers: 'block', timezoneId: 'America/Chicago' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.routeWebSocket(/.*/, ws => ws.close());
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', x => errs.push(x.message)); page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-05T03:31:00Z') }); // 9:31 PM on Jan 4 in the store
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/x'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(350); };
  const main = () => page.locator('main').innerText();
  const ev = (f, x) => page.evaluate(f, x);
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0], await main()); } };
  const undo = async () => { await page.locator('#toasttray').getByRole('button', { name: 'Undo' }).last().click(); await page.waitForTimeout(200); };
  const store = (kind, reg) => ev(([kind, reg]) => { const S = SSApp.state(); S.tier = 'owner'; SSApp.setSiteType('main', kind); S.register = S.register || {}; S.register.sites = S.register.sites || {};
    const r = S.register.sites.main = S.register.sites.main || {}; r.set = { kind: reg, tax: 8 }; r.sales = [];
    S.receiving = []; S.arrivals = []; S.oneoff = {}; S.usedin = {}; S.wants = { list: [] }; S.mods.main = S.mods.main || {};
    ['orders', 'trace', 'receiving', 'inventory', 'oneoff', 'usedin', 'keepstock', 'neworder', 'series', 'wantbook', 'people', 'allin', 'register', 'sell', 'damage', 'custmem', 'ask', 'pickup', 'checkin'].forEach(k => { S.mods.main[k] = { on: true, tiers: ['staff', 'lead', 'manager', 'owner'] }; });
    SSApp.peopleData().customers.main = []; SSApp.save(true); }, [kind, reg]);
  const cust = (orders, n) => ev(([orders, n]) => { SSApp.peopleData().customers.main = [{ id: 'c1', n: n || 'Denise Test', phone: '555-0100', orders }]; SSApp.save(true); }, [orders, n]);

  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.VIEWS.trace && SSApp.VIEWS.oneoff && SSApp.VIEWS.series && SSApp.VIEWS.wantbook && window.SSKeep && SSKeep.startCard && window.SSCustomerOrder && SSCustomerOrder.actions && SSApp.alsoHere, null, { timeout: 15000 });
  const reg = await ev(() => { const S = SSApp.state(), keep = JSON.stringify((S.register || {}).sites || {}); S.register = S.register || {}; S.register.sites = { main: { set: {} } }; for (const k of ['none']) { S.register.sites.main.set.kind = k; if (SSApp.registerPicked() && !SSApp.usesShopify()) { S.register.sites = JSON.parse(keep); return k; } } return ''; });
  ok(!!reg, 'a register that is not Shopify can be picked');

  // ---------- 1: 24 candles typed by hand, 2 broken, nothing in Inventory ----------
  // 24 - 2 = 22 good. 22 x 6.50 = 143.00. Two sold: 20 x 6.50 = 130.00.
  const inv = () => ev(() => SSApp.state().inv.main), worth = async () => Math.round((await inv()).reduce((a, i) => a + i.have * (i.cost || 0), 0) * 100) / 100;
  const box = lines => ev(lines => { const S = SSApp.state(); S.receiving = [{ id: 'sh1', site: 'main', ven: 'Pine Hollow', ref: 'OUR-101', at: '2027-01-04', status: 'arrived', arrivedAt: '2027-01-04', lines, charges: [] }]; SSApp.save(true); }, lines);
  await step('a product nobody had added', async () => {
    await store('gift', reg); await ev(() => { SSApp.state().inv.main = []; SSApp.save(true); });
    await box([{ id: 'l1', code: 't:pine hollow candle', t: 'Pine Hollow candle', qty: 24, got: 24, bad: 2, cost: 6.5 }]);
    await go('#/shipment/sh1'); let t = await main();
    ok(!/t:pine/.test(t), 'no made-up code on the line', t); ok(!/the vendor gives you/.test(t), 'no terms typed: not "the vendor gives you 5 days"', t);
    const cut = await ev(() => [...document.querySelectorAll('.rcvtable input[data-k]')].filter(i => { const r = i.getBoundingClientRect(), card = i.closest('tr').getBoundingClientRect(); return r.right > card.right + 1 || r.left < card.left; }).length);
    ok(cut === 0, 'on a phone every box is inside its card', cut); await shot('s4-lines');
    await page.getByRole('button', { name: 'Check in shipment' }).click(); await page.waitForTimeout(400); t = await main();
    const L = await inv(); ok(L.length === 1 && L[0].t === 'Pine Hollow candle' && L[0].have === 22 && L[0].cost === 6.5, 'the candle is in Inventory: 22 at 6.50', JSON.stringify(L));
    ok(/22 added to your Inventory count/.test(t) && !/not counted/i.test(t), 'and the shipment says so', t); ok(!/^t:/i.test(L[0].sku), 'its code is not the made-up one', L[0].sku);
    ok(/Aim to tell them by/.test(t) && !/Claim by/.test(t), 'a day to aim for, not the vendor\'s rule', t);
    ok(await worth() === 143, '22 x 6.50 = 143.00', await worth());
  });
  await step('fixed and saved again', async () => {
    const fix = async v => { const i = page.locator('.rcvtable input[data-k=bad]'); await i.fill(v); await i.dispatchEvent('change'); await page.waitForTimeout(200); };
    await fix('3'); ok((await inv())[0].have === 21, 'one more broken: 21', (await inv())[0].have); await fix('3'); await go('#/shipment/sh1'); ok((await inv())[0].have === 21, 'saved again: still 21');
    await fix('2'); ok((await inv())[0].have === 22 && (await inv()).length === 1, 'put back: 22, and still one item', JSON.stringify(await inv()));
  });
  await step('the count by hand', async () => {
    await go('#/inventory'); await page.getByRole('button', { name: 'Change the count of Pine Hollow candle' }).click(); const f = page.locator('.stockset');
    await f.getByLabel('How many you have now').fill('20'); await f.getByRole('button', { name: 'Save' }).click(); ok((await inv())[0].have === 22, 'no reason picked: nothing changes');
    await f.getByLabel('If the count changes, why?').selectOption('Broken or damaged'); await f.getByLabel('Selling price ($)').fill('16'); await f.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(200);
    const it = (await inv())[0], l = it.log[it.log.length - 1]; ok(it.have === 20 && it.price === 16 && l.from === 22 && l.to === 20 && l.why === 'Broken or damaged' && l.by && l.at, 'who, when, why, 22 to 20', JSON.stringify(it));
    await ev(() => { SSApp.state().inv.main[0].have = 22; SSApp.state().tier = 'lead'; SSApp.save(true); }); await go('#/inventory'); ok(await page.getByRole('button', { name: /Change the count/ }).count() === 0, 'a shift lead can\'t');
    await ev(() => { SSApp.state().tier = 'owner'; SSApp.save(true); });
  });
  await step('two sold', async () => {
    await go('#/sell'); await page.getByLabel('Find an item').fill('candle'); await page.getByRole('button', { name: /Pine Hollow candle/ }).click(); await page.getByRole('button', { name: 'One more Pine Hollow candle' }).click();
    await page.getByRole('button', { name: /^Card paid/ }).click(); await page.waitForTimeout(200); ok(await worth() === 130, '20 x 6.50 = 130.00', await worth());
  });
  await step('no price yet', async () => {
    await ev(() => { SSApp.state().inv.main.push({ sku: 'NP1', t: 'Plain bowl', have: 2, min: 0, cost: 3, price: null }); SSApp.save(true); }); await go('#/home'); await go('#/sell');
    await page.getByRole('button', { name: 'Next customer' }).click(); await page.getByLabel('Find an item').fill('bowl'); await page.getByRole('button', { name: /Plain bowl/ }).click();
    ok(await page.getByRole('button', { name: /^Card paid/ }).count() === 0, 'an item with no price is never sold for $0'); await page.getByRole('button', { name: 'Clear this sale' }).click();
  });
  await step('with Shopify nothing moves', async () => {
    await store('bookstore', 'shopify'); await ev(() => { SSApp.state().inv.main = []; SSApp.save(true); }); await box([{ id: 'l1', code: '', t: 'New book', qty: 2, got: 2, bad: 0, cost: 5 }]);
    await go('#/shipment/sh1'); await page.getByRole('button', { name: 'Check in shipment' }).click(); await page.waitForTimeout(300); ok((await inv()).length === 0, 'the home store\'s counts stay Shopify\'s');
    await go('#/inventory'); ok(await page.getByRole('button', { name: /Change the count/ }).count() === 0, 'and no count by hand there');
  });

  // ---------- 5: the deposit and the rest, rung up from the order ----------
  // $75.00, 8% tax. Deposit 30.00, no tax on it. The rest: 75.00 + 6.00 tax - 30.00 = 51.00. In all 81.00, tax 6.00, once.
  const order = () => ev(() => SSApp.peopleData().customers.main[0].orders[0]), day = () => ev(() => Object.values(SSApp.registerDays('main'))[0]);
  await step('deposit, then the rest', async () => {
    await store('gift', reg); await cust([{ id: 'o1', item: 'Gift basket', make: true, status: 'To order', price: 75, paid: 30, cost: 0, ship: 0, ven: '', at: '2027-01-04', when: {}, contacts: [] }]);
    await go('#/pickup'); let t = await main(); ok(/Making it here/.test(t) && !/Not ordered yet/.test(t), 'Customer pickup says what Where is it? says', t);
    await page.getByRole('button', { name: /Ring up the \$30\.00 deposit/ }).click(); await page.waitForTimeout(300); ok(await page.getByRole('button', { name: 'Card paid $30.00' }).count() === 1, 'the register opens with 30.00, no tax', await main());
    ok(!/Service/.test(await page.locator('main .card', { hasText: 'This sale' }).first().innerText()), 'not called a service');
    await page.getByRole('button', { name: 'Exact $30.00' }).click(); await page.waitForTimeout(200); let o = await order(); ok(o.paid === 30 && o.rung.length === 1 && o.rung[0].amt === 30, 'linked', JSON.stringify(o));
    ok(await ev(() => SSApp.registerDeposits('2027-01-01', '2027-02-01')) === 30, 'a deposit is money in with nothing sold yet: no item cost is guessed on it');
    await go('#/trace'); t = await main(); ok(await ev(() => SSTrace.steps(SSTrace.open()[0]).map(s => s[0]).join()).then(s => /Deposit paid/.test(s)), 'the step says Deposit paid'); ok(!/Ring up the \$30/.test(t), 'the deposit is not offered twice', t);
    await page.getByRole('button', { name: /Ring up the rest: \$51\.00/ }).click(); await page.waitForTimeout(300); await page.getByRole('button', { name: 'Card paid $51.00' }).click(); await page.waitForTimeout(200);
    o = await order(); ok(o.paid === 75, 'the order is paid in full', JSON.stringify(o)); let d = await day(); ok(d.total === 81 && d.tax === 6 && !d.untaxed, 'the day: 81.00 in, 6.00 of it tax, all of the 75.00 taxed', JSON.stringify(d));
    ok(await ev(() => SSApp.registerDeposits('2027-01-01', '2027-02-01')) === 0, 'the sale is whole now');
    await go('#/pickup'); ok(/paid in full/.test(await main()) && !/Ring up (the|\$)/.test(await main()), 'pickup: paid in full', await main());
    await go('#/receipts'); await page.locator('main details', { hasText: '$51.00' }).first().locator('summary').first().click(); await page.getByRole('button', { name: /Void this sale/ }).first().click(); await page.waitForTimeout(200);
    o = await order(); ok(o.paid === 30 && o.rung.length === 1, 'voided by mistake: 30.00 paid again', JSON.stringify(o));
  });
  await step('rung up before', async () => {
    await cust([{ id: 'o2', item: 'Blue vase', status: 'Arrived', price: 40, paid: 10, cost: 0, ship: 0, ven: '', at: '2027-01-04', when: {}, contacts: [] }]); await go('#/pickup');
    await page.getByRole('button', { name: 'Already rung up' }).click(); await page.waitForTimeout(200); ok(/Ring up the rest: \$33\.20/.test(await main()), '40.00 + 3.20 tax - 10.00 = 33.20', await main());
    await store('bookstore', 'shopify'); await cust([{ id: 'o3', item: 'Dune', status: 'Arrived', price: 20, paid: 5, cost: 0, ship: 0, ven: '', at: '2027-01-04', when: {}, contacts: [] }]); await go('#/pickup'); ok(!/Ring up (the|\$)/.test(await main()), 'another register: no such button');
  });

  // ---------- 2, 3, 4: series holds ----------
  await step('a hold that came in', async () => {
    await store('bookstore', reg); await ev(() => { const S = SSApp.state(), P = SSApp.peopleData(); S.keep = []; S.custmem = { main: { seeded: true, cards: {}, imports: [], holds: [] } }; S.inv.main = []; S.requests = []; S.shifts.team.main = [{ id: 't1', n: 'Vic Test', tier: 'owner' }, { id: 't2', n: 'Sky Test', tier: 'staff' }];
      P.customers.main = [{ id: 'a', n: 'Ana Test', phone: '555-0101', orders: [] }, { id: 'b', n: 'Bo Test', phone: '555-0102', orders: [] }]; SSApp.custHolds.add('a', 'Saga', 72); SSApp.custHolds.add('b', 'Absolute Batman', 15); SSApp.save(true); });
    ok(await ev(() => SSCustMem.search('saga').map(x => x.c.n).join()) === 'Ana Test', 'Who\'s this? "saga" finds Ana');
    await box([{ id: 'l1', code: '', t: 'Saga #73', qty: 0, got: 1, bad: 0, price: 3.99 }, { id: 'l2', code: '', t: 'Absolute Batman #16', qty: 0, got: 1, bad: 0, price: 4.99 }]); await ev(() => { const x = SSApp.state().receiving[0]; x.desk = { by: 'Sky Test', at: new Date().toISOString() }; x.surprise = true; SSApp.state().tier = 'staff'; SSApp.save(true); });
    await go('#/pickup'); await page.getByLabel('Customer name or phone').fill('Ana'); await page.waitForTimeout(200); let t = await main(); ok(/2 series holds came in/.test(t) && !/Saga|Batman/.test(t), 'before anyone is told: the clerk is sent to the owner, with no titles', t);
    await go('#/checkin/sh1'); t = await main(); ok(!/a manager/i.test(t) && /Vic \(the owner\) will text them/.test(t) && !/Ana|Bo Test/.test(t), 'no manager here: the owner, by name, and no customer names', t);
    await ev(() => { SSApp.state().tier = 'owner'; SSApp.save(true); }); await go('#/shipment/sh1'); t = await main(); ok(/Ana Test/.test(t) && /Bo Test/.test(t), 'the owner sees who before finishing it', t);
    for (let i = 0; i < 2; i++){ await page.locator('.custarrive').getByRole('button', { name: /^Told them/ }).first().click(); await page.waitForTimeout(250); }
    await page.getByRole('button', { name: 'Check in shipment' }).click(); await page.waitForTimeout(300); t = await main(); ok(/Told (Ana and Bo|Bo and Ana), Jan 4/.test(t) && !/No series hold/.test(t), 'Told Ana and Bo, Jan 4', t);
  });
  await step('the clerk hands it over', async () => {
    await ev(() => { SSApp.state().tier = 'staff'; SSApp.save(true); }); await go('#/pickup'); await page.getByLabel('Customer name or phone').fill(''); await page.waitForTimeout(200); let t = await main(); ok(!/Ana Test|555-0101/.test(t), 'a clerk sees no hold before a name is typed', t);
    await page.getByLabel('Customer name or phone').fill('a'); await page.waitForTimeout(200); t = await main(); ok(!/Ana Test|Bo Test|555-010/.test(t), 'one letter lists nobody', t);
    await page.getByLabel('Customer name or phone').fill('Ana'); await page.waitForTimeout(200); t = await main();
    ok(/Saga #73/.test(t) && /3\.99/.test(t) && !/Batman/.test(t), 'Ana: Saga #73, 3.99', t); await shot('s4-pickup');
    await go('#/home'); const q = page.getByRole('textbox', { name: /Ask the app/ }).first(); await q.fill('is there anything held for Ana?'); await q.press('Enter'); await page.waitForTimeout(500); const said = await page.locator('body').innerText(); ok(/Ana Test: Saga #73, \$3\.99 \(here\)/.test(said), 'Ask knows too', said);
    await go('#/pickup'); await page.getByLabel('Customer name or phone').fill('Ana'); await page.waitForTimeout(200);
    await page.getByRole('button', { name: /^Picked up/ }).click(); await page.waitForTimeout(200); ok(await ev(() => SSApp.peopleData().customers.main[0].orders[0].status) === 'Picked up', 'picked up');
  });

  // ---------- 8: the register first, and true words ----------
  await step('Ring up a sale', async () => {
    await store('gift', reg); for (const tier of ['owner', 'staff']){ await ev(t => { SSApp.state().tier = t; SSApp.save(true); }, tier); await go('#/home'); ok(await page.locator('main .sellbtn button').count() === 1, tier + ': Ring up a sale leads Today'); }
    await go('#/ringup'); const t = await main(); ok(/rings up sales in this app/.test(t) && !/doesn't take the payment/.test(t), 'one answer about where sales are rung up', t);
    await store('bookstore', 'shopify'); await go('#/home'); ok(await page.locator('main .sellbtn').count() === 0, 'a Shopify store: unchanged'); await go('#/ringup'); ok(/the register does/.test(await main()), 'and its steps too');
  });
  await step('no sales tax', async () => {
    await store('gift', reg); await ev(() => { SSApp.setStoreTax(0); SSApp.state().inv.main = []; SSApp.save(true); }); await go('#/inventory'); await ev(() => { SSApp.demo = false; SSApp.route(); }); await page.waitForTimeout(300); ok(await page.getByLabel('Taxed?').count() === 1 && await page.getByLabel('Taxed?').isVisible() === false, 'no tax here: "Taxed?" is not asked', await ev(() => SSApp.salesTax()));
    await page.getByLabel('Name', { exact: true }).fill('Mug'); await page.getByLabel('How many you have now').fill('7'); await page.getByLabel('Price ($)').fill('12'); await page.getByRole('button', { name: 'Add', exact: true }).click(); await page.waitForTimeout(200); ok((await inv())[0].have === 7, 'a product is added with how many there are', JSON.stringify(await inv()));
  });

  ok(!errs.length, 'no page errors', errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
