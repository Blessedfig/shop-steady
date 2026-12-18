// "Price a stack" (#/stack): a customer carries used books up from the basement and wants a price now.
// Christian, Dec 9 2026, at the counter with ten 1978-79 Marvel novel paperbacks: "We need an app to do this too, from
// inventory people get from the downstairs." This screen joins the two used-book screens into one counter flow:
//   1. Add the books: scan each ISBN, type a title, or take one photo of the stack and let the reader list the spines
//      (Edge Function doc-import, mode "stack"; optional, it only reads). Copies of the same book are counted together.
//   2. Each book gets a price with its basis, in words staff can say to the customer:
//        - comps typed by a person: a sold price counts twice, an asking price is cut 20% first (the Old and rare books
//          rule and setting). The search buttons are one-tap searches a person runs; the app never scrapes them.
//        - otherwise the condition share of the new price (the Price used books rule and setting).
//      Old books (before 1990, or an ISBN-10 only) are flagged "check sold prices": a $1.95 cover price says nothing about
//      what a 1979 paperback is worth today, so the cover rule is shown only as the lowest it should go.
//   3. The stack total, and a price for the whole stack (the store's bundle discount, rounded down to $5).
//   4. Sell it now (the till lines to ring up) or Sticker them (into the Price used books pile, U + ISBN + condition codes).
//      Anything special goes to Old and rare books in one tap.
// Data: S().stack[site] = {set, cur, log}. No AI needed for any price.
(function(){
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const UB = isNode ? require('./usedin.js') : window.SSUsed;
  const DEF_SET = {bundleOff:0.15, bundleRound:5, oldYear:1990};

  // ---------- pricing rules (pure: tests run these without a browser) ----------
  const nums = s => String(s == null ? '' : s).split(/[\s,;/]+/).map(x => +x.replace(/^\$/, '')).filter(x => x > 0 && x < 100000);
  // Comps typed as lists: sold "12, 15", asking "20 35". Sold count soldWeight times; asking is cut by discount first.
  function compsPrice(sold, asking, o){
    o = Object.assign({discount:0.2, soldWeight:2}, o || {});
    const S = nums(sold), K = nums(asking); if (!S.length && !K.length) return null;
    const d = Math.max(0, Math.min(0.9, +o.discount || 0)), w = +o.soldWeight || 2;
    let sum = 0, n = 0; S.forEach(p => { sum += p * w; n += w; }); K.forEach(p => { sum += p * (1 - d); n += 1; });
    const price = Math.max(1, Math.round(sum / n));
    const parts = []; if (S.length) parts.push(S.length + ' sold (' + S.map(p => '$' + p).join(', ') + ', count ' + w + '×)');
    if (K.length) parts.push(K.length + ' asking (' + K.map(p => '$' + p).join(', ') + ', cut ' + Math.round(d * 100) + '%)');
    return {price, why:parts.join(' + ') + ' → $' + price, n:S.length + K.length, sold:S.length};
  }
  // Old enough that the cover price says nothing about today's value.
  function isOld(b, set){
    set = Object.assign({}, DEF_SET, set || {});
    const y = parseInt(b.year, 10); if (y > 0) return y < set.oldYear;
    const raw = String(b.isbnRaw || b.isbn || '').replace(/[\s-]/g, '');
    return /^\d{9}[\dX]$/.test(raw) || (!raw && !b.list);
  }
  // {price, why, basis: 'comps' | 'cover' | 'guess', check}
  function priceOf(b, o){
    o = o || {};
    const c = compsPrice(b.sold, b.asking, o.intake);
    if (b.manual > 0) return {price:+b.manual, why:'Set by hand' + (c ? ' (comps say $' + c.price + ')' : ''), basis:'hand'};
    if (c) return {price:c.price, why:c.why, basis:'comps', thin:c.n < 2};
    const old = isOld(b, o.set), u = UB.suggest(b.list, b.cond || 'G', o.used);
    if (old) return {price:u.price, why:'Older book: check sold prices. The cover-price rule says $' + u.price + ', the least it should go for.', basis:'guess', check:true};
    return {price:u.price, why:u.why, basis:u.guessed ? 'guess' : 'cover', check:!!u.guessed};
  }
  // Whole-stack price: the store's bundle discount, rounded down to the nearest $5 (never above the sum).
  function bundle(total, set){
    set = Object.assign({}, DEF_SET, set || {}); if (!(total > 0)) return 0;
    const r = +set.bundleRound || 1, raw = total * (1 - Math.max(0, Math.min(0.9, +set.bundleOff || 0)));
    return raw >= r ? Math.floor(raw / r) * r : Math.max(1, Math.floor(raw));
  }
  // Same book twice (same ISBN, or same title and number when there's no ISBN): one line, copies added.
  const key = b => b.isbn ? 'i' + b.isbn : 't' + String(b.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + '#' + (b.vol || '');
  function merge(list, b){
    const k = key(b), had = list.find(x => key(x) === k);
    if (had){ had.copies = (+had.copies || 1) + (+b.copies || 1); return had; }
    list.push(b); return b;
  }
  // The photo reader's spines -> book lines.
  function fromSpines(spines){
    const out = [];
    (spines || []).forEach(s => {
      const isbn = UB.isbn13(s.isbn), t = String(s.title || '').trim(); if (!t) return;
      merge(out, {title:t, vol:s.vol || null, author:s.author || '', publisher:s.publisher || '', isbn, isbnRaw:s.isbn || '', copies:Math.max(1, +s.copies || 1),
        sure:s.sure || 'low', seen:s.seen || '', cond:'G', sold:'', asking:'', from:'photo'});
    });
    return out;
  }
  // The searches a person runs (no scraping): sold first, because sold prices count double.
  function searchLinks(b){
    const q = [b.title, b.author].filter(Boolean).join(' ') || b.isbn || '', e = encodeURIComponent(q);
    return [['eBay sold', 'https://www.ebay.com/sch/i.html?LH_Sold=1&LH_Complete=1&_nkw=' + e],
      ['AbeBooks', b.isbn ? 'https://www.abebooks.com/servlet/SearchResults?isbn=' + b.isbn : 'https://www.abebooks.com/servlet/SearchResults?kn=' + e],
      ['Biblio', 'https://www.biblio.com/search.php?keyisbn=' + e],
      ['viaLibri', 'https://www.vialibri.net/?all_text=' + e]];
  }
  const tierFor = (price, tiers) => { const t = (tiers || []).slice().sort((a, b) => a - b); return t.find(x => x >= price) || t[t.length - 1] || price; };

  const api = {DEF_SET, nums, compsPrice, isOld, priceOf, bundle, key, merge, fromSpines, searchLinks, tierFor};
  if (isNode){ module.exports = api; return; }
  window.SSStack = api;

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
  function M(){ const s = S(); s.stack = s.stack || {}; const m = s.stack[s.site] = s.stack[s.site] || {}; m.set = Object.assign({}, DEF_SET, m.set || {});
    m.cur = m.cur || {id:uid(), books:[]}; m.log = m.log || []; return m; }
  const usedSet = () => { const u = (S().usedin || {})[S().site]; return Object.assign({}, UB.DEF_SET, u && u.set || {}); };
  const intakeSet = () => { const i = (S().intake || {})[S().site]; return Object.assign({discount:0.2, soldWeight:2}, i && i.set || {}); };
  const opts = () => ({set:M().set, used:usedSet(), intake:intakeSet()});
  const P = b => priceOf(b, opts());
  const books = () => M().cur.books;
  const copies = () => books().reduce((a, b) => a + (+b.copies || 1), 0);
  const total = () => books().reduce((a, b) => a + P(b).price * (+b.copies || 1), 0);
  let busy = '';

  async function lookUp(code, raw){
    const isbn = UB.isbn13(code), b = {id:uid(), isbn, isbnRaw:String(raw || code), title:'', author:'', year:'', list:UB.addonPrice(raw) || null, cond:'G', copies:1, sold:'', asking:'', from:'scan'};
    if (A.scanner && A.scanner.lookup){ try { const r = await A.scanner.lookup(isbn || code); if (r && r.title){ b.title = r.title; b.author = r.author || ''; if (!b.list && r.price && r.from === 'titles') b.list = +r.price; } } catch(e){} }
    if (isbn && (!b.title || !b.year)){ try { const r = await Promise.race([fetch('https://openlibrary.org/search.json?limit=1&fields=title,author_name,first_publish_year&isbn=' + isbn), new Promise(res => setTimeout(() => res(null), 6000))]);
      const j = r && r.ok ? await r.json() : null, d = j && j.docs && j.docs[0]; if (d){ b.title = b.title || d.title || ''; b.author = b.author || (d.author_name || [])[0] || ''; b.year = d.first_publish_year || ''; } } catch(e){} }
    if (!b.title) b.title = 'Unknown book (ISBN ' + (raw || code) + ')';
    return b;
  }
  async function onScan(code, how, raw){
    const p = UB.parseCode(code);
    if (p){ toast('That is one of our used-book stickers' + (p.price ? ' ($' + p.price + ')' : '') + '. It already has a price.'); return; }
    if (!UB.isbn13(code)){ toast('That isn\'t an ISBN. Type the title instead.', {mood:'thinking'}); return; }
    busy = 'Looking it up…'; A.route();
    const b = await lookUp(code, raw); busy = '';
    merge(books(), b); A.save(); A.route();
  }
  function addTitle(t){
    t = String(t || '').trim(); if (!t) return;
    merge(books(), {id:uid(), isbn:'', title:t, author:'', year:'', list:null, cond:'G', copies:1, sold:'', asking:'', from:'typed'}); A.save(); A.route();
  }
  async function readPhoto(){
    const img = A.scanner && await A.scanner.photo({max:1800, quality:0.82}); if (!img) return;
    if (!live()){ toast('Reading a photo needs the live app. Scan or type the books for now.', {mood:'thinking'}); return; }
    if (A.ai && !A.ai.builtIn()){ toast(A.ai.offLine('Reading a stack photo'), {mood:'thinking'}); return; } // fact ai.help, Dec 18 2026
    busy = 'Reading the stack…'; A.route();
    try {
      const {data, error} = await A.sb.functions.invoke('doc-import', {body:{mode:'stack', image:img}});
      if (error) await A.fnThrow('doc-import', error, null, {busy:'The reader is busy. Try again in a minute.', limit:'That\'s today\'s photo limit for this login.', 'too-long':'Too many books in one photo. Split the stack in two.'});
      if (data && data.error) throw new Error(data.hint || data.error);
      takeSpines(data);
    } catch(e){ busy = ''; toast(e.message || 'The photo could not be read. Scan or type the books.', {mood:'worried'}); A.route(); }
  }
  function takeSpines(data){
    busy = ''; const got = fromSpines(data.spines);
    got.forEach(b => { b.id = uid(); merge(books(), b); });
    M().cur.unread = (data.unread || []).slice(0, 20); A.save();
    toast(got.length ? got.reduce((a, b) => a + b.copies, 0) + ' books read from the photo. Check each title.' : 'No titles could be read. Scan or type them.', {mood:got.length ? 'happy' : 'thinking'});
    A.route();
  }
  A.stackTakeSpines = takeSpines; // the test feeds a reader answer through the same path

  function view(v){
    const m = M();
    v.append(head('Stock · ' + A.site().name, 'Price a stack', 'Books brought up from downstairs: add them, see each price and why, then sell the stack or sticker it.'));
    if (newMode() && !books().length) v.append(h('div',{class:'card soft'}, h('b',null,'How it works'), h('ol',{class:'small'},
      h('li',null,'Scan each book\'s barcode, type a title, or take one photo of the stack with the spines showing.'),
      h('li',null,'Tap how the books look. Old ones say "check sold prices": tap eBay sold, then type two or three prices you see.'),
      h('li',null,'Tell the customer the total, or the price for the whole stack.'),
      h('li',null,'Sell them now, or Sticker them for the shelf.'))));
    v.append(addCard());
    if (busy) v.append(h('div',{class:'card'}, h('p',{class:'muted', 'aria-live':'polite'}, busy)));
    if (books().length){ v.append(totalCard(m)); books().forEach(b => v.append(bookCard(b))); v.append(doneCard(m)); }
    if (m.cur.unread && m.cur.unread.length) v.append(h('div',{class:'card soft'}, h('b',null,'The photo couldn\'t read these'), h('ul',{class:'small'}, m.cur.unread.map(u => h('li',null, u.where + (u.why ? ': ' + u.why : '')))), hint('Scan or type them above.')));
    if (m.log.length) v.append(logCard(m));
    if (isMgr()) v.append(settingsCard(m));
  }

  function addCard(){
    const box = h('div',{class:'card'}, h('h2',null,'1. Add the books'));
    const f = A.scanner ? A.scanner.field(onScan, {placeholder:'Scan or type the ISBN, then Enter', label:'ISBN to add to the stack'}) : null;
    if (f) box.append(h('div',{class:'row'}, f.input, f.cam), f.box);
    const t = h('input',{type:'text', placeholder:'No barcode? Type the title, then Enter', 'aria-label':'Title to add to the stack'});
    t.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); const x = t.value; t.value = ''; addTitle(x); } });
    box.append(t, h('div',{class:'row'}, h('button',{class:'btn ghost', type:'button', onclick:readPhoto}, '📷 Photo of the stack')),
      hint('Lay the books flat with the spines toward you, in good light. The photo reader only lists what it can read; you check each title.'));
    return box;
  }

  function totalCard(m){
    const t = total(), n = copies(), bp = bundle(t, m.set), checks = books().filter(b => P(b).check).length;
    return h('div',{class:'card', id:'st-total'}, h('h2',null, n + ' book' + (n === 1 ? '' : 's') + ' · ' + money(t)),
      n > 1 ? h('p',{style:'font-size:1.25rem;margin:.2em 0'}, 'Whole stack: ', h('b',null, money(bp))) : null,
      n > 1 ? h('p',{class:'small muted'}, Math.round(m.set.bundleOff * 100) + '% off the total, rounded down to $' + m.set.bundleRound + '. You can always say a lower number.') : null,
      checks ? h('p',{class:'small'}, '🔎 ' + checks + ' still need' + (checks === 1 ? 's' : '') + ' a sold-price check. The total uses the lowest price until then.') : null);
  }

  function bookCard(b){
    const p = P(b), box = h('div',{class:'card', 'data-book':b.id});
    const title = h('input',{type:'text', value:b.title, 'aria-label':'Fix the title of ' + b.title}); title.addEventListener('change', () => { b.title = title.value.trim() || b.title; A.save(); A.route(); });
    const n = h('input',{type:'number', min:'1', max:'50', value:b.copies || 1, 'aria-label':'Copies of ' + b.title, style:'max-width:4.5em'});
    n.addEventListener('change', () => { b.copies = Math.max(1, Math.round(+n.value || 1)); A.save(); A.route(); });
    const meta = [b.author, b.vol ? '#' + b.vol : '', b.year, b.isbn ? 'ISBN ' + (b.isbnRaw && /^\d{9}[\dX]$/.test(b.isbnRaw.replace(/[\s-]/g, '')) ? b.isbnRaw.replace(/[\s-]/g, '') : b.isbn) : 'no ISBN', b.from === 'photo' ? 'from the photo (' + b.sure + ')' : ''].filter(Boolean).join(' · ');
    box.append(h('div',{class:'row', style:'justify-content:space-between;align-items:center;flex-wrap:nowrap'}, h('h3',{style:'margin:0'}, b.title), h('label',{class:'small', style:'white-space:nowrap'}, 'Copies ', n)),
      h('p',{class:'small muted'}, meta), b.seen && b.sure !== 'high' ? h('p',{class:'small muted'}, 'Read on the spine: “' + b.seen + '”. Check the title.') : '');
    const chips = h('div',{class:'row', role:'radiogroup', 'aria-label':'Condition of ' + b.title});
    UB.CONDS.forEach(c => chips.append(h('button',{type:'button', class:'btn sm ' + (b.cond === c.id ? '' : 'ghost'), role:'radio', 'aria-checked':String(b.cond === c.id), title:c.d,
      onclick:() => { b.cond = c.id; A.save(); A.route(); }}, c.t)));
    box.append(chips);
    const priceRow = h('div',{class:'row', style:'align-items:baseline'}, h('b',{style:'font-size:1.3rem'}, money(p.price) + (b.copies > 1 ? ' each' : '')),
      h('span',{class:'small ' + (p.check ? '' : 'muted')}, (p.check ? '🔎 ' : '') + p.why));
    box.append(priceRow);
    // comps: the person runs the search, types what they see
    const sold = h('input',{type:'text', inputmode:'decimal', value:b.sold || '', placeholder:'e.g. 12, 15', 'aria-label':'Sold prices for ' + b.title, style:'max-width:9em'});
    const ask = h('input',{type:'text', inputmode:'decimal', value:b.asking || '', placeholder:'e.g. 20, 35', 'aria-label':'Asking prices for ' + b.title, style:'max-width:9em'});
    const upd = () => { b.open = true; b.sold = sold.value; b.asking = ask.value; A.save(); A.route(); };
    sold.addEventListener('change', upd); ask.addEventListener('change', upd);
    const man = h('input',{type:'number', min:'0', step:'0.5', inputmode:'decimal', value:b.manual || '', placeholder:'auto', 'aria-label':'Your price for ' + b.title, style:'max-width:6em'});
    man.addEventListener('change', () => { b.manual = +man.value || null; A.save(); A.route(); });
    const comps = h('details',{class:'small', open:p.check || b.open ? '' : null}, h('summary',null, p.basis === 'comps' ? 'Prices you found (' + compsPrice(b.sold, b.asking, intakeSet()).n + ')' : 'Check what copies sold for'),
      h('div',{class:'row small'}, searchLinks(b).map(([t, u]) => h('a',{href:u, target:'_blank', rel:'noopener', class:'btn ghost sm'}, t))),
      h('div',{class:'grid small'}, h('label',null,'Sold $ ', sold), h('label',null,'Asking $ ', ask), h('label',null,'Your price $ ', man)),
      hint('Sold prices (eBay sold, auctions) count twice. Asking prices (AbeBooks, Biblio, viaLibri) are cut ' + Math.round((intakeSet().discount || 0.2) * 100) + '% first, because books rarely sell at their asking price. Type two or three, separated by commas.'));
    comps.addEventListener('toggle', () => { b.open = comps.open; });
    box.append(comps);
    const pr = h('input',{type:'number', step:'0.01', min:'0', inputmode:'decimal', value:b.list || '', placeholder:'e.g. 7.99', 'aria-label':'Cover price of ' + b.title, style:'max-width:6em'});
    pr.addEventListener('change', () => { b.list = +pr.value || null; A.save(); A.route(); });
    box.append(h('div',{class:'row small', style:'align-items:center'},
      p.basis !== 'comps' ? h('label',null,'Cover price $ ', pr) : null, h('label',null,'Title ', title),
      A.intakeFromUsed ? h('button',{class:'linkbtn small', type:'button', onclick:() => { b.rare = true; A.save(); A.intakeFromUsed({id:b.id, title:b.title, author:b.author, isbn:b.isbn, year:b.year, look:['odd'], lookWhy:'Came up in a counter stack' + (b.seen ? ': ' + b.seen : '')}); }}, '📜 Special? Old and rare books') : null,
      h('button',{class:'linkbtn small', type:'button', onclick:() => { const L = books(); L.splice(L.indexOf(b), 1); A.save(); A.route(); }}, 'Remove')));
    return box;
  }

  function doneCard(m){
    const t = total(), bp = bundle(t, m.set), n = copies();
    const box = h('div',{class:'card'}, h('h2',null,'2. Sell or sticker'));
    const sellAt = h('select',{'aria-label':'Sell at'}, h('option',{value:'each'}, 'Each book\'s price · ' + money(t)), n > 1 ? h('option',{value:'stack', selected:''}, 'Whole-stack price · ' + money(bp)) : null);
    box.append(h('div',{class:'row'}, h('label',{class:'small'}, 'Customer pays ', sellAt),
      h('button',{class:'btn', type:'button', onclick:() => sell(m, sellAt.value === 'stack' ? bp : t, sellAt.value)}, 'Sold to the customer')),
      hint('Ring it up in Shopify POS as one custom sale, "Used books", for the amount. The app keeps a note of what sold for how much, so the next stack like it is quicker.'),
      h('div',{class:'row'}, h('button',{class:'btn ghost', type:'button', onclick:() => sticker(m)}, '🏷️ Sticker them for the shelf'),
        h('button',{class:'btn quiet', type:'button', onclick:() => { m.cur = {id:uid(), books:[]}; A.save(); A.route(); }}, 'Start a new stack')),
      hint('Sticker them sends every book to Price used books with its price and condition, ready to print. Books with no ISBN get the nearest price-tier sticker.'));
    return box;
  }

  function sell(m, amount, how){
    const n = copies(); if (!n) return;
    m.log.unshift({id:m.cur.id, at:new Date().toISOString(), by:A.me(), how, amount:+amount.toFixed(2), each:+total().toFixed(2), n,
      books:books().map(b => ({title:b.title, isbn:b.isbn, cond:b.cond, copies:b.copies, price:P(b).price, basis:P(b).basis}))});
    m.log = m.log.slice(0, 60); m.cur = {id:uid(), books:[]}; A.save();
    toast('Noted: ' + n + ' book' + (n === 1 ? '' : 's') + ' for ' + money(amount) + '. Ring it up as a custom sale "Used books".', {mood:'celebrating'}); A.route();
  }
  function sticker(m){
    const s = S(); s.usedin = s.usedin || {}; const u = s.usedin[s.site] = s.usedin[s.site] || {}; u.lines = u.lines || [];
    const tiers = usedSet().tiers; let n = 0;
    books().forEach(b => {
      const p = P(b), q = +b.copies || 1; n += q;
      if (b.isbn){ const code = UB.usedCode(b.isbn, b.cond || 'G'), same = u.lines.find(x => x.status === 'pile' && x.code === code);
        if (same) same.qty += q; else u.lines.unshift({id:uid(), kind:'used', code, isbn:b.isbn, title:b.title, author:b.author || '', list:b.list || null, cond:b.cond || 'G', price:p.price, qty:q, cost:null,
          look:[], lookWhy:'', status:'pile', by:A.me(), at:new Date().toISOString(), printed:0, from:'stack', basis:p.why}); }
      else { const tp = tierFor(p.price, tiers), code = UB.tierCode(tp), same = u.lines.find(x => x.status === 'pile' && x.code === code);
        if (same) same.qty += q; else u.lines.unshift({id:uid(), kind:'tier', code, title:'Used book $' + tp, price:tp, qty:q, status:'pile', by:A.me(), at:new Date().toISOString(), printed:0}); }
    });
    m.log.unshift({id:m.cur.id, at:new Date().toISOString(), by:A.me(), how:'stickered', amount:+total().toFixed(2), n, books:books().map(b => ({title:b.title, isbn:b.isbn, cond:b.cond, copies:b.copies, price:P(b).price, basis:P(b).basis}))});
    m.cur = {id:uid(), books:[]}; A.save();
    toast(n + ' book' + (n === 1 ? '' : 's') + ' in the sticker pile.', {mood:'happy'});
    location.hash = '#/usedin';
  }

  function logCard(m){
    return h('details',{class:'card soft'}, h('summary',null,'Recent stacks (' + m.log.length + ')'),
      h('ul',{class:'small'}, m.log.slice(0, 15).map(l => h('li',null, new Date(l.at).toLocaleDateString() + ' · ' + l.n + ' books · ' + (l.how === 'stickered' ? 'stickered, ' + money(l.amount) + ' on the shelf' : 'sold for ' + money(l.amount) + (l.how === 'stack' ? ' (whole-stack price, ' + money(l.each) + ' each)' : '')) +
        ' · ' + l.books.slice(0, 4).map(b => b.title).join(', ') + (l.books.length > 4 ? '…' : '')))));
  }

  function settingsCard(m){
    const set = m.set;
    const off = h('input',{type:'number', min:'0', max:'50', step:'1', value:Math.round(set.bundleOff * 100), 'aria-label':'Whole-stack discount percent', style:'max-width:5em'});
    off.addEventListener('change', () => { set.bundleOff = Math.max(0, Math.min(50, +off.value || 0)) / 100; A.save(); A.route(); });
    const rnd = h('select',{'aria-label':'Round the stack price down to'}, [1, 5, 10].map(x => h('option',{value:x, selected:+set.bundleRound === x}, '$' + x)));
    rnd.addEventListener('change', () => { set.bundleRound = +rnd.value; A.save(); A.route(); });
    const yr = h('input',{type:'number', min:'1900', max:'2030', step:'1', value:set.oldYear, 'aria-label':'Check sold prices for books older than', style:'max-width:6em'});
    yr.addEventListener('change', () => { set.oldYear = +yr.value || 1990; A.save(); A.route(); });
    return h('details',{class:'card soft'}, h('summary',null,'Stack pricing rules (managers and owner)'),
      h('div',{class:'grid small'}, h('label',null,'Whole stack: ', off, ' % off'), h('label',null,'Round down to ', rnd), h('label',null,'Check sold prices before ', yr)),
      hint('Condition shares and the lowest price come from Price used books. The sold/asking rule comes from Old and rare books.'));
  }

  A.register({id:'stackprice', name:'Price a stack', what:'Price a customer\'s stack of used books at the counter: scan, type or photograph them, see each price and its basis (sold prices count double), then sell the stack or sticker it.', tiers:['staff','lead','manager','owner'],
    views:{stack:{t:'Price a stack', ic:'📚', render:view, area:'stock', group:'Shelves'}}});
  if (A.addScreenTips) A.addScreenTips({stack:'Scan, type or photograph the books. Old ones: tap eBay sold and type two or three prices. Then sell the stack or sticker it.'});
})();
