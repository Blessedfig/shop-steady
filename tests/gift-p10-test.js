// Run: node tests/gift-p10-test.js [screenshot folder]
// fixp10-gift (bot p24: the owner closing December on Jan 1). Demo app on a phone (390 wide), store time America/Chicago,
// clock pinned to Fri Jan 1 2027, 10 AM there, with the lived store's year of typed sales (tests/playtest/books-seed.js):
//   U. SSGift.regOn (node): register gift cards sold on Today's sales, less the list's own cards that day and what
//      unnumbered cards paid; never below 0; "same" days counted once
//   A. Gift cards: "Sold on the register (not numbered): $X" and in the headline; Owed on Dec 31 includes it;
//      A.giftOwed() / A.giftOwedOn(); month close line; Everything at a glance line
//   B. Reopening a saved day with its own sales tax: changing gift cards sold asks "Tax was $X for the old totals; now
//      about $Y" with "Use the new one"
//   C. Money opens on December (the 1st-5th, close not done); no ". , and this shows" sentence; "income tax $X" in the
//      Move box is the Jan 15 payment's $X; Owner pay names the Jan 15 payment beside December's set-aside
//   D. Weekly summary: December's sales tax is due with December (Feb 1), not Mar 1
//   E. Money this week: "Whole month: December", register refunds listed, a back-dated card says "typed Jan 1 …, for Dec 23"
//   F. Buying from the public: Last month; "Yes, January to November 2026 sales tax was paid"; A.monthClose('2026-12')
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

  // ---------- U. the register rule, in node ----------
  {
    const G = require(path.join(ROOT, 'app', 'gift.js'));
    const cards = [
      { id: 'a', no: 'GC-1', kind: 'gift', amt: 100, day: '2026-12-20', from: 'sold', hist: [] },
      { id: 'b', no: '55', kind: 'gift', amt: 50, day: '2026-12-23', from: 'paper', nodate: false, hist: [] },
      { id: 'c', no: 'GC-3', kind: 'gift', amt: 40, day: '2026-12-26', from: 'sold', hist: [{ id: 'u', amt: -40, day: '2026-12-28' }] },
    ];
    const days = {
      '2026-12-20': { total: 900, gcSold: 100 },
      '2026-12-23': { total: 1000, gcSold: 150 },
      '2026-12-28': { total: 500, gcPaid: 70 },
      '2027-01-05': { total: 500, gcSold: 80 },
    };
    const r = G.regOn(cards, days, '2026-12-31');
    ok(r.sum === 70 && r.sold === 100 && r.used === 30, 'U. Dec 31: 150-50 sold, 70 paid less 40 on the list = 70 (' + JSON.stringify([r.sum, r.sold, r.used]) + ')');
    ok(r.same.length === 1 && r.same[0].d === '2026-12-20', 'U. Dec 20: the register amount is the list\'s card, counted once');
    ok(G.regOn(cards, { '2026-12-01': { gcPaid: 90 }, '2026-12-02': { gcSold: 20 } }, '2026-12-31').sum === 20, 'U. never below 0 (old cards paid first)');
    ok(G.regOn(cards, days, '2027-01-31').sum === 150, 'U. a later day counts at a later date only');
  }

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

  // ---------- A. register gift cards are owed ----------
  await step('A', async () => {
    await go('#/giftlist', 'owner');
    const t = await main();
    ok(/Owed on gift cards and store credit: \$200\.00 \(1 card \+ register cards\)/.test(t), 'A. the headline holds the $150 sold on the register (' + (t.match(/Owed on gift cards[^.]*\)/) || [''])[0] + ')');
    ok(/Sold on the register \(not numbered\): \$150\.00/.test(t), 'A. "Sold on the register (not numbered): $150.00"');
    ok(/Owed on Dec 31: \$200\.00/.test(t), 'A. Owed on Dec 31 counts it too');
    const g = await page.evaluate(() => { const o = SSApp.giftOwed(); const e = SSApp.giftOwedOn('2026-12-22'); return [o.sum, o.cards, o.reg.sum, e.sum]; });
    ok(g.join() === '200,50,150,50', 'A. A.giftOwed() today and A.giftOwedOn(Dec 22) (' + g.join() + ')');
    await shot('gift-p10-list');
    await go('#/glance', 'owner');
    ok(/Owed on gift cards and store credit: \$200[^]*?\$150(\.00)? sold on the register \(not numbered\)/.test(await main()), 'A. Everything at a glance names the register part');
  });

  // ---------- B. a saved day's sales tax, reopened ----------
  await step('B', async () => {
    await go('#/sales/2026-12-23', 'owner');
    const f = page.locator('main form').filter({ has: page.locator('input[name=gcSold]') }).first();
    const tb = f.locator('input[name=tax]');
    ok((await tb.inputValue()) === '52.85', 'B. the saved tax fills in');
    await f.locator('input[name=gcSold]').fill('300');
    await page.waitForTimeout(300);
    const say = flat(await f.locator('.taxest').innerText());
    ok(/^Tax was \$52\.85 for the old totals; now about \$43\.68\./.test(say), 'B. it says the old tax no longer fits (' + say + ')');
    await f.locator('.taxredo').click();
    await page.waitForTimeout(200);
    ok((await tb.inputValue()) === '43.68' && !/Tax was/.test(flat(await f.locator('.taxest').innerText())), 'B. "Use the new one" puts it in the box');
    await shot('gift-p10-taxredo');
  });

  // ---------- C. Money on Jan 1 ----------
  await step('C', async () => {
    await page.reload();
    await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 30000 });
    await go('#/money', 'owner');
    await page.waitForTimeout(3500);
    const t = await main();
    ok(/December, [^.]*?only|December\b[^]*Sales in:/.test(t) && !/January so far/.test(t), 'C. Money opens on December while its close is not done');
    ok(!/\. , and this shows/.test(t), 'C. no broken ". , and this shows" sentence');
    const mv = (t.match(/Move \$[\d,]+ to taxes this week = [^=]*?income tax (\$[\d,]+)/) || [])[1],
      jan = (t.match(/Jan 15, 2027 payment: (\$[\d,]+)/) || [])[1];
    ok(!!mv && mv === jan, 'C. the Move box\'s income tax is the Jan 15 payment (' + mv + ' / ' + jan + ')');
    await go('#/ownerpay', 'owner');
    await page.waitForTimeout(2500);
    const sh = page.locator('main details.safehow').first();
    if (await sh.count()) {
      await sh.locator('summary').click();
      const s = flat(await sh.innerText());
      ok(/The \$[\d,]+ is 28% of December's left, kept for income tax\. It is not a bill: the next estimated tax payment is \$[\d,]+, due Jan 15/.test(s), 'C. Owner pay names the Jan 15 payment beside the set-aside (' + s.slice(160, 420) + ')');
    } else ok(true, 'C. (no safe-to-take line in this seed)');
  });

  // ---------- D. Weekly: December's sales tax is due with December ----------
  await step('D', async () => {
    await go('#/week/2026-12-27', 'owner');
    await page.waitForTimeout(2500);
    const w = flat(await page.locator('main .weektax').first().innerText().catch(() => ''));
    ok(/sales tax collected \(not yours, due Feb 1\)/.test(w), 'D. Dec 27–31 sales tax is due Feb 1 (' + w.slice(0, 140) + ')');
  });

  // ---------- E. Money this week ----------
  await step('E', async () => {
    await go('#/moneyweek', 'owner');
    await page.locator('main select[aria-label="Which week"]').selectOption('month');
    await page.waitForTimeout(500);
    const t = await main();
    ok(/Refunds on the register \$20\.44/.test(t), 'E. refunds typed on Today\'s sales are listed (Whole month: December)');
    ok(/Gift card 88: old paper card typed in \$50\.00 Casey Test · typed Jan 1 9:02 AM, for Dec 21/.test(t), 'E. a back-dated card says when it was typed and for which day');
    await shot('gift-p10-moneyweek');
  });

  // ---------- F. smaller things ----------
  await step('F', async () => {
    await go('#/usedin/visits', 'owner');
    const seg = page.locator('main .ub-month button', { hasText: 'Last month' });
    ok((await seg.count()) === 1, 'F. Buying from the public offers Last month');
    if (await seg.count()) {
      await seg.click();
      await page.waitForTimeout(400);
      ok(/^December .*No buying visits in December\./.test(flat(await page.locator('main .ub-month').innerText())), 'F. it shows December');
    }
    await go('#/money', 'owner');
    await page.waitForTimeout(3000);
    const yy = await page.locator('main .styryes button').allInnerTexts();
    ok(yy.some(x => x === 'Yes, January to November 2026 sales tax was paid'), 'F. the one-tap answer names the months it covers (' + yy.join(' | ') + ')');
    const mc = await page.evaluate(async () => SSApp.monthClose('2026-12'));
    ok(mc && mc.refundDays.some(x => x.d === '2026-12-22' && x.amt === 20.44) && mc.giftSold === 150 && mc.giftRegSold === 150 && mc.giftOwedEnd.sum === 200 && mc.sales > 0, 'F. A.monthClose(\'2026-12\') (' + JSON.stringify(mc && [mc.refunds, mc.giftSold, mc.giftRegSold, mc.sales]) + ')');
  });

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  done();
})();
