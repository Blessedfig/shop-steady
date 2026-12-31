// Run: node tests/mgr-w36-test.js [screenshot folder]
// Round 36 manager day, from anchor 24 bots a06, a08 and a09 (Mon Dec 28), in the demo app:
//   1. A shift saved for someone with no PIN and no login: "Sam can't clock in yet (no PIN, no login)" + Set a PIN now,
//      also on People and Team for anyone on this week's schedule
//   2. Time off: one Tell button (on the shift) until a cover is picked; then the bar comes back
//   3. Shopify for a signed-in manager: "Ask the owner to connect this", no database line, no "I'm the owner", no "null";
//      the owner sees the plain steps, the keys in the "For whoever set up the app" fold
//   4. No register picked: no "Shopify POS" in Today's sales, the drawer help or A.regSay / A.regApp
//   5. Out sick: the message says "Draft ready, not sent: tap Tell Alex"
//   6. Messages: the same words never show twice; a plain message closes on a page change
//   7. A clock-in on a signed-in computer or tablet is not labelled "own phone"
//   8. Planned pay stays after a missed clock-out from an earlier day is fixed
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
  await page.clock.install({ time: new Date('2026-12-28T13:00:00') }); // a Monday, 1 PM
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, tier) => { await page.evaluate(([x, t]) => { SSApp.state().tier = t || 'manager'; SSApp.save(true); location.hash = '#/x'; location.hash = x; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(900); };
  const set = (fn, arg) => page.evaluate(fn, arg);
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const main = async () => flat(await page.locator('main').innerText());
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  const reset = () => set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; s.shifts.away = {}; s.shifts.tell = {}; s.shifts.log = {}; s.shifts.tellWk = {}; s.shifts.punches[s.site] = [];
    sessionStorage.removeItem('ss-tellq'); SSApp.save(true); });
  // a Tell left from an earlier step: "Not now" on the Tell card
  const notNow = async () => { const b = page.locator('main .tellcard button', { hasText: 'Not now' }); if (await b.count()){ await b.click(); await page.waitForTimeout(400); } };
  const dayCard = d => page.locator('main .grid.g3 > .card[data-day="' + d + '"]');

  // ---------- 1. No PIN, no login ----------
  await step('1', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); const p = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)'); p._pin = p.pinHash; delete p.pinHash;
      if (s.pay && s.pay.people && s.pay.people[p.id]) delete s.pay.people[p.id].email; SSApp.save(true); });
    await go('#/schedule');
    const f = page.locator('form', { has: page.locator('h2', { hasText: 'Add a shift' }) });
    await dayCard('2026-12-30').locator('button.addonday').click(); await page.waitForTimeout(300);
    await f.locator('select[name=who]').selectOption('Sam (sample)');
    await f.locator('input[name=start]').fill('10:00'); await f.locator('input[name=end]').fill('15:00');
    await f.locator('button[type=submit]').click(); await page.waitForTimeout(900);
    const line = page.locator('main .noclockline');
    ok(await line.count() === 1 && /^Sam can't clock in yet \(no PIN, no login\)\. Set a PIN now$/.test(flat(await line.innerText())), '1. after the save: ' + (await line.count() ? flat(await line.innerText()) : 'none'));
    await line.locator('button', { hasText: 'Set a PIN now' }).click(); await page.waitForTimeout(300);
    ok(await line.locator('.pinbox input').count() === 1, '1. Set a PIN now opens the PIN box right there');
    await shot('mgr-w36-nopin');
    await go('#/people');
    ok(/Sam can't clock in yet \(no PIN, no login\)\./.test(await main()), '1. People says it for someone on this week\'s schedule');
    await go('#/team');
    ok(await page.locator('main .noclockwk .noclockline').count() === 1, '1. Team says it too');
    // nobody on the schedule: no line
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; SSApp.save(true); });
    await go('#/people');
    ok(await page.locator('main .noclockline').count() === 0, '1. off this week\'s schedule: no line');
    await set(() => { const s = SSApp.state(); const p = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)'); if (p._pin){ p.pinHash = p._pin; delete p._pin; } SSApp.save(true); });
  });

  // ---------- 2. Time off: one Tell until a cover is picked ----------
  await step('2', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w36a', date: '2026-12-30', start: '10:00', end: '16:00', who: 'Alex (sample)' }]; SSApp.save(true); });
    await go('#/schedule'); await notNow();
    const wed = dayCard('2026-12-30');
    await wed.locator('button.outoff').click(); await page.waitForTimeout(800);
    ok(await wed.locator('button.shifttell').count() === 1 && await page.locator('main .tellbar').count() === 0, '2. after Time off: one Tell on the shift, no bar with a second Tell');
    await wed.locator('select.givepick').selectOption('Sam (sample)'); await page.waitForTimeout(800);
    ok(await page.locator('main .tellbar').count() === 1, '2. once Sam covers, the bar is back (two people to tell)');
  });

  // ---------- 3. Shopify: manager and owner ----------
  await step('3', async () => {
    await set(() => { window._w36 = { demo: SSApp.demo, sb: SSApp.sb, role: SSApp.myRole, email: SSApp.myEmail };
      SSApp.myRole = 'manager'; SSApp.myEmail = 'mgr@test.local'; SSApp.demo = false; SSApp.sb = { rpc: async () => ({ data: { connected: false } }), from: () => ({}) }; });
    await go('#/shopify');
    await page.evaluate(() => document.querySelectorAll('main details').forEach(d => { d.open = true; })); await page.waitForTimeout(300);
    let t = await main();
    ok(/Connecting Shopify is for the owner\. Ask the owner to connect this\./.test(t), '3. manager: "Ask the owner to connect this"');
    ok(!/desk_members|SQL Editor|I'm the owner of this store/.test(t), '3. manager: no database line and no "I\'m the owner"');
    ok(!/\bnull\b/.test(t), '3. no "null" on the page');
    await shot('mgr-w36-shopify-mgr');
    // another owner-only screen: needLevel never shows the database line to a manager login
    const nl = await page.evaluate(() => SSApp.needLevel('owner', 'Owner duties').textContent);
    ok(/Ask the owner to do this/.test(nl) && !/desk_members|I'm the owner/.test(nl), '3. needLevel for a manager login: ' + nl.slice(0, 120));
    await set(() => { SSApp.myRole = 'owner'; });
    await go('#/shopify', 'owner');
    t = await main();
    ok(/Connect Shopify/.test(t) && await page.locator('main .devfold').count() >= 1, '3. owner: the connect box, technical steps folded');
    const fold = await page.locator('main details:not(.devfold) ').filter({ hasText: 'Where to find this info' }).first().evaluate(d => { d.open = true; return [...d.children].filter(x => !x.matches('.devfold') && !x.closest('.devfold')).map(x => x.textContent).join(' '); });
    ok(!/SHOPIFY_CLIENT_SECRET/.test(fold), '3. owner: Supabase keys only inside the "For whoever set up the app" fold');
    await set(() => { const w = window._w36; SSApp.demo = w.demo; SSApp.sb = w.sb; SSApp.myRole = w.role; SSApp.myEmail = w.email; });
  });

  // ---------- 4. No register picked ----------
  await step('4', async () => {
    const r = await page.evaluate(async () => { const s = SSApp.state(), g = s.register.sites[s.site].set, had = g.kind; delete g.kind;
      const su = s.setup = s.setup || {}, was = su[s.site]; su[s.site] = Object.assign({}, was, { pos: 'none' });
      const x = await SSApp.daySales.soFar(), out = { t: x && x.t, say: SSApp.regSay(), app: SSApp.regApp(), picked: SSApp.registerPicked() };
      g.kind = 'shopify'; const y = await SSApp.daySales.soFar(); out.t2 = y && y.t; out.app2 = SSApp.regApp();
      if (had) g.kind = had; else delete g.kind; su[s.site] = was; SSApp.save(true); return out; });
    ok(!r.picked && r.t && !/Shopify/.test(r.t) && /type today's total at close/.test(r.t), '4. not picked: ' + r.t);
    ok(r.say === 'the register' && r.app === 'the register', '4. regSay / regApp say "the register"');
    ok(/Shopify isn't linked/.test(r.t2 || '') && /Shopify POS/.test(r.app2), '4. Shopify picked: Shopify words come back');
  });

  // ---------- 5. Sick: a draft, not sent ----------
  await step('5', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); s.shifts.sched[s.site] = [{ id: 'w36b', date: '2026-12-30', start: '10:00', end: '16:00', who: 'Alex (sample)' }]; SSApp.save(true); });
    await go('#/schedule'); await notNow(); await clearToasts();
    await dayCard('2026-12-30').locator('button.outsick').click(); await page.waitForTimeout(500);
    const t = flat(await toasts());
    ok(/Draft ready, not sent: tap Tell Alex\. Alex will get: "You are marked out sick/.test(t) && !/Alex gets:/.test(t), '5. ' + t.slice(0, 160));
  });

  // ---------- 6. Messages ----------
  await step('6', async () => {
    await go('#/schedule'); await clearToasts();
    await set(() => { SSApp.toast('Same words here.'); SSApp.undoToast('Same words here.', () => {}); SSApp.toast('Same words here.'); });
    ok(await page.locator('#toasttray .toast', { hasText: 'Same words here.' }).count() === 1, '6. the same words show once: ' + flat(await toasts()));
    await clearToasts();
    await set(() => SSApp.toast('Plain note.'));
    await page.waitForTimeout(1700);
    await page.evaluate(() => { location.hash = '#/money'; }); await page.waitForTimeout(400);
    ok(await page.locator('#toasttray .toast', { hasText: 'Plain note.' }).count() === 0, '6. a plain message closes on a page change');
  });

  // ---------- 7. Device label ----------
  await step('7', async () => {
    await reset();
    await set(() => { const s = SSApp.state(); const a = s.shifts.team[s.site].find(x => x.n === 'Alex (sample)');
      s.shifts.punches[s.site] = [{ id: 'pq1', pid: a.id, who: a.n, in: '2026-12-28T09:00:00', out: '2026-12-28T12:00:00', via: 'phone', outVia: 'phone', dev: 'tablet', brk: 0 },
        { id: 'pq2', pid: a.id, who: a.n, in: '2026-12-27T09:00:00', out: '2026-12-27T12:00:00', via: 'phone', outVia: 'phone', brk: 0 }]; SSApp.save(true); });
    await go('#/timesheets');
    const t = await main();
    ok(/own login on a tablet/.test(t) && /· 📱 own login\b(?! on)/.test(t) && !/own phone/.test(t), '7. tablet and unknown devices are not "own phone"');
  });

  // ---------- 8. Planned pay after a fixed clock-out ----------
  await step('8', async () => {
    await reset();
    const r = await page.evaluate(() => { const s = SSApp.state(), sam = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)');
      s.pay = s.pay || {}; s.pay.people = s.pay.people || {}; s.pay.people[sam.id] = Object.assign({}, s.pay.people[sam.id], { rate: 15 });
      s.shifts.sched[s.site] = [{ id: 'w36c', date: '2026-12-28', start: '15:00', end: '19:00', who: sam.n }];
      s.shifts.punches[s.site] = [{ id: 'pq3', pid: sam.id, who: sam.n, in: '2026-12-27T10:00:00', out: null, via: 'tablet', brk: 0 }]; SSApp.save(true);
      const before = SSApp.daySales.monthPay('2026-12-01', '2027-01-01').plan;
      s.shifts.punches[s.site][0].out = '2026-12-27T16:00:00'; SSApp.save(true);
      const after = SSApp.daySales.monthPay('2026-12-01', '2027-01-01').plan;
      return { before, after }; });
    ok(r.before > 0 && Math.abs(r.after - r.before) < 0.01, '8. planned pay for later today stays after the Sunday fix: ' + r.before + ' -> ' + r.after);
    await go('#/money', 'owner');
    ok(/Planned pay \(not yet worked\)/.test(await main()), '8. Money still shows Planned pay');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
function done(){ console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
