// Run: node tests/taxfix-w20-test.js [screenshot folder]
// Dec 27 anchor 9 playtests (a02, a05, a06): tax answers are the owner's real amounts, and one figure everywhere.
// Demo app with its two stores (main and stays), opened Apr 15, 2025, typed months with sales tax, nothing paid yet:
//   1. "Before the app?" card: "Yes, all paid" marks only the sales tax periods (it says how many first); estimated
//      income tax rows have empty amount boxes and a day; Save keeps only what was typed, empty = not paid; Undo
//   2. "All stores" income tax is the same number whichever store is picked (staff pay of every store, once)
//   3. A store with no sales of its own: "No sales tax collected at this location", not the other store's periods
//   4. Get loan-ready: the "sales 15% lower" test lowers income tax too, and says what it changes
//   5. The month the store opened counts as the part it was open, and is never "your slowest month"
//   6. Lender package: Print asks first while taxes are not answered; no app name on the papers
//   7. Money's headline is a range until the question is answered
//   + Recent changes names "Marked N sales tax periods paid (before the app)", even with a device clock off
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-27T15:00:00'));
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.daySales && SSApp.changeWords && SSApp.changeWords.moneyName, null, { timeout: 20000 });
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 2500); await page.evaluate(() => document.querySelectorAll('details.taxcatch, details.safold').forEach(d => (d.open = true))); await page.waitForTimeout(100); }; // ownmoney-w21: the catch-up card is folded
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, 'main'); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv;';
  const num = x => +((String(x).match(/\$([\d,]+(?:\.\d+)?)/) || [0, '0'])[1].replace(/,/g, ''));
  const ms = (y, list, v, first) => '{' + list.map(m => "'" + y + '-' + m + "': " + (first != null && m === list[0] ? first : v)).join(', ') + '}';
  const M25 = ['04', '05', '06', '07', '08', '09', '10', '11', '12'], M26 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'];

  // ---------- the store: two locations, sales typed for main only ----------
  await page.evaluate(() => { const S = SSApp.state(); S.site = 'main'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    // no register: the demo's made-up Shopify months follow the store picked (demo only), so both say none
    ['main', 'stays'].forEach(k => (S.setup[k] = Object.assign({}, S.setup[k], { pos: 'none', quick: { done: true } })));
    S.exp = []; S.cashflow = S.cashflow || {}; S.cashflow.main = { bank: 20000, days: { '2026-12-21': { total: 1055, tax: 55, at: '2026-12-21T21:00:00Z' }, '2026-12-22': { total: 1055, tax: 55, at: '2026-12-22T21:00:00Z' } } };
    S.cashflow.stays = { days: {} };
    S.tax = Object.assign({}, S.tax, { opened: '2025-04-15', filed: {} }); delete S.tax.paidOut;
    S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] });
    S.duties = { main: { a: { salesTax: 'quarter' }, stPaid: [] }, stays: { a: { salesTax: 'quarter' }, stPaid: [] } };
    S.household = { costs: [{ id: 'h1', t: 'Food and gas', amt: 1500, per: 'month', who: 'me', side: 'home' }], incomes: [], taxMonth: 0 };
    S.loanready = { main: { noPay: true, noRent: true, amount: 25000, rate: 9.25, years: 5, purpose: 3, year: 2025, set: { amount: true } } };
    S.booksSite = 'all'; delete S.booksYear; SSApp.save(true); });
  // April 2025 is half a month (opened the 15th): $10,000. Other months $30,000, sales tax 5.5%, stock bought half.
  await setYear(2025, clean + 'Y.salesTypedBy = { [site]: ' + ms(2025, M25, 30000, 10000) + ' }; Y.taxTypedBy = { [site]: ' + ms(2025, M25, 1650, 550) + ' }; Y.stockTypedBy = { [site]: ' + ms(2025, M25, 15000, 5000) + ' }; Y.rentTypedBy = { [site]: ' + ms(2025, M25, 2000) + ' }; Y.begInv = 0; Y.endInv = 20000;');
  await setYear(2026, clean + 'Y.salesTypedBy = { [site]: ' + ms(2026, M26, 30000) + ' }; Y.taxTypedBy = { [site]: ' + ms(2026, M26, 1650) + ' }; Y.stockTypedBy = { [site]: ' + ms(2026, M26, 15000) + ' }; Y.rentTypedBy = { [site]: ' + ms(2026, M26, 2000) + ' };');

  // ---------- 2. one "All stores" income tax, whichever store is picked ----------
  const per = await page.evaluate(async () => { const S = SSApp.state(), out = {};
    for (const s of ['main', 'stays']) { S.site = s; const d = await SSApp.books.taxDue(); out[s] = { set: Math.round(d.set), amount: d.amount }; }
    S.site = 'main';
    const pay = id => SSApp.daySales.monthPay('2026-12-01', '2026-12-27', id).cost;
    out.sum = Math.round((pay('main') + pay('stays')) * 100) / 100; out.all = Math.round(pay('all') * 100) / 100;
    out.teams = Object.keys(S.shifts.team || {}).filter(k => (S.shifts.team[k] || []).length);
    return out; });
  ok(per.main.set > 0 && per.main.set === per.stays.set && per.main.amount === per.stays.amount, '2. income tax for all stores is the same on both stores (' + JSON.stringify(per) + ')');
  ok(per.teams.length === 2 && per.all > 0 && Math.abs(per.all - per.sum) < 0.02, '2. staff pay for all stores adds up each store\'s own (' + per.all + ' = ' + per.sum + ')');

  // ---------- 6. lender package: ask before printing taxes not answered ----------
  await go('#/loanpack', 4000);
  const pk = await page.locator('.lr-pack').innerText();
  // fixw34 (a02): not answered is not a debt: its own "To check before the bank" page, off the balance sheet
  ok(!/Taxes owed, not confirmed/.test(pk) && /To check before the bank/.test(pk), '6. not answered: off the balance sheet, on the check page');
  ok(!/Downtown Stube/.test(pk) && !/Made with/.test(pk), '6. no app name on the lender papers');
  // fixw30 (a02): over $1,000 not answered, two buttons (not a yes/no box)
  await page.evaluate(() => { window.__printed = 0; window.confirm = () => true; window.print = () => { window.__printed++; }; });
  await page.locator('button:has-text("Print or save as PDF")').click(); await page.waitForTimeout(400);
  const nca = (await page.locator('main .lr-ncask').innerText()).replace(/\s+/g, ' ').trim();
  let pr = await page.evaluate(() => ({ printed: window.__printed }));
  ok(/^Paid, still owed, or don't know\? \$[\d,]+ of tax is not answered yet\./.test(nca) && pr.printed === 0, '6. Print asks first (' + nca.slice(0, 160) + ')');
  await page.locator('main .lr-ncask button', { hasText: 'Print now' }).click(); await page.waitForTimeout(400);
  pr = await page.evaluate(() => ({ printed: window.__printed }));
  ok(pr.printed === 1, '6. "Print now" prints');

  // ---------- 4, 5. Get loan-ready ----------
  const N = await page.evaluate(async () => { const n = await SSApp.capital.storeNumbers(2025); return { eff: n.monthsEff, months: n.months, part: n.part, slow: n.slowMonth }; });
  ok(N.months === 9 && N.eff === 8.5 && Math.abs(N.part - 12 / 8.5) < 1e-9, '5. opened Apr 15: 9 months of sales count as 8.5 (' + JSON.stringify(N) + ')');
  ok(N.slow === 30000, '5. the half April is not "your slowest month" (' + N.slow + ')');
  await go('#/loanready', 3500);
  const lr = await page.locator('#lr-loan').innerText().catch(() => '');
  ok(/A yearly estimate from 8\.5 months of cash flow/.test(lr), '5. Get loan-ready says 8.5 months');
  ok(/The test lowers sales, so gross profit and income tax are lower; costs and payments stay the same\./.test(lr), '4. the "sales 15% lower" line says what the test changes');
  // the stress coverage is worked out with the income tax at the lower profit
  const st = await page.evaluate(async () => {
    const n = await SSApp.capital.storeNumbers(2025), rate = n.c.rate, k = n.part || 1, margin = 1 - n.cogs / n.sales;
    const low = n.profit - n.sales * 0.15 * margin, liv = p => 18000 + Math.round(Math.max(0, p * k) * rate);
    return { low, k, livFixed: liv(n.profit), livLow: liv(low), rate };
  });
  const s15 = num((lr.match(/with sales 15% lower, (\$[\d.]+)/) || [])[1] || '');
  ok(st.livLow < st.livFixed, '4. household costs in the test use the lower income tax (' + st.livLow + ' < ' + st.livFixed + ')');
  ok(/with sales 15% lower, \$[\d.]+ for each \$1/.test(lr) && s15 > 0, '4. the 15% line shows coverage (' + s15 + ')');
  if (OUT) await page.locator('#lr-loan').screenshot({ path: path.join(OUT, 'taxfix-w20-loan.png') });

  // ---------- 7, 1. Money: the question, and the headline as a range until it is answered ----------
  await go('#/money', 5000);
  // fixw29 (anchor 17): one question per year ("Were your past taxes filed and paid?"); the figure is what is surely
  // owed, and what is not answered is its own line
  const card = page.locator('.catchtop .yrask');
  await card.waitFor({ timeout: 8000 }).catch(() => {});
  const ys = await card.locator('.yrrow').evaluateAll(l => l.map(x => x.dataset.y));
  const yA = ys[0], row = card.locator('.yrrow[data-y="' + yA + '"]');
  const stN = await page.evaluate(async y => (await SSApp.daySales.taxOwed()).unsure.filter(p => +p.y === +y).length, yA);
  ok(ys.length >= 1 && stN >= 1 && /Yes, all of \d{4}/.test(await card.innerText()), '1. one row a year with Yes / Some / Not yet (' + ys.join(', ') + ')');
  const head = async () => (await page.locator('.setaside p.samain b').first().innerText().catch(() => '')).trim();
  const h0 = await head();
  ok(/^Set aside for tax: about \$[\d,.]+$/.test(h0) && /Tell us which past taxes you paid /.test(await page.locator('.setaside').innerText()), '7. one figure, nothing unrecorded taken off, the rest on its own line (' + h0 + ')');
  if (OUT) await page.locator('.setaside').screenshot({ path: path.join(OUT, 'taxfix-w20-ask.png') });
  // the amounts form for that year's estimates: every row starts empty, with a day box
  await row.locator('button:text-is("Some")').click(); await page.waitForTimeout(300);
  await row.locator('details.yrestamt summary').click(); await page.waitForTimeout(300);
  const vals = await row.locator('.estbefore input[type=number]').evaluateAll(l => l.map(x => x.value));
  ok(vals.length >= 1 && vals.every(v => v === ''), '1. every payment row starts with an empty amount (' + vals.length + ' rows)');
  ok(await row.locator('.estbefore input[type=date]').count() === vals.length, '1. and a day box each');
  // Save: what was typed, with its day; the empty ones are kept as not paid
  const rows = row.locator('.estbefore input[type=number]');
  const n = await rows.count();
  await rows.first().fill('1500');
  await row.locator('.estbefore input[type=date]').first().fill(yA + '-06-12');
  ok(new RegExp('^Save: 1 paid, ' + (n - 1) + ' not paid$').test(await row.locator('.estbefore > button').innerText()), '1. Save says what it keeps');
  const no0 = await page.evaluate(() => (SSApp.state().payroll.estNo || []).slice());
  await row.locator('.estbefore > button').click(); await page.waitForTimeout(2500);
  const e1 = await page.evaluate(() => { const p = SSApp.state().payroll; return { est: p.est.map(x => ({ y: x.y, q: x.q, amt: x.amt, date: x.date, before: x.before })), no: p.estNo.slice() }; });
  const tot = Math.round(e1.est.reduce((a, x) => a + x.amt, 0) * 100) / 100;
  ok(tot === 1500 && e1.est.every(x => x.date === yA + '-06-12' && x.before && x.y === e1.est[0].y && x.q === e1.est[0].q), '1. saved exactly the $1,500 typed, on its day (' + JSON.stringify(e1.est) + ')');
  ok(e1.no.length === no0.length + n - 1, '1. the empty ones are kept as not paid (' + e1.no.join(' ') + ')');
  const nm2 = await page.evaluate(() => SSApp.changeWords.moneyName({ tbl: 'app_docs', ref: 'payroll', op: 'update', at: SSApp.state().payroll.est[0].at }));
  ok(nm2 === 'Estimated income tax payment recorded: $1,500 (before the app)', '1. Recent changes: "' + nm2 + '"');
  // Undo takes them off and asks again
  await page.locator('#toasttray .toast button:has-text("Undo")').click(); await page.waitForTimeout(2500);
  const e2 = await page.evaluate(() => { const p = SSApp.state().payroll; return { est: p.est.length, no: p.estNo.length }; });
  ok(e2.est === 0 && e2.no === no0.length && await card.locator('.yrrow[data-y="' + yA + '"]').count() === 1, '1. Undo takes the payment off and asks again (' + JSON.stringify(e2) + ')');
  // Some, sales tax ticked: no amount, no day, and no income tax made up
  const left0 = await page.evaluate(async () => (await SSApp.daySales.taxOwed()).left);
  if (!(await row.locator('.yrsome label').count())) await row.locator('button:text-is("Some")').click();
  const lb = row.locator('.yrsome label');
  let ticked = 0;
  for (let k = 0; k < (await lb.count()); k++) if (/Sales tax/.test(await lb.nth(k).innerText())) { await lb.nth(k).locator('select').selectOption('paid'); ticked++; }
  // fixw32 (a07): Paid shows what was sent (filled with the tax collected); emptied, it saves no amount
  const pb1 = row.locator('.stpaidbox:visible input[type=text]');
  for (let k = 0; k < (await pb1.count()); k++) await pb1.nth(k).fill('');
  await row.locator('.yrsome > button').click(); await page.waitForTimeout(2500);
  const y1 = await page.evaluate(() => { const S = SSApp.state(), d = S.duties.main; return { st: d.stPaid.length, b: d.stPaid.every(x => x.before && x.d === '' && x.amt == null), est: (S.payroll.est || []).length, at: (d.stPaid[0] || {}).at }; });
  ok(y1.st === stN && ticked === stN && y1.b && y1.est === 0, '1. the ticked sales tax periods are saved paid, no amount; no income tax recorded (' + JSON.stringify(y1) + ')');
  const toast1 = await page.locator('#toasttray').innerText().catch(() => '');
  // fixw39: one line of every period's state
  ok(/Sales tax .+ paid/.test(toast1), '1. the toast says what was marked (' + toast1.trim().split('\n')[0] + ')');
  const left1 = await page.evaluate(async () => (await SSApp.daySales.taxOwed()).left);
  ok(left1 >= left0 - 0.01, '1. the set-aside did not fall: no income tax payment was made up (' + left0 + ' -> ' + left1 + ')');
  // Recent changes: the change log row carries the server's time; this device's clock is 18 hours off
  const nm = await page.evaluate(([n, at]) => { const W = SSApp.changeWords, far = new Date(new Date(at).getTime() + 18 * 36e5).toISOString();
    return [W.moneyName({ tbl: 'app_docs', ref: 'duties', op: 'update', at: far, n_before: 4, n_after: 4 + n }), W.moneyName({ tbl: 'app_docs', ref: 'duties', op: 'update', at }), W.moneyName({ tbl: 'app_docs', ref: 'duties', op: 'update', at: far, n_before: 4, n_after: 5 })]; }, [stN, y1.at]);
  ok(nm[0] === 'Marked ' + stN + ' sales tax ' + (stN === 1 ? 'period' : 'periods') + ' paid (before the app)' && nm[1] === nm[0], '1. Recent changes: "' + nm[0] + '"');
  ok(stN === 1 || nm[2] === '', '1. an unrelated duties change is not given that name');
  const h1 = await head();
  ok(/^Set aside for tax: about \$[\d,.]+$/.test(h1), '7. answered: one figure (' + h1 + ')');

  // ---------- 3. the second location, with no sales of its own ----------
  const t3 = await page.evaluate(async () => { const S = SSApp.state(); S.site = 'stays'; const o = await SSApp.daySales.taxOwed(); S.site = 'main'; const m = await SSApp.daySales.taxOwed(); return { stays: o.sales, unsure: o.unsure.length, late: o.late.length, main: m.sales }; });
  ok(t3.stays === 0 && t3.unsure === 0 && t3.late === 0 && t3.main > 0, '3. sales tax is each store\'s own: none at the second location (' + JSON.stringify(t3) + ')');
  await page.evaluate(() => { SSApp.state().site = 'stays'; SSApp.save(true); });
  await go('#/money', 5000);
  const sa = await page.locator('.setaside').innerText().catch(() => '');
  ok(/No sales tax collected at this location\./.test(sa), '3. it says "No sales tax collected at this location."');
  ok(await page.locator('.setaside .stlist').count() === 0 && !/Sales tax by period|Sales tax you collected/.test(sa), '3. no list of the other store\'s periods (' + sa.replace(/\n/g, ' | ').slice(0, 300) + ')');
  ok(await page.locator('.catchtop .stbeforeq').count() === 0, '3. no sales tax question there');
  if (OUT) await page.locator('.setaside').screenshot({ path: path.join(OUT, 'taxfix-w20-second.png') });
  await page.evaluate(() => { SSApp.state().site = 'main'; SSApp.save(true); });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
