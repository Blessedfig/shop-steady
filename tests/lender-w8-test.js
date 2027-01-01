// Run: node tests/lender-w8-test.js [screenshot folder]
// Wave 8 lender package and month table (Dec 24 playtest zv320, council r125 group H), demo app on Dec 24, no Shopify:
//   1. No "-$0"; the loan request is never filled for the owner: blanks say "not set yet"
//   2. Before printing, a list of what is missing (loan, rent, payroll, your details); coverage built on missing
//      costs says "can't tell"; pay comes from the team list and Schedule when the books have none
//   3. The owner picks the year (last full year first); a part year says it is scaled to 12 months
//   4. Month table: Other costs and Loan payments say where they come from
//   5. Month table: a box typed just before closing is saved even when the owner's level arrives late, and says Saved
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-24T15:00:00'));
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  const boot = async () => {
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital, null, { timeout: 20000 });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await boot();
  const txt = () => page.locator('main').innerText();
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 1500); };
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, SSApp.state().site); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  const clean = "Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.begInv; delete Y.endInv;";
  // A store with no rent, no wages and no loan typed: 2025 full, 2026 seven months
  await page.evaluate(() => { const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.exp = (S.exp || []).filter(x => !/^202[56]/.test(String(x.date)));
    S.shifts = S.shifts || {}; S.shifts.team = S.shifts.team || {}; S.shifts.team[S.site] = []; S.shifts.sched = S.shifts.sched || {}; S.shifts.sched[S.site] = [];
    S.loanready = {}; S.booksSite = S.site; SSApp.save(true); });
  await setYear(2025, clean + "Y.salesTypedBy = { [site]: Object.fromEntries(['01','02','03','04','05','06','07','08','09','10','11','12'].map(m => ['2025-' + m, 10000])) }; Y.stockTypedBy = { [site]: Object.fromEntries(['01','02','03','04','05','06','07','08','09','10','11','12'].map(m => ['2025-' + m, 6000])) };");
  await setYear(2026, clean + "Y.salesTypedBy = { [site]: Object.fromEntries(['01','02','03','04','05','06','07'].map(m => ['2026-' + m, 12000])) };");
  const loans = await page.evaluate(async () => { const L = await SSApp.books.DB.loans(); return L.loans.filter(l => l.kind !== 'owner' && !l.closed_on).length; });

  // ---------- 1. no loan typed: nothing made up ----------
  await go('#/loanpack', 2800);
  let pk = await page.locator('.lr-pack').innerText();
  ok(!/\$25,000/.test(pk) && /Amount\s+not set yet/.test(pk) && /Term asked\s+not set yet/.test(pk) && /For\s+not set yet/.test(pk) && /Payment\s+not set yet/.test(pk), 'request: amount, use, term and payment say "not set yet"');
  ok(!/-\$0\b/.test(await txt()), 'no "-$0" anywhere');
  // ---------- 3. year: last full year first, then a part year scaled ----------
  const sel = page.locator('select[aria-label="Year the numbers come from"]');
  ok(await sel.count() === 1 && await sel.inputValue() === '2025', 'a year picker, on 2025 (the last full year)');
  ok(/Tax year 2025\b/.test(pk) && !/scaled/.test(pk), 'the package says Tax year 2025, not scaled');
  // ---------- 2. what is missing ----------
  let ms = await page.locator('.lr-missing').innerText().catch(() => '');
  ok(/Before you print, these are missing|Also missing/.test(ms) && /The loan: amount, what it's for, how many years, yearly rate not set yet/.test(ms), 'missing list: the loan (' + ms.split('\n').slice(0, 2).join(' / ') + ')');
  ok(/Rent: none in the books for 2025/.test(ms) && /Payroll: none in the books for 2025 and nobody on the team list/.test(ms), 'missing list: rent and payroll');
  ok(await page.locator('.lr-missing a[href="#/bizinfo"]').count() === (/Your details:/.test(ms) ? 1 : 0), 'missing owner details link to Business details');
  ok(/Coverage\s+can't tell: rent and payroll missing/.test(pk), 'coverage: "can\'t tell: rent and payroll missing"');
  ok(await page.locator('.lr-missing').evaluate(e => !!e.closest('.noprint')), 'the list is left out of the printout');
  if (OUT) await page.locator('.lr-missing').screenshot({ path: path.join(OUT, 'lender-w8-missing.png') });
  await page.locator('.lr-missing label:has-text("I pay no rent") input').check(); await page.waitForTimeout(400);
  ms = await page.locator('.lr-missing').innerText();
  pk = await page.locator('.lr-pack').innerText();
  ok(!/Rent: none/.test(ms) && /Coverage\s+can't tell: payroll missing/.test(pk), '"I pay no rent" takes rent off the list (' + ms.replace(/\n/g, ' / ') + ' || ' + (pk.match(/Coverage[^\n]*/) || [''])[0] + ')');
  // pay from the team list and Schedule: one person at $15, 8 hours a day for 5 days next week
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.team[S.site] = [{ n: 'Test clerk', id: 'w8x', tier: 'staff' }];
    S.pay = S.pay || {}; S.pay.people = S.pay.people || {}; S.pay.people.w8x = { rate: 15 };
    S.shifts.sched[S.site] = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'].map((d, i) => ({ id: 'w8s' + i, date: d, start: '09:00', end: '17:00', who: 'Test clerk' })); SSApp.save(true); });
  await go('#/loanpack', 2800);
  pk = await page.locator('.lr-pack').innerText(); ms = await page.locator('.lr-missing').innerText();
  ok(/Wages \(estimate from the team list and Schedule\)\s+\$31,200/.test(pk), 'P&L: wages from the team list, $15 x 40 h x 52 = $31,200 (' + pk.slice(pk.indexOf('3. Profit'), pk.indexOf('4. Balance')).replace(/\n/g, ' / ') + ')');
  ok(/Pay: none in the books for 2025, so the team list and Schedule are used: about \$31,200 a year/.test(ms), 'missing list says the pay is an estimate');
  ok(loans > 0 || /Coverage\s+can't tell: loan amount not set yet/.test(pk), 'costs in, no loan: coverage "can\'t tell: loan amount not set yet"');
  // the owner sets the loan on Get loan-ready: now it is in the package
  await page.evaluate(() => { const S = SSApp.state(), m = S.loanready[S.site]; Object.assign(m, { amount: 20000, rate: 9, years: 4, purpose: 5, set: { amount: true, rate: true, years: true, purpose: true } }); m.pfs = Object.assign({}, m.pfs, { living: 20000 }); SSApp.save(true); }); // w17: coverage waits for household costs
  await go('#/loanpack', 2800);
  pk = await page.locator('.lr-pack').innerText();
  ok(/Amount\s+\$20,000/.test(pk) && /Term asked\s+4 years/.test(pk) && /Equipment or fixtures/.test(pk) && /Coverage[^\n]*\d\.\d\dx/.test(pk), 'a loan the owner set shows, with a coverage figure');
  // the year: pick 2026 (7 months) and it says scaled
  await page.locator('select[aria-label="Year the numbers come from"]').selectOption('2026'); await page.waitForTimeout(2800);
  pk = await page.locator('.lr-pack').innerText();
  ok(/Tax year 2026 so far, scaled to 12 months \(7 months in\)/.test(pk) && /Not a full year, so it is scaled to 12 months/.test(await txt()), 'picking 2026 says it is scaled to 12 months');
  ok(/Sales\s+\$144,000/.test(pk), '2026 sales scaled: 7 x $12,000 x 12/7 = $144,000');
  await go('#/loanready', 2500);
  ok(await page.locator('select[aria-label="Year the numbers come from"]').inputValue() === '2026', 'Get loan-ready uses the same year');
  // the starting slider values alone are not a request (older copies kept them)
  await page.evaluate(() => { const S = SSApp.state(); S.loanready[S.site] = { amount: 25000, rate: 99, years: 5, purpose: 3 }; SSApp.save(true); });
  const ak = await page.evaluate(() => { const r = SSApp.capital.asked(SSApp.state().loanready[SSApp.state().site]); return [r.amount, r.years, r.purpose, r.rate]; });
  ok(ak[0] == null && ak[1] == null && ak[2] == null && ak[3] === 99, 'asked(): start values are blank, a moved value counts (' + ak.join(',') + ')');

  // ---------- 4. month table: where Other costs and Loan payments come from ----------
  await go('#/books', 2500);
  // wave 9 (zv328 #2): rent, payroll and other bills are typed here now; loan payments still come from Loans and capital
  ok(/Loan payments are not typed here/.test(await page.locator('#salesbymonth').textContent()) /* fixw33: under "Why? ›" */, 'month table says loan payments are not typed here');
  ok(await page.locator('#salesbymonth .monthwhere a[href="#/expenses"]').count() === 1 && await page.locator('#salesbymonth tbody tr').first().locator('a[href="#/loans"]').count() === 1, 'it links to Expenses and Loans and capital');

  // ---------- 5. a box typed just before closing, with the owner's level late ----------
  await page.evaluate(async () => { const Y = await SSApp.books.DB.year(2026); delete Y.salesTypedBy[SSApp.state().site]['2026-08']; await SSApp.books.DB.saveYear(2026, Y); });
  await page.evaluate(() => { const S = SSApp.state(), id = '2026' + S.site + '2026-08';
    localStorage.setItem('ssMonthPending', JSON.stringify({ [id]: { y: 2026, site: S.site, k: '2026-08', v: '13000' } }));
    S.tier = 'staff'; S.booksSite = S.site; SSApp.save(true); });
  await page.reload(); await boot(); await page.waitForTimeout(1200);
  let Y = await page.evaluate(async () => (await SSApp.books.DB.year(2026)).salesTypedBy[SSApp.state().site]);
  ok(Y['2026-08'] == null, 'not owner yet: nothing saved yet');
  await page.evaluate(() => { SSApp.state().tier = 'owner'; SSApp.save(true); location.hash = '#/books'; });
  await page.waitForTimeout(2500);
  Y = await page.evaluate(async () => (await SSApp.books.DB.year(2026)).salesTypedBy[SSApp.state().site]);
  ok(Y['2026-08'] === 13000, 'once the owner level arrives, the box is saved (' + JSON.stringify(Y) + ')');
  ok(await page.evaluate(() => localStorage.getItem('ssMonthPending')) === '{}', 'nothing left waiting');
  const aug = page.locator('input[aria-label="Sales typed for Aug"]');
  ok(await aug.inputValue() === '13000' && /^(✓ )?Saved$/.test(await aug.evaluate(e => e.nextElementSibling.textContent)), 'the box shows 13000 and "✓ Saved" (' + (await aug.inputValue()) + ' · ' + (await aug.evaluate(e => e.nextElementSibling.textContent)) + ')');
  if (OUT) await page.locator('#salesbymonth').screenshot({ path: path.join(OUT, 'lender-w8-months.png') });

  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
