// Run: node tests/keep-w13-test.js [screenshot folder]
// "Saved means saved" (Dec 26 anchor 2 playtest: a01, a04, a05, a11), in the demo app:
//   1. Cash drawer: typed bill counts stay after the cash training pass, a sync redraw and a plain redraw (count-in), and
//      after the refund-filled line and redraws (count-out); Finish with Total $0.00 and a float warns once (a11)
//   2. Today's sales: changing the Day to an empty day takes the typed numbers along; a saved day keeps its own (a04)
//   3. Bills, supplier on terms: typing one box then the next by keyboard keeps both; no card words; Save details (a01)
//   4. Money's month says which store; Tax year's Cash left says "all stores" with a way to show one store (a05)
//   5. A.laborDetail on a store with no clock-ins has no TypeError (a04)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); process.exit(0); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  // Dec 27 anchor 8: the count-out folds until near the end of the shift (till.js); this test counts out at once, at any hour
  await page.addInitScript(() => new MutationObserver(() => document.querySelectorAll('details.tillout-fold:not([open])').forEach(d => { d.open = true; })).observe(document, { subtree: true, childList: true }));
  page.on('pageerror', x => errs.push(x.message));
  page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png') }) : null;
  await page.clock.install({ time: new Date('2026-12-28T11:00:00') }); // the drawer's count-in leads before 2 PM: don't depend on the hour the suite runs
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.tillCard, null, { timeout: 20000 });
  await page.evaluate(() => { SSShifts.ensure(); if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, wait) => { await page.evaluate(x => { location.hash = '#/x'; location.hash = x; SSApp.route(); }, hash); await page.waitForTimeout(wait || 900); };
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  const formVals = (btn, ks) => page.evaluate(([btn, ks]) => { const f = [...document.querySelectorAll('main form')].find(f => f.querySelector('button[type=submit]') && new RegExp(btn).test(f.querySelector('button[type=submit]').textContent));
    return f ? ks.map(k => f.elements[k].value).join(',') : 'no form'; }, [btn, ks]);

  // ---------- 1. cash drawer ----------
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; SSApp.tillSeedDemo && SSApp.tillSeedDemo(); const st = S.till.sites[S.site];
    st.sessions = []; st.allow = 5; st.float = 150; S.till.trained = {}; Object.keys(localStorage).filter(k => k.startsWith('ss-till-')).forEach(k => localStorage.removeItem(k)); SSApp.save(true); });
  await go('#/cashtrain');
  // pass the training the way a person does: pick, check, change the ones it says to look at again
  for (let i = 0; i < 8 && (await page.evaluate(() => location.hash)) !== '#/till'; i++) {
    for (const n of await page.evaluate(() => [...new Set([...document.querySelectorAll('main input[type=radio]')].map(r => r.name))]))
      if (!(await page.evaluate(n => !!document.querySelector('main input[name="' + n + '"]:checked'), n))) await page.locator('main input[name="' + n + '"]').first().check({ force: true });
    await clearToasts();
    await page.locator('main button', { hasText: 'Check my answers' }).click(); await page.waitForTimeout(300);
    const wrong = await page.evaluate(() => { const m = [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' ').match(/questions? ([\d, ]+)/); return m ? m[1].split(',').map(x => +x.trim()).filter(Boolean) : []; });
    for (const w of wrong) { const rs = page.locator('main input[name="q' + (w - 1) + '"]'), i = await rs.evaluateAll(l => l.findIndex(r => r.checked));
      await rs.nth((i + 1) % (await rs.count())).check({ force: true }); }
  }
  ok(await page.evaluate(() => location.hash) === '#/till', '1. passed the cash training, back on the drawer');
  await page.waitForTimeout(300);
  const inF = page.locator('main form:has(button:text-is("Start my drawer"))');
  await inF.locator('input[name="b20"]').fill('5'); await inF.locator('input[name="b10"]').fill('4'); await inF.locator('input[name="b5"]').fill('2');
  await page.waitForTimeout(2500); // the idle save after typing
  await page.evaluate(() => { document.activeElement.blur(); SSApp.keepTyped = true; SSApp.route(); }); await page.waitForTimeout(400); // a sync redraw
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400); // any other redraw
  ok(await formVals('Start my drawer', ['b20', 'b10', 'b5']) === '5,4,2', '1. count-in boxes stay after the training pass and two redraws: ' + await formVals('Start my drawer', ['b20', 'b10', 'b5']));
  await inF.locator('button[type=submit]').click(); await page.waitForTimeout(400);
  for (const t of ['Count without clocking in']) { const x = page.locator('main button', { hasText: t }); if (await x.count()) { await x.click(); await page.waitForTimeout(400); } }
  ok(await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.filter(x => !x.closeAt).length === 1; }), '1. drawer started');
  await page.evaluate(() => { const S = SSApp.state(); S.handbook = S.handbook || {}; const hb = (S.handbook[S.site] = S.handbook[S.site] || {}); hb.awayLog = hb.awayLog || [];
    hb.awayLog.push({ id: 'kw13', sit: 'refund', paid: 'cash', how: 'full', ok: true, amt: 24, at: new Date().toISOString() }); SSApp.save(true); });
  await go('#/till');
  ok(await page.locator('main .crfill').count() === 1, '1. the refund-filled line shows on the count-out');
  const outF = page.locator('main form:has(button:text-is("Finish my drawer"))');
  await page.locator('main input[name="sales"]').fill('100');
  await outF.locator('input[name="b20"]').fill('5'); await outF.locator('input[name="b10"]').fill('2'); await outF.locator('input[name="b5"]').fill('1'); await outF.locator('input[name="b1"]').fill('1');
  await page.waitForTimeout(2500);
  await page.evaluate(() => { document.activeElement.blur(); SSApp.keepTyped = true; SSApp.route(); }); await page.waitForTimeout(400);
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
  ok(await formVals('Finish my drawer', ['b20', 'b10', 'b5', 'b1']) === '5,2,1,1', '1. count-out boxes stay after the refund fill and two redraws: ' + await formVals('Finish my drawer', ['b20', 'b10', 'b5', 'b1']));
  // Total $0.00 with a float: one warning first
  for (const k of ['b20', 'b10', 'b5', 'b1']) await outF.locator('input[name="' + k + '"]').fill('0');
  await clearToasts(); await outF.locator('button:text-is("Finish my drawer")').click(); await page.waitForTimeout(400);
  const zt = (await toasts()) + " " + (await page.locator("main .outsay").allInnerTexts().catch(() => [])).join(" "), still = await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.filter(x => !x.closeAt).length; });
  ok(/Total is \$0\.00, but the drawer starts with \$150\.00/.test(zt) && still === 1, '1. Finish with Total $0.00 warns first and keeps the drawer open: ' + zt.slice(0, 120));
  await shot('keep-w13-drawer');
  await page.evaluate(() => { const S = SSApp.state(); S.till.sites[S.site].sessions = []; Object.keys(localStorage).filter(k => k.startsWith('ss-till-')).forEach(k => localStorage.removeItem(k)); S.tier = 'owner'; SSApp.save(true); });

  // ---------- 2. Today's sales: changing the Day ----------
  const day = n => page.evaluate(n => SSApp.addDays(SSApp.isoDay(new Date()), n), n);
  const d1 = await day(-20), d2 = await day(-19), d3 = await day(-18);
  await page.evaluate(([a, b, c]) => { const S = SSApp.state(); const bx = (S.cashflow = S.cashflow || {}); const st = (bx[S.site] = bx[S.site] || {}); st.days = st.days || {};
    [a, b].forEach(d => delete st.days[d]); st.days[c] = { total: 50, cash: 50 }; SSApp.save(true); }, [d1, d2, d3]);
  await go('#/sales/' + d1);
  const salesF = page.locator('main form:has(input[name="d"])');
  await salesF.locator('input[name="total"]').fill('1190.75'); await salesF.locator('input[name="cash"]').fill('500');
  await clearToasts();
  await salesF.locator('input[name="d"]').fill(d2); await page.waitForTimeout(600);
  const t2 = await page.locator('main form:has(input[name="d"]) input[name="total"]').inputValue(), c2 = await page.locator('main form:has(input[name="d"]) input[name="cash"]').inputValue();
  ok(await page.evaluate(() => location.hash) === '#/sales/' + d2 && t2 === '1190.75' && c2 === '500', '2. the Day changed to an empty day keeps the typed Total and Cash: ' + t2 + ' / ' + c2);
  ok(/came along to/.test(await toasts()) && /Not saved yet/.test(await page.locator('main').innerText()), '2. it says so, and that they are not saved yet');
  await page.locator('main form:has(input[name="d"]) button[type=submit]').click(); await page.waitForTimeout(600);
  const saved = await page.evaluate(([a, b]) => { const S = SSApp.state(), st = S.cashflow[S.site]; return [st.days[a] || null, (st.days[b] || {}).total]; }, [d1, d2]);
  ok(saved[0] === null && saved[1] === 1190.75, '2. Save keeps them on the new day only: ' + JSON.stringify(saved));
  await go('#/sales/' + d1);
  ok(await page.locator('main form:has(input[name="d"]) input[name="total"]').inputValue() === '' && !(await page.locator('main .salesdraft').count()), '2. the first day has no left-over copy after the save');
  // a day already saved keeps its own numbers
  await page.locator('main form:has(input[name="d"]) input[name="total"]').fill('77');
  await page.locator('main form:has(input[name="d"]) input[name="d"]').fill(d3); await page.waitForTimeout(600);
  ok(await page.locator('main form:has(input[name="d"]) input[name="total"]').inputValue() === '50', '2. a day already saved shows its own total, not the typed one');
  await page.evaluate(([a, b, c]) => { const st = SSApp.state().cashflow[SSApp.state().site]; [a, b, c].forEach(d => delete st.days[d]); SSApp.save(true); }, [d1, d2, d3]);

  // ---------- 3. bills: supplier on terms ----------
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow = S.cashflow || {}; const cf = (S.cashflow[S.site] = S.cashflow[S.site] || {}); cf.accounts = cf.accounts || []; cf.bills = cf.bills || [];
    cf.accounts = cf.accounts.filter(a => a.id !== 'kw13'); cf.accounts.push({ id: 'kw13', preset: 'other', name: 'Yarn supplier', who: '', kind: 'vendor', every: 'month', login: '', phone: '', autopay: '?', remind: 5, history: [], made: '2026-12-01' }); SSApp.save(true); });
  await go('#/bills');
  const card = page.locator('main details.billacct', { hasText: 'Yarn supplier' });
  if (!(await card.evaluate(e => e.open))) await card.locator('summary').first().click();
  await card.locator('summary', { hasText: 'Change the details' }).click(); await page.waitForTimeout(200);
  const ct = await card.innerText();
  ok(!/Pay the minimum/.test(ct) && !/Credit limit/.test(ct) && !(await card.locator('input[type=range]').count()), '3. supplier on terms: no "Pay the minimum", "Credit limit" or monthly slider');
  ok(/Amount you owe them/.test(ct) && /Due date/.test(ct), '3. it asks for "Amount you owe them" and "Due date" (w21: one amount)');
  await card.locator('input[aria-label="Amount you owe them ($)"]').click();
  await page.keyboard.type('412.80', { delay: 90 }); await page.keyboard.press('Tab');
  await page.keyboard.type('01252027', { delay: 90 }); await page.keyboard.press('Tab'); await page.waitForTimeout(600);
  const acc = await page.evaluate(() => { const S = SSApp.state(), a = S.cashflow[S.site].accounts.find(x => x.id === 'kw13'); return { min: a.min, due: a.due }; });
  ok(acc.min === 412.8 && acc.due === '2027-01-25', '3. amount then due date, typed one after the other, both kept: ' + JSON.stringify(acc));
  await clearToasts(); await card.locator('button', { hasText: 'Save details' }).click(); await page.waitForTimeout(400);
  ok(/^Saved/.test(await toasts()), '3. Save details says Saved');
  await shot('keep-w13-bills');
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow[S.site].accounts = S.cashflow[S.site].accounts.filter(a => a.id !== 'kw13'); SSApp.save(true); });

  // ---------- 4. store scope on Money and Tax year ----------
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; delete S.booksSite; SSApp.save(true); });
  await go('#/money', 2500);
  const h2 = await page.locator('main .card.thismonth h2').first().innerText().catch(() => '');
  ok(/only$/.test(h2) && h2.includes(await page.evaluate(() => SSApp.site().name)), '4. Money\'s month says which store: ' + h2);
  await go('#/books', 3500);
  const th = await page.evaluate(() => [...document.querySelectorAll('main th')].map(x => x.textContent).filter(t => /Cash left/.test(t)));
  ok(th.includes('Cash left, all stores'), '4. Tax year (all locations) says Cash left is all stores: ' + JSON.stringify(th));
  const sb = page.locator('main .leftscope button');
  ok(await sb.count() === 1, '4. with a way to show this store only');
  if (await sb.count()) { await sb.click(); await page.waitForTimeout(3000);
    ok(await page.evaluate(() => SSApp.state().booksSite === SSApp.state().site) && !(await page.locator('main .leftscope').count()), '4. one tap shows this store, like Money'); }
  await page.evaluate(() => { delete SSApp.state().booksSite; SSApp.save(true); });

  // ---------- 5. laborDetail with no clock-ins ----------
  const ld = await page.evaluate(() => { const S = SSApp.state(), was = S.shifts; S.shifts = undefined;
    try { const r = SSApp.laborDetail('2026-12-01', '2026-12-26'); return 'ok ' + r.cost; } catch (e) { return 'threw ' + e.message; } finally { S.shifts = was; } });
  ok(/^ok 0$/.test(ld), '5. A.laborDetail with no clock-ins: ' + ld);

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
