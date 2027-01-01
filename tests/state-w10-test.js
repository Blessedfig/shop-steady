// Run: node tests/state-w10-test.js
// Wave 10 state and tax (Dec 25 playtests zv331, zv334, zv335, zv337; council r127 A):
//   1. A brand-new signed-in store: no state picked to start with, and Ohio + 7.5% typed in Quick start step 1 are both
//      saved, even while the store facts are still loading (zv331: Money showed Wisconsin 5.5%)
//   2. Money: a box to type the full local rate, the state rate only as a hint; it saves the one store rate
//   3. No Wisconsin text for a Texas store (Tax year, Business details, starter rules, Owner duties)
//   4. No-income-tax states: estimated tax is "federal only (Texas has no state income tax)"
//   5. Due day: Texas's 20th from its own site (with the source and check date); Ohio says "confirm with your state"
//   6. Owner duties: answers the owner never gave show as guesses and set no LLC dates
const T = require('./helpers-signedin.js');
const ok = T.ok;
(async () => {
  // ---------- 1. a brand-new store, signed in ----------
  const facts = [];
  const db = { roles: { 'owner@test.local': 'owner' }, docs: {} };
  db.rpc = {
    fact_set: a => { const i = facts.findIndex(x => x.site === a.p_site && x.key === a.p_key); if (i >= 0) facts.splice(i, 1);
      if (a.p_val != null) facts.push({ site: a.p_site, key: a.p_key, val: a.p_val, source: a.p_source }); return null; },
    facts_read: () => ({ rank: 4, facts: facts.slice(), spaces: [], routines: [] }),
  };
  let t = await T.open(db);
  // the store facts answer only when let go: Quick start is used while they are still loading
  let hold = true;
  await t.ctx.route(/\/rest\/v1\/rpc\/facts_read/, async r => { while (hold) await new Promise(ok => setTimeout(ok, 100)); r.fallback(); });
  await t.start('owner@test.local');
  await t.p.evaluate(() => { const S = SSApp.state(); S.setup[S.site] = Object.assign({}, S.setup[S.site], { quick: { step: 0 } }); SSApp.save(true); location.hash = '#/x'; location.hash = '#/start'; });
  await t.p.waitForTimeout(1500);
  const sel = t.p.locator('select[aria-label="State the store is in"]');
  ok(await sel.inputValue() === '' && /Pick your state/.test(await sel.innerText()), '1. a new store starts with no state picked (not Wisconsin)');
  ok(await t.p.evaluate(() => !SSApp.taxState().wi && SSApp.salesTax() == null), '1. no Wisconsin and no 5.5% before a state is picked');
  await sel.selectOption('OH'); await t.p.waitForTimeout(200);
  await t.p.locator('input[aria-label="Sales tax rate (%), optional"]').fill('7.5');
  // round 24: a new store picks its kind before Next
  await t.p.locator('.qs .qstype[data-kind=bookstore]').click();
  await t.p.locator('.qs .qsopen input[value=yes]').check(); // Jan 1: "Are you open yet?" is asked before Next
  await t.p.locator('.qs .row .btn:has-text("Next")').click(); await t.p.waitForTimeout(800);
  let r = await t.p.evaluate(() => ({ code: SSApp.taxState().code, rate: SSApp.storeTax() }));
  ok(r.code === 'OH' && r.rate === 7.5, '1. while the facts load: Ohio and 7.5% show at once (' + JSON.stringify(r) + ')');
  hold = false; await t.p.waitForTimeout(2500);
  r = await t.p.evaluate(() => ({ code: SSApp.taxState().code, rate: SSApp.storeTax() }));
  ok(facts.some(x => x.key === 'business.state' && x.val === 'OH'), '1. the state reaches the server once the facts are in');
  ok(r.code === 'OH' && r.rate === 7.5, '1. and stays Ohio, 7.5% (' + JSON.stringify(r) + ')');
  await t.p.evaluate(() => { location.hash = '#/x'; location.hash = '#/money'; }); await t.p.waitForTimeout(2800);
  // (the welcome card's own list of every state is not a claim about this one)
  const m = await t.p.evaluate(() => { document.querySelectorAll('main select.sitestate').forEach(x => x.remove()); return document.querySelector('main').innerText; });
  ok(!/Wisconsin|5\.5%/.test(m), '1. Money: no Wisconsin 5.5%');
  ok(await t.p.evaluate(() => SSApp.daySales.storeTaxPct(SSApp.state().site)) === 7.5, '1. Today\'s sales uses the 7.5% typed in Quick start');
  ok(!t.errs.length, '1. no page errors ' + t.errs.join(' | '));
  await t.b.close();

  // ---------- 2-6. the demo, as a Texas store ----------
  const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await c.clock.setFixedTime(new Date('2026-12-25T15:00:00'));
  await c.route('https://shop.test/**', rt => { let q = decodeURIComponent(new URL(rt.request().url()).pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(T.ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(), errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.facts && SSApp.storeTax, null, { timeout: 20000 });
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 1800); };
  const txt = () => page.locator('main').innerText();
  ok(await page.evaluate(() => SSApp.taxState().wi && SSApp.storeTax() === 5.5), 'the demo store has Wisconsin and 5.5% saved like an owner would');
  await page.evaluate(async () => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); await SSApp.facts.set('business.state', 'TX'); });
  ok(await page.evaluate(() => SSApp.storeTax()) === null, 'moving to Texas drops the Wisconsin rate');

  // 2. Money rate box
  await go('#/money', 2800);
  const box = page.locator('.setaside input[aria-label="Your sales tax rate (%)"]');
  ok(await box.count() === 1 && /^6\.25/.test(await box.getAttribute('placeholder')), '2. Money: a box for the full rate, Texas 6.25% as the hint');
  await box.fill('8.25'); await page.locator('.setaside .raterow button:has-text("Save")').first().click(); await page.waitForTimeout(2500);
  ok(await page.evaluate(() => SSApp.storeTax() === 8.25 && SSApp.salesTax() === 8.25), '2. it saves the one store rate (8.25%)');
  ok(await page.locator('.setaside input[aria-label="Your sales tax rate (%)"]').inputValue() === '8.25', '2. and the box shows it to change later');

  // 5. due day (w25: shown once the filing schedule is picked)
  await page.evaluate(() => { const S0 = SSApp.state(); S0.duties = S0.duties || {}; S0.duties[S0.site] = S0.duties[S0.site] || {}; S0.duties[S0.site].a = Object.assign({}, S0.duties[S0.site].a, { salesTax: 'quarter' }); SSApp.save(true); });
  await go('#/money', 2800);
  const sa = await page.locator('.setaside').innerText();
  ok(/Texas due /.test(sa) || /due [A-Z][a-z]{2} 20/.test(sa), '5. Texas: a due date (the 20th)');
  ok(await page.locator('.setaside a[href="https://comptroller.texas.gov/taxes/sales/"]').count() === 1 && /checked Dec 25, 2026/.test(sa), '5. with its source and the check date');
  // Ohio's 23rd was added in wave 12 (owed-w12-test); Michigan stays unchecked
  await page.evaluate(() => SSApp.facts.set('business.state', 'MI'));
  await go('#/money', 2800);
  ok(/Due day: check Michigan's site/.test(await page.locator('.setaside').innerText()), '5. Michigan (not checked): "check Michigan\'s site"');
  await page.evaluate(() => SSApp.facts.set('business.state', 'TX'));

  // 3. no Wisconsin for Texas
  for (const v of ['#/bizinfo', '#/duties/answers', '#/easysetup']) { await go(v, 2200); const tx = await page.locator('main').textContent(); ok(!/Wisconsin|S-211/.test(tx), '3. ' + v + ': no Wisconsin text for a Texas store'); }
  // Tax year: the bonus depreciation and record lines (its write-off calculator still uses Wisconsin brackets)
  await go('#/books', 2500);
  const bk = await page.locator('main').textContent();
  ok(!/Wisconsin (does not allow|follows Section 179|depreciation)|Wisconsin 4;|Wisconsin Department of Revenue/.test(bk), '3. Tax year: no Wisconsin depreciation or record lines for a Texas store');
  const src = fs.readFileSync(path.join(T.ROOT, 'app/books.js'), 'utf8');
  ok(/Some states do not allow it; check yours/.test(src), '3. Tax year bonus depreciation line has a line for other states');

  // 4. no state income tax
  await go('#/ownerpay', 2800);
  ok(/federal only \(Texas has no state income tax\)/.test(await txt()) || /Texas has no state income tax/.test(await txt()), '4. Owner pay: federal only, Texas has no state income tax');
  ok(await page.evaluate(() => SSApp.taxState().noIncome && !/your state/.test(SSApp.taxState().fedAnd)), '4. the estimated tax words say federal only');
  ok(await page.evaluate(async () => { await SSApp.facts.set('business.state', 'OH'); const t = SSApp.taxState(); await SSApp.facts.set('business.state', 'TX'); return !t.noIncome && /your state/.test(t.fedAnd); }), '4. Ohio still has federal and state');

  // 6. guessed answers
  await page.evaluate(() => { const S = SSApp.state(); S.duties = S.duties || {}; S.duties[S.site] = Object.assign({}, S.duties[S.site], { a: {} }); S.startbiz = {}; SSApp.save(true); });
  await go('#/duties/answers', 2000);
  const ans = await txt();
  ok(/Not answered yet\. Until you say, LLC and corporation dates are left out/.test(ans), '6. the business setup is "not answered yet", not LLC');
  ok(/Guessed: /.test(ans), '6. other answers the owner never gave show as "Guessed"');
  ok(await page.locator('.dtq:has-text("How is the business set up") button[aria-pressed="true"]').count() === 0, '6. no answer looks picked');
  ok(await page.evaluate(() => !SSDuties.duties().some(x => ['llc', 'llcother', 'f1065'].includes(x.id))), '6. a guessed LLC sets no LLC dates');
  await page.locator('.dtq:has-text("How is the business set up") button:has-text("LLC")').first().click(); await page.waitForTimeout(800);
  ok(await page.evaluate(() => SSDuties.duties().some(x => x.id === 'llcother')), '6. once the owner says LLC, its duty comes back');

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close(); T.end();
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
