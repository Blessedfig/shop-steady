// Wave 6 misc (zv301, zv299, zv303; council r124 A9):
//   1. the sign-in page names this device's own store (last name it knew), never the built-in first store
//   2. the welcome card and Quick start offer the same kinds; the three "how your store talks" questions say they are setup
//   3. with no Shopify, Today reads typed-in sales (today's typed day, and last week's card wording)
//   4. Your register: nothing ticked before a pick; Square points at the paste import; "No days found" names Square's report
//   5. a salon's Today drops Going downstairs, Your units, Turnover between guests and Check in a delivery
// Run: node tests/misc-w6-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const APP = 'https://shop.test/shop-steady/app/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const device = async () => {
    const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
    // stand-in server: every sign-in call fails, nothing online is touched
    await ctx.route(/supabase\.co/, r => r.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"error":"invalid_grant"}' }));
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
      f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(e.message));
    page.on('dialog', d => d.dismiss());
    return page;
  };
  const until = async (p, fn) => { for (let i = 0; i < 200; i++) { if (await p.evaluate(fn).catch(() => false)) return; await p.waitForTimeout(50); } throw new Error('timed out: ' + fn); };
  const gateText = async (seed) => {
    const p = await device();
    await p.goto(APP + 'store.html'); // any page of the app, to reach its storage
    await p.evaluate(s => { localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, seed);
    await p.goto(APP); await until(p, () => !!(window.SSApp && window.SSApp.sb));
    const t = await p.innerText('#gateStore'); await p.context().close(); return t;
  };

  // 1. sign-in page
  let t = await gateText({ 'shop-steady-store-name': 'Pine Street Books' });
  ok(/This sign-in is for Pine Street Books\./.test(t) && !/Blessed Fig/.test(t), '1. last-known store name on the sign-in page: ' + t);
  t = await gateText({ 'shop-steady-v1': JSON.stringify({ tier: 'owner', site: 'main', inv: {}, exp: [], mods: {}, setup: { main: { name: 'Corner Cuts' } } }) });
  ok(/This sign-in is for Corner Cuts\./.test(t), '1. a store copy on the device: its own name: ' + t);
  t = await gateText({});
  ok(!/This sign-in is for/.test(t) && !/Blessed Fig/.test(t) && /Not your store/.test(t), '1. no name known: no store name, just "Not your store?": ' + t);

  // demo for the rest
  const page = await device();
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto(APP + '?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  const go = async hash => { await page.evaluate(hh => { location.hash = hh; SSApp.route(); }, hash); await page.waitForTimeout(500); };

  // 2. the same kinds on the welcome card and in Quick start
  await page.evaluate(() => { const S = SSApp.state(); S.setup = { main: { name: '' } }; SSApp.save(); location.hash = '#/home'; SSApp.route(); });
  await page.waitForTimeout(500);
  const card = await page.$$eval('.sitesetup .qstype', bs => bs.map(x => x.childNodes[1].textContent));
  await go('#/start');
  const qs = await page.$$eval('.qstype', bs => bs.map(x => x.childNodes[1].textContent));
  ok(card.length > 10 && JSON.stringify(card) === JSON.stringify(qs), '2. welcome card and Quick start list the same ' + card.length + ' kinds');
  ok(card.includes('Salon, barber, spa or other service'), '2. the welcome card offers the salon and barber kind');
  await page.evaluate(() => { const S = SSApp.state(); delete (S.setup.main || {}).way; SSApp.save(); SSApp.route(); });
  await page.waitForTimeout(300);
  await page.fill('.card.qs input', 'Corner Cuts'); await page.click('.qstype:has-text("Salon")');
  await page.click('.card.qs button.btn:has-text("Next")'); await page.waitForTimeout(400);
  const way = await page.textContent('.card.qs');
  ok(/Step 1 of 5/.test(way) && /Three quick questions/.test(way) && /Then: You, A helper, Your register\./.test(way) && /#\/start$/.test(page.url()), '2. after Next: still Quick start, says what comes next, not a lesson');
  await shot('qs-way');

  // 3. typed sales on Today with no Shopify
  const today = await page.evaluate(() => SSApp.isoDay(new Date()));
  await page.evaluate(d => { const S = SSApp.state(); S.setup = { main: { name: 'Corner Cuts', type: 'salon', pos: 'none', quick: { step: 4, done: 1, hide: 1 } } };
    S.register = { sites: { main: { set: { kind: 'other' }, sales: [], days: {} } } };
    S.cashflow = { main: { days: { [d]: { total: 600, tax: 40 } } } }; S.tier = 'owner'; SSApp.save(); }, today);
  await go('#/home'); await page.waitForTimeout(800);
  let home = await page.textContent('main');
  const monday = new Date().getDay() === 1;
  // fixw34-payroll (d680bf7a): with sales tax typed, the headline is the money taken in, then the part that is yours
  if (!monday) ok(/\$600\s*taken in today \(\$560 yours after sales tax(, before staff pay)?\)/.test(home), "3. Today's headline shows today's typed sales ($600 taken in, $560 yours), like Money");
  ok(!/No Shopify sales synced/.test(home), '3. no "No Shopify sales synced" line');
  if (!monday) ok(/No sales in for last week yet/.test(home), '3. last week card says no sales in yet, in plain words');
  await shot('today-typed');

  // 4. Your register
  await page.evaluate(() => { SSApp.state().register = { sites: {} }; SSApp.save(); });
  await go('#/register');
  let reg = await page.innerText('main');
  ok(!/✓/.test(reg), '4. no register ticked before the owner picks one');
  ok(/Square[\s\S]*pasting them on Today's sales/.test(reg), '4. the Square choice mentions the paste import on Today\'s sales');
  await page.click('button:has-text("Square")'); await page.waitForTimeout(400);
  reg = await page.innerText('main');
  ok(/Square ✓/.test(reg) && await page.locator('a[href="#/sales/import"]').count() > 0, '4. Square picked: a button to bring in Square sales');
  await go('#/sales/import');
  await page.fill('textarea', 'Date,12/1/2026,12/2/2026,12/3/2026\nNet Sales,"$1,104.20",$900.00,$812.10');
  await page.waitForTimeout(600);
  const imp = await page.innerText('main');
  ok(/No days found/.test(imp) && /days go across the top/.test(imp) && /Reports, then Sales summary/.test(imp), '4. days across the top: names which Square report to export, one day per line');

  // 5. a salon's Today
  await page.evaluate(() => { const S = SSApp.state(); delete S.mods.main; S.setup.main.type = 'salon'; SSApp.save(); });
  await go('#/home');
  const tiles = await page.$$eval('main a', as => as.map(a => a.getAttribute('href')));
  ok(!['#/downstairs', '#/units', '#/turnover', '#/checkin'].some(x => tiles.includes(x)), '5. salon Today: no Going downstairs, Your units, Turnover or Check in a delivery');
  ok(tiles.includes('#/pickup'), '5. salon keeps Customer pickup (saved client requests live there)');
  await go('#/checkin');
  ok(/switched off for this store/.test(await page.innerText('main')) && !/made for bookstores/.test(await page.innerText('main')), '5. opened by a link: says it is off for a salon, not "made for bookstores"');
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main.type = 'bookstore'; SSApp.save(); });
  await go('#/home');
  const bk = await page.$$eval('main a', as => as.map(a => a.getAttribute('href')));
  ok(bk.includes('#/checkin'), '5. a bookstore still has Check in a delivery');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
