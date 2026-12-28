// Round 39 (Dec 19, zv187, zv189, zv185; council r81): titles keep "The Book"; a hold reads "for Theo" as the name.

// Run: node tests/holdname39-test.js [screenshot folder]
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
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.route = () => { document.querySelector('main').replaceChildren(SSApp.quickJot()); }; SSApp.route(); });
  await page.waitForTimeout(300);
  const box = () => page.locator('input[aria-label="A customer wants"]').first();
  const first = () => page.evaluate(() => (SSApp.state().wants.list || [])[0] || {});
  const type = async t => { await box().fill(t); await box().press('Enter'); await page.waitForTimeout(500); };
  await type('Lady wants The Book of Hope by Hiwot, paperback, will call back');
  let w = await first();
  ok(/^The Book of Hope by Hiwot/.test(w.text) && w.name === 'Lady', 'a title starting "The Book" keeps it: ' + w.text);
  await page.evaluate(() => SSApp.route());
  await type('A Gift for Mom');
  w = await first();
  ok(/^A Gift for Mom/.test(w.text) && !w.name, 'outside a hold, "A Gift for Mom" stays the title: ' + JSON.stringify([w.text, w.name]));
  await page.evaluate(() => SSApp.route());
  await type('hold Spy x Family 12 for Theo til Saturday');
  ok((await page.inputValue('input[aria-label="Hold for (name)"]')) === 'Theo', 'the hold reads "for Theo" as the name');
  await page.fill('input[aria-label="Their phone or email"]', '715-555-0123');
  await page.locator('main button:visible', { hasText: /^Save as a hold$/ }).click(); await page.waitForTimeout(500);
  w = await first();
  ok(w.hold && w.name === 'Theo' && !/for Theo/.test(w.text) && /Spy x Family 12/.test(w.text), 'saved: name Theo, title without "for Theo": ' + JSON.stringify([w.text, w.name]));
  await page.evaluate(() => SSApp.route());
  await type('hold Fourth Wing till Monday for Bo');
  ok((await page.inputValue('input[aria-label="Hold for (name)"]')) === 'Bo', '"…till Monday for Bo" reads Bo');
  await page.fill('input[aria-label="Hold for (name)"]', 'Bo Lee'); await page.fill('input[aria-label="Their phone or email"]', '715-555-0124');
  await page.locator('main button:visible', { hasText: /^Save as a hold$/ }).click(); await page.waitForTimeout(500);
  w = await first();
  ok(w.name === 'Bo Lee' && /for Bo/.test(w.text), 'a name changed in the box leaves the typed words alone (council r81): ' + w.text);
  await page.evaluate(() => SSApp.route());
  await type('hold the book for Book Club til Friday');
  ok((await page.inputValue('input[aria-label="Hold for (name)"]')) === '', '"for Book Club" is not taken as a name');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
