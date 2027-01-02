// Run: node tests/money-p9-test.js [screenshot folder]
// fixp9-money (bots p19, p22: the owner's money review). Demo app on a phone (390 wide), store time America/Chicago,
// clock pinned to Mon Jan 4 2027, 10 AM there:
//   A. Expenses: the same amount and payee within 7 days asks "Looks like the same as … Save anyway?"; Recent flags the
//      copy with "Remove the copy" (Undo puts it back); the owner's expense keeps when it was typed (x.at)
//   B. Money this week: every expense dated or typed in the week, the owner's too ("You"), "Hide mine", refund
//      decisions that were not given (the store's rule), a moved no-store expense
//   C. Expenses with no store: who typed each one (or that it was not kept) and Remove with Undo
//   D. Buying from the public "This month" counts the lot credit from Give store credit (visits and credit)
//   E. Money (this month): "Used books bought: $X cash · $Y store credit (N visits) ›"
//   F. Ask the app: "how much did I spend buying used books this month" gives the number (owner), not the how-to
//   G. Gift cards: "Unused 1 year or more · 3 years or more"; Sell a new gift card closes after Done
//   H. Today: one "Waiting on you" line (no "From your team", no 0 counts); "Nothing waiting on you." when empty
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
  await page.clock.install({ time: new Date('2027-01-04T16:00:00Z') }); // Mon Jan 4, 10 AM in Chicago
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
    await page.waitForTimeout(700);
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const main = async () => flat(await page.locator('main').innerText());
  const toasts = async () => flat(await page.locator('#toasttray').innerText().catch(() => ''));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.tillCard, null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site,
      at = (d, t) => new Date(d + 'T' + t + ':00-06:00').toISOString();
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    S.tier = 'owner';
    const hb = (S.handbook = S.handbook || {})[site] || (S.handbook[site] = {});
    hb.awayLog = [
      { id: 'r9', sit: 'refund', amt: 14, ok: false, how: 'rule', by: 'Casey Test', at: at('2027-01-04', '09:20'), seen: false },
      { id: 'r8', sit: 'refund', amt: 30, ok: true, how: 'full', res: 'Full refund', by: 'Casey Test', at: at('2027-01-04', '09:00'), seen: false },
    ];
    S.gift = S.gift || {};
    const g = (S.gift[site] = S.gift[site] || {});
    g.cards = [
      { id: 'gcL9', no: 'SC-L9', kind: 'credit', amt: 40, day: '2027-01-02', from: 'lot', by: 'Riley Test', note: 'box of 30 paperbacks', at: at('2027-01-02', '12:00'), hist: [] },
      { id: 'gcO1', no: 'GC-O1', kind: 'gift', amt: 30, day: '2025-06-01', from: 'sold', by: 'Casey Test', at: at('2025-06-01', '12:00'), hist: [] },
      { id: 'gcO3', no: 'GC-O3', kind: 'gift', amt: 25, day: '2023-01-10', from: 'sold', by: 'Casey Test', at: at('2023-01-10', '12:00'), hist: [{ id: 'h3', amt: -5, day: '2023-02-01', by: 'Casey Test', at: at('2023-02-01', '12:00') }] },
    ];
    S.usedin = S.usedin || {};
    const u = (S.usedin[site] = S.usedin[site] || {});
    u.visits = [{ id: 'v9', at: at('2027-01-03', '14:00'), day: '2027-01-03', by: 'Riley Test', taken: 3, brought: 5, deal: 'cash', status: 'done', lines: [], cost: { seller: 'Lee Seller', cash: 9, credit: 0, from: 'drawer' }, exp: 'x' }];
    u.lines = u.lines || [];
    S.exp = (S.exp || []).concat([
      { id: 'm1', site, date: '2027-01-03', cat: 'Repairs', amt: 45, payee: 'Turnover clean', status: 'ok' }, // moved here from no store, no name kept
      { id: 'm2', site, date: '2026-12-30', cat: 'Supplies', amt: 96, payee: 'Towels and coffee', by: 'Riley Test', at: at('2027-01-04', '08:00'), status: 'ok' }, // typed this week for last week
      { id: 'n1', site: '', date: '2027-01-03', cat: 'Supplies', amt: 17, payee: 'Corner shop', status: 'ok' },
    ]);
    SSApp.save(true);
  });

  // ---------- A. Expenses: a likely copy ----------
  await step('A', async () => {
    await go('#/expenses', 'owner');
    const add = async () => {
      await page.locator('main form select[name=cat]').first().selectOption('Supplies');
      await page.locator('main form input[name=amt]').first().fill('12.50');
      await page.locator('main form input[name=payee]').first().fill('Staples');
      await page.locator('main form button[type=submit]').first().click();
      await page.waitForTimeout(600);
    };
    await add();
    const n1 = await page.evaluate(() => SSApp.state().exp.filter(x => x.payee === 'Staples').length);
    const x1 = await page.evaluate(() => SSApp.state().exp.find(x => x.payee === 'Staples') || {});
    ok(n1 === 1 && !!x1.at && !x1.by, 'A. the owner\'s expense saves with the time it was typed and no name (' + n1 + ', at ' + !!x1.at + ')');
    await add();
    const ask = page.locator('main .twinask');
    ok((await ask.count()) === 1 && /Looks like the same as \$12\.50 Staples on Jan 4\. Save anyway\?/.test(flat(await ask.innerText())), 'A. the second one asks "Looks like the same as … Save anyway?"');
    ok((await page.evaluate(() => SSApp.state().exp.filter(x => x.payee === 'Staples').length)) === 1, 'A. nothing saved until Save anyway');
    await shot('money-p9-twinask');
    await ask.locator('button', { hasText: 'Save anyway' }).click();
    await page.waitForTimeout(700);
    ok((await page.evaluate(() => SSApp.state().exp.filter(x => x.payee === 'Staples').length)) === 2, 'A. Save anyway saves it');
    const flag = page.locator('main .expcopy');
    ok((await flag.count()) === 1 && /Maybe typed twice/.test(flat(await flag.innerText())), 'A. Recent flags the copy once (' + (await flag.count()) + ')');
    await flag.locator('button', { hasText: 'Remove the copy' }).click();
    await page.waitForTimeout(500);
    ok((await page.evaluate(() => SSApp.state().exp.filter(x => x.payee === 'Staples').length)) === 1 && /Removed \$12\.50/.test(await toasts()), 'A. Remove the copy removes one, with an Undo');
    await page.locator('#toasttray button', { hasText: 'Undo' }).first().click();
    await page.waitForTimeout(500);
    ok((await page.evaluate(() => SSApp.state().exp.filter(x => x.payee === 'Staples').length)) === 2, 'A. Undo puts it back');
    // keep one Staples for B
    await page.locator('main .expcopy button', { hasText: 'Remove the copy' }).click();
    await page.waitForTimeout(400);
  });

  // ---------- B. Money this week ----------
  await step('B', async () => {
    await go('#/moneyweek', 'owner');
    const t = flat(await page.locator('main .mwlist').innerText());
    ok(/Expense: Staples \(Supplies\)[\s\S]*You/.test(t), 'B. the owner\'s own expense is listed, marked "You"');
    ok(/Expense: Turnover clean[^$]*\$45\.00 No name kept/.test(t), 'B. the moved no-store $45 is listed ("No name kept")');
    ok(/Expense: Towels and coffee[\s\S]*Riley Test[^·]*· Jan 4[^·]*· dated Dec 30/.test(t), 'B. last week\'s bill typed this week is listed, "dated Dec 30"');
    ok(/Expense: Corner shop \(Supplies\) · no store yet/.test(t), 'B. the no-store expense is listed');
    ok(/Refund not given: the store's rule says no/.test(t) && /Refund given: full refund/.test(t), 'B. refund decisions, the one not given too');
    const n = await page.evaluate(() => SSGlance.moves('2027-01-03').filter(x => x.me).length);
    ok(n === 1, 'B. only the owner\'s own expense counts as "mine" (' + n + ')');
    const newN = await page.evaluate(() => SSApp.moneyWeekNew());
    const all = await page.evaluate(() => SSGlance.moves('2026-12-27').length);
    ok(newN === all - 1, 'B. your own expense is not "new to look over" (' + newN + ' of ' + all + ')');
    await shot('money-p9-moneyweek');
    await page.locator('main .mwhide input').check();
    await page.waitForTimeout(500);
    const t2 = flat(await page.locator('main .mwlist').innerText());
    ok(!/Staples/.test(t2) && /Turnover clean/.test(t2), 'B. Hide mine hides the owner\'s row only');
    await page.locator('main .mwhide input').uncheck();
    await page.waitForTimeout(400);
  });

  // ---------- C. expenses with no store ----------
  await step('C', async () => {
    await page.locator('main .mwstray button', { hasText: 'See them and choose' }).click();
    await page.waitForTimeout(200);
    const l = flat(await page.locator('main .mwstray .straylist').innerText());
    ok(/Corner shop · \$17\.00 · who typed it was not kept/.test(l), 'C. a row with no name says so');
    await page.locator('main .mwstray .straydel').first().click();
    await page.waitForTimeout(500);
    ok(!(await page.evaluate(() => SSApp.state().exp.some(x => x.id === 'n1'))) && /Removed \$17\.00 · Corner shop/.test(await toasts()), 'C. Remove takes it off, with an Undo');
    await page.locator('#toasttray button', { hasText: 'Undo' }).first().click();
    await page.waitForTimeout(500);
    ok(await page.evaluate(() => SSApp.state().exp.some(x => x.id === 'n1')), 'C. Undo puts it back');
  });

  // ---------- D. Buying from the public ----------
  await step('D', async () => {
    await go('#/usedin/visits', 'owner');
    const t = flat(await page.locator('main .ub-month').innerText());
    ok(/2 visits · .*\$9\.00 cash · \$40\.00 store credit/.test(t), 'D. This month counts the lot credit (' + t + ')');
  });

  // ---------- E. Money ----------
  await step('E', async () => {
    await go('#/money', 'owner');
    // fixp10 (p24): on Jan 4 Money opens on December (its close is not done); this line is January's
    const tm = page.locator('main .thismonth .seg button', { hasText: 'This month' });
    if ((await tm.getAttribute('aria-pressed')) !== 'true') await tm.click();
    await page.waitForSelector('main .usedbuyline', { timeout: 8000 });
    const l = page.locator('main .usedbuyline a');
    ok(/^Used books bought: \$9\.00 cash · \$40\.00 store credit \(2 visits\) ›$/.test(flat(await l.innerText())) && (await l.getAttribute('href')) === '#/usedin/visits', 'E. Money has the used-book buying line');
  });

  // ---------- F. Ask the app ----------
  await step('F', async () => {
    const ask = (tier, q) => page.evaluate(async ([t, q]) => { SSApp.state().tier = t; const r = await SSJune.answer(q); return { t: r.t, acts: (r.acts || []).map(a => (typeof a[1] === 'string' ? a[1] : '')) }; }, [tier, q]);
    const r = await ask('owner', 'how much did I spend buying used books this month');
    ok(/Used books bought in January: \$9\.00 cash · \$40\.00 store credit \(2 visits\)/.test(r.t) && r.acts.includes('#/usedin/visits'), 'F. the owner gets the number (' + flat(r.t).slice(0, 80) + ')');
    const s = await ask('staff', 'how much did I spend buying used books this month');
    ok(!/\$9\.00/.test(s.t), 'F. staff don\'t get the number');
    await page.evaluate(() => { SSApp.state().tier = 'owner'; });
  });

  // ---------- G. Gift cards ----------
  await step('G', async () => {
    await go('#/giftlist', 'owner');
    const t = flat(await page.locator('main .gcage').innerText());
    ok(t === 'Unused 1 year or more: $50.00 (2) · 3 years or more: $20.00 (1)', 'G. unused 1 year / 3 years (' + t + ')');
    ok(/Ask your accountant about unclaimed property/.test(await main()), 'G. no legal claim: ask your accountant');
    await go('#/gift', 'owner');
    const det = page.locator('main details.gcsell');
    await det.locator('summary').click();
    await det.locator('input').first().fill('25');
    await det.locator('button', { hasText: 'Save the card' }).click();
    await page.waitForTimeout(600);
    await page.locator('main details.gcsell .gcok').click();
    await page.waitForTimeout(700);
    ok(!(await page.locator('main details.gcsell').evaluate(d => d.open)), 'G. Sell a new gift card closes after Done');
  });

  // ---------- H. Today ----------
  await step('H', async () => {
    await go('#/home', 'owner');
    ok(!(await page.locator('main .teamline').count()), 'H. no separate "From your team" line');
    const t = flat(await page.locator('main .glinbox').innerText());
    ok(/^Waiting on you: /.test(t) && !/\b0\b/.test(t), 'H. one "Waiting on you" line, no 0 counts (' + t + ')');
    ok(!(await page.locator('main .askedempty').count()), 'H. no second "Asked of you: 0 waiting" card for the owner');
    await page.evaluate(() => {
      const S = SSApp.state(), site = S.site;
      S.handbook[site].awayLog = [];
      S.staffnotes = [];
      S.notes = [];
      if (S.voice) S.voice.staff = [];
      ((S.knowhow || {}).asks || []).forEach(a => { a.done = 'closed'; });
      const d = (S.duties = S.duties || {})[site] || (S.duties[site] = {});
      d.reviewed = d.reviewed || {};
      SSGlance.moves('2026-12-01').forEach(x => { d.reviewed[x.id] = '2027-01-04'; });
      SSApp.okWas = SSApp.okayWaiting;
      SSApp.okayWaiting = () => 0; // the demo's sample OKs (their own screen, not this line)
      SSApp.save(true);
    });
    await go('#/home', 'owner');
    const t2 = (await page.locator('main .glinbox').count()) ? flat(await page.locator('main .glinbox').innerText()) : (await page.locator('main .card.needs').count()) ? 'none' : 'nothing at all';
    // the quiet line never sits over a "Needs you" list (Jan 2027): then only the list shows
    ok(t2 === 'none' || t2 === 'Nothing waiting on you.', 'H. with nothing waiting: one quiet line, or only the Needs you list (' + t2 + ')');
    await page.evaluate(() => { SSApp.okayWaiting = SSApp.okWas; });
    await shot('money-p9-today');
  });

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  done();
})();
