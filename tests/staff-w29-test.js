// Run: node tests/staff-w29-test.js [screenshot folder]
// Dec 27 anchor 17 playtests (a10, a11, a12), front desk round 9, in the demo:
//   1. Forgot to clock out: hour and minute lists, an empty Send says "Pick the time you left first", "I don't remember" sends
//   2. Refund: a second tap keeps the answer; after "✓ Sent" no "Next:" line and Check stays off until something changes
//   3. "How much help?" goes away by itself once this person's synced pick arrives
//   4. The tablet's Done says what it finishes ("Done: lock for the next person")
//   5. Delivery: right after an unknown barcode, "Title from the cover?" (Skip allowed); "No name on it?" goes once a name is typed
//   6. After a count-out, the next count-in form stays folded
//   7. No-PIN "Who are you?" leaves the owner out
//   8. Count-out: the lines above the count fold
//   9. The I need the owner draft is kept by person id; an old name-keyed one moves over once
//  13. The cash quiz answer about a coworker reads plainly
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

  const tapIn = async (name, pin) => { await page.locator('main .whotile', { hasText: first(name) }).first().click(); await page.waitForTimeout(300);
    for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').click();
    await page.locator('main .pinkeys button[aria-label="Enter"]').click(); await page.waitForTimeout(1000); };

  // ---------- 1, 4, 9. the store tablet ----------
  await step('1', async () => {
    await page.evaluate(p => { const S = SSApp.state(); S.shifts.punches[S.site] = [{ id: 'w29old', pid: p.id, who: p.n, in: new Date('2026-12-27T10:00:00').toISOString(), out: null, brk: 0 }]; SSApp.save(true); }, P);
    await kiosk(true, null); await go('#/kiosk', 'owner');
    await tapIn(P.n, '2580');
    const ask = page.locator('main .stopask');
    ok(await ask.locator('select.stophr').count() === 1 && await ask.locator('select.stopmin').count() === 1 && await ask.locator('button.stopforgot').count() === 1, '1. hour and minute lists and "I don\'t remember"');
    ok(/Next: Clock in for today shows here/.test(await ask.innerText()), '1. it says what happens next');
    await shot('staff-w29-stopask');
    await ask.locator('button.btn').click(); await page.waitForTimeout(300);
    ok(await ask.locator('.stoperr').isVisible() && /Pick the time you left first/.test(await ask.locator('.stoperr').innerText()), '1. an empty Send says "Pick the time you left first"');
    ok(await page.evaluate(() => { const S = SSApp.state(); return S.shifts.punches[S.site].find(p => p.id === 'w29old').out == null; }), '1. and nothing was sent');
    await ask.locator('select.stophr').selectOption('17'); await ask.locator('select.stopmin').selectOption('30');
    ok(!(await ask.locator('.stoperr').isVisible()), '1. picking an hour clears the message');
    // 4. Done says what it finishes
    const dn = await page.locator('main .kioskdone').innerText().catch(() => '');
    ok(dn === 'Done: lock for the next person', '4. the tablet\'s Done says what it finishes (' + dn + ')');
    // 9. the draft key is the person's id; an old name-keyed draft moves over once
    const k = await page.evaluate(() => SSApp.needOwnerKey());
    ok(k === 'ss-needowner-draft:p' + P.id, '9. the draft key is the tapped-in person\'s id (' + k + ')');
    await ask.locator('button.stopforgot').click(); await page.waitForTimeout(700);
    const q = await page.evaluate(() => SSApp.knowMine().map(a => a.q).find(q => /did not clock out/.test(q)) || '');
    ok(/I don't remember when I stopped\. Please add my end time\.$/.test(q), '1. "I don\'t remember" goes to the owner (' + q + ')');
    ok(await page.locator('main .kioskcard button.kioskin').count() === 1, '1. then Clock in for today is there');
    await page.evaluate(n => { localStorage.setItem('ss-needowner-draft:' + n, JSON.stringify({ q: 'Old draft words', urg: false, at: Date.now() })); location.hash = '#/needowner'; SSApp.route(); }, P.n);
    await page.waitForTimeout(700);
    const moved = await page.evaluate(n => [document.querySelector('main textarea').value, localStorage.getItem('ss-needowner-draft:' + n), !!localStorage.getItem(SSApp.needOwnerKey())], P.n);
    ok(moved[0] === 'Old draft words' && moved[1] === null && moved[2], '9. the old name-keyed draft is read once, then kept by id (' + JSON.stringify(moved) + ')');
    await page.evaluate(() => { localStorage.removeItem(SSApp.needOwnerKey()); });
    await page.evaluate(() => { SSApp.state().kioskWho = null; SSApp.save(true); });
  });

  // ---------- 7. no-PIN Who are you? ----------
  await step('7', async () => {
    const own = await page.evaluate(() => { const S = SSApp.state(); return S.shifts.team[S.site].find(p => p.tier === 'owner').n.replace(' (sample)', ''); });
    const names = await page.evaluate(() => SSShifts.staffNames());
    ok(names.length > 0 && !names.includes(own), '7. the owner is not on the no-PIN list (' + names.join(', ') + ')');
    await page.evaluate(() => { localStorage.setItem(SSApp.needOwnerKey(), JSON.stringify({ q: SSApp.stopFixText(), urg: false, at: Date.now(), app: true })); location.hash = '#/needowner'; SSApp.route(); });
    await page.waitForTimeout(700);
    const opts = await page.locator('main select[aria-label="Who are you?"] option').allInnerTexts();
    ok(opts.length > 1 && !opts.includes(own), '7. "Who are you?" leaves the owner out (' + opts.join(', ') + ')');
    await page.evaluate(() => localStorage.removeItem(SSApp.needOwnerKey()));
    await kiosk(false);
  });

  // ---------- 2. refund ----------
  await step('2', async () => {
    await go('#/home', 'staff'); await go('#/away/refund', 'staff');
    const pick = async (q, a) => { await page.locator('main .seg[aria-label="' + q + '"] button', { hasText: a }).first().click(); await page.waitForTimeout(150); };
    await pick('Did they buy it here?', 'Yes'); await pick('How is it?', 'Like new'); await pick('How is it?', 'Like new');
    ok(await page.locator('main .seg[aria-label="How is it?"] button', { hasText: 'Like new' }).getAttribute('aria-pressed') === 'true', '2. a second tap keeps the answer');
    await pick('When did they buy it?', 'In the last'); await pick('Proof they bought it here?', 'Receipt'); await pick('How did they pay?', 'Cash');
    await page.locator('main .away-ans input[type=number]').fill('30');
    await page.locator('main .away-ans button.chkbtn').click(); await page.waitForTimeout(1800);
    await page.locator('main .away-ans input[type=tel]').fill('555-0100');
    await page.locator('main .away-ans button', { hasText: 'Send to the owner (needed today)' }).click(); await page.waitForTimeout(500);
    ok(await page.locator('main .sentowner').count() === 1, '2. sent');
    const pl = await page.locator('main .retpin').innerText().catch(() => '');
    ok(/^→ Over your limit: sent to the owner\./.test(pl) && !/Next:/.test(await main()), '2. after the send: "Over your limit: sent to the owner.", no "Next:" line (' + pl + ')');
    ok(await page.locator('main .away-ans button.chkbtn').isDisabled(), '2. Check stays off after the send');
    await go('#/away/refund', 'staff');
    ok(await page.locator('main .away-ans button.chkbtn').isDisabled(), '2. and after a redraw');
    await page.locator('main .away-ans input[type=number]').fill('31');
    ok(!(await page.locator('main .away-ans button.chkbtn').isDisabled()), '2. a changed amount turns Check back on');
  });

  // ---------- 3. help choice arrives by sync ----------
  await step('3', async () => {
    await page.evaluate(() => { const S = SSApp.state(); localStorage.removeItem('shop-steady-helpwho'); localStorage.removeItem('shop-steady-mode'); if (S.ramp) delete S.ramp.modes; SSApp.save(true); });
    await go('#/home', 'staff');
    ok(await page.locator('main .modeask').count() === 1, '3. not picked yet: asked');
    await page.evaluate(() => { const S = SSApp.state(); S.ramp = S.ramp || {}; S.ramp.modes = {}; S.ramp.modes[String(SSApp.me()).trim().toLowerCase()] = { m: 'expert', at: new Date().toISOString() }; document.dispatchEvent(new Event('ss-sync')); });
    await page.waitForTimeout(200);
    ok(await page.locator('main .modeask').count() === 0, '3. the synced pick arrives: the card goes away by itself');
    await page.evaluate(() => SSApp.setHelpLevel && SSApp.setHelpLevel('expert'));
  });

  // ---------- 5. delivery ----------
  await step('5', async () => {
    await go('#/checkin', 'staff');
    await page.evaluate(() => { const d = document.querySelector('main .surprisebox'); if (d) d.open = true; });
    await page.locator('main .surprisebox button', { hasText: 'Start checking it in' }).click(); await page.waitForTimeout(300);
    const any = page.locator('main .fromanyway');
    ok(await any.isVisible() && await any.innerText() === 'No name on it? Start anyway', '5. with no name: "No name on it? Start anyway"');
    await page.locator('main .surprisebox input').fill('Ingram');
    ok(!(await any.isVisible()) && await page.locator('main .surprisebox button', { hasText: 'Start checking it in' }).isVisible(), '5. once a name is typed, "No name on it?" goes and Start checking it in stays');
    await page.locator('main .surprisebox button', { hasText: 'Start checking it in' }).click(); await page.waitForTimeout(600);
    const sc = page.locator('main input[aria-label="Barcode"]');
    await sc.fill('9780000000019'); await sc.press('Enter'); await page.waitForTimeout(700);
    const ta = page.locator('main .titleask');
    ok(await ta.count() === 1 && /Title from the cover\?/.test(await ta.innerText()) && await ta.locator('button', { hasText: 'Skip' }).count() === 1, '5. right after the scan: "Title from the cover?" with Skip');
    ok(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label') === 'Barcode'), '5. the scan box keeps the focus');
    await shot('staff-w29-titleask');
    await ta.locator('input').fill('A Cover Title'); await ta.locator('button', { hasText: 'Save title' }).click(); await page.waitForTimeout(400);
    ok(await page.locator('main .titleask').count() === 0 && /A Cover Title/.test(await main()), '5. the title is saved on the line');
    await sc.fill('9780000000026'); await sc.press('Enter'); await page.waitForTimeout(700);
    await page.locator('main .titleask button', { hasText: 'Skip' }).click(); await page.waitForTimeout(200);
    ok(await page.locator('main .titleask').count() === 0, '5. Skip closes it');
  });

  // ---------- 6, 8. drawer ----------
  await step('6', async () => {
    await go('#/home', 'staff');
    await page.evaluate(() => { const S = SSApp.state(), site = S.site, t = S.till.sites[site]; t.float = 150;
      t.sessions = [{ id: 'w29s', site, who: SSApp.me(), inAt: new Date(Date.now() - 4 * 36e5).toISOString(), inTotal: 150, inCount: {}, inWant: 150, events: [], sales: 0, refunds: 0, closeAt: new Date(Date.now() - 5 * 6e4).toISOString(), closedBy: SSApp.me(), outTotal: 150, diff: 0 }];
      Object.keys(localStorage).filter(k => k.startsWith('ss-till-')).forEach(k => localStorage.removeItem(k)); SSApp.save(true); });
    await go('#/till', 'staff');
    const f = await page.evaluate(() => { const d = document.querySelector('main details.tillnext'); return d ? [d.open, /Count the drawer in/.test(d.innerText)] : null; });
    ok(!!f && !f[0] && f[1], '6. after a count-out the next count-in is folded (' + JSON.stringify(f) + ')');
  });
  await step('8', async () => {
    await page.evaluate(() => { const S = SSApp.state(), site = S.site, t = S.till.sites[site];
      t.sessions = [{ id: 'w29o', site, who: SSApp.me(), inAt: new Date(Date.now() - 4 * 36e5).toISOString(), inTotal: 150, inCount: {}, inWant: 150, events: [], sales: null, refunds: null }]; SSApp.save(true); });
    await go('#/till/out', 'staff');
    ok(await page.locator('main details.outhelp').count() === 1 && !(await page.locator('main a.tillrefund').isVisible()), '8. counting out: the lines above the count fold');
    ok(!/[Ss]hould be \$/.test(await main()), '8. still no expected amount while counting');
    await shot('staff-w29-countout');
    await page.evaluate(() => { const S = SSApp.state(); S.till.sites[S.site].sessions = []; SSApp.save(true); });
    await go('#/till', 'staff');
    ok(await page.locator('main details.outhelp').count() === 0 && await page.locator('main a.tillrefund').isVisible(), '8. the main drawer screen keeps them as before');
  });

  ok(!errs.length, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
