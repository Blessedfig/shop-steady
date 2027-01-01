// Round 16 (Dec 19, council r16): a pets / service animal starter (ADA two questions; pet rule is the owner's).
// Run: node tests/pets19-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/away'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.fill('main input[type=search]', 'dog'); await page.waitForTimeout(200);
  ok(await page.locator('button[data-sit="pets"]').isVisible(), 'searching "dog" finds the pets answer');
  await page.locator('button[data-sit="pets"]').click(); await page.waitForTimeout(400);
  const t = await page.locator('main').innerText();
  ok(/First decide: service animal or pet/.test(t) && /Is the dog needed because of a disability\?/.test(t) && /Never ask for papers/.test(t), 'service animal: decide first, only the two questions, no papers');
  ok(/emotional-support animal \(not a service animal under the ADA\)/.test(t) && /text the owner/.test(t) && !/hasn't written their own rule/.test(t), 'pet: starter, text the owner (staff: no "no rule yet" line, fixp1)');
  await shot('pets19');
  await page.evaluate(() => { location.hash = '#/ask'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.fill('textarea[aria-label="Your question"]', 'can a customer bring their dog in');
  await page.click('button:has-text("Ask")'); await page.waitForTimeout(400);
  ok(/Is the dog needed because of a disability/.test(await page.locator('.askmsg.bot').last().innerText()), 'Ask answers the pets steps');
  await page.evaluate(() => { location.hash = '#/needowner'; SSApp.route(); }); await page.waitForTimeout(400);
  await page.fill('textarea[aria-label="What do you need the owner for?"]', 'customer asking if she can bring her dog inside');
  await page.waitForTimeout(1000);
  const sug = await page.locator('main .readyans a').evaluateAll(as => as.map(a => a.getAttribute('href')));
  ok(sug[0] === '#/away/pets' && !sug.includes('#/away/refund'), 'I need the owner suggests the pets answer first: ' + sug.join(' '));
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
