// Round 53 (Dec 20, zv245 and five earlier bots; council r109): the drawer offers Clock in now, a clocked-out Start pauses once, and the record shows a count made clocked out.
// alone. Each check is one of her dead ends.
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
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.clock.install({ time: new Date('2026-12-28T11:00:00') }); // the drawer's count-in leads before 2 PM: don't depend on the hour the suite runs
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSApp.depositFor && window.SSApp.ringSteps && document.querySelector('main .view'));
  await page.waitForTimeout(1500);
  const txt = () => page.locator('main').innerText();
  const open = (tier, hash) => page.evaluate(([t, hs]) => { const A = SSApp; A.state().tier = t; A.save(true); if (location.hash === hs) A.route(); else location.hash = hs; }, [tier, hash]).then(() => page.waitForTimeout(500));
  const setup = () => page.evaluate(() => { const S = SSApp.state(); S.till = S.till || {}; S.till.sites = S.till.sites || {}; const st = (S.till.sites[S.site] = S.till.sites[S.site] || {}); (S.till.trained = S.till.trained || {})[SSApp.me()] = new Date().toISOString(); st.sessions = []; st.float = 150; SSApp.save(true); });
  const clocked = () => page.evaluate(() => SSShifts.clockedIn(SSApp.me()));
  await open('staff', '#/home'); await setup(); await open('staff', '#/till');
  ok(!(await clocked()), 'starts clocked out');
  ok(await page.locator('main .clockfirst button.clockhere').count() === 1 && /Not clocked in yet\. Clock in first/.test(await page.locator('main .clockfirst').textContent()), 'the drawer offers Clock in now right there');
  // a clocked-out Start pauses once
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1');
  await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(300);
  const n = () => page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.length; });
  ok(await n() === 0 && /You're not clocked in, so this time isn't counted yet/.test(await page.locator('main .clockpause').innerText()), 'Start while clocked out pauses, nothing saved yet');
  ok(await page.locator('main .clockpause button', { hasText: 'Clock in now' }).count() === 1 && await page.locator('main .clockpause button', { hasText: 'Count without clocking in' }).count() === 1, 'with Clock in now and a smaller "Count without clocking in"');
  await page.click('main .clockpause button:has-text("Count without clocking in")'); await page.waitForTimeout(400);
  let o = await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.slice(-1)[0]; });
  ok(o && o.inTotal === 150 && o.clockedOut === true, 'counting anyway starts the drawer and marks it counted while clocked out');
  ok(/counted in with no clock-in on record/.test(await page.locator('main').innerText()), 'the drawer record says so');
  // Clock in now from the drawer: clocks in and stays on the drawer
  await open('staff', '#/home'); await setup(); await open('staff', '#/till');
  await page.click('main .clockfirst button.clockhere'); await page.waitForTimeout(500);
  const tray = await page.evaluate(() => (document.querySelector('#toasttray') || document.body).innerText);
  ok(await clocked() && /Clocked in at .*Your hours count from now\./.test(tray), 'Clock in now clocks in and says the time: ' + tray.slice(0, 120));
  ok(await page.evaluate(() => location.hash) === '#/till' && await page.locator('main .clockfirst').count() === 0, 'it stays on the drawer and the note is gone');
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1');
  await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(400);
  o = await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.slice(-1)[0]; });
  ok(o && o.inTotal === 150 && !o.clockedOut && await page.locator('main .clockpause').count() === 0, 'clocked in: Start goes straight through');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
