// Dec 17 owner round (council r2): Customer pickup shows the deposit already paid and the amount to collect,
// save message name the same place to find it again (Customer pickup, Saved requests), and the needed-by date is kept.
// Run: node tests/pickupdue17-test.js [screenshot folder]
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
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForTimeout(800);
  const text = () => page.locator('main').innerText();
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.evaluate(() => {
    const S = SSApp.state(); S.people = S.people || {}; S.people.customers = S.people.customers || {};
    const l = S.people.customers[S.site] = S.people.customers[S.site] || [];
    l.push({ n: 'Margaret Pickup', phone: '715-555-0111', orders: [
      { id: 'p1', item: 'Deposit Book', price: 28, paid: 6, status: 'Arrived, customer told' },
      { id: 'p2', item: 'No Deposit Book', price: 15, status: 'Arrived, customer told' },
      { id: 'p3', item: 'Overpaid Book', price: 10, paid: 12, status: 'Ordered' }] });
    SSApp.save(true); location.hash = '#/pickup'; SSApp.route();
  });
  await page.waitForTimeout(500);
  await page.fill('input[aria-label="Customer name or phone"]', 'Margaret'); await page.waitForTimeout(300);
  let t = await text();
  ok(/Collect \$23\.54 \(tax included\) · they paid a \$6\.00 deposit, total \$28\.00 plus \$1\.54 tax \(5\.5%\)/.test(t), 'deposit order shows paid and collect $23.54');
  ok(/Collect \$15\.83 \(tax included\) · no deposit/.test(t), 'no-deposit order shows collect the full price');
  ok(/Collect \$0\.00 · they paid \$12\.00 already, overpaid \$2\.00: refund \$2\.00/.test(t), 'overpaid order never shows a negative amount');
  await shot('pickupdue17-card');
  await page.locator('.item', { hasText: 'Deposit Book' }).filter({ hasNotText: 'No Deposit' }).locator('button', { hasText: 'Picked up' }).first().click();
  await page.waitForTimeout(300);
  const toastTxt = await page.locator('.toast').allInnerTexts().then(a => a.join(' ')).catch(() => '');
  ok(/^Collect \$23\.54 \(tax included\) on the register/.test(toastTxt.trim()), 'the Picked up message leads with Collect $23.54');
  t = await text();
  ok(/Picked up: Deposit Book for Margaret Pickup/.test(t) && /Collect \$23\.54 \(tax included\) on the register/.test(t), 'the amount stays on screen after pickup');
  await shot('pickupdue17-done');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
