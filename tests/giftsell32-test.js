// Round 32 (Dec 19, zv162, council r67): selling a gift card has steps; "Hold X for Mr Lee" leaves "for" out of the title.

// Run: node tests/giftsell32-test.js [screenshot folder]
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
  const rd = t => page.evaluate(t => { const s = SSApp.jotShorthand ? SSApp.jotShorthand(t) : t; const o = SSApp.orderFrom(s); return { ask: SSApp.holdTitle(o.ask), name: o.name, contact: o.contact }; }, t);
  let r = await rd('hold Fourth Wing for Mr Lee 715-555-0199 till tomorrow');
  ok(r.ask === 'Fourth Wing' && r.name === 'Mr Lee' && r.contact === '715-555-0199', '"Hold Fourth Wing for Mr Lee 715…" leaves "for" out of the title: ' + JSON.stringify(r));
  r = await rd('A Gift for Ann, Bo 715-555-0101');
  ok(/A Gift for Ann/.test(r.ask), 'a title with "for" inside it stays whole: ' + JSON.stringify(r));
  const routes = await page.evaluate(() => ['customer wants to buy a $25 gift card', 'how do we sell a gift card', 'how much is left on my gift card', 'can I use my gift card today'].map(q => (SSApp.askLocal(q) || {}).href || 'none'));
  ok(routes[0] === '#/ringup/giftcard' && routes[1] === '#/ringup/giftcard' && routes[2] !== '#/ringup/giftcard' && routes[3] !== '#/ringup/giftcard', 'Ask sends selling a gift card to the steps, and using one elsewhere (' + routes.join(' ') + ')');
  await page.evaluate(() => { location.hash = '#/ringup/giftcard'; SSApp.route(); }); await page.waitForTimeout(500);
  const gift = page.locator('main #giftcard');
  ok(await gift.count() === 1 && await gift.evaluate(d => d.open) && /Custom sale/.test(await gift.innerText()) && /Charge taxes OFF/.test(await gift.innerText()), 'Ring up a sale opens "Sell a gift card" with the custom-sale steps');
  ok(/owner|Store rules|starting/i.test(await gift.locator('.starter-mark').innerText()), 'the steps are marked as a starter for the owner to confirm');
  // round 34 (council r74): a shortcut row under the title
  await page.evaluate(() => { location.hash = '#/ringup'; SSApp.route(); }); await page.waitForTimeout(500);
  const jump = page.locator('main nav.ringjump a');
  ok((await jump.allInnerTexts()).join('|') === '↩️ Return or refund|🎫 Sell a gift card|💰 Take a deposit|🏷️ Discount|💳 Card reader trouble', 'Ring up a sale has Return or refund, Sell a gift card and Take a deposit at the top');
  await jump.first().click(); await page.waitForTimeout(500);
  ok((await page.evaluate(() => location.hash)) === '#/away/refund' && /Did they buy it here/.test(await page.locator('main').innerText()), 'Return or refund opens the refund card');
  await page.locator('main .backsale').click(); await page.waitForTimeout(400);
  ok((await page.evaluate(() => location.hash)) === '#/ringup', 'round 35: the refund card has "Back to the sale"');
  await page.evaluate(() => { location.hash = '#/away'; SSApp.route(); }); await page.waitForTimeout(500);
  await page.fill('main input[aria-label="Find what\'s going on"], main label.f input', 'gift card');
  await page.waitForTimeout(200);
  ok(await page.locator('main .gifthint').isVisible(), 'Need a decision? search for "gift card" points to the selling steps');
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/home'; SSApp.route(); }); await page.waitForTimeout(600);
  await page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); }); await page.waitForTimeout(300);
  const box = page.locator('input[aria-label="A customer wants"]').first();
  const n0 = await page.evaluate(() => (SSApp.state().wants || { list: [] }).list.length);
  await box.fill('gift card $25'); await box.press('Enter'); await page.waitForTimeout(300);
  ok(await page.locator('.giftask').first().isVisible() && (await page.evaluate(() => (SSApp.state().wants || { list: [] }).list.length)) === n0, 'the customer-wants box asks "A gift card?" instead of saving a note');
  await page.locator('.giftask a', { hasText: 'Sell a gift card' }).first().click(); await page.waitForTimeout(500);
  ok((await page.evaluate(() => location.hash)) === '#/ringup/giftcard', 'and one tap opens the selling steps');
  await shot('giftsell32');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
