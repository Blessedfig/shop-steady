// Run: node tests/books-w12-test.js [screenshot folder]
// "One set of money numbers", part 1: the books agree (wave 12, Dec 26 anchor panel a02, a05, a06, a07), in the demo app:
//   1. Money and Tax year count the same December pay from the time clock, so pay and "left" match (a05)
//   2. a pay run marked paid keeps the clock estimate for the month's other days, labelled (a07)
//   3. a Payroll expense typed by hand still stands for the whole month (nothing counts twice)
//   4. Money > Last month: the spending list follows the switch (a07)
//   5. one estimated tax block on Money, Owner pay and Tax summary; nothing recorded = "not recorded yet" (a05, a06)
//   6. recording an IRS payment says what was saved (a02)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); process.exit(0); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-26T12:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => { SSShifts.ensure(); SSApp.state().tier = 'owner'; SSApp.save(true); });
  const go = async (hash, wait) => { await page.evaluate(x => { SSApp.state().tier = 'owner'; location.hash = '#/x'; location.hash = x; SSApp.route(); }, hash); await page.waitForTimeout(wait || 2500); };
  const lastToast = () => page.evaluate(() => { const l = [...document.querySelectorAll('.toast')]; return l.length ? l[l.length - 1].textContent : ''; });
  // Money's month next to Tax year's month (Cash left in the month table: sales less stock, bills, pay and loan payments)
  const both = () => page.evaluate(async () => {
    const A = SSApp, m = await A.daySales.thisMonth(false), c = await A.books.compute(2026, A.state().site), d = c.months[11];
    const net = d.sales - d.invBuy - d.stockExtra - d.other - Object.values(d.costs).reduce((a, v) => a + v.counts, 0) - d.pay - d.loanPaid;
    return { pay: m.pay, spent: m.spent, left: m.left, runs: m.payRuns, gaps: m.payGaps, tyPay: d.pay, tyLeft: Math.round(net * 100) / 100, l26: c.lines['26'] || 0, l23: c.lines['23'] || 0, clock: c.clockPay };
  });

  // ---------- 1. the same December on Money and Tax year ----------
  const a = await both();
  ok(a.pay > 0 && a.tyPay === a.pay, '1. Tax year counts the same December pay from the time clock as Money ($' + a.pay + ' / $' + a.tyPay + ')');
  ok(Math.abs(a.left - a.tyLeft) < 0.01, '1. December left: Money $' + a.left + ', Tax year Cash left $' + a.tyLeft);
  ok(Math.abs(a.l26 + a.l23 - a.clock) < 0.02 && a.l23 > 0, '1. the pay is written off: wages on line 26, employer taxes on line 23');
  await page.evaluate(() => { SSApp.state().booksSite = SSApp.state().site; SSApp.save(true); }); // this store, like Money
  await go('#/books', 3500);
  const decRow = await page.evaluate(() => { const r = [...document.querySelectorAll('main table.t tr')].find(x => /^Dec/.test((x.cells[0] || {}).textContent || '')); return r ? [...r.cells].map(x => x.innerText.replace(/\n/g, ' ')) : []; });
  ok(decRow.some(x => /Time clock: about \$[\d,.]+/.test(x)), '1. the month table shows the pay from the time clock (' + decRow.join(' | ') + ')');
  ok(decRow.length && decRow[decRow.length - 1].replace(/[$,]/g, '') === a.left.toFixed(2), '1. Dec Cash left on Tax year is Money\'s Left');

  // ---------- 2. a pay run marked paid (the way Pay run > Mark as paid saves it) ----------
  await page.evaluate(() => { const S = SSApp.state(), P = (S.payroll = S.payroll || {}), id = 'run-' + S.site + '-2026-12-06-2026-12-19', src = 'payroll:' + id;
    (P.runs = P.runs || []).push({ id, site: S.site, start: '2026-12-06', end: '2026-12-19', payday: '2026-12-24', rows: [], status: 'paid', paid: { gross: 900, tax: 99, fee: 0 } });
    S.exp.push({ id: 'pay-' + id + '-wages', site: S.site, date: '2026-12-24', cat: 'Payroll', amt: 900, status: 'ok', src }, { id: 'pay-' + id + '-tax', site: S.site, date: '2026-12-24', cat: 'Payroll taxes', amt: 99, status: 'ok', src });
    SSApp.save(true); });
  const p = await both(), other = await page.evaluate(() => SSApp.laborDetail('2026-12-01', '2026-12-05').cost + SSApp.laborDetail('2026-12-20', '2026-12-26').cost);
  ok(p.runs === 1 && JSON.stringify(p.gaps) === '[["2026-12-01","2026-12-05"],["2026-12-20","2026-12-26"]]', '2. the estimate is for the days the run does not cover: ' + JSON.stringify(p.gaps));
  ok(p.pay > 0 && Math.abs(p.pay - other) < 0.02, '2. the clock estimate for the other days stays ($' + p.pay + ')');
  ok(p.spent + p.pay >= a.spent + 999 + other - 0.02, '2. Spent never drops below expenses + the paid run + the estimate for other days ($' + (p.spent + p.pay).toFixed(2) + ')');
  ok(p.tyPay === p.pay && Math.abs(p.left - p.tyLeft) < 0.01, '2. Tax year still agrees with Money ($' + p.left + ' / $' + p.tyLeft + ')');
  await go('#/money', 3500);
  const card = await page.locator('main .thismonth').innerText();
  ok(/staff pay estimated for days outside paid pay runs/.test(card) && /an estimate for the days no paid pay run covers \(Dec 1 to 5 and Dec 20 to 26\)/.test(card), '2. Money labels the estimated part and its days');
  if (OUT) await page.locator('main .thismonth').screenshot({ path: path.join(OUT, 'books-w12-money.png') });

  // ---------- 3. a Payroll bill typed by hand: no clock estimate on top ----------
  await page.evaluate(() => { const S = SSApp.state(); S.exp.push({ id: 'w12hand', site: S.site, date: '2026-12-15', cat: 'Payroll', amt: 1500, status: 'ok' }); SSApp.save(true); });
  const hnd = await both();
  ok(hnd.pay === 0 && hnd.tyPay === 0 && Math.abs(hnd.left - hnd.tyLeft) < 0.01, '3. pay typed by hand in Expenses stands for the month on both screens');
  await page.evaluate(() => { const S = SSApp.state(); S.exp = S.exp.filter(x => x.id !== 'w12hand'); SSApp.save(true); });

  // ---------- 4. Last month: the spending list follows ----------
  await go('#/money', 3500);
  const spend = () => page.locator('main .monthspend').innerText();
  ok(/This month’s spending, /.test(await spend()), '4. this month: the list says this month');
  await page.locator('main .thismonth .seg button', { hasText: 'Last month' }).click(); await page.waitForTimeout(1500);
  const nov = await spend(), novTot = await page.evaluate(() => { const S = SSApp.state(); return S.exp.filter(x => x.site === S.site && String(x.date).startsWith('2026-11')).reduce((a, x) => a + (+x.amt || 0), 0); });
  ok(/^November spending, /.test(nov) && nov.includes('Total: ' + '$' + novTot.toLocaleString('en-US', { minimumFractionDigits: 2 })), '4. Last month: November spending, with November\'s total (' + nov.split('\n')[0] + ')');
  await page.locator('main .thismonth .seg button', { hasText: 'This month' }).click(); await page.waitForTimeout(1500);
  ok(/This month’s spending, /.test(await spend()), '4. and back');

  // ---------- 5. one estimated tax block ----------
  const block = {};
  for (const [k, hs, sel] of [['Money', '#/money', 'main .taxblock'], ['Owner pay', '#/ownerpay', 'main .taxdue-box'], ['Tax summary', '#/taxsum', 'main .taxdue-box']]) {
    await go(hs, 4000); block[k] = (await page.locator(sel).first().evaluate(b => [...b.querySelectorAll('.taxdue, .taxmissedpast')].map(x => x.innerText).join('\n'))).replace(/^Estimated income tax\n+/, '').replace(/ Record a payment/, '').replace(/\s+/g, ' ').trim(); }
  ok(new Set(Object.values(block)).size === 1, '5. Money, Owner pay and Tax summary tell the same story: ' + block.Money);
  ok(/^2026 estimated tax Next payment: about \$[\d,]+ by Jan 15, 2027 \(estimate, if the earlier ones were paid\)/.test(block.Money) && /Not recorded: Apr 15, Jun 15, Sep 15\. Already paid\? Mark them paid Record it Not paid/.test(block.Money), '5. 2026: this payment, the earlier ones "not recorded yet"');
  ok(/2025 estimated tax (?:Not recorded: |Not answered: did you pay 2025\? Due )Apr 15, Jun 16, Sep 15, Jan 15, 2026 \(about \$[\d,]+ each\)\.(?: Already paid\?)? Mark them paid Record it Not paid/.test(block.Money), '5. 2025 on its own line, "not recorded yet"');
  ok(!/missed|late charge|for earlier ones/.test(block.Money), '5. nothing recorded is not called missed or owed');
  const due = await page.evaluate(async () => (await SSApp.books.taxDue()));
  await go('#/home', 2500);
  const taxNeed = () => page.evaluate(() => SSAreas.needsList().map(x => x.t).find(t => /estimated tax|Income tax estimate/i.test(t)) || '');
  await taxNeed(); await page.waitForTimeout(2500); // the first look works the figure out
  const today = await taxNeed();
  ok(today.startsWith('Income tax estimate: ') && today.includes('$' + due.amount.toLocaleString('en-US')) && block.Money.includes('about $' + due.amount.toLocaleString('en-US') + ' by Jan 15, 2027'), '5. Today says the same amount: ' + today);

  // ---------- 6. record an IRS payment ----------
  await go('#/money', 4000);
  const line = page.locator('main .taxmissedpast');
  await line.locator('button:has-text("Record it")').click(); await page.waitForTimeout(300);
  await line.locator('select[aria-label="Which payment"]').selectOption({ label: 'Q2 2025, due Jun 16' });
  await line.locator('input[aria-label="Day you paid"]').fill('2025-06-13'); await line.locator('input[aria-label="Amount paid ($)"]').fill('2478');
  await line.locator('button:has-text("Save payment")').click(); await page.waitForTimeout(400);
  ok(/^Saved: \$2,478 estimated tax, Q2 2025 \(IRS\)/.test(await lastToast()), '6. the toast says what was saved: ' + await lastToast());
  await page.waitForTimeout(3000);
  // w15 (a06): the others stay "not recorded" (asked, not assumed unpaid) after one is recorded
  ok(/(?:Not recorded: |Not answered: did you pay 2025\? Due )Apr 15, Sep 15, Jan 15/.test(await page.locator('main .taxmissedpast').innerText().catch(() => '')), '6. once one is recorded, the others are still asked about, not called unpaid');
  if (OUT) await page.locator('main .taxblock').screenshot({ path: path.join(OUT, 'books-w12-tax.png') });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
