// Round 33 (Dec 19, zv163, council r72): one save shows one Undo message, naming a place staff can find.

// Run: node tests/oneundo33-test.js [screenshot folder]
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
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/home'; SSApp.route(); }); await page.waitForTimeout(600);
  const jotHere = () => page.evaluate(() => { if (!document.querySelector('input[aria-label="A customer wants"]')) document.querySelector('main').prepend(SSApp.quickJot()); });
  await jotHere(); await page.waitForTimeout(300);
  const box = page.locator('input[aria-label="A customer wants"]').first();
  await box.fill('a 50 dollar gift card for her grandson'); await box.press('Enter'); await page.waitForTimeout(400);
  await page.locator('main button:visible', { hasText: 'No, save it as a note' }).first().click(); await page.waitForTimeout(400);
  const toasts = await page.locator('.toast', { hasText: 'Saved' }).allInnerTexts();
  ok(toasts.length === 1, 'saving as a note shows one Saved message, not two (' + toasts.length + ')');
  ok(/Saved by you today/.test(toasts[0] || '') && !/More room page/.test(toasts[0] || ''), 'it names where to remove it later (Saved by you today)');
  await page.locator('.toast button', { hasText: 'Undo' }).first().click(); await page.waitForTimeout(400);
  ok(await page.locator('.toast button', { hasText: 'Undo' }).count() === 0 && (await page.evaluate(() => ((SSApp.state().wants || {}).list || []).some(w => /grandson/.test(w.text)))) === false && /Request deleted/.test(await page.locator('body').innerText()), 'after Undo no Undo is left and the note is gone');
  // round 35 (zv171, council r75): three requests typed fast with Enter all save (the redraw puts the cursor back)
  await page.evaluate(() => { window.__route = SSApp.route; SSApp.route = () => { document.querySelector('main').replaceChildren(SSApp.quickJot()); }; SSApp.route(); });
  const before = await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length);
  await page.locator('main input[aria-label="A customer wants"]').click();
  // human speed (a scanner is under 50 ms a key), no tap between: the cursor must be back in the box after each Enter
  for (const x of ['Dune pb', 'Kids atlas', 'Holes']) { await page.keyboard.type(x, { delay: 120 }); await page.keyboard.press('Enter'); }
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => ((SSApp.state().wants || {}).list || []).slice(0, 3).map(w => w.text));
  ok(after.length === 3 && (await page.evaluate(() => ((SSApp.state().wants || {}).list || []).length)) === before + 3 && after.includes('Kids atlas'), 'three requests typed fast with Enter all save (' + after.join(' | ') + ')');
  await page.evaluate(() => { SSApp.route = window.__route; });
  // round 34 (council r73): messages stack instead of piling up, at most two unless they carry an Undo
  await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  await page.evaluate(() => { SSApp.toast('one'); SSApp.toast('two'); SSApp.undoToast('three with undo', () => {}, 8000, 'Undo'); SSApp.toast('four'); });
  await page.waitForTimeout(200);
  const left = await page.locator('#toasttray .toast').allInnerTexts();
  ok(left.length <= 3 && left.some(x => /three with undo/.test(x)) && left.some(x => /four/.test(x)) && !left.some(x => /^one/.test(x)), 'messages stack in one column; old plain ones close, an Undo stays (' + left.length + ')');
  const boxes = await page.locator('#toasttray .toast').evaluateAll(ts => ts.map(t => t.getBoundingClientRect()).map(r => [Math.round(r.top), Math.round(r.bottom)]));
  ok(boxes.every((r, i) => i === 0 || r[0] >= boxes[i - 1][1] - 1), 'and they don\'t sit on top of each other');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
