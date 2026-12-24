// Run: node tests/fastorder-test.js
// The fast customer order (Dec 11 2026): a regular texted "Richard Kadrey. Sandman slim book 18". By hand it took a general
// assistant 1.5 minutes to learn that "book 18" is In the Devil Wind (Harper Voyager, Nov 17 2026, $20; the publisher
// calls it #13), that Open Library didn't list it, and that Faire's HarperCollins shop has it at $10 with a $200 minimum.
// A. the lookup rules (app/booklookup.js)   B. the whole screen in the demo store, timed (Playwright)
const fs = require('fs');
const path = require('path');
const B = require(path.join(__dirname, '..', 'app', 'booklookup.js'));
const W = require(path.join(__dirname, '..', 'app', 'wantbook.js'));
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

// A1. reading the ask
const s = B.seriesAsk('Richard Kadrey. Sandman slim book 18');
ok(s && s.n === 18 && /sandman slim/i.test(s.series), '"book 18" is read as a series ask');
ok(B.seriesAsk('latest sandman slim').newest, '"latest" means the newest one');
ok(B.seriesAsk('Witch Hat Atelier vol 4').n === 4, '"vol 4" is a volume number');
ok(B.seriesAsk('tale of two rivers by lasko') === null, 'a plain title is not a series ask');
ok(B.queryFor('she wants 978-0-06-344252-8').isbn === '9780063442528', 'an ISBN with dashes anywhere');
const q = B.queryFor('Richard Kadrey. Sandman slim book 18');
ok(q.newest && !/18/.test(q.q) && /18$/.test(q.qn), 'searches the series newest-first, and "series 18" for numbered volumes');

// A2. Open Library alone (what the screen used before): its newest Sandman Slim was King Bullet (2021)
const ol = B.fromOpenLibrary([
  { title: 'King Bullet', first_publish_year: 2021, author_name: ['Richard Kadrey'], isbn: ['9780062951571'] },
  { title: 'Ballistic Kiss', first_publish_year: 2020, author_name: ['Richard Kadrey'], isbn: ['9780062672629'] },
]);
const g = B.fromGoogle({
  items: [
    {
      volumeInfo: {
        title: 'In the Devil Wind',
        subtitle: 'A Sandman Slim Novel',
        authors: ['Richard Kadrey'],
        publisher: 'Harper Voyager',
        publishedDate: '2026-11-17',
        industryIdentifiers: [{ type: 'ISBN_13', identifier: '9780063442528' }],
      },
      saleInfo: { saleability: 'NOT_FOR_SALE' },
    },
    {
      volumeInfo: {
        title: 'In the Devil Wind',
        authors: ['Richard Kadrey'],
        publishedDate: '2026-11-17',
        industryIdentifiers: [{ type: 'ISBN_13', identifier: '9780063442535' }],
      },
      saleInfo: { isEbook: true, listPrice: { amount: 11.99, currencyCode: 'USD' } },
    },
  ],
});
ok(g[0].isbn === '9780063442528' && g[0].list === 0, 'Google Books: ISBN and date read; no print price, none made up');
ok(g[1].list === 0, "an ebook's price is never used as the book's list price");
const r = B.decide('Richard Kadrey. Sandman slim book 18', g.concat(ol), '2026-12-11');
ok(r.top && r.top.title === 'In the Devil Wind', 'with a fresher list, the newest comes first: In the Devil Wind');
ok(/newest one is In the Devil Wind, out Nov 17, 2026/.test(r.say), 'words to check with the customer');
ok(/book 18/.test(r.note), 'and why "book 18" may not match');
const pre = B.decide('latest sandman slim', g.concat([{ isbn: '9780063999999', title: 'Sandman Slim 14', author: 'Richard Kadrey', date: '2027-10-01', src: 'Google Books' }]), '2026-12-11');
ok(pre.top.title === 'In the Devil Wind' && /comes out Oct 1, 2027/.test(pre.say), 'a book not out yet is named as the next one, not sold as the newest');
const m = B.merge([[{ isbn: '1', title: 'X', list: 0, src: 'Google Books' }], [{ isbn: '1', title: 'X', list: 20, src: 'ISBNdb' }]]);
ok(m.length === 1 && m[0].list === 20 && m[0].srcs.length === 2, 'same ISBN from two lists is one book, list price kept');

// A3. the route and price for Dan's book: Faire's HarperCollins shop, 50% off a $20 list, $200 minimum, about 2 weeks
const o = W.options({ isbn: '9780063442528', pub: 'Harper Voyager', list: 20, today: '2026-12-11', needBy: '', set: { target: 0.5, channels: {} }, typed: {} });
const f = o.find(x => x.id === 'faire');
ok(f && f.cost === 10 && f.margin === 0.5 && f.min === 200 && f.at === '2026-12-25', 'Faire HarperCollins: $10, 50% margin, $200 minimum, about Dec 25');
ok(W.rank(o).pick.id === 'faire', 'recommended: the 50% route');
ok(/rides along/.test(f.note), 'says the one book rides with the next Harper order');

// A4. the server function and the pay link exist, and pay links need the new Shopify permission
const fn = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'book-lookup', 'index.ts'), 'utf8');
ok(/book_lookup_cache/.test(fn) && /is_desk_member/.test(fn) && /googleapis/.test(fn) && /openlibrary/.test(fn), 'book-lookup: desk members only, Google + Open Library, cached');
const sync = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'shopify-sync', 'index.ts'), 'utf8');
ok(/action === "paylink"/.test(sync) && /draftOrderCreate/.test(sync) && /requiresShipping: false/.test(sync), 'pay link: a Shopify draft order, picked up at the store');
ok(/write_draft_orders/.test(fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'shopify-auth', 'index.ts'), 'utf8')), 'Shopify asks for the draft-order permission');

// B. the screen, start to finish, in the demo store
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch (e) {
  console.log('SKIP browser part (no Playwright)');
}
(async () => {
  if (chromium) {
    const ROOT = path.join(__dirname, '..');
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
    const b = await chromium.launch();
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', hasTouch: true });
    await ctx.route('https://shop.test/**', rt => {
      const u = new URL(rt.request().url());
      let fl = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (fl.endsWith('/')) fl += 'index.html';
      fl = path.join(ROOT, fl);
      if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
      rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
    });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && window.SSBookLookup && document.querySelector('main .view'));
    await page.evaluate(() => {
      const A = SSApp;
      A.state().tier = 'staff';
      A.save(true);
      location.hash = '#/wantbook';
    });
    await page.locator('main textarea').first().waitFor();
    const t0 = Date.now();
    await page.locator('main textarea').first().fill('Richard Kadrey. Sandman slim book 18');
    await page.getByLabel('Customer name').fill('Dan'); // an order needs a name before it's saved (Dec 23)
    await page.getByRole('button', { name: 'Find it' }).click();
    await page.getByText('Is this the one?').waitFor({ timeout: 5000 });
    const found = await page.locator('main').innerText();
    ok(/The newest one is In the Devil Wind/.test(found), 'screen: says the newest one and asks to check');
    await page.getByRole('button', { name: 'This one' }).click();
    await page.getByText('4. Tell them').waitFor({ timeout: 5000 });
    const secs = (Date.now() - t0) / 1000;
    const t = await page.locator('main').innerText();
    ok(/It's \$20\.00 new, and we can have it here by about [A-Z][a-z]{2}/.test(t), 'screen: price and date to say, with no typing of prices');
    // Wave 9 (zv326 #5): front-desk staff no longer see "margin"; the owner and managers still do
    ok(/Faire \(HarperCollins shop\)/.test(t) && !/margin/i.test(t), 'screen: the Faire HarperCollins route, no "margin" for staff');
    ok(secs < 5, 'screen: from Find it to the words to say in ' + secs.toFixed(1) + ' s (two taps: Find it, This one)');
    await page.getByRole('button', { name: /Make a pay link/ }).click();
    await page.getByRole('button', { name: 'Copy message' }).waitFor({ timeout: 5000 });
    const p = await page.locator('main').innerText();
    ok(/Pay here and we'll order it: https:\/\/shop\.example/.test(p), 'screen: pay link message ready to text');
    ok(!/Take a \$5\.00 deposit/.test(p), 'screen: no deposit ask once they pay the whole thing by link');
    // they want it -> saved with the pay link -> paid -> on the order list by itself
    await page.getByRole('button', { name: /They want it/ }).first().click();
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const A = SSApp;
      A.state().tier = 'owner';
      A.save(true);
      if (location.hash !== '#/wantbook') location.hash = '#/wantbook';
      else A.route();
    });
    await page.waitForTimeout(600);
    const q = await page.locator('main').innerText();
    ok(/Pay link sent/.test(q) && /order list by itself once they pay/.test(q), 'request waits with "pay link sent: not paid yet"');
    await page.getByRole('button', { name: 'Check now' }).first().click();
    await page.waitForTimeout(700);
    const after = await page.evaluate(() => {
      const s = SSApp.state();
      const w = s.wants.list.find(x => x.title === 'In the Devil Wind');
      const lists = ((s.listorders || {})[s.site] || {}).lists || [];
      const l = lists.find(x => x.fromWant === w.id);
      return { status: w.status, paidAt: !!w.paidAt, wait: w.waitMin || '', line: l && l.lines[0] };
    });
    ok(after.paidAt && after.status === 'special' && after.line && after.line.ch === 'faire', 'paid -> on the order list by itself, Faire route kept');
    ok(/HarperCollins/.test(after.wait) && /\$200 minimum/.test(after.wait), 'says it waits for the next HarperCollins order ($200 minimum)');
    ok(/Paid by pay link/.test(after.line.note), 'order line says it was paid by link');
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs[0] : ''));
    await b.close();
  }
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
