// Run: node tests/timing-test.js [screenshot folder]
// Time back (timing.js): how much time the app saves, measured, never claimed.
//   A. the math without a browser: no number under 10 timings a side; per item middle and range; the first day of
//      old-way timing is practice; setup/fixing time counts against the total; unfinished tries are counted, not added
//   B. in the demo app: the stopwatch saves an old-way timing with its count; a timed screen records an app timing with
//      no name; staff can't open the totals; the owner sees "Not measured yet", then a number once measured; no page errors
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = { window: {}, console, Date, Set, Map, Object, Array, String, Math, JSON, Number, isFinite };
ctx.window.window = ctx.window; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'timing.js'), 'utf8'), ctx);
const T = ctx.window.SSTiming;
ok(T && T.TASKS.length === 10, 'timing.js loads without the app; 10 tasks');
ok(Object.values(T.SCREENS).every(t => t === 'overhead' || T.TASKS.some(x => x.id === t)), 'every timed screen points at one of the 10 tasks or at setup time');

let id = 0; const rec = (o) => Object.assign({ id: 'r' + (id++), day: '2026-12-10', units: 1, done: true }, o);
const many = (n, o) => Array.from({ length: n }, () => rec(o));
// A1. under 10 a side: no number
let r = T.compute([...many(9, { task: 'price', mode: 'old', sec: 120 }), ...many(12, { task: 'price', mode: 'app', sec: 30 })]);
ok(!r.rows[0].measured && r.total === null, '9 old-way timings is not enough: no number at all');
// A2. measured: (120 - 30) s per book x 40 books = 1 hour
r = T.compute([rec({ task: 'price', mode: 'old', sec: 120, day: '2026-12-08' }),
  ...many(10, { task: 'price', mode: 'old', sec: 240, units: 2 }), ...many(10, { task: 'price', mode: 'app', sec: 120, units: 4 })], { from: '2026-12-01' });
const p = r.rows.find(x => x.id === 'price');
ok(p.measured && p.oldMid === 120 && p.appMid === 30 && p.items === 40, 'per book: old 120 s, app 30 s, 40 books done');
ok(Math.round(p.backSec) === 3600 && Math.round(r.total.mid) === 3600, '1 hour back, and the total adds it');
// A3. the first day is practice
r = T.compute([...many(3, { task: 'stock', mode: 'old', sec: 9999, day: '2026-12-01' }), ...many(10, { task: 'stock', mode: 'old', sec: 60 }), ...many(10, { task: 'stock', mode: 'app', sec: 20 })]);
const s = r.rows.find(x => x.id === 'stock');
ok(r.warm === '2026-12-01' && s.nOld === 10 && s.oldMid === 60, 'old-way timings from the first day are left out');
ok(T.compute(many(10, { task: 'stock', mode: 'old', sec: 60 })).rows.find(x => x.id === 'stock').nOld === 10, 'timed on one day only: nothing is thrown out');
// A4. setup time and unfinished tries
r = T.compute([...many(10, { task: 'stock', mode: 'old', sec: 60 }), ...many(10, { task: 'stock', mode: 'app', sec: 20 }),
  rec({ task: 'overhead', mode: 'app', sec: 300, units: 0 }), rec({ task: 'stock', mode: 'app', sec: 500, units: 0, done: false })]);
const s2 = r.rows.find(x => x.id === 'stock');
ok(Math.round(r.total.mid) === 10 * 40 - 300, 'setup and fixing time is taken off the total (400 s back - 300 s = 100 s)');
ok(s2.left === 1 && s2.nApp === 10, 'an unfinished try is counted as unfinished, not added to the per-item time');
// A5. the range: a fast old timing against a slow app timing
r = T.compute([...many(5, { task: 'social', mode: 'old', sec: 600 }), ...many(5, { task: 'social', mode: 'old', sec: 1200 }), ...many(5, { task: 'social', mode: 'app', sec: 300 }), ...many(5, { task: 'social', mode: 'app', sec: 500 })]);
const so = r.rows.find(x => x.id === 'social');
ok(so.backLo < so.backSec && so.backSec < so.backHi, 'the range runs below and above the middle');
// A6. the app slower than the old way shows as negative
r = T.compute([...many(10, { task: 'ask', mode: 'old', sec: 60 }), ...many(10, { task: 'ask', mode: 'app', sec: 120 })]);
ok(r.total.mid < 0 && /^−/.test(T.hrs(r.total.mid)), 'if the app is slower, the number goes negative and says so');

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP browser part (no playwright)'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1280, height: 900 }, 'desktop']]) {
    const ctx2 = await b.newContext({ viewport: vp, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: vp.width < 600 });
    await ctx2.route('https://shop.test/**', r => {
      const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
      f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    const page = await ctx2.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    const view = (tier, hash) => page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }).then(() => page.waitForTimeout(250));
    const txt = () => page.locator('main').innerText();
    const shot = n => OUT && tag === 'phone' ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
    // staff can time the old way but not see totals
    await view('staff', '#/timeback');
    ok(!/back this month|Not measured yet/.test(await txt()), tag + ': staff can\'t see Time back totals');
    await view('owner', '#/timeback');
    ok(/Not measured yet/.test(await txt()), tag + ': owner with no timings sees "Not measured yet", not a guess');
    await view('staff', '#/oldway');
    ok(/Time the old way/.test(await txt()) && (await page.locator('main .list .item').count()) === 10, tag + ': staff open "Time the old way": 10 tasks');
    await shot('1-oldway-pick-phone');
    await page.getByRole('button', { name: 'Start', exact: true }).first().click(); await page.waitForTimeout(1200);
    ok(/Timing: Pricing and stickering/.test(await txt()), tag + ': the stopwatch runs for the picked task');
    await shot('2-oldway-running-phone');
    await page.getByRole('button', { name: 'Stop', exact: true }).click(); await page.waitForTimeout(200);
    await page.locator('main input[type=number]').fill('6');
    await shot('3-oldway-count-phone');
    await page.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(250);
    let recs = await page.evaluate(() => SSApp.state().timing.recs);
    ok(recs.length === 1 && recs[0].mode === 'old' && recs[0].task === 'price' && recs[0].units === 6 && recs[0].sec >= 1 && !('who' in recs[0]) && !('by' in recs[0]), tag + ': old-way timing saved with its count, and no name');
    ok(/1 of 10 timed/.test(await txt()), tag + ': progress shows 1 of 10');
    // quiet timing in the app (timing is off in the demo; switch it on for the check)
    await page.evaluate(() => { SSApp.demo = false; });
    await view('owner', '#/wantbook');
    ok(/times how long the task takes/.test(await txt()) && /no names on it/.test(await txt()), tag + ': a timed screen says so, and that no names are kept');
    await page.locator('main').click({ position: { x: 5, y: 5 } }); await page.waitForTimeout(300);
    await page.evaluate(() => SSApp.timing.unit(2));
    await view('owner', '#/home');
    recs = await page.evaluate(() => SSApp.state().timing.recs);
    const app = recs.find(r => r.mode === 'app');
    ok(app && app.task === 'custord' && app.units === 2 && app.done === true && !('who' in app), tag + ': leaving the screen records an app timing: customer orders, 2 items, no name');
    // fill to measured, and look at the number
    await page.evaluate(() => { const t = SSApp.state().timing, d = new Date().toISOString().slice(0, 10), y = new Date(Date.now() - 86400000 * 3).toISOString().slice(0, 10);
      t.recs.push({ id: 'w', task: 'price', mode: 'old', sec: 999, units: 1, day: '2000-01-01' });
      for (let i = 0; i < 10; i++){ t.recs.push({ id: 'o' + i, task: 'price', mode: 'old', sec: 180, units: 1, day: y }); t.recs.push({ id: 'a' + i, task: 'price', mode: 'app', sec: 60, units: 3, day: d, done: true }); }
      SSApp.demo = true; SSApp.save(true); });
    await view('owner', '#/timeback');
    const t = await txt();
    ok(/back this month/.test(t) && /Pricing and stickering/.test(t) && /mostly from pricing/.test(t), tag + ': measured: the owner sees time back this month, mostly from pricing');
    await shot('4-timeback-owner-phone');
    await page.getByRole('button', { name: '5 min', exact: true }).click(); await page.waitForTimeout(200);
    recs = await page.evaluate(() => SSApp.state().timing.recs);
    ok(recs.some(r => r.task === 'ask' && r.mode === 'app' && r.src === 'tap' && r.sec === 300), tag + ': "someone still asked you" counts against the app');
    await view('owner', '#/trial');
    ok(/Measured on Time back|measured: about/.test(await txt()), tag + ': the trial target "2 hours a week saved" reads the measured number');
    ok(!errs.length, tag + ': no page errors ' + errs.join(' | '));
    await ctx2.close();
  }
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
