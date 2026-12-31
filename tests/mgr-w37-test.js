// Run: node tests/mgr-w37-test.js [screenshot folder]
// Round 37 manager day, from anchor 25 bots a08 and a09 (Mon Dec 28), in the demo app:
//   1. Team → Change login: only logins not linked yet with this person's role; never the owner's or a placeholder
//   2. Schedule: after Save, Who is empty again (saving with nobody asks first)
//   3. Today with no shifts this week: "Last week: Alex Mon-Thu 9am to 5pm; …" + "Start this week from last week's clock-ins"
//   4. A manager sees one message about a coworker's open clock-in: "Fix Sam's clock-out ›" (no "can't clock out");
//      Fix times shows when they usually leave from any day when that weekday has none
//   5. Over the limit, the line before Check says one tap shows Send
//   6. Give to someone with no PIN and no login: "Sam can't clock in yet" + Set a PIN on that shift
//   7. A week note to Sam says "(Wed Dec 30 changed: out sick)" after Sam is marked sick
//   8. A tablet clock-in of someone with no PIN now says "(PIN since removed)"
//   9. "Text Sam" (sms: link with the words) when Sam has a phone in his HR file and no login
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
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(900); };
  const set = (fn, arg) => page.evaluate(fn, arg);
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const main = async () => flat(await page.locator('main').innerText());
  const toasts = async () => flat(await page.locator('#toasttray').innerText().catch(() => ''));
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const reset = () => set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.tell = {}; s.shifts.log = {}; s.shifts.tellWk = {}; s.shifts.punches[s.site] = [];
    sessionStorage.removeItem('ss-tellq'); SSApp.save(true); });
  const notNow = async () => { const b = page.locator('main .tellcard button', { hasText: 'Not now' }); if (await b.count()){ await b.click(); await page.waitForTimeout(400); } };
  const dayCard = d => page.locator('main .grid.g3 > .card[data-day="' + d + '"]');
  // Sam with no PIN and no login (put back with samBack)
  const samBare = () => set(() => { const s = SSApp.state(), p = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)'); if (p.pinHash){ p._pin = p.pinHash; delete p.pinHash; }
    if (s.pay && s.pay.people && s.pay.people[p.id]) delete s.pay.people[p.id].email; SSApp.save(true); });
  const samBack = () => set(() => { const s = SSApp.state(), p = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)'); if (p._pin){ p.pinHash = p._pin; delete p._pin; } SSApp.save(true); });

  // ---------- 2. Who is empty after a save ----------
  await step('2', async () => {
    await reset();
    await page.evaluate(() => SSApp.setHelpLevel('new')); // p2: Show me around starts Who and times empty (Expert keeps them: expert-p2-test)
    await go('#/schedule');
    const f = page.locator('form', { has: page.locator('h2', { hasText: 'Add a shift' }) });
    await dayCard('2026-12-30').locator('button.addonday').click(); await page.waitForTimeout(300);
    await f.locator('select[name=who]').selectOption('Alex (sample)');
    await f.locator('input[name=start]').fill('10:00'); await f.locator('input[name=end]').fill('15:00');
    await f.locator('button[type=submit]').click(); await page.waitForTimeout(900);
    const f2 = page.locator('form', { has: page.locator('h2', { hasText: /Add a shift/ }) });
    ok(await page.evaluate(() => SSApp.state().shifts.sched[SSApp.state().site].some(s => s.who === 'Alex (sample)' && s.date === '2026-12-30')), '2. the shift for Alex is saved');
    ok(await f2.locator('select[name=who]').inputValue() === '', '2. after the save, Who is empty again: "' + await f2.locator('select[name=who]').inputValue() + '"');
    ok(flat(await f2.locator('button[type=submit]').innerText()) === 'Save shift', '2. the button says "Save shift" (names nobody)');
    // a redraw keeps it empty
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(600);
    ok(await page.locator('form select[name=who]').first().inputValue() === '', '2. still empty after a redraw');
    await notNow();
    await page.evaluate(() => SSApp.setHelpLevel('expert'));
  });

  // ---------- 3. Today: last week's clock-ins ----------
  await step('3', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), T = s.shifts.team[s.site], A = T.find(x => x.n === 'Alex (sample)'), Sm = T.find(x => x.n === 'Sam (sample)');
      const pu = (p, d, a, b) => ({ id: 'w37' + p.id + d, pid: p.id, who: p.n, in: new Date(d + 'T' + a + ':00').toISOString(), out: new Date(d + 'T' + b + ':00').toISOString(), via: 'tablet' });
      s.shifts.punches[s.site] = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'].map(d => pu(A, d, '09:00', '17:00')).concat(['2026-12-22', '2026-12-24'].map(d => pu(Sm, d, '15:00', '20:00')));
      SSApp.save(true); });
    await go('#/home');
    const w = page.locator('main .workingline');
    const t = w.count() ? flat(await w.first().innerText()) : '';
    ok(/Nobody scheduled yet\./.test(t) && /Usually here \(from last week\): Alex Mon-Thu 9am to 5pm; Sam Tue\/Thu 3pm to 8pm\./.test(t), '3. Today: ' + t.slice(0, 200));
    ok(await w.locator('button', { hasText: "Start this week from last week's clock-ins" }).count() === 1, '3. "Start this week from last week\'s clock-ins" is right there');
    ok(!/worked .* last Monday/.test(t), '3. the one-day guess line is replaced, not added to');
    await shot('mgr-w37-lastweek');
    await w.locator('button', { hasText: "Start this week from last week's clock-ins" }).click(); await page.waitForTimeout(300);
    ok(await page.locator('main .fromclockask').count() === 1, '3. the tap shows the shifts to add first (Add or Cancel)');
  });

  // ---------- 4. One message for a manager about Sam's open clock-in ----------
  await step('4', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), T = s.shifts.team[s.site], J = T.find(x => x.n === 'Jordan (sample)'), Sm = T.find(x => x.n === 'Sam (sample)');
      s.shifts.sched[s.site] = [{ id: 'w37j', date: '2026-12-28', start: '09:00', end: '17:00', who: J.n }];
      s.shifts.punches[s.site] = [
        { id: 'w37jo', pid: J.id, who: J.n, in: new Date('2026-12-28T09:00:00').toISOString(), out: null, via: 'tablet' },
        { id: 'w37so', pid: Sm.id, who: Sm.n, in: new Date('2026-12-27T12:02:00').toISOString(), out: null, via: 'tablet' },
        // Sam's earlier clock-outs on other weekdays (never a Sunday)
        { id: 'w37s1', pid: Sm.id, who: Sm.n, in: new Date('2026-12-22T12:00:00').toISOString(), out: new Date('2026-12-22T17:00:00').toISOString(), via: 'tablet' },
        { id: 'w37s2', pid: Sm.id, who: Sm.n, in: new Date('2026-12-24T12:00:00').toISOString(), out: new Date('2026-12-24T17:00:00').toISOString(), via: 'tablet' }];
      SSApp.save(true); });
    await go('#/home');
    const st = page.locator('main .stillon');
    const t = await st.count() ? flat(await st.first().innerText()) : '';
    ok(/Still on the clock: Sam/.test(t) && await st.locator('button', { hasText: "Fix Sam's clock-out ›" }).count() === 1, '4. a manager gets "Fix Sam\'s clock-out ›": ' + t.slice(0, 160));
    ok(!/can't clock someone else out/.test(t) && await st.locator('button', { hasText: 'Tell the owner' }).count() === 0, '4. no "You can\'t clock someone else out" and no "Tell the owner" for a manager');
    await st.locator('button', { hasText: "Fix Sam's clock-out ›" }).click(); await page.waitForTimeout(1000);
    ok(/#\/timesheets/.test(await page.evaluate(() => location.hash)), '4. the tap opens Timesheets');
    const rec = page.locator('main [data-pu="w37so"]');
    const rt = await rec.count() ? flat(await rec.innerText()) : '';
    ok(/usually leaves around 5 PM/.test(rt) && await rec.locator('button', { hasText: 'Use 5 PM' }).count() === 1, '4. Fix times: "usually leaves around 5 PM" from other days (no Sunday before): ' + rt.slice(0, 200));
    await shot('mgr-w37-fix');
    // front desk still gets the plain line (no name), as before
    await set(() => { const s = SSApp.state(), T = s.shifts.team[s.site], A = T.find(x => x.n === 'Alex (sample)');
      s.shifts.sched[s.site] = [{ id: 'w37a', date: '2026-12-28', start: '09:00', end: '17:00', who: A.n }];
      s.shifts.punches[s.site] = s.shifts.punches[s.site].filter(p => p.id !== 'w37jo').concat([{ id: 'w37ao', pid: A.id, who: A.n, in: new Date('2026-12-28T09:00:00').toISOString(), out: null, via: 'tablet' }]); SSApp.save(true); });
    await go('#/home', 'staff');
    ok(await page.locator('main button.stillfix').count() === 0, '4. front desk gets no Fix button');
  });

  // ---------- 5. Over the limit: one tap ----------
  await step('5', async () => {
    await go('#/away/refund');
    const qs = ['Did they buy it here?', 'How is it?', 'When did they buy it?', 'Proof they bought it here?', 'How did they pay?'];
    const pick = { 'Did they buy it here?': /^Yes$/, 'How is it?': 'Like new', 'When did they buy it?': /In the last/, 'Proof they bought it here?': /Receipt/, 'How did they pay?': 'Card' };
    for (const q of qs) { const g = page.locator('[aria-label="' + q + '"] button', { hasText: pick[q] }).first(); if (await g.count()) await g.click(); await page.waitForTimeout(120); }
    await page.locator('main input[aria-label="Amount in dollars"]').fill('64.50'); await page.waitForTimeout(300);
    const t = await main();
    ok(/Send to the owner ›/.test(t) && !/then send it/.test(t), '5. before Check: Send shows at once (fixw38)');
    await page.locator('main button', { hasText: /^Check my limit$/ }).click(); await page.waitForTimeout(600);
    ok(await page.locator('main button.sendown').count() === 1, '5. one tap on Check: Send to the owner is there');
    await page.evaluate(() => { const S = SSApp.state(); S.handbook = S.handbook || {}; }); // nothing sent
  });

  // ---------- 6. Give to someone who can't clock in ----------
  await step('6', async () => {
    await reset(); await samBare();
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w37g', date: '2026-12-31', start: '10:00', end: '15:00', who: null }]; SSApp.save(true); });
    await go('#/schedule'); await notNow();
    await dayCard('2026-12-31').locator('select.givepick').selectOption('Sam (sample)'); await page.waitForTimeout(900);
    const line = dayCard('2026-12-31').locator('.noclockgave .noclockline');
    ok(await line.count() === 1 && /^Sam can't clock in yet \(no PIN, no login\)\. Set a PIN now$/.test(flat(await line.innerText())), '6. on the shift just given: ' + (await line.count() ? flat(await line.innerText()) : 'none'));
    await line.locator('button', { hasText: 'Set a PIN now' }).click(); await page.waitForTimeout(300);
    ok(await line.locator('.pinbox input').count() === 1, '6. Set a PIN now opens the PIN box right there');
    await shot('mgr-w37-give');
    await samBack();
  });

  // ---------- 7. Week note marked after out sick ----------
  await step('7', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), Sm = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)');
      s.shifts.sched[s.site] = [{ id: 'w37m', date: '2026-12-29', start: '10:00', end: '15:00', who: Sm.n }, { id: 'w37w', date: '2026-12-30', start: '10:00', end: '15:00', who: Sm.n }];
      s.shifts.tell[s.site] = [{ id: 'w37n', to: Sm.n, pid: Sm.id, text: 'Schedule change: your shifts for the week of Dec 27: Tue 10 AM to 3 PM, Wed 10 AM to 3 PM. From Jordan.', at: new Date().toISOString(), by: 'Jordan (sample)', days: ['2026-12-29', '2026-12-30'], wk: '2026-12-27' }];
      SSApp.save(true); });
    await go('#/schedule');
    await dayCard('2026-12-30').locator('button.outsick').click(); await page.waitForTimeout(900);
    await notNow(); await go('#/schedule');
    const sum = page.locator('main details.tellsent');
    if (await sum.count()) await sum.locator('summary').click();
    const t = await sum.count() ? flat(await sum.innerText()) : '';
    ok(/Wed 10 AM to 3 PM\. From Jordan\. \(Wed Dec 30 changed: out sick\)/.test(t), '7. the week note says Wed changed: ' + t.slice(0, 220));
    ok(!/Tue Dec 29 changed/.test(t), '7. Tue (still Sam\'s) is not marked');
  });

  // ---------- 8. PIN since removed ----------
  await step('8', async () => {
    await reset(); await samBare();
    await set(() => { const s = SSApp.state(), Sm = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)');
      s.shifts.punches[s.site] = [{ id: 'w37t', pid: Sm.id, who: Sm.n, in: new Date('2026-12-28T09:00:00').toISOString(), out: new Date('2026-12-28T12:00:00').toISOString(), via: 'tablet' }]; SSApp.save(true); });
    await go('#/timesheets');
    const t = flat(await page.locator('main [data-pu="w37t"]').innerText());
    ok(/🔢 tablet PIN \(PIN since removed\)/.test(t) && !/no PIN set now/.test(t), '8. ' + t.slice(0, 120));
    await samBack();
  });

  // ---------- 9. Text Sam ----------
  await step('9', async () => {
    await reset(); await samBare();
    await set(() => { const s = SSApp.state(), Sm = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)'); s.hr = s.hr || {}; s.hr.people = s.hr.people || {};
      s.hr.people[Sm.id] = Object.assign(s.hr.people[Sm.id] || {}, { phone: '(715) 555-0142' });
      s.shifts.sched[s.site] = [{ id: 'w37x', date: '2026-12-30', start: '10:00', end: '15:00', who: Sm.n }];
      s.shifts.tell[s.site] = [{ id: 'w37y', to: Sm.n, pid: Sm.id, text: 'Schedule change: you work Wed Dec 30, 10 AM to 3 PM. From Jordan.', at: new Date().toISOString(), by: 'Jordan (sample)', days: ['2026-12-30'] }];
      SSApp.save(true); });
    await go('#/schedule'); await notNow();
    const sum = page.locator('main details.tellsent'); if (await sum.count()) await sum.locator('summary').click();
    const a = page.locator('main details.tellsent a.textsms');
    const href = await a.count() ? await a.first().getAttribute('href') : '';
    ok(await a.count() === 1 && flat(await a.first().innerText()) === 'Text Sam', '9. a no-login note has "Text Sam"');
    ok(/^sms:7155550142\?&body=/.test(href) && decodeURIComponent(href.split('body=')[1]) === 'You work Wed Dec 30, 10 AM to 3 PM. From Jordan.', '9. sms: link with the words: ' + href);
    // with a login: no Text link
    await set(() => { const s = SSApp.state(), Sm = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)'); s.pay.people[Sm.id] = Object.assign(s.pay.people[Sm.id] || {}, { email: 'sam@test.local' }); SSApp.save(true); });
    await go('#/schedule'); await notNow();
    ok(await page.locator('main a.textsms').count() === 0, '9. with a login, no Text link (the note reaches them in the app)');
    await set(() => { const s = SSApp.state(), Sm = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)'); delete s.pay.people[Sm.id].email; delete s.hr.people[Sm.id].phone; SSApp.save(true); });
    // staff never get it
    await go('#/schedule', 'staff');
    ok(await page.locator('main a.textsms').count() === 0, '9. front desk: no Text link');
    await samBack();
  });

  // ---------- 1. Team → Change: which logins are offered (last: it switches the demo to "signed in") ----------
  await step('1', async () => {
    await reset();
    await go('#/team', 'owner');
    await set(() => { const S = SSApp.state(), T = S.shifts.team[S.site];
      const L = [{ email: 'owner@example.com', role: 'staff', name: null }, { email: 'boss@test.local', role: 'owner', name: 'Owner' }, { email: 'jordan@test.local', role: 'manager', name: 'Jordan' },
        { email: 'alex@test.local', role: 'staff', name: 'Alex' }, { email: 'kim@test.local', role: 'staff', name: 'Kim' }, { email: 'lee@test.local', role: 'lead', name: 'Lee' }];
      const a = T.find(p => p.n === 'Alex (sample)'); S.pay.people[a.id] = Object.assign(S.pay.people[a.id] || {}, { email: 'alex@test.local' });
      SSApp.sb = { rpc: async n => ({ data: n === 'list_members' ? L : n === 'pins_set' ? [] : null }), functions: { invoke: async () => ({}) } };
      SSApp.demo = false; SSApp.myRole = 'owner'; SSApp.myEmail = 'boss@test.local'; SSApp.save(true); });
    await go('#/team', 'owner'); await page.waitForTimeout(900);
    const row = n => page.locator('main .item', { has: page.locator('b', { hasText: n }) }).first();
    await row('Sam (sample)').locator('.loginline button', { hasText: /Link their login|Someone else/ }).click(); await page.waitForTimeout(400);
    const lo = (await page.locator('main .linkbox select option').allInnerTexts()).map(flat);
    ok(lo.length === 2 && /kim@test\.local \(/.test(lo[1]), '1. a Front desk row lists only Front desk logins not linked yet: ' + lo.join(' | '));
    ok(!lo.some(o => /example\.com|boss@|jordan@|lee@|alex@/.test(o)), '1. never the owner\'s, a placeholder, another role, or one already linked');
    ok(/Listed: .* logins not linked yet\./.test(flat(await page.locator('main .linkbox').innerText())), '1. the box says what is listed');
    await shot('mgr-w37-logins');
    await page.locator('main .linkbox button', { hasText: 'Cancel' }).click();
    await row('Jordan (sample)').locator('.loginline button', { hasText: /Link their login|Someone else|Change/ }).first().click(); await page.waitForTimeout(400);
    const lj = (await page.locator('main .linkbox select option').allInnerTexts()).map(flat);
    ok(lj.some(o => /jordan@test\.local/.test(o)) && !lj.some(o => /kim@|example\.com|boss@/.test(o)), '1. a Manager row lists Manager logins: ' + lj.join(' | '));
  });

  ok(!errs.length, 'no page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close(); done();
})().catch(e => { console.log('FAIL threw: ' + e.message); fails++; done(); });
function done(){ console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0); }
