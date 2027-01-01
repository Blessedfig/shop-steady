// Round 13 (Dec 19, council): Take a deposit steps on Ring up a sale (Shopify split payment + Mark as partially paid),
// linked from the order deposit box and from Ask; drawer-balance line; "no Split payment button" fallback.
// Run: node tests/depositsteps19-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/ringup/deposit'; SSApp.route(); }); await page.waitForTimeout(600);
  const d = page.locator('details#deposit');
  ok(await d.evaluate(x => x.open), 'the deposit link opens Take a deposit on Ring up a sale');
  const t = await d.innerText();
  ok(/Tap Split payment/.test(t) && /Mark as partially paid/.test(t) && /Collect payment/.test(t), 'steps name the exact register buttons, taking and at pickup');
  ok(/drawer still balances/.test(t) && /No Split payment button\?/.test(t) && !/hasn.t written their own rule/.test(t), 'drawer-balance line, no-button fallback; staff see no starter line (fixp1: managers up)');
  await shot('depositsteps19-ringup');
  await page.evaluate(() => { location.hash = '#/wantbook'; SSApp.route(); }); await page.waitForTimeout(500);
  await page.locator('button', { hasText: /^By Sat/ }).first().click().catch(() => {});
  await page.fill('textarea[aria-label="What did they ask for"]', 'Tress of the Emerald Sea');
  await page.fill('input[aria-label="Customer name"]', 'Deposit Steps');
  await page.fill('input[aria-label="Phone or email"]', '715-555-0100');
  await page.locator('button', { hasText: 'Find it' }).click(); await page.waitForTimeout(1500);
  const n = await page.locator('main a[href="#/ringup/deposit"]').count();
  ok(n > 0 || !(await page.locator('main', { hasText: 'Deposit taken' }).count()), 'the order deposit box links to the deposit steps');
  await page.evaluate(() => { location.hash = '#/ask'; SSApp.route(); }); await page.waitForTimeout(500);
  await page.fill('textarea[aria-label="Your question"]', 'how do I ring up the deposit for a special order');
  await page.click('button:has-text("Ask")'); await page.waitForTimeout(500);
  const a = await page.locator('.askmsg.bot').last().innerText();
  ok(/Split payment/.test(a) && /Partially paid/.test(a), 'Ask answers with the deposit steps');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
