// Two people with one name, and the other serious bugs from the Dec 24 stress test: hours and pay kept apart by the
// person's id, unclear records shown to the owner and never guessed, a break that never ended, ticks that follow their
// step, a typed month kept when one day is typed, complaints only the owner can close, and customers who share a name.

// Run: node tests/samename-test.js     (ROOT=/another/copy runs the same checks on that copy)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const attempt = async (name, fn) => { try { await fn(); } catch (e) { ok(false, name + ': ' + String(e.message).split('\n')[0]); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true });
  ctx.setDefaultTimeout(6000);
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => SSApp.allLoaded() && window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1, null, { timeout: 30000 });
  const go = async (tier, hash) => { await page.evaluate(([t, hh]) => { SSApp.state().tier = t; SSApp.myRole = t; location.hash = hh; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(400); };
  const main = () => page.locator('main').innerText();
  // last week, Sunday to Saturday; Tuesday is the day used
  await page.evaluate(() => {
    const S = SSApp.state(), d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - d.getDay() - 7);
    const day = i => { const x = new Date(d); x.setDate(x.getDate() + i); return x; }, at = (i, hr) => { const x = day(i); x.setHours(hr); return x.toISOString(); };
    window.T = { sun: SSApp.isoDay(d), day: i => SSApp.isoDay(day(i)), at };
    const T = S.shifts; T.split = {}; T.team[S.site] = [{ id: 'own', n: 'Pat', tier: 'owner' }, { id: 'k1', n: 'Kayla', tier: 'staff' }, { id: 'k2', n: 'Kayla', tier: 'staff' }, { id: 'sam', n: 'Sam', tier: 'staff' }];
    T.punches = { [S.site]: [
      { id: 'p1', pid: 'k1', who: 'Kayla', in: at(2, 9), out: at(2, 14), brk: 0 }, // 5 h, first Kayla
      { id: 'p2', pid: 'k2', who: 'Kayla', in: at(3, 9), out: at(3, 12), brk: 0 }, // 3 h, second Kayla
      { id: 'p3', who: 'Kayla', in: at(4, 9), out: at(4, 11), brk: 0 }, // 2 h, no id: whose?
      { id: 'p4', pid: 'sam', who: 'Sam', in: at(2, 9), out: at(2, 13), brk: 0 }] };
    T.away = { [S.site]: [] }; T.sched = { [S.site]: [] };
    S.pay = { people: { k1: { rate: 10 }, k2: { rate: 20 }, sam: { rate: 10 } }, period: { freq: 'weekly', anchor: T0(), lag: 5 } };
    function T0() { const x = new Date(d); x.setDate(x.getDate() - 28); return SSApp.isoDay(x); }
    S.payroll = S.payroll || {}; S.payroll.runs = []; SSApp.save();
  });

  // ---------- 1. hours and pay ----------
  const pay = () => page.evaluate(() => {
    const rows = [...document.querySelectorAll('main table.t tbody tr')].map(r => [...r.children].map(c => c.innerText.trim()));
    return rows.filter(r => /Kayla|Sam/.test(r[0]));
  });
  await attempt('timesheets', async () => {
    await go('owner', '#/timesheets'); if (/This week,/.test(await main())) await page.locator('main button', { hasText: 'Last week' }).first().click(); await page.waitForTimeout(300); // anchor 9: may open on last week already
    const r = await pay();
    ok(r.length === 3 && /^5 h/.test(r[0][1]) && /^3 h/.test(r[1][1]), 'each Kayla has only her own hours: ' + JSON.stringify(r.map(x => x[1])));
    ok(r.length === 3 && r[0][4] === '$50.00' && r[1][4] === '$60.00', 'and only her own pay: ' + JSON.stringify(r.map(x => x[4])));
    ok(r.length === 3 && /^4 h/.test(r[2][1]), 'Sam is untouched');
    ok(/Whose hours are these/.test(await main()), 'the clock-in nobody can place is shown to the owner');
  });
  const run = () => page.evaluate(() => { const go = [...document.querySelectorAll('main button')].find(x => /Save this pay run/.test(x.textContent)); return { off: go ? go.disabled : null, text: document.querySelector('main').innerText }; });
  await attempt('pay run waits', async () => {
    await go('owner', '#/payroll'); const r = await run();
    ok(r.off === true && /Whose hours are these/.test(r.text), 'a pay run waits until the unclear clock-in is given to someone');
  });
  await attempt('pay period', async () => {
    const rows = await page.evaluate(() => { const T = SSShifts, by = T.weekHours(SSApp.state().site, window.T.sun); return SSApp.state().shifts.team[SSApp.state().site].map(p => [p.id, T.hoursOf ? T.hoursOf(by, p) : by[p.n] || 0]); });
    ok(JSON.stringify(rows) === JSON.stringify([['own', 0], ['k1', 300], ['k2', 180], ['sam', 240]]), 'the unclear 2 hours are in nobody\'s total: ' + JSON.stringify(rows));
  });

  // ---------- 2. the owner sorts it out ----------
  await attempt('new names', async () => {
    await go('owner', '#/timesheets');
    const ins = page.locator('main .samename form input'); await ins.nth(0).fill('Kayla'); await ins.nth(1).fill('Kayla S');
    await page.locator('main .samename form button').click(); await page.waitForTimeout(200);
    ok(await page.evaluate(() => SSApp.state().shifts.team[SSApp.state().site].filter(p => p.n === 'Kayla').length) === 2, 'the shared name can\'t be kept by one of them');
    await ins.nth(0).fill('Kayla B'); await page.locator('main .samename form button').click(); await page.waitForTimeout(400);
    const names = await page.evaluate(() => SSApp.state().shifts.team[SSApp.state().site].map(p => p.id + ':' + p.n));
    ok(names.includes('k1:Kayla B') && names.includes('k2:Kayla S'), 'each person has their own name: ' + names.join(', '));
    ok(/Whose hours are these/.test(await main()), 'the unclear clock-in is still asked about after the new names');
    await page.locator('main .samename .item button', { hasText: 'Kayla S' }).first().click(); await page.waitForTimeout(300);
    const rows = await page.evaluate(() => { const T = SSShifts, by = T.weekHours(SSApp.state().site, window.T.sun); return SSApp.state().shifts.team[SSApp.state().site].map(p => T.hoursOf(by, p)); });
    ok(JSON.stringify(rows) === JSON.stringify([0, 300, 300, 240]), 'given to Kayla S: 5 h each, once each: ' + JSON.stringify(rows));
    ok(!/Whose hours are these/.test(await main()), 'and the question is gone');
    await go('owner', '#/payroll'); const r = await run();
    ok(r.off === false, 'the pay run can be saved now');
  });
  await attempt('no third Kayla', async () => {
    const r = await page.evaluate(() => SSApp.teamAdd({ n: 'kayla b', tier: 'staff', pin: '8642', rate: 10 }));
    ok(/already/.test(r), 'the quick way to add someone refuses a name in use: ' + r);
  });

  // ---------- 3. one first name, two people ----------
  await attempt('first names', async () => {
    const r = await page.evaluate(() => { const f = SSApp.samePerson; if (!f) return null; return [f('Sam Example', 'Sam'), f('Kayla', 'Kayla B'), f('Kayla B', 'Kayla S'), f('Kayla S', 'Kayla S')]; });
    ok(JSON.stringify(r) === '[true,false,false,true]', 'a login name still finds its one person, never one of two: ' + JSON.stringify(r));
    const l = await page.evaluate(async () => { const S = SSApp.state(); S.tier = 'owner'; S.training = S.training || {}; S.training.done = { frontdesk: { 'Kayla B': new Date().toISOString(), 'Sam Example': new Date().toISOString() } }; SSApp.save(); location.hash = '#/training'; SSApp.route(); await new Promise(r => setTimeout(r, 500));
      return [...document.querySelectorAll('main table.tbl tbody tr')].map(r => [r.children[0].innerText, [...r.children].slice(1).some(c => /✓/.test(c.innerText))]); });
    ok(JSON.stringify(l) === '[["Kayla B",true],["Kayla S",false],["Sam",true]]', 'a lesson passed under a login name shows for that person only: ' + JSON.stringify(l));
  });
  await attempt('customers', async () => {
    const r = await page.evaluate(() => { const f = SSApp.custMatch; if (!f) return null; const L = [{ id: 1, n: 'Ann Lee', phone: '715-555-0101' }, { id: 2, n: 'Bo' }];
      return [f(L, 'ann lee', '(715) 555-0101'), f(L, 'Ann Lee', '715-555-0199'), f(L, 'Ann Lee', ''), f(L, 'Bo', 'bo@x.org')].map(c => c && c.id); });
    ok(JSON.stringify(r) === '[1,null,1,2]', 'a customer with the same name and another phone is another customer: ' + JSON.stringify(r));
  });

  // ---------- 4. a break that never ended ----------
  await attempt('break', async () => {
    await page.evaluate(() => { const S = SSApp.state(), T = window.T; S.shifts.punches[S.site].push({ id: 'pb', pid: 'sam', who: 'Sam', in: T.at(5, 9), out: T.at(5, 17), brk: 0, breaks: [{ s: T.at(5, 12), e: T.at(5, 17) }] }); SSApp.save(); });
    await go('owner', '#/payroll'); ok((await run()).off === true, 'a pay run waits for a break that ran to the clock-out');
    await go('owner', '#/timesheets'); if (/This week,/.test(await main())) await page.locator('main button', { hasText: 'Last week' }).first().click(); await page.waitForTimeout(300); const f = page.locator('main .brkfix'); await f.locator('input').fill('30'); await f.locator('button[type=submit]').click(); await page.waitForTimeout(300);
    const m = await page.evaluate(() => SSShifts.minutesOf(SSApp.state().shifts.punches[SSApp.state().site].find(p => p.id === 'pb')));
    ok(m === 450, 'typing 30 minutes gives 7.5 hours back: ' + m);
  });
  await attempt('fix times', async () => {
    const out = await page.evaluate(async () => {
      const S = SSApp.state(), T = window.T, p = S.shifts.punches[S.site].find(x => x.id === 'p4'), was = p.out; SSApp.route(); await new Promise(r => setTimeout(r, 300));
      const it = [...document.querySelectorAll('main .item')].filter(x => /Sam/.test(x.innerText) && x.querySelector('input[name=out]')).pop(), f = it.querySelector('input[name=out]').form, loc = iso => { const d = new Date(iso), z = n => String(n).padStart(2, '0'); return SSApp.isoDay(d) + 'T' + z(d.getHours()) + ':' + z(d.getMinutes()); };
      f.in.value = loc(T.at(2, 9)); f.out.value = loc(T.at(5, 10)); f.why.value = 'test'; f.requestSubmit(); await new Promise(r => setTimeout(r, 200));
      return S.shifts.punches[S.site].find(x => x.id === 'p4').out === was;
    });
    ok(out, 'Fix times refuses a three-day shift');
  });

  // ---------- 5. ticks follow their step ----------
  await attempt('checklist', async () => {
    const r = await page.evaluate(async () => {
      const S = SSApp.state(), X = S.shifts, key = S.site + ':' + SSApp.isoDay(new Date()); if (SSApp.facts) SSApp.facts.checklist = () => null;
      X.lists[S.site] = { open: ['Lights on', 'Music on'], close: ['Lock up'] }; X.checks = { [key]: { open0: { by: 'Sam', at: new Date().toISOString() } } }; SSApp.facts = null; SSApp.save();
      location.hash = '#/checklists'; SSApp.route(); await new Promise(r => setTimeout(r, 400));
      const f = document.querySelector('main textarea[name=open]').form; f.open.value = 'Unlock the door\nLights on\nMusic on'; f.requestSubmit(); await new Promise(r => setTimeout(r, 400));
      const seg = document.querySelector('main [data-part=open]'); if (seg) seg.click(); await new Promise(r => setTimeout(r, 300));
      const rows = () => [...document.querySelectorAll('main .checkrow')].map(x => [x.innerText.split(' ·')[0].split('\n')[0].trim(), x.querySelector('input').checked]);
      const first = rows(); document.querySelectorAll('main .checkrow input')[0].click(); await new Promise(r => setTimeout(r, 300));
      return { first, then: rows(), n: SSShifts.checkCount('open') };
    });
    ok(r.first.map(x => x[1]).join() === 'false,true,false', 'a new first step doesn\'t take the tick of the old one: ' + JSON.stringify(r.first));
    ok(r.then.map(x => x[1]).join() === 'true,true,false' && r.n.done === 2, 'and can be ticked itself: ' + JSON.stringify(r.then));
  });

  // ---------- 6. complaints ----------
  await attempt('sorter', async () => {
    const serious = ['the manager keeps asking me out and gets mad when i say no', 'he puts his hand on my back', 'she screamed in my face in front of customers', "my hours don't match what i worked", 'max told me to clock out and keep stocking', 'i think someone is taking cash from the drawer', 'they make fun of my accent', 'the outlet behind the register is sparking', 'he came to work drunk again', 'they keep our tips'],
      fine = ['we should move the manga near the front', 'the tape gun broke again', 'customers keep asking for bookmarks', 'can i get a raise', 'we should sell more kids books about knights', 'the ladder should live by the back wall'];
    const r = await page.evaluate(([a, c]) => [a.filter(x => !SSHeard.seriousOf(x)), c.filter(x => SSHeard.seriousOf(x))], [serious, fine]);
    ok(!r[0].length, 'ten plain-worded complaints are all caught; missed: ' + JSON.stringify(r[0]));
    ok(!r[1].length, 'everyday ideas are not: ' + JSON.stringify(r[1]));
  });
  await attempt('manager can\'t close it', async () => {
    const see = async tier => { await page.evaluate(() => { const S = SSApp.state(); S.voice = S.voice || {}; S.voice.heard = [{ id: 'v1', site: S.site, kind: 'fix', topic: 'people', said: 'He keeps touching me', fix: '', serious: 'harass', to: 'both', by: 'Sam', status: 'open', day: SSApp.isoDay(new Date()), thread: [], guess: {} }]; SSApp.save(); }); await go(tier, '#/teamvoice'); await page.waitForTimeout(400);
      return page.evaluate(() => { const x = document.querySelector('[data-heard=v1]'); return x ? { form: !!x.querySelector('form select'), text: x.innerText } : null; }); };
    const m = await see('manager'), o = await see('owner');
    ok(m && !m.form && /owner answers this one/i.test(m.text), 'a manager reads it but can\'t answer or close it');
    ok(o && o.form, 'the owner can');
  });

  // ---------- 7. money, setup, calendar ----------
  await attempt('typed month', async () => {
    const r = await page.evaluate(async () => {
      const A = SSApp, S = A.state(), y = new Date().getFullYear(), k = y + '-01'; S.setup[S.site] = Object.assign({}, S.setup[S.site], { pos: 'none' });
      const Y = await A.books.DB.year(y); Y.salesTypedBy = { [S.site]: { [k]: 9000 } }; delete Y.salesTyped; await A.books.DB.saveYear(y, Y); const was = A.daySales.typed;
      A.daySales.typed = (a, b, s) => (a.startsWith(k) ? [{ d: k + '-04', net: 120, tax: 0, site: S.site }] : was(a, b, s));
      S.tier = 'owner'; location.hash = '#/books'; A.route(); await new Promise(r => setTimeout(r, 1200));
      const before = (await A.books.compute(y, S.site)).months[0].sales, n = document.querySelector('.whichcounts'), say = n ? n.innerText : '';
      if (n) n.querySelector('button').click(); await new Promise(r => setTimeout(r, 800));
      const after = (await A.books.compute(y, S.site)).months[0].sales; A.daySales.typed = was; return { before, say, after };
    });
    ok(/\$9,000/.test(r.say) && r.after === 9000, 'a typed day over a $9,000 month says so, and one tap counts the month: ' + JSON.stringify(r));
  });
  await attempt('setup', async () => {
    const r = await page.evaluate(() => { const A = SSApp, S = A.state(), t = S.setup[S.site].type; S.mods[S.site] = Object.assign(S.mods[S.site] || {}, { payroll: { on: false, tiers: ['owner'] } }); A.setSiteType(S.site, t === 'cafe' ? 'bookstore' : 'cafe'); const k = (S.mods[S.site] || {}).payroll; A.setSiteType(S.site, t); return k; });
    ok(r && r.on === false, 'changing the kind of store keeps what the owner switched off');
  });
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
