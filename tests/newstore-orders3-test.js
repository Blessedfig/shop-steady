// New stores, round 3, orders and stock (Jan 1 2027): a gift shop with no Shopify, a bookstore that buys used books.
// An order started by hand, received, on the count; one balance with tax; a basket made here; blank prices; holds.
// Demo app, clock pinned to Mon Jan 4 2027, 9:31 PM in Chicago. Made-up names, 555 numbers.
// Run: node tests/newstore-orders3-test.js [screenshot folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m, got) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || got === undefined ? '' : ' | got: ' + String(got).replace(/\s+/g, ' ').slice(0, 700))); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 600, height: 960 }, serviceWorkers: 'block', timezoneId: 'America/Chicago' });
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
    ['orders', 'trace', 'receiving', 'inventory', 'oneoff', 'usedin', 'keepstock', 'neworder', 'series', 'wantbook', 'people', 'allin', 'register', 'sell', 'damage'].forEach(k => { S.mods.main[k] = { on: true, tiers: ['staff', 'lead', 'manager', 'owner'] }; });
    SSApp.peopleData().customers.main = []; SSApp.save(true); }, [kind, reg]);
  const cust = (orders, n) => ev(([orders, n]) => { SSApp.peopleData().customers.main = [{ id: 'c1', n: n || 'Denise Test', phone: '555-0100', orders }]; SSApp.save(true); }, [orders, n]);

  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.VIEWS.trace && SSApp.VIEWS.oneoff && SSApp.VIEWS.series && SSApp.VIEWS.wantbook && window.SSKeep && SSKeep.startCard && window.SSCustomerOrder && SSCustomerOrder.actions && SSApp.alsoHere, null, { timeout: 15000 });
  const reg = await ev(() => { const S = SSApp.state(), keep = JSON.stringify((S.register || {}).sites || {}); S.register = S.register || {}; S.register.sites = { main: { set: {} } }; for (const k of ['none']) { S.register.sites.main.set.kind = k; if (SSApp.registerPicked() && !SSApp.usesShopify()) { S.register.sites = JSON.parse(keep); return k; } } return ''; });
  ok(!!reg, 'a register that is not Shopify can be picked');

  // ---------- 1: an order started by hand, 3: on the count ----------
  await step('start an order', async () => {
    await store('gift', reg);
    // 13 candles at 12.40 = 161.20; no mugs yet, 5.00 each
    await ev(() => { SSApp.state().inv.main = [{ sku: 'C1', t: 'Candle', have: 13, min: 0, cost: 12.4, price: 24 }, { sku: 'MUG1', t: 'Blue mug', have: 0, min: 0, cost: 5, price: 12 }]; SSApp.save(true); });
    await go('#/orders'); const card = page.locator('main .startorder'); await card.locator('summary').first().click();
    await card.locator('input').nth(0).fill('Mug Makers Test'); await card.locator('input[list=soItems]').fill('Blue mug');
    await card.getByLabel(/how many/i).first().fill('12'); await card.getByLabel(/cost/i).first().fill('5');
    await shot('o3-start'); await card.getByRole('button', { name: 'Save the order' }).click(); await page.waitForTimeout(300);
    const r = await ev(() => { const S = SSApp.state(); return { a: JSON.stringify(S.arrivals), x: S.receiving[0], n: S.receiving.length }; });
    ok(/Mug Makers Test/.test(r.a) && /Blue mug/.test(r.a), 'it is in the order log', r.a);
    ok(!/cost/.test(r.a), 'no cost in the log everyone reads', r.a);
    ok(r.n === 1 && r.x.lines[0].qty === 12 && r.x.lines[0].cost === 5, 'and waits in Receiving, 12 at $5.00', JSON.stringify(r));
    await go('#/orders'); ok(/Ordered, not in yet/.test(await main()) && /Blue mug ×12/.test(await main()), 'Orders shows it');
  });
  const value = () => ev(() => Math.round(SSApp.state().inv.main.reduce((a, i) => a + i.have * i.cost, 0) * 100) / 100);
  const mugs = () => ev(() => SSApp.state().inv.main.find(i => i.sku === 'MUG1').have);
  await step('check in', async () => {
    ok(await value() === 161.2, 'before: 13 × 12.40 = 161.20');
    const id = await ev(() => { const x = SSApp.state().receiving[0]; x.lines[0].got = 12; x.lines[0].bad = 3; x.lines[0].why = 'broken'; SSApp.save(true); return x.id; });
    await go('#/shipment/' + id); await page.getByRole('button', { name: 'Check in shipment' }).click(); await page.waitForTimeout(400);
    ok(await mugs() === 9, '12 came, 3 broken: 9 on the count', await mugs());
    ok(await value() === 206.2, 'stock value 161.20 + 9 × 5.00 = 206.20', await value());
    ok(/9 added to your Inventory count/.test(await main()), 'the shipment says so', await main()); await shot('o3-in');
    await go('#/shipment/' + id); await go('#/inventory'); ok(await mugs() === 9 && /206\.20|206/.test(await main()), 'opening it again adds nothing; Inventory shows it', await main());
    // 9:31 PM on Jan 4 is Jan 5 in UTC: the delivery is still Jan 4
    await go('#/damage/' + id); let t = await main(); if (!/Jan \d/.test(t)) { await go('#/damage'); t = await main(); }
    ok(/Jan 4/.test(t) && !/(arrived|Delivered|Came)[^.\n]*Jan 5/i.test(t), 'Report damage: it came Jan 4, not Jan 5', t);
  });
  await step('broke here', async () => {
    await go('#/damage'); const f = page.locator('main form.broke'); await f.getByLabel('What broke').fill('Blue mug'); await f.getByLabel('How many broke').fill('3'); await f.getByRole('button', { name: 'Take it off the count' }).click(); await page.waitForTimeout(200);
    ok(await mugs() === 6, 'broke here: 9 - 3 = 6', await mugs()); await undo(); ok(await mugs() === 9, 'Undo: 9 again');
  });
  await step('Shopify store', async () => {
    await store('bookstore', 'shopify');
    await ev(() => { const S = SSApp.state(); S.inv.main = [{ sku: 'B1', isbn: '9780000000019', t: 'Test Book', have: 2, min: 0, cost: 6, price: 12 }]; S.receiving = [{ id: 'sh1', site: 'main', ven: 'Vendor T', at: '2027-01-04', status: 'arrived', ref: 'R1', eta: '', by: 'Sam', charges: [], lines: [{ id: 'l1', t: 'Test Book', code: '9780000000019', a: '', qty: 4, got: 4, bad: 0, cost: null, price: null, quote: '', check: '' }] }]; SSApp.save(true); });
    await go('#/shipment/sh1'); await page.getByRole('button', { name: 'Check in shipment' }).click(); await page.waitForTimeout(300);
    ok(await ev(() => SSApp.state().inv.main[0].have) === 2, 'with Shopify the count is left alone');
    ok(await ev(() => SSApp.alsoHere().length) === 0, 'and the register list is unchanged');
  });

  // ---------- 4: one balance, 5: made here ----------
  // $60.00 + 8% ($4.80) = $64.80. Paid $32.40. Left: $32.40.
  const basket = { id: 'o1', item: 'Gift basket', ven: '', price: 60, paid: 32.4, status: 'To order', at: '2027-01-04', when: { 'To order': '2027-01-04' }, contacts: [], needBy: '2027-01-05' };
  await step('balance', async () => {
    await store('gift', reg); await cust([Object.assign({}, basket, { status: 'Arrived', when: { Arrived: '2027-01-04' } })]);
    ok(await ev(() => SSCustomerOrder.dueCents([{ price: 60, paid: 32.4 }], 8)) === 3240, '64.80 - 32.40 = 32.40');
    ok(await ev(() => SSCustomerOrder.dueCents([{ price: 60, paid: 64.8 }, { price: 10, paid: 0 }], 8)) === 1080, 'a paid one and a 10.00 one: 10.80');
    await go('#/customers'); await ev(() => document.querySelectorAll('main details').forEach(d => { d.open = true; }));
    const t = await main(); ok(/\$32\.40 with tax due/.test(t) && !/27\.60/.test(t), 'Customers: $32.40 with tax', t);
    await go('#/trace'); await page.getByRole('button', { name: 'Tell them it’s in' }).first().click();
    const said = await ev(() => document.querySelector('main').innerText + [...document.querySelectorAll('main textarea')].map(x => x.value).join(' '));
    ok(/The balance is \$32\.40 with tax/.test(said) && !/27\.60/.test(said), 'the text: $32.40 with tax', said);
  });
  await step('made here', async () => {
    await cust([basket]); await go('#/trace'); let t = await main(); ok(/nothing shows it was ordered/.test(t), 'before: read as a thing to order', t);
    await page.getByRole('button', { name: 'We make it or set it aside here' }).first().click(); await page.waitForTimeout(300); t = await main();
    ok(/Making it here\. Due tomorrow/.test(t) && !/nothing shows it was ordered|AbeBooks|I ordered it/.test(t), 'after: making it, due tomorrow', t); await shot('o3-make');
    ok(await ev(() => SSAllIn.orderRisks().paid.length) === 0, 'not "paid, never ordered"');
    const st = await ev(() => { const it = SSTrace.open()[0]; return SSTrace.steps(it).map(s => s[0]).join(); }); ok(/Making,Ready/.test(st) && !/Shipped/.test(st), 'steps: Making, Ready', st);
    const needs = await ev(() => SSAreas.needsList().map(x => x.t)); ok(needs.findIndex(x => x === 'Denise Test, Gift basket, due tomorrow') === 0, 'Today names it first', needs.join(' / '));
    ok(!needs.some(x => /1 customer order in trouble/.test(x)), 'and not a second time');
    await go('#/trace'); await page.getByRole('button', { name: 'It’s ready' }).first().click(); await page.waitForTimeout(200);
    ok(await ev(() => SSApp.peopleData().customers.main[0].orders[0].status) === 'Arrived', 'It\'s ready moves it on');
    await go('#/neworder'); ok(await page.getByText('We make it or set it aside here. Nothing to order.').count() === 1, 'a new order can say so from the start');
  });

  // ---------- 8: gift lines and used books at the app's register ----------
  await step('register', async () => {
    await ev(() => { const S = SSApp.state(); S.inv.main = []; S.oneoff = { main: { set: {}, lines: [{ id: 'g1', code: 'SP-G1', title: 'Painted bowl', cat: 'Gifts', price: 20, qty: 2, status: 'new' }] } };
      S.usedin = { main: { lines: [{ id: 'u1', kind: 'used', code: 'U-1', title: 'Old Atlas', price: 9, qty: 1, status: 'pile' }, { id: 'u2', kind: 'used', code: 'U-2', title: 'Waiting Book', price: 9, qty: 1, status: 'pile', visit: 'v1' }], visits: [{ id: 'v1', status: 'ask', cost: {} }] } }; SSApp.save(true); });
    await go('#/sell'); const q = page.getByLabel('Find an item'); await q.fill('atlas'); await page.getByRole('button', { name: /Old Atlas/ }).click(); await page.waitForTimeout(200);
    await page.getByLabel('Find an item').fill('bowl'); await page.getByRole('button', { name: /Painted bowl/ }).click(); await page.waitForTimeout(200);
    await page.getByLabel('Find an item').fill('waiting'); ok(await page.getByRole('button', { name: /Waiting Book/ }).count() === 0, 'a buy waiting for the owner can\'t be sold yet');
    const n = await ev(() => { const L = SSApp.alsoHere(); L.find(x => x.t === 'Painted bowl').have -= 1; const S = SSApp.state(), q = S.oneoff.main.lines[0].qty; S.oneoff.main.lines[0].qty = 2; return q; }); ok(n === 1, 'a sale takes it off its own list');
    await go('#/inventory'); const t = await main(); ok(/Also on your shelves/.test(t) && /1 used book/.test(t), 'Inventory says they are here', t);
  });

  // ---------- 2 and 7: holds ----------
  await step('holds', async () => {
    await store('bookstore', reg);
    ok(await ev(() => typeof SSSeries.holdList) === 'function', 'the holds list can be drawn on Orders');
    ok(await ev(() => SSKeep.unitOf({ unit: 'issue' }) === 'issue' && SSKeep.unitOf({}) === 'vol'), 'comics say issue, manga says vol');
    ok(await ev(() => SSKeep.topOf({ series: 'Saga', shelf: { 70: 1, 71: 1, 72: 2 } })) === 72, 'on the shelf to 72: the highest out is 72');
  });

  // ---------- 9: a blank price ----------
  await step('blank price', async () => {
    await ev(() => { SSApp.state().wants = { list: [{ id: 'w1', site: 'main', status: 'request', title: 'Priceless Book', text: 'Priceless Book', name: 'Nina Test', contact: '555-0101', price: 0, at: '2027-01-04T18:00:00Z', by: 'Sam', pick: null }] }; SSApp.save(true); });
    await go('#/wantbook'); const t = await main(); ok(/price not set/.test(t) && !/price \$0\.00/.test(t), 'the owner sees "price not set"', t); await shot('o3-price');
    await page.getByRole('button', { name: 'OK, put it on the order list' }).click(); ok(await ev(() => SSApp.state().wants.list[0].status) === 'request', 'OK waits for a price');
    await page.getByLabel('Their price for each ($)').fill('18.99'); await page.getByRole('button', { name: 'OK, put it on the order list' }).click(); await page.waitForTimeout(200);
    ok(await ev(() => SSApp.state().wants.list[0].price) === 18.99 && await ev(() => SSApp.state().wants.list[0].status) !== 'request', 'with a price it goes on the order list');
  });

  // ---------- 12: a mixed lot, and a visit put right ----------
  await step('used books', async () => {
    await ev(() => { SSApp.state().usedin = { main: { lines: [{ id: 'a', title: 'A', price: 10, qty: 1, cost: 6, status: 'pile', visit: 'v9' }, { id: 'b', title: 'B', price: 10, qty: 1, cost: 6, status: 'pile', visit: 'v9' }], visits: [{ id: 'v9', at: '2027-01-04T18:00:00Z', by: 'Sam', status: 'done', deal: 'cash', what: 'two books', lines: ['a', 'b'], cost: { cash: 12, seller: 'Pat Test', phone: '555-0102' } }] } }; SSApp.save(true); });
    await go('#/usedin'); const l = page.locator('main .ub-lotadd'); await l.locator('summary').click(); await l.getByLabel('How many in the lot').fill('14'); await l.getByLabel('What we paid for all of them').fill('12'); await l.getByLabel('Price for each in the lot').fill('3');
    ok(/about \$0\.86 each/.test(await l.innerText()), '12.00 / 14 = 0.857, about $0.86 each', await l.innerText());
    await l.getByRole('button', { name: 'Add the lot to the pile' }).click(); await page.waitForTimeout(200);
    const x = await ev(() => SSApp.state().usedin.main.lines[0]); ok(x.qty === 14 && x.title === 'Mixed paperbacks' && x.price === 3 && x.cost === 0.86, 'one line, no title needed', JSON.stringify(x));
    await go('#/usedin/visits'); const f = page.locator('main .ub-fix'); await f.locator('summary').click(); await f.getByLabel('Cash paid').fill('10'); await f.getByRole('button', { name: 'Save the fix' }).click(); await page.waitForTimeout(200);
    const u = await ev(() => { const m = SSApp.state().usedin.main; return [m.visits[0].cost.cash, m.visits[0].cost.fixes[0].was.cash, m.lines.filter(l => l.visit).map(l => l.cost).join('+')].join('|'); });
    ok(u === '10|12|5+5', 'the owner fixes a saved visit: $10.00, was $12.00, 5.00 on each book', u);
    await ev(() => { SSApp.state().tier = 'manager'; SSApp.save(true); }); await go('#/usedin/visits'); ok(await page.locator('main .ub-fix').count() === 0, 'only the owner can');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
