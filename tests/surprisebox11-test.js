// Round 11 (council-backed, 5 of 6 testers): the check-in line buttons. A box nobody expected: add a line, +1 twice,
// + damaged once, and the line says it plainly; "− 1" sits at the far end and the buttons don't move when a count
// appears; Done with nothing counted asks first, in the page; a reload keeps the counts; after Done it says what was saved.
// Run: node tests/surprisebox11-test.js [screenshot folder]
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
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForTimeout(800);
  const text = () => page.locator('main').innerText();
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;

  // a fresh surprise box
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.receiving = (S.receiving || []).filter(x => x.site !== S.site); SSApp.save(true);
    if (window.SSAllIn) SSAllIn.expected = () => []; location.hash = '#/checkin'; SSApp.route(); });
  await page.waitForTimeout(400);
  await page.fill('input[aria-label="Who the box is from"]', 'Ingram');
  await page.locator('button', { hasText: 'Start checking it in' }).first().click(); await page.waitForTimeout(500);
  const hash = await page.evaluate(() => location.hash);

  // Done with nothing counted: asks in the page (no browser dialog), Keep counting stays
  await page.locator('main button', { hasText: 'Done checking in' }).click(); await page.waitForTimeout(200);
  ok(/No copies counted yet\. Finish anyway\?/.test(await text()), '0 copies: "No copies counted yet. Finish anyway?" shows in the page');
  ok(await page.locator('main button', { hasText: /^Finish$/ }).count() === 1 && await page.locator('main button', { hasText: 'Keep counting' }).count() === 1, 'it offers Finish and Keep counting');
  await page.locator('main button', { hasText: 'Keep counting' }).click(); await page.waitForTimeout(200);
  ok(await page.evaluate(() => location.hash) === hash && !/Finish anyway/.test(await text()), 'Keep counting stays on the box');
  ok(await page.evaluate(h => !SSApp.state().receiving.find(x => '#/checkin/' + x.id === h).desk, hash), 'nothing was marked done');

  // add a line by scanning, then take its count back to 0 so the buttons start empty
  await page.fill('main input[aria-label="Barcode"]', '9780000000200'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  await page.locator('main .ciminus').first().click(); await page.waitForTimeout(200);
  ok(/No copies counted yet/.test(await page.locator('main .cicount').first().innerText()), 'the line is at 0 copies');
  const plus = page.locator('main .ciplus').first(), bad = page.locator('main .cibad').first(), minus = page.locator('main .ciminus').first();
  const p0 = await plus.boundingBox(), d0 = await bad.boundingBox();
  ok(p0.height >= 44 && d0.height >= 44, '+1 and + damaged are at least 44px tall (' + p0.height + ', ' + d0.height + ')');
  ok(d0.x - (p0.x + p0.width) >= 8, 'at least 8px between +1 and + damaged (' + Math.round(d0.x - (p0.x + p0.width)) + ')');
  ok(!(await minus.isVisible()), 'at 0 copies the − 1 button is not shown');

  await plus.click(); await page.waitForTimeout(150);
  const p1 = await plus.boundingBox(), d1 = await bad.boundingBox(), m1 = await minus.boundingBox();
  ok(p1.x === p0.x && p1.y === p0.y && d1.x === d0.x && d1.y === d0.y, 'going 0 to 1 moves no button under the finger');
  ok(await minus.isVisible() && (m1.x > d1.x + d1.width + 8 || m1.y >= d1.y + d1.height + 8), '− 1 shows at the far end, away from +1 and Mark 1 damaged (its own row on a phone: anchor 18 longer label)');
  const under = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e && e.className; }, [p0.x + p0.width / 2, p0.y + p0.height / 2]);
  ok(/ciplus/.test(under), 'where +1 was is still +1, not undo (' + under + ')');
  ok((await page.locator('main .cicount').first().innerText()) === '1 copy: good', 'one tap: "1 copy: good"');
  await plus.click(); await page.waitForTimeout(150);
  await bad.click(); await page.waitForTimeout(150);
  ok((await page.locator('main .cicount').first().innerText()) === '2 copies: 1 good, 1 damaged', '+1 twice, + damaged once: "2 copies: 1 good, 1 damaged"');

  // a second line, and the running total
  await page.fill('main input[aria-label="Barcode"]', '9780000000101'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  ok(/So far: 3 copies on 2 lines \(1 damaged\)/.test(await text()), 'running total: "So far: 3 copies on 2 lines (1 damaged)"');
  await shot('surprisebox11-counting-phone');

  // + damaged on a line with no good copy left counts a new damaged copy (never "0 copies, 1 damaged")
  const cnt = await page.evaluate(h => { const x = SSApp.state().receiving.find(y => '#/checkin/' + y.id === h); const l = {id: 'tbad', code: 'X1', t: 'Test only', got: 0, bad: 0, qty: 0}; x.lines.push(l); SSApp.save(true); SSApp.route(); return true; }, hash);
  await page.waitForTimeout(300);
  await page.locator('main .item', { hasText: 'Test only' }).locator('.cibad').click(); await page.waitForTimeout(150);
  ok(cnt && (await page.locator('main .item', { hasText: 'Test only' }).locator('.cicount').innerText()) === '1 copy: damaged', '+ damaged on an empty line: "1 copy: damaged"');

  // a tap is kept after a fast reload, even when a sync swapped in a fresh copy of the box first
  await page.evaluate(h => { const S = SSApp.state(); S.receiving = JSON.parse(JSON.stringify(S.receiving)); }, hash);
  await page.locator('main .item', { hasText: 'Test only' }).locator('.ciplus').click();
  await page.reload(); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view')); await page.waitForTimeout(600);
  const kept = await page.locator('main .cicount').allInnerTexts();
  ok(kept.includes('2 copies: 1 good, 1 damaged'), 'after reload the first line still says "2 copies: 1 good, 1 damaged"');
  ok(kept.filter(t => t === '2 copies: 1 good, 1 damaged').length === 2, 'the tap made just before the reload (after a sync swap) was kept (' + kept.join(' | ') + ')');

  // Done: clear words after, and Edit count opens the buttons again
  await page.locator('main button', { hasText: 'Done checking in' }).click(); await page.waitForTimeout(300);
  ok(/#\/checkin$/.test(await page.evaluate(() => location.hash)), 'Done with copies counted goes straight back to the list');
  await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(400);
  const t = await text();
  ok(/Checked in: 5 copies\. To change it, tap Edit count\./.test(t) && !/tap to redo/.test(t), 'after Done: "Checked in: 5 copies. To change it, tap Edit count."');
  ok(await page.locator('main .ciplus').count() === 0, 'after Done the +1 buttons are put away, so a tap can\'t count by mistake');
  await shot('surprisebox11-done-phone');
  await page.locator('main button', { hasText: 'Edit count' }).click(); await page.waitForTimeout(200);
  ok(await page.locator('main .ciplus').count() > 0 && await page.locator('main button', { hasText: 'Done checking in' }).count() === 1, 'Edit count brings the buttons and Done back');

  ok(!errs.length, 'no page errors or browser dialogs' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' failed' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
