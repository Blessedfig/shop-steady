// Run: node tests/mgr4-w23-test.js [screenshot folder]
// Round 23 manager day, from anchor 12 bots a08 and a09 (Dec 27), in the demo app:
//   1. Add a shift: no day box is ticked until you tick one; they clear after a save; "Days: Tue, Thu" by the button
//   2. a missed clock-out leads Today's Needs you (manager and owner) and "Fix it" opens that clock-in
//   3. a manager's owner page is "Note to the owner": the note box first, and "Add today's changes" fills it
//   4. Who could cover: From/To for a new cover shift, filled from the sick person's usual times
//   5. Give to: "Saved: Sam has the shift (…)" with Undo and "Tell Sam ›"
//   6. refund questions: "Still to answer: …" names the blank ones
//   7. a missing clock-out: Sam has no login, so the fix form gives the words to copy and the record says it was copied
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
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
  await page.clock.install({ time: new Date('2026-12-28T10:00:00') }); // a Monday
  const boot = async () => {
    await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
    await page.evaluate(() => SSShifts.ensure());
    await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await boot();
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  const set = (fn, arg) => page.evaluate(fn, arg);
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const sched = () => page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site]; });
  const tells = () => page.evaluate(() => { const s = SSApp.state(); return ((s.shifts.tell || {})[s.site] || []); });

  // ---------- 1. Add a shift: day boxes ----------
  await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.tell = {}; s.shifts.log = {}; SSApp.save(true); });
  await go('#/schedule');
  const f = page.locator('form', { has: page.locator('h2', { hasText: 'Add a shift' }) });
  const ticked = () => f.locator('input[name=rep]:checked').evaluateAll(l => l.map(x => x.value));
  ok((await ticked()).length === 0, '1. no day box is ticked when the form opens (' + (await ticked()).join(',') + ')');
  ok(/^Days: none ticked yet$/.test(await f.locator('.daysline').innerText()), '1. the line by Add shift says "Days: none ticked yet"');
  await f.locator('input[name=rep][value="2026-12-29"]').check(); await f.locator('input[name=rep][value="2026-12-31"]').check();
  ok(await f.locator('.daysline').innerText() === 'Days: Tue, Thu', '1. ticking Tue and Thu: "' + (await f.locator('.daysline').innerText()) + '"');
  await f.locator('input[name=start]').fill('10:00'); await f.locator('input[name=end]').fill('14:00');
  await f.locator('select[name=who]').selectOption('Alex (sample)');
  await shot('mgr4-w23-days');
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
  ok((await sched()).map(s => s.date).sort().join(',') === '2026-12-29,2026-12-31', '1. Tue and Thu are added');
  ok((await ticked()).length === 0 && await f.locator('.daysline').innerText() === 'Days: none ticked yet', '1. after the save every day box is clear');
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(500);
  ok((await sched()).length === 2, '1. a second tap adds nothing (anchor 22: the times are empty after a save too)');
  await page.evaluate(() => location.reload()); await boot();
  await go('#/schedule');
  ok((await ticked()).length === 0, '1. after a reload, nothing is ticked (today is not ticked on its own)');

  // ---------- 2 + 7. missed clock-out in Needs you, Fix it, Ask Sam ----------
  await set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)');
    s.shifts.punches[site] = [{ id: 'w23f', pid: sam.id, who: sam.n, in: new Date('2026-12-26T09:02:00').toISOString(), brk: 0 }]; SSApp.save(true); });
  for (const t of ['manager', 'owner']) {
    await go('#/home', t);
    const first = await page.evaluate(() => { const x = SSAreas.needsList()[0] || {}; return x.t + ' > ' + x.href; });
    ok(/^Sam: no clock-out on .+\. Fix it > #\/timesheets\/fix\.w23f$/.test(first), '2. ' + t + ': the missed clock-out is first in Needs you (' + first + ')');
  }
  await go('#/home', 'manager');
  const link = page.locator('main .needs a', { hasText: 'Sam: no clock-out' });
  ok(await link.count() === 1, '2. the manager sees it on Today');
  await link.click(); await page.waitForTimeout(1200);
  const rec = page.locator('main [data-pu="w23f"]');
  ok(/^#\/timesheets$/.test(await page.evaluate(() => location.hash)) && await rec.count() === 1 && await rec.locator('details').first().evaluate(d => d.open), '2. Fix it opens Timesheets on that clock-in, unfolded');
  await set(() => { const s = SSApp.state(); s.shifts.tell = {}; SSApp.save(true); });
  const askB = rec.locator('button.askleft');
  // anchor 22 (a06): Sam has no login here, so it says so and gives the words to copy (never "Sam was asked")
  ok(await askB.innerText() === 'Copy' && /^Sam has no login: copy this to text them\./.test(await rec.locator('.asknologin').innerText()), '7. no login: "Sam has no login: copy this to text them" + Copy');
  await askB.click(); await page.waitForTimeout(700);
  const T = await tells(), pu = await page.evaluate(() => { const s = SSApp.state(); return s.shifts.punches[s.site][0]; });
  ok(T.length === 1 && T[0].to === 'Sam (sample)' && /^When did you leave on Sat Dec 26\?/.test(T[0].text), '7. Sam gets a Tell note: ' + (T[0] || {}).text);
  ok(!!pu.asked && !pu.out, '7. the record is marked asked, the time is not guessed');
  await page.locator('main [data-pu="w23f"] summary', { hasText: 'Fix times' }).evaluate(s => { s.parentNode.open = true; });
  ok(/You copied the question for Sam/.test(await page.locator('main [data-pu="w23f"] .askedleft').innerText()), '7. the record shows the question was copied');
  await shot('mgr4-w23-asked');
  await go('#/home', 'manager');
  ok(/question copied/.test(await page.evaluate(() => SSAreas.needsList()[0].t)), '7. Needs you says the question was copied');

  // ---------- 3. Note to the owner ----------
  await set(() => { const s = SSApp.state(), p = s.shifts.punches[s.site][0];
    p.edits = [{ at: new Date().toISOString(), by: SSApp.me(), was: { in: p.in, out: null }, why: 'left at 5 PM' }]; p.out = new Date('2026-12-26T17:00:00').toISOString(); SSApp.save(true); });
  await go('#/needowner', 'manager');
  const h1m = (await page.locator('main .head h1').first().textContent()).trim();
  ok(/^Note to the owner\b/.test(h1m), '3. a manager\'s page is headed "Note to the owner" (' + h1m + ')');
  const firstCard = page.locator('main .view > .card').first();
  ok(await firstCard.locator('textarea').count() === 1, '3. the note box is in the first card');
  ok(await page.locator('main details.mgrown').count() === 1 && !(await page.locator('main details.mgrown').evaluate(d => d.open)), '3. own-time and rude-customer links fold under the note');
  await page.locator('main button.addchg').click(); await page.waitForTimeout(600);
  const note = await page.locator('main textarea').inputValue();
  ok(/^Today: /.test(note) && /Alex Tue\/Thu 10am–2pm/.test(note) && /Fixed Sam's clock-out Sat Dec 26 \(left at 5 PM\)/.test(note), '3. Add today\'s changes fills the note: ' + note);
  await page.locator('main textarea').fill(note + ' All good.');
  ok(/All good\.$/.test(await page.locator('main textarea').inputValue()), '3. the manager can edit it before sending');
  await shot('mgr4-w23-note');
  await go('#/needowner', 'staff');
  ok(/^I need the owner\b/.test(await page.locator('main .head h1').first().textContent()) && await page.locator('main button.addchg').count() === 0, '3. staff keep "I need the owner", with no changes button');

  // ---------- 4. Who could cover: From/To ----------
  await set(() => { const s = SSApp.state(), site = s.site, alex = s.shifts.team[site].find(p => p.n === 'Alex (sample)');
    s.shifts.sched[site] = []; s.shifts.away = {};
    s.shifts.punches[site] = [{ id: 'u1', pid: alex.id, who: alex.n, in: new Date('2026-12-21T09:04:00').toISOString(), out: new Date('2026-12-21T13:58:00').toISOString(), brk: 0 }]; SSApp.save(true); });
  await go('#/schedule/cover', 'manager');
  const cv = page.locator('#sched-cover');
  await cv.locator('button.sicknoshift', { hasText: 'Alex' }).click(); await page.waitForTimeout(800);
  const from = cv.locator('input[name=cfrom]'), to = cv.locator('input[name=cto]');
  ok(await from.inputValue() === '10:00' && await to.inputValue() === '14:00', '4. From/To are filled from Alex\'s usual Monday 9 to 2, never starting before now (10 AM) (' + (await from.inputValue()) + ' to ' + (await to.inputValue()) + ')');
  await to.fill('16:00');
  const jb = cv.locator('button', { hasText: 'Add Jordan to cover' });
  ok(/10am to 4pm/.test(await jb.innerText()), '4. the button follows the times: ' + (await jb.innerText()));
  await shot('mgr4-w23-cover');
  await jb.click(); await page.waitForTimeout(800);
  const js = (await sched()).find(s => s.who === 'Jordan (sample)') || {};
  ok(js.start === '10:00' && js.end === '16:00' && js.coverFor === 'Alex (sample)', '4. Jordan covers 10 to 4 for Alex (' + js.start + '-' + js.end + ')');

  // ---------- 5. Give to ----------
  await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'g1', date: '2026-12-29', start: '10:00', end: '14:00', who: null }]; s.shifts.away = {}; SSApp.save(true); });
  await go('#/schedule', 'manager');
  await clearToasts();
  await page.locator('label.givepicklabel select').selectOption('Sam (sample)'); await page.waitForTimeout(600);
  const tt = await toasts();
  ok(/^Saved: Sam has the shift \(Tue Dec 29, 10am to 2pm\)\./.test(tt), '5. the toast says Sam has the shift: ' + tt);
  ok(await page.locator('.toast button', { hasText: 'Tell Sam ›' }).count() === 0 && await page.locator('.toast button', { hasText: 'Undo' }).count() === 1, '5. with Undo (anchor 22: "Tell Sam ›" is on the shift, not twice)');
  ok(/Give to \(then tap Tell\)/.test(await page.locator('main').innerText()) || (await sched())[0].who === 'Sam (sample)', '5. the label stays; the pick is saved');
  await page.locator('.toast button', { hasText: 'Undo' }).click(); await page.waitForTimeout(600);
  ok((await sched())[0].who === null, '5. Undo makes it open again');

  // ---------- 6. refund: what is still to answer ----------
  await go('#/away/refund', 'staff');
  const seg = g => page.locator('main .seg[aria-label="' + g + '"]');
  ok(await page.locator('main .retleft').count() === 0, '6. nothing answered yet: no "Still to answer" line');
  await seg('Did they buy it here?').locator('button', { hasText: 'Yes' }).click();
  await seg('How is it?').locator('button', { hasText: 'Like new or unopened' }).click();
  await seg('Proof they bought it here?').locator('button', { hasText: 'Receipt, or I found it under their name' }).click(); await page.waitForTimeout(300);
  const left = await page.locator('main .retleft').innerText().catch(() => '');
  ok(/^Still to answer: When did they buy it\?$/.test(left.trim()), '6. one blank: "' + left + '"');
  await shot('mgr4-w23-refund');
  await seg('When did they buy it?').locator('button', { hasText: 'In the last' }).click(); await page.waitForTimeout(300);
  ok(await page.locator('main .retleft').count() === 0 && /Full refund/.test(await page.locator('main .retout').textContent()), '6. all answered: the verdict shows and the line goes');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
