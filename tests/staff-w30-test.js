// Run: node tests/staff-w30-test.js [screenshot folder]
// Dec 27 anchor 18 playtests (a03, a10, a11, a12), front desk round 10, in the demo:
//   1. A coworker's old open clock-in: front desk sees one line with no name or time, and the owner is told once by
//      itself (not under the clerk's My questions); a manager still sees the name and Tell the owner
//   2. Clock-out with a refund waiting on the owner: "Waiting on the owner: nothing for you to do…", not "finish them"
//   3. The forgotten clock-out card: "Those hours show once the owner OKs your stop time." (no "counts 0 hours")
//   4. My hours and pay on the store tablet: hours always show; only the dollars wait behind "Show my pay"
//   5. Cash training: first-week card says "Do this before your first shift: the register needs it ›"; the owner's
//      Needs you says "Kayla hasn't done the cash training" for a scheduled clerk (owner only)
//   6. Count-out: one "Where do I find this? ›" fold holds the register help; the limit line reads in order; the
//      blind count says what it means; no expected amount and no live over/short while counting
//   7. Delivery: "Mark 1 damaged"; with every copy already marked it adds a damaged copy
//   8. The "⏱ This screen also times…" line shows once per person, then a small ⏱ link
//   9. "Clock out now (PIN) ›" on the tablet's checklist clocks the tapped-in person out; Recount says "until you clock out or …"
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
  await page.clock.install({ time: new Date('2026-12-28T11:00:00') }); // a Monday morning
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (t) SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(700); };
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  const main = () => page.locator('main').innerText();
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.tillCard, null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  const P = await page.evaluate(() => { const S = SSApp.state(), site = S.site; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const T = S.shifts.team[site].filter(p => !p.left && !p.leaving), st = T.filter(p => p.tier === 'staff'), mg = T.find(p => p.tier === 'manager');
    SSApp.tillSeedDemo && SSApp.tillSeedDemo(); S.till.trained = {}; S.till.sites[site].sessions = [];
    S.shifts.punches[site] = []; S.shifts.sched[site] = []; SSApp.save(true);
    return { id: st[0].id, n: st[0].n, id2: st[1].id, n2: st[1].n, mid: mg.id, mgr: mg.n }; });
  const first = n => n.replace(' (sample)', '').split(' ')[0];
  const kiosk = (on, who) => page.evaluate(([on, w]) => { const S = SSApp.state(); if (on){ localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = w ? Object.assign({ at: Date.now(), since: Date.now() }, w) : null; }
    else { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); S.kioskWho = null; } SSApp.save(true); }, [on, who]);

  // ---------- 5. cash training (before anyone is trained) ----------
  await step('5', async () => {
    await go('#/home', 'staff');
    const fw = await page.evaluate(() => { const el = window.SSRamp && SSRamp.firstWeek && SSRamp.firstWeek(); return el ? el.textContent : ''; });
    ok(/Do this before your first shift: the register needs it/.test(fw), '5. first-week card: "Do this before your first shift: the register needs it" (' + fw.replace(/\s+/g, ' ').slice(0, 120) + ')');
    const needs = tier => page.evaluate(t => { SSApp.state().tier = t; return SSAreas.needs.flatMap(f => { try { return f() || []; } catch (e) { return []; } }).map(x => x.t); }, tier);
    await page.evaluate(() => { const S = SSApp.state(), site = S.site; S.shifts.team[site].push({ id: 'w30k', n: 'Kayla', tier: 'staff', rate: 14 });
      S.shifts.sched[site].push({ id: 'w30s', date: '2026-12-29', start: '10:00', end: '15:00', who: 'Kayla' }); SSApp.save(true); });
    const own = await needs('owner'), mgr = await needs('manager');
    ok(own.includes("Kayla hasn't done the cash training"), '5. owner Needs you: "Kayla hasn\'t done the cash training"');
    ok(!mgr.some(t => /cash training/.test(t)), '5. not on a manager\'s list (owner only)');
    await page.evaluate(() => { SSApp.state().till.trained.Kayla = true; SSApp.save(true); });
    ok(!(await needs('owner')).some(t => /Kayla hasn't done/.test(t)), '5. gone once Kayla is trained');
    await page.evaluate(() => { const S = SSApp.state(), site = S.site; S.shifts.team[site] = S.shifts.team[site].filter(p => p.id !== 'w30k'); S.shifts.sched[site] = [];
      S.shifts.team[site].forEach(p => { S.till.trained[p.n] = true; }); S.till.trained[SSApp.me()] = true; SSApp.save(true); });
  });

  // ---------- 1. old open clock-in: no name for front desk, told once ----------
  await step('1', async () => {
    await page.evaluate(P => { const S = SSApp.state(), site = S.site; localStorage.removeItem('ss-stillseen');
      S.shifts.punches[site] = [{ id: 'w30old', pid: P.id2, who: P.n2, in: new Date('2026-12-26T12:02:00').toISOString(), out: null, brk: 0, via: 'tablet' },
        { id: 'w30me', pid: P.id, who: P.n, in: new Date('2026-12-28T09:00:00').toISOString(), out: null, brk: 0, via: 'tablet' }]; SSApp.save(true); }, P);
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/checklists', 'staff');
    await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
    const so = page.locator('main .stillon').first(), st = (await so.innerText().catch(() => '')).trim();
    ok(st === "Someone's clock-in from an earlier day is still open. The owner has been told. Not yours: nothing to do.", '1. front desk: one line with no name or time ("' + st + '")');
    ok(!new RegExp(first(P.n2)).test(st) && !/Sat|12:02/.test(st) && await so.locator('button').count() === 0, '1. no name, no day, no button');
    const asks = () => page.evaluate(() => SSApp.knowAsksAbout(a => a.stillPid === 'w30old').map(a => ({ q: a.q, auto: a.auto })));
    let A1 = await asks();
    ok(A1.length === 1 && A1[0].auto === true && new RegExp("^TIME FIX: " + first(P.n2) + "'s clock-in from Sat Dec 26, 12:02 PM is still open\\. Seen by " + first(P.n) + ' \\(told by the app\\)\\.').test(A1[0].q), '1. the owner is told by itself (' + (A1[0] || {}).q + ')');
    ok(await page.evaluate(() => !SSApp.knowMine().some(a => a.stillPid)), '1. it is not under the clerk\'s own My questions');
    await go('#/kiosk', 'staff'); await go('#/checklists', 'staff');
    A1 = await asks();
    ok(A1.length === 1, '1. told once, not on every redraw (' + A1.length + ')');
    // the owner's Asked of you lists every open ask from someone else (knowhow.js openAsks): this one is open, not hidden
    ok(await page.evaluate(() => SSApp.knowAsksAbout(a => a.stillPid === 'w30old' && !a.done && /^TIME FIX: /.test(a.q)).length === 1), '1. it waits for the owner as a time fix');
    await kiosk(false);
    // a manager tapped in keeps the details
    await kiosk(true, { id: P.mid, n: P.mgr });
    await page.evaluate(P => { const S = SSApp.state(); S.shifts.punches[S.site][1].pid = P.mid; S.shifts.punches[S.site][1].who = P.mgr; SSApp.save(true); }, P);
    await go('#/checklists', 'staff');
    await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
    const ms = await page.locator('main .stillon').first().innerText().catch(() => '');
    ok(/Someone is still clocked in from an earlier day; the owner has been told\./.test(ms) || new RegExp('Still on the clock: ' + first(P.n2)).test(ms), '1. manager: the manager path (' + ms.replace(/\n/g, ' ') + ')');
    await page.evaluate(() => { SSApp.knowAsksAbout(a => a.stillPid === 'w30old').forEach(a => { a.done = 'closed'; a.stillPid = 'x'; }); SSApp.save(true); });
    await go('#/checklists', 'staff');
    const ms2 = await page.locator('main .stillon').first().innerText().catch(() => '');
    ok(new RegExp('Still on the clock: ' + first(P.n2) + ' \\(since Sat Dec 26, 12:02 PM\\)').test(ms2) && await page.locator('main .stillon button', { hasText: 'Tell the owner' }).count() === 1, '1. manager, not told yet: name, time and Tell the owner (' + ms2.replace(/\n/g, ' ') + ')');
    await kiosk(false);
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });
  });

  // ---------- 2. clock-out with a refund waiting on the owner ----------
  await step('2', async () => {
    await page.evaluate(P => { const S = SSApp.state(), site = S.site; S.handbook = S.handbook || {}; const hb = S.handbook[site] = S.handbook[site] || {}; hb.awayLog = hb.awayLog || [];
      hb.awayLog.unshift({ id: 'w30ref', at: new Date().toISOString(), by: P.n, sit: 'refund', seen: false, amt: 25.32, ok: false, how: 'full', sent: new Date().toISOString() });
      S.shifts.punches[site] = [{ id: 'w30p', pid: P.id, who: P.n, in: new Date('2026-12-28T09:00:00').toISOString(), out: null, brk: 0, via: 'tablet' }]; SSApp.save(true); }, P);
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/home', 'staff');
    await clearToasts();
    await page.locator('main .homeout button', { hasText: 'Clock out' }).click(); await page.waitForTimeout(700);
    if (await page.locator('main .stepsask').count()) { await page.locator('main .stepsask button', { hasText: 'Clock out, ' }).click(); await page.waitForTimeout(700); }
    const t = await toasts();
    ok(/Waiting on the owner: nothing for you to do\. Their answer shows under My questions\./.test(t), '2. toast: "Waiting on the owner: nothing for you to do…" (' + t.trim() + ')');
    ok(!/refund for the customer waiting/.test(t) && !/Waiting on the owner[^]*Tap your name to finish/.test(t), '2. not "Still open: refund…" and no "Tap your name to finish them" after it');
    await kiosk(false);
    await page.evaluate(() => { const S = SSApp.state(); S.handbook[S.site].awayLog = S.handbook[S.site].awayLog.filter(x => x.id !== 'w30ref'); S.shifts.punches[S.site] = []; SSApp.save(true); });
  });

  // ---------- 3. forgotten clock-out card ----------
  await step('3', async () => {
    await page.evaluate(P => { const S = SSApp.state(); S.shifts.punches[S.site] = [{ id: 'w30y', pid: P.id, who: P.n, in: new Date('2026-12-27T10:00:00').toISOString(), out: null, brk: 0, via: 'tablet' }]; SSApp.save(true); }, P);
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/kiosk', 'staff');
    const sa = await page.locator('main .stopask').first().innerText().catch(() => '');
    ok(/Those hours show once the owner OKs your stop time\./.test(sa) && !/counts 0 hours/.test(sa), '3. forgotten clock-out: "Those hours show once the owner OKs your stop time." (' + sa.split('\n')[0] + ')');
    await kiosk(false);
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });
  });

  // ---------- 4. hours always, dollars behind Show my pay ----------
  await step('4', async () => {
    await page.evaluate(P => { const S = SSApp.state(), p = S.shifts.team[S.site].find(x => x.id === P.id); p.rate = p.rate || 15;
      S.shifts.punches[S.site] = [{ id: 'w30h', pid: P.id, who: P.n, in: new Date('2026-12-28T07:00:00').toISOString(), out: new Date('2026-12-28T10:00:00').toISOString(), brk: 0, via: 'tablet', outVia: 'tablet' }]; SSApp.save(true); }, P);
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/myhours', 'staff'); await page.waitForTimeout(500);
    const card = page.locator('main .card', { hasText: 'This week: hours and pay' }).first();
    const outside = await card.evaluate(c => { const x = c.cloneNode(true); x.querySelectorAll('details.mypay').forEach(d => d.remove()); return x.innerText; });
    ok(/3 h(\b|ours)? worked this week|3h worked this week|3:00 worked this week|worked this week/.test(outside) && !/\$/.test(outside), '4. hours show with no tap, and no dollars outside the fold (' + outside.replace(/\n/g, ' ').slice(0, 120) + ')');
    const fold = card.locator('details.mypay');
    ok(await fold.count() === 1 && !(await fold.evaluate(d => d.open)), '4. "Show my pay" starts closed');
    await fold.locator('summary').click(); await page.waitForTimeout(200);
    ok(/About \$\d+\.\d\d before taxes at \$\d+\.\d\d\/h/.test(await fold.innerText()), '4. the dollars are inside it');
    await shot('w30-myhours');
    await kiosk(false);
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });
  });

  // ---------- 6. count-out help and wording ----------
  await step('6', async () => {
    await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = st.sessions.filter(x => x.closeAt);
      st.sessions.push({ id: 'w30d', site: S.site, who: SSApp.me(), inAt: new Date(Date.now() - 2 * 36e5).toISOString(), inTotal: 150, inCount: {}, inWant: 150, events: [], sales: null, refunds: null }); SSApp.save(true); });
    await go('#/till/out', 'staff'); await page.waitForTimeout(500);
    const card = page.locator('main .card', { hasText: 'Count the drawer out' }).first();
    ok(await card.locator('details').evaluateAll(ds => ds.filter(d => /Where do I find this\?|How to read the register/.test(d.querySelector('summary').textContent)).length) === 1, '6. one help fold, "Where do I find this? ›"');
    const t0 = await card.innerText();
    ok(!/without ringing it on the register/.test(t0) && !/Paid-outs and drops you logged/.test(t0), '6. the long help is folded');
    await card.locator('details.wherecash summary').click(); await page.waitForTimeout(150);
    const t1 = await card.locator('details.wherecash').innerText();
    ok(/without ringing it on the register/.test(t1) && /Paid-outs and drops/.test(t1), '6. it opens to the register steps, unrung cash and paid-outs');
    const t = await card.innerText();
    ok(t.indexOf('or less is OK') > -1 && t.indexOf('or less is OK') < t.indexOf('More than that: count again'), '6. "Over or short by … or less is OK" comes before "More than that: count again"');
    ok(/This is a blind count: you count without seeing the expected amount\./.test(t), '6. the blind count says what it means');
    await card.locator('input[name=b20]').fill('5');
    const sales = card.locator('label', { hasText: 'Cash sales' }).locator('input'); await sales.fill('40'); await page.waitForTimeout(200);
    const t2 = await card.innerText();
    ok(!/should be|expected|\bover by\b|\bshort by \$/i.test(t2.replace(/Over or short by \$\d+\.\d\d or less is OK\./, '').replace(/without seeing the expected amount/, '')), '6. no expected amount and no live over/short while counting');
    await shot('w30-countout');
    await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = st.sessions.filter(x => x.id !== 'w30d'); localStorage.removeItem('ss-till-out-w30d'); SSApp.save(true); });
  });

  // ---------- 7. Mark 1 damaged ----------
  await step('7', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.receiving = (S.receiving || []).filter(x => x.site !== S.site); SSApp.save(true); if (window.SSAllIn) SSAllIn.expected = () => []; });
    await go('#/checkin', 'staff');
    await page.fill('input[aria-label="Who the box is from"]', 'Ingram');
    await page.locator('button', { hasText: 'Start checking it in' }).first().click(); await page.waitForTimeout(500);
    await page.fill('main input[aria-label="Barcode"]', '9780000000300'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    const bad = page.locator('main .cibad').first();
    ok((await bad.innerText()).trim() === 'Mark 1 damaged', '7. the button says "Mark 1 damaged"');
    const line = () => page.evaluate(() => { const S = SSApp.state(), x = S.receiving.find(r => r.site === S.site && r.surprise); const l = x.lines.find(y => y.code === '9780000000300'); return { got: l.got || 0, bad: l.bad || 0 }; });
    const l0 = await line();
    await bad.click(); await page.waitForTimeout(150);
    const l1 = await line();
    ok(l1.bad === l0.bad + 1 && l1.got >= l1.bad, '7. one tap marks one copy damaged (' + JSON.stringify([l0, l1]) + ')');
    await page.locator('main .cibad').first().click(); await page.waitForTimeout(150);
    const l2 = await line();
    ok(l2.bad === l1.bad + 1 && l2.got === Math.max(l1.got, l2.bad), '7. every copy marked already: it adds a damaged copy (' + JSON.stringify(l2) + ')');
    ok(!/\+ damaged/.test(await main()), '7. no "+ damaged" left on the screen');
  });

  // ---------- 8. timing line once per person ----------
  await step('8', async () => {
    await page.evaluate(() => SSApp.setHelpLevel('new')); // p2: Expert gets the small ⏱ link from the start (expert-p2-test)
    const r = await page.evaluate(() => { const was = SSApp.demo; SSApp.demo = false; Object.keys(localStorage).filter(k => k.startsWith('ss-timingseen')).forEach(k => localStorage.removeItem(k));
      const one = v => { const d = document.createElement('div'); SSApp.timing.decorate(d, v); const p = d.querySelector('.timingnote'); return p ? [p.textContent, p.classList.contains('timingmini'), (p.querySelector('a') || {}).getAttribute ? p.querySelector('a').getAttribute('href') : ''] : null; };
      const a = one('checkin'), a2 = one('checkin'), b2 = one('pickup'); SSApp.demo = was; return [a, a2, b2]; });
    ok(r[0] && /This screen also times how long the task takes/.test(r[0][0]) && !r[0][1], '8. the first timed screen shows the whole line');
    ok(r[1] && !r[1][1], '8. a redraw of that same screen keeps it (so it can be read)');
    ok(r[2] && r[2][1] && /^⏱(Why this screen is timed)?$/.test(r[2][0].trim()) && r[2][2] === '#/timingwhy', '8. the next screen: a small ⏱ link to Why (' + JSON.stringify(r[2]) + ')');
  });

  // ---------- 9. Clock out now (PIN) on the tablet's checklist; Recount wording ----------
  await step('9', async () => {
    await page.evaluate(P => { const S = SSApp.state(), site = S.site; S.till.sites[site].sessions = S.till.sites[site].sessions.filter(x => x.closeAt);
      S.shifts.punches[site] = [{ id: 'w30c', pid: P.id, who: P.n, in: new Date('2026-12-28T09:00:00').toISOString(), out: null, brk: 0, via: 'tablet' }]; S.shifts.checks[site + ':2026-12-28'] = {}; SSApp.save(true); }, P);
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/checklists', 'staff');
    await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
    await page.locator('main .cl-steps .checkrow', { hasText: 'Clock out' }).locator('input[type=checkbox]').click(); await page.waitForTimeout(400);
    const btn = page.locator('main .cl-clockbox button', { hasText: /^Clock out now ›$/ });
    ok(await btn.count() === 1, '9. ticking Clock out while on the clock: "Clock out now ›" is a button (tapped in: no PIN asked, anchor 22)');
    await clearToasts(); await btn.click(); await page.waitForTimeout(800);
    const out = await page.evaluate(() => { const S = SSApp.state(); return (S.shifts.punches[S.site].find(p => p.id === 'w30c') || {}).out; });
    ok(!!out && /Clocked out at/.test(await toasts()), '9. one tap clocks the tapped-in person out (' + (await toasts()).trim() + ')');
    await kiosk(false);
    const src = fs.readFileSync(path.join(ROOT, 'app/till.js'), 'utf8');
    ok(/Recount \(until you clock out or /.test(src), '9. the recount says "until you clock out or 4:19 PM"');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
