// Round 18 (Dec 19, zv106, council r22): a What-ifs room in progress survives a reload, per person.
// Run: node tests/whatifskeep19-test.js [screenshot folder]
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 800 } });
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
  const go = async () => { await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/room/whatifs'; SSApp.route(); }); await page.waitForTimeout(400); };
  await go();
  const locks = await page.evaluate(() => SSApp.runWeek.ROOMS.whatifs.locks.map(l => l.a));
  await page.locator('.rw-choices button', { hasText: locks[0][0].slice(0, 40) }).first().click(); await page.waitForTimeout(200);
  await page.locator('main button', { hasText: /^Next$/ }).first().click(); await page.waitForTimeout(300);
  await page.locator('.rw-choices button', { hasText: locks[1][1].slice(0, 40) }).first().click(); await page.waitForTimeout(200);
  await page.locator('main button', { hasText: /^Next$/ }).first().click(); await page.waitForTimeout(300);
  await page.reload(); await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800); await go();
  const t = await page.locator('main').innerText();
  ok(/What-if 3 of 5/i.test(t), 'after a reload the room is still on What-if 3 of 5');
  ok(/Right so far: 1 of 2/.test(t), 'after a reload the score is kept (1 of 2)');
  ok(/Picked up where you left off/.test(t), 'a resumed room says so');
  await shot('whatifskeep19');
  // Another person on the same device does not get this run.
  const other = await page.evaluate(() => { const old = SSApp.myName; SSApp.myName = 'Someone Else Test'; location.hash = '#/home'; SSApp.route(); location.hash = '#/room/whatifs'; SSApp.route();
    const t = document.querySelector('main').innerText; SSApp.myName = old; location.hash = '#/home'; SSApp.route(); return t; });
  ok(/What-if 1 of 5/i.test(other) && !/Picked up/.test(other), 'another person on the same device starts fresh');
  await go();
  ok(/What-if 3 of 5/i.test(await page.locator('main').innerText()), 'back as the first person, the run is still there');
  for (let i = 2; i < 5; i++) {
    await page.locator('.rw-choices button', { hasText: locks[i][0].slice(0, 40) }).first().click(); await page.waitForTimeout(200);
    await page.locator('main button', { hasText: /^(Next|Finish)$/ }).first().click(); await page.waitForTimeout(300);
  }
  const t2 = await page.locator('main').innerText();
  ok(/4 of 5/.test(t2), 'finishing after the reload counts all five (4 of 5): ' + t2.slice(0, 0));
  await page.locator('main button', { hasText: /^Play again$/ }).first().click(); await page.waitForTimeout(300);
  ok(/What-if 1 of 5/i.test(await page.locator('main').innerText()), 'Play again starts fresh');
  await page.reload(); await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800); await go();
  ok(/What-if 1 of 5/i.test(await page.locator('main').innerText()), 'and stays fresh after a reload');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
