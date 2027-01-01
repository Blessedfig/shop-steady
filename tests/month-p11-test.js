// Run: node tests/month-p11-test.js [screenshot folder]
// fixp11-month (bot p24 rescore: the owner looking back at December on Jan 1). Demo app on a phone (390 wide), store
// time America/Chicago, clock pinned to Fri Jan 1 2027, 10 AM there, with the lived store's year of typed sales
// (tests/playtest/books-seed.js):
//   A. Buying from the public shows this month AND last month, even at $0 (no picker to find)
//   B. Ask the app: "used books in December" is December's buying; "How did event nights do in December?" is
//      December's logged events (count, people, copies; no sales typed is said); staff still get the how-to
//   C. Money on December: the after-tax line says its tax is December's share and the Jan 15 payment is from the year
//   D. Money this week (Whole month: December) lists register gift cards sold ($150, Dec 23)
//   E. Close December with checks not done asks "N checks not done (…). Close anyway?" first
//   F. Gift cards: "(sold on the register)", not "(0 cards + register cards)"
//   G. Tax year 2026 on Jan 1: no "moves before Dec 31"; the write-offs line says stock bought is not in it
//   H. Expenses with no store: a likely copy is counted ("1 looks like a copy")
//   I. Money's "More (N)" stays open after Owner pay and back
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
  await page.clock.install({ time: new Date('2027-01-01T16:00:00Z') }); // Fri Jan 1, 10 AM in Chicago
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

  const M = require(path.join(ROOT, 'tests', 'playtest', 'books-seed.js')).make('2027-01-01');
  await page.evaluate(async M => {
    const A = SSApp, S = A.state(), site = S.site,
      at = (d, t) => new Date(d + 'T' + t + ':00-06:00').toISOString();
    if (A.setHelpLevel) A.setHelpLevel('expert');
    S.tier = 'owner';
    S.setup[site] = Object.assign(S.setup[site] || {}, { pos: 'none' }); // typed sales only, as the lived store
    S.exp = (S.exp || []).filter(e => e.site && e.site !== site).concat(M.exp).map((e, i) => Object.assign({ id: 'e-seed-' + i }, e));
    if (A.setStoreTax) A.setStoreTax(5.5, site);
    S.cashflow = S.cashflow || {};
    S.cashflow[site] = Object.assign(S.cashflow[site] || {}, { days: M.days });
    const d = S.cashflow[site].days;
    d['2026-12-23'] = Object.assign({}, d['2026-12-23'], { total: 1014.64, tax: 52.85, gcSold: 150, refunds: 0, at: at('2026-12-23', '18:00') });
    d['2026-12-22'] = Object.assign({}, d['2026-12-22'], { refunds: 20.44 });
    S.gift = S.gift || {};
    const g = (S.gift[site] = S.gift[site] || {});
    g.cards = [{ id: 'gcP', no: '88', kind: 'gift', amt: 50, day: '2026-12-21', from: 'paper', nodate: false, by: 'Casey Test', at: at('2027-01-01', '09:02'), hist: [] }];
    A.save(true);
    if (A.facts) for (const [k, v] of [['business.state', 'WI'], ['business.year_started', 2017]]) try { await A.facts.set(k, v); } catch (e) {}
  }, M);


  await page.evaluate(() => {
    const S = SSApp.state(),
      site = S.site;
    S.events = (S.events || []).filter(x => x.site !== site);
    S.events.push(
      { id: 'evp11a', site, date: '2026-12-12', start: '19:00', title: 'Author night', kind: 'author', plan: false, people: 30, copiesSold: 5, sales: 0, raised: 0, partners: [], signups: [] },
      { id: 'evp11b', site, date: '2026-12-19', start: '10:00', title: 'Story time', kind: 'storytime', plan: false, people: 15, copiesSold: 2, sales: 0, raised: 0, partners: [], signups: [] },
      { id: 'evp11c', site, date: '2027-01-20', start: '19:00', title: 'Poetry night', kind: 'other', plan: true, people: 0, partners: [], signups: [] },
    );
    SSApp.save(true);
  });
  const ask = (tier, q) =>
    page.evaluate(
      async ([t, q]) => {
        SSApp.state().tier = t;
        const r = await SSJune.answer(q);
        SSApp.state().tier = 'owner';
        return { t: r.t || '', acts: (r.acts || []).map(a => (typeof a[1] === 'string' ? a[1] : a[1] && a[1].href) || '') };
      },
      [tier, q],
    );

  await step('A', async () => {
    await go('#/usedin/visits', 'owner');
    const t = flat(await page.locator('main .ub-month').innerText());
    ok(/January so far: No buying visits yet\./.test(t), 'A. this month is on the card (' + t + ')');
    ok(/December: No buying visits in December\./.test(t), 'A. last month is on the card at $0');
    ok(!(await page.locator('main .ub-month button').count()), 'A. no picker to find');
    await shot('month-p11-buying');
  });

  await step('B', async () => {
    let r = await ask('owner', 'used books in December');
    ok(/No used-book buys recorded in December( 2026)?\./.test(r.t) && r.acts.includes('#/usedin/visits'), 'B. "used books in December" is December\'s buying (' + flat(r.t) + ')');
    r = await ask('owner', 'How did event nights do in December?');
    ok(/Events in December( 2026)?: 2 logged · 45 came · 7 copies sold\./.test(r.t), 'B. December\'s logged events (' + flat(r.t) + ')');
    ok(/Dec 12 Author night: 30 came, 5 copies/.test(r.t) && /No sales were typed for them/.test(r.t), 'B. each event, and no sales typed is said');
    r = await ask('owner', 'events in November');
    ok(/No events logged in November( 2026)?\./.test(r.t), 'B. a month with none says so (' + flat(r.t) + ')');
    r = await ask('owner', 'what events are coming up?');
    ok(/Next: Poetry night/.test(r.t), 'B. no month named: the next event, as before (' + flat(r.t) + ')');
    r = await ask('clerk', 'How did event nights do in December?');
    ok(!/Events in December/.test(r.t), 'B. staff don\'t get the month\'s numbers');
  });

  await step('C', async () => {
    await go('#/money', 'owner');
    const first = flat(await page.locator('main .head').innerText());
    ok(/After income tax/.test(first), 'C. the after-tax line is there from the first draw (' + (first.match(/After income tax[^.]*/) || [''])[0] + ')');
    await page.waitForTimeout(3000);
    const t = flat(await page.locator('main .head .monthbasis').innerText());
    ok(/After income tax at your 28% Tax year rate: about \$[\d,]+ \(\$[\d,]+ is 28% of December's left, its share of the year's tax; the Jan 15 payment, \$[\d,]+, is figured from the whole year\)\./.test(t), 'C. says what its tax is (' + t + ')');
    await shot('month-p11-money');
  });

  await step('D', async () => {
    await go('#/moneyweek', 'owner');
    await page.selectOption('main select[aria-label="Which week"]', 'month');
    await page.waitForTimeout(500);
    const t = await main();
    ok(/Gift cards sold on the register \(not numbered\) \$150\.00/.test(t), 'D. register gift cards are listed (' + (t.match(/Gift cards sold on the register[^·]*·[^·]*/) || [''])[0] + ')');
  });

  await step('E', async () => {
    await go('#/money/close', 'owner');
    await page.waitForTimeout(2500);
    const btn = page.locator('main .monthclose .closebtn');
    ok((await btn.count()) === 1, 'E. Close December button');
    await btn.click();
    await page.waitForTimeout(300);
    const a = flat(await page.locator('main .closeask').innerText().catch(() => ''));
    ok(/^\d+ checks? not done \(.+\)\. Close anyway\?/.test(a), 'E. asks first (' + a + ')');
    ok(!(await page.evaluate(() => !!((SSApp.state().duties || {})[SSApp.state().site] || {}).closed?.['2026-12'])), 'E. not closed yet');
    await shot('month-p11-close');
    await page.locator('main .closeask button', { hasText: 'Close anyway' }).click();
    await page.waitForTimeout(500);
    ok(await page.evaluate(() => !!((SSApp.state().duties || {})[SSApp.state().site] || {}).closed?.['2026-12']), 'E. Close anyway closes it');
    await page.evaluate(() => {
      delete SSApp.state().duties[SSApp.state().site].closed['2026-12'];
      SSApp.save(true);
    });
  });

  await step('F', async () => {
    const keep = await page.evaluate(() => {
      const g = SSApp.state().gift[SSApp.state().site],
        k = g.cards;
      g.cards = [];
      return k;
    });
    await go('#/giftlist', 'owner');
    const t = await main();
    ok(/Owed on gift cards and store credit: \$150\.00 \(sold on the register\)/.test(t), 'F. "(sold on the register)" (' + (t.match(/Owed on gift cards[^)]*\)/) || [''])[0] + ')');
    await page.evaluate(k => {
      SSApp.state().gift[SSApp.state().site].cards = k;
      SSApp.save(true);
    }, keep);
  });

  await step('G', async () => {
    await go('#/books', 'owner');
    await page.waitForTimeout(1500);
    const t = await main();
    ok(/2026's income tax comes to from these numbers/.test(t) && !/moves before Dec 31 really pay off/.test(t), 'G. a closed year: no "moves before Dec 31"');
    ok(/Tax the write-offs save \(about 28% of Other write-offs \(with wages\); stock bought is not in it\)/.test(t), 'G. the write-offs line says what it counts');
  });

  await step('H', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(),
        at = new Date('2027-01-01T15:00:00Z').toISOString();
      S.exp.push(
        { id: 'p11s1', site: '', date: '2027-01-01', cat: 'Supplies', amt: 62, payee: 'Paper Co', at, by: 'Casey Test' },
        { id: 'p11s2', site: '', date: '2027-01-01', cat: 'Supplies', amt: 62, payee: 'Paper Co', at, by: 'Casey Test' },
      );
      SSApp.save(true);
    });
    await go('#/moneyweek', 'owner');
    const t = flat(await page.locator('main .mwstray').innerText().catch(() => ''));
    ok(/2 expenses \(\$124\.00\) have no store \(1 looks like a copy\)/.test(t), 'H. the copy is counted (' + t.slice(0, 120) + ')');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp = S.exp.filter(x => !/^p11s/.test(x.id));
      SSApp.save(true);
    });
  });

  await step('I', async () => {
    await go('#/money', 'owner');
    const more = page.locator('main details.areamore');
    ok((await more.count()) === 1, 'I. Money has More (N)');
    await more.locator('summary').click();
    await page.waitForTimeout(200);
    await go('#/payroll', 'owner');
    await go('#/money', 'owner');
    ok(await page.locator('main details.areamore').evaluate(d => d.open), 'I. still open after going back');
  });

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  done();
})();
