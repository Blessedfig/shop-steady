// Run: node tests/tax-w9-test.js [screenshot folder]
// Wave 9 tax and state (Dec 24 playtests zv323, zv324, zv330; council r126 A), demo app on Dec 24:
//   1. Schedule, Timesheets and pay text say Wisconsin only for a Wisconsin store
//   2. Quick start: a new store (not the home store) with no state must pick one; a saved state stays picked
//   3. One sales tax rate: Quick start, Money, Set it up for me, Ring up a sale and customer orders read the same one;
//      with none, a state base rate is suggested (with "your city or county may add to it") and saved only on a tap
//   4. Money's due-date line: a working link to Owner duties, and the state's own tax site (no guessed rule)
//   5. Business details: the State box shows the saved state; the kind example fits the store's kind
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
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales && SSApp.facts && SSApp.storeTax, null, { timeout: 20000 });
  const txt = () => page.locator('main').innerText();
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 1500); };
  const rates = () => page.evaluate(() => { const S = SSApp.state(), s = S.site;
    return { one: SSApp.storeTax(s), sales: SSApp.salesTax(), day: SSApp.daySales.storeTaxPct(s), order: window.SSCustomerOrder ? SSCustomerOrder.taxPct() : 'n/a',
      reg: (((S.register || {}).sites || {})[s] || {}).set?.tax, cf: ((S.cashflow || {})[s] || {}).taxPct }; });
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const S = SSApp.state(); S.setup[S.site] = Object.assign({}, S.setup[S.site], { type: 'cafe', pos: 'none', quick: { done: true } }); SSApp.fillSwitchers(); SSApp.setStoreTax(null); SSApp.save(true); });

  // ---------- 1. Wisconsin text only for Wisconsin ----------
  // wave 10 (council r127 A): the demo store has Wisconsin saved; with no state saved no store is Wisconsin
  let ts = await page.evaluate(() => SSApp.taxState());
  ok(ts.wi && ts.picked, 'the demo store has Wisconsin saved (' + ts.label + ')');
  await page.evaluate(() => SSApp.facts.set('business.state', null));
  ts = await page.evaluate(() => SSApp.taxState());
  ok(!ts.wi && !ts.picked, 'the home store with no state saved is not Wisconsin (' + ts.label + ')');
  ts = await page.evaluate(() => { STUBE.other = true; const t = SSApp.taxState(); STUBE.other = false; return t; });
  ok(!ts.wi && !ts.picked && ts.name === 'your state', 'another store with no state saved is "your state", not Wisconsin');
  await page.evaluate(() => SSApp.facts.set('business.state', 'MN'));
  const src = fs.readFileSync(path.join(ROOT, 'app/shifts.js'), 'utf8');
  // w33 (a09): the two-weeks-notice paragraph on Schedule is gone; Timesheets keeps its federal line
  ok(!/Wisconsin doesn\\'t require it/.test(src) && /the federal rule; check your state\\'s rule/.test(src), 'Timesheets has a federal line for other states (no Wisconsin-only notice line on Schedule)');
  for (const v of ['#/schedule', '#/timesheets']) { await go(v, 1800); const t = await page.locator('main').textContent(); ok(!/Wisconsin/.test(t), v + ': no Wisconsin for a Minnesota store'); }
  await page.evaluate(() => SSApp.facts.set('business.state', 'WI'));
  await go('#/timesheets', 1800);
  ok(/federal and Wisconsin rules/.test(await page.locator('main').textContent()), 'a Wisconsin store keeps "federal and Wisconsin rules" on Timesheets');

  // ---------- 2. Quick start state pick ----------
  await page.evaluate(async () => { await SSApp.facts.set('business.state', null); STUBE.other = true; const S = SSApp.state(); S.setup[S.site].quick = { step: 0 }; SSApp.save(true); });
  await go('#/start', 1500);
  let sel = page.locator('select[aria-label="State the store is in"]');
  ok(await sel.inputValue() === '' && /Pick your state/.test(await sel.innerText()), 'Quick start, new store: no state picked to start with');
  await page.locator('.qs .row .btn:has-text("Next")').click(); await page.waitForTimeout(400);
  ok(await page.evaluate(() => SSApp.taxState().picked) === false && await page.locator('select[aria-label="State the store is in"]').count() === 1, 'Next without a state stays on the step');
  await sel.selectOption('MN'); await page.waitForTimeout(200);
  // fixw15 (a01): in Quick start the state rate is words only (no one-tap state-only rate)
  const sug = await page.locator('.qs label:has(input[aria-label="Sales tax rate (%), optional"])').innerText();
  ok(/Minnesota: state 6\.875% \+ your county or city/.test(sug), 'Minnesota: names 6.875% and says local tax adds (' + sug + ')');
  ok((await rates()).one === null, 'the suggestion is not saved by itself');
  if (OUT) await page.locator('.qs').screenshot({ path: path.join(OUT, 'tax-w9-quickstart.png') });
  await page.locator('input[aria-label="Sales tax rate (%), optional"]').fill('7.875');
  await page.locator('.qs .row .btn:has-text("Next")').click(); await page.waitForTimeout(800);
  let r = await rates();
  ok(await page.evaluate(() => SSApp.taxState().code) === 'MN', 'the state is saved as Minnesota');
  ok(r.one === 7.875 && r.sales === 7.875 && r.day === 7.875 && r.reg === 7.875 && r.cf === 7.875, 'the Quick start rate is the store\'s one rate (' + JSON.stringify(r) + ')');
  await page.evaluate(() => { const S = SSApp.state(); S.setup[S.site].quick = { step: 0 }; SSApp.save(true); });
  await go('#/start', 1500);
  sel = page.locator('select[aria-label="State the store is in"]');
  ok(await sel.inputValue() === 'MN' && !/Pick your state/.test(await sel.innerText()), 'a store with a state keeps it picked');
  await page.evaluate(() => { STUBE.other = false; const S = SSApp.state(); S.setup[S.site].quick = { done: true }; SSApp.save(true); });

  // ---------- 3. one rate everywhere ----------
  await go('#/easysetup', 1800);
  ok(!/Type your sales tax rate/.test(await txt()) && !(await page.locator('input[placeholder="For example 5.5"]').count()), 'Set it up for me does not ask again for a rate typed in Quick start');
  await go('#/register', 1500);
  ok(await page.locator('input[aria-label="Sales tax percent"]').inputValue() === '7.875', 'Your register shows the same rate');
  await page.locator('input[aria-label="Sales tax percent"]').fill('7.375'); await page.locator('input[aria-label="Sales tax percent"]').dispatchEvent('change'); await page.waitForTimeout(300);
  r = await rates();
  ok(r.one === 7.375 && r.cf === 7.375 && r.sales === 7.375, 'changing it on Your register changes it for Money and orders too (' + JSON.stringify(r) + ')');
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow[S.site].bank = 5000; SSApp.save(true); });
  await go('#/cashflow', 1800);
  const cfIn = page.locator('input[aria-label="Sales tax rate (%)"]');
  ok(await cfIn.inputValue() === '7.375', '"Can I pay my bills?" shows the same rate');
  await page.locator('details:has(input[aria-label="Sales tax rate (%)"]) > summary').click();
  await cfIn.fill('7.125'); await cfIn.dispatchEvent('change'); await page.waitForTimeout(600);
  r = await rates();
  ok(r.one === 7.125 && r.reg === 7.125 && r.day === 7.125, 'and a change there is the store\'s rate everywhere (' + JSON.stringify(r) + ')');
  // no rate: Money suggests, Set it up for me suggests
  await page.evaluate(() => SSApp.setStoreTax(null));
  await go('#/money', 2800);
  const sa = await page.locator('.setaside').innerText();
  ok(/Taxes for Minnesota, no sales tax rate yet/.test(sa) && /Minnesota's state rate is 6\.875%/.test(sa), 'Money with no rate: the state base rate as a suggestion');
  ok((await rates()).one === null, 'still nothing saved until the owner taps');
  await page.locator('.setaside .taxsuggest button').first().click(); await page.waitForTimeout(2500);
  r = await rates();
  ok(r.one === 6.875 && r.sales === 6.875, 'tapping "Use 6.875%" saves it as the one rate (' + JSON.stringify(r) + ')');
  await page.evaluate(() => SSApp.setStoreTax(null));
  await go('#/easysetup', 1800);
  const tin = page.locator('input[placeholder="For example 5.5"]');
  ok(await tin.count() === 1 && /Your city or county may add to it/.test(await txt()), 'Set it up for me with no rate: asks, with the suggestion');
  await page.locator('.taxsuggest button').click();
  ok(await tin.inputValue() === '6.875' && (await rates()).one === null, 'the suggestion fills the box; saved only with Set it up');
  // Texas, no rate: suggestion; a state not in the table: none
  await page.evaluate(() => SSApp.facts.set('business.state', 'HI'));
  ok(await page.evaluate(() => SSApp.taxSuggest(() => {})) === null, 'a state whose rate we are not sure of gets no suggestion');

  // ---------- 4. due date line ----------
  // w25 (a01): due days show once the filing schedule is picked
  await page.evaluate(async () => { await SSApp.facts.set('business.state', 'MN'); SSApp.setStoreTax(6.875); const S0 = SSApp.state(); S0.duties = S0.duties || {}; S0.duties[S0.site] = S0.duties[S0.site] || {}; S0.duties[S0.site].a = Object.assign({}, S0.duties[S0.site].a, { salesTax: 'quarter' }); SSApp.save(true); });
  await go('#/money', 2800);
  // fixw40 (r01): Minnesota's day is now read on its own site (the 20th): the date and its source show
  const dep = page.locator('.setaside a[href*="revenue.state.mn.us/sales-tax-return-filing-due-dates"]');
  const sa4 = await page.locator('.setaside').innerText();
  ok(await dep.count() === 1 && /Minnesota's tax site/.test(await dep.innerText()) && /Jan 20, 2027/.test(sa4), 'Money: Minnesota\'s due day (Jan 20, 2027) with its own tax site as the source');
  ok(!/Texas, want it by the 20th/.test(sa4), 'no guessed due-date rule');
  if (OUT) await page.locator('.setaside').screenshot({ path: path.join(OUT, 'tax-w9-money.png') });
  // a state with a tax site but no checked day: "check Kansas's site, then pick the day on Owner duties"
  await page.evaluate(() => SSApp.facts.set('business.state', 'KS'));
  await go('#/money', 2800);
  const ia = page.locator('.setaside a[href*="ksrevenue.gov"]');
  ok(await ia.count() === 1 && /Kansas's site/.test(await ia.innerText()), 'Money: no checked day: links to Kansas\'s own tax site');
  await page.locator('.setaside a:has-text("Pick the day on Owner duties")').click(); await page.waitForTimeout(1500);
  ok(/#\/duties\/answers/.test(await page.evaluate(() => location.hash)) && /What day of the next month is your sales tax due\?/.test(await txt()), 'the Owner duties link opens Your answers with the due-day question');
  await page.evaluate(() => SSApp.facts.set('business.state', 'AK'));
  await go('#/money', 2800);
  ok(/Due day: check your state's site, then pick the day on Owner duties\./.test(await page.locator('.setaside').innerText()), 'a state with no known site: "check your state\'s site"');

  // ---------- 5. Business details ----------
  await page.evaluate(async () => { await SSApp.facts.set('business.state', 'MN'); const S = SSApp.state(); S.bizDemo = Object.assign({}, S.bizDemo || {}, { state: '' }); SSApp.save(true); });
  await go('#/bizinfo', 2000);
  ok(await page.locator('#bizinfo input[name=state]').inputValue() === 'MN', 'Business details: State shows MN');
  const kindHelp = await page.locator('#bizinfo input[name=store_type]').locator('xpath=..').innerText();
  ok(/For example: Coffee shop or café/.test(kindHelp) && !/bookstore/i.test(kindHelp), 'the kind example fits a coffee shop (' + kindHelp.replace(/\n/g, ' ') + ')');

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close(); done();
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); fails++; done(); });
function done(){ console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
