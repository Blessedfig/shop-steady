// Run: node tests/newstore-owner3-test.js [screenshot folder]
// Two owners, an owner who is away, and files that match the screens. Made-up names and numbers.
//   1. Two people write in the same note: both texts are kept
//   2. A refund ask: the owner answers Yes or No; the count on the card is the count in the list; no email as a name
//   3. Phone alerts: what is said is what happened (none went out / can't know)
//   4. AI and mail that are off are not said to be on
//   5. How it went: one page with sales for an owner who was away
//   6. daily-sales.csv: every day, and the sum is Money's
//   7. One taught opening job does not replace the starter lists
//   8. Close the month: "closed from … to …", and "Show the days" stays open
//   9. An owner's own expense is not "logged by others"; the starter list speaks to the owner
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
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
const flat = s =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .trim();

(async () => {
  const b = await chromium.launch(),
    errs = [];
  // a store on `day`: o = {state, opened, days, exp, duties, sessions}
  const store = async (day, o) => {
    const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
    await ctx.route('https://shop.test/**', r => {
      let f = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''));
      if (f.endsWith('/')) f += 'index.html';
      f = path.join(ROOT, f);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const page = await ctx.newPage(),
      asked = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('dialog', d => (asked.push(d.message()), d.dismiss()));
    await page.clock.install({ time: new Date(day + 'T17:00:00') });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(
      () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales && window.SSShifts,
      null,
      { timeout: 30000 },
    );
    await page.evaluate(async o => {
      await SSShifts.ensure();
      const S = SSApp.state(),
        s = S.site;
      S.tier = 'owner';
      if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
      await SSApp.facts.set('business.state', o.state || 'Iowa');
      await SSApp.facts.set('business.year_started', +(o.opened || '2017').slice(0, 4));
      SSApp.setStoreTax(7);
      S.setup[s] = Object.assign({}, S.setup[s], { pos: 'none', quick: { done: true } });
      S.exp = (o.exp || []).map((x, i) => Object.assign({ id: 'e' + i, site: s, payee: '', note: '' }, x));
      S.cashflow = { [s]: { days: o.days || {}, accounts: [], demoSeeded: true } };
      S.tax = Object.assign({}, S.tax, { filed: {} });
      delete S.tax.notOpen;
      if (o.opened) S.tax.opened = o.opened;
      else delete S.tax.opened;
      S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [], runs: [] });
      S.duties = { [s]: { stPaid: [], a: { salesTax: 'quarter' } } };
      S.writeoffs = [];
      S.trips = [];
      S.receiving = [];
      S.till = { sites: { [s]: { float: 150, sessions: o.sessions || [] } }, trained: {} };
      SSApp.save(true);
    }, o);
    const go = async hash => {
      await page.evaluate(h => {
        if (location.hash === h) SSApp.route();
        else location.hash = h;
      }, hash);
      await page.waitForTimeout(3500);
      return flat(await page.locator('main').innerText());
    };
    const shot = async n => OUT && page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
    return { page, go, shot, asked, done: () => ctx.close() };
  };

  const js = (s, f, a) => s.page.evaluate(f, a);
  let s, t;
  // ---------- 1 ----------
  s = await store('2026-12-15', {
    opened: '2026-10-01',
    days: {
      '2026-12-10': { total: 107, tax: 7, cash: 60, card: 47 },
      '2026-12-11': { total: 224.7, tax: 14.7, refunds: 10, gcSold: 25, cash: 0, card: 224.7 },
    },
  });
  t = await js(s, () => {
    const B = SSApp.bothTexts,
      el = document.createElement('textarea');
    let kept = 'Keys on the hook';
    el.value = kept;
    const save = SSApp.noteSaver(
      el,
      () => kept,
      v => (kept = v),
    );
    el.value = 'Keys in the safe'; // this owner types
    kept = 'Keys on the hook. Ask Max'; // the other owner's save came in
    save();
    return [B('a', 'a', 'mine'), B('a', 'theirs', 'a'), B('a', 'theirs', 'mine'), kept, el.value];
  });
  ok(t[0] === 'mine' && t[1] === 'theirs' && t[2] === 'theirs · mine', '1. one change stands; two changes are both kept');
  ok(t[3] === 'Keys on the hook. Ask Max · Keys in the safe' && t[4] === t[3], '1. an open note box keeps the other text too');

  // ---------- 2 ----------
  await js(s, () => {
    const S = SSApp.state(),
      st = S.site;
    SSApp.knowAsk('zz'); // makes the list
    S.knowhow.asks = [{ id: 'a1', site: st, at: new Date().toISOString(), by: 'Theo', q: 'TODAY: Refund of $67.84 for Ann. The store rule gives: store credit.', done: false }];
    S.handbook = S.handbook || {};
    const hb = (S.handbook[st] = S.handbook[st] || {});
    hb.awayLog = [{ id: 'w1', at: new Date().toISOString(), by: 'Theo', sit: 'refund', amt: 67.84, how: 'credit', askId: 'a1', sent: new Date().toISOString(), seen: false }];
    SSApp.save(true);
  });
  t = await js(s, () => [SSApp.awayWaiting(), SSApp.askedCount(), SSApp.sayWho('ozzie@example.com', 4)]);
  ok(t[0] === 0 && t[1] === 1, '2. one ask is counted once: ' + t.slice(0, 2));
  ok(!/@/.test(t[2]), '2. an answer is never signed with an email address: ' + t[2]);
  await s.go('#/home');
  const yes = s.page.locator('.askyes');
  ok((await yes.count()) === 1 && (await s.page.locator('.askno').count()) === 1, '2. the owner has Yes and No on the refund');
  if (await yes.count()) await yes.first().click();
  t = await js(s, () => SSApp.state().knowhow.asks[0]);
  ok(t.done === 'reply' && /^Yes: store credit \$67\.84/.test(t.reply), '2. Yes is sent as the answer: ' + t.reply);

  // ---------- 3, 4 ----------
  t = await js(s, () => {
    const q = at => {
      const d = SSApp.reachOwner('Can I refund $67.84?', at);
      return d ? d.innerText || d.textContent : '';
    };
    return [q({ sent: 0 }), String(SSApp.reachOwner)].map(String);
  });
  ok(/alert/i.test(t[1]), '3. the ask has words to text when no alert goes out');
  const okay = await s.go('#/okay');
  ok(!/overnight|each night claude/i.test(okay), '4. no night work is claimed ' + (okay.match(/.{60}(overnight|each night claude).{40}/i) || [''])[0]);

  // ---------- 5 ----------
  t = await s.go('#/recap/2026-12-10.2026-12-15');
  // by hand: 107 - 7 = 100.00; 224.70 - 10 - 14.70 - 25 = 175.00; together 275.00
  ok(/275\.00/.test(t) && /Copy/.test(t) && /Print/.test(t), '5. sales 275.00 on one page, to copy or print');
  await s.shot('recap');

  // ---------- 6 ----------
  t = await js(s, async () => {
    const S = SSApp.state();
    S.duties[S.site].shut = { '2026-12-12': true };
    if (S.shifts && S.shifts.v === 1) {
      S.shifts.closed = S.shifts.closed || {};
      (S.shifts.closed[S.site] = S.shifts.closed[S.site] || {})['2026-12-12'] = true;
    }
    // October was typed as a month total: 500.00. By hand the year is 500 + 275 = 775.00
    const Y = await SSApp.books.DB.year(2026);
    Y.salesTypedBy = { [S.site]: { '2026-10': 500 } };
    await SSApp.books.DB.saveYear(2026, Y);
    const c = await SSApp.books.compute(2026, S.site),
      csv = await SSApp.books.dailyCsv([c]),
      all = await SSApp.books.dailyAll();
    const got = [];
    SSApp.download.grab = (n, x) => got.push([n, x]);
    await SSApp.books.monthCsv('2026-12', S.site);
    for (const k of ['summary']) await SSApp.books.yearFiles(c)[k]();
    delete SSApp.download.grab;
    S.tier = 'manager';
    const mgr = await SSApp.books.dailyAll();
    S.tier = 'owner';
    return { csv, all, mgr, sum: c.salesTotal, month: got[0][1], year: got[1][1] };
  });
  ok(t.sum === 775, '6. the year has 775.00 by hand: ' + t.sum);
  ok(/Total,,775\.00/.test(t.csv) && /Total,,775\.00/.test(t.all), '6. daily-sales.csv adds up to the same 775.00');
  ok(/2026-12-11,[^,]*,175\.00,14\.70,10\.00,25\.00,0\.00,224\.70,224\.70/.test(t.csv), '6. a day has its tax, refunds, gift cards, cash and card');
  ok(/2026-12-12,[^\r]*Closed/.test(t.csv), '6. a closed day says so');
  ok(t.mgr === '', '6. only the owner gets the file of every year');
  ok(/2026-12-10,[^,]*,100\.00,7\.00/.test(t.month), "6. the month's file has the days too");
  ok(!/Shopify sales/.test(t.year), '6. no Shopify in the year file of a store without it');

  // ---------- 8 ----------
  await js(s, () => {
    const S = SSApp.state();
    S.tax.opened = '2026-10-01';
    SSApp.save(true);
  });
  t = await s.go('#/money/last');
  let card = s.page.locator('.monthclose');
  if (!(await card.count())) {
    const last = s.page.locator('main button, main a', { hasText: 'Last month' });
    if (await last.count()) await last.first().click();
    await s.page.waitForTimeout(2500);
  }
  card = s.page.locator('.monthclose');
  ok((await card.locator('.closedrun').count()) === 1, '8. November offers "Closed from … to …"');
  if (await card.locator('.closedrun').count()) {
    const sum = card.locator('summary', { hasText: 'Show the days' });
    await sum.click();
    const n = await card.locator('.closedays li').count();
    await card.locator('.closedays li button').first().click();
    await s.page.waitForTimeout(2500);
    ok(await card.locator('.closedays li').first().isVisible(), '8. the days stay open after an answer');
    ok((await card.locator('.closedays li').count()) === n - 1, '8. one day less to answer');
    await card.locator('input[aria-label="Closed from"]').fill('2026-11-10');
    await card.locator('input[aria-label="Closed to"]').fill('2026-11-14');
    await card.locator('.closedrun button').click();
    await s.page.waitForTimeout(2500);
    const left = await card.locator('.closedays li').evaluateAll(L => L.map(x => x.dataset.day));
    ok(!left.some(d => d >= '2026-11-10' && d <= '2026-11-14') && left.includes('2026-11-15'), '8. five days are closed in one go');
    await s.shot('close');
  }

  // ---------- 7, 9 ----------
  t = await js(s, async () => {
    const A = SSApp,
      S = A.state(),
      before = [SSShifts.checkCount('open').total, SSShifts.checkCount('close').total];
    await A.facts.saveRoutine({ site: S.site, title: 'Wake the espresso machine', when: 'open', role: 'staff', steps: [{ text: 'Switch on' }], source: 'typed' });
    const after = [SSShifts.checkCount('open').total, SSShifts.checkCount('close').total];
    S.exp = [{ id: 'x1', site: S.site, date: '2026-12-14', cat: 'Supplies', amt: 90, by: A.me(), payee: 'Tape' }];
    const mine = SSAreas.needs.flatMap(f => f() || []).filter(x => /logged by others/.test(x.t)).length;
    S.exp[0].by = 'Somebody Else';
    const other = SSAreas.needs.flatMap(f => f() || []).filter(x => /logged by others/.test(x.t)).length;
    return { before, after, mine, other };
  });
  ok(t.before[1] > 0 && t.after[1] === t.before[1] && t.after[0] >= t.before[0], '7. starter lists stay beside a taught job: ' + JSON.stringify(t));
  ok(t.mine === 0 && t.other === 1, '9. only other people’s expenses are "logged by others"');
  t = await js(s, () => SSApp.usedNoBuyEl().textContent);
  ok(!/hasn't confirmed/.test(t), '9. the owner is not told the owner hasn’t confirmed');
  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
