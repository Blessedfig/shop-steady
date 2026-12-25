// Run: node tests/kidstore-test.js [screenshot folder]
// Kids in the store, breakage and the small losses of a normal week (kidstore-data.js, the rules in referee-data.js,
// the "Taken home" reason in taxlog.js and books.js), Dec 25 2026.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    let p = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '')); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view') && window.SSBasicsData.lessons.smalllosses && SSApp.findSituations);
  const view = async (tier, hash) => {
    await page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash });
    await page.waitForTimeout(400);
  };
  const txt = () => page.locator('main').innerText();
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;

  // everyday questions reach the right answer
  for (const [q, want] of [['there is a kid here alone', 'kidalone'], ['unattended children in the store', 'kidalone'], ['mom dropped off her kid and left', 'kidalone'],
    ['kids are running around and climbing', 'kidwild'], ['we are closing and a child is still here', 'kidclosing'], ['how do I keep the kids busy while the parents shop', 'kidhello'],
    ['a kid broke a mug', 'broke'], ['customer lost her child', 'lostchild']]) {
    const got = await page.evaluate(s => (SSApp.findSituations(s)[0] || {}).id, q);
    ok(got === want, '"' + q + '" -> ' + got);
  }
  for (const q of ['do you have childrens books', 'customer left her bag here', 'do we close early for snow', 'a book for my boy'])
    ok(await page.evaluate(s => !SSApp.findSituations(s, 2).some(x => /^kid/.test(x.id)), q), '"' + q + '" brings up no child answer');

  for (const id of ['kidalone', 'kidwild', 'kidclosing', 'kidhello', 'broke']) {
    await view('staff', '#/away/' + id);
    const t = await txt();
    ok(/Follow this/.test(t) && t.length > 200, id + ': staff see the starter steps');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + ': fits a phone');
    await shot('away-' + id);
  }
  await view('owner', '#/rules/kidalone');
  ok((await page.locator('main textarea').evaluateAll(a => a.map(t => t.value).join(' '))).includes('Under 10'), 'the owner can open the rule to keep or change it');
  await shot('rule-kidalone');
  for (const id of ['kidsbusy', 'kidsalone', 'custbroke']) {
    await view('staff', '#/lesson/' + id);
    ok(await page.locator('.bas-counter').isVisible(), id + ': staff get the whole lesson');
    await page.evaluate(() => document.querySelectorAll('main details').forEach(x => (x.open = true)));
    await shot('lesson-' + id);
  }
  await view('owner', '#/lesson/smalllosses');
  await page.evaluate(() => document.querySelectorAll('main details').forEach(x => (x.open = true)));
  ok(/Count it once|count it once/.test(await txt()) && /Taken home/.test(await txt()), 'the everyday-loss table shows');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the table fits a phone');
  await shot('lesson-smalllosses');

  // stock taken home leaves the store's costs and is never a deduction
  const r = await page.evaluate(async () => { const A = SSApp, S = A.state(), y = String(new Date().getFullYear());
    // typed stock counts, so the year is worked out from the books and not from Shopify's own costs
    const DB = A.books.DB, was = DB.year; DB.year = async n => ({ ...(await was.call(DB, n)), begInv: 5000, endInv: 4000 });
    const calc = async () => { const c = await A.books.compute(y); return { cogs: c.cogs, ded: c.deductions, src: c.cogsSrc }; };
    S.writeoffs = S.writeoffs || [];
    const before = await calc(); S.writeoffs.push({ id: 'kt1', site: S.site, date: A.isoDay(new Date()), why: 'personal', item: 'Novel', qty: 2, cost: 10, status: 'ok' });
    const after = await calc(); S.writeoffs.pop(); DB.year = was; return { before, after }; });
  ok(r.after.ded === r.before.ded, 'taken home adds no deduction');
  ok(r.before.src === 'books' && Math.abs(r.before.cogs - r.after.cogs - 20) < 0.01, 'taken home lowers cost of goods sold by its cost');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
