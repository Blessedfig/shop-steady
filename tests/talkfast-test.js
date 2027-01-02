// Run: node tests/talkfast-test.js [screenshot folder]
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
    // a pretend microphone: __say(lines) is what the browser would hand over, one line per pause
    await page.addInitScript(() => {
      window.webkitSpeechRecognition = undefined;
      window.SpeechRecognition = class { start() { window.__rec = this; } stop() { if (this.onend) this.onend(); } };
      window.__say = lines => window.__rec.onresult({ results: lines.map(x => Object.assign([{ transcript: x }], { isFinal: true })) });
    });
    page.on('pageerror', e => errs.push(e.message));
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    await page.evaluate(inv => { const s = SSApp.state(); s.tier = 'owner'; s.inv[s.site] = inv; SSApp.save(true); location.hash = '#/fast'; }, INV);
    // six weeks out from today: a fixed date here came too close, and no seller could make it
    const by = new Date(Date.now() + 45 * 864e5).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }).toLowerCase();
    await page.getByLabel('What do they want').fill('after god one through two and ready player one by ' + by + ' for Pat');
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
    // without the customer order screen, a yes goes on the wants list (with it: further down)
    await page.evaluate(() => { window.SSCustomerOrder = null; });
    await page.getByRole('button', { name: /save (the order|it)/ }).click();
    ok(await page.evaluate(() => location.hash === '#/fast' && !((SSApp.state().wants || {}).list || []).length), tag + ': no order without a way to reach them');
    await page.getByLabel('Phone or email').fill('555-0100'); await page.getByLabel('Phone or email').blur(); await page.waitForTimeout(250);
    await page.getByRole('button', { name: /save (the order|it)/ }).click(); await page.waitForTimeout(250);
    const s = await page.evaluate(() => ({ w: SSApp.state().wants.list, h: location.hash }));
    ok(s.w.length === 1 && s.w[0].title === 'After God, Vol. 2' && s.w[0].name === 'Pat' && s.h === '#/wantbook' && /Waiting for an OK/.test(await txt()), tag + ': saved on the owner\'s list, waiting for an OK');
    // one button, a long talk, one decision
    await page.evaluate(() => { SSApp.state().wants.list = []; window.SSCustomerOrder = { start: x => { window.__order = x; } }; location.hash = '#/fast'; });
    const talk = async lines => {
      await page.getByRole('button', { name: 'Start over' }).click();
      await page.getByRole('button', { name: 'Listen for an order' }).click(); await page.evaluate(l => window.__say(l), lines); await page.waitForTimeout(900);
      await page.getByRole('button', { name: 'Stop listening' }).click(); await page.waitForTimeout(400);
    };
    await talk(['Hi there, how was the drive?', 'Oh it was awful, all ice. We stopped at the gas station twice.', 'Can you order After God volume two for me?', 'Sure can. Is a used copy okay?', 'Yeah, used is fine.', 'My sister was telling me about Ready Player One too.', "What's your name?", "It's Dana.", 'We went to Duluth for the weekend and the kids loved it.']);
    t = await txt();
    ok(/After God, Vol\. 2/.test(t) && !/Duluth|gas station/i.test(t.replace(await page.getByLabel('What do they want').inputValue(), '')), tag + ': the order comes out of the talk, the small talk does not');
    ok(/Ask before they leave/.test(t) && /best number/i.test(t) && /When do you need/i.test(t), tag + ': asks what was not said');
    ok(await page.getByLabel('Customer name').inputValue() === 'Dana', tag + ': the name is caught');
    await page.getByLabel('Phone or email').fill('555-0100'); await page.getByLabel('Phone or email').blur(); await page.waitForTimeout(250);
    await page.getByRole('button', { name: 'No rush' }).click(); await page.waitForTimeout(250);
    const box = () => page.locator('details', { hasText: 'After God' });
    if (!(await box().evaluate(x => x.open))) await box().locator('summary').click();
    // a used copy needs its condition and their yes to it
    const used = box().locator('.seller', { hasText: '(used)' }).first();
    ok(await used.isVisible(), tag + ': used sellers are offered once they say used is fine');
    await used.getByRole('button', { name: 'Use this' }).click(); await page.waitForTimeout(250);
    if (!(await box().evaluate(x => x.open))) await box().locator('summary').click();
    await used.getByLabel(/Our cost with shipping/).fill('11'); await used.getByLabel(/Our cost with shipping/).blur(); await page.waitForTimeout(300);
    t = await txt();
    ok(/Your call/.test(t) && /misses 50%/.test(t) && /best we can do is \$11/.test(t), tag + ': misses the margin: the best we can do, and his call');
    ok(await page.getByRole('button', { name: /save (the order|it)/ }).isDisabled(), tag + ': a used copy waits for their OK');
    if (OUT) await page.screenshot({ path: path.join(OUT, 'listen-' + tag + '.png'), fullPage: true });
    await page.getByRole('button', { name: 'Very good' }).click(); await page.waitForTimeout(250);
    await page.getByLabel('They said this condition is OK').check(); await page.waitForTimeout(250);
    await page.getByRole('button', { name: /save (the order|it)/ }).click(); await page.waitForTimeout(200);
    const o = await page.evaluate(() => ({ x: window.__order, w: ((SSApp.state().wants || {}).list || []).length, left: SSApp.state() && JSON.stringify(SSApp.state()).includes('Duluth') }));
    ok(o.x && o.x.n === 'Dana' && o.x.contact === '555-0100' && o.x.norush && o.x.items.length === 1 && o.x.items[0].cond === 'Very good' && o.x.items[0].cost === 11 && !o.w, tag + ': handed to the customer order screen once, filled in');
    ok(!o.left, tag + ': the talk itself is not saved');
    ok(!errs.length, tag + ': no errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close(); done();
})();
