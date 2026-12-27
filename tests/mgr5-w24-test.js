// Run: node tests/mgr5-w24-test.js [screenshot folder]
// Round 24 manager day, from anchor 13 bots a06, a08 and a09 (Dec 27), in the demo app:
//   1. saving a fix for a punch someone was asked about turns the "When did you leave?" note into the fixed time
//   2. "Add today's changes": "Adding…" at once; lines grouped per person, cover with the sick day, asks, drawer
//   3. Who could cover keeps typed From/To after tapping who is sick; "Change time" on a shift; a replaced cover keeps its link
//   4. People: "0 on the clock (Sam's open clock-in from Sat needs fixing ›)"
//   5. People headline has "Note to the owner" for a manager
//   6. a copied week keeps "Tell everyone their new shifts" until used: one note per person
//   7. Opening alone, not filled in: "The owner hasn't filled this in yet. Ask …" and the boxes fold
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
  const reset = () => set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.tell = {}; s.shifts.log = {}; s.shifts.tellWk = {}; s.shifts.punches[s.site] = []; SSApp.save(true); });

  // ---------- 1. a fix closes the ask ----------
  await reset();
  await set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)');
    s.shifts.punches[site] = [{ id: 'w24a', pid: sam.id, who: sam.n, in: new Date('2026-12-26T09:00:00').toISOString(), brk: 0 }]; SSApp.save(true); });
  const openFix = async () => { await go('#/timesheets/fix.w24a'); await page.waitForTimeout(300); await page.locator('main [data-pu="w24a"] details').first().evaluate(d => { d.open = true; }); };
  await openFix();
  const rec = page.locator('main [data-pu="w24a"]');
  await rec.locator('button.askleft').click(); await page.waitForTimeout(700);
  ok((await tells()).length === 1 && /^When did you leave on Sat Dec 26\?/.test((await tells())[0].text), '1. Sam was asked when they left');
  await openFix();
  const ff = page.locator('main [data-pu="w24a"] form').first();
  await ff.locator('input[name=out]').fill('2026-12-26T18:00'); await ff.locator('input[name=why]').fill('Sam said 6 PM');
  await clearToasts(); await ff.locator('button[type=submit]').click(); await page.waitForTimeout(700);
  const t1 = await tells(), pu1 = await page.evaluate(() => { const s = SSApp.state(); return s.shifts.punches[s.site][0]; });
  ok(t1.length === 1 && /^Fixed: your clock-out on Sat Dec 26 is 6:00\s?PM\. Tell Jordan if that's wrong\.$/.test(t1[0].text), '1. the same note now says the fixed time: ' + (t1[0] || {}).text);
  ok(!pu1.asked && !!pu1.askDone, '1. "asked" is cleared on the record');
  ok(/Your question to Sam is closed: you added /.test(await toasts()), '1. the toast says the manager\'s question is closed'); // w28 (a09): Sam asked nothing

  // ---------- 2. Add today's changes, grouped ----------
  await reset();
  await go('#/schedule');
  const f = page.locator('form', { has: page.locator('h2', { hasText: 'Add a shift' }) });
  for (const d of ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']) await f.locator('input[name=rep][value="' + d + '"]').check();
  await f.locator('input[name=start]').fill('09:00'); await f.locator('input[name=end]').fill('17:00');
  await f.locator('select[name=who]').selectOption('Alex (sample)'); await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
  for (const d of ['2026-12-29', '2026-12-31']) await f.locator('input[name=rep][value="' + d + '"]').check();
  await f.locator('input[name=start]').fill('15:00'); await f.locator('input[name=end]').fill('20:00');
  await f.locator('select[name=who]').selectOption('Sam (sample)'); await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
  // a shift added then removed is left out
  await f.locator('input[name=rep][value="2027-01-01"]').check(); await f.locator('input[name=start]').fill('10:00'); await f.locator('input[name=end]').fill('12:00');
  await f.locator('select[name=who]').selectOption('Sam (sample)'); await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
  await page.locator('main button[aria-label^="Remove Sam\'s shift 10am"]').click(); await page.waitForTimeout(600);
  await set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)'), me = SSApp.me(), now = new Date().toISOString();
    s.shifts.punches[site] = [{ id: 'w24b', pid: sam.id, who: sam.n, in: new Date('2026-12-26T09:00:00').toISOString(), brk: 0, asked: { at: now, by: me } }];
    s.till = s.till || {}; s.till.sites = s.till.sites || {}; const st = s.till.sites[site] = s.till.sites[site] || {}; st.sessions = (st.sessions || []).filter(x => x.id !== 'w24t');
    st.sessions.push({ id: 'w24t', site, who: me, inAt: now, inTotal: 150, closeAt: now, closedBy: me, outTotal: 362.4, expected: 362.4, diff: 0 }); SSApp.save(true); });
  await go('#/needowner', 'manager');
  const btn = page.locator('main button.addchg');
  const busy = await btn.evaluate(b => { b.click(); return b.disabled + '|' + b.textContent; });
  ok(busy === 'true|Adding…', '2. the button says "Adding…" at once (' + busy + ')');
  await page.waitForTimeout(800);
  const note = await page.locator('main textarea').inputValue();
  ok(/Alex Mon–Thu 9am–5pm/.test(note) && /Sam Tue\/Thu 3pm–8pm/.test(note), '2. one line per person: ' + note);
  ok(!/10am|Removed/.test(note), '2. the shift added and removed again is left out');
  ok(/Asked Sam when they left Sat Dec 26/.test(note) && /Drawer counted out: balanced/.test(note), '2. the time question and the drawer result are in');
  ok(await btn.textContent() === "Add today's changes" && !(await btn.isDisabled()), '2. the button is back after');
  await shot('mgr5-w24-note');

  // ---------- 3. cover times kept; Change time; a replaced cover keeps its link ----------
  await reset();
  await go('#/schedule/cover', 'manager');
  const cv = page.locator('#sched-cover');
  await cv.locator('input[name=cfrom]').fill('12:00'); await cv.locator('input[name=cto]').fill('17:00');
  await cv.locator('button.sicknoshift', { hasText: 'Alex' }).click(); await page.waitForTimeout(800);
  ok(await cv.locator('input[name=cfrom]').inputValue() === '12:00' && await cv.locator('input[name=cto]').inputValue() === '17:00', '3. typed From/To stay after tapping who is sick');
  await cv.locator('button', { hasText: 'Add Sam to cover 12pm to 5pm' }).click(); await page.waitForTimeout(800);
  const sam = (await sched()).find(s => s.who === 'Sam (sample)') || {};
  ok(sam.start === '12:00' && sam.end === '17:00' && sam.coverFor === 'Alex (sample)', '3. Sam covers 12 to 5 for Alex');
  await go('#/schedule');
  const item = page.locator('main .item', { has: page.locator('b', { hasText: 'Sam (sample)' }) }).first();
  await item.locator('button.shifttime').click();
  await item.locator('input[name=tstart]').fill('13:00'); await item.locator('input[name=tend]').fill('18:00');
  await clearToasts(); await item.locator('.timebox button', { hasText: 'Save' }).click(); await page.waitForTimeout(800);
  const sam2 = (await sched()).find(s => s.who === 'Sam (sample)') || {};
  ok(sam2.start === '13:00' && sam2.end === '18:00' && sam2.coverFor === 'Alex (sample)', '3. Change time saves 1 to 6 and keeps the cover link');
  ok(/Saved: Sam's shift on Mon Dec 28: 12pm to 5pm is now 1pm to 6pm/.test(await toasts()) && await page.locator('.toast button', { hasText: 'Tell Sam' }).count() > 0, '3. the toast says what changed, with Tell: ' + (await toasts()));
  ok(await page.evaluate(() => { const s = SSApp.state(); return (s.shifts.log[s.site] || []).some(l => l.k === 'time' && /Changed Sam's shift/.test(l.t)); }), '3. the schedule log keeps the change');
  const q3 = await page.locator('main .tellcard .tellbtn').allInnerTexts();
  ok(q3.filter(x => /Sam/.test(x)).length === 1, '3. one Tell for Sam (the untold "You work" was changed, not doubled)');
  ok(/Alex out sick, covered by Sam/.test(await page.locator('main').innerText()), '3. the day still says "out sick, covered by"');
  await shot('mgr5-w24-changetime');
  // remove the cover shift and add a new one for Sam: the link stays
  await page.locator('main button[aria-label^="Remove Sam\'s shift"]').click(); await page.waitForTimeout(600);
  await f.locator('input[name=rep][value="2026-12-28"]').check(); await f.locator('input[name=start]').fill('14:00'); await f.locator('input[name=end]').fill('18:00');
  await f.locator('select[name=who]').selectOption('Sam (sample)'); await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
  const sam3 = (await sched()).find(s => s.who === 'Sam (sample)') || {};
  ok(sam3.coverFor === 'Alex (sample)', '3. a new shift that replaces the removed cover keeps "covered by"');

  // ---------- 4 + 5. People headline ----------
  await reset();
  await set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)');
    s.shifts.punches[site] = [{ id: 'w24c', pid: sam.id, who: sam.n, in: new Date('2026-12-26T09:00:00').toISOString(), brk: 0 }]; SSApp.save(true); });
  await go('#/people', 'manager');
  const hl = page.locator('main .headline').first();
  const hlt = await hl.innerText();
  ok(/^0\s*people on the clock \(Sam's open clock-in from Sat needs fixing ›\)/.test(hlt.replace(/\n/g, ' ')), '4. the headline names the open clock-in: ' + hlt.split('\n').slice(0, 2).join(' '));
  ok(await hl.locator('a[href="#/timesheets/fix.w24c"]').count() === 1, '4. the link opens that clock-in');
  ok(await hl.locator('a.act', { hasText: 'Note to the owner' }).count() === 1, '5. a manager has "Note to the owner" on People');
  await shot('mgr5-w24-people');
  await go('#/people', 'owner');
  ok(await page.locator('main .headline a.act', { hasText: 'Note to the owner' }).count() === 0, '5. the owner does not');

  // ---------- 6. Tell everyone ----------
  await reset();
  await set(() => { const s = SSApp.state(), site = s.site;
    s.shifts.sched[site] = [{ id: 'p1', date: '2026-12-22', start: '09:00', end: '13:00', who: 'Alex (sample)' }, { id: 'p2', date: '2026-12-24', start: '09:00', end: '13:00', who: 'Alex (sample)' }, { id: 'p3', date: '2026-12-23', start: '14:00', end: '18:00', who: 'Sam (sample)' }]; SSApp.save(true); });
  await go('#/schedule', 'manager');
  await page.locator('main button', { hasText: 'Copy last week' }).click(); await page.waitForTimeout(800);
  ok(await page.locator('main .tellwk button.tellall').count() === 1, '6. after copying, the week has "Tell everyone their new shifts"');
  await go('#/home', 'manager'); await go('#/schedule', 'manager');
  ok(await page.locator('main .tellwk button.tellall').count() === 1, '6. it is still there after leaving and coming back');
  await shot('mgr5-w24-tellall');
  await page.locator('main .tellwk button.tellall').click(); await page.waitForTimeout(800);
  const t6 = await tells();
  ok(t6.length === 2 && t6.some(n => /Alex/.test(n.to) && /your shifts for the week of Dec 27: Tue 9 AM to 1 PM, Thu 9 AM to 1 PM\./.test(n.text)) && t6.some(n => /Sam/.test(n.to) && /Wed 2 PM to 6 PM/.test(n.text)), '6. one note per person with their shifts: ' + t6.map(n => n.text).join(' | '));
  ok(await page.locator('main .tellwk').count() === 0, '6. the button goes once used');
  // Start this week from last week's clock-ins: "Staff see these now. Tell everyone ›"
  await reset();
  await set(() => { const s = SSApp.state(), site = s.site, alex = s.shifts.team[site].find(p => p.n === 'Alex (sample)');
    s.shifts.punches[site] = [{ id: 'k1', pid: alex.id, who: alex.n, in: new Date('2026-12-22T09:00:00').toISOString(), out: new Date('2026-12-22T13:00:00').toISOString(), brk: 0 }]; SSApp.save(true); });
  await go('#/schedule', 'manager'); await clearToasts();
  await page.locator('main button', { hasText: 'Start this week from last week\'s clock-ins' }).click(); await page.waitForTimeout(300);
  await page.locator('main .fromclockask button.fromclockyes').click(); await page.waitForTimeout(800); // w25: a list first, then Add
  ok(/Staff see these now\./.test(await toasts()) && await page.locator('.toast button.tellalllink').count() === 1, '6. the clock-ins toast says "Staff see these now. Tell everyone ›"');

  // ---------- 7. Opening alone ----------
  await set(() => { const s = SSApp.state(); s.shifts.openNote = {}; SSApp.save(true); });
  await go('#/checklists', 'manager');
  const oa = page.locator('main details.openalone');
  ok(/The owner hasn't filled this in yet\. Ask the owner\./.test(await oa.innerText()), '7. a manager reads that the owner hasn\'t filled it in');
  ok(await oa.locator('details.fillalone').count() === 1 && !(await oa.locator('details.fillalone').evaluate(d => d.open)), '7. the empty boxes fold under "Fill it in yourself"');
  await shot('mgr5-w24-opening');
  await go('#/checklists', 'owner');
  ok(await page.locator('main details.openalone details.fillalone').count() === 0 && await page.locator('main details.openalone input').count() > 0, '7. the owner still gets the boxes to fill in');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
