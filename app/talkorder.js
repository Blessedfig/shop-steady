// "Talk it through": price a customer's order from the conversation itself.
// Christian, Dec 7 2026: "If I could just listen to my customer and just have him click a button, and I'm like, okay,
// now let's talk about your order. And then the machine will take from that conversation the best solution and cost and
// come up with a dollar amount ... it wouldn't ruin the flow of the social interaction. Although leaving the area and
// doing something like that ... and let them shop more is actually very, very important too."
//   1. Tap Listen and keep talking with the customer. The words appear as text (the phone's own speech-to-text). No audio
//      is kept. No listening built in? The keyboard's mic button types into the same box.
//   2. Or tap "Price it in the back": the words are saved and wait on any screen in the store, so you can step away
//      while they keep shopping.
//   3. The app picks out the books (ISBNs, titles, "volumes 1 through 3 of ..."), when they need them, pickup or mail,
//      and whether used is fine. You fix anything it got wrong, because a person always confirms.
//   4. For each book it picks the lane: on our shelf, ordered to the store (PRH or Faire: free freight, 46-50%), or shipped
//      straight to the customer by Bookazine (drop-ship, its own lower floor, 35% by Christian's choice).
//   5. One dollar amount: list price (never above it: "don't be too greedy") plus shipping at what it costs us, and only
//      when it is mailed. Pickup is free.
//   6. They say yes: each book becomes a customer request. Under your auto-order limit and at or above the floor, it goes
//      straight onto the order list. Over the limit or under the floor, it waits for your OK.
// Rules only (no AI). Uses wantbook.js for every way to get a new copy and listorder.js for vendors and routes.
(function(){
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const LO = isNode ? require('./listorder.js') : window.SSListOrder;
  const WB = isNode ? require('./wantbook.js') : window.SSWantBook;

  // ---------- store settings (Christian, Dec 7 2026) ----------
  // dropFloor: lowest margin for a book drop-shipped to the customer (he said "I would allow up to 35%").
  // autoLimit: our cost per order under which the app orders without asking (same $75 default as the phone line).
  // Shipping: customers pay only what mailing costs us, no markup; pickup is free. Media Mail numbers are estimates
  // (USPS retail, 2026) until the owner types the store's real rate.
  const DEFAULTS = {dropFloor:0.35, autoLimit:75, shipFirst:4.63, shipExtraLb:0.85, lbPerBook:1, mailer:0.40, freeShipOver:0,
    drop:{open:false, off:0.40, fee:1.00, lead:6}};
  const settings = set => {
    const t = Object.assign({}, DEFAULTS, (set && set.talk) || {});
    t.drop = Object.assign({}, DEFAULTS.drop, ((set && set.talk) || {}).drop || {});
    t.target = (set && set.target) || 0.5;
    return t;
  };

  // ---------- reading the conversation ----------
  const NUM = {one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, thirteen:13, fourteen:14,
    fifteen:15, sixteen:16, seventeen:17, eighteen:18, nineteen:19, twenty:20, first:1, second:2, third:3, fourth:4, fifth:5, a:1, an:1, single:1, couple:2};
  const num = w => { if (w == null) return null; const s = String(w).toLowerCase(); return /^\d+$/.test(s) ? +s : (NUM[s] || null); };
  const NUMW = '(\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)';
  const tidyTitle = t => String(t || '').replace(/^(the\s+)?(new\s+)?(book|books|manga|novel|series)\s+(called|named|titled)\s+/i, '')
    .replace(/^(called|named|titled)\s+/i, '').replace(/\s+(for (me|him|her|them|my \w+)|please|too|as well|if you can)$/i, '')
    .replace(/^(a|an|some)\s+(copy|copies)\s+of\s+/i, '').replace(/^[\s,.;:-]+|[\s,.;:?!-]+$/g, '').trim();
  const titleCase = t => t.replace(/\b([a-z])([a-z']*)/g, (m, a, b, i) => (i && /^(of|the|and|a|an|in|on|to|for|at|by)$/.test(a + b)) ? m : a.toUpperCase() + b);

  // Pull the books out of what was said. Returns [{ask, title, author, isbn, qty, vol}]: a guess the person checks.
  function asks(text){
    let raw = ' ' + String(text || '').replace(/\s+/g, ' ') + ' ';
    const out = [];
    // ISBNs said or typed anywhere
    raw = raw.replace(/(?:97[89][\d -]{10,16}|\b\d{9}[\dXx]\b)/g, m => { const i = LO.isbn13(m.replace(/[ -]/g, '')); if (i){ out.push({ask:m.trim(), title:'', author:'', isbn:i, qty:1}); return ' ; '; } return m; });
    // "volumes 1 through 3 of Chainsaw Man", "volume 4 of Spy x Family"
    const range = new RegExp('\\b(?:vol(?:ume)?s?\\.?|books?|numbers?)\\s+' + NUMW + '(?:\\s*(?:through|thru|to|-|and)\\s*' + NUMW + ')?\\s+of\\s+([^.;,?!]+?)(?=\\s+(?:and|also|plus|by|for|before|, |\\.)\\b|[.;,?!]| $)', 'gi');
    raw = raw.replace(range, (m, a, b, series) => { add(out, a, b, series, m); return ' ; '; });
    // "Chainsaw Man volumes 1 to 3", "One Piece volume 105"
    const after = new RegExp('\\b([A-Za-z][\\w\'’:& -]{1,60}?)\\s+vol(?:ume)?s?\\.?\\s+' + NUMW + '(?:\\s*(?:through|thru|to|-|and)\\s*' + NUMW + ')?\\b', 'gi');
    raw = raw.replace(after, (m, series, a, b) => { const s = series.replace(/^.*\b(?:wants?|needs?|looking for|get|order|have|of|and|also|plus|the)\s+/i, ''); add(out, a, b, s, m); return ' ; '; });
    // "a book called X by Y", "looking for X", "do you have X", quoted titles, "N copies of X"
    raw.split(/[;.?!]|\b(?:and also|also|plus|and then|oh and)\b/i).forEach(seg => {
      const s = seg.trim(); if (!s) return;
      const q = /["“]([^"”]{2,100})["”]/.exec(s);
      const cue = /\b(?:looking for|look for|want(?:s|ed)?|need(?:s|ed)?|get (?:me|him|her|them)?|order(?:ing)?|do you (?:have|carry|sell)|is there|called|named|titled|copies of|copy of)\s+(.{2,120})$/i.exec(s);
      let body = q ? q[1] : cue ? cue[1] : ''; if (!body) return;
      let qty = 1; const cq = new RegExp('^' + NUMW + '\\s+(?:copies|copy)\\s+of\\s+', 'i').exec(body) || new RegExp('\\b' + NUMW + '\\s+(?:copies|copy)\\s+of\\s+', 'i').exec(s);
      if (cq){ qty = num(cq[1]) || 1; body = body.replace(new RegExp('^' + NUMW + '\\s+(?:copies|copy)\\s+of\\s+', 'i'), ''); }
      let author = ''; const by = /^(.+?)\s+by\s+([A-Za-z][\w.'’ -]{1,60})$/i.exec(body.replace(/\s+(by|before|for|this|next|on)\s+(christmas|friday|monday|tuesday|wednesday|thursday|saturday|sunday|tomorrow|week|weekend)\b.*$/i, ''));
      if (by){ body = by[1]; author = by[2].replace(/\s+(please|too|and)$/i, '').trim(); }
      body = body.replace(/\s+(by|before|for|this|next|on|in)\s+(christmas|friday|monday|tuesday|wednesday|thursday|saturday|sunday|tomorrow|today|the weekend|next week|a week|two weeks|\d+ days?)\b.*$/i, '')
        .replace(/\s+(and|so|but)\s+(i|we|she|he|they|you|it)\b.*$/i, '');
      const title = tidyTitle(body);
      if (!title || title.length < 2 || /^(it|that|this|one|them|those|a book|books|something|anything|to|help|some help|a gift|used|new)$/i.test(title)) return;
      if (/^(to\s|it\s|them\s|by\s)/i.test(title)) return;
      if (out.some(o => o.title.toLowerCase() === titleCase(title).toLowerCase())) return;
      out.push({ask:s, title:q ? title : titleCase(title), author:author ? titleCase(author) : '', isbn:'', qty});
    });
    return out;
  }
  function add(out, a, b, series, said){
    const s = titleCase(tidyTitle(series)); if (!s) return;
    const lo = num(a), hi = num(b) || lo; if (!lo) return;
    for (let v = lo; v <= Math.min(hi, lo + 30); v++) if (!out.some(o => o.title === s + ', Vol. ' + v)) out.push({ask:said.trim(), title:s + ', Vol. ' + v, series:s, vol:v, author:'', isbn:'', qty:1});
  }

  // When do they need it? today = 'YYYY-MM-DD'. Returns {by:'YYYY-MM-DD' or '', said:'the words heard'}.
  const DAYS = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  function needBy(text, today){
    const t = String(text || '').toLowerCase(), d0 = new Date(today + 'T12:00:00Z'), add = n => LO.addDays(today, n);
    if (/\bno rush\b|\bwhenever\b|\bno hurry\b|\bdoesn'?t matter when\b/.test(t)) return {by:'', said:'no rush'};
    if (/\b(by|before|for) christmas( eve)?\b|\bunder the tree\b/.test(t)){ const y = d0.getUTCFullYear(); let c = y + '-12-24'; if (c < today) c = (y + 1) + '-12-24'; return {by:c, said:'by Christmas'}; }
    if (/\btoday\b|\bright now\b|\bthis afternoon\b/.test(t)) return {by:today, said:'today'};
    if (/\btomorrow\b/.test(t)) return {by:add(1), said:'tomorrow'};
    const inN = new RegExp('\\bin\\s+(?:a\\s+)?' + NUMW + '?\\s*(day|days|week|weeks)\\b').exec(t) || /\bin a (week)\b/.exec(t);
    if (inN){ const n = inN.length > 2 ? (num(inN[1]) || 1) : 1, unit = inN[inN.length - 1]; return {by:add(n * (/week/.test(unit) ? 7 : 1)), said:inN[0].trim()}; }
    if (/\bnext week\b/.test(t)) return {by:add(7), said:'next week'};
    if (/\bthis weekend\b|\bby the weekend\b|\bby saturday\b/.test(t)){ const n = (6 - d0.getUTCDay() + 7) % 7 || 7; return {by:add(n), said:'this weekend'}; }
    const wd = /\b(?:by|before|on|for|this|next)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/.exec(t);
    if (wd){ let n = (DAYS.indexOf(wd[1]) - d0.getUTCDay() + 7) % 7 || 7; if (/next\s/.test(wd[0]) && n < 7) n += 7; return {by:add(n), said:wd[0]}; }
    const dt = /\b(?:by|before|on) the (\d{1,2})(?:st|nd|rd|th)\b/.exec(t);
    if (dt){ const day = +dt[1]; let y = d0.getUTCFullYear(), m = d0.getUTCMonth(); if (day < d0.getUTCDate()){ m++; if (m > 11){ m = 0; y++; } }
      return {by:y + '-' + String(m + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0'), said:dt[0]}; }
    return {by:'', said:''};
  }
  // Pickup (free) or mailed (shipping at cost). Pickup unless mailing is clearly asked for.
  function delivery(text){
    const t = String(text || '').toLowerCase();
    const mail = /\b(mail|ship|send)\s+(it|them|those|that|the books?)\b|\bship(ped)? to\b|\bmail(ed)? to\b|\bto my (house|home|address)\b|\bdeliver(ed|y)?\b|\bcan you (mail|ship|send)\b|\bshipping\b/.test(t);
    const pick = /\bpick (it|them|those)? ?up\b|\bpickup\b|\bcome (in|by|back) (and|to) (get|grab)\b|\bi'?ll (come|stop) (in|by)\b/.test(t);
    return mail && !pick ? 'mail' : 'pickup';
  }
  const usedOk = text => /\bused (is|'s|would be|are|is totally|works)?\s*(fine|ok|okay|good|alright)\b|\bdoesn'?t (have to|need to) be new\b|\bused copy is fine\b/i.test(String(text || ''));
  function contact(text){
    const t = String(text || ''), ph = /(?:\+?1[\s.-]?)?\(?\b(\d{3})\)?[\s.-]?(\d{3})[\s.-]?(\d{4})\b/.exec(t);
    const nm = /\b(?:[Mm]y name is|[Nn]ame's|[Tt]his is|I'm|I am|[Ii]t's under|[Pp]ut it under)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\b/.exec(t);
    const em = /\b[\w.+-]+@[\w-]+\.[\w.]+\b/.exec(t);
    return {name:nm ? nm[1] : '', phone:ph ? ph[1] + '-' + ph[2] + '-' + ph[3] : '', email:em ? em[0] : ''};
  }
  function read(text, today){ return {books:asks(text), need:needBy(text, today), how:delivery(text), used:usedOk(text), who:contact(text)}; }

  // ---------- shipping at cost ----------
  // books = how many we mail in one box. Free when the order is at or over the store's free-shipping line (0 = never).
  function shipCost(books, set, orderTotal){
    const t = settings(set); if (!books) return 0;
    if (+t.freeShipOver > 0 && +orderTotal >= +t.freeShipOver) return 0;
    const lb = Math.max(1, Math.ceil(books * t.lbPerBook));
    return Math.round((t.shipFirst + (lb - 1) * t.shipExtraLb + t.mailer) * 100) / 100;
  }

  // ---------- the lane for one book ----------
  // it = {isbn, title, pub, list, qty, shelf}; ctx = {set, today, needBy, how ('pickup'|'mail'), used, typed}
  // Each lane: {lane:'shelf'|'store'|'drop', id, t, cost (each), margin, floor, ok, at, fit, note}
  function lanes(it, ctx){
    const set = ctx.set || {target:0.5, channels:{}}, t = settings(set), list = +it.list || 0, out = [];
    if (+it.shelf > 0) out.push({lane:'shelf', id:'shelf', t:'On our shelf', cost:null, margin:null, floor:t.target, ok:true, at:ctx.today, fit:'ok', open:true,
      note:'Pull ' + (it.qty > 1 ? 'them' : 'it') + ' and set aside.'});
    const opts = WB.options({isbn:it.isbn, title:it.title, pub:it.pub, list, today:ctx.today, needBy:ctx.needBy || '', set, typed:ctx.typed || {}, usedOk:!!ctx.used});
    opts.filter(o => o.open).forEach(o => out.push(Object.assign({}, o, {lane:'store', floor:t.target, ok:o.margin == null ? null : o.margin >= t.target - 0.001,
      note:(o.note || '') + (ctx.how === 'mail' ? ' Comes to the store, then we mail it.' : '')})));
    // Bookazine ships it straight to the customer (Consumer Direct Fulfillment). Only for mailed orders, only once that
    // account is open, and judged against the lower drop-ship floor.
    if (ctx.how === 'mail' && t.drop.open){
      const cost = list ? Math.round((list * (1 - t.drop.off) + (+t.drop.fee || 0)) * 100) / 100 : null;
      const m = cost != null && list ? (list - cost) / list : null, ar = LO.arrival(ctx.today, t.drop.lead, ctx.needBy || '');
      out.push({lane:'drop', id:'bzdirect', t:'Bookazine ships it to them', cost, margin:m, floor:t.dropFloor, ok:m == null ? null : m >= t.dropFloor - 0.001, at:ar.at, fit:ar.fit, open:true,
        src:Math.round(t.drop.off * 100) + '% off list + $' + (+t.drop.fee).toFixed(2) + ' per order', note:'Never touches the store. Bookazine\'s shipping is passed on at cost.'});
    }
    return out;
  }
  // Best lane: shelf first; then in time; then at or above its floor; then the better margin; then sooner.
  function best(ls){
    const shelf = ls.find(l => l.lane === 'shelf'); if (shelf) return shelf;
    const score = l => (l.fit !== 'late' ? 4 : 0) + (l.ok ? 2 : 0) + (l.cost != null ? 1 : 0);
    return ls.slice().sort((a, b) => score(b) - score(a) || (b.margin || 0) - (a.margin || 0) || String(a.at).localeCompare(String(b.at)))[0] || null;
  }

  // ---------- one dollar amount ----------
  // lines = [{title, qty, list, price?, pick}] (pick = the chosen lane). Price = list unless typed lower; never above list.
  function quote(lines, how, set){
    const rows = lines.map(l => { const list = +l.list || 0, price = +l.price > 0 ? Math.min(+l.price, list || +l.price) : list, q = +l.qty || 1, p = l.pick || {};
      return {title:l.title, qty:q, price, sub:Math.round(price * q * 100) / 100, lane:p.lane, cost:p.cost != null ? p.cost * q : null,
        margin:p.margin, ok:p.ok, at:p.at, t:p.t}; });
    const books = Math.round(rows.reduce((a, r) => a + r.sub, 0) * 100) / 100;
    const mailed = how === 'mail' ? rows.filter(r => r.lane !== 'drop').reduce((a, r) => a + r.qty, 0) : 0;
    const dropped = how === 'mail' ? rows.filter(r => r.lane === 'drop').reduce((a, r) => a + r.qty, 0) : 0;
    const ship = Math.round((shipCost(mailed, set, books) + (dropped ? shipCost(dropped, set, books) : 0)) * 100) / 100;
    const missing = rows.filter(r => !r.price).length;
    const last = rows.map(r => r.at).filter(Boolean).sort().pop() || '';
    const cost = rows.reduce((a, r) => a + (r.cost || 0), 0), keep = Math.round((books - cost) * 100) / 100;
    return {rows, books, ship, total:Math.round((books + ship) * 100) / 100, missing, last, keep, how};
  }
  function words(q, fmtDate){
    if (!q || !q.rows.length || q.missing) return ''; // never a price read out with a book left at $0
    const n = q.rows.reduce((a, r) => a + r.qty, 0), d = q.last ? (fmtDate ? fmtDate(q.last) : q.last) : '';
    const allShelf = q.rows.every(r => r.lane === 'shelf');
    return 'That\'s ' + n + ' book' + (n === 1 ? '' : 's') + ' for $' + q.books.toFixed(2) +
      (q.how === 'mail' ? ', plus $' + q.ship.toFixed(2) + ' to mail ' + (n === 1 ? 'it' : 'them') + ', which is just what the postage costs us' : '') +
      ', plus tax. ' + (allShelf ? 'We have ' + (n === 1 ? 'it' : 'them') + ' right here.' : (q.how === 'mail' ? 'It should reach you' : 'You can pick ' + (n === 1 ? 'it' : 'them') + ' up') + (d ? ' by about ' + d : ' soon') + '.') +
      ' Want me to go ahead?';
  }
  // May this line be ordered without asking the owner? Cost under the limit, at or above its floor, new, priced.
  function autoOk(pick, qty, set){
    const t = settings(set), why = [];
    if (!pick || pick.lane === 'shelf') return {ok:false, why:['Nothing to order.']};
    if (pick.cost == null) why.push('Our cost isn\'t known yet.');
    else if (+t.autoLimit > 0 && pick.cost * (qty || 1) > +t.autoLimit) why.push('Over your $' + (+t.autoLimit).toFixed(2) + ' auto-order limit.');
    if (!(+t.autoLimit > 0)) why.push('Auto-order is off.');
    if (pick.ok === false) why.push('Under your ' + Math.round(pick.floor * 100) + '% floor at list price.');
    if (pick.used) why.push('Used copies need your OK.');
    if (pick.fit === 'late') why.push('Arrives after they need it.');
    return {ok:!why.length, why};
  }

  const api = {DEFAULTS, settings, asks, needBy, delivery, usedOk, contact, read, shipCost, lanes, best, quote, words, autoOk};
  if (isNode){ module.exports = api; return; }
  window.SSTalk = api;

  // ---------- screen ----------
  const A = window.SSApp; if (!A || !LO || !WB) return;
  const {h, head, toast, money, isoDay, uid} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const today = () => isoDay(new Date());
  const pct = m => m == null ? '?' : Math.round(m * 100) + '%';
  const newMode = () => !A.helpLevel || A.helpLevel() !== 'expert';
  const hint = t => newMode() ? h('p',{class:'small muted'}, t) : '';
  const loSet = () => { const s = S(); s.listorders = s.listorders || {}; const m = s.listorders[s.site] = s.listorders[s.site] || {lists:[], set:{target:0.5, channels:{}}};
    m.set = m.set || {target:0.5, channels:{}}; m.set.channels = m.set.channels || {}; return m.set; };
  const talkSet = () => { const st = loSet(); st.talk = st.talk || {}; st.talk.drop = st.talk.drop || {}; return st.talk; };
  const wants = () => { const s = S(); s.wants = s.wants || {}; if (!Array.isArray(s.wants.list)) s.wants.list = []; return s.wants; };
  const waiting = () => { const w = wants(); w.talks = w.talks || []; return w.talks.filter(x => x.site === S().site && x.status === 'waiting'); };
  let cur = null, rec = null;
  // w29 (security): what the customer said (name, phone) is the tapped-in person's; a lock clears it. One picked from
  // the waiting list goes back there.
  document.addEventListener('ss-lock', () => { if (rec){ rec.onresult = rec.onend = null; try { rec.stop(); } catch(e){} rec = null; }
    const w = wants(); if (cur && cur.status === 'new' && (w.talks || []).includes(cur)){ cur.status = 'waiting'; A.save(); } cur = null; });
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  function fresh(){ return {id:uid(), site:S().site, at:new Date().toISOString(), by:A.me(), text:'', books:null, need:{by:'', said:''}, how:'pickup', used:false, who:{name:'', phone:'', email:''}, typed:{}, status:'new'}; }

  function listen(ta, btn, live){
    if (rec){ rec.stop(); return; }
    if (!SR){ ta.focus(); toast('Tap the microphone on your keyboard and talk. It types into the box.'); return; }
    rec = new SR(); rec.continuous = true; rec.interimResults = true; rec.lang = 'en-US';
    const base = ta.value ? ta.value.trim() + ' ' : '';
    let done = '';
    rec.onresult = e => { let interim = ''; for (let i = e.resultIndex; i < e.results.length; i++){ const r = e.results[i]; if (r.isFinal) done += r[0].transcript + ' '; else interim += r[0].transcript; }
      ta.value = (base + done).trim(); live.textContent = interim ? '… ' + interim : ''; cur.text = ta.value; };
    rec.onerror = e => { live.textContent = e.error === 'not-allowed' ? 'The microphone is blocked. Allow it in the browser, or use the keyboard\'s mic.' : 'Listening stopped (' + e.error + ').'; };
    rec.onend = () => { rec = null; btn.textContent = '🎙 Listen'; btn.setAttribute('aria-pressed', 'false'); live.textContent = ''; cur.text = ta.value; A.save(); };
    try { rec.start(); btn.textContent = '■ Stop listening'; btn.setAttribute('aria-pressed', 'true'); } catch(e){ rec = null; toast('Couldn\'t start listening: ' + (e.message || e)); }
  }

  async function lookUp(b){
    if (b.isbn && A.scanner && !A.demo){ try { const r = await A.scanner.lookup(b.isbn); if (r){ b.title = b.title || r.title || ''; if (r.price && !b.list) b.list = +r.price; b.shelf = r.onhand == null ? null : +r.onhand; } } catch(e){} return; }
    if (b.isbn) return;
    b.miss = 'down'; if (navigator.onLine === false) return; // no answer is not the same as no such book
    try { const q = [b.title, b.author].filter(Boolean).join(' ');
      const r = await Promise.race([fetch('https://openlibrary.org/search.json?limit=4&fields=title,author_name,isbn,publisher&q=' + encodeURIComponent(q)), new Promise(res => setTimeout(() => res(null), 8000))]);
      if (!r || !r.ok) return; const d = ((await r.json()).docs || []).find(x => (x.isbn || []).some(i => LO.isbn13(i)));
      b.miss = d ? '' : 'none'; if (!d) return; b.isbn = (d.isbn || []).map(LO.isbn13).filter(Boolean)[0] || ''; b.pub = (d.publisher || [])[0] || ''; b.guess = true;
      if (!b.author && d.author_name) b.author = d.author_name[0];
      if (b.isbn && A.scanner){ const s = await A.scanner.lookup(b.isbn).catch(() => null); if (s){ if (s.price && !b.list) b.list = +s.price; b.shelf = s.onhand == null ? null : +s.onhand; } }
    } catch(e){}
  }

  function view(v){
    v.append(head('Customers · ' + A.site().name, 'Talk it through', 'Keep talking with your customer. Tap Listen, or step away and price it in the back. You get one dollar amount and the words to say.'));
    if (!cur) cur = fresh();
    const d = cur, redraw = () => A.route();
    const ta = h('textarea',{rows:'4',maxlength:'4000','aria-label':'What the customer said',placeholder:'Tap Listen, or type. For example: "Volumes one through three of Chainsaw Man by Christmas, and can you mail them?"'}); ta.value = d.text;
    ta.addEventListener('input', () => { d.text = ta.value; });
    const live = h('p',{class:'small muted','aria-live':'polite'});
    const btn = h('button',{class:'btn',type:'button','aria-pressed':'false'}, '🎙 Listen');
    btn.addEventListener('click', () => listen(ta, btn, live));
    const read1 = () => { d.text = ta.value.trim(); if (!d.text) return toast('Nothing heard yet'); const r = read(d.text, today());
      d.books = r.books.map(b => Object.assign({id:uid(), list:0}, b)); d.need = r.need; d.how = r.how; d.used = r.used;
      d.who = {name:d.who.name || r.who.name, phone:d.who.phone || r.who.phone, email:d.who.email || r.who.email}; d.priced = false; A.save(); redraw(); };
    v.append(h('div',{class:'card grid'}, h('h2',null,'1. Talk'),
      hint('Repeat the order back out loud as you go: "So that\'s volumes one to three, by Christmas, mailed to you." The customer hears you got it right, and the app hears it clearly. Tell them you\'re jotting it down. No audio is saved, only the words.'),
      h('div',{class:'row'}, btn, h('button',{class:'btn quiet',type:'button',onclick:read1},'Price it now'),
        h('button',{class:'btn ghost',type:'button',onclick:() => { d.text = ta.value.trim(); if (!d.text) return toast('Nothing heard yet');
          d.status = 'waiting'; const w = wants(); w.talks = w.talks || []; if (!w.talks.includes(d)) w.talks.unshift(d); A.save(); cur = null; toast('Saved. Open it from any screen in the store.', {mood:'happy'}); redraw(); }},'Price it in the back')),
      ta, live,
      !SR ? hint('This browser can\'t listen on its own. Tap the microphone on your phone\'s keyboard and talk into the box: it does the same thing.') : null));
    const wt = waiting().filter(x => x !== d);
    if (wt.length) v.append(h('div',{class:'card'}, h('h2',null,'Waiting to be priced (' + wt.length + ')'), h('div',{class:'list'}, wt.map(x => h('div',{class:'item'},
      h('span',{class:'small'}, (x.who && x.who.name ? x.who.name + ' · ' : '') + x.text.slice(0, 140) + (x.text.length > 140 ? '…' : '') + ' · ' + (x.by || '') + ' · ' + A.fmtDate(A.dayOf(x.at))),
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:() => { cur = x; x.status = 'new'; A.save(); ta.value = x.text; read1(); }},'Price it'),
        h('button',{class:'btn ghost sm',type:'button',onclick:() => { x.status = 'dropped'; A.save(); redraw(); }},'Remove')))))));
    if (d.books) v.append(heardCard(d, redraw));
    if (d.books && d.books.length && d.priced) v.append(quoteCard(d, redraw));
    if (S().tier === 'owner') v.append(setCard());
  }

  function heardCard(d, redraw){
    const box = h('div',{class:'card grid'}, h('h2',null,'2. What I heard'), hint('Fix anything wrong. The app guesses; you decide.'));
    if (!d.books.length) box.append(h('p',{class:'small'},'No books found in what was said. Add them below.'));
    d.books.forEach(b => {
      const t = h('input',{type:'text',value:b.isbn && !b.title ? b.isbn : b.title,maxlength:'140','aria-label':'Title or ISBN'});
      t.addEventListener('change', () => { const i = LO.isbn13(t.value); if (i){ b.isbn = i; b.heard = b.heard || b.title; b.title = ''; } else { b.title = t.value.trim(); b.isbn = ''; b.guess = false; } d.priced = false; });
      const q = h('input',{type:'number',min:'1',max:'99',value:b.qty || 1,style:'max-width:4.5rem','aria-label':'How many'}); q.addEventListener('change', () => { b.qty = Math.max(1, +q.value || 1); });
      box.append(h('div',{class:'row'}, t, q, h('button',{class:'linkbtn small',type:'button',onclick:() => { d.books.splice(d.books.indexOf(b), 1); redraw(); }},'Remove')));
    });
    box.append(h('button',{class:'btn quiet sm',type:'button',onclick:() => { d.books.push({id:uid(), title:'', isbn:'', qty:1, list:0}); redraw(); }},'+ Add a book'));
    box.append(h('div',{class:'seg',role:'group','aria-label':'Needed by'}, WB.NEED.map(([k, t]) => h('button',{type:'button','aria-pressed':String((d.need.by || '') === WB.needDate(today(), k)),
      onclick:() => { d.need = {by:WB.needDate(today(), k), said:t}; redraw(); }}, t))));
    const dt = h('input',{type:'date',value:d.need.by || '','aria-label':'Needed by date'}); dt.addEventListener('change', () => { d.need = {by:dt.value, said:''}; redraw(); });
    box.append(h('label',{class:'f'}, 'Needed by' + (d.need.said ? ' (heard "' + d.need.said + '")' : ''), dt));
    box.append(h('div',{class:'seg',role:'group','aria-label':'Pickup or mail'}, [['pickup','They pick it up (free)'],['mail','Mail it (postage at cost)']].map(([k, t]) => h('button',{type:'button','aria-pressed':String(d.how === k),onclick:() => { d.how = k; d.priced = false; redraw(); }}, t))));
    const u = h('input',{type:'checkbox',checked:!!d.used}); u.addEventListener('change', () => { d.used = u.checked; d.priced = false; });
    box.append(h('label',{class:'checkrow'}, u, 'They said used is fine (customer orders are new unless they say so)'));
    const nm = h('input',{type:'text',maxlength:'80',value:d.who.name,placeholder:'Name','aria-label':'Customer name'}); nm.addEventListener('change', () => { d.who.name = nm.value.trim(); });
    const ph = h('input',{type:'text',maxlength:'120',value:d.who.phone || d.who.email,placeholder:'Phone or email','aria-label':'Phone or email'}); ph.addEventListener('change', () => { d.who.phone = ph.value.trim(); });
    box.append(h('div',{class:'grid g2'}, nm, ph));
    const st = h('p',{class:'small muted','aria-live':'polite'});
    box.append(st, d.priced && d.books.some(b => !b.isbn && b.miss === 'down') ? h('p',{class:'small',role:'status'},'The title lookup didn\'t answer. Nothing is lost: type the ISBNs or scan them, then tap Look them up again.') : '', h('button',{class:'btn',type:'button',onclick:async e => { if (!d.books.some(b => b.title || b.isbn)) return toast('Add a book first: type its title above'); e.currentTarget.disabled = true; st.textContent = 'Looking up ' + d.books.length + ' book' + (d.books.length === 1 ? '' : 's') + '…';
      await Promise.all(d.books.map(lookUp)); d.priced = true; A.save(); redraw(); }}, d.priced ? 'Look them up again' : 'Price it'));
    return box;
  }

  function quoteCard(d, redraw){
    const set = loSet(), t = settings(set), mgr = isMgr();
    const lines = d.books.map(b => { const ls = b.isbn ? lanes(b, {set, today:today(), needBy:d.need.by, how:d.how, used:d.used, typed:(d.typed[b.id] || {})}) : [];
      const pick = (b.lane && ls.find(l => l.id === b.lane)) || best(ls); return {b, ls, pick, title:b.title || b.heard || b.isbn, qty:b.qty || 1, list:b.list, price:b.price}; });
    const q = quote(lines, d.how, set);
    const box = h('div',{class:'card'}, h('h2',null,'3. The quote'));
    if (!q.missing) box.append(h('p',{style:'font-size:2rem;margin:.2em 0'}, h('b',null, money(q.total)), h('span',{class:'small muted'}, ' plus tax')));
    if (!q.missing) box.append(h('p',{class:'small'}, money(q.books) + ' for the books' + (d.how === 'mail' ? ' + ' + money(q.ship) + ' postage at our cost' : ' · pickup is free')));
    if (q.missing) box.append(h('p',{class:'small'}, h('b',null, q.missing + ' book' + (q.missing === 1 ? ' has' : 's have') + ' no price yet. '), 'Type each list price below (on the back of the book or the publisher\'s page). The words to say and They said yes come back once every book has a price.'));
    lines.forEach(l => {
      const b = l.b, p = l.pick, row = h('div',{class:'item'}, h('b',null, (l.qty > 1 ? l.qty + ' × ' : '') + (l.title || 'Untitled')), b.guess ? h('span',{class:'chip amber'},'Check the edition') : null);
      const li = h('input',{type:'number',step:'0.01',min:'0',value:b.list ? (+b.list).toFixed(2) : '',style:'max-width:7rem','aria-label':'List price for ' + l.title}); li.addEventListener('change', () => { b.list = +li.value || 0; redraw(); });
      const lp = h('label',{class:'f small'},'List price ($)', li);
      if (!b.isbn) row.append(h('span',{class:'small'}, b.miss === 'down' ? 'Title lookup isn\'t answering right now (no internet, or the book site is down). Type the ISBN in step 2 or scan it, and type the list price below.' : 'Not found. Type the ISBN in step 2, or scan it.'), lp);
      else {
        row.append(h('span',{class:'small'}, [b.isbn, p ? p.t : 'no source open', p && p.at ? (p.lane === 'shelf' ? 'today' : 'about ' + A.fmtDate(p.at)) : '', p && p.fit === 'late' ? 'too late for their date' : '',
          mgr && p && p.cost != null ? 'cost ' + money(p.cost) + ' · margin ' + pct(p.margin) + (p.ok === false ? ' (under your ' + pct(p.floor) + ' floor)' : '') : ''].filter(Boolean).join(' · ')));
        row.append(lp);
        if (p && p.lane === 'store' && (p.typeIt || p.quote)){ const k = p.id, tp = d.typed[b.id] = d.typed[b.id] || {};
          const ci = h('input',{type:'number',step:'0.01',min:'0',value:tp[k] != null ? tp[k] : '',style:'max-width:7rem','aria-label':p.t + ' cost'}); ci.addEventListener('change', () => { if (ci.value === '') delete tp[k]; else tp[k] = +ci.value; redraw(); });
          if (mgr) row.append(h('label',{class:'f small'},'Our cost there ($)', ci)); }
        if (mgr && l.ls.length > 1){ const sel = h('select',{'aria-label':'Lane for ' + l.title}, l.ls.map(x => h('option',{value:x.id,selected:x === p}, ({shelf:'Shelf', store:'To the store', drop:'Drop-ship'})[x.lane] + ': ' + x.t + (x.margin != null ? ' (' + pct(x.margin) + ')' : ''))));
          sel.addEventListener('change', () => { b.lane = sel.value; redraw(); }); row.append(h('label',{class:'f small'},'Get it from', sel)); }
      }
      box.append(row);
    });
    if (mgr && !q.missing) box.append(h('p',{class:'small muted'}, 'You keep about ' + money(q.keep) + ' before card fees. Store lanes aim for ' + pct(t.target) + ', drop-ship for ' + pct(t.dropFloor) + '. Prices stay at list.'));
    if (!q.missing) box.append(h('div',{class:'card soft'}, h('h3',null,'Say this'), h('p',{style:'font-size:1.15rem'}, '“' + words(q, A.fmtDate) + '”')));
    const why = h('div',{class:'seg',role:'group','aria-label':'Why they said no'}, Object.entries(WB.REASONS).map(([k, tx]) => h('button',{type:'button',onclick:() => done(d, lines, 'declined', k)}, tx)));
    box.append(h('div',{class:'row'}, q.missing ? null : h('button',{class:'btn',type:'button',onclick:() => done(d, lines, 'yes')},'They said yes'),
      h('button',{class:'btn ghost',type:'button',onclick:() => { d.no = !d.no; redraw(); }},'They said no')));
    if (d.no) box.append(h('p',{class:'small'},'Why? One tap.'), why);
    return box;
  }

  // Yes: one customer request per book. Under the limit and at the floor (owner or manager at the counter): straight to the
  // order list. Everyone else's, and anything over: waits for the owner's OK on "Order a book for a customer".
  function done(d, lines, status, reason){
    const list = wants().list, set = loSet(); let auto = 0, wait = 0, shelf = 0;
    lines.filter(l => l.b.isbn || l.title).forEach(l => {
      const p = l.pick, price = +l.price || +l.list || 0;
      const x = {id:uid(), site:S().site, at:new Date().toISOString(), by:A.me(), via:'talk it through', text:d.text.slice(0, 600), name:d.who.name, contact:d.who.phone || d.who.email || '',
        status:status === 'declined' ? 'declined' : 'request', why:status === 'declined' ? reason : '', title:l.title, author:l.b.author || '', isbn:l.b.isbn, pub:l.b.pub || '', list:+l.list || 0, price,
        qty:l.qty, needBy:d.need.by || '', how:d.how, talk:d.id,
        pick:p ? {id:p.id, t:p.t, cost:p.cost, margin:p.margin, at:p.at, lane:p.lane, used:!!p.used} : null,
        seen:l.ls.map(y => ({id:y.id, t:y.t, cost:y.cost, at:y.at}))};
      if (status !== 'declined' && p && p.lane === 'shelf'){ x.status = 'shelf'; shelf++; list.unshift(x); return; }
      list.unshift(x);
      if (status === 'declined') return;
      const a = autoOk(p, l.qty, set);
      if (isMgr() && a.ok && WB.approve){ WB.approve(x, false, true); x.auto = true; auto++; } else { x.waitWhy = a.why; wait++; }
    });
    d.status = status === 'declined' ? 'declined' : 'done'; cur = null; A.save();
    toast(status === 'declined' ? 'Saved as a no: ' + WB.REASONS[reason] : [shelf ? shelf + ' to pull from the shelf' : '', auto ? auto + ' on the order list' : '', wait ? wait + ' waiting for the owner\'s OK' : ''].filter(Boolean).join(' · ') || 'Saved', {mood:status === 'declined' ? 'worried' : 'celebrating'});
    A.route();
  }

  function setCard(){
    const t = settings(loSet()), raw = talkSet();
    const box = h('details',{class:'card soft'}, h('summary',null,'Your rules: drop-ship floor ' + pct(t.dropFloor) + ', auto-order up to ' + money(+t.autoLimit || 0) + ', postage at cost'));
    const num = (obj, k, lbl, step, show, back, note) => { const i = h('input',{type:'number',min:'0',step:step || '1',value:show(),style:'max-width:7rem','aria-label':lbl});
      i.addEventListener('change', () => { obj[k] = back(+i.value || 0); A.save(); }); return h('label',{class:'f small'}, lbl, i, note ? h('span',{class:'muted'}, ' ' + note) : null); };
    box.append(
      hint('Books coming to the store use your usual margin target. Books shipped straight to the customer can go lower, down to the drop-ship floor. Prices never go above list.'),
      h('div',{class:'row'},
        num(raw, 'dropFloor', 'Drop-ship floor (%)', '1', () => Math.round(t.dropFloor * 100), v => v / 100),
        num(raw, 'autoLimit', 'Auto-order up to ($ our cost)', '5', () => t.autoLimit, v => v, '0 = always ask me')),
      h('p',{class:'small muted'},'Postage the customer pays only when it\'s mailed (pickup is free). Set your real rate:'),
      h('div',{class:'row'},
        num(raw, 'shipFirst', 'First pound ($)', '0.01', () => t.shipFirst, v => v),
        num(raw, 'shipExtraLb', 'Each extra pound ($)', '0.01', () => t.shipExtraLb, v => v),
        num(raw, 'mailer', 'Mailer ($)', '0.01', () => t.mailer, v => v),
        num(raw, 'freeShipOver', 'Free postage over ($)', '1', () => t.freeShipOver, v => v, '0 = never')));
    const op = h('input',{type:'checkbox',checked:!!t.drop.open}); op.addEventListener('change', () => { raw.drop.open = op.checked; A.save(); A.route(); });
    box.append(h('h3',null,'Bookazine ships to the customer'),
      h('label',{class:'checkrow'}, op, 'My Bookazine account is open with Consumer Direct shipping'),
      h('div',{class:'row'},
        num(raw.drop, 'off', 'Their discount (%)', '1', () => Math.round(t.drop.off * 100), v => v / 100),
        num(raw.drop, 'fee', 'Fee per order ($)', '0.01', () => t.drop.fee, v => v),
        num(raw.drop, 'lead', 'Days to the customer', '1', () => t.drop.lead, v => v)),
      hint('Until Bookazine sends its terms, these are guesses (40% off, $1 per order). Type theirs when you have them.'));
    return box;
  }

  A.register({id:'talkorder', name:'Talk it through', what:'Keep talking with a customer while the app listens (or step away and price it in the back). It picks out the books, when they need them, pickup or mail, then the best way to get each one and one dollar amount to say.', tiers:['staff','lead','manager','owner'],
    views:{talk:{t:'Talk it through', ic:'🎙', render:view, area:'stock', group:'Ordering'}}});
  if (A.addScreenTips) A.addScreenTips({talk:'Tap Listen and keep talking with the customer, repeating the order back. Or tap "Price it in the back" and step away. Check what it heard, tap Price it, and read them the amount.'});
  if (window.SSAreas && SSAreas.needs) SSAreas.needs.push(() => { const n = waiting().length;
    return n ? [{t:n + ' customer order' + (n === 1 ? '' : 's') + ' waiting to be priced', href:'#/talk', area:'stock'}] : []; });
})();
