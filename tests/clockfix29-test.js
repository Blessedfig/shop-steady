// Round 29 (Dec 19, zv148, council r60): the clock card has "Forgot to clock in, or clocked in late?" that writes the
// time fix for the owner, shows a waiting fix, and a time fix doesn't count as "the owner was needed".
// Run: node tests/clockfix29-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'manager'; location.hash = '#/clock'; SSApp.route(); }); await page.waitForTimeout(1200);
  const link = page.locator('main .myclock .timefixlink').first();
  ok(await link.count() === 1, 'the clock card has the forgot-to-clock-in link');
  await link.click(); await page.waitForTimeout(500);
  ok((await page.evaluate(() => location.hash)) === '#/needowner' && /^TIME FIX: I forgot to clock in on .+I started at __/.test(await page.locator('main textarea').inputValue()), 'it opens I need the owner with the time fix written');
  await page.locator('main input[aria-label="Your real start time"]').fill('09:00'); await page.waitForTimeout(150);
  await page.evaluate(() => { const p = SSRamp.add({ who: SSApp.me(), tier: 'staff', track: 'week', start: new Date().toISOString().slice(0, 10), mode: 'new' }); SSApp.save(); });
  const needed = () => page.evaluate(() => { const a = SSApp.runWeek.wk(SSApp.runWeek.myWeek()).asks; return [a.length, a.filter(x => !x.timefix).length]; });
  const n0 = await needed();
  await page.locator('main button', { hasText: 'Send to the owner' }).click(); await page.waitForTimeout(400);
  const n1 = await needed(); ok(n1[0] === n0[0] + 1 && n1[1] === n0[1], 'a time fix is logged but not counted as "the owner was needed": ' + JSON.stringify([n0, n1]));
  // round 35 (zv174, council r76): clocked out after sending: say what to do next
  ok(await page.locator('.toast button', { hasText: 'Clock in now' }).count() === 1 && /Still working\? Clock in now/.test(await page.locator('body').innerText()), 'after the fix: "Still working? Clock in now", one tap away');
  // round 36 (zv175, council r77): the button clocks in for real
  await page.locator('.toast button', { hasText: 'Clock in now' }).click(); await page.waitForTimeout(700);
  ok(await page.evaluate(() => { const c = SSApp.clockState(); return !!(c && c.in); }) && (await page.evaluate(() => location.hash)) === '#/clock', '"Clock in now" clocks you in and shows the clock');
  ok(/Clocked in at .+The owner moves your start back/.test(await page.locator('body').innerText()), 'and says so, with the start fix still coming');
  await page.evaluate(() => { location.hash = '#/clock'; SSApp.route(); }); await page.waitForTimeout(1200);
  const w = page.locator('main .myclock .timefixwait');
  ok(await w.count() === 1 && /Waiting for the owner/.test(await w.innerText()) && /I started at 9:00 AM/.test(await w.innerText()) && /A manager can't fix their own time|The owner OKs a manager's own time/.test(await w.innerText()), 'the clock card shows the waiting fix');
  ok(await page.locator('main .myclock .timefixlink').count() === 0, 'while one waits, no second fix link (no duplicate by accident)');
  const sc = await page.evaluate(() => { const r = SSApp.runWeek.score(SSApp.runWeek.myWeek()); return JSON.stringify(r); });
  ok(/1 time fix sent \(not counted\)/.test(sc), 'the scorecard shows time fixes on their own: ' + sc.slice(0, 0));
  await shot('clockfix29');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
