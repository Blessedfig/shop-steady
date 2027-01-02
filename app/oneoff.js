// "Add a one-off item": an antique, a used lamp, a single gift, anything that used to go on a handwritten sheet.
// Christian, Dec 17 2026: "we need a simple way to in the moment with antiques and other products that usually would be a
// written system, have the option to print one out easier than that stupid convoluted Shopify add product menu."
// Shopify's Add product page asks for 30-odd fields. A one-off needs five: a photo, a few words, a price, how many, and
// (optional) a kind. So this screen is:
//   1. Snap a photo (optional), type what it is, the price, how many. Tap a kind (Antique, Vintage, Gift...); the last kind
//      stays picked, so a box of antiques is one tap each.
//   2. "Add and print tag": the tag prints right away (store, kind, what it is, price, barcode), and for a manager or the
//      owner the item goes into Shopify at the same time (Point of Sale, copies counted, photo attached). Staff items wait
//      in today's batch until a manager presses Send.
//   3. Today's batch: reprint a tag, print every tag not printed yet, print a paper batch list (for the binder or the
//      books), or download a Shopify import file when Shopify isn't connected.
//   4. No tablet handy? Print a blank intake sheet, write items down, and type them in later.
// Tags reuse the used-book stickers (usedin.js: Code 128 drawn here, Avery 5160/6460/5167 sheets, 2¼" × 1¼" thermal).
// Tag code: Q + date (YYMMDD) + 4 random digits ("Q2612170423"), also the Shopify SKU and barcode, so scanning the tag at the
// register rings the item up. It is made on the device, so a tag can print before Shopify hears about it; Shopify
// refuses a code it already has and the app makes a new one.
// Data: S().oneoff[site] = {set, lines}. Photos stay on the device (A.photos, IndexedDB) until sent.
// Shopify: Edge Function shopify-sync action oneoff-add (manager or owner).
// Fill in from the photo (Christian, Dec 19 2026: Shopify's add-product screen asks for weight and everything else, and
// "most of the time, that can be inferred from a picture and populated"): after the photo, the app asks the photo reader
// (Edge Function doc-import, mode "newitem") for a name, kind, details and a weight guess, and fills only the boxes the
// person left empty. The person checks it and types the price; the app links to sold listings to compare. The weight
// goes to Shopify so shipping rates work later.
(function(){
  'use strict';

  const DEF_SET = {cats:['Antique', 'Vintage', 'Collectible', 'Used', 'Gift', 'Decor', 'Other'], layout:'thermal', online:false, lastCat:''};
  const MAX_QTY = 999, MAX_PRICE = 100000;

  // ---------- codes ----------
  const pad = (n, w) => String(n).padStart(w, '0');
  // Q + YYMMDD + 4 digits. rand is 0..9999 (Math.random by default); the date is the device's.
  function makeCode(when, rand){
    const d = when instanceof Date ? when : new Date(), r = rand == null ? Math.floor(Math.random() * 10000) : rand;
    return 'Q' + pad(d.getFullYear() % 100, 2) + pad(d.getMonth() + 1, 2) + pad(d.getDate(), 2) + pad(Math.abs(Math.round(r)) % 10000, 4);
  }
  const isCode = c => /^Q\d{10}$/.test(String(c || ''));
  // A new code no line already uses.
  function freshCode(lines, when){ const used = new Set((lines || []).map(l => l.code)); for (let i = 0; i < 50; i++){ const c = makeCode(when); if (!used.has(c)) return c; } return makeCode(when); }

  // ---------- checks ----------
  // Returns '' when the item is fine, or what to fix in plain words.
  function problem(d){
    if (!String(d.title || '').trim()) return 'Type a few words for what it is, so the tag and Shopify can say what it is.';
    if (!(+d.price > 0)) return 'Type a price.';
    if (+d.price >= MAX_PRICE) return 'That price looks too big. Check it.';
    const q = +d.qty; if (!(q >= 1 && q <= MAX_QTY && Math.round(q) === q)) return 'How many should be a whole number, 1 or more.';
    if (d.cost !== '' && d.cost != null && !(+d.cost >= 0)) return 'What we paid should be a number (or leave it empty).';
    if (d.weight !== '' && d.weight != null && !(+d.weight > 0 && +d.weight < 500)) return 'The weight should be pounds, more than 0 (or leave it empty).';
    return '';
  }
  // The line kept in the app (no photo data: that lives in IndexedDB).
  function makeLine(d, code, by){
    return {id:d.id, code, title:String(d.title).trim().slice(0, 120), price:+(+d.price).toFixed(2), qty:Math.round(+d.qty || 1), cat:String(d.cat || '').slice(0, 40),
      cost:d.cost === '' || d.cost == null ? null : +(+d.cost).toFixed(2), weight:d.weight === '' || d.weight == null ? null : +(+d.weight).toFixed(2), details:String(d.details || '').trim().slice(0, 1000), online:!!d.online,
      photo:!!d.photo, thumb:d.thumb || '', status:'waiting', note:'', by:by || '', at:new Date().toISOString(), printed:0};
  }
  // What the photo reader found (doc-import mode "newitem") -> the empty boxes of the draft. Never overwrites what the
  // person typed. Returns the names of the boxes it filled.
  function applyFill(d, r, cats){
    const got = [];
    if (!r || typeof r !== 'object') return got;
    if (!String(d.title || '').trim() && r.title){ d.title = String(r.title).slice(0, 120); got.push('name'); }
    if (!d.cat && r.kind && (cats || []).includes(r.kind)){ d.cat = r.kind; got.push('kind'); }
    if (!String(d.details || '').trim()){
      const bits = [r.details, r.marks ? 'Marked: "' + r.marks + '".' : '', r.condition && r.condition !== 'new' ? 'Condition: ' + r.condition + '.' : ''].filter(Boolean);
      if (bits.length){ d.details = bits.join(' ').slice(0, 1000); got.push('details'); }
    }
    if ((d.weight === '' || d.weight == null) && +r.weight_lb > 0 && +r.weight_lb < 500){ d.weight = String(Math.round(+r.weight_lb * 10) / 10); got.push('weight'); }
    return got;
  }
  // Where to see what the same thing sold for (the person sets the price; the reader never guesses one).
  const soldLinks = title => { const q = encodeURIComponent(String(title || '').replace(/\b(about|style)\b/gi, ' ').replace(/\s+/g, ' ').trim());
    return q ? [{t:'eBay sold listings', href:'https://www.ebay.com/sch/i.html?_nkw=' + q + '&LH_Sold=1&LH_Complete=1'}, {t:'Etsy', href:'https://www.etsy.com/search?q=' + q}] : []; };
  const margin = l => l.cost != null && l.price > 0 ? Math.round((l.price - l.cost) / l.price * 100) : null;

  // ---------- printing ----------
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', '\'':'&#39;'}[c]));
  // One tag per copy, in the shape the used-book sticker sheet takes (cond = the kind, shown top right).
  function tags(lines, store){
    const out = [];
    (lines || []).forEach(l => { const n = Math.max(1, Math.min(200, Math.round(+l.qty || 1))); for (let i = 0; i < n; i++) out.push({code:l.code, price:+l.price || 0, title:l.title || 'Item', cond:l.cat || '', store:store || ''}); });
    return out;
  }
  // A paper record of a batch: photo, what, kind, how many, price, paid, code with its barcode, who and when.
  // A number for the printed page: whatever a synced record holds, only a plain number (or 0) can come out.
  const num = x => { const n = Number(x); return isFinite(n) ? n : 0; };
  function batchSheet(lines, store, bars, when){
    lines = (lines || []).map(l => Object.assign({}, l, {qty:num(l.qty), price:num(l.price), cost:l.cost == null ? null : num(l.cost), details:String(l.details || '')}));
    const day = (when || new Date()).toLocaleDateString('en-US', {year:'numeric', month:'short', day:'numeric'});
    const total = (lines || []).reduce((a, l) => a + l.price * l.qty, 0), paid = (lines || []).reduce((a, l) => a + (l.cost || 0) * l.qty, 0);
    const css = '@page{size:letter;margin:0.5in}.oo-list{font:10pt/1.3 Arial,Helvetica,sans-serif;color:#000;background:#fff}.oo-list h1{font:700 14pt Arial,Helvetica,sans-serif;margin:0 0 4pt}' +
      '.oo-list table{width:100%;border-collapse:collapse}.oo-list th,.oo-list td{border-bottom:1px solid #999;padding:4pt;text-align:left;vertical-align:middle}' +
      '.oo-list th{font-size:8pt;text-transform:uppercase}.oo-list img{width:0.6in;height:0.6in;object-fit:cover}.oo-list .ub-bars{width:1.4in;height:0.3in;display:block}.oo-list .r{text-align:right}' +
      '.oo-list tr{break-inside:avoid}.oo-list .foot{margin-top:8pt;font-size:9pt}';
    const rows = (lines || []).map((l, i) => '<tr><td>' + (i + 1) + '</td><td>' + (l.thumb ? '<img src="' + esc(l.thumb) + '" alt="">' : '') + '</td><td><b>' + esc(l.title) + '</b>' +
      (l.details ? '<br><span style="font-size:8pt">' + esc(l.details.slice(0, 140)) + '</span>' : '') + '</td><td>' + esc(l.cat) + '</td><td class="r">' + l.qty + '</td><td class="r">$' + l.price.toFixed(2) + '</td><td class="r">' +
      (l.cost != null ? '$' + l.cost.toFixed(2) : '') + '</td><td>' + (bars ? bars(l.code) : '') + esc(l.code) + '</td><td>' + esc(l.status === 'sent' ? 'In Shopify' : 'Not yet') + '</td></tr>').join('');
    const html = '<div class="oo-list"><h1>' + esc(store || 'Store') + ': one-off items, ' + esc(day) + '</h1><table><thead><tr><th>#</th><th>Photo</th><th>What it is</th><th>Kind</th><th class="r">Qty</th>' +
      '<th class="r">Price</th><th class="r">We paid</th><th>Tag</th><th>Shopify</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="foot">' + (lines || []).length + ' items · $' + total.toFixed(2) + ' at full price' + (paid ? ' · $' + paid.toFixed(2) + ' paid' : '') + ' · Checked by ________________</p></div>';
    return {css, html};
  }
  // A blank sheet to fill in by hand when the tablet isn't there; typed in later.
  function blankSheet(store, cats, rows){
    rows = rows || 18;
    const css = '@page{size:letter;margin:0.5in}.oo-blank{font:10pt/1.3 Arial,Helvetica,sans-serif;color:#000;background:#fff}.oo-blank h1{font:700 14pt Arial,Helvetica,sans-serif;margin:0}' +
      '.oo-blank p{margin:2pt 0 6pt;font-size:9pt}.oo-blank table{width:100%;border-collapse:collapse}.oo-blank th,.oo-blank td{border:1px solid #444;padding:0 4pt;height:0.42in;text-align:left}' +
      '.oo-blank th{height:auto;padding:3pt 4pt;font-size:8pt;text-transform:uppercase;background:#eee}';
    const blank = '<td></td>'.repeat(6);
    const html = '<div class="oo-blank"><h1>' + esc(store || 'Store') + ': items to add</h1><p>Date ____________ · Written by ____________ · Kinds: ' + esc((cats || DEF_SET.cats).join(', ')) +
      '. Type these into Downtown Stube (Stock › Add a one-off item), then tick the last box.</p><table><thead><tr><th style="width:4%">#</th><th style="width:36%">What it is</th>' +
      '<th style="width:13%">Kind</th><th style="width:7%">Qty</th><th style="width:11%">Price</th><th style="width:11%">We paid</th><th style="width:13%">From / notes</th><th style="width:5%">✓</th></tr></thead><tbody>' +
      Array.from({length:rows}, (_, i) => '<tr><td>' + (i + 1) + '</td>' + blank + '<td></td></tr>').join('') + '</tbody></table></div>';
    return {css, html};
  }

  // ---------- a file Shopify can import (when Shopify isn't connected) ----------
  const handle = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);
  function shopifyCsv(lines){
    const cols = ['Handle','Title','Body (HTML)','Vendor','Type','Tags','Published','Option1 Name','Option1 Value','Variant SKU','Variant Inventory Tracker','Variant Inventory Qty',
      'Variant Inventory Policy','Variant Fulfillment Service','Variant Price','Variant Requires Shipping','Variant Taxable','Variant Barcode','Cost per item','Status','Variant Grams','Variant Weight Unit'];
    const rows = [cols];
    (lines || []).filter(l => l.status !== 'sent').forEach(l => rows.push([handle(l.title) + '-' + l.code.toLowerCase(), l.title, l.details ? '<p>' + esc(l.details) + '</p>' : '', 'One-off items', l.cat || 'Other',
      ['one-off'].concat(l.cat ? ['kind:' + l.cat.toLowerCase()] : []).join(', '), l.online ? 'TRUE' : 'FALSE', 'Title', 'Default Title', l.code, 'shopify', l.qty, 'deny', 'manual',
      l.price.toFixed(2), 'TRUE', 'TRUE', l.code, l.cost != null ? l.cost.toFixed(2) : '', 'active',
      l.weight ? Math.round(l.weight * 453.592) : '', l.weight ? 'lb' : '']));
    return rows;
  }

  const api = {DEF_SET, makeCode, isCode, freshCode, problem, makeLine, applyFill, soldLinks, margin, tags, batchSheet, blankSheet, shopifyCsv};
  if (typeof module !== 'undefined' && module.exports){ module.exports = api; return; }
  window.SSOneOff = api;

  // =====================================================================================================================
  // The screen
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, money, download, toCsv, uid} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const newMode = () => !A.helpLevel || A.helpLevel() !== 'expert';
  const hint = t => newMode() ? h('p',{class:'small muted'}, t) : '';
  const live = () => !A.demo && !!A.sb;
  const U = () => window.SSUsed; // stickers + barcodes (usedin.js)
  // k09 (Jan 1 2027): a game shop's kinds were Antique and Vintage. Its own list until the owner changes it.
  const KIND_CATS = {games:['New game', 'Used game', 'Cards', 'Miniatures', 'Accessory', 'Collectible', 'Other'], food:['Gift', 'Mug', 'Local maker', 'Bagged coffee', 'Other'], retail:null, services:['Product', 'Gift', 'Other']};
  const catsNow = () => { const w = A.words ? A.words() : {isBook:true}; return (!w.isBook && (KIND_CATS[A.site().type] || KIND_CATS[w.kind])) || DEF_SET.cats; };
  function M(){ const s = S(); s.oneoff = s.oneoff || {}; const m = s.oneoff[s.site] = s.oneoff[s.site] || {}; m.set = Object.assign({}, DEF_SET, m.set || {}); if (Array.isArray(m.set.cats) && m.set.cats.join() === DEF_SET.cats.join()) m.set.cats = catsNow().slice(); if (!Array.isArray(m.set.cats) || !m.set.cats.length) m.set.cats = DEF_SET.cats.slice(); m.lines = m.lines || []; return m; }
  const photoKey = id => 'oneoff:' + id;
  const store = () => A.site().name;
  let draft = null;
  document.addEventListener('ss-lock', () => { draft = null; }); // w29 (security): the next person starts empty
  const blankDraft = () => ({id:uid(), title:'', price:'', qty:1, cat:M().set.lastCat || '', cost:'', weight:'', details:'', online:!!M().set.online, photo:'', thumb:'', fill:null});

  // a small square thumbnail (for the list and the paper batch sheet), from the photo
  function thumbOf(dataUrl){
    return new Promise(ok => { const im = new Image(); im.onload = () => { try { const s = Math.min(im.width, im.height), c = document.createElement('canvas'); c.width = c.height = 96;
      c.getContext('2d').drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 96, 96); ok(c.toDataURL('image/jpeg', 0.6)); } catch(e){ ok(''); } }; im.onerror = () => ok(''); im.src = dataUrl; });
  }

  // print some HTML on its own (the app hides behind it while the print dialog is open)
  function printHtml(css, html, after){
    document.querySelectorAll('.oo-print').forEach(x => x.remove());
    const holder = document.createElement('div'); holder.className = 'oo-print';
    holder.innerHTML = '<style>' + css + '@media screen{.oo-print{display:none}}@media print{body>*:not(.oo-print){display:none!important}.oo-print{display:block}}</style>' + html;
    document.body.append(holder);
    let fired = false; const done = () => { if (fired) return; fired = true; window.removeEventListener('afterprint', done); if (after) after(); setTimeout(() => holder.remove(), 50); };
    window.addEventListener('afterprint', done);
    try { window.print(); } catch(e){ done(); }
    setTimeout(done, 60000); // some tablets never say the dialog closed
  }
  function printTags(lines, skip){
    if (!U()){ toast('The tag printer part of the app did not load. Reload the page.', {mood:'worried'}); return false; }
    if (!lines.length){ toast('Nothing to print.'); return false; }
    const sheet = U().sheetHtml(tags(lines, store()), M().set.layout, skip || 0);
    printHtml(sheet.css, sheet.html);
    lines.forEach(l => { l.printed = (l.printed || 0) + 1; }); A.save();
    return true;
  }

  // ---------- Shopify ----------
  async function send(lines, btn){
    lines = lines.filter(l => l.status !== 'sent'); if (!lines.length) return;
    if (btn){ btn.disabled = true; btn.textContent = 'Sending…'; }
    let sent = 0, bad = [], loc = '';
    for (let i = 0; i < lines.length; i += 5){ // a few at a time: photos make the calls big
      const part = lines.slice(i, i + 5);
      const body = [];
      for (const l of part){ let photo = ''; if (l.photo && A.photos){ try { photo = await A.photos.get(photoKey(l.id)) || ''; } catch(e){} }
        body.push({code:l.code, title:l.title, price:l.price, qty:l.qty, cost:l.cost, cat:l.cat, details:l.details, online:l.online, weight_lb:l.weight, photo}); }
      const {data, error} = await A.sb.functions.invoke('shopify-sync', {body:{action:'oneoff-add', lines:body}});
      let msg = data && data.error;
      if (error && !msg){ try { msg = (await error.context.json()).error; } catch(_){ msg = error.message; } }
      if (msg){ if (btn){ btn.disabled = false; btn.textContent = 'Try again'; }
        // fixp12 (p27): "This part of the app isn't switched on" said no why or how: say both (the items stay here)
        const off = /not-configured|no-key|not.?deployed|not found/i.test(msg) || (error && (error.context && error.context.status === 404 || /FunctionsFetchError|Failed to send a request/i.test(error.name + ' ' + error.message)));
        if (msg === 'not-connected' || off) A.fixToast({msg:(off ? 'Sending items to Shopify isn\'t switched on for this store yet' : 'Shopify is not connected yet') + '. Your items are saved here and their tags work. To turn it on: connect Shopify (Settings › Shopify). Until then, use "Download a Shopify import file" and Shopify › Products › Import.', fix:'#/shopify', fixText:'Connect Shopify'}); else A.fnToast('shopify-sync', error, {error:msg});
        A.save(); A.route(); return; }
      loc = data.location || loc;
      (data.lines || []).forEach(r => { const l = part.find(x => x.code === r.code); if (!l) return;
        if (r.ok){ l.status = 'sent'; l.sentAt = new Date().toISOString(); l.note = r.note || ''; l.adminUrl = r.admin_url || ''; sent++; if (A.photos && l.photo) A.photos.put(photoKey(l.id), '').catch(() => {}); }
        else if (r.taken){ const old = l.code; l.code = freshCode(M().lines); l.printed = 0; l.note = 'Code ' + old + ' was already used in Shopify: new code ' + l.code + '. Reprint this tag.'; bad.push(l); }
        else { l.status = 'failed'; l.note = r.note || 'Shopify said no.'; bad.push(l); } });
    }
    A.save();
    toast(bad.length ? sent + ' in Shopify; ' + bad.length + ' not yet: ' + bad[0].note : (sent === 1 ? 'In Shopify' : 'All ' + sent + ' in Shopify') + (loc ? ' at ' + loc : '') + '.', {mood:bad.length ? 'worried' : 'celebrating'});
    A.route();
  }

  // ---------- fill in from the photo ----------
  const DEMO_FILL = {title:'Brass oil lamp, 1920s style', kind:'Antique', details:'Brass table oil lamp with a clear glass chimney and a cloth wick. About 14 inches tall. Light tarnish on the base.',
    marks:'P&A MFG CO', barcode:'', condition:'good', size_in:14, weight_lb:2.4, weight_why:'brass base with a glass chimney, about 14 in tall',
    check:['see if the wick turns up and down', 'look for cracks in the chimney'], sure:'medium', note:''};
  let filling = false;
  async function fillFromPhoto(){
    const d = draft; if (!d || !d.photo || filling) return;
    filling = true; d.fill = {busy:true}; redrawForm();
    try {
      let r;
      if (A.demo){ await new Promise(ok => setTimeout(ok, 400)); r = JSON.parse(JSON.stringify(DEMO_FILL)); }
      else {
        if (!A.sb) throw new Error('Filling in from a photo needs you signed in. Type it in for now.');
        // the owner's AI help switch (Settings) and daily cap: when off, say so and type it in
        if (A.ai && !A.ai.ready()) throw new Error(A.ai.offLine('Filling in from a photo'));
        const {data, error} = await A.sb.functions.invoke('doc-import', {body:{mode:'newitem', image:d.photo, cats:M().set.cats}});
        if (error) await A.fnThrow('doc-import', error, null, {busy:'The photo reader is busy. Try again in a minute, or type it in.', limit:'That\'s today\'s photo-reading limit for this login. It resets tomorrow; type this one in.',
          'too-long':'That photo is too big. Take it again a little farther away.', 'not-configured':'The photo reader isn\'t set up yet (the owner adds the AI key in Supabase). Type it in for now.'});
        if (data && data.error) throw new Error(data.hint || data.error);
        r = data;
      }
      if (draft !== d) return; // the person already added it and moved on
      d.fill = {r, got:applyFill(d, r, M().set.cats)};
    } catch(e){ if (draft === d) d.fill = {err:e.message || 'The photo reader could not read it. Type it in.'}; }
    finally { filling = false; }
    redrawForm();
    if (draft === d && d.fill && d.fill.got && !d.price) setTimeout(() => { const p = document.querySelector('#oo-price'); if (p) p.focus(); }, 60);
  }
  function redrawForm(){ const old = document.querySelector('#oo-form'); if (old) old.replaceWith(formCard(M())); }
  function fillCard(d){
    const f = d.fill; if (!f) return '';
    if (f.busy) return h('p',{class:'small', 'aria-live':'polite'}, '✨ Looking at the photo…');
    if (f.err) return h('p',{class:'small', 'aria-live':'polite'}, '⚠️ ' + f.err);
    const r = f.r || {}, links = soldLinks(d.title || r.title);
    return h('div',{class:'card soft small', 'aria-live':'polite'},
      h('b',null, f.got.length ? '✨ Filled in from the photo: ' + f.got.join(', ') + '. Check them.' : '✨ The photo reader found nothing new to fill in.'),
      r.sure === 'low' ? h('p',null,'It wasn\'t sure about this one' + (r.note ? ': ' + r.note : '.')) : '',
      f.got.includes('weight') ? h('p',null,'Weight is a guess (' + (r.weight_why || 'from the photo') + '). Put it on a scale if you can.') : '',
      r.barcode ? h('p',null,'Barcode on it: ' + r.barcode) : '',
      (r.check || []).length ? h('div',null,'Check by hand: ', h('ul',null, ...r.check.map(c => h('li',null,c)))) : '',
      links.length ? h('p',null,'Price: you set it. See what it sold for: ', ...links.flatMap((l, i) => [i ? ' · ' : '', h('a',{href:l.href, target:'_blank', rel:'noopener'}, l.t)])) : '');
  }

  // ---------- add ----------
  async function add(withTag){
    const d = draft, m = M(), why = problem(d);
    if (why){ toast(why, {mood:'thinking'}); return; }
    if (d.cost !== '' && d.cost != null && +d.cost > +d.price && isMgr() && d.lossOk !== d.cost + '|' + d.price){ d.lossOk = d.cost + '|' + d.price; toast('You\'d lose ' + money(d.cost - d.price) + ' on each one. Check the two numbers. Right as they are? Tap Add again.', {mood:'worried'}); return; }
    const l = makeLine(d, freshCode(m.lines), A.me());
    if (d.photo && A.photos){ try { await A.photos.put(photoKey(l.id), d.photo); } catch(e){ l.photo = false; } }
    m.lines.unshift(l); m.set.lastCat = d.cat || ''; A.save();
    draft = blankDraft();
    // print first, while the tap still counts as the person's own (tablets block a print started later)
    if (withTag) printTags([l]);
    if (isMgr() && live() && !noShop()) await send([l]);
    else { toast(withTag ? 'Tag printing. ' + (noShop() ? 'It is on your stock list.' : isMgr() ? 'Shopify isn\'t connected, so it waits in today\'s batch.' : 'A manager sends it to Shopify.') : 'Added to today\'s batch.', {mood:'happy'}); A.route(); }
    setTimeout(() => { const f = document.querySelector('#oo-what'); if (f) f.focus(); }, 80);
  }

  // ---------- view ----------
  // ---------- fixp12 (p27): a new gift line (candles, cards, snacks by the case) ----------
  // Case cost and pieces give the cost a piece; the target margin gives the shelf price, rounded the store's way
  // (m.set.round: '99', '50', '00' or 'cent'). Scents or styles, one a line ("Lavender x 12"), become one item each in
  // today's batch, so they reach Shopify the usual way (Send to Shopify, or the import file).
  const roundTo = (p, r) => r === '50' ? Math.ceil(p * 2 - 1e-9) / 2 : r === '00' ? Math.ceil(p - 1e-9) : r === 'cent' ? Math.round(p * 100) / 100 : Math.ceil(p + 0.01 - 1e-9) - 0.01;
  function linePrice(caseCost, pieces, pct, r){
    const each = +caseCost > 0 && +pieces >= 1 ? +caseCost / +pieces : null;
    if (each == null || !(+pct > 0 && +pct < 100)) return null;
    const raw = each / (1 - pct / 100), price = Math.round(roundTo(raw, r) * 100) / 100;
    return {each:Math.round(each * 100) / 100, raw:Math.round(raw * 100) / 100, price, margin:Math.round((price - each) / price * 1000) / 10, keystone:Math.round(each * 200) / 100};
  }
  // fixp13 (p27): "Balsam 4", "Cedar & smoke: 4", "Balsam x4", "Balsam, 4", "4 Balsam", "4x Balsam" all mean 4 of that scent
  // (a leading number before a size word, like "8 oz Balsam", is part of the name)
  const variantsOf = t => String(t || '').split(/\n|;/).map(x => x.trim()).filter(Boolean).map(x => {
    const m = x.match(/^(.*?\S)(?:\s+[x×*]\s*|\s*[×*,:]\s*|\s+)(\d{1,3})$/i), f = !m && x.match(/^(\d{1,3})\s*(?:[x×*]\s*)?\s(?!(?:oz|ml|in|inch|lb|g|pack|pk|ct)\b)(\S.*)$/i);
    return m ? {n:m[1].trim(), q:+m[2]} : f ? {n:f[2].trim(), q:+f[1]} : {n:x, q:0}; }).filter(v => v.n);
  const noShop = () => !!(A.ownStock && A.ownStock()) || !!(A.registerPicked && A.registerPicked() && A.usesShopify && !A.usesShopify());
  let gl = null; // the gift line being typed (per person: cleared on ss-lock)
  document.addEventListener('ss-lock', () => { gl = null; });
  function giftLineCard(m){
    gl = gl || {name:'', vendor:'', caseCost:'', pieces:'', pct:'50', vars:''};
    const set = m.set, out = h('div',{class:'gl-out', 'aria-live':'polite'});
    const box = (label, k, attrs) => { const i = h('input', Object.assign({type:'text', value:gl[k]}, attrs || {})); i.addEventListener('input', () => { gl[k] = i.value; upd(); }); return h('label',{class:'f'}, label, i); };
    const rd = h('select',{'aria-label':'Round prices to'}, [['99','.99 ($18.99)'],['50','.50 ($18.50)'],['00','Whole dollars ($19)'],['cent','To the cent']].map(([v, t]) => h('option',{value:v, selected:(set.round || '99') === v ? '' : null}, t)));
    rd.addEventListener('change', () => { m.set.round = rd.value; A.save(); upd(); });
    const addBtn = h('button',{class:'btn', type:'button', onclick:() => {
      const p = linePrice(gl.caseCost, gl.pieces, +gl.pct, set.round), name = String(gl.name || '').trim();
      if (!name) return toast('Type what the line is, like Soy candles 8 oz.');
      if (!p) return toast('Type the case cost, pieces in a case and a margin under 100%.');
      const vs = variantsOf(gl.vars), list = vs.length ? vs.map(v => ({n:name + ' - ' + v.n, q:v.q || +gl.pieces})) : [{n:name, q:+gl.pieces}];
      const M0 = M(), by = (A.me && A.me()) || S().tier;
      list.forEach(v => { const d = {id:uid(), title:v.n, price:p.price, qty:Math.min(MAX_QTY, Math.max(1, Math.round(v.q))), cat:'Gift', cost:p.each, weight:'', details:gl.vendor ? 'From ' + String(gl.vendor).trim() : '', online:false};
        M0.lines.push(makeLine(d, freshCode(M0.lines), by)); });
      A.save(); gl = null;
      toast('Added ' + list.length + (list.length === 1 ? ' item' : ' items') + ' at ' + money(p.price) + ' to today\'s batch. Print the tags, then ' + (noShop() ? 'add them to your register.' : 'send them to Shopify.'), {mood:'happy'});
      location.hash = '#/oneoff'; A.route(); }}, 'Add to today\'s batch');
    // fixp13 (p27): "12 in the case, your scents add to 36": the scents should share the pieces in a case
    function addUp(vs){
      const pc = Math.round(+gl.pieces || 0); if (!vs.length || !(pc > 0)) return null;
      const sum = vs.reduce((a, v) => a + (v.q || pc), 0); if (sum === pc) return null;
      return h('p',{class:'small warn gl-addup'}, '⚠️ ' + pc + ' in the case, your scents add to ' + sum + '. ' + (vs.some(v => !v.q) ? 'A scent with no number gets the whole case. ' : '') + 'Type how many of each, like "Balsam 4".');
    }
    function upd(){
      const p = linePrice(gl.caseCost, gl.pieces, +gl.pct, set.round), vs = variantsOf(gl.vars);
      out.replaceChildren(!p ? h('p',{class:'small muted'}, 'Type the case cost, pieces and margin to see the shelf price.')
        : h('div',{class:'card soft'}, h('p',null, 'Cost a piece ', h('b',null, money(p.each)), ' · shelf price ', h('b',{class:'gl-price'}, money(p.price)), ' · margin ', h('b',null, p.margin + '%')),
          h('p',{class:'small'}, 'Price = cost ÷ (1 − margin): ' + money(p.each) + ' ÷ ' + (1 - gl.pct / 100).toFixed(2) + ' = ' + money(p.raw) + ', rounded up. Keystone (twice the cost) would be ' + money(p.keystone) + '.'),
          vs.length ? h('p',{class:'small'}, vs.length + (vs.length === 1 ? ' item: ' : ' items: ') + vs.map(v => v.n + ' × ' + (v.q || gl.pieces || '?')).join(', ')) : null,
          addUp(vs)));
      addBtn.textContent = vs.length > 1 ? 'Add ' + vs.length + ' items to today\'s batch' : 'Add to today\'s batch';
    }
    const c = h('div',{class:'card giftline', id:'oo-line'}, // fixp13: the title and the "what it does" line are the screen's
      box('What is it?', 'name', {maxlength:'80', placeholder:'Soy candles 8 oz'}),
      box('Vendor (optional)', 'vendor', {maxlength:'60'}),
      h('div',{class:'row'}, box('Case cost ($)', 'caseCost', {inputmode:'decimal'}), box('Pieces in a case', 'pieces', {inputmode:'numeric'}), box('Margin you want (%)', 'pct', {inputmode:'decimal'})),
      h('label',{class:'f'}, 'Round prices to', rd),
      (() => { const t = h('textarea',{rows:'3', maxlength:'600', placeholder:'Lavender x 12\nCedar x 12'}, gl.vars); t.addEventListener('input', () => { gl.vars = t.value; upd(); });
        return h('label',{class:'f'}, 'Scents or styles (optional, one a line, with how many)', t); })(),
      out, h('div',{class:'row'}, addBtn, h('a',{class:'btn ghost', href:'#/oneoff'}, 'Back')),
      h('p',{class:'small muted'}, 'Each scent or style becomes its own item with a tag code. ' + (noShop() ? 'They wait in today\'s batch below: add each to your register with its price and tag code.' : 'They go to Shopify the usual way: ' + (live() ? 'Send to Shopify below.' : 'Send to Shopify once it is connected, or Download a Shopify import file below.'))),
      A.taxDiffer ? A.taxDiffer() : null);
    upd();
    return c;
  }

  function view(v){
    const m = M();
    if (!draft) draft = blankDraft();
    // fixp13 (p27): the gift line has its own title (not "Antiques, used goods")
    const gline = A.param() === 'line' && isMgr();
    v.append(gline ? head('Stock · ' + store(), 'New gift line', 'A case of candles, cards or snacks: type what the case cost and the margin you want. The app works out the shelf price, one item per scent.')
      : head('Stock · ' + store(), 'Add a one-off item', (A.site().type === 'games' ? 'Used games, singles and anything there is only one of' : A.words().kind === 'food' ? 'Mugs, local makers and anything there is only one of' : 'Antiques, used goods, single gifts') + ': photo, a few words, price, done. The tag prints and it goes into ' + (noShop() ? 'today\'s batch for your register.' : 'Shopify.')));
    if (newMode() && !gline) v.append(h('div',{class:'card soft'}, h('b',null,'How it works'), h('ol',{class:'small'},
      h('li',null,'Take a photo. The app fills in what it is, the kind, details and a weight guess. Check them and type the price.'),
      h('li',null,'Tap what kind it is. It stays picked for the next one.'),
      h('li',null,'Press Add and print tag. Stick the tag on the item, or tie it on.'),
      h('li',null,'At the register, scan the tag. ' + (noShop() ? 'Add it to your register first.' : isMgr() ? 'It is already in Shopify.' : 'A manager sends today\'s batch to Shopify first.')))));
    // round 2 (k09): regular stock typed here one by one; the form that feeds the reorder sums is on Inventory
    if (!gline && A.ownStock && A.ownStock() && A.viewOn('inventory') && isMgr()) v.append(h('p',{class:'small stocklink'}, 'Something you will reorder? ', h('a',{href:'#/inventory/add'}, (A.site().type === 'games' ? 'Add a game or item' : 'Add an item') + ' to your stock list ›')));
    // fixp12 (p27): #/oneoff/line opens the gift line form first; otherwise a link to it
    if (gline) v.append(giftLineCard(m));
    else if (isMgr() && A.suits({not:['games', 'cafe']})) v.append(h('p',{class:'small giftlink'}, 'A case of candles, cards or snacks? ', h('a',{href:'#/oneoff/line'}, 'New gift line: price it from the case cost ›')));
    v.append(formCard(m));
    v.append(batchCard(m));
    v.append(paperCard(m));
    if (isMgr()) v.append(settingsCard(m));
  }

  function formCard(m){
    const d = draft, set = m.set;
    const box = h('div',{class:'card', id:'oo-form'});
    const ph = h('div',{class:'row'});
    const showPhoto = () => ph.replaceChildren(d.photo ? h('img',{src:d.thumb || d.photo, alt:'Photo of the item', style:'width:96px;height:96px;object-fit:cover;border-radius:8px'}) : '',
      h('button',{class:'btn ' + (d.photo ? 'ghost sm' : ''), type:'button', onclick:async () => {
        const got = A.scanner && A.scanner.photo ? await A.scanner.photo({max:1200, quality:0.8}) : null; if (!got) return;
        d.photo = got; d.thumb = await thumbOf(got); d.fill = null;
        if (M().set.fill !== false && !String(d.title || '').trim()) fillFromPhoto(); else redrawForm(); }}, d.photo ? 'Retake photo' : '📸 Take a photo'),
      d.photo && !(d.fill && d.fill.busy) ? h('button',{class:'btn ghost sm', type:'button', onclick:fillFromPhoto}, '✨ Fill in from photo') : '',
      d.photo ? h('button',{class:'linkbtn small', type:'button', onclick:() => { d.photo = ''; d.thumb = ''; d.fill = null; redrawForm(); }}, 'No photo') : '');
    showPhoto();
    const what = h('input',{type:'text', id:'oo-what', value:d.title, maxlength:'120', autocomplete:'off', 'aria-label':'What is it', placeholder:'e.g. Brass oil lamp, 1920s'});
    what.addEventListener('input', () => { d.title = what.value; });
    const price = h('input',{type:'number', id:'oo-price', step:'0.01', min:'0', inputmode:'decimal', value:d.price, 'aria-label':'Price', placeholder:'0.00', style:'max-width:7em;font-size:1.3rem;font-weight:700'});
    price.addEventListener('input', () => { d.price = price.value; });
    const qty = h('input',{type:'number', step:'1', min:'1', max:String(MAX_QTY), inputmode:'numeric', value:d.qty, 'aria-label':'How many', style:'max-width:5em'});
    qty.addEventListener('input', () => { d.qty = qty.value; });
    const chips = h('div',{class:'row', role:'radiogroup', 'aria-label':'Kind'});
    const drawChips = () => chips.replaceChildren(...set.cats.map(c => h('button',{type:'button', class:'btn sm ' + (d.cat === c ? '' : 'ghost'), role:'radio', 'aria-checked':String(d.cat === c),
      onclick:() => { d.cat = d.cat === c ? '' : c; drawChips(); }}, c)));
    drawChips();
    const cost = h('input',{type:'number', step:'0.01', min:'0', inputmode:'decimal', value:d.cost, placeholder:'optional', 'aria-label':'What we paid', style:'max-width:7em'});
    const mg = h('span',{class:'small muted'});
    const ownMoney = isMgr() && A.ownStock && A.ownStock(); // cost shown beside the price (k09 never found it under More)
    const showMargin = () => { const x = +d.cost >= 0 && d.cost !== '' && +d.price > 0 ? Math.round((d.price - d.cost) / d.price * 100) : null; mg.textContent = x == null ? (+d.cost > 0 && !(+d.price > 0) ? 'Keystone price (50% margin): ' + money(Math.round(d.cost * 200) / 100) : '') : x < 0 ? '⚠️ You\'d lose ' + money(d.cost - d.price) + ' on each one.' : 'Margin ' + x + '%' + (x < 50 && !ownMoney ? ' (under 50%)' : ''); };
    cost.addEventListener('input', () => { d.cost = cost.value; showMargin(); }); price.addEventListener('input', showMargin); showMargin();
    const details = h('textarea',{rows:2, maxlength:'1000', 'aria-label':'Details', placeholder:'Condition, maker, age, size… (goes on the Shopify listing)'}, d.details);
    details.addEventListener('input', () => { d.details = details.value; });
    const weight = h('input',{type:'number', step:'0.1', min:'0', inputmode:'decimal', value:d.weight, placeholder:'optional', 'aria-label':'Weight in pounds', style:'max-width:6em'});
    weight.addEventListener('input', () => { d.weight = weight.value; });
    const online = h('input',{type:'checkbox', checked:d.online}); online.addEventListener('change', () => { d.online = online.checked; });
    const more = h('details',{class:'small', open:(d.cost !== '' && !ownMoney) || d.details || d.weight !== '' ? '' : null}, h('summary',null,ownMoney ? 'More (details, weight, sell online)' : 'More (what we paid, details, weight, sell online)'),
      h('div',{class:'grid small'}, ownMoney ? '' : h('label',null,'We paid, each $ ', cost, ' ', mg), h('label',null,'Details ', details), h('label',null,'Weight (lb) ', weight)),
      h('label',{style:'display:block;margin-top:.4rem'}, online, ' Also sell it on the website (best with a photo)'));
    const enterAdds = e => { if (e.key === 'Enter' && !e.shiftKey && e.target.tagName !== 'TEXTAREA'){ e.preventDefault(); add(true); } };
    [what, price, qty].forEach(x => x.addEventListener('keydown', enterAdds));
    box.append(h('h2',null,'New item'), ph, fillCard(d),
      h('label',{class:'small', style:'display:block'}, 'What is it? ', what),
      h('div',{class:'row'}, h('label',null,'Price $ ', price), h('label',null,'How many ', qty)),
      ownMoney ? h('div',{class:'row'}, h('label',null,'We paid, each $ ', cost), mg) : '',
      h('h3',null,'Kind'), chips, more,
      h('div',{class:'row'}, h('button',{class:'btn', type:'button', onclick:() => add(true)}, '🏷️ Add and print tag'),
        h('button',{class:'btn quiet', type:'button', onclick:() => add(false)}, 'Add, print later')),
      hint(isMgr() ? (noShop() ? 'It counts on Inventory and the Stock tile right away.' : live() ? 'One press makes the Shopify item (Point of Sale, count set, photo attached) and prints the tag.' : 'Shopify isn\'t connected here, so items wait in today\'s batch. You can download a Shopify import file below.') :
        'The tag prints now. A manager or the owner sends today\'s batch to Shopify; the code on the tag stays the same.'));
    return box;
  }

  function batchCard(m){
    const L = m.lines, waiting = L.filter(l => l.status !== 'sent'), notPrinted = L.filter(l => !l.printed);
    const total = L.reduce((a, l) => a + l.price * l.qty, 0);
    const box = h('div',{class:'card'}, h('h2',null,'Today\'s batch: ' + L.length + ' item' + (L.length === 1 ? '' : 's') + (L.length ? ' · ' + money(total) : '')));
    if (!L.length){ box.append(h('p',{class:'small muted'}, 'Nothing added yet.')); return box; }
    L.forEach(l => box.append(h('div',{class:'item'},
      l.thumb ? h('img',{src:l.thumb, alt:'', style:'width:48px;height:48px;object-fit:cover;border-radius:6px;float:left;margin-right:.5rem'}) : '',
      h('b',null, (l.qty > 1 ? l.qty + ' × ' : '') + l.title),
      h('span',{class:'small'}, [l.cat, money(l.price), l.code, l.status === 'sent' ? '✓ in Shopify' : l.status === 'failed' ? '⚠️ not in Shopify' : noShop() ? 'on your stock list' : 'waiting for Shopify', l.printed ? 'tag printed' : 'no tag yet'].filter(Boolean).join(' · ')),
      l.note && l.status !== 'sent' ? h('p',{class:'small'}, l.note) : '',
      h('div',{class:'row small'},
        h('button',{class:'linkbtn small', type:'button', onclick:() => printTags([l])}, 'Print tag'),
        l.adminUrl ? h('a',{href:l.adminUrl, target:'_blank', rel:'noopener'}, 'Open in Shopify') : '',
        l.status !== 'sent' ? h('button',{class:'linkbtn small', type:'button', onclick:() => { if (A.photos && l.photo) A.photos.put(photoKey(l.id), '').catch(() => {}); m.lines.splice(m.lines.indexOf(l), 1); A.save(); A.route(); }}, 'Remove') : ''))));
    const lay = h('select',{'aria-label':'Tag size'}, Object.entries(U() ? U().LAYOUTS : {}).map(([k, x]) => h('option',{value:k, selected:k === m.set.layout}, x.t)));
    lay.addEventListener('change', () => { m.set.layout = lay.value; A.save(); });
    const skip = h('input',{type:'number', min:'0', max:'79', step:'1', value:'0', 'aria-label':'Labels already used on this sheet', style:'max-width:4em'});
    box.append(h('h3',null,'Print'), h('div',{class:'grid small'}, h('label',null,'Tags ', lay), h('label',null,'Skip the first ', skip, ' labels (a sheet you started)')),
      h('div',{class:'row'},
        h('button',{class:'btn sm', type:'button', onclick:() => printTags(notPrinted.length ? notPrinted : L, +skip.value || 0)}, notPrinted.length ? 'Print ' + notPrinted.length + ' tag' + (notPrinted.length === 1 ? '' : 's') + ' not printed yet' : 'Print all tags again'),
        h('button',{class:'btn ghost sm', type:'button', onclick:() => { const s = batchSheet(L, store(), c => U() ? U().barsSvg(c, {h:40}) : ''); printHtml(s.css, s.html); }}, '📄 Print the batch list')),
      hint('The batch list is a paper record of what came in today: photo, price, what you paid, and the tag code. Good for the binder or the books.'));
    if (isMgr() && !(A.ownStock && A.ownStock() && !L.some(l => l.status === 'sent'))){
      box.append(h('h3',null,'Shopify'));
      const row = h('div',{class:'row'});
      if (waiting.length && live()) row.append(h('button',{class:'btn', type:'button', onclick:e => send(waiting, e.target)}, 'Send ' + waiting.length + ' to Shopify'));
      if (waiting.length) row.append(h('button',{class:'btn ' + (live() ? 'quiet' : ''), type:'button', onclick:() => download('one-off-items-for-shopify.csv', 'text/csv', toCsv(shopifyCsv(L)))}, 'Download a Shopify import file'));
      const sent = L.filter(l => l.status === 'sent');
      if (sent.length) row.append(h('button',{class:'btn ghost sm', type:'button', onclick:() => { m.lines = L.filter(l => l.status !== 'sent'); A.save(); toast('Cleared ' + sent.length + ' from the list. They stay in Shopify.'); A.route(); }}, 'Clear ' + sent.length + ' sent'));
      box.append(row, hint(waiting.length ? (live() ? 'Each item becomes one Shopify product at Point of Sale, with its count and photo. Pressing twice never adds twice.' :
        'In Shopify: Products › Import, pick this file. Photos aren\'t in the file; add them in Shopify if you want them online.') : 'Everything here is in Shopify.'));
    } else if (waiting.length && !noShop()) box.append(h('p',{class:'small'}, waiting.length + ' waiting for a manager or the owner to send to Shopify. The tags can go on now.'));
    return box;
  }

  function paperCard(m){
    return h('details',{class:'card soft'}, h('summary',null, h('b',null,'No tablet handy? Print a blank intake sheet')),
      hint('Write items down as they come in (an estate box, a buying trip), then type them in here later. Typing from a sheet is quick: Enter adds the item and jumps back to "What is it?".'),
      h('button',{class:'btn ghost sm', type:'button', onclick:() => { const s = blankSheet(store(), m.set.cats); printHtml(s.css, s.html); }}, '📄 Print a blank sheet'));
  }

  function settingsCard(m){
    const set = m.set;
    const cats = h('input',{type:'text', value:set.cats.join(', '), 'aria-label':'Kinds', style:'max-width:28em'});
    cats.addEventListener('change', () => { const c = cats.value.split(',').map(x => x.trim().slice(0, 40)).filter(Boolean); if (c.length){ set.cats = Array.from(new Set(c)).slice(0, 20); A.save(); A.route(); } });
    const online = h('input',{type:'checkbox', checked:set.online}); online.addEventListener('change', () => { set.online = online.checked; A.save(); });
    const fill = h('input',{type:'checkbox', checked:set.fill !== false}); fill.addEventListener('change', () => { set.fill = fill.checked; A.save(); });
    return h('details',{class:'card soft'}, h('summary',null,'Settings (managers and owner)'),
      h('label',{class:'small', style:'display:block'}, fill, ' Fill in from the photo right after it\'s taken (uses the photo reader; the button still works when this is off)'),
      h('label',{class:'small', style:'display:block'}, 'Kinds (comma between): ', cats),
      h('label',{class:'small', style:'display:block'}, online, ' New items also go on the website unless unticked'),
      hint('The kind becomes the Shopify product type, so Shopify reports can show how antiques sell next to gifts.'));
  }

  A.register({id:'oneoff', name:'Add a one-off item', what:'Antiques, used goods and single gifts into Shopify in seconds: photo, a few words, price, how many. Prints a barcode price tag, a paper batch list, or a blank intake sheet.', tiers:['staff','lead','manager','owner'],
    views:{oneoff:{t:'Add a one-off item', ic:'🏺', render:view, area:'stock', group:'Shelves'}}});
  if (A.addScreenTips) A.addScreenTips({oneoff:'Photo, a few words, price, kind. Add and print tag. A manager\'s press also puts it into Shopify.'});
  if (window.SSAreas && SSAreas.needs) SSAreas.needs.push(() => { if (!isMgr() || noShop()) return []; // k09: nothing to send with no Shopify
    const n = M().lines.filter(l => l.status !== 'sent').length;
    return n ? [{t:n + ' one-off item' + (n === 1 ? '' : 's') + ' not in Shopify yet', href:'#/oneoff', area:'stock'}] : []; });
})();
