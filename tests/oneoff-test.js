// Run: node tests/oneoff-test.js [screenshot folder]
// "Add a one-off item" (app/oneoff.js):
//   A. rules without a browser: tag codes, checks, the saved line, tags per copy, the paper sheets, the Shopify import file
//   B. in the demo app (needs Playwright): staff add an antique with a photo and print its tag; the kind stays picked;
//      the tag barcode reads back; a manager sees the Shopify file; the batch list and blank sheet render; no page errors
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const O = require(path.join(ROOT, 'app', 'oneoff.js'));
const U = require(path.join(ROOT, 'app', 'usedin.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// A. rules
const day = new Date(2026, 11, 17, 10, 0, 0);
ok(O.makeCode(day, 423) === 'Q2612170423' && O.isCode('Q2612170423'), 'code = Q + YYMMDD + 4 digits');
ok(!O.isCode('9780140449136') && !O.isCode('U9780140449136G') && !O.isCode('Q261217042'), 'book and used-book codes are not tag codes');
const many = []; for (let i = 0; i < 200; i++) many.push({code:O.freshCode(many, day)});
ok(new Set(many.map(x => x.code)).size === 200, '200 new codes in a day, none repeated');
ok(/few words/.test(O.problem({title:' ', price:5, qty:1})) && /price/.test(O.problem({title:'Lamp', price:'', qty:1})) && /whole number/.test(O.problem({title:'Lamp', price:5, qty:1.5})), 'missing words, price, or a half item is caught');
ok(O.problem({title:'Lamp', price:'45', qty:'2', cost:''}) === '' && /number/.test(O.problem({title:'Lamp', price:45, qty:1, cost:'abc'})), 'a good item passes; a bad cost is caught');
const l = O.makeLine({id:'x1', title:'  Brass oil lamp  ', price:'45', qty:'2', cat:'Antique', cost:'12.5', details:'1920s', online:true, photo:'data:image/jpeg;base64,AAA', thumb:'data:t'}, 'Q2612170423', 'sam');
ok(l.title === 'Brass oil lamp' && l.price === 45 && l.qty === 2 && l.cost === 12.5 && l.photo === true && !('data' in l) && l.status === 'waiting', 'saved line keeps no photo data, only that there is one');
ok(O.margin(l) === 72, 'margin 72% on $45, paid $12.50');
const t = O.tags([l], 'Blessed Fig');
ok(t.length === 2 && t[0].code === 'Q2612170423' && t[0].cond === 'Antique' && t[0].price === 45, 'one tag per copy, kind shown on the tag');
const sheet = U.sheetHtml(t, 'thermal', 0);
ok(sheet.pages === 2 && /Brass oil lamp/.test(sheet.html) && /\$45\.00/.test(sheet.html), 'thermal: one tag per label');
ok(U.c128Values('Q2612170423').length === 10, 'tag barcode is short (letter, then the digits packed in pairs)');
const bl = O.batchSheet([l, Object.assign({}, l, {code:'Q2612170424', title:'<b>x</b>', status:'sent', cost:null})], 'Blessed Fig', c => '[' + c + ']', day);
ok(/one-off items, Dec 17, 2026/.test(bl.html) && /\[Q2612170423\]/.test(bl.html) && /In Shopify/.test(bl.html) && /\$180\.00 at full price/.test(bl.html) && !/<b>x<\/b>/.test(bl.html), 'batch list: date, barcodes, status, total, escaped');
const bs = O.blankSheet('Blessed Fig', ['Antique', 'Gift'], 18);
ok((bs.html.match(/<tr>/g) || []).length === 19 && /Kinds: Antique, Gift/.test(bs.html), 'blank sheet: 18 rows and the store\'s kinds');
const csv = O.shopifyCsv([l, Object.assign({}, l, {code:'Q2612170425', status:'sent'})]);
ok(csv.length === 2 && csv[1][9] === 'Q2612170423' && csv[1][17] === 'Q2612170423' && csv[1][11] === 2 && csv[1][4] === 'Antique' && csv[1][6] === 'TRUE' && csv[1][18] === '12.50', 'Shopify file: waiting items only, code as SKU and barcode');

// fill in from the photo: only empty boxes, kinds from the store's list, weight in pounds
{
  const r = {title:'Brass oil lamp, 1920s style', kind:'Antique', details:'Brass table lamp.', marks:'P&A MFG CO', condition:'good', weight_lb:2.44};
  const d1 = {title:'', cat:'', details:'', weight:''};
  const got = O.applyFill(d1, r, ['Antique', 'Gift']);
  ok(got.join() === 'name,kind,details,weight' && d1.title === r.title && d1.cat === 'Antique' && d1.weight === '2.4' && /Marked: "P&A MFG CO"\. Condition: good\./.test(d1.details), 'photo fill: fills empty name, kind, details (with marks and condition), weight');
  const d2 = {title:'My lamp', cat:'Gift', details:'mine', weight:'3'};
  ok(O.applyFill(d2, r, ['Antique', 'Gift']).length === 0 && d2.title === 'My lamp' && d2.cat === 'Gift' && d2.weight === '3', 'photo fill: never overwrites what the person typed');
  const d3 = {title:'', cat:'', details:'', weight:''};
  O.applyFill(d3, Object.assign({}, r, {kind:'Furniture', weight_lb:-1}), ['Antique']);
  ok(d3.cat === '' && d3.weight === '', 'photo fill: a kind not on the list or a bad weight is left empty');
  const sl = O.soldLinks('Brass oil lamp, 1920s style');
  ok(sl.length === 2 && /LH_Sold=1/.test(sl[0].href) && !/style/.test(sl[0].href), 'sold-price links search without "style"');
  ok(/pounds/.test(O.problem({title:'Lamp', price:5, qty:1, weight:'-2'})) && O.problem({title:'Lamp', price:5, qty:1, weight:'2.4'}) === '', 'a bad weight is caught, a good one passes');
  const lw = O.makeLine({id:'w', title:'Lamp', price:5, qty:1, weight:'2.4'}, 'Q2612190001', 'sam');
  const cw = O.shopifyCsv([lw]);
  ok(lw.weight === 2.4 && cw[0][20] === 'Variant Grams' && cw[1][20] === 1089 && cw[1][21] === 'lb', 'weight kept and in the Shopify file (grams + lb)');
}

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
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    const go = async (tier, hash) => { await page.evaluate(o => { const A = SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(250); };
    const txt = () => page.locator('main').innerText();
    await page.evaluate(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; };
      // a made-up camera photo (a brown square)
      SSApp.scanner.photo = async () => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#8a5a2b'; g.fillRect(0, 0, 300, 200); return c.toDataURL('image/jpeg', 0.8); }; });
    await go('staff', '#/home');
    ok(await page.locator('a[href="#/oneoff"], button', { hasText: 'Add a one-off item' }).count() > 0, tag + ': front desk home has an "Add a one-off item" button');
    await go('staff', '#/oneoff');
    { const t0 = await txt(); ok(/Add a one-off item/.test(t0) && /New item/.test(t0) && !/\bnull\b|undefined/.test(t0), tag + ': staff open the screen'); }
    await page.getByRole('button', { name: /Take a photo/ }).click();
    await page.waitForSelector('#oo-form img');
    // the photo reader fills the empty boxes (demo answer), then the cursor waits in Price
    await page.waitForSelector('text=Filled in from the photo');
    ok(await page.getByLabel('What is it').inputValue() === 'Brass oil lamp, 1920s style' && await page.getByRole('radio', { name: 'Antique' }).getAttribute('aria-checked') === 'true' &&
      await page.getByLabel('Weight in pounds').inputValue() === '2.4' && /Marked: "P&A MFG CO"/.test(await page.getByLabel('Details').inputValue()), tag + ': photo fills name, kind, weight, details');
    ok(/Weight is a guess/.test(await txt()) && /eBay sold listings/.test(await txt()) && /Check by hand/.test(await txt()), tag + ': says the weight is a guess, what to check, where to compare prices');
    // the app moves the cursor a moment after the fill shows, so wait for it (a busy machine can check too soon)
    ok(await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'oo-price', null, { timeout: 5000 }).then(() => true, () => false), tag + ': cursor goes to Price');
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'oneoff-0-photo-fill-phone.png'), fullPage: true });
    await page.getByLabel('What is it').fill('Brass oil lamp, 1920s');
    await page.getByLabel('Price', { exact: true }).fill('45');
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'oneoff-1-form-phone.png'), fullPage: true });
    await page.getByRole('button', { name: /Add and print tag/ }).click(); await page.waitForTimeout(300);
    ok(await page.evaluate(() => window.__printed) === 1 && await page.locator('.oo-print .ub-st').count() === 1, tag + ': one press prints one tag');
    ok(/Today's batch: 1 item/.test(await txt()) && /Brass oil lamp/.test(await txt()) && /waiting for Shopify/.test(await txt()), tag + ': in today\'s batch, waiting for a manager');
    ok(await page.getByRole('radio', { name: 'Antique' }).getAttribute('aria-checked') === 'true' && await page.getByLabel('What is it').inputValue() === '', tag + ': form cleared, kind still picked');
    ok(await page.evaluate(() => SSApp.state().oneoff[SSApp.state().site].lines[0].weight === 2.4), tag + ': the weight is saved with the item');
    ok(!/Filled in from the photo/.test(await txt()), tag + ': the next item starts clean');
    ok(await page.evaluate(async () => { const l = SSApp.state().oneoff[SSApp.state().site].lines[0]; return l.photo && !!(await SSApp.photos.get('oneoff:' + l.id)) && l.thumb.length < 20000; }), tag + ': photo kept on the device, small thumbnail in the list');
    // Enter adds the next one (typing from a paper sheet)
    await page.getByLabel('What is it').fill('Blue glass vase'); await page.getByLabel('Price', { exact: true }).fill('18'); await page.getByLabel('How many').fill('3');
    await page.getByLabel('How many').press('Enter'); await page.waitForTimeout(300);
    ok(/Today's batch: 2 items/.test(await txt()) && /3 × Blue glass vase/.test(await txt()), tag + ': Enter adds the item');
    ok(!/Send .* to Shopify|Download a Shopify import file/.test(await txt()) && /waiting for a manager or the owner/.test(await txt()), tag + ': staff can\'t send to Shopify');
    // tag barcode reads back
    const read = await page.evaluate(async () => {
      const U = SSUsed, code = SSApp.state().oneoff[SSApp.state().site].lines[0].code, svg = U.barsSvg(code, { h: 60 });
      const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg width="' + 3 * (U.c128Widths(code).reduce((a, b) => a + b, 0) + 20) + '" height="120" '));
      await img.decode(); const c = document.createElement('canvas'); c.width = img.width + 40; c.height = img.height + 40; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 20, 20);
      await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'vendor/barcode-detector.js'; sc.onload = ok; sc.onerror = no; document.head.append(sc); });
      const m = window.BarcodeDetectionAPI; m.setZXingModuleOverrides({ locateFile: (p, pre) => /\.wasm$/.test(p) ? new URL('vendor/zxing_reader.wasm', location.href).href : pre + p });
      const r = await new m.BarcodeDetector({ formats: ['code_128'] }).detect(c); return [code, r.map(x => x.rawValue)];
    }).catch(e => ['error', e.message]);
    ok(Array.isArray(read[1]) && read[1][0] === read[0], tag + ': the tag barcode reads back (' + JSON.stringify(read) + ')');
    // manager
    await go('manager', '#/oneoff');
    ok(/Download a Shopify import file/.test(await txt()) && /Settings \(managers and owner\)/.test(await txt()), tag + ': manager gets the Shopify file and settings');
    await page.getByRole('button', { name: 'Print all tags again' }).click(); await page.waitForTimeout(150);
    ok(await page.locator('.oo-print .ub-st').count() === 4, tag + ': reprints all 4 tags (1 lamp, 3 vases)');
    await page.getByRole('button', { name: /Print the batch list/ }).click(); await page.waitForTimeout(150);
    ok(await page.locator('.oo-print .oo-list tbody tr').count() === 2 && await page.locator('.oo-print .oo-list img').count() === 1, tag + ': batch list has both items and the photo');
    if (OUT && tag === 'desktop') { await page.emulateMedia({ media: 'print' }); await page.setViewportSize({ width: 816, height: 1056 }); await page.screenshot({ path: path.join(OUT, 'oneoff-3-batch-list.png') }); await page.emulateMedia({ media: 'screen' }); await page.setViewportSize(vp); }
    await page.locator('main summary', { hasText: 'No tablet handy' }).click();
    await page.getByRole('button', { name: /Print a blank sheet/ }).click(); await page.waitForTimeout(150);
    ok(await page.locator('.oo-print .oo-blank tbody tr').count() === 18, tag + ': blank intake sheet prints');
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'oneoff-2-batch-phone.png'), fullPage: true });
    ok(!errs.length, tag + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
