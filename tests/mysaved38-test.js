// Round 38 (Dec 19, zv179, zv185, zv186; council r80): "Saved by you today" is one tap from Home and from the save message.

// Run: node tests/mysaved38-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; (SSApp.state().wants || { list: [] }).list = ((SSApp.state().wants || {}).list || []).filter(w => w.by !== SSApp.me()); SSApp.save(true); window.__route = SSApp.route; SSApp.route = () => { document.querySelector('main').replaceChildren(SSApp.quickJot()); }; SSApp.route(); });
  await page.waitForTimeout(300);
  ok(/📝 Saved by you today \(0\)/.test(await page.locator('main').innerText()), 'the Home box shows where saves go, even before the first one');
  const box = page.locator('input[aria-label="A customer wants"]').first();
  await box.fill('does anyone have the new Wimpy Kid'); await box.press('Enter'); await page.waitForTimeout(400);
  const nb = page.locator('main button:visible', { hasText: 'No, save it as a note' }); if (await nb.count()) { await nb.first().click(); await page.waitForTimeout(400); }
  ok(/📝 Saved by you today \(1\)/.test(await page.locator('main').innerText()), 'after a save the count is 1');
  const link = page.locator('.toast a.mysavedlink');
  ok(await link.count() === 1 && await page.locator('.toast button', { hasText: 'Undo' }).count() >= 1, 'the save message links to "Saved by you today", beside Undo');
  await page.evaluate(() => { SSApp.route = window.__route; });
  await link.click(); await page.waitForTimeout(900);
  ok(await page.evaluate(() => location.hash) === '#/jot/mine', 'the link opens the list');
  const ms = page.locator('main .mysaved');
  ok(await ms.count() === 1 && /Wimpy Kid/.test(await ms.innerText()) && /on the owner's list to sort \(you can still see it here\)/.test(await ms.innerText()), 'the list shows the save and where it went');
  ok(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('mysaved')), 'and the list has the focus');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
