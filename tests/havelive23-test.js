// Round 23 (Dec 19, zv123 BLOCKER, zv126, council r37): "Do we have it?" asks Shopify's own stock (shopify_variants)
// on a signed-in device, and with no count at all gives the register steps. Run: node tests/havelive23-test.js [shots]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/cwant'; SSApp.route(); }); await page.waitForTimeout(600);
  // a stand-in for the signed-in database: records the filter, returns one variant
  await page.evaluate(() => {
    window.__q = [];
    const rows = [{ product_title: 'Little Women', variant_title: 'Default Title', product_type: 'Classics', price: '18.00', available: 3, barcode: '9780147514011', updated_at: new Date(Date.now() - 600000).toISOString() }];
    const chain = { _or: '', select() { return chain; }, neq() { return chain; }, or(f) { chain._or = f; window.__q.push(f); return chain; },
      limit() { return Promise.resolve({ data: /little|9780147514011/i.test(chain._or) ? rows : [], error: null }); } };
    window.__real = { demo: SSApp.demo, sb: SSApp.sb };
    SSApp.demo = false; SSApp.sb = { from: t => (t === 'shopify_variants' ? chain : null) };
  });
  const box = page.locator('input[aria-label="Do we have it? Title, author or ISBN"]');
  await box.fill('little women'); await box.press('Enter'); await page.waitForTimeout(500);
  let t = await page.locator('[aria-label="Do we have it?"]').innerText();
  ok(/Little Women/.test(t) && /3 in stock/.test(t) && /Shopify's stock count \(as of /.test(t) && !/Default Title/.test(t), 'signed in, it shows Shopify\'s count: ' + t.replace(/\n/g, ' / ').slice(0, 160));
  ok(await page.evaluate(() => window.__q.some(f => /product_title\.ilike\.%little%women%/.test(f))), 'it asked Shopify by title words');
  await box.fill('9780147514011'); await box.press('Enter'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => window.__q.some(f => /barcode\.eq\.9780147514011/.test(f))) && /Little Women/.test(await page.locator('[aria-label="Do we have it?"]').innerText()), 'and by ISBN');
  await shot('havelive23');
  ok(/may be out of date/.test(await page.evaluate(() => SSApp.haveAsOf([{ at: new Date(Date.now() - 864e5).toISOString() }]))), 'numbers more than 6 hours old say they may be out of date');
  const ask = q => page.evaluate(async q => { const r = await SSJune.answer(q); return r.t || ''; }, q);
  ok(/Shopify's stock count.*says/.test(await ask('do we have little women')) , 'the ? box uses the same Shopify count');
  // no count anywhere: stock list empty and Shopify not reachable
  await page.evaluate(() => { SSApp.sb = { from: () => ({ select() { return this; }, neq() { return this; }, or() { return this; }, limit: () => Promise.resolve({ data: null, error: { message: 'no' } }) }) }; SSApp.state().inv[SSApp.state().site] = []; });
  await box.fill('Old Man and the Sea'); await box.press('Enter'); await page.waitForTimeout(500);
  t = await page.locator('[aria-label="Do we have it?"]').innerText();
  ok(/can't see the stock count yet/.test(t) && /tap Search at the top, type the title, then tap the book/.test(t) && !/isn't loaded/.test(t), 'no count at all: it says so plainly and gives the register steps');
  ok(/tap Search at the top/.test(await ask('do you have The Old Man and the Sea?')), 'the ? box gives the same register steps');
  await page.evaluate(() => { SSApp.demo = window.__real.demo; SSApp.sb = window.__real.sb; });
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
