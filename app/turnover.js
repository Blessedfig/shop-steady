// Turnover between guests (#/turnover), for rental and service locations. A written
// checklist for cleaning a rental, with the supply list and its costs built in, so nobody has to ask by text.
//
// So the app asks at the moment the work happens:
//   1. Start a turnover for a unit. Tick the steps (upkeep-data.js TURNOVER: each has its why and, where one exists, the
//      how-to lesson). "How I do it" on any step saves the cleaner's own way right there (type, or talk with the phone
//      keyboard's mic); the next person sees it under the step. Knowledge leaves her head while her hands are on it.
//   2. Before you leave: tap what's low (the usual kit and guest supplies are one tap each), and anything broken or left
//      behind. Finish. The owner never has to ask.
//   3. Supplies asked for (manager and owner): OK to buy or Not now; copy the shopping list; "I bought these" opens
//      Expenses with the category, note and unit filled in. Take the receipt photo (receiptread.js fills the amount and
//      store), save, and the items are marked bought against that receipt. The expense is on this location, so the books
//      keep the rentals apart from the store, with the unit on it.
//   4. Asked vs bought: each item shows who asked, when, and the receipt that covered it.
// Data: shared doc 'upkeep'[site] (upkeep.js): units[], turns[], notes{stepId:[{t,by,at}]}, supplies[].
(function(){
  const A = window.SSApp, U = window.SSUpkeepData; if (!A || !U) return;
  const {h, head, toast, isoDay} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => (RANK[S().tier] || 1) >= 3;
  const now = () => new Date().toISOString();
  const X = (site) => { const s = S(); site = site || s.site; s.upkeep = s.upkeep || {}; const x = s.upkeep[site] = s.upkeep[site] || {};
    ['units', 'turns', 'supplies'].forEach(k => x[k] = x[k] || []); x.notes = x.notes || {}; return x; };
  const peek = () => { const x = ((S().upkeep || {})[S().site]) || {}; return {units:x.units || [], turns:x.turns || [], supplies:x.supplies || [], notes:x.notes || {}}; };
  const who = () => String(A.me() || '').replace(/ \(sample\)$/, '');
  const open = () => peek().turns.find(t => !t.end) || null;
  const fmtT = iso => { try { return A.clockAt(iso); } catch(e){ return ''; } };
  const fmtD = iso => { try { return new Date(iso).toLocaleDateString(undefined, {month:'short', day:'numeric'}); } catch(e){ return ''; } };
  const mins = t => t.end ? Math.round((new Date(t.end) - new Date(t.start)) / 60000) : null;
  const lesson = id => id && window.SSBasicsData && SSBasicsData.lessons[id] ? '#/lesson/' + id : null;
  // k08 (round 2): the cleaning company's own 16-step list sat under "Turnover between guests"
  const homes = () => !!(A.cleansHomes && A.cleansHomes()), livesIn = name => homes() && !(A.isHome && !A.isHome(name));
  // "Saving…", then "Saved": a tick looked lost on another phone a few seconds later. One line that stays across redraws.
  const savedEl = h('p', {class:'small muted to-saved', role:'status'}); let savT = 0;
  const sayPut = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  function saving(){ clearTimeout(savT); const t0 = Date.now(), live = A.sb && !A.demo && A.sync && A.sync.changes;
    const look = () => { if (!live || !A.sync.changes()) return sayPut(savedEl, '✓ Saved');
      sayPut(savedEl, navigator.onLine === false || Date.now() - t0 > 20000 ? 'Saved on this phone. It sends when the internet is back.' : 'Saving…'); savT = setTimeout(look, 700); };
    if (live) sayPut(savedEl, 'Saving…'); savT = setTimeout(look, live ? 700 : 0); }
  const MONEY = n => '$' + (+n || 0).toFixed(2);
  // a unit's own list (units.js + rental-data.js, Dec 7): the standard steps plus the ones the rules and its features add
  const R = window.SSRentalData, infoOf = name => (A.unitInfo && A.unitInfo(name)) || null;
  const stepsFor = (name, home) => home ? U.homeSteps() : R ? R.steps(U.TURNOVER, infoOf(name) || {}) : U.TURNOVER;

  // ---------- supplies: pure helpers (tests/upkeep-test.js) ----------
  // add asked-for items, skipping one already asked for (not yet bought) for the same unit
  function ask(list, items, unit, by, at, mk){ const added = [];
    items.map(t => String(t || '').trim()).filter(Boolean).forEach(item => {
      if (list.some(s => s.item.toLowerCase() === item.toLowerCase() && s.unit === unit && ['asked', 'ok'].includes(s.status))) return;
      const s = {id:mk(), item, unit, by, at, status:'asked'}; list.push(s); added.push(s); });
    return added; }
  // after a receipt: mark the chosen items bought against that expense
  function bought(list, ids, exp){ list.filter(s => ids.includes(s.id)).forEach(s => { s.status = 'bought'; s.exp = exp.id; s.boughtAt = exp.date; s.amt = null; }); }
  // the expense note and unit for a set of items
  function expFill(items){ const units = [...new Set(items.map(s => s.unit).filter(Boolean))];
    return {cat:'Cleaning and janitorial', note:((homes() ? 'Cleaning supplies: ' : 'Turnover supplies: ') + items.map(s => s.item).join(', ') + (units.length ? ' (' + units.join(', ') + ')' : '')).slice(0, 120), unit:units.join(', ')}; }

  // ---------- 1 + 2: the turnover ----------
  function stepRow(t, st, redraw){
    const x = peek(), notes = x.notes[st.id] || [], done = !!(t.done || {})[st.id];
    const cb = h('input', {type:'checkbox', class:'gtick', checked:done, 'aria-label':'Done: ' + st.t});
    cb.addEventListener('change', () => { const T = X().turns.find(z => z.id === t.id); T.done = T.done || {}; if (cb.checked) T.done[st.id] = true; else delete T.done[st.id]; A.save(true); saving(); redraw(); });
    const noteBox = h('div', {class:'to-note', hidden:true});
    const ta = h('textarea', {rows:'2', maxlength:'400', 'aria-label':'How you do it: ' + st.t, placeholder:'How you do it here (type, or tap the mic on your keyboard and say it)'});
    noteBox.append(ta, h('div', {class:'row'}, h('button', {type:'button', class:'btn sm', onclick:() => { const v = ta.value.trim(); if (!v) return toast('Type or say how you do it first.');
      const N = X().notes; (N[st.id] = N[st.id] || []).push({t:v, by:who(), at:now()}); A.save(true); toast('Saved. The next person sees it here.'); redraw(); }}, 'Save'),
      h('button', {type:'button', class:'btn quiet sm', onclick:() => { noteBox.hidden = true; }}, 'Cancel')));
    const g = lesson(st.guide);
    return h('li', {class:done ? 'done' : ''},
      h('label', {class:'gstep'}, cb, h('span', null, st.t, st.level === 'law' ? h('span', {class:'chip un-lvl un-law', title:'Wisconsin\'s lodging rule asks for this'}, '⚖️ law') : null, h('span', {class:'small muted to-why'}, 'Why: ' + st.why))),
      notes.length ? h('ul', {class:'small to-notes'}, notes.slice(-3).map(n => h('li', null, h('b', null, n.by + ': '), n.t))) : null,
      h('div', {class:'row to-acts'}, g ? h('a', {class:'small', href:g}, 'How to do it →') : null,
        h('button', {type:'button', class:'linkbtn small', onclick:() => { noteBox.hidden = false; ta.focus(); }}, notes.length ? '✏️ Add to how we do it' : '✏️ How I do it')),
      noteBox);
  }
  function finishCard(t, redraw){
    const low = new Set();
    const chip = item => { const b = h('button', {type:'button', class:'chip to-low', 'aria-pressed':'false'}, item);
      b.addEventListener('click', () => { if (low.has(item)) low.delete(item); else low.add(item); b.setAttribute('aria-pressed', String(low.has(item))); b.classList.toggle('on', low.has(item)); }); return b; };
    const other = h('input', {type:'text', maxlength:'80', placeholder:'Something else (e.g. light bulbs)', 'aria-label':'Something else that is low'});
    const issue = h('textarea', {rows:'2', maxlength:'400', placeholder:t.home ? 'What, and which room (optional)' : 'Broken, stained, missing, or left by the guest (optional)', 'aria-label':t.home ? 'Broken or damaged' : 'Broken or left behind'});
    // k08: 2 of 16 ticked still said "Cleaning done. Thank you!"
    const leftBox = h('div', {class:'msg warn to-left', role:'alert', hidden:true});
    const finish = (btn, go) => { const T = X().turns.find(z => z.id === t.id), L = stepsFor(t.unit, t.home).filter(x => x.id !== 'low' && !((T || {}).done || {})[x.id]); if (!L.length) return go();
      leftBox.hidden = false; leftBox.replaceChildren(h('p', null, h('b', null, L.length + (L.length > 1 ? ' steps are' : ' step is') + ' not ticked.'), ' ' + L.slice(0, 3).map(x => x.t.split('. ')[0].replace(/\.$/, '')).join('. ') + (L.length > 3 ? '. And ' + (L.length - 3) + ' more.' : '.')),
        h('div', {class:'row'}, h('button', {type:'button', class:'btn quiet sm', onclick:go}, 'Finish anyway'), h('button', {type:'button', class:'btn sm', onclick:() => { leftBox.hidden = true; const el = document.querySelector('.to-steps li:not(.done)'); if (el) el.scrollIntoView({block:'center'}); }}, 'Go back to them'))); leftBox.scrollIntoView({block:'nearest'}); };
    return h('div', {class:'card to-finish'}, h('h2', null, 'Before you leave'),
      h('p', null, h('b', null, 'Anything low or out?'), ' Tap each one. It goes straight on the supply list, so nobody has to ask.'),
      h('p', {class:'small muted'}, 'Cleaning kit'), h('div', {class:'row to-chips'}, U.SUPPLIES.kit.map(chip)),
      ...(t.home ? [] : [h('p', {class:'small muted'}, 'For guests'), h('div', {class:'row to-chips'}, [...new Set(U.SUPPLIES.guest.concat(R ? R.chipsFor(infoOf(t.unit)) : []))].map(chip))]), other,
      h('p', null, h('b', null, t.home ? 'Anything broken or damaged?' : 'Anything broken or left behind?')), issue,
      h('div', {class:'row'}, h('button', {type:'button', class:'btn', onclick:e => finish(e.currentTarget, () => {
        const x = X(), T = x.turns.find(z => z.id === t.id), items = [...low].concat(other.value.trim() ? [other.value.trim()] : []);
        T.end = now(); T.by = T.by || who(); T.low = items; T.issue = issue.value.trim(); { const L = stepsFor(T.unit, T.home).filter(s => s.id !== 'low'); T.n = L.length; T.doneN = L.filter(s => (T.done || {})[s.id]).length; } // round 3: the last line has no tick box, so 15 of 16 was the most
        const added = ask(x.supplies, items, T.unit, who(), isoDay(new Date()), A.uid);
        if (items.length && A.lowTick) A.lowTick(items.join(', ')); A.save(true); sayPut(savedEl, ''); toast((t.home ? 'Cleaning done' : 'Turnover done') + (added.length ? '. ' + added.length + ' on the supply list' : '') + '. Thank you!'); redraw(); })}, t.home ? 'Finish cleaning' : 'Finish turnover')), leftBox);
  }
  // the whole list to read, before (or without) starting one
  const readCard = () => h('details', {class:'card to-read', open:!peek().turns.length || null}, h('summary', null, h('b', null, 'The steps, in order'), h('span', {class:'small muted'}, ' · read them any time')),
    ...Object.entries(U.TURN_ROOMS).flatMap(([k, [ic, name]]) => { const L = U.homeSteps().filter(x => x.room === k); return L.length ? [h('h3', null, ic + ' ' + name), h('ol', {class:'small'}, L.map(x => h('li', null, x.t, h('div', {class:'muted'}, 'Why: ' + x.why))))] : []; }));
  function startHouse(redraw){
    const x = peek(), start = u => { if (!X().units.includes(u)) X().units.push(u); X().turns.push({id:A.uid(), unit:u, by:who(), start:now(), done:{}, home:livesIn(u) || undefined}); A.save(true); saving(); redraw(); };
    const nm = h('input', {type:'text', maxlength:'40', placeholder:'e.g. Garcia house', 'aria-label':'House name'});
    return h('div', {class:'card'}, h('h2', null, 'Start cleaning a house'), x.units.length ? h('p', {class:'small'}, 'Which house?') : null,
      x.units.length ? h('div', {class:'row'}, x.units.map(u => h('button', {type:'button', class:'btn', onclick:() => start(u)}, u))) : null,
      h('label', {class:'f'}, x.units.length ? 'Another house' : 'Which house?', nm), h('button', {type:'button', class:'btn quiet sm', onclick:() => { const v = nm.value.trim(); if (!v){ nm.focus(); return toast('Type a name for the house.'); } start(v); }}, 'Start'));
  }
  function startCard(redraw){
    const x = peek(), card = h('div', {class:'card'}, h('h2', null, 'Start a turnover'));
    // "Someone lives here": a house cleaning client. The rental list had the crew empty their fridge and check their drawers.
    const lives = h('input', {type:'checkbox', checked:!!(x.turns.length ? x.turns[x.turns.length - 1].home : A.noCounter && A.noCounter())});
    card.append(h('label', {class:'checkrow to-lives'}, lives, h('span', null, 'Someone lives here ', h('span', {class:'small muted'}, '(their food, drawers and closets are left alone)'))));
    if (x.units.length) card.append(h('p', {class:'small'}, 'Which unit?'), h('div', {class:'row'}, x.units.map(u => h('button', {type:'button', class:'btn', onclick:() => {
      X().turns.push({id:A.uid(), unit:u, by:who(), start:now(), done:{}, home:lives.checked || undefined}); A.save(true); redraw(); }}, u))));
    const nm = h('input', {type:'text', maxlength:'40', placeholder:x.units.length ? 'Another unit' : 'The unit\'s name, e.g. Unit A', 'aria-label':'Unit name'});
    card.append(h('div', {class:'row'}, nm, h('button', {type:'button', class:'btn quiet sm', onclick:() => { const v = nm.value.trim(); if (!v) return toast('Type the unit\'s name.');
      if (!X().units.includes(v)) X().units.push(v); A.save(true); redraw(); }}, x.units.length ? 'Add unit' : 'Add')));
    return card;
  }
  function turnCard(t, redraw){
    const all = stepsFor(t.unit, t.home).filter(s => s.id !== 'low'), n = all.length, d = all.filter(s => (t.done || {})[s.id]).length, info = infoOf(t.unit);
    const card = h('div', {class:'card'}, h('h2', null, t.unit + (t.home ? ' · house cleaning' : ' · turnover')),
      h('p', {class:'small muted'}, 'Started ' + fmtT(t.start) + ' by ' + t.by + ' · ' + d + ' of ' + n + ' done'),
      savedEl, h('div', {class:'gprog' + (d === n ? ' all' : '')}, h('div', {class:'gprog-bar'}, h('span', {style:'width:' + Math.round(d / n * 100) + '%'}))));
    Object.entries(U.TURN_ROOMS).forEach(([k, [ic, name]]) => { const steps = all.filter(s => s.room === k && s.id !== 'low'); if (!steps.length) return;
      card.append(h('h3', null, ic + ' ' + name), h('ol', {class:'gsteps to-steps'}, steps.map(st => stepRow(t, st, redraw)))); });
    // what's different about this unit, before the first step
    const house = t.home ? [['How you get in', info && info.entry], ['Pets', info && info.pets], ['Products', info && info.products], ['Extras', info && (info.extras || []).join(', ')]].filter(r => r[1]) : [];
    const know = info && (house.length || (info.quirks || []).length || info.checkout || info.supplies) ? h('div', {class:'card to-know'}, h('h2', null, 'Before you start: ' + t.unit), ...house.map(([a, b]) => h('p', {class:'small'}, h('b', null, a + ': '), b)),
      info.checkin && !t.home ? h('p', {class:'small'}, h('b', null, 'Next guest can arrive at '), (m => m ? ((+m[1] + 11) % 12 + 1) + (m[2] === '00' ? '' : ':' + m[2]) + (+m[1] < 12 ? ' AM' : ' PM') : info.checkin)(String(info.checkin).match(/^(\d{1,2}):(\d{2})$/))) : null, info.supplies ? h('p', {class:'small'}, h('b', null, 'Supplies and spare linens: '), info.supplies) : null,
      (info.quirks || []).length ? h('ul', {class:'small'}, info.quirks.map(q => h('li', null, q))) : null,
      h('a', {class:'small', href:'#/units/' + encodeURIComponent(t.unit)}, t.home ? 'This house\'s whole sheet →' : 'This unit\'s whole sheet →')) : null;
    return [know, card, finishCard(t, redraw),
      h('p', {class:'small'}, h('button', {type:'button', class:'linkbtn small', onclick:() => { if (!confirm(t.home ? 'Cancel this cleaning? Ticks are lost.' : 'Cancel this turnover? Ticks are lost.')) return; const x = X(); x.turns = x.turns.filter(z => z.id !== t.id); A.save(true); redraw(); }}, t.home ? 'Cancel this cleaning' : 'Cancel this turnover'))].filter(Boolean); // no sheet for this unit: nothing (it printed "null")
  }

  // ---------- 3 + 4: supplies ----------
  function suppliesCard(redraw){
    const x = peek(), asked = x.supplies.filter(s => s.status === 'asked'), ok = x.supplies.filter(s => s.status === 'ok');
    const card = h('div', {class:'card to-supplies', id:'to-supplies'}, h('h2', null, 'Supplies asked for'));
    if (!asked.length && !ok.length) card.append(h('p', {class:'small muted'}, 'Nothing asked for right now. Items tapped as low at the end of a ' + (homes() ? 'cleaning' : 'turnover') + ' show up here.'));
    const line = (s, btns) => h('div', {class:'item'}, h('b', null, s.item), h('span', {class:'small muted'}, (s.unit ? s.unit + ' · ' : '') + 'asked by ' + s.by + ', ' + fmtD(s.at + 'T12:00:00')), btns ? h('div', {class:'row'}, btns) : null);
    const set = (s, st) => { const z = X().supplies.find(q => q.id === s.id); z.status = st; A.save(true); redraw(); };
    if (asked.length) card.append(h('h3', {class:'small'}, 'New'), h('div', {class:'list'}, asked.map(s => line(s, [
      h('button', {type:'button', class:'btn sm', onclick:() => set(s, 'ok')}, 'OK to buy'), h('button', {type:'button', class:'btn quiet sm', onclick:() => set(s, 'no')}, 'Not now')]))),
      asked.length > 1 ? h('button', {type:'button', class:'btn quiet sm', onclick:() => { X().supplies.forEach(s => { if (s.status === 'asked') s.status = 'ok'; }); A.save(true); redraw(); }}, 'OK all ' + asked.length) : '');
    if (ok.length){
      const picks = new Set(ok.map(s => s.id));
      card.append(h('h3', {class:'small'}, 'To buy'), h('div', {class:'list'}, ok.map(s => h('label', {class:'checkrow'},
        h('input', {type:'checkbox', checked:true, onchange:e => { if (e.target.checked) picks.add(s.id); else picks.delete(s.id); }}), h('span', null, s.item, h('span', {class:'small muted'}, s.unit ? ' · ' + s.unit : ''))))),
        h('div', {class:'row'},
          h('button', {type:'button', class:'btn quiet sm', onclick:() => A.copy ? A.copy(ok.map(s => '- ' + s.item + (s.unit ? ' (' + s.unit + ')' : '')).join('\n'), 'Shopping list copied') : null}, 'Copy shopping list'),
          h('button', {type:'button', class:'btn sm', onclick:() => { if (!picks.size) return toast('Tick what you bought.');
            S().upkeepBuy = {site:S().site, ids:[...picks]}; A.save(true); location.hash = '#/expenses'; }}, '🧾 I bought these: log the receipt')),
        h('p', {class:'small muted'}, 'Opens Expenses with everything filled in except the amount. Take the receipt photo and the app reads it. Saved on this location\'s books, with the unit.'));
    }
    return card;
  }
  function historyCard(){
    const x = peek(), done = x.supplies.filter(s => ['bought', 'no'].includes(s.status)).slice(-30).reverse();
    if (!done.length) return null;
    const exp = id => (S().exp || []).find(e => e.id === id);
    return h('details', {class:'card'}, h('summary', null, h('b', null, 'Asked vs bought'), h('span', {class:'small muted'}, ' · last ' + done.length)),
      h('div', {class:'list'}, done.map(s => { const e = s.exp && exp(s.exp);
        return h('div', {class:'item'}, h('b', null, s.item), h('span', {class:'small muted'}, (s.unit ? s.unit + ' · ' : '') + 'asked ' + fmtD(s.at + 'T12:00:00') + ' by ' + s.by),
          h('div', {class:'small'}, s.status === 'no' ? h('span', {class:'chip grey'}, 'Not bought') :
            [h('span', {class:'chip calm'}, 'Bought ' + fmtD(s.boughtAt + 'T12:00:00')), e ? ' on a ' + MONEY(e.amt) + ' receipt' + (e.payee ? ' from ' + e.payee : '') + (e.receipt ? ' (photo kept)' : '') : '']));
      })));
  }
  function recentCard(){
    const x = peek(), done = x.turns.filter(t => t.end).slice(-8).reverse(); if (!done.length) return null;
    return h('details', {class:'card'}, h('summary', null, h('b', null, homes() ? 'Recent cleanings' : 'Recent turnovers'), h('span', {class:'small muted'}, ' · ' + done.length)),
      h('div', {class:'list'}, done.map(t => h('div', {class:'item'}, h('b', null, t.unit + ' · ' + fmtD(t.start)), h('span', {class:'small muted'}, t.by + ' · ' + mins(t) + ' min · ' + (t.doneN || 0) + ' of ' + (t.n || U.TURNOVER.length) + ' steps'),
        t.low && t.low.length ? h('div', {class:'small'}, 'Low: ' + t.low.join(', ')) : null, t.issue ? h('div', {class:'small'}, '⚠️ ' + t.issue) : null))));
  }

  function view(v){
    v.append(homes() ? head('Today · ' + A.site().name, 'Clean a house', 'The steps in order, each with its why. Your own notes stay for the next person.') : head('Today · ' + A.site().name, 'Turnover between guests', 'Every step with its why, your own notes on how you do it, and the supply list filled in as you go.'));
    const body = h('div', {class:'grid'}); v.append(body);
    const redraw = () => body.replaceChildren(...draw());
    const draw = () => { const out = [], t = open();
      if (t) out.push(...turnCard(t, redraw)); else if (homes()) out.push(startHouse(redraw), readCard()); else out.push(startCard(redraw));
      if (isMgr()){ out.push(suppliesCard(redraw)); const hc = historyCard(); if (hc) out.push(hc); }
      const rc = recentCard(); if (rc) out.push(rc);
      out.push(h('p', {class:'small'}, h('a', {href:'#/units'}, homes() ? 'Houses you clean: each one\'s sheet →' : 'Your units: each one\'s sheet →'), ' · ', ...(homes() ? [] : [h('a', {href:'#/teach'}, 'Teach it: answer the turnover questions once →'), ' · ']), h('a', {href:'#/upkeep'}, 'Cleaning guides →')));
      return out; };
    redraw();
    if (A.param && A.param() === 'supplies') setTimeout(() => { const el = document.getElementById('to-supplies'); if (el) el.scrollIntoView({block:'start'}); }, 50);
  }

  A.register({id:'turnover', name:'Turnover between guests', what:'A step-by-step checklist for cleaning a rental between guests, with the why for each step, the cleaner\'s own notes, and a supply list filled in at the end of each turnover. Supplies bought are logged with the receipt to the rental\'s books, by unit.', tiers:['staff','lead','manager','owner'],
    views:{turnover:{t:'Turnover between guests', ic:'🛏️', render:view, area:'home', group:'Run the shift'}}});
  // on for rental and service locations only (a store turns it on under Modules if it has rooms to turn over)
  const svc = A.D && A.D.BUSINESS_TYPES && A.D.BUSINESS_TYPES.services; if (svc && svc.modules && !svc.modules.includes('turnover')) svc.modules.push('turnover');

  // Expenses (inventory.js): fill in the form for supplies being bought, and mark them bought once the expense is saved.
  const pending = () => { const b = S().upkeepBuy; return b && b.site === S().site && b.ids && b.ids.length ? b : null; };
  A.expPrefill = (form, cat) => { const b = pending(); if (!b) return null;
    const items = peek().supplies.filter(s => b.ids.includes(s.id)); if (!items.length){ delete S().upkeepBuy; return null; }
    const f = expFill(items); cat.value = f.cat; form.note.value = f.note;
    return h('p', {class:'msg small'}, (homes() ? '🧽 Logging cleaning supplies: ' : '🛏️ Logging turnover supplies: ') + items.map(s => s.item).join(', ') + '. Take the receipt photo, check the amount, then Add expense. ',
      h('button', {type:'button', class:'linkbtn small', onclick:() => { delete S().upkeepBuy; A.save(true); A.route(); }}, 'Not these'));
  };
  A.expSaved = x => { const b = pending(); if (!b) return; const list = X().supplies, items = list.filter(s => b.ids.includes(s.id));
    x.unit = expFill(items).unit; x.supplies = b.ids.slice(); bought(list, b.ids, x); delete S().upkeepBuy; };

  // Round 3 (k08): a cleaning still going had nothing on Today to get back to it
  if (window.SSAreas) SSAreas.needs.push(() => { const t = homes() && A.viewOn('turnover') && open(); if (!t || !(isMgr() || A.samePerson(t.by, who()))) return [];
    const L = stepsFor(t.unit, t.home).filter(s => s.id !== 'low'); return [{first:!isMgr(), t:'Cleaning ' + t.unit + ': ' + L.filter(s => (t.done || {})[s.id]).length + ' of ' + L.length + ' done' + (isMgr() ? ' (' + t.by + ')' : '. Keep going'), href:'#/turnover', area:'home'}]; });
  // supplies asked for at a house and not bought yet, for "Supplies are low" (frontdesk.js): one list, not two
  A.askedSupplies = () => homes() ? peek().supplies.filter(s => ['asked', 'ok'].includes(s.status)) : [];
  // Things that need you: supplies asked for, and a turnover that found something broken or left behind
  if (window.SSAreas) SSAreas.needs.push(() => { if (!isMgr() || !A.viewOn || !A.viewOn('turnover')) return [];
    const x = peek(), out = [], n = x.supplies.filter(s => s.status === 'asked').length;
    if (n) out.push({t:n + ' supply item' + (n > 1 ? 's' : '') + ' asked for after ' + (homes() ? 'cleanings' : 'turnovers'), href:'#/turnover/supplies', area:'home'});
    x.turns.filter(t => t.end && t.issue && !t.seen && Date.now() - new Date(t.end) < 7 * 864e5).forEach(t => out.push({t:t.unit + ': ' + t.issue.slice(0, 60), href:'#/turnover', area:'home'}));
    return out; });

  const help = () => A.addScreenTips && A.addScreenTips({turnover:'Tick each step as you go. "How I do it" saves your own way for the next person. Before you leave, tap what\'s low: it goes on the supply list for the owner.'});
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', help); else help();
  window.SSTurnover = {ask, bought, expFill};
})();
