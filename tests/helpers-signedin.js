// A signed-in app against a stand-in for Supabase (the real supabase-js, no network), shared by the tests of what a
// device keeps and what the store tablet opens. Not a test itself: tools/run-tests.mjs only runs *-test.js.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const HOME = fs.readFileSync(path.join(ROOT, 'app/config.js'), 'utf8').match(/https:\/\/([a-z0-9]{20})/)[1];
const APP = 'https://shop.test/shop-steady/app/';
const RANK = {staff:1, lead:2, manager:3, owner:4};
const PRIV = ['writeoffs','trips','pay','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready'], OWN = ['payroll','duties','household','bizplan','building','loanready'];
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const nowS = () => Math.floor(Date.now() / 1000);
const session = (email, secs) => { const exp = nowS() + (secs == null ? 3600 : secs), sub = '00000000-0000-0000-0000-' + Buffer.from(email).toString('hex').padEnd(12, '0').slice(0, 12);
  return {access_token:b64({alg:'HS256', typ:'JWT'}) + '.' + b64({sub, email, role:'authenticated', aal:'aal1', exp, aud:'authenticated'}) + '.sig', token_type:'bearer', expires_in:3600, expires_at:exp, refresh_token:'r-' + email,
    user:{id:sub, email, aud:'authenticated', role:'authenticated', app_metadata:{}, user_metadata:{}, factors:[]}}; };

// Nothing these browsers ask for leaves this machine. Routes alone are not enough: while a browser closes, Playwright has
// already let go of them, and a last save went to the real project (Jan 1 2027). A dead proxy stops that too.
const NOWHERE = {proxy:{server:'http://127.0.0.1:9', bypass:'localhost,127.0.0.1'}};
// db: {roles:{email:level}, docs:{key:{data, version}}, pins:{pin:personId}, who:[ids], old:[missing functions], mode:'ok'|'net'|'500'|'revoked', saves:[], calls:[], rpc:{name:fn}, fn:{edgeFunction:fn}}
async function open(db, o){
  o = o || {}; const b = await chromium.launch(NOWHERE), errs = [];
  Object.assign(db, {mode:db.mode || 'ok', saves:[], calls:[], deletes:[], rpc:db.rpc || {}, old:db.old || []});
  const ctx = await b.newContext({viewport:{width:900, height:1000}, serviceWorkers:'block'});
  await ctx.route('https://shop.test/**', r => { let u = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''); if (u.endsWith('/')) u += 'index.html';
    if (o.files && o.files[u]) return r.fulfill({status:200, contentType:types[path.extname(u)], body:o.files[u]});
    const f = path.join(ROOT, u); if (!fs.existsSync(f)) return r.fulfill({status:404, body:''}); r.fulfill({status:200, body:fs.readFileSync(f), headers:{'content-type':types[path.extname(f)] || 'application/octet-stream'}}); });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  await ctx.routeWebSocket(/./, () => {}); // live updates too: a test never reaches the real project
  await ctx.route(/^https:\/\/[a-z0-9]{20}\.supabase\.co\//, async r => {
    const q = r.request(), u = new URL(q.url()), cors = {'access-control-allow-origin':'*', 'access-control-allow-headers':'*', 'access-control-allow-methods':'*'};
    const j = (x, s) => r.fulfill({status:s || 200, contentType:'application/json', headers:cors, body:JSON.stringify(x)});
    if (db.mode === 'net') return r.abort();
    if (q.method() === 'OPTIONS') return r.fulfill({status:204, headers:cors, body:''});
    if (db.mode === '500') return j({message:'internal error', code:'XX000'}, 500);
    let me = null; try { me = JSON.parse(Buffer.from((q.headers().authorization || '').split('.')[1], 'base64url').toString()); } catch(e){}
    if (u.pathname.startsWith('/auth/v1/token')){ const em = String((JSON.parse(q.postData() || '{}').refresh_token) || '').slice(2);
      return db.mode === 'revoked' ? j({code:400, error_code:'refresh_token_not_found', msg:'Invalid Refresh Token: Refresh Token Not Found'}, 400) : j(session(em)); }
    if (u.pathname === '/auth/v1/logout') return r.fulfill({status:204, headers:cors, body:''});
    if (u.pathname === '/auth/v1/user') return j(session((me || {}).email || '').user);
    if (u.pathname.startsWith('/auth/v1/')) return j([]);
    const fn = u.pathname.match(/\/functions\/v1\/([\w-]+)/); if (fn && db.fn && db.fn[fn[1]]) return j(db.fn[fn[1]](JSON.parse(q.postData() || '{}')));
    const m = u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/);
    if (!m){ if (q.method() === 'DELETE') db.deletes.push(u.pathname + decodeURIComponent(u.search)); return j([]); }
    const f = m[1]; let a = {}; try { a = JSON.parse(q.postData() || '{}'); } catch(e){}
    db.calls.push(f);
    if (!me) return j({code:'42501', message:'permission denied for function ' + f}, 401);
    if (me.exp < nowS()) return j({code:'PGRST301', message:'JWT expired'}, 401);
    if (db.old.includes(f)) return j({code:'PGRST202', message:'Could not find the function public.' + f + ' in the schema cache'}, 404);
    if (db.rpc[f]) return j(db.rpc[f](a, me));
    const role = db.roles[me.email] || null, k = RANK[role] || 0;
    switch (f){
      case 'is_desk_member': return j(!!role);
      case 'my_role': return j(role);
      case 'my_name': return j(null);
      case 'mfa_status': return j({required:false, done:false, listed_role:role});
      case 'private_doc': return j(PRIV.includes(a.k));
      case 'owner_doc': return j(OWN.includes(a.k));
      case 'read_docs': return j(!role ? [] : a.p_keys.filter(x => db.docs[x] && (!PRIV.includes(x) || k >= 3) && (!OWN.includes(x) || k >= 4)).map(x => ({key:x, data:db.docs[x].data, version:db.docs[x].version})));
      case 'read_new_docs': return j(!role ? [] : Object.keys(a.p_have).filter(x => db.docs[x] && (!PRIV.includes(x) || k >= 3) && (!OWN.includes(x) || k >= 4)).map(x => ({key:x, data:db.docs[x].version === a.p_have[x] ? null : db.docs[x].data, version:db.docs[x].version})));
      case 'save_doc': { if (!role) return j({code:'P0001', message:'not-member'}, 400); const d = db.docs[a.p_key], v = d ? d.version : 0;
        if (d && v !== (a.p_base || 0)) return j(-v); db.docs[a.p_key] = {data:a.p_data, version:v + 1}; db.saves.push(a.p_key); return j(v + 1); }
      case 'pins_who': return j(role ? Object.fromEntries(Object.values(db.pins || {}).map(x => [x, true])) : null);
      case 'pins_set': return j(k >= 3 ? Object.values(db.pins || {}) : []);
      case 'check_pin': return j({id:(db.pins || {})[a.p_pin] || null, left:4});
      case 'check_pin_level': return j((db.levels || {})[a.p_person] || null);
      case 'security_status': return j({no_rls:[]});
      case 'list_members': return j(k >= 3 ? Object.entries(db.roles).map(([email, r]) => ({email, role:r, name:''})) : []);
      case 'remove_member': if (role !== 'owner') return j({code:'P0001', message:'Only the owner can change who has access'}, 400); delete db.roles[a.p_email]; return j(null);
      default: return j(null);
    }
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => o.dialog ? o.dialog(d) : d.accept());
  if (o.init) await p.addInitScript(o.init);
  const wait = (fn, arg) => p.evaluate(([src, arg]) => new Promise(ok => { const f = window.__f = window.__f || {}; const t0 = Date.now(), tick = () => { let y = false; try { y = window.__tests[src](arg); } catch(e){} y || Date.now() - t0 > 12000 ? ok(!!y) : setTimeout(tick, 80); }; tick(); }), [fn, arg]);
  // a page-side loop with named checks: the app's own security rule refuses the eval that waitForFunction uses
  await p.addInitScript(() => { window.__idb = window.indexedDB; window.__tests = {
    in:() => window.SSApp && SSApp.loginRole && !document.getElementById('app').hidden && SSApp.allLoaded(),
    gate:() => window.SSApp && SSApp.sb && !document.getElementById('gate').hidden,
    said:t => document.getElementById('gateMsg').textContent.includes(t),
    text:t => document.querySelector('main').innerText.includes(t),
    saved:() => window.SSApp && SSApp.sync && !SSApp.sync.waiting() }; });
  const key = ref => 'sb-' + (ref || HOME) + '-auth-token';
  const setLogin = (email, secs, pre, ref) => p.evaluate(([k, s]) => window.localStorage.setItem(k, JSON.stringify(s)), [(pre || '') + key(ref), session(email, secs)]);
  const blank = () => p.goto(APP + 'config.js');
  const start = async (email, extra) => { await blank(); await setLogin(email); for (const [k, v] of Object.entries(extra || {})) await p.evaluate(([k, v]) => localStorage.setItem(k, v), [k, v]); await p.goto(APP); const y = await wait('in'); await p.waitForTimeout(700); return y; };
  // every place a word can hide on the device: localStorage (all stores), sessionStorage, and all of IndexedDB
  const device = () => p.evaluate(async () => { const out = {}, L = (window.STUBE && STUBE.raw) || localStorage; for (let i = 0; i < L.length; i++) out[L.key(i)] = L.getItem(L.key(i)); for (let i = 0; i < sessionStorage.length; i++) out['ses:' + sessionStorage.key(i)] = sessionStorage.getItem(sessionStorage.key(i));
    const I = window.__idb; for (const d of await I.databases())
      await new Promise(ok => { const r = I.open(d.name); r.onerror = ok; r.onsuccess = () => { const db = r.result, ns = [...db.objectStoreNames]; if (!ns.length){ db.close(); return ok(); } const t = db.transaction(ns); ns.forEach(n => { const g = t.objectStore(n).getAll(); g.onsuccess = () => { out['idb:' + d.name + ':' + n] = JSON.stringify(g.result); }; }); t.oncomplete = t.onerror = () => { db.close(); ok(); }; }; });
    return out; });
  const finds = async word => Object.entries(await device()).filter(([, v]) => String(v).includes(word)).map(([k]) => k);
  return {b, ctx, p, db, errs, wait, setLogin, start, blank, device, finds, key, APP, HOME, session};
}
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const end = () => { console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0); };
module.exports = {open, ok, end, session, APP, HOME, ROOT};
