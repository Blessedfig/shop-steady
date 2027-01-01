// Round 13/14 (Dec 19, council r8): staff read "Starter answer" as a draft. Starters now say "Follow this. It's the standard
// way..." (owner also sees where to confirm it), and a $0.00 register price is never sold at $0.
// Run: node tests/starterwords19-test.js [screenshot folder]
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
  const open = async tier => { await page.evaluate(t => { SSApp.state().tier = t; location.hash = '#/away'; SSApp.route(); }, tier); await page.waitForTimeout(400);
    await page.fill('main input[type=search]', '0.00'); await page.waitForTimeout(200);
    ok(await page.locator('button[data-sit="pricetag"]').isVisible(), tier + ': searching "0.00" finds the price tag answer');
    if (await page.locator('button[data-sit="pricetag"]').getAttribute('aria-pressed') !== 'true') { await page.locator('button[data-sit="pricetag"]').click(); await page.waitForTimeout(500); }
    return page.locator('main').innerText(); };
  let t = await open('staff');
  // fixp1 (p02): the "no rule yet" line is for managers and the owner only
  ok(!/hasn't written their own rule/.test(t), 'staff: no "the owner hasn\'t written" line');
  ok(!/Starter answer/.test(t) && !/Write the store's own rule/.test(t), 'staff: no owner talk');
  ok(/Don't sell it at \$0\. Ask the owner or a manager for the price/.test(t), 'a $0.00 price is never sold at $0: ask the owner or a manager');
  await shot('starterwords19-staff');
  t = await open('owner');
  ok(/Write the store's own rule/.test(t) && /Follow this\. It's the standard way to handle this\. The owner hasn't written their own rule for it yet\./.test(t), 'owner: starter says follow this, the standard way, and where to write the store\'s own rule');
  await page.evaluate(() => { SSApp.state().tier = 'manager'; location.hash = '#/ringup/deposit'; SSApp.route(); }); await page.waitForTimeout(400);
  ok(/Follow these steps\. It's the standard way to handle this/.test(await page.locator('main').innerText()), 'deposit steps use the same wording (manager)');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
