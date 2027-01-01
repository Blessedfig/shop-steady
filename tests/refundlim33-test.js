// Round 33 (Dec 19, zv165, council r71): the refund answer names the limit before it says "store credit".

// Run: node tests/refundlim33-test.js [screenshot folder]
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
  let pinAns = '3333'; // the sample manager PIN
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(pinAns) : d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/away/refund'; SSApp.route(); }); await page.waitForTimeout(800);
  const tap = async (g, lab) => { await page.locator('main [role=group][aria-label="' + g + '"] button', { hasText: lab }).first().click(); await page.waitForTimeout(150); };
  await tap('Did they buy it here?', 'Yes'); await tap('How is it?', 'Looks read'); await tap('When did they buy it?', 'In the last 30'); await tap('Proof they bought it here?', 'No receipt');
  const t = await page.locator('main').innerText();
  ok(/Store credit if it's \$\d+(\.\d\d)? or less\./.test(t), 'the answer says "Store credit if it\'s $N or less"');
  // anchor 4 (a11): the over-the-limit rule folds under Why?; the answer line's next step opens the amount box
  ok(await page.locator('main .refundlim').count() === 1 && /Type the amount above: it goes to the owner first/.test(await page.locator('main .refundlim').textContent()), 'and over the limit: type the amount and it goes to the owner first');
  await page.locator('main .retpin .amtnow').click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label') === 'Amount in dollars'), '"Type the amount now" puts the cursor in the amount box');
  // round 34 (zv167, council r73): a second tap doesn't record the same refund twice, unless asked
  const nref = () => page.evaluate(() => { const st = SSApp.state(); const hb = (st.handbook || {})[st.site] || {}; return (hb.awayLog || []).filter(x => x.sit === 'refund' && (x.sticker || x.amt) === 32).length; }); // fixw42: no receipt logs sticker $32 + tax
  await page.fill('main input[aria-label="Amount in dollars"]', '32');
  const check = page.locator('main button', { hasText: 'Check my limit' }).first();
  await page.evaluate(() => document.querySelectorAll('main .away-ans .seg[role=group]').forEach(g => { if (!g.querySelector('[aria-pressed=true]')) g.querySelector('button').click(); })); // w31: a refund's Check waits for the questions
  await check.click(); await page.waitForTimeout(1700);
  ok((await nref()) === 1, 'the first tap records the refund');
  await check.click(); await page.waitForTimeout(400);
  ok((await nref()) === 1 && (await page.locator('.toast button', { hasText: 'Record it again' }).count()) === 1, 'a second tap adds nothing and offers "Record it again"');
  await page.locator('.toast button', { hasText: 'Record it again' }).click(); await page.waitForTimeout(400);
  ok((await nref()) === 2, '"Record it again" records a second one');
  // round 36 (zv178, council r77): after a reload the same refund (same note) is still caught, and Undo names it
  const again = async () => { await page.reload(); await page.waitForTimeout(900); await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/away/refund'; SSApp.route(); }); await page.waitForTimeout(700);
    await page.fill('main input[aria-label="Amount in dollars"]', '32'); await page.locator('main label.f', { hasText: 'Note' }).locator('input, textarea').first().fill('Returned Dune paperback');
    await page.evaluate(() => document.querySelectorAll('main .away-ans .seg[role=group]').forEach(g => { if (!g.querySelector('[aria-pressed=true]')) g.querySelector('button').click(); })); 
    await page.locator('main button', { hasText: 'Check my limit' }).first().click(); await page.waitForTimeout(500); };
  await again(); ok((await nref()) === 3, 'a new note is a new refund');
  ok(await page.locator('main button', { hasText: /Not doing it\? Undo this \$(32(\.00)?|33\.76) \(\d/ }).count() === 1, 'the Undo names the amount and time');
  await again(); ok((await nref()) === 3 && /already recorded at \d/.test(await page.locator('body').innerText()), 'the same refund after a reload is not added twice');
  ok(await page.evaluate(() => { const st = SSApp.state(); return !!(st.handbook[st.site].awayLog || []).find(x => x.again); }), '"Record it again" is marked for the owner');
  await shot('refundlim33');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
