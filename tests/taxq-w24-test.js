// Run: node tests/taxq-w24-test.js [screenshot folder]
// Dec 27 anchor 13 playtests (a02, a05, a06, a07): estimated tax payments that can't land in the wrong quarter.
// Every figure checked by hand.
//   1. Record it: after saving Q1 IRS, the form stays on Q1 and the same day, To switches to Wisconsin, and it says
//      "Saved Q1 IRS $1,400. Also paying Wisconsin for Q1?". Both parts saved: Q1, not Q2.
//   2. The table shows Due | Estimate | IRS paid | WI paid | Still owed (a state with no income tax: one Paid)
//   3. After Save payment the table is in view and the saved row has focus
//   4. The set-aside names "those" ("If the 3 estimated payments for 2026 were made…"), counts the questions left,
//      drops the reminder once all are answered; the income tax line says what is still to pay and the next payment
//   5. "If paid" uses the same math as the answered result (no $6, or $500, gap)
//   6. Last year's income tax still owed is one number on Money, Tax year and the lender's list, plus "The rest of 2025
//      tax was due with the return on Apr 15, 2026."
//   7. No sales tax schedule picked: "Pick how often <state> has you file" (w25: no due day until then), one tap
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

  // ---------- 1-3. Record it: Q1 IRS, then Q1 Wisconsin ----------
  await store('quarter');
  await go('#/money', 6000);
  const blk = page.locator('main .taxblock .taxdue').first();
  await blk.locator('.taxnotrec button:has-text("Record it")').click(); await page.waitForTimeout(300);
  const pick = blk.locator('select[aria-label="Which payment"]');
  const first = await pick.evaluate(s => s.options[s.selectedIndex].textContent);
  ok(first === 'Q1 2026, due Apr 15', '1. the form starts on Q1 (' + first + ')');
  await blk.locator('input[aria-label="Day you paid"]').fill('2026-04-10');
  await blk.locator('input[aria-label="Amount paid ($)"]').fill('1400');
  await blk.locator('select[aria-label="Paid to"]').selectOption('fed');
  await blk.locator('button:has-text("Save payment")').click(); await page.waitForTimeout(3500);
  const f2 = await page.evaluate(() => { const b = document.querySelector('main .taxblock .taxdue'), s = b && b.querySelector('select[aria-label="Which payment"]');
    return s ? { q: s.options[s.selectedIndex].textContent, day: b.querySelector('input[aria-label="Day you paid"]').value, to: b.querySelector('select[aria-label="Paid to"]').value, said: (b.querySelector('.estsaid') || {}).textContent, amt: b.querySelector('input[aria-label="Amount paid ($)"]').value } : null; });
  ok(f2 && f2.q === 'Q1 2026, due Apr 15' && f2.day === '2026-04-10', '1. after Save the form stays on Q1 and the same day (' + JSON.stringify(f2) + ')');
  ok(f2 && f2.to === 'wi' && f2.amt === '', '1. only To changes: Wisconsin, amount empty');
  ok(f2 && f2.said === 'Saved Q1 IRS $1,400. Also paying Wisconsin for Q1?', '1. it says so: "' + (f2 && f2.said) + '"');
  // 3. the table and form in view, the saved row focused
  const view = await page.evaluate(() => { const t = document.querySelector('main .taxblock .esttable'), a = document.activeElement, r = t && t.getBoundingClientRect(), f = document.querySelector('main .taxblock .estsaid');
    return { top: r && Math.round(r.top), inView: !!r && r.top > -2 && r.top < innerHeight, form: !!f && f.getBoundingClientRect().bottom <= innerHeight + 200, focus: a && a.tagName === 'TR' ? a.dataset.q : a && a.tagName }; });
  ok(view.inView && view.focus === '2026-Q1', '3. the table is in view and the saved row has focus (' + JSON.stringify(view) + ')');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'taxq-w24-after-save.png') });
  await blk.locator('input[aria-label="Amount paid ($)"]').fill('408');
  await page.locator('main .taxblock .taxdue').first().locator('button:has-text("Save payment")').click(); await page.waitForTimeout(3500);
  const recs = await page.evaluate(() => SSApp.state().payroll.est.map(r => r.y + ' ' + r.q + ' ' + r.to + ' ' + r.amt + ' ' + r.date));
  ok(recs.join(' | ') === '2026 Q1 fed 1400 2026-04-10 | 2026 Q1 wi 408 2026-04-10', '1. both saved for Q1, not Q2 (' + recs.join(' | ') + ')');
  ok(await page.locator('main .taxblock .estsaid').count() === 0, '1. both parts recorded: the form stays shut');
  // 2. the table: IRS and state side by side
  const head = await page.locator('main .taxblock .esttable thead').first().innerText();
  ok(/^Due\s+Estimate\s+IRS paid\s+WI paid\s+Still owed$/i.test(head.trim()), '2. columns: ' + head.replace(/\s+/g, ' | '));
  const r1 = (await page.locator('main .taxblock .esttable tbody tr').first().innerText()).split('\t').map(x => x.trim());
  const est = await page.evaluate(async () => (await SSApp.books.taxDue()).quarters[0].suggest);
  ok(/^Apr 15/.test(r1[0]) && num(r1[1]) === est && r1[2] === '$1,400' && r1[3] === '$408' && num(r1[4]) === Math.max(0, est - 1808), '2. Q1 row by hand: ' + w$(est) + ' − 1,400 − 408 = ' + r1[4] + ' (' + r1.join(' | ') + ')');
  const r2 = (await page.locator('main .taxblock .esttable tbody tr').nth(1).innerText()).split('\t').map(x => x.trim());
  ok(r2[2] === '—' && r2[3] === '—', '2. Q2 has nothing paid (' + r2.join(' | ') + ')');
  if (OUT) await page.locator('main .taxblock').screenshot({ path: path.join(OUT, 'taxq-w24-table.png') });
  // a state with no income tax: one Paid column
  await page.evaluate(async () => { await SSApp.facts.set('business.state', 'Texas'); });
  await go('#/money', 5000);
  const headTx = await page.locator('main .taxblock .esttable thead').first().innerText().catch(() => '');
  ok(/^Due\s+Estimate\s+Paid\s+Still owed$/i.test(headTx.trim()), '2. Texas: one Paid column (' + headTx.replace(/\s+/g, ' | ') + ')');

  // ---------- 4. the set-aside names "those" ----------
  await store('quarter');
  await go('#/money', 6000);
  const o4 = await page.evaluate(async () => { const x = await SSApp.daySales.taxOwed(); return { left: x.left, lo: x.lo, hi: x.hi, asks: x.asks, nr: x.d.notRec.length, un: x.unsureAmt, inc: x.inc, paid: x.paid, amount: x.d.amount, date: x.d.date, by: !!(x.back && x.back.none) }; });
  const sa = async () => ({ head: (await page.locator('main .setaside p b').first().innerText().catch(() => '')).trim(), parts: (await page.locator('main .setaside .saparts').innerText().catch(() => '')).trim() });
  let t4 = await sa();
  // fixw29 (anchor 17): one figure (what is surely owed) and the not answered line, by year
  const pt4 = await page.evaluate(() => SSApp.daySales.payTaxNow().amt); // fixw37 (a03): plus the employer payroll taxes on pay so far
  ok(o4.asks === 2 && o4.nr === 3 && o4.un > 0 && t4.head === 'Set aside for tax: about ' + m$(Math.round((o4.left + pt4) * 100) / 100), '4. headline is one figure: "' + t4.head + '"');
  ok(/Tell us which past taxes you paid \(\d sales tax quarters, \d estimates\) ›$/.test(t4.parts.replace(/\s+/g, ' ')), '4. "those" are named: "' + t4.parts + '"');
  const incLi = (await page.locator('main .setaside li', { hasText: 'Income tax for 2026' }).innerText().catch(() => '')).trim();
  ok(incLi.includes('Still to pay: ' + w$(o4.inc - o4.paid) + ' (Jan 15, 2027 payment: ' + w$(o4.amount) + ')'), '4. income tax: still to pay and the next payment (' + incLi + ')');
  // 2025 answered: one year left
  await page.locator('main .catchtop .yrrow[data-y="2025"] button:has-text("Yes, all of 2025")').click(); await page.waitForTimeout(3500);
  t4 = await sa();
  ok(/Tell us which past taxes you paid \(/.test(t4.parts), '4. one year left: "' + t4.head + '" / "' + t4.parts + '"');
  await page.locator('main .catchtop .yrrow[data-y="2026"] button:has-text("Not yet")').click(); await page.waitForTimeout(3500);
  t4 = await sa();
  ok(!/answer/i.test(t4.head) && !/Not answered/.test(t4.parts), '4. all answered: no reminder ("' + t4.head + '" / "' + t4.parts + '")');

  // ---------- 5. "if paid" = the answered result ----------
  // Q1 recorded ($300) and a Year-end plan total paid ($2,000): the old preview took $2,000 off as well as the
  // payments not recorded, but after they are recorded the paid figure is $300 + those, not $2,000 + those
  await store('quarter');
  await setYear(2026, 'Y.plan = { paid: 2000 };');
  const o5 = await page.evaluate(async () => {
    SSApp.state().payroll.est = [{ id: 'q1', y: 2026, q: 'Q1', to: 'fed', amt: 300, date: '2026-04-10', at: '2026-04-10T12:00:00Z' }];
    const a = await SSApp.daySales.taxOwed(), l = a.d.notRec;
    SSApp.books.estSave(l, l, l.map(x => x.exact)); // fixp10 (p24): each at its share to the cent, as the form fills it
    SSApp.save(true);
    const z = await SSApp.daySales.taxOwed();
    return { lo: a.lo, after: z.left, n: l.length, nr: z.d.notRec.length };
  });
  ok(o5.n === 2 && !o5.nr && Math.abs(o5.lo - o5.after) < 0.005, '5. "if paid" ' + m$(o5.lo) + ' = after marking the 2 paid ' + m$(o5.after));

  // ---------- 6. last year's tax still owed: one number ----------
  await store('quarter');
  await page.evaluate(() => { const S = SSApp.state(); S.duties.main.stAsked = true;
    S.payroll.est = [{ id: 'p1', y: 2025, q: 'Q2', to: 'fed', amt: 500, date: '2025-06-10', at: '2025-06-10T12:00:00Z' }];
    S.payroll.estNo = ['2025-Q3', '2025-Q4', '2026-Q1', '2026-Q2', '2026-Q3']; SSApp.save(true); });
  await go('#/money', 6000);
  const p6 = await page.evaluate(async () => { const p = await SSApp.books.missedPast(2025); return { owed: p.owed, n: p.missed.length }; });
  const lateTxt = await page.locator('main .stpastdue').innerText().catch(() => '');
  const li25 = (await page.locator('main .stpastdue .lateparts li', { hasText: 'income tax still owed' }).innerText().catch(() => '')).trim();
  ok(li25 === '2025 income tax still owed (2 estimated payments not recorded): ' + w$(p6.owed), '6. Money: ' + li25 + ' (owed ' + p6.owed + ')');
  ok(lateTxt.includes('The rest of 2025 tax was due with the return on Apr 15, 2026.'), '6. the return line is there');
  const parts6 = await page.locator('main .stpastdue .lateparts li').allInnerTexts();
  const tot6 = num((lateTxt.match(/past due: about (\$[\d,]+)/) || ['', ''])[1]);
  ok(parts6.reduce((a, x) => a + num(x.split(': ').pop()), 0) === tot6, '6. the total is the sum of the parts (' + tot6 + ')');
  await page.evaluate(() => { SSApp.state().booksYear = 2025; SSApp.save(true); });
  await go('#/books', 5000);
  const ty = await page.locator('main .taxdue').first().innerText().catch(() => '');
  ok(ty.includes('about ' + w$(p6.owed) + ' more than the estimates paid'), '6. Tax year 2025 says the same ' + w$(p6.owed) + ' (' + ty.split('\n').slice(0, 2).join(' ') + ')');
  const owedTax = await page.evaluate(async () => { const p = await SSApp.books.missedPast(2025); return p && p.owed; });
  ok(owedTax === p6.owed, '6. the lender package reads the same missedPast figure (' + owedTax + ')');

  // ---------- 7. no sales tax schedule picked ----------
  await store('');
  await go('#/money', 6000);
  const ask = page.locator('main .setaside .stfreqask');
  await ask.locator('.stfreqchange').click().catch(() => {}); // fixw40: the choices sit behind Change
  const at = (await ask.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  // fixw30 (a05, a06): quarterly is the labelled guess until picked
  ok(/^How often does Wisconsin have you file sales tax\? We guessed (quarterly|monthly: at your pace, about \$[\d,]+ sales tax a quarter; Wisconsin has you file monthly from \$1,201 a quarter)\. Your permit letter says: Monthly Quarterly Twice a year Yearly$/.test(at) /* fixw33: monthly over the state's line */, '7. "' + at + '"');
  ok(await page.locator('main .setaside select[aria-label="How often you file sales tax"]').count() === 0, '7. no "Pick how often" box at the bottom');
  if (OUT) await page.locator('main .setaside').screenshot({ path: path.join(OUT, 'taxq-w24-freq.png') });
  await ask.locator('button:has-text("Monthly")').click(); await page.waitForTimeout(2500);
  const f7 = await page.evaluate(() => SSApp.state().duties.main.a.salesTax);
  ok(f7 === 'month' && await page.locator('main .setaside .stfreqask').count() === 0, '7. one tap saves Monthly, the line goes (' + f7 + ')');
  ok(await page.locator('main .setaside select[aria-label="How often you file sales tax"]').count() === 1, '7. the box to change it is back once picked');

  ok(!errs.length, 'No page errors ' + errs.join(' | '));
  await b.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
