// Run: node tests/custmem-test.js [screenshot folder]
// Customer memory (#/whois, #/regular/<id>):
//   A. without a browser: fuzzy search from any scrap (name, nickname, book, trait, phone digits), the sensitive-note
//      guard, the sheet importer (column guessing, merging repeats, dropping sensitive cells, the no-name pile, contact
//      preference, groups, "not paid"), notify-me matching, and a note's name picked from its first words
//   B. in the demo app: the owner finds a customer, opens the card, sees the shelf hit and the not-paid line, adds a note
//      from the 🧠 Note button, a health note is refused, the sample store refuses an import, and staff can't open it
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const ROOT = path.join(__dirname, '..'),
  FX = path.join(__dirname, 'fixtures', 'custmem');
const OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

// ---------- A ----------
const state = {
  site: 's1',
  tier: 'owner',
  people: { vendors: {}, customers: { s1: [] } },
  inv: {
    s1: [
      { t: 'Black Butler, Vol. 4', have: 2 },
      { t: 'Sold Out Book', have: 0 },
    ],
  },
};
const iso = d => d.toISOString().slice(0, 10);
const A = {
  state: () => state,
  isoDay: iso,
  addDays: (d, n) => d,
  uid: (() => {
    let i = 0;
    return () => 'id' + ++i;
  })(),
  me: () => 'Tester',
  save: () => {},
  route: () => {},
  h: () => ({}),
  head: () => ({}),
  toast: () => {},
  fmtDate: d => d,
  register: () => {},
  homeHooks: [],
  D: { BUSINESS_TYPES: { bookstore: { modules: [] } } },
  demo: false,
  site: () => ({ name: 'Test Store' }),
  csvCell: s => String(s), // the app's own guard is checked in safe-words-test.js
};
const ctx = {
  window: { SSApp: A },
  console,
  Date,
  Set,
  Object,
  Array,
  String,
  Math,
  JSON,
  RegExp,
  Number,
  isFinite,
  Infinity,
  setTimeout: () => {},
  navigator: {},
};
ctx.window.window = ctx.window;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'custmem.js'), 'utf8'), ctx);
const C = ctx.window.SSCustMem;
ok(!!C, 'custmem.js loads and exposes SSCustMem');
const plan = C.planImport(fs.readFileSync(path.join(FX, 'sheet.csv'), 'utf8'));
ok(
  !plan.err && plan.people.length === 3,
  'Sheet: 3 people (the repeat row merges into Owen) (' + (plan.err || plan.people.length) + ')',
);
const owen = plan.people.find(p => p.n === 'Owen Example'),
  pat = plan.people.find(p => p.n === 'Pat Sample'),
  lee = plan.people.find(p => p.n === 'Lee Test');
ok(
  owen.add.likes.includes('Junji Ito') && owen.add.aka.includes('Black Butler guy') && owen.add.pref === 'text',
  'Repeat rows merge; nickname and "Text" are understood',
);
ok(
  pat.add.pref === 'call' &&
    pat.add.tags[0] === 'Mushroom/foraging list' &&
    pat.add.owes[0] === 'Count of Monte Cristo',
  '"Call don\'t text", the foraging group and "not paid" land in their own places',
);
ok(plan.dropped === 1 && !JSON.stringify(lee).includes('cancer'), 'A health note is left out, and counted');
ok(plan.left.length === 1, 'The row with no name goes to the "left out" pile, not guessed');
A.demo = true;
ok(!!C.runImport(plan, 'test').err, 'The sample store refuses an import');
A.demo = false;
const r = C.runImport(plan, 'test');
ok(r.added === 3 && state.people.customers.s1.length === 3, 'Import adds 3 customers to this store');
const r2 = C.runImport(C.planImport(fs.readFileSync(path.join(FX, 'sheet.csv'), 'utf8')), 'again');
ok(
  r2.added === 0 && r2.merged === 3 && state.people.customers.s1.length === 3,
  'Importing again merges, never doubles',
);
const J = state.people.customers.s1.find(c => c.n === 'Owen Example');
const P = state.people.customers.s1.find(c => c.n === 'Pat Sample');
ok(
  C.M().cards[P.id].owes[0].status === 'check' && /old unpaid to check: 1/.test(C.summary(P)),
  'Unpaid lines from an old sheet come in as "check", not as current debts',
);
ok(C.M().cards[J.id].notes.filter(n => /Prefers a text/.test(n.t)).length === 1, "...and doesn't repeat notes");
C.card(J.id).watch.push({ id: 'w1', t: 'Black Butler 4', at: '2026-12-04', status: 'waiting' });
const top = q => (C.search(q)[0] || { c: {} }).c.n;
ok(top('owen') === 'Owen Example', 'Search by first name');
ok(top('black butlr') === 'Owen Example', 'Search by a book, with a typo');
ok(top('foraging') === 'Pat Sample', 'Search by group');
ok(top('0102') === 'Pat Sample', 'Search by the last digits of a phone number');
ok(top('monte cristo') === 'Pat Sample', "Search by what they haven't paid for");
ok(C.search('zzqx').length === 0, 'Nonsense finds no one');
ok(
  C.watchMatch('Black Butler, Vol. 4').length === 1 && C.watchMatch('Black Clover 4').length === 0,
  'Notify-me matches the arriving book, not a lookalike',
);
ok(C.shelfHits().length === 1, 'Notify-me sees the book on the shelf');
ok(
  C.sensitive('She is pregnant') &&
    C.sensitive('card 4111 1111 1111 1111') &&
    !C.sensitive('ISBN 9781421597713') &&
    !C.sensitive('likes religious books'),
  'Sensitive guard: health and card numbers out, ISBNs and reading interests fine',
);
ok(
  (C.whoFrom('Owen wants Black Butler 5') || {}).n === 'Owen Example' && !C.whoFrom('Someone wants a book'),
  'A quick note finds its customer from the first word',
);
ok(
  C.prefOf("Call don't text") === 'call' &&
    C.prefOf('Text is fine') === 'text' &&
    C.prefOf('Messenger') === 'messenger',
  'Contact preference words',
);

// Dec 18: a VIP's order that has waited 3+ days is on the owner's list; others' are not
{
  const old = new Date(Date.now() - 4 * 864e5).toISOString().slice(0, 10);
  J.orders = [{ id: 'o1', at: old, item: 'Siege of Terra VII', status: 'To order' }];
  P.orders = [{ id: 'o2', at: old, item: 'Other', status: 'Ordered' }];
  ok(C.vipWaiting().length === 0, 'No VIP, no VIP alarm');
  C.card(J.id).vip = true;
  ok(C.vipWaiting().length === 1 && C.vipWaiting()[0].c === J, "A VIP's order waiting 3+ days is flagged");
  C.card(J.id).vip = false;
  J.orders = [];
  P.orders = [];
}

// Dec 24: a light reading profile only after they say OK; news only with its own yes; forget keeps what the store must hand over
{
  const id = J.id;
  ok(
    C.profileAdd(id, { collects: [{ s: 'JoJo Phantom Blood', have: '1' }] }).why === 'no-ok',
    'No profile until they say OK',
  );
  C.card(id).prof = { ok: '2026-12-24' };
  ok(
    C.profileAdd(id, { collects: [{ s: 'JoJo Phantom Blood', have: '1' }], fmt: ['hardcover'] }).ok,
    'After OK, what they collect is saved',
  );
  C.profileAdd(id, { collects: [{ s: 'jojo phantom blood', have: '1-2' }] });
  const pr = C.card(id).prof;
  ok(pr.collects.length === 1 && pr.collects[0].have === '1-2', 'The same series is updated, not doubled');
  ok(
    C.profileAdd(id, { no: ['anything about her cancer'] }).why === 'sensitive',
    'Blocked topics are refused in a profile too',
  );
  const t = C.profText(J);
  ok(
    /You collect: JoJo Phantom Blood \(you have 1-2\)/.test(t) &&
      /hardcover/.test(t) &&
      /only message you about your own orders/.test(t),
    'What we remember reads back in plain words',
  );
  const old = new Date(Date.now() - 40 * 864e5).toISOString().slice(0, 10);
  J.orders = [{ id: 'o9', at: old, item: 'Phantom Blood 1', status: 'Picked up' }];
  ok(C.checkins().length === 0 && C.mailList().length === 0, 'No check-ins or mailing list without a yes to news');
  C.card(id).mail = { ok: '2026-12-24', how: 'text' };
  ok(
    C.checkins().length === 1 && /next JoJo Phantom Blood/.test(C.checkText(J)) && /STOP/.test(C.checkText(J)),
    'A yes to news plus an old finished order: time to check in, with a way to say stop',
  );
  ok(C.mailList().length === 1, 'The mailing list holds only people who said yes');
  J.orders.push({ id: 'o10', at: old, item: 'Phantom Blood 2', status: 'Ordered' });
  ok(C.checkins().length === 0, 'Something still on order: no check-in');
  C.card(id).owes = [{ id: 'w', t: '$5', status: 'open' }];
  C.M().holds = [
    { id: 'h1', cust: id, series: 'JoJo', keepId: 'kx', has: 1 },
    { id: 'h2', cust: 'someone-else', series: 'JoJo', keepId: 'kx', has: 1 },
  ];
  C.forget(J);
  ok(
    C.M().holds.length === 1 && C.M().holds[0].id === 'h2',
    "Forget also drops their series holds, nobody else's (security read v461)",
  );
  C.M().holds = [];
  const k = C.card(id);
  ok(
    !k.prof && !k.mail && k.owes.length === 1 && J.orders.length === 2,
    'Forget clears the profile and the news yes, keeps an unpaid bill and open orders',
  );
  J.orders = [];
  C.M().cards[id] = {};
}

// ---------- B ----------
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
  const mk = async vp => {
    const c = await b.newContext({ viewport: vp, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
    await c.route('https://shop.test/**', rt => {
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
    const page = await c.newPage();
    page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) page.errs.push(m.text());
    });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    await page.evaluate(() => {
      const S = SSApp.state();
      S.tier = 'owner';
      SSApp.save(true);
      location.hash = '#/whois';
    });
    await page.waitForTimeout(400);
    return page;
  };
  const page = await mk({ width: 390, height: 844 });
  const txt = () => page.textContent('main');
  ok(/Who's this\?/.test(await txt()), "Owner opens Who's this?");
  ok(/On the shelf for someone who asked/.test(await txt()), 'Notify-me request on the shelf shows at the top');
  ok(/Not paid yet: 1/.test(await txt()), 'Not-paid list shows');
  await page.fill('input.whois-q', 'manga kid');
  await page.waitForTimeout(150);
  ok((await page.locator('a.whois-hit', { hasText: 'Maya Thao' }).count()) === 1, 'A nickname finds the customer');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'custmem-1-search-phone.png') });
  await page.locator('a.whois-hit').first().click();
  await page.waitForTimeout(300);
  ok(
    /Tell them when it's in/.test(await txt()) && /On the shelf: Spy x Family/.test(await txt()),
    'The card shows the notify-me hit',
  );
  ok(
    /Talks a lot/.test(await txt()) && /Text them/.test(await page.textContent('main select')),
    'Traits and how they like to hear from you',
  );
  if (OUT) await page.screenshot({ path: path.join(OUT, 'custmem-2-card-phone.png'), fullPage: true });
  // quick note from the button
  ok((await page.locator('button.notefab').count()) === 1, '🧠 Note button is on the screen for the owner');
  await page.click('button.notefab');
  await page.fill('.notesheet textarea', 'Maya Thao loved the new volume');
  await page.waitForTimeout(100);
  ok(
    /Goes on Maya Thao/.test(await page.textContent('.notesheet')),
    'The note knows who it is about from the first words',
  );
  if (OUT) await page.screenshot({ path: path.join(OUT, 'custmem-3-quick-note-phone.png') });
  await page.click('.notesheet button:has-text("Save")');
  await page.waitForTimeout(300);
  ok(/loved the new volume/.test(await txt()), 'Quick note lands on the card');
  await page.fill('textarea[aria-label^="Add a note about"]', 'Her husband died last year');
  await page.click('button:has-text("+ Note")');
  await page.waitForTimeout(200);
  ok(!/husband died/.test(await txt()), 'A family-loss note is refused');
  // Dec 24: reading profile starts only after they say OK
  ok(
    /Ask first/.test(await txt()) && (await page.locator('input[aria-label="Series they collect"]').count()) === 0,
    'No profile fields until they say OK',
  );
  await page.click('button:has-text("They said yes")');
  await page.waitForTimeout(200);
  await page.fill('input[aria-label="Series they collect"]', 'Spy x Family');
  await page.fill('input[aria-label="Volumes they have"]', '1-11');
  await page.locator('input[aria-label="Volumes they have"]').locator('xpath=following-sibling::button').click();
  await page.waitForTimeout(200);
  ok(/Spy x Family \(has 1-11\)/.test(await txt()), 'What they collect and own is on the card');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'custmem-4-profile-phone.png'), fullPage: true });
  // the import refuses in the sample store
  await page.evaluate(() => {
    location.hash = '#/whois';
  });
  await page.waitForTimeout(300);
  await page.click('summary:has-text("Bring in your old customer sheet")');
  await page.fill(
    'textarea[aria-label="Paste your customer sheet"]',
    fs.readFileSync(path.join(FX, 'sheet.csv'), 'utf8'),
  );
  await page.click('button:has-text("Read it")');
  await page.waitForTimeout(150);
  ok(/3 customers found/.test(await txt()), 'The importer reads the sheet first and shows what it found');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'custmem-4-import-phone.png'), fullPage: true });
  const before = await page.evaluate(() => SSApp.state().people.customers[SSApp.state().site].length);
  await page.click('button:has-text("Bring them in")');
  await page.waitForTimeout(200);
  ok(
    before === (await page.evaluate(() => SSApp.state().people.customers[SSApp.state().site].length)),
    'The sample store refuses to take real customers',
  );
  // Today has the search box (a store past "Start here": a brand-new store's Today shows only Connect Shopify, Dec 9)
  await page.evaluate(() => {
    const S = SSApp.state();
    S.setup[S.site] = S.setup[S.site] || {};
    S.setup[S.site].quick = { step: 5, done: true };
    SSApp.save(true);
    location.hash = '#/home';
  });
  await page.waitForTimeout(300);
  ok((await page.locator('main input.whois-q').count()) === 1, "Today has the Who's this? search box");
  // staff
  await page.evaluate(() => {
    SSApp.state().tier = 'staff';
    SSApp.save(true);
    location.hash = '#/regular/x';
  });
  await page.waitForTimeout(300);
  ok(
    !/Notes/.test(await txt()) && (await page.locator('button.notefab').count()) === 0,
    'Front desk staff see no customer memory and no 🧠 Note button',
  );
  ok(page.errs.length === 0, 'No page errors' + (page.errs.length ? ': ' + page.errs.join(' | ') : ''));
  if (OUT) {
    const d = await mk({ width: 1280, height: 900 });
    await d.screenshot({ path: path.join(OUT, 'custmem-5-desktop.png'), fullPage: true });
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
