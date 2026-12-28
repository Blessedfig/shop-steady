// Round 15 (Dec 19, council r10): "not written down yet" while Need a decision? had the answer (zv91 spill, zv93 package).
// How we do it here and I need the owner now point to the ready answer; search matches word starts, not insides.
// Run: node tests/readyans19-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/knowhow'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.fill('input[aria-label="Ask how we do something"]', 'a kid spilled hot cocoa on the books');
  await page.locator('main form button[type=submit]').first().click(); await page.waitForTimeout(400);
  let m = page.locator('main');
  if (!(await m.locator('.knowhit').count())) {
    ok(await m.locator('button', { hasText: 'Ask the owner to add it' }).isVisible(), 'How we do it here: Ask the owner stays first');
    ok(await m.locator('.readyans a[href="#/away/spill"]').isVisible(), 'How we do it here: no written answer points to the ready spill answer');
  } else ok(true, 'demo has a written how-to for this (skipped)');
  await shot('readyans19-knowhow');
  await page.evaluate(() => { location.hash = '#/needowner'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.fill('textarea[aria-label="What do you need the owner for?"]', 'driver wants me to sign for a package for the upstairs guest');
  await page.waitForTimeout(1000);
  ok(await m.locator('.readyans a[href="#/away/notours"]').count() === 1 && await m.locator('.readyans summary').first().isVisible(), 'I need the owner: typing shows the ready package answer');
  ok(await m.locator('button', { hasText: 'Send to the owner' }).isVisible(), 'I need the owner: sending is still one tap');
  await page.fill('textarea[aria-label="What do you need the owner for?"]', 'where is the spare key for the back room');
  await page.waitForTimeout(1000);
  ok(!(await m.locator('.readyans a[href="#/away/notours"]').count()), 'I need the owner: the suggestion follows the words');
  const f = q => page.evaluate(q => SSApp.findSituations(q).map(x => x.id), q);
  ok(!(await f('can I bring my pet')).includes('coupon'), 'search: "pet" no longer finds competitor (coupon)');
  ok((await f('I think someone is shoplifting')).includes('theft'), 'search: "shoplifting" still finds theft');
  ok((await f('dizz'))[0] === 'faint', 'search: a part-typed word still finds its answer');
  ok((await f('gift card balance'))[0] === 'giftcard', 'search: gift card balance first');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
