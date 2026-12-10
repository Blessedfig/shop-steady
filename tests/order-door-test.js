// One Order door in Stock (Christian's pick, Dec 10): the Stock screen shows one "Order something" tile instead of
// 14 ordering tiles; it asks what you're ordering and opens the right screen; each screen behind it links back to it.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSAreas && document.querySelector('main .view'));
  await page.waitForTimeout(2500);
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); });
  const go = async id => { await page.evaluate(i => { location.hash = '#/' + i; }, id); await page.waitForTimeout(700); };

  await go('stock');
  const tiles = await page.evaluate(() => [...document.querySelectorAll('main .areagroup a.tile')].map(a => a.getAttribute('href')));
  ok(tiles.includes('#/order'), 'Stock shows one Order something tile');
  ok(!['#/orderlog', '#/tobuy', '#/allin', '#/listorder', '#/wantbook', '#/trends'].some(t => tiles.includes(t)), 'the ordering screens are behind it, not tiles of their own');
  ok(tiles.length <= 20, 'the Stock screen has at most 20 tiles (' + tiles.length + ')');

  await go('order');
  const ways = await page.evaluate(() => [...document.querySelectorAll('main .orderway-main')].map(a => a.getAttribute('href')));
  ok(ways.includes('#/wantbook') && ways.includes('#/listorder') && ways.includes('#/tobuy') && ways.includes('#/allin'), 'the door asks what you are ordering and links each kind (' + ways.join(' ') + ')');
  ok(await page.evaluate(() => /What are you ordering\?/.test(document.querySelector('main').innerText)), 'it asks "What are you ordering?"');

  await go('orderlog');
  ok(await page.evaluate(() => !!document.querySelector('main a.crumb[href="#/order"]')), 'a screen behind the door links back to it');
  await go('order');
  ok(await page.evaluate(() => !!document.querySelector('main a.crumb[href="#/stock"]')), 'the door links back to Stock');

  // A store with the book tools switched off (a café, a cleaning business) gets the door with only what it can use.
  await page.evaluate(() => { const S = SSApp.state(); S.mods[S.site] = S.mods[S.site] || {};
    ['wantbook', 'listorder', 'talkorder'].forEach(m => { S.mods[S.site][m] = { on: false, tiers: ['staff', 'lead', 'manager', 'owner'] }; }); SSApp.save(true); });
  await go('stock'); await go('order');
  const cafe = await page.evaluate(() => [...document.querySelectorAll('main .orderway-main')].map(a => a.getAttribute('href')));
  ok(!cafe.includes('#/wantbook') && !cafe.includes('#/listorder') && cafe.includes('#/allin'), 'with the book tools off, only what the store can use is offered (' + cafe.join(' ') + ')');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
