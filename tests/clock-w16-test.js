// Dec 27 anchor 5 playtests (a05, a06, a08, a10, a11, a12): the time clock never lies.
//   1. Clock in says "Saving…" until the time is saved; one turned down says NOT saved in red, its checklist tick comes off
//   2. An open clock-in from an earlier day counts 0 h everywhere, and the totals say "Not counted: Sam's missing clock-out"
//   3. Your own old open clock-in shows its date and asks "When did you stop on …?" (sent to the owner, 0 h until fixed)
//   4. Closing: a coworker still on the clock shows, with "Jordan left: tell the owner when" (nobody clocks anyone else out)
//   5. I need the owner: "My time is wrong today" with start and end boxes
// Run: node tests/clock-w16-test.js [screenshot folder]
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: OUT ? 2 : 1 });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-28T10:30:00') }); // a Monday; the week began Sun Dec 27
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1, null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 800); };
  const main = () => page.locator('main').innerText();
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | '));
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); const S = SSApp.state(), T = S.shifts.team[S.site];
    const sam = T.find(p => p.n === 'Sam (sample)'), alex = T.find(p => p.n === 'Alex (sample)');
    const at = s => new Date(s).toISOString();
    S.shifts.punches[S.site] = [
      // both forgot to clock out yesterday (Sunday)
      { id: 'w16sam', pid: sam.id, who: sam.n, in: at('2026-12-27T12:02:00'), out: null, brk: 0, via: 'tablet' },
      { id: 'w16alex', pid: alex.id, who: alex.n, in: at('2026-12-27T09:00:00'), out: null, brk: 0, via: 'phone' },
    ];
    SSApp.save(true); });

  // ---------- 2. an old open clock-in counts 0 h, and the totals say so ----------
  const mins = await page.evaluate(() => { const S = SSApp.state(), L = S.shifts.punches[S.site];
    return { m: SSShifts.minutesOf(L[0]), wk: Object.values(SSShifts.weekHours(S.site, '2026-12-27')).reduce((a, x) => a + x, 0) }; });
  ok(mins.m === 0 && mins.wk === 0, 'an open clock-in from yesterday counts 0 minutes, also in the week (' + JSON.stringify(mins) + ')');
  const creep = await page.evaluate(async () => { const a = SSApp.laborBetween('2026-12-27', '2026-12-28'); return a; });
  ok(creep === 0, 'Money\'s staff pay leaves it out (' + creep + ')');
  await go('manager', '#/timesheets', 1200);
  const mn = page.locator('main .missednote');
  ok(await mn.count() === 1 && /Not counted: Sam's and Alex's missing clock-outs\./.test(await mn.innerText()) && await mn.locator('button', { hasText: 'Fix it' }).count() === 1, 'Timesheets: under the total, "Not counted: … missing clock-outs" with Fix it (' + (await mn.count() ? await mn.innerText() : '') + ')');
  await shot('clock-w16-timesheets');
  await mn.locator('button', { hasText: 'Fix it' }).click(); await page.waitForTimeout(700);
  ok(await page.locator('main [data-pu] details[open]').count() > 0, 'Fix it opens that clock-in');
  await go('manager', '#/week/2026-12-27', 1500);
  ok(/Not counted: Sam's and Alex's missing clock-outs/.test(await main()), 'Weekly summary says it too');
  await go('owner', '#/home', 1000);
  // the owner's "Staff right now" card (under More on Today), drawn on its own
  const staff = await page.evaluate(async () => { const box = document.createElement('div'); document.querySelector('main').append(box);
    SSApp.ownerHooks.forEach(f => { try { f(box); } catch(e){} }); await new Promise(r => setTimeout(r, 800));
    const c = [...box.querySelectorAll('.card')].find(x => /Staff right now/.test(x.innerText)); const t = c ? c.innerText : ''; box.remove(); return t; });
  ok(staff && !/Clocked in: .*Sam/.test(staff) && /Sam: probably forgot to clock out \(since Sun Dec 27, 12:02 PM\)/.test(staff), 'Today (owner): "Sam: probably forgot to clock out (since Sun Dec 27, 12:02 PM)", not "Clocked in: Sam" (' + staff.replace(/\s+/g, ' ') + ')');
  await go('owner', '#/money', 1800);
  ok(/Not counted: Sam's and Alex's missing clock-outs/.test(await main()) || !/staff pay from the time clock/.test(await main()), 'Money: the note shows wherever time clock pay shows');

  // ---------- 3. your own old clock-in: the date, and "When did you stop?" ----------
  await go('staff', '#/clock', 1000);
  const card = page.locator('main .myclock');
  const ct = await card.innerText();
  ok(/Clocked in since Sun Dec 27, 9:00 AM/.test(ct), 'the card says the date of the old clock-in (' + ct.split('\n')[0] + ')');
  ok(await card.locator('button', { hasText: /^Clock out$/ }).count() === 0 && /Looks like you didn't clock out yesterday\. No problem: when did you leave\?/.test(ct), 'no silent Clock out: it asks "Looks like you didn\'t clock out yesterday. No problem: when did you leave?" (anchor 14 wording)');
  ok(/still open/.test(await page.evaluate(() => SSApp.clockOutNow())), 'Clock out from elsewhere does not close a 25-hour shift either');
  await shot('clock-w16-stopask');
  await card.locator('.stopask button.btn').click(); await page.waitForTimeout(300);
  ok(await card.locator('.stopask .stoperr').isVisible(), 'it cannot go with no time (w29: the card says pick the time first)');
  await card.locator('.stopask select.stophr').selectOption('17');
  await card.locator('.stopask button.btn').click(); await page.waitForTimeout(700);
  const after = await page.evaluate(() => { const S = SSApp.state(), p = S.shifts.punches[S.site].find(x => x.id === 'w16alex');
    return { out: p.out === p.in, m: SSShifts.minutesOf(p), q: SSApp.knowMine().map(a => a.q).find(q => /did not clock out/.test(q)) || '' }; });
  ok(after.out && after.m === 0, 'the old clock-in closes at its start: 0 h until the owner fixes it');
  ok(/^TIME FIX: I did not clock out on Sun, Dec 27\. I clocked in at 9:00 AM and stopped at 5:00 PM\. Please add my end time\.$/.test(after.q), 'the stop time goes to the owner as a time fix (' + after.q + ')');
  ok(await page.locator('main .myclock button', { hasText: /^Clock in$/ }).count() === 1, 'then Clock in for today is there');
  await go('manager', '#/timesheets', 1200);
  ok(/Alex: No clock-out \(stop time sent to you\)/.test(await page.locator('main .clockcheck').innerText()), 'Timesheets keeps it under Check these until the time is fixed');

  // ---------- 1. a clock-in the database turns down ----------
  await page.evaluate(() => { SSApp.clockLive = true; const S = SSApp.state();
    window.__drop = true;
    SSApp.sync.flush = async () => { await new Promise(r => setTimeout(r, 600)); if (window.__drop){ const L = S.shifts.punches[S.site]; const i = L.findIndex(p => p.id !== 'w16sam' && p.id !== 'w16alex' && !p.out); if (i >= 0) L.splice(i, 1); } return 0; };
    SSApp.sync.onServer = () => true; });
  await go('staff', '#/checklists', 900);
  const step = page.locator('main .checkrow', { hasText: 'Clock in' }).first();
  await step.locator('input[type="checkbox"]').check(); await page.waitForTimeout(250);
  ok(/Clocking in… saving your time/.test(await page.evaluate(() => { const c = SSApp.myClock(); return c ? c.innerText : ''; })) && !/Clocked in at/.test(await toasts()), 'while it saves: "Clocking in… saving your time", no success message yet');
  await page.waitForTimeout(1200);
  ok(/NOT saved/.test(await toasts()) && !/Saved\./.test(await toasts()), 'turned down: the message says NOT saved (' + (await toasts()).slice(0, 160) + ')');
  ok(!(await step.locator('input[type="checkbox"]').isChecked()), 'the checklist "Clock in" step is not ticked');
  const ticks = await page.evaluate(() => { const S = SSApp.state(), d = S.shifts.checks[S.site + ':2026-12-28'] || {}; return Object.values(d).filter(t => /clock in/i.test(t.t)).length; });
  ok(ticks === 0, 'and no tick is kept for it');
  ok(await page.evaluate(() => SSShifts.clockRefused('Alex (sample)')), 'the drawer knows the clock-in was turned down (no "counted in while clocked out")');
  await go('staff', '#/clock', 900);
  const red = page.locator('main .myclock .inrefused');
  ok(await red.count() === 1 && /Your clock-in at 10:30 AM was NOT saved/.test(await red.innerText()) && /You are clocked out/.test(await page.locator('main .myclock').innerText()), 'the card keeps a red "NOT saved" note and says clocked out');
  await shot('clock-w16-refused');
  await red.locator('button', { hasText: 'Started at another time?' }).click(); await page.waitForTimeout(900);
  ok(/#\/needowner/.test(page.url()) && /TIME FIX: The app did not save my clock-in on Mon, Dec 28 \(it showed 10:30 AM\)\. I started at __/.test(await page.locator('main textarea').inputValue()), 'one tap writes the time fix, ready to send');
  // saved: success only then
  await page.evaluate(() => { window.__drop = false; });
  await go('staff', '#/clock', 900);
  await page.waitForTimeout(2600); // the double-tap guard
  await page.locator('main .myclock button', { hasText: /^Clock in$/ }).click(); await page.waitForTimeout(1300);
  ok(/Clocked in at 10:3\d AM\. Saved\./.test(await toasts()) && /Clocked in since 10:3\d AM/.test(await page.locator('main .myclock').innerText()), 'saved: "Clocked in at … Saved." and the card agrees');

  // ---------- 4. closing: a coworker still on the clock ----------
  await page.evaluate(() => { const S = SSApp.state(), j = S.shifts.team[S.site].find(p => p.n === 'Jordan (sample)');
    S.shifts.punches[S.site].push({ id: 'w16jordan', pid: j.id, who: j.n, in: new Date('2026-12-28T09:00:00').toISOString(), out: null, brk: 0, via: 'tablet' }); SSApp.save(true); });
  await go('staff', '#/checklists', 900);
  await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
  const so = page.locator('main .stillon');
  ok(await so.count() === 1 && /Still on the clock: Jordan \(since 9:00 AM\)\. Did Jordan leave\?/.test(await so.innerText()) && !/Alex/.test(await so.innerText()), 'the closing list shows Jordan still on the clock (not the closer)');
  await so.locator('button', { hasText: 'Jordan left: tell the owner when' }).click(); await page.waitForTimeout(200); // Dec 27 anchor 8: with about when
  await so.locator('.stillwhen button', { hasText: 'Send to the owner' }).click(); await page.waitForTimeout(600);
  const gone = await page.evaluate(() => { const S = SSApp.state(); return { open: !S.shifts.punches[S.site].find(p => p.id === 'w16jordan').out, q: SSApp.knowMine().some(a => /^TIME FIX: Jordan is still clocked in at closing/.test(a.q)) }; });
  ok(gone.open && gone.q, 'it goes to the owner as a time fix; Jordan is not clocked out by the closer');
  await shot('clock-w16-closing');

  // ---------- 5. My time is wrong today ----------
  await page.evaluate(() => { try { localStorage.removeItem('ss-needowner-draft:' + SSApp.me()); } catch(e){} });
  await go('staff', '#/needowner', 900);
  await page.locator('main textarea').fill('');
  await page.locator('main .dayfixlink').click(); await page.waitForTimeout(200);
  ok(await page.locator('main .startfix').isVisible() && await page.locator('main .endfix').isVisible(), 'start and end boxes both show');
  await page.locator('main .startfix input').fill('09:00'); await page.locator('main .endfix input').fill('17:15');
  const q = await page.locator('main textarea').inputValue();
  ok(/^TIME FIX: The app did not record my time right on Mon, Dec 28\. I started at 9:00 AM and I stopped at 5:15 PM\. Please fix my time\.$/.test(q), 'neutral words, both times filled (' + q + ')');
  ok(!/forgot/i.test(q), 'it does not say "I forgot"');
  await shot('clock-w16-dayfix');

  // ---------- an evening shift still running after midnight is a real shift, not a missed clock-out ----------
  await page.clock.setFixedTime(new Date('2026-12-29T00:30:00'));
  const late = await page.evaluate(() => { const p = { in: new Date('2026-12-28T18:00:00').toISOString() }, q = { in: new Date('2026-12-28T11:00:00').toISOString() };
    return { st: SSShifts.staleOpen(p), m: SSShifts.minutesOf(p), old: SSShifts.staleOpen(q) }; });
  ok(!late.st && late.m >= 390, '6 PM clock-in at 12:30 AM: still counts (' + late.m + ' min)');
  ok(late.old, 'a clock-in open over 12 hours is still a missed clock-out');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
