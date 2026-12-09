// Reading a long screen, a redraw (a sync, a save) must not jump the page back up (Christian, Dec 9: a lesson
// jumped to the top while he read). The sections he opened stay open and his place on the page stays put.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', hasTouch: true });
  await ctx.route('https://shop.test/**', async r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    if (/\.(webp|png)$/.test(f)) await new Promise(x => setTimeout(x, 300)); // pictures arrive late, as on a phone
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream', headers: { 'cache-control': 'no-store' } });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.evaluate(() => { location.hash = '#/lesson/pickup'; }); await page.waitForTimeout(2000);
  // open "Tell me more" and every section, then read near the bottom
  await page.evaluate(() => document.querySelectorAll('main details').forEach(d => { d.open = true; }));
  await page.waitForTimeout(400);
  const opened = await page.evaluate(() => document.querySelectorAll('main details[open]').length);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight - 1500)); await page.waitForTimeout(200);
  const y = await page.evaluate(() => scrollY);
  ok(y > 2000, 'reading far down a long lesson (' + y + ')');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(100);
  ok(Math.abs((await page.evaluate(() => scrollY)) - y) < 5, 'a redraw keeps the place on the page');
  ok((await page.evaluate(() => document.querySelectorAll('main details[open]').length)) === opened, 'the sections that were open stay open (' + opened + ')');
  await page.waitForTimeout(2500);
  ok(Math.abs((await page.evaluate(() => scrollY)) - y) < 5, 'still in place once the pictures arrive');
  // switching apps and coming back: the app pulls fresh data and redraws; the place stays
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); SSApp.route(); }); await page.waitForTimeout(300);
  ok(Math.abs((await page.evaluate(() => scrollY)) - y) < 5, 'back from another app: still in place');
  // the phone closed the app while it was in the background: it opens again at the same place, sections open
  await page.reload(); await page.waitForFunction(() => window.SSApp && document.querySelector('main .bas-lesson')); await page.waitForTimeout(1500);
  ok(Math.abs((await page.evaluate(() => scrollY)) - y) < 5, 'app reopened after the phone closed it: same place (' + (await page.evaluate(() => scrollY)) + ')');
  ok((await page.evaluate(() => document.querySelectorAll('main details[open]').length)) === opened, 'and the same sections open');
  await page.waitForTimeout(3500);
  ok(Math.abs((await page.evaluate(() => scrollY)) - y) < 5, 'still in place once the pictures arrive after reopening');
  // a new screen still starts at the top
  await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(400);
  ok((await page.evaluate(() => scrollY)) === 0, 'opening another screen starts at the top');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
