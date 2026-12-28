// Round 23 (Dec 19, zv124 low vision, council r39): after Finish my drawer the result is on screen with focus on it,
// and the next count-in waits folded. Run: node tests/tillresult23-test.js [shots]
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
  await page.fill('input[name="b20"]', '9'); await page.fill('input[name="b10"]', '1');
  await page.locator('main input[aria-label*="ash sales"], main label:has-text("Cash sales") input').first().fill('40');
  const fin = page.locator('main button', { hasText: /^Finish/ }).first();
  await fin.scrollIntoViewIfNeeded(); await fin.click(); await page.waitForTimeout(500);
  if (await page.locator('main button', { hasText: /^Finish/ }).count()) { await page.locator('main button', { hasText: /^Finish/ }).first().click(); await page.waitForTimeout(500); }
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('tillresult')), 'focus is on the result card');
  const r = await page.evaluate(() => { const b = document.querySelector('.tillresult').getBoundingClientRect(); return { top: b.top, h: innerHeight }; });
  ok(r.top >= -2 && r.top < r.h / 2, 'and it is on screen, near the top: ' + Math.round(r.top));
  ok(/Balanced/.test(await page.locator('.tillresult').innerText()), 'it says the result');
  ok(await page.evaluate(() => { const d = document.querySelector('details.tillnext'); return !!d && !d.open && /Count the drawer in/.test(d.innerText); }), 'the next count-in waits folded: "Starting the next shift?"');
  await shot('tillresult23');
  // a redraw later doesn't steal focus again
  await page.evaluate(() => { document.body.focus(); SSApp.route(); }); await page.waitForTimeout(300);
  ok(await page.evaluate(() => !(document.activeElement && document.activeElement.classList.contains('tillresult'))), 'only once: a later redraw does not grab focus');
  // an over drawer next to a wrong-change claim written this shift: the two agree
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site], o = st.sessions.filter(x => x.closeAt).slice(-1)[0]; o.diff = 20;
    S.handbook = S.handbook || {}; const hb = S.handbook[S.site] = S.handbook[S.site] || {}; hb.awayLog = hb.awayLog || [];
    hb.awayLog.unshift({ id: 'wc1', at: new Date(Date.parse(o.closeAt) - 100).toISOString(), by: o.who, sit: 'wrongchange', note: 'Dana says short $20', seen: false });
    SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(400);
  const t2 = await page.locator('.tillresult').innerText();
  ok(/You wrote down a wrong-change claim this shift/.test(t2) && /Put \$20\.00 aside with their name/.test(t2), 'over by $20 after a wrong-change claim: set it aside and tell the owner: ');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
