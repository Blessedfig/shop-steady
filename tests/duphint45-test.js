// Round 45 (Dec 19, zv213, zv208; council r94): the duplicate line shows while typing, before Save.

// Run: node tests/duphint45-test.js [screenshot folder]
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
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.wants = S.wants || { list: [] };
    S.wants.list = [{ id: 'r1', text: 'Heartstopper 5', name: 'Robin', contact: '715-555-0255', site: S.site, status: 'new', at: new Date().toISOString() }];
    SSApp.save(true); SSApp.route = () => { document.querySelector('main').replaceChildren(SSApp.quickJot()); }; SSApp.route(); });
  await page.waitForTimeout(300);
  const box = page.locator('input[aria-label="A customer wants"]').first(), hint = page.locator('main .duphint').first();
  await box.pressSequentially('Hear', { delay: 130 }); await page.waitForTimeout(400);
  ok(!(await hint.isVisible()), 'nothing while only part of a title is typed');
  await box.pressSequentially('tstopper 5 for Robin 715-555-0255', { delay: 130 }); await page.waitForTimeout(400);
  const t = await hint.innerText();
  ok(await hint.isVisible() && /⚠️ Robin already has Heartstopper 5 \(not ordered yet\)\. Same one\? See it on Customer pickup ›/.test(t), 'before Save, a line names what Robin already has: ' + JSON.stringify(t));
  ok(await page.evaluate(() => SSApp.state().wants.list.length === 1), 'nothing was saved yet');
  await page.waitForTimeout(3000);
  ok(await hint.isVisible(), 'the line stays (no fade)');
  await box.fill(''); await box.pressSequentially('Wings of Fire 3 for Robin 715-555-0255', { delay: 120 }); await page.waitForTimeout(400);
  ok(!(await hint.isVisible()), 'a different book shows nothing');
  await page.evaluate(() => { delete SSApp.route; SSApp.startWant({ ask: 'Heartstopper 5', name: 'Robin', contact: '715-555-0255' }); }); await page.waitForTimeout(800);
  const h2 = page.locator('main .duphint').first();
  ok(await h2.isVisible() && /Robin already has Heartstopper 5/.test(await h2.innerText()), 'the order form says so too, before anything is saved');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
