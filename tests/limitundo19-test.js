// Round 17 (Dec 19, council r19): the limit button says it tells the owner, and a decision can be taken back (shown as undone).
// Run: node tests/limitundo19-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/away/discount'; SSApp.route(); }); await page.waitForTimeout(500);
  const ans = page.locator('.away-ans');
  ok(await ans.locator('button', { hasText: /^Check and tell the owner$/ }).count() === 1 && /writes your decision on the owner's list/.test(await ans.innerText()), 'the button says it tells the owner, with a line before it');
  await ans.locator('input[aria-label="Discount in percent"]').fill('5');
  await ans.locator('button', { hasText: /^Check and tell the owner$/ }).click(); await page.waitForTimeout(300);
  const n0 = await page.evaluate(() => { const s = SSApp.state(); return s.handbook[s.site].awayLog.filter(x => !x.undone).length; });
  await ans.locator('button', { hasText: 'Not doing it? Undo' }).click(); await page.waitForTimeout(300);
  ok(/Undone\. The owner sees it was taken back\./.test(await ans.innerText()), 'Undo right on the result');
  const e = await page.evaluate(() => { const s = SSApp.state(); return s.handbook[s.site].awayLog[0]; });
  ok(e && e.undone && e.amt === 5, 'the entry is kept, marked taken back (not deleted)');
  ok(await page.evaluate(() => { const s = SSApp.state(); return s.handbook[s.site].awayLog.filter(x => !x.undone).length; }) === n0 - 1, 'it no longer counts as a decision');
  await page.evaluate(() => { SSApp.route(); }); await page.waitForTimeout(300);
  ok(/Taken back/.test(await page.locator('main section[aria-label="What you asked or decided today"]').innerText()), 'What you asked or decided today shows it as taken back');
  await shot('limitundo19');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
