// Run: node tests/device-copy-test.js. What a device keeps of the store, and when it comes off (sync.js wipe, shell.js).
// Security review, Dec 24 2026: a phone kept pay, HR and customer records after its person was let go.
//   Comes off: off the team, signed out from elsewhere or by the time limit, "Sign out and leave store mode", a lower level.
//   Stays: no internet, a server error, a sign-in that ran out but can still be renewed. Offline work is never lost.
const {open, ok, end, APP} = require('./helpers-signedin');
const team = {main:[{id:'pO', n:'Olive', tier:'owner'}, {id:'pM', n:'Max', tier:'manager'}, {id:'pK', n:'Kayla', tier:'staff'}]};
const fresh = () => ({roles:{'max@t.local':'manager', 'olive@t.local':'owner'}, docs:{
  shifts:{version:3, data:{v:1, team, sched:{main:[]}, punches:{main:[]}, checks:{}, lists:{}, opts:{main:{}}}},
  pay:{version:2, data:{people:{pM:{rate:'SECRET-PAY'}}}}, hr:{version:2, data:{files:[{id:'h1', t:'SECRET-HR'}]}},
  custmem:{version:2, data:{people:[{id:'c1', n:'SECRET-CUST'}]}},
  notes:{version:5, data:{list:[{id:'n1', t:'SECRET-NOTE one'}, {id:'n2', t:'SECRET-NOTE two'}]}}}});
const drafts = p => p.evaluate(() => { for (const k of ['ss-needowner-draft:Max', 'ss-jot-page-Max', 'ss-jot-page-home-Max', 'shop-steady-meeting-draft:Max', 'ss-wantdraft', 'ss-lockdraft']) localStorage.setItem(k, 'SECRET-DRAFT'); localStorage.setItem('shop-steady-mode', 'expert'); });
const unsent = p => p.evaluate(() => { const S = SSApp.state(); S.notes.list.push({id:'mine', t:'MY-UNSENT'}); SSApp.save(true); });
const photo = p => p.evaluate(() => new Promise(ok => { const r = indexedDB.open('shop-steady-photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => { const t = r.result.transaction('p', 'readwrite'); t.objectStore('p').put('SECRET-PHOTO', 'old1'); t.objectStore('p').put('WAITING-PHOTO', 'new1'); t.oncomplete = () => { r.result.close(); localStorage.setItem('shop-steady-photoq', '["new1"]'); ok(); }; }; }));

(async () => {
  let x = await open(fresh()), {p, db} = x;
  const back = async (db2, o) => { Object.assign(db, {mode:'ok', saves:[]}, db2); await x.blank(); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); db.roles = fresh().roles; db.docs = fresh().docs; await x.start('max@t.local', o); };

  // ---------- stays ----------
  await x.start('max@t.local');
  ok((await x.finds('SECRET-PAY')).length >= 2, 'a manager\'s phone keeps its copy (localStorage and IndexedDB), so the test means something');
  await unsent(p); db.mode = 'net'; await p.reload(); await x.wait('in'); await p.waitForTimeout(600);
  ok(await x.wait('in') && (await x.finds('SECRET-PAY')).length >= 2 && (await x.finds('MY-UNSENT')).length > 0, 'opened with no internet: the app opens and nothing comes off');
  db.mode = 'ok'; await p.reload(); await x.wait('in'); await p.waitForTimeout(1500);
  ok(JSON.stringify(db.docs.notes.data).includes('MY-UNSENT'), 'and the change made before goes out once it is back');

  await back(); await unsent(p); db.mode = '500'; await p.reload(); await x.wait('in'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => !document.getElementById('app').hidden && !!Object.keys(localStorage).find(k => /auth-token/.test(k))) && (await x.finds('SECRET-PAY')).length >= 2 && (await x.finds('MY-UNSENT')).length > 0, 'a server error at opening: still signed in, nothing comes off');

  await back(); await unsent(p); await x.setLogin('max@t.local', -100); db.mode = 'net'; await p.reload(); await x.wait('gate'); await x.wait('said', 'could not be renewed');
  ok((await x.finds('SECRET-PAY')).length >= 2 && (await x.finds('MY-UNSENT')).length > 0 && await x.wait('said', 'Everything on this device is kept'), 'a sign-in that ran out while offline: kept, and it says so');
  db.mode = '500'; await p.reload(); await x.wait('gate'); await p.waitForTimeout(1500);
  ok((await x.finds('SECRET-PAY')).length >= 2 && (await x.finds('MY-UNSENT')).length > 0, 'the same with the server down: kept');
  db.mode = 'ok'; await p.reload(); await x.wait('in'); await p.waitForTimeout(1500);
  ok(JSON.stringify(db.docs.notes.data).includes('MY-UNSENT') && db.docs.notes.data.list.length === 3, 'back online it renews by itself, opens, and sends the change');

  // ---------- off the team ----------
  await back(); await unsent(p); await drafts(p); await photo(p); delete db.roles['max@t.local']; db.saves = [];
  await p.reload(); await x.wait('gate'); await x.wait('said', 'no longer on the store'); await p.waitForTimeout(800);
  let left = (await x.finds('SECRET')).concat(await x.finds('MY-UNSENT'), await x.finds('WAITING-PHOTO'), await x.finds('auth-token'));
  ok(!left.length, 'removed from the store, then the app opens: nothing of the store is left, their unsent changes included' + (left.length ? ': ' + left : ''));
  ok(!db.saves.length, 'and nothing of theirs was sent');
  ok((await p.evaluate(() => localStorage.getItem('shop-steady-mode'))) === 'expert' && !Object.keys(await x.device()).some(k => /auth-token|shop-steady-who/.test(k)), 'device settings stay, the sign-in and whose copy it was do not');
  await back(); delete db.roles['max@t.local']; await p.evaluate(() => SSApp.sync.pull().catch(() => {})); await x.wait('gate'); await p.waitForTimeout(500);
  ok(!(await x.finds('SECRET')).length && await x.wait('said', 'no longer on the store'), 'removed while the app is open: the next check takes it off');
  ok(!(await p.evaluate(() => document.querySelector('#main').textContent.trim())), 'and the last screen is gone behind the sign-in');

  // ---------- signed out elsewhere, or by the time limit ----------
  await back(); await unsent(p); await drafts(p); await photo(p); await p.evaluate(k => localStorage.removeItem(k), x.key()); await p.reload(); await x.wait('gate'); await p.waitForTimeout(1500);
  left = await x.finds('SECRET');
  ok(!left.length, 'the app opens and nobody is signed in any more: the copy is gone' + (left.length ? ': ' + left : ''));
  ok((await x.finds('MY-UNSENT')).join() === 'shop-steady-parked' && (await x.finds('WAITING-PHOTO')).length === 1, 'only what they had not sent is kept aside, without the records around it');
  db.docs.notes.data.list.push({id:'n3', t:'someone else, later'}); db.docs.notes.version++; db.saves = [];
  await x.setLogin('max@t.local'); await p.reload(); await x.wait('in'); await p.waitForTimeout(1800);
  ok(db.docs.notes.data.list.map(n => n.id).sort().join() === 'mine,n1,n2,n3' && !(await p.evaluate(() => localStorage.getItem('shop-steady-parked') || '{}')).includes('MY-UNSENT'), 'signing in again sends it, on top of everyone else\'s records');
  await back(); await x.setLogin('max@t.local', -100); db.mode = 'revoked'; await p.reload(); await x.wait('gate'); await p.waitForTimeout(1500);
  ok(!(await x.finds('SECRET')).length, 'signed out from another phone: the copy comes off when the app opens');
  await back(); await p.evaluate(() => { const S = SSApp.state(); S.notes.list = S.notes.list.filter(n => n.id !== 'n1'); S.notes.list.find(n => n.id === 'n2').t = 'two, fixed'; SSApp.save(true); }); await p.evaluate(k => localStorage.removeItem(k), x.key()); await p.reload(); await x.wait('gate'); await p.waitForTimeout(1200);
  await x.setLogin('max@t.local'); await p.reload(); await x.wait('in'); await p.waitForTimeout(1800);
  ok(JSON.stringify(db.docs.notes.data.list) === '[{"id":"n2","t":"two, fixed"}]' && db.docs.pay.data.people.pM.rate === 'SECRET-PAY', 'an unsent edit and an unsent removal survive it too, and other areas are untouched');

  // ---------- sign out by hand ----------
  await back(); await drafts(p); await p.evaluate(() => document.getElementById('signOut').click()); await p.waitForTimeout(1800);
  ok(!(await x.finds('SECRET')).length, 'Sign out: no records and no half-typed notes left, the one to the owner included');
  await back(); await unsent(p); db.mode = 'net'; await p.evaluate(() => document.getElementById('signOut').click()); await p.waitForTimeout(3500);
  ok(!(await x.finds('SECRET')).length && !Object.keys(await x.device()).some(k => /auth-token/.test(k)) && (await x.finds('MY-UNSENT')).join() === 'shop-steady-parked', 'Sign out with no internet really signs out, and keeps only the unsent change');

  // ---------- sign out and leave store mode ----------
  await back({pins:{1111:'pK', 3333:'pM'}, levels:{pM:'manager'}}, {'shop-steady-kiosk':'main'}); await p.evaluate(() => { location.hash = '#/kiosk'; }); await p.waitForTimeout(900);
  await p.locator('button', {hasText:'Sign out and leave store mode'}).click(); await p.waitForTimeout(300);
  // anchor 7 (a11): it takes an owner's or a manager's PIN; a staff PIN does not sign the tablet out
  const leavePin = async pin => { for (const k of pin) await p.locator('.leavepin .pinkeys button[aria-label="' + k + '"]').click(); await p.locator('.leavepin .pinkeys button[aria-label="Enter"]').click(); await p.waitForTimeout(1200); };
  await leavePin('1111');
  ok((await x.finds('SECRET')).length > 0 && !!(await p.evaluate(() => localStorage.getItem('shop-steady-kiosk'))) && await p.locator('.leavepin').count() === 1, 'a staff PIN does not sign the store tablet out');
  await leavePin('3333'); await p.waitForTimeout(1500);
  ok(!(await x.finds('SECRET')).length && !(await p.evaluate(() => localStorage.getItem('shop-steady-kiosk'))), 'Sign out and leave store mode takes the copy off');

  // ---------- a lower level ----------
  await back(); await photo(p); db.roles['max@t.local'] = 'staff'; await p.reload(); await x.wait('in'); await p.waitForTimeout(1000);
  left = (await x.finds('SECRET-PAY')).concat(await x.finds('SECRET-HR'), await x.finds('SECRET-CUST'), await x.finds('SECRET-PHOTO'));
  ok(!left.length && (await x.finds('SECRET-NOTE')).length > 0, 'moved from manager to front desk: private areas are gone from both places, shared ones stay' + (left.length ? ': ' + left : ''));
  ok(await p.evaluate(() => (SSApp.state().shifts.team.main || []).length) === 3, 'and the schedule loads again');
  await back(); db.roles['max@t.local'] = 'staff'; db.mode = 'net'; await p.reload(); await x.wait('in'); await p.waitForTimeout(600);
  ok((await x.finds('SECRET-PAY')).length >= 2, 'not before the server says so: offline, the last known level stands');
  ok(!x.errs.length, 'no page errors' + (x.errs.length ? ': ' + x.errs.join(' | ') : '')); await x.b.close();

  // ---------- any store but the home store (stores.js keeps its storage under its own name) ----------
  const ref = 'abcdefghijklmnopqrst', mk = {code:'demo-shop', url:'https://' + ref + '.supabase.co', key:'sb_publishable_abcdefghijkl'}, PRE = 'store:demo-shop:';
  x = await open(fresh(), {files:{'/app/stores/demo-shop.json':JSON.stringify(mk)}}); p = x.p;
  await x.blank(); await p.evaluate(m => { localStorage.setItem('stube-store', JSON.stringify(m)); localStorage.setItem('ss-needowner-draft:Home', 'HOME-DRAFT'); }, mk); await x.setLogin('max@t.local', 3600, PRE, ref);
  await p.goto(APP); await x.wait('in'); await p.waitForTimeout(700); await drafts(p);
  ok((await x.finds('SECRET-DRAFT')).length === 6 && (await x.finds('SECRET-PAY')).length >= 2, 'another store: its copy and drafts are on the device');
  await p.evaluate(() => document.getElementById('signOut').click()); await p.waitForTimeout(1800);
  left = await x.finds('SECRET');
  ok(!left.length, 'signing out there leaves nothing, drafts included' + (left.length ? ': ' + left : ''));
  ok((await x.finds('HOME-DRAFT')).length === 1, 'and does not touch the home store\'s');
  ok(!x.errs.length, 'no page errors' + (x.errs.length ? ': ' + x.errs.join(' | ') : '')); await x.b.close();

  // ---------- phone alerts ----------
  const fake = () => { const sub = {endpoint:'https://push.example/abc', unsubscribe:async () => { localStorage.setItem('test-unsub', '1'); return true; }};
    const reg = {pushManager:{getSubscription:async () => localStorage.getItem('test-unsub') ? null : sub}, showNotification:async () => {}};
    Object.defineProperty(navigator, 'serviceWorker', {value:{getRegistration:async () => reg, register:async () => reg, ready:Promise.resolve(reg), addEventListener(){}, controller:null}, configurable:true}); };
  x = await open(fresh(), {init:fake, files:{'/app/stores/demo-shop.json':JSON.stringify(mk)}}); p = x.p;
  await x.start('max@t.local', {'shop-steady-alerts':JSON.stringify({on:true, push:['team']})});
  await p.evaluate(() => document.getElementById('signOut').click()); await p.waitForTimeout(1800);
  ok(x.db.deletes.some(d => /push_subs.*push\.example/.test(d)) && await p.evaluate(() => localStorage.getItem('test-unsub') === '1' && !JSON.parse(localStorage.getItem('shop-steady-alerts')).push), 'Sign out deletes this device\'s alert row and stops the alerts');
  await x.blank(); await p.evaluate(() => localStorage.clear()); x.db.deletes = [];
  await x.start('max@t.local'); await p.goto(APP + 'store.html'); await p.fill('#code', 'demo-shop'); await p.click('#f button'); await p.waitForTimeout(2500);
  ok(x.db.deletes.some(d => /push_subs.*push\.example/.test(d)) && await p.evaluate(() => (window.STUBE && STUBE.raw || localStorage).getItem('test-unsub') === '1'), 'opening another store on this device does the same');
  await x.b.close();
  end();
})().catch(e => { console.error(e); process.exit(1); });
