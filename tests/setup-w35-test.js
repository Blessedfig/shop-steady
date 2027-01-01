// Run: node tests/setup-w35-test.js [screenshot folder]
// Round 35 setup for new stores in other states and kinds, from anchor 23 bots a01, a03 and a04, in the demo app:
//   1. Start or register a business: a Minnesota store gets no Wisconsin steps, forms or Antigo examples, but
//      "We don't have Minnesota steps yet" with its tax department and Secretary of State; Wisconsin keeps its steps.
//      Store rules: no Wisconsin rule is offered to a Minnesota store; book rules still wait in their fold
//   2. "Change the sales tax rate" opens the rate box alone (#/bizinfo/rate); the browser helper is folded
//   3. Ask the app: a one-word question typed fast + Enter is answered, never read as a barcode scan
//   4. The state's rate lookup link next to the rate box (Settings and Quick start)
//   5. A food counter (or a store that began Quick start) isn't led by "Connect Shopify"
//   6. A new store's Today: the next 3 setup steps, the rest under "More tools (N)"; older stores unchanged
//   7. Supplier bill: "Also log it as an expense" is a real tick box row, with when it counts for tax
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); };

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
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(700); };
  const main = () => page.evaluate(() => document.querySelector('main').textContent);
  const state = st => page.evaluate(v => SSApp.facts.set('business.state', v, { site: SSApp.state().site }), st);
  const shot = async n => { if (OUT) await page.screenshot({ path: path.join(OUT, 'setup-w35-' + n + '.png'), fullPage: false }); };

  // ---------- 1. paperwork and rules follow the store's state ----------
  await state('MN'); await go('#/govpath');
  let t = await main();
  { const m = /.{60}(Wisconsin|Form 502|Antigo|DFI|DATCP).{60}/.exec(t); if (m) console.log('  found: ' + m[0]); }
  ok(!/Wisconsin|Form 502|Antigo|DFI|DATCP/.test(t), '1. Minnesota: no Wisconsin steps, forms or Antigo examples');
  ok(/We don't have Minnesota steps yet/.test(t), '1. Minnesota: "We don\'t have Minnesota steps yet"');
  const links = await page.evaluate(() => [...document.querySelectorAll('main a[href^="https://"]')].map(a => a.href).join(' '));
  ok(/revenue\.state\.mn\.us/.test(links) && /sos\.mn\.gov/.test(links), '1. links to MN Revenue and the MN Secretary of State');
  const ids = await page.evaluate(() => [...document.querySelectorAll('details.gp-step')].map(d => d.id.slice(3)));
  ok(ids.length && ids.every(i => ['ein', 'boi', 'tmus', 'music'].includes(i)), '1. only federal steps listed (' + ids + ')');
  await shot('1-govpath-mn');
  await go('#/rules'); t = await main();
  ok(!/Wisconsin|S-211/.test(t), '1. Store rules: no Wisconsin rule offered to a Minnesota store');
  await state('WI'); await go('#/govpath'); t = await main();
  ok(/Wisconsin rules/.test(t) && /seller's permit/i.test(t) && !/steps yet/.test(t), '1. Wisconsin keeps its own steps');
  await go('#/rules'); t = await main();
  ok(/S-211/.test(t), '1. Wisconsin: the S-211 rule is still offered');

  // ---------- 2. the rate box alone ----------
  const act = await page.evaluate(() => { const s = SSApp.state(); s.tier = 'owner'; location.hash = '#/settings'; SSApp.route(); return null; });
  await page.waitForTimeout(600);
  const rateHref = await page.evaluate(() => { const a = [...document.querySelectorAll('main a')].find(x => /sales tax rate/i.test(x.textContent)); return a ? a.getAttribute('href') : ''; });
  ok(rateHref === '#/bizinfo/rate', '2. Settings "Change the sales tax rate" goes to #/bizinfo/rate (' + rateHref + ')');
  await state('TX'); await go('#/bizinfo/rate'); t = await main();
  ok(/Sales tax rate/.test(t) && !/browser helper|Load unpacked|EIN|Downtown Stube Helper/i.test(t), '2. the rate page has the rate box only');
  ok(await page.locator('main input[aria-label="Sales tax rate (%)"]').count() === 1, '2. one rate box');
  await page.fill('main input[aria-label="Sales tax rate (%)"]', '8.25'); await page.click('main button:has-text("Save rate")'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => SSApp.storeTax()) === 8.25 && /Saved: sales tax 8.25%/.test(await main()), '2. Save rate saves it');
  // ---------- 4. the lookup link ----------
  ok(await page.locator('main a.ratelookup[href*="gis.cpa.texas.gov"]').count() === 1, '4. Texas: the Comptroller rate lookup link sits by the box');
  await shot('2-rate-tx');
  await go('#/bizinfo'); await page.waitForTimeout(600);
  ok(await page.locator('main a.ratelookup[href*="gis.cpa.texas.gov"]').count() === 1, '4. Business details: the same link by the rate box');
  ok(await page.evaluate(() => { const d = document.querySelector('main details.helperfold'); return !!d && !d.open && /For whoever set up your app/.test(d.querySelector('summary').textContent); }), '2. the browser helper is folded under "For whoever set up your app"');
  await state('MN'); await go('#/bizinfo/rate');
  ok(await page.locator('main a.ratelookup[href*="revenue.state.mn.us"]').count() === 1, '4. Minnesota: its rate calculator');
  await state('KY'); await go('#/bizinfo/rate');
  ok(await page.locator('main a.ratelookup[href*="revenue.ky.gov"]').count() === 1, '4. a state without a lookup page: its tax department');
  // Quick start step 1
  await page.evaluate(() => { const s = SSApp.state(); const st = s.setup[s.site] = s.setup[s.site] || {}; st.quick = { step: 0 }; SSApp.save(true); });
  await go('#/start');
  await page.selectOption('main select[aria-label="State the store is in"]', 'OH'); await page.waitForTimeout(150);
  ok(await page.locator('main a.ratelookup[href*="thefinder.tax.ohio.gov"]').count() === 1, '4. Quick start: Ohio\'s rate finder under the rate box');
  await state('WI');

  // ---------- 3. Ask the app ----------
  await go('#/home');
  const ask = page.locator('main form.askline input');
  ok(await ask.count() === 1, '3. the ask line is on Today');
  await ask.click(); await page.keyboard.type('commission'); await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
  const sh = await page.evaluate(() => { const s = document.querySelector('.junesheet'); return s && !s.hidden ? s.textContent : ''; });
  ok(/commission/.test(sh) && sh.length > 120, '3. a fast one-word question is kept and answered');
  ok(await page.locator('.scanpanel').count() === 0, '3. it is not taken for a barcode');
  await page.evaluate(() => { const s = document.querySelector('.junesheet'); if (s) s.hidden = true; });

  // ---------- 5. Connect Shopify doesn't lead for a food counter ----------
  const nx = await page.evaluate(() => { const s = SSApp.state(), id = s.site, old = (SSApp.setupOf(id) || {}).type;
    const st = s.setup[id] = s.setup[id] || {}; st.quick = { step: 0 }; localStorage.removeItem('shop-steady-qs-hidden');
    const out = {}; out.book = SSApp.quickStartLeft() ? SSRamp.nextUp() : null;
    SSApp.setSiteType(id, 'cafe'); out.cafe = SSApp.quickStartLeft() ? SSRamp.nextUp() : null;
    SSApp.setSiteType(id, old); st.quick.step = 2; out.began = SSApp.quickStartLeft() ? SSRamp.nextUp() : null; st.quick.step = 0; return out; });
  ok(!nx.cafe || (nx.cafe.t !== 'Connect Shopify' && nx.cafe.href === '#/start'), '5. a café: Quick start leads, not Connect Shopify (' + (nx.cafe && nx.cafe.t) + ')');
  ok(!nx.cafe || (nx.cafe.alt && nx.cafe.alt[1] === '#/shopify'), '5. Shopify stays a small link');
  ok(!nx.began || nx.began.href === '#/start', '5. after "No Shopify? Set up without it" Quick start leads (' + (nx.began && nx.began.t) + ')');

  // ---------- 6. a new store's Today ----------
  const setQuick = q => page.evaluate(q => { const s = SSApp.state(); const st = s.setup[s.site] = s.setup[s.site] || {}; st.quick = q; localStorage.removeItem('shop-steady-setup-hidden'); SSApp.save(true); }, q);
  const today = await page.evaluate(() => SSApp.isoDay(new Date()));
  await setQuick({ step: 5, done: true, doneAt: today }); await go('#/home');
  const fresh = await page.evaluate(() => { const d = document.querySelector('main details.todaynew'), card = [...document.querySelectorAll('main .card')].find(x => /Your next steps/.test(x.textContent));
    return { fold: d ? d.querySelector('summary').textContent : '', open: d && d.open, steps: card ? card.querySelectorAll('.setuplist li').length : -1, daily: !!(d && d.querySelector('.areagroup, .todaymore')) }; });
  ok(/^More tools \(\d+\)/.test(fresh.fold) && !fresh.open, '6. new store: the rest folds under "More tools (N)" (' + fresh.fold + ')');
  ok(fresh.steps > 0 && fresh.steps <= 3, '6. new store: the next 3 setup steps (' + fresh.steps + ')');
  ok(fresh.daily, '6. the tools are inside the fold, still one tap away');
  await shot('6-today-new');
  await setQuick({ step: 5, done: true }); await go('#/home');
  ok(await page.locator('main details.todaynew').count() === 0, '6. a store set up before (no start day) keeps its Today');
  await setQuick({ step: 5, done: true, doneAt: await page.evaluate(() => SSApp.addDays(SSApp.isoDay(new Date()), -20)) }); await go('#/home');
  ok(await page.locator('main details.todaynew').count() === 0, '6. after 14 days Today is whole again');

  // ---------- 7. supplier bill tick box ----------
  await go('#/bills');
  const bill = await page.evaluate(() => { const f = [...document.querySelectorAll('form.billpaid')].find(x => x.querySelector('input[type=checkbox]')); if (!f) return null;
    const l = f.querySelector('label.checkrow'), w = f.querySelector('.billtaxwhen'); const cb = l && l.querySelector('input[type=checkbox]');
    return { row: !!cb, text: l ? l.textContent : '', when: w ? w.textContent : '', size: cb ? cb.getBoundingClientRect().width : 0 }; });
  ok(bill && bill.row && /Also log it as an expense/.test(bill.text) && bill.size >= 18, '7. "Also log it as an expense" is a tick box row (' + (bill && bill.size) + 'px)');
  ok(bill && /It counts for tax when you mark it paid/.test(bill.when), '7. the bill says when it counts for tax');

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close(); done();
})();
