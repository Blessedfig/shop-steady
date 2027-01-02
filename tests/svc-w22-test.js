// Round fixw22 (a01, a03, a04 and every bot): service stores and store-kind fit.
//   1. Ring up a sale: a one-off line can be "Service (not taxed)"; a salon starts with it ticked, a bookstore not.
//      The sale's tax, the day's totals and the money screens leave the service out of sales tax. Products stay taxed.
//   2. Stock > Inventory with nothing in it (no Shopify): an "Add a product" form right in the empty box; Taxed? No
//      reaches Ring up a sale.
//   3. Price and tax check: no book words and no book-price check for a salon; a bookstore reads as before.
//   4. Today's sales: the owner names the part not taxed once ("Class fees"); the box shows that name.
//   5. Header: a named store shows only its own name (no product name under it); the tab title is the store's name.
// Run: node tests/svc-w22-test.js [screenshot folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  // ---------- pure math (no browser) ----------
  const R = require(path.join(ROOT, 'app/register.js'));
  const t = R.totals([{ t: 'Cut and color', qty: 1, price: 120, tax: false }, { t: 'Shampoo', qty: 1, price: 20, tax: true }], 8.025, null, false);
  ok(t.tax === 1.61 && t.total === 141.61, '1. a $120 service + $20 shampoo at 8.025%: tax $1.61 on the shampoo only (' + t.tax + ')');
  const sale = R.makeSale({ lines: [{ t: 'Cut', qty: 1, price: 50, tax: false }, { t: 'Gel', qty: 1, price: 10, tax: true }], disc: null }, 10, { method: 'Card' }, 'x', new Date('2026-12-20T10:00:00'), 'R1');
  const day = R.dayTotals([sale], '2026-12-20');
  ok(day.tax === 1 && day.untaxed === 50 && day.sales === 60, '1. the day keeps $50 of services apart; tax $1 (' + JSON.stringify([day.tax, day.untaxed, day.sales]) + ')');
  ok(R.SERVICE_KINDS.includes('salon') && !R.SERVICE_KINDS.includes('bookstore'), '1. salon is a service kind, a bookstore is not');

  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); process.exit(fails ? 1 : 0); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  let answer = 'Class fees';
  page.on('dialog', d => (d.type() === 'prompt' ? d.accept(answer) : d.accept()));
  await page.clock.install({ time: new Date('2026-12-27T12:00:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/x'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(400); };
  const main = () => page.locator('main').innerText();
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.VIEWS.sell && SSApp.VIEWS.sales && SSApp.VIEWS.pricecheck && SSApp.setSiteType && SSApp.setRegister, null, { timeout: 15000 });
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; S.setup.main = Object.assign(S.setup.main || {}, { name: 'Bea Salon' }); SSApp.setSiteType('main', 'salon');
    SSApp.setRegister('none'); SSApp.setStoreTax(8.025); SSApp.save(true); SSApp.fillSwitchers(); });

  // ---------- 5. header ----------
  ok(await page.evaluate(() => document.querySelector('header .brand').textContent === 'Bea Salon' && !document.querySelector('header .brand-app')), '5. the header shows only "Bea Salon"');
  ok(await page.title() === 'Bea Salon', '5. the tab title is the store name (' + await page.title() + ')');

  // ---------- 1. Ring up a sale ----------
  await go('#/sell');
  ok(await page.locator('main details[open] summary', { hasText: 'A service, or something not in Inventory' }).count() === 1, '1. a salon sees the one-off box open, named for services');
  ok(await page.getByLabel('Service (not taxed)').isChecked(), '1. Service (not taxed) starts ticked for a salon');
  await page.getByLabel('One-off item').fill("Women's cut and color"); await page.getByLabel('Price', { exact: true }).fill('120'); await page.getByLabel('Price', { exact: true }).press('Enter'); await page.waitForTimeout(200);
  let tx = await main();
  ok(/service, no tax/.test(tx) && /\$0\.00/.test(tx) && !/\$129\.63/.test(tx), '1. the $120 service has no tax (no $129.63)');
  await shot('svc-1-sale');
  await page.getByRole('button', { name: /service, not taxed\. Tap to tax it/ }).click(); await page.waitForTimeout(200);
  ok(/\$129\.63/.test(await main()), '1. the line toggle taxes it when needed ($129.63)');
  await page.getByRole('button', { name: /taxed\. Tap to make it a service/ }).click(); await page.waitForTimeout(200);
  await page.getByRole('button', { name: 'Card paid $120.00' }).click(); await page.waitForTimeout(200);
  const rung = await page.evaluate(() => SSApp.registerDays('main')[SSApp.isoDay(new Date())]);
  ok(rung && rung.tax === 0 && rung.untaxed === 120 && rung.total === 120, '1. the money screens get $120, tax $0, $120 not taxed (' + JSON.stringify(rung) + ')');
  await page.evaluate(() => { const st = SSApp.state().register.sites.main; st.sales = []; st.days = {}; SSApp.save(true); });
  await page.getByRole('button', { name: 'Next customer' }).click().catch(() => {});
  // a bookstore's one-off line is taxed as before
  await page.evaluate(() => { SSApp.setSiteType('main', 'bookstore'); SSApp.save(true); });
  await go('#/sell');
  await page.locator('main summary', { hasText: 'Something not in Inventory' }).click();
  ok(!(await page.getByLabel('Service (not taxed)').isChecked()), '1. a bookstore starts with Service unticked');

  // ---------- 3. Price and tax check ----------
  await go('#/pricecheck');
  ok(/new books priced far from list/.test(await main()) && /Books and gifts are taxable/.test(await main()), '3. a bookstore keeps its book wording');
  await page.evaluate(() => { SSApp.setSiteType('main', 'salon'); SSApp.save(true); });
  // round 3 (k01, k02): it reads a Shopify product list, so without Shopify it is off until the store turns it on
  ok(await page.evaluate(() => !SSApp.viewOn('pricecheck')), '3. a salon without Shopify does not see it');
  await page.evaluate(() => { const m = SSApp.state().mods; (m.main = m.main || {})['view:pricecheck'] = { on: true }; SSApp.save(true); });
  await go('#/pricecheck'); tx = await main();
  ok(!/\bbooks?\b/i.test(tx.replace(/Learn this:.*$/gm, '')) && /products I sell are taxable/.test(tx), '3. a salon sees no book words');
  await page.locator('main input[type=file]').setInputFiles({ name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('Handle,Title,Vendor,Status,Variant Price,Cost per item,Variant Taxable,Variant Inventory Qty\nshampoo,Shampoo,Penguin,active,1,10,true,3\n') });
  await page.getByRole('button', { name: 'Check it' }).click(); await page.waitForTimeout(300);
  tx = await main();
  ok(/Price below cost/.test(tx) && !/New book priced far from list/.test(tx), '3. a salon gets the checks, not the book-price one');

  // ---------- 2. Inventory: add a product ----------
  await page.evaluate(() => { SSApp.demo = false; SSApp.state().inv.main = []; SSApp.save(true); });
  await go('#/inventory');
  ok(/No stock in the app yet/.test(await main()) && await page.locator('main form button[type=submit]', { hasText: 'Add' }).count() === 1, '2. the empty box has an Add a product form');
  await shot('svc-2-inventory');
  await page.getByLabel('Name').fill('Shampoo 12 oz'); await page.getByLabel('What it costs you ($)').fill('9'); await page.getByLabel('Price ($)').fill('22');
  await page.getByRole('button', { name: 'Add', exact: true }).click(); await page.waitForTimeout(300);
  await page.locator('main summary', { hasText: 'Add an item' }).click();
  await page.getByLabel('Name').fill('Gift wrap'); await page.getByLabel('Price ($)').fill('0'); await page.getByLabel('Taxed?').selectOption('n');
  await page.getByRole('button', { name: 'Add', exact: true }).click(); await page.waitForTimeout(300);
  const inv = await page.evaluate(() => SSApp.state().inv.main);
  ok(inv.length === 2 && inv[0].price === 22 && inv[0].cost === 9 && inv[0].tax !== false && inv[1].tax === false && inv[0].sku, '2. both kept in the inventory shape, the second with no sales tax');
  ok(/Shampoo 12 oz/.test(await main()), '2. the list shows the product; the Add form stays below it');
  await page.evaluate(() => { SSApp.demo = true; });

  // ---------- 4. naming the part not taxed ----------
  await go('#/sales');
  await page.locator('main button', { hasText: 'Name it' }).click(); await page.waitForTimeout(200);
  // w27 (a03): a text box here, not a browser prompt
  await page.locator('main .untaxedname input').fill(answer); await page.locator('main .untaxedname button', { hasText: 'Save name' }).click(); await page.waitForTimeout(200);
  ok(await page.evaluate(() => SSApp.state().setup.main.untaxed) === 'Class fees' && /Class fees, not taxed/.test(await main()), '4. "Class fees" is kept in store setup and shown on the box');
  await go('#/sales');
  ok(/Class fees, not taxed/.test(await main()) && await page.locator('main button', { hasText: 'Rename' }).count() === 1, '4. it stays after a redraw');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
