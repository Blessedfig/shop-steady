// Dec 18 (owner round, council r4): with no shelf value, the Tax year headline says stock bought counts as a cost,
// labels profit and tax set-aside as low, and links to the Dec 31 box; the note goes once a value is typed.
// Run: node tests/noshelf18-test.js [screenshot folder]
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
  await page.locator('main .view').first().waitFor();
  await page.waitForTimeout(800);
  const text = () => page.locator('main').innerText();
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  // A store with no POS costs (no Shopify) and no shelf value: COGS falls back to purchases only.
  await page.evaluate(() => { const A = SSApp; A.demoSales = () => ({ net: 0, cogs: 0 }); const S = A.state(); S.tier = 'owner';
    S.booksYear = new Date().getFullYear(); S.exp = (S.exp || []).concat([{ id: 'ns1', site: S.site, date: S.booksYear + '-02-03', cat: 'Inventory purchases', amt: 5000, note: 'Stock' }]);
    A.save(true); location.hash = '#/books'; A.route(); });
  await page.locator('main input[name="end"]').waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
  let t = await text();
  ok(/Type a rough Dec 31 shelf value/.test(t) && /still on the shelf/.test(t), 'headline says stock bought counts as a cost and what to do');
  ok(/Stock bought \(no shelf count yet\)/.test(t), 'the cost stat is named for what it is');
  ok(/Estimated profit \(low until you add shelf value\)/.test(t) && /Set aside for tax \(likely low until you add shelf value\)/.test(t), 'profit and tax set-aside are marked low');
  ok(!/The year shows a loss so far/.test(t), 'no plain "loss" line in this case');
  await shot('noshelf18-before');
  await page.locator('.noshelf a', { hasText: 'Type it here' }).click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.activeElement && document.activeElement.name === 'end'), 'the link puts the cursor in the Dec 31 box');
  const saveBox = async (name, v) => { await page.fill('main input[name="' + name + '"]', v);
    await page.locator('main form', { has: page.locator('input[name="end"]') }).locator('button[type=submit]').click(); await page.waitForTimeout(1200); };
  await saveBox('end', '3000');
  t = await text();
  ok(/Now type the Jan 1 shelf value \(0 if you opened this year\)/.test(t), 'with Dec 31 typed, it asks for Jan 1 (the formula needs both)');
  await page.locator('.noshelf a', { hasText: 'Type it here' }).click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.activeElement && document.activeElement.name === 'beg'), 'and the link goes to the Jan 1 box');
  await saveBox('beg', '0');
  t = await text();
  ok(!/shelf value/.test(t.split('Year-end plan')[0]) && /Cost of goods sold/.test(t) && !/no shelf count yet/.test(t) && /Schedule C, Part III, line 42/.test(t), "once both are typed the note goes and cost of goods uses start + bought - end");
  await shot('noshelf18-after');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
