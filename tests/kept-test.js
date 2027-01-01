// Run: node tests/kept-test.js
// What a login can't save is never shown as saved (made-up store).
//   A. a shift lead's receipt reaches a manager: it goes to the shared tax area, a manager's device brings it in to check
//   B. the store tablet with its own Front desk login, a manager tapped in: no schedule, count review or drawer settings
//      controls, and a line that says to use their own phone; the week itself still shows
//   C. when the database keeps something as it was (save_doc_kept), the screen shows what is there and says so
//   E. the merge: a decision beats the same record still waiting; fields in another order are not a change
//   D. a manager's own paid time off reads as waiting for the owner from the start
const { open, ok, end } = require('./helpers-signedin.js');
const pad = n => String(n).padStart(2, '0'), iso = d => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-'), day = iso(new Date());
const team = [{ id: 'o1', n: 'Olive Hart', tier: 'owner' }, { id: 'm1', n: 'Mo Reed', tier: 'manager' }, { id: 'l1', n: 'Lee Park', tier: 'staff' }];
const docs = () => ({
  setup: { version: 1, data: { main: { name: 'Fig', quick: { done: true }, type: 'retail' } } },
  tax: { version: 1, data: { trips: [], writeoffs: [], notes: [], places: [], office: { sqft: 0 } } },
  exp: { version: 1, data: [] },
  shifts: { version: 1, data: { v: 1, team: { main: team }, punches: { main: [] }, sched: { main: [{ id: 'sh1', who: 'Lee Park', date: day, start: '10:00', end: '14:00' }] }, closed: { main: {} }, away: { main: [] }, opts: { main: {} } } },
  till: { version: 1, data: { trained: {}, sites: { main: { float: 150, cap: 300, allow: 5, sessions: [{ id: 't1', who: 'Lee Park', closedBy: 'Lee Park', openAt: day + 'T10:00:00.000Z', closeAt: day + 'T11:00:00.000Z', inTotal: 150, outTotal: 130, expected: 150, diff: -20, toSafe: 0, left: 130, events: [] }] } } } },
});
(async () => {
  const db = { roles: { 'olive@t.local': 'owner', 'mo@t.local': 'manager', 'lena@t.local': 'lead', 'tablet@t.local': 'staff' }, docs: docs() };
  const x = await open(db), { p } = x;
  const go = async h => {
    await p.evaluate(h => { location.hash = '#/x'; location.hash = h; }, h);
    await p.waitForTimeout(900);
    return (await p.locator('main').innerText()).replace(/\s+/g, ' ');
  };
  const sent = async () => { await p.evaluate(() => SSApp.sync.push()); await x.wait('saved'); await p.waitForTimeout(500); };

  const as = async (who, extra) => { // this device last showed another level: back to the login's own
    await x.start(who, extra);
    await x.wait('saved');
    await p.evaluate(() => { const S = SSApp.state(); if (!SSApp.sharedTablet()) S.tier = SSApp.loginRole; SSApp.save(true); });
  };

  // A
  await as('lena@t.local');
  await go('#/taxlog');
  await p.fill('main input[name=payee]', 'Corner Hardware');
  await p.fill('main input[name=amt]', '12.50');
  await p.locator('main button', { hasText: 'Save receipt' }).click();
  await p.waitForTimeout(400);
  ok(/A manager will check it/.test(await p.innerText('#toasttray')), 'A. a shift lead saves a receipt');
  await sent();
  ok(/Corner Hardware/.test(JSON.stringify(db.docs.tax.data)), 'A. it is on the server, not only on this device');
  await as('mo@t.local');
  ok(/1 receipt or note for the books/.test(JSON.stringify(await p.evaluate(() => SSAreas.needs.flatMap(f => f() || []).map(n => n.t)))), 'A. Today tells a manager');
  ok(/Corner Hardware/.test(await go('#/taxlog')), 'A. it waits for their OK');
  await sent();
  const e = db.docs.exp.data;
  ok(e.length === 1 && e[0].status === 'pending' && !(db.docs.tax.data.exp || []).length, 'A. kept once, with the expenses, not counted yet: ' + JSON.stringify(e.map(z => z.status)));
  await p.locator('main button', { hasText: 'Approve' }).click();
  await sent();
  ok(db.docs.exp.data[0].status === 'ok', 'A. and a manager approves it');
  // logged before this fix, still only on the lead's device
  await as('lena@t.local');
  await p.evaluate(() => { SSApp.state().exp.push({ id: 'old1', site: 'main', date: '2026-12-01', cat: 'Supplies', amt: 3, payee: 'Stuck Receipt', status: 'pending', by: 'Lena' }); SSApp.save(true); });
  await p.reload();
  await x.wait('in');
  await sent();
  ok(/Stuck Receipt/.test(JSON.stringify(db.docs.tax.data)), 'A. one that was stuck on a device goes too');

  // B
  await as('tablet@t.local', { 'shop-steady-shared': '1' });
  const tap = () => p.evaluate(() => { SSApp.state().kioskWho = { id: 'm1', n: 'Mo Reed', at: Date.now(), lvl: 'manager' }; SSApp.save(true); });
  await tap();
  let t = await go('#/schedule');
  ok(/Lee Park/.test(t) && /Change the schedule on your own phone, signed in as you/.test(t), 'B. the week shows, and where to change it');
  ok(!(await p.locator('.closetoggle, .addonday, main button[aria-label^="Remove"], main button[aria-label^="Take"], .shifttime').count()), 'B. and no button that could not save');
  await tap();
  t = await go('#/till');
  ok(/Review counts and change the drawer settings on your own phone/.test(t) && !/Starting float/.test(await p.locator('main').textContent()), 'B. Cash drawer: no settings, and where they are');
  await tap();
  t = await go('#/schedule/cover');
  ok(!(await p.locator('.sickpick').count()) && /on your own phone, signed in as you/.test(t), 'B. nor marking someone out');
  await p.evaluate(() => { localStorage.removeItem('shop-steady-shared'); });
  await as('mo@t.local');
  await go('#/schedule');
  ok((await p.locator('.closetoggle').count()) > 0 && !(await p.locator('.ownphone').count()), 'B. on their own login a manager changes it as before');

  // D
  await p.evaluate(() => { SSApp.myPay = { id: 'm1' }; });
  await go('#/timesheets');
  await p.locator('.awayform').evaluate(f => { f.closest('details').open = true; });
  await p.locator('.awayform select').first().selectOption({ label: 'Mo Reed' });
  await p.fill('.awayform input[name=hours]', '8');
  await p.locator('.awayform button[type=submit]').click();
  await p.waitForTimeout(500);
  const r = await p.evaluate(() => SSApp.state().shifts.away.main[0]);
  ok(r && r.hoursAsk === 8 && r.hours === undefined && /waiting for the owner/.test(await p.innerText('.awaycard')), 'D. saved as an ask, and it says so: ' + JSON.stringify(r));

  // C: a database that keeps the schedule as it was
  let asks = 0;
  db.rpc.save_doc_kept = a => {
    if (a.p_key === 'shifts') asks++;
    const d = db.docs[a.p_key], v = d ? d.version : 0;
    if (d && v !== (a.p_base || 0)) return { v: -v };
    const data = JSON.parse(JSON.stringify(a.p_data));
    if (a.p_key === 'shifts') data.sched = d.data.sched;
    db.docs[a.p_key] = { data, version: v + 1 };
    return JSON.stringify(data) === JSON.stringify(a.p_data) ? { v: v + 1 } : { v: v + 1, kept: true, data };
  };
  await as('tablet@t.local');
  await p.evaluate(() => { window.__said = ''; new MutationObserver(L => L.forEach(m => m.addedNodes.forEach(n => (window.__said += n.textContent + ' | ')))).observe(document.body, { childList: true, subtree: true }); const s = SSApp.state().shifts; s.sched.main = []; s.lists = { main: { open: ['Lights on'], close: [] } }; SSApp.save(); });
  for (let i = 0; i < 80 && !(await p.evaluate(() => SSApp.state().shifts.sched.main.length)); i++) await p.waitForTimeout(100);
  const s = await p.evaluate(() => { const s = SSApp.state().shifts; return [s.sched.main.length, s.lists.main.open[0]]; });
  ok(JSON.stringify(s) === '[1,"Lights on"]', 'C. the shift is back on the screen, the rest is kept: ' + JSON.stringify(s));
  ok(/Not changed: the schedule\. It takes a manager/.test(await p.evaluate(() => window.__said)) && /Lights on/.test(JSON.stringify(db.docs.shifts.data)), 'C. and it says so');
  const again = () => p.evaluate(() => { window.__said = ''; SSApp.state().shifts.sched.main = []; SSApp.save(); });
  await again();
  for (let i = 0; i < 50 && !(await p.evaluate(() => SSApp.state().shifts.sched.main.length)); i++) await p.waitForTimeout(100);
  ok(await p.evaluate(() => SSApp.state().shifts.sched.main.length === 1 && /Not changed: the schedule/.test(window.__said)), 'C. the same the second time');
  await p.evaluate(() => { window.__said = ''; });
  // a screen that puts its own starting values in each time it is drawn
  db.docs.handbook = { version: 1, data: { main: { know: [] } } };
  const real = db.rpc.save_doc_kept;
  let hb = 0;
  db.rpc.save_doc_kept = a => {
    if (a.p_key !== 'handbook') return real(a);
    hb++;
    const v = db.docs.handbook.version;
    if (v !== a.p_base) return { v: -v };
    db.docs.handbook.version++;
    return { v: v + 1, kept: true, data: db.docs.handbook.data };
  };
  await p.evaluate(() => {
    const put = () => { const s = SSApp.state(); s.handbook = s.handbook || {}; s.handbook.main = Object.assign({ know: [] }, s.handbook.main, { away: { lim: { refund: 25 } } }); };
    put(); setInterval(put, 100); SSApp.save();
  });
  await p.waitForTimeout(2500);
  for (let i = 0; i < 3; i++) { await p.evaluate(() => SSApp.sync.push()); await p.waitForTimeout(400); }
  ok(hb > 0 && hb < 3 && !/Not changed/.test(await p.evaluate(() => window.__said)), 'C. starting values a screen fills in are not sent over and over, and nothing is said: ' + hb);
  db.rpc.read_new_docs = a => Object.keys(a.p_have).filter(k => db.docs[k] && k !== 'handbook').map(k => ({ key: k, data: db.docs[k].version === a.p_have[k] ? null : db.docs[k].data, version: String(db.docs[k].version) }));
  await p.evaluate(() => SSApp.sync.pull());
  ok(await p.evaluate(() => SSApp.state().shifts && SSApp.state().shifts.sched.main.length === 1), 'C. the next check changes nothing, also when a version comes as text');
  const n = asks;
  await p.waitForTimeout(1800);
  ok(asks === n, 'C. it does not keep sending the same thing');
  const m = await p.evaluate(() => {
    const M = SSApp.sync.merge, wait = { id: 'r1', amt: 5, status: 'pending' }, no = { id: 'r1', amt: 5, status: 'no', okBy: 'Mo Reed' };
    return [M([], [wait], [no]), M([], [no], [wait]), M([{ id: 'a', x: 1, y: { p: 1, q: 2 } }], [], [{ y: { q: 2, p: 1 }, x: 1, id: 'a' }]), M([{ x: 1, y: 2 }], [{ x: 1, y: 2 }, { x: 3, y: 4 }], [{ y: 2, x: 1 }, { y: 4, x: 3 }]).length];
  });
  ok(m[0][0].status === 'no' && m[1][0].status === 'no', 'E. a decision on a receipt beats the same one still waiting, whichever device has it');
  ok(m[2].length === 0 && m[3] === 2, 'E. a removed record stays removed, and nothing doubles, when the fields come back in another order: ' + JSON.stringify(m.slice(2)));
  ok(!x.errs.length, 'no page errors' + (x.errs.length ? ': ' + x.errs.join(' | ') : ''));
  await x.b.close();
  end();
})().catch(e => { console.error(e); process.exit(1); });
