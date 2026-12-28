// Run: node tests/staff-w33-test.js [screenshot folder]
// Dec 28 anchor 21 playtests (a10, a11, a12), front desk round 13, in the demo:
//   1. Store tablet: someone tapped in and not working (no clock-in) locks after 30 s with no tap; someone on the clock
//      does not. A reload asks for the PIN again (a clerk too).
//   2. Closing with nobody counted in: the full count is the main button; "Count the drawer in" is folded under it
//   3. On a phone, messages show at the top (never over the bottom buttons)
//   4. "Waiting for the owner. Time fix sent" is a plain line on the clock card (not read out again as a new message)
//   5. "Done for today? Send my stop time": the box starts at now; a minute ahead is fine
//   6. Return: the button is "Check my limit"; over the limit, Send to the owner is right under it
//   7. Learn this on the clock page sits under the clock card, and once opened and closed it is one line
//   8. Store tablet: Clock out has Undo for 10 s on the lock screen; it goes on from the same second, same person
//   9. Safety rows: "Who: shift lead or above" and "Leave for the owner"; your own row says "You can do this one"
//  10. A box someone started checking in: "1 check-in not finished" (not "1 delivery due")
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-28T11:00:00') }); // a Monday morning
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(700); };
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  const main = () => page.locator('main').innerText();
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').first().tap(); await page.locator('main .pinkeys button[aria-label="Enter"]').first().tap(); await page.waitForTimeout(700); };
  const ready = async () => {
    await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.tillCard, null, { timeout: 20000 });
    await page.evaluate(() => SSShifts.ensure()); };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await ready();
  await page.evaluate(() => { const S = SSApp.state(), site = S.site; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    SSApp.tillSeedDemo && SSApp.tillSeedDemo(); S.till.trained = {}; S.till.sites[site].sessions = [];
    S.shifts.punches[site] = []; S.shifts.sched[site] = []; SSApp.save(true); });
  const kiosk = on => page.evaluate(on => { const S = SSApp.state(); if (on){ localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); }
    else { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); } S.kioskWho = null; SSApp.save(true); }, on);
  const tapIn = async (n, pin) => { await go('#/kiosk', 'owner'); await page.locator('main .whotile', { hasText: n }).first().tap(); await pad(pin); };
  const alexId = () => page.evaluate(() => { const S = SSApp.state(); return S.shifts.team[S.site].find(x => /^Alex/.test(x.n)).id; });

  // ---------- 3. messages on a phone: at the top ----------
  await step('3', async () => {
    await go('#/home', 'staff'); await clearToasts();
    await page.evaluate(() => SSApp.toast('A test message'));
    const r = await page.locator('#toasttray .toast').first().evaluate(t => t.getBoundingClientRect().top);
    ok(r < 200, '3. on a 390-wide phone the message is near the top (top ' + Math.round(r) + ' px), not over the bottom buttons');
    await clearToasts();
  });

  // ---------- 6. Check my limit ----------
  await step('6', async () => {
    await page.evaluate(() => { SSApp.salesTax = () => 5.5; });
    await go('#/away/refund', 'staff');
    ok(await page.locator('main button', { hasText: /^Check my limit$/ }).count() === 1 && await page.locator('main button', { hasText: 'Check and tell the owner' }).count() === 0, '6. the button reads "Check my limit"');
    const qs = ['Did they buy it here?', 'How is it?', 'When did they buy it?', 'Proof they bought it here?', 'How did they pay?'];
    const pick = { 'Did they buy it here?': /^Yes$/, 'How is it?': 'Like new', 'When did they buy it?': 'In the last 30 days', 'Proof they bought it here?': /Receipt/, 'How did they pay?': 'Cash' };
    for (const q of qs) { const g = page.locator('[aria-label="' + q + '"] button', { hasText: pick[q] }).first(); if (await g.count()) await g.click(); await page.waitForTimeout(120); }
    await page.locator('main input[aria-label="Amount in dollars"]').fill('80'); await page.waitForTimeout(150);
    await page.locator('main button', { hasText: /^Check my limit$/ }).click(); await page.waitForTimeout(500);
    const res = await page.locator('main .awayres').innerText();
    ok(/Not sent to the owner yet/.test(res) && await page.locator('main .awayres button.sendown', { hasText: 'Send to the owner (needed today)' }).count() === 1,
      '6. over the limit: "Not sent to the owner yet" and Send to the owner right under it (' + res.replace(/\s+/g, ' ').slice(0, 140) + ')');
    await shot('staff-w33-limit');
  });

  // ---------- 10. a started box ----------
  await step('10', async () => {
    const t = await page.evaluate(() => { const S = SSApp.state(); S.receiving = (S.receiving || []).filter(x => x.site !== S.site);
      S.receiving.unshift({ id: 'w33box', site: S.site, ven: 'Ingram', ref: '', eta: '', at: '2026-12-28', status: 'arrived', surprise: true, lines: [{ code: '978', got: 1 }], charges: [], by: SSApp.me() });
      S.receiving.unshift({ id: 'w33exp', site: S.site, ven: 'Faire', ref: 'F1', at: '2026-12-28', status: 'ordered', lines: [], charges: [] }); SSApp.save(true);
      const r = SSApp.badges.checkin(); S.receiving = S.receiving.filter(x => !/^w33/.test(x.id)); SSApp.save(true); return r && r.t; });
    ok(t === '1 delivery due, 1 check-in not finished', '10. badge: "' + t + '"');
  });

  // ---------- 9. safety rows ----------
  await step('9', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff';
      S.upkeep = S.upkeep || {}; S.upkeep[S.site] = { done: { smoke: { d: '2026-10-01', by: 'Sample' } }, hist: {}, every: {}, off: {}, left: {} }; SSApp.save(true); });
    const r = await page.evaluate(() => { const el = SSApp.upkeepDueLine('close'); if (!el) return null;
      const rows = [...el.querySelectorAll('.up-safety p[data-task]')];
      const lead = rows.find(x => /smoke and CO alarms/.test(x.textContent)), mine = rows.find(x => x.querySelector('button[aria-label^="Done:"]'));
      return { lead: lead && lead.textContent, leadBtn: lead && [...lead.querySelectorAll('button')].map(x => x.textContent), box: lead && lead.classList.contains('up-saferow'),
        mine: mine && mine.textContent, mineYours: !!(mine && mine.querySelector('.up-safebtns .up-yours')) }; });
    ok(r && /· Who: shift lead or above/.test(r.lead) && !/Left for a/.test(r.lead) && r.box, '9. lead row: "Who: shift lead or above", in its own box (' + (r && r.lead) + ')');
    ok(r && r.leadBtn.join('|') === 'Leave for the owner', '9. its button: "Leave for the owner" (' + (r && r.leadBtn) + ')');
    ok(!r || !r.mine || (r.mineYours && /You can do this one:/.test(r.mine)), '9. your own row: "You can do this one:" beside its Done (' + (r && r.mine) + ')');
  });

  // ---------- 2. closing, nobody counted in ----------
  await step('2', async () => {
    await page.evaluate(() => { SSApp.closingPicked = () => true; });
    await go('#/till', 'owner');
    const st = await page.evaluate(() => { const b = document.querySelector('main .closeallbtn'), d = document.querySelector('main details.tillinfold');
      return { main: !!b && !b.classList.contains('ghost') && !b.closest('details'), fold: !!d && !d.open && /Count the drawer in/.test(d.textContent), sum: d && d.querySelector('summary').textContent }; });
    ok(st.main, '2. closing: "Count it all now" is the main button, not inside a fold');
    ok(st.fold, '2. "Count the drawer in" waits folded under it (' + st.sum + ')');
    await shot('staff-w33-closing');
    await page.evaluate(() => { SSApp.closingPicked = () => false; });
  });

  // ---------- 4 + 5. time fix line and stop time ----------
  await step('4', async () => {
    await kiosk(false); await go('#/clock', 'staff');
    await page.evaluate(() => { SSApp.ownerAsk('TIME FIX: I forgot to clock in on Mon, Dec 28. I started at 9:56 AM. Please fix my start time.'); });
    await go('#/clock');
    const w = page.locator('main .myclock .timefixwait').first();
    ok(await w.count() === 1 && await w.getAttribute('role') === 'status', '4. just after sending, the line is read out once (role status)');
    await page.clock.runFor(20000); await go('#/clock');
    ok(await w.getAttribute('role') === 'note', '4. later visits: a plain line on the clock card (role ' + await w.getAttribute('role') + ')');
    const sb = page.locator('main .stopsend button', { hasText: 'Done for today? Send my stop time' });
    if (!(await sb.count())) return ok(false, '5. "Done for today? Send my stop time" on the clock card');
    await sb.tap(); await page.waitForTimeout(300);
    const now = await page.evaluate(() => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); });
    const t = page.locator('main .stopsend input[type=time]');
    ok(await t.inputValue() === now, '5. the stop-time box starts at now (' + await t.inputValue() + ' / ' + now + ')');
    const ahead = await page.evaluate(() => { const d = new Date(Date.now() + 60000); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); });
    await t.fill(ahead); await clearToasts();
    await page.locator('main .stopsend button', { hasText: /^Send my stop time$/ }).tap(); await page.waitForTimeout(500);
    const tt = await toasts();
    ok(!/has not come yet/.test(tt) && /Stop time sent/.test(tt), '5. a minute ahead is fine (' + tt + ')');
  });

  // ---------- 7. Learn this on the clock page ----------
  await step('7', async () => {
    await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('guided'); localStorage.removeItem('ss-learn-closed'); localStorage.removeItem('ss-why-seen'); });
    await go('#/clock', 'staff');
    const order = await page.evaluate(() => { const c = document.querySelector('main .myclock'), l = document.querySelector('main .learnthis, main .lt-mini');
      return c && l ? !!(c.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING) : null; });
    ok(order === true, '7. Learn this sits under the clock card (' + order + ')');
    const lt = page.locator('main details.learnthis');
    if (await lt.count()) {
      await lt.locator('summary').click(); await page.waitForTimeout(200);
      await go('#/clock'); // a redraw while it is open keeps it
      ok(await page.locator('main details.learnthis').count() === 1, '7. open, a redraw keeps the card');
      await page.locator('main details.learnthis summary').click(); await page.waitForTimeout(200);
      await go('#/clock');
      ok(await page.locator('main details.learnthis').count() === 0 && await page.locator('main .lt-mini').count() === 1, '7. once closed, it is one line after that');
    } else ok(false, '7. the full Learn this card on the first visit');
    await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  });

  // ---------- 8. tablet clock-out Undo ----------
  await step('8', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; S.till.sites[S.site].sessions = []; SSApp.save(true); });
    await kiosk(true);
    await tapIn('Alex', '1111');
    await page.locator('main button', { hasText: /^Clock in$/ }).first().tap(); await page.waitForTimeout(800);
    await page.clock.runFor(60000);
    await page.locator('main button', { hasText: /^Clock out$/ }).first().tap(); await page.waitForTimeout(800);
    const st = page.locator('main .stepsask button', { hasText: /^Clock out, / });
    if (await st.count()) { await st.tap(); await page.waitForTimeout(800); }
    const da = page.locator('main .drawerask button', { hasText: 'Clock out anyway' });
    if (await da.count()) { await da.tap(); await page.waitForTimeout(800); }
    ok(await page.evaluate(() => !SSApp.whoNow()) && /Locked/.test(await toasts()), '8. Clock out locks (' + (await toasts()).slice(0, 80) + ')');
    const u = page.locator('#toasttray button', { hasText: 'Undo clock out' });
    ok(await u.count() === 1, '8. the lock screen message has "Undo clock out"');
    await shot('staff-w33-undo');
    await u.tap(); await page.waitForTimeout(800);
    const id = await alexId();
    const r = await page.evaluate(id => { const S = SSApp.state(), L = S.shifts.punches[S.site].filter(p => p.pid === id), o = L.find(p => !p.out), c = L.find(p => p.out);
      return { n: L.length, cont: !!(o && c && o.in === c.out && o.undoOf === c.id), who: (SSApp.whoNow() || {}).id }; }, id);
    ok(r.cont && r.who === id, '8. Undo: on the clock again from the same second (undoOf), and Alex is tapped in again (' + JSON.stringify(r) + ')');
    // too late: another clock-out, 11 s later
    await page.locator('main button', { hasText: /^Clock out$/ }).first().tap(); await page.waitForTimeout(800);
    if (await st.count()) { await st.tap(); await page.waitForTimeout(800); }
    if (await da.count()) { await da.tap(); await page.waitForTimeout(800); }
    await page.clock.runFor(11000);
    ok(await page.locator('#toasttray button', { hasText: 'Undo clock out' }).count() === 0, '8. after 10 s the Undo is gone');
  });

  // ---------- 1. idle lock and reload on the store tablet ----------
  await step('1', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });
    await tapIn('Alex', '1111');
    ok(await page.evaluate(() => !!SSApp.whoNow()), '1. Alex tapped in (not clocked in)');
    await page.clock.runFor(25000);
    ok(await page.locator('.lockwarn').count() === 1, '1. after 25 s with no tap: "Still here?"');
    await page.clock.runFor(8000); await page.waitForTimeout(300);
    ok(await page.evaluate(() => !SSApp.whoNow() && location.hash === '#/kiosk'), '1. not working: locked after about 30 s');
    // on the clock: the owner's lock time (2 minutes)
    await tapIn('Alex', '1111');
    await page.locator('main button', { hasText: /^Clock in$/ }).first().tap(); await page.waitForTimeout(800);
    await page.clock.runFor(45000);
    ok(await page.evaluate(() => !!SSApp.whoNow()), '1. on the clock: still tapped in after 45 s');
    await page.reload(); await ready(); await page.waitForTimeout(600);
    ok(await page.evaluate(() => !SSApp.whoNow() && !SSApp.state().kioskWho), '1. after a reload, a clerk is asked for the PIN again');
    await kiosk(false);
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
