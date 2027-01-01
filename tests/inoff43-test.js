// Round 43 (Dec 19, zv204; council r90): an off count-in stays on screen in the form, with a note for the owner.
// Run: node tests/inoff43-test.js [screenshot folder]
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
  await page.clock.install({ time: new Date('2026-12-28T11:00:00') }); // the drawer's count-in leads before 2 PM: don't depend on the hour the suite runs
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'manager'; location.hash = '#/till'; SSApp.route(); }); await page.waitForTimeout(600);
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'manager'; const st = S.till.sites[S.site]; const y = new Date(Date.now() - 864e5).toISOString();
    st.sessions = [{ id: 'old1', site: S.site, who: 'Someone', closedBy: 'Someone', inAt: y, closeAt: y, inTotal: 150, left: 150, toSafe: 0, diff: 0, sales: 0, refunds: 0, events: [] }];
    st.float = 150; SSApp.save(true); location.hash = '#/till'; SSApp.route(); });
  await page.waitForTimeout(600);
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b1"]', '5'); await page.waitForTimeout(200);
  await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(500);
  const off = page.locator('main .inoff');
  ok(await off.isVisible() && /You counted \$145\.00; it should be \$150\.00/.test(await off.innerText()), 'the $5-short warning stays in the form');
  const order = await page.evaluate(() => { const o = document.querySelector('main .inoff'), b = [...document.querySelectorAll('main button')].find(x => /Start my drawer|and start/.test(x.textContent)); return !!(o.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); });
  ok(order, 'just above Start my drawer');
  await page.waitForTimeout(3000);
  ok(await off.isVisible(), 'and is still there 3 seconds later');
  await page.fill('main input.innote', 'Counted twice, a $5 bill is missing');
  await page.reload(); await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'manager'; location.hash = '#/till'; SSApp.route(); }); await page.waitForTimeout(600);
  ok((await page.inputValue('main input.innote')) === 'Counted twice, a $5 bill is missing' && await page.locator('main .inoff').isVisible(), 'the note survives a reload in the draft');
  await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(500);
  await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(600);
  const t = await page.locator('body').innerText();
  ok(/Counted in: \$145\.00 \(\$5\.00 short at the start\) · Note: Counted twice, a \$5 bill is missing/.test(t), 'the drawer record shows the shortage and the note');
  ok(/on the drawer record the owner sees, with your note/.test(t), 'and says honestly where the owner sees it');
  ok(await page.evaluate(() => { const S = SSApp.state(); return !localStorage.getItem('ss-till-in-' + S.site + '-' + SSApp.me()); }), 'the draft (with the note) is cleared after the start');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
