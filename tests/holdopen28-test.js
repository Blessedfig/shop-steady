// Round 28 (Dec 19, zv145, council r56): the "A hold?" box stays open, with what was typed in it, when a background
// sync redraws the screen; the hold-limit warning says OK once a deposit is typed.
// Run: node tests/holdopen28-test.js [screenshot folder]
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 393, height: 852 }, hasTouch: true });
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
  await page.evaluate(() => { location.hash = '#/jot/hold'; SSApp.route(); }); await page.waitForTimeout(600);
  const inp = l => page.locator(`main [aria-label="${l}"]:visible`).first();
  const box = () => page.locator('main [data-keepopen="hold-page"]');
  await inp('What do they want').fill('Iron Flame - hold until Saturday next week');
  await inp('Customer name (optional)').fill('Ayaan');
  await inp('Phone or email (optional)').fill('555-0388');
  // pass 7/8: with name and phone typed, Save now saves the hold at once unless something needs a check; a date past
  // the store's hold limit (typed in the page's own Hold until box) is such a check, so the hold box opens
  await inp('Hold until').fill(await page.evaluate(() => SSApp.addDays(new Date().toISOString().slice(0, 10), 9)));
  await page.locator('main button:visible', { hasText: /^Save$/ }).first().click(); await page.waitForTimeout(400);
  ok(await box().isVisible(), 'Save opens the hold box (date past the limit)');
  await inp('Hold for (name)').fill('Ayaan Ali');
  await inp('Hold until').fill(await page.evaluate(() => SSApp.addDays(new Date().toISOString().slice(0, 10), 9)));
  await inp('Hold until').dispatchEvent('change');
  await inp('Deposit taken, in dollars').fill('5'); await page.waitForTimeout(200);
  ok(/with a deposit: OK/.test(await box().innerText()) && !/ask for a deposit/.test(await box().innerText()), 'with a deposit typed, the limit warning says OK');
  // a background sync redraw of the same screen (sync.js refresh)
  await page.evaluate(() => { document.activeElement.blur(); SSApp.keepTyped = true; SSApp.route(); }); await page.waitForTimeout(500);
  ok(await box().isVisible(), 'the hold box is still open after a sync redraw');
  ok((await inp('Hold for (name)').inputValue()) === 'Ayaan Ali', 'the name typed in the box is kept');
  ok((await inp('Deposit taken, in dollars').inputValue()) === '5', 'the deposit typed in the box is kept');
  ok(/with a deposit: OK/.test(await box().innerText()), 'and the note still reads the deposit');
  const n0 = await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length);
  await box().locator('button', { hasText: 'Save as a hold' }).click(); await page.waitForTimeout(400);
  const last = await page.evaluate(() => { const l = (SSApp.state().wants || {}).list || []; return { n: l.length, x: l[0] }; });
  ok(last.n === n0 + 1 && last.x.hold && last.x.paid === 5 && /Ayaan Ali/.test(last.x.name || ''), 'Save as a hold saves it with the deposit and name');
  await shot('holdopen28');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
