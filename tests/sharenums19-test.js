// Round 20 (Dec 19, zv113 + zv108, council r31): the count-out passes on today's numbers in one tap and ticks Day 5's job.
// Run: node tests/sharenums19-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'manager'; SSRamp.add({ who: SSApp.me(), tier: 'manager', track: 'week', start: new Date().toISOString().slice(0, 10), mode: 'new' }); location.hash = '#/till'; SSApp.route(); }); await page.waitForTimeout(600);
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = []; st.float = 150; SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(400);
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1'); await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(500);
  // count out: same $150 plus $40 cash sales
  await page.fill('input[name="b20"]', '9'); await page.fill('input[name="b10"]', '1');
  const sales = page.locator('main input[aria-label*="ash sales"], main label:has-text("Cash sales") input').first();
  await sales.fill('40');
  await page.locator('main button', { hasText: /^Finish/ }).first().click(); await page.waitForTimeout(500);
  if (await page.locator('main button', { hasText: /^Finish/ }).count()) { await page.locator('main button', { hasText: /^Finish/ }).first().click(); await page.waitForTimeout(500); }
  const t = await page.locator('main').innerText();
  ok(/Today's numbers: Cash sales \$40\.00\. Drawer balanced\./.test(t), "after count-out: today's numbers written out (" + (t.match(/Today's numbers:[^\n]*/) || [''])[0] + ')');
  await page.locator('main button', { hasText: "Pass on today's numbers" }).click(); await page.waitForTimeout(400);
  ok(/numbers passed on/.test(await page.locator('main').innerText()) && /Not seen yet/.test(await page.locator('main').innerText()), 'it says they were passed on, not seen yet');
  const n = await page.evaluate(() => (SSApp.state().handoff || [])[0]);
  ok(n && /Cash sales \$40\.00/.test(n.numbers) && !/Last week|couldn't compare/.test(n.numbers), 'a note for the next shift holds them (no last-week words when it was left blank)');
  ok(await page.evaluate(() => { const p = SSApp.runWeek.myWeek(); return !!(p && p.done && p.done.wnum); }), "Day 5's \"Read today's numbers\" job ticked itself");
  await page.evaluate(() => { const n = SSApp.state().handoff[0]; n.seen.Sam = new Date().toISOString(); SSApp.route(); }); await page.waitForTimeout(300);
  ok(/Seen by Sam/.test(await page.locator('main').innerText()), 'once the next person opens it: "Seen by Sam"');
  ok(await page.locator('main button', { hasText: "Pass on today's numbers" }).count() === 0, 'and it can\'t be passed on twice');
  await shot('sharenums19');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
