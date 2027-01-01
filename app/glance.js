// Everything at a glance (#/glance): one owner screen for everything the app now watches by itself.
// It gathers the things an owner would otherwise check by hand: vendor replies, declined cards, cancel deadlines, which
// box is whose, "did we order X?", room bookings, bills coming due.
//
// It builds nothing new to watch. It reads what the other screens already know and puts it in one calm order:
//   Needs you now  : money or books at risk (a vendor cancels on a date, a card was declined, a bill is past due,
//                    a claim window is closing), and new room bookings you haven't seen yet
//   Today          : boxes that came in for a customer (with the text to send), guests arriving or leaving, bills due
//   This week      : bills due, guests coming, boxes on the way, backorders
//   Did we order…? : one search across the order log, special orders and what's on the way
//   Runs by itself : what the app reads on its own, when it last did, and what still needs a setup step
// Every line opens the screen that owns it. Nothing here pays, orders, texts or changes Shopify by itself.
//
// Sources: "Are my orders all in?" (SSAllIn.check), Bills and accounts (cashflow[site].accounts / billNotes),
// the order log (SSKeep.logRows), customers' special orders, and stays (stays[site].inc: rental money, PR 92;
// new Airbnb bookings are added there from the booking email by readBooking below, through Email watch).
// Anything else a screen puts on Today's "When you have a minute" list (SSAreas.needs) shows under Today.
(function(){
  'use strict';
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, isoDay, addDays} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const today = () => isoDay(new Date());
  const days = (a, b) => Math.round((new Date(b+'T12:00:00') - new Date(a+'T12:00:00')) / 864e5);
  const whole = n => '$' + (+n || 0).toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2});
  const first = n => String(n || '').trim().split(/\s+/)[0] || 'them';
  const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const MON = {jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11};

  // ---------- reading an Airbnb booking email (pure; tests/glance-test.js) ----------
  // "Reservation confirmed - Jami Schmidt arrives Nov 18": listing link rooms/<id>, Check-in / Checkout dates,
  // GUESTS, CONFIRMATION CODE, YOU EARN. The year isn't in the email: it's the next time that date comes after the
  // email was sent. "Reservation canceled" with a code marks that stay cancelled. Vrbo: added when the first one comes.
  function readBooking(text, meta){
    meta = meta || {};
    const t = String(text || '').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&#x27;|’/g, '\'').replace(/\s+/g, ' ');
    const subj = String(meta.subject || ''), from = String(meta.from || '');
    if (!/airbnb/i.test(from + ' ' + t.slice(0, 600))) return [];
    const code = (/CONFIRMATION CODE\s+([A-Z0-9]{8,12})\b/i.exec(t) || /reservations\/details\/([A-Z0-9]{8,12})\b/.exec(t) || [])[1];
    if (!code) return [];
    const sent = meta.at ? String(meta.at).slice(0, 10) : today();
    if (/cancel/i.test(subj) && !/confirmed/i.test(subj)) return [{src:'airbnb', kind:'stay', code, cancelled:sent}];
    if (!/reservation confirmed|new booking confirmed/i.test(subj + ' ' + t.slice(0, 2000))) return [];
    const yearOf = (mon, d) => { const s = new Date(sent+'T12:00:00'); let x = new Date(s.getFullYear(), MON[mon.slice(0,3).toLowerCase()], +d, 12);
      if (days(sent, isoDay(x)) < -60) x = new Date(s.getFullYear() + 1, x.getMonth(), +d, 12); return isoDay(x); };
    const dm = /Check-?in\s+Check-?out\s+(?:[A-Z][a-z]{2},?\s+)?([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2})\s+(?:[A-Z][a-z]{2},?\s+)?([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2})/i.exec(t);
    const checkIn = dm && MON[dm[1].slice(0,3).toLowerCase()] != null ? yearOf(dm[1], dm[2]) : '';
    let checkOut = dm && MON[dm[3].slice(0,3).toLowerCase()] != null ? yearOf(dm[3], dm[4]) : '';
    if (checkIn && checkOut && checkOut < checkIn) checkOut = isoDay(new Date(+checkOut.slice(0,4) + 1, +checkOut.slice(5,7) - 1, +checkOut.slice(8), 12));
    const times = /Check-?in\s+Check-?out\s+.*?(\d{1,2}:\d\d\s*[AP]M)\s+(\d{1,2}:\d\d\s*[AP]M)/i.exec(t.slice(0, 4000));
    const guest = ((/Reservation confirmed\s*[-–]\s*(.+?)\s+arrives/i.exec(subj) || [])[1] || (/BOOKING CONFIRMED!?\s+(.+?)\s+ARRIVES/i.exec(t) || [])[1] || '').replace(/\b([A-Z])([A-Z]+)\b/g, (m, a, b) => a + b.toLowerCase()).trim();
    const listingId = (/airbnb\.com\/rooms\/(\d+)/i.exec(t) || [])[1] || '';
    const listing = ((/rooms\/\d+[^ ]*\s+([^[]{3,90}?)\s+(?:Entire home|Private room|Shared room|Hotel room|Entire)/i.exec(t) || [])[1] || '').replace(/^https?:\S+\s*/, '').trim();
    const guests = (/GUESTS\s+(\d+\s+(?:adults?|guests?)(?:,\s*\d+\s+\w+)*)/i.exec(t) || [])[1] || '';
    const earn = /YOU EARN\s+\$\s?([\d,]+\.\d\d)/i.exec(t), nights = checkIn && checkOut ? Math.max(0, days(checkIn, checkOut)) : 0;
    return [{src:'airbnb', kind:'stay', code, key:'airbnb|stay|'+code+'|', guest, listing, listingId, checkIn, checkOut, nights,
      inAt:times ? times[1] : '', outAt:times ? times[2] : '', guests, payout:earn ? +earn[1].replace(/,/g, '') : null, upcoming:true, from:'email', booked:sent}];
  }

  // stays live where rental money keeps them (staymoney.js): stays[site].inc, one record per stay, keyed like its CSV import
  const STAYS = () => { const s = S(); s.stays = s.stays || {}; const x = s.stays[s.site] = s.stays[s.site] || {}; x.inc = x.inc || []; x.map = x.map || {}; return x; };
  function addBookings(list){
    let n = 0; const st = STAYS();
    list.forEach(b => {
      const old = st.inc.find(r => r.code === b.code && (r.kind || 'stay') === 'stay');
      if (b.cancelled){ if (old && !old.cancelled){ old.cancelled = b.cancelled; n++; } return; }
      if (old) return; // the CSV import or an earlier email already has it; the CSV's money wins
      const unit = st.map[b.listing] || st.map[b.listingId] || unitFromName(b.listing);
      st.inc.push(Object.assign({id:A.uid(), unit, gross:0, cleaning:0, fees:0, tax:0, taxBy:'platform', paidOn:'', seen:false}, b)); n++;
    });
    if (n) A.save();
    return n;
  }
  // "Unit A: Over the Shop" -> the unit whose name is in the listing name
  function unitFromName(listing){
    const units = (((S().upkeep || {})[S().site] || {}).units || []).map(u => typeof u === 'string' ? u : u && u.name).filter(Boolean);
    const l = norm(listing); return units.find(u => l.includes(norm(u).replace(/^the /, ''))) || '';
  }

  // "UNIT A: OVER THE SHOP, SLEEPS 2" -> "Unit A" when no unit is set up to match it
  const listingName = l => String(l || '').split(/[:,–-]/)[0].trim().toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());

  // ---------- gathering ----------
  // item: {t, sub, href, due, kind:'problem'|'new'|'do'|'info', from, acts:[el]}
  function gather(){
    const out = [], t0 = today();
    const add = x => out.push(x);
    // orders: vendor emails, matched to what came in
    const X = window.SSAllIn;
    if (X && X.orderRisks && A.viewOn('allin')){ let k = null; try { k = X.orderRisks(); } catch(e){ console.error(e); }
      if (k){ k.paid.forEach(x => add({kind:'problem', due:t0, from:'Customer orders', href:'#/allin', t:'Paid, never ordered: '+x.o.item, sub:'For '+x.c.n+' · $'+(+x.o.paid).toFixed(2)+' taken'}));
        k.cancelled.forEach(x => add({kind:'problem', due:t0, from:'Customer orders', href:'#/allin', t:x.n.ven+' cancelled '+x.c.n+'\'s order: '+x.o.item, sub:'Reorder it or tell them today'})); } }
    if (X && A.viewOn('allin')){ let r = null; try { r = X.check(); } catch(e){ console.error(e); }
      if (r){
        r.payments.forEach(x => add({kind:'problem', due:x.n.cancelOn || '', from:'Orders', href:'#/allin',
          t:x.n.ven+' order '+x.n.order+(x.n.cancelOn ? ': pay by '+A.fmtDate(x.n.cancelOn)+' or it cancels' : ': payment problem'),
          sub:(x.n.lines || []).length ? x.n.lines.map(l => (l.t || l.code)+' ×'+l.qty).join(' · ') : x.n.why,
          acts:x.n.phone ? [h('a',{class:'btn sm',href:'tel:'+x.n.phone.replace(/[^\d]/g,'')},'Call '+x.n.phone)] : []}));
        r.cancelled.forEach(x => { const n = (x.n.lines || []).reduce((s, l) => s + (l.qty || 0), 0);
          add({kind:'problem', from:'Orders', href:'#/allin', t:x.n.ven+' cancelled '+(n ? n+' book'+(n > 1 ? 's' : '') : 'an order')+(x.g.order ? ' (order '+x.g.order+')' : ''),
            sub:'Reorder what you still want, or let the customer know.'}); });
        r.tocheck.forEach(x => add({kind:'problem', due:x.by, from:'Orders', href:'#/allin',
          t:'Box from '+x.g.ven+(x.checked ? ' came in short' : ' delivered, not checked in'), sub:'Claim window closes '+A.fmtDate(x.by)+'.'}));
        // which box is whose: a special order that came in means a customer to tell
        r.after.forEach(x => {
          x.specials.forEach(sp => { const c = sp.c, what = sp.line.t || sp.o.item || 'Your book';
            const msg = (A.storeWay ? A.storeWay.greet(c.n) : 'Hi '+first(c.n))+', it\'s '+A.site().name+'. '+what+' is in! We\'re holding it at the counter for you.';
            const sms = c.phone && c.updates !== false ? 'sms:'+String(c.phone).replace(/[^\d+]/g,'')+'?&body='+encodeURIComponent(msg) : null;
            add({kind:'do', due:t0, from:'Which box is whose', href:'#/allin', t:what+' is in for '+c.n, sub:'Came in the '+x.g.ven+' box, '+A.fmtDate(x.delivered)+'.',
              acts:[sms ? h('a',{class:'btn sm',href:sms},'Text '+first(c.n)) : h('a',{class:'btn ghost sm',href:'#/allin'},'Tell '+first(c.n))]}); });
          if (x.stock.length) add({kind:'do', due:t0, from:'Orders', href:'#/allin', t:'Box from '+x.g.ven+': '+x.stock.length+' title'+(x.stock.length > 1 ? 's' : '')+' to add to Shopify\'s counts'});
        });
        if (r.ontheway.length) add({kind:'info', due:addDays(t0, 3), from:'Orders', href:'#/allin', t:r.ontheway.length+' box'+(r.ontheway.length > 1 ? 'es' : '')+' on the way'});
        const back = r.back.reduce((s, b) => s + (b.qty || 0), 0);
        if (back) add({kind:'info', due:addDays(t0, 6), from:'Orders', href:'#/allin', t:back+' book'+(back > 1 ? 's' : '')+' backordered', sub:'Ordered, not shipped yet. Oldest: '+(r.back[0].age || 0)+' days.'});
      }
    }
    // bills
    const c = (S().cashflow || {})[S().site];
    if (c && A.viewOn('bills')){
      (c.accounts || []).filter(a => a.due).forEach(a => { const d = days(t0, a.due), amt = a.min ? whole(a.min) : '';
        if (a.status === 'paused' || (d < 0 && (+a.min || 0) > 0)) add({kind:'problem', due:a.due, from:'Bills', href:'#/bills', t:a.name+': past due'+(amt ? ', '+amt : ''), sub:a.status === 'paused' ? 'Ordering is paused until it\'s paid.' : ''});
        else if (d >= 0 && d <= 7) add({kind:a.autopay === 'on' ? 'info' : 'do', due:a.due, from:'Bills', href:'#/bills', t:a.name+(d === 0 ? ' due today' : ' due '+A.fmtDate(a.due))+(amt ? ', '+amt : ''),
          sub:a.autopay === 'on' ? 'AutoPay is on. Just make sure the money is there.' : ''}); });
      (c.billNotes || []).filter(x => !x.done).forEach(x => add({kind:'problem', from:'Bills', href:'#/bills', t:x.t || 'A payment was declined', sub:x.note || ''}));
    }
    // fixp5 (p13): repeat bills guessed from Expenses (bills.js), said as a guess
    // fixp6 (p13): a tap opens Add expense filled in (payee, category, last amount); Bills stays one tap away
    const onBills = A.VIEWS.bills && A.viewOn('bills');
    if (A.usualBills) A.usualBills().forEach(u => add({kind:'info', due:u.due < t0 ? t0 : u.due, from:'Bills (a guess)', href:'#/expenses',
      tap:() => { try { sessionStorage.setItem('ss-exp-prefill', JSON.stringify({date:t0, amt:u.last, payee:u.payee, cat:u.cat, covers:u.due.slice(0, 7), from:'usual'})); } catch(e){} },
      t:'Usually due: '+u.name+' around '+A.fmtDate(u.due).replace(/, \d{4}$/, '')+' (last '+whole(u.last)+')', sub:'A guess from Expenses. Paid it? Tap to log it.',
      acts:onBills ? [h('a',{class:'btn ghost sm',href:'#/bills'},'Add it on Bills')] : []}));
    // room bookings
    const st = (S().stays || {})[S().site];
    if (st && isMgr()) (st.inc || []).filter(r => (r.kind || 'stay') === 'stay' && !r.cancelled && r.checkIn && r.checkOut >= t0).forEach(r => {
      const where = r.unit || listingName(r.listing) || 'a unit', who = r.guest ? first(r.guest) : 'A guest';
      const todo = A.VIEWS.turnover ? [h('a',{class:'btn ghost sm',href:'#/turnover'},'Turnover list')] : [];
      if (r.seen === false) add({kind:'new', due:r.checkIn, from:'Bookings', href:A.VIEWS.stays ? '#/stays' : '#/glance', rec:r,
        t:'New booking: '+who+' in '+where+', '+A.fmtDate(r.checkIn)+' to '+A.fmtDate(r.checkOut),
        sub:[r.nights ? r.nights+' night'+(r.nights > 1 ? 's' : '') : '', r.guests, r.payout != null ? 'you earn '+whole(r.payout) : ''].filter(Boolean).join(' · ')});
      else if (r.checkIn === t0) add({kind:'do', due:t0, from:'Bookings', href:A.VIEWS.units ? '#/units' : '#/glance', t:who+' arrives at '+where+' today'+(r.inAt ? ', check-in '+r.inAt : ''),
        sub:'Clean and stocked before check-in; send the door code and directions.', acts:todo});
      else if (r.checkIn > t0 && days(t0, r.checkIn) <= 7) add({kind:'info', due:r.checkIn, from:'Bookings', href:A.VIEWS.units ? '#/units' : '#/glance', t:who+' arrives at '+where+' '+A.fmtDate(r.checkIn), sub:r.nights ? r.nights+' night'+(r.nights > 1 ? 's' : '') : ''});
      if (r.checkOut === t0) add({kind:'do', due:t0, from:'Bookings', href:A.VIEWS.turnover ? '#/turnover' : '#/glance', t:'Turnover today: '+where+(r.outAt ? ' after '+r.outAt+' check-out' : ''), acts:todo});
    });
    // Wave 1 (zv259): questions from I need the owner said "All clear" here; each one waiting counts (knowhow.js)
    if (A.askedOpen) A.askedOpen().forEach(a => add({kind:/^TODAY: /.test(a.q) ? 'problem' : 'do', due:/^TODAY: /.test(a.q) ? '' : t0, from:'Asked of you', href:'#/asked',
      t:'“'+String(a.q).replace(/^TODAY: /, '').slice(0, 90)+'”', sub:(a.by || 'Someone').replace(' (sample)', '')+' asked '+A.fmtTime(a.at)+'. Reply or mark it done.'}));
    // the owner's duties and to-dos: missed, today and this week (duties.js)
    if (window.SSDuties) try { SSDuties.forGlance().forEach(add); } catch(e){ console.error(e); }
    // everything else on Today's "When you have a minute" list
    if (window.SSAreas && SSAreas.needsList) SSAreas.needsList().filter(x => !/^#\/(allin|bills|stays)\b/.test(x.href || ''))
      .forEach(x => add({kind:'do', due:'', from:((SSAreas.AREAS || []).find(a => a.id === x.area) || {}).t || '', href:x.href, t:x.t}));
    return out;
  }
  // which of the three lists a line belongs in (null: later than a week, left off)
  function bucket(x){
    const t0 = today();
    if (x.kind === 'new') return 'now';
    if (x.kind === 'problem') return !x.due || x.due <= addDays(t0, 7) ? 'now' : null;
    if (x.due && x.due < t0) return 'now';
    if (!x.due || x.due === t0) return 'today';
    return x.due <= addDays(t0, 7) ? 'week' : null;
  }
  function sorted(list){ return list.sort((a, b) => (a.due || '9') .localeCompare(b.due || '9')); }

  // ---------- "Did we order …?" ----------
  function didWeOrder(q){
    const w = norm(q).split(' ').filter(x => x.length > 1); if (!w.length) return [];
    const hit = s => { const n = ' '+norm(s)+' '; return w.every(x => n.includes(' '+x) ); };
    const out = [], ST = {waiting:'ordered, not shipped yet', coming:'on the way', delivered:'delivered, not checked in', uncounted:'here, not in Shopify\'s count yet', done:'came in', cancelled:'cancelled'};
    if (window.SSKeep) SSKeep.logRows().forEach(x => { const g = x.g, refs = [g.order, g.po].filter(Boolean).join(' ');
      g.orders.flatMap(o => o.lines || []).filter(l => hit(l.t || l.code) || (refs && hit(refs) && w.length === 1)).slice(0, 3)
        .forEach(l => out.push({at:g.date, t:(l.t || l.code)+' ×'+l.qty, sub:A.fmtDate(g.date)+' from '+g.ven+(g.order ? ' (order '+g.order+')' : '')+': '+(ST[x.s] || x.s), ok:x.s !== 'cancelled'})); });
    const cust = ((S().people || {}).customers || {})[S().site] || [];
    cust.forEach(c => (c.orders || []).filter(o => hit(o.item || '')).forEach(o => out.push({at:o.at || o.date || '', t:o.item, sub:'Special order for '+c.n+': '+String(o.status || '').toLowerCase(), ok:true})));
    return out.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 6);
  }

  // ---------- what runs by itself ----------
  function automations(){
    const mw = window.SSMailWatch ? SSMailWatch.status : null, live = !A.demo && !!A.sb;
    const ago = s => { if (!s) return ''; const m = Math.round((Date.now() - new Date(s)) / 60000); return m < 2 ? 'just now' : m < 60 ? m+' min ago' : A.fmtTime ? 'at '+A.fmtTime(s) : ''; };
    const mail = !live ? ['Sample store', 'On a real store, read every 30 minutes'] : !mw || mw.error === 'setup' ? ['Waiting on setup', 'Finish setup turns on the inbox reader', '#/golive']
      : mw.error ? ['Stopped', mw.error, '#/mailwatch'] : ['On', mw.at ? 'Last read '+ago(mw.at) : 'Reads when the app opens', '#/mailwatch'];
    const accts = (((S().cashflow || {})[S().site] || {}).accounts || []).filter(a => a.due).length;
    return [
      ['Vendor emails: ship notices, cancellations, declined cards', ...mail],
      // Wave 5 (zv294, council 11): only a store with rentals (Rental money on) reads Airbnb emails
      A.VIEWS.stays && A.viewOn('stays') ? ['Room bookings from Airbnb emails', mail[0] === 'On' ? 'On' : mail[0], mail[0] === 'On' ? 'Same inbox reader as vendor emails' : mail[1], mail[2]] : null,
      ['Bill due dates and reminders', accts ? 'On' : 'Nothing to watch yet', accts ? accts+' account'+(accts > 1 ? 's' : '')+' with a due date' : 'Add a card or vendor on Bills', '#/bills'],
      ['Which box is whose', A.viewOn('allin') ? 'On' : 'Off', 'Matches each box to waiting special orders', '#/allin'],
      ['Shopify counts', 'Your tap', 'Changes only when you press "Add to Shopify" on a counted box', '#/allin']
    ];
  }

  // ---------- screen ----------
  function row(x){
    const markSeen = x.kind === 'new' && x.rec ? h('button',{class:'btn ghost sm',type:'button',onclick:() => { x.rec.seen = true; A.save(); toast('Got it'); A.route(); }},'Got it') : null;
    const acts = (x.acts || []).concat(markSeen ? [markSeen] : []);
    return h('li',{class:'glrow'+(x.kind === 'problem' || x.kind === 'new' ? ' hot' : '')},
      h('a',{href:x.href || '#/glance',onclick:x.tap || null}, h('span',{class:'gltext'}, x.from ? h('span',{class:'glfrom'}, x.from) : null, h('b',null,x.t), x.sub ? h('span',{class:'small muted'}, x.sub) : null),
        h('span',{class:'glgo','aria-hidden':'true'}, '›')),
      acts.length ? h('div',{class:'row glacts'}, acts) : null);
  }
  function section(title, note, list, empty){
    return h('section',{class:'card glsec','aria-label':title}, h('h2',null, title, list.length ? h('span',{class:'glcount'}, ' '+list.length) : null),
      note ? h('p',{class:'small muted'}, note) : null,
      list.length ? h('ul',{class:'gllist'}, sorted(list).map(row)) : h('p',{class:'small glclear'}, empty));
  }
  function view(v){
    v.append(head('Today · '+A.site().name, 'Everything at a glance', 'What the app is watching for you, in one place. Tap any line to open its screen.'));
    if (!isMgr()){ v.append(A.needLevel('manager', 'Everything at a glance')); return; }
    if (window.SSDuties && S().tier === 'owner') SSDuties.saw('glance'); // ticks the owner's daily "look at Everything at a glance" duty
    const all = gather(), by = {now:[], today:[], week:[]};
    all.forEach(x => { const b = bucket(x); if (b) by[b].push(x); });
    const quiet = !by.now.length && !by.today.length;
    v.append(h('p',{class:'glsum'}, quiet ? 'All clear for today. Nothing needs you right now.'
      : [by.now.length ? by.now.length+' need'+(by.now.length === 1 ? 's' : '')+' you now' : '', by.today.length ? by.today.length+' for today' : '', by.week.length ? by.week.length+' this week' : ''].filter(Boolean).join(' · ')+'.'));
    if (by.now.length) v.append(section('Needs you now', 'Money or books at risk, soonest first.', by.now, ''));
    v.append(section('Today', null, by.today, 'Nothing else for today.'));
    v.append(section('This week', null, by.week, 'A quiet week so far.'));

    // Did we order …?
    const q = h('input',{type:'search', placeholder:'A title, series or order number', 'aria-label':'Did we order it? Search', autocomplete:'off'});
    const res = h('div',{class:'list','aria-live':'polite'});
    const paint = () => { const r = didWeOrder(q.value);
      res.replaceChildren(...(!q.value.trim() ? [] : r.length ? r.map(x => h('div',{class:'item'}, h('b',null, (x.ok ? 'Yes: ' : '')+x.t), h('span',{class:'small'}, x.sub)))
        : [h('p',{class:'small'}, 'Not in the order log or special orders. ', A.VIEWS.titles ? h('a',{href:'#/titles'},'Look it up in Title search') : null)])); };
    q.addEventListener('input', paint);
    v.append(h('section',{class:'card glsec','aria-label':'Did we order it?'}, h('h2',null,'Did we order it?'),
      h('p',{class:'small muted'}, 'Searches every vendor order the emails told us about, and every customer\'s special order.'), q, res,
      A.VIEWS.orderlog ? h('p',{class:'small'}, h('a',{href:'#/orderlog'},'Open the whole order log →')) : null));

    // runs by itself
    v.append(h('section',{class:'card glsec','aria-label':'Runs by itself'}, h('h2',null,'Runs by itself'),
      h('ul',{class:'glauto'}, automations().filter(Boolean).map(([what, state, note, href]) => h('li',null,
        h('span',{class:'chip '+(state === 'On' ? 'calm' : /Waiting|Stopped/.test(state) ? 'amber' : 'grey')}, state),
        h('span',null, h('b',null, what), h('span',{class:'small muted'}, ' '+note), href ? [' ', h('a',{class:'small',href},'Open')] : null)))),
      h('p',{class:'small muted'}, 'The app reads and reminds. It never pays, orders, texts or changes Shopify without your tap.')));
  }

  // One line on Today for managers and the owner, with what's waiting (empty days show nothing extra)
  function todayLine(v){
    if (!isMgr() || !A.viewOn('glance')) return;
    const all = gather(), now = all.filter(x => bucket(x) === 'now').length, td = all.filter(x => bucket(x) === 'today').length;
    v.append(h('a',{class:'card gltoday',href:'#/glance'}, h('b',null,'Everything at a glance'),
      h('span',{class:'small muted'}, now || td ? [now ? now+' need'+(now === 1 ? 's' : '')+' you now' : '', td ? td+' for today' : ''].filter(Boolean).join(' · ') : 'All clear. See the week ahead'), h('span',{'aria-hidden':'true'},' →')));
  }

  A.register({id:'glance', name:'Everything at a glance', what:'One screen for everything the app watches by itself: vendor replies, declined cards and cancel dates, which box is whose, bills coming due, room bookings, and "did we order it?".', tiers:['manager','owner'],
    views:{glance:{t:'Everything at a glance', ic:'🔭', render:view, area:'home', group:'Start here', min:'manager'}}});
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('glance')) t.modules.push('glance'); });
  A.glanceLine = todayLine; // areas.js puts it on Today, under the next step
  if (A.addScreenTips) A.addScreenTips({glance:'Needs you now comes first, then today, then the week. Each line opens the screen it came from.'});
  window.SSGlance = {readBooking, addBookings, gather, bucket, didWeOrder, unitFromName};
})();
