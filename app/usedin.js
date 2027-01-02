// "Price used books": scan a used book, tap its condition, get a price, print the sticker, and it goes into Shopify.
// Christian, Dec 7 2026: "The Shopify system, how to get the information in there from used, the barcodes, scanning
// things in, all of that was very difficult ... make at least a barcode thing ... those should be near free." His earlier
// try (a custom barcode for every used book, then his Book Intake sheet app for rare books) showed two things: tracking every
// $3 paperback one by one is too much work, and the valuable ones need a closer look. So this screen does both:
//   1. Scan the ISBN (scanner or camera) or type it. Title and author come from Shopify, the Title list or Open Library.
//      A book with no ISBN gets a price-tier sticker instead ("Used $4"): one Shopify item per price, not per book.
//   2. Tap the condition. The price is a share of the new price for that condition (the store sets the shares), rounded,
//      never under the floor. Anyone can change it.
//   3. "Worth a closer look?" (signed, first printing, older than 1970, out-of-print manga set, looks rare): the book
//      is set aside for the owner with eBay sold / AbeBooks / BookFinder links, the way Book Intake did it.
//   4. Print stickers on plain label sheets (Avery 5160 or removable 6460, Avery 5167) or a cheap thermal label printer.
//      The barcode is drawn right here (Code 128), so no label app or label subscription is needed.
//   5. A manager or the owner sends the pile to Shopify in one press: one product per book and condition
//      ("Title (used, Good)", SKU = the sticker code), copies added to the count, Point of Sale only. Scanning the sticker
//      at the register rings it up. Not connected yet: download a Shopify import file instead.
// Rules only, no AI. Data: S().usedin[site] = {set, lines}. Shopify: Edge Function shopify-sync actions used-add, used-tiers.
(function(){
  'use strict';

  // ---------- conditions and pricing ----------
  // Shares of the new (list) price. Common used-bookstore practice is a third to a half of cover; the store changes these.
  const CONDS = [
    {id:'L', t:'Like new', pct:0.5, d:'Looks unread. No marks, tight spine, clean pages.'},
    {id:'V', t:'Very good', pct:0.4, d:'Read once or twice. A little shelf wear, no writing.'},
    {id:'G', t:'Good', pct:0.33, d:'Clearly read. Creased spine or worn corners, still complete and clean inside.'},
    {id:'F', t:'Fair', pct:0.25, d:'Heavily read: loose spine, some writing or stains, but every page there.'},
    {id:'R', t:'Reading copy', pct:0.15, d:'Rough but readable. Priced to move.'}];
  const condOf = id => CONDS.find(c => c.id === id) || null;
  const DEF_SET = {pct:{L:0.5, V:0.4, G:0.33, F:0.25, R:0.15}, floor:2, round:'whole', guess:12, layout:'avery5160', tiers:[1,2,3,4,5,6,8,10,12,15,20],
    staffMax:25, start:1, offerCash:0.25, offerCredit:0.35, buyMax:20};
  // fixw42 (b01, b03): what to offer the seller, as a share of our sticker price. The starting guess is the lesson's
  // guide (cash about a quarter, store credit 20-50% more) until the owner sets their own (set.offerAt).
  const offerOf = (price, share) => Math.round((+price || 0) * (+share || 0) * 100) / 100;

  function roundPrice(x, how){
    if (!(x > 0)) return 0;
    if (how === 'half') return Math.round(x * 2) / 2;
    if (how === '99') return Math.max(0.99, Math.round(x) - 0.01);
    return Math.max(1, Math.round(x));
  }
  // {price, why}: why is the sum in words, so staff can say it to a customer who asks.
  function suggest(list, cond, set){
    set = Object.assign({}, DEF_SET, set || {}); const c = condOf(cond); if (!c) return {price:0, why:'Pick the condition.'};
    const pct = set.pct && set.pct[cond] != null ? +set.pct[cond] : c.pct, floor = +set.floor || 0;
    const base = +list > 0 ? +list : 0;
    if (!base) return {price:roundPrice(Math.max(floor, (+set.guess || 0) * pct), set.round), why:'No new price known: ' + Math.round(pct * 100) + '% of a typical $' + (+set.guess || 0) + ' book. Type the price printed on the back for a better number.', guessed:true};
    const raw = base * pct, p = roundPrice(Math.max(floor, raw), set.round);
    const why = c.t + ' = ' + Math.round(pct * 100) + '% of $' + base.toFixed(2) + ' new' + (raw < floor ? ', raised to the $' + floor + ' floor' : '') + ' → $' + p.toFixed(2);
    return {price:p, why};
  }

  // ---------- codes ----------
  function isbn13(raw){
    const s = String(raw || '').replace(/[\s-]/g, '').toUpperCase();
    if (/^97[89]\d{10}$/.test(s)){ let t = 0; for (let i = 0; i < 12; i++) t += +s[i] * (i % 2 ? 3 : 1); return (10 - t % 10) % 10 === +s[12] ? s : ''; }
    if (/^\d{9}[\dX]$/.test(s)){ let t = 0; for (let i = 0; i < 10; i++) t += (s[i] === 'X' ? 10 : +s[i]) * (10 - i); if (t % 11) return '';
      const b = '978' + s.slice(0, 9); let u = 0; for (let i = 0; i < 12; i++) u += +b[i] * (i % 2 ? 3 : 1); return b + ((10 - u % 10) % 10); }
    return '';
  }
  // EAN-5 price add-on on a book barcode: "5" + price in US cents ("51799" = $17.99). 90000 / 99999 = no price.
  function addonPrice(raw){
    const s = String(raw || '').replace(/[\s-]/g, ''), m = /^97[89]\d{10}(\d{5})$/.exec(s); if (!m) return null;
    const a = m[1]; if (a[0] !== '5' || a === '59999') return null; const c = +a.slice(1); return c > 0 ? c / 100 : null;
  }
  // The sticker code for one used book in one condition: U + ISBN + condition letter ("U9780140449136G").
  // Different from the ISBN on purpose, so scanning the book's own barcode at the register still finds the NEW copy.
  const usedCode = (isbn, cond) => 'U' + isbn + cond;
  const tierCode = price => 'UT' + String(Math.round(price * 100)).padStart(4, '0');
  function parseCode(code){
    const c = String(code || '').toUpperCase();
    let m = /^U(97[89]\d{10})([LVGFR])$/.exec(c); if (m) return {kind:'used', isbn:m[1], cond:m[2]};
    m = /^UT(\d{4,5})$/.exec(c); if (m) return {kind:'tier', price:+m[1] / 100};
    return null;
  }

  // ---------- Code 128 (drawn here, so stickers need no app) ----------
  const C128 = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 ' +
    '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 ' +
    '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
    '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
    '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 ' +
    '114131 311141 411131 211412 211214 211232 2331112').split(' ');
  // Symbol values for text (Code B for letters, Code C for runs of 4+ digits: shorter bars fit small stickers).
  function c128Values(text){
    const s = String(text), out = []; let set = '', i = 0;
    const digitsAt = k => { let n = 0; while (k + n < s.length && s[k + n] >= '0' && s[k + n] <= '9') n++; return n; };
    while (i < s.length){
      const n = digitsAt(i);
      if (n >= 4){
        if (n % 2){ if (set !== 'B'){ out.push(set ? 100 : 104); set = 'B'; } out.push(s.charCodeAt(i) - 32); i++; }
        if (set !== 'C'){ out.push(set ? 99 : 105); set = 'C'; }
        const end = i + n - (n % 2); while (i < end){ out.push(+s.substr(i, 2)); i += 2; }
        continue;
      }
      const ch = s.charCodeAt(i); if (ch < 32 || ch > 126) throw new Error('Code 128 B takes plain letters, digits and punctuation only');
      if (set !== 'B'){ out.push(set ? 100 : 104); set = 'B'; }
      out.push(ch - 32); i++;
    }
    let sum = out[0]; for (let k = 1; k < out.length; k++) sum += out[k] * k;
    out.push(sum % 103); out.push(106);
    return out;
  }
  // Bar and space widths in modules, starting with a bar.
  const c128Widths = text => c128Values(text).map(v => C128[v]).join('').split('').map(Number);
  // An SVG string (no fonts, no images): quiet zone of 10 modules each side.
  function barsSvg(text, o){
    o = o || {}; const w = c128Widths(text), mods = w.reduce((a, b) => a + b, 0) + 20, hgt = o.h || 40;
    let x = 10, bar = true, r = '';
    for (const n of w){ if (bar) r += '<rect x="' + x + '" y="0" width="' + n + '" height="' + hgt + '"/>'; x += n; bar = !bar; }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + mods + ' ' + hgt + '" preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="Barcode ' + esc(text) + '" class="ub-bars">' + r + '</svg>';
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', '\'':'&#39;'}[c]));

  // ---------- label sheets ----------
  // Sizes from the label makers' templates (inches). Avery 6460 is the removable version of 5160: kinder to book covers.
  const LAYOUTS = {
    avery5160:{t:'Avery 5160 / 6460 (30 per sheet, 1" × 2⅝")', page:'letter', w:2.625, h:1, cols:3, rows:10, top:0.5, left:0.1875, gapX:0.125, gapY:0},
    avery5167:{t:'Avery 5167 (80 per sheet, ½" × 1¾"): price and barcode only', page:'letter', w:1.75, h:0.5, cols:4, rows:20, top:0.5, left:0.28125, gapX:0.3125, gapY:0, tiny:true},
    thermal:{t:'Thermal label printer, 2¼" × 1¼" roll (Rollo, Munbyn, Zebra...)', page:'2.25in 1.25in', w:2.25, h:1.25, cols:1, rows:1, top:0, left:0, gapX:0, gapY:0}};
  // One sticker per copy. skip = labels already used on a partly used sheet.
  function stickers(lines, store){
    const out = [];
    (lines || []).forEach(l => { const n = Math.max(1, Math.min(200, Math.round(+l.qty || 1))); for (let i = 0; i < n; i++) out.push({code:l.code, price:+l.price || 0,
      title:l.kind === 'tier' ? 'Used book' : (l.title || 'Used book'), cond:l.kind === 'tier' ? '' : (condOf(l.cond) || {}).t || '', store:store || ''}); });
    return out;
  }
  function sheetHtml(list, layoutId, skip){
    const L = LAYOUTS[layoutId] || LAYOUTS.avery5160, per = L.cols * L.rows, cells = Array(Math.max(0, skip || 0)).fill(null).concat(list), pages = [];
    for (let i = 0; i < cells.length; i += per) pages.push(cells.slice(i, i + per));
    const cell = s => !s ? '<div class="ub-st ub-empty"></div>' :
      '<div class="ub-st">' + (L.tiny ? '' : '<div class="ub-top"><span>' + esc(s.store) + '</span><span>' + esc(s.cond) + '</span></div><div class="ub-title">' + esc(s.title) + '</div>') +
      '<div class="ub-row"><b class="ub-price">$' + s.price.toFixed(2) + '</b>' + barsSvg(s.code, {h:40}) + '</div><div class="ub-code">' + esc(s.code) + '</div></div>';
    const css = '@page{size:' + L.page + ';margin:0}' +
      '.ub-sheet{width:' + (L.page === 'letter' ? '8.5in' : L.w + 'in') + ';height:' + (L.page === 'letter' ? '11in' : L.h + 'in') + ';box-sizing:border-box;padding:' + L.top + 'in 0 0 ' + L.left + 'in;' +
      'display:grid;grid-template-columns:repeat(' + L.cols + ',' + L.w + 'in);grid-auto-rows:' + L.h + 'in;column-gap:' + L.gapX + 'in;row-gap:' + L.gapY + 'in;page-break-after:always;break-after:page;background:#fff;color:#000}' +
      '.ub-st{box-sizing:border-box;overflow:hidden;padding:' + (L.tiny ? '0.03in 0.06in' : '0.06in 0.1in') + ';font:' + (L.tiny ? '7pt' : '7.5pt') + '/1.15 Arial,Helvetica,sans-serif;display:flex;flex-direction:column;justify-content:center}' +
      '.ub-top{display:flex;justify-content:space-between;font-size:6pt;text-transform:uppercase;letter-spacing:.02em}' +
      '.ub-title{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.ub-row{display:flex;align-items:center;gap:0.06in}.ub-price{font-size:' + (L.tiny ? '9pt' : '13pt') + ';white-space:nowrap}' +
      '.ub-bars{flex:1;height:' + (L.tiny ? '0.24in' : '0.34in') + ';min-width:0}.ub-code{font-size:5.5pt;text-align:right;letter-spacing:.05em}';
    return {css, html:pages.map(p => '<div class="ub-sheet">' + p.map(cell).join('') + '</div>').join(''), pages:pages.length, per};
  }

  // ---------- worth a closer look? (from Book Intake's triage rules) ----------
  const LOOK = [
    ['signed', 'Signed or inscribed'],
    ['first', 'First printing (number line ends in 1, or "First Edition" and no book club marks)'],
    ['old', 'Printed before 1970'],
    ['jacket', 'Hardcover with its original dust jacket, price not clipped'],
    ['set', 'Out-of-print manga or a complete set'],
    ['odd', 'Something else looks special (maps, plates, a known collectible)'],
    ['novel', 'Nothing turns up when we look it up']];
  const lookLinks = (l) => {
    const q = encodeURIComponent(l.isbn || [l.title, l.author].filter(Boolean).join(' '));
    return [['eBay sold', 'https://www.ebay.com/sch/i.html?LH_Sold=1&LH_Complete=1&_nkw=' + q],
      ['AbeBooks', l.isbn ? 'https://www.abebooks.com/servlet/SearchResults?isbn=' + l.isbn : 'https://www.abebooks.com/servlet/SearchResults?kn=' + q],
      ['BookFinder', l.isbn ? 'https://www.bookfinder.com/search/?isbn=' + l.isbn : 'https://www.bookfinder.com/search/?keywords=' + q]];
  };

  // ---------- a file Shopify can import (when Shopify isn't connected) ----------
  const handle = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
  function shopifyCsv(lines, vendor){
    const cols = ['Handle','Title','Body (HTML)','Vendor','Type','Tags','Published','Option1 Name','Option1 Value','Variant SKU','Variant Inventory Tracker','Variant Inventory Qty',
      'Variant Inventory Policy','Variant Fulfillment Service','Variant Price','Variant Requires Shipping','Variant Taxable','Variant Barcode','Cost per item','Status'];
    const rows = [cols];
    const merged = {};
    (lines || []).filter(l => l.kind !== 'tier').forEach(l => { const k = l.code; if (merged[k]) merged[k].qty += +l.qty || 1; else merged[k] = Object.assign({}, l, {qty:+l.qty || 1}); });
    Object.values(merged).forEach(l => {
      const c = condOf(l.cond) || {t:'Used'};
      rows.push([handle(l.title + ' used ' + c.t) + '-' + l.code.toLowerCase(), titleFor(l), l.author ? '<p>By ' + esc(l.author) + '</p><p>Used, ' + c.t.toLowerCase() + ': ' + esc(c.d || '') + '</p>' : '<p>Used, ' + c.t.toLowerCase() + '.</p>',
        vendor || 'Used books', 'Used book', ['used', 'condition:' + c.t.toLowerCase()].join(', '), 'TRUE', 'Title', 'Default Title', l.code, 'shopify', l.qty, 'deny', 'manual',
        (+l.price).toFixed(2), 'TRUE', 'TRUE', l.code, l.cost != null && l.cost !== '' ? (+l.cost).toFixed(2) : '', 'active']);
    });
    return rows;
  }
  const titleFor = l => (String(l.title || 'Used book').slice(0, 200) + ' (used, ' + ((condOf(l.cond) || {}).t || 'used') + ')');

  // ---------- buying from the public (fixf1) ----------
  // What was paid for a pile, split over the books taken: each copy's share of the total by its sticker price (or by the
  // cost typed on it, when one was). Returns {lineId: cost per copy}. Rounded to the cent; the last book takes what is left.
  function splitCost(lines, total){
    total = Math.round((+total || 0) * 100); const out = {}, L = (lines || []).filter(l => l && l.id);
    const wt = l => (l.cost != null && l.cost !== '' && +l.cost > 0 ? +l.cost : +l.price || 0) * Math.max(1, +l.qty || 1);
    const all = L.reduce((a, l) => a + wt(l), 0); let left = total;
    L.forEach((l, i) => { const n = Math.max(1, +l.qty || 1), last = i === L.length - 1;
      const each = !total ? 0 : last ? Math.floor(left / n) : all > 0 ? Math.round(total * wt(l) / all / n) : Math.round(total / L.length / n);
      out[l.id] = each / 100; left -= each * n; });
    return out;
  }
  // Totals of the visits in one month ('2026-12'): money only where the visit carries it (a Front desk copy has none).
  function visitSums(visits, mk){
    const V = (visits || []).filter(v => v && v.status !== 'ask' && v.status !== 'no' && String(v.day || '').startsWith(mk || ''));
    const c = v => v.cost || {}, paidOf = v => (+c(v).cash || 0) + (+c(v).credit || 0);
    const bought = V.filter(v => v.deal !== 'donation' && paidOf(v) > 0), stick = bought.reduce((a, v) => a + (+v.sticker || 0), 0);
    return {n:V.length, books:V.reduce((a, v) => a + (+v.taken || 0), 0), cash:V.reduce((a, v) => a + (+c(v).cash || 0), 0), credit:V.reduce((a, v) => a + (+c(v).credit || 0), 0),
      donated:V.filter(v => v.deal === 'donation').reduce((a, v) => a + (+v.taken || 0), 0), back:V.reduce((a, v) => a + (+(v.hb || {}).n || 0), 0), pct:stick > 0 ? Math.round(bought.reduce((a, v) => a + paidOf(v), 0) / stick * 100) : null};
  }

  const api = {splitCost, visitSums, offerOf, CONDS, DEF_SET, LAYOUTS, LOOK, condOf, roundPrice, suggest, isbn13, addonPrice, usedCode, tierCode, parseCode, c128Values, c128Widths, barsSvg, stickers, sheetHtml, lookLinks, shopifyCsv, titleFor};
  if (typeof module !== 'undefined' && module.exports){ module.exports = api; return; }
  window.SSUsed = api;

  // =====================================================================================================================
  // The screen
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, money, download, toCsv, uid} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const isOwner = () => S().tier === 'owner';
  const newMode = () => !A.helpLevel || A.helpLevel() !== 'expert';
  const hint = t => newMode() ? h('p',{class:'small muted'}, t) : '';
  function U(){ const s = S(); s.usedin = s.usedin || {}; const m = s.usedin[s.site] = s.usedin[s.site] || {}; m.set = Object.assign({}, DEF_SET, m.set || {}); m.set.pct = Object.assign({}, DEF_SET.pct, m.set.pct || {}); m.lines = m.lines || []; m.visits = m.visits || []; return m; }
  const pile = () => U().lines.filter(l => l.status === 'pile');
  const looks = () => U().lines.filter(l => l.status === 'look');
  const live = () => !A.demo && !!A.sb;
  // Round 3 (mabel 034, 046): a store with no Shopify keeps its used books here: the pile goes on the shelf list (Inventory
  // and Ring up a sale read it, register.js), and nothing is sent anywhere.
  const own = () => !!(A.usesShopify && !A.usesShopify());
  let draft = null, drawing = false; // the book being priced on this device

  async function lookUp(code, raw){
    const isbn = isbn13(code), d = {id:uid(), isbn, title:'', author:'', list:addonPrice(raw) || null, cond:'', price:null, qty:1, look:[], cost:'', from:''};
    if (d.list) d.from = 'barcode';
    if (A.scanner && A.scanner.lookup){ try { const r = await A.scanner.lookup(isbn || code); if (r && r.title){ d.title = r.title; d.author = r.author || ''; if (!d.list && r.price && r.from === 'titles') d.list = +r.price; d.from = d.from || r.from; d.newOnHand = r.onhand; } } catch(e){} }
    if (!d.title && isbn){ try { const r = await Promise.race([fetch('https://openlibrary.org/search.json?limit=1&fields=title,author_name,first_publish_year&isbn=' + isbn), new Promise(res => setTimeout(() => res(null), 6000))]);
      const j = r && r.ok ? await r.json() : null, b = j && j.docs && j.docs[0]; if (b){ d.title = b.title || ''; d.author = (b.author_name || [])[0] || ''; d.year = b.first_publish_year || ''; d.from = 'Open Library'; } } catch(e){} }
    // Nothing anywhere knows it (Christian, Dec 7: "when it's not anywhere, it's either very rare, which might be worth nothing, or
    // it's very valuable"). Not a dead end: it goes to the person who has seen the most books.
    if (!d.title){ d.novel = true; d.look = ['novel']; d.autoNovel = true; }
    return d;
  }
  async function onScan(code, how, raw){
    const p = parseCode(code);
    if (p && p.kind === 'used'){ const l = U().lines.find(x => x.code === code); toast(l ? 'That sticker is ' + (l.title || 'a used book') + ', ' + money(l.price) : 'A used-book sticker (' + condOf(p.cond).t + ')'); return; }
    if (!isbn13(code)){ toast('That isn\'t a book ISBN. No ISBN? Use a price-tier sticker below.', {mood:'thinking'}); return; }
    draft = {loading:true}; A.route();
    draft = await lookUp(code, raw); A.route();
  }

  function view(v){
    if (A.param() === 'visits') return visitsView(v);
    const m = U(), set = rulesOf(m.set);
    v.append(head('Stock · ' + A.site().name, 'Price used books', 'Scan it, tap the condition, print the sticker. ' + (own() ? 'Then ring it up by its sticker.' : 'A manager sends the pile to Shopify in one press.')));
    if (newMode() && !draft) v.append(h('div',{class:'card soft'}, h('b',null,'How it works'), h('ol',{class:'small'},
      h('li',null,'Scan the barcode on the back (or type the ISBN). No barcode? Use a price-tier sticker at the bottom.'),
      h('li',null,'Type the price printed on the back if the app doesn\'t know it, then tap how the book looks.'),
      h('li',null,'Check the price, then Add to the pile. Signed, old or special? Tick it, and it waits for the owner instead.'),
      h('li',null,'Print the stickers. Put each one on the back cover, away from the book\'s own barcode.'),
      h('li',null, own() ? 'Tap "They\'re on the shelf". Ring up a sale finds them by the sticker.' : 'A manager or the owner presses Send to Shopify. At the register, scan the sticker.'))));
    v.append(scanCard(), lotCard(m));
    if (draft) v.append(draftCard(set));
    if (looks().length) v.append(lookCard());
    const learned = learnedCard(); if (learned) v.append(learned);
    v.append(pileCard(m));
    v.append(visitCard(m));
    v.append(tierCard(m));
    if (isMgr()) v.append(settingsCard(m));
    // fixp6 (p16): "Someone's selling us books" (Home tile, Need a decision?) opens step 6 straight away
    // fixp7 (p16): at the top of step 6, with the first box to type in ready
    if (A.param() === 'rules' && !buyJump && (buyJump = true)) setTimeout(() => { const c = document.querySelector('.ub-tmpset'); if (c) c.scrollIntoView({block:'start'}); }, 50); // fixp10 (p22)
    if (A.param() === 'buy' && !buyJump && (buyJump = true)) setTimeout(() => { const c = document.getElementById('ub-visit'); if (!c) return;
      const f = c.querySelector('.ub-vform input, .ub-vform select') || c.querySelector('summary'); try { f.focus({preventScroll:true}); } catch (e){}
      c.scrollIntoView({block:'start'}); }, 50);
  }

  let buyJump = false; window.addEventListener('hashchange', () => { buyJump = false; }); // step 6 comes into view once per visit
  function scanCard(){
    const f = A.scanner ? A.scanner.field(onScan, {placeholder:'Scan or type the ISBN, then Enter', label:'ISBN of the used book'}) : null;
    if (!f){ const inp = h('input',{type:'text', inputmode:'numeric', placeholder:'Type the ISBN, then Enter', 'aria-label':'ISBN of the used book'});
      inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); const x = inp.value.trim(); inp.value = ''; if (x) onScan(x.replace(/[\s-]/g, ''), 'typed', x); } });
      return h('div',{class:'card'}, h('h2',null,'1. Scan the book'), inp); }
    return h('div',{class:'card'}, h('h2',null,'1. Scan the book'), h('div',{class:'row'}, f.input, f.cam), f.box);
  }

  function draftCard(set){
    const d = draft;
    if (d.loading) return h('div',{class:'card'}, h('p',{class:'muted', 'aria-live':'polite'}, 'Looking it up…'));
    const box = h('div',{class:'card', id:'ub-draft'});
    const redraw = () => { if (drawing) return; const cur = document.getElementById('ub-draft'); if (!cur) return A.route(); drawing = true;
      try { if (document.activeElement && cur.contains(document.activeElement)) document.activeElement.blur(); cur.replaceWith(draftCard(set)); } finally { drawing = false; } };
    const title = h('input',{type:'text', value:d.title, 'aria-label':'Title', placeholder:'Title'}); title.addEventListener('input', () => { d.title = title.value; });
    const author = h('input',{type:'text', value:d.author, 'aria-label':'Author', placeholder:'Author'}); author.addEventListener('input', () => { d.author = author.value; });
    const list = h('input',{type:'number', step:'0.01', min:'0', inputmode:'decimal', value:d.list || '', 'aria-label':'New price printed on the book', placeholder:'e.g. 17.99', style:'max-width:8em'});
    // fixp6 (p16): a redraw on change (blur) took away the condition button under the finger, so the first tap did
    // nothing. The price updates in place as it is typed.
    let upd = null;
    list.addEventListener('input', () => { d.list = +list.value || null; d.price = null; if (upd) upd(); });
    box.append(h('h2',null,'2. ' + (d.title || 'This book')), h('p',{class:'small muted'}, 'ISBN ' + d.isbn + (d.from ? ' · found in ' + d.from : ' · not found: type the title')),
      d.newOnHand > 0 ? h('p',{class:'small'}, 'You also have ' + d.newOnHand + ' new on the shelf. The used sticker keeps them apart at the register.') : '',
      // fixw42 (b01): "very rare and worth a lot" made staff think a common manga was treasure. Plain next step instead.
      d.novel ? h('div',{class:'card soft', role:'note'}, h('b',null,'🔎 Not found'), h('p',{class:'small'}, (isOwner() ? 'Shopify, our title list and Open Library have no record of it. ' : '') + (isOwner() ? 'Look it up before you buy (sold listings say what people really pay), then type the title and price below.' : 'No record found. Type the title and price below to price it, or set it aside for the owner.'))) : '',
      h('div',{class:'grid small'}, h('label',null,'Title ', title), h('label',null,'Author ', author), h('label',null,'New price on the back ', list)));
    const chips = h('div',{class:'row', role:'radiogroup', 'aria-label':'Condition'});
    CONDS.forEach(c => chips.append(h('button',{type:'button', class:'btn sm ' + (d.cond === c.id ? '' : 'ghost'), role:'radio', 'aria-checked':String(d.cond === c.id), title:c.d,
      onclick:() => { d.cond = c.id; d.price = null; unNovelAt(d); redraw(); }}, c.t)));
    box.append(h('h3',null,'How does it look?'), chips, d.cond ? h('p',{class:'small muted'}, condOf(d.cond).d) : hint('Tap one. Not sure between two? Pick the lower one: customers are happy when a book is better than its sticker.'));
    if (d.cond){
      const s = suggest(d.list, d.cond, set); if (d.price == null) d.price = s.price;
      const price = h('input',{type:'number', step:'0.01', min:'0', inputmode:'decimal', value:(+d.price).toFixed(2), 'aria-label':'Sticker price', style:'max-width:7em;font-size:1.3rem;font-weight:700'});
      // fixw42 (b01): the cash offer shows in We paid as a hint only (security: a donated or already-owned book must not get
      // a cost nobody paid, which would reach Shopify). A cost is saved only when typed, or when "Use this offer" is tapped.
      const offer = () => offerOf(d.price, creditOnly(set) ? set.offerCredit : set.offerCash); // fixp9 (p22): store credit only: the credit offer
      const offHint = () => { cost.placeholder = offer() > 0 ? offer().toFixed(2) : 'optional'; useOff.hidden = !(offer() > 0); useOff.textContent = 'Use this offer: ' + money(offer()); };
      price.addEventListener('input', () => { d.price = +price.value || 0; offHint(); offSay.textContent = offLine(); });
      const qty = h('input',{type:'number', min:'1', max:'50', step:'1', value:d.qty || 1, 'aria-label':'How many copies like this', style:'max-width:5em'}); qty.addEventListener('input', () => { d.qty = Math.max(1, Math.round(+qty.value || 1)); sumUp(); });
      const cost = h('input',{type:'number', min:'0', step:'0.01', inputmode:'decimal', value:d.cost, placeholder:'optional', 'aria-label':'What we paid for each one', style:'max-width:7em'}); cost.addEventListener('input', () => { d.cost = cost.value; sumUp(); });
      // mabel 021: "We paid $" beside 14 copies said neither each nor total
      const costSum = h('p',{class:'small muted', role:'status'}), sumUp = () => { const n = d.qty || 1, c = +d.cost; costSum.textContent = n > 1 && c > 0 ? n + ' copies at ' + money(c) + ' each is ' + money(r2(c * n)) + ' in all.' : ''; };
      const useOff = h('button',{type:'button', class:'linkbtn small ub-useoffer', onclick:() => { cost.value = d.cost = offer().toFixed(2); sumUp(); }}, '');
      const offLine = () => !(+d.price > 0) ? '' : creditOnly(set) ? 'Buying it? Offer ' + money(offerOf(d.price, set.offerCredit)) + ' in store credit. ' + (tmpSay(set) || 'The owner set buying to store credit only.')
        : 'Buying it? Offer ' + money(offerOf(d.price, set.offerCash)) + ' cash or ' + money(offerOf(d.price, set.offerCredit)) + ' store credit' + (set.tmpOn ? '. ' + tmpSay(set) : set.offerAt ? ' (the owner\'s rule).' : ' (the lesson\'s guide; the owner can change it).');
      const offSay = h('p',{class:'small ub-offer'}, offLine()); offHint();
      sumUp(); const whyEl = h('p',{class:'small muted'}, s.why);
      upd = () => { const s2 = suggest(d.list, d.cond, set); d.price = s2.price; price.value = (+d.price).toFixed(2); whyEl.textContent = s2.why; offHint(); offSay.textContent = offLine(); };
      box.append(h('h3',null,'3. Price'), h('div',{class:'row'}, h('label',null,'Sticker price $ ', price), h('label',null,'Copies ', qty), h('label',{class:'small'},'We paid for each $ ', cost), useOff), costSum,
        whyEl, offSay);
      if (!isMgr() && +d.price > set.staffMax) box.append(h('p',{class:'small'}, '⚠️ Over $' + set.staffMax + ': this one waits for the owner or a manager.'));
      // fixp10 (p23): the count follows the ticks (it said "(1 ticked)" after the only tick came off)
      const lookSum = () => 'Worth a closer look? ' + (d.look.length ? '(' + d.look.length + ' ticked)' : ''), lookS = h('summary',null, lookSum());
      const looksBox = h('details',{class:'small', open:d.look.length ? '' : null}, lookS);
      LOOK.forEach(([k, t]) => { const cb = h('input',{type:'checkbox', checked:d.look.includes(k)}); cb.addEventListener('change', () => { d.look = cb.checked ? d.look.concat(k) : d.look.filter(x => x !== k); lookS.textContent = lookSum();
        if (k === 'novel'){ d.autoNovel = false; const n = box.querySelector('.ub-novelset'); if (n) n.hidden = !cb.checked; } });
        looksBox.append(h('label',{style:'display:block'}, cb, ' ' + t)); });
      const why = h('textarea',{rows:2, 'aria-label':'What made you stop on this one?', placeholder:'What made you stop? e.g. "leather spine, no price anywhere, 1890s?"'}, d.lookWhy || ''); why.addEventListener('input', () => { d.lookWhy = why.value; });
      looksBox.append(h('label',{class:'small', style:'display:block'}, 'What made you stop on this one? ', why));
      looksBox.append(hint('Anything ticked goes to the owner with price-check links, instead of getting a sticker now. Most books have none of these.'));
      // fixp6 (p16): a failed lookup ticked "Nothing turns up" without a word, and the book went to Set aside
      if (d.look.includes('novel')) box.append(h('p',{class:'small msg ub-novelset'}, 'Set aside because the lookup found nothing: untick "Nothing turns up" below to price it.'));
      box.append(looksBox);
      box.append(h('div',{class:'row'}, h('button',{class:'btn', type:'button', onclick:() => add(d, set)}, 'Add to the pile'),
        h('button',{class:'btn quiet', type:'button', onclick:() => { draft = null; A.route(); }}, 'Cancel')));
    }
    return box;
  }

  const unNovelAt = d => { if (d.autoNovel && d.title.trim() && +d.list > 0){ d.look = d.look.filter(k => k !== 'novel'); d.autoNovel = false; } };
  function add(d, set){
    if (!(+d.price > 0)){ toast('Type a price first.', {mood:'thinking'}); return; }
    if (!d.title.trim()){ toast(own() ? 'Type the title, so the sticker can say what it is.' : 'Type the title, so the sticker and Shopify can say what it is.', {mood:'thinking'}); return; }
    unNovelAt(d); // fixp6: typed a title and the price on the back: a normal book
    const look = d.look.length || (!isMgr() && +d.price > set.staffMax);
    const l = {id:d.id, kind:'used', code:usedCode(d.isbn, d.cond), isbn:d.isbn, title:d.title.trim(), author:d.author.trim(), list:d.list, cond:d.cond, price:+(+d.price).toFixed(2),
      qty:d.qty || 1, cost:d.cost === '' ? null : +d.cost, look:d.look.slice(), lookWhy:(d.lookWhy || '').trim().slice(0, 500), novel:!!d.novel, overCap:!isMgr() && +d.price > set.staffMax, status:look ? 'look' : 'pile', by:A.me(), at:new Date().toISOString(), printed:0};
    const same = U().lines.find(x => x.status === 'pile' && x.code === l.code && !x.visit && ownLine(x)); // fixp11: never into a bought or earlier seller's book
    if (same && !look){ same.qty += l.qty; if (same.price !== l.price) toast('Same book, same condition: it keeps one price ($' + same.price.toFixed(2) + ') so the sticker code matches. Change it in the pile if needed.'); }
    else U().lines.unshift(l);
    A.save(); draft = null;
    toast(look ? 'Set aside for the owner to check' : 'Added. Scan the next one.', {mood:look ? 'thinking' : 'happy'});
    A.route();
  }

  // fixp7 (p16): why a book waits for the owner, in words, on every set-aside row
  const asideWhy = l => (l.look || []).map(k => k === 'novel' ? 'the lookup found nothing' : (LOOK.find(x => x[0] === k) || [0, k])[1].split(' (')[0].toLowerCase())
    .concat(l.overCap ? ['over the $' + rulesOf(U().set).staffMax + ' staff can price'] : []).join(', ');
  function lookCard(){
    const box = h('div',{class:'card'}, h('h2',null,'Set aside for a closer look (' + looks().length + ')'),
      hint('Check sold prices first: sold listings say what people really pay. Asking prices on AbeBooks are usually high. Then set the price and put it in the pile.'));
    looks().forEach(l => {
      const price = h('input',{type:'number', step:'0.01', min:'0', value:l.price.toFixed(2), 'aria-label':'Price for ' + l.title, style:'max-width:7em'});
      const verdict = h('input',{type:'text', value:l.verdict || '', 'aria-label':'What it turned out to be', placeholder:'What it turned out to be, and how you could tell'});
      const keep = () => { l.verdict = verdict.value.trim().slice(0, 500); };
      box.append(h('div',{class:'item'}, h('b',null, l.title), h('span',{class:'small'}, [condOf(l.cond).t, asideWhy(l) ? 'set aside: ' + asideWhy(l) : '', 'by ' + (l.by || '?')].filter(Boolean).join(' · ')),
        l.lookWhy ? h('p',{class:'small'}, '“' + l.lookWhy + '”') : '',
        h('div',{class:'row small'}, lookLinks(l).map(([t, u]) => h('a',{href:u, target:'_blank', rel:'noopener'}, t))),
        isMgr() ? h('label',{class:'small', style:'display:block'}, 'What it turned out to be ', verdict) : '',
        isMgr() ? h('div',{class:'row'}, h('label',{class:'small'},'Price $ ', price),
          h('button',{class:'btn sm', type:'button', onclick:() => { keep(); l.price = +price.value || l.price; l.status = 'pile'; l.okBy = A.me(); A.save(); A.route(); }}, 'OK, into the pile'),
          A.intakeFromUsed ? h('button',{class:'btn ghost sm', type:'button', onclick:() => { keep(); l.status = 'kept'; l.verdict = l.verdict || 'Moved to Old and rare books'; A.save(); A.intakeFromUsed(l); }}, '📜 Research it in Old and rare books') : null,
          h('button',{class:'btn ghost sm', type:'button', onclick:() => { keep(); l.status = 'kept'; A.save(); toast('Kept out of the pile. List it on its own (Old and rare books, eBay) if it\'s worth it.'); A.route(); }}, 'Sell it another way')) : null));
    });
    return box;
  }
  // What the owner found out about the odd ones: staff learn what to stop for (siloed know-how, written down).
  function learnedCard(){
    const L = U().lines.filter(l => l.verdict).slice(0, 15); if (!L.length) return null;
    return h('details',{class:'card soft'}, h('summary',null,'What we learned from the odd ones (' + L.length + ')'),
      h('ul',{class:'small'}, L.map(l => h('li',null, h('b',null, l.title), (l.lookWhy ? ' · spotted: ' + l.lookWhy : '') + ' · turned out: ' + l.verdict + (l.status === 'kept' ? ' (sold another way)' : ' (' + money(l.price) + ')')))));
  }

  function pileCard(m){
    const set = rulesOf(m.set), P = pile(), copies = P.reduce((a, l) => a + (+l.qty || 1), 0), total = P.reduce((a, l) => a + l.price * (+l.qty || 1), 0);
    const box = h('div',{class:'card'}, h('h2',null,'The pile: ' + copies + ' book' + (copies === 1 ? '' : 's') + (copies ? ' · ' + money(total) + ' on the shelf' : '')));
    if (!P.length){ box.append(h('p',{class:'muted small'}, 'Nothing waiting. Scan a used book above.')); return box; }
    // fixw42 (b01, b03): the number needed with the seller standing there: the whole pile's offer
    // fixp6 (p16): books already bought (or waiting for the owner's OK) are marked, and the offer is for the rest only
    const vOf = l => l.visit && m.visits.find(x => x.id === l.visit), tagOf = l => { const x = vOf(l); return !x ? '' : x.status === 'ask' && !backOf(x) ? 'waiting for the owner\'s OK' : x.status === 'done' ? 'bought' : ''; };
    const F = P.filter(l => !tagOf(l));
    const offC = F.reduce((a, l) => a + offerOf(l.price, set.offerCash) * (+l.qty || 1), 0), offS = F.reduce((a, l) => a + offerOf(l.price, set.offerCredit) * (+l.qty || 1), 0);
    if (offC > 0 || offS > 0) box.append(h('p',{class:'ub-pileoffer'}, h('b',null,'Offer ' + (creditOnly(set) ? money(offS) + ' in store credit' : money(offC) + ' cash or ' + money(offS) + ' store credit')),
      h('span',{class:'small muted'}, (F.length < P.length ? ' for the ' + bookWord(copiesOf(F)) + ' not bought yet' : ' for the pile') + (set.tmpOn ? '. ' + tmpSay(set) + ' ' : (set.offerAt ? ' (the owner\'s rule)' : ' (the lesson\'s guide)') + '. ')),
      h('a',{class:'small', href:'#/usedin', onclick:e => { e.preventDefault(); const c = document.getElementById('ub-visit'); if (c){ c.open = true; c.scrollIntoView({block:'start'}); } }}, 'Buying them? Record the visit ›')));
    P.forEach(l => box.append(h('div',{class:'item'}, h('b',null, (l.qty > 1 ? l.qty + ' × ' : '') + l.title),
      h('span',{class:'small'}, [tagOf(l), l.kind === 'tier' ? 'price-tier sticker' : (condOf(l.cond) || {}).t, money(l.price), l.code, l.printed ? 'printed' : 'not printed yet'].filter(Boolean).join(' · ')),
      h('button',{class:'linkbtn small', type:'button', onclick:() => { m.lines.splice(m.lines.indexOf(l), 1); A.save(); A.route(); }}, 'Remove'))));
    const lay = h('select',{'aria-label':'Label sheet'}, Object.entries(LAYOUTS).map(([k, L]) => h('option',{value:k, selected:k === set.layout}, L.t)));
    lay.addEventListener('change', () => { set.layout = lay.value; A.save(); });
    const skip = h('input',{type:'number', min:'0', max:'79', step:'1', value:'0', 'aria-label':'Labels already used on this sheet', style:'max-width:4em'});
    const which = h('select',{'aria-label':'Which stickers'}, h('option',{value:'new'}, 'Only ones not printed yet'), h('option',{value:'all'}, 'All in the pile'));
    box.append(h('h3',null,'Print the stickers'), h('div',{class:'grid small'}, h('label',null,'Labels ', lay), h('label',null,'Print ', which), h('label',null,'Skip the first ', skip, ' labels (a sheet you started)')),
      h('div',{class:'row'}, h('button',{class:'btn', type:'button', onclick:() => printStickers(which.value === 'all' ? P : P.filter(l => !l.printed), set.layout, +skip.value || 0)}, '🖨️ Print stickers')),
      hint('Any printer works with the Avery sheets. Use removable labels (Avery 6460) on book covers: they peel off clean. Print one test page on plain paper first and hold it behind a label sheet to check that it lines up.'));
    if (own()){
      box.append(h('h3',null,'On the shelf'), h('p',{class:'small'}, 'Stickers on? Then they leave this pile. Inventory lists them, and Ring up a sale finds them by the sticker.'),
        h('button',{class:'btn', type:'button', onclick:() => { const ids = P.filter(l => tagOf(l) !== 'waiting for the owner\'s OK').map(l => l.id), turn = (a, b) => U().lines.forEach(l => { if (ids.includes(l.id) && l.status === a) l.status = b; });
          turn('pile', 'sent'); A.save(); A.route(); A.undoToast(ids.length + (ids.length === 1 ? ' line is' : ' lines are') + ' on the shelf list.', () => { turn('sent', 'pile'); A.save(); A.route(); }); }}, 'They\'re on the shelf'));
      return box;
    }
    box.append(h('h3',null,'Into Shopify')); // fixp11 (p23): 1, 4, 5 read as skipped steps with no book open
    if (isMgr()){
      box.append(h('div',{class:'row'},
        live() ? h('button',{class:'btn', type:'button', onclick:e => send(e.target)}, 'Send ' + copies + ' to Shopify') : null,
        h('button',{class:'btn ' + (live() ? 'quiet' : ''), type:'button', onclick:() => download('used-books-for-shopify.csv', 'text/csv', toCsv(shopifyCsv(P, A.site().name)))}, 'Download a Shopify import file')),
        hint(live() ? 'Each book and condition becomes one Shopify product, at Point of Sale only, and the copies are added to its count. Press once; a second press never adds twice.' :
          'In Shopify: Products > Import, pick this file. Price-tier stickers are made once with "Create the tier items" below.'));
    } else box.append(h('p',{class:'small'}, 'A manager or the owner sends the pile to Shopify. Stickers can go on now: the code on them is what Shopify will use.'));
    return box;
  }

  function printStickers(lines, layout, skip){
    if (!lines.length){ toast('Everything in the pile is printed already. Pick "All in the pile" to print again.'); return; }
    const sheet = sheetHtml(stickers(lines, A.site().name), layout, skip);
    document.querySelectorAll('.ub-print').forEach(x => x.remove());
    const holder = document.createElement('div'); holder.className = 'ub-print';
    holder.innerHTML = '<style>' + sheet.css + '@media screen{.ub-print{display:none}}@media print{body>*:not(.ub-print){display:none!important}.ub-print{display:block}}</style>' + sheet.html;
    document.body.append(holder);
    const done = () => { lines.forEach(l => { l.printed = (l.printed || 0) + 1; }); A.save(); window.removeEventListener('afterprint', done); setTimeout(() => { holder.remove(); A.route(); }, 50); };
    window.addEventListener('afterprint', done);
    try { window.print(); } catch(e){ done(); }
  }

  async function send(btn){
    const P = pile().filter(l => l.kind !== 'tier'); if (!P.length){ toast('Only price-tier stickers in the pile: they need no Shopify step.'); pile().forEach(l => { l.status = 'sent'; }); A.save(); A.route(); return; }
    const batch = U().batch = U().batch || uid(); A.save();
    btn.disabled = true; btn.textContent = 'Sending…';
    const lines = P.map(l => ({code:l.code, isbn:l.isbn, title:l.title, author:l.author, cond:(condOf(l.cond) || {}).t || 'Used', price:l.price, qty:+l.qty || 1, cost:l.cost}));
    const {data, error} = await A.sb.functions.invoke('shopify-sync', {body:{action:'used-add', batch, lines}});
    let msg = data && data.error;
    if (error && !msg){ try { msg = (await error.context.json()).error; } catch(_){ msg = error.message; } }
    if (msg){ btn.disabled = false; btn.textContent = 'Try again'; if (msg === 'not-connected') A.fixToast({msg:'Shopify is not connected yet.', fix:'#/shopify', fixText:'Connect Shopify'}); else A.fnToast('shopify-sync', error, {error:msg}); return; }
    const res = data.lines || [], okCodes = new Set(res.filter(x => x.ok).map(x => x.code));
    pile().forEach(l => { if (l.kind === 'tier' || okCodes.has(l.code)){ l.status = 'sent'; l.sentAt = new Date().toISOString(); } });
    if (res.every(x => x.ok)) U().batch = null;
    A.save();
    const bad = res.filter(x => !x.ok);
    toast(bad.length ? (res.length - bad.length) + ' in Shopify; ' + bad.length + ' not: ' + bad[0].note : 'All ' + res.length + ' in Shopify at ' + (data.location || 'your store') + '.', {mood:bad.length ? 'worried' : 'celebrating'});
    A.route();
  }

  // mabel 021-023: "14 mixed paperbacks, $12": a bag with no titles worth typing. One line: how many, what was paid for
  // all of them, the sticker price. The stickers are the price-tier ones, so the register rings them up the same way.
  function lotCard(m){
    const q = h('input',{type:'number', min:'1', max:'300', step:'1', inputmode:'numeric', 'aria-label':'How many in the lot', style:'max-width:5em'}), t = h('input',{type:'text', maxlength:'80', placeholder:'Mixed paperbacks', 'aria-label':'What they are'}),
      paid = h('input',{type:'number', min:'0', step:'0.01', inputmode:'decimal', placeholder:'optional', 'aria-label':'What we paid for all of them', style:'max-width:7em'}), price = h('input',{type:'number', min:'0', step:'0.01', inputmode:'decimal', 'aria-label':'Price for each in the lot', style:'max-width:7em'}), say = h('p',{class:'small muted', role:'status'});
    const upd = () => { const n = Math.round(+q.value) || 0; say.textContent = n > 0 && +paid.value > 0 ? 'That is about ' + money(r2(paid.value / n)) + ' each.' : ''; }; [q, paid].forEach(x => x.addEventListener('input', upd));
    return h('details',{class:'card ub-lotadd'}, h('summary',null, h('b',null,'A mixed lot, no titles')), h('p',{class:'small muted'}, 'For example, 14 mixed paperbacks for $12. They go in the pile as one line.'),
      h('div',{class:'grid small'}, h('label',null,'How many ', q), h('label',null,'What they are ', t), h('label',null,'We paid for all of them $ ', paid), h('label',null,'Sticker price for each $ ', price)), say,
      h('button',{class:'btn sm', type:'button', onclick:() => { const n = Math.min(300, Math.round(+q.value) || 0), p = r2(price.value);
        if (!(n > 0)) return toast('Type how many there are.', {mood:'thinking'}); if (!(p > 0)) return toast('Type the sticker price for each.', {mood:'thinking'});
        m.lines.unshift({id:uid(), kind:'tier', code:tierCode(p), title:t.value.trim() || 'Mixed paperbacks', price:p, qty:n, cost:paid.value === '' ? null : r2(paid.value / n), status:!isMgr() && p > rulesOf(m.set).staffMax ? 'look' : 'pile', overCap:!isMgr() && p > rulesOf(m.set).staffMax, by:A.me(), at:new Date().toISOString(), printed:0});
        A.save(); toast(n + ' added to the pile.'); A.route(); }}, 'Add the lot to the pile'));
  }
  function tierCard(m){
    const set = m.set;
    const pick = h('select',{'aria-label':'Tier price'}, set.tiers.map(p => h('option',{value:p}, 'Used book $' + p)));
    const n = h('input',{type:'number', min:'1', max:'300', value:'10', 'aria-label':'How many stickers', style:'max-width:5em'});
    const box = h('details',{class:'card'}, h('summary',null, h('b',null,'No barcode? Price-tier stickers')),
      // fixp10 (p23): book-club editions only when What we don't buy doesn't list them (the two said opposite things)
      hint('Old books' + (noBuyList().some(t => /book.?club/i.test(t)) ? '' : ', book-club editions') + ' and anything without an ISBN get a sticker for its price: "Used book $4". At the register it rings up as a $4 used book. Shopify sells it without counting each one, which keeps it simple.'),
      h('div',{class:'row'}, h('label',null,'Sticker ', pick), h('label',null,'How many ', n),
        h('button',{class:'btn sm', type:'button', onclick:() => { const p = +pick.value, q = Math.max(1, Math.min(300, Math.round(+n.value || 1)));
          const code = tierCode(p), same = m.lines.find(x => x.status === 'pile' && x.code === code && !x.visit && ownLine(x));
          if (same) same.qty += q; else m.lines.unshift({id:uid(), kind:'tier', code, title:'Used book $' + p, price:p, qty:q, status:'pile', by:A.me(), at:new Date().toISOString(), printed:0});
          A.save(); toast(q + ' × $' + p + ' stickers added to the pile'); A.route(); }}, 'Add to the pile')));
    if (isMgr() && live()) box.append(h('div',{class:'row'}, h('button',{class:'btn quiet sm', type:'button', onclick:async e => {
      e.target.disabled = true; const {data, error} = await A.sb.functions.invoke('shopify-sync', {body:{action:'used-tiers', tiers:set.tiers}});
      if (error || (data && data.error)){ e.target.disabled = false; A.fnToast('shopify-sync', error, data); return; }
      toast((data.made || 0) + ' tier items made in Shopify' + (data.had ? ', ' + data.had + ' were there already' : '')); }}, 'Create the tier items in Shopify (once)')));
    return box;
  }

  function settingsCard(m){
    const set = m.set;
    const box = h('details',{class:'card soft ub-settings', open:A.param() === 'rules' ? '' : null}, h('summary',null,'Pricing rules (managers and owner)'),
      hint('Each condition is a share of the new price. Many used bookstores sell at a third to a half of cover; set what works for your shelves.'));
    const g = h('div',{class:'grid small'});
    CONDS.forEach(c => { const i = h('input',{type:'number', min:'0', max:'100', step:'1', value:Math.round(set.pct[c.id] * 100), 'aria-label':c.t + ' percent of new price', style:'max-width:5em'});
      i.addEventListener('change', () => { set.pct[c.id] = Math.max(0, Math.min(100, +i.value || 0)) / 100; A.save(); }); g.append(h('label',null, c.t + ' ', i, ' %')); });
    const floor = h('input',{type:'number', min:'0', step:'0.5', value:set.floor, 'aria-label':'Lowest price', style:'max-width:5em'}); floor.addEventListener('change', () => { set.floor = +floor.value || 0; A.save(); });
    const guess = h('input',{type:'number', min:'0', step:'1', value:set.guess, 'aria-label':'Typical new price when unknown', style:'max-width:5em'}); guess.addEventListener('change', () => { set.guess = +guess.value || 0; A.save(); });
    const cap = h('input',{type:'number', min:'0', step:'1', value:set.staffMax, 'aria-label':'Staff can price up to', style:'max-width:5em'}); cap.addEventListener('change', () => { set.staffMax = +cap.value || 0; A.save(); });
    const rnd = h('select',{'aria-label':'Rounding'}, [['whole','Whole dollars ($6)'],['half','Half dollars ($5.50)'],['99','.99 endings ($5.99)']].map(([k, t]) => h('option',{value:k, selected:set.round === k}, t)));
    rnd.addEventListener('change', () => { set.round = rnd.value; A.save(); });
    const tiers = h('input',{type:'text', value:set.tiers.join(', '), 'aria-label':'Tier prices', style:'max-width:16em'});
    tiers.addEventListener('change', () => { const t = tiers.value.split(/[,\s]+/).map(Number).filter(x => x > 0 && x < 1000); if (t.length){ set.tiers = Array.from(new Set(t)).sort((a, b) => a - b); A.save(); } });
    // fixw42 (b01): what to offer a seller is the owner's call; until saved it is the lesson's guide
    const offBox = (k, t) => { const i = h('input',{type:'number', min:'0', max:'100', step:'1', value:Math.round(set[k] * 100), disabled:!isOwner(), 'aria-label':t + ': percent of our price', style:'max-width:5em'});
      i.addEventListener('change', () => { set[k] = Math.max(0, Math.min(100, +i.value || 0)) / 100; set.offerAt = new Date().toISOString(); A.save(); toast(t + ': ' + Math.round(set[k] * 100) + '% of our price ✓'); });
      return h('label',null, t + ': ', i, ' % of our price'); };
    g.append(offBox('offerCash', 'Offer in cash'), offBox('offerCredit', 'Offer in store credit'));
    // fixf1: the cash a buyer may pay one seller without asking, the owner's call (one limit for staff and managers,
    // like the refund limit); until saved it is a starter
    const buy = h('input',{type:'number', min:'0', step:'1', value:set.buyMax, disabled:!isOwner(), 'aria-label':'Cash anyone but the owner may pay per visit', style:'max-width:5em'});
    buy.addEventListener('change', () => { set.buyMax = Math.max(0, Math.round(+buy.value || 0)); set.buyAt = new Date().toISOString(); A.save(); toast('Cash per visit without asking: ' + money(set.buyMax) + ' ✓'); });
    const day = h('input',{type:'number', min:'0', step:'1', value:dayMaxOf(set), disabled:!isOwner(), 'aria-label':'Cash one person may pay in a day', style:'max-width:5em'});
    day.addEventListener('change', () => { set.dayMax = Math.max(0, Math.round(+day.value || 0)); set.dayAt = new Date().toISOString(); A.save(); toast('Cash a day without asking: ' + money(dayMaxOf(set)) + ' ✓'); });
    g.append(h('label',null,'Staff and managers may pay up to $ ', buy, ' cash per visit'), h('label',null,'and up to $ ', day, ' a day each'));
    g.append(h('label',null,'Lowest price $ ', floor), h('label',null,'Unknown new price: assume $ ', guess), h('label',null,'Staff can price up to $ ', cap), h('label',null,'Round to ', rnd), h('label',null,'Tier prices ', tiers));
    box.append(g, h('p',{class:'small muted'}, (set.offerAt ? 'Offers: the owner\'s numbers.' : 'Offers: starting guess from the lesson\'s guide (cash about a quarter of our price, store credit 20-50% more).' + (isOwner() ? ' Change them to your own.' : ' The owner sets these.')) +
      (set.buyAt ? '' : ' Cash per visit: starter limit' + (isOwner() ? '; set your own.' : '; the owner sets it.'))), tmpBox(set));
    return box;
  }
  // fixp10 (p22): the dates were typed twice (rules, then an event) and could drift. From the saved rules: plan the event with
  // the same name and days (Events fills the form in), or open the one already planned.
  function evLink(set){
    const t = set.tmp; if (!t || t.to < today() || !A.viewOn || !A.viewOn('events')) return '';
    const ev = (S().events || []).find(x => x && x.site === S().site && x.plan && x.kind === 'sale' && x.date === t.from);
    if (ev) return h('p',{class:'small ub-tmpev'}, h('a',{href:'#/events/' + ev.id}, 'Planned as an event: ' + ev.title + ' ›'));
    const bits = tmpBits(rulesAt(set, t)), note = bits.length ? bits.join(', ').replace(/^./, c => c.toUpperCase()) + '.' : '';
    return h('p',{class:'small ub-tmpev'}, h('a',{href:'#/events/plan', onclick:() => { A.evPre = {title:t.name || 'Trade-in week', kind:'sale', date:t.from, endDate:t.to > t.from ? t.to : '', note, at:Date.now()}; }},
      'Plan it as an event and tell the team ›'));
  }
  // fixp9 (p22): "For a set time": a trade-in week's rules with a first and last day, back to the usual by themselves after.
  // The owner's call, like the cash limits (the database keeps set.tmp the owner's).
  function tmpBox(set){
    // fixp10 (p22): from a sale event ("Change buying rules for these days ›"): its name and days fill the boxes until saved
    const pre = A.param() === 'rules' && A.ubTmpPre && Date.now() - A.ubTmpPre.at < 30 * 6e4 ? A.ubTmpPre : null;
    const t = pre ? Object.assign({}, set.tmp || {}, {name:pre.name, from:pre.from, to:pre.to}) : set.tmp || {}, own = isOwner(), e = rulesOf(set), pct = x => x == null ? '' : String(Math.round(x * 100));
    const box = h('details',{class:'ub-tmpset', open:set.tmp || pre ? '' : null}, h('summary',null,'For a set time (a trade-in week, a sale)'));
    const inp = (k, lab, more) => h('input', Object.assign({name:k, 'aria-label':lab, disabled:!own, value:t[k] == null ? '' : t[k]}, more));
    const name = inp('name', 'Name of the special rules', {type:'text', maxlength:'40', placeholder:'Trade-in week'}), from = inp('from', 'First day', {type:'date'}), to = inp('to', 'Last day', {type:'date'});
    const num = (k, lab) => inp(k, lab, {type:'number', min:'0', step:'1', value:k === 'credit' ? pct(t.credit) : t[k] == null ? '' : t[k], placeholder:'usual', style:'max-width:5em'});
    const cr = num('credit', 'Store credit, percent of our price'), bm = num('buyMax', 'Cash per visit'), dm = num('dayMax', 'Cash a day each'), sm = num('staffMax', 'Staff can price up to');
    const when = set.tmp ? (e.tmpOn ? 'On now: ' + tmpSay(e) : t.to < today() ? 'Ended ' + shortDay(t.to) + '. The usual rules are back.' : 'Starts ' + shortDay(t.from) + ', ends ' + shortDay(t.to) + '.') : '';
    const save = () => {
      if (!from.value || !to.value) return toast('Pick the first and the last day.', {mood:'thinking'});
      if (to.value < from.value) return toast('The last day is before the first day.', {mood:'thinking'});
      const v = i => i.value.trim() === '' ? null : Math.max(0, Math.round(+i.value || 0));
      const x = {name:name.value.trim().slice(0, 40), from:from.value, to:to.value, by:A.me(), at:new Date().toISOString()};
      if (v(cr) != null) x.credit = Math.min(100, v(cr)) / 100; [['buyMax', bm], ['dayMax', dm], ['staffMax', sm]].forEach(([k, i]) => { if (v(i) != null) x[k] = v(i); });
      U().set.tmp = x; A.ubTmpPre = null; A.save(); toast('Saved: ' + (x.name || 'special rules') + ', ' + shortDay(x.from) + ' to ' + shortDay(x.to) + '. The usual rules come back by themselves after ✓'); A.route(); };
    box.append(hint('Blank boxes keep the usual rule. After the last day the usual rules are back by themselves. Staff see the rule in force when someone sells books. Cash $0 a visit and a day = store credit only. A day limit of $0 or blank means twice the visit limit, not no cash.'),
      pre ? h('p',{class:'small msg ub-tmppre'}, 'Days from the event "' + pre.name + '": check them' + (own ? ', then Save these dates.' : '. The owner saves them.')) : '',
      when ? h('p',{class:'small ub-tmpwhen'}, when) : '', set.tmp && !pre ? evLink(set) : '',
      h('div',{class:'grid small'}, h('label',null,'Name ', name), h('label',null,'First day ', from), h('label',null,'Last day ', to),
        h('label',null,'Store credit: ', cr, ' % of our price'), h('label',null,'Cash per visit $ ', bm), h('label',null,'Cash a day each $ ', dm), h('label',null,'Staff can price up to $ ', sm)),
      own ? h('div',{class:'row'}, h('button',{class:'btn sm', type:'button', onclick:save}, 'Save these dates'),
        set.tmp ? h('button',{class:'btn ghost sm', type:'button', onclick:() => { const was = set.tmp; delete U().set.tmp; A.save(); A.route();
          A.undoToast('Ended: the usual buying rules are back.', () => { U().set.tmp = was; A.save(); A.route(); }); }}, e.tmpOn ? 'End it now' : 'Remove') : null)
        : h('p',{class:'small muted'}, 'The owner sets these.'));
    return box;
  }

  // ---------- buying from the public: the seller's visit (fixf1) ----------
  // One visit = one seller and the books taken from them: who sold, the day, who bought, how many were looked at and taken,
  // and the deal (cash, store credit or a donation). Saved with it: each book's cost (its share of what was paid), the cash
  // in Expenses (Inventory purchases) and on the drawer's Paid out list, and store credit as owed.
  // Privacy: the seller's name and phone and the money sit under "cost". The database leaves every "cost" out of what a
  // Front desk login reads of this area (supabase/secure.sql, mask_keys) and puts it back when they save, so a Front desk
  // phone never holds other people's payouts or sellers. Screens show Front desk only their own visits, without totals.
  const r2 = n => Math.round(n * 100) / 100;
  const whoKey = () => { const kw = A.whoNow && A.whoNow(); return kw ? 'id:' + kw.id : A.me(); };
  // fixp7 (p16): one draft per person (typed boxes came back blank when the draft was started over)
  let vds = {}; // the visit being typed, for the person typing it (gone on a lock, like other drafts on staff screens)
  document.addEventListener('ss-lock', () => { vds = {}; });
  const today = () => A.isoDay(new Date());
  // fixp10 (p23): a reload, a locked phone or the app closing wiped the seller. The visit being typed is kept on this
  // device too, by person (the tapped-in person's id on the store tablet), for 8 hours, and comes back with "Your unsent
  // visit is back". Saving it clears it; signing out clears every ss- key (sync.js).
  const VDK = k => 'ss-ubvisit:' + k, BACKK = k => 'ss-ubvisit-back:' + k;
  const jget = (k, n) => { try { const x = JSON.parse(localStorage.getItem(k) || 'null'); return x && Date.now() - (x.kept || 0) < (n || 8 * 36e5) ? x : null; } catch (e){ return null; } };
  const jset = (k, x) => { try { if (x) localStorage.setItem(k, JSON.stringify(Object.assign({}, x, {kept:Date.now()}))); else localStorage.removeItem(k); } catch (e){} };
  // A seller's name and phone don't stay on the device past that, also when that person never opens this screen again:
  // looked at when the app opens and each time someone locks or switches.
  const vdSweep = () => { try { A.storeKeys(localStorage).forEach(k => {
    if (/^ss-ubvisit:/.test(k)){ if (!jget(k)) localStorage.removeItem(k); return; }
    if (!/^ss-ubvisit-back:/.test(k)) return;
    const x = JSON.parse(localStorage.getItem(k) || '{}') || {}, n = Object.keys(x).length; delete x.kept;
    Object.keys(x).forEach(i => { if (!x[i] || Date.now() - (x[i].sentAt || 0) > 2 * 864e5) delete x[i]; });
    if (!Object.keys(x).length) localStorage.removeItem(k); else if (Object.keys(x).length < n - 1) jset(k, x); }); } catch (e){} };
  vdSweep(); document.addEventListener('ss-lock', vdSweep);
  const vdNew = k => ({who:k, seller:'', phone:'', day:today(), brought:'', deal:'cash', amt:'', from:'drawer', pick:{}, hb:[]});
  const hbN = d => (d.hb || []).length; // handed back: one entry per book, {r: the reason, l: the scanned book's id if it was one}
  const vdTyped = d => !!(d.seller || d.phone || d.brought || d.amt || hbN(d) || d.dealSet);
  const vdKeep = d => jset(VDK(d.who), vdTyped(d) ? Object.assign({}, d, {back:false}) : null);
  const VD = () => { const k = whoKey(); if (vds[k]) return vds[k]; const x = jget(VDK(k));
    return vds[k] = x && vdTyped(x) ? Object.assign(vdNew(k), x, {who:k, back:true}) : vdNew(k); };
  const openLines = () => U().lines.filter(l => (l.status === 'pile' || l.status === 'look') && !l.visit);
  // fixp11 (p23 PAYING-BLOCKER): a book handed back stayed in the pile, ticked for the next seller. The books of the visit
  // being typed are the ones this person priced today since their last saved visit; saving clears every one not bought
  // (handed back), unless "Keep in the pile". Older books and other people's wait unticked under "Already in the pile".
  const visNow = () => { const s = S(); return (((s.usedin || {})[s.site] || {}).visits) || []; }; // read as it is (no U() while drawing)
  const lastSaved = () => visNow().filter(x => mine(x) && !backOf(x) && x.at && A.isoDay(new Date(x.at)) === today()).reduce((a, x) => x.at > a ? x.at : a, '');
  const byMe = l => A.samePerson ? A.samePerson(l.by || '', A.me()) : l.by === A.me();
  const ownLine = (l, since) => !!l.at && A.isoDay(new Date(l.at)) === today() && byMe(l) && l.at > (since == null ? lastSaved() : since);
  const picked = l => { const d = VD(), p = d.pick[l.id]; return p != null ? p : !(d.keep || {})[l.id] && ownLine(l); };
  const copiesOf = L => L.reduce((a, l) => a + (+l.qty || 1), 0);
  const stickerOf = L => r2(L.reduce((a, l) => a + (+l.price || 0) * (+l.qty || 1), 0));
  const bookWord = n => n + ' book' + (n === 1 ? '' : 's');
  const mine = x => A.samePerson ? A.samePerson(x.by || '', A.me()) : x.by === A.me();
  // Security read (Jan 1): small visits one after another got round the per-visit limit. One person's cash buys in a day
  // have a limit too (starter: twice the visit limit; the owner can change it). The database checks both (usedin_keep).
  const dayMaxOf = set => +set.dayMax > 0 ? +set.dayMax : 2 * (+set.buyMax || 0);
  // fixp9 (p22): the owner's rules "For a set time" (set.tmp {name, from, to, credit, buyMax, dayMax, staffMax}; a blank box keeps
  // the usual rule). From the first day to the last one they are the rules; the day after, the usual ones are back by themselves.
  // The database uses the same cash limits while they are on (usedin_keep).
  const tmpOn = set => { const t = set && set.tmp; return t && t.from && t.to && t.from <= today() && today() <= t.to ? t : null; };
  const rulesOf = set => rulesAt(set, tmpOn(set));
  const rulesAt = (set, t) => { if (!t) return set; const e = Object.assign({}, set, {tmpOn:t});
    if (t.credit != null) e.offerCredit = t.credit; if (t.staffMax != null) e.staffMax = t.staffMax;
    if (t.buyMax != null){ e.buyMax = t.buyMax; e.dayMax = t.dayMax != null ? t.dayMax : 0; } else if (t.dayMax != null) e.dayMax = t.dayMax;
    return e; };
  // fixp9 (p22): cash per visit and per day both $0 is store credit only: no cash offer, credit first, Cash greyed (the owner can still pay cash)
  const creditOnly = set => !(+set.buyMax > 0) && !(dayMaxOf(set) > 0);
  const shortDay = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric'});
  // "Trade-in week until Jan 17: store credit only, 50% of sticker"
  const tmpBits = e => { const t = e.tmpOn; return !t ? [] : [creditOnly(e) ? 'store credit only' : t.buyMax != null || t.dayMax != null ? 'cash up to ' + money(+e.buyMax || 0) + ' a visit, ' + money(dayMaxOf(e)) + ' a day' : '',
      t.credit != null ? Math.round(t.credit * 100) + '% of sticker' + (creditOnly(e) ? '' : ' in store credit') : '', t.staffMax != null ? 'staff price up to ' + money(t.staffMax) : ''].filter(Boolean); };
  const tmpSay = e => { const t = e.tmpOn; if (!t) return ''; const bits = tmpBits(e);
    return (t.name || 'Special buying rules') + ' until ' + shortDay(t.to) + (bits.length ? ': ' + bits.join(', ') : '') + '.'; };
  // fixp10 (p23): the words for a seller who wants cash, at the deal
  // fixp11 (p23): and when cash comes back, and that they may take the books home
  const thisWeek = e => e.tmpOn && e.tmpOn.to <= A.addDays(today(), 6);
  const sellerSay = (e, usual) => creditOnly(e) ? (thisWeek(e) ? 'This week' : e.tmpOn ? 'Until ' + shortDay(e.tmpOn.to) : 'Right now') + ' we\'re paying store credit only: ' + Math.round((+e.offerCredit || 0) * 100) + '% of our price.'
      + (e.tmpOn && usual && !creditOnly(usual) ? ' Cash buying is back ' + shortDay(A.addDays(e.tmpOn.to, 1)) + '.' : '') + ' You\'re welcome to take them home.'
    : +e.buyMax > 0 ? 'Today we pay up to ' + money(e.buyMax) + ' cash a visit; more needs the owner\'s OK.' : 'Cash buys need the owner\'s OK first. Store credit we can do right now. You\'re welcome to take them home.';
  // fixp11 (p23): a tap on the greyed Cash said nothing
  const cashOffSay = e => 'Cash is off' + (thisWeek(e) ? ' this week' : '') + ': the owner set store credit only' + (e.tmpOn ? ' until ' + shortDay(e.tmpOn.to) : '') + '.';
  // this device's cash buys today by visit id: a Front desk login doesn't get the amounts back from the database
  const cashMem = () => { try { const c = JSON.parse(localStorage.getItem('ss-ubcash') || 'null'); return c && c.day === today() ? c : {day:today(), v:{}}; } catch (e){ return {day:today(), v:{}}; } };
  const cashNote = v => { const c = cashMem(); c.v[v.id] = +v.cost.cash; try { localStorage.setItem('ss-ubcash', JSON.stringify(c)); } catch (e){} };
  const paidToday = m => { const c = cashMem().v; return r2(m.visits.filter(x => mine(x) && x.deal === 'cash' && x.status === 'done' && x.at && A.isoDay(new Date(x.at)) === today())
    .reduce((a, x) => a + (x.cost && x.cost.cash != null ? +x.cost.cash : +c[x.id] || 0), 0)); };
  const limSay = set => creditOnly(set) ? 'The owner set buying to store credit only.' : !(+set.buyMax > 0) ? 'The owner set no cash limit, so any cash buy asks the owner first.'
    : 'Up to ' + money(set.buyMax) + ' cash per visit is yours to pay' + (set.buyAt || set.dayAt ? ' (the owner set this).' : ' (starter limit; the owner can change it).') + ' Up to ' + money(dayMaxOf(set)) + ' a day in all.';
  // '' (yours to pay), 'visit' (over the visit limit) or 'day' (over the day limit)
  const overLim = (set, d, amt, m) => d.deal !== 'cash' || isOwner() ? '' : amt > (+set.buyMax || 0) ? 'visit' : amt > 0 && paidToday(m) + amt > dayMaxOf(set) + 0.004 ? 'day' : '';
  // Store credit over the new-card limit (gift.js) waits for a manager's or the owner's PIN, like a new gift card
  const credTop = () => A.giftNewMax ? A.giftNewMax() : 200;
  const credPin = (d, amt) => d.deal === 'credit' && amt > credTop() && (RANK[S().tier] || 1) < 3;
  // fixp6 (p16): cash from the drawer only for someone the drawer screen lets take cash (cash training, till.js)
  const cashOk = () => !A.tillCashOk || A.tillCashOk();
  // fixp6 (p16): a buy waiting for the owner can be taken back until answered. The visit itself stays as written (the
  // database keeps every visit); m.back marks it, its books go back in the pile and the owner's ask is withdrawn.
  // fixp11 (p23): a visit that paid nothing (handed back, or a donation) can be taken back too, by who saved it, the same day
  const noMoney = x => x.deal === 'none' || x.deal === 'donation';
  const bkMap = () => { const s = S(); return (((s.usedin || {})[s.site] || {}).back) || {}; };
  const backOf = x => !!x && !!bkMap()[x.id] && (x.status === 'ask' || x.status === 'done' && noMoney(x)); // a paid buy always shows as paid
  const waiting = x => x.status === 'ask' && !backOf(x);
  const todays = x => !!x.at && A.isoDay(new Date(x.at)) === today();
  const canBack = x => !!x && !backOf(x) && (waiting(x) || x.status === 'done' && noMoney(x) && mine(x) && todays(x)
    && !(S().usedin[S().site].lines || []).some(l => l.visit === x.id && l.status === 'sent')); // not once it is in Shopify
  function takeBack(x){
    const m = U(), at = new Date().toISOString(); if (!canBack(x)) return;
    const ask = x.status === 'ask'; let n = 0;
    m.back = m.back || {}; m.back[x.id] = {at, by:A.me()};
    m.lines.forEach(l => { if (l.visit !== x.id) return; delete l.visit; n += +l.qty || 1;
      if (l.status === 'back'){ l.status = l.stWas || 'pile'; delete l.hbWhy; }
      if (l.donated){ delete l.donated; l.cost = l.costWas != null ? l.costWas : null; }
      delete l.stWas; delete l.costWas; });
    const a = ask && A.knowAsksAbout ? A.knowAsksAbout(y => y.ubv === x.id)[0] : null; if (a){ a.back = at; if (!a.done) a.done = 'back'; }
    // fixp10 (p23): the seller, the deal and the ticks come back into the form (they were wiped), unless another visit is being typed
    const k = whoKey(), cur = VD(), keep = jget(BACKK(k), 7 * 864e5) || {}, was = keep[x.id], c = x.cost || {}, put = !vdTyped(cur);
    if (put){ vds[k] = Object.assign(vdNew(k), was || {seller:c.seller || '', phone:c.phone || '', day:x.day || today(), brought:x.brought ? String(x.brought) : '', deal:x.deal || 'cash',
      amt:String(+c.cash || +c.credit || ''), from:c.from || 'drawer'}, {who:k, back:false, dealSet:true}); (x.lines || []).forEach(id => { vds[k].pick[id] = true; }); vdKeep(vds[k]); }
    delete keep[x.id]; jset(BACKK(k), Object.keys(keep).filter(i => i !== 'kept').length ? keep : null);
    A.save(); toast('Taken back. ' + (n ? 'The ' + bookWord(n) + (n === 1 ? ' is' : ' are') + ' back in the pile' + (ask ? ', and the owner\'s ask is withdrawn.' : '.') : ask ? 'The owner\'s ask is withdrawn.' : 'The visit no longer counts.')
      + (put ? ' The seller and the deal are back in the form' + (A.param() === 'visits' ? ' on Price used books.' : ' below.') : '')); A.route();
  }
  // fixp6 (p16): what we don't buy. The owner's or a manager's list (set.noBuy); until they save one, a starter.
  // fixp7 (p16): each with a short reason ("Item: reason", one per line), so staff can say why to the seller
  const NO_BUY = ['Book club editions: cheap paper, hard to resell', 'Water damage or mold: mold spreads to other books', 'Old textbooks: new editions every year',
    'Encyclopedias: nobody buys them used', 'Ex-library books: stamps and stickers, low resale'];
  const noBuyLi = t => { const i = t.indexOf(':'), k = (i > 0 ? t.slice(0, i) : t).trim(), own = i > 0 ? t.slice(i + 1).trim() : '';
    const why = own || ((NO_BUY.find(x => x.toLowerCase().startsWith(k.toLowerCase() + ':')) || '').split(': ')[1] || ''); // an older list without reasons
    return h('li',null, h('b',null, k), why ? ': ' + why : ''); };
  function noBuyEl(){
    const set = U().set, own = Array.isArray(set.noBuy), L = own ? set.noBuy : NO_BUY;
    const box = h('div',{class:'card soft ub-nobuy'}, h('b',null,'What we don\'t buy'), L.length ? h('ul',{class:'small'}, L.map(noBuyLi)) : h('p',{class:'small muted'}, 'Nothing listed.'),
      own ? null : h('p',{class:'small muted'}, isOwner() ? 'This is a starter list. Tap Use this list to make it yours, or change it.' : 'Starter list: the owner hasn\'t confirmed it yet.'));
    if (!isMgr()) return box;
    const ta = h('textarea',{rows:5, 'aria-label':'What we don\'t buy, one per line'}, L.join('\n'));
    const keep = () => { set.noBuy = ta.value.split('\n').map(t => t.trim().slice(0, 120)).filter(Boolean).slice(0, 15); set.noBuyAt = new Date().toISOString(); set.noBuyBy = A.me(); A.save(); toast('Saved: what we don\'t buy ✓'); A.route(); };
    box.append(own ? null : h('button',{class:'btn sm ub-nobuyok', type:'button', onclick:() => { ta.value = NO_BUY.join('\n'); keep(); }}, 'Use this list'),
      h('details',{class:'small'}, h('summary',null,'Change the list'), h('p',{class:'small muted'}, 'One per line. Add the reason after a colon, like "Old textbooks: new editions every year".'), ta, h('button',{class:'btn sm', type:'button', onclick:keep}, 'Save the list')));
    return box;
  }
  A.usedNoBuyEl = () => h('div',null, noBuyEl(), h('p',null, h('a',{class:'btn ghost sm', href:'#/usedin/buy'}, 'Someone\'s selling us books ›'))); // Need a decision? (away.js)
  // fixp6 (p16): the buying lesson said staff make no offers while this screen lets them buy up to the owner's limit
  A.lessonParts = A.lessonParts || {};
  A.lessonParts.buyused = tier => { if ((RANK[tier] || 1) >= 3) return null; const set = rulesOf(U().set), lim = +set.buyMax || 0;
    return 'Check the books against What we don\'t buy, then price the ones we want on Price used books. ' + (creditOnly(set) ? 'The owner set buying to store credit only: no cash.' : lim > 0 ? 'You can buy up to ' + money(lim) + ' a visit on your own (' + money(dayMaxOf(set)) + ' a day); over that it goes to the owner.' : 'Every cash buy goes to the owner first.') + (creditOnly(set) ? '' : ' Store credit works too.'); };

  // read as it is: U() makes a new set object, and a box drawn before would then save into the old one
  const noBuyList = () => { const s = S(), nb = ((((s.usedin || {})[s.site] || {}).set) || {}).noBuy; return Array.isArray(nb) ? nb : NO_BUY; };
  // fixp10 (p23): books we don't take, with the reason. The reasons are What we don't buy (one tap each) plus Other.
  // Saved on the visit as a count and reasons, no titles: {n, why:{reason: count}}.
  const hbWhys = () => noBuyList().map(t => (t.indexOf(':') > 0 ? t.slice(0, t.indexOf(':')) : t).trim()).filter(Boolean).slice(0, 10);
  const hbOf = d => { const why = {}; (d.hb || []).forEach(x => { why[x.r] = (why[x.r] || 0) + 1; }); return {n:hbN(d), why}; };
  // "Handed back 6: 4 water damage or mold, 2 book club editions"
  const hbSay = hb => !hb || !(+hb.n > 0) ? '' : 'Handed back ' + hb.n + ': ' + Object.entries(hb.why || {}).sort((a, b) => b[1] - a[1]).map(([r, n]) => n + ' ' + r.toLowerCase()).join(', ');
  function hbBox(d, L, changed){
    const box = h('div',{class:'ub-hb'}), other = h('input',{type:'text', maxlength:'40', 'aria-label':'Other reason', placeholder:'e.g. smells of smoke', style:'max-width:13em'});
    box.draw = () => {
      const f = d.hbFor && L.find(l => l.id === d.hbFor), hb = hbOf(d);
      const tap = r => { r = String(r || '').trim().slice(0, 40); if (!r) return; d.hb = (d.hb || []).concat(f ? {r, l:f.id} : {r}); d.hbFor = ''; if (f) d.pick[f.id] = false; changed(); box.draw(); };
      box.replaceChildren(h('h3',null, f ? 'Why hand back ' + f.title + '?' : 'Handing books back?'),
        hint(f ? 'Tap the reason.' : 'Tap a reason for each book you don\'t take. No titles needed: the owner sees how many and why.'),
        h('div',{class:'row ub-hbchips', role:'group', 'aria-label':'Why we handed it back'}, hbWhys().map(r => h('button',{type:'button', class:'btn sm ghost', onclick:() => tap(r)}, r + (hb.why[r] ? ' (' + hb.why[r] + ')' : '')))),
        h('div',{class:'row small'}, h('label',null,'Other: ', other), h('button',{type:'button', class:'btn sm ghost', onclick:() => { tap(other.value); other.value = ''; }}, 'Add')),
        hb.n ? h('p',{class:'small ub-hbsay', role:'status'}, hbSay(hb) + '. ', h('button',{type:'button', class:'linkbtn small', onclick:() => { const x = d.hb.pop(); if (x && x.l) delete d.pick[x.l]; changed(); box.draw(); }}, 'Undo the last one')) : '');
    };
    box.draw(); return box;
  }

  function visitCard(m){
    const set = rulesOf(m.set), d = VD(), L = openLines(), co = creditOnly(set), mineWait = m.visits.filter(x => mine(x) && !backOf(x) && (x.status === 'ask' || (x.okAt && A.isoDay(new Date(x.okAt)) === today()) || x.status === 'no' && x.noAt && A.isoDay(new Date(x.noAt)) === today()));
    const box = h('details',{class:'card', id:'ub-visit', open:L.some(picked) || mineWait.length || hbN(d) || d.back || A.param() === 'buy' ? '' : null},
      // fixp7 (p16): arrived by the tile, it stays open. fixp10 (p23): named, not numbered (it was 2, then 4, then 6 as the page grew)
      // fixp11 (p23): a tap on it when open closed the form; it only brings the form into view now
      h('summary',{onclick:e => { const c = e.currentTarget.parentNode; if (!c.open) return; e.preventDefault(); c.scrollIntoView({block:'start'});
        const f = c.querySelector('.ub-vrow input, .ub-vform input'); if (f) try { f.focus({preventScroll:true}); } catch (x){} }}, h('b',null, 'Buying these from someone? Record the visit')),
      set.tmpOn ? h('p',{class:'msg ub-tmp', role:'note'}, h('b',null, tmpSay(set))) : null, // fixp9 (p22): the rule in force this week
      noBuyEl(), // fixp6 (p16): what we don't buy, first
      hint('Price their books first (above). Then tick the ones you take, agree the deal, and save. It keeps the buy record, puts the cost on each book and the cash on the drawer count.'));
    mineWait.forEach(x => box.append(h('p',{class:'msg' + (x.status === 'no' ? ' warn' : ''), role:'status'}, x.status === 'ask' ? ['⏳ ' + bookWord(x.taken) + ': waiting for the owner\'s OK (asked ' + A.fmtTime(x.at) + '). Don\'t pay yet. ',
        h('button',{class:'linkbtn small ub-takeback', type:'button', onclick:() => takeBack(x)}, 'Take this back')] // fixp6 (p16): a typo went to the owner with no way back
      : x.status === 'no' ? '✋ ' + bookWord(x.taken) + ': the owner said no. Offer store credit or less, or hand the books back.'
      : '✓ ' + bookWord(x.taken) + ': the owner said OK. Pay the seller' + (x.drawer === 'logged' ? ' from the drawer; it is on the drawer\'s Paid out list.' : x.drawer === 'held' ? ' from the drawer; it goes on the Paid out list when the drawer is counted in.' : '.'))));
    // fixp10 (p23): typed before a reload, a lock or the app closing
    if (d.back) box.append(h('p',{class:'small ub-vback', role:'status'}, 'Your unsent visit is back' + (d.seller ? ' (' + d.seller + ')' : '') + '. ',
      h('button',{class:'linkbtn small', type:'button', onclick:() => { delete vds[d.who]; jset(VDK(d.who), null); A.route(); }}, 'Clear it')));
    const keep = () => vdKeep(d);
    const text = (k, lab, more) => { const i = h('input', Object.assign({type:'text', value:d[k], 'aria-label':lab, 'data-k':k}, more || {})); i.addEventListener('input', () => { d[k] = i.value; if (k === 'amt') redo(); else keep(); }); return i; };
    const who = () => h('div',{class:'grid small ub-vform'}, h('label',null,'Books they brought ', text('brought', 'How many books they brought', {inputmode:'numeric', placeholder:'e.g. 30', style:'max-width:6em'})),
      h('label',null,'Seller\'s name ', text('seller', 'Seller\'s name', {maxlength:'80', autocomplete:'off'})),
      h('label',null,'Phone (optional) ', text('phone', 'Seller\'s phone (optional)', {type:'tel', maxlength:'30', autocomplete:'off'})),
      h('label',null,'Day ', day));
    const day = h('input',{type:'date', value:d.day, max:today(), 'aria-label':'Day of the visit'}); day.addEventListener('change', () => { d.day = day.value || today(); keep(); });
    // fixp11 (p23): the name stays "Save the visit"; a second line says what it saves
    const saveWhat = h('small',{class:'ub-vsave2', style:'display:block;font-weight:normal'}, ''), save = h('button',{class:'btn ub-vsave', type:'button'}, 'Save the visit', saveWhat);
    // fixp7 (p16): what the boxes show is what saves, even if a redraw came between typing and the tap
    const read = () => box.querySelectorAll('.ub-vform input[data-k]').forEach(i => { d[i.dataset.k] = i.value; });
    let redo = keep;
    if (!L.length){
      // fixp10 (p23): a bag turned down whole leaves a record too: how many, why, and who (if they say)
      const hb = hbBox(d, [], () => { save.hidden = !hbN(d); keep(); });
      saveWhat.textContent = 'handed back, nothing bought'; save.setAttribute('aria-label', 'Save the visit: handed back, nothing bought'); save.hidden = !hbN(d);
      save.addEventListener('click', () => { read(); saveVisit(m, [], null, save.parentNode); });
      box.append(h('p',{class:'small muted'}, 'No books waiting. Scan and price the seller\'s books first.'),
        h('details',{class:'ub-allback', open:hbN(d) ? '' : null}, h('summary',null,'Not buying any of them? Record what you handed back'), hb, who(), h('div',{class:'row'}, save)), visitsLink());
      return box;
    }
    // which books
    const since = lastSaved(), mineL = L.filter(l => ownLine(l, since)), earlier = L.filter(l => !ownLine(l, since));
    const list = h('div',{class:'ub-vbooks'}), rows = [], elist = h('div',{class:'ub-vbooks'});
    const sum = h('p',{class:'small ub-vsum', 'aria-live':'polite'}, '');
    const amt = h('input',{type:'text', inputmode:'decimal', value:d.amt, 'aria-label':'Amount', style:'max-width:7em'});
    const offerBtn = h('button',{type:'button', class:'linkbtn small'}, '');
    const limLine = h('p',{class:'small ub-vlim'}, '');
    // fixp10 (p23): the words for a seller who wants cash, whatever rule is in force
    const sayLine = h('p',{class:'small ub-say'}, (co ? 'Say: "' : 'If they want cash, say: "') + sellerSay(set, m.set) + '"');
    const allBack = r => { read(); d.amt = amt.value; saveVisit(m, [], null, save.parentNode, {all:r}); };
    // fixp11 (p23): a seller who wants cash and takes the books home: one tap records it
    const cashBack = co || !(+set.buyMax > 0) ? h('p',null, h('button',{type:'button', class:'btn sm ghost ub-cashback', onclick:() => allBack('Wanted cash')}, 'Wants cash: they took them back')) : '';
    const chosen = () => L.filter(picked);
    const sync = () => rows.forEach(r => { const b = (d.hb || []).some(x => x.l === r.l.id), own = mineL.includes(r.l), kept = !!(d.keep || {})[r.l.id], on = picked(r.l);
      r.cb.checked = on; r.cb.disabled = b; r.hbBtn.hidden = b;
      r.tag.textContent = b ? ' · handed back' : !own || on ? '' : kept ? ' · stays in the pile' : ' · goes back to them when you save';
      r.keepBtn.hidden = b || !own || on; r.keepBtn.textContent = kept ? 'Hand it back' : 'Keep in the pile'; });
    const hbEl = hbBox(d, L, () => { sync(); redo(); });
    redo = () => { const C = chosen(), n = copiesOf(C), st = stickerOf(C), off = r2(C.reduce((a, l) => a + offerOf(l.price, d.deal === 'credit' ? set.offerCredit : set.offerCash) * (+l.qty || 1), 0));
      const none = !n && hbN(d) > 0; dealPart.hidden = none;
      sum.textContent = n ? bookWord(n) + ' ticked · ' + money(st) + ' on our stickers' : none ? 'Nothing bought: only books handed back.' : 'Tick the books you are taking.';
      amtLab.hidden = offerBtn.hidden = d.deal === 'donation'; amtWord.textContent = d.deal === 'credit' ? 'Store credit $ ' : 'Cash $ ';
      offerBtn.textContent = off > 0 ? 'Use the offer: ' + money(off) : ''; offerBtn.hidden = d.deal === 'donation' || !(off > 0); offerBtn.onclick = () => { amt.value = d.amt = off.toFixed(2); redo(); };
      fromLab.hidden = d.deal !== 'cash' || !(A.drawerOn && A.drawerOn());
      const dr = !fromLab.hidden && d.from === 'drawer'; heldSay.hidden = !dr || !cashOk() || !A.tillPayWhere || A.tillPayWhere() !== 'held'; trainSay.hidden = fromLab.hidden || cashOk();
      // fixp10 (p23): a refusal goes once the choice changes (it stayed after picking the safe)
      box.querySelectorAll('.ub-refuse').forEach(x => x.remove()); trainSay.classList.remove('msg', 'warn'); trainSay.removeAttribute('role');
      const a = +A.amt(d.amt) || 0, over = overLim(set, d, a, m);
      limLine.textContent = credPin(d, a) ? 'Over ' + money(credTop()) + ' in store credit: a manager or the owner types their PIN when you save.'
        : d.deal !== 'cash' || isOwner() ? '' : over === 'visit' ? 'Over your limit: ' + money(a) + ' is more than ' + money(+set.buyMax || 0) + '. Send it to the owner for an OK first.'
        : over === 'day' ? 'Over your day limit: ' + money(paidToday(m)) + ' paid today and ' + money(a) + ' more is over ' + money(dayMaxOf(set)) + '. Send it to the owner for an OK first.' : limSay(set);
      limLine.className = 'small ub-vlim' + (over || credPin(d, a) ? ' msg warn' : '');
      saveWhat.textContent = none ? 'handed back, nothing bought' : over ? 'it goes to the owner for an OK first' : !n ? '' : bookWord(n) + (d.deal === 'donation' ? ', donated' : a > 0 ? ', ' + money(a) + (d.deal === 'credit' ? ' store credit' : ' cash') : '');
      save.setAttribute('aria-label', 'Save the visit' + (saveWhat.textContent ? ': ' + saveWhat.textContent : '')); keep(); };
    L.forEach(l => { const cb = h('input',{type:'checkbox', checked:picked(l)}); cb.addEventListener('change', () => { d.pick[l.id] = cb.checked; sync(); redo(); });
      const r = {l, cb, tag:h('span',{class:'small muted'}, ''), hbBtn:h('button',{type:'button', class:'linkbtn small ub-hbbtn', onclick:() => { d.hbFor = l.id; hbEl.draw(); hbEl.scrollIntoView({block:'nearest'}); }}, 'Hand back'),
        keepBtn:h('button',{type:'button', class:'linkbtn small ub-keepbtn', onclick:() => { d.keep = Object.assign({}, d.keep); if (d.keep[l.id]) delete d.keep[l.id]; else d.keep[l.id] = true; sync(); redo(); }}, '')};
      rows.push(r);
      (mineL.includes(l) ? list : elist).append(h('div',{class:'ub-vrow'}, h('label',null, cb, ' ' + (l.qty > 1 ? l.qty + ' × ' : '') + l.title + ' · ' + money(l.price) + (l.status !== 'look' ? '' : ' · set aside' + (asideWhy(l) ? ': ' + asideWhy(l) : ' for a closer look'))), r.tag, ' ', r.hbBtn, ' ', r.keepBtn)); });
    if (!mineL.length) list.append(h('p',{class:'small muted'}, 'No books priced for this seller yet. Scan and price their books above' + (earlier.length ? ', or tick ones already in the pile.' : '.')));
    // fixp9 (p22): store credit only: credit comes first, and Cash is greyed for everyone but the owner
    if (co && d.deal === 'cash' && (!isOwner() || !d.dealSet)) d.deal = 'credit';
    const deal = h('div',{class:'row', role:'radiogroup', 'aria-label':'The deal'});
    [['cash','Cash'],['credit','Store credit'],['donation','Donation ($0)']].forEach(([k, t]) => deal.append(h('button',{type:'button', role:'radio', 'aria-checked':String(d.deal === k), class:'btn sm ' + (d.deal === k ? '' : 'ghost'),
      'data-off':k === 'cash' && co && !isOwner() ? '1' : null, style:k === 'cash' && co && !isOwner() ? 'opacity:.5' : null, // greyed, but a tap says why
      onclick:e => { if (k === 'cash' && co && !isOwner()) return toast(cashOffSay(set), {mood:'thinking'}); d.deal = k; d.dealSet = true; deal.querySelectorAll('button').forEach(b => { const on = b === e.currentTarget; b.className = 'btn sm ' + (on ? '' : 'ghost'); b.setAttribute('aria-checked', String(on)); }); redo(); }}, t)));
    const amtWord = h('span',null,'Cash $ '), amtLab = h('label',null, amtWord, amt);
    amt.addEventListener('input', () => { d.amt = amt.value; redo(); });
    // fixp6 (p16): the drawer screen's rule (cash training first) holds here too; and a drawer nobody counted in yet
    // gets the paid-out at its count-in (till.js A.tillPayOut 'held')
    if (!cashOk() && !d.fromSet) d.from = 'other';
    const from = h('select',{'aria-label':'Cash from'}, h('option',{value:'drawer', selected:d.from === 'drawer', disabled:!cashOk()}, cashOk() ? 'the drawer' : 'the drawer (cash training first)'), h('option',{value:'other', selected:d.from === 'other'}, 'the safe or the owner\'s pocket'));
    from.addEventListener('change', () => { d.from = from.value; d.fromSet = true; redo(); });
    const heldSay = h('p',{class:'small ub-held', hidden:true}, 'The drawer isn\'t counted in: this will be added as a paid-out when it is.');
    const trainSay = h('p',{class:'small ub-train', hidden:true}, 'Cash from the drawer needs the cash training first. Pay in store credit, or the owner pays. ', h('a',{href:'#/cashtrain'}, 'Cash training (5 min) ›'));
    const fromLab = h('label',{class:'small'}, 'Cash comes from ', from);
    save.addEventListener('click', () => { read(); d.amt = amt.value; saveVisit(m, L.filter(picked), null, save.parentNode); });
    const dealPart = h('div',{class:'ub-deal'}, h('h3',null,'The deal'), deal, co ? h('p',{class:'small ub-conly'}, isOwner() ? 'You set buying to store credit only (cash $0 a visit and a day). You can still pay cash yourself.' : 'The owner set buying to store credit only.') : '',
      h('div',{class:'row'}, amtLab, offerBtn, fromLab), heldSay, trainSay, limLine, sayLine, cashBack);
    // fixp11 (p23): "They took all of it back" only unticked the books; it saves the visit in one tap now (Take this back undoes it)
    box.append(h('h3',null,'Which books are you taking?'), list,
      earlier.length ? h('details',{class:'small ub-earlier', open:earlier.some(picked) ? '' : null}, h('summary',null,'Already in the pile before this seller (' + earlier.length + '): tick any that are theirs'), elist) : '', sum,
      h('p',null, h('button',{type:'button', class:'btn sm ghost ub-allbackbtn', onclick:() => allBack('Took them all back')}, 'They took all of it back')),
      hbEl, who(), h('p',{class:'small muted'}, 'Bought by ' + A.me() + '. The seller\'s name and what was paid are seen only by managers and the owner.'),
      dealPart, h('div',{class:'row'}, save), visitsLink());
    sync(); redo();
    return box;
  }
  // A drawer's paid-out line for a used-book visit: does it match a visit that paid that much cash? (till.js, owner and managers)
  A.usedVisitPaid = (id, amt) => { const v = id && U().visits.find(x => x.id === id), c = v && v.cost;
    return !!c && v.status === 'done' && c.cash != null && Math.abs(+c.cash - (+amt || 0)) < 0.005; };
  const visitsLink = () => h('p',{class:'small'}, h('a',{href:'#/usedin/visits'}, isMgr() ? 'Buying from the public: every visit ›' : 'Your buying visits ›'));

  // fixp11 (p23 PAYING-BLOCKER): what a save hands back. Every book of this visit (priced by this person since their last
  // visit, or ticked) that isn't bought leaves the pile. A reason with no book goes on an unticked book (in order: with one
  // book, that book); a book with no reason is "No reason given". o.all ("They took all of it back", "Wants cash"): every
  // book of the visit goes back with that reason, and the bag's other books too (up to "Books they brought").
  function hbFor(m, d, L, o){
    const mineL = openLines().filter(l => ownLine(l)), V = o.all ? openLines().filter(l => (mineL.includes(l) || picked(l)) && !(d.keep || {})[l.id]) : mineL;
    const out = (d.hb || []).map(x => Object.assign({}, x)), has = new Set(out.filter(x => x.l).map(x => x.l)), gen = out.filter(x => !x.l);
    const took = new Set(L.map(l => l.id)); // by id: a sync can bring new line objects between the draw and the tap
    V.filter(l => !has.has(l.id) && (o.all || !took.has(l.id) && !(d.keep || {})[l.id])).forEach(l => { const g = gen.shift();
      if (g) g.l = l.id; else out.push({r:o.all || 'No reason given', l:l.id}); });
    if (o.all) for (let k = out.length; k < Math.max(1, Math.round(+d.brought || 0)); k++) out.push({r:o.all});
    return out;
  }
  function saveVisit(m, L, pinBy, row, o){
    o = o || {}; if (o.all) L = [];
    const d0 = VD(), hbL = hbFor(m, d0, L, o), hb = hbOf({hb:hbL}), none = !L.length && hb.n > 0 && (o.all || hbN(d0) > 0), d = none ? Object.assign({}, d0, {deal:'none'}) : d0; // fixp10 (p23): only books handed back: a $0 visit
    const set = rulesOf(m.set), a = none ? 0 : A.amt(d.amt), amt = r2(+a || 0), seller = d.seller.trim(), n = copiesOf(L);
    if (!L.length && !none){ toast('Tick the books you are taking first, or tap why you handed them back.', {mood:'thinking'}); return; }
    if (d.deal === 'cash' && creditOnly(set) && !isOwner()){ toast('The owner set buying to store credit only. Pick Store credit.', {mood:'thinking'}); return; }
    if (!none && d.deal !== 'donation' && !(amt > 0)){ toast(isNaN(a) ? 'Can\'t read "' + d.amt + '" as money. Type just the number, like 12.50' : 'Type what you are paying, or pick Donation.', {mood:'thinking'}); return; }
    if (!none && d.deal !== 'donation' && !seller){ toast('Type the seller\'s name. It is the buy record' + (d.deal === 'credit' ? ', and the store credit needs a name.' : '.'), {mood:'thinking'}); return; }
    // fixp7 (p16): the drawer picked by someone without the cash training is refused out loud, never saved as another source
    // fixp10 (p23): said once, in the page (it showed three times: the line, a second line and a toast)
    if (d.deal === 'cash' && d.from === 'drawer' && A.drawerOn && A.drawerOn() && !cashOk()){
      const tr = row && row.isConnected && row.parentNode.querySelector('.ub-train:not([hidden])');
      if (tr){ tr.classList.add('msg', 'warn'); tr.setAttribute('role', 'alert'); return; }
      return toast('Cash from the drawer needs the cash training first: pay from the safe / the owner, or take the training.', {mood:'thinking'});
    }
    if (credPin(d, amt) && !pinBy){
      if (!A.pinAsk || !row) return toast('A manager or the owner has to OK this one.', {mood:'thinking'});
      return A.pinAsk(row, null, [h('b',null, money(amt) + ' in store credit is over the ' + money(credTop()) + ' limit. '), 'A manager or the owner types their PIN here.'], 'Manager PIN', n => saveVisit(m, L, n, row));
    }
    const ask = overLim(set, d, amt, m);
    const v = {id:uid(), at:new Date().toISOString(), day:d.day || today(), by:A.me(), brought:Math.max(n + hb.n, Math.round(+d.brought || 0)), taken:n, sticker:stickerOf(L), deal:d.deal,
      lines:L.map(l => l.id), what:L.map(l => (l.qty > 1 ? l.qty + ' × ' : '') + l.title).join('; ').slice(0, 400), status:ask ? 'ask' : 'new',
      cost:{seller:seller.slice(0, 80), phone:d.phone.trim().slice(0, 30), cash:d.deal === 'cash' ? amt : 0, credit:d.deal === 'credit' ? amt : 0, from:d.deal === 'cash' ? (A.drawerOn && A.drawerOn() && cashOk() ? d.from : 'other') : ''}};
    if (pinBy) v.okPin = pinBy;
    if (hb.n) v.hb = hb;
    L.forEach(l => { l.visit = v.id; });
    hbL.forEach(x => { const l = x.l && m.lines.find(y => y.id === x.l); if (l && !l.visit){ l.stWas = l.status; l.status = 'back'; l.visit = v.id; l.hbWhy = x.r; } }); // out of the pile
    m.visits.unshift(v);
    let say;
    if (ask){
      if (A.ownerAsk) A.ownerAsk('Buying used books: ' + bookWord(n) + ' for ' + money(amt) + ' cash, over the ' + (ask === 'day' ? money(dayMaxOf(set)) + ' a day cash limit (' + money(paidToday(m)) + ' paid today)' : money(+set.buyMax || 0) + ' cash limit') + '. OK to pay? (Buying from the public)', true, false, {quiet:true, ubv:v.id});
      say = 'Sent to the owner: ' + money(amt) + ' for ' + bookWord(n) + '. Don\'t pay yet. The owner\'s OK shows here.';
    } else { say = finish(v); if (+v.cost.cash > 0) cashNote(v); }
    // fixp10 (p23): kept so "Take this back" puts the seller and the deal back in the form (fixp11: the ticks and reasons as they were too)
    if (canBack(v)){ const k = d.who, kept = jget(BACKK(k), 2 * 864e5) || {}; delete kept.kept; kept[v.id] = Object.assign({}, d0, {back:false, hbFor:'', sentAt:Date.now()});
      Object.keys(kept).slice(0, -5).forEach(i => delete kept[i]); jset(BACKK(k), kept); }
    delete vds[d.who]; jset(VDK(d.who), null); A.save();
    // fixp11 (p23): "Take this back" right on the message, while it still can be
    if (canBack(v)) A.undoToast(say, () => takeBack(U().visits.find(x => x.id === v.id)), 15000, 'Take this back');
    else toast(say + (+v.cost.cash > 0 || +v.cost.credit > 0 ? (isOwner() ? ' A mistake? Fix it under Buying from the public.' : ' A mistake? Ask the owner to fix it.') : ''), {mood:ask ? 'thinking' : 'happy'});
    A.route();
  }
  // The money of a visit that may go ahead: each book's cost, Expenses, the drawer. Returns what to tell the person.
  function finish(v){
    const m = U(), c = v.cost || {}, paid = r2((+c.cash || 0) + (+c.credit || 0)), L = m.lines.filter(l => (v.lines || []).includes(l.id));
    if (v.deal === 'donation') L.forEach(l => { l.costWas = l.cost; l.cost = 0; l.donated = true; });
    else { const sh = splitCost(L, paid); L.forEach(l => { l.cost = sh[l.id]; }); }
    v.status = 'done';
    const bits = [v.deal === 'none' ? 'Saved: nothing bought' + (c.seller ? ' from ' + c.seller : '') + '.' : v.deal === 'donation' ? 'Saved: ' + bookWord(v.taken) + ' donated, $0 cost.' : 'Saved: ' + bookWord(v.taken) + ' from ' + (c.seller || 'the seller') + ', ' + money(paid) + (v.deal === 'credit' ? ' store credit (owed to them).' : ' cash.'),
      v.hb ? hbSay(v.hb) + '.' : ''];
    if (+c.cash > 0){
      if (c.from === 'drawer' && !v.drawer){ v.drawer = A.tillPayOut ? A.tillPayOut(+c.cash, 'Used books bought (' + bookWord(v.taken) + ')', v.by, v.id) : 'none';
        bits.push(v.drawer === 'logged' ? 'On the drawer\'s Paid out list.' : v.drawer === 'later' ? 'The closing count lists it as paid out.' : v.drawer === 'held' ? 'The drawer isn\'t counted in: it is added as a paid-out when it is.' : ''); }
      if (bookExp(v)) bits.push('In Expenses.');
    }
    if (+c.credit > 0 && A.giftFromVisit) bits.push(A.giftFromVisit(v)); // feature 3: an entry on the store credit list
    return bits.filter(Boolean).join(' ');
  }
  // Cash paid goes in Expenses once (its id comes from the visit). Expenses are managers' and the owner's only, so a
  // Front desk buy is added the next time one of them opens Buying from the public.
  function bookExp(v){
    const c = v.cost || {}; if (!isMgr() || v.exp || v.status !== 'done' || !(+c.cash > 0)) return false;
    const s = S(), id = 'ubv-' + v.id; s.exp = s.exp || [];
    if (!s.exp.some(x => x.id === id)) s.exp.push({id, site:s.site, date:v.day, cat:'Inventory purchases', amt:r2(+c.cash), payee:c.seller || 'Used book seller',
      note:'Used books bought from the public: ' + bookWord(+v.taken || 0), usedVisit:v.id, by:A.me(), status:'ok'});
    v.exp = id; return true;
  }

  // fixp7 (p16): the store credit number was only in a toast; it is on the visit's row (from the store credit list)
  const scOf = v => { const c = (((S().gift || {})[S().site] || {}).cards || []).find(x => x.id === 'uv-' + v.id); return c ? c.no : ''; };
  let booked = {n:0, at:0}; // "Added N cash buys to Expenses" stays a minute, through the redraws that follow
  function visitsView(v){
    const m = U(), mgr = isMgr(), mk = today().slice(0, 7);
    v.append(head('Stock · ' + A.site().name, 'Buying from the public', mgr ? 'Who sold us books, what we took and what we paid.' : 'The books you bought from people.'),
      h('p',{class:'small'}, h('a',{href:'#/usedin'}, '← Price used books')));
    if (mgr){ const n = m.visits.filter(bookExp).length; if (n){ A.save(); booked = {n, at:Date.now(), who:whoKey()}; }
      if (Date.now() - booked.at < 6e4 && booked.who === whoKey()) v.append(h('p',{class:'msg', role:'status'}, 'Added ' + booked.n + ' cash buy' + (booked.n === 1 ? '' : 's') + ' by the team to Expenses (Inventory purchases).')); }
    v.append(hint(mgr ? 'One row per seller. The seller\'s name, phone and what was paid are for managers and the owner only. Cash buys go in Expenses as Inventory purchases; store credit goes on the Gift cards and store credit list, and they spend it a bit at a time.'
      : 'Only your own visits show here. What was paid is on the drawer\'s Paid out list; the owner and managers keep the rest.'));
    const V = mgr ? m.visits : m.visits.filter(mine);
    // waiting for the owner's OK
    const wait = V.filter(waiting);
    if (wait.length) v.append(h('div',{class:'card ub-wait'}, h('h2',null,'Waiting for ' + (isOwner() ? 'your' : 'the owner\'s') + ' OK (' + wait.length + ')'),
      wait.map(x => h('div',{class:'item'}, h('b',null, bookWord(x.taken) + (x.cost && x.cost.cash ? ' for ' + money(x.cost.cash) + ' cash' : '')),
        h('span',{class:'small'}, [x.by, 'asked ' + A.fmtTime(x.at), x.cost && x.cost.seller ? 'from ' + x.cost.seller : ''].filter(Boolean).join(' · ')),
        !isOwner() && mine(x) ? h('button',{class:'linkbtn small ub-takeback', type:'button', onclick:() => takeBack(x)}, 'Take this back') : null,
        isOwner() ? h('div',{class:'row'}, h('button',{class:'btn sm', type:'button', onclick:() => { x.okBy = A.me(); x.okAt = new Date().toISOString(); const say = finish(x); A.save(); toast('OK given. ' + x.by + ' can pay the seller. ' + say); A.route(); }}, 'OK, pay it'),
          h('button',{class:'btn ghost sm', type:'button', onclick:() => { x.status = 'no'; x.noAt = new Date().toISOString(); m.lines.forEach(l => { if (l.visit === x.id) delete l.visit; }); A.save(); toast('Told ' + x.by + ': not this time.'); A.route(); }}, 'No')) : null))));
    if (mgr){
      // fixp10 (p24): last month can be picked too (closing December on Jan 1)
      // fixp11 (p24): the picker's "Last month" button was missed (the card read "This month: No buying visits yet").
      // Both months are on the card, last month even at $0.
      const lk = A.addDays(mk + '-01', -1).slice(0, 7), mon = k => new Date(k + '-15T12:00:00').toLocaleString('en-US', {month:'long'});
      const line = (k, now) => { const t = monthBuy(k);
        return h('p',{class:'ub-mrow' + (t.n ? '' : ' muted small')}, h('b',null, mon(k) + (now ? ' so far' : '') + ': '),
          t.n ? t.n + ' visit' + (t.n === 1 ? '' : 's') + ' · ' + bookWord(t.books) + ' taken · ' + money(t.cash) + ' cash · ' + money(t.credit) + ' store credit' + (t.donated ? ' · ' + bookWord(t.donated) + ' donated' : '') + (t.back ? ' · ' + t.back + ' handed back' : '')
            + (t.pct != null ? '. On average we paid ' + t.pct + '% of our sticker price.' : '')
          : 'No buying visits' + (now ? ' yet.' : ' in ' + mon(k) + '.')); };
      v.append(h('div',{class:'card ub-month'}, h('h2',null, 'By month'), line(mk, true), line(lk, false)));
      // fixp8 (p19): the card is null when no used-book credit was ever given; appending null printed "null"
      const oc = A.giftOwedCard && A.giftOwedCard(); if (oc) v.append(oc); // feature 3: the real store credit list (gift.js), balances used a bit at a time
    }
    // fixp8 (p19): store credit given on Gift cards for "Bought books as a lot" is a buy too: it joins this list (the buy
    // record), marked "from Give store credit". The credit itself stays on the Gift cards list (gift.js keeps it).
    const lots = mgr ? lotRows() : [];
    const rows = V.filter(x => !waiting(x)).concat(lots).sort((a, b) => String(b.day).localeCompare(String(a.day)) || String(b.at).localeCompare(String(a.at))).slice(0, 80);
    v.append(h('div',{class:'card ub-visits'}, h('h2',null, mgr ? 'Every visit' : 'Your visits'),
      rows.length ? rows.map(x => { if (x.lot) return lotItem(x); const c = x.cost || {};
        const deal = backOf(x) ? (x.status === 'ask' ? 'taken back before the owner answered' : 'taken back by ' + ((bkMap()[x.id] || {}).by || x.by) + ': not counted') : x.status === 'no' ? 'the owner said no' : x.deal === 'none' ? 'nothing bought' : x.deal === 'donation' ? 'donation' : x.deal === 'credit' ? 'store credit' + (scOf(x) ? ' ' + scOf(x) : '') + (mgr && c.credit ? ' ' + money(c.credit) : '') : 'cash' + (mgr && c.cash ? ' ' + money(c.cash) : '');
        return h('div',{class:'item'}, h('b',null, A.fmtDate(x.day) + (mgr && c.seller ? ' · ' + c.seller : '') + (mgr && c.phone ? ' · ' + c.phone : '')),
          h('span',{class:'small'}, [bookWord(x.taken) + (x.brought > x.taken ? ' of ' + x.brought + ' looked at' : ''), deal, 'by ' + x.by].join(' · ')),
          x.what ? h('span',{class:'small muted', style:'display:block'}, x.what) : null,
          x.hb ? h('span',{class:'small ub-hbrow', style:'display:block'}, hbSay(x.hb)) : null,
          // fixp11 (p23): a slip can be fixed from the list too: taken back while nothing was paid, else a manager fixes it
          canBack(x) && mine(x) ? h('button',{class:'linkbtn small ub-takeback', type:'button', onclick:() => takeBack(x)}, 'Take this back')
            : !isOwner() && mine(x) && todays(x) && x.status === 'done' && !noMoney(x) ? h('span',{class:'small muted', style:'display:block'}, 'Paid. A mistake? Ask the owner to fix it.') : null,
          isOwner() && x.status === 'done' && !backOf(x) ? fixVisit(x) : null); }) // fixp10 (p23)
        // fixp8 (p19): the step's number changes with what is on screen (buy-p7), so it is named, not numbered
        : h('p',{class:'muted small'}, mgr ? 'No visits yet. Record one on Price used books: "Buying these from someone? Record the visit".' : 'You haven\'t recorded a buying visit yet.')));
    if (mgr){ const ts = A.taxState ? A.taxState() : {}, src = window.SSGovData && SSGovData.SRC && SSGovData.SRC.secondhand;
      v.append(h('p',{class:'small ub-record'}, h('b',null,'Buy records: '), 'Check whether your city requires a buy record (secondhand dealer rules). This list is that record: seller, day and what you bought. ',
        ts.wi && src ? [h('a',{href:src.u, target:'_blank', rel:'noopener'}, src.t), ': books aren\'t on Wisconsin\'s list; discs, games and electronics are.'] : 'Your city or county clerk can tell you.')); }
  }

  // mabel 032: the owner was told to ask a manager, and nobody could put a saved visit right. The owner only (a visit
  // stays as written for everyone below, usedin_keep on the server): the seller, the phone, what they were, and the cash paid (its expense line and the cost on each book follow). Who changed
  // it, and from what, stays on the visit. Store credit is changed on its own list, where the balance lives.
  function fixVisit(x){
    const c = x.cost || {}, cash = x.deal === 'cash', box = (v, lab, at) => h('input', Object.assign({type:'text', value:v == null ? '' : String(v), 'aria-label':lab}, at));
    const nm = box(c.seller, 'Seller', {maxlength:'80'}), ph = box(c.phone, 'Phone', {type:'tel', maxlength:'30'}), wh = box(x.what, 'What they were', {maxlength:'400'}), am = box(c.cash, 'Cash paid', {inputmode:'decimal', style:'max-width:7em'});
    return h('details',{class:'small ub-fix'}, h('summary',null,'Fix this visit'), h('div',{class:'grid'}, h('label',null,'Seller ', nm), h('label',null,'Phone ', ph), h('label',null,'What they were ', wh), cash ? h('label',null,'Cash paid in all $ ', am) : null),
      cash && c.from === 'drawer' ? h('p',{class:'muted'}, 'It was paid from the drawer. If the amount changes, fix the drawer\'s Paid out line too.') : null,
      x.deal === 'credit' ? h('p',{class:'muted'}, 'The amount is on ', h('a',{href:'#/gift'}, 'Gift cards and store credit'), '.') : null,
      h('button',{class:'btn sm', type:'button', onclick:() => { const a = A.amt(am.value);
        if (cash && !(a > 0)) return toast('Type what was paid, like 12.50.', {mood:'thinking'}); if (!nm.value.trim() && x.deal !== 'donation' && x.deal !== 'none') return toast('Type the seller\'s name. It is the buy record.', {mood:'thinking'});
        const k = x.cost = x.cost || {}, was = {seller:k.seller || '', phone:k.phone || '', cash:k.cash || 0, what:x.what || ''};
        k.seller = nm.value.trim(); k.phone = ph.value.trim(); x.what = wh.value.trim();
        if (cash && r2(a) !== r2(k.cash)){ k.cash = r2(a); const L = U().lines.filter(l => (x.lines || []).includes(l.id)), sh = splitCost(L, k.cash); L.forEach(l => { l.cost = sh[l.id]; }); }
        const e = (S().exp || []).find(y => y.id === 'ubv-' + x.id); if (e){ if (cash) e.amt = k.cash; e.payee = k.seller || e.payee; }
        (k.fixes = k.fixes || []).push({at:new Date().toISOString(), by:A.me(), was}); A.save(); toast('Saved.' + (e && cash ? ' Expenses says ' + money(k.cash) + ' too.' : '')); A.route(); }}, 'Save the fix'));
  }

  // fixp8 (p19): store credit for books bought as a lot (Gift cards > Give store credit), not undone or typed by mistake.
  // The seller's name is in the private area (custmem, manager and owner logins only), like the credit list shows it.
  function lotRows(){
    const s = S(), L = (((s.gift || {})[s.site] || {}).cards || []), nm = ((s.custmem || {})[s.site] || {}).gcc || {};
    return L.filter(c => c.from === 'lot' && c.kind === 'credit' && !(c.hist || []).some(x => x.void || x.mistake))
      .map(c => ({lot:true, id:c.id, day:c.day || '', at:c.at || '', no:c.no, amt:+c.amt || 0, by:c.by || '', note:c.note || '', seller:(nm[c.id] || {}).n || ''}));
  }
  // fixp9 (p19): the month's buying: visits plus store credit for lots (Give store credit), so the summary matches the list
  function monthBuy(mk){
    const t = visitSums(U().visits.filter(x => !backOf(x)), mk), L = lotRows().filter(x => String(x.day).startsWith(mk));
    t.n += L.length; t.credit = Math.round((t.credit + L.reduce((a, x) => a + x.amt, 0)) * 100) / 100; t.lots = L.length;
    return t;
  }
  A.usedMonth = mk => isMgr() ? monthBuy(mk || today().slice(0, 7)) : null; // daysales.js Money line, june.js Ask the app
  const lotItem = x => h('div',{class:'item ub-lot'}, h('b',null, A.fmtDate(x.day) + (x.seller ? ' · ' + x.seller : '')),
    h('span',{class:'small'}, ['books bought as a lot', 'store credit ' + (x.no ? x.no + ' ' : '') + money(x.amt), 'by ' + x.by, 'from Give store credit'].join(' · ')),
    x.note ? h('span',{class:'small muted', style:'display:block'}, x.note) : null,
    h('a',{class:'small', href:'#/gift/' + x.id}, 'Open the store credit ›'));
  A.register({id:'usedbooks', name:'Price used books', what:'Scan a used book, tap its condition, get a price, print barcode stickers on plain label sheets or a thermal printer, and send the pile to Shopify. Valuable-looking books wait for the owner.', tiers:['staff','lead','manager','owner'],
    views:{usedin:{t:'Price used books', ic:'🏷️', render:view, area:'stock', group:'Shelves'}}});
  if (A.addScreenTips) A.addScreenTips({usedin:'Scan the ISBN, tap the condition, check the price, Add to the pile. Buying them from someone? "Record the visit" (further down) keeps the books you take, the ones you hand back and why, the seller and the deal (cash, store credit or donation). Print the stickers, then a manager sends the pile to Shopify. Every visit is under Buying from the public, linked on this page.'});
  if (window.SSAreas && SSAreas.needs) SSAreas.needs.push(() => { if (!isMgr()) return []; const n = looks().length, p = pile().length, V = U().visits;
    const w = isOwner() ? V.filter(waiting).length : 0, b = V.filter(x => x.status === 'done' && !x.exp && x.cost && +x.cost.cash > 0).length;
    return [w ? {t:w + ' used-book buy' + (w === 1 ? '' : 's') + ' waiting for your OK', href:'#/usedin/visits', area:'stock'} : null,
      b ? {t:b + ' cash buy' + (b === 1 ? '' : 's') + ' of used books to add to Expenses', href:'#/usedin/visits', area:'money'} : null,
      n ? {t:n + ' used book' + (n === 1 ? '' : 's') + ' set aside for your price check', href:'#/usedin', area:'stock'} : null,
      p ? {t:p + ' used book line' + (p === 1 ? '' : 's') + (own() ? ' in the pile: sticker and shelve' : ' not in Shopify yet'), href:'#/usedin', area:'stock'} : null].filter(Boolean); });
})();
