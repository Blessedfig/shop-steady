// "Price check" (#/pricelook): someone holds up a book or an item and asks "how much is this?"
// Christian, Dec 10 2026, after trying the shelf-photo count: "can we have something like this for a price checker and
// the options of Google Lens or our app". Four ways in, one answer card:
//   1. Scan the barcode (A.scanner: Bluetooth scanner, typed digits or the phone camera). Fastest and exact.
//   2. Photo, our reader (Edge Function doc-import, mode "item"): reads a cover, spine, back or copyright page and says
//      what the item is. It never prices; the app prices from what it read.
//   3. Google Lens: opens Lens (on Android the Google app, elsewhere lens.google.com). Lens can't hand its answer back to a
//      web app, so the person copies the title or link Lens found and pastes it here.
//   4. Type a title or ISBN.
// The answer, in order:
//   - In our store: the Shopify price and how many are on hand. Live from Shopify when the store is connected
//     (shopify-sync action "price-look"; the STOCK RULE: live counts, never an old export), else the last sync, labelled.
//   - Not in our store: the new (cover) price, what a special order would cost the customer, and how fast it comes.
//   - A used or old copy: the Price a stack rule (sold prices count twice, asking prices cut 20%, else the condition share
//     of the cover price), with one-tap eBay sold / AbeBooks searches a person runs. Never scraped.
// Cost and margin are shown to managers and the owner only (the server also leaves cost out for everyone else), and never
// in "Show the customer", which is a big plain price for turning the screen around.
// Data: S().pricelook[site] = {set, log}. The method someone picked is kept on the device (localStorage).
(function(){
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const UB = isNode ? require('./usedin.js') : window.SSUsed;
  const ST = isNode ? require('./stack.js') : window.SSStack;
  const DEF_SET = {minMargin:0.5};

  // ---------- rules (pure: tests run these without a browser) ----------
  const round2 = x => Math.round(x * 100) / 100;
  // The least a new copy can sell for and keep the margin rule: cost / (1 - margin), up to the next .99.
  function priceForMargin(cost, minMargin){
    if (!(cost > 0)) return null;
    const m = Math.max(0, Math.min(0.9, +minMargin || 0)), raw = cost / (1 - m);
    return Math.max(0.99, Math.ceil(raw + 0.01) - 0.01);
  }
  // Margin at a price, and whether it meets the store's rule. {margin, ok, need}
  function marginCheck(price, cost, minMargin){
    if (!(price > 0) || !(cost >= 0) || cost === null) return null;
    const margin = round2(1 - cost / price), ok = margin + 1e-9 >= (+minMargin || 0);
    return {margin, ok, need:ok ? null : priceForMargin(cost, minMargin)};
  }
  const pct = x => Math.round(x * 100) + '%';
  // What Lens (or anything) gave back, pasted: an ISBN anywhere in it, an Amazon /dp/ number, else a title line.
  function parsePasted(text){
    const s = String(text || '').trim(); if (!s) return null;
    const dp = /\/(?:dp|gp\/product)\/(\d{9}[\dX])/i.exec(s); if (dp && UB.isbn13(dp[1])) return {code:UB.isbn13(dp[1]), raw:dp[1]};
    const digits = s.replace(/(\d)[\s-](?=\d)/g, '$1');
    const m13 = /(?:^|\D)(97[89]\d{10})(?!\d)/.exec(digits); if (m13 && UB.isbn13(m13[1])) return {code:m13[1], raw:m13[1]};
    const m10 = /(?:^|[^\dX])(\d{9}[\dX])(?![\dX])/i.exec(digits); if (m10 && UB.isbn13(m10[1])) return {code:UB.isbn13(m10[1]), raw:m10[1]};
    const upc = /(?:^|\D)(\d{12})(?!\d)/.exec(digits); if (upc && !/^https?:/i.test(s)) return {code:upc[1], raw:upc[1]};
    let line = s.split(/\n/).map(x => x.trim()).find(x => x && !/^https?:\/\//i.test(x)) || '';
    if (!line && /^https?:/i.test(s)){ // a link with words in it, e.g. a Google search or a product page
      try { const u = new URL(s); line = u.searchParams.get('q') || decodeURIComponent(u.pathname.split('/').filter(Boolean).find(p => /[a-z]-[a-z]/i.test(p)) || '').replace(/[-_]+/g, ' '); } catch(e){}
    }
    line = line.replace(/^(amazon\.com\s*:\s*)/i, '').replace(/\s*[-|:]\s*(google search|amazon\.com|ebay|goodreads|barnes\s*&\s*noble|walmart\.com).*$/i, '')
      .replace(/\s*:\s*\d{9,13}\s*:.*$/, '').replace(/\s+/g, ' ').trim().slice(0, 120);
    return line.length >= 2 ? {title:line} : null;
  }
  // Open Google Lens. Android: the Google app's Lens (falls back to the web page); everywhere else, lens.google.com.
  function lensHref(ua){
    ua = String(ua || '');
    if (/Android/i.test(ua)) return 'intent://lens/#Intent;scheme=googleapp;package=com.google.android.googlequicksearchbox;S.browser_fallback_url=' + encodeURIComponent('https://lens.google.com/') + ';end';
    return 'https://lens.google.com/';
  }
  const isIos = ua => /iPhone|iPad|iPod/i.test(String(ua || '')) || (/Macintosh/.test(String(ua || '')) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);
  // Searches a person runs (no scraping). Books: sold first. Anything else: Google Shopping.
  function webLinks(r){
    const q = [r.title, r.author].filter(Boolean).join(' ') || r.code || '', e = encodeURIComponent(q);
    if (r.kind === 'other') return [['Google Shopping', 'https://www.google.com/search?tbm=shop&q=' + encodeURIComponent(r.title || r.code || '')],
      ['eBay sold', 'https://www.ebay.com/sch/i.html?LH_Sold=1&LH_Complete=1&_nkw=' + e]];
    return ST.searchLinks({title:r.title, author:r.author, isbn:r.isbn}).slice(0, 2).concat(r.isbn ? [['BookFinder', 'https://www.bookfinder.com/search/?isbn=' + r.isbn + '&mode=isbn&st=sr&ac=qr']] : []);
  }
  // Which answer leads: our shelf, a new copy we can get, or a used price.
  function lead(r){
    if (r.store && r.store.available > 0) return 'shelf';
    if (r.used) return 'used';
    if (r.list > 0 || (r.quote && r.quote.price)) return 'new';
    if (r.store) return 'shelf';
    return r.title ? 'used' : 'none';
  }
  // Strip what a front-desk screen (or the customer) must never see. The server already leaves cost out below manager.
  function safe(r, canSeeCost){
    if (canSeeCost) return r;
    const c = JSON.parse(JSON.stringify(r || {}));
    if (c.store) delete c.store.cost;
    delete c.cost; if (c.quote){ delete c.quote.profit; delete c.quote.margin; delete c.quote.cost; }
    (c.offers || []).forEach(o => { delete o.cost; delete o.margin_at_list; });
    (c.matches || []).forEach(o => { delete o.cost; });
    return c;
  }
  // Pick the Shopify hit that is this item: exact barcode/SKU first, active before draft.
  function pickHit(hits, code){
    const H = (hits || []).filter(Boolean); if (!H.length) return null;
    const norm = x => String(x || '').replace(/[\s-]/g, '').toUpperCase(), c = norm(code), i13 = UB.isbn13(c);
    const same = h => c && (norm(h.barcode) === c || norm(h.sku) === c || (i13 && (UB.isbn13(h.barcode) === i13 || UB.isbn13(h.sku) === i13)));
    const rank = h => (same(h) ? 0 : 10) + (h.status === 'active' ? 0 : 2) + ((h.available || 0) > 0 ? 0 : 1);
    return H.slice().sort((a, b) => rank(a) - rank(b))[0];
  }

  const api = {DEF_SET, priceForMargin, marginCheck, parsePasted, lensHref, webLinks, lead, safe, pickHit};
  if (isNode){ module.exports = api; return; }
  window.SSPriceLook = api;

  // =====================================================================================================================
  // The screen
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, money} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const seeCost = () => (RANK[S().tier] || 0) >= 3;
  const newMode = () => !A.helpLevel || A.helpLevel() !== 'expert';
  const hint = t => newMode() ? h('p',{class:'small muted'}, t) : '';
  const live = () => !A.demo && !!A.sb;
  const UA = () => navigator.userAgent || '';
  function M(){ const s = S(); s.pricelook = s.pricelook || {}; const m = s.pricelook[s.site] = s.pricelook[s.site] || {}; m.set = Object.assign({}, DEF_SET, m.set || {}); m.log = m.log || []; return m; }
  const usedSet = () => { const u = (S().usedin || {})[S().site]; return Object.assign({}, UB.DEF_SET, u && u.set || {}); };
  const intakeSet = () => { const i = (S().intake || {})[S().site]; return Object.assign({discount:0.2, soldWeight:2}, i && i.set || {}); };
  const METHODS = [
    {id:'scan', ic:'🔎', t:'Scan the barcode', d:'Fastest. Exact edition. Free.'},
    {id:'photo', ic:'📷', t:'Photo, our reader', d:'Cover, spine or old copyright page.'},
    {id:'lens', ic:'🌐', t:'Google Lens', d:'Any product. Paste the answer back.'},
    {id:'type', ic:'⌨️', t:'Type it', d:'A title, or the numbers.'}];
  let method = (() => { try { return localStorage.getItem('ss-pricelook-method') || 'scan'; } catch(e){ return 'scan'; } })();
  const setMethod = id => { method = id; try { localStorage.setItem('ss-pricelook-method', id); } catch(e){} A.route(); };
  let cur = null, busy = '', showCustomer = false;

  // ---------- finding it ----------
  const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
  function invHit(code, title){
    const inv = (S().inv && S().inv[S().site]) || []; if (!Array.isArray(inv)) return null;
    const n = x => String(x || '').replace(/[\s-]/g, '').toUpperCase(), c = n(code), i13 = UB.isbn13(c);
    if (c) return inv.find(x => n(x.isbn) === c || n(x.sku) === c || (i13 && UB.isbn13(x.isbn) === i13)) || null;
    const w = String(title || '').toLowerCase().split(/\W+/).filter(x => x.length > 2);
    return w.length ? inv.find(x => w.every(t => String(x.t || '').toLowerCase().includes(t))) || null : null;
  }
  async function find(q){
    const r = {code:q.code || '', raw:q.raw || q.code || '', isbn:UB.isbn13(q.code || ''), title:q.title || '', author:q.author || '', year:q.year || '', kind:q.kind || 'book',
      edition:q.edition || '', list:q.list || UB.addonPrice(q.raw) || null, listFrom:q.list ? 'typed' : UB.addonPrice(q.raw) ? 'barcode' : '', printed:q.printed || null, seen:q.seen || '', sure:q.sure || '', how:q.how || 'typed',
      store:null, offers:[], quote:null, matches:[], cond:'G', sold:'', asking:'', used:false, at:new Date().toISOString(), notes:[]};
    // 1. our store, live from Shopify
    if (live()){
      try {
        const {data, error} = await within(A.sb.functions.invoke('shopify-sync', {body:{action:'price-look', code:r.code, title:r.code ? '' : r.title}}), 9000) || {};
        if (!error && data && Array.isArray(data.hits)){
          const hit = r.code ? pickHit(data.hits, r.code) : (data.hits.length === 1 ? data.hits[0] : null);
          if (hit) r.store = {title:hit.title, price:hit.price, compare_at:hit.compare_at, available:hit.available, on_hand:hit.on_hand, status:hit.status, vendor:hit.vendor, cost:hit.cost, from:'live'};
          else if (!r.code && data.hits.length > 1) r.matches = data.hits.slice(0, 6);
        } else if (error) r.notes.push('Shopify live check didn\'t answer; using the last sync.');
      } catch(e){ r.notes.push('Shopify live check didn\'t answer; using the last sync.'); }
    }
    // 2. the last sync / the demo store
    if (!r.store){
      const it = invHit(r.code, r.code ? '' : r.title);
      if (it) r.store = {title:it.t, price:it.price, available:it.have, on_hand:it.have, status:'active', vendor:it.vendor || '', cost:seeCost() ? it.cost : undefined, from:A.demo ? 'demo' : 'sync'};
      else if (r.code && A.scanner && A.scanner.lookup){
        try { const s = await within(A.scanner.lookup(r.code), 6000);
          if (s && s.title){ r.title = r.title || s.title; r.author = r.author || s.author || '';
            if (s.from === 'inventory' || s.from === 'shopify' || (s.from === 'titles' && s.inStore)) r.store = {title:s.title, price:s.price != null ? +s.price : null, available:s.onhand, on_hand:s.onhand, status:'active', vendor:s.vendor || '', from:'sync'}; } } catch(e){}
      }
    }
    if (r.store){ r.title = r.title || r.store.title; }
    // 3. the title catalog: cover price, vendors, the special-order price (cost only comes back for managers)
    if (live() && (r.isbn || r.code || r.title)){
      try {
        const res = await within(A.sb.rpc('search_titles', {p_q:r.isbn || r.code || r.title, p_limit:1, p_qty:1}), 6000);
        const t = res && res.data && res.data[0];
        if (t && (!r.isbn || t.item_key === r.isbn || t.isbn13 === r.isbn)){
          r.title = r.title || t.title; r.author = r.author || t.contributors || ''; r.isbn = r.isbn || t.isbn13 || '';
          r.publisher = t.publisher || ''; r.format = t.format || ''; r.year = r.year || (t.pub_date ? String(t.pub_date).slice(0, 4) : '');
          if (t.list_price > 0){ r.list = +t.list_price; r.listFrom = 'catalog'; }
          r.offers = (t.offers || []).slice(0, 3);
          const best = r.offers.find(o => o.quote && o.quote.price); if (best) r.quote = best.quote;
          if (!r.store && t.store && (t.store.price != null || t.store.available != null)) r.store = {title:t.title, price:t.store.price, available:t.store.available, on_hand:t.store.on_hand, status:'active', from:'sync'};
        }
      } catch(e){}
    }
    // 4. Open Library: title, author and first year, so an old book gets the "check sold prices" flag
    if (r.isbn && (!r.title || !r.year) && r.kind === 'book'){
      try { const res = await within(fetch('https://openlibrary.org/search.json?limit=1&fields=title,author_name,first_publish_year&isbn=' + r.isbn), 6000);
        const j = res && res.ok ? await res.json() : null, d = j && j.docs && j.docs[0];
        if (d){ r.title = r.title || d.title || ''; r.author = r.author || (d.author_name || [])[0] || ''; r.year = r.year || (d.first_publish_year ? String(d.first_publish_year) : ''); } } catch(e){}
    }
    if (!r.list && r.printed){ r.list = r.printed; r.listFrom = 'printed'; }
    if (!r.title) r.title = r.code ? 'Not found (' + (r.raw || r.code) + ')' : '';
    r.used = !r.store && ST.isOld({year:r.year, isbnRaw:r.raw, isbn:r.isbn, list:r.list}) && r.kind === 'book';
    return r;
  }
  async function check(q){
    busy = 'Looking it up…'; cur = null; A.route();
    try { cur = await find(q); } catch(e){ toast('That look-up failed. Try again, or type the title.', {mood:'worried'}); }
    busy = '';
    if (cur){ const m = M(), p = answerPrice(cur);
      m.log.unshift({at:cur.at, title:cur.title, code:cur.code, how:cur.how, price:p ? p.price : null, where:p ? p.where : 'none', by:A.me()}); m.log = m.log.slice(0, 30); A.save(); }
    A.route();
  }
  function onScan(code, how, raw){
    const p = UB.parseCode(code);
    if (p){ toast('That\'s one of our used-book stickers' + (p.price ? ': $' + p.price : '') + '. The price is on the sticker.'); return; }
    check({code, raw:raw || code, how:how === 'typed' ? 'typed' : 'scan'});
  }
  function onText(text, how){
    const p = parsePasted(text); if (!p){ toast('Type a title, or the numbers under the barcode.', {mood:'thinking'}); return; }
    check(Object.assign(p, {how:how || 'typed'}));
  }
  async function readPhoto(){
    const img = A.scanner && await A.scanner.photo({max:1600, quality:0.82}); if (!img) return;
    if (!live()){ toast('Reading a photo needs the live app. Scan or type it for now.', {mood:'thinking'}); return; }
    busy = 'Reading the photo…'; cur = null; A.route();
    try {
      const {data, error} = await A.sb.functions.invoke('doc-import', {body:{mode:'item', image:img}});
      if (error) await A.fnThrow('doc-import', error, null, {busy:'The reader is busy. Try again in a minute.', limit:'That\'s today\'s photo limit for this login.', 'too-long':'Take the photo again a little farther away.'});
      if (data && data.error) throw new Error(data.hint || data.error);
      takeItem(data);
    } catch(e){ busy = ''; toast(e.message || 'The photo could not be read. Scan or type it.', {mood:'worried'}); A.route(); }
  }
  function takeItem(d){
    busy = '';
    if (!d || !d.title){ toast('Nothing readable in that photo. Try the front cover, flat and in good light.', {mood:'thinking'}); A.route(); return; }
    const code = UB.isbn13(d.isbn) || d.upc || '';
    return check({code, raw:d.isbn || d.upc || '', title:d.title, author:d.author, year:d.year, kind:d.kind, edition:d.edition, printed:d.printed_price, seen:d.seen, sure:d.sure, how:'photo'});
  }
  A.priceLookTakeItem = takeItem; // the test feeds a reader answer through the same path

  // What the customer is told, and where it comes from. {price, where, why}
  function answerPrice(r){
    if (!r) return null;
    const L = r.manualLead || lead(r);
    if (L === 'shelf' && r.store && r.store.price > 0) return {price:+r.store.price, where:'shelf', why:'Our price in Shopify'};
    if (L === 'used'){ const p = ST.priceOf({year:r.year, isbnRaw:r.raw, isbn:r.isbn, list:r.list, cond:r.cond, sold:r.sold, asking:r.asking, manual:r.manual}, {used:usedSet(), intake:intakeSet()});
      return {price:p.price, where:'used', why:p.why, check:p.check}; }
    if (L === 'new' && r.list > 0 && orderable(r)) return {price:+r.list, where:'new', why:'New copy at the cover price'};
    if (L === 'new' && r.quote && r.quote.price) return {price:+r.quote.price, where:'new', why:'Special order price'};
    return null;
  }

  // A cover price we could really order at today: from the catalog, or printed on a book that isn't old.
  const orderable = r => r.listFrom === 'catalog' || (r.list > 0 && !r.used && !ST.isOld({year:r.year, isbnRaw:r.raw, isbn:r.isbn, list:r.list}));

  // ---------- drawing ----------
  function view(v){
    v.append(head('Stock · ' + A.site().name, 'Price check', 'Hold it up, get the price: ours if it\'s on the shelf, a new copy if we can order it, or a fair used price with the reason.'));
    v.append(methodCard());
    if (busy) v.append(h('div',{class:'card'}, h('p',{class:'muted', 'aria-live':'polite'}, busy)));
    if (cur) cardsFor(safe(cur, seeCost())).forEach(c => c && v.append(c));
    else if (!busy) v.append(whichCard(false));
    const m = M(); if (m.log.length) v.append(logCard(m));
    if (seeCost()) v.append(settingsCard(m));
    if (showCustomer && cur) v.append(customerView(cur));
    // a code carried here from the scan panel on another screen
    const carried = A.scanner && A.scanner.take && A.scanner.take(); if (carried) setTimeout(() => onScan(carried, 'scan', carried), 0);
  }

  function methodCard(){
    const box = h('div',{class:'card'});
    const tabs = h('div',{class:'pl-methods', role:'tablist', 'aria-label':'How to check the price'});
    METHODS.forEach(x => tabs.append(h('button',{type:'button', role:'tab', 'aria-selected':String(method === x.id), class:'pl-method' + (method === x.id ? ' on' : ''), onclick:() => setMethod(x.id)},
      h('span',{class:'pl-ic', 'aria-hidden':'true'}, x.ic), h('b',null, x.t), h('span',{class:'small muted'}, x.d))));
    box.append(tabs);
    const area = h('div',{class:'pl-area', role:'tabpanel'});
    if (method === 'scan'){
      const f = A.scanner ? A.scanner.field(onScan, {placeholder:'Scan, or type the barcode numbers, then Enter', label:'Barcode to price check'}) : null;
      if (f) area.append(h('div',{class:'row'}, f.input, f.cam), f.box);
      area.append(hint('Point a Bluetooth scanner anywhere on this screen, or tap Scan with camera. Older books (before about 1975) have no barcode: use a photo.'));
    } else if (method === 'photo'){
      area.append(h('button',{class:'btn', type:'button', onclick:readPhoto}, '📷 Take the photo'),
        hint('Front cover flat and in good light works best. For an old book, the copyright page (the back of the title page) says the year and printing. Each photo counts toward this login\'s daily photo limit.'));
    } else if (method === 'lens'){
      const t = h('textarea',{rows:'2', placeholder:'Paste what Lens found: a title, an ISBN or a link', 'aria-label':'What Google Lens found'});
      const paste = async () => { try { const x = await navigator.clipboard.readText(); if (x){ t.value = x; onText(x, 'lens'); } else toast('Nothing copied yet. In Lens, press and hold the title, then Copy.'); }
        catch(e){ toast('This browser won\'t let the app read what you copied. Press and hold the box, then Paste.', {mood:'thinking'}); } };
      area.append(h('div',{class:'row'}, h('a',{class:'btn', href:lensHref(UA()), target:'_blank', rel:'noopener'}, '🌐 Open Google Lens'),
        h('button',{class:'btn ghost', type:'button', onclick:paste}, '📋 Paste what I copied')),
        isIos(UA()) ? hint('On iPhone and iPad, Lens lives in the Google app: open it and tap the camera in the search bar. Then copy the title and come back.') : null,
        hint('Lens shows what it is and prices from other stores. It can\'t send the answer back to this app, so copy the title (or the link) in Lens, come back, and paste it.'),
        t, h('button',{class:'btn ghost sm', type:'button', onclick:() => onText(t.value, 'lens')}, 'Price check this'));
    } else {
      const t = h('input',{type:'text', placeholder:'Title, author, or ISBN, then Enter', 'aria-label':'Title or ISBN to price check'});
      t.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); onText(t.value, 'typed'); } });
      area.append(t, h('button',{class:'btn ghost sm', type:'button', onclick:() => onText(t.value, 'typed')}, 'Price check'));
    }
    box.append(area);
    return box;
  }

  // The plain tradeoffs, for whoever picks the way (Christian asked for the choice; this says what each one costs).
  function whichCard(open){
    const row = (t, good, bad) => h('li',null, h('b',null, t), h('br'), '👍 ' + good, h('br'), '👎 ' + bad);
    return h('details',{class:'card soft', open:open ? '' : null}, h('summary',null,'Which way should I use?'),
      h('ul',{class:'small'},
        row('Scan the barcode', 'One second, the exact edition, free, and it works on the store tablet with the Bluetooth scanner.', 'Needs a barcode. Books from before about 1975 and many gifts have none.'),
        row('Photo, our reader', 'Reads covers, spines and old copyright pages, then goes straight to our price, our count and the used-price rule. The answer stays in the app.', 'Needs the internet. Uses a little paid AI per photo (counted toward the daily photo limit). Slower than a scan; a person checks the title it read.'),
        row('Google Lens', 'Free, and very good at recognizing almost anything, including gifts, games and toys. Shows what other stores ask.', 'Can\'t send its answer back to this app: you copy and paste. Its prices are other stores\' asking prices, not ours and not what things sold for. The photo goes to Google.'),
        row('Type it', 'Always works.', 'Slowest, and typos find the wrong edition.')),
      hint('Start with the barcode. No barcode on a book: our photo. Not a book and not in our system: Google Lens.'));
  }

  function cardsFor(r){
    const out = [], ans = answerPrice(r), L = r.manualLead || lead(r);
    // the answer
    const top = h('div',{class:'card', id:'pl-answer'});
    top.append(h('h2',{style:'margin:0'}, r.title || 'Unknown item'), h('p',{class:'small muted'}, [r.author, r.edition, r.year, r.isbn ? 'ISBN ' + r.isbn : (r.code ? 'Code ' + r.code : ''), r.how === 'photo' ? 'read from the photo' + (r.sure ? ' (' + r.sure + ')' : '') : r.how === 'lens' ? 'from Google Lens' : ''].filter(Boolean).join(' · ')));
    if (r.seen && r.sure !== 'high') top.append(h('p',{class:'small muted'}, 'Read on it: “' + r.seen + '”. Check that\'s the right item.'));
    if (ans){
      top.append(h('p',{class:'pl-price'}, money(ans.price)), h('p',{class:'small' + (ans.check ? '' : ' muted')}, (ans.check ? '🔎 ' : '') + ans.why));
      top.append(h('div',{class:'row'}, h('button',{class:'btn', type:'button', onclick:() => { showCustomer = true; A.route(); }}, '👀 Show the customer'),
        L !== 'used' && r.kind === 'book' ? h('button',{class:'btn ghost sm', type:'button', onclick:() => { r.manualLead = 'used'; cur.manualLead = 'used'; A.route(); }}, 'It\'s a used copy') : null,
        L === 'used' && (r.store || r.list) ? h('button',{class:'btn ghost sm', type:'button', onclick:() => { cur.manualLead = r.store ? 'shelf' : 'new'; A.route(); }}, 'It\'s new') : null));
    } else top.append(h('p',null, r.title ? 'No price found in our store or the catalog.' : 'Nothing found.'), hint('Try the photo or Google Lens, or check what copies sold for below.'));
    (r.notes || []).forEach(n => top.append(h('p',{class:'small muted'}, n)));
    out.push(top);
    if (r.matches && r.matches.length) out.push(h('div',{class:'card'}, h('h3',null,'Which one?'), h('ul',{class:'small'}, r.matches.map(x => h('li',null,
      h('button',{class:'linkbtn', type:'button', onclick:() => check({code:x.barcode || x.sku, raw:x.barcode || x.sku, how:r.how})}, x.title), ' · ' + (x.price != null ? money(x.price) : '') + ' · ' + (x.available || 0) + ' on hand')))));
    out.push(shelfCard(r), newCard(r), usedCard(r, L === 'used'));
    out.push(h('div',{class:'card soft'}, h('h3',null,'Look it up yourself'), h('div',{class:'row small'}, webLinks(r).map(([t, u]) => h('a',{href:u, target:'_blank', rel:'noopener', class:'btn ghost sm'}, t))),
      hint('Sold prices are what copies really went for. Asking prices (AbeBooks, Google Shopping) are hopes: knock about a fifth off.')));
    return out;
  }

  function shelfCard(r){
    const s = r.store;
    if (!s) return h('div',{class:'card'}, h('h3',null,'🏬 Our store'), h('p',null,'Not in our Shopify.'));
    const from = s.from === 'live' ? 'Live from Shopify just now' : s.from === 'demo' ? 'Demo store' : 'From the last Shopify sync (not live)';
    const box = h('div',{class:'card'}, h('h3',null,'🏬 Our store'),
      h('p',null, h('b',{style:'font-size:1.2rem'}, s.price != null ? money(s.price) : 'No price set'), s.compare_at > s.price ? h('span',{class:'small muted'}, ' (was ' + money(s.compare_at) + ')') : null),
      h('p',null, s.available > 0 ? s.available + ' on the shelf' : 'None on hand right now' + (s.status === 'active' ? '' : ' · ' + (s.status || '') + ' in Shopify')),
      h('p',{class:'small muted'}, from + (s.vendor ? ' · ' + s.vendor : '')));
    if (s.cost != null && seeCost() && s.price > 0){
      const mc = marginCheck(+s.price, +s.cost, M().set.minMargin);
      if (mc) box.append(h('p',{class:'small'}, 'Cost ' + money(s.cost) + ' · margin ' + pct(mc.margin) + ' ' + (mc.ok ? '✓' : '⚠ under your ' + pct(M().set.minMargin) + ' rule: ' + money(mc.need) + ' keeps it')),
        h('p',{class:'small muted'}, 'Only managers and the owner see cost and margin.'));
    }
    if (!(s.available > 0)) box.append(hint('Not on the shelf? Check the holds shelf and the back. If it\'s really gone, the "New copy" card says how fast we can get one.'));
    return box;
  }

  function newCard(r){
    if (r.kind !== 'book' && !r.list) return null;
    if (r.store && !r.list && !r.offers.length) return null; // on our shelf and nothing more to say
    if (r.list && !orderable(r) && !r.offers.length) return h('div',{class:'card'}, h('h3',null,'📦 New copy'),
      h('p',{class:'small muted'}, 'The ' + money(r.list) + ' printed on it is from when it was new. This edition is likely out of print: price it as used.'));
    const box = h('div',{class:'card'}, h('h3',null,'📦 New copy'));
    if (!r.list && !(r.quote && r.quote.price) && !r.offers.length){ box.append(h('p',{class:'small muted'}, 'No new price found. If it\'s still in print, the cover price is on the back, usually above the barcode.')); return box; }
    if (r.list) box.append(h('p',null, 'Cover price ', h('b',null, money(r.list))));
    if (r.quote && r.quote.price && (!r.list || Math.abs(r.quote.price - r.list) > 0.01)) box.append(h('p',null, 'Special order price ', h('b',null, money(r.quote.price))));
    const o = r.offers.find(x => x.availability === 'in_stock' || x.availability === 'low') || r.offers[0];
    if (o) box.append(h('p',{class:'small'}, o.availability === 'in_stock' || o.availability === 'low' ? 'We can order it: ' + (o.lead_days ? 'about ' + o.lead_days + ' days' : 'in stock at a supplier') : 'Supplier stock: ' + String(o.availability || 'unknown').replace(/_/g, ' ')));
    if (seeCost() && o && o.cost != null && r.list){
      const mc = marginCheck(+r.list, +o.cost, M().set.minMargin);
      if (mc) box.append(h('p',{class:'small'}, 'Cost ' + money(o.cost) + ' from ' + (o.vendor || 'the supplier') + ' · margin at cover ' + pct(mc.margin) + ' ' + (mc.ok ? '✓ meets your ' + pct(M().set.minMargin) + ' rule' : '⚠ under your ' + pct(M().set.minMargin) + ' rule: ' + money(mc.need) + ' keeps it, above the cover price')));
    }
    if (A.VIEWS.wantbook && A.viewOn('wantbook')) box.append(h('a',{class:'btn ghost sm', href:'#/wantbook'}, 'Order it for the customer'));
    return box;
  }

  function usedCard(r, open){
    if (r.kind !== 'book') return null;
    const p = ST.priceOf({year:r.year, isbnRaw:r.raw, isbn:r.isbn, list:r.list, cond:r.cond, sold:r.sold, asking:r.asking, manual:r.manual}, {used:usedSet(), intake:intakeSet()});
    const chips = h('div',{class:'row', role:'radiogroup', 'aria-label':'Condition'});
    UB.CONDS.forEach(c => chips.append(h('button',{type:'button', class:'btn sm ' + (cur.cond === c.id ? '' : 'ghost'), role:'radio', 'aria-checked':String(cur.cond === c.id), title:c.d,
      onclick:() => { cur.cond = c.id; cur.manualLead = 'used'; A.route(); }}, c.t)));
    const inp = (k, ph, lab) => { const x = h('input',{type:'text', inputmode:'decimal', value:cur[k] || '', placeholder:ph, 'aria-label':lab, style:'max-width:9em'});
      x.addEventListener('change', () => { cur[k] = k === 'manual' ? (+x.value || null) : x.value; cur.manualLead = 'used'; A.route(); }); return x; };
    const listIn = h('input',{type:'number', step:'0.01', min:'0', inputmode:'decimal', value:cur.list || '', placeholder:'e.g. 7.99', 'aria-label':'Cover price', style:'max-width:6em'});
    listIn.addEventListener('change', () => { cur.list = +listIn.value || null; A.route(); });
    return h('details',{class:'card', open:open ? '' : null}, h('summary',null, h('b',null,'📚 Used copy: ' + money(p.price))),
      h('p',{class:'small' + (p.check ? '' : ' muted')}, (p.check ? '🔎 ' : '') + p.why), chips,
      h('div',{class:'grid small'}, h('label',null,'Sold $ ', inp('sold', 'e.g. 12, 15', 'Sold prices')), h('label',null,'Asking $ ', inp('asking', 'e.g. 20, 35', 'Asking prices')),
        h('label',null,'Cover $ ', listIn), h('label',null,'Your price $ ', inp('manual', 'auto', 'Your price'))),
      h('div',{class:'row small'}, ST.searchLinks({title:r.title, author:r.author, isbn:r.isbn}).slice(0, 2).map(([t, u]) => h('a',{href:u, target:'_blank', rel:'noopener', class:'btn ghost sm'}, t))),
      hint('Sold prices count twice. Asking prices are cut ' + Math.round((intakeSet().discount || 0.2) * 100) + '% first. Nothing typed: the condition share of the cover price.'),
      h('div',{class:'row small'}, A.VIEWS.stack && A.viewOn('stack') ? h('a',{class:'linkbtn', href:'#/stack'}, 'A whole stack? Price a stack') : null,
        A.VIEWS.intake && A.viewOn('intake') ? h('a',{class:'linkbtn', href:'#/intake'}, '📜 Old, signed or rare? Old and rare books') : null));
  }

  // Turn the screen around: the price, big. Never cost, margin or stock counts.
  function customerView(r){
    const a = answerPrice(r); if (!a) return null;
    const close = () => { showCustomer = false; A.route(); };
    const ov = h('div',{class:'pl-customer', role:'dialog', 'aria-label':'Price for the customer', tabindex:'0', onclick:close},
      h('p',{class:'pl-ct'}, r.title), r.author ? h('p',{class:'pl-ca'}, r.author) : null,
      h('p',{class:'pl-cp'}, money(a.price)), h('p',{class:'pl-cw'}, a.where === 'used' ? 'Used copy' : a.where === 'new' ? 'New copy' : 'In the store'),
      h('p',{class:'pl-cx'}, 'Tap anywhere to close'));
    ov.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    setTimeout(() => ov.focus(), 0);
    return ov;
  }

  function logCard(m){
    const where = {shelf:'our price', new:'new copy', used:'used', none:'not found'};
    return h('details',{class:'card soft'}, h('summary',null,'Recent price checks (' + m.log.length + ')'),
      h('ul',{class:'small'}, m.log.slice(0, 15).map(l => h('li',null, new Date(l.at).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'}) + ' · ' + (l.title || l.code) + ' · ' + (l.price != null ? money(l.price) + ' (' + where[l.where] + ')' : 'no price') + ' · ' + l.how))),
      hint('Kept so a second ask for the same book is quick. No costs are kept here.'));
  }

  function settingsCard(m){
    const mm = h('input',{type:'number', min:'0', max:'80', step:'1', value:Math.round(m.set.minMargin * 100), 'aria-label':'Margin rule percent', style:'max-width:5em'});
    mm.addEventListener('change', () => { m.set.minMargin = Math.max(0, Math.min(80, +mm.value || 0)) / 100; A.save(); A.route(); });
    return h('details',{class:'card soft'}, h('summary',null,'Price check rules (managers and owner)'),
      h('label',{class:'small'}, 'Margin rule for new copies: ', mm, ' %'),
      hint('Cost and margin show only for managers and the owner, and never on Show the customer. Used prices follow Price used books (condition shares) and Old and rare books (sold and asking).'),
      whichCard(false));
  }

  A.register({id:'pricelook', name:'Price check', what:'Hold up a book or item and get its price: scan the barcode, take a photo our reader reads, or use Google Lens and paste the answer. Shows our Shopify price and count, a new copy\'s price, or a used price with its reason.', tiers:['staff','lead','manager','owner'],
    views:{pricelook:{t:'Price check', ic:'💲', render:view, area:'stock', group:'Shelves'}}});
  if (A.addScreenTips) A.addScreenTips({pricelook:'Pick a way (barcode is fastest), then read the big price and the line under it. Show the customer turns the screen around with the price only.'});
})();
