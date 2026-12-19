// Round 14 (Dec 19, council r6): two friends each paying half on their own card. Ring up a sale has a Two cards tab
// (Split payment, exact rest, decline, no-button fallback); Ask and Need a decision? search point to it.
// Run: node tests/twocards19-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/ringup'; SSApp.route(); }); await page.waitForTimeout(500);
  const tab = page.locator('main button[data-k="twocards"]');
  ok(await tab.count() === 1, 'Ring up a sale has a Two cards tab');
  await tab.click(); await page.waitForTimeout(200);
  const t = await page.locator('main').innerText();
  ok(/Two cards \(each pays a part\)/.test(t) && /Tap Split payment/.test(t) && /exact rest/.test(t), 'two-card steps: Split payment, second card is the exact rest');
  ok(/Second card declined\?/.test(t) && /No Split payment button\? Ring two separate sales/.test(t) && /Tell the owner which you did/.test(t), 'decline and no-button fallback, and say which');
  ok(await tab.getAttribute('aria-pressed') === 'true', 'tab shows as picked');
  await shot('twocards19-ringup');
  await page.evaluate(() => { location.hash = '#/ringup/twocards'; SSApp.route(); }); await page.waitForTimeout(400);
  ok(/Two cards \(each pays a part\)/.test(await page.locator('main').innerText()), 'the #/ringup/twocards link opens the Two cards tab');
  await page.evaluate(() => { location.hash = '#/ringup'; SSApp.route(); }); await page.waitForTimeout(400);
  ok(/Paying cash/.test(await page.locator('main').innerText()), 'plain Ring up a sale still opens on Cash');
  for (const q of ['two friends want to each pay half on two cards', 'can they split it between two cards']) {
    await page.evaluate(() => { location.hash = '#/ask'; SSApp.route(); }); await page.waitForTimeout(400);
    await page.fill('textarea[aria-label="Your question"]', q);
    await page.click('button:has-text("Ask")'); await page.waitForTimeout(400);
    const a = await page.locator('.askmsg.bot').last().innerText();
    ok(/Split payment/.test(a) && /Card again/.test(a), 'Ask answers two-card steps for: ' + q);
  }
  await page.evaluate(() => { location.hash = '#/ask'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.fill('textarea[aria-label="Your question"]', 'they want to pay half cash and half card');
  await page.click('button:has-text("Ask")'); await page.waitForTimeout(400);
  ok(/Tap Cash/i.test(await page.locator('.askmsg.bot').last().innerText()) || /cash part/.test(await page.locator('.askmsg.bot').last().innerText()), 'cash + card still gets the cash-part answer');
  await page.evaluate(() => { location.hash = '#/away'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.fill('input[aria-label="Find what\'s going on"]', 'each pay half');
  await page.waitForTimeout(200);
  const hint = page.locator('main .payhint');
  ok(await hint.isVisible() && await hint.locator('a[href="#/ringup/twocards"]').count() === 1, 'Need a decision? search for "each pay half" links to the two-card steps');
  await page.fill('input[aria-label="Find what\'s going on"]', 'refund');
  ok(!(await hint.isVisible()), 'hint hides for other words');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
