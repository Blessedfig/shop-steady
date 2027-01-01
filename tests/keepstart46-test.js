// Round 46 (Dec 19, zv217, zv212; council r95): after an off count-in the button says what it will do.
// Run: node tests/keepstart46-test.js [screenshot folder]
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
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b1"]', '7'); await page.waitForTimeout(200);
  const btn = page.locator('main form button[type=submit]').first();
  await btn.click(); await page.waitForTimeout(400);
  ok((await btn.innerText()) === 'Keep $147.00 and start (short $3.00)' && await btn.evaluate(b => b.classList.contains('keepstart')), 'after the warning the button says "Keep $147.00 and start (short $3.00)", in a different look');
  ok(/Sure it is right\? Tap "Keep \$147\.00 and start \(short \$3\.00\)" below\./.test(await page.locator('main .inoff').innerText()), 'the message uses the same words as the button');
  await page.locator('main input.innote').pressSequentially('Counted twice', { delay: 120 });
  await btn.click(); await page.waitForTimeout(500);
  ok(await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.some(x => !x.closeAt && x.inTotal === 147 && x.inNote === 'Counted twice'); }), 'typing a note, then one tap starts the drawer');
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = st.sessions.filter(x => x.closeAt); SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(500);
  await page.fill('input[name="b20"]', '8'); await page.fill('input[name="b1"]', '1'); await page.locator('main form button[type=submit]').first().click(); await page.waitForTimeout(400);
  const b2 = page.locator('main form button[type=submit]').first();
  ok((await b2.innerText()) === 'Keep $161.00 and start (over $11.00)', 'an over count reads "(over $11.00)"');
  await page.fill('input[name="b1"]', '10'); await page.waitForTimeout(200);
  ok((await b2.innerText()) === 'Start my drawer' && !(await b2.evaluate(b => b.classList.contains('keepstart'))), 'changing a count puts the button back');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
