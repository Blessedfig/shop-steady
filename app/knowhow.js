// Teach your store (owner and managers) + How we do it here (everyone). Christian, Dec 5 2026.
// The owner's daily know-how becomes the store's training: one short question at a time (type or talk), or today's work
// as a quick list. Many owners have nothing written down, so the app suggests what to capture (knowhow-data.js), in the
// order a new hire needs it.
//
// RULE (Christian, Dec 5): no AI data dump. Every answer lands in the same fixed fields, and plain code reuses them:
//   - How we do it here (#/knowhow, #/know/<id>): the lesson, a quick check made from the store's own answers, then
//     "did it with help" and a manager's sign-off (teach by doing).
//   - June answers from it ("where do the bags go?"), and a question June can't answer goes to the owner's list.
//   - Today's checklist links each step to its how-to; "Add to the opening/closing checklist" is one tap.
//   - "How this store runs" lists it by part of the day; Training lists it as a course.
// Shared area 'knowhow' = {items:[ITEM], places:{<site>:[{id, name}]}, skip:{<site>:{<starter>:true}},
//   asks:[{id, site, q, by, at, done}], learn:{<name>:{<item id>:{lvl, at, by}}}, seeded}
//   ITEM = {id, site, task (starter id or null), area, t, steps:[text], why, where:{zone, text}, photo (small JPEG data URL),
//           check, whatif, when ('open'|'during'|'close'|'weekly'|'asneeded'), for ('staff'|'lead'|'manager'|'owner'),
//           status ('draft'|'ready'), by, at, upd}
// Learning levels: 1 read it, 2 passed the quick check, 3 did it with help, 4 a manager saw them do it alone.
// One shape for the store: when the store facts layer is on (facts.js, A.facts.ready()), every ready item is also saved
// as a store routine (item.rid), and routines with steps written elsewhere show here too ('r:<id>').
// Places: the store's floor plan ("Set up your store floor", A.floorZones) when it exists, else the owner's own list,
// else a starter list. `where.zone` keeps the id, `where.text` the exact words.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, uid} = A;
  const S = () => A.state();
  const KD = () => window.SSKnowData;
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => RANK[S().tier] >= 3 && (A.demo || !A.myRole || RANK[A.myRole] >= 3);
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const LV = ['Not started', 'Read it', 'Passed the check', 'Did it with help', 'Signed off'];
  const LV_IC = ['○', '👀', '✔️', '🤝', '✅'];
  // Work done at the customer's place has no opening or closing of a store (k08)
  const WHEN = [['open','At opening'], ['during','During the day'], ['close','At closing'], ['weekly','Once a week'], ['asneeded','When it comes up']];
  const WHEN_AWAY = {open:'Before the first job', during:'At the client\'s place', close:'End of the day'};
  const whens = () => A.noCounter && A.noCounter() ? WHEN.map(([w, t]) => [w, WHEN_AWAY[w] || t]) : WHEN;
  // the parts of the day and the places, in this kind's words (knowhow-data.js AREA_NAMES, PLACES_FOR)
  const ofKind = m => (m || []).find(x => A.suits && A.suits(x)) || null;
  const areas = () => { const n = (ofKind(KD().AREA_NAMES) || {}).names || {}; return KD().AREAS.map(a => n[a[0]] ? [a[0], n[a[0]][0], n[a[0]][1]] : a); };
  const AREA_WHEN = {open:'open', close:'close', back:'weekly', problems:'asneeded'};

  function KH(){ const s = S(); const k = s.knowhow = s.knowhow && typeof s.knowhow === 'object' ? s.knowhow : {};
    k.items = Array.isArray(k.items) ? k.items : []; k.places = k.places || {}; k.skip = k.skip || {}; k.asks = Array.isArray(k.asks) ? k.asks : []; k.learn = k.learn || {};
    if (A.demo && !k.seeded){ k.seeded = true; seed(k); }
    return k; }
  const site = () => S().site;
  const all = () => KH().items.filter(x => x.site === site());
  const factsOn = () => !!(A.facts && A.facts.ready && A.facts.ready() && A.facts.routines);
  // Jobs written elsewhere in the store facts (routines with steps, e.g. checklist steps the owner explained) count too.
  const R2W = {daily:'during', as_needed:'asneeded', monthly:'weekly', season:'asneeded'};
  const fromRoutine = r => ({id:'r:'+r.id, rid:r.id, site:r.site || site(), task:null, area:r.area || ({open:'open', close:'close'}[r.when] || 'counter'), t:r.title,
    steps:(r.steps || []).map(s => typeof s === 'string' ? s : s.text).filter(Boolean), why:r.why || '', where:r.where || {zone:r.zone || '', text:r.whereText || ''},
    photo:r.photo || '', check:r.check || '', whatif:r.whatif || '', when:R2W[r.when] || r.when || 'during', for:r.role || 'staff', status:'ready', by:'', fromFacts:true});
  const routineItems = () => { if (!factsOn()) return []; let rs = []; try { rs = A.facts.routines({site:site()}) || []; } catch(e){ return []; }
    const linked = new Set(KH().items.map(x => x.rid).filter(Boolean)); return rs.filter(r => !linked.has(r.id) && (r.steps || []).length).map(fromRoutine); };
  const ready = () => all().filter(x => x.status === 'ready' && (x.steps || []).length).concat(routineItems());
  const byId = id => KH().items.find(x => x.id === id) || (/^r:/.test(id) ? routineItems().find(x => x.id === id) : null);
  const visibleTo = x => RANK[S().tier] >= RANK[x.for || 'staff'];
  // fixp13 (p27): "Between guests (rentals)" only for a rental or service place (or a lesson already filed there)
  const areasFor = cur => areas().filter(a => a[0] !== 'rental' || cur === 'rental' || btypeId() === 'services' || (A.viewOn && A.viewOn('turnover')));
  const areaOf = id => (areas().find(a => a[0] === id) || ['', '📝', 'Other']);
  const btypeId = () => (A.btype && A.btype().id) || '';
  const ALL = () => KD().STARTERS.concat(A.D.TYPE_JOBS || []);
  // Jan 1 2027 (k01-k12): jobs only a bookstore (or only a place with a counter) has are not asked elsewhere, and the
  // rest are asked in this kind's words. Answers already saved keep their job.
  const notAsked = id => !!A.suits && (KD().NOT_ASKED || []).some(([fits, ids]) => ids.includes(id) && A.suits(fits));
  const inKind = s => { if (!s || !A.plainLine || A.words().isBook) return s; const o = ((KD().SAY_FOR || []).find(x => x[1] === s[0] && A.suits(x[0])) || [])[2] || []; return s.map((x, i) => i < 2 || i > 4 ? x : o[i - 2] || A.plainLine(x)); };
  const starters = () => ALL().filter(s => !notAsked(s[0])).map(inKind).filter(s => !s[7] || s[7].includes(btypeId())).filter(s => !(KH().skip[site()] || {})[s[0]]);
  const starter = id => inKind(ALL().find(s => s[0] === id));
  const me = () => { const k = A.whoNow(); return k ? k.n : A.me(); };
  const now = () => new Date().toISOString();

  // ---------- places ----------
  function places(){
    const fz = typeof A.floorZones === 'function' ? (() => { try { return A.floorZones() || []; } catch(e){ return []; } })() : [];
    if (fz.length) return fz.map(z => ({id:z.id, name:z.name + (z.room && z.room !== z.name ? ' ('+z.room+')' : ''), floor:true}));
    const own = KH().places[site()] || [];
    return own.length ? own : ((ofKind(KD().PLACES_FOR) || {}).places || KD().PLACES).map(([id, name]) => ({id, name}));
  }
  const placeName = w => { if (!w) return ''; const p = w.zone && places().find(x => x.id === w.zone); return [p ? p.name : '', w.text || ''].filter(Boolean).join(', '); };

  // ---------- turning words into the fixed fields ----------
  // "First do X. Then Y." or one per line -> steps. Talking gives one long line; sentences become steps.
  function toSteps(s){ s = String(s || '').trim(); if (!s) return [];
    const lines = s.split(/\n+/).map(x => x.replace(/^\s*(\d+[.)]|[-*•])\s*/,'').trim()).filter(Boolean);
    const parts = lines.length > 1 ? lines : s.split(/(?<=[.!?])\s+(?=[A-Z0-9"'])/).map(x => x.trim()).filter(Boolean);
    return parts.map(x => x.replace(/^(then|and then|next|after that|first|finally|last),?\s+/i, m => '').replace(/^./, c => c.toUpperCase())).slice(0, 15); }
  // A line from today's list -> the starter it most likely is (shared words), or null.
  const WSTOP = new Set('the a an and or to of in on at for with my our it is was i we you then do did from up out off'.split(' '));
  const wds = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(w => w.length > 2 && !WSTOP.has(w)).map(w => w.replace(/(ing|ed|s)$/,''));
  function matchStarter(line){ const lw = new Set(wds(line)); let best = null, score = 0;
    // two shared words, or the one word that names the job ("unlocked" -> unlock)
    starters().forEach(s => { const sw = [...new Set(wds(s[2]))], n = sw.filter(w => lw.has(w)).length + (lw.has(wds(s[0])[0]) && !sw.includes(wds(s[0])[0]) ? 1 : 0) + (lw.has(wds(s[0])[0]) ? .5 : 0);
      if (n > score){ score = n; best = s; } });
    return score >= 1.5 ? best : null; }
  function newItem(o){ const x = Object.assign({id:'k'+uid(), site:site(), task:null, area:'back', t:'', steps:[], why:'', where:{zone:'', text:''}, photo:'', check:'', whatif:'',
      when:'', for:'staff', status:'draft', by:A.me(), at:now()}, o); if (!x.when) x.when = AREA_WHEN[x.area] || 'during'; KH().items.push(x); return x; }

  // ---------- talk it through: one stretch of talking -> the same fixed fields (Christian, Dec 9 2026) ----------
  // "Probably a way to talk to text?" Plain rules, no AI: each sentence is a step, unless it says why ("because…",
  // "that way…"), how you know it's right ("you know it's done when…"), what to do when it goes wrong ("if it jams…"),
  // or where things live ("the bags are under the counter"). A place the store already named sets the "where".
  // Everything lands as a draft the owner checks on the next screen; nothing reaches the team until they tap Ready.
  const R_WHY = /^(that'?s |this is |it'?s )?(because|so that|so the|so they|so you|that way|the reason|otherwise)\b/i;
  const R_WHYMID = /\s*,?\s*\b(because|so that)\b\s*/i;
  const R_LEAD = /^(we do (it|this|that)( in that order| this way| like that| that way| first| last)?|that'?s|this is|it'?s|i do (it|this|that)( that way| like that)?)$/i;
  const R_CHECK = /\b(you know (it'?s|you'?re|that'?s) (right|done|good)|it'?s (right|done) when|done right when|when it'?s done|should look like)\b/i;
  const R_WHATIF = /^(if|when|in case)\b.*\b(wrong|broke|broken|jam|jams|jammed|stuck|missing|won'?t|doesn'?t|isn'?t|can'?t|out of|runs? out|fails?|upset|angry|leaks?)\b/i;
  const R_WHERE = /\b(is|are|live|lives|kept|keep (it|them)|goes|go|sits?|hang|hangs)\s+(in|under|on|behind|next to|by|inside|above|below|on top of)\s+the\b/i;
  const FILL = /^(and|so|um|uh|okay|ok|well|then|and then|next|after that|first|first off|finally|last|lastly|now)\b,?\s*/i;
  function talkSplit(text, placeList){
    const out = {steps:[], why:[], check:[], whatif:[], where:'', zone:'', zoneAny:''};
    const sents = String(text || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+|\n+|\s+(?:and then|then|after that|next)\s+/i)
      .map(x => { x = x.trim(); let y; while ((y = x.replace(FILL, '')) !== x) x = y; return x.replace(/[.!?]+$/,'').trim(); }).filter(x => x.length > 2);
    const ps = (placeList || []).filter(p => p && p.name).map(p => [p, p.name.toLowerCase().replace(/\s*\(.*\)$/,'')]);
    const placeIn = lx => { const hit = ps.filter(([, n]) => n.length > 2 && lx.includes(n)).sort((a, b) => b[1].length - a[1].length)[0]; return hit ? hit[0].id : ''; };
    const up = x => x.replace(/^./, c => c.toUpperCase());
    sents.forEach(x => { const lx = x.toLowerCase(), cap = up(x);
      if (!out.zoneAny) out.zoneAny = placeIn(lx);
      if (R_CHECK.test(x)) out.check.push(up(x.replace(/^.*?\b(you know (it'?s|you'?re|that'?s) (right|done|good)( when)?|it'?s (right|done) when|done right when|when it'?s done,?|should look like)\s*/i, '')));
      else if (R_WHATIF.test(x)) out.whatif.push(cap);
      else if (R_WHY.test(x)) out.why.push(up(x.replace(/^(that'?s |this is |it'?s )?because\s+/i, '')));
      else if (R_WHYMID.test(x)){ const [a, ...b] = x.split(R_WHYMID).filter((z, k) => k !== 1); const why = b.join(' ').trim();
        if (R_LEAD.test(a.trim())) out.why.push(up(why)); else { out.steps.push(up(a.trim())); if (why) out.why.push(up(why)); } }
      else if (R_WHERE.test(x) && !out.where){ out.where = cap; out.zone = placeIn(lx); }
      else out.steps.push(cap); });
    // "I come in the back door" -> "Come in the back door": steps read as instructions
    out.steps = out.steps.map(x => up(x.replace(/^(i|you|we)\s+(just\s+|usually\s+|always\s+)?(?=[a-z]+\b)(?!(am|are|is|was|were|have|had|do|don'?t|can|can'?t|will|would|should|need|know|think)\b)/i, '')));
    return {steps:out.steps.slice(0, 15), why:out.why.join('. '), check:out.check.join('. '), whatif:out.whatif.join('. '), where:{zone:out.zone || out.zoneAny, text:out.where}};
  }


  // ---------- the quick check, made from the store's own answers (no AI) ----------
  const hash = s => { let n = 7; for (const c of String(s)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n; };
  const mix = (arr, seed) => arr.map((x, i) => [hash(seed+'|'+i+'|'+(x && x.length)), x]).sort((a, b) => a[0] - b[0]).map(y => y[1]);
  const cut = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/,'')+'…' : s; };
  const RULE = /\b(is|are|isn'?t|aren'?t)\b(?! (you|we|they)\b)/i;
  const notOf = s => /\b(is|are) not\b/i.test(s) ? s.replace(/\b(is|are) not\b/i, '$1') : /\bisn'?t\b/i.test(s) ? s.replace(/\bisn'?t\b/i, 'is') : /\baren'?t\b/i.test(s) ? s.replace(/\baren'?t\b/i, 'are') : s.replace(/\b(is|are)\b/i, '$1 not');
  function quiz(x){
    const others = ready().filter(y => y.id !== x.id), qs = [];
    const add = (q, right, wrong) => { wrong = [...new Set(wrong.filter(w => w && w !== right))].slice(0, 2); if (wrong.length < 1) return;
      const opts = mix([right, ...wrong], x.id+q); qs.push([q, opts, opts.indexOf(right)]); };
    const st = x.steps || [];
    // fixp12 (p27): a rule ("Candy is taxed. Bread is not taxed.") has no "first": ask true or false about one line
    const rules = st.filter(s => RULE.test(s));
    if (rules.length && rules.length * 2 >= st.length){ const s0 = mix(rules, x.id)[0], flip = hash(x.id + s0) % 2 === 1, said = flip ? notOf(s0) : s0;
      if (said) qs.push(['True or false: "' + cut(said, 110) + '"', ['True', 'False'], flip ? 1 : 0]); }
    else if (st.length >= 3) add('What do you do first?', cut(st[0], 90), mix(st.slice(1), x.id).map(s => cut(s, 90)));
    else if (st.length === 2) add('What comes after "'+cut(st[0], 60)+'"?', cut(st[1], 90), others.flatMap(y => y.steps || []).map(s => cut(s, 90)).slice(0, 4));
    // where: the place's name when it has one (the exact words are on the lesson), never a look-alike as a wrong answer
    const pz = x.where && x.where.zone && places().find(p => p.id === x.where.zone), wp = pz ? pz.name : (x.where && x.where.text) || '';
    if (wp) add('Where does this happen?', wp, mix(places().map(p => p.name).filter(n => n !== wp && !wp.toLowerCase().includes(n.toLowerCase()) && !n.toLowerCase().includes(wp.toLowerCase())), x.id));
    if (x.why) add('Why do we do it this way?', cut(x.why, 120), mix(others.filter(y => y.why).map(y => cut(y.why, 120)), x.id));
    if (x.check && qs.length < 3) add('How do you know it\'s done right?', cut(x.check, 100), mix(others.filter(y => y.check).map(y => cut(y.check, 100)), x.id));
    return qs.slice(0, 3);
  }

  // ---------- learning progress ----------
  const lvl = (n, id) => (((KH().learn[n] || {})[id]) || {}).lvl || 0;
  function setLvl(n, id, l){ const L = KH().learn[n] = KH().learn[n] || {}; if ((L[id] || {}).lvl >= l) return; L[id] = {lvl:l, at:now(), by:A.me()}; if (l === 2) A.timing && A.timing.unit(1); A.save(); }
  const team = () => ((S().shifts && S().shifts.team && S().shifts.team[site()]) || []).filter(p => p.tier !== 'owner' && !p.left).map(p => p.n);
  const tierOf = n => { const p = ((S().shifts && S().shifts.team && S().shifts.team[site()]) || []).find(y => y.n === n); return p ? p.tier : n === me() ? S().tier : 'staff'; };
  A.knowDone = n => { const t = RANK[tierOf(n)] || 1, r = ready().filter(x => t >= RANK[x.for || 'staff']);
    return {total:r.length, passed:r.filter(x => lvl(n, x.id) >= 2).length, signed:r.filter(x => lvl(n, x.id) >= 4).length}; };

  // ---------- one shape for the whole store (facts.js store_routines) ----------
  // A ready item is also a store routine, so checklists, the handbook, the schedule and June all read the same row.
  // Before facts.sql runs on a live store (A.facts.ready() false), the 'knowhow' doc is the only copy.
  const W2R = {during:'daily', asneeded:'as_needed'};
  // fixp13 (p27): a place from the starter list ("front") is not a room of the store facts (those ids are uuids):
  // the server refused the whole save ("Something in that entry doesn't fit"). Only a real room goes as the room; any
  // other place goes as words. The id is picked before the save, so the routine counts as this lesson meanwhile
  // (it showed "2 ready for the team" for one lesson while the save was on its way).
  const roomOf = z => { try { return z && A.facts.spaces && A.facts.spaces().some(y => y.id === z) ? z : ''; } catch(e){ return ''; } };
  async function toFacts(x){ if (!factsOn() || !A.facts.saveRoutine || !isMgr() || x.status !== 'ready') return;
    const zone = roomOf(x.where && x.where.zone), where = {zone, text:(zone ? (x.where.text || '') : placeName(x.where)).slice(0, 200)};
    if (!x.rid){ x.rid = crypto.randomUUID ? crypto.randomUUID() : A.uid(); A.save(); }
    // its place on the list: where it was, or last (it jumped to the top of the store's own steps)
    const was = A.facts.routines({site:x.site, all:true}).find(r => r.id === x.rid);
    try { const id = await A.facts.saveRoutine({sort:was ? was.sort : 900, id:x.rid, site:x.site, title:x.t, when:W2R[x.when] || x.when, role:x.for || 'staff', where, area:x.area, why:x.why,
      steps:(x.steps || []).map(text => ({text})), check:x.check, whatif:x.whatif, photo:x.photo, active:true, source:x.src || 'typed'});
      if (id && x.rid !== id){ x.rid = id; A.save(); } } catch(e){ console.error(e); toast('Saved here. The shared store record will catch up: '+e.message); } }
  async function dropFacts(x){ if (x.rid && factsOn() && A.facts.removeRoutine && isMgr()) try { await A.facts.removeRoutine(x.rid); } catch(e){ console.error(e); } }
  // Editing a job that came from the store facts makes it a know-how item linked to the same routine.
  function adopt(x){ if (!x || !x.fromFacts) return x; const it = newItem(Object.assign({}, x, {id:'k'+uid(), fromFacts:undefined, by:A.me(), at:now()})); A.save(); return it; }

  // ---------- talk instead of type ----------
  // big:true is the large "tap and talk" button. Where the browser can't listen (an iPhone home-screen app often
  // can't), it says how to use the keyboard's own microphone instead, which works everywhere.
  function mic(box, big){ const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Rec) return big ? h('p',{class:'small muted'},'🎙️ To talk instead of type: tap in the box, then the microphone on your keyboard.') : null;
    const label = big ? '🎙️ Tap and talk' : '🎙️ Talk';
    let rec = null;
    const b = h('button',{class:big ? 'btn knowmic' : 'btn ghost',type:'button',onclick:() => {
      if (rec){ try { rec.stop(); } catch(e){} return; } // big button: tap again when done
      rec = new Rec(); rec.lang = 'en-US'; rec.interimResults = false; rec.continuous = !!big;
      b.textContent = big ? '🎙️ Listening… tap when done' : '🎙️ Listening…'; if (!big) b.disabled = true;
      rec.onresult = e => { const said = Array.from(e.results).slice(e.resultIndex).map(z => z[0].transcript).join(' ').trim(); if (said) box.value = (box.value ? box.value.trim()+(box.tagName === 'TEXTAREA' ? '\n' : ' ') : '')+said; };
      rec.onend = rec.onerror = () => { rec = null; b.textContent = label; b.disabled = false; box.focus(); };
      try { rec.start(); } catch(e){ rec = null; b.textContent = label; b.disabled = false; } }}, label);
    return b; }
  A.talkButton = mic; // the same button on other screens (heard.js)
  const bar = (done, total, label) => h('div',null, h('div',{class:'trbar','aria-label':label}, h('span',{style:'width:'+Math.round(done/Math.max(1, total)*100)+'%'})), h('p',{class:'small muted'}, label));

  // ---------- the lesson, as staff see it ----------
  function lessonBody(x){
    const wp = placeName(x.where), a = areaOf(x.area);
    return h('div',{class:'grid knowlesson'},
      h('p',{class:'small muted'}, a[1]+' '+a[2]+(AREA_WHEN[x.area] === x.when ? '' : ' · '+(whens().find(w => w[0] === x.when) || whens()[1])[1])+(x.for && x.for !== 'staff' ? ' · '+A.tierName(x.for)+' and up' : '')),
      wp || x.photo ? h('div',{class:'knowwhere'}, wp ? h('p',null, h('b',null,'📍 Where: '), wp) : null, x.photo ? h('img',{src:x.photo, alt:'Where: '+(wp || x.t), class:'knowphoto', loading:'lazy'}) : null) : null,
      h('ol',{class:'knowsteps'}, (x.steps || []).map(s => h('li',null, s))),
      x.why ? h('div',{class:'trwhy'}, h('p',{class:'small'}, h('b',null,'Why we do it this way: '), x.why)) : null,
      x.check ? h('p',{class:'small'}, h('b',null,'✔️ You know it\'s right when: '), x.check) : null,
      x.whatif ? h('p',{class:'small'}, h('b',null,'⚠️ If something goes wrong: '), x.whatif) : null);
  }

  // Jan 1 2027 (k01, k02): a coffee shop starts with three short drink cards (knowhow-data.js DRINKS). They land as drafts,
  // marked "Starter", and the team sees one only after a manager or the owner taps Ready on it.
  const drinksLeft = () => A.suits && A.suits({only:['cafe']}) && ['cafe'].includes(btypeId()) && isMgr() ? (KD().DRINKS || []).filter(d => !all().some(x => x.task === d.task)) : [];
  function drinkCard(){ const left = drinksLeft(); if (!left.length) return null;
    return h('section',{class:'card grid drinkstart'}, h('h2',null,'☕ Start with '+(left.length === 1 ? 'a drink card' : left.length+' drink cards')),
      h('p',null, left.map(d => d.t).join(', ')+'. Common starting points, not your recipe. Change the numbers to match your machine and your cups, then tap Ready.'),
      h('button',{class:'btn',type:'button',onclick:() => { left.forEach(d => newItem({task:d.task, area:'counter', t:d.t, steps:d.steps.slice(), why:d.why, check:d.check, whatif:d.whatif})); A.save(); toast('Added as drafts. Your team sees each one after you tap Ready.'); if (/^#\/teach\b/.test(location.hash)) A.route(); else location.hash = '#/teach'; }},'Add them as drafts'),
      h('p',{class:'small muted'},'Where the numbers come from: ', ...left.map((d, i) => [i ? ', ' : '', h('a',{href:d.src[1],target:'_blank',rel:'noopener'}, d.src[0])]).flat(), '. Your team doesn\'t see these until they are ready.')); }

  // ---------- How we do it here (everyone) ----------
  function list(v){
    const r = ready().filter(visibleTo), n = me();
    v.append(head('Training', 'How we do it here', 'This store\'s own way of doing things, in the owner\'s words. Ask a question, or pick one to learn.'));
    // ask
    const q = h('input',{type:'search',placeholder:'e.g. where do the bags go?','aria-label':'Ask how we do something',maxlength:'200',enterkeyhint:'search'});
    const out = h('div',{class:'grid','aria-live':'polite'});
    const ask = () => { const t = q.value.trim(); if (!t) return; const hits = search(t);
      out.replaceChildren(...(hits.length ? hits.map(x => h('a',{class:'item knowhit',href:'#/know/'+x.id}, h('b',null,x.t), h('span',{class:'small muted'}, cut((x.steps || []).join(' '), 120)), placeName(x.where) ? h('span',{class:'small'},'📍 '+placeName(x.where)) : null))
        : [h('div',{class:'msg'}, 'That one isn\'t written down yet. ', h('button',{class:'btn sm',type:'button',onclick:() => { A.knowAsk(t); out.replaceChildren(h('p',{class:'msg'},'Sent. The owner and managers see it under Asked of you on Today, and the answer lands here.')); }},'Ask the owner to add it')), (A.readyAnswers && A.readyAnswers(t)) || ''])); }; // round 31 (zv157): readyAnswers gives null when nothing fits
    v.append(h('form',{class:'card grid',onsubmit:e => { e.preventDefault(); ask(); }}, h('label',{class:'f'},'Ask how we do something', h('div',{class:'row'}, q, h('button',{class:'btn',type:'submit'},'Ask'), mic(q))), out));
    // Nothing yet (Christian, Dec 9 2026): one clear way in for the owner, talking first; plain words for everyone else.
    if (!r.length){
      const drafts = all().filter(x => x.status === 'draft').length;
      v.append(isMgr() ? h('div',{class:'card grid knowempty'}, h('h2',null,'Nothing written down yet'),
          h('p',null,'Tell it the way you\'d show a new hire, one job at a time. Talk or type; the app sorts it into steps, the why, and where things are, and you OK it before your team sees it.'),
          h('a',{class:'btn knowmic',href:'#/capture/talk/0'},'🎙️ Talk one job through'),
          h('div',{class:'row'}, h('a',{class:'btn ghost',href:'#/teach'},'Teach your store, one question at a time'),
            drafts ? h('a',{class:'btn quiet',href:'#/teach'}, drafts+' draft'+(drafts > 1 ? 's' : '')+' waiting for your OK') : null), drinkCard())
        : h('div',{class:'card'}, h('h2',null,'Nothing written down yet'), h('p',null,'The owner is still writing these down. Ask above and your question goes on their list; the Training courses cover the basics meanwhile.'),
          A.VIEWS.training ? h('a',{class:'btn ghost',href:'#/training'},'Training courses') : null));
      return; }
    const d = A.knowDone(n);
    v.append(bar(d.passed, d.total, d.passed+' of '+d.total+' learned · '+d.signed+' signed off'));
    // next one to learn, then by part of the day
    const next = r.slice().sort((a, b) => dayOf(a) - dayOf(b)).find(x => lvl(n, x.id) < 2);
    if (next) v.append(h('a',{class:'card knownext',href:'#/know/'+next.id}, h('span',{class:'small muted'},'Learn next'), h('h2',null, areaOf(next.area)[1]+' '+next.t), h('span',{class:'small'}, (next.steps || []).length+' steps · about 2 minutes')));
    areas().forEach(([id, ic, t]) => { const xs = r.filter(x => x.area === id); if (!xs.length) return;
      v.append(h('section',{class:'card'}, h('h2',null, ic+' '+t), h('div',{class:'list'}, xs.map(x => { const l = lvl(n, x.id);
        return h('a',{class:'item',href:'#/know/'+x.id,style:'display:block;text-decoration:none;color:inherit'}, h('b',null, LV_IC[l]+' '+x.t), ' ', h('span',{class:'small muted'}, LV[l]), placeName(x.where) ? h('div',{class:'small muted'},'📍 '+placeName(x.where)) : null); })))); });
    const wh = places().map(p => [p, r.filter(x => x.where && x.where.zone === p.id)]).filter(([, xs]) => xs.length);
    if (wh.length) v.append(h('details',{class:'card'}, h('summary',null, h('b',null,'📍 Where things happen')), h('ul',{class:'hblist'}, wh.map(([p, xs]) => h('li',null, h('b',null,p.name+': '), ...xs.map((x, i) => [i ? ', ' : '', h('a',{href:'#/know/'+x.id}, x.t)]).flat())))));
  }
  const dayOf = x => { const s = x.task && starter(x.task); return s ? s[5] : 7; };

  function lesson(v){
    const id = String(A.param() || '').split('/')[0], x = byId(id);
    v.append(h('a',{class:'small',href:'#/knowhow'},'← How we do it here'));
    if (!x || x.site !== site() || (x.status !== 'ready' && !isMgr())){ v.append(h('div',{class:'card'},'That one was not found.')); return; }
    const n = me(), l = lvl(n, x.id);
    if (l < 1) setLvl(n, x.id, 1);
    v.append(head('How we do it here', x.t, x.status !== 'ready' ? 'Draft: only managers see it until it\'s ready.' : (x.by ? 'From '+x.by.replace(' (sample)','') : '')));
    v.append(h('div',{class:'card'}, lessonBody(x),
      // fixp12 (p27): a lesson about tax gets the state's own rules and tax site, so a store rule can be checked
      A.taxDiffer && /\btax(ed|es|able)?\b/i.test([x.t].concat(x.steps || []).join(' ')) ? A.taxDiffer() : null));
    // the ladder: check, help, sign-off
    const qs = quiz(x), card = h('div',{class:'card grid'}, h('h2',null,'Your progress'), h('p',{class:'small'}, [1,2,3,4].map(i => (lvl(n, x.id) >= i ? LV_IC[i] : '○')+' '+LV[i]).join('  ·  ')));
    if (lvl(n, x.id) < 2){
      if (qs.length){ const f = h('form',{class:'grid'}, h('h3',null,'Quick check'), qs.map(([q, opts], i) => h('fieldset',{class:'grid'}, h('legend',null, (i+1)+'. '+q),
          opts.map((o, j) => h('label',{class:'checkrow'}, h('input',{type:'radio',name:'q'+i,value:String(j),required:true,'data-need':'Answer question '+(i+1)+' first.'}), o)))), h('button',{class:'btn',type:'submit'},'Check my answers'));
        f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f), wrong = qs.map(([,,a], i) => +d.get('q'+i) === a ? null : i+1).filter(Boolean);
          if (wrong.length) return toast('Not yet: look again at question'+(wrong.length > 1 ? 's ' : ' ')+wrong.join(', ')+'.'); setLvl(n, x.id, 2); toast('Nice! Next: do it once with someone beside you.'); A.route(); });
        card.append(f); }
      else card.append(h('button',{class:'btn',type:'button',onclick:() => { setLvl(n, x.id, 2); A.route(); }},'I\'ve got it'));
    } else if (lvl(n, x.id) < 3) card.append(h('p',{class:'small'},'Next: do it once with someone beside you.'), h('button',{class:'btn',type:'button',onclick:() => { setLvl(n, x.id, 3); toast('Next: do it alone while a manager watches. They sign it off.'); A.route(); }},'🤝 I did it with help'));
    else if (lvl(n, x.id) < 4) card.append(h('p',{class:'small muted'},'Last step: do it alone while a manager watches. They tap "Saw them do it alone" here.'));
    else card.append(h('p',{class:'msg'},'✅ Signed off. You can teach this one now.'));
    v.append(card);
    if (isMgr()){ const ns = team().filter(p => p !== A.me());
      if (ns.length) v.append(h('div',{class:'card'}, h('h2',null,'Sign someone off'), h('p',{class:'small muted'},'Only after you\'ve watched them do it alone.'), h('div',{class:'list'}, ns.map(p => { const pl = lvl(p, x.id);
        return h('div',{class:'item'}, h('b',null, p.replace(' (sample)','')), ' ', h('span',{class:'small muted'}, LV_IC[pl]+' '+LV[pl]),
          pl < 4 ? h('button',{class:'btn ghost sm',type:'button',onclick:() => { setLvl(p, x.id, 4); toast(p.replace(' (sample)','')+' is signed off'); A.route(); }},'✅ Saw them do it alone') : null); })))); }
    if (isMgr()) v.append(h('p',null, x.fromFacts ? h('button',{class:'btn ghost sm',type:'button',onclick:() => { const it = adopt(x); location.hash = '#/capture/'+it.id+'/0'; }},'Edit') : h('a',{class:'btn ghost sm',href:'#/capture/'+x.id+'/0'},'Edit'), ' ', checklistBtn(x)));
  }
  // One tap: the title goes on Today's checklist (opening or closing items only).
  function checklistBtn(x){ if (!A.checklistAdd || !['open','close'].includes(x.when)) return null; const part = x.when;
    if (A.checklistHas && A.checklistHas(part, x.t)) return h('span',{class:'small muted'},'✓ On the '+(part === 'open' ? 'opening' : 'closing')+' checklist');
    return h('button',{class:'btn ghost sm',type:'button',onclick:() => { A.checklistAdd(part, x.t); toast('Added to the '+(part === 'open' ? 'opening' : 'closing')+' checklist, linked to this how-to'); A.route(); }},'➕ Add to the '+(part === 'open' ? 'opening' : 'closing')+' checklist'); }

  // ---------- Teach your store (owner and managers) ----------
  // What to ask next: staff questions first, then drafts missing a why, then the next starter a new hire needs soonest.
  function nextUp(){
    const asks = KH().asks.filter(a => a.site === site() && !a.done);
    if (asks.length) return {kind:'ask', a:asks[0]};
    const d = all().find(x => x.status === 'draft' && (x.steps || []).length && !x.why && !(nextUp.skipped || new Set()).has(x.id));
    if (d) return {kind:'why', x:d};
    const have = new Set(all().map(x => x.task).filter(Boolean)), sk = nextUp.skipped || new Set();
    const s = starters().filter(s => !have.has(s[0]) && !sk.has(s[0]) && RANK[S().tier] >= RANK[s[6] || 'staff']).sort((a, b) => a[5] - b[5] || KD().AREAS.findIndex(z => z[0] === a[1]) - KD().AREAS.findIndex(z => z[0] === b[1]))[0];
    return s ? {kind:'starter', s} : null;
  }
  function askCard(compact){
    const x = nextUp(); if (!x) return null;
    const skip = key => { (nextUp.skipped = nextUp.skipped || new Set()).add(key); A.route(); };
    if (x.kind === 'why'){ const box = h('textarea',{rows:'3','aria-label':'Why you do it that way',placeholder:'e.g. "Customers here expect…" or "I learned the hard way when…"'});
      return h('form',{class:'card grid knowask',onsubmit:e => { e.preventDefault(); const t = box.value.trim(); if (!t) return toast('A sentence is plenty'); x.x.why = t; x.x.upd = now(); A.save(); location.hash = '#/capture/'+x.x.id+'/2'; }},
        h('span',{class:'small muted'},'From your list: '+x.x.t), h('h2',null,'Why do you do it that way?'), h('p',{class:'small muted'}, KD().ASK[1][2]), box,
        h('div',{class:'row'}, h('button',{class:'btn',type:'submit'},'Next'), mic(box), h('button',{class:'btn quiet',type:'button',onclick:() => skip(x.x.id)},'Skip for now'))); }
    if (x.kind === 'ask'){ const a = x.a;
      return h('div',{class:'card grid knowask'}, h('span',{class:'small muted'}, '🙋 '+(a.by || 'Someone').replace(' (sample)','')+' asked'), h('h2',null,'“'+a.q+'”'),
        h('p',{class:'small muted'},'Answer it once and everyone can find it. Ask a question will answer it next time.'),
        h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:() => { const it = newItem({t:cut(a.q.replace(/\?$/,''), 70), area:'counter'}); a.done = it.id; A.save(); location.hash = '#/capture/'+it.id+'/0'; }},'Answer it'),
          h('button',{class:'btn quiet',type:'button',onclick:() => { a.done = 'dismissed'; A.save(); A.route(); }},'Not needed'))); }
    const s = x.s, a = areaOf(s[1]), box = h('textarea',{rows:compact ? '3' : '5','aria-label':s[3],placeholder:'For example: '+s[4]});
    return h('form',{class:'card grid knowask',onsubmit:e => { e.preventDefault(); const st = toSteps(box.value); if (!st.length) return toast('Say it any way you like. One line is fine.');
        const it = newItem({task:s[0], area:s[1], t:s[2], steps:st, for:s[6] || 'staff', where:{zone:s[8] && places().some(p => p.id === s[8]) ? s[8] : '', text:''}}); A.save(); location.hash = '#/capture/'+it.id+'/1'; }},
      h('span',{class:'small muted'}, a[1]+' '+a[2]+(s[5] <= 1 ? ' · a new hire needs this on day one' : '')), h('h2',null, s[2]), h('p',null, h('b',null, s[3])), box,
      h('p',{class:'small muted'}, KD().ASK[0][2]),
      h('div',{class:'row'}, h('button',{class:'btn',type:'submit'},'Next'), mic(box), h('button',{class:'btn quiet',type:'button',onclick:() => skip(s[0])},'Skip for now'),
        h('button',{class:'btn quiet',type:'button',onclick:() => { const k = KH().skip[site()] = KH().skip[site()] || {}; k[s[0]] = true; A.save(); toast('Got it. It won\'t come up again.'); A.route(); }},'Not something we do')));
  }
  function teach(v){
    v.append(head('Training', 'Teach your store', 'What you know, one question at a time. Each answer becomes a lesson your team can read, practice, get signed off on, and ask questions about.'));
    if (!isMgr()){ v.append(A.needLevel('manager','Teaching the store')); return; }
    const st = starters(), have = new Set(all().map(x => x.task).filter(Boolean)), r = ready();
    const day1 = st.filter(s => s[5] <= 1), d1 = day1.filter(s => r.some(x => x.task === s[0])).length;
    v.append(bar(r.length, Math.max(r.length, st.length), r.length+' ready for the team · day one: '+d1+' of '+day1.length));
    const c = askCard(); v.append(c || h('div',{class:'card'}, h('h2',null,'🎉 Everything on the list is answered'), h('p',{class:'small'},'Add anything else your store does with "Something not on the list".')));
    v.append(h('div',{class:'row'}, h('a',{class:'btn knowmic',href:'#/capture/talk/0'},'🎙️ Talk one job through'), h('a',{class:'btn ghost',href:'#/dump'},'📝 Today\'s work, as a list'), h('a',{class:'btn ghost',href:'#/capture/new/0'},'➕ Something not on the list'), h('a',{class:'btn quiet',href:'#/knowhow'},'See it as your team does')));
    { const dc = drinkCard(); if (dc) v.append(dc); }
    v.append(importCard());
    // drafts
    const drafts = all().filter(x => x.status === 'draft');
    if (drafts.length) v.append(h('section',{class:'card'}, h('h2',null,'Almost ready ('+drafts.length+')'), h('p',{class:'small muted'},'Your team sees these once you tap Ready.'),
      h('div',{class:'list'}, drafts.map(x => h('a',{class:'item',href:'#/capture/'+x.id+'/'+(x.why ? 5 : 1),style:'display:block;text-decoration:none;color:inherit'}, h('b',null,x.t), ' ', h('span',{class:'small muted'}, x.why ? 'Check and finish' : 'Needs a why'))))));
    // by area: what's done and what's still to ask
    areas().forEach(([id, ic, t]) => { const xs = all().filter(x => x.area === id && x.status === 'ready'), todo = st.filter(s => s[1] === id && !have.has(s[0]));
      if (!xs.length && !todo.length) return;
      v.append(h('details',{class:'card'}, h('summary',null, h('b',null, ic+' '+t), ' ', h('span',{class:'small muted'}, xs.length+' of '+(xs.length + todo.length))),
        h('div',{class:'list'}, xs.map(x => h('a',{class:'item',href:'#/know/'+x.id}, '✓ '+x.t)),
          todo.map(s => h('a',{class:'item muted',href:'#/capture/s:'+s[0]+'/0'}, '○ '+s[2]))))); });
    // the team's progress, and who is waiting for a sign-off
    const ns = team(); if (ns.length && r.length){
      const waiting = ns.flatMap(p => r.filter(x => lvl(p, x.id) === 3).map(x => [p, x]));
      v.append(h('section',{class:'card'}, h('h2',null,'Your team'), h('div',{class:'list'}, ns.map(p => { const d = A.knowDone(p);
          return h('div',{class:'item'}, h('b',null, p.replace(' (sample)','')), ' ', h('span',{class:'small muted'}, d.passed+' of '+d.total+' learned · '+d.signed+' signed off')); })),
        waiting.length ? h('div',null, h('h3',null,'Waiting for your sign-off'), waiting.map(([p, x]) => h('div',{class:'item'}, p.replace(' (sample)','')+' · '+x.t+' ',
          h('button',{class:'btn ghost sm',type:'button',onclick:() => { setLvl(p, x.id, 4); toast('Signed off'); A.route(); }},'✅ Saw them do it alone')))) : null)); }
    // places
    if (typeof A.floorZones !== 'function' || !(A.floorZones() || []).length) v.append(placesCard());
  }
  // Drafts made for this store from what the owner already told us (a .json list in the same fixed fields). Each one
  // lands as a draft and waits for the owner's OK, like anything typed here. Christian, Dec 9 2026.
  function importCard(){
    const fi = h('input',{type:'file',accept:'.json,application/json','aria-label':'Drafts file (.json)'});
    fi.addEventListener('change', async () => { const f = fi.files[0]; if (!f) return;
      try { const n = importDrafts(JSON.parse(await f.text())); toast(n ? n+' draft'+(n > 1 ? 's' : '')+' added. Check each one and tap Ready.' : 'Nothing new in that file.'); A.route(); }
      catch(e){ toast('That file couldn\'t be read: '+e.message); } });
    return h('details',{class:'card'}, h('summary',null, h('b',null,'📥 Bring in drafts from a file')),
      h('p',{class:'small muted'},'For a drafts file made from what you already told us (or from another store\'s handbook). Every one comes in as a draft: nothing reaches your team until you check it and tap Ready.'), fi);
  }
  const ONE = (x, n) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n);
  function importDrafts(data){
    const list = Array.isArray(data) ? data : data && Array.isArray(data.items) ? data.items : null; if (!list) throw new Error('no list of jobs');
    const have = new Set(all().map(x => x.t.toLowerCase())), areas = KD().AREAS.map(a => a[0]), whens = WHEN.map(w => w[0]); let n = 0;
    list.slice(0, 80).forEach(o => { if (!o || typeof o !== 'object') return; const t = ONE(o.t || o.title, 70), steps = (Array.isArray(o.steps) ? o.steps : toSteps(o.steps)).map(y => ONE(y, 300)).filter(Boolean).slice(0, 15);
      if (!t || !steps.length || have.has(t.toLowerCase())) return; have.add(t.toLowerCase());
      const area = areas.includes(o.area) ? o.area : 'counter', w = o.where || {}, zone = places().find(p => p.name.toLowerCase() === ONE(w.place || w.zone, 60).toLowerCase());
      newItem({t, area, when:whens.includes(o.when) ? o.when : '', steps, why:ONE(o.why, 600), check:ONE(o.check, 300), whatif:ONE(o.whatif, 400),
        where:{zone:zone ? zone.id : '', text:ONE(w.text || (typeof w === 'string' ? w : ''), 120)}, for:['staff','lead','manager','owner'].includes(o.for) ? o.for : 'staff', status:'draft', by:'Drafted for you', said:ONE(o.note, 600)}); n++; });
    if (n) A.save(); return n;
  }
  function placesCard(){
    const cur = places(), box = h('textarea',{rows:'4','aria-label':'Places in your store, one per line'}, cur.map(p => p.name).join('\n'));
    return h('details',{class:'card'}, h('summary',null, h('b',null,'📍 Places in your store'), ' ', h('span',{class:'small muted'}, cur.length+' places')),
      h('p',{class:'small muted'},'Lessons say where things happen. One place per line, the way your team would say it ("back room", "under the counter"). Once your floor plan is set up, its sections are used instead.'),
      box, h('button',{class:'btn sm',type:'button',onclick:() => { const old = places(); KH().places[site()] = box.value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 40)
        .map(name => ({id:(old.find(p => p.name.toLowerCase() === name.toLowerCase()) || {}).id || 'p'+uid(), name})); A.save(); toast('Saved'); A.route(); }},'Save places'));
  }

  const zoneHeld = {}; // lesson id -> place tapped on the "where" question, not saved yet (dropped on ss-lock)
  document.addEventListener('ss-lock', () => Object.keys(zoneHeld).forEach(k => delete zoneHeld[k]));
  // One question per screen: 0 steps (and title), 1 why, 2 where, 3 how they know it's right, 4 what if, 5 check it and finish.
  function capture(v){
    if (!isMgr()){ v.append(A.needLevel('manager','Teaching the store')); return; }
    let [id, step] = String(A.param() || '').split('/'); step = +step || 0;
    let x = byId(id), s = null;
    if (id === 'talk') return talk(v);
    if (id === 'new' || /^s:/.test(id)){ s = /^s:/.test(id) ? starter(id.slice(2)) : null; x = null; }
    else if (!x){ v.append(h('a',{class:'small',href:'#/teach'},'← Teach your store'), h('div',{class:'card'},'That one was not found.')); return; }
    const go = n => { location.hash = '#/capture/'+x.id+'/'+n; };
    const title = x ? x.t : s ? s[2] : 'Something your store does';
    v.append(h('a',{class:'small',href:'#/teach'},'← Teach your store'), head('Teach your store', title, null));
    v.append(h('div',{class:'stepdots','aria-label':'Question '+(Math.min(step, 5) + 1)+' of 6'}, [0,1,2,3,4,5].map(i => h('i',{class:i <= step ? 'on' : ''}))));
    const nav = (save, opt) => h('div',{class:'row'}, h('button',{class:'btn',type:'submit'}, step >= 4 ? 'See the lesson' : 'Next'),
      step > 0 ? h('button',{class:'btn quiet',type:'button',onclick:() => go(step - 1)},'Back') : null,
      opt ? h('button',{class:'btn quiet',type:'button',onclick:() => go(step + 1)},'Skip') : null);
    if (step === 0){
      const tIn = h('input',{type:'text',name:'t',maxlength:'70',required:true,value:x ? x.t : s ? s[2] : '','aria-label':'What it is called'});
      const area = h('select',{'aria-label':'Part of the day'}, areasFor(x ? x.area : s ? s[1] : '').map(([aid, ic, t]) => h('option',{value:aid,selected:(x ? x.area : s ? s[1] : 'counter') === aid}, ic+' '+t)));
      const box = h('textarea',{rows:'7','aria-label':'The steps',placeholder:s ? 'For example: '+s[4] : 'Say it like you\'d tell someone standing next to you.'}, x ? (x.steps || []).join('\n') : '');
      const f = h('form',{class:'card grid'}, s ? h('p',null, h('b',null, s[3])) : null, h('label',{class:'f'},'What it\'s called', tIn), h('label',{class:'f'},'Part of the day', area),
        h('label',{class:'f'}, x || s ? 'The steps' : 'How do you do it? The steps', box), h('p',{class:'small muted'}, KD().ASK[0][2]), h('div',{class:'row'}, mic(box)), nav());
      f.addEventListener('submit', e => { e.preventDefault(); const st = toSteps(box.value); if (!st.length) return toast('Add at least one step');
        if (!x) x = newItem({task:s ? s[0] : null, area:area.value, for:s ? s[6] || 'staff' : 'staff'});
        Object.assign(x, {t:tIn.value.trim().slice(0, 70), area:area.value, steps:st, upd:now()}); if (!x.when || (AREA_WHEN[area.value] && x.status === 'draft')) x.when = AREA_WHEN[area.value] || x.when || 'during';
        A.save(); toFacts(x); go(1); });
      v.append(f); return;
    }
    if (step === 5) return finish(v, x);
    const [key, q, hint] = KD().ASK[step];
    const f = h('form',{class:'card grid'}, h('h2',null, q), h('p',{class:'small muted'}, hint));
    if (key === 'where'){
      const ps = places(), pick = h('div',{class:'chips',role:'radiogroup','aria-label':'Place'});
      // fixp14 (p31): a place tapped and then a redraw (a sync) came back unpicked, so only "Exactly where" was kept. The tap
      // is held for this lesson until Next saves it, and the picked chip says so in words too.
      let zone = x.id in zoneHeld ? zoneHeld[x.id] : x.where && x.where.zone || '';
      const draw = () => pick.replaceChildren(...ps.map(p => h('button',{type:'button',role:'radio','aria-checked':String(zone === p.id),class:'chip'+(zone === p.id ? ' on' : ''),onclick:() => { zone = zone === p.id ? '' : p.id; zoneHeld[x.id] = zone; draw(); }}, (zone === p.id ? '✓ ' : '') + p.name)));
      draw();
      const txt = h('input',{type:'text',maxlength:'120','aria-label':'Exactly where',placeholder:'Exactly where (e.g. "bottom shelf, left of the sink")',value:x.where && x.where.text || ''});
      const ph = h('div',null, x.photo ? h('img',{src:x.photo, alt:'Photo of the spot', class:'knowphoto'}) : null);
      const cam = A.scanner && A.scanner.photo ? h('button',{class:'btn ghost sm',type:'button',onclick:async () => { const d = await A.scanner.photo({max:480}); if (!d) return; x.photo = d; A.save(); ph.replaceChildren(h('img',{src:d, alt:'Photo of the spot', class:'knowphoto'})); }}, x.photo ? '📸 New photo' : '📸 Photo of the spot') : null;
      f.append(pick, txt, h('div',{class:'row'}, cam, x.photo ? h('button',{class:'btn quiet sm',type:'button',onclick:() => { x.photo = ''; A.save(); A.route(); }},'Remove photo') : null), ph, nav(null, true));
      f.addEventListener('submit', e => { e.preventDefault(); x.where = {zone, text:txt.value.trim()}; delete zoneHeld[x.id]; x.upd = now(); A.save(); toFacts(x); go(3); });
    } else {
      const box = h('textarea',{rows:'4','aria-label':q}, x[key] || '');
      f.append(box, h('div',{class:'row'}, mic(box)), nav(null, true));
      f.addEventListener('submit', e => { e.preventDefault(); x[key] = box.value.trim(); x.upd = now(); A.save(); toFacts(x); go(step + 1); });
    }
    v.append(f);
  }
  // One job, talked through in one go; the next screen is the usual "this is what your team will see" check.
  function talk(v){
    v.append(h('a',{class:'small',href:'#/teach'},'← Teach your store'), head('Teach your store', 'Talk one job through', 'Say it the way you\'d show someone standing next to you: what you do, why, where things are, and what to do if it goes wrong. The app sorts it; you check it next.'));
    const tIn = h('input',{type:'text',maxlength:'70','aria-label':'What the job is called',placeholder:'e.g. Opening the store'});
    const area = h('select',{'aria-label':'Part of the day'}, areasFor('').map(([aid, ic, t]) => h('option',{value:aid}, ic+' '+t)));
    const box = h('textarea',{rows:'9','aria-label':'Talk it through',placeholder:'e.g. Come in the back door and turn on the lights by the middle door. Then flip the sign to Open. We do it in that order because nobody should walk into a dark store. The bags are under the counter. If the register won\'t turn on, unplug it for ten seconds.'});
    let photo = '';
    const ph = h('div');
    const cam = A.scanner && A.scanner.photo ? h('button',{class:'btn ghost',type:'button',onclick:async () => { const d = await A.scanner.photo({max:480}); if (!d) return; photo = d; ph.replaceChildren(h('img',{src:d, alt:'Photo of the spot', class:'knowphoto'})); }},'📸 Add a photo of the spot') : null;
    const f = h('form',{class:'card grid'}, h('label',{class:'f'},'What\'s the job called?', tIn), h('label',{class:'f'},'Part of the day', area),
      h('div',{class:'row'}, mic(box, true)), box, h('p',{class:'small muted'},'Ramble is fine. "Because…" becomes the why, "If it jams…" becomes what to do when it goes wrong, and "the bags are under the counter" becomes the where.'),
      h('div',{class:'row'}, cam), ph,
      h('div',{class:'row'}, h('button',{class:'btn',type:'submit'},'Sort it into a lesson'), h('a',{class:'btn quiet',href:'#/teach'},'Cancel')));
    f.addEventListener('submit', e => { e.preventDefault(); const said = box.value.trim(); if (!said) return toast('Say or type how you do it first');
      const got = talkSplit(said, places()); if (!got.steps.length) got.steps = toSteps(said);
      const s0 = matchStarter(tIn.value || got.steps[0] || ''), t = tIn.value.trim() || (s0 ? s0[2] : cut(got.steps[0], 60));
      const x = newItem({task:s0 && !all().some(y => y.task === s0[0]) ? s0[0] : null, area:area.value, t:t.slice(0, 70), steps:got.steps, why:got.why, check:got.check, whatif:got.whatif, where:got.where, photo, said:said.slice(0, 4000)});
      x.when = AREA_WHEN[area.value] || 'during'; A.save(); toast('Sorted. Check it, change anything, then tap Ready.'); location.hash = '#/capture/'+x.id+'/5'; });
    v.append(f);
  }
  function finish(v, x){
    v.append(h('p',{class:'small muted'},'This is what your team will see. Tap Back to change anything.'));
    if (x.said && x.status !== 'ready') v.append(h('details',{class:'card'}, h('summary',null, h('b',null, x.by === 'Drafted for you' ? 'Where this draft came from' : 'What you said')), h('p',{class:'small'}, x.said),
      h('p',{class:'small'}, h('a',{href:'#/capture/'+x.id+'/0'},'Fix the steps'), ' · ', h('a',{href:'#/capture/'+x.id+'/1'},'Fix the why'), ' · ', h('a',{href:'#/capture/'+x.id+'/2'},'Fix the where'))));
    v.append(h('div',{class:'card'}, h('h2',null, x.t), lessonBody(x)));
    const qs = quiz(x);
    if (qs.length) v.append(h('details',{class:'card'}, h('summary',null, h('b',null,'The quick check ('+qs.length+' question'+(qs.length > 1 ? 's' : '')+')')), h('p',{class:'small muted'},'Made from your own answers. It gets better as you teach more.'),
      h('ol',null, qs.map(([q, o, a]) => h('li',null, q, h('ul',null, o.map((y, j) => h('li',{class:j === a ? 'right' : 'muted'}, (j === a ? '✓ ' : '')+y))))))));
    const when = h('select',{'aria-label':'When it happens'}, whens().map(([w, t]) => h('option',{value:w,selected:x.when === w}, t)));
    const forSel = h('select',{'aria-label':'Who it\'s for'}, ['staff','lead','manager','owner'].map(t => h('option',{value:t,selected:(x.for || 'staff') === t}, A.tierName(t)+(t === 'staff' ? ' (everyone)' : ' and up'))));
    const f = h('form',{class:'card grid'}, h('label',{class:'f'},'When it happens', when), h('label',{class:'f'},'Who it\'s for', forSel),
      h('div',{class:'row'}, h('button',{class:'btn',type:'submit'}, x.status === 'ready' ? 'Save' : 'Ready for the team'),
        h('button',{class:'btn quiet',type:'button',onclick:() => { location.hash = '#/capture/'+x.id+'/4'; }},'Back'),
        x.status !== 'ready' ? h('button',{class:'btn quiet',type:'button',onclick:() => { x.when = when.value; x.for = forSel.value; A.save(); toast('Kept as a draft'); A.go('teach'); }},'Keep as a draft') : null,
        h('button',{class:'btn quiet',type:'button',onclick:() => { if (!confirm('Delete "'+x.t+'"?')) return; KH().items = KH().items.filter(y => y.id !== x.id); A.save(); dropFacts(x); A.go('teach'); }},'Delete')));
    f.addEventListener('submit', e => { e.preventDefault(); const first = x.status !== 'ready'; Object.assign(x, {when:when.value, for:forSel.value, status:'ready', upd:now()}); A.save(); toFacts(x);
      const tw = first && /^(open|close)$/.test(x.when) && A.stepTwin && A.stepTwin(x.when, x.t);
      toast(tw ? 'Ready. It looks like a step you already have: "'+cut(tw, 60)+'". Open Checklists to join them.' : first ? 'Ready. Your team can learn it now, and Ask a question knows it.' : 'Saved'); location.hash = first ? '#/teach' : '#/know/'+x.id; });
    v.append(f);
    const cb = checklistBtn(Object.assign({}, x)); if (cb && x.status === 'ready') v.append(h('p',null, cb));
  }

  // Today's work as a list: each line becomes a draft, matched to a starter when it clearly is one. The whys come one at a time later.
  function dump(v){
    if (!isMgr()){ v.append(A.needLevel('manager','Teaching the store')); return; }
    v.append(h('a',{class:'small',href:'#/teach'},'← Teach your store'), head('Teach your store', 'Today\'s work, as a list', 'Everything you did today, one thing per line, in order. Don\'t explain yet: the app asks why one at a time, later.'));
    const box = h('textarea',{rows:'10','aria-label':'What you did today, one thing per line',placeholder:A.forKind({bookstore:'Unlocked, lights, sign\nCounted the drawer to $150\nChecked in the Faire box\nCalled Mrs. Olson about her order\nWatered the window plant', cafe:'Unlocked, lights, sign\nWrote the fridge temperatures\nDialed in the espresso\nCalled Mrs. Olson about her order\nCleaned the machine', nocounter:'Loaded the car\nTexted the first customer\nDid the kitchen and both bathrooms\nPut the key back\nWashed the cloths'}, 'Unlocked, lights, sign\nCounted the drawer to $150\nChecked in a delivery\nCalled Mrs. Olson about her order\nTidied the front')});
    const out = h('div',{class:'grid','aria-live':'polite'});
    const f = h('form',{class:'card grid'}, box, h('div',{class:'row'}, h('button',{class:'btn',type:'submit'},'Turn it into lessons'), mic(box)), out);
    f.addEventListener('submit', e => { e.preventDefault(); const lines = box.value.split(/\n+/).map(x => x.replace(/^\s*(\d+[.)]|[-*•])\s*/,'').trim()).filter(x => x.length > 2).slice(0, 40);
      if (!lines.length) return toast('Add one thing per line');
      const have = new Set(all().map(x => x.task).filter(Boolean)), made = [];
      lines.forEach(l => { const s = matchStarter(l);
        if (s && have.has(s[0])){ const it = all().find(x => x.task === s[0]); if (it && !(it.steps || []).some(y => y.toLowerCase() === l.toLowerCase())) made.push([it, 'added to']); return; }
        const it = newItem({task:s ? s[0] : null, area:s ? s[1] : 'counter', t:cut(s ? s[2] : l, 70), steps:[l.replace(/^./, c => c.toUpperCase())], for:s ? s[6] || 'staff' : 'staff'});
        if (s) have.add(s[0]); made.push([it, 'new']); });
      A.save(); box.value = '';
      out.replaceChildren(h('p',{class:'msg'}, made.filter(m => m[1] === 'new').length+' new drafts. Each one asks you "why" next, one at a time, on Teach your store.'),
        h('div',{class:'list'}, made.map(([it, k]) => h('a',{class:'item',href:'#/capture/'+it.id+'/0'}, h('b',null, it.t), ' ', h('span',{class:'small muted'}, k === 'new' ? 'new draft' : 'already taught, open to add a step')))),
        h('a',{class:'btn',href:'#/teach'},'Answer the whys')); });
    v.append(f);
  }

  // ---------- reuse by other screens ----------
  function search(q){
    const qw = wds(q); if (!qw.length) return [];
    return ready().filter(visibleTo).map(x => { const tw = new Set(wds(x.t)), bw = new Set(wds([x.t, (x.steps || []).join(' '), x.why, placeName(x.where), x.check, x.whatif].join(' ')));
      let s = 0; qw.forEach(w => { if (tw.has(w)) s += 3; else if (bw.has(w)) s += 2; }); return [s / Math.sqrt(qw.length), x]; })
      .filter(([s]) => s >= 1.4).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, x]) => x);
  }
  // For June: every ready item, as one searchable entry (title, steps, where, why).
  A.knowCorpus = () => ready().filter(visibleTo).map(x => ({t:x.t, body:(x.steps || []).join(' ')+(placeName(x.where) ? '\nWhere: '+placeName(x.where) : '')+(x.why ? '\nWhy: '+x.why : ''), href:'#/know/'+x.id, label:'How we do it here'}));
  // Anchor 18 (a10): a note the app sent by itself (a.auto: a coworker's old open clock-in) is not one of my questions
  A.knowMine = () => KH().asks.filter(a => a.site === site() && a.by === me() && !a.auto); // I need the owner: my questions
  A.knowAsksAbout = f => KH().asks.filter(a => a.site === site() && f(a)); // anchor 3 (a10): asks that name a person
  // Dec 27 (a12): a second time fix for the same person and day (a start time, then "My time is wrong today") joins the
  // one still waiting, so the owner sees one and can't fix the time twice. The new words lead; the earlier ones stay
  // only if the new ones leave out a start or stop time.
  const FIX = /^(?:TODAY: )?TIME FIX: /, fixDay = x => (String(x).match(/ on ([A-Z][a-z]+, [A-Z][a-z]+ \d{1,2})\b/) || [])[1] || '';
  const fixWho = x => (String(x).match(/^(?:TODAY: )?TIME FIX: This is (.+?)\. /) || [])[1] || '';
  // Security read Dec 27: a store tablet's fix with no name never joins (anyone can send one there), and the earlier
  // words always stay when any time in them differs, so a second fix can't erase someone's first.
  const tabletDev = () => { try { return !!localStorage.getItem('shop-steady-kiosk') || localStorage.getItem('shop-steady-shared') === '1'; } catch(e){ return false; } };
  const fixTimes = x => (String(x).match(/\d{1,2}:\d\d\s*[AP]M/gi) || []).map(t => t.replace(/\s+/g, '').toUpperCase());
  function fixJoin(q, more){ const day = fixDay(q), who = fixWho(q); if (!FIX.test(q) || !day || (!who && tabletDev())) return false;
    const old = KH().asks.find(a => a.site === site() && a.by === me() && !a.done && FIX.test(a.q || '') && fixDay(a.q) === day
      && (who ? A.samePerson(fixWho(a.q), who) : !fixWho(a.q))); if (!old) return false;
    const body = x => x.replace(FIX, '').trim(), nowT = new Set(fixTimes(body(q)));
    const keep = ['started at', 'stopped at'].some(w => body(old.q).includes(w) && !body(q).includes(w)) || fixTimes(body(old.q)).some(t => !nowT.has(t));
    const pre = (/^TODAY: /.test(q) || /^TODAY: /.test(old.q) ? 'TODAY: ' : '')+'TIME FIX: ', was = keep ? ' Earlier I wrote: '+body(old.q) : '';
    // Anchor 7 (security): words that don't fit whole start a new ask, so nothing anyone wrote is cut off
    if ((pre+body(q)+was).length > 1200) return false;
    old.q = pre+body(q)+was; if (more) Object.assign(old, more);
    old.at = now(); old.joined = (old.joined || 0) + 1; KH().asks.splice(KH().asks.indexOf(old), 1); KH().asks.unshift(old); return true; }
  // Round 40 (zv192, zv191, zv181; council r83): the Ask box and I need the owner both land here, so the same question
  // still waiting from the same person isn't added twice ("TODAY: " counts as the same words).
  const sameQ = x => String(x || '').replace(/^TODAY: /, '').replace(/[?.!\s]+$/, '').trim().toLowerCase();
  A.knowAsk = (q, more) => { if (KH().asks.some(a => a.site === site() && a.by === me() && !a.done && sameQ(a.q) === sameQ(q) && !/^TODAY: /.test(q))) return false;
    if (fixJoin(String(q), more)){ A.save(); return 'joined'; }
    const a = Object.assign({id:'q'+uid(), site:site(), q:String(q).slice(0, 1200), by:me(), at:now()}, more || {}); // more: {off:day, pid} for a day off (shifts.js)
    if (A.askTest()) a.test = S().tier; // wave 2 (zv269): sent from "View as", under your own login: a test, and labelled so
    KH().asks.unshift(a);
    // Dec 24 stress test: the list was cut at 50, answered or not, so waiting questions vanished. Only answered ones go.
    { const L = KH().asks; for (let i = L.length - 1; i >= 0 && L.length > 50; i--) if (L[i].done) L.splice(i, 1); }
    A.save(); };
  // Signed in and viewing below your own level ("View as"): what you send goes out under your own login.
  A.askTest = () => !!(A.myRole && RANK[A.myRole] > (RANK[S().tier] || 1));
  // For Today's checklist: the how-to behind a step with the same title.
  A.knowFor = t => { const k = String(t || '').trim().toLowerCase(); const x = k && (ready().find(y => String(y.step || '').trim().toLowerCase() === k) || ready().find(y => y.t.toLowerCase() === k)); return x ? '#/know/'+x.id : null; };
  // For "How this store runs": everything taught, by part of the day.
  A.knowSection = () => { const r = ready().filter(visibleTo); if (!r.length) return null;
    return h('section',{class:'card grid hbsec'}, h('h2',null, h('span',{'aria-hidden':'true'},'🏪 '),'How we do it here'),
      ...whens().map(([w, t]) => { const xs = r.filter(x => x.when === w); return xs.length ? h('div',null, h('h3',null,t), h('ul',{class:'hblist'}, xs.map(x => h('li',null, h('a',{href:'#/know/'+x.id}, x.t), placeName(x.where) ? ' · '+placeName(x.where) : '')))) : null; })); };

  // ---------- Asked of you (wave 1: zv259; council r119 items 2 and 11) ----------
  // "I need the owner" said "the owner sees it on their list", but the list was one question at a time inside Teach
  // your store, folded under More for the owner and nowhere for a manager. Now one card on Today for managers and the
  // owner lists every open question (not their own), with Reply (the words go back under My questions) and Done.
  // An ask: {id, site, q, by, at, done?, reply?, repliedBy?, repliedAt?}; done = 'reply' | 'closed' | 'dismissed' | a how-to id.
  // A test sent from "View as" (a.test) shows too, even though it is under your own name, marked as a test.
  // fixw35 (a09): a time-off ask about your own days never waits for your own OK, a test from View as included.
  const meId = () => { const w = A.whoNow && A.whoNow(); return w ? w.id : A.myPay && A.myPay.id; };
  const ownOff = a => !!a.off && (a.by === me() || (!!a.pid && a.pid === meId()));
  const openAsks = () => KH().asks.filter(a => a.site === site() && !a.done && (a.by !== me() || a.test) && !ownOff(a));
  const testChip = a => a.test ? h('span',{class:'chip amber'},'Test from View as '+A.tierName(a.test)) : null;
  A.askedOpen = () => (isMgr() ? openAsks() : []);
  // Wave 5 (zv291 #1): once a person's time is fixed or added on Timesheets, their waiting time fix is answered, so
  // "Waiting for the owner" goes away and the owner doesn't fix it twice. name: the person on the team list.
  A.timeFixDone = (name, note) => { const nm = String(name || ''), bare = nm.replace(/ \(sample\)$/, '');
    KH().asks.filter(a => a.site === site() && !a.done && /^(?:TODAY: )?TIME FIX:/.test(a.q || '') && a.by !== me() && (a.by === nm || a.by === bare))
      .forEach(a => Object.assign(a, {reply:note, repliedBy:me(), repliedAt:now(), done:'reply'})); };
  // A manager's own time fix: it waits for the owner or another manager (never their own OK). Said on their Asked of you.
  const ownFixes = () => KH().asks.filter(a => a.site === site() && !a.done && !a.test && a.by === me() && /^(?:TODAY: )?TIME FIX:/.test(a.q || ''));
  const ownFixLine = () => { if (S().tier === 'owner' || !ownFixes().length) return null;
    // Wave 6 (zv302 #5): "It went to the owner and Max" when Max sent it. A login name and a team name can differ
    // ("Max", "Max Ruiz"), so the first name is compared too.
    const first = x => String(x || '').replace(/ \(sample\)$/, '').split(' ')[0].toLowerCase(), mine = p => A.samePerson(p.n, me()) || (A.myPay && p.id && p.id === A.myPay.id);
    const others = (A.teamNow ? A.teamNow() : []).filter(p => p.tier === 'manager' && !mine(p)).map(p => p.n.replace(/ \(sample\)$/, ''));
    return h('p',{class:'small ownfixline'}, h('span',{class:'chip amber'},'Your time fix'), ' It went to the owner'+(others.length ? ' and '+others.join(', ') : '')+'. A manager can\'t OK their own time fix, so it isn\'t in your list.'); };
  const urgentQ = a => /^TODAY: /.test(a.q);
  // Dec 27 (a10): a no-PIN stop time names whoever was picked. If that person clocked out with their PIN that day, say so.
  const pinOutLine = a => { const m = /^(?:TODAY: )?TIME FIX: This is (.+?)\. /.exec(a.q || ''), SH = window.SSShifts;
    const at = m && (a.noPin || /I have no PIN/.test(a.q)) && SH && SH.pinOutOn ? SH.pinOutOn(m[1], a.at) : '';
    return at ? h('p',{class:'small pinout'}, h('b',null, m[1].replace(/ \(sample\)$/, '').split(' ')[0]+' clocked out with PIN at '+new Date(at).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'})+'.'), ' Check before you add this time.') : null; };
  function askRow(a){
    const box = h('textarea',{rows:'2',maxlength:'600','aria-label':'Your reply to '+(a.by || 'them'),placeholder:'e.g. Yes, up to 20% off a bent cover. Write it on the receipt.'});
    const form = h('form',{class:'grid askreply',hidden:true,onsubmit:e => { e.preventDefault(); const t = box.value.trim(); if (!t) return box.focus();
      Object.assign(a, {reply:t.slice(0, 600), repliedBy:me(), repliedAt:now(), done:'reply'}, a.off ? {offNo:true} : {}); A.save(); toast('Sent. '+(a.by || 'They').replace(' (sample)','')+' sees your reply under My questions on I need the owner.'); A.route(); }},
      box, h('div',{class:'row'}, h('button',{class:'btn sm',type:'submit'},'Send reply'), h('button',{class:'btn quiet sm',type:'button',onclick:() => { form.hidden = true; }},'Cancel')));
    return h('li',{class:'askrow'+(urgentQ(a) ? ' hot' : '')},
      h('span',{class:'small muted'}, (urgentQ(a) ? '⚠ Needed today · ' : '')+(a.by || 'Someone').replace(' (sample)','')+' · '+A.fmtTime(a.at)), testChip(a),
      h('p',null, '“'+a.q.replace(/^TODAY: /,'')+'”'),
      A.askCust && A.askCust(a.id) ? h('p',{class:'small askcust'}, A.askCust(a.id)) : null, // fixp12 (p21): who it is for (custmem)
      // sec w14: the no-PIN stop time names whoever was picked on the tablet; nothing checked it
      a.noPin || /^(TODAY: )?TIME FIX: This is .+?\. I have no PIN/.test(a.q) ? h('p',{class:'small chip amber nopinpick'},'Name picked on the tablet, not checked by a PIN') : null,
      pinOutLine(a), // Dec 27 (a10)
      /^(?:TODAY: )?TIME FIX:/.test(a.q) && A.viewOn('timesheets') ? h('p',{class:'small'}, h('a',{href:'#/timesheets'},'Fix or add the time on Timesheets ›'), ' Then tap Done here.') : null,
      // Dec 27 (a09): a day off asked in the app: Approve keeps it as a day off on Schedule (shifts.js), Decline says so
      // Anchor 11 (a09): Approve and Decline show the message first, with an optional line (shifts.js offPanel)
      a.off && A.offPanel ? A.offPanel(a) : null,
      // Dec 27 (a09): a manager's FYI needs no answer: Seen, not Reply
      a.fyi ? h('div',{class:'row'}, h('button',{class:'btn sm fyiseen',type:'button',onclick:() => { Object.assign(a, {done:'seen', repliedBy:me(), repliedAt:now()}); A.save(); A.route(); }},'Seen')) :
      h('div',{class:'row'}, a.off ? null : h('button',{class:'btn sm',type:'button',onclick:() => { form.hidden = false; box.focus(); }},'Reply'),
        h('button',{class:'btn ghost sm',type:'button',onclick:() => { a.done = 'closed'; a.repliedBy = me(); a.repliedAt = now(); A.save(); A.route();
          A.undoToast('Marked done.', () => { delete a.done; delete a.repliedBy; delete a.repliedAt; A.save(); A.route(); }, 15000, 'Undo'); }},'Done'),
        A.viewOn('teach') && !a.off ? h('button',{class:'linkbtn small',type:'button',onclick:() => { const it = newItem({t:cut(a.q.replace(/^TODAY: /,'').replace(/\?$/,''), 70), area:'counter'}); a.done = it.id; A.save(); location.hash = '#/capture/'+it.id+'/0'; }},'Write it as a how-to') : null),
      form);
  }
  // fixw35 (anchor 23, a11): an ask taken back today (Undo on Need a decision?) stays in the list struck through, with no
  // Reply or Done, so nobody acts on it
  const backRows = () => { const L = KH().asks.filter(a => a.site === site() && a.back && a.by !== me() && Date.now() - Date.parse(a.back) < 12 * 36e5);
    return L.length ? h('ul',{class:'asklist askbacks'}, L.map(a => h('li',{class:'askrow askback'}, h('span',{class:'small muted'}, (a.by || 'Someone').replace(' (sample)','')+' · '+A.fmtTime(a.at)+' '),
      h('s',null, '“'+a.q.replace(/^TODAY: /,'')+'”'), ' ', h('span',{class:'chip grey'},'Taken back: nothing to do')))) : null; };
  function askedCard(all){
    const l = openAsks(), oks = [A.okRows, A.drawerOKRows, A.teamOKRows].flatMap(f => (f ? f() : [])); if (!l.length && !oks.length && !all) return null;
    l.sort((x, y) => urgentQ(y) - urgentQ(x));
    const shown = all ? l : l.slice(0, 3);
    return h('section',{class:'card askedcard','aria-label':'Asked of you'},
      h('h2',null, '✋ Asked of you ('+(l.length + oks.length)+')'),
      // Wave 6 (council r124 A2): a manager's fix to their own time, for the owner's OK (shifts.js).
      oks.length ? [h('p',{class:'small'}, h('b',null,'A clock time, a drawer or a team change, for you:'),' time counts in pay only after you OK it; a drawer entry or team change stays here until you tap Seen.'), h('ul',{class:'asklist okasks'}, oks)] : null,
      l.length ? h('p',{class:'small muted teach'}, 'Staff questions, time fixes and time-off asks. The owner and managers all see them. Reply and it goes back to them; Done when it\'s handled.') : oks.length ? null : h('p',{class:'small'}, 'Nothing waiting. New questions and time-off asks show here and at the top of Today.'),
      h('ul',{class:'asklist'}, shown.map(askRow)), backRows(), ownFixLine(),
      !all && l.length > shown.length ? h('a',{class:'small',href:'#/asked'}, 'See all '+l.length+' ›') : null);
  }
  // Wave 2 (zv265): with nothing waiting the card was gone, and a manager could not find where staff questions land.
  // Wave 6 (zv302 #2, council r124 B12): the empty line was folded under More on Today, so "nothing waiting" looked the
  // same as "looking in the wrong place". It now always sits near the top of Today, with 0 too.
  const emptyCard = () => h('div',{class:'card soft askedempty'}, h('b',{role:'heading','aria-level':'2'},'✋ Asked of you: 0 waiting'), /* fixp9 (p21): a heading to jump to */ ownFixLine(),
    h('p',{class:'small muted'}, h('span',{class:'teach'},'Staff questions, time fixes and time-off asks show here, for the owner and managers. '), h('a',{href:'#/asked'},'Open Asked of you ›')));
  const setupFirst = () => S().tier === 'owner' && A.quickStartLeft && A.quickStartLeft(); // a brand-new store: setup leads
  const okWaiting = () => [A.okRows, A.drawerOKRows, A.teamOKRows].some(f => f && f().length); // wave 6 roles: owner OKs
  // fixp9 (p19): the owner's "Waiting on you" line (glance.js) already says nothing is waiting; no second empty card
  A.askedCard = () => (!isMgr() ? null : openAsks().length || okWaiting() ? askedCard(false) : setupFirst() || (S().tier === 'owner' && A.inboxLine) ? null : emptyCard());
  function askedView(v){
    v.append(head('Today', 'Asked of you', 'Questions and time-off asks from the team. Reply, Approve, or mark them done.'));
    if (!isMgr()){ v.append(A.needLevel('manager', 'Asked of you')); return; }
    A.add(v, askedCard(true));
    const past = KH().asks.filter(a => a.site === site() && a.done).slice(0, 15);
    if (past.length) v.append(h('section',{class:'card','aria-label':'Answered'}, h('h2',null,'Answered lately'),
      h('ul',{class:'list'}, past.map(a => h('li',null, h('span',{class:'small muted'}, (a.by || '').replace(' (sample)','')+' · '+A.fmtTime(a.at)+' '), h(a.back ? 's' : 'span',null, a.q.replace(/^TODAY: /,'')),
        h('span',{class:'small'}, a.back ? ' · Taken back: nothing to do' : a.done === 'reply' ? ' · '+(a.repliedBy || 'Reply')+': '+a.reply : a.done === 'closed' ? ' · Done' : a.done === 'seen' ? ' · Seen' : a.done === 'dismissed' ? ' · Closed' : ' · Written as a how-to'))))));
  }

  // Owner's Today: one training question (staff questions are on Asked of you, above).
  A.ownerHooks.push(v => { if (!isMgr() || !A.viewOn('teach')) return; const x = nextUp(); if (!x || x.kind === 'ask') return;
    const k = 'shop-steady-teach-'+A.isoDay(new Date()); if (x.kind !== 'ask' && localStorage.getItem(k)) return;
    v.append(h('div',{class:'card'}, h('h2',null, x.kind === 'ask' ? '🙋 Your team asked something' : '🏪 One question for your training'),
      h('p',{class:'small'}, x.kind === 'ask' ? '“'+x.a.q+'”' : x.kind === 'why' ? 'Why do you "'+x.x.t+'" the way you do?' : x.s[3]),
      h('div',{class:'row'}, h('a',{class:'btn sm',href:'#/teach'}, x.kind === 'ask' ? 'Answer it' : 'Answer (1 minute)'),
        x.kind !== 'ask' ? h('button',{class:'btn quiet sm',type:'button',onclick:() => { localStorage.setItem(k, '1'); A.route(); }},'Not today') : null))); });
  A.badges.knowhow = () => { const r = ready(); if (!r.length) return null; const d = A.knowDone(me()); return d.passed < d.total ? {t:(d.total - d.passed)+' to learn'} : null; };

  // Demo: a few samples so the screens aren't empty.
  function seed(k){ const s0 = (S().site) || 'main', mk = o => k.items.push(Object.assign({id:'k'+uid(), site:s0, where:{zone:'', text:''}, photo:'', check:'', whatif:'', for:'staff', status:'ready', by:'Owner (sample)', at:now()}, o));
    mk({task:'unlock', area:'open', when:'open', t:'Unlock and get the store ready', steps:['Come in the back door (key on the red ring)', 'Turn on all four switches on the panel by the back room door', 'Walk the floor and pick up anything left out', 'Turn the sign to Open last'], why:'Turning the sign last means nobody walks into a dark store while you\'re still in the back, and you start the day calm instead of rushed.', where:{zone:'back', text:'switch panel by the back room door'}, check:'All the lights are on and the sign says Open.'});
    mk({task:'pickup', area:'orders', when:'during', t:'Customer pickups', steps:['Find their name in Customer pickup', 'Get the book from the hold shelf (by last name)', 'Ring it up on the register', 'Tap Picked up'], why:'Tapping Picked up means nobody calls them tomorrow asking if they still want it.', where:{zone:'hold', text:'behind the counter, by last name'}, check:'Their name is gone from the pickup list.'});
    mk({task:'cleaning', area:'floor', when:'close', t:'Cleaning', steps:['Supplies are under the back room sink', 'Vacuum on Tuesdays and Fridays at close', 'Check the bathroom every shift'], why:'A clean floor is the first thing people notice, and it\'s a lot easier a little at a time.', where:{zone:'back', text:'under the sink'}, whatif:'Out of a supply: add it to We\'re out of… so it gets ordered.'});
    mk({task:null, area:'close', when:'close', t:'Count out the drawer', steps:['Count the drawer on the Cash drawer screen', 'Leave $150 for tomorrow', 'Put the rest in the deposit bag'], why:'The next opener starts with the right change, and the count is on record with your name.', status:'draft'});
  }

  const help = {knowhow:'This store\'s own way of doing things. Ask a question at the top, or tap one to learn it: read it, pass the quick check, do it with help, then a manager signs you off.',
    teach:'Answer one question at a time, by typing or talking. Each answer becomes a lesson for your team. Start with the day-one jobs.',
    asked:'Every question the team sent with I need the owner. Reply and they see your words under My questions; Done closes it.',
    capture:'One question per screen. Only the steps are needed; skip anything else and come back later.',
    dump:'Paste or say today\'s work, one thing per line. Each becomes a draft, and the app asks why later.',
    know:'Read it, pass the quick check, do it once with help, then a manager signs you off.'};
  A.afterAll(() => { if (A.addScreenTips) A.addScreenTips(help); });

  // fixp12 (p27): the store's own lessons show on the screen of their job ("Ringing up snacks, candles and gift cards" on
  // Ring up a sale), called from counter.js A.learnThis. A lesson with no starter job, in At the counter, whose title is
  // about the register, goes on Ring up a sale. New ones (not passed yet by this person) say "New".
  const TASK_AT = {ringup:['ringup', 'sell'], returns:['refund'], checkin:['checkin'], outof:['out'], drawerin:['till'], specialorder:['cwant']};
  A.knowOn = id => {
    const n = me(), t = RANK[tierOf(n)] || 1,
      L = all().filter(x => x.site === site() && x.status === 'ready' && (x.steps || []).length && t >= (RANK[x.for || 'staff'] || 1)
        && ((x.task && (TASK_AT[x.task] || [x.task]).includes(id)) || (!x.task && x.area === 'counter' && ['ringup', 'sell'].includes(id) && /\b(ring|sale|register|tax|snacks?|candy|gift cards?|pay)/i.test(x.t))));
    if (!L.length) return null;
    return h('p',{class:'small knowon'}, '📘 How we do it here: ', ...L.slice(0, 3).map((x, i) => [i ? ' · ' : '', h('a',{href:'#/know/'+x.id}, x.t), lvl(n, x.id) < 2 ? h('span',{class:'chip amber'},'New') : null]).flat());
  };
  A.register({id:'knowhow', name:'Teach your store', what:'The owner\'s know-how, captured one question at a time (type, talk or a quick list of the day\'s work), becomes lessons with a quick check, hands-on sign-offs, a "where" in the store, and answers June gives the team.', tiers:['staff','lead','manager','owner'],
    views:{knowhow:{t:'How we do it here', ic:'🏪', render:list, area:'people', group:'Training and files'}, know:{t:'How we do it here', ic:'🏪', render:lesson, hidden:true},
      asked:{t:'Asked of you', ic:'✋', render:askedView, hidden:true, min:'manager', area:'home'},
      teach:{t:'Teach your store', ic:'🧑‍🏫', render:teach, min:'manager', area:'people', group:'Training and files'},
      capture:{t:'Teach your store', ic:'🧑‍🏫', render:capture, hidden:true, min:'manager'}, dump:{t:'Today\'s work, as a list', ic:'📝', render:dump, hidden:true, min:'manager'}}});
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('knowhow')) t.modules.push('knowhow'); });
  window.SSKnow = {newItem, toSteps, talkSplit, importDrafts, matchStarter, quiz, search, nextUp, places, placeName};
})();
