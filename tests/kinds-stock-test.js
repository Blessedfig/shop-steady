// Stock, orders, receiving and incidents fit the business (Jan 1 2027, bots k01-k12 as a coffee shop, a cleaning company
// and a game shop): no book vendors or "manga" outside a bookstore, count sections per kind, "not in your stock list"
// after a check-in, days to cover per item, Not moving, incident kinds per business, and a bookstore reads as before.
// Run: node tests/kinds-stock-test.js [screenshot folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 600, height: 960 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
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
  await page.waitForFunction(() => SSApp.siteSetupBanner && SSApp.kindPicker && SSApp.VIEWS.start && SSApp.VIEWS.count && SSApp.VIEWS.incidents && SSApp.VIEWS.expenses && SSApp.VIEWS.bizinfo, null, { timeout: 15000 });
  await page.evaluate(() => { SSApp.state().tier = 'owner'; SSApp.save(true); });

  const BOOK = /\bmanga\b|\bISBN\b|Penguin|Bookazine|Title search|Scan the book|Reading profile|special order a book/i;
  const real = v => page.evaluate(v => { const S = SSApp.state(); S.register = S.register || {}; S.register.sites = S.register.sites || {}; const r = S.register.sites.main = S.register.sites.main || {}; r.set = Object.assign({}, r.set, { kind: v }); r.sales = r.sales || []; r.days = r.days || {}; SSApp.save(true); }, v);

  // ---------- a: vendors ----------
  const fresh = k => page.evaluate(k => { const S = SSApp.state(); S.people = S.people || {}; if (S.people.vendors) delete S.people.vendors.main; if (S.people.vseed) delete S.people.vseed.main; SSApp.setSiteType('main', k); SSApp.save(true); }, k);
  for (const k of ['cafe', 'games', 'cleaning']) {
    await fresh(k); await go('#/vendors'); const t = await main();
    ok(!/Penguin|Bookazine|Hachette|Lunar/.test(t), 'a. ' + k + ': no book vendors');
    ok(await page.locator('main .venideas').count() === 1, 'a. ' + k + ': suggestions for its kind');
  }
  await fresh('games'); await go('#/vendors');
  ok(/Hobby distributors/.test(await page.locator('main .venideas').innerText()), 'a. games: hobby distributors are suggested');
  await fresh('bookstore'); await go('#/vendors');
  ok(/Penguin Random House/.test(await main()), 'a. a bookstore keeps its vendors');

  // ---------- words on each screen ----------
  await real('none');
  await page.evaluate(() => { SSApp.state().people.customers.main = []; SSApp.save(true); });
  for (const k of ['cafe', 'games']) {
    await fresh(k);
    for (const s of ['orders', 'receiving', 'damage', 'count', 'customers', 'inventory', 'checkin', 'allin', 'pricing']) {
      await go('#/' + s); const t = await page.evaluate(() => { const m = document.querySelector('main'); return m.innerText + ' ' + [...m.querySelectorAll('[placeholder]')].map(x => x.placeholder).join(' '); });
      const m = BOOK.exec(t.replace(/^.*\(sample\).*$/gm, '').replace(/.*Consignment example.*/g, ''));
      if (s !== 'inventory') ok(!m, 'b-g. ' + k + ' ' + s + ': no book words' + (m ? ' (' + t.slice(Math.max(0, m.index - 60), m.index + 60).replace(/\n/g, ' ') + ')' : ''));
    }
  }

  // ---------- c, h: what Stock shows ----------
  const on = (k, v) => page.evaluate(([k, v]) => { SSApp.setSiteType('main', k); return SSApp.viewOn(v); }, [k, v]);
  ok(!(await on('cafe', 'series')) && !(await on('games', 'series')) && await on('bookstore', 'series'), 'c. Series on the shelf: a bookstore only');
  ok(!(await on('cleaning', 'receiving')) && !(await on('cleaning', 'orders')) && await on('cleaning', 'vendors'), 'h. cleaning: no Receiving or Orders, Vendors stay');
  ok(await on('games', 'orders') && await on('cafe', 'inventory'), 'h. a game shop and a café keep theirs');
  for (const k of ['cafe', 'games', 'cleaning']) { await kind(k); await go('#/stock'); ok(!/Regulars who collect|by the case/.test(await main()), 'c. ' + k + ' Stock: no series or candles line'); }
  await kind('bookstore'); await go('#/stock'); ok(/Regulars who collect a series/.test(await main()) && /by the case/.test(await main()), 'c. a bookstore keeps both lines');

  // ---------- d: count sections ----------
  const secs = () => page.evaluate(() => SSApp.state().scans.plan.sections.map(x => x.n).join(', '));
  await page.evaluate(() => { const S = SSApp.state(); if (S.scans) delete S.scans.plan; SSApp.save(true); });
  await kind('bookstore'); await go('#/count'); ok(/Manga/.test(await secs()), 'd. a bookstore counts Manga');
  await kind('games'); await go('#/count'); ok(/Singles case/.test(await secs()) && !/Manga/.test(await secs()), 'd. an untouched list changes with the kind (games)');
  await page.evaluate(() => { SSApp.state().scans.plan.sections = [{ n: 'My wall', tip: '' }]; SSApp.save(true); });
  await kind('cafe'); await go('#/count'); ok(await secs() === 'My wall', 'd. a list the owner wrote stays');

  // ---------- e: receiving ----------
  await kind('games'); await real('none');
  await page.evaluate(() => { const S = SSApp.state(); S.inv.main = [{ sku: 'G1', t: 'Sample tile game', cat: 'Board games', have: 2, min: 1, sold30: 0, cost: 20, price: 40, vendor: 'Maker A', lead: 3, src: 'stock' }];
    const L = (code, t, qty, got) => ({ id: 'l' + code, code, t, a: '', qty, got, bad: 0, cost: null, price: null, quote: '', check: '' });
    S.receiving = [{ id: 'sh1', site: 'main', ven: 'Maker A', ref: 'A1', eta: '', at: '2026-12-25', status: 'done', doneAt: '2026-12-25T12:00:00Z', lines: [L('G1', 'Sample tile game', 3, 3), L('G2', 'Sample card box', 1, 1)], charges: [], by: 'x' },
      { id: 'sh2', site: 'main', ven: 'Maker A', ref: 'A2', eta: '', at: '2026-12-25', status: 'arrived', lines: [L('G1', 'Sample tile game', 2, 1)], charges: [], by: 'x' }]; SSApp.save(true); });
  await go('#/shipment/sh1');
  ok(/Not in your stock list/.test(await main()) && /Sample card box/.test(await page.locator('main .stockin').innerText()), 'e. an item that matched nothing is named');
  await shot('kinds-stock-receive');
  await page.locator('main .stockin').getByRole('button', { name: /^Add 3 to/ }).click(); await page.waitForTimeout(200);
  await page.locator('main .stockin').getByRole('button', { name: /Sample card box/ }).click(); await page.waitForTimeout(200);
  const inv = await page.evaluate(() => SSApp.state().inv.main.map(x => x.t + ':' + x.have).join(','));
  ok(inv === 'Sample tile game:5,Sample card box:1', 'e. counts go up once, the new item is added (' + inv + ')');
  ok(await page.locator('main .stockin').count() === 0 && /In your stock list/.test(await main()), 'e. and it is not offered twice');
  await go('#/checkin/sh2'); ok(/Something missing\?/.test(await main()) && !/\bcop(y|ies)\b/i.test(await main()), 'e. quick check-in: Something missing?, items not copies');
  await go('#/damage/sh2'); await page.waitForTimeout(200);
  const claim = await page.evaluate(() => { const S = SSApp.state(); S.receiving.find(x => x.id === 'sh2').lines[0].got = 1; SSApp.save(true); SSApp.route(); return document.querySelector('main').innerText; });
  ok(!/\b1 (copy|item) .*were missing/.test(claim), 'e. "1 ... was missing"');

  // ---------- f: inventory ----------
  await kind('cafe');
  await page.evaluate(() => { const S = SSApp.state(); S.cover = 14; S.inv.main = [
    { sku: 'M1', t: 'Whole milk, gallon', cat: 'Dairy', have: 0, min: 0, sold30: 90, cost: 4, price: 0, vendor: 'Dairy A', lead: 0, src: 'stock' },
    { sku: 'C1', t: 'Paper cups', cat: 'Paper goods', have: 0, min: 0, sold30: 30, cost: 1, price: 0, vendor: 'Dairy A', lead: 0, src: 'stock' },
    { sku: 'S1', t: 'Old mug', cat: 'Gifts', have: 5, min: 0, sold30: 0, cost: 6, price: 12, vendor: 'Maker B', lead: 0, src: 'stock' }];
    S.oneoff = { main: { set: {}, lines: [{ id: 'o1', code: 'Q1', title: 'Sample vase', price: 10, qty: 3, status: 'waiting' }] } }; SSApp.save(true); });
  await go('#/inventory'); let t = await main();
  await page.locator('main .suglines summary').first().click();
  const sug = () => page.locator('main .sugbody').innerText();
  ok(/12 × Whole milk/.test(await sug()) && /14 × Paper cups/.test(await sug()), 'f. milk covers 4 days, cups 14');
  ok(/Sells about 3 a day/.test(await sug()), 'f. it says what sells a day');
  await page.locator('main .card', { has: page.locator('.sugbody') }).locator('input').first().fill('20');
  ok(/20 × Paper cups/.test(await sug()) && /12 × Whole milk/.test(await sug()), 'f. the order changes as you type');
  await page.getByLabel('Days to cover for Whole milk, gallon').fill('2'); await page.keyboard.press('Tab'); await page.waitForTimeout(100);
  ok(/6 × Whole milk/.test(await sug()), 'f. one item has its own days');
  const nm = () => page.evaluate(() => document.querySelector('main .notmoving').textContent);
  ok(/1 item, \$30(\.00)? tied up/.test(await nm()) && /Old mug/.test(await nm()), 'f. Not moving: the mug, $30 tied up');
  await shot('kinds-stock-inventory');
  await page.evaluate(() => { SSApp.state().inv.main.forEach(x => { x.sold30 = 0; }); SSApp.save(true); }); await go('#/inventory');
  ok(/No sales numbers yet/.test(await nm()) && !/tied up/.test(await nm()), 'f. no sales numbers: it says so and lists nothing');

  await kind('games'); await go('#/inventory');
  ok(/3 one-off items, \$30/.test(await main()), 'f. one-off items are named, apart from the numbers');

  // ---------- g: customers ----------
  await kind('cleaning'); await go('#/customers'); t = await main();
  ok(/Address/.test(t) && !/Scan the|ISBN|Penguin/.test(t), 'g. cleaning: an address, no scan or book words');

  // ---------- i: opening ----------
  await page.evaluate(() => { SSApp.setSiteType('main', 'games'); }); await go('#/openshop'); t = await page.evaluate(() => document.querySelector('main').textContent);
  ok(/Opening your store/.test(t) && /distributor account/.test(t) && !/Opening a bookstore/.test(t), 'i. games: Opening your store, a distributor account');

  // ---------- j: incidents ----------
  const opts = async k => { await kind(k); await go('#/incidents'); return page.evaluate(() => { const s = document.querySelector('main select[name=kind]'); return { v: s.value, l: [...s.options].map(o => o.textContent) }; }); };
  const jb = await opts('bookstore'), jc = await opts('cafe'), jg = await opts('games'), jh = await opts('cleaning');
  ok([jb, jc, jg, jh].every(x => x.v === ''), 'j. nothing is picked for you');
  ok(jb.l.includes('Under 18 in the 18+ area') && ![jc, jg, jh].some(x => x.l.includes('Under 18 in the 18+ area')), 'j. the 18+ kind: a bookstore only');
  ok(jc.l.includes('Customer got sick') && jc.l.includes('Equipment or temperature problem') && jh.l.includes("Something broke in a client's home"), 'j. café and cleaning kinds');
  await page.selectOption('main select[name=kind]', 'broke'); ok(/today, before they find it/.test(await page.locator('main .incnow').innerText()), 'j. it says what to do now');
  await shot('kinds-stock-incidents');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
