// Getting a new version onto the phone: "A new version is ready, Update now" keeps the screen and the place on it,
// and pulling down from the top of a screen checks for a new version and fetches the latest records.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', hasTouch: true, isMobile: true });
  let release = null; // when set, sw.js names this release instead of the real one
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    let body = fs.readFileSync(f);
    if (release && f.endsWith(path.join('app', 'sw.js'))) body = String(body).replace(/CACHE = '[^']+'/, "CACHE = '" + release + "'");
    r.fulfill({ status: 200, body, contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSUpdate && document.querySelector('main .view'));
  await page.waitForTimeout(500);
  ok(!(await page.evaluate(() => SSUpdate.check())), 'same release: no update offered');
  ok((await page.locator('.ss-update').count()) === 0, 'no banner');

  // pull down from the top: shows the hint, then refreshes ("Up to date.")
  await page.evaluate(() => { SSApp.__pulled = 0; const p = SSApp.sync && SSApp.sync.pull; if (SSApp.sync) SSApp.sync.pull = () => { SSApp.__pulled++; return p ? p() : Promise.resolve(); }; else SSApp.sync = { pull: async () => { SSApp.__pulled++; } }; });
  const pull = (dy) => page.evaluate(dy => {
    const t = (y) => new Touch({ identifier: 1, target: document.body, clientX: 200, clientY: y });
    document.body.dispatchEvent(new TouchEvent('touchstart', { touches: [t(100)], bubbles: true }));
    document.body.dispatchEvent(new TouchEvent('touchmove', { touches: [t(100 + dy)], bubbles: true }));
    const hint = (document.querySelector('.ss-pull') || {}).textContent || '';
    document.body.dispatchEvent(new TouchEvent('touchend', { touches: [], bubbles: true }));
    return hint;
  }, dy);
  await page.evaluate(() => window.scrollTo(0, 0));
  ok(/Pull to refresh/.test(await pull(40)), 'a short pull shows "Pull to refresh"');
  await page.waitForTimeout(300);
  ok((await page.evaluate(() => SSApp.__pulled)) === 0, 'a short pull does nothing');
  ok(/Let go to refresh/.test(await pull(120)), 'a long pull says "Let go to refresh"');
  await page.waitForTimeout(500);
  ok((await page.evaluate(() => SSApp.__pulled)) === 1, 'letting go fetches the latest records');
  ok(/Up to date/.test(await page.locator('body').innerText()), 'and says "Up to date."');

  // a new release: banner, then Update now keeps the screen and the place on it
  await page.evaluate(() => { location.hash = '#/lesson/pickup'; }); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelectorAll('main details').forEach(d => { d.open = true; }));
  await page.evaluate(() => window.scrollTo(0, 3000)); await page.waitForTimeout(200);
  const y = await page.evaluate(() => scrollY);
  release = 'shop-steady-v99999';
  ok(await page.evaluate(() => SSUpdate.check()), 'a newer release is noticed');
  ok(/new version of the app is ready/.test(await page.locator('.ss-update').innerText()), 'banner: "A new version of the app is ready"');
  await Promise.all([page.waitForEvent('load'), page.locator('.ss-update button', { hasText: 'Update now' }).click()]);
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .bas-lesson')); await page.waitForTimeout(1500);
  ok((await page.evaluate(() => location.hash)) === '#/lesson/pickup', 'after updating: same screen');
  ok(Math.abs((await page.evaluate(() => scrollY)) - y) < 5, 'and the same place on it (' + y + ')');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
