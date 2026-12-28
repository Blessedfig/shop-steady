// Round 46 (Dec 19, zv215; council r96): the Home "A customer wants" box keeps what was typed when you leave and come back.

// Run: node tests/homekeep46-test.js [screenshot folder]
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
  const home = () => page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.route = () => { document.querySelector('main').replaceChildren(SSApp.quickJot()); }; SSApp.route(); });
  await home(); await page.waitForTimeout(300);
  const B = 'input[aria-label="A customer wants"]';
  await page.locator(B).first().pressSequentially('wings of fire 3 for ma', { delay: 130 });
  await page.evaluate(() => { document.querySelector('main').replaceChildren(document.createElement('div')); }); await home(); await page.waitForTimeout(300);
  ok((await page.inputValue(B)) === 'wings of fire 3 for ma' && /Kept what you typed before you left \(on this device only\)/.test(await page.locator('main .hkept').innerText()), 'leaving and coming back keeps the Home box text, with a note');
  await page.reload(); await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800); await home(); await page.waitForTimeout(300);
  ok((await page.inputValue(B)) === 'wings of fire 3 for ma', 'closing and reopening keeps it too');
  await page.click('main .hkept button'); await page.waitForTimeout(200);
  ok((await page.inputValue(B)) === '' && await page.evaluate(() => !localStorage.getItem('ss-jot-page-home-' + SSApp.me())), 'Clear it empties it in one tap');
  await page.locator(B).first().pressSequentially('Dog Man 12 for Nora 715-555-0150', { delay: 120 }); await page.locator(B).first().press('Enter'); await page.waitForTimeout(600);
  ok(await page.evaluate(() => !localStorage.getItem('ss-jot-page-home-' + SSApp.me()) && SSApp.state().wants.list.some(w => /Dog Man 12/.test(w.text))), 'a save clears it');
  ok((await page.inputValue(B)) === '' && !(await page.locator('main .hkept').count()), 'and the box comes back empty');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
