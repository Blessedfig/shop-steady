// Run: node tests/receive-p2-test.js [screenshot folder]
// fixp2 (p07 manager on a laptop, b04 manager on a phone): book shipments at frontlist size.
//   1. Check in a delivery: a Qty box beside Barcode (30 copies = one scan), "×30" after a scan, focus back on Barcode
//   2. the title question only when no list knows the book, under the scan row (the Barcode box never moves)
//   3. a manager gets "Open in Receiving (type counts and costs) ›" and the finish step on the delivery screen
//   4. Done checking in at box 2 of 6 asks "4 of 6 boxes not scanned. Done anyway?"
//   5. "7 received (not on an order)", never "7 of 0 received"
//   6. a line's labels follow every key typed (no reload)
//   7. no bare "Unknown item": "ISBN … (no title yet: type it)" with a box; a typed title shows on the claim and the next delivery
//   8. one claim card per claim sent, photos asked only for damaged lines
//   9. receiving table and claim page fit a 390 px phone
//  10. Stock tile after a check-in: "N books checked in today · Counts live in Shopify"
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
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
  await page.clock.install({ time: new Date('2026-12-31T15:10:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(700); };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => { const S = SSApp.state(); if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); S.inv = {}; S.inv[S.site] = [];
    S.receiving = [
      { id: 'p2a', site: S.site, ven: 'Penguin Random House', ref: 'PRH-1001', eta: '', at: '2026-12-31', status: 'arrived',
        lines: [{ id: 'a1', code: '9780000000011', t: 'Lake Book', qty: 30, got: 0, bad: 0, cost: 9 }], charges: [], by: 'Owner' },
      { id: 'p2b', site: S.site, ven: 'Box with no order yet', ref: '', eta: '', at: '2026-12-31', status: 'arrived', surprise: true, boxes: 6, boxOn: 2, boxGot: { 1: 3, 2: 2 },
        lines: [{ id: 'b1', code: '9780000000028', t: 'Fern Book', qty: 0, got: 5, bad: 0 }], charges: [], by: 'Owner' },
      { id: 'p2c', site: S.site, ven: 'Penguin Random House', ref: 'PRH-1002', eta: '', at: '2026-12-31', arrivedAt: '2026-12-31', status: 'arrived',
        lines: [{ id: 'c1', code: '9780000000097', t: '', qty: 0, got: 7, bad: 0, cost: 10, check: 'Not on the order' }], charges: [], by: 'Owner' },
      { id: 'p2d', site: S.site, ven: 'Penguin Random House', ref: 'PRH-1003', eta: '', at: '2026-12-31', status: 'ordered',
        lines: [{ id: 'd1', code: '9780000000097', t: '', qty: 2, got: 0, bad: 0 }], charges: [], by: 'Owner' },
      { id: 'p2e', site: S.site, ven: 'Penguin Random House', ref: 'PRH-1004', eta: '', at: '2026-12-31', arrivedAt: '2026-12-31', status: 'done', doneAt: new Date().toISOString(), claimBy: '2027-01-10',
        lines: [{ id: 'e1', code: '9780000000103', t: 'Owl Book', qty: 4, got: 2, bad: 0, cost: 8 }, { id: 'e2', code: '9780000000110', t: 'Fox Book', qty: 3, got: 1, bad: 0, cost: 8 },
          { id: 'e3', code: '9780000000127', t: 'Elk Book', qty: 2, got: 2, bad: 1, cost: 8 }], charges: [], by: 'Owner' }];
    SSApp.save(true); });
  const ship = id => page.evaluate(i => JSON.parse(JSON.stringify(SSApp.state().receiving.find(x => x.id === i))), id);
  const main = async () => (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  const scan = () => page.locator('main input[data-scan]').first();

  // ---------- 1. Qty box, ×30, focus back on Barcode ----------
  await step('1', async () => {
    await go('#/checkin/p2a', 'staff');
    const q = page.locator('main input.ciqty');
    ok(await q.count() === 1 && (await q.inputValue()) === '1', '1. a Qty box (1) beside Barcode');
    const sb = await scan().boundingBox(), qb = await q.boundingBox();
    ok(sb && qb && Math.abs(sb.y - qb.y) < 30 && qb.x > sb.x, '1. Qty sits on the Barcode row');
    await q.fill('30'); await scan().fill('9780000000011'); await scan().press('Enter'); await page.waitForTimeout(300);
    ok((await ship('p2a')).lines[0].got === 30, '1. Qty 30 + one scan = 30 copies');
    ok((await q.inputValue()) === '1', '1. Qty goes back to 1 after the add');
    ok(await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-scan')), '1. focus is back on Barcode');
    await scan().fill('9780000000011'); await scan().press('Enter'); await page.waitForTimeout(200);
    await scan().fill('×12'); await scan().press('Enter'); await page.waitForTimeout(300);
    ok((await ship('p2a')).lines[0].got === 42, '1. "×12" after a scan makes that scan 12 copies (30 + 12)');
    ok(await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-scan')), '1. focus still on Barcode after ×12');
    await shot('receive-p2-1-qty');
  });

  // ---------- 2. title question only when the lookup fails, under the scan row ----------
  await step('2', async () => {
    await go('#/checkin/p2a', 'staff');
    await scan().fill('9780000000998'); await scan().press('Enter'); await page.waitForTimeout(30);
    const y0 = (await scan().boundingBox()).y; // right after the scan (the line above it says what was scanned)
    await page.waitForTimeout(1200);
    const ta = page.locator('main .ciaskslot .titleask');
    ok(await ta.count() === 1, '2. an ISBN no list knows: "Title from the cover?"');
    const y1 = (await scan().boundingBox()).y, ty = (await ta.boundingBox()).y;
    ok(Math.abs(y1 - y0) < 2 && ty > y1, '2. the question did not push the Barcode box down; it is under it (' + y0 + ' → ' + y1 + ', ask ' + ty + ')');
    ok(await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-scan')), '2. a scanner\'s next scan still goes to Barcode');
    await ta.locator('input').fill('Pine Book'); await ta.locator('button', { hasText: 'Save title' }).click(); await page.waitForTimeout(300);
    ok((await ship('p2a')).lines.some(l => l.code === '9780000000998' && l.t === 'Pine Book'), '2. the typed title is kept on the line');
    await shot('receive-p2-2-title');
  });

  // ---------- 3. manager: Open in Receiving + finish on the delivery screen ----------
  await step('3', async () => {
    await go('#/checkin/p2a', 'manager');
    const link = page.locator('main a[href="#/shipment/p2a"]', { hasText: 'Open in Receiving (type counts and costs) ›' });
    ok(await link.count() === 1, '3. "Open in Receiving (type counts and costs) ›"');
    ok(!/a manager (finishes|matches|will finish)/i.test(await main()), '3. no "a manager finishes it" to a manager');
    await page.locator('main .cidone button', { hasText: 'Done checking in' }).click(); await page.waitForTimeout(500);
    ok(/#\/checkin\/p2a/.test(page.url()), '3. a manager stays on the delivery after Done checking in');
    const fin = page.locator('main .cifinish button', { hasText: 'Finish this delivery' });
    ok(await fin.count() === 1, '3. the finish step is right there');
    await shot('receive-p2-3-finish');
    await fin.click(); await page.waitForTimeout(700);
    const x = await ship('p2a');
    ok(x.status === 'done' && /#\/shipment\/p2a/.test(page.url()), '3. Finish checks it in and opens it in Receiving (' + x.status + ')');
    ok(await page.evaluate(() => (SSApp.state().exp || []).some(e => e.ship === 'p2a')), '3. with costs on the lines, the invoice went to Expenses');
  });

  // ---------- 4. boxes not scanned ----------
  await step('4', async () => {
    await go('#/checkin/p2b', 'staff');
    await page.locator('main .cidone button', { hasText: 'Done checking in' }).click(); await page.waitForTimeout(300);
    const t = (await page.locator('main .cidone').innerText()).replace(/\s+/g, ' ');
    ok(/4 of 6 boxes not scanned\. Done anyway\?/.test(t), '4. "4 of 6 boxes not scanned. Done anyway?" (' + t + ')');
    ok(!(await ship('p2b')).desk, '4. nothing finished yet');
    await shot('receive-p2-4-boxes');
    await page.locator('main .cidone button', { hasText: 'Keep scanning' }).click(); await page.waitForTimeout(200);
    ok(await page.locator('main .cidone button', { hasText: 'Done checking in' }).count() === 1, '4. Keep scanning goes back');
  });

  // ---------- 5 + 6 + 7. Receiving: not on an order, live labels, ISBN with a title box ----------
  await step('5-7', async () => {
    await go('#/shipment/p2c', 'manager'); await page.waitForTimeout(1500); await go('#/shipment/p2c', 'manager');
    let m = await main();
    ok(/7 received \(not on an order\)/.test(m) && !/of 0 received/.test(m), '5. "7 received (not on an order)"');
    const row = page.locator('main .tablewrap tr', { hasText: '9780000000097' }).first();
    ok(/ISBN 9780000000097 \((no title yet|not found in the book lists): type it\)/.test(await row.innerText()) && !/Unknown item/.test(m), '7. "ISBN … (no title yet: type it)", never Unknown item');
    const q = page.locator('main input[data-k="qty"][data-lid="c1"]');
    ok(/Not on the order/.test(await row.innerText()), '6. "Not on the order" before Ordered is typed');
    await q.click(); await q.fill('7'); await page.waitForTimeout(150);
    const t = await row.innerText();
    ok(!/Not on the order/.test(t) && /OK/.test(t), '6. typing Ordered changes the label at once, box still in use (' + t.replace(/\s+/g, ' ') + ')');
    ok(await page.evaluate(() => document.activeElement && document.activeElement.dataset.k === 'qty'), '6. the Ordered box keeps the focus');
    await q.fill('9'); await page.waitForTimeout(150);
    ok(/2 short/.test(await row.innerText()), '6. and again on the next key ("2 short")');
    const tb = row.locator('input.rcvtitle'); await tb.fill('Moss Book'); await tb.press('Tab'); await page.locator('main h2').first().click(); await page.waitForTimeout(400);
    ok((await ship('p2c')).lines[0].t === 'Moss Book', '7. the typed title is saved on the line');
    ok((await ship('p2d')).lines[0].t === 'Moss Book', '7. and on the next delivery with that ISBN');
    ok(await page.evaluate(() => SSApp.scanner.typedTitle('9780000000097')) === 'Moss Book', '7. the scanner knows it by ISBN now');
    await shot('receive-p2-5-receiving');
    // 9. phone: every column on the screen
    const fit = await page.evaluate(() => { const d = document.querySelector('main input[data-k="bad"]').getBoundingClientRect(), c = document.querySelector('main input[data-k="cost"]').getBoundingClientRect();
      return { sw: document.scrollingElement.scrollWidth, d: d.right, c: c.right, w: innerWidth }; });
    ok(fit.sw <= fit.w && fit.d <= fit.w && fit.c <= fit.w, '9. receiving table fits 390 px with Damaged and Cost on screen (' + JSON.stringify(fit) + ')');
  });

  // ---------- 8. one claim card per claim, photos only on damaged lines ----------
  await step('8', async () => {
    await go('#/damage/p2e', 'manager');
    const sw0 = await page.evaluate(() => document.scrollingElement.scrollWidth);
    ok(sw0 <= 390, '9. the claim page fits 390 px (' + sw0 + ')');
    await page.locator('main .shipclaim button', { hasText: 'I sent it' }).click(); await page.waitForTimeout(600);
    const cards = page.locator('main .sentclaim');
    ok(await cards.count() === 1, '8. one card for the claim sent (' + await cards.count() + ')');
    const t = (await cards.first().innerText()).replace(/\s+/g, ' ');
    ok(/2 × Owl Book/.test(t) && /2 × Fox Book/.test(t) && /1 × Elk Book/.test(t), '8. its lines are inside (' + t + ')');
    ok((t.match(/Photos:/g) || []).length === 1, '8. photos asked only for the damaged line');
    ok(await page.locator('main .card h2', { hasText: /× (Owl|Fox) Book/ }).count() === 0, '8. no card per line');
    const sw = await page.evaluate(() => document.scrollingElement.scrollWidth);
    ok(sw <= 390, '9. still fits after sending (' + sw + ')');
    await shot('receive-p2-8-claim');
    await cards.first().locator('select').first().selectOption('credited'); await page.waitForTimeout(300);
    await page.locator('main form.crask button', { hasText: 'Save the credit' }).click(); await page.waitForTimeout(500); // fixp18: the amount is asked first
    const x = await ship('p2e'), owl = x.claims.find(c => c.line === 'e1');
    ok(owl && owl.outcome && owl.outcome.k === 'credited' && x.claims.filter(c => c.outcome).length === 1, '8. one line\'s answer can differ from the rest');
    await page.locator('main .sentclaim button', { hasText: 'Vendor said no' }).click(); await page.waitForTimeout(500);
    const y = await ship('p2e');
    ok(y.claims.every(c => c.outcome) && y.claims.find(c => c.line === 'e1').outcome.k === 'credited', '8. the claim\'s answer fills the rest, the line answered keeps its own');
  });

  // ---------- 10. Stock tile after a check-in ----------
  await step('10', async () => {
    await page.evaluate(() => { SSApp.state().register = { kind: 'shopify' }; SSApp.save(true); });
    await go('#/stock', 'manager');
    const t = (await page.locator('main .headline').first().innerText()).replace(/\s+/g, ' ');
    ok(/\d+ books checked in today/.test(t) && /Counts live in Shopify/.test(t) && !/items in the app yet/.test(t), '10. "N books checked in today · Counts live in Shopify" (' + t + ')');
  });

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
