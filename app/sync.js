// Shared data: keeps the app's records in Supabase (table app_docs, see supabase/sync.sql) so every signed-in
// device sees the same schedule, notes, customers and tax records. Each area (shifts, voice, notes...) is one row.
//   - On sign-in the app loads every area. A device that never synced adds its own records to the shared copy.
//   - After a change, it saves the areas that changed. If someone else saved first, it merges the two:
//     records with an id are combined one by one (added, changed or removed on either side), anything
//     else keeps this device's version. Then it tries again.
//   - Every 30 seconds, and when the app comes back to the screen, it picks up other people's changes.
// Things that belong to one device stay local: which role you're viewing as, the store-mode sign-in, this phone's own scan tally (it is shared through 'scans').
// Also here: roles from the database (View as only offers your own level and below) and the owner's Team logins screen.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast} = A;
  const SHARED = ['inv','exp','shifts','voice','people','notes','tax','setup','mods','scans','writeoffs','trips','pay','receiving','costs','till','safe','staffnotes','hr','decisions','requests','training','events','payroll','opps','wants','social','quests','cal','handbook','ramp','handmoney','trial','handoff','skills','cashflow','arrivals','keep','custmem','listorders','knowhow','guideDone','guideReports','trends','compare','checkup','duties','upkeep','stays','aimport','bookmix','usedin','oneoff','intake','timing','staysafe','changeline','posguide','household','bizplan','building','loanready','register','posdesk','posopen']; // 'catalog' is shared separately by count.js
  // Dec 8: guideDone/guideReports (ticks and "this step changed" reports on the how-to guides), trends (what you
  // told What will sell) and the owner's compare/checkup answers used to stay on the device they were typed on.
  // Only a store manager or the owner can read or save these (supabase/private-areas.sql): staff phones never get them.
  const PRIVATE = ['writeoffs','trips','pay','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready'];
  // Only the owner can read or save these (supabase/payroll.sql). Shared only once the database says so.
  // 'duties' (Owner duties and the owner's own to-dos) waits for supabase/duties.sql, which makes it owner only.
  const PLANS = ['bizplan','building','loanready'];
  const OWNER_ONLY = ['payroll','duties','household','bizplan','building','loanready']; // 'household' (the owner's own money) waits for supabase/household.sql
  let dutiesOk = false;
  let ownerGateOk = false;
  // Newer private areas are shared only after the database confirms it keeps them private (supabase/hr.sql has run);
  // until then they stay on this device, so a manager's notes can never land somewhere staff could read them.
  const GATED = ['hr','decisions'];
  // The areas shared since Dec 8 wait for supabase/photos.sql (it makes compare/checkup manager-and-owner only and
  // lets the database take the new names); until it has run they stay on this device, as before.
  const LATE = ['guideDone','guideReports','trends','compare','checkup']; let lateOk = false;
  let gateOk = false, oppsOk = false, hmOk = false, cmOk = false, stOk = false, hhOk = false, planOk = false; // Business plan, Your building, Get loan-ready wait for household.sql of Dec 20 // 'opps' waits for supabase/opportunities.sql, 'handmoney' for supabase/handover.sql, 'custmem' (customer memory) for supabase/secure.sql of Dec 4
  const shareable = k => k === 'household' ? hhOk && ownerGateOk : PLANS.includes(k) ? planOk && ownerGateOk : k === 'duties' ? dutiesOk : LATE.includes(k) ? lateOk : k === 'opps' ? oppsOk : k === 'handmoney' ? hmOk : k === 'custmem' ? cmOk : k === 'stays' ? stOk : ((!GATED.includes(k) || gateOk) && (!OWNER_ONLY.includes(k) || ownerGateOk));
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const REFUSED = /\b(big-removal|punch-changed|punch-removed|punch-time)\b/; // saves the database turns down for staff (secure.sql)
  const VKEY = 'shop-steady-sync';
  let sb = null, ver = {}, base = {}, busy = false, again = false, timer = null, statusEl = null, lastErr = '';
  try { ver = JSON.parse(localStorage.getItem(VKEY)) || {}; } catch(e){ ver = {}; }

  // bases (the last copy agreed with the server) live in IndexedDB, they can be large
  const IDB = { db:null,
    open(){ return this.db || (this.db = new Promise((ok, no) => { try { const r = indexedDB.open('shop-steady-sync', 1); r.onupgradeneeded = () => r.result.createObjectStore('b'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } catch(e){ no(e); } })); },
    async all(){ const db = await this.open(); return new Promise(ok => { const out = {}, st = db.transaction('b').objectStore('b'), q = st.openCursor();
      q.onsuccess = () => { const c = q.result; if (c){ out[c.key] = c.value; c.continue(); } else ok(out); }; q.onerror = () => ok(out); }); },
    async put(k, v){ const db = await this.open(); return new Promise(ok => { const t = db.transaction('b','readwrite'); t.objectStore('b').put(v, k); t.oncomplete = ok; t.onerror = ok; }); } };
  const clone = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // The versions say "this device's copy matches the server's version N". If the copy itself could not be written
  // (storage full, see shell.js), don't record the newer versions: an old copy plus a new version number would
  // later be sent as if it were current and undo newer work.
  const saveVer = () => { if (A.storageFull && A.storageFull()) return; try { localStorage.setItem(VKEY, JSON.stringify(ver)); } catch(e){} };

  // three-way merge: base = last agreed copy, l = this device, r = server
  const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
  const idList = a => Array.isArray(a) && a.length > 0 && a.every(x => isObj(x) && x.id != null);
  // A list of records (objects). Records with an id merge one by one; a record without one (older entries, or a
  // screen that forgot to give one) is matched by its whole contents, so two devices adding to the same list both
  // keep their entries. (Before Dec 8 one record without an id made the whole list "this device wins", and the
  // other device's new entries were dropped.)
  const recList = a => Array.isArray(a) && a.length > 0 && a.every(isObj);
  const keysOf = a => { const n = {}; return (Array.isArray(a) ? a : []).map(x => { if (x.id != null) return 'i:' + x.id; const s = 'j:' + JSON.stringify(x); n[s] = (n[s] || 0) + 1; return s + '#' + n[s]; }); };
  function merge(b, l, r){
    if (same(l, b)) return clone(r);
    if (same(r, b) || same(l, r)) return clone(l);
    if (isObj(l) && isObj(r)){ const out = {}, bb = isObj(b) ? b : {};
      new Set([...Object.keys(r), ...Object.keys(l)]).forEach(k => { const v = merge(bb[k], l[k], r[k]); if (v !== undefined) out[k] = v; }); return out; }
    if ((recList(l) || Array.isArray(l) && !l.length) && (recList(r) || Array.isArray(r) && !r.length) && (l.length || r.length)){
      const by = a => { const m = new Map(), ks = keysOf(a); (Array.isArray(a) ? a : []).forEach((x, i) => isObj(x) && m.set(ks[i], x)); return m; };
      const bl = Array.isArray(b) && b.every(isObj) ? b : [];
      const B = by(bl), L = by(l), R = by(r), out = [], seen = new Set();
      const add = id => { if (seen.has(id)) return; seen.add(id); const v = merge(B.get(id), L.get(id), R.get(id)); if (v !== undefined) out.push(v); };
      keysOf(r).forEach(add); keysOf(l).forEach(add);
      return out; }
    return clone(l === undefined ? r : l); // both changed the same thing: this device's edit wins
  }

  // Dec 24 stress test (cash drawer, vendors, social posts, shipments, meetings): an open form holds the record it was drawn
  // from. A sync used to swap in fresh copies while the redraw waited for the person to stop typing, so the form then
  // wrote to a copy nobody kept: "Balanced" or "Saved" showed and nothing was stored. Bring the newer data INTO the
  // records already in use, matched by id, so what a form holds stays the real record.
  function adopt(cur, next){
    if (cur === next) return cur;
    if (isObj(cur) && isObj(next)){
      Object.keys(cur).forEach(k => { if (!(k in next)) delete cur[k]; });
      Object.keys(next).forEach(k => { cur[k] = adopt(cur[k], next[k]); });
      return cur; }
    if (Array.isArray(cur) && Array.isArray(next)){
      const have = new Map(), ck = keysOf(cur.map(x => isObj(x) ? x : {id:null})), nk = keysOf(next.map(x => isObj(x) ? x : {id:null}));
      cur.forEach((x, i) => { if (isObj(x)) have.set(ck[i], x); });
      const out = next.map((x, i) => { const h = isObj(x) && have.get(nk[i]); if (h) have.delete(nk[i]); return h ? adopt(h, x) : x; });
      cur.length = 0; out.forEach(x => cur.push(x)); return cur; }
    return next;
  }

  // First sync on a device: keep what is already on it (for example a Team voice post made before syncing existed)
  // by adding its records to the shared copy. Sample records from the demo are left out, and for plain settings the
  // shared copy wins.
  const sample = x => (A.isSample && A.isSample(x)) || /\(sample\)|Sample (Customer|Novel|Manga|mug)/.test(JSON.stringify(x));
  function mergeFirst(l, r){
    if (r === undefined) return clone(l);
    if (l === undefined) return clone(r);
    if (isObj(l) && isObj(r)){ const out = {}; new Set([...Object.keys(r), ...Object.keys(l)]).forEach(k => { const v = mergeFirst(l[k], r[k]); if (v !== undefined) out[k] = v; }); return out; }
    if ((recList(l) || Array.isArray(l) && !l.length) && (recList(r) || Array.isArray(r) && !r.length)){
      const ids = new Set(keysOf(r)), lk = keysOf(l), out = clone(r);
      l.forEach((x, i) => { if (!ids.has(lk[i]) && !sample(x)) out.push(clone(x)); }); return out; }
    return clone(r);
  }
  function status(t, err){ lastErr = err ? t : ''; if (statusEl){ statusEl.textContent = t; statusEl.className = 'syncst'+(err ? ' err' : ''); }
    try { document.dispatchEvent(new Event('ss-sync')); } catch(e){} } // the offline banner in shell.js listens
  // Parts of the app with changes this device has not sent yet (for the offline banner).
  function mine(k){ const S = A.state();
    if (S[k] === undefined || same(S[k], base[k])) return false;
    const role = A.loginRole || A.myRole; // the login's own level (a clerk tapped in on the owner's tablet still sends)
    if ((k === 'setup' || k === 'mods') && role !== 'owner') return false;
    if (PRIVATE.includes(k) && !(role === 'owner' || role === 'manager')) return false;
    if (OWNER_ONLY.includes(k) && role !== 'owner') return false;
    return shareable(k); }
  const waiting = () => sb ? SHARED.filter(mine).length : 0;
  // Council r56: an open "A hold?"-style box (data-keepopen) also waits, so a background sync never redraws under it.
  // Round 44 (zv210, council r91): a waiting redraw fired 300 ms after a box lost focus, which is right after a tap on
  // the form's button, and wiped the warning that tap had just shown. It now also waits 1.5 s after the last tap or key.
  let lastAct = 0; const acted = () => { lastAct = Date.now(); };
  document.addEventListener('pointerdown', acted, true); document.addEventListener('keydown', acted, true);
  const actedLately = () => Date.now() - lastAct < 1500;
  const typing = () => { const a = document.activeElement; return actedLately() || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'button') || [...document.querySelectorAll('main [data-keepopen]')].some(b => !b.hidden); };
  let rerender = false, retry = null;
  const later = () => { if (retry) return; retry = setTimeout(() => { retry = null; if (rerender) refresh(); }, 1600); };
  function refresh(){ if (typing()){ rerender = true; if (actedLately()) later(); return; } rerender = false; A.keepTyped = true; A.fillSwitchers(); A.route(); } // keepTyped: shell.js puts back what was typed
  document.addEventListener('focusout', () => setTimeout(() => { if (rerender && !typing()) refresh(); else if (rerender && actedLately()) later(); }, 300));

  // Reads go through read_docs() (supabase/secure.sql part 6): a Front desk login gets its areas without item costs or
  // other people's finished clock hours. Before that file has run, the plain table read is used.
  let maskedRead = null;
  async function readDocs(keys){
    if (maskedRead !== false){
      const r = await sb.rpc('read_docs', {p_keys:keys});
      if (!r.error){ maskedRead = true; return r; }
      if (!/could not find the function|schema cache|does not exist/i.test(r.error.message || '')) return r;
      maskedRead = false;
    }
    return sb.from('app_docs').select('key,data,version').in('key', keys);
  }
  async function readOne(k){ const r = await readDocs([k]); if (r.error) return r; const row = (r.data || [])[0]; return row ? {data:row} : {error:{message:'not found'}}; }
  async function pull(first){
    await whenReady();
    const {data, error} = await readDocs(SHARED);
    if (error) throw error;
    const S = A.state(); let changed = false; const remote = {};
    (data || []).forEach(row => remote[row.key] = row);
    for (const k of SHARED){
      const row = remote[k]; if (!row) continue;
      if (ver[k] === row.version) continue;
      const merged = ver[k] == null ? mergeFirst(S[k], row.data) : merge(base[k], S[k], row.data);
      if (!same(merged, S[k])){ S[k] = adopt(S[k], merged); changed = true; }
      base[k] = clone(row.data); ver[k] = row.version; IDB.put(k, base[k]);
    }
    // The demo's made-up records never stay in a real store, even if an older device synced them up (shell.js).
    if (!A.demo && A.scrubSamples && A.scrubSamples(S, SHARED)) changed = true;
    saveVer(); A.save(true);
    if (changed && !first) refresh();
    return changed;
  }
  async function push(){
    if (busy){ again = true; return busyDone; } busy = true;
    let sentAny = false, stuck = '', bad = '', release; busyDone = new Promise(r => release = r);
    clearTimeout(timer); clearTimeout(retryT);
    try {
      await whenReady();
      const S = A.state(), punchFixed = {};
      for (const k of SHARED){
        if (!mine(k)) continue;
        for (let tries = 0; tries < 4; tries++){
          status('Saving…');
          const snap = clone(S[k]);
          const {data:nv, error} = await sb.rpc('save_doc', {p_key:k, p_data:snap, p_base:ver[k] || 0});
          if (error && REFUSED.test(error.message || '')){
            // the database said no to this change (supabase/secure.sql): put the shared copy back on this device so it
            // doesn't keep trying, and say why in plain words
            const {data:row, error:e3} = await readOne(k);
            if (e3) throw error;
            // Only the clock times were turned down (a phone whose clock is off, playtest Dec 11: every checklist tick
            // made since the last save was wiped with them): keep the shared copy's clock times, keep this device's
            // other changes, and send again once.
            const pun = /\bpunch-/.test(error.message || '') && S[k] && typeof S[k] === 'object' && row.data && !punchFixed[k];
            if (pun){
              punchFixed[k] = true;
              const mineNow = clone(S[k]); mineNow.punches = clone(row.data.punches || {});
              S[k] = adopt(S[k], merge(base[k], mineNow, row.data)); S[k].punches = clone(row.data.punches || {});
              base[k] = clone(row.data); ver[k] = row.version; IDB.put(k, base[k]);
              toast(/punch-time/.test(error.message) ? 'punch-time-device' : error.message); A.save(true); refresh(); continue;
            }
            S[k] = adopt(S[k], clone(row.data)); base[k] = clone(row.data); ver[k] = row.version; IDB.put(k, base[k]);
            toast(error.message); sentAny = true; break;
          }
          if (error && !/fetch|network|load failed|timed? ?out|jwt|auth|not-member/i.test(error.message || '') && error.code !== 'PGRST301'){
            // the database turned down this one area (a rule it checks): keep it here, say so, and still send the others
            bad = bad || (k + ': ' + error.message); break;
          }
          if (error) throw error;
          if (nv > 0){ ver[k] = nv; base[k] = snap; IDB.put(k, snap); sentAny = true; break; }
          // someone else saved first: get theirs, merge, try again
          const {data:row, error:e2} = await readOne(k);
          if (e2) throw e2;
          S[k] = adopt(S[k], merge(base[k], S[k], row.data)); base[k] = clone(row.data); ver[k] = row.version; IDB.put(k, base[k]);
          if (tries === 3) stuck = k; // four people saving this area at the same moment: keep it here and try again shortly
        }
      }
      saveVer(); A.save(true);
      if (stuck) throw new Error('busy');
      if (bad){ console.error('Not saved: ' + bad); throw new Error(bad.replace(/^\w+: /, '')); }
      status('Saved'); retryIn = 0; if (sentAny) refresh(); // shows the ✓ Sent marks
      if (A.photoQueue) A.photoQueue.pump();
    } catch(e){
      status(navigator.onLine === false ? 'Offline: changes are kept here and sync later' : 'Not synced yet: '+A.plain(e.message||'try again in a moment')+' Trying again by itself.', true);
      // try again by itself: 5 s, 10 s, 20 s ... up to every 2 minutes, until it goes through
      retryIn = Math.min(120000, retryIn ? retryIn * 2 : 5000); clearTimeout(retryT); retryT = setTimeout(() => { if (waiting()) push(); }, retryIn);
    }
    finally { busy = false; release(); if (again){ again = false; schedule(); } }
  }
  let retryIn = 0, retryT = null, busyDone = Promise.resolve();
  function schedule(){ clearTimeout(timer); timer = setTimeout(push, 1200); }

  // roles
  function applyRole(){
    const S = A.state(), mine = RANK[A.myRole] || 1;
    if ((RANK[S.tier] || 1) > mine) S.tier = A.myRole;
    const ts = document.getElementById('tierSel'); if (!ts) return;
    [...ts.options].forEach(o => { o.hidden = o.disabled = (RANK[o.value] || 1) > mine; });
  }
  const fill0 = A.fillSwitchers;
  A.fillSwitchers = function(){ fill0(); if (sb) applyRole(); };

  // ---------- this device's copy ----------
  // The shared areas are kept on the device so the app works offline. When someone signs out, or a different person
  // signs in on the same phone or tablet, that copy is wiped, so a lost phone or a shared store tablet doesn't keep
  // the last person's records. Unsent changes are never wiped silently (see shell.js sign-out).
  const WHO = 'shop-steady-who';
  async function forget(){
    const S = A.state();
    [...SHARED, 'catalog', 'loanready'].forEach(k => { delete S[k]; });
    Object.assign(S, {inv:{}, exp:[], setup:{}, mods:{}}); // the empty shape a brand-new device starts with (shell.js fresh())
    ver = {}; base = {}; saveVer();
    try { localStorage.removeItem('shop-steady-facts'); Object.keys(localStorage).filter(k => k.startsWith('shop-steady-meeting-draft') || k.startsWith('ss-knowme-')).forEach(k => localStorage.removeItem(k)); } catch(e){} // the draft: a talk not saved yet (meetings.js); knowme: the owner's own answers (knowme.js)
    try { if (IDB.db) (await IDB.db).close(); } catch(e){}
    IDB.db = null;
    await new Promise(ok => { try { const r = indexedDB.deleteDatabase('shop-steady-sync'); r.onsuccess = r.onerror = r.onblocked = () => ok(); } catch(e){ ok(); } });
    A.save(true);
  }
  // a short fingerprint of the email, so the device remembers whose copy it holds without keeping the address
  const tag = e => { let x = 5381; for (const c of String(e || '').toLowerCase()) x = ((x * 33) ^ c.charCodeAt(0)) >>> 0; return 'u' + x.toString(36); };

  // Who this person is and which areas their login may send. Asked once the connection works; if the app opened
  // offline (a reload with no wifi), it asks again before the first save goes out, so nothing waits for a reload.
  let ready = false;
  const ROLEKEY = 'shop-steady-role'; // last level the database gave this device's person, for opening offline
  async function init(){
    let r; try { r = await sb.rpc('my_role'); } catch(e){ r = {error:e}; }
    if (r.error){
      // offline: keep the level the database gave this person last time on this device, else staff screens
      let last = null; try { const x = JSON.parse(localStorage.getItem(ROLEKEY) || 'null'); if (x && x.who === tag(A.myEmail)) last = x.role; } catch(e){}
      A.myRole = last || 'staff';
      if (!last) toast('Could not check your access level yet. Showing staff screens until it connects.');
      applyRole(); throw r.error;
    }
    A.myRole = r.data || 'staff';
    const role = A.loginRole || A.myRole;
    try { localStorage.setItem(ROLEKEY, JSON.stringify({who:tag(A.myEmail), role})); } catch(e){}
    // nothing private stays on a staff phone (only when the database really says staff, not on a network error)
    if (!(role === 'owner' || role === 'manager')){ const S = A.state(); PRIVATE.forEach(k => { delete S[k]; delete ver[k]; }); A.save(true); }
    if (role !== 'owner'){ const S = A.state(); OWNER_ONLY.forEach(k => { delete S[k]; delete ver[k]; }); A.save(true); }
    try { const n = await sb.rpc('my_name'); A.myName = n.error ? null : n.data; } catch(e){ A.myName = null; }
    // Two-step sign-in required (supabase/secure.sql) but not finished on this login: the database treats it as staff.
    try { const m = await sb.rpc('mfa_status'); A.mfa = m.error ? null : m.data; } catch(e){ A.mfa = null; }
    if (A.mfa && A.mfa.required && !A.mfa.done && (A.mfa.listed_role === 'owner' || A.mfa.listed_role === 'manager'))
      A.fixToast({msg:'Your '+A.tierName(A.mfa.listed_role)+' screens are locked until you turn on two-step sign-in for this login. It takes about 2 minutes.', fix:'#/safety', fixText:'Set it up'});
    // this person's own pay rate, if a manager linked their sign-in on the Team screen
    try { const p = await sb.rpc('my_pay'); A.myPay = p.error ? null : p.data; } catch(e){ A.myPay = null; }
    const yes = async (fn, k) => { const g = await sb.rpc(fn, {k}); if (g.error && /fetch|network|load failed/i.test(g.error.message || '')) throw g.error; return !g.error && g.data === true; };
    gateOk = (await yes('private_doc', 'hr')) && (await yes('private_doc', 'decisions'));
    ownerGateOk = await yes('owner_doc', 'payroll');
    dutiesOk = await yes('owner_doc', 'duties');
    oppsOk = await yes('private_doc', 'opps');
    hmOk = await yes('private_doc', 'handmoney');
    cmOk = await yes('private_doc', 'custmem');
    lateOk = await yes('private_doc', 'compare');
    hhOk = (await yes('owner_doc', 'household')) && (await yes('private_doc', 'household'));
    planOk = (await yes('owner_doc', 'loanready')) && (await yes('private_doc', 'loanready'));
    A.custmemShared = cmOk; A.plansShared = planOk && ownerGateOk;
    stOk = await yes('private_doc', 'stays'); // rental money waits for supabase/rentals.sql
    A.staysShared = stOk;
    applyRole(); ready = true;
  }
  const whenReady = async () => { if (!ready) await init(); };

  // Unsent changes of someone who signed out without a connection, kept aside when a different person signs in on
  // the same device (the store tablet), and put back when they sign in again. Never wiped.
  const PARK = 'shop-steady-parked';
  const parked = () => { try { return JSON.parse(localStorage.getItem(PARK) || '{}') || {}; } catch(e){ return {}; } };
  function park(was){
    const S = A.state(), keep = {};
    SHARED.forEach(k => { if (S[k] !== undefined && !same(S[k], base[k])) keep[k] = {data:clone(S[k]), base:clone(base[k]), ver:ver[k] || 0}; });
    if (!Object.keys(keep).length) return 0;
    const all = parked(); all[was] = Object.assign(all[was] || {}, keep, {});
    try { localStorage.setItem(PARK, JSON.stringify(all)); } catch(e){ return -1; }
    return Object.keys(keep).length;
  }
  function unpark(me){
    const all = parked(), mine = all[me]; if (!mine) return 0;
    const S = A.state(); let n = 0;
    for (const k of Object.keys(mine)){ const x = mine[k]; if (!x || !SHARED.includes(k)) continue;
      // put it back as an unsent change made on top of the copy it was made from; the next pull merges it with today's
      S[k] = x.data; base[k] = x.base; if (x.ver) ver[k] = x.ver; else delete ver[k]; n++; }
    delete all[me]; try { localStorage.setItem(PARK, JSON.stringify(all)); } catch(e){}
    Object.keys(base).forEach(k => IDB.put(k, base[k])); saveVer(); A.save(true);
    return n;
  }

  async function start(client){
    sb = client;
    const me = tag(A.myEmail);
    try { base = await IDB.all(); } catch(e){ base = {}; }
    try {
      const was = localStorage.getItem(WHO);
      if (was && was !== me){
        const n = park(was);
        if (n < 0) toast('This device is full: the last person\'s unsent changes could not be kept aside. Ask them to sign in here first.');
        else { await forget(); toast('This device had another person\'s copy of the store. It was cleared before loading yours'+(n ? ' (their '+n+' unsent change'+(n === 1 ? ' is' : 's are')+' kept aside for their next sign-in here).' : '.')); }
      }
      localStorage.setItem(WHO, me);
    } catch(e){}
    try { if (unpark(me)) toast('Your changes from last time on this device are being sent now.'); } catch(e){}
    const who = document.getElementById('whoEmail');
    if (who && !statusEl){ statusEl = h('span',{class:'syncst','aria-live':'polite'},''); who.after(statusEl); }
    status('Connecting…');
    try { await init(); } catch(e){}
    applyRole();
    try { status('Loading…'); await pull(true); await push(); }
    catch(e){ status(/app_docs|save_doc|schema cache/.test(e.message||'') ? 'Shared saving is not set up yet' : 'Working offline for now: changes are kept here and sync later', true); }
    if (A.facts) A.facts.start(sb).catch(() => {}); // store facts have their own tables (facts.js, supabase/facts.sql)
    A.onSave = schedule; // every later save also goes to the server (see save() in shell.js)
    // Every 30 seconds: pick up other people's changes, and send anything still waiting here (a save that failed on
    // bad wifi tries again by itself; it doesn't wait for the next edit).
    setInterval(() => { if (busy) return; if (document.visibilityState === 'visible') pull().then(() => waiting() && push()).catch(() => {}); else if (waiting()) push(); }, 30000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull().then(() => push()).catch(() => {}); else if (waiting()) push(); });
    window.addEventListener('online', () => pull().then(() => push()).catch(() => push()));
    window.addEventListener('pagehide', () => { if (waiting()) push(); });
  }
  // is this record (by id) on the server's copy yet? Used for the ✓ Sent marks.
  const seenCache = {};
  function onServer(k, id){ const b = base[k]; if (!b) return false;
    if (!seenCache[k] || seenCache[k].v !== ver[k]) seenCache[k] = {v:ver[k], s:JSON.stringify(b)};
    return seenCache[k].s.includes('"id":"'+id+'"'); }
  window.addEventListener('offline', () => status('Offline: changes are kept here and sync later', true));
  A.sync = {waiting, failing:() => !!lastErr, gateOk:()=>gateOk, oppsOk:()=>oppsOk, start, merge, mergeFirst, pull:() => pull(), push, onServer, forget,
    // send what is waiting now (used before signing out); waits for a save already on its way
    flush: async () => { if (!sb) return 0; clearTimeout(timer); for (let i = 0; i < 3 && (busy || waiting()); i++){ try { await busyDone; if (waiting()) await push(); } catch(e){} if (!busy && waiting() && lastErr) break; } return waiting(); },
    clearWho: () => { try { localStorage.removeItem(WHO); } catch(e){} }, tag};

  // ---------- owner: Team logins ----------
  const NAMES = () => ({staff:A.tierName('staff'), lead:A.tierName('lead'), manager:A.tierName('manager'), owner:A.tierName('owner')});
  // Make a login and send the invite: used here and when People > Team gets an email (shifts.js), so a person is
  // added in one place. Returns {ok, existed} or {error, step:'login'|'invite'}. Owner only (set_member checks).
  // Wave 7 (zv306 #2): Team logins said nothing of who added a login or when. Kept with pay (managers and the owner).
  const loginLog = () => { const s = A.state(); s.pay = s.pay || {}; return (s.pay.logins = s.pay.logins || {}); };
  function addedBy(email){ const L = loginLog(); if (L[email]) return; L[email] = {by:(A.me && A.me()) || A.myEmail || 'The owner', at:new Date().toISOString()}; A.save(); }
  // Adding an email that already signs in used to change that person's level and name without a word (stress test, Dec 24).
  async function hasLogin(email){ const {data} = await sb.rpc('list_members'); return (data || []).find(m => String(m.email).toLowerCase() === email) || null; }
  const hadSay = m => 'Nothing changed: '+(m.name || m.email)+' already signs in as '+(NAMES()[m.role] || m.role)+'. To change their level, use the list on Team logins.';
  async function makeLogin({email, role, name}){
    email = String(email || '').trim().toLowerCase();
    if (!sb) return {error:'offline', step:'login'};
    { const had = await hasLogin(email); if (had && had.role !== (role || 'staff')) return {error:hadSay(had), step:'login'}; }
    const {error} = await sb.rpc('set_member', {p_email:email, p_role:role || 'staff', p_name:String(name || '')});
    if (error) return {error:error.message, step:'login'};
    addedBy(email);
    try { const r = await sb.functions.invoke('invite-member', {body:{email}});
      if (r.error) return {error:r.error.message || 'invite', step:'invite'};
      return {ok:true, existed:!!(r.data && r.data.existed)}; }
    catch(e){ return {error:String(e && e.message || e), step:'invite'}; }
  }
  // Round 56 (zv255, council r119 item 8): "send it from Supabase" meant nothing to an owner, and nobody could get in.
  // Plain words, Try again, and a message the owner can text them. The Supabase pointer sits behind a small line.
  const appUrl = () => location.origin + location.pathname;
  const inviteText = (email, name) => 'Hi'+(name ? ' '+String(name).split(' ')[0] : '')+', I added you to our store app.\n'
    +'1. Open this link: '+appUrl()+'\n2. Type this email: '+email+'\n3. Tap "Email me a sign-in code" and type the code from your email.\nSave the link on your home screen.';
  function inviteTrouble(email, name, retry, onDone){
    const card = h('section',{class:'card soft invitetrouble',role:'alert','aria-label':'Invite did not go out'},
      h('h2',null,'The invite email did not go out'),
      h('p',null, email+' is added, but the app could not send them the email. Nothing is lost.'),
      h('ol',{class:'small'}, h('li',null,'Tap Try again.'), h('li',null,'Still stuck? Tap "Copy a message to send them" and text or email it yourself.')),
      h('div',{class:'row'},
        h('button',{class:'btn sm',type:'button',onclick:async e => { e.target.disabled = true; const r = await (retry ? retry() : sendInvite(email)); e.target.disabled = false;
          if (r && r.ok){ card.remove(); if (kept && kept.el === card) kept = null; toast(r.existed ? 'They already have a login and can sign in now.' : 'Invite sent to '+email); } else toast('It still did not go out. Copy the message below and send it yourself.'); }},'Try again'),
        h('button',{class:'btn ghost sm',type:'button',onclick:e => A.copy(inviteText(email, name), e.target)},'Copy a message to send them'),
        h('button',{class:'btn quiet sm',type:'button',onclick:() => { if (kept && kept.el === card) kept = null; card.remove(); if (onDone) onDone(); }}, onDone ? 'Go on' : 'Close')),
      h('details',{class:'small muted'}, h('summary',null,'For whoever set up the app'),
        h('p',null,'The invite-member function did not answer. Check it is deployed, or invite the address under Authentication > Users. ', A.SUPA ? h('a',{href:A.SUPA.users(),target:'_blank',rel:'noopener'},'Open Users') : null)));
    return card;
  }
  async function sendInvite(email){
    try { const r = await sb.functions.invoke('invite-member', {body:{email}}); return r.error ? {error:r.error.message} : {ok:true, existed:!!(r.data && r.data.existed)}; }
    catch(e){ return {error:String(e)}; }
  }
  // After the screen redraws: put the card at the top of the page, where it stays until closed.
  // Wave 4 (zv264, zv286): the next redraw (a save, a sync) wiped it before anyone could tap Copy. The same card goes
  // back in after each redraw of that screen, until Close, a good Try again, or going to another screen.
  let kept = null;
  const putKept = () => { if (!kept || kept.el.isConnected) return;
    if (location.hash !== kept.hash){ kept = null; return; }
    const at = document.querySelector('main .view .head') || document.querySelector('main .view h1');
    if (at) at.after(kept.el); };
  function showInviteTrouble(email, name){
    document.querySelectorAll('.invitetrouble').forEach(x => x.remove());
    const at = document.querySelector('.view .head') || document.querySelector('.view h1');
    const c = inviteTrouble(email, name); if (at) at.after(c); else document.body.append(c);
    kept = {el:c, hash:location.hash};
    const main = document.querySelector('main');
    if (main && !main.dataset.keepinvite){ main.dataset.keepinvite = '1'; new MutationObserver(putKept).observe(main, {childList:true}); }
    c.scrollIntoView({block:'nearest'}); return c;
  }
  // A removed login: mark the person it was linked to on Team, so their leaving checklist ticks "Turn off their login".
  function loginOff(email){ try { const st = A.state(), pay = (st.pay && st.pay.people) || {}, em = String(email).toLowerCase(), d = A.isoDay(new Date());
    Object.values((st.shifts && st.shifts.team) || {}).forEach(L => (L || []).forEach(p => { const e = pay[p.id] || {};
      if (String(e.email || e.wasEmail || '').toLowerCase() === em){ p.loginOff = d;
        // Wave 3 (zv272): Team still said "Clocks in on own phone" after the login was removed here.
        if (String(e.email || '').toLowerCase() === em){ e.wasEmail = e.email; delete e.email; } } })); A.save(); } catch(e){} }
  A.loginFacts = loginFacts; A.makeLogin = makeLogin; A.inviteTrouble = inviteTrouble; A.showInviteTrouble = showInviteTrouble; A.inviteText = inviteText;
  A.sendInvite = email => sb ? sendInvite(email) : Promise.resolve({error:'offline'});
  // Wave 7 (zv306 #2, zv305 #3): who added each login and when, its last clock-in from a phone, and a flag on a login
  // that matches nobody on Team (the owner's own login is not on Team, so it is never flagged).
  const day = t => A.fmtDate(String(t).slice(0, 10)).replace(/, \d{4}$/, '');
  function loginFacts(m){
    const S = A.state(), em = String(m.email || '').toLowerCase(), a = loginLog()[em];
    let last = ''; Object.values((S.shifts && S.shifts.punches) || {}).forEach(L => (L || []).forEach(q => {
      if (String(q.by || '').toLowerCase() === em && q.in > last) last = q.in;
      if (String(q.outBy || '').toLowerCase() === em && q.out && q.out > last) last = q.out; }));
    const onTeam = Object.values((S.pay && S.pay.people) || {}).some(e => [e.email, e.wasEmail].some(x => String(x || '').toLowerCase() === em));
    const me = em === String(A.myEmail || '').toLowerCase();
    return h('div',{class:'small loginfacts'},
      m.role !== 'owner' && !onTeam ? h('p',null, h('span',{class:'chip amber nomatch'},'Not on Team'), ' This login matches nobody on Team. If nobody uses it, remove it. If someone does, link it to them on Team.') : null,
      h('p',{class:'muted'}, (a ? 'Added by '+String(a.by).replace(' (sample)','')+' on '+day(a.at) : 'Added before the app kept track')+' · '+
        (me ? 'That is you, signed in now' : last ? 'Last clock-in from their phone: '+day(last) : 'No clock-in from their phone yet')));
  }
  function logins(v){
    v.append(head('Access · all locations', 'Team logins', 'Who can sign in, and at what level. Each person sees their own level and below. PINs for store mode are set under Team.'));
    if (A.demo || !sb){ v.append(h('div',{class:'card'}, h('p',null,'In the demo there are no real logins. Once you sign in, the owner adds people here and the app emails them an invite.'))); return; }
    if (A.myRole !== 'owner'){ v.append(A.needLevel('owner','Managing logins')); return; }
    const list = h('div',{class:'list'}, h('p',{class:'muted'},'Loading…'));
    const f = h('form',{class:'card grid'}, h('h2',null,'Add someone'),
      h('label',{class:'f'},'Name', h('input',{type:'text',name:'name',maxlength:'60'})),
      h('label',{class:'f'},'Email', h('input',{type:'email',name:'email',required:true,maxlength:'120',autocomplete:'off'})),
      h('label',{class:'f'},'Level', h('select',{name:'role'}, Object.entries(NAMES()).map(([k,t]) => h('option',{value:k,selected:k==='staff'},t)))),
      h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'invite',checked:true}), 'Email them an invite now'),
      h('button',{class:'btn',type:'submit'},'Add'));
    f.addEventListener('submit', async e => { e.preventDefault(); const d = new FormData(f), email = String(d.get('email')).trim().toLowerCase();
      const name = String(d.get('name')||'');
      { const had = await hasLogin(email); if (had) return toast(hadSay(had)); }
      if (!d.get('invite')){ const {error} = await sb.rpc('set_member', {p_email:email, p_role:String(d.get('role')), p_name:name}); if (error) return toast(error.message); addedBy(email); toast('Added'); return A.route(); }
      const r = await makeLogin({email, role:String(d.get('role')), name});
      if (r.step === 'login') return toast(r.error);
      A.route();
      if (r.ok) toast(r.existed ? 'Added. They already have a login and can sign in now.' : 'Added and invited');
      else showInviteTrouble(email, name); });
    v.append(f, h('div',{class:'card'}, h('h2',null,'People with access'), list));
    sb.rpc('list_members').then(({data, error}) => {
      if (error) return list.replaceChildren(h('p',{class:'msg err'}, error.message));
      list.replaceChildren(...(data || []).map(m => h('div',{class:'item'}, h('b',null, m.name || m.email), m.name ? h('span',{class:'small muted'}, m.email) : null,
        loginFacts(m),
        h('div',{class:'row'}, h('select',{'aria-label':'Level for '+m.email,onchange:async e=>{ const {error} = await sb.rpc('set_member', {p_email:m.email, p_role:e.target.value, p_name:m.name}); toast(error ? error.message : 'Level changed'); A.route(); }},
            Object.entries(NAMES()).map(([k,t]) => h('option',{value:k,selected:k===m.role},t))),
          h('button',{class:'btn quiet sm',type:'button','aria-label':'Remove '+(m.name ? m.name+' ('+m.email+')' : m.email),onclick:async e=>{ if (m.role === 'owner' && data.filter(x => x.role === 'owner').length <= 1) return toast('The store always needs an owner. Make someone else the owner first.');
            if (!confirm('Remove '+m.email+'? They will not be able to sign in.')) return;
            // Wave 3 (zv272): the removal is saved on the server before "Removed" shows; until then the button says so.
            const b = e.currentTarget; b.disabled = true; b.textContent = 'Removing…';
            let error; try { ({error} = await sb.rpc('remove_member', {p_email:m.email})); } catch(x){ error = {message:'Could not reach the server. Check the internet and try again.'}; }
            if (error){ b.disabled = false; b.textContent = 'Remove'; return toast('Not removed: '+error.message); }
            loginOff(m.email); A.route();
            A.undoToast('Removed: '+m.email+' can no longer sign in. Did they leave the store? Mark it on Team (This person left) to end their PIN too.', () => { location.hash = '#/team'; }, 12000, 'Open Team'); }},'Remove')))));
    });
  }
  A.register({id:'logins', name:'Team logins', what:'Who can sign in and at what level; invite people by email.', tiers:['owner'], views:{logins:{t:'Team logins', ic:'🔑', render:logins}}});
})();
