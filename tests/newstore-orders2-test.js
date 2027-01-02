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

  // ---------- C. the owner's own request goes straight to the order list ----------
  await p.evaluate(() => {
    localStorage.removeItem('ss-wantdraft');
    SSApp.state().wants.list = [];
    SSApp.save();
  });
  await go('#/wantbook');
  await p.evaluate(() => {
    const A = SSApp;
    A.state().tier = 'owner';
    A.startWant({
      ask: 'The Women',
      isbn: '9781250178633',
      title: 'The Women',
      author: 'Kristin Hannah',
      pub: "St. Martin's Press",
      list: 30,
      name: 'Marge Hill',
      contact: '715-555-0188',
      needBy: A.addDays(A.isoDay(new Date()), 14),
    });
  });
  await p.waitForTimeout(700);
  const offer = await p.getByLabel('Offer').locator('option').allTextContents();
  ok(
    offer.length > 0 && !offer.some(x => /Faire/.test(x)),
    'C. Faire is not offered without an account: ' + offer.join(', '),
  );
  ok(!/Recommended[^]*order minimum/.test(await main()), 'C. nothing with a minimum is recommended');
  await p.getByRole('button', { name: 'They want it: save and order' }).click();
  await p.waitForTimeout(700);
  ok(
    /#\/listorder\//.test(await p.evaluate(() => location.hash)),
    "C. the owner's own request opens on the order list",
  );
  ok(
    await p.evaluate(() => !SSApp.state().wants.list.some(x => x.status === 'request')),
    'C. and never waits for their own OK',
  );

  // ---------- D. customer cards without Shopify ----------
  await p.evaluate(() => {
    SSApp.setRegister('other');
    SSApp.save();
  });
  const cust = await p.evaluate(() => SSApp.peopleData().customers[SSApp.state().site][0].id);
  ok(
    !/Shopify/.test(await main2('#/regular/' + encodeURIComponent(cust))),
    'D. another register: no Shopify on a customer card',
  );

  // ---------- E. old hours ----------
  const old = await p.evaluate(async () => {
    const A = SSApp,
      was = A.demo;
    A.demo = false;
    await A.bringStaff.ready();
    Object.assign(A.bringStaff.hours(), {
      'gwen tully': { n: 'Gwen Tully', d: { '2026-12-14': 6.5, '2026-12-15': 5 }, p: {} },
    });
    const r = A.bringHours('2026-12-13', '2026-12-19'),
      none = A.bringHours('2026-12-20', '2026-12-26'),
      t = A.state().tier;
    A.state().tier = 'staff';
    const clerk = A.bringHours('2026-12-13', '2026-12-19');
    A.state().tier = t;
    const ask = await SSJune.answer('where are my old Homebase hours');
    A.demo = was;
    return {
      t: r && r.el.textContent,
      link: r && !!r.el.querySelector('a[href="#/bringin/hours"]'),
      none,
      clerk,
      ask: JSON.stringify(ask),
    };
  });
  ok(
    /Gwen Tully 11\.5 h|Gwen Tully 11 h 30/.test(old.t) && /record only/.test(old.t) && old.link,
    'E. the week says the hours brought in: ' + old.t,
  );
  ok(old.none === null && old.clerk === null, 'E. only for weeks it covers, never for a clerk');
  ok(/bringin\/hours/.test(old.ask), 'E. Ask finds them');

  // ---------- F. schedule ----------
  const wk = await p.evaluate(async () => {
    const A = SSApp,
      s = A.state(),
      site = s.site;
    if (A.bringStaff) await A.bringStaff.ready();
    const who = s.shifts.team[site].find(x => x.tier === 'staff').n,
      day = A.isoDay(new Date()),
      sun = A.addDays(day, 7 - new Date(day + 'T12:00:00').getDay()),
      mon = A.addDays(sun, 1),
      lbl = new Date(day + 'T12:00:00')
        .toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
        .replace(',', '');
    s.shifts.sched[site] = [{ id: 'x2', date: mon, start: '09:45', end: '16:15', who }];
    s.shifts.tell = {};
    s.shifts.tellWk = { [site]: { [sun]: { at: new Date().toISOString(), by: 'x' } } };
    A.save(true);
    sessionStorage.setItem(
      'ss-tellq',
      JSON.stringify({ site, x: {}, q: [{ who, lines: ['You work ' + lbl + ', 9:45 AM to 4:15 PM.'] }] }),
    );
    return { who, sun };
  });
  await p.reload();
  await p.locator('main .view').first().waitFor();
  await go('#/schedule');
  await p.locator('main button', { hasText: /^›$/ }).first().click();
  await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'Tell everyone their new shifts' }).first().click();
  await p.waitForTimeout(500);
  const sch = await main();
  const sent = await p.evaluate(() => (SSApp.state().shifts.tell[SSApp.state().site] || []).map(n => n.text));
  ok(
    sent.some(t => /9:45 AM to 4:15 PM/.test(t) && /You work|you work/.test(t)) && sent.some(t => /week of/.test(t)),
    'F. both notes went: ' + sent.join(' | '),
  );
  // the chip on a shift stays while that person has no login to read it (round 4); the list of unsent shifts must be empty
  ok(!/Not told yet: /.test(sch), 'F. Tell everyone sends every shift the card listed');

  // ---------- G. reading a Square item file ----------
  const read = await p.evaluate(() => {
    const R = SSBringRead,
      csv = d =>
        'Token,Item Name,Variation Name,SKU,GTIN,Description,Price,Tax - Sales Tax (5.5%)\nT1,The Hobbit,Regular,,9780547928227,' +
        d +
        ',14.99,Y\nT2,Gift card,Regular,GC,,Any amount,25.00,N',
      a = R.read(csv('J.R.R. Tolkien'), 'catalog.csv', '2027-01-02'),
      b = R.read(csv('Large print edition'), 'catalog.csv', '2027-01-02');
    return {
      items: R.items(a).items.map(x => [x.a || '', x.tax === false]),
      left: R.leftOut(a).map(i => a.heads[i]),
      leftB: R.leftOut(b).map(i => b.heads[i]),
      b: R.items(b).items[0].a || '',
      rate: R.taxRate(a),
      sales: R.taxRate(
        R.read(
          'Date,Net Sales,Tax\n12/1/2026,370.86,20.40\n12/2/2026,319.07,17.55\n12/3/2026,395.86,21.77\n12/4/2026,286.99,15.78',
          'sales.csv',
          '2027-01-02',
        ),
      ),
    };
  });
  ok(
    read.items[0][0] === 'J.R.R. Tolkien' && !read.left.includes('Description'),
    'G. an author in Description is kept',
  );
  ok(
    read.items[1][1] && !read.items[0][1] && read.items[1][0] === '',
    'G. the tax column is read: N means no sales tax',
  );
  ok(read.b === '' && read.leftB.includes('Description'), 'G. a description that is no name is left out, and said');
  ok(read.rate === 5.5 && read.sales === 5.5, 'G. the rate a file works on: ' + read.rate + ', ' + read.sales);

  // ---------- H. a thin margin is only OK'd by a manager or the owner ----------
  const thin = await p.evaluate(() => {
    const S = SSApp.state(),
      was = S.tier,
      out = {};
    for (const [tier, self] of [['lead', true], ['manager', true], ['owner', false]]) {
      S.tier = tier;
      const x = {
        id: 'h-' + tier,
        site: S.site,
        at: new Date().toISOString(),
        title: 'Thin ' + tier,
        text: 'Thin ' + tier,
        qty: 1,
        price: 20,
        status: 'request',
        pick: { id: 'amazon', t: 'Amazon', cost: 18 },
      };
      ((S.wants = S.wants || {}).list = S.wants.list || []).unshift(x);
      SSWantBook.approve(x, self, true);
      const l = S.listorders[S.site].lists.flatMap(y => y.lines || y.items || []).find(y => y.title === x.title);
      out[tier] = l ? l.underOk : 'not found';
    }
    S.tier = was;
    return out;
  });
  ok(
    thin.lead === false && thin.manager === true && thin.owner === true,
    "H. a lead buying within their own limit has not OK'd a thin margin; a manager or the owner has " +
      JSON.stringify(thin),
  );
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
