// Round 42 (Dec 19, zv200; council r87): Saved by you today shows a discount decision as a percent, money as dollars.

// Run: node tests/mysaved42-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.save(true); });
  for (const [sit, lab, v, n] of [['discount', 'Discount in percent', '8', 'Scuffed cover'], ['refund', 'Amount in dollars', '6', 'Unread']]) {
    await page.evaluate(s => { location.hash = '#/away/' + s; SSApp.route(); }, sit); await page.waitForTimeout(600);
    await page.fill('main input[aria-label="' + lab + '"]', v); await page.locator('main label.f', { hasText: 'Note' }).locator('input, textarea').first().fill(n);
    await page.evaluate(() => document.querySelectorAll('main .away-ans .seg[role=group]').forEach(g => { if (!g.querySelector('[aria-pressed=true]')) g.querySelector('button').click(); })); // w31: a refund's Check waits for the questions
    await page.locator('main button', { hasText: 'Check and tell the owner' }).first().click(); await page.waitForTimeout(500);
  }
  await page.evaluate(() => { location.hash = '#/jot/mine'; SSApp.route(); }); await page.waitForTimeout(700);
  const t = await page.locator('main .mysavedmore').innerText();
  ok(/8% · .*discount.* · Scuffed cover/i.test(t) && !/\$8\.00/.test(t), 'a discount shows as 8%, with its kind and note: ' + JSON.stringify(t.slice(0, 300)));
  ok(/\$6\.00 · .+ · Unread/.test(t), 'a refund still shows as dollars');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
