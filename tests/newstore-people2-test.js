// Run: node tests/newstore-people2-test.js
// What a Michigan store with three staff ran into (Jan 2027; all names made up):
//   1. the store tablet locked on the PIN pad keeps a staff login 7 days; every other sign-in keeps its 12 hours
//   2. "Not saved: Invite sent again" after the invite went
//   3. people already paid below the state's minimum wage show on Team
//   4. "Clock out" is never ticked while someone is on the clock, and the owner's own step is not in the count
//   5. Clock out with steps left says "You are still clocked in" first; one green line, not three
//   6. "Inbox: 1 new" opens the Inbox inside both folds
//   7. 5 days after a Saturday is a Thursday, and Payroll uses the same lag
//   8. Final pay with no pay schedule shows what the person is owed
//   9. no Wisconsin rule on these screens for a store in another state
//  10. How much help stays as picked
const path = require('path');
const { chromium } = require('playwright');
const { open } = require('./helpers-signedin.js');
const SRC = path.join(__dirname, '..', 'app', 'lib', 'idle.js');
const H = 3600 * 1000;
let fails = 0;
const ok = (c, m, got) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m + (c || got === undefined ? '' : ': got ' + JSON.stringify(got)));
  if (!c) fails++;
};
// A time zone where it is this hour right now
const zone = hour => {
  let off = hour - new Date().getUTCHours();
  if (off < -12) off += 24;
  if (off > 12) off -= 24;
  return 'Etc/GMT' + (off > 0 ? '-' + off : '+' + -off);
};
const store = () => ({
  roles: { 'desk@otter.test': 'staff', 'gail@otter.test': 'owner', 'sam@otter.test': 'staff' },
  pins: { 6172: 'p-sam', 8046: 'p-jo', 5284: 'p-lena' },
  levels: { 'p-lena': 'manager' },
  docs: {
    setup: { data: { main: { name: 'Otter Creek Books', type: 'bookstore' } }, version: 1 },
    compare: { data: { main: { state: 'MI' } }, version: 1 },
    pay: { data: { people: { 'p-sam': { rate: 13, email: 'sam@otter.test' }, 'p-jo': { rate: 16 } } }, version: 1 },
    shifts: {
      data: {
        v: 1,
        team: {
          main: [
            { id: 'p-gail', n: 'Gail Moss', tier: 'owner' },
            { id: 'p-lena', n: 'Lena Park', tier: 'manager' },
            { id: 'p-sam', n: 'Sam Cole', tier: 'staff' },
            { id: 'p-jo', n: 'Jo Reed', tier: 'staff' },
          ],
        },
        sched: { main: [] },
        punches: { main: [] },
        checks: {},
        lists: { main: { open: ['Clock in', 'Lights on'], close: ['Sweep', 'Trash out', 'Clock out'] } },
        published: {},
      },
      version: 1,
    },
  },
});
const names = { 'desk@otter.test': 'Store tablet', 'gail@otter.test': 'Gail Moss', 'sam@otter.test': 'Sam Cole' };
async function device(db, email, hour, extra) {
  db.rpc = Object.assign({ my_name: (a, me) => names[me.email] || null, my_pay: (a, me) => (me.email === 'sam@otter.test' ? { id: 'p-sam' } : null) }, db.rpc);
  const d = await open(db);
  const cdp = await d.ctx.newCDPSession(d.p);
  await cdp.send('Emulation.setTimezoneOverride', { timezoneId: zone(hour) });
  await d.start(email, extra);
  await d.p.waitForTimeout(600);
  return d;
}

// ---------- 1. how long a sign-in is kept ----------
async function idle(b) {
  const ctx = await b.newContext();
  await ctx.route('http://stay.test/**', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
  const run = async o => {
    const p = await ctx.newPage();
    await p.goto('http://stay.test/');
    await p.evaluate(o => {
      localStorage.clear();
      sessionStorage.clear();
      if (o.kiosk) localStorage.setItem('shop-steady-kiosk', 'main');
      if (o.shared) localStorage.setItem('shop-steady-shared', '1');
      window.__out = false;
      window.__level = o.level;
      window.SSApp = { state: () => ({ kioskWho: o.pin || null }) };
      window.__sb = {
        auth: {
          getSession: async () => ({ data: { session: window.__out ? null : { user: { id: o.uid || 'u-desk' } } } }),
          signOut: async () => void (window.__out = true),
        },
        rpc: async () => ({ data: { required: false, done: false, listed_role: window.__level } }),
      };
    }, o);
    await p.addScriptTag({ path: SRC });
    const r = await p.evaluate(
      async ({ o, H }) => {
        if (o.lock !== false && SSIdle.storeLocked) await SSIdle.storeLocked(window.__sb, true);
        if (o.then) window.__level = o.then;
        localStorage.setItem('ss-last-active', String(Date.now() - o.hours * H));
        await SSIdle.guard(window.__sb);
        await new Promise(ok => setTimeout(ok, 50));
        return { out: window.__out, say: document.body.textContent, kept: sessionStorage.getItem('ss-idle-signed-out') };
      },
      { o, H },
    );
    await p.close();
    return r;
  };
  let r = await run({ kiosk: 1, level: 'staff', hours: 15 });
  ok(!r.out, 'the locked store tablet with a staff login is still signed in after a night', r);
  r = await run({ kiosk: 1, level: 'staff', hours: 7 * 24 + 1 });
  ok(r.out && /after 7 days without use/.test(r.say), 'after 7 days unused it signs out, and says 7 days', r);
  for (const level of ['lead', 'manager', 'owner', null]) {
    r = await run({ kiosk: 1, level, hours: 13 });
    ok(r.out && /after 12 hours/.test(r.say), 'Store mode with a login of level ' + level + ': 12 hours', r);
  }
  r = await run({ kiosk: 1, level: 'staff', pin: 'p-sam', hours: 13 });
  ok(r.out, "someone's PIN left open: 12 hours", r);
  r = await run({ kiosk: 1, level: 'staff', lock: false, hours: 13 });
  ok(r.out, 'never confirmed as a staff login on the PIN pad: 12 hours', r);
  r = await run({ shared: 1, level: 'staff', hours: 13 });
  ok(r.out, 'a shared device that is not in Store mode: 12 hours', r);
  r = await run({ kiosk: 1, level: 'staff', then: 'manager', hours: 13 });
  ok(r.out, 'the login was raised to manager since: 12 hours', r);
  // the idle timer keeps its time while offline: no session can be read, taps do not start it again, and it signs out
  // once back online
  for (const [hours, lock] of [[13, false], [8 * 24, true]]) {
    const q = await ctx.newPage();
    await q.goto('http://stay.test/');
    await q.evaluate(l => {
      localStorage.clear();
      localStorage.setItem('shop-steady-kiosk', 'main');
      localStorage.setItem('sb-zed-auth-token', '{"refresh_token":"x"}');
      window.__off = false;
      window.__out = false;
      window.__sb = {
        auth: {
          getSession: async () => ({ data: { session: window.__off || window.__out ? null : { user: { id: 'u-desk' } } } }),
          signOut: async () => void (window.__out = true),
        },
        rpc: async () => (window.__off ? { error: { message: 'offline' } } : { data: { listed_role: 'staff' } }),
      };
      window.__lock = l;
    }, lock);
    await q.addScriptTag({ path: SRC });
    const was = await q.evaluate(async ms => {
      if (window.__lock) await SSIdle.storeLocked(window.__sb, true);
      window.__off = true;
      const t = String(Date.now() - ms);
      localStorage.setItem('ss-last-active', t);
      await SSIdle.guard(window.__sb);
      dispatchEvent(new Event('pointerdown'));
      return { same: localStorage.getItem('ss-last-active') === t, out: window.__out };
    }, hours * H);
    ok(was.same && !was.out, hours + ' hours unused, offline: still open, and the timer kept its time through a tap', was);
    await q.evaluate(() => {
      window.__off = false;
      dispatchEvent(new Event('online'));
    });
    await q.waitForLoadState().catch(() => {});
    await q.waitForTimeout(300);
    const left = await q.evaluate(() => localStorage.getItem('ss-last-active')).catch(e => String(e));
    ok(left === null, hours + ' hours unused, back online: signed out', left);
    await q.close();
  }
  // the pop-up that came up at 2 PM, with someone working
  r = await run({ kiosk: 1, level: 'manager', hours: 13 });
  ok(r.kept === null, 'the signed-out line is said at once, and never waits for a later visit', r);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  await idle(b);
  await b.close();

  // ---------- the tablet itself: the PIN pad asks the database, and the mark goes with the sign-in ----------
  let d = await device(store(), 'desk@otter.test', 10, { 'shop-steady-kiosk': 'main' }),
    p = d.p;
  const main = () => p.evaluate(() => document.querySelector('main').innerText);
  const go = async (hash, ms) => {
    await p.evaluate(x => (location.hash = x), hash);
    await p.waitForTimeout(ms || 700);
  };
  await p.locator('.whotile', { hasText: 'Jo Reed' }).waitFor();
  await p.waitForTimeout(500);
  ok(await p.evaluate(() => SSIdle.week && SSIdle.week()), 'the PIN pad with a staff login gets the 7 days');
  await p.evaluate(() => (SSApp.state().kioskWho = 'p-sam'));
  ok(!(await p.evaluate(() => SSIdle.week && SSIdle.week())), 'not while a PIN is open');
  await d.b.close();

  // ---------- 4 and 5: the closing list on Sam's own phone ----------
  const now = Date.now(),
    db = store(),
    sh = db.docs.shifts.data;
  sh.punches.main = [{ id: 'q1', pid: 'p-jo', n: 'Jo Reed', in: new Date(now - 4 * H).toISOString(), out: new Date(now - 5 * 60000).toISOString() }];
  d = await device(db, 'sam@otter.test', 14);
  p = d.p;
  await p.evaluate(() => {
    const A = SSApp,
      s = A.state();
    s.shifts.checks[s.site + ':' + A.isoDay(new Date())] = {
      close2: { t: 'Clock out', by: 'Jo Reed', at: new Date().toISOString(), auto: true },
    };
    A.save(true);
  });
  await go('#/clock');
  await p.getByRole('button', { name: /^Clock in/ }).first().click();
  await p.waitForTimeout(700);
  const ticks = () =>
    p.evaluate(() => {
      const A = SSApp,
        s = A.state();
      return Object.values(s.shifts.checks[s.site + ':' + A.isoDay(new Date())] || {})
        .filter(x => x && /clock out/i.test(x.t))
        .map(x => x.by);
    });
  ok((await ticks()).length === 0, 'Sam clocks in: the "Clock out" Jo left ticked comes off', await ticks());
  await p.evaluate(() => {
    const A = SSApp,
      s = A.state();
    s.shifts.checks[s.site + ':' + A.isoDay(new Date())].close0 = { t: 'Sweep', by: 'Sam Cole', at: new Date().toISOString() };
    A.save(true);
  });
  await p.waitForTimeout(2600); // a double tap is ignored
  await p.getByRole('button', { name: /^Clock out/ }).first().click();
  await p.locator('.stepsask').waitFor({ timeout: 5000 }).catch(() => {});
  const ask = await p.evaluate(() => (document.querySelector('.stepsask') || {}).innerText || '');
  ok(/^\s*You are still clocked in\./.test(ask) && ask.indexOf('Clock out, Sam') < ask.indexOf('Trash out'), 'the second box says so first, with the button that finishes it', ask);
  // the box that came up between three green lines: the net goes and comes back
  const green = await p.evaluate(async () => {
    const wait = ms => new Promise(ok => setTimeout(ok, ms));
    document.querySelector('main').insertAdjacentHTML(
      'beforeend',
      '<div class="card"><button>Clock out</button></div><div class="card"><button>Clock out</button></div>',
    );
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    SSApp.sync.waiting = () => 1;
    dispatchEvent(new Event('offline'));
    SSApp.save(true);
    await wait(900);
    const off = document.querySelectorAll('.offwait').length;
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    SSApp.sync.waiting = () => 0;
    SSApp.sync.changes = () => 0;
    dispatchEvent(new Event('online'));
    await wait(900);
    const on = [...document.querySelectorAll('main .offwait')].map(x => x.textContent);
    return { off, on };
  });
  ok(green.off > 1 && green.on.length === 1 && /Everything reached the store/.test(green.on[0]), 'back online: one green line, not one under every button', green);
  await d.b.close();

  // ---------- the owner's own phone ----------
  const o = store(),
    os = o.docs.shifts.data;
  os.team.main.find(x => x.id === 'p-jo').left = new Date(now).toISOString().slice(0, 10);
  os.punches.main = [
    { id: 'q1', pid: 'p-jo', n: 'Jo Reed', in: new Date(now - 30 * H).toISOString(), out: new Date(now - 25 * H).toISOString() },
  ];
  o.fn = { 'invite-member': () => ({ ok: true }) };
  d = await device(o, 'gail@otter.test', 15);
  p = d.p;
  ok((await p.evaluate(() => SSApp.taxState().code)) === 'MI', 'the store is in Michigan');

  await go('#/team');
  const team = await main();
  ok(/Below Michigan's minimum wage of \$\d+\.\d\d: Sam/.test(team) && !/wage of[^\n]*Jo/.test(team), 'Team names who is paid below the state minimum', team.slice(0, 600));
  ok(!/may not have signed in/.test(team), 'no guess that someone has not signed in');
  await p.evaluate(() => {
    SSApp.sendInvite = async () => ({ ok: true });
    const b = [...document.querySelectorAll('.inviteagain button')].find(x => /Send invite again/.test(x.textContent));
    for (let x = b; x; x = x.parentElement) if (x.tagName === 'DETAILS') x.open = true;
    b.click();
  });
  await p.waitForTimeout(500);
  const said = await p.evaluate(() => document.body.innerText);
  ok(/Invite sent again to sam@otter\.test/.test(said) && !/Not saved: Invite/.test(said), 'the invite went, and it says so');

  await go('#/checklists');
  const counts = await p.evaluate(() => {
    const L = document.querySelector('main').innerText;
    return L.match(/\d+ ?(?:\/|of) ?\d+/g) || [];
  });
  ok(counts.length && counts.every(x => /[23]$/.test(x)), "the owner's own step is not in the closing count (3 steps)", counts);

  await go('#/payperiod/' + encodeURIComponent('final:Jo Reed'), 1000);
  const fin = await main();
  ok(/Final pay: Jo Reed/.test(fin) && /Owed: 5h?[^\n]*\$16\.00 = about \$80\.00/.test(fin), 'Final pay shows the hours times the pay', fin.slice(0, 700));
  ok(fin.indexOf('Final pay: Jo Reed') < fin.indexOf('The pay schedule') && !/Wisconsin/.test(fin), 'before the schedule form, with no Wisconsin rule', fin.slice(0, 900));
  ok(/Michigan’s labor office/.test(fin), 'the due date: ask the state', fin.slice(0, 900));
  ok(/5 days after is the Thursday, 6 is the Friday/.test(fin), 'the payday hint matches the calendar');

  for (const hash of ['#/hiring', '#/access', '#/hr', '#/clock']) {
    await go(hash, 900);
    const t = await main();
    ok(!/Wis\. Stat|Wisconsin (business )?law|WORCS|Wisconsin test/.test(t), hash + ': no Wisconsin law for a Michigan store', (t.match(/.{60}(Wis\. Stat|Wisconsin|WORCS).{60}/) || [])[0]);
  }

  // ---------- 10: How much help, picked, then a PIN typed on the owner's own phone ----------
  const help = await p.evaluate(async () => {
    const A = SSApp,
      pick = () => [...document.querySelectorAll('select')].filter(x => /I know my way/.test(x.textContent)).map(x => x.selectedOptions[0].textContent);
    const sel = [...document.querySelectorAll('select')].find(x => /I know my way/.test(x.textContent));
    sel.value = [...sel.options].find(x => /Show me around/.test(x.textContent)).value;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    A.state().kioskWho = { id: 'p-gail', n: 'Gail Moss', at: Date.now() };
    A.route();
    await new Promise(ok => setTimeout(ok, 600));
    const out = pick();
    A.state().kioskWho = null;
    return out;
  });
  ok(help.length && help.every(x => x === 'Show me around'), 'How much help stays as picked', help);

  // ---------- 6: the Inbox, two folds down ----------
  const fold = await p.evaluate(() => {
    const A = SSApp,
      s = A.state();
    s.notes = [{ id: 'n1', site: s.site, kind: 'idea', text: 'More tape', by: 'Sam Cole', at: new Date().toISOString() }];
    A.quickStartLeft = null;
    if (window.SSRamp) SSRamp.focusing = null;
    const m = document.querySelector('main'),
      line = A.teamParts().find(x => /^Inbox: 1 new/.test(x.textContent));
    m.innerHTML =
      '<details id="t1"><summary>More tools</summary><details id="t2"><summary>More on Today</summary><div id="inboxcard">Inbox</div></details></details>';
    if (!line) return 'no Inbox line';
    m.append(line);
    line.click();
    return [...m.querySelectorAll('details')].map(x => x.open);
  });
  ok(String(fold) === 'true,true', '"Inbox: 1 new" opens both folds around the Inbox', fold);
  ok(d.errs.length === 0, 'no page errors', d.errs);
  await d.b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
