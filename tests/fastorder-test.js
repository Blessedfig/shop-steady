// Run: node tests/fastorder-test.js [screenshot folder]
// Fast order (app/fastorder.js, app/fastscreen.js): a whole order said in one breath becomes one line per book, matched to
// the store's own listings, as shelf or order with our cost, one total and the words to say. The asks are the way people
// really say them at the counter (titles only; customers' names are made up).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const FO = require(path.join(ROOT, 'app', 'fastorder.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); };
const DAY = '2026-12-22';

// A. hearing it
const heard = t => FO.parse(t, DAY).books.map(b => (b.isbn || b.title) + (b.vols.length ? ' [' + b.vols + ']' : '') + (b.ed ? ' {' + b.ed + '}' : '') + (b.qty > 1 ? ' x' + b.qty : '')).join(' | ');
[
  ['death note all in one after god one through ten platinum end one through five and kuma bear one by christmas for Pat', 'Death Note {one} | After God [1,2,3,4,5,6,7,8,9,10] | Platinum End [1,2,3,4,5] | Kuma Bear [1]'],
  ['After god 1-8, platinum end 1-5\nAnd 9 of after god', 'After God [1,2,3,4,5,6,7,8,9] | Platinum End [1,2,3,4,5]'],
  ['volumes 1 through 3 of chainsaw man and volume 4 of spy x family', 'Chainsaw Man [1,2,3] | Spy X Family [4]'],
  ['one piece 105 and 106', 'One Piece [105,106]'],
  ['two of dune', 'Dune x2'],
  ['9781974718214 x2', '9781974718214 x2'],
  ['978-1-9747-1821-4', '9781974718214'],
  ['fahrenheit 451', 'Fahrenheit 451'],
  ['chainsaw man volume 1 through 3, no he has 2', 'Chainsaw Man [1,3]'],
].forEach(([said, want]) => ok(heard(said) === want, 'heard: ' + said.replace(/\n/g, ' / ') + (heard(said) === want ? '' : '  GOT ' + heard(said))));
{ const p = FO.parse('she wants the third wandering inn by friday used is fine', DAY); ok(p.needBy === '2026-12-25' && p.usedOk, 'heard: the date and "used is fine"'); }
ok(FO.parse('no rush, anne of green gables', DAY).books.length === 1, 'heard: "no rush" isn\'t a book');

// B. matching and money
const INV = [
  { t: 'After God, Vol. 1', isbn: '9781974700004', have: 2, price: 14.99, cost: 7.5, vendor: 'VIZ' },
  { t: 'After God, Vol. 2', isbn: '9781974700011', have: 0, price: 14.99, cost: 7.5, vendor: 'VIZ' },
  { t: 'Kuma Kuma Kuma Bear (Manga) Vol. 1', isbn: '9781645054443', have: 0, price: 13.99, cost: 7, vendor: 'Seven Seas' },
  { t: 'Kuma Kuma Kuma Bear (Light Novel) Vol. 1', isbn: '9781645054450', have: 3, price: 14.99, cost: 7, vendor: 'Seven Seas' },
  { t: 'Ready Player One', isbn: '9780307887443', have: 1, price: 18, cost: 9, vendor: 'PRH' },
  { t: 'Dune', isbn: '9780441013593', have: 36, price: 18, cost: 9, vendor: 'PRH' },
  { t: 'Jane Eyre (used)', isbn: '', have: 1, price: 4, cost: 1, vendor: '', cond: 'used' },
  { t: 'First Book', isbn: '9780061247736', have: 0, price: 8, cost: 4, vendor: '' }, { t: 'Second Thing', isbn: '9780061247736', have: 1, price: 14, cost: 7, vendor: '' },
];
const run = (t, x) => FO.answer(t, FO.listReader(INV), Object.assign({ today: DAY, set: { target: 0.5, channels: {} } }, x));
(async () => {
  let a = await run('after god one through three kumma bear one manga and ready player one for Pat');
  const [g1, g2, g3, k, r] = a.lines;
  ok(a.lines.length === 5 && a.name === 'Pat', 'five books from one sentence, the name kept');
  ok(g1.shelf === 1 && !g1.order && g2.order === 1 && g2.pick.cost > 0 && g2.pick.at > DAY, 'on the shelf or ordered, with cost and day');
  ok(g3.list === 14.99 && !g3.isbn && /Priced like Vol\. [12]/.test(g3.notes.join()), 'a volume we never had is priced like its neighbor, and says so');
  ok(/Manga/.test(k.title), '"kumma" finds Kuma, and the manga, not the novel');
  ok(r.title === 'Ready Player One' && r.shelf === 1, 'a number in a title is not a volume');
  const T = a.totals, sum = a.lines.reduce((s, l) => s + l.price * l.qty, 0);
  ok(T.pull === 2 && T.get === 3 && Math.abs(T.total - sum) < 0.01 && Math.abs(T.today - T.shelf - T.deposit) < 0.01 && a.say.includes('$' + T.total.toFixed(2)), 'one total, today = shelf books + deposits, said out loud');
  ok(a.lines.filter(l => l.order).every(l => (l.price - l.pick.cost) / l.price >= 0.499), 'every ordered book keeps the 50% margin');
  a = await run('after god 2', { fix: { [g2.key]: { cover: true } } }); ok(a.lines[0].price === 14.99, 'the cover price can be charged instead');
  a = await run('after god 1', { fix: { [g1.key]: { qty: 3 } } }); ok(a.lines[0].shelf === 2 && a.lines[0].order === 1 && a.lines[0].price === 14.99, 'three wanted, two here: pull two, order one, one price');
  a = await run('after god 1', { fix: { [g1.key]: { orderAll: true } } }); ok(a.lines[0].order === 1 && !a.lines[0].shelf, 'not really on the shelf: order it');
  a = await run('dune'); ok(/look on the shelf first/.test(a.lines[0].notes.join()), 'a count of 36 is called out as wrong');
  a = await run('jane eyre'); ok(!a.lines[0].shelf, 'a used copy is not offered as new'); a = await run('jane eyre used is fine'); ok(a.lines[0].shelf === 1, 'unless used is fine');
  a = await run('9780061247736'); ok(a.lines[0].title === 'Second Thing' && /same barcode: First Book/.test(a.lines[0].notes.join()), 'two books under one barcode: says so');
  a = await run('some book nobody has'); ok(a.looking && a.lines[0].state === 'price' && a.totals.unknown === 1 && !/\$0/.test(a.say), 'a book we never carried has no made-up price');
  a = await run('after god one through two', { today: DAY, needBy: '2026-12-23' }); ok(a.totals.late, 'too late for the date is flagged');
  const w = FO.wants(await run('after god one through two'), { name: 'Pat' }, { site: 'main', group: 'g' }, () => 'id'); ok(w.length === 1 && w[0].title === 'After God, Vol. 2' && w[0].status === 'request' && w[0].group === 'g', 'only the ordered books go on the owner\'s list');

  // C. in the browser
  let pw; try { pw = require('playwright'); } catch (e) { console.log('SKIP browser part (no Playwright)'); return done(); }
  const b = await pw.chromium.launch();
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm' };
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1440, height: 900 }, 'desktop']]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', q => {
      const f = path.join(ROOT, decodeURIComponent(new URL(q.request().url()).pathname.replace(/^\/shop-steady/, '')).replace(/\/$/, '/index.html'));
      return fs.existsSync(f) ? q.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }) : q.fulfill({ status: 404, body: 'nf' });
    });
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    await page.evaluate(inv => { const s = SSApp.state(); s.tier = 'owner'; s.inv[s.site] = inv; SSApp.save(true); location.hash = '#/fast'; }, INV);
    await page.getByLabel('What do they want').fill('after god one through two and ready player one by january 15 for Pat');
    await page.waitForSelector('.fastsay');
    const txt = () => page.locator('main').innerText();
    let t = await txt();
    ok(/After God, Vol\. 1/.test(t) && /On the shelf \(2 here\)/.test(t) && /Order from/.test(t) && /margin/.test(t) && !/undefined|NaN/.test(t), tag + ': it fills in from the words');
    if (OUT) await page.screenshot({ path: path.join(OUT, 'fast-' + tag + '.png'), fullPage: tag === 'phone' });
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), tag + ': nothing runs off the side');
    await page.locator('details', { hasText: 'Ready Player One' }).locator('summary').click();
    await page.locator('details', { hasText: 'Ready Player One' }).getByRole('button', { name: 'Take it off' }).click();
    await page.waitForTimeout(150); ok(!/Ready Player One/.test(await txt()), tag + ': a book comes off');
    ok(await page.getByLabel('Customer name').inputValue() === 'Pat', tag + ': the name they said is filled in');
    await page.getByRole('button', { name: /save the order/ }).click(); await page.waitForTimeout(250);
    const s = await page.evaluate(() => ({ w: SSApp.state().wants.list, h: location.hash }));
    ok(s.w.length === 1 && s.w[0].title === 'After God, Vol. 2' && s.w[0].name === 'Pat' && s.h === '#/wantbook' && /Waiting for an OK/.test(await txt()), tag + ': saved on the owner\'s list, waiting for an OK');
    ok(!errs.length, tag + ': no errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close(); done();
})();
