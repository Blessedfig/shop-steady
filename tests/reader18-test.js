// Dec 18 (council): one card-reader answer. Ring up (short), Ask and Skills (full) all come from SSApp.READER, say
// restart first, never write a card number on paper, and no longer say "never type card numbers by hand".
// Run: node tests/reader18-test.js [screenshot folder]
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
  const text = () => page.locator('main').evaluate(m => m.textContent);
  const open = async r => { await page.evaluate(r => { location.hash = r; SSApp.route(); }, r); await page.waitForTimeout(500); };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(600);
  const R = await page.evaluate(() => SSApp.READER);
  ok(R && /Restart/.test(R.short) && /Restart/.test(R.full) && /Never write a card number on paper/.test(R.full) && /a manager/.test(R.full), 'one shared answer: restart first, no card numbers on paper, a manager if the owner does not answer');
  await open('#/ringup');
  let t = await text();
  ok(t.includes(R.short), 'Ring up > Stuck? shows the short answer');
  ok(!/Never type card numbers by hand/.test(t), 'no "never type card numbers by hand" (the store allows keying in a declined card)');
  await open('#/ask');
  await page.fill('textarea[aria-label="Your question"]', 'the card reader is not working');
  await page.click('button:has-text("Ask")'); await page.waitForTimeout(500);
  const a = await page.locator('.askmsg.bot').last().innerText();
  ok(a.includes(R.full.slice(0, 60)) && /a manager/.test(a), 'Ask gives the full answer');
  await open('#/skills');
  t = await text();
  ok(t.includes("card reader won't start: " + R.full.slice(0, 40)), 'Skills uses the same answer');
  ok(!/restart it once, then take cash/.test(t), 'the old Skills wording is gone');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
