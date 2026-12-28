// Run: node tests/papers-test.js [screenshot folder]. Demo-mode check of the Business papers kit (papers.js):
// the kit lists every paper with why vendors ask, a file upload ticks it, one S-211 per vendor, the signature pad saves,
// vendor guides show "Papers this vendor needs" with ticks for the owner and no ticks for staff, staff can't open the kit.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || require('os').tmpdir();
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.wasm':'application/wasm'};
(async () => {
  const b = await chromium.launch();
  const errs = [], ok = m => console.log('PASS ' + m), bad = m => errs.push(m);
  for (const [label, vp] of [['phone', {width:390, height:900}], ['desktop', {width:1280, height:900}]]){
    const ctx = await b.newContext({viewport:vp, deviceScaleFactor:1, serviceWorkers:'block'});
    await ctx.route('https://shop.test/**', r => { let u = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''); if (u.endsWith('/')) u += 'index.html';
      const f = path.join(ROOT, u); if (!fs.existsSync(f)) return r.fulfill({status:404, body:''}); r.fulfill({status:200, body:fs.readFileSync(f), headers:{'content-type':types[path.extname(f)] || 'application/octet-stream'}}); });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => bad(label + ' pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) bad(label + ' ' + m.text()); });
    await p.goto('https://shop.test/shop-steady/app/?demo'); await p.waitForTimeout(1200);
    const setTier = t => p.evaluate(t => { const s = SSApp.state(); s.tier = t; SSApp.save(true); }, t);
    const go = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(350); };
    const main = () => p.evaluate(() => document.querySelector('main').textContent);
    await setTier('owner');
    await go('#/papers');
    let t = await main();
    for (const w of ['Business papers','EIN letter','Signed resale certificate','Your signature','Storefront photos','Articles of organization','W-9','Insurance certificate','Why vendors ask']) if (!t.includes(w)) bad(label + ' kit missing "' + w + '"');
    const before = /(\d+) of (\d+) papers ready/.exec(t); if (!before) bad(label + ' no ready count'); else ok(label + ': kit shows ' + before[0]);
    if (label === 'phone') await p.screenshot({path:OUT + '/papers-1-kit-phone.png', fullPage:false});
    // upload the lease (a PDF)
    await go('#/papers/lease');
    await p.setInputFiles('#paper-lease input[type=file]:not([capture])', {name:'lease-page1.pdf', mimeType:'application/pdf', buffer:Buffer.from('%PDF-1.4 test')});
    await p.waitForTimeout(300); t = await main();
    if (!t.includes('lease-page1.pdf')) bad(label + ' lease upload not listed'); else ok(label + ': lease uploaded and listed');
    const after = /(\d+) of (\d+) papers ready/.exec(t); if (before && after && +after[1] !== +before[1] + 1) bad(label + ' ready count did not go up: ' + after[0]);
    // S-211 needs a vendor name
    await go('#/papers/s211');
    await p.setInputFiles('#paper-s211 input[type=file]:not([capture])', {name:'s211.pdf', mimeType:'application/pdf', buffer:Buffer.from('%PDF-1.4 test')});
    await p.waitForTimeout(200);
    if ((await p.evaluate(() => SSApp.state().papersDemo.filter(r => r.paper === 's211').length)) !== 1) bad(label + ' S-211 saved without a vendor');
    await p.fill('#paper-s211 input[list=paper-vendors]', 'Lunar');
    await p.setInputFiles('#paper-s211 input[type=file]:not([capture])', {name:'s211-lunar.pdf', mimeType:'application/pdf', buffer:Buffer.from('%PDF-1.4 test')});
    await p.waitForTimeout(300);
    if (!(await main()).includes('for Lunar')) bad(label + ' S-211 for Lunar not listed'); else ok(label + ': S-211 kept per vendor');
    // signature pad
    await go('#/papers/signature');
    await p.evaluate(() => document.querySelector('#paper-signature canvas').scrollIntoView({block:'center'})); await p.waitForTimeout(300); // more vendors ask for a signature now: keep the pad clear of the phone's bottom bar
    const box = await p.locator('#paper-signature canvas').boundingBox();
    await p.mouse.move(box.x + 20, box.y + 40); await p.mouse.down(); await p.mouse.move(box.x + 120, box.y + 80, {steps:8}); await p.mouse.move(box.x + 220, box.y + 30, {steps:8}); await p.mouse.up();
    if (label === 'phone') await p.screenshot({path:OUT + '/papers-2-signature-phone.png', fullPage:false});
    await p.click('#paper-signature button:has-text("Save signature")'); await p.waitForTimeout(400);
    if (!(await main()).includes('signature.png')) bad(label + ' signature not saved'); else ok(label + ': signature saved');
    // vendor guides: Lunar has S-211 for Lunar + storefront on file
    await go('#/guide/lunar'); t = await main();
    if (!t.includes('Papers this vendor needs') || !t.includes('sells only to real shops')) bad(label + ' Lunar guide missing papers panel or its why');
    if (!/You have everything this vendor asks for/.test(t)) bad(label + ' Lunar should be complete: ' + (await p.evaluate(() => document.querySelector('.papers-panel').textContent)).slice(0,400)); else ok(label + ': Lunar guide ticks every paper');
    if (label === 'phone'){ await p.evaluate(() => document.querySelector('.papers-panel').scrollIntoView()); await p.screenshot({path:OUT + '/papers-3-lunar-guide-phone.png', fullPage:false}); }
    await go('#/guide/macmillan'); t = await main();
    if (!/Make one for Macmillan/.test(t)) bad(label + ' Macmillan should ask for its own S-211'); else ok(label + ': Macmillan asks for an S-211 naming Macmillan');
    if (!/wet\) signature only/.test(t)) bad(label + ' Macmillan wet signature reason missing');
    if (label === 'desktop'){ await p.evaluate(() => document.querySelector('.papers-panel').scrollIntoView()); await p.screenshot({path:OUT + '/papers-4-macmillan-desktop.png', fullPage:false}); }
    // business details card
    await go('#/bizinfo'); await p.waitForTimeout(300); if (!(await main()).includes('Open the kit') && !(await main()).includes('ready')) bad(label + ' Business details has no papers card');
    // staff: no ticks on guides, kit is owner-only
    await setTier('staff');
    await go('#/guide/lunar'); t = await main();
    if (/On file|Not on file/.test(t)) bad(label + ' staff sees paper ticks');
    if (!/The owner keeps these papers/.test(t)) bad(label + ' staff note missing');
    await go('#/papers'); t = await main();
    if (/lease-page1/.test(t)) bad(label + ' staff can see papers'); else ok(label + ': staff can\'t see the kit');
    await ctx.close();
  }
  await b.close();
  if (errs.length){ console.log(errs.join('\n')); process.exit(1); }
  console.log('all passed');
})();
