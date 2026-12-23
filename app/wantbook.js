// "Order a book for a customer": one book, one customer, while they are still standing at the counter.
// Christian, Dec 5 2026, after a customer asked for "A Tale of Two Rivers" (a small-press Schiffer hardcover) and then
// declined because about a week was too slow: "We need an auto request for this."
//   1. When do they need it? Asked FIRST, because speed decided that sale.
//   2. What did they ask for? Type it, paste the text from a screenshot of a search (on a phone, press and hold the text in
//      the photo and Copy), scan the barcode, or (optional, AI) send the photo and the app reads the titles off it.
//   3. Pick the edition. If the search showed several books with that name, the screen says so: ask which one they mean.
//   4. Every way to get a NEW copy, side by side: what it costs us, the margin at list price, when it would get here,
//      and whether that is in time. "Fastest" and "best margin" are both marked, so staff can offer speed or price.
//   5. The words to say to the customer, with the price and the date.
//   6. They say yes -> a request for the owner's OK (nothing is bought from this screen). They say no -> tap why
//      (too slow, price, wants used...), so declines are counted and the reasons show up over time.
//   7. Owner or manager: Approve -> it becomes a one-book customer list on "Order a customer's list" (vendor trail,
//      order number, special order, order log all work from there). Publisher-direct orders get an email drafted.
// Rules only (ISBN tables, the store's vendor settings, Open Library); the photo reader is the one optional AI step and
// a person always picks the edition. Data: the shared 'wants' list (app/jot.js), so anyone can make a request.
(function(){
  'use strict';
  const LO = (typeof module !== 'undefined' && module.exports) ? require('./listorder.js') : window.SSListOrder;

  // ---------- reading what they asked for ----------
  // Works on typed asks ("tale of two rivers by lasko") and on text copied out of a search-result screenshot
  // ("... most commonly refers to Ronald F. Lasko's 2013 book on fly fishing ...").
  function parseAsk(text){
    const raw = String(text || '').replace(/\s+/g, ' ').trim();
    const out = {raw, title:'', author:'', year:'', isbn:'', others:[]};
    if (!raw) return out;
    const code = /(?:97[89][\d-]{10,14}|\b\d{9}[\dXx]\b)/.exec(raw); if (code && LO.isbn13(code[0])) out.isbn = LO.isbn13(code[0]);
    const q = /["“]([^"”]{3,120})["”]/.exec(raw); // a quoted title is the title
    const poss = /\b([A-Z][a-z]+(?:\s[A-Z]\.?)*(?:\s[A-Z][a-z]+)+)['’]s\s+(?:(\d{4})\s+)?(?:book|novel|memoir|guide|history)/.exec(raw);
    const by = /^(.+?)\s+by\s+([A-Za-z][\w.'’ -]{2,60})$/i.exec(raw.replace(/[.?!]+$/, ''));
    if (q) out.title = q[1].trim();
    if (poss){ out.author = poss[1]; out.year = poss[2] || ''; }
    if (!out.title && by){ out.title = by[1].trim(); out.author = out.author || by[2].trim(); }
    if (!out.title){ out.title = raw.replace(code ? code[0] : '', '').replace(/^(she|he|they|customer)\s+(wants|needs|asked for)\s+/i, '').trim().slice(0, 120); }
    // "Arizona History Book (Stanley C. Brown): The Tale of Two Rivers" -> another book with the same name
    const re = /\(([A-Z][\w.]*(?:\s[A-Z][\w.]*)+)\)\s*:\s*([^.;]{3,80})/g; let m;
    while ((m = re.exec(raw))){ const who = m[1].trim(); if (who !== out.author) out.others.push({author:who, title:m[2].replace(/\s+(covers|is|focuses|about|tells|follows)\b.*$/i, '').trim()}); }
    if (!out.year){ const y = /\b(19[5-9]\d|20[0-4]\d)\b/.exec(raw); if (y && poss) out.year = y[1]; }
    return out;
  }
  // Several different books (different authors) behind one title: staff must ask which one.
  function ambiguous(cands){
    const who = new Set((cands || []).map(c => String(c.author || '').toLowerCase().split(',')[0].trim()).filter(Boolean));
    return who.size > 1;
  }

  // ---------- small presses: who sells their books new, and how ----------
  // Facts from each publisher's own retailer page or Faire shop (checked Dec 5 2026). Discounts that a publisher does
  // not publish stay null: the person types the cost once they have the quote.
  const PRESSES = {
    schiffer:{t:'Schiffer Publishing', prefixes:['9780764','978088740'], name:/schiffer/i, email:'customercare@schifferbooks.com', phone:'610-593-1777',
      site:'https://schifferbooks.com/pages/customer-care-center', shipsIn:1, transit:4, off:null,
      note:'Bookstores can open an account with terms; orders usually ship within 24 hours. The discount isn\'t published: ask in the email.',
      faire:{min:150, lead:10, note:'Schiffer\'s Faire shop: $150 minimum per order.'}},
    arcadia:{t:'Arcadia Publishing / The History Press', prefixes:['9780738','9781467'], name:/arcadia|history press/i, site:'https://arcadiapublishing.com/pages/retailers', shipsIn:2, transit:5, off:null,
      note:'Local history. Retailer accounts through their retailer page.'},
    dover:{t:'Dover Publications', prefixes:['9780486'], name:/dover/i, site:'https://store.doverpublications.com/pages/retailers', shipsIn:2, transit:5, off:null,
      note:'Retailer accounts through their retailer page.'}};
  function pressOf(isbn, pub){
    const i = LO.isbn13(isbn); let best = '', k = '';
    if (i) Object.entries(PRESSES).forEach(([id, p]) => p.prefixes.forEach(x => { if (i.startsWith(x) && x.length > best.length){ best = x; k = id; } }));
    if (!k && pub){ const m = Object.entries(PRESSES).find(([, p]) => p.name.test(pub)); if (m) k = m[0]; }
    return k ? Object.assign({id:k}, PRESSES[k]) : null;
  }

  // ---------- every way to get a new copy ----------
  // input: {isbn, pub, list, today, needBy, set (listorder settings), typed:{amazon, amazonFast, direct, faire, ...},
  //         fastDays (Amazon Prime/expedited days, default 2)}
  // Each option: {id, t, cost, src, margin, ok (meets target), at (arrives), fit (ok/tight/late), open, why, min, note}
  function options(inp){
    const set = inp.set || {target:0.5, channels:{}}, target = set.target || 0.5, list = +inp.list || 0, typed = inp.typed || {};
    const g = LO.groupOf(inp.isbn, inp.pub).g, press = pressOf(inp.isbn, inp.pub), out = [];
    // Shipping per copy is part of the cost (Christian, Dec 17: margin is checked AFTER shipping, before any quote).
    // Typed prices (Amazon, used sellers, a publisher's quote) already include it; for % off list we add the channel's
    // per-copy shipping (store setting channels[id].ship, else SHIP_EACH).
    const shipOf = (id, src) => /typed|quote/.test(src || '') ? 0 : +(((set.channels || {})[id] || {}).ship ?? SHIP_EACH[id] ?? 0) || 0;
    const mk = (id, t, cost, src, lead, extra) => {
      const base = cost == null || cost === '' || !(+cost > 0) ? null : +cost, ship = base == null ? 0 : shipOf(id, src);
      const c = base == null ? null : Math.round((base + ship) * 100) / 100;
      const m = c != null && list ? (list - c) / list : null, ar = LO.arrival(inp.today, lead, inp.needBy || '');
      out.push(Object.assign({id, t, cost:c, src:c == null ? '' : src, margin:m, ok:m == null ? null : m >= target - 0.001, need:c != null ? LO.priceFor(c, target) : null,
        at:ar.at, fit:ar.fit, lead, open:true, why:'', ship}, extra || {}));
    };
    const route = (set.routes && set.routes[g]) || LO.ROUTES[g] || LO.ROUTES.other;
    route.forEach(id => {
      if (id === 'amazon' || id === 'ebay' || id === 'abebooks') return; // added below, with their own rules
      const c = LO.chan(set, id); if (LO.blocked(c.t)) return;
      const cost = typed[id] != null ? typed[id] : (c.off != null && list ? Math.round(list * (1 - c.off) * 100) / 100 : null);
      mk(id, c.t, cost, typed[id] != null ? 'typed' : c.off != null ? Math.round(c.off * 100) + '% off list' : '', LO.leadFor(set, id, g),
        {open:!!c.open, why:c.open ? '' : (c.why || 'account not open'), min:+c.min || 0, note:c.note || ''});
    });
    if (press){
      mk('direct', press.t + ' (direct)', typed.direct, 'their quote', press.shipsIn + press.transit,
        {press:press.id, note:press.note, email:press.email || '', phone:press.phone || '', site:press.site, quote:typed.direct == null});
      if (press.faire && !out.some(o => o.id === 'faire')){ const c = LO.chan(set, 'faire');
        const cost = typed.faire != null ? typed.faire : (c.off != null && list ? Math.round(list * (1 - c.off) * 100) / 100 : null);
        mk('faire', 'Faire (' + press.t + ' shop)', cost, typed.faire != null ? 'typed' : 'about ' + Math.round((c.off || 0) * 100) + '% off list (check Faire)', press.faire.lead,
          {open:!!c.open, why:c.open ? '' : (c.why || 'account not open'), min:press.faire.min, note:press.faire.note}); }
    }
    // Amazon Business: two speeds, both new copies only. Prices are typed (no public feed for a store's business price).
    const az = LO.chan(set, 'amazon');
    if (az.open){
      mk('amazon', 'Amazon Business (standard)', typed.amazon, 'typed', LO.leadFor(set, 'amazon', g), {typeIt:typed.amazon == null, note:'New copies sold by Amazon.com, not marketplace "like new".'});
      mk('amazonFast', 'Amazon (Prime / fastest shipping)', typed.amazonFast != null ? typed.amazonFast : typed.amazon, 'typed', inp.fastDays || 2,
        {typeIt:typed.amazonFast == null && typed.amazon == null, fast:true, note:'Pick the fastest delivery date Amazon shows; type the price with that shipping.'});
    }
    if (inp.usedOk) Object.entries(USED).forEach(([id, u]) => {
      if (LO.blocked(u.t)) return;
      mk('u_' + id, u.t, typed['u_' + id], 'typed, with shipping', u.lead, {used:true, typeIt:typed['u_' + id] == null, cond:typed['u_' + id + 'Cond'] || '', site:u.site(inp.isbn || inp.title || ''), note:u.note});
    });
    return out;
  }
  // Used copies: only when the customer says used is fine (customer orders are new copies by default; Christian, Dec 4).
  // Christian, Dec 5: "often if it's used, it's hard to know where to bring them in." So every used marketplace is listed
  // with a search link; staff type the price WITH shipping and the condition they see. Days are typical for independent
  // sellers shipping media mail to Wisconsin, not a promise: the listing's own delivery date wins.
  const USED = {
    abebooks:{t:'AbeBooks (used)', lead:9, site:q => 'https://www.abebooks.com/servlet/SearchResults?kn=' + encodeURIComponent(q), note:'Independent booksellers; condition graded by each seller.'},
    ebay:{t:'eBay (used)', lead:7, site:q => 'https://www.ebay.com/sch/i.html?_sacat=267&_nkw=' + encodeURIComponent(q), note:'Check seller feedback and the photos.'},
    thriftbooks:{t:'ThriftBooks (used)', lead:8, site:q => 'https://www.thriftbooks.com/browse/?b.search=' + encodeURIComponent(q), note:'Their own warehouses; cheap, slower shipping.'},
    biblio:{t:'Biblio (used)', lead:9, site:q => 'https://www.biblio.com/search.php?keyisbn=' + encodeURIComponent(q), note:'Independent booksellers.'},
    alibris:{t:'Alibris (used)', lead:9, site:q => 'https://www.alibris.com/booksearch?keyword=' + encodeURIComponent(q), note:'Independent booksellers.'}};
  const CONDS = ['Like new','Very good','Good','Acceptable'];
  // Typical shipping per copy when buying at a % off list, until the store types its own (Settings, per channel).
  // PRH, Faire and the publisher accounts ship a special order inside the store's regular order (free freight over the
  // minimum), so a single copy adds nothing; a one-book publisher-direct parcel or a wholesaler box share does.
  const SHIP_EACH = {prh:0, faire:0, ssd:0, hbg:0, scholastic:0, bookazine:2, direct:6};

  // ---------- what was said at the counter ----------
  // "she wants the third wandering inn by christmas, used is fine, for Heidi" -> {ask, needBy, usedOk, name, newOnly}
  // Works on spoken words (dictation has no punctuation) and on typed notes. today = 'YYYY-MM-DD'.
  const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
  const DAYS = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  const ORD = {first:1, second:2, third:3, fourth:4, fifth:5, sixth:6, seventh:7, eighth:8, ninth:9, tenth:10};
  function parseSpoken(text, today){
    let t = ' ' + String(text || '').replace(/\s+/g, ' ').trim() + ' ';
    const out = {ask:'', needBy:'', needWords:'', usedOk:false, newOnly:false, name:''};
    const cut = re => { const m = re.exec(t); if (m) t = t.replace(m[0], ' '); return m; };
    // used / new
    if (cut(/[,.]?\s*(?:a\s+)?used(?:\s+(?:is|copy|one|copies))?\s*(?:is\s+)?(?:fine|ok|okay|good|works)\b/i) || cut(/\b(?:doesn'?t|does not|don'?t) (?:mind|care if it'?s?) used\b/i)) out.usedOk = true;
    else if (cut(/\b(?:has to be|must be|only|wants? it)\s+new\b/i)) out.newOnly = true;
    // when
    const d0 = new Date((today || new Date().toISOString().slice(0, 10)) + 'T12:00:00');
    const iso = d => d.toISOString().slice(0, 10);
    const ahead = (mo, day) => { const d = new Date(d0); d.setMonth(mo, day); if (d < d0) d.setFullYear(d.getFullYear() + 1); return iso(d); };
    let m;
    if ((m = cut(/\b(?:by|before|for|needs? it (?:by|for))\s+christmas(?:\s+eve)?\b/i))){ out.needBy = ahead(11, /eve/i.test(m[0]) ? 23 : 22); out.needWords = 'before Christmas'; }
    else if ((m = cut(/\b(?:by|before|for)\s+(?:her|his|their|a|the)?\s*birthday\s+(?:on\s+)?(\w+)\s+(\d{1,2})(?:st|nd|rd|th)?\b/i)) && MONTHS.includes(m[1].toLowerCase())){ out.needBy = ahead(MONTHS.indexOf(m[1].toLowerCase()), +m[2]); out.needWords = 'by ' + m[1] + ' ' + m[2]; }
    else if ((m = cut(/\b(?:by|before|needs? it by)\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?\b/i))){ out.needBy = ahead(MONTHS.indexOf(m[1].toLowerCase()), +m[2]); out.needWords = 'by ' + m[1] + ' ' + m[2]; }
    else if ((m = cut(/\b(?:by|before|needs? it by)\s+(?:this\s+|next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i))){
      const want = DAYS.indexOf(m[1].toLowerCase()); let n = (want - d0.getDay() + 7) % 7 || 7; if (/next/i.test(m[0]) && n < 7) n += 7;
      const d = new Date(d0); d.setDate(d.getDate() + n); out.needBy = iso(d); out.needWords = 'by ' + m[1]; }
    else if ((m = cut(/\b(?:by\s+)?(tomorrow|next week|this week|in (?:two|2) weeks|end of the month)\b/i))){
      const k = m[1].toLowerCase(), add = k === 'tomorrow' ? 1 : k === 'this week' ? (6 - d0.getDay()) || 1 : k === 'next week' ? 7 : k === 'end of the month' ? null : 14;
      const d = new Date(d0); if (add == null){ d.setMonth(d.getMonth() + 1, 0); } else d.setDate(d.getDate() + add); out.needBy = iso(d); out.needWords = k; }
    else if (cut(/\b(?:no rush|whenever|no hurry)\b/i)) out.needWords = 'no rush';
    // who it's for (a name the customer gave), "for Heidi", "name is Heidi", "it's for Max"
    if ((m = cut(/\b(?:(?:her|his|their|the) name is|name'?s|for|it'?s for)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\b(?!\s+(?:book|series|volume))/))) out.name = m[1];
    // what: drop the counter chatter, keep the book words
    t = t.replace(/\b(?:she|he|they|the customer|customer|someone|this (?:lady|guy|person))\s+(?:wants|needs|is looking for|asked for|asked about|would like)\s+/i, ' ')
      .replace(/\b(?:do you have|can you (?:get|order)|looking for|i'?m looking for|i want|we need to order)\s+/i, ' ')
      .replace(/^\s*(?:um+|uh+|so|okay|ok)[,\s]+/i, ' ');
    // "the third wandering inn" -> "wandering inn 3"
    t = t.replace(/\bthe\s+(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+(?:one\s+(?:of|in)\s+)?(?:the\s+)?(.+?)(?=\s*(?:[,.;]|$|\s+by\s|\s+for\s))/i, (_, o, rest) => rest.trim() + ' ' + ORD[o.toLowerCase()]);
    t = t.replace(/\b(?:volume|vol\.?|book|number|no\.?)\s+(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b/gi, (_, n) => 'vol ' + ({one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10}[String(n).toLowerCase()] || n));
    out.ask = t.replace(/\s*[,.;?!]+\s*$/, '').replace(/^[\s,.;]+/, '').replace(/\s{2,}/g, ' ').replace(/\s+([,.;])/g, '$1').trim();
    return out;
  }

  // ---------- the read-back and the customer's copy ----------
  // The statement staff read before the customer says yes (owner can edit the words in Settings; this is the starter).
  // It goes on the customer's written copy too, which is the record (no audio is kept).
  const STATEMENT = {
    all:'This is a special order, so we\'re getting it just for you. Arrival dates come from the seller and sometimes slip. If it\'s lost in the mail or doesn\'t come, we\'ll reorder it or refund you in full, your choice.',
    used:'Used books vary. We\'ll check it when it arrives. If it\'s worse than described, you don\'t have to take it.',
    deposit:'Your deposit holds the order and goes toward the price.'};
  // o = the picked option, price = what we charge, dep = deposit dollars, words = the store's own STATEMENT (or the starter)
  function readBack(r, o, price, dep, fmtDate, words){
    const w = Object.assign({}, STATEMENT, words || {}), when = o ? (fmtDate ? fmtDate(o.at) : o.at) : '';
    const lines = [(r.title || 'The book') + (r.author ? ' by ' + r.author : '') + (r.isbn ? ' (ISBN ' + r.isbn + ')' : '') + (o && o.used ? ', used' + (o.cond ? ', ' + o.cond.toLowerCase() : '') : ', new'),
      'Price $' + (+price).toFixed(2) + (dep > 0 ? ', deposit today $' + (+dep).toFixed(2) + ', $' + Math.max(0, price - dep).toFixed(2) + ' when it comes in' : ''),
      when ? 'Should be here about ' + when : ''];
    const say = [w.all, o && o.used ? w.used : '', dep > 0 ? w.deposit : ''].filter(Boolean);
    return {lines:lines.filter(Boolean), say, text:lines.filter(Boolean).join('\n') + '\n\n' + say.join(' ')};
  }
  // What to charge: list price, or more when the pick costs too much to keep the margin target (e.g. fast shipping).
  // Never under list. Rounded up to the next .99 so it looks like a price.
  function chargeFor(o, list, target){
    const l = +list || 0; if (!o || o.cost == null) return l;
    if (o.ok && l) return l; // a cent of rounding ($6.00 on $11.99) is on target: don't add a dollar for it
    const need = LO.priceFor(o.cost, target || 0.5);
    if (need <= l) return l;
    return Math.ceil(need) - 0.01 >= need ? Math.ceil(need) - 0.01 : Math.ceil(need) + 0.99;
  }
  // Fastest that arrives in time, best margin, and the one to recommend:
  // in time first, then at or above the margin target, then the higher margin, then sooner.
  function rank(opts){
    const live = opts.filter(o => o.open);
    const sooner = (a, b) => a.at.localeCompare(b.at);
    const fastest = live.slice().sort(sooner)[0] || null;
    const priced = live.filter(o => o.margin != null);
    const best = priced.slice().sort((a, b) => b.margin - a.margin || sooner(a, b))[0] || null;
    const inTime = o => o.fit !== 'late';
    const score = o => (inTime(o) ? 4 : 0) + (o.ok ? 2 : 0) + (o.margin != null ? 1 : 0);
    const pick = live.slice().sort((a, b) => score(b) - score(a) || (b.margin || 0) - (a.margin || 0) || sooner(a, b))[0] || null;
    const noneOk = !priced.some(o => o.ok), noneInTime = !live.some(inTime);
    return {fastest, best, pick, noneOk, noneInTime};
  }
  // What to say at the counter. price = what we'd charge (list unless the owner says otherwise).
  function quoteText(o, price, fmtDate){
    if (!o) return '';
    const d = fmtDate ? fmtDate(o.at) : o.at;
    return 'It\'s $' + (+price).toFixed(2) + (o.used ? ' for a used copy' + (o.cond ? ' in ' + o.cond.toLowerCase() + ' condition' : '') : ' new') + ', and we can have it here by about ' + d + '. Want me to order it for you?';
  }
  // Email to a publisher for one copy (owner sends it from the store mailbox after approving).
  function directEmail(r, store){
    const s = store || {};
    return {to:r.email || '', subject:'Bookstore order: 1 x ' + r.title + ' (' + r.isbn + ')',
      body:['Hello,', '', 'We\'re ' + (s.name || 'an independent bookstore') + '. A customer has asked us for a new copy of:', '',
        '  ' + r.title + (r.author ? ', ' + r.author : '') + ', ISBN ' + r.isbn + ', qty ' + (r.qty || 1), '',
        'Please tell us your bookstore discount and the shipping cost for one copy, and set us up as a retail account if we aren\'t one yet. We can prepay by card and send our resale certificate.',
        r.needBy ? 'The customer needs it by ' + r.needBy + ', so the fastest reasonable shipping helps.' : '', '',
        'Ship to:', s.name || '', s.addr || '', s.phone ? 'Phone ' + s.phone : '', '', 'Thank you,', s.owner || ''].filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n')};
  }
  // Why customers said no, counted (last 90 days by default), biggest first.
  const REASONS = {slow:'Too slow', price:'Too expensive', used:'Wanted it used', elsewhere:'Will get it elsewhere', browsing:'Just asking', other:'Other'};
  function declineStats(list, today, days){
    const since = LO.addDays(today, -(days || 90)), n = {};
    (list || []).filter(x => x.status === 'declined' && String(x.at || '').slice(0, 10) >= since).forEach(x => { const k = x.why || 'other'; n[k] = (n[k] || 0) + 1; });
    return Object.entries(n).map(([k, c]) => ({k, t:REASONS[k] || k, n:c})).sort((a, b) => b.n - a.n);
  }
  // ---------- who may order on their own, and how far ----------
  // Christian, Dec 5: give "the ordering capability to certain employees knowing the limitations". The owner gives a
  // person a limit per order and per day, which vendors, and whether used copies are OK. Inside the limits they order
  // themselves; outside, it goes to the owner with the reason. Vendor logins are never stored in the app: the person
  // uses the store's own vendor login the owner shared with them.
  // perm: {who, on, maxOrder, maxDay, vendors:[channel ids] (empty = any open one), used}
  const baseCh = id => id === 'amazonFast' ? 'amazon' : String(id || '').replace(/^u_/, '');
  function canBuy(perm, o, price, spentToday){
    const no = [];
    if (!perm || !perm.on) return {ok:false, why:['Only the owner or a manager orders (no ordering permission set for you).']};
    if (!o || o.cost == null) no.push('Type our cost first.');
    else {
      if (+perm.maxOrder > 0 && o.cost > +perm.maxOrder) no.push('Over your $' + (+perm.maxOrder).toFixed(2) + ' limit per order.');
      if (+perm.maxDay > 0 && (+spentToday || 0) + o.cost > +perm.maxDay) no.push('Over your $' + (+perm.maxDay).toFixed(2) + ' limit for today ($' + (+spentToday || 0).toFixed(2) + ' already).');
    }
    if (o && perm.vendors && perm.vendors.length && !perm.vendors.includes(baseCh(o.id))) no.push('You aren\'t set up to order from ' + o.t + '.');
    if (o && o.used && !perm.used) no.push('Used copies need the owner\'s OK.');
    if (o && o.id === 'direct' && o.cost == null) no.push('Wait for the publisher\'s quote.');
    return {ok:!no.length, why:no};
  }
  // ---------- special-order tracker + the paid-but-never-ordered alarm ----------
  // Christian approved (Dec 19 2026) the council plan: special-order tracking with an alarm is the base of the Shopify
  // app. One customer order moves: asked -> owner OK -> ordered -> here -> customer told -> picked up. The alarm is the
  // thing nobody else catches: a customer PAID a deposit and nobody ever placed the order.
  // x = one item on the shared "wants" list. now = Date ms. set = the store's settings (alarm hours etc.).
  const STAGES = {request:'Waiting for the owner\'s OK', buying:'OK\'d: order it', ordered:'Ordered', here:'Here: tell them', told:'Told: waiting for pickup', done:'Picked up', closed:'Closed'};
  function stageOf(x){
    if (!x) return 'closed';
    if (x.pickedAt) return 'done';
    if (x.status === 'declined' || x.status === 'skip' || x.cancelledAt) return 'closed';
    if (x.toldAt) return 'told';
    if (x.arrivedAt) return 'here';
    if (x.status === 'special' || x.orderedAt) return 'ordered';
    if (x.status === 'buying') return 'buying';
    if (x.status === 'request') return 'request';
    return 'closed';
  }
  const HOUR = 3600000, DAY = 24 * HOUR;
  function alarmsFor(x, now, set){
    const s = set || {}, st = stageOf(x), out = [];
    const since = t => t ? (now - Date.parse(t)) : 0;
    const todayIso = new Date(now).toISOString().slice(0, 10);
    const who = x.name ? ' for ' + x.name : '';
    if (x.paid && (st === 'request' || st === 'buying') && since(x.paidAt || x.at) > (+s.alarmHours || 24) * HOUR)
      out.push({k:'paid', level:'red', t:'PAID but not ordered' + who + ' (' + Math.floor(since(x.paidAt || x.at) / DAY) + 'd). Order it today or call them.'});
    else if (st === 'request' && since(x.at) > 2 * DAY) out.push({k:'ok', level:'amber', t:'Waiting ' + Math.floor(since(x.at) / DAY) + ' days for the owner\'s OK' + who + '.'});
    const due = x.pick && x.pick.at;
    if (st === 'ordered' && due && LO.addDays(due, 3) < todayIso) out.push({k:'late', level:'amber', t:'Late: was due ' + due + '. Check the order, then tell' + (x.name ? ' ' + x.name : ' them') + '.'});
    if ((st === 'request' || st === 'buying' || st === 'ordered') && x.needBy && x.needBy < todayIso) out.push({k:'missed', level:'red', t:'Missed the date they needed it (' + x.needBy + '). Call them: still want it?'});
    if (st === 'here' && since(x.arrivedAt) > DAY) out.push({k:'tell', level:'amber', t:'Here since ' + String(x.arrivedAt).slice(0, 10) + ': tell' + (x.name ? ' ' + x.name : ' them') + '.'});
    if (st === 'told' && since(x.toldAt) > (+s.pickupDays || 14) * DAY) out.push({k:'pickup', level:'amber', t:'Not picked up in ' + Math.floor(since(x.toldAt) / DAY) + ' days. Call once more, then shelf it.'});
    return out;
  }
  // The whole board: open orders by stage, alarms first. Closed and picked-up ones drop off after 30 days.
  function track(list, now, set, site){
    const rows = (list || []).filter(x => x && (!site || x.site === site)).map(x => ({x, stage:stageOf(x), alarms:alarmsFor(x, now, set)}));
    const open = rows.filter(r => r.stage !== 'done' && r.stage !== 'closed');
    const order = Object.keys(STAGES), lvl = r => r.alarms.some(a => a.level === 'red') ? 0 : r.alarms.length ? 1 : 2;
    open.sort((a, b) => lvl(a) - lvl(b) || order.indexOf(a.stage) - order.indexOf(b.stage) || String(a.x.at).localeCompare(String(b.x.at)));
    const count = {}; open.forEach(r => { count[r.stage] = (count[r.stage] || 0) + 1; });
    return {open, count, red:open.filter(r => lvl(r) === 0).length, amber:open.filter(r => lvl(r) === 1).length};
  }
  // Moving an order along (from the POS button or the app). Returns the fields to set, or null if that move isn't allowed.
  const MOVES = {paid:['request','buying','ordered'], ordered:['request','buying'], here:['ordered','buying'], told:['here'], picked:['here','told'], cancel:['request','buying','ordered','here','told']};
  function move(x, to, whenIso, extra){
    const st = stageOf(x), e = extra || {};
    if (!MOVES[to] || !MOVES[to].includes(st)) return null;
    if (to === 'paid') return {paid:true, paidAt:whenIso};
    if (to === 'ordered') return {status:'special', orderedAt:whenIso, ref:String(e.ref || x.ref || '').slice(0, 60)};
    if (to === 'here') return {arrivedAt:whenIso};
    if (to === 'told') return {toldAt:whenIso};
    if (to === 'picked') return {pickedAt:whenIso};
    if (to === 'cancel') return {cancelledAt:whenIso, why:String(e.why || 'other').slice(0, 20)};
    return null;
  }
  // ---------- plans (the Shopify App Store listing) ----------
  // Christian approved Dec 19: Stock check free in every plan; Special orders $14 = tracker + alarm; Pro $29 adds the
  // Customer order button (sourcing, cost with shipping, margin, arrival). Shopify bills (App Store rule 1.2).
  const PLANS = {free:{t:'Free', price:0, has:['stock']}, orders:{t:'Special orders', price:14, has:['stock','track']}, pro:{t:'Pro', price:29, has:['stock','track','quote']}};
  // names = the store's active Shopify subscription names; fallback = plan when billing is off (our own store)
  function planOf(names, fallback){
    const n = (names || []).join(' ').toLowerCase();
    return /pro/.test(n) ? 'pro' : /special|order/.test(n) ? 'orders' : n ? 'free' : (fallback || 'free');
  }
  const allows = (plan, feature) => !!(PLANS[plan] || PLANS.free).has.includes(feature);

  // ---------- the desk station (Christian, Dec 20 2026) ----------
  // "Most of the front desk people would be communicating through that": the counter iPad sends a question to the
  // desk (a computer, or the owner's phone when there's no computer), the desk answers, and the answer pops up on the
  // iPad with a one-tap next step. Kept in the shared area 'posdesk' = {list:[ask...], names:{staffId:name}}.
  // Legal check (docs/DESK-STATION-LEGAL.md): no customer phone/email in here (first name only), nothing recorded,
  // kept DESK_KEEP_DAYS then deleted, staff told on the screen that the store keeps these.
  const DESK_KINDS = {ok:'OK needed', stuck:'I\'m stuck', return:'Return or refund', price:'Price question', other:'Question'};
  const DESK_QUICK = {ok:['Yes, go ahead', 'No, sorry', 'Call me'], stuck:['Open Help me on the iPad', 'Coming over', 'Call me'],
    return:['Store credit is OK', 'Full refund is OK', 'No return on this one', 'Call me'], price:['Charge the sticker price', 'Take 10% off', 'Call me'], other:['Yes', 'No', 'Call me']};
  const DESK_KEEP_DAYS = 90, DESK_LATE_MIN = 5, DESK_MAX = 400;
  const deskClip = (x, n) => String(x == null ? '' : x).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
  // phone numbers and emails are taken out of anything the counter types (a first name is all the desk needs)
  const deskScrub = t => deskClip(t, 300).replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '[phone]');
  function deskTidy(doc, now){
    const d = doc && typeof doc === 'object' ? doc : {};
    d.list = Array.isArray(d.list) ? d.list : [];
    const cut = now - DESK_KEEP_DAYS * DAY;
    d.list = d.list.filter(a => a && Date.parse(a.at) >= cut).slice(-DESK_MAX);
    return d;
  }
  // a new question from the counter; returns the saved ask
  function deskAsk(doc, q, now, id){
    const d = deskTidy(doc, now), kind = DESK_KINDS[q && q.kind] ? q.kind : 'other';
    const a = {id:String(id || ('d' + now.toString(36) + Math.random().toString(36).slice(2, 6))), kind, text:deskScrub(q && q.text) || DESK_KINDS[kind],
      ref:deskClip(q && q.ref, 60), staff:deskClip(q && q.staff, 30), device:deskClip(q && q.device, 60), at:new Date(now).toISOString(), status:'open'};
    d.list.push(a);
    if (d.list.length > DESK_MAX) d.list.splice(0, d.list.length - DESK_MAX);
    return a;
  }
  // the desk's answer; null if the ask is gone or already answered (the first answer wins)
  function deskAnswer(doc, id, ans, now){
    const d = deskTidy(doc, now), a = d.list.find(x => x.id === id);
    if (!a || a.status !== 'open') return null;
    Object.assign(a, {status:'answered', answer:deskClip(ans && ans.text, 300) || 'Seen', by:deskClip(ans && ans.by, 40), answeredAt:new Date(now).toISOString()});
    return a;
  }
  // what the counter gets back for the asks it sent: only those ids, only what it needs
  function deskReplies(doc, ids){
    const want = new Set((ids || []).map(String));
    return ((doc && doc.list) || []).filter(a => a && want.has(a.id)).map(a => ({id:a.id, kind:a.kind, text:a.text, status:a.status, answer:a.answer || '', by:a.by || '', at:a.answeredAt || ''}));
  }
  // the desk's list: open first (oldest first, "late" after DESK_LATE_MIN minutes), then today's answered ones
  function deskBoard(doc, now){
    const list = ((doc && doc.list) || []).filter(Boolean), names = (doc && doc.names) || {};
    const who = a => names[a.staff] || (a.staff ? 'Staff ' + String(a.staff).slice(-4) : 'The counter');
    const open = list.filter(a => a.status === 'open').map(a => Object.assign({}, a, {who:who(a), mins:Math.max(0, Math.floor((now - Date.parse(a.at)) / 60000))}))
      .map(a => Object.assign(a, {late:a.mins >= DESK_LATE_MIN})).sort((x, y) => String(x.at).localeCompare(String(y.at)));
    const day = new Date(now).toISOString().slice(0, 10);
    const done = list.filter(a => a.status === 'answered' && String(a.answeredAt || '').slice(0, 10) === day).map(a => Object.assign({}, a, {who:who(a)})).reverse();
    return {open, done, late:open.filter(a => a.late).length};
  }
  // Answering from a phone off the clock is work (FLSA: hourly staff are paid for it). Owners and salaried managers aren't
  // clocked, so the note shows only for someone hourly who isn't clocked in.
  const deskWorkNote = (hourly, clockedIn) => hourly && !clockedIn ? 'You\'re off the clock. Answering counts as paid work time: add the minutes to your hours.' : '';

  const NEED = [['today','Today',0],['2d','In 2 days',2],['week','This week',6],['2w','In 2 weeks',14],['none','No rush','']];
  const needDate = (today, k) => { const x = NEED.find(n => n[0] === k); return !x || x[2] === '' ? '' : LO.addDays(today, x[2]); };

  const api = {DESK_KINDS, DESK_QUICK, DESK_KEEP_DAYS, DESK_LATE_MIN, deskScrub, deskTidy, deskAsk, deskAnswer, deskReplies, deskBoard, deskWorkNote, STAGES, stageOf, alarmsFor, track, MOVES, move, PLANS, planOf, allows, canBuy, baseCh, USED, CONDS, SHIP_EACH, parseSpoken, STATEMENT, readBack, chargeFor, parseAsk, ambiguous, PRESSES, pressOf, options, rank, quoteText, directEmail, REASONS, declineStats, needDate, NEED};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;
  window.SSWantBook = api;

  // ---------- screen ----------
  const A = window.SSApp; if (!A || !LO) return;
  const {h, head, toast, money, isoDay, uid} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const today = () => isoDay(new Date());
  const pct = m => m == null ? '?' : Math.round(m * 100) + '%';
  const newMode = () => !A.helpLevel || A.helpLevel() !== 'expert';
  const hint = t => newMode() ? h('p',{class:'small muted'}, t) : '';
  const W = () => { const s = S(); if (!s.wants || !Array.isArray(s.wants.list)) s.wants = {list:[]}; return s.wants.list; };
  const here = () => W().filter(x => x.site === S().site);
  const loSet = () => { const s = S(); s.listorders = s.listorders || {}; const m = s.listorders[s.site] = s.listorders[s.site] || {lists:[], set:{target:0.5, channels:{}}};
    m.set = m.set || {target:0.5, channels:{}}; m.set.channels = m.set.channels || {}; return m.set; };
  let draft = null; // the request being built on this device
  const buyers = () => { const st = loSet(); st.buyers = st.buyers || []; return st.buyers; };
  const permOf = who => buyers().find(b => b.who && who && b.who.toLowerCase() === String(who).toLowerCase()) || null;
  const spentToday = who => here().filter(x => x.selfBy === who && x.doneAt === today() && x.pick && x.pick.cost != null).reduce((a, x) => a + x.pick.cost, 0);

  async function olFind(q){
    try { const r = await Promise.race([fetch('https://openlibrary.org/search.json?limit=6&fields=key,title,author_name,isbn,publisher,first_publish_year&q=' + encodeURIComponent(q)), new Promise(res => setTimeout(() => res(null), 8000))]);
      if (!r || !r.ok) return []; const docs = (await r.json()).docs || [];
      return docs.map(d => ({title:d.title, author:(d.author_name || []).slice(0, 2).join(', '), pub:(d.publisher || [])[0] || '', year:d.first_publish_year || '',
        isbns:[...new Set((d.isbn || []).map(LO.isbn13).filter(Boolean))].slice(0, 6)})).filter(x => x.isbns.length);
    } catch(e){ return []; }
  }
  async function readShot(image){
    const {data, error} = await A.sb.functions.invoke('doc-import', {body:{mode:'searchshot', image}});
    if (error) await A.fnThrow('doc-import', error, null, {busy:'The reader is busy. Try again in a minute.', limit:'That\'s today\'s photo limit for this login.'});
    if (data && data.error) throw new Error(data.hint || data.error);
    return data;
  }
  const shrink = file => new Promise(res => { const img = new Image(); img.onload = () => { const sc = Math.min(1, 1600 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
    cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(img.src); res(cv.toDataURL('image/jpeg', 0.8)); };
    img.onerror = () => res(null); img.src = URL.createObjectURL(file); });

  function view(v){
    v.append(head('Customers · ' + A.site().name, 'Order a book for a customer', 'When they need it, what they asked for, then every way to get a new copy: price, margin and the day it gets here.'));
    if (!draft) draft = {id:uid(), need:'', needBy:'', ask:'', name:'', contact:'', cands:null, isbn:'', title:'', author:'', pub:'', list:0, typed:{}};
    const d = draft, redraw = () => A.route();
    // 1. needed by
    v.append(h('div',{class:'card'}, h('h2',null,'1. When do they need it?'),
      hint('Ask this first. A week can be fine for one customer and a lost sale for another (Dec 5: a customer said no because a week was too slow).'),
      h('div',{class:'seg',role:'group','aria-label':'Needed by'}, NEED.map(([k, t]) => h('button',{type:'button','aria-pressed':String(d.need === k),onclick:() => { d.need = k; d.needBy = needDate(today(), k); redraw(); }}, t))),
      (() => { const i = h('input',{type:'date',value:d.needBy || '','aria-label':'Or pick a date'}); i.addEventListener('change', () => { d.need = 'date'; d.needBy = i.value; redraw(); }); return h('label',{class:'f'},'Or a date', i); })()));
    // 2. what
    const ta = h('textarea',{rows:'3',maxlength:'1500',placeholder:'Title, author, ISBN, or paste the text from a screenshot of a search','aria-label':'What did they ask for'}); ta.value = d.ask;
    const name = h('input',{type:'text',maxlength:'80',value:d.name,placeholder:'Their name (optional)','aria-label':'Customer name'});
    const contact = h('input',{type:'text',maxlength:'120',value:d.contact,inputmode:'tel',placeholder:'Phone or email (optional)','aria-label':'Phone or email'});
    const file = h('input',{type:'file',accept:'image/*',style:'display:none'});
    const cam = h('div',{class:'camwrap'});
    const status = h('p',{class:'small muted','aria-live':'polite'});
    const find = async () => {
      d.ask = ta.value.trim(); d.name = name.value.trim(); d.contact = contact.value.trim();
      if (!d.ask) return toast('Type or paste what they asked for');
      const p = parseAsk(d.ask); d.parsed = p;
      if (p.isbn){ d.isbn = p.isbn; d.cands = null; await fill(d); return redraw(); }
      status.textContent = 'Looking it up…';
      const c = A.demo ? [] : await olFind([p.title, p.author].filter(Boolean).join(' '));
      d.cands = c; if (p.author && c.length){ const mine = c.filter(x => x.author.toLowerCase().includes(p.author.split(' ').pop().toLowerCase())); if (mine.length) d.cands = mine.concat(c.filter(x => !mine.includes(x))); }
      redraw();
    };
    file.addEventListener('change', async () => { const f = file.files && file.files[0]; if (!f) return; status.textContent = 'Reading the photo…';
      try { const img = await shrink(f); const r = await readShot(img); const b = (r.books || []);
        ta.value = b.map(x => (x.title ? '"' + x.title + '"' : '') + (x.author ? ' by ' + x.author : '') + (x.year ? ' (' + x.year + ')' : '') + (x.isbn ? ' ' + x.isbn : '')).join('\n') || ta.value;
        status.textContent = b.length ? 'Read ' + b.length + ' book' + (b.length === 1 ? '' : 's') + ' from the photo. Check them, then Find it.' : 'Nothing readable. Type the title instead.';
      } catch(e){ status.textContent = 'Couldn\'t read the photo: ' + (e.message || e) + '. Type the title instead.'; } });
    const scanAdd = code => { const i = LO.isbn13(code); if (i){ ta.value = i; find(); } };
    v.append(h('div',{class:'card grid'}, h('h2',null,'2. What did they ask for?'),
      hint('Showing you a search on their phone? Press and hold the text in the screenshot, Copy, and paste it here. The app picks out the title, author and year.'),
      ta, h('div',{class:'row'}, A.sb && !A.demo ? h('button',{class:'btn quiet sm',type:'button',onclick:() => file.click()},'📷 Photo of a search result') : null, file,
        A.scanner ? A.scanner.camButton(scanAdd, cam, {camText:'Scan the barcode'}) : null), cam,
      h('div',{class:'grid g2'}, name, contact), status,
      h('button',{class:'btn',type:'button',onclick:find},'Find it')));
    // 3. edition
    if (d.cands && !d.isbn){
      const p = d.parsed || {};
      const box = h('div',{class:'card'}, h('h2',null,'3. Which book?'));
      if (ambiguous(d.cands) || (p.others && p.others.length)) box.append(h('p',{class:'small'}, h('b',null,'Different books share this title. '), 'Ask which one they mean: show them the author and the year.'));
      if (!d.cands.length) box.append(h('p',{class:'small'},'Nothing found. Check the spelling, or type the ISBN.'));
      box.append(h('div',{class:'list'}, d.cands.map(c => h('div',{class:'item'}, h('span',null, h('b',null, c.title), (c.author ? ', ' + c.author : '') + (c.pub ? ' · ' + c.pub : '') + (c.year ? ' · ' + c.year : '')),
        h('div',{class:'row'}, c.isbns.slice(0, 3).map(i => h('button',{class:'btn quiet sm',type:'button',onclick:async () => { d.isbn = i; d.title = c.title; d.author = c.author; d.pub = c.pub; await fill(d); redraw(); }}, i)))))));
      v.append(box);
    }
    if (d.isbn) v.append(compareCard(d, redraw));
    [placeCard(), queueCard()].filter(Boolean).forEach(c => v.append(c));
    const dc = declinesCard(); if (dc) v.append(dc);
    if (S().tier === 'owner') v.append(permsCard());
  }
  // A person ordering inside their limits places it here (they may not see the full list screen).
  function placeCard(){
    const mine = here().filter(x => x.status === 'buying' && (x.selfBy === A.me() || isMgr()));
    if (!mine.length) return null;
    const box = h('div',{class:'card'}, h('h2',null,'Place your order' + (mine.length > 1 ? 's' : '')),
      hint('Use the store\'s own login for that vendor (the owner shares it; the app never keeps passwords). Order exactly this edition, new unless it says used, shipped to the store.'));
    mine.forEach(x => {
      const p = x.pick || {}, m = ((S().listorders || {})[S().site] || {}).lists || [], list = m.find(y => y.id === x.list), line = list && list.lines[0];
      const ch = line ? line.ch : baseCh(p.id), c = LO.chan(loSet(), ch);
      const ref = h('input',{type:'text',maxlength:'40',placeholder:'Order number','aria-label':'Order number'});
      const look = /^amazon/.test(p.id) ? 'https://www.amazon.com/dp/' + (LO.isbn10(x.isbn) || x.isbn) : c.site ? c.site(x.isbn) : '';
      box.append(h('div',{class:'item'}, h('b',null, x.title + ' · ' + x.isbn), h('span',{class:'small'}, 'From ' + p.t + (p.cost != null ? ' · about ' + money(p.cost) : '') + (p.used ? ' · USED, ' + (p.cond || 'any condition') : ' · new copy') + (x.name ? ' · for ' + x.name : '')),
        h('div',{class:'row'}, look ? h('a',{class:'btn quiet sm',href:look,target:'_blank',rel:'noopener'},'Open ' + (p.t || 'the vendor').replace(/ \(.*\)$/, '') + ' ↗') : null,
          p.id === 'direct' && p.email ? h('a',{class:'btn quiet sm',href:mailto(x)},'Email the publisher') : null, ref,
          h('button',{class:'btn sm',type:'button',onclick:() => {
            if (list && line && LO.ui && LO.ui.placeBatch) LO.ui.placeBatch(ch, [{kind:'list', x:list, l:line, isbn:x.isbn, title:x.title, qty:1}], ref.value.trim());
            x.status = 'special'; x.ref = ref.value.trim(); x.placedBy = A.me(); A.save(); A.route(); }},'I placed it'))));
    });
    return box;
  }
  // Owner: who may order on their own, and the limits.
  function permsCard(){
    const box = h('details',{class:'card soft'}, h('summary',null,'Who can order on their own (' + buyers().filter(b => b.on).length + ')'),
      hint('Give a trusted person a limit. Inside it they order themselves; anything over it comes to you with the reason. Use their name exactly as it shows when they sign in.'));
    const vend = ['prh','faire','amazon','direct','ebay','abebooks','thriftbooks','biblio','alibris'];
    buyers().forEach(b => {
      const num = (k, lbl) => { const i = h('input',{type:'number',min:'0',step:'1',value:b[k] || '',placeholder:'no limit',style:'max-width:7rem','aria-label':lbl}); i.addEventListener('change', () => { b[k] = +i.value || 0; A.save(); }); return h('label',{class:'f small'}, lbl, i); };
      const on = h('input',{type:'checkbox',checked:!!b.on}); on.addEventListener('change', () => { b.on = on.checked; A.save(); A.route(); });
      const used = h('input',{type:'checkbox',checked:!!b.used}); used.addEventListener('change', () => { b.used = used.checked; A.save(); });
      const vs = h('div',{class:'row small'}, vend.map(k => { const cbx = h('input',{type:'checkbox',checked:(b.vendors || []).includes(k)});
        cbx.addEventListener('change', () => { b.vendors = vend.filter(z => z === k ? cbx.checked : (b.vendors || []).includes(z)); A.save(); });
        return h('label',{class:'checkrow'}, cbx, LO.chan(loSet(), k).t.replace(/ \(.*\)$/, '')); }));
      box.append(h('div',{class:'item'}, h('label',{class:'checkrow'}, on, h('b',null, b.who), ' may order'),
        h('div',{class:'row'}, num('maxOrder','Max per order ($)'), num('maxDay','Max per day ($)')),
        h('p',{class:'small muted'},'Vendors (none ticked = any open one):'), vs,
        h('label',{class:'checkrow small'}, used, 'May buy used copies when the customer says used is fine'),
        h('button',{class:'linkbtn small',type:'button',onclick:() => { buyers().splice(buyers().indexOf(b), 1); A.save(); A.route(); }},'Remove')));
    });
    const seen = [...new Set(here().map(x => x.by).filter(Boolean))].filter(n => !permOf(n));
    const who = h('input',{type:'text',maxlength:'80',list:'wbWho',placeholder:'Name as they sign in','aria-label':'Person'});
    box.append(h('datalist',{id:'wbWho'}, seen.map(n => h('option',{value:n}))),
      h('div',{class:'row'}, who, h('button',{class:'btn sm',type:'button',onclick:() => { const n = who.value.trim(); if (!n) return; if (permOf(n)) return toast('Already on the list');
        buyers().push({who:n, on:true, maxOrder:40, maxDay:100, vendors:['amazon'], used:false}); A.save(); A.route(); }},'Add a person')),
      h('p',{class:'small muted'},'New people start at $40 per order, $100 a day, Amazon only, new copies only. Change any of it.'));
    return box;
  }
  async function fill(d){
    if (A.scanner && !A.demo){ try { const r = await A.scanner.lookup(d.isbn); if (r){ d.title = d.title || r.title || ''; d.author = d.author || r.author || ''; if (r.price && !d.list) d.list = +r.price; d.shelf = r.onhand == null ? null : +r.onhand; } } catch(e){} }
    if (!d.title && d.parsed) d.title = d.parsed.title;
  }
  function compareCard(d, redraw){
    const set = loSet(), opts = options({isbn:d.isbn, title:d.title, pub:d.pub, list:d.list, today:today(), needBy:d.needBy, set, typed:d.typed, usedOk:!!d.usedOk}), r = rank(opts);
    const card = h('div',{class:'card'}, h('h2',null,'3. Ways to get it new'), h('p',null, h('b',null, d.title || d.isbn), d.author ? ', ' + d.author : '', ' · ', d.isbn));
    if (d.shelf > 0) card.append(h('p',{class:'small'}, h('b',null,'📚 We have ' + d.shelf + ' on the shelf. '), 'Pull it for them: nothing to order.'));
    const listIn = h('input',{type:'number',step:'0.01',min:'0',value:d.list ? (+d.list).toFixed(2) : '',style:'max-width:8rem','aria-label':'List price'});
    listIn.addEventListener('change', () => { d.list = +listIn.value || 0; redraw(); });
    card.append(h('label',{class:'f'},'List price ($, printed on the book or the publisher\'s page)', listIn));
    if (!d.list) card.append(hint('Type the list price to see margins.'));
    const used = h('input',{type:'checkbox',checked:!!d.usedOk}); used.addEventListener('change', () => { d.usedOk = used.checked; redraw(); });
    card.append(h('label',{class:'checkrow'}, used, 'The customer is OK with a used copy (ask first: customer orders are new unless they say so)'));
    if (!d.usedOk && !opts.some(o => o.open && !o.used && (o.cost != null || o.typeIt || o.quote))) card.append(hint('No new copy anywhere? It may be out of print. Ask if used is OK, then tick the box for the used sellers.'));
    const tbl = h('div',{class:'list'});
    opts.slice().sort((a, b) => b.open - a.open).forEach(o => {
      const tags = [r.pick === o ? 'Recommended' : '', r.fastest === o ? 'Fastest' : '', r.best === o ? 'Best margin' : ''].filter(Boolean);
      const fit = {ok:'in time', tight:'just in time', late:'too late'}[o.fit] || '';
      const row = h('div',{class:'item' + (o.open ? '' : ' muted')},
        h('div',null, h('b',null, o.t), ' ', tags.map(t => h('span',{class:'chip'}, t))),
        h('span',{class:'small'}, o.open ? ['Arrives about ' + A.fmtDate(o.at) + (fit ? ' (' + fit + ')' : ''),
          o.cost != null ? 'our cost ' + money(o.cost) + ' (' + o.src + ')' : 'cost: type it', 'margin ' + pct(o.margin) + (o.ok === false && o.need ? ', charge ' + money(o.need) + ' for ' + pct(set.target || 0.5) : ''),
          o.min ? 'order minimum $' + o.min : ''].filter(Boolean).join(' · ') : 'Not open: ' + o.why));
      if (o.open && (o.typeIt || o.quote || o.src === 'typed')){
        const k = o.id, i = h('input',{type:'number',step:'0.01',min:'0',value:d.typed[k] != null ? d.typed[k] : '',placeholder:o.quote ? 'their price' : 'price you see',style:'max-width:8rem','aria-label':o.t + ' price'});
        i.addEventListener('change', () => { if (i.value === '') delete d.typed[k]; else d.typed[k] = +i.value; redraw(); });
        row.append(h('label',{class:'f small'}, o.quote ? 'Quoted cost' : 'Price on the site', i));
      }
      if (o.used && o.open){ const k = o.id + 'Cond', sel = h('select',{'aria-label':o.t + ' condition'}, h('option',{value:''},'Condition?'), CONDS.map(c => h('option',{value:c,selected:d.typed[k] === c}, c)));
        sel.addEventListener('change', () => { d.typed[k] = sel.value; redraw(); }); row.append(h('label',{class:'f small'},'Condition', sel)); }
      const look = o.site && /^https:/.test(o.site) && !o.press ? o.site : o.id === 'faire' ? LO.CHANNELS.faire.site(d.isbn) : /^amazon/.test(o.id) ? LO.CHANNELS.amazon.site(d.isbn) : o.press ? o.site : '';
      if (look && o.open) row.append(h('a',{class:'linkbtn small',href:look,target:'_blank',rel:'noopener'}, o.press ? 'Their retailer page ↗' : 'Look ↗'));
      if (o.note) row.append(h('span',{class:'small muted'}, o.note));
      tbl.append(row);
    });
    card.append(tbl);
    if (r.noneInTime && d.needBy) card.append(h('p',{class:'small'}, h('b',null,'Nothing gets here by ' + A.fmtDate(d.needBy) + '. '), 'Tell them now, give the soonest date, and let them choose.'));
    if (r.noneOk && opts.some(o => o.margin != null)) card.append(h('p',{class:'small'}, h('b',null,'No source reaches the ' + pct(set.target || 0.5) + ' margin. '), 'Options: charge the price shown, add a special-order fee, combine it with other books from the same publisher to reach a better discount, or let the owner take a thinner margin this time.'));
    const choice = d.choice && opts.find(o => o.id === d.choice) || r.pick;
    if (choice){
      const price = +d.price || +d.list || 0;
      const pickSel = h('select',{'aria-label':'Offer'}, opts.filter(o => o.open).map(o => h('option',{value:o.id,selected:o === choice}, o.t)));
      pickSel.addEventListener('change', () => { d.choice = pickSel.value; redraw(); });
      const priceIn = h('input',{type:'number',step:'0.01',min:'0',value:d.price || '',placeholder:d.list ? (+d.list).toFixed(2) : 'price',style:'max-width:8rem','aria-label':'Price to the customer'});
      priceIn.addEventListener('change', () => { d.price = +priceIn.value || null; redraw(); });
      card.append(h('div',{class:'card soft'}, h('h3',null,'4. Tell them'), h('div',{class:'row'}, h('label',{class:'f'},'Offer', pickSel), h('label',{class:'f'},'Their price ($)', priceIn)),
        price ? h('p',{style:'font-size:1.15rem'}, '“' + quoteText(choice, price, A.fmtDate) + '”') : hint('Add the list price to get the words to say.'),
        r.fastest && r.fastest !== choice ? h('p',{class:'small'}, 'Faster: ' + r.fastest.t + ', about ' + A.fmtDate(r.fastest.at) + (r.fastest.margin != null ? ' (margin ' + pct(r.fastest.margin) + ')' : '') + '. Offer both if speed matters to them.') : null));
      const yes = () => save(d, choice, opts, 'request');
      const perm = !isMgr() ? permOf(A.me()) : null, cb = perm ? canBuy(perm, choice, price, spentToday(A.me())) : null;
      if (perm) card.append(cb.ok ? h('p',{class:'small'}, h('b',null,'You can order this yourself. '), 'It\'s inside your limits.')
        : h('div',{class:'small'}, h('p',null, h('b',null,'This one goes to the owner: ')), h('ul',null, cb.why.map(t => h('li',null, t)))));
      const why = h('div',{class:'seg',role:'group','aria-label':'Why they said no'}, Object.entries(REASONS).map(([k, t]) => h('button',{type:'button',onclick:() => { d.why = k; save(d, choice, opts, 'declined'); }}, t)));
      card.append(h('div',{class:'row'}, cb && cb.ok ? h('button',{class:'btn',type:'button',onclick:() => save(d, choice, opts, 'self')},'They want it: I\'ll order it') : null,
        h('button',{class:'btn' + (cb && cb.ok ? ' quiet' : ''),type:'button',onclick:yes}, isMgr() ? 'They want it: save and order' : 'They want it: ask the owner'),
        h('button',{class:'btn ghost',type:'button',onclick:() => { d.no = !d.no; redraw(); }},'They said no')));
      if (d.no) card.append(h('div',null, h('p',{class:'small'},'Why? One tap. Declines are counted so the store learns what loses sales.'), why));
    }
    return card;
  }
  function save(d, o, opts, status){
    const price = +d.price || +d.list || 0;
    const x = {id:uid(), site:S().site, at:new Date().toISOString(), by:A.me(), via:'order request', text:d.ask || d.title, name:d.name, contact:d.contact, status,
      title:d.title, author:d.author, isbn:d.isbn, pub:d.pub, list:+d.list || 0, price, needBy:d.needBy || '', why:status === 'declined' ? (d.why || 'other') : '',
      pick:o ? {id:o.id, t:o.t, cost:o.cost, margin:o.margin, at:o.at, email:o.email || '', used:!!o.used, cond:o.cond || ''} : null,
      seen:opts.filter(y => y.open).map(y => ({id:y.id, t:y.t, cost:y.cost, at:y.at}))};
    if (status === 'self'){ x.status = 'request'; x.selfBy = A.me(); W().unshift(x); draft = null; approve(x, true); return; }
    W().unshift(x); A.save(); draft = null;
    toast(status === 'declined' ? 'Saved as declined: ' + REASONS[x.why] : isMgr() ? 'Saved. Approve it below to order.' : 'Sent to the owner for an OK', {mood: status === 'declined' ? 'worried' : 'happy'});
    A.route();
  }
  // ---------- owner / manager: requests waiting ----------
  function queueCard(){
    const open = here().filter(x => x.status === 'request');
    if (!open.length) return null;
    const box = h('div',{class:'card'}, h('h2',null,'Waiting for an OK (' + open.length + ')'));
    open.forEach(x => {
      const p = x.pick || {};
      const row = h('div',{class:'item'}, h('b',null, (x.title || x.text) + (x.qty > 1 ? ' × ' + x.qty : '')), h('span',{class:'small'}, [x.name ? 'for ' + x.name : '', x.needBy ? 'needed by ' + A.fmtDate(x.needBy) : 'no rush',
        p.t ? 'from ' + p.t : '', p.cost != null ? 'cost ' + money(p.cost) : '', 'price ' + money(x.price), p.margin != null ? 'margin ' + pct(p.margin) : '', p.at ? 'arrives about ' + A.fmtDate(p.at) : '', 'asked by ' + (x.by || '?')].filter(Boolean).join(' · ')));
      if (isMgr()) row.append(h('div',{class:'row'},
        h('button',{class:'btn sm',type:'button',onclick:() => approve(x)},'Approve and order'),
        p.id === 'direct' && p.email ? h('a',{class:'btn quiet sm',href:mailto(x)},'Email the publisher') : null,
        h('button',{class:'btn ghost sm',type:'button',onclick:() => { x.status = 'declined'; x.why = x.why || 'other'; x.doneBy = A.me(); x.doneAt = today(); A.save(); A.route(); }},'Customer changed their mind'),
        h('button',{class:'btn ghost sm',type:'button',onclick:() => { x.status = 'skip'; x.doneBy = A.me(); x.doneAt = today(); A.save(); A.route(); }},'Don\'t order')));
      box.append(row);
    });
    if (!isMgr()) box.append(hint('The owner or a manager approves these. You\'ll see it move to the order list when they do.'));
    return box;
  }
  function mailto(x){
    const biz = (A.facts && A.facts()) || {};
    const e = directEmail({email:(x.pick || {}).email, title:x.title, author:x.author, isbn:x.isbn, needBy:x.needBy}, {name:A.site().name, addr:biz.address || '', phone:biz.phone || '', owner:A.myName || ''});
    return 'mailto:' + e.to + '?subject=' + encodeURIComponent(e.subject) + '&body=' + encodeURIComponent(e.body);
  }
  // Approved -> a one-book customer list on "Order a customer's list", with the vendor and prices filled in.
  function approve(x, self){
    const s = S(); s.listorders = s.listorders || {}; const m = s.listorders[s.site] = s.listorders[s.site] || {lists:[], set:{target:0.5, channels:{}}}; m.lists = m.lists || [];
    const p = x.pick || {}, ch = p.id === 'amazonFast' ? 'amazon' : p.id === 'direct' ? 'direct' : String(p.id || '').replace(/^u_/, '');
    const line = {id:uid(), do:'order', raw:x.text, ask:x.text, title:x.title, isbn:x.isbn, author:x.author, pub:x.pub, qty:+x.qty || 1, list:x.list, price:x.price || null, forWho:x.name || '',
      ch:LO.CHANNELS[ch] ? ch : 'amazon', chPicked:true, costTyped:p.cost != null ? p.cost : null, usedOk:!!p.used, cond:p.used ? (p.cond || 'used') : '', note:p.t ? 'Picked at the counter: ' + p.t : ''};
    const list = {id:uid(), at:today(), by:A.me(), cust:x.name || 'Counter customer', needBy:x.needBy || '', lines:[line], fromWant:x.id};
    m.lists.push(list); x.status = self ? 'buying' : 'special'; x.list = list.id; x.doneBy = A.me(); x.doneAt = today(); A.save();
    if (self || !A.viewOn('listorder')){ toast('Approved: place the order, then type the order number.', {mood:'proud'}); A.route(); return; }
    toast('On the order list. Place it, then type the order number.', {mood:'celebrating'}); A.go('listorder/' + list.id);
  }
  function declinesCard(){
    const st = declineStats(here(), today(), 90); if (!st.length) return null;
    const tot = st.reduce((a, b) => a + b.n, 0);
    return h('details',{class:'card soft'}, h('summary',null, tot + ' customer' + (tot === 1 ? '' : 's') + ' said no in the last 90 days'),
      h('ul',{class:'small'}, st.map(x => h('li',null, x.t + ': ' + x.n))),
      st[0].k === 'slow' ? hint('Speed is the top reason. Open "Fastest" options first, and keep the books people ask for on the shelf (Keep in stock).') : null,
      h('div',{class:'list'}, here().filter(x => x.status === 'declined').slice(0, 10).map(x => h('div',{class:'item small'}, (x.title || x.text) + ' · ' + (REASONS[x.why] || 'Other') + ' · ' + A.fmtDate(x.at)))));
  }

  A.register({id:'wantbook', name:'Order a book for a customer', what:'One book for a customer at the counter: when they need it, the edition, every way to get it new with cost, margin and arrival, the words to say, then the owner\'s OK. Declines are counted with the reason.', tiers:['staff','lead','manager','owner'],
    views:{wantbook:{t:'Order a book for a customer', ic:'⚡', render:view, area:'stock', group:'Ordering'}}});
  if (A.addScreenTips) A.addScreenTips({wantbook:'Ask when they need it first. Then type, paste or photograph what they asked for, pick the edition, and offer the fastest or the best-margin way. They say yes: it goes to the owner. They say no: tap why.'});
  if (window.SSAreas && SSAreas.needs) SSAreas.needs.push(() => { if (!isMgr()) return []; const n = here().filter(x => x.status === 'request').length;
    const red = track(here(), Date.now(), {}).open.filter(r => r.alarms.some(a => a.level === 'red')).length;
    return [].concat(red ? [{t:'🚨 ' + red + ' customer order' + (red === 1 ? '' : 's') + ' paid or overdue but not ordered', href:'#/wantbook', area:'stock'}] : [],
      n ? [{t:n + ' customer book request' + (n === 1 ? '' : 's') + ' waiting for your OK', href:'#/wantbook', area:'stock'}] : []); });
})();
