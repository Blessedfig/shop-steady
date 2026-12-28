// Round 40 (Dec 19, zv193; council r84): "hold X and also order Y" keeps both.

// Run: node tests/holdorder40-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.route = () => { document.querySelector('main').replaceChildren(SSApp.quickJot()); }; SSApp.route(); });
  await page.waitForTimeout(300);
  const box = page.locator('input[aria-label="A customer wants"]').first();
  await box.fill('hold Iron Flame for Jess till Sunday and also order Onyx Storm for her 715-555-0190'); await box.press('Enter'); await page.waitForTimeout(500);
  const tw = page.locator('main .twoask');
  ok(await tw.isVisible() && /Hold: Iron Flame/.test(await tw.innerText()) && /Also save order: Onyx Storm/.test(await tw.innerText()) && (await tw.locator('input[type=checkbox]').isChecked()), 'the hold form shows the hold title and a ticked "Also save order" box');
  ok((await page.inputValue('input[aria-label="Hold for (name)"]')) === 'Jess', 'the name is Jess');
  await page.locator('main button:visible', { hasText: /^Save as a hold$/ }).click(); await page.waitForTimeout(600);
  const w = await page.evaluate(() => SSApp.state().wants.list.slice(0, 2).map(x => ({ t: x.text, n: x.name, c: x.contact, hold: !!x.hold })));
  const hold = w.find(x => x.hold), ord = w.find(x => !x.hold);
  ok(hold && /^Iron Flame/.test(hold.t) && !/Onyx|order/i.test(hold.t) && hold.n === 'Jess', 'the hold is just Iron Flame, for Jess: ' + JSON.stringify(hold));
  ok(ord && /^Onyx Storm$/.test(ord.t) && ord.n === 'Jess' && /0190/.test(ord.c), 'the order is saved too, same customer: ' + JSON.stringify(ord));
  ok(/Also saved the order: Onyx Storm/.test(await page.locator('body').innerText()), 'and the message says so');
  const n1 = await page.evaluate(() => SSApp.state().wants.list.length);
  await page.locator('.toast', { hasText: 'Also saved the order' }).locator('button', { hasText: 'Undo' }).click(); await page.waitForTimeout(400);
  const n1b = await page.evaluate(() => SSApp.state().wants.list.length); ok(n1b === n1 - 2, 'Undo takes back the hold and its order together: ' + [n1, n1b, (await page.locator('.toast').allInnerTexts()).join(' / ')]);
  await page.evaluate(() => SSApp.route());
  await box.fill('hold Iron Flame for Jess till Sunday, order Onyx Storm, 715-555-0190'); await box.press('Enter'); await page.waitForTimeout(500);
  await page.locator('main .twoask input[type=checkbox]').uncheck();
  const n2 = await page.evaluate(() => SSApp.state().wants.list.length);
  await page.locator('main button:visible', { hasText: /^Save as a hold$/ }).click(); await page.waitForTimeout(600);
  ok((await page.evaluate(() => SSApp.state().wants.list.length)) === n2 + 1, 'unticked: only the hold is saved');
  await page.evaluate(() => SSApp.route());
  await box.fill('hold The Order of the Phoenix for Sam till Friday'); await box.press('Enter'); await page.waitForTimeout(500);
  ok(!(await page.locator('main .twoask').isVisible()), 'a title with "Order" in it is not split');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
