// Round 22 (Dec 19, zv120 keyboard only, council r36): a redraw keeps keyboard focus on the button pressed (or the one
// in its place); Escape closes the menu. Run: node tests/kbfocus22-test.js [shots]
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
  await page.evaluate(() => { SSApp.state().tier = 'owner'; location.hash = '#/runweek'; SSApp.route(); }); await page.waitForTimeout(600);
  await page.fill('form input[placeholder="First name"]', 'Mari'); await page.click('form button:has-text("Start the week")'); await page.waitForTimeout(400);
  const helped = page.locator('main button', { hasText: /Helped a customer/ }).first();
  ok(await helped.count() === 1, 'the challenge page has "Helped a customer"');
  await helped.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  const a1 = await page.evaluate(() => document.activeElement && document.activeElement.textContent);
  ok(/Helped a customer \(\d+\)/.test(a1 || ''), 'after Enter, focus is still on "Helped a customer": ' + String(a1).slice(0, 60));
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  const a2 = await page.evaluate(() => document.activeElement && document.activeElement.textContent);
  ok(a2 !== a1 && /Helped a customer/.test(a2 || ''), 'a second Enter counts again: ' + String(a1).slice(0, 40) + ' -> ' + String(a2).slice(0, 40));
  // Need a decision?: Enter on a situation puts focus on its answer
  await page.evaluate(() => { location.hash = '#/away'; }); await page.waitForTimeout(700);
  await page.locator('main button[data-sit]').first().focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => !!(document.activeElement && document.activeElement.closest('.away-ans'))), 'a situation picked by keyboard moves focus to its answer');
  // Escape closes the menu
  await page.locator('#menuBtn').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  ok(await page.locator('#menuBtn').getAttribute('aria-expanded') === 'true', 'the menu opens from the keyboard');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok(await page.locator('#menuBtn').getAttribute('aria-expanded') === 'false' && await page.evaluate(() => document.activeElement.id) === 'menuBtn', 'Escape closes it and focus goes back to the Menu button');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
