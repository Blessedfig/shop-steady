// Run: node tests/store-tablet-login-test.js. Security review, Dec 24 2026: the store tablet, really signed in (stand-in
// for Supabase). Whose login it uses, what a tap-in opens, who has a PIN, and ending a login for someone who left.
const {open, ok, end, APP} = require('./helpers-signedin');
const T = () => ({main:[{id:'pO', n:'Olive', tier:'owner'}, {id:'pM', n:'Max', tier:'manager'}, {id:'pK', n:'Kayla', tier:'staff'}]});
const db = (role, x) => Object.assign({roles:{'tab@t.local':role, 'olive@t.local':'owner', 'gone@t.local':'staff'}, docs:{
  shifts:{version:1, data:{v:1, team:T(), sched:{main:[]}, punches:{main:[]}, checks:{}, lists:{}, opts:{main:{}}}},
  pay:{version:1, data:{people:{}}}}, pins:{'9999':'pO', '3333':'pM', '1111':'pK'}, levels:{pO:'owner', pM:'manager', pK:'staff'}}, x);
const KIOSK = {'shop-steady-kiosk':'main'};
const go = async (t, id) => { await t.p.evaluate(id => { location.hash = '#/' + id; SSApp.route(); }, id); await t.p.waitForTimeout(500); return t.p.evaluate(() => document.querySelector('main').innerText); };
const tap = async (t, pin) => { await t.p.evaluate(() => SSApp.lockNow()); await go(t, 'kiosk'); // Switch, then the PIN pad
  for (const d of pin) await t.p.locator('main button').getByText(d, {exact:true}).first().click();
  await t.p.waitForTimeout(300); if (!await t.p.evaluate(() => !!SSApp.whoNow())) await t.p.locator('main button', {hasText:/^(Enter|OK|Go|✓)$/}).first().click({timeout:1500}).catch(() => {});
  await t.p.waitForTimeout(700); return t.p.evaluate(() => (SSApp.whoNow() || {}).n || ''); };
const has = (t, s) => t.p.locator(s).count();
const LOCK = /A manager opens this one/;

(async () => {
  // ---- the tablet is signed in as the owner ----
  let t = await open(db('owner'), {}); ok(await t.start('olive@t.local', KIOSK), 'a tablet signed in as the owner is in store mode');
  for (const s of ['safety', 'connectai', 'money', 'team']) ok(LOCK.test(await go(t, s)), 'nobody tapped in: ' + s + ' is locked');
  ok(!/Turn on two-step/.test(await go(t, 'safety')), 'and Sign-in safety shows nothing of the login');
  await t.p.evaluate(() => document.getElementById('pwChange').click()); await t.p.waitForTimeout(200);
  ok(!await has(t, 'input[type=password]:visible'), 'the Password button does not open for whoever stands there');
  ok(await tap(t, '1111') === 'Kayla', 'a clerk taps in');
  ok(!await has(t, '.ownloginnote'), 'a clerk is not told whose login it is');
  for (const s of ['safety', 'connectai']) ok(LOCK.test(await go(t, s)), 'clerk: ' + s + ' stays locked');
  ok(await tap(t, '3333') === 'Max', 'a manager taps in');
  let w = await go(t, 'safety'); ok(!LOCK.test(w) && await has(t, '.notyourlogin') === 1, 'manager: Sign-in safety opens, and says this is someone else\'s login');
  ok(!/Turn on two-step sign-in|Sign out other devices/.test(w) && !await has(t, '.losttablet'), 'manager: none of the owner\'s own switches are there');
  ok(await tap(t, '9999') === 'Olive', 'the owner taps in');
  ok(await has(t, '.ownloginnote') === 1, 'the owner sees one reminder: this tablet has your login');
  await tap(t, '9999');
  ok(await has(t, '.ownloginnote') === 0, 'and not again the next time');
  w = await go(t, 'safety'); ok(!await has(t, '.notyourlogin') && await has(t, '.losttablet') === 1 && /Sign out other devices/.test(w), 'owner: everything is there, with "Lost the store tablet?"');

  // the owner signed in here with an emailed code and has no password yet: the ask to choose one is not for a clerk
  const pwBox = () => t.p.evaluate(() => !!document.querySelector('.sspw-back'));
  const nudge = () => t.p.evaluate(() => { SSPw.afterSignIn(SSApp.sb, {email:'olive@t.local', user_metadata:{}}, 'code', {nudge:(open, later) => { SSApp.pwNudge = {open, later}; }}); SSApp.route(); return !!SSApp.pwNudge; });
  await t.p.evaluate(() => { window.__pw = 0; SSApp.sb.auth.updateUser = async () => { window.__pw++; return {error:null}; }; });
  ok(await tap(t, '1111') === 'Kayla' && await nudge(), 'a clerk taps in while the owner\'s login has no password');
  await go(t, 'home'); ok(!await has(t, '.pwline') && !await has(t, '.nameask'), 'the clerk\'s Today has no "Choose a password" and no "What should we call you?"');
  await t.p.evaluate(() => SSApp.pwNudge.open()); ok(!await pwBox(), 'and the password box does not open for a clerk');
  await tap(t, '3333'); await t.p.evaluate(() => SSApp.pwNudge.open()); ok(!await pwBox(), 'nor for a manager on the owner\'s login');
  await tap(t, '9999'); await t.p.evaluate(() => SSApp.pwNudge.open()); ok(await pwBox(), 'it opens for the owner');
  await t.p.fill('#sspw-new', 'clerk-picked-this'); await t.p.fill('#sspw-again', 'clerk-picked-this');
  await t.p.evaluate(() => { SSApp.state().kioskWho = null; document.querySelector('form.sspw').requestSubmit(); }); await t.p.waitForTimeout(200);
  ok(await t.p.evaluate(() => window.__pw) === 0 && /store tablet/.test(await t.p.evaluate(() => document.querySelector('.sspw .msg').innerText)), 'left open until the tablet locked: saving is refused');
  await t.p.evaluate(() => { document.querySelector('.sspw .later').click(); SSApp.pwNudge = null; });

  // the page an AI sends people to is outside the app, and is refused here
  t.db.calls.length = 0; await t.p.goto(APP + 'connect-ai.html?authorization_id=x1'); await t.p.waitForTimeout(900);
  w = await t.p.evaluate(() => document.body.innerText); ok(/store tablet|shared/i.test(w) && !/Allow this|^Allow$/m.test(w) && !await has(t, 'button:has-text("Allow")'), 'connect-ai.html is refused on the store tablet: ' + w.replace(/\s+/g, ' ').slice(0, 120));
  ok(!t.db.calls.length, 'and asks the server nothing (' + t.db.calls.join() + ')');
  ok(!t.errs.length, 'no page errors ' + t.errs.slice(0, 2).join(' | ')); await t.b.close();

  // ---- connect-ai.html inside another page ----
  t = await open(db('owner'), {files:{'/frame.html':'<!doctype html><iframe src="app/connect-ai.html?demo" width=600 height=600></iframe>'}});
  await t.p.goto(APP.replace('app/', '') + 'frame.html'); await t.p.waitForTimeout(900);
  const inside = t.p.frames().length > 1; // or the page took over the whole window, which is fine too
  ok((inside || /connect-ai/.test(t.p.url())) && !(await Promise.all(t.p.frames().slice(1).map(f => f.evaluate(() => document.body.innerText).catch(() => '')))).join('').match(/Allow/), 'connect-ai.html shows nothing to tap inside another page\'s frame');
  await t.b.close();

  // ---- turning store mode on ----
  t = await open(db('owner'), {}); await t.start('olive@t.local');
  w = await go(t, 'kiosk'); ok(await has(t, '.ownlogin') === 1 && /full access/.test(w), 'turning store mode on as the owner: says the tablet has your full access');
  ok(await t.p.evaluate(() => !localStorage.getItem('shop-steady-kiosk')), 'nothing is switched on by looking');
  ok(await t.p.evaluate(() => { const b = document.querySelector('.deskloginbtn'), u = document.querySelector('.useownlogin'); return b.className.split(' ').includes('btn') && !/ghost|quiet/.test(b.className) && u.className.includes('linkbtn'); }), 'its own Front desk login is the main button, your own login the small one');
  await t.p.click('.deskloginbtn'); await t.p.waitForTimeout(500);
  ok(await t.p.evaluate(() => { const v = [...document.querySelectorAll('main input, main select')].map(x => x.value); return v.includes('Store tablet') && v.includes('staff'); }), 'Team logins opens with "Store tablet, Front desk" filled in');
  await go(t, 'kiosk'); await t.p.click('.useownlogin'); await t.p.waitForTimeout(600);
  ok(await t.p.evaluate(() => localStorage.getItem('shop-steady-kiosk') === 'main'), 'using your own login anyway still works');
  await t.b.close();

  // ---- the tablet's own Front desk login ----
  t = await open(db('staff'), {}); await t.start('tab@t.local', KIOSK);
  await go(t, 'kiosk'); ok(await has(t, '.whotile') === 4 && !await has(t, '.nopins'), 'Front desk login: a tile for each person with a PIN');
  ok(!/Leave store mode \(no manager/.test(await t.p.evaluate(() => document.querySelector('main').innerText)), 'and no way out without a PIN');
  await tap(t, '1111'); await t.p.locator('.kioskin').click(); await t.p.waitForTimeout(2500);
  ok(t.db.docs.shifts.data.punches.main.some(x => x.who === 'Kayla' || x.id && JSON.stringify(x).includes('Kayla') || JSON.stringify(x).includes('pK')), 'Kayla clocks in there and it reaches the shared copy');
  ok(t.db.docs.shifts.data.team.main.length === 3, 'with the team list untouched');
  ok(!t.errs.length, 'no page errors ' + t.errs.slice(0, 2).join(' | ')); await t.b.close();

  t = await open(db('staff', {pins:{'1111':'pK'}}), {}); await t.start('tab@t.local', KIOSK); w = await go(t, 'kiosk');
  ok(/Leave store mode \(no manager PIN set yet\)/.test(w), 'no manager has a PIN: the way out is there, so nobody is stuck'); await t.b.close();
  t = await open(db('staff', {pins:{}}), {}); await t.start('tab@t.local', KIOSK); await go(t, 'kiosk');
  ok(await has(t, '.nopins') === 1, 'nobody has a PIN: "PINs are not set up yet"'); await t.b.close();
  t = await open(db('staff', {old:['pins_who', 'check_pin_level']}), {}); await t.start('tab@t.local', KIOSK); w = await go(t, 'kiosk');
  ok(!await has(t, '.nopins') && await has(t, '.whotile') === 4 && !/Leave store mode \(no manager/.test(w), 'older database: it can\'t tell, so it shows everyone and no way out without a PIN');
  ok(await tap(t, '3333') === 'Max' && await t.p.evaluate(() => SSApp.levelOf(SSApp.whoNow())) === 'manager', 'older database: a manager\'s PIN works as before'); await t.b.close();

  // ---- the level comes from the database, not from the list anyone at the counter can write to ----
  const bent = db('owner'); bent.docs.shifts.data.team.main[2].tier = 'owner';
  t = await open(bent, {}); await t.start('olive@t.local', KIOSK); await tap(t, '1111');
  ok(await t.p.evaluate(() => SSApp.levelOf(SSApp.whoNow())) === 'staff', 'Kayla made "owner" in the Team list still taps in as Front desk');
  ok(LOCK.test(await go(t, 'money')) && LOCK.test(await go(t, 'team')), 'and Money and Team stay locked'); await t.b.close();
  const unk = db('owner', {levels:{}}); t = await open(unk, {}); await t.start('olive@t.local', KIOSK); await tap(t, '3333');
  ok(await t.p.evaluate(() => SSApp.levelOf(SSApp.whoNow())) === 'lead' && LOCK.test(await go(t, 'money')), 'the database knows no level for them: Shift lead at most'); await t.b.close();
  t = await open(db('staff'), {}); await t.start('tab@t.local', KIOSK); await tap(t, '9999');
  ok(await t.p.evaluate(() => SSApp.myRole) === 'staff' && await t.p.evaluate(() => SSApp.state().tier) === 'staff', 'the owner tapped in on a Front desk login never gets more than that login has'); await t.b.close();

  // ---- "This person left" when their login could not be ended ----
  const left = db('owner'); let down = true, tries = 0;
  left.docs.shifts.data.team.main.push({id:'pG', n:'Gone Gary', tier:'staff', left:'2026-12-20', leftBy:'Max'}); // a manager marked it: only the owner can end the login
  left.docs.pay.data.people.pG = {wasEmail:'gone@t.local', endLogin:'2026-12-20'};
  t = await open(left, {}); t.db.old = ['remove_member']; await t.start('olive@t.local');
  await t.p.evaluate(() => SSApp.endLogins()); await t.p.waitForTimeout(300);
  ok(t.db.calls.includes('remove_member') && t.db.roles['gone@t.local'], 'their login is still on, and the owner\'s device tried');
  w = await go(t, 'team'); ok(await t.p.evaluate(() => { document.querySelectorAll('main details').forEach(d => { d.open = true; }); return !!document.querySelector('.loginstillon'); }), 'Team says the login is still on');
  t.db.old = []; await t.p.evaluate(() => SSApp.endLogins()); await t.p.waitForTimeout(2500);
  ok(!t.db.roles['gone@t.local'], 'the next try ends it');
  ok(t.db.docs.shifts.data.team.main.find(x => x.id === 'pG').loginOff && !(t.db.docs.pay.data.people.pG || {}).endLogin, 'and it is marked done for everyone');
  const n = t.db.calls.filter(x => x === 'remove_member').length; await t.p.evaluate(() => SSApp.endLogins()); ok(t.db.calls.filter(x => x === 'remove_member').length === n, 'and not asked again');
  ok(!t.errs.length, 'no page errors ' + t.errs.slice(0, 2).join(' | ')); await t.b.close();

  // ---- which login the lost tablet uses ----
  const lost = db('owner'); lost.docs.shifts.data.punches.main.push({id:'u1', who:'Kayla', pid:'pK', in:'2026-12-23T16:00:00Z', out:'2026-12-23T20:00:00Z', via:'tablet', by:'tab@t.local'});
  t = await open(lost, {}); await t.start('olive@t.local'); await go(t, 'safety');
  w = await t.p.evaluate(() => (document.querySelector('.losttablet') || {}).innerText || ''); ok(/tab@t\.local/.test(w) && /cut off at once/.test(w) && await has(t, '.losttablet a[href="#/logins"]'), 'Lost the store tablet: names its login and where to remove it');
  await t.b.close(); end();
})();
