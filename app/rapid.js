// "Rapid intake" (#/rapid): price a box of used books hands free, one after another, into the sticker pile.
// Christian, Dec 19 2026: "Can we design a way to wear smart glasses that look at the products as you're kind of just
// rifling through them and get enough of the information, or tell you to like flip it over, like they do with the bank
// cards?" and "the biggest time sink for me ... is picking up those things and scanning them all in and typing them all in."
// Design: https://claude.ai/artifact/5BVnZ9kSiA1FQEEgWBeeeH (phase 1: any camera the browser can open, glasses later).
//
// The loop, one book at a time:
//   1. The camera watches for a barcode (free, on the device, no AI). An ISBN is found in about a second.
//   2. No barcode? The app coaches, like a bank-card scan: "Flip it over", then "Open to the copyright page", then it
//      snaps one sharp still and the photo reader (doc-import mode "book") reads the title, year, printing line and any
//      printed ISBN. A UPC on an old mass-market paperback is a store code, not the ISBN: it says so.
//   3. You say the condition ("very good"), it says the price and the reason (the shared rules in lib/bookprice.js, via
//      Price a stack), plus one fact only when it helps sell or price the book, each with where it came from.
//   4. "Yes" puts it in the Price used books sticker pile; "rare" sends it to Old and rare books; "skip" or "donate" moves on.
//   5. Finish the pile: what you paid for the box is split across the books as their cost. Stickers and Shopify happen in
//      Price used books, as before (a manager or the owner sends them).
// Voice is optional (big buttons do everything). Nothing goes to Shopify from this screen.
// Data: S().rapid[site] = {set, pile:{id, paid, at, ids:[line ids]}, log}.
(function(){
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const UB = isNode ? require('./usedin.js') : window.SSUsed;
  const ST = isNode ? require('./stack.js') : window.SSStack;
  const BP = isNode ? require('./lib/bookprice.js') : window.SSBookPrice;
  // flipAfter / pageAfter / snapAfter: seconds without a barcode before each coaching step.
  const DEF_SET = {flipAfter:3, pageAfter:7, snapAfter:11, autoSnap:true, talk:true, listen:true, cond:'', minMargin:0.5};

  // ---------- what you say (pure) ----------
  const WORDS = {zero:0, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, thirteen:13, fourteen:14,
    fifteen:15, sixteen:16, seventeen:17, eighteen:18, nineteen:19, twenty:20, thirty:30, forty:40, fifty:50, sixty:60, seventy:70, eighty:80, ninety:90, hundred:100};
  // "five" 5, "twenty five" 25, "7.50" 7.5, "seven fifty" 7.5, "a hundred" 100, "five and a half" 5.5
  function numberIn(s){
    s = String(s || '').toLowerCase().replace(/\$/g, ' ').replace(/-/g, ' ');
    const d = /(\d+(?:\.\d{1,2})?)/.exec(s); if (d) return +d[1];
    const w = s.split(/\s+/).filter(Boolean); let total = 0, cur = 0, seen = false, cents = null;
    for (let i = 0; i < w.length; i++){
      const x = w[i];
      if (x === 'a' && w[i + 1] === 'hundred'){ cur = 1; continue; }
      if (x === 'half' && seen){ cur += 0.5; continue; }
      if (WORDS[x] == null) continue;
      const v = WORDS[x]; seen = true;
      if (v === 100){ cur = (cur || 1) * 100; continue; }
      // "seven fifty" = 7.50, "ten fifty" = 10.50: a tens word straight after a whole number, with no "dollars" between
      if (cur > 0 && cur < 100 && v >= 10 && cents === null && !/dollar/.test(w[i - 1] || '')){ cents = v; continue; }
      if (cents !== null && v < 10){ cents += v; continue; }
      cur += v;
    }
    total += cur; if (!seen) return null;
    return cents !== null ? total + cents / 100 : total;
  }
  const COND_SAY = [['L', /\b(like new|as new|mint|brand new|unread)\b/], ['V', /\b(very good|v g|vg)\b/], ['F', /\b(fair|worn|beat up)\b/],
    ['R', /\b(rough|reading copy|poor|bad shape)\b/], ['G', /\b(good)\b/]];
  // -> {cond, act, price, format, paid, title}
  function parseSay(text){
    const t = ' ' + String(text || '').toLowerCase().replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim() + ' ', o = {};
    // "sounds good", "good to go", "all good" mean yes, not the condition Good
    const tc = t.replace(/\b(sounds good|good to go|all good|that's good|thats good|good job|good one)\b/g, ' yes ');
    for (const [c, re] of COND_SAY) if (re.test(tc)){ o.cond = c; break; }
    if (/\b(hard ?cover|hardback)\b/.test(t)) o.format = 'hardcover';
    else if (/\b(paperback|soft ?cover|mass market)\b/.test(t)) o.format = 'paperback';
    let m = /\b(?:bought|paid)(?: it| them| the box| the lot)? for (.+)$/.exec(t); if (m){ const n = numberIn(m[1]); if (n != null) o.paid = n; }
    m = /\b(?:make it|price it|set it|price|call it)(?: at| to)? (.+?)(?: dollars| bucks)?\s*$/.exec(t);
    if (m && o.paid == null){ const n = numberIn(m[1]); if (n != null && n > 0) o.price = n; }
    m = /\b(?:title|it's called|its called|the title is) (.+)$/.exec(t); if (m) o.title = m[1].trim();
    if (/\b(stop intake|stop listening|i'm done|im done|finish( the)? (pile|box))\b/.test(t)) o.act = 'stop';
    else if (/\b(undo|take it back|wrong one)\b/.test(t)) o.act = 'undo';
    else if (/\b(rare|special|old and rare|closer look|set it aside)\b/.test(t)) o.act = 'rare';
    else if (/\b(donate|donation|recycle|toss)\b/.test(t)) o.act = 'donate';
    else if (/\b(skip|next|pass|no thanks|nope|no)\b/.test(t) && !o.cond) o.act = 'skip';
    else if (/\b(snap|take (a|the) (photo|picture)|copyright|read it|photo)\b/.test(t)) o.act = 'snap';
    else if (/\b(go on|resume|continue|keep going|unpause|carry on)\b/.test(t)) o.act = 'resume';
    else if (/\b(pause|hold on|wait)\b/.test(t)) o.act = 'pause';
    else if (/\b(yes|yeah|yep|add it|keep it|keep|ok|okay|sure|do it|sticker it)\b/.test(tc)) o.act = 'yes';
    return o;
  }

  // Is what the microphone heard just the app's own voice coming back? (most of its words were in the last spoken line)
  function isEcho(heardText, saidText){
    const W = x => String(x || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
    const h = W(heardText), s = new Set(W(saidText)); if (!h.length || !s.size) return false;
    return h.filter(w => s.has(w)).length / h.length >= 0.6;
  }

  // ---------- coaching, like a bank-card scan (pure) ----------
  // Seconds since this book started without a barcode -> the next thing to say, once each.
  function coach(secs, said, set){
    set = Object.assign({}, DEF_SET, set || {}); said = said || {};
    if (secs >= set.snapAfter && !said.snap) return {step:'snap', say:set.autoSnap ? 'Hold still. Reading it.' : 'Say snap, or tap Snap, and I\'ll read it.'};
    if (secs >= set.pageAfter && !said.page) return {step:'page', say:'No barcode. Open to the copyright page and hold it up.'};
    if (secs >= set.flipAfter && !said.flip) return {step:'flip', say:'Flip it over.'};
    return null;
  }
  // A code from the camera -> what it is
  function codeKind(code){
    const c = String(code || '').replace(/[\s-]/g, '').toUpperCase();
    const ours = UB.parseCode(c); if (ours) return {kind:'ours', ours};
    const isbn = UB.isbn13(c.slice(0, 13)); if (isbn) return {kind:'isbn', isbn, raw:c};
    if (/^\d{12}$/.test(c) || /^0\d{12}$/.test(c)) return {kind:'upc', raw:c};
    return {kind:'other', raw:c};
  }
  // What the reader saw on a still -> the next coaching line (null when it has enough)
  function afterRead(d){
    if (!d || !d.title) return d && d.side === 'copyright' ? 'I can see the copyright page but can\'t read a title. Show me the front cover.' : 'I couldn\'t read that. Hold it closer, in good light, and say snap.';
    if (d.isbn) return null;
    if (d.sure === 'low') return d.side === 'copyright' ? 'Hard to read. Tilt it toward the light and say snap.' : 'Not sure of the title. Open to the copyright page and say snap.';
    return null;
  }

  // ---------- the price and the one fact worth saying (pure) ----------
  // b: {list, year, isbn, isbnRaw, cond, manual, store:{price, available}}, o: {used, intake, set, costEach}
  function priceFor(b, o){
    o = o || {};
    const p = ST.priceOf({year:b.year, isbnRaw:b.isbnRaw || '', isbn:b.isbn || '', list:b.list || null, cond:b.cond || 'G', manual:b.manual || null}, {used:o.used, intake:o.intake});
    const m = o.costEach > 0 ? BP.marginCheck(p.price, o.costEach, (o.set && o.set.minMargin != null) ? o.set.minMargin : DEF_SET.minMargin) : null;
    return Object.assign({}, p, {margin:m});
  }
  // The one fact (at most) worth saying out loud, with where it came from. Only facts the app can stand behind.
  function factsFor(b, nowYear){
    nowYear = nowYear || new Date().getFullYear();
    const F = [], y = parseInt(b.year, 10), first = parseInt(b.firstYear, 10);
    const nl = String(b.numberLine || '').match(/\d+/g);
    if (nl && nl.length >= 3){ const low = Math.min.apply(null, nl.map(Number));
      if (low === 1) F.push({t:'The number line goes down to 1: likely a first printing. Check sold prices before you price it.', src:'copyright page', check:true});
      else F.push({t:'Printing ' + low + ' (lowest number in the number line), so not a first printing.', src:'copyright page'}); }
    if (/book club/i.test(b.edition || '')) F.push({t:'Book club edition: these usually sell for less than the trade edition.', src:'printed on the book'});
    if (/first edition|first printing/i.test(b.edition || '') && !(nl && nl.length >= 3)) F.push({t:'It says first edition. Check the number line and sold prices before you price it.', src:'printed on the book', check:true});
    if (b.store && +b.store.available > 0) F.push({t:'We already have ' + b.store.available + ' on the shelf' + (b.store.price > 0 ? ' at $' + (+b.store.price).toFixed(2) : '') + '.', src:'Shopify'});
    if (y > 0 && first > 0 && first < y - 2) F.push({t:'First published ' + first + '; this copy is from ' + y + ', a later printing.', src:'Open Library'});
    if (y > 0 && nowYear - y >= 20) F.push({t:'From ' + y + ', ' + (nowYear - y) + ' years old: it counts as vintage on Etsy.', src:b.yearFrom || 'the book'});
    return F;
  }
  // A one-line selling hook for a post or a live sale. Plain facts only.
  function hookFor(b, price, store){
    const c = UB.condOf ? UB.condOf(b.cond) : null;
    return [b.title + (b.author ? ' by ' + b.author : '') + (b.year ? ' (' + b.year + ')' : ''), c ? c.t.toLowerCase() + ' condition' : '', price > 0 ? '$' + (+price).toFixed(2) : '', store ? 'at ' + store : ''].filter(Boolean).join(', ') + '.';
  }
  // Into the Price used books pile, merged with the same sticker code. u: S().usedin[site]. Returns the line.
  function toPile(u, b, price, tiers, who, now){
    u.lines = u.lines || [];
    const base = {qty:1, status:'pile', by:who || '', at:now || new Date().toISOString(), printed:0, from:'rapid'};
    if (b.isbn){
      const code = UB.usedCode(b.isbn, b.cond || 'G'), same = u.lines.find(x => x.status === 'pile' && x.code === code);
      if (same){ same.qty += 1; return same; }
      const l = Object.assign({id:b.id, kind:'used', code, isbn:b.isbn, title:b.title, author:b.author || '', list:b.list || null, cond:b.cond || 'G', price:+(+price).toFixed(2), cost:null,
        look:[], lookWhy:'', basis:b.why || '', hook:b.hook || ''}, base);
      u.lines.unshift(l); return l;
    }
    const tp = ST.tierFor(price, tiers), code = UB.tierCode(tp), same = u.lines.find(x => x.status === 'pile' && x.code === code);
    if (same){ same.qty += 1; return same; }
    const l = Object.assign({id:b.id, kind:'tier', code, title:'Used book $' + tp, price:tp}, base);
    u.lines.unshift(l); return l;
  }
  // What you paid for the box, split evenly over the copies THIS box added. entries: [{line, added}]. A line that already
  // had copies from before keeps a weighted cost (or this box's cost when the old copies had none).
  function splitCost(paid, entries){
    const n = entries.reduce((a, e) => a + (+e.added || 0), 0); if (!(paid > 0) || !n) return 0;
    const each = Math.round(paid / n * 100) / 100;
    entries.forEach(e => { const l = e.line, add = +e.added || 0; if (!l || !add) return;
      const old = Math.max(0, (+l.qty || 0) - add);
      l.cost = old && l.cost != null && l.cost !== '' ? Math.round((+l.cost * old + each * add) / (old + add) * 100) / 100 : each; });
    return each;
  }

  const api = {DEF_SET, numberIn, parseSay, isEcho, coach, codeKind, afterRead, priceFor, factsFor, hookFor, toPile, splitCost};
  if (isNode){ module.exports = api; return; }
  window.SSRapid = api;

  // =====================================================================================================================
  // The screen
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, money, uid} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const newMode = () => !A.helpLevel || A.helpLevel() !== 'expert';
  const hint = t => newMode() ? h('p',{class:'small muted'}, t) : '';
  const live = () => !A.demo && !!A.sb;
  function M(){ const s = S(); s.rapid = s.rapid || {}; const m = s.rapid[s.site] = s.rapid[s.site] || {}; m.set = Object.assign({}, DEF_SET, m.set || {});
    m.pile = m.pile || newPile(); m.pile.qty = m.pile.qty || {}; m.log = m.log || []; return m; }
  const newPile = () => ({id:uid(), paid:0, at:new Date().toISOString(), qty:{}});
  function U(){ const s = S(); s.usedin = s.usedin || {}; const u = s.usedin[s.site] = s.usedin[s.site] || {}; u.lines = u.lines || []; return u; }
  const usedSet = () => { const u = (S().usedin || {})[S().site]; return Object.assign({}, UB.DEF_SET, u && u.set || {}); };
  const intakeSet = () => { const i = (S().intake || {})[S().site]; return Object.assign({discount:0.2, soldWeight:2}, i && i.set || {}); };
  // pile.qty: {line id: copies this box added}. Lines can be shared with books stickered earlier.
  const pileEntries = () => { const q = M().pile.qty; return U().lines.filter(l => q[l.id] > 0).map(l => ({line:l, added:q[l.id]})); };
  const pileCount = () => pileEntries().reduce((a, e) => a + e.added, 0);
  const costEach = () => { const p = M().pile, n = pileCount() + (cur && !cur.done ? 1 : 0); return p.paid > 0 && n ? p.paid / n : 0; };

  // ---------- the run: camera, voice, coaching ----------
  let run = null;   // {stream, video, det, on, started, said:{}, busy}
  let cur = null;   // the book in hand: {id, title, author, year, isbn, isbnRaw, list, cond, store, from, facts, ...}
  let status = '';  // one line, also read aloud
  let heard = '';   // what the microphone last heard
  let rec = null, speaking = false, speakingUntil = 0, sayTok = 0, lastSaid = '', lastSaidAt = 0, starting = false;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  function say(t, o){
    status = t; paint();
    if (!M().set.talk || !window.speechSynthesis || !t) return;
    if (t === lastSaid && !(o && o.again)) return; lastSaid = t;
    lastSaidAt = Date.now();
    // The microphone ignores anything heard while the app talks and for a moment after (the echo), and anything that is
    // mostly the app's own last line (final results can arrive after the speech ends).
    try { const tok = ++sayTok; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t.replace(/\$(\d+)\.00\b/g, '$$$1')); u.rate = 1.08;
      speaking = true; u.onend = u.onerror = () => { if (tok !== sayTok) return; speaking = false; speakingUntil = Date.now() + 1200; }; speechSynthesis.speak(u); } catch(e){ speaking = false; }
  }
  function beep(ok){ if (A.scanner && A.scanner.beep) A.scanner.beep(ok); }

  async function cameras(){
    try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); } catch(e){ return []; }
  }
  async function start(){
    if (run || starting) return;
    starting = true;
    try { await start1(); } finally { starting = false; }
  }
  async function start1(){
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ toast('This browser can\'t open the camera. Use Price used books with a scanner instead.', {mood:'worried'}); return; }
    const det = A.scanner && A.scanner.detector ? await A.scanner.detector() : null;
    if (!det){ toast('The barcode reader couldn\'t load on this device. You can still Snap each book.', {mood:'thinking'}); }
    let camId = ''; try { camId = localStorage.getItem('ss-rapid-cam') || ''; } catch(e){}
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({audio:false, video:camId ? {deviceId:{exact:camId}, width:{ideal:1920}} : {facingMode:'environment', width:{ideal:1920}}});
    } catch(e){
      if (camId){ try { localStorage.removeItem('ss-rapid-cam'); } catch(x){} return start1(); }
      toast(/NotAllowed|Permission/i.test(e.name + e.message) ? 'Camera permission was not given. Allow the camera for this site, then tap Start.' : 'No camera found. Plug in a webcam or use a phone.', {mood:'worried'}); return;
    }
    const video = h('video',{playsinline:'', muted:'', class:'camview', 'aria-label':'Camera view', style:'width:100%;max-height:52vh;object-fit:cover;border-radius:12px;background:#111'});
    video.muted = true; video.srcObject = stream; try { await video.play(); } catch(e){}
    run = {stream, video, det, on:true, started:Date.now(), said:{}, busy:false, last:'', lastAt:0};
    nextBook(true);
    if (M().set.listen) listen();
    loop();
  }
  function stop(){
    if (!run) return; run.on = false; run.stream.getTracks().forEach(t => t.stop()); run = null;
    if (rec){ try { rec.onend = null; rec.stop(); } catch(e){} rec = null; }
    try { window.speechSynthesis && speechSynthesis.cancel(); } catch(e){}
    status = ''; A.route();
  }
  async function loop(){
    const r = run;
    while (r.on && run === r){
      if (!document.body.contains(r.video)){ const slot = document.getElementById('rp-cam'); if (slot) slot.replaceChildren(r.video); else { stop(); return; } }
      if (!r.busy && cur && !cur.found && !r.paused){
        if (r.det){
          try { const f = await r.det.detect(r.video);
            if (f[0]){ const v = f[0].rawValue; if (v !== r.last || Date.now() - r.lastAt > 4000){ r.last = v; r.lastAt = Date.now(); onCode(v); } } } catch(e){}
        }
        const c = coach((Date.now() - r.started) / 1000, r.said, M().set);
        if (c){ r.said[c.step] = true;
          if (c.step === 'snap' && cur.snaps >= 2) say('Say snap when it\'s ready, or type the title below.');
          else { say(c.say); if (c.step === 'snap' && M().set.autoSnap) snap(); } }
      }
      await new Promise(res => setTimeout(res, 140));
    }
  }
  function nextBook(first){
    cur = {id:uid(), found:false, looking:false, snaps:0, cond:M().set.cond || '', at:new Date().toISOString()};
    if (run){ run.started = Date.now(); run.said = {}; run.last = ''; }
    say(first ? 'Ready. Hold up the first book, barcode toward the camera.' : 'Next book.');
  }

  // a barcode came in (camera, a paired scanner, or typed)
  async function onCode(raw){
    if (!cur || cur.found) return;
    const k = codeKind(raw);
    if (k.kind === 'ours'){ beep(false); say('That one already has our sticker' + (k.ours.price ? ', $' + k.ours.price : '') + '. Next book.'); if (run) run.started = Date.now(); return; }
    if (k.kind === 'upc'){ beep(false); say('That\'s a store code, not the ISBN. Open the front cover, or show the copyright page.'); if (run){ run.said.flip = true; } return; }
    if (k.kind !== 'isbn'){ beep(false); say('That isn\'t a book barcode. Flip it over.'); return; }
    beep(true); cur.found = true; cur.isbn = k.isbn; cur.isbnRaw = k.raw.slice(0, 13); cur.list = UB.addonPrice(k.raw) || null; cur.from = 'barcode';
    await identify({code:k.isbn, raw:k.raw, how:'scan'});
  }
  // a still from the live camera -> the photo reader
  async function snap(){
    const b = cur;
    if (!b || b.found || (run && run.busy)) return;
    if (!live()){ say('Reading photos needs the live app. Type the title below.'); return; }
    const img = still(); if (!img){ say('No picture yet. Start the camera first.'); return; }
    b.snaps = (b.snaps || 0) + 1;
    const r = run; if (r){ r.busy = true; r.said.snap = true; }
    status = 'Reading the photo…'; paint();
    try {
      const {data, error} = await A.sb.functions.invoke('doc-import', {body:{mode:'book', image:img}});
      if (error) await A.fnThrow('doc-import', error, null, {busy:'The reader is busy. Try again in a minute.', limit:'That\'s today\'s photo limit for this login.', 'too-long':'Hold the book a little farther away.'});
      if (data && data.error) throw new Error(data.hint || data.error);
      if (r) r.busy = false;
      await takeRead(data, b);
    } catch(e){ if (cur === b) say(e.message || 'The photo couldn\'t be read. Type the title below.'); }
    if (r) r.busy = false;
  }
  function still(){
    if (!run || !run.video.videoWidth) return null;
    const v = run.video, sc = Math.min(1, 1800 / Math.max(v.videoWidth, v.videoHeight)), cv = document.createElement('canvas');
    cv.width = Math.round(v.videoWidth * sc); cv.height = Math.round(v.videoHeight * sc);
    cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height); return cv.toDataURL('image/jpeg', 0.85);
  }
  async function takeRead(d, b){
    if (!cur) nextBook();
    if (b && (cur !== b || b.found)) return; // the person moved on, or a barcode found it first
    const next = afterRead(d);
    if (next && !(d && d.title && d.sure !== 'low')){ say(next); if (run){ run.started = Date.now() - M().set.pageAfter * 1000; run.said = {flip:true, page:true}; } return; }
    Object.assign(cur, {found:true, from:'photo', seen:d.seen || '', sure:d.sure || '', side:d.side || '', numberLine:d.number_line || '', edition:d.edition || '', publisher:d.publisher || ''});
    if (d.year){ cur.year = d.year; cur.yearFrom = 'copyright page'; }
    if (d.printed_price > 0) cur.list = +d.printed_price;
    const isbn = UB.isbn13(d.isbn);
    if (isbn){ cur.isbn = isbn; cur.isbnRaw = String(d.isbn).replace(/[\s-]/g, ''); }
    await identify({code:isbn || '', raw:d.isbn || '', title:d.title, author:d.author, year:d.year, edition:d.edition, printed:d.printed_price, seen:d.seen, sure:d.sure, how:'photo'});
  }
  A.rapidTakeRead = takeRead; // the test feeds a reader answer through the same path
  A.rapidCode = raw => { if (!cur) nextBook(); return onCode(raw); }; // and a barcode

  // who it is: our Shopify count + price (live), the catalog's cover price, Open Library's first year
  async function identify(q){
    const b = cur; b.looking = true; status = 'Looking it up…'; paint();
    let r = null;
    try { r = A.priceLookFind ? await A.priceLookFind(q) : null; } catch(e){}
    if (cur !== b){ b.looking = false; return; }
    if (r){
      const rt = /^Not found/.test(r.title || '') ? '' : r.title;
      b.title = b.title || q.title || rt || ''; b.author = b.author || q.author || r.author || '';
      if (q.code){ // only an exact code says which edition: a title match could be any printing
        if (!b.year && r.year){ b.year = r.year; b.yearFrom = b.yearFrom || 'the catalog'; }
        if (r.firstYear) b.firstYear = r.firstYear;
        if (!b.list && r.list > 0 && r.listFrom !== 'typed') b.list = +r.list; b.store = r.store || null; b.isbn = b.isbn || r.isbn || ''; b.publisher = b.publisher || r.publisher || '';
      }
    } else { b.title = b.title || q.title || ''; b.author = b.author || q.author || ''; }
    if (b.isbn && !b.firstYear){ try { const res = await Promise.race([fetch('https://openlibrary.org/search.json?limit=1&fields=first_publish_year&isbn=' + b.isbn), new Promise(x => setTimeout(() => x(null), 5000))]);
      const j = res && res.ok ? await res.json() : null, d = j && j.docs && j.docs[0]; if (d && d.first_publish_year) b.firstYear = d.first_publish_year; } catch(e){} }
    b.looking = false;
    if (cur !== b) return;
    if (!b.title) b.title = b.isbn ? 'Unknown book (ISBN ' + (b.isbnRaw || b.isbn) + ')' : 'Unknown book';
    b.facts = factsFor(b);
    sayBook();
  }
  function priced(){ return priceFor(cur, {used:usedSet(), intake:intakeSet(), set:M().set, costEach:costEach()}); }
  function short(t){ t = String(t || '').split(/[:(]/)[0].trim(); return t.length > 48 ? t.slice(0, 45) + '…' : t; }
  function sayBook(){
    if (!cur || !cur.found) return;
    if (!cur.cond){ say(short(cur.title) + '. Condition?'); return; }
    const p = priced(), f = (cur.facts || [])[0];
    say(short(cur.title) + ', ' + UB.condOf(cur.cond).t.toLowerCase() + ', $' + p.price.toFixed(2) + '.' + (p.check ? ' Older book: check sold prices.' : '') + (f && !p.check ? ' ' + f.t : '') + ' Yes?');
  }

  // what to do with the book in hand
  function act(o){
    if (o.paid != null){ M().pile.paid = o.paid; A.save(); say('Got it: this box cost $' + o.paid + '.'); }
    if (o.act === 'stop'){ finish(); return; }
    if (o.act === 'pause' || o.act === 'resume'){ if (!run) return; run.paused = o.act === 'pause' ? true : false; if (!run.paused){ run.started = Date.now(); run.said = {}; }
      say(run.paused ? 'Paused. Say go on, or tap Resume.' : 'Going on.'); A.route(); return; }
    if (o.act === 'undo'){ undo(); return; }
    if (!cur) return;
    if (o.title && !cur.found){ cur.found = true; cur.from = 'said'; identify({title:o.title, how:'typed'}); return; }
    if (o.format) cur.format = o.format;
    if (o.price > 0) cur.manual = o.price;
    if (o.cond){ cur.cond = o.cond; if (!o.act) { sayBook(); A.save(); return; } }
    if (o.act === 'snap'){ snap(); return; }
    if (o.act === 'skip' || o.act === 'donate'){ log(o.act); nextBook(); return; }
    if (o.act === 'rare'){ rare(); return; }
    if (o.act === 'yes'){ keep(); return; }
    if (o.price > 0 && cur.found) sayBook();
  }
  function keep(){
    if (!cur || !cur.found){ say('Show me the book first.'); return; }
    if (cur.looking){ say('One second, still looking it up.'); return; }
    if (!cur.cond){ say('What condition? Like new, very good, good, fair or rough.'); return; }
    const p = priced(); cur.why = p.why; cur.hook = hookFor(cur, p.price, A.site().name);
    const l = toPile(U(), cur, p.price, usedSet().tiers, A.me()), q = M().pile.qty;
    q[l.id] = (q[l.id] || 0) + 1;
    log('kept', p.price, l.id); beep(true); A.save();
    nextBook();
  }
  function rare(){
    if (!cur || !cur.found){ say('Show me the book first.'); return; }
    if (cur.looking){ say('One second, still looking it up.'); return; }
    const b = cur; log('rare');
    if (A.intakeFromUsed){ A.intakeFromUsed({id:b.id, title:b.title || 'Unknown book', author:b.author || '', isbn:b.isbn || '', year:b.year || '', look:['odd'], lookWhy:'Set aside in Rapid intake' + (b.seen ? ': ' + b.seen : '') + ((b.facts || []).length ? '. ' + b.facts.map(f => f.t).join(' ') : '')},
      {stay:true}); say('Sent to Old and rare books.'); }
    else say('Set aside. Put it on the rare shelf.');
    nextBook();
  }
  function log(what, price, lineId){
    const b = cur || {}; const m = M();
    m.log.unshift({at:new Date().toISOString(), what, title:b.title || '', isbn:b.isbn || '', cond:b.cond || '', price:price || null, from:b.from || '', line:lineId || null, pile:m.pile.id, secs:run ? Math.round((Date.now() - run.started) / 1000) : null});
    m.log = m.log.slice(0, 200); A.save();
  }
  function undo(){
    const m = M(), last = m.log.find(x => x.pile === m.pile.id && x.what === 'kept');
    if (!last){ say('Nothing to take back.'); return; }
    const u = U(), l = u.lines.find(x => x.id === last.line);
    if (!l || l.status !== 'pile' || l.printed || !(m.pile.qty[l.id] > 0)){ say('That one was already printed or sent. Change it in Price used books.'); return; }
    m.pile.qty[l.id] -= 1;
    if (l.qty > 1) l.qty -= 1; else u.lines.splice(u.lines.indexOf(l), 1);
    last.what = 'undone'; A.save(); say('Took back ' + short(last.title) + '.');
  }
  function finish(){
    const m = M(), entries = pileEntries().filter(e => e.line.status === 'pile'), n = pileCount();
    const each = splitCost(m.pile.paid, entries);
    m.log.unshift({at:new Date().toISOString(), what:'pile', n, paid:m.pile.paid, each, pile:m.pile.id});
    m.pile = newPile(); A.save();
    stop();
    toast(n + ' book' + (n === 1 ? '' : 's') + ' in the sticker pile' + (each ? ', cost $' + each.toFixed(2) + ' each' : '') + '.', {mood:'celebrating'});
    location.hash = '#/usedin';
  }

  // the microphone: always listening while the camera runs, ignoring the app's own voice
  function listen(){
    if (!SR || rec) return;
    rec = new SR(); rec.continuous = true; rec.interimResults = false; rec.lang = 'en-US';
    rec.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++){ const r = e.results[i]; if (!r.isFinal) continue;
      const t = r[0].transcript.trim();
      if (speaking || Date.now() < speakingUntil || (Date.now() - lastSaidAt < 10000 && isEcho(t, lastSaid))) continue; // its own voice
      heard = t; const o = parseSay(heard); paint(); if (Object.keys(o).length) act(o); } };
    rec.onerror = e => { if (e.error === 'not-allowed'){ M().set.listen = false; A.save(); toast('The microphone is blocked. Use the buttons, or allow the mic and turn Listen back on.'); } };
    rec.onend = () => { rec = null; if (run && M().set.listen) setTimeout(() => { if (run) listen(); }, 250); }; // browsers stop listening every minute or so
    try { rec.start(); } catch(e){ rec = null; }
  }

  // ---------- drawing ----------
  // The live parts (status, the book card, the pile line) are redrawn in place so the camera never restarts.
  // The book card is only redrawn when the book changes (bookKey), so a tap on it is never lost to a status line update.
  let drawnKey = '';
  const bookKey = () => cur ? [cur.id, cur.found, cur.title, cur.cond, cur.manual, cur.year, cur.list, (cur.facts || []).length, cur.store ? 1 : 0].join('|') : '';
  function paint(){
    const s = document.getElementById('rp-status'); if (s) s.textContent = status || (run ? 'Looking for a barcode…' : '');
    const hd = document.getElementById('rp-heard'); if (hd) hd.textContent = heard ? 'Heard: “' + heard + '”' : '';
    const b = document.getElementById('rp-book'), k = bookKey(); if (b && (k !== drawnKey || !b.firstChild)){ drawnKey = k; b.replaceChildren(bookCard()); }
    const p = document.getElementById('rp-pile'); if (p) p.replaceChildren(pileLine());
  }
  function view(v){
    const m = M();
    v.append(head('Stock · ' + A.site().name, 'Rapid intake', 'Price a box of used books one after another, hands free: hold each one up, say how it looks, hear the price, say yes.'));
    if (newMode() && !run && !pileCount()) v.append(h('div',{class:'card soft'}, h('b',null,'How it works'), h('ol',{class:'small'},
      h('li',null,'Point a camera at where you sort: a phone on a stand, a webcam over the table, or the phone in your hand. Tap Start.'),
      h('li',null,'Hold up each book. It finds the barcode by itself. No barcode? It tells you to flip it, then to open the copyright page, then reads it.'),
      h('li',null,'Say the condition: "very good". It says the price and why. Say "yes" to put it in the sticker pile, "skip" to pass, "rare" for anything special.'),
      h('li',null,'Say "finish" when the box is done. Print stickers and send to Shopify from Price used books.'))));
    const box = h('div',{class:'card'});
    const camSlot = h('div',{id:'rp-cam', style:'position:relative'});
    if (run) camSlot.append(run.video);
    box.append(camSlot, h('p',{id:'rp-status', 'aria-live':'polite', style:'font-size:1.2rem;font-weight:600;margin:.5em 0 .2em'}, status || (run ? 'Looking for a barcode…' : '')),
      h('p',{id:'rp-heard', class:'small muted'}, heard ? 'Heard: “' + heard + '”' : ''));
    if (!run){
      const pick = h('select',{'aria-label':'Which camera'}, h('option',{value:''}, 'Back camera (phone)'));
      cameras().then(list => { let sel = ''; try { sel = localStorage.getItem('ss-rapid-cam') || ''; } catch(e){}
        list.forEach((d, i) => pick.append(h('option',{value:d.deviceId, selected:d.deviceId === sel}, d.label || 'Camera ' + (i + 1)))); });
      pick.addEventListener('change', () => { try { localStorage.setItem('ss-rapid-cam', pick.value); } catch(e){} });
      box.append(h('div',{class:'row'}, h('button',{class:'btn', type:'button', onclick:start}, '▶ Start'), h('label',{class:'small'}, 'Camera ', pick)),
        hint('A webcam over the table (an OBSBOT or any USB camera on a laptop) reads small print best. Camera names show after you allow the camera once.'));
    } else {
      box.append(h('div',{class:'row'},
        h('button',{class:'btn ghost', type:'button', onclick:snap}, '📷 Snap'),
        h('button',{class:'btn ghost', type:'button', onclick:() => act({act:'pause'})}, run.paused ? '▶ Resume' : '⏸ Pause'),
        h('button',{class:'btn quiet', type:'button', onclick:() => act({act:'undo'})}, '↩ Undo last'),
        h('button',{class:'btn quiet', type:'button', onclick:stop}, '■ Stop camera')));
    }
    const code = A.scanner && A.scanner.field ? A.scanner.field(c => { if (!cur) nextBook(); onCode(c); }, {placeholder:'Or scan / type the ISBN, then Enter', label:'ISBN for the book in hand'}) : null;
    const t = h('input',{type:'text', placeholder:'No barcode? Type the title, then Enter', 'aria-label':'Title of the book in hand'});
    t.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); const x = t.value.trim(); t.value = ''; if (!x) return; if (!cur || cur.found) nextBook(); act({title:x}); } });
    box.append(code ? h('div',{class:'row'}, code.input) : '', t);
    v.append(box);
    drawnKey = bookKey(); v.append(h('div',{id:'rp-book'}, bookCard()));
    v.append(h('div',{id:'rp-pile'}, pileLine()));
    v.append(pileCard(m));
    v.append(sayCard());
    if (isMgr()) v.append(settingsCard(m));
  }
  function bookCard(){
    if (!cur || !cur.found) return h('span');
    const p = cur.cond ? priced() : null, box = h('div',{class:'card', 'data-rapid-book':cur.id});
    box.append(h('h2',{style:'margin:0'}, cur.title), h('p',{class:'small muted'}, [cur.author, cur.year, cur.publisher, cur.isbn ? 'ISBN ' + cur.isbn : 'no ISBN', cur.from === 'photo' ? 'read from the photo (' + (cur.sure || 'low') + ')' : cur.from === 'barcode' ? 'from the barcode' : ''].filter(Boolean).join(' · ')),
      cur.seen && cur.sure !== 'high' ? h('p',{class:'small muted'}, 'Read on the book: “' + cur.seen + '”. Check the title.') : '');
    const chips = h('div',{class:'row', role:'radiogroup', 'aria-label':'Condition'});
    UB.CONDS.forEach(c => chips.append(h('button',{type:'button', class:'btn sm ' + (cur.cond === c.id ? '' : 'ghost'), role:'radio', 'aria-checked':String(cur.cond === c.id), title:c.d, onclick:() => act({cond:c.id})}, c.t)));
    box.append(chips);
    if (p){
      box.append(h('div',{class:'row', style:'align-items:baseline'}, h('b',{style:'font-size:1.6rem'}, money(p.price)), h('span',{class:'small ' + (p.check ? '' : 'muted')}, (p.check ? '🔎 ' : '') + p.why)));
      if (p.margin && !p.margin.ok) box.append(h('p',{class:'small'}, '⚠ At about ' + money(costEach()) + ' a book from this box, ' + money(p.price) + ' keeps ' + Math.round(p.margin.margin * 100) + '%. ' + money(p.margin.need) + ' keeps ' + Math.round(M().set.minMargin * 100) + '%.'));
      if (p.check) box.append(h('div',{class:'row small'}, ST.searchLinks(cur).slice(0, 3).map(([t, u]) => h('a',{href:u, target:'_blank', rel:'noopener', class:'btn ghost sm'}, t))));
    }
    (cur.facts || []).forEach(f => box.append(h('p',{class:'small'}, '💡 ' + f.t + ' ', h('span',{class:'muted'}, '(' + f.src + ')'))));
    const man = h('input',{type:'number', min:'0', step:'0.5', inputmode:'decimal', value:cur.manual || '', placeholder:'auto', 'aria-label':'Your price', style:'max-width:6em'});
    man.addEventListener('change', () => act({price:+man.value || 0}));
    box.append(h('div',{class:'row'}, h('button',{class:'btn', type:'button', onclick:() => act({act:'yes'})}, '✓ Yes, into the pile'),
      h('button',{class:'btn ghost', type:'button', onclick:() => act({act:'skip'})}, 'Skip'),
      h('button',{class:'btn ghost', type:'button', onclick:() => act({act:'rare'})}, '📜 Rare'),
      h('button',{class:'btn quiet', type:'button', onclick:() => act({act:'donate'})}, 'Donate'),
      h('label',{class:'small'}, 'Price $ ', man)));
    return box;
  }
  function pileLine(){
    const n = pileCount(), p = M().pile;
    if (!n && !p.paid) return h('span');
    return h('p',{class:'small', style:'margin:.2em 0'}, '📦 This box: ' + n + ' book' + (n === 1 ? '' : 's') + ' in the pile' + (p.paid ? ' · paid ' + money(p.paid) + (n ? ' (about ' + money(p.paid / n) + ' each)' : '') : ''));
  }
  function pileCard(m){
    const paid = h('input',{type:'number', min:'0', step:'1', inputmode:'decimal', value:m.pile.paid || '', placeholder:'0', 'aria-label':'What you paid for this box', style:'max-width:6em'});
    paid.addEventListener('change', () => { m.pile.paid = +paid.value || 0; A.save(); paint(); });
    const cond = h('select',{'aria-label':'Condition for every book unless you say otherwise'}, h('option',{value:''}, 'Ask each time'), UB.CONDS.map(c => h('option',{value:c.id, selected:m.set.cond === c.id}, c.t)));
    cond.addEventListener('change', () => { m.set.cond = cond.value; if (cur && !cur.cond) cur.cond = cond.value; A.save(); paint(); });
    return h('div',{class:'card soft'}, h('h2',null,'This box'),
      h('div',{class:'grid small'}, h('label',null,'Paid for the box $ ', paid), h('label',null,'Most are ', cond)),
      hint('What you paid is split over every book you keep, as each one\'s cost, when you finish. A whole box in one condition? Pick it once and just say "yes" to each book.'),
      h('div',{class:'row'}, h('button',{class:'btn', type:'button', onclick:finish}, '✓ Finish this box'), h('a',{class:'btn ghost', href:'#/usedin'}, 'Open the sticker pile')));
  }
  function sayCard(){
    return h('details',{class:'card soft'}, h('summary',null,'What you can say'),
      h('ul',{class:'small'}, h('li',null,'"Very good", "good", "fair", "rough", "like new": the condition.'), h('li',null,'"Yes": into the pile. "Skip", "donate", "rare": set it aside.'),
        h('li',null,'"Make it five": your price. "Snap": read the page you\'re showing. "Title The Hobbit": no barcode and no photo.'),
        h('li',null,'"Bought for 40": what the box cost. "Undo": take back the last one. "Pause". "Finish": done with the box.')),
      SR ? '' : h('p',{class:'small muted'}, 'This browser can\'t listen. The buttons do everything.'));
  }
  function settingsCard(m){
    const set = m.set, row = (lab, key, min, max) => { const i = h('input',{type:'number', min:String(min), max:String(max), step:'1', value:set[key], 'aria-label':lab, style:'max-width:5em'});
      i.addEventListener('change', () => { set[key] = Math.max(min, Math.min(max, +i.value || set[key])); A.save(); }); return h('label',null, lab + ' ', i, ' s'); };
    const tick = (lab, key) => { const c = h('input',{type:'checkbox', checked:!!set[key]}); c.addEventListener('change', () => { set[key] = c.checked; A.save(); if (key === 'listen' && run){ if (c.checked) listen(); else if (rec){ rec.onend = null; rec.stop(); rec = null; } } }); return h('label',{class:'checkrow'}, c, lab); };
    const mm = h('input',{type:'number', min:'0', max:'90', step:'5', value:Math.round(set.minMargin * 100), 'aria-label':'Least margin on used books', style:'max-width:5em'});
    mm.addEventListener('change', () => { set.minMargin = Math.max(0, Math.min(90, +mm.value || 0)) / 100; A.save(); });
    return h('details',{class:'card soft'}, h('summary',null,'Rapid intake settings (managers and owner)'),
      h('div',{class:'grid small'}, row('"Flip it over" after', 'flipAfter', 1, 20), row('"Copyright page" after', 'pageAfter', 2, 40), row('Read it after', 'snapAfter', 3, 60),
        h('label',null,'Warn below ', mm, ' % margin')),
      tick('Read it by itself when there\'s no barcode (uses one photo read)', 'autoSnap'), tick('Talk out loud', 'talk'), tick('Listen for what you say', 'listen'),
      hint('Condition shares and the lowest price come from Price used books; the old-book and sold-price rules from Price a stack. One rule everywhere.'));
  }

  A.register({id:'rapidintake', name:'Rapid intake', what:'Price a box of used books hands free: the camera finds each barcode or reads the copyright page, you say the condition, it says the price, and "yes" puts it in the sticker pile.', tiers:['staff','lead','manager','owner'],
    views:{rapid:{t:'Rapid intake', ic:'🎥', render:view, area:'stock', group:'Shelves'}}});
  if (A.addScreenTips) A.addScreenTips({rapid:'Tap Start and hold up each book. Say the condition, hear the price, say yes. Say finish when the box is done.'});
  window.addEventListener('hashchange', () => { if (run && location.hash !== '#/rapid') stop(); });
})();
