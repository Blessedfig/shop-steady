// Front desk: the everyday counter jobs, each done in a few taps, for the first level (Front desk) and anyone else.
//   Customer pickup   find the customer, see what's waiting, tap "Told them" or "Picked up".
//   Check in a delivery   pick the box's shipment, scan each item, tap "+ damaged" if needed, then "Done".
//                     Short and extra items stand out. Costs never show here; a manager finishes the shipment.
//                     A scanned item that someone special-ordered says so, so it goes on the hold shelf.
//   We're out of...   scan or type it, tap Out or Low. Managers see the list on Home and when ordering.
// Data: customers and special orders ('people'), shipments ('receiving') and requests ('requests'), all shared.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, uid, isoDay} = A;
  const S = () => A.state();
  const LEAD = ['lead','manager','owner'];
  const norm = c => A.normCode ? A.normCode(c) : String(c||'').replace(/[\s-]/g,'').toUpperCase();
  const custs = () => { const p = S().people; return (p && p.customers && p.customers[S().site]) || []; };
  const ships = () => (S().receiving || []).filter(x => x.site === S().site);
  const REQ = () => { const s = S(); if (!Array.isArray(s.requests)) s.requests = []; return s.requests; };
  // Every status that means "not finished". 'Arrived' and 'Customer told' (set on Customers, Orders all in? and Where is
  // it?) were missing here, so Pickup said "Not found" for a book sitting on the hold shelf (Dec 24).
  const HERE = ['Arrived','Customer told','Arrived, customer told'], OPEN = ['To order','Ordered'].concat(HERE);
  const TOLD = o => o.status !== 'Arrived' && HERE.includes(o.status);
  const big = (t, onclick, cls) => h('button',{class:'btn '+(cls||''),type:'button',style:'min-height:3rem;font-size:1.05rem',onclick}, t);
  // fixp2 (p06): repeated buttons say which item they are for, for screen readers ("Picked up: Dune, for Ana Diaz").
  // fixp3: in words hidden inside the button (a driver that reads the visible words missed an aria-label)
  const named = (el, t) => { el.append(h('span',{class:'sr'}, t)); return el; };
  const tip = t => h('p',{class:'small muted teach'}, t); // p2: Expert tucks it behind a "?" (expert.js)
  // fixp3 (p07): a manager or owner checking in a box is not at the front desk: the heading and slip line say so
  const bossTier = () => ['manager','owner'].includes(S().tier), deskHd = () => A.noCounter() ? 'Your day' : 'Front desk', deskWord = () => bossTier() ? 'Receiving' : 'Front desk';
  const titleOf = code => { const c = norm(code); const inv = (S().inv && (S().inv[S().site] || S().inv.items)) || []; const it = Array.isArray(inv) ? inv.find(x => norm(x.isbn || x.sku || x.code) === c) : null; return it ? (it.title || it.t || '') : (A.scanner && A.scanner.typedTitle ? A.scanner.typedTitle(c) : ''); }; // fixp2: or a title typed on an earlier delivery

  // ---------- customer pickup ----------
  // What is still owed on a customer order (Dec 17 owner round: the card showed $28 but not the $6 deposit, so staff
  // would charge twice). One helper for the card, the done note and the toast, so they never disagree.
  function due(o){
    const price = Math.round((+o.price || 0) * 100), paid = Math.round((+o.paid || 0) * 100), m = c => A.money(c / 100);
    // Prices are before tax and deposits are rung with tax off, so the tax on the whole price is still to come (a $64 part
    // said "Collect $64.00", Dec 24). Paid in full already had its tax.
    const pct = A.salesTax ? A.salesTax() : null, tax = Math.round(price * (pct || 0) / 100);
    // kinds (k01): one figure to collect. The tax is in it when the rate is known ("$56.70 + tax" sat beside $63.30).
    const plus = pct == null ? ' + tax' : pct ? ' (tax included)' : '', about = pct ? ' plus '+m(tax)+' tax ('+pct+'%)' : '';
    if (!price) return {collect:'Price not set yet', note:paid ? 'they paid a '+m(paid)+' deposit: take it off the price' : 'no deposit'};
    if (!paid) return {collect:'Collect '+m(price + tax)+plus, note:'no deposit'+(about ? ', price '+m(price)+about : '')};
    if (paid === price || (tax && paid > price && paid <= price + tax + 1)) return {collect:'Collect $0.00', note:'paid in full: '+m(paid)};
    if (paid > price) return {collect:'Collect $0.00', note:'they paid '+m(paid)+' already, overpaid '+m(paid - price)+': refund '+m(paid - price)};
    return {collect:'Collect '+m(price - paid + tax)+plus, note:'they paid a '+m(paid)+' deposit, total '+m(price)+about};
  }
  A.pickupDue = due;
  function pickup(v){
    v.append(head(A.noCounter() ? 'Customers' : 'Front desk', A.noCounter() ? 'Customer requests' : 'Customer pickup', A.noCounter() ? 'New jobs to book, and the ones already booked. Type a name, phone or street to find one.' : 'Type part of their name or phone number.'));
    const q = h('input',{type:'search',placeholder:'Name or phone',autocomplete:'off','aria-label':'Customer name or phone',style:'font-size:1.2rem'});
    if (A.pickupFind){ q.value = A.pickupFind; A.pickupFind = ''; } // jot.js "Fix it" on a phone that looks off (round 30)
    const out = h('div',{class:'list'});
    let done = null;
    const draw = () => {
      const t = q.value.trim().toLowerCase(), digits = t.replace(/\D/g,'');
      let list = custs().filter(c => (c.orders||[]).some(o => OPEN.includes(o.status)));
      // Name, phone, or the book's title (round 3: an order under someone else's name in the household).
      if (t) list = custs().filter(c => c.n.toLowerCase().includes(t) || (digits.length >= 3 && String(c.phone||'').replace(/\D/g,'').includes(digits))
        || (t.length >= 3 && (c.orders||[]).some(o => OPEN.includes(o.status) && String(o.item||'').toLowerCase().includes(t))));
      // Saved requests not ordered yet (round 4: a saved order "waits under Customer wants" but Pickup said not found).
      const reqs = savedReqs().filter(x => !t || [x.name, x.text].some(y => String(y || '').toLowerCase().includes(t)) || (digits.length >= 3 && String(x.contact || '').replace(/\D/g,'').includes(digits)));
      // fixp1 (p02): holds sat under "Saved requests (not ordered yet)". They have their own heading.
      const act = {redraw:draw, picked:(x, d) => { done = d ? {who:x.name || 'the customer', item:x.text, d} : null; }}, held = reqs.filter(x => x.hold), notHeld = reqs.filter(x => !x.hold);
      const reqCard = [held.length ? h('div',{class:'card soft','aria-label':'On hold behind the counter'}, h('h2',{class:'hb'},'On hold behind the counter'), reqLines(held, act)) : null,
        notHeld.length ? h('div',{class:'card soft','aria-label':A.noCounter() ? 'New jobs to book' : 'Saved requests, not ordered yet'}, h('h2',{class:'hb'}, A.noCounter() ? 'New jobs to book' : waitKind() === 'food' ? 'Orders to make or hand over' : 'Saved requests (not ordered yet)'), reqLines(notHeld, act)) : null,
        A.noCounter() ? bookedCard(t, digits, draw) : null].filter(Boolean);
      // Council r2 Dec 17: what was just picked up stays on screen with the amount to collect (a toast alone is missed).
      const doneCard = done ? [h('div',{class:'card calm pickdone',role:'status'}, h('b',null,'✓ Picked up: '+done.item+' for '+done.who), h('p',null, done.d ? h('b',null,done.d.collect+' on the register') : 'Ring it up on the register.', done.d && done.d.note ? ' ('+done.d.note+')' : ''), h('p',{class:'small'}, h('a',{href:'#/ringup'},'How to ring up a sale ›')))] : [];
      out.replaceChildren(...doneCard, ...reqCard, ...(list.length ? list.slice(0, 20).map(c => {
        const orders = (c.orders||[]).filter(o => OPEN.includes(o.status));
        return h('div',{class:'item'}, h('b',null,c.n), c.phone ? h('span',{class:'small'},' · ', h('a',{href:'tel:'+String(c.phone).replace(/[^\d+]/g,'')}, c.phone)) : null,
          orders.length ? h('div',{class:'list'}, orders.map(o => h('div',{class:'item'}, h('b',null,o.item), ' ', h('span',{class:'chip '+(HERE.includes(o.status) ? 'calm' : 'grey')}, waitKind() === 'food' ? (TOLD(o) ? 'Ready, told them' : HERE.includes(o.status) ? 'Ready, not told yet' : 'Not made yet') : TOLD(o) ? 'Here, on hold' : HERE.includes(o.status) ? 'Here, not told yet' : o.status === 'Ordered' ? 'On its way' : 'Not ordered yet'),
            o.price || o.paid ? h('div',{class:'small pickpay'}, h('b',null,due(o).collect), due(o).note ? ' · '+due(o).note : '') : null,
            o.needBy ? h('div',{class:'small'}, 'Needed by '+A.fmtDate(o.needBy)) : null,
            o.note ? h('div',{class:'small muted'}, 'Staff note: '+o.note) : null,
            h('div',{class:'row'},
              !TOLD(o) ? named(big(waitKind() === 'food' ? 'It\'s ready, told them' : 'It\'s here, told them', () => { o.status = 'Arrived, customer told'; o.toldAt = new Date().toISOString(); o.toldBy = A.me(); A.save(); toast(waitKind() === 'food' ? 'Marked as ready' : 'Marked as here'); draw(); }, 'quiet'), ': '+o.item+', for '+c.n) : null,
              named(big('Picked up', () => { o.status = 'Picked up'; (o.when = o.when || {})['Picked up'] = isoDay(new Date()); o.pickedAt = new Date().toISOString(); o.pickedBy = A.me(); A.save(); done = {who:c.n, item:o.item, d:o.price || o.paid ? due(o) : null};
                toast(done.d ? done.d.collect+' on the register'+(done.d.note ? ' ('+done.d.note+')' : '')+'.' : 'Picked up. Now ring it up on the register (Ring up a sale shows how).'); draw(); }), ': '+o.item+', for '+c.n))))) : h('p',{class:'small muted'},'Nothing waiting for them.'));
      }) : t && !reqs.length && !done ? A.noCounter() ? reqCard.length ? [] : [h('div',{class:'card soft'}, h('p',null, h('b',null,'Not found under "'+q.value.trim()+'". '), 'Try their phone number, the street, or just the last name.'),
          h('p',{class:'small'}, 'Still nothing? ', h('a',{href:'#/jot'}, A.VIEWS.jot.t+' ›'), ' saves their name, number and address.'))]
        : [h('div',{class:'card soft'}, h('p',null, h('b',null,'Not found under "'+q.value.trim()+'". Try:')),
          h('ol',{class:'small'}, h('li',null,'Their phone number, or just the last name.'), h('li',null,'Another name in the household: "Could it be under your husband\'s, wife\'s or parent\'s name?"'),
            h('li',null, A.words().isBook ? 'The book\'s title (type it here).' : 'What they ordered (type it here).'), h('li',null,'The hold shelf: orders sit there by last name with a slip. If you find it, hand it over and ring it up.')),
          h('p',{class:'small'}, 'Still nothing? Take their name and number and tell them the store will get back to them today. ', h('a',{href:'#/needowner'},'I need the owner ›')))]
        : reqs.length ? [] : [h('p',{class:'muted'}, A.noCounter() ? 'No new jobs to book.' : 'No '+A.words().sos+' waiting.')]),
        A.noCounter() ? '' : h('p',{class:'small muted'}, 'Someone picking up for a friend? ', h('a',{href:'#/away/pickupother'},'What to check ›')));
    };
    q.addEventListener('input', draw); draw();
    v.append(h('div',{class:'card'}, q, out), A.noCounter() ? '' : h('p',{class:'small muted'},'Picked up only marks it here. Then ring up the sale on the register: ', h('a',{href:'#/ringup'},'how to ring up a sale ›')));
    setTimeout(() => q.focus(), 50);
  }

  // ---------- check in a delivery ----------
  let fromDraft = ''; // "Who is it from?" typed before Start (anchor 9)
  const titleShown = new Set(); // lines drawn asking for a title keep that layout once it is typed (anchor 9)
  const looked = new Set(); // slip lines whose title was looked up once (Dec 27, a12)
  const titleTyping = new Set(), titleSaved = new Set(); // a title box being typed in stays a box; typed titles say saved ✓
  let titleAsk = null; // fixw35 (anchor 23, a12): {id, el}: the "Title from the cover?" box open under the scan line
  function checkin(v){
    const id = A.param();
    if (!id){
      const open = ships().filter(x => x.status !== 'done');
      // Boxes the vendors' emails say are coming (Are my orders all in? / Email watch), not started yet: they fill
      // this list by themselves. Opening one starts its check-in with the list of what should be inside.
      const AI = window.SSAllIn, exp = AI && AI.expected ? AI.expected() : [];
      const startExp = e => { const nid = AI.startCheckIn(e.sh, e.lines, true); if (e.partial) { const r = ships().find(y => y.id === nid); if (r) r.partial = {size:e.size || 0}; A.save(); } return nid; };
      // scan any item from the box and the app opens the delivery it belongs to
      const findShip = code => { const c = norm(code), hit = open.find(x => x.lines.some(l => norm(l.code) === c));
        if (hit) return A.scanner.open('checkin/'+hit.id, code);
        const e = exp.find(y => y.lines.some(l => norm(l.code) === c)); if (e) return A.scanner.open('checkin/'+startExp(e), code);
        toast(open.length + exp.length === 1 ? 'Not on that slip. Open the delivery and scan it there.' : 'That item is not on any expected delivery. Pick the shipment below.'); };
      const carried = A.scanner.take(); if (carried){ const c = norm(carried), hit = open.find(x => x.lines.some(l => norm(l.code) === c)); if (hit){ A.scanner.open('checkin/'+hit.id, carried); return; }
        const e = exp.find(y => y.lines.some(l => norm(l.code) === c)); if (e){ A.scanner.open('checkin/'+startExp(e), carried); return; } }
      v.append(head(deskWord(), 'Check in a delivery', 'Pick the shipment that matches the box (look at the packing slip), or scan any item from the box.'));
      v.lastChild.querySelector('p').classList.add('teach'); // p2: Expert opens it with the title's "?" (expert.js)
      A.scanner.listen(v, findShip);
      const lead = LEAD.includes(S().tier);
      const rowOpen = x => { const ex = x.lines.reduce((a,l) => a + (l.qty||0), 0), got = x.lines.reduce((a,l) => a + (l.got||0), 0), bad = x.lines.reduce((a,l) => a + (l.bad||0), 0);
        return h('a',{class:'item',href:'#/checkin/'+x.id,style:'display:block;text-decoration:none;color:inherit;padding:.8rem'}, h('b',{style:'font-size:1.1rem'}, x.ven+(x.ref ? ' · '+x.ref : '')),
          // fixw40 (r10): the same words as Stock > Receiving (A.shipSay), so the two screens never disagree
          h('div',{class:'small muted'}, A.shipSay ? A.shipSay(x)+(bad ? ' · '+bad+' damaged' : '') : (ex ? got+' of '+ex : got+' item'+(got === 1 ? '' : 's'))+' checked in'+(bad ? ' · '+bad+' damaged' : '')+(x.desk ? ' · done by '+x.desk.by : ''))); };
      const rowExp = e => h('button',{type:'button',class:'item',style:'display:block;width:100%;text-align:left;background:none;border:0;padding:.8rem;cursor:pointer;color:inherit;font:inherit',onclick:()=>{ location.hash = '#/checkin/'+startExp(e); }},
        h('b',{style:'font-size:1.1rem'}, e.ven+(e.brand ? ' · '+e.brand : '')+(e.ref ? ' · '+e.ref : '')),
        h('div',{class:'small muted'}, [e.delivered ? 'Delivered '+A.fmtDate(e.delivered) : e.eta ? 'Due '+e.eta : 'On its way',
          e.units ? e.units+' item'+(e.units === 1 ? '' : 's')+' on the list' : 'no item list yet', e.tracking ? 'tracking '+e.tracking : ''].filter(Boolean).join(' · ')),
        e.partial ? h('span',{class:'chip amber'}, 'Faire emails show only part of this order'+(e.size ? ' ('+e.size+' items in all)' : '')) : h('span',{class:'chip calm'},'From email'));
      v.append(h('div',{class:'card'}, open.length || exp.length ? h('div',{class:'list'}, open.map(rowOpen), exp.map(rowExp))
        : h('p',{class:'muted'}, lead ? 'No deliveries expected yet. They fill in from your vendor emails (Email watch).' : 'No deliveries expected right now.')));
      // A box nobody expected (zero-experience test, Dec 10: this was a dead end). Anyone can start it: name who it's
      // from, scan what's inside, and a manager matches it to an order later. Nothing is priced or sent to Shopify here.
      // A visible label, not placeholder-only (round 9: 4 of 6 typed the sender twice; council check: WCAG 3.3.2, NN/g).
      // Dec 27 anchor 9 (a12): the sender typed, then Start, came out "not written yet". What is typed is kept here, so a
      // redraw of this screen puts it back, and Start reads it even if the box was redrawn under the tap.
      const from = h('input',{type:'text',placeholder:A.words().isBook ? 'e.g. Ingram, Faire, a publisher' : 'e.g. the supplier or store name','aria-label':'Who the box is from',autocomplete:'off',value:fromDraft,oninput:e => { fromDraft = e.target.value; if (fromDraft.trim()) fromMsg.hidden = true; },
        onkeydown:e => { if (e.key === 'Enter'){ e.preventDefault(); surprise(); } }}); // fixp3 (p07): Enter starts it
      // Dec 27 anchor 13 (a12): read the box on the screen too (a redraw under the tap), and with no name yet stay here
      // with the box shown; a box with no label at all can still start.
      // w29 (a12): once a name is typed, "No name on it? Start anyway" read wrong. That line goes; Start checking it in stays.
      const anyway = h('button',{class:'linkbtn fromanyway',type:'button',onclick:() => surprise(true)},'No name on it? Start anyway');
      const fromMsg = h('p',{class:'msg warn fromneed',role:'alert',hidden:true}, 'Write who it is from first (the name on the label or packing slip). ', anyway);
      const surprise = noName => { const live = document.querySelector('main .surprisebox input'), typedFrom = (from.value || (live && live.value) || fromDraft).trim();
        if (!typedFrom && noName !== true){ const d = from.closest('details'); if (d) d.open = true; fromMsg.hidden = false; from.focus(); return; }
        const id = uid(), ven = typedFrom || 'Box with no order yet'; fromDraft = '';
        (S().receiving = S().receiving || []).unshift({id, site:S().site, ven, ref:'', eta:'', at:isoDay(new Date()), status:'arrived', surprise:true,
          lines:[], charges:[], by:A.me()});
        A.save(); toast('Started. Scan each item in the box.'); location.hash = '#/checkin/'+id; };
      v.append(h('details',{class:'card surprisebox',open:!(open.length || exp.length) || !!fromDraft.trim()}, h('summary',null, h('b',null,'A box nobody expected?')),
        h('p',{class:'small teach'},'Check it in anyway. Write who it is from, then scan each item. A manager matches it to an order later.'),
        h('label',{class:'f'}, 'Who is it from? (name on the label or packing slip)', from), fromMsg, h('div',{class:'row'}, big('Start checking it in', surprise))));
      if (lead && exp.some(e => e.partial)) v.append(h('div',{class:'card'}, h('p',{class:'small'}, h('b',null,'Faire order: get the whole list. '),
        'Faire\'s emails name only the first 5 products. On faire.com open Orders, then View details on the order, select the whole page (Ctrl+A, or long-press and Select all on a phone), copy it, and paste it into the box on ',
        h('a',{href:'#/allin'},'Are my orders all in?'),'. Every product and quantity fills in, here too.')));
      if (lead && window.SSMailWatch && !A.demo) window.SSMailWatch.pull().then(st => { if (st && st.added) A.route(); }, () => {});
      return;
    }
    let x = ships().find(s => s.id === id), editing = false;
    v.append(h('a',{class:'small',href:'#/checkin'},'← Other deliveries'));
    if (!x){ v.append(h('div',{class:'card'},'That delivery was not found.')); return; }
    // started from a partial Faire email and the full order page was pasted since: bring in the products that were missing
    if (x.fromArrival && x.partial && window.SSAllIn && window.SSAllIn.linesFor){ const full = window.SSAllIn.linesFor(x.fromArrival) || [];
      if (full.length && !full.some(l => /^t:/.test(l.code))){ const have = new Set(x.lines.map(l => norm(l.code)));
        x.lines = x.lines.filter(l => !(/^t:/i.test(l.code) && !(l.got||0)));
        full.forEach(l => { if (!have.has(norm(l.code))) x.lines.push({id:uid(), code:l.code, t:l.t, a:'', qty:l.qty, cost:null, price:null, got:0, bad:0, quote:'', check:''}); });
        delete x.partial; A.save(); } }
    // fixp2 (p07): a lead, manager or owner is the one who finishes it: no "a manager finishes it", and Receiving one tap away
    const isLead = LEAD.includes(S().tier);
    const ciHead = head(deskWord(), x.ven+(x.ref ? ' · '+x.ref : ''), x.surprise ? 'A box nobody expected: scan each item in it. If one is damaged, tap Mark 1 damaged on its line.'+(isLead ? '' : ' A manager matches it to an order.') : 'Scan each item. If it is damaged, tap Mark 1 damaged on its line.');
    v.append(ciHead, isLead ? h('p',{class:'small cireceiving'}, h('a',{href:'#/shipment/'+x.id},'Open in Receiving (type counts and costs) ›')) : '');
    { const hp = ciHead.querySelector('p'); if (hp) hp.classList.add('teach'); } // p2: Expert opens it with the title's "?" (expert.js)
    const last = h('div',{class:'msg big','aria-live':'assertive'},'Ready to scan');
    const sf = A.scanner.field((code, how) => checkIn(code, how), {style:'font-size:1.3rem'}), scan = sf.input;
    // fixp2 (p07): 30 copies of one book were 30 scans. How many goes in Qty before the scan (or "×30" after it).
    const qty = h('input',{type:'number',min:'1',max:'999',step:'1',inputmode:'numeric',value:'1',class:'ciqty','aria-label':A.words().isBook ? 'How many copies of the next scan' : 'How many of the next scan',style:'width:4.5rem;font-size:1.3rem',
      onkeydown:e => { if (e.key === 'Enter'){ e.preventDefault(); scan.focus(); } }});
    const qtyNow = () => Math.max(1, Math.min(999, Math.round(+qty.value || 1)));
    // the title question sits under the scan row, so the barcode box never moves down under a scanner
    const askSlot = h('div',{class:'ciaskslot'});
    let lastAdd = null; // {id, n}: the last scan, so "×30" typed after it makes that scan 30 copies
    const box = h('div',{class:'list'});
    const so = (code, title) => { const c = norm(code), t = (title || titleOf(c) || '').toLowerCase(); const hits = [];
      custs().forEach(cu => (cu.orders||[]).forEach(o => { if (!OPEN.slice(0,2).includes(o.status)) return; const it = String(o.item||'').toLowerCase();
        if ((c && it.replace(/[\s-]/g,'').toUpperCase().includes(c)) || (t && t.length > 3 && (it.includes(t) || t.includes(it)))) hits.push({cu, o}); })); return hits; };
    // Round 11 (council-backed, 5 of 6 testers): the line said "1 in · 1 damaged" (1 copy or 2?), undo sat next to +1
    // and appeared under the finger. Now: plain words, big buttons with a gap, "− 1" kept at the far end (its space is
    // kept even at 0 so nothing moves), and a running total. Damaged copies are some of the copies counted (got - bad
    // = good, as receive.js and allin.js read it); + damaged on a line with no good copy left counts a new copy.
    const isBk = A.words().isBook, cw = isBk ? 'copy' : 'item', cws = isBk ? 'copies' : 'items', cp = n => n+' '+(n === 1 ? cw : cws); // k11: items, not copies, in any other shop
    // fixw36 (anchor 24, a12): a book that came in matched a saved customer request, and nothing said so. A title word of
    // 4+ letters in a saved request shows who asked (read only; Customer pickup opens on that word).
    const COMMON = /^(book|books|with|from|that|this|your|their|edition|novel|volume|paperback|hardcover|guide|story|stories|series|collection|complete|world|life|about|what|when|where)$/i;
    const reqHint = t => { const ws = [...new Set(String(t || '').match(/[A-Za-z']{4,}/g) || [])].filter(w => !COMMON.test(w)); if (!ws.length) return null;
      const has = (x, w) => new RegExp('\\b'+w.replace(/'/g, '.?')+'\\b', 'i').test(String(x.text || ''));
      const w = ws.find(w => savedReqs().some(x => has(x, w))); if (!w) return null;
      const L = savedReqs().filter(x => has(x, w)), who = [...new Set(L.map(x => (x.name || 'a customer').split(' ')[0]))].join(', ');
      return h('p',{class:'small cireq',role:'note'}, (L.length === 1 ? '1 saved request mentions' : L.length+' saved requests mention')+' "'+w+'": '+who+'. ',
        h('a',{href:'#/pickup',onclick:() => { A.pickupFind = w; }}, 'Let '+(L.length === 1 && L[0].name ? L[0].name.split(' ')[0] : 'them')+' know it\'s here ›')); };
    const plain = l => { const got = l.got||0, bad = Math.min(l.bad||0, got), good = got - bad;
      const s = !got ? 'No '+cws+' counted yet' : cp(got)+': '+(!bad ? (got === 1 ? 'good' : good+' good') : !good ? (got === 1 ? 'damaged' : bad+' damaged') : good+' good, '+bad+' damaged');
      return s+(l.qty ? ' · the slip says '+l.qty : ''); };
    const totals = () => { const c = x.lines.reduce((a,l) => a + (l.got||0), 0), n = x.lines.filter(l => l.got).length, b = x.lines.reduce((a,l) => a + Math.min(l.bad||0, l.got||0), 0); return {c, n, b}; };
    const sofar = h('p',{class:'small','aria-live':'polite',style:'margin:0 0 .5rem'});
    // A sync from the server can swap in fresh copies of this delivery; a tap always changes the one in the app's state now
    // (round 11: a +1 was lost on a fast reload).
    const fresh = () => { x = ships().find(s => s.id === id) || x; };
    const lineOf = l => x.lines.find(y => y === l) || x.lines.find(y => l.id ? y.id === l.id : norm(y.code) === norm(l.code)) || l;
    // fixw41: a count changed on a shipment already checked in keeps a record for the owner (receive.js A.shipFix)
    const counts = () => x.status === 'done' && A.shipFix ? new Map(x.lines.map(l => [l, [l.got||0, l.bad||0]])) : null;
    const logFix = was => { if (!was) return; const L = [];
      x.lines.forEach(l => { const [g, b] = was.get(l) || [0, 0];
        if ((l.got||0) !== g) L.push(A.shipFix.add(x, l, 'got', g, l.got||0, x.claimBy));
        if ((l.bad||0) !== b) L.push(A.shipFix.add(x, l, 'bad', b, l.bad||0, x.claimBy)); });
      if (L.length){ A.save(); A.shipFix.toast(x, L, () => draw()); } };
    const tap = (l, fn) => { fresh(); pend = null; const was = counts(), ln = lineOf(l); fn(ln); logFix(was); A.save(); draw(); return ln; };
    // Dec 27 anchor 12 (a12): a title saved only on change, and that redraw replaced the next box being tapped, so the
    // second title went nowhere. Now each key saves it (no redraw), Done saves every open box, and the line says saved ✓.
    const titleText = t => h('span',{class:'cititle',style:'display:flex;align-items:center;min-height:48px;padding:0 .85rem;border:1px solid transparent;font-weight:600'}, t);
    const keepTitle = (l, lk, inp) => { const t = inp.value.trim(); fresh(); const ln = lineOf(l); if ((ln.t || '') === t) return ln; ln.t = t; A.save();
      if (t) titleSaved.add(lk); const lab = inp.closest('label'), cl = lab && lab.querySelector('.cilab'), ok = cl && cl.querySelector('.cisaved');
      if (cl && t && !ok) cl.append(savedMark()); else if (ok && !t) ok.remove(); return ln; };
    // on the label's own line, so nothing moves under a finger when it shows
    const savedMark = () => h('span',{class:'cisaved',style:'color:var(--pine);margin-left:.4rem'},'saved ✓');
    // fixw35 (anchor 23, a12): a barcode typed or scanned into a title box (+ Enter) is one more copy, not a title
    const codeLike = t => /^(?:\d{8,14}|\d{9}[\dXx])$/.test(String(t || '').replace(/[\s-]/g, ''));
    const titleBox = (l, lk) => { const inp = h('input',{type:'text',value:l.t || '',placeholder:isBk ? 'Type the title' : 'Type its name',autocomplete:'off','data-lk':lk,
      oninput:() => { titleTyping.add(lk); keepTitle(l, lk, inp); },
      onkeydown:e => { if (e.key === 'Enter'){ e.preventDefault(); if (codeLike(inp.value)){ const c = inp.value; inp.value = ''; keepTitle(l, lk, inp); titleTyping.delete(lk); return checkIn(c); } inp.blur(); } },
      // leaving the box shows the title as text in the same place; only this box changes, so a tap elsewhere still lands
      // (a redraw removing the box also blurs it: then it stays a box in the new screen, so the typing can go on)
      onblur:() => { keepTitle(l, lk, inp); setTimeout(() => { const ln = lineOf(l); if (ln.t && inp.isConnected && document.activeElement !== inp){ titleTyping.delete(lk); inp.replaceWith(titleText(ln.t)); } }, 0); }});
      return inp; };
    const keepAllTitles = () => box.querySelectorAll('input[data-lk]').forEach(inp => { const ln = x.lines.find(y => x.id+'|'+(y.id || norm(y.code)) === inp.dataset.lk); if (ln) keepTitle(ln, inp.dataset.lk, inp); });
    const tb = 'min-height:48px;min-width:4rem;padding:.8rem .9rem;font-size:1.05rem;white-space:nowrap;touch-action:manipulation';
    // Dec 27 (a12): a slip line with only a barcode shows its title when Inventory or the Shopify catalog knows the code
    const named0 = l => { const lk = x.id+'|'+(l.id || norm(l.code)); if (l.t || !l.code || looked.has(lk) || /^t:/i.test(l.code)) return; looked.add(lk);
      const t = titleOf(l.code); if (t){ l.t = t; return; }
      if (A.scanner && A.scanner.lookup) A.scanner.lookup(l.code).then(r => { const ln = lineOf(l); if (r && r.title && !ln.t && (r.from === 'inventory' || r.from === 'shopify')){ ln.t = r.title; A.save(); draw(); } }).catch(() => {}); };
    let boxRedraw = null; // set once the box line is made (below)
    const draw = () => { fresh(); x.lines.forEach(named0); const t = totals(), locked = x.desk && !editing;
      sofar.textContent = 'So far: '+cp(t.c)+' on '+t.n+' line'+(t.n === 1 ? '' : 's')+(t.b ? ' ('+t.b+' damaged)' : '');
      box.replaceChildren(...x.lines.map(l => { const short = (l.qty||0) - (l.got||0), nm = l.t || l.code || 'this item';
      // No title found (lookup down or an odd barcode): ask for the title on the cover, so the line means something to a
      // person and the + damaged next to it is clearly for that book (rounds 2 to 8: "only barcodes, which one is it?").
      // Dec 27 anchor 9 (a12): once the title was typed the box went away and the buttons moved up, so + damaged hit the
      // line above. A line that asked for its title keeps the same shape: the title shows as text where the box was.
      const lk = x.id+'|'+(l.id || norm(l.code));
      if (!l.t) titleShown.add(lk);
      // fixw35 (anchor 23, a12): while "Title from the cover?" is open under the scan line, the row has no second title box
      const asking = !l.t && titleAsk && titleAsk.id === l.id && titleAsk.el.isConnected;
      const named = l.t && !titleShown.has(lk) ? h('b',null, l.t) : asking ? h('div',null, h('b',null,'Barcode '+(l.code || '?'))) : h('div',null, h('b',null,'Barcode '+(l.code || '?')),
        // Dec 27 anchor 14 (a12): a bare barcode and "Title on the cover" read as an error. It says what this is.
        h('label',{class:'f small'}, h('span',{class:'cilab'}, (/^97[89]/.test(l.code || '') ? 'New book' : 'New item')+(isBk ? ': type the title from the cover (optional)' : ': type its name (optional)'), titleSaved.has(lk) && l.t ? savedMark() : null),
          l.t && !titleTyping.has(lk) ? titleText(l.t) : titleBox(l, lk)));
      return h('div',{class:'item'}, named, l.t && l.code && !titleShown.has(lk) ? h('div',{class:'small muted'},'Barcode '+l.code) : null, h('div',{class:'cicount'}, plain(l)),
        x.surprise ? null : short > 0 && x.desk ? h('span',{class:'chip amber'}, short+' short') : short < 0 ? h('span',{class:'chip amber'}, (-short)+' extra') : l.qty && !short ? h('span',{class:'chip calm'},'All here') : null,
        locked ? null : h('div',{class:'cibtns',style:'display:flex;gap:.75rem;align-items:center;flex-wrap:wrap;margin-top:.4rem'},
          h('button',{class:'btn quiet ciplus',type:'button',style:tb,'aria-label':'One more '+(isBk ? 'copy of ' : '')+nm,onclick:()=>{ tap(l, ln => { ln.got = (ln.got||0) + 1; boxAdd(1); }); }},'+1'),
          h('button',{class:'btn quiet cibad',type:'button',style:tb.replace('.8rem .9rem;font-size:1.05rem', '.8rem .6rem;font-size:1rem'),'aria-label':'One '+(isBk ? 'copy of ' : '')+nm+' is damaged',onclick:()=>{ const ln = tap(l, ln => { if ((ln.bad||0) >= (ln.got||0)){ ln.got = (ln.got||0) + 1; boxAdd(1); } ln.bad = Math.min((ln.bad||0) + 1, ln.got); });
            toast(plain(ln)+'. Set the damaged one aside for the manager.'); }},'Mark 1 damaged'), // anchor 18 (a12): "+ damaged" read as adding a copy
          // the far end, quieter, and there (hidden) even at 0 so the buttons never move under a finger
          // fixp3 (p07): a line not on the slip at 0 copies (a mistyped barcode) says Remove in that same place
          !(l.got||0) && !(l.qty||0) ? h('button',{class:'linkbtn ciremove',type:'button',style:'margin-left:auto;min-width:3rem;font-size:1.05rem;white-space:nowrap;touch-action:manipulation',
            'aria-label':'Remove '+nm+' from this delivery',onclick:()=>{ fresh(); pend = null; const ln = lineOf(l), i = x.lines.indexOf(ln); if (i < 0) return;
              x.lines.splice(i, 1); if (titleAsk && titleAsk.id === ln.id){ askSlot.replaceChildren(); titleAsk = null; } A.save(); draw(); toast('Removed '+(ln.t || 'barcode '+ln.code)+'.'); scan.focus(); }},'Remove') :
          h('button',{class:'linkbtn ciminus',type:'button',style:'margin-left:auto;min-width:3rem;font-size:1.05rem;white-space:nowrap;touch-action:manipulation'+((l.got||0) > 0 ? '' : ';visibility:hidden'),'aria-hidden':(l.got||0) > 0 ? null : 'true',tabindex:(l.got||0) > 0 ? null : '-1',
            'aria-label':'Take one '+(isBk ? 'copy of ' : '')+nm+' off the count',onclick:()=>{ tap(l, ln => { if ((ln.got||0) > 0) boxAdd(-1); ln.got = Math.max(0, (ln.got||0) - 1); if ((ln.bad||0) > ln.got) ln.bad = ln.got; }); }},'− 1')),
        !locked && l.bad ? h('div',{class:'row'}, h('button',{class:'btn quiet sm',type:'button',onclick:e=>damagePhoto(l, e.currentTarget)},'📸 Photo of damage')) : null,
        (l.badPhotos||[]).length || (!locked && l.bad) ? h('p',{class:'small muted ciphotos'}, photoSay(l)) : null, reqHint(l.t)); }));
      drawDone(); if (boxRedraw) boxRedraw(); };
    // Dec 27 (a12): "Box 2: 1 · total 3", so what is in this box and the whole delivery read apart (a count only)
    const boxAdd = k => { if (!x.surprise || (+x.boxes || 0) < 2) return; const on = String(Math.min(+x.boxOn || 1, +x.boxes)), g = x.boxGot = x.boxGot || {}; g[on] = Math.max(0, (g[on] || 0) + k); };
    // Damage photos go to this device's photo store (with the receipts), and the line keeps their ids for the vendor claim.
    // Anchor 20 (a12): the save redrew the whole list, so the next tap (Done checking in) went nowhere and the page jumped.
    // Now only the photo line changes (its place is kept from the start), and Done waits for a save still going ("Saving…").
    const photoSay = l => { const n = (l.badPhotos || []).length; return n ? '📸 '+n+' damage photo'+(n > 1 ? 's' : '')+' for the vendor claim' : 'No photo yet.'; };
    let photoWait = null;
    async function damagePhoto(l, btn){ const d = await A.scanner.photo({max:1400}); if (!d) return;
      const pid = uid(), run = (async () => { if (!A.photos) throw 0; await A.photos.put(pid, d); })(), mine = photoWait = run.catch(() => {});
      try { await run; } catch(e){ return toast('The photo could not be saved on this device'); } finally { if (photoWait === mine) photoWait = null; }
      fresh(); const ln = lineOf(l); (ln.badPhotos = ln.badPhotos || []).push(pid); A.save();
      const row = btn && btn.closest('.row'), say = row && row.nextElementSibling;
      if (say && say.classList.contains('ciphotos')) say.textContent = photoSay(ln); else if (btn && btn.isConnected) draw();
      toast('Photo saved for the claim'); }
    // Done while a photo is still saving: the button says "Saving…" and finishes once it is kept
    const doneTap = go => async e => { const b = e && e.currentTarget; if (!photoWait) return go();
      if (b){ b.disabled = true; b.textContent = 'Saving…'; } await photoWait; go(); };
    // fixp2 (p07): the title question comes only when no list knows the book (the store's lists, then the book lists)
    const askFor = (ln0, down) => { const rowBox = document.activeElement && document.activeElement.matches && document.activeElement.matches('main input[data-lk]');
      if (rowBox || x.skipT) return askSlot.replaceChildren();
      const more = x.lines.some(y => y !== ln0 && !y.t), inp = h('input',{type:'text',placeholder:isBk ? 'Type the title' : 'Type its name','aria-label':isBk ? 'Title from the cover' : 'Name of the item',autocomplete:'off'});
      const close = () => { askSlot.replaceChildren(); titleAsk = null; };
      const keep = () => { const t = inp.value.trim(); if (!t){ inp.focus(); return toast(isBk ? 'Type the title, or tap Skip.' : 'Type its name, or tap Skip.'); }
        if (codeLike(t)){ close(); checkIn(t); return scan.focus(); } fresh(); const ln = lineOf(ln0); ln.t = t; A.save(); close(); last.firstChild.textContent = '✓ '+t+' · '+(ln.got || 1); draw(); scan.focus(); };
      inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); keep(); } });
      const ask = h('div',{class:'titleask',style:'margin-top:.5rem'}, h('label',{class:'f small'}, (down ? (isBk ? 'Couldn\'t look it up: no internet to the book list. ' : '') : /^97[89]/.test(ln0.code || '') ? 'Not found in the book lists. ' : '')+(isBk ? 'Title from the cover?' : 'What is it?'), inp),
        h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:keep},isBk ? 'Save title' : 'Save name'), h('button',{class:'btn quiet sm',type:'button',onclick:() => { close(); draw(); scan.focus(); }},'Skip'),
          more ? h('button',{class:'btn quiet sm skipall',type:'button',onclick:() => { fresh(); x.skipT = true; A.save(); close(); draw(); scan.focus(); toast('No more title questions for this box. The barcodes are kept.'); }},isBk ? 'Skip titles for this box' : 'Skip names for this box') : null));
      askSlot.replaceChildren(ask); titleAsk = {id:ln0.id, el:ask}; draw(); };
    const findTitle = ln0 => { const lid = ln0.id, code = ln0.code, S0 = A.scanner;
      askSlot.replaceChildren(h('p',{class:'small muted'},'Looking up the title…'));
      Promise.resolve(S0.bookTitle ? S0.bookTitle(code) : S0.lookup ? S0.lookup(code) : null).catch(() => null).then(r => { fresh(); const ln = x.lines.find(y => y.id === lid);
        if (!askSlot.isConnected || !ln) return;
        if (ln.t || (r && r.title)){ if (!ln.t){ ln.t = r.title; if (!ln.a && r.author) ln.a = r.author; A.save();
            if (last.firstChild && lastAdd && lastAdd.id === lid) last.firstChild.textContent = last.firstChild.textContent.replace(code, r.title); draw(); }
          if (!(titleAsk && titleAsk.el.isConnected)) askSlot.replaceChildren(); return; }
        askFor(ln, r && r.down); }); };
    function checkIn(raw, how){ const back = () => { if (how !== 'camera') scan.focus(); };
      // "×30" (or x30, *30) right after a scan: that scan was 30 copies
      const mul = /^[X×*]\s*(\d{1,3})$/.exec(String(raw || '').trim().toUpperCase());
      if (mul){ fresh(); const ln = lastAdd && x.lines.find(y => y.id === lastAdd.id), want = +mul[1];
        if (!ln || !want) return toast('Scan the item first, then type ×'+(want || 30)+' for that many'+(A.words().isBook ? ' copies.' : '.'));
        const was = counts(), k = want - lastAdd.n; ln.got = Math.max(0, (ln.got||0) + k); if ((ln.bad||0) > ln.got) ln.bad = ln.got; boxAdd(k); lastAdd.n = want; logFix(was); A.save();
        last.replaceChildren(document.createTextNode('✓ '+(ln.t || ln.code)+' · '+ln.got+(ln.qty ? ' of '+ln.qty : '')));
        draw(); return back(); }
      const code = norm(raw); if (!code) return; const n = qtyNow(); qty.value = '1'; fresh(); editing = true; pend = null; const was = counts();
      let l = x.lines.find(y => norm(y.code) === code), isNew = false;
      if (!l){ isNew = true; l = {id:uid(), code, t:titleOf(code) || '', a:'', qty:0, cost:null, price:null, got:0, bad:0, quote:'', check:'Not on the order'}; x.lines.push(l); }
      // In a box with no slip, the one just scanned goes to the top, next to its + damaged (it used to sit at the bottom).
      if (x.surprise && x.lines[0] !== l){ x.lines.splice(x.lines.indexOf(l), 1); x.lines.unshift(l); }
      l.got = (l.got||0) + n; boxAdd(n); lastAdd = {id:l.id, n}; if (x.status === 'ordered') x.status = 'arrived'; logFix(was); A.save();
      const hits = so(code, l.t);
      last.replaceChildren(document.createTextNode((x.surprise ? '✓ ' : !l.qty ? '⚠ Not on the slip: ' : l.got > l.qty ? '⚠ Extra: ' : '✓ ')+(l.t || code)+' · '+l.got+(l.qty ? ' of '+l.qty : '')));
      last.className = 'msg big'+(!x.surprise && (!l.qty || l.got > l.qty) ? ' err' : '');
      // fixw35 (anchor 23, a12): a short flash for every count, so two quick scans show as two
      if (last.animate) last.animate([{outline:'3px solid var(--pine)'}, {outline:'3px solid transparent'}], {duration:400});
      // w29 (a12): an unknown barcode showed only its number: the title from the cover, or Skip (fixp2: after the lookup).
      // fixw34 (anchor 22, a12): every new book asked again. From the second one, "Skip titles for this box" stops it.
      if (isNew && !l.t && !x.skipT) findTitle(l);
      if (hits.length){ const {cu, o} = hits[0];
        last.append(h('div',{style:'margin-top:.5rem'}, h('b',null,'Special order for '+cu.n+'. '), 'Put it on the hold shelf. ',
          h('button',{class:'btn sm',type:'button',onclick:()=>{ o.status = 'Arrived'; (o.when = o.when || {}).Arrived = isoDay(new Date()); o.arrivedAt = new Date().toISOString(); A.save(); if (A.pushOut) A.pushOut('pickup', 'A special order arrived', (l.t || 'A book')+' is on the hold shelf.', '#/pickup'); toast('On hold for '+cu.n+(cu.phone ? '. Call or text '+cu.phone : '')); }},'On the hold shelf'))); }
      draw(); back(); }
    // Done: a box with nothing counted asks first, in the page (round 11: Done took 0 items without a word), and after
    // Done the screen says what was saved and how to change it (it said "Checked in ✓ (tap to redo)").
    // fixw37 (anchor 25, a12): on a phone Done checking in was two screens down. It rides along at the bottom (stickybar),
    // with Next box beside it while boxes are left.
    const doneBox = h('div',{class:'cidone stickybar'});
    // fixp3 (p07): "Done anyway" took 3 taps. A title lookup finishing (or any redraw) drew the plain bar over the
    // question, so the tap after it asked again. The open question stays through redraws until a tap answers it.
    let pend = null;
    // fixp3 (p07): lines at 0 copies that are not on the slip (a mistyped barcode) go when it is done
    function finish(){ fresh(); pend = null; x.lines = x.lines.filter(l => l.got || l.qty || l.bad); if (x.status === 'ordered') x.status = 'arrived'; x.desk = {at:new Date().toISOString(), by:A.me()}; editing = false; A.save();
      const short = x.lines.reduce((a,l) => a + Math.max(0, (l.qty||0) - (l.got||0)), 0), bad = x.lines.reduce((a,l) => a + Math.min(l.bad||0, l.got||0), 0);
      // w28 (a12): a box nobody expected says who it was from and what to do with the slip
      const c = totals().c, from = x.surprise && x.ven && x.ven !== 'Box with no order yet' ? ' from '+x.ven : '';
      // fixp11 (p26): books for a customer's series hold or "Tell them when it's in". A manager sees who below; anyone
      // else gets a count (no names) and the managers get a note once.
      const mgrNow = ['manager','owner'].includes(S().tier), forCust = mgrNow ? (A.custArrivedIn ? A.custArrivedIn(x.lines, x.ven) : 0) : (A.custHeldIn ? A.custHeldIn(x.lines) : 0);
      if (forCust && !mgrNow && !x.heldNote && A.ownerAsk){ x.heldNote = forCust; A.save();
        A.ownerAsk('FYI: '+forCust+' of the '+(isBk ? 'books' : 'items')+' checked in'+(x.ven ? ' from '+x.ven : '')+' are held for customers'+(isBk ? ' (series holds)' : '')+'. A manager: put them on the hold shelf and text them. Open the delivery under Check in a delivery to see who.', false, false, {fyi:true, quiet:true}); }
      const heldSay = forCust ? (mgrNow ? forCust+' for customers: see below. ' : (forCust === 1 ? '1 is held for a customer' : forCust+' are held for customers')+': a manager will text them. ') : '';
      toast(x.surprise ? 'Checked in '+c+' item'+(c === 1 ? '' : 's')+from+'. '+(bad ? bad+' damaged, set aside. ' : '')+heldSay+(bossTier() ? 'Keep the packing slip with the invoice.' : 'Set the packing slip aside for the owner.')
        : 'Thanks! Checked in: '+cp(c)+'. '+(short ? short+' short. ' : '')+(bad ? bad+' damaged, set aside. ' : '')+heldSay+(isLead ? 'Finish it below.' : 'A manager will finish it.'));
      if (isLead){ draw(); return (holdSlot.firstChild ? holdSlot : doneBox).scrollIntoView({block:'nearest'}); }
      location.hash = '#/checkin'; }
    // fixp2 (p07): Done at box 2 of 6 said nothing. Boxes after this one, and this one if nothing in it is counted yet.
    const boxesLeft = () => { const n = +x.boxes || 0; if (!x.surprise || n < 2) return 0; const on = Math.min(+x.boxOn || 1, n), cur = (x.boxGot || {})[String(on)] || (on === 1 ? totals().c : 0); return n - on + (cur ? 0 : 1); };
    const doneGo = () => { keepAllTitles(); fresh(); if (!totals().c) return drawDone(true); if (boxesLeft()) return drawDone('boxes'); finish(); };
    // fixp2 (p07): a lead, manager or owner finishes it here (the same as Receiving's Check in shipment)
    const finishCard = () => { if (x.status === 'done') return h('p',{class:'small'}, '✓ Finished. ', h('a',{href:'#/shipment/'+x.id},'See it in Receiving ›'));
      const mgr = ['manager','owner'].includes(S().tier), costs = x.lines.some(l => l.cost > 0), toExp = h('input',{type:'checkbox',checked:true});
      return h('div',{class:'card cifinish'}, h('h2',null,'Finish it'), h('p',{class:'small teach'}, 'This sets the claim date for anything short or damaged, and makes the Shopify file. To type what was ordered or the costs first, open it in Receiving (link at the top).'),
        mgr && costs ? h('label',{class:'checkrow'}, toExp, 'Add this invoice to Expenses (Inventory purchases)') : null,
        h('div',{class:'row'}, big('Finish this delivery', () => { fresh(); if (!A.shipFinish) return toast('Still loading. Try again in a moment.'); A.shipFinish(x, mgr && costs && toExp.checked); toast('Finished'); location.hash = '#/shipment/'+x.id; }))); };
    // fixp11 (p26): who these are for (manager or owner), or how many are held (anyone else, no names)
    const holdSlot = h('div',{class:'ciholds'}); // above the sticky Done bar, so a long list never covers the screen
    const holdBit = () => { if (['manager','owner'].includes(S().tier)) return (A.custArrivalCard && A.custArrivalCard(x.lines)) || '';
      const n = A.custHeldIn ? A.custHeldIn(x.lines) : 0;
      return n ? h('p',{class:'msg small cihold',role:'status'}, (n === 1 ? '1 is held for a customer' : n+' are held for customers')+': a manager will text them. Set '+(n === 1 ? 'it' : 'them')+' aside for the hold shelf.') : ''; };
    // Dec 27 (a12): a long list has Done checking in at the top too
    const topDone = h('div',{class:'cidonetop'});
    function drawDone(ask){ const t = totals(); if (ask === undefined) ask = pend; holdSlot.replaceChildren(x.desk && !editing ? holdBit() : '');
      if ((x.desk && !editing) || (ask === 'boxes' && !boxesLeft()) || (ask === true && t.c)) ask = null; pend = ask || null;
      topDone.replaceChildren(!ask && !(x.desk && !editing) && x.lines.length >= 6 ? h('div',{class:'row'}, big('Done checking in', doneTap(() => { doneGo(); if (doneBox.querySelector('[role=alert]')) doneBox.scrollIntoView({block:'nearest'}); }), 'ghost')) : '');
      const askSay = ask === 'boxes' ? boxesLeft()+' of '+(+x.boxes)+' boxes not scanned. Done anyway?' : 'No '+cws+' counted yet. Finish anyway?';
      // the same question already showing: only its words change, so a finger on its button still lands
      const shown = ask && doneBox.dataset.ask === String(ask) && doneBox.querySelector('[role=alert] p b');
      if (shown){ shown.textContent = askSay; return; }
      doneBox.dataset.ask = ask ? String(ask) : '';
      if (ask) return doneBox.replaceChildren(h('div',{class:'card soft',role:'alert'}, h('p',null, h('b',null, askSay)),
        h('div',{class:'row'}, big(ask === 'boxes' ? 'Done anyway' : 'Finish', ask === 'boxes' ? finish : () => boxesLeft() ? drawDone('boxes') : finish()), big(ask === 'boxes' ? 'Keep scanning' : 'Keep counting', () => { pend = null; drawDone(); scan.focus(); }, 'quiet'))));
      if (x.desk && !editing) return doneBox.replaceChildren(h('div',{class:'card soft'}, h('p',null, h('b',null,'Checked in: '+cp(t.c)+'.'), ' To change it, tap Edit count.'),
        h('div',{class:'row'}, big('Edit count', () => { editing = true; draw(); }, 'quiet'))), isLead ? finishCard() : '');
      const nb = x.surprise && (+x.boxes || 0) > 1 && Math.min(+x.boxOn || 1, +x.boxes) < +x.boxes;
      doneBox.replaceChildren(h('div',{class:'row'}, big('Done checking in', doneTap(doneGo)),
        nb ? h('button',{class:'btn quiet sm nextboxbar',type:'button',onclick:() => { const b = v.querySelector('.boxcount .nextbox'); if (b) b.click(); }},'Next box') : null)); }
    draw();
    const carried = A.scanner.take(); if (carried) checkIn(carried);
    // Who the box is from stays editable (round 7-8: the sender typed before starting was easy to miss or skip). Round 12
    // (4 of 6 bots, council-backed): a second identical "Who is it from?" field read as "it forgot", so once started the
    // sender shows as plain text with a Change button; with no name yet it offers "Add who it's from".
    const fromBox = x.surprise ? h('div',{class:'fromline'}) : null;
    const drawFrom = edit => { if (!fromBox) return; const known = x.ven && x.ven !== 'Box with no order yet';
      if (edit){ const inp = h('input',{type:'text',value:known ? x.ven : '',placeholder:A.words().isBook ? 'e.g. Ingram, Faire, a publisher' : 'e.g. the supplier or store name','aria-label':'Who the box is from',autocomplete:'off'});
        const keep = () => { fresh(); x.ven = inp.value.trim() || 'Box with no order yet'; A.save(); const hd = v.querySelector('h1, h2'); if (hd) hd.textContent = x.ven; drawFrom(false); };
        inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); keep(); } });
        fromBox.replaceChildren(h('label',{class:'f'}, 'Who is it from? (name on the label or packing slip)', inp), h('div',{class:'row'}, big('Save who it\'s from', keep, 'ghost')));
        setTimeout(() => inp.focus(), 30); return; }
      fromBox.replaceChildren(h('p',{class:'fromsaved'}, h('b',null,'From: '), known ? x.ven : 'not written yet', ' ',
        h('button',{class:'btn quiet sm',type:'button',onclick:() => drawFrom(true)}, known ? 'Change' : 'Add who it\'s from'))); };
    drawFrom(false);
    // Dec 27 anchor 14 (a12): a surprise delivery of several boxes had no way to say which box you're on. A count only:
    // nothing is matched to an order here.
    const boxLine = x.surprise ? h('div',{class:'boxcount'}) : null;
    let boxing = false; // taking the box someone is typing in off the page can fire its change again, in the middle of a draw
    const drawBoxes = () => { if (!boxLine || boxing) return; const n = +x.boxes || 0, on = Math.min(+x.boxOn || 1, n || 1);
      const inp = h('input',{type:'number',min:'1',max:'99',inputmode:'numeric',value:n || '',style:'width:5rem','aria-label':'How many boxes?',onchange:() => { fresh(); x.boxes = Math.max(0, Math.min(99, Math.round(+inp.value || 0))); if ((+x.boxOn || 1) > x.boxes) x.boxOn = x.boxes || 1; A.save(); drawBoxes(); }});
      const inBox = ((x.boxGot || {})[String(on)] || 0), all = x.lines.reduce((a, l) => a + (l.got||0), 0);
      boxing = true;
      // fixp3 (p07): typing the box count added this line and pushed the Barcode box down under the next scan. Its place
      // is kept from the start (the same words, hidden), so nothing below it moves.
      const ghost = n < 2, n1 = ghost ? 2 : n, last1 = !ghost && on >= n;
      boxLine.replaceChildren(h('label',{class:'f small'}, 'How many boxes?', inp), h('p',{class:'small boxon',style:ghost ? 'visibility:hidden' : null,'aria-hidden':ghost ? 'true' : null},
        h('b',null,'Box '+on+' of '+n1+'. '), h('span',{class:'boxtally'}, 'Box '+on+': '+inBox+' · total '+all+'. '), last1 ? 'Last box: tap Done checking in when it is empty. ' : 'Empty? Tap Next box. ',
        h('button',{class:'btn quiet sm nextbox',type:'button',style:ghost || last1 ? 'visibility:hidden' : null,tabindex:ghost || last1 ? '-1' : null,'aria-hidden':last1 ? 'true' : null,onclick:() => { if (ghost || last1) return; fresh(); x.boxOn = on + 1; A.save(); drawBoxes(); toast('Box '+x.boxOn+' of '+n+': scan each item in it.'); scan.focus(); }},'Next box')));
      boxing = false;
      if (!doneBox.querySelector('[role=alert]')) drawDone(); };
    drawBoxes(); boxRedraw = drawBoxes;
    // Round 2 (k11): a box with no slip on file had nowhere to say one was missing
    const missingBox = () => { const nm = h('input',{type:'text',maxlength:'120',autocomplete:'off','aria-label':'What is missing'}), n = h('input',{type:'number',min:'1',max:'999',value:'1',inputmode:'numeric',style:'width:4.5rem','aria-label':'How many are missing'});
      return h('details',{class:'small cimissing'}, h('summary',null, h('b',null,'Something is missing')), h('p',{class:'small muted'},'On the packing slip or invoice, but not in the box.'),
        h('div',{class:'row'}, h('label',null,'What ', nm), h('label',null,'How many ', n), h('button',{class:'btn sm',type:'button',onclick:() => { const t = nm.value.trim(), k = Math.round(+n.value) || 0; if (!t || k < 1){ nm.focus(); return toast('Type what is missing and how many.'); }
          fresh(); x.missNoted = true; const ln = x.lines.find(l => String(l.t || '').trim().toLowerCase() === t.toLowerCase());
          if (ln) ln.qty = Math.max(ln.qty || 0, ln.got || 0) + k; else x.lines.push({id:uid(), code:'', t, a:'', qty:k, cost:null, price:null, got:0, bad:0, quote:'', check:''});
          A.save(); nm.value = ''; n.value = '1'; draw(); toast(k + ' missing: ' + t + '. ' + (isLead ? 'Finish the delivery to get the claim text.' : 'The manager sees it.')); }},'Add to the list'))); };
    v.append(h('div',{class:'card'}, fromBox, boxLine, topDone, last,
      h('div',{class:'ciscanrow',style:'display:flex;gap:.5rem;align-items:flex-end'}, h('label',{class:'f',style:'flex:1;min-width:0;margin:0'}, 'Barcode', scan), h('label',{class:'f',style:'margin:0'}, 'Qty', qty)),
      askSlot, h('div',{class:'row'}, sf.cam), sf.box,
      x.surprise ? null : h('div',{class:'row'}, big('Everything on the slip is here', () => { fresh(); const was = counts(); x.lines.forEach(l => l.got = Math.max(l.got||0, l.qty||0)); logFix(was); if (x.status === 'ordered') x.status = 'arrived'; A.save(); draw(); }, 'ghost')),
      // k11 (Jan 1 2027): nothing on this screen said what to do when the slip lists more than came
      x.surprise && !isBk ? missingBox() : x.surprise ? null : h('p',{class:'small cimissing'}, h('b',null,'Something missing? '), 'Count only what came. Done shows what is short. ', isLead ? h('a',{href:'#/shipment/'+x.id}, 'Type the counts ›') : 'The manager sees it.')),
      h('div',{class:'card'}, sofar, box),
      holdSlot, doneBox,
      tip(x.surprise ? (isLead ? 'A box nobody expected: keep the packing slip with it. Damaged items go in the back.' : 'A box nobody expected: keep it all aside, together with the packing slip, until a manager matches it to an order. Damaged items go in the back.')
        : 'Shelve what came in. Damaged items go in the back for the manager to send back.'));
    // a redraw while a title is typed puts the person back in that box (shell.js): the scan box doesn't take it away
    setTimeout(() => { const a = document.activeElement; if (!(a && a.matches && a.matches('main input[data-lk]'))) scan.focus(); }, 50);
  }

  // ---------- we're out of ----------
  function out(v){
    v.append(head(deskHd(), A.noCounter() ? 'Supplies are low' : 'We\'re out of…', A.noCounter() ? 'Type what it is, like glass cleaner. Tap Out or Running low.' : A.words().isBook ? 'Scan it or type the title. Tap Out or Running low.' : 'Scan it or type the name. Tap Out or Running low.'));
    const code = h('input',{type:'text',autocomplete:'off',placeholder:'Scan, or type a title','aria-label':'Item',style:'font-size:1.2rem'});
    const found = h('p',{class:'small','aria-live':'polite'});
    // a scan (scanner anywhere on this screen, or the camera) fills the box and shows what it is
    let hit = null;
    const fill = async c => { code.value = c; found.textContent = 'Looking it up…'; const r = await A.scanner.lookup(c); if (code.value !== c) return; hit = r;
      found.textContent = r.title ? A.scanner.label(r)+(r.onhand != null ? ' · '+r.onhand+' on hand' : '') : 'Not in your lists. It is still added by its code.'; };
    A.scanner.listen(code, fill);
    const camBox = h('div',{class:'camwrap'});
    const asked = h('input',{type:'checkbox'});
    const add = kind => { const val = code.value.trim(); if (!val) return toast('Scan or type the item first');
      const c = /^[\dXx -]{8,}$/.test(val) ? norm(val) : '', t = c ? (titleOf(c) || (hit && hit.code === c && hit.title) || '') : val;
      REQ().unshift({id:uid(), site:S().site, at:new Date().toISOString(), by:A.me(), code:c, t, kind, asked:asked.checked, status:'open'});
      if (REQ().length > 300) REQ().length = 300; if (A.lowTick) A.lowTick(t || c); A.save(); code.value = ''; asked.checked = false; toast('Added. Thanks!'); A.route(); };
    code.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); add('out'); } });
    v.append(h('div',{class:'card'}, code, found, A.noCounter() ? null : h('div',{class:'row'}, A.scanner.camButton(fill, camBox, {once:true})), camBox, A.noCounter() ? null : h('label',{class:'checkrow'}, asked, 'A customer asked for it'),
      h('div',{class:'row'}, big('Out', () => add('out')), big('Running low', () => add('low'), 'quiet'))));
    const mine = REQ().filter(r => r.site === S().site && r.status === 'open').slice(0, 15)
      .concat((A.askedSupplies ? A.askedSupplies() : []).slice(-15).map(s => ({t:s.item+' (asked at '+(s.unit || 'a house')+(s.status === 'ok' ? ', OK to buy' : '')+')', kind:'low'}))); // round 3 (k08): tapped low at the end of a cleaning
    if (mine.length) v.append(h('div',{class:'card'}, h('h2',null,'Already on the list'), h('ul',null, mine.map(r => h('li',null, (r.t || r.code)+' · '+(r.kind === 'out' ? 'out' : 'low')+(r.asked ? ' · customer asked' : ''))))));
    const carried = A.scanner.take(); if (carried) fill(carried);
    setTimeout(() => code.focus(), 50);
  }

  // managers: the list on Home, with a tap to clear each one
  A.homeHooks.push(v => {
    if (!LEAD.includes(S().tier)) return;
    const open = REQ().filter(r => r.site === S().site && r.status === 'open'); if (!open.length) return;
    v.append(h('div',{class:'card'}, h('h2',null,'Out or running low ('+open.length+')'),
      h('div',{class:'list'}, open.slice(0, 25).map(r => h('div',{class:'item'}, h('b',null, r.t || r.code), h('span',{class:'small muted'}, ' · '+(r.kind === 'out' ? 'Out' : 'Low')+(r.asked ? ' · customer asked' : '')+' · '+r.by+' · '+A.fmtTime(r.at)),
        h('div',{class:'row'}, ['Ordered','Not reordering'].map(t => h('button',{class:'btn quiet sm',type:'button',onclick:()=>{ r.status = t === 'Ordered' ? 'ordered' : 'skip'; r.doneBy = A.me(); r.doneAt = isoDay(new Date()); A.save(); A.route(); }}, t))))))));
  });

  // Round 22 (zv119 dead end, council r35): "Do we have it?" Staff had no screen with our own count (Inventory is
  // lead and up; Title search shows vendors). The store's stock list, read-only: count, section, price. The list
  // can be off, so the answer always says to check the shelf. Council r35: shows only count, section and retail
  // price (never cost or vendor), and nothing can be changed here.
  const wordsOf = t => String(t || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 1 && !/^(the|a|an|of|and|vol|by)$/.test(w));
  A.haveIt = q => { const inv = ((S().inv || {})[S().site]) || [], qw = wordsOf(q), code = String(q || '').replace(/[^0-9xX]/g, '');
    if (!qw.length && code.length < 8) return [];
    if (A.words && !A.words().isBook) qw.forEach((w, i) => { if (/[^s]s$/.test(w) && w.length > 3) qw[i] = w.slice(0, -1); }); // k3 (k10): "booster packs" is a booster pack
    return inv.filter(it => it && it.t).map(it => { if (code.length >= 8 && [it.isbn, it.sku, it.code].some(c => c && String(c).replace(/[^0-9xX]/g, '') === code)) return {it, sc:99};
      const tw = new Set(wordsOf(it.t + ' ' + (it.a || ''))); const hit = qw.filter(w => tw.has(w) || [...tw].some(y => y.length > 3 && y.startsWith(w) && w.length > 3)).length;
      return {it, sc:hit / qw.length}; }).filter(r => r.sc >= 0.6).sort((a, b) => b.sc - a.sc).slice(0, 5).map(r => r.it); };
  // Round 23 (zv123 BLOCKER, zv126, council r37): on a real store the stock list on this device was often empty. Every
  // signed-in member can read Shopify's own stock (shopify_variants, kept by the sync), so ask it first.
  // Round 24 (zv130): an empty Shopify table (not connected yet) answered "Not in our stock list" for everything.
  // Check once that Shopify has any products before trusting a "none found".
  // council r41: a "no" is re-checked after 5 minutes (so a fresh sync shows up), and the newest Shopify update is kept for a stale warning.
  let liveHas = null, liveAt = 0, liveNewest = '';
  const liveReady = async () => { if (liveHas || (liveHas === false && Date.now() - liveAt < 3e5)) return liveHas;
    try { let qq = A.sb.from('shopify_variants').select('variant_id,updated_at'); if (qq.order) qq = qq.order('updated_at', {ascending:false});
      const r = await qq.limit(1); liveHas = !r.error && !!(r.data && r.data.length); liveNewest = liveHas ? r.data[0].updated_at || '' : ''; } catch(e){ liveHas = false; }
    liveAt = Date.now(); return liveHas; };
  A.haveLiveReset = () => { liveHas = null; liveAt = 0; liveNewest = ''; };
  A.haveLiveStale = () => (liveNewest && Date.now() - new Date(liveNewest) > 6 * 36e5 ? liveNewest : '');
  A.haveLive = async q => { if (A.demo || !A.sb || !(await liveReady())) return null; const code = String(q || '').replace(/[^0-9xX]/g, ''), ws = wordsOf(q).filter(w => w.length > 2).slice(0, 4);
    if (!ws.length && code.length < 8) return [];
    const ors = [...(code.length >= 8 ? ['barcode.eq.'+code, 'sku.eq.'+code] : []), ...(ws.length ? ['product_title.ilike.%'+ws.join('%')+'%'] : [])].join(',');
    try { const r = await A.sb.from('shopify_variants').select('product_title,variant_title,product_type,price,available,barcode,sku,updated_at').neq('status', 'ARCHIVED').or(ors).limit(8);
      if (r.error) return null;
      // council r37: an exact ISBN/barcode match first; each row keeps when Shopify last updated it
      const exact = x => code.length >= 8 && [x.barcode, x.sku].some(c => String(c || '').replace(/[^0-9xX]/g, '') === code);
      return (r.data || []).sort((a, b) => exact(b) - exact(a)).map(x => ({t:x.product_title + (x.variant_title && !/default/i.test(x.variant_title) ? ' ('+x.variant_title+')' : ''), cat:x.product_type || '', price:+x.price || 0, have:+x.available || 0, live:true, at:x.updated_at || ''})); } catch(e){ return null; } };
  // "as of 2:05 PM", or the date and a warning when Shopify's numbers are more than 6 hours old
  A.haveAsOf = rows => { const at = rows.map(x => x.at).filter(Boolean).sort().pop(); if (!at) return ''; const d = new Date(at), old = Date.now() - d > 6 * 36e5;
    return old ? ' (last updated '+A.fmtDate(at.slice(0, 10))+' '+A.clockAt(d)+': it may be out of date)' : ' (as of '+A.clockAt(d)+')'; };
  // Store-type words (Dec 24): read each time, so a store that changes its kind gets its own words
  Object.defineProperty(A, 'REG_LOOKUP', {configurable:true, get:() => A.words().isBook ? 'On the register: tap Search at the top, type the title, then tap the book: it shows how many are in stock.'
    : 'On the register: tap Search at the top, type the '+A.words().name+', then tap the '+A.words().thing+': it shows how many are in stock.'});
  A.haveLine = it => it.t+(it.a ? ' · '+it.a : '')+': '+((+it.have || 0) > 0 ? (+it.have)+' in stock' : '0 in stock on the list: check the shelf once')+(it.cat ? ' · '+it.cat : '')+(it.price ? ' · '+A.money(+it.price) : '');
  // Round 3 (k09, k12): a shop with no order screen was told to "take their name and number" with nowhere to write it. What was
  // searched goes with them to the request.
  const takeReq = (q, cap) => A.viewOn('jot') ? h('a',{class:'takereq',href:'#/jot',onclick:() => { A.jotPre = {at:Date.now(), t:q}; }}, cap ? 'We don\'t have it: take a request' : 'take a request') : cap ? 'Take their name and number' : 'take their name and number';
  // due today or tomorrow and only on a list: one tap tells the manager. The name and phone stay on the request.
  A.soonTell = x => { if (!x || x.hold || !x.needBy || A.words().isBook || LEAD.includes(S().tier) || !A.ownerAsk || !A.addDays || x.needBy < isoToday() || x.needBy > A.addDays(isoToday(), 1)) return null;
    if (x.toldMgr) return h('p',{class:'small muted soontold'},'✓ Sent to the manager at '+A.fmtTime(x.toldMgr)+'.');
    const b = h('button',{class:'btn sm soontell',type:'button',onclick:() => { if (!A.ownerAsk((x.needBy === isoToday() ? 'Wanted TODAY: ' : 'Wanted TOMORROW: ')+String(x.text || '').slice(0, 200)+'. Can we do it? The name and phone are on Customer pickup.', true, false, {quiet:true})) return;
      x.toldMgr = new Date().toISOString(); A.save(); b.replaceWith(A.soonTell(x)); toast('Sent. Don\'t promise it until they answer.'); }},'Send it to the manager now'); return b; };
  function haveBox(){
    const w = A.words(), wantOrder = w.dontHave+': order it';
    // w28 (a11): fast typing then Enter read as a scanner, which put the box back to empty. Its own Enter searches (data-scan).
    const q = h('input',{type:'search',autocomplete:'off','data-scan':'',placeholder:w.find,'aria-label':'Do we have it? '+w.find}), out = h('div');
    // fixp3 (p06): the answer is read out whole, steps too, from one line (a screen reader stopped at "…instead:")
    const said = h('p',{class:'sr',role:'status'}), flat = el => [...el.querySelectorAll('p, li')].map(e => (e.parentNode.tagName === 'OL' ? ([...e.parentNode.children].indexOf(e) + 1)+'. ' : '')+e.textContent.trim()).join(' ');
    let seq = 0, timer = null;
    const look = async () => { const t = q.value.trim(), my = ++seq; if (!t){ said.textContent = ''; return out.replaceChildren(); }
      const live = await A.haveLive(t); if (my !== seq) return;
      const r = live && live.length ? live : A.haveIt(t), any = (live && live.length) || ((S().inv || {})[S().site] || []).length || live;
      const src = live && live.length ? 'From the register\'s stock count'+A.haveAsOf(live) : 'From the store\'s stock list';
      out.replaceChildren(!any ? h('div',null, h('p',{class:'small'},'The app can\'t see how many we have yet (the owner can turn that on). Check on '+(A.regSay ? A.regSay() : 'the register')+' instead:'),
          h('ol',{class:'small'}, h('li',null, A.REG_LOOKUP), h('li',null,'Walk to the section and check the shelf.'), h('li',null,'Not there? ', A.viewOn('wantbook') ? h('a',{href:'#/wantbook',onclick:e => { if (A.startWant && q.value.trim()){ e.preventDefault(); A.startWant({ask:q.value.trim(), fromQuick:false}); } }},wantOrder) : takeReq(q.value.trim(), true), '.')))
        : r.length ? h('div',null, h('ul',{class:'list'}, r.map(it => h('li',null, h('b',null,it.t), h('span',{class:'small'}, A.haveLine(it).slice(it.t.length))))),
            h('p',{class:'small muted'}, src+', not a live count: it can be a few copies off. Walk to the section and check the shelf.'+(r.length > 1 ? ' More than one match: ask which edition or volume.' : '')))
        : h('div',null, h('p',{class:'small'},'Not in our stock list. Check the shelf once, then: ', A.viewOn('wantbook') ? h('a',{href:'#/wantbook',onclick:e => { if (A.startWant && q.value.trim()){ e.preventDefault(); A.startWant({ask:q.value.trim(), fromQuick:false}); } }},wantOrder) : takeReq(q.value.trim(), !A.words().isBook), '.'),
            live && A.haveLiveStale() ? h('p',{class:'small warn'},'The register\'s stock list was last updated '+A.fmtDate(A.haveLiveStale().slice(0, 10))+', so it may be out of date. '+A.REG_LOOKUP) : null));
      // fixp11 (p25 #8): once read out, the hidden copy goes, so the steps aren't there twice
      said.textContent = flat(out); clearTimeout(said.t); said.t = setTimeout(() => { said.textContent = ''; }, 5000); };
    q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(look, 300); }); q.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); look(); } });
    if (A.scanner) A.scanner.listen(q, code => { q.value = code; look(); });
    return h('section',{class:'card soft','aria-label':'Do we have it?'}, h('h2',null,'🔎 Do we have it?'), h('label',{class:'f'}, w.find, q), out, said);
  }
  // "Customer wants...": one door at the counter for every kind of ask, so nobody has to pick between five buttons.
  // k04, k08: a food order is made here and a cleaning is a job to book: neither is "not ordered yet"
  const waitKind = () => A.noCounter() ? 'away' : A.words().kind === 'food' ? 'food' : 'shop';
  const WAIT = {shop:['Not ordered yet', 'Not ordered yet: the owner or a manager orders it.', 'Orders waiting to be looked up and ordered, and holds waiting on the shelf. Soonest needed first.'],
    food:['Not made yet', 'Not made yet: we make it. Check the day and the price with them.', 'Orders to make, and holds waiting for pickup. Soonest needed first.'],
    away:['New customer request', 'New customer request: call them, agree the day and the price, then tap Booked.', 'New customer requests. Call them back, soonest needed first.']};
  const WANTS = [['wantbook','📚','A book we don\'t have','Look it up, see how fast it can come, take their name.'],
    ['away/refund','↩️','A refund or return','Checks what you can do on your own, and tells the owner.'],
    ['jot/hold','🗂️','Hold something we have','On our shelf, kept behind the counter until a date. Not an order.'],
    ['jot','✍️','Just jot it down','A title or idea to sort out later. Takes ten seconds.'],
    ['out','📝','We ran out of something','It sold out or is running low. A manager reorders it.'],
    ['custvoice','🗣️','A question, idea or complaint','Write it down so the owner hears it.']];
  const digits = t => String(t || '').replace(/\D/g, '').slice(-10);
  // Round 42 (zv199; zv193, zv195; council r88): a hold of one book and an order of another for the same customer was
  // flagged "Possible duplicate", inviting a delete of the real hold. Same customer AND a title alike (or no title).
  const DUPSTOP = new Set('a an and the of for to in on hold held order ordered get got wants want please copy copies new book books novel vol volume set series edition paperback hardcover'.split(' '));
  const titleKey = (t, name) => { const nm = new Set(String(name || '').toLowerCase().split(/\s+/));
    return String(t || '').toLowerCase().split(':')[0].replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w && !DUPSTOP.has(w) && !nm.has(w) && !/^\d{3,}$/.test(w)).join(' '); };
  const near = (a, b) => { if (Math.abs(a.length - b.length) > 2) return false; const d = Array.from({length:b.length + 1}, (_, j) => j);
    for (let i = 1; i <= a.length; i++){ let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++){ const t = d[j]; d[j] = Math.min(d[j] + 1, d[j-1] + 1, p + (a[i-1] === b[j-1] ? 0 : 1)); p = t; } } return d[b.length] <= 2; };
  // Round 48 (zv225, council r102): "spy x family 12" and "13" were flagged as the same book. Different volume numbers
  // with the rest of the title the same are different books ("12" = "012"; years and "x2" are not volumes).
  const volsOf = t => (String(t || '').match(/(?<![\d.])\b\d{1,3}\b(?![\d.])/g) || []).map(Number);
  const restOf = (t, name) => titleKey(String(t || '').replace(/(?<![\d.])\b\d{1,3}\b(?![\d.])/g, ' '), name);
  // Round 49 (zv227, council r103): "jjk9" is volume 9 when another title has "jjk 7"; "v9", "vol9", "#9" always.
  // Other glued letters+digits ("x2", "mp3") stay as they are.
  const glue = (t, other) => String(t || '').replace(/\b(v|vol|volume|no)\.?(\d{1,3})\s*$/i, '$1 $2').replace(/\b([a-z]{2,})(\d{1,3})\s*$/i, (m, w, d) =>
    new RegExp('\\b' + w + '\\s+\\d', 'i').test(String(other || '')) ? w + ' ' + d : m);
  A.titlesAlike = (x0, y0) => { const x = {...x0, text:glue(x0.text, y0.text)}, y = {...y0, text:glue(y0.text, x0.text)};
    const a = titleKey(x.text, x.name), b = titleKey(y.text, y.name); if (!a || !b) return true;
    const va = volsOf(x.text), vb = volsOf(y.text);
    if (va.length && vb.length && !va.some(n => vb.includes(n)) && restOf(x.text, x.name) === restOf(y.text, y.name)) return false;
    if (a === b || a.includes(b) || b.includes(a) || near(a, b)) return true;
    const wb = new Set(b.split(' ')); return a.split(' ').some(w => w.length >= 4 && wb.has(w)); };
  const custMatch = (x, y) => y !== x && y.id !== x.id && y.site === x.site && y.status === 'new' &&
    ((digits(x.contact).length >= 7 && digits(y.contact) === digits(x.contact)) || (x.name && y.name && String(x.name).trim().toLowerCase() === String(y.name).trim().toLowerCase()));
  const allWants = () => (S().wants && S().wants.list) || [];
  // council r89: one way to show a request's title: a hold reads "Hold: Babel" (older records saved "Hold Babel")
  A.reqTitle = y => y.hold ? 'Hold: ' + String(y.text || '').replace(/^hold\s+(?=\S)/i, '') : String(y.text || '');
  A.sameCustomer = x => allWants().filter(y => custMatch(x, y) && !(x.notDup || []).includes(y.id) && A.titlesAlike(x, y));
  // Round 45 (zv213, zv208; council r94): the duplicate was only named after Save, in a toast that faded. While the
  // name or phone and the words are typed, a line that stays says what this customer already has, before saving.
  A.dupHint = (box, get) => {
    const out = h('p',{class:'msg warn duphint',role:'status',hidden:true});
    let t = null;
    const check = () => { const [text, name, contact] = get(); const x = {id:'_new', text, name, contact, site:S().site, status:'new'};
      const tw = (String(text || '').trim().length >= 4 && (String(name || '').trim() || digits(contact).length >= 7)) ? A.sameCustomer(x) : [];
      if (!tw.length){ const hd = String(text || '').trim().length >= 4 ? A.heldElse(x) : [];
        if (hd.length){ out.replaceChildren('⚠️ ', h('b',null, A.heldSay(hd)), ' Hold another copy only if we have one.'); out.hidden = false; return; }
        out.hidden = true; out.textContent = ''; return; }
      const y = tw[0], who = y.name || name || 'This customer';
      out.replaceChildren('⚠️ ', h('b',null, who+' already has '+A.reqTitle(y)), ' ('+(y.hold ? 'on hold' : 'not ordered yet')+')'+(tw.length > 1 ? ' +'+(tw.length - 1)+' more' : '')+'. Same one? ',
        h('a',{href:'#/pickup'}, tw.length > 1 ? 'See them on Customer pickup ›' : 'See it on Customer pickup ›'));
      out.hidden = false; };
    box.addEventListener('input', () => { clearTimeout(t); t = setTimeout(check, 250); });
    setTimeout(check, 0);
    return out; };
  // fixp1 (p02): a second customer got a hold on the same last copy with no word. Active holds of a title alike, for
  // someone else (same customer = custMatch above, never a first name alone).
  const isoToday = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  A.heldElse = x => { if (!titleKey(x.text, x.name)) return [];
    return allWants().filter(y => y.hold && y.status === 'new' && y.site === S().site && y !== x && y.id !== x.id && (!y.holdUntil || y.holdUntil >= isoToday()) && titleKey(y.text, y.name)
      && !((digits(x.contact).length >= 7 && digits(y.contact) === digits(x.contact)) || (x.name && y.name && String(x.name).trim().toLowerCase() === String(y.name).trim().toLowerCase())) && A.titlesAlike(x, y)); };
  A.heldSay = L => 'Already held for '+(L[0].name || 'another customer')+(L[0].holdUntil ? ' until '+new Date(L[0].holdUntil+'T12:00:00').toLocaleDateString(undefined, {month:'short', day:'numeric'}) : '')+' ('+A.reqTitle(L[0]).replace(/^Hold: /, '')+')'+(L.length > 1 ? ' +'+(L.length - 1)+' more' : '')+'.';
  // the same customer's other requests (different books): a calm line, not a warning
  A.alsoForCustomer = x => allWants().filter(y => custMatch(x, y) && !A.titlesAlike(x, y));
  // Round 23 (zv125): one with money on it or a hold is listed even with no name, so it can be found and fixed.
  const savedReqs = () => ((S().wants && S().wants.list) || []).filter(x => x.site === S().site && x.status === 'new' && (x.name || x.contact || +x.paid > 0 || x.hold));
  // fixp13 (p29): a snow day: every hold still on the shelf, and one tap to call or text its customer, with "Told them"
  // kept on the hold (who and when) so the next shift knows. The weather card uses it (shifts.js A.weatherCard); the
  // hold rows on Customer pickup can too (order-list-fixes/lead-p13-hold-contact.patch). Anyone who sees the hold sees its phone.
  A.holdsToday = () => savedReqs().filter(x => x.hold && (!x.holdUntil || x.holdUntil >= isoToday()));
  A.holdContact = (x, text, redraw) => { const ph = String(x.contact || '').replace(/[^\d+]/g, ''), f = String(x.name || 'them').split(' ')[0];
    const ok = !/@/.test(x.contact || '') && ph.replace(/\D/g, '').length >= 7, t = x.told && x.told.at;
    const mark = () => { x.told = {at:new Date().toISOString(), by:A.me()}; A.save(); toast('Marked: '+f+' was told.'); if (redraw) redraw(); };
    return h('span',{class:'row holdcontact'}, ok ? [h('a',{class:'btn ghost sm',href:'tel:'+ph},'Call '+f), h('a',{class:'btn ghost sm',href:'sms:'+ph+(text ? '?&body='+encodeURIComponent(text) : '')},'Text '+f)] : null,
      t ? h('span',{class:'small muted holdtold'}, '✓ Told '+A.fmtTime(t)+' by '+String(x.told.by || 'someone').replace(' (sample)',''))
        : h('button',{class:'btn quiet sm holdtoldbtn',type:'button','aria-label':'Told them: '+(x.name || 'the customer'),onclick:mark},'Told them')); };
  // ---------- booked jobs (Jan 1 2027, k07): found again by name, phone or street ----------
  const bitOf = (x, k) => { const m = new RegExp(k+': ([^·]+)').exec(String(x.text || '')); return m ? m[1].trim() : ''; };
  function bookCal(x){ const addr = bitOf(x, 'Address'), often = bitOf(x, 'How often'), wk = /every (\d|other) ?weeks?|every week|weekly|every month|monthly/i.exec(often);
    const rep = !wk ? '' : /other|2/.test(wk[0]) ? '2' : /4|month/i.test(wk[0]) ? '4' : '1';
    A.calPre = {at:Date.now(), t:(x.name || 'New customer')+(A.suits({only:['cleaning']}) ? ', cleaning' : ', job'), kind:'job', date:x.needBy && x.needBy >= isoToday() ? x.needBy : '', note:[addr, often].filter(Boolean).join(' · ').slice(0, 300), rep}; location.hash = '#/calendar/list'; }
  // round 3 (k05, k07): the house sheet starts from the booking: address, how often, and (managers only) name, phone, price
  const EVERYW = {'1':'Every week', '2':'Every 2 weeks', '4':'Every 4 weeks'};
  function bookHouse(x){ if (!A.makeHouse || !A.suits({only:['cleaning']}) || !A.viewOn('units') || !x.name) return null; const often = bitOf(x, 'How often'), price = /\$\s?\d[\d,]*(?:\.\d\d)?/.exec(bitOf(x, 'Price') || String(x.text || ''));
    const rep = /once a month|every month|monthly/i.test(often) ? 'Once a month' : EVERYW[/other|\b2\b/.test(often) && /week/i.test(often) ? '2' : /\b4\b/.test(often) ? '4' : /weekly|every week/i.test(often) ? '1' : ''] || '';
    const r = A.makeHouse({who:x.name, phone:/@/.test(x.contact || '') ? '' : x.contact, address:bitOf(x, 'Address'), every:rep, price:price ? price[0] : ''}); if (r) x.house = r.name; return r; }
  const bookedReqs = () => ((S().wants && S().wants.list) || []).filter(x => x.site === S().site && x.bookedAt && x.status === 'done').sort((a, b) => a.bookedAt < b.bookedAt ? 1 : -1);
  function bookedCard(t, dg, redraw){ const all = bookedReqs(), L = all.filter(x => !t || [x.name, x.text].some(y => String(y || '').toLowerCase().includes(t)) || (dg.length >= 3 && String(x.contact || '').replace(/\D/g, '').includes(dg)));
    if (!L.length) return null;
    return h('details',{class:'card soft bookedjobs',open:!!t || all.length < 4}, h('summary',null, h('b',null,'Booked ('+L.length+')')),
      h('div',{class:'list'}, L.slice(0, 30).map(x => { const ph = String(x.contact || '').replace(/[^\d+]/g, ''), addr = bitOf(x, 'Address'), often = bitOf(x, 'How often');
        return h('div',{class:'item'}, h('b',null, x.name || 'No name'), !/@/.test(x.contact || '') && ph.length >= 7 ? h('span',{class:'small'},' · ', h('a',{href:'tel:'+ph}, x.contact)) : x.contact ? h('span',{class:'small'},' · '+x.contact) : null,
          h('div',{class:'small'}, [addr, often].filter(Boolean).join(' · ') || x.text), addr || often ? h('div',{class:'small muted'}, x.text) : null,
          h('div',{class:'small muted'}, 'Booked '+A.fmtDate(String(x.bookedAt).slice(0, 10))+(x.bookedBy ? ' by '+String(x.bookedBy).replace(' (sample)', '').split(/[ @]/)[0] : '')),
          h('div',{class:'row'}, LEAD.includes(S().tier) && A.viewOn('calendar') ? h('button',{class:'btn ghost sm',type:'button',onclick:() => bookCal(x)},'Put a visit on the calendar') : null,
            x.house && A.viewOn('units') && (((S().upkeep || {})[S().site] || {}).units || []).includes(x.house) ? h('a',{class:'btn ghost sm',href:'#/units/'+encodeURIComponent(x.house)},'House sheet ›') : null,
            h('button',{class:'linkbtn small',type:'button',onclick:() => { const was = [x.bookedAt, x.bookedBy]; x.status = 'new'; delete x.bookedAt; delete x.bookedBy; A.save(); redraw(); A.undoToast('Back under New jobs to book.', () => { x.status = 'done'; [x.bookedAt, x.bookedBy] = was; A.save(); redraw(); }); }},'Not booked after all'))); }))); }
  const reqLines = (reqs, act) => h('ul',{class:'list'}, reqs.slice(0, 12).map(x => h('li',null, x.hold ? h('span',{class:'chip calm'},'Hold · on our shelf') : null, x.hold ? ' ' : null, h(x.hold ? 'h3' : 'b',x.hold ? {class:'hb inl'} : null, x.hold ? String(x.text || '').replace(/^hold\s+(?=\S)/i, '') : x.text),
    // Round 22 (zv120, council r34): a hold is not an order. Its date is the hold-until date; past it, back to the shelf.
    x.hold && x.holdUntil ? h('span',{class:'chip '+(x.holdUntil < new Date().toISOString().slice(0, 10) ? 'amber' : 'grey')}, (x.holdUntil < new Date().toISOString().slice(0, 10) ? 'Hold ran out ' : 'Hold until ')+A.fmtDate(x.holdUntil)) : null,
    h('span',{class:'small'}, ' · '+[x.name, x.contact].filter(Boolean).join(', ')+(x.said ? ' · they said "'+x.said+'"' : '')+(x.needBy ? ' · needed by '+A.fmtDate(x.needBy) : '')+(x.paid ? ' · $'+(+x.paid).toFixed(2)+' deposit taken' : A.noCounter() ? '' : ' · no deposit')),
    !x.hold && waitKind() === 'food' ? h('span',{class:'chip '+(x.ready ? 'calm' : 'grey')}, x.ready ? 'Ready' : 'Not made yet') : !act && !x.hold && waitKind() !== 'shop' ? h('span',{class:'chip grey'}, WAIT[waitKind()][0]) : null,
    // round 3 (k02, k04): an order made here is not made yet, then ready; the next person at the counter sees which
    act && !x.hold && waitKind() === 'food' ? h('button',{class:'btn ghost sm',type:'button','aria-label':(x.ready ? 'Not ready after all: ' : 'It\'s ready: ')+x.text,onclick:() => { if (x.ready) delete x.ready; else x.ready = new Date().toISOString(); A.save(); act.redraw(); toast(x.ready ? 'Marked ready' : 'Marked not made yet'); }}, x.ready ? 'Not ready after all' : 'It\'s ready') : null,
    x.needBy && new Date(x.needBy+'T23:59') - Date.now() < 4*864e5 ? h('span',{class:'chip amber'}, A.words().isBook || x.hold ? 'needed soon' : x.needBy < isoToday() ? 'past the day they asked for' : x.needBy === isoToday() ? 'due today' : A.addDays && x.needBy === A.addDays(isoToday(), 1) ? 'due tomorrow'+(waitKind() === 'shop' ? ': don\'t promise it yet' : '') : 'needed soon') : null,
    A.sameCustomer && A.sameCustomer(x).length ? h('span',{class:'chip amber'},'Possible duplicate of: '+A.reqTitle(A.sameCustomer(x)[0])+(A.sameCustomer(x).length > 1 ? ' +'+(A.sameCustomer(x).length - 1)+' more' : ''),
      act ? h('button',{class:'linkbtn small',type:'button',onclick:() => { A.sameCustomer(x).forEach(y => { x.notDup = (x.notDup || []).concat(y.id); y.notDup = (y.notDup || []).concat(x.id); }); A.save(); act.redraw(); }},' · Not the same') : null) : null,
    A.soonTell(x),
    act ? reqActions(x, act) : null)));
  // Round 14 re-test (Dec 19, council r5): 3 of 3 new hires were stuck on a saved request: no late deposit, no "it's
  // here", no amount owed. Staff can now add or fix the deposit and hand it over; both can be undone. Ordering it
  // stays with the owner or a manager.
  // council r101: the same fix form, opened straight away, for "Saved by you today"
  A.reqEdit = (x, redraw) => { const b = reqActions(x, {redraw}); const e = b.querySelector('.reqeditbtn'); if (e) e.click(); return b; };
  function reqActions(x, act){
    const money2 = n => A.money(Math.round((+n || 0) * 100) / 100);
    const box = h('div',{class:'reqact'});
    const field = (label, val, save, btn) => { const i = h('input',{type:'number',min:'0',step:'0.01',inputmode:'decimal','aria-label':label,value:val != null ? String(val) : ''});
      box.replaceChildren(h('label',{class:'f'}, label, i), h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:() => save(i.value)}, btn), h('button',{class:'linkbtn',type:'button',onclick:act.redraw},'Cancel')));
      setTimeout(() => i.focus(), 30); };
    // Wave 2 (zv266, council r120): "It's here" on a request nobody ordered took it off the owner's order list with no
    // check. A hold is our own book, so it goes straight on; a request asks first.
    const askFirst = go => x.hold ? go() : box.replaceChildren(h('p',null,h('b',null,'This was never ordered. Is the '+(A.words().isBook ? 'book' : A.words().thing)+' really here?')),
      h('p',{class:'small muted'},'Picked up, it comes off the owner\'s order list.'),
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:go},'Yes, mark picked up anyway'), h('button',{class:'linkbtn',type:'button',onclick:act.redraw},'No, keep it on the list')));
    // Round 19 (zv109, council r27): a duplicate or mistaken request had no way out. Remove keeps it for the owner
    // (marked removed, who and when), with undo; a deposit on it is named first so money isn't lost track of.
    const remove = () => { const was = x.status;
      const other = A.sameCustomer ? A.sameCustomer(x)[0] : null;
      const doIt = () => { Object.assign(x, {status:'removed', removedAt:new Date().toISOString(), removedBy:A.me()}, x.paid ? {depositNote: other && other.paid ? 'deposit kept on the other request' : 'had a deposit marked'} : {}); A.save(); act.redraw();
        A.undoToast('Removed. The owner can still see it was removed.', () => { x.status = was; delete x.removedAt; delete x.removedBy; A.save(); act.redraw(); }); };
      box.replaceChildren(h('p',{class:'small',role:'status'}, h('b',null,'Remove this request? '), x.paid ? 'It has a '+money2(x.paid)+' deposit marked. If it was saved twice, the money was taken once: keep the deposit on the other one.' : 'Use this for a mistake or one saved twice.'),
        h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:doIt}, x.paid && other && other.paid ? 'Remove it: the deposit is on the other one' : 'Remove it'), h('button',{class:'linkbtn',type:'button',onclick:act.redraw},'Keep it'))); };
    if (!(x.name && x.contact)){ const nm = h('input',{type:'text',maxlength:'80','aria-label':'Customer name',value:x.name || ''}), ph = h('input',{type:'tel',maxlength:'120','aria-label':'Phone or email',value:x.contact || ''});
      box.append(h('p',{class:'small'}, h('span',{class:'chip amber'}, 'No '+[!x.name ? 'name' : '', !x.contact ? 'phone' : ''].filter(Boolean).join(' or ')), ' ',
        h('button',{class:'btn sm',type:'button',onclick:() => { box.replaceChildren(h('div',{class:'grid g2'}, h('label',{class:'f'},'Name', nm), h('label',{class:'f'},'Phone or email', ph)),
          h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:() => { const was = {name:x.name, contact:x.contact}; x.name = nm.value.trim(); x.contact = ph.value.trim(); A.save(); act.redraw();
            A.undoToast('Saved: '+[x.name, x.contact].filter(Boolean).join(', ')+'.', () => { Object.assign(x, was); A.save(); act.redraw(); }); }},'Save'), h('button',{class:'linkbtn',type:'button',onclick:act.redraw},'Cancel'))); setTimeout(() => nm.focus(), 30); }}, 'Add name and phone'))); }
    // Round 29 (zv147 "The Hobb", zv150 wrong phone, zv145; council r59): a saved hold or request can be fixed in place:
    // title, name, phone, hold-until. The deposit stays as it is (its own button); every change is kept for the owner
    // (who, when, what it was) and can be undone.
    const edit = toHold => { toHold = toHold === true; const t = h('input',{type:'text',maxlength:'400','aria-label':'Book or item',value:x.text || ''}), nm = h('input',{type:'text',maxlength:'80','aria-label':'Customer name',value:x.name || ''}),
        ph = h('input',{type:'tel',maxlength:'120','aria-label':'Phone or email',value:x.contact || ''}), un = x.hold ? h('input',{type:'date','aria-label':'Hold until',value:x.holdUntil || ''}) : null,
        // Round 50 (zv227, zv231, zv233; council r105): a saved request could not become a full order (Day 4 wants a
        // needed-by date and a deposit). Both can be added here, in the same pass, with the same history and undo.
        nb = x.hold ? null : h('input',{type:'date','aria-label':'Needed by',value:x.needBy || ''}), dp = x.hold || +x.paid > 0 ? null : h('input',{type:'number',min:'0',step:'0.01',inputmode:'decimal','aria-label':'Deposit taken ($)',value:''});
      // fixp1 (p02): a hold saved as a request by mistake becomes a hold here (our copy, behind the counter), with its date
      const max = A.holdDays ? A.holdDays() : 3, lim = A.addDays ? A.addDays(isoToday(), max) : '';
      const mh = x.hold ? null : h('input',{type:'checkbox',class:'mkhold',checked:toHold}), mu = x.hold ? null : h('input',{type:'date','aria-label':'Hold until',value:x.needBy && x.needBy >= isoToday() ? x.needBy : lim}),
        muSay = h('span',{class:'small'}), muBox = mh ? h('label',{class:'f',hidden:!toHold},'Hold until', mu, muSay) : '', nbBox = nb ? h('label',{class:'f',hidden:toHold},'Needed by (makes it a full order)', nb) : '';
      const muCheck = () => { if (!mu) return; const hd = A.heldElse({text:t.value, name:nm.value, contact:ph.value, id:x.id});
        muSay.textContent = (mu.value > lim ? 'Past the store\'s '+max+'-day limit: ask for a deposit, or ask the owner. ' : '')+(hd.length ? A.heldSay(hd)+' Hold another copy only if we have one.' : ''); };
      if (mh){ mh.onchange = () => { muBox.hidden = !mh.checked; if (nbBox) nbBox.hidden = mh.checked; muCheck(); }; mu.oninput = mu.onchange = muCheck; muCheck(); }
      box.replaceChildren(mh ? h('label',{class:'checkrow'}, mh, ' Make this a hold: we have it, it waits behind the counter') : '', h('div',{class:'grid g2 reqedit'}, h('label',{class:'f'}, A.words().isBook ? 'Book or item' : A.noCounter() ? 'What they need' : 'What they want', t), h('label',{class:'f'},'Name', nm), h('label',{class:'f'},'Phone or email', ph), un ? h('label',{class:'f'},'Hold until', un) : '', muBox, nbBox, dp ? h('label',{class:'f'},'Deposit taken ($), after ringing it on the register', dp) : ''),
        x.paid ? h('p',{class:'small muted'}, 'The '+money2(x.paid)+' deposit stays on it.') : '',
        h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:() => {
          if (!t.value.trim()) return toast(A.words().isBook ? 'The book or item can\'t be empty.' : 'Say what they want first.');
          if (x.paid && !nm.value.trim()) return toast('A deposit was taken: keep the customer\'s name on it.');
          const pv = ph.value.trim(); if (pv && !/@/.test(pv) && pv.replace(/\D/g, '').length < 7) return toast('That phone looks short: check the number (at least 7 digits), or type an email.');
          const dv = dp ? Math.round((+dp.value || 0) * 100) / 100 : 0; if (dp && dp.value.trim() && !(dv > 0)) return toast('Type the deposit as an amount, like 10.');
          if (dv > 0 && !nm.value.trim()) return toast('A deposit was taken: keep the customer\'s name on it.');
          const mk = !!(mh && mh.checked);
          if (mk && !nm.value.trim()) return toast('A hold needs the customer\'s name. Add it, then save.');
          if (mk && !ph.value.trim() && !x.noContact) return toast('A hold needs a phone or email, so they can be called. Add it, then save.');
          if (mk && !mu.value) return toast('Pick the hold-until date.');
          const was = {text:x.text, name:x.name, contact:x.contact, holdUntil:x.holdUntil, needBy:x.needBy, paid:x.paid, ...(mk ? {hold:''} : {})};
          const now = {text:t.value.trim(), name:nm.value.trim(), contact:ph.value.trim(), ...(un ? {holdUntil:un.value} : {}), ...(mk ? {hold:true, holdUntil:mu.value, needBy:''} : nb ? {needBy:nb.value} : {}), ...(dv > 0 ? {paid:dv} : {})};
          const changed = Object.keys(now).filter(k => (now[k] || '') !== (was[k] || ''));
          if (!changed.length) return act.redraw();
          Object.assign(x, now); if (x.contact) delete x.noContact; if (changed.includes('contact')){ const dg = /@/.test(x.contact || '') ? 0 : String(x.contact || '').replace(/\s*(?:ext\.?|x)\s*\d+$/i, '').replace(/\D/g, '').length; if (dg && !(dg === 7 || dg === 10 || (dg === 11 && /^\D*1/.test(x.contact)))) x.phoneCheck = true; else delete x.phoneCheck; } // round 31 (zv155): the fix form checks the digits too
          (x.edits = x.edits || []).push({at:new Date().toISOString(), by:A.me(), was:Object.fromEntries(changed.map(k => [k, was[k] || '']))}); A.save(); /* council r106: an older save pop-up for this request closes once it is fixed by hand */ document.querySelectorAll('.toast[data-saveid="' + x.id + '"]').forEach(t => t.remove()); act.redraw();
          // council r59: undo puts back only what this edit changed (a later edit by someone else stays)
          const back = () => { const e = x.edits[x.edits.length - 1]; if (!e) return; Object.assign(x, e.was); x.edits.pop(); A.save(); act.redraw(); };
          A.undoToast((mk ? 'Now a hold until '+A.fmtDate(x.holdUntil)+'. Put it behind the counter with a slip: name, phone, hold-until date. ' : 'Fixed: ')+[x.text, x.name, x.contact].filter(Boolean).join(' · ')+'.', back, 20000); }}, 'Save changes'),
          h('button',{class:'linkbtn',type:'button',onclick:act.redraw},'Cancel')));
      setTimeout(() => (toHold ? mu : t).focus(), 30); };
    if (x.phoneCheck) box.append(h('p',{class:'small'}, h('span',{class:'chip amber'},'Check this number'), ' '+x.contact+' doesn\'t have 7 or 10 digits. ', h('button',{class:'linkbtn',type:'button',onclick:edit},'Fix it')));
    // fixp2 (p06): which one, for screen readers; fixp3: as words hidden inside each button, not an aria-label
    const of = ': '+String(x.text || '').replace(/^hold\s+(?=\S)/i, '')+(x.name ? ', for '+x.name : ''), sr = () => h('span',{class:'sr'}, of);
    box.append(h('p',{class:'small muted'}, x.hold ? 'Behind the counter with a slip (name, phone, hold-until date). Not picked up by then: back on the shelf, and tap Remove.' : WAIT[waitKind()][1]),
      A.noCounter() ? h('div',{class:'row'}, // k08: a cleaning isn't picked up
        h('button',{class:'btn sm bookedbtn',type:'button',onclick:() => { const was = x.status; Object.assign(x, {status:'done', bookedAt:new Date().toISOString(), bookedBy:A.me()}); A.save(); act.redraw();
          // k07 (Jan 1 2027): a booked customer vanished. They stay under Booked here, and the calendar opens filled in.
          // The phone stays on the request: the calendar gets the name, the address and how often.
          const cal = LEAD.includes(S().tier) && A.viewOn('calendar'), hs = bookHouse(x); if (hs) A.save(); if (cal) bookCal(x);
          A.undoToast('Booked: '+(x.name || String(x.text || '').slice(0, 30))+'. '+(cal ? 'Pick the day below and save. ' : 'A manager puts the day on the calendar. ')+(hs ? (hs.made ? 'House sheet started: ' : 'House sheet: ')+hs.name+'. ' : '')+'They stay under Booked on Customer requests.', () => { if (hs && hs.made && A.dropHouse) A.dropHouse(hs.name); delete x.house; x.status = was; delete x.bookedAt; delete x.bookedBy; A.calPre = null; A.save(); cal ? A.route() : act.redraw(); }, 10000); }}, 'Booked', sr()),
        h('button',{class:'btn ghost sm reqeditbtn',type:'button',onclick:edit},'Fix name, phone or what they need', sr()),
        h('button',{class:'linkbtn small',type:'button',onclick:remove},'Mistake or saved twice? Remove', sr())) :
      h('div',{class:'row'},
        h('button',{class:'btn ghost sm',type:'button',onclick:() => field('Deposit taken ($)', x.paid || '', v => {
          const was = x.paid; x.paid = Math.max(0, Math.round((+v || 0) * 100) / 100); A.save(); act.redraw();
          A.undoToast('Deposit is now '+money2(x.paid)+'.', () => { x.paid = was; A.save(); act.redraw(); }); }, 'Save deposit')}, x.paid ? 'Change deposit' : 'Add deposit', sr()),
        h('button',{class:'btn ghost sm',type:'button',onclick:() => askFirst(() => field('Price on the register ($)', x.price || '', v => {
          const price = Math.round((+v || 0) * 100) / 100; if (!(price > 0)) return toast('Type the price the register shows first');
          const was = {status:x.status, price:x.price, pickedAt:x.pickedAt, pickedBy:x.pickedBy};
          Object.assign(x, {price, status:'done', pickedUp:true, pickedAt:new Date().toISOString(), pickedBy:A.me()}); A.save();
          const d = due({price, paid:x.paid}); act.picked(x, d); act.redraw();
          const tt = String(x.text || ''), ut = A.undoToast(d.collect+' on the register'+(d.note ? ' ('+d.note+')' : '')+'.', () => { Object.assign(x, was); delete x.pickedUp; act.picked(x, null); A.save(); act.redraw(); }, 10000, 'Undo: picked up '+(tt.length > 30 ? tt.slice(0, 30)+'…' : tt));
          const ub = ut && ut.querySelector('button'); if (ub) ub.setAttribute('aria-label', 'Undo: picked up '+tt); }, 'Picked up: show what to collect'))}, waitKind() === 'food' && !x.hold ? 'It\'s ready: picked up' : 'It\'s here: picked up', sr()),
        h('button',{class:'btn ghost sm reqeditbtn',type:'button',onclick:edit},'Fix name, phone or '+(A.words().isBook ? 'title' : 'item'), sr()),
        !x.hold ? h('button',{class:'btn ghost sm mkholdbtn',type:'button',onclick:() => edit(true)},'Make this a hold', sr()) : null,
        h('button',{class:'linkbtn small',type:'button',onclick:remove},'Mistake or saved twice? Remove', sr())),
      x.edits && x.edits.length ? (() => { const e = x.edits[x.edits.length - 1];
        // council r59: the old values stay on the entry, so the last fix can be put back at any time, not only for 20 seconds
        return h('p',{class:'small muted'}, 'Fixed, last by '+(e.by || 'staff')+' '+A.fmtTime(e.at)+' (was: '+('hold' in e.was && !e.was.hold ? ['a request, not a hold'] : []).concat(Object.values(e.was).filter(Boolean)).join(' · ')+'). ',
          h('button',{class:'linkbtn small',type:'button',onclick:() => { Object.assign(x, e.was); x.edits.pop(); A.save(); act.redraw(); toast('Put back as it was.'); }},'Put that back')); })() : '');
    return box;
  }
  // k12 (Jan 1 2027): "a two-player game under $30" had no door here. The questions to ask, then what the stock list has.
  // Round 3: players, age and minutes can be typed on a game in Inventory, so the answers to the questions narrow the list.
  function pickGame(){ const out = h('div',{'aria-live':'polite'}), box = (ph, al) => h('input',{type:'number',min:'1',step:'1',inputmode:'numeric',placeholder:ph,'aria-label':al,style:'max-width:7rem'});
    const max = box('30', 'The most they want to spend ($)'), pl = box('4', 'How many will play'), age = box('8', 'Age of the youngest'), mins = box('60', 'Most minutes they want to play');
    const look = () => { if (![max, pl, age, mins].some(x => +x.value > 0) || !A.gamePicks) return out.replaceChildren();
      const r = A.gamePicks({players:pl.value, age:age.value, minutes:mins.value, max:max.value}), line = i => h('li',null, h('b',null, String(i.t).replace(' (sample)', '')), (+i.price > 0 ? ' · '+A.money(+i.price) : '')+' · '+i.have+' in stock'+(A.gameSay(i) ? ' · '+A.gameSay(i) : ''));
      const L = r.list.slice(0, 8), U = r.unknown.slice(0, Math.max(0, 8 - L.length));
      out.replaceChildren(L.length ? h('ul',{class:'list'}, L.map(line)) : U.length ? '' : h('p',{class:'small'},'Nothing in the stock list fits. Look on the shelf too: the list may not have every game.'),
        U.length ? h('div',null, h('p',{class:'small muted'}, (L.length ? 'These might fit too' : 'These might fit')+'. Check the side of the box for players, age and minutes.'), h('ul',{class:'list'}, U.map(line))) : ''); };
    [max, pl, age, mins].forEach(x => x.addEventListener('input', look));
    return h('details',{class:'card soft pickgame'}, h('summary',null, h('b',null,'🎲 Help me pick a game')), h('p',{class:'small'},'Ask, and type what they say. Leave out what they don\'t know.'),
      h('div',{class:'grid g2'}, h('label',{class:'f'},'How many people will play?', pl), h('label',{class:'f'},'How old is the youngest?', age), h('label',{class:'f'},'How long do you want to play? (minutes)', mins), h('label',{class:'f'},'The most they want to spend ($)', max)), out, h('p',{class:'small'},'Show two or three, not ten. Players, age and minutes are on the side of every box. A demo copy helps them choose.')); }
  function cwant(v){
    v.append(head(deskHd(), 'Customer wants…', 'Pick the closest one.'));
    const n = savedReqs().length;
    if (n) v.append(h('p',null, h('a',{class:'btn ghost sm',href:'#/cwant',onclick:e => { e.preventDefault(); const el = document.querySelector('[aria-label="Saved requests"]'); if (el) el.scrollIntoView({block:'start'}); }}, '📋 Saved requests ('+n+') ↓')));
    // fixw39 (anchor 27, a11): "did my request save?" after a reload. Only the tapped-in (or signed-in) person's own from
    // today, counted from the saved list (nothing held on the device); nothing while the store tablet is locked.
    const locked = !!(A.sharedTablet && A.sharedTablet()) && !(A.whoNow && A.whoNow()), day = new Date().toDateString();
    const mine = locked ? [] : savedReqs().filter(x => x.by && A.samePerson(x.by, A.me()) && new Date(x.at).toDateString() === day);
    if (mine.length) v.append(h('p',{class:'small mysavedcw'}, h('a',{href:'#/pickup'}, 'Saved by you today ('+mine.length+') ›')));
    const w = A.words(), on = WANTS.filter(([k]) => !A.noCounter() || ['jot', 'custvoice', 'away/refund'].includes(k)).filter(([k]) => A.VIEWS[k.split('/')[0]] && A.viewOn(k.split('/')[0]))
      .map(([k, ic, t, sub]) => w.isBook ? [k, ic, t, sub] : k === 'wantbook' ? [k, '📦', w.dontHave, 'See how fast it can come, take their name.'] : k === 'jot' && A.noCounter() ? [k, ic, A.VIEWS.jot.t, 'What they need, the address and how often.'] : k === 'jot' ? [k, ic, t, 'What they asked for, to sort out later. Takes ten seconds.'] : [k, ic, t, sub]);
    if (!A.noCounter()) v.append(haveBox());
    if (A.suits({only:['games']})) v.append(pickGame());
    v.append(h('div',{class:'bigtiles'}, on.map(([k, ic, t, sub]) => h('a',{class:'tile big',href:'#/'+k}, h('span',{class:'ic','aria-hidden':'true'},ic), h('b',null,t), h('span',{class:'small'},sub)))));
    if (!A.noCounter()) v.append(h('p',{class:'small muted'}, 'Found it above? Walk them to the shelf. '+(A.words().isBook ? 'A special order' : 'An order')+' waiting for them? Use Customer pickup.'));
    // Saved requests (bot playtest round 2, Dec 10: "Saved requests wait under Customer wants", but nothing was listed).
    const reqs = savedReqs();
    if (reqs.length){
      reqs.sort((a, b) => (a.needBy || '9') < (b.needBy || '9') ? -1 : 1);
      v.append(h('section',{class:'card','aria-label':'Saved requests'}, h('h2',null,'Saved requests ('+reqs.length+')'),
        h('p',{class:'small muted'},WAIT[waitKind()][2]),
        // fixp1 (p02): holds under their own heading
        ...(reqs.some(x => x.hold) ? [h('h3',null,'On hold behind the counter'), reqLines(reqs.filter(x => x.hold)), reqs.some(x => !x.hold) ? h('h3',null, WAIT[waitKind()][0]) : null] : []),
        reqs.some(x => !x.hold) ? reqLines(reqs.filter(x => !x.hold)) : null,
        reqs.length > 12 ? h('p',{class:'small muted'},'And '+(reqs.length - 12)+' more in Notes.') : null));
    }
  }
  // ---------- ring up a sale on the real register (Shopify POS) ----------
  // Zero-experience test, Dec 10: the #1 blocker was "which button for cash?". Steps and button names follow Shopify's
  // own help pages (checked below); the app never touches the sale, it only shows the way.
  const POS_CHECKED = '2026-12-10';
  const POS_SRC = [['Shopify Help: cash payments','https://help.shopify.com/en/manual/sell-in-person/shopify-pos/payment-management/cash-payments'], ['Shopify Help: discounts (checked Dec 19)','https://help.shopify.com/en/manual/sell-in-person/shopify-pos/discount-management/applying-discounts'],
    ['Shopify Help: card payments','https://help.shopify.com/en/manual/sell-in-person/shopify-pos/payment-management/card-payments']];
  const DISC_CHECKED = '2026-12-19';
  A.discountSteps = () => ring().discount.slice(1);
  A.discountChecked = () => DISC_CHECKED;
  const SHORT = new Map(); // full Stuck text -> [question, short steps]
  const ST = (full, q, ...steps) => (SHORT.set(full, [q, steps]), full);
  const RING = {
    start:['On the register (the Shopify POS app), scan each item\'s barcode, or search the title and tap it. Each one goes in the cart.',
      'Check the cart with the customer: the right books, the right number of each.',
      'Tap Checkout.'],
    cash:['Tap Cash. The full total is already filled in.',
      'They handed you more than the total? Tap one of the amounts under the Cash box, or tap the Cash box, type what they handed you, and tap Done.',
      'Tap Accept. The screen shows the change to give back.',
      'Leave their bills on top of the drawer, not inside, until the change is in their hand.',
      'Count the change into their hand, starting from the total: say it ("That\'s $17.50... $18, $19, $20.") or show each bill and coin as you hand it over.',
      'Ask "Would you like a receipt?" (or show them the screen and point), pick their answer, then tap Done. A gift? Tap Gift receipt.',
      'Now put their bills in the drawer and close it.'],
    card:['Tap Card.',
      'The customer taps their card or phone on the reader, or puts the chip card in and follows the screen. Swipe only if the chip fails.',
      'If it asks, they type their PIN. If the card fails or they cancel, you may need to type your own POS PIN again.',
      'Tap Print if they want a paper receipt, then tap Done. A gift? Tap Gift receipt.'],
    // Round 32 (zv162, council r67): selling a gift card was a dead end (six places tried). Starter steps from how the
    // store does it today (a custom sale, a card-stock card, written down), marked for the owner to confirm.
    // Round 44 (zv209; zv203 round 43; council r92): a discount got a "Yes, go ahead" and no way to put it on the register.
    // Checked against Shopify Help (applying discounts) Dec 19 2026.
    discount:['Check it\'s within your limit first (Need a decision? → A customer wants a discount).',
      'On the register, tap the item in the cart.',
      'Tap Apply custom discount, then Percentage.',
      'Type the number (for 10% off, type 10) and tap Apply. Check the new total with the customer.',
      'Wrong number? Tap the item again, then Edit custom discount, Clear, and Apply. Then do it again.',
      'Whole sale instead of one item? In the cart tap ··· (More actions), then Apply discount, then Apply custom order discount, then Percentage.',
      'No Apply custom discount button? Your login needs the "Apply custom discounts" permission in Shopify, which the owner turns on. Until then, don\'t give it: tell the owner on I need the owner.'],
    giftsell:['Register has an Add gift card button? Use it, and skip the rest.',
      'No button: tap Custom sale. Name it "Gift card". Type the amount.',
      'Turn Charge taxes OFF. (A gift card is taxed when it is spent, not when it is sold.)',
      'Tap Checkout and take the payment as usual (cash or card).',
      'On a store gift card, write the amount, the date and your initials. Hand it over.',
      'Write it on the owner\'s gift card list (amount, date, who bought it). Can\'t find the list? Tell the owner: "Sold a $__ gift card today."'],
    // fixp4 (p10): paying with this app's gift card or store credit. No checked Shopify steps exist for the app's own
    // cards, so the register step says both ways and sends the choice to the owner.
    credit:['First, in this app: Gift card or store credit → look up the number → type the sale total → Use. It says how much the card pays.',
      'On the register, ring the sale as usual.',
      'Take the card\'s part off as a custom discount, or as a payment named "Store credit SC-…" (or "Gift card GC-…"). Ask the owner which way your register does it.',
      'The rest in cash or card, as usual. The card paid it all? Nothing more to take.',
      'The register doesn\'t know what is left on the card: this app does. Don\'t sell them a new gift card for it.'],
    // Round 6: "half cash, half card" had no steps anywhere.
    split:['Ring up the items as usual, then tap Checkout.','Tap Cash and type only the cash part (say $20), then accept it.','The register shows what is left. Tap Card for that part and the customer taps or inserts.','Only the cash part goes in the drawer.'],
    // Round 14 (Dec 19, council r6): two friends each paying half on their own card had no steps (only cash + card).
    twocards:['Ring up all the items as usual, then tap Checkout.',
      'Tap Split payment.',
      'Tap Card. Type the first person\'s part (half the total, or what they tell you), then tap Accept.',
      'The first person taps or inserts their card. Wait for Approved.',
      'The register shows what is left. Tap Card again. Leave the amount as is: it is the exact rest.',
      'The second person taps or inserts their card. Tap Done. Each can get a receipt.',
      'Half of an odd total? One of them pays the extra cent.',
      'Second card declined? Try it once more, or they pay that part another way (another card, or cash). The first part is already paid: don\'t ring it again.',
      'No Split payment button? Ring two separate sales instead: put some items on each sale, or, for one item, use Custom sale twice ("Half of " and the title, half the price each). Tell the owner which you did.'],
    // Round 13 (Dec 19, council): two new hires stuck on "ring up the deposit". Shopify POS's own partial payment
    // (help.shopify.com, Multiple and partial payments), one action per line. Starter steps: the owner confirms them.
    deposit:['Add the book to the cart. Not in the register? Tap Custom sale, type the title and the full price.',
      'Tap Checkout.',
      'Tap Split payment.',
      'Tap how they pay (cash or card).',
      'Type the deposit amount, then tap Accept.',
      'Take the payment.',
      'Tap Mark as partially paid, then confirm.',
      'Add the customer (name and phone), then tap Done.',
      'Write the deposit in this app (Deposit taken box on the order).',
      'Cash deposit? It goes in the drawer like any sale. The register counts it, so the drawer still balances.',
      'No Split payment button? The register isn\'t set up for it yet. Don\'t guess: take their name and number, and tell the owner.',
      'No price yet (the book isn\'t found)? Tap Custom sale, name it "Deposit: " and the title, type just the deposit, turn tax off for it, take the payment, then Done.'],
    depositPickup:['On the register, tap Orders.',
      'Find their order. It says Partially paid.',
      'Tap Collect payment. The amount is what is left.',
      'Take the payment, then tap Done.',
      'Mark it Picked up on Customer pickup in this app.',
      'Deposit was rung on its own (a "Deposit:" custom sale)? Ring the book as usual, then take the deposit off with a discount for that exact amount. The app shows what to collect.'],
    depositSetup:'Owner, once: on the register device, turn on Accept split payments and Allow split payments to be marked as partially paid (Settings, Checkout).',
    // fixp1 (p01): each fix was one long paragraph. The screen shows the question, 1-3 short steps and "More" (the full
    // text, which Ask also reads). {key} is the owner's Store fact on typing a card in (money.card_by_hand).
    stuck:[ST('Wrong item in the cart? Tap it in the cart and remove it before Checkout.', 'Wrong item in the cart?', 'Tap it in the cart.', 'Remove it before Checkout.'),
      ST('Card declined twice? Keep it quiet and kind. Store rule: you may type the card in by hand on the register (tap Card, then the option to type the card in) with the customer there, or they pay cash, or you hold the items until they have the money (Need a decision? > Hold for a customer). Never write a card number down.',
        'Card declined twice?', 'Keep it quiet and kind.', '{key2}', 'Or hold the items for them.'),
      ST(A.READER.short, 'The card reader stops working?', 'Mid-sale? Check Orders first: no double charge.', 'Restart the reader once.', '{key}'),
      ST('The register app won\'t open, or the internet is down? Write the sale on paper (title, price, cash or card) and tell a shift lead. Shopify POS can take some payments offline; a lead knows if yours does.',
        'The register app won\'t open, or the internet is down?', 'Write the sale on paper.', 'Title, price, cash or card.', 'Then tell a shift lead.'),
      ST('A big bill ($50 or $100) for a small sale? The drawer may be short on change, so ask nicely if they have something smaller or a card. No? Try to make it work: feel it, tilt it, check the strip, or use the counterfeit pen if there is one (Cash training shows how). Leave it on top of the drawer until you have counted their change back, then put it under the tray. Can\'t make change or it doesn\'t feel right? Politely say so and offer card.',
        'A big bill ($50 or $100) for a small sale?', 'Ask kindly for smaller, or a card.', 'Check it: feel, tilt, look at the strip.', 'Keep it on top until change is given.'),
      ST('Asked to break a big bill or give change in a special mix? Fine if the drawer can spare it. If it would use up the small bills the day needs, kindly say: "Sorry, I need to keep my small bills for change today."',
        'Asked to break a big bill?', 'Fine if the drawer can spare it.', 'Keep the small bills the day needs.'),
      ST('Low on change, any time of day? Ask the next customers for exact money or a card. Get spare rolls and small bills from where the store keeps them. Only someone allowed to open the safe swaps big bills for small, with a slip. Nobody to help? Tell the manager: "Need change at the register." All steps: Need a decision? > Low on change at the register.',
        'Low on change?', 'Ask for exact money or a card.', '{rolls}', 'Tell the manager: need change.', '#/away/lowchange'),
      ST('A return or a refund? Open Need a decision? and tap the refund one: it says what you can do yourself and up to how much.',
        'A return or a refund?', 'Open Need a decision?', 'Tap the refund one: it shows your limit.')]};
  // Wave 4 (zv279, zv286; council r122 #18): a store on Square or another register got Shopify POS button names.
  // Plain steps that fit any register: total, take the payment, receipt, count the change back. Shopify keeps RING.
  const RING_ANY = {
    start:['On the register, scan each item\'s barcode, or find it and add it. Each one goes on the sale.',
      'Check the sale with the customer: the right items, the right number of each.',
      'Read the total out loud, and ask how they want to pay.'],
    cash:['Pick cash on the register.',
      'Type what they handed you. The register shows the change to give back.',
      'Leave their bills on top of the drawer, not inside, until the change is in their hand.',
      'Count the change into their hand, starting from the total: say it ("That\'s $17.50... $18, $19, $20.") or show each bill and coin as you hand it over.',
      'Ask "Would you like a receipt?" and give them one if they do. A gift? Give a gift receipt if the register has one.',
      'Now put their bills in the drawer and close it.'],
    card:['Pick card on the register.',
      'The customer taps their card or phone on the reader, or puts the chip card in and follows the screen. Swipe only if the chip fails.',
      'Wait for Approved. If it fails, try once more, or they pay another way.',
      'Ask "Would you like a receipt?" and give them one if they do. A gift? Give a gift receipt if the register has one.'],
    discount:['Check it\'s within your limit first (Need a decision? → A customer wants a discount).',
      'Put the discount on the item, or on the whole sale, with the register\'s discount button.',
      'Check the new total with the customer before they pay.',
      'Can\'t find the discount button, or your login can\'t use it? Don\'t give it yet: tell the owner on I need the owner.'],
    giftsell:['Register has a gift card button? Use it, and skip the rest.',
      'No button: add a line named "Gift card" with the amount, and turn tax off for that line. (A gift card is taxed when it is spent, not when it is sold.)',
      'Take the payment as usual (cash or card).',
      'On a store gift card, write the amount, the date and your initials. Hand it over.',
      'Write it on the owner\'s gift card list (amount, date, who bought it). Can\'t find the list? Tell the owner: "Sold a $__ gift card today."'],
    // fixp4 (p10): paying with this app's gift card or store credit. No checked Shopify steps exist for the app's own
    // cards, so the register step says both ways and sends the choice to the owner.
    credit:['First, in this app: Gift card or store credit → look up the number → type the sale total → Use. It says how much the card pays.',
      'Ring the sale as usual.',
      'Take the card\'s part off as a custom discount, or as a payment named "Store credit SC-…" (or "Gift card GC-…"). Ask the owner which way your register does it.',
      'The rest in cash or card, as usual. The card paid it all? Nothing more to take.',
      'The register doesn\'t know what is left on the card: this app does. Don\'t sell them a new gift card for it.'],
    split:['Ring up the items as usual.','Take the cash part first (say $20): pick cash and type only that amount.','The register shows what is left. Pick card for that part, and the customer taps or inserts.','Only the cash part goes in the drawer.'],
    twocards:['Ring up all the items as usual.',
      'Use the register\'s split payment, if it has one. Take the first person\'s part on their card.',
      'The register shows what is left. Take the rest on the second card.',
      'Half of an odd total? One of them pays the extra cent.',
      'Second card declined? Try it once more, or they pay that part another way. The first part is already paid: don\'t ring it again.',
      'No split payment? Ring two separate sales, with some items on each. Tell the owner which you did.'],
    deposit:['Ring up a line named "Deposit: " and what it is for, with just the deposit amount. Turn tax off for it.',
      'Take the payment as usual.',
      'Write the deposit in this app (Deposit taken box on the order).',
      'Cash deposit? It goes in the drawer like any sale, so the drawer still balances.'],
    depositPickup:['Ring the item as usual.',
      'Take the deposit off with a discount for that exact amount. The app shows what to collect.',
      'Take the payment for the rest.',
      'Mark it Picked up on Customer pickup in this app.'],
    depositSetup:'Owner: check these steps fit your register, and change them in Store rules if not.',
    stuck:[ST('Wrong item on the sale? Take it off before they pay.', 'Wrong item on the sale?', 'Take it off before they pay.'),
      ST('Card declined twice? Keep it quiet and kind. They can pay cash or another card, or you hold the items until they have the money (Need a decision? > Hold for a customer). Never write a card number down.',
        'Card declined twice?', 'Keep it quiet and kind.', 'Cash or another card works.', 'Or hold the items for them.'),
      RING.stuck[2],
      ST('The register won\'t open, or the internet is down? Write the sale on paper (item, price, cash or card) and tell a shift lead.',
        'The register won\'t open, or the internet is down?', 'Write the sale on paper.', 'Item, price, cash or card.', 'Then tell a shift lead.'),
      RING.stuck[4], RING.stuck[5], RING.stuck[6],
      ST('A return or a refund? Open Need a decision? and tap the refund one: it says what you can do yourself and up to how much.',
        'A return or a refund?', 'Open Need a decision?', 'Tap the refund one: it shows your limit.')]};
  // Shopify POS (or not picked yet) keeps the Shopify steps exactly as they are
  const shopifyReg = () => !A.registerKind || A.registerKind() === 'shopify';
  const ring = () => shopifyReg() ? RING : RING_ANY;
  // Make change (round 8, Dec 11: "numbers are hard", and $20 plus a quarter on a $15.25 total had no help). Type the
  // total and what they handed you: it shows the change, which bills and coins, and the words to count it back.
  // Christian, Dec 11: odd change is sometimes doable, but not if it uses up the small bills the whole day needs.
  const SMALLBILLS = 'Protect the small bills: if breaking a big bill, or giving change in a special mix (all ones, lots of quarters), would empty the drawer\'s small bills, it\'s OK to kindly say: "Sorry, I need to keep my small bills for change today. I can give you $5s and $10s, or a card works too."';
  const DENOMS = [[2000,'$20 bill'],[1000,'$10 bill'],[500,'$5 bill'],[100,'$1 bill'],[25,'quarter'],[10,'dime'],[5,'nickel'],[1,'penny']];
  function changeFor(total, given){
    const t = Math.round(total * 100), g = Math.round(given * 100);
    if (!(t > 0) || !(g > 0)) return null;
    if (g < t) return {short:(t - g) / 100};
    let need = g - t; const parts = [], pieces = [];
    DENOMS.forEach(([v, n]) => { const k = Math.floor(need / v); if (k){ parts.push(k+' '+(k > 1 ? (n === 'penny' ? 'pennies' : n+'s') : n)); for (let i = 0; i < k; i++) pieces.push(v); need -= k * v; } });
    // count up from the total, smallest pieces first, the way the cash lesson teaches
    let run = t; const steps = pieces.reverse().map(v => A.money((run += v) / 100));
    // Why the odd amount? (Christian, Dec 11: "they give us odd amounts for a full 5 or 10 back, it's not intuitive")
    const c = g - t; let extra = 0;
    if (c > 0 && c % 500 === 0 && g % 500) extra = g % 500;
    else if (c > 0 && c % 100 === 0 && g % 100) extra = g % 100;
    return {change:c / 100, parts, steps, extra:extra / 100};
  }
  A.changeFor = changeFor;
  function changeHelper(){
    const num = l => h('input',{type:'number',step:'0.01',min:'0',inputmode:'decimal','aria-label':l});
    const tot = num('Total on the register'), got = num('What they handed you'), out = h('div',{'aria-live':'polite'});
    const draw = () => { const r = changeFor(+tot.value, +got.value);
      out.replaceChildren(!r ? '' : r.short != null ? h('p',{class:'msg'}, 'That\'s '+A.money(r.short)+' less than the total. Ask for '+A.money(r.short)+' more.')
        : h('div',{class:'msg'}, h('p',null, h('b',null,'Change: '+A.money(r.change)), r.change ? ' · give '+r.parts.join(', ') : ' · none, it\'s exact'),
          r.steps.length ? h('p',null, 'Count it back (say it, or show each piece as you hand it over): "'+A.money(+tot.value)+'... '+r.steps.join('... ')+'."') : null,
          r.extra ? h('p',null, h('b',null,'Why the odd amount? '), 'They added '+A.money(r.extra)+' so you can hand back an even '+A.money(r.change)+' instead of a pile of coins. Just give the '+(r.parts.length === 1 ? r.parts[0].replace(/^1 /,'') : A.money(r.change))+'.') : null,
          h('p',{class:'small'}, 'Type exactly what they handed you on the register too, and it shows the same change.'))); };
    tot.addEventListener('input', draw); got.addEventListener('input', draw);
    // #/ringup/change opens it (round 20, zv114: the ? box now links here with the numbers filled in)
    const pre = A.param() === 'change' ? (A.changePre || {}) : {}; if (pre.t) tot.value = String(pre.t); if (pre.g) got.value = String(pre.g); if (pre.t && pre.g) setTimeout(draw, 0);
    return h('details',{class:'card',id:'change',open:A.param() === 'change' || null}, h('summary',null, h('b',null,'🧮 Work out the change')),
      h('div',{class:'grid g2'}, h('label',{class:'f'}, 'Total', tot), h('label',{class:'f'}, 'They handed you', got)), out,
      h('p',{class:'small muted'}, SMALLBILLS));
  }
  // fixw40 (r05): "tell a shift lead" when nobody senior is on the clock. Then it says to text the owner.
  const upNow = () => { let on = []; try { on = window.SSShifts && SSShifts.onClock ? SSShifts.onClock() : []; } catch(e){}
    const p = on.find(x => A.RANK && A.RANK[x.tier] >= A.RANK.lead && !(A.samePerson && A.samePerson(x.n, A.me())));
    return p ? String(p.n).replace(' (sample)', '').split(' ')[0] : ''; };
  const tellUp = (t, up) => t.replace(/tell a shift lead\.( Shopify POS can take some payments offline; a lead knows if yours does\.)?/,
    (m, pos) => up ? 'tell '+up+'.'+(pos ? ' Shopify POS can take some payments offline; '+up+' may know if yours does.' : '') : 'text the owner.'+(pos ? ' Shopify POS can take some payments offline; the owner knows if yours does.' : ''));
  // fixp1 (p02): the owner's Store facts on typing a card in by hand, and where the spare change is
  const fact = k => { try { return A.facts && A.facts.get ? A.facts.get(k) : undefined; } catch(e){ return undefined; } };
  A.cardByHand = () => { const v = fact('money.card_by_hand'); return v === 'yes' || v === 'no' ? v : 'unsure'; };
  const boss = () => A.RANK[A.state().tier] >= A.RANK.manager, factsLink = t => boss() && A.viewOn('facts') ? [' ', h('a',{href:'#/facts'}, t)] : '';
  A.byHandLine = () => { const v = A.cardByHand();
    return h('p',{class:'small byhand'}, h('b',null,'Card only, and the reader is down? '), v === 'no' ? 'The owner says don\'t type cards in. Take cash, or hold the item.'
      : 'You may type the card in on the register (tap Card, then the option to type the card in), with the customer there. It needs the internet. Never write a card number down.',
      v === 'unsure' ? factsLink('Owner: choose yes or no in Store facts ›') : ''); };
  A.changeWhere = () => { const w = String(fact('money.change_where') || '').trim();
    return h('p',{class:'small changewhere'}, h('b',null,'Spare change: '), w || 'The owner hasn\'t said where yet. Ask a manager.', w ? '' : factsLink('Add it in Store facts ›')); };
  const KEY_STEP = () => A.cardByHand() === 'no' ? 'Card only? Take cash, or hold the item.' : 'Card only? Type it in on the register.',
    KEY2_STEP = () => A.cardByHand() === 'no' ? 'Try once more, or they pay cash.' : 'Try once more, or type the card in.';
  function stuckList(L){ const up = upNow(), noKey = A.cardByHand() === 'no';
    return h('ol',{class:'gsteps ringsteps stucklist'}, L.map(full => { const sh = SHORT.get(full);
      let t = tellUp(full, up);
      if (noKey) t = t.replace(/Store rule: you may type the card in by hand on the register \(tap Card, then the option to type the card in\) with the customer there, or they pay cash/, 'They can pay cash');
      if (full === A.READER.short) t += noKey ? ' Card only? The owner says don\'t type cards in.' : ' Card only? You may type it in on the register (tap Card, then the option to type the card in), with the customer there.';
      if (!sh) return h('li',null, A.ownWords(t));
      const href = sh[1].find(x => x.startsWith('#/')), steps = sh[1].filter(x => !x.startsWith('#/')).map(x => x === '{key}' ? KEY_STEP() : x === '{key2}' ? KEY2_STEP() : x === '{rolls}' ? (String(fact('money.change_where') || '').trim() ? 'Spare change: '+String(fact('money.change_where')).trim() : 'Get spare rolls (ask a manager where).') : tellUp(x, up));
      return h('li',null, h('b',null, A.ownWords(sh[0])), h('ol',{class:'stuckshort'}, steps.map(x => h('li',null, A.ownWords(x)))), href ? h('a',{class:'small',href}, 'All steps ›') : null,
        h('details',{class:'stuckmore'}, h('summary',null,'More'), h('p',{class:'small'}, A.ownWords(t)))); })); }
  function ringup(v){
    const RING = ring(), shop = shopifyReg(), regName = A.registerKind && A.registerKind() === 'square' ? 'Square' : 'your register';
    v.append(head('Front desk', 'Ring up a sale', shop ? 'On the store\'s register, step by step. This app doesn\'t take the payment; the register does.' : 'On '+regName+', step by step. This app doesn\'t take the payment; the register does.'));
    // A store with no register rings up in this app (register.js); links to these steps still land somewhere useful.
    if (A.registerKind && A.registerKind() === 'none' && A.viewOn('sell')) v.append(h('p',{class:'msg'}, h('b',null,'This store rings up sales in this app. '), h('a',{href:'#/sell'},'Ring up a sale here ›')));
    // Round 34 (zv169, zv165, zv164; council r74): returns, gift cards and deposits were far down or behind "Stuck?".
    // One compact row of shortcuts; the sale itself is on the register, so leaving this page loses nothing (Back returns).
    // Dec 27 anchor 12 (a11): a slow reader with a customer waiting looked for their step. One small chooser on top,
    // card reader trouble in it too (it opens Stuck?). Everything but the sale itself stays folded below.
    v.append(h('p',{class:'small ringwhat'}, h('b',null,'What\'s happening?')));
    v.append(h('nav',{class:'row ringjump','aria-label':'What\'s happening?'},
      h('a',{class:'btn ghost sm',href:'#/away/refund',onclick:() => { try { sessionStorage.setItem('ss-from-sale', String(Date.now())); } catch(e){} }},'↩️ Return or refund'),
      h('a',{class:'btn ghost sm',href:'#/ringup/giftcard'},'🎫 Sell a gift card'),
      h('a',{class:'btn ghost sm',href:'#/ringup/deposit'},'💰 Take a deposit'),
      h('a',{class:'btn ghost sm',href:'#/ringup/discount'},'🏷️ Discount'),
      h('a',{class:'btn ghost sm',href:'#/ringup/stuck'},'💳 Card reader trouble'),
      A.modOn('rewards') ? h('a',{class:'btn ghost sm',href:'#/cardcheck'},'📇 Rewards phone number') : null));
    // Round 37 (zv182, zv176; council r78): a cash sale after the drawer was counted out had no steps anywhere.
    if (A.afterCountOut && A.afterCountOut() && A.tillLateSteps) v.append(h('p',{class:'msg latesale',role:'note'}, h('b',null,'The drawer is already counted out today. '), 'Cash sale now? '+A.tillLateSteps()+' ', h('a',{href:'#/till/late'},'Add it to tonight\'s count ›')));
    const list = steps => h('ol',{class:'gsteps ringsteps'}, steps.map(t => h('li',null,A.ownWords(t)))); // Store-type words (Dec 24)
    const how = h('div');
    // fixp1 (p02): the "no rule yet" line is for managers and the owner; staff just follow the steps
    const starterP = () => A.RANK[A.state().tier] >= A.RANK.manager ? h('p',{class:'small starter-mark'}, h('b',null,'Follow these steps. '), A.STARTER_SAY, A.state().tier === 'owner' ? ' Owner: confirm or change them in Store rules.' : '') : null;
    const pick = k => { how.replaceChildren(h('div',{class:'card'}, h('h2',null, k === 'cash' ? '💵 Paying cash' : k === 'split' ? '💵+💳 Some cash, rest on card' : k === 'twocards' ? '💳+💳 Two cards (each pays a part)' : k === 'credit' ? '🎫 Gift card or store credit' : '💳 Paying by card'), list(k === 'credit' && A.giftRegStep && A.giftRegStep() ? RING[k].map(t => /^Take the card's part/.test(t) ? A.giftRegStep() : t) : RING[k]) /* fixp5: the owner's pick (gift.js) */, k === 'credit' && A.viewOn('gift') ? h('p',null, h('a',{class:'btn ghost sm',href:'#/gift'},'Look up the card ›')) : null)); tabs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === k))); };
    const tabs = [['cash','💵 Cash'],['card','💳 Card'],['split','💵+💳 Both'],['twocards','💳+💳 Two cards'],['credit','🎫 Gift card or credit']].map(([k, t]) => h('button',{class:'btn ghost',type:'button','data-k':k,'aria-pressed':'false',style:'min-height:3rem;font-size:1.05rem;flex:1 1 40%',onclick:()=>pick(k)}, t));
    // fixp12 (p27): snacks, candy and gift cards are taxed differently; one fold under the steps (daysales.js A.taxDiffer)
    v.append(h('div',{class:'card'}, h('h2',null,'1. Ring it up'), list(RING.start),
        A.taxDiffer ? h('details',{class:'small taxfold'}, h('summary',null,'Food, candy or a gift card? Taxed differently'), A.taxDiffer({own:true}), h('p',{class:'small'},'If the register rings the tax wrong on an item, tell a manager: the tax setting on that product needs fixing.')) : null),
      h('div',{class:'card'}, h('h2',{id:'ringpayq'},'2. How are they paying?'), h('div',{class:'row',role:'group','aria-labelledby':'ringpayq'}, tabs)), how,
      changeHelper(),
      h('details',{class:'card ringdeposit',id:'deposit',open:A.param() === 'deposit'}, h('summary',null, h('b',null,'Take a deposit ('+A.words().so+')')),
        starterP(),
        h('h3',null,'Taking the deposit'), list(RING.deposit),
        h('h3',null,'When they pick it up'), list(RING.depositPickup),
        h('p',{class:'small muted'}, RING.depositSetup)),
      h('details',{class:'card ringgift',id:'giftcard',open:A.param() === 'giftcard' || null}, h('summary',null, h('b',null,'🎫 Sell a gift card')),
        starterP(),
        list(RING.giftsell), h('p',{class:'small'}, 'Someone wants to use one or check what\'s left? ', h('a',{href:'#/away/giftcard'},'Gift card balance ›'))),
      h('details',{class:'card ringdiscount',id:'discount',open:A.param() === 'discount' || null}, h('summary',null, h('b',null,'🏷️ Take money off (a discount)')),
        list(RING.discount), h('p',{class:'small'}, h('a',{href:'#/away/discount'},'Check your discount limit ›')), shop ? h('p',{class:'small muted'}, 'Steps checked against Shopify Help (applying discounts) on '+A.fmtDate(DISC_CHECKED)+'.') : null),
      h('details',{class:'card ringstuck',id:'stuck',open:A.param() === 'stuck' || null}, h('summary',null, h('b',null,'Stuck? (card reader, wrong item, no internet)')), stuckList(RING.stuck),
        // fixw40 (r05): where the paper sale goes, and the count-out step that already reminds about it
        h('p',{class:'small paperwhere'}, h('b',null,'Wrote a sale on paper? '), 'Keep the paper in the drawer. Ring it on the register once it works, before the drawer is counted out.',
          A.drawerOn && A.drawerOn() ? [' ', h('a',{href:'#/till/out'},'Count the drawer out ›')] : '')),
      shop ? h('p',{class:'small muted'}, '🎓 Counting change back: ', h('a',{href:'#/lesson/drawer'},'Cash at the counter'), '. Steps checked against Shopify\'s help pages on '+A.fmtDate(POS_CHECKED)+': ',
        POS_SRC.map(([t, u], i) => [i ? ', ' : '', h('a',{href:u,target:'_blank',rel:'noopener'}, t)]))
        : h('p',{class:'small muted ringany'}, '🎓 Counting change back: ', h('a',{href:'#/lesson/drawer'},'Cash at the counter'), '. These steps fit most registers. Button names differ, so the owner can add yours in Store rules.'));
    pick(A.param() === 'twocards' || A.param() === 'credit' ? A.param() : 'cash');
    if (A.param() === 'discount') setTimeout(() => { const d = document.getElementById('discount'); if (d) d.scrollIntoView({block:'start'}); }, 50);
    if (A.param() === 'deposit') setTimeout(() => { const d = document.getElementById('deposit'); if (d) d.scrollIntoView({block:'start'}); }, 50);
    if (A.param() === 'giftcard') setTimeout(() => { const d = document.getElementById('giftcard'); if (d) d.scrollIntoView({block:'start'}); }, 50);
    if (A.param() === 'stuck') setTimeout(() => { const d = document.getElementById('stuck'); if (d) d.scrollIntoView({block:'start'}); }, 50);
    if (A.param() === 'change') setTimeout(() => { const d = document.getElementById('change'); if (d) d.scrollIntoView({block:'start'}); }, 50);
  }
  // fixp4 (p10): the busiest Saturday, clerk on a phone with a line: the three counter jobs in one small row near the
  // top of Today, above the long tile list (the tiles stay where they are)
  A.rushRow = () => {
    if ((A.RANK[A.state().tier] || 0) >= A.RANK.manager || !window.matchMedia || !matchMedia('(max-width: 700px)').matches) return null;
    const ev = A.evToday && A.viewOn('signups') ? A.evToday().slice(0, 1).map(e => ['signups', e.href, '🎟️ ' + e.t]) : []; // fixp9 (p20): event day only, first
    if (A.noCounter()) return null; // k08: no counter, no counter row
    const L = ev.concat([['away', '#/away/refund', '↩️ Return'], ['gift', '#/gift', '🎫 Gift card or credit'], ['jot', '#/jot/hold', '📌 Hold']]).filter(([k]) => A.VIEWS[k] && A.viewOn(k));
    return L.length ? h('nav',{class:'row rushrow','aria-label':'Quick at the counter'}, L.map(([, href, t]) => h('a',{class:'btn ghost sm',href}, t))) : null; };
  // fixp4 (p10): Pass on today's numbers (till.js) also says what the next shift has to follow up
  A.rushNums = () => { const g = A.giftCreditToday ? A.giftCreditToday() : {n:0}, w = A.refundsWaitingToday ? A.refundsWaitingToday() : 0, c = A.jotCallsToday ? A.jotCallsToday() : 0, pl = (n, t) => n+' '+t+(n === 1 ? '' : 's');
    // fixp7 (p18): gift cards sold today (not undone, not given free), and the cash taken for them. The register sells them
    // as a custom item, so that cash is already in the register's cash sales: it is named here, never added to the drawer.
    // Only the end of each number: the whole one works like cash, and this note is read by everyone.
    const gs = ((((S().gift || {})[S().site] || {}).cards) || []).filter(c => c.kind !== 'credit' && c.from === 'sold' && c.day === A.isoDay(new Date()) && !(c.hist || []).some(x => x.void)),
      gSum = L => A.money(L.reduce((a, c) => a + (+c.amt || 0), 0)), gCash = gs.filter(c => c.paid === 'cash');
    return (gs.length ? ' Gift cards sold: '+gs.length+', '+gSum(gs)+' ('+gs.map(c => 'ending '+String(c.no || '').slice(-4)).join(', ')+').'+(gCash.length ? ' Gift card cash: '+gSum(gCash)+' (already in the register\'s cash total if you rang it there).' : '') : '')
      + (g.n ? ' Store credit given: '+A.money(g.sum)+' ('+g.n+').' : '')+(w ? ' '+pl(w, 'refund')+' waiting on the owner.' : '')+(c ? ' '+pl(c, 'request')+' saved today '+(c === 1 ? 'needs' : 'need')+' a call.' : ''); };
  Object.defineProperty(A, 'ringSteps', {get:ring, configurable:true}); // Ask and the tests read the same steps (this store's register)


  // ---------- "I need the owner": one place for every question only the owner can answer ----------
  // Round 4 bots (7 of 8): "Tell the owner" opened Team voice (gripes), which counted nowhere, and the button that did
  // count was hidden on the challenge page. Now one Home tile: it goes on the owner's Teach your store list, pings
  // managers, counts on the week challenge, and the answer comes back in How we do it here.
  A.ownerAsk = (q, urgent, gap, more) => { // gap: the app had no answer for it (not counted against the person); more: kept on the ask
    q = String(q || '').trim(); if (!q) return false;
    // fixw37 (a12): more.quiet: the caller says "Sent" itself, in the page (one live message, not two)
    const quiet = !!(more && more.quiet); if (quiet){ more = Object.assign({}, more); delete more.quiet; }
    // council r82 (zv181 asked twice): the same question already waiting isn't added again, unless it's now needed today
    const norm = x => String(x || '').replace(/^TODAY: /, '').trim().toLowerCase();
    if (!urgent && A.knowMine && A.knowMine().some(a => !a.done && norm(a.q) === norm(q))){ toast('That one is already waiting under Asked of you. The answer shows up under My questions on I need the owner.'); return true; }
    if (A.offline){ const st = /I stopped at (\d{1,2}:\d\d [AP]M)/.exec(q); A.offline.label(st ? 'Stop time ' + st[1] : /^TIME FIX/.test(q) ? 'Time fix' : /^FYI|^Rough moment/.test(q) ? 'Note to the owner' : 'Question for the owner'); } // pass 3 (p05): the waiting list names it
    const joined = A.knowAsk && A.knowAsk((urgent ? 'TODAY: ' : '') + q, more || undefined) === 'joined'; // Dec 27 (a12): one time fix a day
    if (A.runWeek && A.runWeek.logAsk) A.runWeek.logAsk(q, gap);
    if (A.pushOut) A.pushOut('ownerq', urgent ? 'Needed today' : more && more.fyi ? 'A note for the owner' : 'A question for the owner', q.slice(0, 120), '#/teach');
    if (quiet) return true;
    if (more && more.fyi){ toast('Sent to the owner as FYI. No answer needed: it shows Seen under My questions once they read it.'); return true; }
    if (joined){ toast('Sent. It joins your earlier time fix for that day, so the owner sees one. The answer shows up under My questions on I need the owner.'); return true; }
    toast((A.askTest && A.askTest() ? 'Test sent. It goes out under your own login, marked "Test from View as" under Asked of you. ' : 'Sent. ') + 'The owner and managers see it under Asked of you at the top of Today' + (urgent ? '; the owner gets a ping now' : '') + '. The answer shows up under My questions on I need the owner.');
    return true;
  };
  // Wave 5 (zv289 #3): another screen hands I need the owner a question to check and send (app: the app wrote it).
  A.needOwnerDraft = (q, app, urg) => { try { localStorage.setItem(A.needOwnerKey(), JSON.stringify({q:String(q || ''), urg:!!urg, at:Date.now(), app:!!app})); } catch(e){} location.hash = '#/needowner'; };
  // Round 28 (zv143, council r57): a late clock-in gets fixed by the owner (staff never edit punches). The message is
  // written for them, with the date and the app's clock-in time; they pick the real start time, and it can't go with a blank.
  A.startFixText = at => 'TIME FIX: I forgot to clock in on '+new Date().toLocaleDateString(undefined, {weekday:'short', month:'short', day:'numeric'})+'. I started at __'+(at ? ' (the app clocked me in at '+at+')' : '')+'. Please fix my start time.';
  // Round 33 (zv164, council r70): no PIN on the shared tablet meant no way to clock out. The stop time goes to the owner
  // the same way, picked, never blank.
  // Dec 27 (a12): a start or a stop alone didn't cover a whole day the app got wrong. Both times, in neutral words.
  A.dayFixText = () => 'TIME FIX: The app did not record my time right on '+new Date().toLocaleDateString(undefined, {weekday:'short', month:'short', day:'numeric'})+'. I started at __ and I stopped at __. Please fix my time.';
  A.stopFixText = () => 'TIME FIX: I have no PIN for the shared tablet, so I could not clock out on '+new Date().toLocaleDateString(undefined, {weekday:'short', month:'short', day:'numeric'})+'. I stopped at __. Please add my end time.';
  // Wave 7 (zv311 #1): a send looked like it didn't go: suggestions could still pop up after the tap. Now a send stops
  // them, and a "Sent ✓" line stays under the button for a minute.
  let sentAt = 0;
  const askMem = {}; // Dec 27 (a11): the draft in memory too, if this device's storage would not keep it
  // Dec 27 (read of v398): on the store tablet these belong to the person tapped in; a lock drops them (and the box's sender)
  document.addEventListener('ss-lock', () => { sentAt = 0; fromDraft = ''; Object.keys(askMem).forEach(k => delete askMem[k]); });
  function needowner(v){
    // Dec 27 (a09): a manager is not at the front desk, and sometimes only wants the owner to know (no answer needed)
    const mgr = S().tier === 'manager';
    // w23 (a08, a09): for a manager it is a note to the owner first (what changed today), not a front-desk question
    v.append(head(mgr ? 'Manager' : deskHd(), mgr ? 'Note to the owner' : 'I need the owner', mgr ? 'Tell the owner what changed today, or ask what only they can decide.' : 'A question only the owner can answer, or a call they have to make.'));
    // fixp9 (p21, screen reader): for a manager "Needed today" and "Just so you know" are one choice, not two ticks: a radio
    // group, with "Answer when you can" to go back (staff keep the one Needed today tick)
    const fyi = h('input',mgr ? {type:'radio',name:'askhow',value:'fyi',class:'fyibox'} : {type:'checkbox',class:'fyibox'});
    const plain = mgr ? h('input',{type:'radio',name:'askhow',value:'plain',checked:true}) : null, howFix = () => { if (plain) plain.checked = !urg.checked && !fyi.checked; };
    const fyAsk = h('div',{class:'card soft fyask',role:'status',hidden:true});
    const qLab = mgr ? 'Your note to the owner' : 'What do you need the owner for?';
    const q = h('textarea',{rows:mgr ? '5' : '3',maxlength:'1000','data-count':'','aria-label':qLab,placeholder:mgr ? 'e.g. Sam is out sick Saturday; Lee covers. Fixed Ana\'s clock-out for Friday.' : 'e.g. Where is the key? Can I give 20% off a bent cover?'});
    const urg = h('input',mgr ? {type:'radio',name:'askhow',value:'today'} : {type:'checkbox'});
    // Round 23 (zv126 lost a message, zv121, zv115; council r40): what's typed is kept on this device until it is sent,
    // so opening a ready answer and coming back loses nothing.
    // Council r40: kept per person (a shared tablet doesn't show one person's draft to the next), for 8 hours.
    const DK = A.needOwnerKey(), OK = 'ss-needowner-draft:'+A.me(); // w29 (security): by person id; an old name-keyed draft moves over once
    if (OK !== DK) try { const o = localStorage.getItem(OK); if (o != null){ if (localStorage.getItem(DK) == null) localStorage.setItem(DK, o); localStorage.removeItem(OK); } } catch(e){}
    const dr = (() => { try { return JSON.parse(localStorage.getItem(DK) || 'null') || askMem[DK]; } catch(e){ return askMem[DK]; } })();
    // Round 40 (zv175, zv179, zv185, zv194; council r83): a message the app wrote (a time fix) isn't "your unsent message"
    const restored = h('p',{class:'small muted',hidden:true}, dr && dr.app ? 'Written for you: check it, then send. ' : 'Your unsent message is back. ', h('button',{class:'linkbtn',type:'button',onclick:() => { const was = {q:q.value, urg:urg.checked}; q.value = ''; urg.checked = false; howFix(); delete askMem[DK]; try { localStorage.removeItem(DK); } catch(e){} restored.hidden = true; ready.replaceChildren(); q.focus();
      // Round 28 (zv144, zv140): a mis-click here wiped the whole message. It can be put back for 20 seconds.
      A.undoToast('Message cleared.', () => { q.value = was.q; urg.checked = was.urg; howFix(); keep(); restored.hidden = false; showReady(); }, 20000, 'Put it back', {strict:true}); }},'Clear it'));
    // fixw39 (anchor 27, a08): the "Just so you know" tick is kept with the draft too
    if (dr && dr.q && Date.now() - dr.at < 8 * 36e5){ q.value = dr.q; urg.checked = !!dr.urg; fyi.checked = !!(mgr && dr.fyi); howFix(); restored.hidden = false; }
    const keep = () => { askMem[DK] = q.value.trim() ? {q:q.value, urg:urg.checked, fyi:mgr && fyi.checked, at:Date.now()} : null;
      try { if (q.value.trim()) localStorage.setItem(DK, JSON.stringify(askMem[DK])); else localStorage.removeItem(DK); } catch(e){} };
    // Council r57: the start time is picked, not typed; "__" stays until it is.
    const startAt = h('input',{type:'time','aria-label':'Your real start time',class:'bigtime'});
    const startLab = h('span',null,'Your real start time'), startRow = h('label',{class:'f startfix',hidden:true}, startLab, startAt);
    const endAt = h('input',{type:'time','aria-label':'Your end time',class:'endtime'}), endRow = h('label',{class:'f endfix',hidden:true}, 'Your end time', endAt);
    const both = () => /I started at/.test(q.value) && /I stopped at/.test(q.value);
    const fixShown = () => { const stop = /I stopped at/.test(q.value) && !both(); startLab.textContent = stop ? 'The time you stopped working' : 'Your real start time'; startAt.setAttribute('aria-label', startLab.textContent);
      startRow.hidden = !/^\s*TIME FIX:/.test(q.value); endRow.hidden = startRow.hidden || !both(); }; // wave 5 (zv289 #4): only for a clock fix, never for other words
    const hm = v => { const [hh, mm] = v.split(':').map(Number); return ((hh + 11) % 12 + 1)+':'+String(mm).padStart(2,'0')+(hh < 12 ? ' AM' : ' PM'); };
    startAt.addEventListener('input', () => { if (!startAt.value) return;
      q.value = q.value.replace(/I (started|stopped) at (__|\d{1,2}:\d{2} [AP]M)/, 'I $1 at '+hm(startAt.value)); keep(); });
    endAt.addEventListener('input', () => { if (!endAt.value) return; q.value = q.value.replace(/I stopped at (__|\d{1,2}:\d{2} [AP]M)/, 'I stopped at '+hm(endAt.value)); keep(); });
    // Anchor 2 (a10): the no-PIN stop time went with no name on it. Who are you? (names only), and it can't go without one.
    // Anchor 3 (a10): anyone could pick a person who already clocked out today. They are left off the list.
    const outAt = n => window.SSShifts && SSShifts.outToday ? SSShifts.outToday(n) : '';
    // w29 (a10): the owner is not on it (they have their own login and PIN)
    const all = window.SSShifts && SSShifts.staffNames ? SSShifts.staffNames() : window.SSShifts && SSShifts.teamNames ? SSShifts.teamNames() : [], names = all.filter(n => !outAt(n));
    // Anchor 7 (security): on the store tablet with nobody tapped in, any time fix (start, "My time is wrong today") asks
    // Who are you? too, and the owner sees it came from the tablet without a PIN.
    const untapped = () => !!(A.clockShared && A.clockShared()) && !(A.whoNow && A.whoNow());
    const stopFix = () => /no PIN for the shared tablet/.test(q.value), nopin = () => all.length > 0 && (stopFix() || (untapped() && /^\s*TIME FIX:/.test(q.value)));
    const WHO = /^\s*TIME FIX: This is (.+?)\. /, pickFrom = () => stopFix() ? names : all;
    const whoSel = h('select',{'aria-label':'Who are you?'});
    const whoRow = h('label',{class:'f whofix',hidden:true}, 'Who are you?', whoSel, h('span',{class:'small muted nopinnote'},'The owner sees this was sent from the store tablet without a PIN.'));
    const whoShown = () => { whoRow.hidden = !nopin(); const m = q.value.match(WHO), L = pickFrom(), was = whoSel.value || (m ? m[1] : '');
      if (whoSel.options.length !== L.length + 1) whoSel.replaceChildren(h('option',{value:''},'Pick your name'), ...L.map(n => h('option',{value:n}, n)));
      whoSel.value = L.includes(was) ? was : ''; };
    whoSel.addEventListener('change', () => { q.value = q.value.replace(/^(\s*TIME FIX: )(This is .+?\. )?/, '$1'+(whoSel.value ? 'This is '+whoSel.value+'. ' : '')); sendMsg.hidden = true; keep(); });
    q.addEventListener('input', whoShown);
    q.addEventListener('input', fixShown);
    urg.addEventListener('change', keep); fyi.addEventListener('change', keep);
    // Round 15 (council r10): a ready answer, if Need a decision? has one, shows while they type. Round 23: it sits
    // under the Send button (nothing moves above it), waits for a pause in typing, and only shows real topic matches.
    const ready = h('div',{'aria-live':'polite'});
    let rt = null;
    // Council r40: a suggestion opens right here (tap to read the steps), so the page never changes under them.
    // fixw35 (a08): a long closing note matched rules it wasn't about. Lines "Add today's changes" wrote are left out, an
    // FYI gets none, a note of more than 12 words needs 2 topic words, and it waits for a 1 s pause in typing.
    const own = () => q.value.split('\n').filter(l => !/^\s*Today: /.test(l)).join('\n'), many = t => t.split(/\s+/).filter(Boolean).length > 12;
    const showReady = () => { const t = own(), hits = A.findSituations && !(mgr && fyi.checked) && !/^\s*TIME FIX/.test(q.value) && !(dr && dr.app && q.value === dr.q) ? A.findSituations(t, 2).filter(x => x.strong >= (many(t) ? 2 : 1)).sort((a, b) => b.strong - a.strong || b.sc - a.sc).slice(0, 2) : [];
      ready.replaceChildren(...(hits.length ? [h('div',{class:'readyans'}, h('p',{class:'small'}, h('b',null,'Maybe already decided: '), 'tap to read it here. Your message stays.'),
        ...hits.map(x => { const r = A.situationRule && A.situationRule(x.id);
          return h('details',{class:'card soft'}, h('summary',null, h('span',{'aria-hidden':'true'}, x.ic+' '), x.t),
            r ? A.stepsEl(r.t) : null, h('a',{class:'small',href:'#/away/'+x.id},'Open the full answer (limits and buttons) ›')); }))] : [])); };
    q.addEventListener('input', () => { keep(); clearTimeout(rt); rt = setTimeout(showReady, 1000); });
    if (mgr) [urg, fyi, plain].forEach(x => x.addEventListener('change', () => { keep(); showReady(); })); // a radio's change fires only on the one picked
    if (q.value) showReady();
    fixShown(); whoShown(); if (!whoRow.hidden && !whoSel.value) setTimeout(() => whoSel.focus({preventScroll:false}), 50); else if (!startRow.hidden) setTimeout(() => startAt.focus({preventScroll:false}), 50);
    // fixw35 (a09): the sent line said "My questions" while the list was titled "My notes and questions". One title for both.
    const myTitle = () => (A.knowMine ? A.knowMine().slice(0, 10) : []).some(a => a.fyi) ? 'My notes and questions' : 'My questions';
    // Wave 5 (zv289 #4, council r123: show failed sends): a send that didn't go says so right under the button.
    const sendMsg = h('p',{class:'msg err sendfail',role:'alert',hidden:true});
    const notSent = why => { sendMsg.textContent = 'Not sent. '+why; sendMsg.hidden = false; };
    q.addEventListener('input', () => { sendMsg.hidden = true; });
    const on = window.SSShifts && SSShifts.openNote ? SSShifts.openNote() : {};
    // Wave 6 (zv302 #5): the person reading is never told to text themself. Parts of the line that name them are left out.
    if (on.text){ const fn = String(A.me() || '').split(' ')[0].toLowerCase().replace(/[^a-z0-9]/g, ''), parts = on.text.split(/\s*(?:[;,·\n]|\bor\b)\s*/i).filter(Boolean);
      const keep = fn.length > 1 ? parts.filter(x => !new RegExp('\\b'+fn+'\\b', 'i').test(x)) : parts;
      on.text = keep.length === parts.length ? on.text : keep.join(' · '); }
    const textCard = on.text ? h('p',{class:'card soft'}, h('b',null,'Can\'t wait? Text: '), on.text, h('span',{class:'small muted'},' · For staff only: never give this number to customers.'), A.callBoss && A.callBoss().length ? h('span',{class:'row callboss'}, A.callBoss().map(([t, href]) => h('a',{class:'btn ghost sm',href}, t))) : null) // round 6: locked out at 6:45 with no number
      : on.pinHid && A.pinHideNote ? h('div',{class:'card soft'}, A.pinHideNote()) : null; // wave 10 (zv336 #4)
    if (textCard && !mgr) v.append(textCard); // a manager's note box leads; the number goes under it
    // w23 (a08, a09): the app fills the note from what it knows changed today (shifts, time fixes, time off); they edit it
    // fixp5 (p13): money goes in too (decisions, store credit, expenses someone other than the owner logged); since: a day
    const chg = since => { const d = since || isoDay(new Date()), sf = S().site, mny = A.money || (n => '$'+(+n || 0).toFixed(2)), nm = b => A.samePerson(b, A.me()) ? '' : ' ('+String(b).replace(' (sample)', '').split(/[ @]/)[0]+')';
      return [...(A.todayChanges ? A.todayChanges(since) : []), ...(A.awayDecided ? A.awayDecided(d) : []),
        // fixp12 (p21): a credit with a line on the decisions list (c.link: a lot, a return) is said there once, not twice
        ...(A.giftCreditSince ? A.giftCreditSince(d) : []).filter(c => !/^rt-/.test(c.id || '') && !(c.link && A.awayDecided)).map(c => 'Store credit given: '+mny(+c.amt)+(c.no ? ' ('+c.no+')' : '')+(c.from ? ', '+String(c.from).toLowerCase() : '')),
        ...(S().exp || []).filter(x => x.by && x.site === sf && String(x.at || x.date) && isoDay(new Date(x.at || x.date+'T12:00:00')) >= d).map(x => 'Expense: '+mny(+x.amt)+' '+(x.payee || x.cat)+nm(x.by)),
        ...(A.evPlannedSince ? A.evPlannedSince(d) : []), ...(A.evSignupsSince ? A.evSignupsSince(d) : []), ...(A.evDoneSince ? A.evDoneSince(d) : []),
        // k11 (Jan 1 2027): a missing box, a written-down decision and the day's sales were left out
        ...ships().filter(x => { const t = x.doneAt || x.at; return t && isoDay(new Date(t)) >= d && x.lines; }).map(x => { const bad = x.lines.reduce((a, l) => a+(+l.bad || 0), 0), sh = x.status === 'done' || (x.claims || []).length ? x.lines.reduce((a, l) => a+Math.max(0, (+l.qty || 0)-(+l.got || 0)), 0) : 0, cr = A.shipCredit ? A.shipCredit(x) : 0;
          return bad || sh ? 'Delivery from '+(x.ven || 'a vendor')+': '+[sh ? sh+' missing' : '', bad ? bad+' damaged' : ''].filter(Boolean).join(', ')+(cr ? ', '+mny(cr)+' credit pending' : '') : ''; }).filter(Boolean),
        ...(A.awayNoted ? A.awayNoted(d) : []),
        ...(A.daySales && A.daySales.typed && A.viewOn('sales') ? [A.daySales.typed(d, A.addDays(isoDay(new Date()), 1), sf).reduce((a, x) => [a[0]+(+x.net || 0), a[1]+(+x.total || 0)-(+x.refunds || 0)], [0, 0])].filter(n => n[0] > 0).map(n => 'Sales typed'+(since ? ' since then' : ' today')+': '+mny(n[1])+' taken in'+(n[1]-n[0] > 0.004 ? ', '+mny(n[0])+' without sales tax' : '')) : [])]; }; // fixp10 (p21): events planned today too; fixp12: sign-ups
    // w24 (a08, a09): the first tap looked like nothing. The button says "Adding…" at once (and waits for the schedule
    // to finish loading), then the grouped lines go in the box.
    const addBtn = (since, label) => h('button',{class:'btn ghost sm addchg'+(since ? ' addsince' : ''),type:'button',onclick:e => { const b = e.currentTarget, t0 = Date.now(); b.disabled = true; b.textContent = 'Adding…';
      const run = () => { if (!A.todayChanges && Date.now() - t0 < 4000) return setTimeout(run, 200);
        const fin = () => { b.disabled = false; b.textContent = label; const L = chg(since);
          if (!L.length) return toast(since ? 'Nothing changed in the app since then. Type your note.' : 'Nothing changed today in the app yet. Type your note.');
          const add = (since ? 'Since '+A.fmtDate(since).replace(/, \d{4}$/, '') : 'Today')+': '+L.join('; ')+'.';
          q.value = q.value.trim() ? q.value.trim()+'\n'+add : add; keep(); q.focus(); toast('Added. Check it and change anything before you send.'); };
        window.SSShifts && SSShifts.ensure ? SSShifts.ensure().then(fin, fin) : fin(); };
      setTimeout(run, 30); }}, label);
    const awayD = mgr && A.ownerAwayFrom ? A.ownerAwayFrom() : '', addChg = mgr ? h('div',{class:'row'}, addBtn('', "Add today's changes"),
      awayD && awayD < isoDay(new Date()) ? addBtn(awayD, 'Add everything since '+A.fmtDate(awayD).replace(/, \d{4}$/, '')) : null) : null;
    const staffBits = [h('p',{class:'small'}, 'Forgot to clock in? ', h('button',{class:'linkbtn startfixlink',type:'button',onclick:() => { if (!/TIME FIX/.test(q.value)) q.value = A.startFixText('') + (q.value.trim() ? '\n' + q.value : ''); keep(); fixShown(); whoShown(); startAt.focus(); }},'Ask the owner to fix my start time'),
        ' · ', h('button',{class:'linkbtn dayfixlink',type:'button',onclick:() => { if (!/TIME FIX/.test(q.value)) q.value = A.dayFixText() + (q.value.trim() ? '\n' + q.value : ''); keep(); fixShown(); whoShown(); startAt.focus(); }},'My time is wrong today')),
      h('p',{class:'small rudelink'}, h('a',{href:'#/away/rudeme'},'Rude or angry customer? What to do now ›'))]; // anchor 10 (a12): where she looked first
    // Round 28 (zv144, zv140 three rounds running): the "back" line and its Clear it sat between the box and the tick,
    // so everything moved under the mouse and a click meant for "Needed today" wiped the message. It now sits under Send.
    v.append(h('div',{class:'card'}, h('label',{class:'f'},qLab, q), addChg,
      whoRow, startRow, endRow,
      (mgr ? x => h('div',{role:'radiogroup','aria-label':'How soon?',class:'askhow'}, x, h('label',{class:'checkrow'}, fyi, h('span',null,'Just so you know (no answer needed)')), h('label',{class:'checkrow'}, plain, h('span',null,'Answer when you can'))) : x => x)(
        h('label',{class:'checkrow'}, urg, h('span',null,'Needed today (a customer is waiting, or it\'s money or safety)'))),
      h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:e => { if (nopin() && !WHO.test(q.value)){ whoShown(); whoSel.focus(); return notSent(pickFrom().length ? 'Pick your name first.' : 'Everyone already clocked out today. Ask the owner or a manager.'); }
        if (/I (started|stopped) at __/.test(q.value)){ fixShown(); startRow.hidden = false; const endOnly = both() && !/I started at __/.test(q.value); (endOnly ? endAt : startAt).focus();
          return notSent(/I started at __/.test(q.value) ? 'Pick your real start time first.' : 'Pick the time you stopped first.'); }
        const fix = /^TIME FIX:/.test(q.value.trim()), wm = stopFix() && q.value.match(WHO), wo = wm && outAt(wm[1]);
        if (wo) q.value = q.value.trim()+' (The app shows '+wm[1]+' already clocked out at '+wo+' today.)'; // the owner sees it
        const fy = mgr && fyi.checked && !fix; if (fy && !q.value.trim()) return notSent('Write the note first.');
        // w33 (a09): a "just so you know" note that asks something ("Can you cover Sat?") went out as FYI. Ask once, here.
        // fixw39 (anchor 27, a08): the choice was easy to miss. The note stays saved as a draft, Send says "Choose one first",
        // and the two choices come into view with the first one focused.
        if (fy && /\?/.test(q.value) && fyAsk.dataset.ok !== q.value){ const go = e.currentTarget, send = ans => { fyAsk.dataset.ok = q.value; if (ans){ fyi.checked = false; howFix(); } keep(); fyAsk.hidden = true; go.textContent = 'Send to the owner'; go.click(); };
          keep(); go.textContent = 'Choose one first';
          fyAsk.replaceChildren(h('p',{class:'small'}, h('b',null,'This has a question: want an answer?'), ' Your note is kept until you choose.'), h('div',{class:'row'},
            h('button',{class:'btn sm fyaskyes',type:'button',onclick:() => send(true)},'Ask for an answer'), h('button',{class:'btn ghost sm fyaskno',type:'button',onclick:() => send(false)},'Send as FYI')));
          fyAsk.hidden = false; fyAsk.scrollIntoView({block:'nearest'}); fyAsk.querySelector('button').focus({preventScroll:true});
          const back = () => { if (!fyAsk.hidden){ fyAsk.hidden = true; go.textContent = 'Send to the owner'; } }; q.addEventListener('input', back, {once:true}); [urg, plain].forEach(x => x && x.addEventListener('change', back, {once:true})); return; }
        let ok = false; try { ok = A.ownerAsk(fy ? 'FYI: '+q.value.trim().replace(/^FYI:\s*/i, '') : q.value, urg.checked && !fy, false, nopin() ? {tablet:true, noPin:true} : fy ? {fyi:true} : null); } catch(e){ console.error(e); return notSent('Something went wrong. Try again, or text the owner.'); }
        if (!ok) return notSent('Write the question first.'); clearTimeout(rt); sentAt = Date.now(); delete askMem[DK]; try { localStorage.removeItem(DK); } catch(e){} A.route();
        // Round 35 (zv174, zv170; council r76): after the fix nothing said what to do next, so people made a 0-minute punch.
        const cs = A.clockState ? A.clockState() : null;
        // Dec 27 (a12): not after this phone's clock-in was turned down: "Clock in now" would fail again (a loop)
        if (fix && cs && cs.refused) toast('Sent. '+(mgr || S().tier === 'lead' ? 'The owner adds' : 'A manager or the owner adds')+' your start time. Set the phone\'s time to automatic before you clock in again.');
        else if (fix && cs && !cs.in && /I started at/.test(q.value) && !/I stopped at/.test(q.value)) A.undoToast('Sent. Still working? Clock in now: the owner moves your start back to the time you picked.', () => { location.hash = '#/clock'; const err = A.clockInNow ? A.clockInNow(' The owner moves your start back to the time you picked.') : 'x'; if (err) setTimeout(() => A.toast('You are NOT clocked in yet. '+(/already/i.test(err) ? err : 'Tap Clock in on this page.')), 300); }, 60000, 'Clock in now'); // Round 36 (zv175, council r77): clocks in for real; Dec 27 (a12): the clock card says when it is saved, or that it was NOT
        else if (fix) toast('Sent. The owner fixes your time; until then it shows as waiting on your hours.'); }},'Send to the owner')),
      fyAsk, sendMsg, // fixp2 (p06): the pop-up message reads the send out once; this line is not read out a second time
      Date.now() - sentAt < 60000 ? h('p',{class:'chip calm sentok'},(A.savedWord || String)('Sent to the owner ✓ It is under '+myTitle()+' below.')) : null,
      restored,
      mgr ? h('details',{class:'small mgrown'}, h('summary',null,'Your own time (forgot to clock in, time wrong), or a rude customer'), staffBits) : staffBits,
      h('p',{class:'small muted'},'While you wait: money or customer calls ('+(A.noCounter() ? 'money back, extra work, running late' : 'refunds, discounts, deposits, a short drawer')+') are in ', h('a',{href:'#/away'},'Need a decision?'), ', with what you can do on your own. Safety first: call or text 911 if anyone is in danger.'),
      ready)); // wave 5 (zv289 #4): suggestions go last, so nothing you tap moves while you type
    if (textCard && mgr) v.append(textCard);
    if (A.brokeCard) v.append(A.brokeCard(A.param() === 'broke')); // wave 3 (zv274): a repair is not a question
    // fixp7 (p18): your own waiting question, sorted out without the owner: one tap closes it (Undo for 10 minutes).
    // Not a time fix, stop time or day off: those wait for the owner's OK.
    const solvedBtn = a => a.done || a.fyi || a.off || /^(?:TODAY: )?TIME FIX:|I stopped at \d/.test(a.q || '') ? null
      : h('button',{class:'btn quiet sm solvedme',type:'button','aria-label':'Solved it myself: '+String(a.q || '').replace(/^TODAY: /, '').slice(0, 80) /* fixp9 (p21): which question */,onclick:() => { Object.assign(a, {done:'reply', reply:SOLVED, repliedBy:String(A.me() || '').replace(' (sample)', ''), repliedAt:new Date().toISOString()}); A.save(); toast('Closed: the owner sees you solved it. Undo is next to it.'); A.route(); }},'Solved it myself', h('span',{class:'sr'}, ': '+String(a.q || '').replace(/^TODAY: /, '').slice(0, 80))); // fixp10 (p21): the text names it too
    // fixp6 (p13): a refund ask replaced by a store credit ask folds under the new one
    const mine0 = A.knowMine ? A.knowMine().slice(0, 10) : [], rpBy = new Map();
    if (A.awayAskReplaced) mine0.forEach(a => { const n = A.awayAskReplaced(a.id); if (n && mine0.some(b => b.id === n)) rpBy.set(a.id, n); });
    const mine = mine0.filter(a => !rpBy.has(a.id)), oldOf = a => mine0.filter(b => rpBy.get(b.id) === a.id);
    // Round 39 (zv181, zv184, zv190; council r82): answers are seen here, so the Home tile stops saying "answer for you"
    // Wave 2 (zv270): on a device that asks for PINs, your questions open with your PIN (shifts.js)
    const gate = mine.length && A.pinGate ? A.pinGate('My questions ('+mine.length+')') : null;
    if (gate) v.append(gate);
    else if (mine.length){ seeAnswers(mine);
      const myT = myTitle(); // anchor 11 (a08): an FYI is a note, not a question
      v.append(h('section',{class:'card','aria-label':myT}, h('h2',null,myT+' ('+mine.length+')'),
      // fixw35 (anchor 23, a11): an ask taken back with Undo is struck through and says so
      h('ul',{class:'list'}, mine.map(a => h('li',{class:a.back ? 'askback' : null}, a.back ? h('s',null,a.q) : h('span',null,a.q), A.askCust && A.askCust(a.id) ? h('span',{class:'small askcust'},' · '+A.askCust(a.id)) : null, ' ', h('span',{class:'chip'+(a.back ? ' grey' : a.done || a.fyi ? '' : ' amber')}, a.back ? 'Taken back' : a.fyi ? (a.done ? 'Seen' : 'Sent · no answer needed') : !a.done ? 'Waiting' : a.done === 'dismissed' ? 'Closed by '+(a.ansRank === 3 && a.repliedBy ? String(a.repliedBy).replace(' (sample)', '') : 'the owner') : a.done === 'closed' ? 'Done' : 'Answered'),
        a.back ? null : a.done === 'reply' ? h('p',{class:'small askanswer'}, h('b',null,(a.repliedBy || 'The owner')+': '), a.reply, a.reply === SOLVED && a.repliedAt && Date.now() - Date.parse(a.repliedAt) < 10 * 6e4 ? [' ', h('button',{class:'linkbtn solvedundo',type:'button',onclick:() => { delete a.done; delete a.reply; delete a.repliedBy; delete a.repliedAt; A.save(); A.route(); }},'Undo')] : null) // wave 1: a reply from Asked of you
          : a.done && !['dismissed','closed'].includes(a.done) ? h('a',{class:'small',href:'#/know/'+a.done},' see the answer') : solvedBtn(a),
        ...oldOf(a).map(b => h('details',{class:'askold'}, h('summary',{class:'small muted'},'Earlier ask: replaced by the store credit ask'), h('p',{class:'small muted'}, h('s',null,b.q))))))))); }
    // Wave 2 (zv267): a "Something's wrong" report from the checklist was sent, then nowhere to be found
    const reps = A.myReports ? A.myReports().slice(0, 10) : [];
    if (reps.length) v.append(h('section',{class:'card','aria-label':'My reports'}, h('h2',null,'My reports ('+reps.length+')'),
      h('p',{class:'small muted'},'What you sent with "Something\'s wrong" on the checklist or "Something broke". Managers see it on the checklist page, the owner in their Inbox.'),
      h('ul',{class:'list'}, reps.map(r => h('li',null, h('span',null, r.task+(r.note && r.note !== r.task ? ' · '+r.note : '')), ' ', h('span',{class:'small muted'}, A.fmtTime(r.at)), ' ',
        r.status === 'open' ? (A.delivery ? A.delivery('shifts', r) : h('span',{class:'chip amber'},'Open')) : h('span',{class:'chip calm'},'Handled'))))));
  }
  A.register({id:'frontdesk', name:'Front desk', what:'The everyday counter jobs in a few taps: customer pickups, checking in deliveries, and telling managers what ran out.', tiers:['staff','lead','manager','owner'],
    views:{ringup:{t:'Ring up a sale', ic:'🧾', render:ringup}, pickup:{t:'Customer pickup', ic:'🛍️', render:pickup}, checkin:{t:'Check in a delivery', ic:'📦', render:checkin}, out:{t:'We\'re out of…', ic:'📝', render:out}, cwant:{t:'Customer wants…', ic:'🙋', render:cwant, hidden:true}, needowner:{t:'I need the owner', ic:'✋', render:needowner}}});

  const SOLVED = 'Solved it myself. Nothing to do.';
  // Answers already looked at (per person, on this device), so a new answer stands out on Home.
  const seenKey = () => 'ss-asks-seen:'+A.me();
  const seenIds = () => { try { return JSON.parse(localStorage.getItem(seenKey()) || '[]'); } catch(e){ return []; } };
  function seeAnswers(mine){ const ids = mine.filter(a => a.done).map(a => a.id || a.at); try { localStorage.setItem(seenKey(), JSON.stringify(ids.slice(0, 50))); } catch(e){} }
  // Round 39 (zv181, zv184, zv190; council r82): Home never said a question was waiting or answered.
  A.badges.needowner = () => { const mine = A.knowMine ? A.knowMine() : []; if (!mine.length) return null;
    // fixp8 (p18): your own "Solved it myself" (or "I gave the cash") is not a new answer for you
    const self = a => !!a.repliedBy && A.samePerson(a.repliedBy, A.me());
    const seen = seenIds(), fresh = mine.filter(a => a.done && !a.back && !a.fyi && !self(a) && !seen.includes(a.id || a.at)).length, wait = mine.filter(a => !a.done && !a.fyi).length;
    // Anchor 7 (a11): "2 questions waiting" read as waiting for me. They are mine, sent and waiting; time fixes say so.
    // Dec 27 anchor 11 (a10): a note about someone else's open clock-in ("Told by …") is not your own time fix
    const fxs = mine.filter(a => !a.done && /^(?:TODAY: )?TIME FIX:/.test(a.q || '')), abt = fxs.map(a => (/^(?:TODAY: )?TIME FIX: (.+?)(?:'s clock-in from| is still clocked in at closing) .*Told by /.exec(a.q) || [])[1]).filter(Boolean);
    const fx = fxs.length - abt.length, qs = wait - fxs.length;
    const notes = abt.length ? (abt.length === 1 ? '1 note about '+abt[0]+'\'s clock-in' : abt.length+' notes about other people\'s clock-ins') : '';
    return fresh ? {t:'🔔 '+plural(fresh, 'answer for you', 'answers for you'), hot:true} : wait ? {t:[qs ? plural(qs, 'question', 'questions') : '', fx ? plural(fx, 'time fix', 'time fixes') : '', notes].filter(Boolean).join(' and ')+(A.offline && mine.some(a => !a.done && A.offline.notSent('knowhow', a.id)) ? ' saved on '+A.offline.where()+', not sent yet' : ' sent, waiting for the owner')} : null; }; // pass 3 (p05)
  // Counts on the Front desk tiles (shell.js): what is waiting behind each button.
  const plural = (n, one, many) => n+' '+(n === 1 ? one : many);
  A.badges.pickup = () => { const n = custs().reduce((t,c) => t + (c.orders||[]).filter(o => HERE.includes(o.status)).length, 0);
    return n ? {t:plural(n, 'on the hold shelf', 'on the hold shelf'), hot:true} : null; };
  // fixw33 (anchor 21, a12): her own half-done box read as "1 delivery due". One started (a surprise box, or items
  // counted) says "check-in not finished"; only the rest are deliveries due.
  A.badges.checkin = () => { const L = ships().filter(x => x.status !== 'done' && !x.desk), go = x => !!x.surprise || (x.lines || []).some(l => l.got), a = L.filter(go).length, n = L.length - a;
    return L.length ? {t:[n ? plural(n, 'delivery due', 'deliveries due') : '', a ? plural(a, 'check-in not finished', 'check-ins not finished') : ''].filter(Boolean).join(', '), hot:true} : null; };
  A.badges.out = () => { const n = REQ().filter(r => r.site === S().site && r.status === 'open').length; return n ? {t:plural(n, 'on the list', 'on the list')} : null; };
})();
