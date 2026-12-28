// Wave 7 (Dec 24, bot reports zv307, zv309, zv311, zv312): the store tablet and the time clock.
//   1. My hours and pay on the shared tablet: both boxes start folded; "Last week" shows last week only.
//   2. Clock out locks the store tablet at once (Dec 27 anchor 8; it offered "Undo clock out"); Home says "Clocked in since" / "You worked ... ✓".
//   3. The Clock page only says "Tap your PIN" when a PIN is asked for.
//   4. Ask "when do I work" gives your own shifts and hours, not the store's hours.
//   5. I need the owner: one tap sends, and "Sent to the owner ✓" stays under the button.
//   6. Timesheets: who has no clock-ins this week, with "Add a missed clock-in" for that person.
//   7. Pay period: a manager gets no schedule picker; one they set before waits for the owner to confirm it.
//   8. View as: a level above yours is hidden; picked anyway, a message says why.
// Run: node tests/tablet-w7-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1, null, { timeout: 15000 });
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, wait) => { await page.evaluate(hs => { location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap(); await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(600); };
  const tile = n => page.locator('main .whotile', { hasText: n }).first();
  const tapIn = async (n, pin) => { await go('#/kiosk', 900); await tile(n).tap(); await pad(pin); };
  const sw = async () => { await page.locator('main .whoswitch').tap(); await page.waitForTimeout(600); };
  const st = () => page.evaluate(() => { const S = SSApp.state(); return { tier: S.tier, role: SSApp.myRole, login: SSApp.loginRole }; });

  // store mode on the owner's tablet, nobody clocked in
  const toasts = () => page.locator('#toasttray .toast').allInnerTexts().then(a => a.join(' | '));
  const kioskOn = () => page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null; SSApp.save(true); });
  const kioskOff = () => page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); localStorage.removeItem('shop-steady-shared'); document.body.classList.remove('kiosk'); const S = SSApp.state(); S.kioskWho = null; S.tier = 'owner'; SSApp.save(true); });
  // nobody on the clock; Alex: 30 min this week (yesterday or today), 3 h last week
  await page.evaluate(() => { const S = SSApp.state(), P = S.shifts.punches[S.site], a = S.shifts.team[S.site].find(p => p.n === 'Alex (sample)');
    const wk = SSApp.addDays(SSApp.isoDay(new Date()), -new Date().getDay()), lw = SSApp.addDays(wk, -7);
    S.shifts.punches[S.site] = P.filter(p => p.pid !== a.id && p.who !== a.n).map(p => Object.assign(p, { out: p.out || p.in }));
    S.shifts.punches[S.site].push({ id: 'w7a', pid: a.id, who: a.n, in: new Date(wk + 'T09:00:00').toISOString(), out: new Date(wk + 'T09:30:00').toISOString(), brk: 0, via: 'tablet' },
      { id: 'w7b', pid: a.id, who: a.n, in: new Date(lw + 'T09:00:00').toISOString(), out: new Date(lw + 'T12:00:00').toISOString(), brk: 0, via: 'tablet' });
    SSApp.save(true); });

  // ---------- 1. My hours and pay, folded; last week is last week ----------
  await kioskOn();
  await tapIn('Alex', '1111');
  await go('#/myhours', 1200);
  ok(await page.locator('main details.mypay').count() === 2 && await page.locator('main details.mypay[open]').count() === 0, 'My hours and pay: both boxes start folded on the shared tablet');
  await page.locator('main details.mypay summary').nth(0).tap(); await page.locator('main details.mypay summary').nth(1).tap(); await page.waitForTimeout(200);
  const boxes = await page.locator('main details.mypay').evaluateAll(ds => ds.map(d => (d.closest('.card') || d).innerText)); // anchor 18: hours sit on the card, dollars in the fold
  ok(/30 min worked this week/.test(boxes[0]), 'this week: 30 min, in minutes (' + boxes[0].replace(/\s+/g, ' ').slice(0, 80) + ')');
  ok(/3(\.0+)? h worked that week/.test(boxes[1]) && !/this week|Today:/.test(boxes[1]), 'last week: its own 3 h, no "this week" or today\'s punches (' + boxes[1].replace(/\s+/g, ' ').slice(0, 80) + ')');
  await shot('tablet-w7-myhours');

  // ---------- 2. clock in, clock out, undo; Home says where you stand ----------
  await go('#/kiosk', 900);
  await page.locator('main .kioskin').tap(); await page.waitForTimeout(700);
  const inAt = await page.evaluate(() => { const S = SSApp.state(), a = S.shifts.team[S.site].find(p => p.n === 'Alex (sample)'), o = S.shifts.punches[S.site].find(p => p.pid === a.id && !p.out); return o ? SSShifts.clockT ? SSShifts.clockT(o.in) : new Date(o.in).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null; });
  ok(!!inAt, 'Clock in on the tablet: clocked in');
  let today = await page.evaluate(() => SSApp.badges._today());
  ok(/Clocked in since/.test(today) && !/No shift for you today/.test(today), 'Home: "' + today + '"');
  await go('#/kiosk', 2600); // a second clock tap within 2.5 s is ignored
  await page.locator('main .kioskmain', { hasText: 'Clock out' }).tap(); await page.waitForTimeout(800); if (await page.locator('main .stepsask').count()) { await page.locator('main .stepsask button', { hasText: 'Clock out, ' }).tap(); await page.waitForTimeout(800); } // w28: closing steps not done are asked first
  const drawer = page.locator('main button', { hasText: /clock out anyway|out anyway/i });
  if (await drawer.count()) { await drawer.first().tap(); await page.waitForTimeout(800); }
  let tt = await toasts();
  // Dec 27 anchor 8 (a10): in store mode Clock out locks right away; no Undo on the locked tablet
  ok(/Clocked out at .*\. Locked\./.test(tt) && (await page.locator('#toasttray button', { hasText: 'Undo clock out' }).count()) === 0 && await page.evaluate(() => !SSApp.whoNow()), 'Clock out locks the tablet at once, Undo for 10 s (fixw33): ' + tt);
  await page.evaluate(() => { const S = SSApp.state(), a = S.shifts.team[S.site].find(p => p.n === 'Alex (sample)'), o = S.shifts.punches[S.site].filter(p => p.pid === a.id && p.out).pop(); o.out = null; SSApp.save(true); });
  await page.evaluate(() => { const S = SSApp.state(), a = S.shifts.team[S.site].find(p => p.n === 'Alex (sample)'), o = S.shifts.punches[S.site].find(p => p.pid === a.id && !p.out); o.out = new Date().toISOString(); S.kioskWho = { id: a.id, n: a.n, at: Date.now(), since: Date.now() }; SSApp.save(true); });
  today = await page.evaluate(() => SSApp.badges._today());
  ok(/You worked .* today ✓/.test(today), 'after clock-out, Home: "' + today + '"');

  // ---------- 3. Clock page words ----------
  await kioskOff();
  await page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.save(true); });
  await go('#/clock', 1200);
  ok(!/You come back to Home after/.test(await main()), 'Clock page: no "You come back to Home after"');

  // ---------- 4. Ask "when do I work" ----------
  const ans = await page.evaluate(async () => { SSApp.state().tier = 'staff'; const r = await SSJune.answer('when do i work this week, how many hours'); return r.t; });
  ok(/Your next shifts|No shifts for you/.test(ans) && /this week so far/.test(ans) && !/open|close/i.test(ans.split('\n')[0]), 'Ask "when do I work": your own shifts and hours: ' + ans.replace(/\n/g, ' / '));

  // ---------- 5. I need the owner: one tap sends ----------
  await go('#/needowner', 1000);
  const n0 = await page.evaluate(() => SSApp.knowMine().length);
  await page.locator('main textarea').first().fill('Can I give a discount on a bent cover for a customer?');
  await page.locator('main textarea').first().dispatchEvent('input');
  await page.waitForTimeout(400);
  await page.locator('main button', { hasText: 'Send to the owner' }).first().tap(); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => SSApp.knowMine().length) === n0 + 1, 'I need the owner: the first tap sends');
  ok(await page.locator('main .sentok').count() === 1 && await page.locator('main .readyans').count() === 0, '"Sent to the owner ✓" shows; no late suggestions');
  await shot('tablet-w7-needowner');

  // ---------- 6. Timesheets: no clock-ins this week ----------
  await page.evaluate(() => { const S = SSApp.state(), sam = S.shifts.team[S.site].find(p => p.n === 'Sam (sample)'), wk = SSApp.addDays(SSApp.isoDay(new Date()), -new Date().getDay());
    S.shifts.punches[S.site] = S.shifts.punches[S.site].filter(p => !(p.pid === sam.id || p.who === sam.n) || SSShifts.dayOf(p.in) < wk);
    S.shifts.sched[S.site] = S.shifts.sched[S.site].filter(s => !(s.who === sam.n && s.date >= wk));
    S.shifts.sched[S.site].push({ id: 'w7sh', date: wk, start: '00:00', end: '04:00', who: sam.n });
    S.tier = 'owner'; SSApp.save(true); });
  await go('#/timesheets', 1500);
  const nc = page.locator('main .noclock');
  ok(await nc.count() === 1 && /Sam/.test(await nc.innerText()) && /scheduled/.test(await nc.innerText()), 'Timesheets: "No clock-ins this week" names Sam, who had a shift');
  await nc.locator('li', { hasText: 'Sam' }).locator('button', { hasText: 'Add a missed clock-in' }).click(); await page.waitForTimeout(800);
  const sel = await page.evaluate(() => { const d = document.querySelector('main details.addmissedcard'), s = d && d.querySelector('select[name=who]'); return d && d.open && s ? s.options[s.selectedIndex].text : ''; });
  ok(/Sam/.test(sel), 'its "Add a missed clock-in" opens with Sam picked (' + sel + ')');
  await shot('tablet-w7-timesheets');

  // ---------- 7. Pay period: the owner sets and confirms the schedule ----------
  await page.evaluate(() => { const s = SSApp.state(); delete (s.pay || {}).period; if (s.payroll && s.payroll.settings) ['freq', 'anchor', 'lag'].forEach(k => delete s.payroll.settings[k]); s.tier = 'manager'; SSApp.save(true); });
  // Dec 27 (a09): the schedule is the owner's call now: a manager gets no picker. One a manager set before still waits
  // for the owner's OK.
  await go('#/payperiod', 1000);
  let t = await main();
  ok(/The owner hasn't set the pay schedule yet/.test(t) && !(await page.locator('main select[name=freq]').count()), 'a manager gets no schedule picker');
  await page.evaluate(() => SSApp.payPeriods.setSched({ freq: 'weekly', anchor: SSApp.addDays(SSApp.isoDay(new Date()), -new Date().getDay()), lag: 5 }));
  await go('#/payperiod', 1000);
  t = await main();
  ok(/Not confirmed by the owner yet\. To change it, ask the owner\./.test(t) && await page.locator('main button', { hasText: 'Save the pay schedule' }).count() === 0, 'a manager\'s earlier schedule: the owner changes it');
  await page.evaluate(() => { SSApp.state().tier = 'owner'; SSApp.save(true); });
  await go('#/payperiod', 1000);
  ok(/owner to confirm/.test(await main()), 'the owner sees "owner to confirm"');
  await page.locator('main button', { hasText: 'Confirm this pay schedule' }).click(); await page.waitForTimeout(600);
  await page.evaluate(() => { SSApp.state().tier = 'manager'; SSApp.save(true); });
  await go('#/payperiod', 1000);
  t = await page.locator('main').textContent(); // confirmed: the schedule box is folded again
  ok(/The owner confirmed it\. To change it, ask the owner\./.test(t) && await page.locator('main button', { hasText: 'Save the pay schedule' }).count() === 0, 'once the owner confirms, only the owner changes it' + (/The owner confirmed it/.test(t) ? '' : ': ' + (t.match(/Set by[^\n]*/) || [''])[0]));

  // ---------- 8. View as: Owner for a tapped-in manager ----------
  await kioskOn();
  await tapIn('Jordan', '3333');
  await page.evaluate(() => { const ts = document.getElementById('tierSel'), o = [...ts.options].find(x => x.value === 'owner') || ts.appendChild(Object.assign(document.createElement('option'), { value: 'owner' })); o.disabled = false; ts.value = 'owner'; ts.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(500);
  ok((await st()).tier === 'manager' && /You can view the app as .* or below/.test(await toasts()), 'View as Owner for a manager: stays Manager and says why: ' + await toasts());

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
