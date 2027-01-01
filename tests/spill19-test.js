// Round 13 (Dec 19, council r9): a spill starter (slip first, blot wet books, leaks to the owner now); search + Ask find it.
// Run: node tests/spill19-test.js [screenshot folder]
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
  const text = () => page.locator('main').innerText();
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/away'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.fill('main input[type=search]', 'cocoa'); await page.waitForTimeout(200);
  ok(await page.locator('button[data-sit="spill"]').isVisible(), 'searching "cocoa" finds Something spilled');
  await page.locator('button[data-sit="spill"]').click(); await page.waitForTimeout(500);
  const t = await page.locator('main').innerText();
  ok(t.indexOf('nobody slips') > 0 && t.indexOf('nobody slips') < t.indexOf('blot with paper towels'), 'the slip hazard comes before the books');
  ok(/don't rub/.test(t) && /pages fanned/.test(t) && /call or text the owner now/.test(t), 'blot, fan to dry, and leaks go to the owner now');
  ok(!/hasn't written their own rule/.test(t), 'staff: no "no rule yet" line (fixp1: managers and the owner only)');
  await shot('spill19');
  for (const q of ['a kid spilled hot cocoa on a stack of books', 'there is a leak dripping from the ceiling']) {
    await page.evaluate(() => { location.hash = '#/ask'; SSApp.route(); }); await page.waitForTimeout(400);
    await page.fill('textarea[aria-label="Your question"]', q);
    await page.click('button:has-text("Ask")'); await page.waitForTimeout(400);
    const a = await page.locator('.askmsg.bot').last().innerText();
    ok(/blot with paper towels/.test(a), 'Ask answers the spill steps for: ' + q);
  }
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
