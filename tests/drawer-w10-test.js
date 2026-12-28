// Wave 10 (Dec 25, bot reports zv332 manager closing alone, zv336 front desk closing on the store tablet; council r127 D):
//   1. no register connected (Shopify has never sent an order): the count-out leaves cash sales empty, says nothing
//      about "Filled from Shopify POS", and Finish never warns "The register says $0.00"
//   2. typed count-out boxes stay through a late register reading and a redraw, even typed right after "Start my drawer"
//   3. store tablet with nobody tapped in: no owner or manager cell number on "I need the owner" or Opening alone
//   4. unticking a checklist step says "Unticked" with Undo, and Undo puts the tick back
//   5. a finished count within the limit has no "Count it again… Still off?" steps
//   6. a person tapped in on the store tablet (not clocked in) is locked out after the store's idle time
// Run: node tests/drawer-w10-test.js [screenshot folder]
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
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-25T16:00:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/home'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(400); };
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.tillCard, null, { timeout: 15000 });
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    SSApp.tillSeedDemo && SSApp.tillSeedDemo(); const st = S.till.sites[S.site]; st.sessions = []; st.allow = 5; st.float = 150;
    S.till.trained[SSApp.me()] = true; SSApp.save(true); });
  // a stand-in database: till_cash answers after `ms`, as it does with no Shopify (synced_to null) or with it
  const stubSb = (synced, ms) => page.evaluate(([sy, ms]) => { window.__demo = window.__demo === undefined ? SSApp.demo : window.__demo; window.__sb = window.__sb || SSApp.sb;
    const stub = () => new Proxy(function () {}, { get: (t, k) => k === 'then' ? undefined : stub(), apply: () => stub() });
    SSApp.demo = false; SSApp.sb = new Proxy({}, { get: (t, k) => k === 'rpc' ? (n => new Promise(r => setTimeout(() => r({ data: n === 'till_cash' ? { cash: 0, orders: 0, synced_to: sy ? new Date().toISOString() : null } : null }), ms))) : stub() }); }, [synced, ms]);
  const unstub = () => page.evaluate(() => { SSApp.demo = window.__demo; SSApp.sb = window.__sb; });
  const openSes = id => page.evaluate(id => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = st.sessions.filter(x => x.closeAt);
    st.sessions.push({ id, site: S.site, who: SSApp.me(), inAt: new Date(Date.now() - 4 * 36e5).toISOString(), inTotal: 150, inCount: {}, inWant: 150, events: [], sales: null, refunds: null });
    localStorage.removeItem('ss-till-out-' + id); SSApp.save(true); }, id);
  const outF = page.locator('main form:has(button:text-is("Finish my drawer"))');

  // ---------- 1. no register connected ----------
  await openSes('w10a'); await stubSb(false, 300); await go('#/till'); await page.waitForTimeout(800);
  const sv = await page.locator('main input[name="sales"]').inputValue(), said = await page.locator('main p[aria-live]').first().innerText();
  ok(sv === '', 'no register: cash sales is left empty to type (' + JSON.stringify(sv) + ')');
  ok(!/Filled from Shopify POS|register \(Shopify POS\) says/.test(said) && /Type it from (Shopify POS|the register's cash report)/.test(said), 'no register: no "Filled from" or "register says" line: ' + said);
  await page.locator('main input[name="sales"]').fill('85');
  await outF.locator('input[name="b100"]').fill('2'); await outF.locator('input[name="b20"]').fill('1'); await outF.locator('input[name="b10"]').fill('1'); await outF.locator('input[name="b5"]').fill('1');
  await clearToasts(); await outF.locator('button:text-is("Finish my drawer")').click(); await page.waitForTimeout(500);
  const t1 = await toasts(), s1 = await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.find(x => x.id === 'w10a'); });
  ok(!/register says/i.test(t1) && s1.closeAt && s1.sales === 85 && !s1.salesFlag && Math.abs(s1.diff) < 0.005, 'no register: the typed $85 finishes balanced, with no "register says" warning or flag: ' + t1.trim().slice(0, 120));
  await unstub();

  // ---------- 5. within the limit: no "count it again" steps ----------
  await page.evaluate(() => { const S = SSApp.state(), x = S.till.sites[S.site].sessions.find(x => x.id === 'w10a'); x.outTotal = 237; x.diff = 2; SSApp.save(true); });
  await go('#/till');
  let m = await page.locator('main').innerText();
  ok(/within the store's \$5\.00 limit/.test(m) && !/Count it again/.test(m) && !/Still off\?/.test(m), 'within the limit: no "Count it again… Still off?" after Finish');
  await clearToasts(); await shot('drawer-w10-within');
  await page.evaluate(() => { const S = SSApp.state(), x = S.till.sites[S.site].sessions.find(x => x.id === 'w10a'); x.outTotal = 225; x.diff = -10; SSApp.save(true); });
  await go('#/till');
  m = await page.locator('main').innerText();
  ok(/Count it again/.test(m), 'over the limit: the steps still show');

  // ---------- 2. typed count-out survives a late reading and redraws ----------
  // a) typed right after "Start my drawer", with the register answering late
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = []; SSApp.save(true); });
  await stubSb(true, 1500); await go('#/till');
  await page.evaluate(() => { const d = document.querySelector('main details.tillinfold'); if (d) d.open = true; }); // fixw35: after 2 PM the count-in waits in a fold
  const inF = page.locator('main form:has(button:text-is("Start my drawer"))');
  await inF.locator('input[name="b20"]').fill('7'); await inF.locator('input[name="b10"]').fill('1');
  await inF.locator('button:text-is("Start my drawer")').click();
  // no wait: the boxes are typed the moment the count-out shows
  await outF.locator('input[name="b20"]').fill('5'); await outF.locator('input[name="b10"]').fill('3'); await outF.locator('input[name="b5"]').fill('3'); await outF.locator('input[name="b1"]').fill('7');
  await page.waitForTimeout(400);
  await page.evaluate(() => SSApp.route()); // any redraw (a sync, a tick elsewhere)
  await page.waitForTimeout(2200); // the register's late answer
  const vals = await outF.evaluate(f => ['b20', 'b10', 'b5', 'b1'].map(k => f.elements[k].value));
  const tot = await outF.locator('p.big b').innerText();
  ok(JSON.stringify(vals) === '["5","3","3","7"]' && tot === '$152.00', 'typed right after Start: the count stays through a redraw and a late reading: ' + JSON.stringify(vals) + ' ' + tot);
  // b) a second redraw after the reading, and a reload of the page
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(2000);
  ok(await outF.locator('p.big b').innerText() === '$152.00', 'still $152.00 after another redraw');
  const said2 = await page.locator('main p[aria-live]').first().innerText();
  ok(/Shopify POS/.test(said2), 'with a register the reading still shows beside the box: ' + said2.slice(0, 80));
  await unstub();
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = []; Object.keys(localStorage).filter(k => k.startsWith('ss-till-')).forEach(k => localStorage.removeItem(k)); SSApp.save(true); });

  // ---------- 4. untick says so, with Undo ----------
  await go('#/checklists/close'); await page.waitForTimeout(300);
  const row = page.locator('main label.checkrow', { hasText: 'Reshelve books left out' }).first();
  await row.locator('input[type=checkbox]').check(); await page.waitForTimeout(300);
  await clearToasts();
  await row.locator('input[type=checkbox]').uncheck(); await page.waitForTimeout(300);
  const tt = await toasts();
  ok(/Unticked: Reshelve books left out/.test(tt) && await page.locator('#toasttray button', { hasText: 'Undo' }).count() === 1, 'untick shows "Unticked" with Undo: ' + tt.trim());
  await clearToasts().catch(() => {});
  await row.locator('input[type=checkbox]').check(); await page.waitForTimeout(200); await row.locator('input[type=checkbox]').uncheck(); await page.waitForTimeout(200);
  await page.locator('#toasttray button', { hasText: 'Undo' }).click(); await page.waitForTimeout(300);
  ok(await row.locator('input[type=checkbox]').isChecked(), 'Undo puts the tick back');
  await page.locator('main label.checkrow', { hasText: 'Reshelve books left out' }).first().locator('input[type=checkbox]').check().catch(() => {});

  // ---------- 3. locked store tablet: no cell numbers ----------
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.openNote = S.shifts.openNote || {}; S.shifts.openNote[S.site] = { key: 'Back door key in the lockbox', text: 'Owner 555-0100 · Manager 555-0111' };
    localStorage.setItem('shop-steady-kiosk', S.site); S.kioskWho = null; SSApp.save(true); });
  await go('#/needowner');
  m = await page.locator('main').innerText();
  ok(!/555-01/.test(m) && /numbers show after you tap your name and PIN/.test(m), 'locked tablet, I need the owner: no cell numbers, and how to see them');
  await clearToasts(); await shot('drawer-w10-needowner');
  // Dec 27 (a10, lock-w17): with nobody tapped in, Checklists (and Opening alone on it) waits behind "Who's working?"
  await go('#/checklists');
  m = await page.locator('main').innerText();
  ok(!/555-01/.test(m) && /#\/kiosk/.test(page.url()) && /Who's working\?/.test(m), 'locked tablet, Checklists: Who\'s working? instead, no numbers');
  const kid = await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.team[S.site].find(x => x.tier === 'staff' && !x.left); S.kioskWho = { id: p.id, n: p.n, at: Date.now() }; SSApp.save(true); return p.id; });
  await go('#/needowner');
  ok(/555-0100/.test(await page.locator('main').innerText()), 'after a PIN tap the numbers show');

  // ---------- 6. idle lock for a tapped-in person nobody clocked in ----------
  await go('#/schedule');
  ok(await page.evaluate(() => !!SSApp.whoNow()), 'tapped in on the store tablet');
  // fixw33 (anchor 21, a10): someone not working (no clock-in) locks after 30 s with no tap, not 2 minutes
  await page.clock.runFor(15000);
  ok(await page.evaluate(() => !!SSApp.whoNow()), 'still tapped in at 0:15');
  await page.clock.runFor(20000);
  const after = await page.evaluate(() => ({ who: SSApp.whoNow(), hash: location.hash, kw: SSApp.state().kioskWho }));
  ok(!after.who && !after.kw && after.hash === '#/kiosk', 'not working: after 30 idle seconds it locks back to "Who\'s working?": ' + JSON.stringify({ hash: after.hash, kw: !!after.kw }));
  await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); SSApp.state().kioskWho = null; SSApp.save(true); });
  void kid;

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
