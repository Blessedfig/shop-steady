// Example module: inventory, reorders and expenses.
// The reorder math is the Steady Shift "menu -> grocery list" logic turned around:
//   grocery: need = planned servings x recipe amount - pantry on hand, rounded up to the package size
//   reorder: need = expected sales until the order arrives + safety stock (min) - on hand, rounded up to the case/carton
// Used books and consignment items are never auto-reordered (you can't reorder a one-off copy).
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, money, toast, download, toCsv, isoDay} = A;
  const S = () => A.state();
  const items = () => (S().inv[S().site] = S().inv[S().site] || []);

  // ISBN check digits (same rule the doc-import function uses on the server)
  function isbnOk(s){
    s = String(s||'').replace(/[-\s]/g,'');
    if (/^\d{13}$/.test(s)){ let t = 0; for (let i = 0; i < 13; i++) t += +s[i] * (i % 2 ? 3 : 1); return t % 10 === 0; }
    if (/^\d{9}[\dX]$/.test(s)){ let t = 0; for (let i = 0; i < 10; i++) t += (s[i] === 'X' ? 10 : +s[i]) * (10 - i); return t % 11 === 0; }
    return false;
  }
  const isBk = () => !A.words || A.words().isBook;
  // Sold in the last 30 days: the item's own number (Shopify), or what was rung up in this app (register.js).
  const code = c => String(c || '').toUpperCase();
  let rung = {}, rungKey = '';
  function rungUp(){ const st = ((S().register || {}).sites || {})[S().site], sales = (st && st.sales) || [], from = A.addDays(isoDay(new Date()), -29), key = S().site + sales.length + from + (sales.length ? (sales[sales.length-1].at || '') : '');
    if (key === rungKey) return rung; rungKey = key; rung = {};
    sales.forEach(s => { if (s.voided || s.day < from) return; (s.lines || []).forEach(l => { if (l.stock && l.code) rung[code(l.code)] = (rung[code(l.code)] || 0) + (+l.qty || 0); }); });
    return rung; }
  const sold30 = it => { if (+it.sold30 > 0) return +it.sold30; if (A.usesShopify && A.usesShopify()) return 0; const r = rungUp(); return r[code(it.sku)] || r[code(it.isbn)] || r[code(it.barcode)] || 0; };
  // k02 (Jan 1 2027): 14 days of milk was 48 gallons. An item can have its own days (it.cover); in a café, bakery or
  // restaurant things that go off start at 4.
  const FRESH = /\b(dairy|milk|cream|half and half|yogurt|eggs?|produce|fruit|berries|lettuce|greens|salad|fresh|bakery|pastr\w*|bread|bagels?|croissants?|muffins?|sandwich\w*|deli|meat|fridge|refrigerated)\b/i;
  const fresh = it => !isBk() && A.words().kind === 'food' && FRESH.test((it.cat || '') + ' ' + (it.t || '')) && !/powder|canned|shelf[- ]stable|frozen|paper|lids?\b/i.test((it.cat || '') + ' ' + (it.t || ''));
  // Jan 1 2027, round 2 (k02): 18 gallons on top of 7 read "covers 4 days". Spare on top of food that spoils is waste, so for
  // fresh food "keep at least" is a floor, not an extra; everywhere else the line says every part of the sum.
  const coverOf = (it, days) => +it.cover > 0 ? +it.cover : fresh(it) ? Math.min(4, days) : days;
  const perDaySay = it => { const n = sold30(it) / 30; return !n ? 'none sold in 30 days' : 'sells about ' + (n >= 1 ? Math.round(n * 10) / 10 + ' a day' : Math.round(n * 70) / 10 + ' a week'); };
  // Reorder suggestion for one item. daysCover = how many days of sales the order should cover after it arrives.
  // Round 3 (Jan 1 2027): a grinder or a big box game that sells one a month asked for a spare on top of the next one. For
  // slow costly things "keep at least" is a floor too, and what is ordered but not here yet comes off (own stock only).
  const slowCostly = it => !isBk() && it.src !== 'supply' && +it.cost >= 40 && +it.min > 0 && sold30(it) > 0 && +it.min > sold30(it) * 21 / 30;
  const floorOnly = it => fresh(it) || slowCostly(it);
  const ownNow = () => !!(A.ownStock && A.ownStock());
  const inbound = it => !ownNow() ? 0 : (S().receiving || []).filter(x => x && x.site === S().site && x.status !== 'done').reduce((a, x) => a + (x.lines || []).filter(l => !l.stocked && (l.code ? [it.sku, it.isbn, it.barcode].some(c => c && code(c) === code(l.code)) : String(l.t || '').trim().toLowerCase() === String(it.t || '').trim().toLowerCase()))
    .reduce((b, l) => b + Math.max(0, x.status === 'ordered' ? +l.qty || 0 : (+l.got || 0) - (+l.bad || 0)), 0), 0);
  function reorder(it, daysCover){
    if (it.src === 'used' || it.src === 'consign') return 0;
    const perDay = sold30(it) / 30;
    const use = perDay * ((+it.lead || 0) + coverOf(it, daysCover)), floor = +it.min || 0;
    const need = (floorOnly(it) ? Math.max(use, floor) : use + floor) - (it.have || 0) - inbound(it);
    const pack = it.pack || 1;
    return need > 0 ? Math.ceil(need / pack) * pack : 0;
  }
  // At or below "keep at least": one rule for Inventory, the Stock tile and Reorder suggestions (round 2, k02: three screens,
  // three answers). A bookstore's Inventory keeps counting a title at 0 with no number set.
  const isLow = it => it.src !== 'used' && (isBk() || +it.min > 0) && (+it.have || 0) <= (+it.min || 0);
  A.stockLow = () => items().filter(it => it && isLow(it));
  A.sold30 = sold30; A.onTheWay = inbound;
  A.toReorder = () => items().filter(it => it && reorder(it, S().cover || 14) > 0); // one count of "items to reorder" (Stock tile, Inventory, Orders)
  // A code the app made up (addForm) means nothing to a person or a vendor, so it is never shown.
  const realSku = it => it.sku && !/^P[0-9A-Z]{8}$/.test(it.sku) ? it.sku : ''; A.realSku = realSku;
  const canStock = () => ownNow() && ['manager', 'owner'].includes(S().tier);
  const isGames = () => !!A.suits && A.suits({only:['games']});
  // Games in stock that fit: {players, age, minutes, max}. unknown: how many match so far but have no players typed.
  const NOTGAME = /\b(cards?|boosters?|packs?|singles?|dice|sleeves?|paints?|brush\w*|(play)?mats?|deck ?box\w*|binders?|snacks?|sodas?|drinks?|candy|shirts?|mugs?|minis?|miniatures?)\b/i;
  A.gamePicks = (q = {}) => { const n = k => +q[k] > 0 ? +q[k] : 0, max = n('max'), pl = n('players'), age = n('age'), mins = n('minutes');
    const L = items().filter(it => it && it.t && +it.have > 0 && it.src !== 'supply' && (it.pmin || /\b(board|family|party|strategy|kids?'?|card) ?games?\b/i.test((it.cat || '') + ' ' + it.t) || !NOTGAME.test((it.cat || '') + ' ' + it.t)) && (!max || (+it.price > 0 && +it.price <= max)));
    const clash = it => (pl && it.pmin && (pl < it.pmin || pl > (it.pmax || it.pmin))) || (age && it.age && it.age > age) || (mins && it.mins && it.mins > mins);
    const known = it => (!pl || it.pmin) && (!age || it.age) && (!mins || it.mins), fit = L.filter(it => !clash(it));
    const by = (a, b) => (+b.price || 0) - (+a.price || 0);
    return {list:fit.filter(known).sort(by), unknown:fit.filter(it => !known(it)).sort(by)}; };
  A.gameSay = it => [it.pmin ? it.pmin + (it.pmax > it.pmin ? ' to ' + it.pmax : '') + (it.pmax > 1 ? ' players' : ' player') : '', it.age ? 'age ' + it.age + ' and up' : '', it.mins ? it.mins + ' minutes' : ''].filter(Boolean).join(', ');
  A.orderQty = it => reorder(it, S().cover || 14);
  // Consignment: what the store owes the consignor for a sale (split = consignor share).
  const owed = (it, salePrice) => +(salePrice * (it.split || 0)).toFixed(2);

  // fixw22 (a03): a store with no Shopify adds its products here, in the shape Ring up a sale reads (sku, price, tax).
  const addSay = () => isBk() ? 'Add a product' : A.site().type === 'games' ? 'Add a game or item' : 'Add an item';
  function addForm(){
    let okLoss = ''; // the name and prices already warned about: a second tap on Add keeps them
    const f = h('form',{class:'grid', style:'margin-top:.5rem'}), warn = h('div',{role:'alert'});
    const box = (n, lab, at) => h('label',{class:'f'}, lab, h('input', Object.assign({name:n}, at)));
    const num = {type:'number', step:'0.01', min:'0', inputmode:'decimal', style:'max-width:9em'};
    f.append(h('h3',null, addSay()), box('t', 'Name', {type:'text', maxlength:'120', required:true}),
      box('have', 'How many you have now', Object.assign({}, num, {step:'1', inputmode:'numeric'})), // k09: an item added here started at 0 with no way to say so
      box('cost', 'What it costs you ($)', num), box('price', A.words().kind === 'food' ? 'Price, if you sell it as it is ($)' : 'Price ($)', A.words().kind === 'food' ? num : Object.assign({required:true}, num)),
      h('label',{class:'f'}, 'Taxed?', h('select',{name:'tax'}, h('option',{value:'y'},'Yes, charge sales tax'), h('option',{value:'n'},'No sales tax on it'))),
      extraBoxes({}), warn, h('button',{class:'btn', type:'submit'}, 'Add'));
    f.addEventListener('submit', e => { e.preventDefault(); const fd = new FormData(f), t = String(fd.get('t') || '').trim(), price = +fd.get('price'), cost = fd.get('cost');
      if (!t) return toast('Type the name.'); if (!(price >= 0)) return toast('Type the price.');
      if (cost !== '' && price > 0 && +cost > price && okLoss !== t + '|' + cost + '|' + price){ okLoss = t + '|' + cost + '|' + price;
        return warn.replaceChildren(h('p',{class:'msg err'}, 'You\'d lose ' + money(+cost - price) + ' on each one. Check the two numbers. Right as they are? Tap Add again.')); }
      const it = {sku:'P' + Date.now().toString(36).toUpperCase(), t:t.slice(0, 120), cat:'', have:Math.max(0, Math.round(+fd.get('have') || 0)), min:0, sold30:0, cost:cost === '' ? null : Math.max(0, +cost || 0), price:Math.round(price * 100) / 100, vendor:'', lead:0, src:'stock', at:isoDay(new Date())};
      if (fd.get('tax') === 'n') it.tax = false; takeExtra(it, fd);
      items().push(it); A.save(); toast(t + ' added'); A.route(); });
    return f;
  }
  // Optional: kind, who you buy it from, the barcode, and for a game who it is for (Help me pick reads that).
  function extraBoxes(it, open){ const box = (n, lab, at) => h('label',{class:'f'}, lab, h('input', Object.assign({name:n, value:it[n] == null ? '' : String(it[n])}, at)));
    const list = (k, id) => h('datalist',{id}, [...new Set(items().map(x => x[k]).filter(Boolean))].sort().slice(0, 60).map(x => h('option',{value:x}))), num = {type:'number', min:'1', step:'1', inputmode:'numeric', style:'max-width:7em'};
    return h('details',{class:'addmore', open:open || null}, h('summary',null, isGames() ? 'Kind, vendor, barcode, players (optional)' : 'Kind, vendor, barcode (optional)'), h('div',{class:'grid'},
      box('cat', 'Kind', {type:'text', maxlength:'40', list:'invcats', placeholder:A.words().kind === 'food' ? 'e.g. Dairy' : isGames() ? 'e.g. Board games' : 'e.g. Gifts'}), box('vendor', 'Who you buy it from', {type:'text', maxlength:'60', list:'invvens'}), box('barcode', 'Barcode', {type:'text', maxlength:'20', inputmode:'numeric', autocomplete:'off'}),
      isGames() ? [box('pmin', 'Fewest players', num), box('pmax', 'Most players', num), box('age', 'Youngest age on the box', num), box('mins', 'Minutes to play', num)] : null, list('cat', 'invcats'), list('vendor', 'invvens'))); }
  function takeExtra(it, fd){ ['cat', 'vendor', 'barcode'].forEach(k => { if (!fd.has(k)) return; const x = String(fd.get(k) || '').trim(); if (x || k !== 'barcode') it[k] = x; else delete it[k]; });
    ['pmin', 'pmax', 'age', 'mins'].forEach(k => { if (!fd.has(k)) return; const x = Math.round(+fd.get(k)); if (x > 0 && x < 1000) it[k] = x; else delete it[k]; });
    if (it.pmax && !it.pmin) it.pmin = it.pmax; if (it.pmin && !(it.pmax >= it.pmin)) it.pmax = it.pmin; }
  // Round 3: a row opens, so a price, a cost or a count can be put right (own stock list; managers and the owner).
  let openRow = '';
  function editForm(it){ const f = h('form',{class:'grid stockedit'}), box = (n, lab, v, at) => h('label',{class:'f'}, lab, h('input', Object.assign({name:n, value:v == null ? '' : String(v)}, at))), num = {type:'number', step:'0.01', min:'0', inputmode:'decimal', style:'max-width:9em'}, whole = Object.assign({}, num, {step:'1', inputmode:'numeric'});
    f.append(box('t', 'Name', it.t, {type:'text', maxlength:'120', required:true}), box('have', 'How many you have now', it.have || 0, whole), box('cost', 'What it costs you ($)', it.cost, num), box('price', 'Price ($)', +it.price > 0 ? it.price : '', num), box('min', floorOnly(it) ? 'Never under' : 'Spare to keep', it.min || 0, whole),
      extraBoxes(it, true), h('div',{class:'row'}, h('button',{class:'btn sm', type:'submit'}, 'Save'), h('button',{class:'btn quiet sm', type:'button', onclick:() => { openRow = ''; A.route(); }}, 'Close')));
    f.addEventListener('submit', e => { e.preventDefault(); const fd = new FormData(f), t = String(fd.get('t') || '').trim(), was = JSON.stringify(it); if (!t) return toast('Type the name.');
      const n = k => Math.max(0, +fd.get(k) || 0); it.t = t.slice(0, 120); it.have = Math.round(n('have')); it.cost = fd.get('cost') === '' ? null : n('cost'); it.price = Math.round(n('price') * 100) / 100; it.min = Math.round(n('min')); takeExtra(it, fd);
      openRow = ''; A.save(); A.route(); A.undoToast(t + ' saved.', () => { const o = JSON.parse(was), L = items(), cur = L.find(x => x === it || (it.sku && x.sku === it.sku)); if (!cur) return; Object.keys(cur).forEach(k => delete cur[k]); Object.assign(cur, o); A.save(); A.route(); }); });
    return f; }
  const rowKey = it => it.sku || it.isbn || it.t;
  const nameCell = it => !canStock() || it.src === 'oneoff' ? h('b',null,it.t) : h('button',{class:'linkbtn stockrow', style:'text-align:left;padding-left:0', type:'button', 'aria-expanded':String(openRow === rowKey(it)), 'aria-label':'Change ' + it.t, onclick:() => { openRow = openRow === rowKey(it) ? '' : rowKey(it); A.route(); }}, h('b',null,it.t));
  // k09 (Jan 1 2027): three one-off items added, and Inventory said empty. They live on their own list, so it says so.
  // With Shopify they come in with everything else once they are sent.
  function oneOffs(){ const L = (((S().oneoff || {})[S().site] || {}).lines || []).filter(l => !(l.status === 'sent' && A.usesShopify && A.usesShopify())); if (!L.length || !A.viewOn('oneoff')) return null;
    const n = L.reduce((a, l) => a + (+l.qty || 1), 0);
    return h('p',{class:'card small oneoffline'}, h('b',null, n + ' one-off item' + (n === 1 ? '' : 's') + ', ' + money(L.reduce((a, l) => a + (+l.price || 0) * (+l.qty || 1), 0)) + ' at full price. '),
      A.ownStock && A.ownStock() ? 'They are counted in the numbers here. Tags and photos are on their own list. ' : 'They are on their own list and not in the numbers here. ', h('a',{href:'#/oneoff'}, 'See them ›')); }
  // Round 2 (k09): in a shop that keeps its stock here, one-off items count with the rest (rows, tile, money in stock).
  const ownOneOffs = () => A.ownStock && A.ownStock() && A.viewOn('oneoff') ? (((S().oneoff || {})[S().site] || {}).lines || []).map(l => ({t:l.title, sku:l.code, cat:l.cat || '', have:+l.qty || 1, min:0, cost:l.cost == null ? null : +l.cost, price:+l.price || 0, src:'oneoff'})) : [];
  A.stockOwn = () => items().concat(ownOneOffs()); // the Stock tile counts the same list
  // k10 (Jan 1 2027): what is sitting on the shelf, and the money in it. Only from real sales numbers: with none, it says so.
  function notMoving(list){
    const any = list.some(it => sold30(it) > 0), box = h('details',{class:'card notmoving'}, h('summary',null, h('b',null,'Not moving')));
    if (!any){ box.append(h('p',{class:'small muted'}, 'No sales numbers yet, so the app can\'t say what is not moving. They come from ' + (A.usesShopify && A.usesShopify() ? 'Shopify.' : 'sales rung up in this app.'))); return box; }
    const young = it => !isBk() && it.at && it.at > A.addDays(isoDay(new Date()), -30); // added in the last 30 days: too soon to say
    const slow = list.filter(it => it.src !== 'supply' && !young(it) && +it.have > 0 && (+it.have / (sold30(it) / 30) > 180)).map(it => ({it, tied:it.src === 'consign' ? 0 : (+it.have || 0) * (+it.cost || 0)})).sort((a, b) => b.tied - a.tied);
    const sum = slow.reduce((a, x) => a + x.tied, 0), noCost = slow.filter(x => x.it.src !== 'consign' && !(+x.it.cost > 0)).length;
    box.querySelector('summary').append(' · ' + (slow.length ? slow.length + (slow.length === 1 ? ' item' : ' items') + ', ' + money(sum) + ' tied up' : 'nothing right now'));
    if (slow.length) box.append(h('p',{class:'small muted'}, 'In stock, with no sales in 30 days or more than 6 months of stock at this pace. Just came in? Give it time.' + (noCost ? ' ' + noCost + ' with no cost typed ' + (noCost === 1 ? 'is' : 'are') + ' not in the total.' : '')),
      h('ul',{class:'list'}, slow.slice(0, 40).map(x => h('li',null, h('b',null, x.it.t), ' · ' + x.it.have + ' on hand · ' + perDaySay(x.it) + (x.tied ? ' · ' + money(x.tied) + ' tied up' : '')))),
      slow.length > 40 ? h('p',{class:'small muted'}, 'And ' + (slow.length - 40) + ' more.') : '');
    return box; }
  // Round 2 (k10): cash stuck in sealed boxes, and the budget that helps was switched off with nothing pointing to it.
  function budgetLine(value){
    if (isBk() || !['manager', 'owner'].includes(S().tier) || !A.VIEWS.buybudget || !(value > 0) || !items().some(it => sold30(it) > 0)) return null;
    const on = A.viewOn('buybudget'); if (!on && S().tier !== 'owner') return null;
    return h('p',{class:'small budgetline'}, 'You have ' + money(value) + ' in stock now. Before you order more: ', h('a',{href:'#/buybudget'}, on ? 'Buying budget: what you can spend ›' : 'Buying budget is off. See it and turn it on ›')); }
  function inventory(v){
    v.append(head('Stock · '+A.site().name, 'Inventory and reorders', 'What you have, what is running low, and a suggested order per vendor.'+(A.demo ? ' Demo: made-up stock.' : '')));
    const days = S().cover || 14;
    const list = items(), singles = ownOneOffs();
    // A real store with nothing in yet: no wall of zeros, just what fills it (the card above, fillin.js) and the
    // two ways in (Christian, Dec 9 2026). The demo's made-up stock never shows in a real store (shell.js).
    if (!list.length && !singles.length && !A.demo){
      // Wave 5 (zv287): a store with another register sees its own way in, not Shopify and book words
      const shop = A.ownStock ? !A.ownStock() && A.usesShopify() : true, cnt = A.VIEWS.count && A.viewOn('count');
      v.append(h('div',{class:'card'}, h('h2',null,'No stock in the app yet'),
        h('p',null, shop ? (isBk() ? 'Your titles' : 'Your items') + ', counts and costs come in from Shopify once it is connected, and stay in step every 15 minutes. No Shopify? Count a shelf and add what you find.'
          : 'Add the products you sell, with what each costs you.' + (cnt && isBk() ? ' Or count a shelf and add what you find.' : '')),
        shop ? null : addForm(),
        h('div',{class:'row'}, shop ? h('a',{class:'btn',href:'#/shopify'},'Connect Shopify') : A.VIEWS.bringin && S().tier === 'owner' ? h('a',{class:'btn',href:'#/bringin'},'Bring in a list from another system') : null, cnt && (shop || isBk()) ? h('a',{class:'btn ghost',href:'#/count'},'Count a shelf') : null,
          !shop && !A.registerPicked() && A.viewOn('shopify') ? h('a',{class:'btn ghost',href:'#/shopify'},'I use Shopify: connect it') : null)));
      return;
    }
    const low = ownNow() ? A.toReorder() : list.filter(isLow);
    const value = list.concat(singles).reduce((t,it) => t + it.have * (it.cost || 0), 0), noCost = list.concat(singles).filter(it => it.have > 0 && it.cost == null).length;
    v.append(h('div',{class:'grid g3'},
      h('div',{class:'card stat'}, h('b',null,String(list.length + singles.length)), h('span',null, isBk() ? 'titles and items' : 'items')),
      h('div',{class:'card stat warnc'}, h('b',null,String(low.length)), h('span',null, ownNow() ? (low.length === 1 ? 'item to reorder' : 'items to reorder') : 'at or below minimum')),
      h('div',{class:'card stat good'}, h('b',null,money(value)), h('span',null,'stock at cost' + (!isBk() && noCost ? ' (' + noCost + ' with no cost typed)' : '')))));
    if (A.ownStock && A.ownStock()) v.append(h('details',{class:'card addstock',open:A.param && A.param() === 'add' ? '' : null}, h('summary',null, h('b',null, addSay())), addForm()));
    const oo = oneOffs(); if (oo) v.append(oo);

    const tb = h('tbody');
    list.concat(singles).forEach(it => { tb.append(h('tr',null,
      h('td',null, nameCell(it), h('div',{class:'small muted'}, it.a || '', it.isbn ? ' · ISBN '+it.isbn : (realSku(it) ? ' · '+it.sku : ''), A.gameSay(it) ? ' · ' + A.gameSay(it) : '', inbound(it) ? ' · ' + inbound(it) + ' on the way' : '', it.tax === false ? ' · no sales tax' : '', it.isbn && !isbnOk(it.isbn) ? h('span',{class:'chip amber'},'check ISBN') : null)),
      h('td',null, !isBk() && it.src === 'stock' ? it.cat || '—' : h('span',{class:'chip '+(it.src==='consign'?'amber':it.src==='used'?'grey':'')}, {stock:'New',used:'Used',consign:'Consignment',supply:'Supply',oneoff:'One-off'}[it.src]||it.src)),
      h('td',null, String(it.have), it.src !== 'oneoff' && (ownNow() ? reorder(it, days) > 0 : isLow(it)) ? h('span',{class:'chip amber'},'low') : null),
      h('td',it.src === 'oneoff' ? {} : {'data-k':'sug'}, it.src === 'oneoff' ? '—' : String(reorder(it, days))),
      h('td',null, it.price ? money(it.price) : '—')));
      if (canStock() && openRow === rowKey(it) && it.src !== 'oneoff') tb.append(h('tr',{class:'stockeditrow'}, h('td',{colspan:'5'}, editForm(it)))); });
    const wc = A.wasteStock && A.wasteStock(); if (wc) v.append(...wc);
    v.append(h('div',{class:'card'}, h('h2',null,'Stock'), canStock() ? h('p',{class:'small muted'}, 'Tap a name to change its price, cost or count.') : null,
      h('div',{class:'tablewrap',tabindex:'0',role:'region','aria-label':'Stock table'},
        h('table',{class:'t'}, h('thead',null,h('tr',null,h('th',null,'Item'),h('th',null, isBk() ? 'Type' : 'Kind'),h('th',null,'On hand'),h('th',null,'Suggested order'),h('th',null,'Price'))), tb))));

    // suggested orders grouped by vendor, downloadable as CSV for the distributor's order form. k02: it shows what sells a
    // day and each item's own days, and the numbers change as you type (they waited for a tap outside the box).
    const body = h('div',{class:'sugbody'});
    const now = () => S().cover || 14, sync = []; // sync: fills each line again in place, so the box being typed in stays
    const cells = () => [...tb.children].filter(r => !r.classList.contains('stockeditrow')).forEach((tr, i) => { const c = tr.querySelector('[data-k=sug]'); if (c && list[i]) c.textContent = String(reorder(list[i], now())); });
    const draw = () => { const days = now(), open = new Set([...body.querySelectorAll('details[open]')].map(d => d.dataset.v)), byVendor = {};
      cells(); body.replaceChildren(); sync.length = 0;
      list.forEach(it => { if (reorder(it, days)) (byVendor[it.vendor || ''] = byVendor[it.vendor || ''] || []).push(it); });
      if (!Object.keys(byVendor).length) body.append(h('p',{class:'muted'},'Nothing to order right now.'));
      for (const ven in byVendor){
        const its = byVendor[ven], rows = () => its.map(it => [it.isbn || realSku(it) || it.barcode || '', it.t, reorder(it, now()), it.cost]).filter(r => r[2]), say = h('div',{class:'small muted'});
        const sum = () => { const r = rows(); say.textContent = r.length + (r.length === 1 ? ' line' : ' lines') + ' · about ' + money(r.reduce((t, x) => t + x[2] * (x[3] || 0), 0)) + ' at cost'; };
        sum(); sync.push(sum);
        // the whole sum, so the days and the number always agree; each part can be changed here
        const line = it => { const b = h('b'), cost = h('span'), why = h('div',{class:'small muted sugwhy'});
          const put = () => { const q = reorder(it, now()), cov = coverOf(it, now()), lead = +it.lead || 0, spare = +it.min || 0, have = +it.have || 0, d = sold30(it) / 30, n = x => Math.round(x * 10) / 10;
            b.textContent = q + ' × ' + it.t; cost.textContent = +it.cost > 0 ? ' · ' + money(q * it.cost) : ' · no cost typed';
            const sale = n(d * cov), onWay = n(d * lead), need = floorOnly(it) ? Math.max(d * (cov + lead), spare) : d * (cov + lead) + spare;
            why.textContent = perDaySay(it).replace(/^./, x => x.toUpperCase()) + ', ' + have + ' on hand. ' + (d ? 'Need ' + sale + ' for ' + cov + ' day' + (cov === 1 ? '' : 's') + (lead ? ' + ' + onWay + ' while you wait ' + lead + ' day' + (lead === 1 ? '' : 's') + ' for delivery' : '') : 'Need 0 for sales') +
              (floorOnly(it) ? (spare > d * (cov + lead) ? ', but never under ' + spare : '') : spare ? ' + ' + spare + ' spare' : '') + ' = ' + n(need) + ', less ' + have + ' on hand' + (inbound(it) ? ' and ' + inbound(it) + ' on the way' : '') + (+it.pack > 1 ? ', in packs of ' + it.pack : '') + '.'; };
          put(); sync.push(put);
          const nb = (k, lab, val, min, al) => h('label',null, lab + ' ', h('input',{type:'number',min:String(min),max:k === 'min' ? '999' : '90',inputmode:'numeric',value:String(val),style:'width:4.5em','aria-label':al + it.t,
            oninput:e => { const x = Math.round(+e.target.value); if (e.target.value === '' || !(x >= min)) return; it[k] = Math.min(k === 'min' ? 999 : 90, x); A.save(true); cells(); sync.forEach(f => f()); }, onchange:() => A.save()}));
          return h('li',null, b, cost, why, h('div',{class:'row small'}, nb('cover', 'Days to cover', coverOf(it, days), 1, 'Days to cover for '), nb('lead', 'Delivery days', +it.lead || 0, 0, 'Delivery days for '), nb('min', floorOnly(it) ? 'Never under' : 'Spare', +it.min || 0, 0, 'Spare to keep for '))); };
        body.append(h('div',{class:'item'}, h('b',null,ven || 'No vendor set'), say,
          h('details',{class:'small suglines','data-v':ven,open:open.has(ven) || null}, h('summary',null,'What to order, and why'), h('ul',{class:'list'}, its.map(line))),
          h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:()=>download('order-'+(ven || 'no-vendor').replace(/\W+/g,'-').toLowerCase()+'-'+isoDay(new Date())+'.csv','text/csv',toCsv([isBk() ? ['ISBN or SKU','Title','Quantity','Unit cost'] : ['SKU','Item','Quantity','Unit cost'], ...rows()]))},'Download order (.csv)'), ownNow() ? [
            h('button',{class:'btn ghost sm',type:'button','aria-label':'Copy order text, ' + (ven || 'no vendor'),onclick:e => A.copy('Order from ' + A.site().name + '\n' + rows().map(r => r[2] + ' × ' + r[1] + (r[0] ? ' (' + r[0] + ')' : '')).join('\n'), e.target)},'Copy order text'),
            h('button',{class:'btn ghost sm',type:'button','aria-label':'Mark ordered, ' + (ven || 'no vendor'),onclick:() => markOrdered(ven, its)},'Mark ordered')] : null)));
      } };
    // Ordered outside the app: it waits in Receiving, and these lines come off the suggestion until the box is here.
    const markOrdered = (ven, its) => { const lines = its.map(it => ({it, q:reorder(it, now())})).filter(x => x.q > 0); if (!lines.length) return; const s = S(), id = A.uid(), lead = Math.max(0, ...lines.map(x => +x.it.lead || 0)); s.receiving = s.receiving || [];
      s.receiving.unshift({id, site:s.site, ven:ven || 'No vendor set', ref:'', eta:lead ? A.addDays(isoDay(new Date()), lead) : '', at:isoDay(new Date()), status:'ordered', charges:[], by:A.me ? A.me() : '',
        lines:lines.map(({it, q}) => ({id:A.uid(), code:it.isbn || it.sku || it.barcode || '', t:it.t, a:it.a || '', qty:q, cost:it.cost == null ? null : +it.cost, price:+it.price > 0 ? +it.price : null, got:0, bad:0, quote:'', check:''}))});
      A.save(); A.route(); A.undoToast('Marked ordered. It waits in Receiving.', () => { S().receiving = S().receiving.filter(x => x.id !== id); A.save(); A.route(); }); };
    draw();
    v.append(h('div',{class:'card'}, h('h2',null,'Suggested orders'),
      h('label',{class:'f'},'Cover this many days of sales after the order arrives',
        h('input',{type:'number',min:'1',max:'90',value:String(days),oninput:e => { if (!(+e.target.value > 0)) return; S().cover = Math.min(90, Math.max(1, Math.round(+e.target.value))); A.save(true); draw(); },
          onchange:e => { if (!(+e.target.value > 0)){ S().cover = 14; e.target.value = '14'; draw(); } A.save(); }})),
      list.some(fresh) ? h('p',{class:'small muted'}, 'Food that goes off quickly starts at 4 days. Change any item\'s days under its vendor.') : null, budgetLine(value), body));
    v.append(notMoving(list));
    if (!A.demo && A.usesShopify && !A.usesShopify() && !(A.ownStock && A.ownStock())) v.append(h('details',{class:'card'}, h('summary',null,'Add a product'), addForm()));
    if (A.demo || list.some(i => i.src === 'consign')) v.append(h('p',{class:'small muted'},'Consignment example: selling "'+((list.find(i=>i.src==='consign')||{}).t || (isBk() ? 'a consigned book' : 'a consigned item'))+'" at '+money(20)+' means the consignor is owed '+money(owed(list.find(i=>i.src==='consign')||{split:0.6},20))+' at the next payout.'));
  }

  // Meals: who the food was for decides how much counts (2026 federal rules). The app applies the share in Tax year.
  const MEALS = [
    {k:'contact', t:'With a customer, vendor, author or other business contact', share:0.5, line:'24b', need:'Who was there and what business you talked about.'},
    {k:'travel', t:'While traveling overnight for the business', share:0.5, line:'24b', need:'Where you went and why.'},
    {k:'party', t:'A party or treat for the whole staff (holiday party, team celebration)', share:1, line:'27a', need:'What it was for. It must be open to all staff, not just managers.'},
    {k:'public', t:'Food for customers or the public at a store event (signing, story time, open house)', share:1, line:'8', need:'The event and that the food was free to anyone who came.'},
    {k:'meeting', t:'Food at a staff meeting or training', share:0.5, line:'24b', need:'The meeting, who came and what it covered.'},
    {k:'staff', t:'Meals for staff at work, for the store\'s convenience (working through lunch)', share:0, line:'—', need:'Since 2026 these no longer count.'},
    {k:'self', t:'Just me, on a regular work day', share:0, line:'—', need:'Your own meals do not count.'}];
  const mealOf = x => MEALS.find(m => m.k === x.meal) || null;
  // What proof an expense still needs: shown on each line so it can be fixed on the spot.
  // Anchor 6 (a03, a04, a07): rent, payroll and utilities are paid by bank transfer or lease, so no receipt is asked for
  // fixp12 (p28 #6): an owner draw is a transfer to yourself: the bank statement is its record, no receipt
  const NO_RCPT = ['Rent or mortgage', 'Utilities', 'Payroll', 'Payroll taxes', 'Owner draw or personal'];
  const noRcptOk = x => NO_RCPT.includes(x.cat);
  const missing = x => { const out = []; if (!x.receipt && !noRcptOk(x) && (+x.amt || 0) >= 0) out.push('receipt photo');
    if (x.cat === 'Meals (business)'){ if (!x.meal) out.push('who the meal was for'); else if (mealOf(x).share > 0){ if (!x.who) out.push('who was there'); if (!x.why) out.push('business reason'); } }
    return out; };

  function shrink(file, max){ return new Promise(res => { const img = new Image();
    img.onload = () => { const sc = Math.min(1, (max || 1100) / Math.max(img.width, img.height)), cv = document.createElement('canvas');
      cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(img.src); res(cv.toDataURL('image/jpeg', 0.7)); };
    img.onerror = () => res(null); img.src = URL.createObjectURL(file); }); }
  const R = {
    async save(x, data){ if (A.demo || !A.sb){ S().receiptsLocal = S().receiptsLocal || {}; S().receiptsLocal[x.id] = data; return; }
      const r = await A.sb.from('receipts').upsert({exp_id:x.id, site:x.site, image:data}); if (r.error) throw new Error(/relation|receipts/.test(r.error.message) ? 'Receipt photos need supabase/receipts.sql run once in Supabase.' : r.error.message); },
    async get(x){ if (A.demo || !A.sb) return (S().receiptsLocal || {})[x.id] || null;
      const r = await A.sb.from('receipts').select('image').eq('exp_id', x.id).maybeSingle(); if (r.error) throw r.error; return r.data && r.data.image; }};
  // A receipt is proof for the IRS, so it's kept big enough to read (about 1500 px, well under the table's limit).
  // Returns '' when saved, else what went wrong (quiet: the caller says it).
  async function addReceipt(x, file, quiet){ const data = typeof file === 'string' ? file : await shrink(file, 1500); if (!data){ if (!quiet) toast('That photo could not be opened.'); return 'That photo could not be opened.'; }
    try { await R.save(x, data); x.receipt = true; A.save(); if (!quiet) toast('Receipt saved'); return ''; } catch(e){ if (!quiet) toast(e.message || String(e)); return e.message || String(e); } }
  // Dec 27 (a03): the photo picked on the form, kept across a redraw (a sync redraws the screen; the file box comes back
  // empty, and the photo was dropped while the typed numbers came back). Per store, until the expense is saved.
  let held = null, billSaved = null;
  // Dec 27 (security read): dropped when the store tablet locks or someone else taps in
  // Dec 27 (a04): leaving Expenses mid-entry lost every typed box (the photo stayed). A draft per person and store keeps
  // date, category, amount, month covered, paid to and note until Add expense or Clear (this tab only).
  // w37 (a01): the paid/due choice, the due date and the meal boxes come back too (a bill came back as "Paid already")
  const DRAFT = 'ss-expdraft', DF = ['date', 'cat', 'amt', 'payee', 'note', 'covers', 'when', 'due', 'meal', 'who', 'why', 'unit'];
  let draft = null; try { draft = JSON.parse(sessionStorage.getItem(DRAFT) || 'null'); if (draft) draft.away = true; } catch(e){}
  const keepDraft = d => { draft = d; try { if (d) sessionStorage.setItem(DRAFT, JSON.stringify(d)); else sessionStorage.removeItem(DRAFT); } catch(e){} };
  window.addEventListener('hashchange', () => { if (draft && !/^#\/expenses/.test(location.hash)) draft.away = true; });
  // Dec 27 (security read of v397): the lock drops the photo too; say so once on the next visit
  let photoGone = false;
  // fixw36 (a07): no category is picked for you (rent saved as "Inventory purchases"). The last one this person picked
  // comes back next time: in memory only, per person and store; the store tablet's lock clears it.
  let lastCat = {};
  document.addEventListener('ss-lock', () => { if (held) photoGone = true; held = null; keepDraft(null); lastCat = {}; });

  const addDaysIso = n => A.addDays(isoDay(new Date()), n);
  // Wave 10 (zv334): "Food and ingredients" shows for food kinds (café, bakery, restaurant), or once a store has used it
  const FOOD = 'Food and ingredients';
  // w27 (a04): a café or restaurant buys food, so it comes first (the default); Inventory purchases stays in the list
  A.expCats = () => { const food = !!(A.words && A.words().kind === 'food'), CAR = 'Vehicle (actual costs)', L = (A.noCounter && A.noCounter() ? [...A.D.EXP_CATS.slice(0, 3), CAR, ...A.D.EXP_CATS.slice(3).filter(c => c !== CAR)] : A.D.EXP_CATS).filter(c => c !== FOOD || food || (S().exp || []).some(x => x.cat === FOOD && x.site === S().site));
    return food ? [FOOD].concat(L.filter(c => c !== FOOD)) : L; };
  // kinds (k05): gas was hunted for and logged as Supplies. The saved category stays the same; the list says "Gas" first,
  // so typing "gas" finds it. A kind that drives to its customers sees it near the top.
  A.expCatSay = c => c === 'Vehicle (actual costs)' ? 'Gas, car and van (actual costs, not mileage)' : c;
  const COVER = ['Rent or mortgage', 'Utilities'];
  const coverSay = x => x.covers ? ' · covers '+new Date(x.covers+'-15T12:00:00').toLocaleString('en-US', {month:'long', year:'numeric'}) : '';
  // fixp5 (p13): expenses someone else logged over the owner's "Buy supplies up to" limit wait for the owner to look over
  // (Needs you and the top of Expenses). Information only: nothing is blocked, and the limit stays the owner's.
  const ownerNow = () => S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const byOthers = () => { const s = S(), hb = ((s.handbook || {})[s.site] || {}).away || {}, R = window.SSReferee, lim = +((hb.lim || {}).supplies != null ? hb.lim.supplies : R && R.LIMIT_DEFAULTS ? R.LIMIT_DEFAULTS.supplies : 40) || 0;
    return {lim, L:ownerNow() ? (s.exp || []).filter(x => x.by && !x.seen && x.site === s.site && (+x.amt || 0) > lim) : []}; };
  // fixp9 (p19): a likely copy: same store, same amount, same payee (or note) within 7 days. saved: x is in the list.
  const twinOf = (x, saved) => { const k = y => String(y.payee || y.note || '').trim().toLowerCase(), t = Date.parse(x.date);
    return k(x) ? (S().exp || []).find(y => y !== x && (saved || y.id !== x.id) && !y.notStore && y.site === x.site && +y.amt === +x.amt && k(y) === k(x) && Math.abs(Date.parse(y.date) - t) <= 7 * 864e5) || null : null; };
  const expWho = x => String(x.by).replace(' (sample)', '').split(/[ @]/)[0];
  function lookOver(r){ const seen = L => { const at = new Date().toISOString(); L.forEach(x => { x.seen = at; }); A.save(); A.route(); };
    return h('div',{class:'card soft explook'}, h('h2',null,'Logged by others: look over ('+r.L.length+')'), h('p',{class:'small muted'},'Over your '+money(r.lim)+' supplies limit. Nothing is blocked; this is so you know.'),
      h('ul',{class:'list'}, r.L.map(x => h('li',null, money(+x.amt)+' · '+(x.payee || x.cat)+' · '+A.fmtDate(x.date)+' · '+expWho(x)+(x.note ? ' · '+x.note : '')+' ',
        h('button',{class:'linkbtn small',type:'button',onclick:() => seen([x])},'Looked over')))),
      r.L.length > 1 ? h('button',{class:'btn ghost sm',type:'button',onclick:() => seen(r.L)},'Mark all looked over') : null); }
  if (window.SSAreas && SSAreas.needs) SSAreas.needs.push(() => { const r = byOthers(), n = r.L.length; if (!n) return [];
    const x = r.L[0]; return [{t:(n > 1 ? n+' expenses' : 'An expense')+' over '+money(r.lim)+' logged by others: '+expWho(x)+' '+money(+x.amt)+' '+(x.payee || x.cat)+(n > 1 ? ' and more' : '')+'. Look over ›', href:'#/expenses', area:'money'}]; });
  function expenses(v){
    v.append(head('Money · '+A.site().name, 'Expenses', 'Log receipts the week you spend. Owners see totals by category on Today.'));
    { const r = byOthers(); if (r.L.length) v.append(lookOver(r)); } // fixp5 (p13)
    const D = A.D, ex = S().exp;
    const lk = A.personKey ? A.personKey(S().site) : S().site;
    const cat = h('select',{name:'cat',required:true}, h('option',{value:''},'Pick one'), A.expCats().map(c => h('option',{value:c},A.expCatSay(c))));
    if (lastCat[lk] && A.expCats().includes(lastCat[lk])) cat.value = lastCat[lk];
    const cat0 = cat.value;
    // fixw38 (a04): the remembered category says so ("Inventory purchases (last used) · change"), so a food bill is not
    // logged as the last thing picked. Rent and utilities are not remembered (once a month).
    const lastHint = cat0 ? h('span',{class:'small lastcat'}, cat0+' (last used) · ', h('button',{class:'linkbtn small',type:'button',onclick:() => {
      cat.value = ''; cat.dispatchEvent(new Event('change', {bubbles:true})); cat.focus(); }},'change')) : null;
    if (lastHint) cat.addEventListener('change', () => { lastHint.style.visibility = cat.value !== cat0 ? 'hidden' : ''; }); // its line stays: Add expense never moves
    const where = h('span',{class:'small muted',hidden:true}, 'Food cost (cost of goods). Money counts it the week you pay. Tax year counts it in cost of goods sold, less food still on hand at year end.');
    const amt = h('input',{type:'number',name:'amt',step:'0.01',min:'0',required:true});
    const meal = h('select',{name:'meal'}, h('option',{value:''},'Pick one'), MEALS.map(m => h('option',{value:m.k}, A.words().isBook ? m.t : m.t.replace('vendor, author or other', 'vendor or other'))));
    const share = h('p',{class:'small'});
    const mealBox = h('div',{class:'grid',hidden:true},
      h('label',{class:'f'},'Who was the food for?', meal), share,
      h('label',{class:'f'},'Who was there', h('input',{type:'text',name:'who',maxlength:'160',placeholder:'Names, or "all 6 staff"'})),
      h('label',{class:'f'},'Business reason', h('input',{type:'text',name:'why',maxlength:'160',placeholder:A.words().isBook ? 'e.g. planning the holiday window with the author' : 'e.g. talking over next month with a supplier'})));
    const photo = h('input',{type:'file',name:'photo',accept:'image/*',capture:'environment','aria-label':'Receipt photo'});
    let shot = held && held.site === S().site && held.by === ((A.me && A.me()) || '') ? held.data : null;
    const thumb = h('div',{class:'row rcptthumb'});
    const goneNote = photoGone && !shot ? h('p',{class:'small msg photogone',role:'status'},'The tablet locked, so the receipt photo was cleared for privacy. Take the photo again.') : null; photoGone = false;
    const drawThumb = () => { thumb.hidden = !shot; thumb.replaceChildren(...(shot ? [h('img',{src:shot,alt:'Receipt photo',style:'max-height:64px;max-width:64px;border-radius:6px'}),
      h('span',{class:'small'},'✓ Photo attached'), h('button',{class:'linkbtn small',type:'button',onclick:() => { shot = null; held = null; photo.value = ''; drawThumb(); if (rr) rr.read(null); }},'Remove photo')] : [])); };
    // A location with rental units (staymoney.js): which unit this was for, so Rental money shows profit per unit.
    const units = A.stayUnits ? A.stayUnits() : [];
    const unitBox = units.length ? h('label',{class:'f'}, A.noCounter() ? 'For which house? (optional)' : 'Which unit', h('select',{name:'unit'}, h('option',{value:''}, A.noCounter() ? 'Not for one house' : 'Shared by all units'), units.map(u => h('option',null,u)))) : null;
    const upd = () => { const isMeal = cat.value === 'Meals (business)'; mealBox.hidden = !isMeal; meal.required = isMeal; where.hidden = cat.value !== FOOD;
      const m = MEALS.find(o => o.k === meal.value), a = +amt.value || 0;
      share.textContent = !m ? 'Pick who it was for: it decides how much counts.' : (m.share === 1 ? 'All of it counts' : m.share ? 'Half counts' : 'None of it counts') +
        (a ? ' (' + money(a * m.share) + ' of ' + money(a) + ').' : '.') + ' ' + m.need; };
    [cat, meal, amt].forEach(el => el.addEventListener('input', upd));
    // Anchor 9 (a03, a04): rent or utilities paid ahead: the month it covers (the Weekly summary spreads it there)
    // w30 (a03): the month is asked, not guessed ("Pick a month"), and its slot keeps its height for every category, so
    // picking Rent never moves Add expense
    const covSel = h('select',{name:'covers'}), covAsk = h('span',null,'This covers'), covBox = h('label',{class:'f covers',hidden:true,style:'grid-template-columns:1fr'}, covAsk, covSel); // .covers is also findit's tile grid
    const covNo = h('p',{class:'small muted covno'},'Rent or utilities? You pick the month they are for here.');
    const covSlot = h('div',{class:'covslot',style:'min-height:4.6rem'}, covBox, covNo);
    const covUpd = () => { const d = form.date.value || isoDay(new Date()), k = d.slice(0, 7), nx = A.addDays(k+'-01', 32).slice(0, 7), was = covSel.value;
      covBox.hidden = !COVER.includes(cat.value); covNo.hidden = !covBox.hidden;
      covAsk.textContent = cat.value === 'Utilities' ? 'Which month is this bill for?' : 'Which month is this rent for?';
      covSel.replaceChildren(h('option',{value:''},'Pick a month'), ...[k, nx].map(m => h('option',{value:m, selected:m === was}, new Date(m+'-15T12:00:00').toLocaleString('en-US', {month:'long', year:'numeric'})))); };
    cat.addEventListener('input', covUpd); cat.addEventListener('change', covUpd);
    // Dec 27 (a07): a date in a month the owner closed (Money > Last month) gets one line; it still saves
    const cw = h('p',{class:'small warnc closedwarn',hidden:true}), cwUpd = el => { const t = A.closedWarn ? A.closedWarn(el.value) : ''; cw.textContent = t; cw.hidden = !t; };
    // w23 (a04): "not paid yet, due Jan 7" is a bill to pay (Bills and accounts), not money spent. Managers and owners.
    const dueDate = h('input',{type:'date',name:'due',value:addDaysIso(30),'aria-label':'Due on',hidden:true});
    const payBox = A.billAdd && A.RANK[S().tier] >= A.RANK.manager ? h('div',{class:'row paidwhen',role:'radiogroup','aria-label':'Paid yet?'},
      h('label',{class:'small'}, h('input',{type:'radio',name:'when',value:'paid',checked:true,onchange:() => { dueDate.hidden = true; }}), ' Paid already'),
      h('label',{class:'small'}, h('input',{type:'radio',name:'when',value:'due',onchange:() => { dueDate.hidden = false; }}), ' Due on '), dueDate) : null;
    const form = h('form',{class:'card grid'},
      h('label',{class:'f'},'Date', h('input',{type:'date',name:'date',value:isoDay(new Date()),required:true,oninput:e => { cwUpd(e.target); covUpd(); }})), cw,
      h('label',{class:'f'},'Category', cat, lastHint, where),
      h('label',{class:'f'},'Amount ($)', amt), payBox,
      h('label',{class:'f'},'Paid to (optional)', h('input',{type:'text',name:'payee',maxlength:'80',placeholder:'Store, company or person'})),
      h('label',{class:'f'},'Note', h('input',{type:'text',name:'note',maxlength:'120'})),
      // Dec 27 (a03): boxes that show for one category (Rent: This covers; Meals: who it was for) come after the boxes
      // everyone fills, so picking Rent never moves Amount, Paid to or Note while you type
      covSlot, mealBox,
      unitBox,
      h('label',{class:'f'},'Receipt photo (keep it for the IRS)', photo), thumb,
      h('button',{class:'btn',type:'submit'},'Add expense'));
    // Take the photo first and the app fills the form from it (receiptread.js); you check and press Add expense.
    let pre = A.expPrefill ? A.expPrefill(form, cat) : null; // turnover supplies being bought (turnover.js)
    // A bill marked paid (bills.js, "Log it as an expense"): fill the form from it; you check and press Add expense.
    let fromBill = null; try { fromBill = JSON.parse(sessionStorage.getItem('ss-exp-prefill') || 'null'); sessionStorage.removeItem('ss-exp-prefill'); } catch(e){}
    if (fromBill && !pre){ form.date.value = fromBill.date || form.date.value; amt.value = fromBill.amt || ''; form.payee.value = fromBill.payee || ''; form.note.value = fromBill.note || '';
      if (D.EXP_CATS.includes(fromBill.cat)) cat.value = fromBill.cat;
      // v404: a bill being logged keeps its month (the one it was paid in) picked, so it still saves in one tap; it can be changed
      if ((fromBill.bill || fromBill.covers) && COVER.includes(cat.value)){ covUpd(); covSel.value = fromBill.covers || String(form.date.value || '').slice(0, 7); }
      // Wave 8 (zv319 #1): Money's "Add stock bought" lands here, the one home for stock bought
      pre = h('p',{class:'msg small'}, fromBill.from === 'usual' ? '🧾 Filled in from last time (a guess from Expenses). Check the amount and date, then press Add expense.' /* fixp6 (p13) */ : fromBill.from === 'stock' ? '📦 Stock bought: what you paid a supplier for '+(A.words && A.words().kind === 'food' ? 'food you cook and sell' : 'things you resell')+'. Type the amount and who you paid, then press Add expense. Money and the Weekly summary count it the week you pay; Tax year counts it when it sells.'
        : '🧾 From the bill you marked paid. Check the category and amount, add the receipt if you have one, then press Add expense.'); } else fromBill = null;
    if ((fromBill || pre) && payBox) payBox.remove(); // a bill being paid, or a purchase being made: it is paid
    const rr = A.receiptReader ? A.receiptReader.attach({form, date:form.date, payee:form.payee, amt, cat, note:form.note, meal, list:() => ex, hasPhoto:() => !!shot}) : null;
    // Anchor 6 (a04): say "reads it" only when reading is switched on (the same test as receiptread.js)
    // w37 (a03): and not when this store's reading isn't switched on yet (receiptread.js off/check): "Photo kept as proof"
    const RR = A.receiptReader || {}, reads = (A.demo || !A.ai || A.ai.ready()) && !(RR.off && !A.demo && RR.off());
    const noRead = '📷 Receipt photo (kept as proof for the IRS)';
    if (rr){ form.insertBefore(photo.parentNode, form.firstChild); const lbl = photo.parentNode.firstChild; lbl.textContent = reads ? '📷 Receipt photo (the app reads it and fills in the rest)' : noRead;
      const tip = reads ? h('p',{class:'small rrtip'}, h('b',null,'Quickest: '), 'take the receipt photo first. Check what it fills in, then press Add expense. The photo is kept as your proof for the IRS.') : null;
      if (tip) form.insertBefore(tip, form.firstChild);
      if (reads && RR.offCheck && !A.demo) RR.offCheck().then(o => { if (o){ lbl.textContent = noRead; if (tip) tip.remove(); } });
      // Dec 27 (a04): the explainers go under Add expense, so the button stays under the fields on a phone
      form.append(rr.box); }
    photo.parentNode.after(thumb); if (goneNote) thumb.before(goneNote); drawThumb();
    photo.addEventListener('change', async () => { const fl = photo.files[0]; if (!fl) return; const d = await shrink(fl, 1500); if (!d) return toast('That photo could not be opened.');
      shot = d; held = {site:S().site, by:(A.me && A.me()) || '', data:d}; drawThumb(); if (rr) rr.read(shot); });
    const fut = h('div',{class:'msg small futask',role:'alert',hidden:true});
    const futAsk = (x, sig) => { const d = new Date(x.date+'T12:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric'}),
        n = Math.round((new Date(x.date+'T12:00:00') - new Date(addDaysIso(0)+'T12:00:00')) / 864e5);
      const go = () => { fut.hidden = true; form.requestSubmit(); };
      fut.replaceChildren(h('p',null, d+' is '+(n === 1 ? 'tomorrow' : 'in '+n+' days')+'. '+(payBox ? 'Save as a bill due then?' : 'Save it anyway?')),
        h('div',{class:'row'}, payBox ? h('button',{class:'btn sm',type:'button',onclick:() => { const r = form.querySelector('input[name=when][value=due]'); r.checked = true; dueDate.hidden = false; dueDate.value = x.date; go(); }},'Bill') : null,
          h('button',{class:payBox ? 'btn ghost sm' : 'btn sm',type:'button',onclick:() => { form.dataset.later = sig; go(); }},'Save anyway')));
      fut.hidden = false; fut.scrollIntoView({block:'center'}); };
    form.querySelector('button[type=submit]').before(fut); form.date.addEventListener('input', () => { fut.hidden = true; });
    let saving = false; // Dec 24 stress test: on slow internet each extra tap while the photo uploaded made another expense
    form.addEventListener('submit', async e => { e.preventDefault(); if (saving) return; const f = new FormData(form), isMeal = f.get('cat') === 'Meals (business)';
      const x = {id:A.uid(), site:S().site, date:f.get('date'), cat:f.get('cat'), amt:+f.get('amt'), payee:String(f.get('payee')||'').trim(), note:String(f.get('note')||'')};
      x.at = new Date().toISOString(); // fixp9 (p19): when it was typed, the owner's too (Money this week)
      if (!ownerNow()) x.by = (A.me && A.me()) || S().tier; // fixp5 (p13): who logged it, for the owner
      if (isMeal){ x.meal = String(f.get('meal')||''); x.who = String(f.get('who')||'').trim(); x.why = String(f.get('why')||'').trim(); }
      if (COVER.includes(x.cat) && f.get('covers') && f.get('covers') !== String(x.date).slice(0, 7)) x.covers = String(f.get('covers'));
      // Slips during a rush (playtest Dec 9: $0 and $99,999,999 saved silently; a 2019 date vanished from the list).
      // An odd amount or date asks for a second tap instead of a pop-up.
      if (!(x.amt > 0)) return toast('Type the amount (more than $0).');
      if (!x.cat){ cat.focus(); return toast('Pick a category.'); }
      lastCat[lk] = COVER.includes(x.cat) ? '' : x.cat;
      if (payBox && f.get('when') === 'due'){ const due = String(f.get('due') || '');
        if (!due) return toast('Pick the day it is due.');
        const b = A.billAdd({name:x.payee || x.cat, amt:x.amt, due, got:x.date, cat:x.cat, note:x.note});
        held = null; keepDraft(null); billSaved = {name:b.name, due, amt:x.amt, stock:['Inventory purchases', 'Food and ingredients'].includes(x.cat)};
        toast('Saved as a bill to pay by '+A.fmtDate(due)+'. Not in spent until you pay it.');
        return A.route(); }
      if (COVER.includes(x.cat) && !f.get('covers')){ covSel.focus(); return toast(covAsk.textContent+' Pick it above Add expense.'); }
      const sig = x.amt+'|'+x.date;
      // Dec 27 anchor 18 (a03): a date after today asks first: a bill due then (managers, owners), or save anyway
      if (x.date > addDaysIso(0) && form.dataset.later !== sig){ futAsk(x, sig); return; }
      const odd = x.amt >= 20000 ? 'That\'s '+money(x.amt)+'.' : x.date < addDaysIso(-366) ? 'That date is more than a year ago ('+A.fmtDate(x.date)+').' : '';
      if (odd && form.dataset.sure !== sig){ form.dataset.sure = sig; return toast(odd+' If it\'s right, tap Add expense again.'); }
      delete form.dataset.sure;
      // fixp9 (p19): the same amount and payee (or note) within 7 days at this store asks in the page first
      const tsig = sig+'|'+(x.payee || x.note), tw = form.dataset.twinOk !== tsig && twinOf(x);
      if (tw){ form.querySelectorAll('.twinask').forEach(n => n.remove());
        const ask = h('div',{class:'msg warn small twinask',role:'alert'}, h('p',null, 'Looks like the same as '+money(+tw.amt)+' '+(tw.payee || tw.note)+' on '+A.fmtDate(tw.date).replace(/, \d{4}$/, '')+'. Save anyway?'),
          h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:() => { form.dataset.twinOk = tsig; ask.remove(); form.requestSubmit(); }},'Save anyway'),
            h('button',{class:'btn ghost sm',type:'button',onclick:() => ask.remove()},'Don\'t save')));
        form.querySelector('button[type=submit]').before(ask); ask.scrollIntoView({block:'center'}); return; }
      delete form.dataset.twinOk;
      // w36 (a07): a date in a closed month asks in the page first (Save anyway / Cancel), and the change is kept on the close
      const cAsk = form.dataset.closedOk !== sig && A.closedAsk && A.closedAsk(x.date, () => { form.dataset.closedOk = sig; form.requestSubmit(); });
      if (cAsk){ form.querySelectorAll('.closedask').forEach(n => n.remove()); form.querySelector('button[type=submit]').before(cAsk); cAsk.scrollIntoView({block:'center'}); return; }
      delete form.dataset.closedOk;
      saving = true; const go = form.querySelector('button[type=submit]'); go.disabled = true; go.textContent = 'Saving…';
      if (f.get('unit')) x.unit = String(f.get('unit'));
      if (rr){ rr.extras(x); rr.record(x); }
      if (A.expSaved) A.expSaved(x);
      if (fromBill && fromBill.bill && A.billExpSaved) A.billExpSaved(fromBill, x);
      if (A.closedChange) A.closedChange(x.date, x.amt, 'expense');
      ex.push(x); A.timing && A.timing.unit(1); A.save();
      const bad = shot || photo.files[0] ? await addReceipt(x, shot || photo.files[0], true) : '';
      held = null; keepDraft(null);
      // w29 (a04): the toast says the day it saved for ("Saved: Sysco $612.40 on Wed, Dec 23.")
      const said = 'Saved: ' + (x.payee || x.cat) + ' ' + money(x.amt) + ' on ' + new Date(x.date+'T12:00:00').toLocaleDateString('en-US', {weekday:'short', month:'short', day:'numeric'}) + '.';
      const need = missing(x); toast(bad ? said + ' The receipt photo was not kept: ' + bad + ' Tap Add receipt photo on the line to try again.'
        : need.length ? said + ' Still needed: ' + need.join(', ')
        // Dec 27 (a04): no photo on rent or a bank transfer: say what the proof is, not "everything the IRS asks for"
        : !x.receipt && noRcptOk(x) ? said + (x.cat === 'Rent or mortgage' ? ' A lease or bank statement is your proof for rent.' : ' A bank statement is your proof for this.')
        : said + ' It has everything the IRS asks for.');
      A.route(); });
    const dk = S().site+'|'+((A.me && A.me()) || ''), today = form.date.value, mineD = draft && draft.k === dk && !pre ? draft : null;
    if (mineD){ DF.forEach(n => { if (n !== 'covers' && mineD.v[n] != null && form[n]) form[n].value = mineD.v[n]; }); covUpd(); if (mineD.v.covers) covSel.value = mineD.v.covers;
      dueDate.hidden = !(payBox && mineD.v.when === 'due'); }
    const dSave = () => { const v = {}; DF.forEach(n => { if (form[n]) v[n] = form[n].value; });
      const any = v.amt || v.payee.trim() || v.note.trim() || v.date !== today || v.cat !== cat0 || v.when === 'due';
      keepDraft(any ? {k:dk, v} : null); }; // typing again: the "is back" line has done its job (away stays off)
    form.addEventListener('input', dSave); form.addEventListener('change', dSave);
    upd(); cwUpd(form.date); covUpd(); if (pre) v.append(pre);
    if (mineD && mineD.away){
      v.append(h('p',{class:'msg small expdraft',role:'status'}, 'Your unsaved expense is back. ',
        h('button',{class:'linkbtn',type:'button',onclick:() => { keepDraft(null); held = null; A.route(); }},'Clear'))); }
    if (billSaved){ v.append(h('p',{class:'msg small billsaved',role:'status'}, billSaved.name+' '+money(billSaved.amt)+': a bill due '+A.fmtDate(billSaved.due)+(billSaved.stock ? '. Counts as stock bought when you pay it. ' : ', not spent yet. '), h('a',{href:'#/bills'},'Bills and accounts ›'))); billSaved = null; }
    v.append(form);
    const mine = ex.map((x, i) => [x, i]).filter(([x]) => x.site === S().site).sort((a,b) => b[0].date.localeCompare(a[0].date) || b[1] - a[1]).map(([x]) => x); // newest first, also within a day
    const line = x => { const m = mealOf(x), need = missing(x), fi = h('input',{type:'file',accept:'image/*',capture:'environment','aria-label':'Add receipt photo for '+x.cat+' '+money(x.amt),style:'display:none'});
      fi.addEventListener('change', async () => { if (fi.files[0]){ await addReceipt(x, fi.files[0]); A.route(); } });
      const view = async () => { try { let img = await R.get(x).catch(() => null); if (!img && typeof x.receipt === 'string' && A.photos) img = await A.photos.get(x.receipt); if (!img) return toast('No photo found (a photo from Tax records stays on the phone that took it)'); const w = window.open(''); if (w){ w.document.title = 'Receipt'; const i = w.document.createElement('img'); i.src = img; i.style.maxWidth = '100%'; w.document.body.append(i); } } catch(e){ toast(e.message || String(e)); } };
      return h('div',{class:'item'}, h('b',null,money(x.amt)+' · '+x.cat), h('span',{class:'small muted'}, A.fmtDate(x.date)+coverSay(x)+(x.unit?' · '+x.unit:'')+(x.payee?' · '+x.payee:'')+(x.note?' · '+x.note:'')),
        A.expCredit && A.expCredit(x) ? h('div',{class:'small'}, h('span',{class:'chip amber crpend'},'Credit pending '+money(A.expCredit(x))), ' ', h('a',{href:'#/shipment/'+x.ship},'See the claim')) : null,
        m ? h('div',{class:'small'}, (m.share === 1 ? 'All counts' : m.share ? 'Half counts' : 'Does not count') + ' (' + money((+x.amt||0) * m.share) + ') · ' + m.t + (x.who ? ' · ' + x.who : '') + (x.why ? ' · ' + x.why : '')) : null,
        need.length ? h('div',{class:'small'}, h('span',{class:'chip warnc'},'Missing'), ' ' + need.join(', ')) : h('div',{class:'small'}, h('span',{class:'chip calm'}, !x.receipt && noRcptOk(x) ? 'No receipt (bank transfer or lease)' : 'Proof complete')),
        h('div',{class:'row'}, x.receipt ? h('button',{class:'btn quiet sm',type:'button',onclick:view},'See receipt') : null, fi,
          h('button',{class:'btn quiet sm',type:'button',onclick:()=>fi.click()}, x.receipt ? 'Replace receipt photo' : 'Add receipt photo'),
          h('button',{class:'linkbtn small',type:'button','aria-expanded':'false','aria-label':'Edit the '+money(x.amt)+' '+x.cat+' expense',onclick:e=>editExp(x, e.currentTarget)},'Edit'),
          h('button',{class:'linkbtn small',type:'button','aria-label':'Remove the '+money(x.amt)+' '+x.cat+' expense',onclick:() => removeExp(x)},'Remove')),
        copyOf(x) ? h('div',{class:'small expcopy'}, h('span',{class:'chip amber'},'Maybe typed twice'), ' Same amount and '+(x.payee ? 'payee' : 'note')+' as '+A.fmtDate(copyOf(x).date).replace(/, \d{4}$/, '')+'. ',
          h('button',{class:'btn ghost sm',type:'button',onclick:() => removeExp(x)},'Remove the copy')) : null,
        logOf(x)); };
    const removeExp = x => { const i = ex.indexOf(x); if (i < 0) return; if (A.closedChange) A.closedChange(x.date, -(+x.amt || 0), 'expense removed'); ex.splice(i, 1); A.save(); A.route();
      A.undoToast('Removed '+money(x.amt)+' · '+x.cat+'.', () => { ex.splice(Math.min(i, ex.length), 0, x); A.save(); A.route(); }); };
    // fixp9 (p19): the later of two likely copies is flagged (the earlier one stays as it is)
    const copyOf = x => { const y = twinOf(x, true); return y && ex.indexOf(y) < ex.indexOf(x) ? y : null; };
    // Wave 11 (zv344 #3): fix a slip after saving. The receipt stays with the row; each change keeps the old and new values.
    const FIELDS = [['amt','amount'],['date','date'],['cat','category'],['covers','covers'],['payee','paid to'],['note','note']];
    const shown = (k, v) => k === 'amt' ? money(v) : k === 'date' ? A.fmtDate(v) : k === 'covers' ? (v ? new Date(v+'-15T12:00:00').toLocaleString('en-US', {month:'long', year:'numeric'}) : 'the month paid') : (v || '(blank)');
    const logOf = x => (x.log || []).length ? h('details',{class:'small'}, h('summary',null,'Changed '+x.log.length+(x.log.length === 1 ? ' time' : ' times')),
      h('ul',null, x.log.map(l => h('li',null, (A.storeTime ? A.storeTime(l.at) : A.fmtTime(l.at))+' · '+(l.by || 'someone')+': '
        +Object.keys(l.now).map(k => ((FIELDS.find(f => f[0] === k) || [k, k])[1])+' '+shown(k, l.was[k])+' → '+shown(k, l.now[k])).join(', '))))) : null;
    function editExp(x, btn){
      const row = btn.closest('.item'), old = row.querySelector('form.expedit');
      if (old){ old.remove(); btn.setAttribute('aria-expanded','false'); return; }
      btn.setAttribute('aria-expanded','true');
      const cats = A.expCats().includes(x.cat) ? A.expCats() : A.expCats().concat(x.cat);
      const ewT = A.closedWarn ? A.closedWarn(x.date) : '', ew = h('p',{class:'small warnc closedwarn',hidden:!ewT}, ewT);
      const f = h('form',{class:'grid expedit'},
        h('label',{class:'f'},'Amount ($)', h('input',{type:'number',name:'amt',step:'0.01',min:'0',required:true,value:String(+x.amt || '')})),
        h('label',{class:'f'},'Date', h('input',{type:'date',name:'date',required:true,value:x.date || '',oninput:e => { const t = A.closedWarn ? A.closedWarn(e.target.value) || A.closedWarn(x.date) : ''; ew.textContent = t; ew.hidden = !t; }})), ew,
        h('label',{class:'f'},'Category', h('select',{name:'cat'}, cats.map(c => h('option',{value:c, selected:c === x.cat},A.expCatSay(c))))),
        COVER.includes(x.cat) ? h('label',{class:'f'},'This covers', h('select',{name:'covers'}, [String(x.date).slice(0, 7), A.addDays(String(x.date).slice(0, 7)+'-01', 32).slice(0, 7)].concat(x.covers ? [x.covers] : []).filter((m, i, l) => l.indexOf(m) === i)
          .map(m => h('option',{value:m, selected:m === (x.covers || String(x.date).slice(0, 7))}, new Date(m+'-15T12:00:00').toLocaleString('en-US', {month:'long', year:'numeric'}))))) : null,
        h('label',{class:'f'},'Paid to', h('input',{type:'text',name:'payee',maxlength:'80',value:x.payee || ''})),
        h('label',{class:'f'},'Note', h('input',{type:'text',name:'note',maxlength:'120',value:x.note || ''})),
        h('div',{class:'row'}, h('button',{class:'btn sm',type:'submit'},'Save changes'), h('button',{class:'btn ghost sm',type:'button',onclick:() => { f.remove(); btn.setAttribute('aria-expanded','false'); }},'Cancel')));
      f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f), now = {}, was = {};
        // Removed on another device while this form was open (sync keeps the same list and records): save nothing.
        if (!(S().exp || []).includes(x)){ f.remove(); btn.setAttribute('aria-expanded','false'); toast('Not saved: this expense was removed on another device.'); return A.route(); }
        const next = {amt:+d.get('amt'), date:String(d.get('date') || ''), cat:String(d.get('cat') || x.cat), payee:String(d.get('payee') || '').trim(), note:String(d.get('note') || '')};
        // Anchor 9: the month it covers (blank: the month it was paid, or not rent or utilities)
        const cv = COVER.includes(next.cat) ? String(d.get('covers') || x.covers || '') : '';
        next.covers = cv && cv !== next.date.slice(0, 7) ? cv : '';
        if (!(next.amt > 0)) return toast('Type the amount (more than $0).');
        if (!next.date) return toast('Pick the date.');
        FIELDS.forEach(([k]) => { if (String(next[k]) !== String(x[k] == null ? '' : x[k])){ was[k] = x[k] == null ? '' : x[k]; now[k] = next[k]; } });
        if (!Object.keys(now).length){ f.remove(); return toast('Nothing changed.'); }
        const oldD = String(x.date || ''), oldA = +x.amt || 0, cc = A.closedChange || (() => {});
        Object.assign(x, now); if (!x.covers) delete x.covers;
        if (oldD.slice(0, 7) === x.date.slice(0, 7)) cc(x.date, x.amt - oldA, 'expense changed'); else { cc(oldD, -oldA, 'expense moved out'); cc(x.date, x.amt, 'expense moved in'); }
        (x.log = x.log || []).unshift({at:new Date().toISOString(), by:(A.me && A.me()) || S().tier, was, now}); x.log.splice(20);
        A.save(); toast('Saved. Changed: '+Object.keys(now).map(k => FIELDS.find(q => q[0] === k)[1]).join(', ')+'.'); A.route(); });
      row.append(f); f.amt.focus();
    }
    // Dec 27 (a04): a bill saved "Due on" is not an expense yet, but it stays in sight here until it is paid
    const bills = ((((S().cashflow || {})[S().site] || {}).accounts) || []).filter(a => a.kind === 'vendor' && +a.balance > 0 && a.due)
      .sort((a, b) => String(a.due).localeCompare(String(b.due)));
    // fixw38 (a04): in December, a bill from this year due next year: a quiet line that paying it now counts it this year
    // (the app counts costs the day they are paid)
    const yearEndLine = a => { const t = isoDay(new Date()), y = t.slice(0, 4);
      return t.slice(5, 7) === '12' && String(a.due).slice(0, 4) > y && (!a.got || String(a.got).slice(0, 4) === y) && (!A.books || !A.books.isOwner || A.books.isOwner())
        ? h('div',{class:'small muted yearendpay'}, 'Pay it by Dec 31 to count it on '+y+'\'s taxes.') : null; };
    // w37 (a04): the day it came too: "Got Dec 28 · due Jan 7"
    const sd = d => A.fmtDate(d).replace(/, \d{4}$/, ''), gotOf = a => a.got;
    const billLine = a => h('div',{class:'item billdue'}, h('b',null,money(+a.balance)+' · Bill, '+(gotOf(a) ? 'got '+sd(gotOf(a))+' · ' : '')+'due '+sd(a.due)+' (not paid yet)'),
      h('span',{class:'small muted'}, [a.name, a.cat, a.note].filter(Boolean).join(' · ')), h('div',{class:'small'}, h('a',{href:'#/bills'},'Pay it on Bills and accounts ›')), yearEndLine(a));
    v.append(h('div',{class:'card'}, h('h2',null,'Recent'), h('div',{class:'list'}, bills.map(billLine), mine.slice(0, 60).map(line)),
      h('button',{class:'btn quiet sm',type:'button',onclick:()=>download('expenses-'+isoDay(new Date())+'.csv','text/csv',toCsv([['Date','Store','Unit','Category','Amount','Paid to','Meal type','Who','Business reason','Receipt','Note'], ...ex.map(x=>[x.date,x.site,x.unit||'',x.cat,(+x.amt||0).toFixed(2),x.payee||'',(mealOf(x)||{}).t||'',x.who||'',x.why||'',x.receipt?'yes':'no',x.note])]))},'Download all expenses (.csv)')));
  }
  A.MEALS = MEALS; A.expMissing = missing; A.noRcptOk = noRcptOk; A.receiptStore = R; A.shrinkPhoto = shrink;

  A.register({id:'inventory', name:'Inventory and reorders', what:'Stock by ISBN or SKU, low-stock flags, suggested orders per vendor, consignment and used copies.', tiers:['lead','manager','owner'],
    views:{inventory:{t:'Inventory', ic:'📚', render:inventory}}});
  A.register({id:'expenses', name:'Expenses', what:'Receipt log by category with CSV export for your bookkeeper.', tiers:['manager','owner'],
    views:{expenses:{t:'Expenses', ic:'🧾', render:expenses}}});
  // Owner money card on Home (Steady Shift's "owner money view" pattern, much smaller)
  // zv278/zv272: the Money headline counts this store, so this list does too (it said "all stores" and added up to more).
  // Wave 12 (a07): it follows Money's This month / Last month switch (A.monthSpend(back) redraws it).
  function spendFill(c, back){
    const t = isoDay(new Date()), first = t.slice(0,8)+'01', ym = (back ? A.addDays(first, -1) : first).slice(0,7),
      mo = new Date(ym+'-15T12:00:00').toLocaleString('en-US', {month:'long'});
    // Dec 27 (a05): "All stores together" only with two named stores; expenses with no store say so, with Move
    const all = S().exp.filter(x => String(x.date).startsWith(ym) && A.siteLive(x.site) && !x.notStore), ex = all.filter(x => x.site === S().site);
    // fixp13 (p28): owner draws are cash taken out, not spending: below the Total, as Money's Spent leaves them out
    const DRAW = 'Owner draw or personal', isDraw = x => x.cat === DRAW, draws = ex.filter(isDraw).reduce((t, x) => t + (+x.amt || 0), 0);
    const byCat = {}; ex.filter(x => !isDraw(x)).forEach(x => byCat[x.cat] = (byCat[x.cat]||0) + (+x.amt || 0));
    const tot = ex.filter(x => !isDraw(x)).reduce((t, x) => t + (+x.amt || 0), 0), totAll = all.filter(x => !isDraw(x)).reduce((t, x) => t + (+x.amt || 0), 0);
    // fixw38 (a06): Money's Spent has staff pay from the time clock in it too; said here at once, so the totals meet
    let pay = 0; try { pay = A.daySales && A.daySales.monthPay ? Math.round(A.daySales.monthPay(ym+'-01', back ? A.addDays(first, -1) : t).cost * 100) / 100 : 0; } catch(e){}
    const has = Object.keys(byCat).length;
    c.replaceChildren(h('h2',null,(back ? mo+' spending, ' : 'This month’s spending, ')+A.site().name),
      has ? h('ul',null, Object.entries(byCat).sort((a,b)=>b[1]-a[1]).map(([k,a]) => h('li',null,k+': '+money(a)))) : h('p',{class:'muted'},'No expenses logged for this store '+(back ? 'in '+mo : 'this month')+' yet.'),
      has ? h('p',null, h('b',null,'Total: '+money(tot))) : '',
      draws >= 0.01 ? h('p',{class:'small spenddraw'}, 'Owner draws: '+money(draws)+' (not spending, not in the Total).') : '',
      pay >= 0.01 ? h('p',{class:'small spendpay'}, 'Plus staff pay from the time clock (not in Expenses): '+money(pay)+'. With it: '+money(Math.round((tot + pay) * 100) / 100)+', as Money\'s Spent counts it.') : '',
      A.liveSites().length > 1 && Math.round(totAll * 100) !== Math.round(tot * 100) ? h('p',{class:'small muted'},'All stores together: '+money(totAll)+'.') : '', A.strayLine(undefined, ym) || '');
  }
  A.monthSpend = back => document.querySelectorAll('main .monthspend').forEach(c => spendFill(c, back));
  A.ownerHooks.push(v => {
    const c = h('div',{class:'card monthspend'}); spendFill(c, !!(A.daySales && A.daySales.monthBack && A.daySales.monthBack())); v.append(c);
  });
  window.SSInventory = {isbnOk, reorder, owed};
})();
