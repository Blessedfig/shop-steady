// Run: node tests/saves-w29-test.js [screenshot folder]
// Fixw29 "saved means saved" (anchor 17: a01, a02, a04, a07, a11, a12). Demo app on Dec 27, 2026, phone size:
//   1. Expenses: a typed date stays through a category, amount and Paid to change and through redraws; the toast says
//      the day it saved for ("Saved: Sysco $612.40 on Wed, Dec 23.")
//   2. Today's sales: "Saving for <day>" beside Save, and it follows the Day box
//   3. Quick start step 2: a refused PIN says why under the box and keeps the name and PIN (a redraw too); a skipped
//      step reads "You (no PIN yet)", a saved one "(done)" with "PIN saved"
//   4. The kind tiles: "Picked: …" and the way on ride in a bar at the bottom of the screen
//   5. Rough moment: the box no longer says "optional" (Send needs words); the facts redraw keeps typed boxes
//   6. A first-time tip stays in the page (a floating tip covered buttons, so taps under it did nothing; reverted)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-27T15:00:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png') }) : null;
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/home'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(500); };
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
  const plain = async () => { await page.evaluate(() => SSApp.route()); await page.waitForTimeout(300); }; // a redraw that keeps nothing by itself
  const synced = async () => { await page.evaluate(() => { SSApp.keepTyped = true; SSApp.route(); }); await page.waitForTimeout(300); }; // a sync landing
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => window.SSShifts && SSApp.VIEWS.start && SSApp.VIEWS.expenses && SSApp.daySales && SSApp.kindPicker && SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); S.exp = []; SSApp.save(true); });

  // ---------- 1. Expenses: the typed date is the saved date ----------
  await go('#/expenses');
  const ex = n => page.locator('main form input[name=' + n + ']').first();
  await ex('date').fill('2026-12-23');
  await page.locator('main form select[name=cat]').first().selectOption('Supplies'); await page.waitForTimeout(200);
  await ex('amt').fill('612.40'); await ex('payee').fill('Sysco');
  ok(await ex('date').inputValue() === '2026-12-23', '1. the date stays after Category, Amount and Paid to change');
  await page.locator('main h1').first().click(); // out of the boxes, then the redraws
  await synced(); ok(await ex('date').inputValue() === '2026-12-23' && await ex('amt').inputValue() === '612.40', '1. and after a sync redraw');
  await plain(); ok(await ex('date').inputValue() === '2026-12-23' && await ex('payee').inputValue() === 'Sysco', '1. and after a plain redraw (the draft keeps it)');
  await page.locator('main form button[type=submit]').first().click(); await page.waitForTimeout(800);
  const saved = await page.evaluate(() => SSApp.state().exp.map(x => [x.date, x.amt, x.payee]));
  ok(saved.length === 1 && saved[0][0] === '2026-12-23', '1. saved on Dec 23 (' + JSON.stringify(saved) + ')');
  const t1 = await toasts();
  ok(/Saved: Sysco \$612\.40 on Wed, Dec 23\./.test(t1), '1. the toast says the day it saved for (' + t1 + ')');

  // ---------- 2. Today's sales: Saving for <day> ----------
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow = S.cashflow || {}; S.cashflow[S.site] = Object.assign({ days: {} }, S.cashflow[S.site]); delete S.cashflow[S.site].days['2026-12-26']; delete S.cashflow[S.site].days['2026-12-27']; SSApp.save(true); });
  await go('#/sales');
  const sf = () => page.locator('main .savingfor').first().innerText();
  ok(/^Saving for Sun, Dec 27$/.test(await sf()), '2. today\'s form says "Saving for Sun, Dec 27" (' + await sf() + ')');
  const btnRow = await page.evaluate(() => { const s = document.querySelector('main .savingfor'); return !!(s && s.parentNode.querySelector('button[type=submit]')); });
  ok(btnRow, '2. it sits beside Save');
  await go('#/sales/2026-12-26');
  ok(/^Saving for Sat, Dec 26$/.test(await sf()), '2. a past day says its own day (' + await sf() + ')');
  await page.evaluate(() => { const d = document.querySelector('main input[name=d]'); d.value = '2026-12-24'; d.dispatchEvent(new Event('input', { bubbles: true })); });
  ok(/Dec 24/.test(await sf()), '2. it follows the Day box as it changes (' + await sf() + ')');
  await go('#/sales/2026-12-26');
  await page.locator('main input[name=total]').fill('980'); await page.locator('main form button[type=submit]').first().click(); await page.waitForTimeout(600);
  const t2 = await toasts(), d26 = await page.evaluate(() => (SSApp.state().cashflow[SSApp.state().site].days['2026-12-26'] || {}).total);
  ok(d26 === 980 && /on Dec 26/.test(t2), '2. saved for Dec 26 and the toast says so (' + t2.slice(0, 80) + ')');

  // ---------- 3. Quick start step 2 ----------
  await page.evaluate(() => { const S = SSApp.state(); const t = S.shifts.team[S.site]; S.shifts.team[S.site] = t.filter(p => !(p.tier === 'owner' && !/\(sample\)/.test(p.n) && p.n !== 'Owner'));
    S.setup[S.site] = Object.assign({}, S.setup[S.site], { quick: { step: 1 } }); SSApp.save(true); });
  await go('#/start');
  const nm = () => page.locator('main .qs input[aria-label="Your name"]'), pn = () => page.locator('main .qs input[aria-label^="Your PIN"]');
  ok(await nm().count() === 1, '3. step 2 asks for a name and PIN');
  await nm().fill('Earl'); await pn().fill('1234');
  await page.locator('main .qs .row .btn', { hasText: /^Next$/ }).click(); await page.waitForTimeout(500);
  const bad = await page.locator('main .qs .qsbad').innerText().catch(() => '');
  ok(/too easy/i.test(bad), '3. a weak PIN says why, under the box (' + bad + ')');
  ok(await nm().inputValue() === 'Earl' && await pn().inputValue() === '1234', '3. the name and PIN stay as typed');
  await page.locator('main h1').first().click(); await plain();
  ok(await nm().inputValue() === 'Earl' && await pn().inputValue() === '1234' && /too easy/i.test(await page.locator('main .qs .qsbad').innerText().catch(() => '')), '3. a redraw keeps the name, the PIN and the reason');
  await page.locator('main .qs .linkbtn', { hasText: 'Skip for now' }).click(); await page.waitForTimeout(400);
  const lab = await page.locator('main .qs .qsdot').nth(1).getAttribute('aria-label');
  ok(/You \(no PIN yet\)/.test(lab), '3. skipped: the dot says "You (no PIN yet)" (' + lab + ')');
  await page.locator('main .qs .qsdot').nth(1).click(); await page.waitForTimeout(400);
  ok(await pn().inputValue() === '', '3. back on step 2 the PIN box starts empty (never kept past the step)');
  await nm().fill('Earl'); await pn().fill('4417');
  await page.locator('main .qs .row .btn', { hasText: /^Next$/ }).click(); await page.waitForTimeout(700);
  const t3 = await toasts(), lab2 = await page.locator('main .qs .qsdot').nth(1).getAttribute('aria-label').catch(() => '');
  ok(/PIN saved/.test(t3), '3. a saved PIN says "PIN saved" (' + t3 + ')');
  ok(/You \(done\)/.test(lab2), '3. then the dot says "You (done)" (' + lab2 + ')');

  // ---------- 4. kind tiles: the pick in a bar at the bottom ----------
  await page.evaluate(() => { const S = SSApp.state(); S.setup[S.site] = Object.assign({}, S.setup[S.site], { quick: { step: 0 } }); delete S.setup[S.site].kindOnToday; SSApp.save(true); });
  await go('#/start');
  const tile = page.locator('main .qs .qstype[data-kind]').first();
  await tile.scrollIntoViewIfNeeded(); await tile.click(); await page.waitForTimeout(200);
  const bar = await page.evaluate(() => { const b = document.querySelector('main .qs .kindbar'); if (!b) return null; const r = b.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight, t: b.innerText, pos: getComputedStyle(b).position }; });
  ok(bar && bar.pos === 'sticky' && bar.bottom <= bar.h + 1 && bar.top >= 0, '4. the bar is in sight right after the tap (' + JSON.stringify(bar) + ')');
  ok(bar && /Picked: /.test(bar.t) && /On to your state/.test(bar.t), '4. it says what was picked, with the way on');
  await shot('saves-w29-kindbar');
  await page.locator('main .qs .kindbar button').click(); await page.waitForTimeout(400);
  ok(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label') === 'State the store is in'), '4. the way on goes to the state');

  // ---------- 5. Rough moment and the facts redraw ----------
  await go('#/away/rudeme');
  const rough = page.locator('main input[aria-label="What happened (a few words)"]');
  ok(await rough.count() === 1 && await page.locator('main input[aria-label*="optional"]').count() === 0, '5. Rough moment: the box asks for a few words, not "optional"');
  const factsSrc = fs.readFileSync(path.join(ROOT, 'app/facts.js'), 'utf8');
  ok(/A\.keepTyped = true; A\.route\(\)/.test(factsSrc), '5. the store-facts redraw keeps typed boxes (keepTyped)');

  // ---------- 6. the first-time tip floats ----------
  await go('#/expenses');
  const tip = await page.evaluate(() => { const v = document.querySelector('main .view'); const a = document.createElement('aside'); a.className = 'coach'; a.textContent = 'Tip'; v.prepend(a);
    const s = getComputedStyle(a).position; a.remove(); return s; });
  ok(tip !== 'fixed', '6. a tip never covers buttons (' + tip + ')');

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
