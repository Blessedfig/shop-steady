// Round 14 (Dec 19, zv90): a practice room counts as soon as the last answer is in, even if Finish is never tapped
// (the scorecard said "What-ifs not tried" after 5 of 5). Run: node tests/roomkeep19-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; const p = SSRamp.add({ who: SSApp.me(), tier: 'staff', track: 'week', start: new Date().toISOString().slice(0, 10), mode: 'new' }); SSApp.save(); window._pid = p.id; });
  const row = async () => { await page.evaluate(() => { location.hash = '#/runweek/' + window._pid; SSApp.route(); }); await page.waitForTimeout(400);
    return ((await page.locator('main').innerText()).match(/What-ifs (not tried|best \d of 5)/) || [''])[0]; };
  ok(await row() === 'What-ifs not tried', 'a new week starts with What-ifs not tried');
  for (const r of ['whatifs', 'sale', 'closing']) { // round 15 (zv91, zv92, zv94): a stray "null" under the room's intro
    await page.evaluate(r => { location.hash = '#/room/' + r; SSApp.route(); }, r); await page.waitForTimeout(300);
    ok(!/\bnull\b/.test(await page.locator('main').innerText()), r + ' room shows no stray "null"'); }
  await page.evaluate(() => { location.hash = '#/room/whatifs'; SSApp.route(); }); await page.waitForTimeout(300);
  const locks = await page.evaluate(() => SSApp.runWeek.ROOMS.whatifs.locks.map(l => l.a[0]));
  for (let i = 0; i < locks.length; i++) {
    await page.locator('.rw-choices button', { hasText: locks[i].slice(0, 40) }).first().click(); await page.waitForTimeout(150);
    if (i + 1 < locks.length) { await page.locator('main button', { hasText: /^Next$/ }).first().click(); await page.waitForTimeout(150); }
  }
  ok(/Right so far: 5 of 5/.test(await page.locator('main').innerText()), 'all five answered right, Finish not tapped');
  ok(await page.locator('main .rw-saved').isVisible(), 'the last answer shows Score saved, so leaving early is safe');
  await shot('roomkeep19-last');
  ok(await row() === 'What-ifs best 5 of 5', 'the week counts What-ifs 5 of 5 without tapping Finish');
  await page.evaluate(() => { location.hash = '#/room/whatifs'; SSApp.route(); }); await page.waitForTimeout(300);
  await page.locator('main button', { hasText: /^Finish$/ }).first().click(); await page.waitForTimeout(300);
  ok(/5 of 5 right/.test(await page.locator('main').innerText()), 'Finish still shows the results');
  ok(await page.evaluate(() => SSApp.runWeek.wk(SSRamp.plans ? SSRamp.plans().find(p => p.id === window._pid) : SSApp.runWeek.myWeek()).rooms.whatifs.tries) === 1, 'counted once, not twice');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
