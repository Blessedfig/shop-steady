// Round 40 (Dec 19, zv192, zv191, zv185, zv194; council r83): one copy of a waiting question; a time fix the app wrote is not "your unsent message".

// Run: node tests/askdup40-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; });
  const r = await page.evaluate(() => { const n0 = SSApp.knowMine().length; const a = SSApp.knowAsk('Can I leave early Friday?'); const b = SSApp.knowAsk('can I leave early friday'); return [n0, SSApp.knowMine().length, a, b]; });
  ok(r[1] === r[0] + 1 && r[3] === false, 'the same waiting question from the Ask box is kept once: ' + JSON.stringify(r));
  ok(await page.evaluate(() => { const n = SSApp.knowMine().length; SSApp.knowAsk('TODAY: Can I leave early Friday?'); return SSApp.knowMine().length === n + 1; }), 'sent again as needed today, it goes through');
  // an app-written time fix
  await page.evaluate(() => { localStorage.setItem('ss-needowner-draft:' + SSApp.me(), JSON.stringify({ q: SSApp.startFixText('10:15'), urg: false, at: Date.now(), app: true })); location.hash = '#/needowner'; SSApp.route(); });
  await page.waitForTimeout(600);
  const t = await page.locator('main').innerText();
  ok(/Written for you: check it, then send/.test(t) && !/Your unsent message is back/.test(t), 'a time fix the app wrote says "Written for you", not "your unsent message"');
  ok(!/Maybe already decided/.test(t), 'and no unrelated "Maybe already decided" under a time fix');
  await page.evaluate(() => { localStorage.setItem('ss-needowner-draft:' + SSApp.me(), JSON.stringify({ q: 'Can I swap Saturday?', urg: false, at: Date.now() })); SSApp.route(); });
  await page.waitForTimeout(500);
  ok(/Your unsent message is back/.test(await page.locator('main').innerText()), 'a message they typed still says "Your unsent message is back"');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
