// Customer memory (#/whois, #/regular/<id>): one place to remember every customer, found from any scrap you recall.
// For anyone who has a hard time remembering customers, or keeps them in a spreadsheet that has to be searched by hand.
// The card pulls together what the app already knows and adds what only you know:
//   - special orders and finder orders (from Customers, 'people' area) with the pickup message, and quick notes (jot.js)
//   - notify-me requests ("tell me when Black Butler is back"), matched against the shelf and incoming boxes
//   - what they like, and what they bought (Shopify POS, when the sale had the customer attached)
//   - your notes, typed or spoken, and a few traits (talks a lot, brings friends, gives back)
// Import: paste or upload the old Google Sheet (File > Download > CSV) or Shopify's customer export. Columns are guessed,
// nothing is lost (unknown columns become notes), and people already in the app are merged, not doubled.
// PRIVACY: only a store manager or the owner sees this. The memory lives in the private 'custmem'
// area, which staff phones never receive (supabase/secure.sql). No health or other sensitive details: notes that look
// like them are refused, and imported cells that look like them are left out. Names and contact details stay in the
// shared Customers list, because the front desk needs them to hand over special orders.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, isoDay, uid} = A;
  const S = () => A.state();
  const MGR = ['manager','owner'];
  const isMgr = () => MGR.includes(S().tier);
  const site = () => S().site;
  const today = () => isoDay(new Date());

  // ---------- data ----------
  function M(){ const s = S(); s.custmem = s.custmem || {}; const m = s.custmem[site()] = s.custmem[site()] || {}; m.cards = m.cards || {}; m.imports = m.imports || [];
    if (A.demo && !m.seeded){ m.seeded = true; seed(m); } return m; }
  function seed(m){ // the sample store only: something to look at on the first visit
    const list = custs(), a = list.find(c => /Maya Thao/.test(c.n)), b = list.find(c => /Dale Kowalski/.test(c.n)); if (!a) return;
    m.cards[a.id] = {aka:['Manga kid (sample)'], likes:[{id:uid(), t:'Spy x Family'}], traits:['talker','friends'], tags:['Manga club (sample)'], pref:'text', owes:[],
      notes:[{id:uid(), at:new Date().toISOString(), by:'Sample', t:'Reading the Spy x Family series, wants the next volume the day it lands (sample)'}],
      watch:[{id:uid(), t:'Spy x Family', at:today(), status:'waiting', by:'Sample'}]};
    if (b) m.cards[b.id] = {aka:[], likes:[{id:uid(), t:'Wisconsin history'}], traits:['gives'], tags:[], pref:'call', notes:[], watch:[],
      owes:[{id:uid(), t:'Northwoods Logging Days, $20 (sample)', at:today(), status:'open', by:'Sample'}]};
  }
  const peek = id => (A.demo ? M().cards : (((S().custmem || {})[site()] || {}).cards || {}))[id] || {};
  // On the shared counter tablet, payment notes never show: customers stand right there (Christian, Dec 6).
  const counter = () => !!(A.clockShared && A.clockShared());
  function card(id){ const c = M().cards[id] = M().cards[id] || {}; ['aka','likes','traits','notes','watch','tags','owes'].forEach(k => c[k] = c[k] || []); return c; }
  function custs(){ if (A.peopleData) { const P = A.peopleData(); return P.customers[site()] = P.customers[site()] || []; }
    const s = S(); s.people = s.people || {vendors:{}, customers:{}}; s.people.customers = s.people.customers || {}; return s.people.customers[site()] = s.people.customers[site()] || []; }
  const byId = id => custs().find(c => c.id === id);
  const first = n => String(n||'').trim().split(/\s+/)[0] || 'there';

  // Things the owner might notice about a regular. From the owner's own rule (the "talkers" lesson): be a good neighbor,
  // and spend the most time on the people who give back. Traits are about how they shop, never about who they are.
  const TRAITS = {
    talker:  {t:'Talks a lot', tip:'Be warm, keep it moving when the line builds. Point them to an event where they can talk books.'},
    friends: {t:'Brings friends', tip:'Thank them by name. They bring the store new regulars.'},
    gives:   {t:'Gives back', tip:'Buys, refers, comes to events. Worth your extra time.'},
    orders:  {t:'Orders a lot', tip:'Ask about deposits up front, and tell them the day it comes in.'},
    collector:{t:'Collector', tip:'Wants the exact edition. Finder orders: cost plus your finder fee.'},
    browser: {t:'Just browsing', tip:'Say hi, then let them be.'}
  };

  // How they like to hear from you (from the old sheet: "Text", "Call don't text", "Messenger", "Mail").
  const PREF = {text:'Text them', call:'Call (don\'t text)', voicemail:'Call, leave a voicemail', messenger:'Facebook Messenger', email:'Email', mail:'Mail', person:'Tell them in person'};
  const prefOf = t => { t = String(t||'').toLowerCase(); return /don'?t text|call/.test(t) && !/text is (ok|fine)/.test(t) ? (/voicemail/.test(t) ? 'voicemail' : 'call') : /text/.test(t) ? 'text' : /messenger|facebook/.test(t) ? 'messenger' : /e-?mail/.test(t) ? 'email' : /\bmail\b/.test(t) ? 'mail' : /person/.test(t) ? 'person' : ''; };

  // "Not paid" lines: open, check (brought in from an old sheet that holds years of records: still owed, or let it go?),
  // paid, or off (written off).
  const DONE = ['paid','off'];

  // ---------- no sensitive notes ----------
  // Health, sexuality, immigration, arrests, money troubles and ID numbers don't belong in a store's customer notes.
  const SENSITIVE = /\b(diagnos\w*|cancer|chemo\w*|diabet\w*|pregnan\w*|miscarr\w*|medicat\w*|meds|prescription\w*|therap(y|ist)|counsel(l)?ing|depress(ed|ion)|anxiety|bipolar|adhd|autis\w*|dementia|alzheimer\w*|disabilit\w*|disabled|illness|surgery|hospital\w*|rehab|addict\w*|alcoholic|sober|hiv|std|sexual\w*|gay|lesbian|bisexual|transgender|immigra\w*|undocumented|illegal alien|deport\w*|arrest\w*|felon\w*|criminal record|probation|parole|ssn|social security|bankrupt\w*|foreclos\w*|divorc\w*|abortion|died|passed away|death|funeral|widow\w*|grie(f|ving)|abuse[ds]?|abusive|narc\w*ssis\w*|handicap\w*)\b/i;
  const CARDNUM = /\b(?!97[89])\d(?:[ -]?\d){12,15}\b/; // a card number (ISBNs start 978/979 and are left alone)
  const sensitive = t => SENSITIVE.test(String(t||'')) || CARDNUM.test(String(t||''));
  const SENS_MSG = 'That looks like health, personal or ID details. Keep those out of customer notes: write what helps you serve them at the counter (what they read, how they like to be told).';

  // ---------- search ----------
  const norm = t => String(t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9@ ]/g,' ').replace(/\s+/g,' ').trim();
  const digits = t => String(t||'').replace(/\D/g,'');
  const STOP = new Set(['the','a','an','of','and','or','who','guy','girl','lady','man','woman','that','likes','like','with','wants','want','for','to','in','on','is','vol','volume']);
  function near(a, b){ // a = what was typed, b = a word on the card: equal, typed a start of it, or one or two letters off
    if (a === b) return 3; if (a.length >= 3 && b.startsWith(a)) return 2;
    if (a.length < 4 || Math.abs(a.length - b.length) > 2) return 0;
    const max = a.length >= 7 ? 2 : 1, d = []; for (let i = 0; i <= a.length; i++){ d[i] = [i]; } for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
    return d[a.length][b.length] <= max ? 1 : 0;
  }
  const W = {name:10, aka:9, contact:8, notify:6, order:6, owes:6, likes:5, wants:5, tag:5, bought:4, trait:4, note:3};
  const LABEL = {owes:'Not paid', tag:'Group', name:'Name', aka:'Also called', contact:'Contact', notify:'Notify me', order:'Special order', likes:'Likes', wants:'Asked for', bought:'Bought', trait:'Trait', note:'Note'};
  function fields(c){
    const k = peek(c.id), wants = ((S().wants || {}).list || []).filter(x => x.site === site() && (x.cust === c.id || (x.name && norm(x.name) === norm(c.n))));
    const out = [['name', c.n], ...(k.aka||[]).map(a => ['aka', a]), ['contact', [c.email, c.phone].filter(Boolean).join(' ')],
      ...String(c.likes||'').split(/[,;]/).map(x => ['likes', x.trim()]), ...(k.likes||[]).map(x => ['likes', x.t]),
      ...(k.traits||[]).map(t => ['trait', (TRAITS[t] || {}).t || t]), ...(k.notes||[]).map(x => ['note', x.t]), c.notes ? ['note', c.notes] : null,
      ...(k.watch||[]).filter(x => x.status !== 'done').map(x => ['notify', x.t]), ...(c.orders||[]).map(o => ['order', o.item]),
      ...wants.map(x => ['wants', x.title || x.text]), ...(k.bought||[]).map(x => ['bought', x.t]), ...(k.tags||[]).map(t => ['tag', t]), ...((k.prof||{}).collects||[]).map(x => ['likes', x.s]), ...((k.prof||{}).gifts||[]).map(x => ['note', 'buys for '+x.who]), ...(counter() ? [] : (k.owes||[]).filter(x => !DONE.includes(x.status)).map(x => ['owes', x.t]))];
    return out.filter(f => f && f[1]).map(([f, t]) => ({f, t:String(t), w:norm(t).split(' ').filter(Boolean)}));
  }
  function search(q){
    const raw = norm(q), qd = digits(q), terms = raw.split(' ').filter(w => w && !STOP.has(w));
    if (!terms.length && qd.length < 4) return [];
    const res = [];
    custs().forEach(c => {
      const fs = fields(c); let score = 0; const why = []; let all = true;
      if (qd.length >= 4 && digits(c.phone).includes(qd)){ score += 20; why.push({f:'contact', t:c.phone}); }
      else terms.forEach(t => {
        let best = 0, hit = null;
        fs.forEach(x => { const n = Math.max(0, ...x.w.map(w => near(t, w))); const s = n ? n * W[x.f] : 0; if (s > best){ best = s; hit = x; } });
        if (!best) { all = false; return; }
        score += best; if (hit && !why.some(y => y.f === hit.f && y.t === hit.t)) why.push(hit);
      });
      if (all && score) res.push({c, score, why});
    });
    // a phrase typed in full ("black butler") counts more on the line that has it all
    res.forEach(r => { if (terms.length > 1 && r.why.some(x => norm(x.t).includes(terms.join(' ')))) r.score += 10; });
    return res.sort((a, b) => b.score - a.score || a.c.n.localeCompare(b.c.n)).slice(0, 12);
  }

  // ---------- what to remember, in one line ----------
  const OPEN = ['To order','Ordered'], HOLD = ['Arrived','Customer told'];
  function summary(c){
    const k = peek(c.id), bits = [];
    const likes = String(c.likes||'').split(/[,;]/).map(x => x.trim()).filter(Boolean).concat((k.likes||[]).map(x => x.t));
    if (likes.length) bits.push('Likes '+likes.slice(0, 3).join(', '));
    const held = (c.orders||[]).filter(o => HOLD.includes(o.status)).length, open = (c.orders||[]).filter(o => OPEN.includes(o.status)).length;
    if (held) bits.push(held+' waiting for pickup'); if (open) bits.push(open+' on order');
    const w = (k.watch||[]).filter(x => x.status === 'waiting').length; if (w) bits.push(w+' notify-me');
    const ow = (k.owes||[]).filter(x => x.status === 'open').length, ck = (k.owes||[]).filter(x => x.status === 'check').length;
    if (!counter()){ if (ow) bits.push('not paid: '+ow); if (ck) bits.push('old unpaid to check: '+ck); }
    if (k.pref) bits.push(PREF[k.pref] || k.pref);
    (k.traits||[]).slice(0, 2).forEach(t => bits.push(((TRAITS[t]||{}).t || t).toLowerCase()));
    return bits.join(' · ');
  }

  // ---------- notify me: is it here? ----------
  const words = t => norm(t).split(' ').filter(w => w && !STOP.has(w) && !/^\d+$/.test(w));
  const covers = (want, title) => { const ww = words(want), tw = ' '+norm(title)+' '; return ww.length > 0 && ww.every(w => tw.includes(' '+w+' ')); };
  function watchMatch(title){ // a title that just came in, or is on the shelf: who asked to hear about it?
    const out = []; custs().forEach(c => (peek(c.id).watch||[]).forEach(w => { if (w.status === 'waiting' && covers(w.t, title)) out.push({c, w}); })); return out; }
  function shelfHits(){
    const inv = ((S().inv || {})[site()]) || [], out = [];
    custs().forEach(c => (peek(c.id).watch||[]).forEach(w => { if (w.status !== 'waiting') return; const it = inv.find(x => (+x.have||0) > 0 && covers(w.t, x.t)); if (it) out.push({c, w, it}); }));
    return out;
  }
  function tellText(c, what, many){ return (A.storeWay ? A.storeWay.greet(c.n) : 'Hi '+first(c.n))+', it\'s '+A.site().name+'. '+what+(many ? ' are in! We\'re holding them' : ' is in! We\'re holding it')+' at the counter for you.'; }
  function tellRow(c, w, what, onTold, many){
    const t = tellText(c, what, many), sms = c.phone && c.updates !== false ? 'sms:'+c.phone.replace(/[^\d+]/g,'')+'?&body='+encodeURIComponent(t) : null,
      mail = c.email && c.updates !== false ? 'mailto:'+encodeURIComponent(c.email)+'?subject='+encodeURIComponent('It\'s in')+'&body='+encodeURIComponent(t) : null;
    const told = () => { if (onTold) onTold(); else { w.status = 'told'; w.told = today(); w.toldBy = A.me(); logStep(w, 'told'); const hd = w.t && holdFor(c, w); if (hd) holdTold(hd.x, hd.v); } A.save(); toast('Told '+first(c.n)); A.route(); };
    return h('div',{class:'row'},
      sms ? h('a',{class:'btn sm',href:sms,onclick:told},'Text '+first(c.n)) : null, mail ? h('a',{class:'btn ghost sm',href:mail,onclick:told},'Email') : null,
      h('button',{class:'btn ghost sm',type:'button',onclick:e => A.copy ? A.copy(t, e.target) : null},'Copy message'),
      h('button',{class:'btn quiet sm',type:'button',onclick:told}, sms || mail ? 'Told them' : 'Told them in person'));
  }

  // fixp11 (p26): a watch item keeps a dated record: It's in, Told them, Picked up, No longer needed (who and when)
  const STEP = {in:'In', told:'Told', picked:'Picked up', done:'No longer needed'};
  function logStep(w, s){ (w.log = w.log || []).push({s, at:today(), by:A.me()}); }
  function watchStep(w, s){ w.status = s; if (s === 'in') w.inAt = today(); if (s === 'picked') w.pickedAt = today(); if (s === 'done') w.doneAt = today(); logStep(w, s); }

  // ---------- series holds (standing orders), fixp11 (p26) ----------
  // "Hold every new volume" for a regular who collects a series. Who and their phone stay in this private area; the
  // shared Keep in stock row gets only a count and the volume numbers waiting (r.held), so the front desk can say
  // "2 are held for customers" at check-in and Series on the shelf can say "Held for 2 regulars", with no names.
  // A hold: {id, cust, series, has (the last volume they have), keepId, at, by, listed:{vol: day}, told:{vol: day}, log}
  const KS = () => window.SSKeep;
  function holds(){ const m = M(); m.holds = m.holds || []; return m.holds; }
  const holdsOf = id => holds().filter(x => x.cust === id && !x.off);
  const hasOf = t => { const ns = String(t == null ? '' : t).match(/\d{1,3}/g); return ns ? Math.max(...ns.map(Number)) : 0; };
  function keepRow(series, make){
    const s = S(); s.keep = s.keep || [];
    const mine = s.keep.filter(x => x.site === site()), K = KS();
    let r = mine.find(x => norm(x.series) === norm(series)) || (K ? mine.find(x => K.seriesMatch(x.series, series) && K.seriesMatch(series, x.series)) : null);
    if (!r && make){ r = {id:uid(), site:site(), series:clean(series), v1:0, other:0, tier:'Carry', why:'series hold for a regular', through:'', reviewed:today(), by:A.me(), holdOnly:true}; s.keep.push(r); }
    return r || null;
  }
  function mirror(){
    (S().keep || []).filter(r => r.site === site()).forEach(r => {
      const L = holds().filter(x => !x.off && x.keepId === r.id);
      if (!L.length){ delete r.held; return; }
      const v = {}; L.forEach(x => { const n = String((+x.has || 0) + 1); v[n] = (v[n] || 0) + 1; });
      r.held = {n:L.length, v};
    });
  }
  function holdAdd(custId, series, has){
    series = clean(series); if (!series || !byId(custId)) return null;
    const r = keepRow(series, true), same = holdsOf(custId).find(x => x.keepId === r.id);
    if (same) return same;
    const x = {id:uid(), cust:custId, series:r.series, has:Math.max(0, +has || 0), keepId:r.id, at:today(), by:A.me(), listed:{}, told:{}, log:[{s:'on', at:today(), by:A.me()}]};
    holds().push(x); mirror(); A.save(); return x;
  }
  function holdStop(x){ x.off = today(); (x.log = x.log || []).push({s:'off', at:today(), by:A.me()}); mirror(); A.save(); }
  // "has" moves up when they are told a volume is in; the profile's "Collects (has 1-12)" follows when it is a plain number or range
  // fixp12 (p26): It's in / Picked up on a watch item moves the hold on too (s: 'in' | 'picked'), without a Told date
  function holdTold(x, v, s){
    if (!s || s === 'told'){ x.told = x.told || {}; x.told[v] = today(); }
    x.has = Math.max(+x.has || 0, v); (x.log = x.log || []).push({s:s || 'told', v, at:today(), by:A.me()});
    const p = (peek(x.cust).prof || {}), e = (p.collects || []).find(y => norm(y.s) === norm(x.series) || (KS() && KS().seriesMatch(y.s, x.series)));
    if (e){ const m = /^\s*(\d{1,3})\s*(?:-\s*\d{1,3})?\s*$/.exec(e.have || ''); if (!e.have) e.have = String(x.has); else if (m) e.have = (/-/.test(e.have) ? m[1]+'-' : '')+x.has; }
    mirror();
  }
  // the volume each hold is waiting for, when it is known to be out or coming (the keep row's "next volume", or the shelf)
  function holdsDue(keepId, top){
    const r = (S().keep || []).find(y => y.id === keepId), nx = r && r.next && r.next.vol !== '' && r.next.vol != null ? +r.next.vol : -1, hi = Math.max(nx, +top || 0);
    return holds().filter(x => !x.off && x.keepId === keepId).map(x => ({x, v:(+x.has || 0) + 1})).filter(o => o.v <= hi && !(o.x.listed || {})[o.v]);
  }
  // Check-in: which of these titles (and ISBNs) are for a customer? Series + volume number, or the whole title.
  const isbnIn = t => (String(t || '').replace(/[\s-]/g, '').match(/97[89]\d{10}/) || [])[0] || '';
  function watchHit(want, title, code){
    const K = KS(), ib = isbnIn(want); if (ib && digits(code) === ib) return true;
    if (!title) return false;
    const wv = K ? K.volOf(want) : null;
    if (wv != null && K) return K.volOf(title) === wv && K.seriesMatch(want, title) > 0;
    return norm(want) === norm(title) || covers(want, title);
  }
  // fixp12 (p26): a line with only an ISBN takes its title from the running order list (read only), so a hold still matches
  const titleOf = l => { if (l.t) return String(l.t); const d = digits(l.code), LO = window.SSListOrder;
    const q = d.length >= 10 && LO && LO.ui ? LO.ui.Q().find(y => digits(y.isbn) === d && y.title) : null; return q ? q.title : ''; };
  // the hold a watch item's title belongs to (series + a volume past what they have)
  function holdFor(c, w){ const K = KS(), v = K ? K.volOf(w.t) : null; if (v == null) return null;
    const x = holdsOf(c.id).find(y => v > (+y.has || 0) && K.seriesMatch(y.series, w.t)); return x ? {x, v} : null; }
  function arrivals(lines){
    const K = KS(), out = [], seen = new Set(), push = o => { const k = o.kind+'|'+o.x.id+'|'+o.v; if (!seen.has(k)){ seen.add(k); out.push(o); } };
    (lines || []).filter(l => (l.got || 0) > Math.min(l.bad || 0, l.got || 0)).forEach(l => {
      const t = titleOf(l), v = K && t ? K.volOf(t) : null;
      if (v != null) holds().forEach(x => { if (x.off || v <= (+x.has || 0) || (x.told || {})[v] || !K.seriesMatch(x.series, t)) return; const c = byId(x.cust); if (c) push({c, kind:'hold', x, v, t}); });
      custs().forEach(c => (peek(c.id).watch || []).forEach(w => { if ((w.status === 'waiting' || w.status === 'in') && watchHit(w.t, t, l.code)) push({c, kind:'watch', x:w, v, t:t || w.t}); }));
    });
    return out;
  }
  // any level: a count from the shared keep rows only (no names)
  function heldIn(lines){
    const K = KS(); if (!K) return 0; const rows = (S().keep || []).filter(r => r.site === site() && r.held && r.held.v);
    let n = 0; (lines || []).forEach(l => { const t = titleOf(l), v = t ? K.volOf(t) : null; if (v == null) return;
      const r = rows.find(y => K.seriesMatch(y.series, t)); if (!r) return;
      const w = Object.entries(r.held.v).filter(([nv]) => +nv <= v).reduce((a, [, c]) => a + c, 0), good = (l.got || 0) - Math.min(l.bad || 0, l.got || 0);
      n += Math.min(w, good); });
    return n;
  }
  // the told step for a match (a hold moves up, a watch item records it)
  const toldFor = m => () => { if (m.kind === 'hold') holdTold(m.x, m.v); else { m.x.status = 'told'; m.x.told = today(); m.x.toldBy = A.me(); logStep(m.x, 'told'); } };
  function arrivalCard(lines){
    if (!isMgr()) return null;
    const L = arrivals(lines); if (!L.length) return null;
    const who = [...new Set(L.map(m => m.c.id))], nm = who.length === 1 ? L[0].c.n : who.length+' customers';
    return h('div',{class:'card soft custarrive',role:'status'}, h('h2',null, L.length+(L.length === 1 ? ' of these is' : ' of these are')+' for '+nm+': put '+(L.length === 1 ? 'it' : 'them')+' on the hold shelf and text them'),
      // one text per customer, naming every book of theirs in this box
      h('div',{class:'list'}, who.map(id => { const M = L.filter(m => m.c.id === id), c = M[0].c;
        return h('div',{class:'item'}, h('b',null, c.n), M.map(m => h('span',{class:'small',style:'display:block'}, m.t+(m.kind === 'hold' ? ' (series hold)' : ' (asked to hear)'))),
          tellRow(c, M[0].x, M.map(m => m.t).join(' and '), () => M.forEach(m => toldFor(m)()), M.length > 1), h('a',{class:'linkbtn small',href:'#/regular/'+encodeURIComponent(c.id)},'Their card ›')); })),
      h('p',{class:'small muted'},'You send it from the store\'s phone. Told them marks it, with the date.'));
  }
  // Done checking in (a manager or the owner): watch items that came in are marked In
  function arrivedIn(lines, from){ if (!isMgr()) return 0; const L = arrivals(lines);
    L.forEach(m => { if (m.kind === 'watch' && m.x.status === 'waiting'){ watchStep(m.x, 'in'); if (from) m.x.log[m.x.log.length - 1].from = from; } });
    if (L.length) A.save(); return L.length; }

  // ---------- reading profile + keeping in touch (Christian, Dec 24 2026: "we should do it to a degree") ----------
  // A light profile, only after the customer says OK: what they collect and already own, formats, what's not for them,
  // and who they buy for, so the next order is easy and nobody sells them a volume they have. Fields only, never a recording,
  // never the blocked topics above. They can hear back what we keep, or have it forgotten, any time.
  // Staying in touch is separate: news and offers need their own yes (k.mail), and the app only drafts messages that a
  // person sends from the store's phone or email. Nothing is ever sent on its own.
  function prof(k){ const p = k.prof = k.prof || {}; ['collects','fmt','no','gifts'].forEach(x => p[x] = p[x] || []); return p; }
  const profOk = id => !!(peek(id).prof || {}).ok;
  const clean = t => String(t == null ? '' : t).trim().slice(0, 120);
  // For other screens (a counter order, talk-to-order): add what was learned. Returns {ok} or {ok:false, why}.
  function profileAdd(id, add){
    add = add || {}; const k = card(id), p = prof(k);
    if (!p.ok) return {ok:false, why:'no-ok'};
    const all = [...(add.collects||[]).map(x => (x.s||'')+' '+(x.have||'')), ...(add.likes||[]), ...(add.fmt||[]), ...(add.no||[]), ...(add.gifts||[]).map(g => (g.who||'')+' '+(g.has||''))];
    if (all.some(sensitive)) return {ok:false, why:'sensitive'};
    const same = (a, b) => norm(a) === norm(b);
    (add.collects||[]).forEach(x => { const sr = clean(x.s); if (!sr) return; const e = p.collects.find(y => same(y.s, sr)); if (e){ if (clean(x.have)) e.have = clean(x.have); } else p.collects.push({id:uid(), s:sr, have:clean(x.have)}); });
    (add.likes||[]).forEach(t => { t = clean(t); if (t && !k.likes.some(y => same(y.t, t))) k.likes.push({id:uid(), t}); });
    ['fmt','no'].forEach(f => (add[f]||[]).forEach(t => { t = clean(t); if (t && !p[f].some(y => same(y, t))) p[f].push(t); }));
    (add.gifts||[]).forEach(g => { const who = clean(g.who); if (!who) return; const e = p.gifts.find(y => same(y.who, who)); if (e){ if (clean(g.has)) e.has = clean(g.has); } else p.gifts.push({id:uid(), who, has:clean(g.has)}); });
    p.upd = today(); A.save(); return {ok:true};
  }
  // "What do you remember about me?" in plain words, to text or read to them.
  function profText(c){
    const k = peek(c.id), p = k.prof || {}, L = [];
    const likes = String(c.likes||'').split(/[,;]/).map(x => x.trim()).filter(Boolean).concat((k.likes||[]).map(x => x.t));
    if ((p.collects||[]).length) L.push('You collect: '+p.collects.map(x => x.s+(x.have ? ' (you have '+x.have+')' : '')).join('; '));
    if (likes.length) L.push('You like: '+likes.join(', '));
    if ((p.fmt||[]).length) L.push('You prefer: '+p.fmt.join(', '));
    if ((p.no||[]).length) L.push('Not for you: '+p.no.join(', '));
    if ((p.gifts||[]).length) L.push('You buy for: '+p.gifts.map(g => g.who+(g.has ? ' (has '+g.has+')' : '')).join('; '));
    const ord = (c.orders||[]).slice(0, 5).map(o => o.item+(o.at ? ' ('+A.fmtDate(o.at)+')' : ''));
    if (ord.length) L.push('Your orders: '+ord.join('; '));
    if ((k.watch||[]).some(w => w.status === 'waiting')) L.push('We\'ll tell you when these come in: '+k.watch.filter(w => w.status === 'waiting').map(w => w.t).join('; '));
    L.push(k.mail && k.mail.ok ? 'You said yes to news and offers by '+(k.mail.how === 'text' ? 'text' : 'email')+'. Reply STOP any time.' : 'We only message you about your own orders.');
    return 'Hi '+first(c.n)+', here\'s what '+A.site().name+' remembers so we can order ahead for you:\n'+L.join('\n')+'\nTell us anything to change or forget, and it\'s gone.';
  }
  // Forget them: everything this memory keeps, except a bill they still owe and the link to their Shopify record.
  // Their name, phone and open orders stay in Customers, because the store still has to hand those orders over.
  function forget(c){
    const m = M(), k = m.cards[c.id] || {}, keep = {};
    if ((k.owes||[]).some(x => !DONE.includes(x.status))) keep.owes = k.owes.filter(x => !DONE.includes(x.status));
    if (k.shopId) keep.shopId = k.shopId;
    keep.forgot = today();
    m.cards[c.id] = keep; c.likes = ''; c.notes = '';
    // security read v461: the series they collect is a memory too; its holds go, and the count on Keep in stock follows
    if (holds().some(x => x.cust === c.id)){ m.holds = m.holds.filter(x => x.cust !== c.id); mirror(); }
    A.save();
  }
  // Time to check in: they said yes to news, their last order finished 30+ days ago, and nothing of theirs is open.
  // A list to call or text by hand, never an automatic send.
  function checkins(days){
    days = days || 30; const now = Date.now();
    return custs().filter(c => { const k = peek(c.id); if (!(k.mail && k.mail.ok) || c.updates === false) return false;
      const os = c.orders || []; if (!os.length || os.some(o => OPEN.concat(HOLD).includes(o.status))) return false;
      const last = os.map(o => o.at).filter(Boolean).sort().pop(); if (!last) return false;
      const seen = k.mail.last || ''; if (seen && seen >= last && (now - new Date(seen+'T12:00:00')) / 864e5 < days) return false;
      return (now - new Date(last+'T12:00:00')) / 864e5 >= days; });
  }
  const checkText = c => { const k = peek(c.id), p = k.prof || {}, s = (p.collects||[])[0];
    return 'Hi '+first(c.n)+', it\'s '+A.site().name+'. '+(s ? 'Want us to order the next '+s.s+' for you?' : 'Anything you\'d like us to order in for you?')+' Reply STOP and we won\'t send these.'; };
  // The mailing list: only people who said yes, as CSV for whatever newsletter tool the store uses.
  function mailList(){ return custs().filter(c => { const k = peek(c.id); return k.mail && k.mail.ok; }).map(c => { const k = peek(c.id);
    return [c.n, c.email || '', c.phone || '', k.mail.how || 'email', k.mail.ok].map(x => /^\+?[\d ().-]+$/.test(x) ? x : A.csvCell(x)).join(','); }); } // csvCell: nothing typed in a name can run as a formula; a phone number stays as it is
  function profileCard(c, k){
    const p = prof(k), box = h('div',{class:'card'}, h('h2',null,'Reading profile'));
    if (!p.ok){
      box.append(h('p',{class:'small'}, 'Ask first: "Want me to remember what you collect and what you already have, so I can order ahead for you?"'),
        h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:()=>{ p.ok = today(); p.okBy = A.me(); A.save(); toast('Saved: they said OK'); A.route(); }}, 'They said yes'),
          h('span',{class:'small muted'}, 'Until they do, only their orders and contact are kept.')));
      return box;
    }
    const add = (f, t, extra) => { const r = profileAdd(c.id, {[f]: [extra ? Object.assign({}, extra) : t]}); if (!r.ok){ toast(r.why === 'sensitive' ? SENS_MSG : 'Not saved'); return false; }
      A.route(); toast('Added to '+({collects:'Collects', fmt:'Prefers', no:'Not for them', gifts:'Buys for'})[f]+': '+clean(extra ? extra.s || extra.who : t)); return true; }; // fixp12 (p26)
    const row = (label, list, show, del, input) => h('div',null, h('p',{class:'small'}, h('b',null,label+': '), list.length ? list.map(x => h('span',{class:'chip'}, show(x), ' ', h('button',{class:'linkbtn small',type:'button','aria-label':'Remove '+show(x),onclick:()=>{ del(x); A.save(); A.route(); }},'×'))) : h('span',{class:'muted'},'nothing yet')), input);
    const sIn = h('input',{type:'text',maxlength:'80','aria-label':'Series they collect',placeholder:'Series, e.g. JoJo Phantom Blood'}), hIn = h('input',{type:'text',maxlength:'40','aria-label':'Volumes they have',placeholder:'They have, e.g. 1-3, 5'});
    const fIn = h('input',{type:'text',maxlength:'60','aria-label':'Format they prefer',placeholder:'e.g. hardcover, color, omnibus'});
    const nIn = h('input',{type:'text',maxlength:'60','aria-label':'Not for them',placeholder:'e.g. horror, used copies'});
    const gIn = h('input',{type:'text',maxlength:'60','aria-label':'Who they buy for',placeholder:'Who, e.g. grandson'}), ghIn = h('input',{type:'text',maxlength:'80','aria-label':'What that person has',placeholder:'What that person has'});
    const btn = fn => h('button',{class:'btn sm',type:'button',onclick:fn},'Add');
    box.append(
      h('p',{class:'small muted'}, 'They said OK on '+A.fmtDate(p.ok)+(p.okBy ? ' ('+p.okBy+')' : '')+'. What they read, what they own, who they buy for: nothing else.'),
      row('Collects', p.collects, x => x.s+(x.have ? ' (has '+x.have+')' : ''), x => p.collects = p.collects.filter(y => y !== x), h('div',{class:'quickjot'}, sIn, hIn, btn(()=>{ if (!sIn.value.trim()) return sIn.focus(); add('collects', null, {s:sIn.value, have:hIn.value}); }))),
      holdLine(c, p),
      row('Prefers', p.fmt, x => x, x => p.fmt = p.fmt.filter(y => y !== x), h('div',{class:'quickjot'}, fIn, btn(()=>{ if (!fIn.value.trim()) return fIn.focus(); add('fmt', fIn.value); }))),
      row('Not for them', p.no, x => x, x => p.no = p.no.filter(y => y !== x), h('div',{class:'quickjot'}, nIn, btn(()=>{ if (!nIn.value.trim()) return nIn.focus(); add('no', nIn.value); }))),
      row('Buys for', p.gifts, x => x.who+(x.has ? ' (has '+x.has+')' : ''), x => p.gifts = p.gifts.filter(y => y !== x), h('div',{class:'quickjot'}, gIn, ghIn, btn(()=>{ if (!gIn.value.trim()) return gIn.focus(); add('gifts', null, {who:gIn.value, has:ghIn.value}); }))),
      h('p',{class:'small muted'}, 'Gift buyer not sure what they have? Ask for a photo of the shelf next time.'));
    // what we remember + forget
    const t = profText(c), sms = c.phone ? 'sms:'+c.phone.replace(/[^\d+]/g,'')+'?&body='+encodeURIComponent(t) : null;
    box.append(h('details',null, h('summary',null,'What we remember about them'), h('pre',{class:'small',style:'white-space:pre-wrap'}, t),
      h('div',{class:'row'}, sms ? h('a',{class:'btn ghost sm',href:sms},'Text it to '+first(c.n)) : null,
        h('button',{class:'btn ghost sm',type:'button',onclick:e => A.copy ? A.copy(t, e.target) : null},'Copy'),
        h('button',{class:'btn quiet sm',type:'button',onclick:()=>{ forget(c); toast('Forgotten. Their open orders and contact stay so you can hand them over.'); A.route(); }},'Forget everything'))));
    // news and offers: a separate yes
    const mk = k.mail || {};
    box.append(h('div',{class:'row'}, mk.ok
      ? [h('span',{class:'chip calm'}, 'Yes to news by '+(mk.how === 'text' ? 'text' : 'email')+' ('+A.fmtDate(mk.ok)+')'), h('button',{class:'linkbtn small',type:'button',onclick:()=>{ k.mail = {off:today()}; A.save(); toast('Off the list'); A.route(); }},'Take them off')]
      : [h('span',{class:'small'},'News and offers? Only if they say yes:'),
         c.email ? h('button',{class:'btn ghost sm',type:'button',onclick:()=>{ k.mail = {ok:today(), how:'email', by:A.me()}; A.save(); toast('On the email list'); A.route(); }},'Yes, by email') : null,
         c.phone ? h('button',{class:'btn ghost sm',type:'button',onclick:()=>{ k.mail = {ok:today(), how:'text', by:A.me()}; A.save(); toast('On the text list'); A.route(); }},'Yes, by text') : null,
         !c.email && !c.phone ? h('span',{class:'small muted'},'Add a phone or email below first.') : null]));
    return box;
  }

  // fixp11 (p26): "Collects" was only a label. Each series gets "Hold every new volume"; Series on the shelf is one tap away.
  function holdLine(c, p){
    const on = holdsOf(c.id), K = KS(), heldFor = s => on.find(x => norm(x.series) === norm(s) || (K && K.seriesMatch(x.series, s) && K.seriesMatch(s, x.series)));
    return h('div',{class:'row custholds'}, p.collects.map(x => { const hd = heldFor(x.s);
        return hd ? h('span',{class:'chip calm'}, '✓ Holding every new '+hd.series+' · next vol '+((+hd.has || 0) + 1))
          : h('button',{class:'btn ghost sm',type:'button',onclick:()=>{ const y = holdAdd(c.id, x.s, hasOf(x.have)); if (!y) return toast('Not saved');
            toast('Holding every new '+y.series+' for '+first(c.n)+', from vol '+((+y.has || 0) + 1)+'. It shows on Series on the shelf.'); A.route(); }}, 'Hold every new volume of '+x.s); }),
      A.viewOn && A.viewOn('series') ? h('a',{class:'linkbtn small',href:'#/series'},'Series on the shelf ›') : null);
  }
  // the holds on a customer card, under "Tell them when it's in"
  function holdList(c){
    const L = holdsOf(c.id); if (!L.length) return null;
    return h('div',{class:'list custholdlist'}, L.map(x => { const last = Object.keys(x.told || {}).map(Number).sort((a, b) => b - a)[0];
      return h('div',{class:'item'}, h('b',null, x.series+': every new volume'), h('span',{class:'small muted'}, ' · has '+(+x.has || 0)+', next vol '+((+x.has || 0) + 1)+(last != null ? ' · told about vol '+last+' '+A.fmtDate(x.told[last]) : '')+' · since '+A.fmtDate(x.at)),
        h('button',{class:'linkbtn small',type:'button',onclick:()=>{ holdStop(x); A.route(); A.undoToast ? A.undoToast('Stopped holding '+x.series+' for '+first(c.n)+'.', () => { delete x.off; x.log.push({s:'on', at:today(), by:A.me()}); mirror(); A.save(); A.route(); }) : toast('Stopped'); }},'Stop holding')); }));
  }
  // one row of "Tell them when it's in": its steps, and the dated record
  function watchRow(c, w, inv){
    const it = w.status === 'waiting' ? inv.find(x => (+x.have||0) > 0 && covers(w.t, x.t)) : null, go = s => () => { watchStep(w, s);
      const hd = s !== 'done' && holdFor(c, w); if (hd){ holdTold(hd.x, hd.v, s); }
      A.save(); toast(w.t+': '+STEP[s]+(hd ? '. '+hd.x.series+' hold moves on to vol '+(hd.v + 1) : '')); A.route(); };
    const rec = [['Asked', w.at]].concat(w.log ? w.log.map(x => [STEP[x.s] || x.s, x.at, x.by]) : w.told ? [['Told', w.told, w.toldBy]] : []).map(([t, d, by]) => t+' '+A.fmtDate(d)+(by ? ' ('+by+')' : '')).join(' · ');
    return h('div',{class:'item'}, h('b',null,w.t), h('span',{class:'small muted'}, rec),
      it ? h('span',{class:'chip calm'},'On the shelf: '+it.t+' ('+it.have+')') : null,
      w.status === 'in' || it ? tellRow(c, w, it ? it.t : w.t) : null,
      h('div',{class:'row'}, w.status === 'waiting' ? h('button',{class:'btn ghost sm',type:'button',onclick:go('in')},'It\'s in') : null,
        w.status === 'told' || w.status === 'in' ? h('button',{class:'btn ghost sm',type:'button',onclick:go('picked')},'Picked up') : null,
        h('button',{class:'linkbtn small',type:'button',onclick:go('done')},'No longer needed')));
  }

  // ---------- one search box ----------
  function searchBox(opts){
    opts = opts || {};
    const inp = h('input',{type:'search',class:'whois-q',autocomplete:'off',maxlength:'80','aria-label':'Find a customer',placeholder:'Name, nickname, phone, a book they wanted, "talks a lot"…'});
    const out = h('div',{class:'list whois-out','aria-live':'polite'});
    const show = () => {
      out.replaceChildren(); const q = inp.value.trim(); if (!q) return;
      const r = search(q);
      r.forEach(({c, why}) => out.append(h('a',{class:'item whois-hit',href:'#/regular/'+encodeURIComponent(c.id)},
        h('b',null, c.n), h('span',{class:'small'}, summary(c) || 'No notes yet'),
        h('span',{class:'small muted'}, why.slice(0, 3).map(x => LABEL[x.f]+': '+(x.t.length > 60 ? x.t.slice(0, 57)+'…' : x.t)).join(' · ')))));
      if (!r.length) out.append(h('p',{class:'muted'},'No one matches "'+q+'". Try part of a name, a book, or something about them.'));
      if (!opts.noAdd) out.append(h('button',{class:'linkbtn small',type:'button',onclick:()=>{ const c = addCustomer(q); if (c) A.go('regular/'+encodeURIComponent(c.id)); }},'+ Add "'+q+'" as a new customer'));
    };
    inp.addEventListener('input', show);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); const a = out.querySelector('a.whois-hit'); if (a) location.hash = a.getAttribute('href'); } });
    return {el:h('div',{class:'grid'}, inp, out), inp, show};
  }
  function addCustomer(name){
    name = String(name||'').trim().slice(0, 60); if (!name) return null;
    if (sensitive(name)){ toast(SENS_MSG); return null; }
    const c = {id:uid(), n:name, email:'', phone:'', bday:'', likes:'', consent:false, notes:'', orders:[], since:today()};
    custs().push(c); A.save(); toast('Added '+name); return c;
  }

  // ---------- notes: type or talk ----------
  // fixp17 (p37): a note typed but not saved (a reload, a tap that missed) stays in this tab for this person and
  // customer, with a line that says it isn't saved yet. After + Note it is read back from the card before the box
  // empties; if it isn't there, the words stay and the reason shows. A lock drops it (security: drafts are per person).
  const NKEY = id => 'ss-custnote:'+site()+':'+(A.personKey ? A.personKey(A.me ? A.me() : '') : '')+':'+id;
  const noteDraft = (id, v) => { try { if (v === undefined) return sessionStorage.getItem(NKEY(id)) || ''; if (v) sessionStorage.setItem(NKEY(id), v); else sessionStorage.removeItem(NKEY(id)); } catch(e){} return ''; };
  if (typeof document !== 'undefined') document.addEventListener('ss-lock', () => { try { Object.keys(sessionStorage).filter(k => k.startsWith('ss-custnote:')).forEach(k => sessionStorage.removeItem(k)); } catch(e){} });
  function noteBox(c){
    const ta = h('textarea',{rows:'2',maxlength:'500','aria-label':'Add a note about '+c.n,'aria-describedby':'notesay-'+c.id,placeholder:'e.g. Reading Black Butler, wants vol 4 next. Prefers a text.'});
    const say = h('p',{class:'small notesay',id:'notesay-'+c.id,role:'status'}), sayIt = t => { say.textContent = t; say.hidden = !t; };
    ta.value = noteDraft(c.id); sayIt(ta.value ? 'Not saved yet: tap + Note to keep it.' : '');
    ta.addEventListener('input', () => { noteDraft(c.id, ta.value.trim() ? ta.value : ''); sayIt(''); });
    const save = () => { const t = ta.value.trim(); if (!t){ sayIt('Type a note first.'); return ta.focus(); }
      if (sensitive(t)){ sayIt('Not saved. '+SENS_MSG); toast(SENS_MSG); ta.focus(); return; }
      const n = {id:uid(), at:new Date().toISOString(), by:A.me(), t}; card(c.id).notes.unshift(n); A.save();
      if (!(peek(c.id).notes || []).some(x => x.id === n.id)){ sayIt('Not saved: this card couldn\'t take the note right now. Your words are still here. Try again in a moment.'); return; }
      ta.value = ''; noteDraft(c.id, ''); sayIt(''); toast('Noted'); A.route(); };
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); save(); } });
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const mic = Rec ? h('button',{class:'btn ghost sm',type:'button',onclick:()=>{ const r = new Rec(); r.lang = navigator.language || 'en-US'; r.interimResults = false;
      mic.textContent = '🎙️ Listening…'; mic.disabled = true;
      r.onresult = e => { ta.value = (ta.value ? ta.value+' ' : '')+e.results[0][0].transcript; };
      r.onend = r.onerror = () => { mic.textContent = '🎙️ Talk'; mic.disabled = false; ta.focus(); };
      try { r.start(); } catch(e){ r.onend(); } }},'🎙️ Talk') : null;
    return h('div',{class:'grid'}, ta, say, h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:save},'+ Note'), mic));
  }

  // ---------- what they bought (Shopify POS) ----------
  async function loadBought(c){
    const k = card(c.id), name = (k.shop || c.n).trim();
    if (!A.sb || !name) return 'none';
    let qo = A.sb.from('shopify_orders').select('order_id,at').eq('cancelled', false);
    qo = k.shopId ? qo.eq('customer_id', k.shopId) : qo.ilike('customer', name);
    const o = await qo.order('at',{ascending:false}).limit(40);
    if (o.error) throw o.error;
    const ids = (o.data || []).map(x => x.order_id); if (!ids.length){ k.bought = []; k.boughtAt = new Date().toISOString(); A.save(); return 'none'; }
    const l = await A.sb.from('shopify_order_lines').select('order_id,title,qty,at').in('order_id', ids).gt('qty', 0).order('at',{ascending:false}).limit(120);
    if (l.error) throw l.error;
    k.bought = (l.data || []).slice(0, 60).map(x => ({t:x.title, at:String(x.at).slice(0, 10), q:x.qty}));
    k.boughtAt = new Date().toISOString(); k.orders = ids.length; A.save(); return 'ok';
  }

  // ---------- Shopify customers: the home for contacts and purchase history ----------
  // The sync copies Shopify's customer list into shopify_customers (supabase/customers.sql). Here it is merged into the
  // app's list: same Shopify id, then same email, then same phone, then the same full name (only when just one matches).
  // Shopify's tags become groups. Shopify is never sent notes; only name, email, phone and groups go back (customer-push).
  const last10 = t => digits(t).slice(-10);
  function mergeShopify(rows){
    const list = custs(); let added = 0, linked = 0;
    const nameCount = {}; list.forEach(c => nameCount[norm(c.n)] = (nameCount[norm(c.n)]||0) + 1);
    rows.forEach(r => {
      const nm = (r.name || [r.first_name, r.last_name].filter(Boolean).join(' ') || '').trim(); if (!nm && !r.email) return;
      let c = list.find(x => peek(x.id).shopId === r.id)
        || (r.email && list.find(x => x.email && norm(x.email) === norm(r.email)))
        || (last10(r.phone).length === 10 && list.find(x => last10(x.phone) === last10(r.phone) && !(peek(x.id).shopId && peek(x.id).shopId !== r.id) && (!nm || !x.n || norm(x.n).split(' ')[0] === norm(nm).split(' ')[0]))) // a family can share a phone
        || (nm && nameCount[norm(nm)] === 1 && list.find(x => norm(x.n) === norm(nm) && !peek(x.id).shopId)) || null;
      if (!c){ if (!(+r.orders > 0) && !(r.tags||[]).length) return; // skip empty sign-ups; they come in once they buy
        c = {id:uid(), n:nm || r.email, email:r.email || '', phone:r.phone || '', bday:'', likes:'', consent:false, notes:'', orders:[], since:String(r.created_at||'').slice(0, 10) || today(), from:'shopify'}; list.push(c); added++; }
      else if (!peek(c.id).shopId) linked++;
      const k = card(c.id); k.shopId = r.id; k.spent = +r.spent || 0; k.nOrders = +r.orders || 0;
      if (!c.email && r.email) c.email = r.email; if (!c.phone && r.phone) c.phone = r.phone;
      (r.tags||[]).forEach(t => { if (t && !k.tags.includes(t)) k.tags.push(t); });
    });
    M().shopAt = new Date().toISOString(); A.save(); return {added, linked};
  }
  async function pullShopify(){
    if (!A.sb) return null; const rows = [];
    for (let from = 0; from < 20000; from += 1000){
      const r = await A.sb.from('shopify_customers').select('id,name,first_name,last_name,email,phone,tags,orders,spent,created_at').order('id').range(from, from + 999);
      if (r.error) throw r.error; rows.push(...(r.data || [])); if ((r.data || []).length < 1000) break; }
    return mergeShopify(rows);
  }
  async function pushShopify(c, k){
    const {data, error} = await A.sb.functions.invoke('shopify-sync', {body:{action:'customer-push', shopify_id:k.shopId || null, name:c.n, email:c.email || '', phone:c.phone || '', tags:k.tags}});
    if (error || !data || data.error) throw new Error((data && data.error) || (error && error.message) || 'no answer');
    if (data.id){ k.shopId = data.id; A.save(); } return data;
  }

  // ---------- the card ----------
  function regular(v){
    if (!isMgr()){ v.append(head('Customers', 'Customer memory'), h('div',{class:'card'}, 'Customer memory is for the store manager and the owner. Special orders and pickups are under ', h('a',{href:'#/customers'},'Customers'), '.')); return; }
    const c = byId(A.param());
    if (!c){ v.append(head('Customers', 'Customer memory'), h('div',{class:'card'}, 'That customer isn\'t here anymore. ', h('a',{href:'#/whois'},'Find someone else'))); return; }
    migrate(c); const k = card(c.id);
    v.append(head('Customer memory · '+A.site().name, c.n, summary(c) || (n => n ? n+(n > 1 ? ' notes' : ' note')+' below.' : 'Nothing to remember yet. Add a note below.')((peek(c.id).notes || []).length))); // fixp17 (p37)
    v.append(h('div',{class:'row'}, h('a',{class:'linkbtn small',href:'#/whois'},'← Find someone else')), (A.owedCustLine && A.owedCustLine(c)) || ''); // fixp15 (p34): invoices
    // traits: one tap each
    // VIP (Dec 18 2026: "You guys get the VIP treatment"): a star so their asks are never dropped. It lists them first under
    // VIPs on Who's this?, puts a star on their name, and an open order of theirs shows on the owner's list sooner.
    v.append(h('div',{class:'row'}, h('button',{class:'btn sm '+(k.vip ? '' : 'quiet'),type:'button','aria-pressed':String(!!k.vip),
      onclick:()=>{ k.vip = !k.vip; A.save(); toast(k.vip ? 'Marked VIP: their asks show first' : 'VIP star off'); A.route(); }}, k.vip ? '⭐ VIP' : '☆ Mark as VIP'),
      h('span',{class:'small muted'}, k.vip ? 'Their asks show first, and any order of theirs not in after 3 days lands on your list.' : 'For your best regulars: their asks are never dropped.')));
    v.append(h('div',{class:'card'}, h('h2',null,'At a glance'),
      k.aka.length ? h('p',{class:'small'}, 'Also called: '+k.aka.join(', ')) : null,
      (c.phone || c.email) ? h('p',{class:'small'}, [c.phone, c.email].filter(Boolean).join(' · ')+(c.updates === false ? ' · asked for no order messages' : '')) : null,
      h('label',{class:'f small'},'How they like to hear from you', h('select',{onchange:e => { k.pref = e.target.value; A.save(); toast('Saved'); }},
        h('option',{value:''},'Not sure'), Object.entries(PREF).map(([id, t]) => h('option',{value:id, selected:k.pref === id}, t)))),
      k.tags.length ? h('p',{class:'small'}, 'Groups: ', k.tags.map(t => h('a',{class:'chip',href:'#/whois?'+encodeURIComponent(t)}, t))) : null,
      h('div',{class:'row'}, Object.entries(TRAITS).map(([id, t]) => { const on = k.traits.includes(id);
        return h('button',{class:'btn sm '+(on ? '' : 'quiet'),type:'button','aria-pressed':String(on),title:t.tip,onclick:()=>{ k.traits = on ? k.traits.filter(x => x !== id) : k.traits.concat(id); A.save(); A.route(); }}, t.t); })),
      k.traits.length ? h('p',{class:'small muted'}, k.traits.map(id => (TRAITS[id] || {}).tip).filter(Boolean).join(' ')) : null,
      // the owner's "talkers" lesson, once it is in the app (body-language lessons branch)
      A.VIEWS.lesson && window.SSBasicsData && JSON.stringify(window.SSBasicsData).includes('"talkers"') && k.traits.some(t => t === 'talker' || t === 'gives') ? h('a',{class:'linkbtn small',href:'#/lesson/talkers'},'Why: talkers and people who give back') : null));
    // waiting for them
    const orders = c.orders || [], live = orders.filter(o => OPEN.concat(HOLD).includes(o.status));
    const ordCard = h('div',{class:'card'}, h('h2',null,'Special and finder orders'));
    if (live.length && A.custOrderItem) ordCard.append(h('div',{class:'list'}, live.map(o => A.custOrderItem(c, o))));
    else if (live.length) ordCard.append(h('div',{class:'list'}, live.map(o => h('div',{class:'item'}, h('b',null,o.item), h('span',{class:'small muted'}, o.status)))));
    else ordCard.append(h('p',{class:'muted'},'Nothing on order for them.'));
    const past = orders.filter(o => !live.includes(o)); if (past.length) ordCard.append(h('details',null, h('summary',null, past.length+' earlier'), h('p',{class:'small'}, past.map(o => o.item+' ('+o.status+', '+A.fmtDate(o.at)+')').join(' · '))));
    ordCard.append(h('a',{class:'btn ghost sm',href:'#/customers'},'Start a special order'));
    v.append(ordCard);
    // not paid yet (hidden on the shared counter tablet)
    if (counter()) v.append(h('p',{class:'card soft small'},'Payment notes stay off the shared counter tablet, where customers can see the screen. Open this card on your own phone to see them.'));
    else {
    const oIn = h('input',{type:'text',maxlength:'120','aria-label':'What they owe for',placeholder:'e.g. Count of Monte Cristo, $18'});
    const addO = () => { const t = oIn.value.trim(); if (!t) return oIn.focus(); k.owes.unshift({id:uid(), t, at:today(), status:'open', by:A.me()}); A.save(); A.route(); };
    oIn.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); addO(); } });
    const owing = k.owes.filter(x => !DONE.includes(x.status)), invs = A.owedRows ? A.owedRows(c) : []; // fixp16 (p34): invoices from Owed to us
    v.append(h('div',{class:'card'+(owing.length || invs.length ? ' warn' : '')}, h('h2',null,'Not paid yet'),
      invs.length ? h('div',{class:'list owedcustlist'}, invs) : null,
      owing.length ? h('div',{class:'list'}, owing.map(x => h('div',{class:'item'}, h('b',null,x.t),
        h('span',{class:'small muted'}, x.status === 'check' ? 'From your old sheet (could be years old): still owed?' : 'Since '+A.fmtDate(x.at)+(x.by ? ' · '+x.by : '')),
        h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:()=>{ x.status = 'paid'; x.paidAt = today(); A.save(); toast('Marked paid'); A.route(); }},'Paid now'),
          x.status === 'check' ? h('button',{class:'btn ghost sm',type:'button',onclick:()=>{ x.status = 'open'; x.checked = today(); A.save(); toast('Kept: still owed'); A.route(); }},'Still owed') : null,
          h('button',{class:'btn quiet sm',type:'button',onclick:()=>{ x.status = 'off'; x.offAt = today(); x.offBy = A.me(); A.save(); toast('Let go'); A.route(); }},'Let it go'))))) : invs.length ? null : h('p',{class:'muted'},'They don\'t owe anything.'),
      h('div',{class:'quickjot'}, oIn, h('button',{class:'btn sm',type:'button',onclick:addO},'Add'))));
    // fixp18 (p37 #2): store credit they still have (Gift cards), managers and the owner only
    const crs = isMgr() && A.giftFor ? A.giftFor(c, custs()) : [];
    if (crs.length) v.append(h('div',{class:'card custcredit'}, h('h2',null,'Store credit'), h('div',{class:'list'}, crs.map(g => h('a',{class:'item',href:'#/gift/'+g.id},
      h('b',null, g.no+': '+A.money(g.left)+' left'), h('span',{class:'small muted'}, 'Given '+A.fmtDate(g.day)+(g.from ? ' · '+g.from : '')))))));
    }
    // notify me
    const wIn = h('input',{type:'text',maxlength:'120','aria-label':'Tell them when this comes in',placeholder:'e.g. Black Butler 4, or anything new by Junji Ito'});
    const addW = () => { const t = wIn.value.trim(); if (!t) return wIn.focus(); k.watch.unshift({id:uid(), t, at:today(), status:'waiting', by:A.me()}); A.save(); toast('We\'ll remind you when it\'s in'); A.route(); };
    wIn.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); addW(); } });
    const inv = ((S().inv || {})[site()]) || [];
    v.append(h('div',{class:'card'}, h('h2',null,'Tell them when it\'s in'),
      holdList(c),
      h('div',{class:'list'}, k.watch.filter(w => ['waiting','in','told'].includes(w.status)).map(w => watchRow(c, w, inv))),
      h('div',{class:'quickjot'}, wIn, h('button',{class:'btn sm',type:'button',onclick:addW},'Add')),
      k.watch.some(w => w.status === 'picked' || (w.status === 'done' && w.log)) ? h('details',{class:'small'}, h('summary',null,'Done ('+k.watch.filter(w => w.status === 'picked' || (w.status === 'done' && w.log)).length+')'),
        h('p',{class:'small muted'}, k.watch.filter(w => w.status === 'picked' || (w.status === 'done' && w.log)).map(w => w.t+': '+(w.log || []).map(x => (STEP[x.s] || x.s)+' '+A.fmtDate(x.at)+(x.by ? ' ('+x.by+')' : '')).join(', ')).join(' · '))) : null,
      h('p',{class:'small muted'},'When a box with it is checked in, Done checking in shows who it\'s for. A series hold goes on the order list from Series on the shelf. You text them; the app never sends anything on its own.')));
    // likes
    const lIn = h('input',{type:'text',maxlength:'80','aria-label':'Something they like',placeholder:'A series, author, genre or format'});
    const addL = () => { const t = lIn.value.trim(); if (!t) return lIn.focus(); if (sensitive(t)){ toast(SENS_MSG); return; } k.likes.push({id:uid(), t}); A.save(); A.route(); };
    lIn.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); addL(); } });
    v.append(h('div',{class:'card'}, h('h2',null,'What they like'),
      h('div',{class:'row'}, String(c.likes||'').split(/[,;]/).map(x => x.trim()).filter(Boolean).map(x => h('span',{class:'chip'}, x)),
        k.likes.map(x => h('span',{class:'chip'}, x.t, ' ', h('button',{class:'linkbtn small',type:'button','aria-label':'Remove '+x.t,onclick:()=>{ k.likes = k.likes.filter(y => y !== x); A.save(); A.route(); }},'×')))),
      h('div',{class:'quickjot'}, lIn, h('button',{class:'btn sm',type:'button',onclick:addL},'Add'))));
    v.append(profileCard(c, k));
    // bought
    const pushLabel = !k.shopId ? 'Add them to Shopify' : k.tags.length ? 'Send their groups to Shopify as tags' : '';
    const bCard = h('div',{class:'card'}, h('h2',null,'What they bought'),
      k.shopId ? h('p',{class:'small'}, 'In Shopify: '+(k.nOrders || 0)+' order'+(k.nOrders === 1 ? '' : 's')+(k.spent ? ', $'+(+k.spent).toFixed(2)+' spent' : '')+'.') : null,
      A.sb && pushLabel ? h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:async e => { e.target.disabled = true;
        try { await pushShopify(c, k); toast(k.tags.length ? 'Sent to Shopify, with their groups as tags' : 'Added to Shopify'); A.route(); } catch(err){ toast('Shopify: '+err.message); e.target.disabled = false; } }}, pushLabel)) : null,
      !k.shopId ? h('p',{class:'small muted'},'In Shopify, POS can attach them at checkout, and their purchases fill in here by themselves. Only their name, email, phone and groups go to Shopify, never your notes.') : null);
    const bList = () => k.bought && k.bought.length ? h('p',{class:'small'}, k.bought.slice(0, 30).map(x => x.t+(x.q > 1 ? ' ×'+x.q : '')+' ('+A.fmtDate(x.at)+')').join(' · '))
      : h('p',{class:'muted small'}, k.boughtAt ? 'No Shopify sales with "'+(k.shop || c.n)+'" attached yet.' : 'Not looked up yet.');
    const bBox = h('div',null, bList());
    bCard.append(bBox, h('div',{class:'row'},
      A.sb ? h('button',{class:'btn ghost sm',type:'button',onclick:async e => { e.target.disabled = true; try { await loadBought(c); bBox.replaceChildren(bList()); } catch(err){ toast('Couldn\'t read Shopify sales: '+(err.message||err)); } e.target.disabled = false; }},'Look up in Shopify') : null),
      h('p',{class:'small muted'}, 'Shows Shopify POS sales where the customer was added at checkout, under the name "'+(k.shop || c.n)+'". Different name in Shopify? Change it under Edit below.'+(A.sb ? '' : ' Shopify sales show here once you\'re signed in with Shopify connected.')));
    v.append(bCard);
    // notes
    v.append(h('div',{class:'card'}, h('h2',null,'Notes'), noteBox(c),
      h('div',{class:'list'}, k.notes.map(n => h('div',{class:'item'}, h('span',null,n.t), h('span',{class:'small muted'}, A.fmtDate(String(n.at).slice(0, 10))+(n.by ? ' · '+n.by : ''), ' ',
        h('button',{class:'linkbtn small',type:'button',onclick:()=>{ k.notes = k.notes.filter(x => x !== n); A.save(); A.route(); }},'Remove'))))),
      h('p',{class:'small muted'},'Only you and your store manager see these. Keep health and other personal details out.')));
    // edit
    const f = h('form',{class:'grid g2'},
      h('label',{class:'f'},'Name', h('input',{type:'text',name:'n',value:c.n,required:true,maxlength:'60'})),
      h('label',{class:'f'},'Also called (nicknames, how you remember them; commas between)', h('input',{type:'text',name:'aka',value:k.aka.join(', '),maxlength:'160'})),
      h('label',{class:'f'},'Phone', h('input',{type:'tel',name:'phone',value:c.phone||'',maxlength:'30'})),
      h('label',{class:'f'},'Email', h('input',{type:'email',name:'email',value:c.email||'',maxlength:'80'})),
      h('label',{class:'f'},'Name in Shopify (if different)', h('input',{type:'text',name:'shop',value:k.shop||'',maxlength:'60'})),
      h('button',{class:'btn sm',type:'submit'},'Save'));
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f), aka = String(d.get('aka')||'').split(',').map(x => x.trim()).filter(Boolean);
      if (aka.some(sensitive)){ toast(SENS_MSG); return; }
      c.n = String(d.get('n')).trim() || c.n; c.phone = String(d.get('phone')||'').trim(); c.email = String(d.get('email')||'').trim(); k.aka = aka; k.shop = String(d.get('shop')||'').trim();
      A.save(); toast('Saved'); A.route(); });
    v.append(h('details',{class:'card'}, h('summary',null,'Edit name, nicknames and contact'), f));
  }

  // Older customers kept likes and notes in the shared Customers list, which shift leads can read. The first time a manager
  // opens them here, the notes move into the private memory (likes stay: the front desk uses them to suggest books).
  function migrate(c){ if (!c.notes || !isMgr()) return; const k = card(c.id);
    if (!k.notes.some(n => n.t === c.notes)) k.notes.push({id:uid(), at:(c.since || today())+'T12:00:00.000Z', by:'Customers list', t:c.notes});
    c.notes = ''; A.save(true); }

  // ---------- import: the old Google Sheet, Shopify's customer export, any CSV ----------
  function parseCsv(text){
    const rows = []; let row = [], cell = '', q = false; text = String(text||'').replace(/^\ufeff/, '');
    const tab = !/,/.test(text.split('\n')[0]) && /\t/.test(text.split('\n')[0]);
    for (let i = 0; i < text.length; i++){ const ch = text[i];
      if (q){ if (ch === '"'){ if (text[i+1] === '"'){ cell += '"'; i++; } else q = false; } else cell += ch; continue; }
      if (ch === '"') q = true; else if (ch === (tab ? '\t' : ',')){ row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r'){ if (ch === '\r' && text[i+1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch; }
    if (cell || row.length){ row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(x => String(x).trim()));
  }
  const COLS = [ // what a heading means; first match wins
    ['first', /^(first( name)?|given name|fname)$/], ['last', /^(last( name)?|surname|family name|lname)$/],
    ['name', /^(name|customer|customer name|full name|who|person|client)$/], ['aka', /nick|also called|goes by|aka/],
    ['pref', /contact by|prefers|how to reach|best way/], ['tags', /^(tags?|groups?|lists?)$/], ['owes', /not paid|unpaid|owes|owed/], ['paid', /^paid/],
    ['email', /e-?mail/], ['phone', /phone|cell|mobile|text|tel\b|number/],
    ['notify', /notify|let (me|them) know|waiting for|watch ?list|call when|tell when/],
    ['wants', /want|looking for|request|order|isbn|title|book|special/],
    ['likes', /like|interest|genre|series|favou?rite|reads|author|tags?/], ['spent', /total spent|amount spent|spent/],
    ['notes', /note|comment|remember|about|detail|info|misc/]
  ];
  function guessCols(head){ return head.map(x => { const n = norm(x); const m = COLS.find(([, re]) => re.test(n)); return m ? m[0] : 'other'; }); }
  function planImport(text){
    const rows = parseCsv(text); if (rows.length < 2) return {err:'That doesn\'t look like a sheet with a heading row and at least one customer.'};
    const headRow = rows[0].map(x => String(x).trim()), cols = guessCols(headRow);
    if (!cols.some(c => c === 'name' || c === 'first')) return {err:'No name column found. The first row should be headings, with one called Name (or First name and Last name).'};
    const list = custs(), people = [], left = []; let dropped = 0;
    rows.slice(1).forEach(r => {
      const p = {n:'', aka:[], email:'', phone:'', likes:[], notes:[], notify:[], wants:[], tags:[], owes:[], pref:''};
      let fn = '', ln = '';
      cols.forEach((k, i) => { let val = String(r[i] == null ? '' : r[i]).trim(); if (!val) return;
        if (sensitive(val) && !/^(first|last|name|email|phone)$/.test(k)){ dropped++; return; }
        if (k === 'first') fn = val; else if (k === 'last') ln = val; else if (k === 'name') p.n = val; else if (k === 'email') p.email = val; else if (k === 'phone') p.phone = val;
        else if (k === 'aka') p.aka.push(...val.split(/[,;]/).map(x => x.trim()).filter(Boolean));
        else if (k === 'likes') p.likes.push(...val.split(/[,;]/).map(x => x.trim()).filter(Boolean));
        else if (k === 'pref') p.pref = prefOf(val) || p.pref; else if (k === 'tags') p.tags.push(...val.split(/[,;]/).map(x => x.trim()).filter(Boolean));
        else if (k === 'owes') p.owes.push(...val.split(/;/).map(x => x.trim()).filter(Boolean)); else if (k === 'paid') p.notes.push('Paid: '+val);
        else if (k === 'notify') p.notify.push(val); else if (k === 'wants') p.wants.push(headRow[i]+': '+val);
        else if (k === 'spent'){ if (+val.replace(/[$,]/g,'') > 0) p.notes.push('Shopify total spent: '+val); }
        else p.notes.push((k === 'notes' ? '' : headRow[i]+': ')+val); });
      if (!p.n) p.n = (fn+' '+ln).trim();
      if (!p.n){ if (p.email || p.phone || p.notes.length) left.push(r.join(' | ')); return; }
      if (sensitive(p.n)){ dropped++; return; }
      const d = digits(p.phone), known = list.find(c => norm(c.n) === norm(p.n) || (p.email && norm(c.email) === norm(p.email)) || (d.length >= 7 && digits(c.phone) === d)) || null;
      const same = people.find(x => (known && x.match === known) || norm(x.n) === norm(p.n));
      if (same){ ['aka','likes','notes','notify','wants','tags','owes'].forEach(k => same.add[k].push(...p[k])); if (!same.add.email) same.add.email = p.email; if (!same.add.phone) same.add.phone = p.phone; return; }
      people.push({n:p.n, match:known, add:p});
    });
    return {cols:headRow.map((x, i) => [x, cols[i]]), people, left, dropped, total:rows.length - 1};
  }
  function runImport(plan, from){
    if (A.demo) return {err:'This is the sample store. Sign in to your own store to bring in your real customers: they go only into your store, never into the sample.'};
    const list = custs(); let added = 0, merged = 0;
    plan.people.forEach(({n, match, add}) => {
      let c = match && list.find(x => x.id === match.id);
      if (!c){ c = {id:uid(), n, email:add.email, phone:add.phone, bday:'', likes:'', consent:false, notes:'', orders:[], since:today(), from:'import'}; list.push(c); added++; }
      else { merged++; if (!c.email && add.email) c.email = add.email; if (!c.phone && add.phone) c.phone = add.phone; }
      const k = card(c.id), has = (arr, t) => arr.some(x => norm(x.t || x) === norm(t));
      add.aka.forEach(a => { if (!has(k.aka, a)) k.aka.push(a); });
      add.likes.forEach(t => { if (!has(k.likes, t) && !String(c.likes||'').toLowerCase().includes(t.toLowerCase())) k.likes.push({id:uid(), t}); });
      if (add.pref && !k.pref) k.pref = add.pref;
      add.tags.forEach(t => { if (!k.tags.includes(t)) k.tags.push(t); });
      // an old sheet can hold years of records: what it says is unpaid is for the owner to confirm, not a current debt
      add.owes.forEach(t => { if (!has(k.owes, t)) k.owes.push({id:uid(), t, at:today(), status:'check', by:'Imported from '+from}); });
      add.notify.forEach(t => { if (!has(k.watch, t)) k.watch.push({id:uid(), t, at:today(), status:'waiting', by:'Imported'}); });
      add.wants.concat(add.notes).forEach(t => { if (!has(k.notes, t)) k.notes.push({id:uid(), at:new Date().toISOString(), by:'Imported from '+from, t}); });
    });
    M().imports.push({id:uid(), at:new Date().toISOString(), by:A.me(), from, added, merged, dropped:plan.dropped});
    A.save(); return {added, merged};
  }
  function importCard(){
    const ta = h('textarea',{rows:'4','aria-label':'Paste your customer sheet',placeholder:'Paste the sheet here (select all in Google Sheets, copy, paste), or pick the downloaded file below.'});
    const file = h('input',{type:'file',accept:'.csv,.tsv,.txt,text/csv','aria-label':'Customer sheet file (.csv)'});
    const out = h('div',{'aria-live':'polite'});
    let from = 'pasted sheet';
    const read = () => { const p = planImport(ta.value); out.replaceChildren();
      if (p.err) return out.append(h('p',{class:'msg'}, p.err));
      const nNew = p.people.filter(x => !x.match).length, nOld = p.people.length - nNew, nOwe = p.people.filter(x => x.add.owes.length).length;
      out.append(h('p',null, h('b',null, p.people.length+' customers found: '+nNew+' new, '+nOld+' already here (their notes get added, nothing is doubled).')),
        h('p',{class:'small'}, 'Columns: '+p.cols.map(([x, k]) => x+' → '+({pref:'how to reach them',tags:'group',owes:'not paid',paid:'note (paid)',first:'first name',last:'last name',name:'name',aka:'nickname',email:'email',phone:'phone',notify:'notify me',wants:'note (what they asked for)',likes:'likes',spent:'note (total spent)',notes:'note',other:'note'})[k]).join(' · ')),
        nOwe ? h('p',{class:'small'}, nOwe+' with something marked not paid. Old sheets hold years of records, so these come in as "check": on each card you choose Still owed, Paid or Let it go.') : '',
        p.dropped ? h('p',{class:'small'}, p.dropped+' cell'+(p.dropped === 1 ? '' : 's')+' left out because they looked like health or other personal details.') : '',
        p.left.length ? h('p',{class:'small muted'}, p.left.length+' row'+(p.left.length === 1 ? '' : 's')+' with no name left out.') : '',
        h('div',{class:'list'}, p.people.slice(0, 8).map(x => h('div',{class:'item'}, h('b',null, x.n+(x.match ? ' (already here)' : '')),
          h('span',{class:'small muted'}, [x.add.phone, x.add.email, x.add.pref ? PREF[x.add.pref] : '', x.add.tags.join(', '), x.add.owes.length ? 'not paid: '+x.add.owes.join(', ') : '', x.add.likes.join(', '), x.add.notify.length ? 'notify: '+x.add.notify.join(', ') : '', x.add.notes.concat(x.add.wants).slice(0, 2).join(' · ')].filter(Boolean).join(' · '))))),
        p.people.length > 8 ? h('p',{class:'small muted'},'…and '+(p.people.length - 8)+' more.') : '',
        h('button',{class:'btn',type:'button',onclick:()=>{ const r = runImport(p, from); if (r.err) return toast(r.err); toast('Brought in '+r.added+' new and updated '+r.merged); ta.value = ''; A.route(); }},'Bring them in'));
    };
    file.addEventListener('change', () => { const f0 = file.files && file.files[0]; if (!f0) return; if (f0.size > 5e6) return toast('That file is over 5 MB. Download just the customer tab.');
      from = f0.name.slice(0, 60); f0.text().then(t => { ta.value = t; read(); }); });
    const last = M().imports[M().imports.length - 1];
    return h('details',{class:'card'}, h('summary',null,'Bring in your old customer sheet'),
      h('ol',{class:'small'}, h('li',null,'In Google Sheets: File, then Download, then Comma-separated values (.csv). Or select everything and copy.'),
        h('li',null,'Shopify customers too: Customers, then Export, then CSV for Excel.'), h('li',null,'Pick the file or paste below, check what was found, then tap Bring them in.')),
      ta, file, h('button',{class:'btn ghost sm',type:'button',onclick:read},'Read it'), out,
      last ? h('p',{class:'small muted'}, 'Last import: '+A.fmtDate(last.at.slice(0, 10))+' from '+last.from+', '+last.added+' new, '+last.merged+' updated.') : null,
      h('p',{class:'small muted'}, 'Goes only into '+A.site().name+'. Run it again any time: people already here get the new notes added, not doubled.'));
  }

  // ---------- the lookup screen ----------
  function whois(v){
    v.append(head('Customers · '+A.site().name, 'Who\'s this?', 'Type anything you remember about them. Their card comes up with what they ordered, what they like and your notes.'));
    v.append(h('details',{class:'card soft small policy'}, h('summary',null,'What we keep about customers, and why'),
      h('p',null,'Only what helps us serve them: what they ordered, what they like, how they want to hear from us, and anything they still owe. Nothing about health, family, money troubles, religion or politics, and no gossip.'),
      h('p',null,'Only the manager and owner can see these cards. Payment notes never show on the shared counter tablet. A customer who asks can see what we keep about them, and we take it off if they want. A reading profile (what they collect and own) starts only after they say OK, and news or offers only go to people who said yes to those, from a person, never automatically.')));
    if (!isMgr()){ v.append(h('div',{class:'card'}, 'Customer memory is for the store manager and the owner, so customers\' notes stay private. To find a special order, use ', h('a',{href:'#/customers'},'Customers'), '.')); return; }
    const sb = searchBox(); v.append(h('div',{class:'card'}, sb.el));
    { const q = (location.hash.split('?')[1] || ''); if (q){ sb.inp.value = decodeURIComponent(q); sb.show(); } }
    setTimeout(() => sb.inp.focus(), 0);
    const owed = custs().flatMap(c => (peek(c.id).owes||[]).filter(x => !DONE.includes(x.status)).map(x => ({c, x})));
    const ckN = owed.filter(o => o.x.status === 'check').length;
    if (owed.length) v.append(h('details',{class:'card'}, h('summary',null, h('b',null,'Not paid yet: '+(owed.length - ckN)), ckN ? ' · '+ckN+' from your old sheet to check (still owed, or let go)' : ''),
      h('div',{class:'list'}, owed.map(({c, x}) => h('a',{class:'item',href:'#/regular/'+encodeURIComponent(c.id)}, h('b',null, c.n), h('span',{class:'small'}, x.t), h('span',{class:'small muted'}, x.status === 'check' ? 'From the old sheet: check' : 'Since '+A.fmtDate(x.at)))))));
    const tags = {}; custs().forEach(c => (peek(c.id).tags||[]).forEach(t => tags[t] = (tags[t]||0) + 1));
    if (Object.keys(tags).length) v.append(h('div',{class:'row'}, h('span',{class:'small muted'},'Groups:'), Object.entries(tags).map(([t, n]) => [h('button',{class:'btn quiet sm',type:'button',onclick:()=>{ sb.inp.value = t; sb.show(); }}, t+' ('+n+')'),
        h('button',{class:'linkbtn small',type:'button',onclick:e => { const em = custs().filter(c => (peek(c.id).tags||[]).includes(t) && /@/.test(c.email||'')).map(c => c.email);
          if (!em.length) return toast('No emails in that group yet'); A.copy ? A.copy(em.join(', '), e.target) : null; toast(em.length+' emails copied. Paste into the Bcc line, and only for people who asked to hear from you.'); }},'copy emails')])));
    const hits = shelfHits();
    if (hits.length) v.append(h('div',{class:'card'}, h('h2',null,'On the shelf for someone who asked'),
      h('div',{class:'list'}, hits.map(({c, w, it}) => h('div',{class:'item'}, h('b',null, c.n+': '+w.t), h('span',{class:'small muted'}, it.t+' · '+it.have+' on hand'), tellRow(c, w, it.t))))));
    // time to check in: people who said yes to news, nothing open, last order 30+ days ago. You send it; the app never does.
    const ck = checkins();
    if (ck.length) v.append(h('details',{class:'card'}, h('summary',null, h('b',null,'Time to check in: '+ck.length), ' · they said yes to hearing from you'),
      h('div',{class:'list'}, ck.map(c => { const t = checkText(c), k = peek(c.id), done = () => { k.mail.last = today(); A.save(); };
        const sms = k.mail.how === 'text' && c.phone ? 'sms:'+c.phone.replace(/[^\d+]/g,'')+'?&body='+encodeURIComponent(t) : null,
          mail = c.email ? 'mailto:'+encodeURIComponent(c.email)+'?subject='+encodeURIComponent('From '+A.site().name)+'&body='+encodeURIComponent(t.replace('Reply STOP and we won\'t send these.','Reply "stop" and we won\'t send these.')) : null;
        return h('div',{class:'item'}, h('a',{href:'#/regular/'+encodeURIComponent(c.id)}, h('b',null,c.n)), h('span',{class:'small muted'}, t),
          h('div',{class:'row'}, sms ? h('a',{class:'btn sm',href:sms,onclick:done},'Text') : null, mail && !sms ? h('a',{class:'btn sm',href:mail,onclick:done},'Email') : null,
            h('button',{class:'btn quiet sm',type:'button',onclick:()=>{ done(); A.route(); }},'Skip for now'))); })),
      h('p',{class:'small muted'},'Nothing goes out on its own. Each message has a way to say stop; if they do, tap Take them off on their card.')));
    const ml = mailList();
    if (ml.length) v.append(h('div',{class:'row'}, h('span',{class:'small muted'}, ml.length+' said yes to news and offers.'),
      h('button',{class:'linkbtn small',type:'button',onclick:e => { A.copy ? A.copy('name,email,phone,how,yes on\n'+ml.join('\n'), e.target) : null; toast('Mailing list copied (only people who said yes). Paste it into your newsletter tool.'); }},'copy the mailing list')));
    const vips = custs().filter(c => peek(c.id).vip);
    if (vips.length) v.append(h('div',{class:'card'}, h('h2',null,'⭐ VIPs'), h('div',{class:'list'}, vips.map(c => h('a',{class:'item',href:'#/regular/'+encodeURIComponent(c.id)}, h('b',null,'⭐ '+c.n), h('span',{class:'small muted'}, summary(c) || 'Nothing open'))))));
    const list = custs(), recent = list.filter(c => (peek(c.id).notes||[]).length || (c.orders||[]).length).slice(-6).reverse();
    if (recent.length) v.append(h('div',{class:'card'}, h('h2',null,'Regulars'), h('div',{class:'list'}, recent.map(c => h('a',{class:'item',href:'#/regular/'+encodeURIComponent(c.id)}, h('b',null,(peek(c.id).vip ? '⭐ ' : '')+c.n), h('span',{class:'small muted'}, summary(c)))))));
    v.append(h('p',{class:'small muted'}, list.length+' customers. Only you and your store manager see this screen.'+(A.custmemShared === false && A.sb ? ' Notes stay on this device until secure.sql has run again in Supabase (it adds customer memory to the private areas).' : '')));
    if (A.sb){ const st = h('p',{class:'small muted'}, M().shopAt ? 'Shopify customers last brought in '+A.fmtDate(M().shopAt.slice(0, 10))+'.' : 'Shopify customers not brought in yet.');
      const go = async btn => { if (btn) btn.disabled = true; try { const r = await pullShopify(); st.textContent = 'From Shopify: '+r.added+' new, '+r.linked+' matched to people already here.'; if (r.added || r.linked) setTimeout(() => A.route(), 1200); }
        catch(err){ st.textContent = /shopify_customers|schema cache|does not exist/.test(err.message||'') ? 'Shopify customers aren\'t set up yet: run supabase/customers.sql, then connect Shopify again.' : 'Couldn\'t read Shopify customers: '+err.message; } if (btn) btn.disabled = false; };
      v.append(h('div',{class:'card'}, h('h2',null,'Shopify customers'), h('p',{class:'small'},'Customers you attach at checkout in Shopify POS come in here with what they bought. Brought in once a day when you open this screen.'),
        h('button',{class:'btn ghost sm',type:'button',onclick:e => go(e.target)},'Bring in Shopify customers now'), st));
      if (!M().shopAt || Date.now() - new Date(M().shopAt).getTime() > 864e5) go(null); }
    v.append(importCard());
  }

  // ---------- a note from any screen: as fast as a scribble ----------
  // A small "🧠 Note" button sits at the bottom left of every screen for the manager and owner. One box: "Owen wants Black
  // Butler 4, prefers a text". If the first words name someone already here, it goes on their card; if not, pick a name from
  // the suggestions or add them. Talk works too.
  let fab = null, sheet = null;
  function whoFrom(text){ // "Owen wants…", "Kim: …", "for Abby …": a customer whose name starts the note
    const t = norm(text), list = custs().slice().sort((a, b) => b.n.length - a.n.length);
    return list.find(c => { const n = norm(c.n); return n && (t.startsWith(n+' ') || t === n); })
      || list.find(c => { const f = norm(first(c.n)); return f.length >= 3 && t.startsWith(f+' ') && custs().filter(x => norm(first(x.n)) === f).length === 1; }) || null;
  }
  function openSheet(){
    if (sheet){ sheet.remove(); sheet = null; return; }
    const ta = h('textarea',{rows:'3',maxlength:'500','aria-label':'Quick customer note',placeholder:'Start with their name: "Owen wants Black Butler 4, text him"'});
    const who = h('p',{class:'small muted','aria-live':'polite'},'Start with their name, or pick them below.');
    const pick = h('div',{class:'list'}); let chosen = null;
    const update = () => { pick.replaceChildren(); const c = chosen || whoFrom(ta.value);
      if (c){ who.textContent = 'Goes on '+c.n+'\'s card.'; return; }
      const first2 = ta.value.trim().split(/\s+/).slice(0, 2).join(' '); who.textContent = first2 ? 'No match yet. Pick who it\'s about:' : 'Start with their name, or pick them below.';
      if (!first2) return;
      search(first2).slice(0, 4).forEach(({c}) => pick.append(h('button',{class:'btn quiet sm',type:'button',onclick:()=>{ chosen = c; update(); }}, c.n)));
      const nm = ta.value.trim().split(/\s+(wants|asked|likes|needs|is|was|-|:)\b|[,:-]/i)[0].trim().slice(0, 40);
      if (nm) pick.append(h('button',{class:'linkbtn small',type:'button',onclick:()=>{ const c2 = addCustomer(nm); if (c2){ chosen = c2; update(); } }},'+ New customer "'+nm+'"'));
    };
    ta.addEventListener('input', () => { chosen = null; update(); });
    const save = () => { const t = ta.value.trim(), c = chosen || whoFrom(t); if (!t) return ta.focus();
      if (!c){ toast('Pick who it\'s about first'); return; }
      if (sensitive(t)){ toast(SENS_MSG); return; }
      card(c.id).notes.unshift({id:uid(), at:new Date().toISOString(), by:A.me(), t}); A.save(); toast('Noted on '+c.n+'\'s card'); sheet.remove(); sheet = null;
      if (/^#\/regular\//.test(location.hash) || /^#\/whois/.test(location.hash)) A.route(); };
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); save(); } if (e.key === 'Escape'){ sheet.remove(); sheet = null; fab.focus(); } });
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const mic = Rec ? h('button',{class:'btn ghost sm',type:'button',onclick:()=>{ const r = new Rec(); r.lang = navigator.language || 'en-US';
      mic.textContent = '🎙️ Listening…'; mic.disabled = true; r.onresult = e => { ta.value = (ta.value ? ta.value+' ' : '')+e.results[0][0].transcript; update(); };
      r.onend = r.onerror = () => { mic.textContent = '🎙️ Talk'; mic.disabled = false; ta.focus(); }; try { r.start(); } catch(e){ r.onend(); } }},'🎙️ Talk') : null;
    sheet = h('div',{class:'notesheet',role:'dialog','aria-label':'Quick customer note'}, h('b',null,'Customer note'), ta, who, pick,
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:save},'Save'), mic, h('button',{class:'linkbtn small',type:'button',onclick:()=>{ sheet.remove(); sheet = null; }},'Close')));
    document.body.append(sheet); ta.focus();
  }
  function placeFab(){
    if (typeof document === 'undefined') return;
    const want = isMgr() && A.viewOn && A.viewOn('whois') && !(document.getElementById('app') || {}).hidden;
    if (want && !fab){ fab = h('button',{class:'btn notefab roundfab noprint',type:'button','aria-label':'Quick customer note',title:'Quick customer note',onclick:openSheet},'🧠'); }
    if (!want && fab){ fab.remove(); fab = null; if (sheet){ sheet.remove(); sheet = null; } }
    const dock = (!document.body.classList.contains('kiosk') && document.getElementById('topDock')) || document.body; // top bar, not over the page
    if (fab && fab.parentNode !== dock) dock.prepend(fab);
  }
  if (window.addEventListener) window.addEventListener('hashchange', () => setTimeout(placeFab, 0));
  setTimeout(placeFab, 500);

  // ---------- hooks into the rest of the app ----------
  A.custWatchMatch = title => isMgr() ? watchMatch(title) : [];
  A.custTellRow = tellRow;
  // fixp11 (p26): series holds and arrivals (names only for a manager or the owner; heldIn is a count from Keep in stock)
  A.custArrivalCard = arrivalCard; A.custArrivedIn = arrivedIn; A.custHeldIn = heldIn;
  A.custHolds = {holds:() => isMgr() ? holds() : [], add:holdAdd, stop:holdStop, due:holdsDue, told:holdTold, mirror, byId};
  A.custLink = c => isMgr() && A.viewOn && A.viewOn('whois') ? h('a',{class:'linkbtn small',href:'#/regular/'+encodeURIComponent(c.id)},'Memory card') : null;
  window.SSCustMem = {profileAdd, profOk, profText, forget, checkins, checkText, mailList, vipWaiting, whoFrom, prefOf, placeFab, search, planImport, runImport, parseCsv, guessCols, sensitive, watchMatch, shelfHits, summary, near, card, M};

  // ---------- reviews (fixp17, p37): a one-star review, answered calmly ----------
  // #/reviews, owner and managers: the store's Google listing (the same address as on Social media), the calm reply from
  // the Reviews lesson filled in with the store's name and phone, and a "Replied" log (date, where, a short note) kept in
  // the private customer area (custmem.<location>.reviews), which staff phones never get.
  const WHERE = ['Google', 'Yelp', 'Facebook', 'Other'];
  const revLog = () => { const m = M(); m.reviews = Array.isArray(m.reviews) ? m.reviews : []; return m.reviews; };
  function replyText(){
    const st = A.site().name || 'our store', ph = (A.facts && A.facts.get && A.facts.get('business.phone')) || '', me = String(A.me ? A.me() : '').replace(' (sample)', '').split(/[ @]/)[0];
    return 'Thank you for telling us, [their name]. I\'m sorry [what went wrong]. That isn\'t how we want anyone to feel at '+st+'. [What you changed, if anything.] '
      +(ph ? 'Please call me at '+ph+' so I can make it right.' : 'Please call or stop in and ask for me, so I can make it right.')+' '+(me ? me+', ' : '')+st; }
  function reviews(v){
    v.append(head('Customers', 'Reviews', 'Answer every review within a week, the bad ones first. Calm and short: thank them, say what you\'ll do, take it offline.'));
    if (!isMgr()){ v.append(h('div',{class:'card'}, 'Reviews are answered by the owner or a manager. Saw a bad one? Tell them: ', A.viewOn('needowner') ? h('a',{href:'#/needowner'},'I need the owner ›') : 'text the owner.')); return; }
    const sh = A.socialHub, link = sh ? sh.profileUrl('google', sh.hub().links.google) : '';
    const g = h('div',{class:'card revlisting'}, h('h2',null,'📍 Your Google listing'));
    if (link) g.append(h('p',null, h('a',{class:'btn',href:link,target:'_blank',rel:'noopener'},'Open your Google reviews ↗')), h('p',{class:'small muted'}, 'On Google, tap Reviews, then Reply under the review.'));
    else if (sh){ const i = h('input',{type:'url',maxlength:'200',placeholder:'https://g.page/…','aria-label':'Your Google listing address'});
      g.append(h('p',{class:'small'}, 'Paste your Google listing address once (on Google Maps: your store, then Share, then Copy link).'), h('div',{class:'row'}, i, h('button',{class:'btn sm',type:'button',onclick:() => { const u = sh.profileUrl('google', i.value); if (!u) return toast('That doesn\'t look like a web address'); sh.hub().links.google = i.value.trim(); A.save(); toast('Google listing saved ✓'); A.route(); }},'Save')));
    } else g.append(h('p',{class:'small'}, 'Open business.google.com and sign in with the store\'s account.'));
    v.append(g);
    const t = h('textarea',{rows:'5',maxlength:'800','aria-label':'Your reply'}, replyText());
    v.append(h('div',{class:'card revreply'}, h('h2',null,'✍️ A calm reply to start from'), h('p',{class:'small muted'}, 'Change the parts in [brackets]. Never argue, and never offer a reward to change the review.'), t,
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:e => A.copy(t.value, e.currentTarget)},'Copy'), A.VIEWS.lesson ? h('a',{class:'btn ghost sm',href:'#/lesson/reviews'},'Reviews lesson (3 min)') : null)));
    const day = h('input',{type:'date',value:today(),max:today(),'aria-label':'Replied on'}), wh = h('select',{'aria-label':'Where'}, WHERE.map(w => h('option',null,w))),
      nt = h('input',{maxlength:'200',placeholder:'e.g. 1 star, late special order. Thanked her, asked her to call.','aria-label':'Short note'});
    const list = ((((S().custmem || {})[site()] || {}).reviews) || []).slice(0, 12);
    v.append(h('div',{class:'card revlog'}, h('h2',null,'✓ Replied'), h('p',{class:'small muted'}, 'Only you and managers see this list.'),
      h('div',{class:'grid g2'}, h('label',{class:'f'},'Date', day), h('label',{class:'f'},'Where', wh)), h('label',{class:'f'},'Short note', nt),
      h('button',{class:'btn sm',type:'button',onclick:() => { const n = nt.value.trim();
        if (sensitive(n)) return toast(SENS_MSG);
        revLog().unshift({id:uid(), day:day.value || today(), where:wh.value, note:n, by:A.me(), at:new Date().toISOString()}); revLog().splice(60); A.save(); toast('Marked replied ✓'); A.route(); }},'Mark replied'),
      list.length ? h('ul',{class:'revlist'}, list.map(x => h('li',null, A.fmtDate(x.day)+' · '+x.where+(x.note ? ': '+x.note : '')+' ('+String(x.by || '').replace(' (sample)', '').split(/[ @]/)[0]+')'))) : h('p',{class:'small muted'},'Nothing marked yet.')));
  }
  A.reviewsLine = () => (isMgr() && A.viewOn('whois') ? 'reviews' : ''); // june.js: the Reviews card is there

  A.register({id:'custmem', name:'Customer memory', what:'Find any customer from a scrap you remember (name, book, "talks a lot"), with their orders, notify-me list, likes, Shopify purchases and your notes. Imports your old sheet. Store manager and owner only.', tiers:['manager','owner'],
    views:{whois:{t:'Who\'s this?', ic:'🧠', render:whois, area:'grow', group:'Customers and community', min:'manager'}, regular:{t:'Customer memory', ic:'🧠', render:regular, hidden:true, area:'grow', min:'manager'},
      reviews:{t:'Reviews', ic:'⭐', render:reviews, area:'grow', group:'Customers and community', min:'manager'}}});
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('custmem')) t.modules.push('custmem'); });
  // Today: the search box first thing, for the counter
  A.homeHooks.push(v => { if (!isMgr() || !A.viewOn('whois')) return; const sb = searchBox({noAdd:true});
    const n = shelfHits().length;
    v.append(h('div',{class:'card'}, h('h2',null,'Who\'s this?'), sb.el, n ? h('p',{class:'small'}, h('a',{href:'#/whois'}, n+' notify-me request'+(n === 1 ? ' is' : 's are')+' on the shelf: tell them')) : null)); });
  // A VIP's special order still not in after 3 days, or still not ordered: on the owner's list.
  function vipWaiting(){ return custs().filter(c => peek(c.id).vip).flatMap(c => (c.orders||[]).filter(o => OPEN.includes(o.status) && o.at && (Date.now() - new Date(o.at+'T12:00:00')) / 864e5 >= 3).map(o => ({c, o}))); }
  if (window.SSAreas) SSAreas.needs.push(() => { if (!isMgr()) return []; const w = vipWaiting(); return w.length ? [{t:'⭐ '+w.length+' VIP order'+(w.length === 1 ? '' : 's')+' waiting 3+ days ('+[...new Set(w.map(x => x.c.n))].slice(0, 3).join(', ')+')', href:'#/allin', area:'stock'}] : []; });
  if (window.SSAreas) SSAreas.needs.push(() => { if (!isMgr()) return []; const n = shelfHits().length; return n ? [{t:n+' customer'+(n === 1 ? '' : 's')+' to tell: what they asked for is on the shelf', href:'#/whois', area:'grow'}] : []; });
  if (A.addScreenTips) A.addScreenTips({whois:'Type any scrap: a name, a book they wanted, "talks a lot". Tap the card. Add a note on the spot; it\'s private to managers and you.', regular:'Everything about one customer. Tap a trait, add what they\'re waiting for, and jot a note while it\'s fresh.', reviews:'Open your Google reviews, copy the calm reply and change the [brackets], then tap Mark replied.'});
})();
