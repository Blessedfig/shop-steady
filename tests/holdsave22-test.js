// Round 22 (Dec 19, zv120, council r34): holds are not orders; the deposit is the one next to the word; dates like
// "Dec 28" and "next Thursday" are read; the store-policies job has a way through. Run: node tests/holdsave22-test.js [shots]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { errs.push('browser dialog: ' + d.message()); d.dismiss(); });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'staff'; }); await page.waitForTimeout(200);
  const of = t => page.evaluate(t => SSApp.orderFrom(t), t);
  let o = await of('Customer wants the boxed set, 32 dollars, gave a 10 dollar deposit');
  ok(o.paid === 10, 'the deposit is the amount next to "deposit", not the price: ' + o.paid);
  o = await of('Wings of Fire 5, $8.99, paid $5');
  ok(o.paid === 5, '"paid $5" with a price typed too: ' + o.paid);
  o = await of('Dune, paid $12');
  ok(o.paid === 12, 'a lone amount with "paid" still counts');
  o = await of('Luis Ortega 555-0177 wants Wings of Fire by Dec 28');
  ok(/-12-28$/.test(o.needBy) && o.name === 'Luis Ortega' && o.contact === '555-0177' && !/Dec 28/.test(o.ask), 'name, local phone and "by Dec 28" are picked out: ' + JSON.stringify(o));
  o = await of('Iron Flame for Jo 715-555-0101, needs it next Thursday');
  ok(o.needBy && new Date(o.needBy + 'T12:00').getDay() === 4 && !/Thursday/.test(o.ask), '"next Thursday" is a Thursday and leaves the title: ' + JSON.stringify(o));
  // Today box: a hold
  await page.evaluate(() => { location.hash = '#/home'; SSApp.route(); if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(500);
  const n0 = await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length);
  const box = page.locator('input[aria-label="A customer wants"]').first();
  await box.fill('Hold the Harry Potter boxed set for Maria 715-555-0123 until payday, 10 dollar deposit'); await box.press('Enter'); await page.waitForTimeout(300);
  ok(/A hold\?/.test(await page.locator('main').innerText()), 'a hold in the Today box asks "A hold?"');
  await shot('holdsave22-ask');
  ok(await page.locator('input[aria-label="Hold until"]:visible').inputValue() !== '' && /No date typed: the store keeps holds up to 3 days/.test(await page.locator('main').innerText()) && await page.locator('input[aria-label="Deposit taken, in dollars"]:visible').inputValue() === '10', 'the hold shows the date (store limit) and the $10 it read, to check');
  await page.locator('main button:visible', { hasText: /^Save as a hold$/ }).click(); await page.waitForTimeout(400);
  const w = await page.evaluate(() => SSApp.state().wants.list[0]);
  ok(w.hold === true && /^\d{4}-\d\d-\d\d$/.test(w.holdUntil || '') && w.paid === 10 && w.name === 'Maria' && !w.needBy, 'saved as a hold, not an order: until ' + w.holdUntil + ', $' + w.paid + ', ' + w.name);
  ok(await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length) === n0 + 1, 'one entry saved');
  // "No, it's an order or a note" goes on to the usual path
  await page.evaluate(() => { location.hash = '#/home'; SSApp.route(); if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(500);
  await page.locator('input[aria-label="A customer wants"]').first().fill('Hold Me Closer by Ann - Bea 715-555-0109'); await page.locator('input[aria-label="A customer wants"]').first().press('Enter'); await page.waitForTimeout(300);
  await page.locator('main button:visible', { hasText: /No, it's an order or a note/ }).click(); await page.waitForTimeout(400);
  const w2 = await page.evaluate(() => SSApp.state().wants.list[0]);
  ok(!w2.hold && /Hold Me Closer/.test(w2.text), 'a title with "Hold" can still be a plain request');
  // a hold past its date turns amber; a long hold says to ask
  await page.evaluate(() => { SSApp.state().wants.list.push({ id: 'oldhold', site: SSApp.state().site, at: '2026-01-01T10:00:00Z', text: 'Old held book', name: 'Pat', contact: '715-555-0100', status: 'new', hold: true, holdUntil: '2026-01-03' }); SSApp.save(); });
  await page.evaluate(() => { location.hash = '#/home'; SSApp.route(); if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(500);
  await page.locator('input[aria-label="A customer wants"]').first().fill('Put aside the Dune box for Sam 715-555-0111 until Jan 30'); await page.locator('input[aria-label="A customer wants"]').first().press('Enter'); await page.waitForTimeout(300);
  ok(/Read from what you typed: check the date/.test(await page.locator('main').innerText()), 'a typed date is shown to check');
  await page.locator('main button:visible', { hasText: /^Save as a hold$/ }).click(); await page.waitForTimeout(300);
  ok(/longer than the store's 3 days: ask for a deposit, or ask the owner/.test(await page.locator('body').innerText()), 'a hold past the store limit says to ask for a deposit or the owner');
  // Customer wants: tile, and the saved list says Hold
  await page.evaluate(() => { location.hash = '#/cwant'; }); await page.waitForTimeout(500);
  ok(await page.locator('main a[href="#/jot/hold"]').count() === 1, 'Customer wants has "Hold something we have"');
  const sr = await page.locator('[aria-label="Saved requests"]').innerText();
  ok(/Hold · on our shelf/.test(sr) && /Hold until/.test(sr), 'the saved list marks it as a hold with its date');
  ok(await page.locator('[aria-label="Saved requests"] .chip.amber', { hasText: 'Hold ran out' }).count() === 1, 'a hold past its date is amber: "Hold ran out"');
  await shot('holdsave22-list');
  await page.locator('main a[href="#/jot/hold"]').click(); await page.waitForTimeout(500);
  ok(/Hold something we have/.test(await page.locator('main').innerText()), 'the tile opens the note page in hold mode');
  await page.locator('[aria-label="What do they want"]').fill('Lonesome Dove, Friday');
  await page.locator('[aria-label="Customer name (optional)"]').fill('Gene Larsen');
  await page.locator('[aria-label="Phone or email (optional)"]').fill('715-555-0188');
  await page.locator('main button', { hasText: /^Save/ }).first().click(); await page.waitForTimeout(300);
  await page.locator('main button:visible', { hasText: /^Save as a hold$/ }).click(); await page.waitForTimeout(500);
  const w3 = await page.evaluate(() => SSApp.state().wants.list[0]);
  ok(w3.hold && w3.name === 'Gene Larsen' && w3.contact === '715-555-0188', 'hold mode saves a hold with name and phone');
  // Store policies job: the owner hasn't written it
  await page.evaluate(() => { location.hash = '#/course/policies'; }); await page.waitForTimeout(500);
  const ct = await page.locator('main').innerText();
  ok(!/was not found/.test(ct) && /hasn't written this one/.test(ct), 'Store policies is not a dead end for staff');
  await page.locator('main button', { hasText: 'I read the store rules' }).click(); await page.waitForTimeout(400);
  ok(await page.evaluate(() => { const d = (SSApp.state().training.done || {}).policies || {}; return Object.keys(d).length > 0; }), 'and "I read the store rules" counts for the job');
  ok(await page.evaluate(() => !!(SSApp.state().training.fallback || {}).policies), 'the stand-in pass is marked so it ends when the owner writes the course');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
