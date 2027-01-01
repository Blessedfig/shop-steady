// Run: node tests/gift-p3-test.js [screenshot folder]
// fixp3 (bots p08 new owner, p06 front desk): gift cards in the books and the leftovers. Demo app, clock pinned to
// Thu Dec 31 2026, 11 AM:
//   A. rules: one day on the gift card list (sold at the counter, uses less their Undo; not paper, free or undone cards)
//   B. Today's sales: "Gift cards sold" and "Paid with gift card or store credit" start from the list; a $500 day with a
//      $25 card sold and $30.50 paid by cards: the card sale is out of "for the books" and the sales tax estimate, and
//      cash + card + gift cards matches the total (no "Check?" line); Money's month and Weekly read the same net
//   C. History: a use, its Undo and the same use again are three rows, each with its time and id
//   D. Give store credit (manager): books bought as a lot, "Price the books later", name and phone kept private
//   E. Return: after "Make the store credit" the register steps and Check my limit go, "Done. Give the customer the
//      number", one Undo (the return's own, which takes the credit back too); front desk gets no "Add their name"
//   F. Events: the sign-ups tile for an event a month away, the front desk Menu for any planned event; reminders have a
//      "Reminded ✓" tick per person, Copy all numbers (managers) and Copy all emails
//   G. small: owed split by kind, the back link goes where you came from, store credit use says "as store credit"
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
  const L = [
    { kind: 'gift', from: 'sold', day: '2026-12-31', amt: 25, hist: [] },
    { kind: 'gift', from: 'paper', day: '2026-12-31', amt: 40, hist: [] },
    { kind: 'gift', from: 'free', day: '2026-12-31', amt: 10, hist: [] },
    { kind: 'gift', from: 'sold', day: '2026-12-31', amt: 15, hist: [{ id: 'v', day: '2026-12-31', amt: -15, void: true }] },
    { kind: 'gift', from: 'sold', day: '2026-12-30', amt: 50, hist: [{ id: 'u1', day: '2026-12-31', amt: -20 }] },
    {
      kind: 'credit',
      from: 'usedbuy',
      day: '2026-12-01',
      amt: 30,
      hist: [
        { id: 'u2', day: '2026-12-31', amt: -10.5 },
        { id: 'u3', day: '2026-12-31', amt: 10.5, undo: 'u2' },
        { id: 'u4', day: '2026-12-31', amt: -10.5 },
        { id: 'f1', day: '2026-12-31', amt: -2, fix: true },
        { id: 'u5', day: '2026-12-30', amt: -5 },
      ],
    },
  ];
  const a = G.dayAct(L, '2026-12-31');
  ok(a.sold === 25, 'A. sold that day: only the card sold at the counter, not paper, free or undone (' + a.sold + ')');
  ok(a.used === 30.5, 'A. paid with cards that day: uses less their Undo, no balance fixes, no other days (' + a.used + ')');
  const ob = G.owedBy([{ kind: 'gift', amt: 20, hist: [] }, { kind: 'credit', amt: 7.5, hist: [] }, { kind: 'credit', amt: 3, hist: [{ amt: -3 }] }]);
  ok(ob.gift.sum === 20 && ob.credit.sum === 7.5 && ob.credit.n === 1, 'A. owed split by kind ' + JSON.stringify(ob));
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
    if (S.cashflow && S.cashflow[S.site]) delete S.cashflow[S.site].days;
    SSApp.save(true);
  });
  const D = '2026-12-31';

  // ---------- B. Today's sales ----------
  await step('B', async () => {
    // the day's list: a $25 card sold, a paper card typed in (not a sale), and $30.50 paid with store credit
    await page.evaluate(d => {
      const S = SSApp.state();
      S.gift = S.gift || {};
      S.gift[S.site] = {
        set: {},
        cards: [
          { id: 'gcs1', no: 'GC-2001', kind: 'gift', amt: 25, day: d, from: 'sold', by: 'Sam', at: d + 'T15:00:00Z', hist: [] },
          { id: 'gcp1', no: 'GC-2002', kind: 'gift', amt: 40, day: d, from: 'paper', by: 'Sam', at: d + 'T15:00:00Z', hist: [] },
          { id: 'scu1', no: 'SC-2003', kind: 'credit', amt: 50, day: '2026-12-01', from: 'usedbuy', by: 'Sam', at: '2026-12-01T15:00:00Z', hist: [{ id: 'gu1', at: d + 'T16:00:00Z', day: d, amt: -30.5, by: 'Sam' }] },
        ],
      };
      SSApp.save(true);
    }, D);
    await go('#/sales/' + D, 'owner');
    const box = k => page.locator('main form input[name=' + k + ']');
    ok((await box('gcSold').inputValue()) === '25' && (await box('gcPaid').inputValue()) === '30.5', 'B. the gift card boxes start from the list: $25 sold, $30.50 paid (paper card left out)');
    ok(/Gift cards sold, not income/.test(await txt()) && /Paid with gift card or store credit/.test(await txt()), 'B. both lines are on the form');
    ok(/Gift card list for .*\$25\.00 sold, \$30\.50 paid with cards \(in the boxes above\)/.test(await txt()), 'B. the list line says where the numbers came from');
    await box('total').fill('500');
    await box('cash').fill('300');
    await box('card').fill('169.50');
    await page.waitForTimeout(300);
    ok(!(await page.locator('main .ccoff').isVisible()), 'B. cash + card + gift cards = the total: no "Check?" line');
    const pct = await page.evaluate(() => +SSApp.salesTax() || 0);
    ok(pct > 0, 'B. the demo store has a sales tax rate (' + pct + '%)');
    const tax = Math.round(((475 * pct) / (100 + pct)) * 100) / 100,
      want = Math.round((500 - 25 - tax) * 100) / 100;
    ok(new RegExp('leaving out \\$25\\.00 of gift cards sold').test(await txt()), 'B. the tax estimate says it leaves the card sale out');
    await shot('gift-p3-1-sales');
    await page.locator('main form button[type=submit]').click();
    await page.waitForTimeout(600);
    const e = await page.evaluate(d => { const S = SSApp.state(); return S.cashflow[S.site].days[d]; }, D);
    ok(e && e.gcSold === 25 && e.gcPaid === 30.5 && e.tax === tax, 'B. saved: gift cards sold 25, paid 30.50, tax ' + tax + ' on $475 (' + JSON.stringify(e) + ')');
    const n = await page.evaluate(d => SSApp.daySales.typed(d, SSApp.addDays(d, 1), SSApp.state().site)[0].net, D);
    ok(n === want, 'B. for the books: $' + want + ' (was $473.93 with the card sale in it): ' + n);
    const mo = await page.evaluate(d => SSApp.daySales.typed('2026-12-01', '2027-01-01', SSApp.state().site).reduce((a, x) => a + x.net, 0), D);
    ok(Math.abs(mo - want) < 0.005, 'B. the month total reads the same net (' + mo + ')');
    const mx = await page.evaluate(d => SSApp.daySales.mix(null, '2026-12-27', '2027-01-03'), D);
    ok(mx && mx.net === want && mx.typedGc === 30.5 && mx.cc.gcSold === 25, 'B. Weekly (mix) has the same net and the gift cards');
    // a saved day: the boxes show what was saved, the list line stays
    await go('#/sales/' + D, 'owner');
    ok((await box('gcSold').inputValue()) === '25' && /gift cards sold \$25\.00/.test(await txt()), 'B. the saved day shows its gift card numbers');
    // more than the total is refused
    await box('gcSold').fill('600');
    await page.locator('main form button[type=submit]').click();
    await page.waitForTimeout(300);
    ok(/Gift cards sold are more than the total/.test(flat(await page.locator('#toasttray').innerText())), 'B. gift cards sold over the total: refused with a reason');
  });

  // ---------- C. History ----------
  await step('C', async () => {
    await go('#/gift/scu1', 'manager');
    const tot = page.getByLabel("This sale's total, with tax ($)");
    await tot.fill('5');
    await page.getByRole('button', { name: 'Use $5.00' }).click();
    await page.waitForTimeout(400);
    ok(/take \$5\.00 off as a custom discount or a payment named "Store credit SC-/.test(await txt()) && !/gift card payment/.test(await txt()), 'G. store credit use says "take $5.00 off … named Store credit SC-…" (fixp4)');
    await page.locator('main .gcdone .gcundo').click(); // fixp5: Undo sits in the green box, not a toast
    await page.locator('main .gcdone .gcundoyes').click(); // fixp6: it asks first
    await page.waitForTimeout(400);
    await page.getByLabel("This sale's total, with tax ($)").fill('5');
    await page.getByRole('button', { name: 'Use $5.00' }).click();
    await page.waitForTimeout(400);
    await page.reload();
    await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 60000 });
    await go('#/gift/scu1', 'manager');
    const c1 = (await gift()).find(x => x.id === 'scu1');
    ok(c1.hist.length === 4 && G.bal(c1) === 14.5, 'C. the list: use 30.50, use 5, Undo, use 5 again: $14.50 left');
    const rows = await page.locator('main .gchistlist li').evaluateAll(l => l.map(x => ({ id: x.dataset.id, t: x.textContent })));
    ok(rows.length === 5 && new Set(rows.map(r => r.id)).size === 5, 'C. History: every line a row, each with its own id (' + rows.length + ' rows)');
    ok((await page.locator('main ol.gchistlist').count()) === 1, 'C. the rows are numbered (a numbered list), so two same uses never read as one');
    ok(rows.filter(r => /−\$5\.00/.test(r.t)).length === 2 && rows.every((r, i) => !i || /\d:\d\d [AP]M/.test(r.t)), 'C. both $5 uses are there, each with its time');
  });

  // ---------- D. Give store credit ----------
  await step('D', async () => {
    await go('#/gift', 'staff');
    ok(!(await page.locator('main details.gccredit').count()), 'D. front desk: no Give store credit');
    await go('#/gift', 'manager');
    const f = page.locator('main details.gccredit');
    await f.locator('summary').click();
    await f.getByLabel('Amount ($)').fill('30');
    await f.getByLabel('Why').selectOption('lot');
    await f.getByLabel('Note').fill('Box of paperbacks');
    await f.getByLabel('Name (optional)').fill('Lee Sample');
    await f.getByLabel('Phone (managers and the owner only)').fill('555-0142');
    await f.getByRole('button', { name: 'Give store credit' }).click();
    await page.waitForTimeout(400);
    const t = await txt();
    const c1 = (await gift()).find(x => x.from === 'lot');
    ok(c1 && c1.kind === 'credit' && c1.amt === 30 && /^SC-\d{4}-\d{4}$/.test(c1.no) && !c1.who, 'D. store credit made: $30, books bought as a lot, no name in the shared list');
    ok(new RegExp('Give them the number ' + (c1 || {}).no).test(t) && /Price the books later ›/.test(t), 'D. says the number to give, with "Price the books later ›"');
    const priv = await page.evaluate(id => { const S = SSApp.state(); return { p: (((S.custmem || {})[S.site] || {}).gcc || {})[id], pub: JSON.stringify(S.gift) }; }, c1 && c1.id);
    ok(priv.p && priv.p.n === 'Lee Sample' && priv.p.ph === '555-0142' && !/Lee Sample|555-0142/.test(priv.pub), 'D. name and phone in the private area only');
    await f.getByLabel('Why').selectOption('other');
    await f.getByLabel('Amount ($)').fill('5');
    await f.getByRole('button', { name: 'Give store credit' }).click();
    await page.waitForTimeout(300);
    ok(/Say why in the note/.test(flat(await page.locator('#toasttray').innerText())) && !(await gift()).some(x => x.from === 'other'), 'D. "Other" needs a reason first');
    await shot('gift-p3-2-credit');
    await go('#/gift/' + c1.id, 'manager');
    ok(/Price the books later/.test(await txt()) && /Books bought as a lot/.test(await txt()), 'D. the card page: from a lot, with the pricing link');
  });

  // ---------- E. Return: make the store credit ----------
  const seg = q => page.locator('main .seg[aria-label="' + q + '"] button');
  const pick = async (q, a) => {
    await seg(q).filter({ hasText: a }).first().click();
    await page.waitForTimeout(150);
  };
  await step('E', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.handbook = S.handbook || {};
      (S.handbook[S.site] = S.handbook[S.site] || {}).awayLog = [];
      Object.keys(localStorage).filter(k => k.startsWith('ss-ret')).forEach(k => localStorage.removeItem(k));
      SSApp.save(true);
    });
    await go('#/away/refund', 'staff');
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Looks read');
    await pick('When did they buy it?', 'Longer ago');
    await pick('Proof they bought it here?', 'No receipt');
    await page.locator('main input[aria-label="Amount in dollars"]').fill('10');
    await page.locator('main button', { hasText: /^Check my limit$/ }).click();
    await page.waitForTimeout(500);
    const mk = page.locator('main button', { hasText: /^Make the store credit/ });
    ok((await mk.count()) === 1, 'E. "Make the store credit" after a yes');
    ok(/Now in /.test(await page.locator('main .awayres').innerText()), 'E. before: the register steps are there');
    await mk.click();
    await page.waitForTimeout(500);
    const res = flat(await page.locator('main .awayres').innerText());
    const cr = (await gift()).find(x => x.from === 'return');
    ok(cr && new RegExp('Done\\. Store credit ' + cr.no + ': .*Give them the number ' + cr.no + ' \\(on their receipt or a slip\\)').test(res), 'E. "Done. Give the customer the number ' + (cr || {}).no + '"');
    ok(!/Now in |Give them a gift card/.test(res), 'E. the register steps are gone (' + res.slice(0, 160) + ')');
    ok(!(await page.locator('main .chkbtn').isVisible()), 'E. Check my limit is hidden');
    ok(!/Add their name/.test(res), 'E. front desk: no "Add their name" (no name box there)');
    // fixp17 (p39): once the credit is made, its Undo is only under What you asked or decided today (it asks first)
    const undos = (await page.locator('main .awayres button', { hasText: /Undo/ }).count()) * 10 + (await page.locator('main section[aria-label="What you asked or decided today"] button', { hasText: /Undo/ }).count()) + (await page.locator('#toasttray .toast', { hasText: cr ? cr.no : '$$$' }).locator('button', { hasText: 'Undo' }).count()); // an earlier step's toast may still sit in the tray
    ok(undos === 1, 'E. one Undo (' + undos + ')');
    await shot('gift-p3-3-return');
    // after a redraw it stays the same
    await page.evaluate(() => SSApp.route());
    await page.waitForTimeout(500);
    const res2 = flat(await page.locator('main .awayres').innerText());
    ok(/Done\. Store credit/.test(res2) && !/Now in /.test(res2) && !(await page.locator('main .chkbtn').isVisible()), 'E. after a redraw: still done, no register steps, no Check');
    await page.locator('main section[aria-label="What you asked or decided today"] button', { hasText: /Undo/ }).click();
    await page.locator('main .undoask .undoyes').click();
    await page.waitForTimeout(400);
    const cr2 = (await gift()).find(x => x.id === cr.id);
    ok(G.bal(cr2) === 0 && /taken back/i.test(await txt()), 'E. the return\'s Undo takes the store credit back too ($0, kept in the history)');
    // a manager gets "Add their name", which opens the name box, and the back link returns to the return
    await page.evaluate(() => { const S = SSApp.state(); S.handbook[S.site].awayLog = []; Object.keys(localStorage).filter(k => k.startsWith('ss-ret')).forEach(k => localStorage.removeItem(k)); SSApp.save(true); });
    await go('#/away/refund', 'manager');
    await pick('Did they buy it here?', 'Yes');
    await pick('How is it?', 'Looks read');
    await pick('When did they buy it?', 'Longer ago');
    await pick('Proof they bought it here?', 'No receipt');
    await page.locator('main input[aria-label="Amount in dollars"]').fill('8');
    await page.locator('main button', { hasText: /^Check my limit$/ }).click();
    await page.waitForTimeout(500);
    await page.locator('main button', { hasText: /^Make the store credit/ }).click();
    await page.waitForTimeout(400);
    await page.locator('main .gcmade a', { hasText: 'Add their name' }).click();
    await page.waitForTimeout(700);
    ok(await page.locator('main details.gcmgr').evaluate(x => x.open), 'E. manager: "Add their name ›" opens the name box');
    ok((await page.locator('main a', { hasText: '← Back to the return' }).count()) === 1, 'G. the back link goes to the return it came from');
  });

  // ---------- F. Events ----------
  await step('F', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.events = (S.events || []).filter(x => x.site !== S.site || !x.plan);
      S.events.push({ id: 'evf1', site: S.site, plan: true, date: '2027-01-28', start: '18:30', title: 'Book club night', signups: [{ id: 'su1', n: 'Pat Example', qty: 1 }, { id: 'su2', n: 'Kim Test', qty: 1 }, { id: 'su3', n: 'Jo Sample', qty: 1, remAt: '2026-12-30T15:00:00Z' }] });
      S.custmem = S.custmem || {};
      const m = (S.custmem[S.site] = S.custmem[S.site] || {});
      m.evc = Object.assign(m.evc || {}, { su1: { ph: '555-0101', em: 'pat@example.com' }, su2: { ph: '555-0102' }, su3: { em: 'jo@example.com' } });
      SSApp.save(true);
    });
    await go('#/home', 'staff');
    ok((await page.locator('main a[href="#/signups"]').count()) >= 1, 'F. front desk Home: the sign-ups tile for an event 4 weeks away');
    ok((await page.locator('#menuLinks a[href="#/signups"]').count()) === 1, 'F. front desk Menu: Event sign-ups');
    await page.evaluate(() => { const S = SSApp.state(); S.events.find(x => x.id === 'evf1').date = '2027-04-15'; SSApp.save(true); });
    await go('#/home', 'staff');
    ok(!(await page.locator('main a[href="#/signups"]').count()) && (await page.locator('#menuLinks a[href="#/signups"]').count()) === 1, 'F. an event over 60 days away: no tile, still in the Menu');
    await page.evaluate(() => { const S = SSApp.state(); S.events.find(x => x.id === 'evf1').date = '2027-01-28'; SSApp.save(true); });
    await go('#/events/evf1', 'manager');
    const rc = page.locator('main details.evremind');
    await rc.locator('summary').click();
    const ticks = rc.locator('label.evreminded input');
    ok((await ticks.count()) === 3 && (await ticks.nth(2).isChecked()) && !(await ticks.nth(0).isChecked()), 'F. a "Reminded ✓" tick per person; one already reminded is ticked');
    ok(await ticks.nth(0).isVisible(), 'F. the tick is visible');
    await ticks.nth(0).check();
    await page.waitForTimeout(200);
    const rem = await page.evaluate(() => !!SSApp.state().events.find(x => x.id === 'evf1').signups[0].remAt);
    ok(rem, 'F. ticking by hand is kept with the sign-up');
    ok((await rc.locator('button', { hasText: 'Copy all numbers (2)' }).count()) === 1 && (await rc.locator('button', { hasText: 'Copy all emails (2)' }).count()) === 1, 'F. manager: Copy all numbers (2) and Copy all emails (2)');
    await shot('gift-p3-4-remind');
    // someone who runs the event but isn't a manager: emails only
    await page.evaluate(() => { const S = SSApp.state(); S.events.find(x => x.id === 'evf1').runs = SSApp.me(); SSApp.save(true); });
    await go('#/events/evf1', 'lead');
    const rc2 = page.locator('main details.evremind');
    if (await rc2.count()) ok(!(await rc2.locator('button', { hasText: /Copy all numbers/ }).count()), 'F. not a manager: no Copy all numbers');
  });

  // ---------- G. owed split ----------
  await step('G', async () => {
    await go('#/giftlist', 'owner');
    const all = await gift(),
      ob = G.owedBy(all);
    ok(new RegExp('Gift cards \\$' + ob.gift.sum.toFixed(2) + ' · Store credit \\$' + ob.credit.sum.toFixed(2)).test(await txt()), 'G. owed split: Gift cards $' + ob.gift.sum + ' · Store credit $' + ob.credit.sum);
    await page.locator('main .gcowed a.item').first().click();
    await page.waitForTimeout(500);
    ok((await page.locator('main a', { hasText: '← Every card and store credit' }).count()) === 1, 'G. from the list, the back link goes to the list');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
