// Owner round (Dec 17, council-backed): one mileage rate per year on every screen. The mileage log, the tax summary,
// its export and the Tax year page use the IRS table for that year, or the owner's own rate when typed for that year.
// Run: node tests/milerate17-test.js [screenshot folder]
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
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner';
    S.tax = Object.assign({ trips: [], writeoffs: [], notes: [], places: [], vehicle: '', office: { sqft: 0, method: 'simplified' } }, S.tax || {}, { rate: 0.7, rateYear: 2025 });
    S.trips = [{ id: 'mr1', site: S.site, date: '2026-03-02', to: 'Bank', why: 'Deposit', mi: 100, status: 'ok', by: 'Owner' }];
    SSApp.save(true); });
  await page.waitForFunction(() => window.SSApp.mileRate, null, { timeout: 15000 }).catch(() => {});
  ok(await page.evaluate(() => SSApp.mileRate(2026)) === 0.725, 'default for 2026 is the IRS table rate (72.5 cents), not the old 70-cent default');
  ok(await page.evaluate(() => SSApp.mileRate('2026-06-30') === 0.725 && SSApp.mileRate('2026-07-01') === 0.76), 'a trip uses the rate for its date: 76 cents from July 1, 2026');
  ok(await page.evaluate(() => { const T = SSApp.state().tax, r = T.rate, y = T.rateYear; T.rate = 0.725; T.rateYear = 2026; const x = SSApp.mileValue([{ mi: 100, date: '2026-08-01' }]); T.rate = r; T.rateYear = y; return Math.abs(x - 76) < 1e-9; }), 'the IRS rate saved with the vehicle does not flatten the second half of the year');
  ok(await page.evaluate(() => SSApp.mileRate(2025)) === 0.7, '2025 keeps its own year rate');
  await page.evaluate(() => { SSApp.state().taxYear = 2026; location.hash = '#/mileage'; SSApp.route(); }); await page.waitForTimeout(600);
  let t = await text();
  ok(/72\.5¢/.test(t) && /\$72\.50/.test(t) && /IRS rate for 2026/.test(t), 'mileage log: 100 mi at the IRS 2026 rate = $72.50, and says so');
  await shot('milerate17-log');
  // the owner types their own rate for 2026: every screen follows it
  await page.evaluate(() => { const T = SSApp.state().tax; T.rate = 0.6; T.rateYear = 2026; SSApp.save(true); location.hash = '#/mileage'; SSApp.route(); });
  await page.waitForTimeout(500);
  t = await text();
  ok(/\$60\.00/.test(t) && /your rate for 2026/.test(t), 'owner\'s own 2026 rate is used and named');
  ok(await page.evaluate(() => SSApp.mileRate(2026)) === 0.6, 'and the Tax year page reads the same rate');
  await page.evaluate(() => { location.hash = '#/taxsum'; SSApp.route(); }); await page.waitForTimeout(600);
  ok(/\$60\.00/.test(await text()), 'tax summary shows the same dollar value');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
