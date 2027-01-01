// Run: node tests/sales-nopos-test.js [screenshot folder]
// Sales without Shopify (Christian, Dec 24 2026; playtest zv263 F3), in the demo app on Dec 24 2026:
//   1. A store with no Shopify: the money screens offer "Type your sales instead" next to Connect Shopify
//   2. Today's sales: one line per day, saving the same day changes it (after Replace); for the books = total - refunds - tax
//   3. Money home "This month": sales in (typed), spent, left, and the tax set-aside the Tax year screen shows
//   4. Tax year: the days add up to the month and replace that month's typed total; an old typed month still counts
//   5. Paste import: preview "N days, $X, nothing doubled"; a day already in is replaced only after asking
//   6. Weekly summary and "Can I pay my bills?" use the typed days
//   7. With Shopify on, a typed day Shopify has is not counted twice
//   8. The new screen has its why, its "?" help and a lesson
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
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
};
(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (err) {
    console.log('SKIP browser part: no playwright');
    return done();
  }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-24T15:00:00'));
  await c.route('https://shop.test/**', rt => {
    const u = new URL(rt.request().url());
    let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q);
    if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  const page = await c.newPage();
  const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text());
  });
  let dialogs = 0;
  page.on('dialog', d => {
    dialogs++;
    d.accept();
  });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales, null, { timeout: 20000 });
  const txt = () => page.locator('main').innerText();
  const go = async (hash, tier) => {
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
    await page.waitForTimeout(1000);
  };
  await page.evaluate(() => {
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none' }); // Quick start: "Something else, or nothing yet"
    S.cashflow = S.cashflow || {};
    S.cashflow[S.site] = Object.assign({}, S.cashflow[S.site], { days: {} });
    S.booksLocal = S.booksLocal || { years: {}, assets: [], inv: [] };
    S.booksLocal.years[2026] = Object.assign({}, S.booksLocal.years[2026] || {}, { salesTyped: { '2026-11': 1000, '2026-12': 9999 } });
    SSApp.save(true);
  });
  const statFor = label =>
    page.evaluate(l => {
      const s = [...document.querySelectorAll('main .stat')].find(x => x.querySelector('span') && x.querySelector('span').textContent.startsWith(l));
      return s ? s.querySelector('b').textContent : null;
    }, label);
  const num = s => +String(s || '').replace(/[^\d.-]/g, '');
  const days = () => page.evaluate(() => SSApp.state().cashflow[SSApp.state().site].days);

  // ---------- 1. no Shopify, nothing typed: offer typing next to Connect Shopify ----------
  await go('#/week/2026-12-20', 'manager');
  let t = await txt();
  ok(/Type your sales instead/.test(t), 'Weekly summary offers "Type your sales instead"');
  await go('#/taxsum');
  t = await txt();
  // wave 7 (zv308): month totals typed on Tax year now count as sales here, so the card names them instead of "No sales"
  ok((/No sales are in the app for 2026 yet/.test(t) || /Typed as month totals on Tax year for 2026/.test(t)) && (await page.locator('main a:has-text("Type your sales instead")').count()) > 0, 'Tax summary offers "Type your sales instead"');
  await go('#/cashflow', 'manager');
  ok((await page.locator('main a[href="#/sales"]').count()) > 0, '"Can I pay my bills?" links to typing sales');
  await go('#/money');
  t = await txt();
  // wave 6 (zv297 #1): no days typed, so December's month total typed on Tax year is this month's sales
  ok(/This month/.test(t) && /Sales typed as a month total on Tax year/.test(t) && !/No sales (typed in|rung up|in) yet/.test(t), 'Money home: "This month" uses the month total typed on Tax year');
  ok((await page.locator('main .thismonth a[href="#/sales"]').count()) === 1, 'the card links to add today\'s sales');

  // ---------- 2. Today's sales ----------
  await go('#/sales', 'manager');
  t = await txt();
  ok(/Today's sales/.test(t) && (await page.locator('main input[name=d]').inputValue()) === '2026-12-24', 'Today\'s sales opens on today for a manager');
  const fill = async o => {
    for (const k in o) await page.fill('main input[name=' + k + ']', String(o[k]));
  };
  await fill({ total: 500, cash: 200, card: 300, refunds: 20, tax: 25 });
  if (OUT) await page.screenshot({ path: path.join(OUT, 'sales-form.png') });
  await page.click('main form button[type=submit]');
  await page.waitForTimeout(500);
  let d = await days();
  ok(d['2026-12-24'] && d['2026-12-24'].total === 500 && d['2026-12-24'].tax === 25, 'the day is saved in the shared money area');
  t = await txt();
  ok(/December so far: \$455\.00/.test(t), 'for the books = 500 - 20 refunds - 25 tax = $455.00');
  await go('#/sales/2026-12-24', 'manager');
  ok((await page.locator('main input[name=total]').inputValue()) === '500', 'opening the day shows what was typed');
  await fill({ total: 520 });
  await page.click('main form button[type=submit]');
  await page.waitForTimeout(300);
  // fixp16 (p35): another total for a saved day asks "Add as another line" or "Replace"
  await page.click('main .salesask .linerep');
  await page.waitForTimeout(500);
  d = await days();
  ok(Object.keys(d).length === 1 && d['2026-12-24'].total === 520, 'saving the same day changes it: still one line');
  await page.evaluate(() => {
    const S = SSApp.state();
    S.exp.push({ id: 'salestest1', date: '2026-12-22', site: S.site, cat: 'Inventory purchases', amt: 100, note: 'test stock' });
    SSApp.save(true);
  });

  // ---------- 3. Money home ----------
  await go('#/money');
  const m = await page.evaluate(() => SSApp.daySales.thisMonth());
  ok(m.src === 'typed' && m.sales === 475, 'this month\'s sales are the typed day (' + m.sales + ')');
  const salesIn = await statFor('Sales in'),
    spent = await statFor('Spent'),
    left = (await statFor('Left')) || '-' + (await statFor('Short')); // wave 4: Short shows the amount short
  t = await txt();
  // wave 9 (zv325 #2): one typed day of 24 is not a month: no left or short figure, it says what is missing
  ok(num(salesIn) === 475 && num(spent) > 0 && left === '-null' && /Sales missing for 23 of 24 days: connect your register or type them/.test(t), 'card: sales in and spent, and "Sales missing for 23 of 24 days" instead of left (' + [salesIn, spent, left].join(' / ') + ')');
  ok(/Sales you typed or brought in: 1 day/.test(t), 'the card says where sales come from');
  const cardTax = (t.match(/Income tax for 2026: (?:Rough: [^$]*?)?about (\$[\d,.]+)/) || [])[1]; // wave 11: may start with "Rough: no stock bought is logged for …"
  if (OUT) await page.locator('main .thismonth').screenshot({ path: path.join(OUT, 'sales-thismonth.png') });

  // ---------- 4. Tax year ----------
  await go('#/books');
  const taxYear = await statFor('Set aside for tax');
  ok(cardTax && taxYear && num(cardTax) === num(taxYear), 'Money card tax set-aside matches Tax year (' + cardTax + ' / ' + taxYear + ')');
  const mo = await page.evaluate(async () => {
    const c = await SSApp.books.compute(2026);
    return { nov: c.months[10].sales, dec: c.months[11].sales, total: c.salesTotal };
  });
  ok(mo.dec === 475, 'December = the typed days, replacing the typed month total 9999 (' + mo.dec + ')');
  ok(mo.nov === 1000, 'an old typed month with no days still counts (' + mo.nov + ')');
  ok((await page.locator('main td a[href="#/sales"]').count()) === 1, 'Tax year\'s December row links to the days');

  // ---------- 5. paste import ----------
  await go('#/sales/import', 'owner');
  ok(await page.locator('#salesimport').evaluate(x => x.open), 'the import opens from Money\'s link');
  await page.fill('main textarea', 'Date,Total,Cash,Card,Refunds,Tax\n12/21/2026,"$1,000.00",400,600,0,50\n2026-12-22,300,,,10,15\n');
  await page.waitForTimeout(500);
  t = await txt();
  ok(/2 days, \$1,225\.00 for the books, nothing doubled\./.test(t), 'preview: "2 days, $1,225.00 for the books, nothing doubled."');
  await page.fill('main textarea', 'Date\tTotal\n2026-12-21\t1000\n2026-12-24\t600\n2026-12-24\t610\n');
  await page.waitForTimeout(500);
  t = await txt();
  ok(/1 day already in\. Saving asks before it replaces them/.test(t) && /came twice in the paste/.test(t) && !/nothing doubled/.test(t), 'a day already in and a doubled date are named, not hidden');
  const before = dialogs;
  // wave 5 (zv288): no tax column, so it asks first whether the totals have sales tax in them
  await page.click('main .importpv button:has-text("No, sales only")');
  await page.waitForTimeout(300);
  await page.click('main .importpv button:has-text("Save")');
  await page.waitForTimeout(500);
  d = await days();
  ok(dialogs === before + 1 && d['2026-12-24'].total === 610 && d['2026-12-21'].total === 1000, 'saving asked once, then replaced the day');
  ok(Object.keys(d).length === 2, 'no day is stored twice');

  // ---------- 6. weekly summary and cash forecast ----------
  await go('#/week/2026-12-20', 'manager');
  t = await txt();
  ok(/Sales\s+\$1,610\.00/.test(t), 'Weekly summary sales = the typed days of that week');
  ok(/Stock bought this week \(Expenses\)\s+\$100\.00/.test(t), 'with no item costs, stock bought stands in for them');
  ok(!/Connect Shopify or type your sales/.test(t), 'no "Connect Shopify" in the sales rows once days are typed');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'sales-weekly.png') });
  await page.evaluate(() => {
    const S = SSApp.state();
    S.cashflow[S.site].bank = 5000;
    SSApp.save(true);
  });
  await go('#/cashflow', 'manager');
  t = await page.locator('main').evaluate(x => x.textContent);
  ok(/From the days typed on Today's sales/.test(t), '"Can I pay my bills?" uses the typed days for a usual week');
  await go('#/taxsum');
  t = await txt();
  ok(/Typed or brought in for 2026: \$1,610\.00 for the books \(2 days\)/.test(t), 'Tax summary totals the typed days');

  // ---------- 7. Shopify on: no double counting ----------
  const sh = await page.evaluate(async () => {
    const S = SSApp.state();
    S.setup[S.site].pos = 'shopify';
    delete S.booksLocal.years[2026].salesTyped['2026-12'];
    const shop = await SSApp.daySales.shopDays('2026-12-01', '2026-12-25'),
      m = await SSApp.daySales.thisMonth(),
      c = await SSApp.books.compute(2026);
    return { shop: shop.net, sales: m.sales, src: m.src, dec: c.months[11].sales, synced: c.months[11].synced };
  });
  ok(sh.src === 'shopify' && Math.abs(sh.sales - sh.shop) < 0.01, 'with Shopify, typed days Shopify has are not added (' + sh.sales + ' = ' + sh.shop + ')');
  ok(sh.dec === sh.synced, 'Tax year with Shopify: December is Shopify\'s number, not Shopify + typed');
  await page.evaluate(() => {
    const S = SSApp.state();
    S.setup[S.site].pos = 'none';
    SSApp.save(true);
  });

  // ---------- 8. help ----------
  const hp = await page.evaluate(() => ({
    why: !!(SSWhy.screens && SSWhy.screens.sales),
    help: !!SSRamp.helpLines().sales,
    learn: ((SSBasicsData.learnAt || {}).sales || []).every(id => SSBasicsData.lessons[id]),
    listed: SSAreas.GROUPS.money["How it's going"].includes('sales'),
  }));
  ok(hp.why && hp.help && hp.learn && hp.listed, 'Today\'s sales has its why, "?" help, lesson and a Money tile');
  await go('#/sales', 'staff');
  ok((await page.locator('main input[name=total]').count()) === 0, 'staff cannot open Today\'s sales');

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
  done();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
