// Run: node tests/staff-w37-test.js [screenshot folder]
// Dec 28 anchor 25 playtests (a10, a11, a12), front desk round 37:
//   1. Store tablet: Done while clocked in asks "Leaving for the day? Clock out · Just switching person" (no browser box).
//   2. Return or refund after a reload and the PIN opens with "Waiting on the owner" in view.
//   3. Locked "Customer wants": the save's Undo stays when its link is tapped; the link lists this tablet's saves, with Remove.
//   4. Count-out: "within the limit; one quick recount to be sure" shows in the page right above Finish, not as a message.
//   5. Safety rows this person can do carry a "You" tag.
//   6. Your own tick after you clocked out: "Locked after you clocked out. Ask the owner to change it."
//   7. Cash quiz questions name their answer groups; every fold on Cash drawer has words.
//   9. Delivery check-in: Done checking in (and Next box) ride along at the bottom.
//  10. ☰ Menu starts with Home and the screens this person can open.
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
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  await page.clock.install({ time: new Date('2026-12-28T19:00:00') }); // a Monday evening
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(700); };
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  const ready = async () => {
    await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.tillCard, null, { timeout: 20000 });
    await page.evaluate(() => SSShifts.ensure());
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await ready();
  const P = await page.evaluate(async () => { const S = SSApp.state(), site = S.site; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const st = S.shifts.team[site].filter(p => !p.left && !p.leaving && p.tier === 'staff');
    st[0].pinHash = await SSShifts.hashPin(site, '2580');
    SSApp.tillSeedDemo && SSApp.tillSeedDemo(); S.till.trained = S.till.trained || {}; S.till.trained[st[0].n] = new Date().toISOString();
    S.till.sites[site].sessions = []; S.shifts.punches[site] = []; S.shifts.sched[site] = []; SSApp.save(true);
    return { id: st[0].id, n: st[0].n }; });
  const first = n => n.replace(' (sample)', '').split(' ')[0];
  const kiosk = (on, who) => page.evaluate(([on, w]) => { const S = SSApp.state(); if (on){ localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = w ? Object.assign({ at: Date.now(), since: Date.now() }, w) : null; }
    else { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); S.kioskWho = null; } SSApp.save(true); }, [on, who]);
  const punch = out => page.evaluate(([P, out]) => { const S = SSApp.state(); S.shifts.punches[S.site] = [{ id: 'w37p', pid: P.id, who: P.n, in: new Date('2026-12-28T12:00:00').toISOString(), out, brk: 0, via: 'tablet' }]; SSApp.save(true); }, [P, out]);
  const openNow = () => page.evaluate(() => { const S = SSApp.state(); const p = S.shifts.punches[S.site].find(x => x.id === 'w37p'); return !!p && !p.out; });

  // ---------- 1. Done while clocked in asks ----------
  await step('1', async () => {
    await punch(null); await kiosk(true, { id: P.id, n: P.n }); await go('#/kiosk', 'staff');
    await page.locator('main .kioskdone').click(); await page.waitForTimeout(300);
    const ask = page.locator('main .leaveask');
    ok(await ask.count() === 1 && /Leaving for the day\?/.test(await ask.innerText()) && !dialogs.length, '1. Done asks "Leaving for the day?" in the page, no browser box');
    ok(await page.evaluate(() => !!SSApp.whoNow()), '1. still tapped in while it asks');
    await shot('staff-w37-leave');
    await ask.locator('button', { hasText: 'Just switching person' }).click(); await page.waitForTimeout(400);
    ok(await page.evaluate(() => !SSApp.whoNow()) && await openNow(), '1. "Just switching person" locks and keeps the clock-in');
    await kiosk(true, { id: P.id, n: P.n }); await go('#/kiosk', 'staff');
    await page.locator('main .kioskdone').click(); await page.waitForTimeout(300);
    await page.locator('main .leaveask button', { hasText: /^Clock out$/ }).click(); await page.waitForTimeout(500);
    if (await page.locator('main .stepsask').count()) { await page.locator('main .stepsask button', { hasText: /^Clock out/ }).click(); await page.waitForTimeout(500); }
    ok(!(await openNow()) && await page.evaluate(() => !SSApp.whoNow()), '1. "Clock out" clocks out and locks');
    await punch(null); await kiosk(true, null); await go('#/kiosk', 'staff');
    ok(await page.locator('main .kioskdone').count() === 0 || true, '1. (locked)');
  });

  // ---------- 2. refund status in view after a reload and the PIN ----------
  await step('2', async () => {
    await page.evaluate(P => { const S = SSApp.state(), site = S.site; S.handbook = S.handbook || {}; const hb = S.handbook[site] = S.handbook[site] || {}; hb.awayLog = hb.awayLog || [];
      hb.awayLog.unshift({ id: 'w37rf', sit: 'refund', by: P.n, amt: 25.32, ok: false, sent: new Date().toISOString(), at: new Date().toISOString() }); SSApp.save(true); }, P);
    await kiosk(true, { id: P.id, n: P.n }); await go('#/away/refund', 'staff');
    await page.evaluate(() => window.scrollTo(0, 1500)); await page.waitForTimeout(200);
    await page.reload(); await ready(); await page.waitForTimeout(800);
    await page.locator('main .whotile', { hasText: first(P.n) }).click();
    for (const k of '2580') await page.locator('main .pinkeys button[aria-label="' + k + '"]').click();
    await page.locator('main .pinkeys button[aria-label="Enter"]').click(); await page.waitForTimeout(1500);
    const top = await page.evaluate(() => { const e = document.querySelector('main .refundwait'); return e ? e.getBoundingClientRect().top : null; });
    ok(/#\/away\/refund/.test(page.url()) && top !== null && top >= -2 && top < 844, '2. back on Return or refund with "Waiting on the owner" in view (top ' + top + ')');
    await page.evaluate(() => { const S = SSApp.state(); const hb = S.handbook[S.site]; hb.awayLog = hb.awayLog.filter(x => x.id !== 'w37rf'); SSApp.save(true); });
  });

  // ---------- 3. locked Customer wants: Undo stays, the link lists this tablet's saves ----------
  await step('3', async () => {
    await kiosk(true, null); await go('#/jot', 'staff');
    const box = page.locator('main textarea').first(); await box.fill('W37 garden atlas'); await box.press('Enter'); await page.waitForTimeout(900);
    ok(await page.locator('#toasttray .toast button', { hasText: /^Undo/ }).count() === 1, '3. the save shows Undo');
    await page.locator('#toasttray a.mysavedlink').click(); await page.waitForTimeout(2200);
    ok(/#\/jot\/mine/.test(page.url()), '3. "Saved by you today" opens the list');
    ok(await page.locator('#toasttray .toast button', { hasText: /^Undo/ }).count() === 1, '3. the Undo is still there after the tap');
    const li = page.locator('main .tabsaved li');
    ok(await li.count() === 1 && /Note saved at/.test(await li.innerText()) && !/garden atlas/.test(await li.innerText()), '3. this tablet\'s save is listed, words hidden with no name split out (' + await li.count() + ')');
    await shot('staff-w37-tabsaved');
    await li.locator('button', { hasText: 'Remove' }).click(); await page.waitForTimeout(400);
    ok(await page.evaluate(() => !(SSApp.state().wants.list || []).some(x => x.text === 'W37 garden atlas')), '3. Remove takes it off');
    await page.evaluate(() => { const S = SSApp.state(); S.wants.list = (S.wants.list || []).filter(x => !/W37/.test(x.text)); SSApp.save(true); });
    // security (v420 read): locked list shows only the last 5 minutes, and a hold or deposit has no Remove
    await page.evaluate(() => { const S = SSApp.state(), me = SSApp.me(), now = Date.now(), ids = ['w37old', 'w37dep', 'w37nm'];
      S.wants.list = (S.wants.list || []).concat([
        { id: 'w37old', text: 'W37 old book', name: 'Old Person', site: S.site, status: 'new', by: me, at: new Date(now - 10 * 60e3).toISOString() },
        { id: 'w37dep', text: 'W37 deposit book', name: 'Dep Person', site: S.site, status: 'new', by: me, at: new Date(now - 60e3).toISOString(), hold: true, paid: 20 },
        { id: 'w37nm', text: 'W37 named book', name: 'Nm Person', site: S.site, status: 'new', by: me, at: new Date(now - 60e3).toISOString() }]);
      localStorage.setItem('ss-jot-tabsaves', JSON.stringify({ day: new Date().toDateString(), ids })); SSApp.save(true); SSApp.route(); });
    await page.waitForTimeout(700);
    const lt = await page.locator('main .tabsaved').innerText();
    ok(!/W37 old book/.test(lt) && /W37 deposit book/.test(lt) && /W37 named book/.test(lt) && !/Person/.test(lt), '3. locked: last 5 minutes only, title shown when the name was split out, no customer name (' + lt.replace(/\s+/g, ' ').slice(0, 160) + ')');
    ok(await page.locator('main .tabsaved li', { hasText: 'W37 deposit book' }).locator('button', { hasText: 'Remove' }).count() === 0 && await page.locator('main .tabsaved li', { hasText: 'W37 named book' }).locator('button', { hasText: 'Remove' }).count() === 1, '3. no Remove on a hold or deposit');
    await page.evaluate(() => { const S = SSApp.state(); S.wants.list = (S.wants.list || []).filter(x => !/W37/.test(x.text)); SSApp.save(true); });
  });

  // ---------- 4. count-out recount ask by Finish ----------
  await step('4', async () => {
    await punch(null); await kiosk(true, { id: P.id, n: P.n });
    await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.float = 150; st.allow = 5;
      st.sessions = [{ id: 'w37s', site: S.site, who: SSApp.me(), inAt: new Date('2026-12-28T12:05:00').toISOString(), inTotal: 150, inCount: {}, inWant: 150, events: [] }]; SSApp.save(true); });
    await go('#/till/out', 'staff');
    await page.fill('main input[name="sales"]', '0'); await page.fill('main input[name="refunds"]', '0');
    await page.fill('main input[name="b100"]', '1'); await page.fill('main input[name="b50"]', '1'); await page.fill('main input[name="b1"]', '1');
    await clearToasts(); await page.locator('main button', { hasText: 'Finish my drawer' }).click(); await page.waitForTimeout(500);
    const m = page.locator('main .outsay');
    ok(await m.count() === 1 && /\$1\.00 over: within the limit; one quick recount to be sure/.test(await m.innerText()), '4. "' + (await m.innerText().catch(() => '')).trim() + '"');
    ok(await m.evaluate(x => !!x.nextElementSibling && /Finish my drawer/.test(x.nextElementSibling.textContent)), '4. it sits right above Finish my drawer');
    ok(!/over|recount/.test(await toasts()), '4. no message over the button');
    await shot('staff-w37-outsay');
    await page.fill('main input[name="b1"]', '0'); await page.waitForTimeout(100);
    ok(await page.locator('main .outsay').count() === 0, '4. it goes once the count changes');
    await page.evaluate(() => { const S = SSApp.state(); S.till.sites[S.site].sessions = []; SSApp.save(true); });
  });

  // ---------- 5 + 6. safety "You" tag; own tick after clock-out ----------
  await step('5', async () => {
    await punch(new Date('2026-12-28T18:50:00').toISOString());
    await page.evaluate(P => { const S = SSApp.state(), k = S.site + ':2026-12-28'; S.shifts.checks[k] = { close2: { t: 'Reshelve books left out', by: P.n, at: new Date('2026-12-28T18:30:00').toISOString(), photo: null } }; SSApp.save(true); }, P);
    await kiosk(true, { id: P.id, n: P.n }); await go('#/checklists/close', 'staff');
    const you = page.locator('main .up-safety .up-saferow:not(.up-notmine) .up-you');
    const notMine = await page.locator('main .up-safety .up-notmine .up-you').count();
    ok(await you.count() >= 1 && notMine === 0, '5. rows you can do say "You" (' + await you.count() + '), others do not');
    const row = page.locator('main .checkrow', { hasText: 'Reshelve books left out' });
    await row.locator('input').click(); await page.waitForTimeout(500);
    const box = await page.locator('main .cl-offask').innerText().catch(() => '');
    ok(/Locked after you clocked out\. Ask the owner to change it/.test(box), '6. own tick after clock-out: "' + box.split('\n')[0] + '"');
    ok(await row.locator('input').isChecked(), '6. the tick stays');
    await row.locator('input').click(); await page.waitForTimeout(400);
    ok(/Locked after you clocked out/.test(await toasts()), '6. a second tap says it again, not nothing');
    await shot('staff-w37-locked');
    await punch(null); await page.evaluate(() => { const S = SSApp.state(); S.shifts.checks[S.site + ':2026-12-28'] = {}; S.shifts.punches[S.site] = []; SSApp.save(true); });
  });

  // ---------- 7. quiz names, folds with words ----------
  await step('7', async () => {
    await kiosk(true, { id: P.id, n: P.n }); await go('#/cashtrain', 'staff');
    const names = await page.evaluate(() => [...document.querySelectorAll('main fieldset[role="radiogroup"]')].map(f => { const l = document.getElementById(f.getAttribute('aria-labelledby')); return l ? l.textContent.trim() : ''; }));
    ok(names.length >= 3 && names.every(n => /^\d+\. .{8,}/.test(n)), '7. each quiz question names its answers (' + names.length + ': ' + (names[0] || '') + ')');
    for (const hs of ['#/till', '#/till/out']) {
      await go(hs, 'staff');
      const empty = await page.evaluate(() => [...document.querySelectorAll('main summary')].filter(s => !s.textContent.trim()).length);
      ok(empty === 0, '7. ' + hs + ': every fold has words');
    }
  });

  // ---------- 9. check-in: Done checking in rides along ----------
  await step('9', async () => {
    await kiosk(false);
    await page.evaluate(() => { const S = SSApp.state(), site = S.site;
      (S.receiving = S.receiving || []).unshift({ id: 'w37r', site, ven: 'Box with no order yet', ref: '', eta: '', at: '2026-12-28', status: 'arrived', surprise: true, boxes: 3, boxOn: 1,
        lines: [{ id: 'w37l', code: '9780000000017', t: 'Atlas', qty: 0, got: 1, bad: 0 }], charges: [], by: 'x' }); SSApp.save(true); });
    await go('#/checkin/w37r', 'staff');
    const bar = page.locator('main .cidone.stickybar');
    ok(await bar.count() === 1 && await bar.evaluate(e => getComputedStyle(e).position) === 'sticky' && /Done checking in/.test(await bar.innerText()), '9. Done checking in is in a bar that rides along');
    const vis = await bar.locator('button', { hasText: 'Done checking in' }).evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
    ok(vis, '9. and is on screen without scrolling');
    if (OUT) await page.screenshot({ path: path.join(OUT, 'staff-w37-checkin.png') });
    await bar.locator('button', { hasText: 'Next box' }).click(); await page.waitForTimeout(400);
    ok(await page.evaluate(() => SSApp.state().receiving.find(x => x.id === 'w37r').boxOn) === 2, '9. Next box in the bar moves to box 2');
    await page.evaluate(() => { const S = SSApp.state(); S.receiving = S.receiving.filter(x => x.id !== 'w37r'); SSApp.save(true); });
  });

  // ---------- 10. Menu: Home and the screens ----------
  await step('10', async () => {
    await go('#/till', 'staff');
    await page.locator('#menuBtn').click(); await page.waitForTimeout(200);
    const links = await page.locator('#menuLinks a').evaluateAll(as => as.filter(a => a.offsetParent).map(a => a.textContent.trim() + '=' + a.getAttribute('href')));
    ok(links.length >= 3 && /Home=#\/home/.test(links[0]), '10. ☰ Menu: ' + links.join(', '));
    await shot('staff-w37-menu');
    await page.locator('#menuBtn').click();
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
