// Dec 27 anchor 7 playtests (a08, a10, a11, a12): staff screens that don't stress people.
//   1. Closing "Clock out" never ticks with no time on record: still clocked in on a PIN device, a link to clock out;
//      not clocked in all day, "Send my times"; a time fix waiting, "What time did you stop?" joins it, then it ticks
//   2. After a refused clock-in: the NOT saved words point to the clock card, and the checklist says once
//      "Your time fix is with the owner" instead of "not being paid"
//   3. "Drawer still open. Count it out now" only after clocking out, in the closing part of the day or after the shift
//   4. Store tablet: leaving store mode takes an owner's or manager's PIN
//   5. Store tablet, nobody tapped in: a start fix asks Who are you? and is kept as sent without a PIN;
//      a join that would cut words starts a new ask
//   6. I need the owner tile: "1 question and 1 time fix sent, waiting for the owner"
//   7. Refund in cash, not cash-trained: no "You can do this" next to "Get a manager to hand over the cash"
//   8. Safety checks: "left for the owner" shows ↷ and is counted apart; "N more" counts down; Walk the exit routes has Done
//   9. "a customer was rude to me what do i do if he comes back" finds the rude-customer starter
// Run: node tests/staff-w18-test.js [screenshot folder]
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
  await page.clock.install({ time: new Date('2026-12-28T10:00:00') }); // a Monday morning
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.upkeepDueLine && window.SSJune, null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 800); };
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | '));
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  const me = await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); const S = SSApp.state(); S.shifts.punches[S.site] = []; S.tier = 'staff'; SSApp.save(true); return SSShifts.meName(); });
  ok(!!me, 'the demo staff person: ' + me);

  // ---------- 3. morning: drawer counted in, clock-in not saved: no "Count it out now" ----------
  await go('staff', '#/till', 1200);
  const drawer = await page.evaluate(n => { if (!SSApp.drawerOn || !SSApp.drawerOn() || !SSApp.state().till) return false; const S = SSApp.state(), T = S.till.sites[S.site];
    T.sessions = [{ id: 'w18d', who: n, inAt: new Date().toISOString(), float: 100 }]; SSApp.save(true); return !!SSApp.tillStillOpen(n); }, me);
  if (drawer) {
    await go('staff', '#/home', 900);
    ok(await page.locator('main .myclock').count() === 1 && await page.locator('main .myclock .tillstillopen').count() === 0, 'morning, counted in, not clocked in: no "Drawer still open. Count it out now"');
  } else ok(true, 'drawer off in the demo: morning check skipped');

  // ---------- 2. a refused clock-in ----------
  await page.clock.setSystemTime(new Date('2026-12-28T16:30:00')); // closing part of the day
  await page.evaluate(() => { SSApp.clockLive = true; const S = SSApp.state();
    SSApp.sync.flush = async () => { await new Promise(r => setTimeout(r, 400)); const L = S.shifts.punches[S.site]; const i = L.findIndex(p => !p.out); if (i >= 0) L.splice(i, 1); return 0; };
    SSApp.sync.onServer = () => true; Object.keys(sessionStorage).forEach(k => /^ss-clockasked/.test(k) && sessionStorage.removeItem(k)); });
  await go('staff', '#/clock', 900); await page.waitForTimeout(2600); await clearToasts();
  await page.locator('main .myclock button', { hasText: /^Clock in$/ }).click(); await page.waitForTimeout(1200);
  const t2 = await toasts();
  ok(await page.locator('main .myclock .inrefused').count() === 1 && /NOT saved\. The red note on the clock card says why/.test(t2) && !/Set its date and time/.test(t2), 'refused: the red note is on the card; the message points to it (' + t2 + ')');
  if (drawer) ok(await page.locator('main .myclock .tillstillopen').count() === 1, 'closing part of the day: "Drawer still open" shows again');
  ok(await page.evaluate(() => { const S = SSApp.state(); return !S.shifts.punches[S.site].length; }), 'no clock-in kept');

  // ---------- 1a. closing "Clock out" with no clock-in today and no fix ----------
  await go('staff', '#/checklists', 900);
  await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(300);
  const outRow = () => page.locator('main .cl-steps .checkrow', { hasText: /^Clock out/ });
  const outTicked = () => page.evaluate(() => { const S = SSApp.state(), d = S.shifts.checks[S.site + ':2026-12-28'] || {}; return Object.values(d).some(t => t && /clock out/i.test(t.t || '')); });
  await outRow().locator('input[type=checkbox]').click(); await page.waitForTimeout(400);
  let cb = page.locator('main .cl-clockbox');
  ok(!await outTicked() && await cb.count() === 1 && /nothing to clock out/.test(await cb.innerText()) && await cb.locator('button', { hasText: 'Send my times to the owner' }).count() === 1, 'not clocked in today: not ticked, "Send my times to the owner"');
  await shot('staff-w18-clockout-none');

  // ---------- 2b. a time fix is sent: one calm line on the checklist ----------
  await page.evaluate(() => SSApp.ownerAsk('TIME FIX: The app did not save my clock-in on Mon, Dec 28 (it showed 4:30 PM). I started at 9:55 AM. Please fix my start time.'));
  await go('staff', '#/checklists', 900); await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(300); await clearToasts();
  await page.locator('main .cl-steps .checkrow', { hasText: 'Reshelve' }).locator('input[type=checkbox]').click(); await page.waitForTimeout(400);
  const t2b = await toasts();
  ok(/Your time fix is with the owner/.test(t2b) && !/not being paid/.test(t2b), 'a step tick says "Your time fix is with the owner", not "not being paid" (' + t2b + ')');
  await clearToasts();
  await page.locator('main .cl-steps .checkrow', { hasText: 'Tidy' }).locator('input[type=checkbox]').click(); await page.waitForTimeout(400);
  ok(!/not being paid|time fix is with/.test(await toasts()), 'the next tick says nothing more');

  // ---------- 1b. "What time did you stop?" joins the fix, then the step ticks ----------
  await outRow().locator('input[type=checkbox]').click(); await page.waitForTimeout(400);
  cb = page.locator('main .cl-clockbox');
  ok(!await outTicked() && await cb.locator('input[type=time]').count() === 1 && /What time did you stop\?/.test(await cb.innerText()), 'a fix waiting: not ticked yet, "What time did you stop?"');
  await cb.locator('input[type=time]').fill('16:15');
  await cb.locator('button', { hasText: 'Send my stop time' }).click(); await page.waitForTimeout(600);
  const fx = await page.evaluate(() => SSApp.knowMine().filter(a => !a.done && /^TIME FIX:/.test(a.q) && /Mon, Dec 28/.test(a.q)).map(a => a.q));
  ok(fx.length === 1 && /I stopped at 4:15 PM/.test(fx[0]) && /Earlier I wrote: .*I started at 9:55 AM/.test(fx[0]), 'the stop time joins the start fix: one ask with both (' + JSON.stringify(fx) + ')');
  ok(await outTicked(), 'then "Clock out" is ticked');

  // ---------- 1c. still clocked in on a PIN device: a link to clock out ----------
  const sam = await page.evaluate(() => { const S = SSApp.state(), T = S.shifts.team[S.site], p = T.find(x => x.n === 'Sam (sample)');
    S.shifts.punches[S.site].push({ id: 'w18sam', pid: p.id, who: p.n, in: new Date(Date.now() - 3 * 36e5).toISOString(), out: null, brk: 0, via: 'tablet' });
    const d = S.shifts.checks[S.site + ':2026-12-28']; Object.keys(d).forEach(k => { if (d[k] && /clock out/i.test(d[k].t || '')) delete d[k]; });
    localStorage.setItem('shop-steady-shared', '1'); S.kioskWho = { id: p.id, n: p.n, at: Date.now(), since: Date.now() }; SSApp.save(true); return p.n; });
  await go('staff', '#/checklists', 900); await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(300);
  await outRow().locator('input[type=checkbox]').click(); await page.waitForTimeout(400);
  cb = page.locator('main .cl-clockbox');
  ok(!await outTicked() && await cb.locator('a[href="#/clock"], button.cl-outnow', { hasText: 'Clock out now' }).count() === 1, sam + ' still clocked in on a PIN device: not ticked, with "Clock out now (PIN) ›"');
  await shot('staff-w18-clockout-link');

  // ---------- 5. store tablet, nobody tapped in: Who are you? on a start fix ----------
  await page.evaluate(() => { const S = SSApp.state(); localStorage.removeItem('shop-steady-shared'); localStorage.setItem('shop-steady-kiosk', S.site); S.kioskWho = null; SSApp.save(true);
    try { localStorage.removeItem('ss-needowner-draft:' + SSApp.me()); } catch (e) {} });
  await go('staff', '#/needowner', 900);
  await page.locator('main textarea').fill('');
  await page.locator('main .startfixlink').click(); await page.waitForTimeout(200);
  const whoRow = page.locator('main .whofix');
  ok(await whoRow.isVisible() && /The owner sees this was sent from the store tablet without a PIN\./.test(await whoRow.innerText()), 'start fix on the tablet: Who are you? with the no-PIN line');
  const names = await whoRow.locator('option').allInnerTexts();
  ok(names.length > 2, 'it lists the team (' + names.slice(1).join(', ') + ')');
  await page.locator('main .startfix input').fill('09:00');
  await page.locator('main button', { hasText: 'Send to the owner' }).click(); await page.waitForTimeout(300);
  ok(/Pick your name first/.test(await page.locator('main .sendfail').innerText()), 'no name picked: not sent');
  await whoRow.locator('select').selectOption({ index: 1 }); const picked = names[1];
  await page.locator('main button', { hasText: 'Send to the owner' }).click(); await page.waitForTimeout(500);
  const sent = await page.evaluate(n => SSApp.knowAsksAbout(a => !a.done && a.q.indexOf('This is ' + n + '. I forgot to clock in') >= 0).map(a => ({ q: a.q, noPin: a.noPin, tablet: a.tablet })), picked);
  ok(sent.length === 1 && sent[0].noPin === true && sent[0].tablet === true, 'sent with the name, marked sent from the tablet without a PIN (' + JSON.stringify(sent) + ')');
  await shot('staff-w18-tablet-who');
  await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); });

  // a join that would cut words starts its own ask
  const cut = await page.evaluate(() => { const day = 'Wed, Dec 30', long = 'x'.repeat(900);
    SSApp.knowAsk('TIME FIX: I forgot to clock in on ' + day + '. I started at 9:00 AM. ' + long + ' Please fix my start time.');
    SSApp.knowAsk('TIME FIX: I did not clock out on ' + day + '. I stopped at 5:00 PM. ' + 'y'.repeat(400) + ' Please add my end time.');
    const L = SSApp.knowMine().filter(a => !a.done && a.q.indexOf(day) >= 0); return { n: L.length, whole: L.every(a => /Please (fix my start|add my end) time\.$/.test(a.q)) }; });
  ok(cut.n === 2 && cut.whole, 'words that would not fit whole: a new ask, nothing cut (' + JSON.stringify(cut) + ')');

  // ---------- 4. leaving store mode takes a PIN (only drawn when signed in to a real store) ----------
  const src = fs.readFileSync(path.join(ROOT, 'app/shifts.js'), 'utf8');
  ok(/'Sign out and leave store mode \(owner or manager PIN\)'/.test(src) && /leavepin[\s\S]{0,700}findByPin[\s\S]{0,300}MGR\.includes\([\s\S]{0,400}signOutHere/.test(src) && !/'Sign out and leave store mode'\)/.test(src), 'store mode: Sign out asks an owner or manager PIN before signing out');

  // ---------- 6. the I need the owner tile ----------
  await page.evaluate(() => SSApp.ownerAsk('Where are the gift bags?'));
  await go('staff', '#/home', 800);
  const want = await page.evaluate(() => { const L = SSApp.knowMine().filter(a => !a.done), f = L.filter(a => /^(TODAY: )?TIME FIX:/.test(a.q)).length, q = L.length - f, pl = (n, a, b) => n + ' ' + (n === 1 ? a : b);
    return [q ? pl(q, 'question', 'questions') : '', f ? pl(f, 'time fix', 'time fixes') : ''].filter(Boolean).join(' and ') + ' sent, waiting for the owner'; });
  const tile = await page.locator('main a.tile[href="#/needowner"]').first().innerText();
  ok(tile.includes(want) && /time fix/.test(want) && !/questions? waiting/.test(tile), 'tile: "' + want + '"');

  // ---------- 7. refund in cash, not cash-trained ----------
  if (drawer) {
    await page.evaluate(() => { const S = SSApp.state(); S.till.trained = {}; S.till.sites[S.site].sessions = []; const hb = (S.handbook[S.site] = S.handbook[S.site] || {});
      hb.away = Object.assign({}, hb.away, { on: false, lim: Object.assign({}, (hb.away || {}).lim, { refund: 25 }) }); SSApp.save(true); });
    await go('staff', '#/away/refund', 900);
    for (const [g, v] of [['Did they buy it here?', 'Yes'], ['How is it?', 'Like new or unopened'], ['When did they buy it?', 'In the last 30 days'], ['Proof they bought it here?', 'Receipt, or I found it under their name'], ['How did they pay?', 'Cash']]) {
      await page.locator('main [aria-label="' + g + '"] button', { hasText: v }).first().click(); await page.waitForTimeout(150); }
    const pin = await page.locator('main .retpin').innerText(), why = await page.locator('main .retwhy').innerText().catch(() => '');
    ok(/Get .+ to hand over the cash/.test(pin) && !/You can do this/.test(pin) && await page.locator('main .cashfetch').count() === 1, 'not trained: the answer says who hands over the cash, no "You can do this" (' + pin.replace(/\s+/g, ' ') + ')');
    ok(!/hand over the cash/.test(why), 'the Why? part does not say it a second time');
    await page.evaluate(() => { const S = SSApp.state(); S.till.trained[SSApp.me()] = new Date().toISOString(); S.till.sites[S.site].sessions = [{ id: 'w18e', who: SSApp.me(), inAt: new Date().toISOString(), float: 100 }]; SSApp.save(true); });
    await go('staff', '#/away/refund', 900);
    ok(/You can do this/.test(await page.locator('main .retpin').innerText()) && !/hand over the cash/.test(await page.locator('main .retpin').innerText()), 'trained, drawer counted in: "You can do this", no fetch line');
    await shot('staff-w18-refund');
  } else ok(true, 'drawer off in the demo: refund cash check skipped');

  // ---------- 8. safety checks: left for the owner ----------
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; S.kioskWho = null;
    S.upkeep = S.upkeep || {}; S.upkeep[S.site] = { done: {}, hist: {}, every: {}, off: {}, left: {} }; SSApp.save(true); });
  await go('staff', '#/checklists', 900); await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(300);
  const box = page.locator('main .up-notyours');
  if (await box.count()) {
    await box.locator('summary').click(); await page.waitForTimeout(150);
    const more = async () => +((await box.locator('summary').innerText()).match(/^(\d+) more/) || [])[1];
    const m0 = await more();
    await box.locator('button:text-is("Leave for the owner")').first().click(); await page.waitForTimeout(200);
    ok(m0 > 1 && await more() === m0 - 1, '"N more for the shift lead" counts down (' + m0 + ' → ' + await more() + ')');
    for (let i = 0; i < 30; i++) { const bt = box.locator('button:text-is("Leave for the owner")').first(); if (!await bt.count()) break; await bt.click(); await page.waitForTimeout(60); }
    const sm = await box.locator('summary').innerText(), rows = await box.locator('li.up-marked').allInnerTexts();
    ok(/left for the owner ↷/.test(sm) && !/marked ✓/.test(sm) && !/done ✓/.test(sm), 'all left: counted as left for the owner, not ✓ (' + sm + ')');
    ok(rows.length > 0 && rows.every(r => /^↷ /.test(r)), 'each left row shows ↷ (' + rows[0] + ')');
    const safe = page.locator('main .up-safety');
    if (await safe.count()) {
      const left = await safe.locator('.up-left').allInnerTexts();
      ok(left.every(t => /^↷ .* · left for the owner by /.test(t)), 'the safety box shows left jobs with ↷ (' + left.length + ')');
      const exitsDone = safe.locator('button[aria-label="Done: Walk the exit routes"]');
      if (await exitsDone.count()) {
        ok(await safe.locator('button[aria-label="Leave for the owner: Walk the exit routes"]').count() === 1, 'Walk the exit routes: Done and Left for the owner in the box');
        await exitsDone.click(); await page.waitForTimeout(300);
        ok(/✓ Walk the exit routes · done by/.test(await page.locator('main .up-safety').innerText()), 'Done marks it ✓ in place');
      } else ok(true, 'exit routes not due tonight: skipped');
    } else ok(true, 'no safety box tonight: skipped');
    await shot('staff-w18-safety');
  } else ok(true, 'no lead jobs tonight: skipped');

  // ---------- 9. a rude customer ----------
  const a9 = await page.evaluate(async () => (await SSJune.answer('a customer was rude to me what do i do if he comes back')).t || '');
  ok(/A customer is rude or yelling at me/.test(a9) && /Walk away to the back/.test(a9) && /call 911/.test(a9) && !/owner hasn't written their own rule/.test(a9), 'Ask the app finds the rude-customer starter (' + a9.slice(0, 60) + ')');
  ok(/refund or return/.test(await page.evaluate(async () => (await SSJune.answer('I want my money back')).t || '')), '"money back" still finds refunds');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
