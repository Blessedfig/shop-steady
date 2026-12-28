// Round 26 (Dec 19, zv136/zv138, council r49): a within-limit count-out is one calm tap, and the make-it-right limit has a number.
// Run: node tests/calmcount26-test.js [screenshot folder]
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
  // Dec 27 anchor 8: the count-out folds until near the end of the shift (till.js); this test counts out at once, at any hour
  await page.addInitScript(() => new MutationObserver(() => document.querySelectorAll('details.tillout-fold:not([open])').forEach(d => { d.open = true; })).observe(document, { subtree: true, childList: true }));
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { errs.push('browser dialog: ' + d.message()); d.dismiss(); });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.clock.install({ time: new Date('2026-12-28T11:00:00') }); // the drawer's count-in leads before 2 PM: don't depend on the hour the suite runs
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'manager'; location.hash = '#/till'; SSApp.route(); }); await page.waitForTimeout(600);
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = []; st.float = 150; st.allow = 5; SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(400);
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1'); await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(500);
  // $5 over with a note already written: one tap finishes
  await page.fill('input[name="b20"]', '9'); await page.fill('input[name="b10"]', '1'); await page.fill('input[name="b5"]', '1');
  await page.locator('main label:has-text("Cash sales") input').first().fill('40');
  await page.locator('main input[name="outnote"]').fill('I think a $5 was miscounted at a sale');
  const fin = page.locator('main button', { hasText: /^Finish/ }).first();
  await fin.scrollIntoViewIfNeeded(); await fin.click(); await page.waitForTimeout(600);
  const closed = await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.slice(-1)[0]; });
  ok(!!closed.closeAt && closed.diff === 5, 'a $5 over count with a note finishes on the first tap: diff ' + closed.diff);
  const r = await page.locator('.tillresult').innerText();
  ok(/\$5\.00 over · within the store's \$5\.00 limit ✓/.test(r), 'the result says it is within the limit: ' + r.split('\n')[0]);
  ok(/✓ Your note: I think a \$5 was miscounted/.test(r), 'and shows the note already written, not an empty box');
  await shot('calmcount26');
  // the wrong-change answer names the make-it-right limit in dollars
  await page.evaluate(() => { location.hash = '#/away/wrongchange'; SSApp.route(); }); await page.waitForTimeout(500);
  ok(/Make-it-right limit at this store: \$15\.00\.\s*\(the app's starting amount/.test(await page.locator('main').innerText()), 'the wrong-change answer says the limit: $15.00, marked as the starting amount');
  await page.evaluate(() => { const S = SSApp.state(); S.handbook[S.site].away.lim.comp = 0; SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(400);
  ok(/The owner set no amount: don't pay now/.test(await page.locator('main').innerText()), 'no limit set: says don\'t pay now');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
