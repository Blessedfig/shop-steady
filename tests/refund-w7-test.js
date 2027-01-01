// Wave 7 (Dec 24 playtests zv313, zv312, zv310): refunds and imports.
//   1. The staff refund helper takes its "In the last N days" from the owner's Returns rule; Store rules warns the owner
//      when the rule has no day count or names things with no refund
//   2. A Square paste with Net Sales keeps Returns as their own number (Days typed so far, Money, weekly summary), never
//      taken off twice; typing refunds on such a day asks first
//   3. Square tips: kept as their own number (out of Total Collected), cash + card with tips in them is not a "typo";
//      a re-paste from a shorter file keeps the cash/card split
//   4. Today's sales has "Tips (passed to staff)", left out of "for the books"; Ask knows where tips go
//   5. Cash drawer: "Customer wants a refund?" link; a paid-out that says refund asks first; the same amount in Paid out
//      and Cash refunds given is warned about
//   6. Untrained closer: "Closing up right now" is open after 2 PM and can leave the drawer in the safe uncounted
// Run: node tests/refund-w7-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: OUT ? 2 : 1 });
  await ctx.clock.setFixedTime(new Date('2026-12-24T17:45:00'));
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [], dialogs = [];
  let answer = true; // what the next confirm() gets
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { dialogs.push(d.message()); answer ? d.accept() : d.dismiss(); });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales, null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 700); };
  const main = () => page.locator('main').innerText();
  const toastTxt = () => page.evaluate(() => [...document.querySelectorAll('.toast, [role="status"].toast, #toast, main .outsay')].map(x => x.textContent).join(' ')); // fixw37: count-out asks by Finish
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.register = S.register || {}; S.register.sites = S.register.sites || {}; const r = (S.register.sites[S.site] = S.register.sites[S.site] || {}); r.set = Object.assign({}, r.set, { kind: 'square' });
    S.cashflow = S.cashflow || {}; S.cashflow[S.site] = Object.assign({}, S.cashflow[S.site], { days: {} }); SSApp.save(true); });

  // ---------- 1. the refund helper follows the owner's day count ----------
  await go('staff', '#/away/refund');
  ok(/In the last 30 days/.test(await main()), 'starter rule: "In the last 30 days"');
  await page.evaluate(() => { const S = SSApp.state(); const hb = S.handbook[S.site] = S.handbook[S.site] || {}; hb.rules = (hb.rules || []).filter(x => x.sid !== 'returns');
    hb.rules.push({ id: 'rret', sid: 'returns', area: 'Customers', rule: 'Like new books within 14 days: full refund. No refunds on cafe food.', at: new Date().toISOString() }); SSApp.save(true); });
  await go('staff', '#/away/refund');
  await page.evaluate(() => document.querySelectorAll('main details.retrulefold').forEach(d => { d.open = true; })); // fixp4: folded on a phone
  let t = await main();
  ok(/In the last 14 days/.test(t) && !/In the last 30 days/.test(t), 'owner\'s rule "within 14 days": the button says "In the last 14 days"');
  ok(/Then do the return on (the|your) register/.test(t) && /don't also log it as a Paid out/.test(t), 'the helper says: register first, then log it, not as a Paid out');
  for (const [g, v] of [['Is it something your rule says can\'t be returned?', 'No'], ['Did they buy it here?', 'Yes'], ['How is it?', 'Like new or unopened'], ['When did they buy it?', 'In the last 14 days'], ['Proof they bought it here?', 'Receipt, or I found it under their name']])
    await page.locator('main [aria-label="' + g + '"] button', { hasText: v }).first().click();
  await page.waitForTimeout(200);
  // anchor 5 (a01): the rule's no-refund items are now asked first (rules-w16-test), so the answer doesn't repeat it
  ok(/Is it something your rule says can't be returned\?/.test(await main()) && /Full refund/.test(await main()), 'the rule\'s no-refund items are asked first, then a full refund');
  await shot('refund-w7-helper');
  await go('owner', '#/rules');
  const fit = await page.locator('main .rulecard .retfit').first().innerText();
  ok(/In the last 14 days/.test(fit) && /no refund/.test(fit), 'Store rules: the Returns rule says what the helper asks, and warns about the no-refund items');
  await page.evaluate(() => { const S = SSApp.state(); S.handbook[S.site].rules.find(x => x.sid === 'returns').rule = 'Returns with a receipt get a full refund.'; SSApp.save(true); });
  await go('owner', '#/rules');
  ok(/no number of days/.test(await page.locator('main .rulecard .retfit').first().innerText()), 'a Returns rule with no day count: the owner is warned the helper still uses 30');
  const rf = await page.evaluate(() => [SSApp.returnFit('within two weeks').days, SSApp.returnFit('30-day returns').days, SSApp.returnFit('within a month').days]);
  ok(rf.join() === '14,30,30', 'day counts read: two weeks 14, 30-day 30, a month 30 (' + rf + ')');

  // ---------- 2-3. Square paste: Net Sales, Returns, Tips ----------
  const sq = 'Date,Gross Sales,Returns,Net Sales,Tax,Tips,Cash,Card\n12/18/2026,1600.00,64.00,1536.00,138.02,48.00,300.00,1422.02\n12/19/2026,500.00,0.00,500.00,27.50,10.00,100.00,437.50';
  const p = await page.evaluate(x => SSApp.daySales.parse(x), sq);
  const d18 = p.days['2026-12-18'];
  ok(d18 && d18.total === 1674.02 && d18.returned === 64 && !d18.refunds && d18.netIn && d18.tips === 48, 'Net Sales paste: total 1674.02, returns 64 kept apart (not refunds), tips 48 (' + JSON.stringify(d18) + ')');
  ok((await page.evaluate(d => SSApp.daySales.net(d), d18)) === 1536, 'for the books 1536.00: returns not taken off twice');
  const tc = await page.evaluate(() => SSApp.daySales.parse('Date,Total Collected,Returns,Tax,Tips\n2026-12-20,1110.00,20.00,55.00,30.00').days['2026-12-20']);
  ok(tc.total === 1080 && tc.tips === 30 && tc.returned === 20, 'Total Collected with a Tips column: tips taken out of the total (' + JSON.stringify(tc) + ')');
  await go('manager', '#/sales/import', 900);
  await page.locator('#salesimport textarea').fill(sq); await page.waitForTimeout(600);
  await page.locator('#salesimport button', { hasText: /^Save 2 days$/ }).click(); await page.waitForTimeout(700);
  t = await main();
  ok(/Refunds and returns: \$64\.00 \(already taken off\)/.test(t) && /Tips passed to staff: \$58\.00/.test(t), 'Days typed so far: returns and tips shown on their own');
  ok(await page.locator('main table.t td', { hasText: 'already out' }).count() === 1, 'the day row shows $64.00 already out');
  await shot('refund-w7-days');
  // the form: warns, and typing refunds asks first
  await go('manager', '#/sales/2026-12-18');
  ok(/already out of the total/.test(await page.locator('main .netret').innerText()), 'the day form says returns are already out');
  answer = false; dialogs.length = 0;
  await page.fill('input[name="refunds"]', '64'); await page.locator('main form button[type="submit"]').first().click(); await page.waitForTimeout(400);
  ok(/Refunds are already out of this day/.test(dialogs.join(' ')), 'typing refunds on a Net Sales day asks first: ' + dialogs.join(' ').slice(0, 90));
  ok(!(await page.evaluate(() => { const S = SSApp.state(); return S.cashflow[S.site].days['2026-12-18'].refunds; })), 'said no: not saved, nothing taken off twice');
  answer = true;
  await page.fill('input[name="refunds"]', ''); await page.locator('main form button[type="submit"]').first().click(); await page.waitForTimeout(400);
  const kept = await page.evaluate(() => { const S = SSApp.state(); return S.cashflow[S.site].days['2026-12-18']; });
  ok(kept.returned === 64 && kept.netIn && kept.tips === 48, 'saving the day again keeps its returns and tips');
  ok(!/typo/.test(await toastTxt()) && !/Cash and card add up/.test(await toastTxt()), 'cash + card with tips in them is not called a typo');
  // a re-paste from a shorter file keeps the cash/card split
  await go('manager', '#/sales/import', 900);
  await page.locator('#salesimport textarea').fill('Date,Net Sales,Tax\n12/18/2026,1536.00,138.02'); await page.waitForTimeout(600);
  ok(/Cash, card or tips the file has no column for are kept/.test(await main()), 'the preview says cash/card/tips are kept');
  await page.locator('#salesimport button', { hasText: /^Save 1 day$/ }).click(); await page.waitForTimeout(600);
  const re = await page.evaluate(() => { const S = SSApp.state(); return S.cashflow[S.site].days['2026-12-18']; });
  ok(re.cash === 300 && re.card === 1422.02 && re.tips === 48 && re.returned === 64, 're-paste kept cash 300 / card 1422.02 / tips 48 / returns 64 (' + JSON.stringify(re) + ')');
  // Money and the weekly summary
  await go('owner', '#/money', 2200);
  ok(/Tips passed to staff: \$58\.00, not in Sales in/.test(await page.locator('main .thismonth').innerText()), 'Money: tips shown on their own, not sales');
  const mx = await page.evaluate(() => SSApp.daySales.mix(null, '2026-12-14', '2026-12-21'));
  ok(mx.typedTips === 58 && mx.typedNet === 2036, 'weekly summary data: tips 58 kept apart, sales 2036 (' + mx.typedTips + ', ' + mx.typedNet + ')');
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow[S.site].days['2026-12-21'] = { total: 105.5, tax: 5.5, returned: 12, netIn: true, at: 'x' }; SSApp.save(true); });
  await go('owner', '#/money', 2200);
  ok(/Refunds and returns: \$76\.00, already taken out of Sales in/.test(await page.locator('main .thismonth').innerText()), 'Money: this month\'s returns shown, already out');

  // ---------- 4. tips on Today's sales, and Ask ----------
  await go('manager', '#/sales/2026-12-22');
  ok(await page.locator('main input[name="tips"]').count() === 1 && /Tips \((passed to staff|\$)\)/.test(await main()), 'Today\'s sales has a "Tips (passed to staff)" box');
  await page.fill('input[name="total"]', '211'); await page.fill('input[name="tax"]', '11'); await page.fill('input[name="tips"]', '95');
  await page.fill('input[name="cash"]', '50'); await page.fill('input[name="card"]', '256');
  await page.locator('main form button[type="submit"]').first().click(); await page.waitForTimeout(300);
  const tipDay = await page.evaluate(() => { const S = SSApp.state(), d = S.cashflow[S.site].days['2026-12-22']; return [d.tips, SSApp.daySales.net(d)]; });
  ok(tipDay[0] === 95 && tipDay[1] === 200, 'tips 95 kept, for the books 200 (no tips in it)');
  const ans = await page.evaluate(async () => { SSApp.state().tier = 'manager'; const r = await SSJune.answer('where do I put tips'); return r.t + ' ' + (r.acts || []).map(a => a[1]).join(' '); });
  ok(/Tips are not sales/.test(ans) && /#\/sales/.test(ans), 'Ask "where do I put tips" goes to Today\'s sales: ' + ans.slice(0, 80));

  // ---------- 5. Cash drawer: refund link, paid-out that says refund, counted twice ----------
  await go('manager', '#/till');
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'manager'; S.till.trained = S.till.trained || {}; S.till.trained[SSApp.me()] = new Date().toISOString(); S.till.sites[S.site].sessions = []; SSApp.save(true); return SSApp.me(); });
  await go('manager', '#/till');
  ok(await page.locator('main a.tillrefund[href="#/away/refund"]').count() === 1, 'Cash drawer: "Customer wants a refund? Do it on the register first" link');
  await page.evaluate(() => { const d = document.querySelector('main details.tillinfold'); if (d) d.open = true; }); // fixw35: after 2 PM the count-in waits in a fold
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1'); await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(600);
  const po = page.locator('main details', { hasText: 'Paid out of the drawer' }).first();
  await po.locator('summary').click();
  answer = false; dialogs.length = 0;
  await po.locator('input[name="amt"]').fill('18.99'); await po.locator('input[name="note"]').fill('refund, lady returned a book'); await po.locator('button[type="submit"]').click(); await page.waitForTimeout(500);
  ok(/Is this a refund\? Do it on the register instead/.test(dialogs.join(' ')), 'a paid-out note with "refund" asks: do it on the register instead');
  ok(/away\/refund/.test(await page.evaluate(() => location.hash)), 'said no: it opens the refund helper, nothing paid out');
  answer = true;
  await go('manager', '#/till');
  const po2 = page.locator('main details', { hasText: 'Paid out of the drawer' }).first(); await po2.locator('summary').click();
  await po2.locator('input[name="amt"]').fill('18.99'); await po2.locator('input[name="note"]').fill('refund for a book'); await po2.locator('button[type="submit"]').click(); await page.waitForTimeout(600);
  const nEv = await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.slice(-1)[0].events.length; });
  ok(nEv === 1, 'said yes: the paid-out is logged');
  await page.fill('input[name="sales"]', '0'); await page.fill('input[name="refunds"]', '18.99');
  await page.click('button:has-text("Finish my drawer")'); await page.waitForTimeout(400);
  ok(/is in Paid out \("refund for a book"\) and in Cash refunds given/.test(await toastTxt()), 'same amount in Paid out and Cash refunds given: warned it counts twice');
  ok(await page.evaluate(() => { const S = SSApp.state(); return !S.till.sites[S.site].sessions.slice(-1)[0].outAt; }), 'the drawer is not finished on that tap');
  await shot('refund-w7-twice');

  // ---------- 6. untrained closer: the drawer in the safe, not counted ----------
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.till.sites[S.site].sessions = []; Object.keys(S.till.trained || {}).forEach(k => delete S.till.trained[k]); SSApp.save(true); location.hash = '#/x'; location.hash = '#/till'; SSApp.route(); });
  await page.waitForTimeout(600);
  await page.locator('main details.tillcant > summary').click(); await page.waitForTimeout(150); // Dec 27 anchor 11: folded under "Can't do it now? ›"
  ok(await page.locator('main details.tillclose[open]').count() === 1, '5:45 PM: "Closing up right now" is open by itself');
  await page.evaluate(() => { const m = document.querySelector('main details.tillmore'); if (m) m.open = true; }); // fixw36: under "More"
  await page.locator('main button.safeuncounted').click(); await page.waitForTimeout(300);
  const pc = await page.evaluate(() => (SSApp.state().till.paperCloses || []).slice(-1)[0]);
  ok(pc && pc.uncounted, 'the drawer in the safe, not counted, is kept for the owner');
  await shot('refund-w7-safe');
  await page.evaluate(() => { SSApp.state().tier = 'owner'; SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(500);
  ok(/in the safe, not counted/.test(await page.locator('main .papercloses').innerText()), 'the owner sees "in the safe, not counted" on Cash drawer');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
