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
        const L = r.late || r.back, back = L.reduce((s, b) => s + (b.qty || 0), 0); // fixp12 (p26): not late until past the vendor's usual days
        if (back) add({kind:'info', due:addDays(t0, 6), from:'Orders', href:'#/allin', t:back+' book'+(back > 1 ? 's' : '')+' late', sub:'Ordered, not in yet. Oldest: '+(L[0].age || 0)+' days.'});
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
      acts:onBills ? [h('a',{class:'btn ghost sm',href:'#/bills','aria-label':'Add '+u.name+' on Bills'},'Add it on Bills')] : []})); // fixp9 (p21): named per bill for a screen reader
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
    // fixp8 (p19): what the store owes on gift cards and store credit (money to keep), one line (gift.js list)
    // fixp10 (p24): A.giftOwedOn adds gift cards sold on the register with no number (Today's sales)
    if (A.giftOwedOn && isMgr() && A.viewOn('giftlist')){ const o = A.giftOwedOn(t0), rg = o && o.reg && o.reg.sum >= 0.01 ? o.reg.sum : 0;
      if (o && o.sum >= 0.01) add({kind:'info', due:t0, from:'Gift cards', href:'#/giftlist', t:'Owed on gift cards and store credit: '+whole(o.sum),
        sub:[o.gift.n ? o.gift.n+' gift card'+(o.gift.n === 1 ? '' : 's')+' '+whole(o.gift.sum - rg) : '', rg ? whole(rg)+' sold on the register (not numbered)' : '', o.credit.n ? o.credit.n+' store credit'+(o.credit.n === 1 ? '' : 's')+' '+whole(o.credit.sum) : ''].filter(Boolean).join(' · ')+'. Customers can still spend it.'}); }
    // fixp8 (p19): store events in the next 7 days, one line (events.js plans)
    if (A.modOn && A.modOn('events')){ const ev = (S().events || []).filter(x => x && x.plan && x.site === S().site && x.date >= t0 && x.date <= addDays(t0, 7))
        .sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || '')));
      if (ev.length) add({kind:'info', due:ev[0].date, from:'Events', href:ev.length === 1 ? '#/events/'+ev[0].id : '#/events', t:'Events this week: '+ev.length,
        sub:ev.slice(0, 4).map(x => x.title+', '+A.fmtDate(x.date).replace(/, \d{4}$/, '')).join(' · ')+(ev.length > 4 ? ' and more' : '')}); }
    // Wave 1 (zv259): questions from I need the owner said "All clear" here; each one waiting counts (knowhow.js)
    if (A.askedOpen) A.askedOpen().forEach(a => add({kind:/^TODAY: /.test(a.q) ? 'problem' : 'do', due:a.hurt ? '0' : /^TODAY: /.test(a.q) ? '' : t0, from:'Asked of you', href:'#/asked',
      t:'“'+String(a.q).replace(/^TODAY: /, '').slice(0, a.hurt ? 200 : 90)+'”', sub:(a.by || 'Someone').replace(' (sample)', '')+' asked '+A.fmtTime(a.at)+'. Reply or mark it done.'}));
    // the owner's duties and to-dos: missed, today and this week (duties.js)
    if (window.SSDuties) try { SSDuties.forGlance().forEach(add); } catch(e){ console.error(e); }
    // everything else on Today's "When you have a minute" list
    if (window.SSAreas && SSAreas.needsList) SSAreas.needsList().filter(x => !x.duty && !/^#\/(allin|bills|stays)\b/.test(x.href || ''))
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
      : mw.error ? ['Stopped', mw.error, '#/mailwatch']
      : mw.any === false ? ['Nothing yet', 'No vendor email has reached the app. It reads them once a mailbox is connected', '#/mailwatch'] : ['On', mw.at ? 'Last read '+ago(mw.at) : 'Reads when the app opens', '#/mailwatch'];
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
      // fixp8 (p19): a Needs you line that ends in its own "›" read "› ›" next to the row's arrow
      h('a',{href:x.href || '#/glance',onclick:x.tap || null}, h('span',{class:'gltext'}, x.from ? h('span',{class:'glfrom'}, x.from) : null, h('b',null,String(x.t).replace(/\s*›\s*$/, '')), x.sub ? h('span',{class:'small muted'}, x.sub) : null),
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
    if (S().tier === 'owner' && A.viewOn('moneyweek')){ const n = mwNew(); v.append(h('p',{class:'small glmw'}, h('a',{href:'#/moneyweek'}, 'Money this week'+(n ? ': '+n+' new to look over' : '')+' ›'))); }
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
        h('span',null, h('b',null, what), h('span',{class:'small muted'}, ' '+note), href ? [' ', h('a',{class:'small',href,'aria-label':'Open '+what},'Open')] : null)))), // fixp9 (p21): four links all read "Open"
      h('p',{class:'small muted'}, 'The app reads and reminds. It never pays, orders, texts or changes Shopify without your tap.')));
  }

  // One line on Today for managers and the owner, with what's waiting (empty days show nothing extra)
  function todayLine(v){
    if (!isMgr() || !A.viewOn('glance')) return;
    // fixp13 (p28): tax lines join once their sums are added up (after Today draws): "14 for today" here stayed while the
    // page said 16. The count is taken again a moment later, so both say the same.
    const say = () => { const all = gather(), now = all.filter(x => bucket(x) === 'now').length, td = all.filter(x => bucket(x) === 'today').length;
      return now || td ? [now ? now+' need'+(now === 1 ? 's' : '')+' you now' : '', td ? td+' for today' : ''].filter(Boolean).join(' · ') : 'All clear. See the week ahead'; };
    const sp = h('span',{class:'small muted'}, say());
    v.append(h('a',{class:'card gltoday',href:'#/glance'}, h('b',null,'Everything at a glance'), sp, h('span',{'aria-hidden':'true'},' →')));
    [1500, 5000].forEach(ms => setTimeout(() => { if (!sp.isConnected) return; const t = say(); if (t !== sp.textContent) sp.textContent = t; }, ms));
  }
  // fixp8 (p19): the owner's three inboxes and the money review were in three places. Their counts in one line on Today.
  // fixp9 (p19): "From your team" (private notes, Inbox) joined it: one "Waiting on you" line, counts of 0 left out, and
  // with nothing at all one quiet line.
  function inboxLine(){
    if (S().tier !== 'owner') return null;
    const hb = (S().handbook || {})[S().site] || {}, parts = [
      ['Customer orders to OK', ((S().wants || {}).list || []).filter(w => w.site === S().site && w.status === 'request').length, '#/wantbook'],
      ['Asked of you', A.askedCount ? A.askedCount() : A.askedOpen ? A.askedOpen().length : 0, '#/asked'],
      ['Waiting for your OK', A.viewOn('okay') && A.okayWaiting ? A.okayWaiting() : 0, '#/okay'],
      ['Need a decision?', A.viewOn('away') ? (A.awayWaiting ? A.awayWaiting() : (hb.awayLog || []).filter(x => !x.seen).length) : 0, '#/away'],
      ['Money this week', A.viewOn('moneyweek') ? mwNew() : 0, '#/moneyweek', ' new'],
      // fixp15 (p34): customers late paying (Owed to us)
      ['Late invoices', A.viewOn('owed') && A.owedLate ? A.owedLate().length : 0, '#/owed']].filter(p => p[1] > 0)
      .map(p => h('a',{href:p[2]}, p[0]+' '+p[1]+(p[3] || '')));
    const all = (A.teamParts ? A.teamParts() : []).concat(parts);
    if (!all.length) return h('p',{class:'small muted glinbox glnone'}, 'Nothing waiting on you.');
    return h('p',{class:'small glinbox'}, h('b',null,'Waiting on you: '), ...all.flatMap((a, i) => i ? [' · ', a] : [a]));
  }

  // ---------- Money this week (#/moneyweek, owner only) ----------
  // fixp8 (p19, the owner's Monday review): every money move the app already keeps, newest first, in one list to look over:
  // refunds (given, sent to you, over the limit), make-it-rights, store credit and gift cards (made, used, undone), the
  // drawer's paid-outs (with held ones), used-book buys, and expenses someone else typed. PIN OKs are named on their row.
  // It builds nothing new to watch: each row opens its own record. "Reviewed" ticks live in duties[site].reviewed (owner
  // only on the server), never in a shared area.
  const mwSt = {wk:'', who:'', hide:false};
  const wkStart = d => A.weekOf ? A.weekOf(d) : addDays(d, -new Date(d+'T12:00:00').getDay());
  const bare = n => String(n || '').replace(/ \(sample\)$/, '');
  const same = (a, b) => a === b || (A.samePerson ? A.samePerson(a, b) : false);
  const mine = n => same(bare(n), bare(A.me())) || (!!A.myEmail && String(n).toLowerCase() === String(A.myEmail).toLowerCase());
  function REV(){ const s = S(); s.duties = s.duties || {}; const d = s.duties[s.site] = s.duties[s.site] || {}; d.reviewed = d.reviewed || {}; return d.reviewed; }
  const revd = () => (((S().duties || {})[S().site] || {}).reviewed) || {};
  function moves(from){
    const s = S(), site = s.site, out = [], dayOf = at => at ? isoDay(new Date(at)) : '';
    const add = (id, at, day, what, amt, who, href, sub) => { day = day || dayOf(at); if (!(day && day >= from && day <= today())) return null;
      const r = {id, at:at || '', day, what, amt:+amt || 0, who:bare(who) || 'Someone', href, sub:sub || ''}; out.push(r); return r; };
    // refunds and make-it-rights (Need a decision?)
    const hb = (s.handbook || {})[site] || {}, R = window.SSReferee;
    // fixp9 (p22): every refund decision, "not given" ones too (the store's rule, not bought here, no amount typed)
    (hb.awayLog || []).forEach(x => {
      if (x.undone || !['refund', 'comp'].includes(x.sit) || (x.sit === 'comp' && !(+x.amt > 0))) return;
      if (x.sit === 'refund' && (x.gc || (x.how === 'credit' && x.ok))) return; // the store credit's own row says it
      const over = !x.ok ? (x.sent ? ' sent to you' : x.how === 'ask' ? ', not given (ask the owner)' : ' over the limit, not given') : '';
      const what = x.how === 'rule' ? 'Refund not given: the store\'s rule says no' : x.how === 'elsewhere' ? 'Refund not given: not bought here'
        : x.sit === 'comp' ? 'Made it right'+over : x.ok ? 'Refund given'+(x.res ? ': '+String(x.res).toLowerCase() : '') : (x.how === 'credit' ? 'Store credit' : 'Refund')+over;
      add('aw:'+x.id, x.at, '', what, x.amt, x.by, '#/away', [+x.lim > 0 && +x.amt > +x.lim ? 'limit '+A.money(+x.lim) : '', x.note ? String(x.note).slice(0, 80) : ''].filter(Boolean).join(' · '));
    });
    // gift cards and store credit (gift.js list); a used-book buy's credit is on its visit's row
    const G = window.SSGift, FROM = {sold:'sold', paper:'old paper card typed in', free:'given free', return:'for a return', lot:'books bought as a lot', other:'given by a manager'};
    (((s.gift || {})[site] || {}).cards || []).forEach(c => {
      const kw = c.kind === 'credit' ? 'Store credit' : 'Gift card', ok = y => y.ok ? 'PIN OK: '+bare(y.ok) : '';
      if (c.from !== 'usedbuy') add('gc:'+c.id, c.at, c.day, kw+' '+(c.no || '')+': '+(FROM[c.from] || c.from || 'made'), c.amt, c.by, '#/gift/'+c.id, [ok(c), c.note ? String(c.note).slice(0, 80) : ''].filter(Boolean).join(' · '));
      (c.hist || []).forEach(y => {
        const what = y.void ? 'Undone: '+kw.toLowerCase()+' '+(c.no || '')+' not given' : y.mistake ? kw+' '+(c.no || '')+' typed by mistake, taken off' : y.unmistake ? kw+' '+(c.no || '')+' put back (not a mistake)'
          : y.undo ? kw+' '+(c.no || '')+': a use put back' : y.fix ? kw+' '+(c.no || '')+': balance fixed' : +y.amt < 0 ? kw+' '+(c.no || '')+' used' : +y.amt > 0 ? kw+' '+(c.no || '')+': added to' : '';
        if (what) add('gl:'+(y.id || c.id+y.at), y.at, y.day, what, Math.abs(+y.amt || 0), y.by, '#/gift/'+c.id, ok(y));
      });
    });
    // the drawer's paid-outs (a used-book buy's cash is on its visit's row)
    const st = ((s.till || {}).sites || {})[site] || {}, po = (e, who) => { if (e && e.k === 'payout' && !e.visit) add('po:'+e.id, e.at, '', 'Paid out from the drawer'+(e.held ? ' (before the count-in)' : ''), e.amt, e.by || who, '#/drawerlog', e.note ? String(e.note).slice(0, 80) : ''); };
    (st.sessions || []).forEach(z => (z.events || []).forEach(e => po(e, z.who)));
    (st.held || []).concat(st.outLater || []).forEach(e => po(e, ''));
    // used-book buys (Buying from the public)
    const ubBack = (((s.usedin || {})[site] || {}).back) || {};
    (((s.usedin || {})[site] || {}).visits || []).forEach(x => {
      const c = x.cost || {}, paid = (+c.cash || 0) + (+c.credit || 0), n = +x.taken || 0;
      // fixp11 (p23): nothing bought (all handed back) is no money; a visit taken back (usedin.js) isn't a buy
      if (x.back || x.deal === 'none' || ubBack[x.id] && (x.status === 'ask' || x.deal === 'donation') || !['done', 'ask', 'no'].includes(x.status)) return;
      const deal = x.deal === 'donation' ? 'donated' : x.deal === 'credit' ? 'store credit' : 'cash'+(c.from === 'drawer' ? ' from the drawer' : '');
      add('uv:'+x.id, x.at, x.day, (x.status === 'ask' ? 'Used-book buy waiting for your OK: ' : x.status === 'no' ? 'Used-book buy you said no to: ' : 'Bought used books: ')+n+' book'+(n === 1 ? '' : 's')+', '+deal, paid, x.by, '#/usedin/visits',
        [c.seller ? 'from '+c.seller : '', x.okPin ? 'PIN OK: '+bare(x.okPin) : ''].filter(Boolean).join(' · '));
    });
    // fixp9 (p19 PAYING-BLOCKER): every expense dated or typed in the week, the owner's own too ("You": the owner's keep
    // the time typed, no name; older ones with neither say "No name kept"). This store's, or no store yet. A used-book buy's expense stays on its visit's row (never twice).
    (s.exp || []).forEach(x => { if (x.usedVisit || x.notStore || (x.site && x.site !== site && A.siteLive(x.site))) return;
      const typed = dayOf(x.at), day = x.date > today() || typed > x.date ? typed || x.date : x.date, sam = /\(sample\)/.test(x.by || x.note || '');
      const r = add('ex:'+x.id, x.at, day, 'Expense: '+(x.payee || x.cat || 'no payee')+(x.cat && x.payee ? ' ('+x.cat+')' : '')+(A.siteLive(x.site) ? '' : ' · no store yet'), x.amt,
        x.by || (sam ? 'Sample' : x.at ? 'You' : 'No name kept'), '#/expenses', [day !== x.date ? 'dated '+A.fmtDate(x.date).replace(/, \d{4}$/, '') : '', x.note ? String(x.note).slice(0, 80) : ''].filter(Boolean).join(' · '));
      if (r && !x.by && x.at && !sam) r.me = true; }); // only the owner's expenses have a time and no name
    // fixp10 (p24): refunds typed on Today's sales (the register's own), one row per day
    const D = A.daySales;
    if (D && D.typed) D.typed(from, addDays(today(), 1), site).forEach(e => { if (+e.refunds > 0)
      add('ds:'+e.d, e.at, e.d, 'Refunds on the register', e.refunds, e.by || 'Today\'s sales', '#/sales/'+e.d); });
    // fixp11 (p24): gift cards sold on the register with no number (gift.js regOn), as the header says: one row a day
    const rg = A.giftRegOn ? A.giftRegOn(today()) : null, dd = ((s.cashflow || {})[site] || {}).days || {};
    if (rg) rg.days.forEach(x => add('rg:'+x.d, (dd[x.d] || {}).at, x.d, 'Gift cards sold on the register (not numbered)', x.s, (dd[x.d] || {}).by || 'Today\'s sales', '#/sales/'+x.d,
      x.app > 0 ? 'register '+A.money(x.reg)+', '+A.money(x.app)+' of it on numbered cards (their own rows)' : ''));
    return out.sort((a, b) => (b.at || b.day+'T12').localeCompare(a.at || a.day+'T12'));
  }
  // not reviewed yet, this week and last week (what the screen offers)
  const mwNew = () => { if (S().tier !== 'owner') return 0; const r = revd(); return moves(addDays(wkStart(today()), -7)).filter(x => !r[x.id] && !x.me).length; }; // your own expenses aren't "new" to you
  A.moneyWeekNew = mwNew;
  function mwView(v){
    v.append(head('Money · '+A.site().name, 'Money this week', 'Every refund decision, store credit, gift card, paid-out, used-book buy and expense (yours too). Look them over, tick Reviewed.'));
    if (S().tier !== 'owner'){ v.append(A.needLevel('owner', 'Money this week')); return; }
    // fixp10 (p24): "Whole month" for last month too (closing the month), so the list reaches back to its 1st
    const t0 = today(), w0 = wkStart(t0), lw = addDays(w0, -7), m1 = addDays(t0.slice(0, 8)+'01', -1).slice(0, 8)+'01', m0 = t0.slice(0, 8)+'01',
      all = moves(m1 < lw ? m1 : lw), r = revd(), mName = new Date(m1+'T12:00:00').toLocaleString('en-US', {month:'long'});
    // opens on last week while it still has rows to look over and this week has none (the Monday review)
    if (!mwSt.wk) mwSt.wk = !all.some(x => x.day >= w0 && !r[x.id]) && all.some(x => x.day < w0 && !r[x.id]) ? 'last' : 'this';
    const inWk = x => mwSt.wk === 'month' ? x.day >= m1 && x.day < m0 : mwSt.wk === 'last' ? x.day >= lw && x.day < w0 : x.day >= w0;
    const people = all.reduce((L, x) => L.some(p => same(p, x.who)) ? L : L.concat(x.who), []).sort();
    if (mwSt.who && !people.some(p => same(p, mwSt.who))) mwSt.who = '';
    // fixp9 (p19): the owner's own rows (expenses, cards) can be hidden with one tick
    const isMine = x => !!x.me || mine(x.who), rows = all.filter(x => inWk(x) && (!mwSt.who || same(x.who, mwSt.who)) && !(mwSt.hide && isMine(x)));
    const hideTick = all.some(x => inWk(x) && isMine(x)) || mwSt.hide ? h('label',{class:'small mwhide'}, h('input',{type:'checkbox', checked:mwSt.hide || null, onchange:e => { mwSt.hide = e.target.checked; A.route(); }}), ' Hide mine') : null;
    const wkSel = h('select',{'aria-label':'Which week', onchange:e => { mwSt.wk = e.target.value; A.route(); }},
      h('option',{value:'this', selected:mwSt.wk === 'this' || null}, 'This week (from '+A.fmtDate(w0).replace(/, \d{4}$/, '')+')'),
      h('option',{value:'last', selected:mwSt.wk === 'last' || null}, 'Last week ('+A.fmtDate(lw).replace(/, \d{4}$/, '')+' to '+A.fmtDate(addDays(w0, -1)).replace(/, \d{4}$/, '')+')'),
      h('option',{value:'month', selected:mwSt.wk === 'month' || null}, 'Whole month: '+mName));
    const whoSel = h('select',{'aria-label':'Who', onchange:e => { mwSt.who = e.target.value; A.route(); }}, h('option',{value:''}, 'Everyone'), people.map(p => h('option',{value:p, selected:(mwSt.who && same(p, mwSt.who)) || null}, p)));
    // fixp12 (p28 #8): "to look over" counts as Everything at a glance does (not reviewed, not your own), plus the other week's
    const todo = x => !revd()[x.id] && !isMine(x), left = () => rows.filter(todo).length, sum = h('p',{class:'small mwsum', 'aria-live':'polite'});
    const other = () => mwSt.wk === 'month' ? 0 : all.filter(x => x.day >= lw && !inWk(x) && (!mwSt.who || same(x.who, mwSt.who)) && todo(x)).length;
    const say = () => { const o = other(); sum.textContent = (rows.length ? rows.length+' money move'+(rows.length === 1 ? '' : 's')+' · '+(left() ? left()+' to look over' : 'nothing new to look over ✓') : '')
      +(o ? (rows.length ? ' · ' : '')+o+' more to look over '+(mwSt.wk === 'this' ? 'last week' : 'this week') : ''); };
    const stray = A.strayLine ? A.strayLine('(in no store\'s totals until moved)') : null;
    if (stray) v.append(h('div',{class:'card warn mwstray'}, h('h2',null,'Expenses that need a store'), stray));
    const list = h('ul',{class:'list mwlist'}, rows.map(x => { const tick = h('input',{type:'checkbox', checked:!!r[x.id] || null, 'aria-label':'Reviewed: '+x.what});
      const li = h('li',{class:'item mwrow'+(r[x.id] ? ' muted' : ''), 'data-id':x.id},
        h('div',{class:'row', style:'justify-content:space-between;align-items:baseline'}, h('b',null, x.what), x.amt ? h('b',{class:'mwamt'}, A.money(x.amt)) : null),
        h('span',{class:'small'}, [x.who, whenSay(x), x.sub].filter(Boolean).join(' · ')),
        h('div',{class:'row'}, h('label',{class:'small'}, tick, ' Reviewed'), h('a',{class:'small', href:x.href}, 'Open ›')));
      tick.addEventListener('change', () => { const R2 = REV(); if (tick.checked) R2[x.id] = t0; else delete R2[x.id]; prune(R2); A.save(); li.classList.toggle('muted', tick.checked); say(); });
      return li; }));
    say();
    v.append(h('div',{class:'card'}, h('div',{class:'row'}, h('label',{class:'f'}, 'Week', wkSel), h('label',{class:'f'}, 'Who', whoSel), hideTick), sum,
      rows.length ? list : h('p',{class:'muted'}, (mwSt.who ? mwSt.who+': no' : 'No')+' money moves '+(mwSt.wk === 'month' ? 'in '+mName+'.' : mwSt.wk === 'last' ? 'last week.' : 'this week yet.')),
      rows.length > 1 ? h('button',{class:'btn ghost sm', type:'button', onclick:() => { const R2 = REV(); rows.forEach(x => { R2[x.id] = R2[x.id] || t0; }); prune(R2); A.save(); A.route(); toast('All '+rows.length+' marked reviewed.'); }}, 'Mark all '+rows.length+' reviewed') : null,
      h('p',{class:'small muted'}, 'Reviewed ticks are yours only. Each row opens its own record, where a mistake is fixed.')));
  }
  // fixp10 (p24): "Ruth · Dec 23 9:02 AM" mixed a card's date with the time it was typed (Jan 1). Typed on another
  // day: "typed Jan 1 9:02 AM, for Dec 23".
  const md = d => A.fmtDate(d).replace(/, \d{4}$/, '');
  function whenSay(x){ const tm = x.at ? ' '+(A.clockAt ? A.clockAt(x.at) : A.fmtTime(x.at)) : '', typed = x.at ? isoDay(new Date(x.at)) : '';
    return typed && typed !== x.day ? 'typed '+md(typed)+tm+', for '+md(x.day) : md(x.day)+tm; }
  // ticks older than 60 days go, so the list stays small
  const prune = R2 => { const cut = addDays(today(), -60); Object.keys(R2).forEach(k => { if (R2[k] < cut) delete R2[k]; }); };

  A.register({id:'glance', name:'Everything at a glance', what:'One screen for everything the app watches by itself: vendor replies, declined cards and cancel dates, which box is whose, bills coming due, room bookings, and "did we order it?".', tiers:['manager','owner'],
    views:{glance:{t:'Everything at a glance', ic:'🔭', render:view, area:'home', group:'Start here', min:'manager'}}});
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('glance')) t.modules.push('glance'); });
  A.register({id:'moneyweek', name:'Money this week', what:'Owner only. Every refund decision, store credit, gift card, drawer paid-out, used-book buy and expense (the owner\'s too), newest first, with a Reviewed tick.', tiers:['owner'],
    views:{moneyweek:{t:'Money this week', ic:'🧐', render:mwView, area:'money', group:'Cash', min:'owner'}}});
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('moneyweek')) t.modules.push('moneyweek'); });
  // Needs you (owner): expenses with no store (outside every total), and money moves not looked over
  if (window.SSAreas && SSAreas.needs) SSAreas.needs.push(() => { if (S().tier !== 'owner') return [];
    const st = A.strayExp ? A.strayExp() : [], n = A.viewOn('moneyweek') ? mwNew() : 0;
    return [st.length ? {t:st.length+(st.length === 1 ? ' expense needs' : ' expenses need')+' a store (in no total until you pick)', href:'#/moneyweek', area:'money'} : null,
      n ? {t:'Money this week: '+n+' to look over (refunds, credit, paid-outs)', href:'#/moneyweek', area:'money'} : null].filter(Boolean); });
  const B = window.SSBasicsData; if (B) B.learnAt = Object.assign(B.learnAt || {}, {moneyweek:['cash']});
  A.glanceLine = todayLine; // areas.js puts it on Today, under the next step
  A.inboxLine = inboxLine; // areas.js: the owner's Today, next to "From your team"
  if (A.addScreenTips) A.addScreenTips({glance:'Needs you now comes first, then today, then the week. Each line opens the screen it came from.',
    moneyweek:'Pick the week and, if you like, one person. Tap Open on a row to see its record; tick Reviewed once it looks right.'});
  window.SSGlance = {readBooking, addBookings, gather, bucket, didWeOrder, unitFromName, moves};
})();
