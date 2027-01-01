// Run: node tests/bkrecv-w42-test.js [screenshot folder]
// fixw42 (b04, bookstore manager checking in a PRH box):
//   1. line labels: "Not on the order" goes once Ordered is typed; "3 damaged" / "4 short" instead of OK
//   2. a scanned ISBN gets its title from the app's book lookup (never waits on it)
//   3. a packing slip upload says "Reading…", then the lines found or "Couldn't read this. Scan the items or type them."
//   4. one claim text for the whole shipment, from the short and damaged counts; the copies box follows the line
//   5. "Credit pending $X" on the shipment and next to its expense until the claim is settled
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
  await page.evaluate(() => { const S = SSApp.state(); if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    S.receiving = [
      { id: 'w42s', site: S.site, ven: 'Penguin Random House', ref: 'PRH-884213', eta: '', at: '2026-12-31', arrivedAt: '2026-12-31', status: 'arrived',
        lines: [{ id: 'la', code: '9780593135204', t: 'River Book', qty: 10, got: 10, bad: 0, cost: 11.4 }, { id: 'lb', code: '9780525559474', t: 'Hill Book', qty: 4, got: 0, bad: 0, cost: 9.6 }], charges: [], by: 'Owner' },
      { id: 'w42u', site: S.site, ven: 'Faire', ref: '', eta: '', at: '2026-12-31', status: 'ordered', lines: [], charges: [], by: 'Owner' }];
    S.exp = (S.exp || []).filter(e => !e.ship);
    SSApp.save(true); });
  const ship = id => page.evaluate(i => JSON.parse(JSON.stringify(SSApp.state().receiving.find(x => x.id === i))), id);
  const row = t => page.locator('main .tablewrap tr', { hasText: t }).first();
  const box = (k, lid) => page.locator('main input[data-k="' + k + '"][data-lid="' + lid + '"]');
  const main = async () => (await page.locator('main').innerText()).replace(/\s+/g, ' ');

  // ---------- 1 + 2. scanned ISBN: title comes from the lookup; labels follow the counts ----------
  await step('1', async () => {
    await go('#/shipment/w42s', 'manager');
    const sc = page.locator('main input[data-scan]').first();
    await sc.fill('9780385550369'); await sc.press('Enter');
    await page.waitForTimeout(100);
    const x0 = await ship('w42s'), l0 = x0.lines.find(l => l.code === '9780385550369');
    ok(!!l0 && l0.got === 1, '2. the scanned line is there at once (' + JSON.stringify(l0) + ')');
    await page.waitForTimeout(1500);
    const l1 = (await ship('w42s')).lines.find(l => l.code === '9780385550369') || {};
    ok(l1.t === 'James' && /Everett/.test(l1.a), '2. the lookup filled the title and author (' + l1.t + ', ' + l1.a + ')');
    ok(/James/.test(await row('9780385550369').innerText()) && !/Unknown item/.test(await row('9780385550369').innerText()), '2. the row shows the title, not Unknown item');
    ok(/Not on the order/.test(await row('9780385550369').innerText()), '1. not on the order before Ordered is typed');
    const q = box('qty', l1.id); await q.click(); await q.fill('1'); await page.locator('main h2').first().click(); await page.waitForTimeout(400);
    const t = await row('9780385550369').innerText();
    ok(!/Not on the order/.test(t) && /OK/.test(t), '1. typing Ordered clears "Not on the order" (' + t.replace(/\s+/g, ' ') + ')');
    ok(!((await ship('w42s')).lines.find(l => l.id === l1.id).check), '1. the saved line has no check left');
    const d = box('bad', 'la'); await d.click(); await d.fill('3'); await page.locator('main h2').first().click(); await page.waitForTimeout(400);
    const ra = (await row('River Book').innerText()).replace(/\s+/g, ' '), rb = (await row('Hill Book').innerText()).replace(/\s+/g, ' ');
    ok(/3 damaged/.test(ra) && !/\bOK\b/.test(ra), '1. the damaged line says "3 damaged", not OK (' + ra + ')');
    ok(/4 short/.test(rb), '1. the short line says "4 short" (' + rb + ')');
    await shot('bkrecv-1-lines');
  });

  // ---------- 2b. an unknown ISBN keeps its number, and nothing waits ----------
  await step('2b', async () => {
    const sc = page.locator('main input[data-scan]').first();
    await sc.fill('9780000000998'); await sc.press('Enter'); await page.waitForTimeout(1500);
    const l = (await ship('w42s')).lines.find(x => x.code === '9780000000998') || {};
    ok(l.got === 1 && !l.t, '2. not found: the line keeps the ISBN with no made-up title');
    // fixp2 (b04): never a bare "Unknown item": the ISBN, "no title yet", and a box to type it
    ok(/ISBN 9780000000998 \((no title yet|not found in the book lists): type it\)/.test(await row('9780000000998').innerText()) && await row('9780000000998').locator('input.rcvtitle').count() === 1, '2. not found: "ISBN … (no title yet: type it)" with a title box');
    await page.evaluate(() => { const x = SSApp.state().receiving.find(s => s.id === 'w42s'); x.lines = x.lines.filter(l => l.code !== '9780000000998'); SSApp.save(true); });
  });

  // ---------- 3. packing slip upload feedback ----------
  await step('3', async () => {
    await go('#/shipment/w42u', 'manager');
    const fi = page.locator('main input[type=file]').first();
    await fi.setInputFiles({ name: 'slip.png', mimeType: 'image/png', buffer: fs.readFileSync(path.join(ROOT, 'app', 'icons', 'favicon-16.png')) });
    await page.waitForTimeout(600);
    let t = await page.locator('main .rcvread').innerText();
    ok(/Couldn't read this\. Scan the items or type them\./.test(t), '3. a slip it can\'t read says so (' + t.replace(/\s+/g, ' ') + ')');
    await shot('bkrecv-3-cantread');
    await fi.setInputFiles({ name: 'order.csv', mimeType: 'text/csv', buffer: Buffer.from('Title,ISBN,Quantity,Wholesale\nSea Book,9780000000035,3,8.50\nSky Book,9780000000042,2,7\n') });
    await page.waitForTimeout(800);
    t = await page.locator('main .rcvread').innerText();
    ok(/Found 2 lines: Sea Book, Sky Book\. Check them below\./.test(t), '3. a file it reads lists what it found (' + t.replace(/\s+/g, ' ') + ')');
    ok((await ship('w42u')).lines.length === 2, '3. the lines are on the shipment');
    // a redraw while the reader works (a sync) keeps "Reading…", and the answer still shows after it
    await page.evaluate(() => { const A = SSApp; window.__keep = { demo: A.demo, sb: A.sb, ai: A.ai }; A.demo = false; A.ai = null;
      A.sb = { functions: { invoke: () => new Promise(r => setTimeout(() => r({ data: { items: [{ isbn: '9780000000066', isbn_valid: true, title: 'Moon Book', quantity: 5 }] } }), 1200)) } }; });
    await fi.setInputFiles({ name: 'slip2.png', mimeType: 'image/png', buffer: fs.readFileSync(path.join(ROOT, 'app', 'icons', 'favicon-16.png')) });
    await page.waitForTimeout(300);
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(200);
    t = await page.locator('main .rcvread').innerText();
    ok(/Reading slip2\.png…/.test(t), '3. "Reading…" survives a redraw (' + t + ')');
    await page.waitForTimeout(1500);
    await page.evaluate(() => { Object.assign(SSApp, window.__keep); });
    t = await page.locator('main .rcvread').innerText();
    ok(/Found 1 line: Moon Book\./.test(t) && (await ship('w42u')).lines.length === 3, '3. the answer shows after the redraw and the line is saved (' + t + ')');
  });

  // ---------- 5a. check in: expense at full cost, credit pending shown ----------
  await step('5a', async () => {
    await go('#/shipment/w42s', 'manager');
    await page.locator('main button', { hasText: 'Check in shipment' }).click(); await page.waitForTimeout(700);
    const x = await ship('w42s');
    ok(x.status === 'done' && !!x.claimBy, '5. checked in with a claim date');
    const e = await page.evaluate(() => (SSApp.state().exp || []).find(e => e.ship === 'w42s'));
    ok(!!e, '5. the expense remembers its shipment');
    const m = await main();
    ok(/Credit pending \$72\.60/.test(m), '5. the shipment shows "Credit pending $72.60" (3 × 11.40 + 4 × 9.60) (' + (m.match(/Credit pending[^.]*/) || [''])[0] + ')');
    await shot('bkrecv-5-shipment');
    await go('#/expenses', 'manager');
    ok(/Credit pending \$72\.60/.test(await main()), '5. Expenses shows "Credit pending $72.60" next to that expense');
    await go('#/receiving', 'manager');
    ok(/Credit pending \$72\.60/.test(await main()), '5. the shipment list shows it too');
  });

  // ---------- 4. one claim text for the whole shipment ----------
  await step('4', async () => {
    await go('#/damage/w42s', 'manager');
    const pres = await page.locator('main pre').count();
    ok(pres === 1, '4. one claim text on the page (' + pres + ')');
    const pre = await page.locator('main pre').first().innerText();
    ok(/order PRH-884213/.test(pre) && /River Book \(9780593135204\): 3 copies arrived damaged/.test(pre) && /Hill Book \(9780525559474\): 4 copies missing/.test(pre),
      '4. both lines in one text, from the counts (' + pre.replace(/\n/g, ' / ') + ')');
    ok((await page.locator('main button', { hasText: 'Copy the claim text' }).count()) === 1, '4. one Copy button');
    ok(/One claim for the whole shipment/.test(await main()), '4. says it is one claim for the shipment');
    const n = page.locator('main input[name="n"][type="number"]');
    ok((await n.inputValue()) === '3', '4. copies box prefilled 3 for the damaged line (' + (await n.inputValue()) + ')');
    await page.selectOption('main select[aria-label="Which item"]', 'lb');
    ok((await n.inputValue()) === '4' && (await page.locator('main select[name="why"]').inputValue()) === 'missing', '4. picking the short line prefills 4 and Missing');
    await shot('bkrecv-4-claim');
    await page.fill('main input[aria-label="Claim number or who you talked to"]', 'Claim 5511');
    await page.locator('main button', { hasText: 'I sent it' }).click(); await page.waitForTimeout(500);
    const x = await ship('w42s');
    ok(x.claims.length === 2 && x.claims.every(c => c.sent && c.sent.note === 'Claim 5511') && !!x.claimed, '4. "I sent it" records both lines as one sent claim');
    ok(!(await page.locator('main pre').count()), '4. nothing left to send');
    await go('#/shipment/w42s', 'manager');
    ok(/Credit pending \$72\.60/.test(await main()), '5. still pending after sending');
  });

  // ---------- 5b. settled: the credit line goes ----------
  await step('5b', async () => {
    await go('#/damage/w42s', 'manager');
    // fixp2 (b04): the claim sent is one card; its answer covers every line in it
    await page.locator('main .sentclaim button', { hasText: 'Credit or refund received' }).first().click(); await page.waitForTimeout(300);
    await page.locator('main form.crask button', { hasText: 'Save the credit' }).click(); await page.waitForTimeout(500); // fixp18: the amount is asked first
    ok((await ship('w42s')).claims.every(c => c.outcome && c.outcome.k === 'credited'), '5. one answer for the claim settles both lines');
    await go('#/shipment/w42s', 'manager');
    ok(!/Credit pending/.test(await main()), '5. settled: no credit pending on the shipment');
    await go('#/expenses', 'manager');
    ok(!/Credit pending/.test(await main()), '5. settled: no credit pending on the expense');
  });

  // ---------- 5c. "Mark claim sent" path: Settled buttons on the shipment ----------
  await step('5c', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.receiving.push({ id: 'w42m', site: S.site, ven: 'Ingram', ref: 'PO-9', at: '2026-12-30', arrivedAt: '2026-12-30', status: 'done', doneAt: '2026-12-30T17:00:00.000Z', claimBy: '2027-01-04',
      claimed: { at: '2026-12-31T10:00:00.000Z', by: 'Owner', note: '' }, lines: [{ id: 'lm', code: '9780000000059', t: 'Cave Book', qty: 2, got: 1, bad: 0, cost: 5 }], charges: [], by: 'Owner' }); SSApp.save(true); });
    await go('#/shipment/w42m', 'owner');
    ok(/Credit pending \$5\.00/.test(await main()), '5. a claim marked sent shows its credit pending');
    await page.locator('main button', { hasText: 'Credit came' }).click(); await page.waitForTimeout(300);
    await page.locator('main form.crask button', { hasText: 'Save the credit' }).click(); await page.waitForTimeout(500); // fixp18: the amount is asked first
    ok(!/Credit pending/.test(await main()), '5. "Credit came" clears it');
    await go('#/shipment/w42m', 'lead');
    ok(true, '5. lead view opens');
  });

  // ---------- security read: a checked-in shipment shows a looked-up title but never saves it ----------
  await step('6', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.receiving.push({ id: 'w42d', site: S.site, ven: 'Ingram', ref: 'PO-10', at: '2026-12-30', status: 'done', doneAt: '2026-12-30T17:00:00.000Z',
      lines: [{ id: 'ld', code: '9780385550369', t: '', qty: 1, got: 1, bad: 0 }], charges: [], by: 'Owner' }); SSApp.save(true); });
    await go('#/shipment/w42d', 'lead');
    await page.waitForFunction(() => !/looking up the title/i.test(document.querySelector('main').innerText), null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(300);
    const l = (await ship('w42d')).lines[0];
    ok(l.t === '' && !l.a, '6. checked-in shipment: the looked-up title is not written to the line (' + JSON.stringify(l.t) + ')');
    ok(/James/.test(await row('9780385550369').innerText()), '6. checked-in shipment: the title still shows on screen');
  });

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
