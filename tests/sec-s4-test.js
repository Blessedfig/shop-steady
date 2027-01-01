// Run: node tests/sec-s4-test.js [screenshot folder]
// Security read on v447 (Jan 1 2027), the app side; the database side is tests/sql/sec-s4-test.sql. Demo app, clock pinned
// to Thu Dec 31 2026, 11 AM:
//   A. used books, cash: one person's cash buys in a day have a limit too (starter: twice the visit limit); over it, the
//      visit goes to the owner for an OK; the owner sets the day limit, others see it
//   B. used books, store credit over the new-card limit waits for a manager's or the owner's PIN; a manager saves it
//   C. cash paid out for used books carries its visit's id; the drawer history tells managers and the owner when a
//      payout matches no visit ("not from a visit")
//   D. events: below manager there is no Remove for sign-ups; a manager's removal of a sign-up or an event leaves a mark
//      (who, when, what it was) and the lists no longer show it
//   E. an over-limit refund says who answered: the owner, a manager by name, or nobody yet
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.log('SKIP browser part (no Playwright)');
    return done();
  }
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
  const b = await chromium.launch();
  const c = await b.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: OUT ? 2 : 1,
    serviceWorkers: 'block',
  });
  await c.route('https://shop.test/**', rt => {
    const u = new URL(rt.request().url());
    let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q);
    if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({
      status: 200,
      body: fs.readFileSync(fl),
      contentType: types[path.extname(fl)] || 'application/octet-stream',
    });
  });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(),
    errs = [];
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
  const txt = () => page.locator('main').innerText();
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, {
    timeout: 60000,
  });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  const me = await page.evaluate(() => {
    const S = SSApp.state();
    S.tier = 'staff';
    SSApp.save(true);
    return SSApp.me();
  });
  // a pile of used books priced today; the drawer on, with Quick close
  const fresh = n =>
    page.evaluate(
      ([k, who]) => {
        const S = SSApp.state(),
          now = new Date().toISOString();
        S.usedin = S.usedin || {};
        S.usedin[S.site] = { lines: [], visits: [] };
        for (let i = 0; i < k; i++)
          S.usedin[S.site].lines.push({
            id: 'l' + i,
            kind: 'used',
            status: 'pile',
            code: 'U97800000000' + i,
            title: 'Book ' + i,
            cond: 'G',
            price: 6,
            qty: 1,
            by: who,
            at: now,
          });
        SSApp.setDrawer(true);
        S.till = S.till || {};
        S.till.trained = S.till.trained || {};
        S.till.trained[who] = true; // fixp6: cash from the drawer needs cash training
        S.till.sites = S.till.sites || {};
        S.till.sites[S.site] = { float: 150, cap: 300, allow: 5, mode: 'quick', sessions: [], outLater: [] };
        localStorage.removeItem('ss-ubcash');
        SSApp.save(true);
      },
      [n, me],
    );
  const visitBox = () => page.locator('#ub-visit');
  const visits = () => page.evaluate(() => SSApp.state().usedin[SSApp.state().site].visits);
  // fixp11: one book ticked; the others are kept in the pile (unticked books of a visit go back to the seller on save)
  const tickFirst = async () => {
    const det = visitBox().locator('.ub-earlier');
    if ((await det.count()) && !(await det.evaluate(d => d.open))) await det.locator('summary').click();
    const boxes = visitBox().locator('.ub-vbooks input[type=checkbox]');
    const n = await boxes.count();
    for (let i = 0; i < n; i++) await boxes.nth(i).setChecked(i === 0);
    const keeps = visitBox().getByRole('button', { name: 'Keep in the pile' });
    while (await keeps.count()) await keeps.first().click();
  };
  // one visit: tick the first waiting book, a seller, a deal and an amount, then the save button
  const buy = async (deal, amt) => {
    await go('#/usedin/buy', 'staff');
    await tickFirst();
    // pass 7/8: the visit draft is kept per person (B left a store credit draft), so the deal is picked every time
    await visitBox()
      .getByRole('radio', { name: deal === 'credit' ? 'Store credit' : 'Cash' })
      .click();
    await visitBox().getByLabel("Seller's name").fill('Pat Example');
    await visitBox().getByLabel('Amount').fill(String(amt));
    await page.waitForTimeout(100);
  };

  await step('A', async () => {
    await fresh(4);
    await buy('cash', 20);
    ok(
      /Up to \$20\.00 cash per visit is yours to pay \(starter limit; the owner can change it\)\. Up to \$40\.00 a day in all\./.test(
        await visitBox().innerText(),
      ),
      'A. the per-visit and per-day limits are said plainly',
    );
    await visitBox().getByRole('button', { name: 'Save the visit' }).click();
    await page.waitForTimeout(400);
    await buy('cash', 20);
    await visitBox().getByRole('button', { name: 'Save the visit' }).click();
    await page.waitForTimeout(400);
    let v = await visits();
    ok(v.length === 2 && v.every(x => x.status === 'done'), 'A. two $20 buys: both paid');
    // what the database hands back to a Front desk login has no money on a visit: this device remembers its own
    await page.evaluate(() => {
      SSApp.state().usedin[SSApp.state().site].visits.forEach(x => delete x.cost);
      SSApp.save(true);
    });
    await buy('cash', 20);
    const t = await visitBox().innerText();
    ok(
      /Over your day limit: \$40\.00 paid today and \$20\.00 more is over \$40\.00\. Send it to the owner for an OK first\./.test(
        t,
      ),
      'A. a third $20 buy is over the day limit (' + (t.match(/Over your[^\n]*/) || [''])[0] + ')',
    );
    await shot('sec-s4-1-day-limit');
    await visitBox()
      .getByRole('button', { name: /Save the visit: it goes to the owner for an OK/ })
      .click();
    await page.waitForTimeout(400);
    v = await visits();
    ok(
      v[0].status === 'ask' &&
        /a day/.test(await page.evaluate(() => JSON.stringify(SSApp.knowMine ? SSApp.knowMine().slice(-1) : ''))),
      "A. it waits for the owner's OK, and the ask names the day limit",
    );
    await go('#/usedin', 'owner');
    const day = page.getByLabel('Cash one person may pay in a day');
    ok(
      (await day.count()) === 1 && (await day.inputValue()) === '40' && !(await day.isDisabled()),
      'A. the owner sees the day limit ($40 starter) and can change it',
    );
    await go('#/usedin', 'staff');
    ok((await day.count()) === 0 || (await day.isDisabled()), "A. others can't change it");
  });

  await step('B', async () => {
    await fresh(2);
    await buy('credit', 250);
    ok(
      /Over \$200\.00 in store credit: a manager or the owner types their PIN when you save\./.test(
        await visitBox().innerText(),
      ),
      'B. store credit over $200 says a PIN is needed',
    );
    await visitBox().getByRole('button', { name: 'Save the visit' }).click();
    await page.waitForTimeout(300);
    ok(await page.locator('main .cl-offask').isVisible(), "B. saving asks for a manager's PIN");
    ok((await visits()).length === 0, 'B. nothing saved before the PIN');
    await shot('sec-s4-2-credit-pin');
    await go('#/usedin/buy', 'manager');
    await tickFirst();
    await visitBox().getByRole('radio', { name: 'Store credit' }).click();
    await visitBox().getByLabel("Seller's name").fill('Pat Example');
    await visitBox().getByLabel('Amount').fill('250');
    await visitBox().getByRole('button', { name: 'Save the visit' }).click();
    await page.waitForTimeout(400);
    const v = await visits();
    ok(v.length === 1 && v[0].status === 'done' && v[0].cost.credit === 250, 'B. a manager saves it without a PIN');
  });

  await step('C', async () => {
    await fresh(1);
    await buy('cash', 5);
    await visitBox().getByRole('button', { name: 'Save the visit' }).click();
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const S = SSApp.state();
      return { v: S.usedin[S.site].visits[0], later: S.till.sites[S.site].outLater };
    });
    ok(
      r.later.length === 1 && r.later[0].visit === r.v.id && r.later[0].amt === 5,
      "C. the waiting payout carries its visit's id",
    );
    // a closed count with one payout that matches the visit and one that matches none
    await page.evaluate(vid => {
      const S = SSApp.state(),
        st = S.till.sites[S.site],
        at = new Date(Date.now() - 36e5).toISOString();
      st.outLater = [];
      st.sessions.push({
        id: 'qc1',
        site: S.site,
        who: 'Kay',
        quick: true,
        inAt: at,
        inTotal: 150,
        inWant: 150,
        sales: 50,
        refunds: 0,
        outTotal: 186,
        left: 150,
        toSafe: 36,
        closeAt: at,
        closedBy: 'Kay',
        expected: 186,
        diff: 0,
        events: [
          { id: 'e1', k: 'payout', amt: 5, visit: vid, at, by: 'Kay' },
          { id: 'e2', k: 'payout', amt: 9, visit: 'nope', at, by: 'Kay' },
        ],
      });
      SSApp.save(true);
    }, r.v.id);
    await go('#/till', 'owner');
    ok(
      /Paid out \$9\.00 for used books: not from a visit\./.test(await txt()),
      'C. the owner sees the payout that matches no visit',
    );
    await shot('sec-s4-3-not-from-a-visit');
  });

  await step('D', async () => {
    const id = await page.evaluate(() => {
      const S = SSApp.state();
      S.events = (S.events || []).filter(x => x.id !== 'evs4');
      S.events.push({
        id: 'evs4',
        site: S.site,
        plan: true,
        title: 'Story time s4',
        kind: 'story',
        date: '2027-01-09',
        start: '10:00',
        people: 0,
        partners: [],
        raised: 0,
        hours: 0,
        by: 'Max',
        signups: [
          { id: 's1', n: 'Ann Sample', qty: 1, by: 'Someone' },
          { id: 's2', n: 'Bo Sample', qty: 1, by: SSApp.me() },
        ],
      });
      SSApp.save(true);
      return 'evs4';
    });
    await go('#/signups/' + id, 'staff');
    let card = page.locator('main .evsignups');
    ok(
      (await card.getByRole('button', { name: 'Remove' }).count()) === 0,
      'D. Front desk: no Remove, not even on their own sign-up',
    );
    ok(
      /Added someone by mistake\? A manager can take them off\./.test(await card.innerText()),
      'D. Front desk is told who can',
    );
    await go('#/events/' + id, 'lead');
    ok(
      (await page.locator('main .evsignups').getByRole('button', { name: 'Remove' }).count()) === 0,
      'D. a shift lead: no Remove either',
    );
    await go('#/events/' + id, 'manager');
    card = page.locator('main .evsignups');
    await card.locator('li', { hasText: 'Ann Sample' }).getByRole('button', { name: 'Remove' }).click();
    await page.waitForTimeout(400);
    let e = await page.evaluate(() => SSApp.state().events.find(x => x.id === 'evs4'));
    ok(
      e.signups.length === 1 && e.out.length === 1 && e.out[0].id === 's1' && e.out[0].gone && e.out[0].gone.by,
      'D. a manager takes a sign-up off: it moves to the event\'s "out" list with who and when',
    );
    await page.locator('main details.evedit summary').click();
    await page.getByRole('button', { name: 'Remove this event' }).click();
    await page.waitForTimeout(500);
    e = await page.evaluate(() => SSApp.state().events.find(x => x.id === 'evs4'));
    ok(
      e && e.gone && e.gone.by && e.was && e.was.title === 'Story time s4' && !('site' in e),
      'D. a removed event stays as a mark (who, when, what it was) with no store on it',
    );
    await go('#/events', 'manager');
    ok(!/Story time s4/.test(await txt()), 'D. the list no longer shows it');
    await go('#/signups', 'staff');
    ok(!/Story time s4/.test(await txt()), 'D. nor does the counter');
  });

  await step('E', async () => {
    const show = async o => {
      await page.evaluate(o => {
        const S = SSApp.state(),
          at = new Date().toISOString();
        S.tier = 'staff';
        S.handbook[S.site].awayLog = [
          {
            id: 'rs4',
            sit: 'refund',
            amt: 64,
            ok: false,
            lim: 25,
            how: 'full',
            paid: 'card',
            at,
            sent: at,
            by: SSApp.me(),
            askId: 'qs4',
          },
        ];
        const k = (S.knowhow = S.knowhow || {});
        k.asks = [
          Object.assign({ id: 'qs4', site: S.site, q: 'TODAY: Refund: $64.00 asked', by: SSApp.me(), at }, o),
        ].concat((k.asks || []).filter(x => x.id !== 'qs4'));
        SSApp.save(true);
      }, o);
      await go('#/ringup', 'staff');
      await go('#/away/refund', 'staff');
      return (await page.locator('main .refundwait').innerText()).replace(/\s+/g, ' ');
    };
    const re = { done: 'reply', reply: 'Yes please', repliedAt: '2026-12-31T17:00:00Z' };
    ok(
      /^The owner answered: .*Their answer: Yes please/.test(await show({ ...re, repliedBy: 'Pat', ansRank: 4 })),
      "E. the owner's answer shows as theirs",
    );
    ok(
      /^Max answered: /.test(await show({ ...re, repliedBy: 'Max', ansRank: 3 })),
      "E. a manager's answer has their name",
    );
    ok(
      /^Not answered by the owner: .*Closed by Kim: Yes please/.test(
        await show({ ...re, repliedBy: 'Kim', ansRank: 1 }),
      ),
      'E. an ask its own person closed is not an answer',
    );
    ok(
      /^Waiting on the owner/.test(
        await show({ ...re, repliedBy: 'Pat', ansRank: 4, q: 'TODAY: Refund: $9.00 asked' }),
      ),
      'E. the answer to another ask does not show here',
    );
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  done();
})();
function done() {
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
}
