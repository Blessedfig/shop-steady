// Fast order: talk a whole order in, get one answer back.
// Christian, Dec 22 2026: he had been talking counter asks into Claude and waiting while it looked each book up. "Can we
// build a faster version of this into the app where it's set up just to do this as a specialty tool, so you don't have to
// build a framework and do the querying and everything else?" Then, about Shopify: "a talk to order in thing, and then I
// could click to checkout. But it populates from that."
//
// One box, the way it is said at the counter, no commas needed:
//   "death note all in one after god one through ten platinum end 1-5 and kuma bear 1 by christmas for Nora"
//   1. parse()   the words -> one line per book. Rules only, no AI. "and 9" adds to the series before it, "no, he has 6"
//                takes a volume off.
//   2. gather()  the store's own data first, all books at once: Shopify's titles, counts and what each cost us, the vendor
//                catalog, copies already on a purchase order. One round of questions however long the list is.
//   3. build()   each book: pull from the shelf, order it (where from, our cost with shipping, margin, the day it gets
//                here), or "still looking". Vendor choice and price rules are the ones in wantbook.js and listorder.js.
//   4. find()    only the books the store has never carried go to the outside book lists, after the first answer shows.
//   5. totals()  one dollar amount, and the words to say.
// The same code runs in the app (#/fast) and behind the "Customer order" button in Shopify POS (pos-api, action "fast").
(function () {
  'use strict';
  const inNode = typeof module !== 'undefined' && module.exports;
  const LO = inNode ? require('./listorder.js') : window.SSListOrder;
  const WB = inNode ? require('./wantbook.js') : window.SSWantBook;

  const MAX_BOOKS = 60; // one order; a longer run is almost always a misheard number
  const MAX_VOL = 200; // "Fahrenheit 451" is a title, not volume 451
  const r2 = n => Math.round(n * 100 + 1e-6) / 100;

  // ---------- 1. reading what was said ----------
  const NUM = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
    fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  };
  const ORDINAL = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
  const isDigits = w => /^\d{1,3}$/.test(w || '') && +w >= 1 && +w <= MAX_VOL;
  const numOf = w => (isDigits(w) ? +w : NUM[w] || 0);
  const plain = s =>
    String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9 ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const titleCase = s => String(s || '').replace(/(^|\s)([a-z])/g, (m, a, b) => a + b.toUpperCase());

  // Which kind of book, when they said. Taken out of the title words and used to choose the edition.
  const EDITIONS = [
    ['one', /\b(?:the\s+)?(?:(?:entire|whole|full|complete)\s+(?:series|thing|set|story)\s+)?(?:all\s+)?in\s+(?:one\s+big(?:\s+(?:book|one|volume))?|one\s+(?:book|volume)|1\s+big(?:\s+book)?)\b|\ball[\s-]+in[\s-]+(?:one|1)(?:\s+edition)?\b/i],
    ['box', /\bbox(?:ed)?[\s-]*sets?\b/i],
    ['omni', /\bomnibus(?:es)?(?:\s+for)?\b|\bdeluxe(?:\s+(?:edition|ed\.?))?\b|\bperfect\s+edition\b|\bcollector'?s?\s+edition\b/i],
  ];
  const IS_ED = {
    one: /all[\s-]*in[\s-]*one|complete (?:edition|series|collection)/i,
    box: /box(?:ed)?[\s-]*set/i,
    omni: /omnibus|deluxe|perfect edition|collector'?s? edition|3-in-1|2-in-1/i,
  };
  const NOVEL = /\blight novels?\b|\(novel\)|\bln\b/i;

  // Counter chatter in front of a title. SAFE never starts a real title; LOOSE might ("Get a Life, Chloe Brown", "I Want to
  // Eat Your Pancreas"), so it is only tried next to the full words.
  const SAFE = /^(?:(?:and|also|plus|then|okay|ok|so|um+|uh+|oh|yeah|yes|copy of|copies of|the book|(?:he|she|they|we|i)(?:'d| would)? (?:wants?|needs?|like|asked for)(?: a copy of)?|(?:can|could) (?:i|we|you) (?:get|have|order)(?: me| us)?|do you have|looking for|give me|i'll take)\s+)+/i;
  const LOOSE = /^(?:(?:and|get|got|grab|add|order|want|need|maybe|now|next|just|like|a|i|he|she|they|we|please)\s+)+/i;
  const TAIL = /(?:\s+(?:and|also|plus|then|please|too|as well|thanks|thank you|or|a|for|by|with|copy|copies))+$/i;
  const FRESH = () => ({ said: '', title: '', series: '', vols: [], ed: '', kind: '', qty: 1, isbn: '', comma: false });

  // One stretch of words (between commas, periods, "also") -> books. Dictation has no commas, so a finished volume number
  // ends a book too: "after god one through ten platinum end one" is two series.
  function readStretch(text, out, comma) {
    let t = ' ' + text.replace(/\s+/g, ' ').trim() + ' ';
    // "volume twenty one" is 21, not 20 and 1
    t = t.replace(/\b(twenty|thirty|forty|fifty)[ -](one|two|three|four|five|six|seven|eight|nine)\b/gi, (m, a, b) => numOf(a.toLowerCase()) + numOf(b.toLowerCase()));
    // "death note all in one after god 1": naming the edition ends that book. The words become a mark (\u0003one) so the "one"
    // in "all in one" isn't read as volume 1.
    for (const [k, re] of EDITIONS.slice(0, 2)) {
      const m = re.exec(t);
      if (!m) continue;
      const before = t.slice(0, m.index) + ' \u0003' + k + ' ', rest = t.slice(m.index + m[0].length).replace(/^\s*and\s/i, ' ');
      if (plain(t.slice(0, m.index) + ' ').replace(SAFE, '') && /[a-z]/i.test(rest) && !/^\s*(?:for|of|by|x\d)\b/i.test(rest)) { readStretch(before, out, comma); readStretch(rest, out, false); return; }
      t = before + rest + ' ';
    }
    const last = () => out[out.length - 1];
    // "no, he has 6", "not 6", "take off volume 6": comes off the series just named
    const off = /\b(?:(?:he|she|they|i|we)(?:'ve| have| has)?(?: already)?(?: got| has| have| own| owns)|not|skip|minus|except(?: for)?|take off|scratch|without)\s+(?:vol(?:ume)?s?\.?\s+|number\s+)?(\d{1,3}|[a-z]+)(?=\s)/i.exec(t);
    if (off && numOf(off[1].toLowerCase()) && last() && last().vols.length) {
      const n = numOf(off[1].toLowerCase());
      last().vols = last().vols.filter(v => v !== n);
      last().off = (last().off || []).concat(n);
      t = t.replace(off[0], ' ').replace(/^\s*(?:no|oh|wait)\b/i, ' ');
      if (!t.trim()) return;
    }
    const words = t.replace(/(\d)\s*(?:-|–|—)\s*(\d)/g, '$1 to $2').replace(/\s[-–—!:]+\s/g, ' ').replace(/#\s*(\d)/g, ' vol $1').trim().split(/\s+/);
    let name = [], lead = null; // lead: "volumes 1 to 3 of" said before the title
    const clean = i => (words[i] || '').toLowerCase().replace(/[.,!]+$/, '');
    const isVolWord = w => /^(?:vol|vols|volume|volumes|book|books|number|numbers|no)\.?$/.test(w);
    const isTo = w => /^(?:to|through|thru|till|until)$/.test(w);
    const joins = w => /^(?:and|also|plus|then|&)$/.test(w);
    const flush = vols => {
      const b = makeBook(name.join(' '), comma);
      name = [];
      if (!b) {
        // only a number: "and 9" belongs to the series before it
        if (vols.length && last() && last().title) last().vols = last().vols.concat(vols.filter(v => !last().vols.includes(v)));
        return;
      }
      b.vols = vols;
      out.push(b);
    };
    for (let i = 0; i < words.length; i++) {
      const w = clean(i), said = isVolWord(w) && numOf(clean(i + 1)) > 0; // "volume 3"
      const at = said ? i + 1 : i, n = numOf(clean(at)), after = clean(at + 1);
      const bare = !plain(name.join(' ')).replace(/\b(?:and|also|plus|then|the|get|order)\b/g, '').trim();
      const x = /^x(\d{1,2})$/.exec(w);
      if (x && out.length && !name.length) { last().qty = +x[1]; continue; }
      // "2 copies of X", "two of X": how many, not which one
      if (n && !said && (/^cop(?:y|ies)$/.test(after) || (after === 'of' && bare && !isDigits(w)))) {
        if (lead) { flush(lead); lead = null; }
        else if (!bare && !clean(at + 2)) { name.push('\u0001' + n); i = at + 1; continue; } // "Dune two copies"
        else if (!bare) flush([]); // "the hobbit and one copy of emma": the book before is finished, keep it
        name = ['\u0001' + n];
        while (/^(?:copies|copy|of)$/.test(clean(i + 1))) i++;
        continue;
      }
      // A spelled number is a volume only where a volume can end: before "to 5", before "and", or at the end. "One Piece"
      // and "The Seven Husbands of..." stay titles. A number in front ("20th", "1984") starts a title.
      const ends = !after || isTo(after) || joins(after) || (after === 'of' && bare) || (isDigits(after) && isDigits(w));
      if (!n || (!said && !ends && (bare || !isDigits(w)))) { name.push(words[i]); continue; }
      const vols = [n];
      let j = at;
      for (;;) {
        const a = clean(j + 1), b = clean(j + 2), c = clean(j + 3);
        if (isTo(a) && numOf(b)) { for (let v = vols[vols.length - 1] + 1; v <= numOf(b) && vols.length < MAX_BOOKS; v++) vols.push(v); j += 2; continue; }
        if (isDigits(a) && isDigits(clean(at))) { vols.push(+a); j += 1; continue; }
        // "3 and 4", but not "3 and 7 Seeds": the number has to end there too
        if (joins(a) && numOf(b) && (!c || isTo(c) || joins(c) || isDigits(c) || (c === 'of' && bare))) { vols.push(numOf(b)); j += 2; continue; }
        break;
      }
      i = j;
      const list = [...new Set(vols)];
      if (clean(i + 1) === 'of' && (bare || lead)) { if (lead) flush(lead); lead = list; name = []; i++; continue; } // "10 of After God"
      if (lead) { // the title after "1 to 3 of" is done; this number starts something else
        flush(lead); lead = null;
        if (last()) last().vols = [...new Set(last().vols.concat(list))];
        continue;
      }
      flush(list);
      // "apothecary diaries 1 to 4 light novel"
      const kind = /^(light novels?|ln|manga)\b/.exec(clean(i + 1) + ' ' + clean(i + 2));
      if (kind && last()) { last().kind = kind[1] === 'manga' ? 'manga' : 'novel'; i += /^light/.test(kind[1]) ? 2 : 1; }
    }
    if (name.length) flush(lead || []);
  }
  function makeBook(raw, comma) {
    let s = ' ' + raw + ' ', qty = 1;
    const q = /\u0001(\d+)/.exec(s);
    if (q) { qty = Math.min(99, +q[1]); s = s.replace(q[0], ' '); }
    const x = /\s(?:x\s?(\d{1,2})|(\d{1,2})\s?x)\s/i.exec(s);
    if (x) { qty = +(x[1] || x[2]); s = s.replace(x[0], ' '); }
    const b = Object.assign(FRESH(), { said: raw.replace(/\u0001/g, '').replace(/\u0003one/, 'all in one').replace(/\u0003box/, 'box set').trim(), qty, comma });
    const mark = /\u0003(one|box)/.exec(s);
    if (mark) { b.ed = mark[1]; s = s.replace(mark[0], ' '); } else for (const [k, re] of EDITIONS) if (re.test(s)) { b.ed = k; s = s.replace(re, ' '); break; }
    if (/\b(?:entire|whole|full|complete)\s+(?:series|run|set)\b/i.test(s)) { b.all = !b.ed; s = s.replace(/\b(?:the\s+)?(?:entire|whole|full|complete)\s+(?:series|run|set)(?:\s+of)?\b/i, ' '); }
    if (/\blight novels?\b/i.test(s)) { b.kind = 'novel'; s = s.replace(/\b(?:the\s+)?light novels?\b/i, ' '); } else if (/\bmangas?\b/i.test(s)) { b.kind = 'manga'; s = s.replace(/\b(?:the\s+)?mangas?\b/i, ' '); }
    s = s.replace(/\s+/g, ' ').trim() + ' ';
    s = s.replace(SAFE, '').replace(/^(?:of|for)\s/i, '').trim().replace(TAIL, '').replace(/^[\s,.;:!?"“”-]+|[\s,.;:!?"“”-]+$/g, '');
    const by = /^(.+?)\s+by\s+([A-Za-z][\w.'’ -]{1,60})$/i.exec(s);
    if (by) { s = by[1]; b.author = by[2]; }
    if (!plain(s) || /^(?:no|yes|the|and|it|that|this|one|them|vol|volume|book|please|thanks|thank you|too|as well|okay|ok)$/i.test(plain(s))) return null;
    b.title = titleCase(s);
    const loose = s.replace(LOOSE, '');
    if (loose !== s && plain(loose)) b.alt = loose;
    return b;
  }

  // text -> {books:[{title, vols, ed, kind, qty, isbn, author}], needBy, needWords, usedOk, name}
  function parse(text, today) {
    let raw = String(text || '').replace(/\r?\n+/g, ' ; ');
    const isbns = [];
    raw = raw.replace(/\b97[89](?:[ -]?\d){10}(?!\d)|\b\d{9}[\dXx]\b/g, m => { const i = LO.isbn13(m); if (!i) return m; isbns.push(i); return ' ; \u0002' + (isbns.length - 1) + ' ; '; });
    // "Ana wants...": a name in front
    let who = '';
    raw = raw.replace(/^\s*([A-Z][a-z'’-]+(?:\s[A-Z][a-z'’-]+)?)\s+(?:wants?|needs?|is looking for|would like|asked for)\s+/, (m, n) => { if (/^(?:He|She|They|We|I|You|Who|Customer|Someone|The|This|That|Mom|Dad|Everyone)\b/.test(n)) return m; who = n; return ' '; });
    // when, used or new, who for: the same reader the one-book screen uses. It drops those words from the ask.
    const said = WB.parseSpoken(raw, today);
    let body = said.ask;
    const out = [];
    // a quoted title is taken whole
    body = body.replace(/["“]([^"”]{2,120})["”]/g, (m, t) => { isbns.push({ title: t }); return ' ; \u0002' + (isbns.length - 1) + ' ; '; });
    body = body.replace(/(^|[;.]\s*)([A-Za-z]{1,2})\s*,\s+/g, '$1$2 ');
    body.split(/\s*(;|[.?!](?=\s|$)|,|\b(?:and also|also|plus|and then|oh and)\b)\s*/i).reduce((sep, part, i) => {
      if (i % 2) return part;
      const p = part.trim();
      if (!p) return sep;
      const k = /^\u0002(\d+)$/.exec(p);
      if (k) { const v = isbns[+k[1]]; out.push(Object.assign(FRESH(), typeof v === 'string' ? { isbn: v, said: v } : { title: v.title, said: v.title, exact: true })); return ''; }
      readStretch(p, out, sep === ',');
      return '';
    }, '');
    // the same series named twice is one line ("after god 1-8 ... and after god 9")
    const books = [];
    out.forEach(b => {
      const same = !b.isbn && books.find(o => !o.isbn && o.ed === b.ed && o.kind === b.kind && plain(o.title) === plain(b.title));
      if (same && b.vols.length) { same.vols = [...new Set(same.vols.concat(b.vols))]; same.vols.sort((x, y) => x - y); } else if (!same) books.push(b);
    });
    return { books, needBy: said.needBy, needWords: said.needWords, usedOk: said.usedOk, name: said.name || who };
  }

  // ---------- 2. the store's own data ----------
  const STOP = /^(?:the|a|an|of|and|in|on|to|for|vol|volume|book|by|edition|series)$/;
  const squeeze = w => w.replace(/(.)\1+/g, '$1'); // "kumma" and "kuma" are the same word at a noisy counter
  const wordsOf = s => plain(s).split(' ').filter(Boolean);
  const keyWords = s => { const w = wordsOf(s).filter(x => !STOP.test(x)); return w.length ? w : wordsOf(s); };
  // The words to search a book list for: the longest two are enough to find it, and short ones match too much.
  // Listings write "Journey's", so the part before the apostrophe is searched.
  const searchWords = b => keyWords(String(b.alt || b.title).replace(/['’]s?\b/gi, ' ')).slice().sort((x, y) => y.length - x.length).slice(0, 2);
  // A looser look when the spelling finds nothing: any letter where a vowel goes, no plural s, no doubled letters. Finds
  // "Pokémon" for "pokemon" and "Kuma" for "kumma"; fit() then throws out what doesn't really match.
  const looseWord = w => squeeze(w).replace(/s$/, '').replace(/[aeiou]/g, '_');

  function volOf(title) {
    const t = String(title || '');
    const m = /\b(?:vol(?:ume)?s?\.?|book|#|no\.?)\s*#?\s*(\d{1,3})\b/i.exec(t) || /#\s*(\d{1,3})\b/.exec(t) || /(?:^|[\s,(])(\d{1,3})\s*(?:\)|\(.*\))?\s*$/.exec(t) || /[a-z]\s(\d{1,3})(?=\s*[:(,-])/i.exec(t);
    return m ? +m[1] : 0;
  }
  const near = (a, b) => {
    if (a === b) return true;
    if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, miss = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++miss > 1) return false;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
    }
    return miss + (a.length - i) + (b.length - j) <= 1;
  };
  // How well a listing's title fits what was said: 0 to 1. Every said word should be there; extra words cost a little.
  function fit(b, title) {
    return b.alt ? Math.max(fitWords(b.title, title), fitWords(b.alt, title) - 0.05) : fitWords(b.title, title);
  }
  function fitWords(asked, title) {
    const want = keyWords(asked).map(squeeze), have = keyWords(title).map(squeeze).filter(w => !/^\d+$/.test(w) || want.includes(w));
    if (!want.length) return 0;
    const hit = want.filter(w => have.some(x => near(w, x))).length / want.length;
    if (hit < 0.6) return 0;
    const extra = Math.max(0, have.length - want.length);
    const starts = plain(title).startsWith(plain(asked)) ? 0.1 : 0;
    return Math.max(0, Math.min(1, hit - Math.min(0.35, extra * 0.05) + starts));
  }
  const looksUsed = r => /\bused\b|pre-?owned|second ?hand/i.test([r.product_title, r.product_type, r.vendor, r.variant_title].join(' '));
  // Imported titles carry "by Sumi  Eno: Paperback; 192 pages / English" on the end
  const rowTitle = r => (r.product_title + (r.variant_title && r.variant_title !== 'Default Title' ? ' ' + r.variant_title : '')).replace(/\s*[:;]\s*(?:Paperback|Hardcover|Mass Market|Board book)\s*;.*$/i, '').replace(/\s+/g, ' ').trim();
  const rowIsbn = r => LO.isbn13(r.barcode) || LO.isbn13(r.sku);

  // Best listing for one book. The store has duplicate listings of some books, so between equal fits the one with copies
  // on the shelf wins, then the one with a real ISBN.
  function bestRow(b, vol, rows, usedOk) {
    let best = null, top = 0;
    rows.forEach(r => {
      const t = rowTitle(r);
      let s = fit(b, t);
      if (!s) return;
      if (vol && volOf(t) !== vol) return;
      const ed = Object.keys(IS_ED).find(k => IS_ED[k].test(t)) || '';
      if (b.ed ? ed !== b.ed : ed) { if (b.ed) return; s -= 0.3; }
      const novel = NOVEL.test(t);
      if (b.kind === 'novel' ? !novel : novel) s -= 0.3;
      if (looksUsed(r) && !usedOk) return;
      if (!vol && !b.ed && volOf(t) > 1) s -= 0.15; // a bare series name means the first one
      if (s < 0.5) return;
      s += (r.available > 0 ? 0.04 : 0) + (rowIsbn(r) ? 0.02 : 0);
      if (s > top) { top = s; best = r; }
    });
    return best;
  }

  const COLS = 'variant_id,product_id,inventory_item_id,product_title,variant_title,price,available,barcode,sku,vendor,product_type';
  const missed = () => Object.assign([], { failed: true }); // couldn't be asked, which is not the same as nothing found
  const quiet = p => Promise.resolve(p).then(r => (r && !r.error ? r.data || [] : missed()), missed);
  // Reads through a Supabase client: the server's in pos-api, the signed-in person's in the app (who sees costs only if
  // the database lets them). Every question is asked at the same time.
  const dbReader = sb => ({
    byCode: codes => (codes.length ? quiet(sb.from('shopify_variants').select(COLS).or('barcode.in.(' + codes.join(',') + '),sku.in.(' + codes.join(',') + ')').limit(200)) : Promise.resolve([])),
    byWords: words => { let q = sb.from('shopify_variants').select(COLS).eq('status', 'ACTIVE'); words.forEach(w => { q = q.ilike('product_title', '%' + w + '%'); }); return quiet(q.order('available', { ascending: false }).limit(400)); },
    catalog: words => { let q = sb.from('catalog_titles').select('item_key,title,contributors,publisher,format,pub_date,list_price'); words.forEach(w => { q = q.ilike('title', '%' + w + '%'); }); return quiet(q.like('item_key', '97%').limit(200)); },
    costs: ids => (ids.length ? quiet(sb.from('shopify_costs').select('inventory_item_id,cost').in('inventory_item_id', ids)) : Promise.resolve([])),
    titles: keys => (keys.length ? quiet(sb.from('catalog_titles').select('item_key,title,contributors,publisher,list_price').in('item_key', keys)) : Promise.resolve([])),
    offers: keys => (keys.length ? quiet(sb.from('vendor_offers').select('item_key,unit_cost,discount,list_price,availability,qty_available,checked_at,vendors(name,status)').in('item_key', keys)) : Promise.resolve([])),
    coming: keys => (keys.length ? quiet(sb.from('purchase_order_lines').select('item_key,qty,qty_received,purchase_orders!inner(status)').in('item_key', keys).in('purchase_orders.status', ['sent', 'confirmed'])) : Promise.resolve([])),
  });

  // The same questions answered from a plain list, for the demo store and when the device is offline: the inventory the
  // app already keeps. rows = [{t, isbn, have, price, cost, vendor}].
  const listReader = inv => {
    const rows = (inv || []).map((x, i) => ({ variant_id: null, product_id: null, inventory_item_id: 'i' + i, product_title: x.t || x.title || '', variant_title: '', price: +x.price || 0, available: +x.have || 0, barcode: x.isbn || x.code || '', sku: '', vendor: x.vendor || '', product_type: x.cond === 'used' ? 'used' : '', cost: +x.cost || 0 }));
    const has = (r, w) => new RegExp(w.replace(/_/g, '.')).test(r.product_title.toLowerCase());
    return {
      byCode: async codes => rows.filter(r => codes.includes(LO.isbn13(r.barcode))),
      byWords: async words => rows.filter(r => words.every(w => has(r, w))).sort((a, b) => b.available - a.available).slice(0, 400),
      catalog: async () => [],
      costs: async ids => rows.filter(r => ids.includes(r.inventory_item_id) && r.cost).map(r => ({ inventory_item_id: r.inventory_item_id, cost: r.cost })),
      offers: async () => [],
      coming: async () => [],
    };
  };

  // The same question asked again within half a minute (every pause in a talk prices the order again) is answered at once.
  function memo(io, ms) {
    const kept = new Map(), out = {};
    Object.keys(io).forEach(k => {
      out[k] = x => {
        const id = k + JSON.stringify(x), hit = kept.get(id);
        if (hit && Date.now() - hit.at < (ms || 30e3)) return hit.p;
        const p = io[k](x);
        kept.set(id, { at: Date.now(), p });
        Promise.resolve(p).then(r => { if (!r || r.failed) kept.delete(id); }, () => kept.delete(id)); // ask again next time
        return p;
      };
    });
    return out;
  }
  const titlesOf = (io, isbns) => (isbns.length && io.titles ? io.titles(isbns) : Promise.resolve([]));

  // "dune and jane eyre" could be two books or one ("Pride and Prejudice"): the places it could split
  const splits = b => {
    const p = b.title.split(/\s+and\s+/i);
    return p.length < 2 || p.length > 4 || b.vols.length > 1 || b.exact ? [] : p.slice(1).map((_, i) => [p.slice(0, i + 1).join(' and '), p.slice(i + 1).join(' and ')]);
  };
  // asks -> {rows per book, costs, offers, coming}. Two rounds: find the listings, then what they cost.
  async function gather(asks, io) {
    const codes = asks.books.map(b => b.isbn).filter(Boolean);
    const named = asks.books.filter(b => !b.isbn);
    const [byCode, titles, ...found] = await Promise.all([io.byCode(codes), titlesOf(io, codes)].concat(named.map(b => look(b, io))));
    const per = asks.books.map(b => (b.isbn ? { rows: byCode.filter(r => rowIsbn(r) === b.isbn || r.barcode === b.isbn || r.sku === b.isbn), cat: titles.filter(c => c.item_key === b.isbn) } : found[named.indexOf(b)]));
    return { per };
  }
  async function look(b, io) {
      const w = searchWords(b);
      if (!w.length) return { rows: [], cat: [] };
      const parts = splits(b);
      if (parts.length) {
        const halves = [...new Set(parts.flat())];
        const got = await Promise.all([ask1(w, io)].concat(halves.map(t => ask1(searchWords({ title: t }), io))));
        return Object.assign({}, got[0], { parts, halves: Object.fromEntries(halves.map((t, i) => [t, got[i + 1]])) });
      }
      return ask1(w, io);
  }
  async function ask1(w, io) {
      const [rows, cat] = await Promise.all([io.byWords(w), io.catalog(w)]);
      if (rows.length || cat.length) return { rows, cat };
      // nothing under that spelling: try the start of the words, doubled letters made single
      const loose = [...new Set(w.map(looseWord).filter(x => x.replace(/_/g, '').length > 1))];
      return loose.length ? { rows: await io.byWords(loose), cat: [] } : { rows: [], cat: [] };
  }

  // ---------- 3. one line per book ----------
  const keyOf = (b, v) => (b.isbn || [plain(b.title), b.ed, b.kind, v || ''].join('|'));
  // "I, Doko" and "The Lion, the Witch and the Wardrobe": two pieces split at a comma that are one title in the store
  function rejoin(asks, g) {
    for (let i = 0; i < asks.books.length - 1; i++) {
      const a = asks.books[i], b = asks.books[i + 1];
      if (!b.comma || a.isbn || b.isbn || a.vols.length || a.ed || b.ed) continue;
      const both = plain(a.title + ' ' + b.title);
      const rows = g.per[i].rows.concat(g.per[i + 1].rows), cat = g.per[i].cat.concat(g.per[i + 1].cat);
      if (!rows.some(r => plain(rowTitle(r)).startsWith(both)) && !cat.some(c => plain(c.title).startsWith(both))) continue;
      a.title = a.title + ', ' + b.title;
      a.vols = b.vols;
      asks.books.splice(i + 1, 1);
      g.per[i] = { rows, cat };
      g.per.splice(i + 1, 1);
    }
  }
  const bestFit = (title, g) => Math.max(0, ...g.rows.map(r => fitWords(title, rowTitle(r))), ...g.cat.map(c => fitWords(title, c.title)));
  // "dune and jane eyre": two books when the store knows the halves better than the whole
  function resplit(asks, g) {
    for (let i = 0; i < asks.books.length; i++) {
      const b = asks.books[i], p = g.per[i];
      if (!p.parts || bestFit(b.title, p) >= 0.8) continue;
      const best = p.parts.map(([x, y]) => ({ x, y, fx: bestFit(x, p.halves[x]), fy: bestFit(y, p.halves[y]) })).sort((m, n) => n.fx + n.fy - m.fx - m.fy)[0];
      if (Math.max(best.fx, best.fy) < 0.9) continue;
      asks.books.splice(i, 1, Object.assign({}, b, { title: best.x, said: best.x, vols: [], alt: '' }), Object.assign({}, b, { title: best.y, said: best.y, alt: '', qty: 1 }));
      g.per.splice(i, 1, p.halves[best.x], p.halves[best.y]);
      i++;
    }
  }
  function lines(asks, g) {
    rejoin(asks, g);
    resplit(asks, g);
    const out = [];
    asks.books.forEach((b, i) => {
      const { rows, cat } = g.per[i];
      let vols = b.vols.slice(), book = b;
      // "Ready Player One", "Catch 22": the whole thing is a title we know, so the number isn't a volume
      const whole = vols.length === 1 ? plain(b.said || b.title + ' ' + vols[0]) : '';
      if (vols.length === 1 && !b.ed) {
        const names = [b.title + ' ' + vols[0]].concat(Object.keys(NUM).filter(k => NUM[k] === vols[0]).map(k => b.title + ' ' + k)).concat(ORDINAL[vols[0]] ? ['the ' + ORDINAL[vols[0]] + ' ' + b.title, ORDINAL[vols[0]] + ' ' + b.title] : []).map(plain).concat(whole);
        const hit = rows.map(rowTitle).concat(cat.map(c => c.title)).find(t => names.includes(plain(t).replace(/ (?:a novel|paperback|hardcover)$/, '')) && !/\bvol/i.test(t));
        if (hit) { book = Object.assign({}, b, { title: hit }); vols = []; }
      }
      if (b.all && !vols.length) vols = [...new Set(rows.filter(r => fit(b, rowTitle(r)) >= 0.5).map(r => volOf(rowTitle(r))).filter(Boolean))].sort((x, y) => x - y);
      (vols.length ? vols : [0]).forEach(v => {
        if (out.length >= MAX_BOOKS) return;
        const l = { key: keyOf(b, v), said: b.said || b.title, ask: book.title + (v ? ', Vol. ' + v : ''), vol: v, ed: b.ed, qty: b.qty || 1, isbn: b.isbn, title: '', author: b.author || '', pub: '', list: 0, have: null, notes: [] };
        const r = b.isbn ? rows.slice().sort((x, y) => (y.available || 0) - (x.available || 0))[0] : bestRow(book, v, rows, asks.usedOk);
        if (r) Object.assign(l, { title: rowTitle(r), isbn: rowIsbn(r) || l.isbn, list: +r.price || 0, have: Math.max(0, +r.available || 0), variantId: r.variant_id, productId: r.product_id, invId: r.inventory_item_id, pub: r.vendor || '' });
        // Real data has different books under one barcode: say so rather than ring the wrong one
        const other = b.isbn && r ? rows.find(x => plain(rowTitle(x)) !== plain(rowTitle(r)) && !fit({ title: rowTitle(r) }, rowTitle(x))) : null;
        if (other) l.notes.push('Another listing has this same barcode: ' + rowTitle(other) + '. Check which book this is.');
        if (b.isbn ? cat[0] && (!r || !l.list) : !r || !l.isbn) {
          const c = b.isbn ? { x: cat[0], s: 1 } : cat.map(x => ({ x, s: (v && volOf(x.title) !== v) || (b.ed && !IS_ED[b.ed].test(x.title)) ? 0 : fit(book, x.title) })).sort((p, q) => q.s - p.s)[0];
          if (c && c.s >= 0.5) Object.assign(l, { title: l.title || c.x.title, isbn: l.isbn || c.x.item_key, author: l.author || c.x.contributors || '', pub: c.x.publisher || l.pub, list: l.list || +c.x.list_price || 0 });
        }
        if (r && !v && !b.isbn && !b.ed && volOf(l.title) && !whole && !/\d/.test(book.title)) l.notes.push('They didn\'t say which one. This is Vol. ' + volOf(l.title) + '.');
        // Another volume of the same series tells us the publisher and the usual price
        if (!b.isbn && v && (!l.list || !l.isbn)) {
          const sibs = rows.filter(x => volOf(rowTitle(x)) && fit(book, rowTitle(x)) >= 0.5 && !IS_ED.one.test(rowTitle(x)) && !IS_ED.box.test(rowTitle(x)) && IS_ED.omni.test(rowTitle(x)) === (b.ed === 'omni') && !looksUsed(x) && +x.price > 0);
          const sib = sibs.sort((p, q) => Math.abs(volOf(rowTitle(p)) - v) - Math.abs(volOf(rowTitle(q)) - v))[0];
          if (sib) { if (!l.isbn) l.group = LO.groupOf(rowIsbn(sib), sib.vendor).g; if (!l.list) { l.list = +sib.price; l.notes.push('Priced like Vol. ' + volOf(rowTitle(sib)) + '. Check it.'); } l.like = sib.product_title; }
        }
        out.push(l);
      });
    });
    return out;
  }
  async function addCosts(ls, io) {
    const isbns = [...new Set(ls.map(l => l.isbn).filter(Boolean))];
    // books whose number was only just found may be in the catalog with a price
    const bare = [...new Set(ls.filter(l => l.isbn && !l.list).map(l => l.isbn))];
    const [costs, offers, coming, titles] = await Promise.all([io.costs(ls.map(l => l.invId).filter(Boolean)), io.offers(isbns), io.coming(isbns), titlesOf(io, bare)]);
    ls.forEach(l => {
      const c = costs.find(x => x.inventory_item_id === l.invId);
      if (c && +c.cost > 0) l.lastCost = +c.cost;
      const t = titles.find(x => x.item_key === l.isbn);
      if (t) { l.title = l.title || t.title; l.pub = l.pub || t.publisher || ''; l.list = l.list || +t.list_price || 0; }
      offers.filter(o => o.item_key === l.isbn && o.vendors).forEach(o => {
        const ch = LO.vendorOf(o.vendors.name), list = +o.list_price || l.list, r = AVAIL[o.availability], cost = +o.unit_cost || (+o.discount > 0 && list ? r2(list * (1 - o.discount)) : 0);
        if (!ch) return;
        if (cost > 0 && o.vendors.status === 'Active') (l.known = l.known || {})[ch] = cost;
        if (r) (l.stock = l.stock || {})[ch] = { r, on: window.SSApp && SSApp.dayOf ? SSApp.dayOf(o.checked_at) : String(o.checked_at || '').slice(0, 10), n: +o.qty_available || 0, by: '' };
      });
      l.coming = coming.filter(x => x.item_key === l.isbn).reduce((a, x) => a + Math.max(0, (+x.qty || 0) - (+x.qty_received || 0)), 0);
    });
    return ls;
  }

  // ---------- what the store already found out ----------
  // Christian, Dec 26 2026: finding who has a book, our cost and the day it arrives must be "waaaay faster". Most of it was
  // looked up once already, so every answer is kept with its date (listorders[site].seen, written by app/sellers.js):
  //   seen[isbn] = {t, list, pub, at, ch: {[seller]: {r: yes|no|late|oop, on, cost, con, by}}}
  // The next ask shows it at once, and says how old it is. An old answer is shown but never trusted as today's.
  const AVAIL = { in_stock: 'yes', low: 'yes', backorder: 'late', forthcoming: 'late', out_of_print: 'oop', not_available: 'no' };
  const stockId = id => (id === 'amazonFast' ? 'amazon' : id);
  const ageOf = (on, today) => (on ? Math.round((Date.parse(today) - Date.parse(on)) / 864e5) : 1e9);
  // Amazon and the used sellers change by the hour; a publisher's price holds for a season.
  const priceDays = id => (/^(amazon|amazonFast|ebay|abebooks|u_.*)$/.test(id) ? 1 : 90);
  const stockDays = r => (r === 'oop' ? 365 : r === 'no' ? 14 : 7);
  const fillSeen = (ls, seen) => ls.forEach(l => { const s = seen && l.isbn && seen[l.isbn]; if (s) { l.title = l.title || s.t || ''; l.pub = l.pub || s.pub || ''; l.list = l.list || +s.list || 0; } });
  function useSeen(ls, seen, today) {
    ls.forEach(l => Object.entries((seen && l.isbn && (seen[l.isbn] || {}).ch) || {}).forEach(([id, x]) => {
      const had = (l.stock || {})[id];
      if (x.r && (!had || had.on <= x.on)) (l.stock = l.stock || {})[id] = { r: x.r, on: x.on, n: 0, by: x.by || '' };
      if (!(x.cost > 0)) return;
      if (ageOf(x.con, today) <= priceDays(id)) (l.known = l.known || {})[id] = +x.cost;
      else (l.was = l.was || {})[id] = { cost: +x.cost, on: x.con };
    }));
  }

  // Shelf or order, where from, what to charge. fix = what the person changed: {[key]: {off, qty, pick, list, typed, isbn}}.
  // live = Shopify's count this second, read on the register: {[variantId]: n}.
  function price(ls, ctx) {
    const set = ctx.set || { target: 0.5, channels: {} }, target = LO.marginOf({}, set).target, fix = ctx.fix || {}, live = ctx.live || {};
    return ls.filter(l => !(fix[l.key] || {}).off).map(l0 => {
      const f = fix[l0.key] || {}, l = Object.assign({}, l0, { notes: l0.notes.slice() });
      if (+f.qty > 0) l.qty = Math.min(99, Math.round(+f.qty));
      if (+f.list > 0) { l.list = +f.list; l.notes = l.notes.filter(n => !/^Priced like/.test(n)); }
      if (l.variantId && live[l.variantId] != null) l.have = Math.max(0, +live[l.variantId] || 0);
      l.shelf = f.orderAll ? 0 : Math.min(l.qty, l.have || 0);
      l.order = l.qty - l.shelf;
      l.options = [];
      l.pick = null;
      l.price = l.list;
      if (l.order) {
        const typed = Object.assign({}, l.known, f.typed);
        const pub = l.group && !l.isbn ? (LO.GROUPS[l.group] || {}).t : l.pub;
        const opts = WB.options({ isbn: l.isbn, pub, title: l.title || l.ask, list: l.list, today: ctx.today, needBy: ctx.needBy || '', set, typed, usedOk: ctx.usedOk });
        const all = opts.map(o => { const s = (l.stock || {})[stockId(o.id)]; return Object.assign(o, { stock: s ? Object.assign({ old: ageOf(s.on, ctx.today) > stockDays(s.r) }, s) : null, was: (l.was || {})[o.id] || null }); }), open = all.filter(o => o.open);
        l.closed = all.filter(o => !o.open).map(o => ({ id: o.id, t: o.t, cost: o.cost, margin: o.margin, at: o.at, why: o.why, wait: !!o.wait }));
        l.options = open.map(o => ({ id: o.id, t: o.t, cost: o.cost, ship: o.ship, margin: o.margin, ok: o.ok, at: o.at, fit: o.fit, used: !!o.used, typeIt: !!o.typeIt, min: o.min || 0, site: o.site || '', note: o.note || '', email: o.email || '', phone: o.phone || '', stock: o.stock, was: o.was, charge: WB.chargeFor(o, l.list, target) }));
        // "Don't offer to get them if they aren't on the publisher site": a seller known not to have it is never picked for them
        const said = o => (o.stock && !o.stock.old ? o.stock.r : ''), able = open.filter(o => !/^(no|oop)$/.test(said(o))), soon = able.filter(o => said(o) !== 'late');
        const best = WB.rank(soon.length ? soon : able).pick;
        l.pick = l.options.find(o => o.id === f.pick) || (best && l.options.find(o => o.id === best.id)) || null;
        // On the shelf at list price and the rest ordered: one price for the same book
        if (l.pick && l.pick.cost != null) l.price = l.shelf || f.cover ? l.list : l.pick.charge;
        if (l.price > l.list && l.list) l.raised = r2(l.price - l.list);
      }
      // Bad imports left counts like 36 on books the store has one or none of
      if (l.shelf && l.have >= 20) l.notes.push('Shopify says ' + l.have + ' here. That looks wrong, so look on the shelf first.');
      l.deposit = l.order ? depositOf(l.price, set.deposit != null ? +set.deposit : 0.5) : 0;
      if (l.coming) l.notes.push(l.coming + ' already on the way');
      // what still has to be known before this line has a price
      l.state = !l.list ? 'price' : l.order && !(l.pick && l.pick.cost != null) ? 'cost' : 'ok';
      if (l.order && (!l.isbn || !l.title || !l.list)) l.look = true;
      return l;
    });
  }

  // ---------- 5. one amount ----------
  function totals(ls, needBy) {
    let shelf = 0, order = 0, cost = 0, sales = 0, deposit = 0, pull = 0, get = 0, unknown = 0, last = '';
    ls.forEach(l => {
      if (l.state !== 'ok') { unknown++; return; }
      shelf += l.price * l.shelf; pull += l.shelf;
      order += l.price * l.order; get += l.order;
      if (l.order) { deposit += l.deposit * l.order; if (l.pick && l.pick.at > last) last = l.pick.at; }
      const c = (l.shelf ? (l.lastCost || 0) * l.shelf : 0) + (l.order && l.pick && l.pick.cost ? l.pick.cost * l.order : 0);
      if ((!l.shelf || l.lastCost) && (!l.order || (l.pick && l.pick.cost))) { cost += c; sales += l.price * l.qty; }
    });
    return { shelf: r2(shelf), order: r2(order), total: r2(shelf + order), deposit: r2(deposit), today: r2(shelf + deposit), pull, get, unknown, last,
      late: ls.some(l => l.order && l.pick && l.pick.fit === 'late'), cost: r2(cost), margin: sales ? (sales - cost) / sales : null, needBy: needBy || '' };
  }
  // Deposit per copy: whole dollars, never more than the price (the same rule as the POS button's depositFor).
  const depositOf = (p, share) => Math.min(+p || 0, Math.ceil((+p || 0) * share));
  const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const sayDay = iso => { const d = new Date(iso + 'T12:00:00Z'); return DAY[d.getUTCDay()] + ', ' + MON[d.getUTCMonth()] + ' ' + d.getUTCDate(); };
  function words(t) {
    if (!t.pull && !t.get) return '';
    const n = t.pull + t.get, all = n === 1 ? 'it' : n === 2 ? 'both' : 'all ' + n;
    const where = !t.get ? 'We have ' + all + ' right here.'
      : !t.pull ? 'I can order ' + all + ', here by about ' + sayDay(t.last) + '.'
        : 'We have ' + t.pull + ' right here, and I can order the other ' + (t.get === 1 ? 'one' : t.get) + ', here by about ' + sayDay(t.last) + '.';
    return where + ' That\'s $' + t.total.toFixed(2) + ' plus tax.' + (t.unknown ? ' I still need a price on ' + (t.unknown === 1 ? 'one more' : t.unknown + ' more') + '.' : ' Want me to go ahead?');
  }

  // ---------- 4. books we have never carried ----------
  const ENGLISH = i => /^(?:978[01]|9798)/.test(i || '');
  function match(l, found) {
    const b = { title: String(l.ask).replace(/, Vol\. \d+$/, ''), ed: l.ed };
    const ranked = found.filter(x => x.isbn && ENGLISH(x.isbn) && (!l.vol || volOf(x.title) === l.vol) && (!l.ed || IS_ED[l.ed].test(x.title)))
      .map(x => ({ x, s: fit(b, x.title) + (x.list ? 0.05 : 0) + (l.author && plain(x.author).includes(plain(l.author)) ? 0.2 : 0) })).filter(y => y.s >= 0.6).sort((p, q) => q.s - p.s);
    return ranked[0] ? ranked[0].x : null;
  }
  const fromGoogle = gb => ((gb && gb.items) || []).map(it => { const v = it.volumeInfo || {}, p = (it.saleInfo || {}).listPrice; return { title: v.title || '', author: (v.authors || [])[0] || '', pub: v.publisher || '', isbn: (v.industryIdentifiers || []).map(x => LO.isbn13(x.identifier)).find(ENGLISH) || '', list: p && p.currencyCode === 'USD' && !it.saleInfo.isEbook ? +p.amount : 0 }; });
  // A number with no title or price yet: ask for that exact book, never a lookalike
  async function byNumber(isbn, get, key, books) {
    let found = books ? await books({ isbn }) : null;
    if (!found) {
      const [ol, gb] = await Promise.all([get('https://openlibrary.org/search.json?limit=3&fields=title,author_name,isbn,publisher&q=' + isbn), key ? get('https://www.googleapis.com/books/v1/volumes?country=US&q=isbn:' + isbn + '&key=' + encodeURIComponent(key)) : null]);
      found = fromGoogle(gb).concat(((ol && ol.docs) || []).filter(d => (d.isbn || []).some(x => LO.isbn13(x) === isbn)).map(d => ({ title: d.title || '', author: (d.author_name || [])[0] || '', pub: '', isbn, list: 0 })));
    }
    const same = found.filter(x => x.isbn === isbn);
    return same.length ? same.reduce((a, x) => ({ isbn, title: a.title || x.title, author: a.author || x.author, pub: a.pub || x.pub, list: a.list || +x.list || 0 }), {}) : null;
  }
  // get(url) -> parsed JSON or null. key = a free Google Books key, if the store has one.
  // books({isbn} or {q}) -> [{isbn, title, author, pub, list}] or null: the store's own lookup server, which remembers.
  async function find(ls, get, key, books) {
    const want = ls.filter(l => !l.isbn || !l.title || !l.list).slice(0, 12);
    const got = {};
    await Promise.all(want.map(async l => {
      if (l.isbn) { const m = await byNumber(l.isbn, get, key, books); if (m) got[l.key] = m; return; }
      const q = encodeURIComponent(String(l.ask).replace(', Vol. ', ' ') + (l.ed === 'omni' ? ' omnibus' : l.ed === 'box' ? ' box set' : l.ed === 'one' ? ' all in one' : '') + (l.author ? ' ' + l.author : ''));
      const kept = books ? await books({ q: decodeURIComponent(q) }) : null;
      if (kept) { const m = match(l, kept); if (m) got[l.key] = m; return; }
      const [ol, gb] = await Promise.all([
        get('https://openlibrary.org/search.json?limit=8&language=eng&fields=title,author_name,isbn,publisher,first_publish_year&q=' + q),
        key ? get('https://www.googleapis.com/books/v1/volumes?country=US&printType=books&maxResults=10&q=' + q + '&key=' + encodeURIComponent(key)) : null]);
      const found = fromGoogle(gb)
        .concat(((ol && ol.docs) || []).map(d => ({ title: d.title || '', author: (d.author_name || [])[0] || '', pub: (d.publisher || [])[0] || '', isbn: (d.isbn || []).map(x => LO.isbn13(x)).find(ENGLISH) || '', list: 0 })));
      const m = match(l, found);
      if (m) got[l.key] = m;
    }));
    return got;
  }
  function useFound(ls, got) {
    ls.forEach(l => { const m = got[l.key]; if (!m) return; if (l.isbn) { Object.assign(l, { title: l.title || m.title, author: l.author || m.author, pub: l.pub || m.pub, list: l.list || m.list }); return; } Object.assign(l, { isbn: m.isbn, title: l.title || m.title, author: l.author || m.author, pub: l.group ? l.pub : m.pub, list: l.list || m.list, notes: l.notes.concat('Check it\'s this edition') }); });
    return ls;
  }

  // One decision for the owner, from the priced lines: bring it in, or what stands in the way. "best" is the best we can do
  // on a book that misses the margin at its cover price: the price that holds the margin, or what we make at cover.
  function decide(ans, set) {
    const target = LO.marginOf({}, set || { target: 0.5 }).target,
      out = { go: 'yes', target, under: [], late: [], unknown: [], used: [], get: ans.totals.get };
    ans.lines.forEach(l => {
      const t = l.title || l.ask;
      if (l.state !== 'ok') { out.unknown.push({ key: l.key, title: t, needs: l.state }); return; }
      if (!l.order || !l.pick) return;
      const made = l.price ? (l.price - l.pick.cost) / l.price : 0, atCover = l.list ? (l.list - l.pick.cost) / l.list : 0;
      if (atCover < target - 0.005) out.under.push({ key: l.key, title: t, from: l.pick.t, cost: l.pick.cost, list: l.list, cover: atCover, holds: WB.chargeFor(l.pick, l.list, target), price: l.price, made });
      if (l.pick.fit === 'late') out.late.push({ key: l.key, title: t, at: l.pick.at });
      if (l.pick.used) out.used.push({ key: l.key, title: t, from: l.pick.t });
    });
    out.go = out.unknown.length ? 'wait' : !out.get ? 'shelf' : out.late.length || out.under.length ? 'choose' : 'yes';
    return out;
  }

  // The whole answer. text = what was said, or asks already picked out of a conversation (listen.js asks()). ctx = {today, set, fix, live, needBy?, usedOk?, find?: get, key?}. With find, books we've never
  // carried are looked up outside too (slower); without it they come back marked look:true.
  async function answer(text, io, ctx) {
    const asks = text && typeof text === 'object' ? Object.assign({}, text, { books: text.books.map(b => Object.assign({}, b)) }) : parse(text, ctx.today);
    if (ctx.needBy != null) asks.needBy = ctx.needBy;
    if (ctx.usedOk != null) asks.usedOk = !!ctx.usedOk;
    // an ISBN typed onto a line stands in for that line's words
    const ls = lines(asks, await gather(asks, io));
    Object.entries(ctx.fix || {}).forEach(([k, f]) => { const l = ls.find(x => x.key === k), i = f && LO.isbn13(f.isbn); if (l && i) l.isbn = i; });
    fillSeen(ls, ctx.seen);
    const missed = ctx.find ? await find(ls, ctx.find, ctx.key, ctx.books) : {};
    useFound(ls, missed);
    fillSeen(ls, ctx.seen);
    await addCosts(ls, io);
    useSeen(ls, ctx.seen, ctx.today);
    const priced = price(ls, { today: ctx.today, set: ctx.set, fix: ctx.fix, live: ctx.live, needBy: asks.needBy, usedOk: asks.usedOk });
    const t = totals(priced, asks.needBy);
    return { lines: priced, totals: t, say: words(t), needBy: asks.needBy, needWords: asks.needWords, usedOk: asks.usedOk, name: asks.name, looking: !ctx.find && priced.some(l => l.look) };
  }
  // The customer's yes: the books to order, as requests on the shared "wants" list (the list the owner OKs and orders from).
  function wants(ans, who, base, newId) {
    return ans.lines.filter(l => l.order && l.price > 0).map(l => Object.assign({}, base, { id: newId(), text: l.said, name: who.name || '', contact: who.contact || '', status: 'request', title: l.title || l.ask, author: l.author || '', isbn: l.isbn || '', pub: l.pub || '', qty: l.order,
      list: l.list, price: l.price, needBy: ans.needBy || '', why: '', seen: [], pick: l.pick ? { id: l.pick.id, t: l.pick.t, cost: l.pick.cost, margin: l.pick.margin, at: l.pick.at, used: l.pick.used, cond: '' } : null }));
  }

  // ---------- talked in on a phone, rung up on the register ----------
  // Christian, Dec 26 2026: talk the order into the app on a phone, and it waits in the "Customer order" button on the store's
  // iPad, ready for the cart, no keyboard. It waits in the shared "wants" area as `till`, next to the list it ends up on:
  // {id, at, by, site, name, contact, needBy, norush, usedOk, cond, why, paid, books, fix, count, total, today}. Only the order,
  // never the talk. The register prices it again with live stock. Once it is rung up only {id, at, done, rid} is left, so
  // two iPads (or a tap repeated after a lost answer) can't ring it twice. One nobody rang up keeps waiting: never dropped.
  const cut = (x, n) => String(x == null ? '' : x).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n), isDay = x => (/^\d{4}-\d\d-\d\d$/.test(x || '') ? x : '');
  const whole = (x, max) => Math.min(max, Math.max(0, Math.round(+x || 0)));
  function tillBooks(books) {
    return (Array.isArray(books) ? books : []).filter(b => b && (b.title || b.isbn)).slice(0, MAX_BOOKS).map(b => ({ said: cut(b.said, 300), title: cut(b.title, 200), series: cut(b.series, 200),
      vols: (Array.isArray(b.vols) ? b.vols : []).map(v => whole(v, 9999)).filter(Boolean).slice(0, MAX_BOOKS), ed: IS_ED[b.ed] ? b.ed : '', kind: /^(manga|novel)$/.test(b.kind) ? b.kind : '', qty: whole(b.qty, 99) || 1, isbn: LO.isbn13(b.isbn) || '', author: cut(b.author, 120), comma: true, all: !!b.all }));
  }
  function tillEntry(asks, ans, x) {
    const t = ans.totals;
    return { id: x.id, at: x.at, by: cut(x.by, 80), site: x.site, name: cut(x.name, 80), contact: cut(x.contact, 120), needBy: isDay(ans.needBy), norush: !!x.norush, usedOk: !!ans.usedOk, cond: cut(x.cond, 30), why: cut(x.why, 200),
      paid: /^(part|full)$/.test(x.paid) ? x.paid : '', books: tillBooks(asks.books), fix: x.fix || {}, count: t.pull + t.get, total: t.total, today: t.today };
  }
  const tillOpen = (doc, site) => ((doc && doc.till) || []).filter(x => x && x.id && !x.done && (!site || !x.site || x.site === site) && Array.isArray(x.books)).sort((a, b) => (a.at < b.at ? 1 : -1));
  // What the phone sent, plus anything scanned or typed onto it at the register
  function tillAsks(x, more, today) {
    const add = more && more.trim() ? parse(more, today).books : [];
    return { books: tillBooks(x.books).concat(add), needBy: isDay(x.needBy), needWords: '', usedOk: !!x.usedOk, name: cut(x.name, 80) };
  }
  // Marks one as rung up. 'gone' = somebody already did, or it was taken back. The same rid again is a repeat of this tap.
  function tillDone(doc, id, rid, when) {
    const list = Array.isArray(doc.till) ? doc.till : [], x = list.find(y => y && y.id === id);
    if (!x || (x.done && !(rid && x.rid === rid))) return 'gone';
    if (!x.done) doc.till = list.filter(y => y && (!y.done || Date.parse(when) - Date.parse(y.done) < 864e5)).map(y => (y.id === id ? { id, at: y.at, site: y.site, done: when, rid: rid || '' } : y));
    return '';
  }

  const api = { memo, parse, answer, decide, dbReader, listReader, price, totals, words, wants, volOf, fit, depositOf, tillEntry, tillOpen, tillAsks, tillDone, MAX_BOOKS };
  if (inNode) { module.exports = api; return; }
  if (typeof window === 'undefined') return;
  window.SSFastOrder = api;
})();
