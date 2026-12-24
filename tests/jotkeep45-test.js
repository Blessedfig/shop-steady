// Round 45 (Dec 19, zv213; council r93): a half-typed request on the More room page is kept when you leave and come back.

// Run: node tests/jotkeep45-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.save(true); location.hash = '#/jot'; }); await page.waitForTimeout(600);
  const W = 'main textarea[aria-label="What do they want"]', N = 'main input[aria-label="Customer name (optional)"]';
  await page.locator(W).pressSequentially('Wings of Fire 3', { delay: 130 }); await page.locator(N).pressSequentially('Dev', { delay: 130 });
  await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(500);
  await page.evaluate(() => { location.hash = '#/jot'; }); await page.waitForTimeout(600);
  ok((await page.inputValue(W)) === 'Wings of Fire 3' && (await page.inputValue(N)) === 'Dev', 'leaving and coming back keeps the words and the name');
  ok(/Kept what you typed before you left/.test(await page.locator('main .pgkept').innerText()), 'with a note saying so');
  await page.reload(); await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/jot'; SSApp.route(); }); await page.waitForTimeout(600);
  ok((await page.inputValue(W)) === 'Wings of Fire 3', 'a reload keeps it too');
  await page.click('main .pgkept button:has-text("Clear it")'); await page.waitForTimeout(200);
  ok((await page.inputValue(W)) === '' && await page.evaluate(() => !localStorage.getItem('ss-jot-page-' + SSApp.me())), 'Clear it empties the boxes and the draft in one tap');
  await page.locator(W).pressSequentially('Dog Man 12', { delay: 130 }); await page.locator(N).pressSequentially('Nora', { delay: 130 });
  await page.fill('main input[aria-label="Phone or email (optional)"]', '715-555-0150'); await page.locator(N).press('Enter'); await page.waitForTimeout(600);
  ok(await page.evaluate(() => !localStorage.getItem('ss-jot-page-' + SSApp.me()) && SSApp.state().wants.list.some(w => /Dog Man 12/.test(w.text))), 'saving clears the draft');
  await page.evaluate(() => { localStorage.setItem('ss-jot-page-' + SSApp.me(), JSON.stringify({ w: 'Old one', n: '', c: '', at: Date.now() - 9 * 36e5 })); location.hash = '#/home'; }); await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = '#/jot'; }); await page.waitForTimeout(500);
  ok((await page.inputValue(W)) === '' && !(await page.locator('main .pgkept').isVisible()), 'a draft older than 8 hours is dropped');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
