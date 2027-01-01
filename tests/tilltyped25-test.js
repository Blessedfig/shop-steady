// Round 25 (Dec 19, zv134, council r43): a cash-sales number someone typed is never overwritten by the register fill.
// Run: node tests/tilltyped25-test.js [screenshot folder]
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
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = []; st.float = 150; SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(400);
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1'); await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(500);
  // the register answer comes late ($0: no cash sale yet; wave 10: synced_to says Shopify is connected), after the person typed
  await page.evaluate(() => { window.__real = { demo: SSApp.demo, sb: SSApp.sb }; const later = () => new Promise(r => setTimeout(() => r({ data: { cash: 0, orders: 0, synced_to: new Date().toISOString() }, error: null }), 900));
    const c = { select() { return c; }, eq() { return c; }, neq() { return c; }, or() { return c; }, order() { return c; }, limit: () => Promise.resolve({ data: [], error: null }), then: f => Promise.resolve({ data: [], error: null }).then(f) };
    SSApp.sb = Object.assign({}, SSApp.sb || {}, { rpc: later, from: () => c }); SSApp.demo = false; SSApp.route(); });
  await page.waitForTimeout(100);
  const salesIn = () => page.locator('main label:has-text("Cash sales") input').first();
  await salesIn().fill('86.50'); await page.locator('main label:has-text("Cash refunds") input').first().fill('2');
  await page.waitForTimeout(1300);
  ok((await salesIn().inputValue()) === '86.50', 'the typed $86.50 stays when the register answer ($0) comes late: ' + (await salesIn().inputValue()));
  ok((await page.locator('main label:has-text("Cash refunds") input').first().inputValue()) === '2', 'typed refunds stay too');
  // a redraw while the answer is still coming: the typed number comes back and stays
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(1300);
  ok((await salesIn().inputValue()) === '86.50', 'after a redraw the typed number is still there: ' + (await salesIn().inputValue()));
  const note = await page.locator('main').innerText();
  ok(/You typed \$86\.50; the register \(Shopify POS\) says \$0\.00/.test(note), 'the register figure is shown beside it, not written over it');
  // nothing typed: the register fills the box
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; const o = st.sessions.find(x => !x.closeAt); try { localStorage.removeItem('ss-till-out-' + o.id); } catch (e) {} SSApp.route(); });
  await page.waitForTimeout(1300);
  ok((await salesIn().inputValue()) === '0', 'with nothing typed, the register fills it: ' + (await salesIn().inputValue()));
  // "$86.50" typed (a number box read that as empty and filled it): kept, read as 86.50
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; const o = st.sessions.find(x => !x.closeAt); try { localStorage.removeItem('ss-till-out-' + o.id); } catch (e) {} SSApp.route(); });
  await page.waitForTimeout(100); await salesIn().fill('$86.50'); await page.waitForTimeout(1300);
  ok((await salesIn().inputValue()) === '$86.50', '"$86.50" counts as typed and is kept: ' + (await salesIn().inputValue()));
  ok(/You typed \$86\.50/.test(await page.locator('main').innerText()), 'and is read as $86.50');
  // something that can't be money: Finish says so instead of guessing
  await salesIn().fill('eighty'); const fin = page.locator('main button', { hasText: /^Finish/ }).first(); await fin.scrollIntoViewIfNeeded(); await fin.click(); await page.waitForTimeout(400);
  ok(/Can't read "eighty" as money/.test(await page.locator('body').innerText()), 'words that are not money: it says so and keeps the drawer open');
  ok(await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.some(x => !x.closeAt); }), 'nothing was finished');
  await page.evaluate(() => { SSApp.demo = window.__real.demo; SSApp.sb = window.__real.sb; });
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
