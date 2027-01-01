// Run: node tests/newstore-people3-test.js
// What a new manager, two co-owners and a few clerks ran into in brand-new stores (Jan 2027; all names made up):
//   1. a manager can add a clerk once the owner says how much they may pay; until then it says who has to do what
//   2. a forgotten clock-out fixed on Timesheets lets the manager add the next days and clock in; an answer fills the box
//   3. changing or removing another owner says what they lose; they see it on Today; Changes keeps it
//   4. Quick start takes a second owner; Team logins puts them on Team; People doesn't say 0
//   5. "nobody was told" only while nobody was
//   6. a long, late shift for a 17-year-old says so
//   7. saying No to an invite link says it is used up, with a new one a tap away
const { open, ok, end, APP, session } = require('./helpers-signedin.js');
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const day = n => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return iso(d);
};
const at = (n, hm) => new Date(day(n) + 'T' + hm).toISOString();
const names = { 'lund@harbor.test': 'Mr. Lund', 'theo@harbor.test': 'Theo', 'bea@harbor.test': 'Bea Ruiz' };
const store = more => ({
  roles: { 'lund@harbor.test': 'owner', 'theo@harbor.test': 'manager', 'bea@harbor.test': 'owner' },
  pins: {},
  docs: {
    setup: { data: { main: { name: 'Harbor Lane Books', type: 'bookstore' } }, version: 1 },
    pay: { data: { people: { 'p-theo': { email: 'theo@harbor.test' } } }, version: 1 },
    shifts: {
      data: Object.assign(
        {
          v: 1,
          team: {
            main: [
              { id: 'p-lund', n: 'Mr. Lund', tier: 'owner' },
              { id: 'p-theo', n: 'Theo', tier: 'manager' },
            ],
          },
          sched: { main: [] },
          punches: { main: [] },
          checks: {},
          lists: {},
          published: {},
        },
        more,
      ),
      version: 1,
    },
  },
  rpc: {
    my_name: (a, me) => names[me.email],
    my_pay: (a, me) => (me.email === 'theo@harbor.test' ? { id: 'p-theo' } : null),
    set_member: () => null,
    set_pin: () => 'ok',
  },
});
const go = async (d, hash, ms) => {
  await d.p.evaluate(h => (location.hash === h ? SSApp.route() : (location.hash = h)), hash);
  await d.p.waitForTimeout(ms || 1200);
};
const main = d => d.p.innerText('main');
const toast = d => d.p.innerText('#toasttray');
const addClerk = (d, n, rate, pin) =>
  d.p.evaluate(
    async ([n, rate, pin]) => {
      const f = document.querySelector('form.addperson');
      Object.entries({ n, rate, pin, ph: '814-555-0101' }).forEach(([k, v]) => {
        f.elements[k].value = v;
        f.elements[k].dispatchEvent(new Event('input', { bubbles: true }));
      });
      f.requestSubmit();
      await new Promise(r => setTimeout(r, 1500));
    },
    [n, rate, pin],
  );

(async () => {
  // ---------- 1 ----------
  const db = store();
  let d = await open(db);
  await d.start('theo@harbor.test');
  await go(d, '#/team');
  ok(/No staff pay is set yet.*Mr\. Lund to OK it/.test(await d.p.innerText('.hiresay')), '1. before typing: who waits for whom');
  await addClerk(d, 'Ines', '13.50', '8264');
  ok(/Ines is not on the team yet\. Mr\. Lund has to OK it first: no staff pay is set yet/.test(await toast(d)), '1. it says what is missing and who does it');
  ok(/open Asked of you in the app and tap "OK it"/.test(await d.p.innerText('.teamwait')), '1. the waiting card names the one tap');
  await d.wait('saved');
  await d.b.close();
  d = await open(db);
  await d.start('lund@harbor.test');
  await go(d, '#/team');
  ok(/How much can Theo pay a new person\?/.test(await main(d)), '1. the owner is asked on Team');
  await go(d, '#/asked');
  await d.p.click('.okhire');
  await d.p.waitForTimeout(1200);
  await go(d, '#/team');
  ok(/Theo can add staff at up to \$13\.50\/h without asking you/.test(await main(d)), '1. one tap OKs Ines and sets the most a manager can pay');
  ok(db.docs.shifts.data.team.main.some(p => p.n === 'Ines'), '1. Ines is on the team');
  ok(Object.values((db.docs.hr || { data: { people: {} } }).data.people).some(f => f.phone === '814-555-0101'), '10. the phone typed when adding is on their private file');
  await d.wait('saved');
  await d.b.close();
  d = await open(db);
  await d.start('theo@harbor.test');
  await go(d, '#/team');
  await addClerk(d, 'Walt', '12', '9153');
  ok(/Added Walt, \$12\.00\/h/.test(await toast(d)), '1. the next clerk joins right away');
  await addClerk(d, 'Zed', '20', '9254');
  ok(/more than the \$13\.50\/h you can offer/.test(await toast(d)), '1. above the top still waits for the owner');
  ok(d.errs.length === 0, 'no page errors: ' + d.errs.join(' | '));
  await d.b.close();

  // ---------- 2 ----------
  const db2 = store({ punches: { main: [{ id: 'u1', pid: 'p-theo', who: 'Theo', in: at(-4, '08:47'), out: null, brk: 0, via: 'phone', by: 'theo@harbor.test' }] } });
  d = await open(db2);
  await d.start('theo@harbor.test');
  await go(d, '#/timesheets/fix.u1', 1500);
  await d.p.evaluate(
    async v => {
      const f = document.querySelector('[data-pu="u1"] form.grid');
      f.elements.out.value = v;
      f.elements.why.value = 'Forgot';
      f.requestSubmit();
      await new Promise(r => setTimeout(r, 1000));
    },
    day(-4) + 'T18:05',
  );
  ok(/You can clock in and add other days now/.test(await toast(d)), '2. the fix is sent, and the old clock-in is closed');
  await d.p.evaluate(
    async v => {
      const g = document.querySelector('form.addmissed');
      Object.entries(v).forEach(([k, x]) => (g.elements[k].value = x));
      g.requestSubmit();
      await new Promise(r => setTimeout(r, 1000));
    },
    { who: 'p-theo', date: day(-3), in: '09:00', out: '17:30', why: 'Could not clock in' },
  );
  ok((await d.p.evaluate(() => SSApp.state().shifts.pendOK.main.filter(o => !o.done).length)) === 2, '2. the next day goes in too (it was refused: "already has a clock-in then")');
  await go(d, '#/home', 1500);
  const home = await main(d);
  ok(!/When did you stop/.test(home) && /Clock in/.test(home), '2. Today stops asking and Clock in is back');
  await d.b.close();

  // the employee answered from Today; the owner's fix box has it, and the record says added
  const label = new Date(day(-2) + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const db3 = store({ punches: { main: [{ id: 'u2', pid: 'p-june', who: 'June', in: at(-2, '09:50'), out: at(-2, '09:50'), brk: 0, via: 'phone', asked: { at: at(-1, '09:00'), by: 'Mr. Lund' } }] } });
  db3.docs.shifts.data.team.main.push({ id: 'p-june', n: 'June', tier: 'staff' });
  db3.docs.pay.data.people['p-june'] = { rate: 14, email: 'june@harbor.test' };
  db3.docs.knowhow = { data: { items: [], asks: [{ id: 'a1', site: 'main', by: 'June', at: at(-1, '09:30'), q: 'TIME FIX: I did not clock out on ' + label + '. I clocked in at 9:50 AM and stopped at 6:05 PM. Please add my end time.' }] }, version: 1 };
  d = await open(db3);
  await d.start('lund@harbor.test');
  await go(d, '#/timesheets/fix.u2', 1500);
  const box = await d.p.evaluate(() => {
    const f = document.querySelector('[data-pu="u2"] form.grid');
    return [f.elements.out.value, f.textContent];
  });
  ok(box[0] === day(-2) + 'T18:05' && /June says they stopped at 6:05 PM/.test(box[1]) && !/once they answer/.test(box[1]), '2. their answer is filled in: ' + box[0]);
  await d.p.evaluate(() => document.querySelector('[data-pu="u2"] form.grid').requestSubmit());
  await d.p.waitForTimeout(1000);
  ok(/Clock-out added: 6:05 PM \(was missing\)/.test((await d.p.textContent('[data-pu="u2"]')) || ''), '2. the record says the clock-out was added, not changed from 9:50 AM');
  await d.b.close();

  // ---------- 3 and 4 ----------
  const db4 = store();
  const said = [];
  let yes = false;
  db4.rpc.set_member = a => {
    db4.roles[a.p_email] = a.p_role;
    return null;
  };
  db4.rpc.list_members = () => Object.entries(db4.roles).map(([email, role]) => ({ email, role, name: names[email] }));
  d = await open(db4, { dialog: x => (said.push(x.message()), yes ? x.accept() : x.dismiss()) });
  await d.start('lund@harbor.test');
  await go(d, '#/logins');
  ok(/Not on Team yet, so they can't be put on the schedule/.test(await main(d)), '4. a second owner not on Team is offered a place there');
  const pick = async () => {
    await d.p.selectOption('select[aria-label="Level for bea@harbor.test"]', 'manager');
    await d.p.waitForTimeout(1200);
  };
  await pick();
  ok(/Bea Ruiz is an owner\. Change them to .*They lose/s.test(said[0] || '') && db4.roles['bea@harbor.test'] === 'owner', '3. it asks first, and Cancel changes nothing');
  ok((await d.p.inputValue('select[aria-label="Level for bea@harbor.test"]')) === 'owner', '3. the list shows Owner again after Cancel');
  await d.p.click('button[aria-label^="Remove Bea"]');
  ok(/Bea Ruiz is an owner\. Remove/.test(said[1] || ''), '3. Remove says they are an owner');
  yes = true;
  await pick();
  await d.wait('saved');
  ok(db4.roles['bea@harbor.test'] === 'manager' && (db4.docs.pay.data.setLog || []).some(e => e.login === 'bea@harbor.test' && e.was === 'owner' && /Owner → /.test(e.t)), '3. Changes keeps who and what');
  await d.b.close();
  d = await open(db4);
  await d.start('bea@harbor.test');
  ok(/here, not an owner/.test(await main(d)) && /Mr\. Lund changed it on/.test(await main(d)), '3. Bea sees it on Today, with who did it');
  await d.p.click('.rolenote button');
  await d.p.waitForTimeout(500);
  await d.p.reload();
  await d.wait('in');
  await d.p.waitForTimeout(800);
  ok(!/here, not an owner/.test(await main(d)), '3. Got it puts it away');
  await d.b.close();

  const db5 = store();
  db5.docs.shifts.data.team.main.pop();
  d = await open(db5);
  await d.start('lund@harbor.test');
  await go(d, '#/people');
  ok(!/0\s*people on the team yet/.test(await main(d)), '4. People does not say 0 with the owner on it');
  await d.p.evaluate(() => {
    const s = SSApp.state();
    s.setup.main.quick = { step: 2 };
    SSApp.save();
  });
  await go(d, '#/start');
  await d.p.selectOption('[aria-label="Their level"]', 'owner');
  ok(await d.p.isVisible('.coowner'), '4. Quick start has an Owner level and says what it means');
  await d.p.fill('[aria-label="Their name"]', 'Theo');
  await d.p.selectOption('[aria-label="Their level"]', 'manager');
  await d.p.evaluate(() => [...document.querySelectorAll('main button')].find(b => b.textContent === 'Add').click());
  await d.p.waitForTimeout(1500);
  const qs = await main(d);
  ok(/Added Theo/.test(qs) && /How much can Theo pay a new person/.test(qs), '1, 10. Quick start adds a manager with no PIN, and asks the pay question');
  await d.b.close();

  // ---------- 5 and 6 ----------
  const wk = (() => {
    const x = new Date();
    x.setDate(x.getDate() - x.getDay() + 7);
    return iso(x);
  })();
  const on = n => {
    const x = new Date(wk + 'T12:00:00');
    x.setDate(x.getDate() + n);
    return iso(x);
  };
  const span = (who, n, s, e) => ({ id: who + n, date: on(n), start: s, end: e, who });
  const db6 = store({ sched: { main: [span('Tam', 1, '10:00', '23:30'), span('Tam', 2, '10:00', '15:00'), span('Ines', 2, '10:00', '15:00')] }, tellWk: { main: { [wk]: { at: new Date().toISOString(), by: 'Mr. Lund' } } } });
  db6.docs.shifts.data.team.main.push({ id: 'p-tam', n: 'Tam', tier: 'staff', band: '16-17' }, { id: 'p-ines', n: 'Ines', tier: 'staff' });
  d = await open(db6);
  await d.start('lund@harbor.test');
  const sched = async () => {
    await go(d, '#/schedule');
    if (!(await d.p.$('[data-day="' + on(1) + '"]'))) await d.p.click('main button[aria-label="Next week"]');
    await d.p.waitForTimeout(800);
  };
  await sched();
  ok(/nobody was told/.test(await d.p.innerText('.tellwk')), '5. nobody was told, while nobody was');
  const warn = await d.p.$$eval('.teenlong', L => L.map(x => x.innerText));
  ok(warn.length === 1 && /Tam is 16 or 17.*13\.5 hours, until 11:30/.test(warn[0]), '6. the 13.5-hour late shift says so, the 5-hour one does not: ' + warn.join(' | '));
  const note = (pid, to, ds) => ({ id: pid, pid, to, at: new Date().toISOString(), days: ds, text: 'Schedule change: you work ' + ds.map((x, i) => (i || pid === 'p-ines' ? '10 AM to 3 PM' : '10 AM to 11:30 PM')).join(', ') + '. From Mr. Lund.' });
  const tell = n =>
    d.p.evaluate(n => {
      const x = SSApp.state().shifts;
      x.tell = x.tell || {};
      (x.tell.main = x.tell.main || []).unshift(n);
      SSApp.save();
    }, n);
  await tell(note('p-tam', 'Tam', [on(1), on(2)]));
  await sched();
  ok(/not told yet: Ines/.test(await d.p.innerText('.tellwk')) && !/nobody was told/.test(await main(d)), '5. Tam was told: only Ines is left');
  await tell(note('p-ines', 'Ines', [on(2)]));
  await sched();
  ok(!(await d.p.$('.tellwk')), '5. everyone told: the card goes');
  ok(d.errs.length === 0, 'no page errors: ' + d.errs.join(' | '));
  await d.b.close();

  // ---------- 7 ----------
  d = await open(store());
  const s = session('ines@harbor.test');
  await d.p.goto(APP + '#access_token=' + s.access_token + '&refresh_token=r&expires_in=3600&token_type=bearer&type=invite');
  await d.p.waitForSelector('#linkAsk');
  ok(/works once/.test(await d.p.innerText('#linkAsk')), '7. the question says the link works once');
  await d.p.click('#linkAsk .ghost');
  await d.wait('said', 'used up');
  ok(/used up now.*ines@harbor\.test/.test(await d.p.innerText('#gateMsg')) && (await d.p.inputValue('#email')) === 'ines@harbor.test', '7. No: it says it is used up, with their email filled in for a new one');
  await d.b.close();
  end();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
