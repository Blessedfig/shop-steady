// Run: node tests/ask-p10-test.js [screenshot folder]
// fixp10-ask (bots p22, p24: Ask the app gave confident wrong answers to money questions). Demo app on a phone (390
// wide), store time America/Chicago, clock pinned to Sat Jan 2 2027, 10 AM there. A store that types its daily totals
// (another register), with December and November typed in, expenses, gift cards and store credit:
//   A. "How much did we sell in December?", "December sales", "sales last month": Money's own December figures
//      (A.daySales.month, the same sum Money shows under Last month), never a store rule
//   B. Month names: "used books in December" answers December; "November sales" answers November; refunds by month
//   C. "What do gift cards owe", "store credit sitting unused": the owed total split gift/credit + 1 year / 3 years
//   D. "Store credit given in December": count and total, returns part, link to Gift cards
//   E. "Which used books sold last month": one plain line that the app can't know, and where to look
//   F. Routing table: 18 money phrasings never fall to a store rule or "Not sure"
//   G. Staff get no money numbers (the how-to or "Ask a manager")
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const done = () => {
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
};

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
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', timezoneId: 'America/Chicago', hasTouch: true });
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
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-02T16:00:00Z') }); // Sat Jan 2, 10 AM in Chicago
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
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
    await page.waitForTimeout(700);
  };
  const ask = (tier, q) =>
    page.evaluate(
      async ([t, q]) => {
        SSApp.state().tier = t;
        const r = await SSJune.answer(q);
        return { t: r.t || '', acts: (r.acts || []).map(a => (typeof a[1] === 'string' ? a[1] : a[1] && a[1].href) || '') };
      },
      [tier, q],
    );
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales && SSApp.giftOwedNow, null, { timeout: 20000 });
  await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site,
      at = (d, t) => new Date(d + 'T' + t + ':00-06:00').toISOString();
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    S.tier = 'owner';
    // another register: the days are typed, so Money's month is these days only
    S.register = S.register || {};
    S.register.sites = S.register.sites || {};
    const rs = (S.register.sites[site] = S.register.sites[site] || {});
    rs.set = Object.assign(rs.set || {}, { kind: 'other' });
    rs.sales = [];
    rs.days = {};
    S.setup = S.setup || {};
    S.setup[site] = Object.assign(S.setup[site] || {}, { pos: 'none' });
    S.cashflow = S.cashflow || {};
    const cf = (S.cashflow[site] = S.cashflow[site] || {});
    cf.days = {};
    for (let d = 1; d <= 31; d++) {
      const k = '2026-12-' + String(d).padStart(2, '0');
      cf.days[k] = { total: 1000 + d * 10, tax: 50, refunds: d === 27 ? 40 : 0 };
    }
    for (let d = 1; d <= 30; d++) cf.days['2026-11-' + String(d).padStart(2, '0')] = { total: 500, tax: 25 };
    cf.days['2027-01-01'] = { total: 300, tax: 15 };
    S.exp = (S.exp || []).filter(x => !/^2026-1[12]/.test(String(x.date || ''))).concat([
      { id: 'd1', site, date: '2026-12-01', cat: 'Rent or mortgage', amt: 1800, payee: 'Landlord', status: 'ok' },
      { id: 'd2', site, date: '2026-12-10', cat: 'Inventory purchases', amt: 9000, payee: 'Book supplier', status: 'ok' },
      { id: 'd3', site, date: '2026-11-05', cat: 'Supplies', amt: 200, payee: 'Bags', status: 'ok' },
    ]);
    S.gift = S.gift || {};
    const g = (S.gift[site] = S.gift[site] || {});
    g.cards = [
      { id: 'gA', no: 'GC-1001', kind: 'gift', amt: 50, day: '2026-12-20', from: 'sold', by: 'Casey Test', at: at('2026-12-20', '12:00'), hist: [] },
      { id: 'gB', no: 'GC-1002', kind: 'gift', amt: 25, day: '2023-01-10', from: 'sold', by: 'Casey Test', at: at('2023-01-10', '12:00'), hist: [] },
      { id: 'sA', no: 'SC-2001', kind: 'credit', amt: 30, day: '2026-12-27', from: 'return', who: 'Pat Buyer', by: 'Casey Test', at: at('2026-12-27', '12:00'), hist: [] },
      { id: 'sB', no: 'SC-2002', kind: 'credit', amt: 12.5, day: '2026-12-15', from: 'usedbuy', who: 'Lee Seller', by: 'Casey Test', at: at('2026-12-15', '12:00'), hist: [{ id: 'h1', amt: -2.5, day: '2026-12-20', by: 'Casey Test', at: at('2026-12-20', '12:00') }] },
      { id: 'sC', no: 'SC-2003', kind: 'credit', amt: 20, day: '2026-12-28', from: 'return', who: 'Kim Buyer', by: 'Casey Test', at: at('2026-12-28', '12:00'), hist: [{ id: 'h2', amt: -20, day: '2026-12-28', void: true, by: 'Casey Test', at: at('2026-12-28', '13:00') }] },
      { id: 'sD', no: 'SC-2004', kind: 'credit', amt: 15, day: '2025-11-02', from: 'return', who: 'Old Buyer', by: 'Casey Test', at: at('2025-11-02', '12:00'), hist: [] },
    ];
    S.usedin = S.usedin || {};
    const u = (S.usedin[site] = S.usedin[site] || {});
    u.visits = [
      { id: 'v1', at: at('2026-12-15', '14:00'), day: '2026-12-15', by: 'Riley Test', taken: 4, brought: 6, deal: 'cash', status: 'done', lines: [], cost: { seller: 'Lee Seller', cash: 18, credit: 0, from: 'drawer' }, exp: 'x' },
    ];
    u.lines = u.lines || [];
    SSApp.save(true);
  });

  // ---------- A. December's sales, from Money ----------
  let dec = null;
  await step('A', async () => {
    dec = await page.evaluate(() => SSApp.daySales.month('2026-12'));
    ok(dec && dec.src === 'typed' && dec.from === '2026-12-01' && dec.end === '2026-12-31', 'A. A.daySales.month counts December 1-31 (' + (dec && dec.from + '..' + dec.end) + ')');
    const m = s => '$' + Number(s).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    // Money > Last month shows the same three figures
    await page.evaluate(() => SSApp.daySales.showLast());
    await go('#/money', 'owner');
    await page.waitForFunction(() => /Sales in/.test((document.querySelector('main .thismonth') || {}).innerText || ''), null, { timeout: 8000 });
    const card = flat(await page.locator('main .thismonth').first().innerText());
    ok(card.includes(m(dec.sales)) && card.includes(m(dec.spent + dec.pay)) && card.includes(m(Math.abs(dec.left))), 'A. Money > Last month shows the same figures (' + m(dec.sales) + ', ' + m(dec.spent + dec.pay) + ', ' + m(dec.left) + ')');
    for (const q of ['How much did we sell in December?', 'December sales', 'sales last month']) {
      const r = await ask('owner', q);
      ok(r.t.includes('December 2026') && r.t.includes('Sales in ' + m(dec.sales)) && r.t.includes('Spent ' + m(dec.spent + dec.pay)) && r.t.includes(m(Math.abs(dec.left))) && r.acts.includes('#/money'), 'A. "' + q + '" → ' + flat(r.t).slice(0, 110));
    }
    const r = await ask('owner', 'December sales');
    ok(/Refunds and returns: \$40\.00/.test(r.t), 'A. the month answer names December\'s refunds');
  });

  // ---------- B. month names ----------
  await step('B', async () => {
    const r = await ask('owner', 'What did we spend buying used books in December?');
    ok(/Used books bought in December 2026: \$18\.00 cash/.test(r.t), 'B. used books in December answers December (' + flat(r.t).slice(0, 80) + ')');
    const r2 = await ask('owner', 'how much did we spend on used books this month');
    ok(/No used-book buys recorded in January yet/.test(r2.t), 'B. this month is January (' + flat(r2.t).slice(0, 80) + ')');
    const nov = await page.evaluate(() => SSApp.daySales.month('2026-11'));
    const r3 = await ask('owner', 'November sales');
    ok(nov && nov.sales > 0 && r3.t.includes('November 2026') && r3.t.includes('$' + nov.sales.toLocaleString('en-US', { minimumFractionDigits: 2 })) && r3.acts.includes('#/books'), 'B. "November sales" answers November (' + flat(r3.t).slice(0, 90) + ')');
    const r4 = await ask('owner', 'refunds in December');
    ok(/^↩️ December 2026: Refunds and returns: \$40\.00/.test(r4.t), 'B. refunds in December (' + flat(r4.t) + ')');
    const r5 = await ask('owner', 'how much did we sell this month');
    ok(/January so far/.test(r5.t) && /Sales in \$285\.00/.test(r5.t), 'B. this month = January so far (' + flat(r5.t).slice(0, 80) + ')');
    const r6 = await ask('owner', 'may I take a break');
    ok(!/May 2026/.test(r6.t), 'B. "may I" is not the month of May');
  });

  // ---------- C. gift cards owed ----------
  await step('C', async () => {
    const g = await page.evaluate(() => SSApp.giftOwedNow());
    await go('#/giftlist', 'owner');
    const h2 = flat(await page.locator('main .gcowed h2').innerText());
    for (const q of ['What do gift cards owe?', 'how much store credit is sitting unused', 'gift cards owed', 'How much do we owe on gift cards?']) {
      const r = await ask('owner', q);
      ok(r.t.includes('Owed on gift cards and store credit: $' + g.sum.toFixed(2) + ' (' + g.n + ' cards)') && /Gift cards \$75\.00 · Store credit \$55\.00/.test(r.t) && /Unused 1 year or more: \$40\.00 \(2\) · 3 years or more: \$25\.00 \(1\)/.test(r.t) && r.acts.includes('#/giftlist'), 'C. "' + q + '" → ' + flat(r.t).slice(0, 100));
    }
    ok(h2 === 'Owed on gift cards and store credit: $' + g.sum.toFixed(2) + ' (' + g.n + ' cards)', 'C. the same total as the Gift cards list (' + h2 + ')');
    const one = await ask('owner', 'how much is left on this gift card');
    ok(!/Owed on gift cards and store credit/.test(one.t), 'C. one customer\'s card is not the store total');
  });

  // ---------- D. store credit given in a month ----------
  await step('D', async () => {
    const r = await ask('owner', 'How much store credit did we give for returns in December?');
    ok(/Store credit given in December 2026: \$42\.50 \(2 credits\), \$30\.00 of it for returns \(1\)/.test(r.t) && r.acts.includes('#/giftlist'), 'D. store credit given in December, taken-back left out (' + flat(r.t).slice(0, 110) + ')');
    const r2 = await ask('owner', 'store credit given in December');
    ok(/\$42\.50/.test(r2.t), 'D. "store credit given in December"');
  });

  // ---------- E. which used books sold ----------
  await step('E', async () => {
    const r = await ask('owner', 'Which used books sold last month?');
    ok(/can't see which used books sold/.test(r.t) && r.t.split('\n').length <= 3 && r.acts.includes('#/usedin/visits'), 'E. plain "can\'t know" line (' + flat(r.t) + ')');
    const r2 = await ask('staff', 'Someone wants to sell us used books');
    ok(!/can't see which used books sold/.test(r2.t), 'E. selling books to us is not this answer');
  });

  // ---------- F. routing table ----------
  await step('F', async () => {
    const T = [
      ['How much did we sell in December?', /Sales in \$/],
      ['December sales', /Sales in \$/],
      ['sales last month', /Sales in \$/],
      ['what were our sales in Dec', /Sales in \$/],
      ['how much did we make last month', /Sales in \$/],
      ['December profit', /Left|Short/],
      ['what did we spend in December', /Spent \$/],
      ['how much did we refund in December', /Refunds and returns/],
      ['returns last month', /Refunds and returns/],
      ['What did we spend buying used books in December?', /Used books bought in December/],
      ['used books bought last month', /Used books bought in December/],
      ['What do gift cards owe?', /Owed on gift cards/],
      ['how much store credit is sitting unused', /Owed on gift cards/],
      ['gift card liability', /Owed on gift cards/],
      ['outstanding store credit', /Owed on gift cards/],
      ['How much store credit did we give for returns in December?', /Store credit given in December/],
      ['store credit issued last month', /Store credit given in December/],
      ['Which used books sold last month?', /can't see which used books sold/],
      ['sales in November 2026', /November 2026/],
    ];
    let bad = [];
    for (const [q, re] of T) {
      const r = await ask('owner', q);
      if (!re.test(r.t) || /Not sure|Open the full answer|\bstarter\b/i.test(r.t)) bad.push(q + ' → ' + flat(r.t).slice(0, 60));
    }
    ok(!bad.length, 'F. ' + T.length + ' money phrasings get their number' + (bad.length ? ': ' + bad.join(' | ') : ''));
    // the same for a manager (Money is theirs too)
    const mg = await ask('manager', 'December sales');
    ok(/Sales in \$/.test(mg.t), 'F. a manager gets the month too');
    // questions that are not money questions still go elsewhere
    const rt = await ask('owner', 'December sales tax');
    ok(!/Sales in \$/.test(rt.t), 'F. "December sales tax" is the sales tax answer, not sales');
  });

  // ---------- G. staff ----------
  await step('G', async () => {
    const money = /\$\d/;
    for (const q of ['How much did we sell in December?', 'What do gift cards owe?', 'store credit given in December', 'what did we spend buying used books in December']) {
      const r = await ask('staff', q);
      ok(!money.test(r.t), 'G. staff get no number: "' + q + '" → ' + flat(r.t).slice(0, 70));
    }
    const r = await ask('staff', 'What do gift cards owe?');
    ok(/Look up a card/.test(r.t), 'G. staff get the how-to for one card');
  });

  await page.evaluate(() => {
    SSApp.state().tier = 'owner';
  });
  await step('shot', async () => {
    await go('#/home', 'owner');
    await page.evaluate(() => SSJune.openSheet('How much did we sell in December?'));
    await page.waitForTimeout(1200);
    await shot('ask-p10-sheet');
  });
  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  done();
})();
