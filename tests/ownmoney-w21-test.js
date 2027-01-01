// Run: node tests/ownmoney-w21-test.js [screenshot folder]
// Dec 27 anchor 10 playtests (a02, a05, a06, a07): calm owner money screens a careful owner trusts.
//   1. Money: the before-the-app card is one folded line under the month's numbers ("Taxes from before the app: …
//      to answer ›"), stays open while answering; one set-aside figure "if your earlier taxes were paid" and "If none
//      were paid: about $X more"; the parts line reads whole even without its links (no "+ =")
//   2. Today, 1st to 15th, last month open: "Close November (5 checks) ›" goes straight to the Close card
//   3. The Close card and a closed month: "Cash left" and "Profit (stock counted when it sells)", with why they differ
//   4. Weekly summary: "Set aside about $X for income tax (R% of this week's left over, your Tax year rate)"
//   5. Weekly gross margin estimate says it is the typical store's, not yours
//   6. The worked-out tax rate moved (Wisconsin picked): one line until Got it, with the year's tax before and after
//   7. A payment the owner said was not paid: "Missed: <day> ($X)" with how to pay; the lender list says it too
//   8. Get loan-ready: coverage as "7.9x (you'd have $7.87 for every $1 of payments)"; "Before the banker sees it"
//   9. Days saved before a sales tax rate: "Refigure N saved days at 5.5%? Yes / Keep"
//   10. Pay period setup: each choice with its real dates and payday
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
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.daySales && SSApp.payPeriods && SSApp.cogsGuess, null, { timeout: 20000 });
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 2500); await page.evaluate(() => document.querySelectorAll('details.safold').forEach(d => (d.open = true))); }; // fixw38: the set-aside's parts are folded
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, 'main'); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv; delete Y.rate;';
  const num = x => +((String(x).match(/\$([\d,]+(?:\.\d+)?)/) || [0, '0'])[1].replace(/,/g, ''));
  const ms = (y, list, v) => '{' + list.map(m => "'" + y + '-' + m + "': " + v).join(', ') + '}';
  const M25 = ['04', '05', '06', '07', '08', '09', '10', '11', '12'], M26 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'];

  // ---------- the store: a Wisconsin bookstore, opened Apr 1, 2025, months typed, nothing paid yet ----------
  await page.evaluate(() => { const S = SSApp.state(); S.site = 'main'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    S.setup.main = Object.assign({}, S.setup.main, { pos: 'none', quick: { done: true } });
    // November: 3 typed days and $900 of stock bought; December: 2 typed days
    const day = (t, tax) => ({ total: t, tax, at: '2026-11-30T21:00:00Z' });
    S.exp = [{ id: 'nov-stock', site: 'main', date: '2026-11-10', cat: 'Inventory purchases', amt: 900, payee: 'Book supplier' }];
    S.cashflow = S.cashflow || {}; S.cashflow.main = { bank: 20000, accounts: [], days: { '2026-11-03': day(1055, 55), '2026-11-04': day(1055, 55), '2026-11-05': day(1055, 55), '2026-12-21': day(1055, 55), '2026-12-22': day(1055, 55) } };
    S.tax = Object.assign({}, S.tax, { opened: '2025-04-01', filed: {} }); delete S.tax.paidOut;
    S.payroll = Object.assign({}, S.payroll, { est: [], estNo: [] }); delete S.payroll.rateSeen;
    S.duties = { main: { a: { salesTax: 'quarter' }, stPaid: [] } };
    S.loanready = {}; S.booksSite = 'all'; delete S.booksYear; SSApp.save(true); });
  await setYear(2025, clean + 'Y.salesTypedBy = { [site]: ' + ms(2025, M25, 30000) + ' }; Y.taxTypedBy = { [site]: ' + ms(2025, M25, 1650) + ' }; Y.stockTypedBy = { [site]: ' + ms(2025, M25, 15000) + ' }; Y.rentTypedBy = { [site]: ' + ms(2025, M25, 2000) + ' }; Y.begInv = 0; Y.endInv = 20000;');
  await setYear(2026, clean + 'Y.salesTypedBy = { [site]: ' + ms(2026, M26, 30000) + ' }; Y.taxTypedBy = { [site]: ' + ms(2026, M26, 1650) + ' }; Y.stockTypedBy = { [site]: ' + ms(2026, M26, 15000) + ' }; Y.rentTypedBy = { [site]: ' + ms(2026, M26, 2000) + ' };');

  // ---------- 1. Money: the catch-up card folded under the numbers, one figure ----------
  await go('#/money', 5000);
  // fixw29 (anchor 17): one visible question per year at the top of Money; the figure is what is surely owed
  const fold = page.locator('.catchtop .yrask');
  await fold.waitFor({ timeout: 8000 }).catch(() => {});
  const sum = (await fold.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  const o = await page.evaluate(async () => { const x = await SSApp.daySales.taxOwed(); return { lo: x.lo, hi: x.hi, left: x.left, st: x.unsure.length, pt: SSApp.daySales.payTaxNow().amt }; });
  ok(/^Were your past taxes filed and paid\?/.test(sum) && /Did you file and pay 2025's taxes\? \d+ sales tax quarters and \d+ estimated income tax payments\./.test(sum), '1. one question: "' + sum.slice(0, 200) + '"');
  const order = await page.evaluate(() => { const g = document.querySelector('.thismonth .grid'), hd = document.querySelector('.setaside .samove'), f = document.querySelector('.catchtop .yrask');
    const after = (a, z) => !!(a && z && a.compareDocumentPosition(z) & Node.DOCUMENT_POSITION_FOLLOWING); return { grid: after(f, g), head: after(f, hd) }; });
  ok(order.grid && order.head, '1. placed above the month\'s numbers and the set-aside figure (' + JSON.stringify(order) + ')');
  const head = (await page.locator('.setaside p.samain b').first().innerText().catch(() => '')).trim();
  ok(/^Set aside for tax: about \$[\d,.]+$/.test(head) && Math.abs(num(head) - o.left - o.pt) < 0.01, '1. one figure, not a range: "' + head + '"');
  const parts = (await page.locator('.setaside .saparts').innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  ok(/still to set aside, if the periods not answered were paid\. Tell us which past taxes you paid \(\d+ sales tax quarters, \d+ estimates\) ›$/.test(parts) && !/if not/.test(parts), '1. one figure and what is not answered, no best and worst case (' + parts + ')');
  // the page reader in the playtests keeps only plain text: the sum must still read whole
  const plain = await page.evaluate(() => [...document.querySelector('.setaside .saparts').childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').replace(/\s+/g, ' '));
  ok(!/\+\s*=|\+\s*−|−\s*=|\+\s*\+/.test(plain) && /\$[\d,.]+ [a-z0-9 ]+ \+ \$[\d,.]+/.test(plain), '1. without its links the sum still reads whole: "' + plain + '"');
  if (OUT) await page.locator('.setaside').screenshot({ path: path.join(OUT, 'ownmoney-w21-fold.png') });
  // answer one year: the other stays asked
  await page.locator('.catchtop .yrrow[data-y="2025"] button:has-text("Not yet")').click(); await page.waitForTimeout(3000);
  ok(await page.locator('.catchtop .yrrow[data-y="2026"]').count() === 1 && await page.locator('.catchtop .yrrow[data-y="2025"]').count() === 0, '1. after answering 2025, 2026 is still asked');
  ok(await page.evaluate(() => SSApp.state().duties.main.yrPaid[2025].a === 'no'), '1. the answer is kept with the owner\'s duties');

  // ---------- 6. the worked-out rate moved: one line, until Got it ----------
  const def = await page.evaluate(() => SSApp.books.defaultRate());
  await page.evaluate(() => { SSApp.state().payroll.rateSeen = { r: 0.23, st: '' }; SSApp.save(true); });
  await go('#/money', 5000);
  const rn = (await page.locator('main .taxblock .ratenote').first().innerText().catch(() => '')).trim();
  ok(def === 0.28 && /^Your rate is now 28% because you're in Wisconsin: 2026 tax went from \$[\d,]+ to \$[\d,]+\. Got it$/.test(rn), '6. "' + rn + '" (rate ' + def + ')');
  const tw = rn.match(/\$([\d,]+) to \$([\d,]+)/) || [0, '0', '0'], ta = +tw[1].replace(/,/g, ''), tb = +tw[2].replace(/,/g, '');
  ok(Math.abs(ta - tb * 0.23 / 0.28) <= 1, '6. the year\'s tax before is the same profit at 23% (' + ta + ' / ' + tb + ')');
  await page.locator('main .taxblock .ratenote button:has-text("Got it")').first().click(); await page.waitForTimeout(400);
  ok(await page.locator('.ratenote').count() === 0 && await page.evaluate(() => SSApp.state().payroll.rateSeen.r === 0.28 && SSApp.state().payroll.rateSeen.st === 'WI'), '6. Got it: gone, and the rate seen is kept in the owner\'s payroll area');
  ok(await page.evaluate(() => !JSON.stringify(SSApp.state().tax).includes('rateSeen')), '6. nothing kept in S().tax (staff can read it)');

  // ---------- 7. a payment the owner said was not paid is "Missed" ----------
  await page.evaluate(() => { const p = SSApp.state().payroll; p.est = [{ id: 'q1', y: 2026, q: 'Q1', to: 'fed', date: '2026-04-15', amt: 500, at: '2026-04-15T12:00:00Z' }]; p.estNo = ['2026-Q2', '2026-Q3']; SSApp.save(true); });
  await go('#/money', 5000);
  const mt = (await page.locator('main .taxblock .taxmissed').innerText().catch(() => '')).trim();
  ok(/^Jun 15, 2026 \(\$[\d,]+\) and Sep 15, 2026 \(\$[\d,]+\) are past due(; Q\d 2026 is short \$[\d,]+)?\. Pay at irs\.gov\/payments\. Late fees\?/.test(mt) && /The IRS and Wisconsin add an underpayment penalty/.test(await page.locator('main .taxblock .taxmissed .penfold').textContent()) && /Paid it already\?/.test(mt), '7. "' + mt.split('\n')[0] + '"');
  ok(await page.locator('main .taxblock .taxmissed a[href="https://www.irs.gov/payments"]').count() === 1, '7. irs.gov/payments is a link');
  // last year: both 2025 payments said not paid: the lender list says Missed too
  await page.evaluate(() => { const p = SSApp.state().payroll; p.estNo = p.estNo.concat(['2025-Q2', '2025-Q3', '2025-Q4']); SSApp.save(true); });
  await go('#/loanpack', 5000);
  const miss = await page.locator('.lr-missing').first().innerText().catch(() => '');
  // round 24 (lender2): answered "not paid" reads as owed, not as a question
  ok(/Tax:\s*(The 2025 tax return was due [\s\S]*?Did you file 2025\?[\s\S]*?)?You said not paid, so about \$[\d,]+ shows as owed\. Jun 16, 2025 \(\$[\d,]+\)[^.]* past due/.test(miss) && /irs\.gov\/payments/.test(miss), '7. lender missing list: "' + miss.replace(/\s+/g, ' ').slice(0, 900) + '"');
  await page.evaluate(() => { const p = SSApp.state().payroll; p.est = []; p.estNo = []; SSApp.save(true); });

  // ---------- 8. Get loan-ready: coverage as x, and the banker check ----------
  await page.evaluate(() => { const S = SSApp.state(); S.loanready = { main: { noPay: true, noRent: false, amount: 25000, rate: 9.25, years: 5, purpose: 3, year: 2025, pfs: { living: 20000 }, over: {}, set: { amount: true } } }; SSApp.save(true); });
  await go('#/loanready', 5000);
  const top = await page.locator('#lr-loan').innerText().catch(() => '');
  // fixw35 (a02): with household costs both show, each as a ratio first: "Store: 5.0x ($4.96 per $1)"
  ok(/\d+\.\dx \((you'd have )?\$\d+\.\d\d (for every|per) \$1( of payments)?\)/.test(top) && !/a year for each \$1 of loan payments/.test(top), '8. coverage as a ratio: "' + (top.match(/\d+\.\dx \([^)]*\)/) || [''])[0] + '"');
  const bk = await page.locator('.lr-banker').innerText().catch(() => '');
  ok(/^Before the banker sees it/.test(bk) && /A part year: 9 months of 2025 are scaled up to 12/.test(bk), '8. the banker check names the part year (' + bk.replace(/\n/g, ' | ') + ')');
  ok(/Gross margin \d+%: higher than most bookstores \(38–46%\)\. Be ready to explain\./.test(bk), '8. a margin above the usual range is flagged');
  // a hardware store: its own range
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main.type = 'hardware'; SSApp.save(true); });
  await go('#/loanready', 5000);
  const bk2 = await page.locator('.lr-banker').innerText().catch(() => '');
  ok(/Gross margin \d+%: higher than most hardware stores \(35–45%\)\. Be ready to explain\./.test(bk2), '8. hardware: "higher than most hardware stores (35–45%)"');
  if (OUT) await page.locator('.lr-banker').screenshot({ path: path.join(OUT, 'ownmoney-w21-banker.png') });
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main.type = 'bookstore'; S.loanready = {}; SSApp.save(true); });

  // ---------- 9. days saved before the rate: refigure, or keep ----------
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow.main.days['2026-12-23'] = { total: 1055, taxAsk: true, at: '2026-12-23T21:00:00Z' };
    S.cashflow.main.days['2026-12-24'] = { total: 1055, tax: 50, taxEst: true, at: '2026-12-24T21:00:00Z' }; SSApp.setStoreTax(5.5, 'main'); SSApp.save(true); });
  await go('#/money', 5000);
  const rf = (await page.locator('.setaside .refig').innerText().catch(() => '')).trim();
  ok(/^Refigure 2 saved days at 5\.5%\? Their sales tax was worked out before this rate\. Yes Keep$/.test(rf.replace(/\s+/g, ' ')), '9. "' + rf.replace(/\s+/g, ' ') + '"');
  await page.locator('.setaside .refig button:has-text("Yes")').click(); await page.waitForTimeout(3000);
  const d9 = await page.evaluate(() => { const d = SSApp.state().cashflow.main.days; return [d['2026-12-23'], d['2026-12-24'], d['2026-12-21']]; });
  ok(d9[0].tax === 55 && !d9[0].taxAsk && d9[0].taxEst && d9[1].tax === 55 && d9[2].tax === 55, '9. Yes refigures only the days the app worked out (' + JSON.stringify(d9.map(x => x.tax)) + ')');
  ok(await page.locator('.setaside .refig').count() === 0, '9. then the offer goes');
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow.main.days['2026-12-24'].tax = 50; SSApp.save(true); });
  await go('#/money', 5000);
  await page.locator('.setaside .refig button:has-text("Keep")').click(); await page.waitForTimeout(2500);
  ok(await page.locator('.setaside .refig').count() === 0 && await page.evaluate(() => SSApp.state().duties.main.refigKeep === 5.5 && SSApp.state().cashflow.main.days['2026-12-24'].tax === 50), '9. Keep leaves the days and stops asking at this rate');

  // ---------- 4, 5. Weekly summary ----------
  await go('#/week/2026-12-20', 5000);
  const wt = (await page.locator('main .weektax').innerText().catch(() => '')).trim();
  const leftTxt = await page.evaluate(() => { const r = [...document.querySelectorAll('main table.tbl tr')].find(x => /Left over/.test(x.cells[0].innerText)); return r ? r.cells[1].innerText : ''; });
  const lv = num(leftTxt);
  // w25 (a03): the week's sales tax collected is in it too, then the income tax share
  const incW = num((wt.split(' + ')[1] || ''));
  ok(lv > 0 && new RegExp('^Set aside about \\$[\\d,.]+ for this week: \\$[\\d,.]+ sales tax collected \\(not yours(?:, due \\w+ \\d+)?\\) \\+ \\$[\\d,.]+ income tax(?:, due \\w+ \\d+)? \\(this week\'s part: 28% of this week\'s left over, your Tax year rate\\)\\.( Plus payroll taxes: .*)?$').test(wt) && Math.abs(incW - Math.round(lv * 28) / 100) <= 0.01, '4. "' + wt + '" (left over ' + lv + ')');
  ok(await page.locator('main .weektax a[href="#/money/setaside"]').count() === 1, '4. it links to the set-aside on Money (w23)');
  const gm = await page.evaluate(() => { const r = [...document.querySelectorAll('main table.tbl tr')].find(x => /Gross margin/.test(x.cells[0].innerText)); return r ? r.cells[1].innerText.replace(/\s+/g, ' ').trim() : ''; });
  ok(/^46\.6%: typical bookstore, not yours yet \(add item costs\)$/.test(gm), '5. the margin estimate says whose it is: "' + gm + '"');
  // a week that left nothing: no set-aside line
  await page.evaluate(() => { SSApp.state().exp.push({ id: 'big', site: 'main', date: '2026-12-21', cat: 'Repairs', amt: 9000 }); SSApp.save(true); });
  await go('#/week/2026-12-20', 5000);
  // w25 (a03): the week's sales tax is still the state's money, so only that part is left
  ok(!/income tax/.test(await page.locator('main .weektax').innerText().catch(() => '')), '4. no income tax when the week left nothing over');
  await page.evaluate(() => { const S = SSApp.state(); S.exp = S.exp.filter(x => x.id !== 'big'); SSApp.save(true); });

  // ---------- 10. Pay period: real dates for each choice ----------
  await page.evaluate(() => { const S = SSApp.state(); S.pay = Object.assign({}, S.pay); delete S.pay.period; if (S.payroll) { delete S.payroll.settings; S.payroll.runs = []; }
    S.exp.push({ id: 'p1', site: 'main', date: '2026-12-05', cat: 'Payroll', amt: 1500 }, { id: 'p2', site: 'main', date: '2026-12-19', cat: 'Payroll', amt: 1500 }); SSApp.save(true); });
  await go('#/payperiod', 3500);
  const pd = await page.locator('fieldset.ppdates').innerText().catch(() => '');
  ok(/Which one matches your last paycheck\?/.test(pd) && /Every week: Dec 20–26, payday /.test(pd) && /Every two weeks: Dec 13–26, payday /.test(pd) && /Twice a month: Dec 1–15, payday /.test(pd) && /Once a month: Nov 1–30, payday /.test(pd), '10. each choice with its dates (' + pd.replace(/\n/g, ' | ') + ')');
  ok(await page.locator('fieldset.ppdates input[type=radio]').nth(1).isChecked(), '10. the guess (every two weeks) is picked');
  await page.locator('fieldset.ppdates label', { hasText: 'Twice a month' }).click();
  const fv = await page.evaluate(() => { const f = document.querySelector('fieldset.ppdates').closest('form'); return [f.elements.freq.value, f.elements.anchor.value]; });
  ok(fv[0] === 'semimonthly' && fv[1] === '2026-12-01', '10. picking one fills how often and the first day (' + fv + ')');
  if (OUT) await page.locator('fieldset.ppdates').screenshot({ path: path.join(OUT, 'ownmoney-w21-paydates.png') });
  await page.evaluate(() => { const S = SSApp.state(); S.exp = S.exp.filter(x => !['p1', 'p2'].includes(x.id)); SSApp.save(true); });

  // ---------- 2, 3. early in the month: Close November from Today, cash and profit ----------
  await page.clock.setSystemTime(new Date('2026-12-05T15:00:00'));
  await page.evaluate(() => { const S = SSApp.state(); ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'].forEach(d => delete S.cashflow.main.days[d]); SSApp.save(true); });
  await go('#/home', 2500);
  let needs = await page.evaluate(() => SSAreas.needsList().filter(x => /^Close /.test(x.t)));
  ok(needs.length === 1 && needs[0].t === 'Close November (5 checks) ›' && needs[0].href === '#/money/close', '2. Today: "' + (needs[0] || {}).t + '" -> ' + (needs[0] || {}).href);
  await go('#/money/close', 5000);
  ok(await page.locator('main .monthclose').count() === 1 && await page.locator('main .thismonth .seg button[aria-pressed="true"]').innerText() === 'Last month', '2. the link opens Last month with the Close card');
  const near = await page.evaluate(() => { const r = document.querySelector('main .monthclose').getBoundingClientRect(); return r.top; });
  ok(near < 400, '2. scrolled to the Close card (top at ' + Math.round(near) + 'px)');
  const cp = await page.locator('main .monthclose .cashprofit').innerText().catch(() => '');
  const m3 = await page.evaluate(() => ({ g: SSApp.cogsGuess(3000).amt }));
  const cash = num((cp.match(/Cash left: -?\$[\d,.]+/) || [''])[0]), prof = num((cp.match(/Profit \(stock counted when it sells\): -?\$[\d,.]+/) || [''])[0]);
  ok(/Cash left: -?\$[\d,.]+/.test(cp) && /Profit \(stock counted when it sells\): -?\$[\d,.]+/.test(cp), '3. the Close card shows both figures (' + cp.replace(/\n/g, ' | ') + ')');
  ok(Math.abs(prof - (cash + 900 - m3.g)) < 0.02, '3. profit = cash left + stock bought - item costs at the usual margin (' + cash + ' + 900 - ' + m3.g + ' = ' + prof + ')');
  ok(/Cash left counts stock the day you paid for it\. Profit counts about \$[\d,.]+ of item costs instead, from the 46\.6% a typical independent bookstore keeps/.test(cp), '3. one plain line on the difference');
  await page.locator('main .monthclose button.closebtn').click(); await page.waitForTimeout(2500);
  if (await page.locator('main .closeask button').count()) { await page.locator('main .closeask button', { hasText: 'Close anyway' }).click(); await page.waitForTimeout(1500); } // fixp11: checks not done ask first
  const closed = await page.locator('main .monthclose').innerText().catch(() => '');
  ok(/November is closed/.test(closed) && /Cash left: /.test(closed) && /Profit \(stock counted when it sells\): /.test(closed), '3. after closing, both figures stay');
  if (OUT) await page.locator('main .monthclose').screenshot({ path: path.join(OUT, 'ownmoney-w21-closed.png') });
  needs = await page.evaluate(() => SSAreas.needsList().filter(x => /^Close /.test(x.t)));
  ok(!needs.length, '2. closed: the Today line goes');
  await page.evaluate(() => { delete SSApp.state().duties.main.closed; SSApp.save(true); });
  await page.clock.setSystemTime(new Date('2026-12-16T15:00:00'));
  needs = await page.evaluate(() => SSAreas.needsList().filter(x => /^Close /.test(x.t)));
  ok(!needs.length, '2. after the 15th: no Today line');
  await page.evaluate(() => { SSApp.state().tier = 'manager'; });
  await page.clock.setSystemTime(new Date('2026-12-05T15:00:00'));
  needs = await page.evaluate(() => SSAreas.needsList().filter(x => /^Close /.test(x.t)));
  ok(!needs.length, '2. a manager does not get it (owner only)');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
