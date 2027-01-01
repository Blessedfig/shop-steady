// Run: node tests/holds-p1-test.js [screenshot folder]
// Holds you can trust in a rush (playtest p02, holiday rush; clock pinned to Thu Dec 31 2026):
//   A. "pick up Tuesday" and "pick up by Mon" are read as that day; the words leave the title ("Hold: Piranesi")
//   B. "Use the 3-day limit" stays the same size once tapped ("3-day limit used ✓"), so the buttons below stay put,
//      and the hold saves as a hold with the customer's words kept on it
//   C. the same title held for a second customer: warned before Save, saved only after "We have another copy"
//   D. Customer pickup: holds under "On hold behind the counter"; a request saved by mistake becomes a hold
//      ("Make this a hold"), and "Put that back" makes it a request again
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP (no Playwright)'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('dialog', d => { errs.push('browser dialog: ' + d.message()); d.dismiss(); });
  await page.clock.install({ time: new Date('2026-12-31T11:00:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const main = () => page.locator('main').innerText();
  const go = async hash => { await page.evaluate(hs => { location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(500); };
  const holds = () => page.evaluate(() => SSApp.state().wants.list.filter(x => x.hold && x.status === 'new'));

  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.state().wants = { list: [] }; SSApp.save(); }); await page.waitForTimeout(200);

  await step('A', async () => {
    const r = await page.evaluate(() => [SSApp.orderFrom('Hold: Wintering, pick up Tuesday'), SSApp.orderFrom('Hold: Piranesi, pick up by Mon')]
      .map(o => ({ ...o, title: SSApp.holdTitle(o.ask) })));
    ok(r[0].needBy === '2027-01-05' && r[0].daySaid === 'Tuesday' && r[0].title === 'Wintering', 'A. "pick up Tuesday" = Tue Jan 5, title "Wintering": ' + JSON.stringify(r[0]));
    ok(r[1].needBy === '2027-01-04' && r[1].title === 'Piranesi', 'A. "pick up by Mon" = Mon Jan 4, title "Piranesi" (not "Hold: Piranesi, pick up"): ' + JSON.stringify(r[1]));
    const t = await page.evaluate(() => SSApp.orderFrom('Dune, Tuesday Mooney Talks to Ghosts'));
    ok(!t.needBy, 'A. a day name in a title with no pick-up words is not a date');
  });

  await step('B', async () => {
    await go('#/jot/hold');
    await page.locator('[aria-label="What do they want"]').fill('Hold: The Night Circus, last copy, pick up by Mon');
    await page.locator('[aria-label="Customer name (optional)"]').fill('Dana Ortiz');
    await page.locator('[aria-label="Phone or email (optional)"]').fill('608-555-0142');
    await page.locator('main button:visible', { hasText: /^Save$/ }).first().click(); await page.waitForTimeout(300);
    ok(/Monday = Jan 4, past the 3-day limit/.test(await main()), 'B. the read day is named with its date and the limit: "Monday = Jan 4, past the 3-day limit"');
    const save = page.locator('main button:visible', { hasText: /^Save as a hold$/ });
    const no = page.locator('main button:visible', { hasText: /it's an order or a note/ });
    const before = [await save.boundingBox(), await no.boundingBox()];
    await shot('holds-p1-limit');
    await page.locator('main button.holdmax:visible').click(); await page.waitForTimeout(150);
    const after = [await save.boundingBox(), await no.boundingBox()];
    const mx = page.locator('main button.holdmax:visible');
    ok(await mx.count() === 1 && await mx.isDisabled() && /3-day limit used ✓/.test(await mx.innerText()), 'B. the limit button stays, used: "3-day limit used ✓"');
    ok(before.every((x, i) => x && after[i] && Math.abs(x.y - after[i].y) < 1 && Math.abs(x.x - after[i].x) < 1), 'B. Save as a hold and "No, it\'s an order" did not move: ' + JSON.stringify([before, after].map(p => p.map(x => x && Math.round(x.y)))));
    ok(await page.locator('input[aria-label="Hold until"]:visible').inputValue() === '2027-01-03', 'B. the date is the 3-day limit, Jan 3');
    await shot('holds-p1-used');
    await save.click(); await page.waitForTimeout(400);
    const h1 = await holds();
    ok(h1.length === 1 && h1[0].text === 'The Night Circus, last copy' && h1[0].holdUntil === '2027-01-03' && h1[0].name === 'Dana Ortiz', 'B. saved as a hold, not an order: ' + JSON.stringify(h1[0] || null));
    ok(h1[0] && /pick up by monday/i.test(h1[0].said || ''), 'B. the customer\'s words are kept on the hold: ' + (h1[0] && h1[0].said));
  });

  await step('C', async () => {
    await go('#/jot/hold');
    await page.locator('[aria-label="What do they want"]').fill('The Night Circus');
    await page.locator('[aria-label="Customer name (optional)"]').fill('Leo Park');
    await page.locator('[aria-label="Phone or email (optional)"]').fill('608-555-0199'); await page.waitForTimeout(400);
    ok(/Already held for Dana Ortiz until Jan 3.*Hold another copy only if we have one/.test(await main()), 'C. before Save, a line says it is already held for Dana until Jan 3');
    await page.locator('main button:visible', { hasText: /^Save$/ }).first().click(); await page.waitForTimeout(300);
    await page.locator('main button:visible', { hasText: /^Save as a hold$/ }).click(); await page.waitForTimeout(300);
    ok((await holds()).length === 1, 'C. Save as a hold asks first: nothing saved yet');
    const yes = page.locator('button', { hasText: 'We have another copy: hold it' });
    ok(await yes.count() === 1 && /Already held for Dana Ortiz until Jan 3/.test(await page.locator('body').innerText()), 'C. the ask names Dana and the date');
    await shot('holds-p1-dup');
    await yes.click(); await page.waitForTimeout(400);
    ok((await holds()).length === 2, 'C. "We have another copy" saves the second hold');
    const same = await page.evaluate(() => SSApp.heldElse({ text: 'The Night Circus', name: 'Dana Ortiz', contact: '608-555-0142' }).map(x => x.name));
    ok(same.length === 1 && same[0] === 'Leo Park', 'C. a customer\'s own hold is not "held for someone else"');
  });

  await step('D', async () => {
    await page.evaluate(() => { SSApp.state().wants.list.push({ id: 'req1', site: SSApp.state().site, at: new Date().toISOString(), by: SSApp.me(), text: 'Piranesi', name: 'Ann Lee', contact: '715-555-0101', status: 'new', needBy: '2027-01-04' }); SSApp.save(); });
    await go('#/pickup');
    const hc = page.locator('[aria-label="On hold behind the counter"]'), rc = page.locator('[aria-label="Saved requests, not ordered yet"]');
    ok(await hc.count() === 1 && /The Night Circus/.test(await hc.innerText()) && !/Piranesi/.test(await hc.innerText()), 'D. holds have their own heading on Customer pickup');
    ok(await rc.count() === 1 && /Piranesi/.test(await rc.innerText()) && !/Night Circus/.test(await rc.innerText()), 'D. the request stays under Saved requests (not ordered yet)');
    ok(/they said "pick up by monday"/i.test(await hc.innerText()), 'D. the hold row shows what the customer said');
    await rc.locator('button.mkholdbtn').click(); await page.waitForTimeout(200);
    ok(await rc.locator('input.mkhold').isChecked() && await rc.locator('input[aria-label="Hold until"]').inputValue() === '2027-01-04', 'D. "Make this a hold" opens with the box ticked and the needed-by day as the hold date');
    ok(/Past the store's 3-day limit/.test(await rc.innerText()), 'D. a date past the limit says so');
    await shot('holds-p1-make');
    await rc.locator('button', { hasText: 'Save changes' }).click(); await page.waitForTimeout(300);
    let x = await page.evaluate(() => SSApp.state().wants.list.find(y => y.id === 'req1'));
    ok(x.hold === true && x.holdUntil === '2027-01-04' && !x.needBy, 'D. it is now a hold until Jan 4: ' + JSON.stringify(x));
    ok(/Piranesi/.test(await page.locator('[aria-label="On hold behind the counter"]').innerText()), 'D. and is listed under On hold behind the counter');
    await page.locator('[aria-label="On hold behind the counter"] button', { hasText: 'Put that back' }).click(); await page.waitForTimeout(300);
    x = await page.evaluate(() => SSApp.state().wants.list.find(y => y.id === 'req1'));
    ok(!x.hold && x.needBy === '2027-01-04', 'D. "Put that back" makes it a request again: ' + JSON.stringify(x));
    await go('#/cwant');
    const sr = await page.locator('[aria-label="Saved requests"]').innerText();
    ok(/On hold behind the counter[\s\S]*Night Circus[\s\S]*Not ordered yet[\s\S]*Piranesi/.test(sr), 'D. Customer wants lists holds and requests under their own headings');
  });

  await step('E', async () => {
    await go('#/jot/mine'); await page.waitForTimeout(300);
    const fix = page.locator('main .mysaved li', { hasText: 'Piranesi' }).locator('button.minefix');
    if (await fix.count()) { await fix.click(); await page.waitForTimeout(200); }
    ok(await page.locator('main .mysaved input.mkhold').count() >= 1, 'E. Fix on "Saved by you today" offers Make this a hold');
  });

  ok(!errs.length, 'no page errors: ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
