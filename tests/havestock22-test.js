// Round 22 (Dec 19, zv119, council r35): "Do we have it?" answers from the store's stock list (count, section,
// price), on Customer wants and in the ? box, and always says to check the shelf. Run: node tests/havestock22-test.js [shots]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/cwant'; SSApp.route(); }); await page.waitForTimeout(600);
  const box = page.locator('input[aria-label="Do we have it? Title, author or ISBN"]');
  ok(await box.count() === 1, 'Customer wants has a "Do we have it?" box for staff');
  await box.fill('little women'); await page.waitForTimeout(700);
  let t = await page.locator('[aria-label="Do we have it?"]').innerText();
  ok(/Little Women/.test(t) && /2 in stock/.test(t) && /Fiction/.test(t) && /not a live count/.test(t) && /check the shelf/.test(t), 'it shows our count and section, and says to check the shelf: ' + t.replace(/\n/g, ' / ').slice(0, 200));
  await shot('havestock22');
  await box.fill('9780000000200'); await page.waitForTimeout(700);
  ok(/Spy x Family/.test(await page.locator('[aria-label="Do we have it?"]').innerText()), 'an ISBN finds it too');
  await box.fill('Lonesome Dove'); await page.waitForTimeout(700);
  t = await page.locator('[aria-label="Do we have it?"]').innerText();
  ok(/Not in our stock list/.test(t) && await page.locator('[aria-label="Do we have it?"] a[href="#/wantbook"]').count() === 1, 'not found: check the shelf once, then A book we don\'t have');
  await page.evaluate(() => { SSApp.state().inv[SSApp.state().site].push({ isbn: '9780000009999', t: 'Lonesome Dove', a: 'Larry McMurtry', cat: 'Western', have: 0, price: 19.99, cost: 9, vendor: 'Secret Vendor' }); });
  await box.fill('Lonesome Dove'); await page.waitForTimeout(700);
  t = await page.locator('[aria-label="Do we have it?"]').innerText();
  ok(/0 in stock on the list: check the shelf once/.test(t) && !/Secret Vendor|9\.00/.test(t), 'on the list with 0: says check the shelf once; no cost or vendor shown');
  await page.evaluate(() => { const L = SSApp.state().inv[SSApp.state().site]; L.splice(L.findIndex(x => x.t === 'Lonesome Dove'), 1); });
  const ask = q => page.evaluate(async q => { const r = await SSJune.answer(q); return { t: r.t || '', acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : '']) }; }, q);
  let r = await ask('do you have Little Women?');
  ok(/Our stock list says/.test(r.t) && /2 in stock/.test(r.t) && /check the shelf/.test(r.t), 'the ? box answers from the stock list: ' + r.t.replace(/\n/g, ' / '));
  r = await ask('do we have Lonesome Dove');
  ok(/Not in our stock list \("Lonesome Dove"\)/.test(r.t) && r.acts.some(a => a[1] === '#/wantbook'), 'and says when it is not in the list: ' + r.t.replace(/\n/g, ' / ').slice(0, 120));
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
