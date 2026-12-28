// Round 16 (Dec 19, council r15): on a 320px phone the next What-if opens at the top with focus on its question.
// Run: node tests/whatifscroll19-test.js [screenshot folder]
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 320, height: 568 }, hasTouch: true });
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/room/whatifs'; SSApp.route(); }); await page.waitForTimeout(400);
  ok(await page.evaluate(() => window.scrollY) < 50, 'the first question does not jump the page on arrival');
  const locks = await page.evaluate(() => SSApp.runWeek.ROOMS.whatifs.locks.map(l => l.a[0]));
  for (let i = 0; i < 3; i++) {
    await page.locator('.rw-choices button', { hasText: locks[i].slice(0, 40) }).first().click(); await page.waitForTimeout(200);
    await page.locator('main button', { hasText: /^Next$/ }).first().scrollIntoViewIfNeeded();
    await page.locator('main button', { hasText: /^Next$/ }).first().click(); await page.waitForTimeout(700);
    const r = await page.evaluate(() => { const q = document.querySelector('main .rw-lock .rw-q'); const b = q.getBoundingClientRect(); return { top: b.top, focus: document.activeElement === q, t: q.textContent }; });
    ok(r.top >= -2 && r.top < 200 && r.focus, 'What-if ' + (i + 2) + ' opens at the top with focus on its question (top ' + Math.round(r.top) + ')');
  }
  await shot('whatifscroll19');
  const cash = await page.evaluate(() => SSApp.ringSteps.cash.join(' '));
  ok(/or show each bill and coin/.test(cash) && /show them the screen/.test(cash), 'cash steps: say or show the change, point to the receipt question');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
