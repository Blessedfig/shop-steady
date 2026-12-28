// Dec 27 anchor 8 playtests (a08, a10, a12): closing and the clock.
//   1. Count-out right after a count-in folds under "End of shift: count out ›" (opens near the shift's end or at 2 PM)
//   2. Bill and coin boxes take whole numbers: "212.40" dimes says "Whole coins only", the total leaves it out, Finish stops
//   3. A clock-in turned down for the device's time: "off by about N minutes", one tap sends the start time (fixed by N)
//      to a manager or the owner; no "Clock in now" after it (drawer screen, I need the owner)
//   4. Closing count: "Drawer started with $150.00", "Cash sales for the whole day ($)"; what is typed in the count-out
//      stays through every redraw (a redraw with a box in focus, a background sync, leaving and coming back, a reload,
//      a tablet-wide page)
//   5. Closing list: the lead jobs list stays open after each "Left for the owner"; "Nobody above you" is said once
//   6. Still on the clock: Sam shows under the Clock out step, on the phone clock card once (not twice), and on the
//      store tablet card; "Sam left: tell the owner when" sends about when; nobody clocks Sam out
//   7. Store tablet: Clock out locks at once, "Clocked out at 4:30 PM. Locked.", no Undo left
// Run: node tests/close2-w19-test.js [screenshot folder]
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
  let skew = 0; // minutes the web server's clock is behind the page's clock (its Date header)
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
  await page.clock.install({ time: T0 }); // a Monday morning
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSShifts.endToday && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.tillMissedCounts && SSApp.upkeepDueLine, null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | '));
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  const resetTill = () => page.evaluate(() => { const S = SSApp.state(); S.till = S.till || {}; S.till.sites = S.till.sites || {}; S.till.trained = S.till.trained || {};
    S.till.sites[S.site] = { float: 150, cap: 300, allow: 5, seeded: true, sessions: [] }; Object.keys(localStorage).filter(k => k.startsWith('ss-till-')).forEach(k => localStorage.removeItem(k)); SSApp.save(true); });
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); const S = SSApp.state(); S.shifts.punches[S.site] = []; S.shifts.sched[S.site] = []; SSApp.save(true); });
  await resetTill();
  const countIn = async () => { const f = page.locator('main form').filter({ has: page.locator('button', { hasText: 'Start my drawer' }) });
    await f.locator('input[name=b20]').fill('7'); await f.locator('input[name=b10]').fill('1'); await f.locator('button[type=submit]').click(); await page.waitForTimeout(500); };

  // ---------- 1. the count-out folds right after a morning count-in ----------
  await go('manager', '#/till', 1000);
  await clearToasts(); await countIn();
  ok(/Drawer started\. It matches\./.test(await toasts()), 'morning count-in: "Drawer started. It matches."');
  const fold = page.locator('main details.tillout-fold');
  ok(await fold.count() === 1 && !(await fold.evaluate(d => d.open)) && /End of shift: count out ›/.test(await fold.locator(':scope > summary').innerText()), 'the count-out is folded under "End of shift: count out ›"');
  await shot('close2-fold');
  const who = await page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions[0].who; });
  await page.evaluate(n => { const S = SSApp.state(); S.shifts.sched[S.site].push({ id: 'w19s', date: '2026-12-28', who: n, start: '06:00', end: '10:45' }); SSApp.save(true); SSApp.route(); }, who);
  await page.waitForTimeout(500);
  ok(await fold.count() === 0 && await page.locator('main input[name=sales]').isVisible(), 'with the shift ending at 10:45 the count-out is open (' + who + ')');

  // ---------- 2. whole bills and coins ----------
  const out = page.locator('main form').filter({ has: page.locator('button', { hasText: 'Finish my drawer' }) });
  await page.locator('main input[name=sales]').fill('100');
  await out.locator('input[name=b20]').fill('10');
  await out.locator('input[name=c10]').fill('212.40');
  ok(/Whole coins only/.test(await out.locator('.rowsum[data-k="c10"]').innerText()) && /Total: \$200\.00/.test(await out.innerText()), 'dimes 212.40: "Whole coins only", and the total leaves it out');
  ok(await out.locator('input[name=c10]').getAttribute('inputmode') === 'numeric' && await out.locator('input[name=c10]').getAttribute('step') === '1', 'coin boxes: numeric keyboard, step 1');
  await clearToasts(); await out.locator('button[type=submit]').click(); await page.waitForTimeout(400);
  const vm = await out.locator('input[name=c10]').evaluate(i => i.validationMessage);
  ok(/Whole coins only: type how many/.test(vm) && await page.evaluate(() => { const S = SSApp.state(); return !S.till.sites[S.site].sessions[0].closeAt; }), 'Finish stops: "Whole coins only: type how many, like 212" (' + vm + ')');
  await out.locator('input[name=c10]').fill('212');
  ok(/= \$21\.20/.test(await out.locator('.rowsum[data-k="c10"]').innerText()), 'a whole count shows its dollars again');
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.sched[S.site] = []; SSApp.save(true); });
  await resetTill();

  // ---------- 3. clock-in turned down for the device's time ----------
  skew = 12;
  await page.evaluate(() => { SSApp.clockLive = true; const S = SSApp.state();
    SSApp.sync.flush = async () => { await new Promise(r => setTimeout(r, 300)); const L = S.shifts.punches[S.site]; const i = L.findIndex(p => !p.out); if (i >= 0) L.splice(i, 1); return 0; };
    SSApp.sync.onServer = () => true; });
  await go('staff', '#/clock', 2700);
  await page.locator('main .myclock button', { hasText: /^Clock in$/ }).click(); await page.waitForTimeout(1800);
  const red = page.locator('main .myclock .inrefused');
  const rt = await red.count() ? await red.innerText() : '';
  ok(/NOT saved/.test(rt) && /Your phone's time looks off by about 12 minutes/.test(rt), 'turned down: "Your phone\'s time looks off by about 12 minutes" (' + rt.replace(/\n/g, ' ') + ')');
  ok(/Send my start time \(9:48 AM\) to a manager or the owner/.test(rt) && /A manager or the owner adds it to your hours/.test(rt) && !/Clock in again|tap Clock in/.test(rt), 'one way out: send the start time (9:48 AM, fixed by 12 minutes), and who adds it');
  await shot('close2-refused');
  await red.locator('.inrefsend').click(); await page.waitForTimeout(500);
  const q3 = await page.evaluate(() => SSApp.knowMine().map(a => a.q).find(q => /did not save my clock-in/.test(q)) || '');
  ok(/^TIME FIX: The app did not save my clock-in on Mon, Dec 28 \(the phone showed 10:0\d AM, about 12 minutes ahead\)\. I started at 9:48 AM\. Please add my start time\.$/.test(q3), 'it sends the fixed start time (' + q3 + ')');
  ok(/Start time sent at 9:48 AM: the owner OKs it\. You're working/.test(await page.locator('main .myclock').innerText()) && await page.locator('main .myclock .inrefused').count() === 0, 'then: one calm "Start time sent at 9:48 AM…" line (w31)');
  await page.evaluate(() => { const S = SSApp.state(); S.till.trained['Alex (sample)'] = true; SSApp.save(true); });
  await go('staff', '#/till', 1000);
  // w32 (a12): the start time is sent, so the drawer says it is with the owner (not "Clock in first" or "not saved")
  ok(await page.locator('main .clockhere').count() === 0 && /Your start time \(9:48 AM\) is with the owner\. Your hours are safe\./.test(await main()) && !/Clock in first/.test(await main()), 'drawer screen: no "Clock in now" after the refusal; "Your start time (9:48 AM) is with the owner"');
  await page.evaluate(() => { try { localStorage.removeItem('ss-needowner-draft:' + SSApp.me()); } catch (e) {} });
  await go('staff', '#/needowner', 900);
  await page.locator('main textarea').fill('');
  await page.locator('main .startfixlink').click(); await page.waitForTimeout(200);
  await page.locator('main .startfix input').fill('09:45');
  await clearToasts(); await page.locator('main button', { hasText: 'Send to the owner' }).click(); await page.waitForTimeout(500);
  ok(!(await page.locator('.toast button', { hasText: 'Clock in now' }).count()) && /A manager or the owner adds your start time/.test(await toasts()), 'I need the owner: no "Clock in now" after the refusal (' + (await toasts()).slice(0, 120) + ')');
  skew = 0;
  await page.evaluate(() => { SSApp.clockLive = false; const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });

  // ---------- 4. closing count, and typed numbers through every redraw ----------
  await page.clock.setSystemTime(new Date('2026-12-28T16:30:00'));
  await resetTill();
  await go('manager', '#/till', 1000);
  // Dec 27 anchor 11 (a10): one button, straight to the full count from the float
  await clearToasts(); await page.locator('main button.closeallbtn').click(); await page.waitForTimeout(600);
  ok(await page.evaluate(() => { const S = SSApp.state(), x = S.till.sites[S.site].sessions.slice(-1)[0]; return !!x && x.closingIn === true && x.noCountIn === true && x.inTotal === 150 && !x.closeAt; }) && !/It matches/.test(await toasts()), 'closing, nobody counted in: one tap starts a closing count from the $150.00 float');
  ok(await page.locator('main details.tillout-fold').count() === 0 && /Cash sales for the whole day \(\$\)/.test(await main()), 'count-out open at once, "Cash sales for the whole day ($)"');
  const outF = () => page.locator('main form').filter({ has: page.locator('button', { hasText: 'Finish my drawer' }) });
  await page.locator('main input[name=sales]').fill('412.50');
  await outF().locator('input[name=b20]').fill('20');
  await outF().locator('input[name=b5]').fill('3');
  await outF().locator('input[name=c25]').fill('12');
  const vals = () => page.evaluate(() => { const f = [...document.querySelectorAll('main form')].find(x => /Finish my drawer/.test(x.innerText)); const v = k => ((f && f.elements[k]) || {}).value;
    return [(document.querySelector('main input[name=sales]') || {}).value, v('b20'), v('b5'), v('c25'), f ? f.querySelector('p.big b').textContent : ''].join(' '); });
  const want = '412.50 20 3 12 $418.00';
  ok(await vals() === want, 'typed: ' + await vals());
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(300);
  ok(await vals() === want, 'after a redraw with a box in focus: ' + await vals());
  await page.evaluate(() => { document.activeElement.blur(); SSApp.route(); }); await page.waitForTimeout(300);
  ok(await vals() === want, 'after a redraw with no box in focus: ' + await vals());
  await page.evaluate(() => { SSApp.keepTyped = true; SSApp.route(); }); await page.waitForTimeout(300);
  ok(await vals() === want, 'after a background-sync redraw: ' + await vals());
  await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(600); await page.evaluate(() => { location.hash = '#/till'; }); await page.waitForTimeout(800);
  ok(await vals() === want, 'after leaving and coming back: ' + await vals());
  await page.setViewportSize({ width: 820, height: 1180 }); await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
  ok(await vals() === want, 'on a tablet-wide page: ' + await vals());
  await page.reload(); await page.locator('main .view').first().waitFor(); await page.waitForFunction(() => window.SSShifts && SSApp.tillMissedCounts, null, { timeout: 20000 });
  await go('manager', '#/till', 1000);
  ok(await vals() === want, 'after a reload: ' + await vals());
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('close2-closing');
  await resetTill();

  // ---------- 5. closing list: the lead jobs stay open ----------
  await page.evaluate(() => { const S = SSApp.state(); S.upkeep = S.upkeep || {}; S.upkeep[S.site] = { done: { smoke: { d: '2026-10-01', by: 'Sample' }, filter: { d: '2026-10-01', by: 'Sample' }, chemshelf: { d: '2026-10-01', by: 'Sample' } }, hist: {}, every: { chemshelf: 30 }, off: {}, left: {} }; SSApp.save(true); }); // Dec 27 anchor 11: lead jobs that aren't safety checks
  await go('staff', '#/checklists', 1000);
  await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
  const box = page.locator('main details.up-notyours');
  await box.locator('summary').click(); await page.waitForTimeout(300);
  let stayed = true;
  for (let i = 0; i < 2; i++) {
    await box.locator('button', { hasText: 'Leave for the owner' }).first().click(); await page.waitForTimeout(300);
    await page.evaluate(() => { SSApp.keepTyped = true; SSApp.route(); }); await page.waitForTimeout(500);
    if (!(await page.locator('main details.up-notyours').evaluate(d => d.open))) stayed = false;
  }
  ok(stayed, 'the lead jobs list stays open after each "Left for the owner", through a redraw');
  const dl = await page.locator('main .up-dueline').innerText();
  ok((dl.match(/is on the clock/g) || []).length === 1, '"No … is on the clock" is said once (' + (dl.match(/is on the clock/g) || []).length + ')'); // w28: was "Nobody above you"
  await shot('close2-upkeep');

  // ---------- 6. still on the clock, at the closer's Clock out ----------
  await page.evaluate(() => { const S = SSApp.state(), T = S.shifts.team[S.site], sam = T.find(p => p.n === 'Sam (sample)'), alex = T.find(p => p.n === 'Alex (sample)');
    S.shifts.punches[S.site] = [{ id: 'w19sam', pid: sam.id, who: sam.n, in: new Date('2026-12-28T10:00:00').toISOString(), out: null, brk: 0, via: 'tablet' },
      { id: 'w19alex', pid: alex.id, who: alex.n, in: new Date('2026-12-28T12:00:00').toISOString(), out: null, brk: 0, via: 'phone' }]; SSApp.save(true); });
  await go('staff', '#/checklists', 1000);
  await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(400);
  const after = await page.evaluate(() => { const s = document.querySelector('main .stillon'), p = s && s.previousElementSibling; return s ? (p ? p.innerText : '') : null; });
  ok(after !== null && /clock out/i.test(after), 'the checklist shows it right under the Clock out step (' + after + ')');
  ok(/Still on the clock: Sam \(since 10:00 AM\)\. Did Sam leave\?/.test(await page.locator('main .stillon').innerText()) && !/Alex/.test(await page.locator('main .stillon').innerText()), '"Still on the clock: Sam (since 10:00 AM). Did Sam leave?" (not the closer)');
  await go('staff', '#/clock', 1000);
  ok(await page.locator('main .myclock .stillon').count() === 1 && await page.locator('main .stillon').count() === 1, 'phone clock card shows it once (the checklist below does not repeat it)');

  // ---------- 6b + 7. the store tablet ----------
  await page.evaluate(() => { const S = SSApp.state(); localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null; S.tier = 'owner'; SSApp.save(true); });
  await go('owner', '#/kiosk', 900);
  await page.locator('main .whotile', { hasText: 'Alex' }).first().tap(); await page.waitForTimeout(300);
  for (const k of '1111') await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap();
  await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(900);
  const kc = page.locator('main .kioskcard').first();
  ok(/Hi, Alex/.test(await page.locator('main .head h1').innerText()) && await kc.locator('.stillon').count() === 1 && /Still on the clock: Sam/.test(await kc.innerText()), 'tablet card: "Still on the clock: Sam", above the closer\'s Clock out');
  ok(await page.locator('main .stillon').count() === 1, 'and only once on the tablet screen');
  await kc.locator('.stillon button', { hasText: 'Sam left: tell the owner when' }).click(); await page.waitForTimeout(200);
  await kc.locator('.stillwhen input[type=time]').fill('15:45');
  await shot('close2-tablet-stillon');
  await kc.locator('.stillwhen button', { hasText: 'Send to the owner' }).click(); await page.waitForTimeout(600);
  const gone = await page.evaluate(() => { const S = SSApp.state(); return { open: !S.shifts.punches[S.site].find(p => p.id === 'w19sam').out,
    q: (SSApp.knowAsksAbout(a => /Sam is still clocked in at closing/.test(a.q || ''))[0] || {}).q || '' }; });
  ok(gone.open && /^TIME FIX: Sam is still clocked in at closing \(since 10:00 AM\), but has gone home\. Sam left at about 3:45 PM\. Told by Alex\. Please add their end time\.$/.test(gone.q), 'sent with about when; Sam is not clocked out by the closer (' + gone.q + ')');
  ok(/sent to the owner ✓/i.test(await page.locator('main .kioskcard').first().innerText()), 'the card says "Sent to the owner ✓"');
  await page.waitForTimeout(2600); await clearToasts();
  await page.locator('main .kioskmain', { hasText: 'Clock out' }).tap(); await page.waitForTimeout(800);
  const anyway = page.locator('main button', { hasText: /out anyway/i });
  if (await anyway.count()) { await anyway.first().tap(); await page.waitForTimeout(800); }
  ok(await page.evaluate(() => !SSApp.whoNow()) && /Who.s working\?/.test(await main()) && /Clocked out at 4:3\d PM\. Locked\./.test(await toasts()) && (await page.locator('#toasttray button', { hasText: 'Undo clock out' }).count()) === 1, 'Clock out on the tablet locks at once: "Clocked out at 4:3x PM. Locked.", with Undo for 10 s (fixw33) (' + await toasts() + ')');
  ok(await page.evaluate(() => { const S = SSApp.state(); return !!S.shifts.punches[S.site].find(p => p.id === 'w19alex').out; }), 'the clock-out is saved');
  await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); SSApp.state().kioskWho = null; SSApp.save(true); });
  await shot('close2-locked');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
