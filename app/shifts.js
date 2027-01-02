// Shifts and staff: team list with pay rates and personal PINs, a weekly schedule, store mode (a shared tablet
// that stays signed in and opens to a PIN pad), time clock, daily checklists, and timesheets with overtime.
// Patterns from Steady Shift's schedule.js and time.js, rewritten small for shops (no care-home rules).
// Signed in, PINs are checked by the database and never shared with phones (supabase/staff-safety.sql).
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, money, download, toCsv, isoDay, addDays, uid} = A;
  const S = () => A.state();
  const pad = n => String(n).padStart(2,'0');
  const DOW = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const tmin = t => { const [a,b] = String(t||'0:0').split(':').map(Number); return a*60+(b||0); };
  const tShort = t => { const m = tmin(t), hh = Math.floor(m/60), mm = m%60; return (hh%12||12)+(mm?':'+pad(mm):'')+(hh<12?'am':'pm'); };
  const shiftMin = s => { let d = tmin(s.end) - tmin(s.start); if (d <= 0) d += 1440; return d; };
  const hrs = m => Math.round(m/6)/10;
  const weekStart = iso => { const d = new Date(iso+'T12:00:00'); return addDays(iso, -d.getDay()); }; // workweek Sunday to Saturday
  const dayName = d => { const t = isoDay(new Date()); return d === t ? 'Today' : d === addDays(t,1) ? 'Tomorrow' : DOW[new Date(d+'T12:00:00').getDay()]+' '+A.fmtDate(d).replace(/, \d{4}$/,''); };
  const shiftText = s => dayName(s.date)+', '+tShort(s.start)+' to '+tShort(s.end);
  const OT_WEEK = 40; // federal FLSA and Wisconsin: 1.5x pay after 40 hours in a workweek
  // A punch is stored as a UTC time. Its day (and so its workweek) is the store's local day, not the UTC day,
  // or an evening clock-in after 6 PM in Wisconsin would land in the next day or the next week's overtime.
  const dayOf = iso => isoDay(new Date(iso));
  // Unpaid break minutes on a punch. Wisconsin (DWD 274.02): a break under 30 minutes is paid time, and an
  // unpaid meal break must really be taken, so each break is timed and only a break of 30 minutes or more comes off.
  // Older punches kept one total in brk (deducted only when 30 or more).
  const brkMin = (b, p) => { const e = Math.min(+new Date(b.e), p && p.out ? +new Date(p.out) : Infinity), st = Math.max(+new Date(b.s), p ? +new Date(p.in) : -Infinity);
    return Math.max(0, Math.round((e - st)/60000)); }; // only the part of a break inside the clocked-in time counts
  const unpaidMin = p => ((p.brk||0) >= 30 ? p.brk : 0) + (p.breaks||[]).filter(b => b.e).reduce((a,b) => a + (brkMin(b,p) >= 30 ? brkMin(b,p) : 0), 0);
  // A break that ends the very moment they clocked out: End break was never tapped, so its length isn't known (stress
  // test, Dec 24: 8 hours became 3). Pay waits until a manager types the real minutes or says it was that long.
  const brkOdd = p => !!p.out && !p.brkOk && (p.breaks||[]).some(b => b.e === p.out && brkMin(b, p) >= 30);
  const onBreak = p => (p.breaks||[]).find(b => !b.e);
  const MGR = ['manager','owner'];
  // Wave 6: on a shared device the person tapped in on "Who's working?" counts, not the login's level.
  // bossHere: what they may see and do here. isMgr: what they may also change, which takes a login the server saves it for.
  const bossHere = () => { const a = activeP(); return MGR.includes(a ? a.tier : S().tier); };
  const isMgr = () => bossHere() && !A.lowLogin();
  const phoneOnly = what => bossHere() && !isMgr() ? A.ownPhone(what) : null;

  // ---------- sample team and checklists, by business type ----------
  // fixw39 (anchor 27, a12): the bookstore opening step "Check messages and online orders" pointed at no online-orders
  // place; it is "Read the notes from the last shift" (the holds shelf is its own step above it)
  const CHECKLISTS = {
    bookstore: {open:['Get in and unlock (door code, key, and the alarm if the store has one: see Opening alone, just above)','Clock in on Today (or tap your PIN on the store tablet)','Count the cash drawer in on the Cash drawer screen','Lights, music and open sign on','Check the special-order and holds shelf','Straighten the front tables and new releases','Read the notes from the last shift'],
                close:['Last customer: tell them kindly the store closes in 10 minutes, then turn the sign to Closed','Count the drawer out on the Cash drawer screen (it says what stays and what goes in the deposit envelope)','Reshelve books left out','Note anything sold out for reordering','Tidy the register area','Lights off, doors locked (and the alarm set, if there is one)','Clock out (on your phone after you lock up is fine)']},
    retail:    {open:['Get in and unlock (door code, key, and the alarm if the store has one: see Opening alone, just above)','Clock in on Today (or tap your PIN on the store tablet)','Count the cash drawer in on the Cash drawer screen','Lights, music and open sign on','Walk the floor and face the shelves','Check online orders and holds'],
                close:['Last customer: tell them kindly the store closes in 10 minutes, then turn the sign to Closed','Count the drawer out on the Cash drawer screen (it says what stays and what goes in the deposit envelope)','Note low stock for reordering','Tidy the floor and fitting area','Lights off, doors locked (and the alarm set, if there is one)','Clock out (on your phone after you lock up is fine)']},
    cafe:      {open:['Count the cash drawer','Turn on and check equipment temperatures','Prep and date-label today\'s items','Restock cups, lids and napkins'],
                close:['Count the drawer','Clean and sanitize all surfaces and equipment','Log waste and low supplies','Lights off, doors locked']},
    services:  {open:['Check today\'s bookings and arrivals','Confirm rooms or spaces are ready','Check messages and reviews'],
                close:['Note supplies that are running low','Report anything that needs repair','Confirm tomorrow\'s arrivals have their instructions']}
  };
  const SEED_TEAM = {
    main:  [{n:'Alex (sample)', tier:'staff', rate:13.00, pin:'1111'}, {n:'Sam (sample)', tier:'staff', rate:13.50, pin:'2222'},
            {n:'Jordan (sample)', tier:'manager', rate:17.00, pin:'3333'}, {n:'Owner', tier:'owner', rate:0, pin:'9999'}],
    stays: [{n:'Riley (sample)', tier:'staff', rate:15.00, pin:'4444'}, {n:'Owner', tier:'owner', rate:0, pin:'9999'}]
  };
  async function hashPin(site, pin){
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('shop-steady:'+site+':'+pin));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
  }
  // Signed in, PINs are kept and checked by the database (supabase/staff-safety.sql): the shared schedule never
  // holds them, and wrong guesses lock out. The demo keeps salted fingerprints in this browser.
  const onServer = () => !A.demo && !!A.sb;
  // Wave 7 (zv305 #1): a manager reset the owner's PIN, then tapped in as the owner. Only the owner sets the owner's
  // PIN; a manager sets PINs below manager level, or their own. The owner hears of any manager's or owner's PIN change.
  function canPin(p){ const t = S().tier, me = activeP() || mePerson();
    if (t === 'owner') return true; if (!MGR.includes(t)) return false;
    return !MGR.includes(p.tier) || !!(me && me.id === p.id); }
  // Wave 11 (zv345 #1): 1111 was guessed first try. An easy PIN (same digit, a straight run, a pair again) is turned
  // down; the database does the same (supabase/pins.sql pin_weak).
  const weakPin = pin => /^(\d)\1+$/.test(pin) || /^(\d\d)\1+$/.test(pin) || /^(\d\d\d)\1$/.test(pin) || '01234567890'.includes(pin) || '09876543210'.includes(pin);
  const WEAK = 'That PIN is too easy to guess (like 1111, 1234 or 1212). Pick 4 to 6 mixed digits.';
  async function setPin(p, pin){ // 'ok', 'taken' or an error message
    if (!/^\d{4,6}$/.test(pin)) return 'Use 4 to 6 digits';
    if (weakPin(pin)) return WEAK;
    const known = team().includes(p); if (known && !canPin(p)) return 'Only the owner can change this PIN.';
    const r = await savePin(p, pin);
    if (r === 'ok' && known && MGR.includes(p.tier) && S().tier !== 'owner') teamNote('The PIN for '+p.n.replace(' (sample)','')+' ('+A.tierName(p.tier)+') was changed.');
    return r;
  }
  async function savePin(p, pin){
    // Wave 7 (zv306 #1): who set a PIN and when (never the PIN), for the owner's Changes list (changes.js)
    const said = () => { p.pinSet = {by:(A.me && A.me()) || S().tier, at:new Date().toISOString()}; return 'ok'; };
    if (!onServer()){ const hsh = await hashPin(S().site, pin); if (team().some(x => x !== p && x.pinHash === hsh)) return 'taken'; p.pinHash = hsh; delete p.pinWeak; return said(); }
    try { const {data, error} = await A.sb.rpc('set_pin', {p_site:S().site, p_person:p.id, p_pin:pin}); if (error) return error.message; return data === 'bad' ? 'Use 4 to 6 digits' : data === 'weak' ? WEAK : data === 'ok' ? said() : data; }
    catch(e){ return 'You need to be online to set a PIN'; }
  }
  // The database's own idea of this person's level, so a changed Team list can't open more on the tablet (shell.js
  // levelOf). undefined = an older database that can't say; null = it doesn't know this person's level.
  async function serverLevel(id){
    for (let i = 0; i < 2; i++){
      let r; try { r = await A.sb.rpc('check_pin_level', {p_site:S().site, p_person:id}); } catch(e){ r = {error:e}; }
      if (!r.error) return r.data || null;
      if (/could not find the function|schema cache|does not exist/i.test(r.error.message || '') || r.error.code === 'PGRST202') return undefined;
    }
    return null;
  }
  const tapIn = (p, lvl) => { S().kioskWho = {n:p.n, id:p.id, at:Date.now(), since:Date.now()}; if (lvl !== undefined) S().kioskWho.lvl = lvl; pinTap = p.id; };
  // Anchor 20 (a11): the tap-in this page saw a PIN for. "Not you?" is for a device left signed in (a reload, a tablet
  // someone walked away from), not for the person who just typed their own PIN.
  let pinTap = '';
  const leftOn = k => !!(k && k.id && pinTap !== k.id);
  // pick: the person whose name was tapped first. The database then counts wrong PINs against that name, so one person's
  // typing (or someone guessing) doesn't lock the clock for everybody. An older database has only the check without a name.
  // Wave 9 (zv327 #1, zv330 #1, council r126 F): a database without the check with a name (or with another shape of it)
  // answers with more than PGRST202, and every name tile said "needs internet". Now any answer from the server falls
  // back to the same check as "Someone else"; only a request that never reached the server stops here.
  const netFail = r => (typeof navigator !== 'undefined' && navigator.onLine === false) || r.status === 0 || r.error instanceof TypeError ||
    /failed to fetch|fetch failed|networkerror|network request|load failed|timed? ?out|aborted/i.test((r.error && r.error.message) || '');
  async function askPin(pin, pick){
    if (pick){ let r; try { r = await A.sb.rpc('check_pin', {p_site:S().site, p_pin:pin, p_person:pick.id}); } catch(e){ r = {error:e}; }
      if (!r.error || netFail(r)) return r; }
    return A.sb.rpc('check_pin', {p_site:S().site, p_pin:pin});
  }
  // Wave 11 (zv345 #1): the demo never locked. 5 wrong PINs for one name in 15 minutes lock it for 15 minutes here too
  // (the database does this when signed in), and the owner hears of it.
  const LOCKED = 'Too many tries. Ask a manager or wait 15 minutes.';
  const tries = n => n+(n === 1 ? ' try' : ' tries'); // fixw36 (a10): "1 tries left"
  // Dec 28 (security): the database now counts PINs typed with no name apart from tapped names (pins.sql), so a
  // passer-by's wrong PINs under "Someone else" never lock a name. The earlier device-side pause is gone.
  function lockNote(pick){ const t = 'Too many wrong PINs for '+pick.n.replace(' (sample)','')+' on the store tablet. That name waits 15 minutes.';
    if (onServer()) { if (A.pushOut) A.pushOut('team', 'Someone needs you to read this today', t, '#/team', 'owner'); } else teamNote(t); }
  function demoPin(p, pick, now){ const m = X().pinMiss = X().pinMiss || {}, k = pick ? pick.id : '-';
    m[k] = (m[k] || []).filter(t => now - t < 9e5);
    if (m[k].length >= 5) return {msg:LOCKED};
    if (p && (!pick || p.id === pick.id)) return null;
    m[k].push(now); A.save();
    if (m[k].length >= 5){ if (pick) lockNote(pick); return {msg:LOCKED}; }
    return {msg:'That PIN did not match.'+(m[k].length >= 3 ? ' '+tries(5 - m[k].length)+' left before a 15 minute wait.' : ' Try again.')}; }
  async function findByPin(pin, pick){ // {p, lvl} or {msg}
    if (!onServer()){ const hsh = await hashPin(S().site, pin), p = team().find(x => x.pinHash === hsh && !over(x));
      const no = demoPin(p, pick, Date.now()); if (no) return no;
      if (weakPin(pin)) p.pinWeak = true;
      return {p}; }
    let r; try { r = await askPin(pin, pick); } catch(e){ r = {error:e}; }
    if (r.error && netFail(r)) return {msg:'Could not check the PIN. The store tablet needs internet.'};
    if (r.error) return {msg:'Could not check the PIN: '+String(r.error.message || r.error.code || 'the store\'s database said no').slice(0, 80)+'. '+(pick ? 'Use Someone else, or ask a manager.' : 'Ask a manager.')};
    const d = r.data || {};
    if (d.locked && pick && 'id' in d) lockNote(pick); // this miss locked it ('id' is there only on the miss itself)
    if (d.locked) return {msg:'Too many tries'+(pick ? ' for '+pick.n.replace(' (sample)','').split(' ')[0] : '')+'. Ask a manager or wait '+Math.ceil(d.locked/60)+' minutes.'};
    const p = d.id && team().find(x => x.id === d.id && !over(x));
    return p ? {p, lvl:await serverLevel(p.id)} : {msg:'That PIN did not match.'+(d.left && d.left < 3 ? ' '+tries(d.left)+' left before a wait.' : ' Try again.')};
  }
  // Who has a PIN: ids, or null when it can't be checked (offline).
  // w31 (a06, a09): every screen reads PIN status from here (pinNow), so Today, Team, Timesheets and Tell agree.
  let pinsSeen = null, pinsAt = 0, pinsP = null; // the last answer from pinIds(), asked again after a minute
  const pinNow = p => !p ? null : !onServer() ? !!p.pinHash : pinsSeen ? pinsSeen.includes(p.id) : null;
  // Anchor 20 (a05, a09): a second call while the first is on its way waits for that answer (it said "can't tell" at once).
  const pinsFresh = () => { if (onServer() && Date.now() - pinsAt > 6e4){ pinsAt = Date.now(); pinsP = pinIds(); } return pinsP || Promise.resolve(pinsSeen); };
  // Anchor 20 (a05, a09): "(PIN since removed)" appeared on the redraw after a tap ("Ask Sam"), which read as if the tap
  // removed it. PIN words sit in a slot filled from pinNow now and again once the PIN list has come back, never by a tap.
  const pinPaint = s => { const p = s._p, k = s.dataset.k, no = pinNow(p) === false;
    // fixw37 (anchor 25, a09): "tablet PIN (no PIN set now)" read as if the punch had no PIN. A tablet punch always had
    // one, so it says the PIN was removed after.
    if (k === 'gone') s.textContent = no ? ' (PIN since removed)' : '';
    else s.replaceChildren(...(no && !reaches(p) && canPin(p) ? [pinOffer(p)] : [])); };
  const pinSlot = (p, k) => { if (!p) return null; const s = h('span',{class:'pinslot pin'+k,'data-k':k}); s._p = p; pinPaint(s); return s; };
  const pinsPaint = root => pinsFresh().then(() => (root || document).querySelectorAll('.pinslot').forEach(pinPaint));
  // Anchor 20 (a09): Sam had no PIN and no login, and the only way to set one was on Team. "Set a PIN for Sam" opens
  // the same PIN box (Team's) right there. A PIN only: never a password.
  const pinOffer = (p, host, label) => h('button',{class:'btn ghost sm pinoffer',type:'button','data-pid':p && p.id != null ? String(p.id) : '',onclick:e => { const b0 = e.currentTarget, at = host || (b0.closest('form') ? b0.closest('form').parentNode.closest('.item') : null) || b0.closest('.pinslot'); // never inside another form
    const was = at.querySelector('.pinbox'); if (was) return was.querySelector('input').focus();
    const b = pinBox(p, 'PIN set for ', () => { b.remove(); A.route(); }); at.append(b); b.querySelector('input').focus(); }}, label || 'Set a PIN for '+bareN(p.n).split(' ')[0]);
  // fixw36 (anchor 24, a09): Sam was put on the schedule with no PIN and no login, and nothing said he couldn't clock in.
  // One line with the PIN box right there: after a shift is saved, and on People and Team for anyone on this week's schedule.
  const noClockOne = p => { if (!p || p.tier === 'owner' || p.left || pinNow(p) !== false || (hasLogin(p) && phoneAllowed())) return null;
    const row = h('div',{class:'msg warn small noclockline','data-pid':p.id}, bareN(p.n).split(' ')[0]+' can\'t clock in yet (no PIN'+(hasLogin(p) ? '' : ', no login')+'). ');
    row.append(canPin(p) ? pinOffer(p, row, 'Set a PIN now') : h('span',{class:'muted'},'Ask the owner to set a PIN.')); return row; };
  // fixw38 (anchor 26, a09): next week too (a shift planned for next week said nothing), and on Schedule for the week shown
  const noClockSay = names => { const L = [...new Set(names)].map(n => person(n)).filter(p => p && p.tier !== 'owner' && !p.left && pinNow(p) === false && !(hasLogin(p) && phoneAllowed()));
    return L.length ? ' '+L.map(p => bareN(p.n).split(' ')[0]).join(', ')+' can\'t clock in yet (no PIN). Set a PIN under Planned hours on Schedule.' : ''; };
  function noClockWeek(wk, skip){ const box = h('div',{class:'noclockwk'}), from = wk && wk > today() ? wk : today(), end = addDays(wk || weekStart(today()), wk ? 7 : 14);
    const fill = () => { if (box.querySelector('.pinbox')) return; const names = [...new Set(sched().filter(s => s.who && s.who !== skip && s.date >= from && s.date < end).map(s => s.who))];
      box.replaceChildren(...names.map(n => noClockOne(person(n))).filter(Boolean)); };
    fill(); pinsFresh().then(fill); return box; }
  A.noClockWeek = () => (ready2() && isMgr() ? noClockWeek() : null);
  // fixw37 (anchor 25, a08): a shift given (Give to, or a cover) to someone who can't clock in said nothing there. The
  // line shows on that shift, filled in once the PIN list is back.
  let gaveId = null;
  const noClockLate = p => { const box = h('div',{class:'noclockgave'}), fill = () => { if (!box.querySelector('.pinbox')) box.replaceChildren(...[noClockOne(p)].filter(Boolean)); };
    fill(); pinsFresh().then(fill); return box; };
  async function pinIds(){ const ids = await pinWho(); if (ids) pinsSeen = ids; return ids; }
  async function pinWho(){
    if (!onServer()) return team().filter(p => p.pinHash && !p.left).map(p => p.id);
    // pins_who answers every team member. The older pins_set answers managers only, and tells a Front desk login
    // "nobody", which is not true: that reads as "can't tell" here, never as "PINs are not set up".
    try { const r = await A.sb.rpc('pins_who', {p_site:S().site});
      if (!r.error && r.data && typeof r.data === 'object') return Array.isArray(r.data) ? r.data : Object.keys(r.data).filter(k => r.data[k]);
      const q = await A.sb.rpc('pins_set', {p_site:S().site}), ids = q.error ? null : q.data || [];
      return ids && !ids.length && !MGR.includes(A.loginRole) ? null : ids; } catch(e){ return null; }
  }
  // The signed-in login is a manager or the owner (not just a "View as" level).
  const realMgr = () => onServer() && MGR.includes(A.myRole) && isMgr();
  function seedShifts(site, team){
    const out = [], w0 = weekStart(isoDay(new Date()));
    const people = team.filter(p => p.tier !== 'owner');
    for (let w = -1; w <= 1; w++) for (let i = 2; i <= 6; i++){ // Tuesday to Saturday, like a typical small shop
      const date = addDays(w0, w*7+i);
      if (site === 'main'){
        out.push({id:uid(), date, start:'10:00', end:'15:00', who:people[i%2].n});
        out.push({id:uid(), date, start:'14:00', end:'19:00', who:people[(i+1)%2].n});
        if (i === 6) out.push({id:uid(), date, start:'10:00', end:'18:00', who:people[2].n});
      } else if (i === 3 || i === 6) out.push({id:uid(), date, start:'11:00', end:'14:00', who:people[0].n});
    }
    return out;
  }
  let ready = null;
  function ensure(){ // builds the sample team once per browser; PINs are hashed before saving
    const s = S();
    if (s.shifts && s.shifts.v === 1) return Promise.resolve(s.shifts);
    if (ready) return ready;
    ready = (async () => {
      const team = {}, sched = {};
      for (const site in SEED_TEAM){
        team[site] = []; sched[site] = [];
        if (!A.demo) continue; // signed in: the real team is added on the Team screen, never the sample people
        for (const p of SEED_TEAM[site]) team[site].push({id:uid(), n:p.n, tier:p.tier, rate:p.rate, pinHash:await hashPin(site, p.pin), pinWeak:true}); // sample PINs are all easy
        sched[site] = seedShifts(site, SEED_TEAM[site]);
      }
      // Demo: the shifts already worked this week and last show as clock punches, so hours and labor aren't all zero.
      const punches = {};
      if (A.demo) for (const site in sched){ const today = isoDay(new Date());
        punches[site] = sched[site].filter(x => x.date < today).map(x => { const per = team[site].find(p => p.n === x.who);
          return {id:uid(), pid:per && per.id, who:x.who, in:new Date(x.date+'T'+x.start+':00').toISOString(), out:new Date(x.date+'T'+x.end+':00').toISOString(), brk:0, via:'sample'}; }); }
      s.shifts = {v:1, team, sched, punches, checks:{}, lists:{}, published:{}};
      A.save(); ready = null; return s.shifts;
    })();
    return ready;
  }
  // fixp10 (security read v453): a brand-new store's shifts area can come from the server before the team list exists (only a
  // note or the owner's opening facts in it). team()/sched()/punches() read x.team[site] and threw, so staff opening I need
  // the owner got an empty page. The lists that are missing start empty here (before the area exists at all: an empty
  // one that isn't kept, so nothing is saved over what the server sends).
  const X = () => { const x = S().shifts && typeof S().shifts === 'object' ? S().shifts : {v:0}; ['team','sched','punches','checks','lists'].forEach(k => { if (!x[k] || typeof x[k] !== 'object' || Array.isArray(x[k])) x[k] = {}; }); movePay(x); dropPins(x); return x; };
  function dropPins(x){ if (!onServer() || !x || !x.team) return; for (const site in x.team) (x.team[site]||[]).forEach(p => { if ('pinHash' in p) delete p.pinHash; }); }
  // ---------- pay rates live apart from the team list ----------
  // 'pay' is a shared area only a store manager or the owner can read (supabase/private-areas.sql), so staff phones
  // never receive anyone's rate. Each person still sees their own: the database matches their sign-in email.
  // pay = {people:{<team id>:{rate, email}}}. Older copies kept rate on the team list; a manager's device moves it.
  const PAY = () => { const s = S(); s.pay = s.pay || {}; s.pay.people = s.pay.people || {}; return s.pay; };
  function movePay(x){
    if (!x || !x.team || !(!A.myRole || MGR.includes(A.myRole))) return;
    for (const site in x.team) (x.team[site]||[]).forEach(p => { if (p.rate === undefined) return;
      const e = PAY().people[p.id] = PAY().people[p.id] || {}; if (e.rate == null) e.rate = p.rate; delete p.rate; });
  }
  const payOf = p => (p && PAY().people[p.id]) || {};
  const rateOf = p => A.rateOn(p, today()); // the rate in force today (a raise can start later: A.rateOn, shell.js)
  // Wave 7 (zv306 #1): a pay rate change keeps who, when and the old rate (pay stays manager and owner only).
  const setPay = (p, k, val) => { const e = PAY().people[p.id] = PAY().people[p.id] || {};
    if (k === 'rate' && e.rate != null && +e.rate !== +val) (e.log = e.log || []).unshift({at:new Date().toISOString(), by:(A.me && A.me()) || S().tier, was:e.rate, now:val}), e.log.splice(20);
    e[k] = val; };
  // Wave 11 (zv346 #1): pay below the minimum asks first. $7.25 is the federal minimum (and Wisconsin's); Wisconsin
  // allows $5.90 as the opportunity wage, under 20 and the first 90 days (DWD; docs/improve/labor-sources.md).
  // Returns null if the owner says no, else {opp:first day of full pay} or {}.
  const MINW = 7.25, OPPW = 5.9;
  // fixw32 (a04): someone who gets tips ("Gets tips" on Change pay) may be paid a tipped wage: federal $2.13, Wisconsin
  // $2.33 (DWD), if wage + tips reach $7.25 an hour. Other states: we don't have their figure, so "check".
  function payOk(rate, nm, start, tipped){
    if (!(rate > 0)) return {};
    if (rate >= MINW){ // at or over the federal minimum: under the store's own state's, where we have read it (facts.js)
      const m = A.stateMinWage ? A.stateMinWage('', start > today() ? start : today()) : null;
      if (tipped || !m || !(m.r > rate)) return {};
      return confirm(money(rate)+'/h is below '+m.label+'\'s minimum wage of '+money(m.r)+'. '+(A.minWageNote() ? A.minWageNote()+' ' : '')+'Some teens, new hires or people who get tips may be paid less: check with '+A.laborOffice().name+'. '+'Save it anyway?') ? {} : null; }
    const wi = A.taxState && A.taxState().wi, until = addDays(start || today(), 90);
    // Wisconsin: $2.13 only as the tipped opportunity wage (under 20, first 90 days), else $2.33
    if (tipped && rate >= 2.13) return confirm('Tipped wage: '+money(rate)+'/h is allowed '+(!wi ? 'federally (at least $2.13/h)' : rate >= 2.33 ? 'in Wisconsin (at least $2.33/h)'
      : 'in Wisconsin only for someone under 20 in their first 90 days; otherwise at least $2.33/h')
      +' if '+nm+'\'s wage + tips reach $7.25 an hour'+(wi ? ' over the pay period' : ' each week')+'; if not, you pay the difference.'+(wi ? '' : ' Some states require more: check your state\'s tipped wage.')+' Save it?') ? {} : null;
    if (wi && rate >= OPPW) return confirm(money(rate)+'/h is below the $7.25 minimum wage. Wisconsin allows it only as the opportunity wage: under 20, in the first 90 days. Is '+nm+' under 20 and new? Then pay at least $7.25 from '+A.fmtDate(until)+', or sooner if they turn 20.') ? {opp:until} : null;
    return confirm(money(rate)+'/h is below the federal minimum wage of $7.25'+(wi ? '' : ', and many states set a higher one')+'. Save it anyway?') ? {} : null;
  }
  // Dec 28 (a09): from: the first day the new rate counts. '' (a first rate, a new person): every day. The old rate moves
  // into hist as from '' the first time, so weeks already worked keep it. A later planned change is replaced.
  const histOf = e => Array.isArray(e.hist) && e.hist.length ? e.hist : e.rate != null && +e.rate > 0 ? [{rate:+e.rate, from:''}] : [];
  const setRate = (p, rate, ok, from) => { const e = PAY().people[p.id] = PAY().people[p.id] || {}, L = histOf(e);
    e.hist = !from || !L.length ? [{rate:+rate, from:''}] : L.filter(x => (x.from || '') < from).concat({rate:+rate, from});
    if (e.hist[0].from) e.hist.unshift({rate:L.length ? L[0].rate : +rate, from:''});
    setPay(p, 'rate', +rate); if (from && e.log && e.log[0] && e.log[0].now === +rate && !e.log[0].from) e.log[0].from = from;
    if (ok && ok.opp) setPay(p, 'oppUntil', ok.opp); else delete payOf(p).oppUntil; };
  const oppLeft = p => { const u = payOf(p).oppUntil; return u && rateOf(p) < MINW && !p.left ? u : ''; };
  const team = () => (X().team[S().site] = X().team[S().site] || []);
  const sched = () => (X().sched[S().site] = X().sched[S().site] || []);
  // Wave 10 (zv332 #4): shift adds and removes, for Changes (inbox.js). The newest 200 per location.
  // w24: k and id (add, cover, give, rm, time) let "Add today's changes" group the lines and drop a shift added then removed
  const schedLog = (t, k, id) => { const x = X(); x.log = x.log || {}; const l = (x.log[S().site] = x.log[S().site] || []); l.unshift(Object.assign({at:new Date().toISOString(), by:A.me && A.me(), t}, k ? {k, id} : {})); l.splice(200); };
  const punches = () => (X().punches[S().site] = X().punches[S().site] || []);
  // Opening and closing lists are store routines (facts.js, table store_routines) once supabase/facts.sql has run:
  // the same rows the training database, the handbook and June read. Before that, the list saved here.
  // theo 033: one opening job taught as a how-to used to become the whole list (Opening 0/1, Closing 0/0). While the saved
  // opening and closing jobs are only taught how-tos (they carry steps; a list line doesn't), the starter list stays and they join it.
  const startLists = () => X().lists[S().site] || A.btype().checklists || CHECKLISTS[A.site().type] || CHECKLISTS[A.btype().base] || CHECKLISTS.retail;
  const taughtOnly = () => { if (!A.facts || !A.facts.routines) return false; const L = A.facts.routines({all:true}).filter(r => r.when === 'open' || r.when === 'close');
    return L.length > 0 && L.every(r => (r.steps || []).length); };
  const baseLists = () => { if (taughtOnly()){ const L = startLists(), mix = p => { const b = (L[p] || []).slice(), low = b.map(t => t.toLowerCase()); return b.concat((A.facts.checklist(p) || []).filter(t => !low.includes(String(t).toLowerCase()))); }; return {open:mix('open'), close:mix('close')}; }
    const f = A.facts && A.facts.checklist('open'); if (f && (f.length || (A.facts.checklist('close') || []).length)) return {open:f, close:A.facts.checklist('close') || []};
    return startLists(); };
  // w31 (a06): a store with no register sending sales in gets "Type today's register total" last on the closing list
  // (managers and the owner, who can type sales). It ticks itself when today's sales are saved. Never saved into the
  // store's own list (the editor reads baseLists), and added last so no other step's tick moves.
  const REG_STEP = 'Type today\'s register total on Today\'s sales', REG_RE = /register total/i;
  const regStep = () => isMgr() && !(A.books && A.books.notOpenYet && A.books.notOpenYet()) && !!(A.daySales && A.daySales.noSync && A.daySales.noSync());
  const lists = () => { const L = baseLists(); if (!regStep() || (L.close || []).some(t => REG_RE.test(t) || /\b(type|enter)\b.*\bsales\b/i.test(t))) return L;
    return {open:L.open || [], close:(L.close || []).concat([REG_STEP])}; };
  // The register step is the owner's and managers' own, so it is never in the counts: staff saw 7 steps and the owner 8.
  const ownStep = t => t === REG_STEP && !(baseLists().close || []).includes(t);
  const lowHere = () => onServer() && !!A.lowLogin && A.lowLogin();
  const person = n => team().find(p => p.n === n);
  // Round 56 (zv258, council r119 item 9): someone who left stays on the list (their punches and pay are history),
  // greyed and marked "Left <date>", but out of every list of people working now.
  // Wave 2 (zv264; council r120 item 15): someone leaving keeps working through their last day (p.leaving), and is
  // treated as gone the day after, even before a manager's device has ended their login (leavingSweep).
  const over = p => !!(p.left || (p.leaving && p.leaving < isoDay(new Date())));
  const active = () => team().filter(p => !over(p));
  const whoAmI = () => { // in the test version, "View as" picks a sample person of that tier
    const t = active().find(p => p.tier === S().tier) || active()[0]; return t ? t.n : '';
  };
  // The signed-in person's own name on the team list (linked on the Team screen), else the sample person for this level.
  // Wave 6 (zv293): on a shared device, the person tapped in on "Who's working?" (their name and PIN).
  const activeP = () => { if (!sharedDevice()) return null; const k = A.whoNow(); return k ? team().find(x => x.id === k.id) || person(k.n) || null : null; };
  const meName = () => { const a = activeP(); if (a) return a.n; if (A.myRole && sharedDevice()) return A.me(); /* nobody tapped in: not the login's name */ const me = A.myRole && A.myPay && team().find(p => p.id === A.myPay.id); return me ? me.n : loginName(); };
  // A real login nobody linked on Team (the store tablet's own one, or a new person's) was taken for the first person of its
  // level, so the tablet signed Jo's opening steps as Sam. It is the team name that matches the login's name, or the login's name.
  const loginName = () => { if (!onServer() || !A.myRole || exampleShift()) return whoAmI();
    const same = active().filter(p => A.samePerson(p.n, A.me())), own = A.myRole === 'owner' ? active().filter(p => p.tier === 'owner') : [];
    return same.length === 1 ? same[0].n : own.length === 1 ? own[0].n : A.me(); };
  // The login made for the store tablet (Store mode's steps say a name like "Store tablet"), not one of a person on Team.
  A.tabletLogin = () => onServer() && A.loginRole === 'staff' && !(A.myPay && A.myPay.id)
    && /tablet|front ?desk|counter|kiosk/i.test(/@/.test(A.myName || '@') ? String(A.myEmail || '').split('@')[0] : A.myName)
    && !(S().shifts && S().shifts.v === 1 && active().some(p => A.samePerson(p.n, A.myName)));
  // Wave 4 (zv286): previewing a lower level ("View as") shows a sample person's shift: say it's an example, not yours.
  const exampleShift = () => !!(A.previewFrom && A.previewFrom() && !(A.myRole && A.myPay && team().some(p => p.id === A.myPay.id)));
  const shiftLabel = () => exampleShift() ? 'Example: a '+String(A.tierName(S().tier)).toLowerCase()+' person\'s shift: ' : null;
  const mine = (pu, per) => per && (pu.pid ? pu.pid === per.id : pu.who === per.n);
  const openPunch = per => punches().find(pu => !pu.out && !notOff(pu) && mine(pu, per));

  // ---------- clocking in and out, the same for the store tablet (PIN) and a person's own phone ----------
  // via: 'tablet' (PIN on a shared device) or 'phone' (their own signed-in login, no PIN). Both are kept on the
  // punch with the login's email, so timesheets show how each time was recorded.
  const clockT = iso => A.clockAt(iso);
  // fixw36 (anchor 24, a08): a clock-in on a signed-in back-room tablet read "📱 own phone". The kind of device is kept too.
  const devKind = () => { const ua = navigator.userAgent || '';
    if (/iPad|Tablet/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet';
    return /Mobi|iPhone|Android/i.test(ua) ? 'phone' : 'computer'; };
  const stamp = via => Object.assign({via, by:(!A.demo && A.myEmail) || null}, via === 'phone' ? {dev:devKind()} : {});
  // Doing the real thing ticks its checklist step (bot playtest round 2, Dec 10: clocked in and counted in, but the
  // opening list still showed both undone). Only a step that isn't ticked yet; the person keeps the credit.
  // The closing list's "Clock out" is the closer's. Jo leaving at midday (or while Sam was still on) ticked it under Jo's name.
  // It ticks for the last one out, in the closing part of the day or once someone began the closing list by hand.
  // Jan 2027: on a fresh list at 2 PM Jo left before Sam came on, and Sam's list said "Clock out" was done by Jo. With posted
  // hours it is the last hour before closing (or after); and the tick comes off as soon as anyone is on the clock again.
  const closeSoon = () => { const h0 = A.handbook && A.handbook.todayHours && A.handbook.todayHours(), n = new Date();
    return h0 && h0.close > h0.open ? n.getHours()*60 + n.getMinutes() >= h0.close - 60 : partNow() === 'close'; };
  const outTickOff = () => { const done = X().checks[S().site+':'+today()]; if (!done || !punches().some(p => !p.out && !notOff(p) && !staleOpen(p))) return false;
    const ks = Object.keys(done).filter(k => k.startsWith('close') && done[k] && done[k].auto && /\bclock out\b/i.test(done[k].t || '')); ks.forEach(k => { delete done[k]; }); return ks.length > 0; };
  const closerOut = done => !punches().some(p => !p.out && !notOff(p) && !staleOpen(p))
    && (closeSoon() || !(lists().open || []).length || Object.keys(done).some(k => k.startsWith('close') && done[k] && !done[k].auto));
  function autoTick(part, re, who, more){ // more: kept on the tick ({fix:true}: a time fix sent, anchor 10)
    try { const key = S().site+':'+today(), steps = lists()[part] || [], i = steps.findIndex(t => re.test(t));
      if (i < 0) return; const done = X().checks[key] = X().checks[key] || {};
      if (part === 'close' && !more && /\bclock out\b/i.test(steps[i]) && !closerOut(done)) return;
      if (!tickId(done, part, i)) done[freeId(done, part, i)] = Object.assign({t:steps[i], by:who, at:new Date().toISOString(), photo:null, auto:true}, more); } catch(e){ console.error(e); }
  }
  A.autoTick = autoTick;
  function clockIn(per, via){
    if (openPunch(per)) return 'You are already clocked in.';
    clearTimeout(stopToastT); if (A.toastDone) A.toastDone('stopsent');
    punches().push(Object.assign({id:uid(), pid:per.id, who:per.n, in:new Date().toISOString(), out:null, brk:0}, stamp(via)));
    // Wave 2 (zv267): clocking in at 8:46 PM ticked the Opening list. Clock-in credits it only in the opening part of the
    // day (before 2 PM, as the checklist shows it) or when the store has no closing list. (A closing count: till.js.)
    if (partNow() === 'open' || !(lists().close || []).length) autoTick('open', /\bclock in\b/i, per.n);
    outTickOff();
    if (A.offline) A.offline.label('Clock-in'); A.save(); return '';
  }
  // Wave 3 (zv274, council r121 #2): with your drawer still counted in, Clock out asks first (DRAWER) instead of
  // blocking; "Clock out anyway" (anyway) goes ahead and marks the drawer, so Today says it is still open.
  function clockOut(per, via, anyway){
    const open = openPunch(per); if (!open) return 'You are not clocked in.';
    if (staleOpen(open)) return 'Your clock-in from '+sinceText(open)+' is still open. Pick when you stopped on the clock card, and it goes to the owner.';
    const self = via === 'phone', holds = A.tillHolds && A.tillHolds(per.n, self) && per.tier !== 'owner';
    if (holds && !anyway) return DRAWER;
    leftNote(per, self); if (holds) A.tillLeftOpen(per.n, self);
    const now = new Date().toISOString(), b = onBreak(open); if (b) b.e = now;
    open.out = now; open.outVia = via; if (!A.demo && A.myEmail) open.outBy = A.myEmail; autoTick('close', /\bclock out\b/i, per.n); if (A.offline) A.offline.label('Clock-out'); A.save();
    // Wave 4 (zv284): on a shared device, My schedule and pay stayed open for the next person after a clock out.
    return '';
  }
  const DRAWER = 'DRAWER';
  // Dec 27 (a11): a clock-out with a refund still waiting on the owner (customer waiting), or as the closer with the closing
  // list not started, said nothing. One line after the clock-out, with links. It never stops the clock-out.
  // Dec 27 anchor 9 (a11): also a closing list only part done, and this person's drawer not counted out yet.
  let leftOpen = null; // {id, at, rf, close, drawer}
  function leftNote(per, self){ const rf = !!(A.refundWaiting && A.refundWaiting(per.n)), c = checkCount('close');
    const closer = partNow() === 'close' && closesNow(per) && !punches().some(p => !p.out && p.pid !== per.id && !staleOpen(p));
    const close = !!(closer && c.total && c.done < c.total), drawer = !!(A.tillHolds && A.tillHolds(per.n, self));
    // Dec 27 anchor 13 (a11): opening steps not touched at all, with nobody else on: one line, never a stop
    const o = checkCount('open'), alone = !punches().some(p => !p.out && p.pid !== per.id && !staleOpen(p));
    const opn = partNow() === 'open' && alone && o.total && !o.done ? o.total : 0;
    // Dec 27 (a11): the last one out at closing, with someone else's drawer still not counted out: one line, never a stop
    const dOther = !drawer && partNow() === 'close' && alone && !!(A.tillOpenAny && A.tillOpenAny());
    leftOpen = rf || close || drawer || opn || dOther ? {id:per.id, at:Date.now(), rf, close, drawer, self, opn, dOther} : null; }
  const leftFor = per => leftOpen && per && leftOpen.id === per.id && Date.now() - leftOpen.at < 30*6e4 && !openPunch(per) ? leftOpen : null;
  const closeTxt = () => { const c = checkCount('close'); return c.done < c.total ? 'closing checklist '+c.done+'/'+c.total : ''; };
  const drawerOpen = (L, per) => !!(L.drawer && A.tillHolds && A.tillHolds(per.n, L.self)); // not once someone counts it out
  const opnTxt = L => { const o = L && L.opn ? checkCount('open') : null; return o && !o.done ? (o.total - o.done)+' step'+(o.total - o.done > 1 ? 's' : '')+' not done' : ''; };
  const dOtherOpen = L => !!(L && L.dOther && A.tillOpenAny && A.tillOpenAny()); // not once someone counts it out
  // Dec 27 anchor 18 (a11): "Still open: refund for the customer waiting on the owner. Tap your name to finish them."
  // made the owner's job sound like the clerk's. A refund waiting on the owner is its own line: nothing to do.
  const RFWAIT = 'Waiting on the owner: nothing for you to do. Their answer shows under My questions.';
  const leftSay = (per, tail) => { const L = leftFor(per); if (!L) return ''; const c = L.close ? closeTxt() : '', dr = drawerOpen(L, per), op = opnTxt(L), dn = dOtherOpen(L) ? ' Drawer not counted out: Cash drawer ›' : '';
    const rest = [c, dr ? 'drawer count-out' : '', op ? op+' on Today\'s checklist' : ''].filter(Boolean);
    return (rest.length ? ' Still open: '+rest.join(', ')+'.' : '')+dn+(rest.length || dn ? tail || '' : '')+(L.rf ? ' '+RFWAIT : ''); };
  const leftBox = per => { const L = leftFor(per), c = L && L.close ? closeTxt() : '', dr = L && drawerOpen(L, per), op = opnTxt(L), dn = dOtherOpen(L); if (!L || !(L.rf || c || dr || op || dn)) return null;
    const bits = [c ? h('a',{href:'#/checklists'}, c) : null,
      dr ? h('a',{href:'#/till/out'},'drawer count-out') : null, op ? h('span',null, op+': ', h('a',{href:'#/checklists'},'Today\'s checklist ›')) : null].filter(Boolean);
    const dline = dn ? h('span',{class:'dnotout'}, h('b',null,'Drawer not counted out: '), h('a',{href:'#/till'},'Cash drawer ›')) : null;
    const rf = L.rf ? h('span',{class:'rfwait'}, (bits.length || dline ? ' ' : '')+RFWAIT+' ', h('a',{href:'#/needowner'},'My questions ›')) : null;
    return h('p',{class:bits.length || dline ? 'msg warn stillopen' : 'msg stillopen',role:'status'}, bits.length ? [h('b',null,'Still open: '), ...bits.flatMap((b, i) => i ? [', ', b] : [b]), dline || rf ? '. ' : ''] : null, dline, rf); };
  // Dec 27 (a11): a clock-in left open since Saturday said "Clocked in since 12:02 PM", and Clock out closed a 22-hour
  // shift without a word. The card asks when they stopped. It goes to the owner as a time fix (they set it on
  // Timesheets); the old clock-in closes at its own start (0 h, no pay) so today's clock-in can start.
  // Dec 27 (a11): a time box is not kept by a redraw (a sync), so the picked stop time is kept here until it is sent.
  const stopPicked = {};
  let stopToastT = 0; // fixw36 (a11): "Now tap Clock in" stayed after the clock-in; clockIn closes it
  document.addEventListener('ss-lock', () => Object.keys(stopPicked).forEach(k => delete stopPicked[k])); // the tapped-in person's only
  // w29 (a11): the time box was hard to fill on the tablet, and Send with no time did nothing anyone saw. Two plain lists
  // (hour, minutes) or "I don't remember", and an empty Send says so in the card. The server turns down a new clock-in while
  // an old one is open, so the stop time still comes first.
  // A forgotten clock-out whose stop time went for an OK: the clock-in closes at its own start (0 h until the OK), so the
  // next clock-in can start. Today's card and a manager's own fix on Timesheets both do this (theo: the week was locked).
  const shutOpen = (p, via) => { p.out = p.in; p.outVia = via; if (!A.demo && A.myEmail) p.outBy = A.myEmail; };
  const hrOpt = hh => (hh % 12 || 12)+' '+(hh < 12 ? 'AM' : 'PM');
  function stopAsk(per, open, via){
    const d = dayOf(open.in), dl = new Date(d+'T12:00:00').toLocaleDateString(undefined, {weekday:'short', month:'short', day:'numeric'}), day = d === today() ? 'today' : 'on '+dl;
    const yday = d === addDays(today(), -1), q0 = yday ? 'When did you leave yesterday?' : 'When did you stop '+day+'?';
    const [ph, pm] = (stopPicked[open.id] || ':').split(':'), keep = () => { stopPicked[open.id] = hr.value ? hr.value+':'+(mi.value || '00') : ''; if (hr.value) err.hidden = true; };
    // fixw38 (anchor 26, a11): the hours start at the clock-in hour (12 PM, not 12 AM); hours after midnight say so
    const h0 = new Date(open.in).getHours();
    const hr = h('select',{class:'stophr','aria-label':q0+' Hour',onchange:keep}, h('option',{value:''},'Hour'),
      Array.from({length:24}, (x, j) => { const i = (h0 + j) % 24, v = String(i).padStart(2, '0');
        return h('option',{value:v,selected:ph === v}, hrOpt(i)+(i < h0 ? ' (next day)' : '')); }));
    const mi = h('select',{class:'stopmin','aria-label':q0+' Minutes',onchange:keep},
      Array.from({length:12}, (x, i) => { const v = String(i*5).padStart(2, '0'); return h('option',{value:v,selected:pm === v}, ':'+v); }));
    const err = h('p',{class:'msg err stoperr',role:'alert',hidden:true},'Pick the time you left first: the hour, then the minutes. Or tap I don\'t remember.');
    const close = q => { if (!A.ownerAsk || !A.ownerAsk(q)) return;
      delete stopPicked[open.id];
      shutOpen(open, via); A.save(); A.route();
      clearTimeout(stopToastT); stopToastT = setTimeout(() => toast('Sent to the owner. Now tap Clock in to start today.', {item:'stopsent'}), 1200); };
    const send = () => { if (!hr.value){ err.hidden = false; hr.focus(); return; }
      const hh = Number(hr.value), mm = Number(mi.value || 0), at = new Date(d+'T12:00:00'); at.setHours(hh, mm, 0, 0);
      if (at <= new Date(open.in)) at.setDate(at.getDate() + 1); // a stop after midnight falls on the next day
      if (at - new Date(open.in) > 24*36e5) return toast('That is more than a day after your clock-in at '+clockT(open.in)+'. Pick the time you stopped.');
      if (at > new Date()) return toast('That time has not come yet. Pick the time you stopped.');
      // Dec 27 (security): a stop after midnight says its own date, so the owner doesn't set it on the clock-in's day
      const nd = dayOf(at.toISOString()) !== d ? ' on '+at.toLocaleDateString(undefined, {weekday:'short', month:'short', day:'numeric'}) : '';
      close('TIME FIX: I did not clock out on '+dl+'. I clocked in at '+clockT(open.in)+' and stopped at '+clockT(at.toISOString())+nd+'. Please add my end time.'); };
    const forgot = () => close('TIME FIX: I did not clock out on '+dl+'. I clocked in at '+clockT(open.in)+' and I don\'t remember when I stopped. Please add my end time.');
    // Dec 27 anchor 14 (a11): a nervous new person met this first thing. Yesterday's says it softer, same flow.
    return h('div',{class:'msg warn stopask'}, yday ? h('p',null, h('b',null,'Looks like you didn\'t clock out yesterday. No problem: when did you leave?'), ' Those hours show once the owner OKs your stop time.')
      : h('p',null, h('b',null,'Your clock-in from '+sinceText(open)+' is still open.'), ' Those hours show once the owner OKs your stop time.'),
      h('div',{class:'f',role:'group','aria-label':q0}, h('span',null, q0), h('div',{class:'row stoppick'}, hr, mi)), err,
      h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:send},'Send my stop time to the owner'),
        h('button',{class:'linkbtn stopforgot',type:'button',onclick:forgot},'I don\'t remember')),
      h('p',{class:'small muted'},'Next: Clock in for today shows here. The owner OKs the time before it counts in pay.'));
  }
  // Dec 27 (a08, a12): Clock in said "Clocked in at 9:56 AM", then the database turned the time down (this device's clock
  // looked wrong) and the card went back to clocked out. Signed in, it now says "Saving…" until the time is saved. A
  // clock-in that did not save says so in red on the card, its checklist tick comes off, and the time fix is one tap.
  const pendIn = {}, liveSave = () => A.clockLive != null ? !!A.clockLive : !A.demo && !!A.sb && !!(A.sync && A.sync.flush);
  let inRefused = null; // {pid, n, at, when, held}
  // Anchor 7 (a08): the red NOT saved message came back on later saves. A clock-in the card already called NOT saved stays quiet.
  A.clockQuiet = id => !!pendIn[id] || !!(inRefused && inRefused.pu === id); // sync.js leaves the message to the card
  async function inSaved(per, pu){ // 'ok' | 'local' (not sent yet) | 'held' (waits for an OK) | 'lost'
    try { await A.sync.flush(); } catch(e){}
    if (pu.out) return 'ok'; // clocked out again already: a Front desk login no longer gets that finished time back
    if (punches().some(x => x.id === pu.id)) return !A.sync.onServer || A.sync.onServer('shifts', pu.id) ? 'ok' : 'local';
    const held = okList().some(o => o.pu === pu.id && !o.done), done = X().checks[S().site+':'+dayOf(pu.in)] || {};
    Object.keys(done).forEach(k => { const t = done[k]; if (t && /\bclock in\b/i.test(t.t || '') && A.samePerson(t.by, per.n) && t.at >= addSec(pu.in, -5)){ delete done[k];
      // someone else did clock in this morning: the step stays done, under the first one's name
      const p1 = punches().filter(p => dayOf(p.in) === dayOf(pu.in) && new Date(p.in).getHours() < 14).sort((a, b) => a.in.localeCompare(b.in))[0];
      if (p1) done[k] = {t:t.t, by:whoOf(S().site, p1), at:p1.in, photo:null, auto:true}; } });
    inRefused = {pid:per.id, pu:pu.id, n:per.n, at:Date.now(), when:clockT(pu.in), inAt:pu.in, held}; A.save();
    if (!held) skewMin().then(m => { if (m == null || !inRefused || inRefused.pu !== pu.id) return; inRefused.off = m; if (document.querySelector('.inrefused')) A.route(); });
    return held ? 'held' : 'lost';
  }
  // Dec 27 (a12): how far this device's clock is from the web server's (its Date header), in minutes; + is ahead. null: can't tell.
  const skewMin = async () => { try { const r = await fetch(location.href.split('#')[0], {method:'HEAD', cache:'no-store'}), d = Date.parse(r.headers.get('date') || '');
    return isNaN(d) ? null : Math.round((Date.now() - d) / 6e4); } catch(e){ return null; } };
  const addSec = (iso, s) => new Date(Date.parse(iso) + s*1000).toISOString();
  // A clock-in from this device that did not save in the last 2 hours (till.js: the drawer count doesn't call it clocked out)
  const refusedFor = per => inRefused && per && inRefused.pid === per.id && Date.now() - inRefused.at < 2*36e5 && !openPunch(per) ? inRefused : null;
  const refusedFix = r => 'TIME FIX: The app did not save my clock-in on '+new Date().toLocaleDateString(undefined, {weekday:'short', month:'short', day:'numeric'})+' (it showed '+r.when+'). I started at __. Please fix my start time.';
  // Dec 27 (a08, a12): "Clock in again" after this only failed again (a loop). One clear way: send the start time in one tap,
  // fixed by how far off the device looked, and say who adds it.
  // Anchor 9 (a08): for a manager or lead every way out said "a manager or the owner", which is them. Theirs goes to the owner.
  // Anchor 19 (a12, a08): once the start time is sent, the calm line on the card says it (no red NOT saved after that)
  const refusedBox = per => { const r = refusedFor(per); if (!r || startSent(per)) return null; const mgr = MGR.includes(per.tier) || per.tier === 'lead';
    if (r.held) return h('div',{class:'msg err inrefused',role:'alert'}, h('b',null,'Your clock-in at '+r.when+' was NOT saved. '),
      'This device\'s clock looked off, so the time waits for '+(mgr ? 'the owner' : 'the owner or a manager')+' to OK it. You are not clocked in right now.');
    const dev = sharedDevice() || A.tabletLogin() || devKind() === 'tablet' ? 'tablet' : 'phone', off = r.off && Math.abs(r.off) >= 2 ? r.off : 0, mn = Math.abs(off);
    const start = off ? clockT(new Date(Date.parse(r.inAt) - off * 6e4).toISOString()) : r.when;
    const send = () => { const q = 'TIME FIX: The app did not save my clock-in on '+dayLbl()+' (the '+dev+' showed '+r.when+(off ? ', about '+mn+' minutes '+(off > 0 ? 'ahead' : 'behind') : '')+'). I started at '+start+'. Please add my start time.';
      // Dec 27 anchor 10 (a12): the opening list's Clock in step ticks as "time fix sent", like Clock out after Send my stop time
      if (A.ownerAsk && A.ownerAsk(q)){ r.sent = true; r.start = start; autoTick('open', /\bclock in\b/i, per.n, {fix:true}); A.save(); A.route(); } };
    return h('div',{class:'msg '+(r.sent ? 'warn' : 'err')+' inrefused',role:r.sent ? 'status' : 'alert'}, h('b',null,'Your clock-in at '+r.when+' was NOT saved. '),
      (dev === 'tablet' ? 'This tablet\'s' : 'Your phone\'s')+' time looks off'+(off ? ' by about '+mn+' minute'+(mn === 1 ? '' : 's') : '')+', so the time was turned down.',
      h('div',{class:'row'}, r.sent ? h('span',{class:'chip calm inrefsent'},'Start time sent ✓')
        : h('button',{class:'btn sm inrefsend',type:'button',onclick:send}, mgr ? 'Log my start ('+start+') now: the owner OKs it' : 'Send my start time ('+start+') to a manager or the owner')),
      h('p',{class:'small'}, (mgr ? 'The owner adds it to your hours. ' : 'A manager or the owner adds it to your hours. ')+'Set the '+dev+'\'s time to automatic, and Clock in works again. ',
        r.sent ? null : h('button',{class:'linkbtn small',type:'button',onclick:() => A.needOwnerDraft ? A.needOwnerDraft(refusedFix(r), true) : null},'Started at another time?'))); };
  // After clockIn: one message once the time is saved (or why not). after(result) is optional; for a saved clock-in it
  // may give the message itself (returns true). more: words after "Clocked in at 9:56 AM. Saved."
  // Dec 27 (a12): every Clock in button goes through here ("Clock in now" after a time fix showed green, then lost it).
  function confirmIn(per, after, more){
    const pu = openPunch(per); if (!pu) return; const ok = 'Clocked in at '+clockT(pu.in)+'.';
    if (!liveSave()){ A.route(); if (!(after && after('ok'))) toast(ok+(more || '')); return; }
    inRefused = null; pendIn[pu.id] = true; A.route();
    inSaved(per, pu).then(r => { delete pendIn[pu.id]; A.route();
      // Anchor 7 (a08): the NOT saved words stay on the clock card; off that card, one short line that points to it
      if (r === 'lost') setTimeout(() => { if (document.querySelector('.myclock .inrefused, .kioskcard')){ toast('Your clock-in was NOT saved. The red note on the clock card says why.'); if (A.seeIt) A.seeIt(document.querySelector('main .myclock .inrefused') && document.querySelector('main .myclock')); } else if (A.undoToast) A.undoToast('Your clock-in was NOT saved.', () => { location.hash = '#/clock'; }, 8000, 'See why'); }, 60);
      else if (!((r === 'ok' || r === 'local') && after && after(r))) toast(r === 'ok' ? ok+' Saved.'+(more || '') : r === 'local' ? ok+' Kept on this device for now. It sends by itself when you are back online.'+(more || '') : 'Your clock-in was NOT saved yet. It waits for '+(MGR.includes(per.tier) || per.tier === 'lead' ? 'the owner' : 'the owner or a manager')+' to OK it.'); }); }
  // Wave 7 (zv307 #3): Clock out sits where Clock in was, so a second tap clocked out by mistake with no way back.
  // The thank-you message has "Undo clock out" for 10 seconds; it opens the same punch again.
  function byeUndo(per, msg){
    const pu = punches().filter(x => mine(x, per) && x.out).sort((a, b) => a.out.localeCompare(b.out)).slice(-1)[0];
    // Wave 9 (zv327 #8): on the store tablet the clock out locks the screen, and the Undo stayed on "Who's working?" for
    // anyone walking up. No Undo once it is locked; the person taps in again and clocks in.
    const locked = () => sharedDevice() && !(A.whoNow() && A.whoNow().id === per.id);
    if (!pu || !A.undoToast || locked() || Date.now() - Date.parse(pu.out) > 5000) return toast(msg);
    A.undoToast(msg+' Tapped by mistake?', () => { if (openPunch(per)) return;
      if (locked()) return toast('The tablet is locked. Tap your name and PIN, then Clock in.');
      pu.out = null; delete pu.outVia; delete pu.outBy; A.save();
      toast('Undone. You are still clocked in since '+clockT(pu.in)+'.'); A.route(); }, 10000, 'Undo clock out');
  }
  // The question right under the Clock out button (or checklist row): count out now, or clock out anyway.
  // after(): what Clock out does next.
  function drawerAsk(where, per, via, after){
    document.querySelectorAll('.drawerask').forEach(x => x.remove());
    const box = h('div',{class:'msg warn drawerask',role:'alert'}, h('p',null, h('b',null,'Your drawer is still open. Count it out first?')),
      h('div',{class:'row'}, h('a',{class:'btn',href:'#/till/out',onclick:() => { try { sessionStorage.setItem('ss-till-back', JSON.stringify({h:location.hash || '#/home', at:Date.now()})); } catch(e){} }},'Count out now'),
        h('button',{class:'btn ghost',type:'button',onclick:() => { const err = clockOut(per, via, true); if (err) return toast(err); after(); }},'Clock out anyway')));
    where.after(box); setTimeout(() => box.scrollIntoView && box.scrollIntoView({block:'nearest'}), 30);
  }
  function breakToggle(per){ // returns the message to show
    const open = openPunch(per); if (!open) return '';
    const b = onBreak(open);
    if (b){ b.e = new Date().toISOString(); A.save(); return brkMin(b) >= 30 ? 'Welcome back. '+brkMin(b)+'-minute unpaid break recorded.' : 'Welcome back. That break was under 30 minutes, so it stays paid.'; }
    (open.breaks = open.breaks || []).push({s:new Date().toISOString(), e:null}); A.save();
    return 'Break started. Tap End break when you are back.';
  }
  // fixp15 (p32 #7): the rules were a wall of text over the On break card; they fold under it now.
  const brkRules = () => h('details',{class:'small brkrules'}, h('summary',null,'Break rules ›'), h('p',null,'30 minutes or more is unpaid only if you do no work'+(A.taxState && A.taxState().wi ? ' (in Wisconsin, you must also be free to leave the store)' : '')+'; shorter breaks stay paid. Had to help a customer or stay put? Tell a manager, because that time may have to be paid.'));
  // fixp15 (p32 #1): the database never drops a running break (secure.sql breaks_keep), so Undo ends it at its own start:
  // 0 minutes, marked undo, never shown or counted. "Taken off" only once the save is back.
  const brkSeen = p => (p.breaks||[]).filter(b => !b.undo);
  // fixp14 (p32): a tap meant for something else started a meal break, and only a line far down said so. The message
  // at the top has Undo (1 minute): the break is taken off as if never started.
  function breakTap(per){ const o = openPunch(per), was = o && onBreak(o), msg = breakToggle(per), b = !was && o && onBreak(o);
    if (!b) return toast(msg);
    const t = A.undoToast(msg+' Tapped by mistake?', () => { if (sharedDevice() && !(A.whoNow() && A.whoNow().id === per.id)) return toast('The tablet is locked. Tap your name and PIN, then End break.'); const o2 = openPunch(per), L = (o2 && o2.breaks) || [], i = L.findIndex(x => x.s === b.s && !x.e);
      if (i < 0) return toast('That break has already ended.'); Object.assign(L[i], {e:L[i].s, undo:true}); A.save(); A.route();
      if (!liveSave()) return toast('Break taken off. You are on the clock.');
      toast('Taking the break off… saving.'); A.sync.flush().then(w => { const o3 = openPunch(per); A.route();
        toast(o3 && onBreak(o3) ? 'The break could NOT be taken off. Tap End break now: under 30 minutes stays paid.' : w ? 'Break taken off on this device. It sends by itself when you are back online.' : 'Break taken off. Saved. You are on the clock.'); }, () => toast('Not saved yet. Check your break on the clock card.')); }, 60000, 'Undo the break', {strict:true});
    document.addEventListener('ss-lock', () => { if (t) t.remove(); }, {once:true}); } // never an Undo on the lock screen

  // ---------- your own phone: one tap, no PIN ----------
  // A person whose login is linked to their name on Team clocks in from Today on their own phone. A shared device
  // (store mode, or marked shared on this screen) always asks for a PIN, so nobody clocks in as whoever signed it in.
  const SHAREDKEY = 'shop-steady-shared';
  const markedShared = () => { try { return localStorage.getItem(SHAREDKEY) === '1'; } catch(e){ return false; } };
  const setShared = on => { try { on ? localStorage.setItem(SHAREDKEY, '1') : localStorage.removeItem(SHAREDKEY); } catch(e){} };
  const sharedDevice = () => kioskOn() || markedShared();
  const opts = () => { const x = X(); x.opts = x.opts || {}; return (x.opts[S().site] = x.opts[S().site] || {}); };
  const phoneAllowed = () => opts().phone !== false; // on unless a manager turns it off on Team
  // The person this login is: linked on Team (the database matches the sign-in email). The test version uses
  // the sample person for the "View as" level.
  function mePerson(){
    if (A.demo || !A.sb) return person(whoAmI()) || null;
    const id = A.myPay && A.myPay.id; return id ? team().find(p => p.id === id && !over(p)) || null : null;
  }
  const myClockOn = () => !!(S().shifts && S().shifts.v === 1 && A.VIEWS.clock && A.viewOn('kiosk') && !sharedDevice() && phoneAllowed() && (mePerson() || {}).tier && mePerson().tier !== 'owner');
  // A double tap on Clock in must not clock you in and straight back out (playtest Dec 9): ignore taps 2.5 s apart or less.
  let clockTapAt = 0; const tapOnce = () => { if (Date.now() - clockTapAt < 2500) return false; clockTapAt = Date.now(); return true; };
  const helpNew = () => !(A.helpLevel && A.helpLevel() === 'expert');
  const WHY_CLOCK = 'The clock is your pay. Every minute you tap in is a minute you get paid for, with nobody\'s memory involved.';
  const fixBtn = () => h('button',{class:'linkbtn timefixlink',type:'button',onclick:() => { try { localStorage.setItem(A.needOwnerKey(), JSON.stringify({q:A.startFixText ? A.startFixText('') : 'I forgot to clock in today.', urg:false, at:Date.now(), app:true})); } catch(e){} location.hash = '#/needowner'; }}, 'Forgot to clock in, or clocked in late? Ask the owner or a manager to fix my time');
  // Wave 2 (zv270): on a device that asks for PINs, Home kept no way to the time fix. One line under the clock button.
  A.sharedClockLine = () => sharedDevice() && A.VIEWS.clock && A.viewOn('kiosk') ? h('p',{class:'small sharedfix'}, fixBtn()) : null;
  // Wave 5 (zv291 #1): "Waiting for the owner" stayed after the time was fixed. A time fix counts as answered once
  // one of this person's punches was fixed or added (by someone else) after the ask was sent.
  const fixedSince = (per, a) => !!per && punches().some(pu => mine(pu, per) && dayOf(pu.in) >= addDays(A.dayOf(a.at), -7)
    && ((pu.edits || []).some(e => e.at > a.at) || (pu.added && pu.added.at > a.at)));
  // Dec 27 anchor 12 (a12): "Your time was fixed" showed for a note about someone else's clock-in. Now it shows only
  // when someone else changed this person's time in the last week, after they last saw it, and says what and who.
  const fixSeen = () => (X().fixSeen = X().fixSeen || {});
  const lastFix = per => { if (!per) return null; const seen = fixSeen()[per.id] || '', wk = addDays(today(), -7); let best = null;
    punches().filter(pu => mine(pu, per) && dayOf(pu.in) >= wk).forEach(pu => {
      [...(pu.edits || []).map(e => ({at:e.at, by:e.by, was:e.was || {}, pu})), pu.added ? {at:pu.added.at, by:pu.added.by, add:true, pu} : null].forEach(c => {
        if (c && c.at > seen && !A.samePerson(c.by || '', per.n) && (!best || c.at > best.at)) best = c; }); });
    return best; };
  const fixSay = c => { const pu = c.pu, dl = new Date(pu.in).toLocaleDateString(undefined, {weekday:'short'}), who = String(c.by || 'The owner').replace(' (sample)','').split(/[ @]/)[0], w = c.was;
    const ch = (lab, a, b) => a ? 'changed '+lab+' from '+clockT(a)+' to '+clockT(b) : 'added '+lab+': '+clockT(b);
    const what = c.add ? 'added your time on '+dl+': '+clockT(pu.in)+(pu.out ? ' to '+clockT(pu.out) : '')
      : w.out !== pu.out && pu.out ? ch(dl+'\'s clock-out', w.out && w.out !== w.in ? w.out : '', pu.out) : w.in !== pu.in ? ch(dl+'\'s clock-in', w.in, pu.in) : 'changed '+dl+'\'s time';
    return who.charAt(0).toUpperCase()+who.slice(1)+' '+what+'.'; };
  const fixesWaiting = per => (A.knowMine ? A.knowMine() : []).filter(a => /^(?:TODAY: )?TIME FIX:/.test(a.q || '') && !/\. Told by /.test(a.q) && !a.done && !fixedSince(per, a)); // not a note about someone else (anchor 11)
  // fixw39 (anchor 27, a11): one fix for Sun Dec 27 said "not final" on this week and last week. The day it is about,
  // from its words ("... on Sun, Dec 27."), else the day it was sent; My hours shows it only on that day's week.
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const fixDayOf = a => { const sent = a.at ? dayOf(a.at) : today(), m = / on (?:[A-Z][a-z]+, )?([A-Z][a-z]{2})[a-z]* (\d{1,2})\b/.exec(a.q || ''), mi = m ? MON.indexOf(m[1]) : -1;
    if (mi < 0) return sent; const y = +sent.slice(0, 4) - (mi + 1 > +sent.slice(5, 7) ? 1 : 0);
    return y+'-'+String(mi + 1).padStart(2, '0')+'-'+String(m[2]).padStart(2, '0'); };
  // fixw34 (anchor 22, a11): "This week so far: 0 h" right after sending yesterday's stop time read as lost hours. The
  // stop time sent and not fixed yet, read from the ask itself (the punch stays as the server keeps it):
  // "Yesterday: waiting for the owner's OK (6 h)".
  const tmins = t => { const m = /(\d{1,2}):(\d\d) ([AP]M)/.exec(t || ''); return m ? (+m[1] % 12 + (m[3] === 'PM' ? 12 : 0)) * 60 + +m[2] : null; };
  const stopWaitSay = per => { if (!per) return ''; const yl = new Date(addDays(today(), -1)+'T12:00:00').toLocaleDateString(undefined, {weekday:'short', month:'short', day:'numeric'});
    return fixesWaiting(per).map(a => /I did not clock out on (.+?)\. I clocked in at (\d{1,2}:\d\d [AP]M) and (?:stopped at (\d{1,2}:\d\d [AP]M)|I don't remember)/.exec(a.q || '')).filter(Boolean).map(m => {
      const i = tmins(m[2]), o = tmins(m[3]), mins = o == null ? 0 : (o - i + 1440) % 1440;
      return (m[1] === yl ? 'Yesterday' : m[1])+': waiting for the owner\'s OK'+(mins ? ' ('+A.fmtHrs(mins)+')' : ''); }).join(' · '); };
  // Wave 5 (zv293 #1, council r123 #5): "Not you?" at every clock-in, with a way out. A stronger warning with no shift today.
  // Wave 6 (zv295, zv298, zv300, zv304, council r124 A8): "Clocking in as" read like a clock-in had happened, and it
  // showed after clocking out too. Now "Using the app as Kayla", only just after tap-in or on the clock screen.
  // out: the way out (a button), or null.
  // Anchor 20 (a11): out null: only the no-shift line (right after a PIN).
  function notYou(per, out){
    const first = per.n.replace(' (sample)','').split(' ')[0], noShift = !sched().some(s => s.date === today() && s.who === per.n) && !outAtToday(per.n); // anchor 6 (a10): not after clocking out
    // Anchor 3 (a10, a11, a12): "has no shift today" read as "you came on the wrong day". Plain and calm now.
    if (!out && !noShift) return null;
    // fixw34 (anchor 22, a11): "You're not on the schedule today" in a warning box read as "you shouldn't be here". Calm now.
    return h('p',{class:'clockas'+(noShift ? ' msg' : ' small'),role:noShift ? 'status' : null},
      noShift ? h('b',null, 'Not on today\'s schedule. That\'s OK, your hours still count. ') : null, out ? ['Using the app as '+first+'. Not you? ', out] : null);
  }
  // Anchor 3 (a10): a no-PIN stop time sent in this person's name (by anyone) shows when they tap in, until the owner acts.
  const askedFor = per => { const L = A.knowAsksAbout ? A.knowAsksAbout(a => { const m = !a.done && (a.noPin || /I have no PIN/.test(a.q || '')) && String(a.q || '').match(/^(?:TODAY: )?TIME FIX: This is (.+?)\. /);
    return !!m && A.samePerson(m[1], per.n) && !fixedSince(per, a); }) : [];
    if (!L.length) return null; const m = L[0].q.match(/clock out on (.+?)\. I stopped at (.+?)\./);
    return h('p',{class:'msg warn timeasked',role:'status'}, h('b',null,'Someone asked to change your time: '), m ? 'stopped at '+m[2]+' on '+m[1]+'.' : L[0].q.replace(/^(?:TODAY: )?TIME FIX: /, ''), ' Not you? Tell the owner or a manager.'); };
  const justTapped = k => !!(k && k.since && Date.now() - k.since < 120000);
  // Wave 9 (zv327 #2): this person has today's last shift, or it is 3 PM or later: they may close and count the drawer.
  const closesNow = per => { const d = sched().filter(s => s.date === today()), last = d.reduce((m, s) => s.end > m ? s.end : m, '');
    return new Date().getHours() >= 15 || (!!last && d.some(s => s.who === per.n && s.end === last)); };
  // Dec 27 anchor 12 (a10, a12): not only for closers. Anyone untrained sees a small badge from clock-in on.
  // w28 (a10): on tonight's schedule as the last shift: "You close tonight" (closing 'tonight'), not "may"
  const closesTonight = per => { const d = sched().filter(s => s.date === today()), last = d.reduce((m, s) => s.end > m ? s.end : m, ''); return !!last && d.some(s => s.who === per.n && s.end === last); };
  // fixw39 (anchor 27, a08): "Clock in now" 39 minutes before a 9 AM shift said nothing. More than 15 minutes before
  // today's next shift (and not inside one), ask once, right under the button. Never blocks: Clock in still clocks in.
  const earlyShift = per => { if (!per || !ready2()) return null; const d = new Date(), m = d.getHours()*60 + d.getMinutes();
    const L = sched().filter(s => s.date === today() && s.who && A.samePerson(s.who, per.n)).sort((a, b) => tmin(a.start) - tmin(b.start));
    return L.some(s => tmin(s.start) <= m + 15 && (tmin(s.end) > m || tmin(s.end) <= tmin(s.start))) ? null : L.find(s => tmin(s.start) > m + 15) || null; };
  function earlyAsk(per, btn, go){ const s = earlyShift(per); if (!s || !btn) return false;
    const was = document.querySelector('main .earlyask'); if (was) was.remove();
    const t = tmin(s.start), at = (Math.floor(t/60)%12 || 12)+':'+pad(t%60)+(t < 720 ? ' AM' : ' PM');
    const box = h('div',{class:'card soft small earlyask',role:'group','aria-label':'Clock in early?'}, h('p',null, h('b',null,'Your shift starts at '+at+'. '), 'Clock in now anyway?'),
      h('div',{class:'row'}, h('button',{class:'btn sm earlyin',type:'button',onclick:() => { box.remove(); go(); }},'Clock in'),
        h('button',{class:'btn ghost sm earlyno',type:'button',onclick:() => { box.remove(); toast('Not clocked in. Clock in when your shift starts.'); }},'Not yet')));
    (btn.closest('.row') || btn).after(box); box.querySelector('.earlyin').focus({preventScroll:true}); box.scrollIntoView({block:'nearest'}); return true; }
  A.earlyAsk = (btn, go) => myClockOn() && earlyAsk(mePerson(), btn, go);
  const trainLine = (per, tier) => A.tillTrainFirst ? A.tillTrainFirst(per.n, tier, closesTonight(per) ? 'tonight' : closesNow(per)) : null;
  // The card: where you stand and one big button. big = the Clock screen; otherwise the compact card on Today.
  function myClockCard(big){
    if (!myClockOn()) return null;
    const per = mePerson(), open = openPunch(per), br = open && onBreak(open);
    const todayMin = punches().filter(pu => mine(pu, per) && dayOf(pu.in) === today()).reduce((a, pu) => a + minutesOf(pu), 0);
    const sch = sched().filter(s => s.date === today() && s.who === per.n);
    // Wave 7 (zv309 #3): the message said 11:00 while the card said 11:01 (the time was taken when the card was drawn).
    const act = (fn, msg) => () => { if (!tapOnce()) return; const err = fn(); if (err) return toast(err); toast(typeof msg === 'function' ? msg() : msg); A.route(); };
    const saving = open && pendIn[open.id], sent = !open && sentSay(per), status = saving ? 'Clocking in… saving your time' : open ? (br ? 'On break since '+clockT(br.s) : 'Clocked in since '+sinceText(open)) : sent || 'You are clocked out';
    const sub = [todayMin ? hrs(todayMin)+' h today' : '', sch.length ? (shiftLabel() || 'Your shift: ')+sch.map(s => tShort(s.start)+' to '+tShort(s.end)).join(', ') : ''].filter(Boolean).join(' · ');
    const old = open && staleOpen(open);
    const btns = old ? stopAsk(per, open, 'phone') : h('div',{class:'row myclock-btns'},
      open ? h('button',{class:'btn'+(big ? ' big' : ''),type:'button','data-outfor':per.id,onclick:() => { if (tapOnce()) outTap(per, 'phone', btns); }},'Clock out')
           : inHide(per) ? null : h('button',{class:'btn'+(big ? ' big' : ''),type:'button',onclick:e => { if (!tapOnce()) return; const go = () => { const err = clockIn(per, 'phone'); if (err) return toast(err); confirmIn(per); }; if (!earlyAsk(per, e.currentTarget, go)) go(); }},'Clock in'),
      open ? h('button',{class:'btn ghost',type:'button',onclick:()=>{ breakTap(per); A.route(); }}, br ? 'End break' : 'Start meal break') : null);
    // fixp2 (p06): its status line ("You are clocked out") is a heading, so a screen reader can jump to the card
    const card = h('section',{class:'card myclock'+(open ? ' on' : ''),'aria-label':'Your time clock'},
      h('div',{class:'myclock-top'}, h('span',{class:'ic','aria-hidden':'true'}, saving || sent ? '⏳' : open ? (br ? '☕' : '🟢') : '⏱️'),
        h('div',null, h('h2',{class:'myclock-st'}, status), h('div',{class:'small muted'}, sub || per.n.replace(' (sample)','')+(exampleShift() ? ' · an example person' : ' · signed in as you')))),
      // fixp5 (p14): a turned-down clock-in says so at the top of the card, above Clock in (it was below, off screen)
      refusedBox(per), btns, br ? brkRules() : null, open && !old && closesNow(per) ? stillOn(per.n) : null, sent ? stopSend(per, 'card') : null, open ? null : leftBox(per));
    // On your own phone the way out is Sign out (the next person signs in as themselves).
    const signOut = document.getElementById('signOut');
    if (!open && big) btns.after(notYou(per, h('button',{class:'linkbtn notyou',type:'button',onclick:() => { if (signOut && A.sb && !A.demo) signOut.click(); else toast('Sign out (in the menu), then sign in as yourself. No login of your own? Ask a manager.'); }},'Sign out')));
    // Round 56 (zv261, council r119 #12): right after clock-in, the next money step (count in, training first if needed).
    // Wave 3 (zv274): clocked out with the drawer still counted in, the card says so until it is counted out.
    // Anchor 7 (a12): "Drawer still open. Count it out now" showed in the morning right after counting in (a clock-in that
    // didn't save). Only after this person clocked out today, in the closing part of the day, or after their shift ends.
    const endNow = !!outAtToday(per.n) || (partNow() === 'close' && closesNow(per)) || (sch.length > 0 && sch.every(s => tmin(s.end) <= new Date().getHours()*60 + new Date().getMinutes()));
    const nxt = old ? null : open ? (!br && A.tillNext ? A.tillNext(per.n, per.tier) : null) : A.tillStillOpen && endNow ? A.tillStillOpen(per.n) : null; if (nxt) card.append(nxt);
    const tl = open && !old && !nxt ? trainLine(per, per.tier) : null; if (tl) card.append(tl);
    // Round 29 (zv148): noticed at lunch she never clocked in at 9, and the clock card gave no way to get it fixed.
    // The fix goes to the owner (staff never edit punches); one waiting shows here so the hours don't look lost.
    const waitFix = fixesWaiting(per), self = MGR.includes(per.tier);
    // Council r60: plain about the hours, the answer shows once the owner acts, and no second fix by accident.
    const doneFix = (A.knowMine ? A.knowMine() : []).filter(a => /^(?:TODAY: )?TIME FIX:/.test(a.q || '') && a.done && A.dayOf(a.at || a.doneAt) === today());
    // fixw33 (anchor 21, a12): read out (role status) like a new message on every Home visit and device. Only just after
    // sending is it news; after that it is a plain line on the clock card.
    if (waitFix.length) card.append(h('p',{class:'timefixwait',role:Date.now() - Date.parse(waitFix[0].at || 0) < 15000 ? 'status' : 'note'}, h('span',{class:'chip amber'},'Waiting for the owner'), ' Time fix sent: ', waitFix[0].q.replace(/^(?:TODAY: )?TIME FIX: /, '').replace(/ Please fix my start time\.$/, ''), ' Your hours here stay as they are until the owner fixes the time.', self ? ' The owner OKs a manager\'s own time.' : null));
    else if (lastFix(per)){ const c = lastFix(per); card.append(h('p',{class:'timefixwait timefixed',role:'status'}, h('span',{class:'chip'},'Fixed'), ' Your time was fixed: '+fixSay(c)+' ',
      h('button',{class:'linkbtn small',type:'button',onclick:() => { fixSeen()[per.id] = c.at; A.save(); A.route(); }},'OK'))); }
    else if (doneFix.length) card.append(h('p',{class:'timefixwait',role:'status'}, h('span',{class:'chip'},'Answered'), ' Your time fix was answered. ', h('a',{href:'#/knowhow'},'See the answer ›')));
    const exMgr = isMgr() && A.expertOn && A.expertOn(); // p2 (p07): Expert managers fix their own time on Timesheets; no clerk nudges here
    if (!waitFix.length && !exMgr) card.append(h('p',{class:'small'}, fixBtn()));
    if (helpNew()) card.append(h('p',{class:'small muted'}, WHY_CLOCK+' Tap when your work starts. Unlocking and opening up count as work, so clock in first.'));
    else card.append(h('details',{class:'small teach'}, h('summary',null,'Why this matters'), h('p',{class:'muted'}, WHY_CLOCK)));
    // Wave 2 (zv270, council r120 #16): a clerk turned PINs on with nobody holding one, and then no one could clock in or
    // turn it off. Only a manager or the owner turns it on, and only once someone has a PIN.
    if (!isMgr()){ card.append(phoneOnly('Turn on PINs') || h('p',{class:'small muted'},'Shared tablet? A manager or the owner can turn on PINs for it.')); return card; }
    if (exMgr) return card; // turning on PINs stays on Sign-in safety
    card.append(h('button',{class:'linkbtn small sharedon',type:'button',onclick:async e => {
      const at = e.currentTarget, ids = await pinIds(), all = team().filter(p => !p.left);
      if (!ids) return toast('Could not check who has a PIN. Try again when the device is online.');
      const n = all.filter(p => ids.includes(p.id)).length;
      if (!n) return A.undoToast('Nobody has a PIN yet, so nobody could clock in here. First set PINs on the Team screen: tap a name, then type a PIN for them.', () => { location.hash = '#/team'; }, 15000, 'Open Team');
      if (!await mgrPinStep(at, () => at.click())) return;
      // Round 4 (omar): a manager with no PIN of their own turned this on and could not get back in
      if (!await ownPinStep(at, ids, () => at.click())) return;
      const none = all.filter(p => !ids.includes(p.id)).map(p => bareN(p.n));
      if (!confirm(n+' of '+all.length+' people have a PIN.'+(none.length ? ' No PIN yet: '+none.join(', ')+'. They can\'t clock in on this device until they have one.' : '')+' Is this a shared tablet or someone else\'s phone? It will ask for a PIN from now on, on this device only. It also signs out after 12 hours without use. For a tablet that stays at the store, use Store mode instead.')) return;
      setShared(true); A.route();
      // Round 30 (zv154): one tap with no way back took Clock out away from a volunteer. Undo right here, and a real off switch on Sign-in safety.
      A.undoToast('This device now asks for a PIN to clock in or out, and signs out after 12 hours without use. Your own phone or computer? Undo now (15 seconds, on this page). Later, a manager or the owner turns it off (Sign-in safety).', () => { setShared(false); A.route(); }, 15000, 'Undo'); }}, 'Shared tablet? Turn on PINs for this device'));
    return card;
  }
  // Wave 2 (zv270, council r120 #16): with PINs on, My schedule and pay, My questions and Saved by you today opened with
  // no PIN and showed the signed-in person's pay. Wave 6: they show the person tapped in with their PIN; with nobody
  // tapped in, a PIN here taps that person in (until Switch or the auto-lock).
  A.pinGate = what => {
    if (!sharedDevice() || activeP()) return null;
    const box = h('div',{class:'card soft pingate'}, h('h2',null,'🔒 '+what),
      h('p',null,'This device is a shared tablet, so this opens with your PIN. That keeps your pay and notes away from the next person.'));
    const go = h('button',{class:'btn',type:'button',onclick:() => {
      go.replaceWith(pinPad(async pin => {
        await ensure(); const {p, msg, lvl} = await findByPin(pin);
        if (!p) return toast(msg);
        tapIn(p, lvl); A.save(true); A.route();
      }, 'Enter your PIN')); }}, 'Show it (PIN)');
    box.append(go, h('p',{class:'small muted'},'No PIN? Ask a manager to set one on the Team screen, or open this on your own phone.'));
    return box;
  };
  // Quick start (start.js): add a person in one step, PIN and own-phone link included. Returns 'ok' or what to fix.
  A.teamAdd = async ({n, tier, pin, email, rate, login, under16, teen}) => {
    await ensure();
    const np = {id:uid(), n:String(n || '').trim().slice(0, 40), tier:tier || 'staff'}, em = String(email || '').trim().toLowerCase();
    if (under16 && np.tier !== 'owner') np.under16 = true; // wave 8 (zv322 #5)
    else if (teen && np.tier !== 'owner') np.band = '16-17'; // wave 9 (zv330 #2)
    if (!np.n) return 'Type a name';
    if (nameTaken(np.n)) return 'There is already a '+np.n+' on the team. Add a last initial, like "'+np.n+' B"';
    if (em && !EMAIL.test(em)) return 'That email does not look right';
    if (em && linkedTo(em)) return em+' is already on the team';
    const ok = payOk(+rate || 0, np.n, ''); if (!ok) return 'Change the pay, then add them again';
    // mabel: a helper's PIN can wait (Team says "No PIN yet"); the owner's own can't
    const r = !String(pin || '') && np.tier !== 'owner' ? 'ok' : await setPin(np, String(pin || '')); if (r !== 'ok') return r === 'taken' ? 'Someone already has that PIN' : r;
    np.added = {by:(A.me && A.me()) || S().tier, at:new Date().toISOString()};
    team().push(np); setRate(np, +rate || 0, ok); if (em) setPay(np, 'email', em); A.save();
    // Dec 27 (a03): Quick start says what was saved ("Added Jenna, $15.00/h"), read back from the pay list
    A.teamAdd.added = {n:np.n, rate:rateOf(np)};
    try { A.teamAdd.last = login && em ? await loginFor(np, em, null) : null; }
    catch(e){ A.teamAdd.last = {msg:' Their login was not made ('+((e && e.message) || e)+'). Try again under Team logins.'}; }
    return 'ok';
  };
  // Bring in your old system (bringin.js, owner only): people, coming shifts and old hours from another scheduler's file.
  // Everyone comes in without a PIN or a login (the owner gives those on Team). A name already here is never added twice.
  // Old hours are a record kept with pay (managers and the owner). They never become punches: a pay run would pay them again.
  const bringId = n => { const low = s => String(s || '').replace(' (sample)','').trim().toLowerCase(), all = team().filter(p => !p.left);
    const same = all.filter(p => low(p.n) === low(n)); if (same.length) return same[0];
    const near = all.filter(p => A.samePerson(p.n, n)); return near.length === 1 ? near[0] : null; };
  A.bringStaff = {
    ready: ensure,
    find: bringId,
    people(list){
      if (S().tier !== 'owner') return {ids:[], left:[]};
      const ids = [], left = [];
      list.forEach(x => { const em = String(x.email || '').toLowerCase(), low = x.rate > 0 && x.rate < MINW;
        if (nameTaken(x.n) || bringId(x.n)){ left.push(x.n); return; }
        const np = {id:uid(), n:x.n, tier:x.tier || 'staff', added:{by:(A.me && A.me()) || 'owner', at:new Date().toISOString()}};
        team().push(np); setRate(np, low ? 0 : +x.rate || 0, {}); if (em && EMAIL.test(em) && !linkedTo(em)) setPay(np, 'email', em);
        ids.push(np.id); });
      return {ids, left};
    },
    shifts(list){
      if (S().tier !== 'owner') return {ids:[], twice:0, noOne:0};
      const ids = []; let twice = 0, noOne = 0;
      list.forEach(x => { const p = bringId(x.n); if (!p){ noOne++; return; }
        if (sched().some(s => s.who === p.n && s.date === x.date && s.start === x.start)){ twice++; return; }
        const s = {id:uid(), date:x.date, start:x.start, end:x.end, who:p.n}; sched().push(s); ids.push(s.id); });
      if (ids.length) schedLog(ids.length+' shifts brought in from another system');
      return {ids, twice, noOne};
    },
    // Takes back what was just brought in. Someone who has clocked in since stays.
    undo({people = [], shifts = []}){
      const gone = id => people.includes(id) && !punches().some(u => u.pid === id);
      X().sched[S().site] = sched().filter(s => !shifts.includes(s.id));
      team().filter(p => gone(p.id)).forEach(p => { delete PAY().people[p.id]; });
      X().team[S().site] = team().filter(p => !gone(p.id));
    },
    // {name key: {n, d:{day: hours}}}
    hours(){ const s = PAY(); s.oldHours = s.oldHours || {}; return (s.oldHours[S().site] = s.oldHours[S().site] || {}); }
  };
  // Wave 8 (zv317 #4, zv322 #4, council r125 G): Store mode sat under the closed "More on Today". With a helper on the
  // team and no store tablet yet, the owner's Today shows this card until it is set up (or "Not now").
  const TABLETHIDE = 'ss-tabletcard-hidden';
  A.tabletDone = () => !!S().shifts && (!!opts().tabletSet || punches().some(pu => pu.via === 'tablet'));
  A.tabletCard = () => {
    if (S().tier !== 'owner' || !S().shifts || sharedDevice() || !A.viewOn('kiosk') || A.tabletDone()) return null;
    if (!team().some(p => p.tier !== 'owner' && !p.left && !/\(sample\)/.test(p.n))) return null;
    try { if (localStorage.getItem(TABLETHIDE) === S().site) return null; } catch(e){ return null; }
    const card = h('div',{class:'card soft tabletcard'}, h('h2',null,'📱 Set up the store tablet'),
      h('p',null,'Your team clocks in there with their PIN. Money and pay stay locked on it.'),
      h('ol',{class:'small'}, h('li',null,'On the tablet, open the app (send yourself the link) and sign in.'), h('li',null,'There, tap "Store mode on this device" on this same card.')),
      h('div',{class:'row'}, h('a',{class:'btn',href:'#/kiosk'},'Store mode on this device'),
        h('button',{class:'btn ghost',type:'button',onclick:e => A.copy(A.storeLink(), e.currentTarget)},'Copy the link'),
        h('button',{class:'linkbtn',type:'button',onclick:() => { try { localStorage.setItem(TABLETHIDE, S().site); } catch(e){} card.remove(); }},'Not now')));
    return card;
  };
  A.teamNow = () => ((S().shifts && S().shifts.team && S().shifts.team[S().site]) || []).filter(p => !over(p));
  A.myClock = () => myClockCard(false);
  if (A.homeHooks) A.homeHooks.push(() => { leavingSweep(); endLogins().catch(() => {}); }); // someone's last day has passed: end their access
  // Where this person is in their day, for Today's "what do I do right now" (shell.js): on their own phone's clock,
  // clocked in or not, and whether they have a shift today.
  A.clockState = () => { if (!myClockOn()) return null; const per = mePerson();
    return {in:!!openPunch(per), shiftToday:sched().some(s => s.date === today() && s.who === per.n), refused:!!refusedFor(per) || inHide(per), card:big => myClockCard(big)}; };
  A.clockShared = () => sharedDevice();
  // Round 36 (zv175, council r77): a "Clock in now" button that only opened the clock page left a fast tapper clocked out.
  // One tap clocks in on the person's own phone; '' = done, else the reason it didn't.
  // Wave 4 (zv282): the drawer's "Clock out now" after a count-out started from Clock out. '' = done.
  // Dec 27 anchor 14 (a11): on the store tablet it went back to the clock page, still clocked in. Now it clocks out
  // whoever is tapped in (their PIN is already in), the same as Home's Clock out. null: nobody here to clock out.
  A.clockOutWho = () => { const p = myClockOn() ? mePerson() : sharedDevice() && A.whoNow() ? tabletPer() : null, op = p && openPunch(p);
    return op && !staleOpen(op) && !pendIn[op.id] ? p : null; };
  A.clockOutNow = (where, o) => { const p = myClockOn() ? mePerson() : sharedDevice() && A.whoNow() ? tabletPer() : null; if (!p) return null; return outTap(p, myClockOn() ? 'phone' : 'tablet', where, o); };
  A.clockInNow = more => { if (!myClockOn()) return 'This device asks for a PIN. Clock in on the clock page.'; const per = mePerson(); if (!per) return 'No clock card for you yet.'; const err = clockIn(per, 'phone'); if (!err) confirmIn(per, null, more); return err; };
  // Round 32 (zv162, zv160; council r69): anyone could turn a shared tablet's PINs off in one tap, and the switch said
  // "my own phone", which a store laptop isn't. Now it takes a manager's or the owner's PIN every time (a signed-in
  // session may be left open on a shared device); no PIN at hand goes to the owner, already written.
  // Wave 2 (zv270, council r120 #16): a way out is always there. A signed-in manager or owner turns it off with one
  // confirm, and so does anyone while no manager or owner has a PIN (the same as Leave store mode).
  A.pinOff = async after => {
    await ensure();
    const ids = await pinIds(), noMgrPin = !!ids && !team().some(p => MGR.includes(p.tier) && ids.includes(p.id));
    if (realMgr() || noMgrPin){
      if (!confirm(noMgrPin && !realMgr() ? 'No manager or owner has a PIN yet. Stop asking for a PIN on this device?' : 'Stop asking for a PIN on this device?')) return;
      setShared(false); toast('This device stops asking for a PIN. Clock in and out with one tap again.'); if (after) after(); else A.route(); return;
    }
    const pin = prompt('To stop asking for a PIN on this device, a manager or the owner types their PIN:');
    if (pin == null) return;
    const {p, msg, lvl} = pin.trim() ? await findByPin(pin.trim()) : {msg:'No PIN typed.'};
    if (!p || !MGR.includes(A.levelOf({id:p.id, n:p.n, lvl}))){
      toast(p ? 'That PIN isn\'t a manager\'s or the owner\'s. Ask the owner (I need the owner) to turn it off.' : msg+' Ask the owner (I need the owner) to turn it off.');
      try { localStorage.setItem(A.needOwnerKey(), JSON.stringify({q:'Please turn off PINs on the device I use for the clock (it was marked as a shared tablet).', urg:false, at:Date.now(), app:true})); } catch(e){}
      return;
    }
    setShared(false); toast('This device stops asking for a PIN. Clock in and out with one tap again.'); if (after) after(); else A.route();
  };
  // One line on Front desk when there is no card: why, and how to get one tap.
  A.clockHint = () => {
    if (!A.VIEWS.clock || !A.viewOn('kiosk') || myClockOn() || !(S().shifts && S().shifts.v === 1)) return null;
    if (sharedDevice()) return null;
    if (!phoneAllowed()) return 'Clock in and out on the store tablet.';
    // An owner or manager links themselves; telling the owner to "ask a manager" was a dead end (Dec 10 check run).
    if (A.myRole === 'owner' || A.myRole === 'manager') return h('span',null,'Clock in on the store tablet with your PIN. For one tap on your own phone, link your login to your name on ', h('a',{href:'#/team'},'Team'), '.');
    return 'Clock in on the store tablet with your PIN. Want one tap on your own phone? Ask a manager to link your login on the Team screen.';
  };

  // ---------- workers under 16 (federal child labor rules; Wisconsin also caps the week at 6 days, not checked here) ----------
  // Outside 7 AM to 7 PM (9 PM from June 1 to Labor Day); at most 3 hours on a school day and 18 in a school week;
  // at most 8 hours on other days and 40 in other weeks. School days are taken as Monday to Friday, September to May.
  // The schedule refuses shifts that break these; the person is marked "Under 16" on the Team screen.
  // Wave 9 (zv330 #2): "16 or 17" is kept as an age band (p.band). The app has no rules for that age yet, in any state,
  // so it only says to check the state's rules (TEENNOTE) and checks nothing.
  const TEENNOTE = () => (A.teenRule ? A.teenRule().t : 'Check your state\'s rules for 16 and 17 year olds (hours, late nights, breaks).')+' The schedule does not check them.';
  // ozzie: 10 AM to 11:30 PM for a 17-year-old was saved with no word. A nudge over 8 hours, past 10 PM or before 6 AM (our
  // own rule of thumb, said as no law): the state's rules are one tap away.
  const teenLong = s => { const p = s.who && person(s.who); if (!p || p.tier === 'owner' || !(p.band === '16-17' || p.under16) || !s.start || !s.end) return null;
    const m = shiftMin(s), en = toMin(s.end), late = en > 22*60, early = toMin(s.start) < 6*60; if (m <= 8*60 && !late && !early) return null;
    return h('p',{class:'small msg warn teenlong'}, h('b',null, bareN(p.n)+' is '+(p.under16 ? 'under 16' : '16 or 17')+'. '), 'This shift is '+hrs(m)+' hours'+(late ? ', until '+tShort(s.end) : early ? ', from '+tShort(s.start) : '')+'. Is that allowed where you are? Check ', A.teenLink ? A.teenLink() : 'your state\'s rules.'); };
  const toMin = t => { const [a,b] = String(t||'0:0').split(':').map(Number); return a*60 + (b||0); };
  function laborDay(y){ const d = new Date(y, 8, 1); while (d.getDay() !== 1) d.setDate(d.getDate()+1); return isoDay(d); }
  const schoolDay = d => { const x = new Date(d+'T12:00:00'), m = x.getMonth(), w = x.getDay(); return w >= 1 && w <= 5 && (m >= 8 || m <= 4); };
  function minorProblem(p, sh, list){
    if (!p || !p.under16) return '';
    const st = toMin(sh.start), en = toMin(sh.end), y = sh.date.slice(0,4), summer = sh.date >= y+'-06-01' && sh.date <= laborDay(+y);
    if (en <= st) return p.n+' is under 16: shifts can\'t run past midnight.';
    if (st < 7*60 || en > (summer ? 21 : 19)*60) return p.n+' is under 16: only between 7 AM and '+(summer ? '9' : '7')+' PM on '+A.fmtDate(sh.date)+'.';
    const others = list.filter(x => x.who === p.n && x.id !== sh.id), dayMin = others.filter(x => x.date === sh.date).reduce((a,x) => a + shiftMin(x), 0) + (en - st);
    if (dayMin > (schoolDay(sh.date) ? 3 : 8)*60) return p.n+' is under 16: at most '+(schoolDay(sh.date) ? '3 hours on a school day' : '8 hours a day')+'.';
    const wk = weekStart(sh.date), days = [0,1,2,3,4,5,6].map(i => addDays(wk,i)), school = days.some(schoolDay);
    const weekMin = others.filter(x => x.date >= wk && x.date < addDays(wk,7)).reduce((a,x) => a + shiftMin(x), 0) + (en - st);
    if (weekMin > (school ? 18 : 40)*60) return p.n+' is under 16: at most '+(school ? '18 hours in a school week' : '40 hours a week')+'.';
    return '';
  }

  // ---------- hours and pay ----------
  function weekHours(site, wk){ // worked minutes per person for the week starting wk, from time clock punches
    const end = addDays(wk, 7), byWho = {};
    (X().punches[site]||[]).forEach(p => {
      const d = dayOf(p.in); if (d < wk || d >= end) return;
      const n = whoKey(site, p); if (n) byWho[n] = (byWho[n]||0) + minutesOf(p);
    });
    return byWho;
  }
  // Worked minutes on one punch: breaks under 30 minutes are paid time (Wisconsin); an open punch counts up to now.
  // Dec 27 (a05, a06, a08): an open punch from an earlier day, or open over 12 h, is a missed clock-out. It counts 0 h in
  // every total (pay, Money, tax) until it is fixed, so nothing creeps up while it sits open. A stop time sent to the
  // owner closes it at its start (0 h, outFix) until they fix it.
  // Security read (Dec 27): a 6 PM to 1 AM shift is still a real shift after midnight. An open clock-in is "missed" only
  // once it is over 12 hours old, or it is from an earlier day and it is now past 4 AM.
  // fixw38 (anchor 26, a06): a clock-in marked "Not a real shift" stays on the record and counts 0 h (notOff).
  // A manager's mark on their own clock-in never counts (the screen doesn't offer it; this backs it up).
  const notOff = p => !!(p && p.notReal && !(p.notReal.byId && p.notReal.byId === p.pid));
  const staleOpen = p => !!p && !notOff(p) && !p.out && !!p.in && (Date.now() - new Date(p.in) > 12*36e5 || (dayOf(p.in) < today() && new Date().getHours() >= 4));
  const missedOut = p => staleOpen(p) || (!!p && !notOff(p) && !!p.out && p.out === p.in && !(p.edits || []).length);
  // fixw36 (anchor 24, a10): in 4:01, out 4:04 said "2 min" (the seconds counted). Punches from Dec 28, 2026 count the
  // minutes between the times shown; older ones keep their count, so a pay run saved before this never changes.
  const MIN_FROM = '2026-12-28';
  const spanMin = p => { const a = +new Date(p.in), b = p.out ? +new Date(p.out) : Date.now();
    return dayOf(p.in) >= MIN_FROM ? Math.floor(b/6e4) - Math.floor(a/6e4) : Math.round((b - a)/6e4); };
  const minutesOf = p => staleOpen(p) || notOff(p) ? 0 : Math.max(0, spanMin(p) - unpaidMin(p));
  const sinceText = p => (dayOf(p.in) === today() ? '' : DOW[new Date(dayOf(p.in)+'T12:00:00').getDay()]+' '+A.fmtDate(dayOf(p.in)).replace(/, \d{4}$/,'')+', ')+clockT(p.in);
  const possess = n => n + (/s$/i.test(n) ? '\'' : '\'s');
  // "Not counted: Sam's missing clock-out." for the missed clock-outs of those days (each total that leaves one out)
  // Anchor 10 (a02): a store with no staff or time clock yet has no punches list; read it without making one
  const missedIn = (from, to) => (((X() || {}).punches || {})[S().site] || []).filter(p => missedOut(p) && (!from || dayOf(p.in) >= from) && (!to || dayOf(p.in) <= to));
  A.missedText = (from, to) => { const L = missedIn(from, to); if (!L.length) return '';
    const n = [...new Set(L.map(p => possess(whoOf(S().site, p).replace(' (sample)',''))))]; return 'Not counted: '+n.join(', ').replace(/, ([^,]*)$/, ' and $1')+' missing clock-out'+(L.length > 1 ? 's' : '')+'.'; };
  // fixw37 (a05): who has a missed clock-out in those days, so pay lists don't also call them "no clock-ins"
  A.missedWho = (from, to) => missedIn(from, to).map(p => ({pid:p.pid || null, who:whoOf(S().site, p)}));
  A.missedNote = (from, to) => { const t = A.missedText(from, to); if (!t) return null; const p = missedIn(from, to)[0];
    return h('p',{class:'small missednote'}, t+' ', isMgr() ? h('button',{class:'linkbtn',type:'button',onclick:() => A.fixPunch(p.id)},'Fix it') : null); };
  // Every punch belongs to one person by their team id (pid), so a renamed person or two people with the same
  // first name never mix up hours. Punches from before ids were kept fall back to the name.
  function whoOf(site, p){ if (p.pid){ const t = ((X().team || {})[site] || []).find(x => x.id === p.pid); if (t) return t.n; } return p.who; }
  // Two people with the very same name (stress test, Dec 24: each was paid for both people's hours). Hours for a shared
  // name are counted by the person's id. A record kept with only that name belongs to nobody until someone says whose it
  // is (samename.js). x.split keeps the names that were shared once, so old records under them are still asked about.
  const teamOf = site => ((X().team || {})[site] || []);
  const shared = (site, n) => teamOf(site).filter(p => p.n === n).length > 1 || ((X().split || {})[site] || []).some(s => s.n === n);
  const keyOf = (p, site) => shared(site || S().site, p.n) ? p.id : p.n;
  function whoKey(site, p){ const t = p.pid && teamOf(site).find(x => x.id === p.pid); return t ? keyOf(t, site) : shared(site, p.who) ? null : p.who; }
  const hoursOf = (by, p) => by[keyOf(p)] || 0;
  const awayFor = (r, p) => r.pid ? r.pid === p.id : r.who === p.n && !shared(S().site, r.who);
  const sharedNames = () => [...new Set(team().map(p => p.n))].map(n => ({n:n.replace(' (sample)',''), people:team().filter(p => p.n === n)})).filter(g => g.people.length > 1);
  function tellApart(p){ const last = punches().filter(pu => pu.pid === p.id).map(pu => pu.in).sort().slice(-1)[0];
    return [p.n.replace(' (sample)','')+', '+A.tierName(p.tier).toLowerCase(), payOf(p).email || null, p.left ? 'left '+A.fmtDate(p.left) : null, last ? 'last clocked in '+A.fmtTime(last) : 'no clock-ins yet'].filter(Boolean).join(' · '); }
  function unclear(from, to){
    const site = S().site, twins = n => { const now = team().filter(p => p.n === n); if (now.length > 1) return {named:false, people:now};
      const s = ((X().split || {})[site] || []).find(x => x.n === n); return s ? {named:true, people:s.ids.map(id => team().find(p => p.id === id)).filter(Boolean)} : null; };
    const known = r => r.pid && team().some(p => p.id === r.pid), within = d => (!from || d >= from) && (!to || d <= to), out = [];
    const add = (kind, r, date, say) => { const t = !known(r) && within(date) && twins(r.who); if (t) out.push(Object.assign({kind, id:r.id, date, say}, t)); };
    punches().forEach(p => add('punch', p, dayOf(p.in), 'Clocked in '+A.fmtTime(p.in)+' to '+(p.out ? A.fmtTime(p.out) : 'now')+' as '+p.who));
    away().forEach(r => add('away', r, r.date, (AWAY[r.why] || 'Out')+' '+A.fmtDate(r.date)+(r.hours ? ', '+r.hours+' paid hours' : '')+', saved for '+r.who));
    // coming shifts are kept by name, so they are sorted out once each person has their own name
    sched().forEach(s => { if (!s.who || s.date < today()) return; const t = within(s.date) && twins(s.who); if (t && t.named) out.push(Object.assign({kind:'shift', id:s.id, date:s.date, say:'Shift '+shiftText(s)+' for '+s.who}, t)); });
    return out.sort((a,b) => b.date.localeCompare(a.date));
  }
  function giveTo(x, pid){ // returns its undo
    const r = ({punch:punches, away, shift:sched})[x.kind]().find(y => y.id === x.id), p = team().find(y => y.id === pid); if (!r || !p) return () => {};
    const was = {pid:r.pid, who:r.who};
    if (x.kind === 'shift') r.who = p.n; else { r.pid = pid; r.sorted = {by:A.me(), at:new Date().toISOString()}; }
    A.save(); return () => { if (was.pid) r.pid = was.pid; else delete r.pid; r.who = was.who; delete r.sorted; A.save(); };
  }
  // Gives each person who shares a name their own. '' or what to fix.
  function splitName(n, names){
    const site = S().site, low = s => String(s || '').replace(' (sample)','').trim().toLowerCase(), old = team().find(p => low(p.n) === low(n)), ids = names.map(x => x[0]);
    const next = names.map(x => String(x[1] || '').replace(/\s+/g, ' ').trim().slice(0, 40));
    if (next.some(x => !x)) return 'Type a name for each person.';
    if (next.some(x => low(x) === low(n))) return 'Give each of them a new name, not '+n+' alone, so old records are never mixed up.';
    if (new Set(next.map(low)).size < next.length) return 'Those names are the same. Make each one different.';
    const bad = next.find(nameTaken); if (bad) return bad+' is already used on the team.';
    const x = X(); x.split = x.split || {}; (x.split[site] = x.split[site] || []).push({id:uid(), n:old.n, ids, at:new Date().toISOString(), by:A.me()});
    ids.forEach((id, i) => { const p = team().find(y => y.id === id); if (!p) return; p.n = next[i];
      away().filter(r => r.pid === id).forEach(r => { r.who = p.n; }); });
    A.save(); return '';
  }
  const nameTaken = n => { const low = s => String(s || '').replace(' (sample)','').trim().toLowerCase(); return team().some(p => !/ \(sample\)$/.test(p.n) && low(p.n) === low(n)) || ((X().split || {})[S().site] || []).some(s => low(s.n) === low(n)); };
  // ns4 (grace): $971.13 over two weeks here, $971.14 on the pay run: half a cent fell either way by how it was added up
  // (by week or by day). Half a cent always rounds up, so every screen has one figure.
  const toCent = v => Math.round(v * 100 + 1e-6) / 100;
  function payFor(rate, minutes){
    const reg = Math.min(minutes, OT_WEEK*60), ot = Math.max(0, minutes - OT_WEEK*60);
    return {reg, ot, pay:toCent(rate*reg/60 + rate*1.5*ot/60)};
  }
  // Dec 28 (a09): a raise repriced every past week. Hours are priced at the rate in force on the day worked (A.rateOn).
  // dayMins(site, wk): worked minutes by person key, then by day. payDays(p, days, wk): one workweek's pay; with one rate
  // all week it is payFor. With two, each day at its own rate, and overtime's extra half at the week's average rate.
  function dayMins(site, wk){
    const r = rangeMins(site, wk, addDays(wk, 6)), out = {};
    Object.keys(r).forEach(n => { out[n] = {}; Object.keys(r[n]).forEach(d => { out[n][d] = r[n][d].m; }); });
    return out;
  }
  // w33 (a07): hours in a date range, the one rule for Payroll, Pay period, Timesheets and See the days: a punch counts
  // in the range that holds its day. Workweeks (Sunday to Saturday) only decide overtime: the minutes after the 40th
  // hour of the week are overtime on the day they fall, so a week split by two pay runs counts each hour once.
  // Returns {person key: {day: {m, ot, wk}}}.
  function rangeMins(site, from, to){
    const out = {}, L = ((X().punches || {})[site] || []), cap = OT_WEEK*60;
    for (let wk = weekStart(from); wk <= to; wk = addDays(wk, 7)){
      const end = addDays(wk, 7), all = {};
      L.forEach(p => { const d = dayOf(p.in); if (d < wk || d >= end) return;
        const n = whoKey(site, p); if (n){ const o = all[n] = all[n] || {}; o[d] = (o[d] || 0) + minutesOf(p); } });
      Object.keys(all).forEach(n => { let cum = 0;
        Object.keys(all[n]).sort().forEach(d => { const m = all[n][d], ot = Math.max(0, cum + m - cap) - Math.max(0, cum - cap); cum += m;
          if (d >= from && d <= to) (out[n] = out[n] || {})[d] = {m, ot, wk}; }); });
    }
    return out;
  }
  // One person's pay for days from rangeMins, by workweek: each day at the rate in force that day (A.rateOn), and
  // overtime's extra half at that week's average rate. {reg, ot, pay, rates, weeks:[{wk, from, to, reg, ot, pay, rate, rates}]}
  function rangePay(p, days){
    const at = d => +A.rateOn(p, d) || 0, by = {};
    Object.keys(days || {}).sort().forEach(d => { if (days[d].m > 0) (by[days[d].wk] = by[days[d].wk] || []).push(d); });
    const weeks = Object.keys(by).sort().map(wk => { const ds = by[wk], m = ds.reduce((a, d) => a + days[d].m, 0), ot = ds.reduce((a, d) => a + days[d].ot, 0),
      straight = ds.reduce((a, d) => a + days[d].m*at(d)/60, 0), rates = [...new Set(ds.map(at))];
      return {wk, from:ds[0], to:ds[ds.length - 1], reg:m - ot, ot, rate:at(ds[ds.length - 1]), rates, pay:toCent(straight + (m ? straight/m*0.5*ot : 0))}; });
    const sum = k => weeks.reduce((a, w) => a + w[k], 0);
    return {reg:sum('reg'), ot:sum('ot'), pay:+sum('pay').toFixed(2), rates:[...new Set([].concat(...weeks.map(w => w.rates)))], weeks};
  }
  function payDays(p, days, wk){
    const ds = Object.keys(days || {}).filter(d => days[d] > 0).sort(), m = ds.reduce((a, d) => a + days[d], 0);
    const at = d => +A.rateOn(p, d) || 0, rates = [...new Set(ds.map(at))], last = wk ? (addDays(wk, 6) < today() ? addDays(wk, 6) : today()) : today();
    if (rates.length < 2){ const r = rates.length ? rates[0] : at(last); return Object.assign(payFor(r, m), {rate:r, rates:[r]}); }
    const x = payFor(0, m), straight = ds.reduce((a, d) => a + days[d]*at(d)/60, 0);
    return Object.assign(x, {pay:toCent(straight + straight/m*0.5*x.ot), rate:at(ds[ds.length - 1]), rates});
  }
  const rateSay = x => (x.rates || [x.rate]).map(r => money(r)).join(' and ')+'/h';

  // A person's own week: hours from the time clock and, when their sign-in is linked, their pay estimate.
  // Wave 7 (zv309 #2): under an hour shows minutes, so a short clock-in never reads as "0 h".
  const hm = m => A.fmtHrs(m); // Anchor 7: to the minute, so hours x rate matches the pay
  // Wave 7 (zv307 #2, zv309 #2): the box names the week it shows; "this week" and today's punches only on this week.
  // w29 (security): "Show my pay" stays open across a redraw for the same person and week (My hours draws after the
  // redraw puts open sections back, so it shut within seconds). A lock or another screen closes it; shell.js's 30-second
  // pay lock still runs.
  let payOpen = '';
  document.addEventListener('ss-lock', () => { payOpen = ''; });
  window.addEventListener('hashchange', () => { payOpen = ''; });
  // byWeek ('this' | 'last'): My hours shows two weeks, so a time fix shows on its own week only (older ones on last week)
  function myWeek(wk, byWeek){
    const cur = wk === weekStart(today()), wkName = 'Your hours and pay: '+(cur ? 'this week' : 'week of '+A.fmtDate(wk).replace(/, \d{4}$/,''));
    const act = activeP(), signedIn = !!A.myRole && !act, me = act || (signedIn ? (A.myPay && team().find(p => p.id === A.myPay.id)) : person(whoAmI()));
    if (!me) return h('div',{class:'card soft'}, h('h2',null,'Your hours and pay'), h('p',{class:'small muted'},'Ask a manager to link your sign-in to your name on the team list. Then your hours and pay show here.'));
    const m = hoursOf(weekHours(S().site, wk), me), x = payDays(me, dayMins(S().site, wk)[keyOf(me)], wk), rate = x.rate, fx = fixesWaiting(me).filter(a => !byWeek || ((byWeek === 'last' || fixDayOf(a) >= wk) && fixDayOf(a) <= addDays(wk, 6))), shared = sharedDevice();
    const body = [
      // council r63: with a time fix waiting, the number is "so far, not final", never a bare $0.00
      h('p',null, hm(m)+' worked '+(cur ? 'this week' : 'that week')+(x.ot ? ' ('+A.fmtHrs(x.ot)+' overtime)' : '')+(rate && !shared ? ' · about '+money(x.pay)+' before taxes at '+rateSay(x) : '')+(fx.length ? ' (so far, not final: a time fix is waiting)' : '')),
      // Round 30 (zv152): "0 h · about $0.00" with a time fix waiting and nothing said about it. Show the fix and today's punches.
      fx.length ? h('p',{class:'timefixpay'}, h('span',{class:'chip amber'}, fx.length === 1 ? '1 time fix waiting' : fx.length+' time fixes waiting'), ' ',
          fx[0].q.replace(/^(?:TODAY: )?TIME FIX: /, '').replace(/ Please fix my start time\.$/, ''), ' These hours change once the owner fixes it.') : '',
      (() => { if (!cur) return ''; const td = punches().filter(pu => mine(pu, me) && dayOf(pu.in) === today());
        // fixp15 (p32 #1): breaks show too, so staff can check a break (or an Undo) counted right
        const bk = pu => brkSeen(pu).map(b => ', break '+clockT(b.s)+(b.e ? ' to '+clockT(b.e)+' ('+brkMin(b, pu)+' min'+(brkMin(b, pu) >= 30 ? ', unpaid' : ', paid')+')' : ' (on break now)')).join('');
        return td.length ? h('p',{class:'small mytoday'}, 'Today: '+td.map(pu => 'in '+clockT(pu.in)+bk(pu)+(pu.out ? ', out '+clockT(pu.out) : ', still clocked in')).join(' · ')) : ''; })(),
      // fixw37 (a06): a manager or the owner said these hours look right
      (() => { const o = hrsOkOf(wk, addDays(wk, 6)); const sd = d => A.fmtDate(d).replace(/, \d{4}$/,'');
        return o ? h('p',{class:'small hrsokline'}, '✓ '+hrsOkSay(o, me)+(o.from === wk && o.to === addDays(wk, 6) ? '' : ' (hours for '+sd(o.from)+' to '+sd(o.to)+')')) : ''; })()];
    // Wave 5 (zv293 #2, council r123 #5): on a shared device the next person may be looking. Pay waits for a
    // tap, and the card doesn't promise "only you can see this".
    // Anchor 18 (a11): hours were hidden too, so checking that a clock-in counted took a tap. Hours show; only dollars wait.
    if (shared) return h('div',{class:'card soft'}, h('h2',null, wkName), ...body,
      rate ? h('details',{class:'mypay',open:payOpen === me.id+'|'+wk,ontoggle:e => { const k = me.id+'|'+wk; if (e.target.open) payOpen = k; else if (payOpen === k) payOpen = ''; }}, h('summary',null,'Show my pay'),
        h('p',null, 'About '+money(x.pay)+' before taxes at '+rateSay(x)+(fx.length ? ' (so far, not final)' : '')+'.')) : null,
      h('p',{class:'small muted'},'This is a shared device. Others near it can see this screen, so close it when you are done.'));
    return h('div',{class:'card soft'}, h('h2',null, wkName), ...body,
      h('p',{class:'small muted'},'Only you, managers and the owner can see this.'));
  }

  // Wave 6 (zv295, council r124 B11): "My hours and pay" for the person tapped in (or signed in): only their own shifts,
  // hours and pay. On the shared tablet it opens with their PIN and closes on Switch or the auto-lock.
  function myHours(v){
    v.append(head('Pay · '+A.site().name, 'My hours and pay', 'Only your own shifts, hours and pay.'));
    const gate = A.pinGate('My hours and pay'); if (gate){ v.append(gate); return; }
    return ensure().then(() => {
      const me = activeP() || (A.myRole ? mePerson() : person(meName())), wk = weekStart(today());
      if (!me){ v.append(myWeek(wk)); return; }
      const wait = okWaiting().filter(o => o.pid ? o.pid === me.id : o.who === me.n);
      const sw = stopWaitSay(me); // fixw34 (anchor 22, a11)
      if (wait.length || sw) v.append(h('div',{class:'card okcard'}, h('h2',null,'Times waiting for an OK'), h('p',{class:'small muted'},'These are not in your hours yet.'), h('ul',null, wait.map(okRow), sw ? sw.split(' · ').map(t => h('li',{class:'stopwait'}, t)) : null)));
      const up = sched().filter(s => s.who === me.n && s.date >= today()).sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start)).slice(0, 5);
      v.append(h('div',{class:'card myshifts'}, h('h2',null,'Your next shifts'),
        up.length ? h('ul',null, up.map(s => h('li',null, noteText(s)))) : h('p',{class:'muted'},'Nothing scheduled yet. Your manager adds shifts.')));
      // Wave 7 (zv307 #1): on the shared tablet both boxes start folded; pay shows after "Show my pay".
      [[wk, 'This week'], [addDays(wk, -7), 'Last week']].forEach(([w, t]) => { const c = myWeek(w, w === wk ? 'this' : 'last'), h2 = c.querySelector('h2');
        if (h2) h2.textContent = t+': hours and pay'; v.append(c); });
      if (sharedDevice()) v.append(h('div',{class:'row'}, h('button',{class:'btn ghost',type:'button',onclick:() => A.lockNow()},'Done: lock the tablet')));
    });
  }

  // ---------- schedule (week view) ----------
  // Good-practice checks (Nov 2026 research): post schedules 14 days ahead (the fair-workweek standard; Wisconsin
  // has no such law) and leave at least 10 hours between a closing shift and the next opening shift.
  const NOTICE_DAYS = 7, REST_HOURS = 10, noticeSaid = new Set(); // w33 (a09): only under a week's notice, said softly
  // Anchor 17 (a09): the short-notice line showed for Kayla's Saturday but not Sam's Tuesday (a repeat-days add, or Sam
  // already named once). Now every new or changed shift inside 14 days says it, once per person and day.
  const noticeSay = (who, dates, changed) => { const p = who && person(who); if (!p || p.tier === 'owner' || (A.samePerson && A.samePerson(who, A.me()))) return '';
    const d0 = new Date(isoDay(new Date())+'T12:00:00'), L = dates.filter(d => changed || !noticeSaid.has(p.n+'|'+d)).map(d => Math.round((new Date(d+'T12:00:00') - d0) / 864e5)).filter(n => n >= 0 && n < NOTICE_DAYS);
    if (!L.length) return ''; dates.forEach(d => noticeSaid.add(p.n+'|'+d)); const n = Math.min(...L);
    // w31 (a04): a shift starting today said "Only 1 day's notice". (a09): the line came after every save: a shift that
    // starts today always says so; the rest once a week for each manager on this device.
    if (!n) return ' Starts today: no notice. Check it works for '+bareN(p.n)+'.';
    // w33 (a09): once for each week of shifts (not once per calendar week), and no lecture
    const k = 'ss-noticeseen:'+((A.myPay && A.myPay.id) || A.me()), wk = weekStart(dates.slice().sort()[0]);
    try { if (localStorage.getItem(k) === wk) return ''; localStorage.setItem(k, wk); } catch(e){}
    return ' Only '+n+(n === 1 ? ' day\'s' : ' days\'')+' notice. Check it works for '+bareN(p.n)+'.'; };
  // w33 (a08): a tap that landed as the screen changed turned on Photo proof with only a toast. Each one-tap switch
  // on Team (Under 16, 16 or 17, Photo proof) has Undo in its message.
  const AGE_KEYS = ['under16', 'band', 'photoProof'];
  const ageWas = p => AGE_KEYS.reduce((o, k) => (o[k] = p[k], o), {});
  const ageToast = (p, was, msg) => A.undoToast(msg, () => { AGE_KEYS.forEach(k => { if (was[k] === undefined) delete p[k]; else p[k] = was[k]; }); A.save(); A.route(); toast('Put back for '+bareN(p.n)+'.'); });
  function restProblem(who, list, wk, only){
    const mine = list.filter(s => s.who === who).map(s => {
      const st = new Date(s.date+'T'+s.start+':00'), en = new Date(s.date+'T'+s.end+':00'); if (en <= st) en.setDate(en.getDate()+1); return {s, st, en}; })
      .sort((a,b) => a.st - b.st);
    for (let i = 1; i < mine.length; i++){
      const gap = (mine[i].st - mine[i-1].en) / 36e5;
      if (only && mine[i].s.id !== only && mine[i-1].s.id !== only) continue;
      if (gap >= 0 && gap < REST_HOURS && mine[i].s.date !== mine[i-1].s.date && (!wk || mine[i].s.date >= wk && mine[i].s.date < addDays(wk,7)))
        return who+' has only '+(Math.round(gap*10)/10)+' hours between shifts on '+A.fmtDate(mine[i-1].s.date)+' and '+A.fmtDate(mine[i].s.date)+'. Aim for at least '+REST_HOURS+'.';
    }
    return '';
  }

  // Round 56 (zv259, zv260): coming back showed the last-browsed week (all zeros, "No one has clocked in"), which
  // read as lost punches. The week you browse to is kept only while you stay; arriving opens this week.
  // Anchor 22 (a09): a reload is staying, so the Schedule week browsed to is kept for this tab (sessionStorage) until you leave.
  const WKKEY = 'ss-schedwk', wkSet = w => { schedWk = w; try { w ? sessionStorage.setItem(WKKEY, w) : sessionStorage.removeItem(WKKEY); } catch(e){} };
  let schedWk = null, tsWk = null;
  try { if (/^#\/schedule(\/|$)/.test(location.hash)) schedWk = (/^\d{4}-\d\d-\d\d$/.exec(sessionStorage.getItem(WKKEY) || '') || [null])[0]; else sessionStorage.removeItem(WKKEY); } catch(e){}
  try { delete S().schedWeek; delete S().tsWeek; } catch(e){}
  window.addEventListener('hashchange', () => { const pg = (location.hash.split('/')[1] || '').split('?')[0];
    if (pg !== 'schedule') wkSet(null); if (pg !== 'timesheets') tsWk = null; });
  // Two shifts for one person that overlap on the same day (zv256: the same Wed shift added twice doubled the hours).
  const overlapOf = (sh, list) => sh.who && list.find(s => s.id !== sh.id && s.who === sh.who && s.date === sh.date && tmin(s.start) < tmin(sh.end) && tmin(sh.start) < tmin(s.end));
  // Who isn't working on a day: everyone but the owner with no shift that day (and not the person out sick).
  // Wave 3 (zv273): a shift someone can't work keeps who and why (sick, time off, other), never medical detail.
  const OUTWHY = {sick:'out sick', off:'time off', other:'out'};
  const outText = o => o.who.replace(' (sample)','')+' '+(OUTWHY[o.why] || 'out');
  // Dec 27 (a09): a day off is its own record (away, per person and day), so it stays after the open shift is gone.
  const offOn = (n, d) => { const p = n && !shared(S().site, n) && person(n); return n ? away().find(r => r.date === d && (p ? awayFor(r, p) : r.who === n)) : null; };
  const awayName = r => { const p = r.pid && team().find(y => y.id === r.pid); return (p ? p.n : r.who || '').replace(' (sample)',''); };
  const OFFWORD = {sick:'out sick', off:'off', other:'out'};
  const offNote = (n, d) => { const r = offOn(n, d); const dn = dayName(d); return r ? n.replace(' (sample)','')+' is '+(OFFWORD[r.why] || 'out')+' '+(/^To/.test(dn) ? dn.toLowerCase() : 'on '+dn)+'.' : ''; };
  const freeOn = d => active().filter(p => p.tier !== 'owner' && !pastLast(p, d) && !sched().some(s => s.date === d && (s.who === p.n || (s.out && s.out.who === p.n))));
  // Sick call (zv260): today's day, the shifts still open, and who isn't working today, each one tap from covering.
  // Wave 9 (zv329 #2, council r126 D): first who is sick (their shift today), then who covers, or "No one yet". The cover
  // takes that same shift, so no hours count twice. A new cover shift is made only when nobody is on today at all.
  // Dec 27 (a08): with no schedule, who usually works this weekday, from clock-ins on the last 4 same weekdays
  const usualOn = d => { const days = [7, 14, 21, 28].map(n => addDays(d, -n)), n = {};
    punches().forEach(pu => { if (!pu.in || !days.includes(dayOf(pu.in))) return; const per = (pu.pid && team().find(x => x.id === pu.pid)) || person(pu.who);
      if (per && per.tier !== 'owner' && !per.left && !pastLast(per, d)) n[per.id] = (n[per.id] || 0) + 1; });
    return active().filter(p => n[p.id]).sort((a, b) => n[b.id] - n[a.id]); };
  const usualLine = (d, tag) => { const u = usualOn(d); return u.length ? h(tag || 'p',{class:'small usualline'}, h('b',null,'Usually here on '+new Date(d+'T12:00:00').toLocaleDateString('en-US', {weekday:'long'})+'s: '), u.map(p => bareN(p.n)).join(', ')+' (from clock-ins).') : null; };
  let coverAt = null; // w23: the From/To for a new cover shift, kept through a redraw
  // the sick person's usual times on this weekday: their latest clock-in on the last 4 same weekdays, to 15 minutes
  const sickTimes = (n, d) => { const per = n && person(n); if (!per) return null; const days = [7, 14, 21, 28].map(k => addDays(d, -k));
    const pu = punches().filter(x => x.in && x.out && days.includes(dayOf(x.in)) && mine(x, per) && dayOf(x.out) === dayOf(x.in)).sort((a, b) => b.in.localeCompare(a.in))[0];
    const a = pu && q15(new Date(pu.in)), b = pu && q15(new Date(pu.out));
    return a && b && b > a ? {start:a, end:b, from:bareN(n)+'\'s usual '+new Date(d+'T12:00:00').toLocaleDateString('en-US', {weekday:'long'})+' times'} : null; };
  const coverSay = (nm, b) => 'Add '+nm+' to cover'+(b.start && b.end && b.end > b.start ? ' '+tShort(b.start)+' to '+tShort(b.end) : '');
  const reCover = e => { const c = e.target.closest('.cover'); if (c) c.querySelectorAll('.coveradd').forEach(x => { x.textContent = coverSay(x.dataset.n, coverAt); }); };
  let sickPick = null; // the shift just marked out sick here; the cover goes to it
  let sickWho = null; // wave 10 (zv332 #5): someone sick today who had no shift here; the cover gets a new shift
  function coverCard(){
    const d = today(), list = sched().filter(s => s.date === d).sort((a,b) => a.start.localeCompare(b.start));
    const outToday = p => away().some(r => r.date === d && awayFor(r, p));
    const open = list.filter(s => !s.who), on = list.filter(s => s.who), mgr = isMgr(), usual = list.length ? [] : usualOn(d).map(p => p.id);
    // usual people for this weekday first when the day has no schedule
    const free = freeOn(d).filter(p => !outToday(p)).sort((a, b) => (usual.indexOf(a.id) + 1 || 99) - (usual.indexOf(b.id) + 1 || 99));
    // anchor 11 (a08): "Not working today" while clocked in. w31 (a08): or after sending a start time (workState)
    const WS = {in:'On the clock now (no shift today)', sent:'Working today: start time sent (no shift today)', out:'Worked earlier today (no shift today)'};
    if (sickWho && !away().some(r => r.date === d && r.who === sickWho)) sickWho = null;
    const target = open.find(s => s.id === sickPick) || open[0];
    const picked = sickWho || (target && target.id === sickPick && target.out && target.out.why === 'sick' ? target.out.who : null);
    // w23 (a08): a new cover shift was fixed at 10 to 3. From/To boxes, filled from the sick person's usual times (clock-ins)
    // w24 (a08): times typed before tapping who is sick are kept (they went back to 10:00 and 15:00)
    const key = d+'|'+(sickWho || ''); if (!coverAt || coverAt.key !== key) coverAt = coverAt && coverAt.typed && coverAt.key.split('|')[0] === d ? Object.assign(coverAt, {key, from:''})
      : Object.assign({key}, sickTimes(sickWho, d) || {start:lastShift.start || '10:00', end:lastShift.end || '15:00'});
    const base = target || coverAt;
    const canAdd = !!target || !list.length || !!sickWho;
    const add = p => { let sh = target;
      if (sh){ const bad = minorProblem(p, Object.assign({}, sh, {who:p.n}), sched()); if (bad) return toast(bad); sh.who = p.n; }
      else if (!list.length || sickWho){ if (!base.start || !base.end || base.end <= base.start) return toast('Pick From and To first (To after From).');
        sh = {id:uid(), date:d, start:base.start, end:base.end, who:p.n, cover:true}; if (sickWho) sh.coverFor = sickWho; const bad = minorProblem(p, sh, sched()); if (bad) return toast(bad); sched().push(sh); }
      else return toast('First tap who is sick. Their shift then goes to '+p.n.replace(' (sample)','')+'.');
      schedLog('Added '+p.n.replace(' (sample)','')+' to cover '+tShort(sh.start)+' to '+tShort(sh.end)+' on '+fmtDay(d), 'cover', sh.id); gaveId = sh.id;
      { const was = sh.coverFor || (sh.out && sh.out.who); tellOffer(p.n, 'You work '+tellSpan(sh)+(was ? ' (covering for '+bareN(was)+')' : '')+'.', d); }
      sickPick = null; sickWho = null; coverAt = null; coverGone = null; A.save(); A.route(); tellToast(A.samePerson(p.n, meName()) ? 'You\'re covering '+tShort(sh.start)+' to '+tShort(sh.end)+' today.' : p.n.replace(' (sample)','')+' covers '+tShort(sh.start)+' to '+tShort(sh.end)+' today. Text or call them so they know.', p.n); }; // anchor 3 (a08): not "text them" when it's you
    const noOne = () => { sickPick = null; sickWho = null; toast('The shift stays open on Schedule. The sick day is saved on Timesheets.'); location.hash = '#/schedule'; };
    return h('div',{class:'card cover',id:'sched-cover',tabindex:'-1'}, h('h2',null,'Who could cover today'),
      h('p',{class:'small'}, list.length ? 'Today: '+list.map(s => (s.who || 'Open'+(s.out ? ' ('+outText(s.out)+')' : ''))+' '+tShort(s.start)+' to '+tShort(s.end)+(mgr && notTold(s) ? ' (not told yet)' : '')).join(' · ') : 'No shifts on today\'s schedule yet.'),
      list.length ? null : usualLine(d),
      // Wave 10 (zv332 #5): everyone on the team can be the one who is sick, shift today or not
      // anchor 17 (a08): after the pick, step 1 shows done and "2. Who covers?" leads
      picked ? h('p',{class:'msg sickdone'}, h('b',null, '✓ 1. '+bareN(picked)+' is out sick today.'), h('br'), mgr ? h('b',null,'2. Who covers? ') : null, !free.length ? null : mgr ? 'Pick a person below, or tap No one yet.' : 'Pick a person below.') : null,
      mgr && (on.length || free.length) && !picked ? h('div',{class:'sickpick'}, h('p',{class:'small'}, h('b',null,'1. Who is sick? '), on.length ? 'Tap their name. A shift stays on the schedule, open.' : 'Tap their name. They don\'t need a shift on the schedule.'),
        h('div',{class:'row'}, on.map(s => h('button',{class:'btn sm'+(on.length === 1 ? '' : ' ghost'),type:'button',onclick:() => markOut(s, 'sick')}, s.who.replace(' (sample)','')+' is sick ('+tShort(s.start)+' to '+tShort(s.end)+')')),
          free.map(p => h('button',{class:'btn ghost sm sicknoshift',type:'button',onclick:() => sickNoShift(p)}, p.n.replace(' (sample)','')+' is sick (no shift today)')))) : null,
      open.length && !picked ? h('p',{class:'msg'}, h('b',null, open.length === 1 ? '1 shift needs someone. ' : open.length+' shifts need someone. '), !free.length ? null : mgr ? (on.length ? '2. Who covers? ' : '')+'Pick a person below, or tap No one yet.' : 'Pick a person below.') : null,
      mgr && list.length && !target && !sickWho ? h('p',{class:'small muted'},'Tap who is sick first. Their shift then goes to the person who covers, so no hours count twice.') : null,
      mgr && canAdd && !target && free.length ? h('div',{class:'row covertimes'}, h('label',{class:'f'},'Cover from', h('input',{type:'time',name:'cfrom',value:coverAt.start,oninput:e => { coverAt.start = e.target.value; coverAt.typed = true; reCover(e); }})),
        h('label',{class:'f'},'To', h('input',{type:'time',name:'cto',value:coverAt.end,oninput:e => { coverAt.end = e.target.value; coverAt.typed = true; reCover(e); }})), coverAt.from ? h('span',{class:'small muted'}, coverAt.from) : null) : null,
      free.length ? h('div',{class:'list'}, free.map(p => h('div',{class:'item'}, h('b',null, p.n), h('span',{class:'small muted'}, WS[workState(p)] || 'Not working today'),
        mgr && canAdd ? h('button',{class:'btn sm',type:'button',onclick:() => add(p)}, target ? p.n.replace(' (sample)','')+': cover '+tShort(target.start)+' to '+tShort(target.end) : h('span',{class:'coveradd','data-n':bareN(p.n)}, coverSay(bareN(p.n), base))) : null,
        coverAsk(p, base, mgr && canAdd ? add : null))))
        // Dec 27 (a08): a manager reading "call the manager on duty" is told to call themselves
        // fixp14 (p29): with shifts open in a small team nobody is left, not "everyone is working": who to reach, and the door note
        : open.length ? noneFree() : h('p',{class:'muted'},'Everyone is already working today. '+(!bossHere() ? 'Call the owner or the manager on duty.' : S().tier === 'owner' ? 'Ask someone to come in early or stay late.' : 'Ask someone to come in early or stay late, or call the owner.')),
      mgr && (target || sickWho) ? h('div',{class:'row'}, h('button',{class:'btn quiet sm nocover',type:'button',onclick:noOne},'No one yet')) : null,
      mgr ? null : phoneOnly('Mark who is out and who covers') || (free.length ? h('p',{class:'small muted'},'Ask a manager to add the person. Only managers change the schedule.') : null));
  }

  // fixp14 (p29): nobody free: Call/Text the owner and the manager on duty (phones this person already sees: phoneFor), and a
  // "Close early or open late" note for the door. Closing early stays the owner's rule (Need a decision? limits).
  function noneFree(){ const d = today(), me = meP(), boss = active().filter(p => (p.tier === 'owner' || p.tier === 'manager') && !(me && (p.id === me.id || A.samePerson(p.n, me.n))) && !outToday(p.n))
      .sort((a, b) => (a.tier === 'owner' ? 0 : 1) - (b.tier === 'owner' ? 0 : 1)).filter((p, i, L) => p.tier === 'owner' || L.findIndex(q => q.tier === 'manager') === i);
    const say = outSay()+' Nobody else on the team is free. What should we do?', store = A.site().name;
    const reach = boss.map(p => { const ph = phoneFor(p), role = p.tier === 'owner' ? 'owner' : 'manager', f0 = bareN(p.n).split(' ')[0], stand = /^(owner|manager|store|shop|the|boss)$/i.test(f0), f = stand ? 'the '+role : f0;
      return h('li',null, h('b',null, stand ? 'The '+role : f+' ('+role+')'), ' ', ph.replace(/\D/g, '').length >= 7 ? h('span',{class:'row'}, h('a',{class:'btn ghost sm',href:'tel:'+ph},'Call '+f), h('a',{class:'btn ghost sm',href:'sms:'+ph+'?&body='+encodeURIComponent('Hi'+(stand ? '' : ' '+f)+', '+say)},'Text '+f))
        : h('span',{class:'small muted'},'No phone for '+f+' in the app.')); });
    const early = ((((S().handbook || {})[S().site] || {}).away || {}).lim || {}).early, own = S().tier === 'owner';
    const door = store+': We are short on staff today, so we are closing early at ___ (or opening late at ___). Sorry for the trouble, and thank you!';
    return h('div',{class:'nofree'}, h('p',null, h('b',null,'No one else on the team is free today.')),
      reach.length ? h('ul',{class:'wxlist'}, reach) : null,
      !own && A.viewOn('needowner') ? h('p',{class:'small'}, h('a',{href:'#/needowner',onclick:tellOut},'Send it to the owner in the app ›')) : null,
      h('p',{class:'small'}, h('b',null,'Close early or open late? '), own ? 'Fill in the times, then put it on the door.' : early === 'yes' ? 'The owner lets you when nobody can cover.' : early === 'no' ? 'The owner\'s rule is to stay open on posted hours: call them first.' : 'Ask the owner first.'),
      h('p',{class:'wxdoor'}, door), h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:e => A.copy ? A.copy(door, e.currentTarget) : null},'Copy the door note'))); }
  // Wave 10 (zv332 #5): sick today with no shift: the record on Timesheets, then who covers
  function sickNoShift(p){
    const r = {id:uid(), who:p.n, pid:p.id, date:today(), why:'sick', at:new Date().toISOString(), by:A.me && A.me()};
    away().push(r); sickWho = p.n; A.save(); toast(p.n.replace(' (sample)','')+' is out sick today. Saved on Timesheets.'); A.route();
  }
  function markOut(s, why){ // the shift stays, open, so the gap shows
    const was = JSON.parse(JSON.stringify(s)), wasPick = sickPick; let rec = null;
    s.out = {who:s.who, why, at:new Date().toISOString(), by:A.me && A.me()};
    // Wave 9 (zv329 #1, council r126 D): the sick or off day is also kept as its own record (Timesheets), so removing
    // or filling the shift never loses it. Payroll and the law need it.
    const per = !shared(S().site, s.who) && person(s.who);
    if (!away().some(r => r.date === s.date && (per ? awayFor(r, per) : r.who === s.who))){
      const r = rec = {id:uid(), who:s.who, date:s.date, why, at:s.out.at, by:s.out.by, start:s.start, end:s.end}; if (per) r.pid = per.id; away().push(r); }
    // Anchor 10 (a09): time off read cold. It says it was a yes, with the day and times.
    const tl = why === 'sick' ? 'You are marked out sick '+tellDay(s.date)+', so you don\'t work '+tLong(s.start)+' to '+tLong(s.end)+'. Feel better.' : 'Approved: you\'re off '+tellDay(s.date)+' ('+tLong(s.start)+' to '+tLong(s.end)+').';
    const told = 'You work '+tellSpan(s)+'.', had = tellQ.some(q => q.who === s.who && q.lines.includes(told));
    tellTake(s.who, told); tellOffer(s.out.who, tl, s.date); // a "you work" not sent yet is dropped, not sent next to "you're off"
    s.who = null; if (s.date === today()) sickPick = s.id; A.save();
    // Anchor 10 (a09, a08): it saved at once with no Undo. Undo puts the shift back as it was and takes back the Tell.
    const undo = () => { restoreShift(was); if (rec) X().away[S().site] = away().filter(r => r.id !== rec.id); tellTake(was.who, tl); if (had) tellOffer(was.who, told, was.date); sickPick = wasPick;
      A.save(); toast('Put back: '+bareN(was.who)+' works '+tShort(was.start)+' to '+tShort(was.end)+' '+tellDay(was.date)+'.'); if (location.hash === '#/schedule/cover') location.hash = '#/schedule'; else A.route(); };
    tellToast(outText(s.out).replace(' out', ' is out').replace(' time off', ' has time off')+'. The shift is open now.', s.out.who, undo);
    if (s.date === today() && location.hash !== '#/schedule/cover') location.hash = '#/schedule/cover'; else A.route();
  }
  // Wave 3 (zv276): the days the store is open (store hours if known, else every day), and which have nobody yet.
  const DKEY = ['sun','mon','tue','wed','thu','fri','sat'];
  // Wave 4 (zv286, council r122 #22): a manager marks a day closed (a holiday), and the coverage line skips it.
  const closed = () => { const x = X(); x.closed = x.closed || {}; return (x.closed[S().site] = x.closed[S().site] || {}); };
  const isClosed = d => !!closed()[d];
  // fixw42 (b04): a short note on a day ("Book club 6:30"), kept with the schedule. Staff see it on that day's shift
  // and on Today. Anyone on the team can read it, so the box says no private reasons.
  const dayNotes = () => { const x = X(); x.dayNote = x.dayNote || {}; return (x.dayNote[S().site] = x.dayNote[S().site] || {}); };
  const dayNote = d => { const n = ((S().shifts && S().shifts.dayNote) || {})[S().site]; return (n && n[d] && n[d].t) || ''; };
  const noteText = s => shiftText(s)+(dayNote(s.date) ? ' · '+dayNote(s.date) : '');
  let noteOn = null; // the day whose note box is open (kept over a redraw)
  function noteBox(d){ const was = dayNote(d), nm = DOW[new Date(d+'T12:00:00').getDay()]+' '+fmtDay(d);
    const i = h('input',{type:'text',name:'daynote',maxlength:60,value:was,placeholder:'Book club 6:30','aria-label':'Note for '+tellDay(d)});
    const put = t => { const N = dayNotes(); if (t) N[d] = {t, by:A.me ? A.me() : '', at:new Date().toISOString()}; else delete N[d]; noteOn = null;
      schedLog(t ? 'Day note on '+fmtDay(d)+': '+t : 'Removed the day note on '+fmtDay(d)); A.save(); A.route(); };
    const save = () => { const t = i.value.replace(/\s+/g, ' ').trim().slice(0, 60); if (!t && !was){ i.focus(); return toast('Type the note first, like "Book club 6:30".'); }
      put(t); A.undoToast(t ? 'Note on '+nm+': '+t+'. Staff see it on that day.' : 'Note on '+nm+' removed.', () => { const N = dayNotes(); if (was) N[d] = {t:was, at:new Date().toISOString()}; else delete N[d]; A.save(); A.route(); toast('Put back.'); }); };
    i.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); save(); } });
    setTimeout(() => { if (i.isConnected && document.activeElement === document.body) i.focus({preventScroll:true}); }, 0);
    return h('div',{class:'daynotebox'}, h('label',{class:'f small'},'Note for this day (everyone sees it; no private reasons)', i),
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:save},'Save note'), was ? h('button',{class:'linkbtn small',type:'button',onclick:() => { i.value = ''; save(); }},'Remove note') : null,
        h('button',{class:'btn quiet sm',type:'button',onclick:() => { noteOn = null; A.route(); }},'Cancel'))); }
  // w22 (a06): the store's regular closed days (Store facts: "Regular closed days", or no hours on that day)
  const regShut = d => !!(A.facts && A.facts.closedDay && A.facts.closedDay(d));
  const openDays = days => days.filter(d => !isClosed(d) && !regShut(d));
  // w22 (a04): the one-tap close sat above Add a shift and got tapped by accident, so it asks first (with Undo after)
  // fixw42 (b04): the ask names the shifts that day, so a wrong tap shows what it touches
  function setClosed(d, on){ const nm = DOW[new Date(d+'T12:00:00').getDay()]+' '+fmtDay(d), L = sched().filter(s => s.date === d).sort((a, b) => a.start.localeCompare(b.start)), n = L.length;
    const says = L.slice(0, 4).map(s => (s.who ? bareN(s.who) : 'Open shift')+' '+tShort(s.start)+' to '+tShort(s.end)).join(', ')+(n > 4 ? ' and '+(n - 4)+' more' : '');
    if (on && !confirm('Close the store on '+nm+'? '+(n ? 'Shifts that day: '+says+'. '+(n > 1 ? 'They stay' : 'It stays')+' on the schedule and still count'+(n > 1 ? '' : 's')+' until you remove '+(n > 1 ? 'them' : 'it')+'.' : 'The schedule and sales will skip that day.'))) return;
    if (on) closed()[d] = true; else delete closed()[d]; A.save(); A.route();
    if (on) A.undoToast(nm+' is marked closed. The schedule skips it.', () => { delete closed()[d]; A.save(); A.route(); toast(nm+' is open again.'); }, 0, 'Undo: open '+nm); else toast(nm+' is open again.'); }
  function coveredLine(days){
    const open = openDays(days), left = open.filter(d => d >= today()), none = left.filter(d => !sched().some(s => s.date === d && s.who));
    if (!left.length) return null;
    const nm = d => DOW[new Date(d+'T12:00:00').getDay()]+' '+fmtDay(d), hol = d => A.holidayName && A.holidayName(d) ? ' ('+A.holidayName(d)+')' : '';
    const shut = days.filter(d => isClosed(d) || regShut(d));
    // Dec 27 (a07, a09): "Nobody yet: Sun Dec 27, Fri Jan 1 (New Year's Day)." A holiday is named, so closing it is an easy pick.
    const say = none.filter((d, i) => i < 3 || hol(d)); // a holiday is always named, even past the first 3
    // w27 (a09): it read "Nobody yet: ." (the days, in bold, came apart from it). One bold piece, days and all.
    return h('p',{class:'msg small covered'}, none.length ? h('b',null, 'Nobody yet: '+say.map(d => nm(d)+hol(d)).join(', ')+(none.length > say.length ? ' and '+(none.length-say.length)+' more' : '')+'.')
      : left.length === open.length ? 'All '+open.length+(open.length < 7 ? ' open' : '')+' days covered.' : 'Every day left this week is covered.',
      shut.length ? ' Closed: '+shut.map(nm).join(', ')+'.' : '');
  }
  // Someone leaving can't be booked after their last day (zv276).
  const pastLast = (p, d) => !!(p && p.leaving && d > p.leaving);
  // Dec 27 (a09): staff ask for a day off in the app. A manager taps Approve under Asked of you (knowhow.js): it becomes
  // the day-off record, their shift that day goes open with why, and the answer shows on their Schedule.
  // Anchor 11 (a09): a range of days (a.offTo) and a note; the manager sees the answer before it goes, adds a line if
  // they like, and Decline is sent the same way. Both are kept on the ask (reply) and posted as a Tell note.
  const offDays = a => { const out = [], end = a.offTo && a.offTo > a.off ? a.offTo : a.off; for (let d = a.off; d <= end && out.length < 14; d = addDays(d, 1)) out.push(d); return out; };
  const offSpan = a => tellDay(a.off)+(a.offTo && a.offTo > a.off ? ' to '+tellDay(a.offTo) : '');
  const offPer = a => { const byPid = a.pid && team().find(p => p.id === a.pid); return (byPid && A.samePerson(byPid.n, a.by) ? byPid : null) || team().find(p => A.samePerson(p.n, a.by)); }; // security read: the pid must match who asked
  const offShifts = (per, a) => (!per || shared(S().site, per.n) ? [] : sched().filter(s => offDays(a).includes(s.date) && s.who === per.n).sort((x, y) => (x.date+x.start).localeCompare(y.date+y.start)));
  const offLine1 = (a, yes) => { const many = offDays(a).length > 1, sh = offShifts(offPer(a), a);
    if (!yes) return 'Your time off '+offSpan(a)+' is not approved.';
    return 'Your day'+(many ? 's' : '')+' off '+offSpan(a)+(many ? ' are' : ' is')+' approved.'+(sh.length ? ' You don\'t work '+sh.map(s => (many ? DOW[new Date(s.date+'T12:00:00').getDay()]+' ' : '')+tLong(s.start)+' to '+tLong(s.end)).join(many ? ', ' : ' or ')+(many ? '.' : ' that day.') : ''); };
  A.offAnswer = (a, yes, extra) => { if (!isMgr() || !a || !a.off) return; ensure().then(() => {
    const per = offPer(a), nm = String(per ? per.n : a.by || 'them').replace(' (sample)','');
    if (yes && !per) return toast('Could not find '+nm+' on the team list. Tap Decline to write back instead.');
    const at = new Date().toISOString(), by = A.me && A.me(), text = tellText([offLine1(a, yes)], extra), theirs = yes ? offShifts(per, a) : [];
    if (yes){ offDays(a).forEach(d => { if (!offOn(per.n, d)) away().push({id:uid(), who:per.n, pid:per.id, date:d, why:'off', at, by}); });
      theirs.forEach(s => { s.out = {who:s.who, why:'off', at, by}; s.who = null; });
      schedLog('Approved time off for '+nm+' on '+offSpan(a)); }
    Object.assign(a, {reply:tellShow(text), repliedBy:by, repliedAt:at, done:'reply'}, yes ? {offOk:true} : {offNo:true});
    if (per) tellPost(per.n, text, yes ? offDays(a) : null);
    A.save(); toast((yes ? 'Approved. ' : 'Sent. ')+nm+' gets the note on Today.'+(theirs.length ? ' Their shift'+(theirs.length > 1 ? 's are' : ' is')+' open now: use Give to on Schedule.' : '')); A.route(); }); };
  // Approve / Decline under Asked of you (knowhow.js): the message shows first, with an optional line, then Send
  A.offPanel = a => { const box = h('div',{class:'offpreview',hidden:true});
    const open = yes => { const x = h('input',{type:'text',class:'offextra',maxlength:'120',placeholder:yes ? 'Add a line: Enjoy!' : 'Add a line: Can you swap with someone?','aria-label':'Add a line (optional)'}),
        msg = h('p',{class:'msg small offmsg'}), show = () => { msg.textContent = tellShow(tellText([offLine1(a, yes)], x.value)); };
      x.addEventListener('input', show); show();
      box.replaceChildren(h('p',{class:'small'}, h('b',null,'They will see:')), msg, x, h('p',{class:'small muted'},'The line is optional. Keep health details out.'),
        h('div',{class:'row'}, h('button',{class:'btn sm offsend',type:'button',onclick:() => A.offAnswer(a, yes, x.value)}, yes ? 'Send the OK' : 'Send the no'),
          h('button',{class:'btn quiet sm',type:'button',onclick:() => { box.hidden = true; }},'Cancel')));
      box.hidden = false; x.focus(); };
    return h('div',null, h('div',{class:'row offask'}, h('button',{class:'btn sm',type:'button',onclick:() => open(true)},'Approve'),
      h('button',{class:'btn ghost sm',type:'button',onclick:() => open(false)},'Decline')), box); };
  function offAskCard(){
    const me = mePerson() || person(meName()), asks = (A.knowMine ? A.knowMine() : []).filter(a => a.off && (a.offTo || a.off) >= today());
    const day = h('input',{type:'date',name:'off',required:true,min:addDays(today(),1),'aria-label':'First day off'});
    const to = h('input',{type:'date',name:'offto',min:addDays(today(),1),'aria-label':'Last day off (optional)'});
    const note = h('input',{type:'text',name:'offnote',maxlength:'120',placeholder:'e.g. family trip','aria-label':'Note (optional)'});
    const f = h('form',{class:'grid offaskform'}, h('div',{class:'row'}, h('label',{class:'f'},'Day', day), h('label',{class:'f'},'Last day (if more than one)', to)),
      h('label',{class:'f'},'Note (optional, no health details needed)', note), h('div',{class:'row'}, h('button',{class:'btn sm',type:'submit'},'Ask')));
    f.addEventListener('submit', e => { e.preventDefault(); const d = day.value, d2 = to.value && to.value > d ? to.value : '';
      if (!/^\d{4}-\d\d-\d\d$/.test(d) || d <= today()) return toast('Pick a day after today.');
      if (d2 && offDays({off:d, offTo:d2}).length >= 14) return toast('That is more than 2 weeks. Ask the owner in person.');
      if (!A.knowAsk || asks.some(a => a.off === d && !a.done)) return toast('You already asked for that day. The answer shows here.');
      const n = note.value.trim().slice(0, 120), span = DOW[new Date(d+'T12:00:00').getDay()]+' '+fmtDay(d)+(d2 ? ' to '+DOW[new Date(d2+'T12:00:00').getDay()]+' '+fmtDay(d2) : '');
      A.knowAsk('TIME OFF: '+(me ? me.n : meName() || 'I').replace(' (sample)','')+' asks for '+span+' off.'+(n ? ' Note: '+n : ''), Object.assign({off:d, pid:me ? me.id : null}, d2 ? {offTo:d2} : {}));
      toast('Sent to the owner and managers. The answer shows here.'); A.route(); });
    const st = a => !a.done ? 'waiting for an answer' : a.offOk ? 'approved' : a.reply ? (/^Your time off/.test(a.reply) ? a.reply : 'not approved: '+a.reply) : 'closed';
    return h('details',{class:'card offask',open:asks.length ? true : null}, h('summary',null,'Need time off? Ask here'),
      asks.length ? h('ul',null, asks.map(a => h('li',null, h('b',null, dayName(a.off)+(a.offTo ? ' to '+dayName(a.offTo) : '')+': '), st(a)))) : null,
      h('p',{class:'small muted'},'1. Pick the day (and the last day, for more than one). 2. Tap Ask. The owner or a manager answers in the app.'), f);
  }
  // ---------- Tell them (Dec 27, a09) ----------
  // After a schedule change the manager gets "Tell Sam" on Schedule: one tap posts a short note to that person. It shows at
  // the top of their Today and on their Schedule until they tap Got it, and the manager sees Seen. In the app only (no text
  // or email). Kept with the schedule (shifts.tell), which staff already read; each person is shown only their own notes.
  const tells = () => { const x = X(); x.tell = x.tell || {}; return (x.tell[S().site] = x.tell[S().site] || []); };
  let tellQ = []; // [{who, lines}] waiting on Schedule for a tap
  // w25 (a08): a reload lost "Tell Sam" (and the line typed for them). Kept for this tab until sent or Not now; a lock clears it.
  // w28 (a08): the line typed for Sam was gone after the cover pop-up. It is kept per person (tellX) until sent or Not
  // now, so a Tell that leaves the list and comes back (an Undo, a redo) still has it. A lock clears it.
  let tellX = {};
  const TQK = 'ss-tellq', keepQ = () => { try { tellQ.length || Object.keys(tellX).length ? sessionStorage.setItem(TQK, JSON.stringify({site:S().site, q:tellQ, x:tellX})) : sessionStorage.removeItem(TQK); } catch(e){} };
  try { const o = JSON.parse(sessionStorage.getItem(TQK) || 'null'); if (o && o.site === S().site && Array.isArray(o.q)){ tellQ = o.q; tellX = o.x || {}; } } catch(e){}
  document.addEventListener('ss-lock', () => { tellQ = []; tellX = {}; keepQ(); });
  // fixp6 (p13): a Tell to someone with no login stays "not told" (n.untold) until Copy, Text or "I told them"
  const notTold = s => s.who && (tellQ.some(q => q.who === s.who && q.lines.some(l => l.includes(tellDay(s.date))))
    || (() => { const n = tells().find(x => (x.days || []).includes(s.date) && (x.pid && s.pid ? x.pid === s.pid : A.samePerson(x.to, s.who))); return !!(n && n.untold && !n.seen); })());
  const toldNow = (n, how) => { if (!n) return; delete n.untold; n.told = how; A.save(); };
  const bareN = n => String(n || '').replace(' (sample)','');
  const tLong = t => { const m = tmin(t), hh = Math.floor(m/60), mm = m%60; return (hh%12||12)+(mm?':'+pad(mm):'')+(hh<12?' AM':' PM'); };
  const tellDay = d => DOW[new Date(d+'T12:00:00').getDay()]+' '+fmtDay(d);
  const tellSpan = s => tellDay(s.date)+', '+tLong(s.start)+' to '+tLong(s.end);
  // extra: the manager's own short line (anchor 9, a09: "Sure, enjoy!"), sent as typed; the app adds no reason of its own
  // w28 (a08): "Feel better. Feel better, Sam has your shift." With the manager's own line, the app's "Feel better." goes.
  const tellText = (lines, extra) => { const x = String(extra || '').trim().slice(0, 120); if (x) lines = lines.map(l => l.replace(/ Feel better\.$/, ''));
    return (/^Approved: /.test(lines[0]) ? lines.join(' ') : 'Schedule change: '+lines.join(' ').replace(/^Y/, 'y'))+(x ? ' '+x+(/[.!?]$/.test(x) ? '' : '.') : '')+' From '+bareN(meName() || A.me())+'.'; };
  // line: one sentence for them. Not for the owner, yourself, or a day already past.
  function tellOffer(who, line, date){ const p = person(who);
    if (!p || p.tier === 'owner' || A.samePerson(p.n, meName()) || (date && date < today())) return;
    const q = tellQ.find(x => x.who === p.n); if (q){ if (!q.lines.includes(line)) q.lines.push(line); } else tellQ.push(Object.assign({who:p.n, lines:[line]}, tellX[p.n] ? {extra:tellX[p.n]} : {})); }
  // days: the shift dates the note is about (w27: a later note on the same day marks it replaced)
  function tellPost(who, text, days){ const p = person(who); if (!p) return null; if (A.toastDone) A.toastDone('tell:'+p.n); // anchor 20 (a09): "isn't told until you tap Tell" goes once told
    const n = {id:uid(), to:p.n, pid:p.id, text, at:new Date().toISOString(), by:meName() || A.me()}; if (days && days.length) n.days = [...new Set(days)];
    tells().unshift(n); tells().splice(80); return n; }
  const textDays = t => [...Array(70)].map((_, i) => addDays(today(), i - 7)).filter(d => new RegExp(tellDay(d)+'(?!\\d)').test(t));
  // w28 (a09): "Sent to Sam" when Sam has no login to read it. Only someone with a login counts as sent; for anyone
  // else the words are there to copy. The note still shows on the store tablet when they tap their PIN (myTells).
  // an email whose login still waits for the owner's OK reaches nobody (round 4, kit)
  const hasLogin = p => !!(p && payOf(p).email) && !loginState(p);
  const reaches = p => hasLogin(p);
  // fixw37 (anchor 25, a09): Sam has a phone number in his HR file but no login: "Text Sam" opens a text with the words.
  // Managers and the owner only (HR files are theirs), never on a store tablet nobody tapped in on.
  const smsTo = (p, text, tap) => { if (!p || !bossHere() || reaches(p) || (A.sharedTablet && A.sharedTablet() && !A.whoNow())) return null;
    const f = ((S().hr || {}).people || {})[p.id], ph = String((f && f.phone) || '').replace(/[^\d+]/g, '');
    return ph.replace(/\D/g, '').length >= 7 ? h('a',{class:'btn ghost sm textsms',href:'sms:'+ph+'?&body='+encodeURIComponent(text),onclick:tap ? () => setTimeout(tap, 300) : null},'Text '+bareN(p.n).split(' ')[0]) : null; };
  const notSent = p => 'Not sent: text it to '+bareN(p ? p.n : '').split(' ')[0];
  const tellSaid = (who, text, ok, n) => { const p = person(who); if (reaches(p)) return void toast(ok);
    const nm = bareN(p ? p.n : who).split(' ')[0], t = tellShow(text);
    // w31 (a06, a09): the tablet line only when the PIN check says they have one; with neither, say so plainly.
    const pin = pinNow(p); pinsFresh();
    // fixw38 (anchor 26, a09): one wording here and under Notes for this week: "Not sent: text it to Sam"
    // fixw39 (anchor 27, a09): the message's own "Set a PIN now" didn't react on the first tap, and the page had a second
    // one. The PIN button is only on the page now: the line on the shift (or one put at the top of the page).
    const pinHere = !!(p && pin === false && canPin(p));
    const tt = A.undoToast(notSent(p)+'. '+(pin === false ? nm+' can\'t clock in yet (no PIN, no login).'+(pinHere ? ' Set a PIN now on this page.' : '') : nm+' has no login, so the app can\'t reach them.'+(pin ? ' It shows on the store tablet when they tap their PIN.' : ''))+' The words: "'+t+'"', () => { A.copy(t); toldNow(n, 'copy'); }, 30000, 'Copy the message');
    { const sm = tt && smsTo(p, t, () => { toldNow(n, 'text'); A.route(); }); if (sm) tt.append(' ', sm); }
    if (pinHere) setTimeout(() => { const m = document.querySelector('main .view') || document.getElementById('main'); if (!m || m.querySelector('.noclockline[data-pid="'+p.id+'"]') || m.querySelector('button.pinoffer[data-pid="'+p.id+'"]')) return; // one PIN button per person (a row's own one counts)
      const row = noClockOne(p); if (row){ row.classList.add('noclocktop'); m.prepend(row); } }, 400);
    return tt; };
  function tellSend(q, copied){ const text = tellText(q.lines, q.extra), n = tellPost(q.who, text, textDays(q.lines.join(' '))); tellQ = tellQ.filter(x => x !== q); delete tellX[q.who]; keepQ();
    if (n && !reaches(person(q.who))){ if (copied) n.told = copied === 'text' ? 'text' : 'copy'; else n.untold = true; } A.save(); // fixp6 (p13)
    A.route(); if (copied === 'text') return; const said = () => tellSaid(q.who, text, 'Sent to '+bareN(q.who)+'. It shows at the top of their Today until they tap Got it.', n);
    if (!copied) return said(); try { navigator.clipboard.writeText(tellShow(text)).then(() => toast('Copied. Paste it in a text to '+bareN(q.who).split(' ')[0]+'.'), said); } catch(e){ said(); } } // copy failed: the words to copy, as before
  // fixp5 (p13): "Tell Sam" for someone with no login read as sent. Said plainly before the tap, with Copy and a text link
  // (Tell still keeps the note for the store tablet).
  const tellNoLog = (q, linky) => { const p = person(q.who); if (!p || reaches(p)) return null; const fn = bareN(q.who).split(' ')[0];
    return h('span',{class:'small tellnolog'}, h('b',null, fn+' has no login: copy this and text it. '), h('button',{class:(linky ? 'linkbtn small' : 'btn ghost sm')+' tellcopy','data-who':q.who,type:'button',onclick:() => tellSend(q, true)}, 'Copy for '+fn), ' ', smsTo(p, tellSay(q), () => tellSend(q, 'text')), ' '); };
  // a save's message with its Tell button right there (the card at the top of Schedule may be out of view)
  // undo (anchor 10): the toast has Undo too, next to Tell
  // fixw36 (a08): "Kayla gets: …" read as sent while the panel said "Not told yet". Say it is a draft until Tell.
  const tellToast = (msg, who, undo) => { const q = tellQ.find(x => x.who === who), fn = bareN(who).split(' ')[0]; if (q) msg += ' Draft ready, not sent: tap Tell '+fn+'. '+fn+' will get: "'+tellSay(q)+'"';
    if (!undo) return q ? A.undoToast(msg, () => tellSend(q), 12000, 'Tell '+bareN(who), {item:'tell:'+who}) : toast(msg, {item:'tell:'+who});
    // Anchor 22 (a09): a change made on the shift has its Tell on that shift, so the toast doesn't add a second one
    A.undoToast(msg, undo, 12000, null, {item:'tell:'+who}); };
  // take back a Tell line that was offered (an Undo)
  const tellTake = (who, line) => { tellQ.forEach(q => { if (q.who === who) q.lines = q.lines.filter(x => x !== line); }); tellQ = tellQ.filter(q => q.lines.length); };
  // put a shift back exactly as it was (an Undo), in place when it is still on the schedule
  const restoreShift = was => { const cur = sched().find(x => x.id === was.id); if (!cur) return sched().push(was);
    Object.keys(cur).forEach(k => delete cur[k]); Object.assign(cur, was); };
  const tellShow = t => t.replace(/^Schedule change: (.)/, (m, c) => c.toUpperCase());
  // w33 (a09): "Tell Kayla" sent words he never saw. Every Tell button has the exact message above or next to it.
  const tellSay = q => tellShow(tellText(q.lines, q.extra || tellX[q.who]));
  const tellPrev = (who, text, tag) => h(tag || 'p',{class:'small tellprev'}, bareN(who).split(' ')[0]+' gets: ', h('q',null, text));
  // w27 (a09): "Your shifts: Sat 10 AM to 4 PM" stayed next to the day-off OK with no sign it changed. A note whose days
  // a later note to the same person covers says "(replaced)"; some of its days: "(Sat Jan 2 changed later)".
  // Anchor 17 (a08, a09): "Tell everyone" marked a cover note "(replaced)" and its words were lost. Only a weekly schedule
  // note is replaced; personal notes (cover, sick, time off) stay as sent, beside the weekly one.
  const isWkNote = n => !!(n.wk || /^Schedule change: your shifts for the week of /.test(n.text));
  const tellNote = n => { const i = tells().indexOf(n), later = n.days && isWkNote(n) ? tells().slice(0, Math.max(i, 0)).filter(m => m.pid === n.pid && m.days) : [];
    const gone = (n.days || []).filter(d => later.some(m => m.days.includes(d))), txt = tellShow(n.text);
    // fixw37 (anchor 25, a08): Sam's week note still listed Wed after he was marked sick (and the sick note wasn't sent).
    // A weekly note's day that is no longer their shift says so: "(Wed Dec 30 changed: out sick)".
    const chg = isWkNote(n) ? (n.days || []).filter(d => !gone.includes(d) && !sched().some(x => x.date === d && x.who && A.samePerson(x.who, n.to))).map(d => {
      const o = sched().find(x => x.date === d && x.out && A.samePerson(x.out.who, n.to)), r = away().find(x => x.date === d && (x.pid ? x.pid === n.pid : A.samePerson(x.who, n.to)));
      const why = (o && o.out.why) || (r && r.why); return tellDay(d)+' changed: '+(why ? ({sick:'out sick', off:'time off'})[why] || 'out' : 'removed'); }) : [];
    const tail = chg.length ? h('b',{class:'tellold tellchg'},' ('+chg.join('; ')+')') : null;
    return !gone.length ? (tail ? h('span',null, txt, tail) : txt) : gone.length === n.days.length ? h('span',{class:'tellold'}, h('s',null, txt), ' (replaced)') : h('span',null, txt, h('b',{class:'tellold'},' ('+gone.map(tellDay).join(', ')+' changed later)'), tail); };
  // the manager's card on Schedule: who to tell, and what was sent this week (Seen or not yet)
  // w33 (a09): the same four notes showed on the week of Dec 27 and the week of Jan 3. Each note is filed under the week
  // it is about (its shifts' week); a note with no shift day, under the week it was sent.
  const noteWk = n => n.wk || weekStart((n.days || []).slice().sort()[0] || dayOf(n.at));
  function tellCard(wk){
    const sent = tells().filter(n => noteWk(n) === wk).slice(0, 8);
    keepQ(); if (!tellQ.length && !sent.length) return null;
    return h('div',{class:'card soft tellcard'},
      tellQ.length ? [h('p',null, h('b',null,'Tell them in the app? '), 'They see a note at the top of Today until they tap Got it.'),
        tellQ.map(q => { const pv = tellPrev(q.who, tellSay(q));
          return [pv, h('div',{class:'row tellrow'}, h('input',{type:'text',class:'tellextra',maxlength:'120',value:q.extra || tellX[q.who] || '',placeholder:'Add a line: Sure, enjoy!','aria-label':'Add a line for '+bareN(q.who)+' (optional)',oninput:e => { q.extra = tellX[q.who] = e.target.value; keepQ(); pv.lastChild.textContent = tellSay(q); }}),
          tellNoLog(q), h('button',{class:'btn sm tellbtn',type:'button',onclick:() => tellSend(q)}, 'Tell '+bareN(q.who)))]; }),
        h('p',{class:'small muted'},'The line is optional. Keep health details out.'),
        h('div',{class:'row'}, h('button',{class:'btn quiet sm',type:'button',onclick:() => { tellQ = []; tellX = {}; keepQ(); A.route(); }},'Not now'))] : null,
      sent.length ? h('details',{class:'small tellsent'}, h('summary',null,'Notes for this week ('+sent.length+')'),
        // fixw38 (anchor 26, a09): a row with no words ("Kayla: (replaced)") is left out
        h('ul',null, sent.filter(n => tellShow(n.text || '').trim()).map(n => h('li',null, bareN(n.to)+': ', tellNote(n), ' ',
          n.seen || reaches(person(n.to)) ? h('span',{class:'chip'+(n.seen ? ' calm' : ' amber')}, n.seen ? 'Seen '+A.fmtTime(n.seen) : 'Not seen yet')
            // anchor 17 (a08): no login means "Not seen yet" would wait forever. Say where it shows, and give the words to copy.
            : n.told ? h('span',{class:'chip calm telltold'}, n.told === 'said' ? 'You told them ✓' : n.told === 'text' ? 'Texted ✓' : 'Copied ✓') // fixp6 (p13)
            : [h('span',{class:'chip grey tellnologin'}, notSent(person(n.to) || {n:n.to})), ' · ',
              h('button',{class:'linkbtn small tellcopy',type:'button',onclick:e => { if (A.copy) A.copy(tellShow(n.text), e.target); toldNow(n, 'copy'); }},'Copy'), ' ', smsTo(person(n.to), tellShow(n.text), () => { toldNow(n, 'text'); A.route(); }),
              ' ', h('button',{class:'linkbtn small telldid',type:'button',onclick:() => { toldNow(n, 'said'); A.route(); }},'I told them')])))) : null);
  }
  // w24 (a09, a06): after copying or making a week of shifts, "Tell them in the app?" showed once and was gone, and
  // the copied shifts went live with nobody told. The week keeps a "Tell everyone their new shifts" button until it is
  // used: one note per person with their shifts that week (from today on).
  const tellWks = () => { const x = X(); x.tellWk = x.tellWk || {}; return (x.tellWk[S().site] = x.tellWk[S().site] || {}); };
  const tellWkMark = wk => { if (wk >= weekStart(today())) tellWks()[wk] = {at:new Date().toISOString(), by:A.me && A.me()}; };
  // one note per person with their shifts that week (from today on): [{p, text, dates}]
  const wkNotes = wk => { const by = {};
    sched().filter(x => x.who && x.date >= wk && x.date < addDays(wk, 7) && x.date >= today()).sort((a, b) => (a.date+a.start).localeCompare(b.date+b.start)).forEach(x => { (by[x.who] = by[x.who] || []).push(x); });
    return Object.keys(by).map(n => { const p = person(n); if (!p || p.tier === 'owner' || A.samePerson(p.n, meName()) || shared(S().site, n)) return null;
      return {p, dates:by[n].map(x => x.date), text:tellText(['Your shifts for the week of '+fmtDay(wk)+': '+by[n].map(x => { const was = x.coverFor || (x.out && x.out.who); return DOW[new Date(x.date+'T12:00:00').getDay()]+' '+tLong(x.start)+' to '+tLong(x.end)+(was ? ' (covering for '+bareN(was)+')' : ''); }).join(', ')+'.'])}; }).filter(Boolean); };
  // w33 (a09): the words are shown before the tap (the first person's note; each gets their own shifts)
  // priya: "nobody was told" after the owner tapped Tell Tam and it was on Tam's phone. Who still has a shift that week no
  // note told them about (the day and its times are in a note they were sent).
  const wkLeft = wk => { const has = (p, x) => tells().some(m => m.pid === p.id && (m.days || []).includes(x.date) && m.text.includes(tLong(x.start)+' to '+tLong(x.end)));
    return !tellWks()[wk] ? [] : wkNotes(wk).filter(({p}) => sched().some(x => x.who === p.n && x.date >= today() && x.date >= wk && x.date < addDays(wk, 7) && !has(p, x))); };
  const wkSay = wk => { const L = wkLeft(wk); return L.length === wkNotes(wk).length ? 'nobody was told' : 'not told yet: '+L.map(x => bareN(x.p.n)).join(', '); };
  const wkBtn = wk => { const L = wkLeft(wk); return L.length === wkNotes(wk).length ? 'Tell everyone their new shifts' : 'Tell '+L.map(x => bareN(x.p.n)).join(' and ')+' their new shifts'; };
  const wkPrev = (wk, tag) => { const L = wkLeft(wk).length ? wkLeft(wk) : wkNotes(wk); return L.length ? tellPrev(L[0].p.n, tellShow(L[0].text), tag) : null; };
  function tellWeek(wk){ const days = [...Array(7)].map((_, i) => addDays(wk, i));
    const sent = [], nol = [], wt = [];
    (wkLeft(wk).length ? wkLeft(wk) : wkNotes(wk)).forEach(({p, text, dates}) => {
      // w27 (a04): "Sent to Marisol" when Marisol has no login to read it. Only someone with a login counts as sent.
      const wn = tellPost(p.n, text, dates);
      if (wn){ wn.wk = wk; (reaches(p) ? sent : nol).push(bareN(p.n)); if (!reaches(p)){ wn.untold = true; if (loginState(p) === 'wait') wt.push(bareN(p.n)); } }
      tellQ.forEach(q => { if (q.who === p.n) q.lines = q.lines.filter(l => !(/^You work /.test(l) && days.some(d => l.includes(tellDay(d))))); }); });
    // Round 2 (dev): the card also listed a shift outside this week ("You work Sat Jan 2"); it stayed behind as "Not told yet" next to "Sent to Gwen".
    tellQ.forEach(q => { const more = q.lines.filter(l => /^You work /.test(l)); if (!more.length || !person(q.who)) return;
      const n = tellPost(q.who, tellText(more), textDays(more.join(' '))), nm = bareN(q.who); q.lines = q.lines.filter(l => !more.includes(l));
      if (n && !reaches(person(q.who))) n.untold = true; const L = reaches(person(q.who)) ? sent : nol; if (!L.includes(nm)) L.push(nm); });
    tellQ = tellQ.filter(q => q.lines.length); delete tellWks()[wk]; A.save();
    const and = L => L.length > 1 ? L.slice(0, -1).join(', ')+' and '+L[L.length - 1] : L[0];
    const msg = (sent.length ? 'Sent to '+and(sent)+'. Each sees their shifts at the top of Today until they tap Got it.' : nol.length ? '' : 'Nobody else has shifts left this week.')
      +(nol.length ? (sent.length ? ' ' : '')+and(nol)+(nol.length > 1 ? ' have' : ' has')+' no login yet: '+(wt.length === nol.length ? 'waiting for '+(S().tier === 'owner' ? 'your' : possess(ownerNm()))+' OK. Print or text the schedule until then.' : 'print or text the schedule, or link their logins.') : '');
    A.route(); if (nol.length) A.undoToast(msg, () => { location.hash = A.myRole === 'owner' || (!A.myRole && S().tier === 'owner') ? '#/logins' : '#/team'; }, 15000, 'Link their logins ›'); else toast(msg); }
  // w30 (a09): "Tell everyone" sat at the top of a long phone page. While anyone is not told, a bar stays at the bottom
  // of the screen, just above the tabs. It is the last thing on the page (room under it), so it never hides a button for good.
  function tellAll(){ const sent = [], nol = [];
    tellQ.slice().forEach(q => { const text = tellText(q.lines, q.extra); tellPost(q.who, text, textDays(q.lines.join(' '))); (reaches(person(q.who)) ? sent : nol).push(bareN(q.who).split(' ')[0]); });
    tellQ = []; tellX = {}; keepQ(); A.save(); A.route();
    toast((sent.length ? 'Sent to '+sent.join(', ')+'.' : '')+(nol.length ? (sent.length ? ' ' : '')+nol.join(', ')+(nol.length > 1 ? ' have' : ' has')+' no login: copy their note under Notes for this week.' : '')); }
  // fixw36 (anchor 24, a09): after Time off the open shift had "Tell Kayla ›" and the bar's "Tell Kayla" with Give to
  // between. While the only Tells wait on open shifts with no cover yet, the shift's own Tell is the one button.
  const waitCover = q => sched().some(x => !x.who && x.out && x.out.who === q.who && q.lines.some(l => l.includes(tellDay(x.date))));
  // fixw39 (anchor 27, a09): "Tell Sam ›" on the shift and the bar's "Tell Sam" showed side by side. While every person
  // in the bar has their shift's Tell on screen, the bar steps out of sight (it keeps its place, so nothing moves).
  const barWatch = bar => { if (!window.IntersectionObserver) return; const seen = new Set();
    const io = new IntersectionObserver(es => { if (!bar.isConnected) return io.disconnect();
      es.forEach(x => x.isIntersecting ? seen.add(x.target) : seen.delete(x.target));
      const on = new Set([...seen].filter(b => b.isConnected).map(b => b.dataset.who)), all = tellQ.length > 0 && tellQ.every(q => on.has(q.who));
      bar.classList.toggle('tellbar-off', all); bar.setAttribute('aria-hidden', all ? 'true' : 'false'); });
    setTimeout(() => document.querySelectorAll('main .shifttell[data-who]').forEach(b => io.observe(b)), 0); };
  const tellBar = wk => { const wkOn = wkLeft(wk).length > 0, who = tellQ.map(q => bareN(q.who).split(' ')[0]); if (!wkOn && (!who.length || tellQ.every(waitCover))) return null;
    const bar = tellBar0(wk, wkOn, who); if (!wkOn) barWatch(bar); return bar; };
  const tellBar0 = (wk, wkOn, who) => {
    return h('div',{class:'tellbar',role:'region','aria-label':'Not told yet'}, h('span',{class:'small'}, wkOn ? 'New shifts: '+wkSay(wk)+(/^nobody/.test(wkSay(wk)) ? ' yet.' : '.') : 'Not told yet: '+who.join(', ')+'.'),
      // w33 (a09): the words before the tap. Three or more would cover the page: the button opens the card with each one.
      wkOn ? wkPrev(wk) : who.length < 3 ? tellQ.map(q => tellPrev(q.who, tellSay(q))) : null,
      !wkOn && who.length > 2 ? h('button',{class:'btn sm tellbarbtn',type:'button',onclick:() => { const c = document.querySelector('main .tellcard'); if (c){ c.scrollIntoView({block:'start'}); const i = c.querySelector('input'); if (i) i.focus({preventScroll:true}); } }},'See their messages')
        : h('button',{class:'btn sm tellbarbtn',type:'button',onclick:() => wkOn ? tellWeek(wk) : tellAll()}, wkOn ? wkBtn(wk) : who.length > 1 ? 'Tell them' : 'Tell '+who[0])); };
  // w30 (a09): a Tell button stays on each changed shift until that person is told (a Give to no longer hides it)
  const tellBtns = s => [...new Set([s.who, s.out && s.out.who, s.coverFor].filter(Boolean))].map(n => tellQ.find(q => q.who === n && q.lines.some(l => l.includes(tellDay(s.date))))).filter(Boolean)
    .map(q => h('span',{class:'small'}, h('q',{class:'muted tellq'}, tellSay(q)), ' ', tellNoLog(q, true), h('button',{class:'linkbtn small shifttell',type:'button','data-who':q.who,onclick:() => tellSend(q)}, 'Tell '+bareN(q.who).split(' ')[0]+' ›')));
  const tellWkCard = wk => !wkLeft(wk).length ? null : h('div',{class:'card soft tellwk'}, h('p',null, h('b',null,'New shifts this week. '), 'Staff see them now, but '+wkSay(wk)+'.'), wkPrev(wk),
    h('button',{class:'btn sm tellall',type:'button',onclick:() => tellWeek(wk)}, wkBtn(wk)));
  // the person's own notes: the one tapped in on a shared device, else this login's person
  const myTells = () => { if (!S().shifts || S().shifts.v !== 1) return []; const per = activeP() || (sharedDevice() ? null : mePerson());
    return per ? tells().filter(n => !n.seen && n.pid === per.id) : []; };
  function myTellCard(){ const l = myTells(); if (!l.length) return null;
    // a first schedule is not a change: shifts they never had a note about before
    const firstTime = n => isWkNote(n) ? !tells().some(m => m !== n && m.pid === n.pid && m.wk === n.wk && m.wk && m.at < n.at) : /^Schedule change: you work /.test(n.text);
    return h('div',{class:'card handoff tellmine',role:'note'}, h('h2',null, l.every(n => /^When did you leave on /.test(n.text)) ? '🕐 A question about your hours' : l.every(n => /^(When did you leave on |Fixed: your clock-out)/.test(n.text)) ? '🕐 About your hours' : l.every(firstTime) ? '📅 Your schedule' : '📅 Schedule change'),
      l.slice(0, 3).map(n => h('div',{class:'tellnote'}, h('p',null, tellNote(n)), h('p',{class:'small muted'}, A.fmtTime(n.at)),
        h('button',{class:'btn sm',type:'button',onclick:() => { n.seen = new Date().toISOString(); A.save(); A.route(); }},'Got it'))));
  }
  A.tellCard = () => { try { return myTellCard(); } catch(e){ return null; } };
  // Dec 27 (a09): two Remove buttons on a day didn't say whose shift. An open shift goes to one person (the same
  // shift, not a second one), with a question first if they are off that day.
  // w24 (a08): "Change time" on a shift: Start and End right there, the same checks as Add a shift, a line in the
  // schedule log, Undo, and Tell (a "You work" not sent yet is changed, not sent twice).
  function timeBox(s, btn){
    const st = h('input',{type:'time',name:'tstart',value:s.start,'aria-label':'New start'}), en = h('input',{type:'time',name:'tend',value:s.end,'aria-label':'New end'});
    const box = h('div',{class:'row timebox'}, h('label',{class:'f small'},'Start', st), h('label',{class:'f small'},'End', en),
      h('button',{class:'btn sm',type:'button',onclick:() => { const a = st.value, b = en.value;
        if (!a || !b || b <= a) return toast('The end has to be after the start ('+(a ? tShort(a) : '?')+' to '+(b ? tShort(b) : '?')+').');
        if (a === s.start && b === s.end) return toast('Those are the same times.');
        const sh = Object.assign({}, s, {start:a, end:b}), p = s.who && person(s.who);
        const bad = p && minorProblem(p, sh, sched().filter(x => x.id !== s.id)); if (bad) return toast(bad);
        const dup = overlapOf(sh, sched()); if (dup && !confirm(bareN(s.who)+' is already on '+tShort(dup.start)+' to '+tShort(dup.end)+' that day. Those hours would count twice. Change it anyway?')) return;
        const was = JSON.parse(JSON.stringify(s)), cf = s.coverFor || (s.out && s.out.who), cov = cf ? ' (covering for '+bareN(cf)+')' : '', told = s.who && 'You work '+tellSpan(s)+cov+'.', had = told && tellQ.some(q => q.who === s.who && q.lines.includes(told));
        const who = s.who ? bareN(s.who)+'\'s shift' : 'The open shift', what = who+' on '+tellDay(s.date)+': '+tShort(was.start)+' to '+tShort(was.end)+' is now '+tShort(a)+' to '+tShort(b);
        s.start = a; s.end = b; schedLog('Changed '+what.replace(/^The/, 'the'), 'time', s.id);
        const tl = s.who && (had ? 'You work '+tellSpan(s)+cov+'.' : 'Your shift '+tellDay(s.date)+' is now '+tLong(a)+' to '+tLong(b)+' (was '+tLong(was.start)+' to '+tLong(was.end)+').');
        if (had) tellTake(s.who, told); if (tl) tellOffer(s.who, tl, s.date); A.save(); A.route();
        const undo = () => { restoreShift(was); if (tl) tellTake(was.who, tl); if (had) tellOffer(was.who, told, was.date); schedLog('Put back '+who.replace(/^The/, 'the')+' on '+tellDay(was.date)+' to '+tShort(was.start)+' to '+tShort(was.end), 'time', was.id); A.save(); A.route(); toast('Put back.'); };
        if (s.who) tellToast('Saved: '+what+'.'+noticeSay(s.who, [s.date], true), s.who, undo); else A.undoToast('Saved: '+what+'.', undo); }},'Save'),
      h('button',{class:'btn quiet sm',type:'button',onclick:() => box.replaceWith(btn)},'Cancel'));
    btn.replaceWith(box); st.focus();
  }
  // w24 (a08): a covered shift removed (to make a new one at other times): the new shift for that day keeps "out sick, covered by"
  let coverGone = null;
  const coverKeep = s => { if (!s.who || !(s.out || s.coverFor)) return;
    coverGone = {date:s.date, start:s.start, end:s.end, out:s.out ? Object.assign({}, s.out) : {who:s.coverFor, why:'sick'}};
    if (s.date === today() && coverGone.out.why === 'sick') sickWho = coverGone.out.who; };
  const coverTake = sh => { const g = coverGone; if (!g || !sh.who || sh.date !== g.date || sh.out || sh.coverFor || A.samePerson(sh.who, g.out.who)) return;
    if (sched().some(x => x.date === g.date && ((x.out && x.out.who === g.out.who && x.who) || x.coverFor === g.out.who))) return;
    if (g.out.why === 'sick' && !sh.out) sh.coverFor = g.out.who; else sh.out = g.out; coverGone = null; };
  const removeLabel = s => s.who ? 'Remove '+s.who.replace(' (sample)','')+'\'s shift' : 'Remove open shift';
  function givePick(s){
    const sel = h('select',{class:'givepick','aria-label':'Give the '+tShort(s.start)+' to '+tShort(s.end)+' open shift to',onchange:() => {
      const p = person(sel.value); sel.value = ''; if (!p) return;
      const nm = p.n.replace(' (sample)',''), sh = Object.assign({}, s, {who:p.n}), off = offNote(p.n, s.date);
      if (off && !confirm(off+' Give them this shift anyway? The day off stays on Timesheets until you remove it there.')) return;
      const bad = minorProblem(p, sh, sched()); if (bad) return toast(bad);
      const dup = overlapOf(sh, sched()); if (dup && !confirm(nm+' is already on '+tShort(dup.start)+' to '+tShort(dup.end)+' that day. Those hours would count twice. Give it anyway?')) return;
      const was = JSON.parse(JSON.stringify(s));
      s.who = p.n; delete s.gone; if (s.out && s.out.who === p.n) delete s.out;
      const tl = 'You work '+tellSpan(s)+(s.out ? ' (covering for '+s.out.who.replace(' (sample)','')+')' : '')+'.';
      tellOffer(p.n, tl, s.date);
      const what = 'the open shift '+tShort(s.start)+' to '+tShort(s.end)+' on '+fmtDay(s.date);
      schedLog('Gave '+what+' to '+nm, 'give', s.id); gaveId = s.id; A.save();
      // w23 (a09): the pick saves at once (Undo takes it back). The toast says so plainly: "Saved: Sam has the shift."
      A.route(); tellToast('Saved: '+nm+' has the shift ('+DOW[new Date(s.date+'T12:00:00').getDay()]+' '+fmtDay(s.date)+', '+tShort(s.start)+' to '+tShort(s.end)+').'+noticeSay(p.n, [s.date])+(tellQ.some(q => q.who === p.n) ? ' '+nm+' isn\'t told until you tap Tell.' : ''), p.n, () => {
        restoreShift(was); tellTake(p.n, tl); schedLog('Took back giving '+what+' to '+nm); A.save(); A.route(); toast('Put back: '+what+' is open again.'); }); }},
      h('option',{value:''},'Pick a person'), ...active().filter(p => !pastLast(p, s.date)).map(p => h('option',{value:p.n}, p.n.replace(' (sample)','')+(offOn(p.n, s.date) ? ' ('+(OFFWORD[offOn(p.n, s.date).why] || 'out')+')' : ''))));
    // Dec 27 (a09): "Give to Sam" read as done before Sam knew. Say who is told, and that open is fine too.
    return [h('label',{class:'f small givepicklabel'},'Give to (then tap Tell)', sel), openAsk(s)];
  }
  // w33 (a09): "anyone can pick it up" when the only one free (Sam) has no login and never sees open shifts.
  // Then the next step is to ask them, with the words to copy (like the clock-out flow).
  const openAsk = s => { const free = active().filter(p => p.tier !== 'owner' && !pastLast(p, s.date) && !A.samePerson(p.n, meName()) && !(s.out && s.out.who === p.n)
      && !offOn(p.n, s.date) && !sched().some(x => x.date === s.date && x.who === p.n));
    if (!free.length || free.some(reaches)) return h('span',{class:'small muted giveopen'},'Or leave it open: anyone with a login can pick it up.');
    const nm = free.slice(0, 2).map(p => bareN(p.n).split(' ')[0]), who = nm.join(' and '), one = free.length === 1;
    const t = 'Can you work '+tellSpan(s)+'? Let me know. From '+bareN(meName() || A.me())+'.';
    return h('span',{class:'small giveopen openask'}, who+' can\'t see open shifts (no login): ask '+(one ? who : 'them')+' directly? ', h('q',null, t), ' ',
      h('button',{class:'linkbtn small openaskcopy',type:'button',onclick:e => A.copy && A.copy(t, e.target)},'Copy the message'), one ? [' ', smsTo(free[0], t)] : null); };
  // w33 (a08): Sun Dec 27 said "No shifts" though Sam worked. A manager sees who clocked in on an unplanned day.
  const clockedOn = d => { if (!bossHere() || d > today()) return ''; const L = [...new Set(punches().filter(pu => pu.in && dayOf(pu.in) === d).map(pu => bareN(whoOf(S().site, pu))))];
    return L.length ? L.join(', ')+' clocked in' : ''; };
  // who is off or out sick that day and not already shown on a shift there
  const offLine = (d, list) => { const shown = n => list.some(s => (s.out && s.out.who === n) || s.coverFor === n);
    const recs = bossHere() ? away().filter(r => r.date === d && !shown(r.who)) : [];
    return recs.length ? h('p',{class:'small offday'}, recs.map(r => awayName(r)+': '+(OFFWORD[r.why] || 'out')).join(' · ')) : null; };
  // Dec 27 (a09): "Repeat on": one shift on several days of the week. Each day runs the single add's checks: the minor
  // hours rules and a last day skip that day (said why); a day off or the same person already on asks first, once for all.
  function addMany(f, base, dates){
    const lv = base.who && person(base.who), wbox = f.querySelector('.dupwarn'), key = [dates.join(','), base.start, base.end, base.who].join('|');
    const skip = [], warn = [];
    dates.forEach(dt => { const sh = Object.assign({}, base, {date:dt});
      if (pastLast(lv, dt)) return skip.push(tellDay(dt)+': after '+bareN(base.who)+'\'s last day');
      const off = offNote(base.who, dt), dup = overlapOf(sh, sched());
      if (off) warn.push(off); else if (dup) warn.push(bareN(base.who)+' is already on '+tellDay(dt)+' '+tShort(dup.start)+' to '+tShort(dup.end)+'.'); });
    if (warn.length && f.dataset.okMany !== key && f.dataset.skipMany !== key){ wbox.textContent = '';
      wbox.append(h('div',{class:'msg err offwarn',role:'alert'}, h('b',null, warn.join(' ')+' '), 'Add those days anyway? ',
        h('button',{class:'btn ghost sm',type:'button',onclick:() => { f.dataset.okMany = key; f.requestSubmit(); }},'Add them anyway'), ' ',
        h('button',{class:'btn ghost sm',type:'button',onclick:() => { f.dataset.skipMany = key; f.requestSubmit(); }},'Skip those days')));
      return; }
    const skipWarned = f.dataset.skipMany === key; delete f.dataset.okMany; delete f.dataset.skipMany;
    const added = [];
    dates.forEach(dt => { const sh = Object.assign({}, base, {id:uid(), date:dt});
      if (pastLast(lv, dt)) return;
      if (skipWarned && (offNote(base.who, dt) || overlapOf(sh, sched()))) return skip.push(tellDay(dt)+': skipped');
      const bad = sh.who && minorProblem(lv, sh, sched()); if (bad) return skip.push(tellDay(dt)+': '+bad);
      sched().push(sh); added.push(sh);
      schedLog('Added a shift '+(sh.who ? 'for '+bareN(sh.who)+' ' : '')+tShort(sh.start)+' to '+tShort(sh.end)+' on '+fmtDay(sh.date), 'add', sh.id); });
    if (added.length){ openOn = null; A.timing && A.timing.unit(added.length); if (added.length > 2) tellWkMark(weekStart(added[0].date)); A.save(); lastShift = keepNext(Object.assign({}, lastShift, {days:[], start:'', end:'', who:null, was:{start:base.start, end:base.end, who:base.who}})); // w23: the day boxes clear after a save; anchor 22 (a09): times too; fixw37 (a09): Who too
      if (base.who) tellOffer(base.who, 'You work '+added.map(x => tellDay(x.date)).join(', ')+', '+tLong(base.start)+' to '+tLong(base.end)+'.', added[added.length - 1].date); }
    savedNote = added.length ? 'Saved: '+(base.who ? bareN(base.who) : 'Open shift')+', '+added.map(x => tellDay(x.date)).join(', ')+', '+tShort(base.start)+' to '+tShort(base.end)+'.' : ''; savedWho = added.length ? base.who : null;
    const gap = added.length && base.who && (person(base.who) || {}).tier !== 'owner' && added.map(x => restProblem(base.who, sched(), null, x.id)).find(Boolean);
    toast(added.length ? savedNote+(skip.length ? ' Not added: '+skip.join('; ')+'.' : '')+(gap ? ' '+gap : '')+noticeSay(base.who, added.map(x => x.date)) : 'Nothing added: '+skip.join('; ')); A.route();
  }
  // Dec 27 (a04, a06, a08): people clock in but nobody made the schedule. Make this week's shifts from last week's
  // clock-ins: same person and weekday, times to the nearest 15 minutes, each through the Add a shift checks; Undo.
  const q15 = d => { const m = Math.round((d.getHours()*60 + d.getMinutes())/15)*15; return m >= 1440 ? null : String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'); };
  // w25 (a08): this week's own clock-ins up to today count too (same day, as worked), so "Nobody on the schedule today"
  // while people are clocked in offers today. A clock-in still open today ends at closing time, if the hours are known.
  function clockShifts(wk){
    const out = [], skip = [], past = new Set(), list = sched().slice(), hrs = A.handbook && A.handbook.todayHours && A.handbook.todayHours();
    const shut = hrs && hrs.close < 1440 ? String(Math.floor(hrs.close/60)).padStart(2,'0')+':'+String(hrs.close%60).padStart(2,'0') : null;
    const ps = punches().filter(p => p.in && !staleOpen(p) && !notOff(p) && (p.out || dayOf(p.in) === today()));
    const now = ps.filter(p => dayOf(p.in) >= wk && dayOf(p.in) <= today()), last = ps.filter(p => p.out && dayOf(p.in) >= addDays(wk, -7) && dayOf(p.in) < wk);
    [...now, ...last].forEach(p => {
      const a = new Date(p.in), d0 = isoDay(a), mine = d0 >= wk, b = p.out ? new Date(p.out) : null;
      const per = (p.pid && team().find(x => x.id === p.pid)) || person(p.who);
      if (!per || per.tier === 'owner') return;
      const date = mine ? d0 : addDays(d0, 7);
      if (!mine && out.some(x => x.who === per.n && x.date === date)) return; // this week's own clock-in is used for that day
      if (date < today()){ past.add(date); return; } // fixw35 (a06, a08): a plan for a day already gone is not added
      const sh = {id:uid(), date, start:q15(a), end:b ? (isoDay(b) === d0 ? q15(b) : null) : shut, who:per.n};
      const why = !b && !shut ? 'still on the clock' : !sh.start || !sh.end || sh.end <= sh.start ? (b ? 'past midnight' : 'still on the clock') : over(per) || pastLast(per, sh.date) ? 'last day passed' : minorProblem(per, sh, list) || (offOn(sh.who, sh.date) ? 'day off' : '') || (overlapOf(sh, list) ? 'already on' : '');
      if (why){ skip.push(per.n.replace(' (sample)','')+' '+fmtDay(sh.date)+' ('+why+')'); return; }
      list.push(sh); out.push(sh); });
    out.sort((x, y) => (x.date+x.start).localeCompare(y.date+y.start));
    // w30 (a08): a day left empty (nobody clocked in that weekday last week) is offered from who usually works it
    // (clock-ins on the last 4 same weekdays, their latest times), only if the manager ticks it.
    const usual = [];
    [...Array(7)].map((_, i) => addDays(wk, i)).filter(d => d >= today() && !isClosed(d) && !regShut(d) && !out.some(x => x.date === d)).forEach(d => usualOn(d).forEach(per => {
      const t = sickTimes(per.n, d), sh = t && {id:uid(), date:d, start:t.start, end:t.end, who:per.n};
      if (!sh || over(per) || minorProblem(per, sh, list) || offOn(sh.who, d) || overlapOf(sh, list)) return; list.push(sh); usual.push(sh); }));
    return {out, skip, usual, past:past.size};
  }
  // short: the button alone (Today's "Nobody on the schedule today" line, anchor 10 a08)
  // w25 (a06): it added and showed the shifts to staff at once. It lists them first: Add or Cancel.
  // fixw42 (b04): "ticked the usual shifts, tapped Add, nothing added, no message". A redraw (a sync) put the button back
  // and dropped the list with its tick, so the next tap hit the old copy. The open list and its tick stay over a redraw
  // (fcAsk), and with no clock-in shifts the usual ones are the list itself (no tick that starts on and gets tapped off).
  let fcAsk = null;
  function fromClock(wk, short){
    if (!isMgr() || wk < weekStart(today()) || sched().some(s => s.date >= wk && s.date < addDays(wk, 7))) return null;
    const r0 = clockShifts(wk), n = r0.out.length + r0.usual.length; if (!n) return null;
    const put = r => { fcAsk = null; const ids = new Set(r.out.map(s => s.id));
      r.out.forEach(s => sched().push(s)); schedLog('Made '+r.out.length+' shifts from last week\'s clock-ins for the week of '+fmtDay(wk)); tellWkMark(wk); A.save(); A.route();
      const t = A.undoToast('Added '+r.out.length+(r.out.length === 1 ? ' shift' : ' shifts')+' from last week\'s clock-ins.'+(r.skip.length ? ' Skipped '+r.skip.length+': '+r.skip.slice(0, 3).join(', ')+'.' : '')+(r.past ? ' '+r.past+(r.past === 1 ? ' past day' : ' past days')+' skipped.' : '')+noClockSay(r.out.map(s => s.who)), () => {
        X().sched[S().site] = sched().filter(s => !ids.has(s.id)); delete tellWks()[wk]; schedLog('Took back the shifts made from clock-ins'); A.save(); A.route(); });
      const w0 = wkNotes(wk)[0];
      if (t) t.append(' · Staff see these now.'+(w0 ? ' '+bareN(w0.p.n).split(' ')[0]+' gets: "'+tellShow(w0.text)+'"' : '')+' ', h('button',{class:'linkbtn tellalllink',type:'button',onclick:() => { t.remove(); tellWeek(wk); }},'Tell everyone ›')); };
    const fcKey = wk+(short ? ':s' : '');
    const ask = again => { const r = clockShifts(wk); if (!r.out.length && !r.usual.length){ fcAsk = null; return again ? null : toast('Nothing to add from clock-ins now.'); }
      const wd = d => new Date(d+'T12:00:00').toLocaleDateString('en-US', {weekday:'long'}), uDays = [...new Set(r.usual.map(s => s.date))];
      const uSay = 'Who usually works '+uDays.map(d => wd(d)+'s').join(', ')+' (last 4 weeks)';
      const useU = r.usual.length && r.out.length ? h('input',{type:'checkbox',class:'fromusual',checked:(fcAsk && fcAsk.k === fcKey && fcAsk.u) || null}) : null;
      fcAsk = {k:fcKey, u:!!(useU && useU.checked)}; if (useU) useU.addEventListener('change', () => { if (fcAsk) fcAsk.u = useU.checked; });
      const addSay = () => { const n = only.length + (useU && useU.checked ? r.usual.length : 0); return 'Add '+n+(n === 1 ? ' shift' : ' shifts'); };
      const only = r.out.length ? r.out : r.usual, shown = h('ul',{class:'small'}, only.map(s => h('li',null, bareN(s.who)+': '+tellDay(s.date)+', '+tShort(s.start)+' to '+tShort(s.end))));
      const box = h('div',{class:'msg fromclockask',role:'group','aria-label':'Shifts from clock-ins'}, h('b',null,'Add these '+only.length+(only.length === 1 ? ' shift?' : ' shifts?')),
        r.out.length ? null : h('span',{class:'small usualfrom'},' '+uSay+'.'), shown,
        useU ? h('label',{class:'checkrow small usualadd'}, useU, h('span',null, h('b',null, uSay+': '),
          r.usual.map(s => bareN(s.who)+' '+DOW[new Date(s.date+'T12:00:00').getDay()]+' '+tShort(s.start)+' to '+tShort(s.end)).join(', ')+'. Add these too?')) : null,
        r.skip.length ? h('p',{class:'small muted'},'Left out: '+r.skip.join(', ')+'.') : null,
        r.past ? h('p',{class:'small muted pastskip'}, r.past+(r.past === 1 ? ' past day' : ' past days')+' skipped: the schedule starts today.') : null,
        h('p',{class:'small muted'},'Staff see them once added. You can change any of them after.'),
        h('div',{class:'row'}, h('button',{class:'btn sm fromclockyes',type:'button',onclick:() => { const all = (r.out.length ? r.out : r.usual).concat(useU && useU.checked ? r.usual : []);
          if (!all.length){ fcAsk = null; box.replaceWith(btn); return toast('Nothing to add from clock-ins now.'); }
          put({out:all.sort((x, y) => (x.date+x.start).localeCompare(y.date+y.start)), skip:r.skip, past:r.past}); }},addSay()),
          h('button',{class:'btn quiet sm',type:'button',onclick:() => { fcAsk = null; box.replaceWith(btn); btn.focus(); }},'Cancel')));
      // the Add button counts what it adds, so a tick shows on it
      if (useU) useU.addEventListener('change', () => { box.querySelector('.fromclockyes').textContent = addSay(); });
      btn.replaceWith(box); if (!again) box.querySelector('.fromclockyes').focus(); };
    const btn = h('button',{class:'btn sm',type:'button',onclick:() => ask()}, 'Start this week from last week\'s clock-ins');
    const wrap = h(short ? 'span' : 'div',{class:'fromclock'}, short ? null : h('p',{class:'small teach'},'People clocked in last week. Make this week\'s shifts from those times (same days, to the nearest 15 minutes, from today on)? You can change any of them after.'), btn);
    if (fcAsk && fcAsk.k === fcKey) ask(true); // open before a redraw: open again, tick and all
    return wrap;
  }
  function schedule(v){
    v.append(head('Shifts · '+A.site().name, 'Schedule', bossHere() ? 'Plan the week. Staff see their own shifts on their phones.' : 'Your upcoming shifts.'));
    if (bossHere()) v.lastChild.querySelector('p').classList.add('teach'); // fixp3 (p07): Expert opens it with the title's ?
    const gate = A.pinGate('Your schedule and pay'); if (gate){ v.append(gate); return; }
    return ensure().then(() => {
      const cover = A.param && A.param() === 'cover', wk = (cover ? null : schedWk) || weekStart(isoDay(new Date()));
      if (cover) wkSet(null);
      const days = [...Array(7)].map((_,i) => addDays(wk, i));
      const nav = h('div',{class:'weeknav'},
        h('button',{class:'btn quiet sm',type:'button','aria-label':'Last week',onclick:()=>{ wkSet(addDays(wk,-7)); cover ? location.hash = '#/schedule' : A.route(); }},'‹'),
        // w25 (a09): on a Sunday "Week of Dec 27" read as last week. It says "(starts today)", with the days under it.
        h('span',{class:'wklabel'}, h('b',null,'Week of '+fmtDay(wk)+(wk === today() ? ' (starts today)' : '')), h('span',{class:'small muted wkrange'}, ' '+tellDay(wk)+' to '+tellDay(addDays(wk, 6)))),
        h('button',{class:'btn quiet sm',type:'button','aria-label':'Next week',onclick:()=>{ wkSet(addDays(wk,7)); cover ? location.hash = '#/schedule' : A.route(); }},'›'));
      const mine = bossHere() ? null : meName();
      // Dec 27 (a08): the cover panel opens in view, so the tap visibly does something
      if (cover){ const hd = v.querySelector('.head'), cc = coverCard(); hd ? hd.after(cc) : v.append(cc);
        setTimeout(() => { if (!cc.isConnected) return; cc.scrollIntoView({block:'start'}); const b = cc.querySelector('.sickpick button, .list button'); (b || cc).focus({preventScroll:true}); }, 0); }
      if (mine){ // staff: the next shift first, then only the days they work
        { const tc = myTellCard(); if (tc) v.append(tc); } // Dec 27 (a09): a change the manager told them about
        const up = sched().filter(s => s.who === mine && s.date >= today()).sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start));
        v.append(h('div',{class:'card nextshift'}, h('h2',null,'Your next shift'),
          up.length ? h('p',{style:'font-size:1.25rem;font-weight:700;margin:.2rem 0'}, shiftText(up[0])) : h('p',null,'Nothing scheduled yet. Your manager adds shifts here.'),
          up.length && dayNote(up[0].date) ? h('p',{class:'daynote'}, h('b',null,'Note: '), dayNote(up[0].date)) : null, // fixw42 (b04)
          up.length > 1 ? h('p',{class:'small muted'}, 'After that: '+up.slice(1,4).map(noteText).join(' · ')) : null));
        if (runsDay() && !cover) A.add(v, teamCard()); // fixp13 (p29): whoever runs the day sees today's team, one tap from cover
        v.append(nav);
        const wkList = sched().filter(s => s.who === mine && s.date >= wk && s.date < addDays(wk,7)).sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start));
        v.append(h('div',{class:'card'}, wkList.length ? h('div',{class:'list'}, wkList.map(s => h('div',{class:'item'}, h('b',null, dayName(s.date)),
          h('span',{class:'small muted'}, tShort(s.start)+' to '+tShort(s.end)+' · '+hrs(shiftMin(s))+' h'+(s.pos ? ' · '+s.pos : '')),
          dayNote(s.date) ? h('span',{class:'small daynote'}, h('b',null,'Note: '), dayNote(s.date)) : null))) : h('p',{class:'muted'},'No shifts this week.')));
        v.append(myWeek(wk), offAskCard()); return;
      }
      v.append(nav);
      if (isMgr()){ const tc = tellCard(wk); if (tc) v.append(tc); A.add(v, tellWkCard(wk)); }
      if (isMgr() && A.masterCalendar && A.viewOn('calendar')) v.append(h('p',{class:'small'}, h('a',{href:'#/calendar'},'Drag shifts around and see what the week costs: Master calendar ›')));
      if (isMgr()){ const c = coveredLine(days); if (c) v.append(c); }
      const grid = h('div',{class:'grid g3'});
      days.forEach(d => {
        const list = sched().filter(s => s.date === d && (!mine || s.who === mine)).sort((a,b) => a.start.localeCompare(b.start));
        const day = new Date(d+'T12:00:00');
        const reg = !isClosed(d) && regShut(d);
        // w25 (a09): Add a shift is far down a phone page. w27 (a09): "+ Add shift" on the day opens the form right under it.
        // An empty open day is one line: "No shifts · + Sun shift". w30 (a09, a04): the day button names its day, so it
        // isn't read as the form's save button (now "Save shift").
        const addB = isMgr() && d >= today() ? h('button',{class:'linkbtn small addonday',type:'button','aria-label':'Add a shift on '+tellDay(d),onclick:() => addOn(d)},'+ '+DOW[day.getDay()]+' shift') : null, bare = !list.length && !isClosed(d) && !reg;
        grid.append(h('div',{class:'card'+(isClosed(d) || reg ? ' closedday' : '')+(bare ? ' emptyday' : ''),'data-day':d}, h('h3',null, DOW[day.getDay()]+' '+A.fmtDate(d)+(A.holidayName && A.holidayName(d) ? ' ('+A.holidayName(d)+')' : ''),
            addB && !bare ? [' ', addB] : null),
          isClosed(d) || reg ? h('p',null, h('span',{class:'chip grey'},'Closed'), reg ? h('span',{class:'small muted regshut'},' Closed every '+day.toLocaleDateString('en-US', {weekday:'long'})+' (Store facts).') : null, list.length ? h('span',{class:'small muted'},' Shifts here still count. Remove them if nobody works.') : null) : null,
          list.length ? h('div',{class:'list'}, list.map(s => h('div',{class:'item'},
            h('b',null, s.who || 'Open shift'+(s.out ? ' ('+outText(s.out)+')' : '')), !s.who && s.gone ? h('span',{class:'chip amber'},'Uncovered: '+s.gone+' left') : null, isMgr() && notTold(s) ? h('span',{class:'chip amber nottold'},'Not told yet') : null, isMgr() ? tellBtns(s) : null, h('span',{class:'small muted'}, tShort(s.start)+' to '+tShort(s.end)+' · '+hrs(shiftMin(s))+' h'+(s.pos ? ' · '+s.pos : '')),
            // Dec 27 (a08): who was out and who covered stays on the day
            s.who && (s.out || s.coverFor) ? h('span',{class:'small outnote'}, (s.out ? outText(s.out) : s.coverFor.replace(' (sample)','')+' out sick')+', covered by '+s.who.replace(' (sample)','')) : null,
            isMgr() ? teenLong(s) : null,
            isMgr() && !s.who ? givePick(s) : null, isMgr() && s.who && s.id === gaveId ? noClockLate(person(s.who)) : null,
            isMgr() ? h('div',{class:'row'}, h('button',{class:'linkbtn',type:'button','aria-label':removeLabel(s)+' '+tShort(s.start)+' to '+tShort(s.end),onclick:()=>{ X().sched[S().site] = sched().filter(x => x.id !== s.id); coverKeep(s); const what = 'shift '+(s.who ? 'for '+s.who.replace(' (sample)','')+' ' : '')+tShort(s.start)+' to '+tShort(s.end)+' on '+fmtDay(s.date); schedLog('Removed the '+what, 'rm', s.id); const tl = s.who && 'You no longer work '+tellSpan(s)+'.'; if (tl) tellOffer(s.who, tl, s.date); A.save(); A.route();
              // Dec 27 (a09): removing was silent. Say so, with Undo, like other saves.
              A.undoToast('Removed the '+what+'.', () => { if (!sched().some(x => x.id === s.id)) sched().push(s); if (coverGone && coverGone.date === s.date){ if (sickWho === coverGone.out.who) sickWho = null; coverGone = null; } schedLog('Put back the '+what); tellQ.forEach(q => { q.lines = q.lines.filter(x => x !== tl); }); tellQ = tellQ.filter(q => q.lines.length); A.save(); A.route(); toast('Put back.'); }); }}, removeLabel(s)),
              // w31 (a09): the buttons looked alike from shift to shift (Max's Time off was tapped for Kayla's). Each names its person.
              s.who && s.date >= today() ? h('button',{class:'linkbtn outsick',type:'button',onclick:() => markOut(s, 'sick')},bareN(s.who)+': out sick') : null,
              s.who && s.date >= today() ? h('button',{class:'linkbtn outoff',type:'button',onclick:() => markOut(s, 'off')},bareN(s.who)+': time off') : null,
              s.date >= today() ? h('button',{class:'linkbtn shifttime',type:'button',onclick:e => timeBox(s, e.currentTarget)},(s.who ? bareN(s.who)+': c' : 'C')+'hange time') : null) : null)))
            : isClosed(d) || reg ? null : h('p',{class:'small muted emptyline'}, mine ? 'Not scheduled' : clockedOn(d) ? 'No shifts planned · '+clockedOn(d) : 'No shifts', addB ? [' · ', addB] : null),
          offLine(d, list),
          dayNote(d) && noteOn !== d ? h('p',{class:'small daynote'}, h('b',null,'Note: '), dayNote(d)) : null,
          isMgr() && noteOn === d && d >= today() ? noteBox(d) : null,
          // fixw42 (b04): Close sat right under "+ Sun shift" on a phone and got tapped by mistake. It sits at the far
          // right of the card's last row; the day note button is on the left.
          isMgr() && d >= today() ? h('div',{class:'row daybtm'}, noteOn === d ? h('span') : h('button',{class:'linkbtn small daynotebtn',type:'button','aria-label':(dayNote(d) ? 'Change the note for ' : 'Add a note for ')+tellDay(d),onclick:() => { noteOn = d; A.route(); }}, dayNote(d) ? 'Change note' : '+ Note'),
            reg ? null : h('button',{class:'linkbtn small closetoggle',type:'button',onclick:() => setClosed(d, !isClosed(d))}, isClosed(d) ? 'Open '+DOW[new Date(d+'T12:00:00').getDay()]+' '+fmtDay(d)+' after all' : 'Close '+DOW[new Date(d+'T12:00:00').getDay()]+' '+fmtDay(d))) : null)); // w32 (a06): names the day
      });
      v.append(grid);
      if (isMgr() && !cover) grid.before(h('p',{class:'small'}, h('a',{href:'#/schedule/cover',onclick:e => { e.preventDefault(); wkSet(null); location.hash = '#/schedule/cover'; }},'Someone called in sick? See who could cover today ›')));
      if (isMgr() && !cover && days.includes(today())) grid.before(chargePick()); // fixp13 (p29): who runs today
      if (!isMgr()){ { const o = phoneOnly('Change the schedule'); if (o) grid.before(o); } v.append(myWeek(wk)); return; }
      // add a shift. The Day starts on the last shift's next day, or today (not last Sunday) in this week (zv286).
      const pickDay = days.includes(lastShift.date) ? lastShift.date : openDays(days).find(d => d >= today()) || days.find(d => d >= today()) || days[0];
      // Anchor 10 (a09, a04): a Day dropdown and Sun to Sat boxes were two controls for one thing. The boxes are the days.
      // w23 (a09): a box left ticked from the last save, or today ticked on its own, added stray shifts. Nothing is ticked
      // until you tick it; what you tick stays through a redraw until the save.
      const ticks = (lastShift.days || []).filter(d => days.includes(d));
      const f = h('form',{class:'card grid'}, h('h2',null,'Add a shift'),
        h('fieldset',{class:'repeaton'}, h('legend',{class:'small'},'Day (tick more days for the same times this week)'),
          h('div',{class:'row'}, days.map(d => h('label',{class:'checkrow small'}, h('input',{type:'checkbox',name:'rep',value:d,checked:ticks.includes(d) || null}),
            DOW[new Date(d+'T12:00:00').getDay()]+' '+Number(d.slice(8))+(isClosed(d) ? ' (closed)' : ''))))),
        // Anchor 22 (a09): the last shift's times were saved again for the next person (typed times went astray). After a
        // save Start and End are empty, so nothing is saved that wasn't typed; "Same times again" fills them in one tap.
        h('label',{class:'f'},'Start', h('input',{type:'time',name:'start',value:'start' in lastShift ? lastShift.start : '10:00',required:true})),
        h('label',{class:'f'},'End', h('input',{type:'time',name:'end',value:'end' in lastShift ? lastShift.end : '15:00',required:true})),
        h('label',{class:'f'},'Who', h('select',{name:'who'})),
        h('div',{class:'dupwarn'}), h('div',{class:'row'}, h('button',{class:'btn',type:'submit'},'Save shift'), h('span',{class:'small muted daysline'})));
      // Who: people working that day; someone leaving is left out after their last day (zv276).
      // Wave 8 (zv319 #6): the owner can be on the schedule too (teaching a class, covering a day), with no wage.
      const whoFor = d => { const sel = f.querySelector('select[name=who]'), was = sel.value || lastShift.who, lv = was && person(was), wb = f.querySelector('.dupwarn');
        sel.replaceChildren(h('option',{value:''},'Open shift (anyone can pick it up)'), ...active().filter(p => !pastLast(p, d)).map(p =>
          h('option',{value:p.n,selected:p.n === was || null}, p.n+(p.tier === 'owner' ? ownTag(p.n) : '')+(p.leaving ? ' (last day '+fmtDay(p.leaving)+')' : '')+(offOn(p.n, d) ? ' ('+(OFFWORD[offOn(p.n, d).why] || 'out')+' this day)' : ''))));
        saveSay(); wb.textContent = ''; if (pastLast(lv, d)) wb.append(h('p',{class:'msg small',role:'status'}, was.replace(' (sample)','')+'\'s last day is '+fmtDay(lv.leaving)+', so this is an open shift.')); };
      // fixw35 (a09): the button names who is picked, so a wrong name shows before the tap.
      function saveSay(){ const w = f.querySelector('select[name=who]').value; f.querySelector('button[type=submit]').textContent = w ? 'Save shift for '+bareN(w) : 'Save shift'; }
      // Only ticked days are added (anchor 9, a04). Who is for the first ticked day; each day is checked on its own.
      const ticked = () => new FormData(f).getAll('rep').sort();
      const sayDays = () => { const on = ticked(); f.querySelector('.daysline').textContent = 'Days: '+(on.length ? on.map(x => DOW[new Date(x+'T12:00:00').getDay()]).join(', ') : 'none ticked yet'); };
      whoFor(ticked()[0] || pickDay); sayDays();
      // fixw37 (a09): Who is empty after a save; when it was a person, the same tap puts them back too, named on the button.
      { const w = lastShift.was, ws = () => w.who && !f.elements.who.value && [...f.elements.who.options].some(o => o.value === w.who) ? w.who : null;
        const say = () => ws() ? 'Same again ('+bareN(w.who)+', '+tShort(w.start)+' to '+tShort(w.end)+')' : 'Same times again ('+tShort(w.start)+' to '+tShort(w.end)+')';
        // fixw38 (anchor 26, a09): it came and went with each redraw (typed times, a tick) and pushed the boxes down on a
        // phone. It stays put from the save until it is used.
        if (w && w.start && !w.used){ const sb = h('button',{class:'linkbtn small sameagain',type:'button',onclick:() => { const p = ws(); f.elements.start.value = w.start; f.elements.end.value = w.end;
          if (p){ f.elements.who.value = p; f.dataset.whoSet = '1'; saveSay(); } w.used = true; lastShift = picked(); sb.remove(); }}, say());
          f.elements.end.closest('label').after(sb); f.elements.who.addEventListener('change', () => { sb.textContent = say(); }); } }
      const ncSaid = savedNote ? savedWho : null; // fixw38: said by the form, so not again under Planned hours
      const justSaved = !!savedNote; // fixp3 (p07): after Save shift the form (and its Saved line) stays in view
      if (savedNote){ f.querySelector('.dupwarn').append(h('p',{class:'msg small savednote',role:'status'}, h('b',null, savedNote), lastShift.start ? ' Tick the days for the next one.' : ' Tick the days and type the times for the next one.'));
        { const t = savedWho && lastShift.was && teenLong(Object.assign({}, lastShift.was, {who:savedWho})); if (t) f.querySelector('.dupwarn').append(t); }
        if (savedWho) f.querySelector('.dupwarn').append(noClockLate(person(savedWho))); savedNote = ''; savedWho = null; } // fixw38: waits for the PIN list
      // Wave 8 (zv322 #1): a redraw (a sync, or after a refused shift) put Day and Who back, and the next add went on the
      // wrong day as an open shift. Remember what is picked as it changes, so a redraw keeps it.
      const picked = () => { const d = new FormData(f), on = d.getAll('rep').sort(); return {date:on[0] || null, days:on, start:d.get('start'), end:d.get('end'), who:d.get('who')||null, was:lastShift.was}; };
      f.addEventListener('change', e => { if (e.target.name === 'rep' && ticked().length) whoFor(ticked()[0]); if (e.target.name === 'rep') sayDays(); lastShift = picked(); if (e.target.name === 'who'){ f.dataset.whoSet = '1'; saveSay(); } });
      f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f), on = ticked();
        if (!on.length) return toast('Tick a day for the shift first.');
        const sh = {id:uid(), date:on[0], start:d.get('start'), end:d.get('end'), who:d.get('who')||null};
        lastShift = picked(); // a refused shift keeps the days, Who and times as picked
        if (!sh.start || !sh.end) return toast('Type the Start and End times first.');
        if (sh.end <= sh.start) return toast('That shift ends before it starts ('+tShort(sh.start)+' to '+tShort(sh.end)+'). Check AM and PM.');
        // Anchor 9 (a04): an untouched form saved an open Sunday shift. Nobody picked: ask first.
        // p2 (p07): the ask was a pop-up, and a second Enter said OK to it. It asks in the form now; only a tap makes it open.
        if (!sh.who && !f.dataset.whoSet){ const wb = f.querySelector('.dupwarn'); wb.textContent = '';
          wb.append(h('div',{class:'msg err openask',role:'alert'}, h('b',null,'Nobody picked in Who. '), 'Pick someone, or add it as an open shift ('+on.map(x => DOW[new Date(x+'T12:00:00').getDay()]).join(', ')+' '+tShort(sh.start)+' to '+tShort(sh.end)+'). ',
            h('button',{class:'btn ghost sm',type:'button',onclick:() => { f.dataset.whoSet = '1'; f.requestSubmit(); }},'Add an open shift')));
          f.elements.who.focus(); return; }
        if (on.length > 1) return addMany(f, sh, on);
        const bad = sh.who && minorProblem(person(sh.who), sh, sched()); if (bad) return toast(bad);
        const lv = sh.who && person(sh.who), wbox0 = f.querySelector('.dupwarn');
        if (pastLast(lv, sh.date)){ wbox0.textContent = '';
          wbox0.append(h('div',{class:'msg err',role:'alert'}, h('b',null, sh.who.replace(' (sample)','')+'\'s last day is '+fmtDay(lv.leaving)+'. '), 'Make this an open shift? ',
            h('button',{class:'btn ghost sm',type:'button',onclick:() => { f.querySelector('select[name=who]').value = ''; f.dataset.whoSet = '1'; wbox0.textContent = ''; f.requestSubmit(); }},'Make it an open shift')));
          return; }
        const dup = overlapOf(sh, sched()), key = [sh.date, sh.start, sh.end, sh.who].join('|'), wbox = f.querySelector('.dupwarn'), off = offNote(sh.who, sh.date);
        // Dec 27 (a09): a day off is asked about first (not blocked: plans change)
        if (off && f.dataset.okOff !== key){ wbox.textContent = '';
          wbox.append(h('div',{class:'msg err offwarn',role:'alert'}, h('b',null, off+' '), 'Put them on anyway? ', h('button',{class:'btn ghost sm',type:'button',onclick:() => { f.dataset.okOff = key; f.requestSubmit(); }},'Add it anyway')));
          return; }
        if (dup && f.dataset.ok !== key){ wbox.textContent = '';
          wbox.append(h('div',{class:'msg err',role:'alert'}, h('b',null, sh.who.replace(' (sample)','')+' is already on '+DOW[new Date(dup.date+'T12:00:00').getDay()]+' '+tShort(dup.start)+' to '+tShort(dup.end)+'. '),
            'Adding this would count those hours twice. ', h('button',{class:'btn ghost sm',type:'button',onclick:() => { f.dataset.ok = key; f.requestSubmit(); }},'Add it anyway')));
          return; }
        delete f.dataset.ok; delete f.dataset.okOff;
        coverTake(sh); sched().push(sh); schedLog('Added a shift '+(sh.who ? 'for '+sh.who.replace(' (sample)','')+' ' : '')+tShort(sh.start)+' to '+tShort(sh.end)+' on '+fmtDay(sh.date), 'add', sh.id); A.timing && A.timing.unit(1); A.save();
        if (sh.who) tellOffer(sh.who, 'You work '+tellSpan(sh)+'.', sh.date);
        // the next shift starts from this one's times (zv276). w23 (a09): the day boxes clear, so a second tap adds nothing
        // until a day is ticked. fixw37 (anchor 25, a09): Who kept the last person and the next shift went to them by
        // mistake. Who starts empty again; saving with nobody picked asks first (an open shift).
        lastShift = keepNext({date:sh.date, days:[], start:'', end:'', who:null, was:{start:sh.start, end:sh.end, who:sh.who}});
        const own = sh.who && (person(sh.who) || {}).tier === 'owner', gap = sh.who && !own && restProblem(sh.who, sched(), null, sh.id);
        // Wave 8 (zv322 #1): say what was saved, so a wrong day or person shows at once.
        savedNote = 'Saved: '+(sh.who ? sh.who.replace(' (sample)','') : 'Open shift')+', '+DOW[new Date(sh.date+'T12:00:00').getDay()]+' '+fmtDay(sh.date)+', '+tShort(sh.start)+' to '+tShort(sh.end)+'.'; savedWho = sh.who;
        // Anchor 5 (a09, a04): not for your own shift, "1 day's", and once per person (four shifts were four reminders)
        openOn = null; toast(savedNote+(gap ? ' '+gap : '')+noticeSay(sh.who, [sh.date])); A.route(); });
      v.append(f);
      // w27 (a09): the form moved down the page and a day left ticked went along. It opens under the day tapped and goes
      // back down after a save or Close (openOn keeps it over a redraw). w30 (a09, a04): days already ticked stay ticked
      // (a save clears them); the day tapped is added.
      const home = document.createComment('addshift'); f.before(home);
      const shut = h('button',{class:'btn quiet sm addclose',type:'button',hidden:true,onclick:() => { openOn = null; moreOn = false; f.classList.remove('inday', 'moredays'); shut.hidden = true; f.querySelector('h2').textContent = 'Add a shift'; home.after(f); }},'Close');
      f.querySelector('button[type=submit]').after(shut);
      f.querySelector('.repeaton').before(h('button',{class:'linkbtn small moredaysbtn',type:'button',onclick:e => { moreOn = true; f.classList.add('moredays'); f.querySelector('.repeaton input').focus(); }},'Same times on more days ›'));
      addOn = (d, quiet) => { const b = f.querySelector('input[name=rep][value="'+d+'"]'), card = grid.querySelector('[data-day="'+d+'"]'); if (!f.isConnected || !b) return;
        const was = ticked().join(); if (!quiet) b.checked = true;
        if (ticked().join() !== was) b.dispatchEvent(new Event('change', {bubbles:true}));
        if (card){ openOn = d; f.classList.add('inday'); f.querySelector('h2').textContent = 'Add a shift on '+tellDay(d); shut.hidden = false; (card.querySelector('.emptyline') || card.querySelector('h3')).after(f); }
        if (quiet) return; f.scrollIntoView({block:card ? 'nearest' : 'start'}); f.querySelector('input[name=start]').focus({preventScroll:true}); };
      if (openOn && days.includes(openOn) && openOn >= today()) addOn(openOn, true); else openOn = null;
      // fixw38 (anchor 26, a09): a redraw folded the day boxes away again and the page jumped under a finger mid-tick
      if (openOn && moreOn) f.classList.add('moredays'); else moreOn = false;
      if (justSaved) setTimeout(() => { if (f.isConnected) f.scrollIntoView({block:'nearest'}); }, 0); // after the redraw's scroll
      // week totals against overtime
      const planned = {}; sched().filter(s => s.date >= wk && s.date < addDays(wk,7) && s.who).forEach(s => planned[s.who] = (planned[s.who]||0) + shiftMin(s));
      // Wave 8 (zv322 #1): open shifts are hours too; count them on their own line so the week doesn't look smaller.
      const openMin = sched().filter(s => s.date >= wk && s.date < addDays(wk,7) && !s.who).reduce((t, s) => t + shiftMin(s), 0);
      const isOwn = n => (person(n) || {}).tier === 'owner';
      // fixw38 (anchor 26, a06): "Copy last week" said "Last week has no shifts to copy" next to the clock-ins button that
      // works. With nothing planned last week, only the clock-ins button shows.
      const fcB = Object.keys(planned).length || openMin ? null : fromClock(wk), noPrev = !sched().some(s => s.date >= addDays(wk,-7) && s.date < wk);
      const gaps = [...new Set(sched().filter(s => s.date >= addDays(wk,-1) && s.date < addDays(wk,7) && s.who && !isOwn(s.who)).map(s => s.who))].map(n => restProblem(n, sched(), wk)).filter(Boolean);
      v.append(h('div',{class:'card'}, h('h2',null,'Planned hours this week'),
        Object.keys(planned).length || openMin ? h('ul',null, Object.entries(planned).map(([n,m]) => h('li',null, n+': '+hrs(m)+' h'+(isOwn(n) ? ownTag(n) : ''), m > OT_WEEK*60 && !isOwn(n) ? h('span',{class:'chip amber'},'over 40 h: overtime') : null)),
          openMin ? h('li',{class:'openhrs'}, 'Unassigned (open shifts): '+hrs(openMin)+' h') : null) : [h('p',{class:'muted'},'Nothing planned yet.'), fcB],
        gaps.length ? h('div',{class:'msg err'}, h('b',null,'Short rest between shifts. '), gaps.join(' ')) : null,
        noClockWeek(wk, ncSaid), // fixw38 (anchor 26, a09): after Copy last week or Start from clock-ins too
        h('div',{class:'row'},
          fcB && noPrev ? null : h('button',{class:'btn ghost sm copylast',type:'button',onclick:()=>{ // copy last week's shifts into this week
            const prev = sched().filter(s => s.date >= addDays(wk,-7) && s.date < wk);
            if (!prev.length) return toast('Last week has no shifts to copy');
            const skipped = [], offs = [], put = []; let had = 0;
            // Dec 24 stress test: a sick day was copied as a sick day (and paid), and a second tap doubled the whole week.
            prev.forEach(s0 => { const s = Object.assign({}, s0); if (s.out && s.out.who) s.who = s.out.who; else if (!s.who && s.gone) s.who = s.gone; delete s.out; delete s.gone; delete s.cover; delete s.coverFor;
              if (sched().some(x => x.date === addDays(s.date,7) && x.start === s.start && x.end === s.end && ((x.out && x.out.who) || x.who || x.gone || null) === (s.who || null))){ had++; return; }
              const sh = Object.assign({}, s, {id:uid(), date:addDays(s.date,7)}, s.who && ((person(s.who) || {}).left || pastLast(person(s.who), addDays(s.date,7))) ? {who:null, gone:s.who} : {}), bad = sh.who && minorProblem(person(sh.who), sh, sched());
              // Dec 27 (a09): someone off that day: their copied shift stays open with why, so the day off holds
              const off = !bad && sh.who && offOn(sh.who, sh.date);
              if (off){ offs.push(offNote(sh.who, sh.date)); sh.out = {who:sh.who, why:off.why, at:new Date().toISOString(), by:A.me && A.me()}; sh.who = null; }
              if (bad) skipped.push(bad); else { sched().push(sh); put.push(sh.who); } });
            if (prev.length - skipped.length - had > 0){ schedLog('Copied '+(prev.length - skipped.length - had)+' shifts from last week into the week of '+fmtDay(wk)); tellWkMark(wk); }
            A.timing && A.timing.unit(prev.length - skipped.length - had); A.save(); toast('Copied '+(prev.length - skipped.length - had)+' shifts'+(had ? '. '+had+' already there' : '')+(skipped.length ? '. Skipped '+skipped.length+': '+skipped[0] : '')+(offs.length ? '. '+offs.join(' ')+(offs.length === 1 ? ' That shift is' : ' Those shifts are')+' open: use Give to.' : '')+noClockSay(put.filter(Boolean))); A.route(); }},'Copy last week'),
          h('button',{class:'btn ghost sm',type:'button',onclick:()=>download('schedule-'+wk+'.ics','text/calendar', A.toIcs(sched().filter(s => s.date >= wk && s.date < addDays(wk,7)).map(s => ({id:s.id, date:s.date, time:s.start, dur:shiftMin(s), title:(s.who||'Open shift')+' · '+A.site().name, note:'Shift', link:'#/schedule'}))))},'Add week to calendars (.ics)'))));
      A.add(v, tellBar(wk));
    });
  }

  // ---------- team: people, logins, pay rates, PINs ----------
  // A person's login link is the email they sign in with, kept with their pay (managers only). The database
  // matches it (my_pay in supabase/private-areas.sql), so a phone learns whose it is without seeing anyone else's.
  const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  const linkedTo = em => em && team().find(p => (payOf(p).email || '').toLowerCase() === String(em).toLowerCase());
  const first = n => String(n || '').replace(' (sample)','').trim().split(/[\s@.]/)[0].toLowerCase();
  function linkLogin(p, em, logins){
    em = String(em || '').trim().toLowerCase();
    if (em && !EMAIL.test(em)) return toast('That does not look like an email');
    const L = em && (logins || []).find(m => String(m.email).toLowerCase() === em);
    if (p.tier !== 'owner' && ((L && L.role === 'owner') || (em && A.myRole === 'owner' && em === String(A.myEmail || '').toLowerCase()))) return toast('That is the owner\'s login. Pick '+p.n.replace(' (sample)','')+'\'s own login.');
    const other = em && linkedTo(em); if (other && other !== p) return toast(em+' is already linked to '+other.n);
    setPay(p, 'email', em || null); if (em && !p.left) delete p.loginOff;
    if (em && !L && logins && onServer() && S().tier === 'manager'){ askLogin(p, em); A.save(); toast('We asked '+ownerNm()+' to OK the login. The invite goes to '+em+' when they do.'); return A.route(); }
    A.save();
    toast(em ? p.n.split(' ')[0]+' is linked. They clock in with one tap on their phone after they sign in.' : 'Login unlinked'); A.route();
  }
  // Wave 4 (zv264, zv286): the invite email failed or got lost, and Team had no way to send it again. The app can't see
  // whether someone opened their invite, so these show until they first clock in from their own phone.
  const usedLogin = em => { em = String(em).toLowerCase(); if (String(A.myEmail || '').toLowerCase() === em) return true;
    return Object.values(X().punches || {}).some(L => (L || []).some(q => String(q.by || '').toLowerCase() === em || String(q.outBy || '').toLowerCase() === em)); };
  function inviteAgain(p, em){
    // Dec 27 (a09): Timesheets marks a clock-in "📱 own phone" from via, so a phone clock-in of theirs counts here too
    if (p.left || usedLogin(em) || punches().some(q => mine(q, p) && (q.via === 'phone' || q.outVia === 'phone'))) return null;
    const nm = p.n.replace(' (sample)',''), send = onServer() && A.myRole === 'owner' && A.sendInvite;
    return h('div',{class:'inviteagain'},
      h('p',{class:'small muted'},'No clock-in from their phone yet. Signed in already? Then there is nothing to do. Can\'t get in? '+(send ? 'Send the invite again, or copy' : 'Copy')+' a message to text them.'),
      h('div',{class:'row'},
        send ? h('button',{class:'btn quiet sm',type:'button',onclick:async e => { const b = e.currentTarget; b.disabled = true;
          const r = await A.sendInvite(em); b.disabled = false;
          if (r && r.ok) toast(r.existed ? nm+' already has a login, so no email went out. Tap Copy invite message and text it: it says how to get in with an emailed code.' : 'Invite sent again to '+em+'.', {went:true});
          else if (A.showInviteTrouble) A.showInviteTrouble(em, nm); }},'Send invite again') : null,
        A.inviteText ? h('button',{class:'btn quiet sm',type:'button',onclick:e => A.copy(A.inviteText(em, nm), e.currentTarget)},'Copy invite message') : null));
  }
  // One line per person: linked or not, with the likely login one tap away when the names match.
  function loginLine(p, logins){
    const em = payOf(p).email;
    const st = loginState(p), ow = ownerNm();
    if (st) return h('div',{class:'small loginline'}, h('span',{class:'chip '+(st === 'wait' ? 'amber' : 'grey')+' loginwait'}, st === 'wait' ? S().tier === 'owner' ? 'Login waits for your OK' : 'Waiting for '+ow+' to OK the login' : 'No login yet'), ' ', em, ' ',
      st === 'wait' && S().tier === 'owner' ? h('a',{href:'#/asked'},'Answer it ›') : h('button',{class:'linkbtn small',type:'button',onclick:()=>pickLogin(p, logins)},'Change'),
      h('p',{class:'small muted'}, st === 'wait' ? 'Until then they clock in with their PIN on the store tablet. They can\'t sign in on their phone yet.' : 'They clock in with their PIN on the store tablet.'));
    if (em) return h('div',{class:'small loginline'}, h('span',{class:'chip calm'},'📱 Clocks in on own phone'), ' ', em, ' ',
      h('button',{class:'linkbtn small',type:'button',onclick:()=>pickLogin(p, logins)},'Change'), inviteAgain(p, em));
// Wave 3 (zv272): the login was removed under Team logins but the person is still on the team.
        if (p.loginOff && payOf(p).wasEmail) return h('div',{class:'small loginline'}, h('span',{class:'chip amber'},'Login removed'), ' '+payOf(p).wasEmail+' can no longer sign in, so no phone clock-in. Left the store? Tap This person left below. ',
      h('button',{class:'linkbtn small',type:'button',onclick:()=>pickLogin(p, logins)},'Link a login'));
    const free = (logins || []).filter(m => !linkedTo(m.email) && m.role !== 'owner' && m.role === p.tier && !/@example\.(com|org|net)$/i.test(m.email || ''));
    const guess = free.filter(m => first(m.name || m.email) === first(p.n));
    return h('div',{class:'small loginline'}, h('span',{class:'chip amber'},'No login linked'), ' ',
      guess.length === 1 ? h('button',{class:'btn sm',type:'button',onclick:()=>linkLogin(p, guess[0].email)},'Link '+guess[0].email) : null, ' ',
      h('button',{class:'linkbtn small',type:'button',onclick:()=>pickLogin(p, logins)}, guess.length === 1 ? 'Someone else' : 'Link their login'));
  }
  function pickLogin(p, logins){
    // Wave 7 (zv305 #3): a manager linked their own row to the owner's login. The owner's login is never offered.
    // fixw37 (a09): a staff row offered "owner@example.com (Front desk)". Only logins not linked yet whose role is this
    // person's role (and the one linked now); never the owner's, never your own for someone else, never a placeholder.
    const fits = m => m.role === p.tier && !/@example\.(com|org|net)$/i.test(m.email || '') && (p.tier === 'owner' || String(m.email).toLowerCase() !== String(A.myEmail || '').toLowerCase() || A.samePerson(p.n, meName()));
    const free = (logins || []).filter(m => (m.role !== 'owner' || p.tier === 'owner') && (linkedTo(m.email) === p || (!linkedTo(m.email) && fits(m))));
    const sel = free.length ? h('select',{'aria-label':'Login'}, h('option',{value:''},'Pick a login…'), free.map(m => h('option',{value:m.email, selected:m.email === payOf(p).email}, (m.name ? m.name+' · ' : '')+m.email+' ('+A.tierName(m.role)+')'))) : null;
    const typed = h('input',{type:'email',maxlength:'120',placeholder:'or type their email','aria-label':'Their login email',value:sel ? '' : payOf(p).email || ''});
    const box = h('div',{class:'card soft linkbox',role:'dialog','aria-label':'Link '+p.n+'\'s login'},
      h('h3',null,'Which login is '+p.n.replace(' (sample)','')+'?'),
      h('p',{class:'small muted'}, 'The email they sign in to this app with. ', logins ? 'Listed: '+A.tierName(p.tier)+' logins not linked yet. Not listed? The owner adds it under Logins first.' : ''),
      sel, typed,
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:()=>linkLogin(p, typed.value.trim() || (sel && sel.value), logins)},'Link'),
        payOf(p).email ? h('button',{class:'btn quiet sm',type:'button',onclick:()=>linkLogin(p, '')},'Unlink') : null,
        h('button',{class:'btn quiet sm',type:'button',onclick:()=>box.remove()},'Cancel')));
    document.querySelectorAll('.linkbox').forEach(x => x.remove());
    const row = [...document.querySelectorAll('.loginline')].find(x => x.closest('.item') && x.closest('.item').querySelector('b').textContent === p.n);
    (row || document.querySelector('.view h1') || document.body).after(box); const f = sel || typed; f.focus();
  }
  // How people clock in at this store: one card, top of Team.
  function clockSetup(logins){
    const ppl = active().filter(p => p.tier !== 'owner'), linked = ppl.filter(hasLogin).length, waitN = ppl.filter(p => loginState(p) === 'wait').length, on = phoneAllowed();
    const c = h('section',{class:'card clocksetup','aria-label':'How people clock in'}, h('h2',null,'How people clock in'),
      h('div',{class:'grid g2'},
        h('div',null, h('b',null,'📱 Their own phone'), h('p',{class:'small'}, on ? 'One tap on Today, no PIN. For anyone whose login is linked below.' : 'Off: everyone uses the store tablet.')),
        h('div',null, h('b',null,'🔢 The store tablet'), h('p',{class:'small'},'Their PIN, always. Works for everyone, signed in or not.'))),
      h('p',{class:'small'}, ppl.length ? linked+' of '+ppl.length+' people linked to a login.'+(waitN ? ' '+waitN+' waiting for '+(S().tier === 'owner' ? 'your' : possess(ownerNm()))+' OK.' : '') : 'Add your team below.'),
      h('div',{class:'row'}, h('button',{class:'btn quiet sm',type:'button','aria-pressed':String(on),onclick:()=>{ opts().phone = !on; A.save(); toast(on ? 'Phone clock-in is off: people use the store tablet' : 'Phone clock-in is on'); A.route(); }}, on ? 'Phone clock-in: on' : 'Phone clock-in: off')));
    if (helpNew()) c.append(h('p',{class:'small muted'},'Why both: phones mean nobody waits in line at the tablet or forgets their PIN, and each punch is tied to one login. The tablet covers anyone without a phone. Timesheets show which way each time came in.'));
    if (onServer() && logins === null) c.append(h('p',{class:'small muted'},'Could not load the login list right now. You can still type an email.'));
    return c;
  }
  // Round 56 (zv255, council r119): an email on Team makes their login and sends the invite too, so a person is
  // added in one place and "can clock in once they sign in" is true. {msg} for the toast; trouble = invite didn't go.
  async function loginFor(np, em, logins){
    if (!em) return {msg:''};
    if (!onServer()) return {msg:' In the real app this also makes their login and emails them an invite.'};
    if ((logins || []).some(m => m.email === em)) return {msg:' They already have a login, so they can clock in from their own phone.'};
    if (A.myRole !== 'owner' || !A.makeLogin) return {msg:' Only the owner can make logins: ask them to add '+em+' under Team logins.'};
    const r = await A.makeLogin({email:em, role:np.tier, name:np.n});
    if (r.ok) return {msg:r.existed ? ' They already have a login and can clock in from their own phone now.' : ' An invite went to '+em+'. They can clock in from their own phone once they sign in.'};
    if (r.step === 'login') return {msg:' Their login was not made: '+r.error+' Try again under Team logins.'};
    return {msg:' Their login is made, but the invite email did not go out.', trouble:{email:em, name:np.n}};
  }
  // Round 56 (zv258, council r119 item 9): one "This person left" ends their login, phone clock-in and PIN, opens
  // their coming shifts as uncovered, and keeps their past punches and pay. The last owner can never be removed.
  // Wave 2 (zv264; council r120 item 15): it asks for the last day worked first (default today). Access ends after
  // that day, so they can clock in for their last shifts; "Today, right now" ends it at once (a firing). Undo restores.
  const fmtDay = d => A.fmtDate(d).replace(/, \d{4}$/,'');
  function cantLeave(p, logins){ // why this person can't be marked as left, or ''
    const em = String(payOf(p).email || '').toLowerCase(), login = em && (logins || []).find(m => m.email === em);
    if ((p.tier === 'owner' && active().filter(x => x.tier === 'owner').length <= 1) ||
      (login && login.role === 'owner' && logins.filter(m => m.role === 'owner').length <= 1)) return 'The store always needs an owner. Make someone else the owner first.';
    if ((em && A.myEmail && em === String(A.myEmail).toLowerCase()) || (mePerson() && mePerson().id === p.id)) return 'That is your own login. Another owner has to do this for you.';
    return '';
  }
  function leaveForm(p, logins, item){
    const no = cantLeave(p, logins); if (no) return toast(no);
    const old = item.querySelector('.leaveform'); if (old){ old.remove(); return; }
    const nm = p.n.replace(' (sample)',''), day = h('input',{type:'date',name:'last',required:true,value:today()});
    const f = h('form',{class:'card soft grid leaveform','aria-label':nm+' is leaving'},
      h('b',{class:'leaveq'},'What\'s '+nm+'\'s last day?'),
      h('label',{class:'f'},'Last day they work', day),
      h('p',{class:'small muted'},'Their login, phone clock-in and PIN keep working through that day, so they can clock in for their last shifts. They stop working the day after.'),
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'submit'},'Save last day'),
        h('button',{class:'btn ghost sm',type:'button',onclick:() => personLeft(p, logins, 'now')},'Today, right now'),
        h('button',{class:'btn quiet sm',type:'button',onclick:() => f.remove()},'Cancel')),
      h('p',{class:'small muted'},'"Today, right now" ends their access this minute, for example when someone is let go.'));
    day.addEventListener('input', () => { f.querySelector('.leaveq').textContent = day.value && day.value < today() ? 'What was '+nm+'\'s last day of work?' : 'What\'s '+nm+'\'s last day?'; }); // zv276: future tense unless it's past
    f.addEventListener('submit', e => { e.preventDefault(); if (!/^\d{4}-\d\d-\d\d$/.test(day.value)) return toast('Pick their last day'); personLeft(p, logins, day.value); });
    item.append(f); day.focus();
  }
  // End their login, phone clock-in and PIN. Returns words for the toast when part of it could not be done here.
  async function cutOff(p, logins){
    const d = today(), em = String(payOf(p).email || '').toLowerCase(), login = em && (logins || []).find(m => m.email === em);
    let still = '';
    const maybe = !em && (logins || []).find(m => !linkedTo(m.email) && m.role !== 'owner' && first(m.name || m.email) === first(p.n));
    if (!onServer() || (logins && !login && !maybe)) p.loginOff = d; // no real login to end
    else if (maybe) still = ' A login that may be theirs ('+maybe.email+') is still on: check Team logins.';
    else if (em && A.myRole === 'owner'){ const bad = await endLogin(em); if (bad) still = ' Their login is NOT off yet ('+A.plain(bad)+'). The app keeps trying from your device, and Team shows when it is done.'; else p.loginOff = d; }
    else if (em) still = ' Only the owner can end their login. The app does it the next time the owner opens it; tell them now if it can\'t wait.';
    if (em){ setPay(p, 'wasEmail', em); setPay(p, 'email', null); if (!p.loginOff) setPay(p, 'endLogin', d); } // their phone no longer clocks in as them
    if (onServer()){ for (let i = 0; i < 3; i++){ const pin = String(100000 + Math.floor(Math.random() * 900000)); if (await setPin(p, pin) === 'ok') break; } } // a PIN nobody knows
    else { if (p.pinHash) p.pinWas = p.pinHash; delete p.pinHash; } // the demo keeps it for Undo
    return still;
  }
  async function endLogin(em){ try { const r = await A.sb.rpc('remove_member', {p_email:em}); return r.error ? r.error.message || 'no answer' : ''; } catch(e){ return String(e && e.message || e); } }
  // Someone who left and whose login could not be ended yet (no internet, or a manager did it): the owner's device keeps
  // trying until the server says it is done. Never for an email that belongs to someone working here again.
  const loginsToEnd = () => { const out = []; if (!(S().shifts && S().shifts.team)) return out;
    Object.values(S().shifts.team).forEach(L => (L || []).forEach(p => { const e = payOf(p); if (p.left && !p.loginOff && e.endLogin && e.wasEmail) out.push(p); })); return out; };
  const worksHere = em => Object.values(S().shifts.team).some(L => (L || []).some(p => !p.left && String(payOf(p).email || '').toLowerCase() === em));
  let ending = false;
  async function endLogins(){
    if (ending || !onServer() || A.loginRole !== 'owner' || navigator.onLine === false) return; const list = loginsToEnd(); if (!list.length) return;
    ending = true; let n = 0;
    try { for (const p of list){ const em = String(payOf(p).wasEmail).toLowerCase();
        if (worksHere(em)){ setPay(p, 'endLogin', null); n++; continue; }
        if (await endLogin(em)) continue;
        p.loginOff = today(); setPay(p, 'endLogin', null); n++; toast('Done: '+p.n.replace(' (sample)','')+'\'s login is off now.'); }
      if (n){ A.save(); if (/^#\/(team|home)/.test(location.hash)) A.route(); }
    } finally { ending = false; }
  }
  setInterval(() => { endLogins().catch(() => {}); }, 60000);
  window.addEventListener('online', () => setTimeout(() => endLogins().catch(() => {}), 3000));
  A.endLogins = endLogins;
  if (window.SSAreas) SSAreas.needs.push(() => S().tier !== 'owner' ? [] : active().filter(p => oppLeft(p) && oppLeft(p) <= addDays(today(), 7))
    .map(p => ({t:'Opportunity wage ends '+fmtDay(oppLeft(p))+' for '+p.n.replace(' (sample)','')+': pay at least $7.25 from then', href:'#/team', area:'people'})));
  // w30 (a08): an owner line while Opening alone is empty (staff opening alone see only "Not filled in yet")
  // A manager saw that as "Do this next" until they made a first-days plan, which took its place (theo): then it is listed here.
  if (window.SSAreas) SSAreas.needs.push(() => !(S().tier === 'owner' || (S().tier === 'manager' && A.rampOn && A.rampOn())) || !active().some(p => p.tier !== 'owner') || OPEN_MUST.some(([k]) => (((S().shifts || {}).openNote || {})[S().site] || {})[k]) ? []
    : [{t:'Opening alone isn\'t filled in yet: how staff get in and who they call', href:'#/checklists/open', area:'people'}]);
  // nina: nothing told the owner that nobody was on tomorrow. Only for a store that plans shifts (one in the last 7 days), on
  // a day it is open by its posted hours.
  if (window.SSAreas) SSAreas.needs.push(() => { if (S().tier !== 'owner' || !A.viewOn('schedule') || !(A.handbook && A.handbook.todayHours)) return [];
    const d = addDays(today(), 1), L = sched().filter(s => s.who); if (!active().some(p => p.tier !== 'owner') || !openDays([d]).length || !A.handbook.todayHours(new Date(d+'T12:00:00'))) return [];
    return L.some(s => s.date === d) || !L.some(s => s.date >= addDays(d, -8) && s.date < d) ? [] : [{t:'Nobody is on the schedule for tomorrow, '+DOW[new Date(d+'T12:00:00').getDay()]+' '+fmtDay(d), href:'#/schedule', area:'people'}]; });
  // Anchor 18 (a12): a new clerk on the schedule this week who hasn't done the cash training. The owner hears before the shift.
  if (window.SSAreas) SSAreas.needs.push(() => { if (S().tier !== 'owner' || !A.drawerOn()) return [];
    const tr = (S().till || {}).trained || {}, done = n => Object.keys(tr).some(k => tr[k] && A.samePerson(k, n)), end = addDays(today(), 7);
    const on = sched().filter(x => x.who && x.date >= today() && x.date <= end).map(x => x.who);
    return active().filter(p => !MGR.includes(p.tier) && !/ \(sample\)$/.test(p.n) && on.some(n => A.samePerson(n, p.n)) && !done(p.n))
      .map(p => ({t:p.n+' hasn\'t done the cash training', href:'#/team', area:'people'})); });
  if (window.SSAreas) SSAreas.needs.push(() => S().tier !== 'owner' ? [] : loginsToEnd().map(p => ({t:p.n.replace(' (sample)','')+' left, but their login is still on. The app keeps trying to end it', href:'#/team', area:'people'})));
  async function personLeft(p, logins, last){
    const no = cantLeave(p, logins); if (no) return toast(no);
    const d = today(), nm = p.n.replace(' (sample)',''), now = last === 'now' || last < d, end = last === 'now' ? d : last;
    const fut = sched().filter(s => s.who === p.n && s.date >= d && (last === 'now' || s.date > end));
    const shifts = fut.length ? fut.length+' coming shift'+(fut.length > 1 ? 's' : '') : '';
    const which = fut.length ? '\n'+fut.sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start)).slice(0,6).map(s => '· '+shiftText(s)).join('\n')+(fut.length > 6 ? '\n· and '+(fut.length-6)+' more' : '') : '';
    const ask = now ? nm+' left the store?\n\n'+(last === 'now' ? 'This ends their login, phone clock-in and PIN right now' : 'Their last day was '+fmtDay(end)+'. This ends their login, phone clock-in and PIN now')+(shifts ? ', and '+shifts+(fut.length > 1 ? ' become' : ' becomes')+' uncovered:'+which : '.')+'\nTheir past hours and pay are kept.'
      : nm+' works through '+fmtDay(end)+'?\n\nTheir login, phone clock-in and PIN keep working through that day and end after it.'+(shifts ? ' '+shifts.replace(/^./, c => c.toUpperCase())+' after it '+(fut.length > 1 ? 'become' : 'becomes')+' uncovered now:'+which : '')+'\nTheir past hours and pay are kept. You can undo this on Team.';
    if (!confirm((p.tier === 'owner' ? nm+' is an owner. They lose everything here, the owner\'s screens too. If you own the store together, talk first.\n\n' : '')+ask)) return;
    if (p.tier === 'owner' && A.ownLog) A.ownLog({href:'#/team', t:'Marked '+nm+', an owner, as leaving'});
    fut.forEach(s => { s.gone = s.who; s.who = null; });
    let still = '';
    if (now){ still = await cutOff(p, logins); p.left = end; p.leftBy = A.me(); }
    else { p.leaving = end; p.leavingBy = A.me(); }
    if (window.SSAccess && SSAccess.leftSweep) SSAccess.leftSweep();
    A.save(); A.route();
    const need = shifts ? ' '+shifts+(fut.length > 1 ? ' need' : ' needs')+' someone.' : '';
    // Wave 4 (zv286, council r122 #19): the message opens their leaving checklist in one tap, and stays long enough to tap.
    A.undoToast(now ? nm+' is marked as left.'+need+(openPunch(p) ? ' They are still clocked in: fix the time on Timesheets.' : '')+still
      : nm+' is leaving. They can clock in through '+fmtDay(end)+'; their login, phone clock-in and PIN end after that.'+need,
      () => { location.hash = '#/access/leave-'+leaveSlug(p.n); }, 20000, 'Open their leaving checklist');
  }
  // After someone's last day: end their access the first time a manager's or the owner's device opens the app.
  let sweeping = false;
  async function leavingSweep(){
    if (sweeping || !isMgr() || !(S().shifts && S().shifts.v === 1)) return;
    const due = team().filter(p => p.leaving && !p.left && p.leaving < today()); if (!due.length) return;
    sweeping = true;
    try {
      let logins = null;
      if (onServer()) try { const r = await A.sb.rpc('list_members'); logins = r.error ? null : r.data || []; } catch(e){}
      for (const p of due){ await cutOff(p, logins); p.left = p.leaving; p.leftBy = p.leavingBy || A.me(); delete p.leaving; delete p.leavingBy;
        sched().filter(s => s.who === p.n && s.date > p.left).forEach(s => { s.gone = s.who; s.who = null; }); }
      if (window.SSAccess && SSAccess.leftSweep) SSAccess.leftSweep();
      A.save();
    } finally { sweeping = false; }
  }
  // Undo: back on the team, with their open shifts and (where it can) their login. A PIN made unknown can't come back.
  async function undoLeft(p){
    const nm = p.n.replace(' (sample)',''), em = payOf(p).wasEmail, was = !!p.left;
    if (!confirm((was ? 'Bring '+nm+' back on the team?' : nm+' is not leaving after all?')+'\n\nTheir coming shifts that are still open go back to them.')) return;
    let note = '';
    if (was){
      if (em && !payOf(p).email && !linkedTo(em)) setPay(p, 'email', em);
      if (onServer()){
        if (p.loginOff && em) note = A.myRole === 'owner' ? ((await A.sb.rpc('set_member', {p_email:em, p_role:p.tier, p_name:p.n})).error ? ' Their login could not be turned back on: add '+em+' under Team logins.' : ' Their login is back on.') : ' Ask the owner to add '+em+' back under Team logins.';
        note += ' Give them a new PIN with Set a PIN.';
      } else if (p.pinWas) p.pinHash = p.pinWas;
      else note += ' Give them a new PIN.';
    }
    sched().filter(s => !s.who && s.gone === p.n && s.date >= today()).forEach(s => { s.who = p.n; delete s.gone; });
    ['left','leftBy','leaving','leavingBy','loginOff','pinWas','accessList'].forEach(k => delete p[k]); if (payOf(p).endLogin) setPay(p, 'endLogin', null);
    if (window.SSAccess && SSAccess.leftUndo) SSAccess.leftUndo(nm);
    A.save(); A.route(); toast(nm+' is back on the team.'+note);
  }
  // Wave 3 (zv276): the shifts after a leaver's last day that are open now, and the link to their keys checklist.
  const leaveSlug = n => String(n).replace(' (sample)','').toLowerCase().replace(/[^a-z0-9]+/g,'-');
  function goneShifts(p){
    const list = sched().filter(s => !s.who && s.gone === p.n && s.date >= today()).sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start));
    return list.length ? h('p',{class:'small goneshifts'}, h('b',null,'Open now: '), list.slice(0,4).map(shiftText).join(' · ')+(list.length > 4 ? ' and '+(list.length-4)+' more' : '')+'. ', h('a',{href:'#/schedule'},'Fill them on Schedule')) : null;
  }
  // Wave 3 (zv271, council r121 #13): Store mode went on with no manager or owner holding a PIN, so nobody could open
  // the locked screens. A manager or the owner turning it on sets their own PIN first. Resolves true when it can go on;
  // otherwise it shows the PIN step after el, and then() runs once the PIN is saved.
  // lvl (wave 12): the login's own level, for the store tablet's pad where nobody is tapped in yet. A manager never
  // sets the owner's PIN here.
  // sec w14: a PIN set from the tablet pad's button may not be the owner's doing (the tablet may be signed in as the
  // owner), so the owner gets the same phone alert as a lock, and a team note says who and when.
  function pinSetNote(n){ const t = 'A PIN was set for '+n.replace(' (sample)','')+' on the store tablet at '+clockT(new Date().toISOString())+', '+A.fmtDate(isoDay(new Date()))+'. If this wasn\'t you, change it on Team.';
    if (onServer() && A.pushOut) A.pushOut('team', 'Someone needs you to read this today', t, '#/team', 'owner'); teamNote(t, null, onServer()); }
  async function mgrPinStep(el, then, lvl, pad){
    if (!lvl && !isMgr()) return true; await ensure(); lvl = lvl || (S().tier === 'manager' ? 'manager' : 'owner');
    const ids = await pinIds();
    if (!ids){ toast('Could not check who has a PIN. Try again when the device is online.'); return false; }
    if (team().some(p => !p.left && MGR.includes(p.tier) && ids.includes(p.id))) return true;
    document.querySelectorAll('.mgrpin').forEach(x => x.remove());
    const mgrs = team().filter(p => !p.left && MGR.includes(p.tier) && canPin(p) && (lvl === 'owner' || p.tier === 'manager')), me = mePerson();
    const mine = (me && mgrs.includes(me) && me) || mgrs.find(p => p.tier === lvl) || mgrs[0];
    const pick = mgrs.length > 1 ? h('select',{name:'who'}, mgrs.map(p => h('option',{value:p.id,selected:p === mine}, p.n.replace(' (sample)','')+' ('+A.tierName(p.tier)+')'))) : null;
    const nm = mgrs.length ? null : h('input',{type:'text',name:'n',maxlength:'40',required:true,value:A.myName || ''});
    const inp = h('input',{type:'password',name:'pin',inputmode:'numeric',pattern:'\\d{4,6}',autocomplete:'off',required:true});
    const f = h('form',{class:'card soft mgrpin'}, h('h2',null,'First, set your own PIN'),
      h('p',null,'On the store tablet, Money, Team and Setup open only with a manager\'s or the owner\'s PIN. Nobody has one yet, so nobody could open them. Set yours now, then this goes on.'),
      pick ? h('label',{class:'f'},'Which one is you?', pick) : nm ? h('label',{class:'f'},'Your name (you are added to Team as '+A.tierName(lvl)+')', nm) : h('p',{class:'small'},'For '+mine.n.replace(' (sample)','')+' ('+A.tierName(mine.tier)+')'),
      h('label',{class:'f'},'Your PIN (4 to 6 digits)', inp),
      h('div',{class:'row'}, h('button',{class:'btn',type:'submit'},'Save my PIN and go on'), h('button',{class:'btn quiet',type:'button',onclick:() => f.remove()},'Cancel')));
    f.addEventListener('submit', async e => { e.preventDefault(); const btn = f.querySelector('[type=submit]'); btn.disabled = true;
      let r;
      let who = nm && nm.value;
      if (nm) r = await A.teamAdd({n:nm.value, tier:lvl, pin:inp.value.trim()});
      else { const p = pick ? mgrs.find(x => x.id === pick.value) : mine; who = p.n; r = await setPin(p, inp.value.trim()); if (r === 'taken') r = 'That PIN is in use. Pick another one.'; if (r === 'ok') A.save(); }
      btn.disabled = false;
      if (r !== 'ok'){ inp.value = ''; inp.focus(); return toast(r); }
      if (pad){ pinSetNote(who); A.save(); }
      toast('Your PIN is set. Use it to open Money, Team and Setup on the store tablet.'); f.remove(); then(); });
    el.after(f); (nm || inp).focus();
    return false;
  }
  // Your own PIN first, before this device starts asking for one: else the person holding it is locked out of it. True when
  // you have one (or are not on Team, where nothing can be set); otherwise it shows the step after el.
  async function ownPinStep(el, ids, then){
    const me = mePerson(); ids = ids || await pinIds(); if (!me || !ids || ids.includes(me.id)) return true;
    document.querySelectorAll('.mgrpin').forEach(x => x.remove());
    const f = h('div',{class:'card soft mgrpin ownpin'}, h('h2',null,'First, set your own PIN'),
      h('p',null,'After this, the device asks for a PIN, and you don\'t have one yet. Without it you could not get back in here.'));
    if (canPin(me)) f.append(pinBox(me, 'PIN set for ', () => { f.remove(); then(); })); else f.append(h('p',{class:'small'},'Ask the owner to set your PIN on Team.'));
    f.addEventListener('click', e => { if (e.target.matches('.btn.quiet')) f.remove(); }); // Cancel in the PIN box closes the whole step
    el.after(f); const i = f.querySelector('input'); if (i) i.focus(); return false; }
  // true, false, or null when it can't be checked (offline).
  const hasPin = (p, pins) => onServer() ? (pins ? pins.includes(p.id) : null) : !!p.pinHash;
  // w30 (a06): people with no PIN and no linked login can't clock in on the tablet. Listed before store mode goes on,
  // each with Set a PIN there; the owner gets a Needs you line. A PIN only: never a password on the tablet.
  const noClock = pins => active().filter(p => p.tier !== 'owner' && hasPin(p, pins) === false && !(hasLogin(p) && phoneAllowed()));
  function noClockBox(){ const box = h('div',{class:'noclockbox'});
    pinIds().then(pins => { const L = pins ? noClock(pins) : []; if (!L.length) return;
      box.replaceChildren(h('div',{class:'msg warn noclock'}, h('b',null, L.length === 1 ? bareN(L[0].n)+' can\'t clock in on the tablet: no PIN.' : L.length+' people can\'t clock in on the tablet: no PIN.'),
        h('div',{class:'list'}, L.map(p => h('div',{class:'item'}, h('span',null, bareN(p.n)), canPin(p) ? h('button',{class:'btn quiet sm noclockpin',type:'button','aria-label':'Set a PIN for '+bareN(p.n),onclick:e => {
          const row = e.currentTarget.closest('.item'); if (row.querySelector('.pinbox')) return row.querySelector('.pinbox input').focus();
          // w33 (a06): the line above said "Sam can't clock in" until a reload; it now follows the list
          const b = pinBox(p, 'PIN set for ', () => { b.remove(); row.remove(); if (pins && !pins.includes(p.id)) pins.push(p.id);
            const left = noClock(pins), hd = box.querySelector('.noclock > b');
            if (!left.length) box.replaceChildren(); else if (hd) hd.textContent = left.length === 1 ? bareN(left[0].n)+' can\'t clock in on the tablet: no PIN.' : left.length+' people can\'t clock in on the tablet: no PIN.'; });
          row.append(b); b.querySelector('input').focus(); }},'Set a PIN') : h('span',{class:'small muted'},'Ask the owner to set it')))))); });
    return box; }
  if (window.SSAreas) SSAreas.needs.push(() => { if (S().tier !== 'owner' || !S().shifts || S().shifts.v !== 1) return [];
    pinsFresh();
    if (onServer() && !pinsSeen) return [];
    const L = noClock(onServer() ? pinsSeen : null); if (!L.length) return [];
    return [{t:L.length === 1 ? bareN(L[0].n)+' can\'t clock in on the tablet: no PIN' : L.length+' people can\'t clock in on the tablet: no PIN ('+L.map(p => bareN(p.n).split(' ')[0]).join(', ')+')', href:'#/team', area:'people'}]; });
  // A PIN box under one person (Team), or for the person turning on Store mode. done() runs once it is saved.
  function pinBox(p, said, done){
    const inp = h('input',{type:'password',name:'pin',inputmode:'numeric',pattern:'\\d{4,6}',autocomplete:'off',required:true});
    // Wave 4 (zv279): a PIN already in use only showed a passing toast, and the box just emptied. The reason stays in the box.
    const err = h('p',{class:'msg err small pinerr',role:'alert',hidden:true});
    const f = h('form',{class:'card soft pinbox'}, h('label',{class:'f'},'PIN for '+p.n.replace(' (sample)','')+' (4 to 6 digits)', inp), err,
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'submit'},'Save PIN'), h('button',{class:'btn quiet sm',type:'button',onclick:() => f.remove()},'Cancel')));
    f.addEventListener('submit', async e => { e.preventDefault(); const btn = f.querySelector('[type=submit]'); btn.disabled = true;
      const r = await setPin(p, inp.value.trim()); btn.disabled = false;
      if (r !== 'ok'){ const t = r === 'taken' ? 'That PIN is in use. Pick another one.' : r; err.textContent = t; err.hidden = false; inp.value = ''; inp.focus(); return toast(t); }
      err.hidden = true; if (pinsSeen && !pinsSeen.includes(p.id)) pinsSeen.push(p.id);
      A.save(); toast(said+p.n.replace(' (sample)','')+'.'); done(); });
    return f;
  }
  // Dec 28 (a09): a new rate has a start day (next pay period, today or a picked day), so hours already worked keep
  // their pay. A big jump (over 2x, under half, over $75/h) asks first, the save has Undo, and a manager's change goes
  // to the owner's Needs you with its own Undo (payTold). Whether managers may change pay stays the owner's call.
  const nextPer = () => { const PP = A.payPeriods; return PP && PP.isSet && PP.isSet() ? addDays(PP.periodOf(today()).end, 1) : ''; };
  const fromSay = d => !d ? '' : d === today() ? 'from today' : 'from '+fmtDay(d);
  function payBox(p){
    const nm = p.n.replace(' (sample)',''), old = +rateOf(p) || 0, nx = nextPer();
    const inp = h('input',{type:'text',name:'rate',inputmode:'decimal',value:old || '',required:true});
    const err = h('p',{class:'msg err small',role:'alert',hidden:true});
    const pick = h('input',{type:'date',name:'payfrom','aria-label':'First day of the new pay',hidden:true,value:today()});
    const opt = (v, t, on) => h('label',{class:'chk'}, h('input',{type:'radio',name:'paystart',value:v,checked:on,onchange:() => { pick.hidden = v !== 'pick'; }}), ' '+t);
    const starts = old ? h('fieldset',{class:'paystart'}, h('legend',null,'Starts'),
      nx ? opt('next', 'Next pay period ('+fmtDay(nx)+')', true) : null, opt('today', 'Today', !nx), opt('pick', 'Pick a day', false), pick,
      h('p',{class:'small muted'},'Hours worked before then keep '+money(old)+'/h.')) : null;
    const tip = h('input',{type:'checkbox',name:'tipped',checked:!!payOf(p).tipped});
    const f = h('form',{class:'card soft paybox'}, h('label',{class:'f'},'Hourly pay for '+nm+' ($)', inp), h('label',{class:'chk'}, tip, ' Gets tips'), starts, err,
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'submit'},'Save pay'), h('button',{class:'btn quiet sm',type:'button',onclick:() => f.remove()},'Cancel')));
    f.addEventListener('submit', e => { e.preventDefault(); const n = A.amt(inp.value); // "$15" and "15.50" both work
      const no = t => { err.textContent = t; err.hidden = false; inp.focus(); };
      if (!(n >= 0)) return no('Type the pay as a number, like 15.50.');
      const how = (f.querySelector('[name=paystart]:checked') || {}).value, from = !old ? '' : how === 'next' ? nx : how === 'pick' ? pick.value : today();
      if (old && !/^\d{4}-\d\d-\d\d$/.test(from)) return no('Pick the first day of the new pay.');
      const big = old && n > 2*old ? money(n)+'/h is '+(Math.round(n/old*10)/10)+'x '+possess(nm)+' '+money(old)+'.'
        : old && n > 0 && n >= MINW && n < old/2 ? money(n)+'/h is less than half of '+possess(nm)+' '+money(old)+'.' : n > 75 ? money(n)+'/h is over $75 an hour.' : '';
      if (big && !confirm(big+' Save anyway?')) return no('Not saved. Change the pay, then tap Save pay.');
      const ok = payOk(n, nm, p.start && p.start > today() ? p.start : (p.added || {}).at ? A.dayOf(p.added.at) : '', tip.checked);
      if (!ok) return no('Not saved. Change the pay, then tap Save pay.');
      const was = JSON.parse(JSON.stringify(payOf(p)));
      setRate(p, n, ok, from);
      if (tip.checked) setPay(p, 'tipped', true); else delete payOf(p).tipped;
      const L = payOf(p).log; if (S().tier !== 'owner' && L && L[0] && L[0].now === n) Object.assign(L[0], {mgr:true, prev:{rate:was.rate, hist:was.hist || null, oppUntil:was.oppUntil || null}});
      A.save(); A.route();
      // Anchor 20 (a08): Undo erased the change from Changes ("Fixes never erase"). The rate goes back; the change stays logged, marked put back.
      const line = L && L[0] && L[0].now === n && !((was.log || [])[0] && was.log[0].at === L[0].at) ? L[0] : null;
      A.undoToast('Pay saved for '+nm+': '+money(n)+'/h'+(from ? ' '+fromSay(from) : '')+'.', () => { const e = PAY().people[p.id] = JSON.parse(JSON.stringify(was));
        if (line) e.log = [Object.assign({}, line, {undone:{by:(A.me && A.me()) || S().tier, at:new Date().toISOString()}})].concat(e.log || []);
        A.save(); A.route(); toast('Pay put back for '+nm+'.'); }, 12000, 'Undo', {strict:true}); });
    return f;
  }
  // the next rate when it starts later: "$12.00/h from Jan 10"
  const payNext = p => { const L = payOf(p).hist || [], n = L.filter(x => x.from > today()).pop(); return n ? money(n.rate)+'/h '+fromSay(n.from) : ''; };
  // a manager's pay change the owner hasn't seen: "Max changed Kayla's pay: $11.00 → $12.00 from Jan 10"
  const payTold = () => S().tier !== 'owner' ? [] : team().flatMap(p => (payOf(p).log || []).map((x, i) => ({p, x, i}))).filter(o => o.x.mgr && !o.x.seen && !o.x.undone);
  const toldSay = o => (o.x.by ? String(o.x.by).replace(' (sample)','') : 'A manager')+' changed '+possess(o.p.n.replace(' (sample)',''))+' pay: '+money(o.x.was)+' → '+money(o.x.now)+(o.x.from ? ' '+fromSay(o.x.from) : '');
  function payToldCard(){
    const L = payTold(); if (!L.length) return null;
    return h('div',{class:'card paytold'}, h('h2',null,'Pay changed by a manager'), h('ul',null, L.map(o => h('li',null, toldSay(o)+'. ',
      h('button',{class:'btn quiet sm',type:'button',onclick:() => { o.x.seen = new Date().toISOString(); A.save(); A.route(); }},'OK'), ' ',
      // Undo only while it is the newest change for that person, so a later change is never wiped
      o.i === 0 && o.x.prev ? h('button',{class:'btn quiet sm',type:'button',onclick:() => { const e = payOf(o.p), pv = o.x.prev;
        if (pv.rate == null) delete e.rate; else e.rate = pv.rate; if (pv.hist) e.hist = pv.hist; else delete e.hist; if (pv.oppUntil) e.oppUntil = pv.oppUntil; else delete e.oppUntil;
        o.x.undone = {by:(A.me && A.me()) || 'owner', at:new Date().toISOString()}; A.save(); A.route(); toast('Pay put back for '+o.p.n.replace(' (sample)','')+': '+money(rateOf(o.p))+'/h.'); }},'Undo') : null))));
  }
  if (window.SSAreas) SSAreas.needs.push(() => payTold().map(o => ({t:toldSay(o), href:'#/team', area:'people'})));
  // Jan 2027: people already paid below the state's minimum (typed before the app knew the state, or kept after its
  // question). One line, read-only. Not on the shared tablet, where each rate waits for a tap. Tipped pay has its own rule.
  function lowPayLine(){ if (sharedDevice()) return null; const m = A.stateMinWage && A.stateMinWage(), min = Math.max(MINW, (m && m.r) || 0), st = m && m.r > MINW;
    const L = active().filter(p => p.tier !== 'owner' && !payOf(p).tipped && !oppLeft(p) && rateOf(p) > 0 && rateOf(p) < min); if (!L.length) return null;
    return h('p',{class:'msg warn lowpay'}, h('b',null, 'Below '+(st ? m.label+'\'s' : 'the federal')+' minimum wage of '+money(min)+': '), L.map(p => bareN(p.n)+' ('+money(rateOf(p))+')').join(', ')+'. ',
      st ? (A.minWageNote() ? A.minWageNote()+' ' : '')+'Some teens, new hires or people who get tips may be paid less: check with '+A.laborOffice().name+'. ' : '', 'Tap Change pay under their name.'); }
  // the cash quiz stops people who already know the drawer on their first day; only the owner can say so (till.js)
  const trainedLine = () => { if (S().tier !== 'owner' || !A.drawerOn() || !A.tillTrainBadge || !A.VIEWS.cashtrain) return null;
    return active().some(p => p.tier !== 'owner' && A.tillTrainBadge(p.n, p.tier)) ? h('p',{class:'small trainedline'}, 'Someone already knows how to count a cash drawer? ', h('a',{href:'#/cashtrain'}, 'Mark them as trained ›'), ' Otherwise they take a 5-minute quiz first.') : null; };
  const addDraft = {}; // Add someone, typed and not yet added (wave 8)
  // Dec 27 (a03): a redraw (a sync landing) emptied the PIN, so Add to team said "The PIN needs 4 to 6 digits". The PIN
  // waits in memory only (never saved) like the rest. All of it belongs to the person who typed it: it clears on the
  // tablet's lock and when someone else is using the app (v399 rule).
  let addPin = '', addFor = null;
  const addDrop = () => { Object.keys(addDraft).forEach(k => delete addDraft[k]); addPin = ''; };
  document.addEventListener('ss-lock', addDrop);
  // fixp15 (p33 #1): "Hired" on a candidate fills in Add someone (name, pay, first day, email), in memory only like a
  // typed draft; the PIN is always typed here. addJump: scroll to the form once.
  let addJump = false, jumpSay = '';
  A.teamPrefill = o => { addDrop(); addFor = (A.me && A.me()) || S().tier; addJump = true;
    jumpSay = o && o.from === 'logins' ? 'From Team logins: give them a PIN, then tap Add to team.' : '';
    ['n','rate','start','em','tier'].forEach(k => { if (o && o[k] != null && o[k] !== '') addDraft[k] = String(o[k]); }); };
  // fixp15 (p33 #8): owner only: a month of this person's scheduled hours with employer taxes (Ripple's pay for a year).
  // Weekly hours: the average of the weeks with their shifts,
  // last week to three weeks ahead.
  function monthCost(p){ const R = window.Ripple, rate = A.rateOn ? A.rateOn(p) : 0; if (!R || !R.payYear || !(rate > 0)) return null;
    const w0 = weekStart(today()), wk = {};
    sched().filter(x => x.who && A.samePerson(x.who, p.n) && x.start && x.end && x.date >= addDays(w0, -7) && x.date < addDays(w0, 28)).forEach(x => {
      const mm = t => { const [a, b] = String(t).split(':'); return +a * 60 + (+b || 0); }, m = mm(x.end) - mm(x.start), k = weekStart(x.date); wk[k] = (wk[k] || 0) + (m > 0 ? m : m + 1440) / 60; });
    const ws = Object.values(wk); if (!ws.length) return null;
    const hrs = ws.reduce((a, b) => a + b, 0) / ws.length, y = R.payYear(rate, hrs, 52);
    // ns4 (sky): the same employer tax share as Timesheets, Weekly and Money ($477 here was 12.3% next to their 8.25%)
    return {hrs, month:A.withTax(y.year / 12)}; }
  const costLine = p => { if (S().tier !== 'owner' || sharedDevice() || p.tier === 'owner') return null; let c = null; try { c = monthCost(p); } catch(e){}
    return c ? h('p',{class:'small muted teamcost'}, 'About '+money(Math.round(c.month)).replace(/\.00$/, '')+' a month with employer taxes ('+A.fmtHrs(c.hrs*60)+' a week scheduled)') : null; };
  window.addEventListener('hashchange', () => { if (!/^#\/team\b/.test(location.hash)) addPin = ''; }); // the PIN: only while on Team
  // w33 (a04): food kinds had only Barista / Shift lead. Cook and Cashier are more names for the first level (words
  // only: the same tier and the same rules). A person's own name for their role is p.role; the tier is p.tier.
  function roleChoices(){ const out = A.D.TIERS.map(t => [t.id, A.tierName(t.id)]), bt = A.btype ? A.btype() : {};
    if (bt.fam === 'food') ['Cook','Cashier'].forEach(w => { if (w !== A.tierName('staff')) out.splice(out.filter(x => x[0] === 'staff').length, 0, ['staff', w]); });
    return out; }
  const roleOf = p => p.role || A.tierName(p.tier);
  // Change role on a row: the same levels as Add someone (none above your own); a manager can't make or unmake a
  // manager (that waits for the owner, as when adding one). Not your own row, never an owner's.
  function roleBox(p){ const mine = A.RANK[S().tier] || 1, fixed = MGR.includes(p.tier) && S().tier !== 'owner',
      ok = roleChoices().filter(([t]) => t !== 'owner' && (A.RANK[t] || 1) <= mine && (S().tier === 'owner' || !MGR.includes(t))),
      sel = h('select',{'aria-label':'Role for '+bareN(p.n)}, ok.map(([t, w]) => h('option',{value:t+'|'+w, selected:t === p.tier && w === roleOf(p) ? '' : null}, w)));
    if (fixed) return h('p',{class:'small rolebox'}, 'Only the owner changes a '+A.tierName(p.tier).toLowerCase()+'\'s role.');
    return h('div',{class:'row rolebox'}, sel, h('button',{class:'btn sm',type:'button',onclick:() => {
      const [t, ...w] = sel.value.split('|'), word = w.join('|'), was = roleOf(p);
      if (t === p.tier && word === was) return toast('No change.');
      p.tier = t; if (word === A.tierName(t)) delete p.role; else p.role = word;
      if (S().tier !== 'owner') teamNote(bareN(p.n)+': role changed from '+was+' to '+word+'.');
      A.save(); toast(bareN(p.n)+' is now '+word+'.'); A.route(); }}, 'Save role')); }
  function teamView(v){
    v.append(head('People · '+A.site().name, 'Team, pay and PINs', 'Link each person to their login so they clock in with one tap on their own phone, and give them a 4 to 6 digit PIN for the store tablet. Only managers and owners see pay; each person sees their own. Photo proof stays off unless someone is not doing their checklist: then their ticks need a photo.'));
    if (!isMgr()){ v.append(A.needLevel('manager','Changing the team')); return; }
    ensure().then(async () => {
      await leavingSweep();
      let pins = null, logins = null;
      if (onServer()) try { const r = await A.sb.rpc('pins_set', {p_site:S().site}); pins = r.error ? null : r.data || []; } catch(e){}
      // Wave 11 (zv345 #1): who has an easy PIN from before they were turned down (marked when it is typed right)
      let weak = team().filter(p => p.pinWeak).map(p => p.id);
      if (onServer()) try { const r = await A.sb.rpc('pins_weak', {p_site:S().site}); weak = r.error ? [] : r.data || []; } catch(e){}
      if (onServer()) try { const r = await A.sb.rpc('list_members'); logins = r.error ? null : r.data || []; } catch(e){}
      loginsSeen(logins); A.add(v, loginToldCard(), A.hireTopAsk()); v.append(clockSetup(logins), noClockWeek());
      const told = payToldCard(); if (told) v.append(told);
      { const bl = A.bringLink && !active().some(p => p.tier !== 'owner') && A.bringLink('Is your team in another system?', 'Bring in the file'); if (bl) v.append(bl); }
      const gone = team().filter(p => p.left), me = activeP() || mePerson();
      v.append(h('div',{class:'card'}, h('h2',null,'Team'), lowPayLine(), trainedLine(), h('div',{class:'list'}, active().map(p => h('div',{class:'item'},
        h('b',null,p.n), p.leaving ? h('span',{class:'chip amber'},'Leaving '+fmtDay(p.leaving)) : null, h('span',{class:'small muted'}, roleOf(p)+(rateOf(p) && !sharedDevice() ? ' · '+money(rateOf(p))+'/h' : '')),
        // Wave 8 (zv322 #6): on the shared tablet each rate waits for a tap, like "Show my pay".
        rateOf(p) && sharedDevice() ? h('details',{class:'teampay small'}, h('summary',null,'Show pay'), money(rateOf(p))+'/h'+(payNext(p) ? ' · '+payNext(p) : '')) : null,
        payNext(p) && !sharedDevice() ? h('span',{class:'small muted paynext'}, ' · then '+payNext(p)) : null,
        costLine(p),
        p.leaving ? h('p',{class:'small'}, 'Works through '+fmtDay(p.leaving)+'. Their login, phone clock-in and PIN end after that day. ', h('button',{class:'linkbtn',type:'button',onclick:() => undoLeft(p)},'Not leaving after all'),
          ' · ', h('a',{href:'#/access/leave-'+leaveSlug(p.n)},'Keys and access')) : null,
        p.leaving ? goneShifts(p) : null,
        p.band === '16-17' && p.tier !== 'owner' ? h('p',{class:'small teenband'}, h('span',{class:'chip calm'},'Age 16 or 17'), ' '+TEENNOTE(), A.teenLink ? [' ', A.teenLink()] : null) : null,
        p.start && p.start > today() ? h('span',{class:'chip calm'},'First day '+fmtDay(p.start)) : null,
        p.tier !== 'owner' ? loginLine(p, logins) : null, recapOneLink(p),
        // Wave 3 (zv271): Set a PIN used a browser pop-up, and the list never said who has one. Same PIN box as Add someone.
        h('div',{class:'row'},
          hasPin(p, pins) === false ? h('span',{class:'chip amber nopin'},'No PIN yet') : hasPin(p, pins) ? h('span',{class:'chip calm pinset'},'PIN set ✓') : null,
          weak.includes(p.id) ? h('span',{class:'chip amber weakpin'},'Easy PIN: change it') : null,
          !canPin(p) ? null : h('button',{class:'btn quiet sm',type:'button','aria-label':(hasPin(p, pins) === false ? 'Set a PIN for ' : 'Change PIN for ')+bareN(p.n),onclick:e => {
            const row = e.currentTarget.closest('.item'); if (row.querySelector('.pinbox')) return row.querySelector('.pinbox input').focus();
            // Wave 4 (zv279): "PIN set" showed only after a reload. Mark it on the row at once, then redraw.
            const b = pinBox(p, hasPin(p, pins) === false ? 'PIN set for ' : 'PIN changed for ', () => { const c = row.querySelector('.chip.nopin');
              if (c) c.replaceWith(h('span',{class:'chip calm pinset'},'PIN set ✓')); b.remove(); if (pins && !pins.includes(p.id)) pins.push(p.id); A.route(); });
            row.append(b); b.querySelector('input').focus(); }}, hasPin(p, pins) === false ? 'Set a PIN' : 'Change PIN'),
          p.tier !== 'owner' ? h('button',{class:'btn quiet sm',type:'button','aria-pressed':String(!!p.under16),'aria-label':'Under 16: '+bareN(p.n),onclick:()=>{ // wave 7 (zv305 #5): a mis-tap could turn it on unseen; turning it on asks first
            if (!p.under16 && !confirm('Mark '+p.n.replace(' (sample)','')+' as under 16? The schedule then keeps to the hour limits for young workers.')) return;
            const was = ageWas(p); p.under16 = !p.under16; if (p.under16) delete p.band; A.save(); ageToast(p, was, p.under16 ? p.n+' is marked under 16: the schedule keeps to the federal hour limits. We assume school runs September to May. If the local school is in session in June, July or August, keep to 3 hours on a school day and 18 that week. Some states also limit days a week, or hours at 16 and 17: check yours.' : 'Under-16 limits off for '+p.n); A.route(); }}, p.under16 ? 'Under 16: yes' : 'Under 16: no') : null,
          p.tier !== 'owner' ? h('button',{class:'btn quiet sm teenbtn',type:'button','aria-pressed':String(p.band === '16-17'),'aria-label':'16 or 17: '+bareN(p.n),onclick:()=>{
            const was = ageWas(p); if (p.band === '16-17') delete p.band; else { p.band = '16-17'; delete p.under16; } A.save();
            ageToast(p, was, p.band ? p.n+' is marked 16 or 17. '+TEENNOTE() : 'Age 16 or 17 off for '+p.n); A.route(); }}, p.band === '16-17' ? '16 or 17: yes' : '16 or 17: no') : null,
          p.tier !== 'owner' ? h('button',{class:'btn quiet sm',type:'button','aria-pressed':String(!!p.photoProof),'aria-label':'Photo proof: '+bareN(p.n),onclick:()=>{ const was = ageWas(p); p.photoProof = !p.photoProof; A.save(); ageToast(p, was, p.photoProof ? 'Photo proof is on for '+bareN(p.n)+'.' : 'Photo proof is off for '+bareN(p.n)+'.'); A.route(); }}, p.photoProof ? 'Photo proof: on' : 'Photo proof: off') : null,
          // Wave 5 (zv294): pay was a browser pop-up and the card never said who has none. An inline box, like the PIN.
          p.tier !== 'owner' && !rateOf(p) ? h('span',{class:'chip amber nopay'},'No pay yet') : null,
          oppLeft(p) ? h('span',{class:'chip oppwage '+(oppLeft(p) <= today() ? 'amber' : 'calm')}, oppLeft(p) <= today() ? 'Opportunity wage ended: pay $7.25 now' : 'Opportunity wage until '+fmtDay(addDays(oppLeft(p), -1))) : null,
          // Wave 6 (zv296): a manager does not set their own pay; the owner does. p30: nor another manager's (the server keeps them too).
          S().tier !== 'owner' && (MGR.includes(p.tier) || (me && me.id === p.id)) ? (p.tier === 'owner' ? null : h('span',{class:'small muted paymgr'},'Only the owner changes '+(MGR.includes(p.tier) ? 'a '+A.tierName(p.tier).toLowerCase()+'\'s' : 'your own')+' pay.'))
          : p.tier !== 'owner' ? h('button',{class:'btn quiet sm',type:'button','aria-label':(rateOf(p) ? 'Change pay for ' : 'Set pay for ')+bareN(p.n),onclick:e => {
            const row = e.currentTarget.closest('.item'), was = row.querySelector('.paybox'); if (was) return was.querySelector('input').focus();
            const b = payBox(p); row.append(b); b.querySelector('input').focus(); }}, rateOf(p) ? 'Change pay' : 'Set pay') : null,
          p.tier === 'owner' || (me && me.id === p.id) || p.leaving ? null : h('button',{class:'btn quiet sm rolebtn',type:'button','aria-label':'Change role for '+bareN(p.n),onclick:e => {
            const row = e.currentTarget.closest('.item'), was = row.querySelector('.rolebox'); if (was) return was.remove(); row.append(roleBox(p)); }}, 'Change role'),
          // not on your own row, the last owner's, or someone already leaving (wave 2, zv264)
          p.leaving || (me && me.id === p.id) || cantLeave(p, logins) ? null : h('button',{class:'btn quiet sm leftbtn',type:'button','aria-label':'This person left: '+bareN(p.n),onclick:e => leaveForm(p, logins, e.target.closest('.item'))},'This person left'))))),
        gone.length ? h('details',{class:'goneppl'}, h('summary',null,'People who left ('+gone.length+')'), h('div',{class:'list'}, gone.map(p => h('div',{class:'item gone'},
          h('b',null,p.n), h('span',{class:'chip grey'},'Left '+A.fmtDate(p.left)),
          h('span',{class:'small muted'}, p.loginOff ? 'Login, phone clock-in and PIN are off. Past hours and pay are kept.' : 'Phone clock-in and PIN are off. Past hours and pay are kept.'),
          !p.loginOff && payOf(p).wasEmail ? h('p',{class:'small loginstillon'}, h('span',{class:'chip amber'},'Login still on'), payOf(p).endLogin ? (A.loginRole === 'owner' ? ' Not done yet: the app tries again every minute while it is open. ' : ' Not done yet: it ends the next time the owner opens the app. ') : ' ', h('a',{href:'#/logins'},'Remove '+payOf(p).wasEmail+' under Team logins')) : null,
          h('div',{class:'row'}, h('a',{class:'btn ghost sm',href:'#/access/leave-'+leaveSlug(p.n)},'Leaving checklist'), h('button',{class:'btn quiet sm undoleft',type:'button',onclick:() => undoLeft(p)},'Undo: '+p.n.replace(' (sample)','')+' did not leave')))))) : null));
      const ferr = h('p',{class:'msg err small adderr',role:'alert',hidden:true});
      // Wave 7: a manager sees who waits for the owner's OK.
      const waits = teamAsks().filter(o => o.kind === 'add' && !o.done);
      if (waits.length && S().tier !== 'owner') v.append(h('div',{class:'card soft teamwait'}, h('b',null,'Waiting for the owner\'s OK'),
        h('p',{class:'small'}, 'Not on the team yet, so no clock-in or shifts. Ask '+ownerNm()+' to open Asked of you in the app and tap "OK it". One tap, and they are on.'),
        h('ul',{class:'list'}, waits.map(o => h('li',null, o.t)))));
      // Wave 8 (zv319 #5, zv315 #8): a redraw (a row's PIN or Under 16, or the slow invite after Add) emptied what was
      // typed here, all but the box in use. It stays until that person is added (the PIN is never kept).
      const typer = (A.me && A.me()) || S().tier; if (addFor !== typer){ addDrop(); addFor = typer; }
      const kept = el => { const k = el.name, cb = el.type === 'checkbox';
        if (addDraft[k] != null){ if (cb) el.checked = addDraft[k]; else el.value = addDraft[k]; }
        const put = () => { addDraft[k] = cb ? el.checked : el.value; }; el.addEventListener('input', put); el.addEventListener('change', put); return el; };
      const f = h('form',{class:'card grid addperson','data-ownmsg':''}, h('h2',null,'Add someone'),
        h('label',{class:'f'},'Name', kept(h('input',{type:'text',name:'n',maxlength:'40',required:true}))),
        // Wave 6 (zv296): nobody adds someone above their own level.
        h('label',{class:'f'},'Role', kept(h('select',{name:'tier'}, roleChoices().filter(([t]) => (A.RANK[t] || 1) <= (A.RANK[S().tier] || 1)).map(([t, w]) => h('option',{value:w === A.tierName(t) ? t : t+'|'+w},w))))),
        // Wave 8 (zv322 #5): "Under 16" was only on the row after adding.
        h('label',{class:'checkrow'}, kept(h('input',{type:'checkbox',name:'u16',onchange:e => { if (e.target.checked && f.elements.a1617.checked){ f.elements.a1617.checked = false; f.elements.a1617.dispatchEvent(new Event('change')); } }})), 'Under 16 (the schedule keeps to the hour limits for young workers)'),
        h('label',{class:'checkrow'}, kept(h('input',{type:'checkbox',name:'a1617',onchange:e => { if (e.target.checked && f.elements.u16.checked){ f.elements.u16.checked = false; f.elements.u16.dispatchEvent(new Event('change')); } }})), '16 or 17 (we note it; check '+(A.teenRule ? A.teenRule().nm : 'your state')+'\'s rules for that age)', A.teenLink ? h('span',{class:'small',style:'display:block'}, A.teenLink()) : null),
        h('label',{class:'f'},'Hourly pay ($)', kept(h('input',{type:'text',name:'rate',inputmode:'decimal'}))),
        S().tier === 'owner' && A.taxState && !A.taxState().picked ? h('p',{class:'small muted askstate'}, 'The minimum wage depends on your state. ', h('a',{href:'#/bizinfo'}, 'Tell us your state ›')) : null,
        h('label',{class:'f'},'First day (optional)', kept(h('input',{type:'date',name:'start'}))),
        h('label',{class:'f'}, S().tier !== 'owner' && onServer() ? 'Their email (optional). '+ownerNm().replace(/^the/, 'The')+' OKs their login first; then the app emails them an invite. Until then they clock in with their PIN on the store tablet.' : 'Their email (the app makes their login and emails them an invite, so they clock in with one tap on their own phone and see their own hours and pay)', kept(h('input',{type:'email',name:'em',maxlength:'120',autocomplete:'off',list:'teamLogins'}))),
        logins && logins.length ? h('datalist',{id:'teamLogins'}, logins.filter(m => !linkedTo(m.email)).map(m => h('option',{value:m.email}, m.name || ''))) : null,
        h('label',{class:'f'},'Their phone (optional; managers and the owner see it, to call or text about a shift)', kept(h('input',{type:'tel',name:'ph',maxlength:'40',autocomplete:'off'}))),
        h('label',{class:'f'},'PIN (needed: 4 to 6 digits they pick)', h('input',{type:'password',name:'pin',inputmode:'numeric',pattern:'\\d{4,6}',autocomplete:'off',required:true,value:addPin,oninput:e => { addPin = e.target.value; }})),
        S().tier !== 'owner' ? h('p',{class:'small muted hiresay'}, (topRate() ? 'Pay up to '+money(topRate())+'/h: they join right away. Higher pay' : hireTop() == null && !staffPaid().length ? 'No staff pay is set yet, so anyone with pay' : 'Anyone with pay')+', or a new manager, waits for '+ownerNm()+' to OK it.') : null,
        ferr, h('button',{class:'btn',type:'submit'},'Add to team'));
      // Wave 7 (zv305 #6): a bad email stopped Add to team with no word. Say which box is wrong.
      // w33 (a01): said once, above Add to team (a toast and "Not saved" too made it three times)
      const bad = t => { ferr.textContent = t; ferr.hidden = false; };
      let said = false;
      f.addEventListener('invalid', e => { if (said) return; said = true; setTimeout(() => { said = false; });
        const n = e.target.name; bad(n === 'em' ? 'That email does not look right. Fix it, or leave it empty.' : n === 'pin' ? 'The PIN needs 4 to 6 digits.' : n === 'n' ? 'Type their name.' : 'Check the '+(n === 'rate' ? 'pay' : 'first day')+' box.'); }, true);
      f.addEventListener('submit', async e => { e.preventDefault(); ferr.hidden = true; const d = new FormData(f), sent = Object.assign({}, addDraft);
        // what was typed after Add was tapped stays for the next person
        // Wave 11 (zv346 #2): the age boxes belong to the person just added, so they always clear
        const done = () => { Object.keys(sent).forEach(k => { if (addDraft[k] === sent[k]) delete addDraft[k]; }); delete addDraft.u16; delete addDraft.a1617; };
        const [tier0, ...word0] = String(d.get('tier')).split('|'), np = {id:uid(), n:String(d.get('n')).trim(), tier:tier0};
        if (word0.length) np.role = word0.join('|');
        // Shifts and hours are kept under the name: a second "Sam" got the first Sam's hours and pay (stress test, Dec 24).
        if (!np.n) return bad('Type their name.');
        if (nameTaken(np.n)) return bad('There is already a '+np.n+' on the team. Add a last initial, like "'+np.n+' B", so their hours and pay stay apart.');
        if (d.get('u16') && np.tier !== 'owner') np.under16 = true;
        else if (d.get('a1617') && np.tier !== 'owner') np.band = '16-17';
        if (/^\d{4}-\d\d-\d\d$/.test(String(d.get('start') || ''))) np.start = String(d.get('start'));
        const em = String(d.get('em')||'').trim().toLowerCase();
        if (em && !EMAIL.test(em)) return bad('That email does not look right. Fix it, or leave it empty.');
        if (em && linkedTo(em)) return bad(em+' is already linked to '+linkedTo(em).n);
        // Dec 27 (a03): pay that can't be read stops here, with the boxes kept (it used to save as no pay)
        const typed = A.amt(d.get('rate')), rate = typed || 0; // empty: no pay yet
        if (Number.isNaN(typed) || rate < 0) return bad('Type the pay as a number, like 16.50, or leave it empty.');
        const r = await setPin(np, String(d.get('pin'))); if (r !== 'ok') return bad(r === 'taken' ? 'That PIN is in use. Pick another one.' : r);
        np.added = {by:(A.me && A.me()) || S().tier, at:new Date().toISOString()}; // wave 7: for the Changes list
        // Wave 7 (zv305 #2): a manager added a copy of themselves at $40/h. A new manager, or pay above the top staff
        // rate, waits for the owner's OK; the owner hears about anyone a manager adds.
        const ph = String(d.get('ph') || '').trim();
        const nm = np.n.replace(' (sample)',''), ok = payOk(rate, nm, np.start);
        if (!ok) return bad('Change the pay, then tap Add to team.');
        const what = nm+' as '+roleOf(np)+(rate ? ' at '+money(rate)+'/h' : '');
        if (S().tier !== 'owner' && (MGR.includes(np.tier) || rate > topRate())){
          teamNote('Add '+what+'? Asked by '+(A.me ? A.me() : 'a manager').replace(' (sample)','')+'.', Object.assign({kind:'add', np, rate, em, opp:ok.opp}, ph ? {ph} : {}));
          A.save(); done(); A.route(); const top = topRate(), ow = ownerNm();
          return toast(nm+' is not on the team yet. '+ow.charAt(0).toUpperCase()+ow.slice(1)+' has to OK it first: '+(MGR.includes(np.tier) ? 'a new manager always needs that' : top ? money(rate)+'/h is more than the '+money(top)+'/h you can offer without asking' : hireTop() == null && !staffPaid().length ? 'no staff pay is set yet' : 'that goes for anyone with pay')+'. We sent it. They tap "OK it" under Asked of you.'); }
        team().push(np);
        setRate(np, rate, ok); if (em) setPay(np, 'email', em); addPin = ''; setPhone(np, ph);
        const askIt = S().tier !== 'owner' && em && onServer() && !(logins || []).some(m => String(m.email).toLowerCase() === em);
        if (askIt) askLogin(np, em, true); else if (S().tier !== 'owner') teamNote(what+' was added to the team.');
        A.save();
        let L; try { L = askIt ? {msg:' We asked '+ownerNm()+' to OK the login. The invite goes out when they do. Until then '+nm+' clocks in with their PIN on the store tablet.'} : await loginFor(np, em, logins); } catch(e2){ L = {msg:' Their login was not made ('+((e2 && e2.message) || e2)+'). Try again under Team logins.'}; }
        done(); A.route(); toast('Added '+nm+(rateOf(np) ? ', '+money(rateOf(np))+'/h' : '')+'.'+L.msg);
        if (L.trouble && A.showInviteTrouble) A.showInviteTrouble(L.trouble.email, L.trouble.name); });
      v.append(f);
      if (addJump){ addJump = false; f.querySelector('h2').after(h('p',{class:'msg small fromhire'}, jumpSay || 'From hiring: check the boxes, give them a PIN, then tap Add to team.')); setTimeout(() => { f.scrollIntoView({block:'start'}); f.elements.pin.focus({preventScroll:true}); }, 60); }
      v.append(h('div',{class:'card'}, h('h2',null,'Store tablet locked?'),
        h('p',{class:'small muted'},'After 5 wrong PINs for one name, that name waits 15 minutes, longer each time after. Everyone else can still tap in. After 5 typed with no name picked, PINs with no name wait a few minutes; names still work. After 15 in all, the whole tablet waits. '+(onServer() ? 'PINs are checked by the server and nobody can read them, not even you.' : 'In this test version, the count is kept in this browser.')),
        h('button',{class:'btn quiet sm',type:'button',onclick:async()=>{ if (!onServer()){ delete X().pinMiss; A.save(); return toast('Unlocked'); }
          const r = await A.sb.rpc('clear_pin_locks'); toast(r.error ? r.error.message : 'Unlocked'); }},'Unlock PIN entry')));
    });
  }

  // ---------- store mode: shared tablet, PIN pad, clock in and out, checklist ----------
  function setKiosk(on){ if (on && !opts().tabletSet){ opts().tabletSet = A.isoDay(new Date()); A.save(); } try { on ? localStorage.setItem('shop-steady-kiosk', S().site) : localStorage.removeItem('shop-steady-kiosk'); } catch(e){} document.body.classList.toggle('kiosk', !!on); }
  const kioskOn = () => { try { return !!localStorage.getItem('shop-steady-kiosk'); } catch(e){ return false; } };
  function pinPad(onDone, label){
    let val = '';
    const out = h('div',{class:'pinout','aria-live':'polite'}, '');
    const show = () => { out.textContent = val ? '•'.repeat(val.length) : label; };
    // fixw34 (anchor 22, a10): someone typing while the names push the keys down: taps just after that are not taken
    let still = 0, last = 0;
    const press = k => { if (Date.now() < still) return; last = Date.now(); if (k === 'clear') val = ''; else if (k === 'ok'){ const x = val; val = ''; show(); return onDone(x); } else if (val.length < 6) val += k; show(); };
    show();
    const keys = ['1','2','3','4','5','6','7','8','9','clear','0','ok'];
    const pad = h('div',{class:'pinpad'}, out, h('div',{class:'pinkeys'}, keys.map(k => h('button',{class:'btn '+(k==='ok'?'':'ghost'),type:'button','aria-label':k==='clear'?'Clear':k==='ok'?'Enter':k,onclick:()=>press(k)}, k==='clear'?'Clear':k==='ok'?'Enter':k))));
    pad.setLabel = t => { label = t; val = ''; show(); }; // Who's working: the name tapped (wave 6)
    pad.pause = ms => { if (Date.now() - last < 3000) still = Date.now() + ms; }; // only while typing
    return pad;
  }
  function today(){ return isoDay(new Date()); }
  // Photos: taken with the device camera, shrunk to about 100 KB, kept with the checklist record as evidence.
  // camera on a phone or tablet, photo picker on a computer; null if cancelled (scan.js)
  function takePhoto(){ return A.scanner.photo({max:900, quality:0.7}); }
  // A report that a step wasn't done: a photo keeps it from becoming one person's word against another's.
  // Wave 2 (zv267): the camera opened by itself on Send, with no photo field to see, and after "Report sent" the report
  // was nowhere to be found. The photo is its own button now, the message says where it went, and the sender's
  // reports are listed with their status under I need the owner (A.myReports).
  async function reportNotDone(task, who, note, photo){
    // A photo helps, but some problems have nothing to photograph (a missing key or code): round 4 bots were stuck.
    if (!photo && !String(note || '').trim()) return toast('Add a photo, or write what happened, and send again'), false;
    note = String(note || '').slice(0,300);
    X().reports = X().reports || [];
    X().reports.unshift({id:uid(), site:S().site, date:today(), task, by:who || A.me(), me:A.me(), at:new Date().toISOString(), photo:photo || null, note, status:'open'});
    if (A.pushOut) A.pushOut('reports', 'Step not done', String(task).slice(0, 120), '#/checklists');
    if (X().reports.length > 60) X().reports.length = 60; // keeps this browser's storage small until photos move to the database
    A.save(); toast('Sent. Managers see it on the checklist page, the owner in their Inbox. Find it again under I need the owner > My reports.'); A.route();
    return true;
  }
  A.myReports = () => (X().reports || []).filter(r => r.site === S().site && (r.me ? r.me === A.me() : r.by === A.me()));
  // Wave 3 (zv274): a broken shelf had to go in as a "question" and then sat under My questions as Waiting. "Something
  // broke" sends it as a repair (what, where, an optional photo) in the same report list: the owner sees it in the
  // Inbox and on the checklist page, the sender under I need the owner > My reports with its status.
  A.reportRepair = (what, where, photo) => {
    what = String(what || '').trim().slice(0, 200); where = String(where || '').trim().slice(0, 100);
    if (!what) return toast('Write what broke first.'), false;
    X().reports = X().reports || [];
    X().reports.unshift({id:uid(), site:S().site, date:today(), kind:'repair', task:'Repair: '+what, where, by:A.me(), me:A.me(), at:new Date().toISOString(), photo:photo || null, note:where ? 'Where: '+where : '', status:'open'});
    if (A.pushOut) A.pushOut('reports', 'Something broke', what.slice(0, 120)+(where ? ' ('+where.slice(0, 40)+')' : ''), '#/checklists');
    if (X().reports.length > 60) X().reports.length = 60;
    A.save(); toast('Sent to the owner as a repair. Find it under I need the owner > My reports.'); A.route();
    return true;
  };
  A.brokeCard = open => {
    const what = h('input',{type:'text',maxlength:'200',placeholder:'e.g. The shelf by the door fell down'}),
      where = h('input',{type:'text',maxlength:'100',placeholder:'e.g. Front, by the kids\' books'});
    let photo = null;
    const photoBtn = h('button',{class:'btn ghost sm',type:'button',onclick:async () => { const p = await takePhoto(); if (p){ photo = p; photoBtn.textContent = '📷 Photo added ✓ (tap to retake)'; } }},'📷 Add a photo (optional)');
    return h('details',{class:'card brokecard',open:open || null}, h('summary',null, h('b',null,'🔧 Something broke')),
      h('p',{class:'small muted'},'It goes to the owner as a repair. Unsafe? Keep people away from it first.'),
      h('label',{class:'f'},'What broke?', what), h('label',{class:'f'},'Where?', where), h('div',{class:'row'}, photoBtn),
      h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:() => A.reportRepair(what.value, where.value, photo)},'Send the repair')));
  };
  // Wave 3 (zv275): the "Close the store" card is for whoever closes today: on the clock now, or a shift today that
  // runs to within an hour of closing time (to closing time or later when the hours aren't written down).
  A.closingToday = () => {
    if (!(S().shifts && S().shifts.v === 1)) return true;
    const per = mePerson(); if (per && openPunch(per)) return true;
    const hr = A.handbook && A.handbook.todayHours && A.handbook.todayHours(), now = new Date(), m = now.getHours()*60 + now.getMinutes();
    return sched().some(x => x.who === meName() && x.date === today() && (hr && hr.close != null ? tmin(x.end) >= hr.close - 60 : tmin(x.end) >= m));
  };
  // Today's checklist, one part at a time: opening until 2 PM, then closing (the other part is one tap away).
  // Each step is one big row to tap. Anything wrong goes through one "Something's wrong" button, with a photo.
  const partNow = () => new Date().getHours() < 14 ? 'open' : 'close';
  let partPick = null; // this screen only, never saved
  let clJump = '', clJumpAt = 0; // w30: the #/checklists/open visit already scrolled to its list (cleared when the page changes)
  window.addEventListener('hashchange', () => { if (clJump && location.hash !== clJump) clJump = ''; });
  A.closingPicked = () => partPick === 'close'; // Dec 27 anchor 13 (a10): the drawer leads with the closing count (till.js)
  A.closesTonight = name => { const p = person(name); return !!p && closesTonight(p); }; // fixw33: the drawer folds the count-in for tonight's closer
  let addOn = () => {}; // w25: tick a day in Add a shift and go there (set when Schedule draws)
  let openOn = null, moreOn = false; // w27: the day Add a shift is open under, until a save or Close (moreOn: its day boxes shown)
  let lastShift = {}; // the shift just added (or picked in the form), so adding a week of similar shifts is quick (this screen only)
  // p2 (p07): in Expert the form keeps the last Who, Start and End after a save (the button names who); New starts empty
  const keepNext = L => A.expertOn && A.expertOn() && L.was ? Object.assign(L, {start:L.was.start, end:L.was.end, who:L.was.who, was:null}) : L;
  const ownTag = n => /owner/i.test(n) ? ' (no wage)' : ' (owner, no wage)';
  let savedNote = '', savedWho = null; // "Saved: who, day, time" shown once in the form after an add (and who it was for)
  const PARTS = {open:'Opening', close:'Closing'};
  let tickQ = Promise.resolve(); // ticks tapped fast run in order, one at a time
  // Round 56 (zv261, council r119 #13): a step that names a screen opens it (first one this person can open).
  const STEP_GO = [[/cash drawer|count the (cash )?drawer/i, ['till']], [/special.order|\bholds?\b|pickup/i, ['pickup']], [/\bmessages\b|\bnotes from the last shift/i, ['handoff']],
    [/online orders/i, ['pickup']], [/reorder|sold out|low stock|low supplies|running low/i, ['out']], [/\bclock (in|out)\b/i, ['clock']]];
  const stepLinks = task => { const vs = [];
    STEP_GO.forEach(([re, opts]) => { if (!re.test(task)) return; const v = opts.find(k => A.VIEWS[k] && A.viewOn(k) && !(k === 'clock' && /^#\/(clock|kiosk)/.test(location.hash))); if (v && !vs.includes(v)) vs.push(v); });
    // Dec 27 anchor 11 (a12): "Check messages" is for reading the last shift's note, not writing one
    return vs.map(v => v === 'handoff' ? h('a',{class:'small cl-go',href:'#/handoff/read',onclick:e => e.stopPropagation()},' Notes from the last shift ›')
      // w28 (a10, a12): the closing drawer step opens the count-out, unfolded
      : h('a',{class:'small cl-go',href:'#/'+(v === 'clock' && kioskOn() ? 'kiosk' : v)+(v === 'till' && /\bout\b/i.test(task) ? '/out' : ''),onclick:e => e.stopPropagation()},' '+A.VIEWS[v].t+' ›')); };
  const clockAsked = {}; // one clock-in reminder per checklist day on this device (kept for the tab, so a reload doesn't ask again)
  const askOnce = key => { let was = clockAsked[key]; try { was = was || sessionStorage.getItem('ss-clockasked:'+key) === '1'; sessionStorage.setItem('ss-clockasked:'+key, '1'); } catch(e){} clockAsked[key] = true; return !was; };
  const onClockAs = who => punches().some(p => !p.out && A.samePerson(whoOf(S().site, p), who));
  // A store that doesn't count a drawer never sees those steps. Ticks are kept by a step's place in the list, so a step is
  // passed over, not taken out: turning the drawer back on brings it back, and today's other ticks stay put.
  const DRAWER_STEP = /\b(count|balance)\b.*\b(drawer|till)\b/i;
  // Quick close (till.js): nobody counts the drawer in, so only that step goes.
  const stepOff = t => DRAWER_STEP.test(t) && (!A.drawerOn() || (!!A.tillQuick && A.tillQuick() && /\bin\b/i.test(t) && !/\bout\b/i.test(t)));
  // Each tick keeps the words of its step (t). It used to be found by its place in the list alone, so adding a step in the
  // morning moved everyone's ticks down one, under their names (stress test, Dec 24). '' = not ticked.
  function tickId(done, part, i){ const L = lists()[part] || [], at = done[part+i];
    if (at && (!at.t || at.t === L[i])) return part+i;
    return Object.keys(done).find(k => k !== part+i && k.startsWith(part) && done[k] && done[k].t === L[i] && !(L[+k.slice(part.length)] === L[i])) || ''; }
  const freeId = (done, part, i) => { let n = i; while (done[part+n]) n += 1000; return part+n; }; // its place, or a free one when an older step's tick sits there
  function checkCount(part){ const done = (X().checks[S().site+':'+today()]) || {}, L = lists()[part] || [];
    return {done:L.filter((t,i) => !stepOff(t) && !ownStep(t) && tickId(done, part, i)).length, total:L.filter(t => !stepOff(t) && !ownStep(t)).length}; }
  // "Opening alone": where the key is, the alarm panel, who to text. Round 4 bots (5 of 8) got stuck at the very first
  // step because "a shift lead gives you the code" assumes a shift lead. The code itself is never kept here: it goes in Door codes (doors.js).
  // Not every store has an alarm, so the fields say "if any".
  const OPEN_F = [['key','How you get in: which door, key or door code (where the key is, or who has it)'],['panel','Alarm: where the panel is and how many seconds you have, or "No alarm"'],
    ['code','How you get any code (never the code itself here: it goes in Door codes)'],['text','Who to text if something is wrong, and their number'],
    ['water','Where the water shuts off (the main valve), if a pipe breaks or a toilet runs over'],
    ['solo','If you can\'t get in (or an alarm goes off)']];
  const OPEN_MUST = OPEN_F.filter(([k]) => k !== 'water'); // the water line alone does not get anyone in
  // Wave 10 (zv336 #4): on the store tablet with nobody tapped in, a customer at the counter could read the owner's and
  // managers' cell numbers. They show once someone taps their name and PIN.
  const pinHide = () => !!(A.sharedTablet && A.sharedTablet() && !A.whoNow());
  A.pinHideNote = () => h('p',{class:'small muted pinhid'}, 'Who to text: their numbers show after you tap your name and PIN. ', h('a',{href:'#/kiosk'},'Tap in ›'));
  function openingAlone(){
    const all = X().openNote = X().openNote || {}, n = all[S().site] || {}, has = OPEN_MUST.some(([k]) => n[k]), hid = pinHide() && !!n.text;
    // w30 (a08): not filled in, staff read the box's prompts as if they were answers. The summary says so even folded,
    // with the owner's emergency number when the owner gave one for staff (I'm away), never to a tablet nobody tapped in on.
    const own0 = S().tier === 'owner', ph = !pinHide() && ((((S().handbook || {})[S().site] || {}).away || {}).phone || '').trim();
    const box = h('details',{class:'card soft openalone',open:!has || null}, h('summary',null, h('b',null,'🔑 Opening alone'),
      !has && !own0 ? h('span',{class:'small notfilledsum'},' · Not filled in yet: call the owner'+(ph ? ' at '+ph : '')+'.') : null));
    if (has) box.append(h('dl',{class:'small'}, OPEN_F.filter(([k]) => n[k] && !(hid && k === 'text')).flatMap(([k, t]) => [h('dt',null,t), h('dd',null,n[k])])), hid ? A.pinHideNote() : h('p',{class:'small muted'},'For staff only: never give these numbers to customers.'));
    // w24 (a08): a manager read the empty boxes' labels ("How you get in: which door…") as the steps. Not the owner: it
    // says it is not filled in yet and whom to ask, and the boxes fold under "Fill it in yourself".
    const own = S().tier === 'owner', ownerNm = (team().find(p => p.tier === 'owner') || {}).n, ask = ownerNm && !/^(the )?owner$/i.test(bareN(ownerNm).trim()) ? bareN(ownerNm) : 'the owner';
    if (!has) box.append(h('p',{class:'small notfilled'}, own ? 'Write this once so anyone can open alone: how they get in (key or door code), any alarm, how they get the code, who to text.'
      : bossHere() ? 'The owner hasn\'t filled this in yet. Ask '+ask+'.' : 'The owner hasn\'t filled this in yet. Ask '+ask+'. Don\'t open alone without it: text the owner or a manager now, and tap "I need the owner" so it gets written down.'));
    if (A.VIEWS.doors && A.viewOn('doors')) box.append(h('p',null, h('a',{class:'btn ghost sm doorslink',href:'#/doors'},'🔑 Forgot the code? Door codes')));
    { const o = !pinHide() && phoneOnly('Change these'); if (o) box.append(o); }
    if (isMgr() && !pinHide()){ const ins = OPEN_F.map(([k, t]) => h('label',{class:'f'}, t, h('input',{maxlength:'200',value:n[k] || ''}))), save = h('button',{class:'btn sm',type:'button',onclick:() => { all[S().site] = Object.fromEntries(OPEN_F.map(([k], i) => [k, ins[i].querySelector('input').value.trim()]));
        if (/\b\d{4,}\b/.test(all[S().site].code)) { all[S().site].code = ''; toast('Saved, but not the code itself: that goes in Door codes.'); } else toast('Saved. Everyone opening sees it here.'); A.save(); A.route(); }}, 'Save');
      if (own) box.append(...ins, save); else box.append(h('details',{class:'small fillalone'}, h('summary',null, has ? 'Change these' : 'Fill it in yourself'), ...ins, save));
    } else if (A.ownerAsk) box.append(h('button',{class:'btn quiet sm',type:'button',onclick:() => A.ownerAsk('Opening alone: how do I get in (key or door code), is there an alarm, and who do I text?')}, '🙋 I need the owner'));
    return box;
  }
  // Wave 5 (zv293 #5): "No PIN needed" above "or tap your PIN on the store tablet". The step says what this device does.
  const PINSTEP = /\s*\(or tap your PIN on the store tablet\)/i;
  // fixw38 (anchor 26, a10): "doors locked" came before Clock out, so a tick there came before the lock. It says when.
  const LOCKUP = /^lights off\b.*\bdoors? locked\b/i;
  const stepText = t => LOCKUP.test(t) && !/\btick\b/i.test(t) ? t+'. Tick it as you lock up.' : !PINSTEP.test(t) ? t : sharedDevice() ? t.replace(/^Clock in on Today\s*\(or tap your PIN on the store tablet\)/i, 'Clock in with your PIN').replace(PINSTEP, ' (with your PIN)')
    : myClockOn() ? t.replace(PINSTEP, '') : t;
  // Dec 27 (a10): at closing nobody saw that a coworker who had gone home was still on the clock. The closer can't clock
  // anyone else out; one tap tells the owner, who sets the real time on Timesheets.
  const goneSent = {};
  // Dec 27 anchor 8 (a10): it shows at the closer's Clock out too (tablet card, phone card, the checklist step), as
  // "Still on the clock: Sam". "Sam left" asks about when, and that time goes to the owner with the TIME FIX.
  // Dec 27 anchor 10 (a10, 4 rounds): the closer on the tablet was never told: Sam's open clock-in was from yesterday, and
  // only today's counted. Any open clock-in of someone else shows; an old one says its day and goes to the owner in one tap.
  // Dec 27 anchor 12 (a10, a12): once sent, it was the same big warning on every redraw, and the redraw took away the
  // "Clock out now (PIN)" box. Sent now shrinks to one quiet line, in place, with no redraw.
  // Dec 27 (a10, a12): an old clock-in told to the owner reads the same for everyone, with no name.
  const sentLine = (n, p) => h('p',{class:'small stillsent'}, p && staleOpen(p) ? 'Someone is still clocked in from '+(dayOf(p.in) === today() ? 'earlier today' : dayOf(p.in) === addDays(today(), -1) ? 'yesterday' : 'an earlier day')+'; the owner has been told.' : n+'\'s clock-in: sent to the owner ✓');
  // Dec 27 (a10, a12): an old clock-in not told yet showed as the big warning on every screen. The big one shows for
  // the first 15 minutes this person sees it; after that it is one quiet line, still with Tell the owner.
  const STILLKEY = 'ss-stillseen';
  const stillQuiet = (who, p) => { if (!staleOpen(p)) return false; const k = String(who || '')+'|'+p.id;
    try { const m = JSON.parse(localStorage.getItem(STILLKEY) || '{}') || {};
      if (!m[k]){ Object.keys(m).forEach(x => { if (Date.now() - m[x] > 2 * 864e5) delete m[x]; }); m[k] = Date.now(); localStorage.setItem(STILLKEY, JSON.stringify(m)); return false; }
      return Date.now() - m[k] > 15 * 6e4; } catch(e){ return false; } };
  // Dec 27 anchor 18 (a10, a12): front desk saw a coworker's name and day ("Still on the clock: Sam (since Sat …)").
  // For them an old clock-in is one line with no name or time, and the owner is told once, by itself (no button).
  // Managers and the owner keep the details. The note is kept off the sender's own My questions (a.auto).
  const autoTold = {};
  const autoTell = (p, n, who) => { if (autoTold[p.id] || !A.knowAsk) return; autoTold[p.id] = true;
    if (A.knowAsksAbout && A.knowAsksAbout(a => a.stillPid === p.id).length) return;
    const q = 'TIME FIX: '+n+'\'s clock-in from '+sinceText(p)+' is still open. Seen by '+String(who || 'the closer').replace(' (sample)','')+' (told by the app). Please add their end time.';
    A.knowAsk(q, {auto:true, stillPid:p.id}); if (A.pushOut) A.pushOut('ownerq', 'A question for the owner', q.slice(0, 120), '#/teach'); };
  function stillOn(who){
    let L = punches().filter(p => !p.out && p.in && !A.samePerson(whoOf(S().site, p), who));
    // Round 4 (omar): "Did Kit leave?" in the middle of Kit's shift. Someone planned to work later today is asked about after that.
    { const d = new Date(), m = d.getHours()*60 + d.getMinutes(); L = L.filter(p => staleOpen(p) || !sched().some(s => s.date === today() && s.who && A.samePerson(s.who, whoOf(S().site, p)) && (tmin(s.end) > m || tmin(s.end) <= tmin(s.start)))); }
    if (!L.length) return null;
    const nm = p => whoOf(S().site, p).replace(' (sample)','');
    // fixp14 (p32): front desk and leads no longer see even the no-name line ("noise on a hard day"); the owner is still
    // told once, by itself. Managers and the owner keep the details.
    if (!isMgr()){ const old = L.filter(staleOpen); if (old.length){ old.forEach(p => autoTell(p, nm(p), who)); L = L.filter(p => !staleOpen(p)); }
      if (!L.length) return null; }
    const told = p => staleOpen(p) && A.knowAsksAbout && A.knowAsksAbout(a => !a.done && String(a.q || '').includes(nm(p)+'\'s clock-in from '+sinceText(p))).length;
    const isSent = p => !!(goneSent[p.id] || told(p));
    if (L.every(isSent)) return h('div',{class:'stillon stillsentall'}, L.map(p => sentLine(nm(p), p)));
    const quiet = L.every(p => isSent(p) || stillQuiet(who, p));
    const box = h('div',{class:quiet ? 'stillon stillquiet small' : 'msg warn stillon',role:'status'});
    const sent = (p, row) => { goneSent[p.id] = true; row.replaceWith(sentLine(nm(p), p));
      if (L.every(isSent)){ box.className = 'stillon stillsentall'; box.removeAttribute('role'); const ft = box.querySelector('.stillfoot'); if (ft) ft.remove(); } };
    // fixw37 (anchor 25, a08): a manager read "You can't clock someone else out. Tell the owner" next to a Fix it that
    // let them fix it. Managers get one message: fix it on Timesheets (the scheduled end or usual time shows there).
    const fixer = isMgr() && (!A.viewOn || A.viewOn('timesheets'));
    box.append(...L.map(p => { const n = nm(p), f = n.split(' ')[0], old = staleOpen(p);
      if (isSent(p)) return sentLine(n, p);
      const row = h('p',null, h('b',null,'Still on the clock: '+n), ' (since '+sinceText(p)+'). '+(old ? quiet ? '' : 'That clock-in was never closed. ' : 'Did '+f+' leave? '));
      if (fixer) row.append(h('button',{class:'btn sm stillfix',type:'button',onclick:() => A.fixPunch(p.id)}, 'Fix '+f+'\'s clock-out ›'));
      else if (old) row.append(h('button',{class:'btn sm stillgone',type:'button',onclick:() => {
        const q = 'TIME FIX: '+n+'\'s clock-in from '+sinceText(p)+' is still open at closing today, and '+f+' is not here. Told by '+String(who || 'the closer').replace(' (sample)','')+'. Please add their end time.';
        if (A.ownerAsk && A.ownerAsk(q)) sent(p, row); }}, 'Tell the owner'));
      else row.append(h('button',{class:'btn sm stillgone',type:'button',onclick:e => { const d = new Date(), t = h('input',{type:'time',value:String(d.getHours()).padStart(2, '0')+':'+String(d.getMinutes()).padStart(2, '0')});
        const send = () => { const [hh, mm] = (t.value || '').split(':').map(Number); if (isNaN(hh)) return toast('Pick about when '+f+' left.'); const at = new Date(); at.setHours(hh, mm || 0, 0, 0);
          const q = 'TIME FIX: '+n+' is still clocked in at closing (since '+clockT(p.in)+'), but has gone home. '+f+' left at about '+clockT(at.toISOString())+'. Told by '+String(who || 'the closer').replace(' (sample)','')+'. Please add their end time.';
          if (A.ownerAsk && A.ownerAsk(q)) sent(p, row); };
        e.currentTarget.replaceWith(h('span',{class:'row stillwhen'}, h('label',{class:'f small'}, 'About when did '+f+' leave?', t), h('button',{class:'btn sm',type:'button',onclick:send},'Send to the owner'))); t.focus(); }}, f+' left: tell the owner when'));
      return row; }), quiet ? '' : h('p',{class:'small muted stillfoot'}, fixer ? 'You can fix it on Timesheets. Still here? Remind them to clock out.' : 'You can\'t clock someone else out. Still here? Remind them to clock out.'));
    return box;
  }
  // Dec 27 (a10): taking off a step someone else ticked needs their PIN or a manager's. done(name) runs once it matches.
  function offAsk(row, was, done){ const n = shownName(was.by), f = n.split(' ')[0];
    pinAsk(row, was.by, [h('b',null, n+' ticked this.'), ' To untick it, '+f+' or a manager types their PIN.'], 'PIN to untick', done); }
  // A PIN box under row: the PIN of `who` or of a manager or the owner. done(name) runs once it matches.
  // Dec 27 anchor 14 (a10): the drawer's recount on the store tablet asks for it too (A.pinAsk).
  // Anchor 20 (a10): who = null takes a manager's or the owner's PIN only.
  function pinAsk(row, who, say, label, done){
    // fixw37 (a10): a second tap with the box already open said nothing: point to it
    const nx = row.nextElementSibling; if (nx && nx.classList.contains('cl-offask')){ nx.scrollIntoView({block:'nearest'}); return toast(nx.querySelector('p') ? nx.querySelector('p').textContent : 'Locked: see the box under the step.'); }
    const f = shownName(who).split(' ')[0], box = h('div',{class:'card soft cl-offask',role:'group','aria-label':label});
    const pad = pinPad(async pin => { await ensure(); const {p, msg, lvl} = await findByPin(pin); if (!p) return toast(msg);
      const mgr = MGR.includes(p.tier) && (lvl === undefined || MGR.includes(lvl)); // same rule as a manager tapping in
      if (!(who && A.samePerson(p.n, who)) && !mgr) return toast(who ? 'That PIN is not '+f+'\'s or a manager\'s.' : 'That PIN is not a manager\'s.');
      box.remove(); done(p.n); }, 'Enter the PIN');
    box.append(h('p',{class:'small'}, ...say), pad,
      h('button',{class:'btn quiet sm',type:'button',onclick:() => box.remove()},'Cancel'));
    row.after(box);
  }
  A.pinAsk = pinAsk;
  // The owner and managers see who took off someone else's tick (the last time, for this step today).
  // Dec 27 anchor 12 (a12): one name per person on the checklist. A login name ("Kayla Berg") shows as the team name ("Kayla").
  const shownName = n => { const m = team().filter(p => A.samePerson(p.n, n)); return String(m.length === 1 ? m[0].n : n || 'someone').replace(' (sample)',''); };
  // Anchor 20 (a10): a tick taken off after its person clocked out (late) shows to everyone on the list.
  const untickNote = (done, task) => { const o = (done._off || []).filter(x => x.t === task).pop(); if (!o || !(bossHere() || o.late)) return null; const nm = shownName;
    return h('span',{class:'small cl-off'},' · Unticked by '+nm(o.off)+' at '+A.fmtTime(o.offAt)+(o.ok ? ' with '+nm(o.ok)+'\'s PIN' : '')+' (ticked by '+nm(o.by)+' '+A.fmtTime(o.at)+')'); };
  // Anchor 20 (a10): the person who ticked this has clocked out since (and isn't back on), so their closing ticks hold
  const tickerOut = was => { const p = was && was.by && team().find(q => A.samePerson(q.n, was.by)); if (!p || openPunch(p)) return false;
    return punches().some(pu => mine(pu, p) && pu.out && pu.out >= was.at); };
  A.tickerOut = was => S().shifts && S().shifts.v === 1 && tickerOut(was); // fixw35 (a10): safety rows use the same rule (upkeep.js)
  // fixw37 (anchor 25, a10): your own tick after you clocked out read as someone else's. It says so in your words.
  function offLateAsk(row, was, done){ const n = shownName(was.by), self = A.samePerson(was.by, meName());
    pinAsk(row, null, self ? [h('b',null,'Locked after you clocked out. '), 'Ask the owner to change it, or a manager types their PIN here.']
      : [h('b',null, n+' ticked this and has clocked out.'), ' To untick it, a manager or the owner types their PIN.'], 'Manager PIN to untick', done); }
  // Anchor 7 (a12): today's time fixes for this person still waiting, and whether "Clock out" has nothing to close today.
  const dayLbl = () => new Date().toLocaleDateString(undefined, {weekday:'short', month:'short', day:'numeric'});
  const fixesToday = p => { if (!p || !A.knowAsksAbout) return []; const mineL = A.samePerson(p.n, meName()) && A.knowMine ? A.knowMine() : [];
    return A.knowAsksAbout(a => !a.done && /^(?:TODAY: )?TIME FIX:/.test(a.q || '') && a.q.includes(dayLbl()) && !fixedSince(p, a)
      && (mineL.includes(a) || A.samePerson(a.by, p.n) || A.samePerson((a.q.match(/TIME FIX: This is (.+?)\. /) || [])[1] || '', p.n))); };
  const noTimeToday = p => { if (punches().some(pu => mine(pu, p) && (dayOf(pu.in) === today() || (pu.out && dayOf(pu.out) === today())))) return '';
    const L = fixesToday(p); return !L.length ? 'none' : L.some(a => /I stopped at \d/.test(a.q)) ? '' : 'ask'; };
  // Dec 27 anchor 10 (a12): a turned-down clock-in whose start went to the owner said "You are clocked out" all shift.
  // The time sent (or ''), and the card's line. No punch is made: the owner adds it (the server's time rule stays).
  const fixAt = (p, re) => fixesToday(p).map(a => (a.q.match(re) || [])[1]).filter(Boolean)[0] || '';
  const startSent = per => { if (!per || openPunch(per) || punches().some(pu => mine(pu, per) && dayOf(pu.in) === today())) return '';
    const r = refusedFor(per); return r && r.sent ? r.start || r.when : fixAt(per, /I started at (\d{1,2}:\d\d [AP]M)/); };
  // w31 (a08): one rule for who is working today (Today, Who could cover, the closing list). 'in': on the clock now;
  // 'sent': their start time went to the owner (a refused clock-in), no stop yet; 'out': worked earlier today; '' not today.
  const workState = per => { if (!per) return ''; const o = openPunch(per); if (o && !staleOpen(o)) return 'in';
    if (startSent(per)) return fixAt(per, /I stopped at (\d{1,2}:\d\d [AP]M)/) ? 'out' : 'sent';
    return punches().some(pu => mine(pu, per) && pu.in && dayOf(pu.in) === today()) ? 'out' : ''; };
  const workSay = per => { const w = workState(per), o = w === 'in' && openPunch(per);
    return w === 'in' ? 'since '+clockT(o.in) : w === 'sent' ? 'start sent: '+startSent(per) : w === 'out' ? 'worked earlier today' : ''; };
  // Anchor 19 (a12, a08): one calm line once the start is with the owner (no "NOT saved" after that), then one after the stop
  const sentSay = per => { const st = startSent(per), sp = st && fixAt(per, /I stopped at (\d{1,2}:\d\d [AP]M)/);
    return !st ? '' : sp ? 'Shift sent to the owner. See you next time' : 'Start time sent at '+st+': the owner OKs it. You\'re working'; };
  // Clock in hides for today once a turned-down clock-in's start is with the owner (another tap only failed and offered to send again)
  const inHide = per => !!startSent(per) && (!!refusedFor(per) || fixesToday(per).some(a => /did not save my clock-in/.test(a.q)));
  // Dec 27 anchor 10 (a12): a typed stop time vanished on the next redraw. It stays (this device) until sent or cancelled.
  let stopDraft = null; // {who, where:'card'|'list', v, at}
  const draftFor = (p, where) => stopDraft && stopDraft.where === where && A.samePerson(stopDraft.who, p.n) && Date.now() - stopDraft.at < 4*36e5 ? stopDraft : null;
  // fixw33 (anchor 21, a12): the box started empty ("Pick the time you stopped first"). It starts at now, to the minute.
  const hhmm = t => String(t.getHours()).padStart(2, '0')+':'+String(t.getMinutes()).padStart(2, '0');
  const stopInput = (p, where) => { const d = draftFor(p, where) || (stopDraft = {who:p.n, where, auto:true, at:Date.now()}); if (d.auto) d.v = hhmm(new Date());
    const set = e => { d.v = e.target.value; d.at = Date.now(); d.auto = false; };
    return h('input',{type:'time',class:'bigtime','aria-label':'What time did you stop?',value:d.v,oninput:set,onchange:set}); };
  const sendStop = (p, t) => { const d = draftFor(p, 'card') || draftFor(p, 'list'); if (!t.value && d && d.v) t.value = d.v; if (!t.value){ t.focus(); toast('Pick the time you stopped first.'); return false; }
    const [hh, mm] = t.value.split(':').map(Number), at = new Date(); at.setHours(hh, mm, 0, 0);
    // fixw33 (a12): a minute ahead was turned down (a clock a little fast); up to 2 minutes ahead is fine
    if (at - Date.now() > 120000){ toast('That time has not come yet. Pick the time you stopped.'); return false; }
    if (!A.ownerAsk || !A.ownerAsk('TIME FIX: The app did not record my time right on '+dayLbl()+'. I stopped at '+clockT(at.toISOString())+'. Please add my end time.')) return false;
    stopDraft = null; return true; };
  // The clock card, while the start time waits: "Done for today? Send my stop time" (the closing step ticks with it)
  function stopSend(p, where){ if (fixAt(p, /I stopped at (\d{1,2}:\d\d [AP]M)/)) return null;
    const box = h('div',{class:'stopsend'});
    const open = () => { const t = stopInput(p, where);
      box.replaceChildren(h('label',{class:'f'},'What time did you stop?', t), h('div',{class:'row'},
        h('button',{class:'btn sm',type:'button',onclick:() => { if (!sendStop(p, t)) return; autoTick('close', /\bclock out\b/i, p.n, {fix:true}); A.save(); toast('Stop time sent to the owner.'); A.route(); if (where === 'card' && A.seeIt) setTimeout(() => A.seeIt(document.querySelector('main .myclock')), 60); }},'Send my stop time'), // fixp6 (p14): the card's heading under the message
        h('button',{class:'btn quiet sm',type:'button',onclick:() => { stopDraft = null; A.route(); }},'Cancel'))); };
    if (draftFor(p, where)) open();
    else box.append(h('button',{class:'btn ghost sm',type:'button',onclick:() => { open(); const t = box.querySelector('input'); if (t) t.focus(); }},'Done for today? Send my stop time'));
    return box; }
  // w28 (a10, a12): the sold-out step asks what ran out ("Nothing sold out" is a fine answer)
  const SOLD_STEP = /sold out|for reordering|low stock/i, soldNote = {};
  // Anchor 19 (a10): the box opened on the tick and pushed the safety buttons down under the next tap. It now stands open
  // under the step until it is ticked (nothing moves on the tick), and "Nothing sold out" ticks it ("✓ Nothing sold out today").
  const soldBox = go => { const t = h('input',{type:'text',maxlength:'200',placeholder:'e.g. Dog Man 12, gift bags','aria-label':'What sold out?'});
    const save = () => { if (!t.value.trim()){ t.focus(); return toast('Write what sold out, or tap Nothing sold out.'); } go(t.value.trim()); };
    t.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); save(); } });
    const b = h('div',{class:'cl-soldbox',role:'group','aria-label':'What sold out?'}, h('label',{class:'f small'},'What sold out?', t),
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:save},'Save'), h('button',{class:'btn quiet sm',type:'button',onclick:() => go('')},'Nothing sold out')));
    b.save = save; return b; };
  // Once ticked, the step's line says what was saved and the empty box keeps the space, so the rows under it don't move up
  // under the next tap. was: the height of the step and its box before the tick (the step's line can grow by a line).
  const soldBx = row => { const b = row.nextElementSibling; return b && b.classList.contains('cl-soldbox') ? b : null; };
  const soldDone = (row, was) => { const b = soldBx(row); if (!b) return;
    b.replaceChildren(); b.setAttribute('aria-hidden', 'true'); const room = was - row.getBoundingClientRect().height; if (room > 0) b.style.minHeight = room+'px'; };
  // fixw34 (anchor 22, a10): already tapped in, it asks no PIN, so the button says "Clock out now ›" then.
  // Anchor 18 (a10): "Clock out now (PIN) ›" went to the page it was already on (the tablet's checklist is on #/kiosk), so
  // nothing happened. The person tapped in is clocked out at once (their PIN is in); else it finds the Clock out button.
  const outBtn = () => [...document.querySelectorAll('main button')].find(b => b.textContent.trim() === 'Clock out' && b.offsetParent);
  const focusOut = () => { const b = outBtn(); if (!b) return false; b.scrollIntoView({block:'center'}); b.focus(); return true; };
  function outNowTap(){ if (A.clockOutWho && A.clockOutWho()) return A.clockOutNow(null, {stepsOk:true});
    if (focusOut()) return; const to = kioskOn() ? '#/kiosk' : '#/clock';
    if (location.hash !== to) location.hash = to; else A.route();
    let n = 0; const t = setInterval(() => { if (focusOut() || ++n > 20) clearInterval(t); }, 150); }
  const clockBox = (row, ...kids) => { const nx = row.nextElementSibling; if (nx && nx.classList.contains('cl-clockbox')) nx.remove();
    row.after(h('div',{class:'msg warn cl-clockbox',role:'status'}, ...kids)); };
  // A time fix is waiting for today: "What time did you stop?" goes to the owner (it joins that fix), then the step ticks.
  function stopBox(row, p, done){ const t = stopInput(p, 'list');
    const send = () => { if (!sendStop(p, t)) return; done(); A.route(); };
    clockBox(row, h('b',null,'Not ticked yet: you were not clocked in today. '), 'Your time fix is with the owner.', h('label',{class:'f'},'What time did you stop?', t),
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:send},'Send my stop time'),
        h('button',{class:'btn quiet sm',type:'button',onclick:() => { stopDraft = null; const b = row.nextElementSibling; if (b && b.classList.contains('cl-clockbox')) b.remove(); }},'Cancel'))); }
  let clIds = 0;
  // Jan 2027: "until tomorrow" on a night before a closed day. The next day the posted hours say open, else "we're next open".
  const nextOpenSay = () => { const T = A.handbook && A.handbook.todayHours; if (T) for (let i = 1; i < 8; i++){ const d = addDays(today(), i), o = T(new Date(d+'T12:00:00'));
      if (o && o.close > o.open && !(A.storeShut && A.storeShut(d))) return i === 1 ? 'tomorrow' : new Date(d+'T12:00:00').toLocaleDateString('en-US', {weekday:'long'}); }
    return 'we\'re next open'; };
  function checklistCard(who, noStill){ // noStill: the clock card above already says who is still on the clock
    const d = today(), key = S().site+':'+d, done = (X().checks[key] = X().checks[key] || {});
    if (regStep() && A.daySales.typed(d, addDays(d, 1), S().site).length) autoTick('close', REG_RE, who);
    // pass 3 (p05): a clock-in kept on the device and turned down later (clock looked off) kept its "Clock in" tick. The
    // tick follows the real punch: no clock-in today for that person, no tick (a time fix sent keeps it, marked fix).
    // Jan 2027: a Front desk login (the store tablet's too) is not sent other people's finished hours, so Jo's "Clock in" came
    // off when Jo went home (6/7, then 5/7). There only the login's own tick is checked.
    const hidden = t => lowHere() && !(mePerson() && A.samePerson(mePerson().n, t.by));
    if (outTickOff()) A.save();
    Object.keys(done).forEach(k => { const t = done[k]; if (t && t.auto && !t.fix && !hidden(t) && /\bclock in\b/i.test(t.t || '') && !punches().some(p => dayOf(p.in) === d && (A.samePerson ? A.samePerson(p.who, t.by) : p.who === t.by))){ delete done[k]; A.save(); } });
    const L = lists(), part = partPick || partNow(), steps = L[part] || [];
    const card = h('div',{class:'card'}, h('h2',null,'Today\'s checklist'));
    const needPhoto = !!(person(who) || {}).photoProof; // on only for someone with a documented performance issue
    card.append(h('div',{class:'seg',role:'group','aria-label':'Which checklist'}, Object.keys(PARTS).map(k => { const c = checkCount(k);
      return h('button',{type:'button','data-part':k,'aria-pressed':String(k === part),class:k === part ? 'on' : null,onclick:()=>{ partPick = k; clJumpAt = 0; A.route(); }}, PARTS[k]+' '+c.done+'/'+c.total); })));
    const c = checkCount(part), doneText = c => c.total && c.done === c.total ? 'All '+c.total+' done. '+(part === 'close' && steps.some((t, i) => ownStep(t) && !tickId(X().checks[key] || {}, part, i)) ? 'One more for you: today\'s sales.' : 'Thank you!') : c.done+' of '+c.total+' done'+(steps.some((t, i) => ownStep(t) && tickId(X().checks[key] || {}, part, i)) ? ', and your own step (sales typed) ✓' : '');
    card.append(h('div',{class:'cl-progress'}, h('b',null, doneText(c)),
      part === 'close' && A.VIEWS.handoff && A.viewOn('handoff') ? h('a',{class:'btn ghost sm',href:'#/handoff'},'🔁 Note for the next shift') : null,
      h('span',{class:'bar','aria-hidden':'true'}, h('i',{style:'width:'+(c.total ? Math.round(100*c.done/c.total) : 0)+'%'}))));
    // fixp3 (p06): a tick or untick reads the new count out once ("6 of 7 done")
    const clSay = h('span',{class:'sr cl-say','aria-live':'polite'}); let saidN = doneText(c); card.append(clSay);
    if (part === 'open') card.append(openingAlone());
    if (needPhoto) card.append(h('p',{class:'small muted'},'A photo is needed when you tick a step off.'));
    const list = h('div',{class:'cl-steps'});
    // fixw38 (anchor 26, a10, a12): the quiz was a surprise at the drawer. Untrained, it is the list's first line.
    { const di = steps.findIndex(t => !stepOff(t) && DRAWER_STEP.test(t)), per = person(who);
      if (di >= 0 && !done[tickId(done, part, di)] && !bossHere() && A.tillTrainBadge && A.tillTrainBadge(who, (per || {}).tier))
        list.append(h('p',{class:'cl-train',style:'margin:.4rem 0'}, h('a',{class:'btn sm',href:'#/cashtrain'},'Take the 5-min cash quiz now (needed before you count the drawer) ›'))); }
    const metaText = x => ' · '+shownName(x.by)+' '+A.fmtTime(x.at)+(x.photo ? ' · photo' : '')+(x.fix ? (A.offline && A.offline.held() ? ' · time fix saved on '+A.offline.where()+', not sent yet' : ' · time fix sent ✓') : '')+(x.note === 'Nothing sold out' ? ' · ✓ Nothing sold out today' : x.note ? ' · noted: '+x.note : '');
    const counts = () => { const k = checkCount(part); const b = card.querySelector('.cl-progress b'), bar = card.querySelector('.cl-progress .bar i');
      if (b) b.textContent = doneText(k); if (doneText(k) !== saidN){ saidN = doneText(k); clSay.textContent = saidN; } if (bar) bar.style.width = (k.total ? Math.round(100*k.done/k.total) : 0)+'%';
      card.querySelectorAll('.seg button[data-part]').forEach(bt => { const n = checkCount(bt.dataset.part); bt.textContent = PARTS[bt.dataset.part]+' '+n.done+'/'+n.total; });
      card.querySelectorAll('.up-notyours').forEach(bx => bx.refresh && bx.refresh()); };
    steps.forEach((task,i) => { if (stepOff(task)) return; const idNow = () => { const now = X().checks[key] || {}; return tickId(now, part, i) || freeId(now, part, i); }; const x = done[tickId(done, part, i)]; let id = idNow();
      // Round 56 (zv262, council r119 #3): a tap on the next step right after a tick was lost, because the tick redrew the
      // whole screen between finger-down and finger-up. A tick now changes only its own row and the counts, and ticks
      // tapped fast run one after another, in order. A save this device can't keep says so on the row.
      const row = h('label',{class:'checkrow'+(x ? ' done' : '')}), meta = h('span',{class:'small muted cl-by'}, x ? metaText(x) : '');
      const saved = () => { if (A.offline) A.offline.label('Tick', task, true); const okSave = A.save() !== false; const was = row.querySelector('.cl-fail'); if (was) was.remove();
        if (!okSave){ const now = X().checks[key] || {}; delete now[id]; tick.checked = false;
          row.querySelector('span').append(h('span',{class:'small cl-fail',role:'alert'},' ⚠️ Not saved: this device could not keep it. Tap the step again to try once more.')); }
        paint(); return okSave; };
      const paint = () => { const now = (X().checks[key] || {})[id = idNow()]; row.classList.toggle('done', !!now); meta.textContent = now ? metaText(now) : ''; tick.checked = !!now; counts(); };
      // a stop time sent to the owner ticks Clock out (anchor 7), marked as a time fix (anchor 10)
      const stopDone = () => { const n2 = X().checks[key] = X().checks[key] || {}; id = idNow(); if (!n2[id]) n2[id] = {t:task, by:who, at:new Date().toISOString(), photo:null, fix:true}; saved(); };
      const soldGo = nt => { soldNote[key+'|'+task] = nt; tick.checked = true; tickQ = tickQ.then(() => doTick({target:tick}, true)); };
      const tick = h('input',{type:'checkbox',checked:!!x,onchange:e => { const want = e.target.checked;
        tickQ = tickQ.then(() => doTick(e, want)).catch(err => { console.error(err); tick.checked = false; toast('That tick did not save. Tap it again.'); }); }});
      const doTick = async (e, want) => {
        // Read today's ticks fresh: the shared copy may have changed since this screen was drawn (someone else ticked it).
        const now = X().checks[key] = X().checks[key] || {}; id = idNow();
        // Anchor 4 (a10): a clock step follows the time clock only, so it can't be unticked while the clock agrees with it
        const ck0 = /\bclock in\b/i.test(task) ? 'in' : /\bclock out\b/i.test(task) ? 'out' : null;
        if (!want && ck0){ const per = myClockOn() ? mePerson() : null, on = per ? !!openPunch(per) : onClockAs(who);
          if (ck0 === 'out' ? !on : on){ e.target.checked = true; paint(); return toast(ck0 === 'out' ? 'This step follows the time clock: you are clocked out, so it stays ticked.' : 'This step follows the time clock: you are clocked in, so it stays ticked.'); } }
        // fixw38 (anchor 26, a10): the drawer steps follow the drawer count (they tick themselves from it), not the time clock
        if (!want && now[id] && /count the (cash )?drawer (in|out)/i.test(task) && A.VIEWS.till && !bossHere()){ e.target.checked = true; paint();
          return toast('This step follows the drawer count: it ticked itself when the drawer was counted, so it stays ticked.'); }
        // Wave 10 (zv336 #3): a mis-tap took a done step off with no word. Say so, with Undo.
        if (!want){ const was = now[id];
          // Dec 27 (a10): someone else's tick comes off only with their PIN or a manager's, and the owner sees who took it off.
          // Anchor 20 (a10): once the person who ticked it has clocked out, only a manager's or the owner's PIN takes it off,
          // and the step says who did and when (the clock steps keep their own rule above)
          const late = !ck0 && tickerOut(was);
          if (late && !bossHere()){ e.target.checked = true; paint(); return offLateAsk(row, was, ok => untick(was, ok, true)); }
          if (was && was.by && !A.samePerson(was.by, who) && !bossHere()){ e.target.checked = true; paint(); return offAsk(row, was, ok => untick(was, ok)); }
          return untick(was, null, late); }
        if (now[id]){ e.target.checked = true; paint(); return toast('Already ticked by '+shownName(now[id].by)); } // the first person keeps the credit
        // A clock step does the real thing (round 3: ticking "Clock out" left a person on the clock, and their pay with it).
        const ck = /\bclock in\b/i.test(task) ? 'in' : /\bclock out\b/i.test(task) ? 'out' : null;
        let fixIn = false;
        if (ck){ const per = myClockOn() ? mePerson() : null, isIn = per ? !!openPunch(per) : false;
          // Dec 27 anchor 10 (a12): the clock-in was turned down and the start time is with the owner: Clock in ticks as a time fix
          if (ck === 'in' && !isIn && startSent(per || person(who))) fixIn = true;
          // Wave 2 (zv270, council r120 #11): only a step really done counts. With no phone clock here, the tick counts only
          // when the clock already agrees (clocked in with a PIN, or already clocked out); otherwise it stays empty.
          // An owner who isn't on the clock (owners are paid by draw, not by the hour) can still finish the list.
          else if (!per){ const on = onClockAs(who), free = S().tier === 'owner' && !on;
            if (!free && (ck === 'in' ? !on : on)){ e.target.checked = false; paint();
              if (ck === 'out') return clockBox(row, h('b',null,'Not ticked: you are still clocked in. '), h('button',{class:'btn sm cl-outnow',type:'button',onclick:outNowTap}, A.clockOutWho && A.clockOutWho() ? 'Clock out now ›' : 'Clock out now (PIN) ›'), ' Then this step ticks itself.');
              return toast('Not ticked: you are not clocked in yet. Clock in with your PIN on the Time clock, and this step ticks itself.'); } }
          else if (ck === 'in' && !isIn){ const err = clockIn(per, 'phone'); if (err){ e.target.checked = false; return toast(err); } confirmIn(per); }
          else if (ck === 'out' && isIn){ const err = outTap(per, 'phone', row, {done:(t, now) => { if (!now) saved(); toast(t); if (!now) A.route(); }});
            if (err){ e.target.checked = false; return; } }
          // Anchor 7 (a12): "Clock out" ticked with no clock-in all day ("All 7 done", no end time). Not ticked until the time is with the owner.
          if (ck === 'out' && S().tier !== 'owner'){ const p = per || person(who), why = p && noTimeToday(p);
            if (why === 'ask'){ e.target.checked = false; paint(); return stopBox(row, p, stopDone); }
            if (why === 'none'){ e.target.checked = false; paint(); return clockBox(row, h('b',null,'Not ticked: you were not clocked in today, so there is nothing to clock out. '),
              h('button',{class:'btn sm',type:'button',onclick:() => A.needOwnerDraft(A.dayFixText(), true)},'Send my times to the owner ›')); } } }
        // The drawer steps tick themselves from a real count (round 4 bots ticked "count out" without counting).
        if (task === REG_STEP && !A.daySales.typed(today(), addDays(today(), 1), S().site).length){ e.target.checked = false; toast('This one ticks itself when today\'s sales are saved. Opening Today\'s sales…'); location.hash = '#/sales'; return; }
        if (/count the (cash )?drawer (in|out)/i.test(task) && A.VIEWS.till && !bossHere()){ e.target.checked = false; toast('This one ticks itself when you count the drawer. Opening Cash drawer…'); location.hash = /\bout\b/i.test(task) ? '#/till/out' : '#/till'; return; }
        // w28 (a10, a12): "Note anything sold out" ticked with nothing noted. The tick asks for one line first.
        const sk = key+'|'+task, sold = SOLD_STEP.test(task) ? soldNote[sk] : null;
        if (SOLD_STEP.test(task) && sold == null){ e.target.checked = false; paint(); const bx = row.nextElementSibling, inp = bx && bx.classList.contains('cl-soldbox') && bx.querySelector('input');
          if (inp && inp.value.trim()) return bx.save(); if (inp){ inp.focus(); return toast('Write what sold out, or tap Nothing sold out.'); }
          const nb = soldBox(soldGo); row.after(nb); return nb.querySelector('input').focus(); } // unticked since the list was drawn
        delete soldNote[sk];
        let photo = null;
        if (needPhoto){ photo = await takePhoto(); if (!photo){ e.target.checked = false; return toast('Add a photo to tick this off'); } }
        const hOf = el => el ? el.getBoundingClientRect().height : 0, soldH = sold != null ? hOf(row) + hOf(soldBx(row)) : 0;
        now[id] = Object.assign({t:task, by:who, at:new Date().toISOString(), photo}, fixIn ? {fix:true} : null, sold != null ? {note:sold || 'Nothing sold out'} : null); if (!saved()) return; if (ck) A.route();
        if (A.toastDone) A.toastDone('tick:'+key+'|'+task); // anchor 20 (a10): ticked again, so "Unticked: … Undo" goes
        if (sold != null) soldDone(row, soldH);
        if (sold){ const R = Array.isArray(S().requests) ? S().requests : (S().requests = []); R.unshift({id:uid(), site:S().site, at:new Date().toISOString(), by:A.me(), code:'', t:sold, kind:'out', asked:false, status:'open'}); A.save(); toast('Ticked. "'+sold+'" is on the reorder list.'); }
        else if (sold === '') toast('Ticked. Nothing sold out today.');
        // Round 27 (zv141, council r52): a whole closing done while clocked out was an unpaid, unrecorded shift. Ask once.
        if (!ck){ const per = myClockOn() ? mePerson() : null; if (per && !openPunch(per) && A.undoToast && askOnce(key)){
          // Anchor 7 (a12): clock-in turned down and a time fix sent: one calm line, not "this shift is not being paid"
          if (fixesToday(per).length || refusedFor(per)) return toast(fixesToday(per).length || startSent(per) ? 'Your time fix is with the owner. Your steps still save.' : 'Your clock-in did not save. The clock card on Today says what to do. Your steps still save.');
          // Round 37 (zv182, council r78): right after clocking out (closing steps may come after), say it calmly; clocking in is the second choice.
          const lastOut = punches().filter(p => p.pid === per.id && p.out).map(p => p.out).sort().slice(-1)[0];
          if (lastOut && Date.now() - Date.parse(lastOut) < 60 * 6e4){ A.undoToast('You clocked out at '+clockT(lastOut)+'. That\'s fine: closing steps still save, and nothing is running.', () => { const err = clockIn(per, 'phone'); if (err) return toast(err); confirmIn(per); }, 12000, 'Still working? Clock in'); }
          else
          A.undoToast('You are clocked out, so this shift is not being paid or recorded.', () => { const err = clockIn(per, 'phone'); const at = clockT(new Date().toISOString());
            // Round 28 (zv143): "Tell the owner the real start time" had no way to do it. One tap opens I need the owner with it written.
            if (err) return toast(err); confirmIn(per, () => (A.undoToast('Clocked in at '+at+'. Started earlier?', () => { try { localStorage.setItem(A.needOwnerKey(), JSON.stringify({q:A.startFixText(at), urg:false, at:Date.now(), app:true})); } catch(e){} location.hash = '#/needowner'; }, 60000, 'Tell the owner my real start time'), true)); }, 12000, 'Clock in now'); } }
      };
      // okBy: whose PIN allowed taking off someone else's tick. That kind of untick is kept in _off for the owner.
      const untick = (was, okBy, late) => { const now = X().checks[key] = X().checks[key] || {}, wid = id = idNow(); if (!now[wid]){ paint(); return true; }
        delete now[wid]; let note = null; const sb = SOLD_STEP.test(task) && row.nextElementSibling; if (sb && sb.classList.contains('cl-soldbox')) sb.replaceWith(soldBox(soldGo));
        if (was && was.by && (late || !A.samePerson(was.by, who))){ note = {t:task, by:was.by, at:was.at, off:who || '', offAt:new Date().toISOString()};
          if (late) note.late = true;
          if (okBy && !A.samePerson(okBy, who)) note.ok = okBy; now._off = (now._off || []).concat(note).slice(-20); }
        const okU = saved(), offLine = () => { const o = row.querySelector('.cl-off'), nn = untickNote(X().checks[key] || {}, task); if (o) o.remove(); if (nn) row.lastElementChild.append(nn); };
        if (note) offLine(); // anchor 20 (a10): the trace shows at once, not only after a redraw
        if (okU && was && A.undoToast) A.undoToast('Unticked: '+task+'.', () => { const n2 = X().checks[key] = X().checks[key] || {}; if (!n2[wid]){ n2[wid] = was;
          if (note && n2._off) n2._off = n2._off.filter(o => !(o.t === note.t && o.offAt === note.offAt)); saved(); offLine(); if (!row.isConnected) A.route(); } }, 10000, null, {item:'tick:'+key+'|'+task});
        return okU; };
      const why = A.facts && A.facts.ready() ? (A.facts.routines({when:part}).find(r => r.title === task) || {}).why : ''; // the why from Teach your store
      // The last-customer step carries the closing time and the words to say (round 5: a nervous closer had neither).
      const lastCust = /^last customer/i.test(task) ? (() => { const hr = A.handbook && A.handbook.todayHours && A.handbook.todayHours();
        const at = hr && hr.close != null ? ' Closes at '+tShort(String(Math.floor(hr.close/60)).padStart(2,'0')+':'+String(hr.close%60).padStart(2,'0'))+'.' : '';
        return h('span',{class:'small cl-why'}, at+' Say: "Just so you know, we close in 10 minutes. Take your time; I can ring you up whenever you\'re ready." Still here at closing? "We\'re closing up now. I can hold that for you until '+nextOpenSay()+'."'); })() : null;
      const trainB = !x && DRAWER_STEP.test(task) && !bossHere() && A.tillTrainBadge ? A.tillTrainBadge(who, (person(who) || {}).tier, part === 'close') : null; // anchor 12 (a10); fixw36: "Before close" on the closing list
      if (trainB) trainB.addEventListener('click', e => e.stopPropagation());
      // fixp2 (p06): the tick box is named by its step only, not by the links and notes after it
      const stepId = 'clstep-'+(++clIds); tick.setAttribute('aria-labelledby', stepId);
      row.append(tick, h('span',null, h('span',{id:stepId},stepText(task)), lastCust, ...stepLinks(task), trainB ? ' ' : null, trainB, A.knowFor && A.knowFor(task) ? h('a',{class:'small knowhow-link',href:A.knowFor(task),onclick:e => e.stopPropagation()},' how?') : null, why ? h('span',{class:'small muted cl-why'},' · '+why) : null, meta, untickNote(done, task)));
      list.append(row);
      if (SOLD_STEP.test(task) && !x) list.append(soldBox(soldGo));
      // Dec 27 anchor 10 (a12): a stop time being typed comes back after a redraw, until it is sent or cancelled
      if (part === 'close' && /\bclock out\b/i.test(task) && !(X().checks[key] || {})[idNow()]){ const p = myClockOn() ? mePerson() : person(who); if (p && draftFor(p, 'list')) stopBox(row, p, stopDone); } });
    card.append(list);
    // Dec 27 anchor 8 (a10): right under the Clock out step, where the closer is about to leave
    if (part === 'close' && !noStill){ const so = stillOn(who); if (so){ const r = [...list.children].find(x => /\bclock out\b/i.test(x.textContent)); if (r) r.after(so); else list.before(so); } }
    const upk = A.upkeepDueLine && A.upkeepDueLine(part); if (upk) card.append(upk); // upkeep.js: cleaning and building upkeep that's due
    // one way to say something is wrong, instead of a link under every step
    const box = h('div',{class:'wrongbox',hidden:true});
    const pick = h('select',{'aria-label':'Which step'}, steps.filter(t => !stepOff(t)).map(t => h('option',{value:t},t)), h('option',{value:'Something else'},'Something else'));
    const note = h('input',{type:'text',maxlength:'300',placeholder:'What happened? (optional)','aria-label':'What happened (optional)'});
    let photo = null;
    const photoBtn = h('button',{class:'btn ghost sm',type:'button',onclick:async () => { const p = await takePhoto(); if (p){ photo = p; photoBtn.textContent = '📷 Photo added ✓ (tap to retake)'; } }},'📷 Add a photo (it helps)');
    box.append(h('label',{class:'f'},'Which step?', pick), note, h('div',{class:'row'}, photoBtn),
      h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:()=>reportNotDone(pick.value === 'Something else' ? (note.value.trim() || 'Something else') : pick.value, who, note.value, photo)},'Send'),
        h('button',{class:'btn quiet',type:'button',onclick:()=>{ box.hidden = true; wrong.hidden = false; }},'Cancel')),
      h('p',{class:'small muted'},'Managers and the owner get it right away, with your note and the photo if you add one. You see it again under I need the owner > My reports.'));
    const wrong = h('button',{class:'btn quiet',type:'button',onclick:()=>{ box.hidden = false; wrong.hidden = true; pick.focus(); }},'Something\'s wrong');
    card.append(wrong, box);
    return card;
  }
  // Wave 3 (zv271): a clerk's first Clock in on the store tablet looked lost (no message, still clocked out after Done).
  // The button says "Clocking in…" at once, the card says when it was saved, and a clock-in that did not save says so.
  let clockNote = null;
  // Anchor 20 (a09, a10): "Clocked in ✓ Saved." stayed on the card minutes later (it only went on a redraw). A good
  // note goes by itself after 30 seconds; a problem stays its 2 minutes.
  const noteEl = note => { const el = h('p',{class:'msg big clocknote'+(note.bad ? ' err' : ''),role:note.bad ? 'alert' : 'status'}, note.t);
    setTimeout(() => el.remove(), Math.max(0, (note.bad ? 120000 : 30000) - (Date.now() - note.at))); return el; };
  // The store tablet's Clock out (the Hi card, and the top of Home: Dec 27 anchor 11, a11). once: the Clock in or out page.
  const tabletOut = (p, once) => e=>{ if (!tapOnce()) return; outTap(p, 'tablet', e.currentTarget.parentNode, {once}); };
  // Dec 27 anchor 14 (a11): "Clock out now" after a count-out went Home still clocked in. Every Clock out button comes
  // here, so each one clocks out the same way, says the same words, and locks the store tablet.
  // where: the open-drawer question goes under it. o.once: the Clock in or out page. o.home: go Home after.
  // o.done(text, now): the caller says it (the checklist row); now is false after "Clock out anyway".
  // w28 (a11): the closer clocking out with closing steps not ticked heard only about the refund. Before the clock-out,
  // the steps not done are listed, each with Done or Left for the owner (sent like a report). It never stops the clock-out.
  const leftToday = task => (X().reports || []).some(r => r.left && r.site === S().site && r.date === today() && r.task === task);
  // p11 (p25): a closer who clocked out before 2 PM (short Saturday) heard nothing about "Lights off, doors locked".
  // Ticking a closing step yourself today also makes you the closer.
  function stepsOpen(per){ const alone = !punches().some(p => !p.out && p.pid !== per.id && !staleOpen(p));
    const key = S().site+':'+today(), done = X().checks[key] || {};
    const began = Object.keys(done).some(k => k.startsWith('close') && done[k] && !done[k].auto && done[k].by && A.samePerson(done[k].by, per.n));
    if (!(began || partNow() === 'close' && closesNow(per)) || !alone) return [];
    return (lists().close || []).map((t, i) => [t, i]).filter(([t, i]) => !stepOff(t) && !tickId(done, 'close', i) && !/\bclock out\b/i.test(t) && !leftToday(t)); }
  // fixp14 (p32): a save or sync redrew the screen and the list folded away mid-close; rows vanished and moved. The same
  // list (with its ✓ Done / ↷ marks) goes back under the person's Clock out button (data-outfor) after a redraw, until
  // Clock out or Not yet (or a lock).
  let stepsHeld = null;
  const stepsBack = () => { const k = stepsHeld; if (!k || k.box.isConnected) return;
    if (Date.now() - k.at > 20 * 6e4 || !openPunch(k.per)){ stepsHeld = null; return; }
    const b = document.querySelector('main [data-outfor="'+k.per.id+'"]'); if (!b) return;
    k.where = b.parentNode; k.where.after(k.box); };
  new MutationObserver(() => { if (stepsHeld) stepsBack(); }).observe(document.body, {childList:true, subtree:true});
  document.addEventListener('ss-lock', () => { stepsHeld = null; });
  function stepsAsk(where, per, L, after){
    document.querySelectorAll('.stepsask').forEach(x => x.remove()); stepsHeld = null;
    const key = S().site+':'+today(), f = per.n.replace(' (sample)','').split(' ')[0];
    const row = ([t, i]) => { const r = h('div',{class:'stepsrow',role:'group','aria-label':t,style:'margin:.6rem 0'}, h('span',null,t));
      const mark = txt => { r.replaceChildren(h('span',null,t), h('b',{class:'small'},' '+txt)); };
      const done = () => { const d = X().checks[key] = X().checks[key] || {}; if (!tickId(d, 'close', i)) d[freeId(d, 'close', i)] = {t, by:per.n, at:new Date().toISOString(), photo:null}; A.save(); mark('✓ Done'); };
      const left = () => { X().reports = X().reports || []; X().reports.unshift({id:uid(), site:S().site, date:today(), task:t, by:per.n, me:A.me(), at:new Date().toISOString(), photo:null, note:'Left for the owner at clock-out', status:'open', left:true});
        if (A.pushOut) A.pushOut('reports', 'Step not done', String(t).slice(0, 120), '#/checklists'); A.save(); mark('↷ Left for the owner'); };
      // the drawer step ticks itself from a real count, a photo step needs its photo, the sold-out step asks what: those open their screen
      const own = DRAWER_STEP.test(t) ? h('a',{class:'btn quiet sm',href:'#/till/out'},'Cash drawer ›') : (person(per.n) || {}).photoProof || SOLD_STEP.test(t) ? h('a',{class:'btn quiet sm',href:'#/checklists'},'Checklist ›')
        : h('button',{class:'btn quiet sm',type:'button','aria-label':'Done: '+t,onclick:done},'Done');
      if (own.tagName === 'A') own.setAttribute('aria-label', own.textContent.replace(' ›', '')+': '+t); // fixw36 (a12): each button names its step
      r.append(h('span',{class:'row'}, own, h('button',{class:'btn quiet sm',type:'button','aria-label':'Leave for the owner: '+t,onclick:left},'Leave for the owner'))); return r; };
    const box = h('div',{class:'msg warn stepsask',role:'group','aria-label':'Closing steps not done'}, // Jan 2027: Sam tapped Clock out, this box opened lower down, and Sam went home still clocked in. That comes first now.
      h('p',{class:'big stillin'}, h('b',null, 'You are still clocked in.')),
      h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:() => { const w = held.where; stepsHeld = null; box.remove(); after(w); }},'Clock out, '+f), h('button',{class:'btn ghost',type:'button',onclick:() => { stepsHeld = null; box.remove(); }},'Not yet')),
      h('p',null, h('b',null, L.length+' closing step'+(L.length > 1 ? 's' : '')+' not done. '), 'You can tap Done or Leave for the owner first.'),
      ...L.map(row));
    const held = stepsHeld = {per, box, where, at:Date.now()};
    where.after(box); setTimeout(() => box.scrollIntoView && box.scrollIntoView({block:'nearest'}), 30);
  }
  function outTap(per, via, where, o){ o = o || {};
    // Not from the checklist's own Clock out step (the steps are right there), and an open drawer is asked about first
    if (where && !o.stepsOk && !o.done && !(A.tillHolds && A.tillHolds(per.n, true))){ const L = stepsOpen(per);
      if (L.length){ stepsAsk(where, per, L, w => outTap(per, via, w || where, Object.assign({}, o, {stepsOk:true}))); return 'STEPS'; } }
    const err = clockOut(per, via);
    if (err === DRAWER){ if (where) drawerAsk(where, per, via, () => outBye(per, via, o, false)); else toast('Your drawer is still open. Count it out first.'); return err; }
    if (err){ toast(err); return err; }
    outBye(per, via, o, true); return ''; }
  // fixp14 (p32): a theft or rude-customer note written today gets one kind line, and on the person's own phone the
  // owner's number as they already see it (never on the store tablet, which locks or goes to "Who's working?")
  const hardSay = (p, via) => { if (!A.hardToday || !A.hardToday(p.n)) return ''; const tx = via !== 'tablet' && A.textOwnerSay ? A.textOwnerSay() : ''; return ' Thanks for handling a hard moment the safe way.'+(tx ? ' '+tx+(/[.!?]$/.test(tx) ? '' : '.') : ''); };
  function outBye(p, via, o, undo){ const at = clockT(new Date().toISOString()), ls = leftSay(p)+hardSay(p, via), f = p.n.replace(' (sample)','').split(' ')[0], lsT = () => leftSay(p, ' Tap your name to finish them.')+hardSay(p, 'tablet');
    if (o.done) return o.done('Clocked out. Thanks, '+f+'!'+ls, undo);
    if (via !== 'tablet'){ const t = 'Clocked out at '+at+'. Thanks, '+f+'!'+ls; if (o.home) A.go('home'); else A.route(); return undo ? byeUndo(p, t) : toast(t); }
    clockNote = null; const t = 'Clocked out at '+at+'. Thanks!'+ls;
    // Dec 27 anchor 8 (a10): on the store tablet it locks right away, so nobody walking up finds "Hi, Kayla" and
    // an Undo. Clocked out by mistake? Tap in again and Clock in (Undo never works once it is locked).
    // fixw33 (anchor 21, a11): a slip while helping a customer ended the shift with no way back. The lock screen's message
    // has Undo for 10 s: it opens the same clock-in again (logged on the punch) and taps the same person back in.
    if (!o.once && kioskOn()){ const kw0 = Object.assign({}, S().kioskWho); A.lockNow(); window.scrollTo(0, 0); return tabletUndo(p, kw0, 'Clocked out at '+at+'. Locked.'+lsT()); }
    // Wave 9 (zv327 #8): the Undo is for this person only. They stay tapped in for 10 seconds with it, then it
    // locks (Done locks now). The locked "Who's working?" never shows it.
    // fixw35 (security): a manager or the owner is locked at once on any shared device (no 10 s with Undo)
    if (!o.once && MGR.includes(p.tier)){ const kw0 = Object.assign({}, S().kioskWho); A.lockNow(); window.scrollTo(0, 0); return tabletUndo(p, kw0, 'Clocked out at '+at+'. Locked.'+lsT()); }
    if (undo && !o.once){ if (o.home) A.go('home'); else A.route(); byeUndo(p, t); setTimeout(() => { const kw = S().kioskWho; if (kw && kw.id === p.id && !openPunch(p)) A.lockNow(); }, 10000); return; }
    S().kioskWho = null; A.save(); untap(); o.once || o.home ? A.go('home') : A.route(); undo ? byeUndo(p, t) : toast(t); }
  const untap = () => { try { document.dispatchEvent(new Event('ss-lock')); } catch(e){} }; // v396: same as a lock
  // fixw37 (anchor 25, a11): Done while on the clock asks, in the page (no browser box), whether they are leaving
  function leaveAsk(where, p){ if (document.querySelector('.leaveask')) return;
    const box = h('div',{class:'msg leaveask',role:'group','aria-label':'Leaving for the day?'}, h('p',null, h('b',null,'Leaving for the day?')),
      h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:() => { if (!tapOnce()) return; box.remove(); outTap(p, 'tablet', where, {}); }},'Clock out'),
        h('button',{class:'btn ghost',type:'button',onclick:() => { box.remove(); A.lockNow(); window.scrollTo(0, 0); toast('Locked. You are still clocked in. The next person taps their name.'); }},'Just switching person')));
    where.after(box); setTimeout(() => box.scrollIntoView && box.scrollIntoView({block:'nearest'}), 30); }
  // Anchor 22 (a10, security): an Undo on the lock screen let anyone at the counter back into the person's session with no
  // PIN for 10 s. The lock screen keeps no Undo: tapping your name and PIN, then Clock in, starts again at once.
  function tabletUndo(per, kw0, msg){
    return toast(msg + ' Tapped by mistake? Tap your name and PIN, then Clock in.');
  }
  // Dec 27 anchor 11 (a11): on the tablet's Home, Clock out sat in a tile ("Clock in or out · 1 on the clock").
  // Whoever is tapped in and on the clock gets it at the top.
  const tabletPer = () => { const kw = A.whoNow(); return kw ? (kw.id ? team().find(x => x.id === kw.id) : person(kw.n)) || null : null; };
  A.homeClockOut = () => { const p = sharedDevice() ? tabletPer() : null;
    const open = p && openPunch(p); if (!open || staleOpen(open) || pendIn[open.id]) return null;
    return h('div',{class:'card soft row homeout'}, h('span',null, (onBreak(open) ? 'On break since '+A.fmtTime(onBreak(open).s) : 'Clocked in since '+sinceText(open))+'. '),
      h('button',{class:'btn sm',type:'button','data-outfor':p.id,onclick:tabletOut(p, false)},'Clock out'), h('a',{class:'small myhourslink',href:'#/myhours'},'My hours and pay ›')); };
  async function savedCheck(p, pu){
    const say = (t, bad) => { clockNote = {id:p.id, at:Date.now(), t, bad}; if (bad) toast(t);
      if (/^#\/(kiosk|clock)/.test(location.hash) && S().kioskWho && S().kioskWho.id === p.id) A.route(); };
    const when = A.fmtTime(pu.in);
    if (!liveSave()) return say('Clocked in ✓');
    pendIn[pu.id] = true; const r = await inSaved(p, pu); delete pendIn[pu.id]; // Dec 27: the same check as a phone, tick off too
    if (r === 'held') return say('Your clock-in at '+when+' was NOT saved yet: this tablet\'s clock looked off, so it waits for the owner or a manager to OK it.', true);
    // Dec 27 (a08): the red box on the card (refusedBox) has the one way out; the note would say it twice
    if (r === 'lost'){ clockNote = null; toast('Your clock-in at '+when+' was NOT saved. The red note on your card says what to do.');
      if (/^#\/(kiosk|clock)/.test(location.hash) && S().kioskWho && S().kioskWho.id === p.id) A.route(); return; }
    if (r === 'ok') return say('Clocked in ✓ Saved.');
    say('Clocked in at '+when+' on this tablet, but it has not reached the shared copy yet (no internet?). It sends by itself. No need to tap again.', true);
  }
  // The store tablet should have its own Front desk login: one signed in as the owner holds pay, HR and customer records,
  // and anyone who gets past the lock screen has them (security review, Dec 24). Said before store mode goes on, with the
  // safe way as the main button, and once to the owner on a tablet that is already set up the other way.
  const ownLogin = () => onServer() && MGR.includes(A.loginRole);
  const OWNLOGIN_HOW = () => h('ol',{class:'small'},
    h('li',null, A.loginRole === 'owner' ? 'Add a login under Team logins: a name like "Store tablet", level '+A.tierName('staff')+', and an email you can open that nobody else signs in with. (With Gmail, you can put +tablet before the @ in your own address.)'
      : 'Ask the owner to add a login under Team logins: a name like "Store tablet", level '+A.tierName('staff')+', and an email you can open.'),
    h('li',null,'On this tablet, sign out, then sign in with that email and the code it gets.'),
    h('li',null,'Store mode opens there by itself. Tap "Make this the store tablet". When you see "Who\'s working?", it is done: everyone taps in with their PIN.'));
  function ownLoginStep(v){
    const lvl = A.tierName(A.loginRole), useMine = h('button',{class:'linkbtn useownlogin',type:'button',onclick:async e => { const at = e.currentTarget, go = () => { setKiosk(true); A.route(); };
      if (await mgrPinStep(at.closest('.row'), go)) go(); }},'Use my login on this tablet anyway');
    const mk = A.loginRole === 'owner' ? h('button',{class:'btn deskloginbtn',type:'button',onclick:() => { A.loginDraft = {name:'Store tablet', role:'staff'}; location.hash = '#/logins'; }},'Make a '+A.tierName('staff')+' login for it') : null;
    const out = h('button',{class:mk ? 'btn ghost' : 'btn',type:'button',onclick:() => document.getElementById('signOut').click()},'It has one: sign me out here');
    v.append(head('Store mode · '+A.site().name, 'Make this the store tablet?', 'First: which login should it use?'),
      h('div',{class:'card warn ownlogin'}, h('h2',null,'⚠ This tablet has your full access right now'),
        h('p',null, h('b',null,'Please don\'t leave the store tablet signed in as '+(A.loginRole === 'owner' ? 'the owner' : 'a manager')+'. '), 'Anyone who takes it could get at '+(A.loginRole === 'owner' ? 'pay, bills and people files' : 'pay and people files')+' without a PIN.'),
        h('p',null,'You\'re signed in here as '+lvl+(A.myEmail ? ' ('+A.myEmail+')' : '')+'. So this tablet keeps a copy of everything you can see, like pay, people files and customers. PINs lock the screens, but if the tablet is lost or someone knows their way around it, that\'s a lot to leave on a counter.'),
        h('p',null, h('b',null,'Better: give it its own '+A.tierName('staff')+' login. '), 'Clocking in, checklists, orders and the drawer all work the same, and nothing private is on it.'), OWNLOGIN_HOW(),
        h('div',{class:'row'}, mk, out), h('div',{class:'row'}, useMine, h('a',{class:'linkbtn',href:'#/home'},'Not this device')), noClockBox()));
    // fixw38 (a01): a tablet login already made: say so, and the next step is signing in with it here
    if (mk && A.deskLogin) A.deskLogin().then(m => { const card = v.querySelector('.ownlogin'); if (!m || !card || !card.isConnected) return;
      const how = card.querySelector('ol'), better = how && how.previousElementSibling;
      if (better) better.replaceWith(h('p',{class:'deskhave'}, h('b',null,'You already made its login: '), (m.name ? m.name+' ('+m.email+')' : m.email)+'. Now sign in with it on this tablet.'));
      if (how) how.replaceWith(h('ol',{class:'small'}, h('li',null,'On this tablet, sign out, then sign in with '+m.email+' and the code it gets.'),
        h('li',null,'Store mode opens there by itself. Tap "Make this the store tablet". When you see "Who\'s working?", it is done: everyone taps in with their PIN.')));
      mk.remove(); out.className = 'btn'; out.textContent = 'Sign me out here'; });
  }
  // One time, for one tap-in: the owner has seen it, and the device remembers.
  const OWNSAID = 'ss-tablet-login';
  function ownLoginNote(tapped){
    if (!ownLogin()) return null; const now = String(tapped.since || 1);
    try { const was = localStorage.getItem(OWNSAID); if (was && was !== now) return null; localStorage.setItem(OWNSAID, now); } catch(e){ return null; }
    const card = h('div',{class:'card warn ownloginnote',role:'note'}, h('h2',null,'⚠ This tablet has '+(A.loginRole === 'owner' ? 'the owner\'s' : 'a manager\'s')+' full access'),
      h('p',null,'It is signed in as '+(A.myEmail || A.tierName(A.loginRole))+', so it keeps a copy of everything that login can see, and anyone who takes it could get at that without a PIN. Please give it its own '+A.tierName('staff')+' login. Nothing changes for the team.'), OWNLOGIN_HOW(),
      h('button',{class:'btn ghost sm',type:'button',onclick:() => { try { localStorage.setItem(OWNSAID, 'done'); } catch(e){} card.remove(); }},'Got it'));
    return card;
  }
  // Wave 12 (a10, a11): the login this tablet is signed in with is a manager's or the owner's (not "View as"), so with
  // no manager PIN yet it may set its own PIN on the pad (mgrPinStep). A Front desk login never gets this.
  const loginLvl = () => { const t = onServer() ? A.loginRole : S().ownTier || S().tier; return MGR.includes(t) ? t : null; };
  const loginMgr = () => !!loginLvl();
  const ownPinBtn = () => h('button',{class:'btn sm ownpinbtn',type:'button',onclick:async e => { const at = e.currentTarget;
    if (await mgrPinStep(at, () => A.route(), loginLvl(), true)) A.route(); }},'Owner or manager: set your PIN');
  // once: the Front desk "Clock in or out" tile on a tablet. Same PIN pad, but the device does not stay in store mode.
  function kiosk(v, once){
    // Dec 10 check run: opening Store mode used to turn this device into the store tablet at once, so an owner who
    // only looked found money and team screens locked on their own phone. Now it asks first, and says what changes.
    if (!once && !sharedDevice() && ownLogin()) return ownLoginStep(v);
    if (!once && !sharedDevice()){
      v.append(head('Store mode · '+A.site().name, 'Make this the store tablet?', 'Store mode is for the one shared device at the counter.'),
        h('div',{class:'card'},
          h('p',null,'On this device, everyone taps in with their PIN to clock in, see the checklist and jot down what a customer wants.'),
          h('p',null,'Money, pay and team screens lock behind a manager\'s PIN here, so it is safe to leave out on the counter. Your own phone doesn\'t need this: you clock in from Today.'),
          h('div',{class:'row'},
            h('button',{class:'btn',type:'button',onclick:async e => { const at = e.currentTarget, go = () => { setKiosk(true); A.route(); if (A.tabletLogin()) toast('All set: this is the store tablet now. Everyone taps their name, then their PIN.'); };
              if (await mgrPinStep(at.closest('.row'), go) && await ownPinStep(at.closest('.row'), null, go)) go(); }},'Make this the store tablet'),
            A.tabletLogin() ? null : h('a',{class:'btn ghost',href:'#/home'},'Not this device')),
          A.tabletLogin() ? h('p',{class:'small muted'},'You are signed in with the store tablet\'s own login. Not the store tablet? Tap Sign out in the menu, then sign in as yourself.') : null, noClockBox()));
      return;
    }
    if (!once && !markedShared()) setKiosk(true);
    // Wave 7 (zv307 #6): it said "Tap your PIN. You come back to Home after." with nobody asked for a PIN, and Clock in
    // stays here. Now it says what happens.
    // Dec 27 anchor 12 (a10): "Who's working? Tap your name, then your PIN" stayed on top after the PIN. Then it says hi
    // (the bar above has Lock / switch person).
    const whoHead = () => head('Store mode · '+A.site().name, 'Who\'s working?', 'Tap your name, then your PIN. Then everything you do is saved under your name.');
    const on0 = !once && A.whoNow(), hd = once ? head('Time clock · '+A.site().name, 'Clock in or out', myClockOn() ? 'Your login is linked to your name, so one tap is enough. No PIN needed.' : (A.whoNow() ? 'Tap Clock in or Clock out.' : 'Tap your PIN, then Clock in or Clock out.')+' Clock out or Done takes you back to Home.')
      : on0 ? head('Store mode · '+A.site().name, 'Hi, '+String(on0.n || '').replace(' (sample)','')) : whoHead();
    v.append(hd);
    return ensure().then(() => {
      // Your own phone, linked to your name: no PIN, straight to your clock (the Clock in or out screen only).
      if (once && myClockOn()){
        const me = mePerson();
        const mc = myClockCard(true); v.append(mc); if (A.tillCard) v.append(A.tillCard(me.n, true)); v.append(checklistCard(me.n, !!(mc && mc.querySelector('.stillon'))));
        return;
      }
      const tapped = A.whoNow(); // stays until Switch, Done or the auto-lock (2 minutes on a device that isn't shared)
      const tp = tapped && (tapped.id ? team().find(x => x.id === tapped.id) : person(tapped.n));
      const who = tp ? tp.n : null;
      if (!who){
        if (on0) hd.replaceWith(whoHead());
        // Wave 6 (zv293, Christian: "Build it next"): "Who's working?" A big tile per person (on today's
        // schedule first), then Someone else. Tap your name, then your PIN; the pad below takes any PIN too.
        let pick = null;
        const pad = pinPad(async pin => {
          const {p, msg, lvl} = await findByPin(pin, pick);
          if (!p) return toast(msg);
          if (pick && p.id !== pick.id) return toast('That PIN is not '+pick.n.replace(' (sample)','').split(' ')[0]+'\'s. Try again.');
          tapIn(p, lvl); A.save(); const back = !once && A.lockBack ? A.lockBack(p.id) : ''; // anchor 10 (a10): back where the auto-lock found them
          if (back) location.hash = back; else A.route();
          if (lvl === null && MGR.includes(p.tier)) toast('The store\'s database could not confirm your level, so manager screens stay locked here. Ask the owner to check your login under Team logins.');
        }, 'Enter your PIN');
        const tiles = once ? null : h('div',{class:'whotiles',role:'group','aria-label':'Who\'s working?'});
        // Anchor 19 (a10): on a fresh device the names came a second after the pad and pushed it down under PIN taps.
        // Blank tiles hold the space until the names come; the space never shrinks under a finger.
        // fixw34 (anchor 22, a10): the blank tiles were shorter than a name tile, so the pad still moved. Same two lines now.
        if (tiles) tiles.append(...active().concat([null]).map(p => h('div',{class:'whotile whoph'+(p ? '' : ' else'),'aria-hidden':'true'}, h('b',null, p ? '\u00a0' : 'Someone else'), h('span',{class:'small'}, p ? '\u00a0' : 'Type your PIN'))));
        const choose = (bt, p) => { pick = p; tiles.querySelectorAll('.whotile').forEach(x => x.setAttribute('aria-pressed', String(x === bt)));
          pad.setLabel(p ? p.n.replace(' (sample)','').split(' ')[0]+': your PIN' : 'Enter your PIN');
          if (pad.scrollIntoView) pad.scrollIntoView({block:'nearest'}); };
        // fixw38 (anchor 26, a11): on a second device the keys showed first and taps landed wrong. The keys wait for the
        // names (4 s at most), holding their space.
        let padT = 0; const padShow = () => { clearTimeout(padT); pad.style.visibility = ''; pad.removeAttribute('aria-hidden'); };
        if (tiles){ pad.style.visibility = 'hidden'; pad.setAttribute('aria-hidden', 'true'); padT = setTimeout(padShow, 4000); }
        if (tiles) pinIds().finally(() => setTimeout(padShow, 0)).then(ids => {
          const on = p => !!openPunch(p), shift = p => sched().some(s => s.date === today() && s.who === p.n);
          // fixw35 (anchor 23, a10): an open clock-in from an earlier day (or over 12 h) is not "on the clock".
          // fixw36 (anchor 24, a10, a11): the tile said "clock-in left open" to anyone at the counter. A plain tile now; the
          // person sees it after their PIN (When did you stop…?), and the owner in Needs you.
          const left = p => { const o = openPunch(p); return !!o && staleOpen(o); };
          // Wave 10 (zv338 #7): clocking in doesn't move a name (people tap by where their name was): today's schedule, then the rest
          const rank = p => shift(p) ? 0 : 1;
          const ppl = active().filter(p => !ids || ids.includes(p.id)).sort((a, b) => rank(a) - rank(b) || a.n.localeCompare(b.n));
          // No PIN for anyone yet: say so, and send the owner or a manager to set them (no quiet fallback to one login).
          // Wave 12 (a10, a11): Team here waits for a manager's PIN, so that link went round in a circle. The signed-in
          // owner or manager sets their own PIN right here; anyone else is told to ask them.
          if (!ppl.length){ const box = h('div',{class:'msg warn nopins',role:'alert'}, h('b',null,'PINs are not set up yet.'),
            ' Nobody can tap in here until each person has a PIN. ', loginMgr() ? ownPinBtn() : 'Ask the owner to set them on the Team screen, on their own phone.');
            tiles.replaceWith(box); return; }
          const h0 = tiles.offsetHeight; if (h0) tiles.style.minHeight = h0+'px';
          tiles.replaceChildren(...ppl.map(p => { const bt = h('button',{class:'whotile',type:'button','aria-pressed':'false',onclick:() => choose(bt, p)},
            h('b',null, p.n.replace(' (sample)','')), h('span',{class:'small'}, A.tierName(p.tier)+(left(p) ? '' : on(p) ? ' · on the clock' : shift(p) ? ' · works today' : ''))); return bt; }),
            (() => { const bt = h('button',{class:'whotile else',type:'button','aria-pressed':'false',onclick:() => choose(bt, null)}, h('b',null,'Someone else'), h('span',{class:'small'},'Type your PIN')); return bt; })());
          if (h0 && tiles.offsetHeight > h0 + 2) pad.pause(700); // more names than blanks: the keys moved, so a tap in flight is dropped
        });
        v.append(h('div',{class:'card kioskcard'}, tiles, pad));
        // Bot playtest round 2 (Dec 10): "a PIN nobody gave me". Say where it comes from, every time.
        // Wave 2 (zv270): "No PIN yet?" was plain text. Now a button that opens what to do, with the time fix in it.
        const help = h('div',{class:'small nopinhelp',id:'nopinhelp',hidden:true},
          h('p',null,'Ask the owner or a manager to set one for you now (on the Team screen, under your name). Until then, ask them to clock you in, or tell them the time you started.'),
          h('p',null, fixBtn()));
        const ask = h('button',{class:'btn ghost sm nopinbtn',type:'button','aria-expanded':'false','aria-controls':'nopinhelp',onclick:() => { help.hidden = !help.hidden; ask.setAttribute('aria-expanded', String(!help.hidden)); }}, 'No PIN yet? What to do');
        v.append(h('div',{class:'small'}, ask, help, h('p',null, h('button',{class:'linkbtn nopinstop',type:'button',onclick:() => { try { localStorage.setItem(A.needOwnerKey(), JSON.stringify({q:A.stopFixText ? A.stopFixText() : 'I have no PIN and could not clock out.', urg:false, at:Date.now(), app:true})); } catch(e){} location.hash = '#/needowner'; }}, 'Done for today and no PIN? Send my stop time to the owner'))));
        if (once){ if (A.demo) v.append(h('p',{class:'small muted'},'Sample PINs: 1111 or 2222 staff, 3333 manager, 9999 owner.'));
          if (markedShared() && !kioskOn()) v.append(h('p',{class:'small muted pinson'},h('b',null,'PINs are on for this device'),' (it was marked as a shared tablet). ',
            h('button',{class:'linkbtn small',type:'button',onclick:()=>A.pinOff()},'Stop asking for a PIN on this device')));
          else { const hint = A.clockHint(); if (hint) v.append(h('p',{class:'small muted'}, hint)); }
          return; }
        // No PIN needed: it can only add a quick note (jot.js), then it comes straight back here.
        if (A.VIEWS.jot && A.viewOn('jot')) v.append(h('a',{class:'btn ghost kioskcard',href:'#/jot',style:'display:block;text-align:center;min-height:3rem;font-size:1.1rem'},'✍️ ' + ((A.VIEWS.jot && A.VIEWS.jot.t) || 'A customer wants a book')));
        if (A.demo) v.append(h('p',{class:'small muted'},'Sample PINs: 1111 or 2222 staff, 3333 manager, 9999 owner.'));
        // Ways out: a manager taps in with their PIN. If no manager or owner has a PIN yet, leave right here.
        // Anyone can sign the device out, which also ends store mode (getting back in needs the email sign-in).
        if (!kioskOn()) return; // marked shared, not store mode: PINs go off on Sign-in safety
        const leave = () => { setKiosk(false); S().kioskWho = null; A.save(); location.hash = '#/home'; location.reload(); };
        const exits = h('div',{class:'row',style:'justify-content:center;margin-top:1rem'});
        v.append(exits);
        // Anchor 7 (a11): anyone could sign the tablet out from here, and then nobody got back in without the owner's email
        // sign-in. It takes an owner's or a manager's PIN first (the same rule as a manager tapping in).
        const outBtn = h('button',{class:'linkbtn small signoutkiosk',type:'button',onclick:() => { if (exits.nextElementSibling && exits.nextElementSibling.classList.contains('leavepin')) return;
          const box = h('div',{class:'card soft leavepin',role:'group','aria-label':'Owner or manager PIN'}, h('p',{class:'small'}, h('b',null,'Sign out and leave store mode. '), 'An owner or a manager types their PIN.'),
            pinPad(async pin => { await ensure(); const {p, msg, lvl} = await findByPin(pin); if (!p) return toast(msg);
              if (!MGR.includes(A.levelOf({id:p.id, n:p.n, lvl}))) return toast('That PIN is not an owner\'s or a manager\'s.');
              if (!confirm('Sign this device out and leave store mode? The store\'s records come off this device. Getting back in needs the email sign-in.')) return;
              if (await A.signOutHere()) leave(); }, 'Owner or manager PIN'),
            h('button',{class:'btn quiet sm',type:'button',onclick:() => { box.remove(); main.hidden = false; }},'Cancel'));
          // anchor 19 (a01): two keypads stacked read as one screen; the tap-in pad steps aside until Cancel
          const main = pad.closest('.kioskcard') || pad; main.hidden = true;
          exits.after(box); box.scrollIntoView({block:'nearest'}); }},'Sign out and leave store mode (owner or manager PIN)');
        if (A.sb && !A.demo) exits.append(outBtn);
        // some: someone (Front desk) has a PIN, so the "not set up yet" box with its own button isn't shown
        const noMgrPin = some => { exits.prepend(h('button',{class:'btn ghost',type:'button',onclick:leave},'Leave store mode (no manager PIN set yet)'));
          if (some && loginMgr()) exits.prepend(ownPinBtn()); };
        // lib/idle.js: locked here, on a login of the lowest level, the tablet stays signed in overnight (7 days, not 12 hours)
        if (onServer()) pinIds().then(ids => { // null: can't tell, so no way out without a PIN
          if (ids && window.SSIdle && SSIdle.storeLocked) SSIdle.storeLocked(A.sb, !S().kioskWho && team().some(p => !p.left && MGR.includes(p.tier) && ids.includes(p.id)));
          if (ids && !team().some(p => MGR.includes(p.tier) && ids.includes(p.id))) noMgrPin(team().some(p => !p.left && ids.includes(p.id)));
        }).catch(() => {});
        else if (!team().some(p => MGR.includes(p.tier) && p.pinHash)) noMgrPin(team().some(p => !p.left && p.pinHash));
        return;
      }
      if (!sharedDevice()) setTimeout(() => { if (/^#\/(kiosk|clock)/.test(location.hash)) A.route(); }, 121000); // back to the PIN pad (shell.js locks a shared device)
      const p = tp, open = openPunch(tp);
      const sch = sched().filter(s => s.date === today() && s.who === who);
      const note = clockNote && clockNote.id === p.id && Date.now() - clockNote.at < 120000 ? clockNote : null;
      const card = h('div',{class:'card kioskcard'}, once ? h('h2',null,'Hi, '+who.replace(' (sample)','')) : null,
        h('p',null, open ? (pendIn[open.id] ? 'Clocking in… saving your time.' : onBreak(open) ? 'On break since '+A.fmtTime(onBreak(open).s)+'.' : 'Clocked in since '+sinceText(open)+'.') : sentSay(p) ? sentSay(p)+'.' : 'You are clocked out.'),
        // Anchor 20 (a11): "0 h" here and "2 min" on My hours. The same figure, to the minute.
        h('p',{class:'small muted'},'This week so far: '+A.fmtHrs(hoursOf(weekHours(S().site, weekStart(today())), tp))+' · ', stopWaitSay(tp) ? h('span',{class:'stopwait'}, stopWaitSay(tp)+' · ') : null, h('a',{class:'myhourslink',href:'#/myhours'},'My hours and pay ›')),
        sch.length ? h('p',{class:'small muted'},'Scheduled today: '+sch.map(s => tShort(s.start)+' to '+tShort(s.end)).join(', ')) : null,
        h('div',{class:'row'},
          // Dec 27 (a11): no plain Clock out while an old clock-in asks for its stop time (it would make a 22-hour shift)
          open && staleOpen(open) ? null : open ? h('button',{class:'btn kioskmain',type:'button','data-outfor':p.id,onclick:tabletOut(p, once)},'Clock out')
               : inHide(p) ? null : h('button',{class:'btn kioskin kioskmain',type:'button',onclick:e => { const b = e.currentTarget; if (b.disabled || !tapOnce()) return;
                   b.disabled = true; b.textContent = 'Clocking in…'; const err = clockIn(p, 'tablet');
                   if (err){ b.disabled = false; b.textContent = 'Clock in'; return toast(err); }
                   const pu = openPunch(p); clockNote = {id:p.id, at:Date.now(), t:liveSave() ? 'Clocking in… saving your time.' : 'Clocked in'}; if (!liveSave()) toast('Clocked in'); A.route(); savedCheck(p, pu); }},'Clock in'),
          // Wave 12 (a11): on the store tablet Done locks, the same as Lock / switch person, and says so
          h('button',{class:'btn quiet kioskdone',type:'button',onclick:e=>{ if (!once && kioskOn()){
              // fixw37 (anchor 25, a11): a first-week clerk tapped Done to go home and stayed on the clock. Clocked in: ask first.
              if (open && !staleOpen(open)) return leaveAsk(e.currentTarget.parentNode, p);
              A.lockNow(); window.scrollTo(0, 0); return toast('Locked. The next person taps their name.'); }
            S().kioskWho = null; A.save(); untap(); document.querySelectorAll('#toasttray .toast[data-undo]').forEach(x => x.remove()); once ? A.go('home') : A.route(); }},
            // w29 (a11): a bare "Done" next to Clock out said nothing about what it finishes
            !once && kioskOn() ? 'Done: lock for the next person' : once ? 'Done: back to Home' : 'Done: next person')),
        // Wave 5 (zv293 #1): a PIN typed by the wrong person, or a name left tapped in. The way out: back to the PIN pad.
        // Under the buttons, so Clock in and Done don't move when it goes away (wave 4).
        // Wave 8 (zv317 #5, council r125): the owner stayed tapped in on the tablet and did not know how it locks.
        MGR.includes(p.tier) && !once && sharedDevice() ? h('p',{class:'small lockhow'}, A.lowLogin() ? 'The schedule, money and team screens are on your own phone, signed in as you. This tablet has its own sign-in.' : '🔓 Money, pay and team screens are open for you now. They lock again when you tap Done or Lock / switch person, after '+(+opts().lockMin || 2)+' minutes with no tap, or when the app is closed.') : null,
        open || !justTapped(tapped) && !leftOn(tapped) ? null : notYou(p, !leftOn(tapped) ? null : h('button',{class:'linkbtn notyou',type:'button',onclick:() => { S().kioskWho = null; clockNote = null; A.save(); untap(); A.route(); }},'Enter my own PIN')),
        // the "Clocked in" message goes under the buttons, so it doesn't push them down under a finger (wave 4)
        open && staleOpen(open) ? stopAsk(p, open, 'tablet') : null,
        open && !staleOpen(open) && closesNow(p) ? stillOn(who) : null, // Dec 27 anchor 8 (a10): before the closer leaves
        open ? null : leftBox(p), open ? null : refusedBox(p), !open && sentSay(p) ? stopSend(p, 'card') : null,
        note ? noteEl(note) : null,
        askedFor(p),
        open ? trainLine(p, A.levelOf(tapped)) : null,
        // Wave 4 (zv279): after Clock in, the break button took Done's place, so a second tap started a break. Done stays
        // second in the row; the break button sits on its own row below, and a tap in the first seconds after clocking in
        // only asks.
        open && !staleOpen(open) ? h('div',{class:'row kioskbreak'}, h('button',{class:'btn ghost',type:'button',onclick:()=>{
          if (!onBreak(open) && Date.now() - Date.parse(open.in) < 5000) return toast('You just clocked in. Tap Start meal break again in a moment if you really want a break.');
          breakTap(p); A.route(); }}, onBreak(open) ? 'End break' : 'Start meal break')) : null, open && onBreak(open) ? brkRules() : null);
      v.append(card);
      // Dec 27 anchor 10 (a11): the first-week card and "How much help?" were only on ← Home, not here after the PIN
      const fw = !once && sharedDevice() && window.SSRamp && SSRamp.firstWeek ? SSRamp.firstWeek() : null;
      if (fw) v.append(fw, (SSRamp.askMode && SSRamp.askMode()) || '');
      // Anchor 5 (a11): after a reload a clerk lands here, not on Home, and thought the buttons were gone. The main ones show here too.
      const bt = !once && sharedDevice() && A.homeTiles && A.homeTiles(['ringup', 'sell', 'cwant', 'refund', 'needowner', 'rough']);
      if (bt) v.append(h('section',{class:'card soft kioskbtns','aria-label':'Your buttons'}, h('b',null,'Your buttons'), bt, h('a',{class:'small',href:'#/home'},'All your buttons ›')));
      if (A.tillCard) v.append(A.tillCard(who)); v.append(checklistCard(who, !!card.querySelector('.stillon')));
      const ql = A.quickLog && A.quickLog(); if (ql) v.append(ql);
      // Wave 6: the auto-lock time is the owner's (or a manager's) setting, here on the tablet.
      const lockSel = h('select',{'aria-label':'Lock after',onchange:e => { opts().lockMin = +e.target.value; A.save(); toast('Saved. It goes back to Who\'s working after '+e.target.value+' minutes without a tap.'); }},
        [2, 5, 10, 15].map(m => h('option',{value:m,selected:(+opts().lockMin || 2) === m || null}, m+' minutes')));
      const lvl = A.levelOf(tapped), mgrHere = MGR.includes(lvl);
      if (lvl === 'owner' && !once && kioskOn()) { const r = ownLoginNote(tapped); if (r) v.append(r); }
      if (p && mgrHere && !once) v.append(h('div',{class:'card soft'}, h('b',null,'Manager options'),
        A.lowLogin() ? A.ownPhone('Change how soon this tablet locks') : h('label',{class:'f'},'With no tap for this long, go back to Who\'s working', lockSel),
        kioskOn() ? h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:()=>{ setKiosk(false); S().kioskWho = null; A.save(); A.go('home'); }},'Leave store mode on this device')) : null));
    });
  }

  // ---------- out sick and time off (wave 3, zv273; council r121 item 16) ----------
  // A record per person and day: sick, time off or other. No medical detail. Paid hours only if the store pays them.
  const away = () => { const x = X(); x.away = x.away || {}; return (x.away[S().site] = x.away[S().site] || []); };
  const AWAY = {sick:'Sick', off:'Time off', other:'Other'};
  function awayIn(wk){ // this week's records, from the list and from shifts marked out, one per person and day
    const end = addDays(wk, 7), out = away().filter(r => r.date >= wk && r.date < end).map(r => { const p = r.pid && team().find(y => y.id === r.pid); return Object.assign({src:'list'}, r, p ? {who:p.n} : {}); });
    sched().filter(s => s.out && s.date >= wk && s.date < end && !out.some(r => r.who === s.out.who && r.date === s.date))
      .forEach(s => out.push({who:s.out.who, date:s.date, why:s.out.why || 'sick', src:'shift', start:s.start, end:s.end}));
    return out.sort((a,b) => a.date.localeCompare(b.date));
  }
  // fixw39 (anchor 27, a08): the HR file had no attendance. One person's out sick / time off days (Timesheets' records and
  // shifts marked out), newest first. Reasons only (sick, time off, other), never health details.
  const awayOf = p => { if (!p || !ready2()) return []; const L = away().filter(r => awayFor(r, p)).map(r => ({date:r.date, why:r.why, hours:r.hours}));
    sched().filter(s => s.out && s.out.who && !shared(S().site, s.out.who) && A.samePerson(s.out.who, p.n) && !L.some(r => r.date === s.date)).forEach(s => L.push({date:s.date, why:s.out.why || 'sick'}));
    return L.sort((a, b) => b.date.localeCompare(a.date)).map(r => Object.assign(r, {say:AWAY[r.why] || 'Out'})); };
  const paidAway = (wk, p) => awayIn(wk).filter(r => awayFor(r, p)).reduce((t,r) => t + (+r.hours || 0), 0);
  // w16 (a05): each person's pay for a week, one calculation for Timesheets and the Weekly summary (paid time off in it)
  // Dec 28 (a09): each day at the rate in force that day (payDays); paid time off at its own day's rate
  const offPay = (wk, p) => awayIn(wk).filter(r => awayFor(r, p)).reduce((t,r) => t + (+r.hours || 0)*A.rateOn(p, r.date), 0);
  const weekPay = (wk, byWho) => { byWho = byWho || weekHours(S().site, wk); const dm = dayMins(S().site, wk);
    return team().filter(p => p.tier !== 'owner').map(p => { const m = hoursOf(byWho, p), x = payDays(p, dm[keyOf(p)], wk), off = paidAway(wk, p);
      return {p, m, off, rate:x.rate, rates:x.rates, x:Object.assign({}, x, {pay:x.pay + Math.round(offPay(wk, p)*100)/100})}; }); };
  // A manager's own paid time off waits for the owner (secure.sql keeps it as hoursAsk): not in pay until the owner says yes.
  const ownAway = p => { const me = S().tier === 'manager' && mePerson(); return !!(me && p && me.id === p.id); };
  const asksHours = r => +r.hoursAsk > 0 && !r.hours;
  const askBtns = (r, n) => { const nm = n.replace(' (sample)',''), hrs = A.fmtHrs(r.hoursAsk*60);
    const answer = yes => { const x = away().find(y => y.id === r.id); if (!x) return; if (yes) x.hours = +x.hoursAsk; delete x.hoursAsk;
      schedLog((yes ? 'Said yes to ' : 'Said no to ')+hrs+' paid time off for '+nm+' on '+fmtDay(r.date)); A.save(); toast(yes ? hrs+' paid for '+nm+'.' : 'Kept as time off, not paid.'); A.route(); };
    return [h('button',{class:'linkbtn',type:'button','aria-label':'Pay '+nm+' '+hrs+' for '+dayName(r.date),onclick:() => answer(true)},'Pay it'), ' ',
      h('button',{class:'linkbtn',type:'button','aria-label':'Do not pay '+nm+' for '+dayName(r.date),onclick:() => answer(false)},'Not paid')]; };
  function askLine(r, n){ if (!asksHours(r)) return null; const hrs = A.fmtHrs(r.hoursAsk*60);
    return S().tier !== 'owner' ? ' (asked for '+hrs+' paid, waiting for the owner)' : [' (asks for '+hrs+' paid) ', askBtns(r, n)]; }
  // The same ask under Asked of you, so it is counted there too
  const hoursRows = () => S().tier !== 'owner' ? [] : away().filter(asksHours).map(r => h('li',{class:'okrow'}, h('span',{class:'small muted'}, String(r.who || 'A manager').replace(' (sample)','')+(r.at ? ' · asked '+A.fmtTime(r.at) : '')),
    h('p',null, 'Paid time off: '+A.fmtHrs(r.hoursAsk*60)+' for '+dayName(r.date)+' ('+(AWAY[r.why] || 'Out').toLowerCase()+')'), h('div',{class:'row'}, askBtns(r, String(r.who || 'A manager')))));
  if (window.SSAreas) SSAreas.needs.push(() => S().tier !== 'owner' || !ready2() ? [] : away().filter(asksHours).map(r => ({t:String(r.who || 'A manager').replace(' (sample)','')+' asks for '+A.fmtHrs(r.hoursAsk*60)+' of paid time off, '+fmtDay(r.date), href:'#/timesheets/wk.'+weekStart(r.date), area:'people'})));
  function awayCard(wk){
    const recs = awayIn(wk), byWho = {};
    recs.forEach(r => (byWho[r.who] = byWho[r.who] || []).push(r));
    const ppl = team().filter(p => p.tier !== 'owner' && !p.left);
    const who = h('select',{name:'who','aria-label':'Who'}, ppl.map(p => h('option',{value:p.id}, shared(S().site, p.n) ? tellApart(p) : p.n)));
    const perOf = () => team().find(p => p.id === who.value);
    const day = h('input',{type:'date',name:'date',required:true,max:today(),value:today(),'aria-label':'Day'});
    const why = h('select',{name:'why','aria-label':'Reason'}, Object.entries(AWAY).map(([k,t]) => h('option',{value:k}, t)));
    const paid = h('input',{type:'number',name:'hours',min:'0',max:'24',step:'0.25',placeholder:'Leave blank if not paid','aria-label':'Paid hours'});
    const f = h('form',{class:'grid g2 awayform'},
      h('label',{class:'f'},'Who', who), h('label',{class:'f'},'Day', day), h('label',{class:'f'},'Reason', why),
      h('label',{class:'f'},'Paid hours (if the store pays for this time, or your state requires it)', paid),
      h('button',{class:'btn sm',type:'submit'},'Save'));
    f.addEventListener('submit', e => { e.preventDefault();
      if (!who.value || !/^\d{4}-\d\d-\d\d$/.test(day.value)) return toast('Pick who and the day');
      if (day.value > today()) return toast('For a coming day, mark the shift on Schedule.');
      if (away().some(r => (perOf() ? awayFor(r, perOf()) : r.who === who.value) && r.date === day.value)) return toast(perOf().n.replace(' (sample)','')+' already has a record for that day.');
      const per = perOf(), r = {id:uid(), who:per.n, pid:per && per.id, date:day.value, why:why.value, at:new Date().toISOString(), by:A.me && A.me()};
      // their own paid hours are an ask, here as in the database (secure.sql away_keep), so it reads as waiting at once
      const hrs = Math.min(24, +paid.value || 0), ask = hrs > 0 && ownAway(per); if (hrs > 0) r[ask ? 'hoursAsk' : 'hours'] = hrs;
      away().push(r);
      // their shift that day, never clocked in, shows as open with why (and leaves "never clocked in")
      if (!shared(S().site, r.who)) sched().filter(s => s.who === r.who && s.date === r.date && !punches().some(p => dayOf(p.in) === s.date && whoOf(S().site, p) === s.who))
        .forEach(s => { s.out = {who:s.who, why:r.why, at:r.at}; s.who = null; });
      if (r.date < wk || r.date >= addDays(wk,7)) tsWk = weekStart(r.date);
      A.save(); toast('Saved: '+r.who.replace(' (sample)','')+', '+AWAY[r.why].toLowerCase()+', '+dayName(r.date)+'.'+(ask ? ' The paid hours wait for the owner\'s OK.' : '')); A.route(); });
    return h('div',{class:'card awaycard'}, h('h2',null,'Out sick and time off'),
      recs.length ? h('ul',null, Object.entries(byWho).map(([n, list]) => h('li',null, h('b',null, n+': '),
        list.map((r, i) => [i ? ' · ' : '', AWAY[r.why] || 'Out', ' ', dayName(r.date), r.hours ? ' ('+A.fmtHrs(r.hours*60)+' paid)' : '', r.src === 'list' ? askLine(r, n) : null,
          r.src === 'list' && +r.hours > 0 && ownAway(team().find(p => p.id === r.pid) || person(r.who)) ? ' (only the owner changes this one)' : r.src === 'list' ? [' ', h('button',{class:'linkbtn',type:'button','aria-label':'Remove '+n+' '+dayName(r.date),onclick:() => {
            X().away[S().site] = away().filter(x => x.id !== r.id); schedLog('Removed the '+(AWAY[r.why] || 'out').toLowerCase()+' record for '+n.replace(' (sample)','')+' on '+fmtDay(r.date)); A.save(); toast('Removed'); A.route(); }},'Remove')] : null])))) : h('p',{class:'small muted'},'Nobody out this week.'),
      h('details',null, h('summary',null,'Someone was out sick or off'),
        h('p',{class:'small muted'},'Write only the reason: sick, time off or other. No health details. A coming shift: use Mark out sick on Schedule.'), f));
  }

  // Wave 3 (zv273): "the original times are kept" but a fixed punch showed only "fixed 1×". Each fix, before and after:
  // "Out 8:00 PM → 7:30 PM, by Max, Dec 24: left early". Timesheets and the Pay period screen (payperiod.js) show it.
  function fixText(p){
    const E = p.edits || [], same = (a, b) => a && b && dayOf(a) === dayOf(b);
    const t = (iso, other) => !iso ? 'no clock-out' : same(iso, other) ? clockT(iso) : A.fmtTime(iso);
    // Wave 5 (zv291 #2): a missed clock-in added on Timesheets says who added it, when and why.
    const ad = p.added ? ['Clock-in added (was missing), by '+String(p.added.by || '?').replace(/ \(sample\)$/,'')+', '+A.fmtDate(p.added.at).replace(/, \d{4}$/,'')+(p.added.why ? ': '+p.added.why : '')] : [];
    // Anchor 10 (a09, a07): "Fixed: Out no clock-out → Dec 26, 5:00 PM" read like code. "Clock-out added: 5:00 PM (was missing)".
    const one = (k, a, b, at) => !a ? k+' added: '+t(b, at)+' (was missing)' : !b ? k+' taken off (was '+t(a, at)+')' : k+' changed: '+t(a, b)+' → '+t(b, a);
    // fixw38 (anchor 26, a06): "Not a real shift" and "Counted again", each with who, when and why
    const nr = (p.notRealLog || []).map(x => (x.on ? 'Not a real shift (not in pay)' : 'Counted in pay again')+', by '+String(x.by || '?').replace(/ \(sample\)$/,'')+', '+A.fmtDate(x.at).replace(/, \d{4}$/,'')+(x.why ? ': '+x.why : ''));
    // a clock-out at its own start was never a real one (shutOpen): "added", not "changed: 9:50 AM to 6:05 PM" (hal)
    return ad.concat(nr, E.map((e, i) => { const was0 = e.was || {}, was = was0.out && was0.out === was0.in ? {in:was0.in, out:null} : was0, now = i + 1 < E.length ? (E[i+1].was || {}) : {in:p.in, out:p.out}, ch = [];
      if (was.in !== now.in && !(was.in && now.in && was.in.slice(0, 16) === now.in.slice(0, 16))) ch.push(one('Clock-in', was.in, now.in, now.out || was.out));
      if (was.out !== now.out) ch.push(one('Clock-out', was.out, now.out, now.in || was.in));
      return (ch.join('; ') || 'No time change')+', by '+String(e.by || '?').replace(/ \(sample\)$/,'')+', '+A.fmtDate(e.at).replace(/, \d{4}$/,'')+(e.why ? ': '+e.why : ''); }));
  }
  // Wave 3 (zv273, zv263 F4): Timesheets go one week at a time; payday needs the whole pay period (payperiod.js).
  function payPeriodLink(){
    const P = A.payPeriods; if (!P || !A.viewOn('payperiod')) return null;
    if (!P.isSet()) return S().tier === 'owner' ? h('p',{class:'small pplink'}, 'Pay every two weeks or twice a month? ', h('a',{href:'#/payperiod'},'Set the pay schedule and see the whole pay period ›'))
      : h('p',{class:'small pplink muted'}, 'The owner hasn\'t set the pay schedule yet.'); // Dec 27 (a09): the owner's call
    const per = P.duePeriod();
    return h('p',{class:'small pplink'}, h('a',{class:'btn ghost sm',href:'#/payperiod'}, 'Pay period '+A.fmtDate(per.start).replace(/, \d{4}$/,'')+' to '+A.fmtDate(per.end).replace(/, \d{4}$/,'')+' ›'), ' Hours, fixes and pay for payday, in one file.');
  }

  // A manager's own punch (the owner is not on the clock, so the owner fixes anyone's).
  const meNow = () => activeP() || mePerson();
  const selfPunch = p => { if (S().tier === 'owner') return false; const me = meNow(); return !!me && mine(p, me); };
  // Wave 6 (zv296, zv302, council r124 A2): a manager may ask to fix their own time (a fix or a missed clock-in). It waits
  // for the owner's OK and does not count in pay until then. The owner OKs or turns it down on Asked of you or Timesheets.
  // An ask: {id, kind:'fix'|'add', pu (the punch), pid, who, in, out, why, by, at, done?:'ok'|'no', doneBy?, doneAt?, late?}
  // late: the database made it from a clock time that came in too late or ran into another one (secure.sql). A manager may
  // answer those too, except about their own time.
  const okList = () => { const x = X(); x.pendOK = x.pendOK || {}; return (x.pendOK[S().site] = x.pendOK[S().site] || []); };
  const okWaiting = () => okList().filter(o => !o.done);
  const okFor = pu => okWaiting().find(o => o.kind === 'fix' && o.pu === pu.id);
  const okText = o => (o.kind === 'add' ? (o.late ? 'Late clock-in: ' : 'Add a missed clock-in: ') : o.late ? 'Change the times: ' : 'Fix my times: ')+(o.late ? A.fmtDate(o.in).replace(/, \d{4}$/, '')+', ' : '')+A.fmtTime(o.in)+' to '+(o.out ? A.fmtTime(o.out) : 'no clock-out')+(o.why ? '. Why: '+o.why : '');
  const canOK = o => S().tier === 'owner' || (!!o.late && isMgr() && !selfPunch(o));
  function okDecide(o, yes){
    if (!canOK(o)) return toast('Only the owner OKs a manager\'s own time.');
    const by = (A.me && A.me()) || 'Owner', nm = String(o.who || '').replace(/ \(sample\)$/, '');
    if (yes && o.kind === 'fix'){ const pu = punches().find(x => x.id === o.pu); if (!pu) return toast('That clock-in is gone. Turn this down instead.');
      (pu.edits = pu.edits || []).push({at:new Date().toISOString(), by, was:{in:pu.in, out:pu.out}, why:(o.why || '')+' ('+(o.late ? 'sent late, OK by '+by : 'asked by '+nm+', OK by the owner')+')'});
      pu.in = o.in; pu.out = o.out || null; }
    // anchor 9 (a08): a start with no stop (a manager's own refused clock-in) opens a clock-in, unless one is open already
    const op0 = yes && o.kind === 'add' && !o.out && team().find(p => p.id === o.pid), op = op0 && punches().find(pu => mine(pu, op0) && (!pu.out || pu.out > o.in) && !staleOpen(pu));
    if (op) return toast(String(o.who || '').replace(/ \(sample\)$/, '')+' already has a clock-in from '+A.fmtTime(op.in)+'. Turn this down instead.');
    if (yes && o.kind === 'add') punches().push({id:o.pu && !punches().some(x => x.id === o.pu) ? o.pu : uid(), pid:o.pid, who:o.who, in:o.in, out:o.out, brk:0, via:'added', by:(!A.demo && A.myEmail) || null, added:{by:o.by, at:o.at, why:o.why, ok:by}});
    Object.assign(o, {done:yes ? 'ok' : 'no', doneBy:by, doneAt:new Date().toISOString()});
    if (yes && A.timeFixDone) A.timeFixDone(o.who, S().tier === 'owner' ? 'The owner OK\'d it.' : by+' OK\'d it.');
    A.save(); toast(yes ? 'OK\'d. It counts in '+nm+'\'s hours and pay now.' : 'Turned down. '+nm+' sees that on Timesheets. Their hours stay as they were.'); A.route();
  }
  // One row per ask; the owner gets OK and Turn down, everyone else sees it waiting.
  const okRow = o => h('li',{class:'okrow'}, h('span',{class:'small muted'}, String(o.who || '').replace(/ \(sample\)$/, '')+' · asked '+A.fmtTime(o.at)),
    h('p',null, okText(o)),
    o.done ? h('span',{class:'chip '+(o.done === 'ok' ? 'calm' : 'grey')}, (o.done === 'ok' ? 'OK\'d by ' : 'Turned down by ')+(o.late && o.doneBy ? String(o.doneBy).replace(/ \(sample\)$/, '') : 'the owner'))
      : canOK(o) ? h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:() => okDecide(o, true)},'OK it'), h('button',{class:'btn ghost sm',type:'button',onclick:() => okDecide(o, false)},'Turn down'))
      : h('span',{class:'chip amber'}, o.late && !isMgr() ? 'Waiting for the owner or a manager to OK it' : 'Waiting for the owner\'s OK'));
  // For Asked of you (knowhow.js): the rows this person can OK.
  A.okRows = () => isMgr() && S().shifts && S().shifts.v === 1 ? okWaiting().filter(canOK).map(okRow).concat(hoursRows()) : [];
  // Wave 7 (zv305 #1, #2): team changes for the owner, kept with pay (managers and the owner only). A note (a PIN change
  // for a manager or the owner, anyone a manager added) has Seen. A new manager, or pay above the top staff rate, added
  // by a manager waits for the owner's OK and is not on the team until then.
  // {id, kind:'note'|'add', t, by, at, np?, rate?, em?, done?:'seen'|'ok'|'no', doneAt?}
  const teamAsks = () => { const s = PAY(); s.teamOK = s.teamOK || {}; return (s.teamOK[S().site] = s.teamOK[S().site] || []); };
  function teamNote(t, more, quiet){
    const o = Object.assign({id:uid(), kind:'note', t, by:(A.me && A.me()) || 'Someone', at:new Date().toISOString()}, more);
    const L = teamAsks(); L.unshift(o); if (L.length > 60) L.splice(60);
    if (A.pushOut && !quiet) A.pushOut('ownerq', 'Team change', t.slice(0, 120), '#/asked');
    return o;
  }
  // Round 4 (omar): the owner's own number wins, also when it is lower than what someone is paid now ("saved 16", and the
  // line still said $18). With no number yet: the highest staff pay, but not pay the owner OK'd for one person only (okOnce).
  const staffPaid = () => active().filter(p => !MGR.includes(p.tier) && rateOf(p) > 0);
  const topRate = () => { const set = hireTop(); return set != null ? set : Math.max(0, ...staffPaid().filter(p => !payOf(p).okOnce).map(rateOf)); };
  // New store (theo): with no staff pay yet, every clerk a manager added waited for the owner. The owner says once the most
  // a manager can start someone at. Kept in pay.setLog, which the server lets only the owner change. null: not asked yet.
  function hireTop(){ const L = PAY().setLog, e = (Array.isArray(L) ? L : []).filter(x => x && x.hireSite === S().site).pop(); return e ? +e.hireTop || 0 : null; }
  function setHireTop(n){ if (S().tier !== 'owner') return; A.ownLog({href:'#/team', hireSite:S().site, hireTop:n,
    t:n ? 'Managers can add staff at up to '+money(n)+'/h without asking' : 'Managers ask the owner before adding staff with pay'}); }
  // The owner's question, on Team and in Quick start, once someone is a manager and no staff pay is set. null: nothing to ask.
  let hireEdit = false;
  A.hireTopAsk = () => { if (S().tier !== 'owner' || !S().shifts || S().shifts.v !== 1) return null;
    const m = active().filter(p => p.tier === 'manager').map(p => bareN(p.n)), was = hireTop(); if (!m.length) return null;
    const who = m.length === 1 ? m[0] : 'a manager';
    if (was != null && !hireEdit) return h('p',{class:'small hiretopset'}, was ? (m.length === 1 ? who : 'A manager')+' can add staff at up to '+money(was)+'/h without asking you. ' : (m.length === 1 ? who : 'A manager')+' asks you before adding staff with pay. ',
      h('button',{class:'linkbtn small',type:'button',onclick:() => { hireEdit = true; A.route(); }},'Change'));
    if (was == null && topRate() > 0 && !hireEdit) return h('p',{class:'small hiretopset'}, (m.length === 1 ? who : 'A manager')+' can add staff at up to '+money(topRate())+'/h without asking you (the most you pay staff now). ',
      h('button',{class:'linkbtn small',type:'button',onclick:() => { hireEdit = true; A.route(); }},'Change'));
    const i = h('input',{type:'text',name:'hiretop',inputmode:'decimal',placeholder:'15.00',value:was || ''}), err = h('p',{class:'msg err small',role:'alert',hidden:true});
    const save = n => { setHireTop(n); hireEdit = false; A.save(); A.route(); toast(n ? 'Saved. '+(m.length === 1 ? who : 'A manager')+' can add staff at up to '+money(n)+'/h. Higher pay, or another manager, comes to you first.' : 'Saved. You OK each new person with pay.'); };
    return h('form',{class:'card soft hiretop',onsubmit:e => { e.preventDefault(); const n = A.amt(i.value); if (!(n > 0)){ err.textContent = 'Type an hourly pay, like 15.00, or tap Ask me each time.'; err.hidden = false; return i.focus(); } save(n); }},
      h('h2',null,'How much can '+who+' pay a new person?'), h('p',{class:'small'},'Up to this pay, '+who+' can add staff without you. Above it, or for a new manager, you OK it first.'),
      h('label',{class:'f'},'Most an hour, in $', i), err, h('div',{class:'row'}, h('button',{class:'btn sm',type:'submit'},'Save'), h('button',{class:'btn ghost sm',type:'button',onclick:() => save(0)},'Ask me each time'))); };
  // kept on their HR file (managers and the owner), where Text and Call already read it
  const setPhone = (p, ph) => { if (!ph) return; const s = S(); s.hr = s.hr || {}; s.hr.people = s.hr.people || {}; (s.hr.people[p.id] = s.hr.people[p.id] || {}).phone = ph; };
  const ownerNm = () => { const o = active().filter(p => p.tier === 'owner'); return o.length === 1 ? bareN(o[0].n) : 'the owner'; };
  async function teamDecide(o, yes){
    if (S().tier !== 'owner') return toast('Only the owner OKs this.');
    if (o.kind === 'login') return loginDecide(o, yes);
    if (o.kind === 'add' && yes && !team().some(p => p.id === o.np.id)){
      // The name may have been taken while this waited: two people under one name mix up hours and pay.
      if (nameTaken(o.np.n)) return toast('There is already a '+o.np.n+' on the team. Turn this down and ask for a last initial, so their hours and pay stay apart.');
      const over1 = !MGR.includes(o.np.tier) && o.rate > topRate(); // this OK is for this person: it moves no limit
      team().push(o.np); setRate(o.np, o.rate || 0, o); if (over1) setPay(o.np, 'okOnce', true); if (o.em) setPay(o.np, 'email', o.em); setPhone(o.np, o.ph); }
    Object.assign(o, {done:o.kind === 'note' ? 'seen' : yes ? 'ok' : 'no', doneAt:new Date().toISOString()});
    A.save(); A.route();
    if (o.kind === 'note') return toast('Marked seen.');
    const nm = o.np.n.replace(' (sample)','');
    if (!yes) return toast('Turned down. '+nm+' is not on the team.');
    const L = o.em ? await loginFor(o.np, o.em, null) : {msg:''}; toast('OK\'d. '+nm+' is on the team now.'+L.msg);
    if (L.trouble && A.showInviteTrouble) A.showInviteTrouble(L.trouble.email, L.trouble.name);
  }
  // Round 4 (omar, kit): a manager typed Kit's email, the app said the login was made, and Kit could not get in: only the
  // owner makes logins. Now the owner gets one row, "Send the invite?", and everyone reads the login as waiting until then.
  // {kind:'login', pid, em}; the level comes from Team when the owner reads it, never from the ask.
  const loginAsks = p => p ? teamAsks().filter(o => o.kind === 'login' && o.pid === p.id && o.em === String(payOf(p).email || '').toLowerCase()) : [];
  // 'wait': the owner has not answered; 'no': they said not now; '': nothing stands in the way
  const loginState = p => { const o = loginAsks(p)[0]; return !o ? '' : !o.done ? 'wait' : o.done === 'no' ? 'no' : ''; };
  const askLogin = (p, em, added) => { teamAsks().forEach(o => { if (o.kind === 'login' && o.pid === p.id && !o.done) Object.assign(o, {done:'old', told:true}); });
    teamNote(bareN((A.me && A.me()) || 'A manager')+(added ? ' added ' : ' asks for a login for ')+bareN(p.n)+(added && rateOf(p) ? ' at '+money(rateOf(p))+'/h' : '')+'. Send the invite?', {kind:'login', pid:p.id, em}); };
  // What the owner read is what is made: if the level or the email changed since this row was drawn, it is shown again first.
  const loginRow = o => { const p = active().find(x => x.id === o.pid); if (!p || p.tier === 'owner') return null; const nm = bareN(p.n), lvl = p.tier, em = o.em;
    return h('li',{class:'okrow teamok loginask'}, h('span',{class:'small muted'}, bareN(o.by)+' · '+A.fmtTime(o.at)),
      h('p',null, o.t), h('p',{class:'small'}, 'It makes '+possess(nm)+' login as '+A.tierName(p.tier)+' and emails the invite to '+o.em+'.'),
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:e => { const pn = active().find(x => x.id === o.pid), on = teamAsks().find(x => x.id === o.id) || o;
          if (!pn || pn.tier !== lvl || on.em !== em){ A.route(); return toast('This changed since you opened it. Read it again, then tap.'); }
          e.currentTarget.disabled = true; teamDecide(on, true); }},'Send the invite'),
        h('button',{class:'btn ghost sm',type:'button',onclick:() => teamDecide(o, false)},'Not now'))); };
  async function loginDecide(o, yes){
    const p = active().find(x => x.id === o.pid), end = d => { Object.assign(o, {done:d, doneAt:new Date().toISOString()}); A.save(); A.route(); };
    if (!yes || !p){ end('no'); return toast(p ? 'OK, no login for '+bareN(p.n)+' now. You can add it later under Team logins.' : 'That person is not on the team any more.'); }
    const r = onServer() ? await A.makeLogin({email:o.em, role:p.tier, name:p.n}) : {ok:true};
    if (!r.ok && r.step === 'login'){ A.route(); return toast('The login was not made: '+r.error); }
    if (!r.ok) o.trouble = true;
    end('ok'); const nm = bareN(p.n);
    if (A.pushOut) A.pushOut('team', 'Team change', 'The login for '+nm+' is ready', '#/team');
    if (!r.ok && A.showInviteTrouble) return A.showInviteTrouble(o.em, nm);
    toast(r.existed ? nm+' already has a login, so no email went out. They open the store\'s link and type their email.' : 'Done. The invite went to '+o.em+'.', {went:!r.existed});
  }
  // A login the owner made another way (Team logins) closes its ask.
  const loginsSeen = logins => { let n = 0; (logins || []).forEach(m => teamAsks().forEach(o => { if (o.kind === 'login' && o.em === String(m.email).toLowerCase() && (!o.done || o.done === 'no')){ Object.assign(o, {done:'ok', doneAt:new Date().toISOString()}); n++; } })); if (n) A.save(); };
  // What the owner answered, for the manager who asked: a line on Today and a card on Team until they tap Got it.
  const loginTold = () => S().tier === 'manager' && S().shifts && S().shifts.v === 1 ? teamAsks().filter(o => /^(add|login)$/.test(o.kind) && /^(ok|no)$/.test(o.done) && !o.told && o.doneAt > new Date(Date.now() - 7*864e5).toISOString() && A.samePerson(o.by || '', meName() || (A.me && A.me()) || '')) : [];
  const toldAns = o => { const p = o.kind === 'login' ? team().find(x => x.id === o.pid) : o.np, nm = bareN(p ? p.n : 'They'), ow = ownerNm(), Ow = ow.charAt(0).toUpperCase()+ow.slice(1);
    return o.kind === 'add' ? Ow+(o.done === 'ok' ? ' OK\'d '+nm+': they are on the team now' : ' turned down adding '+nm+'. They are not on the team')
      : o.done === 'no' ? Ow+' said not now to a login for '+nm+'. They clock in with their PIN on the store tablet'
      : o.trouble ? possess(nm)+' login is made, but the invite email did not go out. Copy the invite message on Team and text it'
      : possess(nm)+' login is ready. The invite went to '+o.em; };
  if (window.SSAreas) SSAreas.needs.push(() => loginTold().map(o => ({t:toldAns(o), href:'#/team', area:'people'})));
  function loginToldCard(){ const L = loginTold(); return L.length ? h('div',{class:'card loginready'}, h('h2',null,'The owner answered'), h('ul',null, L.map(o => h('li',null, toldAns(o)+'. ',
    h('button',{class:'btn quiet sm',type:'button',onclick:() => { o.told = true; A.save(); A.route(); }},'Got it'))))) : null; }
  // A start with no stop, for someone still working: a clock-in from that time, or the running one moved back to it. The
  // owner had no way to OK it: Timesheets asked for a stop time. '' = done, else why not.
  function startFor(per, at, why){
    const by = (A.me && A.me()) || S().tier, now = new Date().toISOString(), nm = per.n.replace(' (sample)',''), open = openPunch(per);
    if (at > now) return 'That start time has not come yet.';
    const clash = punches().find(pu => mine(pu, per) && pu !== open && !notOff(pu) && pu.out && pu.out > at);
    if (clash) return nm+' already has a clock-in then ('+A.fmtTime(clash.in)+'). Use Fix times on it on Timesheets.';
    if (open){ (open.edits = open.edits || []).push({at:now, by, was:{in:open.in, out:open.out}, why}); open.in = at; }
    else punches().push({id:uid(), pid:per.id, who:per.n, in:at, out:null, brk:0, via:'added', by:(!A.demo && A.myEmail) || null, added:{by, at:now, why}});
    if (A.timeFixDone) A.timeFixDone(per.n, 'Your start today is '+clockT(at)+'. You are clocked in.');
    A.save(); toast(nm+' is clocked in since '+clockT(at)+'. They clock out as usual.'); return ''; }
  // For Asked of you (knowhow.js): "I started at 9:40 AM" today, with no stop time, from someone else: one tap OKs it.
  A.startOK = a => { const m = /\bI started at (\d{1,2}:\d\d [AP]M)\b/.exec(a.q || ''), t = m && tmins(m[1]);
    if (!m || a.noPin || /\bstopped at\b|TIME FIX: This is /.test(a.q) || !isMgr() || !S().shifts || S().shifts.v !== 1 || fixDayOf(a) !== today()) return null;
    const ps = active().filter(p => A.samePerson(p.n, a.by)), per = ps.length === 1 ? ps[0] : null; if (!per || selfPunch({pid:per.id, who:per.n})) return null;
    const d = new Date(today()+'T00:00:00'); d.setHours(Math.floor(t / 60), t % 60); const at = d.toISOString(), open = openPunch(per);
    if (d > new Date() || open && (staleOpen(open) || open.in <= at) || punches().some(pu => pu !== open && mine(pu, per) && pu.out && pu.out > at)) return null;
    return h('div',{class:'row startok'}, h('button',{class:'btn sm',type:'button',onclick:() => { const e = startFor(per, at, 'Asked by '+bareN(per.n)+', OK by '+bareN((A.me && A.me()) || S().tier)); if (e) return toast(e); if (!a.done){ Object.assign(a, {reply:'OK\'d: you started at '+m[1]+'.', repliedBy:A.me(), repliedAt:new Date().toISOString(), done:'reply'}); A.save(); } A.route(); }}, 'OK: '+bareN(per.n).split(' ')[0]+' started at '+m[1]),
      h('span',{class:'small muted'},'Still working? They clock out as usual.')); };
  const teamRow = o => h('li',{class:'okrow teamok'}, h('span',{class:'small muted'}, String(o.by || '').replace(/ \(sample\)$/, '')+' · '+A.fmtTime(o.at)),
    h('p',null, o.t), o.kind === 'add' && o.em ? h('p',{class:'small'}, 'OK it also makes their login and emails the invite to '+o.em+'.') : null,
    o.kind === 'add' ? h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:() => teamDecide(o, true)},'OK it'),
        !MGR.includes(o.np.tier) && o.rate > topRate() ? h('button',{class:'btn ghost sm okhire',type:'button',onclick:() => { if (S().tier === 'owner') setHireTop(o.rate); teamDecide(o, true); }},'Yes, and anyone up to '+money(o.rate)+'/h from now on') : null,
        h('button',{class:'btn ghost sm',type:'button',onclick:() => teamDecide(o, false)},'Turn down'))
      : h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:() => teamDecide(o, true)},'Seen'), h('a',{class:'small',href:'#/team'},'Team ›')));
  // For Asked of you (knowhow.js): the owner's team changes to OK or see.
  A.teamOKRows = () => S().tier === 'owner' && S().shifts && S().shifts.v === 1 ? teamAsks().filter(o => !o.done).map(o => o.kind === 'login' ? loginRow(o) : teamRow(o)).filter(Boolean) : [];
  // Wave 5 (zv291 #2, council r123 #4): someone worked and never tapped in. The owner or a manager adds the punch
  // (who, day, in, out, why); it is marked as added, with who added it and why, and counts like any other.
  function addMissed(pickId, pickDay){
    const me = S().tier === 'owner' ? null : meNow();
    const ppl = team().filter(p => p.tier !== 'owner' && !over(p));
    if (!ppl.length) return null;
    // Wave 6 (zv296): Who starts empty, so nobody adds hours to the wrong person (or themselves) by default.
    const who = h('select',{name:'who','aria-label':'Who',required:true}, h('option',{value:'',selected:!pickId},'Pick who'), ppl.map(p => h('option',{value:p.id,selected:p.id === pickId || null}, shared(S().site, p.n) ? tellApart(p) : p.n)));
    const day = h('input',{type:'date',name:'date',required:true,max:today(),value:pickDay || today(),'aria-label':'Day'});
    const tin = h('input',{type:'time',name:'in',required:true,'aria-label':'Started'}), tout = h('input',{type:'time',name:'out',required:!me && S().tier !== 'owner','aria-label':'Stopped'});
    const why = h('input',{type:'text',name:'why',required:true,maxlength:'160',placeholder:'Forgot to clock in; worked 9 to 1','aria-label':'Why'});
    const f = h('form',{class:'grid g2 addmissed'},
      h('label',{class:'f'},'Who', who), h('label',{class:'f'},'Day', day),
      h('label',{class:'f'},'Started', tin), h('label',{class:'f'}, me ? 'Stopped (still working? leave it empty for your own start today)' : 'Stopped (still working? leave it empty)', tout),
      h('label',{class:'f'},'Why (kept with the record)', why),
      h('button',{class:'btn sm',type:'submit'},'Add the clock-in'));
    f.addEventListener('submit', e => { e.preventDefault();
      const per = team().find(p => p.id === who.value), ni = new Date(day.value+'T'+tin.value), no = new Date(day.value+'T'+tout.value);
      if (!per || !/^\d{4}-\d\d-\d\d$/.test(day.value)) return toast('Pick who and the day');
      if (day.value > today()) return toast('Only a day that has passed, or today.');
      // Anchor 9 (a08): a manager whose own clock-in was turned down logs a start alone (today, still working). It waits
      // for the owner's OK like any of their own times. Everyone else needs a stop time.
      const startOnly = !tout.value && (me ? per.id === me.id : S().tier === 'owner' && day.value === today());
      if (startOnly){ if (day.value !== today()) return toast('Only today\'s start can go without a stop time. Pick when you stopped.');
        if (isNaN(ni) || ni > new Date()) return toast('Pick the time you started. It can\'t be later than now.');
        if (punches().some(pu => mine(pu, per) && !pu.out && !staleOpen(pu))) return toast(me && per.id === me.id ? 'You are already clocked in. Clock out as usual.' : per.n.replace(' (sample)','')+' is already clocked in. Use Fix times on that clock-in instead.');
        if (!why.value.trim()) return toast('Say why. It is kept with the record.');
        // Someone else still working (the clock-in did not save): their shift starts now, and they clock out as usual
        if (!(me && per.id === me.id)){ const t = startFor(per, ni.toISOString(), why.value.trim()); if (t) return toast(t); tsFocus = '[data-pu]'; return A.route(); }
        okList().push({id:uid(), kind:'add', pid:per.id, who:per.n, in:ni.toISOString(), out:null, why:why.value.trim(), by:(A.me && A.me()) || S().tier, at:new Date().toISOString()});
        tsFocus = '.okcard'; A.save(); toast('Sent to the owner: you started at '+clockT(ni.toISOString())+', no stop time yet. It waits for the owner\'s OK.'); A.route(); return; }
      if (!tout.value) return toast('Pick the stop time.');
      if (isNaN(ni) || isNaN(no) || no <= ni) return toast('The stop time has to be after the start time.');
      if (no > new Date()) return toast('The stop time hasn\'t happened yet. Still working? They clock out as usual.');
      if (!why.value.trim()) return toast('Say why. It is kept with the record.');
      const clash = punches().find(pu => mine(pu, per) && new Date(pu.in) < no && (pu.out ? new Date(pu.out) : new Date()) > ni);
      if (clash) return toast(per.n.replace(' (sample)','')+' already has a clock-in then ('+A.fmtTime(clash.in)+'). Use Fix times on it instead.');
      if (longAsk(f, ni, no, tin)) return; // fixw37 (a09)
      const said = !!f._long; f._long = false;
      const by = (A.me && A.me()) || S().tier, at = ni.toISOString(), to = no.toISOString();
      if (me && per.id === me.id){ okList().push({id:uid(), kind:'add', pid:per.id, who:per.n, in:at, out:to, why:why.value.trim(), by, at:new Date().toISOString()});
        tsFocus = '.okcard'; A.save(); toast('Sent to the owner. It shows as "Waiting for the owner\'s OK" and counts in pay once the owner OKs it.'); A.route(); return; }
      const nid = uid(); tsFocus = '[data-pu="'+nid+'"]';
      punches().push({id:nid, pid:per.id, who:per.n, in:at, out:to, brk:0, via:'added', by:(!A.demo && A.myEmail) || null, added:{by, at:new Date().toISOString(), why:why.value.trim()}});
      if (said) longOk(punches()[punches().length - 1]);
      if (A.timeFixDone) A.timeFixDone(per.n, 'Added on Timesheets: '+dayName(day.value)+', '+clockT(at)+' to '+clockT(to)+'.');
      const wk = tsWk || weekStart(today()); if (day.value < wk || day.value >= addDays(wk, 7)) tsWk = weekStart(day.value);
      A.save(); toast('Added: '+per.n.replace(' (sample)','')+', '+dayName(day.value)+', '+clockT(at)+' to '+clockT(to)+'. It counts in pay and shows as added.'); A.route(); });
    return h('details',{class:'card addmissedcard',open:pickId ? true : null}, h('summary',null, h('b',null,'Add a missed clock-in')),
      h('p',{class:'small muted'}, 'Someone worked and never clocked in? Add the times here. It shows as added, with your name and why, on Timesheets, Pay period and the payroll file.'+(me ? ' Your own times wait for the owner\'s OK before they count in pay.' : '')), f);
  }

  // Wave 7 (zv311 #2): nothing told the manager who never clocked in. One line at the top: people with no clock-ins this
  // week who had a shift that has started (or, with no schedule this week, everyone at 0 h), with "Add a missed clock-in".
  // w31 (a09): it came back on every save, and on a Monday at 1 PM with no shifts yet. It lists only people whose
  // shift has ended (a week with no schedule: from Wednesday on), and is shown once per visit; after that it folds.
  let tsFocus = null, tsPick = null, tsPickDay = null, noClockSeen = {};
  window.addEventListener('hashchange', () => { if (!/^#\/timesheets\b/.test(location.hash)) noClockSeen = {}; });
  function noClockLine(wk, byWho){
    const now = new Date(), nowMin = now.getHours()*60 + now.getMinutes(), thisWk = wk === weekStart(today());
    const wkShifts = sched().filter(s => s.who && s.date >= wk && s.date < addDays(wk, 7)), ended = s => s.date < today() || (s.date === today() && tmin(s.end) > tmin(s.start) && tmin(s.end) <= nowMin);
    const none = team().filter(p => p.tier !== 'owner' && !over(p) && !hoursOf(byWho, p) && !punches().some(pu => mine(pu, p) && dayOf(pu.in) >= wk && dayOf(pu.in) < addDays(wk, 7)))
      .map(p => ({p, sh:wkShifts.filter(s => s.who === p.n && ended(s))})).filter(x => wkShifts.length ? x.sh.length : addDays(wk, 3) <= today());
    // Round 2 (dev): hours brought in from the old system for that week are said on their own line, not as "0 h"
    const oldH = A.bringHours && A.bringHours(wk, addDays(wk, 6)); if (oldH) for (let i = none.length - 1; i >= 0; i--) if (oldH.who.some(w => A.samePerson(w.n, none[i].p.n))) none.splice(i, 1);
    if (!none.length) return null;
    // a page can draw twice as it opens: the first 3 seconds of a visit still count as the first showing
    const key = wk+'|'+none.map(x => x.p.id).join(), again = noClockSeen.k === key && Date.now() - noClockSeen.at > 3000; if (noClockSeen.k !== key) noClockSeen = {k:key, at:Date.now()};
    const head = 'No clock-ins '+(thisWk ? 'this week' : 'that week')+': ';
    if (again) return h('details',{class:'small noclock noclockfold'}, h('summary',null, head+none.map(x => bareN(x.p.n)).join(', ')+' ›'),
      h('ul',null, none.map(x => h('li',null, h('button',{class:'linkbtn',type:'button',onclick:() => { tsPick = x.p.id; tsPickDay = x.sh.length ? x.sh[0].date : null; tsFocus = '.addmissedcard'; A.route(); }},'Add a missed clock-in for '+bareN(x.p.n))))));
    return h('div',{class:'msg warn noclock',role:'status'}, h('b',null, head),
      h('ul',null, none.map(x => h('li',null, x.p.n.replace(' (sample)','')+(x.sh.length ? ': scheduled '+x.sh.map(s => DOW[new Date(s.date+'T12:00:00').getDay()]).join(', ')+'. ' : ': 0 h. '),
        h('button',{class:'linkbtn',type:'button',onclick:() => { tsPick = x.p.id; tsPickDay = x.sh.length ? x.sh[0].date : null; tsFocus = '.addmissedcard'; A.route(); }},'Add a missed clock-in')))),
      // Wave 9 (zv325 #3): only the people at 0 h are named; it never says "everyone" when someone has hours
      h('p',{class:'small muted'}, wkShifts.length ? 'Did not work after all? Nothing to do.' : 'No shifts on the schedule '+(thisWk ? 'this week' : 'that week')+', so this lists the '+(none.length === 1 ? 'person' : 'people')+' with 0 h. Not working? Nothing to do.'));
  }

  // Dec 27 (a07, a09): a missed clock-out from last week was never flagged. Clock-ins of the last 3 weeks still open from
  // an earlier day, longer than 12 h, or ending an hour or more after closing (store hours, when known), not fixed yet.
  let tsOpen = false;
  const closeMin = d => { let w = null; try { w = (A.facts && A.facts.get('hours.week')) || (((S().handbook || {})[S().site] || {}).hours); } catch(e){}
    const x = w && w[DKEY[new Date(d+'T12:00:00').getDay()]]; return Array.isArray(x) && x[1] ? tmin(x[1]) : null; };
  // Dec 27 (security): "These are fine" OKs live in opts (staff can't change those), never on the punch itself.
  const lateOkOf = p => ((opts().lateOk || {})[p.id]) || null;
  // fixw37 (a09): "Save anyway" or "These hours are right" on a shift over 12 h, for those minutes. The owner still sees
  // one only a manager OK'd.
  const longOkOf = p => { const o = (opts().longOk || {})[p.id]; return o && o.m === minutesOf(p) && (S().tier !== 'owner' || o.tier === 'owner') ? o : null; };
  // a fix (with a reason) that left an already long day long was a look at it: not asked again (w15)
  // security (v420 read): an earlier long day kept long counts as looked at for managers only; the owner always sees it until an OK
  const keptLong = p => { if (S().tier === 'owner') return false; const e = (p.edits || []).slice(-1)[0], w = e && e.was; return !!(w && w.in && w.out && Date.parse(w.out) - Date.parse(w.in) > 12*36e5); };
  const longOk = p => { (opts().longOk = opts().longOk || {})[p.id] = {m:minutesOf(p), by:(A.me && A.me()) || S().tier, tier:S().tier, at:new Date().toISOString()}; };
  // fixw37 (a06): "These hours look right" for a pay period (Pay period) or a week (Timesheets): who checked and when, in
  // opts (staff can't change it): opts().hrsOk [{from, to, by, at}]. Staff see "Checked by Marta, Dec 28" on their hours.
  const hrsOkOf = (from, to) => (opts().hrsOk || []).filter(o => o.from <= to && from <= o.to).sort((a, b) => b.at.localeCompare(a.at))[0] || null;
  // fixw39 (security): marking a clock-in not real (or counting it again) after the check is a change too (notRealLog at)
  const hrsChanged = (o, who) => { const t = Date.parse(o.at), after = x => !!x && Date.parse(x) > t;
    return punches().some(pu => (!who || mine(pu, who)) && pu.in && dayOf(pu.in) >= o.from && dayOf(pu.in) <= o.to
      && ((pu.edits || []).some(e => after(e.at)) || (pu.notRealLog || []).some(e => after(e.at)) || (pu.added && after(pu.added.at)) || after(pu.in) || after(pu.out))); };
  const okDay = o => A.fmtDate(isoDay(new Date(o.at))).replace(/, \d{4}$/,'');
  const hrsOkSay = (o, who) => 'Checked by '+o.by+', '+okDay(o)+(hrsChanged(o, who) ? ' · changed since' : '');
  function hrsOkBox(from, to){
    if (!isMgr()) return null; const o = (opts().hrsOk || []).filter(x => x.from === from && x.to === to).pop();
    const mark = () => { const l = opts().hrsOk = (opts().hrsOk || []).filter(x => !(x.from === from && x.to === to));
      l.push({from, to, by:bareN(A.me && A.me()) || 'a manager', at:new Date().toISOString()}); if (l.length > 80) l.splice(0, l.length - 80); A.save(); A.route();
      toast('Marked: these hours look right. Staff see who checked them.'); };
    const again = o && hrsChanged(o);
    return h('p',{class:'small hrsok'}, o ? [h('span',{class:'chip '+(again ? 'amber' : 'calm')}, '✓ '+hrsOkSay(o)), ' '] : null,
      !o || again ? h('button',{class:'btn ghost sm',type:'button',onclick:mark}, o ? 'Check again: these hours look right' : 'These hours look right') : null); }
  A.hoursOk = {of:hrsOkOf, say:hrsOkSay, box:hrsOkBox};
  // fixw37 (a09): a shift or fix over 12 h asks in the page first: "That's 20 h (Sun 9:56 AM to Mon 8:00 AM). Right?"
  const longAt = d => d.toLocaleDateString('en-US',{weekday:'short'})+' '+clockT(d.toISOString());
  const longAsk = (f, ni, no, fix) => { if (f._long) return false; const m = Math.round((no - ni) / 6e4); if (m <= 12*60) return false;
    const old = f.querySelector('.longask'); if (old) old.remove();
    const box = h('div',{class:'msg warn longask',role:'alert'}, h('p',null, h('b',null,'That\'s '+A.fmtHrs(m)+' ('+longAt(ni)+' to '+longAt(no)+'). Right?')),
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:() => { f._long = true; box.remove(); f.requestSubmit(); }},'Save anyway'),
        h('button',{class:'btn ghost sm',type:'button',onclick:() => { box.remove(); if (fix) { fix.focus(); if (fix.select) try { fix.select(); } catch(e){} } }},'Fix the date')));
    f.querySelector('button[type=submit]').before(box);
    if (!f._longWatch){ f._longWatch = true; f.addEventListener('input', () => { f._long = false; const b = f.querySelector('.longask'); if (b) b.remove(); }); }
    return true; };
  function clockChecks(){
    const from = addDays(today(), -21);
    return punches().filter(p => p.in && dayOf(p.in) >= from).map(p => {
      if (!p.out) return staleOpen(p) ? {p, f:'No clock-out'+(p.asked ? (p.asked.copied ? ' (question copied)' : ' (asked them)') : '')} : null;
      if (missedOut(p) && !okFor(p)) return {p, f:selfPunch(p) ? 'No clock-out (your stop time waits for the owner\'s OK)' : 'No clock-out (stop time sent to you)'};
      // fixw37 (a09 PAYING-BLOCKER): a fix that made a 20 h shift was never flagged (fixed already). Over 12 h stays here
      // until the owner (or, for a manager, a manager) says the hours are right.
      if (minutesOf(p) > 12*60 && !okFor(p) && !longOkOf(p) && !keptLong(p)) return {p, f:'Long: '+hrs(minutesOf(p))+' h', long:true};
      if ((p.edits || []).length || okFor(p)) return null; // already fixed, or a fix is waiting
      const m = minutesOf(p), c = closeMin(dayOf(p.in)), o = new Date(p.out), om = (dayOf(p.out) > dayOf(p.in) ? 1440 : 0) + o.getHours()*60 + o.getMinutes();
      if (m > 12*60) return null; // OK'd above
      if (c != null && om - c >= 60 && !lateOkOf(p)) return {p, f:'Clocked out '+hrs(om - c)+' h after closing'};
      return null; }).filter(Boolean).sort((a, b) => b.p.in.localeCompare(a.p.in));
  }
  A.clockChecks = () => S().shifts && S().shifts.v === 1 ? clockChecks() : [];
  // Dec 27 anchor 12 (a06): typing open hours "10 to 6" made 10 evening clock-outs "after closing" without a word.
  // facts.js asks for these before and after the hours change; the new ones are named, with "These are fine" and "Change hours".
  A.lateChecks = () => A.clockChecks().filter(x => / after closing$/.test(x.f)).map(x => x.p.id);
  A.hoursFlagsSay = before => { if (!isMgr()) return; const ids = A.lateChecks().filter(id => !before.includes(id) && !selfPunch(punches().find(p => p.id === id) || {})), n = ids.length; if (!n) return;
    const t = A.undoToast('This marks '+n+' clock-out'+(n === 1 ? '' : 's')+' after closing as worth a look.', () => { const at = new Date().toISOString();
      const ok = opts().lateOk = opts().lateOk || {}; ids.forEach(id => { ok[id] = {by:A.me(), at}; }); A.save(); toast(n === 1 ? 'OK. That clock-out stays as it is.' : 'OK. Those '+n+' clock-outs stay as they are.'); A.route(); },
    30000, 'These are fine', {keep:true});
    t.append(' ', h('button',{class:'linkbtn',type:'button',onclick:() => { t.remove(); location.hash = '#/facts'; }},'Change hours')); };
  A.fixPunch = id => { const p = punches().find(x => x.id === id); if (!p) return; tsWk = weekStart(dayOf(p.in)); tsFocus = '[data-pu="'+id+'"]'; tsOpen = true;
    if (/^#\/timesheets/.test(location.hash)) A.route(); else location.hash = '#/timesheets'; };
  // Anchor 22 (a05): the week of Dec 20 listed Sam's Dec 27 clock-out. Only the shown week's items (this week also keeps
  // earlier ones: an old open clock-in stays in sight, w15), then "1 more in other weeks ›".
  const checkTop = (L0, wk) => { const cur = weekStart(today()), inWk = x => { const w = weekStart(dayOf(x.p.in)); return w === wk || (wk === cur && w < cur); }, L = L0.filter(inWk), o = L0.filter(x => !inWk(x));
    const go = x => () => { tsWk = weekStart(dayOf(x.p.in)); tsFocus = '[data-pu="'+x.p.id+'"]'; tsOpen = true; A.route(); };
    const more = o.length ? h('button',{class:'linkbtn checkmore',type:'button',onclick:go(o[0])}, o.length+' more in other weeks ›') : null;
    return L.length ? h('div',{class:'msg warn clockcheck',role:'status'}, h('b',null,'Check these: '),
      h('ul',null, L.map(x => h('li',null, whoOf(S().site, x.p).replace(' (sample)','')+': '+x.f+' ('+A.fmtTime(x.p.in)+'). ',
        h('button',{class:'linkbtn',type:'button',onclick:go(x)},'Fix times'),
        x.long ? [' · ', h('button',{class:'linkbtn longok',type:'button',onclick:() => { longOk(x.p); A.save(); toast('OK. Those '+A.fmtHrs(minutesOf(x.p))+' stay as they are.'); A.route(); }},'These hours are right')] : null))), more)
      : more ? h('p',{class:'small clockcheck'}, h('b',null,'Clock times to check: '), more) : null; };
  if (window.SSAreas) SSAreas.needs.push(() => { if (!isMgr()) return []; const L = A.clockChecks(); if (!L.length) return [];
    const x = L[0], nm = whoOf(S().site, x.p).replace(' (sample)','');
    // w23 (a09): a missed clock-out sat low on the list (often under "more"). It goes first, and the tap opens that record.
    return [{first:true, t:L.length === 1 ? nm+': '+(/^No clock-out( \(|$)/.test(x.f) ? 'no clock-out on '+dayName(dayOf(x.p.in))+(x.p.asked ? (x.p.asked.copied ? ' (question copied)' : ' (asked them)') : '') : x.f.toLowerCase()+' on '+dayName(dayOf(x.p.in)))+'. Fix it' : L.length+' clock times to check (missed clock-outs or long shifts). Fix '+nm+'\'s first', href:'#/timesheets/fix.'+x.p.id, area:'people'}]; });

  // ---------- timesheets (managers): hours, overtime, pay estimate, payroll CSV ----------
  function timesheets(v){
    v.append(head('Pay · '+A.site().name, 'Timesheets', 'Hours from the time clock, overtime after 40 hours a week ('+A.dayOvertimeSay()+'), and a pay estimate before taxes.'));
    v.lastChild.querySelector('p').classList.add('teach'); // p2: Expert opens it with the title's "?" (expert.js)
    if (!isMgr()){ v.append(A.needLevel('manager','Timesheets')); return; }
    if (A.backupNote) A.backupNote(v, 'the hours (download the timesheet each pay period)');
    return ensure().then(() => { // fixw30: returned, so a redraw puts back open parts and typing once it has drawn
      // w23 (a09): Today's "Fix it" opens that clock-in, unfolded (#/timesheets/fix.<id>), once
      { const m = /^fix\.(.+)$/.exec((A.param && A.param()) || ''), p = m && punches().find(x => x.id === m[1]);
        if (m){ try { history.replaceState(null, '', '#/timesheets'); } catch(e){} }
        if (p){ tsWk = weekStart(dayOf(p.in)); tsFocus = '[data-pu="'+p.id+'"]'; tsOpen = true; } }
      // fixw36 (a05): the Weekly summary's Labor row and Today's labor % open that week (#/timesheets/wk.<day>)
      { const m = /^wk\.(\d{4}-\d\d-\d\d)$/.exec((A.param && A.param()) || '');
        if (m){ tsWk = weekStart(m[1]); try { history.replaceState(null, '', '#/timesheets'); } catch(e){} } }
      // Dec 27 (a07): "See the days ›" on a pay run (#/timesheets/who.<id>.<start>.<end>): that person's days in that period
      const whoM = /^who\.([^.]+)\.(\d{4}-\d\d-\d\d)\.(\d{4}-\d\d-\d\d)$/.exec((A.param && A.param()) || ''), whoP = whoM && team().find(t => t.id === whoM[1]);
      if (whoP && !tsWk) tsWk = weekStart(whoM[2]);
      // Anchor 9 (a05, a08, a09): on Sunday evening Timesheets opened on the new, empty week (0 h for everyone). Until
      // someone clocks in this week, it opens on last week, and says so. (Once someone has, is out sick or off, or a
      // scheduled shift has started, this week shows.)
      const cur = weekStart(today()), inWk = (a, b) => punches().some(p => p.in && dayOf(p.in) >= a && dayOf(p.in) < b), nowM = new Date().getHours()*60 + new Date().getMinutes();
      const begun = sched().some(s => s.who && s.date >= cur && (s.date < today() || (s.date === today() && tmin(s.start) <= nowM)));
      const lastDflt = !tsWk && !inWk(cur, addDays(cur, 7)) && !awayIn(cur).length && !begun && inWk(addDays(cur, -7), cur) ? (today() === cur ? 'Week started today; showing last week.' : 'No clock-ins this week yet; showing last week.') : '';
      const wk = tsWk || (lastDflt ? addDays(cur, -7) : cur), byWho = weekHours(S().site, wk), thisWk = wk === cur, checks = clockChecks();
      // Round 56 (zv259): the hours come first, right under the title; the how-and-why sits below them.
      const top = h('div',{class:'ts-top'}), hd = v.querySelector('.head'); hd ? hd.after(top) : v.append(top);
      A.add(top, A.sameNameCard && A.sameNameCard(A.route));
      if (whoP){ const L = punches().filter(p => mine(p, whoP) && dayOf(p.in) >= whoM[2] && dayOf(p.in) <= whoM[3]).sort((a, b) => a.in.localeCompare(b.in));
        top.append(h('div',{class:'card whodays'}, h('h2',null, bareN(whoP.n)+': days worked, '+A.fmtDate(whoM[2]).replace(/, \d{4}$/,'')+' to '+A.fmtDate(whoM[3]).replace(/, \d{4}$/,'')),
          L.length ? h('ul',{class:'list'}, L.map(p => h('li',null, dayName(dayOf(p.in))+' · '+clockT(p.in)+' to '+(p.out ? clockT(p.out) : 'no clock-out')+' · '+A.fmtHrs(minutesOf(p))))) : h('p',{class:'muted'},'No clock-ins in these days.'),
          // w33: the total from rangeMins, the one rule the pay run uses for these dates
          (() => { const dd = rangeMins(S().site, whoM[2], whoM[3])[keyOf(whoP)] || {}, ds = Object.keys(dd), ot = ds.reduce((t, d) => t + dd[d].ot, 0);
            return h('p',null, h('b',null,'Total: '+A.fmtHrs(ds.reduce((t, d) => t + dd[d].m, 0))), ot ? ' ('+A.fmtHrs(ot)+' overtime)' : ''); })(),
          h('div',{class:'row'}, h('a',{class:'btn ghost sm',href:'#/payroll'},'‹ Back to the pay run'), h('a',{class:'linkbtn',href:'#/timesheets'},'Close')))); }
      top.append(h('div',{class:'row'},
        h('button',{class:'btn quiet sm',type:'button',onclick:()=>{ tsWk = addDays(wk,-7); A.route(); }},'‹ Last week'),
        h('b',null,(thisWk ? 'This week, ' : 'Week of ')+A.fmtDate(wk)),
        h('button',{class:'btn quiet sm',type:'button',onclick:()=>{ tsWk = addDays(wk,7); A.route(); }},'Next week ›'),
        thisWk ? null : h('button',{class:'linkbtn',type:'button',onclick:()=>{ tsWk = cur; A.route(); }},'Back to this week')), lastDflt ? h('p',{class:'small muted lastdflt'}, lastDflt) : '', checkTop(checks, wk) || '', payPeriodLink() || '', (A.bringHours && A.bringHours(wk, addDays(wk, 6)) || {}).el || '', noClockLine(wk, byWho) || '');
      const rows = weekPay(wk, byWho);
      const outs = awayIn(wk);
      const tb = h('tbody');
      rows.forEach(r => tb.append(h('tr',null, h('td',null,r.p.n, outs.some(o => awayFor(o, r.p)) ? h('div',{class:'small muted'}, outs.filter(o => awayFor(o, r.p)).map(o => (AWAY[o.why] || 'Out')+' '+DOW[new Date(o.date+'T12:00:00').getDay()]).join(', ')+(r.off ? ' · '+A.fmtHrs(r.off*60)+' paid' : '')) : null), h('td',null,A.fmtHrs(r.x.reg)),
        h('td',null, r.x.ot ? h('span',{class:'chip amber'}, A.fmtHrs(r.x.ot)) : '0'), h('td',null,r.rates.map(money).join(' / ')), h('td',null,money(r.x.pay)))));
      const total = rows.reduce((t,r) => t + r.x.pay, 0);
      top.append(h('div',{class:'card'},
        h('div',{class:'tablewrap',tabindex:'0',role:'region','aria-label':'Timesheet'},
          h('table',{class:'t'}, h('thead',null,h('tr',null,h('th',null,'Person'),h('th',null,'Regular'),h('th',null,'Overtime'),h('th',null,'Rate'),h('th',null,'Pay before taxes'))), tb)),
        h('p',null, h('b',null,'Total: '+money(total)), A.expertOn && A.expertOn() // p2 (p07): Expert keeps the figure, the why goes behind "?"
          ? [h('span',{class:'small muted'},' With employer taxes: about '+money(A.withTax(total))+'. '), h('span',{class:'small muted teach'}, A.payTaxSay()+' '+A.payTax(A.withTax(total))+'. Money and the weekly summary count labor that way.')]
          : h('span',{class:'small muted'},' '+A.payTaxSay()+' With them, this week costs about '+money(A.withTax(total))+': '+A.payTax(A.withTax(total))+'. Money and the weekly summary count labor that way.')), A.missedNote(wk, addDays(wk, 6)), hrsOkBox(wk, addDays(wk, 6)),
        h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:()=>download('payroll-'+wk+'.csv','text/csv',
          toCsv([['Week starting','Name','Regular hours','Overtime hours','Paid sick or time off hours','Rate','Gross pay'], ...rows.map(r => [wk, r.p.n, ...[r.x.reg, r.x.ot, r.off*60].map(m => Math.round(m / 0.6) / 100), r.rates.map(x => x.toFixed(2)).join(' / '), r.x.pay.toFixed(2)])]))},'Download this week (.csv)'))));
      top.append(awayCard(wk));
      const recent = punches().filter(p => dayOf(p.in) >= wk && dayOf(p.in) < addDays(wk,7)).sort((a,b) => b.in.localeCompare(a.in));
      // Punches that look wrong (zv259): no clock-out, much longer than the scheduled shift, or a past shift never clocked in.
      const flagOf = p => { const n = whoOf(S().site, p), d = dayOf(p.in), m = minutesOf(p);
        if (brkOdd(p)) return 'Break never ended';
        if (staleOpen(p)) return 'No clock-out';
        const plan = sched().filter(s => s.date === d && s.who === n).reduce((t,s) => t + shiftMin(s), 0);
        if (plan && m > plan + 120) return 'Long: '+hrs(m)+' h, scheduled '+hrs(plan)+' h';
        if (!plan && m > 12*60) return 'Long: '+hrs(m)+' h';
        return ''; };
      const missed = sched().filter(s => s.who && s.date >= wk && s.date < addDays(wk,7) && (s.date < today() || (s.date === today() && tmin(s.end) < new Date().getHours()*60 + new Date().getMinutes()))
        && !punches().some(p => dayOf(p.in) === s.date && whoOf(S().site, p) === s.who)).sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start));
      const flags = recent.filter(p => !checks.some(x => x.p === p)).map(p => ({p, f:flagOf(p)})).filter(x => x.f); // the rest are under Check these
      if (flags.length || missed.length) top.append(h('div',{class:'card tsflags'}, h('h2',null,'Check these before payroll'),
        h('ul',null, flags.map(x => h('li',null, h('b',null, whoOf(S().site, x.p)+': '), x.f+' ('+A.fmtTime(x.p.in)+'). '+(x.p.out ? (brkOdd(x.p) ? 'The break runs to the clock-out, so they may be short hours. ' : '') : 'Those hours keep counting until it\'s fixed. ')+'Fix it under Clock-ins below.')),
          missed.map(s => h('li',null, h('b',null, s.who+': '), 'Scheduled '+dayName(s.date)+' '+tShort(s.start)+' to '+tShort(s.end)+', never clocked in. If they did work, add it under Add a missed clock-in below. If not, nothing to do.')))));
      // Fixing a punch keeps the original times, who changed it, when and why (federal and Wisconsin time records).
      const local = iso => { if (!iso) return ''; const d = new Date(iso); return isoDay(d)+'T'+pad(d.getHours())+':'+pad(d.getMinutes()); };
      // Dec 27 (a09): the fix form showed no scheduled end. "Scheduled until 5 PM" fills the clock-out in one tap.
      const schedEnd = p => { const n = whoOf(S().site, p), d = dayOf(p.in), s = sched().filter(x => x.date === d && x.who === n).sort((a, b) => b.end.localeCompare(a.end))[0];
        // fixw35 (a09): no shift that day: when they usually leave (their clock-outs that weekday, last 8 weeks), if any
        const t = s && tmin(s.end) > tmin(s.start) ? s.end : !p.out ? usualOut(p) : null; if (!t) return null; const end = d+'T'+t, nm = bareN(n).split(' ')[0];
        return h('p',{class:'small schedend'}, (s ? 'Scheduled until ' : 'No shift that day. '+nm+' usually leaves around ')+tLong(t)+'. ', new Date(end) < new Date(p.in) ? null : h('button',{class:'btn ghost sm',type:'button',onclick:e => { const f = e.target.closest('form'), w = f.elements.why;
          f.elements.out.value = end; if (!w.value) w.value = 'Forgot to clock out; used '+(s ? 'the scheduled end' : 'their usual time')+' ('+tLong(t)+')'; }},'Use '+tLong(t)), ' Not sure when they left? Check with '+nm+'.'); };
      const usualOut = p => { const own = team().find(t => mine(p, t)), wd = new Date(p.in).getDay(), d0 = dayOf(p.in); if (!own) return null;
        // fixw37 (a08): Sam had never worked a Sunday, so nothing showed. Then their clock-outs on any day.
        const past = punches().filter(x => x !== p && x.out && mine(x, own) && dayOf(x.out) === dayOf(x.in) && dayOf(x.in) < d0 && dayOf(x.in) >= addDays(d0, -56)), same = past.filter(x => new Date(x.in).getDay() === wd);
        const outs = (same.length ? same : past).map(x => q15(new Date(x.out))).filter(Boolean).sort();
        return outs.length ? outs[Math.floor(outs.length / 2)] : null; };
      // w23 (a08): no clock-out and no good guess: ask them. A Tell note "When did you leave on Sat Dec 26?"; the record shows Asked.
      // The stop time they sent from Today's card (stopAsk). hal: the answer was in, and this box still said "once they answer".
      const saidOut = p => { const a = ((S().knowhow || {}).asks || []).find(a => a && a.site === S().site && !a.done && A.samePerson(a.by, whoOf(S().site, p)) && /TIME FIX: I did not clock out on /.test(a.q || '') && fixDayOf(a) === dayOf(p.in));
        const m = a && / and stopped at (\d{1,2}:\d\d [AP]M)/.exec(a.q), t = m && tmins(m[1]); if (t == null) return null;
        const d = new Date(dayOf(p.in)+'T00:00:00'); d.setHours(Math.floor(t / 60), t % 60); if (d <= new Date(p.in)) d.setDate(d.getDate() + 1); return {at:d.toISOString()}; };
      const askLeft = p => { const own = team().find(t => mine(p, t)); if (!own || own.tier === 'owner' || selfPunch(p) || !missedOut(p)) return null; const nm = bareN(own.n).split(' ')[0], sd = saidOut(p);
        if (sd) return h('p',{class:'small saidout'}, h('span',{class:'chip calm'},'Answered'), ' '+nm+' says they stopped at '+clockT(sd.at)+'. It is filled in above: check it, then tap Save the fix.');
        if (p.asked) return h('p',{class:'small askedleft'}, h('span',{class:'chip amber'}, p.asked.copied ? 'Copied' : 'Asked'), p.asked.copied ? ' You copied the question for '+nm+' ('+A.fmtTime(p.asked.at)+'). Text it to them, then fix the time here once they answer. ' : ' '+nm+' was asked when they left ('+A.fmtTime(p.asked.at)+'). Fix the time here once they answer. ', pinSlot(own, 'offer'));
        const day = tellDay(dayOf(p.in)), txt = 'When did you leave on '+day+'? You have no clock-out that day. Tell me the time so I can fix it. From '+bareN(meName() || A.me())+'.';
        // Anchor 22 (a06): "Sam was asked" when Sam has no login to read it. No login: the words to copy first, never "asked".
        if (!reaches(own)) return h('p',{class:'small asknologin'}, h('b',null, nm+' has no login: copy this to text them. '), h('q',null, txt), ' ',
          h('button',{class:'btn ghost sm askleft askcopy',type:'button',onclick:() => { if (!tellPost(own.n, txt)) return toast('Could not find '+nm+' on the team list.');
            if (A.copy) A.copy(txt); p.asked = {at:new Date().toISOString(), by:(A.me && A.me()) || S().tier, copied:true}; tsFocus = '[data-pu="'+p.id+'"]'; A.save(); A.route();
            const t = tellSaid(own.n, txt, ''); if (t && t.dataset) t.dataset.ask = p.id; }},'Copy'), ' ', smsTo(own, txt), ' ', pinSlot(own, 'offer'));
        return h('p',{class:'small'}, h('button',{class:'btn ghost sm askleft',type:'button',onclick:() => {
          if (!tellPost(own.n, txt)) return toast('Could not find '+nm+' on the team list.');
          p.asked = {at:new Date().toISOString(), by:(A.me && A.me()) || S().tier}; tsFocus = '[data-pu="'+p.id+'"]'; A.save(); A.route(); const t = tellSaid(own.n, txt, 'Asked '+nm+'. It shows at the top of their Today until they tap Got it.'); if (t && t.dataset) t.dataset.ask = p.id; }},'Ask '+nm+' for the time'), ' ', pinSlot(own, 'offer')); };
      // w24 (a09): once the time is fixed, the "When did you leave?" note is answered: it now says the fixed time
      const askClose = p => { if (!p.asked || !p.out) return ''; const own = team().find(t => mine(p, t)), day = tellDay(dayOf(p.in));
        const txt = 'Fixed: your clock-out on '+day+' is '+clockT(p.out)+'. Tell '+bareN(meName() || A.me()).split(' ')[0]+' if that\'s wrong.';
        const n = own && tells().find(x => x.pid === own.id && x.text.indexOf('When did you leave on '+day) === 0);
        if (n && !n.seen) Object.assign(n, {text:txt, at:new Date().toISOString()}); else if (own) tellPost(own.n, txt);
        p.askDone = Object.assign({}, p.asked, {done:new Date().toISOString()}); delete p.asked;
        // w30 (a09): the "has no login… Copy the message" pop-up for this question closes with it
        document.querySelectorAll('#toasttray .toast[data-ask="'+p.id+'"]').forEach(x => x.remove());
        // w28 (a09): it said "Sam's question is answered" when Sam asked nothing. The manager asked.
        return own ? 'Your question to '+bareN(own.n).split(' ')[0]+' is closed: you added '+clockT(p.out)+'.' : ''; };
      // Anchor 20 (a07): a fixed day can fall in a later pay run than the one being paid. Say which (owner: the pay schedule is theirs).
      const runSay = d => { const PP = A.payPeriods; if (S().tier !== 'owner' || !PP || !PP.isSet || !PP.isSet()) return '';
        try { const per = PP.periodOf(d), pd = PP.payday(per); return ' This lands in the '+PP.span(per)+' pay run ('+(pd < today() ? 'payday was ' : 'payday ')+fmtDay(pd)+').'; } catch(e){ return ''; } };
      const fixForm = p => { const f = h('form',{class:'grid g2'},
          h('label',{class:'f'},'Clocked in', h('input',{type:'datetime-local',name:'in',required:true,value:local(p.in)})),
          h('label',{class:'f'},'Clocked out', h('input',{type:'datetime-local',name:'out',value:missedOut(p) ? local((saidOut(p) || {}).at) : local(p.out)})),
          schedEnd(p), askLeft(p),
          h('label',{class:'f'},'Why (kept with the record)', h('input',{type:'text',name:'why',required:true,'data-need':'Type why first. It\'s kept with the record.',maxlength:'160',value:missedOut(p) && saidOut(p) ? 'Forgot to clock out; they said '+clockT(saidOut(p).at) : '',placeholder:'Forgot to clock out; left at 6 PM'})),
          h('button',{class:'btn sm',type:'submit'},'Save the fix'));
        f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f), ni = new Date(String(d.get('in'))), no = d.get('out') ? new Date(String(d.get('out'))) : null;
          if (isNaN(ni) || (no && (isNaN(no) || no <= ni))) return toast('The clock-out has to be after the clock-in.');
          if (ni > new Date() || (no && no > new Date())) return toast('That time hasn\'t happened yet.');
          if (((no || new Date()) - ni) > 24*36e5) return toast('That is more than 24 hours. Check the dates.');
          const own = team().find(t => mine(p, t)), hit = own && punches().find(pu => pu !== p && mine(pu, own) && new Date(pu.in) < (no || new Date()) && (pu.out ? new Date(pu.out) : new Date()) > ni);
          if (hit) return toast('That overlaps another clock-in of theirs ('+A.fmtTime(hit.in)+'). Those hours would count twice.');
          if (no && longAsk(f, ni, no, f.elements.out)) return;
          const said = !!f._long; f._long = false;
          tsFocus = '[data-pu="'+p.id+'"]';
          if (selfPunch(p)){ okList().push({id:uid(), kind:'fix', pu:p.id, pid:(meNow() || {}).id, who:whoOf(S().site, p), in:ni.toISOString(), out:no ? no.toISOString() : null, why:String(d.get('why')).trim(), by:(A.me && A.me()) || S().tier, at:new Date().toISOString()});
            const shut = no && staleOpen(p); if (shut) shutOpen(p, 'phone');
            A.save(); toast(shut ? 'Sent to the owner: you stopped at '+clockT(no.toISOString())+'. Those hours count once the owner OKs it. You can clock in and add other days now.' : 'Sent to the owner. Your hours stay as they are until the owner OKs it.'); A.route(); return; }
          (p.edits = p.edits || []).push({at:new Date().toISOString(), by:(A.me && A.me()) || S().tier, was:{in:p.in, out:p.out}, why:String(d.get('why')).trim()});
          p.in = ni.toISOString(); const oldOut = p.out; p.out = no ? no.toISOString() : null; const b = onBreak(p) || (oldOut && (p.breaks||[]).find(x => x.e === oldOut && !p.brkOk)); if (b && p.out) b.e = p.out; if (A.timeFixDone) A.timeFixDone(whoOf(S().site, p), 'Fixed on Timesheets.');
          if (said) longOk(p);
          const closed = askClose(p); A.save(); toast('Saved. The original times are kept with the fix.'+(closed ? ' '+closed : '')+runSay(dayOf(p.in))); A.route(); });
        // Wave 6 (council r124 A2): a manager's fix to their own time waits for the owner's OK (it was refused in wave 5).
        if (brkOdd(p) && !selfPunch(p)){ const mins = h('input',{type:'number',min:'0',max:'600',step:'1',required:true,'aria-label':'Break minutes'});
          const bf = h('form',{class:'row brkfix'}, h('label',{class:'f'},'End break was never tapped. How many minutes was the break?', mins), h('button',{class:'btn sm',type:'submit'},'Save the break'),
            h('button',{class:'btn ghost sm',type:'button',onclick:() => { p.brkOk = {by:A.me(), at:new Date().toISOString()}; A.save(); A.route(); }},'It really was '+hrs((p.breaks||[]).filter(b => b.e === p.out).reduce((a,b) => a + brkMin(b, p), 0))+' h'));
          bf.addEventListener('submit', e => { e.preventDefault(); const b = (p.breaks||[]).find(x => x.e === p.out), n = +mins.value; if (!b || mins.value === '' || !(n >= 0)) return toast('Type the minutes');
            const end = new Date(Date.parse(b.s) + n * 6e4); if (end > new Date(p.out)) return toast('That is longer than the time left before they clocked out.');
            (p.edits = p.edits || []).push({at:new Date().toISOString(), by:(A.me && A.me()) || S().tier, was:{in:p.in, out:p.out, brk:b.e}, why:'End break was never tapped; break was '+n+' minutes'});
            b.e = end.toISOString(); p.brkOk = {by:A.me(), at:new Date().toISOString()}; A.save(); toast('Saved. The hours are right now.'); A.route(); });
          return h('div',null, bf, h('details',null, h('summary',null,'Fix times'), f)); }
        const wait = okFor(p); if (wait) return h('p',{class:'small ownfix'}, h('span',{class:'chip amber'},'Waiting for the owner\'s OK'), ' '+okText(wait)+'. Pay uses the times above until then.');
        if (selfPunch(p)) f.prepend(h('p',{class:'small muted'},'Your own time: the owner OKs it before it counts in pay.'));
        return [h('details',null, h('summary',null,'Fix times'), f), notRealBox(p)]; };
      // fixw38 (anchor 26, a06): a clock-in that wasn't work (a test, a tap by mistake) leaves pay but stays on the record,
      // with who, when and why. Owner or manager; never on your own clock-in; not on a clock-in still running today.
      const notRealBox = p => { if (!isMgr() || selfPunch(p) || (!p.out && !staleOpen(p) && !notOff(p))) return null;
        const mark = (on, why) => { const by = (A.me && A.me()) || S().tier, at = new Date().toISOString();
          (p.notRealLog = p.notRealLog || []).push({on, by, at, why});
          if (on) p.notReal = {by, byId:(meNow() || {}).id || null, at, why}; else delete p.notReal;
          tsFocus = '[data-pu="'+p.id+'"]'; A.save(); A.route();
          toast(on ? 'Taken out of pay: '+bareN(whoOf(S().site, p))+', '+A.fmtTime(p.in)+'. The record stays, with your reason.' : 'Counted in pay again. The record keeps both changes.'); };
        if (p.notReal) return h('p',{class:'small notrealon'}, h('span',{class:'chip grey'},'Not a real shift: 0 h in pay'), ' ', h('button',{class:'linkbtn',type:'button',onclick:() => mark(false)},'Count it in pay again'));
        const why = h('input',{type:'text',name:'nrwhy',maxlength:'160','aria-label':'Why it is not a real shift',placeholder:'Test clock-in; tapped by mistake'});
        const f = h('form',{class:'grid notrealform'}, h('label',{class:'f'},'Why (kept with the record)', why),
          h('button',{class:'btn ghost sm',type:'submit'},'Not a real shift (remove from pay, keep the record)'));
        f.addEventListener('submit', e => { e.preventDefault(); const w = why.value.trim(); if (!w){ why.focus(); return toast('Type why first. It\'s kept with the record.'); } mark(true, w); });
        return h('details',{class:'notreal'}, h('summary',null,'Not a real shift?'), f); };
      const brkText = p => { const u = unpaidMin(p), n = brkSeen(p).length + (p.brk ? 1 : 0); const z = (p.breaks||[]).length - brkSeen(p).length; // a break taken off still says so here: the time under it is paid
        return (n ? ' · '+(u ? u+' min unpaid break' : 'paid break only') : '')+(z ? ' · '+(z > 1 ? z+' breaks' : 'break')+' taken off'+(p.breaks||[]).filter(b => b.undo).map(b => ' (started '+clockT(b.s)+')').join('') : ''); };
      const VIA = {phone:'📱 own phone', tablet:'🔢 tablet PIN', added:'✍️ added on Timesheets'};
      // w31 (a06, a09): the badge says how this punch was recorded; if that person has no PIN now, it says so.
      const gone = p => (p.via === 'tablet' || p.outVia === 'tablet') && (VIA[p.via] || (p.out && VIA[p.outVia])) ? pinSlot(team().find(t => mine(p, t)), 'gone') : null;
      // fixw36 (a08): "own phone" only when it was a phone; an older punch with no device kept says "own login". The device
      // is kept at clock-in only (the server lets a clock-out change out, outVia, outBy and breaks, nothing else).
      const DEV = {phone:'📱 own phone', tablet:'📱 own login on a tablet', computer:'💻 own login on a computer'};
      const viaOf = (via, dev) => via === 'phone' ? DEV[dev] || '📱 own login' : VIA[via];
      const viaText = p => { const a = viaOf(p.via, p.dev), b = p.out && viaOf(p.outVia, p.via === 'phone' ? p.dev : null); return a || b ? ' · '+(a || '?')+(b && b !== a ? ', out by '+b : '') : ''; };
      pinsPaint(v);
      A.add(top, addMissed(tsPick, tsPickDay)); tsPick = tsPickDay = null;
      // Asks to fix a manager's own time: waiting, and those answered in the last week.
      const wk7 = new Date(Date.now() - 7*864e5).toISOString(), oks = okList().filter(o => !o.done || o.doneAt > wk7);
      if (oks.length) top.append(h('div',{class:'card okcard'}, h('h2',null,(oks.some(o => o.late) ? 'Waiting for an OK (' : 'Waiting for the owner\'s OK (')+okWaiting().length+')'),
        h('p',{class:'small muted'},'These count in pay only after an OK. A manager\'s own time needs the owner. A late or doubled time from someone\'s device can be OK\'d by the owner or a manager: ask them first if it looks off.'), h('ul',{class:'asklist'}, oks.map(okRow))));
      { const bl = A.bringLink && !punches().length && A.bringLink('Hours in another system?', 'Bring them in as a record'); if (bl) top.append(bl); }
      const recRow = p => h('div',{class:'item','data-pu':p.id}, h('b',null,whoOf(S().site, p)), notOff(p) ? null : flagOf(p) ? h('span',{class:'chip amber'}, flagOf(p)) : null, p.added ? h('span',{class:'chip'},'Added') : null, h('span',{class:'small muted'}, A.fmtTime(p.in)+' to '+(p.out ? A.fmtTime(p.out) : 'still clocked in')+brkText(p)+viaText(p), gone(p)),
        ...fixText(p).map(t => h('span',{class:'small fixline'}, t)), fixForm(p));
      // Anchor 11 (a09): a long week was a long scroll on a phone. The newest 5, and any that need a look, stay open.
      const keep = (p, i) => i < 5 || !p.out || !!flagOf(p) || p.added || (p.edits || []).length || !!okFor(p), more = recent.filter((p, i) => !keep(p, i));
      top.append(h('div',{class:'card'}, h('h2',null, thisWk ? 'Clock-ins this week' : 'Clock-ins, week of '+A.fmtDate(wk)),
        recent.length ? [h('div',{class:'list'}, recent.filter(keep).map(recRow)), more.length ? h('details',{class:'tsmore'}, h('summary',null,'The other '+more.length+' clock-ins ›'), h('div',{class:'list'}, more.map(recRow))) : null] : h('p',{class:'muted'},(thisWk ? 'No one has clocked in yet this week.' : 'No one clocked in that week.')+' People clock in on Today on their own phone once their login is linked on Team, or with their PIN in Store mode.'),
        h('details',{class:'small'}, h('summary',null,'About these records'),
          h('p',{class:'small muted'},'Keep these for at least 3 years (' + (A.taxState().wi ? 'federal and Wisconsin rules' : 'the federal rule; check your state\'s rule') + '). Some states want longer: New York is 6 years. Fixes keep the original times and the reason. Each time shows how it was recorded: on the person\'s own phone (their login) or with their PIN on the store tablet.'))));
      // Wave 7 (zv311 #7): after adding or fixing a clock-in the page jumped to the bottom. It stays on that record.
      if (tsFocus){ const sel = tsFocus, op = tsOpen; tsFocus = null; tsOpen = false; setTimeout(() => { const el = v.querySelector(sel), fold = el && el.closest('details.tsmore'); if (fold) fold.open = true; if (op && el) el.querySelectorAll('details').forEach(d => { if (!d.closest('.brkfix')) d.open = true; }); if (el && el.scrollIntoView) el.scrollIntoView({block:'center'}); }, 60); }
    });
  }

  // ---------- checklists editor (managers) ----------
  function checklists(v){
    v.append(head('Daily · '+A.site().name, 'Checklists', bossHere() ? 'Opening and closing steps your team ticks off each day. One step per line.' : 'Tap each step when it\'s done.'));
    // w30 (a08): "Go: Open the store" on Today landed at the top of this page, which looked like nothing happened.
    // #/checklists/open (or /close) opens that list and scrolls to it.
    // Once per visit: a redraw (a tick, a sync) or a tap on the other list doesn't jump back.
    const p0 = A.param && A.param(), pp = (p0 === 'open' || p0 === 'close') && (clJump !== location.hash || Date.now() - clJumpAt < 1500) ? p0 : null;
    if (pp && clJump !== location.hash){ clJump = location.hash; clJumpAt = Date.now(); } if (pp) partPick = pp;
    const toCard = () => { if (!pp) return; setTimeout(() => { const c = v.querySelector('.cl-progress'), card = c && c.closest('.card'); if (!card || !card.isConnected) return;
      card.scrollIntoView({block:'start'}); const b = card.querySelector('.cl-steps input[type=checkbox]:not(:checked)') || card; b.focus({preventScroll:true}); }, 0); };
    return ensure().then(() => {
      if (!bossHere()){ v.append(checklistCard(meName())); toCard(); return; }
      const L = baseLists();
      const f = h('form',{class:'grid'},
        h('label',{class:'f'},'Opening steps', h('textarea',{name:'open',rows:'6'}, L.open.join('\n'))),
        h('label',{class:'f'},'Closing steps', h('textarea',{name:'close',rows:'6'}, L.close.join('\n'))),
        h('button',{class:'btn',type:'submit'},'Save checklists'));
      f.addEventListener('submit', e => { e.preventDefault(); A.timing && A.timing.unit(1); const d = new FormData(f), split = s => String(s).split('\n').map(x => x.trim()).filter(Boolean);
        // today's ticks from before steps kept their words: write the words down before the list changes
        const td = X().checks[S().site+':'+today()] || {}; Object.keys(td).forEach(k => { const m = /^(open|close)(\d+)$/.exec(k); if (m && td[k] && !td[k].t && (L[m[1]] || [])[+m[2]]) td[k].t = L[m[1]][+m[2]]; });
        if (A.facts) A.facts.setChecklist('open', split(d.get('open'))).then(() => A.facts.setChecklist('close', split(d.get('close')))).then(() => { toast('Saved. The handbook, Ask a question and training use the same steps.'); A.route(); }, e => toast(e.message));
        else { X().lists[S().site] = {open:split(d.get('open')), close:split(d.get('close'))}; A.save(); toast('Saved'); A.route(); } });
      const long = ['open','close'].filter(k => (L[k]||[]).length > 9);
      if (long.length) f.append(h('p',{class:'msg'}, 'Your '+long.map(k => k === 'open' ? 'opening' : 'closing').join(' and ')+' list has more than 9 steps. Short lists get done: keep the 5 to 9 steps that really matter, and move the rest to a how-to note.'));
      // Ticking comes first, editing one tap below (bot playtest, Dec 9: the owner tapped "Open the store" and landed in an editor).
      v.append(checklistCard(meName()), h('details',{class:'card'}, h('summary',null, h('b',null,'Change the steps')), f)); toCard();
      const reps = (X().reports || []).filter(r => r.site === S().site);
      v.append(h('div',{class:'card'}, h('h2',null,'Reports: steps not done and repairs'),
        h('p',{class:'small muted'},'A report with a photo is a record, not hearsay. Talk it through with the person before it goes in their file.'),
        reps.length ? h('div',{class:'list'}, reps.map(r => h('div',{class:'item'}, h('b',null, r.task), h('span',{class:'small muted'}, 'Reported by '+r.by.replace(' (sample)','')+' · '+A.fmtTime(r.at)+(r.note ? ' · '+r.note : '')),
          r.photo ? h('img',{src:r.photo,alt:'Photo for: '+r.task,class:'proof'}) : null,
          h('div',{class:'row'}, h('span',{class:'chip '+(r.status==='open'?'amber':'calm')}, r.status==='open'?'Open':'Handled'),
            r.status === 'open' ? h('button',{class:'btn quiet sm',type:'button',onclick:()=>{ r.status = 'handled'; A.save(); A.route(); }},'Mark handled') : null)))) : h('p',{class:'muted'},'No reports.')));
    });
  }

  A.register({id:'shifts', name:'Shifts and time clock', what:'Weekly schedule, store-mode tablet with PINs, clock in and out, timesheets with overtime and a payroll export.', tiers:['staff','lead','manager','owner'],
    views:{schedule:{t:'Schedule', ic:'📅', render:schedule}, kiosk:{t:'Store mode', ic:'🔢', render:v => kiosk(v)}, clock:{t:'Clock in or out', ic:'⏱️', render:v => kiosk(v, true), hidden:true},
           checklists:{t:'Checklists', ic:'✅', render:checklists}, myhours:{t:'My hours and pay', ic:'💵', render:myHours, hidden:true}, team:{t:'Team', ic:'👥', render:teamView, min:'manager'}, timesheets:{t:'Timesheets', ic:'⏱️', render:timesheets, min:'manager'}}});
  // Owner card on Home: who is clocked in right now and this week's labor estimate
  A.ownerHooks.push(v => { ensure().then(() => {
    const on = punches().filter(p => !p.out && !staleOpen(p)), old = punches().filter(staleOpen), wk = weekStart(today()), byWho = weekHours(S().site, wk);
    // fixw35 (a06): the same sum as Timesheets' Total (paid time off in it), and the open clock-ins not counted said
    const cost = weekPay(wk, byWho).reduce((t,r) => t + r.x.pay, 0), oldWk = old.filter(p => dayOf(p.in) >= wk).length;
    // Dec 27 (a05): a clock-in left open since an earlier day is not "clocked in"
    v.append(h('div',{class:'card'}, h('h2',null,'Staff right now'),
      h('p',null, on.length ? 'Clocked in: '+on.map(p => whoOf(S().site, p)).join(', ') : 'Nobody is clocked in.'),
      old.map(p => h('p',{class:'small staleon'}, whoOf(S().site, p).replace(' (sample)','')+': probably forgot to clock out (since '+sinceText(p)+'). Not counted in pay. ', h('button',{class:'linkbtn',type:'button',onclick:() => A.fixPunch(p.id)},'Fix it'))),
      h('p',{class:'small muted'},'Labor so far this week: '+money(cost)+' before taxes, as on ', h('a',{href:'#/timesheets/wk.'+wk},'Timesheets'), (A.openSay ? A.openSay(oldWk) : '')+'.')));
  }); });
  // A device left in store mode opens straight to the PIN pad, even after a restart.
  if (kioskOn()){ try { const ks = localStorage.getItem('shop-steady-kiosk'); if (A.D.SITES.some(x => x.id === ks)){ S().site = ks; A.save(); } } catch(e){}
    document.body.classList.add('kiosk'); if (!/^#\/kiosk/.test(location.hash)) location.replace('#/kiosk'); }
  // Teach your store (knowhow.js): add a taught job to the checklist in one tap; each step links to its how-to.
  // With the store facts layer (facts.js), the checklist is its open/close routines; otherwise the list kept here.
  const curList = part => baseLists()[part] || [];
  A.checklistHas = (part, t) => curList(part).some(x => x.toLowerCase() === String(t).toLowerCase());
  A.checklistAdd = (part, t) => { if (A.checklistHas(part, t)) return; const next = curList(part).concat(String(t).trim());
    // the first line added beside taught how-tos: the other list's starter steps are saved with it
    if (taughtOnly()){ const other = part === 'open' ? 'close' : 'open', keep = curList(other); return A.facts.setChecklist(other, keep).then(() => A.facts.setChecklist(part, next)); }
    if (A.facts && A.facts.setChecklist) return A.facts.setChecklist(part, next);
    const L = baseLists(); X().lists[S().site] = {open:(L.open || []).slice(), close:(L.close || []).slice()}; X().lists[S().site][part] = next; A.save(); };
  // For How it went (handoff.js): from day d to day e, who worked and how long, the opening and closing steps nobody ticked on
  // a day someone worked (the same steps the list counts), and what was reported. No pay in it.
  A.recapStaff = (d, e) => { if (!isMgr() || !ready2()) return {days:[], hours:[], missed:[], reports:[]};
    const pu = punches().filter(p => p.in && dayOf(p.in) >= d && dayOf(p.in) <= e && !notOff(p)), by = new Map(), days = [...new Set(pu.map(p => dayOf(p.in)))].sort(), missed = [];
    pu.forEach(p => { const n = bareN(whoOf(S().site, p)); by.set(n, (by.get(n) || 0) + minutesOf(p)); });
    days.forEach(x => { const done = X().checks[S().site+':'+x] || {}; ['open', 'close'].forEach(part => { if (x === today() && part === 'close') return;
      const L = lists()[part] || [], all = L.map((t, i) => [t, i]).filter(([t]) => !stepOff(t) && !ownStep(t)), left = all.filter(([, i]) => !tickId(done, part, i)).map(([t]) => t);
      if (left.length) missed.push({d:x, part, done:all.length - left.length, total:all.length, left}); }); });
    // Round 4 (omar): the page said it shows what was missed and left out a clock-out nobody made and a shift nobody clocked in for
    const gaps = pu.filter(p => missedOut(p)).map(p => ({d:dayOf(p.in), n:bareN(whoOf(S().site, p)), at:p.in}));
    const noIn = sched().filter(s => s.who && s.date >= d && s.date <= e && s.date < today() && (person(s.who) || {}).tier !== 'owner' && !awayOf(person(s.who)).some(r => r.date === s.date) && !punches().some(p => p.in && dayOf(p.in) === s.date && A.samePerson(whoOf(S().site, p), s.who)))
      .map(s => ({d:s.date, n:bareN(s.who), s:spanSay(s)})).sort((a, b) => a.d.localeCompare(b.d));
    return {days, gaps, noIn, hours:[...by].map(([n, min]) => ({n, min})), missed, reports:(X().reports || []).filter(r => r.site === S().site && r.at && dayOf(r.at) >= d && dayOf(r.at) <= e)}; };
  // One person's days for "How did Sky do?" (handoff.js): clock in and out beside the plan, and the list steps they ticked and
  // the ones left. No pay, and nothing the managers' own screens don't show. null: not someone on this team, or an owner.
  A.recapOne = (id, d, e) => { if (!isMgr() || !ready2()) return null; const p = team().find(x => x.id === id); if (!p || p.tier === 'owner') return null;
    const pu = punches().filter(q => q.in && mine(q, p) && !notOff(q) && dayOf(q.in) >= d && dayOf(q.in) <= e).sort((a, b) => a.in.localeCompare(b.in)), days = [...new Set(pu.map(q => dayOf(q.in)))],
      plan = x => sched().filter(s => s.date === x && s.who && A.samePerson(s.who, p.n)).map(spanSay).join(' and ');
    const clock = pu.map(q => { const x = dayOf(q.in), on = !q.out && !staleOpen(q), no = missedOut(q); return {d:x, t:clockT(q.in)+(on ? ', still clocked in' : no ? ', no clock-out written yet' : ' to '+clockT(q.out)+' ('+A.fmtHrs(minutesOf(q))+')')+(plan(x) ? '. Planned '+plan(x) : '')+(q.added ? '. Added afterward' : (q.edits || []).length ? '. Time fixed afterward' : '')}; });
    sched().filter(s => s.who && A.samePerson(s.who, p.n) && s.date >= d && s.date <= e && s.date < today() && !days.includes(s.date) && !awayOf(p).some(r => r.date === s.date)).forEach(s => clock.push({d:s.date, t:'planned '+spanSay(s)+', no clock-in'}));
    const steps = days.flatMap(x => { const done = X().checks[S().site+':'+x] || {}, others = punches().some(q => q.in && dayOf(q.in) === x && !notOff(q) && !mine(q, p));
      return ['open', 'close'].map(part => { if (x === today() && part === 'close' && pu.some(q => !q.out)) return null;
        const all = (lists()[part] || []).map((t, i) => [t, i]).filter(([t]) => !stepOff(t) && !ownStep(t)), tk = all.map(([t, i]) => [t, done[tickId(done, part, i)]]), by = tk.filter(([, k]) => k && A.samePerson(k.by || '', p.n)).map(([t]) => t), left = tk.filter(([, k]) => !k).map(([t]) => t);
        return !all.length || (!by.length && others) ? null : {d:x, part, by, left, total:all.length, others}; }).filter(Boolean); });
    return {id, n:bareN(p.n), days, clock:clock.sort((a, b) => a.d.localeCompare(b.d)), steps, mins:pu.reduce((a, q) => a + minutesOf(q), 0)}; };
  // The owner's Today, the day after (or once everyone has clocked out): a link to each person's page, for a manager too.
  A.recapPeople = () => { if (!isMgr() || !ready2() || !A.VIEWS.recap) return null; const on = punches().some(q => !q.out && !staleOpen(q)), worked = x => active().filter(p => p.tier !== 'owner' && !(mePerson() && mePerson().id === p.id) && punches().some(q => q.in && !notOff(q) && mine(q, p) && dayOf(q.in) === x));
    const t = today(), d = !on && worked(t).length ? t : addDays(t, -1), L = worked(d); if (!L.length) return null;
    return h('p',{class:'small recappeople'}, d === t ? 'Today, on one page: ' : 'Yesterday, on one page: ', L.map((p, i) => [i ? ' · ' : '', h('a',{href:'#/recap/'+d+'.'+d+'.'+p.id}, 'How did '+bareN(p.n)+' do? ›')])); };
  // On their card on Team: the last day they worked, in the last two weeks.
  const recapOneLink = p => { if (!A.VIEWS.recap || p.tier === 'owner') return null; const d = punches().filter(q => q.in && !notOff(q) && mine(q, p)).map(q => dayOf(q.in)).sort().pop();
    return d && d >= addDays(today(), -14) ? h('p',{class:'small recapone'}, h('a',{href:'#/recap/'+d+'.'+d+'.'+p.id}, 'How did '+bareN(p.n)+' do on '+tellDay(d)+'? ›')) : null; };
  // Dec 26 anchor 3 (a10): someone already clocked out today (and not back in): the time they left, else ''.
  const outAtToday = name => { const L = punches().filter(p => dayOf(p.in) === today() && A.samePerson(whoOf(S().site, p), name));
    if (!L.length || L.some(p => !p.out)) return ''; return clockT(L.map(p => p.out).sort().slice(-1)[0]); };
  // w23 (a08, a09): what this manager changed today, for "Add today's changes" on Note to the owner. They edit it before it goes.
  // w24 (a08, a09): grouped, one line per person ("Max Mon–Thu 9am–5pm"), a sick day with who covers, a shift added and
  // removed again left out, plus the time questions sent and the drawer counts.
  const daysSay = L => { const ds = [...new Set(L)].sort(), dw = d => DOW[new Date(d+'T12:00:00').getDay()];
    if (addDays(ds[0], 6) < ds[ds.length - 1]) return ds.map(tellDay).join(', ');
    const run = ds.every((d, i) => !i || d === addDays(ds[i-1], 1));
    return run && ds.length > 2 ? dw(ds[0])+'–'+dw(ds[ds.length - 1]) : ds.map(dw).join('/'); };
  const spanSay = s => tShort(s.start)+'–'+tShort(s.end);
  // fixp5 (p13): since (a day): everything from that day on, for "Add everything since …" while the owner is away
  A.todayChanges = since => { if (!isMgr() || !S().shifts || S().shifts.v !== 1) return [];
    const d0 = since && since < today() ? since : today(), inR = at => at && dayOf(at) >= d0 && dayOf(at) <= today(), me = A.me && A.me(), byMe = (at, by) => inR(at) && by && me && A.samePerson(by, me), log = ((X().log || {})[S().site] || []).filter(l => byMe(l.at, l.by)).reverse();
    const cur = id => sched().find(x => x.id === id), made = new Set(log.filter(l => /^(add|cover|give)$/.test(l.k)).map(l => l.id));
    const groups = new Map(), covers = [], rest = [];
    log.forEach(l => { const sh = l.id && cur(l.id);
      if (/^(add|cover|give)$/.test(l.k)){ if (!sh || !sh.who && l.k !== 'add') return;
        if (sh.who && (sh.out || sh.coverFor)){ if (!covers.includes(sh)) covers.push(sh); return; }
        const key = (sh.who || '')+'|'+sh.start+'|'+sh.end; if (!groups.has(key)) groups.set(key, {sh, ds:[]}); groups.get(key).ds.push(sh.date); return; }
      if (l.k === 'rm' && (made.has(l.id) || sh)) return; // added and removed today, or put back
      if (l.k === 'time' && (!sh || made.has(l.id))) return; // the group line shows the new times
      rest.push(l.t); });
    // w31 (a09): "Max Mon–Thu" did not say which week. Lines are grouped under "Week of Jan 4: …".
    const wks = new Map(); [...groups.values()].forEach(g => { const ds = [...g.ds].sort(), w = weekStart(ds[0]), k = weekStart(ds[ds.length - 1]) === w ? w : '';
      if (!wks.has(k)) wks.set(k, []); wks.get(k).push((g.sh.who ? bareN(g.sh.who) : 'Open shift')+' '+daysSay(g.ds)+' '+spanSay(g.sh)); });
    const out = [...wks.entries()].sort((a, b) => a[0].localeCompare(b[0])).flatMap(([w, L]) => w ? ['Week of '+fmtDay(w)+': '+L.join(', ')] : L);
    const said = [];
    covers.forEach(sh => { const o = sh.out || {who:sh.coverFor, why:'sick'}; said.push({who:o.who, date:sh.date});
      out.push(bareN(o.who)+' '+(OFFWORD[o.why] || 'out')+' '+tellDay(sh.date)+', '+bareN(sh.who)+' covers '+spanSay(sh)); });
    out.push(...rest);
    away().filter(r => byMe(r.at, r.by) || (since && r.why === 'sick' && inR(r.at))).forEach(r => { /* since: every sick call */ const nm = awayName(r), t = nm+' '+(OFFWORD[r.why] || 'out')+' '+tellDay(r.date);
      if (said.some(k => k.date === r.date && (k.who === r.who || A.samePerson(bareN(k.who), nm)))) return;
      if (r.why === 'off' && log.some(l => l.t.indexOf('Approved time off for '+nm) === 0)) return; out.push(t); });
    punches().forEach(p => (p.edits || []).filter(e => byMe(e.at, e.by)).forEach(e => out.push('Fixed '+bareN(whoOf(S().site, p))+'\'s '+(e.was && !e.was.out && p.out ? 'clock-out' : 'time')+' '+tellDay(dayOf(p.in))+(e.why ? ' ('+e.why+')' : ''))));
    // fixw38 (anchor 26, a09): a PIN set today (never the PIN itself)
    team().filter(p => p.pinSet && byMe(p.pinSet.at, p.pinSet.by)).forEach(p => out.push('Set a PIN for '+bareN(p.n)));
    punches().filter(p => p.added && byMe(p.added.at, p.added.by)).forEach(p => out.push('Added a missed clock-in for '+bareN(whoOf(S().site, p))+' on '+tellDay(dayOf(p.in))));
    punches().filter(p => p.asked && (!p.out || p.out === p.in) && byMe(p.asked.at, p.asked.by)).forEach(p => out.push((p.asked.copied ? 'Copied a question for '+bareN(whoOf(S().site, p))+' about when they left ' : 'Asked '+bareN(whoOf(S().site, p))+' when they left ')+tellDay(dayOf(p.in))+' (no answer yet)'));
    // the drawer: counted in, and the result of the count-out (after it is finished, never while counting)
    const st = (((S().till || {}).sites || {})[S().site] || {}).sessions || [], mineT = n => n && me && A.samePerson(n, me);
    st.forEach(x => { if (mineT(x.who) && x.inAt && dayOf(x.inAt) === today() && x.inTotal != null && !x.closeAt) out.push('Drawer counted in: '+money(x.inTotal));
      // fixw35 (a08): a count-out someone else finished today is named (it was left out, and the $3 short typed by hand)
      if (x.closeAt && inR(x.closeAt) && x.diff != null) out.push('Drawer counted out'+(mineT(x.closedBy) || !x.closedBy ? '' : ' by '+bareN(x.closedBy))+': '+(Math.abs(x.diff) < 0.005 ? 'balanced' : money(Math.abs(x.diff))+(x.diff > 0 ? ' over' : ' short'))); });
    // fixw35 (a08): a refund sent to the owner today and not answered yet
    const asks = [...(A.knowMine ? A.knowMine() : []), ...(A.askedOpen ? A.askedOpen() : [])];
    // fixp6 (p13): an ask sent from Need a decision? or Gift cards is already a line from away.js (A.awayDecided)
    asks.filter(a => !a.done && inR(a.at) && /A customer wants a refund or return:/.test(a.q || '') && !(A.awayAsked && A.awayAsked(a.id))).forEach(a => { const m = /refund or return: (\$[\d,.]+) asked/.exec(a.q);
      out.push('Refund waiting for the owner\'s OK'+(m ? ': '+m[1] : '')); });
    return [...new Set(out)]; };
  window.SSShifts = {todayPlan:() => ready2() ? sched().filter(s => s.date === today() && s.who).sort((a, b) => a.start.localeCompare(b.start)).map(s => bareN(s.who)+' '+tShort(s.start)+' to '+tShort(s.end)) : [], meName:() => meName(), teamNames:() => [...new Set(active().map(p => p.n.replace(' (sample)','')))].sort((a, b) => a.localeCompare(b)), staffNames:() => [...new Set(active().filter(p => p.tier !== 'owner').map(p => p.n.replace(' (sample)','')))].sort((a, b) => a.localeCompare(b)), openNote:() => { const n = Object.assign({}, ((X() || {}).openNote || {})[S().site] || {}); if (n.text && pinHide()){ delete n.text; n.pinHid = true; } return n; }, openNoteMissing:() => { const n = ((X() || {}).openNote || {})[S().site] || {}; return !OPEN_MUST.some(([k]) => n[k]); }, ensure, startSentSay:name => { const p = team().find(q => A.samePerson(q.n, name)) || (myClockOn() && name === A.me() ? mePerson() : null), st = startSent(p); return st ? 'Your start time ('+st+') is with the owner. Your hours are safe.' : ''; }, clockRefused:name => !!(inRefused && (A.samePerson(inRefused.n, name) || (myClockOn() && (mePerson() || {}).id === inRefused.pid)) && Date.now() - inRefused.at < 2*36e5), clockedIn:name => { const me = mePerson(); if (me && openPunch(me)) return true; return punches().some(p => !p.out && A.samePerson(whoOf(S().site, p), name)); }, outToday:outAtToday, weekHours, awayOf, dayMins, rangeMins, rangePay, missedOut, payDays, weekPay, hoursOf, keyOf, whoKey, awayFor, sharedNames, unclear, giveTo, splitName, tellApart, payFor, hashPin, minutesOf, staleOpen, notOff, whoOf, dayOf, lists:() => baseLists(), checkCount:p => checkCount(p || partNow()),
    onClock:() => punches().filter(p => !p.out && !staleOpen(p)).map(p => team().find(t => t.id === p.pid) || person(p.who)).filter(Boolean), // who is on the clock now
    workingNow:() => active().filter(p => /^(in|sent)$/.test(workState(p))), workState}; // w31: on the clock, or start sent (upkeep.js closing list)
  window.SSShifts.stepOff = stepOff;
  // fixw41 (security read v428): no PIN and no login that works, so they can't see Today (duties.js: a duty given to them)
  window.SSShifts.noWayIn = p => !!p && pinNow(p) === false && !(hasLogin(p) && phoneAllowed());
  // Dec 27 anchor 16 (a10): is this team member (by id) on the clock now (shell.js: leaving My hours and pay locks if not)
  window.SSShifts.inNow = id => { const p = team().find(x => x.id === id), o = p && openPunch(p); return !!(o && !staleOpen(o)); };
  // fixw33 (anchor 21, a10): working now (on the clock, or a start time sent to the owner). shell.js: not working = 30 s lock
  window.SSShifts.workingId = id => { const p = team().find(x => x.id === id); return !!p && /^(in|sent)$/.test(workState(p)); };
  // Dec 27 anchor 8 (a12): when this person's last shift today ends ("16:00"), or '' (till.js folds the count-out until near it)
  // Dec 27 (a10): when `name` clocked out after `iso` and is not on the clock now (till.js recount, the no-PIN stop time)
  window.SSShifts.outSince = (name, iso) => { const L = punches().filter(p => A.samePerson(whoOf(S().site, p), name));
    if (!name || L.some(p => !p.out && !staleOpen(p))) return ''; return L.map(p => p.out).filter(o => o && o >= iso).sort().pop() || ''; };
  // Dec 27 (a10): a clock-out with a PIN on the store tablet that day (the owner sees it next to a no-PIN stop time)
  window.SSShifts.pinOutOn = (name, iso) => { const d = dayOf(iso);
    return punches().filter(p => p.out && p.out !== p.in && p.outVia === 'tablet' && dayOf(p.out) === d && A.samePerson(whoOf(S().site, p), name)).map(p => p.out).sort().pop() || ''; };
  window.SSShifts.endToday = n => sched().filter(s => s.date === today() && s.end > (s.start || '') && A.samePerson(s.who, n)).map(s => s.end).sort().pop() || '';
  window.SSShifts.fixText = fixText; // each fix on a punch, before and after (payperiod.js)
  window.SSShifts.pinPad = pinPad; // the same pad for Door codes (doors.js)
  window.SSShifts.brkOdd = brkOdd;
  window.SSShifts.awayIn = awayIn; // out sick and time off for a week, both sources, one per person and day (payperiod.js)

  // fixp6 (p15): one shift from another screen (events.js "Give Kayla a shift"), with the single add's checks and log line
  window.SSShifts.addOne = sh => { if (!isMgr()) return {err:'A manager or the owner adds shifts.'}; const p = person(sh.who); if (!p) return {err:'They are not on the team.'};
    const s = Object.assign({id:uid()}, sh), dup = overlapOf(s, sched());
    const bad = (pastLast(p, s.date) && bareN(p.n)+'\'s last day is before then.') || (isClosed(s.date) && 'That day is marked closed.') || offNote(p.n, s.date) || (dup && bareN(p.n)+' is already on '+tShort(dup.start)+' to '+tShort(dup.end)+'.') || minorProblem(p, s, sched());
    if (bad) return {err:bad}; sched().push(s); schedLog('Added a shift for '+bareN(p.n)+' '+tShort(s.start)+' to '+tShort(s.end)+' on '+fmtDay(s.date), 'add', s.id); A.save(); return {s}; };

  // What the master calendar (plancal.js) plans with: the saved schedule, the team, and the same rules as above.
  window.SSShifts.plan = {sched, team, active, person, punches, rateOf, minorProblem, restProblem, overlapOf, pastLast, isClosed, openDays};

  // Front desk tiles: checklist progress, the next shift, who is on the clock (shell.js badges).
  const ready2 = () => S().shifts && S().shifts.v === 1;
  A.badges.checklists = () => { if (!ready2() || (A.storeShut && A.storeShut(today()))) return null; const c = checkCount(partNow()); if (!c.total) return null;
    if (c.done < c.total) return {t:PARTS[partNow()]+': '+c.done+' of '+c.total, hot:true};
    const cl = checkCount('close'); // "All done" at noon read as "you can go home" with closing still to do (round 4)
    // Dec 27 anchor 11 (a12): closing steps already ticked show as closing progress
    return partNow() === 'open' && cl.total && cl.done < cl.total ? {t:cl.done ? 'Opening done ✓ · Closing: '+cl.done+' of '+cl.total : 'Opening done ✓ · closing later'} : {t:'All done ✓'}; };
  A.badges.schedule = () => { if (!ready2()) return null; const me = meName();
    const nx = sched().filter(s => s.who === me && s.date >= today()).sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start))[0];
    return nx ? {t:dayName(nx.date)+' '+tShort(nx.start)} : null; };
  A.badges.clock = () => { if (!ready2()) return null;
    if (myClockOn()){ const o = openPunch(mePerson()); return o ? {t:staleOpen(o) ? 'Clock-out missing' : 'You: in since '+sinceText(o)} : startSent(mePerson()) ? {t:'Time sent to the owner ✓'} : {t:'Tap to clock in', hot:true}; }
    // Dec 27 anchor 13 (a10): one count per person, and a clock-in left open from before is said apart (it counts 0 h)
    const who = L => new Set(L.map(p => p.pid || whoOf(S().site, p))).size, open = punches().filter(p => !p.out);
    const n = who(open.filter(p => !staleOpen(p))), m = who(open.filter(staleOpen));
    return {t:(n ? n+' on the clock' : 'Nobody on yet')+(m ? ' · '+m+' clock-out'+(m > 1 ? 's' : '')+' missing' : '')}; };
  // Wave 7 (zv307 #5, zv312 #6): clocked in with no shift, Home said "No shift for you today". Now it says where you
  // stand: "Clocked in since 12:02", and after clocking out "You worked 5:45 to 5:49 today ✓". On the store tablet,
  // the person tapped in.
  A.badges._today = () => { if (!ready2() || A.tabletLogin() && !A.whoNow()) return ''; const me = meName(), sh = sched().filter(s => s.who === me && s.date === today());
    const per = activeP() || mePerson() || person(me), o = per && openPunch(per);
    const done = per && !o ? punches().filter(pu => mine(pu, per) && pu.out && dayOf(pu.in) === today()).sort((a, b) => a.in.localeCompare(b.in)) : [];
    const clk = exampleShift() ? '' : o ? (staleOpen(o) ? 'Your clock-out is missing (since '+sinceText(o)+')' : 'Clocked in since '+sinceText(o)) : done.length ? 'You worked '+done.map(pu => clockT(pu.in)+' to '+clockT(pu.out)).join(', ')+' today ✓' : per && sentSay(per) ? sentSay(per)+'.' : '';
    if (sh.length) return (shiftLabel() || 'Your shift today: ')+sh.map(s => tShort(s.start)+' to '+tShort(s.end)).join(', ')+(dayNote(today()) ? ' · Note: '+dayNote(today()) : '')+(clk ? ' · '+clk : ''); // fixw42 (b04): the day note
    if (exampleShift()) return '';
    return clk || 'Not on the schedule today. Working anyway? Clock in below.'; }; // wave 9 (zv329 #5)
  // w25 (a08): "Nobody on the schedule today" while the manager is clocked in. Say who clocked in today.
  // w31 (a08): "Nobody on the schedule" while Max was in the store and had sent his start. Everyone working today by
  // workState, not on today's schedule (list: those on it), with since / start sent / their times.
  // Anchor 20 (a08): hours typed in on Timesheets or Weekly (via 'added') say so, not "Working today".
  const clockedToday = list => { const on = (list || []).map(s => s.who);
    const todays = p => punches().filter(pu => mine(pu, p) && pu.in && dayOf(pu.in) === today());
    const first = p => (todays(p).map(pu => pu.in).sort()[0] || '~');
    const typed = p => workState(p) === 'out' && todays(p).every(pu => pu.via === 'added');
    const ps = active().filter(p => workState(p) && !on.some(n => A.samePerson(n, p.n))).sort((a, b) => first(a).localeCompare(first(b)));
    // w37 (a03): hours typed as a number on the Weekly summary have no real times: "8 h (typed)", not "9:00 AM to 5:00 PM"
    const hrsOnly = pu => pu.typedWk || /^Hours typed on the Weekly summary/.test((pu.added && pu.added.why) || '');
    const say = p => { const done = workState(p) === 'out' ? todays(p).filter(pu => pu.out).map(pu => hrsOnly(pu) ? A.fmtHrs((new Date(pu.out) - new Date(pu.in)) / 60000 - unpaidMin(pu))+' (typed)' : clockT(pu.in)+' to '+clockT(pu.out)).join(', ') : '';
      return bareN(p.n)+' ('+(done || workSay(p))+')'; };
    const L = ps.filter(p => !typed(p)).map(say), T = ps.filter(typed).map(say);
    return L.length || T.length ? h('span',{class:'clockedtoday'}, L.length ? [h('b',null, list && list.length ? 'Also working (not on the schedule): ' : 'Working today: '), L.join(', ')+'. '] : null,
      T.length ? [h('b',null,'Hours typed in for today: '), T.join(', ')+'. '] : null) : null; };
  // w27 (a08): an empty week left a manager alone unable to tell who was meant to come in. Last week's shifts on this
  // weekday (else last week's clock-ins that day), with times: "Last week on Mondays: Max 9am to 5pm".
  // w31 (a08): someone already working today (workState) is left out of the guess
  const probLine = () => { const d7 = addDays(today(), -7), ok = p => p && !p.left && !pastLast(p, today()) && !workState(p);
    let L = sched().filter(s => s.date === d7 && s.who && ok(person(s.who))).sort((a, b) => a.start.localeCompare(b.start)).map(s => bareN(s.who)+' '+tShort(s.start)+' to '+tShort(s.end));
    if (!L.length) L = punches().filter(p => p.in && p.out && !notOff(p) && dayOf(p.in) === d7 && dayOf(p.out) === d7).sort((a, b) => a.in.localeCompare(b.in)).map(p => {
      const per = (p.pid && team().find(x => x.id === p.pid)) || person(p.who), a = q15(new Date(p.in)), b = q15(new Date(p.out));
      return ok(per) && per.tier !== 'owner' && a && b && b > a ? bareN(per.n)+' '+tShort(a)+' to '+tShort(b) : null; }).filter(Boolean);
    const wd = new Date(today()+'T12:00:00').toLocaleDateString('en-US', {weekday:'long'});
    // Anchor 22 (a08): "Last week on Mondays:" and the names read as two things. One plain sentence: "Max worked 9am to 5pm last Monday."
    const U = [...new Set(L)]; return U.length ? h('span',{class:'small probline'}, (U.length === 1 ? U[0].replace(/ (\S+ to )/, ' worked $1')+' last '+wd : 'Last '+wd+': '+U.map(x => x.replace(/ (\S+ to )/, ' worked $1')).join(', '))+'. ') : null; };
  // fixw37 (anchor 25, a08): "Nobody scheduled yet" read as "nobody works" for a store whose 3 people clocked in last
  // week. Last week's clock-ins in one line, by person and times: "Last week: Max Mon-Thu 9am to 5pm, Sam Tue/Thu 3pm to 8pm."
  const lastWkLine = () => { const w0 = addDays(weekStart(today()), -7), w1 = weekStart(today()), by = {};
    punches().filter(p => p.in && p.out && !notOff(p) && dayOf(p.in) >= w0 && dayOf(p.in) < w1 && dayOf(p.out) === dayOf(p.in)).sort((a, b) => a.in.localeCompare(b.in)).forEach(p => {
      const per = (p.pid && team().find(x => x.id === p.pid)) || person(whoOf(S().site, p)), a = q15(new Date(p.in)), b = q15(new Date(p.out));
      if (!per || per.left || per.tier === 'owner' || !a || !b || b <= a) return;
      const k = per.id || per.n, t = tShort(a)+' to '+tShort(b), r = by[k] = by[k] || {n:per.n, t:{}}; (r.t[t] = r.t[t] || new Set()).add(new Date(p.in).getDay()); });
    const days = set => { const d = [...set].sort(), run = d.length > 2 && d[d.length - 1] - d[0] === d.length - 1; return run ? DOW[d[0]]+'-'+DOW[d[d.length - 1]] : d.map(i => DOW[i]).join('/'); };
    const L = Object.values(by).map(r => bareN(r.n)+' '+Object.keys(r.t).map(t => days(r.t[t])+' '+t).join(', '));
    // p2 (p07): after "Nobody scheduled yet." the hours read like a schedule. They say what they are: usual hours.
    return L.length ? h('span',{class:'small lastwk'}, h('b',null,'Usually here (from last week): '), L.slice(0, 5).join('; ')+(L.length > 5 ? '; and '+(L.length - 5)+' more' : '')+'. ') : null; };
  // fixw35 (a09): right after building next week, People said only "Nobody scheduled yet". Next week's plan, one tap away.
  const nextWkLine = () => { const nw = addDays(weekStart(today()), 7), L = sched().filter(s => s.date >= nw && s.date < addDays(nw, 7) && s.who); if (!L.length) return null;
    const n = new Set(L.map(s => s.who)).size, m = L.reduce((t, s) => t + shiftMin(s), 0);
    return h('span',{class:'nextwk'}, h('br'), h('a',{href:'#/schedule',onclick:e => { e.preventDefault(); wkSet(nw); location.hash = '#/schedule'; }}, 'Next week: '+n+(n === 1 ? ' person, ' : ' people, ')+hrs(m)+' h planned ›')); };
  // Wave 9 (zv329 #5): Today says who works today, for a manager or the owner, one tap from Schedule.
  A.workingLine = () => { if (!ready2() || !bossHere() || !A.viewOn('schedule')) return null;
    const list = sched().filter(s => s.date === today() && s.who).sort((a,b) => a.start.localeCompare(b.start));
    const also = clockedToday(list);
    const tmw = A.evTomorrow ? A.evTomorrow() : ''; // fixp7 (p15): tomorrow's events, next to today's note
    return h('p',{class:'small workingline'}, dayNote(today()) ? [h('b',null,'Today: '), dayNote(today())+'. '] : null, tmw ? [h('b',null,'Tomorrow: '), tmw+'. '] : null, list.length ? [h('b',null,'Working today: '), list.map(s => s.who.replace(' (sample)','')+' '+tShort(s.start)+' to '+tShort(s.end)).join(', ')+'. ', also]
      // Anchor 20 (a08, a09, a03): one line in reading order: nobody scheduled, who is in, last week's guess, the button.
      // fixw38 (anchor 26, a08): with shifts later this week (no clock-ins button) it says "today", not "yet"
      : (fc => [sched().some(s => s.date >= weekStart(today()) && s.date < addDays(weekStart(today()), 7)) ? 'Nobody scheduled today. ' : 'Nobody scheduled yet. ', also, (fc && lastWkLine()) || probLine() || (also ? null : usualLine(today(), 'span')), ' ', fc, ' '])(fromClock(weekStart(today()), true)), h('a',{href:'#/schedule'},'Schedule ›'), list.length ? null : nextWkLine(),
      // anchor 17 (a06): "Nobody on the schedule today. Schedule › Staff see these now." read as one thought. Own line.
      wkLeft(weekStart(today())).length ? h('span',{class:'tellwkline'}, h('br'), 'New shifts this week: staff see them, but '+wkSay(weekStart(today()))+'. ', wkPrev(weekStart(today()), 'span'), ' ', h('button',{class:'linkbtn tellalllink',type:'button',onclick:() => tellWeek(weekStart(today()))}, /^nobody/.test(wkSay(weekStart(today()))) ? 'Tell everyone ›' : 'Tell them ›')) : null); };
  // Wave 7 (zv309 #1): "when do I work, my hours" in Ask got the store's hours. The person's own shifts and hours.
  A.myShiftsText = () => { if (!ready2()) return null;
    if (sharedDevice() && !activeP()) return 'Your shifts and hours open with your PIN on this tablet. Tap My hours and pay, then your PIN.';
    const me = meName(); if (!me) return null;
    const up = sched().filter(s => s.who === me && s.date >= today()).sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start)).slice(0, 3);
    return (up.length ? 'Your next shifts: '+up.map(noteText).join(' · ')+'.' : 'No shifts for you on the schedule yet. Your manager adds them.')
      +'\nYou worked '+hm(hoursOf(weekHours(S().site, weekStart(today())), activeP() || (A.myRole && A.myPay && team().find(p => p.id === A.myPay.id)) || {n:me}))+' this week so far.'; };
  // ---------- fixp13 (p29): a short-staffed day, for whoever runs it ----------
  // "In charge today": a manager or the owner names who runs the day (shifts.charge[site][day]). The database keeps it a
  // manager's, like the schedule (secure.sql). While the owner is away, their own pick on Going away counts too.
  const charges = () => { const x = X(); x.charge = x.charge || {}; return (x.charge[S().site] = x.charge[S().site] || {}); };
  const chargeOf = d => { const c = ((((S().shifts || {}).charge) || {})[S().site] || {})[d]; if (c && c.n) return c;
    const aw = (((S().handbook || {})[S().site] || {}).away) || {}; return d === today() && aw.charge && A.awayNow && A.awayNow() ? {n:aw.charge, away:true} : null; };
  const meP = () => activeP() || (sharedDevice() ? null : mePerson());
  const chargeMe = () => { const c = chargeOf(today()), p = meP(); return !!(c && p && (c.pid ? c.pid === p.id : A.samePerson(c.n, p.n))); };
  const runsDay = () => (A.RANK[(activeP() || {}).tier || S().tier] || 1) >= A.RANK.lead || chargeMe();
  A.inChargeMe = () => !!ready2() && chargeMe(); // upkeep.js: the lead's jobs are theirs today
  // till.js: who else to text when the owner can't answer: a manager working now, else who is in charge today
  A.dutyWho = () => { if (!ready2()) return ''; const me = meP(), not = p => !(me && (p.id === me.id || A.samePerson(p.n, me.n)));
    const m = active().filter(p => /^(in|sent)$/.test(workState(p))).find(p => MGR.includes(p.tier) && p.tier !== 'owner' && not(p)), c = chargeOf(today());
    return m ? bareN(m.n).split(' ')[0]+' (manager, working now)' : c && !chargeMe() && !outToday(c.n) ? bareN(c.n).split(' ')[0]+' (in charge today)' : ''; };
  // fixp14 (p29): someone who called out today (their shift marked out, or that day's record): ramp.js skips them as who to ask
  const outToday = n => { const d = today(), p = n && person(n); return !!n && (sched().some(s => s.date === d && s.out && A.samePerson(s.out.who, n)) || away().some(r => r.date === d && (p ? awayFor(r, p) : A.samePerson(r.who, n)))); };
  A.outTodayName = n => !!ready2() && outToday(n);
  // who is in charge today, when it isn't you and they didn't call out: "Kayla (in charge today)" (ramp.js Your first week)
  A.chargeWho = () => { if (!ready2()) return ''; const c = chargeOf(today()); return c && !chargeMe() && !outToday(c.n) ? bareN(c.n).split(' ')[0]+' (in charge today)' : ''; };
  A.runsDayMe = () => !!ready2() && runsDay(); // away.js: "I'm sick, or someone called in" has a part for whoever runs the day
  const OUTSAY = {sick:'called out sick', off:'time off', other:'out today'};
  const hmNow = () => { const t = new Date(); return pad(t.getHours())+':'+pad(t.getMinutes()); };
  const shiftSay = s => { const p = person(s.who), w = workState(p); return w ? workSay(p) : s.start > hmNow() ? 'starts '+tShort(s.start) : s.end <= hmNow() ? 'did not clock in' : 'not in yet'; };
  function teamDay(){ const d = today(), L = sched().filter(s => s.date === d).sort((a, b) => a.start.localeCompare(b.start)), on = L.filter(s => s.who), gaps = L.filter(s => !s.who);
    const outs = away().filter(r => r.date === d && !gaps.some(s => s.out && A.samePerson(s.out.who, awayName(r))));
    return {d, on, gaps, outs, extra:active().filter(p => workState(p) && !on.some(s => A.samePerson(s.who, p.n)))}; }
  const onNames = T => [...new Set(T.on.map(s => bareN(s.who)))];
  // fixp14 (p29): who called out and what is open, in one sentence ("Max and Sam called out today. Open: 9am to 5pm, 12pm to 6pm.")
  // for the owner's message and the texts. It never reads as if the person writing is the one calling out.
  const outSay = () => { const T = teamDay(), L = [...new Set([...T.gaps.filter(s => s.out).map(s => bareN(s.out.who)), ...T.outs.map(awayName)])];
    return (L.length ? L.join(' and ') : '___')+' called out today. Open: '+(T.gaps.length ? T.gaps.map(s => tShort(s.start)+' to '+tShort(s.end)).join(', ') : '___')+'.'; };
  A.calloutSay = () => ready2() ? outSay() : '';
  const tellOut = () => { try { localStorage.setItem(A.needOwnerKey(), JSON.stringify({q:outSay(), urg:true, at:Date.now(), app:true})); } catch(e){} };
  // fixp14 (p29): the person in charge today (their own login) or a shift lead marks a call-out from Today's team: the shift stays
  // open, that day's record goes on Timesheets (no paid hours), and the owner is told. The database lets them do only this,
  // today, for someone else (secure.sql callout_keep). Not on a shared tablet: the database can't tell who tapped.
  const canMarkOut = () => { const c = chargeOf(today()); return !isMgr() && !bossHere() && !sharedDevice() && ((A.RANK[S().tier] || 1) >= A.RANK.lead || (!!c && !c.away && chargeMe())); };
  function chargeOut(s){ const was = JSON.parse(JSON.stringify(s)), n = s.who, at = new Date().toISOString(), by = A.me && A.me(), per = !shared(S().site, n) && person(n);
    s.out = {who:n, why:'sick', at, by}; s.who = null; let rec = null;
    if (!away().some(r => r.date === s.date && (per ? awayFor(r, per) : r.who === n))){ rec = {id:uid(), who:n, date:s.date, why:'sick', at, by, start:s.start, end:s.end}; if (per) rec.pid = per.id; away().push(rec); }
    A.save(); const q = outSay()+' Marked on the schedule by '+bareN(meName() || by)+'.', sent = A.ownerAsk ? A.ownerAsk(q, true, false, {quiet:true}) : false;
    const undo = () => { restoreShift(was); if (rec) X().away[S().site] = away().filter(r => r.id !== rec.id);
      const a = sent && A.knowMine ? A.knowMine().find(x => !x.done && x.q === ('TODAY: '+q).slice(0, 1200)) : null; if (a){ a.back = new Date().toISOString(); a.done = 'back'; }
      A.save(); A.route(); toast('Put back: '+bareN(n)+' works '+tShort(was.start)+' to '+tShort(was.end)+' today.'+(a ? ' The message to the owner is taken back.' : '')); };
    A.route(); A.undoToast(bareN(n)+' is marked out. The '+tShort(was.start)+' to '+tShort(was.end)+' shift is open'+(sent ? ', and the owner is told.' : '.'), undo, 20000); }
  // Today's team: who is scheduled, who is in, who called out. Below shift lead (and not in charge): names only.
  function teamCard(){ const T = teamDay(), c = chargeOf(T.d);
    if (!runsDay()){ const n = onNames(T); return n.length ? h('p',{class:'small teamtoday'}, h('b',null,'Working today: '), n.join(', ')+'.'+(c ? ' In charge: '+bareN(c.n)+'.' : '')) : null; }
    if (bossHere() && !T.outs.length && !T.gaps.length && !c) return null; // a manager's Working today line says the rest
    const can = canMarkOut(), me = meP(), mark = s => can && !(me && A.samePerson(s.who, me.n)) ? [' ', h('button',{class:'linkbtn markedout',type:'button','aria-label':'Mark '+bareN(s.who)+' called out',onclick:() => chargeOut(s)},'Called out')] : null;
    const rows = [...T.on.map(s => h('li',null, h('b',null,bareN(s.who)), ' '+tShort(s.start)+' to '+tShort(s.end)+' · '+shiftSay(s)+(s.out || s.coverFor ? ' (covering for '+bareN(s.out ? s.out.who : s.coverFor)+')' : ''), mark(s))),
      ...T.gaps.map(s => h('li',{class:'teamgap'}, h('b',null,'Open '+tShort(s.start)+' to '+tShort(s.end)), s.out ? ' · '+bareN(s.out.who)+' '+(OUTSAY[s.out.why] || 'out') : ' · nobody yet')),
      ...T.outs.map(r => h('li',null, h('b',null,awayName(r)), ' · '+(OUTSAY[r.why] || 'out'))),
      ...T.extra.map(p => h('li',null, h('b',null,bareN(p.n)), ' · '+workSay(p)+' (no shift today)'))];
    const sch = A.viewOn('schedule');
    return h('div',{class:'card teamtoday'}, h('h2',null,'Today\'s team'),
      c ? h('p',{class:'small'}, h('b',null,'In charge today: '), chargeMe() ? 'you. The shift lead\'s jobs on the checklist are yours today.' : bareN(c.n)+'.') : null,
      rows.length ? h('ul',{class:'teamlist'}, rows) : h('p',{class:'small muted'},'Nobody on today\'s schedule yet.'), T.on.length ? null : usualLine(T.d),
      h('div',{class:'row'}, isMgr() && sch ? h('a',{class:'btn sm markout',href:'#/schedule/cover'},'Mark a call-out') : null, sch ? h('a',{class:'btn ghost sm',href:'#/schedule/cover'},'Who could cover ›') : null),
      isMgr() ? null : phoneOnly('Mark a call-out') || h('p',{class:'small muted'}, can ? 'Someone called out? Tap Called out next to their name. ' : 'Someone called out? A manager marks it on the schedule. ',
        A.viewOn('needowner') ? h('a',{href:'#/needowner',onclick:tellOut},'Tell '+(A.askWho ? A.askWho() : 'the owner')+' ›') : null)); }
  A.teamToday = () => ready2() && A.viewOn('schedule') ? teamCard() : null;
  // fixp14 (p29): on a call-out morning Today's team goes above "A customer wants" for whoever runs the day (shell.js, areas.js)
  A.teamFirst = () => { if (!ready2() || !runsDay()) return false; const T = teamDay(); return T.outs.length > 0 || T.gaps.some(s => s.out); };
  // Ask the app "who is working today" (june.js), from the same card
  A.teamTodayText = () => { if (!ready2()) return ''; const T = teamDay(), c = chargeOf(T.d), ch = c ? 'In charge today: '+bareN(c.n)+'.' : '';
    if (!runsDay()) return [onNames(T).length ? 'Working today: '+onNames(T).join(', ')+'.' : 'Nobody is on today\'s schedule.', ch].filter(Boolean).join(' ');
    return [ch, T.on.length ? 'Scheduled: '+T.on.map(s => bareN(s.who)+' '+tShort(s.start)+' to '+tShort(s.end)+' ('+shiftSay(s)+')').join(', ')+'.' : 'Nobody is on today\'s schedule.',
      T.gaps.length ? 'Open: '+T.gaps.map(s => tShort(s.start)+' to '+tShort(s.end)+(s.out ? ' ('+bareN(s.out.who)+' '+(OUTSAY[s.out.why] || 'out')+')' : '')).join(', ')+'.' : '',
      T.outs.length ? 'Out: '+T.outs.map(r => awayName(r)+' ('+(OUTSAY[r.why] || 'out')+')').join(', ')+'.' : '',
      T.extra.length ? 'Also working: '+T.extra.map(p => bareN(p.n)+' ('+workSay(p)+')').join(', ')+'.' : ''].filter(Boolean).join('\n'); };
  // Schedule: a manager names today's lead (with Undo); the person is offered a Tell like a new shift
  function chargePick(){ const d = today(), c = chargeOf(d), cur = c && !c.away ? c : null;
    const sel = h('select',{name:'charge','aria-label':'In charge today'}, h('option',{value:''}, c && c.away ? bareN(c.n)+' (from Going away)' : '(nobody named)'),
      active().filter(p => p.tier !== 'owner').map(p => h('option',{value:p.id,selected:cur && cur.pid === p.id ? true : null}, bareN(p.n))));
    sel.onchange = () => { const C = charges(), was = C[d], p = team().find(x => x.id === sel.value);
      if (p) C[d] = {n:p.n, pid:p.id, by:A.me(), at:new Date().toISOString()}; else delete C[d];
      Object.keys(C).forEach(k => { if (k < addDays(d, -30)) delete C[k]; });
      schedLog(p ? bareN(p.n)+' is in charge on '+fmtDay(d) : 'Nobody named in charge on '+fmtDay(d)); if (p) tellOffer(p.n, 'You\'re in charge '+tellDay(d)+': Today\'s team is on your Today screen.', d); A.save(); A.route();
      A.undoToast(p ? bareN(p.n)+' is in charge today. They see Today\'s team and the shift lead\'s jobs.' : 'Nobody is named in charge today.', () => { const C2 = charges(); if (was) C2[d] = was; else delete C2[d]; A.save(); A.route(); toast('Put back.'); }); };
    return h('p',{class:'small chargepick'}, h('label',null, h('b',null,'In charge today: '), sel), ' ', h('span',{class:'muted'},'They see who is in, who called out, and the shift lead\'s jobs.')); }
  // Who could cover: tap to text or call (phones as this person already sees them: HR files for managers and the owner,
  // the who-to-call list for everyone else), and "Sam said yes" asks a manager to add the shift (or adds it)
  const phoneFor = p => { const hr = bossHere() && (((S().hr || {}).people || {})[p.id] || {}).phone;
    const c = !hr && ((((S().handbook || {})[S().site] || {}).contacts) || []).find(x => x && x.phone && A.samePerson(x.name, p.n));
    return String(hr || (c && c.phone) || '').replace(/[^\d+]/g, ''); };
  function coverAsk(p, b, addIt){ if (!runsDay() || (A.sharedTablet && A.sharedTablet() && !A.whoNow())) return null;
    const ph = phoneFor(p), f = bareN(p.n).split(' ')[0], span = b && b.start && b.end ? tShort(b.start)+' to '+tShort(b.end) : 'a shift';
    const t = 'Hi '+f+', can you cover '+span+' today at '+A.site().name+'? Let me know. Thanks!';
    const yes = () => { if (addIt) return addIt(p);
      if (!A.ownerAsk || !A.ownerAsk(bareN(p.n)+' said yes to cover '+span+' today. Please add the shift on the schedule.', true, false, {quiet:true})) return;
      toast('Sent to '+(A.askWho ? A.askWho() : 'the owner')+': '+f+' said yes. A manager adds the shift.'); };
    return h('span',{class:'row coverask'}, ph.replace(/\D/g, '').length >= 7 ? [h('a',{class:'btn ghost sm covertext',href:'sms:'+ph+'?&body='+encodeURIComponent(t)},'Text '+f), h('a',{class:'btn ghost sm',href:'tel:'+ph},'Call '+f)]
      : h('span',{class:'small muted'},'No phone for '+f+' in the app.'), addIt || isMgr() ? null : h('button',{class:'btn quiet sm coveryes',type:'button',onclick:yes}, f+' said yes')); }
  // Need a decision? > Event changed or cancelled (weather) (away.js): the words, then everyone to tell, one tap each.
  // The words typed stay per person and go on ss-lock (the away.js pattern).
  let wx = null;
  document.addEventListener('ss-lock', () => { wx = null; });
  A.weatherCard = () => { const k = A.personKey ? A.personKey('wx') : 'wx', evs = A.evTodayPeople ? A.evTodayPeople() : [], store = A.site().name, me = bareN(meName() || '').split(' ')[0];
    if (!wx || wx.k !== k) wx = {k, t:(evs.length ? evs[0].t+' today is cancelled' : 'We are closing early today')+' because of the weather.'};
    const door = h('p',{class:'wxdoor'}), said = h('p',{class:'small wxsay'}), w = () => wx.t.trim() || '(what is changing)';
    const say = () => { door.textContent = store+': '+w()+' Stay safe, and thank you!'; said.textContent = 'On the phone: "Hi, this is '+(me || '(your name)')+' at '+store+'. '+w()+' We\'re sorry for the trouble."'; };
    const box = h('input',{type:'text',maxlength:'160',name:'wxwhat',value:wx.t,'aria-label':'What is changing',oninput:e => { wx.t = e.target.value; say(); }}); say();
    const text = n => 'Hi '+String(n || '').split(' ')[0]+', this is '+store+'. '+w();
    const mgr = isMgr(), c = chargeOf(today()), who = c && !chargeMe() ? bareN(c.n) : A.askWho ? A.askWho() : 'the owner';
    const evPart = evs.length ? evs.map(e => h('div',{class:'wxev'}, h('p',{class:'small'}, h('b',null, e.t+(e.start ? ' '+tShort(e.start) : '')+': '), e.L.length ? e.L.reduce((a, s) => a + (s.q || 1), 0)+' signed up.' : 'nobody signed up in the app.'),
        mgr ? h('ul',{class:'wxlist'}, e.L.map(s => h('li',null, h('b',null,s.n), ' ', s.ph ? h('a',{class:'btn ghost sm',href:'sms:'+s.ph+'?&body='+encodeURIComponent(text(s.n)+' We\'re sorry!')},'Text '+s.n.split(' ')[0]) : h('span',{class:'small muted'},'no phone'))))
          : e.L.length ? h('p',{class:'small muted'}, 'Their phones are with managers and the owner: ask '+who+' to text them.') : null))
      : h('p',{class:'small muted'}, 'No event in the app today. A group you know of (a book club)? Call or text the person who runs it.');
    const holds = A.holdsToday ? A.holdsToday() : [], redraw = () => A.route();
    const team = runsDay() ? sched().filter(s => s.date === today() && s.who && s.end > hmNow() && !(meP() && A.samePerson(s.who, meP().n))) : [];
    return h('div',{class:'card soft wxcard'},
      h('label',{class:'f'},'1. What is changing? (one sentence)', box),
      h('p',{class:'small'}, h('b',null,'2. Check with '+who+' before you cancel or close.')),
      h('p',{class:'small'}, h('b',null,'3. Door and Facebook note:')), door, h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:e => A.copy ? A.copy(door.textContent, e.currentTarget) : null},'Copy the note')), said,
      h('p',{class:'small'}, h('b',null,'4. People signed up')), evPart,
      h('p',{class:'small'}, h('b',null,'5. Customers with a hold'+(holds.length ? ' ('+holds.length+')' : ''))),
      holds.length ? h('ul',{class:'wxlist'}, holds.map(x => h('li',null, h('b',null, String(x.text || '').replace(/^hold\s+(?=\S)/i, '')), ' · '+(x.name || 'no name'), ' ', A.holdContact ? A.holdContact(x, text(x.name)+' Your hold is still here for you.', redraw) : null)))
        : h('p',{class:'small muted'},'No holds waiting.'),
      team.length ? [h('p',{class:'small'}, h('b',null,'6. Your team still to come today')), h('ul',{class:'wxlist'}, team.map(s => { const p = person(s.who), ph = p ? phoneFor(p) : '';
        return h('li',null, h('b',null,bareN(s.who)), ' '+tShort(s.start)+' to '+tShort(s.end)+' ', ph.replace(/\D/g, '').length >= 7 ? h('a',{class:'btn ghost sm',href:'sms:'+ph+'?&body='+encodeURIComponent(text(s.who))},'Text '+bareN(s.who).split(' ')[0]) : null); }))] : null); };
  if (A.demo && !ready2()) ensure().then(() => { if (A.simple() && /^#\/(home)?$|^$/.test(location.hash)) A.route(); });
})();
