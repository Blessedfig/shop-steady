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
  const SHARED = ['inv','exp','shifts','voice','people','notes','tax','setup','mods','scans','writeoffs','trips','pay','receiving','costs','till','safe','staffnotes','hr','decisions','requests','training','events','payroll','opps','wants','social','quests','cal','handbook','ramp','handmoney','trial','handoff','skills','cashflow','arrivals','keep','custmem','listorders','knowhow','guideDone','guideReports','trends','compare','checkup','duties','upkeep','stays','aimport','bookmix','usedin','oneoff','intake','timing','staysafe','changeline','posguide','household','bizplan','building','loanready','register','posdesk','posopen','gift']; // 'catalog' is shared separately by count.js
  // Wave 11 (zv344 #5, #7): the app's own bookkeeping (screen counts, timings, guide ticks). They still sync, but are not
  // offered in Undo a wipe and don't count as changes waiting to send.
  const SYSTEM = ['trial','timing','guideDone'];
  A.SYSTEM_AREAS = SYSTEM;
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
  let gateOk = false, oppsOk = false, hmOk = false, cmOk = false, stOk = false, hhOk = false, planOk = false, giftOk = false; // 'gift' waits for supabase/secure.sql of Jan 1, which keeps its history and leaves names out. // Business plan, Your building, Get loan-ready wait for household.sql of Dec 20 // 'opps' waits for supabase/opportunities.sql, 'handmoney' for supabase/handover.sql, 'custmem' (customer memory) for supabase/secure.sql of Dec 4
  const shareable = k => k === 'household' ? hhOk && ownerGateOk : PLANS.includes(k) ? planOk && ownerGateOk : k === 'duties' ? dutiesOk : LATE.includes(k) ? lateOk : k === 'opps' ? oppsOk : k === 'handmoney' ? hmOk : k === 'custmem' ? cmOk : k === 'stays' ? stOk : k === 'gift' ? giftOk : ((!GATED.includes(k) || gateOk) && (!OWNER_ONLY.includes(k) || ownerGateOk));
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
    async put(k, v){ const db = await this.open(); return new Promise(ok => { const t = db.transaction('b','readwrite'); t.objectStore('b').put(v, k); t.oncomplete = ok; t.onerror = ok; }); },
    async del(ks){ try { const db = await this.open(); await new Promise(ok => { const t = db.transaction('b','readwrite'); ks.forEach(k => t.objectStore('b').delete(k)); t.oncomplete = t.onerror = t.onabort = ok; }); } catch(e){} } };
  const clone = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
  // The database hands a record's fields back in its own order, so the order never counts as a change: a record added here and
  // then removed here looked changed by someone else, and came back.
  const same = (a, b) => { if (a === b) return true; if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return JSON.stringify(a) === JSON.stringify(b);
    if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
    return Object.keys(a).every(k => same(a[k], b[k])) && Object.keys(b).every(k => k in a || b[k] === undefined); };
  const plain = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(f => [f, v[f]])) : v);
  // The versions say "this device's copy matches the server's version N". If the copy itself could not be written
  // (storage full, see shell.js), don't record the newer versions: an old copy plus a new version number would
  // later be sent as if it were current and undo newer work.
  const saveVer = () => { if (A.storageFull && A.storageFull()) return; try { localStorage.setItem(VKEY, JSON.stringify(ver)); } catch(e){} };

  // Two people wrote in the same box. was = the text both started from, now = the other person's, mine = this one's.
  // Only one of them changed it: that one stands. Both did: both texts are kept, the other person's first.
  function bothTexts(was, now, mine){
    was = String(was || '').trim(); now = String(now || '').trim(); mine = String(mine || '').trim();
    if (now === was || now === mine || !now || mine.includes(now)) return mine;
    if (mine === was || !mine || now.includes(mine)) return now;
    return now + (/\n/.test(now + mine) ? '\n' : ' · ') + mine; }
  // For a note box that saves as it is left: get() is what is saved now, put(text) saves. A box drawn before someone else's
  // save came in used to write its older text over theirs.
  A.noteSaver = (el, get, put) => { let was = String(get() || '').trim();
    return () => { const mine = el.value.trim(), v = bothTexts(was, get(), mine); put(v); was = v;
      if (v !== mine){ el.value = v; if (v.includes(mine) && mine) toast('Someone else wrote in this note too. Both are kept.'); } return v; }; };
  A.bothTexts = bothTexts;

  // three-way merge: base = last agreed copy, l = this device, r = server
  const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
  const idList = a => Array.isArray(a) && a.length > 0 && a.every(x => isObj(x) && x.id != null);
  // A list of records (objects). Records with an id merge one by one; a record without one (older entries, or a
  // screen that forgot to give one) is matched by its whole contents, so two devices adding to the same list both
  // keep their entries. (Before Dec 8 one record without an id made the whole list "this device wins", and the
  // other device's new entries were dropped.)
  const recList = a => Array.isArray(a) && a.length > 0 && a.every(isObj);
  const keysOf = a => { const n = {}; return (Array.isArray(a) ? a : []).map(x => { if (x.id != null) return 'i:' + x.id; const s = 'j:' + plain(x); n[s] = (n[s] || 0) + 1; return s + '#' + n[s]; }); };
  // A note two people wrote in at the same time keeps both texts; any other box keeps this device's answer (below).
  const noteKey = (k, up) => /^(notes?|ownerNotes|owedHow)$/.test(k) || /^(notes|plan)$/.test(up || '');
  function merge(b, l, r, k, up){
    if (same(l, b)) return clone(r);
    if (same(r, b) || same(l, r)) return clone(l);
    // Two devices took in the same waiting record (a receipt a Lead handed in) and one of them answered it: the answer stays.
    if (b === undefined && isObj(l) && isObj(r) && l.status === 'pending' && ['ok', 'no'].includes(r.status)) return clone(r);
    if (isObj(l) && isObj(r)){ const out = {}, bb = isObj(b) ? b : {};
      new Set([...Object.keys(r), ...Object.keys(l)]).forEach(f => { const v = merge(bb[f], l[f], r[f], f, k); if (v !== undefined) out[f] = v; }); return out; }
    if ((recList(l) || Array.isArray(l) && !l.length) && (recList(r) || Array.isArray(r) && !r.length) && (l.length || r.length)){
      const by = a => { const m = new Map(), ks = keysOf(a); (Array.isArray(a) ? a : []).forEach((x, i) => isObj(x) && m.set(ks[i], x)); return m; };
      const bl = Array.isArray(b) && b.every(isObj) ? b : [];
      const B = by(bl), L = by(l), R = by(r), out = [], seen = new Set();
      const add = id => { if (seen.has(id)) return; seen.add(id); const v = merge(B.get(id), L.get(id), R.get(id)); if (v !== undefined) out.push(v); };
      keysOf(r).forEach(add); keysOf(l).forEach(add);
      return out; }
    if (typeof l === 'string' && typeof r === 'string' && k && noteKey(k, up)) return bothTexts(b, r, l);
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
  // The database already had exactly this and kept part of it as it was (keptAs, below). Often a screen's own starting values,
  // put in again each time it is drawn: sending them again would only get the same answer.
  const keptAs = {};
  const answered = k => !!keptAs[k] && keptAs[k].ver === ver[k] && same(A.state()[k], keptAs[k].sent);
  function mine(k){ const S = A.state();
    if (S[k] === undefined || same(S[k], base[k]) || answered(k)) return false;
    const role = A.loginRole || A.myRole; // the login's own level (a clerk tapped in on the owner's tablet still sends)
    if ((k === 'setup' || k === 'mods') && role !== 'owner') return false;
    if (PRIVATE.includes(k) && !(role === 'owner' || role === 'manager')) return false;
    if (OWNER_ONLY.includes(k) && role !== 'owner') return false;
    return shareable(k); }
  const waiting = () => sb ? SHARED.filter(mine).length : 0;
  // Wave 11 (zv344 #7): what the offline line counts: the records changed, not every area a save touched
  const idsOf = (d, out = {}, at = '', depth = 0) => { if (!d || typeof d !== 'object' || depth > 5) return out;
    if (Array.isArray(d)) d.forEach(x => isObj(x) && x.id != null ? (out[at+'#'+x.id] = JSON.stringify(x)) : idsOf(x, out, at, depth + 1));
    else Object.keys(d).forEach(k => idsOf(d[k], out, at+'.'+k, depth + 1));
    return out; };
  const changedRecs = (a, b) => { const x = idsOf(a), y = idsOf(b); return new Set([...Object.keys(x), ...Object.keys(y)].filter(k => x[k] !== y[k])).size; };
  const changes = () => { if (!sb) return 0; const S = A.state();
    return SHARED.filter(k => !SYSTEM.includes(k) && mine(k)).reduce((n, k) => n + Math.max(1, changedRecs(base[k], S[k])), 0); };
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
  let maskedRead = null, newRead = null;
  // Only what changed: the server gets the version this device has of each area and leaves out the contents of the ones
  // that are the same (read_new_docs(), supabase/secure.sql). The check every 30 seconds used to download every area again.
  // Same rules about who may read what as read_docs(), which is used until that function is in the database.
  async function readNew(have){
    if (newRead !== false){
      const r = await sb.rpc('read_new_docs', {p_have:have});
      if (!r.error && Array.isArray(r.data)){ newRead = true; return r; }
      if (r.error && !/could not find the function|schema cache|does not exist/i.test(r.error.message || '')) return r;
      newRead = false;
    }
    return readDocs(SHARED);
  }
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
    const have = Object.fromEntries(SHARED.map(k => [k, ver[k] == null ? null : ver[k]]));
    const mark = epoch, {data, error} = await readNew(have);
    if (error) throw error;
    if (mark !== epoch) return false; // signed out while this was on its way: nothing goes back on the device
    // Someone taken off the team gets an empty answer, not an error: ask, and take the copy off this device if so.
    if (!(data || []).length && Object.keys(ver).length && await removedNow()) throw new Error('not-member');
    const S = A.state(); let changed = false; const remote = {};
    (data || []).forEach(row => remote[row.key] = row);
    for (const k of SHARED){
      const row = remote[k]; if (!row) continue;
      if (String(have[k]) === String(row.version)) continue; // the same (its contents were left out; 5 and "5" are the same version)
      if ((ver[k] == null ? null : ver[k]) !== have[k]) continue; // saved from here while this was on its way: this answer is older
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
  // Dec 24: a clock time that is too old (a phone that was offline since yesterday) or runs into another one no longer stops
  // the save. The database takes it out and puts it on the "waiting for an OK" list (secure.sql clock_keep). Show this device
  // the same thing, and say so.
  async function clockHeld(was, snap, mark){
    const S = A.state(), {data:row, error} = await readOne('shifts'); if (error || mark !== epoch || !row.data) return;
    if (!clockSay(was, snap, row.data)) return; // everything went straight in
    S.shifts = adopt(S.shifts, merge(snap, S.shifts, row.data)); base.shifts = clone(row.data); ver.shifts = row.version; IDB.put('shifts', base.shifts);
  }
  function clockSay(was, snap, there){
    const rows = (x, f) => Object.values((x && x[f]) || {}).flatMap(l => Array.isArray(l) ? l.filter(isObj) : []);
    const old = new Set(rows(was, 'punches').map(p => JSON.stringify(p))), sent = rows(snap, 'punches').filter(p => p.id != null && !old.has(JSON.stringify(p)));
    const known = new Set([...rows(was, 'pendOK'), ...rows(snap, 'pendOK')].map(o => o.id + '|' + o.in + '|' + o.out)), got = new Set(rows(there, 'punches').map(p => p.id));
    const waits = rows(there, 'pendOK').some(o => !o.done && !known.has(o.id + '|' + o.in + '|' + o.out) && sent.some(p => p.id === o.pu));
    if (!waits && !sent.some(p => !p.out && !got.has(p.id))) return false;
    // Dec 27: a clock-in the card is waiting on says it there (shifts.js confirmIn), once
    if (!(A.clockQuiet && sent.some(p => A.clockQuiet(p.id)))) toast(waits ? 'punch-wait' : 'punch-time-device'); // not there and not waiting: a start time still to come
    return true;
  }
  // Saves one area. save_doc_kept (supabase/secure.sql) also says when the shared copy is not what was sent, because the
  // database kept part of it as it was, and gives that copy back. Until the store's database has it, save_doc is used.
  let keptSave = null;
  async function saveArea(k, data, at){
    const args = {p_key:k, p_data:data, p_base:at};
    if (keptSave !== false){
      const r = await sb.rpc('save_doc_kept', args), v = !r.error && r.data && r.data.v;
      if (v){ keptSave = true; return {data:v, exact:true, there:r.data.kept && r.data.data ? {data:r.data.data, version:v} : null}; }
      if (r.error && !/could not find the function|schema cache|does not exist/i.test(r.error.message || '')) return r;
      keptSave = false;
    }
    return sb.rpc('save_doc', args);
  }
  // What only a manager's (3) or the owner's (4) sign-in can change. Put back by the database: say so, never leave "Removed"
  // or "Saved" standing. Everything else it changes (a stamp, a clock time waiting for an OK) is said where it is shown.
  const bySite = (d, keys) => Object.fromEntries(Object.entries(isObj(d) ? d : {}).filter(([, v]) => isObj(v)).map(([s, v]) => [s, keys.map(f => v[f])]));
  const LOCKED = {shifts:[['the schedule', 3, d => d.sched], ['the closed days', 3, d => d.closed], ['Opening alone', 3, d => d.openNote], ['who was out sick or off', 3, d => d.away], ['who is in charge today', 3, d => d.charge]],
    handbook:[['who to call when stuck', 3, d => bySite(d, ['stuck'])], ['the owner\'s limits', 4, d => bySite(d, ['away'])]],
    till:[['the drawer settings', 3, d => bySite(d.sites, ['float', 'cap', 'allow', 'mode'])], ['who was already trained', 4, d => d.vouched]],
    pay:[['the pay schedule', 4, d => d.period]]};
  function sayKept(k, was, sent, there){
    const role = RANK[A.loginRole || A.myRole] || 1, get = (f, d) => f(isObj(d) ? d : {});
    const L = (LOCKED[k] || []).filter(([, min, f]) => { if (role >= min) return false; const [b, l] = trim(get(f, was), get(f, sent)); if (empty(b) && (k !== 'shifts' || empty(l))) return false; // only added: a screen's starting values
      const [x, y] = trim(get(f, was), get(f, there)); return empty(x) && empty(y); });
    if (L.length) toast('Not changed: '+L.map(x => x[0]).join(' and ')+'. It takes '+(L.some(x => x[1] > 3) ? 'the owner' : 'a manager')+', signed in on their own phone.');
    return L.length > 0;
  }
  // fixp8 (p20): a screen can say what the server kept as it was (events.js: "Here" ticks, walk-ins): it sets detail.said
  const keptEv = (k, sent, there) => { const d = {k, sent, there, said:false}; try { document.dispatchEvent(new CustomEvent('ss-kept', {detail:d})); } catch(e){} return d.said; };
  async function push(){
    if (busy){ again = true; return busyDone; } busy = true;
    let sentAny = false, stuck = '', bad = '', turned = false, release; busyDone = new Promise(r => release = r);
    clearTimeout(timer); clearTimeout(retryT);
    try {
      await whenReady();
      const S = A.state(), punchFixed = {}, mark = epoch;
      for (const k of SHARED){
        if (mark !== epoch) return;
        // the same change made again after it was put back: put it back again, and say so again
        if (answered(k) && sayKept(k, base[k], S[k], base[k])){ S[k] = adopt(S[k], clone(base[k])); sentAny = true; }
        if (!mine(k)) continue;
        for (let tries = 0; tries < 4; tries++){
          status('Saving…');
          const snap = clone(S[k]);
          const {data:nv, error, exact, there} = await saveArea(k, snap, ver[k] || 0);
          if (mark !== epoch) return;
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
              const quiet = A.clockQuiet && Object.values(snap.punches || {}).some(l => Array.isArray(l) && l.some(p => p && A.clockQuiet(p.id)));
              if (!quiet) toast(/punch-time/.test(error.message) ? 'punch-time-device' : error.message); A.save(true); refresh(); continue;
            }
            S[k] = adopt(S[k], clone(row.data)); base[k] = clone(row.data); ver[k] = row.version; IDB.put(k, base[k]);
            toast(error.message); sentAny = true; break;
          }
          if (error && !/fetch|network|load failed|timed? ?out|jwt|auth|not-member/i.test(error.message || '') && error.code !== 'PGRST301'){
            // the database turned down this one area (a rule it checks): keep it here, say so, and still send the others
            bad = bad || (k + ': ' + error.message); break;
          }
          if (error) throw error;
          if (nv > 0){ const was = base[k]; ver[k] = nv; base[k] = snap; sentAny = true;
            const punched = k === 'shifts' && !same((was || {}).punches, snap.punches);
            if (there){ // what this device shows is what is there (anything typed since stays)
              S[k] = adopt(S[k], merge(snap, S[k], there.data)); base[k] = clone(there.data); keptAs[k] = {ver:nv, sent:snap}; const sk = sayKept(k, was, snap, there.data), ke = keptEv(k, snap, there.data); turned = turned || sk || ke; if (punched) clockSay(was || {}, snap, there.data); }
            IDB.put(k, base[k]);
            if (punched && !exact) await clockHeld(was || {}, snap, mark);
            break; }
          // someone else saved first: get theirs, merge, try again
          const {data:row, error:e2} = await readOne(k);
          if (e2) throw e2;
          if (mark !== epoch) return;
          S[k] = adopt(S[k], merge(base[k], S[k], row.data)); base[k] = clone(row.data); ver[k] = row.version; IDB.put(k, base[k]);
          if (tries === 3) stuck = k; // four people saving this area at the same moment: keep it here and try again shortly
        }
      }
      saveVer(); A.save(true);
      if (stuck) throw new Error('busy');
      if (bad){ console.error('Not saved: ' + bad); throw new Error(bad.replace(/^\w+: /, '')); }
      // Dec 27 anchor 9 (a03): not the bare word "Saved", which sat in the header above every Save button
      status(turned ? 'Sent, but the server kept part of it as it was. See the screen.' : '✓ Up to date'); retryIn = 0; if (sentAny) refresh(); // shows the ✓ Sent marks
      if (A.photoQueue) A.photoQueue.pump();
    } catch(e){
      if (/\bnot-member\b/.test(e.message || '') && await removedNow()) return;
      // Wave 10 (zv334 #4, council r127 E): a "rate limit" here is the sign-in server (Supabase Auth, per address), not
      // a limit on saves. Nothing is refused: say the change is kept on this device and wait a minute before sending again.
      const slow = /rate limit|too many requests|\b429\b/i.test(e.message || '');
      status(navigator.onLine === false ? 'Offline: changes are kept here and sync later' : slow ? 'Saved on this device. The server is busy, so sending waits a minute and goes by itself.' : 'Not synced yet: '+A.plain(e.message||'try again in a moment')+' Trying again by itself.', true);
      // try again by itself: 5 s, 10 s, 20 s ... up to every 2 minutes, until it goes through
      retryIn = Math.min(120000, Math.max(slow ? 60000 : 0, retryIn ? retryIn * 2 : 5000)); clearTimeout(retryT); retryT = setTimeout(() => { if (waiting()) push(); }, retryIn);
    }
    finally { busy = false; release(); if (again){ again = false; schedule(); } }
  }
  let wired = false;
  let retryIn = 0, retryT = null, busyDone = Promise.resolve();
  function schedule(){ clearTimeout(timer); timer = setTimeout(push, 1200); }

  // roles
  function applyRole(){
    const S = A.state(), mine = RANK[A.myRole] || 1, own = A.loginRole || A.myRole;
    // Jan 2 2027: on a slow start the last files were in before the server had said who this is, and the owner's own
    // level was wiped: Today read "You are viewing as Front desk". Not known yet: wait for init(). A wiped one comes back.
    if (!own) return;
    if (!RANK[S.tier] || RANK[S.tier] > (RANK[own] || 1)) S.tier = own; // on the store tablet shell.js (tapSync) lowers it further
    const ts = document.getElementById('tierSel'); if (!ts) return;
    [...ts.options].forEach(o => { if ((RANK[o.value] || 1) > mine) o.remove(); }); // anchor 10: not offered at all
  }
  const fill0 = A.fillSwitchers;
  A.fillSwitchers = function(){ fill0(); if (sb) applyRole(); };

  // ---------- this device's copy ----------
  // The shared areas are kept on the device so the app works offline. That copy comes off when someone signs out, when a
  // different person signs in here, when the app opens and nobody is signed in any more, and when the store's list says
  // this person is off the team. It never comes off because of bad wifi, a server problem, or a sign-in that only needs
  // renewing (see shell.js). Unsent changes are sent first, or kept aside for the same person; a removed person's are not.
  const WHO = 'shop-steady-who';
  let epoch = 0; // goes up each time the copy is taken off, so an answer still on its way can't put it back
  // What stays: how this device is set up (store tablet, help level, scanner), never what the store's people typed or read.
  const STAYS = new Set(['shop-steady-v1','shop-steady-sync','shop-steady-parked','shop-steady-photoq','shop-steady-kiosk','shop-steady-shared','shop-steady-store-name',
    'shop-steady-dev','shop-steady-scan','shop-steady-mode','shop-steady-helpwho','shop-steady-tips','shop-steady-fullapp','shop-steady-uses','shop-steady-keephelp','shop-steady-fadeoffer','shop-steady-alerts',
    'shop-steady-jot-first','shop-steady-learnthis-hide','shop-steady-setup-hidden','stube-store','stube-device','stube-quickstart-hidden','ss-stay-signed-in','ss-last-active',
    'ss-fillin-folded','ss-why-seen','ss-plancal-hidden','ss-heard-order','ss-sim','ss_region','ss-tablet-login','ss-demo-left']);
  // Read from Shopify or a receipt and never shared as an area, but still the store's numbers.
  const LOCAL = ['sales','receiptReads','receiptsLocal','ownrec','booksLocal','aiDemo','okDemo','bizDemo','papersDemo','shopify'];
  const pending = () => { try { return JSON.parse(localStorage.getItem('shop-steady-photoq') || '[]') || []; } catch(e){ return []; } };
  // Receipt photos: the ones still waiting to send stay (unless this person was removed), the rest come off.
  const dropPhotos = keep => clearStore('shop-steady-photos', 'p', keep);
  // Emptied, not deleted: another part of the app may have it open, and then a delete would wait forever.
  const clearStore = (name, store, keep) => new Promise(ok => { const t = setTimeout(ok, 3000), done = () => { clearTimeout(t); ok(); }; try {
    const r = indexedDB.open(name, 1); r.onupgradeneeded = () => r.result.createObjectStore(store); r.onerror = done;
    r.onsuccess = () => { const db = r.result, tx = db.transaction(store, 'readwrite'), st = tx.objectStore(store), q = st.getAllKeys();
      q.onsuccess = () => q.result.forEach(k => { if (!keep.includes(k) && !keep.includes(String(k))) st.delete(k); });
      tx.oncomplete = tx.onerror = tx.onabort = () => { db.close(); done(); }; }; } catch(e){ done(); } });
  async function forget(o){
    epoch++;
    const S = A.state();
    [...SHARED, ...LOCAL, 'catalog', 'loanready', 'kioskWho', 'tapId', 'ownTier'].forEach(k => { delete S[k]; });
    Object.assign(S, {inv:{}, exp:[], setup:{}, mods:{}}); // the empty shape a brand-new device starts with (shell.js fresh())
    ver = {}; base = {}; saveVer();
    if (o && o.drop) try { localStorage.removeItem('shop-steady-photoq'); } catch(e){}
    // Store facts, a talk not saved yet, half-typed requests with a customer's name and phone, notes to the owner...
    const off = st => { for (const k of A.storeKeys(st)) if (/^(ss[-_M]|shop-steady-|stube-)/.test(k) && !STAYS.has(k) && !(o && o.spare && /^(shop-steady-jot-link$|ss-needowner-draft)/.test(k)) && k !== 'shop-steady-demo' && k !== 'ss-idle-signed-out') try { st.removeItem(k); } catch(e){} };
    off(localStorage); try { off(sessionStorage); } catch(e){}
    A.save(true);
    try { if (IDB.db) (await IDB.db).close(); } catch(e){}
    IDB.db = null;
    await new Promise(ok => { try { const r = indexedDB.deleteDatabase('shop-steady-sync'); r.onsuccess = r.onerror = r.onblocked = () => ok(); } catch(e){ ok(); } });
    await dropPhotos(o && o.drop ? [] : pending());
    if (o && o.drop) await clearStore('shop-steady-count', 'kv', []); // the product list a removed person loaded
    A.demoLeft = false; try { localStorage.removeItem('ss-demo-left'); } catch(e){} // last: until here, closing the app halfway means start over
  }
  // Take this device's copy off. drop: this person was removed from the store, so their unsent changes go too; otherwise
  // only what they changed and had not sent is kept aside until the same person signs in here again.
  // Returns how many areas had unsent changes kept aside.
  let wiping = null;
  const wipe = o => wiping || (wiping = (async () => { try {
    let was = null; try { was = localStorage.getItem(WHO); } catch(e){}
    if (!sb) try { base = await IDB.all(); } catch(e){ base = {}; }
    const keep = !was || A.demoLeft || (o && o.drop) ? {} : unsent(); // what the old demo left (shell.js) is nobody's change
    await forget(o);
    if (was) setAside(was, keep, !!(o && o.drop));
    try { localStorage.removeItem(WHO); } catch(e){}
    return Object.keys(keep).length;
  } finally { wiping = null; } })());
  // Off the team? Only a clear "no" from the server counts, asked with a sign-in that is still good. Any error, a bad
  // connection or a run-out sign-in means "can't tell", and nothing is taken off.
  let removedDone = false;
  async function removedNow(){
    if (removedDone) return true;
    try { const s = await sb.auth.getSession(); if (!s || s.error || !s.data || !s.data.session) return false;
      const r = await sb.rpc('is_desk_member'); if (!r || r.error || r.data !== false) return false; } catch(e){ return false; }
    removedDone = true; if (A.removed) await A.removed(); return true;
  }
  // a short fingerprint of the email, so the device remembers whose copy it holds without keeping the address
  const tag = e => { let x = 5381; for (const c of String(e || '').toLowerCase()) x = ((x * 33) ^ c.charCodeAt(0)) >>> 0; return 'u' + x.toString(36); };

  // Who this person is and which areas their login may send. Asked once the connection works; if the app opened
  // offline (a reload with no wifi), it asks again before the first save goes out, so nothing waits for a reload.
  let ready = false;
  let unsureView = false;
  const ROLEKEY = 'shop-steady-role'; // last level the database gave this device's person, for opening offline
  async function init(){
    let r; try { r = await sb.rpc('my_role'); } catch(e){ r = {error:e}; }
    if (r.error){
      // offline: keep the level the database gave this person last time on this device, else staff screens
      let last = null; try { const x = JSON.parse(localStorage.getItem(ROLEKEY) || 'null'); if (x && x.who === tag(A.myEmail)){ last = x.role; if (x.id && !A.myPay) A.myPay = {id:x.id}; if (x.name && !A.myName) A.myName = x.name; } } catch(e){} // pass 2 (p05): who this login is (id and name only, never the pay), so Home keeps their clock card
      A.myRole = last || 'staff';
      if (!last && A.state().tier !== 'staff') unsureView = true;
      if (!last) toast('Could not check your access level yet. Showing staff screens until it connects.');
      applyRole(); throw r.error;
    }
    if (r.data == null && await removedNow()) throw new Error('not-member');
    A.myRole = r.data || 'staff';
    const role = A.loginRole || A.myRole;
    let before = null; try { const x = JSON.parse(localStorage.getItem(ROLEKEY) || 'null'); if (x && x.who === tag(A.myEmail)) before = x.role; } catch(e){}
    try { localStorage.setItem(ROLEKEY, JSON.stringify({who:tag(A.myEmail), role})); } catch(e){}
    // nothing private stays on a staff phone (only when the database really says staff, not on a network error)
    // moved up (an owner again): the screen stayed on the old level's view, with no way to tell
    // (the same after a slow first check of the level, which shows staff screens until it is known)
    if ((unsureView && A.state().tier === 'staff' || before && (RANK[role] || 1) > (RANK[before] || 1) && A.state().tier === before) && !A.state().tapId) A.state().tier = role;
    unsureView = false;
    const S = A.state(), off = role === 'owner' ? [] : role === 'manager' ? OWNER_ONLY.slice() : PRIVATE.concat(OWNER_ONLY);
    // Moved to a lower level since last time: also what this level reads without costs or other people's hours (it loads
    // again, masked), unless a change of their own is still waiting in it; and the facts, sales and photos kept here.
    if ((RANK[before] || 0) > (RANK[role] || 1)){
      if (role !== 'manager') ['gift','usedin'].concat(role === 'staff' ? ['shifts','inv','receiving','oneoff','intake'] : []).forEach(k => { if (ver[k] != null && same(S[k], base[k])) off.push(k); });
      if (role !== 'manager'){ LOCAL.forEach(k => { delete S[k]; }); try { localStorage.removeItem('shop-steady-facts'); } catch(e){} await dropPhotos(pending()); }
    }
    // Receipts someone below manager logged before they had a way out (taxlog.js handIn): in the shared tax area a manager checks them
    if (off.includes('exp')){ const had = new Set((base.exp || []).map(x => x.id)), L = (S.exp || []).filter(x => x && x.status === 'pending' && !had.has(x.id));
      if (L.length){ const t = S.tax = S.tax || {}, ids = new Set((t.exp || []).map(x => x.id)); t.exp = (t.exp || []).concat(L.filter(x => !ids.has(x.id))); } }
    if (off.length){ off.forEach(k => { delete S[k]; delete ver[k]; delete base[k]; }); if (!S.inv) S.inv = {}; if (!S.exp) S.exp = []; saveVer(); A.save(true); await IDB.del(off); }
    // Asked side by side: one at a time these were some 16 waits on the server before the first screen could show.
    // Nothing is read or sent until every answer is in (pull and push wait for `ready`).
    const answer = async fn => { try { const r = await sb.rpc(fn); return r.error ? null : r.data; } catch(e){ return null; } };
    const yes = async (fn, k) => { const g = await sb.rpc(fn, {k}); if (g.error && /fetch|network|load failed/i.test(g.error.message || '')) throw g.error; return !g.error && g.data === true; };
    const both = async (...asks) => (await Promise.all(asks)).every(Boolean);
    const gates = Promise.all([
      both(yes('private_doc', 'hr'), yes('private_doc', 'decisions')),
      yes('owner_doc', 'payroll'), yes('owner_doc', 'duties'),
      yes('private_doc', 'opps'), yes('private_doc', 'handmoney'), yes('private_doc', 'custmem'), yes('private_doc', 'compare'),
      both(yes('owner_doc', 'household'), yes('private_doc', 'household')),
      both(yes('owner_doc', 'loanready'), yes('private_doc', 'loanready')),
      yes('private_doc', 'stays'), yes('masked_doc', 'gift')]); // rental money waits for supabase/rentals.sql
    gates.catch(() => {}); // a lost connection is thrown where the answers are used, below
    [A.myName, A.mfa, A.myPay] = await Promise.all([answer('my_name'), answer('mfa_status'), answer('my_pay')]); // my_pay: this person's own pay rate, if a manager linked their sign-in on the Team screen
    try { localStorage.setItem(ROLEKEY, JSON.stringify({who:tag(A.myEmail), role, id:(A.myPay || {}).id, name:A.myName || undefined})); } catch(e){} // pass 2 (p05): for opening offline
    // Two-step sign-in required (supabase/secure.sql) but not finished on this login: the database treats it as staff.
    if (A.mfa && A.mfa.required && !A.mfa.done && (A.mfa.listed_role === 'owner' || A.mfa.listed_role === 'manager'))
      A.fixToast({msg:'Your '+A.tierName(A.mfa.listed_role)+' screens are locked until you turn on two-step sign-in for this login. It takes about 2 minutes.', fix:'#/safety', fixText:'Set it up'});
    [gateOk, ownerGateOk, dutiesOk, oppsOk, hmOk, cmOk, lateOk, hhOk, planOk, stOk, giftOk] = await gates;
    A.custmemShared = cmOk; A.plansShared = planOk && ownerGateOk;
    A.staysShared = stOk;
    applyRole(); ready = true;
  }
  const whenReady = async () => { if (!ready) await init(); };

  // Unsent changes of someone who signed out without a connection, kept aside when a different person signs in on
  // the same device (the store tablet), and put back when they sign in again. Never wiped.
  const PARK = 'shop-steady-parked';
  const parked = () => { try { return JSON.parse(localStorage.getItem(PARK) || '{}') || {}; } catch(e){ return {}; } };
  // Only what is different from the server's copy is kept: not a whole area full of other people's records. Left out on
  // both sides, a record reads as "nothing changed here", so the merge at the next sign-in takes the server's (merge()).
  const trim = (b, l, deep) => {
    if (same(b, l)) return [undefined, undefined];
    if (isObj(b) && isObj(l) && !(deep && Object.values(b).concat(Object.values(l)).some(v => v === null || typeof v !== 'object'))){
      const bb = {}, ll = {}; new Set([...Object.keys(b), ...Object.keys(l)]).forEach(k => { const [x, y] = trim(b[k], l[k], true); if (x !== undefined) bb[k] = x; if (y !== undefined) ll[k] = y; });
      return [bb, ll]; }
    if (Array.isArray(b) && Array.isArray(l) && b.every(isObj) && l.every(isObj)){
      const kb = keysOf(b), kl = keysOf(l), twice = k => k.startsWith('j:') && kb.concat(kl).includes(k.replace(/#\d+$/, '#2'));
      const inL = new Map(kl.map((k, i) => [k, l[i]])), inB = new Map(kb.map((k, i) => [k, b[i]]));
      return [b.filter((x, i) => twice(kb[i]) || !inL.has(kb[i]) || !same(x, inL.get(kb[i]))), l.filter((x, i) => twice(kl[i]) || !inB.has(kl[i]) || !same(x, inB.get(kl[i])))]; }
    return [b, l]; };
  const empty = x => x == null || (typeof x === 'object' && Object.values(x).every(empty)); // a screen's empty shapes are not a change
  function unsent(){
    const S = A.state(), keep = {};
    SHARED.forEach(k => { if (S[k] === undefined || same(S[k], base[k])) return;
      const [b, l] = trim(base[k], S[k]); if (empty(b) && empty(l)) return;
      keep[k] = {data:clone(l === undefined ? {} : l), base:clone(b), ver:ver[k] || 0, t:1}; });
    return keep;
  }
  function setAside(was, keep, drop){
    const all = parked(); if (drop) delete all[was]; else if (Object.keys(keep).length) all[was] = Object.assign(all[was] || {}, keep); else return true;
    try { localStorage.setItem(PARK, JSON.stringify(all)); return true; } catch(e){ return false; }
  }
  function unpark(me){
    const all = parked(), mine = all[me]; if (!mine) return 0;
    const S = A.state(); let n = 0;
    for (const k of Object.keys(mine)){ const x = mine[k]; if (!x || !SHARED.includes(k)) continue;
      // put it back as an unsent change made on top of the copy it was made from; the next pull merges it with today's.
      // Kept as changes only (t): -1 is never the server's version, so it always merges and never replaces the area.
      S[k] = x.data; base[k] = x.base; if (x.ver) ver[k] = x.t ? -1 : x.ver; else delete ver[k]; n++; }
    delete all[me]; try { localStorage.setItem(PARK, JSON.stringify(all)); } catch(e){}
    Object.keys(base).forEach(k => IDB.put(k, base[k])); saveVer(); A.save(true);
    return n;
  }

  async function start(client){
    sb = client; ready = false; removedDone = false;
    const me = tag(A.myEmail);
    try { base = await IDB.all(); } catch(e){ base = {}; }
    try {
      const was = localStorage.getItem(WHO);
      if (A.demoLeft) await forget({spare:!was}); // (nobody signed in here before: the Quick notes link and a note to the owner are this person's own) what the demo once left on this device (shell.js)
      if (was && was !== me){
        const keep = unsent(), n = Object.keys(keep).length;
        await forget();
        if (!setAside(was, keep)) toast('This device is full: the last person\'s unsent changes could not be kept aside.');
        else { toast('This device had another person\'s copy of the store. It was cleared before loading yours'+(n ? ' (their '+n+' unsent change'+(n === 1 ? ' is' : 's are')+' kept aside for their next sign-in here).' : '.')); }
      }
      localStorage.setItem(WHO, me);
    } catch(e){}
    try { if (unpark(me)) toast('Your changes from last time on this device are being sent now.'); } catch(e){}
    const who = document.getElementById('whoEmail');
    if (who && !statusEl){ statusEl = h('span',{class:'syncst','aria-live':'polite'},''); who.after(statusEl); }
    status('Connecting…');
    try { await init(); } catch(e){}
    applyRole();
    // The first screen shows as soon as the records are in; sending what waited on this device goes on behind it.
    try { status('Loading…'); await pull(true); push(); }
    catch(e){ status(/app_docs|save_doc|schema cache/.test(e.message||'') ? 'Shared saving is not set up yet' : 'Working offline for now: changes are kept here and sync later', true); }
    if (A.facts) A.facts.start(sb).catch(() => {}); // store facts have their own tables (facts.js, supabase/facts.sql)
    if (removedDone) return;
    A.onSave = schedule; // every later save also goes to the server (see save() in shell.js)
    // Every 30 seconds: pick up other people's changes, and send anything still waiting here (a save that failed on
    // bad wifi tries again by itself; it doesn't wait for the next edit).
    if (wired) return; wired = true; // a second sign-in without a reload keeps the same timers
    let roleAt = Date.now();
    // Moved to another level while the app stays open: asked again now and then, so private areas don't stay on the device.
    const recheck = async () => { if (busy || !ready || Date.now() - roleAt < 10 * 60e3) return; roleAt = Date.now();
      const r = await sb.rpc('my_role'); if (r.error || (r.data || 'staff') === A.loginRole) return;
      if (r.data == null && await removedNow()) return;
      ready = false; await init(); await pull(); A.fillSwitchers(); refresh(); };
    setInterval(() => { recheck().catch(() => {}); if (busy) return; if (document.visibilityState === 'visible') pull().then(() => waiting() && push()).catch(() => {}); else if (waiting()) push(); }, 30000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible'){ retryIn = 0; pull().then(() => push()).catch(() => {}); } else if (waiting()) push(); });
    window.addEventListener('online', () => { retryIn = 0; pull().then(() => push()).catch(() => push()); }); // pass 2 (p05): back online sends now, not after the long wait offline built up
    window.addEventListener('pagehide', () => { if (waiting()) push(); });
  }
  // is this record (by id) on the server's copy yet? Used for the ✓ Sent marks.
  const seenCache = {};
  function onServer(k, id){ const b = base[k]; if (!b) return false;
    if (!seenCache[k] || seenCache[k].v !== ver[k]) seenCache[k] = {v:ver[k], s:JSON.stringify(b)};
    return seenCache[k].s.includes('"id":"'+id+'"'); }
  window.addEventListener('offline', () => status('Offline: changes are kept here and sync later', true));
  // fixp9 (p20): areas: the parts with unsent changes (offline.js "Changes from earlier")
  A.sync = {waiting, changes, areas:() => sb ? SHARED.filter(k => !SYSTEM.includes(k) && mine(k)) : [], failing:() => !!lastErr, gateOk:()=>gateOk, oppsOk:()=>oppsOk, start, merge, mergeFirst, pull:() => pull(), push, onServer, forget, wipe, dropAside:email => setAside(tag(email), {}, true),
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
    const had = await hasLogin(email); if (had && had.role !== (role || 'staff')) return {error:hadSay(had), step:'login'};
    const {error} = await sb.rpc('set_member', {p_email:email, p_role:role || 'staff', p_name:String(name || '')});
    if (error) return {error:error.message, step:'login'};
    if (!had) addedBy(email);
    try { const r = await sb.functions.invoke('invite-member', {body:{email}});
      if (r.error) return {error:r.error.message || 'invite', step:'invite'};
      return {ok:true, existed:!!(r.data && r.data.existed)}; }
    catch(e){ return {error:String(e && e.message || e), step:'invite'}; }
  }
  // Round 56 (zv255, council r119 item 8): "send it from Supabase" meant nothing to an owner, and nobody could get in.
  // Plain words, Try again, and a message the owner can text them. The Supabase pointer sits behind a small line.
  const appUrl = () => A.storeLink(); // with the store code, so a new phone opens this store
  const inviteText = (email, name) => 'Hi'+(name ? ' '+String(name).split(' ')[0] : '')+', I added you to our store app.\n'
    +'1. Open this link: '+appUrl()+'\n2. Type this email: '+email+'\n3. Tap "Email me a sign-in code" and type the code from your email.\nSave the link on your home screen.'
    +(window.STUBE && window.STUBE.other ? '\nIf it ever asks for a store code, it is '+window.STUBE.code+'.' : '');
  function inviteTrouble(email, name, retry, onDone){
    const card = h('section',{class:'card soft invitetrouble',role:'alert','aria-label':'Invite did not go out'},
      // Wave 9 (zv325 #8, zv330 #3): one plain line and the copy button first; server words only in the "For whoever set up your app" fold.
      h('h2',null,'The invite email didn\'t go out'),
      // w23 (a01, a06): one plain line; the server detail is under Finish setup > For whoever set up your app
      h('p',null,'Copy this link and open it on the tablet instead, or send it to them. ', h('span',{class:'small muted'}, email+' is added. Nothing is lost.')),
      h('div',{class:'row'},
        h('button',{class:'btn sm',type:'button',onclick:e => A.copy(inviteText(email, name), e.target)},'Copy the invite link'),
        h('button',{class:'btn ghost sm',type:'button',onclick:async e => { e.target.disabled = true; const r = await (retry ? retry() : sendInvite(email)); e.target.disabled = false;
          if (r && r.ok){ card.remove(); if (kept && kept.el === card) kept = null; toast(r.existed ? 'They already have a login, so no email went out. They open the store\'s link, type their email and tap "Email me a sign-in code".' : 'Invite sent to '+email, {went:true}); } else toast('It still didn\'t go out. Copy the invite link and send it yourself.'); }},'Try the email again'),
        h('button',{class:'btn quiet sm',type:'button',onclick:() => { if (kept && kept.el === card) kept = null; card.remove(); if (onDone) onDone(); }}, onDone ? 'Go on' : 'Close')));
    return card;
  }
  (A.techNotes = A.techNotes || []).push({t:'When an invite email does not go out', body:() => h('p',{class:'small'},
    'The invite-member function did not answer. Check it is deployed, or invite the address under Authentication > Users. ', A.SUPA ? h('a',{href:A.SUPA.users(),target:'_blank',rel:'noopener'},'Open Users') : null)});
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
  // Round 4 (omar): Team still said "Owner" after a login was changed to manager here. The same person's card follows: the
  // one with this email, else the one with this name at the old level; for an owner (often no email on the card), else the
  // one owner card that is nobody else's. Which login it was is kept with pay, so changing it back finds the card again.
  function teamLevel(m, to, all){ const st = A.state(), pay = (st.pay = st.pay || {}).people = (st.pay.people || {}), em = String(m.email).toLowerCase(), others = (all || []).filter(x => x.email !== m.email);
    const mail = p => { const e = pay[p.id] || {}; return String(e.email || e.loginOf || '').toLowerCase(); }, one = L => (L.length === 1 ? L[0] : null);
    Object.values((st.shifts && st.shifts.team) || {}).forEach(L => { const on = (L || []).filter(p => !p.left), free = on.filter(p => !mail(p) && p.tier === m.role);
      const p = on.find(x => mail(x) === em) || one(free.filter(x => m.name && A.samePerson(x.n, m.name))) || (m.role === 'owner' ? one(free.filter(x => !others.some(o => o.name && A.samePerson(x.n, o.name)))) : null);
      if (p && p.tier !== to){ p.tier = to; delete p.role; if (!mail(p)) (pay[p.id] = pay[p.id] || {}).loginOf = em; } }); A.save(); }
  // A removed login: mark the person it was linked to on Team, so their leaving checklist ticks "Turn off their login".
  function loginOff(email){ try { const st = A.state(), pay = (st.pay && st.pay.people) || {}, em = String(email).toLowerCase(), d = A.isoDay(new Date());
    Object.values((st.shifts && st.shifts.team) || {}).forEach(L => (L || []).forEach(p => { const e = pay[p.id] || {};
      if (String(e.email || e.wasEmail || '').toLowerCase() === em){ p.loginOff = d;
        // Wave 3 (zv272): Team still said "Clocks in on own phone" after the login was removed here.
        if (String(e.email || '').toLowerCase() === em){ e.wasEmail = e.email; delete e.email; } } })); A.save(); } catch(e){} }
  // Who became what, and who lost their login (ozzie, bea: one owner made the other a manager with one pick, no word to either).
  // Kept in pay.setLog: only the owner can change it on the server, a manager can read it, and the owner's Changes shows it.
  const ownLog = e => { const s = A.state(); s.pay = s.pay || {}; const L = Array.isArray(s.pay.setLog) ? s.pay.setLog : [], top = L.filter(x => x && x.hireSite), rest = L.filter(x => !(x && x.hireSite));
    s.pay.setLog = top.concat(rest.slice(-40), [Object.assign({at:new Date().toISOString(), by:(A.me && A.me()) || A.myEmail || ''}, e)]).sort((a, b) => String(a.at).localeCompare(String(b.at))); A.save(); };
  A.ownLog = ownLog;
  const OWNLOSE = 'the owner\'s money screens, payroll setup, Team logins and the owner\'s settings';
  const isMe = email => String(email || '').toLowerCase() === String(A.myEmail || '').toLowerCase();
  const levelSay = (m, to) => { const n = m.name || m.email, T = NAMES()[to] || to;
    return isMe(m.email) ? 'You are an owner. Change yourself to '+T+'?\n\nYou lose '+OWNLOSE+'. You can\'t change this back yourself: another owner has to.'
      : n+' is an owner. Change them to '+T+'?\n\nThey lose '+OWNLOSE+', and can no longer make you or anyone else an owner.\n\n'+n+' sees a note about it on Today, and it is kept under Changes. If you own the store together, talk first.'; };
  const removeSay = m => m.role === 'owner' ? (m.name || m.email)+' is an owner. Remove '+m.email+'?\n\nThey lose everything here: they can\'t sign in at all, so the app can\'t show them a note. Tell them yourself. It is kept under Changes. If you own the store together, talk first.'
    : 'Remove '+m.email+'? They will not be able to sign in, and the tablet PIN on their Team card ends too, if the card has this email.';
  // The other side: someone who was an owner sees it on Today until they tap Got it. This device remembers they were an
  // owner; a manager's new device reads it from the record.
  const WASOWN = () => 'stube-was-owner:'+((window.STUBE && window.STUBE.code) || '')+':'+String(A.myEmail || '').toLowerCase(), lsGet = k => { try { return localStorage.getItem(k); } catch(e){ return null; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch(e){} };
  A.roleNote = () => { if (A.demo || !A.myEmail || !A.myRole || (A.whoNow && A.whoNow())) return null; const k = WASOWN();
    if (A.myRole === 'owner'){ if (lsGet(k) !== 'owner') lsSet(k, 'owner');
      // made an owner again after losing it: say so, once (round 4, omar)
      const mine = ((((A.state() || {}).pay || {}).setLog) || []).filter(x => x && x.login && isMe(x.login)), up = mine[mine.length - 1];
      if (!up || up.now !== 'owner' || up.was === 'owner' || !mine.some(x => x.was === 'owner') || lsGet(k+':back') === up.at || Date.now() - Date.parse(up.at) > 14*864e5) return null;
      return h('div',{class:'card soft rolenote',role:'note'}, h('h2',null,'You are an owner here again'), h('p',null, (up.by ? up.by+' changed it on '+day(up.at)+'.' : 'Another owner changed it.')+' You see everything again, and nothing was lost.'),
        h('button',{class:'btn sm',type:'button',onclick:() => { lsSet(k+':back', up.at); A.route(); }},'Got it')); }
    const e = ((((A.state() || {}).pay || {}).setLog) || []).filter(x => x && x.was === 'owner' && isMe(x.login) && x.now !== 'owner').pop(), seen = lsGet(k);
    if (seen !== 'owner' && !(e && seen !== e.at)) return null;
    return h('div',{class:'card soft rolenote',role:'note'}, h('h2',null,'You are now '+(NAMES()[A.myRole] || A.myRole)+' here, not an owner'),
      h('p',null, (e && e.by ? e.by+' changed it on '+day(e.at)+'.' : 'Another owner changed it.')+' You no longer see '+OWNLOSE+'. If you didn\'t expect this, talk to '+(e && e.by ? 'them' : 'the other owner')+': only an owner can change it back.'),
      h('button',{class:'btn sm',type:'button',onclick:() => { lsSet(k, e ? e.at : 'seen'); A.route(); }},'Got it')); };
  // fixw38 (a01): a Front desk login already made for the store tablet (named like "Store tablet"), for Store mode's
  // first step. Owner only (list_members checks); null when it can't tell.
  A.deskLogin = async () => { if (!sb) return null; try { const {data, error} = await sb.rpc('list_members'); if (error) return null;
    return (data || []).find(m => m.role === 'staff' && /tablet|front ?desk|counter|kiosk/i.test(String(m.name || '') + ' ' + String(m.email || ''))) || false; } catch(e){ return null; } };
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
      m.role === 'staff' && !onTeam && /tablet|front ?desk|counter|kiosk/i.test(m.name || '') ? h('p',{class:'muted tabletown'},'The store tablet\'s own login. Keep it while the tablet is in use.') :
      m.role !== 'owner' && !onTeam ? h('p',null, h('span',{class:'chip amber nomatch'},'Not on Team'), ' This login matches nobody on Team. If nobody uses it, remove it. If someone does, link it to them on Team.') :
      m.role === 'owner' && !onTeam && !me && A.viewOn('team') ? h('p',null, 'Not on Team yet, so they can\'t be put on the schedule or use the tablet. ', h('button',{class:'btn ghost sm addtoteam',type:'button',onclick:() => { A.teamPrefill({n:m.name, em:m.email, tier:m.role, from:'logins'}); location.hash = '#/team'; }},'Put them on Team')) : null,
      h('p',{class:'muted'}, (a ? 'Added by '+String(a.by).replace(' (sample)','')+' on '+day(a.at) : 'Added before the app kept track')+' · '+
        (me ? 'That is you, signed in now' : last ? 'Last clock-in from their phone: '+day(last) : 'No clock-in from their phone yet')));
  }
  function logins(v){
    v.append(head('Access · all locations', 'Team logins', 'Who can sign in, and at what level. Each person sees their own level and below. PINs for store mode are set under Team.'));
    if (A.demo || !sb){ v.append(h('div',{class:'card'}, h('p',null,'In the demo there are no real logins. Once you sign in, the owner adds people here and the app emails them an invite.'))); return; }
    if (A.myRole !== 'owner'){ v.append(A.needLevel('owner','Managing logins')); return; }
    const list = h('div',{class:'list'}, h('p',{class:'muted'},'Loading…'));
    // Sent here from Store mode: the tablet's own Front desk login (shifts.js ownLoginStep).
    const dr = A.loginDraft || {};
    if (dr.name) window.addEventListener('hashchange', function away(){ if (!/^#\/logins/.test(location.hash)){ A.loginDraft = null; window.removeEventListener('hashchange', away); } });
    const f = h('form',{class:'card grid'}, h('h2',null, dr.name ? 'A login for the store tablet' : 'Add someone'),
      dr.name ? h('p',{class:'small tabletloginhelp'},'Use an email you can open that nobody else signs in with. After you tap Add: sign out on the tablet, sign in there with this email and the code it gets. Store mode opens there: tap "Make this the store tablet". Keep the word "tablet" in the name.') : null,
      h('label',{class:'f'},'Name', h('input',{type:'text',name:'name',maxlength:'60',value:dr.name || null})),
      h('label',{class:'f'},'Email', h('input',{type:'email',name:'email',required:true,maxlength:'120',autocomplete:'off'})),
      h('label',{class:'f'},'Level', h('select',{name:'role'}, Object.entries(NAMES()).map(([k,t]) => h('option',{value:k,selected:k==='staff'},t)))),
      h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'invite',checked:true}), 'Email them an invite now'),
      h('button',{class:'btn',type:'submit'},'Add'));
    f.addEventListener('submit', async e => { e.preventDefault(); A.loginDraft = null; const d = new FormData(f), email = String(d.get('email')).trim().toLowerCase();
      const name = String(d.get('name')||'');
      { const had = await hasLogin(email); if (had) return toast(hadSay(had)); }
      if (!d.get('invite')){ const {error} = await sb.rpc('set_member', {p_email:email, p_role:String(d.get('role')), p_name:name}); if (error) return toast(error.message); addedBy(email); toast('Added'); return A.route(); }
      const r = await makeLogin({email, role:String(d.get('role')), name});
      if (r.step === 'login') return toast(r.error);
      A.route();
      if (r.ok) toast(r.existed ? 'Added. They already have a login, so no email went out. They open the store\'s link, type their email and tap "Email me a sign-in code".' : 'Added and invited');
      else showInviteTrouble(email, name); });
    v.append(f, h('div',{class:'card'}, h('h2',null,'People with access'), list));
    sb.rpc('list_members').then(({data, error}) => {
      if (error) return list.replaceChildren(h('p',{class:'msg err'}, error.message));
      list.replaceChildren(...(data || []).map(m => h('div',{class:'item'}, h('b',null, m.name || m.email), m.name ? h('span',{class:'small muted'}, m.email) : null,
        loginFacts(m),
        h('div',{class:'row'}, h('select',{'aria-label':'Level for '+m.email,onchange:async e=>{ const to = e.target.value, sel = e.target;
            if (m.role === 'owner' && data.filter(x => x.role === 'owner').length <= 1){ sel.value = m.role; return toast('The store always needs an owner. Make someone else the owner first.'); }
            if (m.role === 'owner' && !confirm(levelSay(m, to))){ sel.value = m.role; return toast('Nothing changed.'); }
            const {error} = await sb.rpc('set_member', {p_email:m.email, p_role:to, p_name:m.name}); if (!error) ownLog({href:'#/logins', login:m.email, was:m.role, now:to, t:(m.name || m.email)+'\'s sign-in: '+(NAMES()[m.role] || m.role)+' → '+(NAMES()[to] || to)});
            if (!error) teamLevel(m, to, data);
            toast(error ? error.message : 'Level changed'); A.route(); }},
            Object.entries(NAMES()).map(([k,t]) => h('option',{value:k,selected:k===m.role},t))),
          h('button',{class:'btn quiet sm',type:'button','aria-label':'Remove '+(m.name ? m.name+' ('+m.email+')' : m.email),onclick:async e=>{ if (m.role === 'owner' && data.filter(x => x.role === 'owner').length <= 1) return toast('The store always needs an owner. Make someone else the owner first.');
            if (!confirm(removeSay(m)+'\n\nDoor and alarm codes don\'t change by themselves. If this person may know any, change those too, on Door codes.')) return;
            // Wave 3 (zv272): the removal is saved on the server before "Removed" shows; until then the button says so.
            const b = e.currentTarget; b.disabled = true; b.textContent = 'Removing…';
            let error; try { ({error} = await sb.rpc('remove_member', {p_email:m.email})); } catch(x){ error = {message:'Could not reach the server. Check the internet and try again.'}; }
            if (error){ b.disabled = false; b.textContent = 'Remove'; return toast('Not removed: '+error.message); }
            ownLog({href:'#/logins', login:m.email, was:m.role, now:'', t:'Removed the sign-in of '+(m.name ? m.name+' ('+m.email+')' : m.email)+', who was '+(NAMES()[m.role] || m.role)}); loginOff(m.email); A.route();
            A.undoToast('Removed: '+m.email+' can no longer sign in. Their tablet PIN ends too, if their Team card has this email. Did they leave the store? Mark it on Team (This person left), and change any door or alarm code they may know (Door codes).', () => { location.hash = '#/team'; }, 15000, 'Open Team'); }},'Remove')))));
    });
  }
  A.register({id:'logins', name:'Team logins', what:'Who can sign in and at what level; invite people by email.', tiers:['owner'], views:{logins:{t:'Team logins', ic:'🔑', render:logins}}});
})();
