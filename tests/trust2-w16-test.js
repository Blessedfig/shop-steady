// Run: node tests/trust2-w16-test.js [screenshot folder]
// Money numbers that hold still (Dec 27 anchor 5 playtests a02, a03, a05, a06, a07). Demo app on Dec 26 2026, a
// Wisconsin store that opened Apr 1 2025, quarterly sales tax filer, a year and a half typed by month:
//   1. Marking one quarter paid in the app keeps the older unanswered quarters out of the set-aside, the "Already
//      filed these before using the app?" question stays, and they read "Not answered", not "overdue" (a07)
//   2. Lender package: back sales tax and estimated tax with no payment are asked about ("Record it / Still owed")
//      and are not on the balance sheet until answered (a02)
//   3. Estimated tax: each year's lines sit under that year's heading (Owner pay), Q4's Jan 15 keeps its year, and
//      "Mark these paid" has an amount box per payment (a02, a06)
//   4. An IRS-only payment: the short part is named as Wisconsin's, not an IRS late charge (a02)
//   5. Weekly summary: pay typed in Expenses (Payroll) counts as labor and clears "pay missing" (a03)
//   6. Weekly summary labor and hours match Timesheets, paid sick hours too (a05)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); process.exit(0); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-26T15:00:00'));
  await c.route('https://shop.test/**', rt => { let q = decodeURIComponent(new URL(rt.request().url()).pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && SSApp.daySales, null, { timeout: 30000 });
  const go = async (hs, w) => { await page.evaluate(x => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = x; }, hs); await page.waitForTimeout(w || 3500); await page.evaluate(() => document.querySelectorAll('details.taxcatch').forEach(d => (d.open = true))); }; // ownmoney-w21: the catch-up card is folded
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, SSApp.state().site); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  const num = x => +((String(x).match(/\$([\d,]+(?:\.\d+)?)/) || [0, '0'])[1].replace(/,/g, ''));
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv; delete Y.plan;';
  const months = (y, list, a) => "Object.fromEntries(" + JSON.stringify(list) + ".map(m => ['" + y + "-' + m, " + a + "]))";
  const M25 = ['04', '05', '06', '07', '08', '09', '10', '11', '12'], M26 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'];
  await page.evaluate(async () => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); await SSApp.facts.set('business.state', 'Wisconsin'); SSApp.setStoreTax(5.5);
    const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.exp = []; S.cashflow = S.cashflow || {}; S.cashflow[S.site] = Object.assign(S.cashflow[S.site] || {}, { days: {}, accounts: [] });
    S.tax = Object.assign({}, S.tax, { opened: '2025-04-01', filed: {} }); S.payroll = Object.assign({}, S.payroll, { est: [] }); delete S.payroll.estNo;
    S.loanready = {}; S.booksSite = S.site; delete S.booksYear;
    S.duties = S.duties || {}; S.duties[S.site] = { a: { salesTax: 'quarter' }, stPaid: [] }; SSApp.save(true); });
  // Sales tax typed $1,000 a month, $0 for Jan to Mar 2026: Q2 2025 to Q3 2026 past due, Q1 2026 nothing to pay
  const tax26 = "Object.assign(" + months(2026, M26, 1000) + ", { '2026-01': 0, '2026-02': 0, '2026-03': 0 })";
  await setYear(2025, clean + 'Y.salesTypedBy = { [site]: ' + months(2025, M25, 20000) + ' }; Y.taxTypedBy = { [site]: ' + months(2025, M25, 1000) + ' }; Y.stockTypedBy = { [site]: ' + months(2025, M25, 12000) + ' }; Y.rentTypedBy = { [site]: ' + months(2025, M25, 3200) + ' }; Y.billsTypedBy = { [site]: ' + months(2025, M25, 1000) + ' }; Y.begInv = 0;');
  await setYear(2026, clean + 'Y.salesTypedBy = { [site]: ' + months(2026, M26, 20000) + ' }; Y.taxTypedBy = { [site]: ' + tax26 + ' }; Y.stockTypedBy = { [site]: ' + months(2026, M26, 12000) + ' };');
  const owed = () => page.evaluate(async () => { const o = await SSApp.daySales.taxOwed(); return { left: o.left, late: o.lateAmt, unsure: o.unsureAmt, n: o.unsure.length, nl: o.late.length }; });

  // ---------- 1. one quarter paid in the app: the older ones stay asked about ----------
  const o0 = await owed();
  ok(o0.n === 5 && o0.unsure === 15000 && o0.late === 0, '1. start: 5 old periods ($15,000) asked about (' + JSON.stringify(o0) + ')');
  await page.evaluate(() => { const S = SSApp.state(); S.duties[S.site].stPaid.push({ id: 'w16q3', from: '2026-07-01', to: '2026-10-01', d: '2026-12-26', amt: 3000, by: 'Owner', at: '2026-12-26T14:00:00.000Z' }); SSApp.save(true); });
  await go('#/money', 5000);
  const o1 = await owed();
  ok(o1.n === 4 && o1.unsure === 12000 && o1.late === 0 && Math.abs(o1.left - (o0.left)) < 0.01, '1. after Q3 2026 "I paid it": 4 older ($12,000) still not counted, set-aside unchanged (' + JSON.stringify(o1) + ')');
  // w19: one question for both kinds of tax (bank-w19-test)
  // fixw29 (anchor 17): one question per year, sales tax and estimated tax together
  const yq = (await page.locator('.catchtop .yrask').innerText().catch(() => '')).replace(/\s+/g, ' ');
  ok(/Were your past taxes filed and paid\?/.test(yq) && /Did you file and pay 2025's taxes\? 3 sales tax quarters/.test(yq) && /Did you pay 2026's taxes so far\? 1 sales tax quarter/.test(yq), '1. the question is still there (' + yq.slice(0, 200) + ')');
  const rows = await page.evaluate(() => [...document.querySelectorAll('.setaside .stlist tbody tr')].map(tr => [...tr.cells].map(c => c.textContent.trim()).join(' | ')));
  const r = n => rows.find(x => x.startsWith(n + ' | ')) || '';
  ok(/Not answered/.test(r('Q2 2025')) && !/overdue|Not paid/.test(r('Q2 2025')) && /Paid \$3,000\.00/.test(r('Q3 2026')), '1. rows: Q2 2025 "' + r('Q2 2025') + '", Q3 2026 "' + r('Q3 2026') + '"');
  ok(!/: \d+ not paid/.test(await page.locator('.setaside .stlist summary').innerText()), '1. the period list does not say "not paid" for them');
  let needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t).join(' || '));
  // fixw30 (a06): Today says Money's own sentence and number
  ok(/Tell us which past taxes you paid \(4 sales tax quarters[^)]*\) ›/.test(needs) && !/no payment saved for/.test(needs), '1. Today asks, no alarm (' + needs.slice(0, 160) + ')');
  if (OUT) await page.locator('.setaside').screenshot({ path: path.join(OUT, 'trust2-w16-stask.png') });
  // a payment saved in the app long ago: periods that fell due after it count as usual (only one older one: no question)
  await page.evaluate(() => { const S = SSApp.state(); S.duties[S.site].stPaid = [{ id: 'w16old', from: '2025-07-01', to: '2025-10-01', d: '2025-11-15', amt: 3000, by: 'Owner', at: '2025-11-15T15:00:00.000Z' }]; SSApp.save(true); });
  const o2 = await owed();
  // fixw29 (anchor 17): the one older period (Q2 2025) is asked too; no "2 or more" rule
  ok(o2.n === 1 && o2.nl === 3 && o2.late === 9000, '1. paid in the app in Nov 2025: later periods count as late, the older one is asked (' + JSON.stringify(o2) + ')');
  await page.evaluate(() => { const S = SSApp.state(); S.duties[S.site].stPaid = [{ id: 'w16q3', from: '2026-07-01', to: '2026-10-01', d: '2026-12-26', amt: 3000, by: 'Owner', at: '2026-12-26T14:00:00.000Z' }]; SSApp.save(true); });

  // ---------- 2. lender package: asked before they print as debts ----------
  await go('#/loanpack', 6000);
  const asks = await page.locator('.lr-missing .lr-ask').allInnerTexts();
  ok(asks.length === 3 && /^Back sales tax: \$12,000 with no payment saved \(Q2 2025, Q3 2025, Q4 2025, Q2 2026\)\. Paid these\? Sales tax: yes, all paid Some: pick them No, still owed Not answered/.test(asks[0]), '2. back sales tax asked: ' + (asks[0] || '').replace(/\s+/g, ' '));
  ok(asks.some(x => /^Estimated tax 2025: no payment recorded for/.test(x)) && asks.some(x => /^Estimated tax 2026: no payment recorded for/.test(x)), '2. estimated tax 2025 and 2026 asked (' + asks.map(x => x.slice(0, 50)).join(' | ') + ')');
  let bal = await page.locator('.lr-pack section', { hasText: '4. Balance sheet' }).innerText();
  ok(!/past due/.test(bal) && !/Income tax possibly owed/.test(bal) && !/Estimated income tax for 2026/.test(bal), '2. not on the balance sheet yet');
  if (OUT) await page.locator('.lr-missing').screenshot({ path: path.join(OUT, 'trust2-w16-lender.png') });
  await page.locator('.lr-missing .lr-backst.lr-ask button:has-text("Still owed")').click();
  await page.waitForTimeout(800);
  bal = await page.locator('.lr-pack section', { hasText: '4. Balance sheet' }).innerText();
  ok(/Sales tax collected, not paid yet \(Q2 2025, Q3 2025, Q4 2025, Q2 2026 past due\)/.test(bal), '2. "Still owed": back sales tax is on the balance sheet');
  await page.locator('.lr-missing .lr-ask', { hasText: 'Estimated tax 2025' }).locator('button:has-text("Still owed")').click();
  await page.waitForTimeout(800);
  bal = await page.locator('.lr-pack section', { hasText: '4. Balance sheet' }).innerText();
  ok(/Income tax possibly owed for 2025/.test(bal) && !/Estimated income tax for 2026/.test(bal), '2. 2025 still owed is listed; 2026 still waits');
  const said = await page.locator('.lr-said').innerText().catch(() => '');
  ok(/back sales tax is still owed\. Undo/.test(said) && /estimated tax for 2025 is still owed\. Undo/.test(said), '2. "You said" lists them with Undo (' + said.replace(/\s+/g, ' ') + ')');
  const dk = await page.evaluate(() => { const S = SSApp.state(); return [Object.keys(S.duties[S.site].lpOwed || {}).length, JSON.stringify(S.tax).includes('lpOwed'), JSON.stringify(S.loanready).includes('lpOwed')]; });
  ok(dk[0] === 2 && !dk[1] && !dk[2], '2. answers kept in the owner-only duties area (' + JSON.stringify(dk) + ')');
  await page.evaluate(() => { const S = SSApp.state(); delete S.duties[S.site].lpOwed; SSApp.save(true); });

  // ---------- 3. estimated tax: each year under its own heading; an amount per payment ----------
  await setYear(2026, clean);
  await page.evaluate(() => { SSApp.state().payYear = 2026; SSApp.save(true); });
  await go('#/ownerpay', 5000);
  const card = await page.locator('main .card', { hasText: 'Quarterly estimated tax' }).innerText();
  const i26 = card.indexOf('2026 estimated tax'), iQ4 = card.indexOf('Q4 due Jan 15, 2027'), i25 = card.indexOf('2025 estimated tax'), iNR = card.search(/(Not recorded: |Not answered: did you pay 2025\? Due )Jun 16, Sep 15, Jan 15, 2026/); // anchor 14 wording
  ok(i26 >= 0 && i26 < iQ4 && iQ4 < i25 && i25 < iNR, '3. Owner pay: 2026 heading, 2026 list, then 2025 heading and its payments (' + [i26, iQ4, i25, iNR].join(',') + ')');
  if (OUT) await page.locator('main .card', { hasText: 'Quarterly estimated tax' }).screenshot({ path: path.join(OUT, 'trust2-w16-ownerpay.png') });
  await go('#/money', 5000);
  const past = page.locator('main .taxblock .taxmissedpast');
  await past.locator('button:has-text("Mark them paid")').click();
  const amts = past.locator('.estpick input[type=number]');
  ok((await amts.count()) === 3 && (await amts.first().inputValue()) === '' && (await amts.first().getAttribute('placeholder')) === 'what you paid', '3. an amount box per payment, empty (anchor 7: not the estimate) (' + (await amts.first().inputValue()) + ')');
  ok(/Q4 2025, due Jan 15, 2026: paid \$/.test(await past.innerText()), '3. Q4 2025 says Jan 15, 2026');
  await amts.nth(0).fill('2500'); await amts.nth(1).fill('2600.50');
  await past.locator('.estpick input[type=checkbox]').nth(2).uncheck();
  await past.locator('button:has-text("Mark these 2 paid")').click();
  await page.waitForTimeout(3000);
  const est = await page.evaluate(() => { const p = SSApp.state().payroll; const s = q => Math.round(p.est.filter(x => x.y === 2025 && x.q === q).reduce((a, x) => a + x.amt, 0) * 100) / 100; return [s('Q2'), s('Q3'), s('Q4'), p.estNo]; });
  ok(est[0] === 2500 && est[1] === 2600.5 && est[2] === 0 && JSON.stringify(est[3]) === '["2025-Q4"]', '3. saved what was typed: ' + JSON.stringify(est));
  await page.evaluate(() => { const S = SSApp.state(); delete S.payYear; S.payroll.est = []; delete S.payroll.estNo; SSApp.save(true); });

  // ---------- 4. an IRS-only payment: the short part is Wisconsin's ----------
  await setYear(2026, clean + 'Y.salesTypedBy = { [site]: ' + months(2026, M26, 20000) + ' }; Y.taxTypedBy = { [site]: ' + tax26 + ' }; Y.stockTypedBy = { [site]: ' + months(2026, M26, 12000) + ' };');
  const q = await page.evaluate(async () => { const d = await SSApp.books.taxDue(); return d.quarters.map(x => x.suggest); });
  const fed = await page.evaluate(n => { const R = window.Ripple, st = R.forState(Object.assign({}, R.DEFAULTS, SSApp.state().ripple || {})), t = R.taxRate(st); return Math.round(n) - Math.round((n * t.wi) / t.all); }, q[0]);
  await page.evaluate(([f, a]) => { const S = SSApp.state(); S.payroll.est = ['Q1', 'Q2', 'Q3'].map((qq, i) => ({ id: 'w16' + i, y: 2026, q: qq, to: 'fed', date: '2026-0' + (4 + i * 2) + '-15', amt: f })); SSApp.save(true); }, [fed, q[0]]);
  await go('#/money', 5000);
  // w19 (a05): the estimated tax table's "still owed" names who, when only one side is short
  const miss = (await page.locator('main .taxblock .esttable tbody tr').allInnerTexts().catch(() => [])).slice(0, 3).join(' | ');
  ok(/\$[\d,]+ \(Wisconsin\)/.test(miss) && !/IRS\)/.test(miss) && !/Pay the rest now|IRS late charge/.test(await page.locator('main .taxblock').innerText()), '4. names Wisconsin: "' + miss.replace(/\t/g, ' ') + '"');
  await page.evaluate(() => { SSApp.state().payYear = 2026; SSApp.save(true); });
  await go('#/ownerpay', 5000);
  const li = await page.locator('main .card li', { hasText: 'Q1 due Apr 15, 2026' }).innerText();
  ok(/short Wisconsin about \$[\d,]+/.test(li), '4. Owner pay: "' + li + '"');
  await page.evaluate(() => { const S = SSApp.state(); delete S.payYear; S.payroll.est = []; SSApp.save(true); });

  // ---------- 5. weekly summary: pay typed in Expenses counts as labor ----------
  const wk = '2026-12-20', lab = async () => (await page.locator('main table.tbl tr', { hasText: 'Labor (' }).first().innerText()).replace(/\s+/g, ' ');
  await go('#/week/' + wk, 5000);
  const w0 = await page.locator('main').innerText();
  // anchor 9 (a04): Jordan's shift later on Saturday is not worked yet: planned pay on its own row, not in Labor
  // fixw36 (anchor 24, a08): Sam (clock-ins earlier this week) keeps planned pay for their 2-7 PM shift too:
  // Jordan 8 h x $17 + Sam 5 h x $13.50 = $203.50, + 11% employer taxes = $225.89
  ok(/Planned pay \(not yet worked\)\s+\$225\.89/.test(w0) && !/uses scheduled pay/.test(w0), '5. start: Jordan\'s and Sam\'s shifts still to come are "Planned pay (not yet worked)"');
  // Jordan's pay typed in Expenses for the week
  await page.evaluate(w => { const S = SSApp.state(); S.exp.push({ id: 'w16p', site: S.site, date: '2026-12-24', cat: 'Payroll', amt: 200, payee: 'Jordan', note: 'Paycheck', status: 'ok' }); SSApp.save(true); }, wk);
  await go('#/week/' + wk, 5000);
  const w1 = await page.locator('main').innerText(), l1 = await lab();
  ok(!/uses scheduled pay|pay missing/.test(w1) && /Pay logged in Expenses \(Payroll\) this week: \$200\.00\. \$200\.00 counts as the pay for Jordan \(sample\), in place of their clock-ins\./.test(w1), '5. Jordan\'s Expenses pay counts, no estimate or "pay missing"');
  ok(/\$788\.30/.test(l1) && /pay logged in Expenses: \$200\.00/.test(l1), '5. labor = clocked $588.30 + $200 (' + l1 + ')');
  // pay for nobody in particular stands for the whole week's pay, as on Money
  await page.evaluate(() => { const S = SSApp.state(); S.exp.find(x => x.id === 'w16p').payee = 'Gusto'; S.exp.find(x => x.id === 'w16p').amt = 900; SSApp.save(true); });
  await go('#/week/' + wk, 5000);
  const w2 = await page.locator('main').innerText(), l2 = await lab();
  ok(/\$900\.00/.test(l2) && /in place of the time clock and schedule this week\./.test(w2) && !/pay missing|uses scheduled pay/.test(w2), '5. unnamed pay: $900 in place of the clock (' + l2 + ')');
  await page.evaluate(() => { const S = SSApp.state(); S.exp = S.exp.filter(x => x.id !== 'w16p'); SSApp.save(true); });

  // ---------- 6. weekly summary and Timesheets: the same labor and hours ----------
  await page.evaluate(() => { const S = SSApp.state(), j = S.shifts.team[S.site].find(p => /Jordan/.test(p.n)), a = S.shifts.team[S.site].find(p => /Sam/.test(p.n));
    S.shifts.away = S.shifts.away || {}; S.shifts.away[S.site] = [{ id: 'w16s', pid: j.id, who: j.n, date: '2026-12-26', why: 'sick', hours: 4 }];
    // a punch of 7 minutes: Timesheets shows 7 min (anchor 7: to the minute)
    S.shifts.punches[S.site].push({ id: 'w16pu', pid: a.id, who: a.n, in: '2026-12-21T16:00:00', out: '2026-12-21T16:07:00' }); SSApp.save(true); });
  await go('#/timesheets', 4000);
  const ts = await page.locator('main').innerText();
  const tsTot = num((ts.match(/(?:this week costs about|With employer taxes: about) (\$[\d,.]+)/) || [])[1]);
  // "9 h 58 min", "7 min", "26 h" to hours
  const hOf = t => { const H = /(\d+) h/.exec(t || ''), M = /(\d+) min/.exec(t || ''); return (H ? +H[1] : 0) + (M ? +M[1] / 60 : 0); };
  const tsH = (await page.locator('main table.t tbody tr').allInnerTexts()).reduce((a, x) => a + hOf(x.split('\t')[1]) + hOf(x.split('\t')[2]), 0);
  await go('#/week/' + wk, 5000);
  const l3 = await lab();
  const wkH = hOf((l3.match(/Labor \(([^)]+)\)/) || [])[1]);
  ok(tsTot > 0 && Math.abs(num(l3) - tsTot) < 0.005, '6. labor matches Timesheets with taxes, sick pay in it (' + tsTot + ' vs ' + l3 + ')');
  ok(Math.abs(wkH - tsH) < 0.001, '6. hours match the Timesheets rows (' + wkH + ' vs ' + tsH + ')');
  if (OUT) await page.locator('main table.tbl', { hasText: 'Labor (' }).first().screenshot({ path: path.join(OUT, 'trust2-w16-weekly.png') });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
