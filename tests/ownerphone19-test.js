// Round 19 (Dec 19, zv110, council r28): "a customer wants the owner's cell number" has a starter answer; numbers are staff only.
// Run: node tests/ownerphone19-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; }); await page.waitForTimeout(200);
  const ask = q => page.evaluate(async q => { const r = await SSJune.answer(q); return r.t || ''; }, q);
  for (const q of ["customer wants the owner's cell number", "can i give out the boss's phone number", 'a lady wants his personal number', "customer wants the manager's personal line"]) {
    const t = await ask(q);
    ok(/can't give out personal numbers/.test(t) && !/hasn't written their own rule/.test(t), 'help answers "' + q + '" with the starter (staff: no "no rule yet" line, fixp1)');
  }
  ok(/uncomfortable/i.test(await ask('a guy keeps asking for my number')), 'asking for MY number still goes to "uncomfortable"');
  ok(/inside the owner's limits/.test(await ask('the owner is away, can I give a refund?')), 'owner-away refund question unchanged');
  await page.evaluate(() => { location.hash = '#/away'; SSApp.route(); }); await page.waitForTimeout(300);
  await page.fill('main input[type=search]', 'cell number'); await page.waitForTimeout(300);
  ok(await page.locator('main [data-sit="ownerphone"]:visible').count() === 1, 'Need a decision? search "cell number" finds it');
  await page.evaluate(() => { location.hash = '#/away/ownerphone'; SSApp.route(); }); await page.waitForTimeout(300);
  ok(/staff only/.test(await page.locator('.away-ans').innerText()) && /never in trouble for saying no/.test(await page.locator('.away-ans').innerText()), 'the answer says the numbers are staff only, and nobody is in trouble for saying no');
  await shot('ownerphone19');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
