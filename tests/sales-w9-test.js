// Run: node tests/sales-w9-test.js [screenshot folder]
// Wave 9 sales and drawer (Dec 24 playtests zv323, zv324, zv325, zv327, zv330; council r126 C), demo app on Dec 24:
//   1. Today's sales: changing Day keeps typed numbers with the day they were typed for (an empty day gets a copy); going back brings them back
//   2. Tips: the total says "no tips", cash and card say "with tips", nothing else says it again
//   3. "Part not taxed": the sales tax estimate (and so Money's set-aside and Tax year) leave it out
//   4. A late drawer count asks for that day's cash sales and the starting cash, so over or short shows
//   5. Drawer: "The register agrees" never shows when the typed cash differs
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
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.books && SSApp.daySales, null, { timeout: 20000 });
  const txt = () => page.locator('main').innerText();
  const go = async (hash, wait) => { await page.evaluate(hs => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, hash); await page.waitForTimeout(wait || 900); };
  const val = k => page.locator('main input[name=' + k + ']').inputValue();
  const days = () => page.evaluate(() => { const S = SSApp.state(); return JSON.parse(JSON.stringify(S.cashflow[S.site].days)); });
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const S = SSApp.state();
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none', quick: { done: true } });
    S.cashflow = S.cashflow || {}; S.cashflow[S.site] = Object.assign({}, S.cashflow[S.site], { days: {} });
    SSApp.save(true); });

  // ---------- 1. a draft per day ----------
  await go('#/sales/2026-12-23'); await page.waitForSelector('main input[name=total]');
  await page.fill('main input[name=total]', '480'); await page.fill('main input[name=cash]', '170');
  await page.fill('main input[name=d]', '2026-12-22'); await page.waitForTimeout(700);
  let t = await page.evaluate(() => [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' '));
  // anchor 2 (a04): an empty day takes a copy of the typed numbers (fixing the Day); the first day keeps its own
  ok(/Your numbers came along to Dec 22/.test(t), '1. changing Day to an empty day says the numbers came along (' + t.slice(0, 90) + ')');
  ok((await val('total')) === '480' && (await val('cash')) === '170' && /2026-12-22$/.test(await page.evaluate(() => location.hash)), '1. Dec 22 (empty) opens with a copy, not saved');
  ok(!Object.keys(await days()).length, '1. nothing saved by itself');
  await page.fill('main input[name=total]', '300');
  await page.fill('main input[name=d]', '2026-12-23'); await page.waitForTimeout(700);
  ok((await val('total')) === '480' && (await val('cash')) === '170', '1. back on Dec 23: the typed $480 and $170 are back');
  ok(/Not saved yet: these are the numbers you typed for/.test(await txt()), '1. and it says they are not saved yet');
  await shot('sales-w9-draft');
  await page.locator('main form.card button[type=submit]').first().click(); await page.waitForTimeout(400);
  let d = await days();
  ok(d['2026-12-23'] && d['2026-12-23'].total === 480 && !d['2026-12-22'], '1. Save keeps Dec 23 only (' + Object.keys(d).join() + ')');
  await go('#/sales/2026-12-22'); await page.waitForSelector('main input[name=total]');
  ok((await val('total')) === '300', '1. Dec 22 still has its own typed $300');
  await page.locator('main .salesdraft button').click(); await page.waitForTimeout(400);
  ok((await val('total')) === '' && !(await page.locator('main .salesdraft').count()), '1. "Clear them" drops the draft');
  await go('#/sales/2026-12-23'); await page.waitForSelector('main input[name=total]');
  ok((await val('total')) === '480' && !(await page.locator('main .salesdraft').count()), '1. after Save, the day shows its saved numbers, no draft note');

  // ---------- 2. tips wording ----------
  t = await txt();
  ok(/Total, no tips/.test(t) && /How it was paid \(tips included\)\s*Cash \(\$\)[\s\S]*Card \(\$\)/.test(t), '2. labels: total no tips; cash and card under "How it was paid (tips included)" (anchor 6)');
  ok(!/Leave tips out|Tips are not in it/.test(t) && (t.match(/tips included/g) || []).length === 1, '2. the rule is not said a second way');

  // ---------- 3. part not taxed ----------
  await go('#/sales/2026-12-21'); await page.waitForSelector('main input[name=total]');
  await page.fill('main input[name=total]', '211'); await page.fill('main input[name=untaxed]', '105.5'); await page.waitForTimeout(200);
  ok(/About \$5\.50 of it is sales tax[^\n]*leaving out the \$105\.50 not taxed/.test(await txt()), '3. the estimate leaves out the part not taxed');
  await page.locator('main form.card button[type=submit]').first().click(); await page.waitForTimeout(400);
  d = (await days())['2026-12-21'];
  ok(d && d.untaxed === 105.5 && d.tax === 5.5 && d.taxEst, '3. saved: tax $5.50 on the taxed $105.50 only (' + JSON.stringify(d) + ')');
  const held = await page.evaluate(() => SSApp.daySales.salesTaxHeld().total), dd = await days();
  ok(Math.abs(held - (dd['2026-12-21'].tax + dd['2026-12-23'].tax)) < 0.011, '3. Money set-aside adds up the saved days\' tax ($' + held + ')');
  const net = await page.evaluate(() => SSApp.daySales.typed('2026-12-21', '2026-12-22', SSApp.state().site)[0].net);
  ok(net === 205.5, '3. for the books: the untaxed part still counts as sales ($' + net + ')');

  // ---------- 4. late drawer count asks cash sales and the start ----------
  await page.evaluate(() => { SSApp.state().tier = 'manager'; location.hash = '#/till'; SSApp.route(); }); await page.waitForTimeout(700);
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'manager'; const st = S.till.sites[S.site]; st.sessions = []; st.float = 150; st.missFix = {};
    const p = S.shifts.team[S.site].find(x => x.tier === 'staff'), at = d => new Date('2026-12-' + d + 'T10:00:00').toISOString(), out = d => new Date('2026-12-' + d + 'T16:00:00').toISOString();
    S.shifts.punches[S.site] = S.shifts.punches[S.site].filter(x => !x.out).concat([19].map(d => ({ id: 'm' + d, pid: p.id, who: p.n, in: at(d), out: out(d), brk: 0 }))); SSApp.save(true); });
  await page.evaluate(() => { location.hash = '#/x'; location.hash = '#/drawerlog'; }); await page.waitForTimeout(900);
  const d1 = page.locator('main .missday[data-day="2026-12-19"]');
  ok(await d1.count() === 1, '4. Dec 19 is listed with no count');
  await d1.locator('summary:text-is("Add a late count")').click();
  ok(await d1.locator('input[aria-label="That day\'s cash sales ($)"]').count() === 1 && await d1.locator('input[aria-label="Cash in the drawer at the start ($)"]').count() === 1, '4. the late count form asks cash sales and the starting cash');
  await d1.locator('input[aria-label="Cash counted ($)"]').fill('345'); await d1.locator('input[aria-label="That day\'s cash sales ($)"]').fill('200'); await d1.locator('input[aria-label="Cash in the drawer at the start ($)"]').fill('150');
  await d1.locator('input[type=text]').first().fill('counted the envelope'); await shot('sales-w9-late');
  await d1.locator('button:text-is("Add the late count")').click(); await page.waitForTimeout(500);
  const mf = await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].missFix['2026-12-19'][0]; });
  ok(mf.amt === 345 && mf.cash === 200 && mf.start === 150, '4. kept with the count (' + JSON.stringify(mf) + ')');
  t = await txt();
  ok(/should be \$350\.00 \(start \$150\.00 \+ cash sales \$200\.00\)/.test(t) && /\$5\.00 short/.test(t), '4. Drawer counts shows should-be and $5.00 short');

  // ---------- 5. "agrees" only when it agrees ----------
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'manager'; const st = S.till.sites[S.site]; st.sessions = []; st.float = 150; SSApp.save(true); location.hash = '#/till'; SSApp.route(); }); await page.waitForTimeout(600);
  await page.evaluate(() => { const d = document.querySelector('main details.tillinfold'); if (d) d.open = true; }); // fixw35: after 2 PM the count-in waits in a fold
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1'); await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(500);
  await page.evaluate(() => { const rpc = () => Promise.resolve({ data: { cash: 0, orders: 0, synced_to: new Date().toISOString() }, error: null });
    const q = { select() { return q; }, eq() { return q; }, neq() { return q; }, or() { return q; }, order() { return q; }, gte() { return q; }, lt() { return q; }, limit: () => Promise.resolve({ data: [], error: null }), then: f => Promise.resolve({ data: [], error: null }).then(f) };
    SSApp.sb = Object.assign({}, SSApp.sb || {}, { rpc, from: () => q }); SSApp.demo = false; SSApp.route(); });
  await page.waitForTimeout(600);
  // w32 (a12): right after counting in, the count-out stays folded; open it as a person would
  await page.evaluate(() => document.querySelectorAll('details.tillout-fold').forEach(d => (d.open = true)));
  const salesIn = page.locator('main label:has-text("Cash sales") input').first();
  const line = () => page.evaluate(() => { const p = [...document.querySelectorAll('main p')].find(x => /Shopify POS/.test(x.textContent) && /cash on/.test(x.textContent)); return p ? { t: p.textContent, warn: p.classList.contains('warn') } : null; });
  await salesIn.fill('0'); await page.waitForTimeout(150);
  let l = await line();
  ok(l && /agrees: \$0\.00/.test(l.t) && !l.warn, '5. typed $0, register $0: "agrees" (' + (l && l.t.slice(0, 60)) + ')');
  await salesIn.fill('86'); await page.waitForTimeout(150);
  l = await line();
  ok(l && !/agrees/.test(l.t) && /You typed \$86\.00; the register \(Shopify POS\) says \$0\.00/.test(l.t) && l.warn, '5. typed $86: "says", in warning colour (' + (l && l.t.slice(0, 70)) + ')');
  await shot('sales-w9-agrees');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})().catch(e => { console.log('FAIL crashed: ' + (e && e.stack || e)); process.exit(1); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
