// A clock time that comes in late (Dec 24 2026): a tablet that was offline since yesterday sends an old shift together with a
// good clock-in and a checklist tick. The database takes only the old shift out and puts it on the "waiting for an OK" list
// (supabase/secure.sql clock_keep, checked in tests/sql/locks-test.sql; stood in for here). Checked: the good ones stay on the
// device, the message is true (nobody's clock is blamed), and a manager can OK it, but not their own.
// Run: node tests/late-clock-test.js
const T = require('./helpers-signedin.js');
const iso = h => new Date(Date.now() - h * 36e5).toISOString();
const TEAM = {main:[{id:'o1', n:'Olive', tier:'owner'}, {id:'m1', n:'Max', tier:'manager'}, {id:'k1', n:'Kayla', tier:'staff'}, {id:'z1', n:'Zoe', tier:'staff'}]};
const shifts = () => ({v:1, team:JSON.parse(JSON.stringify(TEAM)), sched:{main:[]}, punches:{main:[]}, checks:{}, reports:[], opts:{}});
const isOld = p => !!p.out && Date.now() - Date.parse(p.in) > 16 * 36e5, ahead = p => !p.out && Date.parse(p.in) > Date.now() + 3e5;
const guard = db => (a, me) => { const d = db.docs[a.p_key], v = d ? d.version : 0; if (d && v !== (a.p_base || 0)) return -v; const x = a.p_data;
  if (a.p_key === 'shifts' && db.roles[me.email] === 'staff'){ const l = (x.punches || {}).main || [], had = ((d.data.punches || {}).main || []).map(p => p.id); x.pendOK = JSON.parse(JSON.stringify(d.data.pendOK || {})); const w = x.pendOK.main = x.pendOK.main || [];
    l.filter(p => isOld(p) && !had.includes(p.id) && !w.some(o => o.pu === p.id)).forEach(p => w.push({id:'ask-' + p.id, kind:'add', pu:p.id, pid:p.pid, who:p.who, in:p.in, out:p.out, why:'Sent late, from a device that was offline.', by:'Front desk', at:iso(0), late:true}));
    x.punches = {main:l.filter(p => had.includes(p.id) || !(isOld(p) || ahead(p)))}; }
  db.docs[a.p_key] = {data:x, version:v + 1}; return v + 1; };
(async () => {
  const db = {roles:{'desk@test.local':'staff', 'mgr@test.local':'manager'}, docs:{shifts:{data:shifts(), version:1}}}; db.rpc = {save_doc:guard(db)};
  let t = await T.open(db); await t.start('desk@test.local');
  await t.p.evaluate(() => { window.said = []; new MutationObserver(() => document.querySelectorAll('.toast,[role=status]').forEach(n => { if (n.textContent) window.said.push(n.textContent); })).observe(document, {subtree:true, childList:true, characterData:true}); });
  const put = (l, tick) => t.p.evaluate(async ([l, tick]) => { const x = SSApp.state().shifts; x.punches.main.push(...l); if (tick) x.checks.x = {a:1}; SSApp.save(); await SSApp.sync.flush(); }, [l, tick]);
  await put([{id:'late', pid:'k1', who:'Kayla', in:iso(26), out:iso(18), brk:0}, {id:'good', pid:'z1', who:'Zoe', in:iso(2), out:null, brk:0}], true); await t.p.waitForTimeout(1500);
  const here = () => t.p.evaluate(() => { const x = SSApp.state().shifts; return {p:x.punches.main.map(p => p.id).join(), w:((x.pendOK || {}).main || []).map(o => o.pu).join(), c:!!x.checks.x, said:window.said.join(' | '), waiting:SSApp.sync.waiting()}; });
  let r = await here();
  T.ok(r.p === 'good' && r.c && !r.waiting, 'the good clock-in and the tick stay, the late shift is not counted: ' + r.p);
  T.ok(r.w === 'late' && /waits for the owner or a manager/.test(r.said) && !/clock looks wrong/.test(r.said), 'it says the late one waits for an OK, and does not blame the clock');
  T.ok(db.docs.shifts.data.punches.main.length === 1 && db.docs.shifts.data.checks.x, 'the shared copy has the good ones');
  await t.p.evaluate(() => { window.said = []; }); await put([{id:'ahead', pid:'k1', who:'Kayla', in:iso(-3), out:null, brk:0}]); await t.p.waitForTimeout(1500); r = await here();
  T.ok(r.p === 'good' && /clock looks wrong/.test(r.said), 'a device whose clock is ahead is still told so');
  T.ok(!t.errs.length, 'no page errors ' + t.errs.join(' | ')); await t.b.close();

  // the manager
  db.docs.shifts.data.pendOK.main.push({id:'ask-own', kind:'add', pu:'own', pid:'m1', who:'Max', in:iso(40), out:iso(32), why:'Sent late, from a device that was offline.', by:'Front desk', at:iso(1), late:true}); db.docs.shifts.version++;
  db.docs.pay = {data:{people:{m1:{rate:20, email:'mgr@test.local'}}}, version:1}; db.rpc.my_pay = () => ({id:'m1', rate:20});
  t = await T.open(db); await t.start('mgr@test.local');
  await t.p.evaluate(() => { location.hash = '#/asked'; }); await t.p.waitForTimeout(1500);
  const rows = t.p.locator('main .okasks .okrow');
  T.ok(await rows.count() === 1 && /Kayla/.test(await rows.first().innerText()) && /Late clock-in/.test(await rows.first().innerText()), 'a manager sees Kayla\'s late time to OK, not their own');
  await rows.first().locator('button', {hasText:'OK it'}).click(); await t.p.evaluate(() => SSApp.sync.flush()); await t.p.waitForTimeout(1500);
  const x = db.docs.shifts.data, p = x.punches.main.find(y => y.id === 'late');
  T.ok(p && p.pid === 'k1' && p.added && x.pendOK.main.find(o => o.pu === 'late').done === 'ok', 'OK it: the shift counts, under its own id, marked as added');
  T.ok(!x.pendOK.main.find(o => o.pu === 'own').done, 'the manager\'s own late time still waits for the owner');
  T.ok(!t.errs.length, 'no page errors ' + t.errs.join(' | ')); await t.b.close(); T.end();
})().catch(e => { console.error(e); process.exit(1); });
