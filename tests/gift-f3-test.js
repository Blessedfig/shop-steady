// Run: node tests/gift-f3-test.js [screenshot folder]
// Feature 3 (Dec 31, Christian's pick "Everything in the app"): gift cards and store credit (app/gift.js, #/gift,
// #/gift/<id>, #/giftlist). Demo app, clock pinned to Thu Dec 31 2026, 11 AM:
//   A. rules: balance from the lines, what the card pays and what to collect, lookup by number or name, app-made numbers
//   B. the owner sells a $25 card: the register reminder (custom item "Gift card", tax off) and the entry
//   C. front desk: the tile, lookup by number, a partial use, "Collect $X more", Undo adds a line (nothing erased);
//      no whole list, no totals; by number only, no names; a use over $50 and a new card over $200 ask a manager's PIN
//   D. used-book buys: old store credit (the simple owed list) joins the list once; store credit names and phones stay
//      in custmem (a name already written in 'gift' moves there); front desk finds store credit by number only, no name
//   E. Return or refund: "Make the store credit" makes one entry, a second tap doesn't make another
//   G. a return taken back zeroes its store credit; used twice; what the database marked (supabase/secure.sql gift_keep)
//   F. a manager types in a paper card; the owner's list: owed total, oldest first, not used in 12 months
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const G = require(path.join(ROOT, 'app', 'gift.js'));
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

// A. rules
{
  const c = { amt: 25, hist: [{ amt: -10 }, { amt: 10 }, { amt: -4.5 }] };
  ok(G.bal(c) === 20.5, 'A. balance = start + lines (' + G.bal(c) + ')');
  const u = G.useSay(20.5, 30);
  ok(u.use === 20.5 && u.more === 9.5 && u.left === 0, 'A. a bigger sale: the card pays 20.50, collect 9.50 (' + JSON.stringify(u) + ')');
  const u2 = G.useSay(20.5, 8);
  ok(u2.use === 8 && u2.more === 0 && u2.left === 12.5, 'A. a smaller sale: 12.50 stays');
  ok(G.useSay(0, 10).use === 0 && G.useSay(-3, 10).use === 0, 'A. never below 0');
  const L = [
    { no: 'GC-4821', who: 'Pat Example' },
    { no: 'SC-1002', who: 'Pat Sample' },
    { no: '000123456', who: '' },
  ];
  ok(G.find(L, 'gc 4821').length === 1 && G.find(L, '12345').length === 0 && G.find(L, '000123456').length === 1, 'A. number lookup ignores dashes and spaces');
  // fixp8 (p17): leading zeros don't count, like the type-in box (SSGift.noKey): "088" is card 88
  ok(G.find(L, '123456').length === 1 && G.find([{ no: '88' }], '088').length === 1, 'A. leading zeros are the same number');
  ok(G.find(L, 'pat').length === 2 && G.find(L, 'pat ex').length === 1 && G.find(L, 'pa').length === 0, 'A. name lookup: 3 letters or more, every word');
  const no = G.makeNo('credit', L, () => 0.5);
  ok(/^SC-\d{4}-\d{4}$/.test(no), 'A. app-made number ' + no);
  ok(G.makeNo('gift', [{ no: 'GC-5500-5500' }], (() => { let i = 0; return () => (i++ > 1 ? 0.1 : 0.5); })()) === 'GC-1900-1900', 'A. a number already on the list is skipped');
  ok(G.idle({ amt: 5, day: '2025-11-30', hist: [] }, '2026-12-31') && !G.idle({ amt: 5, day: '2025-11-30', hist: [{ amt: -1, day: '2026-06-01' }] }, '2026-12-31'), 'A. unused 12+ months counts from the last use');
  ok(!G.idle({ amt: 5, day: '2025-01-01', hist: [{ amt: -5, day: '2025-02-01' }] }, '2026-12-31'), 'A. a used-up card is not "unused"');
  const o = G.owed([{ amt: 10, hist: [] }, { amt: 5, hist: [{ amt: -5 }] }, { amt: 7.25, hist: [] }]);
  ok(o.n === 2 && o.sum === 17.25, 'A. owed: cards with money left (' + JSON.stringify(o) + ')');
}

(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.log('SKIP browser part (no Playwright)');
    return done();
  }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => {
    const u = new URL(rt.request().url());
    let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q);
    if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage();
  const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text());
  });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-31T11:00:00') });
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const go = async (hash, tier) => {
    await page.evaluate(
      ([hs, t]) => {
        if (t) SSApp.state().tier = t;
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(600);
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const txt = async () => flat(await page.locator('main').innerText());
  const gift = () => page.evaluate(() => { const S = SSApp.state(); return ((S.gift || {})[S.site] || {}).cards || []; });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => {
    SSShifts.ensure();
    const S = SSApp.state();
    if (S.gift) delete S.gift[S.site];
    SSApp.save(true);
  });

  let id = '';
  await step('B', async () => {
    await go('#/gift', 'owner');
    const f = page.locator('main details.gcsell');
    await f.locator('summary').click();
    await f.getByLabel('Amount ($)').fill('25');
    await f.getByLabel('Card number (printed on it)').fill('GC-7001');
    await f.getByLabel('Name (optional)').fill('Pat Example');
    await f.getByRole('button', { name: 'Save the card' }).click();
    await page.waitForTimeout(300);
    const t = await txt();
    ok(/Saved: GC-7001, \$25\.00/.test(t) && /custom item named "Gift card" for \$25\.00, with tax off/.test(t), 'B. saved, with the register step (custom item "Gift card", tax off)');
    const g = await gift();
    ok(g.length === 1 && g[0].no === 'GC-7001' && g[0].amt === 25 && g[0].from === 'sold' && g[0].who === 'Pat Example', 'B. the entry: number, amount, name, sold');
    id = g[0] && g[0].id;
    await shot('gift-1-sell');
  });

  await step('C', async () => {
    await go('#/home', 'staff');
    ok(/Gift card or store credit/.test(await txt()), 'C. front desk Home has the Gift card or store credit tile');
    await go('#/gift', 'staff');
    let t = await txt();
    ok(!/Every card and what the store owes|Type in an old paper card|Owed on/.test(t), 'C. front desk: no whole list, no totals, no paper cards');
    const q = page.locator('main .gclook input');
    await q.fill('pat example');
    await page.getByRole('button', { name: 'Find' }).click();
    ok(/A manager can look it up by name/.test(await txt()) && !/GC-7001/.test(await txt()), 'C. a name finds nothing at the counter: managers look up by name');
    await q.fill('gc 7001');
    await page.getByRole('button', { name: 'Find' }).click();
    await page.waitForTimeout(200);
    t = await txt();
    ok(/GC-7001 · \$25\.00/.test(t), 'C. lookup by number shows the balance');
    await page.locator('main a.item', { hasText: 'GC-7001' }).click();
    await page.waitForTimeout(500);
    const tot = page.getByLabel("This sale's total, with tax ($)");
    await tot.fill('10');
    t = await txt();
    ok(/\$15\.00 stays on the card/.test(t), 'C. a smaller sale: what stays on the card');
    ok(!/Pat Example/.test(t), 'C. the front desk sees no name on a card');
    await page.getByRole('button', { name: 'Use $10.00' }).click();
    await page.waitForTimeout(500);
    let g = (await gift()).find(x => x.id === id);
    ok(G.bal(g) === 15 && g.hist.length === 1 && g.hist[0].amt === -10, 'C. used $10: $15 left, one line');
    ok(/Used \$10\.00 at .*Left on the card: \$15\.00/.test(await txt()), 'C. the use is said on the page');
    await page.locator('main .gcdone .gcundo').click(); // fixp5: Undo sits in the green box, not a toast
    await page.locator('main .gcdone .gcundoyes').click(); // fixp6: it asks first
    await page.waitForTimeout(400);
    g = (await gift()).find(x => x.id === id);
    ok(G.bal(g) === 25 && g.hist.length === 2 && g.hist[1].amt === 10 && g.hist[1].undo === g.hist[0].id, 'C. Undo adds a line that puts it back (nothing erased)');
    await page.getByLabel("This sale's total, with tax ($)").fill('40');
    t = await txt();
    ok(/Collect \$15\.00 more/.test(t), 'C. a bigger sale: "Collect $15.00 more"');
    await shot('gift-2-use');
    // over $50 from the front desk: a manager's PIN first, nothing saved yet
    await page.evaluate(i => { const S = SSApp.state(), c0 = S.gift[S.site].cards.find(x => x.id === i); c0.hist.push({ id: 'gadd', at: new Date().toISOString(), day: '2026-12-31', amt: 75, by: 'Test', note: 'test top-up' }); SSApp.save(true); }, id);
    await go('#/gift/' + id, 'staff');
    await page.getByLabel("This sale's total, with tax ($)").fill('60');
    await page.getByRole('button', { name: 'Use $60.00' }).click();
    await page.waitForTimeout(300);
    ok(await page.locator('main .cl-offask').isVisible(), 'C. a use over $50 asks a manager\'s PIN');
    g = (await gift()).find(x => x.id === id);
    ok(G.bal(g) === 100, 'C. nothing used before the PIN');
    await shot('gift-3-pin');
    await go('#/gift/new', 'staff');
    const f = page.locator('main details.gcsell');
    await f.getByLabel('Amount ($)').fill('250');
    await f.getByRole('button', { name: 'Save the card' }).click();
    await page.waitForTimeout(300);
    ok((await page.locator('main .cl-offask').count()) === 1 && (await gift()).length === 1, 'C. a new card over $200 asks a manager\'s PIN first');
    const see = await page.evaluate(() => SSApp.viewOn('giftlist'));
    ok(!see, 'C. the whole list (#/giftlist) is not a front desk screen');
  });

  await step('D', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.usedin = S.usedin || {};
      const u = (S.usedin[S.site] = S.usedin[S.site] || {});
      u.visits = (u.visits || []).concat([
        { id: 'old1', at: '2026-12-01T15:00:00Z', day: '2026-12-01', by: 'Sam', taken: 4, brought: 4, deal: 'credit', lines: [], status: 'done', cost: { seller: 'Lee Sample', phone: '555-0101', credit: 30, cash: 0 } },
        { id: 'old2', at: '2026-11-01T15:00:00Z', day: '2026-11-01', by: 'Sam', taken: 2, brought: 2, deal: 'credit', lines: [], status: 'done', cost: { seller: 'Kit Demo', credit: 8, cash: 0, creditUsed: '2026-11-20', usedBy: 'Sam' } },
      ]);
      u.lines = u.lines || [];
      S.gift[S.site].cards.push({ id: 'gcold', no: 'SC-3003', kind: 'credit', who: 'Dale Sample', amt: 9, day: '2026-12-20', from: 'return', by: 'Sam', at: '2026-12-20T15:00:00Z', hist: [{ id: 'gn1', at: '2026-12-20T15:00:00Z', day: '2026-12-20', amt: 0, by: 'Sam', note: 'Name: Dale Sample' }] });
      SSApp.save(true);
    });
    await go('#/usedin/visits', 'manager');
    await go('#/usedin/visits', 'manager');
    const t = await txt();
    ok(/Store credit owed: \$30\.00/.test(t) && /Lee Sample: \$30\.00/.test(t) && !/waits on the owner's pick|They used it/.test(t), 'D. the visits page lists store credit from the real list');
    const g = (await gift()).filter(x => x.from === 'usedbuy');
    const a = g.find(x => x.link === 'old1'),
      b2 = g.find(x => x.link === 'old2');
    ok(g.length === 2 && a && G.bal(a) === 30 && b2 && G.bal(b2) === 0 && b2.hist[0].day === '2026-11-20', 'D. old owed entries joined once; "They used it" became a use line');
    const priv = await page.evaluate(() => { const S = SSApp.state(); return { gcc: ((S.custmem || {})[S.site] || {}).gcc || {}, pub: JSON.stringify(S.gift) }; });
    ok(priv.gcc['uv-old1'] && priv.gcc['uv-old1'].ph === '555-0101' && !/555-0101/.test(priv.pub), 'D. the phone is in the private area, never in the gift list');
    ok(priv.gcc['uv-old1'].n === 'Lee Sample' && priv.gcc.gcold && priv.gcc.gcold.n === 'Dale Sample', 'D. store credit names are in the private area (a name already written moved there)');
    const credNames = await page.evaluate(() => { const S = SSApp.state(), gc = ((S.custmem || {})[S.site] || {}).gcc || {}, pub = JSON.stringify(S.gift);
      return Object.values(gc).map(x => x.n).filter(Boolean).filter(n => pub.includes(n)).concat((S.gift[S.site].cards || []).filter(c => c.kind === 'credit' && c.who).map(c => c.who)); });
    ok(!credNames.length && !/Lee Sample|Kit Demo|Dale Sample/.test(priv.pub), 'D. no store credit name anywhere in S().gift ' + credNames.join(', '));
    await go('#/gift', 'staff');
    const q = page.locator('main .gclook input');
    await q.fill('Lee Sample');
    await page.getByRole('button', { name: 'Find' }).click();
    await page.waitForTimeout(200);
    ok(!/SC-\d{4}-/.test(await txt()), 'D. front desk: store credit is not found by name');
    const no = await page.evaluate(() => { const S = SSApp.state(); return S.gift[S.site].cards.find(c => c.link === 'old1').no; });
    await q.fill(no);
    await page.getByRole('button', { name: 'Find' }).click();
    await page.waitForTimeout(200);
    const ft = await txt();
    ok(new RegExp(no + ' · \\$30\\.00 Store credit').test(ft) && !/Lee Sample/.test(ft), 'D. front desk: by number, "Store credit", no name');
    await page.locator('main a.item', { hasText: no }).click();
    await page.waitForTimeout(400);
    ok(!/Lee Sample/.test(await txt()), 'D. front desk: the card page shows no store credit name');
    await go('#/gift/' + 'gcold', 'manager');
    ok(/Dale Sample/.test(await txt()) && !/Name: Dale/.test(await txt()), 'D. a manager sees the name; the history says "Name changed" only');
  });

  await step('E', async () => {
    await go('#/gift', 'staff');
    const made = await page.evaluate(() => {
      const box = SSApp.giftRefundBtn({ id: 'wtest1', amt: 12.5, how: 'credit', note: 'Torn cover' });
      document.querySelector('main .view').append(box);
      box.querySelector('button').click();
      const again = SSApp.giftRefundBtn({ id: 'wtest1', amt: 12.5, how: 'credit' });
      return { said: box.textContent, again: again.textContent };
    });
    const g = (await gift()).filter(x => x.link === 'wtest1');
    ok(g.length === 1 && g[0].kind === 'credit' && g[0].from === 'return' && g[0].amt === 12.5, 'E. "Make the store credit" makes one store credit entry');
    ok(/Store credit SC-\d{4}-\d{4}: \$12\.50/.test(made.said) && /Store credit SC-\d{4}-\d{4}/.test(made.again), 'E. a second look shows the one already made');
  });

  await step('G', async () => {
    await go('#/gift', 'staff');
    const back = await page.evaluate(() => {
      const S = SSApp.state(), card = S.gift[S.site].cards.find(c => c.link === 'wtest1');
      card.id = 'rt-wtest1';
      const said = SSApp.giftTakeBack({ id: 'wtest1' });
      return { said, left: SSGift.bal(card), again: SSApp.giftTakeBack({ id: 'wtest1' }) };
    });
    ok(back.left === 0 && /is \$0 now/.test(back.said) && back.again === '', 'G. a return taken back takes its store credit back too');
    await page.evaluate(() => {
      const S = SSApp.state(), at = new Date().toISOString();
      S.gift[S.site].cards.push({ id: 'gmark', no: 'GC-7777', kind: 'gift', amt: 300, day: '2026-12-31', from: 'sold', by: 'Sam', lg: 'Front desk', chk: 'ok', at, hist: [{ id: 'gm1', at, day: '2026-12-31', amt: -200, by: 'Sam' }, { id: 'gm2', at, day: '2026-12-31', amt: -120, by: 'Kit', chk: 'over' }] });
      SSApp.save(true);
    });
    await go('#/gift/gmark', 'staff');
    let t = await txt();
    ok(/More was used than this card had: \$20\.00 too much/.test(t) && !/Worth a look/.test(t), 'G. used twice: what to collect; the front desk sees no marks');
    await go('#/giftlist', 'manager');
    t = await txt();
    ok(/Worth a look \(2\)/.test(t) && /no manager's PIN was typed on that login/.test(t) && /from the login "Front desk"/.test(t), 'G. a manager sees what the database marked, and the login');
    await page.getByRole('button', { name: 'I looked at it' }).first().click();
    await page.waitForTimeout(300);
    ok(/Worth a look \(1\)/.test(await txt()), 'G. looked at: off the list');
    await page.evaluate(() => { const S = SSApp.state(); S.gift[S.site].cards = S.gift[S.site].cards.filter(c => c.id !== 'gmark'); SSApp.save(true); });
  });

  await step('F', async () => {
    await go('#/gift', 'manager');
    const f = page.locator('main details.gcpaper');
    await f.locator('summary').click();
    await f.getByLabel('Name on it').fill('Robin Example');
    await f.getByLabel('Amount left ($)').fill('15');
    await f.getByLabel('Date on the card').fill('2025-10-01');
    await f.getByRole('button', { name: 'Save the paper card' }).click();
    await page.waitForTimeout(400);
    const p = (await gift()).find(x => x.from === 'paper');
    ok(p && p.amt === 15 && p.day === '2025-10-01' && /^GC-\d{4}-\d{4}$/.test(p.no), 'F. paper card typed in with an app-made number');
    await go('#/giftlist', 'owner');
    const t = await txt();
    const all = await gift(),
      o = G.owed(all);
    ok(new RegExp('Owed on gift cards and store credit: \\$' + o.sum.toFixed(2).replace('.', '\\.') + ' \\(' + o.n + ' cards\\)').test(t), 'F. the owner sees what the store owes (' + (t.match(/Owed on[^)]*\)/) || [''])[0] + ')');
    ok(/money you owe customers, not income/.test(t), 'F. the why line');
    ok(/Not used in 12 months or more \(1\)/.test(t) && /Check with your accountant/.test(t), 'F. old unused cards, with "check with your accountant"');
    const order = await page.locator('main .gcowed a.item').allInnerTexts();
    ok(order.length >= 3 && /Robin Example/.test(order[0]), 'F. oldest first');
    await shot('gift-4-list');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
