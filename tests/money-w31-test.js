// Run: node tests/money-w31-test.js [screenshot folder]
// fixw31 money (anchor 19): one set of money numbers. Demo store, Monday Dec 28, 2026, Wisconsin, no register sync.
//   5. (a06) Sam worked Sun Dec 27, no sales typed: Needs you "Sun Dec 27: Sam worked, no sales typed · Type them",
//      a line under Money's headline; "Closed that day" doesn't hide it. Closing list (manager): "Type today's
//      register total", which ticks itself when today's sales are saved.
//   4. (a06, a08) On Monday the Weekly summary opens on last week, with "This week so far ›". No "pay missing" for
//      someone out sick this week, or before a weekday they usually work has come.
//   3. (a05) Today's Monday line "The week before: … left over $X" is the Weekly summary's own Week before figure.
//   1, 2. (a01, a04) Wednesday: Free to spend takes off bills due in 7 days only (later ones on a "Later:" line) and
//      this week's pay still to come.
//   8. (a05) Money's top line: "after $X income tax on December's profit" (not "so far", read as the year's figure).
//   6. (a07) A pay run done ourselves: Money's "Taxes still to pay" and Tax summary list the payroll taxes.
//   7. (a05, a06, a07) Lived store, past taxes not answered: "Tell us which past taxes you paid (…) ›" with no dollar
//      figure on Money and Today; "up to $X" only in the past-taxes card, small.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const M = require('./playtest/books-seed.js');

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
const flat = x => String(x || '').replace(/\s+/g, ' ').trim();

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async when => {
    const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url());
      let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (f.endsWith('/')) f += 'index.html';
      f = path.join(ROOT, f);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(e.message));
    page.on('dialog', d => d.accept());
    await page.clock.install({ time: when });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(
      () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales && SSApp.books && window.SSShifts && SSApp.payroll,
      null,
      { timeout: 60000 },
    );
    await page.evaluate(() => SSShifts.ensure());
    return page;
  };
  let page = await open(new Date(2026, 11, 28, 10));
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
  const text = async s => flat(await page.locator(s || 'main').first().innerText().catch(() => ''));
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
  const needs = () => page.evaluate(() => SSAreas.needsList().map(x => x.t));
  const num = t => +String(t || '').replace(/[^\d.]/g, '');

  // A store with no register sync, opened Dec 1, sales typed for the given days; Sam, Kayla and Lee hourly.
  const reset = days =>
    page.evaluate(async ds => {
      if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
      await SSApp.facts.set('business.state', 'wisconsin');
      await SSApp.facts.set('business.year_started', 2026);
      SSApp.setStoreTax(5.5);
      const S = SSApp.state(),
        site = S.site;
      S.setup[site] = Object.assign({}, S.setup[site], { pos: 'none', quick: { done: true } });
      S.exp = [];
      S.cashflow = S.cashflow || {};
      S.cashflow[site] = Object.assign(S.cashflow[site] || {}, { days: {}, accounts: [], demoSeeded: true });
      S.tax = Object.assign({}, S.tax, { filed: {}, opened: '2026-12-01' });
      S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
      S.duties = S.duties || {};
      S.duties[site] = { a: { salesTax: 'quarter' }, stPaid: [], stAsked: true, taxBefore: 'no' };
      const own = (S.shifts.team[site] || []).filter(p => p.tier === 'owner');
      S.shifts.team[site] = own.concat([
        { id: 'w31s', n: 'Sam', tier: 'staff' },
        { id: 'w31k', n: 'Kayla', tier: 'staff' },
        { id: 'w31l', n: 'Lee', tier: 'staff' },
      ]);
      S.pay = Object.assign({}, S.pay, { people: { w31s: { rate: 15 }, w31k: { rate: 12.5 }, w31l: { rate: 14 } } });
      S.shifts.punches[site] = [];
      S.shifts.sched[site] = [];
      S.shifts.away = S.shifts.away || {};
      S.shifts.away[site] = [];
      S.shifts.closed = {};
      const d = S.cashflow[site].days;
      ds.forEach(k => (d[k] = { total: 1055, tax: 55, cash: 400, card: 655 }));
      SSApp.save(true);
    }, days);
  const dec = (a, z) => Array.from({ length: z - a + 1 }, (_, i) => '2026-12-' + String(a + i).padStart(2, '0'));

  // ---------- 5. a worked day with no sales ----------
  await step('5', async () => {
    await reset(dec(1, 26));
    await page.evaluate(() => {
      const S = SSApp.state();
      S.shifts.punches[S.site].push({ id: 'w31p1', pid: 'w31s', who: 'Sam', in: new Date(2026, 11, 27, 12, 2).toISOString(), out: new Date(2026, 11, 27, 17, 15).toISOString(), brk: 0, via: 'phone' });
      SSApp.save(true);
    });
    await go('#/home', 'owner', 2000);
    let n = await needs();
    const want = 'Sun Dec 27: Sam worked, no sales typed · Type them';
    ok(n.includes(want), '5. Needs you: "' + (n.find(t => /worked/.test(t)) || n.slice(0, 3).join(' | ')) + '"');
    await go('#/home', 'manager', 2000);
    ok((await needs()).includes(want), '5. managers see it too');
    // "Closed that day" can't hide a worked day
    await page.evaluate(() => {
      SSApp.state().tier = 'owner';
      SSApp.daySales.markShut('2026-12-27', true);
    });
    await go('#/home', 'owner', 1500);
    // w32 (a05): still there, said as marked closed (money-w32-test checks "Closed: no sales")
    ok((await needs()).includes('Sun Dec 27 is marked closed, but Sam worked · Sales or no sales?'), '5. still there after "Closed that day"');
    await go('#/money', 'owner', 3000);
    const ml = await text('main .workednosales');
    ok(/^Sun Dec 27 is marked closed, but Sam worked\. It was open: type sales › \/ Closed: no sales$/.test(ml), '5. Money line: "' + ml + '"');
    await shot('w31-worked', 'main .workednosales');
    // typed: gone
    await page.evaluate(() => {
      const S = SSApp.state();
      S.cashflow[S.site].days['2026-12-27'] = { total: 211, tax: 11 };
      SSApp.save(true);
    });
    await go('#/home', 'owner', 1500);
    ok(!(await needs()).some(t => /worked, no sales typed/.test(t)), '5. sales typed: the line goes');
    // closing step, manager
    await go('#/checklists', 'manager', 1500);
    await page.locator('main .seg button[data-part=close]').click();
    await page.waitForTimeout(500);
    const row = page.locator('main .checkrow', { hasText: "Type today's register total" });
    ok((await row.count()) === 1 && !(await row.locator('input').isChecked()), '5. closing list has "Type today\'s register total", not ticked');
    await row.locator('input').click();
    await page.waitForTimeout(600);
    ok(/#\/sales$/.test(page.url()), '5. tapping it opens Today\'s sales (' + page.url().split('#')[1] + ')');
    await page.fill('main form input[name=total]', '320');
    await page.locator('main form button[type=submit]').first().click();
    await page.waitForTimeout(1000);
    await go('#/checklists', 'manager', 1500);
    await page.locator('main .seg button[data-part=close]').click();
    await page.waitForTimeout(500);
    ok(await page.locator('main .checkrow', { hasText: "Type today's register total" }).locator('input').isChecked(), '5. saving today\'s sales ticks it');
    await shot('w31-closestep', 'main .cl-steps');
    // a Shopify store (sales sent in): no step, no line
    const shop = await page.evaluate(() => {
      const S = SSApp.state();
      S.setup[S.site].pos = 'shopify';
      SSApp.save(true);
      const r = { sync: !SSApp.daySales.noSync(), steps: SSShifts.lists().close.some(t => /register total/.test(t)) };
      S.setup[S.site].pos = 'none';
      SSApp.save(true);
      return r;
    });
    ok(shop.sync && !shop.steps, '5. a store with Shopify sending sales: no step (' + JSON.stringify(shop) + ')');
  });

  // ---------- 4. Weekly opens on last week on Monday; pay missing waits ----------
  await step('4', async () => {
    await reset(dec(1, 27));
    await page.evaluate(() => {
      const S = SSApp.state(),
        pu = S.shifts.punches[S.site];
      // Kayla and Lee worked before (Thursdays); Kayla is out sick today
      pu.push({ id: 'w31k1', pid: 'w31k', who: 'Kayla', in: new Date(2026, 11, 10, 9).toISOString(), out: new Date(2026, 11, 10, 14).toISOString(), brk: 0, via: 'phone' });
      pu.push({ id: 'w31l1', pid: 'w31l', who: 'Lee', in: new Date(2026, 11, 17, 9).toISOString(), out: new Date(2026, 11, 17, 14).toISOString(), brk: 0, via: 'phone' });
      pu.push({ id: 'w31s2', pid: 'w31s', who: 'Sam', in: new Date(2026, 11, 27, 12).toISOString(), out: new Date(2026, 11, 27, 17).toISOString(), brk: 0, via: 'phone' });
      S.shifts.away[S.site].push({ id: 'w31a', who: 'Kayla', pid: 'w31k', date: '2026-12-28', why: 'sick', at: new Date().toISOString() });
      SSApp.save(true);
    });
    await go('#/week', 'owner', 4000);
    const pick = await page.locator('main input[type=date]').inputValue();
    ok(pick === '2026-12-20', '4. Monday: opens on the last full week (' + pick + ')');
    const sw = page.locator('main a.weeknow');
    ok((await sw.count()) === 1 && (await sw.innerText()) === 'This week so far ›' && (await sw.getAttribute('href')) === '#/week/2026-12-27', '4. "This week so far ›" switch');
    await shot('w31-weekopen', 'main');
    await go('#/week/2026-12-27', 'owner', 4000);
    const t = await text();
    ok(!/pay missing/.test(t), '4. this week: no "pay missing" for Kayla (sick) or Lee (Thursday not come yet)');
    // Thursday comes: Lee is missing, Kayla (sick this week) still not
    await page.clock.setSystemTime(new Date(2026, 11, 31, 10));
    await go('#/week/2026-12-27', 'owner', 4000);
    const nh = await text('main .nohrsleft');
    ok(/⚠ Not clocked in yet this week: Lee\. Their pay is not in Left over/.test(nh), '4. Thursday: "' + nh + '"');
    await page.clock.setSystemTime(new Date(2026, 11, 28, 10));
  });

  // ---------- 3. Today's week lines are the Weekly summary's ----------
  await step('3', async () => {
    await reset(dec(1, 27));
    await page.evaluate(() => {
      const S = SSApp.state();
      // the week of Dec 13 has stock bought (Expenses); the week of Dec 20 none, so its item cost is the estimate
      S.exp.push({ id: 'w31st', site: S.site, date: '2026-12-15', cat: 'Inventory purchases', amt: 5684.37, payee: 'Supplier' });
      S.exp.push({ id: 'w31o', site: S.site, date: '2026-12-16', cat: 'Repairs', amt: 120, payee: 'Fix it' });
      SSApp.save(true);
    });
    await go('#/week/2026-12-20', 'owner', 4000);
    const wkB = await page.evaluate(() => {
      const r = [...document.querySelectorAll('main table.tbl tr')].find(tr => /^Left over/.test(tr.cells[0].textContent));
      return r ? r.cells[2].querySelector('b').textContent : '';
    });
    await go('#/home', 'owner', 4000);
    const sub = await text('main .head .headline');
    const m = sub.match(/The week before: sales \$[\d,]+, left over (−?\$[\d,]+)/);
    const want = '$' + Math.round(num(wkB)).toLocaleString('en-US');
    ok(!!m && wkB && m[1].replace('−', '') === want, '3. Today "' + (m ? m[0] : sub.slice(0, 200)) + '" = Weekly ' + wkB);
  });

  // ---------- 1, 2. Free to spend: bills due in 7 days; pay still to come ----------
  await step('1', async () => {
    await page.clock.setSystemTime(new Date(2026, 11, 30, 10));
    await reset(dec(1, 29));
    await page.evaluate(() => {
      const S = SSApp.state();
      SSApp.billAdd({ name: 'Paper Co', amt: 210, due: '2027-01-04', cat: 'Supplies' });
      SSApp.billAdd({ name: 'Yarn Co', amt: 850, due: '2027-01-27', cat: 'Inventory purchases' });
      // Kayla's shifts later this week, not worked yet
      S.shifts.sched[S.site].push({ id: 'w31f1', date: '2026-12-31', start: '09:00', end: '17:00', who: 'Kayla' });
      S.shifts.sched[S.site].push({ id: 'w31f2', date: '2027-01-02', start: '09:00', end: '17:00', who: 'Kayla' });
      SSApp.save(true);
    });
    await go('#/week', 'owner', 5000);
    ok((await page.locator('main input[type=date]').inputValue()) === '2026-12-27', '1. Wednesday with 3 days of sales: opens on this week');
    const fr = flat(await page.locator('main .weekfree').textContent().catch(() => ''));
    const plan = await page.evaluate(() => {
      const r = [...document.querySelectorAll('main table.tbl tr')].find(tr => /^Planned pay/.test(tr.cells[0].textContent));
      return r ? r.cells[1].textContent : '';
    });
    // fixw37 (a06): pay still to come counts only shifts up to today; Kayla's are later this week
    const parts = fr.match(/Left over \$([\d,.]+) − bills due by Jan 6 \$210\.00 − income tax \$([\d,.]+) = /);
    const head = fr.match(/^Free to spend: (−?)\$([\d,]+) this week so far \(Dec 27–30\), after bills due by Jan 6 and income tax set-aside/);
    const v = parts ? Math.round(num(parts[1]) - 210 - num(parts[2])) : NaN;
    ok(!!head && !!parts && (head[1] ? -1 : 1) * num(head[2]) === v, '1. Free to spend: "' + fr.slice(0, 260) + '"');
    ok(!!plan && !/pay still to come/.test(fr), '2. planned pay for later days is not taken off yet (' + plan.slice(0, 12) + ')');
    // fixw37 (a01): the later bill is its own line under the figure, at the same size
    ok(flat(await page.locator('main .weekfree .weekalso').textContent().catch(() => '')) === 'You also owe $850 (Yarn Co, due Jan 27).' && /Free to spend takes off only bills due in the next 7 days\./.test(fr), '1. later bill under the figure');
    await shot('w31-free', 'main .weekfree');
  });

  // ---------- 8. Money's top line names this month's income tax ----------
  await step('8', async () => {
    await go('#/money', 'owner', 2000);
    await page.waitForFunction(() => /income tax/.test((document.querySelector('main .head .biglabel') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
    const lab = await text('main .head .biglabel'),
      how = flat(await page.locator('main .head .headhow').textContent().catch(() => ''));
    // fixw35: one figure, its span and what it is after; the income tax step under How we got this
    ok(/^left so far this month \(Dec 1–30\), after (bills due and )?income tax/.test(lab) && /− \$[\d,]+ income tax \(.*\) = −?\$[\d,]+: the top figure\./.test(how), '8. top line: "' + lab + '"');
    await shot('w31-head', 'main .head');
  });

  // ---------- 6. payroll taxes in Taxes still to pay and Tax summary ----------
  await step('6', async () => {
    await page.clock.setSystemTime(new Date(2026, 11, 28, 10));
    await page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site;
      S.pay.period = { freq: 'biweekly', anchor: '2026-11-29', lag: 5, at: '2026-12-27', ok: true };
      S.payPer = { start: '2026-11-29', end: '2026-12-12' };
      S.payroll = { settings: { provider: 'self', picked: true, dep: 'monthly' }, runs: [], people: {}, est: [], estNo: [] };
      const pn = (id, a, z) => ({ id, pid: 'w31s', who: 'Sam', in: a, out: z, brk: 0, via: 'phone' });
      S.shifts.punches[site] = [pn('w31r1', '2026-12-01T09:00:00', '2026-12-01T17:00:00'), pn('w31r2', '2026-12-08T09:00:00', '2026-12-08T17:00:00')];
      SSApp.save(true);
    });
    await go('#/payroll', 'owner', 1500);
    await page.click('main button:has-text("Save this pay run")');
    await page.waitForTimeout(700);
    await page.fill('main form.takehome input[name$=":fit"]', '30');
    if (await page.locator('main form.takehome input[name$=":sit"]').count()) await page.fill('main form.takehome input[name$=":sit"]', '12');
    await page.click('main form.takehome button[type=submit]');
    await page.waitForTimeout(700);
    const due = await page.evaluate(() => SSApp.payroll.taxDue().map(e => ({ k: e.k, due: e.due, amt: e.amt, emp: e.emp, held: e.held })));
    const fed = due.find(e => e.k === 'fed');
    ok(!!fed && fed.amt > 0 && Math.abs(fed.amt - fed.emp - fed.held) < 0.01, '6. the pay run\'s deposit: ' + JSON.stringify(fed));
    await go('#/money', 'owner', 2000);
    await page.waitForFunction(() => !!document.querySelector('main .paytaxli'), null, { timeout: 20000 }).catch(() => {});
    const li = await text('main .paytaxli');
    const md = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const fedSay = fed ? 'federal deposit about $' + fed.amt.toFixed(2) + ' by ' + md(fed.due) + ' (employer share $' + fed.emp.toFixed(2) + ' + withheld $' + fed.held.toFixed(2) + ')' : '?';
    ok(li.startsWith('Payroll taxes (from your saved pay runs): ') && li.includes(fedSay) && /Form 941 for Q4 about \$[\d.,]+ by /.test(li) && /Wisconsin unemployment \(UCT-101\) for Q4 about \$[\d.,]+ by /.test(li) && /Payroll ›$/.test(li), '6. Money "Taxes still to pay": "' + li + '"');
    await shot('w31-paytax', 'main .paytaxli');
    await go('#/taxsum', 'owner', 1500);
    const ts = await text('main .paytaxsum');
    ok(/^Payroll taxes: what you owe and when/.test(ts) && ts.includes(fedSay), '6. Tax summary: "' + ts.slice(0, 200) + '"');
  });

  // ---------- 7. past taxes not answered: a question, no bill ----------
  await step('7', async () => {
    page = await open(new Date('2026-12-27T15:00:00'));
    const seed = M.make('2026-12-27');
    await page.evaluate(async m => {
      const S = SSApp.state();
      S.site = 'main';
      S.tier = 'owner';
      if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
      await SSApp.facts.set('business.state', 'wisconsin');
      await SSApp.facts.set('business.year_started', 2017);
      S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
      S.cashflow = S.cashflow || {};
      S.cashflow.main = Object.assign({}, S.cashflow.main, { days: JSON.parse(JSON.stringify(m.days)) });
      S.exp = (S.exp || []).filter(e => e.site !== 'main').concat(m.exp.map((e, i) => Object.assign({ id: 'e' + i }, e)));
      S.duties = { main: { a: { salesTax: 'quarter' }, stPaid: [] } };
      S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
      S.tax = Object.assign({}, S.tax, { filed: {} });
      delete S.tax.opened;
      SSApp.setStoreTax(5.5, 'main');
      SSApp.save(true);
    }, seed);
    await go('#/money', 'owner', 9000);
    const un = await text('main .setaside .unans');
    ok(/^Tell us which past taxes you paid \(\d+ sales tax quarters, \d+ estimates\) ›$/.test(un), '7. Money: "' + un + '"');
    const head = await text('main .head');
    // fixw34 (a02): the set-aside line itself says "+ up to $X not answered yet (Paid? ›)"; nowhere else
    ok(!/up to \$|Not answered: up to/.test(head) && !/up to \$/.test((await text('main .setaside')).replace(/ \+ up to \$[\d,]+ not answered yet \(Paid\? ›\)/, '')), '7. no "up to $" in the headline area; in the set-aside only "+ up to $X not answered yet"');
    const card = await text('main .catchtop .unupto');
    // fixw33 (a02, a05, a07): before any Not yet / Some answer, a calm count, not the worst case
    ok(/^\d+ periods? not answered yet\.$/.test(card), '7. the past-taxes card counts what is not answered, small: "' + card + '"');
    await shot('w31-unans', 'main .catchtop');
    await go('#/home', 'owner', 6000);
    const n = await needs();
    const tl = n.find(t => /^Tell us which past taxes/.test(t)) || '';
    ok(tl === un && !n.some(t => /up to \$/.test(t)), '7. Today says the same, no dollar figure: "' + tl + '"');
  });

  ok(!errs.length, 'no page errors (' + errs.join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
