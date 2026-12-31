// Run: node tests/mgr-w32-test.js [screenshot folder]
// Round 32 manager, from anchor 20 bots a03, a05, a06, a07, a08 and a09 (Mon Dec 28), in the demo app:
//   1. "(PIN since removed)" waits for the PIN list and is filled in place; a tap ("Ask Sam") never changes it
//   2. "Set a PIN for Sam" on the Ask Sam row (box outside the fix form); the Tell message points to it (round 39)
//   3. Team buttons say whose they are (aria-label with the name)
//   4. Ask the app: "who is working now and hours this week" answers from the People numbers
//   5. Today, nothing scheduled: "Nobody scheduled yet." then "Last week on Mondays: ..."; typed hours say so
//   6. People: "This week so far" names an open clock-in from an earlier day
//   7. Drawer "Can't find it?": a manager is told to ask the owner; the owner sees no ask line
//   8. A time fix with no reason: one message by the box, none by the button
//   9. After a time fix (owner): "This lands in the Dec 16–31 pay run (payday ...)"
//  10. An undone pay change stays in Changes, marked put back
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
  await page.clock.install({ time: new Date('2026-12-28T13:00:00') }); // a Monday, 1 PM
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const set = (fn, arg) => page.evaluate(fn, arg);
  const shot = async (n, sel) => { if (!OUT) return; if (sel) await page.locator(sel).first().scrollIntoViewIfNeeded().catch(() => {}); await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false }); };
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const reset = () => set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.tell = {}; s.shifts.log = {}; s.shifts.tellWk = {}; s.shifts.punches[s.site] = [];
    if (s.knowhow && s.knowhow.asks) s.knowhow.asks = s.knowhow.asks.filter(a => !/^TIME FIX/.test(a.q || ''));
    if (s.pay && s.pay.people) Object.values(s.pay.people).forEach(p => { delete p.email; }); sessionStorage.removeItem('ss-tellq'); SSApp.save(true); });
  const openPunch = () => set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)'); delete sam.pinHash;
    s.shifts.punches[site] = [{ id: 'w32p', pid: sam.id, who: sam.n, via: 'tablet', in: new Date('2026-12-27T09:00:00').toISOString(), brk: 0 }]; SSApp.save(true); });

  // ---------- 1. PIN label waits for the list, never flips on a tap ----------
  await step('1', async () => {
    await reset(); await openPunch();
    // a signed-in store: the PIN list comes back after 600 ms (Sam has none)
    await set(() => { const A = SSApp; A._w32 = { demo: A.demo, sb: A.sb }; A.demo = false;
      A.sb = { rpc: n => new Promise(r => setTimeout(() => r(n === 'pins_who' ? { data: [] } : { data: null, error: { message: 'test' } }), 600)),
        from: () => { const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, maybeSingle: () => Promise.resolve({ data: null }), single: () => Promise.resolve({ data: null }), then: f => Promise.resolve({ data: [] }).then(f), upsert: () => Promise.resolve({}), insert: () => Promise.resolve({}) }; return q; },
        auth: { getSession: () => Promise.resolve({ data: {} }), getUser: () => Promise.resolve({ data: {} }) }, channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {} }; });
    await page.evaluate(() => { SSApp.state().tier = 'manager'; location.hash = '#/timesheets/fix.w32p'; SSApp.route(); });
    await page.waitForTimeout(150);
    const rec = page.locator('main [data-pu="w32p"]');
    const early = await rec.innerText().catch(() => '');
    ok(!/PIN since removed/.test(early), '1. before the PIN list is back: no "(PIN since removed)"');
    await page.waitForTimeout(1200);
    const later = await rec.innerText().catch(() => '');
    ok(/🔢 tablet PIN \(PIN since removed\)/.test(later), '1. once the list says no PIN, it is filled in place with no tap');
    await set(() => { const A = SSApp; A.demo = A._w32.demo; A.sb = A._w32.sb; delete A._w32; });
    await go('#/timesheets/fix.w32p', 'manager');
    const before = (await rec.locator('.pinslot.pingone').innerText()).trim();
    await rec.locator('details').first().evaluate(d => { d.open = true; });
    await rec.locator('button.askleft').click(); await page.waitForTimeout(700);
    const after = (await page.locator('main [data-pu="w32p"] .pinslot.pingone').innerText()).trim();
    ok(before === after && /PIN since removed/.test(after), '1. "Ask Sam" leaves the label as it was: ' + before + ' / ' + after);
  });

  // ---------- 2. Set a PIN for Sam where it matters ----------
  await step('2', async () => {
    await reset(); await openPunch(); await clearToasts();
    await go('#/timesheets/fix.w32p', 'manager');
    const rec = page.locator('main [data-pu="w32p"]');
    await rec.locator('details').first().evaluate(d => { d.open = true; });
    const btn = rec.locator('button.pinoffer');
    ok(await btn.count() === 1 && /Set a PIN for Sam/.test(await btn.innerText()), '2. the Ask Sam row offers "Set a PIN for Sam"');
    await rec.locator('button.askleft').click(); await page.waitForTimeout(700);
    // round 39 (bdf058fd): the message has no PIN button of its own; it points to the one on the page
    const tmsg = await toasts();
    ok(/Sam can't clock in yet \(no PIN, no login\)\. Set a PIN now on this page\./.test(tmsg) && await page.locator('#toasttray button', { hasText: 'Set a PIN' }).count() === 0, '2. the "no PIN or login" message points to "Set a PIN" on the page: ' + tmsg.slice(0, 120));
    ok(await page.locator('main button.pinoffer', { hasText: 'Set a PIN' }).count() === 1, '2. after Ask Sam the page still has exactly one Set a PIN button for Sam');
    await clearToasts(); await shot('mgr-w32-pinoffer', 'main [data-pu="w32p"] button.pinoffer');
    await page.locator('main [data-pu="w32p"] button.pinoffer').click(); await page.waitForTimeout(300);
    const box = page.locator('main [data-pu="w32p"] form.pinbox');
    ok(await box.count() === 1 && await box.evaluate(f => !f.parentNode.closest('form')), '2. the PIN box opens on the row, not inside the fix form');
    await box.locator('input[name=pin]').fill('4826'); await box.locator('button[type=submit]').click(); await page.waitForTimeout(800);
    const has = await set(() => { const s = SSApp.state(); return !!s.shifts.team[s.site].find(p => p.n === 'Sam (sample)').pinHash; });
    ok(has && /PIN set for Sam/.test(await toasts()), '2. Save PIN sets Sam\'s PIN');
    ok(await page.locator('main [data-pu="w32p"] button.pinoffer').count() === 0 && !/PIN since removed/.test(await page.locator('main [data-pu="w32p"]').innerText()), '2. after that: no offer, no "(PIN since removed)"');
    await shot('mgr-w32-pinsaved', 'main [data-pu="w32p"]');
    await set(() => { const s = SSApp.state(), sam = s.shifts.team[s.site].find(p => p.n === 'Sam (sample)'); delete sam.pinHash; SSApp.save(true); });
  });

  // ---------- 3. Team buttons name the person ----------
  await step('3', async () => {
    await reset(); await go('#/team', 'owner');
    const labels = await page.locator('main .card .item button[aria-label]').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label')));
    ok(labels.some(l => /^Under 16: Sam$/.test(l)) && labels.some(l => /^(Set|Change) pay for Sam$/.test(l)) && labels.some(l => /^(Set a|Change) PIN for Sam$/.test(l)) && labels.some(l => /^Photo proof: Sam$/.test(l)),
      '3. Under 16, pay, PIN and photo proof name Sam: ' + labels.filter(l => /Sam/.test(l)).join(' | '));
  });

  // ---------- 4. Ask the app: who is working now and hours this week ----------
  await step('4', async () => {
    await reset(); await openPunch();
    await set(() => { const s = SSApp.state(), site = s.site, al = s.shifts.team[site].find(p => p.n === 'Alex (sample)');
      s.shifts.punches[site].push({ id: 'w32a', pid: al.id, who: al.n, via: 'phone', in: new Date('2026-12-28T08:00:00').toISOString(), out: new Date('2026-12-28T12:00:00').toISOString(), brk: 0 }); s.tier = 'manager'; SSApp.save(true); });
    const r = await page.evaluate(async () => { const x = await SSJune.answer('who is working now and hours this week'); return { t: x.t, acts: (x.acts || []).map(a => a[0]) }; });
    ok(/Nobody is on the clock right now\./.test(r.t) && /0 on the clock · 4 h worked this week \+ 1 open clock-in \(not counted until fixed\)\./.test(r.t) && r.acts.some(a => /Timesheets/.test(a)) && !/\.\./.test(r.t),
      '4. answered from the People numbers: ' + r.t.replace(/\n/g, ' / ') + ' [' + r.acts.join(', ') + ']');
    const r2 = await page.evaluate(async () => (await SSJune.answer('who is working this weekend')).t);
    ok(/^Who works when is on Schedule\.$/.test(r2), '4. a day ahead still goes to Schedule');
  });

  // ---------- 5. Today: nobody scheduled, one line ----------
  await step('5', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), site = s.site, al = s.shifts.team[site].find(p => p.n === 'Alex (sample)'), sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)');
      s.shifts.sched[site] = [{ id: 'w32s', date: '2026-12-21', start: '09:00', end: '17:00', who: al.n }];
      s.shifts.punches[site] = [{ id: 'w32t', pid: sam.id, who: sam.n, via: 'added', in: new Date('2026-12-28T08:00:00').toISOString(), out: new Date('2026-12-28T11:00:00').toISOString(), brk: 0, added: { by: 'x', at: new Date().toISOString(), why: 'typed' } }]; SSApp.save(true); });
    await go('#/home', 'manager');
    const wl = (await page.locator('main .workingline').innerText()).replace(/\s+/g, ' ');
    ok(/^Nobody scheduled yet\. /.test(wl) && /Alex worked 9am to 5pm last Monday\./.test(wl) && !/Probably working/.test(wl), '5. one line: ' + wl.slice(0, 160));
    ok(/Hours typed in for today: Sam \(8:00\sAM to 11:00\sAM\)\./.test(wl) && !/Working today: Sam/.test(wl), '5. typed hours say "Hours typed in for today"');
    ok(wl.indexOf('Nobody scheduled yet') < wl.indexOf('Alex worked 9am'), '5. in reading order');
    await shot('mgr-w32-working', 'main .workingline');
  });

  // ---------- 6. People counts the open clock-in ----------
  await step('6', async () => {
    await reset(); await openPunch(); await go('#/people', 'manager');
    const t = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    ok(/\+ 1 open clock-in \(not counted until fixed\)/.test(t), '6. People names the open clock-in: ' + (t.match(/[^.]*open clock-in[^.]*\./) || [''])[0]);
  });

  // ---------- 7. Drawer "Can't find it?" ----------
  await step('7', async () => {
    await reset();
    // the steps sit in the count-out fold; the rule is read from the code (one line per level)
    const src = fs.readFileSync(path.join(ROOT, 'app/till.js'), 'utf8');
    const rule = src.replace(/\s+/g, ' ');
    ok(/actor\(\)\.tier === 'owner' \? \[\] : isMgr\(\) \? \["Can't find it\? Ask the owner\."\] : \["Can't find it\? Ask a manager or the owner\."\]/.test(rule), '7. manager: ask the owner; owner: no ask line; staff: a manager or the owner');
  });

  // ---------- 8 and 9. Time fix: one message, and the pay run ----------
  await step('8', async () => {
    await reset(); await openPunch(); await clearToasts();
    await set(() => { if (SSApp.payPeriods && !SSApp.payPeriods.isSet()) SSApp.payPeriods.setSched({ freq: 'semimonthly', anchor: '2026-12-01', lag: 5 }); });
    await go('#/timesheets/fix.w32p', 'owner');
    const rec = page.locator('main [data-pu="w32p"]');
    await rec.locator('details').first().evaluate(d => { d.open = true; });
    await rec.locator('input[name=out]').fill('2026-12-27T17:00');
    await rec.locator('form button[type=submit]', { hasText: 'Save the fix' }).click(); await page.waitForTimeout(400);
    const n = await rec.locator('.needmsg').count(), ns = await rec.locator('.notsaved').count(), inLab = await rec.locator('label .needmsg').count();
    const focused = await page.evaluate(() => document.activeElement && document.activeElement.name);
    ok(n === 1 && ns === 0 && inLab === 1 && focused === 'why' && !/Type why first/.test(await toasts()), '8. one "Type why first" by the box, focus there (needmsg ' + n + ', not saved ' + ns + ', focus ' + focused + ')');
    await rec.locator('input[name=why]').fill('Forgot to clock out');
    await rec.locator('form button[type=submit]', { hasText: 'Save the fix' }).click(); await page.waitForTimeout(600);
    const t = (await toasts()).replace(/\s+/g, ' '), isSet = await set(() => SSApp.payPeriods && SSApp.payPeriods.isSet());
    ok(!isSet || /This lands in the Dec 16–31 pay run \(payday (was )?[A-Z][a-z]{2} \d+\)\./.test(t), '9. the fix says which pay run: ' + t.slice(0, 160));
    await clearToasts(); await go('#/timesheets', 'manager');
  });

  // ---------- 10. An undone pay change stays in Changes ----------
  await step('10', async () => {
    await reset(); await go('#/team', 'owner');
    const row = page.locator('main .card .item', { has: page.locator('b', { hasText: /^Kayla|^Jordan|^Sam/ }) }).first();
    const nm = (await row.locator('b').first().innerText()).replace(' (sample)', '').split(' ')[0];
    await row.locator('button', { hasText: /^(Change|Set) pay$/ }).click();
    const f = page.locator('main form.paybox');
    await f.locator('input[name=rate]').fill('14.25');
    const today = f.locator('input[name=paystart][value=today]'); if (await today.count()) await today.check();
    await f.locator('button[type=submit]').click(); await page.waitForTimeout(500);
    await page.locator('#toasttray .toast button', { hasText: 'Undo' }).first().click(); await page.waitForTimeout(500);
    const line = await set(n => { const s = SSApp.state(), p = s.shifts.team[s.site].find(x => x.n.startsWith(n)), e = s.pay.people[p.id] || {}; return { log: (e.log || [])[0] || null, rate: e.rate }; }, nm);
    ok(line.log && line.log.now === 14.25 && line.log.undone && line.rate !== 14.25, '10. the undone change stays logged, marked put back; the rate is back: ' + JSON.stringify(line).slice(0, 160));
    await go('#/changes', 'owner');
    const ch = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    ok(new RegExp('Changed pay for ' + nm + ': \\$[\\d.]+ to \\$14\\.25 an hour[^)]*\\(put back by').test(ch), '10. Changes shows it with "(put back by ...)": ' + (ch.match(/Changed pay[^\n]{0,90}/) || [ch.slice(0, 200)])[0]);
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.log('FAIL threw: ' + (e.stack || e)); fails++; done(); });
function done(){ console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
