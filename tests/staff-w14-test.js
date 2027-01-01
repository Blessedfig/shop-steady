// Dec 26 anchor 3 playtests (a08, a10, a11, a12): store tablet and staff.
//   1. No-PIN stop time: people already clocked out today are not on "Who are you?"; a message naming one is flagged for
//      the owner; the named person sees "Someone asked to change your time" when they tap in
//   2. Front desk Home has a "Return or refund" tile after Need a decision? that opens the refund card
//   3. Refund over the limit only by the tax: "$25.32 with tax is over your $25.00 limit"
//   4. Closing lead jobs: marking the last one keeps the list's height until a tap elsewhere; "All N lead jobs marked ✓"
//   5. Tap in with no shift today: "Not on today's schedule. Clocking in is fine.", gone once clocked in
//   6. Who could cover: covering yourself says "You're covering", not "Text or call them"
// Run: node tests/staff-w14-test.js [screenshot folder]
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
  await page.clock.install({ time: new Date('2026-12-26T20:40:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && window.SSUpkeep, null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 700); };
  const main = () => page.locator('main').innerText();
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap(); const en = page.locator('main .pinkeys button[aria-label="Enter"]'); if (await en.count()) await en.tap(); };
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); const S = SSApp.state();
    // Sam clocked in at noon and out at 4:04 PM today
    const sam = S.shifts.team[S.site].find(p => p.n === 'Sam (sample)');
    S.shifts.punches[S.site] = (S.shifts.punches[S.site] || []).map(p => Object.assign(p, { out: p.out || p.in }));
    S.shifts.punches[S.site].push({ id: 'w14sam', pid: sam.id, who: sam.n, in: new Date('2026-12-26T12:00:00').toISOString(), out: new Date('2026-12-26T16:04:00').toISOString(), brk: 0, via: 'tablet' });
    S.handbook = S.handbook || {}; const hb = (S.handbook[S.site] = S.handbook[S.site] || {});
    hb.away = Object.assign({}, hb.away); hb.away.lim = Object.assign({}, hb.away.lim, { refund: 25 }); SSApp.save(true); });

  // ---------- 1. no-PIN stop time ----------
  const draft = q => page.evaluate(q => { SSApp.state().tier = 'staff'; SSApp.save(true); localStorage.setItem('ss-needowner-draft:' + SSApp.me(), JSON.stringify({ q: q || SSApp.stopFixText(), urg: false, at: Date.now(), app: true })); }, q);
  await draft();
  await go('staff', '#/needowner', 900);
  const who = page.locator('main select[aria-label="Who are you?"]');
  const opts = await who.locator('option').allInnerTexts();
  ok(opts.includes('Alex') && !opts.includes('Sam'), 'Who are you? leaves off Sam, who clocked out at 4:04 PM (' + opts.join(', ') + ')');
  ok(await page.evaluate(() => SSShifts.outToday('Sam (sample)')) === '4:04 PM' && await page.evaluate(() => SSShifts.outToday('Alex (sample)')) === '', 'outToday: Sam 4:04 PM, Alex not');
  await who.selectOption('Alex');
  await page.locator('main input[aria-label="The time you stopped working"]').fill('23:30');
  await page.locator('main button', { hasText: /^Send to the owner$/ }).click(); await page.waitForTimeout(400);
  // a message that still names Sam (typed, or an old draft) goes with a flag the owner sees
  await draft(SSApp_stop('Sam'));
  await go('staff', '#/needowner', 900);
  await page.locator('main input[aria-label="The time you stopped working"]').fill('23:30');
  await page.locator('main button', { hasText: /^Send to the owner$/ }).click(); await page.waitForTimeout(400);
  const asks = await page.evaluate(() => (SSApp.knowAsksAbout(a => /^TIME FIX: This is/.test(a.q)) || []).map(a => a.q));
  ok(asks.some(q => /This is Sam\./.test(q) && /\(The app shows Sam already clocked out at 4:04 PM today\.\)/.test(q)), 'a stop time naming Sam is flagged: "already clocked out at 4:04 PM"');
  ok(asks.some(q => /This is Alex\./.test(q) && !/already clocked out/.test(q)), 'Alex\'s goes with no flag');
  // Alex taps in on the store tablet (no shift today)
  await page.evaluate(() => { const S0 = SSApp.state(), d0 = SSApp.isoDay(new Date()); S0.shifts.sched[S0.site] = S0.shifts.sched[S0.site].filter(s => !(s.date === d0 && s.who === 'Alex (sample)')); localStorage.setItem('shop-steady-kiosk', SSApp.state().site); document.body.classList.add('kiosk'); SSApp.state().kioskWho = null; SSApp.save(true); });
  await go('owner', '#/kiosk', 1200);
  await pad('1111'); await page.waitForTimeout(700);
  const ta = page.locator('main .timeasked');
  ok(await ta.count() === 1 && /^Someone asked to change your time: stopped at 11:30 PM on .+\. Not you\? Tell the owner or a manager\.$/.test(await ta.innerText()), 'Alex tapping in sees "Someone asked to change your time" (' + (await ta.count() ? await ta.innerText() : 'none') + ')');

  // a stop time marked "Needed today" is saved as "TODAY: TIME FIX: ..." and must show the same way
  await page.evaluate(() => { (SSApp.knowAsksAbout(a => /This is Alex\./.test(a.q)) || []).forEach(a => { a.q = 'TODAY: ' + a.q; }); SSApp.save(true); SSApp.route && SSApp.route(); });
  await page.waitForTimeout(600);
  const ta2 = page.locator('main .timeasked');
  ok(await ta2.count() === 1 && /stopped at 11:30 PM/.test(await ta2.innerText()), 'a "Needed today" stop time (TODAY: TIME FIX) still shows "Someone asked to change your time" (' + (await ta2.count() ? await ta2.innerText() : 'none') + ')');

  // ---------- 5. no shift today, calm words, gone once clocked in ----------
  const as = page.locator('main .clockas');
  const ast = await as.count() ? await as.innerText() : '';
  ok(/^Not on today's schedule\. That's OK, your hours still count\.$/.test(ast.trim()) && !/has no shift/.test(ast), 'no shift today: "Not on today\'s schedule. Clocking in is fine." (' + ast + ')');
  await shot('staff-w14-tapin');
  await page.locator('main button.kioskin').tap(); await page.waitForTimeout(800);
  ok(await page.locator('main .clockas').count() === 0 && !/Not on today's schedule/.test(await main()), 'once clocked in it is gone');
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site].forEach(p => { if (!p.out) p.out = new Date().toISOString(); }); S.kioskWho = null; delete S.tapId; delete S.ownTier; localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); SSApp.save(true); });

  // ---------- 2. Return or refund tile ----------
  await go('staff', '#/home', 900);
  const tiles = await page.locator('main .bigtiles').first().locator('a.tile').evaluateAll(as => as.map(a => [a.textContent.trim(), a.getAttribute('href')]));
  const ri = tiles.findIndex(t => /Return or refund/.test(t[0])), ai = tiles.findIndex(t => /Need a decision\?/.test(t[0]));
  ok(ri >= 0 && tiles[ri][1] === '#/away/refund', 'Home has a "Return or refund" tile to the refund card');
  ok(ai >= 0 && ri === ai + 1 && tiles.slice(ri + 1).every(t => /Rough moment|Gift card|Event sign-ups|selling us books/.test(t[0])), 'it comes right after Need a decision?, with only the Rough moment tile (and the newer gift card / event sign-up tiles) after it (' + tiles.map(t => t[0].replace(/\s+/g, ' ').slice(0, 18)).join(' | ') + ')');
  await page.locator('main a.tile', { hasText: 'Return or refund' }).click(); await page.waitForTimeout(700);
  ok(/#\/away\/refund/.test(page.url()) && await page.locator('main .retorder').count() === 1, 'the tile opens the refund card');

  // ---------- 3. over the limit by the tax ----------
  await page.evaluate(() => { SSApp.setStoreTax(5.5); });
  await go('staff', '#/away/refund');
  for (const [g, v] of [['Did they buy it here?', 'Yes'], ['How is it?', 'Like new or unopened'], ['When did they buy it?', 'In the last'], ['Proof they bought it here?', 'Receipt, or I found it under their name'], ['How did they pay?', 'Cash']])
    await page.locator('main [aria-label="' + g + '"] button', { hasText: v }).first().click();
  await page.fill('main input[aria-label="Amount in dollars"]', '25.32'); await page.waitForTimeout(150);
  let pin = await page.locator('main .retpin').innerText();
  ok(/\$25\.32 with tax is (32¢ )?over your \$25\.00 limit/.test(pin), '$25.32 with 5.5% tax: "$25.32 with tax is over your $25.00 limit" (' + pin + ')');
  await page.locator('main button', { hasText: 'Check my limit' }).click(); await page.waitForTimeout(400);
  ok(/^Over your \$25\.00 limit: send it to the owner\. \$25\.32 with tax is (32¢ )?over your \$25\.00 limit\./.test(await page.locator('main .awayres').innerText()), 'the Check result says it too, and it is still not given');
  await shot('staff-w14-tax');
  await page.fill('main input[aria-label="Amount in dollars"]', '40'); await page.waitForTimeout(150);
  pin = await page.locator('main .retpin').innerText();
  ok(/That's over your \$25(\.00)? limit/.test(pin) && !/with tax/.test(pin), '$40 (over by more than the tax): the plain "over your limit"');
  await page.evaluate(() => { SSApp.setStoreTax(null); });
  await page.fill('main input[aria-label="Amount in dollars"]', '25.32'); await page.waitForTimeout(150);
  ok(!/with tax/.test(await page.locator('main .retpin').innerText()), 'no tax rate saved: no tax words');

  // ---------- 4. closing lead jobs keep their place ----------
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; S.shifts.checks = {};
    S.shifts.lists[S.site] = { open: ['Clock in'], close: ['Count the drawer out', 'Lights off, doors locked', 'Clock out'] };
    S.upkeep = S.upkeep || {}; S.upkeep[S.site] = { done: { extmonth: { d: '2026-11-01', by: 'Sample' }, emlights90: { d: '2025-12-26', by: 'Sample' }, flapper: { d: '2020-01-01', by: 'Sample' }, filter: { d: '2026-10-01', by: 'Sample' }, chemshelf: { d: '2026-10-01', by: 'Sample' } }, hist: {}, every: { chemshelf: 30 }, off: {}, left: {} }; SSApp.save(true); }); // Dec 27 anchor 11: two lead jobs that aren't safety checks
  await go('staff', '#/checklists'); await page.locator('main .seg button[data-part="close"]').click(); await page.waitForTimeout(300);
  const box = page.locator('main .up-notyours');
  await box.locator('summary').click(); await page.waitForTimeout(150);
  const lights = page.locator('main .cl-steps .checkrow', { hasText: 'Lights off' });
  for (let i = 0; i < 20; i++) { const bt = box.locator('button:text-is("Leave for the owner")'); const n = await bt.count(); if (n <= 1) break; await bt.first().click(); await page.waitForTimeout(80); }
  const lastBt = box.locator('button:text-is("Leave for the owner")').first();
  await lastBt.scrollIntoViewIfNeeded(); await page.waitForTimeout(100);
  const y0 = (await lights.boundingBox()).y;
  await lastBt.click(); await page.waitForTimeout(200);

  const y1 = (await lights.boundingBox()).y, sm = await box.locator('summary').innerText();
  ok(Math.abs(y1 - y0) < 2, 'marking the last job: "Lights off" stays put (' + Math.round(y0) + ' → ' + Math.round(y1) + ')');
  ok(await box.evaluate(d => d.open) && /^All \d+ lead jobs marked: \d+ left for the owner ↷\. 3 closing steps left\.$/.test(sm), 'the list stays open: ' + sm);
  await shot('staff-w14-close');
  await page.locator('main h1').first().click(); await page.waitForTimeout(150);
  ok(await box.evaluate(d => !d.style.minHeight), 'a tap somewhere else lets the list fold');

  // ---------- 6. covering yourself ----------
  const toastOf = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
  await page.evaluate(() => { const S = SSApp.state(), d = SSApp.isoDay(new Date()); S.shifts.sched[S.site] = S.shifts.sched[S.site].filter(s => s.date !== d);
    S.shifts.sched[S.site].push({ id: 'w14open', date: d, start: '12:00', end: '18:00', who: '' }); SSApp.save(true); });
  await go('manager', '#/schedule/cover', 900);
  const me = await page.evaluate(() => SSShifts.meName().replace(' (sample)', ''));
  const mine = page.locator('#sched-cover button', { hasText: new RegExp('^' + me + ': cover') }).first();
  if (await mine.count()) {
    await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
    await mine.click(); await page.waitForTimeout(400);
    const t = await toastOf();
    ok(/You're covering 12pm to 6pm today\./.test(t) && !/Text or call them/.test(t), 'covering yourself: "You\'re covering 12pm to 6pm today." (' + t + ')');
  } else ok(false, 'Who could cover lists ' + me + ': ' + (await page.locator('#sched-cover').innerText()).slice(0, 200));
  const other = page.locator('#sched-cover button', { hasText: /^Alex: cover/ }).first();
  await page.evaluate(() => { const S = SSApp.state(), d = SSApp.isoDay(new Date()); S.shifts.sched[S.site] = S.shifts.sched[S.site].filter(s => s.date !== d);
    S.shifts.sched[S.site].push({ id: 'w14open2', date: d, start: '12:00', end: '18:00', who: '' }); SSApp.save(true); });
  await go('manager', '#/schedule/cover', 900);
  if (await other.count()) {
    await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
    await other.click(); await page.waitForTimeout(400);
    ok(/Alex covers 12pm to 6pm today\. Text or call them/.test(await toastOf()), 'someone else covering still says "Text or call them"');
  } else ok(false, 'Who could cover lists Alex');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

// the no-PIN stop-time message with a name already in it, as an old draft would hold it
function SSApp_stop(name) {
  return 'TIME FIX: This is ' + name + '. I have no PIN for the shared tablet, so I could not clock out on Sat, Dec 26. I stopped at __. Please add my end time.';
}
