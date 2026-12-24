// Round 43 (Dec 19, zv203; council r89): the duplicate warning names the matching request; typed verbs leave titles.

// Run: node tests/dupname43-test.js [screenshot folder]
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
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.wants = S.wants || { list: [] }; S.wants.list = []; SSApp.save(true); SSApp.route = () => { document.querySelector('main').replaceChildren(SSApp.quickJot()); }; SSApp.route(); });
  await page.waitForTimeout(300);
  const box = page.locator('input[aria-label="A customer wants"]').first();
  const say = async t => { await box.fill(t); await box.press('Enter'); await page.waitForTimeout(600); };
  await page.evaluate(() => { const S = SSApp.state(); S.wants.list.push({ id: 'h1', text: 'Hold Fourth Wing', name: 'Dana', contact: '715-555-0181', site: S.site, status: 'new', hold: true, holdUntil: '2026-12-23', at: new Date().toISOString() }); SSApp.save(true); });
  await say('order Iron Flame for Dana 715-555-0181');
  const titles = await page.evaluate(() => SSApp.state().wants.list.map(w => w.text));
  ok(titles.includes('Iron Flame'), 'a lowercase "order" leaves the title: ' + JSON.stringify(titles));
  await say('Fourth wing for Dana 715-555-0181');
  const t = await page.locator('#toasttray, body').first().innerText();
  ok(/Dana already has Hold: Fourth Wing \(hold until [^)]+\)\. Same book\? Tap Undo\. Saved: Fourth wing/.test(t), 'the save message names the matching hold first, with its date');
  ok(!/also has: Iron Flame/.test(t), 'and does not point at the other book');
  await say('order of the phoenix for Ann 715-555-0100');
  ok(await page.evaluate(() => SSApp.state().wants.list.some(w => w.text === 'order of the phoenix')), '"order of the phoenix" stays as typed');
  await page.evaluate(() => { location.hash = '#/pickup'; delete SSApp.route; });
  const chips = await page.evaluate(() => { const S = SSApp.state(); const nw = S.wants.list.find(w => w.text === 'Fourth wing'); return SSApp.sameCustomer(nw).map(SSApp.reqTitle); });
  ok(chips.join() === 'Hold: Fourth Wing', 'the twin is the hold, shown as "Hold: Fourth Wing"');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
