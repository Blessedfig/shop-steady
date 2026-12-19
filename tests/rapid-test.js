// Run: node tests/rapid-test.js [screenshot folder]
// "Rapid intake" (app/rapid.js):
//   A. rules without a browser: what you say (condition, yes/skip/rare, "make it five", "bought for 40"), bank-card style
//      coaching (flip it, copyright page, read it), barcode kinds (ours, ISBN, a paperback's UPC), the price through the
//      shared rules, facts only when they can be backed, the pile merge and the box cost split
//   B. in the demo app (needs Playwright): a barcode and a copyright-page read go through the same paths the camera uses;
//      condition, price, Yes, Rare, Undo, Finish the box -> Price used books pile with each book's cost; no page errors
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const R = require(path.join(ROOT, 'app', 'rapid.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// A. rules
ok(R.numberIn('five') === 5 && R.numberIn('twenty five') === 25 && R.numberIn('$7.50') === 7.5 && R.numberIn('seven fifty') === 7.5 && R.numberIn('a hundred') === 100 && R.numberIn('five and a half') === 5.5 && R.numberIn('nothing') === null,
  'numbers said out loud: five, twenty five, $7.50, seven fifty, a hundred, five and a half');
let o = R.parseSay('Very good');
ok(o.cond === 'V' && !o.act, '"very good" is a condition, not a yes');
ok(R.parseSay('good').cond === 'G' && !R.parseSay('good').act, '"good" alone is the condition');
o = R.parseSay('very good, yes'); ok(o.cond === 'V' && o.act === 'yes', '"very good, yes": condition and keep it');
ok(R.parseSay('Yes').act === 'yes' && R.parseSay('yep add it').act === 'yes', 'yes, yep, add it');
ok(R.parseSay('skip').act === 'skip' && R.parseSay('donate this one').act === 'donate' && R.parseSay('that looks rare').act === 'rare', 'skip, donate, rare');
ok(R.parseSay('like new').cond === 'L' && R.parseSay('rough').cond === 'R' && R.parseSay('reading copy').cond === 'R' && R.parseSay('fair').cond === 'F', 'like new, rough, reading copy, fair');
o = R.parseSay('make it five'); ok(o.price === 5 && !o.paid, '"make it five" sets the price');
o = R.parseSay('price it at seven fifty'); ok(o.price === 7.5, '"price it at seven fifty" = $7.50');
o = R.parseSay('I bought the box for forty dollars'); ok(o.paid === 40 && !o.price, '"bought the box for forty dollars" = what the box cost');
ok(R.parseSay('snap').act === 'snap' && R.parseSay('read the copyright').act === 'snap', 'snap / read the copyright page');
ok(R.parseSay('title The Hobbit').title === 'the hobbit', '"title The Hobbit" types the title');
ok(R.parseSay('finish the box').act === 'stop' && R.parseSay('undo').act === 'undo', 'finish, undo');
ok(R.parseSay('hardcover').format === 'hardcover' && R.parseSay('mass market paperback').format === 'paperback', 'hardcover / paperback');
// coaching
const said = {};
ok(R.coach(1, said) === null, 'under 3 seconds: say nothing, it is still looking');
let c = R.coach(3.2, said); ok(c && c.step === 'flip' && /Flip it over/.test(c.say), '3 s without a barcode: "Flip it over."'); said.flip = true;
ok(R.coach(5, said) === null, 'only once');
c = R.coach(7.5, said); ok(c && c.step === 'page' && /copyright page/.test(c.say), '7 s: "Open to the copyright page."'); said.page = true;
c = R.coach(11, said); ok(c && c.step === 'snap', '11 s: read it'); said.snap = true;
ok(R.coach(30, said) === null, 'then quiet');
ok(R.coach(11, {}, {autoSnap:false}).say.includes('Say snap'), 'auto-read off: it asks you to say snap');
// barcodes
ok(R.codeKind('9780140449136').kind === 'isbn' && R.codeKind('978014044913651799').isbn === '9780140449136', 'ISBN, with or without the price add-on');
ok(R.codeKind('U9780140449136G').kind === 'ours', 'our own used sticker');
ok(R.codeKind('070999008501').kind === 'upc', 'a mass-market paperback UPC is a store code, not the ISBN');
ok(R.codeKind('9780140449137').kind !== 'isbn', 'a bad check digit is not an ISBN');
// after a read
ok(R.afterRead(null) && R.afterRead({title:'', side:'copyright'}).includes('front cover'), 'nothing read: ask for another side');
ok(R.afterRead({title:'Dune', isbn:'9780441013593', sure:'high'}) === null && R.afterRead({title:'Dune', sure:'high'}) === null, 'a clear title is enough');
ok(/copyright page/.test(R.afterRead({title:'Dun?', sure:'low', side:'front'})), 'a guessed title from the front: open the copyright page');
// price
let p = R.priceFor({isbn:'9780140449136', list:17.99, cond:'G', year:2003});
ok(p.price === 6 && !p.check && p.basis === 'cover', 'a 2003 paperback in good shape: a third of $17.99 = $6 (shared rule)');
p = R.priceFor({isbn:'9780671820862', isbnRaw:'0671820869', list:1.95, cond:'G'});
ok(p.check && p.price === 2, 'an ISBN-10 paperback: flagged to check sold prices, cover rule is only the floor');
p = R.priceFor({isbn:'9780140449136', list:17.99, cond:'V', year:2003, manual:5});
ok(p.price === 5, 'a spoken price wins');
p = R.priceFor({isbn:'9780140449136', list:17.99, cond:'R', year:2003}, {costEach:2});
ok(p.margin && !p.margin.ok && p.margin.need >= 4, 'a $3 reading copy from a box at $2 a book misses the 50% rule, and says the least price');
// facts
const now = 2026;
let F = R.factsFor({year:'1979', numberLine:'10 9 8 7 6 5 4 3 2 1', edition:'', firstYear:1965, yearFrom:'copyright page'}, now);
ok(F[0] && /first printing/.test(F[0].t) && F[0].check && F[0].src === 'copyright page', 'number line down to 1: likely a first printing, check sold prices');
ok(F.some(f => /First published 1965/.test(f.t) && f.src === 'Open Library') && F.some(f => /vintage on Etsy/.test(f.t)), 'later printing of an older book; 47 years old counts as vintage on Etsy');
F = R.factsFor({year:'2019', numberLine:'5 4 3', edition:'Book Club Edition'}, now);
ok(/Printing 3/.test(F[0].t) && F.some(f => /Book club/.test(f.t)), 'printing 3; book club editions sell for less');
ok(R.factsFor({year:'2021'}, now).length === 0, 'a recent book with nothing special: nothing to say');
ok(R.factsFor({store:{available:2, price:6}}).some(f => f.t === 'We already have 2 on the shelf at $6.00.' && f.src === 'Shopify'), 'already on the shelf (Shopify)');
ok(R.hookFor({title:'Dune', author:'Frank Herbert', year:'1984', cond:'V'}, 8, 'The Blessed Fig Tree') === 'Dune by Frank Herbert (1984), very good condition, $8.00, at The Blessed Fig Tree.', 'a plain selling line');
// pile
const u = {lines:[]};
R.toPile(u, {id:'a', isbn:'9780140449136', title:'Odyssey', cond:'G'}, 6, [1, 2, 5, 10]);
R.toPile(u, {id:'b', isbn:'9780140449136', title:'Odyssey', cond:'G'}, 6, [1, 2, 5, 10]);
R.toPile(u, {id:'c', isbn:'', title:'No ISBN book', cond:'G'}, 4, [1, 2, 5, 10]);
ok(u.lines.length === 2 && u.lines.find(l => l.code === 'U9780140449136G').qty === 2 && u.lines.find(l => l.code === 'UT0500'), 'same book merges by sticker code; no ISBN gets the next tier ($5)');
ok(R.splitCost(30, u.lines.map(l => ({line:l, added:l.qty}))) === 10 && u.lines.find(l => l.kind === 'used').cost === 10, '$30 box over 3 books = $10 each as cost');
// a line that already had 2 copies at $1 from an earlier box: this box added 1 at $4 -> weighted $2
const shared = {kind:'used', qty:3, cost:1};
ok(R.splitCost(4, [{line:shared, added:1}]) === 4 && shared.cost === 2, 'only the copies this box added count; a shared line gets a weighted cost');
// the app's own voice coming back through the microphone
ok(R.isEcho('very good five dollars yes', 'Odyssey, very good, $5.00. Yes?') && R.isEcho('no barcode open to the copyright page', 'No barcode. Open to the copyright page and hold it up.'), 'its own voice is ignored');
ok(!R.isEcho('fair', 'Odyssey, very good, $5.00. Yes?') && !R.isEcho('skip', 'Next book.'), 'a real answer is not an echo');
ok(R.parseSay('sounds good').act === 'yes' && !R.parseSay('sounds good').cond && R.parseSay('good to go').act === 'yes', '"sounds good", "good to go" mean yes, not the condition Good');
ok(R.parseSay('go on').act === 'resume' && R.parseSay('keep going').act === 'resume', '"go on" resumes');
ok(R.numberIn('ten fifty') === 10.5 && R.numberIn('twenty five') === 25, '"ten fifty" = $10.50');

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
    await ctx.route('https://openlibrary.org/**', r => {
      const u = r.request().url();
      const body = /9780140449136/.test(u) ? '{"docs":[{"title":"The Odyssey","author_name":["Homer"],"first_publish_year":1614}]}' : '{"docs":[]}';
      r.fulfill({ status: 200, contentType: 'application/json', body });
    });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && window.SSRapid && document.querySelector('main .view'));
    await page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.save(true); location.hash = '#/rapid'; });
    await page.waitForTimeout(400);
    const txt = () => page.locator('main').innerText();
    let t = await txt();
    ok(/Rapid intake/.test(t) && /Start/.test(t) && /This box/.test(t) && /What you can say/.test(t), tag + ': staff open Rapid intake');
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'rapid-1-start-phone.png'), fullPage: true });
    // what the box cost
    const paid = page.getByLabel('What you paid for this box'); await paid.fill('20'); await paid.dispatchEvent('change');
    // 1. a barcode, the way the camera hands it over (with the price add-on)
    await page.evaluate(() => SSApp.rapidCode('978014044913651799')); await page.waitForTimeout(700);
    t = await txt();
    ok(/The Odyssey/.test(t) && /Condition/.test(t) || /Homer/.test(t), tag + ': the barcode finds the book (Open Library)');
    ok(!/💡/.test(t) && !/check sold prices/.test(t), tag + ': Open Library\'s 1614 is when the work came out, not this copy: no old-book flag, no fact');
    await page.locator('[data-rapid-book] [role=radio]', { hasText: 'Very good' }).click(); await page.waitForTimeout(200);
    t = await txt();
    ok(/\$7\.00/.test(t) && /Very good = 40% of \$17\.99/.test(t), tag + ': very good = 40% of the $17.99 add-on price → $7 (shared rule)');
    if (OUT) await page.screenshot({ path: path.join(OUT, 'rapid-2-book-' + tag + '.png'), fullPage: true });
    await page.getByRole('button', { name: /Yes, into the pile/ }).click(); await page.waitForTimeout(250);
    ok(/This box: 1 book in the pile/.test(await txt()), tag + ': Yes puts it in the pile');
    // 2. no barcode: the copyright page read from a still
    await page.evaluate(() => SSApp.rapidTakeRead({side:'copyright', title:'The Shining', author:'Stephen King', publisher:'Doubleday', year:'1977', edition:'First Edition', number_line:'', isbn:'', printed_price:null, sure:'high', seen:'THE SHINING ... FIRST EDITION 1977 DOUBLEDAY', note:''}));
    await page.waitForTimeout(600);
    t = await txt();
    ok(/The Shining/.test(t) && /no ISBN/.test(t) && /says first edition/.test(t), tag + ': copyright page read; "first edition" flagged to check');
    ok(/49 years old/.test(t) && /vintage on Etsy/.test(t), tag + ': 1977 counts as vintage on Etsy');
    await page.getByRole('button', { name: /📜 Rare/ }).click(); await page.waitForTimeout(400);
    await page.evaluate(() => { if (location.hash !== '#/rapid') location.hash = '#/rapid'; }); await page.waitForTimeout(300);
    t = await txt();
    ok(/This box: 1 book in the pile/.test(t), tag + ': a rare one is set aside, not stickered');
    ok(await page.evaluate(() => location.hash === '#/rapid' && (SSApp.state().intake[SSApp.state().site].books || []).some(b => b.title === 'The Shining')), tag + ': it is in Old and rare books, and the camera screen stays open');
    // 3. a mass-market UPC is not the ISBN
    await page.evaluate(() => SSApp.rapidCode('070999008501')); await page.waitForTimeout(200);
    ok(/store code, not the ISBN/.test(await txt()), tag + ': a paperback UPC: "that\'s a store code, not the ISBN"');
    // 4. a second copy, then a book priced by hand
    await page.evaluate(() => SSApp.rapidCode('9780140449136')); await page.waitForTimeout(600);
    await page.locator('[data-rapid-book] [role=radio]', { hasText: 'Very good' }).click(); await page.waitForTimeout(150);
    await page.getByRole('button', { name: /Yes, into the pile/ }).click(); await page.waitForTimeout(200);
    ok(/This box: 2 books in the pile/.test(await txt()), tag + ': same book again joins the pile');
    await page.evaluate(() => SSApp.rapidCode('9780441013593')); await page.waitForTimeout(500);
    await page.locator('[data-rapid-book] [role=radio]', { hasText: 'Good' }).first().click(); await page.waitForTimeout(150);
    const man = page.getByLabel('Your price'); await man.fill('4'); await man.dispatchEvent('change'); await page.waitForTimeout(150);
    await page.getByRole('button', { name: /Yes, into the pile/ }).click(); await page.waitForTimeout(200);
    ok(/This box: 3 books in the pile · paid \$20\.00/.test(await txt()), tag + ': 3 books, $20 box');
    t = await txt(); ok(!/\bundefined\b|NaN|^null$/m.test(t), tag + ': no stray undefined, NaN or null');
    // finish: the box cost becomes each book's cost; on to the sticker pile
    await page.getByRole('button', { name: /Finish this box/ }).click(); await page.waitForTimeout(500);
    t = await txt();
    ok(/Price used books/.test(t) && /U9780140449136V/.test(t), tag + ': finish opens the sticker pile with U + ISBN + condition');
    const cost = await page.evaluate(() => { const s = SSApp.state(), u = s.usedin[s.site]; const l = u.lines.find(x => x.code === 'U9780140449136V'); return l && l.cost; });
    ok(Math.abs(cost - 6.67) < 0.01, tag + ': $20 over 3 books = $6.67 cost each (' + cost + ')');
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'rapid-3-pile-phone.png'), fullPage: true });
    ok(!errs.length, tag + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
