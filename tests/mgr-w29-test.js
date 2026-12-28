// Run: node tests/mgr-w29-test.js [screenshot folder]
// Round 29 manager and owner day, from anchor 17 bots a05, a06, a08 and a09 (Sun Dec 27), in the demo app:
//   1. Ask: "leaving this tablet at the counter for staff, hide my money stuff" is Store mode, never the shooter lesson;
//      a lone "hide" never pulls an emergency answer; real emergency words still do. "Closest screens:" has its buttons
//      right under it.
//   2. Owner's list: an over-limit return reads "Asked: ... (over the $25.00 limit), not given yet"
//   3. Tell everyone their new shifts: a cover note stays as sent (no "(replaced)"); an older weekly note is replaced;
//      a person with no login shows "No login: ..." and Copy
//   4. Sick cover: after the pick, "✓ 1. Alex is out sick today. 2. Who covers?"
//   5. Return over the limit: the Send button is in view after "Check and tell the owner"
//   6. Today: "Nobody on the schedule today" and the new-shifts line are two lines
//   7. Drawer counts: "Give the same reason for all N days" (one record per day); "and N earlier worked days never counted ›"
//   8. Stock > Shopify: no "null" under Learn this
//   9. Short notice: said for a repeat-days add, a single add and a changed time inside 14 days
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
  await page.clock.install({ time: new Date('2026-12-27T09:00:00') }); // a Sunday
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const set = (fn, arg) => page.evaluate(fn, arg);
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const ask = (tier, q) => page.evaluate(async ([t, q]) => { SSApp.state().tier = t; const r = await SSJune.answer(q); return { t: r.t, acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : (a[1] && a[1].href) || 'fn']), list: (r.list || []).map(x => x.t), first: !!r.actsFirst }; }, [tier, q]);
  const reset = () => set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.tell = {}; s.shifts.log = {}; s.shifts.tellWk = {}; s.shifts.punches[s.site] = [];
    if (s.pay && s.pay.people) Object.values(s.pay.people).forEach(p => { delete p.email; }); sessionStorage.removeItem('ss-tellq'); SSApp.save(true); });
  const login = n => set(([who]) => { const s = SSApp.state(), p = s.shifts.team[s.site].find(x => x.n === who); const pay = s.pay || (s.pay = {}); pay.people = pay.people || {};
    (pay.people[p.id] = pay.people[p.id] || {}).email = 'x' + p.id + '@example.com'; SSApp.save(true); }, [n]);
  const scary = /shoot|gun|fight/i;

  // ---------- 1. Ask ----------
  await step('1', async () => {
    await go('#/home', 'owner');
    let r = await ask('owner', 'I\'m leaving this tablet at the counter for staff. How do I hide my money stuff?');
    ok(/Store mode/.test(r.t) && r.acts.some(a => a[1] === '#/kiosk') && !scary.test(r.t + r.list.join(' ')), '1. the a06 question is Store mode: ' + r.t.split('\n')[0]);
    r = await ask('manager', 'how do I hide the sales numbers from staff');
    ok(/Store mode/.test(r.t), '1. "hide the sales numbers from staff" is Store mode for a manager');
    for (const q of ['how do I hide my money stuff', 'where can I hide the gift wrap', 'hide']) {
      r = await ask('owner', q);
      ok(!scary.test(r.t + ' ' + r.list.join(' ')), '1. "' + q + '" has no emergency answer: ' + (r.t + ' | ' + r.list.join(', ')).slice(0, 90));
    }
    r = await ask('owner', 'someone has a gun');
    ok(/^🚨/.test(r.t) && r.acts.some(a => a[1] === 'tel:911'), '1. "someone has a gun" still gets the emergency answer');
    r = await ask('owner', 'where do I hide if someone is shooting');
    ok(r.list.some(t => /shooting/i.test(t)) || /911/.test(r.t), '1. a real shooting question still finds the lesson');
    r = await ask('owner', 'what is the airspeed velocity of a swallow at the counter');
    ok(!/Closest screens:/.test(r.t) || r.first, '1. "Closest screens:" puts its buttons first: ' + r.t.slice(0, 60));
    // the bubble: buttons right under "Closest screens:", the handbook hits after them
    await page.evaluate(() => { const b = document.querySelector('.junelog'); if (b) b.scrollIntoView(); });
  });

  // ---------- 2. owner's list wording ----------
  await step('2', async () => {
    await set(() => { const s = SSApp.state(); s.handbook = s.handbook || {}; const hb = s.handbook[s.site] = s.handbook[s.site] || {}; hb.away = hb.away || {}; hb.awayLog = [
      { id: 'w29r', at: new Date().toISOString(), by: 'Alex (sample)', sit: 'refund', seen: false, amt: 42.5, note: '', ok: false, lim: 25, how: 'full', paid: 'card', res: 'Full refund to their card', ans: '' }]; SSApp.save(true); });
    await go('#/away', 'owner');
    const t = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    ok(/Asked: full refund to their card \$42\.50 \(over the \$25\.00 limit\), not given yet/.test(t), '2. "Asked: full refund to their card $42.50 (over the $25.00 limit), not given yet"');
    ok(!/Full refund to their card: \$42\.50/.test(t) && !/over limit ·/.test(t), '2. no "Full refund ... ⚠ over limit" before anyone decided');
    await set(() => { const s = SSApp.state(); s.handbook[s.site].awayLog = []; SSApp.save(true); });
  });

  // ---------- 3, 4. Sick cover, then Tell everyone ----------
  await step('3', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w29k', date: '2026-12-27', start: '12:00', end: '17:00', who: 'Alex (sample)' }, { id: 'w29m', date: '2026-12-28', start: '10:00', end: '14:00', who: 'Sam (sample)' }]; SSApp.save(true); });
    await go('#/schedule/cover');
    await page.locator('#sched-cover .sickpick button', { hasText: 'Alex' }).first().click(); await page.waitForTimeout(800);
    const done1 = page.locator('#sched-cover .sickdone');
    ok(await done1.count() === 1 && /^✓ 1\. Alex is out sick today\.\s+2\. Who covers\?/.test((await done1.innerText()).trim()), '4. step 1 done and "2. Who covers?": ' + (await done1.innerText().catch(() => '')).trim());
    ok(await page.locator('#sched-cover .sickpick').count() === 0, '4. the "1. Who is sick?" pick is gone');
    await shot('mgr-w29-sick');
    await page.locator('#sched-cover button', { hasText: /Sam.*cover/ }).first().click(); await page.waitForTimeout(800);
    await login('Sam (sample)');
    await page.locator('main .tellcard input.tellextra[aria-label^="Add a line for Sam"]').fill('Thanks for covering.');
    await page.locator('main .tellcard button.tellbtn', { hasText: 'Tell Sam' }).click(); await page.waitForTimeout(700);
    await page.locator('main .tellcard button.tellbtn', { hasText: 'Tell Alex' }).click(); await page.waitForTimeout(700);
    // an older weekly note for Sam, then Tell everyone
    await set(() => { const s = SSApp.state(), p = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)');
      s.shifts.tell[s.site].push({ id: 'w29old', to: p.n, pid: p.id, text: 'Schedule change: your shifts for the week of Dec 27: Mon 9 AM to 1 PM. From Max.', at: new Date(Date.now() - 36e5).toISOString(), by: 'Max', days: ['2026-12-28'], wk: '2026-12-27' });
      s.shifts.tellWk[s.site] = { '2026-12-27': { at: new Date().toISOString() } }; SSApp.save(true); });
    await go('#/schedule');
    await page.locator('main button.tellall').click(); await page.waitForTimeout(800);
    await go('#/schedule');
    await page.locator('main details.tellsent summary').click(); await page.waitForTimeout(200);
    const lis = await page.locator('main details.tellsent li').allInnerTexts();
    const cover = lis.find(t => /Thanks for covering/.test(t)) || '', old = lis.find(t => /Mon 9 AM to 1 PM/.test(t)) || '';
    ok(cover && !/replaced|changed later/.test(cover), '3. the cover note stays as sent: ' + cover.replace(/\s+/g, ' ').slice(0, 90));
    ok(/\(replaced\)/.test(old), '3. the older weekly note is replaced');
    const alex = lis.find(t => /^Alex/.test(t)) || '';
    ok(/No login: (shows on the store tablet only|text or tell them) · Copy/.test(alex.replace(/\s+/g, ' ')) && !/Not seen yet/.test(alex), '3. Alex has no login: "No login ... · Copy": ' + alex.replace(/\s+/g, ' ').slice(-70));
    ok(lis.filter(t => /^Sam/.test(t)).every(t => /Not seen yet|Seen/.test(t)), '3. Sam (login) still shows Not seen yet');
    const wk = await page.evaluate(() => { const s = SSApp.state(); return (s.shifts.tell[s.site] || []).find(n => n.wk && /^Sam/.test(n.to) && n.id !== 'w29old'); });
    ok(wk && /Sun 12 PM to 5 PM \(covering for Alex\)/.test(wk.text), '3. the weekly note keeps "(covering for Alex)": ' + (wk ? wk.text : 'none'));
    await shot('mgr-w29-tell');
  });

  // ---------- 5. Send in view ----------
  await step('5', async () => {
    await go('#/away/refund', 'staff');
    await page.fill('main input[aria-label="Amount in dollars"]', '42.50'); await page.waitForTimeout(150);
    await page.evaluate(() => document.querySelectorAll('main .away-ans .seg[role=group]').forEach(g => { if (!g.querySelector('[aria-pressed=true]')) g.querySelector('button').click(); })); // w31: a refund's Check waits for the questions
    await page.locator('main button', { hasText: 'Check and tell the owner' }).click(); await page.waitForTimeout(600);
    const sb = page.locator('main button.sendown');
    const box = await sb.boundingBox();
    ok(box && box.y >= 0 && box.y + box.height <= 844, '5. the Send button is on screen after the check (top ' + (box ? Math.round(box.y) : '?') + ')');
    await shot('mgr-w29-send');
    await set(() => { const s = SSApp.state(); s.handbook[s.site].awayLog = []; SSApp.save(true); });
  });

  // ---------- 6. Today: two lines ----------
  await step('6', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w29t', date: '2026-12-29', start: '10:00', end: '14:00', who: 'Sam (sample)' }]; s.shifts.tellWk[s.site] = { '2026-12-27': { at: new Date().toISOString() } }; SSApp.save(true); });
    await go('#/home', 'manager');
    const wl = page.locator('main .workingline');
    const t = await wl.innerText();
    ok(/Nobody on the schedule today\./.test(t) && await wl.locator('.tellwkline br').count() === 1 && /New shifts this week: staff see them, but nobody was told\. Tell everyone ›/.test(t), '6. two lines: ' + t.replace(/\n/g, ' / ').slice(0, 140));
    ok(!/Staff see these now/.test(t), '6. not run together any more');
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site].push({ id: 'w29u', date: '2026-12-27', start: '10:00', end: '14:00', who: 'Sam (sample)' }); SSApp.save(true); });
    await go('#/home', 'manager');
    ok(!/Nobody on the schedule today/.test(await wl.innerText()), '6. with a shift today: no "Nobody on the schedule today"');
  });

  // ---------- 7. Drawer counts ----------
  await step('7', async () => {
    await reset();
    await set(() => { const S = SSApp.state(); S.till = S.till || {}; S.till.sites = S.till.sites || {}; S.till.sites[S.site] = { float: 150, cap: 300, allow: 5, seeded: true, sessions: [], missFix: {} };
      const p = S.shifts.team[S.site].find(x => x.tier === 'staff'), at = d => new Date(d + 'T10:00:00').toISOString(), out = d => new Date(d + 'T16:00:00').toISOString();
      S.shifts.punches[S.site] = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-26', '2026-12-10', '2026-12-12', '2026-11-28'].map((d, i) => ({ id: 'm' + i, pid: p.id, who: p.n, in: at(d), out: out(d), brk: 0 })); SSApp.save(true); });
    await go('#/drawerlog', 'manager');
    const all = page.locator('main .missedcounts > details.missall');
    ok(await all.count() === 1 && /Give the same reason for all 5 days/.test(await all.locator('summary').innerText()), '7. "Give the same reason for all 5 days"');
    const er = page.locator('main details.missearlier > summary');
    ok(await er.count() === 1 && /^and 3 earlier worked days never counted ›$/.test((await er.innerText()).trim()), '7. "and 3 earlier worked days never counted ›": ' + (await er.innerText().catch(() => '')).trim());
    await er.click(); await page.waitForTimeout(200);
    const months = await page.locator('main details.missearlier .missmonth h3').allInnerTexts();
    ok(months.join('|') === 'December 2026 · 2|November 2026 · 1', '7. the earlier days by month: ' + months.join(', '));
    await shot('mgr-w29-drawer');
    await all.locator('summary').click(); await page.waitForTimeout(200);
    await all.locator('input').fill('Counted on paper, sheets in the office');
    await all.locator('button[type=submit]').click(); await page.waitForTimeout(600);
    const fx = await page.evaluate(() => { const m = SSApp.state().till.sites[SSApp.state().site].missFix; return Object.keys(m).sort().map(d => d + ':' + m[d].length + ':' + m[d][0].why); });
    ok(fx.length === 5 && fx.every(x => /:1:Counted on paper/.test(x)), '7. one reason record per day: ' + fx.join(', '));
    ok(/Added the reason to 5 days/.test(await toasts()), '7. the toast says 5 days');
    ok(await page.locator('main .missday[data-day="2026-12-22"]').count() === 0, '7. the days leave the missing list');
  });

  // ---------- 8. Learn this on Shopify ----------
  await step('8', async () => {
    for (const lvl of ['expert', 'guided']) {
      await page.evaluate(l => SSApp.setHelpLevel && SSApp.setHelpLevel(l), lvl);
      await go('#/shopify', 'manager');
      const t = await page.locator('main .lt-mini, main .learnthis').allInnerTexts();
      ok(t.length >= 1 && t.every(x => !/\bnull\b|\bundefined\b/.test(x)), '8. ' + lvl + ': Learn this has no null: ' + (t[0] || '').replace(/\s+/g, ' ').slice(0, 70));
    }
    await page.evaluate(() => SSApp.setHelpLevel && SSApp.setHelpLevel('expert'));
  });

  // ---------- 9. Short notice ----------
  await step('9', async () => {
    await reset();
    await page.reload(); await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 30000 }); await page.evaluate(() => SSShifts.ensure());
    await go('#/schedule');
    const day = n => page.locator('.grid.g3 > .card').filter({ has: page.locator('h3', { hasText: new RegExp('^' + n) }) });
    const f = page.locator('form', { has: page.locator('h2', { hasText: 'Add a shift' }) });
    // repeat days: Sam Tue + Thu
    await day('Tue Dec 29').locator('button.addonday').click(); await page.waitForTimeout(300);
    await f.locator('button.moredaysbtn').click(); await page.waitForTimeout(200);
    await f.locator('input[name=rep][value="2026-12-31"]').check();
    await f.locator('input[name=start]').fill('15:00'); await f.locator('input[name=end]').fill('20:00');
    await f.locator('select[name=who]').selectOption('Sam (sample)'); await clearToasts();
    await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
    let t = (await toasts()).replace(/\s+/g, ' ');
    ok(/Only 2 days' notice\. Check it works for Sam/.test(t), '9. repeat days (Sam Tue, Thu) say the notice: ' + t.slice(0, 140));
    // a single add for another person
    await day('Sat Jan 2').locator('button.addonday').click(); await page.waitForTimeout(300);
    await f.locator('input[name=start]').fill('10:00'); await f.locator('input[name=end]').fill('14:00');
    await f.locator('select[name=who]').selectOption('Alex (sample)'); await clearToasts();
    await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
    t = (await toasts()).replace(/\s+/g, ' ');
    // w31 (a09): said once a week for each manager, not after every save
    ok(!/notice/.test(t), '9. a second add the same week (Alex Sat) does not say it again (w31)');
    // Sam again on Wednesday: a new day, so it is said again
    await day('Wed Dec 30').locator('button.addonday').click(); await page.waitForTimeout(300);
    await f.locator('select[name=who]').selectOption('Sam (sample)'); await clearToasts();
    await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
    ok(!/notice/.test(await toasts()), '9. a second add for Sam the same week does not say it again (w31)');
    // a changed time
    const tue = day('Tue Dec 29');
    await tue.locator('button', { hasText: /[Cc]hange time/ }).first().click(); await page.waitForTimeout(300);
    await tue.locator('input[name=tend]').fill('19:00'); await clearToasts();
    await tue.locator('.timebox button', { hasText: 'Save' }).click(); await page.waitForTimeout(800);
    ok(!/notice/.test(await toasts()), '9. a changed time the same week does not say it again (w31)');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
function done(){ console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
