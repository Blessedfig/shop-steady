// Dec 10 check run of every section: regression checks for the small fixes it made, on a phone, signed in as the owner.
// PGDATABASE=<a database seeded 'lived', e.g. from run.sh> node tests/playtest/checkrun-test.js
const { chromium } = require('playwright');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const B = require('../data-safety/bridge.js');
const OUT = path.join(__dirname, 'out', 'checkrun');
require('fs').mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const br = await chromium.launch();
  const ctx = await B.newDevice(br, ROOT, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.dismiss());
  await B.signIn(page, 'owner@test.local', '#/home');
  await page.waitForTimeout(3000);
  const go = async (id, ms = 1200) => { await page.evaluate(i => { location.hash = '#/' + i; }, id); await page.waitForTimeout(ms); return page.evaluate(() => (document.getElementById('view') || document.querySelector('main') || document.body).innerText); };
  // 1 store mode asks first
  let t = await go('kiosk');
  ok(/Make this the store tablet\?/.test(t) && !(await page.evaluate(() => localStorage.getItem('shop-steady-kiosk'))), 'Store mode asks before locking this device');
  await page.screenshot({ path: OUT + '/kiosk-ask.png' });
  t = await go('week');
  ok(!/A manager opens this one/.test(t), 'Money screens still open after only looking at Store mode');
  await go('kiosk'); await page.getByText('Use my login on this tablet anyway', { exact: true }).click(); await page.waitForTimeout(800);
  // nobody has a manager PIN yet: it asks for one first
  if (await page.locator('.mgrpin').count()){ await page.fill('.mgrpin input[name=pin]', '4821'); await page.click('.mgrpin [type=submit]'); await page.waitForTimeout(1500); }
  ok(!!(await page.evaluate(() => localStorage.getItem('shop-steady-kiosk'))), 'Make this the store tablet turns store mode on');
  await page.evaluate(() => localStorage.removeItem('shop-steady-kiosk')); await page.reload(); await page.waitForTimeout(3000);
  // 2 trends: no "null"
  t = await go('trends', 2500);
  ok(!/\nnull\n/.test('\n' + t + '\n'), 'What will sell shows no stray "null"');
  ok(!/Sales: Shopify, last 28 days/.test(t), 'What will sell no longer claims Shopify sales when none came in');
  // 3 money door + tax year + year-end. Wave 11: the lived store now has a year of typed sales (books-seed.js), so
  // first check they show, then take them out on this device to check the no-sales wording.
  t = await go('money', 2500);
  ok(/Sales you typed or brought in: \d+ days/.test(t), 'Money shows the seeded days of sales');
  await page.evaluate(() => { const S = SSApp.state(); (S.cashflow[S.site] || {}).days = {}; SSApp.save(true); });
  await go('home');
  t = await go('money', 2500);
  ok(/No sales are in the app yet/.test(t) && !/Profit so far about -/.test(t), 'Money: no negative "profit" when sales are missing');
  await page.screenshot({ path: OUT + '/money.png', fullPage: true });
  t = await go('books', 2500);
  ok(/No sales are in the app for/.test(t), 'Tax year explains costs-only numbers');
  t = await go('yearend', 2500);
  ok(/No sales are in the app for/.test(t), 'Year-end plan explains costs-only numbers');
  // 4 wantbook takes a scanner
  await go('wantbook');
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.type('9781974700523', { delay: 8 }); await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  const r = await page.evaluate(() => ({ v: (document.querySelector('main textarea') || {}).value, panel: !!document.querySelector('.scanpanel, .sspanel') && /Scanned/.test(document.body.innerText) }));
  ok(r.v === '9781974700523', 'Order a book for a customer: a scanner fills the ISBN in (' + r.v + ')');
  // 5 jot keeps place on redraw
  await go('jot');
  const j = await page.evaluate(async () => { window.scrollTo(0, 500); const b = scrollY; SSApp.route(); await new Promise(r => setTimeout(r, 400)); return [b, scrollY]; });
  ok(Math.abs(j[0] - j[1]) < 5, 'Customer wants a book keeps its place on redraw ' + j.join('->'));
  // 6 clock hint for owner
  t = await go('clock');
  ok(!/Ask a manager to link your login/.test(t), 'Owner is not told to ask a manager to link their login');
  ok(!errs.length, 'No page errors ' + errs.slice(0, 2).join(' | '));
  await br.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
