// Round 31 (Dec 19, zv158, zv157, zv155, council r64): after Ask on Something else the box clears, it says "Sent to
// the owner's list", and the answer with its "needed today" button stays on screen through a redraw.
// Run: node tests/asksent31-test.js [screenshot folder]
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
  await page.evaluate(() => { localStorage.setItem('ss-draft:' + SSApp.me() + ':other', JSON.stringify({ t: 'Can I leave my bike inside while I shop?', at: Date.now() })); location.hash = '#/away/other'; SSApp.route(); }); await page.waitForTimeout(500);
  const q = page.locator('main input[aria-label="What do you need to know?"]');
  ok(await page.locator('main .draftback').count() === 1, 'a kept draft says it is back');
  await page.locator('main button', { hasText: /^Ask$/ }).click(); await page.waitForTimeout(400);
  ok((await q.inputValue()) === '' && await page.locator('main .draftback').count() === 0, 'after Ask the box clears and "unsent words" goes away');
  ok(/Sent to the owner's list/.test(await page.locator('main .askedsent').innerText()), 'it says it was sent');
  await page.evaluate(() => { SSApp.keepTyped = true; SSApp.route(); }); await page.waitForTimeout(500);
  ok(await page.locator('main .askedsent').count() === 1 && await page.locator('main button', { hasText: 'needed today' }).count() === 1, 'a redraw keeps the answer and the needed-today button');
  await page.locator('main button', { hasText: 'needed today' }).click(); await page.waitForTimeout(300);
  await page.evaluate(() => { SSApp.route(); }); await page.waitForTimeout(500);
  ok(/Sent with "needed today" at/.test(await page.locator('main').innerText()), 'after sending as needed today, a redraw still shows it was sent');
  ok(/Asked the owner/.test(await page.locator('main section[aria-label="What you asked or decided today"]').innerText()), 'the list says "Asked the owner", under "What you asked or decided today"');
  ok(await page.locator('main button', { hasText: 'needed today' }).count() === 0, 'the needed-today button is gone after one press');
  await page.locator('main button', { hasText: 'Done with this' }).click(); await page.waitForTimeout(300);
  await page.evaluate(() => { SSApp.route(); }); await page.waitForTimeout(500);
  ok(await page.locator('main .askedsent').count() === 0, 'Done with this clears the answer, and a redraw keeps it cleared');
  await shot('asksent31');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
