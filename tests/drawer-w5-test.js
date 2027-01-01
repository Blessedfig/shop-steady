// Wave 5 (Dec 24, bot reports zv292 owner, zv291 covering manager, zv289 clerk on returns day; council r123):
//   1. a late count far off ("$21,250.00" for "$212.50") asks "Did you mean $212.50?" first; "Correct this count" keeps the
//      first number, who and why; "net unknown" (not "even") with no sales to compare; past the limit it is on Today
//   2. Drawer counts lists each of the last 7 days: counted, missing, reason given, or nobody worked
//   3. the refund helper asks how they paid; a cash refund fills "Cash refunds given" at count-out; Undo says amount and time
// Run: node tests/drawer-w5-test.js [screenshot folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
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
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-24T12:00:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/home'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(400); };
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  const ready = () => page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.tillMissedCounts && SSApp.daySales, null, { timeout: 15000 });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view')); await ready();
  // a redraw can land just after a tap: open the fold until it stays open
  const openD = async (box, t) => { if (await box.evaluate(e => e.tagName === 'DETAILS' && !e.open)) await box.locator(':scope > summary').click(); for (let i = 0; i < 5; i++) { const d = box.locator('details', { has: page.locator('summary:text-is("' + t + '")') }).first();
    if (await d.evaluate(e => e.open)) return; await d.locator('summary').click(); await page.waitForTimeout(300); } };
  const missFix = () => page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].missFix || {}; });

  // A staff member worked Dec 21 and Dec 22 with no count; nobody worked Dec 23; no shift counts at all.
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    SSApp.tillSeedDemo && SSApp.tillSeedDemo(); const st = S.till.sites[S.site]; st.sessions = []; st.missFix = {};
    const p = S.shifts.team[S.site].find(x => x.tier === 'staff'), at = (d, h) => new Date('2026-12-' + d + 'T' + h + ':00:00').toISOString();
    S.shifts.punches[S.site] = [21, 22].map(d => ({ id: 'm' + d, pid: p.id, who: p.n, in: at(d, 10), out: at(d, 16), brk: 0 }));
    (S.cashflow = S.cashflow || {})[S.site] = Object.assign((S.cashflow || {})[S.site] || {}, { days: {} }); SSApp.save(true); });

  // ---------- 2. the last 7 days ----------
  await go('#/drawerlog');
  const week = page.locator('main .drawerweek li.weekday');
  ok(await week.count() === 7, 'Drawer counts lists 7 days (' + await week.count() + ')');
  const dayT = d => page.locator('main .drawerweek li[data-day="' + d + '"]').innerText();
  ok(/Nobody worked/.test(await dayT('2026-12-23')) && /no drawer was needed/.test(await dayT('2026-12-23')), 'yesterday (nobody clocked in) is listed: ' + await dayT('2026-12-23'));
  ok(/Missing/.test(await dayT('2026-12-22')) && /worked, nobody counted/.test(await dayT('2026-12-22')), 'a worked day with no count says Missing: ' + await dayT('2026-12-22'));
  const empty = await page.locator('main .card').first().innerText();
  ok(!/No drawer counted out yet/.test(empty) && /The last 7 days are below/.test(empty), 'no more "No drawer counted out yet": ' + empty.replace(/\s+/g, ' ').slice(0, 160));
  await clearToasts(); await shot('drawer-w5-week');

  // ---------- 1a. a late count far off asks first ----------
  const d1 = page.locator('main .missday[data-day="2026-12-22"]');
  await openD(d1, 'Add a late count');
  await d1.locator('input[aria-label="Cash counted ($)"]').fill('21250'); await d1.locator('input[type=text]').first().fill('counted the deposit envelope');
  await d1.locator('button:text-is("Add the late count")').click(); await page.waitForTimeout(300);
  const ask = d1.locator('.oddask');
  ok(await ask.count() === 1 && /Did you mean \$212\.50\?/.test(await ask.innerText()), 'asks "Did you mean $212.50?": ' + (await ask.innerText().catch(() => '')).replace(/\s+/g, ' '));
  ok(!(await missFix())['2026-12-22'], 'nothing saved before the answer');
  await clearToasts(); await shot('drawer-w5-didyoumean');
  await ask.locator('button', { hasText: 'Yes, $212.50' }).click(); await page.waitForTimeout(300);
  let mf = await missFix();
  ok(mf['2026-12-22'] && mf['2026-12-22'][0].amt === 212.5, '"Yes" saves $212.50');
  // the other day: keep the big number on purpose, then correct it
  await go('#/drawerlog');
  const d2 = page.locator('main .missday[data-day="2026-12-21"]');
  await openD(d2, 'Add a late count');
  await d2.locator('input[aria-label="Cash counted ($)"]').fill('21250'); await d2.locator('input[type=text]').first().fill('envelope in the safe');
  await d2.locator('button:text-is("Add the late count")').click(); await page.waitForTimeout(300);
  await d2.locator('.oddask button', { hasText: 'is right' }).click(); await page.waitForTimeout(300);
  mf = await missFix();
  ok(mf['2026-12-21'] && mf['2026-12-21'][0].amt === 21250, '"No, it is right" keeps the typed number');
  // ---------- 1c. net unknown with no sales ----------
  let sum = await page.locator('main .drawersum').innerText();
  ok(/net unknown/.test(sum) && !/even/.test(sum), 'no sales to compare: "net unknown": ' + sum);
  // ---------- 1b. correct this count, keeping the first number ----------
  const it = page.locator('main .drawerlog .lateitem', { hasText: '21,250.00' });
  await openD(it, 'Correct this count');
  await it.locator('input[type=number]').fill('212.50'); await it.locator('input[type=text]').fill('typo, missed the dot');
  await it.locator('button:text-is("Add the correction")').click(); await page.waitForTimeout(300);
  mf = await missFix();
  const fx = mf['2026-12-21'][0];
  ok(fx.amt === 212.5 && fx.fixes && fx.fixes[0].was === 21250 && fx.fixes[0].now === 212.5 && fx.fixes[0].by && fx.fixes[0].why === 'typo, missed the dot', 'the correction keeps the first number, who and why: ' + JSON.stringify(fx.fixes));
  ok(/Corrected .*\$21,250\.00 → \$212\.50 \(typo, missed the dot\)/.test(await page.locator('main .drawerlog').innerText()), 'the history shows on the count');
  await clearToasts(); await shot('drawer-w5-corrected');
  // ---------- 1d. past the limit: on Today until reviewed ----------
  await page.evaluate(() => { const S = SSApp.state(); S.cashflow[S.site].days['2026-12-22'] = { total: 100, cash: 30 }; SSApp.save(true); });
  await go('#/drawerlog');
  sum = await page.locator('main .drawersum').innerText();
  ok(/1 past the \$5\.00 limit/.test(sum) && /late count not known/.test(sum), 'with sales typed for one day: over/short known, the other not: ' + sum);
  const needT = () => page.evaluate(() => SSAreas.needsList().map(x => x.t).join(' | '));
  ok(/Drawer: 1 count (short|over or short) past the limit/.test(await needT()), 'Today\'s Needs you has the late count past the limit: ' + await needT());
  await go('#/drawerlog');
  const rv = page.locator('main .drawerlog .lateitem', { hasText: 'should be' });
  await rv.locator('input[aria-label="What happened"]').fill('talked it through'); await rv.locator('button:text-is("Mark reviewed")').click(); await page.waitForTimeout(300);
  ok(!/past the limit/.test(await needT()), 'marked reviewed: off Today');
  ok(/Counted/.test(await (async () => { await go('#/drawerlog'); return dayT('2026-12-22'); })()), 'the 7-day list says Counted for the late-counted day');

  // ---------- 3. refund helper: how they paid, cash refund to count-out, Undo labels ----------
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.till.trained[SSApp.me()] = true; // pass 8: only cash handed over counts, so the clerk is trained and the drawer open
    S.till.sites[S.site].sessions = [{ id: 'w5', site: S.site, who: SSApp.me(), inAt: new Date(Date.now() - 36e5).toISOString(), inTotal: 150, events: [] }]; SSApp.save(true); location.hash = '#/away/refund'; SSApp.route(); }); await page.waitForTimeout(700);
  const tap = async (g, lab) => { await page.locator('main [role=group][aria-label="' + g + '"] button', { hasText: lab }).first().click(); await page.waitForTimeout(150); };
  ok(await page.locator('main [role=group][aria-label="How did they pay?"] button').count() === 3, 'the refund helper asks how they paid (3 choices)');
  await tap('Did they buy it here?', 'Yes'); await tap('How is it?', 'Like new'); await tap('When did they buy it?', 'In the last 30'); await tap('Proof they bought it here?', 'Receipt'); await tap('How did they pay?', 'Cash');
  ok(/Full refund,? in cash/.test(await page.locator('main').innerText()), 'the answer says "Full refund in cash"'); // anchor 4: the answer line leads
  const rec = async v => { await page.fill('main input[aria-label="Amount in dollars"]', v); await page.locator('main label.f', { hasText: 'Note' }).locator('input').first().fill('book ' + v);
    await page.locator('main button', { hasText: 'Check my limit' }).first().click(); await page.waitForTimeout(1700); };
  await rec('18.99'); await page.clock.fastForward(60000); await rec('6.50');
  const log = await page.evaluate(() => { const S = SSApp.state(); return S.handbook[S.site].awayLog.filter(x => x.sit === 'refund').map(x => [x.amt, x.paid, x.how, x.ok]); });
  ok(log.length === 2 && log.every(x => x[1] === 'cash' && x[2] === 'full' && x[3]), 'logged with how they paid: ' + JSON.stringify(log));
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/away'; SSApp.route(); }); await page.waitForTimeout(500);
  const undos = await page.locator('main button', { hasText: 'Undo' }).allInnerTexts();
  ok(undos.length === 2 && undos[0] !== undos[1] && undos.every(t => /Undo (this )?\$\d+\.\d\d \(\d/.test(t)), 'each Undo says the amount and time: ' + JSON.stringify(undos));
  // count-out: the two cash refunds fill the box
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; S.till.trained[SSApp.me()] = true;
    S.till.sites[S.site].sessions = [{ id: 'w5', site: S.site, who: SSApp.me(), inAt: new Date(Date.now() - 36e5).toISOString(), inTotal: 150, events: [] }]; SSApp.save(true); });
  await go('#/till');
  const rf = await page.locator('main input[name="refunds"]').inputValue();
  ok(rf === '25.49', 'Cash refunds given is filled with the cash refunds logged this shift: ' + rf);
  ok(/Filled from the returns saved today: 2 cash refunds/.test(await page.locator('main .crfill').innerText()), 'and says where it came from');
  await page.locator('main input[name="refunds"]').fill('18.99');
  ok(await page.locator('main input[name="refunds"]').inputValue() === '18.99', 'still editable');
  await clearToasts(); await shot('drawer-w5-refunds');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
