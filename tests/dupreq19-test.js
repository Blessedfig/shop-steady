// Round 19 (Dec 19, zv109, council r27): a request saved twice is flagged and can be removed (kept for the owner, with undo).
// Run: node tests/dupreq19-test.js [screenshot folder]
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
  const text = () => page.locator('main').innerText();
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.wants = S.wants || { list: [] };
    const base = { site: S.site, at: new Date().toISOString(), by: 'Kayla', text: 'Fourth Wing', name: 'Ann Dupreq', contact: '715-555-0177', needBy: '2027-01-02', status: 'new' };
    S.wants.list.unshift(Object.assign({ id: 'dq1', paid: 10 }, base), Object.assign({ id: 'dq2', paid: 10 }, base));
    SSApp.save(true); location.hash = '#/pickup'; SSApp.route(); });
  await page.waitForTimeout(400);
  await page.fill('input[aria-label="Customer name or phone"]', 'Dupreq'); await page.waitForTimeout(300);
  ok((await text()).match(/Possible duplicate/g)?.length === 2, 'both copies are flagged "Possible duplicate"');
  await page.locator('button', { hasText: 'Mistake or saved twice? Remove' }).first().click(); await page.waitForTimeout(200);
  ok(/It has a \$10\.00 deposit marked/.test(await text()), 'removing asks first and names the deposit');
  await page.locator('button', { hasText: /^Remove it/ }).click(); await page.waitForTimeout(300);
  const st = await page.evaluate(() => SSApp.state().wants.list.filter(x => /^dq/.test(x.id)).map(x => x.status + ':' + (x.removedBy || '')));
  ok(st.filter(x => /^removed:/.test(x)).length === 1 && st.filter(x => x === 'new:').length === 1, 'one is marked removed (kept, with who), one stays: ' + st.join(' '));
  ok(!/Possible duplicate/.test(await text()), 'the flag is gone once only one is left');
  await page.locator('.toast button', { hasText: 'Undo' }).last().click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => SSApp.state().wants.list.filter(x => /^dq/.test(x.id) && x.status === 'new').length) === 2, 'undo brings it back');
  const dn = await page.evaluate(() => SSApp.state().wants.list.find(x => /^dq/.test(x.id) && x.status === 'removed'));
  ok(!dn, 'after undo nothing is removed');
  await page.locator('button', { hasText: 'Mistake or saved twice? Remove' }).first().click(); await page.waitForTimeout(200);
  ok(await page.locator('button', { hasText: 'Remove it: the deposit is on the other one' }).count() === 1, 'with a deposit on both, the button says the deposit stays on the other one');
  await page.locator('button', { hasText: /^Remove it/ }).click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => (SSApp.state().wants.list.find(x => /^dq/.test(x.id) && x.status === 'removed') || {}).depositNote) === 'deposit kept on the other request', 'the owner sees where the deposit went');
  await page.locator('.toast button', { hasText: 'Undo' }).last().click(); await page.waitForTimeout(300);
  await page.locator('button', { hasText: 'Not the same' }).first().click(); await page.waitForTimeout(300);
  ok(!/Possible duplicate/.test(await text()), '"Not the same" clears the flag on both');
  await shot('dupreq19');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
