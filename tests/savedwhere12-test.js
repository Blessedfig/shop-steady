// Round 12 (council-backed, 4 of 6 testers): after taking an order with the lookup down, the order screen and the
// save message name the same place to find it again (Customer pickup, Saved requests), and the needed-by date is kept.
// Run: node tests/savedwhere12-test.js [screenshot folder]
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
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForTimeout(800);
  const text = () => page.locator('main').innerText();
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.evaluate(() => { location.hash = '#/wantbook'; SSApp.route(); }); await page.waitForTimeout(500);
  await page.locator('button', { hasText: /^By Sat/ }).first().click(); await page.waitForTimeout(300);
  await page.fill('textarea[aria-label="What did they ask for"]', 'Tress of the Emerald Sea');
  await page.fill('input[aria-label="Customer name"]', 'Test Customer');
  await page.fill('input[aria-label="Phone or email"]', '715-555-0100');
  await page.locator('button', { hasText: 'Find it' }).click(); await page.waitForTimeout(1500);
  const t1 = await text();
  ok(/Find it again under Customer pickup \(Saved requests\)/.test(t1), 'order screen names Customer pickup (Saved requests)');
  ok(!/wait under Customer wants/.test(t1), 'and no longer says "Customer wants"');
  ok(await page.locator('main a[href="#/pickup"]', { hasText: 'Customer pickup' }).count() > 0, 'Customer pickup is a link');
  await shot('savedwhere12-order');
  const dep = page.locator('input[type=number]'); if (await dep.count()) await dep.first().fill('5');
  await page.locator('button', { hasText: /^Save it as a request/ }).first().click(); await page.waitForTimeout(300);
  const toastTxt = await page.locator('.toast, [role=status]').allInnerTexts().then(a => a.join(' ')).catch(() => '');
  ok(/Customer pickup \(Saved requests\)/.test(toastTxt), 'the save message names the same place');
  const w = await page.evaluate(() => (SSApp.state().wants.list || [])[0]);
  ok(w && w.needBy && w.paid === 5, 'the needed-by date and deposit are saved');
  await page.evaluate(() => { location.hash = '#/pickup'; SSApp.route(); }); await page.waitForTimeout(500);
  ok(/Test Customer/.test(await text()), 'the request is listed under Customer pickup');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
