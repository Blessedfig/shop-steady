// Sync engine: two devices (computer + store tablet), both signed in. Checks saves reach the database, survive reload,
// merge when both edit at once, retry after a failed save, survive offline + reload, and survive sign-out.
const { chromium } = require('playwright');
const B = require('./bridge.js');
const ROOT = process.env.ROOT || require('path').resolve(__dirname, '../..');
const res = []; const ok = m => { res.push('PASS ' + m); console.log('PASS ' + m); }, bad = m => { res.push('FAIL ' + m); console.log('FAIL ' + m); };
const server = async k => ((await B.q('select data from app_docs where key=$1', [k])).rows[0] || {}).data;
const has = (x, id) => JSON.stringify(x || null).includes('"' + id + '"');
(async () => {
  const br = await chromium.launch();
  const dev = async (email, w) => { const ctx = await B.newDevice(br, ROOT, {viewport:w || {width:1280, height:900}}); const p = await ctx.newPage(); p.on('dialog', d => d.accept());
    p.on('pageerror', e => console.log('PAGEERR', email, e.message)); await B.signIn(p, email); return {ctx, p}; };
  const A = await dev('owner@test.local'), T = await dev('owner@test.local', {width:1024, height:768});
  const add = (d, k, id, extra) => d.p.evaluate(([k, id, extra]) => { const S = SSApp.state(); if (k === 'receiving' && !Array.isArray(S[k])) S[k] = []; if (Array.isArray(S[k])){ S[k].push(Object.assign({id, site:'main', date:'2026-12-08', cat:'Supplies', amt:1, t:'rec ' + id}, extra || {})); return SSApp.save(); } S[k] = S[k] && typeof S[k] === 'object' && !Array.isArray(S[k]) ? S[k] : {}; S[k].tst = S[k].tst || []; S[k].tst.push(Object.assign({id, t:'rec ' + id, at:Date.now()}, extra || {})); SSApp.save(); }, [k, id, extra]);
  const idle = d => d.p.waitForFunction(() => !SSApp.sync.waiting() && !/Saving/.test((document.querySelector('.syncst')||{}).textContent), null, {timeout:15000}).catch(() => {});
  const local = (d, k) => d.p.evaluate(k => SSApp.state()[k], k);

  // 1. a save reaches the database, a reload keeps it, the other device gets it
  await add(A, 'notes', 'n-1'); await A.p.waitForTimeout(2500); await idle(A);
  if (has(await server('notes'), 'n-1')) ok('1a save reaches the database'); else bad('1a note not in the database');
  await A.p.reload(); await A.p.waitForFunction(() => window.SSApp && SSApp.myRole); await A.p.waitForTimeout(2000);
  if (has(await local(A, 'notes'), 'n-1')) ok('1b survives a reload'); else bad('1b lost after reload');
  await T.p.evaluate(() => SSApp.sync.pull()); if (has(await local(T, 'notes'), 'n-1')) ok('1c other device gets it'); else bad('1c tablet did not get it');

  // 2. both devices add at once (both saved before seeing the other's): nothing lost
  for (const k of ['notes','custmem','receiving','wants','knowhow','listorders','exp']){
    await A.ctx.setOffline(true); B.state.offline = true;
    await add(A, k, k + '-A'); await add(T, k, k + '-T');
    B.state.offline = false; await A.ctx.setOffline(false);
    await A.p.evaluate(() => SSApp.sync.push()); await T.p.evaluate(() => SSApp.sync.push()); await A.p.waitForTimeout(2500); await idle(A); await idle(T);
    await A.p.evaluate(() => SSApp.sync.pull().then(() => SSApp.sync.push())); await T.p.evaluate(() => SSApp.sync.pull());
    const s = await server(k);
    if (has(s, k + '-A') && has(s, k + '-T')) ok('2 ' + k + ': both devices\' new records kept'); else bad('2 ' + k + ': lost ' + (has(s, k + '-A') ? '' : 'computer\'s ') + (has(s, k + '-T') ? '' : 'tablet\'s') + ' record');
  }

  // 2b. records without an id (older entries) in a list both devices add to
  await A.ctx.setOffline(true); B.state.offline = true;
  await A.p.evaluate(() => { SSApp.state().exp.push({site:'main', date:'2026-12-08', cat:'Insurance', amt:5, note:'noid-A'}); SSApp.save(); });
  await T.p.evaluate(() => { SSApp.state().exp.push({site:'main', date:'2026-12-08', cat:'Insurance', amt:6, note:'noid-T'}); SSApp.save(); });
  B.state.offline = false; await A.ctx.setOffline(false);
  await A.p.evaluate(() => SSApp.sync.push()); await T.p.evaluate(() => SSApp.sync.push()); await A.p.waitForTimeout(2500); await idle(A); await idle(T);
  { const s = await server('exp'); if (has(s, 'noid-A') && has(s, 'noid-T')) ok('2b expenses without ids: both kept'); else bad('2b expenses without ids: one device\'s expense lost (' + (has(s,'noid-A')?'':'computer') + (has(s,'noid-T')?'':' tablet') + ')'); }

  // 3. same record, different fields, edited on both
  await A.p.evaluate(() => { const r = SSApp.state().notes.tst.find(x => x.id === 'n-1'); r.color = 'red'; SSApp.save(); });
  await T.p.evaluate(() => { const r = SSApp.state().notes.tst.find(x => x.id === 'n-1'); r.size = 'big'; SSApp.save(); });
  await A.p.waitForTimeout(3000); await idle(A); await idle(T); await A.p.evaluate(() => SSApp.sync.pull().then(() => SSApp.sync.push())); await A.p.waitForTimeout(1500);
  { const r = ((await server('notes')).tst || []).find(x => x.id === 'n-1') || {}; if (r.color === 'red' && r.size === 'big') ok('3 two edits to one record both kept'); else bad('3 one edit lost: ' + JSON.stringify(r)); }

  // 4. a save fails on a bad connection (browser still "online"), nobody touches the app again: does it get there?
  B.state.failSaves = 3; await add(A, 'notes', 'n-flaky');
  await A.p.waitForTimeout(3000);
  const st4 = await A.p.evaluate(() => (document.querySelector('.syncst')||{}).textContent);
  await A.p.waitForTimeout(65000);
  if (has(await server('notes'), 'n-flaky')) ok('4 failed save retried on its own'); else bad('4 failed save never retried (status shown: "' + st4 + '"; record only on this device until the next edit/tab switch)');
  B.state.failSaves = 0; await A.p.evaluate(() => SSApp.sync.push()); await A.p.waitForTimeout(1500);

  // 5. offline, add, reload while offline (tablet), back online: pushed
  B.state.offline = true; await add(T, 'notes', 'n-off'); await T.p.waitForTimeout(1500);
  await T.p.reload(); await T.p.waitForTimeout(3000);
  const kept5 = has(await T.p.evaluate(() => localStorage.getItem('shop-steady-v1')), 'n-off');
  const open5 = await T.p.evaluate(() => !document.getElementById('app').hidden && !!(SSApp.state().notes||{}).tst);
  if (open5) ok('5a reload with no connection: app opens with this device\'s copy'); else bad('5a reload with no connection: app shows the sign-in screen (locked out until wifi is back)');
  B.state.offline = false; await T.p.evaluate(() => window.dispatchEvent(new Event('online'))); await T.p.waitForTimeout(4000);
  if (open5 && has(await server('notes'), 'n-off')) ok('5b ...and sends it when the connection is back, no reload needed'); else if (open5) bad('5b offline entry not sent after the connection came back');
  await B.signIn(T.p, 'owner@test.local'); await T.p.waitForFunction(() => window.SSApp && SSApp.myRole, null, {timeout:20000}).catch(() => {}); await T.p.waitForTimeout(4000);


  // 6. sign out right after an edit (save not sent yet)
  await add(T, 'notes', 'n-signout'); await T.p.evaluate(() => document.getElementById('signOut').click()); await T.p.waitForTimeout(2500);
  const on6 = has(await server('notes'), 'n-signout'), dev6 = has(await T.p.evaluate(() => localStorage.getItem('shop-steady-v1')), 'n-signout');
  if (on6) ok('6 sign-out right after an edit: the edit reached the database'); else bad('6 sign-out right after an edit: not in the database (still on device: ' + dev6 + ')');

  // 7. sign out while offline with an unsent edit
  await B.signIn(T.p, 'owner@test.local'); B.state.offline = true; await add(T, 'notes', 'n-signout-off'); await T.p.waitForTimeout(1500);
  await T.p.evaluate(() => document.getElementById('signOut').click()); await T.p.waitForTimeout(2500); B.state.offline = false;
  const dev7 = has(await T.p.evaluate(() => localStorage.getItem('shop-steady-v1')), 'n-signout-off');
  await B.signIn(T.p, 'owner@test.local'); await T.p.waitForTimeout(3000);
  if (has(await server('notes'), 'n-signout-off')) ok('7 offline edit then sign-out: synced at next sign-in'); else bad('7 offline edit then sign-out: lost (left on device before sign-in: ' + dev7 + ')');

  // 8. shared tablet: someone signs out offline (keeps the unsent change), a different person signs in, then the first comes back
  B.state.offline = true; await add(T, 'notes', 'n-parked'); await T.p.waitForTimeout(800);
  await T.p.evaluate(() => document.getElementById('signOut').click()); await T.p.waitForTimeout(2500); B.state.offline = false;
  await B.signIn(T.p, 'mgr@test.local'); await T.p.waitForTimeout(2500);
  const mgrSees = has(await T.p.evaluate(() => localStorage.getItem('shop-steady-v1')), 'n-parked');
  await T.p.evaluate(() => document.getElementById('signOut').click()); await T.p.waitForTimeout(2000);
  await B.signIn(T.p, 'owner@test.local'); await T.p.waitForTimeout(4000);
  if (has(await server('notes'), 'n-parked')) ok('8 unsent change survives another person using the tablet, sent at the owner\'s next sign-in' + (mgrSees ? ' (but the manager\'s session held it)' : ''));
  else bad('8 unsent change lost when a different person signed in on the tablet');

  console.log('\n' + res.filter(x => x.startsWith('FAIL')).length + ' failed of ' + res.length);
  await br.close(); await B.pool.end();
})().catch(e => { console.error(e); process.exit(1); });
