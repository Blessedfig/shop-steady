// Run: node tests/money-w3-test.js [screenshot folder]
// Wave 3 (Dec 24 playtests zv278, zv272; council r121 items 5-8, 30), in the demo app on Dec 24 with no Shopify:
//   5. Get loan-ready / lender package: one typed month is never made into a year ("not enough months yet"), no
//      "slowest month" from one month; with 6+ months every P&L line is scaled the same, so the column adds up
//   6. Typed sales belong to one store: "All locations" asks which store, and the stores add up to All
//   7. One tax line, "Pay about $X by Jan 15, 2027 (estimate)", on Tax year, Year-end plan, Tax summary, Owner pay and
//      (owner only, 3 weeks before) Today
//   8. Can I pay my bills? counts the estimated tax, payroll from the time clock and Bills-screen accounts
//   30. Money: the spending list is for this store, like the headline above it
//   Also: "I paid this" with no amount says what to do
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
    S.booksLocal = S.booksLocal || { years: {}, assets: [], inv: [] };
    S.booksLocal.years[2026] = Object.assign({}, S.booksLocal.years[2026] || {}, { salesTyped: { '2026-12': 8450.75 } });
    delete S.booksLocal.years[2026].salesTypedBy;
    S.booksSite = 'all'; SSApp.save(true); });
  const sites = await page.evaluate(() => SSApp.D.SITES.map(s => s.id));

  // ---------- 6. typed sales belong to one store ----------
  const dec = () => page.evaluate(async ids => { const o = {}; for (const s of ['all'].concat(ids)) o[s] = (await SSApp.books.compute(2026, s)).months[11].sales; return o; }, sites);
  let d = await dec();
  ok(d.all === 8450.75 && d[sites[0]] === 8450.75 && d[sites[1]] == null, 'an old typed month counts once: first store and All, not every store (' + JSON.stringify(d) + ')');
  await go('#/books');
  // wave 6 (zv297 #6): the boxes show for this store right away, with the store named above them
  ok(/The boxes are for this store/.test(await txt()) && (await page.locator('input[aria-label="Sales typed for Dec"]').count()) === 1, 'All locations: boxes for this store, store named');
  await page.selectOption('main select:near(:text("The boxes are for this store"))', sites[1]); await page.waitForTimeout(1000);
  ok(await page.evaluate(() => SSApp.state().booksSite) === sites[1], 'picking a store switches the Location');
  await page.fill('input[aria-label="Sales typed for Dec"]', '300'); await page.locator('input[aria-label="Sales typed for Dec"]').dispatchEvent('change'); await page.waitForTimeout(900);
  d = await dec();
  ok(d[sites[1]] === 300 && d[sites[0]] === 8450.75 && Math.abs(d.all - 8750.75) < 0.01, 'the stores add up to All (' + JSON.stringify(d) + ')');
  const Y = await page.evaluate(() => SSApp.state().booksLocal.years[2026]);
  ok(!Y.salesTyped && Y.salesTypedBy && Y.salesTypedBy[sites[0]]['2026-12'] === 8450.75, 'the old list moved to the first store when saved');
  await page.evaluate(() => { const S = SSApp.state(); S.booksLocal.years[2026].salesTypedBy = { main: { '2026-12': 8450.75 } }; S.booksSite = 'all'; SSApp.save(true); });

  // ---------- 5. no year made from one month ----------
  const N1 = await page.evaluate(async () => { const N = await SSApp.capital.storeNumbers(); return { c: !!N.c, sales: N.sales, short: N.short, slow: N.slowMonth }; });
  ok(!N1.c && N1.sales == null && N1.short === 1, 'one month: no yearly numbers made up (' + JSON.stringify(N1) + ')');
  await go('#/loanready');
  let t = await txt();
  ok(/not enough to make a year from yet/.test(t) && !/slowest month/i.test(t) && !/\$101,/.test(t), 'Get loan-ready says "not enough months yet", no slowest month');
  await go('#/loanpack');
  t = await txt();
  ok(/not enough to make a year from yet/.test(t) && !/\$101,/.test(t), 'the lender package says so too');
  // six months in: every line scaled the same way, so sales - cost - expenses = net profit
  await page.evaluate(() => { const S = SSApp.state(); S.booksLocal.years[2026].salesTypedBy = { main: { '2026-07': 6000, '2026-08': 6200, '2026-09': 6100, '2026-10': 6500, '2026-11': 7000, '2026-12': 8450.75 } }; SSApp.save(true); });
  const N6 = await page.evaluate(async () => { const N = await SSApp.capital.storeNumbers(); return { sales: N.sales, cogs: N.cogs, profit: N.profit, lines: Object.values(N.lines || {}).reduce((a, x) => a + x, 0), src: N.src, slow: N.slowMonth, raw: N.c && N.c.salesTotal }; });
  ok(N6.sales && Math.abs(N6.sales - N6.raw * 2) < 0.01 && Math.abs(N6.sales - N6.cogs - N6.lines - N6.profit) < 1, 'six months: scaled x2, and the P&L adds up (' + Math.round(N6.sales) + ' - ' + Math.round(N6.cogs) + ' - ' + Math.round(N6.lines) + ' = ' + Math.round(N6.profit) + ')');
  ok(N6.slow === 6000, 'with several months the slowest month is the real one');
  await page.evaluate(() => { const S = SSApp.state(); S.booksLocal.years[2026].salesTypedBy = { main: { '2026-12': 8450.75 } }; SSApp.save(true); });

  // ---------- 7. one tax line everywhere ----------
  await page.evaluate(() => { const S = SSApp.state(); S.booksLocal.years[2026].salesTypedBy = { main: { '2026-12': 45000 } };
    S.booksLocal.years[2026].stockTypedBy = { main: { '2026-12': 5000 } }; SSApp.save(true); }); // wave 7: stock bought too
  const line = async () => { const m = (await txt()).match(/(?:Pay about|Next payment: about) (\$[\d,]+) by (Jan 15, 2027) \((partial )?estimate/); return m ? m[1] : null; };
  const due = await page.evaluate(async () => (await SSApp.books.taxDue()).text);
  ok(/^(Pay about \$[\d,]+ by Jan 15, 2027 \(estimate\)(: \$[\d,]+ for this payment and \$[\d,]+ for earlier ones)?|Next payment: about \$[\d,]+ by Jan 15, 2027 \(estimate, if the earlier ones were paid\)|Next payment: about \$[\d,]+ by Jan 15, 2027 \(partial estimate, if the earlier ones were paid\)\. Jan to Nov 2026 aren't typed yet, so this counts December only\.|Pay about \$[\d,]+ by Jan 15, 2027 \(partial estimate\): \$[\d,]+ for this payment and \$[\d,]+ for earlier ones\. Jan to Nov 2026 aren't typed yet, so this counts December only\. 3 earlier payments have no payment saved: paying now limits the penalty\.)$/.test(due) /* fixw32: catch-up */ /* w23: only December typed */, 'the shared line: ' + due);
  const want = due.match(/\$[\d,]+/)[0], got = {};
  for (const [k, hs] of [['Tax year', '#/books'], ['Year-end plan', '#/yearend'], ['Tax summary', '#/taxsum'], ['Owner pay', '#/ownerpay']]) { await go(hs); got[k] = await line(); }
  ok(Object.values(got).every(x => x === want), 'Tax year, Year-end plan, Tax summary and Owner pay all say ' + want + ' by Jan 15 (' + JSON.stringify(got) + ')');
  await go('#/books');
  const setAside = await page.evaluate(() => { const s = [...document.querySelectorAll('main .stat')].find(x => /^Set aside for tax/.test(x.querySelector('span').textContent)); return s && s.querySelector('b').textContent; });
  const total = await page.evaluate(async () => (await SSApp.books.taxDue()).total);
  ok(Math.round(num(setAside)) === total, 'with nothing paid yet the year so far equals the Tax year set-aside (' + setAside + ')');
  if (OUT) await page.locator('main .card', { hasText: 'at a glance' }).first().screenshot({ path: path.join(OUT, 'w3-taxyear.png') });
  await go('#/yearend');
  ok(!/pay about \$[\d,]+ by Jan 15 \(the last/.test(await txt()) || (await txt()).includes('Pay about ' + want + ' of it by Jan 15'), 'Year-end savings goal uses the same amount');
  await page.evaluate(() => localStorage.setItem('stube-quickstart-hidden', SSApp.state().site)); // a store already running
  await go('#/home'); await page.waitForTimeout(800);
  ok(new RegExp('Income tax estimate: (pay|next payment) about \\' + want + ' by Jan 15').test(await page.locator('.needs').innerText().catch(() => '')), 'Today (owner) shows the Jan 15 line in Needs you');
  await go('#/home', 'manager'); await page.waitForTimeout(500);
  ok(!/by Jan 15, 2027 \(estimate\)/.test(await txt()), 'not shown to a manager');

  // ---------- 8. Can I pay my bills? ----------
  await page.evaluate(() => { const S = SSApp.state(), cf = S.cashflow[S.site];
    cf.bank = 14200; cf.bankAt = '2026-12-24'; delete cf.payroll; cf.bills = (cf.bills || []).filter(b => !String(b.id).startsWith('acct-'));
    cf.accounts = (cf.accounts || []).concat([{ id: 'w3util', name: 'City utility', kind: 'utility', balance: 312.4, due: '2027-01-08', every: 'month' }]);
    const x = S.shifts; x.sched = x.sched || {}; x.sched[S.site] = [];
    const team = x.team[S.site], p = team.find(q => q.tier !== 'owner'); p.rate = 15;
    x.punches = x.punches || {}; x.punches[S.site] = [{ id: 'w3p', pid: p.id, who: p.n, in: '2026-12-14T09:00:00', out: '2026-12-14T17:00:00' }];
    SSApp.save(true); });
  await go('#/cashflow'); await page.waitForTimeout(800);
  t = await page.locator('main').evaluate(x => x.textContent);
  ok(/Estimated income tax \(estimate\)/.test(t) && /Counts the estimated income tax\. (Pay|Next payment:) about/.test(t), 'the Jan 15 estimated tax is in the forecast');
  ok(/City utility/.test(t), 'a Bills-screen account with a due date is a bill here');
  ok(/From last week on the time clock \(8 hours\)/.test(t), 'payroll comes from the time clock when nothing is scheduled');
  const pay = await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.team[S.site].find(q => q.tier !== 'owner'), r = ((S.pay && S.pay.people) || {})[p.id];
    return [+document.querySelector('input[aria-label="Payroll for a week, with employer taxes ($)"]').value, Math.round(SSShifts.payFor((r && +r.rate) || 15, SSShifts.minutesOf(S.shifts.punches[S.site][0])).pay * 1.11)]; });
  ok(pay[0] > 0 && pay[0] === pay[1], 'payroll is the clocked hours x rate + employer taxes (' + pay.join(' / ') + ')');
  if (OUT) await page.locator('main .cfhead').screenshot({ path: path.join(OUT, 'w3-cashflow.png') });

  // ---------- 30. Money: the list matches the headline's store ----------
  await page.evaluate(() => { const S = SSApp.state(); const other = SSApp.D.SITES.find(s => s.id !== S.site).id;
    S.exp.push({ id: 'w3a', site: S.site, date: '2026-12-10', cat: 'Utilities', amt: 100, status: 'ok' }, { id: 'w3b', site: other, date: '2026-12-11', cat: 'Supplies', amt: 185.5, status: 'ok' }); SSApp.save(true); });
  await go('#/money'); await page.waitForTimeout(600);
  t = await txt();
  // wave 4: the headline is expenses + staff pay; its "expenses" part is this list
  const head = num((t.match(/\$([\d,.]+) expenses \+/) || t.match(/\$([\d,]+)\s*spent this month/) || [])[1]);
  const tot = num((t.match(/Total: \$([\d,.]+)/) || [])[1]);
  ok(/This month’s spending, /.test(t) && !/spending, all stores/.test(t), 'the list is labelled with this store');
  ok(head && Math.abs(tot - head) < 1, 'its total matches the headline (' + head + ' / ' + tot + ')');
  ok(/All stores together: \$/.test(t), 'all stores shown as its own labelled line');

  // ---------- I paid this with no amount ----------
  await go('#/bills');
  const card = page.locator('details.billacct', { hasText: 'City utility' });
  if (!(await card.evaluate(x => x.open))) await card.locator('summary').first().click();
  await card.locator('button:has-text("I paid this")').click(); await page.waitForTimeout(300);
  ok(/Type the amount you paid first/.test(await page.locator('body').innerText()), '"I paid this" with no amount says what to do');

  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
