// Run: node tests/staff-w10-test.js [screenshot folder]
// Staff fixes from bot wave 10 (Dec 25; zv332, zv338; council r127 F), in the demo app:
//   1. a cash refund by a clerk who isn't cash-trained names who to fetch; the register steps match the answer
//   2. a manager on Need a decision? sees what they may approve, a "Sent to the owner" line, no "Don't give it yet"
//   3. the owner's settings (limits, I'm away, who's in charge) are not shown to a manager, and a save is refused
//   4. "Ask the app": the home ask line says so, and an answer it can't give offers "Send this to the owner"
//   5. Changes lists shift adds and sick records
//   6. "Who is sick?" lists people with no shift today; the out-sick form starts on today
//   7. the PIN screen tiles keep their order when someone clocks in
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); process.exit(0); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('dialog', d => d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => { SSShifts.ensure(); if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, x]) => { SSApp.state().tier = t; location.hash = '#/x'; location.hash = x; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const lastToast = () => page.evaluate(() => { const l = [...document.querySelectorAll('.toast')]; return l.length ? l[l.length - 1].textContent : ''; });
  const today = await page.evaluate(() => SSApp.isoDay(new Date()));
  await page.evaluate(() => { const S = SSApp.state(); S.handbook = S.handbook || {}; const hb = (S.handbook[S.site] = S.handbook[S.site] || {});
    hb.awayLog = []; hb.away = Object.assign({}, hb.away, { on: false, lim: Object.assign({}, (hb.away || {}).lim, { refund: 25 }) }); SSApp.save(true); });
  const answer = async pairs => { for (const [g, v] of pairs) await page.locator('main [aria-label="' + g + '"] button', { hasText: v }).first().click(); await page.waitForTimeout(150); };
  const fullCash = [['Did they buy it here?', 'Yes'], ['How is it?', 'Like new or unopened'], ['When did they buy it?', 'In the last 30 days'], ['Proof they bought it here?', 'Receipt, or I found it under their name'], ['How did they pay?', 'Cash']];

  // ---------- 1. cash refund: who to fetch ----------
  const drawerOn = await page.evaluate(() => SSApp.drawerOn());
  if (drawerOn) {
    await go('staff', '#/till');
    await page.evaluate(() => { const S = SSApp.state(); S.till.trained = {}; S.till.sites[S.site].sessions = []; SSApp.save(true); });
    await go('staff', '#/away/refund');
    ok(await page.evaluate(() => SSApp.cashRefundBlock()) === 'train', 'a clerk who is not cash-trained is blocked from the drawer ("train")');
    await answer(fullCash);
    let t = await page.locator('main .cashfetch').innerText().catch(() => '');
    // wave 12 (a11): under the limit the clerk hands over the cash (no "get a manager" beside "yours to decide")
    ok(/^You hand over the cash from the register yourself\.$/.test(t.trim()), 'full cash refund, not trained: one line, you hand it over: ' + t);
    const steps = await page.locator('main .regsteps').innerText();
    ok(/refund it in cash/.test(steps) && !/store credit/.test(steps), 'the register steps are for a cash refund only: ' + steps);
    await shot('staff-w10-cash');
    await page.evaluate(() => { const S = SSApp.state(); S.till.trained[SSApp.me()] = new Date().toISOString(); SSApp.save(true); });
    ok(await page.evaluate(() => SSApp.cashRefundBlock()) === 'count' && /Count the drawer in first/.test(await page.evaluate(() => SSApp.refundCashSay())), 'trained but nobody counted in: count the drawer in first');
    await page.evaluate(() => { const S = SSApp.state(); delete S.till.trained[SSApp.me()]; SSApp.save(true); });
    await answer([['How is it?', 'Looks read or used']]);
    const st2 = await page.locator('main .regsteps').innerText();
    ok(/store credit/.test(st2) && !(await page.locator('main .cashfetch').count()), 'store credit: the store-credit steps, no cash line');
  } else ok(true, 'drawer is off in the demo: cash checks skipped');

  // ---------- 2. a manager on Need a decision? ----------
  await go('manager', '#/away/refund');
  let t = await main();
  ok(/You're a manager: up to \$25\.00 is yours to approve/.test(t), 'manager: told what they may approve');
  await answer(fullCash.slice(0, 4).concat([['How did they pay?', 'Card']]));
  t = await main();
  ok(!/Don't give it yet/.test(t), 'no "Don\'t give it yet" next to "yours to decide"');
  await page.locator('main input[aria-label="Amount in dollars"]').fill('12'); await page.waitForTimeout(150);
  await page.locator('main button', { hasText: 'Check and tell the owner' }).click(); await page.waitForTimeout(500);
  ok(/Sent to the owner's list at/.test(await page.locator('main .sentok').first().innerText().catch(() => '')), 'after Check and tell the owner: "Sent to the owner\'s list at ..."');
  await shot('staff-w10-mgr');

  // ---------- 3. the owner's settings ----------
  await go('manager', '#/away');
  t = await main();
  ok(/What you can approve yourself/.test(t) && /\$25\.00/.test(t), 'manager: "What you can approve yourself" with the limits');
  ok(!(await page.locator('main button', { hasText: 'Save limits' }).count()) && !/Going away\?/.test(t), 'manager: no limits form, no I\'m away form');
  ok(/with or without a receipt/.test(t), 'the refund limit says it counts with or without a receipt');
  await go('owner', '#/away');
  ok(await page.locator('main button', { hasText: 'Save limits' }).count() === 1, 'the owner still has Save limits');
  // a form left on screen when the level changes: the save is refused
  await page.evaluate(() => { SSApp.state().tier = 'manager'; const f = [...document.querySelectorAll('main form')].find(x => /Save limits/.test(x.textContent)); f.querySelector('input[name=refund]').value = '900'; f.requestSubmit(); });
  await page.waitForTimeout(300);
  ok(/Only the owner can change these/.test(await lastToast()) && await page.evaluate(() => { const S = SSApp.state(); return S.handbook[S.site].away.lim.refund; }) === 25, 'a non-owner save is refused, the limit stays $25');
  const sql = fs.readFileSync(path.join(ROOT, 'supabase/secure.sql'), 'utf8');
  ok(/new\.key = 'handbook'[\s\S]{0,900}- 'away'/.test(sql), 'secure.sql: the server keeps the owner\'s away settings on anyone else\'s save');

  // ---------- 4. Ask the app ----------
  await go('staff', '#/home');
  ok(await page.locator('form.askline[aria-label="Ask the app"]').count() === 1, 'home ask line is labelled "Ask the app"');
  const r = await page.evaluate(async () => { SSApp.state().tier = 'staff'; const x = await SSJune.answer('can i give a customer my old umbrella from the zorblax shelf'); return { t: x.t, acts: (x.acts || []).map(a => a[0]) }; });
  ok(r.acts.includes('Send this to the owner'), 'an answer the app lacks offers "Send this to the owner": ' + r.acts.join(', '));
  await page.evaluate(async () => { const x = await SSJune.answer('can i give a customer my old umbrella from the zorblax shelf'); const a = x.acts.find(y => y[0] === 'Send this to the owner'); a[1](); });
  await page.waitForTimeout(900);
  ok(/zorblax/.test(await page.evaluate(() => [...document.querySelectorAll('main textarea, main input')].map(e => e.value).join(' '))), 'I need the owner opens with their words filled in');

  // ---------- 6. who is sick, with no shift today ----------
  await page.evaluate(d => { const s = SSApp.state(); s.shifts.sched[s.site] = (s.shifts.sched[s.site] || []).filter(x => x.date !== d); s.shifts.sched[s.site].push({ id: 'w10a', date: d, start: '10:00', end: '15:00', who: 'Alex (sample)' });
    s.shifts.away = {}; s.shifts.log = {}; SSApp.save(true); }, today);
  await go('manager', '#/schedule/cover');
  let card = await page.locator('#sched-cover').innerText();
  ok(/Alex is sick \(10am to 3pm\)/.test(card) && /Sam is sick \(no shift today\)/.test(card), 'Who is sick? lists people with no shift today too');
  await page.locator('#sched-cover button', { hasText: 'Sam is sick (no shift today)' }).click(); await page.waitForTimeout(800);
  ok(await page.evaluate(d => { const s = SSApp.state(); return (s.shifts.away[s.site] || []).some(x => x.who === 'Sam (sample)' && x.date === d && x.why === 'sick'); }, today), 'Sam\'s sick day is saved');
  card = await page.locator('#sched-cover').innerText();
  ok(/Sam is out sick today/.test(card) && !/Sam: cover|Add Sam/.test(card), 'then: who covers (Sam is not offered to cover)');
  await page.locator('#sched-cover .list button').first().click(); await page.waitForTimeout(800);
  ok(/covers/.test(await lastToast()), 'a cover is added: ' + await lastToast());
  await go('manager', '#/timesheets');
  ok(await page.evaluate(d => { const i = document.querySelector('main .awayform input[type=date]'); return i && i.value === d; }, today), 'the out-sick form starts on today');

  // ---------- 5. Changes ----------
  await go('owner', '#/changes', 1200);
  t = await main();
  ok(/Marked Sam out sick/.test(t), 'Changes lists the sick record');
  ok(/Added .+ to cover/.test(t), 'Changes lists the cover shift added');

  // ---------- 7. PIN tiles keep their order ----------
  await page.evaluate(d => { const S = SSApp.state(); localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null;
    (S.shifts.punches[S.site] || []).forEach(p => { if (!p.out) p.out = p.in; }); SSApp.save(true); }, today);
  await go('owner', '#/home', 1200);
  const before = await page.locator('main .whotile b').allInnerTexts();
  await page.evaluate(() => { const S = SSApp.state(), t = S.shifts.team[S.site], p = t.find(x => !/Alex|Owner/.test(x.n) && x.tier !== 'owner') || t[t.length - 1];
    S.shifts.punches[S.site].push({ id: 'w10p', who: p.n, pid: p.id, in: new Date().toISOString() }); SSApp.save(true); });
  await go('owner', '#/home', 1200);
  const after = await page.locator('main .whotile b').allInnerTexts();
  ok(before.length > 2 && before.join('|') === after.join('|'), 'clocking in does not move a name: ' + after.join(', '));

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
