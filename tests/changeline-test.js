// Run: node tests/changeline-test.js [screenshot folder]
// Changing what you sell (#/changeline) and the price and tax check (#/pricecheck), in the demo build served from disk.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1280, height: 900 }, 'desktop']]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    const view = async (tier, hash) => { await page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(300); };
    const txt = () => page.locator('main').innerText();

    await view('staff', '#/changeline');
    ok(!/Moving away from/.test(await txt()), tag + ': front desk does not get the planning screen');

    await view('owner', '#/changeline');
    let t = await txt();
    ok(await page.locator('.cl-step').count() === 8, tag + ': eight step cards');
    ok(/Why this helps you/.test(t), tag + ': the open step says why it helps you');
    await page.getByLabel('Moving away from', { exact: true }).fill('Used and rare books'); await page.getByLabel('Moving away from', { exact: true }).press('Tab');
    await page.getByLabel('Moving toward', { exact: true }).fill('New books and manga'); await page.getByLabel('Moving toward', { exact: true }).press('Tab');
    await page.getByLabel('Hours a week the old line takes you', { exact: true }).fill('30'); await page.getByLabel('Hours a week the old line takes you', { exact: true }).press('Tab');
    await page.getByLabel('Hours a week the new line will take', { exact: true }).fill('20'); await page.getByLabel('Hours a week the new line will take', { exact: true }).press('Tab');
    await page.getByLabel('What you need the store to pay you each month', { exact: true }).fill('3000'); await page.getByLabel('What you need the store to pay you each month', { exact: true }).press('Tab');
    await page.waitForTimeout(200); t = await txt();
    ok(/From Used and rare books to New books and manga/.test(t), tag + ': the plan shows in the header');
    ok(/gives you back about 10 hours a week/.test(t) && /\$35 an hour/.test(t), tag + ': hours and pay per hour worked out');
    await page.locator('#cl-decide .checkrow').first().click(); await page.waitForTimeout(200);
    ok(/1 of 5/.test(await page.locator('#cl-decide > summary').innerText()), tag + ': ticking a step counts');
    await page.locator('#cl-decide .cl-owner summary').click();
    ok(/Owner evidence/.test(await page.locator('#cl-decide .cl-owner').innerText()), tag + ': owner evidence is labeled');
    if (tag === 'phone') await page.screenshot({ path: path.join(OUT, 'changeline-1-' + tag + '.png'), fullPage: true });
    // vendors + ladder
    await page.locator('#cl-vendors > summary').click(); await page.getByRole('button', { name: '+ Add a vendor' }).click(); await page.waitForTimeout(200);
    await page.locator('#cl-vendors input[aria-label^="Vendor"]').first().fill('Universal'); await page.locator('#cl-vendors input[aria-label^="Opening minimum"]').first().fill('250'); await page.locator('#cl-vendors input[aria-label^="Opening minimum"]').first().press('Tab');
    await view('owner', '#/changeline'); await page.locator('#cl-vendors').evaluate(e => e.open = true);
    ok(/at least \$250/.test(await page.locator('#cl-vendors').innerText()), tag + ': vendor opening minimums add up');
    await page.locator('#cl-phaseout').evaluate(e => e.open = true);
    await page.getByLabel('Start the phase-out on', { exact: true }).fill('2027-01-05'); await page.getByLabel('Start the phase-out on', { exact: true }).press('Tab'); await page.waitForTimeout(200);
    await page.locator('#cl-phaseout').evaluate(e => e.open = true);
    ok((await page.locator('.cl-ladder li').count()) === 4, tag + ': markdown ladder has four dates');
    const saved = await page.evaluate(() => { const A = window.SSApp; return A.state().changeline[A.state().site]; });
    ok(saved.from === 'Used and rare books' && saved.vendors[0].name === 'Universal', tag + ': saved in the store doc');
    if (tag === 'desktop') await page.screenshot({ path: path.join(OUT, 'changeline-2-' + tag + '.png'), fullPage: true });

    // price and tax check
    await view('owner', '#/pricecheck');
    await page.locator('input[type=file]').setInputFiles(path.join(__dirname, 'fixtures', 'shopify-products-mini.csv'));
    await page.getByRole('button', { name: 'Check it' }).click(); await page.waitForTimeout(400);
    t = await txt();
    const n = async name => (await page.locator('details.card', { hasText: name }).locator('summary .chip').innerText()).trim();
    ok(await n('Not charging sales tax') === '1', tag + ': tax off found (gift card and out-of-stock left out)');
    ok(await n('Price below cost') === '1', tag + ': price below cost found');
    ok(await n('In stock at $0') === '1', tag + ': $0 in stock found');
    ok(await n('Same barcode, different prices') === '2', tag + ': shared barcode found on both products');
    ok(await n('compare at') === '1', tag + ': price above compare-at found');
    ok(await n('New book priced far from list') === '2', tag + ': new books far from list (0.8x and 6x; 2x is fine)');
    if (tag === 'phone') await page.screenshot({ path: path.join(OUT, 'pricecheck-' + tag + '.png'), fullPage: true });
    ok(await page.evaluate(() => !!(window.SSWhy.screens.changeline && window.SSWhy.screens.pricecheck)), tag + ': both screens have a why line');
    ok(errs.length === 0, tag + ': no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
