// Round 39 (Dec 19, zv181, zv184, zv190; council r82): Home says when a question waits or an answer came back.

// Run: node tests/askhome39-test.js [screenshot folder]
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
  const home = async () => { await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/home'; SSApp.route(); }); await page.waitForTimeout(500); return page.locator('main a.tile[href="#/needowner"]').first(); };
  let tile = await home();
  const base = await tile.innerText();
  ok(!/waiting|answer for you/.test(base), 'no questions: no badge');
  await page.evaluate(() => SSApp.ownerAsk('Can I take Sunday off?'));
  tile = await home();
  ok(/1 question sent, waiting for the owner/.test(await tile.innerText()) && /I need the owner, 1 question sent, waiting for the owner/.test(await tile.getAttribute('aria-label')), 'one waiting: the Home tile says so, also to screen readers');
  const n0 = await page.evaluate(() => SSApp.knowMine().length);
  await page.evaluate(() => SSApp.ownerAsk('can I take sunday off?'));
  ok((await page.evaluate(() => SSApp.knowMine().length)) === n0 && /already waiting/.test(await page.locator('body').innerText()), 'the same question again is not added twice');
  await page.evaluate(() => { const a = SSApp.knowMine()[0]; a.done = 'dismissed'; SSApp.save(); });
  tile = await home();
  ok(/🔔 1 answer for you/.test(await tile.innerText()) && (await tile.locator('.badge.hot').count()) === 1, 'answered: "🔔 1 answer for you", highlighted');
  await page.evaluate(() => { location.hash = '#/needowner'; SSApp.route(); }); await page.waitForTimeout(500);
  ok(/Closed by the owner/.test(await page.locator('main').innerText()), '"Not needed" reads "Closed by the owner"');
  tile = await home();
  ok(!/answer for you/.test(await tile.innerText()), 'after looking at My questions the badge goes away');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
