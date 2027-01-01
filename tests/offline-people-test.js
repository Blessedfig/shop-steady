// With no internet, for the people and settings screens: the store tablet can't check a PIN, so a start or stop time is
// written down ("PIN not checked"), counts nowhere until the person's own PIN or a manager's OK, and is never lost.
// Team logins, Sign-in safety and the others say plainly that they can't look, never a raw error or "Loading…".
// Run: node tests/offline-people-test.js
const { open, ok, end } = require('./helpers-signedin.js');
const team = [
  { id: 'sam1', n: 'Sam Reed', tier: 'staff' },
  { id: 'max1', n: 'Max Hill', tier: 'manager' },
  { id: 'own1', n: 'Pat Owner', tier: 'owner' },
];
const db = {
  roles: { 'desk@test.local': 'staff', 'o@test.local': 'owner' },
  pins: { 7391: 'sam1', 8264: 'max1' },
  levels: { sam1: 'staff', max1: 'manager' },
  docs: {
    setup: { version: 1, data: { main: { name: 'Fig', quick: { done: true }, type: 'retail' } } },
    shifts: { version: 1, data: { v: 1, team: { main: team }, sched: {}, punches: { main: [] } } },
  },
};
(async () => {
  const t = await open(db),
    p = t.p,
    server = () => db.docs.shifts.data;
  const off = async (y, online) => {
    db.mode = y ? 'net' : 'ok';
    await t.ctx.setOffline(y && !online);
    await p.waitForTimeout(300);
  };
  const text = () => p.evaluate(() => document.querySelector('main').innerText);
  const until = async (fn, ms = 15000) => {
    for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(150)) if (await fn()) return true;
    return false;
  };
  const go = async h => {
    await p.evaluate(h => (location.hash === h ? SSApp.route() : (location.hash = h)), h);
    await p.waitForTimeout(700);
  };
  const tap = s => p.evaluate(s => { const b = [...document.querySelectorAll('main button')].find(b => b.offsetParent && b.textContent.trim().startsWith(s)); if (b) b.click(); return !!b; }, s);
  const pin = async n => {
    for (const d of String(n)) await p.evaluate(d => [...document.querySelectorAll('main .pinkeys button')].find(b => b.textContent === d).click(), d);
    await tap('Enter');
    await p.waitForTimeout(700);
  };

  ok(await t.start('desk@test.local', { 'shop-steady-kiosk': '1', 'shop-steady-shared': '1' }), 'store tablet signed in');
  await go('#/kiosk');
  ok(!/Write down your time/.test(await text()), 'with internet: only the PIN pad');

  // bad wifi: the tablet still says online
  await off(true, true);
  await tap('Sam Reed');
  await pin(7391);
  ok(await until(async () => /No internet\? Write down your time/.test(await text())), 'the PIN can not be checked: the way to write the time down shows');
  await tap("I'm starting now");
  await p.waitForTimeout(500);
  ok(/Sam: Started .*PIN not checked yet/.test(await text()), 'the start time is written down for the name picked');
  ok(await p.evaluate(() => !(SSApp.state().shifts.punches.main || []).length && !SSApp.whoNow()), 'it is not a clock-in, and nobody is tapped in');
  await off(true);
  await p.reload();
  await t.wait('in');
  await go('#/kiosk');
  ok(/Sam: Started/.test(await text()), 'still there after closing and opening with no internet');
  ok(!(await p.evaluate(() => JSON.stringify(Object.values(localStorage)).includes('7391'))), 'the PIN is not kept anywhere');

  await off(false);
  await p.evaluate(() => SSApp.sync.push());
  ok(await until(() => ((server().offClock || {}).main || []).length === 1) && !server().punches.main.length, 'back online: it reaches the store, still not a clock-in');
  await go('#/kiosk');
  ok(/Type your PIN and it goes in your hours/.test(await text()), 'the tablet asks for the PIN');
  await pin(7391);
  ok(await until(() => server().punches.main.length === 1 && !server().offClock.main.length), 'the right PIN puts it in their hours once');
  ok(server().punches.main[0].pid === 'sam1' && !server().punches.main[0].out, 'as a clock-in for that person, still open');

  // a stop time a manager or the owner answers
  await p.evaluate(() => { SSApp.lockNow(); });
  await off(true);
  await go('#/kiosk');
  await p.evaluate(() => { const s = document.querySelector('.offclock select'); s.value = 'sam1'; });
  await p.waitForTimeout(1100);
  await tap("I'm stopping now");
  await p.evaluate(() => { const s = document.querySelector('.offclock select'); s.value = 'max1'; });
  await tap("I'm starting now");
  await p.waitForTimeout(300);
  await off(false);
  await p.evaluate(() => SSApp.sync.push());
  ok(await until(() => ((server().offClock || {}).main || []).length === 2), 'two more times sent');
  await p.evaluate(() => SSApp.sync.wipe());
  await p.evaluate(() => { localStorage.clear(); });
  await t.start('o@test.local');
  await go('#/timesheets');
  ok(/Written down with no internet/.test(await text()) && /Sam Reed · store tablet, no internet, PIN not checked/.test(await text()), 'the owner sees them on Timesheets');
  await p.evaluate(() => [...document.querySelectorAll('.offclockrow')].find(r => /Sam/.test(r.textContent)).querySelector('button').click());
  ok(await until(() => !!server().punches.main[0].out && server().offClock.main.length === 1), 'OK it: the stop time closes that clock-in');
  await p.evaluate(() => [...document.querySelectorAll('.offclockrow button')].find(b => b.textContent === 'Turn down').click());
  ok(await until(() => !server().offClock.main.length) && server().punches.main.length === 1, 'Turn down: nothing is added');

  // the screens that can't work offline say so
  await off(true);
  for (const v of (process.env.VIEWS || 'logins,safety,golive,connectai,website,social,socialhub,phone,backups,inbox').split(',')) {
    await go('#/' + v);
    await p.waitForTimeout(300);
    const s = await text();
    ok(!/TypeError|Failed to fetch|Loading…|Checking…|undefined/.test(s), '#/' + v + ' offline: no raw error, not stuck' + ((s.match(/.{0,40}(TypeError|Failed to fetch|Loading…|Checking…|undefined).{0,40}/) || [''])[0]));
  }
  ok(!t.errs.length, 'no page errors ' + t.errs.join(' | '));
  await t.b.close();
  end();
})();
