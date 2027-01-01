// Run: node tests/money-p4-test.js [screenshot folder]
// fixp4 money (Jan 1 pass 4 bot p09, owner closing December 2026 on New Year's Day). Demo store, Wisconsin, clock
// pinned to Fri Jan 1 2027 20:00 (local).
//   1. Can I pay my bills? uses the saved pay schedule's paydays (twice a month, payday on the last day), and skips a
//      period marked paid; with a usual week typed, each payday pays its own period's days.
//   2. "Yes, all of 2026" on Jan 1 records the 3 estimates paid (amount not entered), the question goes away and Money
//      has one figure; the "Move $X to taxes" box says what is in it.
//   3. "Safe to take for December" on Owner pay and the month close, with "Record this draw"; Ask the app answers it.
//   4. Gift cards and store credit owed on Dec 31 (from the card history) on the close, the list and the month file.
//   5. Marked paid outside the app: Expenses for the period next to the hours; "Pay through Dec 31, 2026 is in Expenses".
//   6. A period whose payday was yesterday, not marked paid, is still the one to pay.
//   7. December closed: Money's top says so on Jan 1; the Year-end summary opens 2026 in early January.
//   8. "Something here confusing?" tells the owner it is saved to their own list.
//   9. The sales tax to pay card says the tax is rounded each day.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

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
const flat = x =>
  String(x || '')
    .replace(/\s+/g, ' ')
    .trim();

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async when => {
    const ctx = await b.newContext({
      serviceWorkers: 'block',
      viewport: { width: 390, height: 844 },
      acceptDownloads: true,
    });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url());
      let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (f.endsWith('/')) f += 'index.html';
      f = path.join(ROOT, f);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({
        status: 200,
        body: fs.readFileSync(f),
        contentType: types[path.extname(f)] || 'application/octet-stream',
      });
    });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(e.message));
    page.on('dialog', d => d.accept());
    await page.clock.install({ time: when });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(
      () =>
        window.SSApp &&
        SSApp.allLoaded &&
        SSApp.allLoaded() &&
        SSApp.daySales &&
        SSApp.books &&
        window.SSShifts &&
        SSApp.payroll &&
        SSApp.cashCushion &&
        SSApp.giftOwedOn,
      null,
      { timeout: 60000 },
    );
    await page.evaluate(async () => {
      await SSShifts.ensure();
      if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
      await SSApp.facts.set('business.state', 'wisconsin');
    });
    return page;
  };
  const JAN1 = new Date(2027, 0, 1, 20);
  let page = await open(JAN1);
  const go = async (hash, tier, wait) => {
    await page.evaluate(
      ([hs, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(wait || 1500);
  };
  const text = async s =>
    flat(
      await page
        .locator(s || 'main')
        .first()
        .innerText()
        .catch(() => ''),
    );
  const shot = async (n, sel) => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    if (sel)
      await page
        .locator(sel)
        .first()
        .screenshot({ path: path.join(OUT, n + '.png') })
        .catch(() => {});
    else await page.screenshot({ path: path.join(OUT, n + '.png') });
  };
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  // twice a month, payday on the period's last day, saved Jan 1
  const semi = () =>
    page.evaluate(() => {
      const S = SSApp.state();
      S.pay = S.pay || {};
      S.pay.period = { freq: 'semimonthly', anchor: '2026-12-01', lag: 0, at: '2027-01-01', ok: true };
      delete S.payPer;
      S.payroll = S.payroll || {};
      S.payroll.outside = [];
      S.payroll.runs = [];
      SSApp.save(true);
    });

  // ---------- 1. the forecast's paydays ----------
  await step('1', async () => {
    await semi();
    const f = await page.evaluate(() => {
      const S = SSApp.state();
      S.cashflow = S.cashflow || {};
      S.cashflow[S.site] = Object.assign({}, S.cashflow[S.site], { bank: 10000, payroll: 700 });
      S.payroll.outside = [{ site: S.site, start: '2026-12-16', end: '2026-12-31', on: '2026-12-31', by: 'Owner' }];
      SSApp.save(true);
      return SSApp.cashForecast()
        .events.filter(e => e.pay)
        .map(e => [e.d, e.amt]);
    });
    ok(f.length && f[0][0] === '2027-01-15', '1. the first payday is Jan 15, not Jan 1: ' + JSON.stringify(f.slice(0, 3)));
    ok(!f.some(x => x[0] === '2027-01-01' || x[0] === '2027-01-29'), '1. no every-two-weeks Fridays (Jan 1, Jan 29)');
    ok(f[0][1] === 1500, '1. Jan 1-15 pays 15 days of a $700 week: ' + f[0][1]);
    await go('#/cashflow', 'owner', 3000);
    const t = await text();
    ok(/Payroll/.test(t) && !/Jan 1\b[^,]*Payroll/.test(t), '1. the cash forecast screen draws');
  });

  // ---------- 2. "Yes, all of 2026" ----------
  await step('2', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.cashflow[S.site].taxPct = 5.5;
      S.cashflow[S.site].days = Object.assign({}, S.cashflow[S.site].days, {
        '2026-12-05': { total: 1055, tax: 55 },
        '2027-01-01': { total: 211, tax: 11 },
      });
      SSApp.save(true);
    });
    await go('#/money', 'owner', 6000);
    const yes = page.locator('main .yrask button', { hasText: 'Yes, all of 2026' });
    ok((await yes.count()) === 1, '2. Money asks "Did you pay 2026\'s taxes?"');
    ok(/Did you pay 2026's taxes\?/.test(await text('main .yrask')), '2. it asks about paying 2026, not filing it (not due yet)');
    await yes.click();
    await page.waitForTimeout(600);
    const sv = page.locator('main .yessave');
    ok((await sv.count()) === 1, '2. the amounts boxes show first (empty: amount not entered)');
    await sv.click();
    await page.waitForTimeout(5000);
    const est = await page.evaluate(() => (SSApp.state().payroll.est || []).filter(x => x.y === 2026));
    ok(est.length === 3 && est.every(x => x.noAmt), '2. the 3 estimates are recorded paid, amount not entered: ' + est.length);
    const t = await text();
    ok(!/Did you pay 2026's taxes/.test(t), '2. the question does not come back');
    ok(!/Not recorded yet: did you pay this/.test(t), '2. no estimate row says Not recorded');
    const mv = await text('main .samove');
    ok(/Move \$[\d,]+ to taxes this week = sales tax \$[\d,]+ \+ income tax \$[\d,]+/.test(mv), '2. the Move box says what is in it: ' + mv);
    const inc = (mv.match(/income tax \$([\d,]+)/) || [])[1];
    ok(inc && new RegExp('Jan 15, 2027 payment: \\$' + inc).test(t), '2. its income tax part is the Jan 15 payment ($' + inc + ')');
    ok(/\(tax rounded each day\)/.test(await text('main')), '9. the sales tax to pay card says the tax is rounded each day');
    await shot('p4-money-yes', 'main .samove');
  });

  // ---------- 3. safe to take ----------
  await step('3', async () => {
    await go('#/ownerpay', 'owner', 5000);
    await page.locator('main .safehow summary').click();
    const t = await text('main .safetake');
    const m = t.match(/Safe to take for December: \$([\d,]+) = (?:left|profit) \$([\d,]+) − \$([\d,]+) December's income tax set-aside − \$([\d,]+) cushion/);
    ok(m, '3. Owner pay says "Safe to take for December": ' + t.slice(0, 200));
    if (m) {
      const n = s => +s.replace(/,/g, '');
      ok(Math.abs(n(m[2]) - n(m[3]) - n(m[4]) - n(m[1])) <= 1, '3. it adds up: ' + m.slice(1).join(' / '));
      const c = await page.evaluate(() => SSApp.cashCushion(30).amt);
      ok(n(m[4]) === c, '3. the cushion is the forecast\'s 30 days of bills and pay (' + c + ')');
    }
    ok(/rough guide/i.test(t), '3. it says it is a rough guide');
    await shot('p4-safe', 'main .safetake');
    await page.locator('main .safedraw').click();
    await page.waitForTimeout(1500);
    const v = await page.locator('main input[name="a"]').first().inputValue();
    ok(m && v === m[1].replace(/,/g, ''), '3. Record this draw fills the draw amount: ' + v);
    // Ask the app
    await go('#/home', 'owner', 2500);
    await page.locator('main form.askline input').fill('how much can I take home this month');
    await page.locator('main form.askline .askline-go').click();
    await page.waitForTimeout(3000);
    const a = await text('.junesheet .junelog');
    ok(/Safe to take for December: \$[\d,]+ = (left|profit)/.test(a), '3. Ask the app answers with the same line');
    await go('#/home', 'manager', 2000);
    const r = await page.evaluate(() => SSApp.daySales.safeTake());
    ok(r === null, '3. a manager gets no safe-to-take figure');
  });

  // ---------- 4, 7. gift cards owed on Dec 31, December closed ----------
  await step('4', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.gift = S.gift || {};
      S.gift[S.site] = {
        set: {},
        cards: [
          { id: 'p4g1', no: 'GC-4001', kind: 'gift', amt: 50, day: '2026-12-10', from: 'sold', by: 'Sam', at: '2026-12-10T15:00:00Z', hist: [{ id: 'u1', day: '2027-01-01', amt: -20 }] },
          { id: 'p4g2', no: 'SC-4002', kind: 'credit', amt: 12.5, day: '2026-11-02', from: 'return', by: 'Sam', at: '2026-11-02T15:00:00Z', hist: [] },
          { id: 'p4g3', no: 'GC-4003', kind: 'gift', amt: 30, day: '2027-01-01', from: 'sold', by: 'Sam', at: '2027-01-01T15:00:00Z', hist: [] },
        ],
      };
      SSApp.save(true);
    });
    const o = await page.evaluate(() => SSApp.giftOwedOn('2026-12-31'));
    ok(o && o.sum === 62.5 && o.n === 2, '4. owed on Dec 31 from the history: ' + JSON.stringify(o));
    await go('#/giftlist', 'manager', 2500);
    ok(/Owed on Dec 31: \$62\.50/.test(await text()), '4. the gift card list says "Owed on Dec 31: $62.50"');
    // the month file
    await go('#/money', 'owner', 3000);
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }),
      page.evaluate(() => SSApp.books.monthCsv('2026-12')),
    ]);
    const csv = fs.readFileSync(await dl.path(), 'utf8');
    ok(/Gift cards and store credit on 2026-12-31",?"?62\.50|Gift cards and store credit on 2026-12-31,62\.50/.test(csv), '4. the December file has the owed line');
    // close December, then Money's top
    await page.evaluate(() => {
      const S = SSApp.state();
      S.duties = S.duties || {};
      const d = (S.duties[S.site] = S.duties[S.site] || {});
      d.closed = Object.assign({}, d.closed, { '2026-12': { month: '2026-12', at: '2027-01-01T19:00:00Z', by: 'Owner' } });
      SSApp.save(true);
    });
    await go('#/money', 'owner', 5000);
    const top = await text('main .closedtop');
    ok(/December closed: left \$[\d,]+/.test(top) && /See December/.test(top), '7. Money says "December closed: left $X": ' + top);
    await page.locator('main .closedtop button').click();
    await page.waitForTimeout(4000);
    const cl = await text('main .monthclose');
    ok(/December is closed/.test(cl), '7. See December opens the closed month');
    ok(/Gift cards and store credit owed on Dec 31: \$62\.50/.test(cl), '4. the month close says what gift cards owed on Dec 31');
    ok(/Safe to take for December|Nothing safe to take for December/.test(cl), '3. the month close has the safe-to-take line');
    await shot('p4-closed', 'main .monthclose');
    await go('#/taxsum', 'owner', 4000);
    ok(/Your 2026 in numbers/.test(await text()), '7. the Year-end summary opens 2026 on Jan 1');
  });

  // ---------- 5, 6. pay marked paid outside the app; payday yesterday ----------
  await step('5', async () => {
    await semi();
    const due = await page.evaluate(() => SSApp.payPeriods.duePeriod());
    ok(due.start === '2026-12-16', '6. payday yesterday, not marked paid: Dec 16-31 is still the one to pay (' + due.start + ')');
    await page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site;
      const T = S.shifts.team[site].filter(x => x.tier !== 'owner');
      S.shifts.punches[site] = [
        { id: 'p4a', pid: T[0].id, who: T[0].n, in: '2026-12-21T09:00:00', out: '2026-12-21T17:00:00', brk: 0 },
      ];
      S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll');
      S.exp.push({ id: 'p4pay', site, date: '2026-12-31', cat: 'Payroll', amt: 1883.25, payee: 'Payroll service', status: 'ok' });
      S.payroll.outside = [{ site, start: '2026-12-16', end: '2026-12-31', on: '2026-12-31', by: 'Owner' }];
      SSApp.save(true);
    });
    const due2 = await page.evaluate(() => SSApp.payPeriods.duePeriod());
    ok(due2.start === '2027-01-01', '6. once it is marked paid, the period now is the one to pay');
    await go('#/payroll/per.2026-12-16', 'owner', 4000);
    const t = await text();
    ok(/Expenses show \$1,883\.25 paid for this period; hours say \$[\d,.]+ .*Check it\./.test(t), '5. Expenses and hours are compared');
    ok(/Pay through Dec 31, 2026 is in Expenses/.test(t) && !/not in Expenses yet/.test(t), '5. "Pay through Dec 31, 2026 is in Expenses"');
    await shot('p4-outside', 'main .outsidecard');
  });

  // ---------- 8. something here confusing ----------
  await step('8', async () => {
    await go('#/money', 'owner', 3000);
    await page.locator('.confusedbtn').first().click();
    await page.waitForTimeout(300);
    const c = await text('.confusedcard');
    ok(/Saved to your own list/.test(c) && !/goes to the owner/.test(c), '8. the owner is told it is saved to their own list');
    await go('#/home', 'staff', 2000);
    const btn = page.locator('.confusedbtn').first();
    if (await btn.count()) {
      await btn.click();
      await page.waitForTimeout(300);
      ok(/goes to the owner/.test(await text('.confusedcard')), '8. staff are still told it goes to the owner');
    }
  });

  if (errs.length) ok(false, 'page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
