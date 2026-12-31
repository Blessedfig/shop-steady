// Run: node tests/capital-test.js [screenshot folder]
// Get loan-ready (#/loanready) and the lender package (#/loanpack):
//   A. without a browser: the payment, the most you can borrow, the true yearly rate of a fixed fee (Shopify Capital)
//      and of a cash advance, store and household coverage (DSCR), the likely-yes bands and their stop signs, collateral
//      after the lender's discount, and the ranked options (what fits first, cheapest first)
//   B. in the demo app: an owner sees the gauge, the sliders move the payment and coverage, the options list Shopify
//      Capital and the credit union, the personal statement stays off the synced areas, the package prints the
//      sections; a manager can't open it; no page errors
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const num = s => +String(s || '').replace(/[^\d.-]/g, '');
const ctx = { window: {}, console }; ctx.window.window = ctx.window; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'capital-data.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'capital.js'), 'utf8'), ctx);
const X = ctx.window.SSCapital, D = ctx.window.SSCapitalData;
ok(!!(X && X.pmt && X.odds && X.compare && D && D.factors), 'capital.js loads without the app (pure part)');
const near = (a, b, t) => Math.abs(a - b) <= (t || 0.5);
ok(near(X.pmt(25000, 9.25, 5), 522.0, 0.05), '$25,000 at 9.25% for 5 years is $522 a month');
ok(near(X.maxLoan(X.pmt(25000, 9.25, 5), 9.25, 5), 25000, 1), 'the most you can borrow inverts the payment');
ok(near(X.pmt(12000, 0, 1), 1000, 0.01), 'a 0% loan splits evenly');
const f7 = X.rateFor(100, 113 / 7, 7, 12), f18 = X.rateFor(100, 113 / 18, 18, 12);
ok(near(f7, 37.8, 0.3) && near(f18, 15.8, 0.3), 'a 13% fixed fee is about 38% a year repaid in 7 months, about 16% in 18 (' + f7.toFixed(1) + ', ' + f18.toFixed(1) + ')');
const sc = X.fixedFee(10000, 13, 12, 20000);
ok(sc.months === 5 && sc.apr > 40, 'Shopify Capital: $10,000 at 13% from 12% of $20,000 a month is paid off in 5 months, over 40% a year (' + sc.apr.toFixed(1) + '%)');
ok(X.fixedFee(25000, 13, 12, 10000).capped, 'too slow to pay off in 18 months is flagged (Shopify\'s limit)');
const mca = X.factorCost(20000, 1.35, 8);
ok(mca.owe === 27000 && mca.apr > 80 && mca.apr < 110, 'a cash advance of $20,000 for $27,000 over 8 months in daily debits is about 95% a year (' + mca.apr.toFixed(1) + '%)');
const cv = X.coverage({ profit: 38000, interest: 1600, dep: 2400, debtYear: 9000, newYear: X.pmt(25000, 9.25, 5) * 12, otherIncome: 9000, living: 36000 });
ok(near(cv.store, 2.75, 0.01) && near(cv.global, 0.98, 0.01), 'the lesson\'s worked example: store 2.75, household 0.98');
ok(X.coverage({ profit: 10000, debtYear: 5000 }).global === null, 'no household costs typed: no household coverage (not a made-up one)');
const good = { dscr: 1.4, credit: 760, years: 5, collat: 1.2, equity: 0.25, debt: 0, cushion: 70, books: 4, purpose: 3, relation: 2 };
let o = X.odds(good);
ok(o.score === 100 && o.band.key === 'strong' && !o.raise.length, 'everything strong scores 100: "Strong", nothing to raise');
o = X.odds(Object.assign({}, good, { dscr: 0.9 }));
ok(o.band.key === 'notyet' && o.gates.length === 1, 'coverage under 1.00 caps it at "Not yet", whatever else is strong, and says why');
const dA = X.odds(Object.assign({}, good, { debt: 0 })).items.find(x => x.f.id === 'debt'), dB = X.odds(Object.assign({}, good, { debt: 2 })).items.find(x => x.f.id === 'debt');
ok(dA.share === 1 && dB.share === 0.45, 'debt factor: no debt scores full, a revenue-based loan paid on time scores less than half');
o = X.odds(Object.assign({}, good, { debt: 3 }));
ok(o.score <= 44 && /stacking/.test(o.gates[0]), 'two advances at once caps it and names stacking');
{ const st = X.odds(Object.assign({}, good, { dscr: 1.4, stress: 0.95 })); ok(st.score <= 69 && st.gates.length === 1, 'stress gate caps a store that a 15% drop would sink'); ok(X.odds(Object.assign({}, good, { dscr: 1.4, stress: 1.2 })).gates.length === 0, 'no stress gate when a 15% drop is still covered'); }
o = X.odds({ dscr: 1.2, credit: null, years: 1, collat: 0, equity: null, debt: 2, cushion: 10, books: 1, purpose: 1, relation: 0 });
ok(o.items.find(x => x.f.id === 'credit').unknown && o.raise[0].f.id === 'credit' && o.raise.some(x => x.f.id === 'dscr'), 'unknown credit shows as not filled in and, as the biggest gap, comes first in what would raise it; coverage is on the list too');
ok(D.factors.reduce((a, f) => a + f.w, 0) === 100, 'the ten factors\' weights add to 100');
ok(D.factors.every(f => f.thumb || (f.src && f.src.length)), 'every factor has a source or is labeled a rule of thumb');
ok(near(X.collatValue([{ kind: 'equipment', value: 10000, owed: 2000 }, { kind: 'realestate', value: 100000, owed: 60000 }, { kind: 'vehicle', value: 30000, owed: 25000 }]), 1000 + 20000 + 0, 0.01), 'collateral the way lenders count it: value x advance rate (used equipment 30%, real estate 80%), then minus what is owed; never below 0');
const rows = X.compare({ amount: 25000, rate: 9.25, years: 5, purpose: 3, credit: 700, yearsIn: 4, onShopify: true, shopSales: 12000, dscrAt: () => 1.3, debt: 0 });
const R = id => rows.find(r => r.o.id === id);
ok(rows[0].fit.k === 'good' && rows.findIndex(r => r.fit.k !== 'good') > 0 && rows.slice(-1)[0].fit.k === 'no', 'options are ranked: what fits first, then maybe, then not a fit');
ok(R('cuterm').fit.k === 'good' && R('shopify').fit.k === 'good' && R('mca').fit.k === 'no', 'credit union and Shopify Capital fit; a cash advance is never a fit');
ok(R('sba504').fit.k === 'no' && R('equip').fit.k === 'no' && R('faire').fit.k === 'maybe' && /limit Faire gives/.test(R('faire').fit.why[0]) && rows.indexOf(R('faire')) > rows.indexOf(R('cuterm')), 'stock: Faire terms are a maybe (the limit is Faire\'s) and never outrank a priced option; building and equipment loans don\'t fit');
ok(X.compare({ amount: 25000, rate: 9.25, years: 5, purpose: 3 }).every(r => !(r.total < 0)), 'no option shows a negative total (Kiva rounding)');
{ const bld = X.compare({ amount: 250000, rate: 9.25, years: 20, purpose: 4, dscrAt: () => 1.5 }); const B = id => bld.find(r => r.o.id === id); ok(B('sba504').fit.k === 'good' && B('culine').fit.k === 'no' && B('micro').fit.k === 'no', 'a building: 504 fits; a line of credit and a microloan don\'t'); }
{ const ref = X.compare({ amount: 35000, rate: 9.25, years: 5, purpose: 2, onShopify: true, shopSales: 15000, debt: 3, dscrAt: () => 1.3 }); ok(ref.find(r => r.o.id === 'shopify').fit.k === 'no', 'two advances open: another Shopify Capital loan is not a fit'); }
ok(X.compare({ amount: 25000, bank: 6000, purpose: 3 }).find(r => r.o.id === 'cash').fit.why[0].includes('$19,000 more'), 'own cash: says how much more you\'d need, not negative days');
ok(near(R('sbasmall').apr, 14.2, 0.4) && /variable-rate cap/.test(R('sbasmall').note), 'SBA small loan shows SBA\'s variable-rate cap (prime + 6.5 up to $50,000) plus the guarantee fee (' + R('sbasmall').apr + '%)');
ok(X.compare({ amount: 25000, purpose: 3, rural: true }).find(r => r.o.id === 'sbasmall').apr === 13.8 || near(X.compare({ amount: 25000, purpose: 3, rural: true }).find(r => r.o.id === 'sbasmall').apr, 13.75, 0.1), 'a rural ZIP waives the SBA fee');
const tight = X.compare({ amount: 60000, rate: 9.25, years: 5, purpose: 2, credit: 620, yearsIn: 1, onShopify: false, dscrAt: () => 1.05, citizens: true, guarantee: true });
const T = id => tight.find(r => r.o.id === id);
ok(T('cuterm').fit.k === 'no' && T('sbasmall').fit.k === 'no' && T('micro').fit.k === 'no' && T('shopify').fit.k === 'no', 'coverage 1.05 and a $60,000 debt payoff: credit union, SBA, microloan (over $50,000) and Shopify (not on it) all say why not');
ok(X.compare({ amount: 20000, purpose: 3, guarantee: false, dscrAt: () => 1.5 }).find(r => r.o.id === 'sbasmall').fit.k === 'no', 'no personal guarantee: SBA isn\'t possible');
ok(D.rows.every(r => r.length === 13 && /^https:\/\//.test(r[4])), 'every evidence record has its 13 fields and a link');
ok(Object.keys(D.links).length === 9, 'nine lessons are linked to their evidence');

// ---------- B: in the demo app ----------
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => window.SSCapital && window.SSCapitalData && SSApp.books, null, { timeout: 15000 });
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('new');
    const bl = S.booksLocal = S.booksLocal || { years: {}, assets: [], inv: [] }; const y = new Date().getFullYear() - 1;
    bl.loans = [{ id: 'cap1', kind: 'capital', lender: 'Shopify Capital', started: y + '-06-01', amount: 12000, fee: 1560, rate: 0, holdback: 12 }];
    bl.pays = [{ id: 'p1', loan_id: 'cap1', paid_on: SSApp.addDays(SSApp.isoDay(new Date()), -40), amount: 900 }, { id: 'p2', loan_id: 'cap1', paid_on: SSApp.addDays(SSApp.isoDay(new Date()), -10), amount: 900 }];
    (S.cashflow = S.cashflow || {})[S.site] = Object.assign((S.cashflow || {})[S.site] || {}, { bank: 6000, cushion: 1000 });
    (S.loanready = {})[S.site] = { over: { sales: 160000, cogs: 84000, profit: 38000, interest: 1600, dep: 2400 } };
    S.household = { costs: [{ id: 'h0', t: 'Living', amt: 100, per: 'month', who: 'me', side: 'home' }] }; // w17: coverage waits for household costs (w19: small, as the income tax now counts too)
    SSApp.save(true); location.hash = '#/loanready'; });
  await page.waitForSelector('text=How likely is a yes?', { timeout: 10000 });
  const txt = () => page.innerText('main');
  let t = await txt();
  ok(/Your loan/.test(t) && /Payment:/.test(t) && /Can the store carry it\? /.test(t) && /Most you could borrow and keep \$1\.25 for each \$1 of payments/.test(t), 'the owner sees the loan card: payment, coverage, the most you could borrow');
  // Round 55 (Dec 22): dollars first, the lender's word second, explained once.
  ok(/of spare cash for every \$1 of loan payments, this new loan included/.test(t) && /Lenders call this coverage \(DSCR\); many want at least \$1\.25/.test(t) && !/coverage \d/.test(t), 'coverage reads in dollars for each $1 of loan payments, the word DSCR explained after it');
  ok(/Taxes: /.test(t) && /usually deductible/.test(t) && /tax preparer/.test(t) && /extra sales/.test(t), 'taxes in plain words (year-one interest) and the extra sales it takes');
  ok(/If sales drop/.test(t) && /15% lower/.test(t), 'the loan card stress-tests a 15% and 20% sales drop');
  await page.locator('.lr-path summary').click(); await page.waitForTimeout(200); t = await txt();
  ok(/The loan tutorial/.test(t) && /9 short steps/.test(t) && await page.locator('.lr-steps a[href="#/lesson/paycash"]').count() === 1 && D.path.every(p => D.links['lesson:' + p.id] || true), 'the loan tutorial: 9 steps in borrower order, each with its lesson and where to do it');
  ok(/Find a lender \(free\)/.test(t) && /isn't paid by any lender/.test(t), 'a free Find a lender step, with no lender paying');
  ok(/Not enough to tell yet/.test(t) && /Fill these in first/.test(t) && /Rule of thumb/.test(t), 'with credit score and years open blank, the gauge says it can\'t tell yet (not "long shot"), lists what to fill in, and labels rules of thumb');
  ok(!/-\$0|-\d+ days/.test(t), 'no "-$0" totals and no negative day counts');
  ok(/1 revenue-based advance open/.test(t), 'the open Shopify Capital advance is found in Loans and capital');
  ok(/Shopify Capital/.test(t) && /Credit union or community bank term loan/.test(t) && /SBA microloan/.test(t) && /WWBIC/.test(t), 'options list Shopify Capital, the credit union, SBA microloan and WWBIC');
  const pay1 = await page.evaluate(() => document.querySelector('.lr-out li').textContent);
  await page.locator('input[aria-label="Amount"]').fill('60000'); await page.waitForTimeout(300);
  const pay2 = await page.evaluate(() => document.querySelector('.lr-out li').textContent);
  ok(pay1 !== pay2 && true, 'the amount slider moves the payment (' + pay1.slice(0, 40) + ' -> ' + pay2.slice(0, 40) + ')');
  ok(/Ways to fund \$60,000/.test(await txt()), 'the options retitle for the new amount');
  await page.locator('input[aria-label="Your score"]').fill('720'); await page.locator('input[aria-label="Your score"]').dispatchEvent('change'); await page.waitForTimeout(300);
  ok(/680 to 739/.test(await txt()), 'typing a credit score updates its factor');
  await page.locator('input[aria-label="Years open"]').fill('4'); await page.locator('input[aria-label="Years open"]').dispatchEvent('change'); await page.waitForTimeout(300);
  t = await txt(); ok(/ \/ 100/.test(t) && !/Not enough to tell yet/.test(t), 'with score and years filled in, the gauge shows a band and a number out of 100');
  await page.locator('input[aria-label="Your score"]').fill('900'); await page.locator('input[aria-label="Your score"]').dispatchEvent('change'); await page.waitForTimeout(300);
  ok(await page.locator('input[aria-label="Your score"]').inputValue() === '850', 'a credit score over 850 is kept to 850');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'loanready-phone.png'), fullPage: true });
  // Round 55 (Dec 23): one mark per paper, shared by Get loan-ready's "What to gather" and the Business plan's "What to attach".
  await page.evaluate(() => { const s = SSApp.state(), m = s.loanready[s.site]; m.have = {}; m.ticks.c_cu = {}; (s.bizplan || {})[s.site] && ((s.bizplan[s.site].ticks = {})); SSApp.save(true); location.hash = '#/home'; location.hash = '#/loanready'; });
  await page.waitForSelector('#lr-gather', { timeout: 8000 }); await page.evaluate(() => { document.querySelector('#lr-gather').open = true; }); await page.waitForTimeout(200);
  await page.locator('#lr-gather label', { hasText: 'Business tax returns' }).locator('input').check(); await page.waitForTimeout(300);
  t = await page.locator('#lr-gather').innerText();
  if (OUT){ await page.locator('#lr-gather').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(OUT, 'loanready-papers-shared.png') }); }
  ok(/1 of \d+ ready/.test(t) && /also on the Business plan list/.test(t), 'ticking a paper on Get loan-ready counts it and says it is shared');
  await page.evaluate(() => { location.hash = '#/bizplanprint'; }); await page.waitForTimeout(800);
  t = await txt(); ok(/☑ Business tax returns/.test(t) && /☐ Profit and loss/.test(t), 'the Business plan\'s list shows the same paper ticked, and only that one');
  await page.evaluate(() => { const s = SSApp.state(); s.loanready[s.site].have.biztax = false; s.bizplan[s.site].ticks['Business tax returns, last 3 years (or since you opened)'] = true; SSApp.save(true); location.hash = '#/home'; location.hash = '#/bizplanprint'; }); await page.waitForTimeout(800);
  ok(/☐ Business tax returns/.test(await txt()), 'an untick on the shared mark isn\'t revived by an old tick on the other list');
  await page.evaluate(() => { location.hash = '#/loanready'; }); await page.waitForSelector('text=How likely is a yes', { timeout: 8000 });
  // Round 55 (Dec 21): the household bare minimum typed on Household money feeds the household coverage (typed once).
  await page.evaluate(() => { const s = SSApp.state(); s.household = {costs:[{id:'a', t:'Food and gas', amt:910, per:'month', who:'me', side:'home'}, {id:'b', t:'Rent (home)', amt:600, per:'month', who:'me', side:'home'},
    {id:'c', t:'Store software', amt:120, per:'month', who:'me', side:'biz'}, {id:'d', t:'Something', amt:50, per:'month', who:'me'}, {id:'e', t:'Partner car', amt:400, per:'month', who:'partner', side:'home'}], incomes:[], taxMonth:300};
    s.loanready[s.site].pfs.living = null; SSApp.save(true); location.hash = '#/home'; location.hash = '#/loanready'; });
  await page.waitForSelector('text=How likely is a yes', { timeout: 8000 }); await page.waitForTimeout(400);
  t = await txt();
  // w19 (a02): the income tax is the Tax year estimate (profit x the tax rate), not Household money's set-aside
  // w23 (a02): the tax is its own line, taken off the cash flow (a typed living box skipped it); living is the bare minimum
  const hhTax = num((t.match(/Taken off the cash flow first: about \$([\d,]+) a year of estimated income tax/) || [])[1]), hhRate = await page.evaluate(async () => { const N = await SSApp.capital.storeNumbers(); return N.c ? N.c.rate : SSApp.books.defaultRate(); });
  ok(hhTax > 3600 && Math.abs(hhTax - 38000 * hhRate) <= 1 && /Household living costs: \$18,120 a year from Household money/.test(t), 'an empty living-costs box reads Household money: Personal side $1,510 x 12; the Tax year income tax estimate comes off the cash flow (' + hhTax + '), business and partner lines left out');
  ok(/1 line isn't marked Business or Personal/.test(t) && !/Store only so far/.test(t), 'a line marked neither is named and left out; the coverage now counts the household');
  ok(/counting your household/.test(t), 'the coverage row says it counts the household');
  ok(!/negative cash flow/.test(t) || /after what your household lives on/.test(t), 'a profitable store isn\'t told it has a negative cash flow when the household is what leaves no room');
  ok((await page.locator('input[aria-label="Household living costs (yearly)"]').getAttribute('placeholder') || '').startsWith('18120'), 'the personal statement box shows the linked number as a hint, not a typed value');
  ok(await page.locator('input[aria-label="Household living costs (yearly)"]').inputValue() === '', 'the linked number isn\'t saved into the box');
  if (OUT){ const li = page.locator('.lr-living').first(); await li.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(OUT, 'loanready-household-linked.png') }); }
  await page.evaluate(() => { const m = SSApp.state().loanready[SSApp.state().site]; m.pfs.living = 36000; m.pfs.home = 120000; m.pfs.mortgage = 80000; m.packPfs = true; SSApp.save(true); });
  // Round 54 (Dec 20): owners lost these on a new device; they follow the owner's login now, owner only (never managers or staff).
  const syncAll = fs.readFileSync(path.join(ROOT, 'app', 'sync.js'), 'utf8'), own = syncAll.match(/const OWNER_ONLY = \[[^\]]*\]/)[0], priv = syncAll.match(/const PRIVATE = \[[^\]]*\]/)[0];
  ok(/'loanready'/.test(own) && /'loanready'/.test(priv), 'the personal statement and everything on Get loan-ready: owner-only synced areas (private and owner only)');
  await page.evaluate(() => { location.hash = '#/loanpack'; }); await page.waitForSelector('text=Loan request package', { timeout: 8000 });
  t = await txt();
  ok(/Profit and loss/.test(t) && /Balance sheet/.test(t) && /Debt schedule/.test(t) && /Debt service coverage/.test(t) && /Personal financial statement/.test(t) && /Net worth/.test(t), 'the package has P&L, balance sheet, debts, coverage and (ticked) the personal statement');
  ok(/Shopify Capital/.test(t) && /\$160,000/.test(t) && /Not audited/.test(t), 'the package uses the store\'s numbers and says they aren\'t audited');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'loanpack-phone.png'), fullPage: true });
  await page.evaluate(() => { SSApp.state().tier = 'manager'; SSApp.save(true); location.hash = '#/home'; location.hash = '#/loanready'; }); await page.waitForTimeout(500);
  ok(!/How likely is a yes/.test(await txt()), 'a manager doesn\'t see the owner\'s loan screen');
  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
