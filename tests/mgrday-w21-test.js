// Run: node tests/mgrday-w21-test.js [screenshot folder]
// Round 21 manager shortcuts and a clearer schedule, from anchor 10 bots a01, a04, a06, a07, a08, a09 (Dec 27), in the demo:
//   1. Need a decision? is an everyday button on a manager's Today; Store rules starts with the money limits in one line
//   2. Today "Nobody on the schedule today" with clock-ins last week: the "Start this week from last week's clock-ins" button
//   3. Today's sales list has Cash and Card columns; the weekly summary says "How people paid this week: cash $X · card $Y"
//   4. Time off tells: "Approved: you're off Tue Dec 29 (10 AM to 4 PM). From <manager>." (the optional line stays)
//   5. Add a shift has no Day dropdown: the day boxes are the days, with one ticked to start
//   6. Time off, Mark out sick and Give to have Undo on their message: the shift comes back as it was, the Tell offer goes
//   7. View as leaves out levels above the signed-in person's own
//   8. time fixes read "Clock-out added: 5:00 PM (was missing)" and "Clock-in changed: 9:00 AM → 9:15 AM"
//   9. Team: a staff row with a PIN says "PIN set ✓" (never the PIN)
//  10. Schedule: days with nobody on say "No shifts yet."
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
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
  await page.clock.install({ time: new Date('2026-12-28T10:00:00') }); // a Monday
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const main = () => page.locator('main').innerText();
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
  const set = (fn, arg) => page.evaluate(fn, arg);
  const sched = () => page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site]; });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const me = await page.evaluate(() => { SSApp.state().tier = 'manager'; return SSShifts.meName().replace(' (sample)', ''); });

  // ---------- 1. Need a decision? on Today; money limits on Store rules ----------
  await go('#/home');
  const daily = page.locator('main section.areagroup[aria-label="Every day"]');
  ok(/Need a decision\?/.test(await daily.innerText().catch(() => '')), '1. a manager\'s Every day buttons have Need a decision?');
  await go('#/home', 'owner');
  ok(!/Need a decision\?/.test(await daily.innerText().catch(() => '')), '1. the owner\'s Every day buttons stay as they were');
  await go('#/rules');
  const lim = (await page.locator('main .limitsline').innerText().catch(() => '')).replace(/\s+/g, ' ');
  ok(/^Money limits: refunds up to \$25\.00 · discounts up to 10% · making it right up to \$15\.00\./.test(lim), '1. Store rules starts with the limits in one line: ' + lim);

  // ---------- 2. Today: nobody scheduled, people clocked in last week ----------
  await set(() => { const S = SSApp.state(), site = S.site, alex = S.shifts.team[site].find(p => /^Alex/.test(p.n));
    S.shifts.sched[site] = (S.shifts.sched[site] || []).filter(s => s.date < '2026-12-27' || s.date > '2027-01-02');
    S.shifts.punches[site] = [{ id: 'w21p1', pid: alex.id, who: alex.n, in: new Date('2026-12-21T10:07:00').toISOString(), out: new Date('2026-12-21T15:52:00').toISOString(), brk: 0 }];
    S.shifts.away = {}; SSApp.save(true); });
  await go('#/home');
  const wl = page.locator('main .workingline');
  ok(/Nobody scheduled yet/.test(await wl.innerText().catch(() => '')) && await wl.locator('.fromclock button', { hasText: 'Start this week from last week\'s clock-ins' }).count() === 1, '2. Today\'s "Nobody on the schedule today" has the Start this week button');
  await shot('mgrday-today');
  await wl.locator('.fromclock button').click(); await page.waitForTimeout(300); await wl.locator('.fromclockask button.fromclockyes').click(); await page.waitForTimeout(800); // w25: a list first
  let L = (await sched()).filter(s => s.date >= '2026-12-27' && s.date <= '2027-01-02');
  ok(L.length === 1 && L[0].date === '2026-12-28' && L[0].start === '10:00' && /Added 1 shift/.test(await toasts()), '2. it makes the same shift as on Schedule (' + L.map(s => s.date + ' ' + s.start).join(', ') + ')');
  ok(/Working today: Alex 10am/.test(await page.locator('main .workingline').innerText().catch(() => '')), '2. Today then says who works today');

  // ---------- 3. cash and card ----------
  await set(() => { const S = SSApp.state(), site = S.site;
    S.setup[site] = Object.assign({}, S.setup[site], { pos: 'none' });
    S.cashflow = S.cashflow || {}; S.cashflow[site] = Object.assign({}, S.cashflow[site], { days: {
      '2026-12-21': { total: 300, cash: 100, card: 200, tax: 15, at: '2026-12-21T20:00:00Z' },
      '2026-12-22': { total: 200, cash: 50.5, card: 149.5, tax: 10, at: '2026-12-22T20:00:00Z' },
      '2026-12-23': { total: 100, tax: 5, at: '2026-12-23T20:00:00Z' } } });
    SSApp.save(true); });
  await go('#/sales');
  const head = await page.locator('main table.t thead').last().innerText().catch(() => '');
  ok(/Total\s*Cash\s*Card\s*Refunds/i.test(head), '3. Today\'s sales list has Cash and Card columns (' + head.replace(/\s+/g, ' ') + ')');
  const row22 = await page.locator('main table.t tbody tr', { hasText: 'Dec 22' }).last().innerText().catch(() => '');
  ok(/\$200\.00\s+\$50\.50\s+\$149\.50/.test(row22), '3. a day shows its cash and card (' + row22.replace(/\s+/g, ' ') + ')');
  await go('#/week/2026-12-20', 'owner'); await page.waitForTimeout(1500);
  const wk = await main();
  ok(/How people paid this week: cash \$150\.50 · card \$349\.50 \(2 days with cash and card typed\)\./.test(wk), '3. the weekly summary says how people paid (' + ((wk.match(/How people paid[^\n]*/) || [''])[0]) + ')');

  // ---------- 4 and 6. Time off: the note, and Undo ----------
  const tue = () => page.locator('.grid.g3 > .card').filter({ has: page.locator('h3', { hasText: /^Tue Dec 29/ }) });
  const S1 = { id: 'w21s', date: '2026-12-29', start: '10:00', end: '16:00', who: 'Alex (sample)', pos: 'Front' };
  await set(s => { const S = SSApp.state(); S.shifts.sched[S.site] = [s]; S.shifts.away = {}; S.shifts.tell = {}; SSApp.save(true); }, S1);
  await go('#/schedule');
  await tue().locator('button.outoff').click(); await page.waitForTimeout(700);
  ok(await page.locator('.toast button', { hasText: 'Undo' }).count() === 1 && await page.locator('.toast button', { hasText: 'Tell Alex' }).count() === 0 && await tue().locator('button.shifttell', { hasText: 'Tell Alex' }).count() === 1, '6. Time off\'s message has Undo; Tell Alex is on the shift (anchor 22: one Tell): ' + await toasts());
  await shot('mgrday-timeoff');
  await page.locator('.toast button', { hasText: 'Undo' }).click(); await page.waitForTimeout(700);
  let st = await page.evaluate(() => { const S = SSApp.state(); return { sh: S.shifts.sched[S.site], away: (S.shifts.away[S.site] || []).length }; });
  ok(JSON.stringify(st.sh) === JSON.stringify([S1]) && st.away === 0, '6. Undo puts the shift back exactly, and the time-off record goes');
  ok(await page.locator('main .tellcard button.tellbtn').count() === 0, '6. Undo takes back the Tell offer');
  // again, and send it
  await tue().locator('button.outoff').click(); await page.waitForTimeout(700);
  await page.locator('main .tellcard input.tellextra').fill('Enjoy');
  await page.locator('main .tellcard button.tellbtn', { hasText: 'Tell Alex' }).click(); await page.waitForTimeout(600);
  const note = await page.evaluate(() => { const s = SSApp.state(); return (((s.shifts.tell || {})[s.site] || [])[0] || {}).text || ''; });
  ok(note === 'Approved: you\'re off Tue Dec 29 (10 AM to 4 PM). Enjoy. From ' + me + '.', '4. the note says it was a yes: ' + note);
  // Give to, then Undo
  await tue().locator('select.givepick').selectOption('Sam (sample)'); await page.waitForTimeout(700);
  ok(/^Saved: Sam/.test(await toasts()) && await page.locator('.toast button', { hasText: 'Undo' }).count() === 1 && await page.locator('.toast button', { hasText: 'Tell Sam' }).count() === 0, '6. Give to\'s message has Undo (Tell Sam is on the shift, anchor 22)');
  await page.locator('.toast button', { hasText: 'Undo' }).click(); await page.waitForTimeout(700);
  st = await page.evaluate(() => { const S = SSApp.state(); return S.shifts.sched[S.site][0]; });
  ok(st.who === null && st.out && st.out.who === 'Alex (sample)' && await page.locator('main .tellcard button.tellbtn', { hasText: 'Tell Sam' }).count() === 0, '6. Undo makes it the open shift again (Alex still off), with no Tell Sam');
  // Mark out sick, then Undo
  await set(s => { const S = SSApp.state(); S.shifts.sched[S.site] = [s]; S.shifts.away = {}; SSApp.save(true); }, S1);
  await go('#/schedule');
  await tue().locator('button.outsick').click(); await page.waitForTimeout(700);
  await page.locator('.toast button', { hasText: 'Undo' }).click(); await page.waitForTimeout(700);
  st = await page.evaluate(() => { const S = SSApp.state(); return { sh: S.shifts.sched[S.site], away: (S.shifts.away[S.site] || []).length }; });
  ok(JSON.stringify(st.sh) === JSON.stringify([S1]) && st.away === 0, '6. Mark out sick has Undo too, and it puts everything back');

  // ---------- 5. Add a shift: the day boxes are the days ----------
  const f = page.locator('form', { has: page.locator('h2', { hasText: 'Add a shift' }) });
  const ticked = () => f.locator('input[name=rep]:checked').evaluateAll(l => l.map(x => x.value));
  ok(await f.locator('select[name=date]').count() === 0 && await f.locator('input[name=rep]').count() === 7, '5. no Day dropdown; 7 day boxes');
  ok(JSON.stringify(await ticked()) === '[]', '5. no day is ticked to start (w23) (' + (await ticked()).join(',') + ')');
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(500);
  ok(/Tick a day for the shift first/.test(await toasts()), '5. nothing ticked: it asks for a day');
  await f.locator('input[name=rep][value="2026-12-31"]').check();
  await f.locator('input[name=start]').fill('09:00'); await f.locator('input[name=end]').fill('13:00');
  await f.locator('select[name=who]').selectOption('Sam (sample)');
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(700);
  L = (await sched()).filter(s => s.who === 'Sam (sample)');
  ok(L.length === 1 && L[0].date === '2026-12-31' && JSON.stringify(await ticked()) === '[]', '5. one box ticked adds that day; the boxes clear after (w23)');
  await shot('mgrday-addshift');

  // ---------- 10. "No shifts yet." ----------
  ok(/Nobody yet: /.test(await page.locator('main .covered').innerText().catch(() => '')), '10. the coverage line names the days with nobody on ("Nobody yet: …", kept from weekfix)');

  // ---------- 7. View as ----------
  const opts = () => page.$$eval('#tierSel option', os => os.map(o => o.value));
  const all = await opts();
  await page.evaluate(() => { SSApp.myRole = 'manager'; SSApp.state().tier = 'manager'; SSApp.fillSwitchers(); });
  const mine = await opts();
  ok(all.includes('owner') && !mine.includes('owner') && mine.includes('manager') && mine.includes('staff'), '7. signed in as a manager, View as leaves Owner out (' + mine.join(',') + ')');
  await page.evaluate(() => { delete SSApp.myRole; SSApp.fillSwitchers(); });

  // ---------- 8. time fix wording ----------
  const lines = await page.evaluate(() => {
    const at = s => new Date(s).toISOString(), F = SSShifts.fixText;
    return [F({ in: at('2026-12-26T09:00:00'), out: at('2026-12-26T17:00:00'), edits: [{ was: { in: at('2026-12-26T09:00:00'), out: null }, by: 'Max', at: at('2026-12-27T10:00:00'), why: 'forgot' }] })[0],
      F({ in: at('2026-12-26T09:15:00'), out: at('2026-12-26T17:00:00'), edits: [{ was: { in: at('2026-12-26T09:00:00'), out: at('2026-12-26T17:00:00') }, by: 'Max', at: at('2026-12-27T10:00:00') }] })[0]];
  });
  ok(/^Clock-out added: 5:00\sPM \(was missing\), by Max, Dec 27: forgot$/.test(lines[0]), '8. ' + lines[0]);
  ok(/^Clock-in changed: 9:00\sAM → 9:15\sAM, by Max, Dec 27$/.test(lines[1]), '8. ' + lines[1]);

  // ---------- 9. PIN set on a staff row ----------
  await set(() => { const S = SSApp.state(); S.shifts.team[S.site].forEach(p => { if (/^Sam/.test(p.n)) p.pinHash = 'x1'; else if (p.tier !== 'owner') delete p.pinHash; }); SSApp.save(true); });
  await go('#/team');
  const sam = page.locator('main .item', { has: page.locator('b', { hasText: /^Sam/ }) }).first();
  const samT = await sam.innerText().catch(() => '');
  ok(/PIN set ✓/.test(samT) && !/x1/.test(samT), '9. Sam\'s row says "PIN set ✓", and no PIN');
  const alexT = await page.locator('main .item', { has: page.locator('b', { hasText: /^Alex/ }) }).first().innerText().catch(() => '');
  ok(/No PIN yet/.test(alexT), '9. a row with no PIN says "No PIN yet"');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
