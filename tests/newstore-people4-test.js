// Run: node tests/newstore-people4-test.js
// What two managers' stores ran into in round 4 (Jan 2027; all names made up):
//   1. "OK it" on one hire moves no limit; the owner's saved number wins over the highest pay
//   2. a manager's new person gets a login after the owner's one tap; until then every screen says it waits
//   3. PINs on a phone: your own first, and who has none
//   4. the second owner reads who is away; a level change under Team logins reaches Team; an owner again hears it
//   5. How it went says a missing clock-out and an uncounted drawer, and there is a page for one person
//   6. "Did Kit leave?" only after the planned end
//   8. "Count the drawer" ticks; no "nobody needs to call" next to "ask a manager"
//   9. someone hurt comes first; 10. overtime by the day names the store's own state
const { open, ok, end } = require('./helpers-signedin.js');
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const day = n => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return iso(d);
};
const at = (n, hm) => new Date(day(n) + 'T' + hm).toISOString();
const ago = h => new Date(Date.now() - h * 36e5);
const names = { 'dot@canyon.test': 'Dot', 'omar@canyon.test': 'Omar', 'lu@canyon.test': 'Lu' };
const store = (more, pay) => {
  const made = [];
  const db = {
    made,
    roles: { 'dot@canyon.test': 'owner', 'omar@canyon.test': 'manager', 'lu@canyon.test': 'owner' },
    pins: { 2857: 'p-kit', 4821: 'p-dot' },
    docs: {
      setup: { data: { main: { name: 'Canyon Books', type: 'bookstore' } }, version: 1 },
      pay: {
        data: Object.assign(
          {
            people: {
              'p-omar': { email: 'omar@canyon.test', rate: 20 },
              'p-lu': { email: 'lu@canyon.test' },
              'p-fay': { rate: 16 },
            },
          },
          pay,
        ),
        version: 1,
      },
      compare: { data: { main: { state: 'CO' } }, version: 1 },
      shifts: {
        data: Object.assign(
          {
            v: 1,
            team: {
              main: [
                { id: 'p-dot', n: 'Dot', tier: 'owner' },
                { id: 'p-lu', n: 'Lu', tier: 'owner' },
                { id: 'p-omar', n: 'Omar', tier: 'manager' },
                { id: 'p-fay', n: 'Fay', tier: 'staff' },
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
    fn: { 'invite-member': b => (made.push(b.email), { ok: true }) },
    rpc: {
      my_name: (a, me) => names[me.email],
      my_pay: (a, me) => (me.email === 'omar@canyon.test' ? { id: 'p-omar' } : null),
      set_member: a => {
        db.roles[a.p_email] = a.p_role;
        return null;
      },
      set_pin: a => {
        db.pins[a.p_pin] = a.p_person;
        return 'ok';
      },
    },
  };
  return db;
};
const go = async (d, hash, ms) => {
  await d.p.evaluate(h => (location.hash === h ? SSApp.route() : (location.hash = h)), hash);
  await d.p.waitForTimeout(ms || 1200);
  for (let i = 0; /team/.test(hash) && i < 40 && !(await d.p.$('form.addperson')); i++) await d.p.waitForTimeout(200);
};
const text = (d, sel) =>
  d.p.evaluate(s => [...document.querySelectorAll(s)].map(x => x.innerText).join('\n'), sel || 'main');
const toast = d => text(d, '#toasttray');
const tap = async (d, sel, t, ms) => {
  const hit = await d.p.evaluate(
    ([sel, t]) => {
      const b = [...document.querySelectorAll(sel)].find(x => x.textContent.includes(t));
      if (b) b.click();
      return !!b;
    },
    [sel, t],
  );
  await d.p.waitForTimeout(ms || 1200);
  return hit;
};
const fill = async (d, form, o) => {
  await d.p.evaluate(
    ([form, o]) => {
      const f = document.querySelector(form);
      Object.entries(o).forEach(([k, v]) => {
        f.elements[k].value = v;
        f.elements[k].dispatchEvent(new Event('input', { bubbles: true }));
      });
      f.requestSubmit();
    },
    [form, o],
  );
  await d.p.waitForTimeout(1800);
};
const as = async (db, who, o) => {
  const d = await open(db, o);
  await d.start(who + '@canyon.test');
  return d;
};
const done = async d => {
  await d.wait('saved');
  ok(!d.errs.length, 'no page errors ' + d.errs.join('; '));
  await d.b.close();
};

(async () => {
  // ---------- 1 and 2: Dot said $16. Jo at $17 waits; "OK it" adds Jo; Ray at $17 still waits ----------
  const top = { setLog: [{ hireSite: 'main', hireTop: 16, t: 'x', at: at(-1, '09:00'), by: 'Dot' }] };
  const db = store({}, top);
  let d = await as(db, 'omar');
  await go(d, '#/team');
  ok(
    /OKs their login first; then the app emails them an invite/.test(await text(d, '.addperson')),
    '2. the form says who makes the login before Add',
  );
  await fill(d, '.addperson', { n: 'Kit', rate: '15.75', em: 'kit@canyon.test', pin: '7304' });
  ok(/We asked the owner to OK the login/.test(await toast(d)), '2. Add says it was asked, not done');
  ok(!db.made.length, '2. no invite goes out on a manager\'s tap');
  let t = await text(d, '.loginline');
  ok(/Waiting for the owner to OK the login/.test(t) && !/Copy invite message/.test(t), '2. Team says it waits');
  ok(/1 of 3 people linked to a login\. 1 waiting/.test(await text(d, '.clocksetup')), '2. the count leaves Kit out');
  await fill(d, '.addperson', { n: 'Jo', rate: '17', pin: '7395' });
  ok(/Jo is not on the team yet/.test(await toast(d)), '1. $17 is over $16');
  await done(d);

  d = await as(db, 'dot');
  await go(d, '#/asked');
  ok(/Omar added Kit at \$15\.75\/h\. Send the invite\?/.test(await text(d, '.loginask')), '2. the owner gets one row');
  const rowSays = await text(d, '.loginask');
  ok(/kit@canyon\.test/.test(rowSays) && /as Front desk/.test(rowSays), '2. it names the email and the level: ' + rowSays);
  // the email changes after the owner read the row: nothing is made, the row is shown again
  const PG = d.page || d.p || d;
  await PG.evaluate(() => {
    const A = SSApp,
      o = A.state().pay.teamOK[A.state().site].find(x => x.kind === 'login');
    window.wasEm = o.em;
    o.em = 'other@canyon.test';
  });
  await tap(d, '.loginask button', 'Send the invite', 1000);
  ok(!db.made.length, '2. a changed email is read again before anything is made');
  await PG.evaluate(() => {
    const A = SSApp;
    A.state().pay.teamOK[A.state().site].find(x => x.kind === 'login').em = window.wasEm;
    A.route();
  });
  await PG.waitForTimeout(300);
  ok(await tap(d, '.loginask button', 'Send the invite', 2000), '2. one tap');
  ok(db.made[0] === 'kit@canyon.test' && db.roles['kit@canyon.test'] === 'staff', '2. a front desk login and an invite');
  await tap(d, '.teamok button', 'OK it', 1500);
  await go(d, '#/team');
  ok(/at up to \$16\.00\/h/.test(await text(d, '.hiretopset')), '1. after OK it the limit still reads $16');
  await done(d);

  d = await as(db, 'omar');
  await go(d, '#/team');
  ok(/login is ready\. The invite went to kit@canyon\.test/.test(await text(d, '.loginready')), '2. the manager hears it is done');
  await fill(d, '.addperson', { n: 'Ray', rate: '17', pin: '7396' });
  ok(/Ray is not on the team yet/.test(await toast(d)), '1. $17 still waits though Jo earns $17');
  await done(d);

  // no number saved: Fay earns $16, so $16 is the limit, and an OK at $18 leaves it there
  const db1 = store({}, {});
  db1.docs.pay.data.teamOK = {
    main: [
      { id: 'a1', kind: 'add', t: 'Add Jo?', by: 'Omar', at: at(0, '00:01'), rate: 18, em: '', np: { id: 'p-jo', n: 'Jo', tier: 'staff' } },
    ],
  };
  d = await as(db1, 'dot');
  await go(d, '#/asked');
  await tap(d, '.teamok button', 'OK it');
  await go(d, '#/team');
  ok(/at up to \$16\.00\/h/.test(await text(d, '.hiretopset')), '1. with no number yet, OK it moves nothing either');
  await done(d);

  // ---------- 3 ----------
  const asked = [];
  const db3 = store({});
  d = await as(db3, 'omar', { dialog: x => (asked.push(x.message()), x.accept()) });
  await go(d, '#/home', 2500);
  await tap(d, '.sharedon', '', 2000);
  ok(/First, set your own PIN/.test(await text(d, '.ownpin')) && !asked.length, '3. no PIN of your own: set it first');
  await fill(d, '.ownpin form', { pin: '5937' });
  ok(asked.some(x => /No PIN yet: Lu, Fay/.test(x)), '3. then it names who has none: ' + asked.join('|').slice(0, 160));
  await done(d);

  // ---------- 4 ----------
  const db4 = store({});
  db4.docs.handbook = { data: { main: { away: { on: true, who: 'Dot', until: day(20), charge: 'Omar' } } }, version: 1 };
  d = await as(db4, 'lu');
  await go(d, '#/home');
  ok(/Dot is away until/.test(await text(d, '.awaypin')), '4. Lu reads that Dot is away');
  const level = async to => {
    await go(d, '#/logins');
    await d.p.evaluate(v => {
      const s = document.querySelector('select[aria-label="Level for dot@canyon.test"]');
      s.value = v;
      s.dispatchEvent(new Event('change'));
    }, to);
    await d.p.waitForTimeout(1200);
  };
  const dotIs = () => d.p.evaluate(() => SSApp.state().shifts.team.main.find(p => p.n === 'Dot').tier);
  await level('manager');
  ok((await dotIs()) === 'manager', '4. Team follows the login down');
  await level('owner');
  ok((await dotIs()) === 'owner', '4. and back up');
  await done(d);
  d = await as(db4, 'dot');
  await go(d, '#/home');
  ok(/You're away until/.test(await text(d, '.awaypin')), '4. Dot reads You\'re away');
  ok(/You are an owner here again/.test(await text(d, '.rolenote')), '4. and hears they are an owner again');
  await done(d);

  // ---------- 5 and 9: yesterday Fay opened, never clocked out, and the drawer was not counted ----------
  const yd = day(-1);
  const db5 = store({
    sched: { main: [{ id: 's1', who: 'Fay', date: yd, start: '10:00', end: '18:00' }] },
    punches: { main: [{ id: 'u1', pid: 'p-fay', who: 'Fay', in: at(-1, '09:56'), out: null }] },
    checks: { ['main:' + yd]: { close0: { t: 'x', by: 'Fay', at: at(-1, '17:50') } } },
  });
  db5.docs.knowhow = {
    data: {
      asks: [
        { id: 'q2', site: 'main', q: 'TODAY: The sink is full', by: 'Fay', at: at(-1, '12:00') },
        { id: 'q1', site: 'main', q: 'TODAY: Safety: A customer hurt a knee', by: 'Fay', at: at(-1, '11:00'), hurt: true },
      ],
    },
    version: 1,
  };
  d = await as(db5, 'dot');
  await go(d, '#/home');
  ok((await text(d, '.askedcard li')).indexOf('knee') < (await text(d, '.askedcard li')).indexOf('sink'), '9. the knee comes before the sink');
  ok(/How did Fay do\?/.test(await text(d, '.recappeople')), '5. Today links the page the day after');
  await go(d, '#/glance', 1800);
  t = await text(d, '.glsec');
  ok(t.indexOf('knee') > 0 && t.indexOf('knee') < t.indexOf('sink'), '9. and first at a glance');
  await go(d, '#/recap/' + yd + '.' + yd, 2500);
  t = await text(d, '.recap');
  ok(/Fay clocked in at .* and never clocked out/.test(t), '5. the missing clock-out is there');
  ok(/Cash drawer\n.*not counted out/.test(t), '5. and the uncounted drawer');
  await go(d, '#/recap/' + yd + '.' + yd + '.p-fay', 2500);
  t = await text(d, '.recap');
  ok(/How did Fay do\?/.test(t) && /no clock-out written yet/.test(t) && /nobody counted the drawer out/.test(t), '5. one person: clock and drawer');
  ok(/not a grade/.test(t) && /What Fay told you\n(.*\n)*.*knee/.test(t) && !/\$16/.test(t), '5. what they told you, and no pay');
  await go(d, '#/team', 1800);
  ok(/How did Fay do on/.test(await text(d, '.recapone')), '5. Team links it');
  await go(d, '#/timesheets', 1800);
  ok(/Colorado also owes overtime after 12 hours in a day/.test(await text(d, 'main')), '10. Colorado, not California');
  await done(d);

  // ---------- 6: on since an hour ago, planned until later / planned until earlier ----------
  const hm = d1 => pad(d1.getHours()) + ':' + pad(d1.getMinutes());
  const now = new Date();
  if (now.getHours() >= 2 && now.getHours() < 22)
    for (const late of [false, true]) {
      const e = ago(late ? 0.5 : -1);
      const db6 = store({
        sched: { main: [{ id: 's1', who: 'Fay', date: day(0), start: hm(ago(1.5)), end: hm(e) }] },
        punches: { main: [{ id: 'u1', pid: 'p-fay', who: 'Fay', in: ago(1).toISOString(), out: null }] },
      });
      d = await as(db6, 'omar');
      await go(d, '#/checklists/close', 1800);
      const says = /Did Fay leave\?/.test(await text(d, '.stillon'));
      ok(says === late, '6. ' + (late ? 'after the shift it asks' : 'mid-shift it does not ask'));
      await done(d);
    }

  // ---------- 8 ----------
  const till = require('fs').readFileSync(require('path').join(__dirname, '../app/till.js'), 'utf8');
  const re = k => {
    const m = till.match(new RegExp('\\n    ' + k + ': /(.+)/i,'));
    return m ? new RegExp(m[1], 'i') : /$^/;
  };
  ok(re('close').test('Count the drawer and fill in the cash sheet') && re('open').test('Count the cash drawer'), '8. a plain "Count the drawer" step ticks');
  ok(!re('open').test('Count the drawer out on the Cash drawer screen') && !re('close').test('Count the cash drawer in'), '8. in is not out');
  end();
})();
