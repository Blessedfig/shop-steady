// Run: node tests/sellers-test.js [screenshot folder]
// Christian, Dec 26 2026: say what they want, get a price, have it on the way. One book the store already looked up once
// (The Lost Skills of Independence): every seller at once, then one OK saves the order and the seller's email is written.
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const FO = require(path.join(ROOT, 'app', 'fastorder.js')),
  SE = require(path.join(ROOT, 'app', 'sellers.js'));
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const DAY = '2026-12-26',
  ISBN = '9781970276794',
  OPEN = { target: 0.5, channels: { hbg: { open: true }, bookazine: { open: true } } },
  TITLE = 'The Lost Skills of Independence';
// a database that answers after `wait` ms and counts the questions
function reader(o, wait) {
  const x = Object.assign({ n: 0 }, o),
    say = k => () => (x.n++, new Promise(z => setTimeout(() => z(x[k] || []), wait || 0)));
  x.io = {};
  ['byCode', 'byWords', 'catalog', 'titles', 'costs', 'offers', 'coming'].forEach(k => (x.io[k] = say(k)));
  return x;
}
const cat = [{ item_key: ISBN, title: TITLE, contributors: 'Claude Davis', publisher: 'Global Brother', list_price: 39.99 }];
const go = (io, x) => FO.answer(ISBN, io, Object.assign({ today: DAY, set: OPEN }, x));
(async () => {
  // A. rules
  let a = await go(reader({ titles: cat }).io),
    l = a.lines[0];
  ok(l.title === TITLE && l.list === 39.99, 'a number we never sold gets its title and price from the catalog');
  const opt = id => l.options.find(o => o.id === id);
  ok(opt('hbg') && opt('hbg').cost === 21.59 && Math.round(opt('hbg').margin * 100) === 46, 'Global Brother goes to Hachette: $21.59, 46%');
  ok(opt('faire') && opt('faire').cost === 20 && opt('amazon'), 'Faire and Amazon are listed beside it');
  a = await go(reader({ titles: cat }).io, { set: { target: 0.5, channels: {} } });
  ok(a.lines[0].closed.some(o => o.id === 'hbg' && o.cost === 21.59 && o.why), 'a seller with no open account is shown, with why it is left out');

  const seen = {};
  SE.note(seen, ISBN, { t: TITLE, list: 39.99, pub: 'Global Brother', ch: 'faire', r: 'no' }, DAY);
  SE.note(seen, ISBN, { ch: 'amazon', cost: 18, r: 'yes', by: 'Pat' }, DAY);
  a = await go(reader({}).io, { seen });
  l = a.lines[0];
  ok(l.title === TITLE && l.state === 'ok' && !a.looking, 'asked once before: answered from what the store kept, nothing to look up');
  ok(/^amazon/.test(l.pick.id) && l.pick.cost === 18 && opt('faire').stock.r === 'no', 'today’s Amazon price is used; a seller without it is not picked');
  a = await go(reader({}).io, { seen, today: '2027-01-02' });
  l = a.lines[0];
  ok(opt('amazon').cost == null && opt('amazon').was.cost === 18 && opt('amazon').was.on === DAY, 'a week later that Amazon price is only shown as old');
  a = await go(reader({ titles: cat, offers: [{ item_key: ISBN, availability: 'out_of_print', checked_at: DAY + 'T10:00:00Z', vendors: { name: 'Hachette', status: 'Active' } }] }).io);
  l = a.lines[0];
  ok(opt('hbg').stock.r === 'oop' && l.pick.id !== 'hbg', 'out of print at the publisher: never picked for them');
  a = await go(reader({}).io, { find: async () => null, books: async q => (q.isbn === ISBN ? [{ isbn: '9780000000002', title: 'Lookalike', list: 5 }, { isbn: ISBN, title: TITLE, list: 39.99, pub: 'Global Brother' }] : null) });
  ok(a.lines[0].title === TITLE && a.lines[0].list === 39.99, 'the lookup server fills in that exact book, never a lookalike');

  const many = {};
  for (let i = 0; i < 805; i++) SE.note(many, '978' + String(1e9 + i).slice(1) + '0'.repeat(1), { t: 'x' }, DAY);
  ok(Object.keys(many).length <= 800, 'what is remembered has a limit');
  ok(SE.most(39.99, 0.5) === 19.99, 'the most to pay at Amazon for 50%');

  // B. what is left to do at each seller
  const B = [{ isbn: ISBN, title: TITLE, qty: 2, needBy: '2027-01-15' }],
    st = { name: 'Test Books', addr: '1 Main St', phone: '555-0100', owner: 'Sam' };
  let p = SE.plan('Hachette (direct)', B, st);
  ok(p.kind === 'email' && /^mailto:orders@hbgusa\.com\?/.test(p.url) && p.copy.includes('2 x ' + ISBN) && /1 Main St/.test(p.copy) && /by 2027-01-15/.test(p.copy), 'Hachette: the email is written');
  p = SE.plan('Amazon Business (standard)', B, st);
  ok(p.kind === 'cart' && p.url.endsWith('ASIN.1=1970276797&Quantity.1=2'), 'Amazon: the cart is filled');
  p = SE.plan('Penguin Random House (direct)', B, st);
  ok(p.copy === ISBN + '\t2' && /selfservice\.penguinrandomhouse/.test(p.url), 'Penguin Random House: number and count to paste');
  p = SE.plan('Faire (Hachette Book Group shop)', B, st);
  ok(p.min === 150 && /faire\.com\/search/.test(p.url), 'Faire: opens the search and says the minimum');
  ok(SE.sellerOf('AbeBooks (used)', '') === 'abebooks' && SE.plan('Somebody new', B, st).kind === 'copy', 'a seller we don’t know still gets the numbers to paste');

  // C. how long it takes, with a slow connection (150 ms for every question)
  const slow = reader({ titles: cat }, 150),
    io = FO.memo(slow.io);
  let t = Date.now();
  await go(io);
  const first = Date.now() - t,
    asked = slow.n;
  t = Date.now();
  await go(io);
  const again = Date.now() - t;
  console.log('TIME first ' + first + ' ms, again ' + again + ' ms');
  ok(first < 600 && again < 60 && slow.n === asked, 'every seller in well under a second, and at once when asked again');

  // D. on the screen
  let pw;
  try {
    pw = require('playwright');
  } catch (e) {
    console.log('SKIP browser part (no Playwright)');
    process.exit(fails ? 1 : 0);
  }
  const b = await pw.chromium.launch();
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await ctx.clock.install({ time: new Date(2026, 11, 26, 12) });
  await ctx.route('https://shop.test/**', q => {
    const f = path.join(ROOT, decodeURIComponent(new URL(q.request().url()).pathname.replace(/^\/shop-steady/, '')).replace(/\/$/, '/index.html'));
    return fs.existsSync(f) ? q.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }) : q.fulfill({ status: 404, body: 'nf' });
  });
  const page = await ctx.newPage(),
    errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.evaluate(
    ([isbn, title]) => {
      const s = SSApp.state();
      s.tier = 'owner';
      s.inv[s.site] = [{ t: title, isbn, have: 0, price: 39.99, cost: 0, vendor: 'HBG' }];
      SSApp.save(true);
      location.hash = '#/fast';
    },
    [ISBN, TITLE],
  );
  const said = 'two of the lost skills of independence by january 15 for Pat';
  await page.getByLabel('What do they want').fill(said);
  await page.waitForSelector('.sellers');
  const txt = () => page.locator('main').innerText();
  let x = await txt();
  ok(/Hachette/.test(x) && /Left out/.test(x) && /Pay \$19\.99 or less to keep 50%/.test(x) && !/undefined|NaN/.test(x), 'screen: every seller, and the most to pay at Amazon');
  await page.getByRole('button', { name: 'We have this account now' }).first().click();
  await page.waitForTimeout(300);
  x = await txt();
  ok(/\$21\.59, 46% margin/.test(x), 'screen: one tap adds an account that opened');
  await page.getByLabel(/Our cost with shipping from Amazon Business/).fill('18');
  await page.getByLabel(/Our cost with shipping from Amazon Business/).blur();
  await page.waitForTimeout(300);
  ok(/\$18\.00, 55% margin/.test(await txt()), 'screen: a typed Amazon price shows its margin at once');
  await page.locator('.seller', { hasText: 'Hachette (direct)' }).getByRole('button', { name: 'Use this' }).click();
  await page.waitForTimeout(300);
  if (OUT) await page.screenshot({ path: path.join(OUT, 'sellers.png'), fullPage: true });
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'screen: nothing runs off the side');
  const yes = () => page.getByRole('button', { name: 'OK: save it and order it' }).click();
  await yes();
  ok(/#\/fast/.test(page.url()) && !/Saved for/.test(await txt()), 'screen: asks for a phone or email first');
  await page.getByLabel('Phone or email').fill('555-0100');
  await page.getByLabel('Phone or email').blur();
  await page.waitForTimeout(300);
  await yes();
  await page.waitForTimeout(300);
  x = await txt();
  if (!/Open the email/.test(x)) console.log(x.slice(0, 1500), errs);
  const mail = await page.getByRole('link', { name: 'Open the email, ready to send' }).getAttribute('href');
  ok(/Saved for Pat/.test(x) && /Order from Hachette/.test(x) && decodeURIComponent(mail).includes('2 x ' + ISBN), 'screen: one OK saves the customer and the email to Hachette is ready');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'saved.png'), fullPage: true });
  const orders = () => page.evaluate(() => SSApp.peopleData().customers[SSApp.state().site].filter(c => c.n === 'Pat').flatMap(c => c.orders));
  let o = await orders();
  ok(o.length === 2 && o.every(y => y.status === 'To order' && /Hachette/.test(y.ven) && y.needBy === '2027-01-15'), 'saved: both copies, still "To order" until a number is in');
  await page.getByRole('button', { name: 'I sent it' }).click();
  await page.waitForTimeout(200);
  ok(/Emailed\. When they answer/.test(await txt()) && (await orders())[0].basket.mail, 'an email sent is not called ordered');
  await page.getByRole('button', { name: 'I have the order number' }).click();
  await page.getByLabel('Order number').fill('HB-1');
  await page.getByLabel(/latest day/).fill('2027-01-05');
  await page.getByLabel(/Lost Skills/).check();
  await page.getByRole('button', { name: /it’s ordered/ }).click();
  await page.waitForTimeout(300);
  o = await orders();
  ok(o.every(y => y.status === 'Ordered' && y.orderRef === 'HB-1'), 'the order number makes both ordered');
  ok(await page.evaluate(i => SSApp.state().listorders[SSApp.state().site].seen[i].ch.amazon.cost === 18, ISBN), 'the Amazon price is remembered');
  // the same ask again: not saved in one tap, the form opens with the first order on it
  await page.evaluate(() => (location.hash = '#/home'));
  await page.waitForTimeout(200);
  await page.evaluate(() => (location.hash = '#/fast'));
  await page.getByLabel('What do they want').fill(said);
  await page.waitForSelector('.sellers');
  await page.getByLabel('Phone or email').fill('555-0100');
  await page.getByLabel('Phone or email').blur();
  await page.waitForTimeout(300);
  await yes();
  await page.waitForSelector('form .card.warn');
  ok(/#\/neworder/.test(page.url()) && /Pat already has these/.test(await txt()) && /order HB-1/.test(await txt()) && (await orders()).length === 2, 'the same order again asks first and shows order HB-1');
  ok(!errs.length, 'no errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
