// A brand-new store's suppliers, requests and first looks (round 2). All names are made up.
//   A. no supplier account is assumed, and one book is never promised from a seller with an order minimum
//   B. a clerk's request the owner says yes to keeps its seller, price and date; the owner's own needs no second OK
// Run: node tests/newstore-orders2-test.js
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..');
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
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

(async () => {
  const b = await chromium.launch(),
    ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1366, height: 900 } });
  await ctx.route('https://shop.test/**', r => {
    let u = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''));
    if (u.endsWith('/')) u += 'index.html';
    const f = path.join(ROOT, u);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({
      status: 200,
      body: fs.readFileSync(f),
      contentType: types[path.extname(f)] || 'application/octet-stream',
    });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const p = await ctx.newPage(),
    errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('dialog', d => d.accept());
  await p.goto('https://shop.test/shop-steady/app/?demo#/home');
  await p.locator('main .view').first().waitFor();
  await p.waitForTimeout(800);
  const go = async h => {
    await p.evaluate(x => {
      location.hash = x;
      SSApp.route();
    }, h);
    await p.waitForTimeout(400);
  };
  const main = () => p.locator('main').innerText();

  const main2 = async h => {
    await go(h);
    return main();
  };
  await p.evaluate(() => {
    const A = SSApp,
      s = A.state();
    window.STUBE.other = true;
    s.tier = 'owner';
    s.wants = { list: [] };
    s.listorders = {};
    A.save();
  });

  // ---------- A ----------
  const acc = await p.evaluate(() => {
    const L = SSListOrder,
      WB = SSWantBook,
      vs = SSApp.peopleData().vendors[SSApp.state().site],
      ask = set =>
        WB.options({
          isbn: '9781250178633',
          pub: "St. Martin's Press",
          list: 30,
          today: '2027-01-02',
          needBy: '2027-01-16',
          set,
        }),
      open = set => L.CHECK_ORDER.filter(k => L.chan(set, k).open);
    vs.forEach(v => (v.status = 'Applying'));
    const none = open(L.ui.set()),
      rank0 = WB.rank(ask(L.ui.set())).pick.id;
    const own = { target: 0.5, channels: { faire: { open: true } } },
      small = ask(own).find(o => o.id === 'faire'),
      rank1 = WB.rank(ask(own)).pick.id;
    own.channels.faire.min = 0;
    const alone = ask(own).find(o => o.id === 'faire').open;
    vs.find(v => /^Hachette/.test(v.name)).status = 'Active';
    const listed = open(L.ui.set());
    vs.find(v => /^Hachette/.test(v.name)).status = 'Applying';
    const server = L.chan({ have: [], channels: {} }, 'prh').open;
    window.STUBE.other = false;
    const home = open({ target: 0.5, channels: {} }),
      homePick = WB.rank(ask({ target: 0.5, channels: {} })).pick.id;
    window.STUBE.other = true;
    L.ui.set();
    return { none, rank0, small, rank1, alone, listed, server, home, homePick };
  });
  ok(acc.none.join() === 'amazon,ebay', 'A. no supplier account is open until the owner says so (' + acc.none + ')');
  ok(/^amazon/.test(acc.rank0), 'A. so Faire is not recommended');
  ok(!acc.small.open && /\$100 or more/.test(acc.small.why), 'A. one book under the minimum is not offered');
  ok(/^amazon/.test(acc.rank1) && acc.alone, 'A. unless the owner says there is no minimum');
  ok(acc.listed.includes('hbg'), 'A. Active on the vendor list counts as an account');
  ok(!acc.server, "A. the register's copy knows it too");
  ok(acc.home.join() === 'prh,faire,amazon,ebay' && acc.homePick === 'faire', 'A. the home store is as it was');
  const rules = await main2('#/listorder');
  ok(rules.length > 0, 'A. the list screen opens');
  const ticked = await p.evaluate(() => {
    const d = [...document.querySelectorAll('main details')].find(x => /Your ordering rules/.test(x.textContent));
    d.open = true;
    return [...d.querySelectorAll('.checkrow')].filter(l => l.querySelector('input').checked).map(l => l.textContent);
  });
  ok(
    !ticked.some(t => /Penguin|Faire|Hachette|account/.test(t)),
    'A. nothing is ticked as an account: ' + ticked.join('; '),
  );
  const card = await p.evaluate(() => {
    const c = SSListOrder.ui.askAccounts(() => (window.__done = true));
    document.body.append(c);
    const t = c.textContent;
    [...c.querySelectorAll('label')].find(l => /Bookazine/.test(l.textContent)).querySelector('input').checked = true;
    c.querySelector('button').click();
    c.remove();
    return [
      t,
      SSListOrder.chan(SSListOrder.ui.set(), 'bookazine').open,
      SSListOrder.ui.askAccounts(() => {}) === null,
      window.__done,
    ];
  });
  ok(
    /Which suppliers do you have an account with/.test(card[0]) && card[1],
    'A. asked in plain words, and the tick is kept',
  );
  ok(card[2] && card[3], 'A. asked once');

  // ---------- B ----------
  await p.evaluate(() => {
    const A = SSApp,
      s = A.state();
    s.wants.list.push({
      id: 'w2',
      site: s.site,
      at: new Date().toISOString(),
      by: 'Jo',
      text: 'James',
      title: 'James',
      author: 'Percival Everett',
      isbn: '9780385550369',
      pub: '',
      list: 0,
      price: 28,
      name: 'Ruth Maki',
      contact: '906-555-0142',
      status: 'request',
      pick: {
        id: 'amazonFast',
        t: 'Amazon (Prime / fastest shipping)',
        cost: null,
        at: A.addDays(A.isoDay(new Date()), 2),
      },
    });
    A.save();
  });
  await go('#/wantbook');
  await p.getByRole('button', { name: 'OK, put it on the order list' }).click();
  await p.waitForTimeout(600);
  const t = await main(),
    day = await p.evaluate(() => SSApp.fmtDate(SSApp.addDays(SSApp.isoDay(new Date()), 2)));
  ok(/sales \$28\.00/.test(t) && !/sales \$0\.00/.test(t), "B. the clerk's price is the sales figure everywhere");
  ok(/Cost not typed yet/.test(t), 'B. a cost nobody typed is not $0.00');
  const sel = await p.getByLabel('Buy from').evaluate(x => x.selectedOptions[0].textContent);
  ok(/Prime \/ fastest/.test(sel), 'B. same seller words as the clerk saw: ' + sel);
  ok(t.includes(day), 'B. same day as the clerk saw');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
