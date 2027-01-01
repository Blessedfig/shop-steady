// Wave 7 (Dec 24, bot reports zv305, zv306): security on People > Team and Settings > Team logins.
//   1. Only the owner sets the owner's PIN; a manager sets PINs below manager level, or their own. A manager's or the
//      owner's PIN change by someone else lands on the owner's Asked of you, with Seen.
//   2. A manager adding a manager, or pay above the top staff rate, waits for the owner's OK (OK it / Turn down);
//      anyone else a manager adds is a note for the owner.
//   3. "Which login is ...?" never offers the owner's login.
//   4. On the store tablet, Settings says "Only the owner opens this one".
//   5. Turning on "Under 16" asks first; Add to team with a bad email says what is wrong.
//   6. Team logins: added by, last phone clock-in, and "Not on Team" (checked with a stand-in server).
// Run: node tests/sec-w7-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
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
  page.on('dialog', d => d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1, null, { timeout: 15000 });
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, wait) => { await page.evaluate(hs => { location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap(); await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(600); };
  const tile = n => page.locator('main .whotile', { hasText: n }).first();
  const tapIn = async (n, pin) => { await go('#/kiosk', 900); await tile(n).tap(); await pad(pin); };
  const sw = async () => { await page.locator('main .whoswitch').tap(); await page.waitForTimeout(600); };
  const st = () => page.evaluate(() => { const S = SSApp.state(); return { tier: S.tier, role: SSApp.myRole, login: SSApp.loginRole }; });

  // store mode on the owner's tablet, nobody clocked in
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null;
    (S.shifts.punches[S.site] || []).forEach(p => { if (!p.out) p.out = p.in; }); SSApp.save(true); });


  // ---------- 4. Settings, locked ----------
  await go('#/settings', 1200);
  ok(/Only the owner opens this one/.test(await main()), 'Settings on the locked tablet: "Only the owner opens this one"');
  await go('#/money', 1200);
  ok(/A manager opens this one/.test(await main()), 'Money on the locked tablet still says "A manager opens this one"');

  // ---------- 1. PINs ----------
  await tapIn('Jordan', '3333');
  ok((await st()).tier === 'manager', 'the manager tapped in');
  await go('#/team', 1500);
  const row = n => page.locator('main .item').filter({ has: page.locator(':scope > b', { hasText: n }) }).first(); // p14: other rows now say "Only the owner changes…"
  ok(await row('Owner').locator('button', { hasText: /PIN/ }).count() === 0 && await page.locator('main button[aria-label="Change PIN for Owner"], main button[aria-label="Set a PIN for Owner"]').count() === 0, 'no PIN button on the owner\'s row for a manager');
  ok(await row('Alex (sample)').locator('button', { hasText: /PIN/ }).count() === 1, 'a manager can still set a staff PIN');
  ok(await row('Jordan (sample)').locator('button', { hasText: /PIN/ }).count() === 1, 'a manager can change their own PIN');
  await row('Jordan (sample)').locator('button', { hasText: /PIN/ }).click();
  await page.locator('main .pinbox input').fill('3344'); await page.locator('main .pinbox button[type=submit]').click(); await page.waitForTimeout(800);
  let notes = await page.evaluate(() => { const S = SSApp.state(); return ((S.pay.teamOK || {})[S.site] || []).map(o => o.kind + ':' + o.t); });
  ok(notes.some(t => /note:The PIN for Jordan \(Store manager\) was changed/.test(t)), 'a manager\'s PIN change is a note for the owner: ' + notes.join(' | '));
  await shot('sec-w7-team-manager');

  // ---------- 5. Under 16 asks; bad email ----------
  let asked = '';
  page.removeAllListeners('dialog'); page.on('dialog', d => { asked = d.message(); d.dismiss(); });
  await row('Alex (sample)').locator('button', { hasText: 'Under 16: no' }).click(); await page.waitForTimeout(500);
  ok(/Mark Alex as under 16\?/.test(asked), 'Under 16 asks first: ' + asked);
  ok(!(await page.evaluate(() => SSApp.state().shifts.team[SSApp.state().site].find(p => p.n === 'Alex (sample)').under16)), 'saying no leaves Under 16 off');
  page.removeAllListeners('dialog'); page.on('dialog', d => d.accept());
  const add = page.locator('main form', { hasText: 'Add someone' }).last();
  await add.locator('input[name=n]').fill('Test Person');
  await add.locator('input[name=em]').fill('3335');
  await add.locator('input[name=pin]').fill('3335');
  await add.locator('button[type=submit]').click(); await page.waitForTimeout(500);
  ok(/email does not look right/.test(await add.locator('.adderr').innerText().catch(() => '')), 'a bad email: Add to team says the email is wrong');

  // ---------- 2. adding people ----------
  await add.locator('input[name=em]').fill('');
  await add.locator('select[name=tier]').selectOption('manager');
  await add.locator('input[name=rate]').fill('40');
  await add.locator('button[type=submit]').click(); await page.waitForTimeout(900);
  let s2 = await page.evaluate(() => { const S = SSApp.state(); return { on: S.shifts.team[S.site].some(p => p.n === 'Test Person'), w: ((S.pay.teamOK || {})[S.site] || []).filter(o => o.kind === 'add' && !o.done).length }; });
  ok(!s2.on && s2.w === 1, 'a manager adding a manager at $40/h: not on the team, waiting for the owner');
  ok(/Waiting for the owner's OK/.test(await main()), 'Team shows what waits for the owner');
  const add2 = page.locator('main form', { hasText: 'Add someone' }).last();
  await add2.locator('input[name=n]').fill('New Clerk');
  await add2.locator('select[name=tier]').selectOption('staff');
  await add2.locator('input[name=rate]').fill('13');
  await add2.locator('input[name=pin]').fill('2468');
  await add2.locator('button[type=submit]').click(); await page.waitForTimeout(900);
  s2 = await page.evaluate(() => { const S = SSApp.state(); return { on: S.shifts.team[S.site].some(p => p.n === 'New Clerk'), n: ((S.pay.teamOK || {})[S.site] || []).filter(o => o.kind === 'note' && /New Clerk/.test(o.t)).length }; });
  ok(s2.on && s2.n === 1, 'a staff person at a normal rate is added, and the owner gets a note');
  const add3 = page.locator('main form', { hasText: 'Add someone' }).last();
  await add3.locator('input[name=n]').fill('Rich Clerk');
  await add3.locator('select[name=tier]').selectOption('staff');
  await add3.locator('input[name=rate]').fill('30');
  await add3.locator('input[name=pin]').fill('8642');
  await add3.locator('button[type=submit]').click(); await page.waitForTimeout(900);
  s2 = await page.evaluate(() => { const S = SSApp.state(); return { on: S.shifts.team[S.site].some(p => p.n === 'Rich Clerk') }; });
  ok(!s2.on, 'staff pay above the top staff rate waits for the owner too');

  await sw();

  // ---------- 1/2. the owner sees and decides ----------
  await go('#/kiosk', 900); await tile('Owner').tap().catch(() => {}); await pad('9999');
  ok((await st()).tier === 'owner', 'the owner tapped in');
  await go('#/asked', 1500);
  const t = await main();
  ok(/The PIN for Jordan/.test(t) && /Add Test Person as Store manager at \$40\.00\/h/.test(t) && /New Clerk/.test(t), 'Asked of you lists the PIN change, the waiting add and the note');
  await shot('sec-w7-asked');
  await page.locator('main .teamok', { hasText: 'Test Person' }).locator('button', { hasText: 'Turn down' }).click(); await page.waitForTimeout(600);
  await page.locator('main .teamok', { hasText: 'Rich Clerk' }).locator('button', { hasText: 'OK it' }).click(); await page.waitForTimeout(600);
  s2 = await page.evaluate(() => { const S = SSApp.state(); const r = S.shifts.team[S.site].find(p => p.n === 'Rich Clerk');
    return { tp: S.shifts.team[S.site].some(p => p.n === 'Test Person'), rich: !!r, rate: r && S.pay.people[r.id] && S.pay.people[r.id].rate }; });
  ok(!s2.tp, 'Turn down: Test Person is not on the team');
  ok(s2.rich && s2.rate === 30, 'OK it: Rich Clerk joins at the asked rate');
  await page.locator('main .teamok', { hasText: 'The PIN for Jordan' }).locator('button', { hasText: 'Seen' }).click(); await page.waitForTimeout(600);
  ok(!/The PIN for Jordan/.test(await main()), 'Seen: the PIN note leaves Asked of you');
  // the owner may set the owner's PIN
  await go('#/team', 1500);
  ok(await row('Owner').locator('button', { hasText: /PIN/ }).count() === 1, 'the owner sees a PIN button on their own row');
  await sw();

  // ---------- 3 and 6. with a stand-in server: the login picker and Team logins ----------
  await tapIn('Owner', '9999').catch(async () => { await go('#/kiosk'); await pad('9999'); });
  await page.evaluate(() => { const S = SSApp.state(), j = S.shifts.team[S.site].find(p => p.n === 'Jordan (sample)');
    S.pay.people[j.id] = Object.assign(S.pay.people[j.id] || {}, { email: 'jordan@test.local' });
    S.pay.logins = { 'jordan@test.local': { by: 'Owner', at: '2026-12-20T15:00:00Z' } };
    (S.shifts.punches[S.site] || []).push({ id: 'w7p', pid: j.id, who: j.n, in: '2026-12-22T15:00:00Z', out: '2026-12-22T20:00:00Z', by: 'jordan@test.local' });
    const L = [{ email: 'owner@test.local', role: 'owner', name: 'Owner' }, { email: 'jordan@test.local', role: 'manager', name: 'Jordan' },
      { email: 'alex@test.local', role: 'staff', name: 'Alex' }, { email: 'odd@example.com', role: 'staff', name: null }];
    SSApp.sb = { rpc: async n => ({ data: n === 'list_members' ? L : n === 'pins_set' ? [] : null }), functions: { invoke: async () => ({}) } };
    SSApp.demo = false; SSApp.myRole = 'owner'; SSApp.myEmail = 'owner@test.local'; });
  await go('#/team', 1800);
  await row('Jordan (sample)').locator('.loginline button', { hasText: 'Change' }).click(); await page.waitForTimeout(400);
  const lo = await page.locator('main .linkbox select option').allInnerTexts();
  ok(lo.length > 1 && !lo.some(o => /owner@test\.local/.test(o)), '"Which login is Jordan?" leaves out the owner\'s login: ' + lo.join(', '));
  await page.locator('main .linkbox input[type=email]').fill('owner@test.local');
  await page.locator('main .linkbox button', { hasText: /^Link$/ }).click(); await page.waitForTimeout(400);
  ok(await page.evaluate(() => { const S = SSApp.state(), j = S.shifts.team[S.site].find(p => p.n === 'Jordan (sample)'); return S.pay.people[j.id].email; }) === 'jordan@test.local', 'typing the owner\'s login is refused');
  const facts = await page.evaluate(L => L.map(m => { const el = SSApp.loginFacts(m); return { e: m.email, t: el.innerText || el.textContent, flag: !!el.querySelector('.nomatch') }; }), [
    { email: 'owner@test.local', role: 'owner' }, { email: 'jordan@test.local', role: 'manager' }, { email: 'odd@example.com', role: 'staff' }]);
  const fx = e => facts.find(f => f.e === e);
  ok(/Added by Owner on Dec 20/.test(fx('jordan@test.local').t) && /Last clock-in from their phone: Dec 22/.test(fx('jordan@test.local').t), 'Team logins: added by and last phone clock-in: ' + fx('jordan@test.local').t);
  ok(/Added before the app kept track/.test(fx('odd@example.com').t) && /That is you/.test(fx('owner@test.local').t), 'Team logins: "Added before the app kept track", and "That is you" on your own');
  ok(fx('odd@example.com').flag && !fx('jordan@test.local').flag && !fx('owner@test.local').flag, 'a login that matches nobody on Team is flagged; the owner\'s and Jordan\'s are not');
  await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); SSApp.state().kioskWho = null; });
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
