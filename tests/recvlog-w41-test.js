// Run: node tests/recvlog-w41-test.js [screenshot folder]
// fixw41 (security read v428): Received or Damaged changed on a shipment AFTER check-in keeps a record on the shipment
// (x.fixLog: who with person id, when, which line, old and new, the claim date it moved). The manager gets "Saved. The
// owner sees this change." with Undo (Undo is logged too); the owner sees it on the shipment and in Changes. Owner only.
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
  const ready = async () => {
    await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
    await page.evaluate(() => SSShifts.ensure());
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await ready();
  await page.evaluate(() => { const S = SSApp.state(); if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    S.receiving = [{ id: 'w41s', site: S.site, ven: 'Ingram', ref: 'PO-77', eta: '', at: '2026-12-30', status: 'done', doneAt: '2026-12-30T17:00:00.000Z', doneBy: 'Owner',
      lines: [{ id: 'la', code: '9780000000011', t: 'Lake Book', qty: 5, got: 5, bad: 0, cost: 9 }, { id: 'lb', code: '9780000000028', t: 'Hill Book', qty: 2, got: 2, bad: 0, cost: 8 }], charges: [], by: 'Owner' }];
    SSApp.save(true); });
  const box = (k, lid) => page.locator('main input[data-k="' + k + '"][data-lid="' + lid + '"]');
  const ship = () => page.evaluate(() => JSON.parse(JSON.stringify(SSApp.state().receiving.find(x => x.id === 'w41s'))));
  const toastText = () => page.evaluate(() => [...document.querySelectorAll('#toasttray .toast')].map(t => t.textContent).join(' | '));

  // ---------- 1. a manager's fix keeps a record, typing is one record ----------
  await step('1', async () => {
    await go('#/shipment/w41s', 'manager');
    const bad = box('bad', 'la');
    await bad.click(); await bad.press('Control+a'); await page.keyboard.type('1'); await page.keyboard.press('Backspace'); await page.keyboard.type('2'); // keys, one round of typing
    await page.locator('main h2').first().click(); await page.waitForTimeout(400);
    const x = await ship(), L = x.fixLog || [];
    ok(L.length === 1, '1. one record for one round of typing (' + L.length + ')');
    const e = L[0] || {};
    ok(e.k === 'bad' && e.from === 0 && e.to === 2 && e.line === 'la' && e.t === 'Lake Book' && !!e.by && /T/.test(e.at) && 'byId' in e,
      '1. who, when, which line, old 0 and new 2 (' + JSON.stringify(e) + ')');
    ok(e.claimFrom === null && !!e.claimTo && e.claimTo === x.claimBy, '1. the claim date it caused is kept (' + e.claimFrom + ' -> ' + e.claimTo + ')');
    const t = await toastText();
    ok(/Saved\. The owner sees this change\./.test(t) && /Undo/.test(t), '1. manager toast "Saved. The owner sees this change." with Undo (' + t + ')');
    ok(!(await page.locator('main .rcvlog').count()), '1. the manager does not see the change list');
    await shot('recvlog-w41-manager');
    // typed back to the same number: no record
    const got = box('got', 'lb');
    await got.click(); await got.press('Control+a'); await page.keyboard.type('3'); await page.keyboard.press('Backspace'); await page.keyboard.type('2'); await page.locator('main h2').first().click(); await page.waitForTimeout(400);
    ok(((await ship()).fixLog || []).length === 1, '1. typed back to what it was: no extra record');
  });

  // ---------- 2. Undo puts it back and is logged ----------
  await step('2', async () => {
    await page.locator('#toasttray .toast button', { hasText: 'Undo' }).first().click(); await page.waitForTimeout(600);
    const x = await ship(), L = x.fixLog || [], u = L[1] || {};
    ok(x.lines[0].bad === 0 && !x.claimBy, '2. Undo puts Damaged back to 0 and the claim date goes (' + x.lines[0].bad + ', ' + x.claimBy + ')');
    ok(L.length === 2 && u.undo === L[0].id && u.from === 2 && u.to === 0 && u.k === 'bad' && u.claimTo === null, '2. Undo is logged as its own record (' + JSON.stringify(u) + ')');
  });

  // ---------- 3. the owner sees it on the shipment and in Changes ----------
  await step('3', async () => {
    await go('#/shipment/w41s', 'owner');
    const t = (await page.locator('main .rcvlog').innerText().catch(() => '')).replace(/\s+/g, ' ');
    ok(/Changed after check-in:/.test(t) && /Damaged 0 → 2 for Lake Book \(claim date now [^)]+\) by .+, Dec 31, 3:10 PM/.test(t) && /Undo: Damaged 2 → 0 for Lake Book/.test(t),
      '3. owner sees "Changed after check-in: Damaged 0 → 2 … by …, Dec 31, 3:10 PM" and the Undo (' + t + ')');
    await shot('recvlog-w41-owner');
    ok(!(await page.locator('main .rcvlog button, main .rcvlog input').count()), '3. the records have nothing to edit or remove');
    await go('#/changes', 'owner');
    const ch = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    ok(/Changed shipment Ingram PO-77 after check-in: Damaged 0 → 2 for Lake Book/.test(ch), '3. owner Changes list has the line');
    await go('#/changes', 'manager');
    const cm = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    ok(!/Changed shipment Ingram/.test(cm), '3. a manager\'s Changes list does not show it (owner only)');
  });

  // ---------- 4. the owner's own fix: own wording, still logged ----------
  await step('4', async () => {
    await go('#/shipment/w41s', 'owner');
    const got = box('got', 'lb'); await got.click(); await got.fill('1'); await page.locator('main h2').first().click(); await page.waitForTimeout(400);
    const L = (await ship()).fixLog || [], e = L[L.length - 1] || {};
    ok(L.length === 3 && e.k === 'got' && e.from === 2 && e.to === 1 && e.line === 'lb', '4. owner change logged (' + JSON.stringify(e) + ')');
    ok(/Saved\. It shows on the shipment as changed after check-in\./.test(await toastText()), '4. owner toast says where it shows');
  });

  // ---------- 5. a count changed at the front desk on a checked-in shipment is logged too ----------
  await step('5', async () => {
    await go('#/checkin/w41s', 'staff');
    const n0 = ((await ship()).fixLog || []).length;
    const btn = page.locator('main button.cibad').first();
    if (await btn.count()) {
      await btn.click(); await page.waitForTimeout(400);
      const L = (await ship()).fixLog || [], e = L[L.length - 1] || {};
      ok(L.length === n0 + 1 && e.k === 'bad' && e.from === 0 && e.to === 1 && e.line === 'la', '5. front desk "Mark 1 damaged" on a checked-in shipment is logged (' + JSON.stringify(e) + ')');
      ok(/The owner sees this change/.test(await toastText()), '5. front desk toast says the owner sees it');
      await page.locator('#toasttray .toast button', { hasText: 'Undo' }).first().click(); await page.waitForTimeout(500);
      const x = await ship();
      ok(x.lines[0].bad === 0 && x.fixLog.length === n0 + 2 && x.fixLog[n0 + 1].undo === e.id, '5. front desk Undo puts it back and is logged');
    } else ok(true, '5. front desk shows no count buttons on a checked-in shipment (nothing to log)');
  });

  // ---------- 6. before check-in nothing is logged ----------
  await step('6', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.receiving.push({ id: 'w41o', site: S.site, ven: 'Faire', ref: '', eta: '', at: '2026-12-31', status: 'arrived', lines: [{ id: 'lc', code: '9780000000035', t: 'Sea Book', qty: 3, got: 0, bad: 0 }], charges: [], by: 'Owner' }); SSApp.save(true); });
    await go('#/shipment/w41o', 'manager');
    const got = box('got', 'lc'); await got.click(); await got.fill('3'); await page.locator('main h2').first().click(); await page.waitForTimeout(400);
    const x = await page.evaluate(() => SSApp.state().receiving.find(x => x.id === 'w41o'));
    ok(x.lines[0].got === 3 && !(x.fixLog || []).length, '6. counting before check-in is not logged');
  });

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
