// Round 41 (Dec 19, 6 bots; council r86): real customer orders count toward the Day 4 job.

// Run: node tests/ordertick41-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; (SSApp.state().wants || { list: [] }).list = []; SSRamp.add({ who: SSApp.me(), tier: 'staff', track: 'week', start: new Date().toISOString().slice(0, 10), mode: 'new' }); SSApp.save(); SSApp.route = () => { document.querySelector('main').replaceChildren(SSApp.quickJot()); }; SSApp.route(); });
  await page.waitForTimeout(300);
  const done = () => page.evaluate(() => { const p = SSApp.runWeek.myWeek(); const st = SSRamp.status(p); return JSON.stringify(st); });
  const box = page.locator('input[aria-label="A customer wants"]').first();
  const before = await done();
  await box.fill('does anyone have the new Wimpy Kid'); await box.press('Enter'); await page.waitForTimeout(400);
  const nb = page.locator('main button:visible', { hasText: 'No, save it as a note' }); if (await nb.count()) { await nb.first().click(); await page.waitForTimeout(400); }
  ok(/Training: add the name and phone \(or a date or deposit\) to count as taking an order/.test(await page.locator('body').innerText()), 'a note with no name or phone says what would count');
  ok((await done()) === before, 'and it does not count: ' + before);
  await page.evaluate(() => SSApp.route());
  await box.fill('The Book Thief for Ellen 715-555-0140'); await box.press('Enter'); await page.waitForTimeout(500);
  const after = await done();
  ok(after !== before, 'title + name + phone counts toward the week: ' + before + ' -> ' + after);
  ok(!/Training: add the name/.test(await page.locator('.toast', { hasText: 'Book Thief' }).innerText()), 'and that save has no training line');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
