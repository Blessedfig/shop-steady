// Run: node tests/usedin-test.js [screenshot folder]
// "Price used books" (app/usedin.js):
//   A. rules without a browser: ISBN checks, the EAN-5 price add-on, condition pricing, sticker codes, Code 128 symbols,
//      label sheets, the Shopify import file
//   B. in the demo app (needs Playwright): staff scan an ISBN, type the back-cover price, tap Good, add to the pile; a
//      "worth a closer look" book waits for the owner; tier stickers; the sticker sheet's barcode reads back with the same
//      barcode reader the app uses for the camera; the manager sees the Shopify file; no page errors
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const U = require(path.join(ROOT, 'app', 'usedin.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// A. rules
ok(U.isbn13('978-0-14-044913-6') === '9780140449136', 'ISBN-13 with dashes');
ok(U.isbn13('0140449132') === '9780140449136', 'ISBN-10 becomes ISBN-13');
ok(U.isbn13('9780140449137') === '', 'a wrong check digit is refused');
ok(U.addonPrice('978014044913651799') === 17.99, 'price add-on 51799 = $17.99');
ok(U.addonPrice('978014044913690000') === null && U.addonPrice('9780140449136') === null, 'no add-on or 90000 = no price');
let s = U.suggest(17.99, 'G');
ok(s.price === 6 && /Good = 33% of \$17\.99/.test(s.why), 'Good = a third of $17.99 → $6: ' + s.why);
ok(U.suggest(17.99, 'L').price === 9, 'Like new = half → $9');
ok(U.suggest(7.99, 'R').price === 2 && /floor/.test(U.suggest(7.99, 'R').why), 'never under the $2 floor');
ok(U.suggest(17.99, 'G', {round:'99'}).price === 5.99 && U.suggest(16.99, 'G', {round:'half'}).price === 5.5, '.99 and half-dollar rounding');
ok(U.suggest(null, 'V').guessed && U.suggest(null, 'V').price === 5, 'no new price: uses the typical-book guess and says so');
ok(U.suggest(20, 'G', {pct:{G:0.5}}).price === 10, 'the store\'s own share is used');
ok(U.usedCode('9780140449136', 'G') === 'U9780140449136G' && U.tierCode(4) === 'UT0400', 'sticker codes');
ok(U.parseCode('U9780140449136G').cond === 'G' && U.parseCode('UT0400').price === 4 && U.parseCode('9780140449136') === null, 'sticker codes read back');
// Code 128: every symbol is 11 modules (stop 13), all different; a known checksum
const W = U.c128Widths('UT0400');
ok(W.reduce((a, b) => a + b, 0) === 11 * (U.c128Values('UT0400').length - 1) + 13, 'every symbol is 11 modules wide');
const v = U.c128Values('UT0400');
ok(v[0] === 104 && v[1] === 53 && v[2] === 52 && v[3] === 99 && v[4] === 4 && v[5] === 0, 'UT in Code B, then Code C for 0400');
ok(U.c128Values('U9780140449136G').length < 'U9780140449136G'.length + 3, 'digits packed in pairs (shorter barcode)');
ok(U.c128Values('U9780140449136G')[1] === 53 && U.c128Values('U9780140449136G')[2] === 25, 'odd digit run: first digit in B, rest in C');
const sheet = U.sheetHtml(U.stickers([{kind:'used', code:'U9780140449136G', title:'The Odyssey', cond:'G', price:6, qty:31}], 'Blessed Fig'), 'avery5160', 2);
ok(sheet.pages === 2 && sheet.per === 30 && (sheet.html.match(/class="ub-st"/g) || []).length === 31, '31 stickers after 2 used labels = 2 sheets of 30');
ok(/@page\{size:letter;margin:0\}/.test(sheet.css) && /grid-template-columns:repeat\(3,2\.625in\)/.test(sheet.css), 'Avery 5160 grid');
ok(/<script|onerror/i.test(U.sheetHtml(U.stickers([{code:'UT0400', title:'<img src=x onerror=alert(1)>', price:4, qty:1}]), 'thermal', 0).html.replace(/&lt;img src=x onerror=alert\(1\)&gt;/, '')) === false, 'titles are escaped on stickers');
const csv = U.shopifyCsv([{kind:'used', code:'U9780140449136G', isbn:'9780140449136', title:'The Odyssey', author:'Homer', cond:'G', price:6, qty:1},
  {kind:'used', code:'U9780140449136G', title:'The Odyssey', cond:'G', price:6, qty:2}, {kind:'tier', code:'UT0400', price:4, qty:10}], 'Blessed Fig');
ok(csv.length === 2 && csv[1][9] === 'U9780140449136G' && csv[1][11] === 3 && csv[1][17] === 'U9780140449136G' && csv[1][1] === 'The Odyssey (used, Good)', 'Shopify file: one row per code, copies added, tiers left out');

// B. in the browser
(async () => {
  let pw; try { pw = require('playwright'); } catch (e) { console.log('SKIP browser part (no Playwright)'); return done(); }
  const b = await pw.chromium.launch();
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm' };
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1280, height: 900 }, 'desktop']]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    await ctx.route('https://openlibrary.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ docs: [{ title: 'The Odyssey', author_name: ['Homer'], first_publish_year: 1996 }] }) }));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    const go = async (tier, hash) => { await page.evaluate(o => { const A = SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(250); };
    const txt = () => page.locator('main').innerText();
    await go('staff', '#/usedin');
    { const t0 = await txt(); ok(/Price used books/.test(t0) && /1\. Scan the book/.test(t0) && !/\bnull\b/.test(t0), tag + ': staff open Price used books ' + (/Price used books/.test(t0) ? '' : t0.slice(0, 300))); }
    const box = page.getByLabel('ISBN of the used book');
    await box.fill('9780140449136'); await box.press('Enter');
    await page.waitForSelector('#ub-draft input[aria-label="Title"]');
    ok(await page.locator('#ub-draft input[aria-label="Title"]').inputValue() === 'The Odyssey', tag + ': title found from the ISBN');
    ok(!/^null$/m.test(await txt()), tag + ': no stray "null" on the screen');
    await page.getByLabel('New price printed on the book').fill('17.99'); await page.getByLabel('New price printed on the book').dispatchEvent('change');
    await page.getByRole('radio', { name: 'Good', exact: true }).click();
    ok(await page.getByLabel('Sticker price').inputValue() === '6.00' && /33% of \$17\.99/.test(await txt()), tag + ': Good on a $17.99 book suggests $6.00');
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'usedin-1-price-phone.png'), fullPage: true });
    await page.getByRole('button', { name: 'Add to the pile' }).click(); await page.waitForTimeout(200);
    ok(/The pile: 1 book/.test(await txt()) && /U9780140449136G/.test(await txt()), tag + ': in the pile with its sticker code');
    // a signed copy waits for the owner
    await box.fill('9780140449136'); await box.press('Enter'); await page.waitForSelector('#ub-draft input[aria-label="Title"]');
    await page.getByRole('radio', { name: 'Very good' }).click();
    await page.locator('#ub-draft summary').click(); await page.getByLabel(/Signed or inscribed/).check();
    await page.getByRole('button', { name: 'Add to the pile' }).click(); await page.waitForTimeout(200);
    ok(/Set aside for a closer look \(1\)/.test(await txt()) && /The pile: 1 book/.test(await txt()), tag + ': a signed copy is set aside, not stickered');
    ok(await page.locator('main a[href*="LH_Sold=1"]').count() === 1, tag + ': with an eBay sold-prices link');
    // tier stickers
    await page.locator('main details.card summary', { hasText: 'Price-tier' }).click();
    await page.getByLabel('Tier price').selectOption('4'); await page.getByLabel('How many stickers').fill('3');
    await page.locator('main details.card').getByRole('button', { name: 'Add to the pile' }).click(); await page.waitForTimeout(200);
    ok(/The pile: 4 books/.test(await txt()) && /UT0400/.test(await txt()), tag + ': 3 × $4 tier stickers added');
    ok(!/Send .* to Shopify|Download a Shopify import file/.test(await txt()) && /A manager or the owner sends/.test(await txt()), tag + ': staff can\'t send to Shopify');
    // the printed barcode reads back
    const read = await page.evaluate(async () => {
      const U = SSUsed, svg = U.barsSvg('U9780140449136G', { h: 60 });
      const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg width="' + 3 * (U.c128Widths('U9780140449136G').reduce((a, b) => a + b, 0) + 20) + '" height="120" '));
      await img.decode(); const c = document.createElement('canvas'); c.width = img.width + 40; c.height = img.height + 40; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 20, 20);
      await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'vendor/barcode-detector.js'; sc.onload = ok; sc.onerror = no; document.head.append(sc); });
      const m = window.BarcodeDetectionAPI; m.setZXingModuleOverrides({ locateFile: (p, pre) => /\.wasm$/.test(p) ? new URL('vendor/zxing_reader.wasm', location.href).href : pre + p });
      const BD = m.BarcodeDetector;
      const r = await new BD({ formats: ['code_128'] }).detect(c); return r.map(x => x.rawValue);
    }).catch(e => 'error: ' + e.message);
    ok(Array.isArray(read) && read[0] === 'U9780140449136G', tag + ': the sticker barcode reads back as U9780140449136G (' + JSON.stringify(read) + ')');
    // nothing knows it: set aside as possibly novel, with the reason
    await ctx.route('https://openlibrary.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"docs":[]}' }));
    await box.fill('9780000000002'); await box.press('Enter'); await page.waitForSelector('#ub-draft input[aria-label="Title"]');
    ok(/Not found/.test(await txt()) && /No record found\. Type the title and price below to price it, or set it aside for the owner/.test(await txt()) && !/worth a lot/.test(await txt()), tag + ': an unknown ISBN is set aside for the owner, not called rare');
    await page.locator('#ub-draft input[aria-label="Title"]').fill('Odd Leather Atlas');
    await page.getByRole('radio', { name: 'Fair' }).click();
    await page.getByLabel('What made you stop on this one?').fill('leather spine, no price anywhere');
    await page.locator('#ub-draft').getByRole('button', { name: 'Add to the pile' }).click(); await page.waitForTimeout(200);
    ok(/Set aside for a closer look \(2\)/.test(await txt()) && /leather spine, no price anywhere/.test(await txt()), tag + ': it waits for the owner with what made staff stop');
    // manager
    await go('manager', '#/usedin');
    ok(/Download a Shopify import file/.test(await txt()) && await page.getByRole('button', { name: 'OK, into the pile' }).count() === 2, tag + ': manager gets the Shopify file and the price check');
    await page.getByLabel('What it turned out to be').last().fill('1890s county atlas, about $150 sold');
    await page.getByRole('button', { name: 'Sell it another way' }).last().click(); await page.waitForTimeout(200);
    ok(/What we learned from the odd ones \(1\)/.test(await txt()), tag + ': the owner\'s answer is kept so staff learn what to stop for');
    await page.getByRole('button', { name: 'OK, into the pile' }).click(); await page.waitForTimeout(200);
    ok(/The pile: 5 books/.test(await txt()), tag + ': checked copy joins the pile');
    if (OUT) await page.screenshot({ path: path.join(OUT, 'usedin-2-pile-' + tag + '.png'), fullPage: true });
    // the sheet renders for print
    await page.evaluate(() => { window.print = () => {}; });
    await page.getByRole('button', { name: /Print stickers/ }).click(); await page.waitForTimeout(150);
    ok(await page.locator('.ub-print .ub-st').count() === 5, tag + ': print sheet has 5 stickers');
    if (OUT && tag === 'desktop') { await page.emulateMedia({ media: 'print' }); await page.setViewportSize({ width: 816, height: 1056 }); await page.screenshot({ path: path.join(OUT, 'usedin-3-sheet.png') }); await page.emulateMedia({ media: 'screen' }); }
    ok(!errs.length, tag + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
