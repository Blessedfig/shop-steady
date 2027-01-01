// Wave 6 (Dec 24, bot reports zv300 returns-day clerk, zv301 owner, zv302 closing manager, zv304 tablet closer; council r124):
//   1. a logged cash refund stays in "Cash refunds given" after the Shopify reading (it only nets refunds on this window's
//      orders), so the drawer balances; the refund form empties after each log; Undo stops once the drawer is counted out
//   2. Drawer counts "Show: <person>" goes by who worked the day, with one name per person ("Max Ruiz" is "Max")
//   3. after today's count-out the clock card says "Drawer counted out ✓", not "Count the drawer in first"
//   4. the far-off check also offers "Let me retype"
//   5. the closing list shows tonight's safety check with who may do it; on the store tablet a Front desk tap-in can't
//      change how often or drop a safety check
// Run: node tests/drawer-w6-test.js [screenshot folder]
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
  const ready = () => page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.tillMissedCounts && SSApp.upkeepDueLine, null, { timeout: 15000 });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view')); await ready();
  const openD = async (box, t) => { if (await box.evaluate(e => e.tagName === 'DETAILS' && !e.open)) await box.locator(':scope > summary').click(); for (let i = 0; i < 5; i++) { const d = box.locator('details', { has: page.locator('summary:text-is("' + t + '")') }).first();
    if (await d.evaluate(e => e.open)) return; await d.locator('summary').click(); await page.waitForTimeout(300); } };

  // a staff member (Sam's part) and a manager "Max" whose login name is "Max Ruiz"
  const names = await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    SSApp.tillSeedDemo && SSApp.tillSeedDemo(); const st = S.till.sites[S.site]; st.sessions = []; st.missFix = {};
    const team = S.shifts.team[S.site], p = team.find(x => x.tier === 'staff' && !x.left);
    if (!team.some(x => x.n === 'Max')) team.push({ id: 'pmax', n: 'Max', tier: 'manager' });
    const at = (d, h) => new Date('2026-12-' + d + 'T' + h + ':00:00').toISOString();
    S.shifts.punches[S.site] = [{ id: 'm21', pid: p.id, who: p.n, in: at(21, 10), out: at(21, 16), brk: 0 }, { id: 'm22', pid: 'pmax', who: 'Max', in: at(22, 10), out: at(22, 16), brk: 0 }];
    S.till.trained[SSApp.me()] = true; S.till.trained[p.n] = true;
    SSApp.save(true); return { staff: p.n, staffId: p.id, me: SSApp.me() }; });

  // ---------- 1. cash refund: form empties, Shopify reading keeps it, drawer balances, Undo stops ----------
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; location.hash = '#/away/refund'; SSApp.route(); }); await page.waitForTimeout(700);
  const tap = async (g, lab) => { await page.locator('main [role=group][aria-label="' + g + '"] button', { hasText: lab }).first().click(); await page.waitForTimeout(150); };
  await tap('Did they buy it here?', 'Yes'); await tap('How is it?', 'Like new'); await tap('When did they buy it?', 'In the last 30'); await tap('Proof they bought it here?', 'Receipt'); await tap('How did they pay?', 'Cash');
  await page.evaluate(() => { const S = SSApp.state(); S.till.sites[S.site].sessions = [{ id: 'w6', site: S.site, who: SSApp.me(), inAt: new Date(Date.now() - 36e5).toISOString(), inTotal: 150, events: [] }]; SSApp.save(true); });
  await page.fill('main input[aria-label="Amount in dollars"]', '18.99'); await page.locator('main label.f', { hasText: 'Note' }).locator('input').first().fill('cash return, one book');
  await page.locator('main button', { hasText: 'Check my limit' }).first().click(); await page.waitForTimeout(600);
  const left = await page.evaluate(() => [document.querySelector('main input[aria-label="Amount in dollars"]').value, [...document.querySelectorAll('main label.f')].find(l => /Note/.test(l.textContent)).querySelector('input').value]);
  // anchor 4 (a08): the amount and note now stay with their answer (a second tap is caught as the same refund)
  ok(left[0] === '18.99' && left[1] === 'cash return, one book', 'the refund form keeps the amount and note with the answer: ' + JSON.stringify(left));
  ok(/It fills Cash refunds given/.test(await page.locator('main').innerText()), 'the answer still promises the count-out box (now kept)');
  // count-out with Shopify connected: the register says $0.00 (no POS refund in this window)
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; window.__demo = SSApp.demo; window.__sb = SSApp.sb;
    const stub = () => new Proxy(function () {}, { get: (t, k) => k === 'then' ? undefined : stub(), apply: () => stub() });
    SSApp.demo = false; SSApp.sb = new Proxy({}, { get: (t, k) => k === 'rpc' ? (n => new Promise(r => setTimeout(() => r({ data: n === 'till_cash' ? { cash: 0, orders: 0, synced_to: new Date().toISOString() } : null }), 500))) : stub() }); });
  await go('#/till'); await page.waitForTimeout(1200);
  const rf = await page.locator('main input[name="refunds"]').inputValue(), said = await page.locator('main p[aria-live]').first().innerText();
  ok(rf === '18.99', 'after the Shopify reading, Cash refunds given keeps the logged $18.99: ' + rf);
  ok(/Refunds for older sales are not in it/.test(said) && !/after change and cash refunds/.test(said), 'the register line says what its number leaves out: ' + said);
  ok(/Filled from the returns saved today: 1 cash refund /.test(await page.locator('main .crfill').innerText()), 'and says where the refund number came from');
  const outF = page.locator('main form:has(button:text-is("Finish my drawer"))');
  await outF.locator('input[name="b20"]').fill('6'); await outF.locator('input[name="b10"]').fill('1'); await outF.locator('input[name="b1"]').fill('1'); await outF.locator('input[name="c1"]').fill('1');
  await outF.locator('button:text-is("Finish my drawer")').click(); await page.waitForTimeout(500);
  const ses = await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.find(x => x.id === 'w6'); });
  ok(ses.closeAt && ses.refunds === 18.99 && Math.abs(ses.diff) < 0.005, '$131.01 counted (150 - 18.99) is balanced, not $18.99 short: diff ' + ses.diff);
  await page.evaluate(() => { SSApp.demo = window.__demo; SSApp.sb = window.__sb; });
  // Undo is gone once the refund is in a finished count
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/away/refund'; SSApp.route(); }); await page.waitForTimeout(600);
  ok(await page.locator('main button', { hasText: /Undo/ }).count() === 0 && /in the drawer count/i.test(await page.locator('main').innerText()), 'after the count-out: no Undo, it says it is in the drawer count');  // fixp17 (p39): the card opens clean; the list says it
  await page.evaluate(() => { location.hash = '#/away/coupon'; SSApp.route(); }); await page.waitForTimeout(500);
  const dl = await page.locator('main section[aria-label="What you asked or decided today"]').innerText();
  ok(!/Undo \$18\.99/.test(dl) && /· in the drawer count/.test(dl), 'the "decided today" list has no Undo for it either: ' + dl.replace(/\s+/g, ' ').slice(0, 160));

  // ---------- 3. the clock card after today's count-out ----------
  await page.evaluate(() => { SSApp.state().tier = 'owner'; });
  const tc = await page.evaluate(me => SSApp.tillCard(me, true).textContent, names.me);
  ok(/Drawer counted out ✓/.test(tc) && /balanced/.test(tc) && !/Count the drawer in first/.test(tc), 'after the count-out the card says "Drawer counted out ✓": ' + tc);
  const tc2 = await page.evaluate(n => SSApp.tillCard(n).textContent, names.staff);
  ok(/Count the drawer in first|cash training/i.test(tc2), 'someone who did not count out still gets the count-in prompt');

  // ---------- 2. Drawer counts by who worked, one name per person ----------
  await page.evaluate(n => { const S = SSApp.state(), st = S.till.sites[S.site], by = 'Max Ruiz';
    st.sessions.push({ id: 'w6b', site: S.site, who: by, inAt: '2026-12-23T10:00:00.000Z', inTotal: 150, closeAt: '2026-12-23T16:00:00.000Z', outTotal: 150, sales: 0, refunds: 0, expected: 150, diff: 0, events: [] });
    st.missFix = { '2026-12-21': [{ kind: 'late', amt: 412.35, why: 'counted the envelope', by, at: new Date().toISOString() }], '2026-12-22': [{ kind: 'reason', why: 'cash stayed in the safe', by, at: new Date().toISOString() }] };
    SSApp.save(true); }, names.staff);
  await go('#/drawerlog');
  const opts = await page.locator('main select[aria-label="Whose counts"] option').allInnerTexts();
  ok(!opts.includes('Max Ruiz') && opts.filter(x => x === 'Max').length === 1, 'one name per person in the picker (no "Max Ruiz"): ' + JSON.stringify(opts));
  await go('#/drawerlog/' + encodeURIComponent(names.staff));
  const sv = await page.locator('main').innerText();
  ok(/412\.35/.test(sv) && /worked by/.test(sv), 'Show: ' + names.staff + ' lists the late count for the day they worked (typed by Max)');
  ok(!/cash stayed in the safe/.test(sv), 'and not Max\'s reason for a day Max worked');
  await go('#/drawerlog/Max');
  const mv = await page.locator('main').innerText();
  ok(/cash stayed in the safe/.test(mv) && /Counted in \$150\.00 \(by Max Ruiz\)/.test(mv), 'Show: Max has the count saved under the login name "Max Ruiz", and Max\'s reason');
  // Dec 27 (a06): Show lists the counts a person made too, so Max sees the late count Max typed (it still says who worked)
  ok(/412\.35/.test(mv) && /worked by/.test(mv), 'Show: Max lists the late count Max made for the other person\'s day');
  await clearToasts(); await shot('drawer-w6-show');

  // ---------- 4. far-off check: "Let me retype" ----------
  await page.evaluate(() => { const S = SSApp.state(); S.till.sites[S.site].missFix = {}; SSApp.save(true); });
  await go('#/drawerlog');
  const d1 = page.locator('main .missday[data-day="2026-12-22"]');
  await openD(d1, 'Add a late count');
  await d1.locator('input[aria-label="Cash counted ($)"]').fill('1755'); await d1.locator('input[type=text]').first().fill('counted the envelope');
  await d1.locator('button:text-is("Add the late count")').click(); await page.waitForTimeout(300);
  const ask = d1.locator('.oddask');
  ok(await ask.locator('button', { hasText: 'Let me retype' }).count() === 1 && await ask.locator('button', { hasText: /^Yes, / }).count() <= 1, 'the far-off check offers "Let me retype" next to one guess');
  await clearToasts(); await shot('drawer-w6-retype');
  await ask.locator('button', { hasText: 'Let me retype' }).click(); await page.waitForTimeout(200);
  const after = await page.evaluate(() => { const S = SSApp.state(); return { saved: !!(S.till.sites[S.site].missFix || {})['2026-12-22'] }; });
  ok(!after.saved && await d1.locator('.oddask').count() === 0 && await d1.locator('input[aria-label="Cash counted ($)"]').inputValue() === '', 'retype: nothing saved, the box is empty to type again');

  // ---------- 5. closing list: tonight's safety check, and who may do it ----------
  await page.evaluate(() => { const S = SSApp.state(); S.upkeep = S.upkeep || {}; const x = S.upkeep[S.site] = S.upkeep[S.site] || {}; x.done = x.done || {}; x.off = {};
    x.done.smoke = { d: '2026-11-20', by: 'someone' }; S.tier = 'staff'; SSApp.save(true); });
  const line = await page.evaluate(() => { const e = SSApp.upkeepDueLine('close'); return e ? e.textContent : ''; });
  ok(/Safety checks? due tonight/.test(line) && /Test the smoke and CO alarms/.test(line) && /Who: shift lead or above/.test(line), 'the closing list names tonight\'s alarm test and who may do it: ' + line.slice(0, 200));
  const open = await page.evaluate(() => { const e = SSApp.upkeepDueLine('open'); return e ? e.textContent : ''; });
  ok(!/due tonight/.test(open), 'the opening list has no "due tonight" box');
  // store tablet: a Front desk tap-in can't change or drop a safety check; a manager's tap-in can
  await page.evaluate(id => { const S = SSApp.state(); localStorage.setItem('shop-steady-kiosk', S.site); S.tier = 'owner'; S.kioskWho = { id, n: S.shifts.team[S.site].find(x => x.id === id).n, at: Date.now() }; SSApp.save(true); }, names.staffId);
  await go('#/upkeep/smoke');
  const smoke = page.locator('main details[data-task="smoke"]').first();
  ok(await smoke.locator('.up-locked').count() === 1 && await smoke.locator('button', { hasText: 'We don\'t have this' }).count() === 0 && await smoke.locator('select').count() === 0, 'tablet, Front desk: the safety check is locked for a manager');
  await clearToasts(); await shot('drawer-w6-locked');
  await page.evaluate(() => { const S = SSApp.state(); S.kioskWho = { id: 'pmax', n: 'Max', at: Date.now() }; SSApp.save(true); });
  await go('#/upkeep/smoke');
  ok(await page.locator('main details[data-task="smoke"]').first().locator('button', { hasText: 'We don\'t have this' }).count() === 1, 'tablet, a manager tapped in: the choices are there');
  await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); const S = SSApp.state(); S.kioskWho = null; SSApp.save(true); });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
