// Run: node tests/esttax-w13-test.js [screenshot folder]
// Estimated income tax and the lender package (fixw13, Dec 26 anchor 2 playtests a02, a04, a05, a06, a07), demo app:
//   1. the shared tax block puts each year's heading before its lines; with nothing recorded it says "Next payment:
//      about $X (if the earlier ones were paid)" and "Not recorded: Apr 15, Jun 15, Sep 15 (about $X each)", the same on
//      Money, Owner pay, Tax summary and Tax year (a05, a06)
//   2. a store whose state is typed in full ("Texas") gets the no-state-income-tax wording on Owner pay (a04)
//   3. lender package: after the 2025 return was due, it asks once if 2025 was filed; "Yes, filed" takes the "possibly
//      owed" line off (Undo brings it back); before that day it still says the return settles it. No sales typed this
//      year is on the missing list (a02)
//   4. Today labels the figure "Income tax estimate" (a07)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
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
  await page.clock.install({ time: new Date('2026-12-26T12:00:00') });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital, null, { timeout: 20000 });
  await page.evaluate(() => { SSShifts.ensure(); SSApp.state().tier = 'owner'; SSApp.save(true); });
  const go = async (hash, wait) => { await page.evaluate(x => { SSApp.state().tier = 'owner'; location.hash = '#/x'; location.hash = x; SSApp.route(); }, hash); await page.waitForTimeout(wait || 3500); };
  const flat = s => s.replace(/^Estimated income tax\n+/, '').replace(/ Record a payment/, '').replace(/\s+/g, ' ').trim();

  // ---------- 1. one block, each year under its own heading ----------
  const block = {};
  for (const [k, hs, sel] of [['Money', '#/money', 'main .taxblock'], ['Owner pay', '#/ownerpay', 'main .taxdue-box'], ['Tax summary', '#/taxsum', 'main .taxdue-box'], ['Tax year', '#/books', 'main .taxdue-box']]) {
    await go(hs, 4000); block[k] = flat(await page.locator(sel).first().evaluate(b => [...b.querySelectorAll('.taxdue, .taxmissedpast')].concat([...document.querySelectorAll('main .taxpastyr:not([hidden])')]).map(x => x.innerText).join('\n'))); } // w17: Tax year puts last year in its own card // w16: Owner pay's own lines sit between the years
  const m = block.Money;
  ok(new Set(Object.values(block)).size === 1, '1. Money, Owner pay, Tax summary and Tax year say the same: ' + m);
  ok(/^2026 estimated tax Next payment: about (\$[\d,]+) by Jan 15, 2027 \(estimate, if the earlier ones were paid\)/.test(m), '1. 2026 heading first, then the next payment "if the earlier ones were paid"');
  const amt = (m.match(/Next payment: about (\$[\d,]+)/) || [])[1];
  // w19 (a05): the amounts are in the table (Due | Estimate | Paid | Still owed), the line names the days
  ok(m.includes('Not recorded: Apr 15, Jun 15, Sep 15. Already paid? Mark them paid Record it Not paid') && new RegExp('Apr 15(\\s+Past due since [^$]*?monthly|\\s+Not recorded yet: did you pay this\\? Paid · Not paid)?\\s+\\' + amt + '\\s+—\\s+—\\s+\\' + amt).test(m), '1. the earlier ones: "Not recorded", about the same amount each (in the table)');
  const i26 = m.indexOf('2026 estimated tax'), i25 = m.indexOf('2025 estimated tax'), n25 = m.indexOf('Not answered: did you pay 2025? Due Apr 15, Jun 16'); // anchor 14: was "Not recorded"
  ok(i26 === 0 && i25 > i26 && n25 > i25, '1. the 2025 heading comes before the 2025 line');
  ok(!/for 2026, all stores|for 2025/.test(m.split('2025 estimated tax')[0]), '1. the year is in the heading, not repeated in the small print');
  if (OUT) { await go('#/money', 4000); await page.locator('main .taxblock').screenshot({ path: path.join(OUT, 'esttax-w13-block.png') }); }

  // ---------- 4. Today: "Income tax estimate" ----------
  await page.evaluate(() => localStorage.setItem('stube-quickstart-hidden', SSApp.state().site));
  await go('#/home', 2500);
  const taxNeed = () => page.evaluate(() => SSAreas.needsList().map(x => x.t).find(t => /estimated tax|Income tax estimate/i.test(t)) || '');
  await taxNeed(); await page.waitForTimeout(2500);
  const td = await taxNeed();
  ok(td === 'Income tax estimate: next payment about ' + amt + ' by Jan 15, 2027 (if the earlier ones were paid)', '4. Today: ' + td);

  // ---------- 2. Texas typed in full ----------
  await page.evaluate(async () => { await SSApp.facts.set('business.state', 'Texas'); }); await page.waitForTimeout(300);
  const ts = await page.evaluate(() => SSApp.taxState());
  ok(ts.code === 'TX' && ts.noIncome && ts.fedAnd === 'federal only (Texas has no state income tax)', '2. "Texas" counts as TX with no state income tax (' + ts.fedAnd + ')');
  await go('#/people', 3000);
  const opCard = await page.locator('main').innerText();
  ok(/Next estimated tax payment \(Q4\): Jan 15, 2027, federal only \(Texas has no state income tax\)/.test(opCard) && !/federal and your state/.test(opCard), '2. People > Owner pay card: federal only, not "federal and your state"');
  await go('#/ownerpay', 4000);
  ok(!/federal and your state/.test(await page.locator('main').innerText()), '2. nor does the Owner pay screen');
  await page.evaluate(async () => { await SSApp.facts.set('business.state', 'wisconsin'); }); await page.waitForTimeout(300);
  ok(await page.evaluate(() => SSApp.taxState().wi && SSApp.taxState().code === 'WI'), '2. "wisconsin" still counts as Wisconsin');
  await page.evaluate(async () => { await SSApp.facts.set('business.state', 'Ohio'); }); await page.waitForTimeout(300);
  ok(await page.evaluate(() => SSApp.taxState().code === 'OH' && !SSApp.taxState().noIncome), '2. "Ohio" counts as OH, which has an income tax');

  // ---------- 3. lender package ----------
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, SSApp.state().site); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  await page.evaluate(() => { const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.exp = []; S.cashflow = S.cashflow || {}; S.cashflow[S.site] = { days: {} };
    S.tax = Object.assign({}, S.tax, { opened: '2025-04-12' }); delete S.tax.filed; if ((S.duties || {})[S.site]) delete S.duties[S.site].filed;
    S.payroll = Object.assign({}, S.payroll, { est: [] });
    S.loanready = {}; S.booksSite = S.site; delete S.booksYear; SSApp.save(true); });
  const M = ['04', '05', '06', '07', '08', '09', '10', '11', '12'];
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv;';
  await setYear(2025, clean + "Y.salesTypedBy = { [site]: Object.fromEntries(" + JSON.stringify(M) + ".map(m => ['2025-' + m, 33800])) }; Y.stockTypedBy = { [site]: Object.fromEntries(" + JSON.stringify(M) + ".map(m => ['2025-' + m, 22000])) };");
  await setYear(2026, clean);
  const now26 = await page.evaluate(async () => (await SSApp.books.compute(2026, 'all')).salesTotal);
  await go('#/loanpack', 3500);
  // w16 (a02): estimated tax with no payment is asked about first; "Still owed" puts it in the package
  await page.locator('.lr-missing .lr-ask', { hasText: 'Estimated tax 2025' }).locator('button:has-text("Still owed")').click(); await page.waitForTimeout(500);
  let ms = await page.locator('.lr-missing').innerText().catch(() => ''), pk = await page.locator('.lr-pack').innerText();
  ok(/Did you file 2025\? Paid with the return: \$/.test(ms) && /The 2025 tax return was due Apr 15, 2026/.test(ms), '3. after Apr 15, 2026 the package asks if 2025 was filed');
  ok(/Income tax possibly owed for 2025/.test(pk) && /The 2025 tax return was due Apr 15, 2026\./.test(pk) && !/Settled with the 2025 tax return/.test(pk), '3. until answered, the debt note says the return was due, not "settled with" it');
  ok(!(now26 > 0) ? /This year: no sales typed for 2026 yet/.test(ms) : true, '3. no 2026 sales: on the missing list (' + now26 + ')');
  if (OUT) await page.locator('.lr-missing').screenshot({ path: path.join(OUT, 'esttax-w13-missing.png') });
  await page.locator('.lr-missing input[aria-label="Paid with the 2025 return ($)"]').fill('3200');
  await page.locator('.lr-missing button:has-text("Yes, filed")').click(); await page.waitForTimeout(500);
  ms = await page.locator('.lr-missing, .lr-said').first().innerText().catch(() => ''); pk = await page.locator('.lr-pack').innerText();
  const said = await page.locator('.lr-said').innerText().catch(() => '');
  ok(!/Income tax possibly owed for 2025|Tax possibly owed/.test(pk), '3. filed: the "possibly owed" line is off the balance sheet and debt schedule');
  ok(!/Did you file 2025/.test(ms) && /the 2025 tax return is filed, \$3,200 paid with it/.test(said), '3. it is not asked again, and "You said" shows the answer (' + said + ')');
  ok(await page.evaluate(() => { const f = SSApp.state().duties[SSApp.state().site].filed; return f[2025].yes === true && f[2025].paid === 3200 && !(SSApp.state().tax || {}).filed; }), '3. the answer is saved in the owner-only duties area, not in shared tax');
  await page.locator('.lr-said button:has-text("Undo")').click(); await page.waitForTimeout(500);
  ok(/Income tax possibly owed for 2025/.test(await page.locator('.lr-pack').innerText()), '3. Undo brings the line back');
  await page.locator('.lr-missing button:has-text("Not yet")').click(); await page.waitForTimeout(500);
  ms = await page.locator('.lr-missing').innerText(); pk = await page.locator('.lr-pack').innerText();
  ok(!/Did you file 2025/.test(ms) && /The 2025 tax return is not filed yet \(it was due Apr 15, 2026\)/.test(pk) && /Income tax possibly owed for 2025/.test(pk), '3. "Not yet": asked once, the line stays and says the return is not filed');
  // before the return's due day: no question, the return settles it
  await page.evaluate(() => { delete SSApp.state().duties[SSApp.state().site].filed; SSApp.save(true); });
  await page.clock.setFixedTime(new Date('2026-03-01T12:00:00'));
  await go('#/loanpack', 3500);
  ms = await page.locator('.lr-missing').innerText().catch(() => ''); pk = await page.locator('.lr-pack').innerText();
  ok(!/Did you file 2025/.test(ms), '3. Mar 1, 2026: not asked yet');
  ok(!/Income tax possibly owed for 2025/.test(pk) || /Settled with the 2025 tax return/.test(pk), '3. Mar 1, 2026: any 2025 tax line still says the return settles it');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
