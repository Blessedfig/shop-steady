// Round 27 (Dec 19, zv140, council r54): a Today-box save can be taken back right away with Undo.
// Run: node tests/jotundo27-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/home'; SSApp.route(); }); await page.waitForTimeout(500);
  await page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(300);
  const n0 = await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length);
  const box = page.locator('input[aria-label="A customer wants"]').first();
  await box.fill('customer says shorted 20 yesterday'); await box.press('Enter'); await page.waitForTimeout(400);
  // whatever path it took, a save shows an Undo button
  if ((await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length)) === n0) {
    const plain = page.locator('main button:visible', { hasText: /note|Save it as a note|No, it's/i }).first();
    if (await plain.count()) { await plain.click(); await page.waitForTimeout(400); }
  }
  const n1 = await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length);
  ok(n1 === n0 + 1, 'saved one entry');
  const undo = page.locator('.toast button', { hasText: 'Undo' }).last();
  ok(await undo.count() === 1, 'the save message has an Undo button');
  await undo.click(); await page.waitForTimeout(300);
  ok((await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length)) === n0, 'Undo takes it back: nothing saved');
  ok(/Taken back: nothing was saved/.test(await page.locator('body').innerText()), 'and says so');
  // later: the More room page lists what I saved today, with Remove and Put it back
  await page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(300);
  await box.fill('likes cozy mysteries'); await box.press('Enter'); await page.waitForTimeout(400);
  const plain2 = page.locator('main button:visible', { hasText: /note|No, it's/i }).first(); if (await plain2.count()) { await plain2.click(); await page.waitForTimeout(400); }
  await page.evaluate(() => { document.querySelectorAll('.toast').forEach(t => t.remove()); location.hash = '#/jot'; SSApp.route(); }); await page.waitForTimeout(500);
  const card = page.locator('main .mysaved');
  ok(/Saved by you today \(1\)/.test(await card.innerText()) && /likes cozy mysteries/.test(await card.innerText()), 'More room lists what I saved today');
  await card.locator('button', { hasText: 'Remove' }).click(); await page.waitForTimeout(300);
  ok((await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length)) === n0, 'Remove takes it off the owner\'s list');
  await page.locator('.toast button', { hasText: 'Put it back' }).click(); await page.waitForTimeout(300);
  ok((await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length)) === n0 + 1, 'Put it back restores it');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
