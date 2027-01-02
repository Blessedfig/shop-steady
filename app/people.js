// Vendors and customers.
// Vendors: who you buy from, account status, terms, lead time, minimums, how to order, contacts. No account numbers or passwords.
// Customers: contact, birthday, interests, special orders (priced with the owner's margin rules), notes and marketing consent.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, money, download, toCsv, isoDay, addDays, uid} = A;
  const S = () => A.state();
  const MGR = ['lead','manager','owner'];
  const canEdit = () => MGR.includes(S().tier);
  const isMgr = () => ['manager','owner'].includes(S().tier); // customer notes: store manager and owner only (custmem.js keeps them private)
  // Security (Jan 1 2027): every staff login receives 'people', so where a customer lives is in the private customer
  // memory (custmem[site].addr[customer id]), which only manager and owner logins receive. An address saved in 'people'
  // before moves there when a manager or the owner opens Customers (not until this device knows that area is shared).
  const canAddr = () => isMgr() && !(A.lowLogin && A.lowLogin());
  const addrs = () => { const s = S(), c = s.custmem = s.custmem || {}, m = c[s.site] = c[s.site] || {}; return m.addr = m.addr || {}; };
  const addrOf = c => canAddr() ? (((S().custmem || {})[S().site] || {}).addr || {})[c.id] || c.addr || '' : '';
  const setAddr = (c, t) => { if (t) addrs()[c.id] = t; else delete addrs()[c.id]; delete c.addr; };
  const moveAddrs = list => { if (!canAddr() || !(A.demo || !A.sb || A.custmemShared)) return; const L = list.filter(c => 'addr' in c); if (!L.length) return;
    L.forEach(c => setAddr(c, addrs()[c.id] || c.addr)); A.save(); };
  const STATUS = ['Active','Applying','Approved, not ordering yet','Paused','Not using'];

  // Common bookstore and gift vendors (public facts, Nov 2026). Each store edits its own copy.
  const BOOK_VENDORS = [
    {name:'Penguin Random House (direct)', covers:'Most major manga and comics imprints: Kodansha, Seven Seas, Dark Horse, TOKYOPOP, Square Enix, Titan, IDW, BOOM!, DC and more, plus PRH books', how:'PRH retailer account', terms:'Bookstore: 46% returnable or 50% non-returnable, free freight (May 2026 list)', lead:5},
    {name:'Simon & Schuster (direct)', covers:'VIZ Media (incl. SuBLime), Udon', how:'New account form by email to S&S account maintenance', terms:'Needs resale certificate, trade and bank references', lead:7},
    {name:'Hachette (direct)', covers:'Yen Press, Ize Press, J-Novel Club print', how:'Hachette new account form (Formstack)', terms:'Prepay or credit terms; resale certificate', lead:7},
    {name:'Bookazine', covers:'Fill-ins, special orders, small presses', how:'Lead form, then a sales rep', terms:'', lead:5},
    {name:'IPG', covers:'One Peace Books and other independents', how:'Email IPG sales', terms:'', lead:10},
    {name:'Lunar Distribution', covers:'Comics; ask about bookstore accounts', how:'Email Lunar customer service', terms:'', lead:7},
    {name:'Libro.fm', covers:'Audiobooks (bookstore partner program)', how:'Online partner sign-up', terms:'Store earns a share of audiobook sales', lead:0}
  ];
  const GENERAL_VENDORS = [
    {name:'Faire', covers:'Gifts, cards, toys, snacks and goods from independent makers', how:'faire.com wholesale account', terms:'Opening orders often net 60 terms; brand minimums vary', lead:10},
    {name:'Amazon Business', covers:'Supplies and fill-in products', how:'Amazon Business account', terms:'Pay at order', lead:2}
  ];

  // Kinds round 1 (k01, k02, k09): a new coffee shop opened with nine vendors it never added, book publishers among them,
  // all "Applying" (the list was filled before the owner picked a kind). Only a bookstore starts with these. Any other
  // kind starts empty with suggestions, and the built-in lines nobody touched leave its list. vseed: 'wait' = no kind
  // picked yet, 'out' = the built-ins were taken out (they come back if the store turns out to be a bookstore).
  const BUILT = BOOK_VENDORS.concat(GENERAL_VENDORS);
  const fresh = v => Object.assign({id:uid(), status:'Applying', contact:'', email:'', phone:'', min:'', notes:''}, v);
  const untouched = x => { const b = BUILT.find(v => v.name === x.name);
    return !!b && x.status === 'Applying' && !x.contact && !x.email && !x.phone && !x.min && !x.notes && !x.local && !x.orderDay && ['covers', 'how', 'terms'].every(k => (x[k] || '') === (b[k] || '')) && (+x.lead || 0) === b.lead; };
  function seedVendors(s, site){
    const picked = A.demo || (s.setup && s.setup[site] && s.setup[site].type), book = A.site().type === 'bookstore', V = s.people.vendors, mark = s.people.vseed = s.people.vseed || {};
    if (!V[site]){ V[site] = picked && book ? BUILT.map(fresh) : []; if (!picked) mark[site] = 'wait'; else if (!book) mark[site] = 'out'; return; }
    if (!picked) return;
    if (book){ if (mark[site]){ BUILT.forEach(v => { if (!V[site].some(x => x.name === v.name)) V[site].push(fresh(v)); }); delete mark[site]; } return; }
    if (mark[site] !== 'out'){ for (let i = V[site].length - 1; i >= 0; i--) if (untouched(V[site][i])) V[site].splice(i, 1); mark[site] = 'out'; }
  }
  // who this kind usually buys from (biztypes-data.js plan.vendors), and two that suit most shops
  function suggested(list){
    const plan = (A.btype().plan || {}).vendors || [], has = n => list.some(x => x.name.toLowerCase() === n.toLowerCase());
    const more = GENERAL_VENDORS.filter(v => !has(v.name) && (v.name !== 'Faire' || A.suits({only:['retail', 'bookstore']})) && !plan.some(([w]) => w.includes(v.name)));
    return plan.map(([who, what]) => ({who, what})).concat(more.map(v => ({who:v.name, what:v.covers, v})));
  }

  function P(){ const s = S(); s.people = s.people || {};
    s.people.vendors = s.people.vendors || {}; s.people.customers = s.people.customers || {};
    if (!s.people.margin || !s.people.margin.tiers) s.people.margin = Object.assign({tiers:[[50,0.45],[200,0.35],[500,0.28],[1e9,0.22]], ship:0}, s.people.margin); // partial saved data (a synced copy without one of them)
    const site = S().site;
    seedVendors(s, site);
    if (!s.people.customers[site] && !A.demo){ s.people.customers[site] = []; }
    if (!s.people.customers[site]){ const d = isoDay(new Date());
      s.people.customers[site] = [
        {id:uid(), n:'Maya Thao', email:'', phone:'', bday:addDays(d,9).slice(5), likes:'Manga (shonen), fantasy', consent:true, notes:'Prefers a text when orders arrive (sample)', orders:[], since:addDays(d,-200)},
        {id:uid(), n:'Dale Kowalski', email:'', phone:'', bday:'', likes:'Local history, cookbooks', consent:false, notes:'Asks about new local history books (sample)', orders:[], since:addDays(d,-40)}];
      A.save(); }
    return s.people; }
  const vendors = () => P().vendors[S().site];
  const customers = () => P().customers[S().site];

  // ---------- margin rules for special orders ----------
  // Bigger orders take a smaller margin, as the owner sets. Price = cost / (1 - margin), rounded up to the next $0.49 or $0.99.
  function marginFor(cost){ const t = P().margin.tiers.find(([upTo]) => cost <= upTo) || P().margin.tiers[P().margin.tiers.length-1]; return t[1]; }
  function quote(cost, shipping){
    const base = cost + (shipping||0), m = marginFor(base), raw = base / (1 - m);
    const price = Math.max(raw, base + 3); // never less than $3 over cost, so small orders still pay for the time
    const nice = Math.floor(price) + (price % 1 <= 0.49 ? 0.49 : 0.99);
    return {m, price:+nice.toFixed(2), profit:+(nice - base).toFixed(2)};
  }

  // The store's sales tax in percent, one answer for every screen: A.salesTax (facts.js, wave 9).
  A.specialQuote = quote; A.peopleData = P; // used by quick notes (jot.js)
  A.custOrderItem = (c, o) => orderItem(c, o); // the customer memory card (custmem.js) shows the same order rows

  function vendorsView(v){
    v.append(head('Buying · '+A.site().name, 'Vendors', 'Who you buy from, how to order, terms and lead times. Keep account numbers and passwords out of here: use your password manager.'));
    const list = vendors(), book = A.words().isBook;
    // round 2 (k10): "No vendors yet" while Inventory orders from two of them
    { const s0 = S(), have = new Set(list.map(x => String(x.name || '').trim().toLowerCase())), used = book || A.demo ? [] : [...new Set((((s0.inv || {})[s0.site]) || []).map(i => String(i.vendor || '').trim()).filter(Boolean))].filter(n => !have.has(n.toLowerCase()));
      if (used.length) v.append(h('div',{class:'card soft stockvendors'}, h('p',null, h('b',null, 'Your stock list orders from: '), used.slice(0, 8).join(', ') + '. Add ' + (used.length === 1 ? 'it' : 'them') + ' below so how to order and how long it takes are written down.'))); }
    if (!list.length) v.append(h('div',{class:'card soft novendors'}, h('p',null, 'No vendors yet. Add the places you buy from below: who they are, how you order and how long it takes.')));
    list.forEach(x => {
      const card = h('div',{class:'card'}, h('div',{class:'row'}, h('h2',null,x.name), h('span',{class:'chip '+(x.status==='Active'?'calm':x.status==='Not using'?'grey':'amber')}, x.status)),
        h('p',{class:'small'}, x.covers), x.terms ? h('p',{class:'small muted'}, 'Terms: '+x.terms) : null,
        h('p',{class:'small muted'}, 'How to order: '+(x.how||'—')+(x.lead ? ' · usual lead time '+x.lead+' days' : '')+(x.min ? ' · minimum '+x.min : '')),
        (x.contact || x.email || x.phone) ? h('p',{class:'small'}, 'Contact: '+[x.contact,x.email,x.phone].filter(Boolean).join(' · ')) : null,
        x.notes ? h('p',{class:'small'}, x.notes) : null, A.guideFor ? A.guideFor(x.name) : null);
      if (canEdit()){
        const vn = h('textarea',{name:'notes',rows:'2',maxlength:'600'}, x.notes);
        const f = h('form',{class:'grid g2'},
          h('label',{class:'f'},'Status', h('select',{name:'status'}, STATUS.map(s => h('option',{selected:s===x.status},s)))),
          // fixp13 (p30): these two could only be typed when adding a vendor
          h('label',{class:'f'},'What you buy there', h('input',{type:'text',name:'covers',value:x.covers || '',maxlength:'160'})),
          h('label',{class:'f'},'How to order', h('input',{type:'text',name:'how',value:x.how || '',maxlength:'100'})),
          h('label',{class:'f'},'Lead time (days)', h('input',{type:'number',name:'lead',min:'0',value:String(x.lead||'')})),
          h('label',{class:'f'},'Rep or contact name', h('input',{type:'text',name:'contact',value:x.contact,maxlength:'60'})),
          h('label',{class:'f'},'Contact email', h('input',{type:'email',name:'email',value:x.email,maxlength:'80'})),
          h('label',{class:'f'},'Contact phone', h('input',{type:'tel',name:'phone',value:x.phone,maxlength:'30'})),
          h('label',{class:'f'},'Order minimum', h('input',{type:'text',name:'min',value:x.min,maxlength:'40'})),
          h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'local',checked:!!x.local}), 'Local or regional supplier (counts in the community impact report)'),
          h('label',{class:'f'},'Notes', vn), A.polishButton ? A.polishButton(vn, {kind:'vendor', about:x.name}) : null,
          h('button',{class:'btn sm',type:'submit'},'Save'));
        f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f); ['status','covers','how','contact','email','phone','min','notes'].forEach(k => x[k] = String(d.get(k)||'').trim()); x.lead = +d.get('lead')||0; x.local = !!d.get('local'); A.save(); toast('Saved'); A.route(); });
        card.append(h('details',null, h('summary',null,'Edit'), f));
      }
      v.append(card);
    });
    if (canEdit()){
      const f = h('form',{class:'card grid'}, h('h2',null,'Add a vendor'),
        h('label',{class:'f'},'Name', h('input',{type:'text',name:'name',required:true,maxlength:'60'})),
        h('label',{class:'f'},'What you buy there', h('input',{type:'text',name:'covers',maxlength:'160'})),
        h('label',{class:'f'},'How to order', h('input',{type:'text',name:'how',maxlength:'100'})),
        h('button',{class:'btn',type:'submit'},'Add vendor'));
      f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f);
        list.push({id:uid(), name:String(d.get('name')).trim(), covers:String(d.get('covers')||''), how:String(d.get('how')||''), terms:'', lead:0, status:'Active', contact:'', email:'', phone:'', min:'', notes:''}); A.save(); toast('Added'); A.route(); });
      const sug = book ? [] : suggested(list);
      if (sug.length) v.append(h('div',{class:'card venideas'}, h('h2',null, 'Who '+(A.aKind ? A.aKind(A.site().type) : 'a store like yours')+' often buys from'),
        h('ul',{class:'setuplist'}, sug.map(x => h('li',null, h('b',null, x.who), ': '+x.what+' ', h('button',{class:'linkbtn',type:'button','aria-label':'Add '+x.who,onclick:() => {
          const set = (k, t) => { f.querySelector('[name='+k+']').value = t; };
          set('name', x.v ? x.who : ''); set('covers', x.v ? x.what : x.who.replace(/^An? /, '')+': '+x.what); set('how', x.v ? x.v.how : '');
          f.scrollIntoView({block:'center'}); f.querySelector('[name='+(x.v ? 'how' : 'name')+']').focus(); toast(x.v ? 'Filled in. Tap Add vendor.' : 'Type the name of yours, then tap Add vendor.'); }}, 'Add'))))));
      v.append(f);
    }
  }

  // ---------- finding a special order: new (Amazon, then your vendors), used (eBay, AbeBooks), or from a photo ----------
  const SHOPS = ['Amazon','eBay','AbeBooks'];
  const FIND = [
    ['Amazon', q => 'https://www.amazon.com/s?i=stripbooks&k='+encodeURIComponent(q)],
    ['eBay (used)', q => 'https://www.ebay.com/sch/i.html?_sacat=267&_nkw='+encodeURIComponent(q)],
    ['AbeBooks (used)', q => 'https://www.abebooks.com/servlet/SearchResults?kn='+encodeURIComponent(q)]];
  function findRow(getQ){
    const go = (mk) => { const q = String(getQ()||'').trim(); if (!q) return toast('Type the title or ISBN first, or scan it'); window.open(mk(q), '_blank', 'noopener'); };
    return h('details',{class:'card soft'}, h('summary',null,'Find it: Amazon, your vendors, used copies, or a photo'),
      h('p',{class:'small muted'},'Check Amazon first, then your vendors (better margin), then eBay or AbeBooks for a used or out-of-print copy. Each opens in a new tab with what you typed above.'),
      h('div',{class:'row'}, FIND.map(([n, mk]) => h('button',{class:'btn ghost sm',type:'button',onclick:()=>go(mk)}, n)),
        A.VIEWS.titles ? h('a',{class:'btn ghost sm',href:'#/titles'},'Your vendors (Title search)') : null),
      h('p',{class:'small'}, h('b',null,'Only have a photo? '), 'If it has a barcode, use Scan the book above. No barcode (an old cover, a picture on their phone): open ',
        h('a',{href:'https://lens.google.com/',target:'_blank',rel:'noopener'},'Google Lens'), ' or ', h('a',{href:'https://www.bing.com/visualsearch',target:'_blank',rel:'noopener'},'Bing Visual Search'),
        ', upload the picture, and copy the title and author it finds into Item. The picture stays between you and that site; the app does not send it anywhere.'));
  }
  function custForm(list, away){
    const nf = h('form',{class:'card grid'}, h('h2',null,'Add a customer'),
      h('label',{class:'f'},'Name', h('input',{type:'text',name:'n',required:true,maxlength:'60'})),
      h('label',{class:'f'},'Email or phone', h('input',{type:'text',name:'contact',maxlength:'80'})),
      !away ? null : canAddr() ? h('label',{class:'f'},'Address (managers and the owner see it)', h('input',{type:'text',name:'addr',maxlength:'160',autocomplete:'off'})) : h('p',{class:'small muted'},'A manager adds the address. It stays private.'),
      h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'consent'}), 'They said yes to offers and news by email'),
      h('button',{class:'btn',type:'submit'},'Add customer'));
    nf.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(nf), ct = String(d.get('contact')||'').trim();
      const c = {id:uid(), n:String(d.get('n')).trim(), email:/@/.test(ct)?ct:'', phone:/@/.test(ct)?'':ct, bday:'', likes:'', consent:!!d.get('consent'), consentAt:d.get('consent') ? isoDay(new Date()) : '', notes:'', orders:[], since:isoDay(new Date())}, at = String(d.get('addr') || '').trim(); list.push(c); if (at && canAddr()) setAddr(c, at); A.save(); toast('Added'); A.route(); });
    return nf;
  }
  function customersView(v){
    const W = A.words(), book = W.isBook, away = A.noCounter(); // away: work at the customer's place, nothing to order in or hold
    v.append(head('Customers · '+A.site().name, away ? 'Customers' : book ? 'Customers and special orders' : 'Customers and their orders', away ? 'Who you work for: how to reach them, where they live and what to know before you go.'
      : 'Regulars, what they like, birthdays, and '+(book ? 'special' : 'customer')+' orders priced with your margin rules.'));
    if (A.guide && book) v.append(A.guide('orderin', 'How ordering a book in works'));
    if (!away && A.VIEWS.neworder && A.viewOn('neworder')) v.append(h('p',null, h('a',{class:'btn',href:'#/neworder'},'+ Take a customer order'), ' ', h('a',{class:'btn ghost',href:'#/trace'},'Every order and its next step')));
    if (A.VIEWS.listorder && A.viewOn('listorder')) v.append(h('p',null, h('a',{class:'btn ghost sm',href:'#/listorder'},'🎁 A whole list? Order a customer\'s list')));
    const list = customers(); moveAddrs(list);
    // a scan (scanner anywhere on this screen, or the camera) fills in the item; cost comes from the last delivery if there was one
    const soCam = h('div',{class:'camwrap'});
    async function soScan(code){ const r = await A.scanner.lookup(code), it = qf.querySelector('[name=item]'), cost = qf.querySelector('[name=cost]'), k = r.isbn || r.code, seen = (S().costs || {})[k];
      it.value = ((r.title ? A.scanner.label(r) : '')+' '+k).trim().slice(0, 120); if (seen && !cost.value){ cost.value = (+seen.cost).toFixed(2); qf.dispatchEvent(new Event('input')); }
      toast(r.title ? 'Item filled in: '+r.title : 'Code filled in. Add the title.'); it.focus(); }
    // special order quote
    const qf = h('form',{class:'card grid'}, h('h2',null, book ? 'Special order' : 'Order for a customer'),
      h('label',{class:'f'},'Customer', h('select',{name:'c'}, list.map(c => h('option',{value:c.id},c.n)))),
      h('label',{class:'f'},book ? 'Item (title, ISBN or product)' : 'Item (name or barcode)', h('input',{type:'text',name:'item',required:true,maxlength:'120'})),
      h('div',{class:'row'}, A.scanner.camButton(code => soScan(code), soCam, {once:true, camText:'📷 Scan the '+(book ? 'book' : 'item')}), h('span',{class:'small muted'},'or scan it with the barcode scanner')), soCam,
      book ? findRow(() => qf.querySelector('[name=item]').value) : null,
      h('label',{class:'f'},'Bought from', h('select',{name:'ven'}, vendors().filter(x => x.status !== 'Not using').map(x => x.name).concat((book ? SHOPS : ['Somewhere else']).filter(n => !vendors().some(x => x.name.toLowerCase() === n.toLowerCase()))).map(n => h('option',null,n)))),
      h('label',{class:'f'},'Their order number (optional; from the order email, so the app can follow it to your door)', h('input',{type:'text',name:'oref',maxlength:'40',placeholder:'e.g. 111-2223334-5556667'})),
      h('label',{class:'f'},'Your cost ($)', h('input',{type:'number',name:'cost',step:'0.01',min:'0',required:true})),
      h('label',{class:'f'},'Shipping for this item ($)', h('input',{type:'number',name:'ship',step:'0.01',min:'0',value:'0'})),
      h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'noret'}), 'The vendor won\'t take it back (non-returnable or short discount)'),
      h('label',{class:'f'},'Paid now ($, deposit or in full)', h('input',{type:'number',name:'paid',step:'0.01',min:'0',value:'0'})),
      h('p',{class:'msg',id:'quoteOut','aria-live':'polite'},'Type the cost to see the price.'),
      h('button',{class:'btn',type:'submit'}, book ? 'Save special order' : 'Save order'));
    const out = () => qf.querySelector('#quoteOut');
    qf.addEventListener('input', () => { const d = new FormData(qf), cost = +d.get('cost'); if (!(cost > 0)) return;
      const q = quote(cost, +d.get('ship')||0); out().textContent = 'Charge '+money(q.price)+' · margin '+Math.round(q.m*100)+'% · you make '+money(q.profit)+' · '+depositTip(q.price, !!d.get('noret')); });
    qf.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(qf), c = list.find(x => x.id === d.get('c')), q = quote(+d.get('cost'), +d.get('ship')||0);
      if (!c) return toast('Add the customer first (bottom of this page)');
      c.orders.push({id:uid(), at:isoDay(new Date()), item:String(d.get('item')).trim(), ven:d.get('ven'), cost:+d.get('cost'), ship:+d.get('ship')||0, price:q.price, status:'To order',
        noret:!!d.get('noret'), paid:Math.round((+d.get('paid')||0)*100)/100, when:{'To order':isoDay(new Date())}, contacts:[], orderRef:String(d.get('oref')||'').trim()}); A.save(); toast((book ? 'Special order' : 'Order')+' saved for '+c.n); A.route(); });
    const addCust = custForm(list, away);
    if (away){ v.append(addCust); if (list.some(c => c.orders.length)) v.append(waitingCard(list)); }
    else { v.append(waitingCard(list), qf);
      A.scanner.listen(qf, soScan); { const carried = A.scanner.take(); if (carried) soScan(carried); } }
    // customer cards
    const soon = c => { if (!c.bday) return false; const d = isoDay(new Date()).slice(5), e = addDays(isoDay(new Date()),14).slice(5); return d <= e ? (c.bday >= d && c.bday <= e) : (c.bday >= d || c.bday <= e); };
    list.forEach(c => {
      const card = h('div',{class:'card'}, h('div',{class:'row'}, h('h2',null,c.n), soon(c) ? h('span',{class:'chip calm'},'Birthday soon') : null, c.consent ? h('span',{class:'chip'},'OK to email offers'+(c.consentAt ? ' since '+A.fmtDate(c.consentAt) : '')) : null),
        addrOf(c) ? h('p',{class:'small custaddr'}, '📍 '+addrOf(c)+' ', h('a',{href:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(addrOf(c)),target:'_blank',rel:'noopener'}, 'Map')) : null,
        c.likes ? h('p',{class:'small'},(away ? 'Good to know: ' : 'Likes: ')+c.likes) : null, c.notes && isMgr() ? h('p',{class:'small muted'}, c.notes) : null, A.custLink ? A.custLink(c) : null,
        c.orders.length ? h('div',{class:'list'}, c.orders.map(o => orderItem(c, o))) : null);
      if (canEdit()){
        const cn = h('textarea',{name:'notes',rows:'2',maxlength:'600'}, c.notes);
        const f = h('form',{class:'grid g2'},
          h('label',{class:'f'},'Email', h('input',{type:'email',name:'email',value:c.email,maxlength:'80'})),
          h('label',{class:'f'},'Phone', h('input',{type:'tel',name:'phone',value:c.phone,maxlength:'30'})),
          away && canAddr() ? h('label',{class:'f'},'Address (managers and the owner see it)', h('input',{type:'text',name:'addr',value:addrOf(c),maxlength:'160',autocomplete:'off'})) : null,
          h('label',{class:'f'},'Birthday (month and day)', h('input',{type:'text',name:'bday',value:c.bday,placeholder:'MM-DD',pattern:'\\d{2}-\\d{2}',maxlength:'5'})),
          h('label',{class:'f'}, away ? 'Good to know (pets, parking; never a door code)' : 'Likes', h('input',{type:'text',name:'likes',value:c.likes,maxlength:'160'})),
          isMgr() && !A.custLink ? [h('label',{class:'f'},'Notes', cn), A.polishButton ? A.polishButton(cn, {kind:'customer', about:c.n}) : null] : null,
          h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'updates',checked:c.updates !== false}), 'OK to message them about their orders'),
          h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'consent',checked:c.consent}), 'They said yes to offers and news by email'),
          h('p',{class:'small muted'},'Texts with offers need their written OK first (federal TCPA), so keep offers to email unless they signed up for texts, and honor a "stop" within 10 business days. Order-ready messages are separate.'),
          h('button',{class:'btn sm',type:'submit'},'Save'));
        f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f); ['email','phone','bday','likes'].concat(d.has('notes') ? ['notes'] : []).forEach(k => c[k] = String(d.get(k)||'').trim()); if (d.has('addr') && canAddr()) setAddr(c, String(d.get('addr') || '').trim());
          const was = !!c.consent; c.consent = !!d.get('consent'); c.updates = !!d.get('updates');
          if (was !== c.consent){ c.consentAt = isoDay(new Date()); (c.consentLog = c.consentLog || []).push({id:uid(), at:new Date().toISOString(), yes:c.consent, by:A.me()}); }
          A.save(); toast('Saved'); A.route(); });
        card.append(h('details',null, h('summary',null,'Edit'), f));
      }
      v.append(card);
    });
    if (!away) v.append(addCust);
    if (canEdit() && !away) v.append(h('button',{class:'btn quiet sm',type:'button',onclick:()=>download('special-orders-'+isoDay(new Date())+'.csv','text/csv',
      toCsv([['Customer','Item','Vendor','Cost','Shipping','Price','Paid','Status','Date','Days waiting'], ...list.flatMap(c => c.orders.map(o => [c.n,o.item,o.ven,o.cost.toFixed(2),o.ship.toFixed(2),o.price.toFixed(2),(o.paid||0).toFixed(2),o.status,o.at,waited(o)]))]))},'Download special orders (.csv)'));
  }

  // ---------- special orders: deposits, pickup messages, contact log, days waiting ----------
  // Bookseller practice (Nov 2026 research): take full prepayment when the vendor won't take the item back,
  // a deposit otherwise; tell the customer the day it arrives; log "left a message" apart from "spoke to them";
  // remind weekly; hold about 30 days, then a last reminder before it goes on the shelf.
  const STEPS = ['To order','Ordered','Arrived','Customer told','Picked up','Back to stock','Not coming'];
  const OPEN = ['To order','Ordered'], HOLD = ['Arrived','Customer told'];
  const HOLD_DAYS = 30;
  const statusOf = o => o.status === 'Arrived, customer told' ? 'Customer told' : o.status; // older records
  const daysSince = d => d ? Math.max(0, Math.round((new Date(isoDay(new Date())+'T12:00:00') - new Date(d+'T12:00:00')) / 864e5)) : 0;
  const arrivedOn = o => (o.when && (o.when['Arrived'] || o.when['Customer told'])) || o.at || ''; // older records: order date
  const waited = o => HOLD.includes(statusOf(o)) ? daysSince(arrivedOn(o)) : OPEN.includes(statusOf(o)) ? daysSince(o.at) : '';
  // The store's deposit rule, one place for every order screen (zero-experience test, Dec 10: the order form never
  // asked for a deposit). Owner sets it on Order pricing: no deposit under $X, otherwise Y% (at least $5);
  // a book the vendor won't take back is paid in full.
  const depRule = () => { const m = P().margin; return {under:m.depUnder != null ? +m.depUnder : 0, pct:m.depPct != null ? +m.depPct : 0.2}; };
  function depositFor(price, noret){
    price = +price || 0; const r = depRule();
    if (!price) return {amount:0, text:'Add the price to see the deposit.'};
    if (noret) return {amount:price, full:true, text:'Take full payment now: the vendor won\'t take it back.'};
    if (price < r.under) return {amount:0, text:'No deposit needed: the store\'s rule is no deposit under '+money(r.under)+'.'};
    const amount = Math.min(price, Math.max(5, Math.ceil(price * r.pct)));
    return {amount, text:'Take a '+money(amount)+' deposit now ('+Math.round(r.pct * 100)+'% of '+money(price)+(r.under ? '; none under '+money(r.under) : '')+').'};
  }
  A.depositFor = depositFor; A.depositRule = depRule;
  function depositTip(price, noret){ const d = depositFor(price, noret); return d.full ? 'Take full payment now (they can\'t send it back)' : d.amount ? 'Suggested deposit '+money(d.amount) : 'No deposit needed'; }
  function pickupText(c, o){
    const store = A.site().name, due = Math.max(0, +(o.price - (o.paid||0)).toFixed(2));
    return (A.storeWay ? A.storeWay.greet(c.n) : 'Hi '+(A.hiName ? A.hiName(c.n) : c.n.split(' ')[0]))+', good news from '+store+': '+o.item+' is in and waiting for you at the counter. '+
      (due > 0 ? 'The balance is '+money(due)+(A.salesTax() === 0 ? '. ' : ' plus tax. ') : +o.price > 0 ? 'It is already paid for. ' : o.paid ? 'We have your '+money(o.paid)+' deposit and will go over the balance with you. ' : '')+'We\'ll hold it for '+HOLD_DAYS+' days. Thank you!';
  }
  function contactRow(c, o){
    const t = pickupText(c, o), mail = c.email ? 'mailto:'+encodeURIComponent(c.email)+'?subject='+encodeURIComponent('Your order is in')+'&body='+encodeURIComponent(t) : null,
      sms = c.phone ? 'sms:'+c.phone.replace(/[^\d+]/g,'')+'?&body='+encodeURIComponent(t) : null;
    const log = k => { o.contacts = o.contacts || []; o.contacts.push({id:uid(), at:new Date().toISOString(), k, by:A.me()});
      if (k === 'spoke' || k === 'sent'){ if (statusOf(o) === 'Arrived'){ o.status = 'Customer told'; (o.when = o.when || {})['Customer told'] = isoDay(new Date()); } } A.save(); A.route(); };
    return h('div',{class:'grid'},
      c.updates === false ? h('p',{class:'small muted'},'This customer asked not to get order messages. Tell them in person or when they call.') :
      h('div',{class:'row'},
        h('button',{class:'btn ghost sm',type:'button',onclick:e => A.copy(t, e.target)},'Copy pickup message'),
        mail ? h('a',{class:'btn ghost sm',href:mail,onclick:()=>log('sent')},'Email it') : null,
        sms ? h('a',{class:'btn ghost sm',href:sms,onclick:()=>log('sent')},'Text it') : null),
      h('div',{class:'row'},
        h('button',{class:'btn quiet sm',type:'button',onclick:()=>log('left')},'Left a message'),
        h('button',{class:'btn quiet sm',type:'button',onclick:()=>log('spoke')},'Spoke to them')),
      (o.contacts||[]).length ? h('p',{class:'small muted'}, 'Contact log: '+o.contacts.map(x => A.fmtTime(x.at)+' '+({left:'left a message',spoke:'spoke to them',sent:'sent the message'}[x.k]||x.k)+' ('+x.by+')').join(' · ')) : null);
  }
  function orderItem(c, o){
    const st = statusOf(o), w = waited(o), due = Math.max(0, +(o.price - (o.paid||0)).toFixed(2));
    const flag = HOLD.includes(st) && w >= HOLD_DAYS ? h('span',{class:'chip red'},'Held '+w+' days: last reminder, then shelve')
      : HOLD.includes(st) && w >= 7 ? h('span',{class:'chip amber'},'Waiting '+w+' days: remind them') : null;
    const setStatus = s2 => { o.status = s2;
      // Stopped with money taken on it: owed back until Refund given (Where is it). Moving it on again clears it.
      if ((s2 === 'Not coming' || s2 === 'Back to stock') && +o.paid > 0 && !o.owe) o.owe = {amt:+o.paid, why:'the order was stopped', at:isoDay(new Date())};
      else if (o.owe && !o.owe.doneAt && s2 !== 'Not coming' && s2 !== 'Back to stock') delete o.owe;
      (o.when = o.when || {})[s2] = isoDay(new Date()); A.save(); A.route(); };
    return h('div',{class:'item'}, h('b',null,o.item),
      h('span',{class:'small muted'}, o.ven+' · '+money(o.price)+' · '+(o.paid ? 'paid '+money(o.paid)+(due > 0 ? ', '+money(due)+' due' : +o.price > 0 ? ', paid in full' : ', price not set yet') : 'nothing paid yet')+' · ordered '+A.fmtDate(o.at)+(o.noret ? ' · non-returnable' : '')),
      flag,
      h('div',{class:'row'}, STEPS.map(s2 => h('button',{class:'btn sm '+(st===s2?'':'quiet'),type:'button','aria-pressed':String(st===s2),onclick:()=>setStatus(s2)}, s2))),
      OPEN.includes(st) ? h('label',{class:'f small'},'Their order number (so "Are my orders all in?" can follow it)', h('input',{type:'text',maxlength:'40',value:o.orderRef||'',placeholder:'From the order email',
        onchange:e=>{ o.orderRef = e.target.value.trim(); A.save(); toast('Saved'); }})) : null,
      HOLD.includes(st) ? contactRow(c, o) : null);
  }
  function waitingCard(list){
    const rows = list.flatMap(c => c.orders.filter(o => HOLD.includes(statusOf(o))).map(o => ({c, o, w:waited(o)}))).sort((a,b) => b.w - a.w);
    const open = list.reduce((n,c) => n + c.orders.filter(o => OPEN.includes(statusOf(o))).length, 0);
    return h('div',{class:'card'}, h('h2',null,'Waiting for pickup'),
      rows.length ? h('div',{class:'list'}, rows.map(({c,o,w}) => h('div',{class:'item'}, h('b',null, o.item+' · '+c.n),
        h('span',{class:'small muted'}, statusOf(o)+' · '+w+' day'+(w===1?'':'s')+' since it arrived'+((o.contacts||[]).length ? ' · last contact '+A.fmtDate(o.contacts[o.contacts.length-1].at.slice(0,10)) : ' · not contacted yet')),
        w >= HOLD_DAYS ? h('span',{class:'chip red'},'Hold time is up') : w >= 7 ? h('span',{class:'chip amber'},'Remind this week') : null)))
        : h('p',{class:'muted'},'Nothing waiting on the hold shelf.'),
      h('p',{class:'small muted'}, open+' more on order. Holds last '+HOLD_DAYS+' days. Remind customers weekly, and log each try so the next person knows.'));
  }

  function marginView(v){
    v.append(head('Owner · '+A.site().name, 'Special order pricing', 'Set your margin by order size. Bigger orders can take a smaller margin and still be worth the time.'));
    if (S().tier !== 'owner'){ v.append(A.needLevel('owner','Setting prices')); return; }
    const T = P().margin.tiers, f = h('form',{class:'card grid'});
    T.forEach(([upTo,m],i) => f.append(h('label',{class:'f'}, (i === T.length-1 ? 'Orders over '+money(T[i-1][0]) : 'Orders up to '+money(upTo))+': margin %',
      h('input',{type:'number',name:'m'+i,min:'0',max:'80',value:String(Math.round(m*100))}))));
    const r = depRule();
    f.append(h('p',{class:'small muted'},'Example: a $20 cost at 45% margin is priced at $36.49. Margin is profit as a share of the price.'),
      h('h3',null,'Deposits on special orders'),
      h('label',{class:'f'},'No deposit for orders under ($)', h('input',{type:'number',name:'depUnder',min:'0',step:'1',value:String(r.under)})),
      h('label',{class:'f'},'Sales tax (%)', h('input',{type:'number',name:'taxPct',min:'0',max:'20',step:'0.01',value:A.salesTax() == null ? '' : String(A.salesTax())})),
      h('label',{class:'f'},'Deposit on everything else (%)', h('input',{type:'number',name:'depPct',min:'0',max:'100',step:'5',value:String(Math.round(r.pct * 100))})),
      h('p',{class:'small muted'},'Staff see this on every order form: "Take a $X deposit now". '+(A.words().isBook ? 'Books' : 'Items')+' the vendor won\'t take back are always paid in full.'),
      h('button',{class:'btn',type:'submit'},'Save pricing'));
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f); T.forEach((t,i) => t[1] = Math.min(0.8, Math.max(0, (+d.get('m'+i)||0)/100)));
      P().margin.depUnder = Math.max(0, +d.get('depUnder') || 0); if (A.setStoreTax) A.setStoreTax(d.get('taxPct') === '' ? null : Math.min(20, Math.max(0, +d.get('taxPct') || 0))); else P().margin.taxPct = Math.min(20, Math.max(0, +d.get('taxPct') || 0)); P().margin.depPct = Math.min(1, Math.max(0, (+d.get('depPct') || 0) / 100)); A.save(); toast('Saved'); A.route(); });
    v.append(f);
  }

  A.register({id:'people', name:'Vendors and customers', what:'Vendor directory with status, terms and lead times; customers with birthdays, likes, consent and special orders priced by your margin rules.', tiers:['lead','manager','owner'],
    views:{vendors:{t:'Vendors', ic:'🚚', render:vendorsView}, customers:{t:'Customers', ic:'🙂', render:customersView}, pricing:{t:'Order pricing', ic:'💲', render:marginView}}});
  A.homeHooks.push(v => { const b = customers().filter(c => { if (!c.bday) return false; const d = isoDay(new Date()).slice(5), e = addDays(isoDay(new Date()),7).slice(5); return d <= e ? (c.bday >= d && c.bday <= e) : (c.bday >= d || c.bday <= e); });
    const waiting = customers().flatMap(c => c.orders.filter(o => OPEN.includes(statusOf(o))));
    const held = customers().flatMap(c => c.orders.filter(o => HOLD.includes(statusOf(o))));
    const late = held.filter(o => waited(o) >= 7).length;
    if (b.length || waiting.length || held.length) v.append(h('div',{class:'card'}, h('h2',null,'Customers this week'),
      b.length ? h('p',null,'Birthdays: '+b.map(c => c.n).join(', ')) : null, waiting.length ? h('p',null, waiting.length+' special orders not in yet. ', h('a',{href:'#/customers'},'See them')) : null,
      held.length ? h('p',null, held.length+' waiting for pickup'+(late ? ', '+late+' for a week or more' : '')+'. ', h('a',{href:'#/customers'},'Tell them')) : null)); });
  window.SSPeople = {quote, marginFor};
})();
