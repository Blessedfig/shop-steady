// Run: node tests/staff7-w27-test.js [screenshot folder]
// Dec 27 anchor 15 playtests (a01, a03, a10, a11, a12), staff day round 7, in the demo:
//   1. Rough moment "Save note" goes the way I need the owner goes: a toast says the owner and managers see it,
//      it is under My questions, and the owner sees it under Asked of you
//   2. On the store tablet the help choice is found under the tapped person's id or name ("How much help?" not again)
//   3. The last one out at closing, with someone else's drawer still counted in: "Drawer not counted out: Cash drawer ›"
//   4. "Typed it wrong? Recount" closes when the counter clocks out; a recount saved after that is flagged to the owner
//   5. A no-PIN stop time for someone who clocked out with their PIN that day: "Kayla clocked out with PIN at 4:04"
//   6. An old open clock-in: the big warning first, a quiet line after 15 minutes, and once told
//      "Someone is still clocked in from yesterday; the owner has been told."
//   7. A safety row marked "Left for the owner" keeps its height (the rows under it don't move)
//   8. Check-in: a slip line with only a barcode shows the title Inventory knows; "Box 2: 1 · total 3"; Done at the top
//   9. "Name it" for the untaxed part is a text box (starts "Class fees" or "Services"); Sign out asks while sales are typed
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
  await page.clock.install({ time: new Date('2026-12-28T18:00:00') }); // a Monday evening (closing)
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(700); };
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  const main = () => page.locator('main').innerText();
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.tillCard && SSApp.upkeepDueLine, null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  const P = await page.evaluate(async () => { const S = SSApp.state(), site = S.site; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const T = S.shifts.team[site].filter(p => !p.left && !p.leaving), st = T.filter(p => p.tier === 'staff'), mg = T.find(p => p.tier === 'manager');
    st[0].pinHash = await SSShifts.hashPin(site, '2580'); st[1].pinHash = await SSShifts.hashPin(site, '2468'); mg.pinHash = await SSShifts.hashPin(site, '1357');
    SSApp.tillSeedDemo && SSApp.tillSeedDemo(); S.till.trained[st[0].n] = true; S.till.trained[st[1].n] = true; S.till.trained[SSApp.me()] = true;
    S.shifts.punches[site] = []; S.shifts.sched[site] = []; SSApp.save(true);
    return { id: st[0].id, n: st[0].n, id2: st[1].id, n2: st[1].n, mgr: mg.n }; });
  const first = n => n.replace(' (sample)', '').split(' ')[0];
  const kiosk = (on, who) => page.evaluate(([on, w]) => { const S = SSApp.state(); if (on){ localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = w ? Object.assign({ at: Date.now(), since: Date.now() }, w) : null; }
    else { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); S.kioskWho = null; } SSApp.save(true); }, [on, who]);

  // ---------- 1. Rough moment: sent to the owner ----------
  await step('1', async () => {
    await go('#/away/rudeme', 'staff');
    await page.locator('main .away-ans input[maxlength="300"]').fill('A man yelled at me about a price.');
    await clearToasts(); await page.locator('main .away-ans button', { hasText: 'Send to the owner and managers' }).click(); await page.waitForTimeout(500); // w28 button words
    const t = await toasts();
    ok(!/Sent/.test(t), '1. no second "Sent" message: the line under the box says it once (fixw37) (' + t.trim() + ')');
    ok(/Sent to the owner ✓ The owner and managers see this\. It is under My questions/.test(await page.locator('main .roughsent').innerText().catch(() => '')), '1. and a line under the box says where it is');
    const ask = await page.evaluate(() => SSApp.knowMine().find(a => /^Rough moment with a customer: A man yelled at me about a price\.$/.test(a.q)));
    ok(!!ask && ask.rough === true, '1. it is an ask to the owner with only the person\'s words (no label guessed)');
    await go('#/away/rudeme', 'staff');
    ok(await page.locator('main .roughsent').count() === 1 && await page.locator('main .away-ans button', { hasText: 'Sent ✓' }).count() === 1, '1. a redraw keeps "Sent ✓" and the line');
    await shot('staff7-rough');
    await go('#/needowner', 'staff');
    ok(/My questions[\s\S]*Rough moment with a customer: A man yelled at me about a price\./.test(await main()), '1. under My questions on I need the owner');
    const by = await page.evaluate(() => { const S = SSApp.state(), a = SSApp.knowMine().find(x => /^Rough moment/.test(x.q)); a.by = 'Alex (sample)'; SSApp.save(true); return a.id; });
    await go('#/asked', 'owner');
    ok(/Rough moment with a customer: A man yelled at me about a price\./.test(await main()), '1. the owner sees it under Asked of you');
    await page.evaluate(id => { const L = SSApp.knowAsksAbout(a => a.id === id); L.forEach(a => { a.done = 'closed'; }); SSApp.save(true); }, by);
  });

  // ---------- 2. help choice on the store tablet ----------
  await step('2', async () => {
    await page.evaluate(() => { const S = SSApp.state(); localStorage.removeItem('shop-steady-helpwho'); localStorage.removeItem('shop-steady-mode'); if (S.ramp) delete S.ramp.modes; SSApp.save(true); });
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/home', 'staff');
    const ask = page.locator('main .modeask button', { hasText: 'Show me around' });
    ok(await ask.count() === 1, '2. store-mode Home asks "How much help would you like?" once');
    await ask.click(); await page.waitForTimeout(600);
    await go('#/home', 'staff');
    ok(await page.locator('main .modeask').count() === 0, '2. after the pick it is gone from store-mode Home');
    await kiosk(true, { n: P.n }); // the same person, tapped in by name only
    await go('#/home', 'staff'); const a = await page.locator('main .modeask').count();
    await go('#/kiosk', 'staff'); const k = await page.locator('main .modeask').count();
    ok(a === 0 && k === 0, '2. and not asked again when the tap-in has the name only (Home ' + a + ', tablet ' + k + ')');
    await kiosk(false); await page.evaluate(() => SSApp.setHelpLevel && SSApp.setHelpLevel('expert'));
  });

  // ---------- 3. clock out at closing, someone else's drawer still counted in ----------
  await step('3', async () => {
    await page.evaluate(P => { const S = SSApp.state(), site = S.site, t = S.till.sites[site], inAt = new Date(Date.now() - 5 * 36e5).toISOString(); t.float = 150;
      t.sessions = [{ id: 'w27s', site, who: P.n2, inAt, inTotal: 150, inCount: {}, inWant: 150, events: [], sales: null, refunds: null }];
      S.shifts.punches[site] = [{ id: 'w27p', pid: P.id, who: P.n, in: inAt, out: null, brk: 0, via: 'tablet' }, { id: 'w27p2', pid: P.id2, who: P.n2, in: inAt, out: new Date(Date.now() - 36e5).toISOString(), brk: 0, via: 'tablet', outVia: 'tablet' }];
      SSApp.save(true); }, P);
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/home', 'staff');
    const ho = page.locator('main .homeout button', { hasText: 'Clock out' });
    ok(await ho.count() === 1, '3. the tablet Home shows Clock out');
    await clearToasts(); await ho.click(); await page.waitForTimeout(600); if (await page.locator('main .stepsask').count()) { await page.locator('main .stepsask button', { hasText: 'Clock out, ' }).click(); await page.waitForTimeout(700); } // w28: closing steps not done are asked first
    const t = await toasts(), out = await page.evaluate(() => (SSApp.state().shifts.punches[SSApp.state().site].find(p => p.id === 'w27p') || {}).out);
    ok(!!out && await page.locator('main .drawerask').count() === 0, '3. it clocks out with no question (not this person\'s drawer)');
    ok(/Clocked out at .*Locked\..*Drawer not counted out: Cash drawer ›/.test(t), '3. one line in the toast: "Drawer not counted out: Cash drawer ›" (' + t.trim() + ')');
    await kiosk(false);
    // on a phone the clock card says it with a link
    await page.evaluate(P => { const S = SSApp.state(); S.shifts.punches[S.site].find(p => p.id === 'w27p').out = null; SSApp.save(true); }, P);
  });

  // ---------- 4. recount closes at the counter's clock-out ----------
  await step('4', async () => {
    await page.evaluate(P => { const S = SSApp.state(), site = S.site, t = S.till.sites[site], inAt = new Date(Date.now() - 5 * 36e5).toISOString(); t.allow = 5; t.float = 150;
      t.sessions = [{ id: 'w27r', site, who: SSApp.me(), inAt, inTotal: 150, inCount: {}, inWant: 150, events: [], sales: 100, refunds: 0, outTotal: 250, expected: 250, diff: 0, closeAt: new Date(Date.now() - 2 * 60000).toISOString(), closedBy: SSApp.me(), left: 150, toSafe: 100 }];
      S.shifts.punches[site] = [{ id: 'w27me', who: SSApp.me(), in: inAt, out: null, brk: 0, via: 'phone' }];
      Object.keys(localStorage).filter(k => k.startsWith('ss-till-')).forEach(k => localStorage.removeItem(k)); SSApp.save(true); }, P);
    await go('#/till', 'owner');
    const rc = page.locator('main details.recountout');
    ok(await rc.count() === 1, '4. on the clock: "Typed it wrong? Recount" is there');
    await rc.evaluate(d => { d.open = true; });
    // the counter clocks out while the screen is still open
    await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.punches[S.site].find(x => x.id === 'w27me'); if (p) p.out = new Date(Date.now() - 30000).toISOString(); SSApp.save(true); });
    // in one go: a late redraw on a busy machine folds the box again between two taps
    await rc.evaluate(d => { const i = d.querySelector('input'); d.open = true; i.value = '248'; i.dispatchEvent(new Event('input', { bubbles: true })); [...d.querySelectorAll('button')].find(b => /Save the recount/.test(b.textContent)).click(); }); await page.waitForTimeout(600);
    const r = await page.evaluate(() => (SSApp.state().till.sites[SSApp.state().site].sessions.find(x => x.id === 'w27r') || {}).recountOut || null);
    ok(!!(r && r.afterOut), '4. a recount saved after the clock-out is marked (afterOut ' + (r && r.afterOut) + ')');
    await page.evaluate(() => { const s = SSApp.state().till.sites[SSApp.state().site].sessions.find(x => x.id === 'w27r'); delete s.recountOut; s.outTotal = 250; s.diff = 0; SSApp.save(true); });
    await go('#/till', 'owner');
    ok(await page.locator('main details.recountout').count() === 0, '4. after the counter clocked out the recount is gone');
    await page.evaluate(() => { const s = SSApp.state().till.sites[SSApp.state().site].sessions.find(x => x.id === 'w27r'); s.recountOut = { was: 250, wasAt: s.closeAt, at: new Date().toISOString(), by: SSApp.me(), want: 250, afterOut: new Date(Date.now() - 30000).toISOString() }; s.outTotal = 248; s.diff = -2; SSApp.save(true); });
    const rv = await page.evaluate(() => (SSApp.tillMissedCounts ? 1 : 0));
    await go('#/till', 'owner');
    const tx = await main();
    ok(/Recounted after .* clocked out/.test(tx), '4. the owner sees "Recounted after … clocked out" on the count (' + rv + ')');
    await page.evaluate(() => { SSApp.state().till.sites[SSApp.state().site].sessions = []; const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });
  });

  // ---------- 5. no-PIN stop time next to a PIN clock-out ----------
  await step('5', async () => {
    await page.evaluate(P => { const S = SSApp.state(), site = S.site;
      S.shifts.punches[site] = [{ id: 'w27k', pid: P.id, who: P.n, in: new Date('2026-12-28T10:00:00').toISOString(), out: new Date('2026-12-28T16:04:00').toISOString(), brk: 0, via: 'tablet', outVia: 'tablet' }];
      SSApp.ownerAsk('TIME FIX: This is ' + P.n + '. I have no PIN for the shared tablet, so I could not clock out on Mon, Dec 28. I stopped at 5:30 PM. Please add my end time.', false, false, { tablet: true, noPin: true });
      const a = SSApp.knowMine()[0]; a.by = 'Store tablet'; SSApp.save(true); }, P);
    await go('#/asked', 'owner');
    const li = page.locator('main .askrow', { hasText: 'I have no PIN' }).first();
    const tx = await li.innerText().catch(() => '');
    ok(new RegExp(first(P.n) + ' clocked out with PIN at 4:04 PM\\.').test(tx), '5. the owner sees "' + first(P.n) + ' clocked out with PIN at 4:04 PM." next to it (' + tx.replace(/\n/g, ' ').slice(-200) + ')');
    const names = await page.evaluate(() => { const L = SSShifts.teamNames(); return L.filter(n => !SSShifts.outToday(n)); });
    ok(!names.includes(P.n.replace(' (sample)', '')), '5. and ' + first(P.n) + ' is off the "Who are you?" list today');
    await shot('staff7-pinout');
    await page.evaluate(() => { SSApp.knowAsksAbout(a => /I have no PIN/.test(a.q)).forEach(a => { a.done = 'closed'; }); const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });
  });

  // ---------- 6. an old open clock-in: big once, then quiet, then told ----------
  await step('6', async () => {
    // anchor 18: the details (name, time, Tell the owner) are for managers and the owner; front desk gets one line (staff-w30-test)
    const M = await page.evaluate(P => { const S = SSApp.state(), site = S.site; localStorage.removeItem('ss-stillseen'); const mg = S.shifts.team[site].find(p => p.n === P.mgr);
      S.shifts.punches[site] = [{ id: 'w27old', pid: P.id2, who: P.n2, in: new Date('2026-12-27T12:02:00').toISOString(), out: null, brk: 0, via: 'tablet' },
        { id: 'w27now', pid: mg.id, who: mg.n, in: new Date('2026-12-28T12:00:00').toISOString(), out: null, brk: 0, via: 'tablet' }]; SSApp.save(true); return { id: mg.id, n: mg.n }; }, P);
    await kiosk(true, M);
    await go('#/kiosk', 'staff');
    let so = page.locator('main .kioskcard .stillon').first();
    const big = await so.evaluate(x => x.classList.contains('warn')).catch(() => false);
    ok(big && /Still on the clock: .*That clock-in was never closed\./.test(await so.innerText()), '6. first time: the big warning');
    await page.clock.runFor(16 * 60000); await kiosk(true, M);
    await go('#/kiosk', 'staff');
    so = page.locator('main .kioskcard .stillon').first();
    const q = await so.evaluate(x => [x.classList.contains('warn'), x.classList.contains('stillquiet'), x.innerText]).catch(() => [true, false, '']);
    // fixw37 (anchor 25, a08): a manager tapped in gets "Fix Sam's clock-out ›" in place of Tell the owner
    ok(!q[0] && q[1] && /Still on the clock: /.test(q[2]) && !/never closed|You can't clock someone else out/.test(q[2]) && await so.locator('button.stillfix').count() === 1,
      '6. 15 minutes on: one quiet line, still with a button (' + q[2].replace(/\n/g, ' ') + ')');
    // told by someone else (the words a Tell the owner sends)
    await page.evaluate(t => { const m = t.match(/Still on the clock: (.+?) \(since (.+?)\)/); SSApp.knowAsk('TIME FIX: ' + m[1] + '\'s clock-in from ' + m[2] + ' is still open. Please add their end time.'); SSApp.save(true); }, q[2].replace(/\n/g, ' ')); await page.waitForTimeout(300);
    await go('#/kiosk', 'staff');
    const sent = await page.locator('main .kioskcard .stillon').first().innerText().catch(() => '');
    ok(sent.trim() === 'Someone is still clocked in from yesterday; the owner has been told.', '6. told: "' + sent.trim() + '"');
    await shot('staff7-still');
    await kiosk(false);
    await page.evaluate(() => { SSApp.knowAsksAbout(a => /clock-in from/.test(a.q)).forEach(a => { a.done = 'closed'; }); const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });
  });

  // ---------- 7. safety rows keep their place ----------
  await step('7', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.upkeep = S.upkeep || {}; S.upkeep[S.site] = { done: {}, hist: {}, every: {}, off: {}, left: {} }; SSApp.save(true); });
    await go('#/checklists', 'staff');
    await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
    const btn = page.locator('main .up-safety button', { hasText: 'Leave for the owner' }).first();
    if (!(await btn.count())) return ok(false, '7. a safety check with Left for the owner');
    const id = await btn.evaluate(x => x.closest('[data-task]').dataset.task);
    const pos = () => page.evaluate(() => { const bx = document.querySelector('main .up-safety').getBoundingClientRect().top; return [...document.querySelectorAll('main .up-safety [data-task]')].map(r => [r.dataset.task, Math.round(r.getBoundingClientRect().top - bx)]); });
    const before = await pos(); await btn.click(); await page.waitForTimeout(400); const after = await pos();
    const row = page.locator('main .up-safety [data-task="' + id + '"]');
    ok(/· left for the owner by /.test(await row.innerText()), '7. the row says "left for the owner by …" in place');
    ok(before.length > 1 && before.every((r, i) => after[i] && after[i][0] === r[0] && Math.abs(after[i][1] - r[1]) <= 2), '7. no row moved (' + JSON.stringify(before) + ' → ' + JSON.stringify(after) + ')');
  });

  // ---------- 8. check-in ----------
  await step('8', async () => {
    const id = await page.evaluate(() => { const S = SSApp.state(), inv = S.inv[S.site] = S.inv[S.site] || [];
      inv.push({ id: 'w27i', t: 'The Lighthouse Keeper', isbn: '9780000000277', have: 2, price: 18 });
      const lines = Array.from({ length: 6 }, (_, i) => ({ id: 'w27l' + i, code: i ? '97800000003' + i + '0' : '9780000000277', t: '', a: '', qty: 1, cost: null, price: null, got: 0, bad: 0, quote: '', check: '' }));
      (S.receiving = S.receiving || []).unshift({ id: 'w27ship', site: S.site, ven: 'Ingram', ref: 'PO 7', eta: '', at: '2026-12-28', status: 'ordered', lines, charges: [], by: SSApp.me() }); SSApp.save(true); return 'w27ship'; });
    await go('#/checkin/' + id, 'staff');
    ok(/The Lighthouse Keeper/.test(await main()), '8. a slip line with only a barcode shows the title Inventory knows');
    ok(await page.locator('main .cidonetop button', { hasText: 'Done checking in' }).count() === 1, '8. a long list has Done checking in at the top too');
    await shot('staff7-checkin');
    // a surprise box of 3: one item in box 2, three in all
    const sid = await page.evaluate(() => { const S = SSApp.state(); S.receiving.unshift({ id: 'w27box', site: S.site, ven: 'Faire', ref: '', eta: '', at: '2026-12-28', status: 'arrived', surprise: true, lines: [], charges: [], by: SSApp.me(), boxes: 3, boxOn: 1 }); SSApp.save(true); return 'w27box'; });
    await go('#/checkin/' + sid, 'staff');
    const scan = page.locator('main .card input[data-scan]').first();
    for (const code of ['9780000000411', '9780000000428']) { await scan.fill(code); await scan.press('Enter'); await page.waitForTimeout(300); }
    await page.locator('main .boxcount button', { hasText: 'Next box' }).click(); await page.waitForTimeout(300);
    await scan.fill('9780000000435'); await scan.press('Enter'); await page.waitForTimeout(400);
    const bt = await page.locator('main .boxcount .boxtally').innerText().catch(() => '');
    ok(/Box 2: 1 · total 3\./.test(bt), '8. "Box 2: 1 · total 3." (' + bt + ')');
    await page.evaluate(() => { const S = SSApp.state(); S.receiving = S.receiving.filter(r => !/^w27/.test(r.id)); S.inv[S.site] = S.inv[S.site].filter(i => i.id !== 'w27i'); SSApp.save(true); });
  });

  // ---------- 9. untaxed name box, Sign out asks ----------
  await step('9', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.setup = S.setup || {}; const o = S.setup[S.site] = S.setup[S.site] || {}; delete o.untaxed; SSApp.save(true); });
    await go('#/sales', 'owner');
    const nb = page.locator('main button.linkbtn', { hasText: /^Name it$/ }).first();
    if (await nb.count()) {
      dialogs.length = 0; await nb.click(); await page.waitForTimeout(300);
      const inp = page.locator('main .untaxedname input');
      ok(dialogs.length === 0 && await inp.isVisible(), '9. Name it opens a text box here, no pop-up');
      const kind = await page.evaluate(() => [/class/i.test((SSApp.words() || {}).things || ''), SSApp.serviceKind && SSApp.serviceKind()]);
      const v = await inp.inputValue();
      ok(kind[0] ? v === 'Class fees' : kind[1] ? v === 'Services' : v === '', '9. it starts with a likely name for the store kind ("' + v + '")');
      await inp.fill('Class fees'); await page.locator('main .untaxedname button', { hasText: 'Save name' }).click(); await page.waitForTimeout(300);
      ok(await page.evaluate(() => SSApp.untaxedName()) === 'Class fees' && /Class fees, not taxed/.test(await main()), '9. Save name keeps it, and the box label says it');
    } else ok(false, '9. Today\'s sales has "Name it"');
    // a day half typed, then Sign out
    const box = page.locator('main form input[name="total"]').first();
    await box.fill('123'); await box.dispatchEvent('input');
    // (the demo has no sign-in, so the check Sign out runs first is read here: shell.js signOutHere confirms with it)
    const said = await page.evaluate(() => (SSApp.unsaved || []).map(f => f()).filter(Boolean).join(' '));
    ok(said === 'Unsaved sales will be lost.', '9. with a day half typed, Sign out first asks "Sign out? ' + said + '"');
    await page.locator('main form button[type=submit]').first().click(); await page.waitForTimeout(500);
    const said2 = await page.evaluate(() => (SSApp.unsaved || []).map(f => f()).filter(Boolean).join(' '));
    ok(said2 === '', '9. after Save it does not ask (' + said2 + ')');
    answer = true;
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
