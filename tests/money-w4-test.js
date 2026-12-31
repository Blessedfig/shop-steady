// Run: node tests/money-w4-test.js [screenshot folder]
// Wave 4 (Dec 24 playtests zv279, zv280, zv283, zv285; council r122 items 3, 7, 8, 9, 17), demo app on Dec 24, no Shopify:
//   3. Square paste: "Net Sales" wins, refunds are never taken off a total that already has them out, and the
//      preview shows once however many input events a paste fires
//   7. Money: one "spent" figure (expenses + staff pay) in the headline and the card, labels before numbers,
//      "Short" shows the amount
//   8. Get loan-ready and the lender package lead with the same coverage figure
//   9. Tax year: no Shopify wording with no Shopify, typed sales tax shown, one tax rate (Tax year = Hire someone)
//   17. "I paid this" logs the expense too (ticked), unticked when a matching expense is already in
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
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital, null, { timeout: 20000 });
  const txt = () => page.locator('main').innerText();
  const go = async (hash, tier) => { await page.evaluate(([hs, tr]) => { const S = SSApp.state(); S.tier = tr || 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, [hash, tier]); await page.waitForTimeout(1000); };
  const num = s => +String(s || '').replace(/[^\d.-]/g, '');
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none' }); // no Shopify: only typed sales
    S.cashflow = S.cashflow || {}; S.cashflow[S.site] = Object.assign({}, S.cashflow[S.site], { days: {} });
    SSApp.save(true); });

  // ---------- 3. Square paste ----------
  const sq = 'Date,Gross Sales,Refunds,Net Sales,Tax,Total Collected\n12/17/2026,1200.00,0.00,1200.00,66.00,1266.00\n12/18/2026,1344.00,4.50,1339.50,73.67,1413.17';
  const p1 = await page.evaluate(t => SSApp.daySales.parse(t), sq);
  const net1 = await page.evaluate(d => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, SSApp.daySales.net(v)])), p1.days);
  ok(net1['2026-12-18'] === 1339.5 && net1['2026-12-17'] === 1200, 'Net Sales column wins: Dec 18 is $1,339.50, refunds not taken off twice (' + JSON.stringify(net1) + ')');
  const tc = 'Date,Refunds,Tax,Total Collected\n2026-12-18,4.50,73.67,1413.17';
  const p2 = await page.evaluate(t => SSApp.daySales.parse(t), tc);
  const n2 = await page.evaluate(v => SSApp.daySales.net(v), p2.days['2026-12-18']);
  ok(n2 === 1339.5 && /refunds are already out/.test(p2.used), '"Total Collected" alone: refunds are not taken off again (' + n2 + ')');
  const pl = await page.evaluate(t => SSApp.daySales.parse(t), 'Date,Total,Refunds\n2026-12-18,100,10');
  ok(await page.evaluate(v => SSApp.daySales.net(v), pl.days['2026-12-18']) === 90, 'a plain "Total" column still has refunds taken off ($90)');
  await go('#/sales/import'); await page.waitForTimeout(500);
  await page.evaluate(t => { const ta = document.querySelector('textarea[aria-label="Paste the days here"]'); ta.value = t; for (let i = 0; i < 15; i++) ta.dispatchEvent(new Event('input', { bubbles: true })); }, sq);
  await page.waitForTimeout(1200);
  const pv = await page.evaluate(() => ({ msg: document.querySelectorAll('.importpv p.msg').length, btn: document.querySelectorAll('.importpv button').length, t: document.querySelector('.importpv').innerText }));
  ok(pv.msg === 1 && pv.btn === 1, 'one preview line and one Save button after 15 input events (' + pv.msg + ', ' + pv.btn + ')');
  ok(/\$2,539\.50 for the books/.test(pv.t) && /Matches Square's Net Sales: \$2,539\.50/.test(pv.t), 'the preview says it matches Square\'s Net Sales');
  if (OUT) await page.locator('#salesimport').screenshot({ path: path.join(OUT, 'w4-import.png') });

  // ---------- 7. Money: one spent figure ----------
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow[S.site].days = {};
    const x = S.shifts, team = x.team[S.site], p = team.find(q => q.tier !== 'owner'); p.rate = 15;
    x.punches = x.punches || {}; x.punches[S.site] = [{ id: 'w4p', pid: p.id, who: p.n, in: '2026-12-14T09:00:00', out: '2026-12-14T17:00:00' }];
    S.exp = (S.exp || []).filter(e => !String(e.date).startsWith('2026-12') || e.site !== S.site);
    S.exp.push({ id: 'w4e1', site: S.site, date: '2026-12-05', cat: 'Supplies', amt: 832.5, status: 'ok' }); SSApp.save(true); });
  await go('#/money'); await page.waitForTimeout(1200);
  const mm = await page.evaluate(async () => { const m = await SSApp.daySales.thisMonth(); const c = document.querySelector('main .thismonth');
    const st = [...c.querySelectorAll('.stat')].map(s => ({ first: s.firstElementChild.tagName, label: s.querySelector('span').textContent, val: s.querySelector('b').textContent }));
    return { m, st, card: c.innerText, head: document.querySelector('main .head').innerText }; });
  const spentAll = Math.round(mm.m.spent + mm.m.pay);
  ok(mm.m.pay > 0, 'there is pay from the time clock this month (' + mm.m.pay + ')');
  ok(new RegExp('\\$' + spentAll.toLocaleString('en-US') + '\\s*spent this month').test(mm.head) || new RegExp('\\$' + Math.floor(mm.m.spent + mm.m.pay).toLocaleString('en-US') + '\\s*spent this month').test(mm.head), 'the headline is the same spent figure as the card (' + mm.head.replace(/\n/g, ' ') + ')');
  ok(/\$832\.50 expenses \+ \$[\d.,]+ staff pay/.test(mm.head) && /\$832\.50 expenses \+ \$[\d.,]+ staff pay/.test(mm.card), 'headline and card say the split: expenses + staff pay');
  ok(mm.st.every(s => s.first === 'SPAN') && mm.st[0].label === 'Sales in:' && mm.st[0].val === '$0.00', 'labels come first: "Sales in: $0.00" (' + JSON.stringify(mm.st) + ')');
  // Wave 5 (zv291, zv292, zv288): with no sales in yet, no orange "Short" that reads like missing money; it says why.
  ok(!mm.st.some(s => /Short/.test(s.label)) && /No sales typed in yet this month/.test(mm.card), 'no sales in yet: no "Short", it says no sales are typed in yet (' + mm.card.replace(/\n/g, ' ').slice(0, 160) + ')');
  if (OUT) await page.locator('main .thismonth').screenshot({ path: path.join(OUT, 'w4-thismonth.png') });

  // ---------- 8. one coverage figure ----------
  await page.evaluate(() => { const S = SSApp.state(); (S.loanready = S.loanready || {})[S.site] = { over: { sales: 160000, cogs: 84000, profit: 38000, interest: 1600, dep: 3200 }, pfs: { living: 30000, salary: 26800 }, amount: 25000, rate: 9.25, years: 5, purpose: 3, set: { amount: true, rate: true, years: true, purpose: true } }; SSApp.save(true); });
  await go('#/loanready'); await page.waitForTimeout(1500);
  // fixw35 (a02): with household costs the line says both ("Store: $X per $1 … household …: $Y per $1"); the lead is the lower
  const both = [...(await txt()).matchAll(/\$([\d.]+) per \$1/g)].map(x => x[1]), lr = both.length ? both.sort((a, b) => a - b)[0] : ((await txt()).match(/you'd have \$([\d.]+) for every \$1 of payments/) || [])[1];
  await go('#/loanpack'); await page.waitForTimeout(1500);
  const lp = ((await txt()).match(/Coverage[^\n]*\t([\d.]+)x \(\$([\d.]+) for each \$1/) || [])[1];
  ok(lr && lr === lp, 'Get loan-ready and the lender package lead with the same coverage (' + lr + ' / ' + lp + ')');

  // ---------- 9. Tax year with no Shopify ----------
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow[S.site].days = { '2026-12-21': { total: 500, tax: 27.5, at: 'x' }, '2026-12-22': { total: 400, tax: 22, at: 'x' } };
    S.booksSite = S.site; SSApp.save(true); });
  await go('#/books'); await page.waitForTimeout(1500);
  let t = await txt();
  ok(!/Recorded automatically on Dec 31 from Shopify/.test(t) && !/Shopify keeps it out/.test(t) && !/Record stock value now/.test(t), 'no "automatic from Shopify" or "Shopify keeps it out" with no Shopify');
  ok(/Count the stock around Dec 31 and type the total/.test(t), 'it says what to do instead: type the year-end count');
  ok(/Sales tax collected 2026: \$49\.50/.test(t), 'typed sales tax collected shows on Tax year');
  const rates = await page.evaluate(async () => { const c = await SSApp.books.compute(2026); return { books: c.rate, ripple: Math.round(Ripple.taxRate(Object.assign({}, Ripple.DEFAULTS)).all * 100) / 100 }; });
  ok(rates.books === rates.ripple && rates.books === 0.28, 'one tax rate: Tax year and the Hire calculator both use 28% (' + JSON.stringify(rates) + ')');
  ok(/(Tax figures use|We guessed) 28%/.test(await page.locator('main').textContent()), 'Tax year says 28% (half of self-employment tax comes off before income tax)');
  await page.evaluate(async () => { const Y = await SSApp.books.DB.year(2026); Y.rate = 0.31; await SSApp.books.DB.saveYear(2026, Y); });
  await go('#/ripple/hire'); await page.waitForTimeout(1500);
  t = await txt();
  ok(/combined rate of 31(\.0)?%/.test(t), 'a rate typed on Tax year is the one the Hire calculator uses');
  await page.evaluate(async () => { const Y = await SSApp.books.DB.year(2026); delete Y.rate; await SSApp.books.DB.saveYear(2026, Y); });

  // ---------- 17. I paid this logs the expense ----------
  await page.evaluate(() => { const S = SSApp.state(), cf = S.cashflow[S.site];
    cf.accounts = (cf.accounts || []).filter(a => !/^w4/.test(a.id)).concat([{ id: 'w4util', name: 'Electric', kind: 'utility', due: '2027-01-08', every: 'month' }, { id: 'w4card', name: 'Store card', kind: 'card', due: '2027-01-10', every: 'month' }]);
    SSApp.save(true); });
  await go('#/bills'); await page.waitForTimeout(600);
  const open = async name => { const c = page.locator('details.billacct', { hasText: name }).first(); if (!(await c.evaluate(x => x.open))) await c.locator('summary').first().click(); return c; };
  let card = await open('Electric');
  const box = card.locator('input[name=exp]');
  ok(await box.isChecked() && /Also log it as an expense \(Utilities\)/.test(await card.innerText()), '"Also log it as an expense (Utilities)" is ticked');
  await card.locator('input[name=amt]').fill('248.17'); await card.locator('input[name=d]').fill('2026-12-24');
  await card.locator('button:has-text("I paid this")').click(); await page.waitForTimeout(600);
  let st = await page.evaluate(() => { const S = SSApp.state(), a = S.cashflow[S.site].accounts.find(x => x.id === 'w4util'); return { exp: S.exp.filter(e => e.bill === 'w4util'), h: a.history[0] }; });
  ok(st.exp.length === 1 && st.exp[0].amt === 248.17 && st.exp[0].cat === 'Utilities' && st.h.exp === st.exp[0].id, 'the expense is saved with no second form, linked to the payment');
  card = await open('Electric');
  ok(/logged as an expense/.test(await card.innerText()) && !(await card.locator('button:has-text("Log it as an expense")').count()), 'the card says it is logged and does not offer it again');
  // a matching expense already in: unticked, linked, not doubled
  await page.evaluate(() => { const S = SSApp.state(); S.exp.push({ id: 'w4e2', site: S.site, date: '2027-01-06', cat: 'Utilities', amt: 251, status: 'ok' });
    const a = S.cashflow[S.site].accounts.find(x => x.id === 'w4util'); a.due = '2027-01-08'; SSApp.save(true); });
  await go('#/bills'); await page.waitForTimeout(600);
  card = await open('Electric');
  await card.locator('input[name=d]').fill('2027-01-07'); await card.locator('input[name=amt]').fill('250.40'); await page.waitForTimeout(200);
  ok(!(await card.locator('input[name=exp]').isChecked()) && /Already in Expenses/.test(await card.innerText()), 'a matching expense (±$1, 3 days) unticks the box and says why');
  await card.locator('button:has-text("I paid this")').click(); await page.waitForTimeout(600);
  st = await page.evaluate(() => { const S = SSApp.state(), a = S.cashflow[S.site].accounts.find(x => x.id === 'w4util'); return { n: S.exp.filter(e => e.bill === 'w4util').length, h: a.history[0] }; });
  ok(st.n === 1 && st.h.exp === 'w4e2', 'no second expense; the payment links to the one already there');
  card = await open('Store card');
  ok(!(await card.locator('input[name=exp]').count()), 'card payments have no expense tick (wave 2)');
  if (OUT) { const c2 = await open('Electric'); await c2.screenshot({ path: path.join(OUT, 'w4-bill.png') }); }

  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
