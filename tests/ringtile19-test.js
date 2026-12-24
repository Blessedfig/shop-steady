// Round 15 (Dec 19, council r11): Ring up a sale is a main Home tile for front desk, second, not under More.
// Run: node tests/ringtile19-test.js [screenshot folder]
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 320, height: 568 }, hasTouch: true });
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
  const t = page.locator('main > * > .bigtiles a[href="#/ringup"], main .bigtiles:not(details .bigtiles) a[href="#/ringup"]').first();
  ok(await t.isVisible(), 'Ring up a sale is a main tile (not inside More) on a 320px phone');
  ok(!(await page.locator('main details a[href="#/ringup"]').count()), 'not also hidden under More');
  const order = await page.locator('main .bigtiles').first().locator('a').evaluateAll(as => as.map(a => a.getAttribute('href')));
  ok(order.indexOf('#/ringup') > -1 && order.indexOf('#/ringup') <= 2, 'near the top of the tiles: ' + order.slice(0, 4).join(' '));
  await shot('ringtile19-home');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
