// Dec 27 anchor 10 playtests (a08, a10, a11, a12): a smoother staff day.
//   1. A clock-in turned down for the phone's time, start sent: the card says "Start sent: 9:48 AM, waiting for the
//      owner's OK" (not "You are clocked out"), the opening Clock in step ticks as "time fix sent ✓", no punch is made
//   3. Closing Clock out with no clock-in: the typed stop time stays through a redraw, Cancel closes it, Send ticks it
//   4. Safety checks: Left for the owner says "↷ Left for the owner: …" and the row shows ↷
//   5. A rude-customer note counts as "1 thing that happened", listed under "Things that happened"; I need the owner
//      has "Rude or angry customer? ›"
//   6. Store tablet: a first-week clerk sees the first-week card after the PIN
//   7. Refund: no day-off lesson; "Send to the owner (needed today)" says "Sent to the owner at …", and Saved by you
//      today marks it "Sent to the owner ✓"
//   8. Refund: no box on the card is a live region (fixp12)
//  10. Store tablet: after the auto-lock, the same person's PIN goes back to their screen; someone else's doesn't
//  11. Count-out: no live over/short before Finish (security read)
//  12. Store tablet at closing: Sam's clock-in left open since yesterday shows, with "Tell the owner"
// Run: node tests/staffday-w21-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const T0 = new Date('2026-12-28T10:00:00'), REAL0 = Date.now();

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: OUT ? 2 : 1 });
  let skew = 0;
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    if (r.request().method() === 'HEAD') return r.fulfill({ status: 200, body: '', headers: { date: new Date(T0.getTime() + (Date.now() - REAL0) - skew * 60000).toUTCString() } });
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: T0 });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.tillMissedCounts && SSApp.upkeepDueLine && SSApp.quickJot && SSApp.learnThis, null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | '));
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  const resetTill = () => page.evaluate(() => { const S = SSApp.state(); S.till = S.till || {}; S.till.sites = S.till.sites || {}; S.till.trained = S.till.trained || {};
    S.till.sites[S.site] = { float: 150, cap: 300, allow: 5, seeded: true, sessions: [] }; Object.keys(localStorage).filter(k => k.startsWith('ss-till-')).forEach(k => localStorage.removeItem(k)); SSApp.save(true); });
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); const S = SSApp.state(); S.shifts.punches[S.site] = []; S.shifts.sched[S.site] = []; SSApp.save(true); });
  await resetTill();
  const step = re => page.locator('main .cl-steps label.checkrow').filter({ hasText: re }).first();

  // ---------- 1. clock-in turned down, start time sent ----------
  skew = 12;
  await page.evaluate(() => { SSApp.clockLive = true; const S = SSApp.state();
    SSApp.sync.flush = async () => { await new Promise(r => setTimeout(r, 300)); const L = S.shifts.punches[S.site]; const i = L.findIndex(p => !p.out); if (i >= 0) L.splice(i, 1); return 0; };
    SSApp.sync.onServer = () => true; });
  await go('staff', '#/clock', 2700);
  await page.locator('main .myclock button', { hasText: /^Clock in$/ }).click(); await page.waitForTimeout(1800);
  await page.locator('main .myclock .inrefsend').click(); await page.waitForTimeout(600);
  const top = await page.locator('main .myclock .myclock-top').innerText();
  ok(/Start time sent at 9:48 AM: the owner OKs it\. You're working/.test(top) && !/You are clocked out/.test(top), 'card: "Start time sent at 9:48 AM: the owner OKs it. You\'re working" (' + top.replace(/\n/g, ' ') + ')');
  ok(await page.locator('main .myclock .inrefused').count() === 0 && await page.locator('main .myclock button', { hasText: /^Clock in$/ }).count() === 0, 'w31: no NOT saved note and no Clock in once the start is sent');
  ok(await page.locator('main .myclock .stopsend button', { hasText: 'Done for today? Send my stop time' }).count() === 1, 'card: "Done for today? Send my stop time" is ready');
  ok(await page.evaluate(() => { const S = SSApp.state(); return !S.shifts.punches[S.site].length; }), 'no punch is made (the owner adds it)');
  await shot('w21-startsent');
  // the card's stop box keeps what is typed through a redraw, and Cancel closes it
  await page.locator('main .myclock .stopsend button').click(); await page.waitForTimeout(200);
  await page.locator('main .myclock .stopsend input[type=time]').fill('09:59');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
  ok(await page.locator('main .myclock .stopsend input[type=time]').inputValue() === '09:59', 'card stop box: the typed time stays after a redraw');
  await page.locator('main .myclock .stopsend button', { hasText: 'Cancel' }).click(); await page.waitForTimeout(400);
  ok(await page.locator('main .myclock .stopsend input').count() === 0, 'Cancel closes it');
  await go('staff', '#/checklists', 900);
  await page.locator('main .seg button[data-part="open"]').click(); await page.waitForTimeout(400);
  const cin = step(/clock in/i);
  ok(await cin.locator('input[type=checkbox]').isChecked() && /time fix sent ✓/.test(await cin.innerText()), 'opening list: Clock in ticked, "time fix sent ✓" (' + (await cin.innerText()).replace(/\n/g, ' ') + ')');
  await shot('w21-open-ticked');

  // ---------- 3. closing: the typed stop time stays until sent or cancelled ----------
  await page.clock.setSystemTime(new Date('2026-12-28T16:30:00'));
  await go('staff', '#/checklists', 900);
  await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
  await step(/clock out/i).locator('input[type=checkbox]').click(); await page.waitForTimeout(400);
  ok(await page.locator('main .cl-clockbox input[type=time]').count() === 1, 'Clock out with no clock-in: "What time did you stop?"');
  await page.locator('main .cl-clockbox input[type=time]').fill('16:00');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
  await page.evaluate(() => { SSApp.keepTyped = true; SSApp.route(); }); await page.waitForTimeout(400);
  const kept = await page.locator('main .cl-clockbox input[type=time]').count() ? await page.locator('main .cl-clockbox input[type=time]').inputValue() : '';
  ok(kept === '16:00', 'after two redraws the field and its 4:00 PM are still there (' + kept + ')');
  await page.locator('main .cl-clockbox button', { hasText: 'Cancel' }).click(); await page.waitForTimeout(300);
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
  ok(await page.locator('main .cl-clockbox').count() === 0, 'Cancel closes it, and it stays closed');
  await step(/clock out/i).locator('input[type=checkbox]').click(); await page.waitForTimeout(400);
  await page.locator('main .cl-clockbox input[type=time]').fill('16:00');
  await page.locator('main .cl-clockbox button', { hasText: 'Send my stop time' }).click(); await page.waitForTimeout(600);
  const cout = step(/clock out/i);
  ok(await cout.locator('input[type=checkbox]').isChecked() && /time fix sent ✓/.test(await cout.innerText()), 'sent: Clock out ticked, "time fix sent ✓"');
  ok(await page.evaluate(() => SSApp.knowMine().some(a => /I stopped at 4:00 PM/.test(a.q))), 'the stop time went to the owner');
  await go('staff', '#/clock', 900);
  const top2 = await page.locator('main .myclock .myclock-top').innerText();
  ok(/Shift sent to the owner\. See you next time/.test(top2) && await page.locator('main .myclock .stopsend').count() === 0, 'card: "Shift sent to the owner. See you next time" (' + top2.replace(/\n/g, ' ') + ')');
  skew = 0;
  await page.evaluate(() => { SSApp.clockLive = false; const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });

  // ---------- 4. safety checks: Left for the owner ----------
  await page.evaluate(() => { const S = SSApp.state(); S.upkeep = S.upkeep || {}; S.upkeep[S.site] = { done: {}, hist: {}, every: {}, off: {}, left: {} }; SSApp.save(true); });
  await go('staff', '#/checklists', 900);
  await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
  const leftBtn = page.locator('main .up-safety button', { hasText: 'Leave for the owner' }).first();
  if (await leftBtn.count()) {
    const lab = (await leftBtn.getAttribute('aria-label')).replace(/^Leave for the owner: /, '');
    await clearToasts(); await leftBtn.click(); await page.waitForTimeout(400);
    ok(new RegExp('↷ Left for the owner: ' + lab.replace(/[()]/g, '.')).test(await toasts()), '"↷ Left for the owner: ' + lab + '" (' + await toasts() + ')');
    ok(new RegExp('↷ ' + lab.replace(/[()]/g, '.') + ' · left for the owner by').test(await page.locator('main .up-safety').innerText()), 'and the row says ↷ … left for the owner by');
  } else ok(false, 'a safety check with Left for the owner on the closing list');

  // ---------- 5. a rude-customer note is something that happened ----------
  await go('staff', '#/away/rudeme', 900);
  const nt = page.locator('main .away input[maxlength="300"]').first();
  await nt.fill('A man yelled about a missing book, then left.');
  await page.locator('main .away button', { hasText: 'Send to the owner and managers' }).first().click(); await page.waitForTimeout(400);
  const lbl = await page.evaluate(() => { const a = [...document.querySelectorAll('a,button')].find(x => /Saved by you today/.test(x.textContent)); return a ? a.textContent : ''; });
  await go('staff', '#/home', 900);
  const lblHome = await page.evaluate(() => { const a = [...document.querySelectorAll('main a, main button')].find(x => /Saved by you today/.test(x.textContent)); return a ? a.textContent : ''; });
  ok(/1 thing that happened/.test(lblHome) && !/decision/.test(lblHome), 'Today: "' + lblHome + '"' + (lbl ? '' : ''));
  await go('staff', '#/jot/mine', 900);
  const mine = await main();
  ok(/Things that happened \(1\)/.test(mine) && !/Decisions you wrote down/.test(mine), 'Saved by you today lists it under "Things that happened"');
  await go('staff', '#/needowner', 900);
  ok(await page.locator('main .rudelink a[href="#/away/rudeme"]', { hasText: 'Rude or angry customer?' }).count() === 1, 'I need the owner: "Rude or angry customer? What to do now ›"');

  // ---------- 7 + 8. refund: no day-off lesson, a sign it was sent, one live line ----------
  await go('staff', '#/away/refund', 1000);
  ok(!/Your day off/.test(await main()), 'refund screen: no "Your day off" lesson');
  ok(await page.locator('main .card.away[role]').count() === 0 && await page.locator('main .retout[role]').count() === 0 && await page.locator('main .retpin[role]').count() === 0, 'no box on the card is a live region (fixp12: the rule line is read through SSApp.srSay)');
  await page.locator('main .away input[type=number]').first().fill('48');
  await page.evaluate(() => document.querySelectorAll('main .away-ans .seg[role=group]').forEach(g => { if (!g.querySelector('[aria-pressed=true]')) g.querySelector('button').click(); })); // w31: a refund's Check waits for the questions
  await page.locator('main .away button', { hasText: 'Check my limit' }).click(); await page.waitForTimeout(500);
  await page.locator('main .away input[type=tel]').fill('608-555-0101');
  await clearToasts(); await page.locator('main .away button', { hasText: 'Send to the owner (needed today)' }).click(); await page.waitForTimeout(500);
  // fixp12 (p21): the number isn't repeated on screen (it is kept privately for the owner)
  ok(/Sent to the owner at 4:3\d PM, with the customer's phone\./.test(await toasts()), '"Sent to the owner at 4:3x PM, with the customer\'s phone." (' + await toasts() + ')');
  await go('staff', '#/jot/mine', 900);
  ok(await page.locator('main .decsent', { hasText: 'Sent to the owner ✓' }).count() === 1, 'Saved by you today: the decision says "Sent to the owner ✓"');
  await shot('w21-saved');

  // ---------- 11. count-out: the live over/short line ----------
  await resetTill();
  await page.evaluate(() => { const S = SSApp.state(); S.till.trained['Alex (sample)'] = true; SSApp.save(true); });
  await go('manager', '#/till', 1000);
  await page.evaluate(() => document.querySelectorAll('main details.tillinfold').forEach(d => { d.open = true; })); // fixw33: folded at closing
  const fin = page.locator('main form').filter({ has: page.locator('button', { hasText: 'Start my drawer' }) });
  await fin.locator('input[name=b20]').fill('7'); await fin.locator('input[name=b10]').fill('1'); await fin.locator('button[type=submit]').click(); await page.waitForTimeout(500);
  const outF = page.locator('main form').filter({ has: page.locator('button', { hasText: 'Finish my drawer' }) });
  ok(await outF.locator('.outlive').count() === 1 && (await outF.locator('.outlive').innerText()) === '', 'count-out: the line waits for cash sales and a count');
  await page.locator('main input[name=sales]').fill('86.50');
  await outF.locator('input[name=b20]').fill('10'); await outF.locator('input[name=b10]').fill('2'); await outF.locator('input[name=b5]').fill('3'); await outF.locator('input[name=b1]').fill('3'); await outF.locator('input[name=c25]').fill('2');
  const live = await outF.locator('.outlive').innerText();
  ok(live === '', 'count-out: no live over/short before Finish (security read) "' + live + '"');
  await shot('w21-countout');
  await resetTill();

  // ---------- 6, 10, 12. the store tablet ----------
  await page.evaluate(() => { const S = SSApp.state(), T = S.shifts.team[S.site], sam = T.find(p => p.n === 'Sam (sample)'), alex = T.find(p => p.n === 'Alex (sample)');
    S.shifts.punches[S.site] = [{ id: 'w21sam', pid: sam.id, who: sam.n, in: new Date('2026-12-27T12:02:00').toISOString(), out: null, brk: 0, via: 'tablet' },
      { id: 'w21alex', pid: alex.id, who: alex.n, in: new Date('2026-12-28T12:00:00').toISOString(), out: null, brk: 0, via: 'tablet' }];
    localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null; S.tier = 'owner'; SSApp.save(true); });
  const tapIn = async (tile, pin) => { await page.locator('main .whotile', { hasText: tile }).first().tap(); await page.waitForTimeout(300);
    for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap();
    await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(1000); };
  await go('owner', '#/kiosk', 900);
  await tapIn('Alex', '1111');
  const kc = page.locator('main .kioskcard').first();
  const st = await kc.locator('.stillon').count() ? await kc.locator('.stillon').innerText() : '';
  // anchor 18 (a10, a12): front desk sees no name or time; the app tells the owner once by itself
  ok(/^Someone's clock-in from an earlier day is still open\. The owner has been told\. Not yours: nothing to do\.$/.test(st.trim()) && !/Sam/.test(st), 'tablet at closing: Sam\'s clock-in from yesterday shows with no name (' + st.replace(/\n/g, ' ') + ')');
  const q12 = await page.evaluate(() => SSApp.knowAsksAbout(a => /Sam's clock-in from/.test(a.q || '')).map(a => a.q));
  ok(q12.length === 1 && /^TIME FIX: Sam's clock-in from Sun Dec 27, 12:02 PM is still open\. Seen by Alex \(told by the app\)\. Please add their end time\.$/.test(q12[0]), 'the owner is told once, by itself (' + q12.join(' | ') + ')');
  await go('owner', '#/checklists', 900);
  ok(/Someone's clock-in from an earlier day is still open\. The owner has been told\./.test(await main()) && await page.evaluate(() => SSApp.knowAsksAbout(a => /Sam's clock-in from/.test(a.q || '')).length) === 1, 'the tablet\'s closing checklist shows it too, and the owner is not told twice');
  // first week: the card shows after the PIN (Alex has not done the courses)
  await go('owner', '#/kiosk', 900);
  const fwShown = await page.locator('main .firstweek').count();
  const fwHome = await page.evaluate(() => !!(window.SSRamp && SSRamp.firstWeek()));
  ok(fwShown === (fwHome ? 1 : 0) && fwHome, 'tablet "Hi, Alex": the first-week card is there, as on ← Home (' + fwShown + ')');
  await shot('w21-tablet');
  // auto-lock on Checklists, then the PIN goes back there
  await go('owner', '#/checklists', 900);
  await page.evaluate(() => { SSApp.state().kioskWho.at = Date.now() - 3 * 3600e3; SSApp.save(true); });
  await page.waitForTimeout(6000);
  ok(await page.evaluate(() => location.hash) === '#/kiosk', 'auto-lock goes to Who\'s working?');
  await tapIn('Alex', '1111');
  ok(await page.evaluate(() => location.hash) === '#/checklists', 'Alex\'s PIN goes back to Checklists');
  await page.evaluate(() => { SSApp.state().kioskWho.at = Date.now() - 3 * 3600e3; SSApp.save(true); });
  await page.waitForTimeout(6000);
  await tapIn('Sam', '2222');
  const who2 = await page.evaluate(() => (SSApp.whoNow() || {}).n || '');
  ok(await page.evaluate(() => location.hash) === '#/kiosk' && /Sam/.test(who2), 'someone else\'s PIN stays on their own Hi card (' + who2 + ')');
  await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); SSApp.state().kioskWho = null; SSApp.save(true); });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
