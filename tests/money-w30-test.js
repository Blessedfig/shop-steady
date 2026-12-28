// Run: node tests/money-w30-test.js [screenshot folder]
// fixw30 money (anchor 18): Money and the Weekly summary match the bank. Demo store, Sunday Dec 27, 2026, Texas.
//   1. Money: "Paid out this month: $X, incl. January rent (counts in January)" under the by-month headline.
//   2. The income tax is named for what it is: "on December's profit" (Money, fixw31), "this week's part" (Weekly).
//   3. Weekly: "$141.94 = the Jan 1–2 share of January rent ($2,200.00)".
//   4. Weekly: "Free to spend: $X (after bills due by <day> and income tax set-aside)" first (7 days, fixw31), the parts under it.
//   5. Today's Money tile shows Money's after-tax figure, "(before tax $X)" small.
//   6. Fewer than 3 days with sales: Money's top line is this week's figure, with Weekly summary ›.
//   7. An expense dated tomorrow asks: "Dec 28 is tomorrow. Save as a bill due then?" (Bill / Save anyway).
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

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.clock.install({ time: new Date(2026, 11, 27, 10) });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, {
    timeout: 60000,
  });
  await page.waitForFunction(
    () => SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales && SSApp.facts && SSApp.books && window.SSJune,
    null,
    { timeout: 20000 },
  );
  await page.evaluate(() => SSShifts.ensure());
  const go = async (hash, tier, wait) => {
    await page.evaluate(
      ([h, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = '#/x';
        location.hash = h;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(wait || 1000);
  };
  const text = () => page.locator('main').innerText();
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
  const flat = x => String(x || '').replace(/\s+/g, ' ').trim();
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };


  const site = await page.evaluate(() => SSApp.state().site);
  const reset = (opened, days) =>
    page.evaluate(
      async ([op, ds]) => {
        if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
        await SSApp.facts.set('business.state', 'Texas');
        await SSApp.facts.set('business.year_started', 2026);
        SSApp.setStoreTax(8.25);
        const S = SSApp.state();
        S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
        S.exp = [];
        S.cashflow = S.cashflow || {};
        S.cashflow[S.site] = Object.assign(S.cashflow[S.site] || {}, { days: {}, accounts: [], demoSeeded: true });
        S.tax = Object.assign({}, S.tax, { filed: {} });
        delete S.tax.notOpen;
        S.tax.opened = op;
        S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
        S.duties = S.duties || {};
        S.duties[S.site] = { a: { salesTax: 'quarter' }, stPaid: [], stAsked: true, taxBefore: 'no' };
        const d = S.cashflow[S.site].days;
        ds.forEach(k => (d[k] = { total: 1082.5, tax: 82.5, cash: 400, card: 682.5 }));
        SSApp.save(true);
        for (const y of [2025, 2026]) {
          const Y = await SSApp.books.DB.year(y);
          Y.salesTypedBy = {};
          delete Y.salesTyped;
          delete Y.stockTypedBy;
          delete Y.taxTypedBy;
          delete Y.rate;
          await SSApp.books.DB.saveYear(y, Y);
        }
      },
      [opened, days],
    );
  const money = async () => {
    await go('#/money', 'owner', 1500);
    await page.waitForFunction(() => /Set aside|Put aside/.test((document.querySelector('main .setaside') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1500);
  };
  const num = t => +String(t || '').replace(/[^\d.]/g, '');
  const dec = n => Array.from({ length: n }, (_, i) => '2026-12-' + String(i + 1).padStart(2, '0'));

  // ---------- 1, 2, 5. Money: paid out this month; the tax label; Today shows the same after-tax figure ----------
  await step('1', async () => {
    await reset('2026-12-01', dec(26));
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp.push({ id: 'w30rent', site: S.site, date: '2026-12-27', cat: 'Rent or mortgage', amt: 2200, payee: 'Landlord', covers: '2027-01' });
      S.exp.push({ id: 'w30stock', site: S.site, date: '2026-12-05', cat: 'Inventory purchases', amt: 9000, payee: 'Supplier' });
      SSApp.save(true);
    });
    await money();
    const hd = await page.evaluate(() => {
      const x = document.querySelector('main .head .headline');
      return { n: x.querySelector('.bignum').textContent, label: x.querySelector('.biglabel').textContent, sub: (x.querySelector('p.muted') || {}).textContent || '', how: ((x.querySelector('.headhow') || {}).textContent || '').replace(/\s+/g, ' ') };
    });
    // fixw35: the cash line and the income tax step are under "How we got this ›"; the big number is after income tax
    ok(/Paid out this month: \$11,200, incl\. January rent \(counts in January\)\. Cash after what you paid this month: /.test(hd.how), '1. cash line under How we got this: "' + hd.how.slice(0, 300) + '"');
    ok(/left so far this month/.test(hd.label), '1. the headline stays by month: "' + hd.n + ' ' + hd.label.slice(0, 60) + '"');
    const m = hd.how.match(/− \$([\d,]+) income tax \((?:\d+(?:\.\d)?% of Left, your Tax year rate|all of 2026's income tax[^)]*)\) = (−?)\$([\d,]+): the top figure\./);
    ok(!!m && /, after income tax/.test(hd.label) && (m[2] ? '−' : '') + '$' + m[3] === hd.n, '2. the top figure is after income tax, the step says it: "' + hd.n + ' ' + hd.label + '"');
    await shot('w30-money', 'main .head');
    // 5. Today's Money tile: the same figure, before tax small
    await go('#/home', 'owner', 1500);
    await page.waitForFunction(() => /left after/.test((document.querySelector('main a.tile.door[href="#/money"]') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
    const tile = flat(await page.locator('main a.tile.door[href="#/money"]').innerText().catch(() => ''));
    const want = hd.n;
    ok(tile.includes(want + ' left after income tax') && tile.includes('(before tax '), '5. Today tile "' + tile + '" (want ' + want + ', as Money)');
    await shot('w30-today', 'main a.tile.door[href="#/money"]');
  });

  // ---------- 3, 2, 4. Weekly: the rent days named; this week's part; Free to spend first ----------
  await step('3', async () => {
    await go('#/week/2026-12-27', 'owner', 4000);
    const t = flat(await text());
    ok(/Rent is this week's share: \$141\.94 = the Jan 1–2 share of January rent \(\$2,200\.00\)\./.test(t), '3. "$141.94 = the Jan 1–2 share of January rent"');
    ok(/with rent: the Jan 1–2 share, \$141\.94/.test(t), '3. the table cell names the days');
    // a whole week in one month keeps the old words
    await go('#/week/2026-12-20', 'owner', 4000);
    const wt = flat(await page.locator('main .weektax').innerText().catch(() => ''));
    ok(/income tax(?:, due \w+ \d+)? \((this week's part: \d+% of this week's left over|all that 2026 income tax still needs)/.test(wt), '2. weekly says this week\'s part: "' + wt + '"');
    await page.evaluate(() => SSApp.billAdd({ name: 'Sysco', amt: 612.16, due: '2027-01-02', cat: 'Inventory purchases' }));
    await go('#/week/2026-12-20', 'owner', 4000);
    const fr = await page.evaluate(() => {
      const f = document.querySelector('main .weekfree'),
        box = document.querySelector('main .card');
      return { t: f ? f.textContent.replace(/\s+/g, ' ').trim() : '', first: !!(f && box && box.firstElementChild === f), tax: (document.querySelector('main .weektax') || {}).textContent || '' };
    });
    const parts = fr.t.match(/Left over \$([\d,.]+) − bills due by Jan 3 \$612\.16 − income tax \$([\d,.]+) = /);
    const v = parts ? Math.round(num(parts[1]) - 612.16 - num(parts[2])) : NaN,
      sh = fr.t.match(/^Free to spend: (−?)\$([\d,]+) the week of Dec 20 \(Dec 20–26\), after bills due by Jan 3 and income tax set-aside/);
    ok(fr.first && !!sh && !!parts && (sh[1] ? -1 : 1) * num(sh[2]) === v, '4. Free to spend leads, parts under it: "' + fr.t + '"');
    ok(/Sales tax collected \(\$[\d,.]+\) is not in Left over/.test(fr.t), '4. sales tax said apart, not taken off twice');
    await shot('w30-week', 'main .card');
  });

  // ---------- 6. few days of sales: this week leads ----------
  await step('6', async () => {
    await reset('2026-12-22', ['2026-12-27']);
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp.push({ id: 'w30r2', site: S.site, date: '2026-12-22', cat: 'Repairs', amt: 1500, payee: 'Fix it' });
      SSApp.save(true);
    });
    await money();
    const hd = await page.evaluate(() => {
      const x = document.querySelector('main .head .headline');
      return { n: x.querySelector('.bignum').textContent, label: x.querySelector('.biglabel').textContent, sub: (x.querySelector('p.muted') || {}).textContent || '', act: (x.querySelector('a.act') || {}).textContent || '' };
    });
    // fixw35: the Weekly summary's own top figure, with its span
    const wk = await page.evaluate(() => SSApp.weekFree().then(x => x.v));
    const want = (wk < 0 ? '−' : '') + '$' + Math.round(Math.abs(wk)).toLocaleString('en-US');
    ok(hd.n === want && /^(free to spend|left over) this week so far \(Dec 27\), only 1 day of sales typed$/.test(hd.label) && hd.act === 'Weekly summary ›', '6. top line "' + hd.n + ' ' + hd.label + '" · ' + hd.act + ' (want ' + want + ')');
    ok(/^Sales missing for 5 of 6 days/.test(hd.sub), '6. the missing days under it: "' + hd.sub + '"');
    await shot('w30-few', 'main .head');
  });

  // ---------- 7. an expense dated tomorrow asks first ----------
  await step('7', async () => {
    await go('#/expenses', 'owner', 1500);
    const n0 = await page.evaluate(() => SSApp.state().exp.length);
    const fill = async amt => {
      await page.fill('main form input[name=date]', '2026-12-28');
      await page.fill('main form input[name=amt]', String(amt));
      await page.selectOption('main form select[name=cat]', 'Supplies'); // fixw36: no category is picked for you
      await page.locator('main form button[type=submit]').click();
      await page.waitForTimeout(400);
    };
    await fill(45);
    const ask = flat(await page.locator('main .futask').innerText().catch(() => ''));
    const n1 = await page.evaluate(() => SSApp.state().exp.length);
    ok(/^Dec 28 is tomorrow\. Save as a bill due then\? Bill Save anyway$/.test(ask) && n1 === n0, '7. asks first, nothing saved: "' + ask + '"');
    await shot('w30-future', 'main form');
    await page.locator('main .futask button:has-text("Save anyway")').click();
    await page.waitForTimeout(1200);
    const n2 = await page.evaluate(() => SSApp.state().exp.filter(x => x.date === '2026-12-28' && x.amt === 45).length);
    ok(n2 === 1, '7. Save anyway saves it (' + n2 + ')');
    await fill(70);
    await page.locator('main .futask button:has-text("Bill")').click();
    await page.waitForTimeout(1200);
    const b = await page.evaluate(() => ({ bill: SSApp.billsOwed(31).some(x => x.due === '2026-12-28' && x.amt === 70), exp: SSApp.state().exp.some(x => x.amt === 70) }));
    ok(b.bill && !b.exp, '7. Bill saves a bill due Dec 28, not an expense (' + JSON.stringify(b) + ')');
    // today still saves at once
    await page.fill('main form input[name=amt]', '12');
    await page.locator('main form button[type=submit]').click();
    await page.waitForTimeout(1200);
    ok(await page.evaluate(() => SSApp.state().exp.some(x => x.amt === 12 && x.date === '2026-12-27')), '7. today saves with no question');
  });

  ok(!errs.length, 'no page errors (' + errs.join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
