// Wave 8 (Dec 24; zv315, zv316, zv318, zv319, zv321, zv322; council r125 C): the weekly summary for a new non-bookstore.
//   1. It opens on this week when this week has something in, else the newest week that does.
//   2. Bookstore figures, the bookstore study and the bookstore example week show only to a bookstore.
//      "Running it yourself, it stays near 0%" shows only when nobody else is on the team.
//   3. Paid staff with no clock-ins: a warning next to Left over; their scheduled hours x hourly pay count as
//      an "estimate from the schedule", replaced by clock-ins (never both). Money's "left so far" says the same.
//   4. Dashes in Gross profit / Gross margin say why.
// Run: node tests/weekly-w8-test.js [screenshot folder]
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.clock.setFixedTime(new Date('2026-12-24T15:00:00')); // a Thursday; this week starts Sun Dec 20
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales && window.SSShifts && SSApp.laborDetail, null, { timeout: 20000 });
  // A new cafe with no register: two typed days this week, one helper at $16.50 an hour, no clock-ins, no shifts.
  const setup = (type, days) => page.evaluate(([t, d]) => {
    const S = SSApp.state(), site = S.site;
    S.setup[site] = Object.assign({}, S.setup[site], { pos: 'none', type: t }); delete S.mods[site];
    S.cashflow = S.cashflow || {}; S.cashflow[site] = { days: d };
    S.exp = []; S.shifts.punches[site] = []; S.shifts.sched[site] = [];
    S.shifts.team[site] = [{ id: 'w8a', n: 'Pat', tier: 'staff' }];
    S.pay = { people: { w8a: { rate: 16.5 } } };
    SSApp.save(true);
  }, [type, days]);
  const go = async hash => { await page.evaluate(h => { SSApp.state().tier = 'owner'; location.hash = '#/x'; location.hash = h; }, hash); await page.waitForTimeout(1200); };
  const txt = () => page.locator('main').innerText();
  const why = () => page.evaluate(() => { const d = document.querySelector('main .fillwhy, main .fillwhy-mini'); if (!d) return ''; d.open = true; d.querySelectorAll('details').forEach(x => (x.open = true)); return d.textContent; });
  const DAYS = { '2026-12-22': { total: 1240.5, cash: 310, card: 930.5 }, '2026-12-23': { total: 1283, cash: 300, card: 983 } };

  // ---- 1. opens on this week, which has sales ----
  await setup('cafe', DAYS);
  await go('#/week');
  let t = await txt();
  ok(await page.locator('main input[type=date]').inputValue() === '2026-12-20', 'opens on this week (Dec 20), not last week');
  ok(/This week so far/.test(t) && /Sales\s+\$2,523\.50/.test(t), 'shows this week so far with its typed sales');
  // ---- 4. dashes say why ----
  ok(/Gross margin\s+—\s+no item costs/.test(t), 'Gross margin dash says "no item costs"');
  ok(/(Gross profit|Sales minus stock bought this week)\s+\$2,523\.50/.test(t), 'Gross profit is filled (sales minus stock bought)');
  // ---- 3a. paid staff, no clock-ins, no shifts: warning next to Left over ----
  // w22 (a04): Pat has never worked a shift, so no warning next to Left over yet; the note below names Pat
  ok(/Left over( this week)?\s+\$2,523\.50/.test(t) && !/⚠ pay missing/.test(t), 'no warning next to Left over before anyone has worked (w22)');
  // fixw37 (a05): in the week still going: "not clocked in yet"
  ok(/Pat( has hourly pay but no clock-ins or shifts this week, so that pay|: not clocked in yet this week, so their pay) is not in Left over/.test(t), 'the note names who and why');
  // ---- 2. no bookstore figures for a cafe; no "running it yourself" with staff ----
  let w = await why();
  ok(w.length > 50 && !/ABACUS|46\.6|bookstore/i.test(w), 'cafe: "why" card has no bookstore figure or study');
  ok(!/Running it yourself/.test(w), 'cafe with paid staff: no "Running it yourself, it stays near 0%"');
  ok(!/See an example week/.test(t), 'cafe: no bookstore example week');

  // ---- 3b. scheduled shifts count as an estimate ----
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.sched[S.site] = [{ id: 's1', date: '2026-12-21', start: '10:00', end: '16:00', who: 'Pat' }, { id: 's2', date: '2026-12-26', start: '10:00', end: '14:00', who: 'Pat' }]; SSApp.save(true); });
  await go('#/week/2026-12-20');
  t = await txt();
  // anchor 9 (a04): only shifts that have ended count (Thu 3 PM: Monday's 6 h); Saturday's 4 h is planned pay on its own row
  ok(/Labor \(6 h\)\s+\$109\.89\s+\$99\.00 pay \+ about \$10\.89 employer taxes\s+estimate from the schedule/.test(t), 'labor = 6 worked scheduled h x $16.50 + 11% (pay and employer taxes said apart), labelled "estimate from the schedule"');
  ok(/Planned pay \(not yet worked\)\s+\$73\.26/.test(t), 'Saturday\'s shift still to come: "Planned pay (not yet worked) $73.26", not in Labor');
  ok(/⚠ uses scheduled pay/.test(t) && /Pay for Pat is an estimate from the schedule/.test(t) && /Commission or other pay is not in it/.test(t), 'Left over warns; note says hourly only, no commission');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'weekly-w8-estimate.png'), fullPage: true });
  // Money: "left so far" carries the same note; only shifts up to today count
  const ld = await page.evaluate(() => SSApp.laborDetail('2026-12-01', '2026-12-24'));
  ok(Math.abs(ld.est - 109.89) < 0.01 && ld.estWho.join() === 'Pat' && !ld.noPay.length, 'Money counts only the shifts up to today as the estimate (6 h): ' + ld.est);
  await go('#/money');
  t = await txt();
  ok(/of the pay is an estimate from the schedule \(Pat: no clock-ins yet, hourly pay only, no commission\)/.test(t), 'Money says the pay is an estimate from the schedule');

  // ---- 3c. a clock-in replaces the estimate, never both ----
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = [{ pid: 'w8a', who: 'Pat', in: '2026-12-22T10:00:00', out: '2026-12-22T14:00:00' }]; SSApp.save(true); });
  await go('#/week/2026-12-20');
  t = await txt();
  ok(/Labor \(4 h\)\s+\$73\.26/.test(t) && !/estimate from the schedule/.test(t) && !/⚠/.test(t), 'with clock-ins, labor is the clock-ins only (4 h, $73.26), no estimate');

  // ---- 2b. nobody else on the team: "running it yourself" is back ----
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.team[S.site] = []; S.shifts.punches[S.site] = []; S.shifts.sched[S.site] = []; SSApp.save(true); });
  await go('#/week');
  w = await why();
  ok(/Running it yourself, it stays near 0%/.test(w), 'just the owner: "Running it yourself" shows');

  // ---- 1b. this week empty: opens on the newest week with something in ----
  await setup('cafe', { '2026-12-08': { total: 500, cash: 100, card: 400 } });
  await go('#/week');
  ok(await page.locator('main input[type=date]').inputValue() === '2026-12-06', 'this week empty: opens on the newest week with sales (Dec 6)');

  // ---- 2c. a bookstore still sees its figures, study and example week ----
  await setup('bookstore', {});
  await go('#/week/2026-10-04');
  w = await why();
  ok(/Gross margin \(books\)/.test(w) && /ABACUS-18/.test(w), 'bookstore: benchmark rows and the study are unchanged');
  // The empty state (with its example week) shows only outside the demo, so leave the demo for this check.
  const empty = async type => { await setup(type, {}); await page.evaluate(() => { SSApp.demo = false; SSApp.myRole = 'owner'; }); await go('#/week/2026-10-04');
    const s = await txt(); await page.evaluate(() => { SSApp.demo = true; SSApp.myRole = null; }); return s; };
  t = await empty('bookstore');
  ok(/Nothing to add up for this week yet/.test(t) && /See an example week/.test(t), 'bookstore, empty week: the example week is still offered');
  t = await empty('cafe');
  ok(/Nothing to add up for this week yet/.test(t) && !/See an example week/.test(t), 'cafe, empty week: no bookstore example week');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
