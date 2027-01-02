// Run: node tests/taxform-w23-test.js [screenshot folder]
// Dec 27 anchor 12 playtests (a02, a04, a05, a06, a07): tax numbers an owner can trust. Every figure checked by hand.
//   1. "Taxes from before the app", income tax: amounts typed with no day are saved as paid (the day is optional),
//      kept while the card redraws, Save with nothing typed asks first, and "Change these answers ›" stays after
//   2. Recent changes names an estimated tax payment saved on a device with an off clock (found by its amount)
//   3. After "Yes, all paid" every copy of the set-aside sum on Money says the same (no stale "if not: $30,568")
//   4. Each set-aside says its span: Money's under its own heading ("For Q4 2026 (Oct–Dec) sales tax + 2026 income
//      tax"), the weekly summary "this week's share" linking to Money's sum, Tax year "all of 2026"
//   5. No profit and nothing paid: no $0 that reads as settled: with stock bought and not counted, it says the tax is likely too low
//   6. Only December typed for a store open all year: "Jan to Nov 2026 aren't typed yet, so this counts December only"
//      with a link to type them, and the payment is a "partial estimate"
//   7. Estimated tax the owner said was not paid leads Today's Needs you, with its amount
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [], dialogs = [];
  page.on('pageerror', x => errs.push(x.message));
  let answer = true;
  page.on('dialog', d => { dialogs.push(d.message()); answer ? d.accept() : d.dismiss(); });
  await page.clock.install({ time: new Date('2026-12-27T15:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.daySales && SSApp.books.monthsOpen, null, { timeout: 20000 });
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 2500); await page.evaluate(() => document.querySelectorAll('details.safold').forEach(d => (d.open = true))); }; // fixw38: folded parts
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, 'main'); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv; delete Y.rate;';
  const ms = (y, list, v) => '{' + list.map(m => "'" + y + '-' + m + "': " + v).join(', ') + '}';
  const m$ = v => '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = s => s.replace(/[$.()?+]/g, '\\$&');
  const M25 = ['04', '05', '06', '07', '08', '09', '10', '11', '12'], M26 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'];

  // ---------- the store: a Wisconsin bookstore, opened Apr 12, 2025, months typed, nothing paid or answered ----------
  const store = async (with26) => {
    await page.evaluate(() => { const S = SSApp.state(); S.site = 'main'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
      S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
      const day = (t, tax) => ({ total: t, tax, at: '2026-11-30T21:00:00Z' });
      S.exp = [{ id: 'nov-stock', site: 'main', date: '2026-11-10', cat: 'Inventory purchases', amt: 900, payee: 'Book supplier' }];
      S.cashflow = S.cashflow || {}; S.cashflow.main = { bank: 20000, accounts: [], days: { '2026-12-21': day(1055, 55), '2026-12-22': day(1055, 55) } };
      S.tax = Object.assign({}, S.tax, { opened: '2025-04-12', filed: {} }); delete S.tax.paidOut;
      S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] }); delete S.payroll.rateSeen;
      S.duties = { main: { a: { salesTax: 'quarter' }, stPaid: [] } };
      S.loanready = {}; S.booksSite = 'all'; delete S.booksYear; SSApp.save(true); });
    await setYear(2025, clean + 'Y.salesTypedBy = { [site]: ' + ms(2025, M25, 30000) + ' }; Y.taxTypedBy = { [site]: ' + ms(2025, M25, 1650) + ' }; Y.stockTypedBy = { [site]: ' + ms(2025, M25, 15000) + ' }; Y.rentTypedBy = { [site]: ' + ms(2025, M25, 2500) + ' }; Y.begInv = 0; Y.endInv = 20000;');
    await setYear(2026, clean + (with26 ? 'Y.salesTypedBy = { [site]: ' + ms(2026, M26, 30000) + ' }; Y.taxTypedBy = { [site]: ' + ms(2026, M26, 1650) + ' }; Y.stockTypedBy = { [site]: ' + ms(2026, M26, 15000) + ' }; Y.rentTypedBy = { [site]: ' + ms(2026, M26, 2500) + ' };' : ''));
  };
  await store(true);

  const num = s => +(String(s).match(/\$([\d,]+(\.\d+)?)/) || ['', '0'])[1].replace(/,/g, '');
  const r2 = v => Math.round(v * 100) / 100;
  await store(true);

  // ---------- 1. before-the-app income tax: amounts with no day ----------
  await go('#/money', 6000);
  // fixw29 (anchor 17): the year question's "Some" holds the amounts form for that year's estimates
  await page.locator('main .catchtop .yrrow[data-y="2026"] button:has-text("Some")').click(); await page.waitForTimeout(300);
  await page.locator('main .catchtop .yrrow[data-y="2026"] details.yrestamt summary').click(); await page.waitForTimeout(300);
  const est = page.locator('main .catchtop .yrrow[data-y="2026"] .estbefore input[type=number]');
  const nEst = await est.count();
  const labels = await page.evaluate(() => [...document.querySelectorAll('main .catchtop .yrrow[data-y="2026"] .estbefore label > span')].map(x => x.textContent));
  ok(nEst === 3 && labels[0] === 'Q1 2026, due Apr 15' && labels[2] === 'Q3 2026, due Sep 15', '1. three 2026 payments asked (' + labels.join(', ') + ')');
  // nothing typed: Save asks first, and Cancel saves nothing
  answer = false; dialogs.length = 0;
  await page.locator('main .catchtop .estbefore > button').click(); await page.waitForTimeout(500);
  ok(dialogs[0] === 'Nothing typed. Save all 3 as not paid?', '1. Save with nothing typed asks: "' + dialogs[0] + '"');
  ok(await page.evaluate(() => !(SSApp.state().payroll.est || []).length && !(SSApp.state().payroll.estNo || []).length), '1. Cancel saves nothing');
  answer = true;
  const typedAmts = [1800, 1800, 1800];
  for (let i = 0; i < nEst; i++) await est.nth(i).fill(String(typedAmts[i]));
  // the card redraws (here: "Yes, all of 2025"): what was typed stays
  await page.locator('main .catchtop button:has-text("Yes, all of 2025")').click(); await page.waitForTimeout(3000);
  const kept = await page.evaluate(() => [...document.querySelectorAll('main .catchtop .estbefore input[type=number]')].map(x => x.value));
  ok(kept.join(',') === typedAmts.join(','), '1. amounts typed survive the card redrawing (' + kept.join(',') + ')');
  const btn = (await page.locator('main .catchtop .estbefore > button').innerText()).trim();
  ok(btn === 'Save: 3 paid, 0 not paid', '1. the button counts them: "' + btn + '"');
  dialogs.length = 0;
  await page.locator('main .catchtop .estbefore > button').click(); await page.waitForTimeout(3000);
  ok(!dialogs.length, '1. no question when amounts are typed');
  const saved = await page.evaluate(() => { const p = SSApp.state().payroll, by = {};
    (p.est || []).forEach(r => { const k = r.y + '-' + r.q; by[k] = Math.round(((by[k] || 0) + r.amt) * 100) / 100; });
    return { by, no: p.estNo || [], dates: [...new Set((p.est || []).map(r => r.date))], before: (p.est || []).every(r => r.before) }; });
  ok(JSON.stringify(saved.by) === JSON.stringify({ '2026-Q1': 1800, '2026-Q2': 1800, '2026-Q3': 1800 }), '1. each payment saved at what was typed (' + JSON.stringify(saved.by) + ')');
  ok(!saved.no.length && saved.dates.join() === '' && saved.before, '1. none turned into "not paid"; no day typed is fine (estNo ' + JSON.stringify(saved.no) + ')');
  // the Estimated income tax table redraws at once (it showed "—" until a reload)
  const paidCol = await page.evaluate(() => { const t = [...document.querySelectorAll('main .taxblock .esttable')][0]; return t ? [...t.querySelectorAll('tbody tr')].map(r => { const v = i => +(r.children[i].textContent.replace(/[^\d.]/g, '') || 0); const n = [...r.children].slice(2, -1).reduce((a, c, i) => a + v(i + 2), 0); return n ? '$' + n.toLocaleString('en-US') : '—'; }) : []; }); // anchor 13: IRS paid + state paid (anchor 14: + not split)
  ok(paidCol.slice(0, 3).join(',') === '$1,800,$1,800,$1,800', '1. the 2026 table shows them paid without a reload (' + paidCol.join(', ') + ')');
  // set-aside by hand: sales tax not paid + income tax − 3 × $1,800
  const o1 = await page.evaluate(async () => { const x = await SSApp.daySales.taxOwed(); return { left: x.left, sales: x.sales, inc: x.inc, paid: x.paid, missed: x.d.missed.length, nr: x.d.notRec.length }; });
  ok(o1.paid === 5400 && Math.abs(o1.left - r2(o1.sales + o1.inc - 5400)) < 0.005 && !o1.missed && !o1.nr, '1. set-aside = ' + o1.sales + ' + ' + o1.inc + ' − 5400 = ' + o1.left + ', nothing "missed"');
  // still reachable: Change these answers, filled in
  const chg = page.locator('main .setaside details.estchange');
  ok(await chg.count() === 1 && /change these answers ›$/.test(await chg.locator('summary').innerText()), '1. "Change these answers ›" is there after saving');
  await chg.locator('summary').click(); await page.waitForTimeout(300);
  const pre = await chg.evaluate(d => [...d.querySelectorAll('input[type=number]')].map(x => x.value));
  ok(pre.join(',') === typedAmts.join(','), '1. it opens filled in with the saved amounts (' + pre.join(',') + ')');
  await chg.locator('input[type=number]').nth(2).fill('');
  await chg.locator('input[type=number]').nth(1).fill('1750');
  await chg.locator('input[type=date]').nth(1).fill('2026-06-12');
  await chg.locator('.estbefore > button').click(); await page.waitForTimeout(2500);
  const s2 = await page.evaluate(() => { const p = SSApp.state().payroll, by = {};
    (p.est || []).forEach(r => { const k = r.y + '-' + r.q; by[k] = Math.round(((by[k] || 0) + r.amt) * 100) / 100; });
    return { by, no: p.estNo || [], d: (p.est || []).filter(r => r.q === 'Q2' && r.y === 2026).map(r => r.date) }; });
  ok(JSON.stringify(s2.by) === JSON.stringify({ '2026-Q1': 1800, '2026-Q2': 1750 }) && s2.no.join() === '2026-Q3' && s2.d.every(x => x === '2026-06-12'), '1. a change replaces the old answers, nothing counted twice (' + JSON.stringify(s2) + ')');
  if (OUT) await page.locator('main .setaside').screenshot({ path: path.join(OUT, 'taxform-w23-setaside.png') });

  // ---------- 3. one sum after "Yes, all paid" ----------
  await store(true);
  await go('#/money', 6000);
  // fixw29: answer both years (2025 filed and settled, 2026 all paid with no amounts)
  await page.locator('main .catchtop button:has-text("Yes, all of 2025")').click(); await page.waitForTimeout(3000);
  await page.locator('main .catchtop button:has-text("Yes, all of 2026")').click();
  await page.locator('main .catchtop button.yessave').click(); await page.waitForTimeout(3000); // fixw37: amounts first
  const copies = await page.evaluate(() => [...document.querySelectorAll('main .saparts')].map(x => x.textContent.replace(/Answer \d questions? ›/, '').trim()));
  const o3 = await page.evaluate(async () => { const x = await SSApp.daySales.taxOwed(); return { hi: x.hi, lo: x.lo, left: x.left }; });
  // fixw37 (a03): plus the employer payroll taxes on pay so far
  const pt3 = await page.evaluate(() => SSApp.daySales.payTaxNow().amt), t3 = Math.round((o3.left + pt3) * 100) / 100;
  ok(copies.length === 2 && copies[0] === copies[1] && await page.locator('main .setaside .saparts').count() === 1 && copies[0].includes(' = ' + m$(t3) + ' still to set aside.'), '3. both copies say the same, "' + m$(o3.left) + '" (' + copies.join(' | ') + ')');

  // ---------- 4. each set-aside says its span ----------
  const sh = (await page.locator('main .setaside h3.sahead').innerText().catch(() => '')).trim();
  ok(sh === 'Taxes still to pay (not only December)', '4. Money: the sum has its own heading: "' + sh + '"');
  const span = (await page.locator('main .setaside .saspan').innerText().catch(() => '')).trim();
  ok(span === 'For Q4 2026 (Oct–Dec) sales tax + 2026 income tax' + (pt3 >= 1 ? ' + payroll taxes' : '') + '.', '4. Money: what it is for: "' + span + '"');
  await go('#/books', 5000);
  const stl = await page.evaluate(() => { const s = [...document.querySelectorAll('main .stat span')].find(x => /^Set aside for tax/.test(x.textContent)); return s ? s.textContent : ''; });
  ok(/, income tax only, all of 2026/.test(stl), '4. Tax year: "' + stl + '"');
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow.main.days['2026-12-23'] = { total: 2110, tax: 110, at: '2026-12-23T21:00:00Z' }; SSApp.save(true); });
  await go('#/week', 5000);
  const wt = (await page.locator('main .weektax').innerText().catch(() => '')).trim();
  ok(/^Set aside about \$[\d,.]+( for this week: \$[\d,.]+ sales tax collected \(not yours(?:, due \w+ \d+)?\) \+ \$[\d,.]+ income tax| income tax)(?:, due \w+ \d+)? \(this week's part: \d+% of this week's left over, your Tax year rate\)\.( Plus payroll taxes: .*)?$/.test(wt), '4. weekly: "' + wt + '"');
  ok(await page.locator('main .weektax a[href="#/money/setaside"]').count() === 1, '4. weekly links to the set-aside on Money');
  await page.locator('main .weektax a').click(); await page.waitForTimeout(5000);
  const inView = await page.evaluate(() => { const s = document.querySelector('main .setaside'); if (!s) return false; const r = s.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; });
  ok(inView, '4. it opens Money at the set-aside sum');

  // ---------- 6. only December typed ----------
  await store(false);
  await page.evaluate(() => { const S = SSApp.state(); S.duties.main.stAsked = true; SSApp.save(true); });
  await go('#/money', 6000);
  const d6 = await page.evaluate(async () => { const d = await SSApp.books.taxDue(); return { part: d.partSay, text: d.text, amount: d.amount, set: d.set, n: d.unTyped.length }; });
  ok(d6.n === 11 && d6.part === "Jan to Nov 2026 aren't typed yet, so this counts December only. ", '6. "' + d6.part + '"');
  ok(!d6.amount || /\(partial estimate/.test(d6.text), '6. the payment is marked partial: "' + d6.text + '"');
  const incLi = await page.evaluate(() => { const l = [...document.querySelectorAll('main .setaside li')].find(x => /^Income tax for 2026/.test(x.textContent)); return l ? l.textContent : ''; });
  ok(/^Income tax for 2026: about \$[\d,.]+ so far\. (Still to pay: \$[\d,]+ \(Jan 15, 2027 payment: \$[\d,]+\)\. )?Jan to Nov 2026 aren't typed yet, so this counts December only\. Type them ›/.test(incLi) && !/for the year/.test(incLi), '6. Money: "' + incLi + '"');
  ok(await page.locator('main .setaside li a:has-text("Type them ›")').count() === 1, '6. with a link to type them');

  // ---------- 5. no profit, nothing paid ----------
  await page.evaluate(() => { const S = SSApp.state(); S.exp.push({ id: 'big-stock', site: 'main', date: '2026-12-02', cat: 'Inventory purchases', amt: 90000, payee: 'Book supplier' }); SSApp.save(true); });
  await go('#/money', 5000);
  const d5 = await page.evaluate(async () => { const d = await SSApp.books.taxDue(); return { text: d.text, set: d.set, paid: d.paid }; });
  ok(d5.set === 0 && !d5.paid && d5.text === 'No income tax shows yet, and that is likely too low: all the stock you bought counts as a cost until your Dec 31 stock count. Next estimated tax is due Jan 15, 2027.', '5. "' + d5.text + '" (set ' + d5.set + ')');

  // ---------- 7. overdue estimated tax leads Needs you ----------
  await store(true);
  await page.evaluate(() => { const S = SSApp.state(); S.duties.main.stAsked = true; S.payroll.estNo = ['2026-Q1', '2026-Q2', '2026-Q3', '2025-Q2', '2025-Q3', '2025-Q4']; SSApp.save(true); });
  const want = await page.evaluate(async () => { const d = await SSApp.books.taxDue(), p = await SSApp.books.missedPast(2025);
    return { now: d.missed.map(q => q.suggest - (q.paid || 0)), past: p ? p.missed.map(q => q.suggest - (q.paid || 0)) : [] }; });
  const sum = Math.round(want.now.concat(want.past).reduce((a, x) => a + Math.max(0, x), 0));
  await go('#/home', 3000); await go('#/home', 3000);
  const needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t));
  ok(want.now.length === 3 && want.past.length === 3 && sum === Math.round(want.now[0] * 3 + want.past[0] * 3), '7. by hand: 3 × ' + want.now[0] + ' + 3 × ' + want.past[0] + ' = ' + sum);
  ok(needs[0] === 'Estimated tax past due: about $' + sum.toLocaleString('en-US') + ' (6 payments: 3 for 2025, 3 for 2026). Paying now stops the penalty growing.', '7. first in Needs you: "' + needs[0] + '"');
  ok(needs.filter(x => /^Estimated tax past due/.test(x)).length === 1, '7. said once');
  if (OUT) await page.locator('main .needlist').first().screenshot({ path: path.join(OUT, 'taxform-w23-needs.png') }).catch(() => {});

  // ---------- 2. Recent changes: an estimated tax payment ----------
  await page.waitForFunction(() => SSApp.changeWords && SSApp.changeWords.moneyName, null, { timeout: 10000 }).catch(() => {});
  const nm = await page.evaluate(() => { const S = SSApp.state(); S.payroll.est = [{ id: 'one', y: 2026, q: 'Q4', to: 'fed', date: '2026-12-20', amt: 1800, at: '2026-12-27T19:00:00.000Z' }]; SSApp.save(true);
    const W = SSApp.changeWords; if (!W || !W.moneyName) return 'no moneyName';
    return [W.moneyName({ tbl: 'app_docs', ref: 'payroll', op: 'update', at: '2026-12-27T15:00:00.000Z', n_before: 4, n_after: 5, amt_before: 200, amt_after: 2000 }),
      W.moneyName({ tbl: 'app_docs', ref: 'payroll', op: 'update', at: '2026-12-27T15:00:00.000Z', n_before: 4, n_after: 5, amt_before: 200, amt_after: 900 })].join(' | '); });
  ok(nm === 'Estimated income tax payment recorded: $1,800 | ', '2. a payment 4 hours off the server clock is found by its amount; another amount is not ("' + nm + '")');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  done();
})().catch(e => { console.log('FAIL crashed: ' + (e && e.stack || e)); process.exit(1); });
