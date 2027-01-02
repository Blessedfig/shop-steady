// Your units (#/units): each rental apartment, room or client home as a one-page sheet anyone can follow, plus the rules
// behind the cleaning. Christian, Dec 7 2026: "include the lists for cleaning the apartments and what we're doing with them
// for other people to know", shared with the home-care / cleaning app. Content lives in rental-data.js (shared); this file
// is only the screen.
//
//   #/units          the units (status, sleeps, what's due), "What the rules ask" (law / Airbnb-Vrbo / best practice), and
//                    for managers: add a unit, or bring in unit sheets from a file.
//   #/units/<name>   About this unit: the facts a stand-in needs (entry, keys, supplies, trash, parking), things to know,
//                    what we're doing with it, this unit's extra turnover steps, the linens and supplies list (par), and
//                    the deep-clean schedule with "Done today". Printable. Managers edit it in place.
// Data: shared doc 'upkeep'[site] (upkeep.js): units[] (names, as turnover.js and staymoney.js already use), info{name:unit},
// deep{name:{taskId:{d, by}}}. Door codes and passwords never go here (keys-and-access rule): a sheet says where they're kept.
(function(){
  const A = window.SSApp, R = window.SSRentalData, U = window.SSUpkeepData; if (!A || !R || !U) return;
  const {h, head, toast, isoDay} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => (RANK[S().tier] || 1) >= 3;
  const today = () => isoDay(new Date());
  const X = () => { const s = S(); s.upkeep = s.upkeep || {}; const x = s.upkeep[s.site] = s.upkeep[s.site] || {};
    x.units = x.units || []; x.info = x.info || {}; x.deep = x.deep || {}; return x; };
  const peek = () => { const x = ((S().upkeep || {})[S().site]) || {}; return {units:x.units || [], info:x.info || {}, deep:x.deep || {}}; };
  const infoOf = name => peek().info[name] || {name};
  // k05, k06, k07 (round 2): a cleaning company's regular customer opened as a vacation rental: guest supplies, an evacuation
  // map "required", a short-stay license. A client's home has its own sheet; the lodging rules, supplies and license jobs
  // are for a place marked as a rental. Other businesses keep the rental sheet.
  const homes = () => !!(A.suits && A.suits({only:['nocounter'], not:['stays']}));
  const isHome = u => homes() && !(u && u.kind === 'rental');
  // round 3: a cleaning company's rental jobs show once one of its houses is marked as a rental, or it has rental money
  A.hasRental = () => peek().units.some(n => infoOf(n).kind === 'rental') || ((((S().stays || {})[S().site] || {}).inc) || []).length > 0;
  A.cleansHomes = homes; A.isHome = name => isHome(peek().info[name]);
  // The client's name, phone and price: managers and the owner only, in the private customer area (like gift.js gcc);
  // a crew login never receives it. The sheet itself (address, day, pets) is for the crew.
  const canPriv = () => isMgr() && (A.demo || !A.sb || (RANK[A.loginRole || A.myRole] || 0) >= 3);
  const priv = name => canPriv() ? ((((S().custmem || {})[S().site] || {}).houses || {})[name] || {}) : {};
  const setPriv = (name, v) => { if (!canPriv()) return; const s = S(), c = s.custmem = s.custmem || {}, m = c[s.site] = c[s.site] || {}; m.houses = m.houses || {}; if (v) m.houses[name] = v; else delete m.houses[name]; };
  // Round 3 (k05, k07): "Booked" on a customer request (frontdesk.js) starts the house sheet, so nothing is typed twice. The
  // name, phone and price go in the private part. A sheet that is already there is only filled where it is empty.
  A.makeHouse = o => { if (!homes() || !isMgr() || !o || !o.who) return null; const x = X(), key = z => String(z || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const same = x.units.find(n => o.address && key((x.info[n] || {}).address) === key(o.address)), last = String(o.who).trim().split(/\s+/).pop(); let nm = same || last + ' house';
    for (let i = 2; !same && x.units.includes(nm); i++) nm = last + ' house ' + i;
    const old = x.info[nm] || {}; if (!x.units.includes(nm)) x.units.push(nm);
    x.info[nm] = R.clean(Object.assign({}, old, {name:nm, address:old.address || o.address || '', every:old.every || o.every || ''}));
    if (canPriv()){ const p = priv(nm); setPriv(nm, {who:p.who || o.who, phone:p.phone || o.phone || '', price:p.price || o.price || ''}); }
    return {name:nm, made:!same}; };
  A.dropHouse = name => { const x = X(); x.units = x.units.filter(n => n !== name); delete x.info[name]; setPriv(name, null); };
  // the calendar form filled in from the sheet; everyone sees the calendar, so no phone, price or customer name goes with it
  const toCal = u => { const e = String(u.every || ''), rep = /every week/i.test(e) ? '1' : /2 weeks/i.test(e) ? '2' : /4 weeks/i.test(e) ? '4' : '', m = /\b(\d{1,2})(?::(\d\d))?\s*([ap])?m?\b/i.exec(u.day || '');
    const hr = m ? +m[1] + (m[3] ? (/p/i.test(m[3]) && +m[1] < 12 ? 12 : /a/i.test(m[3]) && +m[1] === 12 ? -12 : 0) : +m[1] < 7 ? 12 : 0) : 99;
    const wd = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].findIndex(d => new RegExp('\\b' + d, 'i').test(u.day || '')); let date = '';
    if (wd >= 0){ const d = new Date(); d.setDate(d.getDate() + ((wd - d.getDay() + 7) % 7 || 7)); date = isoDay(d); }
    A.calPre = {at:Date.now(), t:u.name + ', cleaning', kind:'job', date, time:hr < 24 ? String(hr).padStart(2, '0') + ':' + (m[2] || '00') : '', note:[u.address, e].filter(Boolean).join(' · ').slice(0, 300), rep}; location.hash = '#/calendar/list'; };
  const fmt = d => { try { return new Date(d + 'T12:00:00').toLocaleDateString(undefined, {month:'short', day:'numeric'}); } catch(e){ return d; } };
  const SRC = k => R.SRC[k] || U.SRC[k];
  const lvl = l => { const L = R.LEVELS[l] || R.LEVELS.best; return h('span', {class:'chip un-lvl un-' + l, title:L[2]}, L[0] + ' ' + L[1]); };
  const timeTxt = t => { if (!t) return ''; const m = String(t).match(/^(\d{1,2}):(\d{2})$/); if (!m) return t;
    const H = +m[1]; return ((H + 11) % 12 + 1) + (m[2] === '00' ? '' : ':' + m[2]) + (H < 12 ? ' AM' : ' PM'); };
  const region = () => { const us = peek().units.map(n => infoOf(n).region).filter(Boolean); return us[0] || ''; };

  // ---------- the deep-clean schedule for one unit ----------
  const stat = (u, t) => U.status(t, ((peek().deep[u.name] || {})[t.id] || {}).d || null, today());
  function dueFor(u){ return isHome(u) ? [] : R.deepFor(u).map(t => ({t, s:stat(u, t)})).filter(o => o.s.state === 'due'); }
  function markDone(u, t){ const x = X(), d = x.deep[u.name] = x.deep[u.name] || {}; d[t.id] = {d:today(), by:String(A.me() || '').replace(/ \(sample\)$/, '')}; A.save(true); toast('✓ ' + t.t); }

  // ---------- 1. the list ----------
  function unitCard(name){
    const u = Object.assign({name}, infoOf(name)), due = dueFor(u), law = due.filter(o => o.t.level === 'law').length;
    const bits = isHome(u) ? [u.address, [u.every, u.day].filter(Boolean).join(', '), u.pets ? 'Pets: ' + u.pets : ''].filter(Boolean) : [u.sleeps ? 'sleeps ' + u.sleeps : '', u.bedrooms ? u.bedrooms + ' bedroom' + (u.bedrooms > 1 ? 's' : '') : '', u.baths ? u.baths + ' bath' : ''].filter(Boolean);
    return h('a', {class:'card un-card', href:'#/units/' + encodeURIComponent(name)},
      h('div', {class:'row'}, h('b', null, name), u.status && u.status !== 'live' ? h('span', {class:'chip grey'}, statusOf()[u.status]) : null),
      bits.length ? h('div', {class:'small muted'}, bits.join(' · ')) : h('div', {class:'small muted'}, 'No details yet: open it to fill in the sheet.'),
      due.length ? h('div', {class:'small'}, '🧽 ' + due.length + ' deep-clean job' + (due.length > 1 ? 's' : '') + ' due' + (law ? ' (' + law + ' the law asks for)' : '')) : null,
      h('span', {class:'small'}, isHome(u) ? 'Open this house →' : 'About this unit →'));
  }
  function rulesCard(){
    const reg = region(), rules = R.rulesFor(reg), card = h('details', {class:'card un-rules', id:'un-rules'},
      h('summary', null, h('b', null, 'What the rules ask'), h('span', {class:'small muted'}, ' · ' + rules.length + ' items, checked ' + fmt(R.CHECKED))));
    card.append(h('p', {class:'small'}, 'Three kinds: what the law asks', reg ? ' (' + reg + ')' : '', ', what Airbnb and Vrbo ask, and what pros recommend. Each one says where it\'s covered, so nothing here is extra work: the turnover list and the schedule already do it.'));
    ['law', 'platform', 'best'].forEach(l => { const rs = rules.filter(r => r.level === l); if (!rs.length) return;
      card.append(h('h3', null, lvl(l)), h('p', {class:'small muted'}, R.LEVELS[l][2]),
        h('ul', {class:'un-rulelist'}, rs.map(r => { const src = r.src.map(SRC).filter(Boolean);
          const at = r.at === 'owner' ? 'Owner\'s job' : r.at.startsWith('guide:') ? 'Guide: ' + ((window.SSBasicsData && SSBasicsData.lessons[r.at.slice(6)]) || {}).t :
            r.at.startsWith('u_') ? 'On the deep-clean schedule' : 'On the turnover list';
          const link = r.at.startsWith('guide:') ? '#/lesson/' + r.at.slice(6) : null;
          return h('li', null, h('b', null, r.t), h('div', {class:'small'}, r.means), h('div', {class:'small muted'}, link ? h('a', {href:link}, at + ' →') : at,
            src.length ? ' · ' : '', src.map((s, i) => [i ? ', ' : '', h('a', {href:s[2], target:'_blank', rel:'noopener'}, s[1])]))); }))); });
    if (!reg) card.append(h('p', {class:'small muted'}, 'The law items are Wisconsin\'s (ATCP 72). In another state, check your state\'s lodging rule; set the state on each unit\'s sheet.'));
    return card;
  }
  function addCard(redraw){
    const nm = h('input', {type:'text', maxlength:'60', placeholder:homes() ? 'A short name the crew knows, e.g. Garcia house' : 'Name, e.g. Unit A', 'aria-label':homes() ? 'New house name' : 'New unit name'});
    const file = h('input', {type:'file', accept:'.json,application/json', 'aria-label':'Unit sheets file'});
    file.addEventListener('change', async () => { const f = file.files[0]; if (!f) return;
      try { const n = bring(JSON.parse(await f.text())); toast(n ? n + ' unit sheet' + (n > 1 ? 's' : '') + ' brought in' : 'No units found in that file.'); redraw(); }
      catch(e){ toast('That file isn\'t a unit sheets file.'); } file.value = ''; });
    return h('details', {class:'card'}, h('summary', null, h('b', null, homes() ? 'Add a house' : 'Add a unit')),
      h('div', {class:'row'}, nm, h('button', {type:'button', class:'btn sm', onclick:() => { const v = nm.value.trim(); if (!v) return toast(homes() ? 'Type a name for the house.' : 'Type the unit\'s name.');
        const x = X(); if (!x.units.includes(v)) x.units.push(v); x.info[v] = x.info[v] || R.clean({name:v}); A.save(true); location.hash = '#/units/' + encodeURIComponent(v); }}, 'Add')),
      ...(homes() ? [] : [h('p', {class:'small muted'}, 'Or bring in unit sheets someone already wrote (a .json file of units): '), file]));
  }
  // merge units from a file: {units:[...]} or [...]; a unit already here keeps anything the file leaves blank
  function bring(data){ const list = Array.isArray(data) ? data : (data && data.units) || []; const x = X(); let n = 0;
    list.map(R.clean).filter(Boolean).forEach(u => { const old = x.info[u.name] || {}, m = Object.assign({}, old);
      Object.entries(u).forEach(([k, v]) => { if (Array.isArray(v) ? v.length : v) m[k] = v; });
      if (!x.units.includes(u.name)) x.units.push(u.name); x.info[u.name] = m; n++; });
    A.save(true); return n; }

  function listView(v){
    v.append(head('Today · ' + A.site().name, unitsT(), homes() ? 'Each customer\'s house on one page the crew can follow: the address, the day, how to get in, pets, products and extras.' : 'Each place you clean or rent, on one page anyone can follow: how to get in, what\'s different about it, what\'s planned, and what it needs.'));
    const body = h('div', {class:'grid'}); v.append(body);
    const redraw = () => { const x = peek(), out = [];
      out.push(x.units.length ? h('div', {class:'un-list'}, x.units.map(unitCard)) : h('div', {class:'card'}, h('p', null, homes() ? 'No houses yet.' : 'No units yet.'), h('p', {class:'small muted'}, isMgr() ? 'Add one below.' : 'Ask a manager to add them.')));
      if (isMgr()) out.push(addCard(redraw));
      if (!homes() || x.units.some(n => !isHome(infoOf(n)))) out.push(rulesCard());
      out.push(h('p', {class:'small'}, h('a', {href:'#/turnover'}, homes() ? 'Clean a house: the steps →' : 'Start a turnover →'), ' · ', h('a', {href:'#/upkeep'}, 'Cleaning guides →')));
      body.replaceChildren(...out); };
    redraw();
    if (A.param() === 'rules') setTimeout(() => { const d = document.getElementById('un-rules'); if (d){ d.open = true; d.scrollIntoView({block:'start'}); } }, 50);
  }

  // k08: a customer's house isn't "Taking guests"
  const statusOf = () => A.noCounter() ? {live:'Regular customer', getting:'Starting soon', paused:'Paused'} : R.STATUS, unitsT = () => A.noCounter() ? 'Houses you clean' : 'Your units';

  // ---------- 2. about one unit ----------
  const FACTS = [['entry', 'Getting in'], ['keys', 'Keys and door codes are kept'], ['supplies', 'Cleaning supplies and spare linens'], ['laundry', 'Laundry'],
    ['trash', 'Trash and recycling'], ['parking', 'Parking'], ['wifi', 'Wi-Fi details are'], ['about', 'About it']];
  const EVERY = ['', 'Every week', 'Every 2 weeks', 'Every 3 weeks', 'Every 4 weeks', 'Once a month', 'One time', 'When they call'];
  // [key, its name on the sheet, the box's hint]
  const HOME_F = [['address', 'Address', ''], ['entry', 'How you get in', 'e.g. side door, they are home, key on the board'], ['pets', 'Pets', 'e.g. one cat, keep the porch door shut'],
    ['products', 'Products to use or avoid', 'e.g. no bleach, use their wood soap'], ['parking', 'Parking', ''], ['trash', 'Trash and recycling', ''], ['about', 'Anything else about the job', '']];
  const line = (a, b) => h('tr', null, h('th', null, a), h('td', null, b));
  function homeView(body, u){
    const card = (t, ...kids) => h('div', {class:'card'}, h('h2', null, t), ...kids), p = priv(u.name), out = [];
    out.push(h('div', {class:'row noprint'}, h('a', {class:'btn quiet sm', href:'#/units'}, '← All houses'), h('a', {class:'btn sm', href:'#/turnover'}, '🧽 Clean this house: the steps'),
      isMgr() && A.viewOn('calendar') ? h('button', {type:'button', class:'btn quiet sm un-cal', onclick:() => toCal(u)}, '📅 Put on the calendar') : null,
      h('button', {type:'button', class:'btn quiet sm', onclick:() => window.print()}, '🖨️ Print this sheet')));
    const rows = [], put = (a, b) => b && rows.push(line(a, b));
    put('Address', u.address ? h('a', {href:'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(u.address), target:'_blank', rel:'noopener'}, u.address) : '');
    put('How often', u.every); put('Day and time', u.day); HOME_F.slice(1).forEach(([k, t]) => put(t, u[k]));
    out.push(card('The house', rows.length ? h('table', {class:'t un-facts'}, h('tbody', null, rows)) : h('p', {class:'small muted'}, 'Nothing filled in yet.' + (isMgr() ? ' Tap Change this sheet below.' : ' Ask a manager.'))));
    if (canPriv()) out.push(h('div', {class:'card un-priv noprint'}, h('h2', null, 'The customer'), h('p', {class:'small muted'}, '🔒 Managers and the owner only. The crew doesn\'t see this part.'),
      p.who || p.phone || p.price ? h('table', {class:'t un-facts'}, h('tbody', null, p.who ? line('Name', p.who) : null, p.phone ? line('Phone', h('a', {href:'tel:' + p.phone.replace(/[^\d+]/g, '')}, p.phone)) : null, p.price ? line('Price', p.price) : null)) : h('p', {class:'small muted'}, 'No name, phone or price yet.')));
    if (u.rooms.length) out.push(card('Rooms', h('ul', null, u.rooms.map(x => h('li', null, x)))));
    if (u.extras.length) out.push(card('Extras they asked for', h('ul', null, u.extras.map(x => h('li', null, x)))));
    if (u.quirks.length) out.push(card('Things to know', h('ul', null, u.quirks.map(x => h('li', null, x)))));
    if (u.checked) out.push(h('p', {class:'small muted'}, 'Sheet checked ' + fmt(u.checked)));
    if (isMgr()) out.push(homeEdit(u, p));
    body.replaceChildren(...out); }
  // four or more digits in "how you get in" is a code, not a place ("key 3 on the board" is fine)
  const CODEY = /\d[\d\s#*-]{2,}\d|\b\d{4,}\b/;
  function homeEdit(u, p){
    const f = {}, inp = (k, label, val, at) => { f[k] = h('input', Object.assign({type:'text', value:val || '', maxlength:'200'}, at || {})); return h('label', {class:'f'}, label, f[k]); };
    const area = (k, label, L, ph) => { f[k] = h('textarea', {rows:'3', maxlength:'3000', placeholder:ph || ''}); f[k].value = (L || []).join('\n'); return h('label', {class:'f'}, label, f[k]); };
    const every = h('select', null, EVERY.concat(u.every && !EVERY.includes(u.every) ? [u.every] : []).map(x => h('option', {value:x, selected:(u.every || '') === x}, x || 'Not set')));
    const st = h('select', null, Object.entries(statusOf()).map(([k, t]) => h('option', {value:k, selected:(u.status || 'live') === k}, t)));
    const save = () => { const val = k => f[k].value.trim(), lines = k => f[k].value.split('\n').map(x => x.trim()).filter(Boolean);
      if (R.SECRET.test(Object.values(f).map(e => e.value).join('\n')) || CODEY.test(val('entry'))){ f.entry.focus(); return toast('That looks like a door or alarm code. Write who has it or where it\'s kept, not the code itself.'); }
      X().info[u.name] = R.clean(Object.assign({}, u, Object.fromEntries(HOME_F.map(([k]) => [k, val(k)])), {status:st.value, every:every.value, day:val('day'), rooms:lines('rooms'), extras:lines('extras'), quirks:lines('quirks'), checked:today()}));
      if (canPriv()) setPriv(u.name, {who:val('who'), phone:val('phone'), price:val('price')});
      A.save(true); toast('Saved. The crew sees the new sheet.'); A.route(); };
    return h('details', {class:'card noprint un-edit', open:!u.checked || null}, h('summary', null, h('b', null, '✏️ Change this sheet')),
      ...(canPriv() ? [h('p', {class:'small muted'}, '🔒 Name, phone and price: managers and the owner only.'), inp('who', 'Customer\'s name', p.who, {maxlength:'80', autocomplete:'off'}), inp('phone', 'Phone', p.phone, {type:'tel', maxlength:'30', autocomplete:'off'}), inp('price', 'Price', p.price, {maxlength:'40', placeholder:'e.g. $140 a visit'}), h('p', {class:'small muted'}, 'The crew sees everything below.')] : []),
      inp('address', 'Address', u.address, {autocomplete:'off'}), h('label', {class:'f'}, 'How often', every), inp('day', 'Day and time', u.day, {maxlength:'60', placeholder:'e.g. Fridays at 9'}),
      ...HOME_F.slice(1).flatMap(([k, t, ph]) => [inp(k, t, u[k], {placeholder:ph}), k === 'entry' ? h('p', {class:'small muted'}, 'Never type a door or alarm code here. Write who has it or where it\'s kept.') : null]).filter(Boolean),
      area('rooms', 'Rooms, one per line', u.rooms, 'Kitchen\n2 bathrooms'), area('extras', 'Extras they asked for, one per line', u.extras, 'Inside of the oven, every other visit'), area('quirks', 'Things to know, one per line', u.quirks, 'The bathroom fan switch is outside the door'),
      h('label', {class:'f'}, 'Status', st), h('div', {class:'row'}, h('button', {type:'button', class:'btn', onclick:save}, 'Save the sheet')),
      h('p', {class:'small'}, h('button', {type:'button', class:'linkbtn small', onclick:() => { X().info[u.name] = R.clean(Object.assign({}, u, {kind:'rental'})); A.save(true); A.route(); }}, 'This one is a vacation rental: use the rental sheet')),
      h('p', {class:'small'}, h('button', {type:'button', class:'linkbtn small', onclick:() => { if (!confirm('Remove ' + u.name + '? Past cleanings stay in the records.')) return;
        const x = X(); x.units = x.units.filter(n => n !== u.name); delete x.info[u.name]; setPriv(u.name, null); A.save(true); location.hash = '#/units'; }}, 'Remove this house'))); }
  function aboutView(v, name){
    const u = Object.assign({name, feat:[], quirks:[], plans:[], rules:[], rooms:[], extras:[], links:[]}, infoOf(name));
    if (!peek().units.includes(name)){ v.append(head(unitsT(), name, ''), h('div', {class:'card'}, h('p', null, homes() ? 'There\'s no house by that name here.' : 'There\'s no unit by that name here.'), h('a', {href:'#/units'}, '← ' + unitsT()))); return; }
    v.append(head(unitsT(), name, statusOf()[u.status || 'live'] + (u.sleeps && !isHome(u) ? ' · sleeps ' + u.sleeps : '')));
    const body = h('div', {class:'grid un-sheet'}); v.append(body);
    if (isHome(u)) return homeView(body, u);
    const card = (t, ...kids) => h('div', {class:'card'}, h('h2', null, t), ...kids);
    const out = [];
    out.push(h('div', {class:'row noprint'}, h('a', {class:'btn quiet sm', href:'#/units'}, '← All units'), h('a', {class:'btn sm', href:'#/turnover'}, '🛏️ Start a turnover'),
      h('button', {type:'button', class:'btn quiet sm', onclick:() => window.print()}, '🖨️ Print this sheet')));
    // the basics
    const beds = (u.beds || []).length ? Object.entries(u.beds.reduce((c, b) => (c[b] = (c[b] || 0) + 1, c), {})).map(([b, n]) => (n > 1 ? n + ' ' : '') + R.BEDS[b] + (n > 1 ? 's' : '')).join(', ') : '';
    const rows = [['Sleeps', u.sleeps || ''], ['Beds', beds], ['Bedrooms', u.bedrooms || ''], ['Bathrooms', u.baths || ''], ['Check-in', timeTxt(u.checkin)], ['Check-out', timeTxt(u.checkout)]].filter(r => r[1]);
    FACTS.forEach(([k, t]) => { if (u[k]) rows.push([t, u[k]]); });
    out.push(card('The basics', rows.length ? h('table', {class:'t un-facts'}, h('tbody', null, rows.map(([a, b]) => h('tr', null, h('th', null, a), h('td', null, String(b)))))) :
      h('p', {class:'small muted'}, 'Nothing filled in yet.'),
      (u.feat || []).length ? h('div', {class:'row un-feats'}, u.feat.map(f => { const F = R.FEATURES.find(x => x.id === f); return F ? h('span', {class:'chip'}, F.ic + ' ' + F.t) : null; })) : null,
      (u.rooms || []).length ? h('p', {class:'small'}, h('b', null, 'Rooms: '), u.rooms.join(' · ')) : null));
    if ((u.rules || []).length) out.push(card('House rules guests agreed to', h('ul', null, u.rules.map(r => h('li', null, r))),
      h('p', {class:'small muted'}, 'If you see one broken (smoking, a pet, a party), photo it and tell the owner; don\'t confront the guest.')));
    out.push(card('Things to know', (u.quirks || []).length ? h('ul', null, u.quirks.map(q => h('li', null, q))) : h('p', {class:'small muted'}, 'Nothing written down yet. Sticky locks, fussy thermostats, where the breaker is: add them so the next person knows.')));
    const plans = u.plans || [];
    out.push(card('What we\'re doing with it', plans.length ? h('ul', {class:'un-plans'}, plans.map(p => h('li', null, h('span', {class:'chip' + (p.st === 'done' ? ' calm' : p.st === 'doing' ? '' : ' grey')}, R.PLAN[p.st] || 'Planned'), ' ', p.t, p.when ? h('span', {class:'small muted'}, ' · ' + p.when) : null))) :
      h('p', {class:'small muted'}, 'No plans written down.')));
    // its turnover
    const extra = R.steps([], u).filter(x => x.feat), always = R.EXTRA.filter(x => !x.feat);
    out.push(card('Its turnover', h('p', {class:'small'}, 'The standard ' + U.TURNOVER.length + ' steps, plus ' + always.length + ' every unit gets for the rules (bed bug check, mattress protector, hand towel, alarms, exit map, chemicals put away)' + (extra.length ? ', plus these for this unit:' : '.')),
      extra.length ? h('ul', null, extra.map(x => h('li', null, x.t, h('div', {class:'small muted'}, 'Why: ' + x.why)))) : null));
    // par
    const par = R.par(u), tb = h('tbody');
    Object.entries(R.PAR_GROUPS).forEach(([g, t]) => { const rs = par.filter(r => r.group === g); if (!rs.length) return;
      tb.append(h('tr', {class:'un-grp'}, h('th', {colspan:'3'}, t)), ...rs.map(r => h('tr', null, h('td', null, r.item), h('td', null, h('b', null, String(r.n))), h('td', {class:'small muted'}, r.why)))); });
    out.push(card('What it keeps on hand', h('p', {class:'small muted'}, 'Worked out from its beds, baths and how many it sleeps. Linens: 3 sets per bed. Change the beds above and this changes with them.'),
      h('div', {class:'tablewrap', tabindex:'0', role:'region', 'aria-label':'What it keeps on hand'}, h('table', {class:'t'}, h('thead', null, h('tr', null, ['Item', 'Keep', 'Why'].map(c => h('th', null, c)))), tb))));
    // deep clean
    const list = h('div', {class:'list'});
    R.deepFor(u).map(t => ({t, s:stat(u, t)})).sort((a, b) => ({due:0, soon:1, new:2, ok:3, off:4})[a.s.state] - ({due:0, soon:1, new:2, ok:3, off:4})[b.s.state]).forEach(({t, s}) => {
      const last = ((peek().deep[u.name] || {})[t.id] || {});
      list.append(h('div', {class:'item un-deep un-' + s.state}, h('div', null, h('b', null, t.t), ' ', t.level !== 'best' ? lvl(t.level) : null),
        h('span', {class:'small muted'}, U.everyLabel(t.every) + (t.season ? ' (' + U.seasonLabel(t.season) + ')' : '') + ' · ' +
          (s.state === 'due' ? 'due now' : s.state === 'soon' ? 'due ' + fmt(s.next) : s.state === 'ok' ? 'next ' + fmt(s.next) : s.state === 'off' ? 'not this season' : 'not logged yet') + (last.d ? ' · last ' + fmt(last.d) + ' by ' + last.by : '')),
        s.state === 'off' ? null : h('button', {type:'button', class:'btn quiet sm noprint', onclick:() => { markDone(u, t); A.route(); }}, 'Done today')));
    });
    out.push(card('Deep clean and seasons', h('p', {class:'small muted'}, 'The jobs a turnover doesn\'t reach. Tap Done today when you do one; the schedule moves on from there.'), list));
    if ((u.links || []).length) out.push(card('Listings', h('ul', null, u.links.map(l => h('li', null, h('a', {href:l.url, target:'_blank', rel:'noopener'}, l.t || l.url))))));
    out.push(h('p', {class:'small'}, h('a', {href:'#/units/rules'}, 'What the rules ask →'), ' · ', h('a', {href:'#/lesson/sickclean'}, 'Sick-guest cleanup →'), u.checked ? h('span', {class:'small muted'}, ' · Sheet checked ' + fmt(u.checked)) : null));
    if (isMgr()) out.push(editCard(u));
    body.replaceChildren(...out);
  }

  // ---------- 3. editing (manager and owner) ----------
  function editCard(u){
    const f = {}, inp = (k, label, attrs) => { f[k] = h('input', Object.assign({type:'text', value:u[k] == null ? '' : String(u[k]), maxlength:'200'}, attrs || {})); return h('label', {class:'f'}, label, f[k]); };
    const area = (k, label, val, ph) => { f[k] = h('textarea', {rows:'3', maxlength:'3000', placeholder:ph || ''}); f[k].value = val; return h('label', {class:'f'}, label, f[k]); };
    const st = h('select', {'aria-label':'Status'}, Object.entries(statusOf()).map(([k, t]) => h('option', {value:k, selected:(u.status || 'live') === k}, t)));
    const feats = new Set(u.feat || []), chips = h('div', {class:'row'}, R.FEATURES.map(F => { const b = h('button', {type:'button', class:'chip to-low' + (feats.has(F.id) ? ' on' : ''), 'aria-pressed':String(feats.has(F.id))}, F.ic + ' ' + F.t);
      b.addEventListener('click', () => { feats.has(F.id) ? feats.delete(F.id) : feats.add(F.id); b.classList.toggle('on', feats.has(F.id)); b.setAttribute('aria-pressed', String(feats.has(F.id))); }); return b; }));
    const planTxt = (u.plans || []).map(p => (p.st && p.st !== 'planned' ? R.PLAN[p.st] + ': ' : '') + p.t + (p.when ? ' | ' + p.when : '')).join('\n');
    const save = () => {
      const lines = k => f[k].value.split('\n').map(s => s.trim()).filter(Boolean);
      const words = Object.values(f).map(e => e.value).join('\n');
      if (R.SECRET.test(words)) return toast('That looks like a code or password. Write where it\'s kept, not the code itself.');
      const plans = lines('plans').map(s => { const m = s.match(/^(Idea|Planned|Doing now|Doing|Done)\s*:\s*(.*)$/i), rest = m ? m[2] : s, [t, when] = rest.split('|').map(z => z.trim());
        const stv = m ? (/^done/i.test(m[1]) ? 'done' : /^doing/i.test(m[1]) ? 'doing' : /^idea/i.test(m[1]) ? 'idea' : 'planned') : 'planned'; return {t, st:stv, when:when || ''}; });
      const next = R.clean(Object.assign({}, u, {status:st.value, sleeps:f.sleeps.value, beds:f.beds.value, bedrooms:f.bedrooms.value, baths:f.baths.value, checkin:f.checkin.value, checkout:f.checkout.value,
        region:f.region.value.trim().toUpperCase(), feat:[...feats], quirks:lines('quirks'), rules:lines('rules'), plans, rooms:lines('rooms'), checked:today()},
        Object.fromEntries(FACTS.map(([k]) => [k, f[k].value.trim()]))));
      X().info[u.name] = next; A.save(true); toast('Saved. Everyone sees the new sheet.'); A.route(); };
    const bedsTxt = (u.beds || []).join(', ');
    return h('details', {class:'card noprint un-edit'}, h('summary', null, h('b', null, '✏️ Change this sheet')),
      homes() ? h('p', {class:'small'}, h('button', {type:'button', class:'linkbtn small', onclick:() => { X().info[u.name] = R.clean(Object.assign({}, u, {kind:'home'})); A.save(true); A.route(); }}, 'Someone lives here: use the house sheet')) : null,
      h('label', {class:'f'}, 'Status', st),
      h('div', {class:'row'}, inp('sleeps', 'Sleeps', {type:'number', min:'0', max:'30'}), inp('bedrooms', 'Bedrooms', {type:'number', min:'0', max:'20'}), inp('baths', 'Bathrooms', {type:'number', min:'0', max:'10'})),
      (() => { const l = inp('beds', 'Beds (e.g. 2 queen, queen, daybed)'); f.beds.value = bedsTxt; return l; })(),
      h('div', {class:'row'}, inp('checkin', 'Check-in (e.g. 15:00)', {maxlength:'10'}), inp('checkout', 'Check-out (e.g. 11:00)', {maxlength:'10'}), inp('region', 'State (e.g. WI)', {maxlength:'4'})),
      h('p', {class:'small'}, h('b', null, 'What it has'), ' (each one adds its own turnover steps, supplies and deep-clean jobs)'), chips,
      ...FACTS.map(([k, t]) => inp(k, t)),
      area('rooms', 'Rooms, one per line', (u.rooms || []).join('\n'), 'Bedroom 1: two queens'),
      area('quirks', 'Things to know, one per line', (u.quirks || []).join('\n'), 'The bathroom fan switch is outside the door'),
      area('plans', 'What we\'re doing with it, one per line (start with Idea:, Doing:, or Done:; add | when)', planTxt, 'Doing: decor | January'),
      area('rules', 'House rules guests agreed to, one per line', (u.rules || []).join('\n'), 'No smoking'),
      h('p', {class:'small muted'}, 'Never type a door code or password here: write where it\'s kept. Anyone with this sheet can read it.'),
      h('div', {class:'row'}, h('button', {type:'button', class:'btn', onclick:save}, 'Save the sheet'),
        h('button', {type:'button', class:'btn quiet sm', onclick:() => { const blob = new Blob([JSON.stringify({units:peek().units.map(n => infoOf(n))}, null, 2)], {type:'application/json'});
          const a = h('a', {href:URL.createObjectURL(blob), download:'unit-sheets.json'}); document.body.append(a); a.click(); a.remove(); }}, 'Download all unit sheets')),
      h('p', {class:'small'}, h('button', {type:'button', class:'linkbtn small', onclick:() => { if (!confirm('Remove ' + u.name + '? Past turnovers stay in the records.')) return;
        const x = X(); x.units = x.units.filter(n => n !== u.name); delete x.info[u.name]; A.save(true); location.hash = '#/units'; }}, 'Remove this unit')));
  }

  function view(v){ const p = A.param(); if (p && p !== 'rules') aboutView(v, decodeURIComponent(p)); else listView(v); }

  A.register({id:'units', name:'Your units', what:'Each rental apartment, room or client home on one page: how to get in, what\'s different, what\'s planned, its own turnover steps, the linens and supplies it keeps, its deep-clean schedule, and what the law and the booking sites ask.', tiers:['staff','lead','manager','owner'],
    views:{units:{t:'Your units', ic:'🏠', render:view, area:'home', group:'Run the shift'}}});
  const svc = A.D && A.D.BUSINESS_TYPES && A.D.BUSINESS_TYPES.services; if (svc && svc.modules && !svc.modules.includes('units')) svc.modules.push('units');

  // turnover.js asks for a unit's own steps, supply chips and sheet
  A.unitInfo = name => peek().info[name] || null;

  // Things that need you: deep-clean jobs the law asks for that are due
  if (window.SSAreas) SSAreas.needs.push(() => { if (!isMgr() || !A.viewOn || !A.viewOn('units')) return [];
    return peek().units.map(n => infoOf(n)).filter(u => u.status !== 'paused').flatMap(u => dueFor(u).filter(o => o.t.level === 'law' && o.s.state === 'due' && o.s.late > 0)
      .map(o => ({t:u.name + ': ' + o.t.t, href:'#/units/' + encodeURIComponent(u.name), area:'home'}))).slice(0, 5); });

  const help = () => A.addScreenTips && A.addScreenTips({units:homes() ? 'Open a house for its one-page sheet: the address, the day, how to get in, pets, products and extras. The customer\'s name, phone and price show to managers and the owner only.' : 'Open a unit for its one-page sheet: getting in, things to know, plans, what it keeps on hand, and its deep-clean schedule. "What the rules ask" shows the law, Airbnb/Vrbo and best practice, and where each is covered.'});
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', help); else help();
  window.SSUnits = {bring};
})();
