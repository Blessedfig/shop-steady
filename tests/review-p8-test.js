// Run: node tests/review-p8-test.js [screenshot folder]
// fixp8 (bot p19: the owner's 15-minute Monday money review, Expert mode). Demo app on a phone (390 wide), store time
// America/Chicago, clock pinned to Mon Jan 4 2027, 10 AM there:
//   A. Money this week (#/moneyweek, owner only): refunds (given, sent), make-it-right, gift card sold and used (PIN OK
//      named), store credit for books bought as a lot, a drawer paid-out, a used-book buy, an expense typed by someone
//      else; newest first, this week / last week, one person; Reviewed ticks in duties[site].reviewed (never 'tax')
//   B. Expenses with no store: "2 expenses need a store" in Needs you; the list names who typed each and flags a likely copy
//   C. Today: one owner line with the inbox counts (Asked of you · Waiting for your OK · Need a decision? · Money this week)
//   D. Everything at a glance: what is owed on gift cards and store credit, events this week, no doubled "› ›"
//   E. Buying from the public: no stray "null", no "step 6", the lot credit listed "from Give store credit"
//   F. Changes: the owner is one name in "Who" (login email and name merged)
//   G. Calendar: no "Guests" filter in a store with no rentals
//   H. Staff and managers don't get the screen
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
      { id: 'r1', sit: 'refund', amt: 18.5, ok: true, res: 'Full refund in cash', by: 'Casey Test', at: at('2027-01-02', '15:00'), seen: false },
      { id: 'r2', sit: 'refund', amt: 60, ok: false, sent: at('2027-01-04', '09:00'), lim: 25, by: 'Casey Test', at: at('2027-01-04', '09:00'), seen: false },
      { id: 'c1', sit: 'comp', amt: 5, ok: true, by: 'Riley Test', at: at('2027-01-04', '09:30'), seen: false },
    ];
    S.gift = S.gift || {};
    const g = (S.gift[site] = S.gift[site] || {});
    g.cards = (g.cards || []).concat([
      { id: 'gcT1', no: 'GC-T1', kind: 'gift', amt: 25, day: '2027-01-03', from: 'sold', by: 'Casey Test', at: at('2027-01-03', '11:00'), hist: [{ id: 'gT1', amt: -10, day: '2027-01-04', by: 'Riley Test', at: at('2027-01-04', '08:40'), ok: 'Pat Test' }] },
      { id: 'gcL1', no: 'SC-L1', kind: 'credit', amt: 120, day: '2027-01-03', from: 'lot', by: 'Riley Test', note: 'box of paperbacks', at: at('2027-01-03', '12:00'), hist: [] },
    ]);
    g.set = g.set || {};
    S.custmem = S.custmem || {};
    const cm = (S.custmem[site] = S.custmem[site] || {});
    cm.gcc = Object.assign(cm.gcc || {}, { gcL1: { n: 'Dana Seller' } });
    S.till = S.till || { sites: {} };
    S.till.sites = S.till.sites || {};
    const st = (S.till.sites[site] = S.till.sites[site] || {});
    st.sessions = [{ id: 'z1', site, who: 'Casey Test', inAt: at('2027-01-03', '09:00'), closeAt: at('2027-01-03', '17:00'), inTotal: 150, events: [{ id: 'e1', k: 'payout', amt: 12, note: 'Postage', at: at('2027-01-03', '13:00'), by: 'Casey Test' }] }];
    S.usedin = S.usedin || {};
    const u = (S.usedin[site] = S.usedin[site] || {});
    u.visits = [{ id: 'v1', at: at('2027-01-03', '14:00'), day: '2027-01-03', by: 'Riley Test', taken: 3, brought: 5, deal: 'cash', status: 'done', lines: [], cost: { seller: 'Lee Seller', cash: 9, credit: 0, from: 'drawer' }, okPin: 'Pat Test', exp: 'x' }];
    u.lines = u.lines || [];
    S.exp = (S.exp || []).concat([
      { id: 'x1', site, date: '2027-01-04', cat: 'Supplies', amt: 22.4, payee: 'Hardware store', by: 'Riley Test', at: at('2027-01-04', '09:10'), status: 'ok' },
      { id: 's1', site: '', date: '2027-01-01', cat: 'Repairs', amt: 45, payee: 'Turnover clean', by: 'Riley Test', at: at('2027-01-01', '10:00'), status: 'ok' },
      { id: 's2', site: '', date: '2027-01-02', cat: 'Repairs', amt: 45, payee: 'Turnover clean', by: 'Riley Test', at: at('2027-01-02', '10:00'), status: 'ok' },
    ]);
    S.events = (S.events || []).concat([{ id: 'ev1', site, plan: true, title: 'Story time', date: '2027-01-06', start: '10:30' }]);
    SSApp.save(true);
  });
  const main = async () => flat(await page.locator('main').innerText());

  // ---------- A. Money this week ----------
  await step('A', async () => {
    await go('#/moneyweek', 'owner');
    let t = await main();
    ok(/Money this week/.test(t), 'A. the screen opens for the owner');
    const want = [
      [/Refund \$?60|Refund sent to you/, 'refund sent to the owner'],
      [/Made it right/, 'make-it-right'],
      [/Gift card GC-T1: sold/, 'gift card sold'],
      [/Gift card GC-T1 used[\s\S]*PIN OK: Pat/, 'gift card used, PIN OK named'],
      [/Store credit SC-L1: books bought as a lot/, 'lot store credit'],
      [/Paid out from the drawer[\s\S]*Postage/, 'drawer paid-out'],
      [/Bought used books: 3 books, cash from the drawer[\s\S]*PIN OK: Pat/, 'used-book buy with PIN OK'],
      [/Expense: Hardware store/, 'expense typed by someone else'],
    ];
    want.forEach(([re, m]) => ok(re.test(t), 'A. this week lists the ' + m));
    ok(!/Refund given/.test(t), 'A. last week\'s refund is not in this week');
    const first = flat(await page.locator('main .mwrow b').first().innerText());
    ok(/Made it right/.test(first), 'A. newest first (' + first + ')');
    // fixp9: the demo's own sample expenses dated this week are listed too (every expense, not only others')
    ok(/10 money moves · 10 to look over/.test(t), 'A. count line (' + (t.match(/\d+ money moves?[^.]*?over|nothing new[^.]*/) || [''])[0] + ')'); // fixp12 (p28 #8): counted as Everything at a glance counts
    await shot('review-p8-moneyweek');
    // last week
    await page.locator('main select[aria-label="Which week"]').selectOption('last');
    await page.waitForTimeout(500);
    t = await main();
    ok(/Refund given: full refund in cash/.test(t) && !/Made it right/.test(t), 'A. Last week shows last week\'s refund only');
    await page.locator('main select[aria-label="Which week"]').selectOption('this');
    await page.waitForTimeout(500);
    // one person
    await page.locator('main select[aria-label="Who"]').selectOption({ label: 'Riley Test' });
    await page.waitForTimeout(500);
    t = await main();
    ok(/Made it right/.test(t) && !/Casey Test/.test(flat(await page.locator('main .mwlist').innerText())), 'A. Who: only Riley\'s rows');
    await page.locator('main select[aria-label="Who"]').selectOption('');
    await page.waitForTimeout(500);
    // reviewed tick
    const n0 = await page.evaluate(() => SSApp.moneyWeekNew());
    await page.locator('main .mwrow input[type=checkbox]').first().check();
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({ rev: (SSApp.state().duties[SSApp.state().site] || {}).reviewed, tax: JSON.stringify(SSApp.state().tax || {}), n: SSApp.moneyWeekNew() }));
    ok(r.rev && Object.keys(r.rev).length === 1 && r.n === n0 - 1, 'A. Reviewed saves in duties[site].reviewed and the count drops (' + n0 + ' → ' + r.n + ')');
    ok(!/reviewed/.test(r.tax), 'A. nothing saved in the shared tax area');
    ok(/10 money moves · 9 to look over/.test(await main()), 'A. the count line updates in place');
  });

  // ---------- B. expenses with no store ----------
  await step('B', async () => {
    const t = await main();
    ok(/Expenses that need a store/.test(t) && /2 expenses \(\$90\.00\) have no store/.test(t), 'B. Money this week leads with the expenses that have no store');
    await page.locator('main .mwstray button', { hasText: 'See them and choose' }).click();
    await page.waitForTimeout(200);
    const l = flat(await page.locator('main .mwstray .straylist').innerText());
    ok(/by Riley Test/.test(l), 'B. each one says who typed it');
    ok((l.match(/Maybe typed twice/g) || []).length === 2, 'B. the likely copies are flagged (' + (l.match(/Maybe typed twice/g) || []).length + ')');
    await go('#/home', 'owner');
    const needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t + ' @' + x.href).join(' | '));
    ok(/2 expenses need a store[^|]*@#\/moneyweek/.test(needs), 'B. Needs you: "2 expenses need a store" opens Money this week');
    const n = await page.evaluate(() => SSApp.moneyWeekNew());
    ok(n > 0 && new RegExp('Money this week: ' + n + ' to look over[^|]*@#/moneyweek').test(needs), 'B. Needs you: money moves to look over (' + n + ')');
  });

  // ---------- C. Today's one inbox line ----------
  await step('C', async () => {
    await go('#/home', 'owner');
    const l = page.locator('main .glinbox');
    const t = (await l.count()) ? flat(await l.innerText()) : '';
    const n = await page.evaluate(() => SSApp.moneyWeekNew());
    ok(/Need a decision\? 3/.test(t) && new RegExp('Money this week ' + n + ' new').test(t), 'C. one Today line with the counts (' + t + ')');
    ok(/Waiting for your OK \d+/.test(t), 'C. Waiting for your OK is counted there too');
    ok((await l.locator('a[href="#/moneyweek"]').count()) === 1 && (await l.locator('a[href="#/away"]').count()) === 1, 'C. each count opens its list');
    await shot('review-p8-today');
  });

  // ---------- D. Everything at a glance ----------
  await step('D', async () => {
    await go('#/glance', 'owner');
    const t = await main();
    ok(/Owed on gift cards and store credit: \$[\d,]+\.\d\d/.test(t), 'D. what is owed on gift cards and store credit');
    ok(/Events this week: 1[\s\S]*Story time/.test(t), 'D. events this week');
    ok(!/›\s*›/.test(t), 'D. no doubled "› ›"');
    ok((await page.locator('main a[href="#/moneyweek"]').count()) >= 1, 'D. a link to Money this week');
  });

  // ---------- E. Buying from the public ----------
  await step('E', async () => {
    await go('#/usedin/visits', 'owner');
    const t = await main();
    ok(!/\bnull\b/.test(t), 'E. no stray "null"');
    ok(!/step 6/i.test(t), 'E. no "step 6"');
    ok(/Dana Seller[\s\S]*books bought as a lot · store credit SC-L1 \$120\.00 · by Riley Test · from Give store credit/.test(t), 'E. the lot credit is on the visits list, marked "from Give store credit"');
    await page.evaluate(() => { const S = SSApp.state(); S.usedin[S.site].visits = []; S.gift[S.site].cards = S.gift[S.site].cards.filter(c => c.from !== 'lot'); SSApp.save(true); });
    await go('#/usedin/visits', 'owner');
    const t2 = await main();
    ok(/No visits yet\. Record one on Price used books: "Buying these from someone\? Record the visit"/.test(t2) && !/\bnull\b/.test(t2), 'E. empty list names the step, no "null"');
  });

  // ---------- F. Changes: one name for the owner ----------
  await step('F', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(), hb = S.handbook[S.site];
      SSApp.myEmail = 'owner@example.test';
      const me = SSApp.me();
      hb.rules = (hb.rules || []).concat([
        { rule: 'Lock the back door', at: new Date(Date.now() - 36e5).toISOString(), by: me },
        { rule: 'Lights off at close', at: new Date(Date.now() - 72e5).toISOString(), by: 'owner@example.test' },
      ]);
      SSApp.save(true);
    });
    await go('#/changes', 'owner');
    const opts = await page.locator('main select[aria-label="Who"] option').allInnerTexts();
    ok(!opts.includes('owner@example.test'), 'F. the login email is not a second name (' + opts.join(', ') + ')');
    await page.evaluate(() => { delete SSApp.myEmail; });
  });

  // ---------- G. Calendar filters ----------
  await step('G', async () => {
    await go('#/calendar', 'owner');
    const chips = flat(await page.locator('main .chips[aria-label="Show on the calendar"]').innerText().catch(() => ''));
    ok(chips && !/Guests/.test(chips), 'G. no Guests filter without rentals (' + chips + ')');
  });

  // ---------- H. staff and managers ----------
  await step('H', async () => {
    await go('#/moneyweek', 'manager');
    ok(!(await page.locator('main .mwlist').count()) && !/Paid out from the drawer/.test(await main()), 'H. a manager does not get the list');
    await go('#/home', 'manager');
    ok(!(await page.locator('main .glinbox').count()), 'H. no owner inbox line for a manager');
    await go('#/moneyweek', 'staff');
    ok(!(await page.locator('main .mwlist').count()), 'H. staff do not get the list');
  });

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  done();
})();
