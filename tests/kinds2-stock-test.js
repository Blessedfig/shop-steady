// Stock and orders in a coffee shop and a game shop, round 2 (Jan 1 2027, bots k01-k12): add an item without Shopify, a sum
// that matches its days, one "running low" rule, a count against the app's own list, a missing item noted at check-in, and
// orders made here. A bookstore reads as before. Run: node tests/kinds2-stock-test.js [screenshot folder]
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

  // ---------- add a game: no register picked yet ----------
  await set('games', [it('D1', 'Dice set', 'Accessories', 2, 3, 12, 3, 10, 4, 'Maker A')]);
  await go('#/inventory/add');
  const f = page.locator('main .addstock form');
  ok(/Add a game or item/.test(await main()) && await f.isVisible(), 'a game shop has Add a game or item, open from its link');
  await f.getByLabel('Name').fill('Tile game'); await f.getByLabel(/How many/).fill('4'); await f.getByLabel(/costs you/).fill('12'); await f.getByLabel(/^Price/).fill('10');
  await f.getByRole('button', { name: 'Add' }).click();
  ok(/lose \$2/.test(await f.innerText()) && await page.evaluate(() => SSApp.state().inv.main.length) === 1, 'selling below cost is asked about first');
  await f.getByRole('button', { name: 'Add' }).click(); await page.waitForTimeout(200);
  ok(await page.evaluate(() => SSApp.state().inv.main.length) === 2, 'the same numbers again: added');
  await page.evaluate(() => { SSApp.state().oneoff = { main: { set: {}, lines: [{ id: 'o', code: 'Q1', title: 'Old chess set', price: 30, cost: 11, qty: 1, status: 'waiting' }] } }; SSApp.save(true); });
  await go('#/inventory'); let t = await main();
  ok(/Old chess set/.test(t) && /\$65(\.00)?/.test(t), 'a one-off item is in the list and in stock at cost');
  await go('#/stock'); ok(/3 items in stock here, worth \$65/.test(await page.evaluate(() => document.querySelector('main').textContent)), 'the Stock tile counts all three');
  await page.evaluate(() => { SSApp.demo = false; }); await go('#/vendors'); ok(/orders from: Maker A/.test(await main()), 'Vendors names who the stock list orders from'); await page.evaluate(() => { SSApp.demo = true; });
  await go('#/oneoff'); ok(await page.getByLabel('What we paid').isVisible() && /Add a game or item/.test(await main()), 'one-off: what we paid is next to the price');

  // ---------- sums ----------
  await set('cafe', [it('M', 'Whole milk, gallon', 'Dairy', 7, 10, 90, 4, 0, 1, 'Dairy A'), it('C', 'Paper cups', 'Paper goods', 3, 8, 30, 5, 0, 5, 'Supplier B')], { cover: 14 });
  await go('#/inventory'); for (const s of await page.locator('main .suglines summary').all()) await s.click();
  t = await page.locator('main .sugbody').innerText();
  ok(/8 × Whole milk, gallon · \$32/.test(t) && /Need 12 for 4 days \+ 3 while you wait 1 day for delivery = 15, less 7 on hand/.test(t), 'milk: 4 days means 4 days, and the line shows the sum');
  ok(/24 × Paper cups/.test(t) && /14 for 14 days \+ 5 while you wait 5 days for delivery \+ 8 spare = 27, less 3/.test(t), 'cups: delivery and spare are said');
  await page.getByLabel('Delivery days for Paper cups').fill('0');
  ok(/19 × Paper cups/.test(await page.locator('main .sugbody').innerText()), 'delivery days can be changed');
  await shot('kinds2-inventory');
  ok(await page.evaluate(() => SSApp.stockLow().length) === 2, 'both are running low'); await go('#/stock');
  ok(/items to reorder/.test(await page.evaluate(() => document.querySelector('main').textContent)), 'the tile agrees');
  await go('#/keepstock'); ok(!/series/i.test(await main()) && /Keep at least/.test(await main()), 'Keep in stock: items, no series');
  await set('cafe', []); await go('#/keepstock'); await page.getByRole('button', { name: '+ Milk' }).click(); await page.waitForTimeout(150); await page.getByRole('button', { name: '+ Cups' }).click();
  ok(await page.evaluate(() => SSApp.state().inv.main.map(x => x.t).join()) === 'Milk,Cups', 'a café starts from milk, beans, cups and lids');

  // ---------- count ----------
  await set('games', [it('D1', 'Dice set', 'Accessories', 2, 3, 12, 3, 10, 4, 'Maker A'), it('T1', 'Tile game', '', 4, 0, 0, 12, 20, 0, '')]);
  await go('#/count'); t = await main();
  ok(!/Shopify/.test(t) && /Stock count/.test(t), 'a count with no Shopify never mentions it');
  const box = page.getByPlaceholder(/Scan or type a barcode/); for (let i = 0; i < 3; i++) { await box.fill('D1'); await box.press('Enter'); }
  await page.waitForTimeout(200); await go('#/count');
  ok(/1 count is different/.test(await main()) && /1 on the list was not counted/.test(await main()), 'it compares with the stock list');
  await shot('kinds2-count');
  await page.getByRole('button', { name: 'Update my stock list' }).click(); await page.waitForTimeout(200);
  ok(await page.evaluate(() => SSApp.state().inv.main.map(x => x.have).join()) === '3,4', 'the count goes in; what was not counted stays');

  // ---------- a box with something missing ----------
  await page.evaluate(() => { const S = SSApp.state(); S.receiving = [{ id: 'b1', site: 'main', ven: 'Maker A', ref: '', surprise: true, eta: '', at: '2026-12-25', status: 'arrived', lines: [{ id: 'l1', code: 'D1', t: 'Dice set', a: '', qty: 0, got: 2, bad: 0, cost: null, price: null, quote: '', check: '' }], charges: [], by: 'x' }]; SSApp.save(true); });
  await go('#/checkin/b1'); await page.locator('main .cimissing summary').click(); await page.getByLabel('What is missing').fill('Card box'); await page.locator('main .cimissing').getByRole('button').click();
  await page.getByRole('button', { name: 'Done checking in' }).first().click(); await page.waitForTimeout(150); await page.getByRole('button', { name: 'Finish this delivery' }).click(); await page.waitForTimeout(400);
  const sh = await page.evaluate(() => { const x = SSApp.state().receiving[0]; return x.status + ' ' + x.lines.map(l => l.t + l.qty + '/' + l.got).join(); });
  ok(sh === 'done Dice set2/2,Card box1/0', 'the missing one is short, the rest is not extra (' + sh + ')');
  await go('#/shipment/b1'); ok(/Inventory hasn.t changed yet/.test(await main()) && !/Update Shopify/.test(await main()), 'it says Inventory has not changed, with the button');
  await go('#/damage/b1'); await page.waitForTimeout(200);
  ok(/order number ________/.test(await main()), 'the claim has a place for the order number');
  await page.getByLabel(/Order or invoice number/).fill('A-77'); await page.getByRole('button', { name: 'Put it in the claim' }).click(); await page.waitForTimeout(200);
  ok(/order A-77/.test(await main()), 'and takes it');
  await page.evaluate(() => { SSApp.state().receiving[0].status = 'arrived'; SSApp.save(true); }); await go('#/shipment/b1');
  await page.locator('main .handline summary').click(); await page.getByLabel('Name of the item').fill('Playmat'); await page.getByLabel('How many were ordered').fill('6'); await page.getByLabel('How many came').fill('5'); await page.getByLabel('What each one costs').fill('10'); await page.getByRole('button', { name: 'Add this line' }).click(); await page.waitForTimeout(200);
  ok(/billed \$60(\.00)?, received \$50/.test(await main()), 'a line by hand; billed and received are apart');

  // ---------- orders ----------
  const order = (kind, o) => page.evaluate(([kind, o]) => { const S = SSApp.state(); SSApp.setSiteType('main', kind); S.receiving = []; S.people.customers.main = [{ id: 'c1', n: 'Sample Church', phone: '715-555-0100', orders: [Object.assign({ id: 'o1', at: '2026-12-24', item: 'Sample order', ven: '', cost: 0, ship: 0, status: 'To order', when: {}, contacts: [], orderRef: '' }, o)] }]; SSApp.save(true); }, [kind, o]);
  const v = () => page.evaluate(() => { const x = SSTrace.all().items[0].verdict; return x.level + ' | ' + x.now + ' | ' + x.todo; });
  await order('cafe', { price: 120, paid: 63.3, needBy: '2026-12-31' });
  ok(/^good \| To make for Dec 31/.test(await v()), 'a café order a week out is calm: ' + await v());
  await go('#/trace'); const body = await page.evaluate(() => document.querySelector('main').textContent);
  ok(!/Needs help now|Order it today/.test(body) && /Deposit paid \$63\.30, \$\d+\.\d\d to collect/.test(body), 'what is left to collect is said');
  await shot('kinds2-trace');
  await page.evaluate(() => document.querySelectorAll('main details').forEach(d => { d.open = true; }));
  await page.getByRole('button', { name: /Made: it.s ready/ }).click(); ok(await page.evaluate(() => SSApp.state().people.customers.main[0].orders[0].status) === 'Arrived', 'Made moves it on');
  await order('cafe', { price: 120, paid: 63.3, needBy: '2026-12-20' }); ok(/^red/.test(await v()), 'a day that passed is red');
  await order('games', { price: 130, paid: 68, needBy: '2027-02-12' }); ok(/^amber \| Paid for/.test(await v()), 'a preorder weeks away is not an alarm');
  await order('games', { price: 130, paid: 68, needBy: '2026-12-31' }); ok(/^red/.test(await v()), 'one needed next week still is');
  await order('bookstore', { price: 130, paid: 68, needBy: '2027-02-12' }); ok(/^red \| They paid/.test(await v()), 'a bookstore keeps its rule');
  const txt = await page.evaluate(() => SSCustomerOrder.receiptText('Test', { n: 'Pat Sample' }, [{ item: 'Scones', price: 120, paid: 63.3, needBy: '2026-12-31' }], 5.5));
  ok(/Deposit paid \$63\.30\. The total is \$126\.60 with tax, so \$63\.30 is due at pickup/.test(txt), 'the text says what is still due: ' + txt);
  await page.evaluate(() => { SSApp.setSiteType('main', 'cafe'); }); await go('#/neworder'); ok(!/One line per book/.test(await main()), 'the order tip is for food');

  // ---------- budget ----------
  await set('games', [it('D1', 'Dice set', 'Accessories', 2, 3, 12, 3, 10, 4, 'Maker A')]); await go('#/inventory');
  ok(/Buying budget/.test(await main()), 'Inventory points to the buying budget'); await go('#/buybudget'); ok(!/Needs Shopify|needs supabase/i.test(await main()), 'and it opens without Shopify');
  await page.evaluate(() => { SSApp.setSiteType('main', 'bookstore'); SSApp.state().inv.main = []; }); await go('#/count'); ok(/Load your Shopify files/.test(await main()), 'a bookstore counts against Shopify as before');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
