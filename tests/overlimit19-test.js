// Round 19 (Dec 19, zv108 + zv110, council r24): an over-limit result stays on screen after a redraw, with a send box.
// Run: node tests/overlimit19-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/away/discount'; SSApp.route(); }); await page.waitForTimeout(500);
  const ans = page.locator('.away-ans');
  await ans.locator('input[aria-label="Discount in percent"]').fill('40');
  await ans.locator('button', { hasText: /^Check my limit$/ }).click(); await page.waitForTimeout(300);
  // anything that redraws the screen (a sync, a save elsewhere) used to wipe the result
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
  let t = await page.locator('.away-ans').innerText();
  ok(/over the .* limit: not given/i.test(t), 'after a redraw the over-limit result is still there');
  ok(await page.locator('.away-ans button', { hasText: /^Send to the owner \(needed today\)$/ }).count() === 1, 'the send button is still there');
  ok(await page.locator('.away-ans input[type=tel]').count() === 1, 'with a box for the customer\'s phone');
  await page.locator('.away-ans input[type=tel]').fill('715-555-0101');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
  ok(await page.locator('.away-ans input[type=tel]').inputValue() === '715-555-0101', 'a redraw keeps the typed phone number');
  // a sync that replaces the saved entries with fresh copies (round 20, zv111 + zv113: the phone was wiped)
  await page.evaluate(() => { const s = SSApp.state(), hb = s.handbook[s.site]; hb.awayLog = JSON.parse(JSON.stringify(hb.awayLog)); SSApp.route(); }); await page.waitForTimeout(400);
  ok(await page.locator('.away-ans input[type=tel]').inputValue() === '715-555-0101', 'a sync that replaces the entries keeps the typed phone too');
  ok(await page.locator('main button', { hasText: /Send to the owner/ }).count() === 1, 'only one Send to the owner button on screen');
  ok(await page.locator('main button', { hasText: /Undo/ }).count() === 1, 'only one Undo for it on screen');
  await page.locator('.away-ans button', { hasText: /^Send to the owner \(needed today\)$/ }).click(); await page.waitForTimeout(400);
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
  ok(/✓ Sent to the owner at \d/.test(await page.locator('.away-ans').innerText()), 'after sending (and a redraw) it says ✓ Sent to the owner at (time)');
  const e = await page.evaluate(() => { const s = SSApp.state(); return s.handbook[s.site].awayLog[0]; });
  ok(e && e.ok === false && e.sent && e.hasPh && !e.phone && (await page.evaluate(id => { const S = SSApp.state(); return ((((S.custmem || {})[S.site] || {}).gcc || {})[id] || {}).ph || ''; }, e && e.id)) === '715-555-0101', 'the entry keeps sent + phone (fixp12: the number in the private customer area)');
  const sec = await page.locator('main section[aria-label="What you asked or decided today"]').innerText();
  ok(/Waiting for the owner: .* · sent \d/.test(sec), 'What you asked or decided today: "Waiting for the owner: … · sent (time)" (w31: the status leads)');
  // refund over the limit: "check with the owner", not "I can do $X today"
  await page.evaluate(() => { location.hash = '#/away/refund'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.locator('.away-ans input[aria-label="Amount in dollars"]').fill('999');
  await page.evaluate(() => document.querySelectorAll('main .away-ans .seg[role=group]').forEach(g => { if (!g.querySelector('[aria-pressed=true]')) g.querySelector('button').click(); })); // w31: a refund's Check waits for the questions
  await page.locator('.away-ans button', { hasText: /^Check my limit$/ }).click(); await page.waitForTimeout(300);
  t = await page.locator('.away-ans').innerText();
  ok(/Let me check with the owner\. Can I take your number/.test(t) && !/I can do \$/.test(t), 'refund over the limit: check with the owner, take their number');
  await page.evaluate(() => { location.hash = '#/away/discount'; SSApp.route(); }); await page.waitForTimeout(400);
  const btn = page.locator('main section[aria-label="What you asked or decided today"] button', { hasText: /Send to the owner/ });
  ok(await btn.count() === 1, 'an unsent over-limit decision has "Send to the owner" in the list');
  await btn.click(); await page.waitForTimeout(500);
  ok(await page.locator('.away-ans button', { hasText: /^Send to the owner \(needed today\)$/ }).count() === 1, 'which opens it with the send box');
  const undoNames = await page.evaluate(() => [...document.querySelectorAll('main section[aria-label="What you asked or decided today"] button')].filter(b => /Undo/.test(b.textContent)).map(b => b.textContent.trim()));
  ok(undoNames.length && undoNames.every(n => n.length > 5), 'each Undo names what it undoes: ' + undoNames.join(' | '));
  await shot('overlimit19');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
