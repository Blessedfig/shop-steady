// Round 12 (council-backed, 4 of 6 testers): once a surprise box is started, who it is from shows as plain text
// ("From: Ingram" + Change), not a second identical question; with no name it offers "Add who it's from".
// Run: node tests/fromline12-test.js [screenshot folder]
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
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForTimeout(800);
  const text = () => page.locator('main').innerText();
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;

  // a fresh surprise box
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.receiving = (S.receiving || []).filter(x => x.site !== S.site); SSApp.save(true);
    if (window.SSAllIn) SSAllIn.expected = () => []; location.hash = '#/checkin'; SSApp.route(); });
  await page.waitForTimeout(400);
  await page.fill('input[aria-label="Who the box is from"]', 'Ingram');
  await page.fill('input[aria-label="Who the box is from"]', 'Ingram');
  await page.locator('button', { hasText: 'Start checking it in' }).first().click(); await page.waitForTimeout(500);
  let t = await text();
  ok(/From:\s*Ingram/.test(t), 'started box shows "From: Ingram" as text');
  ok(!/Who is it from\?/.test(t), 'the question is not asked a second time');
  ok(await page.locator('button', { hasText: 'Change' }).count() > 0, 'a Change button is there');
  await shot('fromline12-started');
  await page.locator('.fromline button', { hasText: 'Change' }).click(); await page.waitForTimeout(200);
  ok(await page.inputValue('.fromline input') === 'Ingram', 'Change opens the field with the saved name');
  await page.fill('.fromline input', 'Faire'); await page.locator('button', { hasText: "Save who it's from" }).click(); await page.waitForTimeout(200);
  t = await text();
  ok(/From:\s*Faire/.test(t), 'the changed name shows');
  ok(await page.evaluate(() => SSApp.state().receiving.find(x => x.surprise).ven) === 'Faire', 'and is saved on the box');
  await page.reload(); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view')); await page.waitForTimeout(600);
  ok(/From:\s*Faire/.test(await text()), 'kept after a reload');
  // no name given: offers to add one
  await page.evaluate(() => { location.hash = '#/checkin'; SSApp.route(); }); await page.waitForTimeout(400);
  const det = page.locator('details.surprisebox'); if (!(await det.getAttribute('open') !== null)) await det.locator('summary').click();
  await page.locator('button', { hasText: 'Start checking it in' }).first().click(); await page.waitForTimeout(300);
  // Dec 27 anchor 13 (a12): with no name it first stays on the screen; a box with no label still starts
  await page.locator('.fromneed button', { hasText: 'No name on it? Start anyway' }).click(); await page.waitForTimeout(500);
  t = await text();
  ok(/From:\s*not written yet/.test(t) && /Add who it's from/.test(t), 'no name: says so and offers to add it');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
