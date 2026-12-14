// Run: node tests/lender-test.js [screenshot folder]
// Lender-style money tools (app/lender.js, app/lender-data.js), from Dan's feedback (Dec 14 2026):
//   A. without a browser: time in business, the spread (groups, subtotals, ratios, tie-outs), the Risk check (time in
//      business first, cushion, cash-flow share, confidence), what each Ripple decision costs, the growth checkmarks,
//      and the AI sign-off ladder (plain rules: sign-off first, auto only when ready and under the limit, the hard cap
//      is an exception, a change after auto drops back)
//   B. in the demo app: the owner sees the spread with ratios and a sample return read line by line; the growth
//      checkmarks; What AI decides with its policy; Connect your AI auto-approves inside the policy and asks a reason
//      outside it; the Risk check shows on a money decision; a manager can't open them; no page errors
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = { window: {}, console }; ctx.window.window = ctx.window; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'lender-data.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'lender.js'), 'utf8'), ctx);
const X = ctx.window.SSLender, D = ctx.window.SSLenderData;
ok(!!(X && X.spreadCol && X.riskCheck && X.check && D && D.ratios), 'lender.js loads without the app (pure part)');
const near = (a, b, t) => Math.abs(a - b) <= (t || 0.01);

// time in business
ok(X.monthsOpen(2022, 6, new Date('2026-12-14T12:00:00')) === 54, 'opened June 2022: 54 months open in December 2026');
ok(X.monthsOpen(null, 1) === null, 'no start year: unknown, not zero');
ok(X.dateAt(2025, 6, 24) === '2027-06-01', 'two years from June 2025 is June 2027');

// the spread
const g = X.groupLines({ 26: 21000, '20b': 14400, 25: 2000, 8: 3100, 15: 2300, 22: 3400, 13: 2400, '16b': 1600 });
ok(g.payroll === 21000 && g.occupancy === 16400 && g.selling === 3100 && g.admin === 2300 && g.operating === 3400 && g.dep === 2400 && g.interest === 1600, 'Schedule C lines land in the analyst\'s groups');
const col = { sales: 160000, cogs: 84000, payroll: 21000, occupancy: 16400, selling: 3100, admin: 4800, operating: 5200, dep: 2400, interest: 1600, oneTime: 1000, personal: 0, debtYear: 12000, prevSales: 150000,
  bal: { cash: 9000, recv: 0, inv: 60000, otherCA: 0, equip: 8000, otherA: 0, cards: 6000, payables: 2000, curDebt: 9000, ltDebt: 21000, equityTyped: 39000 }, returnNet: 21500 };
const sp = X.spreadCol(col);
ok(sp.v.gp === 76000 && sp.v.opex === 50500 && sp.v.ebitda === 25500 && sp.v.net === 21500 && sp.v.adjEbitda === 26500, 'gross profit, operating expenses, EBITDA, net and adjusted EBITDA add up');
ok(near(sp.R.dscr, 26500 / 12000) && near(sp.R.gm, 0.475) && near(sp.R.growth, 160000 / 150000 - 1), 'DSCR, gross margin and growth');
ok(sp.v.ca === 69000 && sp.v.assets === 77000 && sp.v.cl === 17000 && sp.v.liab === 38000 && sp.v.equity === 39000, 'the balance sheet adds up');
ok(near(sp.R.cur, 69000 / 17000) && near(sp.R.quick, 9000 / 17000) && sp.R.wc === 52000 && near(sp.R.lev, 36000 / 26500), 'current and quick ratios, working capital, leverage');
ok(sp.ties.length === 2 && sp.ties.every(t => t.ok === true), 'it balances and matches the tax return');
const off = X.spreadCol(Object.assign({}, col, { returnNet: 26000, bal: Object.assign({}, col.bal, { equityTyped: 30000 }) }));
ok(off.ties.filter(t => t.ok === false).length === 2 && /Doesn't balance by \$9,000/.test(off.ties[0].t) && /\$4,500 lower/.test(off.ties[1].t), 'a gap from the return and a balance sheet that doesn\'t balance are both flagged with the amount');
ok(X.spreadCol({ sales: null }).v.net === null, 'no sales: nothing made up');
ok(X.grade('dscr', 1.3) === 'good' && X.grade('dscr', 1.15) === 'ok' && X.grade('dscr', 0.9) === 'bad' && X.grade('lev', 2) === 'good' && X.grade('lev', 5) === 'bad', 'ratio levels: higher-is-better and lower-is-better');
ok(D.ratios.every(r => r.thumb || D.sources[r.src]), 'every ratio level has a source or says rule of thumb');
ok(near(X.swing([100, 100, 100, 100, 100, 100]), 0) && X.swing([1, 2]) === null, 'sales swing: steady is 0, too few months is unknown');

// the Risk check
const store = { months: 60, bookMonths: 36, cash: 30000, costsMonth: 10000, cfMonth: 2500, swing: 0.1, dscr: 2 };
let rc = X.riskCheck(store, { cashNow: 2000 });
ok(rc.band === 'low' && rc.confidence === 'high' && rc.factors[0].id === 'age', 'a small order at an established store: low risk, sure, time in business first');
rc = X.riskCheck(Object.assign({}, store, { months: 6, bookMonths: 6 }), { cashNow: 2000 });
ok(rc.factors.find(f => f.id === 'age').pts === 20 && rc.confidence === 'low' && /1 in 5/.test(rc.factors[0].why), 'open six months: time in business adds risk and confidence is low');
rc = X.riskCheck(store, { cashNow: 25000 });
ok(rc.band !== 'low' && rc.factors.find(f => f.id === 'cushion').days < 27 && rc.lower.length, 'spending most of the cash: the cushion factor rises and it says what would lower it');
rc = X.riskCheck(store, { monthly: 2000 });
ok(rc.factors.find(f => f.id === 'burden').pts === 25, 'a hire that takes most of a month\'s cash flow is the biggest factor');
rc = X.riskCheck({ months: null, cash: null }, { cashNow: 100 });
ok(rc.missing.length === 2 && rc.confidence === 'low', 'missing start date and cash: says what\'s missing, low confidence');
ok(!JSON.stringify(D.risk).match(/gender|race|personality/i) && D.never.some(t => /traits/.test(t)), 'the Risk check reads the business only; traits are on the never list');
ok(X.exposure('order', {}, { out: 234 }).cashNow === 234 && near(X.exposure('hire', {}, { y: { total: 14867 } }).monthly, 1238.92) && X.exposure('price', {}, {}) === null, 'what each Ripple decision costs (order: cash now; hire: monthly; a price change: none)');

// growth checkmarks
const gm = X.milestones({ amount: 100000, by: '2028-12-01', years: 10, rate: 10, today: new Date('2026-12-14T12:00:00'), started: { year: 2025, month: 6 }, filedYears: 1, cf: 20000, debtYear: 6000, sales: 160000,
  costsMonth: 11000, cash: 30000, debt: 20000, ebitda: 20000, growth: 0.1, ticks: { current: true, statements: true, nsf: true }, evidence: { salesMonths: 18, handoff90: 25, knowhow: 12 } });
const M = id => gm.list.find(x => x.id === id);
ok(gm.tier.max === 350000 && /50,000 to/.test(gm.tier.t), '$100,000 is the SBA small-loan size');
ok(!M('age').done && M('age').at === '2027-06-01' && M('age').onTrack, 'opened June 2025: two years on June 1, 2027, before the target date');
ok(!M('returns').done && M('returns').at === '2027-04-15', 'one return filed: the second comes April 15');
ok(!M('cover').done && M('cover').at && /more cash flow a month/.test(M('cover').how), 'cash flow short of 1.25 at the new payment: the gap a month and the date growth would close it');
ok(M('cushion').done && M('records').done && M('runs').done && !M('lev').done, 'cushion, records and staff proof done; leverage with the loan is over 3');
ok(gm.list.every(x => x.ev.length), 'every checkmark names its proof');

// the AI ladder: plain rules
const L = { policy: {}, hist: {}, log: [] };
let c = X.check(L, 'aidraft_expense', { amount: 30 });
ok(!c.auto && /sign off/.test(c.why), 'every kind starts at "AI decides, you sign off"');
L.policy.aidraft_expense = { mode: 'auto' };
ok(!X.check(L, 'aidraft_expense', { amount: 30 }).auto && /more sign-offs/.test(X.check(L, 'aidraft_expense', { amount: 30 }).why), 'auto chosen but not earned yet: still waits, and says how many sign-offs are left');
for (let i = 0; i < 25; i++) X.record(L, 'aidraft_expense', { agreed: true, what: 'e' + i });
ok(X.ready(L, 'aidraft_expense').ok && X.check(L, 'aidraft_expense', { amount: 30 }).auto, '25 agreed sign-offs: ready, and a $30 expense is approved automatically');
ok(!X.check(L, 'aidraft_expense', { amount: 80 }).auto && /auto limit/.test(X.check(L, 'aidraft_expense', { amount: 80 }).why), 'over the $50 auto limit: waits for a sign-off');
ok(X.check(L, 'aidraft_expense', { amount: 900 }).outside, 'over the $500 hard cap: outside the policy (an exception)');
X.record(L, 'aidraft_expense', { auto: true, what: 'auto one' });
X.record(L, 'aidraft_expense', { agreed: false, undone: true, what: 'changed after auto' });
ok(L.policy.aidraft_expense.mode === 'signoff' && L.log[0].res === 'demoted', 'a call changed after it went automatic drops the kind back to sign-off, logged');
for (let i = 0; i < 5; i++) X.record(L, 'aidraft_note', { agreed: i > 1 });
L.policy.aidraft_note = { mode: 'auto', need: 5 };
ok(!X.ready(L, 'aidraft_note').ok && /agreed with 60%/.test(X.ready(L, 'aidraft_note').why), 'too many changes (60% agreed): not ready for auto');
ok(!X.check({ policy: { spread_line: { mode: 'auto' } }, hist: {} }, 'spread_line', { amount: 1 }).auto, 'numbers read from tax returns never go automatic');
ok(X.policyText(L).length === D.kinds.length && X.policyText(L).every(t => /\.$/.test(t)), 'the written policy has a plain sentence for every kind');


// pay off, consolidate or wait
ok(X.payoff(1000, 0, 100).months === 10 && X.payoff(1000, 24, 10).months === null, 'payoff: 0% splits evenly; a payment under the interest never pays off');
const dp = X.debtPlan([{ id: 'c', name: 'Card', kind: 'card', owed: 6000, apr: 24, pay: 200 }, { id: 'l', name: 'Bank loan', kind: 'loan', owed: 15000, apr: 11, pay: 400 }, { id: 's', name: 'Shopify Capital', kind: 'capital', owed: 8000, apr: 0, pay: 900 }],
  { cash: 30000, costsMonth: 9000, newRate: 9, newYears: 5, newFeePct: 1, accountSeparate: false });
ok(dp.order[0].d.id === 'c' && dp.order[dp.order.length - 1].d.id === 's', 'pay order: the 24% card first, the fixed-fee advance last (paying it early saves nothing)');
ok(dp.verdict === 'consolidate' && /saves about/.test(dp.why) && dp.poolOwed === 21000, 'one 9% loan for the card and bank loan (not the advance) saves interest: consolidate');
ok(['cardcash', 'capearly', 'order', 'separate'].every(id => dp.fixes.some(f => f.id === id)), 'easy fixes from the numbers: pay the card from spare cash, the advance\'s fee is fixed, highest rate first, pay from the store\'s account');
ok(X.debtPlan([{ id: 's', name: 'Shopify Capital', kind: 'capital', owed: 8000, pay: 900 }], { newRate: 9 }).verdict === 'wait', 'only a fixed-fee advance: wait, a new loan would only add interest');
ok(X.debtPlan([{ id: 'l', name: 'Loan', kind: 'loan', owed: 1500, apr: 10, pay: 400 }], { newRate: 7 }).verdict === 'wait', 'paid off within months: wait');
ok(X.debtPlan([{ id: 'l', name: 'Loan', kind: 'loan', owed: 20000, apr: 9, pay: 600 }], { newRate: 9, newYears: 10 }).verdict === 'maybe', 'same rate, longer term: lower payment but more interest, only if you need the room');
ok(X.debtPlan([], {}).verdict === 'none', 'no debt: says so');
{ const u = X.debtPlan([{ id: 'c', name: 'Card', kind: 'card', owed: 4200, apr: 26, pay: 84 }, { id: 'f', name: 'Faire', kind: 'terms', owed: 1800, pay: 900 }], { newRate: 9 }); ok(u.verdict === 'pay' && /doesn't cover its interest/.test(u.why) && u.fixes[0].id === 'under', 'a card minimum under its interest: says the balance grows, before anything else'); }

// ---------- B: in the demo app ----------
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c2.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c2.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => window.SSLender && SSApp.lender && SSApp.capital && SSApp.books, null, { timeout: 15000 });
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('new');
    (S.cashflow = S.cashflow || {})[S.site] = Object.assign((S.cashflow || {})[S.site] || {}, { bank: 9000, cushion: 1000 });
    (S.loanready = S.loanready || {})[S.site] = { over: { sales: 160000, cogs: 84000, profit: 21500, interest: 1600, dep: 2400 } };
    SSApp.save(true); });
  await page.evaluate(async () => { await SSApp.facts.set('business.year_started', 2022, { source: 'typed' }); location.hash = '#/spread'; });
  await page.waitForSelector('text=Time in business', { timeout: 10000 });
  let t = await page.innerText('main');
  ok(/Your books, like a lender/.test(t) && /Open \d+ years/.test(t), 'the spread screen opens with time in business from the store\'s start year');
  ok(/Equal Credit Opportunity Act/.test(t) && /personality/.test(t), 'it says plainly what the score leaves out and why');
  await page.locator('button:has-text("Try a sample return")').click(); await page.waitForTimeout(300);
  t = await page.innerText('main');
  ok(/Gross receipts or sales 158,400/.test(t) && /Save the checked lines/.test(t), 'a sample return is read line by line, each with the printed words it came from');
  const n0 = await page.evaluate(() => (SSApp.state().ailadder || { hist: {} }).hist.spread_line ? SSApp.state().ailadder.hist.spread_line.length : 0);
  await page.locator('input[aria-label="Sales (net of returns) amount"]').fill('158500');
  await page.locator('button:has-text("Save the checked lines")').click(); await page.waitForTimeout(500);
  t = await page.innerText('main');
  ok(/10 lines saved/.test(t) && /The spread/.test(t) && /Debt service coverage|Gross margin/.test(t), 'the checked lines save and the spread shows the ratios');
  const L2 = await page.evaluate(() => SSApp.state().ailadder.hist.spread_line);
  ok(L2.length - n0 === 10 && L2.filter(x => !x.agreed).length === 1, 'every line checked counts as a sign-off; the one changed counts as a disagreement');
  ok(/tax return/.test(t), 'the tie-out compares the books with the return');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'spread-phone.png'), fullPage: true });

  await page.evaluate(() => { location.hash = '#/growloan'; }); await page.waitForSelector('text=checkmarks for', { timeout: 10000 });
  t = await page.innerText('main');
  ok(/Two years open/.test(t) && /tax returns filed/.test(t) && /covers the new payment/.test(t) && /runs well without you/.test(t), 'the growth checkmarks list time open, returns, coverage and proof the store runs without you');
  ok(/SBA 7\(a\) small loan/.test(t), 'the loan size names what usually fits');
  await page.locator('input[aria-label="Loan amount"]').fill('25000'); await page.locator('input[aria-label="Loan amount"]').dispatchEvent('change'); await page.waitForTimeout(300);
  ok(/Up to \$50,000/.test(await page.innerText('main')), 'a smaller amount moves it to the smaller loan tier');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'growloan-phone.png'), fullPage: true });

  await page.evaluate(() => { location.hash = '#/aidecide'; }); await page.waitForSelector('text=Your policy', { timeout: 10000 });
  t = await page.innerText('main');
  ok(/never by AI/.test(t) && /Never automatic/.test(t) && /Expenses your AI logs: ai decides, you sign off/i.test(t), 'What AI decides shows the written policy, plain rules, and the never list');
  ok(await page.locator('#ai-aidraft_expense option[value="auto"]').isDisabled(), 'auto can\'t be picked before a kind has earned it');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'aidecide-phone.png'), fullPage: true });

  // Connect your AI: with expenses earned and on auto, the $42.50 sample is approved by itself; a note still waits
  await page.evaluate(() => { const L = SSApp.state().ailadder; for (let i = 0; i < 25; i++) (L.hist.aidraft_expense = L.hist.aidraft_expense || []).push({ at: new Date().toISOString(), agreed: true });
    L.policy.aidraft_expense = { mode: 'auto', limit: 50, cap: 500 }; L.policy.aidraft_order = { cap: 1 }; SSApp.save(true); location.hash = '#/connectai'; });
  await page.waitForSelector('text=Waiting for you', { timeout: 10000 }); await page.waitForTimeout(500);
  t = await page.innerText('main');
  ok(/Approved automatically under your policy/.test(t) && /\$42\.50 Supplies/.test(t), 'inside the policy, the expense is approved automatically and said so');
  ok(/AI decides, you sign off/.test(t), 'the note still waits for a sign-off, and says why');
  const exp = await page.evaluate(() => (SSApp.state().exp || []).some(e => e.src === 'ai' && +e.amt === 42.5));
  ok(exp, 'the approved expense is in Expenses');
  ok(await page.locator('input[aria-label="Why accept it anyway"]').count() === 1, 'an order line over a hard cap asks why before it can be accepted');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'connectai-policy-phone.png'), fullPage: true });

  // Risk check on a money decision
  await page.evaluate(() => { location.hash = '#/ripple/order'; }); await page.waitForSelector('text=Risk check for your store', { timeout: 10000 });
  t = await page.innerText('main');
  ok(/Time in business/.test(t) && /Cash cushion after/.test(t) && /never a person's traits/.test(t), 'the order decision shows the Risk check with time in business and the cushion');
  if (OUT) await page.locator('.lr-risk').first().screenshot({ path: path.join(OUT, 'risk-order-phone.png') });


  // Pay off, consolidate or wait
  await page.evaluate(() => { const S = SSApp.state(), c = S.cashflow[S.site]; c.accounts = [{ id: 'k1', name: 'Amazon business card', kind: 'card', balance: 4200, apr: 26 }, { id: 'k2', name: 'Faire', kind: 'credit', balance: 1800 }]; SSApp.save(true); location.hash = '#/debtplan'; });
  await page.waitForSelector('text=What to do', { timeout: 10000 });
  t = await page.innerText('main');
  ok(/The order to pay it/.test(t) && /Amazon business card/.test(t) && /costs 26% a year/.test(t) && /vendor terms: no interest/.test(t), 'Pay off, consolidate or wait lists the card at its rate and Faire terms');
  ok(/One new loan instead\?/.test(t) && /Easy fixes/.test(t) && /Savings-secured loan/.test(t), 'it compares one new loan, lists easy fixes and explains the kinds of loans');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'debtplan-phone.png'), fullPage: true });

  await page.evaluate(() => { SSApp.state().tier = 'manager'; SSApp.save(true); location.hash = '#/home'; location.hash = '#/spread'; }); await page.waitForTimeout(500);
  ok(!/The spread/.test(await page.innerText('main')), 'a manager doesn\'t see the owner\'s spread');
  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0); }
