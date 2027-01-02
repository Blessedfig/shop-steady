// Run: node tests/newstore-tablet-test.js
// A new store's shared counter tablet, signed in with its own login (all names made up):
//   A. that login lands on Store mode, is never greeted as a person, and never signs steps as someone on the team
//   B. checklist steps carry the name of whoever tapped in; the clock steps stay with the right person
//   C. the owner OKs the start of a shift that is still running
const { open } = require('./helpers-signedin.js');
let fails = 0;
const ok = (c, m, got) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m + (c || got === undefined ? '' : ': got ' + JSON.stringify(got)));
  if (!c) fails++;
};
// A time zone where it is this hour right now, so "morning" holds whenever the test runs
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
        lists: { main: { open: ['Clock in', 'Lights on', 'Sign out'], close: ['Sweep', 'Clock out'] } },
        published: {},
      },
      version: 1,
    },
  },
});
const names = {
  'desk@otter.test': 'Store tablet',
  'gail@otter.test': 'Gail Moss',
  'sam@otter.test': 'Sam',
};
async function device(db, email, hour, extra) {
  db.rpc = { my_name: (a, me) => names[me.email] || null };
  const d = await open(db);
  const cdp = await d.ctx.newCDPSession(d.p);
  await cdp.send('Emulation.setTimezoneOverride', { timezoneId: zone(hour) });
  await d.start(email, extra);
  await d.p.waitForTimeout(600);
  return d;
}
const tapIn = async (p, name, pin) => {
  await p.locator('.whotile', { hasText: name }).first().click();
  for (const n of pin) await p.locator('.kioskcard button', { hasText: new RegExp('^' + n + '$') }).click();
  const enter = p.locator('.kioskcard button', { hasText: /^Enter$/ });
  if (await enter.count()) await enter.click();
  await p.locator('.kioskmain').first().waitFor();
};
const checks = p =>
  p.evaluate(() => {
    const A = window.SSApp,
      s = A.state();
    return Object.values((s.shifts.checks || {})[s.site + ':' + A.isoDay(new Date())] || {})
      .filter(x => x && x.t)
      .map(x => x.t + ': ' + x.by);
  });

(async () => {
  // ---------- A and B: the tablet's own login ----------
  const db = store();
  let d = await device(db, 'desk@otter.test', 10),
    p = d.p;
  const main = () => p.evaluate(() => document.querySelector('main').innerText);
  ok(/Make this the store tablet\?/.test(await main()), "the tablet's login lands on Store mode", await main());
  ok(!/Good (morning|afternoon)|Your first week/.test(await main()), 'no greeting or first week for a tablet');
  ok((await p.evaluate(() => window.SSShifts.meName())) === 'Store tablet', 'it is not taken for someone on the team');
  await p.evaluate(() => (location.hash = '#/checklists'));
  await p.waitForTimeout(500);
  ok((await p.evaluate(() => location.hash)) === '#/kiosk', 'nobody ticks a list before tapping in');
  await p.getByRole('button', { name: 'Make this the store tablet' }).click();
  await p.locator('.whotile', { hasText: 'Jo Reed' }).waitFor();
  ok(/Who's working\?/.test(await main()), "one tap, and it asks who's working");

  await tapIn(p, 'Jo Reed', '8046');
  await p.locator('.kioskin').click();
  await p.waitForTimeout(2700);
  await p.locator('.checkrow', { hasText: 'Lights on' }).locator('input').click();
  await p.waitForTimeout(400);
  ok((await checks(p)).join() === 'Clock in: Jo Reed,Lights on: Jo Reed', "Jo's steps are signed Jo", await checks(p));
  await p.evaluate(() => window.SSApp.lockNow());
  await tapIn(p, 'Sam Cole', '6172');
  await p.locator('.kioskin').click();
  await p.waitForTimeout(2700);
  ok((await checks(p)).includes('Clock in: Jo Reed'), "Sam clocking in leaves Jo's line alone", await checks(p));
  await p.locator('.kioskmain', { hasText: 'Clock out' }).click();
  await p.waitForTimeout(2700);
  ok(!(await checks(p)).some(x => /^Clock out/.test(x)), 'a midday clock-out does not tick the closing list');
  // the same person leaves later on, as the last one out in the evening: then it ticks
  const errs = d.errs.slice();
  await d.b.close();
  const db2 = store(),
    hour = new Date(Date.now() - 36e5).toISOString();
  db2.docs.shifts.data.punches.main = ['jo', 'sam'].map(k => ({
    id: 'u-' + k,
    pid: 'p-' + k,
    who: k === 'jo' ? 'Jo Reed' : 'Sam Cole',
    in: hour,
    out: null,
    brk: 0,
    via: 'tablet',
  }));
  d = await device(db2, 'desk@otter.test', 18, { 'shop-steady-kiosk': 'main' });
  p = d.p;
  const out = async () => {
    await p.locator('.kioskmain', { hasText: 'Clock out' }).click();
    await p.waitForTimeout(500);
    const go = p.locator('.stepsask button', { hasText: /^Clock out/ });
    if (await go.count()) await go.click();
    await p.waitForTimeout(2700);
  };
  await tapIn(p, 'Jo Reed', '8046');
  await out();
  ok(!(await checks(p)).length, 'Jo leaving while Sam is still on does not tick Clock out', await checks(p));
  await tapIn(p, 'Sam Cole', '6172');
  await out();
  ok((await checks(p)).join() === 'Clock out: Sam Cole', 'the last one out does', await checks(p));
  errs.push(...d.errs);
  await d.b.close();

  // ---------- a person's own login nobody linked yet ----------
  d = await device(store(), 'sam@otter.test', 10);
  ok((await d.p.evaluate(() => window.SSShifts.meName())) === 'Sam Cole', 'an unlinked login goes by its own name');
  ok(!(await d.p.evaluate(() => window.SSApp.tabletLogin())), 'and is not taken for the tablet');
  errs.push(...d.errs);
  await d.b.close();

  // ---------- C: the owner ----------
  const db3 = store(),
    o = await device(db3, 'gail@otter.test', 11);
  p = o.p;
  await p.evaluate(() => {
    const A = window.SSApp,
      s = A.state(),
      day = new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
      q = t => 'TIME FIX: The app did not save my clock-in on ' + day + '. I started at ' + t;
    s.knowhow = s.knowhow || {};
    s.knowhow.asks = [
      { id: 'a1', q: q('9:40 AM. Please add my start time.'), by: 'Lena Park' },
      { id: 'a2', q: q('9:00 AM and I stopped at 10:00 AM. Please fix my time.'), by: 'Jo Reed' },
    ].map(a => Object.assign(a, { site: s.site, at: new Date().toISOString() }));
    A.save();
    location.hash = '#/asked';
  });
  await p.waitForTimeout(700);
  const oks = p.locator('.startok button');
  ok((await oks.count()) === 1, 'only the start with no stop time has the one-tap OK', await oks.allInnerTexts());
  ok(/Lena started at 9:40 AM/.test((await oks.allInnerTexts()).join()), 'it says whose start and when');
  await oks.first().click({ timeout: 3000 }).catch(() => {});
  await p.waitForTimeout(500);
  const after = await p.evaluate(() => {
    const s = window.SSApp.state(),
      u = s.shifts.punches[s.site].find(x => x.who === 'Lena Park');
    return [u && !u.out && new Date(u.in).getHours() + ':' + new Date(u.in).getMinutes(), !!s.knowhow.asks[0].done];
  });
  ok(after.join() === '9:40,true', 'Lena is on the clock since 9:40 and the ask is answered', after);
  // the same on Timesheets for the owner: a stop time is no longer demanded for someone still working
  await p.evaluate(() => (location.hash = '#/timesheets'));
  await p.locator('.addmissedcard summary').click();
  const f = p.locator('form.addmissed');
  await f.locator('[name=who]').selectOption('p-jo');
  await f.locator('[name=in]').fill('10:05');
  await f.locator('[name=why]').fill('Tablet was off');
  await f.locator('[type=submit]').click();
  await p.waitForTimeout(500);
  const jo = await p.evaluate(() => {
    const s = window.SSApp.state();
    return s.shifts.punches[s.site].filter(x => x.who === 'Jo Reed').map(x => x.out);
  });
  ok(jo.length === 1 && jo[0] === null, 'Timesheets adds a start with no stop for someone still working', jo);
  await p.evaluate(() => (location.hash = '#/checklists/close'));
  await p.waitForTimeout(700);
  const link = p.locator('.checkrow', { hasText: 'Clock out' }).locator('a.cl-go');
  if (!(await link.count())) await p.locator('.seg button[data-part=close]').click();
  ok((await link.count()) && (await link.first().getAttribute('href')) === '#/clock', 'Clock out links to the clock');
  errs.push(...o.errs);
  ok(!errs.length, 'no page errors', errs);
  await o.b.close();
  console.log(fails ? fails + ' failed' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
