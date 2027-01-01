// Pass 3 (p05 again, a clerk whose wifi kept dropping): the rest of honest offline. Signed in against a stand-in server
// that can't be reached (the wifi is on but nothing gets through, so the browser still says "online"):
//   1. I need the owner: the message and the line under Send stop saying "Sent" once the save fails; Home says
//      "saved on this phone, not sent yet"; the checklist's Clock out step gets the waiting line
//   2. the waiting list names what was saved ("Question for the owner", "Request: <3 words>", "Tick: <step>"), never the
//      page heading
//   3. the sign-in ran out while offline: back online, Try now renews it and sends (no "permission denied" for a minute)
//   4. a reload with no signal waits on Sign in with "Try again now", and opens by itself once the server answers
//   5. a "Clock in" tick with no clock-in behind it comes off
//   6. navigator.onLine false: "You're offline" shows before any save
// Run: node tests/offline-p3-test.js
const T = require('./helpers-signedin.js');
const TEAM = { main: [{ id: 'o1', n: 'Olive', tier: 'owner' }, { id: 'k1', n: 'Kayla', tier: 'staff' }] };
(async () => {
  const db = {
    roles: { 'kayla@t.local': 'staff' },
    docs: {
      shifts: {
        version: 1,
        data: {
          v: 1,
          team: TEAM,
          sched: { main: [] },
          punches: { main: [] },
          checks: { 'main:2026-12-30': { a1: { t: 'Clock in', by: 'Kayla', at: '2026-12-30T16:00:00.000Z', photo: null, auto: true } } },
          lists: { main: { open: ['Clock in', 'Face the front table'], close: ['Clock out'] } },
          opts: { main: {} },
        },
      },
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
  // the sign-in runs out 150 s from now (the library renews it 90 s before)
  await t.blank();
  await t.setLogin('kayla@t.local', 150);
  await p.goto(T.APP);
  T.ok(await t.wait('in'), 'signed in');
  await p.waitForTimeout(800);
  const go = async hash => {
    await p.evaluate(x => {
      location.hash = x;
    }, hash);
    await p.waitForTimeout(700);
  };
  const toasts = () => p.evaluate(() => [...document.querySelectorAll('#toasttray .toast')].map(x => x.textContent).join(' | '));
  const bar = () => p.evaluate(() => { const b = document.getElementById('netbar'); return b.hidden ? '' : b.innerText; });
  const main = () => p.locator('main').innerText();

  // 5. the tick with no clock-in behind it
  await go('#/checklists');
  let m = await main();
  const ticked = await p.evaluate(() => Object.values(SSApp.state().shifts.checks['main:2026-12-30'] || {}).some(x => /Clock in/.test(x.t)));
  T.ok(!ticked, '5. "Clock in" tick with no clock-in today came off');

  // 1. the server can't be reached; the browser still says online
  db.mode = 'net';
  await go('#/needowner');
  await p.locator('main textarea').first().fill('The back door sticks again.');
  await p.locator('main button', { hasText: /^Send to the owner$/ }).first().click();
  await p.waitForTimeout(3000);
  let tt = await toasts();
  m = await main();
  T.ok(/Saved on this phone\. Sends when the signal is back\./.test(tt) && !/^Sent\./.test(tt) && !/ping now/.test(tt), '1. the message changes once the save fails: ' + tt.slice(0, 140));
  T.ok(!/Sent to the owner ✓/.test(m) && /Saved on this phone/.test(m), '1. the line under Send says it too');
  await go('#/home');
  m = await main();
  T.ok(/question saved on this phone, not sent yet/.test(m) && !/sent, waiting for the owner/.test(m), '1. Home: "1 question saved on this phone, not sent yet"');

  // 2. names in the waiting list
  const box = p.locator('main input[aria-label="A customer wants"]').first();
  if (await box.count()) {
    await box.fill('Wisconsin trail maps for hiking, Sam 555-0177');
    await box.press('Enter');
    await p.waitForTimeout(1500);
  }
  await go('#/checklists');
  await p.locator('main button[data-part=open]').first().click();
  await p.waitForTimeout(400);
  await p.locator('main .checkrow', { hasText: 'Face the front table' }).locator('input[type=checkbox]').check();
  await p.waitForTimeout(1500);
  await p.locator('main button[data-part=close]').first().click();
  await p.waitForTimeout(600);
  const warn = await p.evaluate(() => [...document.querySelectorAll('main .offwait.warn')].map(x => (x.previousElementSibling || {}).textContent || '').join(' | '));
  T.ok(/Clock out/.test(warn), '1. the Clock out step has the waiting line: ' + warn.slice(0, 80));
  await p.locator('#netbar button', { hasText: 'See them' }).click();
  let b = await bar();
  T.ok(/Question for the owner/.test(b) && /Tick: Face the front table/.test(b), '2. the list says what was saved: ' + b.replace(/\n/g, ' / ').slice(0, 260));
  T.ok(/Request: Wisconsin trail maps/.test(b) && !/Sam|555/.test(b), '2. a request shows its first 3 words only, on this phone');
  T.ok(!/Good (morning|afternoon|evening)|Checklists \?/.test(b), '2. never the page heading');

  // 3. the sign-in runs out while nothing gets through (the page jumps past it), then the signal is back. Before, the
  // sign-in library waited a minute after its failed renewal, so every send went with no sign-in ("permission denied",
  // shown as "Your login can't change that") and Try now said "Still not sent" until the app was reopened.
  await p.clock.fastForward(Date.now() + 300000 - (await p.evaluate(() => Date.now())));
  await p.evaluate(() => {
    SSApp.sync.push();
  });
  await p.waitForTimeout(3000);
  T.ok(/Can't reach the server/.test(await bar()), '3. the banner stays while it tries again ("Saving…")');
  await p.waitForTimeout(40000); // the library keeps trying to renew for 30 s, then waits a minute
  b = await bar();
  T.ok(/Can't reach the server/.test(b), '3. the renewal failed with no signal: ' + b.slice(0, 60));
  if (!/Try now/.test(b)) await p.locator('#netbar button', { hasText: 'See them' }).click();
  db.mode = 'ok';
  const before = db.saves.length;
  await p.locator('#netbar button', { hasText: 'Try now' }).click();
  for (let i = 0; i < 40 && (await p.evaluate(() => SSApp.sync.changes())); i++) await p.waitForTimeout(500);
  b = await p.evaluate(() => document.getElementById('netbar').innerText);
  const sent = JSON.stringify(db.docs);
  const st = await p.evaluate(() => document.querySelector('.syncst').textContent);
  T.ok(db.saves.length > before && /back door sticks/.test(sent) && /Face the front table/.test(sent), '3. signal back: Try now renewed the sign-in and sent everything: ' + st);
  T.ok(!(await p.evaluate(() => SSApp.sync.changes())) && /All sent/.test(b), '3. nothing left waiting: ' + b);

  // 4. reload with no signal and a sign-in that ran out
  db.mode = 'net';
  await p.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), [t.key(), T.session('kayla@t.local', -100)]);
  await p.reload();
  let gateOn = false; // the library tries to renew for 30 s first
  for (let i = 0; i < 4 && !gateOn; i++) gateOn = await t.wait('gate');
  T.ok(gateOn, '4. no signal and the sign-in ran out: the sign-in screen');
  await p.waitForTimeout(1500);
  const gm = await p.evaluate(() => document.getElementById('gateMsg').textContent);
  const again = p.locator('#renewBtn');
  T.ok(/opens by itself/.test(gm) && (await again.isVisible()), '4. it says so, with Try again now: ' + gm.slice(0, 80));
  await again.click();
  await p.waitForTimeout(1200);
  T.ok(/Still can't reach the server/.test(await p.evaluate(() => document.getElementById('gateMsg').textContent)), '4. Try again now with no signal says so');
  db.mode = 'ok';
  T.ok(await t.wait('in'), '4. back online (no online event): the app opened by itself');
  T.ok(!(await again.isVisible().catch(() => false)), '4. the button is gone');

  // 6. the browser says offline: the banner shows before any save
  await t.ctx.setOffline(true);
  await p.waitForTimeout(3500);
  b = await bar();
  T.ok(/You're offline/.test(b), '6. offline shows at once, before any save: ' + b.slice(0, 80));
  await t.ctx.setOffline(false);

  T.ok(!t.errs.length, 'no page errors ' + t.errs.join(' | '));
  await t.b.close();
  T.end();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
