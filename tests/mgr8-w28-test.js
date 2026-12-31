// Run: node tests/mgr8-w28-test.js [screenshot folder]
// Round 28 manager and owner day, from anchor 16 bots a05, a06, a08 and a09 (Sun Dec 27), in the demo app:
//   1. "Tell Sam" and "Ask Sam for the time" never say "Sent" when Sam has no login: they say so and give the words
//      to copy. With a login it is "Sent to Sam".
//   2. After the time fix: "Your question to Sam is closed: you added 6 PM." (Sam asked nothing)
//   3. The line typed for Sam is kept per person (a Tell that comes back still has it); a lock clears it
//   4. A sick note with the manager's own line has no second "Feel better."
//   5. Drawer counts: a missing day shows "Add a late count" and "Give a reason" in view
//   6. "Message cleared. Put it back" closes when you go to Today right away
//   7. Owner's Today: "Inbox: ..." at the top opens the Inbox under More on Today
//   8. 2+ worked days with no drawer count: the owner's Today top block and Money > Cash say it, once
//   9. "Open the store: 0 of 7" never on a closed day, and not first on a day with no shifts and nobody in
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
  const boot = async () => {
    await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
    await page.evaluate(() => SSShifts.ensure());
    await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await boot();
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(800); };
  const set = (fn, arg) => page.evaluate(fn, arg);
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const tells = () => page.evaluate(() => { const s = SSApp.state(); return ((s.shifts.tell || {})[s.site] || []).map(n => n.to + '|' + n.text); });
  const reset = () => set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.tell = {}; s.shifts.log = {}; s.shifts.tellWk = {}; s.shifts.punches[s.site] = [];
    if (s.pay && s.pay.people) Object.values(s.pay.people).forEach(p => { delete p.email; }); sessionStorage.removeItem('ss-tellq'); SSApp.save(true); });
  const login = n => set(([who]) => { const s = SSApp.state(), p = s.shifts.team[s.site].find(x => x.n === who); const pay = s.pay || (s.pay = {}); pay.people = pay.people || {};
    (pay.people[p.id] = pay.people[p.id] || {}).email = 'x' + p.id + '@example.com'; SSApp.save(true); }, [n]);
  // Alex is out sick today; Sam covers (the a08 flow)
  const sickCover = async () => {
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w28k', date: '2026-12-27', start: '12:00', end: '17:00', who: 'Alex (sample)' }]; SSApp.save(true); });
    await go('#/schedule/cover');
    await page.locator('#sched-cover .sickpick button', { hasText: 'Alex' }).first().click(); await page.waitForTimeout(800);
    await page.locator('#sched-cover button', { hasText: /Sam.*cover/ }).first().click(); await page.waitForTimeout(800);
  };

  // ---------- 1, 3, 4. Tell after a sick call and a cover ----------
  await step('1', async () => {
    await reset();
    await sickCover();
    const samBox = page.locator('main .tellcard input.tellextra[aria-label^="Add a line for Sam"]');
    const alexBox = page.locator('main .tellcard input.tellextra[aria-label^="Add a line for Alex"]');
    await samBox.fill('Thanks for covering.');
    await alexBox.fill('Feel better, Sam has your shift today.');
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
    ok(await samBox.inputValue() === 'Thanks for covering.', '3. a redraw keeps the line typed for Sam');
    await clearToasts();
    await page.locator('main .tellcard button.tellbtn', { hasText: 'Tell Sam' }).click(); await page.waitForTimeout(700);
    const tt = (await toasts()).replace(/\s+/g, ' ');
    ok(/^Not sent: text it to Sam\. Sam has no login, so the app can't reach them\./.test(tt) && !/Sent to Sam/.test(tt), '1. Sam has no login: not "Sent": ' + tt.slice(0, 90));
    ok(/The words: "You work Sun Dec 27, 12 PM to 5 PM \(covering for Alex\)\. Thanks for covering\. From /.test(tt), '1. the words to copy are there, with the line');
    ok(await page.locator('#toasttray button', { hasText: 'Copy the message' }).count() === 1, '1. a Copy button');
    await shot('mgr8-w28-nologin');
    ok(await alexBox.inputValue() === 'Feel better, Sam has your shift today.', '3. Alex\'s line is still there after Sam\'s send');
    await login('Alex (sample)'); await clearToasts();
    await page.locator('main .tellcard button.tellbtn', { hasText: 'Tell Alex' }).click(); await page.waitForTimeout(700);
    ok(/^Sent to Alex\./.test((await toasts()).trim()), '1. with a login it is "Sent to Alex": ' + (await toasts()).trim().slice(0, 60));
    const alexNote = (await tells()).find(t => /^Alex/.test(t)) || '';
    ok(/Feel better, Sam has your shift today\./.test(alexNote) && (alexNote.match(/Feel better/g) || []).length === 1, '4. one "Feel better" only: ' + alexNote);
    ok(!/sick/i.test(alexNote.replace(/marked out sick/, '')), '4. no health reason added');
  });

  // ---------- 3. kept per person; a lock clears it ----------
  await step('3', async () => {
    await reset();
    await set(() => { sessionStorage.setItem('ss-tellq', JSON.stringify({ site: SSApp.state().site, q: [{ who: 'Sam (sample)', lines: ['You work Tue Dec 29, 10 AM to 2 PM.'] }], x: { 'Sam (sample)': 'Kept for you' } })); });
    await page.reload(); await boot(); await go('#/schedule');
    const samBox = page.locator('main .tellcard input.tellextra[aria-label^="Add a line for Sam"]');
    ok(await samBox.inputValue() === 'Kept for you', '3. a Tell that comes back has the line typed for that person');
    await page.evaluate(() => document.dispatchEvent(new Event('ss-lock')));
    ok(await page.evaluate(() => !sessionStorage.getItem('ss-tellq')), '3. a lock clears the kept Tell and its line');
  });

  // ---------- 1, 2. Ask Sam for the time, then fix it ----------
  await step('2', async () => {
    await reset();
    await set(() => { const s = SSApp.state(), site = s.site, sam = s.shifts.team[site].find(p => p.n === 'Sam (sample)');
      s.shifts.punches[site] = [{ id: 'w28f', pid: sam.id, who: sam.n, in: new Date('2026-12-26T09:02:00').toISOString(), brk: 0 }]; SSApp.save(true); });
    await go('#/home', 'manager');
    await page.locator('main .needs a', { hasText: 'Sam: no clock-out' }).click(); await page.waitForTimeout(1200);
    const rec = page.locator('main [data-pu="w28f"]');
    await clearToasts();
    await rec.locator('button.askleft').click(); await page.waitForTimeout(700);
    const tt = (await toasts()).replace(/\s+/g, ' ');
    ok(/^Not sent: text it to Sam\. Sam has no login, so the app can't reach them\./.test(tt) && /When did you leave on Sat Dec 26\?/.test(tt) && !/Asked Sam\. It shows/.test(tt), '1. Ask Sam for the time with no login: the words to copy, not "Asked": ' + tt.slice(0, 80));
    await clearToasts();
    await rec.locator('summary', { hasText: 'Fix times' }).evaluate(s => { s.parentNode.open = true; });
    const f = rec.locator('form').filter({ has: page.locator('input[name=out]') }).first();
    await f.locator('input[name=out]').fill('2026-12-26T18:00'); await f.locator('input[name=why]').fill('Sam said 6 PM');
    await f.locator('button[type=submit]').click(); await page.waitForTimeout(800);
    const t2 = (await toasts()).replace(/\s+/g, ' ');
    ok(/Your question to Sam is closed: you added 6:00 PM\./.test(t2) && !/Sam's question/.test(t2), '2. "Your question to Sam is closed: you added 6:00 PM.": ' + t2);
  });

  // ---------- 5, 8. Drawer counts ----------
  await step('5', async () => {
    await reset();
    await set(() => { const S = SSApp.state(); S.till = S.till || {}; S.till.sites = S.till.sites || {}; S.till.sites[S.site] = { float: 150, cap: 300, allow: 5, seeded: true, sessions: [], missFix: {} };
      const p = S.shifts.team[S.site].find(x => x.tier === 'staff'), at = d => new Date('2026-12-' + d + 'T10:00:00').toISOString(), out = d => new Date('2026-12-' + d + 'T16:00:00').toISOString();
      S.shifts.punches[S.site] = [21, 22, 23].map(d => ({ id: 'm' + d, pid: p.id, who: p.n, in: at(d), out: out(d), brk: 0 })); SSApp.save(true); });
    await go('#/drawerlog', 'manager');
    const row = page.locator('main .missday[data-day="2026-12-22"]');
    for (const t of ['Add a late count', 'Give a reason']) {
      const s = row.locator('summary', { hasText: t });
      ok(await s.count() === 1 && await s.isVisible() && (await s.innerText()).trim() === t, '5. "' + t + '" is in view on the row');
    }
    await clearToasts(); await shot('mgr8-w28-missday');
    await row.locator('summary', { hasText: 'Give a reason' }).click(); await page.waitForTimeout(200);
    ok(await row.locator('input[aria-label="Reason"]').isVisible(), '5. tapping it opens its form');

    await go('#/home', 'owner');
    const top = page.locator('main .drawertop');
    ok(await top.count() === 1 && /^Drawer: 3 worked days not counted\./.test(await top.innerText()), '8. the owner\'s Today top block: ' + (await top.innerText().catch(() => '')));
    ok(await top.locator('a[href="#/drawerlog"]').innerText() === 'Drawer counts ›' && /count on Cash drawer\./.test(await top.innerText()), '8. it links to Drawer counts and says "count on Cash drawer" once');
    const topY = (await top.boundingBox() || { y: 9e9 }).y, needY = (await page.locator('main .card.needs').boundingBox().catch(() => null) || { y: 9e9 }).y;
    ok(topY < needY, '8. above Needs you');
    ok(await page.locator('main .needs li', { hasText: 'Drawer:' }).count() === 0, '8. not twice: off the Needs you list on Today');
    ok(await page.evaluate(() => SSAreas.needsList().some(x => /^Drawer: 3 worked days not counted/.test(x.t))), '8. still in the needs list (other screens use it)');
    await clearToasts(); await shot('mgr8-w28-drawertop');
    await go('#/money', 'owner');
    const cash = page.locator('main section.areagroup[aria-label="Cash"]');
    ok(/Drawer: 3 worked days not counted\./.test(await cash.innerText()), '8. Money > Cash says it too');
    ok(await cash.locator('a[href="#/drawerlog"]').count() === 1, '8. one link to Drawer counts there (the tile)');
    // one day not counted: Today keeps it in Needs you
    await set(() => { const S = SSApp.state(); S.shifts.punches[S.site] = S.shifts.punches[S.site].filter(p => p.id === 'm23'); SSApp.save(true); });
    await go('#/home', 'owner');
    ok(await page.locator('main .drawertop').count() === 0, '8. one day: not in the top block');
  });

  // ---------- 6. Message cleared toast ----------
  await step('6', async () => {
    await go('#/needowner', 'staff');
    await page.locator('main textarea').first().fill('Where is the key?');
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(500);
    await page.reload(); await boot(); await go('#/needowner', 'staff');
    const clear = page.locator('main button.linkbtn', { hasText: 'Clear it' });
    ok(await clear.count() === 1, '6. the kept message has Clear it');
    await clear.click(); await page.waitForTimeout(150);
    ok(/Message cleared\./.test(await toasts()), '6. "Message cleared. Put it back" shows');
    await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(600);
    ok(!/Message cleared/.test(await toasts()), '6. going to Today right away closes it');
  });

  // ---------- 7. Inbox line ----------
  await step('7', async () => {
    await set(() => { const s = SSApp.state(); s.voice = s.voice || {}; s.voice.staff = [{ id: 'w28v', kind: 'idea', what: 'More chairs by the window', by: 'Sam (sample)', site: s.site, at: new Date().toISOString() }]; const st = s.setup[s.site] = s.setup[s.site] || {}; st.quick = Object.assign(st.quick || {}, { done: true }); SSApp.save(true); });
    await go('#/home', 'owner');
    const line = page.locator('main .teamline a.inboxline');
    ok(await line.count() === 1 && /^Inbox: \d+ new$/.test(await line.innerText()), '7. "Inbox: N new" at the top: ' + (await line.innerText().catch(() => '')));
    await line.click(); await page.waitForTimeout(500);
    const card = page.locator('#inboxcard');
    ok(await card.isVisible() && await card.evaluate(c => c.closest('details').open), '7. it opens More on Today and shows the Inbox');
    const y = (await card.boundingBox() || { y: -1 }).y;
    ok(y > -5 && y < 844, '7. the Inbox is in view (top at ' + Math.round(y) + ')');
    await set(() => { const s = SSApp.state(); s.voice.staff = []; s.staffnotes = []; s.notes = []; SSApp.save(true); });
    await go('#/home', 'owner');
    ok(/^Inbox: (no messages|nothing new)$/.test(await line.innerText()), '7. with nothing new: ' + await line.innerText());
  });

  // ---------- 9. Open the store on a closed day ----------
  await step('9', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); s.handbook = s.handbook || {}; s.handbook[s.site] = Object.assign(s.handbook[s.site] || {}, { who: 'Owner' }); SSApp.save(true); }); // past "Set the store up"
    const openLine = () => page.evaluate(() => [...document.querySelectorAll('main .needs li')].map(l => l.textContent).findIndex(t => /^Open the store/.test(t)));
    await set(() => { const s = SSApp.state(); s.shifts.closed = s.shifts.closed || {}; s.shifts.closed[s.site] = { '2026-12-27': true }; SSApp.save(true); });
    await go('#/home', 'owner');
    ok(await openLine() === -1 && !/Open the store: 0 of/.test(await page.locator('main').innerText()), '9. a day marked closed: no "Open the store"');
    await set(() => { const s = SSApp.state(); s.shifts.closed[s.site] = {}; s.shifts.sched[s.site] = [{ id: 'w28o', date: '2026-12-27', start: '09:00', end: '17:00', who: 'Alex (sample)' }]; SSApp.save(true); });
    await go('#/home', 'owner');
    ok(await openLine() >= 0, '9. an open day with a shift: "Open the store" is there (' + await openLine() + ')');
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; SSApp.save(true); });
    await go('#/home', 'owner');
    const list = await page.evaluate(() => [...document.querySelectorAll('main .needs li')].map(l => l.textContent));
    const i = list.findIndex(t => /^Open the store/.test(t));
    ok(i >= 0 && i === list.length - 1, '9. no shifts and nobody in: "Open the store" is not first (' + i + ' of ' + list.length + ')');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
function done(){ console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
