// Store-type words (Dec 24 direction; zv255-257, Dec 17 owners): a toy shop ("Another kind of shop") and a cafe see
// their own words on the counter screens, with no "book"; book tools start off and say why; the weekly "what good
// looks like" doesn't pass bookstore numbers off as theirs; a bookstore still says "book" exactly as before.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const BOOK = /\bbooks?\b|\bISBN\b|special order/i;

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && SSApp.words && SSApp.allLoaded() && document.querySelector('main .view'));
  const setType = t => page.evaluate(t => { const S = SSApp.state(); S.setup[S.site] = S.setup[S.site] || {}; S.setup[S.site].type = t; delete S.mods[S.site]; /* the demo store's own name says Books: give a non-book shop its own name */ SSApp.D.SITES.forEach(x => { if (x.id === S.site) x.name = t === 'bookstore' ? 'Lantern Row Books' : 'Lantern Row Shop'; }); SSApp.save(true); }, t);
  const go = async (hash, tier) => { await page.evaluate(([h, t]) => { SSApp.state().tier = t || 'staff'; location.hash = h; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(300); };
  // what someone reads on the screen: its text plus the hints inside its boxes
  const seen = () => page.evaluate(() => { const m = document.querySelector('main');
    return m.innerText + '\n' + [...m.querySelectorAll('input,textarea')].map(x => (x.placeholder || '') + ' ' + (x.getAttribute('aria-label') || '')).join('\n'); });
  const bookLine = t => (t.split('\n').find(l => BOOK.test(l)) || '').slice(0, 120);

  // ---- the helper ----
  const w = await page.evaluate(() => SSApp.words());
  ok(w.isBook && w.kind === 'bookstore' && w.thing === 'book' && w.name === 'title', 'the demo bookstore gets book words');
  for (const [t, kind] of [['retail', 'retail'], ['cafe', 'food'], ['salon', 'services'], ['hardware', 'retail']]) {
    await setType(t);
    const x = await page.evaluate(() => SSApp.words());
    ok(x.kind === kind && !x.isBook && !BOOK.test(JSON.stringify(x)), t + ': ' + kind + ' words, none about books (' + x.thing + ', ' + x.orderFor + ')');
  }
  await setType('no-such-kind');
  ok(await page.evaluate(() => SSApp.words().kind === 'retail' && SSApp.btype().id !== 'bookstore'), 'an unknown kind reads as a plain shop, never a bookstore');

  // ---- a toy shop and a cafe: the counter screens ----
  for (const t of ['retail', 'cafe']) {
    await setType(t);
    const W = await page.evaluate(() => SSApp.words());
    await go('#/home', 'lead');
    let s = await seen();
    ok(s.includes('A customer wants') && !BOOK.test(s), t + ': Home (Today) has the customer box and no book words ' + bookLine(s));
    ok(s.includes(W.quick), t + ': the quick box asks "' + W.quick + '"');
    await go('#/cwant');
    s = await seen();
    ok(s.includes('Do we have it?') && s.includes(W.find) && !BOOK.test(s), t + ': Customer wants and Do we have it? use ' + W.thing + ' words ' + bookLine(s));
    await go('#/jot');
    s = await seen();
    ok(!BOOK.test(s) && s.includes(W.example), t + ': the quick note screen has its own example ' + bookLine(s));
    ok(await page.evaluate(() => SSApp.VIEWS.jot.t === 'Customer wants something' || /order or request/.test(SSApp.VIEWS.jot.t)), t + ': the quick note screen is not called "Customer wants a book"');
    await go('#/jot/hold');
    s = await seen();
    ok(!BOOK.test(s), t + ': holds have no book words ' + bookLine(s));
    await go('#/pickup');
    await page.fill('main input[type=search]', 'zzqq');
    await page.waitForTimeout(150);
    s = await seen();
    ok(!BOOK.test(s), t + ': Customer pickup (and its "not found" tips) has no book words ' + bookLine(s));
    await go('#/ringup');
    s = await seen();
    ok(!/\bbooks?\b/i.test(s), t + ': Ring up a sale says items, not books ' + bookLine(s));
    // a saved request: the save message and the fix buttons
    await go('#/home', 'lead');
    await page.fill('main input[aria-label="A customer wants"]', 'Thing 5 for Robin 715-555-0101');
    await page.click('main .quickjot button:has-text("Save")');
    await page.waitForTimeout(250);
    const toast = await page.evaluate(() => [...document.querySelectorAll('.toast')].map(x => x.innerText).join(' '));
    ok(/Saved: Thing 5/.test(toast) && !BOOK.test(toast), t + ': the save message has no book words');
    await go('#/pickup');
    s = await seen();
    ok(s.includes('Fix name, phone or item') && !BOOK.test(s), t + ': a saved request on Pickup has no book words ' + bookLine(s));
    // Book tools start off and say why; the owner can still turn them on
    await go('#/wantbook', 'owner');
    s = await seen();
    ok(/switched off/.test(s) && /made for bookstores/.test(s) && /Turn on/.test(s), t + ': Order a book is off, says why, and the owner can turn it on');
    await go('#/titles', 'owner');
    s = await seen();
    ok(/made for bookstores/.test(s), t + ': Title search is off and says why');
    await page.click('main button:has-text("Turn on")');
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => SSApp.viewOn('titles')), t + ': the owner turned Title search back on');
    // Benchmarks: the weekly "what good looks like" doesn't pass the bookstore figure off as theirs
    await go('#/week', 'owner');
    s = await page.evaluate(() => [...document.querySelectorAll('main [class*=fillwhy] table')].map(x => x.textContent).join(' '));
    ok(!/Gross margin \(books\)|typical independent bookstore/.test(s) && !/ABACUS|46\.6/.test(s) && /no checked figure/.test(s), t + ': weekly "what good looks like" names no bookstore figure (wave 8)');
    // Learn this on the counter screens: lines about books in general read in this store's words
    await go('#/jot');
    const lt = await page.evaluate(() => { const d = document.querySelector('main .learnthis'); if (d) d.open = true; return d ? d.innerText : ''; });
    await page.waitForTimeout(100);
    ok(!/\bbooks?\b/i.test(lt), t + ': the Learn this strip has no book words ' + bookLine(lt));
  }

  // ---- a bookstore looks exactly as before ----
  await setType('bookstore');
  await go('#/home', 'lead');
  let s = await seen();
  ok(s.includes('Title, author, their name and phone'), 'bookstore: the quick box still asks for title and author');
  await go('#/cwant');
  s = await seen();
  ok(s.includes('A book we don\'t have') && s.includes('Title, author or ISBN'), 'bookstore: Customer wants still says "A book we don\'t have" and ISBN');
  ok(await page.evaluate(() => SSApp.VIEWS.jot.t === 'Customer wants a book' && SSApp.viewOn('wantbook') && SSApp.viewOn('titles')), 'bookstore: "Customer wants a book", and the book tools are on');
  await go('#/jot');
  s = await seen();
  ok(s.includes('Harlan Ellison') && s.includes('Title, author, anything you caught'), 'bookstore: the quick note screen is unchanged');
  await go('#/ringup');
  ok((await seen()).includes('the right books'), 'bookstore: Ring up a sale still says books');
  await go('#/week', 'owner');
  s = await page.evaluate(() => [...document.querySelectorAll('main [class*=fillwhy] table')].map(x => x.textContent).join(' '));
  ok(/Gross margin \(books\)/.test(s), 'bookstore: the weekly benchmark rows are unchanged');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
