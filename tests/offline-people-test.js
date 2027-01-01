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

  // a browser whose speech service never answers
  await p.addInitScript(() => { window.SpeechRecognition = window.webkitSpeechRecognition = class extends EventTarget { start() {} stop() {} abort() {}
    set onend(f) { this.addEventListener('end', f); } set onerror(f) { this.addEventListener('error', f); } set onresult(f) { this.addEventListener('result', f); } }; });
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
  ok(await until(() => ((server().offGone || {}).main || []).some(w => w.pid === 'max1' && w.no && w.no.by)), 'and it is kept, with who turned it down');

  // what an OK may not do. Each: what is in their hours, what was written down, the button or words, the hours after
  const at = h => new Date(Date.now() - h * 36e5).toISOString();
  const trial = async (punches, off) => {
    await p.evaluate(([punches, off]) => { const x = SSApp.state().shifts; x.punches.main = punches; x.offClock = { main: off }; SSApp.save(); }, [punches, off]);
    await go('#/timesheets');
    return p.evaluate(() => { const r = document.querySelector('.offclockrow'); const t = r.innerText, b = [...r.querySelectorAll('button')].find(b => b.textContent === 'OK it'); if (b) b.click(); return { t, ok: !!b, n: SSApp.state().shifts.punches.main, left: SSApp.state().shifts.offClock.main.length }; });
  };
  const sam = (id, kind, h, more) => Object.assign({ id, pid: 'sam1', n: 'Sam Reed', kind, at: at(h) }, more);
  let c = await trial([{ id: 'a', pid: 'sam1', who: 'Sam Reed', in: at(7), out: at(3) }], [sam('w1', 'in', 8), sam('w2', 'out', 2)]);
  ok(c.ok && c.n.length === 1 && c.left === 2, 'hours around a clock-in they have: not added on top');
  c = await trial([{ id: 'a', pid: 'sam1', who: 'Sam Reed', in: at(5), out: null }], [sam('w3', 'in', 5.1)]);
  ok(c.n.length === 1 && c.left === 1, 'a start just before an open clock-in: no second open one');
  c = await trial([{ id: 'a', pid: 'sam1', who: 'Sam Reed', in: at(8), out: at(5) }], [sam('w4', 'in', 4), sam('w5', 'out', 2)]);
  ok(c.n.length === 2 && !c.left && c.n.find(x => x.id === 'w-w4').out, 'hours of their own go in');
  ok(/Written down with no internet/.test(await p.evaluate(() => (document.querySelector('[data-pu="w-w4"]') || {}).innerText || '')), 'and say how they were recorded');
  c = await trial([], [sam('w6', 'in', 4, { n: 'Max Hill' })]);
  ok(!c.ok && /filed under Sam Reed/.test(c.t) && c.left === 1, 'a name that is not the person it is filed under: no OK, and it says so');
  c = await trial([], [sam('w7', 'in', 4, { pid: 'zz', n: 'Kay Poe' })]);
  ok(!c.ok && /not on the Team list/.test(c.t), 'someone not on the team: no OK');
  c = await trial([], [sam('w8', 'in', 4), sam('w9', 'in', 3, { at: 'garbage' }), { at: at(2) }]);
  ok(!/NaN|undefined/.test(c.t) && c.ok && c.n.length === 1 && c.n[0].id === 'w-w8', 'an entry that is not a real time is never shown or added');
  await p.evaluate(() => { SSApp.state().shifts.offClock = { main: [] }; SSApp.save(); });

  // the screens that can't work offline say so; online first, so there is something seen last
  await go('#/logins');
  ok(await until(async () => /o@test\.local/.test(await text())), 'Team logins online: the list');
  const say = {
    logins: /showing what this (?:phone|tablet|computer|device) last saw.*(?:\n.*)*o@test\.local/i,
    safety: /Needs the internet to look/,
    golive: /Checking your setup needs the internet/,
    connectai: /Connecting your own AI needs the internet/,
    website: /./,
    social: /./,
    socialhub: /./,
    phone: /The phone robot and its list needs the internet/,
    mailwatch: /Reading your mailboxes needs the internet/,
    meetings: /./,
    changes: /Logins and settings changes need the internet/,
    team: /Sam Reed/,
  };
  const wrong = /TypeError|Failed to fetch|Loading…|Checking…|undefined|Not on yet|aren't set up|isn't set up|not set up in the database|can't back up by itself|doesn't have AI connections|Nobody has called|Not answering/;
  await off(true);
  for (const [v, n] of [['phone', 'Phone orders'], ['meetings', 'Meeting notes']]) {
    await go('#/' + v);
    await tap('Turn on ' + n);
  }
  for (const bad of [false, true]) {
    await off(true, bad);
    for (const v of process.env.VIEWS ? process.env.VIEWS.split(',') : Object.keys(say)) {
      await go('#/' + v);
      if (v === 'golive') await tap('Check again'); // it keeps the last answer for ten minutes
      await until(async () => !wrong.test(await text()) && say[v].test(await text()), 14000);
      const s = await text(), hit = s.match(new RegExp('.{0,40}(?:' + wrong.source + ').{0,40}'));
      ok(!hit && say[v].test(s), '#/' + v + (bad ? ' bad wifi' : ' offline') + ': says it could not look ' + (hit ? hit[0] : say[v].test(s) ? '' : s.slice(0, 500)));
    }
    // a login is never kept to send later, and what was typed stays
    await go('#/logins');
    await p.fill('main form [name=email]', 'new@test.local');
    await p.waitForTimeout(1100);
    await p.click('main form button[type=submit]');
    ok(await until(() => p.evaluate(() => /the login was not added/.test(document.body.innerText) && document.querySelector('main form [name=email]').value === 'new@test.local')), 'Add a login' + (bad ? ', bad wifi' : ' offline') + ': not added, still typed');
  }
  await off(false);
  ok(!db.roles['new@test.local'], 'and nothing was sent later');

  // Accept on an AI suggestion: nothing goes in until the server has the yes, so a second tap can't make two
  let answered = 0, asked = 0;
  db.rpc = Object.assign(db.rpc || {}, {
    ai_connect_get: () => ({ on: true, cap: 'owner', suggest: true }),
    ai_drafts_list: () => (answered ? [] : [{ id: 'd1', kind: 'note', site: 'main', note_text: 'Wants a red lamp', by_name: 'Sam' }]),
    ai_draft_decide: () => { asked++; return answered ? { refuse: 'already-accepted' } : ++answered; }, // one yes only, like the real one
  });
  const notes = () => p.evaluate(() => ((SSApp.state().wants || {}).list || []).filter(x => x.text === 'Wants a red lamp').length);
  await go('#/connectai');
  ok(await until(async () => /Wants a red lamp/.test(await text())), 'a suggestion waits');
  await off(true, true);
  await tap('Accept');
  await p.waitForTimeout(600);
  ok((await notes()) === 0, 'bad wifi: Accept puts nothing in');
  // the connection drops while the list is being read
  await off(false);
  await t.ctx.route(/rpc\/ai_drafts_list/, r => r.abort());
  await go('#/connectai');
  ok(await until(async () => /Can't reach the server, so what's waiting/.test(await text())) && !/run the database update/.test(await text()), 'the list got no answer: it says so, with Try again');
  await t.ctx.unroute(/rpc\/ai_drafts_list/);
  await off(false);
  // a redraw while the server was out of reach leaves the "needs the internet" card: its Try again brings the list back
  await until(async () => answered || ((await tap('Accept')) || (await tap('Try again')), await p.waitForTimeout(400), answered));
  await p.waitForTimeout(600);
  ok((await until(async () => (await notes()) === 1)) && answered === 1, 'Accept again: it goes in once (' + answered + ' yes, asked ' + asked + ' times, ' + (await notes()) + ' notes)');

  // Talk: a browser that never answers lets go by itself
  await off(true);
  await go('#/facts');
  await p.evaluate(() => { const b = SSApp.talkButton(Object.assign(document.createElement('input'), { id: 'tk' })); b.id = 'tkb'; document.querySelector('main').append(b); b.click(); });
  ok(/Listening/.test(await p.textContent('#tkb')), 'Talk starts');
  ok(await until(() => p.evaluate(() => !/Listening/.test(document.getElementById('tkb').textContent) && /Talking needs the internet here/.test(document.body.innerText)), 9000), 'no internet: it stops and says to type');
  await off(false);
  ok(!t.errs.length, 'no page errors ' + t.errs.join(' | '));
  await t.b.close();
  end();
})();
