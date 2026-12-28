// Round 41 (Dec 19, zv197, zv190, zv195; council r85): Saved by you today counts owner questions and decisions; "held till" is a hold.

// Run: node tests/mysaved41-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; (SSApp.state().wants || { list: [] }).list = ((SSApp.state().wants || {}).list || []).filter(w => w.by !== SSApp.me()); SSApp.save(true); });
  await page.evaluate(() => SSApp.ownerAsk('The bathroom sink drips'));
  await page.evaluate(() => { location.hash = '#/away/refund'; SSApp.route(); }); await page.waitForTimeout(600);
  await page.fill('main input[aria-label="Amount in dollars"]', '18'); await page.locator('main label.f', { hasText: 'Note' }).locator('input, textarea').first().fill('Unopened, receipt');
  await page.evaluate(() => document.querySelectorAll('main .away-ans .seg[role=group]').forEach(g => { if (!g.querySelector('[aria-pressed=true]')) g.querySelector('button').click(); })); // w31: a refund's Check waits for the questions
  await page.locator('main button', { hasText: 'Check and tell the owner' }).first().click(); await page.waitForTimeout(500);
  await page.evaluate(() => { window.__route = SSApp.route; SSApp.route = () => { document.querySelector('main').replaceChildren(SSApp.quickJot()); }; SSApp.route(); }); await page.waitForTimeout(300);
  ok(/📝 Saved by you today \(2: 1 question, 1 decision\)/.test(await page.locator('main').innerText()), 'the Home count includes the owner question and the refund decision');
  await page.evaluate(() => { SSApp.route = window.__route; location.hash = '#/jot/mine'; SSApp.route(); }); await page.waitForTimeout(700);
  const t = await page.locator('main').innerText();
  ok(/Questions to the owner today \(1\)/.test(t) && /bathroom sink drips/.test(t) && /Decisions you wrote down today \(1\)/.test(t) && /\$18\.00 · .+ · Unopened, receipt/.test(t), 'the page lists both, with links to where they live');
  ok(/No customer requests saved by you today/.test(t) && !/Nothing saved by you today yet/.test(t), 'and does not say "nothing saved"');
  await page.evaluate(() => { SSApp.route = () => { document.querySelector('main').replaceChildren(SSApp.quickJot()); }; SSApp.route(); }); await page.waitForTimeout(300);
  const box = page.locator('input[aria-label="A customer wants"]').first();
  await box.fill('Mai wants The Wild Robot held till Monday 715-555-0131'); await box.press('Enter'); await page.waitForTimeout(500);
  ok(await page.locator('main input[aria-label="Hold for (name)"]').isVisible(), '"held till Monday" opens the hold form');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
