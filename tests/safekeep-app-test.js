// Run: node tests/safekeep-app-test.js [screenshot folder]. Signed-in check (against a stand-in for Supabase, no network) of
// this device's copy and the owner's safekeeping screens (safety.js, sync.js, shell.js):
//   - Sign out wipes the device's copy (shared areas, sync versions, IndexedDB), after sending what was waiting.
//   - A different person signing in on the same device starts from a wiped copy, never the last person's records.
//   - Sign-in safety shows the owner Backups (warns when none ran), Undo a wipe (puts an area back), Recent changes.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || require('os').tmpdir();
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const REF = 'rtgpxuiwcdfdpnepfnoy', SUPA = 'https://' + REF + '.supabase.co';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (email, sub) => b64({alg:'HS256', typ:'JWT'}) + '.' + b64({sub, email, role:'authenticated', aal:'aal1', exp:Math.floor(Date.now() / 1000) + 3600, aud:'authenticated'}) + '.sig';
const session = (email, sub) => ({access_token:jwt(email, sub), token_type:'bearer', expires_in:3600, expires_at:Math.floor(Date.now() / 1000) + 3600, refresh_token:'r-' + sub,
  user:{id:sub, email, aud:'authenticated', role:'authenticated', app_metadata:{}, user_metadata:{}, factors:[]}});
(async () => {
  const b = await chromium.launch();
  const errs = [], ok = m => console.log('PASS ' + m), bad = m => { console.log('FAIL ' + m); errs.push(m); };
  const ctx = await b.newContext({viewport:{width:390, height:900}, deviceScaleFactor:1, serviceWorkers:'block'});
  await ctx.route('https://shop.test/**', r => { let u = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''); if (u.endsWith('/')) u += 'index.html';
    const f = path.join(ROOT, u); if (!fs.existsSync(f)) return r.fulfill({status:404, body:''}); r.fulfill({status:200, body:fs.readFileSync(f), headers:{'content-type':types[path.extname(f)] || 'application/octet-stream'}}); });
  // the stand-in database
  let who = 'a@test.local', restored = null, saves = 0;
  const docs = () => who === 'a@test.local' ? [{key:'notes', data:{list:[{id:'n1', t:'OWNER A SECRET NOTE'}]}, version:4}] : [{key:'notes', data:{list:[{id:'n2', t:'B note'}]}, version:9}];
  const RPC = {
    is_desk_member:() => true, my_role:() => 'owner', my_name:() => 'Test', mfa_status:() => ({required:false, done:true, listed_role:'owner'}), my_pay:() => null,
    private_doc:() => true, owner_doc:() => true, read_docs:() => docs(), save_doc:() => (++saves, 10 + saves),
    security_status:() => ({history:true, guard:true, no_rls:[], members:{owner:1}}),
    safekeep_status:() => ({audit:true, no_delete:true, no_truncate:true, last_backup:null, last_failed:null}),
    doc_history_keys:() => [{key:'shifts', copies:3, newest:new Date().toISOString()}],
    doc_copies:() => [{id:77, version:5, saved_at:'2026-12-05T15:00:00Z', saved_by:'mgr@test.local', replaced_at:'2026-12-05T16:00:00Z', replaced_by:'mgr@test.local', size:9000, pinned:true}],
    restore_doc:a => (restored = a.p_id, 12),
    audit_recent:() => [{at:new Date().toISOString(), actor:'mgr@test.local', role:'manager', tbl:'app_docs', op:'update', ref:'shifts', fields:null, size_before:9000, size_after:300, note:'big removal'},
                        {at:new Date().toISOString(), actor:'a@test.local', role:'owner', tbl:'desk_members', op:'update', ref:'sam@test.local', fields:['role'], note:'staff -> manager'}]};
  await ctx.route(SUPA + '/**', async r => {
    const u = new URL(r.request().url()), m = u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/);
    const j = (x, s = 200) => r.fulfill({status:s, contentType:'application/json', body:JSON.stringify(x)});
    if (m){ const f = RPC[m[1]]; let a = {}; try { a = JSON.parse(r.request().postData() || '{}'); } catch(e){} return j(f ? f(a) : null); }
    if (u.pathname.startsWith('/rest/v1/') || u.pathname.startsWith('/storage/v1/')) return j([]);
    if (u.pathname === '/auth/v1/user') return j(session(who, who[0]).user);
    if (u.pathname === '/auth/v1/logout') return r.fulfill({status:204, body:''});
    if (u.pathname.startsWith('/auth/v1/factors')) return j([]);
    return j({});
  });
  await ctx.route(/^https:\/\/(?!shop\.test|rtgpxuiwcdfdpnepfnoy)/, r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => bad('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1,4).join(' | ')));
  p.on('dialog', d => d.accept());
  const signIn = async (email, sub, extra) => {
    who = email;
    await p.goto('https://shop.test/shop-steady/app/');
    await p.evaluate(([k, s, extra]) => { localStorage.setItem(k, JSON.stringify(s)); for (const [a, v] of Object.entries(extra || {})) localStorage.setItem(a, v); }, ['sb-' + REF + '-auth-token', session(email, sub), extra]);
    await p.reload();
    // a page-side loop, not waitForFunction: CI's Playwright polls with a string, which the app's CSP refuses
    await p.evaluate(() => new Promise(res => { const t0 = Date.now(), tick = () => (window.SSApp && SSApp.myRole === 'owner' && !document.getElementById('app').hidden) || Date.now() - t0 > 15000 ? res() : setTimeout(tick, 100); tick(); })).catch(() => {});
    await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelectorAll('.sspw-back').forEach(x => x.remove())); // the 'choose a password' offer
  };
  const local = () => p.evaluate(() => ({S:localStorage.getItem('shop-steady-v1') || '', sync:localStorage.getItem('shop-steady-sync') || '', who:localStorage.getItem('shop-steady-who')}));
  const idbKeys = () => p.evaluate(() => new Promise(ok => { const r = indexedDB.open('shop-steady-sync', 1); r.onupgradeneeded = () => r.result.createObjectStore('b');
    r.onsuccess = () => { const db = r.result; const q = db.transaction('b').objectStore('b').getAllKeys(); q.onsuccess = () => { ok(q.result); db.close(); }; q.onerror = () => { ok([]); db.close(); }; }; r.onerror = () => ok([]); }));

  // 1. Owner A signs in: the device gets A's copy
  await signIn('a@test.local', '00000000-0000-0000-0000-00000000000a');
  let L = await local();
  if (!L.S.includes('OWNER A SECRET NOTE')) bad('signed-in device did not load the shared copy'); else ok('signed in: device holds the shared copy');
  if (!L.who) bad('device does not remember whose copy it holds'); else ok('device remembers whose copy it holds (a fingerprint, not the email)');
  if (L.who && L.who.includes('@')) bad('device keeps the email address');

  // 2. Owner screens on Sign-in safety
  await p.evaluate(() => { location.hash = '#/safety'; }); await p.waitForTimeout(900);
  let t = await p.evaluate(() => document.querySelector('main').textContent);
  // wave 7 (zv314 #7): the "big removal" note now reads in plain words for the owner: "a lot was taken out of <area>"
  for (const w of ['Backups', 'No backup has run yet', 'Open GitHub secrets', 'Undo a wipe', 'Recent changes', 'a lot was taken out of', 'staff -> manager', 'This device\'s copy']) if (!t.includes(w)) bad('Sign-in safety missing "' + w + '"');
  ok('Sign-in safety shows Backups (warning), Undo a wipe, Recent changes, This device\'s copy');
  await p.selectOption('select[aria-label="Area to look at"]', 'shifts'); await p.waitForTimeout(500);
  t = await p.evaluate(() => document.querySelector('main').textContent);
  if (!/before a big removal/.test(t)) bad('undo list does not mark the big-removal copy');
  await p.click('text=Put this back'); await p.waitForTimeout(500);
  if (restored !== 77) bad('Put this back did not restore copy 77 (got ' + restored + ')'); else ok('Undo a wipe puts the chosen copy back');
  await p.screenshot({path:path.join(OUT, 'safekeep-1-safety-phone.png'), fullPage:true});

  // 3. Sign out wipes the device's copy
  if (!(await idbKeys()).length) bad('IndexedDB held nothing before sign-out (test setup)');
  await p.evaluate(() => document.getElementById('signOut').click()); await p.waitForTimeout(1200);
  L = await local();
  if (L.S.includes('OWNER A SECRET NOTE')) bad('sign-out left the store\'s records on the device'); else ok('sign-out wiped the shared areas from the device');
  if (L.who) bad('sign-out left whose copy it was'); 
  if (L.sync && L.sync !== '{}') bad('sign-out left sync versions: ' + L.sync);
  const keys = await idbKeys(); if (keys.length) bad('sign-out left IndexedDB copies: ' + keys.join(',')); else ok('sign-out wiped the IndexedDB copies');

  // 4. A different person on a device that still holds A's copy (e.g. after a timeout): wiped before loading B's
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('shop-steady-v1') || '{}'); s.notes = {list:[{id:'n1', t:'OWNER A SECRET NOTE'}]}; localStorage.setItem('shop-steady-v1', JSON.stringify(s)); });
  const A_WHO = 'u' + (() => { let x = 5381; for (const c of 'a@test.local') x = ((x * 33) ^ c.charCodeAt(0)) >>> 0; return x.toString(36); })();
  await signIn('b@test.local', '00000000-0000-0000-0000-00000000000b', {'shop-steady-who':A_WHO, 'shop-steady-sync':JSON.stringify({notes:4})});
  L = await local();
  if (L.S.includes('OWNER A SECRET NOTE')) bad('a new person signing in got the last person\'s records'); else ok('a different login starts from a wiped copy');
  if (!L.S.includes('B note')) bad('the new login did not load its own copy'); else ok('the new login loads its own copy');
  await b.close();
  if (errs.length){ console.log('\n' + errs.length + ' problem(s)'); process.exit(1); }
  console.log('\nSafekeep app check passed.');
})().catch(e => { console.error(e); process.exit(1); });
