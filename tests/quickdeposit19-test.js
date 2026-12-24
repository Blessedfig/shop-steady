// Round 19 (Dec 19, zv109, council r26): money or a date typed in the Today box opens the order form instead of a plain note.
// Run: node tests/quickdeposit19-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; localStorage.removeItem('ss-wantdraft'); location.hash = '#/home'; SSApp.route(); if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(500);
  const box = page.locator('input[aria-label="A customer wants"]').first();
  ok(await box.count() === 1, 'the Today box is there');
  const n0 = await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length);
  await box.fill('Fourth Wing for Ann Berg 715-555-0177 paid $10 deposit, needed in 2 weeks'); await box.press('Enter'); await page.waitForTimeout(400);
  ok(/Looks like a deposit or a date/.test(await page.locator('main').innerText()), 'it asks first: order form or plain note');
  await page.locator('main button', { hasText: /^Finish on the order form$/ }).click(); await page.waitForTimeout(700);
  ok(/#\/wantbook/.test(await page.evaluate(() => location.hash)), 'it opens the order form');
  const t = await page.locator('main').innerText();
  ok(/Finish it here/.test(t), 'which says why');
  const vals = await page.evaluate(() => [...document.querySelectorAll('main input, main textarea')].map(i => i.value).join(' | '));
  ok(/Fourth Wing/.test(vals) && /715-555-0177/.test(vals), 'with what was typed carried over: ' + vals.slice(0, 160));
  ok(await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length) === n0, 'and no deposit-less note was saved');
  const dr = await page.evaluate(() => JSON.parse(localStorage.getItem('ss-wantdraft') || '{}'));
  ok(dr.paid === 10 && /^\d{4}-\d\d-\d\d$/.test(dr.needBy || ''), 'the $10 deposit and the date (in 2 weeks) are filled in to check: ' + dr.paid + ' ' + dr.needBy);
  await shot('quickdeposit19');
  await page.evaluate(() => { localStorage.removeItem('ss-wantdraft'); location.hash = '#/home'; }); await page.waitForTimeout(600);
  await page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(300);
  await page.locator('input[aria-label="A customer wants"]').first().fill('Iron Flame - Barb 715-555-0142'); await page.locator('input[aria-label="A customer wants"]').first().press('Enter'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length) === n0 + 1 && /#\/home/.test(await page.evaluate(() => location.hash)), 'a plain request still saves right on Today');
  // "Save as a plain note" still works, and says what it didn't keep
  await page.evaluate(() => { localStorage.removeItem('ss-wantdraft'); location.hash = '#/home'; }); await page.waitForTimeout(600);
  await page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(300);
  await page.locator('input[aria-label="A customer wants"]').first().fill('Paid in Full by Tony Brown - Cal 715-555-0199'); await page.locator('input[aria-label="A customer wants"]').first().press('Enter'); await page.waitForTimeout(300);
  await page.locator('main button', { hasText: /^Save as a plain note$/ }).click(); await page.waitForTimeout(400);
  ok(await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length) === n0 + 2, 'a title with "Paid" can still be saved as a plain note');
  // a refund typed in the box goes to the refund card (round 20, zv111)
  await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(600);
  await page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(300);
  await page.locator('input[aria-label="A customer wants"]').first().fill('customer wants refund 40 dollars has receipt'); await page.locator('input[aria-label="A customer wants"]').first().press('Enter'); await page.waitForTimeout(300);
  ok(/A refund or return\?/.test(await page.locator('main').innerText()), 'a refund typed in the box offers the refund card');
  await page.locator('main a', { hasText: 'Open the refund card' }).click(); await page.waitForTimeout(500);
  ok(/#\/away\/refund/.test(await page.evaluate(() => location.hash)) && await page.locator('.away-ans').count() === 1, 'which opens it');
  ok(await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length) === n0 + 2, 'and nothing was saved as a request');
  for (const t of ['The Return of the King for Lee 715-555-0122', 'Book Exchange guide, Sue 715-555-0133']) {
    await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(500);
    await page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(300);
    await page.locator('input[aria-label="A customer wants"]').first().fill(t); await page.locator('input[aria-label="A customer wants"]').first().press('Enter'); await page.waitForTimeout(300);
    ok(!/A refund or return\?/.test(await page.locator('main').innerText()), 'a title with "return"/"exchange" is not taken for a refund: ' + t);
  }
  await page.evaluate(() => { location.hash = '#/cwant'; }); await page.waitForTimeout(500);
  ok(await page.locator('main a[href="#/away/refund"]').count() === 1, 'Customer wants… has a refund or return tile');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
