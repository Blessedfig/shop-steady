// Run: node tests/stack-test.js [screenshot folder]
// "Price a stack" (app/stack.js):
//   A. rules without a browser: comps (sold x2, asking -20%), old books flagged, cover-price rule, whole-stack price,
//      copies merged, photo-reader spines -> lines
//   B. in the demo app (needs Playwright): staff read a stack photo (reader answer fed in), see each price and its basis,
//      type comps for one title, the whole-stack price, sticker them into Price used books; no page errors
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const T = require(path.join(ROOT, 'app', 'stack.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// A. rules
ok(T.nums('$12, 15 / 20') .join() === '12,15,20', 'price lists: commas, slashes, dollar signs');
let c = T.compsPrice('12', '16, 20');
ok(c.price === 13 && /1 sold/.test(c.why) && /cut 20%/.test(c.why), 'sold 12 (×2) + asking 16, 20 (−20%) → (24 + 12.8 + 16) / 4 = $13: ' + c.why);
ok(T.compsPrice('', '20').price === 16, 'one asking $20 → $16');
ok(T.compsPrice('', '') === null, 'no comps → null');
ok(T.isOld({year:1979}) && !T.isOld({year:2015}) && T.isOld({isbnRaw:'0671820869'}) && !T.isOld({isbn:'9780140449136', list:17.99}), 'old: before 1990 or ISBN-10 only');
let p = T.priceOf({isbnRaw:'0671820869', isbn:'9780671820862', list:1.95, cond:'G'});
ok(p.check && p.price === 2 && /check sold prices/.test(p.why), 'a 1979 paperback: cover rule is only the floor, flagged to check: ' + p.why);
p = T.priceOf({isbn:'9780140449136', list:17.99, cond:'G', year:2003});
ok(!p.check && p.price === 6 && p.basis === 'cover', 'a modern paperback: a third of cover → $6');
p = T.priceOf({isbn:'9780671820862', isbnRaw:'0671820869', sold:'12', asking:'16 20', cond:'G'});
ok(p.basis === 'comps' && p.price === 13, 'comps win over the cover rule');
ok(T.priceOf({manual:9, sold:'12'}).price === 9, 'a price typed by hand wins');
ok(T.bundle(108) === 90 && T.bundle(10) === 5 && T.bundle(3) === 2, 'whole stack: 15% off, down to $5 ($108 → $90)');
const L = T.fromSpines([{title:'Captain America: Holocaust for Hire', vol:4, isbn:'0671820869', copies:1, sure:'high'}, {title:'Fantastic Four: Doomsday', vol:5, isbn:'', copies:2},
  {title:'Captain America: Holocaust for Hire', vol:4, isbn:'0671820869', copies:1}, {title:'', isbn:''}]);
ok(L.length === 2 && L[0].copies === 2 && L[0].isbn === '9780671820862' && L[1].copies === 2, 'spines → lines, same book merged, ISBN-10 → 13');
ok(T.searchLinks({title:'Doomsday', author:'Marv Wolfman'})[0][1].includes('LH_Sold=1'), 'eBay sold search first');
ok(T.tierFor(11, [1, 2, 4, 10, 12, 15]) === 12, 'no ISBN: nearest tier at or above');

// B. in the browser
(async () => {
  let pw; try { pw = require('playwright'); } catch (e) { console.log('SKIP browser part (no Playwright)'); return done(); }
  const b = await pw.chromium.launch();
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm' };
  const spines = [
    {pos:1, title:'Captain America: Holocaust for Hire', vol:4, author:'Joseph Silva', publisher:'Pocket Books', isbn:'0671820869', copies:2, sure:'high', seen:'STAN LEE PRESENTS CAPTAIN AMERICA IN HOLOCAUST FOR HIRE 0-671 82086 9·195'},
    {pos:2, title:'Fantastic Four: Doomsday', vol:5, author:'Marv Wolfman', publisher:'Pocket Books', isbn:'0671820877', copies:2, sure:'high', seen:'THE FANTASTIC FOUR IN DOOMSDAY 0-671 82087 7·195'},
    {pos:3, title:'Amazing Spider-Man: Crime Campaign', vol:8, author:'Paul Kupperberg', publisher:'Pocket Books', isbn:'0671820907', copies:1, sure:'high', seen:'THE AMAZING SPIDER-MAN IN CRIME CAMPAIGN'},
    {pos:4, title:'Incredible Hulk: Cry of the Beast', vol:3, author:'Richard S. Meyers', publisher:'Pocket Books', isbn:'0671820850', copies:1, sure:'high', seen:'THE INCREDIBLE HULK IN CRY OF THE BEAST'},
    {pos:7, title:'Doctor Strange: Nightmare', vol:7, author:'William Rotsler', publisher:'Pocket Books', isbn:'', copies:2, sure:'high', seen:'DOCTOR STRANGE IN NIGHTMARE'},
    {pos:8, title:'Incredible Hulk: Stalker from the Stars', vol:2, author:'Len Wein, Marv Wolfman, Joseph Silva', publisher:'Pocket Books', isbn:'', copies:1, sure:'medium', seen:'THE INCREDIBLE HULK IN STALKER FROM THE STARS'},
    {pos:9, title:'Iron Man: And Call My Killer... MODOK!', vol:6, author:'William Rotsler', publisher:'Pocket Books', isbn:'', copies:1, sure:'medium', seen:'IRON MAN IN ...MODOK!'}];
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1280, height: 900 }, 'desktop']]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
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
    await page.waitForFunction(() => window.SSApp && window.SSStack && document.querySelector('main .view'));
    const go = async (tier, hash) => { await page.evaluate(o => { const A = SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(250); };
    const txt = () => page.locator('main').innerText();
    await go('staff', '#/stack');
    { const t0 = await txt(); ok(/Price a stack/.test(t0) && /1\. Add the books/.test(t0) && /Photo of the stack/.test(t0), tag + ': staff open Price a stack'); }
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'stack-1-start-phone.png'), fullPage: true });
    // the photo reader's answer, through the same path the live photo uses
    await page.evaluate(s => SSApp.stackTakeSpines({ spines: s, unread: [], note: '' }), spines); await page.waitForTimeout(250);
    let t = await txt();
    ok(/10 books/.test(t) && /Whole stack/.test(t), tag + ': 10 books read from the photo, 7 lines');
    ok(await page.locator('main [data-book]').count() === 7, tag + ': one card per title');
    ok(/check sold prices/.test(t) && /7 still need a sold-price check/.test(t), tag + ': old paperbacks are flagged to check sold prices');
    // Captain America: comps typed from eBay sold + AbeBooks
    const capSold = page.getByLabel('Sold prices for Captain America: Holocaust for Hire');
    ok(await page.locator('main a[href*="LH_Sold=1"]').count() >= 7, tag + ': an eBay sold search on every book');
    await capSold.fill('12'); await capSold.dispatchEvent('change'); await page.waitForTimeout(150);
    const capAsk = page.getByLabel('Asking prices for Captain America: Holocaust for Hire');
    await capAsk.fill('16, 20'); await capAsk.dispatchEvent('change'); await page.waitForTimeout(150);
    t = await txt();
    ok(/1 sold \(\$12, count 2×\) \+ 2 asking \(\$16, \$20, cut 20%\) → \$13/.test(t), tag + ': the comps basis in words');
    // the rest priced by sold comps the person typed
    for (const [ti, s] of [['Fantastic Four: Doomsday', '10'], ['Amazing Spider-Man: Crime Campaign', '12'], ['Incredible Hulk: Cry of the Beast', '10'], ['Doctor Strange: Nightmare', '10'], ['Incredible Hulk: Stalker from the Stars', '10'], ['Iron Man: And Call My Killer... MODOK!', '12']]) {
      const f = page.getByLabel('Sold prices for ' + ti); await f.fill(s); await f.dispatchEvent('change'); await page.waitForTimeout(120);
    }
    t = await txt();
    ok(/10 books · \$110\.00/.test(t) && /Whole stack: \$90\.00/.test(t), tag + ': $110 one by one, $90 for the whole stack');
    ok(!/^null$/m.test(t) && !/\bundefined\b|NaN/.test(t), tag + ': no stray null, undefined or NaN');
    ok(!/sold-price check/.test(t), tag + ': nothing left to check');
    if (OUT) await page.screenshot({ path: path.join(OUT, 'stack-2-priced-' + tag + '.png'), fullPage: true });
    // sticker them -> Price used books pile
    await page.getByRole('button', { name: /Sticker them for the shelf/ }).click(); await page.waitForTimeout(350);
    t = await txt();
    ok(/Price used books/.test(t) && /The pile: 10 books/.test(t) && /U9780671820862G/.test(t), tag + ': all 10 in the sticker pile, U + ISBN + condition codes');
    ok(/UT1000|UT1200/.test(t), tag + ': books with no ISBN get a tier sticker');
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'stack-3-sticker-pile-phone.png'), fullPage: true });
    // back on the stack screen: the log; a modern book uses the cover rule
    await go('staff', '#/stack');
    ok(/Recent stacks \(1\)/.test(await txt()), tag + ': the stack is kept in Recent stacks');
    await page.getByLabel('Title to add to the stack').fill('Some newer paperback'); await page.getByLabel('Title to add to the stack').press('Enter'); await page.waitForTimeout(150);
    const cp = page.getByLabel('Cover price of Some newer paperback'); await cp.fill('17.99'); await cp.dispatchEvent('change'); await page.waitForTimeout(150);
    ok(await page.getByLabel('Copies of Some newer paperback').count() === 1 && /\$6\.00/.test(await txt()), tag + ': a typed title joins the stack, a third of its $17.99 cover → $6');
    await page.getByRole('button', { name: 'Sold to the customer' }).click(); await page.waitForTimeout(200);
    ok(/Recent stacks \(2\)/.test(await txt()), tag + ': a sale is noted');
    ok(!errs.length, tag + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
