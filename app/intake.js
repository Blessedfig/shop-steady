// "Old and rare books" (Book Intake): the store app's home for books worth a closer look: pre-ISBN, signed, first editions,
// anything special. Christian built this first as a Google Sheet + Apps Script phone app (Dec 2026, files in
// /mnt/project-files/book-intake/, hand-off in HANDOFF.md). This screen is that app moved into Downtown Stube, so there is one
// sign-in, one team list, one Shopify connection and one place for photos. His rules came along unchanged:
//   - Type first: the book type and subject come from his knowledge database (77 types, 201 subjects, eras, rarity tiers,
//     app/intake-data.js). The type says whether a book is usually worth research time, and what traps to watch for.
//   - Photos (cover, spine, title page, copyright page, signature...) go to the store's private storage (supabase/book-intake.sql).
//   - Research by a person: one-tap searches for eBay sold, AbeBooks, viaLibri, Biblio, past auctions and first-edition
//     points. No scraping (those sites ban it). Up to three comps, each Sold or Asking.
//   - Suggested price: a sold comp counts twice, an asking price is cut by the store's discount first (20%).
//   - Flags by hand, no dollar cutoff. The app also flags an unverified signature, an unconfirmed first edition, fewer
//     than 2 comps, a type or subject that is always the owner's to check, and anything the AI says needs a person.
//     Only the owner clears a flag.
//   - The owner sets the final price and sends the book to Shopify as a DRAFT product (never live), or downloads an import
//     file. One way per book, so Shopify never gets it twice.
//   - AI is optional and off until the owner switches it on (book-ai function, the store's own Anthropic key): read the
//     photos against the knowledge database, find comps on the web, or read prices from a page a person opened. It cites
//     database ids, never calls a signature genuine, never sets rarity above Uncommon from photos, and the number line
//     beats the words "First Edition". When someone changes what the AI filled in, the change is kept (corrections).
// Fits with "Price used books" (usedin.js): a used book set aside for a closer look can be opened here in one tap.
// Data: S().intake[site] = {set, books}. Shared with the team (sync.js area 'intake').
(function(){
  'use strict';
  const D = (typeof module !== 'undefined' && module.exports) ? require('./intake-data.js') : (window.SSIntakeData || {groups:[], types:[], subjects:[], eras:[], rarity:[]});

  // ---------- lists (the Google Sheet's Lists tab) ----------
  const BINDINGS = ['Hardcover (cloth)', 'Hardcover (boards)', 'Leather', 'Paperback', 'Pamphlet', 'Other', 'Trade paperback', 'Mass-market paperback', 'Vellum', 'Library binding', 'Original wrappers', 'Spiral'];
  const JACKETS = ['Original', 'Original, price-clipped', 'Facsimile', 'Later printing', 'None', 'Not issued'];
  const SIGNED = ['Not signed', 'Signed (unverified)', 'Inscribed (unverified)', 'Signed', 'Inscribed']; // the last two: owner only, after checking
  const FIRST = ['Yes', 'No', 'Unconfirmed'];
  const SOURCES = ['eBay', 'AbeBooks', 'viaLibri', 'Biblio', 'Auction', 'Points guide', 'Other'];
  const SLOTS = ['Cover', 'Spine', 'Title page', 'Copyright page', 'Signature', 'Jacket flap', 'Other'];
  // Condition grades from research/condition-grades.json. factor = rough share of a Fine copy's price (unconfirmed; comps win).
  const GRADES = [
    {v:'Fine', d:'Close to new with no real defects. Includes As New.', j:'Bright, crisp, no chips or tears, not price clipped.', f:[1, 1]},
    {v:'Near Fine', d:'Almost Fine, one or two very small flaws you have to look for.', j:'A touch of rubbing at spine ends or corners, no real tears.', f:[0.75, 0.9]},
    {v:'Very Good', d:'Used but well kept. Light edge and corner wear, no tears or loose pages.', j:'Light rubbing, maybe a short closed tear or tiny chip, spine slightly sunned.', f:[0.5, 0.7]},
    {v:'Good', d:'Average used copy, complete, with noticeable wear such as rubbing, fading or an owner\'s name.', j:'Several small chips or tears, noticeable fading or soiling, still whole.', f:[0.25, 0.4]},
    {v:'Fair', d:'Worn but text complete. May have cracked hinges, heavy wear, stains or marking. Reading copy.', j:'Large chips, pieces missing, old tape repairs, heavy fading.', f:[0.1, 0.25]},
    {v:'Poor', d:'Heavily damaged or incomplete. Only worth it if the book is very rare.', j:'Mostly gone, or present only in pieces.', f:[0, 0.1]}];
  const DEF_SET = {discount:0.2, soldWeight:2, ai:false, start:1};
  const STATUS = {draft:'Being researched', flagged:'Needs the owner', approved:'Approved', shopify:'Draft in Shopify', file:'In a Shopify file', kept:'Not for sale'};

  // ---------- knowledge lookups ----------
  const find = (list, key, val) => (val === undefined || val === null || val === '') ? null : list.find(x => x[key] === val) || null;
  const typeOf = v => find(D.types, 'name', v) || find(D.types, 'id', v);
  const subjectOf = v => find(D.subjects, 'name', v) || find(D.subjects, 'id', v);
  const eraOf = v => find(D.eras, 'name', v) || find(D.eras, 'id', v);
  const rarityOf = v => find(D.rarity, 'label', v) || find(D.rarity, 'id', v);
  const groupOf = id => find(D.groups, 'id', id);
  const subjectTop = s => s && s.parent ? find(D.subjects, 'id', s.parent) : s;
  function eraFor(year){
    const y = parseInt(String(year || '').replace(/[^0-9]/g, '').slice(0, 4), 10); if (!y) return '';
    const e = D.eras.find(x => y >= x.from && y <= x.to); return e ? e.name : '';
  }
  // Any flag wins; a skip type beats a scan subject unless the book is signed (taxonomy rule "signal").
  function triage(type, subject, signed){
    const t = typeOf(type), s = subjectOf(subject), sigs = [t && t.signal, s && s.signal];
    let signal = '';
    if (sigs.includes('flag')) signal = 'flag';
    else if (t && t.signal === 'skip') signal = /^Signed|^Inscribed/.test(signed || '') ? 'scan' : 'skip';
    else if (sigs.includes('scan')) signal = 'scan';
    else if (sigs.includes('skip')) signal = 'skip';
    else if (t || s) signal = 'info';
    return {signal, type:t, subject:s};
  }
  const TRIAGE_WORDS = {scan:'Usually worth researching', skip:'Usually not worth research time: price it as a general used book', flag:'Set aside for the owner', info:'Depends on the copy'};

  // ---------- numbers the way people type them: "$25", "1,200", "c. 1850", "[1850]", "about 300 g" ----------
  function num(k, v){
    if (v === '' || v === null || v === undefined) return '';
    const s = String(v).replace(/,/g, ''), m = k === 'year' ? s.match(/\d{4}|\d{3}/) : s.match(/\d+(\.\d+)?|\.\d+/);
    return m ? Number(m[0]) : '';
  }

  // ---------- comps, price, flags ----------
  function comps(b){ return (b.comps || []).filter(c => +c.price > 0).slice(0, 3).map(c => ({source:c.source || 'Other', type:c.type === 'Sold' ? 'Sold' : 'Asking', price:+c.price, link:c.link || ''})); }
  // Sold prices rank above asking: each sold comp counts twice, asking prices are cut by the store's discount first.
  function suggest(b, set){
    set = Object.assign({}, DEF_SET, set || {}); const C = comps(b); if (!C.length) return {price:0, why:'Add comps to get a suggested price.'};
    const disc = Math.max(0, Math.min(0.9, +set.discount || 0)), sw = +set.soldWeight || 2;
    let sum = 0, w = 0;
    C.forEach(c => { if (c.type === 'Sold'){ sum += c.price * sw; w += sw; } else { sum += c.price * (1 - disc); w += 1; } });
    const price = Math.round(sum / w), sold = C.filter(c => c.type === 'Sold').length;
    return {price, why:C.length + ' comp' + (C.length > 1 ? 's' : '') + (sold ? ': sold count ' + sw + '×' : ':') + (C.length - sold ? ', asking cut ' + Math.round(disc * 100) + '% first' : '') + ' → $' + price};
  }
  const guessOf = b => { if (!b || !b.aiGuess) return null; if (typeof b.aiGuess === 'object') return b.aiGuess; try { return JSON.parse(b.aiGuess); } catch(e){ return null; } };
  function autoFlags(b){
    const f = [];
    if (/unverified/.test(b.signed || '')) f.push('Verify signature');
    if (comps(b).length < 2) f.push('Fewer than 2 comps');
    if (b.firstEd === 'Unconfirmed') f.push('Confirm first edition');
    const t = typeOf(b.type), s = subjectOf(b.subject);
    if (t && t.signal === 'flag') f.push('Check: ' + t.name);
    if (s && s.signal === 'flag') f.push('Check: ' + s.name);
    const g = guessOf(b); if (g && g.needsHuman && g.needsHuman.length) f.push('AI: ' + g.needsHuman.map(n => n.reason).join('; '));
    return f;
  }
  // Lowest printing in a number line, ignoring two-digit year groups. 0 if none.
  function lowestPrinting(line){
    const nums = String(line || '').match(/\d+/g); if (!nums) return 0;
    const small = nums.filter(n => n.length === 1 || n === '10').map(Number).filter(n => n > 0);
    return small.length ? Math.min(...small) : 0;
  }
  // The number line beats the words "First Edition" (Random House firsts start at 2). Returns a warning or ''.
  function numberLineCheck(b){
    const low = lowestPrinting(b.numberLine); if (!low || b.firstEd !== 'Yes') return '';
    const rh = /random\s*house/i.test(b.publisher || '');
    if (low > 1 && !(rh && low === 2 && /first/i.test(b.edition || ''))) return 'The number line starts at ' + low + ', so this copy is a later printing even if it says "First Edition".';
    return '';
  }

  // ---------- one-tap searches a person runs (no scraping) ----------
  function searchLinks(b){
    const q = [b.title, b.author].filter(Boolean).join(' '); if (!q) return [];
    const e = encodeURIComponent, first = b.firstEd === 'Yes' || b.firstEd === 'Unconfirmed', signed = b.signed && b.signed !== 'Not signed';
    const qq = q + (first ? ' first edition' : '') + (signed ? ' signed' : '');
    return [['eBay sold', 'https://www.ebay.com/sch/i.html?_nkw=' + e(qq) + '&LH_Sold=1&LH_Complete=1&_sacat=267'],
      ['AbeBooks', 'https://www.abebooks.com/servlet/SearchResults?tn=' + e(b.title || '') + '&an=' + e(b.author || '') + (first ? '&fe=on' : '') + (signed ? '&sgnd=on' : '') + '&sortby=1'],
      ['viaLibri', 'https://www.vialibri.net/?all_text=' + e(qq)],
      ['Biblio', 'https://www.biblio.com/search.php?title=' + e(b.title || '') + '&author=' + e(b.author || '')],
      ['Past auctions', 'https://www.liveauctioneers.com/search/?keyword=' + e(qq) + '&status=archive'],
      ['First edition points', 'https://www.google.com/search?q=' + e(q + ' first edition identification points')],
      ['Library of Congress', 'https://www.loc.gov/books/?q=' + e(q)],
      ['Open Library', 'https://openlibrary.org/search?q=' + e(q)]];
  }

  // ---------- listing text and tags (same as the Apps Script version, so Shopify collections keep working) ----------
  const isSigned = b => /^(Signed|Inscribed)$/.test(b.signed || '');
  const listingTitle = b => (b.title + (b.author ? ' by ' + b.author : '') + (b.firstEd === 'Yes' ? ', First Edition' : '') + (isSigned(b) ? ', ' + b.signed : '')).slice(0, 255);
  const handle = b => (b.title + ' ' + b.code).toLowerCase().replace(/&/g, 'and').replace(/['",.:()]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 200);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', '\'':'&#39;'}[c]));
  function descriptionHtml(b){
    let x = '<p><strong>' + esc(b.title) + '</strong>' + (b.author ? ' by ' + esc(b.author) : '') + '.</p>';
    const pub = [b.publisher, b.place, b.year].filter(v => v !== '' && v != null).map(esc);
    const ed = (b.edition ? ' Edition: ' + esc(b.edition) + '.' : '') + (b.numberLine ? ' Number line: ' + esc(b.numberLine) + '.' : '');
    if (pub.length || ed) x += '<p>' + pub.join(', ') + (pub.length ? '.' : '') + ed + '</p>';
    const bind = [b.binding, b.jacket ? 'dust jacket: ' + b.jacket : ''].filter(Boolean).map(esc).join(', ');
    if (bind) x += '<p>' + bind + (b.jacketPrice ? ' (jacket price ' + esc(b.jacketPrice) + ')' : '') + '.</p>';
    if (isSigned(b)) x += '<p>' + esc(b.signed) + (b.sigNotes ? ': ' + esc(b.sigNotes) : '') + '.</p>';
    if (b.condition || b.condNotes) x += '<p>Condition: ' + esc(b.condition) + (b.jacketCondition ? ', jacket ' + esc(b.jacketCondition) : '') + (b.condNotes ? '. ' + esc(b.condNotes) : '') + '.</p>';
    return x;
  }
  function tags(b){
    const t = ['Rare & Collectible'];
    if (b.firstEd === 'Yes') t.push('First Edition');
    if (isSigned(b)) t.push('Signed');
    if (+b.year && +b.year < 1970) t.push('Pre-ISBN');
    if (b.binding) t.push(String(b.binding));
    if (b.author) t.push(String(b.author));
    const bt = typeOf(b.type); if (bt) t.push('format:' + bt.id, bt.name);
    const sub = subjectOf(b.subject); if (sub){ const top = subjectTop(sub); if (top && top !== sub) t.push('subject:' + top.id, top.name); t.push('subject:' + sub.id, sub.name); }
    const era = eraOf(b.era) || eraOf(eraFor(b.year)); if (era) t.push('era:' + era.id, era.name);
    const r = rarityOf(b.rarity); if (r && r.tier > 0) t.push('rarity:' + r.id);
    const seen = {};
    return t.map(x => String(x).replace(/,/g, '').trim()).filter(x => { const k = x.toLowerCase(); if (!x || seen[k]) return false; seen[k] = true; return true; });
  }
  const productType = b => { const t = typeOf(b.type); return (t && t.productType) || 'Books'; };
  // What the owner sends to Shopify (shopify-sync action intake-draft). POS-neutral fields in, Shopify words out.
  function shopifyInput(b, price, vendor){
    return {code:b.code, vendor:vendor || '', title:listingTitle(b), html:descriptionHtml(b), type:productType(b), tags:tags(b), handle:handle(b), price:+(+price).toFixed(2),
      cost:b.cost === '' || b.cost == null ? null : +b.cost, weight:+b.weight || null, qty:Math.max(1, Math.round(+b.qty || 1)), isbn:String(b.isbn || '').replace(/[^0-9X]/gi, '').slice(0, 13),
      photos:(b.photos || []).filter(p => p.path).slice(0, 20).map(p => ({path:p.path, alt:b.title + ' - ' + p.slot}))};
  }
  // Shopify's product import file (when Shopify isn't connected). Status draft, like the button.
  function shopifyCsv(books, vendor){
    const cols = ['Handle','Title','Body (HTML)','Vendor','Type','Tags','Published','Option1 Name','Option1 Value','Variant SKU','Variant Grams','Variant Inventory Tracker','Variant Inventory Qty',
      'Variant Inventory Policy','Variant Fulfillment Service','Variant Price','Variant Requires Shipping','Variant Taxable','Variant Barcode','Cost per item','Status'];
    const rows = [cols];
    (books || []).forEach(b => { const p = +b.finalPrice || +b.suggested || 0; if (!(p > 0)) return;
      rows.push([handle(b), listingTitle(b), descriptionHtml(b), vendor || '', productType(b), tags(b).join(', '), 'FALSE', 'Title', 'Default Title', b.code, +b.weight || '', 'shopify',
        Math.max(1, Math.round(+b.qty || 1)), 'deny', 'manual', p.toFixed(2), 'TRUE', 'TRUE', String(b.isbn || ''), b.cost === '' || b.cost == null ? '' : (+b.cost).toFixed(2), 'draft']); });
    return rows;
  }
  // What a person changed after the AI filled it in (the store's corrections, the best data for improving the AI later).
  const LEARN = ['type', 'subject', 'era', 'title', 'author', 'publisher', 'place', 'year', 'edition', 'numberLine', 'firstEd', 'binding', 'jacketPrice', 'signed', 'isbn', 'rarity'];
  function corrections(b){
    const g = guessOf(b); if (!g || !g.fields) return [];
    return LEARN.map(k => { const f = g.fields[k]; if (!f || f.value === '' || f.value == null) return null; const now = b[k] == null ? '' : String(b[k]);
      return now === String(f.value) ? null : {field:k, ai:String(f.value), now, conf:f.confidence || '', ids:(f.ids || []).slice(0, 12)}; }).filter(Boolean);
  }
  const nextCode = (books, start) => { let max = Math.max(0, (+start || 1) - 1); (books || []).forEach(b => { const m = /(\d+)\s*$/.exec(b.code || ''); if (m) max = Math.max(max, +m[1]); }); return 'BK-' + String(max + 1).padStart(4, '0'); };

  const api = {D, BINDINGS, JACKETS, SIGNED, FIRST, SOURCES, SLOTS, GRADES, DEF_SET, typeOf, subjectOf, eraOf, rarityOf, groupOf, subjectTop, eraFor, triage, num, comps, suggest, autoFlags,
    lowestPrinting, numberLineCheck, searchLinks, listingTitle, handle, descriptionHtml, tags, productType, shopifyInput, shopifyCsv, corrections, nextCode};
  if (typeof module !== 'undefined' && module.exports){ module.exports = api; return; }
  window.SSIntake = api;

  // =====================================================================================================================
  // The screen
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, money, download, toCsv, uid} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const rank = () => RANK[S().tier] || 0;
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const newMode = () => !A.helpLevel || A.helpLevel() !== 'expert';
  const hint = t => newMode() ? h('p',{class:'small muted'}, t) : '';
  const live = () => !A.demo && !!A.sb;
  const BUCKET = 'book-intake';
  function M(){ const s = S(); s.intake = s.intake || {}; const m = s.intake[s.site] = s.intake[s.site] || {}; m.set = Object.assign({}, DEF_SET, m.set || {}); m.books = m.books || []; return m; }
  let open = null, filter = null, filterTier = null, q = '';
  document.addEventListener('ss-lock', () => { open = null; filter = null; q = ''; }); // w29 (security): the next person starts on the list

  // ---------- photos: private storage when signed in, this device otherwise ----------
  const urls = {};
  const noNet = () => navigator.onLine === false;
  async function photoUrl(p){
    if (p.local){ if (!urls[p.local] && A.photos) urls[p.local] = await A.photos.get(p.local).catch(() => null); return urls[p.local]; }
    if (!p.path || !live()) return null;
    if (!urls[p.path]){ const s = await A.sb.storage.from(BUCKET).createSignedUrl(p.path, 600); urls[p.path] = s.error ? null : s.data.signedUrl; setTimeout(() => { delete urls[p.path]; }, 540000); }
    return urls[p.path];
  }
  const dataBlob = d => { const [hd, b64] = d.split(','), bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], {type:(/data:([^;]+)/.exec(hd) || [])[1] || 'image/jpeg'}); };
  async function upload(b, slot, d){
    const p = {id:uid(), slot, by:A.me(), at:new Date().toISOString()};
    if (live()){
      const path = 'photos/' + b.id.replace(/[^A-Za-z0-9_-]/g, '') + '/' + slot.toLowerCase().replace(/[^a-z]+/g, '-') + '-' + Date.now() + '.jpg';
      const up = await A.sb.storage.from(BUCKET).upload(path, dataBlob(d), {contentType:'image/jpeg', upsert:false});
      if (!up.error){ p.path = path; urls[path] = d; return p; }
      if (/bucket|not found/i.test(up.error.message)) A.fixToast ? A.fixToast({msg:'Photo storage isn\'t set up yet: run supabase/book-intake.sql once.', fix:'#/setup', fixText:'Setup'}) : toast('Photo storage isn\'t set up yet: run supabase/book-intake.sql.');
      else toast('Saved on this phone for now; it uploads when you tap "Upload".', {mood:'thinking'});
    }
    if (!A.photos){ toast('The photo could not be saved.', {mood:'worried'}); return null; }
    await A.photos.put(p.id, d); p.local = p.id; urls[p.id] = d; return p;
  }
  async function retryUploads(b){
    let n = 0; for (const p of (b.photos || []).filter(x => x.local && !x.path)){ const d = await A.photos.get(p.local).catch(() => null); if (!d) continue;
      const path = 'photos/' + b.id.replace(/[^A-Za-z0-9_-]/g, '') + '/' + p.slot.toLowerCase().replace(/[^a-z]+/g, '-') + '-' + Date.now() + '.jpg';
      const up = await A.sb.storage.from(BUCKET).upload(path, dataBlob(d), {contentType:'image/jpeg', upsert:false}); if (!up.error){ p.path = path; delete p.local; n++; } }
    A.save(); toast(n ? n + ' photo' + (n > 1 ? 's' : '') + ' uploaded' : 'Nothing went up yet. The photos are safe on this phone: try again when the connection is back.'); A.route();
  }

  // ---------- saving rules ----------
  function stamp(b){
    b.suggested = suggest(b, M().set).price || '';
    if (!b.era && b.year) b.era = eraFor(b.year);
    if (b.type && !typeOf(b.type)) b.type = ''; if (b.subject && !subjectOf(b.subject)) b.subject = ''; if (b.rarity && !rarityOf(b.rarity)) b.rarity = '';
    if (b.status === 'draft' && !b.cleared){ // once the owner clears a flag, the automatic ones don't come back
      const auto = autoFlags(b).filter(f => b.researched || f === 'Verify signature');
      if (auto.length){ b.status = 'flagged'; if (!b.flagReason) b.flagReason = 'Auto: ' + auto.join('; '); }
    }
    const c = corrections(b); if (c.length){ b.corr = b.corr || []; c.forEach(x => { if (!b.corr.some(y => y.field === x.field && y.now === x.now)) b.corr.push(Object.assign(x, {by:A.me(), at:A.isoDay(new Date())})); }); }
    b.updatedAt = new Date().toISOString(); b.updatedBy = A.me();
  }
  function newBook(from){
    const m = M(), b = Object.assign({id:uid(), code:nextCode(m.books, m.set.start), status:'draft', addedBy:A.me(), at:new Date().toISOString(), title:'', author:'', publisher:'', place:'', year:'',
      edition:'', numberLine:'', firstEd:'', binding:'', jacket:'', jacketPrice:'', signed:'', sigNotes:'', condition:'', jacketCondition:'', condNotes:'', isbn:'', weight:'',
      photos:[], comps:[{source:'eBay', type:'Sold', price:'', link:''}, {source:'AbeBooks', type:'Asking', price:'', link:''}, {source:'', type:'Asking', price:'', link:''}],
      suggested:'', finalPrice:'', cost:'', qty:1, flagReason:'', ownerNotes:'', type:'', subject:'', era:'', rarity:'', notes:''}, from || {});
    m.books.unshift(b); A.save(); return b;
  }
  // From "Price used books": a book set aside for a closer look moves here with what staff saw.
  A.intakeFromUsed = l => {
    const m = M(), had = m.books.find(b => b.fromUsed === l.id); if (had){ open = had.id; goIntake(); return; }
    const why = [l.lookWhy, (l.look || []).join(', ')].filter(Boolean).join(' · ');
    const b = newBook({title:l.title || '', author:l.author || '', isbn:l.isbn || '', year:l.year || '', fromUsed:l.id, cost:l.cost == null ? '' : l.cost,
      signed:(l.look || []).includes('signed') ? 'Signed (unverified)' : '', firstEd:(l.look || []).includes('first') ? 'Unconfirmed' : '', notes:why ? 'From Price used books: ' + why : ''});
    open = b.id; goIntake();
  };
  const goIntake = () => { if (location.hash === '#/intake') A.route(); else location.hash = '#/intake'; };

  // ---------- list ----------
  function visible(){
    const B = M().books, me = A.me(), t = q.trim().toLowerCase();
    return B.filter(b => (filter === 'all' || (filter === 'mine' ? b.addedBy === me && !['shopify', 'file', 'kept'].includes(b.status) : filter === 'owner' ? b.status === 'flagged' : filter === 'done' ? ['approved', 'shopify', 'file', 'kept'].includes(b.status) : b.status === filter)) &&
      (!t || [b.title, b.author, b.publisher, b.type, b.subject, b.code, b.isbn].join(' ').toLowerCase().includes(t)));
  }
  function view(v){
    const m = M(), b = open && m.books.find(x => x.id === open);
    if (b) return editor(v, b);
    open = null; if (filterTier !== S().tier){ filter = null; filterTier = S().tier; } filter = filter || (isOwner() ? 'owner' : 'mine');
    v.append(head('Stock · ' + A.site().name, 'Old and rare books', 'Photograph it, sort it by type, check what copies sold for, and let the owner set the price. It goes to Shopify as a draft.'));
    if (newMode()) v.append(h('div',{class:'card soft'}, h('b',null,'How it works'), h('ol',{class:'small'},
      h('li',null,'Tap New book. Pick the book type first: the app says if that kind of book is usually worth the time, and what to watch for.'),
      h('li',null,'Take the photos: cover, spine, title page, copyright page, and the signature if there is one.'),
      h('li',null,'Fill in what you can read. Then use the search buttons and type up to three prices. A sold price counts more than an asking price.'),
      h('li',null,'Anything you\'re not sure of: tap "Flag for the owner". Signed, unconfirmed first editions and thin research get flagged by themselves.'),
      h('li',null,'The owner sets the final price and sends it to Shopify as a draft. Nothing goes on sale until the owner makes it active.')),
      h('p',{class:'small muted'}, 'Everyday used books with a barcode are quicker on ', h('a',{href:'#/usedin'},'Price used books'), '.')));
    const flagged = m.books.filter(x => x.status === 'flagged').length;
    const tabs = [['mine','My books'], ['owner','Needs the owner' + (flagged ? ' (' + flagged + ')' : '')], ['draft','Being researched'], ['approved','Approved'], ['done','Done'], ['all','All']];
    const bar = h('div',{class:'row', role:'tablist'}, tabs.map(([k, t]) => h('button',{type:'button', role:'tab', class:'btn sm ' + (filter === k ? '' : 'ghost'), 'aria-selected':String(filter === k), onclick:() => { filter = k; A.route(); }}, t)));
    const search = h('input',{type:'search', value:q, placeholder:'Search title, author, type, BK number', 'aria-label':'Search old and rare books'});
    search.addEventListener('input', () => { q = search.value; const l = document.getElementById('bi-list'); if (l) l.replaceWith(listCard()); });
    v.append(h('div',{class:'row'}, h('button',{class:'btn', type:'button', onclick:() => { const b = newBook(); open = b.id; A.route(); }}, '＋ New book')), bar, search, listCard());
    if (isOwner()) v.append(settingsCard(m));
  }
  function listCard(){
    const L = visible(), box = h('div',{class:'card', id:'bi-list'});
    if (!L.length){ box.append(h('p',{class:'muted small'}, filter === 'owner' ? 'Nothing is waiting for the owner.' : 'No books here yet.')); return box; }
    L.slice(0, 200).forEach(b => { const s = triage(b.type, b.subject, b.signed).signal, p = +b.finalPrice || +b.suggested;
      box.append(h('button',{type:'button', class:'item linkrow', style:'display:block;width:100%;text-align:left;min-height:44px', onclick:() => { open = b.id; A.route(); }},
        h('b',null, (b.title || 'Untitled') + (b.author ? ' · ' + b.author : '')),
        h('div',{class:'small muted'}, [b.code, STATUS[b.status] || b.status, b.type, b.year, s === 'flag' || b.status === 'flagged' ? '🚩' : '', p ? money(p) : '', (b.photos || []).length + ' photo' + ((b.photos || []).length === 1 ? '' : 's')].filter(Boolean).join(' · ')))); });
    return box;
  }

  // ---------- one book ----------
  function editor(v, b){
    const set = M().set, own = isOwner(), locked = ['shopify', 'file'].includes(b.status) && !own;
    v.append(head('Old and rare books', (b.title || 'New book') + ' · ' + b.code, STATUS[b.status] + (b.addedBy ? ' · added by ' + b.addedBy : '')));
    v.append(h('div',{class:'row'}, h('button',{class:'btn quiet sm', type:'button', onclick:() => { save(b); open = null; A.route(); }}, '← All books')));
    const changed = () => { stamp(b); A.save(); refresh(); };
    const inp = (k, label, o) => { o = o || {}; const i = h(o.area ? 'textarea' : 'input', Object.assign({'aria-label':label, value:o.area ? null : (b[k] == null ? '' : b[k]), placeholder:o.ph || '', disabled:locked || null},
      o.area ? {rows:2} : {type:o.type || 'text', inputmode:o.mode || null}), o.area ? (b[k] || '') : null);
      i.addEventListener('change', () => { b[k] = o.num ? num(k, i.value) : i.value.trim(); if (o.num && i.value !== String(b[k])) i.value = b[k]; if (k === 'year' && !b.eraSet){ b.era = eraFor(b.year); const es = document.querySelector('select[aria-label="Era"]'); if (es) es.value = b.era; } changed(); });
      return h('label',{class:'f'}, label + ' ', i, o.help ? h('span',{class:'small muted'}, o.help) : null); };
    const pick = (k, label, list, o) => { o = o || {}; const s = h('select',{'aria-label':label, disabled:locked || null}, h('option',{value:''}, o.blank || '—'), list.map(x => Array.isArray(x) ? h('optgroup',{label:x[0]}, x[1].map(y => h('option',{value:y, selected:b[k] === y}, y))) : h('option',{value:x, selected:b[k] === x}, x)));
      s.addEventListener('change', () => { b[k] = s.value; if (k === 'era') b.eraSet = !!s.value; changed(); }); return h('label',{class:'f'}, label + ' ', s, o.help ? h('span',{class:'small muted'}, o.help) : null); };

    // 0. type first
    const typeOpts = D.groups.map(g => [g.name, D.types.filter(t => t.group === g.id).map(t => t.name)]).filter(x => x[1].length);
    const subjOpts = D.subjects.filter(x => !x.parent).map(top => [top.name, [top.name].concat(D.subjects.filter(x => x.parent === top.id).map(x => x.name))]);
    const tri = h('div',{id:'bi-tri'});
    v.append(h('div',{class:'card'}, h('h2',null,'1. What kind of book is it?'), hint('Type first. It decides how much time this book deserves.'),
      h('div',{class:'grid small'}, pick('type', 'Book type', typeOpts, {blank:'Pick the type'}), pick('subject', 'Subject', subjOpts, {blank:'Pick the subject'}),
        pick('era', 'Era', D.eras.map(e => e.name), {blank:'From the year', help:'Fills in from the year.'}), rank() >= 1 && !locked ? pick('rarity', 'Rarity', D.rarity.map(r => r.label), {help:'Above Uncommon needs copy counts from your searches.'}) : null), tri));

    // 1. photos
    const strip = h('div',{class:'row', id:'bi-photos'});
    const drawPhotos = () => { strip.replaceChildren(); (b.photos || []).forEach(async p => { const u = await photoUrl(p);
      strip.append(h('figure',{class:'small', style:'margin:0;max-width:110px'}, u ? h('a',{href:u, target:'_blank', rel:'noopener'}, h('img',{src:u, alt:p.slot + ' photo', style:'width:100px;height:100px;object-fit:cover;border-radius:6px'})) : h('div',{class:'muted'}, p.local ? '(on another phone)' : noNet() ? '(shows when you\'re back online)' : '(could not open it just now)'),
        h('figcaption',null, p.slot + (p.local && !p.path ? ' · this phone only' : ''), locked ? null : h('button',{class:'linkbtn small', type:'button', 'aria-label':'Remove ' + p.slot + ' photo', onclick:async () => {
          if (p.path && live()){ const r = await A.sb.storage.from(BUCKET).remove([p.path]); if (r.error){ toast(A.netFail(r.error) ? 'Removing this photo needs the internet. Try again when you\'re back online.' : r.error.message); return; } }
          b.photos = b.photos.filter(x => x !== p); A.save(); drawPhotos(); }}, 'Remove')))); }); };
    const have = new Set((b.photos || []).map(p => p.slot));
    const slotBtns = h('div',{class:'row'}, SLOTS.map(s => h('button',{class:'btn sm ' + (have.has(s) ? 'ghost' : ''), type:'button', disabled:locked || null, onclick:async e => {
      if (!A.scanner || !A.scanner.photo) return toast('The camera isn\'t available here.'); const d = await A.scanner.photo({max:1600, quality:0.82}); if (!d) return;
      e.target.disabled = true; const p = await upload(b, s, d); e.target.disabled = false; if (!p) return; b.photos = (b.photos || []).concat(p); A.save(); drawPhotos(); e.target.classList.add('ghost'); }}, '📸 ' + s)));
    const waiting = (b.photos || []).some(p => p.local && !p.path) && live();
    v.append(h('div',{class:'card'}, h('h2',null,'2. Photos'), hint('Cover, spine, title page and copyright page for every book; the signature too if it has one. Fill the frame and keep it sharp: the copyright page decides first editions.'),
      slotBtns, strip, waiting ? h('button',{class:'btn sm', type:'button', onclick:() => retryUploads(b)}, 'Upload photos saved on this phone') : null,
      aiOn() && !locked ? h('div',{class:'row'}, h('button',{class:'btn ghost sm', type:'button', onclick:e => aiIdentify(b, e.target)}, '✨ Identify from the photos'), hint('Reads the photos against the store\'s knowledge database and fills in what it can. It shows why for every field.')) : locked ? null : aiOffNote(),
      aiPanel(b)));
    drawPhotos();

    // 2. the book
    v.append(h('div',{class:'card'}, h('h2',null,'3. What it says'), hint('Copy it as printed. Leave a box empty rather than guess.'),
      h('div',{class:'grid small'}, inp('title', 'Title'), inp('author', 'Author'), inp('publisher', 'Publisher'), inp('place', 'Place published'), inp('year', 'Year', {mode:'numeric', num:true, help:'"c. 1850" is fine.'}),
        inp('edition', 'Edition statement', {ph:'e.g. First Edition'}), inp('numberLine', 'Number line', {ph:'e.g. 10 9 8 7 6 5 4 3 2 1', help:'The lowest number is the printing.'}),
        pick('firstEd', 'First edition?', FIRST), pick('binding', 'Binding', BINDINGS), pick('jacket', 'Dust jacket', JACKETS), inp('jacketPrice', 'Price on the jacket', {ph:'$4.95 or clipped'}),
        pick('signed', 'Signed?', own ? SIGNED : SIGNED.slice(0, 3), {help:own ? 'Only you mark a signature as checked.' : 'Staff mark it unverified; the owner checks it.'}), inp('sigNotes', 'Signature or inscription notes'),
        inp('isbn', 'ISBN (if any)', {mode:'numeric'}), inp('weight', 'Weight (grams)', {mode:'numeric', num:true}))));
    v.append(h('div',{class:'card'}, h('h2',null,'4. Condition'), h('div',{class:'grid small'}, pick('condition', 'Book', GRADES.map(g => g.v)), pick('jacketCondition', 'Jacket', GRADES.map(g => g.v)), inp('condNotes', 'Condition notes', {area:true})),
      h('details',{class:'small'}, h('summary',null,'What the grades mean'), h('ul',null, GRADES.map(g => h('li',null, h('b',null, g.v + ': '), g.d, h('span',{class:'muted'}, ' Jacket: ' + g.j)))))));

    // 3. research
    const research = h('div',{class:'card'}, h('h2',null,'5. What copies sold for'), hint('Tap a search, find the same edition, and type the price. Sold prices (eBay sold, auctions) count more than asking prices (AbeBooks, viaLibri, Biblio).'));
    const links = h('div',{class:'row small', id:'bi-links'});
    research.append(links);
    if (aiOn() && !locked) research.append(h('div',{class:'row'}, h('button',{class:'btn ghost sm', type:'button', onclick:e => aiComps(b, e.target)}, '✨ Find comparable sales'),
      h('button',{class:'btn ghost sm', type:'button', onclick:() => readPage(b)}, '✨ Read prices from a page I opened')));
    b.comps = (b.comps || []).slice(0, 3); while (b.comps.length < 3) b.comps.push({source:'', type:'Asking', price:'', link:''});
    b.comps.forEach((c, i) => {
      const src = h('select',{'aria-label':'Comp ' + (i + 1) + ' source', disabled:locked || null}, h('option',{value:''}, 'Source'), SOURCES.map(s => h('option',{value:s, selected:c.source === s}, s)));
      const typ = h('select',{'aria-label':'Comp ' + (i + 1) + ' sold or asking', disabled:locked || null}, ['Sold', 'Asking'].map(s => h('option',{value:s, selected:c.type === s}, s)));
      const pr = h('input',{type:'text', inputmode:'decimal', value:c.price, placeholder:'$', 'aria-label':'Comp ' + (i + 1) + ' price', style:'max-width:7em', disabled:locked || null});
      const ln = h('input',{type:'url', value:c.link || '', placeholder:'Link to the listing', 'aria-label':'Comp ' + (i + 1) + ' link', disabled:locked || null});
      const upd = () => { c.source = src.value; c.type = typ.value; c.price = num('price', pr.value); c.link = ln.value.trim(); if (c.price !== '' && !b.researched) b.researched = true; changed(); };
      [src, typ, pr, ln].forEach(x => x.addEventListener('change', upd));
      research.append(h('div',{class:'row small'}, h('b',null, (i + 1) + '.'), src, typ, pr, ln));
    });
    research.append(h('p',{id:'bi-sugg'}));
    v.append(research);

    // 4. flags and the owner's call
    // The messages change as you type; the buttons and boxes are built once, so a tap never lands on a box being rebuilt.
    v.append(h('div',{class:'card'}, h('h2',null,'6. ' + (own ? 'Your call' : 'Done for now?')), h('div',{id:'bi-flagmsg', 'aria-live':'polite'}), ...flagControls(b)));
    v.append(inpCard(b, inp));
    refresh();

    function refresh(){
      const t = triage(b.type, b.subject, b.signed), tt = t.type, el = v.querySelector('#bi-tri');
      if (el){ el.replaceChildren(); if (tt || t.subject) el.append(h('div',{class:'card ' + (t.signal === 'flag' ? 'warn' : 'soft'), role:'note'}, h('b',null, TRIAGE_WORDS[t.signal] || TRIAGE_WORDS.info, '. '),
        tt ? tt.says : '', t.signal === 'scan' && tt && tt.signal === 'skip' ? ' Signed copies are the exception, so research it.' : '', tt && tt.traps && tt.traps.length ? h('p',{class:'small muted'}, 'Watch for: ' + tt.traps.join('; ')) : null));
        else if (+b.year && +b.year < 1970) el.append(h('p',{class:'small muted'}, 'Before ISBNs (pre-1970): worth a closer look at the title and copyright pages.')); }
      const L = v.querySelector('#bi-links'); if (L){ const sl = searchLinks(b); L.replaceChildren(...(sl.length ? sl.map(([t, u]) => h('a',{class:'btn ghost sm', href:u, target:'_blank', rel:'noopener'}, t)) : [h('span',{class:'muted'}, 'Type the title to get search buttons.')])); }
      const sg = v.querySelector('#bi-sugg'), s = suggest(b, set); if (sg) sg.replaceChildren(h('b',null, 'Suggested price: ' + (s.price ? money(s.price) : '–')), h('span',{class:'small muted'}, ' ' + s.why));
      const F = v.querySelector('#bi-flagmsg'); if (F){ const auto = autoFlags(b), nl = numberLineCheck(b);
        F.replaceChildren(nl ? h('p',{class:'small'}, '⚠️ ' + nl) : '', auto.length && !b.cleared ? h('p',{class:'small'}, '🚩 The app flags this for the owner: ' + auto.join('; ') + '.') : '',
          b.status === 'flagged' ? h('p',{class:'small'}, h('b',null,'Flagged: '), b.flagReason || '') : ''); }
      const fin = v.querySelector('#bi-fin'); if (fin) fin.placeholder = s.price ? String(s.price) : '$';
    }
    function flagControls(b){
      const out = [];
      if (!own){
        const why = h('input',{type:'text', placeholder:'What made you stop? e.g. "signature looks printed"', 'aria-label':'Why flag it'});
        if (!locked) out.push(h('div',{class:'row'}, why, h('button',{class:'btn', type:'button', onclick:() => { b.status = 'flagged'; b.flagReason = [b.flagReason, why.value.trim() || 'Flagged by ' + A.me()].filter(Boolean).join(' · ').slice(0, 500); b.flagBy = A.me(); stamp(b); A.save(); toast('Sent to the owner'); open = null; A.route(); }}, '🚩 Flag for the owner')),
          h('button',{class:'btn ghost', type:'button', onclick:() => { save(b); open = null; toast('Saved. The owner sees it with the others.'); A.route(); }}, 'Save and next book'));
        out.push(h('p',{class:'small muted'}, 'The owner sets the final price and sends it to Shopify.'));
        return out;
      }
      const s = suggest(b, set), fin = h('input',{type:'text', id:'bi-fin', inputmode:'decimal', value:b.finalPrice || '', placeholder:s.price ? String(s.price) : '$', 'aria-label':'Final price', style:'max-width:8em;font-size:1.2rem;font-weight:700'});
      fin.addEventListener('change', () => { b.finalPrice = num('price', fin.value); changed(); });
      const cost = h('input',{type:'text', inputmode:'decimal', value:b.cost === '' || b.cost == null ? '' : b.cost, placeholder:'optional', 'aria-label':'What we paid', style:'max-width:7em'});
      cost.addEventListener('change', () => { b.cost = num('cost', cost.value); changed(); });
      const qty = h('input',{type:'number', min:'1', step:'1', value:b.qty || 1, 'aria-label':'Copies', style:'max-width:5em'}); qty.addEventListener('change', () => { b.qty = Math.max(1, Math.round(+qty.value || 1)); changed(); });
      const notes = h('textarea',{rows:2, 'aria-label':'Your notes'}, b.ownerNotes || ''); notes.addEventListener('change', () => { b.ownerNotes = notes.value.trim(); A.save(); });
      out.push(h('div',{class:'grid small'}, h('label',{class:'f'}, 'Final price $ ', fin), h('label',{class:'f'}, 'We paid $ ', cost), h('label',{class:'f'}, 'Copies ', qty), h('label',{class:'f'}, 'Your notes ', notes)));
      const priceNow = () => +b.finalPrice || +suggest(b, set).price || 0, sent = b.shopifyId || b.status === 'file';
      if (b.shopifyId) out.push(h('p',null, '✓ In Shopify as a draft. ', b.adminUrl ? h('a',{href:b.adminUrl, target:'_blank', rel:'noopener'}, 'Open it in Shopify') : null, ' Set it to Active there when you\'re ready to sell it.'));
      else if (b.status === 'file') out.push(h('p',{class:'small'}, 'In a Shopify import file (' + (b.fileAt || '') + '). Import that file; don\'t also press Send, or Shopify gets it twice.'));
      const row = h('div',{class:'row'});
      if (!sent){
        if (b.status === 'flagged') row.append(h('button',{class:'btn ghost', type:'button', onclick:() => { b.status = 'draft'; b.flagReason = ''; b.cleared = true; b.clearedBy = A.me(); stamp(b); A.save(); toast('Flag cleared'); A.route(); }}, 'Clear the flag'));
        if (b.status !== 'approved') row.append(h('button',{class:'btn ghost', type:'button', onclick:() => { const price = priceNow(); if (!(price > 0)) return toast('Set a final price first.', {mood:'thinking'}); b.finalPrice = price; b.status = 'approved'; b.okBy = A.me(); A.save(); toast('Approved'); A.route(); }}, 'Approve'));
        row.append(live() ? h('button',{class:'btn', type:'button', onclick:e => sendShopify(b, priceNow(), e.target)}, 'Approve and send to Shopify (draft)') :
          h('button',{class:'btn', type:'button', onclick:() => { const price = priceNow(); if (!(price > 0)) return toast('Set a final price first.'); b.finalPrice = price; b.status = 'file'; b.fileAt = A.isoDay(new Date()); download('book-' + b.code + '-for-shopify.csv', 'text/csv', toCsv(shopifyCsv([b], A.site().name))); A.save(); A.route(); }}, 'Download a Shopify import file'));
        row.append(h('button',{class:'btn quiet', type:'button', onclick:() => { b.status = 'kept'; A.save(); toast('Marked not for sale'); A.route(); }}, 'Not for sale'));
      }
      out.push(row, hint(live() ? 'It goes to Shopify as a draft with the photos, the BK number as its SKU, the type as its product type and tags for type, subject, era and rarity. Nothing is for sale until you make it Active in Shopify.' :
        'Shopify isn\'t connected here, so you get an import file instead (Products > Import in Shopify). Photos stay in the app: add them in Shopify by hand.'));
      if ((b.corr || []).length) out.push(h('details',{class:'small'}, h('summary',null,'What the AI got wrong on this book (' + b.corr.length + ')'), h('ul',null, b.corr.map(c => h('li',null, c.field + ': AI said "' + c.ai + '", changed to "' + c.now + '" by ' + c.by)))));
      return out;
    }
  }
  function inpCard(b, inp){ return h('details',{class:'card soft'}, h('summary',null,'Notes'), inp('notes', 'Anything else worth knowing', {area:true}), b.fromUsed ? h('p',{class:'small muted'}, 'Came from Price used books.') : null); }
  function save(b){ if (!b) return; stamp(b); A.save(); }

  async function sendShopify(b, price, btn){
    if (!(price > 0)) return toast('Set a final price first.', {mood:'thinking'});
    if (b.status === 'file') return toast('This book is already in a Shopify import file. Use one way, not both.');
    const local = (b.photos || []).filter(p => p.local && !p.path).length;
    if (local) return toast(local + ' photo' + (local > 1 ? 's are' : ' is') + ' only on a phone. Upload ' + (local > 1 ? 'them' : 'it') + ' first (Photos).', {mood:'thinking'});
    b.finalPrice = price; stamp(b); A.save();
    btn.disabled = true; btn.textContent = 'Sending…';
    const {data, error} = await A.sb.functions.invoke('shopify-sync', {body:{action:'intake-draft', book:shopifyInput(b, price, A.site().name)}});
    let msg = data && data.error; if (error && !msg){ try { msg = (await error.context.json()).error; } catch(_){ msg = error.message; } }
    if (msg && !(data && data.product_id)){ btn.disabled = false; btn.textContent = 'Try again';
      if (A.netFail(error)) return toast('No connection, so this book is not in Shopify yet. It is saved here with your price. Send it again when you\'re back online; it is never added twice.', {mood:'thinking'});
      if (msg === 'not-connected') return A.fixToast({msg:'Shopify is not connected yet.', fix:'#/shopify', fixText:'Connect Shopify'});
      return A.fnToast('shopify-sync', error, {error:msg}); }
    b.shopifyId = data.product_id; b.adminUrl = data.admin_url || ''; b.status = 'shopify'; b.sentAt = new Date().toISOString(); b.okBy = A.me(); A.save();
    toast(data.already ? 'Already in Shopify: linked it.' : 'In Shopify as a draft' + (data.photos ? ' with ' + data.photos + ' photo' + (data.photos > 1 ? 's' : '') : '') + '.', {mood:'celebrating'});
    A.route();
  }

  // ---------- optional AI (book-ai function) ----------
  const aiOn = () => !!M().set.ai && live() && (!A.ai || A.ai.ready()); // the store's AI switch, the monthly limit and no connection all mean: by hand
  const aiOffNote = () => M().set.ai && live() && A.ai && !A.ai.ready() ? h('p',{class:'small muted'}, A.ai.offLine('Reading the photos and finding prices') + ' Type what the title page and copyright page say in step 3.') : null;
  const aiErr = (error, data) => A.fnToast ? A.fnToast('book-ai', error, data) : toast((data && data.error) || (error && error.message) || 'The AI could not answer.');
  async function call(body){ const {data, error} = await A.sb.functions.invoke('book-ai', {body}); if (error || !data || data.error){ let d = data; if (error && !d){ try { d = await error.context.json(); } catch(_){} } aiErr(error, d); return null; } return data; }
  const typed = b => ({title:b.title, author:b.author, publisher:b.publisher, year:b.year, edition:b.edition, numberLine:b.numberLine, binding:b.binding, jacket:b.jacket, signed:b.signed, place:b.place,
    firstEd:b.firstEd, jacketPrice:b.jacketPrice, sigNotes:b.sigNotes, condition:b.condition, jacketCondition:b.jacketCondition, condNotes:b.condNotes});
  async function aiIdentify(b, btn){
    const ph = (b.photos || []).filter(p => p.path); if (!ph.length) return toast('Take the title page and copyright page photos first (uploaded).', {mood:'thinking'});
    btn.disabled = true; btn.textContent = 'Reading the photos…';
    const r = await call({mode:'identify', photos:ph.map(p => ({slot:p.slot, path:p.path})), typed:typed(b)});
    btn.disabled = false; btn.textContent = '✨ Identify from the photos'; if (!r) return;
    const review = new Set(r.review || []);
    // Empty boxes get the AI's answer; a box someone typed in changes only on a high-confidence answer. A signature is never upgraded.
    Object.entries(r.suggest || {}).forEach(([k, val]) => { if (k === 'signed' && b.signed) return; if (b[k] === '' || b[k] == null || !review.has(k)) b[k] = val; });
    b.aiGuess = r.guess; b.aiReview = r.review || []; b.aiNote = [b.aiNote, r.note].filter(Boolean).join('\n').slice(-4000);
    stamp(b); A.save(); toast((r.review || []).length ? 'Filled in. Check the fields marked "check".' : 'Filled in from the photos.', {mood:'happy'}); A.route();
  }
  async function aiComps(b, btn){
    if (!b.title) return toast('Type or identify the title first.');
    btn.disabled = true; btn.textContent = 'Searching (up to a minute)…';
    const r = await call({mode:'comps', book:typed(b)}); btn.disabled = false; btn.textContent = '✨ Find comparable sales'; if (!r) return;
    takeComps(b, r);
  }
  function readPage(b){
    const box = h('div',{class:'card'}), url = h('input',{type:'url', placeholder:'The page address (optional)', 'aria-label':'Page address'}), txt = h('textarea',{rows:5, placeholder:'Paste the page text here, or add a screenshot', 'aria-label':'Page text'});
    let shot = null; const sb = h('button',{class:'btn ghost sm', type:'button', onclick:async () => { const d = A.scanner && await A.scanner.photo({max:1600, quality:0.8}); if (d){ shot = d; sb.textContent = '✓ Screenshot added'; } }}, '📷 Add a screenshot');
    const go = h('button',{class:'btn sm', type:'button', onclick:async () => { go.disabled = true; go.textContent = 'Reading…';
      const r = await call({mode:'read', book:typed(b), text:txt.value.slice(0, 60000), image:shot, url:url.value.trim()}); go.disabled = false; go.textContent = 'Read the prices'; if (r){ box.remove(); takeComps(b, r); } }}, 'Read the prices');
    box.append(h('h3',null,'Read prices from a page you opened'), hint('Open a search above, then copy the page (or take a screenshot) and paste it here. The AI only reads what you bring; it never searches those sites itself.'), url, txt, h('div',{class:'row'}, sb, go));
    const at = document.getElementById('bi-links'); if (at) at.after(box);
  }
  function takeComps(b, r){
    const best = (r.best || []).slice(0, 3); if (!best.length){ toast('No close matches came back. Try the search buttons.', {mood:'thinking'}); return; }
    b.comps = best.map(c => ({source:c.source, type:c.type, price:c.price, link:c.url, date:c.date, note:c.description}));
    while (b.comps.length < 3) b.comps.push({source:'', type:'Asking', price:'', link:''});
    b.researched = true; b.aiNote = [b.aiNote, r.note].filter(Boolean).join('\n').slice(-4000); b.aiComps = (r.comps || []).slice(0, 8);
    stamp(b); A.save(); toast(best.length + ' comp' + (best.length > 1 ? 's' : '') + ' filled in, closest first. Check each link.', {mood:'happy'}); A.route();
  }
  function aiPanel(b){
    const g = guessOf(b); if (!g) return null;
    const rows = Object.entries(g.fields || {}).filter(([, f]) => f && f.value && f.why);
    const why = h('div',{class:'small'});
    const box = h('details',{class:'small'}, h('summary',null, 'Why the AI thinks so' + ((b.aiReview || []).length ? ' · check: ' + b.aiReview.join(', ') : '')),
      g.summary ? h('p',null, g.summary) : null,
      h('ul',null, rows.map(([k, f]) => h('li',null, h('b',null, k + ': ' + f.value), ' (' + f.confidence + ') ' + f.why + ' ', (f.ids || []).map(i => h('button',{class:'linkbtn small', type:'button', onclick:() => explain([i], why)}, i))))),
      (g.needsHuman || []).length ? h('p',null, '🚩 Needs a person: ' + g.needsHuman.map(n => n.reason).join('; ')) : null, why);
    return box;
  }
  async function explain(ids, el){ const r = await call({mode:'explain', ids}); if (!r) return; el.replaceChildren(...(r.entries || []).map(x => h('p',null, h('b',null, x.id + ' '), '(' + x.kind + ', ' + x.where + ') ' + x.text, (x.sources || []).length ? h('span',{class:'muted'}, ' Sources: ' + x.sources.join('; ')) : null))); }

  // ---------- owner settings ----------
  function settingsCard(m){
    const set = m.set, box = h('details',{class:'card soft'}, h('summary',null,'Settings (owner)'));
    const disc = h('input',{type:'number', min:'0', max:'90', step:'1', value:Math.round(set.discount * 100), 'aria-label':'Asking-price cut', style:'max-width:5em'});
    disc.addEventListener('change', () => { set.discount = Math.max(0, Math.min(90, +disc.value || 0)) / 100; A.save(); });
    const start = h('input',{type:'number', min:'1', step:'1', value:set.start, 'aria-label':'First BK number', style:'max-width:6em'}); start.addEventListener('change', () => { set.start = Math.max(1, Math.round(+start.value || 1)); A.save(); });
    const ai = h('input',{type:'checkbox', checked:!!set.ai}); ai.addEventListener('change', () => { set.ai = ai.checked; A.save(); A.route(); });
    box.append(h('div',{class:'grid small'}, h('label',null,'Cut asking prices by ', disc, ' % before averaging'), h('label',null,'Next new book starts at BK-', start)),
      hint('Coming from the Google Sheet? Set the first BK number above your last one, so numbers never repeat.'),
      h('label',{class:'small', style:'display:block;margin-top:8px'}, ai, ' Turn on AI research (identify from photos, find comps, read a page)'),
      hint('Off by default: everything works by hand. AI uses the store\'s Anthropic key (Supabase secret ANTHROPIC_API_KEY) and the daily AI limit per person. Photo identification costs roughly 30 to 40 cents for the first book and much less for the next few.'));
    if (set.ai){
      const file = h('input',{type:'file', accept:'application/json,.json', 'aria-label':'Knowledge file'});
      file.addEventListener('change', async () => { const f = file.files[0]; if (!f || !live()) return;
        const r = await A.sb.storage.from(BUCKET).upload('reference/book-reference.json', f, {contentType:'application/json', upsert:true});
        toast(r.error ? r.error.message : 'Knowledge file loaded. The AI uses it from now on.', {mood:r.error ? 'worried' : 'celebrating'}); });
      box.append(h('label',{class:'small', style:'display:block'}, 'Load the knowledge file (book-reference.json) ', file),
        hint('This is your own research database, packed by tools/build-book-intake.py. It stays in your private storage, not in the app\'s public code. Load it again whenever the research changes.'));
    }
    const done = m.books.filter(b => b.status === 'approved' && !b.shopifyId);
    if (done.length) box.append(h('button',{class:'btn quiet sm', type:'button', onclick:() => { download('approved-books-for-shopify.csv', 'text/csv', toCsv(shopifyCsv(done, A.site().name))); done.forEach(b => { b.status = 'file'; b.fileAt = A.isoDay(new Date()); }); A.save(); A.route(); }},
      'Download all ' + done.length + ' approved books as one Shopify file'));
    return box;
  }

  A.register({id:'bookintake', name:'Old and rare books', what:'Book Intake: photograph old, signed and rare books, sort them by type with the store\'s knowledge database, check sold prices, flag the hard ones for the owner, and send approved books to Shopify as drafts.', tiers:['staff','lead','manager','owner'],
    views:{intake:{t:'Old and rare books', ic:'📜', render:view, area:'stock', group:'Shelves'}}});
  if (A.addScreenTips) A.addScreenTips({intake:'Type first, then photos, then what it says. Tap the searches and type up to three prices. Not sure? Flag it for the owner.'});
  if (window.SSAreas && SSAreas.needs) SSAreas.needs.push(() => { if (!isOwner()) return []; const n = M().books.filter(b => b.status === 'flagged').length, a = M().books.filter(b => b.status === 'approved' && !b.shopifyId).length;
    return [n ? {t:n + ' old or rare book' + (n === 1 ? '' : 's') + ' waiting for your call', href:'#/intake', area:'stock'} : null, a ? {t:a + ' approved book' + (a === 1 ? '' : 's') + ' not in Shopify yet', href:'#/intake', area:'stock'} : null].filter(Boolean); });
})();
