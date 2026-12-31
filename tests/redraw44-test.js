// Round 44 (Dec 19, zv210, zv207; council r91): a redraw keeps the count-in warning; "Picked up" only after leaving or a reload.
// Run: node tests/redraw44-test.js [screenshot folder]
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
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
  const t1 = await page.locator('main').innerText();
  ok(await page.locator('main .inoff').isVisible() && /You counted \$145\.00/.test(t1), 'a redraw of the same screen keeps the warning');
  ok(!/Picked up where you left off/.test(t1), 'and does not say "Picked up where you left off"');
  await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.some(x => !x.closeAt && x.inTotal === 145); }), 'so the next tap keeps $145 (no second warning)');
  ok(/\$5\.00 less than what should be there/.test(await page.locator('body').innerText()), 'the start message reads "$5.00 less than what should be there"');
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = st.sessions.filter(x => x.closeAt); SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(500);
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b1"]', '5'); await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(400);
  await page.fill('input[name="b1"]', '10'); await page.waitForTimeout(200);
  ok(!(await page.locator('main .inoff').isVisible()), 'changing a count clears the old warning');
  await page.fill('input[name="b1"]', ''); await page.fill('input[name="b20"]', ''); await page.waitForTimeout(200);
  ok(await page.evaluate(() => !localStorage.getItem('ss-till-in-' + SSApp.state().site + '-' + SSApp.me())), 'an emptied form leaves no draft');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(300);
  ok(!/Picked up where you left off/.test(await page.locator('main').innerText()), 'so nothing to "pick up"');
  await page.fill('input[name="b10"]', '3'); await page.waitForTimeout(200);
  await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(400);
  await page.evaluate(() => { location.hash = '#/till'; }); await page.waitForTimeout(600);
  ok(/Picked up where you left off/.test(await page.locator('main').innerText()) && (await page.inputValue('input[name="b10"]')) === '3', 'leaving and coming back: "Picked up where you left off" with the numbers');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
