// Run: node tests/intake-test.js [screenshot folder]
// "Old and rare books" (Book Intake, app/intake.js):
//   A. rules without a browser: the knowledge lists, era from the year, triage, the suggested price (sold ×2, asking -20%),
//      the automatic flags, the number line beating "First Edition", search links, Shopify listing text, tags and file
//   B. in the demo app (needs Playwright): staff add a book type-first, take a photo, fill it in, type comps, flag it;
//      the owner sees it waiting, sets the price, approves and downloads the draft file; a used book set aside on
//      Price used books opens here in one tap; no page errors
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const I = require(path.join(ROOT, 'app', 'intake.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// A. rules
ok(I.D.types.length >= 70 && I.D.subjects.length >= 150 && I.D.eras.length >= 8 && I.D.rarity.length === 5, 'knowledge lists: ' + I.D.types.length + ' types, ' + I.D.subjects.length + ' subjects');
ok(new Set(I.D.types.map(t => t.id)).size === I.D.types.length && I.D.types.every(t => I.groupOf(t.group)), 'type ids are unique and every type has a group');
ok(I.eraFor('c. 1937') === 'Early modern firsts' && I.eraFor('') === '' && I.eraFor(1975) === 'ISBN era', 'era from the year');
ok(I.num('year', '[1850?]') === 1850 && I.num('price', '$1,200.50') === 1200.5 && I.num('weight', 'about 300 g') === 300 && I.num('price', 'none') === '', 'numbers the way people type them');
ok(I.triage('library-binding', '', 'Not signed').signal === 'skip' && I.triage('library-binding', '', 'Signed (unverified)').signal === 'scan', 'a skip type is worth research when signed');
ok(I.triage('hardcover-jacketed', 'lit-early-english', '').signal === 'flag', 'a flag subject always goes to the owner');
const b = {title:'The Hobbit', author:'J.R.R. Tolkien', code:'BK-0007', comps:[{source:'eBay', type:'Sold', price:100}, {source:'AbeBooks', type:'Asking', price:200}], year:1937,
  type:'hardcover-jacketed', subject:'lit-modern-firsts', firstEd:'Yes', numberLine:'10 9 8 7 6 5 4 3 2', publisher:'Houghton Mifflin', signed:'Signed (unverified)', binding:'Hardcover (cloth)'};
const s = I.suggest(b);
ok(s.price === 120 && /sold count 2×/.test(s.why) && /asking cut 20%/.test(s.why), 'sold $100 counts twice, asking $200 cut 20%: (200+160)/3 = $120 (' + s.why + ')');
ok(I.suggest(b, {discount:0.5}).price === 100, 'the store\'s own asking cut');
ok(I.suggest({comps:[]}).price === 0, 'no comps, no price');
ok(JSON.stringify(I.autoFlags(b)) === '["Verify signature"]', 'unverified signature flags it');
ok(I.autoFlags({comps:[{type:'Sold', price:5}], firstEd:'Unconfirmed'}).join() === 'Fewer than 2 comps,Confirm first edition', 'thin research and an unconfirmed first flag it');
ok(I.autoFlags({comps:[{price:1}, {price:2}], aiGuess:{needsHuman:[{reason:'Possible facsimile jacket'}]}}).join() === 'AI: Possible facsimile jacket', 'what the AI says needs a person flags it');
ok(I.lowestPrinting('10 9 8 7 6 5 4 3 2') === 2 && I.lowestPrinting('98 99 00 01 10 9 8 7 6 5 4 3 2 1') === 1, 'number line: lowest printing, year groups ignored');
ok(/later printing/.test(I.numberLineCheck(b)), 'the number line beats "First Edition"');
ok(I.numberLineCheck({firstEd:'Yes', numberLine:'2 3 4 5 6 7 8 9', publisher:'Random House', edition:'First Edition'}) === '', 'Random House firsts start at 2');
const links = I.searchLinks(b);
ok(links.length === 8 && /LH_Sold=1/.test(links[0][1]) && /fe=on/.test(links[1][1]) && /sgnd=on/.test(links[1][1]), 'search links: eBay sold first, AbeBooks first edition + signed');
ok(I.listingTitle(Object.assign({}, b, {signed:'Signed'})) === 'The Hobbit by J.R.R. Tolkien, First Edition, Signed', 'listing title only says signed once the owner checked it');
ok(!/<img/.test(I.descriptionHtml({title:'<img src=x onerror=1>'})), 'listing text is escaped');
const T = I.tags(b);
ok(T.includes('format:hardcover-jacketed') && T.includes('subject:literature') && T.includes('subject:lit-modern-firsts') && T.includes('era:modern-first') && T.includes('Pre-ISBN') && !T.includes('Signed'), 'tags for smart collections: ' + T.slice(0, 6).join(' | '));
ok(I.productType(b) === 'Book - Hardcover', 'product type from the book type');
const csv = I.shopifyCsv([Object.assign({finalPrice:150, qty:1}, b), {title:'No price', code:'BK-0008'}], 'Blessed Fig');
ok(csv.length === 2 && csv[1][9] === 'BK-0007' && csv[1][15] === '150.00' && csv[1][20] === 'draft' && csv[1][6] === 'FALSE', 'Shopify file: BK number as SKU, draft, not published; unpriced books left out');
const inp = I.shopifyInput(Object.assign({finalPrice:150, photos:[{slot:'Cover', path:'photos/a/cover-1.jpg'}, {slot:'Spine', local:'x'}]}, b), 150, 'Blessed Fig');
ok(inp.photos.length === 1 && inp.price === 150 && inp.code === 'BK-0007' && inp.vendor === 'Blessed Fig', 'only uploaded photos go to Shopify');
ok(I.nextCode([{code:'BK-0009'}, {code:'BK-0002'}], 1) === 'BK-0010' && I.nextCode([], 120) === 'BK-0120', 'BK numbers continue, or start where the sheet left off');
ok(I.corrections({type:'Hardcover in dust jacket', aiGuess:{fields:{type:{value:'Book club edition', confidence:'medium'}, title:{value:'The Hobbit'}}}, title:'The Hobbit'})[0].ai === 'Book club edition', 'a change to what the AI filled in is kept');

// B. in the browser
(async () => {
  let pw; try { pw = require('playwright'); } catch (e) { console.log('SKIP browser part (no Playwright)'); return done(); }
  const br = await pw.chromium.launch();
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm' };
  const PX = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1280, height: 900 }, 'desktop']]) {
    const ctx = await br.newContext({ viewport: vp, deviceScaleFactor: 1, serviceWorkers: 'block', acceptDownloads: true });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    await ctx.route('https://openlibrary.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"docs":[]}' }));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    await page.evaluate(px => { SSApp.scanner.photo = async () => px; }, PX);
    const go = async (tier, hash) => { await page.evaluate(o => { const A = SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(250); };
    const txt = () => page.locator('main').innerText();
    const set = async (label, v) => { const l = page.getByLabel(label, { exact: true }); await l.fill(String(v)); await l.dispatchEvent('change'); await page.waitForTimeout(60); };
    await go('staff', '#/intake');
    { const t0 = await txt(); ok(/Old and rare books/.test(t0) && !/\bnull\b|undefined/.test(t0), tag + ': staff open Old and rare books'); }
    await page.getByRole('button', { name: '＋ New book' }).click(); await page.waitForTimeout(150);
    ok(/1\. What kind of book is it\?/.test(await txt()) && /BK-0001/.test(await txt()), tag + ': a new book starts type-first, numbered BK-0001');
    await page.getByLabel('Book type', { exact: true }).selectOption({ label: 'Library binding or ex-library copy' }); await page.waitForTimeout(100);
    ok(/Usually not worth research time/.test(await txt()), tag + ': an ex-library copy says it is usually not worth the time');
    await page.getByLabel('Book type', { exact: true }).selectOption({ label: 'Hardcover in dust jacket' }); await page.waitForTimeout(100);
    ok(/Watch for: Married jacket/.test(await txt()), tag + ': the type shows its traps');
    await page.getByRole('button', { name: 'Copyright page', exact: true }).click(); await page.waitForTimeout(300);
    ok(await page.locator('#bi-photos img').count() === 1, tag + ': the photo is saved with the book');
    await set('Title', 'The Hobbit'); await set('Author', 'J.R.R. Tolkien'); await set('Year', 'c. 1937'); await set('Number line', '10 9 8 7 6 5 4 3 2');
    await page.getByLabel('First edition?', { exact: true }).selectOption('Yes'); await page.waitForTimeout(100);
    ok(await page.getByLabel('Era', { exact: true }).inputValue() === 'Early modern firsts' && await page.getByLabel('Year', { exact: true }).inputValue() === '1937', tag + ': "c. 1937" becomes 1937 and fills the era');
    ok(/later printing even if it says "First Edition"/.test(await txt()), tag + ': the number line warning shows');
    ok(await page.locator('#bi-links a[href*="LH_Sold=1"]').count() === 1, tag + ': one-tap eBay sold search');
    await page.getByLabel('Comp 1 source').selectOption('eBay'); await page.getByLabel('Comp 1 sold or asking').selectOption('Sold'); await set('Comp 1 price', '$100');
    await page.getByLabel('Comp 2 source').selectOption('AbeBooks'); await page.getByLabel('Comp 2 sold or asking').selectOption('Asking'); await set('Comp 2 price', '200');
    ok(/Suggested price: \$120/.test(await txt()), tag + ': suggested price $120 from the comps');
    ok(!/Final price/.test(await txt()) && !/We paid/.test(await txt()), tag + ': staff don\'t set the final price or see the cost box');
    await page.getByLabel('Why flag it').fill('jacket looks too bright');
    await page.getByRole('button', { name: 'Flag for the owner', exact: true }).click(); await page.waitForTimeout(200);
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'intake-1-list-phone.png'), fullPage: true });
    // owner
    await go('owner', '#/intake');
    ok(/Needs the owner \(1\)/.test(await txt()) && /The Hobbit/.test(await txt()), tag + ': the owner sees it waiting');
    await page.getByRole('button', { name: /The Hobbit/ }).click(); await page.waitForTimeout(400);
    ok(/jacket looks too bright/.test(await txt()) && /Your call/.test(await txt()), tag + ': with why staff flagged it');
    await set('Final price', '150');
    await page.getByRole('button', { name: 'Clear the flag' }).click(); await page.waitForTimeout(150);
    ok(/Being researched/.test(await txt()), tag + ': only the owner clears a flag');
    if (OUT) await page.screenshot({ path: path.join(OUT, 'intake-2-owner-' + tag + '.png'), fullPage: true });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download a Shopify import file' }).click()]);
    const file = fs.readFileSync(await dl.path(), 'utf8');
    ok(/BK-0001/.test(file) && /,draft\s*$/m.test(file) && /150\.00/.test(file), tag + ': the Shopify file has the book as a draft at $150');
    ok(/In a Shopify import file/.test(await txt()) && await page.getByRole('button', { name: /send to Shopify/ }).count() === 0, tag + ': one way per book: no Send button after the file');
    // from Price used books
    await page.evaluate(() => { SSApp.intakeFromUsed({id:'u1', title:'Odd Leather Atlas', isbn:'', look:['signed', 'old'], lookWhy:'leather spine, 1890s?'}); });
    await page.waitForTimeout(300);
    ok(/Odd Leather Atlas/.test(await txt()) && await page.getByLabel('Signed?', { exact: true }).inputValue() === 'Signed (unverified)' && /leather spine/.test(await page.locator('main').innerHTML()), tag + ': a used book set aside opens here with what staff saw');
    ok(!errs.length, tag + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await br.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
