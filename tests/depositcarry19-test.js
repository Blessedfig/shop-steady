// Round 13 (Dec 19, council): a saved request with a deposit and needed-by date keeps both when it becomes a special
// order, and Customer pickup shows them (price not set yet; price set later = collect price minus deposit).
// Run: node tests/depositcarry19-test.js [screenshot folder]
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
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; S.wants = S.wants || { list: [] };
    S.wants.list.unshift({ id: 'dc1', site: S.site, at: new Date().toISOString(), by: 'Kayla', text: 'Wants Fourth Wing', name: 'Marge Testcarry', contact: '715-555-0199', paid: 10, needBy: '2026-12-26', status: 'new' });
    SSApp.save(true); location.hash = '#/wants'; SSApp.route(); });
  await page.waitForTimeout(600);
  const card = page.locator('main .card, main .item', { hasText: 'Marge Testcarry' }).filter({ has: page.locator('input[aria-label="Title or ISBN"]') }).last();
  await card.locator('input[aria-label="Title or ISBN"]').fill('Fourth Wing');
  await card.locator('button', { hasText: 'Make it a special order' }).click(); await page.waitForTimeout(500);
  const o = await page.evaluate(() => { const S = SSApp.state(), P = SSApp.peopleData ? SSApp.peopleData() : S.people;
    const c = (P.customers[S.site] || []).find(x => x.n === 'Marge Testcarry'); return c && c.orders.find(y => /Fourth Wing/.test(y.item)); });
  ok(o && o.paid === 10 && o.needBy === '2026-12-26', 'the special order keeps the $10 deposit and the needed-by date');
  await page.evaluate(() => { location.hash = '#/pickup'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.fill('input[aria-label="Customer name or phone"]', 'Testcarry'); await page.waitForTimeout(300);
  let t = await text();
  ok(/Price not set yet · they paid a \$10\.00 deposit: take it off the price/.test(t), 'pickup: no price yet, deposit still shown');
  ok(/Needed by Dec 26, 2026/.test(t), 'pickup shows the needed-by date');
  await shot('depositcarry19-noprice');
  // price set later: collect price minus deposit
  await page.evaluate(() => { const S = SSApp.state(), P = SSApp.peopleData ? SSApp.peopleData() : S.people;
    const c = (P.customers[S.site] || []).find(x => x.n === 'Marge Testcarry'); c.orders.find(y => /Fourth Wing/.test(y.item)).price = 28; SSApp.save(true); SSApp.route(); });
  await page.fill('input[aria-label="Customer name or phone"]', 'Testcarry'); await page.waitForTimeout(300);
  ok(/Collect \$19\.54 \(tax included\) · they paid a \$10\.00 deposit, total \$28\.00/.test(await text()), 'price set later: collect $19.54');
  // deposit larger than the price
  await page.evaluate(() => { const S = SSApp.state(), P = SSApp.peopleData ? SSApp.peopleData() : S.people;
    const c = (P.customers[S.site] || []).find(x => x.n === 'Marge Testcarry'); c.orders.find(y => /Fourth Wing/.test(y.item)).price = 8; SSApp.save(true); SSApp.route(); });
  await page.fill('input[aria-label="Customer name or phone"]', 'Testcarry'); await page.waitForTimeout(300);
  ok(/Collect \$0\.00 · they paid \$10\.00 already, overpaid \$2\.00: refund \$2\.00/.test(await text()), 'deposit larger than the price: refund the difference, never a negative');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
