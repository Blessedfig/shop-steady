// Run: node tests/owner7-w27-test.js [screenshot folder]
// fixw27 owner7 (anchor 15): one honest set-aside. Demo store, Sunday Dec 27, 2026, a new store typing its days.
//   1. Money headline takes off this month's income tax only (Left x rate), not a quarter's sales tax and the year's
//      income tax; "Still to send: $X by ..." is its own line. Weekly's month link says the same.
//   2. Rent paid Dec 26 marked "This covers: January 2027" is not December's on Money or Tax year's months; the year
//      total (tax return) still counts it when paid; one line says so.
//   3. Seven old sales tax quarters: "I filed and paid all of these on time" in one tap, with Undo.
//   4. Estimated tax: the next payment split by agency (Wisconsin); a state with no rate typed says all is IRS.
//   5. "Twice a year" filing: Jan–Jun / Jul–Dec, Ohio's checked day; a state not checked says "check <state>'s site".
//   6. No opening day and no sales before this month: "Did you open this month?" Yes saves the first sales day.
//   7. The rate says what is in it ("we guessed 23% (federal + self-employment; Ohio income tax not counted ...)").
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
  const reset = (state, opened) =>
    page.evaluate(
      async ([st, op]) => {
        if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
        await SSApp.facts.set('business.state', st);
        await SSApp.facts.set('business.year_started', 2026);
        SSApp.setStoreTax(7.25);
        const S = SSApp.state();
        S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
        S.exp = [];
        S.cashflow = S.cashflow || {};
        S.cashflow[S.site] = Object.assign(S.cashflow[S.site] || {}, { days: {}, accounts: [], demoSeeded: true });
        S.tax = Object.assign({}, S.tax, { filed: {} });
        delete S.tax.opened;
        delete S.tax.notOpen;
        if (op) S.tax.opened = op;
        S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
        S.duties = S.duties || {};
        S.duties[S.site] = { a: { salesTax: 'quarter' }, stPaid: [], stAsked: true, taxBefore: 'no' };
        const d = S.cashflow[S.site].days;
        for (let i = 1; i <= 26; i++) d['2026-12-' + String(i).padStart(2, '0')] = { total: 1072.5, tax: 72.5, cash: 400, card: 672.5 };
        S.exp.push({ id: 'o7stock', site: S.site, date: '2026-12-05', cat: 'Inventory purchases', amt: 9000, payee: 'Supplier' });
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
      [state, opened],
    );
  const money = async () => {
    await go('#/money', 'owner', 1500);
    await page.waitForFunction(() => /Set aside|Put aside/.test((document.querySelector('main .setaside') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1200);
  };

  // ---------- 1. headline: this month's income tax only; still to send on its own line ----------
  await step('1', async () => {
    await reset('Wisconsin', '2026-12-01');
    await money();
    const r = await page.evaluate(async () => {
      const hd = document.querySelector('main .head .headline'),
        o = await SSApp.daySales.taxOwed(),
        m = await SSApp.daySales.thisMonth(false),
        owe = SSApp.billsOwed(31).reduce((a, x) => a + x.amt, 0);
      return { n: hd.querySelector('.bignum').textContent, how: (hd.querySelector('.headhow') || {}).textContent || '', label: hd.querySelector('.biglabel').textContent, send: (hd.querySelector('.headsend') || {}).textContent || '', left: m.left, owe, rate: o.d.rate, tax: o.left, asks: o.asks, date: o.d.date, amount: o.d.amount, cap: Math.max(0, o.inc) };
    });
    // anchor 16 (a03, a05): never more than the year still needs (the tax box's figure)
    // fixw39 (a05): one rule, this month's share, never more than the year's whole income tax (never the next payment)
    const share = Math.min(Math.round(r.left * r.rate * 100) / 100, Math.round(r.cap * 100) / 100),
      nx = 0,
      inc = share,
      v = Math.round(r.left - r.owe - inc),
      w = x => '$' + Math.round(x).toLocaleString('en-US');
    // by hand: 26 days x $1,000 = $26,000 sales, $9,000 stock: Left $17,000 (no pay in this test store)
    ok(r.left > 0 && r.asks === 0, '1. a month with money left, nothing to answer (' + r.left + ', asks ' + r.asks + ')');
    // fixw32: capped at what the year still needs, it says "(the rest of 2026's income tax)"
    // fixw35: one top figure, the income tax step under How we got this
    const words = nx ? 'the Jan 15 payment' : inc < Math.round(r.left * r.rate * 100) / 100 - 0.005 ? "all of 2026's income tax" : '% of Left, your Tax year rate';
    ok(r.n === (v < 0 ? '−' : '') + w(Math.abs(v)) && flat(r.how).includes('− ' + w(inc) + ' income tax (') && flat(r.how).includes(words), '1. headline takes off Left x ' + r.rate + ' only: "' + r.n + ' ' + r.label + '" / ' + flat(r.how).slice(0, 220));
    ok(!/set-aside/.test(r.label), '1. not the whole set-aside');
    // anchor 16 (a06): each tax with its own due day
    ok(r.tax > inc && /^Still to send: \$[\d,]+ sales tax by Feb 1 · \$[\d,]+ 2026 income tax by Jan 15( \(may be low\))?\./.test(flat(r.send)) && /Keep it apart from Left\./.test(r.send), '1. still to send on its own line: "' + flat(r.send) + '"');
    await shot('o7-head', 'main .head');
    // Weekly: the month link is this month's income tax only
    await go('#/week/2026-12-20', 'owner', 4000);
    const ml = flat(await page.locator('main .monthlink a').innerText().catch(() => ''));
    // opened before this month, with sales in November: most of it should be set aside already (ns4: only with such sales)
    await page.evaluate(() => { const S = SSApp.state(); S.tax.opened = '2026-06-01'; S.cashflow[S.site].days['2026-11-20'] = { total: 1072.5, tax: 72.5, cash: 400, card: 672.5 }; SSApp.save(true); });
    await money();
    const s2 = flat(await page.locator('main .head .headline .headsend').innerText().catch(() => ''));
    ok(/Most of it should already be set aside from earlier months\./.test(s2), '1. open since June: "' + s2 + '"');
    ok(ml === 'Money, Dec 1–27: ' + r.n + ' left after ' + (r.owe > 0 ? 'bills due and ' : '') + 'income tax ›', '1. Weekly: "' + ml + '"');
  });

  // ---------- 7. the rate says what is in it ----------
  await step('7', async () => {
    await money();
    const wi = flat(await page.locator('main .setaside .rateguess').innerText().catch(() => ''));
    ok(/^Income tax: we guessed \d+% \(federal \+ self-employment \+ Wisconsin\)\. Change it ›$/.test(wi), '7. Wisconsin: "' + wi + '"');
    await reset('Ohio', '2026-12-01');
    await money();
    const oh = flat(await page.locator('main .setaside .rateguess').innerText().catch(() => ''));
    ok(/^Income tax: we guessed \d+% \(federal \+ self-employment; Ohio income tax not counted until you type its rate\)\. Change it ›$/.test(oh), '7. Ohio: "' + oh + '"');
    await page.locator('main .setaside .rateguess a').click();
    await page.waitForTimeout(2500);
    const f = await page.evaluate(() => {
      const d = document.querySelector('main details.taxratefold');
      return { hash: location.hash, open: !!(d && d.open), t: d ? d.innerText : '' };
    });
    ok(f.hash === '#/books' && f.open, '7. Change it opens the rate on Tax year (' + f.hash + ', open ' + f.open + ')');
    ok(/We guessed \d+% \(federal \+ self-employment; Ohio income tax not counted until you type its rate\)/.test(flat(f.t)) && !/together/.test(f.t), '7. Tax year says the same, no "together"');
    // 4b. Ohio with no state rate: all of the estimate is the IRS's
    const sp = flat(await page.locator('main .estsplit').first().innerText().catch(() => ''));
    ok(/^Jan 15: all of it is for the IRS; Ohio income tax is not in this estimate until you type its rate\. Type it ›$/.test(sp), '4. Ohio, no rate: "' + sp + '"');
  });

  // ---------- 4. the next estimated payment by agency ----------
  await step('4', async () => {
    await reset('Wisconsin', '2026-12-01');
    await go('#/books', 'owner', 4000);
    const sp = flat(await page.locator('main .estsplit').first().innerText().catch(() => ''));
    const x = await page.evaluate(async () => {
      const d = await SSApp.books.taxDue();
      return { amount: d.amount, sp: SSApp.books.incSplit(d.amount) };
    });
    const u = v => '$' + v.toLocaleString('en-US');
    ok(x.sp && x.sp.fed + x.sp.st === Math.round(x.amount), '4. the parts add up to the payment (' + JSON.stringify(x) + ')');
    ok(x.sp && sp === 'Jan 15: IRS about ' + u(x.sp.fed) + ' · Wisconsin about ' + u(x.sp.st) + ' (the same shares as your rate).', '4. Wisconsin: "' + sp + '"');
  });

  // ---------- 2. "This covers: January 2027" counts in January ----------
  await step('2', async () => {
    await reset('Wisconsin', '2026-12-01');
    const before = await page.evaluate(() => SSApp.daySales.thisMonth(false));
    await page.evaluate(() => {
      const S = SSApp.state();
      S.exp.push({ id: 'o7rent', site: S.site, date: '2026-12-26', cat: 'Rent or mortgage', amt: 2200, payee: 'Landlord', covers: '2027-01' });
      SSApp.save(true);
    });
    const after = await page.evaluate(() => SSApp.daySales.thisMonth(false));
    ok(after.rent === 0 && after.spent === before.spent && after.left === before.left, '2. Money: January rent is not December\'s (rent ' + after.rent + ', left ' + before.left + ' → ' + after.left + ')');
    const c = await page.evaluate(async () => {
      const c = await SSApp.books.compute(2026, SSApp.state().site);
      return { inRows: c.rows.some(r => r.x.id === 'o7rent'), dec: c.months[11].other };
    });
    ok(c.inRows && c.dec === 0, '2. Tax year: the year (tax return) counts it when paid; December\'s month row does not (' + JSON.stringify(c) + ')');
    await money();
    const t = flat(await text());
    const say = "January rent, paid Dec 26: counts in January's month view; on your tax return it counts when paid (2026).";
    ok(t.includes(say), '2. Money says so in one line');
    ok(!/all of December's rent/.test(t), '2. no "all of December\'s rent"');
    await go('#/books', 'owner', 4000);
    ok(flat(await text()).includes(say), '2. Tax year says the same');
  });

  // ---------- 5. Twice a year ----------
  await step('5', async () => {
    await reset('Ohio', '2026-12-01');
    await page.evaluate(() => {
      delete SSApp.state().duties[SSApp.state().site].a.salesTax;
      SSApp.save(true);
    });
    await money();
    await page.locator('main .setaside .stfreqask .stfreqchange').click(); // fixw40: the choices sit behind Change
    const ask = flat(await page.locator('main .setaside .stfreqask').innerText().catch(() => ''));
    ok(/Monthly Twice a year$/.test(ask), '5. Ohio\'s two choices (w34: rule 5703-9-13): "' + ask + '"');
    await page.locator('main .setaside .stfreqask button:has-text("Twice a year")').click();
    await page.waitForTimeout(2500);
    const li = flat(await page.locator('main .setaside ul.small li').first().innerText());
    // Ohio: the 23rd of the month after; Jan 23, 2027 is a Saturday, so Monday Jan 25
    ok(/of it for Jul–Dec 2026 due Jan 25, 2027/.test(li) && /Due day from Ohio's tax site/.test(li), '5. Ohio, twice a year: "' + li.slice(0, 200) + '"');
    await page.evaluate(() => SSApp.facts.set('business.state', 'Texas'));
    await money();
    const tx = flat(await page.locator('main .setaside ul.small li').first().innerText());
    ok(/Due day: check Texas's site/.test(tx) && !/ due [A-Z][a-z]+ \d/.test(tx), '5. Texas twice a year is not checked: no date (' + tx.slice(0, 200) + ')');
    await page.evaluate(() => {
      SSApp.state().duties[SSApp.state().site].a.salesTax = 'quarter';
      SSApp.save(true);
    });
    await money();
    const tq = flat(await page.locator('main .setaside ul.small li').first().innerText());
    ok(/Q4 2026 \(Oct–Dec\) due Jan 20, 2027/.test(tq), '5. Texas quarterly keeps its day (' + tq.slice(0, 160) + ')');
  });

  // ---------- 6. Did you open this month? ----------
  await step('6', async () => {
    await reset('Wisconsin', '');
    await page.evaluate(() => {
      const d = SSApp.state().cashflow[SSApp.state().site].days;
      for (let i = 1; i <= 9; i++) delete d['2026-12-0' + i];
      SSApp.save(true);
    });
    await money();
    const q = flat(await page.locator('main .openmonth').innerText().catch(() => ''));
    ok(/^Did you open or take over this store this month\? Yes, on Dec 10 No, earlier/.test(q), '6. asked once: "' + q + '"');
    await page.locator('main .openmonth button:has-text("No, earlier")').click();
    ok(await page.locator('main .openmonth input[type=date]').isVisible(), '6. No, earlier: pick the day');
    await page.locator('main .openmonth button:has-text("Yes, on Dec 10")').click();
    await page.waitForTimeout(2500);
    const op = await page.evaluate(() => SSApp.state().tax.opened);
    ok(op === '2026-12-10', '6. Yes saves the first sales day (' + op + ')');
    ok((await page.locator('main .openmonth').count()) === 0, '6. not asked again');
    // sales before this month: not asked
    await reset('Wisconsin', '');
    await page.evaluate(() => {
      SSApp.state().cashflow[SSApp.state().site].days['2026-11-20'] = { total: 500, tax: 30 };
      SSApp.save(true);
    });
    await money();
    ok((await page.locator('main .openmonth').count()) === 0, '6. sales in November: not asked');
  });

  // ---------- 3. seven old quarters in one tap ----------
  await step('3', async () => {
    await reset('Wisconsin', '2025-01-01');
    await page.evaluate(() => {
      const d = SSApp.state().cashflow[SSApp.state().site].days;
      ['2025-02-10', '2025-05-10', '2025-08-10', '2025-11-10', '2026-02-10', '2026-05-10', '2026-08-10'].forEach(k => (d[k] = { total: 1060, tax: 60 }));
      SSApp.save(true);
    });
    await money();
    await page.evaluate(() => { const d = document.querySelector('main details.stlist'); if (d) d.open = true; });
    const b = page.locator('main .stallok button');
    const say = flat(await page.locator('main .stallok').innerText().catch(() => ''));
    // fixw29 (anchor 17, a05): no invented amounts or days
    ok(/^I filed and paid all of these on time 7 periods, marked paid with no amount or day\./.test(say), '3. one button for 7 quarters: "' + say + '"');
    await b.click();
    await page.waitForTimeout(1500);
    const paid = await page.evaluate(() => SSApp.state().duties[SSApp.state().site].stPaid.map(x => x.from + ' ' + x.d + ' ' + x.amt));
    ok(paid.length === 7 && paid[0] === '2025-01-01  null', '3. all 7 saved paid, no amount or day (' + paid.slice(0, 2).join(', ') + ')');
    await page.evaluate(() => { const d = document.querySelector('main details.stlist'); if (d) d.open = true; });
    ok((await page.locator('main .stallok').count()) === 0 && (await page.locator('main details.stlist button:has-text("Undo")').count()) >= 7, '3. each row keeps its own Undo');
    await page.locator('.toast button:has-text("Undo")').first().click();
    await page.waitForTimeout(1500);
    const n = await page.evaluate(() => SSApp.state().duties[SSApp.state().site].stPaid.length);
    ok(n === 0, '3. Undo takes them all off (' + n + ')');
  });

  ok(!errs.length, 'no page errors (' + errs.join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
