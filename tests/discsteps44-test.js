// Round 44 (Dec 19, zv209, zv203; council r92): a discount "yes" says how to put it on the register; refused ones are marked.

// Run: node tests/discsteps44-test.js [screenshot folder]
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
  const rec = async (v, n) => {
    await page.evaluate(() => { location.hash = '#/away/discount'; SSApp.route(); }); await page.waitForTimeout(600);
    await page.fill('main input[aria-label="Discount in percent"]', v); await page.locator('main label.f', { hasText: 'Note' }).locator('input, textarea').first().fill(n);
    await page.locator('main button', { hasText: 'Check and tell the owner' }).first().click(); await page.waitForTimeout(500);
  };
  await rec('8', 'Bent corner');
  const t = await page.locator('main .discsteps').innerText();
  ok(/On the register:/.test(t) && /Apply custom discount, then Percentage/.test(t) && /Type 8 and tap Apply/.test(t), 'a yes shows the register steps with her number: ' + JSON.stringify(t.slice(0, 200)));
  ok(/Edit custom discount, Clear/.test(t) && /"Apply custom discounts" permission/.test(t) && /Checked against Shopify Help on/.test(t), 'with how to undo a wrong one, the permission, and when it was checked');
  await rec('25', 'Customer asked big');
  ok(!(await page.locator('main .discsteps').count()), 'an over-limit amount shows no register steps');
  await page.evaluate(() => { location.hash = '#/ringup/discount'; SSApp.route(); }); await page.waitForTimeout(600);
  ok(await page.locator('main details.ringdiscount').evaluate(d => d.open) && /Tap Apply custom discount/.test(await page.locator('main details.ringdiscount').innerText()), 'Ring up a sale has an open discount card from its shortcut');
  ok(await page.locator('main nav.ringjump a[href="#/ringup/discount"]').count() === 1, 'and a 🏷️ Discount shortcut');
  await page.evaluate(() => { location.hash = '#/jot/mine'; SSApp.route(); }); await page.waitForTimeout(700);
  const m = await page.locator('main .mysavedmore').innerText();
  ok(/Not given: over your 10% limit 25%/.test(m) && !/Not given[^\n]*8%/.test(m), 'Saved by you today marks the refused 25% only: ' + JSON.stringify(m.slice(0, 300)));
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
