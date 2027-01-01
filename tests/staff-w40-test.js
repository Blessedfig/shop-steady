// Run: node tests/staff-w40-test.js [screenshot folder]
// Dec 31 size playtests (r03, r05, r08, r10), front desk and stock round 40:
//   1. Stock > Receiving keeps Ordered, Received, Damaged and Cost after Check in and a reload, even when the shipment
//      is swapped under the screen (as a sync can); a manager can fix Received/Damaged after check-in (claim follows).
//      Receiving and Today's "Check in a delivery" say the same status line (no "3 of 0 received").
//   2. The owner's own returns rule (written with no area) leads the Return flow; "No cash refunds" never gets
//      "Full refund in cash" (it says to check the rule and ask the owner). The rule is filed under Returns.
//   3. A refund answer changed after Check (Gift card, then Card) goes with the send to the owner.
//   4. Card reader / no internet help says "text the owner" when nobody senior is on the clock, and where the paper goes.
//   5. No-receipt store credit: "Give them a gift card for $X (no money taken…) Put the item back in stock".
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
  await page.clock.install({ time: new Date('2026-12-31T11:00:00') });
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
  await page.evaluate(() => { const S = SSApp.state(); if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); S.receiving = []; S.shifts.punches[S.site] = []; SSApp.save(true); });

  // ---------- 1. receiving keeps every field ----------
  await step('1', async () => {
    await go('#/receiving', 'manager');
    await page.fill('main input[name=ven]', 'Ingram'); await page.fill('main input[name=ref]', 'PO-5521');
    await page.locator('main button', { hasText: /^Start$/ }).click(); await page.waitForTimeout(800);
    const sc = page.locator('main input[placeholder^="Scan or type"]'); await sc.fill('9780000000011'); await sc.press('Enter'); await page.waitForTimeout(400);
    const box = k => page.locator('main input[data-k="' + k + '"]').first();
    for (const [k, v] of [['qty', '10'], ['got', '8'], ['bad', '1'], ['cost', '12.50']]) {
      await box(k).click(); await box(k).press('Control+a'); await page.keyboard.type(v); await page.waitForTimeout(150);
      // a sync swaps in a fresh copy of the shipment while the next box is being typed
      if (k === 'qty') await page.evaluate(() => { const S = SSApp.state(); S.receiving = JSON.parse(JSON.stringify(S.receiving)); });
    }
    await page.locator('main button', { hasText: /^Check in shipment$/ }).click(); await page.waitForTimeout(800);
    await page.reload(); await ready();
    const got = await page.evaluate(() => { const x = SSApp.state().receiving[0]; return [x.status, x.lines.map(l => [l.qty, l.got, l.bad, l.cost]), !!x.claimBy]; });
    ok(JSON.stringify(got) === '["done",[[10,8,1,12.5]],true]', '1. after Check in + reload: Ordered 10, Received 8, Damaged 1, Cost 12.50, claim date (' + JSON.stringify(got) + ')');
    const id = await page.evaluate(() => SSApp.state().receiving[0].id);
    await go('#/shipment/' + id, 'manager');
    ok(await box('got').isEnabled() && await box('bad').isEnabled() && await box('qty').isDisabled(), '1. after check-in a manager can fix Received and Damaged (Ordered stays)');
    await box('got').fill('10'); await box('bad').fill('0'); await page.locator('main h2').first().click(); await page.waitForTimeout(600);
    const fix = await page.evaluate(() => { const x = SSApp.state().receiving[0]; return [x.lines[0].got, x.lines[0].bad, x.claimBy || null]; });
    ok(fix[0] === 10 && fix[1] === 0 && fix[2] === null, '1. the fix saves, and with nothing short or damaged the claim date goes (' + JSON.stringify(fix) + ')');
    await go('#/receiving', 'manager');
    const row = await page.locator('main .list a.item').first().innerText();
    ok(/Checked in · 10 of 10 counted/.test(row) && !/of 0/.test(row), '1. Receiving row: "Checked in · 10 of 10 counted" (' + row.replace(/\s+/g, ' ') + ')');
    // a box counted at the front desk, nothing ordered: both screens say the same
    await page.evaluate(() => { const S = SSApp.state(); S.receiving.unshift({ id: 'w40d', site: S.site, ven: 'Ingram', ref: '', eta: '', at: '2026-12-31', status: 'arrived', surprise: true, desk: { at: new Date().toISOString(), by: 'Max Ruiz' },
      lines: [{ id: 'l1', code: '978111', t: 'A', qty: 0, got: 2, bad: 0 }, { id: 'l2', code: '978222', t: 'B', qty: 0, got: 1, bad: 0 }], charges: [], by: 'Max Ruiz' }); SSApp.save(true); });
    await go('#/receiving', 'manager');
    const r1 = (await page.locator('main .list a.item', { hasText: 'Ingram' }).first().innerText()).replace(/\s+/g, ' ');
    await go('#/checkin', 'manager');
    const r2 = (await page.locator('main a.item', { hasText: 'Ingram' }).first().innerText()).replace(/\s+/g, ' ');
    const want = 'Counted at the front desk by Max Ruiz, ready to finish · 3 items counted'; // fixp2: a manager reads "ready to finish"
    ok(r1.includes(want) && r2.includes(want) && !/of 0/.test(r1), '1. Receiving and Check in a delivery agree (' + r1 + ' | ' + r2 + ')');
    await shot('staff-w40-receiving');
  });

  // ---------- 2. the owner's returns rule leads ----------
  await step('2', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.handbook = S.handbook || {}; const hb = (S.handbook[S.site] = S.handbook[S.site] || {}); hb.rules = (hb.rules || []).filter(r => r.sid !== 'returns'); hb.awayLog = []; SSApp.save(true); });
    await go('#/rules', 'owner');
    await page.locator('main details.ownrule textarea[name="rule"]').fill('Anything tagged Vintage is final sale. No cash refunds, store credit or card only.');
    // pass 7/8: the form now has a Save rule under the box and one in the why fold; use the first
    await page.locator('main details.ownrule button', { hasText: 'Save rule' }).first().click(); await page.waitForTimeout(600);
    const area = await page.evaluate(() => { const S = SSApp.state(); const r = S.handbook[S.site].rules.slice(-1)[0]; return r.area; });
    ok(area === 'Returns', '2. a new rule about returns with no area is filed under Returns (' + area + ')');
    await page.evaluate(() => { const S = SSApp.state(); const r = S.handbook[S.site].rules.slice(-1)[0]; r.area = ''; SSApp.save(true); }); // an old rule saved before this round
    await go('#/rules', 'owner');
    const grp = await page.evaluate(() => [...document.querySelectorAll('main .rulegrp')].map(g => g.querySelector('h2').textContent + ':' + (/Vintage/.test(g.textContent) ? 'Y' : 'n')).join(','));
    ok(/Returns:Y/.test(grp), '2. an old rule with no area shows under Returns (' + grp + ')');
    await go('#/away/refund', 'staff');
    await page.evaluate(() => document.querySelectorAll('main details.retrulefold').forEach(d => { d.open = true; })); // fixp4: folded on a phone
    const top = await page.locator('main .away .card.soft p.small').first().innerText();
    ok(/^Your store's rule: Anything tagged Vintage/.test(top), '2. the Return flow shows the owner\'s rule first (' + top.slice(0, 80) + ')');
    const seg = q => page.locator('main .seg[aria-label="' + q + '"] button');
    const pick = async (q, a) => { await seg(q).filter({ hasText: a }).first().click(); await page.waitForTimeout(150); };
    await pick('Is it something your rule says can\'t be returned?', 'No');
    await pick('Did they buy it here?', 'Yes'); await pick('How is it?', 'Like new'); await pick('When did they buy it?', 'In the last');
    await pick('Proof they bought it here?', 'Receipt'); await pick('How did they pay?', 'Cash');
    const t = await page.locator('main .away').innerText();
    ok(!/Full refund,? in cash/i.test(t) && /Check your store's rule above: it says no cash refunds/.test(t) && await page.locator('main .away a[href="#/needowner"]').count() > 0,
      '2. no "Full refund in cash": it says to check the rule, with I need the owner');
    ok(await seg('How is it?').filter({ hasText: 'Looks read or used' }).count() === 1, '2. bookstore keeps "Looks read or used"');
    await shot('staff-w40-returnrule');
    await pick('How did they pay?', 'Card');
    ok(/Full refund to their card/.test(await page.locator('main .away').innerText()), '2. paid by card: the full refund to the card still shows');
    await page.evaluate(() => { const S = SSApp.state(); S.handbook[S.site].rules = S.handbook[S.site].rules.filter(r => !/Vintage/.test(r.rule)); Object.keys(localStorage).filter(k => k.startsWith('ss-ret')).forEach(k => localStorage.removeItem(k)); SSApp.save(true); });
  });

  // ---------- 3. a changed answer goes with the send ----------
  await step('3', async () => {
    await go('#/away/refund', 'staff');
    const seg = q => page.locator('main .seg[aria-label="' + q + '"] button');
    const pick = async (q, a) => { await seg(q).filter({ hasText: a }).first().click(); await page.waitForTimeout(150); };
    await pick('Did they buy it here?', 'Yes'); await pick('How is it?', 'Like new'); await pick('When did they buy it?', 'In the last');
    await pick('Proof they bought it here?', 'Receipt'); await pick('How did they pay?', 'Gift card');
    await page.locator('main input[aria-label="Amount in dollars"]').fill('80'); await page.waitForTimeout(150);
    await page.locator('main button', { hasText: /^Check my limit$/ }).click(); await page.waitForTimeout(500);
    await pick('How did they pay?', 'Card'); await page.waitForTimeout(200);
    await page.locator('main button.sendown').click(); await page.waitForTimeout(500);
    const sent = await page.evaluate(() => { const S = SSApp.state(), e = S.handbook[S.site].awayLog.find(x => x.sit === 'refund' && x.sent); const a = SSApp.knowMine().slice(-1)[0] || SSApp.knowMine()[0];
      return { paid: e && e.paid, ans: e && e.ans, q: (SSApp.knowMine().find(k => /Refund/i.test(k.q)) || {}).q || '' }; });
    ok(sent.paid === 'card' && /paid by card/.test(sent.ans) && !/gift card/i.test(sent.q) && /paid by card/.test(sent.q), '3. the owner gets the answer at send time: paid by card, no "gift card" (' + sent.q.slice(0, 160) + ')');
    await page.evaluate(() => { Object.keys(localStorage).filter(k => k.startsWith('ss-ret')).forEach(k => localStorage.removeItem(k)); });
  });

  // ---------- 4 + 5. card reader help, gift card wording ----------
  await step('4', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });
    await go('#/ringup/stuck', 'staff');
    const t = await page.locator('main .ringstuck').innerText();
    ok(!/tell a shift lead/.test(t) && /internet is down\?\s+Write the sale on paper[\s\S]*Then text the owner\./.test(t), '4. nobody senior on the clock: "text the owner", not "tell a shift lead"');
    ok(/Wrote a sale on paper\? Keep the paper in the drawer/.test(t) && await page.locator('main .ringstuck .paperwhere a[href="#/till/out"]').count() === 1, '4. where the paper goes, with the count-out link');
    await page.evaluate(() => { const S = SSApp.state(), L = S.shifts.team[S.site].find(p => !p.left && (p.tier === 'manager' || p.tier === 'lead'));
      S.shifts.punches[S.site] = [{ id: 'w40p', pid: L.id, who: L.n, in: new Date(Date.now() - 36e5).toISOString(), out: null, brk: 0 }]; SSApp.save(true); });
    await go('#/ringup/stuck', 'staff');
    const t2 = await page.locator('main .ringstuck').innerText();
    ok(/internet is down\?\s+Write the sale on paper[\s\S]*Then tell [A-Z][a-z]+\./.test(t2) && !/text the owner\. Shopify/.test(t2), '4. a lead on the clock: "tell <name>"');
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });
  });
  await step('5', async () => {
    await go('#/away/refund', 'staff');
    const seg = q => page.locator('main .seg[aria-label="' + q + '"] button');
    const pick = async (q, a) => { await seg(q).filter({ hasText: a }).first().click(); await page.waitForTimeout(150); };
    await page.locator('main input[aria-label="Amount in dollars"]').fill('18'); await page.waitForTimeout(150);
    await pick('Did they buy it here?', 'Yes'); await pick('How is it?', 'Looks read'); await pick('When did they buy it?', 'Longer ago');
    await pick('Proof they bought it here?', 'No receipt');
    const t = (await page.locator('main .away .regsteps').first().textContent()).replace(/\s+/g, ' ');
    // fixw42 (b02): with no receipt the box is the sticker price, so the gift card adds the store's sales tax
    const want = await page.evaluate(() => { const r = +SSApp.salesTax() || 0; return '$' + (Math.round(18 * (100 + r)) / 100).toFixed(2); });
    // fixp4 (p10): with the app's gift card list on, the credit is made in the app, never also a gift card on the register
    if (await page.evaluate(() => SSApp.viewOn('gift'))) ok(!/gift card for/i.test(t) && /Put the item back in stock/.test(t) && /not as a gift card on the register/.test(t), '5. app store credit: "Put the item back in stock", no gift card on the register (' + t.slice(150, 400) + ')');
    else ok(!/Sell them a gift card/.test(t) && t.includes('Give them a gift card for ' + want + ' (no money taken: it is their store credit). Put the item back in stock'), '5. "Give them a gift card for ' + want + ' (no money taken…). Put the item back in stock" (' + t.slice(150, 400) + ')');
  });

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
