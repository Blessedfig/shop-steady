// Run: node tests/asyncredraw55-test.js
// Round 55 (zv251, zv253, zv254, council r112): screens that draw after a short wait (Get loan-ready, Household money)
// lost open sections, ticks and half-typed numbers when the app redrew them (a save or an account sync).
//   A. Get loan-ready: "7. What to gather" stays open across a redraw, and a tick counts
//   B. Household money: a number half-typed when a sync redraw lands is still in its box, with the cursor in it
//   C. fast Tab typing across Household money boxes keeps every number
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
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view') && SSApp.allLoaded && SSApp.allLoaded());
  const go = hash => page.evaluate(h => { const A = window.SSApp; A.state().tier = 'owner'; A.save(true); location.hash = h; A.route(); }, hash);
  const syncRedraw = () => page.evaluate(() => { SSApp.keepTyped = true; SSApp.route(); });

  // A
  await go('#/loanready'); await page.waitForTimeout(600);
  await page.locator('#lr-gather > summary').click(); await page.waitForTimeout(200);
  await page.locator('#lr-gather input[type=checkbox]').first().check(); await page.waitForTimeout(100);
  await syncRedraw(); await page.waitForTimeout(700);
  ok(await page.locator('#lr-gather').evaluate(d => d.open), 'A: "What to gather" stays open after a redraw');
  ok(/1 of \d+ ready/.test(await page.locator('#lr-gather').innerText()), 'A: the tick counts (1 of N ready)');
  await page.locator('#lr-gather input[type=checkbox]').nth(1).check(); await syncRedraw(); await page.waitForTimeout(700);
  ok(await page.locator('#lr-gather').evaluate(d => d.open) && /2 of \d+ ready/.test(await page.locator('#lr-gather').innerText()), 'A: a second tick, redraw again: still open, 2 ticked');

  // B
  await go('#/household'); await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Start with the usual list' }).click(); await page.waitForTimeout(400);
  const amt = n => page.locator('main label:has-text("Amount ($)") input').nth(n);
  await amt(0).click(); await page.keyboard.type('45');
  await syncRedraw(); await page.waitForTimeout(700);
  const b1 = await page.evaluate(() => { const el = document.activeElement; return el && el.tagName === 'INPUT' ? el.value : null; });
  ok(b1 === '45', 'B: the half-typed number is still in the box with the cursor (' + b1 + ')');
  await page.keyboard.type('0'); await page.keyboard.press('Tab'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => SSApp.state().household.costs[0].amt) === 450, 'B: typing goes on and saves 450');

  // C: fast Tab typing
  const vals = ['1200', '180', '600', '240'];
  await amt(1).click();
  const onAmount = () => page.evaluate(() => { const el = document.activeElement; return !!(el && el.type === 'number' && el.closest('label') && /Amount/.test(el.closest('label').textContent)); });
  for (const v of vals) { await page.keyboard.type(v); for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); if (await onAmount()) break; } }
  await page.waitForTimeout(800);
  const got = await page.evaluate(() => SSApp.state().household.costs.slice(1, 5).map(x => x.amt));
  if (process.env.DBG) console.log(JSON.stringify(await page.evaluate(() => SSApp.state().household.costs.slice(0, 6))));
  ok(JSON.stringify(got) === '[1200,180,600,240]', 'C: fast Tab typing keeps every number (' + JSON.stringify(got) + ')');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
