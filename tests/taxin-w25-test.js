// Run: node tests/taxin-w25-test.js [screenshot folder]
// Dec 27 anchor 14 playtests (a02, a05, a06, a07): taxes from before the app. Never lose or invent a figure.
// Every figure checked by hand.
//   1. Typed estimated-tax amounts are kept across every redraw (a real tap on Yes, typing within 1 s, a 6 s wait, a
//      full redraw, a reload) until Save, and Save says "Save: N paid, M not paid"
//   2. Never split: an amount not said to be IRS or state is one record ("Paid (not split)" column), IRS-only and
//      typed parts are kept as typed; the quarter's Still owed counts all of it
//   3. "2025 is filed and settled" closes the year: no "past due" on Today, no 2025 line on Money, the lender's
//      missedPast is empty; unanswered past years say "Not answered: did you pay 2025?"
//   4. Money's set-aside counts last year's income tax still owed (the same missedPast figure as Tax year and lender)
//   5. Quarters whose months have no sales typed are not sized or asked: "type Jan to Nov 2026 first"
//   6. "Some" opens one line per sales tax period (paid tick + amount) and stays open across a redraw
//   7. Before the questions are answered the headline's "Still to send" line says "answer 2 questions to see"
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
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-27T15:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.daySales && SSApp.books.monthsOpen, null, { timeout: 20000 });
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 2500); await page.evaluate(() => document.querySelectorAll('details.safold').forEach(d => (d.open = true))); }; // fixw38: folded parts
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, 'main'); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv; delete Y.rate; delete Y.plan;';
  const ms = (y, list, v) => '{' + list.map(m => "'" + y + '-' + m + "': " + v).join(', ') + '}';
  const m$ = v => '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const w$ = v => '$' + Math.round(v).toLocaleString('en-US');
  const num = s => +(String(s).match(/\$([\d,]+(\.\d+)?)/) || ['', '0'])[1].replace(/,/g, '');
  const M25 = ['04', '05', '06', '07', '08', '09', '10', '11', '12'], M26 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'];
  // a Wisconsin bookstore, opened Apr 12, 2025, months typed, nothing paid or answered
  const store = async (freq) => {
    await page.evaluate(async f => { const S = SSApp.state(); S.site = 'main'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
      await SSApp.facts.set('business.state', 'wisconsin');
      S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
      const day = (t, tax) => ({ total: t, tax, at: '2026-11-30T21:00:00Z' });
      S.exp = [{ id: 'nov-stock', site: 'main', date: '2026-11-10', cat: 'Inventory purchases', amt: 900, payee: 'Book supplier' }];
      S.cashflow = S.cashflow || {}; S.cashflow.main = { bank: 20000, accounts: [], days: { '2026-12-21': day(1055, 55), '2026-12-22': day(1055, 55) } };
      S.tax = Object.assign({}, S.tax, { opened: '2025-04-12', filed: {} }); delete S.tax.paidOut;
      S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] }); delete S.payroll.rateSeen;
      S.duties = { main: { a: f ? { salesTax: f } : {}, stPaid: [] } };
      S.loanready = {}; S.booksSite = 'all'; delete S.booksYear; SSApp.save(true); }, freq);
    await setYear(2025, clean + 'Y.salesTypedBy = { [site]: ' + ms(2025, M25, 30000) + ' }; Y.taxTypedBy = { [site]: ' + ms(2025, M25, 1650) + ' }; Y.stockTypedBy = { [site]: ' + ms(2025, M25, 15000) + ' }; Y.rentTypedBy = { [site]: ' + ms(2025, M25, 2500) + ' }; Y.begInv = 0; Y.endInv = 20000;');
    await setYear(2026, clean + 'Y.salesTypedBy = { [site]: ' + ms(2026, M26, 30000) + ' }; Y.taxTypedBy = { [site]: ' + ms(2026, M26, 1650) + ' }; Y.stockTypedBy = { [site]: ' + ms(2026, M26, 15000) + ' }; Y.rentTypedBy = { [site]: ' + ms(2026, M26, 2500) + ' };');
  };
  const r2 = n => Math.round(n * 100) / 100;
  const owed = () => page.evaluate(async () => { const x = await SSApp.daySales.taxOwed(); return { left: x.left, lo: x.lo, hi: x.hi, asks: x.asks, sales: x.sales, inc: x.inc, paid: x.paid, backAmt: x.backAmt, nr: x.d.notRec.map(q => q.y + '-Q' + q.q), noData: (x.d.noData || []).map(q => 'Q' + q.q) }; });
  // fixw29 (anchor 17): the amounts form sits in each year's "Some" ("Type the amounts ›"); open both years'
  const openCatch = async () => {
    for (const y of ['2025', '2026']) {
      const r = page.locator('main .catchtop .yrrow[data-y="' + y + '"]');
      if (!(await r.count())) continue;
      if (!(await r.locator('.yrsome label').count())) { await r.locator('button:text-is("Some")').click(); await page.waitForTimeout(200); }
      await r.locator('details.yrestamt').evaluate(d => { if (!d.open) { d.open = true; d.dispatchEvent(new Event('toggle')); } }).catch(() => {});
    }
  };
  const amtBoxes = () => page.locator('main .catchtop .estbefore input[type=number]');
  const vals = () => page.evaluate(() => [...document.querySelectorAll('main .catchtop .estbefore input[type=number]')].map(x => x.value));

  // ---------- 7. headline before answering ----------
  await store('quarter');
  // every December day has sales, so the headline is "left so far this month"
  await page.evaluate(() => { const d = SSApp.state().cashflow.main.days; for (let i = 1; i <= 26; i++) d['2026-12-' + String(i).padStart(2, '0')] = { total: 1055, tax: 55, at: '2026-12-26T21:00:00Z' }; SSApp.save(true); });
  await go('#/money', 6000);
  const lab = (await page.locator('main .head .headline .biglabel').innerText().catch(() => '')).trim();
  const o7 = await owed();
  // anchor 15: the headline takes off this month's income tax only; the questions are on the "Still to send" line
  const send = (await page.locator('main .head .headline .headsend').innerText().catch(() => '')).trim();
  ok(o7.asks === 2 && /^Still to send: \$.*Tell us which past taxes you paid \(/.test(send.replace(/\s+/g, ' ')) && !/tax set-aside/.test(lab), '7. headline: "' + lab + '" / "' + send + '"');

  // ---------- 1. typed amounts are kept ----------
  await openCatch(); await page.waitForTimeout(300);
  const n1 = await amtBoxes().count();
  for (let i = 0; i < 3; i++) { await amtBoxes().nth(i).click(); await page.keyboard.type('1680', { delay: 60 }); }
  await page.waitForTimeout(6000);
  for (let i = 3; i < n1; i++) { await amtBoxes().nth(i).click(); await page.keyboard.type('1800', { delay: 60 }); }
  ok(n1 === 6 && JSON.stringify(await vals()) === JSON.stringify(['1680', '1680', '1680', '1800', '1800', '1800']), '1. all six typed boxes hold their amounts after a 6 s wait (' + n1 + ')');
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); SSApp.route(); }); await page.waitForTimeout(2500); await openCatch(); await page.waitForTimeout(300);
  ok(JSON.stringify(await vals()) === JSON.stringify(['1680', '1680', '1680', '1800', '1800', '1800']), '1. a full redraw keeps them');
  await page.reload(); await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales, null, { timeout: 20000 }); await page.waitForTimeout(6000); await openCatch(); await page.waitForTimeout(300);
  ok(JSON.stringify(await vals()) === JSON.stringify(['1680', '1680', '1680', '1800', '1800', '1800']), '1. a reload keeps them too');
  if (OUT) await page.locator('main .catchtop').screenshot({ path: path.join(OUT, 'taxin-w25-before.png') });
  const btn1 = (await page.locator('main .catchtop .yrrow[data-y="2026"] .estbefore > button').innerText()).trim();
  ok(btn1 === 'Save: 3 paid, 0 not paid', '1. the count is on Save: "' + btn1 + '"');

  // ---------- 2. never split ----------
  // 2025: empty (not paid); 2026 Q1: not said (not split); Q2: IRS; Q3: both, Wisconsin's part typed ($300)
  for (let i = 0; i < 3; i++) await amtBoxes().nth(i).fill('');
  const to = i => page.locator('main .catchtop .estbefore select').nth(i);
  ok(await to(3).inputValue() === 'both', '2. "Sent to" starts at not split');
  await to(4).selectOption('fed');
  await to(5).selectOption('split');
  await page.locator('main .catchtop .estbefore input[aria-label^="Wisconsin\'s part of Q3 2026"]').fill('300');
  await page.locator('main .catchtop .yrrow[data-y="2025"] .estbefore > button').click(); await page.waitForTimeout(4000);
  await openCatch(); await page.waitForTimeout(300);
  await page.locator('main .catchtop .yrrow[data-y="2026"] .estbefore > button').click(); await page.waitForTimeout(4000);
  const recs = await page.evaluate(() => SSApp.state().payroll.est.map(r => r.y + ' ' + r.q + ' ' + r.to + ' ' + r.amt).join(' | '));
  ok(recs === '2026 Q1 both 1800 | 2026 Q2 fed 1800 | 2026 Q3 fed 1500 | 2026 Q3 wi 300', '2. saved as typed, nothing split by the app (' + recs + ')');
  const head = (await page.locator('main .taxblock .esttable thead th').first().evaluate(t => [...t.parentNode.children].map(x => x.textContent).join(' | ')));
  ok(head === 'Due | Estimate | IRS paid | WI paid | Not split | Still owed', '2. a "Not split" column: ' + head);
  if (OUT) await page.locator('main .taxblock .esttable').first().screenshot({ path: path.join(OUT, 'taxin-w25-table.png') });
  const cells = async i => (await page.locator('main .taxblock .esttable tbody tr').nth(i).innerText()).split('\t').map(x => x.trim());
  const q1 = await cells(0), q2 = await cells(1), q3 = await cells(2);
  const sug = await page.evaluate(async () => (await SSApp.books.taxDue()).quarters.map(q => q.suggest));
  ok(q1[2] === '—' && q1[3] === '—' && q1[4] === '$1,800' && num(q1[5]) === sug[0] - 1800, '2. Q1: only "not split" $1,800; still owed ' + w$(sug[0]) + ' − 1,800 = ' + q1[5] + ' (' + q1.join(' | ') + ')');
  ok(q2[2] === '$1,800' && q2[3] === '—' && q2[4] === '—', '2. Q2: IRS $1,800 (' + q2.join(' | ') + ')');
  ok(q3[2] === '$1,500' && q3[3] === '$300' && q3[4] === '—' && num(q3[5]) === sug[2] - 1800, '2. Q3: IRS $1,500 + WI $300 as typed; still owed ' + w$(sug[2]) + ' − 1,800 (' + q3.join(' | ') + ')');
  // an older "before the app" amount the app split by itself shows as not split
  const old = await page.evaluate(async () => { const p = SSApp.state().payroll, at = '2026-01-02T10:00:00Z';
    p.est = [{ id: 'o1', y: 2026, q: 'Q1', to: 'fed', amt: 1483, before: true, at }, { id: 'o2', y: 2026, q: 'Q1', to: 'wi', amt: 317, before: true, at }];
    const d = await SSApp.books.taxDue(); return { split: d.quarters[0].split, paid: d.quarters[0].paid, paidSt: d.quarters[0].paidSt }; });
  ok(old.split && old.paid === 1800 && old.paidSt === 0, '2. an older app-made split counts as one not-split $1,800 (' + JSON.stringify(old) + ')');

  // ---------- 3, 4. last year: owed, then filed and settled ----------
  await store('quarter');
  await page.evaluate(() => { const S = SSApp.state(); S.duties.main.stAsked = true;
    S.payroll.est = [{ id: 'p1', y: 2026, q: 'Q1', to: 'both', amt: 1800, before: true, date: '', at: '2026-12-27T10:00:00Z' }];
    S.payroll.estNo = ['2025-Q2', '2025-Q3', '2025-Q4', '2026-Q2', '2026-Q3']; SSApp.save(true); });
  await go('#/money', 6000);
  const p25 = await page.evaluate(async () => { const p = await SSApp.books.missedPast(2025); return p && { owed: p.owed, none: p.none }; });
  const o4 = await owed();
  ok(p25 && !p25.none && p25.owed > 0 && o4.backAmt === p25.owed, '4. last year still owed is in the sum: ' + o4.backAmt + ' (missedPast ' + (p25 && p25.owed) + ')');
  ok(Math.abs(o4.left - r2(o4.sales + o4.inc - o4.paid + p25.owed)) < 0.005, '4. by hand: ' + o4.sales + ' + ' + o4.inc + ' − ' + o4.paid + ' + ' + p25.owed + ' = ' + o4.left);
  const parts4 = (await page.locator('main .setaside .saparts').innerText().catch(() => '')).trim();
  // fixw37 (a03): plus the employer payroll taxes on pay so far
  const pt4 = await page.evaluate(() => SSApp.daySales.payTaxNow().amt);
  ok(parts4.includes(' + ' + m$(p25.owed) + ' 2025 income tax still owed' + (pt4 >= 1 ? ' + ' + m$(pt4) + ' payroll taxes' : '') + ' = ' + m$(Math.round((o4.left + pt4) * 100) / 100) + ' still to set aside.'), '4. the parts line names it: "' + parts4 + '"');
  const li4 = (await page.locator('main .stpastdue .lateparts li', { hasText: '2025 income tax still owed' }).innerText().catch(() => '')).trim();
  ok(li4.endsWith(': ' + w$(p25.owed)), '4. the past-due list says the same: "' + li4 + '"');
  await go('#/home', 3000); await go('#/home', 3000);
  const need0 = await page.locator('main').innerText();
  ok(/Estimated tax past due: about \$[\d,]+ \(\d+ payments: 3 for 2025/.test(need0), '3. before: Today says 2025 is past due');
  await go('#/money', 6000);
  await page.locator('main .stpastdue button.settleyr').click();
  await page.locator('main .stpastdue button.settleyes').click(); await page.waitForTimeout(4000); // fixw37: asks in the page first
  if (OUT) await page.locator('main .head').screenshot({ path: path.join(OUT, 'taxin-w25-head.png') }).catch(() => {});
  const f3 = await page.evaluate(async () => ({ f: SSApp.state().duties.main.filed[2025], p: await SSApp.books.missedPast(2025) }));
  ok(f3.f && f3.f.yes && f3.f.settled && f3.p === null, '3. one tap: 2025 filed and settled (duties.filed), missedPast(2025) is empty');
  const o3 = await owed();
  ok(o3.backAmt === 0 && Math.abs(o3.left - r2(o3.sales + o3.inc - o3.paid)) < 0.005, '3. the 2025 figure leaves the set-aside (' + o3.left + ')');
  ok(!/2025 income tax still owed/.test(await page.locator('main').innerText()), '3. no 2025 line on Money');
  await go('#/home', 3000); await go('#/home', 3000);
  const need1 = await page.locator('main').innerText();
  const late1 = need1.split('\n').filter(l => /past due|penalty/i.test(l)).join(' ');
  ok(!/2025/.test(late1), '3. Today: no "past due" or "penalty" for 2025 (' + late1 + ')');
  // unanswered past year on Tax year: "Not answered", not owed
  await page.evaluate(() => { const S = SSApp.state(); delete S.duties.main.filed; S.payroll.estNo = []; S.payroll.est = []; S.booksYear = 2025; SSApp.save(true); });
  await go('#/books', 5000);
  const ty3 = await page.locator('main .taxmissedpast, main .taxdue').allInnerTexts();
  ok(ty3.some(t => /Not answered: did you pay 2025\? Due /.test(t)) && ty3.some(t => /2025 is filed and settled/.test(t)), '3. Tax year: "Not answered: did you pay 2025?" with the one-tap answer');

  // ---------- 5. no data typed for a quarter ----------
  await store('quarter');
  await setYear(2026, clean + "Y.salesTypedBy = { [site]: { '2026-12': 30000 } }; Y.taxTypedBy = { [site]: { '2026-12': 1650 } }; Y.stockTypedBy = { [site]: { '2026-12': 15000 } };");
  await page.evaluate(() => { const S = SSApp.state(); S.duties.main.stAsked = true; S.payroll.estNo = ['2025-Q2', '2025-Q3', '2025-Q4']; SSApp.save(true); });
  await go('#/money', 6000);
  const o5 = await owed();
  ok(!o5.nr.some(k => k.startsWith('2026')) && o5.noData.join() === 'Q1,Q2,Q3', '5. 2026 Q1–Q3 not asked or sized (' + JSON.stringify(o5) + ')');
  const nd = (await page.locator('main .stnodata').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  ok(/^Estimated tax for Q1, Q2 and Q3 2026: type Jan(uary)? to Nov(ember)? 2026 first on Tax year \(or the amount you actually sent: .*Record it.*\)\.$/.test(nd), '5. "' + nd + '"');

  // ---------- 6. Some (fixw29: the year question; ticks only, kept across a redraw, no amounts made up) ----------
  await store('quarter');
  await go('#/money', 6000);
  await page.locator('main .catchtop .yrrow[data-y="2025"] button:text-is("Some")').click(); await page.waitForTimeout(300);
  const rows6 = page.locator('main .catchtop .yrrow[data-y="2025"] .yrsome > label');
  const n6 = await rows6.count();
  // fixw30 (a07): Paid / Not paid / Don't know yet, starting at Don't know yet
  ok(n6 >= 2 && (await rows6.locator(':scope > select').evaluateAll(l => l.every(x => x.value === ''))), '6. one line per period and payment, none answered (' + n6 + ')');
  if (OUT) await page.locator('main .catchtop').screenshot({ path: path.join(OUT, 'taxin-w25-some.png') });
  await rows6.nth(1).locator(':scope > select').selectOption('paid');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(2500);
  const kept6 = await page.locator('main .catchtop .yrrow[data-y="2025"] .yrsome > label > select').evaluateAll(l => l.map(x => x.value === 'paid'));
  ok(kept6.length === n6 && kept6[0] === false && kept6[1] === true, '6. still open after a redraw, ticks kept (' + kept6.join() + ')');
  // fixw32 (a07): Paid shows what was sent (filled with the tax collected); emptied, it saves no amount
  await page.locator('main .catchtop .yrrow[data-y="2025"] .stpaidbox:visible input[type=text]').fill('');
  await page.locator('main .catchtop .yrrow[data-y="2025"] .yrsome > button').click(); await page.waitForTimeout(3000);
  const sp6 = await page.evaluate(() => SSApp.state().duties.main.stPaid.map(x => x.amt));
  ok(sp6.length === 1 && sp6[0] == null, '6. saved: the one ticked, no amount made up (' + sp6.join(', ') + ')');

  ok(!errs.length, 'No page errors ' + errs.join(' | '));
  await b.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
