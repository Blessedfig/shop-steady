// Run: node tests/pricelook-test.js [screenshot folder]
// "Price check" (app/pricelook.js):
//   A. rules without a browser: the margin rule, what Lens pasted back (ISBN, Amazon link, title), the Lens link,
//      which answer leads, cost stripped for staff, the right Shopify hit
//   B. in the demo app (needs Playwright): staff scan a book we stock (our price + count, no cost), the owner sees cost and
//      margin, a photo-reader answer for an old book leads with the used price and its "check sold prices" reason,
//      Lens paste, Show the customer has no cost; no page errors
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const T = require(path.join(ROOT, 'app', 'pricelook.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// A. rules
ok(T.priceForMargin(9, 0.5) === 18.99 && T.priceForMargin(10.8, 0.5) === 21.99 && T.priceForMargin(0, 0.5) === null, '50% rule: $9 cost needs $18, so $18.99 (the next .99 at or above)');
let m = T.marginCheck(18, 10.8, 0.5); ok(m.margin === 0.4 && !m.ok && m.need === 21.99, 'Little Women at $18 on $10.80 cost: 40%, under the rule, $21.99 keeps it');
m = T.marginCheck(20, 10, 0.5); ok(m.ok && m.need === null, 'cover $20, cost $10 (50% off): meets the rule');
ok(T.parsePasted('https://www.amazon.com/Holocaust-Hire-Joseph-Silva/dp/0671820869/ref=sr_1_1').code === '9780671820862', 'Amazon link → the ISBN-10 → 13');
ok(T.parsePasted('ISBN-13: 978-0-14-044913-6').code === '9780140449136', 'an ISBN with dashes');
ok(T.parsePasted('Spy x Family, Vol. 1 - Google Search').title === 'Spy x Family, Vol. 1', 'a title copied from Lens, the site name dropped');
ok(T.parsePasted('https://www.google.com/search?q=dungeons+and+dragons+players+handbook').title === 'dungeons and dragons players handbook', 'a Google search link → its words');
ok(T.parsePasted('  ') === null, 'nothing pasted → nothing');
ok(/^intent:\/\/lens\//.test(T.lensHref('Mozilla/5.0 (Linux; Android 14)')) && T.lensHref('iPhone') === 'https://lens.google.com/', 'Lens: the Google app on Android, the web page elsewhere');
ok(T.lead({store:{available:2, price:12}}) === 'shelf' && T.lead({store:{available:0}, list:18}) === 'new' && T.lead({used:true, list:2}) === 'used' && T.lead({}) === 'none', 'which answer leads');
const s = T.safe({store:{price:18, cost:10.8}, offers:[{cost:9, margin_at_list:0.5, vendor:'PRH'}], quote:{price:18, profit:9, margin:0.5}}, false);
ok(s.store.cost === undefined && s.offers[0].cost === undefined && s.quote.profit === undefined && s.store.price === 18, 'front desk: cost, margin and profit taken out, price kept');
ok(T.pickHit([{barcode:'111', status:'active', available:3}, {barcode:'9780140449136', status:'draft', available:0}, {barcode:'9780140449136', status:'active', available:1}], '9780140449136').status === 'active', 'the exact barcode, active first');
ok(T.webLinks({kind:'other', title:'Catan'})[0][0] === 'Google Shopping' && T.webLinks({title:'Doomsday', isbn:'9780671820877'})[0][1].includes('LH_Sold=1'), 'gifts: Google Shopping; books: eBay sold first');

// B. in the browser
(async () => {
  let pw; try { pw = require('playwright'); } catch (e) { console.log('SKIP browser part (no Playwright)'); return done(); }
  const b = await pw.chromium.launch();
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm' };
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1280, height: 900 }, 'desktop']]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    await ctx.route('https://openlibrary.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ docs: /0671820869|9780671820862/.test(r.request().url()) ? [{ title: 'Captain America: Holocaust for Hire', author_name: ['Joseph Silva'], first_publish_year: 1979 }] : [] }) }));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && window.SSPriceLook && document.querySelector('main .view'));
    const go = async (tier, hash) => { await page.evaluate(o => { const A = SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(300); };
    const txt = () => page.locator('main').innerText();
    const isbn = await page.evaluate(() => { const inv = SSApp.state().inv[SSApp.state().site]; return inv.find(x => x.t === 'Little Women').isbn; });

    await go('staff', '#/pricelook');
    let t = await txt();
    ok(/Price check/.test(t) && /Scan the barcode/.test(t) && /Photo, our reader/.test(t) && /Google Lens/.test(t) && /Type it/.test(t), tag + ': staff see the four ways');
    ok(/Which way should I use\?/.test(t), tag + ': the tradeoffs are on the screen');
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'pricelook-1-start-phone.png'), fullPage: true });
    // scan a book we stock
    const f = page.getByLabel('Barcode to price check'); await f.fill(isbn); await f.press('Enter');
    await page.waitForSelector('#pl-answer'); await page.waitForTimeout(300);
    t = await txt();
    ok(/\$18\.00/.test(t) && /Our price in Shopify/.test(t) && /2 on the shelf/.test(t), tag + ': Little Women: our $18.00 and 2 on the shelf');
    ok(!/Cost \$|margin \d/.test(t), tag + ': front desk sees no cost or margin');
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'pricelook-2-staff-phone.png'), fullPage: true });
    // show the customer
    await page.getByRole('button', { name: /Show the customer/ }).click(); await page.waitForTimeout(200);
    const cv = await page.locator('.pl-customer').innerText();
    ok(/\$18\.00/.test(cv) && /Little Women/.test(cv) && !/Cost|margin|on the shelf/i.test(cv), tag + ': Show the customer: title and price only');
    if (OUT) await page.screenshot({ path: path.join(OUT, 'pricelook-3-customer-' + tag + '.png') });
    await page.locator('.pl-customer').click(); await page.waitForTimeout(200);
    ok(!(await page.locator('.pl-customer').count()), tag + ': tap closes it');

    // the owner sees the margin line
    await go('owner', '#/pricelook');
    await page.getByRole('tab', { name: /Type it/ }).click();
    const ti = page.getByLabel('Title or ISBN to price check'); await ti.fill(isbn); await ti.press('Enter');
    await page.waitForSelector('#pl-answer'); await page.waitForTimeout(300);
    t = await txt();
    ok(/Cost \$10\.80/.test(t) && /margin 40%/.test(t) && /under your 50% rule: \$21\.99/.test(t), tag + ': owner: cost, 40% margin, under the 50% rule');

    // the photo reader read an old paperback (answer fed through the same path the live photo uses)
    await go('staff', '#/pricelook');
    await page.evaluate(() => SSApp.priceLookTakeItem({ kind: 'book', title: 'Captain America: Holocaust for Hire', author: 'Joseph Silva', publisher: 'Pocket Books', year: '', edition: '', isbn: '0671820869', upc: '', printed_price: 1.95, sure: 'high', seen: 'STAN LEE PRESENTS CAPTAIN AMERICA 0-671-82086-9 195', note: '' }));
    await page.waitForSelector('#pl-answer'); await page.waitForTimeout(400);
    t = await txt();
    ok(/Captain America: Holocaust for Hire/.test(t) && /read from the photo/.test(t), tag + ': the photo answer is shown with where it came from');
    ok(/likely out of print/.test(t), tag + ': the 1979 cover price is not offered as a new price');
    ok(/check sold prices/.test(t) && /Not in our Shopify/.test(t), tag + ': an old paperback leads with the used price and "check sold prices"');
    ok(await page.locator('main a[href*="LH_Sold=1"]').count() >= 1, tag + ': eBay sold search one tap away');
    const sold = page.getByLabel('Sold prices'); await sold.fill('12'); await sold.dispatchEvent('change'); await page.waitForTimeout(250);
    t = await txt();
    ok(/1 sold \(\$12, count 2×\) → \$12/.test(t) && /\$12\.00/.test(t), tag + ': a typed sold price sets the price with its reason');
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'pricelook-4-used-phone.png'), fullPage: true });

    // Lens: paste back a title
    await page.getByRole('tab', { name: /Google Lens/ }).click(); await page.waitForTimeout(150);
    ok(await page.locator('main a[href*="lens.google.com"]').count() === 1, tag + ': Open Google Lens link');
    await page.getByLabel('What Google Lens found').fill('Spy x Family, Vol. 1 - Google Search');
    await page.getByRole('button', { name: 'Price check this' }).click();
    await page.waitForSelector('#pl-answer'); await page.waitForTimeout(300);
    t = await txt();
    ok(/Spy x Family/.test(t) && /\$11\.99/.test(t) && /from Google Lens/.test(t), tag + ': a pasted Lens title finds our Spy x Family at $11.99');
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'pricelook-5-lens-phone.png'), fullPage: true });

    ok(!errs.length, tag + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close(); done();
})().catch(e => { console.log('FAIL ' + e.stack); fails++; done(); });
function done(){ console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
