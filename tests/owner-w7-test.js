// Wave 7 (Dec 24, bot reports zv306 owner back from a week away, zv314 owner with low vision at night):
//   1. Changes: one list of who changed what (time fixes, added clock-ins, pay, PINs, people, private notes, drawer
//      reasons, store rules), filter by days and person; "Changes while you were away: N" on Today after 2+ days;
//      June answers "what did Max change" with the list
//   2. "From your team" line on the owner's Today
//   3. Backups: plain words and a Download button; tool names and paths only under "For whoever set up your app"
//   4. Team voice without its database update: a plain line and Finish setup for the owner; Recent changes in plain words
//   5. Drawer days: a Today row; a reason-only day is "count pending" with "Remind me to count it"
//   6. "Close the store" is not first on a day nobody clocked in; "5 more" says "Show fewer" while open
//   7. the owner's Cash drawer opens with the review first
// Run: node tests/owner-w7-test.js [screenshot folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-24T12:00:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/home'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(400); };
  const main = () => page.locator('main').innerText();
  const ready = () => page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.tillMissedCounts && SSApp.changesList && SSApp.VIEWS.changes, null, { timeout: 15000 });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view')); await ready();

  // a manager "Max" fixes a time, adds a clock-in, changes pay, writes a private note, gives a drawer reason; the owner
  // was last here 3 days ago
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    SSApp.tillSeedDemo && SSApp.tillSeedDemo(); const st = S.till.sites[S.site]; st.sessions = []; st.missFix = {};
    const team = S.shifts.team[S.site], p = team.find(x => x.tier === 'staff' && !x.left);
    if (!team.some(x => x.n === 'Max')) team.push({ id: 'pmax', n: 'Max', tier: 'manager' });
    const at = (d, h) => new Date('2026-12-' + d + 'T' + String(h).padStart(2, '0') + ':00:00').toISOString();
    S.shifts.punches[S.site] = [
      { id: 'w1', pid: p.id, who: p.n, in: at(21, 10), out: at(21, 16), brk: 0, edits: [{ at: at(22, 9), by: 'Max', was: { in: at(21, 11), out: at(21, 16) }, why: 'forgot to clock in' }] },
      { id: 'w2', pid: p.id, who: p.n, in: at(22, 10), out: at(22, 15), brk: 0, via: 'added', added: { by: 'Max', at: at(22, 17), why: 'phone died' } }];
    S.pay = S.pay || {}; S.pay.people = S.pay.people || {}; S.pay.people[p.id] = Object.assign(S.pay.people[p.id] || {}, { rate: 16, log: [{ at: at(23, 10), by: 'Max', was: 15, now: 16 }] });
    S.staffnotes = (S.staffnotes || []).filter(n => n.kind !== 'owner').concat([{ id: 'pn1', site: S.site, kind: 'owner', by: 'Max', at: at(23, 18), text: 'Sam asked about more hours' }]);
    st.missFix['2026-12-21'] = [{ kind: 'reason', why: 'cash stayed in the safe', by: 'Max', at: at(22, 8) }];
    localStorage.setItem('stube-quickstart-hidden', S.site); // a store already running
    localStorage.setItem('shop-steady-last-open', String(Date.now() - 3 * 864e5)); sessionStorage.removeItem('ss-away-from');
    SSApp.save(true); });
  // a person added in the app stamps who added them and when
  await page.evaluate(() => SSApp.teamAdd({ n: 'Lee W7', tier: 'staff', pin: '482913', rate: 15 }));

  // ---------- 1. Changes ----------
  await go('#/changes'); await page.waitForTimeout(300);
  let t = await main();
  ok(/Changed clock-in 11:00 AM → 10:00 AM for .*: forgot to clock in/.test(t), 'a time fix names the end that changed, old and new, and why');
  ok(/Added a clock-in for/.test(t) && /phone died/.test(t), 'an added clock-in is listed');
  ok(/Changed pay for .*\$15\.00 to \$16\.00/.test(t), 'a pay change is listed with old and new rate');
  ok(/Wrote you a private note/.test(t), 'a private note to the owner is listed (owner only)');
  ok(/Gave a reason for no drawer count/.test(t), 'a drawer reason is listed');
  ok(/Added Lee W7 to the team/.test(t), 'adding a person is listed');
  ok(/🆕 New · Max/.test(t), 'changes since the owner was last here are marked New');
  await shot('owner-w7-changes');
  await go('#/changes/Max'); t = await main();
  ok(/Max/.test(t) && !/Added Lee W7/.test(t), 'Who: Max shows only Max\'s changes');
  await page.selectOption('main select[aria-label="How far back"]', '2'); await page.waitForTimeout(400);
  t = await main();
  ok(!/Changed clock-in/.test(t) && /Changed pay for/.test(t), 'Last 2 days leaves out the older time fix');
  await page.selectOption('main select[aria-label="How far back"]', '30'); await page.waitForTimeout(300);
  const j = await page.evaluate(async () => { const a = await SSJune.answer('what did max change'); return { t: a.t, acts: (a.acts || []).map(x => x[1]) }; });
  ok(/Max made \d+ changes?/.test(j.t) && j.acts.includes('#/changes/Max'), 'June: "what did max change" opens Changes for Max: ' + JSON.stringify(j));
  // staff never see it
  await page.evaluate(() => { SSApp.state().tier = 'staff'; }); await go('#/changes');
  ok(!/Wrote you a private note/.test(await main()), 'staff do not see the Changes list');
  await page.evaluate(() => { SSApp.state().tier = 'manager'; }); await go('#/changes');
  t = await main();
  ok(/Changed pay for/.test(t) && !/private note/.test(t), 'a manager sees the list without the owner\'s private notes');
  await page.evaluate(() => { SSApp.state().tier = 'owner'; });

  // ---------- 1b, 2. Today: away line and From your team ----------
  await go('#/home'); t = await main();
  ok(/Changes while you were away: [1-9]/.test(t), 'Today: "Changes while you were away: N" after 3 days away');
  ok(/Waiting on you: 1 private note from Max/.test(t), 'Today: "Waiting on you: 1 private note from Max" (fixp9: one line)');
  await shot('owner-w7-today');
  await page.evaluate(() => { const S = SSApp.state(); S.staffnotes.forEach(n => { if (n.kind === 'owner') n.seen = { at: new Date().toISOString() }; });
    (S.knowhow.asks || []).forEach(a => { a.done = 'closed'; }); sessionStorage.setItem('ss-away-from', ''); SSApp.save(true); });
  await go('#/home'); t = await main();
  ok(!/private note/.test(t) && !/From your team/.test(t), 'nothing waiting: no private-note count (fixp9: zero counts left out)');
  ok(!/Changes while you were away/.test(t), 'not away: no away line on top');
  ok(await page.locator('main .todaymore a[href="#/changes"]').count() > 0, 'not away: Changes sits under More on Today');

  // ---------- 5. drawer days ----------
  await go('#/drawerlog');
  ok(await page.locator('main .drawerweek li.todayrow[data-day="2026-12-24"]').count() === 1, 'Drawer counts has a Today row');
  ok(await page.locator('main .drawerweek li.weekday').count() === 7, 'and still the 7 days before it');
  const d21 = page.locator('main .drawerweek li[data-day="2026-12-21"]');
  ok(/Reason given, count pending/.test(await d21.innerText()), 'a reason-only day says "Reason given, count pending": ' + await d21.innerText());
  ok(!(await page.evaluate(() => SSApp.tillMissedCounts().map(x => x.d))).includes('2026-12-21'), 'it stays off the Today nag list');
  await d21.locator('button', { hasText: 'Remind me to count it' }).click(); await page.waitForTimeout(400);
  ok(/Reminder set/.test(await page.locator('main .drawerweek li[data-day="2026-12-21"]').innerText()), 'Remind me to count it: "Reminder set"');
  ok(await page.locator('main .missdone li.pending[data-day="2026-12-21"] details.missfix').count() === 1, 'the pending day offers Add a late count');
  await go('#/home'); await page.evaluate(() => { document.querySelector('main details.todaymore').open = true; });
  ok(/Count Mon Dec 21 \(a reason was given/.test(await page.locator('main .todaymore').innerText()), 'the reminder shows on the Cash drawer card under More on Today');
  ok(!/Dec 21/.test(await page.locator('main .needs').innerText().catch(() => '')), 'and not on Needs you');

  // ---------- 7. the owner's Cash drawer ----------
  await go('#/till');
  const firstCard = await page.evaluate(() => { const c = document.querySelector('main .view .card'); return c ? c.className : ''; });
  ok(/ownerreview/.test(firstCard), 'owner: Cash drawer opens with the review card first (' + firstCard + ')');
  ok(await page.locator('main .ownerreview a[href="#/drawerlog"]').count() === 1 && await page.locator('main .drawerweek').count() === 1, 'with a big link to all counts and the drawer days');
  await shot('owner-w7-till');
  await page.evaluate(() => { SSApp.state().tier = 'manager'; }); await go('#/till');
  ok(await page.locator('main .ownerreview').count() === 0, 'a manager still lands on counting');
  await page.evaluate(() => { SSApp.state().tier = 'owner'; });

  // ---------- 6. Needs you ----------
  await page.clock.setSystemTime(new Date('2026-12-24T18:30:00'));
  await page.evaluate(() => { const S = SSApp.state(); S.receiving = S.receiving || []; for (let i = 0; i < 5; i++) S.receiving.push({ id: 'rw' + i, site: S.site, status: 'open' });
    S.requests = (S.requests || []).concat([{ id: 'rq1', site: S.site, status: 'open' }]); SSApp.save(true); });
  await go('#/home');
  const needs = await page.locator('main .needs li').allInnerTexts();
  const ci = needs.findIndex(x => /^Close the store/.test(x));
  ok(!/^Close the store/.test(needs[0] || ''), '"Close the store" is not first on a day nobody clocked in: ' + JSON.stringify(needs.map(x => x.slice(0, 30))));
  if (ci >= 0) ok(ci === needs.length - 1, 'it goes last');
  const more = page.locator('main details.needmore');
  if (await more.count()) {
    const sum = more.locator('summary');
    ok(/^\d+ more$/.test(await sum.innerText()), 'folded: "N more"');
    await sum.click(); await page.waitForTimeout(200);
    ok(await sum.innerText() === 'Show fewer', 'open: "Show fewer"');
    await go('#/home');
    ok(await page.locator('main details.needmore').evaluate(e => e.open), 'it stays open after coming back to Today');
  } else ok(false, 'expected a "more" fold on Needs you');
  await page.clock.setSystemTime(new Date('2026-12-24T12:00:00'));

  // ---------- 3, 4. signed in (stubbed server): Backups, Recent changes, Team voice ----------
  let backup = null;
  await page.exposeFunction('w7Backup', () => backup);
  const live = () => page.evaluate(() => { window.__demo = SSApp.demo; window.__sb = SSApp.sb; window.__role = SSApp.myRole;
    const stub = () => new Proxy(function () {}, { get: (t, k) => k === 'then' ? undefined : stub(), apply: () => stub() });
    const res = async n => n === 'safekeep_status' ? { data: await window.w7Backup() } : n === 'audit_recent' ? { data: [
      { tbl: 'store_facts', ref: 'main:money.margin_target', actor: 'db:postgres', op: 'update', at: new Date().toISOString(), fields: ['margin_target'] },
      { tbl: 'app_docs', ref: 'shifts', actor: 'owner@test.local', op: 'update', note: 'big removal', at: new Date().toISOString() }] }
      : n === 'doc_history_keys' ? { data: [] } : { error: { message: 'Could not find the function public.' + n + ' in the schema cache' } };
    SSApp.demo = false; SSApp.myRole = 'owner'; SSApp.sb = new Proxy({}, { get: (t, k) => k === 'rpc' ? (n => res(n)) : stub() }); });
  const unlive = () => page.evaluate(() => { SSApp.demo = window.__demo; SSApp.sb = window.__sb; SSApp.myRole = window.__role; });
  await live();
  await go('#/safety'); await page.waitForTimeout(600);
  const bc = () => page.locator('main .card', { has: page.locator('h2:text-is("Backups")') }).first();
  let bt = await bc().innerText();
  ok(/The app can't back up by itself yet/.test(bt) && await bc().locator('button', { hasText: 'Download a copy now' }).count() === 1, 'no backups: one plain line and Download a copy now');
  ok(!/Supabase|GitHub|docs\/|secrets/.test(bt), 'no tool names or paths showing: ' + bt.replace(/\s+/g, ' ').slice(0, 200));
  // w23 (a05): the tech steps moved off this screen, to Finish setup > For whoever set up your app (owner2-w23-test.js)
  ok(await bc().locator('details summary', { hasText: 'For whoever set up your app' }).count() === 0 && await page.evaluate(() => (SSApp.techNotes || []).some(x => x.t === 'Nightly backups')), 'the tech steps sit under Finish setup > "For whoever set up your app"');
  const rc = await page.locator('main .card', { has: page.locator('h2:text-is("Recent changes")') }).first().innerText();
  ok(!/db:postgres|main:money\.margin_target|margin_target/.test(rc) && /Money: margin target/.test(rc) && /a setup step/.test(rc), 'Recent changes in plain words: ' + rc.replace(/\s+/g, ' ').slice(0, 220));
  ok(/a lot was taken out of Schedule and clock/.test(rc) && /See it and put it back/.test(rc), 'a big removal says what was removed, with a link');
  await shot('owner-w7-safety');
  backup = { last_backup: { at: new Date('2026-12-24T02:00:00').toISOString(), tables: 30, rows_n: 1200, files: 4 } };
  await go('#/safety'); await page.waitForTimeout(600);
  bt = await bc().innerText();
  ok(/Backed up last night ✓/.test(bt) && !/tables|records,/.test(bt), 'working: "Backed up last night ✓": ' + bt.replace(/\s+/g, ' ').slice(0, 120));
  await go('#/teamvoice'); await page.waitForTimeout(800);
  t = await main();
  ok(/Team voice is not on yet\. It lets your team send you ideas/.test(t) && !/needs one database update from the owner/.test(t), 'Team voice: the owner gets what it does and who turns it on');
  ok(await page.locator('main a.voiceon[href="#/golive"]').count() > 0, 'with a Finish setup button');
  await page.evaluate(() => { SSApp.state().tier = 'staff'; }); await go('#/teamvoice'); await page.waitForTimeout(800);
  t = await main();
  ok(!/You turn it on/.test(t) && await page.locator('main a.voiceon').count() === 0, 'staff do not get the owner\'s words or button');
  await page.evaluate(() => { SSApp.state().tier = 'owner'; });
  await unlive();

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
