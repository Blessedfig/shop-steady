// Run: node tests/drawer2-w25-test.js [screenshot folder]
// Round 25 drawer and clock trust (Dec 27, bot reports a10, a11, a12), in the demo:
//   1. "Clock out now" after a count-out clocks out through the same function as Home's Clock out: on the store tablet
//      it clocks out, locks and says "Clocked out at … Locked."; on a phone it clocks out and goes Home. Home's tablet
//      Clock out and the checklist's Clock out step still clock out.
//   2. On the store tablet a recount of a finished count-out needs the counter's (or a manager's) PIN, and a big change
//      asks "Change $2.00 over to $62.50 short?" first. The first count is kept. A tap-in stamped in the future times out.
//   3. Safety checks: a lead check shows "Left for a shift lead, manager or owner" (no Done) to front desk; a row marked
//      Done stays in place as one line with Undo, and Undo puts it back.
//   4. Typed count-out boxes after an unlock are never written over by the lock draft.
//   5. Count-out: the cash sales box and bill boxes first, "How to read the register ›" folded, one wording.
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
  const page = await c.newPage(); const errs = [], dialogs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  let answer = true; page.on('dialog', d => { dialogs.push(d.message()); answer ? d.accept() : d.dismiss(); });
  await page.clock.install({ time: new Date('2026-12-28T18:00:00') }); // a Monday evening
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(700); };
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.tillCard, null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  // a staff person with a PIN, a finished balanced count-out closed by them, and an open clock-in
  const P = await page.evaluate(async () => { const S = SSApp.state(), site = S.site; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const T = S.shifts.team[site].filter(p => !p.left && !p.leaving), st = T.find(p => p.tier === 'staff'), mg = T.find(p => p.tier === 'manager');
    st.pinHash = await SSShifts.hashPin(site, '2580'); mg.pinHash = await SSShifts.hashPin(site, '1357');
    SSApp.tillSeedDemo && SSApp.tillSeedDemo(); S.till.trained[st.n] = true; S.till.trained[SSApp.me()] = true; SSApp.save(true);
    return { id: st.id, n: st.n, mgr: mg.n }; });
  const setup = (closed, diff) => page.evaluate(([P, closed, diff]) => { const S = SSApp.state(), site = S.site, t = S.till.sites[site]; t.allow = 5; t.float = 150;
    const at = new Date(Date.now() - 2 * 60000).toISOString(), inAt = new Date(Date.now() - 5 * 36e5).toISOString();
    t.sessions = [Object.assign({ id: 'w25s', site, who: P.n, inAt, inTotal: 150, inCount: {}, inWant: 150, events: [], sales: null, refunds: null },
      closed ? { sales: 100, refunds: 0, outTotal: 250 + diff, expected: 250, diff, closeAt: at, closedBy: P.n, left: 150, toSafe: 100 + diff } : {})];
    S.shifts.punches[site] = [{ id: 'w25p', pid: P.id, who: P.n, in: inAt, out: null, brk: 0, via: 'tablet' }];
    Object.keys(localStorage).filter(k => k.startsWith('ss-till-') || k === 'ss-lockdraft' || k === 'ss-lockback').forEach(k => localStorage.removeItem(k));
    SSApp.save(true); }, [P, closed, diff]);
  const kiosk = on => page.evaluate(([on, P]) => { const S = SSApp.state(); if (on){ localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = { id: P.id, n: P.n, at: Date.now(), since: Date.now() }; }
    else { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); S.kioskWho = null; delete S.tapId; delete S.ownTier; } SSApp.save(true); }, [on, P]);
  const punchOut = () => page.evaluate(() => { const S = SSApp.state(); return (S.shifts.punches[S.site].find(p => p.id === 'w25p') || {}).out || null; });

  // ---------- 1. Clock out now on the store tablet ----------
  await step('1', async () => {
    await setup(true, 0); await kiosk(true);
    await page.evaluate(() => sessionStorage.setItem('ss-till-back', JSON.stringify({ h: '#/home', at: Date.now() })));
    await go('#/till', 'staff');
    const btn = page.locator('main button.clockoutnow');
    ok(await btn.count() === 1, '1. after the count-out the store tablet shows "Clock out now"');
    await clearToasts(); await btn.click(); await page.waitForTimeout(600); if (await page.locator('main .stepsask').count()) { await page.locator('main .stepsask button', { hasText: 'Clock out, ' }).click(); await page.waitForTimeout(600); } // w28: closing steps not done are asked first
    const st = await page.evaluate(() => ({ kw: SSApp.state().kioskWho, hash: location.hash }));
    const t = await toasts();
    ok(!!(await punchOut()), '1. tablet: Clock out now clocks out (the punch has an end time)');
    ok(!st.kw && st.hash === '#/kiosk', '1. tablet: it locks back to "Who\'s working?" (' + st.hash + ')');
    ok(/Clocked out at .*Locked\./.test(t), '1. tablet: "Clocked out at … Locked." (Undo for 10 s since fixw33): ' + t.trim().slice(0, 100));
    // Home's Clock out on the tablet goes through the same function
    await setup(false, 0); await kiosk(true); await go('#/home', 'staff');
    const ho = page.locator('main .homeout button', { hasText: 'Clock out' });
    if (await ho.count()) { await clearToasts(); await ho.click(); await page.waitForTimeout(600);
      ok(/Your drawer is still open/.test(await page.locator('main').innerText()) && !(await punchOut()), '1. Home Clock out with the drawer still open asks first (not clocked out yet)');
      await page.locator('main .drawerask button', { hasText: 'Clock out anyway' }).click(); await page.waitForTimeout(600);
      ok(!!(await punchOut()) && /Locked\./.test(await toasts()) && !(await page.evaluate(() => SSApp.state().kioskWho)), '1. Home: Clock out anyway clocks out and locks');
    } else ok(false, '1. Home shows the tablet Clock out');
    await kiosk(false);
  });

  // ---------- 1b. on a phone: the same button clocks out and goes Home; the checklist step clocks out ----------
  await step('1b', async () => {
    const me = await page.evaluate(() => { const S = SSApp.state(); S.tier = 'lead'; SSApp.save(true); const n = SSShifts.meName(); return S.shifts.team[S.site].find(p => p.n === n) || null; });
    if (!me) return ok(false, '1b. the demo staff login has a clock card');
    const P2 = { id: me.id, n: me.n };
    await page.evaluate(P2 => { const S = SSApp.state(), site = S.site, t = S.till.sites[site], at = new Date(Date.now() - 60000).toISOString(), inAt = new Date(Date.now() - 5 * 36e5).toISOString();
      t.sessions = [{ id: 'w25q', site, who: SSApp.me(), inAt, inTotal: 150, inCount: {}, inWant: 150, events: [], sales: 100, refunds: 0, outTotal: 250, expected: 250, diff: 0, closeAt: at, closedBy: SSApp.me(), left: 150, toSafe: 100 }];
      S.till.trained[P2.n] = true; S.shifts.punches[site] = [{ id: 'w25p', pid: P2.id, who: P2.n, in: inAt, out: null, brk: 0, via: 'phone' }]; SSApp.save(true);
      sessionStorage.setItem('ss-till-back', JSON.stringify({ h: '#/home', at: Date.now() })); }, P2);
    await go('#/till', 'lead');
    const btn = page.locator('main button.clockoutnow');
    ok(await btn.count() === 1, '1b. phone: "Clock out now" shows after the count-out');
    await clearToasts(); await btn.click(); await page.waitForTimeout(700); if (await page.locator('main .stepsask').count()) { await page.locator('main .stepsask button', { hasText: 'Clock out, ' }).click(); await page.waitForTimeout(700); } // w28: closing steps not done are asked first
    ok(!!(await punchOut()) && /#\/home/.test(page.url()) && /Clocked out at/.test(await toasts()), '1b. phone: it clocks out, goes Home and says "Clocked out at …": ' + (await toasts()).trim().slice(0, 80));
    // the checklist's Clock out step does the real clock-out too
    await page.evaluate(P2 => { const S = SSApp.state(); S.shifts.punches[S.site] = [{ id: 'w25p', pid: P2.id, who: P2.n, in: new Date(Date.now() - 4 * 36e5).toISOString(), out: null, brk: 0, via: 'phone' }]; S.shifts.checks = {}; SSApp.save(true); }, P2);
    await go('#/checklists', 'lead');
    const seg = page.locator('main .seg button[data-part="close"]'); if (await seg.count()) { await seg.click(); await page.waitForTimeout(300); }
    const row = page.locator('main label.checkrow', { hasText: /^Clock out/ }).first();
    if (await row.count()) { await clearToasts(); await row.locator('input[type=checkbox]').check(); await page.waitForTimeout(500);
      ok(!!(await punchOut()) && /Clocked out\. Thanks/.test(await toasts()), '1b. the checklist\'s Clock out step clocks out: ' + (await toasts()).trim().slice(0, 80));
    } else ok(false, '1b. the closing list has a Clock out step');
  });

  // ---------- 2. recount on the store tablet ----------
  await step('2', async () => {
    await setup(true, 2); await kiosk(true); // still on the clock: the recount closes at the counter's clock-out (w27, a10)
    await go('#/till', 'staff');
    const rc = page.locator('main details.recountout');
    ok(await rc.count() === 1, '2. the closer, tapped in, sees "Typed it wrong? Recount"');
    await rc.locator('summary').click(); await rc.locator('input').fill('187.50');
    answer = false; dialogs.length = 0;
    await rc.locator('button', { hasText: 'Save the recount' }).click(); await page.waitForTimeout(300);
    ok(dialogs[0] === 'Change $2.00 over to $62.50 short?', '2. a big change asks first: ' + JSON.stringify(dialogs[0]));
    const s0 = () => page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions[0]; });
    ok((await s0()).outTotal === 252 && !(await s0()).recountOut, '2. "Cancel" keeps the count as it was');
    answer = true;
    await rc.locator('button', { hasText: 'Save the recount' }).click(); await page.waitForTimeout(300);
    const box = page.locator('main .cl-offask');
    ok(await box.count() === 1 && /or a manager types their PIN/.test(await box.innerText()) && (await s0()).outTotal === 252, '2. on the store tablet it asks for the PIN before saving');
    const pad = async pin => { for (const k of pin) await box.locator('.pinkeys button[aria-label="' + k + '"]').click(); await box.locator('.pinkeys button[aria-label="Enter"]').click(); await page.waitForTimeout(500); };
    await pad('4321'); // (the demo owner's PIN is 9999)
    ok((await s0()).outTotal === 252, '2. a wrong PIN saves nothing ' + (await toasts()) + ' box:' + (await box.count()) + ' rc:' + (await rc.count()));
    if (!(await box.count())) { // the wrong-PIN count saves and redraws: tap Save again
      if (!(await rc.evaluate(d => d.open))) await rc.locator('summary').click();
      await rc.locator('input').fill('187.50'); await rc.locator('button', { hasText: 'Save the recount' }).click(); await page.waitForTimeout(300); }
    await pad('2580');
    const s = await s0();
    ok(s.outTotal === 187.5 && s.diff === -62.5 && s.recountOut && s.recountOut.was === 252, '2. the counter\'s PIN saves it, and the first count is kept: ' + JSON.stringify(s.recountOut));
    await shot('drawer2-recount');
    // the owner's view still shows the first count
    await kiosk(false); await go('#/drawerlog', 'owner');
    ok(/first count-out was \$252\.00/.test(await page.locator('main').innerText()), '2. the owner sees the first count');
    // the idle lock goes by real time: a tap-in stamped in the future is not open for good
    const fut = await page.evaluate(P => { localStorage.setItem('shop-steady-kiosk', SSApp.state().site); SSApp.state().kioskWho = { id: P.id, n: P.n, at: Date.now() + 36e5 };
      const r = SSApp.whoNow(); SSApp.state().kioskWho = { id: P.id, n: P.n, at: Date.now() }; const r2 = SSApp.whoNow(); localStorage.removeItem('shop-steady-kiosk'); SSApp.state().kioskWho = null; return { fut: !!r, now: !!r2 }; }, P);
    ok(!fut.fut && fut.now, '2. a tap-in stamped an hour ahead counts as timed out; a fresh one does not: ' + JSON.stringify(fut));
  });

  // ---------- 3. safety checks ----------
  await step('3', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; S.upkeep = S.upkeep || {};
      S.upkeep[S.site] = { done: { smoke: { d: '2026-10-01', by: 'Sample' }, extmonth: { d: '2026-10-01', by: 'Sample' }, emlights: { d: '2026-10-01', by: 'Sample' }, exits: { d: '2026-12-20', by: 'Sample' } }, hist: {}, every: {}, off: {}, left: {} };
      S.shifts.checks = {}; SSApp.save(true); });
    await go('#/checklists', 'staff');
    const seg = page.locator('main .seg button[data-part="close"]'); if (await seg.count()) { await seg.click(); await page.waitForTimeout(300); }
    const sb = page.locator('main .up-safety');
    const lead = sb.locator('p', { hasText: 'Test the smoke and CO alarms' }).first();
    const lt = await lead.innerText().catch(() => '');
    ok(/Who: shift lead or above/.test(lt) && await lead.locator('button', { hasText: /^Done$/ }).count() === 0, '3. front desk: the lead check reads "Left for a shift lead, manager or owner", no Done: ' + lt.replace(/\s+/g, ' '));
    const mine = await page.evaluate(() => [...document.querySelectorAll('main .up-safety p')].map(p => p.textContent).find(t => /You can do this one/.test(t)) || '');
    const mineName = (mine.match(/^(.*?)(?:\.| You)(?: ·)? Who:/) || [])[1]; // fixw37: a "You" tag by the name; round 39: " · Who:" after it
    if (mineName) {
      const before = await page.evaluate(() => [...document.querySelectorAll('main .up-safety .small > p')].map(p => p.textContent.slice(0, 18)));
      await sb.locator('button[aria-label="Done: ' + mineName + '"]').click(); await page.waitForTimeout(300);
      const after = await page.evaluate(() => [...document.querySelectorAll('main .up-safety .small > p')].map(p => p.textContent.slice(0, 18)));
      const i0 = before.findIndex(t => mineName.startsWith(t.slice(0, 10))), i1 = after.findIndex(t => t.startsWith('✓ ' + mineName.slice(0, 8)));
      ok(i0 >= 0 && i0 === i1, '3. the row marked Done stays in its place (' + i0 + ' → ' + i1 + ')');
      const dr = sb.locator('p.up-done', { hasText: mineName }).first();
      ok(await dr.locator('button', { hasText: 'Undo' }).count() === 1, '3. the done row has Undo');
      await shot('drawer2-safety');
      await dr.locator('button', { hasText: 'Undo' }).click(); await page.waitForTimeout(300);
      ok(await sb.locator('button[aria-label="Done: ' + mineName + '"]').count() === 1, '3. Undo puts the check back to do');
      await sb.locator('button[aria-label="Done: ' + mineName + '"]').click(); await page.waitForTimeout(300);
      await page.clock.runFor(125000); await go('#/checklists', 'staff');
      ok(await page.locator('main .up-safety p.up-done', { hasText: mineName }).locator('button', { hasText: 'Undo' }).count() === 0, '3. after 2 minutes there is no Undo');
    } else ok(false, '3. a check front desk can do is on the list: ' + mine);
  });

  // ---------- 4, 5. count-out after an unlock, and its layout ----------
  await step('4', async () => {
    await setup(false, 0); await page.evaluate(() => { const S = SSApp.state(); S.upkeep[S.site].done.exits = { d: '2026-12-28', by: 'x' }; SSApp.save(true); });
    await kiosk(true);
    // the person was typing when the tablet locked: the count's own draft and the lock draft both hold numbers
    await page.evaluate(P => { localStorage.setItem('ss-till-out-w25s', JSON.stringify({ b20: '5' }));
      localStorage.setItem('ss-lockdraft', JSON.stringify({ id: P.id, hash: '#/till/out', vals: { 'Finish my drawer: b20#1': '5', 'Finish my drawer: b10#1': '3', 'Finish my drawer: b5#1': '1' }, at: Date.now() })); }, P);
    await go('#/till/out', 'staff');
    const f = page.locator('main form:has(button:text-is("Finish my drawer"))');
    await f.locator('input[name="b10"]').fill('7'); await f.locator('input[name="b1"]').fill('4');
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400); await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
    const vals = await f.evaluate(fm => ['b20', 'b10', 'b5', 'b1'].map(k => fm.elements[k].value));
    ok(JSON.stringify(vals) === '["5","7","1","4"]', '4. typed boxes stay as typed through redraws after the unlock: ' + JSON.stringify(vals));
    // 5. layout
    const order = await page.evaluate(() => { const card = [...document.querySelectorAll('main h2')].find(x => x.textContent === 'Count the drawer out').parentNode;
      const els = [...card.querySelectorAll('input[name=sales], input[name=b100], details.readreg, input[name=outnote], button[type=submit]')];
      return els.map(e => e.name || (e.tagName === 'BUTTON' ? e.type : e.className)); });
    ok(order.join(',') === 'sales,small wherecash readreg,b100,outnote,submit', '5. cash sales box first, the fold, then the bills, the note and Finish: ' + order.join(','));
    const lab = await page.locator('main label:has(input[name=sales])').innerText();
    ok(/^Cash sales for your shift, since \d+:\d\d [AP]M \(\$\)/.test(lab), '5. one wording from how the cash is worked out: ' + lab);
    const m = await page.locator('main').innerText();
    ok(!/without ringing it on the register/.test(m) && /Where do I find this\? ›/.test(m), '5. the register text folds under "Where do I find this? ›"');
    await page.locator('main details.readreg summary').click(); await page.waitForTimeout(150);
    ok(/without ringing it on the register/.test(await page.locator('main details.readreg').innerText()), '5. it opens to the register text');
    await shot('drawer2-countout');
    // a closing count (nobody counted in) says "whole day"
    await page.evaluate(() => { const S = SSApp.state(), s = S.till.sites[S.site].sessions[0]; s.closingIn = true; SSApp.save(true); });
    await go('#/till/out', 'staff');
    ok(/Cash sales for the whole day/.test(await page.locator('main label:has(input[name=sales])').innerText()), '5. a closing count says "for the whole day"');
    await kiosk(false);
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
