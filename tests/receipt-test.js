// Run: node tests/receipt-test.js [screenshot folder]
// Receipt reader (receiptread.js):
//   A. checks without a browser: a good read, parts that don't add up, a future or ancient date, a category not on the
//      list, a missing total, doubles, the books effect (full, cogs, de minimis, meals) and the proof list
//   B. in the demo app: a manager picks a receipt photo on Expenses; the form fills and is marked; nothing is saved until
//      Add expense; typed fields are never overwritten; the saved expense keeps tax, items and the reader check; Tax records
//      reads too; no page errors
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
  window: { SSApp: { h() {}, toast() {}, state: () => ({}) } },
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
};
ctx.window.window = ctx.window;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'receiptread.js'), 'utf8'), ctx);
const X = ctx.window.SSReceipt;
ok(!!X, 'receiptread.js loads');
const CATS = ['Inventory purchases', 'Supplies', 'Meals (business)', 'Equipment or furniture', 'Other'];
const base = {
  payee: 'Main Street Hardware',
  date: '2026-12-04',
  subtotal: 41.47,
  tax: 2.28,
  tip: null,
  total: 43.75,
  paid_with: 'card',
  items: [
    { desc: 'Packing tape', amount: 18.99 },
    { desc: 'Box cutter', amount: 7.49 },
    { desc: 'Brackets', amount: 14.99 },
  ],
  category: 'Supplies',
  category_why: 'x',
  meal: false,
  sure: 'high',
  quotes: { payee: 'MAIN', date: '12/04/26', total: 'TOTAL 43.75' },
  note: '',
};
const T = '2026-12-05';
let r = X.clean(base, CATS, T);
ok(
  r.payee === 'Main Street Hardware' &&
    r.date === '2026-12-04' &&
    r.total === 43.75 &&
    r.cat === 'Supplies' &&
    r.pay === 'card' &&
    r.items.length === 3 &&
    !r.problems.length,
  'a clear receipt reads with no problems',
);
ok(
  /43\.75 ✓/.test(X.check(r).t) && /3 item lines add up/.test(X.check(r).t),
  'the subtotal + tax = total check passes and the item lines add up',
);
r = X.clean(Object.assign({}, base, { total: 48.75 }), CATS, T);
ok(
  r.problems.some(p => p.f === 'amt' && /don't add up/.test(p.t)),
  "parts that don't add up to the total are flagged",
);
r = X.clean(Object.assign({}, base, { date: '2027-03-01' }), CATS, T);
ok(
  r.date === '' && r.problems.some(p => p.f === 'date' && /future/.test(p.t)),
  'a date in the future is left out and flagged',
);
r = X.clean(Object.assign({}, base, { date: '2019-01-01' }), CATS, T);
ok(r.date === '' && r.problems.some(p => /three years/.test(p.t)), 'a date years ago is left out and flagged');
r = X.clean(Object.assign({}, base, { category: 'Bribes' }), CATS, T);
ok(r.cat === '' && r.problems.some(p => p.f === 'cat'), "a category not on the store's list is never used");
r = X.clean(Object.assign({}, base, { total: null }), CATS, T);
ok(
  r.total === 43.75 && r.problems.some(p => /subtotal plus tax/.test(p.t)),
  'no total: subtotal + tax, flagged to check',
);
r = X.clean(Object.assign({}, base, { total: null, subtotal: null }), CATS, T);
ok(
  r.total == null && r.problems.some(p => /No total/.test(p.t)),
  'nothing readable: the amount is left for the person',
);
r = X.clean(Object.assign({}, base, { total: -5, subtotal: null }), CATS, T);
ok(r.total == null, 'a refund (negative total) is not filled in');
r = X.clean(Object.assign({}, base, { meal: true, category: 'Other' }), CATS, T);
ok(r.cat === 'Meals (business)', 'restaurant food goes to Meals so the meal rules apply');
// doubles
const list = [
  { id: 'a', payee: 'Main St. Hardware', amt: 43.75, date: '2026-12-03' },
  { id: 'b', payee: 'Faire', amt: 43.75, date: '2026-12-04' },
];
ok(
  (X.dupOf({ payee: 'Main Street Hardware', amt: 43.75, date: '2026-12-04' }, list) || {}).id === 'a',
  'the same purchase logged a day earlier is caught as a double',
);
ok(
  !X.dupOf({ payee: 'Main Street Hardware', amt: 43.7, date: '2026-12-04' }, list),
  'a different amount is not a double',
);
// books effect
const RULES = {
  Supplies: { how: 'full', line: '22' },
  'Inventory purchases': { how: 'cogs', line: 'Part III 36' },
  'Equipment or furniture': { how: 'asset', line: '13' },
  'Meals (business)': { how: 'half', line: '24b' },
};
let e = X.effect({ cat: 'Supplies', amt: 100, tax: 5 }, RULES, 0.3);
ok(
  e.ded === 100 && e.saves === 30 && e.net === 70 && e.line === '22' && /sales tax is part/.test(e.taxNote),
  'supplies: counts in full, saves about $30 at 30%, real cost $70',
);
e = X.effect({ cat: 'Inventory purchases', amt: 100, tax: 5 }, RULES, 0.3);
ok(
  e.how === 'cogs' && e.saves === 0 && /resale certificate/.test(e.taxNote),
  'stock: counts as it sells; sales tax on stock points to the resale certificate',
);
e = X.effect({ cat: 'Equipment or furniture', amt: 900 }, RULES, 0.3);
ok(
  e.how === 'full' && e.line === '22' && /de minimis/.test(e.note),
  'a $900 shelf counts now under the de minimis rule',
);
e = X.effect({ cat: 'Equipment or furniture', amt: 4000 }, RULES, 0.3);
ok(e.how === 'asset' && e.ded === 0 && /Equipment list/.test(e.note), 'a $4,000 item goes to the Equipment list');
e = X.effect({ cat: 'Meals (business)', amt: 60, meal: 'contact' }, RULES, 0.3, [
  { k: 'contact', share: 0.5, line: '24b', t: 'With a customer' },
]);
ok(e.ded === 30 && e.saves === 9, 'a meal with a vendor: half counts');
const pr = X.proof({ payee: 'x', amt: 5, date: '2026-12-01', items: [{ d: 'a' }] }, false);
ok(
  pr.length === 5 && pr.filter(p => p[1]).length === 4 && !pr[3][1],
  'the proof list ticks payee, amount, date, what it was for, and asks for the photo',
);

(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (err) {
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
  const mk = async (vp, tier, hash) => {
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
    page.on('pageerror', er => page.errs.push(er.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) page.errs.push(m.text());
    });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    await page.evaluate(
      ([t, hh]) => {
        const S = SSApp.state();
        S.tier = t;
        SSApp.save(true);
        location.hash = hh;
      },
      [tier, hash],
    );
    await page.waitForTimeout(400);
    return page;
  };
  // a small receipt picture made in the page (any image will do: the demo reader returns a sample)
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC',
    'base64',
  );
  const page = await mk({ width: 390, height: 844 }, 'manager', '#/expenses');
  const txt = () => page.textContent('main');
  ok(/take the receipt photo first/i.test(await txt()), 'Expenses says to take the receipt photo first');
  const n0 = await page.evaluate(() => SSApp.state().exp.length);
  await page.fill('input[name="note"]', 'for the back room'); // typed by the person: must stay
  await page.setInputFiles('input[name="photo"]', { name: 'r.png', mimeType: 'image/png', buffer: png });
  await page.evaluate(
    () =>
      new Promise(r => {
        const t0 = Date.now();
        (function tick() {
          if (/Read from the receipt/.test(document.querySelector('main').textContent) || Date.now() - t0 > 5000) r();
          else setTimeout(tick, 50);
        })();
      }),
  ); // not waitForFunction: CI's Playwright evaluates it as a string, which the app's CSP refuses
  let t = await txt();
  const vals = await page.evaluate(() => {
    const f = document.querySelector('main form');
    return {
      payee: f.payee.value,
      amt: f.amt.value,
      cat: f.cat.value,
      date: f.date.value,
      note: f.note.value,
      marked: f.querySelectorAll('.rrfill').length,
    };
  });
  ok(
    vals.payee === 'Main Street Hardware' && vals.amt === '43.75' && vals.cat === 'Supplies' && vals.marked >= 3,
    'the photo fills paid to, amount and category, and marks them',
  );
  ok(vals.note === 'for the back room', 'a field the person typed is never overwritten');
  ok(
    /Adds up/.test(t) &&
      /What this does to your books/.test(t) &&
      /Counts in full this year/.test(t) &&
      /Saves about/.test(t) &&
      /Proof you're keeping/.test(t),
    'the review shows the add-up check, the books effect and the proof list',
  );
  ok(await page.evaluate(n => SSApp.state().exp.length === n, n0), 'nothing is saved by the reader');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'receipt-1-filled-phone.png'), fullPage: true });
  await page.fill('input[name="amt"]', '43.57'); // the person fixes a misread
  await page.click('button:has-text("Add expense")');
  await page.waitForTimeout(600);
  const x = await page.evaluate(() => {
    const S = SSApp.state();
    return { x: S.exp[S.exp.length - 1], log: S.receiptReads };
  });
  ok(
    x.x.amt === 43.57 && x.x.tax === 2.28 && x.x.items.length === 3 && x.x.paidBy === 'card' && x.x.receipt,
    "the saved expense keeps the person's amount, the tax, the item lines and the photo",
  );
  ok(x.log && x.log[0] && x.log[0].changed.join() === 'amt', 'the reader check records that the amount was changed');
  // read again: a double is flagged
  await page.setInputFiles('input[name="photo"]', { name: 'r.png', mimeType: 'image/png', buffer: png });
  await page.waitForTimeout(900);
  await page.fill('input[name="amt"]', '43.57');
  await page.waitForTimeout(200);
  t = await txt();
  ok(
    /Already logged\?/.test(t) && /Reader check: you kept/.test(t),
    'the same receipt again is flagged as already logged; the Reader check line shows',
  );
  if (OUT) await page.screenshot({ path: path.join(OUT, 'receipt-2-double-phone.png'), fullPage: true });
  ok(!/\bnull\b|undefined|NaN/.test(t), 'no stray null/undefined/NaN on the screen');
  ok(!page.errs.length, 'no page errors on Expenses' + (page.errs.length ? ': ' + page.errs.join(' | ') : ''));
  // Tax records > Receipt reads too
  const p2 = await mk({ width: 1280, height: 900 }, 'owner', '#/taxlog');
  await p2.evaluate(() => {
    SSApp.scanner.photo = async () =>
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC';
  });
  const tab = p2.locator('button[role="tab"]:has-text("Receipt")');
  if (await tab.count()) await tab.first().click();
  await p2.click('button:has-text("Photo of the receipt")');
  await p2.waitForTimeout(900);
  const v2 = await p2.evaluate(() => {
    const f = [...document.querySelectorAll('main form')].find(f => f.payee && f.pay);
    return f ? { payee: f.payee.value, amt: f.amt.value } : null;
  });
  ok(v2 && v2.payee === 'Main Street Hardware' && v2.amt === '43.75', 'Tax records > Receipt fills from the photo too');
  if (OUT) await p2.screenshot({ path: path.join(OUT, 'receipt-3-taxrecords-desktop.png'), fullPage: true });
  ok(!p2.errs.length, 'no page errors on Tax records' + (p2.errs.length ? ': ' + p2.errs.join(' | ') : ''));
  // the lesson is on Expenses
  await page.evaluate(() => {
    location.hash = '#/home';
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    location.hash = '#/expenses';
  });
  await page.waitForTimeout(400);
  ok(
    /Learn this/.test(await txt()) && /Records and audits/.test(await page.content()),
    'Expenses offers the records lesson (what a receipt must show) under Learn this',
  );
  await b.close();
  done();
})().catch(err => {
  console.log('FAIL browser part crashed: ' + err.message);
  fails++;
  done();
});
function done() {
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
}
