// Wave 9 (Dec 24, bot reports zv327, zv330; council r126 F): the store tablet.
//   1. Name tile + PIN: a database whose check with a name is missing (an error that is not PostgREST's PGRST202) still
//      lets the person in, by the same check as "Someone else". "Needs internet" only when the request never arrived.
//   2. Clock out locks the tablet at once (Dec 27 anchor 8); no "Undo clock out" on the locked "Who's working?".
//   3. The button at the top reads "Lock / switch person".
//   4. Front desk does not get "Log a receipt or note for the books" under the closing checklist; a manager does.
//   5. An untrained closer is told about the cash training at clock-in.
//   6. "16 or 17" next to "Under 16", kept as a band and shown on the person's Team row with a plain note.
// Run: node tests/tablet-w9-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { open, ok, end, ROOT } = require('./helpers-signedin.js');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };

const team = [{ id: 'pO', n: 'Olive', tier: 'owner' }, { id: 'pK', n: 'Kayla', tier: 'staff' }, { id: 'pM', n: 'Max', tier: 'manager' }];
const db = () => ({
  roles: { 'me@t.local': 'owner' },
  docs: { shifts: { version: 1, data: { v: 1, team: { main: team }, sched: { main: [] }, punches: { main: [] }, checks: {}, lists: {}, published: {} } } },
  pins: { 1111: 'pK', 3333: 'pM' },
  levels: { pK: 'staff', pM: 'manager', pO: 'owner' },
  rpc: {},
});
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

(async () => {
  // ---------- 1. the name tile on a signed-in store tablet ----------
  const d = db(), t = await open(d, {});
  await t.start('me@t.local', { 'shop-steady-kiosk': 'main' });
  const toasts = () => t.p.locator('#toasttray').innerText().catch(() => '');
  const tap = async (name, pin) => {
    await t.p.evaluate(() => { document.querySelectorAll('#toasttray .toast').forEach(x => x.remove()); SSApp.lockNow(); }); await t.p.waitForTimeout(600);
    await t.p.locator('main .whotile', { hasText: name }).click();
    for (const k of pin) await t.p.locator('main .pinkeys button[aria-label="' + k + '"]').click();
    await t.p.locator('main .pinkeys button[aria-label="Enter"]').click(); await t.p.waitForTimeout(900);
    return t.p.evaluate(() => (SSApp.whoNow() || {}).n || null);
  };
  await t.p.evaluate(() => { location.hash = '#/kiosk'; SSApp.route(); }); await t.p.waitForTimeout(900);
  // the check with a name is missing, and the database says so in its own words (not PGRST202)
  let named = 0;
  await t.ctx.route(/rpc\/check_pin$/, r => {
    if (!/p_person/.test(r.request().postData() || '')) return r.fallback();
    named++; return r.fulfill({ status: 404, contentType: 'application/json', headers: cors, body: JSON.stringify({ code: '42883', message: 'function public.check_pin(p_person => text, p_pin => text, p_site => text) does not exist', hint: 'No function matches the given name and argument types.' }) });
  });
  ok(await tap('Kayla', '1111') === 'Kayla' && named > 0, 'name tile + PIN works when the check with a name is missing (42883)');
  ok(!/needs internet/.test(await toasts()), 'and nothing says the tablet needs internet');
  ok(await tap('Kayla', '3333') === null && /That PIN is not Kayla/.test(await toasts()), 'another person\'s PIN on Kayla\'s tile still does not open it');
  ok(await tap('Kayla', '2468') === null && /That PIN did not match/.test(await toasts()), 'a wrong PIN says it did not match, not "needs internet"');
  await t.ctx.unroute(/rpc\/check_pin$/);
  // another shape of the same function (two that could match)
  await t.ctx.route(/rpc\/check_pin$/, r => /p_person/.test(r.request().postData() || '') ? r.fulfill({ status: 300, contentType: 'application/json', headers: cors, body: JSON.stringify({ code: 'PGRST203', message: 'Could not choose the best candidate function between: public.check_pin(p_site => text, p_pin => text, p_person => uuid), public.check_pin(p_site => text, p_pin => text, p_person => text)' }) }) : r.fallback());
  ok(await tap('Kayla', '1111') === 'Kayla', 'name tile + PIN works when the check with a name has another signature (PGRST203)');
  await t.ctx.unroute(/rpc\/check_pin$/);
  // both checks fail on the server: say why, and where to go, not "needs internet"
  await t.ctx.route(/rpc\/check_pin$/, r => r.fulfill({ status: 500, contentType: 'application/json', headers: cors, body: JSON.stringify({ code: 'XX000', message: 'internal error' }) }));
  ok(await tap('Kayla', '1111') === null, 'a server error does not let anyone in');
  let tt = await toasts();
  ok(/Could not check the PIN: internal error\. Use Someone else, or ask a manager\./.test(tt) && !/needs internet/.test(tt), 'it says "Could not check the PIN: internal error. Use Someone else, or ask a manager." (' + tt.trim() + ')');
  await t.ctx.unroute(/rpc\/check_pin$/);
  // the request never reaches the server: that one is about the internet
  await t.ctx.route(/rpc\/check_pin$/, r => r.abort('internetdisconnected'));
  ok(await tap('Kayla', '1111') === null && /No internet right now, so PINs can't be checked\. Write down your time below\./.test(await toasts()), 'no connection: says PINs can\'t be checked and to write the time down');
  await t.ctx.unroute(/rpc\/check_pin$/);
  ok(await tap('Kayla', '1111') === 'Kayla', 'back online with the full check: name tile works');
  ok(!t.errs.length, 'no page errors ' + t.errs.slice(0, 2).join(' | '));
  await t.b.close();

  // ---------- 2 to 6: the sample store on a phone-size tablet ----------
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', dl => dl.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1 && SSApp.tillTrainFirst && SSApp.quickLog, null, { timeout: 15000 });
  const go = async (hash, wait) => { await page.evaluate(hs => { location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap(); await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(600); };
  const tapIn = async (n, pin) => { await go('#/kiosk', 900); await page.locator('main .whotile', { hasText: n }).first().tap(); await pad(pin); };
  const alex = () => page.evaluate(() => { const S = SSApp.state(); return S.shifts.team[S.site].find(p => p.n === 'Alex (sample)'); });
  await page.evaluate(() => { const S = SSApp.state(), site = S.site, a = S.shifts.team[site].find(p => p.n === 'Alex (sample)');
    S.tier = 'owner'; S.shifts.punches[site] = (S.shifts.punches[site] || []).filter(p => p.pid !== a.id);
    const day = new Date(), iso = day.getFullYear() + '-' + String(day.getMonth() + 1).padStart(2, '0') + '-' + String(day.getDate()).padStart(2, '0');
    S.shifts.sched[site] = (S.shifts.sched[site] || []).filter(s => s.date !== iso).concat([{ id: 'w9a', date: iso, start: '08:00', end: '12:00', who: 'Mo' }, { id: 'w9b', date: iso, start: '12:00', end: '23:30', who: a.n }]);
    // the opener still has the drawer: the closer only meets the training at the drawer, mid-close (zv327)
    { S.till = S.till || {}; S.till.sites = S.till.sites || {}; const st = (S.till.sites[site] = S.till.sites[site] || {}), ss = (st.sessions = st.sessions || []); S.till.trained = {}; ss.forEach(x => { if (!x.closeAt) x.closeAt = new Date(Date.now() - 864e5).toISOString(); });
      ss.push({ id: 'w9s', site, who: 'Mo', inAt: new Date(Date.now() - 4 * 3600e3).toISOString(), inTotal: 150, events: [], sales: null, refunds: null }); }
    localStorage.setItem('shop-steady-kiosk', site); document.body.classList.add('kiosk'); S.kioskWho = null; SSApp.save(true); });
  ok(await page.evaluate(() => SSApp.drawerOn()), 'the sample store counts a cash drawer');

  // ---------- 3. the button at the top ----------
  await tapIn('Alex', '1111');
  ok((await page.locator('main .whoswitch').innerText()).trim() === 'Lock / switch person', 'the top button reads "Lock / switch person"');

  // ---------- 5. cash training at clock-in for the closer ----------
  ok(!(await page.locator('main .traincloser').count()), 'no training line before clock-in');
  await page.locator('main .kioskin').tap(); await page.waitForTimeout(800);
  const tl = page.locator('main .traincloser');
  ok(await tl.count() === 1 && /cash training now|You close tonight: do the 5-min cash training|Before close: 5-min cash quiz/.test(await tl.innerText()) /* w28: on tonight's schedule; fixw36 wording */ && await tl.locator('a[href="#/cashtrain"]').count() === 1, 'clocked in for the closing shift: "Take the cash training now" with one link');
  await shot('tablet-w9-trainline');
  await page.evaluate(() => { const S = SSApp.state(); S.till.trained['Alex (sample)'] = true; SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(500);
  ok(!(await page.locator('main .traincloser').count()), 'a trained person does not see it');
  await page.evaluate(() => { const S = SSApp.state(); S.till.trained = {}; S.till.sites[S.site].sessions.find(x => x.id === 'w9s').closeAt = new Date().toISOString(); SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(500);
  // fixw36 (anchor 24, a10): a closer is told at clock-in even with no drawer open (it came as a surprise at the drawer)
  ok(/Before close: 5-min cash quiz/.test(await page.locator('main .traincloser').innerText().catch(() => '')), 'with no drawer open a closer still sees "Before close: 5-min cash quiz"');
  await page.evaluate(() => { const S = SSApp.state(); S.till.sites[S.site].sessions = S.till.sites[S.site].sessions.filter(x => x.id !== 'w9s'); SSApp.save(true); });

  // ---------- 4. no bookkeeping form for Front desk ----------
  await go('#/kiosk', 900);
  ok(!/for the books|receipt or write-off/.test(await main()), 'Front desk: no "Log a receipt or note for the books" in store mode');

  // ---------- 2. Clock out locks at once (Dec 27 anchor 8, a10): no Undo is ever left on "Who's working?" ----------
  await go('#/kiosk', 2700); // a second clock tap within 2.5 s is ignored
  await page.locator('main .kioskmain', { hasText: 'Clock out' }).tap(); await page.waitForTimeout(800); if (await page.locator('main .stepsask').count()) { await page.locator('main .stepsask button', { hasText: 'Clock out, ' }).tap(); await page.waitForTimeout(800); } // w28: closing steps not done are asked first
  const anyway = page.locator('main button', { hasText: /clock out anyway|out anyway/i });
  if (await anyway.count()) { await anyway.first().tap(); await page.waitForTimeout(800); }
  ok(await page.evaluate(() => !SSApp.whoNow()) && /Who.s working\?/.test(await main()) && (await page.locator('#toasttray button', { hasText: 'Undo clock out' }).count()) === 0 // anchor 22 (security): no Undo on the lock screen
    && /Clocked out at .*\. Locked\./.test(await page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | '))), 'right after Clock out: locked, "Locked." and Undo for 10 s');
  await page.waitForTimeout(11000);
  ok(!(await page.locator('#toasttray button', { hasText: 'Undo clock out' }).count()), 'after 10 s no Undo is left on "Who\'s working?"');
  await shot('tablet-w9-locked');
  // clocked out by mistake: tap in again and Clock in
  await tapIn('Alex', '1111'); await go('#/kiosk', 2700);
  await page.locator('main .kioskin').tap(); await page.waitForTimeout(800);
  const a = await alex();
  ok(await page.evaluate(id => { const S = SSApp.state(); return S.shifts.punches[S.site].some(p => p.pid === id && !p.out); }, a.id), 'tapped in again: Clock in works');

  // ---------- 4. a manager still gets the form ----------
  await page.evaluate(() => { SSApp.state().kioskWho = null; SSApp.save(true); });
  await tapIn('Someone else', '3333');
  ok(/for the books|receipt or write-off/.test(await main()), 'a manager tapped in still sees the bookkeeping form');
  await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); const S = SSApp.state(); S.kioskWho = null; S.tier = 'owner'; SSApp.save(true); });

  // ---------- 6. 16 or 17 ----------
  await go('#/team', 1200);
  const f = page.locator('main form.addperson');
  ok(await f.locator('input[name="a1617"]').count() === 1 && /16 or 17/.test(await f.innerText()), 'Add someone has "16 or 17" next to "Under 16"');
  await f.locator('input[name="u16"]').check(); await f.locator('input[name="a1617"]').check();
  ok(!(await f.locator('input[name="u16"]').isChecked()), 'only one age box at a time');
  await f.locator('input[name="n"]').fill('Jo W9'); await f.locator('input[name="pin"]').fill('582917');
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => { const p = SSApp.teamNow().find(x => x.n === 'Jo W9'); return !!p && p.band === '16-17' && !p.under16; }), 'Add to team keeps the band "16-17"');
  const row = page.locator('main .list .item', { hasText: 'Jo W9' });
  ok(/Age 16 or 17/.test(await row.innerText()) && /check [A-Za-z ]+.s rules for 16 and 17 year olds/i.test(await row.innerText()), 'the Team row shows "Age 16 or 17" and the plain note');
  ok((await row.locator('.teenbtn').innerText()).trim() === '16 or 17: yes', 'the row has a "16 or 17: yes" switch');
  await shot('tablet-w9-teen');
  ok(await page.evaluate(() => { const S = SSApp.state(), p = SSApp.teamNow().find(x => x.n === 'Jo W9'); return SSShifts.plan.minorProblem(p, { id: 'x', date: '2026-12-21', start: '16:00', end: '22:00' }, []) === ''; }), 'the schedule does not apply under-16 limits to 16 or 17');
  await row.locator('button', { hasText: 'Under 16: no' }).click(); await page.waitForTimeout(600);
  ok(await page.evaluate(() => { const p = SSApp.teamNow().find(x => x.n === 'Jo W9'); return p.under16 === true && !p.band; }), 'turning on Under 16 takes the 16 or 17 band off');
  const added = await page.evaluate(() => SSApp.teamAdd({ n: 'Lee W9', tier: 'staff', pin: '638204', rate: 12, teen: true }));
  ok(added === 'ok' && await page.evaluate(() => SSApp.teamNow().find(p => p.n === 'Lee W9').band === '16-17'), 'Quick start add (teamAdd) keeps "16 or 17"');

  ok(!errs.length, 'no page errors: ' + errs.join(' | '));
  await b.close();
  end();
})();
