// Run: node tests/staff-w32-test.js [screenshot folder]
// Dec 28 anchor 20 playtests (a09, a10, a11, a12), front desk round 12, in the demo:
//   1. Refund amount is tax included: 25.32 with 5.5% tax says "That's $24.00 before tax." (no tax added again)
//   2. A closing step ticked by someone who has clocked out since comes off only with a manager's PIN, and the step
//      says "Unticked by … at …" to everyone (and to the owner)
//   3. Cash training gate: one big "Take the 5-min quiz now, then count"; the rest under "Can't now? ›"
//   4. Old clock-in from an earlier day: front desk sees no line since fixp14; the owner is told (staff-w30 checks it)
//   5. Right after your own PIN: no "Using the app as … Not you?"; no shift: "Not on today's schedule. That's OK, your hours still count."
//   6. Hi card "This week so far: 2 min" (the same figure as My hours)
//   7. Start time sent: the drawer says "Your start time (9:56 AM) is with the owner. Your hours are safe." (no "Clock in first")
//   8. Right after "Drawer started", the count-out stays folded (even after 2 PM, before 4 PM)
//   9. Check in: a damage photo changes only its own line; Done waits for a photo still saving ("Saving…")
//  10. Toasts about one item: a newer one replaces it, and toastDone closes it ("Unticked: … Undo" goes on the re-tick)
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
  const pad = async (pin, scope) => { const s = scope || page.locator('main'); for (const k of pin) await s.locator('.pinkeys button[aria-label="' + k + '"]').first().tap(); await s.locator('.pinkeys button[aria-label="Enter"]').first().tap(); await page.waitForTimeout(700); };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.tillCard, null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => { const S = SSApp.state(), site = S.site; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    SSApp.tillSeedDemo && SSApp.tillSeedDemo(); S.till.trained = {}; S.till.sites[site].sessions = [];
    S.shifts.punches[site] = []; S.shifts.sched[site] = []; SSApp.save(true); });
  const kiosk = on => page.evaluate(on => { const S = SSApp.state(); if (on){ localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); }
    else { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); } S.kioskWho = null; SSApp.save(true); }, on);
  const tapIn = async (n, pin) => { await go('#/kiosk', 'owner'); await page.locator('main .whotile', { hasText: n }).first().tap(); await pad(pin); };

  // ---------- 1. refund: tax taken out, not added ----------
  await step('1', async () => {
    await page.evaluate(() => { SSApp.salesTax = () => 5.5; });
    await go('#/away/refund', 'staff');
    await page.locator('main input[aria-label="Amount in dollars"]').fill('25.32'); await page.waitForTimeout(150);
    const tin = await page.locator('main .taxin').innerText();
    ok(tin === "Receipt total, tax included. That's $24.00 before tax.", '1. 25.32 → "' + tin + '"');
    ok(!/With 5\.5% tax/.test(await main()), '1. no tax added on top');
    await page.locator('main input[aria-label="Amount in dollars"]').fill(''); await page.waitForTimeout(100);
  });

  // ---------- 5 + 6. the Hi card right after a PIN ----------
  await step('5', async () => {
    await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.team[S.site].find(x => /^Alex/.test(x.n)), t = Date.now();
      S.shifts.punches[S.site] = [{ id: 'w32a', pid: p.id, who: p.n, in: new Date(t - 30 * 6e4).toISOString(), out: new Date(t - 28 * 6e4).toISOString(), brk: 0, via: 'tablet' }]; SSApp.save(true); });
    await kiosk(true);
    await tapIn('Alex', '1111');
    const t = await main();
    ok(!/Using the app as/.test(t), '5. right after the PIN: no "Using the app as … Not you?"');
    ok(/This week so far: 2 min ·/.test(t), '6. "This week so far: 2 min" (' + (t.match(/This week so far: [^·]*/) || [''])[0] + ')');
    // with no clock-out today yet (the line is left out after clocking out, anchor 6)
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });
    await go('#/kiosk');
    ok(/Not on today's schedule\. That's OK, your hours still count\./.test(await main()), '5. no shift: "Not on today\'s schedule. That\'s OK, your hours still count."');
    await shot('staff-w32-hi');
  });

  // ---------- 2 + 10. a closer's tick after they clocked out ----------
  await step('2', async () => {
    const st = await page.evaluate(() => { const S = SSApp.state(), L = SSShifts.lists().close, i = L.findIndex(t => !/clock|drawer|till|sold out|reorder|low stock|register/i.test(t)),
      sam = S.shifts.team[S.site].find(x => /^Sam/.test(x.n)), t = Date.now();
      S.shifts.checks[S.site + ':2026-12-28'] = { ['close' + i]: { t: L[i], by: sam.n, at: new Date(t - 20 * 6e4).toISOString(), photo: null } };
      S.shifts.punches[S.site].push({ id: 'w32s', pid: sam.id, who: sam.n, in: new Date(t - 3 * 36e5).toISOString(), out: new Date(t - 10 * 6e4).toISOString(), brk: 0, via: 'tablet' });
      SSApp.save(true); return { i, t: L[i] }; });
    ok(st.i >= 0, '2. a plain closing step: ' + st.t);
    await go('#/checklists');
    await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
    const row = page.locator('main label.checkrow', { hasText: st.t }).first(), box = () => row.locator('input[type=checkbox]');
    const ticked = () => page.evaluate(s => { const S = SSApp.state(), d = S.shifts.checks[S.site + ':2026-12-28'] || {}; return Object.keys(d).some(k => k !== '_off' && d[k] && d[k].t === s.t); }, st);
    await box().click(); await page.waitForTimeout(400);
    const ask = page.locator('main .cl-offask');
    ok(await ask.count() === 1 && /Sam ticked this and has clocked out\./.test(await ask.innerText()) && /a manager or the owner types their PIN/.test(await ask.innerText()), '2. asks for a manager\'s PIN (' + (await ask.innerText().catch(() => '')).replace(/\n/g, ' ').slice(0, 90) + ')');
    ok(await box().isChecked() && await ticked(), '2. still ticked until then');
    await clearToasts();
    await pad('1111', ask);
    ok(await ticked() && /not a manager's/.test(await toasts()), '2. Alex\'s own PIN does not take it off');
    await clearToasts();
    await pad('3333', ask);
    ok(!(await ticked()) && !(await box().isChecked()), '2. a manager\'s PIN takes it off');
    const off = await row.locator('.cl-off').innerText().catch(() => '');
    ok(/Unticked by Alex at .*\d:\d\d [AP]M with Jordan's PIN \(ticked by Sam /.test(off), '2. the step says so to Alex (a clerk): "' + off.trim() + '"');
    const rec = await page.evaluate(() => { const S = SSApp.state(); return (S.shifts.checks[S.site + ':2026-12-28']._off || []).slice(-1)[0]; });
    ok(rec && rec.late && /^Alex/.test(rec.off) && /^Jordan/.test(rec.ok), '2. kept for the owner, marked late: ' + JSON.stringify(rec));
    ok(/Unticked:/.test(await toasts()), '10. "Unticked: … Undo" shows');
    await box().evaluate(el => el.click()); await page.waitForTimeout(500); // the box itself (the toast may sit over it)
    ok(await ticked() && !/Unticked:/.test(await toasts()), '10. ticked again: the Unticked toast is gone (' + (await toasts()).replace(/\n/g, ' ') + ')');
    // the owner sees the line too
    await page.evaluate(s => { const S = SSApp.state(), d = S.shifts.checks[S.site + ':2026-12-28']; Object.keys(d).forEach(k => { if (k !== '_off' && d[k].t === s.t) delete d[k]; }); SSApp.save(true); }, st);
    await kiosk(false); await go('#/checklists', 'owner');
    await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
    ok((await page.locator('main .cl-off').allInnerTexts()).some(t => /Unticked by Alex at .* with Jordan's PIN/.test(t)), '2. the owner sees "Unticked by Alex at …"');
    // the clerk's own fresh tick still comes off with no PIN (nobody clocked out since)
    await page.evaluate(() => { const S = SSApp.state(); delete S.shifts.checks[S.site + ':2026-12-28']; SSApp.save(true); });
  });

  // ---------- 10. toasts about one item ----------
  await step('10', async () => {
    await clearToasts();
    await page.evaluate(() => { SSApp.undoToast('Sam isn\'t told until you tap Tell.', () => {}, 12000, 'Tell Sam', { item: 'tell:Sam' }); SSApp.toast('Saved: other', { item: 'x' }); });
    ok(/isn't told/.test(await toasts()), '10. the Tell reminder shows');
    await page.evaluate(() => SSApp.toastDone('tell:Sam'));
    ok(!/isn't told/.test(await toasts()), '10. once told (toastDone), it goes');
    await page.evaluate(() => { SSApp.undoToast('First', () => {}, 12000, null, { item: 'y', keep: true }); SSApp.undoToast('Second', () => {}, 12000, null, { item: 'y', keep: true }); });
    const t = await toasts();
    ok(/Second/.test(t) && !/First/.test(t), '10. a newer message about the same item replaces the older one');
    const src = fs.readFileSync(path.join(ROOT, 'app/shifts.js'), 'utf8');
    ok(/A\.toastDone\('tell:'\+p\.n\)/.test(src) && /\{item:'tell:'\+who\}/.test(src), '10. Tell sends close that person\'s "isn\'t told" toast');
    await clearToasts();
  });

  // ---------- 3. cash training gate ----------
  await step('3', async () => {
    await page.clock.setSystemTime(new Date('2026-12-28T17:30:00'));
    await go('#/till', 'staff');
    const card = page.locator('main .card', { hasText: 'Cash training first' });
    const a = card.locator('a.cashtrainnow');
    ok(await a.count() === 1 && (await a.innerText()).trim() === 'Take the 5-min quiz now, then count', '3. one big button: "Take the 5-min quiz now, then count"');
    const vis = await card.evaluate(el => [...el.querySelectorAll('button, a, p')].filter(x => x.offsetParent && !x.closest('details:not([open]) > :not(summary)')).map(x => x.textContent.trim()).filter(Boolean));
    // fixw38 (anchor 26): the "Can't now?" choices are buttons in view; the steps and rules stay folded under More
    ok(!vis.some(t => /change was wrong|Write each number/i.test(t)), '3. the long steps stay folded (' + vis.join(' | ').slice(0, 160) + ')');
    ok(/^More/.test((await card.locator('details.tillcant > summary').innerText()).trim()), '3. the fold says "More: …"');
    await card.locator('details.tillcant > summary').click(); await page.waitForTimeout(150);
    ok(await card.locator('button.nosafe').isVisible() && await card.locator('a[href="#/away/wrongchange"]').isVisible(), '3. opened: the safe way and the wrong-change answer are there');
    await shot('staff-w32-gate');
  });

  // ---------- 7 + 8. start time sent; right after the count-in ----------
  await step('7', async () => {
    await page.clock.setSystemTime(new Date('2026-12-28T15:05:00'));
    await go('#/checklists', 'staff'); await page.locator('main .seg button[data-part="open"]').click(); await page.waitForTimeout(300); // not the closing list (that opens the count-out)
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; S.till.trained[SSApp.me()] = '2026-12-01'; if (SSShifts.meName()) S.till.trained[SSShifts.meName()] = '2026-12-01'; S.till.sites[S.site].sessions = []; SSApp.save(true); });
    await go('#/till', 'staff');
    ok(/Clock in first/.test(await main()), '7. before: "Clock in first"');
    await page.evaluate(() => SSApp.ownerAsk('TIME FIX: The app did not save my clock-in on Mon, Dec 28 (the phone showed 10:04 AM). I started at 9:56 AM. Please add my start time.'));
    await go('#/till', 'staff');
    const t = await main();
    ok(/Your start time \(9:56 AM\) is with the owner\. Your hours are safe\./.test(t) && !/Clock in first/.test(t) && !/Not clocked in yet/.test(t), '7. "Your start time (9:56 AM) is with the owner. Your hours are safe." and no "Clock in first"');
    // 8. count in: the result stays, the count-out stays folded (3 PM is after 2 PM, before 4 PM)
    await page.evaluate(() => { const d = document.querySelector('main details.tillinfold'); if (d) d.open = true; }); // fixw35: after 2 PM the count-in waits in a fold
    const form = page.locator('main form').first();
    const fl = await page.evaluate(() => SSApp.state().till.sites[SSApp.state().site].float);
    await form.locator('input[name="b20"]').fill(String(Math.floor(fl / 20))); const rest = Math.round((fl % 20) * 100) / 100;
    if (rest) await form.locator('input[name="b1"]').fill(String(rest));
    await form.locator('button[type=submit]').click(); await page.waitForTimeout(800);
    const s = await page.evaluate(() => SSApp.state().till.sites[SSApp.state().site].sessions.filter(x => !x.closeAt).length);
    ok(s === 1, '8. drawer counted in');
    const fold = page.locator('main details.tillout-fold');
    ok(await fold.count() === 1 && !(await fold.evaluate(d => d.open)), '8. right after the count-in at 3 PM the count-out stays folded');
    await go('#/home', 'staff'); await page.waitForTimeout(100);
    await page.evaluate(() => { SSApp.knowMine().forEach(a => { a.done = 'closed'; }); const S = SSApp.state(); S.till.sites[S.site].sessions = []; SSApp.save(true); });
  });

  // ---------- 9. check in: the damage photo ----------
  await step('9', async () => {
    const src = fs.readFileSync(path.join(ROOT, 'app/frontdesk.js'), 'utf8');
    const fn = src.slice(src.indexOf('async function damagePhoto'), src.indexOf('const doneTap'));
    ok(fn.length > 50 && !/\btap\(l,/.test(fn) && /ciphotos/.test(fn), '9. the photo save changes its own line, not the whole list');
    ok(/Saving…/.test(src.slice(src.indexOf('const doneTap'), src.indexOf('const doneTap') + 400)) && (src.match(/big\('Done checking in', doneTap\(/g) || []).length === 2, '9. both Done buttons wait for a photo still saving ("Saving…")');
  });

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
