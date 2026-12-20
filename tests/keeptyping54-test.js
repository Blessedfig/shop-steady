// Run: node tests/keeptyping54-test.js
// Round 54 (zv247, zv248, zv250, council r110): typed answers were lost on the owner money screens.
//   A. Household money: type an amount, click straight into the next box and type: both amounts stay (the first box's
//      save redraws the screen; the second box must keep focus and what was typed), even typed fast across 3 boxes
//   B. a box still being typed in is saved when the app is hidden or closed (reload keeps it)
//   C. a pause while typing saves the box without losing the cursor
//   D. Business plan: the answer being typed at reload is still there
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/json', '.png':'image/png', '.svg':'image/svg+xml', '.webp':'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  await ctx.route('https://shop.test/**', r => { const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' }); r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }); });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  const go = hash => page.evaluate(h => { const A = window.SSApp; A.state().tier = 'owner'; A.save(true); location.hash = h; A.route(); }, hash);
  const ready = () => page.waitForFunction(() => window.SSApp && window.SSApp.allLoaded && window.SSApp.allLoaded());

  // A. three boxes typed one after another, clicking straight from one into the next
  await ready(); await go('#/household'); await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Start with the usual list' }).click(); await page.waitForTimeout(300);
  const amt = n => page.locator('main label:has-text("Amount ($)") input').nth(n);
  await amt(0).click(); await page.keyboard.type('450');
  await amt(1).click(); await page.keyboard.type('100');
  await amt(2).click(); await page.keyboard.type('250');
  const focused = await page.evaluate(() => { const el = document.activeElement; return el && el.value; });
  ok(focused === '250', 'A: still in the third box with what was typed (' + focused + ')');
  await page.locator('main h1, main h2').first().click(); await page.waitForTimeout(400);
  const saved = await page.evaluate(() => SSApp.state().household.costs.slice(0, 3).map(x => x.amt));
  ok(JSON.stringify(saved) === '[450,100,250]', 'A: all three amounts saved (' + JSON.stringify(saved) + ')');

  // B. typed, then the app is hidden (phone locked / reload): saved without leaving the box
  await amt(3).click(); await page.keyboard.type('600');
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState; });
  const d3 = await page.evaluate(() => SSApp.state().household.costs[3].amt);
  ok(d3 === 600, 'B: the box being typed in is saved when the app is hidden (' + d3 + ')');
  await amt(4).click(); await page.keyboard.type('75');
  await page.reload(); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view')); await ready(); await page.waitForTimeout(400);
  const d4 = await page.evaluate(() => SSApp.state().household.costs[4].amt);
  ok(d4 === 75, 'B: the box being typed in is saved on reload (' + d4 + ')');

  // C. a pause saves; the cursor stays in the box and typing goes on
  await go('#/household'); await page.waitForTimeout(400);
  await amt(5).click(); await page.keyboard.type('12');
  await page.waitForTimeout(2600);
  const mid = await page.evaluate(() => SSApp.state().household.costs[5].amt);
  ok(mid === 12, 'C: a 2-second pause saves the box (' + mid + ')');
  await page.keyboard.type('3'); await page.locator('main h1, main h2').first().click(); await page.waitForTimeout(300);
  const end = await page.evaluate(() => SSApp.state().household.costs[5].amt);
  ok(end === 123, 'C: typing goes on in the same box after the save (' + end + ')');

  // D. Business plan answer being typed at reload
  await go('#/bizplan'); await page.waitForTimeout(500);
  const pick = page.getByRole('radio', { name: /A loan/ }).first();
  if (await pick.count()) { await pick.click(); await page.waitForTimeout(300); }
  await page.locator('#bp-sections summary').first().click(); await page.waitForTimeout(300);
  const ta = page.locator('main textarea:visible').first();
  if (await ta.count()) {
    await ta.click(); await page.keyboard.type('Fix the roof over the back room');
    await page.reload(); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view')); await ready(); await page.waitForTimeout(500);
    const back = await page.evaluate(() => JSON.stringify(SSApp.state()).includes('Fix the roof over the back room'));
    ok(back, 'D: Business plan answer typed right before reload is kept');
  } else ok(false, 'D: found a Business plan answer box');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
