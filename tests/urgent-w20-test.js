// Run: node tests/urgent-w20-test.js [screenshot folder]
// Anchor 10 urgent fixes: (a02) Money adds up a month for a store with no time clock yet (no punches list);
// (a01) the choose-a-password line never shows on a store tablet / shared device.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  // ---------- 2. static: the sync wording for a rate limit ----------
  const sync = fs.readFileSync(path.join(ROOT, 'app/sync.js'), 'utf8');
  ok(/slow \? 'Saved on this device\. The server is busy, so sending waits a minute and goes by itself\.'/.test(sync), '2. a rate limit while sending says "Saved on this device", not the sign-in wording');
  ok(/Math\.max\(slow \? 60000 : 0,/.test(sync), '2. and waits at least a minute before sending again');
  ok(!/check_pin|desk_pin_fails/.test(fs.readFileSync(path.join(ROOT, 'app/daysales.js'), 'utf8')), '2. sales saves never touch the PIN limit');

  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-24T15:00:00')); // a Thursday; this week starts Sun Dec 20
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales && window.SSShifts && SSApp.laborDetail, null, { timeout: 20000 });
  const txt = () => page.locator('main').innerText();
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 1200); };
  // a02: no punches list at all, one sale typed
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; if (S.shifts) delete S.shifts.punches;
    S.cashflow = S.cashflow || {}; S.cashflow[S.site] = S.cashflow[S.site] || {}; S.cashflow[S.site].days = Object.assign(S.cashflow[S.site].days || {}, { '2026-12-23': { total: 1850 } }); SSApp.save(true); });
  await go('#/money', 2000);
  let t = await txt();
  ok(!/Could not add up/.test(t), 'a02: Money adds up December with no punches list');
  ok(!errs.some(e => /punches/.test(e)), 'a02: no punches error (' + errs.filter(e => /punches/.test(e)).join(' | ') + ')');
  // a01: password nudge hidden on a store tablet
  await page.evaluate(() => { SSApp.pwNudge = { open() {}, later() {} }; localStorage.setItem('shop-steady-shared', '1'); });
  await go('#/home', 1500);
  ok(!/Choose a password/.test(await txt()), 'a01: no "Choose a password" on a shared device');
  await page.evaluate(() => { localStorage.removeItem('shop-steady-shared'); localStorage.removeItem('shop-steady-kiosk'); SSApp.state().kioskWho = null; SSApp.pwNudge = { open() {}, later() {} }; });
  const shell = fs.readFileSync(path.join(ROOT, 'app/shell.js'), 'utf8');
  ok(/if \(!n \|\| kioskDev\(\) \|\| sharedTablet\(\) \|\| S\.kioskWho\) return null;/.test(shell), 'a01: pwLine guards store mode, shared devices and a tapped-in PIN person');
  await b.close(); done();
})().catch(e => { console.log('FAIL crashed: ' + (e && e.stack || e)); process.exit(1); });
function done() { if (fails) { console.log(fails + ' failed'); process.exit(1); } console.log('ALL PASS'); }
