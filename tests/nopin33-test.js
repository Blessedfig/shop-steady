// Round 33 (Dec 19, zv164, zv163; council r70): no PIN can still send a stop time; Undo messages close on a page change.

// Run: node tests/nopin33-test.js [screenshot folder]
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
  let pinAns = '3333'; // the sample manager PIN
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(pinAns) : d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.evaluate(() => { localStorage.setItem('shop-steady-shared', '1'); SSApp.state().tier = 'staff'; location.hash = '#/clock'; SSApp.route(); }); await page.waitForTimeout(1200);
  const stop = page.locator('main .nopinstop');
  ok(await stop.count() === 1, 'the PIN pad offers "Done for today and no PIN? Send my stop time to the owner"');
  await stop.click(); await page.waitForTimeout(800);
  const q = page.locator('main textarea[aria-label="What do you need the owner for?"]');
  ok((await page.evaluate(() => location.hash)) === '#/needowner' && /I stopped at __/.test(await q.inputValue()), 'it opens I need the owner with the stop-time message');
  const t = page.locator('main input.bigtime');
  ok(await t.isVisible() && (await t.getAttribute('aria-label')) === 'The time you stopped working', 'the time picker asks for the stop time');
  // anchor 2 (a10): a no-PIN stop time asks who you are first
  const who = page.locator('main select[aria-label="Who are you?"]');
  if (await who.count()) { await who.selectOption({ index: 1 }); await page.waitForTimeout(200); }
  await page.locator('main button', { hasText: 'Send to the owner' }).first().click(); await page.waitForTimeout(300);
  ok(/Pick the time you stopped first/.test(await page.locator('body').innerText()), 'Send waits until the time is picked');
  await t.fill('17:30'); await page.waitForTimeout(200);
  ok(/I stopped at 5:30 PM/.test(await q.inputValue()), 'the picked time goes into the message');
  await page.locator('main button', { hasText: 'Send to the owner' }).first().click(); await page.waitForTimeout(500);
  ok(/The owner fixes your time/.test(await page.locator('body').innerText()), 'after Send it says the owner fixes the time');
  ok(await page.evaluate(() => (SSApp.knowMine ? SSApp.knowMine() : []).some(a => /I stopped at 5:30 PM/.test(a.q))), 'the stop time is on the owner\'s list');
  await page.evaluate(() => localStorage.removeItem('shop-steady-shared'));
  // Undo messages close when the page changes
  await page.evaluate(() => { location.hash = '#/home'; SSApp.route(); }); await page.waitForTimeout(500);
  await page.evaluate(() => SSApp.undoToast('Saved a hold.', () => {}, 20000, 'Undo')); await page.waitForTimeout(1700);
  await page.evaluate(() => { location.hash = '#/cwant'; }); await page.waitForTimeout(400);
  ok(await page.locator('.toast', { hasText: 'Saved a hold.' }).count() === 0, 'an Undo message closes when the page changes');
  await page.evaluate(() => { SSApp.undoToast('Saved and opened.', () => {}, 20000, 'Undo'); location.hash = '#/pickup'; }); await page.waitForTimeout(400);
  ok(await page.locator('.toast', { hasText: 'Saved and opened.' }).count() === 1, 'a save that opens its own page keeps its Undo');
  await shot('nopin33');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
