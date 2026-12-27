// Run: node tests/doors-test.js [screenshot folder]
// Door codes (doors.js), made-up codes only.
//   A. Signed in, staff on their own phone: only the names come first; Show code asks the server for one code, it hides on
//      its own and on leaving the page, and never lands in anything the device keeps.
//   B. Store tablet: a name and PIN every time; a wrong PIN shows no code. No Change buttons there.
//   C. Offline: codes can't open, the "If you're stuck" steps do. An older database says so in plain words.
//   D. Demo, owner: add a door, codes refused in the wrong box, change a code, and the leaving checklist knows the door.
const path = require('path');
const fs = require('fs');
const { open, ok, end } = require('./helpers-signedin');
const OUT = process.argv[2] || '';
const T = new Date().toISOString();
const shot = async (p, n) => {
  if (!OUT) return;
  fs.mkdirSync(OUT, { recursive: true });
  await p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
};
const CODE = 'TEST-77X';
const team = [
  { id: 'o1', n: 'Olive', tier: 'owner' },
  { id: 'p1', n: 'Kay', tier: 'staff' },
  { id: 'p2', n: 'Lee', tier: 'staff', left: '2026-01-01' },
];
const db = () => ({
  roles: { 'owner@test.local': 'owner', 'kay@test.local': 'staff' },
  docs: {
    shifts: { data: { v: 1, team: { main: team }, punches: { main: [] }, sched: { main: [] }, checks: {}, openNote: { main: { text: 'Olive 715-555-0142' } } }, version: 1 },
    handbook: { data: { main: { stuck: { call1: 'Olive 715-555-0142', power: 'uses a 9-volt' } } }, version: 1 },
  },
  shows: [],
  lists: [],
});
const rpcFor = d => ({
  door_list: a => d.lists.push(a) && [{ id: 'front', name: 'Front door', kind: 'door', set: true, changed: T, fresh: true }],
  door_show: a => {
    d.shows.push(a);
    if (d.tablet && !a.p_pin) return { need: 'pin' };
    if (d.tablet && a.p_pin !== '7391') return { id: null, left: 4 };
    return { code: CODE, hint: 'Then press the check mark', name: 'Front door' };
  },
});

(async () => {
  // ---------- A. own phone ----------
  let d = db();
  d.rpc = rpcFor(d);
  let s = await open(d);
  await s.p.setViewportSize({ width: 390, height: 844 });
  ok(await s.start('kay@test.local'), 'Kay is signed in');
  const go = async (p, h) => {
    await p.evaluate(h => {
      location.hash = h;
    }, h);
    await p.waitForTimeout(500);
  };
  const main = p => p.evaluate(() => document.querySelector('main').innerText);
  ok((await s.p.locator('a[href="#/doors"]').count()) > 0, 'the front desk home has a Door codes button');
  await go(s.p, '#/doors');
  let t = await main(s.p);
  ok(/Front door/.test(t) && !t.includes(CODE), 'the door shows, its code does not');
  ok(/New code since you last looked/.test(t), 'told that the code changed');
  ok(!/Who looked|Add another|Change$/m.test(t), 'no manager tools for staff');
  await shot(s.p, 'staff-phone');
  await s.p.getByRole('button', { name: 'Show the code for Front door' }).click();
  await s.p.waitForTimeout(300);
  t = await main(s.p);
  ok(t.includes(CODE) && /check mark/.test(t) && /Hides in/.test(t), 'Show code shows it, with the tip and a countdown');
  await shot(s.p, 'staff-code');
  await s.p.evaluate(() => SSApp.save(true));
  ok((await s.finds(CODE)).length === 0, 'the code is nowhere in what the phone keeps');
  ok(!d.saves.length || !JSON.stringify(d.docs).includes(CODE), 'nor in anything sent to a shared area');
  await go(s.p, '#/home');
  await go(s.p, '#/doors');
  ok(!(await main(s.p)).includes(CODE), 'leaving the page hides it');
  await s.p.getByRole('button', { name: 'Show the code for Front door' }).click();
  await s.p.waitForTimeout(200);
  await s.p.getByRole('button', { name: 'Hide it now' }).click();
  ok(!(await main(s.p)).includes(CODE), 'Hide it now hides it');
  // ---------- C. offline and older database ----------
  await go(s.p, '#/home');
  d.mode = 'net';
  await go(s.p, '#/doors/stuck-nobody');
  await s.p.waitForTimeout(1500);
  t = await main(s.p);
  ok(/No internet/.test(t), 'offline: says codes cannot open');
  ok(/Wait somewhere warm/.test(t) && (await s.p.locator('a[href="tel:7155550142"]').count()) > 0, 'offline: the steps and the number to call are there');
  d.mode = 'ok';
  d.old = ['door_list'];
  await go(s.p, '#/home');
  await go(s.p, '#/doors');
  ok(/aren't switched on/.test(await main(s.p)), 'an older database: plain words, no error code');
  ok(s.errs.length === 0, 'no page errors ' + s.errs.join(' | '));
  await s.b.close();

  // ---------- B. store tablet ----------
  d = db();
  d.tablet = true;
  d.pins = { 7391: 'p1' };
  d.rpc = rpcFor(d);
  s = await open(d);
  await s.start('owner@test.local', { 'shop-steady-kiosk': 'main' });
  await go(s.p, '#/doors');
  t = await main(s.p);
  ok(!/715-?555/.test(t), 'tablet, nobody tapped in: no phone numbers');
  await s.p.getByRole('button', { name: 'Show the code for Front door' }).click();
  ok(d.shows.length === 0, 'the tablet asks for a PIN before it asks the server');
  const names = await s.p.locator('#door-list select option').allTextContents();
  ok(names.includes('Kay') && !names.includes('Lee'), 'names to pick, without who left');
  ok(d.lists.at(-1).p_person === '', 'the tablet asks for the list as nobody, not as the login');
  await s.p.locator('#door-list select').selectOption('p1');
  const type = async pin => {
    for (const k of pin) await s.p.locator('.pinkeys').getByRole('button', { name: k, exact: true }).click();
    await s.p.locator('.pinkeys').getByRole('button', { name: 'Enter', exact: true }).click();
    await s.p.waitForTimeout(300);
  };
  await type('0002');
  t = await main(s.p);
  ok(/did not match/.test(t) && !t.includes(CODE), 'a wrong PIN shows no code');
  await s.p.getByRole('button', { name: 'Show the code for Front door' }).click();
  await s.p.locator('#door-list select').selectOption('p1');
  await shot(s.p, 'tablet-pin');
  await type('7391');
  ok((await main(s.p)).includes(CODE) && d.shows.at(-1).p_person === 'p1', 'the right PIN shows it, under that name');
  ok(!/Who looked|Add another|Fill in who/.test(await main(s.p)), 'no manager tools on the tablet');
  ok(s.errs.length === 0, 'no page errors on the tablet ' + s.errs.join(' | '));
  await s.b.close();

  // ---------- D. the owner, in the demo ----------
  s = await open({ roles: {}, docs: {} });
  const p = s.p;
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(s.APP + '?demo#/home');
  await p.waitForTimeout(500);
  await p.evaluate(async () => {
    for (let i = 0; i < 100 && !(SSApp.allLoaded && SSApp.allLoaded()); i++) await new Promise(r => setTimeout(r, 100));
    await SSShifts.ensure();
    SSApp.state().tier = 'owner';
    SSApp.save(true);
    SSApp.route();
  });
  await go(p, '#/doors');
  await p.getByRole('button', { name: /Back door/ }).click();
  await shot(p, 'owner-add');
  await p.getByLabel('Code', { exact: true }).fill('4455');
  await p.getByLabel('Tip for using it (optional)').fill('code is 4455');
  await p.getByRole('button', { name: 'Add it' }).click();
  ok(/goes only in the Code box/.test(await main(p)), 'a code typed in the tip is refused');
  await p.getByLabel('Tip for using it (optional)').fill('Turn the knob right');
  await p.getByRole('button', { name: 'Add it' }).click();
  await p.waitForTimeout(400);
  t = await main(p);
  ok(/Back door/.test(t) && !t.includes('4455'), 'the new door is on the list, its code is not on the page');
  await shot(p, 'owner-list');
  ok(!(await p.evaluate(() => JSON.stringify(SSApp.state()))).includes('4455'), 'the code is not in the app\'s own records');
  const who = await p.evaluate(() => SSShifts.teamNames()[0]);
  await p.locator('#door-calls').evaluate(e => (e.open = true));
  await p.getByLabel('Call first').fill('4821');
  await p.getByLabel('Call first').blur();
  ok((await p.getByLabel('Call first').inputValue()) === '', 'a code in "who to call" is refused');
  const steps = await p.evaluate(n => SSAccess.stepsFor(n).map(x => x.t).join('\n'), who);
  ok(/Change the code for Back door/.test(steps), 'when someone leaves, their checklist says to change this door');
  await go(p, '#/access');
  await p.getByLabel('Who is leaving').fill(who);
  await p.getByRole('button', { name: 'Make their checklist' }).click();
  await p.waitForTimeout(200);
  ok(/change it: /.test(await main(p)), 'Keys and access marks the door');
  await shot(p, 'owner-leaving');
  await go(p, '#/doors');
  await p.getByRole('button', { name: 'Change Back door' }).click();
  await p.getByLabel('Code', { exact: true }).fill('9182');
  await p.getByRole('button', { name: 'Save', exact: true }).click();
  await p.waitForTimeout(400);
  const after = await p.evaluate(() => {
    const st = SSApp.state(), x = st.handmoney[st.site].access, it = x.items.find(i => i.name === 'Back door');
    return { left: it.leftBy, done: x.leaving[0].done['c-' + it.id] };
  });
  ok(after.done === true && after.left.length === 0, 'typing the new code ticks that step');
  await p.evaluate(() => SSAccess.door({ id: 'secret', name: 'Owner vault', min: 'owner', people: ['x'] }, true));
  ok(!(await p.evaluate(() => JSON.stringify(SSApp.state().handmoney))).includes('Owner vault'), "an owner-only door stays off the managers' list");
  await p.getByRole('button', { name: 'Change Back door' }).click();
  await p.getByLabel('Who can see it?').selectOption('owner');
  ok(/only on their own login/.test(await main(p)), 'naming people on an owner-only door says how they get in');
  await shot(p, 'owner-only');
  await p.getByRole('button', { name: 'Cancel' }).click();
  await p.waitForTimeout(300);
  await p.locator('#door-looks summary').click();
  await p.waitForTimeout(200);
  ok(/changed the code for Back door/.test(await main(p)), 'Who looked lists the change');
  const wide = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  ok(wide, 'fits a phone without sideways scrolling');
  ok(s.errs.length === 0, 'no page errors for the owner ' + s.errs.join(' | '));
  await s.b.close();
  end();
})();
