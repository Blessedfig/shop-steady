// Round 13 (Dec 19, council): "Something else" says "No rule for exactly this yet" when only word matches turn up
// (they show as "maybe related"), and a package for someone else (upstairs guest) has its own starter answer.
// Run: node tests/nomatch19-test.js [screenshot folder]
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
  const text = () => page.locator('main').innerText();
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/away'; SSApp.route(); }); await page.waitForTimeout(500);
  // search finds the new starter
  await page.fill('input[aria-label="Find what\'s going on"]', 'signature'); await page.waitForTimeout(200);
  ok(await page.locator('button[data-sit="notours"]').isVisible(), 'searching "signature" finds A package that isn\'t for the store');
  await page.locator('button[data-sit="notours"]').click(); await page.waitForTimeout(500);
  let t = await text();
  ok(/Don't sign for it unless the owner has said staff may/.test(t) && /Follow this\. It.s the standard way/.test(t), 'starter answer: don\'t sign unless the owner said so, marked for the owner to confirm');
  await shot('nomatch19-notours');
  // Something else with a question nothing covers
  await page.evaluate(() => { location.hash = '#/away/other'; SSApp.route(); }); await page.waitForTimeout(500);
  await page.fill('input[placeholder="What do you need to know?"]', 'Can a customer bring their own mug and sit for an hour reading in the back corner');
  await page.locator('button', { hasText: /^Ask$/ }).last().click(); await page.waitForTimeout(500);
  t = await text();
  ok(/No rule for exactly this yet/.test(t) && /Written down for the owner/.test(t) && /If it can't wait/.test(t), 'no exact rule: says so plainly');
  ok(!/Here's how the store does it/.test(t) || /Maybe related/.test(t), 'word matches are shown only as "maybe related"');
  await shot('nomatch19-else');
  // Ask routes the guest package to the starter
  const loc = await page.evaluate(() => { const l = SSApp.askLocal('a driver wants me to sign for a box for the upstairs guest'); return l && l.href; });
  ok(loc === '#/away/notours', 'Ask sends a guest package question to the new answer');
  const box = await page.evaluate(() => { const l = SSApp.askLocal('a box nobody expected came, do I sign'); return l && l.href; });
  ok(box !== '#/away/notours', 'an unexpected store delivery is not mistaken for someone else\'s package');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
