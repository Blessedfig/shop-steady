// Round 25 (Dec 19, zv132/zv134, council r45): closing with no count-in, or before cash training, has one honest way through.
// Run: node tests/closeup25-test.js [screenshot folder]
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
  // not trained yet, closing time
  await page.evaluate(() => { SSApp.state().tier = 'manager'; location.hash = '#/till'; SSApp.route(); });
  await page.waitForTimeout(600);
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; const st = S.till.sites[S.site]; st.sessions = []; const me = SSApp.me(); Object.keys(S.till.trained || {}).forEach(k => delete S.till.trained[k]); SSApp.save(true); location.hash = '#/till'; SSApp.route(); });
  await page.waitForTimeout(500);
  let t = await page.locator('main').innerText();
  ok(/Cash training first/.test(t), 'untrained: the training card shows');
  // Dec 27 anchor 11 (a10): one big training button first; the other ways wait under "Can't do it now? ›"
  ok(await page.locator('main a.cashtrainnow').count() === 1, 'the big "Take the 5-minute cash training now" button leads');
  await page.locator('main details.tillcant > summary').click(); await page.waitForTimeout(150);
  const d1 = page.locator('main details.tillclose').first();
  ok(/Closing up right now, with no time for the training\?/.test(await d1.innerText()), 'it offers "Closing up right now…"');
  if (!(await d1.evaluate(x => x.open))) await d1.locator('> summary').click(); // open by itself after 2 PM (wave 7)
  await page.waitForTimeout(200);
  t = await d1.innerText();
  ok(/Count the cash once/.test(t) && /[Ww]rite each number on paper/.test(t) && /Lock the drawer away/.test(t) && /Tell the owner/.test(t), 'closing steps without the app count: paper, lock away, tell the owner (fixw36: 3 lines)');
  ok(await page.locator('main a[href="#/away/wrongchange"]').count() >= 1, 'a wrong-change link sits right there');
  await shot('closeup25-untrained');
  // trained, no drawer counted in today
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'manager'; S.till.trained[SSApp.me()] = new Date().toISOString(); SSApp.save(true); SSApp.route(); });
  await page.waitForTimeout(400);
  // Dec 27 anchor 11 (a10): one button goes straight to a full count from the float
  const cb = page.locator('main button.closeallbtn');
  ok(await cb.count() === 1 && /Closing, and nobody counted in\? Count it all now|Count it all now \(closing\)/.test(await cb.innerText()), 'trained, no drawer open: "Closing, and nobody counted in? Count it all now"');
  await cb.click(); await page.waitForTimeout(500);
  ok(await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.slice(-1)[0].closingIn === true; }), 'the closing count is marked as one on the record');
  // round 26 (council r48): a closing count asks the register for the whole day, from midnight
  await page.evaluate(() => { window.__real = { demo: SSApp.demo, sb: SSApp.sb }; window.__from = null; SSApp.sb = Object.assign({}, SSApp.sb || {}, { rpc: (n, a) => { window.__from = a.p_from; return Promise.resolve({ data: { cash: 13.35, orders: 2, synced_to: new Date().toISOString() }, error: null }); } }); SSApp.demo = false; SSApp.route(); });
  await page.waitForTimeout(500);
  ok(await page.evaluate(() => { const f = new Date(window.__from); return f.getHours() === 0 && f.getMinutes() === 0; }), 'the closing count takes the register cash from midnight: ' + (await page.evaluate(() => window.__from)));
  ok(/13\.35 cash on 2 orders today/.test(await page.locator('main').innerText()), 'and says "today"');
  await page.evaluate(() => { SSApp.demo = window.__real.demo; SSApp.sb = window.__real.sb; });
  ok(/Never pay from your own pocket/.test(await page.evaluate(() => { const S = SSApp.state(); delete S.till.trained[SSApp.me()]; S.tier = 'staff'; S.till.sites[S.site].sessions = []; SSApp.save(true); SSApp.route(); const d = document.querySelector('main details.tillcant'); if (d) d.open = true; return document.querySelector('main').innerText; })), 'the wrong-change steps are on the lock screen (w32: under "Can\'t now? ›")');
  // the paper route ticks the closing step and the owner sees a paper count to check
  if (!(await page.locator('main details.tillcant').evaluate(x => x.open))) await page.locator('main details.tillcant > summary').click();
  const d3 = page.locator('main details.tillclose').first(); if (!(await d3.evaluate(x => x.open))) await d3.locator('> summary').click(); // open by itself after 2 PM (wave 7)
  await page.waitForTimeout(150);
  ok(await page.locator('main a[href="#/cashtrain"]').count() >= 2, 'the closing steps offer the 5-minute training as the faster way');
  await page.locator('main button.paperdone').click(); await page.waitForTimeout(200);
  ok(/closing checklist step is ticked/.test(await page.locator('main button.paperdone').innerText()), 'paper count done: it says the step is ticked');
  ok(await page.evaluate(() => (SSApp.state().till.paperCloses || []).length >= 1), 'the paper count is recorded');
  await page.evaluate(() => { SSApp.state().tier = 'owner'; SSApp.route(); }); await page.waitForTimeout(300);
  ok(/Paper counts to check \(1\)/.test(await page.locator('main').innerText()), 'the owner sees "Paper counts to check (1)"');
  await page.locator('main .papercloses button', { hasText: 'Counted it' }).click(); await page.waitForTimeout(300);
  ok(!/Paper counts to check/.test(await page.locator('main').innerText()), 'council r48: the owner clears it once counted');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
