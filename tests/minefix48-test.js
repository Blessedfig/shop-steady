// Round 48 (Dec 19, zv223; council r101): "Saved by you today" has a Fix beside Remove (the same form as Customer pickup).

// Run: node tests/minefix48-test.js [screenshot folder]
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
  const home = () => page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.route = () => { document.querySelector('main').replaceChildren(SSApp.quickJot()); }; SSApp.route(); });
  await page.evaluate(() => { window.__orig = SSApp.route; });
  await home(); await page.waitForTimeout(300);
  const B = 'input[aria-label="A customer wants"]';
  await page.fill(B, 'One Piece 105 for Sam 715-555-0401'); await page.locator(B).first().press('Enter'); await page.waitForTimeout(600);
  await page.evaluate(() => { SSApp.route = window.__orig; location.hash = '#/jot/mine'; SSApp.route(); }); await page.waitForTimeout(700);
  const row = page.locator('main li', { hasText: 'One Piece 105' }).first();
  ok(await row.locator('button.minefix').count() === 1, 'each row saved today has a Fix button beside Remove');
  await row.locator('button.minefix').click(); await page.waitForTimeout(300);
  ok(await row.locator('.reqedit input[aria-label="Customer name"]').count() === 1, 'Fix opens the name, phone and title form right in the row');
  await row.locator('.reqedit input[aria-label="Customer name"]').fill('Jess');
  await row.locator('button', { hasText: /^Save changes$/ }).first().click(); await page.waitForTimeout(500);
  const x = await page.evaluate(() => SSApp.state().wants.list.find(w => /One Piece 105/.test(w.text)));
  ok(x.name === 'Jess' && x.text === 'One Piece 105' && x.edits && x.edits[0].was.name === 'Sam', 'saving it changes the name and keeps the history (was: Sam): ' + JSON.stringify([x.name, x.text]));
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
