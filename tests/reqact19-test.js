// Round 14 re-test (Dec 19, council r5): staff can add or change a deposit on a saved request and hand it over on
// Customer pickup ("Collect $X" after the register price is typed), with undo for both; no-price deposit steps.
// Run: node tests/reqact19-test.js [screenshot folder]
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
  const toastUndo = () => page.locator('.toast button', { hasText: 'Undo' }).last().click();
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.wants = S.wants || { list: [] };
    S.wants.list.unshift({ id: 'ra1', site: S.site, at: new Date().toISOString(), by: 'Kayla', text: 'The Wager', name: 'Joel Reqact', contact: '715-555-0213', paid: 0, needBy: '2026-12-26', status: 'new' });
    SSApp.save(true); location.hash = '#/pickup'; SSApp.route(); });
  await page.waitForTimeout(400);
  await page.fill('input[aria-label="Customer name or phone"]', 'Reqact'); await page.waitForTimeout(300);
  ok(/Not ordered yet: the owner or a manager orders it/.test(await text()), 'a saved request says plainly who orders it');
  await page.locator('button', { hasText: 'Add deposit' }).click();
  await page.fill('input[aria-label="Deposit taken ($)"]', '5'); await page.locator('button', { hasText: 'Save deposit' }).click(); await page.waitForTimeout(300);
  const paid = () => page.evaluate(() => SSApp.state().wants.list.find(x => x.id === 'ra1').paid);
  ok(await paid() === 5 && /\$5\.00 deposit taken/.test(await text()), 'a deposit added after saving is stored and shown');
  await toastUndo(); await page.waitForTimeout(300);
  ok(await paid() === 0, 'undo puts the deposit back');
  await page.locator('button', { hasText: 'Add deposit' }).click();
  await page.fill('input[aria-label="Deposit taken ($)"]', '5'); await page.locator('button', { hasText: 'Save deposit' }).click(); await page.waitForTimeout(300);
  await page.locator('button', { hasText: "It's here: picked up" }).click();
  // wave 2 (zv266): a request nobody ordered asks first
  await page.locator('button', { hasText: 'Yes, mark picked up anyway' }).click();
  await page.locator('button', { hasText: 'Picked up: show what to collect' }).click(); await page.waitForTimeout(200);
  ok(await page.evaluate(() => SSApp.state().wants.list.find(x => x.id === 'ra1').status) === 'new', 'no price typed: nothing is marked (asks for the price first)');
  await page.fill('input[aria-label="Price on the register ($)"]', '28'); await page.locator('button', { hasText: 'Picked up: show what to collect' }).click(); await page.waitForTimeout(300);
  let t = await text();
  ok(/Picked up: The Wager for Joel Reqact/.test(t) && /Collect \$24\.54 \(tax included\) on the register/.test(t) && !/Not found under/.test(t), 'picked up: collect $24.54 (price and its tax minus the $5 deposit) stays on screen');
  await shot('reqact19-picked');
  await toastUndo(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => SSApp.state().wants.list.find(x => x.id === 'ra1').status) === 'new' && !/Picked up: The Wager/.test(await text()), 'undo puts the request back');
  await page.evaluate(() => { location.hash = '#/ringup/deposit'; SSApp.route(); }); await page.waitForTimeout(400);
  t = await page.locator('details#deposit').innerText();
  ok(/No price yet/.test(t) && /Deposit: /.test(t) && /discount for that exact amount/.test(t), 'deposit steps cover the no-price path and the pickup discount');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
