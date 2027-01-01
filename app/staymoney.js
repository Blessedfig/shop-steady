// Rental money (#/stays) and Each business side by side (#/lines). Christian, Dec 6 2026: "for the money from the rental
// air bnb coming in can we feed the info the expenses of each other service together". Turnover supplies are already
// logged as expenses tagged to a unit (turnover.js, receiptread.js).
//
// What it does:
//   1. Money in comes from the platforms' own exports, never a password: Airbnb's Transaction history CSV (completed or
//      upcoming payouts, or the Gross earnings tab) and Vrbo's Payment history download. Each line is read by its column
//      heading (pure code below, tests/staymoney-test.js), kept as one typed record, and matched to a unit by the listing
//      name, which the owner maps once. Importing the same file again changes nothing; an upcoming payout that has since
//      paid out is updated, not doubled. Direct bookings (cash, a friend) and anything else are typed in.
//   2. Money out is the Expenses list as it already is: an expense with a unit is that unit's; one without a unit on the
//      rentals location is shared by the units (by nights booked, or evenly); and a share of a building cost logged on
//      another location (utilities 40%, say) can be moved over. Nothing is guessed: every split is a rule the owner set.
//   3. Profit per unit, nights booked, occupancy, what a booked night earns, cleaning fees guests paid against what
//      cleaning cost, and the stay taxes (who sent them in). Then every location side by side (#/lines).
// No AI anywhere: storage and reuse are deterministic (Christian's data rule, Dec 5).
// Data: private area 'stays'[site] = {inc:[record], map:{listing:unit}, units:[], split:'nights'|'even',
//   alloc:[{id, cat, from, pct}], sales:{site:{'YYYY-MM':amount}}, rates:{state, county, city}, imports:[{id, at, file, src, added, updated, skipped}]}
// record = {id, src:'airbnb'|'vrbo'|'direct'|'other', key, kind:'stay'|'adjust'|'taxpass', code, listing, unit, guest,
//   checkIn, checkOut, nights, gross, cleaning, fees, tax, taxBy:'platform'|'me', payout, paidOn, upcoming, note, from}
(function(){
  const r2 = n => Math.round((+n || 0) * 100) / 100;

  // ---------- pure: reading the platforms' files ----------
  function parseCsv(text){
    const rows = []; let row = [], cell = '', q = false; text = String(text || '').replace(/^\ufeff/, '');
    for (let i = 0; i < text.length; i++){ const ch = text[i];
      if (q){ if (ch === '"'){ if (text[i + 1] === '"'){ cell += '"'; i++; } else q = false; } else cell += ch; continue; }
      if (ch === '"') q = true; else if (ch === ','){ row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r'){ if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch; }
    if (cell || row.length){ row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(x => String(x).trim()));
  }
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  // "$1,234.50", "(12.00)", "-12" -> number; blank -> 0
  function num(s){ s = String(s == null ? '' : s).trim(); if (!s) return 0; const neg = /^\(.*\)$/.test(s) || /^-/.test(s.replace(/[$\s]/g, ''));
    const v = parseFloat(s.replace(/[^0-9.]/g, '')); return isNaN(v) ? 0 : (neg ? -v : v); }
  // 12/05/2026, 12/5/26, 2026-12-05, "Dec 5, 2026" -> 2026-12-05
  function day(s){ s = String(s || '').trim(); if (!s) return '';
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); if (m) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
    const d = new Date(s); return isNaN(d) ? '' : d.toISOString().slice(0, 10); }
  const plusDays = (d, n) => { if (!d) return ''; const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + (+n || 0)); return x.toISOString().slice(0, 10); };
  const nightsBetween = (a, b) => a && b ? Math.max(0, Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5)) : 0;

  // which platform made this file, from its headings
  function detect(head){ const h = head.map(norm);
    if (h.includes('confirmation code') && (h.includes('gross earnings') || h.includes('paid out') || h.includes('amount'))) return 'airbnb';
    if (h.includes('reservation id') && (h.includes('payable to you') || h.includes('your revenue') || h.includes('payout') || h.includes('commission'))) return 'vrbo';
    return null; }
  const col = (head, names) => { const h = head.map(norm); for (const n of names){ const i = h.indexOf(n); if (i >= 0) return i; } return -1; };
  const getter = (head, row) => names => { const i = col(head, names); return i < 0 ? '' : row[i]; };

  // Airbnb Transaction history: one Payout line per bank transfer, then a line per Reservation, Adjustment, Resolution...
  // The Payout line is the bank deposit itself (it repeats the reservations under it), so it's counted, not stored.
  function fromAirbnb(rows){ const head = rows[0], out = [], skipped = []; let payouts = 0;
    rows.slice(1).forEach((row, i) => { const g = getter(head, row), type = norm(g(['type']));
      if (type === 'payout'){ payouts++; return; }
      const code = String(g(['confirmation code']) || '').trim(), amount = num(g(['amount'])), paid = num(g(['paid out']));
      const fee = num(g(['service fee', 'host fee'])) + num(g(['fast pay fee'])), gross0 = g(['gross earnings']);
      const start = day(g(['start date'])), n = parseInt(g(['nights']), 10) || 0, end = day(g(['end date'])) || plusDays(start, n);
      const rec = {src:'airbnb', code, listing:String(g(['listing']) || '').trim(), guest:String(g(['guest']) || '').trim(),
        checkIn:start, checkOut:end, nights:n, paidOn:day(g(['date'])), note:String(g(['details']) || '').trim().slice(0, 120)};
      if (type === 'reservation' || (!type && code && n)){
        Object.assign(rec, {kind:'stay', gross:r2(String(gross0).trim() ? num(gross0) : amount + fee), cleaning:r2(num(g(['cleaning fee']))), fees:r2(Math.abs(fee)),
          tax:r2(num(g(['occupancy taxes']))), taxBy:'platform', payout:r2(amount || paid)});
      } else if (/pass through tot|occupancy tax/.test(type)){
        Object.assign(rec, {kind:'taxpass', gross:0, cleaning:0, fees:0, tax:r2(amount), taxBy:'me', payout:r2(amount)});
      } else if (type){
        Object.assign(rec, {kind:'adjust', gross:r2(amount), cleaning:0, fees:0, tax:0, taxBy:'platform', payout:r2(amount), note:(row[col(head, ['type'])] + (rec.note ? ': ' + rec.note : '')).slice(0, 120)});
      } else { skipped.push(i + 2); return; }
      rec.key = ['airbnb', rec.kind, code, rec.kind === 'stay' ? '' : rec.paidOn + ':' + rec.payout].join('|');
      out.push(rec); });
    return {recs:out, skipped, payouts}; }

  // Vrbo Payment history: a line per payment (a stay can have a deposit and a final payment), each with its own fees.
  function fromVrbo(rows){ const head = rows[0], out = [], skipped = [];
    rows.slice(1).forEach((row, i) => { const g = getter(head, row), code = String(g(['reservation id']) || '').trim();
      if (!code){ skipped.push(i + 2); return; }
      const start = day(g(['check in'])), end = day(g(['check out'])), n = parseInt(g(['number of nights']), 10) || nightsBetween(start, end);
      const rev = String(g(['your revenue'])).trim() ? num(g(['your revenue'])) : num(g(['taxable revenue'])) + num(g(['non taxable revenue']));
      const fees = num(g(['commission'])) + num(g(['vat on commission'])) + num(g(['payment processing fee']));
      const we = num(g(['stay tax we remit'])), you = num(g(['stay tax you remit']));
      const pay = String(g(['payable to you'])).trim() ? num(g(['payable to you'])) : num(g(['payout']));
      const ref = String(g(['refid']) || g(['payout id']) || '').trim(), paidOn = day(g(['disbursement date'])) || day(g(['payment date']));
      const rec = {src:'vrbo', kind:'stay', code, listing:String(g(['property id']) || '').trim(), guest:String(g(['guest name']) || '').trim(),
        checkIn:start, checkOut:end || plusDays(start, n), nights:n, gross:r2(rev), cleaning:0, fees:r2(Math.abs(fees)),
        tax:r2(we + you), taxBy:you && !we ? 'me' : 'platform', taxMe:r2(you), payout:r2(pay), paidOn, note:String(g(['payment type']) || '').trim().slice(0, 60)};
      rec.key = ['vrbo', code, ref || (paidOn + ':' + rec.payout)].join('|');
      out.push(rec); });
    return {recs:out, skipped, payouts:0}; }

  function readFile(text){ const rows = parseCsv(text); if (rows.length < 2) return {err:'That file has no lines to read.'};
    const src = detect(rows[0]); if (!src) return {err:'This doesn\'t look like Airbnb\'s Transaction history or Vrbo\'s Payment history. Download it again from the steps on this screen (CSV, not PDF).'};
    return Object.assign({src}, src === 'airbnb' ? fromAirbnb(rows) : fromVrbo(rows)); }

  // put records into the list: same key = same line (updated if its money changed), else added
  function mergeIn(list, recs, map, mk){ let added = 0, updated = 0, same = 0;
    recs.forEach(r => { const unit = r.unit || (map || {})[r.listing] || '';
      const old = list.find(x => x.key === r.key);
      if (!old){ list.push(Object.assign({id:mk()}, r, {unit})); added++; return; }
      const keep = {id:old.id, unit:old.unit || unit, note:old.note || r.note}, next = Object.assign({}, old, r, keep);
      if (JSON.stringify(next) === JSON.stringify(old)) same++; else { Object.assign(old, next); updated++; } });
    return {added, updated, same}; }

  // a typed record should add up: what the guest paid for the stay, less fees, plus any tax handed to you = payout
  function check(r){ if (r.kind !== 'stay' || !r.payout) return '';
    const want = r2(r.gross - r.fees + (r.taxBy === 'me' ? (r.taxMe != null ? r.taxMe : r.tax) : 0));
    return Math.abs(want - r.payout) > 1 ? 'Paid out ' + r.payout.toFixed(2) + ', but stay less fees is ' + want.toFixed(2) : ''; }

  // ---------- pure: the money per unit and per location ----------
  const inP = (d, p) => !!d && d >= p.from && d <= p.to;
  const unitsOf = x => String(x.unit || '').split(',').map(s => s.trim()).filter(Boolean);
  const daysIn = p => nightsBetween(p.from, plusDays(p.to, 1));
  // A stay counts in the period it checks in (that is also how stay taxes are reported); a one-off line by its date.
  const incIn = (inc, p) => inc.filter(r => r.kind === 'stay' ? inP(r.checkIn, p) : inP(r.paidOn || r.checkIn, p));
  function summary(o){ // o: {inc, exp, site, units, split, alloc, p}
    const p = o.p, inc = incIn(o.inc || [], p), units = (o.units || []).slice();
    inc.forEach(r => { if (r.unit && !units.includes(r.unit)) units.push(r.unit); });
    const row = u => ({unit:u, stays:0, nights:0, gross:0, fees:0, adj:0, cleaningIn:0, cleaningOut:0, tax:0, taxMe:0, direct:0, shared:0, building:0});
    const by = {}; units.forEach(u => by[u] = row(u)); const none = row('');
    const codes = {};
    inc.forEach(r => { const R = by[r.unit] || none;
      if (r.kind === 'stay'){ const k = r.src + '|' + r.code; if (!codes[k]){ codes[k] = 1; R.stays++; R.nights += +r.nights || 0; } else if (r.src === 'vrbo'){ /* a second payment on the same stay */ }
        R.gross += r.gross; R.fees += r.fees; R.cleaningIn += r.cleaning || 0; }
      else if (r.kind === 'adjust') R.adj += r.gross;
      R.tax += r.tax || 0; if (r.taxBy === 'me') R.taxMe += (r.taxMe != null ? r.taxMe : r.tax) || 0; });
    const nightsAll = units.reduce((t, u) => t + by[u].nights, 0);
    const shareOf = u => !units.length ? 0 : o.split === 'even' || !nightsAll ? 1 / units.length : by[u].nights / nightsAll;
    const ex = (o.exp || []).filter(x => inP(x.date, p));
    let sharedPool = 0, buildingPool = 0, cleanPool = 0;
    ex.filter(x => x.site === o.site).forEach(x => { const us = unitsOf(x).filter(u => by[u]), a = +x.amt || 0, clean = x.cat === 'Cleaning and janitorial';
      if (us.length) us.forEach(u => { by[u].direct += a / us.length; if (clean) by[u].cleaningOut += a / us.length; });
      else { sharedPool += a; if (clean) cleanPool += a; } });
    (o.alloc || []).forEach(rule => ex.filter(x => x.site === rule.from && x.cat === rule.cat).forEach(x => { buildingPool += (+x.amt || 0) * (+rule.pct || 0) / 100; }));
    units.forEach(u => { const s = shareOf(u); by[u].shared = sharedPool * s; by[u].building = buildingPool * s; by[u].cleaningOut += cleanPool * s; });
    const out = units.map(u => by[u]).concat(none.gross || none.adj || none.tax ? [none] : []);
    const days = daysIn(p);
    out.forEach(R => { R.net = R.gross - R.fees + R.adj; R.costs = R.direct + R.shared + R.building; R.profit = R.net - R.costs;
      R.occ = days && R.unit ? Math.min(1, R.nights / days) : 0; R.perNight = R.nights ? R.net / R.nights : 0;
      ['gross','fees','adj','cleaningIn','cleaningOut','tax','taxMe','direct','shared','building','net','costs','profit','perNight'].forEach(k => R[k] = r2(R[k])); });
    const tot = out.reduce((t, R) => { ['stays','nights','gross','fees','adj','net','direct','shared','building','costs','profit','tax','taxMe','cleaningIn','cleaningOut'].forEach(k => t[k] = r2((t[k] || 0) + R[k])); return t; }, {unit:'All units'});
    tot.occ = days && units.length ? Math.min(1, tot.nights / (days * units.length)) : 0; tot.perNight = tot.nights ? r2(tot.net / tot.nights) : 0;
    tot.unshared = r2(sharedPool + buildingPool - units.reduce((t, u) => t + by[u].shared + by[u].building, 0)); // left over only when there are no units yet
    return {rows:out, tot, days, sharedPool:r2(sharedPool), buildingPool:r2(buildingPool)}; }

  // every location side by side: money in (rental income, or sales) less money out, with building shares moved over
  function lines(o){ // o: {sites:[{id,name,rental}], stays:{site:{inc,alloc}}, exp, sales:{site:{ym:amt}}, shopify:{site:amt}, p}
    const p = o.p, ex = (o.exp || []).filter(x => inP(x.date, p)), months = monthsIn(p);
    const rows = o.sites.map(s => { const st = (o.stays || {})[s.id] || {}, inc = incIn(st.inc || [], p);
      const rent = inc.filter(r => r.kind !== 'taxpass').reduce((t, r) => t + r.gross - r.fees, 0);
      const typed = months.reduce((t, ym) => t + (+(((o.sales || {})[s.id] || {})[ym]) || 0), 0), shop = (o.shopify || {})[s.id];
      const sales = shop != null ? shop : typed;
      return {id:s.id, name:s.name, rental:!!s.rental, rent:r2(rent), sales:r2(sales), salesFrom:shop != null ? 'Shopify' : typed ? 'typed' : '', out:r2(ex.filter(x => x.site === s.id).reduce((t, x) => t + (+x.amt || 0), 0)), moved:0}; });
    o.sites.forEach(s => (((o.stays || {})[s.id] || {}).alloc || []).forEach(rule => { const amt = ex.filter(x => x.site === rule.from && x.cat === rule.cat).reduce((t, x) => t + (+x.amt || 0), 0) * (+rule.pct || 0) / 100;
      const to = rows.find(r => r.id === s.id), from = rows.find(r => r.id === rule.from); if (!to || !from || to === from) return; to.moved += amt; from.moved -= amt; }));
    rows.forEach(r => { r.moved = r2(r.moved); r.in = r2(r.rent + r.sales); r.costs = r2(r.out + r.moved); r.profit = r2(r.in - r.costs); r.margin = r.in ? r.profit / r.in : null; });
    const tot = rows.reduce((t, r) => { ['in','out','costs','profit'].forEach(k => t[k] = r2((t[k] || 0) + r[k])); return t; }, {name:'All together'});
    return {rows, tot}; }
  function monthsIn(p){ const out = []; let y = +p.from.slice(0, 4), m = +p.from.slice(5, 7); const end = p.to.slice(0, 7);
    for (let i = 0; i < 240; i++){ const ym = y + '-' + String(m).padStart(2, '0'); if (ym > end) break; out.push(ym); m++; if (m > 12){ m = 1; y++; } } return out; }
  function period(k, today){ const y = +today.slice(0, 4), m = +today.slice(5, 7), last = (yy, mm) => new Date(Date.UTC(yy, mm, 0)).toISOString().slice(0, 10);
    const mo = (yy, mm) => ({from:yy + '-' + String(mm).padStart(2, '0') + '-01', to:last(yy, mm)});
    if (k === 'last') return m === 1 ? mo(y - 1, 12) : mo(y, m - 1);
    if (k === 'year') return {from:y + '-01-01', to:y + '-12-31'};
    if (k === 'lastyear') return {from:(y - 1) + '-01-01', to:(y - 1) + '-12-31'};
    if (/^\d{4}-\d{2}$/.test(k)) return mo(+k.slice(0, 4), +k.slice(5, 7));
    return mo(y, m); }

  window.SSStayMoney = {parseCsv, num, day, detect, fromAirbnb, fromVrbo, readFile, mergeIn, check, summary, lines, period, monthsIn, unitsOf};

  // ---------- the screens ----------
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, money, download, toCsv, isoDay} = A;
  const S = () => A.state();
  const isOwner = () => S().tier === 'owner';
  const X = site => { const s = S(); site = site || s.site; s.stays = s.stays || {}; const x = s.stays[site] = s.stays[site] || {};
    x.inc = x.inc || []; x.map = x.map || {}; x.units = x.units || []; x.alloc = x.alloc || []; x.imports = x.imports || []; x.sales = x.sales || {}; x.rates = x.rates || (!A.taxState || A.taxState().wi ? {state:5, county:0.5, city:''} : {state:'', county:'', city:''}); x.split = x.split || 'nights'; return x; };
  const turnUnits = () => (((S().upkeep || {})[S().site]) || {}).units || [];
  const units = () => { const x = X(), all = x.units.slice(); turnUnits().forEach(u => { if (!all.includes(u)) all.push(u); }); return all; };
  const pct = n => Math.round((n || 0) * 100) + '%';
  const whole = n => (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toLocaleString();
  const SRC = {airbnb:'Airbnb', vrbo:'Vrbo', direct:'Direct (cash, check, friend)', other:'Other'};
  const PKEY = 'shop-steady-stays-period';
  const pk = () => { try { return sessionStorage.getItem(PKEY) || 'this'; } catch(e){ return 'this'; } };
  const setPk = k => { try { sessionStorage.setItem(PKEY, k); } catch(e){} A.route(); };
  const P = () => period(pk(), isoDay(new Date()));
  const sitesAll = () => A.D.SITES.map(s => { const o = A.setupOf(s.id); return {id:s.id, name:o.name, rental:o.type === 'services'}; });
  const LABEL = {this:'This month', last:'Last month', year:'This year', lastyear:'Last year'};
  function periodPicker(){ const k = pk(), sel = h('select', {'aria-label':'Which dates', onchange:e => setPk(e.target.value)},
      Object.entries(LABEL).map(([v, t]) => h('option', {value:v, selected:k === v}, t)), /^\d{4}-\d{2}$/.test(k) ? h('option', {value:k, selected:true}, new Date(k + '-15T12:00:00').toLocaleDateString(undefined, {month:'long', year:'numeric'})) : null);
    const mi = h('input', {type:'month', 'aria-label':'Pick a month', value:/^\d{4}-\d{2}$/.test(k) ? k : '', onchange:e => e.target.value && setPk(e.target.value)});
    return h('div', {class:'row'}, sel, mi); }

  // ----- #/stays -----
  function view(v){
    const x = X(), p = P(), us = units();
    v.append(head('Money · ' + A.site().name, 'Rental money', 'What each unit brought in from Airbnb, Vrbo and direct bookings, next to what it cost: cleaning, supplies, its share of the building. Profit per unit, in plain numbers.'));
    const sum = summary({inc:x.inc, exp:S().exp || [], site:S().site, units:us, split:x.split, alloc:x.alloc, p});
    v.append(h('div', {class:'card'}, periodPicker(), h('p', {class:'small muted'}, A.fmtDate(p.from) + ' to ' + A.fmtDate(p.to) + '. A stay counts in the month it checks in.')));
    const t = sum.tot;
    v.append(h('div', {class:'grid g3'},
      h('div', {class:'card stat ' + (t.profit >= 0 ? 'good' : 'warnc')}, h('b', null, whole(t.profit)), h('span', null, 'profit, all units')),
      h('div', {class:'card stat'}, h('b', null, whole(t.net)), h('span', null, 'kept from stays (after platform fees)')),
      h('div', {class:'card stat'}, h('b', null, t.nights ? pct(t.occ) : '—'), h('span', null, t.nights + ' nights booked of ' + sum.days * Math.max(1, us.length)))));
    if (!x.inc.length) v.append(firstCard());
    v.append(unitTable(sum, us));
    v.append(importCard());
    v.append(typeCard(us));
    v.append(taxCard(sum, x));
    const lst = listCard(p); if (lst) v.append(lst);
    if (isOwner()) v.append(rulesCard(us));
    v.append(h('p', {class:'small'}, h('a', {href:'#/lines'}, 'Every business side by side →'), ' · ', h('a', {href:'#/expenses'}, 'Log an expense for a unit →'), ' · ', h('a', {href:'#/turnover'}, 'Turnover checklist →')));
  }

  function firstCard(){ return h('div', {class:'card'}, h('h2', null, 'Start here: three steps, once'),
    h('ol', null, h('li', null, 'Bring in what Airbnb and Vrbo paid you (download below). Every stay lands here by itself.'),
      h('li', null, 'Say which unit each listing is. Asked once per listing, then remembered.'),
      h('li', null, 'Tag expenses to a unit when you log them (Expenses has a "Which unit" box now). Anything without a unit is shared.')),
    h('p', {class:'small muted'}, 'After that, each month is one download and one upload.')); }

  function unitTable(sum, us){
    const rows = sum.rows, tb = h('tbody'), M = n => n ? money(n) : '—';
    const tr = (R, b) => h('tr', b ? {class:'tot'} : null, h('td', null, h('b', null, R.unit || 'No unit yet')),
      h('td', null, String(R.stays || 0) + ' · ' + (R.nights || 0) + ' n'), h('td', null, R.unit && R.nights ? pct(R.occ) : (b && R.nights ? pct(R.occ) : '—')),
      h('td', null, M(R.gross + (R.adj || 0))), h('td', null, M(-R.fees)), h('td', null, M(-R.costs)),
      h('td', null, h('b', {class:R.profit < 0 ? 'neg' : ''}, money(R.profit))), h('td', null, R.perNight ? money(R.perNight) : '—'));
    rows.forEach(R => tb.append(tr(R)));
    if (rows.length > 1) tb.append(tr(sum.tot, true));
    const card = h('div', {class:'card'}, h('h2', null, 'Each unit'),
      !us.length ? h('p', {class:'msg small'}, 'No units yet. Add them under "Your rules" below (or start a turnover, which asks for the unit).') : null,
      h('div', {class:'tablewrap', tabindex:'0', role:'region', 'aria-label':'Money per unit'}, h('table', {class:'t'},
        h('thead', null, h('tr', null, ['Unit', 'Stays · nights', 'Booked', 'Guests paid', 'Platform fees', 'Costs', 'Profit', 'Kept per night'].map(c => h('th', null, c)))), tb)));
    // where each unit's costs came from, and cleaning fees against cleaning cost
    rows.filter(R => R.unit).forEach(R => card.append(h('details', null, h('summary', null, R.unit + ': where the costs came from'),
      h('ul', {class:'small'}, h('li', null, 'Tagged to ' + R.unit + ': ' + money(R.direct)), h('li', null, 'Its share of the rentals\' shared costs: ' + money(R.shared)),
        h('li', null, 'Its share of building costs from other locations: ' + money(R.building)),
        h('li', null, 'Cleaning fees guests paid: ' + money(R.cleaningIn) + ' · cleaning cost: ' + money(R.cleaningOut) + (R.cleaningIn || R.cleaningOut ? (R.cleaningIn >= R.cleaningOut ? ' (the fee covers it)' : ' (the fee doesn\'t cover it: raise the fee or look at the cost)') : ''))))));
    card.append(h('p', {class:'small muted'}, 'Shared costs are split ' + (X().split === 'even' ? 'evenly between units' : 'by nights booked (a busier unit carries more of them)') + '. Cleaning means expenses in "Cleaning and janitorial": log the cleaner\'s pay there, with the unit.'));
    if (sum.rows.some(R => !R.unit)) card.append(h('p', {class:'msg small'}, 'Some money has no unit yet. Pick the unit for each listing in "Your rules" below.'));
    return card; }

  // ----- bring in the platforms' files -----
  function importCard(){
    const fi = h('input', {type:'file', accept:'.csv,text/csv', 'aria-label':'Airbnb or Vrbo file', multiple:true});
    const out = h('div');
    fi.addEventListener('change', async () => { out.textContent = ''; const x = X();
      for (const f of fi.files){ const text = await f.text(), got = readFile(text);
        if (got.err){ out.append(h('p', {class:'msg err small'}, f.name + ': ' + got.err)); continue; }
        const res = mergeIn(x.inc, got.recs, x.map, A.uid);
        x.imports.unshift({id:A.uid(), at:new Date().toISOString(), file:f.name.slice(0, 80), src:got.src, added:res.added, updated:res.updated, skipped:got.skipped.length}); x.imports = x.imports.slice(0, 40);
        out.append(h('p', {class:'msg small'}, f.name + ' (' + SRC[got.src] + '): ' + res.added + ' new, ' + res.updated + ' updated, ' + res.same + ' already here' + (got.payouts ? ', ' + got.payouts + ' bank payout line' + (got.payouts > 1 ? 's' : '') + ' (the stays under them are what count)' : '') + (got.skipped.length ? ', ' + got.skipped.length + ' line(s) not understood' : '') + '.')); }
      A.save(); setTimeout(() => A.route(), 1600); });
    const last = X().imports[0];
    return h('div', {class:'card', id:'stays-import'}, h('h2', null, 'Bring in what the platforms paid'),
      h('p', null, 'Download the file from each site, then drop it here. Same file twice is fine: nothing doubles.'),
      h('label', {class:'f'}, 'Airbnb or Vrbo file (.csv)', fi), out,
      h('details', null, h('summary', null, 'Airbnb: where the file is'), h('ol', {class:'small'},
        h('li', null, 'On airbnb.com, signed in as host: Menu > Earnings (or your profile > Transaction history).'),
        h('li', null, 'Pick "Completed payouts" (also "Upcoming payouts" if you like). Set the dates and the listings.'),
        h('li', null, 'Press Export / Download CSV. Upload it here.')), h('p', {class:'small muted'}, 'Airbnb help: ', h('a', {href:'https://www.airbnb.com/help/article/418', target:'_blank', rel:'noopener'}, 'Transaction history'), '. Last checked Dec 6 2026.')),
      h('details', null, h('summary', null, 'Vrbo: where the file is'), h('ol', {class:'small'},
        h('li', null, 'On vrbo.com, Owner Dashboard. With more than one unit, pick the listing.'),
        h('li', null, 'Payments > Payment history. Set the check-in and check-out dates.'),
        h('li', null, 'Press the download button (not the printer). Upload it here.')), h('p', {class:'small muted'}, 'Vrbo help: ', h('a', {href:'https://help.vrbo.com/articles/How-do-I-export-my-payment-details', target:'_blank', rel:'noopener'}, 'Export your payment details'), '. Last checked Dec 6 2026.')),
      h('p', {class:'small muted'}, 'The app never signs in to Airbnb or Vrbo and never stores those passwords. ' + (last ? 'Last brought in: ' + last.file + ', ' + A.fmtDate(last.at.slice(0, 10)) + '.' : 'Nothing brought in yet.'))); }

  // ----- type one in (direct booking, a payout email, a correction) -----
  function typeCard(us){
    const f = h('form', {class:'grid'},
      h('label', {class:'f'}, 'Where it came from', h('select', {name:'src'}, Object.entries(SRC).map(([k, t]) => h('option', {value:k, selected:k === 'direct'}, t)))),
      h('label', {class:'f'}, 'Unit', h('select', {name:'unit'}, h('option', {value:''}, 'Pick one'), us.map(u => h('option', null, u)))),
      h('label', {class:'f'}, 'Guest (optional)', h('input', {type:'text', name:'guest', maxlength:'60'})),
      h('label', {class:'f'}, 'Check-in', h('input', {type:'date', name:'checkIn', required:true, value:isoDay(new Date())})),
      h('label', {class:'f'}, 'Nights', h('input', {type:'number', name:'nights', min:'1', max:'365', value:'1', required:true})),
      h('label', {class:'f'}, 'Guest paid for the stay, before tax ($)', h('input', {type:'number', name:'gross', step:'0.01', min:'0', required:true})),
      h('label', {class:'f'}, 'Of that, cleaning fee ($)', h('input', {type:'number', name:'cleaning', step:'0.01', min:'0'})),
      h('label', {class:'f'}, 'Platform or card fees ($)', h('input', {type:'number', name:'fees', step:'0.01', min:'0'})),
      h('label', {class:'f'}, 'Stay tax collected ($)', h('input', {type:'number', name:'tax', step:'0.01', min:'0'})),
      h('label', {class:'f'}, 'Who sends that tax in', h('select', {name:'taxBy'}, h('option', {value:'me'}, 'I do'), h('option', {value:'platform'}, 'The platform does'))),
      h('label', {class:'f'}, 'Paid on', h('input', {type:'date', name:'paidOn'})),
      h('label', {class:'f'}, 'Note', h('input', {type:'text', name:'note', maxlength:'120'})),
      h('button', {class:'btn', type:'submit'}, 'Add this stay'));
    const taxLine = h('p', {class:'small muted'});
    const calc = () => { const x = X(), rate = (+x.rates.state || 0) + (+x.rates.county || 0) + (+x.rates.city || 0), g = +f.gross.value || 0;
      taxLine.textContent = f.src.value === 'direct' && g ? 'At ' + rate + '% (your rates under "Taxes") the stay tax on ' + money(g) + ' is ' + money(g * rate / 100) + '.' : ''; };
    f.addEventListener('input', calc);
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f), x = X(), n = +d.get('nights') || 1, ci = d.get('checkIn');
      const r = {id:A.uid(), src:d.get('src'), kind:'stay', code:'typed-' + Date.now().toString(36), listing:'', unit:d.get('unit'), guest:String(d.get('guest') || '').trim(),
        checkIn:ci, checkOut:plusDays(ci, n), nights:n, gross:r2(d.get('gross')), cleaning:r2(d.get('cleaning')), fees:r2(d.get('fees')), tax:r2(d.get('tax')), taxBy:d.get('taxBy'),
        paidOn:d.get('paidOn') || ci, note:String(d.get('note') || '').trim(), from:'typed'};
      r.payout = r2(r.gross - r.fees + (r.taxBy === 'me' ? r.tax : 0)); r.key = 'typed|' + r.id;
      if (!r.unit && us.length) return toast('Pick the unit.');
      x.inc.push(r); A.save(); toast('Stay added to ' + (r.unit || 'the rentals')); A.route(); });
    return h('details', {class:'card'}, h('summary', null, h('b', null, 'Type a stay in: direct booking, cash, a correction')), f, taxLine); }

  // ----- stay taxes -----
  function taxCard(sum, x){ const t = sum.tot, rate = (+x.rates.state || 0) + (+x.rates.county || 0) + (+x.rates.city || 0);
    const inp = (k, lbl) => h('label', {class:'f'}, lbl, h('input', {type:'number', step:'0.01', min:'0', max:'20', value:x.rates[k] === '' ? '' : String(x.rates[k]), placeholder:k === 'city' ? 'Ask the city clerk' : '',
      onchange:e => { X().rates[k] = e.target.value === '' ? '' : +e.target.value; A.save(); A.route(); }}));
    return h('details', {class:'card'}, h('summary', null, h('b', null, 'Stay taxes: ' + money(t.tax) + ' collected this period' + (t.taxMe ? ', ' + money(t.taxMe) + ' is yours to send in' : ''))),
      A.taxState && !A.taxState().wi ? h('p', null, 'Airbnb and Vrbo collect some stay taxes in many places, but not all. Ask your state\'s tax department and your city or county which taxes apply, the rates, and which ones you send in yourself. The notes below are Wisconsin\'s.') : h('p', null, 'Airbnb and Vrbo collect the Wisconsin taxes on stays booked through them and send them in for you. You only collect and file tax yourself on stays booked directly (cash, check, a friend), or where a platform\'s file says "Stay tax you remit".'),
      h('ul', {class:'small'},
        h('li', null, 'Wisconsin sales tax 5%, plus Langlade County\'s 0.5%, on stays under a month, cleaning fee included. ', h('a', {href:'https://www.revenue.wi.gov/DOR%20Publications/pb219.pdf', target:'_blank', rel:'noopener'}, 'Wisconsin DOR'), ' · ', h('a', {href:'https://www.airbnb.com/help/article/2337', target:'_blank', rel:'noopener'}, 'What Airbnb collects in Wisconsin')),
        h('li', null, 'Antigo has a city room tax (the city runs a Hotel/Motel Room Tax Commission). The platform that collects the sales tax also owes the room tax. Ask the City Clerk for the rate and whether you must register; type it below. ', h('a', {href:'https://www.antigo-city.org/city-council/', target:'_blank', rel:'noopener'}, 'City of Antigo')),
        h('li', null, 'Renting rooms to tourists in Wisconsin also needs a tourist rooming house license. ', h('a', {href:'https://datcp.wi.gov/Pages/Programs_Services/TouristRoomingHouses.aspx', target:'_blank', rel:'noopener'}, 'DATCP: Tourist rooming houses')),
        h('li', null, 'Income tax: short stays with hotel-like services often go on Schedule C, not E. Ask your accountant which fits; the download below has what they need. ', h('a', {href:'https://www.irs.gov/publications/p527', target:'_blank', rel:'noopener'}, 'IRS Publication 527'))),
      h('div', {class:'grid g3'}, inp('state', 'State %'), inp('county', 'County %'), inp('city', 'City room tax %')),
      h('p', {class:'small muted'}, 'Used for direct bookings only: ' + rate + '% in all. Rates last checked Dec 6 2026; the city rate is yours to confirm.')); }

  // ----- the lines themselves -----
  function listCard(p){ const x = X(), list = incIn(x.inc, p).sort((a, b) => (b.checkIn || b.paidOn || '').localeCompare(a.checkIn || a.paidOn || '')); if (!x.inc.length) return null;
    const card = h('details', {class:'card'}, h('summary', null, h('b', null, list.length + ' line' + (list.length === 1 ? '' : 's') + ' in these dates')));
    const us = units();
    card.append(h('div', {class:'list'}, list.slice(0, 200).map(r => { const c = check(r);
      const sel = h('select', {'aria-label':'Unit for this line', onchange:e => { r.unit = e.target.value; A.save(); A.route(); }}, h('option', {value:''}, 'No unit'), us.map(u => h('option', {selected:r.unit === u}, u)));
      return h('div', {class:'item'}, h('b', null, (r.kind === 'stay' ? (r.nights + ' night' + (r.nights === 1 ? '' : 's') + ' from ' + A.fmtDate(r.checkIn)) : r.kind === 'taxpass' ? 'Tax handed to you' : 'Adjustment') + ' · ' + money(r.gross - r.fees)),
        h('span', {class:'small muted'}, SRC[r.src] + (r.code && !/^typed/.test(r.code) ? ' ' + r.code : '') + (r.guest ? ' · ' + r.guest : '') + (r.listing ? ' · ' + r.listing : '') + ' · guest paid ' + money(r.gross) + ', fees ' + money(r.fees) + (r.tax ? ', tax ' + money(r.tax) + (r.taxBy === 'me' ? ' (you send it)' : ' (platform sent it)') : '') + (r.paidOn ? ' · paid ' + A.fmtDate(r.paidOn) : '') + (r.note ? ' · ' + r.note : '')),
        c ? h('div', {class:'small'}, h('span', {class:'chip warnc'}, 'Check'), ' ' + c) : null,
        h('div', {class:'row'}, sel, r.from === 'typed' ? h('button', {class:'btn quiet sm', type:'button', onclick:() => { const i = X().inc.indexOf(r); if (i >= 0){ X().inc.splice(i, 1); A.save(); A.route(); } }}, 'Remove') : null)); })));
    card.append(h('button', {class:'btn quiet sm', type:'button', onclick:() => download('rental-income-' + p.from + '-to-' + p.to + '.csv', 'text/csv', toCsv([['Check-in','Check-out','Nights','Unit','Where','Code','Guest','Kind','Guest paid','Cleaning fee','Platform fees','Kept','Stay tax','Tax sent in by','Paid out','Paid on','Note'],
      ...list.map(r => [r.checkIn, r.checkOut, r.nights, r.unit, SRC[r.src], r.code, r.guest, r.kind, r.gross.toFixed(2), (r.cleaning || 0).toFixed(2), r.fees.toFixed(2), (r.gross - r.fees).toFixed(2), (r.tax || 0).toFixed(2), r.taxBy === 'me' ? 'me' : 'platform', (r.payout || 0).toFixed(2), r.paidOn, r.note || ''])]))}, 'Download for your accountant (.csv)'));
    return card; }

  // ----- the owner's rules: units, which listing is which unit, how shared costs split, building shares -----
  function rulesCard(us){ const x = X(), card = h('details', {class:'card', open:!us.length || Object.keys(listings()).some(l => !x.map[l])}, h('summary', null, h('b', null, 'Your rules: units, listings, shared costs')));
    const nm = h('input', {type:'text', maxlength:'40', placeholder:'e.g. Apartment A', 'aria-label':'Unit name'});
    card.append(h('h3', null, 'Units'), h('p', {class:'small'}, us.length ? us.join(' · ') : 'None yet.'),
      h('div', {class:'row'}, nm, h('button', {type:'button', class:'btn quiet sm', onclick:() => { const v = nm.value.trim(); if (!v) return toast('Type the unit\'s name.');
        if (!X().units.includes(v)) X().units.push(v); A.save(); A.route(); }}, 'Add unit')));
    const ls = listings();
    if (Object.keys(ls).length){ card.append(h('h3', null, 'Which unit is each listing?'), h('p', {class:'small muted'}, 'As the platform names it. Pick once; every line from that listing, old and new, follows.'));
      Object.entries(ls).forEach(([l, n]) => card.append(h('label', {class:'f'}, l + ' (' + n + ' line' + (n === 1 ? '' : 's') + ')',
        h('select', {onchange:e => { const u = e.target.value, y = X(); y.map[l] = u; y.inc.forEach(r => { if (r.listing === l) r.unit = u; }); A.save(); A.route(); }},
          h('option', {value:''}, 'Pick the unit'), us.map(u => h('option', {selected:x.map[l] === u}, u)))))); }
    card.append(h('h3', null, 'Costs with no unit on them'), h('div', {class:'row'}, ['nights', 'even'].map(k => h('label', null, h('input', {type:'radio', name:'split', checked:x.split === k, onchange:() => { X().split = k; A.save(); A.route(); }}), ' ', k === 'nights' ? 'Split by nights booked' : 'Split evenly'))));
    const others = sitesAll().filter(s => s.id !== S().site);
    if (others.length){ card.append(h('h3', null, 'Building costs paid on another location'), h('p', {class:'small muted'}, 'One utility bill for the whole building? Give the rentals their share, e.g. Utilities 40%. It moves off the other location\'s numbers onto these.'));
      x.alloc.forEach(rule => card.append(h('div', {class:'item'}, h('span', null, rule.cat + ' from ' + ((others.find(s => s.id === rule.from) || {}).name || rule.from) + ': ' + rule.pct + '%'),
        h('button', {type:'button', class:'btn quiet sm', onclick:() => { const y = X(); y.alloc = y.alloc.filter(z => z.id !== rule.id); A.save(); A.route(); }}, 'Remove'))));
      const cat = h('select', {'aria-label':'Category'}, ['Utilities', 'Insurance', 'Property taxes', 'Mortgage interest', 'Rent or mortgage', 'Phone and internet', 'Building repairs and upkeep', 'Repairs'].filter(c => A.D.EXP_CATS.includes(c)).map(c => h('option', null, c)));
      const from = h('select', {'aria-label':'From location'}, others.map(s => h('option', {value:s.id}, s.name)));
      const pc = h('input', {type:'number', min:'1', max:'100', value:'30', 'aria-label':'Percent', style:'width:5em'});
      card.append(h('div', {class:'row'}, cat, from, pc, h('span', null, '%'), h('button', {type:'button', class:'btn quiet sm', onclick:() => { const v = Math.max(1, Math.min(100, +pc.value || 0));
        X().alloc.push({id:A.uid(), cat:cat.value, from:from.value, pct:v}); A.save(); A.route(); }}, 'Add share'))); }
    return card; }
  const listings = () => { const out = {}; X().inc.forEach(r => { if (r.listing) out[r.listing] = (out[r.listing] || 0) + 1; }); return out; };

  // ----- #/lines: every location side by side -----
  let shop = {at:'', v:{}};
  async function loadShop(p){ const k = p.from + p.to; if (shop.at === k || A.demo || !A.sb) return; shop = {at:k, v:{}};
    const store = sitesAll().find(s => !s.rental); if (!store) return;
    // fixp18 (security): at most 1,000 rows come back a read, so page through them in order. One page missing = no totals.
    let sum = 0, n = 0;
    try { for (let page = 0; ; page++){ if (page >= 200) throw new Error('too many');
        const r = await A.sb.from('shopify_order_lines').select('net').gte('day', p.from).lte('day', p.to).eq('cancelled', false).order('line_id').range(page * 1000, page * 1000 + 999);
        if (r.error || !r.data) throw r.error || new Error('no rows');
        r.data.forEach(x => { sum += +x.net || 0; n++; });
        if (r.data.length < 1000) break; } }
    catch(e){ shop.failed = true; A.route(); return; }
    if (n){ shop.v[store.id] = sum; A.route(); } }
  function linesView(v){
    const p = P(); loadShop(p);
    v.append(head('Money · all locations', 'Every business side by side', 'Money in, money out and profit for the store, the rentals and anything else you run, with building costs split the way you set.'));
    v.append(h('div', {class:'card'}, periodPicker(), h('p', {class:'small muted'}, A.fmtDate(p.from) + ' to ' + A.fmtDate(p.to) + '. Money in, less money out, as it was paid: not the tax-year books.')));
    const sites = sitesAll(), st = S().stays || {}, typedSales = {};
    sites.forEach(s => { typedSales[s.id] = ((st[s.id] || {}).sales || {})[s.id] || {}; });
    if (shop.failed && shop.at === p.from + p.to)
      return v.append(h('div', {class:'card', role:'status'}, h('h2', null, 'Could not read all of Shopify\'s sales'),
        h('p', null, 'Part of the sales for these dates did not arrive, so no totals are shown: they would be too low. Check the internet and try again.'),
        h('div', {class:'row'}, h('button', {class:'btn ghost', type:'button', onclick:() => { shop = {at:'', v:{}}; A.route(); }}, 'Try again'))));
    const L = lines({sites, stays:st, exp:S().exp || [], sales:typedSales, shopify:shop.at === p.from + p.to ? shop.v : {}, p});
    const tb = h('tbody');
    L.rows.forEach(r => tb.append(h('tr', null, h('td', null, h('b', null, r.name), h('div', {class:'small muted'}, r.rental ? 'rental income after platform fees' : r.salesFrom ? 'sales (' + r.salesFrom + ')' : 'no sales yet: type them below')),
      h('td', null, money(r.in)), h('td', null, money(-r.out)), h('td', null, r.moved ? money(-r.moved) : '—'), h('td', null, h('b', {class:r.profit < 0 ? 'neg' : ''}, money(r.profit))), h('td', null, r.margin == null ? '—' : pct(r.margin)))));
    tb.append(h('tr', {class:'tot'}, h('td', null, h('b', null, 'All together')), h('td', null, money(L.tot.in)), h('td', null, money(-L.tot.out)), h('td', null, '—'), h('td', null, h('b', null, money(L.tot.profit))), h('td', null, L.tot.in ? pct(L.tot.profit / L.tot.in) : '—')));
    v.append(h('div', {class:'card'}, h('div', {class:'tablewrap', tabindex:'0', role:'region', 'aria-label':'Each business'}, h('table', {class:'t'},
      h('thead', null, h('tr', null, ['Business', 'Money in', 'Money out', 'Building share', 'Profit', 'Kept of each $1'].map(c => h('th', null, c)))), tb))),
      h('p', {class:'small muted'}, 'Building share moves part of a bill paid on one location onto another (set on Rental money > Your rules). The rentals\' own numbers per unit are on ', h('a', {href:'#/stays'}, 'Rental money'), '.'));
    // typed monthly sales, for a location with no Shopify numbers here
    const need = L.rows.filter(r => !r.rental && r.salesFrom !== 'Shopify');
    if (need.length && isOwner()){ const ym = p.to.slice(0, 7), card = h('details', {class:'card'}, h('summary', null, h('b', null, 'Type sales for a month (until Shopify is connected)')));
      need.forEach(r => card.append(h('label', {class:'f'}, r.name + ', ' + ym, h('input', {type:'number', step:'0.01', min:'0', value:String((typedSales[r.id] || {})[ym] || ''), onchange:e => {
        const x = X(r.id); x.sales[r.id] = x.sales[r.id] || {}; x.sales[r.id][ym] = +e.target.value || 0; A.save(); A.route(); }}))));
      card.append(h('p', {class:'small muted'}, 'From Shopify admin > Analytics > Reports > Total sales, the "Net sales" for that month.')); v.append(card); }
  }

  A.register({id:'staymoney', name:'Rental money', what:'Airbnb and Vrbo income from their own downloads, matched to each unit, next to that unit\'s expenses (cleaning, supplies, its share of the building): profit per unit, nights booked, stay taxes. Plus every location side by side.', tiers:['manager','owner'],
    views:{stays:{t:'Rental money', ic:'🛏️', render:view, area:'money', group:'How it\'s going'}, lines:{t:'Every business side by side', ic:'⚖️', render:linesView, area:'money', group:'How it\'s going'}}});
  const svc = A.D && A.D.BUSINESS_TYPES && A.D.BUSINESS_TYPES.services; if (svc && svc.modules && !svc.modules.includes('staymoney')) svc.modules.push('staymoney');
  A.stayUnits = units;

  // Things that need you: listings nobody matched to a unit yet
  if (window.SSAreas) SSAreas.needs.push(() => { if (!A.viewOn || !A.viewOn('stays')) return [];
    const x = ((S().stays || {})[S().site]) || {}, map = x.map || {}, n = new Set((x.inc || []).filter(r => r.listing && !map[r.listing] && !r.unit).map(r => r.listing)).size;
    return n ? [{t:n + ' rental listing' + (n > 1 ? 's' : '') + ' not matched to a unit', href:'#/stays', area:'money'}] : []; });

  const help = () => A.addScreenTips && A.addScreenTips({stays:'Upload the Airbnb or Vrbo download once a month. Each stay lands on its unit; expenses tagged to a unit come off it; untagged ones are shared. Profit per unit is at the top.',
    lines:'Each location\'s money in and out for the dates you pick. Building costs can be shared between locations on Rental money > Your rules.'});
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', help); else help();
})();
