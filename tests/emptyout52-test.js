// Round 52 (Dec 19, zv241; council r108): an all-empty count-out is never kept; over the limit says the exact numbers and needs a note; a count-out typed wrong can be recounted for 15 minutes (first figure kept).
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
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = []; st.float = 150; st.allow = 5; SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(400);
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1'); await page.evaluate(() => { SSApp.keepTyped = true; }); await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(500);
  // a background sync redraw landing right on Start must not carry the count-in numbers into the count-out boxes
  const kept = await page.evaluate(() => [...document.querySelectorAll('main form[data-boxes^="Finish"] input')].filter(i => i.value).map(i => i.name + '=' + i.value));
  ok(!kept.length, 'the count-out starts with every box empty (kept: ' + kept + ')');
  const sales = page.locator('main input[aria-label*="ash sales"], main label:has-text("Cash sales") input').first();
  await sales.fill('0');
  const fin = () => page.locator('main button', { hasText: /^Finish/ }).first().click().then(() => page.waitForTimeout(400));
  const tray = () => page.evaluate(() => ((document.querySelector('#toasttray') || {}).innerText || '') + ' ' + [...document.querySelectorAll('main .outsay')].map(x => x.innerText).join(' ')); // fixw37: the count-out says it by Finish
  const sess = () => page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.slice(-1)[0]; });
  // (a) double tap with nothing typed: never kept
  await fin(); await fin(); await fin();
  let o = await sess();
  ok(!o.closeAt, 'three taps on Finish with every box empty keep nothing');
  const said = await tray();
  ok(/Nothing typed in the count yet: every bill and coin box is empty\. Type how many of each \(0 if none\)/.test(said), 'and say the boxes are empty and 0 is fine (said: ' + said.trim().slice(0, 200) + ')');
  ok(/Note for the owner \(needed if off by more than \$5\.00\)/.test(await page.locator('main').innerText()), 'the note label says when it is needed');
  // (b) over the limit: exact numbers, then a note is needed
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1'); await page.fill('input[name="b5"]', '1'); await page.fill('input[name="b1"]', '1');
  await fin();
  ok(/Counted \$156\.00, expected \$150\.00: \$6\.00 over \(more than the \$5\.00 limit\)\. Not finished yet: count again\. Same number\? Add a note/.test(await tray()), 'over the limit says counted, expected and the limit exactly');
  await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  await fin();
  o = await sess();
  ok(!o.closeAt && /Write a few words in the note first/.test(await tray()), 'the second tap with no note asks for one first');
  await page.locator('main input[name="outnote"]').first().fill("Don't know why");
  await fin();
  o = await sess();
  ok(o.closeAt && o.outTotal === 156 && o.outNote === "Don't know why", 'with a note it is kept');
  // (c) recount within 15 minutes, first figure kept
  const rc = page.locator('main details.recountout');
  ok(await rc.count() === 1 && /Typed it wrong\? Recount \(until /.test(await rc.locator('summary').innerText()), 'the result offers a recount with the time it ends');
  await rc.locator('summary').click(); await rc.locator('input').fill('151'); await rc.locator('button', { hasText: 'Save the recount' }).click(); await page.waitForTimeout(400);
  o = await sess();
  ok(o.outTotal === 151 && o.recountOut && o.recountOut.was === 156 && o.recountOut.wasAt && o.diff === 1 && o.left === 150 && o.toSafe === 1, 'the recount replaces the total, keeps the first with its time: ' + JSON.stringify([o.outTotal, o.recountOut, o.diff, o.left, o.toSafe]));
  ok(/Recounted: first count \$156\.00 at .*, recount \$151\.00 at .*The owner sees both\./.test(await page.locator('main .tillresult').innerText()) && await page.locator('main details.recountout').count() === 0, 'it says both counts and offers no second recount');
  // kinds3 (k04): cash sales typed wrong can be fixed alone; the count stays and the owner sees both figures
  await page.evaluate(() => { const S = SSApp.state(), o = S.till.sites[S.site].sessions.slice(-1)[0]; delete o.recountOut; SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(300);
  await rc.locator('summary').click(); await rc.locator('button', { hasText: 'Cash sales typed wrong' }).click(); await rc.locator('input[name=resales]').fill('1');
  await rc.locator('button', { hasText: 'Save the recount' }).click(); await page.waitForTimeout(400); o = await sess();
  ok(o.outTotal === 151 && o.sales === 1 && o.expected === 151 && o.diff === 0 && o.recountOut.salesWas === 0, 'only the cash sales are changed: ' + JSON.stringify([o.outTotal, o.sales, o.expected, o.diff, o.recountOut]));
  ok(/Cash sales changed from \$0\.00 to \$1\.00/.test(await page.locator('main .tillresult').innerText()), 'and it says so');
  // past 15 minutes: no recount
  await page.evaluate(() => { const S = SSApp.state(), o = S.till.sites[S.site].sessions.slice(-1)[0]; delete o.recountOut; o.closeAt = new Date(Date.now() - 16 * 60000).toISOString(); SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(300);
  ok(await page.locator('main details.recountout').count() === 0, 'after 15 minutes there is no recount');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
