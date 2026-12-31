// A store that doesn't count a cash drawer (Christian, Dec 24 2026): one switch on Set up this location hides the count
// screens, checklist steps, training and reminders. Money pages must read exactly the same with it on or off, and
// turning it back on brings every count back. On stays the default.
// Run: node tests/nodrawer-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const MONEY = ['money', 'sales', 'receipts', 'week', 'taxyear', 'taxsum', 'cashflow', 'expenses', 'safe'];

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1 });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.setFixedTime(new Date('2026-12-22T11:00:00-06:00'));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => SSApp.allLoaded() && SSApp.state().shifts && SSApp.state().shifts.v === 1, null, { timeout: 30000 });
  const go = async (hash, tier) => { await page.evaluate(([hs, t]) => { if (t) { SSApp.state().tier = t; SSApp.save(true); } location.hash = hs; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(500); await page.evaluate(() => document.querySelectorAll('main details.areamore').forEach(d => { d.open = true; })); return page.locator('main').innerText(); }; // fixw36: Money's More fold opens by itself on a drawer warning
  const read = async () => { const o = {}; for (const id of MONEY) if (await page.evaluate(v => !!SSApp.VIEWS[v], id)) o[id] = (await go('#/' + id, 'owner')).replace(/\s+/g, ' ').replace(/ More \(\d+\) /, ' More ').replace(' 🧾 Drawer counts ', ' ').replace(/ 🧾 Drawer counts Pin | Pin Pin /, ' Pin ') /* p2: Expert's Pin on that tile */.replace(/ Drawer: [^.]*\. Fix each day on Drawer counts, above\. To count today's drawer, count on Cash drawer\./, ''); return o; }; // Dec 27 (a05): Money > Cash links Drawer counts while counting is on (w28: and says what is not counted)

  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  await go('#/till', 'owner'); // the sample store fills in its drawer counts here
  const before = await page.evaluate(() => {
    const A = SSApp, S = A.state(), t = S.till.sites[S.site], who = A.me(), d = A.isoDay(new Date());
    S.shifts.lists[S.site] = null; delete S.shifts.lists[S.site];
    t.sessions.push({ id: 'nd-off', site: S.site, who, inAt: d + 'T14:00:00.000Z', inTotal: 150, events: [], sales: 50, refunds: 0, outTotal: 170, expected: 200, diff: -30, closeAt: d + 'T15:00:00.000Z', closedBy: who, left: 150, toSafe: 20 });
    // cash refunds logged on Need a decision?
    S.handbook = S.handbook || {}; const hb = S.handbook[S.site] = S.handbook[S.site] || {}; hb.awayLog = hb.awayLog || [];
    hb.awayLog.push({ id: 'ndr', sit: 'refund', how: 'full', paid: 'cash', amt: 12, ok: true, by: who, at: d + 'T14:30:00.000Z' });
    A.save(true); return { on: A.drawerOn(), n: t.sessions.length };
  });
  ok(before.on, 'on by default');
  const on = await read();
  const listOn = await go('#/checklists', 'staff');
  ok(/drawer/i.test(listOn), 'on: the opening list has the drawer step');
  const cOn = await page.evaluate(() => SSShifts.checkCount('open').total);
  const needs = () => page.evaluate(() => { SSApp.state().tier = 'owner'; return SSAreas.needs.flatMap(f => { try { return f() || []; } catch (e) { return []; } }).map(x => x.t).filter(t => /drawer/i.test(t)); });
  await page.evaluate(() => { SSApp.state().tier = 'owner'; });
  ok((await needs()).length > 0, 'on: Needs you on Today says a count was short: ' + (await needs()).join(' | '));

  // ---------- off, by the owner's switch ----------
  await go('#/till', 'owner');
  ok(await page.locator('main .nodrawer a').count() === 1, 'the owner sees where to switch it off on the Cash drawer screen');
  await page.evaluate(() => { const S = SSApp.state(); S.till.sites[S.site].sessions.push({ id: 'nd-open', site: S.site, who: SSApp.me(), inAt: new Date().toISOString(), inTotal: 150, events: [] }); SSApp.save(true); });
  ok(await page.evaluate(() => SSApp.tillHolds(SSApp.me(), true)), 'on: an open drawer asks before clocking out');
  await go('#/setup', 'owner');
  const sw = page.locator('input[name=countdrawer]');
  ok(await sw.isChecked(), 'the switch is on Set up this location, and on');
  await sw.uncheck(); await page.waitForTimeout(300);
  if (OUT) await page.locator('#drawerswitch').screenshot({ path: path.join(OUT, 'nodrawer-switch.png') });
  ok(!(await page.evaluate(() => SSApp.tillHolds(SSApp.me(), true))), 'off: a drawer left open never stops anyone clocking out');
  const off = await read();
  const changed = Object.keys(on).filter(k => on[k] !== off[k]);
  ok(Object.keys(on).length > 5 && !changed.length, 'the money pages read the same: ' + Object.keys(on).join(', ') + (changed.length ? '; changed: ' + changed.join(', ') : ''));
  for (const k of changed) { let i = 0; while (on[k][i] === off[k][i]) i++; console.log('  ' + k + ': ' + on[k].slice(i - 60, i + 120) + ' || ' + off[k].slice(i - 60, i + 120)); }
  const cl = await go('#/checklists', 'staff');
  const DS = /count (the )?(cash )?drawer|drawer in|drawer out/i;
  ok(!DS.test(cl), 'off: no drawer step on the list' + (DS.test(cl) ? ': ' + cl.match(/.{0,300}(count (the )?(cash )?drawer|drawer in|drawer out).{0,60}/i)[0] : ''));
  ok(await page.evaluate(() => SSShifts.checkCount('open').total) === cOn - 1, 'off: the count of steps leaves it out');
  // every screen, every level: no way into a drawer count
  const seen = await page.evaluate(async () => {
    const A = SSApp, S = A.state(), out = [], start = JSON.stringify(S);
    for (const tier of ['staff', 'manager', 'owner']) for (const id of Object.keys(A.VIEWS)) {
      const base = JSON.parse(start); Object.keys(S).forEach(k => delete S[k]); Object.assign(S, base); S.tier = tier;
      location.hash = '#/' + id; A.route(); await new Promise(r => setTimeout(r, 60));
      if (['till', 'cashtrain', 'drawerlog'].includes(id)) { if (!/doesn.t count a cash drawer|t open this here/.test(document.querySelector('main').textContent)) out.push(tier + ' opens ' + id); continue; }
      if (id === 'trial') continue; // only a record of which screens were opened
      document.querySelectorAll('main a[href]').forEach(a => { if (/^#\/(till|cashtrain|drawerlog)\b/.test(a.getAttribute('href'))) out.push(tier + ' ' + id + ' → ' + a.textContent.trim().slice(0, 50)); });
    }
    const base = JSON.parse(start); Object.keys(S).forEach(k => delete S[k]); Object.assign(S, base);
    return out;
  });
  ok(!seen.length, 'off: no screen links to a drawer count' + (seen.length ? ' (' + seen.length + ')\n   ' + [...new Set(seen)].slice(0, 60).join('\n   ') : ''));
  ok(!(await needs()).length, 'off: nothing about the drawer waits in Needs you ' + (await needs()).join(' | '));
  const need = await go('#/home', 'owner');
  ok(!/drawer/i.test(need), 'off: Today has no drawer reminder' + (/drawer/i.test(need) ? ': ' + need.match(/.{0,60}drawer.{0,60}/i)[0] : ''));
  const wk = await page.evaluate(() => { const p = { id: 'x', who: 'Pat', wk: null, done: {} }; return { rows: SSApp.runWeek.score(p).rows.map(r => r.k), pass: SSApp.runWeek.DAYS[6].pass }; });
  ok(!wk.rows.includes('drawer') && !/drawer/.test(wk.pass), 'off: Run the store in a week does not grade a drawer');
  const clerk = await go('#/setup', 'manager');
  ok(!/We count a cash drawer/.test(clerk), 'only the owner has the switch');

  // ---------- back on ----------
  await go('#/till', 'owner');
  await page.locator('main button', { hasText: 'Start counting a drawer' }).click(); await page.waitForTimeout(500);
  const back = await page.evaluate(() => { const S = SSApp.state(); return { on: SSApp.drawerOn(), n: S.till.sites[S.site].sessions.length }; });
  ok(back.on && back.n === before.n + 1, 'back on from the Cash drawer screen, with every count still there (' + back.n + ')');
  ok(/drawer/i.test(await go('#/checklists', 'staff')), 'and the checklist step is back');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
