// Fast order (#/fast): talk or type a customer's whole order, and every book fills in: on the shelf or where to order it,
// our cost, the price, the day it gets here, one total and the words to say. Christian, Dec 22 2026: "a faster version of
// this in the app, set up just to do this as a specialty tool." Rules: app/fastorder.js, the same ones behind the Customer
// order button in Shopify. No AI and no waiting: the store's own data answers first, books never carried are looked up after.
// Signed in, it reads Shopify's synced counts and costs. Demo, or no internet: the inventory list kept on this device.
(function(){
  'use strict';
  const A = window.SSApp, FO = window.SSFastOrder, WB = window.SSWantBook, LO = window.SSListOrder;
  if (!A || !FO || !WB) return;
  const {h, head, toast, money, isoDay, uid} = A;
  const S = () => A.state(), today = () => isoDay(new Date());
  const isMgr = () => /^(manager|owner)$/.test(S().tier);
  const site = () => ((S().listorders || {})[S().site] || {}).set || {target:0.5, channels:{}};
  const offline = () => !A.sb || A.demo || navigator.onLine === false;
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const PAUSE = 500;

  const blank = () => ({text:'', fix:{}, used:null, open:'', name:'', contact:'', no:false});
  let d = blank(), ans = null, seq = 0, timer = null, rec = null;
  const getBook = async url => { try { const r = await Promise.race([fetch(url), new Promise(z => setTimeout(() => z(null), 5000))]); return r && r.ok ? await r.json() : null; } catch(e){ return null; } };
  const ask = find => FO.answer(d.text, offline() ? FO.listReader((S().inv || {})[S().site]) : FO.dbReader(A.sb),
    {today:today(), set:site(), fix:d.fix, usedOk:d.used, find:find ? getBook : null});

  function view(v){
    v.append(head('Customers · ' + A.site().name, 'Fast order', 'Say or type everything they want. It fills in: shelf or order, our cost, price, and the day it gets here.'));
    const ta = h('textarea',{rows:'4',maxlength:'1500','aria-label':'What do they want',placeholder:'after god 1 through 5, death note all in one, two of dune, by Friday, for Pat'}); ta.value = d.text;
    const status = h('p',{class:'small muted','aria-live':'polite'}), out = h('div',{class:'fastout'}), cam = h('div',{class:'camwrap'});
    // a late answer must not take the cursor out of the name box
    const paint = () => { const on = out.contains(document.activeElement) && document.activeElement.getAttribute('aria-label'); out.replaceChildren(...answerCards(redo)); const el = on && out.querySelector('[aria-label="' + on + '"]'); if (el) el.focus(); };
    // our own data first; books we never carried after, with the answer already on the screen
    const look = async () => {
      clearTimeout(timer); const mine = ++seq;
      if (!d.text.trim()){ ans = null; status.textContent = ''; return paint(); }
      status.textContent = 'Looking…';
      const show = a => { ans = a; if (a.name && !d.name) d.name = a.name; paint(); };
      let a = await ask(false); if (mine !== seq) return;
      a.finding = a.looking && !offline(); show(a);
      status.textContent = a.finding ? 'Looking up the ones we\'ve never carried…' : offline() && !A.demo ? 'No internet: using the counts saved on this device. Check the shelf.' : '';
      if (!a.finding) return;
      a = await ask(true); if (mine !== seq) return;
      show(a); status.textContent = '';
    };
    const redo = () => look();
    const set = t => { d.text = t; ta.value = t; look(); };
    ta.addEventListener('input', () => { d.text = ta.value; clearTimeout(timer); timer = setTimeout(look, PAUSE); });
    const mic = Rec ? h('button',{class:'btn',type:'button','aria-pressed':'false',onclick:() => {
      if (rec){ rec.stop(); return; }
      const before = d.text.trim(); rec = new Rec(); rec.lang = 'en-US'; rec.continuous = true; rec.interimResults = true;
      const end = () => { rec = null; mic.textContent = '🎤 Talk it in'; mic.setAttribute('aria-pressed', 'false'); };
      rec.onresult = e => { d.text = ta.value = (before ? before + '\n' : '') + Array.from(e.results).map(r => r[0].transcript.trim()).join(' '); clearTimeout(timer); timer = setTimeout(look, PAUSE); };
      rec.onerror = e => { if (e.error === 'not-allowed') toast('The microphone is blocked. Allow it for this site, or use the 🎤 on the keyboard.'); };
      rec.onend = end; rec.start(); mic.textContent = '■ Stop'; mic.setAttribute('aria-pressed', 'true'); }}, '🎤 Talk it in') : null;
    v.append(h('div',{class:'card grid'}, ta, h('div',{class:'row'}, mic,
      A.scanner ? A.scanner.camButton(code => { const i = LO.isbn13(code); if (i) set((d.text.trim() + '\n' + i).trim()); }, cam, {camText:'Scan a barcode'}) : null,
      h('button',{class:'btn ghost',type:'button',onclick:() => { if (rec) rec.stop(); seq++; d = blank(); ans = null; A.route(); }},'Start over')), cam,
      Rec ? null : h('p',{class:'small muted'},'To talk, tap the 🎤 on your keyboard.'), status), out);
    paint(); if (d.text) look();
  }

  const day = i => A.fmtDate(i);
  function answerCards(redo){
    if (!ans) return [];
    if (!ans.lines.length) return [h('div',{class:'card'}, h('p',null,'No book in that yet. Say a title, or put each book on its own line.'))];
    const t = ans.totals, list = h('div',{class:'card'}, h('h2',null, ans.needBy ? 'Needs it by ' + day(ans.needBy) : 'Ask when they need it'));
    const used = h('input',{type:'checkbox',checked:!!ans.usedOk}); used.addEventListener('change', () => { d.used = used.checked; redo(); });
    list.append(h('div',{class:'list'}, ans.lines.map(l => row(l, redo))), h('label',{class:'checkrow'}, used, 'Used copies are fine (only if they said so)'));
    const say = h('div',{class:'card soft'});
    if (ans.say) say.append(h('h2',null, money(t.total) + ' plus tax'), h('p',{class:'fastsay'}, '“' + ans.say + '”'));
    if (t.late) say.append(h('p',{class:'small'}, h('b',null,'Something here arrives after ' + day(ans.needBy) + '. '), 'Tell them before they say yes.'));
    if (isMgr() && t.margin != null) say.append(h('p',{class:'small muted'}, 'Costs us ' + money(t.cost) + ', ' + Math.round(t.margin * 100) + '% margin.'));
    if (t.pull) say.append(h('p',{class:'small'}, 'Pull ' + t.pull + ' from the shelf and ring ' + (t.pull === 1 ? 'it' : 'them') + ' up now.' + (t.get ? ' Take the ' + money(t.deposit) + ' deposit for the rest in Shopify.' : '')));
    if (t.get){
      const name = h('input',{type:'text',maxlength:'80',value:d.name,placeholder:'Their name','aria-label':'Customer name'}), contact = h('input',{type:'text',maxlength:'120',value:d.contact,placeholder:'Phone or email','aria-label':'Phone or email'});
      name.addEventListener('input', () => { d.name = name.value; }); contact.addEventListener('input', () => { d.contact = contact.value; });
      const wait = !!t.unknown || !!ans.finding;
      say.append(h('p',{class:'small'}, WB.STATEMENT.all), h('div',{class:'grid g2'}, name, contact),
        h('div',{class:'row'}, h('button',{class:'btn',type:'button',disabled:wait,onclick:() => save(false)}, 'They want ' + (t.get === 1 ? 'it' : 'them') + ': save the order'),
          h('button',{class:'btn ghost',type:'button',disabled:wait,onclick:() => { d.no = !d.no; redo(); }},'They said no')));
      if (d.no) say.append(h('div',{class:'seg',role:'group','aria-label':'Why they said no'}, Object.entries(WB.REASONS).map(([k, r]) => h('button',{type:'button',onclick:() => save(true, k)}, r))));
    }
    return [list, say];
  }
  function row(l, redo){
    const f = d.fix[l.key] || {}, put = x => { d.fix[l.key] = Object.assign({}, d.fix[l.key], x); redo(); }, p = l.pick;
    const bits = [];
    if (l.shelf) bits.push(l.order ? l.shelf + ' on the shelf' : 'On the shelf (' + l.have + ' here)');
    if (l.order) bits.push(l.state === 'price' ? 'Needs the cover price' : l.state === 'cost' ? 'Needs our cost' : 'Order ' + (l.shelf ? l.order + ' ' : '') + 'from ' + p.t + ', costs us ' + money(p.cost) + ' (' + Math.round(p.margin * 100) + '% at cover price), here about ' + day(p.at) + (p.fit === 'late' ? ', TOO LATE' : ''));
    else if (l.lastCost) bits.push('cost us ' + money(l.lastCost));
    if (l.raised) bits.push(money(l.raised) + ' over the cover price to keep the margin');
    const box = h('details',{class:'item', open:d.open === l.key || l.state !== 'ok'}, h('summary',null, h('b',null, (l.state === 'ok' ? money(l.price) : '?') + ' · ' + (l.title || l.ask) + (l.qty > 1 ? ' × ' + l.qty : '')), h('br'), h('span',{class:'small'}, bits.concat(l.notes).join(' · '))));
    box.addEventListener('toggle', () => { if (box.open) d.open = l.key; else if (d.open === l.key) d.open = ''; });
    const num = (label, val, on, step) => { const i = h('input',{type:'number',min:'0',step:step || '0.01',value:val || '',style:'max-width:8rem'}); i.addEventListener('change', () => on(+i.value || 0)); return h('label',{class:'f small'}, label, i); };
    const edit = h('div',{class:'row'}, num('How many', l.qty, n => put({qty:n}), '1'), l.shelf && l.list ? null : num('Cover price', l.list, n => put({list:n})));
    if (l.order && l.options.length){
      const pick = h('select',null, l.options.map(o => h('option',{value:o.id,selected:p && p.id === o.id}, o.t + (o.cost != null ? ': ' + money(o.cost) + ', ' : ', ') + 'about ' + day(o.at))));
      pick.addEventListener('change', () => put({pick:pick.value})); edit.append(h('label',{class:'f small'},'Get it from', pick));
      if (p && p.typeIt) edit.append(num('Our cost with shipping', (f.typed || {})[p.id], n => put({pick:p.id, typed:Object.assign({}, f.typed, {[p.id]:n})})));
    }
    if (!l.isbn){ const i = h('input',{type:'text',inputmode:'numeric',maxlength:'20',style:'max-width:11rem'}); i.addEventListener('change', () => LO.isbn13(i.value) ? put({isbn:i.value}) : toast('That ISBN doesn\'t check out. Look at the numbers again.')); edit.append(h('label',{class:'f small'},'ISBN', i)); }
    const btn = (t, on) => h('button',{class:'btn quiet sm',type:'button',onclick:on}, t);
    box.append(edit, h('div',{class:'row'}, l.shelf ? btn('It isn\'t on the shelf: order it', () => put({orderAll:true})) : null, !l.shelf && l.have ? btn('Found it on the shelf', () => put({orderAll:false})) : null,
      l.raised ? btn('Charge the cover price, ' + money(l.list), () => put({cover:true})) : null, btn('Take it off', () => put({off:true}))));
    return box;
  }
  function save(no, why){
    if (!no && !d.name.trim()) return toast('Add their name first, so you know who it\'s for');
    const s = S(); if (!s.wants || !Array.isArray(s.wants.list)) s.wants = {list:[]};
    const base = {site:s.site, at:new Date().toISOString(), by:A.me(), via:'fast order', said:ans.say, group:uid()};
    const add = FO.wants(ans, {name:d.name.trim(), contact:d.contact.trim()}, base, uid);
    if (no) add.forEach(x => { x.status = 'declined'; x.why = why; });
    s.wants.list.unshift(...add); A.save();
    if (rec) rec.stop();
    seq++; d = blank(); ans = null;
    toast(no ? 'Noted: ' + WB.REASONS[why] : isMgr() ? 'Saved. Approve it here to order.' : 'Sent to the owner for an OK', {mood:no ? 'worried' : 'happy'});
    if (no) A.route(); else A.go('wantbook');
  }

  A.register({id:'fast', name:'Fast order', what:'Talk or type a customer\'s whole order: every book fills in with shelf or order, our cost, the price and the day it gets here, one total and the words to say. No AI.', tiers:['staff','lead','manager','owner'],
    views:{fast:{t:'Fast order', ic:'🎤', render:view, area:'stock', group:'Ordering'}}});
  if (A.addScreenTips) A.addScreenTips({fast:'Talk the way they talk: titles, "one through five", "two of", when they need it, their name. Tap a book to change it. Read them the words, then save.'});
})();
