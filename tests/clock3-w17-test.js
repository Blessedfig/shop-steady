// Dec 27 anchor 6 playtests (a10, a11, a12): the clock never shows a punch that wasn't saved.
//   1. "Clock in now" after a time fix waits for the save, like the Clock in button; turned down, it says NOT saved
//   2. A second time fix for the same day joins the first, so the owner sees one
//   3. Store tablet: no plain Clock out while an old clock-in asks "When did you stop?"
//   4. A stop time after midnight says its date in the TIME FIX
//   5. Clock out with a refund still waiting on the owner, or the closing list not started: one "Still open" line
//   6. After clocking out: no "Not on today's schedule", no "Nobody above you is on the clock"
// Run: node tests/clock3-w17-test.js [screenshot folder]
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
  await page.clock.install({ time: new Date('2026-12-28T16:30:00') }); // a Monday afternoon (closing part of the day)
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.refundWaiting, null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 800); };
  const main = () => page.locator('main').innerText();
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | '));
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); const S = SSApp.state(), T = S.shifts.team[S.site];
    const sam = T.find(p => p.n === 'Sam (sample)'), alex = T.find(p => p.n === 'Alex (sample)');
    const at = s => new Date(s).toISOString();
    S.shifts.punches[S.site] = [
      { id: 'w17sam', pid: sam.id, who: sam.n, in: at('2026-12-27T12:02:00'), out: null, brk: 0, via: 'tablet' },
      { id: 'w17alex', pid: alex.id, who: alex.n, in: at('2026-12-27T18:00:00'), out: null, brk: 0, via: 'phone' }, // an evening shift, never closed
    ];
    S.shifts.sched = S.shifts.sched || {}; SSApp.save(true); });

  // ---------- 4. a stop after midnight carries its date ----------
  await go('staff', '#/clock', 1000);
  const card = page.locator('main .myclock');
  await card.locator('.stopask select.stophr').selectOption('01');
  await card.locator('.stopask button.btn').click(); await page.waitForTimeout(700);
  const q4 = await page.evaluate(() => SSApp.knowMine().map(a => a.q).find(q => /did not clock out/.test(q)) || '');
  ok(/^TIME FIX: I did not clock out on Sun, Dec 27\. I clocked in at 6:00 PM and stopped at 1:00 AM on Mon, Dec 28\. Please add my end time\.$/.test(q4), 'stop time after midnight says its date (' + q4 + ')');

  // ---------- 6a. before clocking in: "Not on today's schedule" may show ----------
  await go('staff', '#/clock', 900);
  const noShiftBefore = /Not on today's schedule/.test(await main());

  // ---------- 1. "Clock in now" after a time fix, turned down ----------
  await page.evaluate(() => { SSApp.clockLive = true; const S = SSApp.state(); window.__drop = true;
    SSApp.sync.flush = async () => { await new Promise(r => setTimeout(r, 600)); if (window.__drop){ const L = S.shifts.punches[S.site]; const i = L.findIndex(p => p.id !== 'w17sam' && !p.out); if (i >= 0) L.splice(i, 1); } return 0; };
    SSApp.sync.onServer = () => true; try { localStorage.removeItem('ss-needowner-draft:' + SSApp.me()); } catch(e){} });
  await go('staff', '#/needowner', 900);
  await page.locator('main textarea').fill('');
  await page.locator('main .startfixlink').click(); await page.waitForTimeout(200);
  await page.locator('main .startfix input').fill('09:00');
  await clearToasts();
  await page.locator('main button', { hasText: 'Send to the owner' }).click(); await page.waitForTimeout(500);
  const now1 = page.locator('.toast button', { hasText: 'Clock in now' });
  ok(await now1.count() === 1, 'after the start fix: "Clock in now" is offered');
  await now1.click(); await page.waitForTimeout(250);
  ok(/Clocking in… saving your time/.test(await page.locator('main .myclock').innerText()) && !/Clocked in at/.test(await toasts()), 'while it saves: "Clocking in… saving your time", no green "Clocked in" yet');
  await page.waitForTimeout(1300);
  const t1 = await toasts();
  ok(/NOT saved/.test(t1) && !/Saved\./.test(t1) && !/Clocked in at/.test(t1), 'turned down: NOT saved, never "Clocked in at" (' + t1.slice(0, 160) + ')');
  // staffday-w21: the start fix sent above, so the card says it waits for the owner (no punch), not "clocked out"
  // w31 (anchor 19, a12): once the start is sent, one calm line and no red NOT saved note
  ok(/Start time sent at 9:00 AM: the owner OKs it\. You're working/.test(await page.locator('main .myclock').innerText()) && await page.locator('main .myclock .inrefused').count() === 0, 'the card says the start is sent, calmly, with no red NOT saved note');
  const ticks = await page.evaluate(() => { const S = SSApp.state(), d = S.shifts.checks[S.site + ':2026-12-28'] || {}; return Object.values(d).filter(t => /clock in/i.test(t.t)).length; });
  ok(ticks === 0, 'no checklist "Clock in" tick is kept');
  await shot('clock3-refused');

  // ---------- 2. the time fixes for Mon, Dec 28 stay one ----------
  await go('staff', '#/needowner', 900); await page.locator('main textarea').fill('');
  await page.locator('main .startfixlink').click(); await page.waitForTimeout(200);
  await page.locator('main .startfix input').fill('09:05');
  await clearToasts();
  await page.locator('main button', { hasText: 'Send to the owner' }).click(); await page.waitForTimeout(500);
  const mon = () => page.evaluate(() => SSApp.knowMine().filter(a => !a.done && /^(TODAY: )?TIME FIX:/.test(a.q) && /Mon, Dec 28/.test(a.q) && !/did not clock out/.test(a.q)).map(a => a.q));
  let fx = await mon();
  ok(fx.length === 1 && /I started at 9:05 AM/.test(fx[0]) && await page.evaluate(() => SSApp.knowMine().some(a => a.joined)), 'a second start fix for the same day replaces the first (' + JSON.stringify(fx) + ')');
  await page.locator('main textarea').fill('');
  await page.locator('main .dayfixlink').click(); await page.waitForTimeout(200);
  await page.locator('main .startfix input').fill('09:00'); await page.locator('main .endfix input').fill('16:00');
  await page.locator('main button', { hasText: 'Send to the owner' }).click(); await page.waitForTimeout(500);
  fx = await mon();
  ok(fx.length === 1 && /started at 9:00 AM and I stopped at 4:00 PM/.test(fx[0]) && /Earlier I wrote: .*9:05 AM/.test(fx[0]), '"My time is wrong today" after it: still one, with both times, and the earlier 9:05 AM kept (' + JSON.stringify(fx) + ')');
  ok((await page.evaluate(() => SSApp.knowMine().filter(a => /did not clock out/.test(a.q) && !a.done).length)) === 1, 'the Sun, Dec 27 stop time stays its own ask');

  ok(await page.evaluate(() => { SSApp.ownerAsk('TIME FIX: I forgot to clock in on Mon, Dec 28. I started at 8:55 AM. Please fix my start time.');
    const L = SSApp.knowMine().filter(a => !a.done && /Mon, Dec 28/.test(a.q) && !/did not clock out/.test(a.q)); return L.length === 1 && /started at 8:55 AM.*Earlier I wrote: .*stopped at 4:00 PM/.test(L[0].q); }), 'a start-only fix after it keeps the earlier stop time in the same ask');
  ok(/joins your earlier time fix/.test(await toasts()), 'and says it joined the earlier one');

  // Security read Dec 27: on the store tablet a fix with no name never joins, and a named one keeps the earlier time.
  const tab = await page.evaluate(() => { const S = SSApp.state(); localStorage.setItem('shop-steady-kiosk', S.site);
    const all = () => SSApp.knowAsksAbout(a => !a.done && /Tue, Dec 29/.test(a.q || ''));
    SSApp.knowAsk('TIME FIX: I forgot to clock in on Tue, Dec 29. I started at 9:00 AM. Please fix my start time.');
    SSApp.knowAsk('TIME FIX: I forgot to clock in on Tue, Dec 29. I started at 1:00 PM. Please fix my start time.');
    const noName = all().length;
    SSApp.knowAsk('TIME FIX: This is Kit. I did not clock out on Tue, Dec 29. I stopped at 9:00 PM. Please fix my stop time.');
    SSApp.knowAsk('TIME FIX: This is Kit. I did not clock out on Tue, Dec 29. I stopped at 5:00 PM. Please fix my stop time.');
    const kit = all().filter(a => /This is Kit/.test(a.q)); localStorage.removeItem('shop-steady-kiosk');
    return { noName, kit: kit.map(a => a.q) }; });
  ok(tab.noName === 2, 'tablet: two fixes with no name stay two asks (' + tab.noName + ')');
  ok(tab.kit.length === 1 && /stopped at 5:00 PM.*Earlier I wrote: .*stopped at 9:00 PM/.test(tab.kit[0]), 'tablet: Kit\'s second stop time keeps the first one (' + JSON.stringify(tab.kit) + ')');

  // ---------- 1b. saved: success only then ----------
  await page.evaluate(() => { window.__drop = false; });
  await go('staff', '#/clock', 600); await clearToasts();
  const err = await page.evaluate(() => SSApp.clockInNow(' The owner moves your start back.'));
  ok(err === '', 'Clock in now clocks in (' + err + ')');
  await page.waitForTimeout(1300);
  ok(/Clocked in at 4:30 PM\. Saved\. The owner moves your start back\./.test(await toasts()) && /Clocked in since 4:30 PM/.test(await page.locator('main .myclock').innerText()), 'saved: "Clocked in at … Saved." and the card agrees');

  // ---------- 5 + 6. clock out with a refund waiting and closing not started ----------
  await page.evaluate(() => { const S = SSApp.state(); S.handbook = S.handbook || {}; const hb = S.handbook[S.site] = S.handbook[S.site] || {}; hb.awayLog = hb.awayLog || [];
    hb.awayLog.unshift({ id: 'w17ref', at: new Date().toISOString(), by: 'Alex (sample)', sit: 'refund', seen: false, amt: 80, ok: false, how: 'full', sent: new Date().toISOString() });
    S.upkeep = S.upkeep || {}; S.upkeep[S.site] = { done: { smoke: { d: '2026-10-01', by: 'Sample' } }, hist: {}, every: {}, off: {}, left: {} };
    // fixp18 (p41 #3): the closing list at clock-out is for the closer only: Alex has today's last shift, to closing
    S.shifts.sched[S.site] = (S.shifts.sched[S.site] || []).concat([{ id: 'w17close', date: SSApp.isoDay(new Date()), start: '12:00', end: '18:00', who: 'Alex (sample)' }]); SSApp.save(true); });
  const safe = () => page.evaluate(() => { const el = SSApp.upkeepDueLine && SSApp.upkeepDueLine('close'); const s = el && el.querySelector('.up-safety'); return s ? s.innerText : ''; });
  const safeIn = await safe();
  ok(await page.evaluate(() => !!SSApp.refundWaiting('Alex (sample)')), 'the refund counts as waiting on the owner');
  await go('staff', '#/clock', 600); await page.waitForTimeout(2600); await clearToasts();
  await page.locator('main .myclock button', { hasText: /^Clock out$/ }).click(); await page.waitForTimeout(700); if (await page.locator('main .stepsask').count()) { await page.locator('main .stepsask button', { hasText: 'Clock out, ' }).click(); await page.waitForTimeout(700); } // w28: closing steps not done are asked first
  const so = page.locator('main .myclock .stillopen');
  const sot = await so.count() ? await so.innerText() : '';
  // anchor 18 (a11): the refund waits on the owner (nothing for the clerk to do); it is its own line, not "Still open"
  ok(/Still open: closing checklist \d+\/\d+\. Waiting on the owner: nothing for you to do\. Their answer shows under My questions\./.test(sot) && await so.locator('a[href="#/needowner"]').count() === 1 && await so.locator('a[href="#/checklists"]').count() === 1, 'after Clock out: "Still open" for the checklist and the refund waiting on the owner (' + sot + ')');
  ok(/Waiting on the owner: nothing for you to do/.test(await toasts()) && !/refund for the customer waiting/.test(await toasts()), 'the thank-you message says it too');
  ok(await page.evaluate(() => !SSShifts.clockedIn('Alex (sample)')), 'the clock-out went through (it never blocks)');
  await shot('clock3-stillopen');
  ok(!/Not on today's schedule/.test(await main()), 'after clocking out: no "Not on today\'s schedule" (before: ' + noShiftBefore + ')');
  const safeOut = await safe();
  ok(!/manager or owner is on the clock/.test(safeOut) && (!safeIn || /manager or owner is on the clock/.test(safeIn)), 'safety box: "No … manager or owner is on the clock" goes once you clocked out (in: ' + /manager or owner is on the clock/.test(safeIn) + ')'); // w28 wording
  await page.evaluate(() => { const S = SSApp.state(); S.handbook[S.site].awayLog.find(x => x.id === 'w17ref').undone = new Date().toISOString(); SSApp.save(true); });
  ok(await page.evaluate(() => !SSApp.refundWaiting('Alex (sample)')), 'an undone refund is not waiting');

  // ---------- 3. store tablet: no plain Clock out with an old clock-in ----------
  await page.evaluate(() => { const S = SSApp.state(); localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null; S.tier = 'owner'; SSApp.save(true); });
  await go('owner', '#/kiosk', 900);
  await page.locator('main .whotile', { hasText: 'Sam' }).first().tap(); await page.waitForTimeout(300);
  for (const pin of ['2222', '1111']) { if (await page.locator('main .head h1', { hasText: 'Hi, Sam' }).count()) break; // anchor 12: Hi is on top now
    for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap(); await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(700); }
  await page.waitForTimeout(500);
  const kc = page.locator('main .kioskcard').first();
  ok(/Hi, Sam/.test(await page.locator('main .head h1').innerText()), 'Sam is tapped in on the tablet');
  ok(await kc.locator('.stopask').count() === 1 && await kc.locator('button', { hasText: /^Clock out$/ }).count() === 0 && await kc.locator('button', { hasText: /meal break/ }).count() === 0, 'the old clock-in asks for the stop time; no plain Clock out, no break button');
  ok(await kc.locator('.kioskdone').count() === 1, 'Done is still there');
  await shot('clock3-tablet-stale');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
