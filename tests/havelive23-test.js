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
      limit() { return Promise.resolve({ data: !chain._or || /little|9780147514011/i.test(chain._or) ? rows : [], error: null }); } };
    window.__real = { demo: SSApp.demo, sb: SSApp.sb };
    SSApp.demo = false; SSApp.sb = { from: t => (t === 'shopify_variants' ? chain : null) };
  });
  const box = page.locator('input[aria-label="Do we have it? Title, author or ISBN"]');
  await box.fill('little women'); await box.press('Enter'); await page.waitForTimeout(500);
  let t = await page.locator('[aria-label="Do we have it?"]').innerText();
  ok(/Little Women/.test(t) && /3 in stock/.test(t) && /register's stock count \(as of /.test(t) && !/Default Title/.test(t), 'signed in, it shows Shopify\'s count: ' + t.replace(/\n/g, ' / ').slice(0, 160));
  ok(await page.evaluate(() => window.__q.some(f => /product_title\.ilike\.%little%women%/.test(f))), 'it asked Shopify by title words');
  await box.fill('9780147514011'); await box.press('Enter'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => window.__q.some(f => /barcode\.eq\.9780147514011/.test(f))) && /Little Women/.test(await page.locator('[aria-label="Do we have it?"]').innerText()), 'and by ISBN');
  await shot('havelive23');
  ok(/may be out of date/.test(await page.evaluate(() => SSApp.haveAsOf([{ at: new Date(Date.now() - 864e5).toISOString() }]))), 'numbers more than 6 hours old say they may be out of date');
  const ask = q => page.evaluate(async q => { const r = await SSJune.answer(q); return r.t || ''; }, q);
  ok(/Shopify's stock count.*says/.test(await ask('do we have little women')) , 'the ? box uses the same Shopify count');
  // Shopify connected but the title isn't there: "Not in our stock list"
  await box.fill('Lonesome Dove'); await box.press('Enter'); await page.waitForTimeout(500);
  ok(/Not in our stock list/.test(await page.locator('[aria-label="Do we have it?"]').innerText()), 'Shopify has products but not this one: not in our stock list');
  // no count anywhere: stock list empty and Shopify not reachable
  await page.evaluate(() => { SSApp.sb = { from: () => ({ select() { return this; }, neq() { return this; }, or() { return this; }, limit: () => Promise.resolve({ data: null, error: { message: 'no' } }) }) }; SSApp.state().inv[SSApp.state().site] = []; });
  await box.fill('Old Man and the Sea'); await box.press('Enter'); await page.waitForTimeout(500);
  t = await page.locator('[aria-label="Do we have it?"]').innerText();
  ok(/can't see how many we have yet/.test(t) && /tap Search at the top, type the title, then tap the book/.test(t) && !/isn't loaded/.test(t), 'no count at all: it says so plainly and gives the register steps');
  ok(/tap Search at the top/.test(await ask('do you have The Old Man and the Sea?')), 'the ? box gives the same register steps');
  // Shopify reachable but empty (not connected yet), stock list empty: not "not in stock", but "can't see"
  await page.evaluate(() => { const c = { select() { return c; }, neq() { return c; }, or() { return c; }, limit: () => Promise.resolve({ data: [], error: null }) }; SSApp.sb = { from: () => c }; SSApp.haveLiveReset(); });
  await box.fill('Little Women'); await box.press('Enter'); await page.waitForTimeout(500);
  t = await page.locator('[aria-label="Do we have it?"]').innerText();
  ok(/can't see how many we have yet/.test(t) && !/Not in our stock list/.test(t), 'an empty Shopify list is "can\'t see the count yet", not "not in stock"');
  ok(!/Shopify/.test(t), 'round 27 (zv142, council r53): no "Shopify" in what staff read here');
  // council r41: Shopify has rows but its newest update is two days old: a "no" warns it may be out of date
  await page.evaluate(() => { const old = new Date(Date.now() - 2 * 864e5).toISOString(); const c = { _or: '', select() { return c; }, neq() { return c; }, order() { return c; }, or(f) { c._or = f; return c; }, limit: () => Promise.resolve({ data: c._or ? [] : [{ variant_id: 1, updated_at: old }], error: null }) }; SSApp.sb = { from: () => c }; SSApp.haveLiveReset(); });
  await box.fill('Moby Dick'); await box.press('Enter'); await page.waitForTimeout(500);
  t = await page.locator('[aria-label="Do we have it?"]').innerText();
  ok(/Not in our stock list/.test(t) && /may be out of date/.test(t) && /tap Search at the top/.test(t), 'a stale Shopify list says a "no" may be out of date and gives the register steps');
  // council r41: counter tips no longer send staff to the old "Title search" name
  ok(!/Title search/.test(require('fs').readFileSync(__dirname + '/../app/counter-data.js', 'utf8')), 'counter tips say "Do we have it?", not "Title search"');
  await page.evaluate(() => { SSApp.demo = window.__real.demo; SSApp.sb = window.__real.sb; });
  // one tap from Today: the jot box links to the stock check
  await page.evaluate(() => { location.hash = '#/home'; SSApp.route(); }); await page.waitForTimeout(600);
  await page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(600);
  const hl = page.locator('a.havelink').first();
  ok((await hl.count()) && (await hl.getAttribute('href')) === '#/cwant', 'Today has a "Do we have it?" link to the stock check');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
