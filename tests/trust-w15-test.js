// Run: node tests/trust-w15-test.js [screenshot folder]
// One set of money numbers you can believe (Dec 27 anchor 4 playtests a01, a02, a05, a06, a07). Demo app on Dec 26
// 2026, a Wisconsin store that opened Apr 1 2025, quarterly sales tax filer, a year and a half typed by month:
//   1. Old sales tax periods with no payment, while "Already filed these before using the app?" is not answered, are
//      left out of the set-aside headline; the question sits above it; Today says the same; after "No" they count
//      (a05, a06, a07)
//   2. Estimated tax: recording one payment keeps "Next payment: about $X (if the earlier ones were paid)"; the ones
//      not recorded get a tick-list; unticked ones are saved as not paid; the amount is split IRS / Wisconsin (a05, a06)
//   3. A supplier-on-terms bill is named in the "can't tell yet" text (a01)
//   4. Tax year: burn rate and building costs count the month table; sales tax due dates have the year and "overdue";
//      a $0.00 period has no "I paid it" (a02)
//   5. Stock on hand typed on Get loan-ready is Tax year's "Inventory Dec 31" (one value) (a02)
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
  const go = async (hs, w) => { await page.evaluate(x => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = x; }, hs); await page.waitForTimeout(w || 3500); await page.evaluate(() => document.querySelectorAll('details.taxcatch, details.safold').forEach(d => (d.open = true))); }; // ownmoney-w21: the catch-up card is folded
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

  // ---------- 1. old periods are asked about before they count ----------
  await go('#/money', 5000);
  const head = async () => (await page.locator('.setaside p b').first().innerText().catch(() => '')).trim();
  const o1 = await page.evaluate(async () => { const o = await SSApp.daySales.taxOwed(); return { left: o.left, late: o.lateAmt, unsure: o.unsureAmt, n: o.unsure.length }; });
  ok(o1.late === 0 && o1.unsure === 15000 && o1.n === 5, '1. 5 old periods ($15,000) not confirmed, none counted as late (' + JSON.stringify(o1) + ')');
  const h1 = await head();
  // taxfix-w20 (a06): until answered the headline is a range; the top adds the periods not answered
  const hs = (h1.match(/\$[\d,.]+/g) || []).map(num);
  // ownmoney-w21 (a05, a07): one figure, if the earlier taxes were paid; "If none were paid" says the rest
  // money4-w22 (a05, a06): nothing unrecorded comes off; the questions are at the top of Money
  // fixw29 (anchor 17): one figure (what is surely owed); one question per year at the top of Money
  const pt1 = await page.evaluate(() => SSApp.daySales.payTaxNow().amt); // fixw37 (a03): plus the employer payroll taxes on pay so far
  ok(hs.length === 1 && Math.abs(hs[0] - o1.left - pt1) < 0.01, '1. the headline is one figure until answered (' + h1 + ')');
  const first = await page.evaluate(() => { const s = document.querySelector('.setaside'); return s && s.firstElementChild ? s.firstElementChild.className : ''; });
  ok(!/stlate-box/.test(first) && (await page.locator('main .catchtop > .yrask').count()) === 1, '1. the question is at the top of Money (' + first + ')');
  const q = (await page.locator('.catchtop .yrask').innerText()).replace(/\s+/g, ' ');
  ok(/Were your past taxes filed and paid\?/.test(q) && /Did you file and pay 2025's taxes\? 3 sales tax quarters/.test(q) && /Did you pay 2026's taxes so far\? 2 sales tax quarters/.test(q), '1. one short question: "' + q + '"');
  ok((await page.locator('.stlist .yrask').count()) === 0, '1. asked once, not again inside the period list');
  const parts = (await page.locator('.setaside .saparts').innerText()).trim();
  ok(/ = \$[\d,.]+ still to set aside, if the periods not answered were paid\.\s+Tell us which past taxes you paid \(5 sales tax quarters, \d estimates\) ›$/.test(parts), '1. the parts line says what is not answered: "' + parts + '"');
  await page.waitForTimeout(1500);
  const card = await page.evaluate(() => [...document.querySelectorAll('main .saparts')].filter(x => !x.closest('.setaside')).map(x => x.innerText.trim()));
  ok(card.length === 1 && card[0] === parts, '1. the Tax year card says the same (' + card.join(' | ') + ')');
  let needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t).join(' || '));
  // fixw30 (a06): Today says Money's own sentence and number
  ok(/Tell us which past taxes you paid \(5 sales tax quarters, \d estimates\) ›/.test(needs) && needs.includes((parts.match(/Tell us which past taxes you paid [^)]*\)/) || [''])[0] + ' ›') && !/no payment saved for/.test(needs), '1. Today asks, no alarm list (' + needs.slice(0, 300) + ')');
  if (OUT) await page.locator('.setaside').screenshot({ path: path.join(OUT, 'trust-w15-ask.png') });
  for (const y of ['2025', '2026']) { await page.locator('.catchtop .yrrow[data-y="' + y + '"] button:has-text("Not yet")').click(); await page.waitForTimeout(3000); }
  // the estimated payments stay not recorded for part 2 below
  await page.evaluate(() => { SSApp.state().payroll.estNo = []; SSApp.save(true); });
  await go('#/money', 5000);
  const h2 = await head();
  ok(num(h2) - num(h1) >= 15000 - 0.01 && (await page.locator('.stlate').innerText().catch(() => '')) === '+ $15,000.00 from earlier periods not marked paid.', '1. after Not yet they count (' + h1 + ' -> ' + h2 + ')');
  needs = await page.evaluate(() => SSAreas.needsList().map(x => x.t).join(' || '));
  ok(/Sales tax: no payment saved for Q2 2025/.test(needs), '1. Today then lists them as before');

  // ---------- 4b. sales tax by period: due dates with the year, overdue, $0 periods ----------
  const rows = await page.locator('.setaside .stlist tbody tr').allInnerTexts();
  const r = n => rows.find(x => x.startsWith(n + '\t')) || '';
  ok(/Jul 31, 2025 (?:usual date, check your letter )?(late|\d+ months late: file and pay now)/.test(r('Q2 2025')) /* fixw32 */ && /Not paid/.test(r('Q2 2025')), '4. Q2 2025: due Jul 31, 2025, late (fixw29) (' + r('Q2 2025').replace(/\t/g, ' | ') + ')');
  ok(/Nothing to pay/.test(r('Q1 2026')) && !/I paid it|overdue|late/.test(r('Q1 2026')), '4. Q1 2026 ($0.00): no "I paid it" (' + r('Q1 2026').replace(/\t/g, ' | ') + ')');
  ok(/Feb 1, 2027/.test(r('Q4 2026')) && !/overdue|late/.test(r('Q4 2026')), '4. Q4 2026: due Feb 1, 2027, not late');

  // ---------- 2. estimated tax: the same words after one payment, a tick-list, IRS and Wisconsin ----------
  const line = async () => (await page.locator('main .taxblock .taxdue > b:not(.taxyr)').first().innerText().catch(() => '')).trim();
  const l1 = await line();
  ok(/^Next payment: about \$[\d,]+ by Jan 15, 2027 \(estimate, if the earlier ones were paid\)$/.test(l1), '2. before: "' + l1 + '"');
  const small = await page.locator('main .taxblock .taxdue > span.small').first().innerText();
  // w19 (a05): one small table (due | estimate | paid | still owed) instead of the IRS / Wisconsin sentence
  const etab = await page.locator('main .taxblock .esttable tbody tr').count();
  ok(!/IRS about/.test(small) && etab === 4, '2. a table with a row for each payment, no "IRS about" sentence (' + etab + ' rows)');
  const q1amt = await page.evaluate(async () => (await SSApp.books.taxDue()).quarters[0].suggest);
  await page.evaluate(a => { const S = SSApp.state(); S.payroll.est = [{ id: 'w15', y: 2026, q: 'Q1', to: 'fed', date: '2026-04-15', amt: a }]; delete S.payroll.estNo; SSApp.save(true); }, q1amt);
  await go('#/money', 5000);
  const l2 = await line();
  ok(l2 === l1, '2. after recording Q1 the line is the same (' + l2 + ')');
  const nr = page.locator('main .taxblock .taxdue .taxnotrec');
  ok(/^Not recorded: Jun 15, Sep 15\. Already paid\? Mark them paid Record it Not paid$/.test((await nr.innerText()).replace(/\s+/g, ' ').trim()), '2. the others are asked about: ' + (await nr.innerText()).replace(/\s+/g, ' '));
  await nr.locator('button:has-text("Mark them paid")').click();
  const boxes = nr.locator('.estpick input[type=checkbox]');
  ok((await boxes.count()) === 2 && (await nr.locator('.estpick input:checked').count()) === 2 && /Q2 2026, due Jun 15: paid \$/.test(await nr.innerText()) && (await nr.locator('.estpick input[type=number]').first().inputValue()) === '', '2. a tick-list, all ticked, amounts empty (anchor 7)');
  await nr.locator('.estpick input[type=number]').first().fill(String(q1amt)); // what the owner paid: the estimate here
  await boxes.nth(1).uncheck();
  if (OUT) await page.locator('main .taxblock').screenshot({ path: path.join(OUT, 'trust-w15-esttax.png') });
  await nr.locator('button:has-text("Mark this 1 paid")').click();
  await page.waitForTimeout(3500);
  const st = await page.evaluate(() => { const p = SSApp.state().payroll; return { est: p.est.filter(x => x.q === 'Q2' && x.y === 2026), no: p.estNo }; });
  const q2sum = st.est.reduce((a, x) => a + x.amt, 0);
  ok(st.est.length === 1 && st.est.every(x => x.before && x.date === '') && st.est[0].to === 'both' && Math.abs(q2sum - q1amt) <= 1, '2. Q2 saved paid as one amount, not split by the app (anchor 14), day not known (' + JSON.stringify(st.est) + ')');
  ok(JSON.stringify(st.no) === '["2026-Q3"]', '2. Q3, unticked, is saved as not paid (' + JSON.stringify(st.no) + ')');
  const l3 = await line();
  ok(/^Pay about \$[\d,]+ by Jan 15, 2027 \(estimate\): \$[\d,]+ for this payment and \$[\d,]+ for earlier ones$/.test(l3) && /Sep 15, 2026 \(\$[\d,]+\) is past due/.test(await page.locator('main .taxblock .taxmissed').innerText().catch(() => '')), '2. now the owner said Q3 was not paid, it is owed (' + l3 + ')');
  const own = await page.evaluate(async () => { SSApp.state().payYear = 2026; location.hash = '#/x'; location.hash = '#/ownerpay'; await new Promise(r => setTimeout(r, 3000)); return document.querySelector('main').innerText; });
  ok(/Before the app · federal \+ Wisconsin \(not split\) Q2/.test(own), '2. Owner pay lists it "Before the app", not split');
  await page.evaluate(() => { const S = SSApp.state(); delete S.payYear; S.payroll.est = []; delete S.payroll.estNo; SSApp.save(true); });

  // ---------- 3. a supplier bill on terms is named ----------
  await setYear(2026, clean + 'Y.salesTypedBy = { [site]: ' + months(2026, M26, 20000) + ' }; Y.taxTypedBy = { [site]: ' + tax26 + ' };');
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow[S.site].accounts = [{ id: 'w15v', kind: 'vendor', name: 'Lakeside Yarn Co', balance: 840, due: '2027-01-25' }]; SSApp.save(true); });
  await go('#/money', 5000);
  const sa = await page.locator('.setaside').innerText();
  ok(/Goes down when you mark the \$840(\.00)? Lakeside Yarn Co bill paid|Can't tell yet: 1 supplier bill not paid yet: counts when paid/.test(sa) && /* round 25: set-aside leads with one number per tax */ /Your \$840 Lakeside Yarn Co bill counts once you mark it paid on Bills\./.test(sa), '3. Money names the bill (' + (sa.match(/No stock bought[^\n]*/) || [''])[0] + ')');
  const tb = await page.locator('main .taxblock').innerText();
  ok(/Your \$840 Lakeside Yarn Co bill counts once you mark it paid on Bills\./.test(tb), '3. the estimated tax block says the same');
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow[S.site].accounts = []; SSApp.save(true); });

  // ---------- 4. Tax year 2025: burn rate and building from the month table ----------
  await page.evaluate(() => { SSApp.state().booksYear = 2025; SSApp.save(true); });
  await go('#/books', 5000);
  const burn = await page.locator('main .card', { has: page.locator('h2', { hasText: 'Monthly burn rate' }) }).innerText();
  const stat = l => num((burn.match(new RegExp('(\\$[\\d,.]+)\\s*' + l)) || [])[1]);
  ok(stat('Running costs per month') === 4200 && stat('Stock bought per month') === 12000 && stat('Sales per month') === 20000, '4. burn rate: running $4,200, stock $12,000, sales $20,000 a month (' + burn.replace(/\n/g, ' | ').slice(0, 260) + ')');
  ok(stat('Cash left per month') === 3800, '4. cash left per month $3,800 (20,000 - 12,000 - 4,200)');
  const bld = await page.locator('main .card', { has: page.locator('h2', { hasText: 'Building, property, utilities and upkeep' }) }).innerText();
  ok(/Rent or mortgage\s+\$28,800\.00/.test(bld) && !/No building costs logged/.test(bld), '4. building: rent typed by month counts ($28,800)');
  if (OUT) await page.locator('main .card', { has: page.locator('h2', { hasText: 'Monthly burn rate' }) }).screenshot({ path: path.join(OUT, 'trust-w15-burn.png') });
  await page.evaluate(() => { delete SSApp.state().booksYear; SSApp.save(true); });

  // ---------- 5. stock on hand: one value (fixw35: Tax year's Dec 31 count is read only on Get loan-ready) ----------
  await page.evaluate(async () => { const Y = await SSApp.books.DB.year(2025); Y.endInv = 45000; await SSApp.books.DB.saveYear(2025, Y); });
  await go('#/loanready', 5000);
  await page.evaluate(() => { const d = [...document.querySelectorAll('main details')].find(x => /4\. Your numbers/.test(x.querySelector('summary').innerText)); if (d) d.open = true; });
  const decT = await page.locator('main tr.lr-dec31').innerText().catch(() => '');
  ok(/Inventory Dec 31, 2025 \(from Tax year\)/.test(decT) && /\$45,000/.test(decT) && /Change it on Tax year/.test(decT), '5. the Dec 31 row shows Tax year\'s figure, changed there (' + decT.replace(/\s+/g, ' ') + ')');
  await page.evaluate(() => { SSApp.state().booksYear = 2025; SSApp.save(true); });
  await go('#/books', 4000);
  ok((await page.locator('input[name=end]').first().inputValue().catch(() => '')) === '45000', '5. Tax year shows 45000 in Inventory Dec 31');
  // the other way: Tax year typed, the lender package uses it even over an older figure typed on the loan screen
  await page.evaluate(async () => { const S = SSApp.state(); delete S.booksYear; const m = S.loanready; m.over = Object.assign(m.over || {}, { inv: 30000 }); SSApp.save(true); });
  await go('#/loanpack', 5000);
  ok(/Inventory at cost[^\n]*\s+\$45,000/.test(await page.locator('.lr-pack').innerText()), '5. lender package: $45,000 from Tax year, not an older $30,000');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
