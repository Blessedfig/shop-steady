// Pass 2 (p05, a clerk whose wifi kept dropping): saves made with no signal said "Passed on ✓" and "Sent to the owner ✓"
// while nothing had left the phone, the waiting count went up by 2 for one hold, and a reload with no signal showed an old
// Home (no clock card: the app forgot who this login is). Checked here, signed in against a stand-in server:
//   1. online, the words don't change; offline, a note for the next shift says "Saved on this phone. Sends when the signal is back."
//   2. one save = one waiting item; the banner's "See them" lists them with their time, with Try now
//   3. Clock out shows "N things haven't reached the store yet" while they wait
//   4. reload with no signal: still clocked in (the clock card is there), the hold is there, "Showing what this phone last saw"
//   5. back online: sent at once (not on the long retry timer), "All sent ✓", the line turns green
// Run: node tests/offline-p2-test.js
const T = require('./helpers-signedin.js');
const TEAM = { main: [{ id: 'o1', n: 'Olive', tier: 'owner' }, { id: 'k1', n: 'Kayla', tier: 'staff' }] };
(async () => {
  const db = {
    roles: { 'kayla@t.local': 'staff' },
    docs: {
      shifts: { version: 1, data: { v: 1, team: TEAM, sched: { main: [] }, punches: { main: [] }, checks: {}, lists: {}, opts: { main: {} } } },
      wants: { version: 1, data: { list: [] } },
    },
    rpc: {
      my_pay: (a, me) => (me.email === 'kayla@t.local' ? { id: 'k1', rate: 15 } : null),
      my_name: (a, me) => (me.email === 'kayla@t.local' ? 'Kayla' : null),
    },
  };
  const t = await T.open(db),
    p = t.p;
  await p.clock.install({ time: new Date('2026-12-30T16:00:00Z') });
  await p.clock.resume(); // time runs from a fixed day (CI is UTC)
  await t.start('kayla@t.local');
  const go = async hash => {
    await p.evaluate(x => {
      location.hash = x;
    }, hash);
    await p.waitForTimeout(700);
  };
  const toasts = () => p.evaluate(() => [...document.querySelectorAll('#toasttray .toast')].map(x => x.textContent).join(' | '));
  const clearToasts = () => p.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(x => x.remove()));
  const bar = () => p.evaluate(() => { const b = document.getElementById('netbar'); return b.hidden ? '' : b.innerText; });
  const count = () => p.evaluate(() => SSApp.offline.count());

  // 1. online: the words stay
  const online = await p.evaluate(() => SSApp.savedWord('Passed on ✓ It shows at the top of Today.'));
  T.ok(online === 'Passed on ✓ It shows at the top of Today.', '1. online, "Passed on ✓" is unchanged');
  T.ok(!(await bar()), '1. online and up to date: no banner');
  const kept = await p.evaluate(() => localStorage.getItem('shop-steady-role') || '');
  T.ok(/"id":"k1"/.test(kept) && /Kayla/.test(kept) && !/rate|15/.test(kept), '4. this phone remembers who the login is (id and name), never the pay: ' + kept.replace(/"who":"[^"]+"/, '"who":…'));

  // offline
  db.mode = 'net';
  await t.ctx.setOffline(true);
  await p.evaluate(() => window.dispatchEvent(new Event('offline')));
  await go('#/home');
  await p.locator('main button', { hasText: /^Clock in$/ }).first().click();
  await p.waitForTimeout(2500);
  let tt = await toasts();
  T.ok(/Kept on this device/.test(tt) && !/ Saved\./.test(tt), '1. offline clock-in says it is kept on this device: ' + tt.slice(0, 100));
  T.ok((await count()) === 1, '2. one clock-in = 1 waiting item: ' + (await count()));

  await go('#/handoff');
  await clearToasts();
  await p.locator('main form textarea').first().fill('Shelf B needs facing.');
  await p.locator('main form button[type=submit]', { hasText: 'Pass it on' }).click();
  await p.waitForTimeout(900);
  tt = await toasts();
  T.ok(/^Saved on this phone\. Sends when the signal is back\./.test(tt) && !/Passed on ✓/.test(tt), '1. offline, the next-shift note says where it is: ' + tt.slice(0, 110));
  T.ok((await count()) === 2, '2. the note is 1 more item: ' + (await count()));

  // a hold, saved the way the hold screen saves it (one tap, two areas)
  await go('#/home');
  await p.evaluate(() => {
    const S = SSApp.state();
    S.wants = S.wants || { list: [] };
    S.wants.list.push({ id: 'h1', site: 'main', status: 'new', hold: true, text: 'Hold: Test Book', name: 'Pat', contact: '555-0100', at: new Date().toISOString() });
    SSApp.save();
    S.custmem = { people: [{ id: 'c1', n: 'Pat' }] };
    SSApp.save();
    SSApp.toast('Saved: Hold for Pat.');
  });
  await p.waitForTimeout(600);
  T.ok((await count()) === 3, '2. one hold (two saves) = 1 more item: ' + (await count()));
  let b = await bar();
  T.ok(/You're offline/.test(b) && /3 changes are waiting to send/.test(b), '2. the banner says 3: ' + b.slice(0, 160));
  await p.locator('#netbar button', { hasText: 'See them' }).click();
  b = await bar();
  T.ok(/\d:\d\d [AP]M Clock-in/.test(b) && /Note for the next shift/.test(b) && /Hold/.test(b) && /Try now/.test(b), '2. See them lists what waits, with times: ' + b.replace(/\n/g, ' / ').slice(0, 220));
  T.ok(!/Shelf B|Pat/.test(b), '2. the list says what kind of thing, never what was typed');

  // a full phone keeps nothing: never "saved"
  const full = await p.evaluate(() => {
    const put = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error('full');
    };
    SSApp.save(true);
    SSApp.netbar(document.getElementById('netbar'));
    const out = { toast: SSApp.savedWord('Sent to the owner ✓'), bar: document.getElementById('netbar').innerText };
    Storage.prototype.setItem = put;
    SSApp.save(true);
    return Object.assign(out, { after: SSApp.savedWord('Sent to the owner ✓') });
  });
  T.ok(/^NOT saved yet: this phone is full/.test(full.toast) && /not saved yet/.test(full.bar) && !/everything is saved/.test(full.bar) && /^Saved on this phone/.test(full.after), '2. storage full: it says not saved, and to keep the app open: ' + full.toast);

  // 3. Clock out has the line
  await go('#/home');
  const warn = await p.evaluate(() => [...document.querySelectorAll('main .offwait.warn')].map(x => x.textContent).join(' | '));
  T.ok(/3 things haven't reached the store yet\. Stay until this turns green, or text the owner\./.test(warn), '3. Clock out shows the waiting line: ' + warn.slice(0, 120));

  // 4. reload with no signal (the page itself still loads: the stand-in serves it)
  await t.ctx.setOffline(false);
  await p.reload();
  await t.wait('in');
  await p.waitForTimeout(1500);
  const home = await p.locator('main').innerText();
  b = await bar();
  T.ok(/Clocked in since/.test(home) && /Clock out/.test(home), '4. after the reload: still clocked in, with the clock card');
  T.ok(await p.evaluate(() => SSApp.state().wants.list.some(w => w.id === 'h1')), '4. the hold is still on this phone');
  T.ok(/Showing what this phone last saw/.test(b) && /3 changes are waiting/.test(b), '4. the banner says it is this phone\'s copy: ' + b.slice(0, 200));
  T.ok(!/Ask a manager to link your login/.test(home), '4. the app still knows who this login is');
  await p.locator('#netbar button', { hasText: 'See them' }).click();
  b = await bar();
  T.ok(/Clock-in/.test(b) && /Note for the next shift/.test(b) && /Hold/.test(b), '4. the list of what waits is still there after the reload: ' + b.replace(/\n/g, ' / ').slice(0, 220));

  // 5. back online
  db.mode = 'ok';
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await p.waitForTimeout(2500);
  b = await p.evaluate(() => document.getElementById('netbar').innerText);
  const sent = JSON.stringify(db.docs);
  T.ok(/Shelf B needs facing/.test(sent) && /"h1"/.test(sent) && /"pid":"k1"/.test(sent), '5. back online: everything went at once');
  T.ok(/All sent ✓/.test(b), '5. the banner says All sent ✓: ' + b);
  const green = await p.evaluate(() => [...document.querySelectorAll('main .offwait')].map(x => x.className + ' ' + x.textContent).join(' | '));
  T.ok(!/warn/.test(green) && /Everything reached the store/.test(green), '5. the line by Clock out turns green: ' + green.slice(0, 120));
  await p.waitForTimeout(4500);
  T.ok(!(await bar()), '5. and the banner goes away');

  T.ok(!t.errs.length, 'no page errors ' + t.errs.join(' | '));
  await t.b.close();
  T.end();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
