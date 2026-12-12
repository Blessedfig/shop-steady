// Run: node tests/shelf-test.js [screenshot folder]
// Shelf count (#/shelf):
//   A. matching and analysis without a browser: volume numbers must agree, word matches survive subtitles and
//      "(Paperback)", unclear spines never count, gaps in a series, volumes out of order, wrong section, not in Shopify
//   B. in the demo app: a lead counts the sample shelf, sees every bucket, scans an unclear spine, can't set counts;
//      a manager reviews and sets them; staff can't open it; no page errors
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const ctx = {
  window: {
    SSApp: { register() {}, isoDay: d => d.toISOString().slice(0, 10), state: () => ({ site: 'main', inv: {} }) },
  },
  console,
  Date,
  Set,
  Map,
  Object,
  Array,
  String,
  Math,
  JSON,
  RegExp,
  Number,
  isFinite,
  parseInt,
};
ctx.window.window = ctx.window;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'shelf.js'), 'utf8'), ctx);
const X = ctx.window.SSShelf;
ok(!!X, 'shelf.js loads');

// A1. volumes
ok(
  X.volOf('Chainsaw Man, Vol. 12') === 12 &&
    X.volOf('Blue Lock 7') === 7 &&
    X.volOf('One Piece (Omnibus Edition), Vol. 3') === 3 &&
    X.volOf('Dune') === null,
  'volume numbers read from Shopify-style titles',
);
ok(X.bare('Moonlit Bakery, Vol. 3 (Paperback)') === 'Moonlit Bakery', 'the volume part comes off a title');
// A2. matching
const items = [
  { key: 'a1', code: '9780000000011', t: 'Chainsaw Man, Vol. 1', type: 'Manga', have: 2 },
  { key: 'a2', code: '9780000000012', t: 'Chainsaw Man, Vol. 2', type: 'Manga', have: 1 },
  { key: 'b1', code: '9780000000013', t: 'Witch Hat Atelier, Vol. 1 (Paperback)', type: 'Manga', have: 1 },
  { key: 'c', code: '9780000000014', t: 'The Hobbit', type: 'Fiction', have: 1 },
  { key: 'd1', code: '9780000000015', t: 'Chainsaw Man: Buddy Stories', type: 'Manga', have: 1 },
];
const m = (title, vol, isbn) => X.match({ title, vol, isbn }, items).best;
ok((m('Chainsaw Man', 2) || {}).key === 'a2', 'Chainsaw Man Vol 2 matches Vol. 2, not Vol. 1');
ok(!m('Chainsaw Man', 7), "a volume Shopify doesn't have is not matched to another volume");
ok((m('WITCH HAT ATELIER', 1) || {}).key === 'b1', 'upper-case spine text matches a title with "(Paperback)"');
ok(
  (m('Hobbit', null) || {}).key === 'c' && !m('Hobbit', 3),
  "a single book matches without a volume, and a volume number on it doesn't",
);
ok((m('whatever', 1, '9780000000014') || {}).key === 'c', 'a readable ISBN wins over words');
ok(
  (m('Chainsaw Man Buddy Stories', null) || {}).key === 'd1',
  'a spin-off with no volume matches itself, not the main series',
);

// A3. the demo shelf
const cat = X.demoCat();
const c = {
  type: 'Manga',
  shelves: [Object.assign({ n: 1 }, JSON.parse(JSON.stringify(X.DEMO_READ)))],
  scans: [],
  fix: {},
  tick: {},
};
let a = X.analyze(c, cat);
const row = t => a.rows.find(r => r.it.t === t);
ok(
  row('Moonlit Bakery, Vol. 1').diff === 0 && row('Moonlit Bakery, Vol. 1').seen === 3,
  'three copies side by side count as 3 and match Shopify',
);
ok(
  row('Moonlit Bakery, Vol. 2').diff === -1 && row('Iron Lantern, Vol. 3').diff === 1,
  'shelf 1 vs Shopify 2 = -1; shelf 1 vs Shopify 0 = +1',
);
ok(
  a.gaps.map(i => i.t).join('|') === 'Iron Lantern, Vol. 2|Moonlit Bakery, Vol. 3',
  'gaps: Iron Lantern 2 and Moonlit Bakery 3 are in Shopify but on no photo',
);
ok(
  a.misplaced.some(x => x.kind === 'order' && /Vol\. 1 is shelved after Vol\. 2/.test(x.t)) &&
    a.misplaced.some(x => x.kind === 'section' && /Prairie Witch/.test(x.it.t)),
  'Paper Kite 1 after 2 is out of order; a Fiction book on the manga shelf is in the wrong section',
);
ok(
  a.notIn.length === 1 && a.notIn[0].sp.title === 'Starfall Courier',
  'Starfall Courier is on the shelf but not in Shopify',
);
ok(
  a.unclear.length === 2 && !row('Garden of Small Gods, Vol. 1'),
  "the low-confidence guess and the glare spine wait for a person; the guess doesn't count yet",
);
ok(a.missing.length === 0, 'the rest of the section is only listed after "I\'ve photographed every shelf"');
c.whole = true;
a = X.analyze(c, cat);
ok(
  a.missing.some(i => /Garden of Small Gods/.test(i.t)),
  'with the whole section done, Garden of Small Gods (Shopify 2, never confirmed) is listed as not seen',
);
// confirming the guess and scanning the unread spine
c.shelves[0].spines.find(s => /Garden/.test(s.title)).ok = true;
c.scans.push({ code: cat.find(i => i.t === 'Iron Lantern, Vol. 2').code });
c.shelves[0].unread[0].done = true;
a = X.analyze(c, cat);
ok(
  row('Garden of Small Gods, Vol. 1').seen === 2 &&
    row('Iron Lantern, Vol. 2').seen === 1 &&
    !a.gaps.some(i => /Iron Lantern, Vol. 2/.test(i.t)) &&
    !a.unclear.length,
  '"Yes, that\'s it" counts the guess; a hand scan fills the Iron Lantern 2 gap',
);
// changes: differences ticked by default, gaps only when ticked, a hand fix wins
let ch = X.changes(c, a);
ok(
  ch.length === 2 && ch.every(x => x.qty !== x.was),
  'by default the two differing counts are set; gaps are left alone',
);
c.tick[row('Moonlit Bakery, Vol. 2').it.key] = false;
c.tick[cat.find(i => i.t === 'Moonlit Bakery, Vol. 3').key] = true;
c.fix[row('Iron Lantern, Vol. 3').it.key] = 0;
a = X.analyze(c, cat);
ch = X.changes(c, a);
ok(
  ch.length === 1 && /Moonlit Bakery, Vol\. 3/.test(ch[0].it.t) && ch[0].qty === 0,
  "unticked stays; a ticked gap goes to 0; a count fixed back to Shopify's number drops out",
);

// ---------- B: in the demo app ----------
(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.log('SKIP browser part: no playwright');
    return done();
  }
  const types = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.webmanifest': 'application/json',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
  };
  const b = await chromium.launch();
  const mk = async (vp, tier) => {
    const cx = await b.newContext({ viewport: vp, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
    await cx.route('https://shop.test/**', rt => {
      const u = new URL(rt.request().url());
      let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return rt.fulfill({ status: 404, body: 'nf' });
      rt.fulfill({
        status: 200,
        body: fs.readFileSync(f),
        contentType: types[path.extname(f)] || 'application/octet-stream',
      });
    });
    const page = await cx.newPage();
    page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) page.errs.push(m.text());
    });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    await page.evaluate(t => {
      const S = SSApp.state();
      S.tier = t;
      SSApp.save(true);
      location.hash = '#/shelf';
    }, tier);
    await page.waitForTimeout(400);
    return page;
  };
  const page = await mk({ width: 390, height: 844 }, 'lead');
  const txt = () => page.textContent('main');
  ok(
    /Shelf count/.test(await txt()) && /Try one section first/.test(await txt()),
    'a shift lead opens Shelf count; it suggests trying one section first',
  );
  if (OUT) await page.screenshot({ path: path.join(OUT, 'shelf-1-start-phone.png') });
  await page.click('button:has-text("Start counting")');
  await page.waitForTimeout(300);
  await page.click('button:has-text("Photo of the first shelf")');
  await page.waitForTimeout(900);
  let t = await txt();
  ok(
    /Shelf 1/.test(t) &&
      /Counts that differ \(2\)/.test(t) &&
      /In Shopify, not on the shelf \(2\)/.test(t) &&
      /Out of place \(2\)/.test(t) &&
      /not in Shopify \(1\)/.test(t) &&
      /Scan by hand \(2\)/.test(t),
    'the sample shelf shows 2 differing counts, 2 gaps, 2 out of place, 1 not in Shopify, 2 to scan',
  );
  ok(
    /manager or the owner opens Shelf count/.test(t) && !(await page.locator('button:has-text("Review")').count()),
    "a lead can't set Shopify counts; the count waits for a manager",
  );
  ok(!/\bnull\b/.test(t), 'no stray "null" on the screen');
  if (OUT) {
    await page.waitForTimeout(3500);
    await page.screenshot({ path: path.join(OUT, 'shelf-2-results-phone.png'), fullPage: true });
  }
  // scan the unread spine by hand, confirm the guess
  const code = await page.evaluate(() => SSShelf.demoCat().find(i => i.t === 'Iron Lantern, Vol. 2').code);
  await page.fill('input[aria-label="Scan an unclear book"]', code);
  await page.press('input[aria-label="Scan an unclear book"]', 'Enter');
  await page.waitForTimeout(300);
  await page.click('button:has-text("Yes, that\'s it")');
  await page.waitForTimeout(300);
  t = await txt();
  ok(
    !/Scan by hand/.test(t) && /In Shopify, not on the shelf \(1\)/.test(t),
    'a scan settles the glare spine and fills the Iron Lantern 2 gap; "Yes" settles the guess',
  );
  await page.click(
    '.item:has-text("Starfall Courier") button:has-text("Leave out"), li:has-text("Starfall Courier") button:has-text("Leave out")',
  );
  await page.waitForTimeout(300);
  t = await txt();
  ok(
    /Reader check: 1 fix so far on 11 spines it read \(91% right\)/.test(t),
    'leaving out a wrong read counts as a reader fix: "1 fix on 11 spines (91% right)"',
  );
  ok(
    (await page.locator('.stickybar button:has-text("Next shelf")').count()) === 1,
    'a sticky "Next shelf" button stays in thumb reach while walking the shelves',
  );
  const fx = await page.evaluate(() =>
    SSApp.state()
      .shelf.counts[0].fixes.map(f => f.kind)
      .join(','),
  );
  ok(fx === 'unread spine scanned,guess confirmed,left out', 'each settle or fix is written down (' + fx + ')');
  ok(page.errs.length === 0, 'lead: no page errors' + (page.errs.length ? ': ' + page.errs.join(' | ') : ''));
  // manager sets counts
  await page.evaluate(() => {
    SSApp.state().tier = 'manager';
    SSApp.save(true);
    location.hash = '#/home';
    location.hash = '#/shelf';
  });
  await page.waitForTimeout(500);
  await page.click('button:has-text("Review")');
  await page.waitForTimeout(200);
  t = await txt();
  ok(
    /Set these 2 counts in the sample stock\?/.test(t) && /Moonlit Bakery, Vol\. 2: 2 → 1/.test(t),
    'a manager reviews each change (before → after) first',
  );
  if (OUT) {
    await page.waitForTimeout(3500);
    await page.locator('.guard').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(OUT, 'shelf-3-review-phone.png') });
  }
  await page.click('button:has-text("Yes, set 2 counts")');
  await page.waitForTimeout(300);
  t = await txt();
  ok(
    /Nothing to change|Nothing ticked/.test(t) && !/Counts that differ/.test(t),
    'after "Yes" the counts match and nothing is left to change',
  );
  await page.evaluate(() => {
    SSApp.state().tier = 'staff';
    SSApp.save(true);
    location.hash = '#/home';
    location.hash = '#/shelf';
  });
  await page.waitForTimeout(300);
  ok(!/Photo of the next shelf/.test(await txt()), "front desk staff don't get the shelf count");
  ok(page.errs.length === 0, 'No page errors' + (page.errs.length ? ': ' + page.errs.join(' | ') : ''));
  if (OUT) {
    const d = await mk({ width: 1280, height: 900 }, 'owner');
    await d.click('button:has-text("Start counting")');
    await d.waitForTimeout(200);
    await d.click('button:has-text("Photo of the first shelf")');
    await d.waitForTimeout(4000);
    await d.screenshot({ path: path.join(OUT, 'shelf-4-desktop.png'), fullPage: true });
  }
  await b.close();
  done();
})().catch(e => {
  console.error(e);
  fails++;
  done();
});
function done() {
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
}
