// Run: node tests/lender-w35-test.js [screenshot folder]
// Dec 28 anchor 23 (a02, an Ohio hardware store opened Apr 12, 2025): loan papers and the tax year.
//   1. Get loan-ready › 4. Your numbers: "Inventory Dec 31, 2025 (from Tax year)" is read only with "Change it on Tax
//      year ›"; "Stock on hand today, at cost" is its own box: no question, Tax year's Dec 31 and last year's profit
//      unchanged; the balance sheet (today) uses it; the year-end balance sheet keeps the Dec 31 figure
//   2. A box still waiting to save (equipment, $22,000) is saved when "Open my lender package" is tapped at once
//   3. Sales tax by period, monthly: every month from the opening day, with no-sales months "No sales typed …
//      Add them · We were closed"; "We were closed" types $0 for that month (Undo puts it back)
//   4. Paid periods stay in the list, greyed, "✓ Paid $1,450.00 on Apr 20"; more than 4 fold under "Paid (N)".
//      Twice a year lists Jan–Jun 2025 too
//   5. Coverage line with big household costs: "Store: 5.0x ($4.96 per $1) ✓. After your household costs and income tax:
//      about $Y short a year." (never "less than $0 for each $1 … counting your household")
//   6. Business details: Business type is a choice; State and sales tax rate come from setup
//   7. The lender package still prints the "Not included" line and the check page (security)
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
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
};
const flat = s => String(s || '').replace(/\s+/g, ' ').trim();

(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (err) {
    console.log('SKIP: no playwright');
    return done();
  }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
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
  const errs = [],
    dialogs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('dialog', d => {
    dialogs.push(d.message());
    d.accept();
  });
  await page.clock.install({ time: new Date('2026-12-28T15:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.daySales && SSApp.books.monthsOpen,
    null,
    { timeout: 20000 },
  );
  const go = async (hash, wait) => {
    await page.evaluate(hs => {
      const S = SSApp.state();
      S.tier = 'owner';
      SSApp.save(true);
      location.hash = '#/x';
      location.hash = hs;
    }, hash);
    await page.waitForTimeout(wait || 5000);
  };
  const shot = async (n, sel) => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    await page
      .locator(sel)
      .first()
      .screenshot({ path: path.join(OUT, n + '.png') })
      .catch(() => {});
  };
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const open4 = () =>
    page.evaluate(() => {
      const d = document.querySelector('#lr-num');
      if (d) d.open = true;
    });

  // ---------- the store: Ohio hardware store, opened Apr 12, 2025, sales typed by month, Dec 31 count 48,000 ----------
  await page.evaluate(async () => {
    const S = SSApp.state();
    S.site = 'main';
    S.tier = 'owner';
    delete S.bizDemo;
    await SSApp.facts.set('business.state', 'OH', { site: 'main' });
    S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true }, type: 'hardware' });
    S.tax = Object.assign({}, S.tax, { opened: '2025-04-12', filed: {} });
    S.duties = { main: { a: { salesTax: 'month' }, stPaid: [] } };
    S.exp = [];
    S.cashflow = { main: { bank: 20000, accounts: [], days: {} } };
    S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
    S.household = { costs: [] };
    S.loanready = { main: { noPay: true, noRent: true, credit: 720, equity: 10, relation: 1, amount: 25000, rate: 9.25, years: 5, purpose: 3, set: { amount: true }, over: {}, pfs: { living: 30000 } } };
    SSApp.setStoreTax(7.25, 'main');
    S.booksSite = 'main';
    delete S.booksYear;
    delete S.booksYearAt;
    SSApp.save(true);
    for (const y of [2025, 2026]) {
      const Y = await SSApp.books.DB.year(y);
      Y.salesTypedBy = { main: {} };
      Y.stockTypedBy = { main: {} };
      delete Y.salesTyped;
      delete Y.taxTypedBy;
      delete Y.begInv;
      delete Y.endInv;
      for (let m = 1; m <= 12; m++) {
        const k = y + '-' + String(m).padStart(2, '0');
        // Jan-Mar 2026: no sales typed
        if (k >= '2025-04' && k <= '2026-11' && !(k >= '2026-01' && k <= '2026-03')) {
          Y.salesTypedBy.main[k] = 20000;
          Y.stockTypedBy.main[k] = 11000;
        }
      }
      if (y === 2025) Y.endInv = 48000;
      await SSApp.books.DB.saveYear(y, Y);
    }
    // five months paid
    S.duties.main.stPaid = ['04', '05', '06', '07', '08'].map(m => ({ id: 'p' + m, from: '2025-' + m + '-01', to: '2025-' + String(+m + 1).padStart(2, '0') + '-01', d: '2025-' + m + '-20', amt: 1450, at: '2025-' + m + '-20T12:00:00Z' }));
    SSApp.save(true);
  });

  // ---------- 1. stock on hand today is its own box ----------
  await step('1', async () => {
    await go('#/loanready', 6000);
    await open4();
    const dec = page.locator('#lr-num tr.lr-dec31');
    const decT = flat(await dec.innerText());
    ok(/^Inventory Dec 31, 2025 \(from Tax year\)/.test(decT) && /\$48,000/.test(decT) && (await dec.locator('input').count()) === 0 && (await dec.locator('a[href="#/books"]', { hasText: 'Change it on Tax year ›' }).count()) === 1, '1. Dec 31 row is read only with "Change it on Tax year ›" ("' + decT + '")');
    const p0 = await page.evaluate(async () => (await SSApp.books.compute(2025, 'all')).profit);
    const now = page.locator('#lr-num input[aria-label="Stock on hand today, at cost"]');
    ok((await now.count()) === 1 && /Balance sheet only\. Tax year is not changed\./.test(await page.locator('#lr-num tr', { has: page.locator('input[aria-label="Stock on hand today, at cost"]') }).innerText()), '1. "Stock on hand today, at cost" box says balance sheet only');
    dialogs.length = 0;
    await now.click();
    await page.keyboard.type('58000');
    await page.keyboard.press('Tab');
    await page.waitForTimeout(1500);
    const r = await page.evaluate(async () => ({ endInv: (await SSApp.books.DB.year(2025)).endInv, now: SSApp.state().loanready.main.over.invNow, profit: (await SSApp.books.compute(2025, 'all')).profit }));
    ok(r.endInv === 48000 && r.now === 58000 && r.profit === p0 && !dialogs.length, '1. typing 58000: no question, Tax year Dec 31 still 48,000, last year\'s profit unchanged (' + JSON.stringify(r) + ', ' + p0 + ')');
    await shot('lender-w35-numbers', '#lr-num');
    await go('#/loanpack', 6000);
    const bs = flat(await page.locator('.lr-pack section', { hasText: '4. Balance sheet' }).innerText());
    ok(/Inventory at cost, owner's figure \$58,000/.test(bs), '1. balance sheet (today) uses today\'s count ("' + bs.slice(0, 160) + '")');
    // the year-end date keeps the Dec 31 figure
    await page.evaluate(() => {
      SSApp.state().loanready.main.bsAt = 'end';
      SSApp.save(true);
    });
    await go('#/loanpack', 6000);
    const bs2 = flat(await page.locator('.lr-pack section', { hasText: '4. Balance sheet' }).innerText());
    ok(/Balance sheet, Dec 31, 2025/.test(bs2) && /Inventory at cost[^$]*\$48,000/.test(bs2) && !/\$58,000/.test(bs2), '1. year-end balance sheet keeps Dec 31\'s $48,000');
    await page.evaluate(() => {
      delete SSApp.state().loanready.main.bsAt;
      SSApp.save(true);
    });
  });

  // ---------- 2. a waiting box is saved before the link is followed ----------
  await step('2', async () => {
    await go('#/loanready', 6000);
    await open4();
    const eq = page.locator('#lr-num input[aria-label="Equipment and fixtures, worth today"]');
    await eq.click();
    await page.keyboard.type('22000');
    // straight to the package link, before the pause runs out (the box never loses focus first in this test)
    await page.evaluate(() => {
      const a = document.querySelector('main a[href="#/loanpack"]');
      a.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      a.click();
    });
    await page.waitForTimeout(300);
    const v = await page.evaluate(() => SSApp.state().loanready.main.over.equipNow);
    ok(v === 22000, '2. equipment $22,000 saved when "Open my lender package" is tapped at once (' + v + ')');
  });

  // ---------- 3, 4. sales tax periods ----------
  await step('3', async () => {
    await go('#/money', 7000);
    const names = await page.evaluate(() => SSApp.daySales.stPeriods().map(p => p.name));
    ok(names[0] === 'April 2025' && names.length === 21 && names.includes('January 2026') && names.includes('June 2026'), '3. monthly: every month from April 2025 to December 2026 (' + names.length + ': ' + names.slice(0, 3).join(', ') + ' …)');
    await page.evaluate(() => {
      const d = document.querySelector('main details.stlist');
      if (d) d.open = true;
    });
    const jan = page.locator('main details.stlist > table tr', { hasText: 'January 2026' });
    const janT = flat(await jan.innerText());
    ok(/No sales typed for this period Add them · We were closed/.test(janT), '3. January 2026: "' + janT + '"');
    await shot('lender-w35-stlist', 'main details.stlist');
    // 4. paid rows stay, folded
    const fold = page.locator('main details.stlist details.stpaidfold');
    ok(flat(await fold.locator('summary').innerText()) === 'Paid (5)', '4. five paid periods fold under "Paid (5)"');
    await fold.evaluate(d => (d.open = true));
    const apr = flat(await fold.locator('tr', { hasText: 'April 2025' }).innerText());
    ok(/✓ Paid \$1,450\.00 on Apr 20/.test(apr) && (await fold.locator('tr.stpaidrow.muted').count()) === 5, '4. paid row kept, greyed: "' + apr + '"');
    ok((await page.locator('main details.stlist > table tr', { hasText: 'April 2025' }).count()) === 0, '4. paid rows are not repeated above the fold');
    // "We were closed" types $0 for January
    await jan.locator('button', { hasText: 'We were closed' }).click();
    await page.waitForTimeout(2500);
    const typed = await page.evaluate(async () => (await SSApp.books.DB.year(2026)).salesTypedBy.main['2026-01']);
    const janT2 = flat(await page.locator('main details.stlist > table tr', { hasText: 'January 2026' }).innerText());
    ok(typed === 0 && /Nothing to pay/.test(janT2) && !/No sales typed/.test(janT2), '3. "We were closed": $0 typed for January 2026 ("' + janT2 + '")');
    // twice a year lists Jan–Jun 2025 too
    const half = await page.evaluate(() => {
      const d = SSApp.state().duties.main;
      d.a.salesTax = 'half';
      SSApp.save(true);
      const r = SSApp.daySales.stPeriods().map(p => p.name);
      d.a.salesTax = 'month';
      SSApp.save(true);
      return r;
    });
    ok(half.join('|') === 'Jan–Jun 2025|Jul–Dec 2025|Jan–Jun 2026|Jul–Dec 2026', '4. twice a year: ' + half.join(', '));
  });

  // ---------- 5. coverage line says both ----------
  await step('5', async () => {
    await page.evaluate(() => {
      SSApp.state().loanready.main.pfs.living = 250000;
      SSApp.save(true);
    });
    await go('#/loanready', 6000);
    const top = flat(await page.locator('#lr-loan .lr-answer').first().innerText());
    ok(/Store: \d+\.\dx \(\$\d+\.\d\d per \$1\) ✓\. After your household costs and income tax: about \$[\d,]+ short a year\./.test(top) && !/less than \$0 for each/.test(top) && !/about \$0\b/.test(top), '5. "' + top + '"');
    await page.evaluate(() => {
      SSApp.state().loanready.main.pfs.living = 30000;
      SSApp.save(true);
    });
    await go('#/loanready', 6000);
    const top2 = flat(await page.locator('#lr-loan .lr-answer').first().innerText());
    ok(/Store: \d+\.\dx \(\$\d+\.\d\d per \$1\) ✓\. After your household costs and income tax: \d+\.\dx \(\$\d+\.\d\d per \$1\)/.test(top2) && /most you could borrow: about \$[\d,]+/.test(top2), '5. household covers it: "' + top2 + '"');
  });

  // ---------- 7. security: the Not included line and the check page stay ----------
  await step('7', async () => {
    await go('#/loanpack', 6000);
    const bs = await page.locator('.lr-pack section', { hasText: '4. Balance sheet' }).innerText();
    const chk = await page
      .locator('.lr-pack section.lr-check')
      .innerText()
      .catch(() => '');
    ok(/Not included: about \$[\d,]+ of taxes not yet confirmed as paid/.test(bs) && /^To check before the bank/.test(chk.trim()), '7. "Not included" line and the check page still print');
  });

  // ---------- 6. Business details ----------
  await step('6', async () => {
    await go('#/bizinfo', 4000);
    const sel = page.locator('main select[name=entity_type]');
    const opts = await sel.locator('option').allInnerTexts();
    ok(['Sole proprietor', 'Single-member LLC', 'LLC (more than one owner)', 'S corp', 'Partnership', 'Other'].every(x => opts.includes(x)), '6. Business type is a choice (' + opts.join(', ') + ')');
    const st = await page.locator('main input[name=state]').inputValue(),
      rate = await page.locator('main input[aria-label="Sales tax rate (%)"]').inputValue();
    ok(st === 'OH' && rate === '7.25', '6. State and sales tax rate come from setup (' + st + ', ' + rate + ')');
    await shot('lender-w35-bizinfo', 'main select[name=entity_type]');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  done();
})().catch(e => {
  console.log('FAIL crashed: ' + ((e && e.stack) || e));
  process.exit(1);
});
