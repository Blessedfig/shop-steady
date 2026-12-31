// Run: node tests/staff-w36-test.js [screenshot folder]
// Dec 28 anchor 24 playtests (a10, a11, a12), front desk round 36:
//   1. Security: wrong PINs typed with no name ("Someone else") never lock a named person. The database counts them
//      against the whole tablet login, so this device stops sending them one miss before that lock (signed in).
//   2. The public "Who's working?" tile says nothing about a clock-in left open; the person sees it after their PIN.
//   3. Untrained closer: "Before close: 5-min cash quiz (needed to count the drawer) ›" at clock-in and on the closing
//      checklist; the paper way at closing is 3 lines and a "More" fold.
//   4. At closing the full count leads under the heading "Count the drawer out".
//   5. "1 try left" (not "1 tries"); in 4:01, out 4:04 counts 3 min.
//   6. Refund answers come back after a reload (same person) and go on a lock.
//   7. "Sent to the owner. Now tap Clock in" goes away once clocked in.
//   8. Check-in: a title that matches a saved customer request says who asked.
//   9. Closing steps at clock-out: Done / Leave for the owner name their step for screen readers.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

async function signedIn() {
  const { open } = require('./helpers-signedin.js');
  const team = [{ id: 'pO', n: 'Olive', tier: 'owner' }, { id: 'pK', n: 'Kayla', tier: 'staff' }, { id: 'pM', n: 'Max', tier: 'manager' }];
  // the database's rule (pins.sql, Dec 28): 5 misses with no name stop only PINs with no name; a tapped name never waits on them
  let miss = 0, sent = 0;
  const db = { roles: { 'me@t.local': 'owner' }, pins: { 1111: 'pK', 3333: 'pM' }, levels: { pK: 'staff', pM: 'manager', pO: 'owner' },
    docs: { shifts: { version: 1, data: { v: 1, team: { main: team }, sched: { main: [] }, punches: { main: [] }, checks: {}, lists: {}, published: {} } } },
    rpc: { check_pin: a => { if (a.p_person) return { id: db.pins[a.p_pin] === a.p_person ? a.p_person : null, left: 4 };
      sent++; if (miss >= 5) return { locked: 300 }; const id = db.pins[a.p_pin] || null; if (id) return { id }; miss++; return miss >= 5 ? { id: null, locked: 300 } : { id: null, left: 5 - miss }; } } };
  const t = await open(db, {});
  try {
    await t.start('me@t.local', { 'shop-steady-kiosk': 'main' });
    const toasts = () => t.p.locator('#toasttray').innerText().catch(() => '');
    const tap = async (name, pin) => {
      await t.p.evaluate(() => { document.querySelectorAll('#toasttray .toast').forEach(x => x.remove()); SSApp.lockNow(); }); await t.p.waitForTimeout(500);
      await t.p.locator('main .whotile', { hasText: name }).click();
      for (const k of pin) await t.p.locator('main .pinkeys button[aria-label="' + k + '"]').click();
      await t.p.locator('main .pinkeys button[aria-label="Enter"]').click(); await t.p.waitForTimeout(700);
      return t.p.evaluate(() => (SSApp.whoNow() || {}).n || null);
    };
    await t.p.evaluate(() => { location.hash = '#/kiosk'; SSApp.route(); }); await t.p.waitForTimeout(900);
    let said = '';
    for (let i = 0; i < 6; i++) { await tap('Someone else', '2468'); said = await toasts(); }
    ok(sent === 6 && miss === 5, '1. "Someone else": every PIN is sent to the database, which counts them (' + miss + ' misses, ' + sent + ' sent)');
    ok(/Too many tries/.test(said) && !/paused on this tablet/.test(said), '1. after 5 misses it says to wait, with no device-side pause (' + said.trim() + ')');
    ok(await tap('Kayla', '1111') === 'Kayla', '1. Kayla\'s right PIN on her tile still opens it');
    ok(await tap('Max', '1111') === null && /did not match/.test(await toasts()), '1. a wrong PIN on a name is still just a miss for that name');
  } finally { await t.b.close(); }
  if (t.errs.length) ok(false, 'signed-in page errors: ' + t.errs.slice(0, 3).join(' | '));
}

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  try { await signedIn(); } catch (e) { ok(false, '1 threw: ' + String(e.message || e).split('\n')[0]); }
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
  await page.clock.install({ time: new Date('2026-12-28T18:00:00') }); // a Monday evening (closing)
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
    const T = S.shifts.team[site].filter(p => !p.left && !p.leaving), st = T.filter(p => p.tier === 'staff');
    st[0].pinHash = await SSShifts.hashPin(site, '2580'); st[1].pinHash = await SSShifts.hashPin(site, '2468');
    SSApp.tillSeedDemo && SSApp.tillSeedDemo(); S.till.trained = {}; S.till.trained[st[0].n] = true; S.till.trained[SSApp.me()] = true;
    S.till.sites[site].sessions = []; S.shifts.punches[site] = []; S.shifts.sched[site] = []; SSApp.save(true);
    return { id: st[0].id, n: st[0].n, id2: st[1].id, n2: st[1].n }; });
  const first = n => n.replace(' (sample)', '').split(' ')[0];
  const kiosk = (on, who) => page.evaluate(([on, w]) => { const S = SSApp.state(); if (on){ localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = w ? Object.assign({ at: Date.now(), since: Date.now() }, w) : null; }
    else { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); S.kioskWho = null; } SSApp.save(true); }, [on, who]);
  const iso = s => new Date(s).toISOString();

  // ---------- 5. "1 try left" and minutes between the times shown ----------
  await step('5', async () => {
    await kiosk(true, null); await go('#/kiosk', 'staff');
    await page.locator('main .whotile', { hasText: first(P.n) }).click();
    let said = '';
    for (let i = 0; i < 4; i++) { await clearToasts(); for (const k of '1212') await page.locator('main .pinkeys button[aria-label="' + k + '"]').click();
      await page.locator('main .pinkeys button[aria-label="Enter"]').click(); await page.waitForTimeout(400); said = await toasts(); }
    ok(/1 try left before/.test(said) && !/tries left/.test(said), '5. the 4th miss says "1 try left" (' + said.trim() + ')');
    await page.evaluate(() => { SSApp.state().shifts.pinMiss = {}; SSApp.save(true); });
    const m = await page.evaluate(([a, b2, c2, d2]) => [SSShifts.minutesOf({ in: a, out: b2, brk: 0 }), SSShifts.minutesOf({ in: c2, out: d2, brk: 0 })],
      [iso('2026-12-28T16:01:50'), iso('2026-12-28T16:04:10'), iso('2026-12-27T10:00:50'), iso('2026-12-27T10:03:10')]);
    ok(m[0] === 3, '5. in 4:01, out 4:04 counts 3 min (' + m[0] + ')');
    ok(m[1] === 2, '5. a punch from before Dec 28 keeps its count, so saved pay runs never change (' + m[1] + ')');
    await kiosk(false);
  });

  // ---------- 2 + 7. open clock-in from yesterday: plain tile, the box after the PIN, toast gone after Clock in ----------
  await step('2', async () => {
    await page.evaluate(P => { const S = SSApp.state(); S.shifts.punches[S.site] = [{ id: 'w36old', pid: P.id2, who: P.n2, in: new Date('2026-12-27T10:00:00').toISOString(), out: null, brk: 0, via: 'tablet' }]; SSApp.save(true); }, P);
    await kiosk(true, null); await go('#/kiosk', 'staff'); await page.waitForTimeout(400);
    const tile = await page.locator('main .whotile', { hasText: first(P.n2) }).innerText();
    ok(!/left open|owner told/.test(tile), '2. the public tile says nothing about the open clock-in (' + tile.replace(/\n/g, ' ') + ')');
    await page.locator('main .whotile', { hasText: first(P.n2) }).click();
    for (const k of '2468') await page.locator('main .pinkeys button[aria-label="' + k + '"]').click();
    await page.locator('main .pinkeys button[aria-label="Enter"]').click(); await page.waitForTimeout(800);
    ok(await page.locator('main .stopask').count() === 1, '2. after the PIN, the person sees the stop-time box');
    await page.locator('main .stopask .stopforgot').click(); await page.waitForTimeout(1500);
    ok(/Now tap Clock in/.test(await toasts()), '7. "Sent to the owner. Now tap Clock in" shows');
    await page.locator('main .kioskin').click(); await page.waitForTimeout(600);
    const tt = await toasts();
    ok(!/Now tap Clock in/.test(tt), '7. once clocked in it is gone (' + tt.trim() + ')');
  });

  // ---------- 3. untrained closer at clock-in, on the checklist, and the paper way ----------
  await step('3', async () => {
    await page.evaluate(P => { const S = SSApp.state(); S.shifts.sched[S.site] = [{ id: 'w36s', date: '2026-12-28', start: '14:00', end: '20:00', who: P.n2 }]; S.till.sites[S.site].sessions = []; SSApp.save(true); }, P);
    await go('#/kiosk', 'staff');
    const tl = await page.locator('main .traincloser').first().innerText().catch(() => '');
    ok(/^Before close: 5-min cash quiz \(needed to count the drawer\) ›$/.test(tl.trim()) && await page.locator('main .traincloser a[href="#/cashtrain"]').count() === 1, '3. clock-in, no drawer open: "' + tl.trim() + '"');
    await shot('staff-w36-clockin');
    await go('#/checklists/close', 'staff');
    const bd = await page.locator('main .trainbadge').first().innerText().catch(() => '');
    ok(/Before close: 5-min cash quiz/.test(bd), '3. closing checklist drawer step: "' + bd + '"');
    await go('#/till', 'staff');
    await page.locator('main details.tillcant > summary').click(); await page.waitForTimeout(150);
    const lis = await page.locator('main details.tillclose > ol > li').count(), more = page.locator('main details.tillclose details.tillmore');
    ok(lis === 3 && await more.count() === 1 && !(await more.evaluate(d => d.open)), '3. the paper way is 3 lines and a closed "More" (' + lis + ')');
    ok(await more.locator('.safeuncounted').count() === 1, '3. the drawer-in-the-safe button is under More');
    await page.locator('main button.nosafe').click(); await page.waitForTimeout(300);
    ok(await page.evaluate(() => document.querySelector('main details.tillmore').open && document.activeElement.classList.contains('safeuncounted')), '3. "No time" opens More and goes to its button');
    await shot('staff-w36-paper');
  });

  // ---------- 9. closing steps at clock-out name their step ----------
  await step('9', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.checks[S.site + ':2026-12-28'] = {}; SSApp.save(true); });
    await kiosk(true, { id: P.id2, n: P.n2 }); await go('#/home', 'staff');
    await clearToasts(); await page.locator('main .homeout button', { hasText: 'Clock out' }).click(); await page.waitForTimeout(500);
    const r = page.locator('main .stepsask .stepsrow').first(), t = (await r.locator('> span').first().innerText()).trim();
    const lab = await r.locator('button', { hasText: 'Leave for the owner' }).getAttribute('aria-label');
    ok(lab === 'Leave for the owner: ' + t, '9. "Leave for the owner" says its step (' + lab + ')');
    const own = await r.locator('.row > :first-child').getAttribute('aria-label');
    ok(!!own && own.endsWith(': ' + t), '9. the first button says its step too (' + own + ')');
    await page.locator('main .stepsask button', { hasText: 'Not yet' }).click();
    await kiosk(false);
    await page.evaluate(P => { const S = SSApp.state(); S.shifts.punches[S.site] = []; S.shifts.sched[S.site] = []; S.till.trained[P.n2] = true; SSApp.save(true); }, P);
  });

  // ---------- 4. closing count leads under "Count the drawer out" ----------
  await step('4', async () => {
    await go('#/till', 'staff');
    const hd = page.locator('main .closeall h2.closeallhead');
    ok(await hd.count() === 1 && (await hd.innerText()).trim() === 'Count the drawer out' && await page.locator('main .closeall .closeallbtn').count() === 1, '4. the closing count leads, headed "Count the drawer out"');
    ok(/Starting a shift instead\? Count the drawer in/.test(await page.locator('main details.tillinfold > summary').innerText()), '4. count-in stays folded below');
    await shot('staff-w36-closehead');
  });

  // ---------- 6. refund answers after a reload ----------
  await step('6', async () => {
    await go('#/away/refund', 'staff');
    const groups = page.locator('main .seg[role="group"]'), n = await groups.count();
    for (let i = 0; i < n; i++) await groups.nth(i).locator('button').first().click();
    const before = await page.locator('main .seg button[aria-pressed="true"]').count();
    await page.reload(); await ready();
    await go('#/away/refund', 'staff');
    const after = await page.locator('main .seg button[aria-pressed="true"]').count();
    ok(n >= 4 && before === n && after === n, '6. after a reload all ' + n + ' answers are still picked (' + before + ' → ' + after + ')');
    await page.evaluate(() => document.dispatchEvent(new Event('ss-lock')));
    const kept = await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('ss-retkeep:')).length);
    ok(kept === 0, '6. a lock drops the kept answers');
  });

  // ---------- 8. check-in: a saved request for that title ----------
  await step('8', async () => {
    await page.evaluate(() => { const S = SSApp.state(), site = S.site; S.wants = S.wants || {}; S.wants.list = (S.wants.list || []).concat([{ id: 'w36w', site, status: 'new', name: 'Dana Test', contact: '555-0100', text: 'The Hobbit, hardcover', at: new Date().toISOString() }]);
      (S.receiving = S.receiving || []).unshift({ id: 'w36r', site, ven: 'Ingram', ref: '', eta: '', at: '2026-12-28', status: 'arrived', surprise: true, lines: [{ id: 'w36l', code: '9780000000017', t: 'The Hobbit', qty: 0, got: 1, bad: 0 }], charges: [], by: 'x' }); SSApp.save(true); });
    await go('#/checkin/w36r', 'staff');
    const hint = await page.locator('main .cireq').first().innerText().catch(() => '');
    ok(/^1 saved request mentions "Hobbit": Dana\. Let Dana know it's here ›$/.test(hint.trim()), '8. "' + hint.trim() + '"');
    await page.locator('main .cireq a').click(); await page.waitForTimeout(700);
    ok(/#\/pickup/.test(page.url()) && (await page.locator('main input[type="search"]').inputValue()) === 'Hobbit', '8. the link opens Customer pickup on "Hobbit"');
    await page.evaluate(() => { const S = SSApp.state(); S.wants.list = S.wants.list.filter(x => x.id !== 'w36w'); S.receiving = S.receiving.filter(x => x.id !== 'w36r'); SSApp.save(true); });
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
