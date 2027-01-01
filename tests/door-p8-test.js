// Pass 8 (p20: a clerk running an event's door with bad signal). Signed in as a Front desk login against a stand-in
// server, clock pinned to Fri Jan 1 2027 (CI is UTC):
//   A. the Menu has Event sign-ups with no event planned; Ask the app answers "event", "sign-up", "check in" for events
//   B. #/events (locked for Front desk) and an event's link land on Event sign-ups, not a locked page
//   C. a server that keeps the old list (the old events_keep): "Not saved" is said, stays on the page, no "Up to date"
//   D. a server that keeps them (pass 8 events_keep): "Here" and a walk-in save; a walk-in has no Undo the server would undo
//   E. the person who runs it logs how it went from Event sign-ups; someone else doesn't see the log
//   F. the server can't be reached (the browser still says online): the banner says so
//   G. the sign-up form no longer says "whoever runs the event" sees phones
// Run: node tests/door-p8-test.js [screenshot folder]
const T = require('./helpers-signedin.js');
const fs = require('fs'),
  path = require('path');
const OUT = process.argv[2] || '';
const TEAM = { main: [{ id: 'o1', n: 'Olive', tier: 'owner' }, { id: 'k1', n: 'Kayla', tier: 'staff' }, { id: 'r1', n: 'Rob', tier: 'staff' }] };
const EVENT = () => ({
  id: 'ev1',
  site: 'main',
  plan: true,
  kind: 'author',
  title: 'Author night',
  date: '2027-01-01',
  start: '09:00',
  end: '10:30',
  run: 'Kayla',
  signups: [
    { id: 's1', n: 'Dana Fisk', qty: 2 },
    { id: 's2', n: 'Priya Shah', qty: 3 },
  ],
});
(async () => {
  const db = {
    roles: { 'kayla@t.local': 'staff', 'rob@t.local': 'staff' },
    strict: true,
    docs: {
      setup: { version: 1, data: { main: { name: 'Pine Street Books', quick: { done: true }, type: 'bookstore' } } },
      shifts: { version: 1, data: { v: 1, team: TEAM, sched: { main: [] }, punches: { main: [] } } },
      events: { version: 1, data: [EVENT()] },
    },
    rpc: {
      my_name: (a, me) => ({ 'kayla@t.local': 'Kayla', 'rob@t.local': 'Rob' })[me.email] || null,
      // like secure.sql: before pass 8, Front desk kept only new sign-ups, "Paid?" and "Has the book"
      save_doc_kept: a => {
        const d = db.docs[a.p_key],
          v = d ? d.version : 0;
        if (d && v !== (a.p_base || 0)) return { v: -v };
        let data = a.p_data;
        if (a.p_key === 'events' && db.strict)
          data = data.map(q => {
            const p = (d.data || []).find(x => x.id === q.id);
            if (!p) return q;
            const ps = new Map((p.signups || []).map(s => [s.id, s]));
            return Object.assign({}, p, {
              signups: (q.signups || []).map(s => (ps.get(s.id) ? Object.assign({}, ps.get(s.id), { paid: s.paid, got: s.got }) : s)),
            });
          });
        db.docs[a.p_key] = { data, version: v + 1 };
        db.saves.push(a.p_key);
        return JSON.stringify(data) === JSON.stringify(a.p_data) ? { v: v + 1 } : { v: v + 1, kept: true, data };
      },
    },
  };
  const t = await T.open(db),
    p = t.p;
  await p.setViewportSize({ width: 390, height: 844 });
  await p.clock.install({ time: new Date('2027-01-01T18:00:00Z') });
  await p.clock.resume();
  T.ok(await t.start('kayla@t.local'), 'signed in as Front desk');
  const go = async hash => {
    await p.evaluate(x => {
      location.hash = x;
    }, hash);
    await p.waitForTimeout(900);
  };
  const main = () => p.locator('main').innerText();
  const toasts = () => p.evaluate(() => [...document.querySelectorAll('#toasttray .toast')].map(x => x.textContent).join(' | '));
  const clearToasts = () => p.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(x => x.remove()));
  const syncTxt = () => p.evaluate(() => (document.querySelector('.syncst') || {}).textContent || '');
  const settle = async () => {
    await p.waitForTimeout(4500);
  };

  // A. Menu and Ask the app
  const a = await p.evaluate(() => {
    const S = SSApp.state(),
      keep = S.events;
    S.events = [];
    const none = SSApp.menuGate.signups();
    S.events = keep;
    const E = SSApp.eventAsk;
    return {
      none,
      menu: (document.getElementById('menuLinks') || {}).textContent || '',
      q1: E.re.test('author event check in'),
      q2: E.re.test('where is the event sign up list'),
      q3: E.re.test('check in a delivery'),
      q4: E.re.test('how do customers sign up for rewards'),
      q5: E.re.test('signing for a package for the neighbor'),
      local: (SSApp.askLocal('where is the event sign up list') || {}).t,
      say: E.say(),
      href: E.href(),
    };
  });
  T.ok(a.none && /Event sign-ups/.test(a.menu), 'A. Event sign-ups in the Front desk Menu, even with no event planned');
  T.ok(a.q1 && a.q2 && !a.q3 && !a.q4 && !a.q5, 'A. event questions match; deliveries, rewards and packages do not');
  T.ok(a.local === 'Event sign-ups' && /Author night \(Today 9 AM\)/.test(a.say) && /tick Here/.test(a.say) && a.href === '#/signups/ev1', 'A. Ask answers with tonight\'s event: ' + a.say.slice(0, 90));

  // B. the locked Events address
  await go('#/events');
  T.ok((await p.evaluate(() => location.hash)) === '#/signups' && /Event sign-ups/.test(await main()), 'B. #/events opens Event sign-ups');
  await go('#/events/ev1');
  let m = await main();
  T.ok((await p.evaluate(() => location.hash)) === '#/signups/ev1' && /Author night/.test(m) && !/Change the plan/.test(m), 'B. an event link opens the event, without planning');

  // C. an old server keeps the old list
  await clearToasts();
  await p.locator('main input[aria-label="Dana Fisk is here"]').check();
  await settle();
  let tt = await toasts();
  m = await main();
  T.ok(/Not saved: the server kept the old list \(1 "Here" tick\)\. Ask a manager\./.test(tt), 'C. said loudly: ' + tt.slice(0, 120));
  T.ok(/Not saved: the server kept the old list/.test(m) && !(await p.locator('main input[aria-label="Dana Fisk is here"]').isChecked()), 'C. it stays on the page; the tick shows as it really is');
  const st = await syncTxt();
  T.ok(!/Up to date/.test(st) && /kept part of it/.test(st), 'C. no "Up to date": ' + st);
  if (OUT) {
    await p.locator('main .evlost').scrollIntoViewIfNeeded();
    await p.screenshot({ path: path.join(OUT, 'door-p8-kept.png'), fullPage: false });
  }
  await p.locator('main .evlost button', { hasText: 'OK' }).click();
  await p.waitForTimeout(400);
  T.ok(!/Not saved: the server kept/.test(await main()), 'C. OK takes the note away');

  // D. the pass 8 server keeps them
  db.strict = false;
  await clearToasts();
  await p.locator('main input[aria-label="Dana Fisk is here"]').check();
  await settle();
  const walkOpen = p.locator('main details.evwalkins summary');
  if (!(await p.locator('main form.evwalk').isVisible())) await walkOpen.click();
  await p.locator('main form.evwalk input[name="n"]').fill('Marco');
  await p.locator('main form.evwalk input[name="qty"]').fill('2');
  await p.locator('main form.evwalk button[type="submit"]').click();
  await p.waitForTimeout(300);
  tt = await toasts();
  T.ok(/Walk-in added: Marco ×2\. Added by mistake\? A manager can take it off\./.test(tt) && !/Undo/.test(tt), 'D. walk-in toast has no Undo the server would undo: ' + tt.slice(0, 100));
  await settle();
  const ev = db.docs.events.data[0];
  T.ok(ev.signups[0].here === true && (ev.walk || []).length === 1 && ev.walk[0].n === 'Marco', 'D. "Here" and the walk-in reached the server');
  T.ok(/Up to date/.test(await syncTxt()) && !/Not saved/.test(await toasts()), 'D. then "Up to date", nothing said lost');

  // E. the one who runs it logs how it went
  m = await main();
  T.ok(/How did it go\?/.test(m), 'E. Kayla runs it: "How did it go?" on Event sign-ups');
  await p.locator('main form.evafter input[name="people"]').fill('8');
  await p.locator('main form.evafter button[type="submit"]').click();
  await p.waitForTimeout(600);
  // pass 9 (p20): logged on the day, the event's page stays open (late arrivals, walk-ins)
  T.ok((await p.evaluate(() => location.hash)) === '#/signups/ev1', 'E. after saving on the day it stays on the event (not the locked Events)');
  await settle();
  const lg = db.docs.events.data[0];
  T.ok(lg.plan === false && lg.people === 8, 'E. the log reached the server');
  await go('#/signups/ev1');
  T.ok(/How it went/.test(await main()), 'E. the logged event opens again for the one who runs it');
  // someone else at the desk: no log
  await p.evaluate(() => {
    SSApp.state().events[0].run = 'Rob';
    SSApp.state().events[0].plan = true;
  });
  await go('#/signups');
  await go('#/signups/ev1');
  T.ok(!/How did it go\?/.test(await main()), 'E. an event someone else runs: no log for Front desk');

  // F. no signal while the browser still says online
  db.mode = 'net';
  await p.locator('main input[aria-label="Priya Shah is here"]').check();
  await p.waitForTimeout(10000);
  const bar = await p.evaluate(() => {
    const b = document.getElementById('netbar');
    return b && !b.hidden ? b.innerText : '';
  });
  T.ok(/Can.t reach the server/.test(bar) && !/Up to date/.test(await syncTxt()), 'F. the banner says it can\'t reach the server: ' + bar.slice(0, 80));
  db.mode = 'ok';

  // G. the words under the sign-up form
  const src = fs.readFileSync(path.join(T.ROOT, 'app/events.js'), 'utf8');
  T.ok(!/whoever runs the event see/.test(src), 'G. no "whoever runs the event" sees phones');

  T.ok(!t.errs.length, 'no page errors: ' + t.errs.join(' | ').slice(0, 200));
  await t.b.close();
  T.end();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
