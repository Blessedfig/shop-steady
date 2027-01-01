// "Changing what you sell" (#/changeline): one guided path for a store moving from one product line to another,
// like used and rare books to new books and manga, a kitchen to stocked snacks, or local crafts to wholesale gifts.
// Eight steps (changeline-data.js), each with tick-offs, why it helps you, the research, one owner's own lessons
// (labeled as owner evidence) and links to the screens that already do the work: Order a book, the running order list,
// Keep in stock, vendor setup and guides, Count, the product fixer and the pivot lesson. Nothing is kept twice.
// Plus the price and tax check (#/pricecheck): reads a Shopify product export in the browser (nothing is uploaded)
// and lists items with tax off, prices below cost or at $0, shared barcodes, and new books priced far from list.
// Data: changeline[site] = {from, to, why, number, checkOn, hoursOld, hoursNew, needMonth, start, ticks:{step:{item:1}},
//   notes:{step:text}, vendors:[{id,name,open,reorder,free,terms,days}], check:{at, rows, counts:{rule:n}}} (shared doc).
(function(){
  const A = window.SSApp, D = window.SSChangeLine; if (!A || !D) return;
  const {h, head, toast, isoDay, addDays, uid} = A;
  const S = () => A.state();
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager;
  function CL(){ const s = S(); s.changeline = s.changeline || {}; const x = s.changeline[s.site] = s.changeline[s.site] || {};
    x.ticks = x.ticks || {}; x.notes = x.notes || {}; x.vendors = x.vendors || []; return x; }
  const save = () => A.save();
  const STR = {strong:['Strong research','calm'], some:['Some research','amber'], thin:['Thin: expert habit, not a study','grey'], official:['Official rule or vendor page','calm']};
  const done = st => st.items.filter(i => (CL().ticks[st.id] || {})[i.id]).length;
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[$,]/g,'')); return isNaN(n) ? null : n; };
  const usd = n => '$' + Math.round(n).toLocaleString();

  // fixp12 (p27): every box saves as it is typed in, with "Saved ✓" by it, and never redraws the screen (a redraw in the
  // middle of typing lost the boxes after the first one). The parts that use the numbers update in place.
  let saveT = null, flush = null;
  const saidNear = el => { const c = el.closest('.cl-step'), m = c && c.querySelector('.cl-saved'); if (m){ m.textContent = 'Saved ✓'; m.hidden = false; } };
  function keepNow(el, put, redo){
    const go = () => { clearTimeout(saveT); flush = null; put(el.value); save(); saidNear(el); if (redo) redo(); };
    return {oninput:() => { flush = go; clearTimeout(saveT); saveT = setTimeout(go, 400); }, onchange:go, onblur:() => { if (flush) flush(); }};
  }
  addEventListener('pagehide', () => { if (flush) flush(); });
  function field(label, key, attrs, redo){ const c = CL();
    const el = h('input', Object.assign({type:'text', value:c[key] == null ? '' : c[key], maxlength:'140'}, attrs || {}));
    const on = keepNow(el, v => { c[key] = v.trim(); }, redo); Object.keys(on).forEach(k => el.addEventListener(k.slice(2), on[k]));
    return h('label',{class:'f'}, label, el); }
  const savedLine = () => h('p',{class:'small cl-saved', role:'status', hidden:true, style:'color:var(--pine)'});

  // Step 1 extra: the plan in one card, and what the change is worth per hour.
  function planBox(){ const c = CL(), out = h('div');
    const sums = () => { out.textContent = ''; const ho = num(c.hoursOld), hn = num(c.hoursNew), need = num(c.needMonth);
      if (hn == null && ho == null) return;
      const lines = [];
      if (ho != null && hn != null) lines.push(hn < ho ? 'The change gives you back about '+(ho - hn)+' hours a week.' : hn > ho ? 'The change costs you about '+(hn - ho)+' more hours a week. Worth it only if the money or the joy grows to match.' : 'About the same hours either way.');
      if (need && hn) lines.push('To pay you '+usd(need)+' a month at '+hn+' hours a week, the new line has to earn you about '+usd(need / (hn * 4.33))+' an hour after costs.');
      out.append(h('p',{class:'card soft'}, lines.join(' '), ' ', h('span',{class:'small muted'},'Time is part of the price. Count it the way you count money.'))); };
    const box = h('div',{class:'grid'},
      field('Moving away from', 'from', {placeholder:A.words().isBook ? 'Used and rare books' : 'What you sell less of now'}, lede),
      field('Moving toward', 'to', {placeholder:A.words().isBook ? 'New books and manga' : 'What you want to sell more of'}, lede),
      field('The number that means it is working', 'number', {placeholder:A.words().isBook ? 'New books are half of sales' : 'The new line is a third of sales'}),
      field('Check it on', 'checkOn', {type:'date'}),
      field('Hours a week the old line takes you', 'hoursOld', {type:'number', min:'0', step:'1', inputmode:'numeric'}, sums),
      field('Hours a week the new line will take', 'hoursNew', {type:'number', min:'0', step:'1', inputmode:'numeric'}, sums),
      field('What you need the store to pay you each month', 'needMonth', {type:'number', min:'0', step:'50', inputmode:'decimal'}, sums),
      savedLine(), out);
    sums();
    return box; }

  // Step 3 extra: the five facts per vendor.
  function vendorTable(){ const c = CL();
    const cols = [['name','Vendor','text'],['open','Opening minimum $','number'],['reorder','Reorder minimum $','number'],['free','Free shipping at $','number'],['terms','Terms (prepay, net 30)','text'],['days','Days to arrive','number']];
    const rows = c.vendors.map(v => h('tr',null, cols.map(([k, l, t]) => h('td',{'data-l':l}, h('input',{type:t, value:v[k] == null ? '' : v[k], 'aria-label':l+(v.name ? ' for '+v.name : ''), maxlength:'60', step:t === 'number' ? 'any' : null,
        onchange:e => { v[k] = t === 'number' ? num(e.target.value) : e.target.value.trim(); save(); }}))),
      h('td',null, h('button',{class:'btn ghost sm', type:'button', 'aria-label':'Remove '+(v.name || 'vendor'), onclick:() => { c.vendors = c.vendors.filter(x => x !== v); save(); A.route(); }}, '✕'))));
    const first = c.vendors.reduce((s, v) => s + (num(v.open) || 0), 0);
    return h('div',{class:'cl-vendors'},
      h('table',{class:'tbl'}, h('thead',null, h('tr',null, cols.map(([, l]) => h('th',null,l)), h('th',null,''))), h('tbody',null, rows)),
      h('div',{class:'row'}, h('button',{class:'btn sm', type:'button', onclick:() => { c.vendors.push({id:uid(), name:''}); save(); A.route(); }}, '+ Add a vendor'),
        first ? h('span',{class:'small'}, ' First orders together: at least '+usd(first)+' before shipping.') : null));
  }

  // Step 5 extra: markdown dates from a start date (none of it changes prices by itself).
  function ladder(){ const c = CL(), out = h('div');
    const dates = () => { out.textContent = ''; const start = c.start || ''; if (!/^\d{4}-\d\d-\d\d$/.test(start)) return;
      const L = [[0,'Stop buying the old line. Sort a shelf a week.'],[30,'First markdown on what is left (about 25% off) on a few signed tables, not the whole store.'],[60,'Second markdown (about 50% off). Rare pieces go online or to collectors.'],[90,'Free rack, donation pickup, recycling for the rest. Archive what is gone.']];
      out.append(h('ol',{class:'cl-ladder'}, L.map(([d, t]) => h('li',null, h('b',null, A.fmtDate(addDays(start, d))), ' · ', t))));
      out.append(h('p',{class:'small muted'},A.words().isBook ? 'A plan, not a rule: books hold value longer than fashion, so stretch the dates if things still sell.' : 'A plan, not a rule: stretch the dates if things still sell.')); };
    const box = h('div',{class:'grid'}, field('Start the phase-out on', 'start', {type:'date'}, dates), out);
    dates();
    return box; }

  const EXTRA = {decide:planBox, vendors:vendorTable, phaseout:ladder};
  let keep = null; // the step being worked on stays open when the screen redraws after a tick or an edit

  // k01-k12 (Jan 1 2027): the book lines (used-book research, one bookstore owner's story, Order a book) show in a
  // bookstore only; every other kind gets the general ones, in its words.
  const BOOKY = /\bbooks?\b|bookstore|bookselling|booksellers/i, bk = () => A.words().isBook, say = t => bk() || typeof t !== 'string' ? t : A.ownWords(t.replace('In Wisconsin, books, magazines and most gifts are taxable when you sell them.', 'Most goods are taxed when you sell them; your state has the list.'));
  const okLink = href => { const k = String(href || '').replace(/^#\//, '').split('/')[0]; return !A.VIEWS[k] || A.viewOn(k); };
  function forKind(st){ if (bk()) return st; const ev = st.ev.filter(e => !BOOKY.test(e[0]));
    return Object.assign({}, st, {now:say(st.now), why:say(st.why), ev, owner:[], unsure:st.unsure.filter(t => !/bookstore/.test(t)), links:st.links.filter(l => okLink(l[1])),
      items:st.items.map(x => { const o = Object.assign({}, x, {t:say(x.t.replace(/ \((?:for example: new books|books here:)[^)]*\)/, '').replace('Take every ask with Order a book:', 'Take every ask in writing:'))}); if (o.href && !okLink(o.href)) delete o.href; return o; })}); }
  function stepCard(st, i, openId){ st = forKind(st); const c = CL(), t = c.ticks[st.id] = c.ticks[st.id] || {}, n = done(st);
    const ev = !st.ev.length ? null : h('details',{class:'cl-ev'}, h('summary',null, h('b',null,'What the research says'), h('span',{class:'small muted'},' · '+st.ev.length+' source'+(st.ev.length > 1 ? 's' : ''))),
      h('ul',null, st.ev.map(([f, who, url, s]) => h('li',null, f, ' ', h('span',{class:'small muted'}, '(', h('a',{href:url, target:'_blank', rel:'noopener'}, who), ')'), ' ', h('span',{class:'chip '+STR[s][1]}, STR[s][0])))),
      st.unsure.length ? h('p',{class:'small muted'}, h('b',null,'What we\'re unsure of: '), st.unsure.join(' ')) : null);
    const own = !st.owner.length ? null : h('details',{class:'cl-owner'}, h('summary',null, h('b',null,'From an owner who did this'), h('span',{class:'chip grey'},'Owner evidence')),
      h('p',{class:'small muted'},'A Wisconsin bookstore owner who moved from used and rare books, a kitchen and local crafts to new books, manga and gifts. One store\'s experience, shown next to the research, not instead of it.'),
      h('ul',null, st.owner.map(x => h('li',null, x))));
    const ta = h('textarea',{rows:'2', maxlength:'2000', placeholder:'What you decided and why'}, c.notes[st.id] || ''), on = keepNow(ta, v => { c.notes[st.id] = v; });
    Object.keys(on).forEach(k => ta.addEventListener(k.slice(2), on[k]));
    const notes = h('label',{class:'f'}, 'Your notes', ta, EXTRA[st.id] === planBox ? null : savedLine());
    return h('details',{class:'card cl-step', id:'cl-'+st.id, open:(keep ? st.id === keep : st.id === openId) || null,
      ontoggle:e => { if (e.target === e.currentTarget && e.target.open) keep = st.id; }},
      h('summary',null, h('span',{class:'cl-num','aria-hidden':'true'}, n === st.items.length ? '✓' : String(i + 1)), h('b',null, st.ic+' '+st.t), h('span',{class:'chip '+(n === st.items.length ? 'calm' : n ? 'amber' : 'grey')}, n+' of '+st.items.length)),
      h('p',null, st.now),
      h('p',{class:'cl-why'}, h('b',null,'Why this helps you: '), st.why),
      EXTRA[st.id] ? EXTRA[st.id]() : null,
      h('div',{class:'cl-steps'}, st.items.map(it => h('label',{class:'checkrow'},
        h('input',{type:'checkbox', checked:!!t[it.id], onchange:e => { if (e.target.checked) t[it.id] = 1; else delete t[it.id]; save(); A.route(); }}),
        h('span',null, it.t, it.href ? [' · ', h('a',{href:it.href, onclick:e => e.stopPropagation()}, it.link || 'Open')] : null)))),
      ev, own, notes,
      st.links.length ? h('p',{class:'small'}, 'Also: ', st.links.map(([l, href], k) => [k ? ' · ' : '', h('a',{href}, l)])) : null);
  }

  const ledeText = c => c.from && c.to ? 'From '+c.from+' to '+c.to+'. One step at a time; nothing here changes your stock or prices by itself.' : 'Moving from one kind of stock to another (used to new, a kitchen to stocked snacks, crafts to wholesale gifts). Eight steps, each one tied to the screens that do the work.';
  // the plan in the header follows the boxes, in place
  const lede = () => { const p = document.querySelector('main .head p.muted'); if (p) p.textContent = ledeText(CL()); };
  function view(v){
    const c = CL();
    v.append(head('Stock', 'Changing what you sell', ledeText(c)));
    if (!isMgr()){ v.append(A.needLevel('manager','Changing what you sell')); return; }
    const all = D.STEPS.reduce((s, st) => s + st.items.length, 0), got = D.STEPS.reduce((s, st) => s + done(st), 0);
    const next = D.STEPS.find(st => done(st) < st.items.length);
    v.append(h('div',{class:'card'},
      h('div',{class:'meter', role:'img', 'aria-label':got+' of '+all+' steps done'}, h('i',{style:'width:'+Math.round(100 * got / all)+'%'})),
      h('p',null, got === all ? 'Every step is done. On the check date, look again and decide.' : next ? h('span',null,'Next: ', h('a',{href:'#/changeline', onclick:e => { e.preventDefault(); const el = document.getElementById('cl-'+next.id); if (el){ keep = next.id; el.open = true; el.scrollIntoView({behavior:'smooth'}); } }}, next.ic+' '+next.t)) : null),
      c.checkOn ? h('p',{class:'small muted'}, 'Check date: '+A.fmtDate(c.checkOn)+(c.number ? ' · the number: '+c.number : '')) : null,
      h('p',{class:'small muted'},'Take your time. Most stores change over a season or two, and a few keep both lines for good.')));
    D.STEPS.forEach((st, i) => v.append(stepCard(st, i, next && next.id)));
  }

  // ---------- price and tax check ----------
  function parseCsv(text){
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++){ const ch = text[i];
      if (q){ if (ch === '"'){ if (text[i+1] === '"'){ cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true; else if (ch === ','){ row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r'){ if (ch === '\r' && text[i+1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch; }
    if (cell !== '' || row.length){ row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(x => x.trim()));
  }
  // Shopify product export: one row per variant; product fields are only on the first row of each product.
  function readExport(text){
    const rows = parseCsv(text); if (rows.length < 2) return null;
    const hd = rows[0].map(x => x.trim().toLowerCase()), col = (...names) => hd.findIndex(x => names.includes(x));
    const I = {handle:col('handle'), title:col('title'), vendor:col('vendor'), status:col('status'), qty:col('variant inventory qty'), price:col('variant price'),
      compare:col('variant compare at price'), tax:col('variant taxable'), code:col('variant barcode','variant barcodes'), cost:col('cost per item'), gift:col('gift card')};
    if (I.handle < 0 || I.price < 0) return null;
    const out = []; let last = {};
    rows.slice(1).forEach(r => { const g = k => I[k] >= 0 ? (r[I[k]] || '').trim() : '';
      if (g('title')) last = {title:g('title'), vendor:g('vendor'), status:g('status'), gift:g('gift')};
      if (!g('price')) return;
      out.push({handle:g('handle'), title:last.title, vendor:last.vendor, status:(g('status') || last.status || 'active').toLowerCase(), gift:/true/i.test(g('gift') || last.gift),
        qty:num(g('qty')), price:num(g('price')), compare:num(g('compare')), cost:num(g('cost')), tax:g('tax'), code:g('code').replace(/\D/g,'')});
    });
    return out;
  }
  function runChecks(items, taxBooks){
    const live = items.filter(x => x.status === 'active' && (x.qty || 0) > 0);
    const R = {tax:[], below:[], zero:[], dupe:[], compare:[], far:[]};
    live.forEach(x => {
      if (taxBooks && /^false$/i.test(x.tax) && !x.gift && !/gift card/i.test(x.title || '')) R.tax.push([x, 'Tax is off']);
      if (x.cost && x.price != null && x.price > 0 && x.price < x.cost) R.below.push([x, 'Price '+A.money(x.price)+', cost '+A.money(x.cost)]);
      if (x.price === 0) R.zero.push([x, 'Rings up free']);
      if (x.compare && x.price && x.price > x.compare) R.compare.push([x, 'Price '+A.money(x.price)+' above compare-at '+A.money(x.compare)]);
      if (x.cost && x.price && D.NEWBOOK.test(x.vendor || '')){ const k = x.price / x.cost; if (k < 1.5 || k > 2.6) R.far.push([x, (Math.round(k * 10) / 10)+'× cost']); }
    });
    const by = {}; items.filter(x => x.status === 'active' && (x.code.length === 10 || x.code.length === 13)).forEach(x => (by[x.code] = by[x.code] || []).push(x));
    Object.values(by).forEach(list => { if (list.length > 1 && new Set(list.map(x => x.price)).size > 1) list.forEach(x => R.dupe.push([x, 'Barcode '+x.code+' on '+list.length+' products'])); });
    return {live:live.length, R};
  }
  let last = null; // this visit's rows (not saved: an export can hold thousands)

  function checkView(v){
    const c = CL();
    // fixw22 (a03): book words only in a bookstore; the book-price check is left out for service kinds
    const w = A.words ? A.words() : {isBook:true}, svc = w.kind === 'services';
    v.append(head('Stock', 'Price and tax check', 'Finds the leftovers of old systems: tax switched off, prices below cost or at $0' + (w.isBook ? ', two products on one barcode, and new books priced far from list.' : ', and two products on one barcode.')));
    if (!isMgr()){ v.append(A.needLevel('manager','The price and tax check')); return; }
    const taxBox = h('input',{type:'checkbox', checked:c.taxBooks !== false, onchange:e => { c.taxBooks = e.target.checked; save(); }});
    const file = h('input',{type:'file', accept:'.csv,text/csv', multiple:true, 'aria-label':'Shopify product export'});
    const go = h('button',{class:'btn', type:'button', onclick:async () => {
      if (!file.files.length){ toast('Pick your product export first'); return; }
      let items = [];
      for (const f of file.files){ const got = readExport(await f.text()); if (!got){ toast(f.name+' doesn\'t look like a Shopify product export'); return; } items = items.concat(got); }
      last = runChecks(items, c.taxBooks !== false); last.items = items.length;
      c.check = {at:isoDay(new Date()), rows:items.length, counts:Object.fromEntries(Object.entries(last.R).map(([k, l]) => [k, l.length]))}; save(); A.route(); }}, 'Check it');
    v.append(h('div',{class:'card grid'},
      h('h2',null,'1. Export your products'),
      h('p',null,'In Shopify admin: Products, then Export, "All products", "CSV for Excel, Numbers, or other spreadsheet programs". Big stores get two or three files; pick them all.'),
      h('h2',null,'2. Check them here'),
      h('p',{class:'small muted'},'The file is read on this device only. Nothing is uploaded and nothing in Shopify changes.'),
      A.usesShopify && !A.usesShopify() ? h('p',{class:'small muted'},'This reads a Shopify product export. No Shopify? Check your prices in Inventory.') : null,
      file, h('label',{class:'checkrow'}, taxBox, w.isBook ? 'Books and gifts are taxable where my store is' + (A.taxState && A.taxState().wi ? ' (true in Wisconsin)' : '') : 'The products I sell are taxable where my store is'),
      A.taxDiffer ? A.taxDiffer() : null, go)); // fixp12 (p27): food, candy and soda can differ
    if (!last && c.check) v.append(h('p',{class:'card small muted'}, 'Last check '+A.fmtDate(c.check.at)+': '+c.check.rows.toLocaleString()+' rows, '+Object.values(c.check.counts).reduce((s, n) => s + n, 0).toLocaleString()+' items to look at. Pick the export again to see the list.'));
    if (!last) return;
    v.append(h('p',{class:'card'}, h('b',null, last.items.toLocaleString()+' rows read'), ', '+last.live.toLocaleString()+' active and in stock.'));
    D.CHECKS.filter(ck => !(svc && ck.id === 'far')).forEach(ck => { const list = last.R[ck.id];
      const dl = () => A.download('price-check-'+ck.id+'.csv', 'text/csv', A.toCsv([['Handle','Title','Vendor','On hand','Price','Cost','Barcode','Why']].concat(list.map(([x, why]) => [x.handle, x.title, x.vendor, x.qty, x.price, x.cost, x.code, why]))));
      v.append(h('details',{class:'card', open:list.length && list.length <= 12 || null},
        h('summary',null, h('b',null, ck.ic+' '+ck.t), h('span',{class:'chip '+(list.length ? 'amber' : 'calm')}, list.length ? list.length.toLocaleString() : 'None')),
        h('p',{class:'small'}, svc && ck.id === 'tax' ? 'Turn "Charge tax" on for products. A service your state does not tax (like a haircut in many states) can stay off. Gift cards are left out.' : ck.fit),
        list.length ? h('ul',{class:'small'}, list.slice(0, 25).map(([x, why]) => h('li',null, h('b',null, x.title || x.handle), ' · '+(x.vendor || '')+' · '+why))) : null,
        list.length > 25 ? h('p',{class:'small muted'}, 'and '+(list.length - 25).toLocaleString()+' more in the download.') : null,
        list.length ? h('button',{class:'btn sm ghost', type:'button', onclick:dl}, 'Download this list') : null));
    });
    v.append(h('p',{class:'small muted'},'Fix in Shopify with the bulk editor (select the products, Bulk edit, add the Price, Cost or Charge tax column). Then turn on the product fixer so new imports arrive clean. ', h('a',{href:'#/productfix'},'Product fixer')));
  }

  A.register({id:'changeline', name:'Changing what you sell', what:'A guided path for moving from one product line to another: phase out the old, set up new vendors, answer "can you get it?", clean up prices and tax, and tell people.', tiers:['manager','owner'],
    views:{changeline:{t:'Changing what you sell', ic:'🔀', render:view, area:'stock', group:'Ordering'},
           pricecheck:{t:'Price and tax check', ic:'🧾', render:checkView, area:'stock', group:'Ordering'}}});
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('changeline')) t.modules.push('changeline'); });
  A.changeline = {readExport, runChecks};
})();
