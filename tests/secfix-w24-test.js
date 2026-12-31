// Run: node tests/secfix-w24-test.js [screenshot folder]
// Round 24 security fixes (Dec 27), in the demo:
//   1. "These are fine" OKs live in shifts.opts[site].lateOk (staff can't change opts), never on the punch: a punch
//      sent with lateOk on it is still flagged. A manager's own late clock-outs are left out of "These are fine".
//   2. Drawer "Reviewed": a manager can't review their own short count (count-out or late count). It says
//      "Waits for the owner (your own count)". The owner and other people's counts are unchanged.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-28T10:00:00') }); // a Monday
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  // the demo's manager and a staff person (the demo "me" for each level is the first of that level)
  const ppl = await page.evaluate(() => { const S = SSApp.state(), T = S.shifts.team[S.site].filter(p => !p.left && !p.leaving);
    const m = T.find(p => p.tier === 'manager'), s = T.find(p => p.tier === 'staff'); return { mgr: m && { id: m.id, n: m.n }, staff: s && { id: s.id, n: s.n } }; });
  ok(!!(ppl.mgr && ppl.staff), 'the demo has a manager and a staff person');

  // ---------- 1. late clock-out OKs ----------
  await step('1', async () => {
    await page.evaluate(async ppl => { const S = SSApp.state(), site = S.site, iso = s => new Date(s).toISOString();
      const P = (id, p, d) => ({ id, pid: p.id, who: p.n, in: iso('2026-12-' + d + 'T12:00:00'), out: iso('2026-12-' + d + 'T21:00:00'), brk: 0 });
      // a staff punch that arrived with lateOk already on it (sent by a staff login going round the app)
      S.shifts.punches[site] = [Object.assign(P('sfstaff', ppl.staff, '22'), { lateOk: { by: ppl.staff.n, at: iso('2026-12-22T21:00:00') } }), P('sfmgr', ppl.mgr, '23'), P('sfstaff2', ppl.staff, '23')];
      S.shifts.opts = S.shifts.opts || {}; if (S.shifts.opts[site]) delete S.shifts.opts[site].lateOk;
      SSApp.save(true);
      await SSApp.facts.set('hours.week', { mon: ['10:00', '18:00'], tue: ['10:00', '18:00'], wed: ['10:00', '18:00'], thu: ['10:00', '18:00'], fri: ['10:00', '18:00'], sat: ['10:00', '18:00'], sun: null }); }, ppl);
    await go('#/timesheets', 'owner');
    const L = await page.evaluate(() => SSApp.lateChecks());
    ok(L.includes('sfstaff'), '1. a staff punch sent with lateOk on it is still flagged (' + L.join(',') + ')');
    // the manager: "These are fine" leaves their own clock-out out
    await go('#/timesheets', 'manager');
    await clearToasts();
    await page.evaluate(() => SSApp.hoursFlagsSay([]));
    const tw = page.locator('#toasttray .toast', { hasText: 'This marks' });
    const tt = await tw.innerText().catch(() => '');
    ok(/This marks 2 clock-outs/.test(tt), '1. the manager is asked about the 2 staff clock-outs, not their own: ' + tt.replace(/\s+/g, ' '));
    await tw.locator('button', { hasText: 'These are fine' }).click(); await page.waitForTimeout(400);
    const r = await page.evaluate(() => { const S = SSApp.state(), o = (S.shifts.opts[S.site] || {}).lateOk || {};
      return { keys: Object.keys(o).sort().join(','), onPunch: S.shifts.punches[S.site].filter(p => p.lateOk && p.lateOk.by !== undefined && p.id !== 'sfstaff').length, left: SSApp.lateChecks() }; });
    ok(r.keys === 'sfstaff,sfstaff2', '1. the OKs are kept in shifts.opts lateOk (' + r.keys + ')');
    ok(r.onPunch === 0, '1. nothing new is written on the punches');
    ok(r.left.join(',') === 'sfmgr', '1. the manager\'s own late clock-out still waits for the owner (' + r.left.join(',') + ')');
    // the owner OKs the manager's
    await go('#/timesheets', 'owner'); await clearToasts();
    await page.evaluate(() => SSApp.hoursFlagsSay([]));
    const tw2 = page.locator('#toasttray .toast', { hasText: 'This marks' });
    ok(/This marks 1 clock-out/.test(await tw2.innerText().catch(() => '')), '1. the owner is asked about the manager\'s one');
    await tw2.locator('button', { hasText: 'These are fine' }).click(); await page.waitForTimeout(400);
    ok((await page.evaluate(() => SSApp.lateChecks())).length === 0, '1. after the owner\'s OK none are left');
    await page.evaluate(async () => { const S = SSApp.state(); S.shifts.punches[S.site] = []; delete S.shifts.opts[S.site].lateOk; SSApp.save(true); await SSApp.facts.set('hours.week', null); });
  });

  // ---------- 2. drawer Reviewed ----------
  await step('2', async () => {
    const me = await page.evaluate(ppl => { const S = SSApp.state(); S.tier = 'manager'; SSApp.tillSeedDemo && SSApp.tillSeedDemo(); const st = S.till.sites[S.site], iso = s => new Date(s).toISOString();
      const me = SSApp.me();
      const sess = (id, who, note) => ({ id, site: S.site, who, inAt: iso('2026-12-26T10:00:00'), inTotal: 150, inWant: 150, events: [], sales: 200, refunds: 0, outTotal: 330, expected: 350, diff: -20, closeAt: iso('2026-12-26T17:00:00'), closedBy: who, left: 150, toSafe: 180, outNote: note });
      st.sessions = [sess('sfown', me, 'Counted twice'), sess('sfother', ppl.staff.n, 'Not sure')];
      st.missFix = { '2026-12-24': [{ kind: 'late', amt: 600, why: 'the envelope', cash: 500, start: 150, note: 'Short, not sure', by: me, at: iso('2026-12-27T15:00:00') }],
        '2026-12-23': [{ kind: 'late', amt: 600, why: 'the envelope', cash: 500, start: 150, note: 'Short', by: ppl.staff.n, at: iso('2026-12-27T15:00:00') }] };
      SSApp.save(true); return me; }, ppl);
    await go('#/till', 'manager');
    const own = page.locator('main .item', { hasText: 'Counted twice' }), oth = page.locator('main .item', { hasText: 'Not sure' });
    ok(await own.locator('button:text-is("Reviewed")').count() === 0 && await own.locator('button', { hasText: 'Mark reviewed' }).count() === 0, '2. no Reviewed or Mark reviewed on the manager\'s own short count (' + me + ')');
    ok(/Waits for the owner \(your own count\)/.test(await own.innerText().catch(() => '')), '2. it says "Waits for the owner (your own count)"');
    ok(await oth.locator('button:text-is("Reviewed")').count() === 1, '2. someone else\'s short count still has Reviewed');
    await shot('w24-own-count');
    await go('#/drawerlog', 'manager');
    const lo = page.locator('main .drawerlog .lateitem', { hasText: 'Short, not sure' }), lt = page.locator('main .drawerlog .lateitem', { hasText: 'Short' }).filter({ hasNotText: 'not sure' });
    ok(await lo.locator('button:text-is("Reviewed")').count() === 0 && await lo.locator('button', { hasText: 'Mark reviewed' }).count() === 0, '2. no Reviewed on a late count the manager typed');
    ok(/Waits for the owner \(your own count\)/.test(await lo.innerText().catch(() => '')), '2. the late count says it waits for the owner');
    ok(await lt.locator('button:text-is("Reviewed")').count() === 1, '2. a late count typed by staff still has Reviewed');
    await go('#/till', 'owner');
    ok(await page.locator('main .item', { hasText: 'Counted twice' }).locator('button:text-is("Reviewed")').count() === 1, '2. the owner can review the manager\'s count');
    await go('#/drawerlog', 'owner');
    ok(await page.locator('main .drawerlog .lateitem', { hasText: 'Short, not sure' }).locator('button:text-is("Reviewed")').count() === 1, '2. and the manager\'s late count');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
