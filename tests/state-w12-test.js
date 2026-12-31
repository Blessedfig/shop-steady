// Run: node tests/state-w12-test.js [screenshot folder]
// Wave 12 trust (Dec 26 anchor playtests a02, a03, a04), demo app on Dec 26, no Shopify:
//   1. Loans and capital calculator: an Ohio store sees "your state", never Wisconsin's bracket or unemployment rate;
//      its state rates stay blank for the owner to type. A Texas store counts 0% state income tax. Wisconsin stays.
//   2. Team's workers' comp tip and the "What am I missing?" checks: Wisconsin rules only for a Wisconsin store;
//      the Antigo stories (the 1891 fire) only for a Wisconsin store with no region picked
//   3. Lender package: stock and cash not entered are the first warnings, with a box to type each, and no owner's
//      equity until both are in; cost of goods says "no shelf count yet"; the missed tax line names the dates still missing
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-26T15:00:00'));
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.capital && window.Ripple && window.SSRegion, null, { timeout: 20000 });
  const txt = () => page.locator('main').innerText();
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 1500); };
  const openAll = () => page.evaluate(() => document.querySelectorAll('main details').forEach(d => { d.open = true; d.dispatchEvent(new Event('toggle')); }));
  const setState = async st => { await page.evaluate(async s => { await SSApp.facts.set('business.state', s); }, st); await page.waitForTimeout(300); };
  const setYear = (y, f) => page.evaluate(async ([yy, src]) => { const Y = await SSApp.books.DB.year(yy); new Function('Y', 'site', src)(Y, SSApp.state().site); await SSApp.books.DB.saveYear(yy, Y); }, [y, f]);
  try { localStorage; } catch (e) {}
  await page.evaluate(() => { try { localStorage.removeItem('ss_region'); } catch (e) {} const S = SSApp.state(); delete S.ripple; SSApp.save(true); });

  // ---------- 1. Loans and capital calculator ----------
  await setState('OH');
  ok(await page.evaluate(() => SSApp.taxState().code === 'OH' && !SSApp.taxState().wi), '1. the store is in Ohio');
  const fs1 = await page.evaluate(() => ({ oh: Ripple.forState(Object.assign({}, Ripple.DEFAULTS)) }));
  ok(fs1.oh.wi == null && fs1.oh.suta == null, '1. Ohio: state income tax and unemployment rates left blank to type (' + JSON.stringify([fs1.oh.wi, fs1.oh.suta]) + ')');
  await go('#/loans', 3500); await openAll(); await page.waitForTimeout(300);
  let t = await txt();
  const calc = await page.locator('main details.rp-settings:has(summary:has-text("Your numbers"))').first().innerText().catch(() => '');
  ok(/Your state income tax rate/.test(calc) && /Your state unemployment rate/.test(calc), '1. Ohio: the calculator asks for your state\'s rates');
  ok(!/Wisconsin/.test(t), '1. Ohio: no Wisconsin anywhere on Loans and capital' + (/Wisconsin/.test(t) ? ' (' + (t.match(/[^\n]*Wisconsin[^\n]*/) || [''])[0] + ')' : ''));
  ok(/your state not counted/.test(calc), '1. Ohio: the "each $1 saves" line says the state part is not counted yet');
  if (OUT) await page.locator('main details.rp-settings:has(summary:has-text("Your numbers"))').first().screenshot({ path: path.join(OUT, 'state-w12-loans.png') });
  // typing a rate counts it
  await page.locator('main label:has-text("Your state income tax rate") input').first().fill('3.5'); await page.waitForTimeout(400);
  const after = await page.evaluate(() => (SSApp.state().ripple || {}));
  ok(after.wi === 3.5 && (after.touched || []).includes('wi'), '1. Ohio: a typed state rate is kept (' + after.wi + ')');
  ok(/Ohio|your state/i.test(await page.locator('main .rp-from').first().innerText()) && !/not counted/.test(await page.locator('main .rp-from').first().innerText()), '1. and counted in the "each $1 saves" line');
  await page.evaluate(() => { delete SSApp.state().ripple; SSApp.save(true); });
  await setState('TX');
  ok(await page.evaluate(() => Ripple.forState(Object.assign({}, Ripple.DEFAULTS)).wi === 0), '1. Texas: 0% state income tax (no state income tax)');
  await setState('WI');
  ok(await page.evaluate(() => { const s = Ripple.forState(Object.assign({}, Ripple.DEFAULTS)); return s.wi === 5.3 && s.suta === 3.05; }), '1. Wisconsin: the Wisconsin bracket and rate stay');
  await go('#/loans', 3500); await openAll(); await page.waitForTimeout(300);
  ok(/Wisconsin tax bracket/.test(await page.locator('main details.rp-settings:has(summary:has-text("Your numbers"))').first().innerText().catch(() => '')), '1. Wisconsin: the Wisconsin bracket shows');

  // ---------- 2. Team tip, checkup, region ----------
  await setState('TX');
  ok(await page.evaluate(() => SSRegion.current() === 'neutral'), '2. Texas, no region picked: the plain version, not the Antigo one');
  ok(await page.evaluate(() => !/Wisconsin/.test(SSBasicsData.lessons.hiring.tip + SSBasicsData.lessons.hiring.now + SSBasicsData.lessons.hiring.short.join(' '))), '2. Texas: the hiring lesson has no Wisconsin rule');
  await go('#/team', 2500);
  const tip = () => page.evaluate(() => { const el = document.querySelector('main .learnthis .lt-tip'); return el ? el.textContent : SSBasicsData.lessons[(SSBasicsData.learnAt.team || ['hiring'])[0]].tip; });
  ok(/workers' comp/.test(await tip()) && !/Wisconsin/.test(await tip()) && !/Wisconsin/.test(await txt()), '2. Texas: Team\'s workers\' comp tip has no Wisconsin rule');
  await go('#/expenses', 2500); await openAll(); await page.waitForTimeout(300);
  ok(!/1891/.test(await txt()), '2. Texas: no 1891 fire story on Expenses');
  await go('#/basics', 2500);
  ok(!/Wisconsin/.test(await txt()), '2. Texas: no Wisconsin on How business works');
  await setState('WI');
  ok(await page.evaluate(() => SSRegion.current() === 'midwest' && /In Wisconsin it is the third employee/.test(SSBasicsData.lessons.hiring.tip)), '2. Wisconsin: the Antigo version and the Wisconsin rule come back');
  await go('#/team', 2500);
  ok(/In Wisconsin it is the third employee/.test(await tip()), '2. Wisconsin: Team shows the Wisconsin rule');
  await page.evaluate(() => SSRegion.set('neutral')); await setState('OH'); await setState('WI');
  ok(await page.evaluate(() => SSRegion.current() === 'neutral'), '2. a region the owner picked is kept');
  await page.evaluate(() => { try { localStorage.removeItem('ss_region'); } catch (e) {} });

  // ---------- 3. Lender package ----------
  await setState('OH');
  await page.evaluate(() => { const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.exp = []; S.cashflow = S.cashflow || {}; S.cashflow[S.site] = { days: {} };
    S.shifts.team[S.site] = []; S.shifts.sched[S.site] = [];
    S.tax = Object.assign({}, S.tax, { opened: '2025-04-12' }); delete S.tax.paidOut;
    S.payroll = Object.assign({}, S.payroll, { est: [] });
    S.loanready = {}; S.booksSite = S.site; delete S.booksYear; SSApp.save(true); });
  const M = ['04', '05', '06', '07', '08', '09', '10', '11', '12'];
  const clean = 'Y.salesTypedBy = {}; delete Y.salesTyped; delete Y.stockTypedBy; delete Y.taxTypedBy; delete Y.rentTypedBy; delete Y.payTypedBy; delete Y.billsTypedBy; delete Y.begInv; delete Y.endInv;';
  await setYear(2025, clean + "Y.salesTypedBy = { [site]: Object.fromEntries(" + JSON.stringify(M) + ".map(m => ['2025-' + m, 33800])) }; Y.stockTypedBy = { [site]: Object.fromEntries(" + JSON.stringify(M) + ".map(m => ['2025-' + m, 22000])) }; Y.rentTypedBy = { [site]: Object.fromEntries(" + JSON.stringify(M) + ".map(m => ['2025-' + m, 2500])) }; Y.payTypedBy = { [site]: Object.fromEntries(" + JSON.stringify(M) + ".map(m => ['2025-' + m, 4900])) };");
  await setYear(2026, clean);
  await page.evaluate(() => { const S = SSApp.state(); S.loanready[S.site] = Object.assign({}, S.loanready[S.site], { amount: 30000, purpose: 1, years: 5, rate: 9.25 }); SSApp.save(true); });
  await go('#/loanpack', 3500);
  let ms = await page.locator('.lr-missing').innerText().catch(() => '');
  let pk = await page.locator('.lr-pack').innerText();
  const items = await page.locator('.lr-missing li').allInnerTexts();
  // w27 (lender3): questions for the owner (cash) come first, then "Also missing" (stock)
  ok(/^Cash in the bank: not entered/.test((items.filter(x => !/^Did you file your/.test(x))[0]) || '') && items.some(x => /^Stock on hand: not entered/.test(x)), '3. stock and cash are the first two warnings (' + items.slice(0, 2).map(x => x.slice(0, 30)).join(' / ') + ')');
  ok(await page.locator('.lr-missing input[aria-label="Stock on hand at cost ($)"]').count() === 1 && await page.locator('.lr-missing a[href="#/cashflow"]').count() === 1, '3. a box to type the stock value, and a link for the bank balance');
  ok(/Owner's equity\s+can't tell until stock and cash are entered/.test(pk) && !/Owner's equity\s+-?\$/.test(pk), '3. no owner\'s equity figure while stock and cash are blank');
  ok(/Cost of goods sold \(stock bought; no shelf count yet\)/.test(pk) && /Without a Dec 31 shelf count/.test(pk), '3. cost of goods carries the "no shelf count yet" caveat');
  const tax1 = (ms.match(/Estimated tax 2025: [^\n]*/) || [''])[0]; // w16 (a02): asked first, before it is a debt
  ok(/no payment recorded for [^,]*Jun[^\n]*Sep 15[^\n]*Jan 15/.test(tax1), '3. the tax warning names the dates (' + tax1.slice(0, 120) + ')');
  if (OUT) await page.locator('.lr-missing').screenshot({ path: path.join(OUT, 'state-w12-missing.png') });
  // record the June payment: the warning drops that date
  await page.evaluate(() => { const S = SSApp.state(); S.payroll.est = [{ id: 'w12e', y: 2025, q: 'Q2', to: 'fed', date: '2025-06-13', amt: 1478 }]; SSApp.save(true); });
  await go('#/loanpack', 3500);
  ms = await page.locator('.lr-missing').innerText().catch(() => '');
  const tax2 = (ms.match(/Estimated tax 2025: [^\n]*/) || [''])[0];
  ok(/no payment recorded for/.test(tax2) && !/Jun/.test(tax2.split(' (about')[0]) && /Sep 15/.test(tax2), '3. after the June payment the warning names only the dates still missing (' + tax2.slice(0, 120) + ')');
  // type the stock and the cash
  await page.locator('.lr-missing input[aria-label="Stock on hand at cost ($)"]').fill('150000');
  await page.locator('.lr-missing input[aria-label="Stock on hand at cost ($)"]').dispatchEvent('change'); await page.waitForTimeout(500);
  pk = await page.locator('.lr-pack').innerText();
  ok(/Owner's equity\s+can't tell until cash is entered/.test(pk), '3. with stock typed, equity still waits for cash');
  await page.locator('.lr-missing input[aria-label="Cash in the bank today ($)"]').fill('12000');
  await page.locator('.lr-missing input[aria-label="Cash in the bank today ($)"]').dispatchEvent('change'); await page.waitForTimeout(500);
  pk = await page.locator('.lr-pack').innerText(); ms = await page.locator('.lr-missing').innerText().catch(() => '');
  ok(/Owner's equity\s+\$[\d,]+/.test(pk) && !/Stock on hand: not entered|Cash in the bank: not entered/.test(ms), '3. both typed: equity shows and the two warnings go away');
  if (OUT) await page.locator('.lr-pack').screenshot({ path: path.join(OUT, 'state-w12-pack.png') });

  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
