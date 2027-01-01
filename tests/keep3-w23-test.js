// Run: node tests/keep3-w23-test.js [screenshot folder]
// Round 23 "Saved means saved, round 3", from anchor 12 bots a02, a06, a11, a12 (Dec 27), in the demo:
//   1. Check in a delivery: titles save as they are typed, a second title typed right after the first is kept, Done
//      saves every open box, each line says saved ✓
//   2. Tax year months: a June box typed while a redraw runs keeps its typing (the reported loss was a driver quirk)
//   3. Store tablet: the stop-time box keeps 18:00 across redraws and when the picker only says "change"; the refund
//      phone box keeps its number across a redraw
//   4. No "null" on the return screen after Send to the owner
//   5. "Fixed" shows only for a change someone else made to your time, says what and who, and goes away with OK;
//      a note about someone else's clock-in does not show it
//   6. New open hours that flag old clock-outs say so, with "These are fine" and "Change hours"
//   7. A drawer count past the limit with a note: one tap "Reviewed" clears it from Today, kept with who and when
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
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
  await page.clock.install({ time: new Date('2026-12-28T10:00:00') }); // a Monday
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const syncRedraw = () => page.evaluate(() => { SSApp.keepTyped = true; SSApp.route(); });
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
  const needT = () => page.evaluate(() => SSAreas.needsList().map(x => x.t).join(' | '));

  // ---------- 1. delivery titles ----------
  await step('1', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.receiving = (S.receiving || []).filter(x => x.id !== 'k3box');
      S.receiving.unshift({ id: 'k3box', site: S.site, ven: 'Ingram', ref: '', eta: '', at: '2026-12-28', status: 'arrived', surprise: true, charges: [], lines: [
        { id: 'l1', code: '9780000000011', t: '', qty: 0, got: 2, bad: 0 }, { id: 'l2', code: '9780000000028', t: '', qty: 0, got: 3, bad: 0 }] });
      SSApp.save(true); });
    await go('#/checkin/k3box', 'staff');
    const boxes = page.locator('main input[placeholder="Type the title"]');
    ok(await boxes.count() === 2, '1. both scanned lines ask for the title on the cover');
    const titles = () => page.evaluate(() => SSApp.state().receiving.find(x => x.id === 'k3box').lines.map(l => l.t));
    await boxes.nth(0).tap(); await page.keyboard.type('Mexican Gothic', { delay: 20 });
    ok((await titles())[0] === 'Mexican Gothic', '1. the title saves while it is typed, no Enter needed');
    ok(/saved ✓/.test(await page.locator('main .cicount').first().evaluate(e => e.parentNode.innerText)), '1. the line says saved ✓');
    await boxes.nth(1).tap(); await page.keyboard.type('The ', { delay: 20 });
    await syncRedraw(); await page.waitForTimeout(200);
    await page.keyboard.type('Women', { delay: 20 });
    ok((await titles())[1] === 'The Women', '1. the second title, typed right after the first and across a sync redraw, is kept whole (' + (await titles())[1] + ')');
    await shot('w23-checkin-titles');
    await page.getByRole('button', { name: 'Done checking in' }).tap(); await page.waitForTimeout(600);
    ok(await page.evaluate(() => location.hash) === '#/checkin', '1. Done checking in works on the first tap after typing');
    // a box changed with no input event (a fast tap) is read on Done
    await page.evaluate(() => { const x = SSApp.state().receiving.find(y => y.id === 'k3box'); x.lines.push({ id: 'l3', code: '9780000000035', t: '', qty: 0, got: 1, bad: 0 }); delete x.desk; SSApp.save(true); });
    await go('#/checkin/k3box', 'staff');
    await page.locator('main input[placeholder="Type the title"]').last().evaluate(i => { i.value = 'Piranesi'; });
    await page.getByRole('button', { name: 'Done checking in' }).click(); await page.waitForTimeout(600);
    const t3 = await titles();
    ok(t3.join('|') === 'Mexican Gothic|The Women|Piranesi', '1. Done saves every open title box: ' + t3.join(', '));
  });

  // ---------- 2. Tax year months ----------
  await step('2', async () => {
    await go('#/books');
    const L = (l, m) => page.locator('#salesbymonth input[aria-label="' + l + ' ' + m + '"]');
    if (!(await L('Sales typed for', 'Jun').count())) return ok(false, '2. the June box is on Tax year');
    await L('Sales typed for', 'May').fill('36000'); await L('Stock bought for', 'May').fill('17000');
    await L('Sales typed for', 'Jun').fill('34000');
    await L('Stock bought for', 'Jun').click(); await page.keyboard.type('160', { delay: 20 });
    await page.evaluate(() => SSApp.route()); // the redraw after May's save, landing while June is typed
    await page.keyboard.type('00', { delay: 20 });
    await L('Rent for', 'Jun').click(); await page.waitForTimeout(1500);
    ok(await L('Sales typed for', 'Jun').inputValue() === '34000' && await L('Stock bought for', 'Jun').inputValue() === '16000', '2. June\'s boxes keep what was typed across the redraw');
    const v = await page.evaluate(async () => { const y = await SSApp.books.compute(2026, SSApp.state().site); const m = y.months.find(x => /-06$/.test(x.k)); return m && m.typed; }).catch(() => 'n/a');
    ok(v === 34000, '2. and June\'s sales are saved (' + v + ')');
    ok(/Saved/.test(await L('Stock bought for', 'Jun').evaluate(i => i.nextElementSibling.textContent)), '2. the June box says Saved');
  });

  // ---------- 3, 4. store tablet stop time; refund phone; no "null" ----------
  await step('3', async () => {
    await page.evaluate(() => { const S = SSApp.state(), site = S.site, per = S.shifts.team[site].find(p => /Alex/.test(p.n));
      S.shifts.punches[site] = [{ id: 'k3open', pid: per.id, who: per.n, in: new Date('2026-12-26T10:00:00').toISOString(), out: null, brk: 0 }];
      localStorage.setItem('shop-steady-kiosk', site); document.body.classList.add('kiosk'); S.kioskWho = null; SSApp.save(true); });
    await go('#/kiosk', 'owner');
    await page.locator('main .whotile', { hasText: 'Alex' }).first().tap(); await page.waitForTimeout(300);
    for (const k of '1111') await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap();
    await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(1000);
    const t = () => page.locator('main .stopask select.stophr').first(), m = () => page.locator('main .stopask select.stopmin').first();
    ok(await t().count() === 1, '3. the PIN-pad card asks when they stopped');
    await t().selectOption('18');
    await page.clock.runFor(4000); await syncRedraw(); await page.waitForTimeout(200);
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(200);
    ok(await t().inputValue() === '18', '3. 6 PM stays across redraws on the PIN-pad card');
    // w29: the minutes list, then a redraw
    await t().selectOption('17'); await m().selectOption('45');
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(200);
    ok(await t().inputValue() === '17' && await m().inputValue() === '45', '3. a picked hour and minutes are kept');
    await page.locator('main .stopask button', { hasText: 'Send my stop time' }).tap(); await page.waitForTimeout(500);
    ok(!/Pick the time you stopped first/.test(await toasts()) && await page.evaluate(() => { const S = SSApp.state(); return S.shifts.punches[S.site].find(p => p.id === 'k3open').out != null; }), '3. Send takes it: ' + await toasts());
    await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); const S = SSApp.state(); S.kioskWho = null; delete S.tapId; delete S.ownTier; /* fixp17: a tapped-in owner's tier came back, and the owner now gives any amount */ S.shifts.punches[S.site] = []; SSApp.save(true); });

    await go('#/away/refund', 'staff');
    for (const [g, lab] of [['Did they buy it here?', 'Yes'], ['How is it?', 'Like new'], ['When did they buy it?', 'In the last 30'], ['Proof they bought it here?', 'Receipt'], ['How did they pay?', 'Cash']])
      await page.locator('main [role=group][aria-label="' + g + '"] button', { hasText: lab }).first().click();
    await page.locator('main input[aria-label="Amount in dollars"]').fill('25.32');
    await page.locator('main label.f', { hasText: 'Note' }).locator('input').first().fill('Book, like new');
    await page.getByRole('button', { name: 'Check my limit' }).click(); await page.waitForTimeout(400);
    const ph = () => page.locator('main input[type=tel]').first();
    await ph().fill('608-555-0142');
    await page.clock.runFor(3000); await syncRedraw(); await page.waitForTimeout(300);
    ok(await ph().inputValue() === '608-555-0142', '3. the customer phone stays across a toast and a redraw');
    ok(!/\bnull\b/.test(await page.locator('main').innerText()), '4. no "null" on the return screen before sending');
    await page.getByRole('button', { name: 'Send to the owner (needed today)' }).click(); await page.waitForTimeout(400);
    const main = await page.locator('main').innerText();
    ok(/Customer: phone on file/.test(main) && !/555-0142/.test(main), '3. it went with the phone (fixp12: "phone on file" below manager)');
    ok(!/\bnull\b/.test(main), '4. no "null" under Note after Send to the owner');
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(300);
    ok(!/\bnull\b/.test(await page.locator('main').innerText()), '4. nor after a redraw');
    await shot('w23-refund-sent');
  });

  // ---------- 5. "Fixed" only for a real change to your time ----------
  await step('5', async () => {
    const me = await page.evaluate(() => { const S = SSApp.state(), site = S.site; S.tier = 'staff'; const me = SSShifts.meName(), per = S.shifts.team[site].find(p => SSApp.samePerson(p.n, me));
      const iso = s => new Date(s).toISOString();
      S.knowhow.asks = S.knowhow.asks.filter(a => !/TIME FIX/.test(a.q || '')); // the stop time sent in 3 is waiting
      S.shifts.punches[site] = [{ id: 'k3sat', pid: per.id, who: per.n, in: iso('2026-12-26T09:00:00'), out: iso('2026-12-26T17:00:00'), brk: 0 }];
      S.knowhow.asks.unshift({ id: 'k3told', site, by: SSApp.me(), at: iso('2026-12-27T17:00:00'), q: 'TIME FIX: Sam is still clocked in at closing (since 9:00 AM), but has gone home. Sam left at about 5:00 PM. Told by ' + per.n + '. Please add their end time.' });
      SSApp.save(true); return per.n; });
    await go('#/clock', 'staff');
    ok(!/Your time was fixed|Fixed/.test(await page.locator('main .myclock').innerText()), '5. a note about someone else\'s clock-in shows no "Fixed"');
    await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.punches[S.site].find(x => x.id === 'k3sat');
      p.edits = [{ at: new Date('2026-12-27T18:00:00').toISOString(), by: 'Max Manager', was: { in: p.in, out: p.out }, why: 'left late' }];
      p.out = new Date('2026-12-26T17:30:00').toISOString(); SSApp.save(true); });
    await go('#/clock', 'staff');
    const line = await page.locator('main .timefixed').innerText().catch(() => '');
    ok(/Fixed/.test(line) && /Your time was fixed: Max changed Sat's clock-out from 5:00\sPM to 5:30\sPM/.test(line), '5. a change by someone else says what and who: ' + line.replace(/\s+/g, ' '));
    await shot('w23-fixed');
    await page.locator('main .timefixed button', { hasText: 'OK' }).click(); await page.waitForTimeout(400);
    ok(await page.locator('main .timefixed').count() === 0, '5. OK: it does not show again');
    ok(!!me, '5. done for ' + me);
    await page.evaluate(() => { const S = SSApp.state(); S.knowhow.asks = S.knowhow.asks.filter(a => a.id !== 'k3told'); S.shifts.punches[S.site] = []; SSApp.save(true); });
  });

  // ---------- 6. open hours that flag old clock-outs ----------
  await step('6', async () => {
    await page.evaluate(async () => { const S = SSApp.state(), site = S.site, team = S.shifts.team[site].filter(p => !p.left).slice(0, 2), iso = s => new Date(s).toISOString();
      S.shifts.punches[site] = ['21', '22', '23'].flatMap(d => team.map((p, i) => ({ id: 'k3ev' + d + i, pid: p.id, who: p.n, in: iso('2026-12-' + d + 'T12:00:00'), out: iso('2026-12-' + d + 'T' + (20 + i) + ':00:00'), brk: 0 })));
      S.tier = 'owner'; SSApp.save(true); await SSApp.facts.set('hours.week', null); });
    await go('#/facts');
    await page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
    const before = await page.evaluate(() => SSApp.lateChecks().length);
    await page.evaluate(() => SSApp.facts.set('hours.week', { mon: ['10:00', '18:00'], tue: ['10:00', '18:00'], wed: ['10:00', '18:00'], thu: ['10:00', '18:00'], fri: ['10:00', '18:00'], sat: ['10:00', '18:00'], sun: null }));
    await page.waitForTimeout(800);
    const n = await page.evaluate(() => SSApp.lateChecks().length);
    const tt = await toasts();
    ok(before === 0 && n === 6 && /This marks 6 clock-outs after closing as worth a look\./.test(tt), '6. the save says what the new hours flagged (' + before + ' → ' + n + '): ' + tt);
    const tw = page.locator('#toasttray .toast', { hasText: 'This marks 6' });
    ok(await tw.locator('button', { hasText: 'These are fine' }).count() === 1 && await tw.locator('button', { hasText: 'Change hours' }).count() === 1, '6. with "These are fine" and "Change hours"');
    await shot('w23-hours-flags');
    await tw.locator('button', { hasText: 'These are fine' }).click(); await page.waitForTimeout(400);
    const after = await page.evaluate(() => { const S = SSApp.state(); return { n: SSApp.lateChecks().length, ok: Object.values((S.shifts.opts[S.site] || {}).lateOk || {}).filter(o => o.by && o.at).length }; });
    ok(after.n === 0 && after.ok === 6, '6. "These are fine" clears them, with who and when on each (' + JSON.stringify(after) + ')');
    ok(!/clock times to check/.test(await needT()), '6. and Today no longer lists them');
    await page.evaluate(async () => { const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); await SSApp.facts.set('hours.week', null); });
  });

  // ---------- 7. drawer: Reviewed ----------
  await step('7', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; SSApp.tillSeedDemo && SSApp.tillSeedDemo(); const st = S.till.sites[S.site]; st.sessions = [];
      const p = S.shifts.team[S.site].find(x => x.tier === 'staff'), iso = s => new Date(s).toISOString();
      S.shifts.punches[S.site] = [{ id: 'k3d', pid: p.id, who: p.n, in: iso('2026-12-24T10:00:00'), out: iso('2026-12-24T16:00:00'), brk: 0 }];
      st.missFix = { '2026-12-24': [{ kind: 'late', amt: 645, why: 'the envelope', cash: 500.87, start: 150, note: 'Don\'t know why', by: 'Marta', at: iso('2026-12-27T15:00:00') }] };
      SSApp.save(true); });
    ok(/Drawer: .*1 count short past the limit/.test(await needT()), '7. a late count $5.87 short with a note is on Today: ' + await needT());
    await go('#/drawerlog');
    const it = page.locator('main .drawerlog .lateitem', { hasText: 'should be' });
    ok(await it.locator('button:text-is("Reviewed")').count() === 1, '7. Drawer counts offers one tap "Reviewed"');
    await it.locator('button:text-is("Reviewed")').click(); await page.waitForTimeout(400);
    ok(!/past the limit/.test(await needT()), '7. Reviewed: off Today');
    const rec = await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].missFix['2026-12-24'][0].reviewed; });
    ok(rec && rec.by && rec.at, '7. kept on the record with who and when: ' + JSON.stringify(rec));
    ok(/Reviewed by .+, Dec 28/.test(await page.locator('main .drawerlog .lateitem .latereviewed').innerText().catch(() => '')), '7. and the count shows it');
    await shot('w23-drawer-reviewed');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
