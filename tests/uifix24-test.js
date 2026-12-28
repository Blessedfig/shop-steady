// Dec 24 fixes at the counter: check a customer's rewards phone number (Front desk too), a drawer count this login may not
// see never reads as "balanced", and on the shared store tablet nothing is credited to the login's owner after Switch, a
// half note stays with the person who wrote it, and wrong PINs count against the name that was tapped.
// Run: node tests/uifix24-test.js [screenshot folder]
const path = require('path');
const { chromium } = require('playwright');
const fs = require('fs');
const { open, ok, end, ROOT } = require('./helpers-signedin.js');
const OUT = process.argv[2] || '';

const team = [{ id: 'pO', n: 'Olive', tier: 'owner' }, { id: 'pK', n: 'Kayla', tier: 'staff' }, { id: 'pM', n: 'Max', tier: 'manager' }];
const db = (role, rpc) => ({
  roles: { 'me@t.local': role },
  docs: {
    shifts: { version: 1, data: { v: 1, team: { main: team }, sched: { main: [] }, punches: { main: [] }, checks: {}, lists: {}, published: {} } },
    mods: { version: 1, data: { main: { rewards: { on: true, tiers: ['lead', 'manager', 'owner'] }, till: { on: true, tiers: ['staff', 'lead', 'manager', 'owner'] } } } },
  },
  pins: { 1111: 'pK', 3333: 'pM' },
  levels: { pK: 'staff', pM: 'manager', pO: 'owner' },
  rpc: rpc || {},
});
const go = async (t, hash) => { await t.p.evaluate(h => { location.hash = '#/clock'; location.hash = h; SSApp.route(); }, '#/' + hash); await t.p.waitForTimeout(900); return t.p.locator('main').innerText(); };
const shot = (p, n) => OUT ? p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;

(async () => {
  // ---- 1. a Front desk login checks a rewards phone ----
  const got = [];
  let t = await open(db('staff', { rewards_confirm_phone: a => { got.push(a); return 'Sam Rivera'; } }), {});
  await t.start('me@t.local');
  let w = await go(t, 'home');
  ok(await t.p.locator('main details.later a[href="#/cardcheck"]').count() === 1 && await t.p.locator('main > * > .bigtiles > a[href="#/cardcheck"]').count() === 0, 'Today: under More, not one more big button');
  await go(t, 'ringup');
  ok(await t.p.locator('main .ringjump a[href="#/cardcheck"]').count() === 1, 'Ring up a sale has a small door to it');
  w = await go(t, 'cardcheck');
  ok(/Check a rewards phone number/.test(w), 'Front desk can open the screen');
  const no = t.p.locator('main input[aria-label="Card number"]'), ph = t.p.locator('main input[inputmode=tel]'), said = t.p.locator('main [role=status]').last();
  await no.fill('40128833'); await no.press('Enter');
  ok(got.length === 0 && await ph.evaluate(e => e === document.activeElement), 'a scan that ends with Enter moves on to the phone box');
  await ph.fill('555-1234'); await t.p.locator('main button[type=submit]').click(); await t.p.waitForTimeout(200);
  ok(got.length === 0 && /all 10 digits/.test(await t.p.locator('main form').innerText()), 'a short number is asked again');
  await ph.fill('(715) 555-1234'); await t.p.locator('main button[type=submit]').click(); await t.p.waitForTimeout(500);
  ok(got.length === 1 && got[0].p_member_no === '40128833' && /715/.test(got[0].p_phone) && /Done: Sam Rivera/.test(await said.innerText()), 'one tap confirms it and says whose card');
  await shot(t.p, 'cardcheck');
  t.db.rpc.rewards_confirm_phone = null; t.db.old.push('rewards_confirm_phone');
  await no.fill('40128833'); await ph.fill('7155551234'); await t.p.locator('main button[type=submit]').click(); await t.p.waitForTimeout(500);
  ok(/needs its update first/.test(await said.innerText()), 'an older database: plain words');
  ok(/rewards are not switched on/i.test(await t.p.evaluate(() => { const S = SSApp.state(); S.mods[S.site].rewards.on = false; SSApp.route(); return document.querySelector('main').innerText; })), 'rewards off: it says so');

  // ---- 2. someone else's drawer count, as the database gives it to Front desk ----
  const NEVER = /balanced|NaN|undefined|\bover\b.*limit|\$0\.00 (over|short)/i;
  await t.p.evaluate(() => { const A = SSApp, S = A.state(), now = new Date().toISOString(), me = A.me(); A.go('till');
    S.till = S.till || { trained: {} }; S.till.trained = Object.assign({}, S.till.trained, { [me]: now }); S.till.sites = S.till.sites || {};
    const st = S.till.sites[S.site] = Object.assign({ float: 150, allow: 5 }, S.till.sites[S.site]);
    st.sessions = [{ id: 'h1', site: S.site, who: me, closedBy: me, inAt: now, closeAt: now, left: 150, late: [] }]; });
  w = await go(t, 'till');
  ok(/result is with the manager/i.test(w) && !NEVER.test(w), 'Cash drawer: "result is with the manager", never balanced or NaN');
  await shot(t.p, 'till-hidden');
  w = await t.p.evaluate(() => { const c = SSApp.tillCard(SSApp.me()); return c ? c.textContent : ''; });
  ok(/result is with the manager/.test(w) && !NEVER.test(w), 'the clock card too: ' + w.slice(0, 80));
  await t.p.evaluate(() => { const S = SSApp.state(), o = S.till.sites[S.site].sessions[0]; o.toSafe = 40; });
  w = await go(t, 'till');
  ok(/result is with the manager/i.test(w) && !NEVER.test(w), 'and the card right after a count-out');
  ok(!t.errs.length, 'no page errors ' + t.errs.slice(0, 2).join(' | ')); await t.b.close();

  // ---- 3. the store tablet signed in as the owner ----
  const asked = [], d = db('owner', { my_name: () => 'Olive Owner', check_pin: a => { asked.push(a); return 'p_person' in a ? { id: a.p_pin === '1111' && a.p_person === 'pK' ? 'pK' : null, left: 4 } : { id: { 1111: 'pK', 3333: 'pM' }[a.p_pin] || null, left: 4 }; } });
  t = await open(d, {}); await t.start('me@t.local', { 'shop-steady-kiosk': 'main' });
  const tap = async (name, pin) => { await t.p.evaluate(() => SSApp.lockNow()); await t.p.waitForTimeout(500);
    if (name) await t.p.locator('main .whotile', { hasText: name }).click();
    for (const k of pin) await t.p.locator('main .pinkeys button[aria-label="' + k + '"]').click();
    await t.p.locator('main .pinkeys button[aria-label="Enter"]').click(); await t.p.waitForTimeout(900);
    return t.p.evaluate(() => (SSApp.whoNow() || {}).n || null); };
  await go(t, 'kiosk');
  ok(await t.p.evaluate(() => SSApp.me()) === 'Store tablet' && await t.p.evaluate(() => SSShifts.meName()) === 'Store tablet', 'nobody tapped in: work is the store tablet\'s, not the owner\'s');
  ok(await tap('Kayla', '3333') === null && asked[0].p_person === 'pK', 'the tapped name goes with the PIN, and another person\'s PIN does not open it');
  ok(await tap('Kayla', '1111') === 'Kayla' && await t.p.evaluate(() => SSApp.me()) === 'Kayla', 'the right one does');
  await go(t, 'handoff'); await t.p.locator('main textarea[name=left]').fill('Kayla wrote this half note'); await go(t, 'clock');
  await t.p.evaluate(() => SSApp.lockNow()); await t.p.waitForTimeout(400); await go(t, 'handoff');
  const left = () => t.p.locator('main textarea[name=left]').inputValue().catch(() => '');
  ok(await left() === '', 'after Switch the half note is gone from the screen');
  ok(await tap('Someone else', '3333') === 'Max' && !('p_person' in asked[asked.length - 1]), 'Someone else: any PIN, no name sent');
  await go(t, 'handoff'); ok(await left() === '', 'the next person does not see it');
  await tap('Kayla', '1111'); await go(t, 'handoff'); ok(await left() === 'Kayla wrote this half note', 'Kayla gets it back');
  // an older database has no check with a name
  d.rpc.check_pin = (a) => ({ id: { 1111: 'pK', 3333: 'pM' }[a.p_pin] || null, left: 4 });
  await t.ctx.route(/rpc\/check_pin$/, r => /p_person/.test(r.request().postData() || '') ? r.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.check_pin(p_person, p_pin, p_site) in the schema cache' }) }) : r.fallback());
  ok(await tap('Kayla', '1111') === 'Kayla', 'an older database: tapping in works as before');
  ok(!t.errs.length, 'no page errors ' + t.errs.slice(0, 2).join(' | ')); await t.b.close();

  // ---- 4. a shift lead's list, and what the customer reads ----
  const mem = (o) => Object.assign({ user_id: 'a', email: 'sam@example.com', name: 'Sam', phone: '7155551234', member_no: '40128833', balance: 5, year_points: 5, tier: 'Reader', linked: true }, o);
  got.length = 0; let rows = [mem({ phone_ok: false })];
  t = await open(db('lead', { rewards_members_list: () => rows, rewards_confirm_phone: a => { got.push(a); return 'Sam'; } }), {});
  await t.ctx.route(/rest\/v1\/rewards_program/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ name: 'R', on_air: true, tiers: [], rewards: [], deals: [] }) }));
  await t.start('me@t.local'); w = await go(t, 'rewards');
  ok(/phone not checked yet/.test(w), 'the member row says the phone is not checked yet');
  await t.p.locator('main details.item summary').first().click(); await t.p.waitForTimeout(500);
  await shot(t.p, 'rewards-row');
  await t.p.locator('main .phonecheck input').fill('7155551234'); await t.p.locator('main .phonecheck button').click(); await t.p.waitForTimeout(400);
  ok(got.length === 1 && got[0].p_member_no === '40128833', 'the same button checks it there');
  rows = [mem({})]; w = await go(t, 'rewards');
  ok(/Sam/.test(w) && !/not checked yet/.test(w), 'a database without phone_ok shows nothing new');
  ok(!t.errs.length, 'no page errors ' + t.errs.slice(0, 2).join(' | ')); await t.b.close();

  const b = await chromium.launch(), ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  let flag = 'phone_ok: false,';
  await ctx.route('https://shop.test/**', r => { const f = path.join(ROOT, new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '')); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    let body = fs.readFileSync(f); if (/rewards-app\.js$/.test(f)) body = String(body).replace("phone: '7155551234',", "phone: '7155551234'," + flag);
    r.fulfill({ status: 200, body, contentType: types[path.extname(f)] || 'application/octet-stream' }); });
  const p = await ctx.newPage(), card = async () => { await p.goto('https://shop.test/shop-steady/app/rewards.html?demo#scan'); await p.reload(); await p.waitForTimeout(700); if (!await p.locator('.card.member .bc').count()) await p.locator('a,button', { hasText: /^\W*(Scan|Card)/ }).first().click(); await p.waitForTimeout(400); return p.locator('main').innerText(); };
  w = await card(); await shot(p, 'customer-card');
  ok(/show this card at the counter once/.test(w) && /Until then, give your email/.test(w) && /At the counter, say \S+@/.test(w), 'the customer reads: show the card once, email until then');
  flag = ''; w = await card();
  ok(!/show this card at the counter once/.test(w) && /At the counter, say \(715\)/.test(w), 'without phone_ok: as before');
  await b.close(); end();
})();
