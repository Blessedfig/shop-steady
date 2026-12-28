// Round 38 (Dec 19, zv180, zv184, zv183, zv186; council r79): the count-in keeps a draft; a late sale explains the count-in.
// Run: node tests/drawerdraft38-test.js [screenshot folder]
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
  await page.clock.install({ time: new Date('2026-12-28T11:00:00') }); // the drawer's count-in leads before 2 PM: don't depend on the hour the suite runs
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  const setup = () => page.evaluate(() => { SSApp.state().tier = 'manager'; const S = SSApp.state(), st = S.till.sites[S.site];
    const y = new Date(Date.now() - 864e5).toISOString();
    st.sessions = [{ id: 'old1', site: S.site, who: 'Someone', closedBy: 'Someone', inAt: y, closeAt: y, inTotal: 150, left: 150, toSafe: 0, diff: 0, sales: 0, refunds: 0, events: [], late: [{ amt: 14, at: y, by: 'Someone', note: 'paperback' }] }];
    st.float = 150; SSApp.save(true); location.hash = '#/till'; SSApp.route(); });
  await page.evaluate(() => { SSApp.state().tier = 'manager'; location.hash = '#/till'; SSApp.route(); }); await page.waitForTimeout(600);
  await setup(); await page.waitForTimeout(600);
  ok(/The last count-out had a late cash sale of \$14\.00/.test(await page.locator('main').innerText()), 'the count-in names last night\'s late sale');
  ok(/Late cash sale after count-out: \$14\.00 \(paperback\)/.test(await page.locator('main').innerText()), 'the history shows the late sale with its note');
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1'); await page.waitForTimeout(200);
  await page.reload(); await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'manager'; location.hash = '#/till'; SSApp.route(); }); await page.waitForTimeout(600);
  ok((await page.inputValue('input[name="b20"]')) === '7' && (await page.inputValue('input[name="b10"]')) === '1' && /Picked up where you left off/.test(await page.locator('main').innerText()), 'a reload keeps the half-typed count-in');
  await page.fill('input[name="b10"]', '2'); await page.fill('input[name="b1"]', '4'); await page.waitForTimeout(200);
  await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(400);
  const t = await page.locator('body').innerText();
  ok(/That's last night's \$14\.00 late cash sale\. Take \$14\.00 out, put it in its envelope for the owner, then count \$150\.00\./.test(t) && !/manager will see/.test(t), 'off by exactly the late sale: says so, calmly');
  await page.waitForTimeout(2600);
  await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(500);
  ok(/including last night's \$14\.00 late cash sale/.test(await page.locator('body').innerText()), 'keeping $164 is allowed, with a plain note');
  ok(await page.evaluate(() => { const S = SSApp.state(); return !localStorage.getItem('ss-till-in-' + S.site + '-' + SSApp.me()) && S.till.sites[S.site].sessions.some(x => !x.closeAt && x.inTotal === 164); }), 'the drawer started and the draft is cleared');
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions.forEach(x => { if (!x.closeAt) { x.closeAt = new Date().toISOString(); x.closedBy = 'Someone'; x.toSafe = 20; } }); SSApp.save(true); });
  ok(/1\. Ring it on the register.+2\. Take the sale amount back out.+3\. Put it in its own envelope .+with the deposit envelope\./.test(await page.evaluate(() => SSApp.tillLateSteps())), 'numbered steps; "with the deposit envelope" when there is one');
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions.forEach(x => { x.toSafe = 0; }); SSApp.save(true); });
  ok(/where the owner keeps the deposit\./.test(await page.evaluate(() => SSApp.tillLateSteps())), 'no deposit that night: "where the owner keeps the deposit"');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
