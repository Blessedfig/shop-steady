// Run: node tests/payroll-w34-test.js [screenshot folder]
// fixw34 (anchor 22: a07, a04, a03, a01): federal form amounts and the cash forecast.
//   1. (a07) Accountant files name only this store: the month CSV's first line has the store's name (or the legal
//      name once typed) and "Estimates from this app (not a filed return)"; no line says the app's name.
//   2. (a07) Form 940 counts the whole year's wages (before the app + pay runs here), up to $7,000 each; Form 941
//      and UCT-101 for the quarter show an amount.
//   3. (a07) The year payroll file has withholding, net, employer taxes, the paid-on date and wages before the app.
//   4. (a03) Money's set-aside line says "Plus payroll taxes: $X" doing payroll yourself.
//   5. (a03) Labor benchmark by kind: a salon at 35% is typical (40-50%), a shop at 20% is over (13-17%).
//   6. (a04) Cash forecast: no green check until rent and stock cost are answered; the lowest point is never above
//      today's bank balance.
//   7. (a04) Weekly Free to spend takes off January rent paid this week: "Paid out this week: ... paid early".
//   8. (a04) Sales tax for a month that is over shows in Needs you within 30 days of its due day: "File and mark paid ›".
//   9. (a01) Sales so far today: "$860.00 taken in ($817.00 yours after sales tax)".
//  10. (a01) Ohio: only Monthly or Twice a year; under the monthly line the guess is twice a year.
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
const flat = s => String(s || '').replace(/\s+/g, ' ').trim();

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    const fl = path.join(ROOT, f);
    if (!fs.existsSync(fl)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const dialogs = [];
  page.on('dialog', d => {
    dialogs.push(d.message());
    d.accept();
  });
  await page.clock.install({ time: new Date('2026-12-28T15:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales && SSApp.books.monthsOpen,
    null,
    { timeout: 20000 },
  );
  const go = async (hash, wait, tier) => {
    await page.evaluate(
      ([hs, t]) => {
        const S = SSApp.state();
        S.tier = t || 'owner';
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
      },
      [hash, tier],
    );
    await page.waitForTimeout(wait || 6000);
  };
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
  const text = async () => flat(await page.locator('main').innerText());
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const base = (o = {}) =>
    page.evaluate(async o => {
      const S = SSApp.state();
      S.site = 'main';
      S.tier = 'owner';
      await SSApp.facts.set('business.state', o.state || 'wisconsin');
      S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true }, type: o.type || 'bookstore' });
      delete S.mods.main;
      SSApp.save(true);
      SSApp.fillSwitchers && SSApp.fillSwitchers();
    }, o);

  const dl = async fn => {
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.evaluate(fn)]);
    return fs.readFileSync(await d.path(), 'utf8');
  };

  // ---------- 1. accountant files carry this store's names ----------
  await step('1', async () => {
    await base();
    const name = await page.evaluate(() => {
      delete SSApp.state().bizDemo;
      SSApp.save(true);
      return SSApp.setupOf('main').name;
    });
    const csv = await dl(() => SSApp.books.monthCsv('2026-11', 'main'));
    const l1 = csv.split('\n')[0];
    ok(l1.includes(name) && l1.includes('Estimates from this app (not a filed return)'), '1. first line: store name + note (' + l1 + ')');
    ok(!/Downtown Stube/i.test(csv), '1. no line names the app');
    await page.evaluate(() => {
      SSApp.state().bizDemo = { legal_name: 'Test Books LLC' };
      SSApp.save(true);
    });
    const l2 = (await dl(() => SSApp.books.monthCsv('2026-11', 'main'))).split('\n')[0];
    ok(l2.includes('Test Books LLC') && !l2.includes('Downtown'), '1. legal name once typed (' + l2 + ')');
    await page.evaluate(() => {
      delete SSApp.state().bizDemo;
      SSApp.save(true);
    });
  });

  // a store doing payroll itself: Sam paid $9,000 before the app, Max $2,000; one run here of $450 each
  const payroll = () =>
    page.evaluate(() => {
      const S = SSApp.state(),
        team = S.shifts.team.main.filter(x => x.tier !== 'owner'),
        [sam, max] = team;
      S.exp = (S.exp || []).filter(x => x.cat !== 'Payroll');
      S.payroll = {
        settings: { provider: 'self', picked: true, sui: 3.05 },
        runs: [],
        people: { [sam.id]: { before: { 2026: 9000 } }, [max.id]: { before: { 2026: 2000 } } },
        ytdSet: { 'main:2026': '2026-12-20' },
        check: {},
      };
      S.payroll.runs.push({
        id: 'run-w34', site: 'main', start: '2026-12-01', end: '2026-12-15', payday: '2026-12-18', provider: 'self',
        status: 'paid', paid: { gross: 900, tax: 90, on: '2026-12-21' },
        rows: [
          { id: sam.id, n: sam.n, name: 'Sam', rate: 15, reg: 1800, ot: 0, gross: 450, wh: { fit: 30, sit: 12, fica: 34.43, other: 0 }, whOk: true },
          { id: max.id, n: max.n, name: 'Max', rate: 15, reg: 1800, ot: 0, gross: 450 },
        ],
      });
      SSApp.save(true);
      return SSApp.payroll.taxDue().map(e => e.say(e.amt, e));
    });

  // ---------- 2. Form 940 / 941 / UCT-101 amounts ----------
  await step('2', async () => {
    await base();
    const r = await payroll();
    // 940: Sam min(9450, 7000) + Max 2450 = 9450 x 0.6% = $56.70 (it was 940's share of one run only)
    const f940 = r.find(t => /^Form 940/.test(t)) || '';
    ok(/about \$56\.70 for 2026 \(all 2026 wages, with \$11,000\.00 paid before the app\) by Feb 1, 2027/.test(f940), '2. Form 940 from the whole year (' + f940 + ')');
    ok(r.some(t => /^Form 941 for Q4 about \$\d[\d,.]* \+ income tax withheld by Feb 1, 2027/.test(t)), '2. Form 941 Q4 with an amount (' + r.join(' | ') + ')');
    ok(r.some(t => /^Wisconsin unemployment \(UCT-101\) for Q4 about \$\d/.test(t)), '2. UCT-101 Q4 with an amount');
    await page.evaluate(() => {
      const S = SSApp.state();
      delete S.payroll.ytdSet;
      Object.values(S.payroll.people).forEach(p => delete p.before);
      S.exp.push({ id: 'pe1', site: 'main', date: '2026-11-15', cat: 'Payroll', amt: 5000, payee: 'Old payroll' });
      SSApp.save(true);
    });
    const r2 = await page.evaluate(() => SSApp.payroll.taxDue().map(e => e.say(e.amt, e)));
    ok(r2.some(t => /^Form 940 .*from this app's pay runs only: add the \$5,000\.00 paid before the app/.test(t)), '2. earlier pay not typed per person: said next to the 940 amount');
    // fixw38 (a07): the 941 counts that pay itself (it asked the owner to add it)
    ok(r2.some(t => /^Form 941 for Q4 .*\(with the \$5,000\.00 of pay in Expenses\)/.test(t)), '2. and the 941 counts it in');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp = S.exp.filter(x => x.id !== 'pe1');
      SSApp.save(true);
    });
  });

  // ---------- 3. the year payroll file ----------
  await step('3', async () => {
    await base();
    await payroll();
    await go('#/payrollpaid', 3000);
    const [d] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }),
      page.getByRole('button', { name: 'Download the year (.csv)' }).click(),
    ]);
    const rows = fs.readFileSync(await d.path(), 'utf8').trim().split('\n');
    const head = rows[0];
    ok(['Paid on', 'Federal income tax withheld', 'Net pay', 'Employer Social Security and Medicare', 'Federal unemployment', 'State unemployment'].every(c => head.includes(c)), '3. columns (' + head + ')');
    const sam = rows.find(r => /2026-12-18,2026-12-21,.*Sam/.test(r)) || '';
    ok(/,30\.00,12\.00,34\.43,0\.00,373\.57,/.test(sam), '3. Sam: withholding and net (' + sam + ')');
    const max = rows.find(r => /2026-12-18.*Max/.test(r)) || '';
    ok(/,450\.00,,,,,,/.test(max), '3. Max: no withholding typed: blank, not $0 (' + max + ')');
    ok(rows.filter(r => /Paid before the app/.test(r)).length === 2 && rows.some(r => /9000\.00.*Paid before the app/.test(r)), '3. wages before the app as a line each');
    ok(!rows.join('\n').includes('Downtown Stube'), '3. no app name');
  });

  // ---------- 4. Money: plus payroll taxes ----------
  await step('4', async () => {
    await base();
    await payroll();
    await go('#/money', 7000);
    const t = await page.locator('main .paytaxplus').first().innerText().catch(() => '');
    // fixw37 (a03): its own line, in the sum, naming the withholding
    // fixw38 (a07): one "still to send" figure with its parts and dates
    ok(/^Payroll tax still to send: \$\d[\d,.]* by Jan 15 \(federal deposit \$[\d,.]+ by Jan 15 \+ [^)]*Form 940 \$[\d,.]+ by Feb 1[^)]*\)\./.test(t), '4. set-aside line: "' + t + '"');
    await shot('4-money', 'main .setaside');
  });

  // ---------- 5. labor benchmark by kind ----------
  await step('5', async () => {
    await base({ type: 'salon' });
    const s = await page.evaluate(() => SSApp.laborBench());
    ok(s.hi === 50 && /Typical for a salon: 40-50%/.test(s.say), '5. salon: 40-50% (' + s.say + ')');
    await base({ type: 'diner' });
    const f = await page.evaluate(() => SSApp.laborBench());
    ok(f.hi === 35 && /25-35%/.test(f.say), '5. food: 25-35%');
    await base({ type: 'gift' });
    const g = await page.evaluate(() => SSApp.laborBench());
    ok(g.hi === 17 && /Typical for a shop: 13-17%/.test(g.say), '5. shop: 13-17%');
    await base();
    const b = await page.evaluate(() => SSApp.laborBench());
    ok(b.hi === 25 && /bookstore: about 24%/.test(b.say), '5. bookstore: about 24% as before');
  });

  // ---------- 6. cash forecast ----------
  await step('6', async () => {
    await base({ type: 'diner' });
    await page.evaluate(() => {
      const S = SSApp.state();
      S.cashflow.main = Object.assign(S.cashflow.main || {}, { bank: 5000, bankAt: '2026-12-28', bills: [{ id: 'b1', t: 'Utilities', amt: 200, every: 'month', next: '2027-01-10' }] });
      delete S.cashflow.main.restockPct;
      delete S.cashflow.main.noRent;
      SSApp.save(true);
    });
    await go('#/cashflow', 3000);
    let t = await text();
    // fixw36 (a04): rent paid in Expenses fills the rent question by itself; the stock share is still asked
    const auto = (await page.locator('main .cfrentauto').count()) === 1;
    ok(!/✓ You can pay every bill/.test(t) && (auto ? /Not sure yet: answer the question above \(restocking\)/ : /Not sure yet: answer the two questions above \(rent and restocking\)/).test(t), '6. no green check before rent and stock cost');
    ok((auto ? /One thing first/ : /Two things first/).test(t) && /Food and supplies cost as a share of sales/.test(t), '6. the questions above the result');
    const v = await page.locator('main .cfstock input').inputValue();
    ok(v === '30', '6. food starts at 30% (' + v + ')');
    await shot('6-ask', 'main .cfasks');
    const low = await page.evaluate(() => SSApp.cashLowest(0));
    ok(low && low.bal <= 5000, '6. lowest point not above today\'s balance (' + (low && Math.round(low.bal)) + ')');
    await page.locator('main .cfstock button').click();
    await page.waitForTimeout(1500);
    if (!auto) {
      await page.getByRole('button', { name: 'No rent' }).click();
      await page.waitForTimeout(1500);
    }
    t = await text();
    ok(!/Two things first|One thing first|Not sure yet/.test(t) && /(✓|⚠|✕)/.test(t), '6. answered: the real verdict shows');
    ok((await page.evaluate(() => SSApp.state().cashflow.main.restockPct)) === 30, '6. 30% saved');
  });

  // ---------- 7. weekly: paid out this week ----------
  await step('7', async () => {
    await base();
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp = (S.exp || []).filter(x => !(x.cat === 'Rent or mortgage' && x.date >= '2026-12-01'));
      S.exp.push({ id: 'rentjan', site: 'main', date: '2026-12-28', cat: 'Rent or mortgage', amt: 2400, covers: '2027-01', payee: 'Landlord' });
      S.cashflow.main = S.cashflow.main || {};
      S.cashflow.main.days = Object.assign({}, S.cashflow.main.days, { '2026-12-27': { total: 500, tax: 25 }, '2026-12-28': { total: 600, tax: 30 } });
      SSApp.save(true);
    });
    await go('#/week/2026-12-27', 7000);
    // fixw35: the parts are under "How we got this ›" (closed), so read the text in it too
    const t = (await text()) + ' ' + (await page.locator('main .weekfree').textContent()).replace(/\s+/g, ' ');
    const m = t.match(/Paid out this week: [^.]*\.\d\d \([^)]*\)\./);
    // fixw37 (a04): the whole check, as it left the bank (the week's share is put back on its own step)
    ok(/Paid out this week: \$2,400\.00 \(January rent, paid early\)\./.test(t), '7. "' + (m ? m[0] : 'no line') + '"');
    ok(/Free to spend: [−$]/.test(t) && /after what you paid out this week/.test(t), '7. Free to spend takes it off');
    await shot('7-week', 'main .weekfree');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp = S.exp.filter(x => x.id !== 'rentjan');
      SSApp.save(true);
    });
  });

  // ---------- 9. sales so far today ----------
  await step('9', async () => {
    await base();
    const t = await page.evaluate(async () => {
      const S = SSApp.state();
      S.cashflow.main = S.cashflow.main || {};
      S.cashflow.main.days = Object.assign({}, S.cashflow.main.days, { '2026-12-28': { total: 860, tax: 43, cash: 300, card: 560 } });
      SSApp.save(true);
      const s = await SSApp.daySales.soFar();
      return s ? s.t : '';
    });
    ok(/Sales so far today: \$860\.00 taken in \(\$817\.00 yours after sales tax\)/.test(t), '9. "' + t + '"');
  });

  // ---------- 10. Ohio ----------
  await step('10', async () => {
    await base({ state: 'ohio' });
    const r = await page.evaluate(() => {
      const S = SSApp.state(),
        a = ((S.duties = S.duties || {}).main = S.duties.main || {});
      a.a = a.a || {};
      delete a.a.salesTax;
      S.cashflow.main.days = { '2026-12-20': { total: 107.5, tax: 7.5 } };
      SSApp.save(true);
      return { q: SSApp.salesFreqOk('quarter'), h: SSApp.salesFreqOk('half'), m: SSApp.salesFreqOk('month'), code: SSApp.taxState().code };
    });
    ok(r.code === 'OH' && !r.q && r.h && r.m, '10. Ohio offers Monthly and Twice a year only (' + JSON.stringify(r) + ')');
    await go('#/money', 7000);
    const t = await text();
    ok(/Do you file sales tax twice a year\?/.test(t) || /We guessed twice a year: Ohio allows it under \$200 sales tax a month\./.test(t), '10. the guess is twice a year');
    ok(!/Do you file sales tax every quarter\?/.test(t), '10. never quarterly for Ohio');
  });

  // ---------- 8. sales tax due in Needs you (Jan 2, 2027: December is over) ----------
  await step('8', async () => {
    await base({ state: 'texas' });
    await page.clock.setFixedTime(new Date('2027-01-02T10:00:00'));
    const r = await page.evaluate(() => {
      const S = SSApp.state(),
        a = ((S.duties = S.duties || {}).main = S.duties.main || {});
      a.a = Object.assign(a.a || {}, { salesTax: 'month' });
      S.cashflow.main.days = { '2026-12-10': { total: 1082.5, tax: 82.5 }, '2026-12-20': { total: 541.25, tax: 41.25 } };
      SSApp.save(true);
      return SSAreas.needsList().map(x => x.t + ' @' + x.href);
    });
    const l = r.find(t => /^Sales tax for /.test(t)) || '';
    ok(/send about \$[\d,.]+ to the state by Jan 20, 2027 \(not your money\)\. File and mark paid › @#\/money\/stfile\.2026-12-01/.test(l), '8. "' + (l || r.join(' | ')) + '"');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
