// Waiting for your OK (#/okay): Claude does the legwork overnight, a person taps OK.
// Christian, Dec 20 2026, after the AI council (8 AIs) on building Claude into the app: "ok" to the plan that the AI
// does the day-to-day jobs as DRAFTS in one list, and nothing reaches the store's orders, expenses or Shopify until a
// person taps OK. It never touches refunds, payments, tax settings or hiring. Every step is logged and can be undone,
// and the owner sets a monthly cap on what the AI may spend.
//
// What's in the list (supabase/okay.sql, supabase/functions/claude-nightly):
//   📦 Boxes that have likely arrived (free, nightly): OK opens Check in.                       shift lead and up
//   🧺 Reorder drafts, one per vendor (free, nightly): change any count, OK puts them on that
//      vendor's draft order (the same as Add to order by hand). Undo while the order is a draft. manager and up
//   🧾 Expense drafts read from receipt emails (Claude Haiku, nightly, inside the cap): fix the
//      amount, date or category, OK puts it in Expenses. Undo takes it out again.               manager and up
//   ✉️ Answers to supplier emails (plain rules first, Claude only when none fits): OK opens the answer in your own
//      email with everything filled in. You press Send there. Paste any email to answer it by hand.   manager and up
//   📣 One title a week worth telling people about, with what an ad would have to earn (free): OK makes it a social
//      post draft. An ad is started and paid for by a person in Facebook, never here.                 manager and up
//   🔧 Shopify fixes from the product fixer (its surest ones): OK sends it (owner), No dismisses. manager and up
//   ✳️ Suggestions from someone's own AI: counted here, decided on Connect your AI.
// Fix = OK with your changes, logged as a fix so the owner sees where Claude was off.
(function(){
  'use strict';
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, isoDay} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const rank = () => RANK[S().tier] || 1;
  const live = () => !A.demo && !!A.sb;
  const uid = () => (A.uid ? A.uid() : Math.random().toString(36).slice(2, 9));
  const money = n => (A.money ? A.money(n) : '$' + (+n || 0).toFixed(2));
  const when = s => (A.fmtTime ? A.fmtTime(s) : s);
  const day = s => (A.fmtDate ? A.fmtDate(s) : s);
  const CATS = () => ((A.D && A.D.EXP_CATS) || ['Other']);
  const JOBS = {
    arrivals:{ic:'📦', t:'Boxes that have likely arrived', ok:'Check it in', no:'Not yet', what:'From shipping emails: shipped 3 or more days ago and not checked in yet.'},
    reorder:{ic:'🧺', t:'Reorder drafts', ok:'OK, add to the order', no:'No', what:'Sold in the last 30 days, down to 1 or less, not on order. Change any count first; 0 leaves it off.'},
    receipts:{ic:'🧾', t:'Expenses from receipt emails', ok:'OK, add to Expenses', no:'Not an expense', what:'Claude read the email and filled these in. Check the amount against the email.'},
    replies:{ic:'✉️', t:'Emails to answer', ok:'Open in my email', no:'No answer needed', what:'The answer is written. Open it in your own email, read it once and press Send there. Nothing sends from here.'},
    ads:{ic:'📣', t:'Tell people about it', ok:'OK, make it a post', no:'Not this one', what:'Once a week: something people already buy that you have plenty of. The post is free. An ad is up to you, and only you can start one.'}
  };
  const CONF = {high:['calm','Sure'], medium:['amber','Likely'], low:['grey','Check this']};

  // ---------- demo: the same shapes, kept in this browser ----------
  function demo(){
    const s = S();
    if (!s.okDemo){
      const t = new Date(), ago = n => isoDay(new Date(t.getTime() - n * 864e5));
      s.okDemo = {cap:15, jobs:{arrivals:true, reorder:true, receipts:true, replies:true, ads:true}, spent:0.42, calls:31, log:[], items:[
        {id:1, job:'arrivals', min_rank:2, status:'waiting', confidence:'medium', made_at:t.toISOString(), title:'Box from Penguin Random House (PO-1042) has likely arrived (sample)',
          detail:'Shipped ' + day(ago(4)) + ' by UPS. Check it in when it\'s here. Special order for: Pat (sample). Tell them once it\'s checked in.', why:'It shipped 3 or more days ago and the order isn\'t checked in yet.',
          sources:[{t:'Shipping notice from Penguin Random House', href:'#/allin'}], payload:{po_number:'PO-1042', href:'#/receiving'}},
        {id:2, job:'reorder', min_rank:3, status:'waiting', confidence:'high', made_at:t.toISOString(), title:'Reorder draft for VIZ Media (Faire): 3 titles, 7 copies (sample)',
          why:'Each sold in the last 30 days, is down to 1 or less in Shopify, and isn\'t on any order yet.', sources:[{t:'Live Shopify stock and sales', href:'#/orders'}],
          payload:{vendor:'VIZ Media (Faire)', lines:[{item_key:'9781974700001', title:'Chainsaw Man, Vol. 1 (sample)', qty:4, sold30:5, available:1}, {item_key:'9781974700002', title:'Spy x Family, Vol. 1 (sample)', qty:2, sold30:2, available:0}, {item_key:'9781974700003', title:'Jujutsu Kaisen, Vol. 1 (sample)', qty:1, sold30:1, available:0}]}},
        {id:3, job:'receipts', min_rank:3, status:'waiting', confidence:'high', made_at:t.toISOString(), title:'Menards · $42.50 (sample)',
          detail:'shelf brackets · Paid ' + ago(2) + ' · Category: Supplies', why:'Read from an email from receipts@menards.com. Check the amount against the email before OK.',
          sources:[{t:'Email: Your Menards receipt (sample)'}], payload:{date:ago(2), amount:42.5, category:'Supplies', payee:'Menards', note:'shelf brackets'}}
      ]};
      A.save(true);
    }
    if (!s.okDemo.items.some(i => i.job === 'replies')){ // also for a sample list made before these two existed
      const at = new Date().toISOString();
      s.okDemo.items.push(
        {id:4, job:'replies', min_rank:3, status:'waiting', confidence:'medium', made_at:at, title:'Answer Dana Reed (sample)', detail:'They want your resale certificate and photos of your store.',
          why:'Only the first lines of the email are kept here. Read the whole email before you send.', sources:[{t:'Email: Your wholesale application (sample)'}],
          payload:{sender:'Dana Reed <dana@example.com>', subject:'Your wholesale application', body:'Thanks for applying! Could you please send your resale certificate and a photo of your storefront?', text:'', scam:false}},
        {id:5, job:'ads', min_rank:3, status:'waiting', confidence:'medium', made_at:at, title:'Tell people about The Night Circus (sample)',
          why:'6 sold in 90 days and 8 are on the shelf. A $20 ad pays for itself after 3 extra sales.', sources:[{t:'Live Shopify stock, price and cost'}],
          payload:{title:'The Night Circus (sample)', price:18, cost:9, available:8, sold90:6, usd:20, days:4}});
      A.save(true);
    }
    return s.okDemo;
  }

  // ---------- reads ----------
  async function load(all){
    if (!live()){ const d = demo(); return {items:d.items.filter(i => i.min_rank <= rank() && (i.status === 'waiting' || all)), fixes:0, drafts:0}; }
    try {
      const r = await A.outbox.seen('oklist|' + !!all, async () => { const {data, error} = await A.sb.rpc('ok_list', {p_all:!!all}); if (error) throw error; return data || {items:[], fixes:0, drafts:0}; });
      return Object.assign({}, r.data, {old:r.old ? r : null});
    } catch(e){ return {error:e.message, off:!!e.offline}; }
  }
  async function settings(){
    if (!live()){ const d = demo(); return {cap:d.cap, plan:PLAN_DEMO, jobs:d.jobs, budget:{cap:d.cap, plan:PLAN_DEMO, spent:d.spent, left:d.cap - d.spent, calls:d.calls}}; }
    if (navigator.onLine === false) return null;
    const {data} = await A.sb.rpc('ok_settings_get'); return data;
  }
  async function fixes(){
    if (!live() || rank() < 3 || navigator.onLine === false) return [];
    const {data} = await A.sb.from('product_fixes').select('id,title,kind,old_value,new_value,reason,confidence,status')
      .eq('status', 'open').eq('confidence', 'high').neq('kind', 'check').order('id').limit(8);
    return data || [];
  }

  // ---------- decisions ----------
  async function decide(i, ok, fix, result){
    if (!live()){
      const d = demo(), x = d.items.find(z => z.id === i.id); if (!x) return null;
      x.status = ok ? 'ok' : 'no'; x.decided_at = new Date().toISOString(); x.result = result || null;
      d.log.unshift({at:x.decided_at, who:A.me ? A.me() : 'you', action:ok ? (fix ? 'fix' : 'ok') : 'no', note:x.title}); A.save(true); return x;
    }
    const {data, error} = await A.sb.rpc('ok_decide', {p_id:i.id, p_ok:ok, p_fix:fix || null, p_result:result || null});
    if (error){ toast(A.netFail(error) ? 'No connection, so this is still waiting. Your changes are still on the screen. Tap it again when you\'re back online.' : words(error.message)); return null; }
    return data;
  }
  async function undo(i){
    if (i.job === 'ads' && i.result && i.result.post_id && !dropPost(i.result.post_id)){ toast('That post already went out, so it can\'t come back here.'); return false; }
    if (i.job === 'receipts' && i.result && i.result.exp_id){
      const s = S(); s.exp = (s.exp || []).filter(e => e.id !== i.result.exp_id); A.save();
    }
    if (!live()){
      const d = demo(), x = d.items.find(z => z.id === i.id); if (x){ x.status = 'waiting'; x.result = null; x.decided_at = null; }
      d.log.unshift({at:new Date().toISOString(), who:'you', action:'undo', note:i.title}); A.save(true); return true;
    }
    const {error} = await A.sb.rpc('ok_undo', {p_id:i.id});
    if (error){ toast(words(error.message)); return false; }
    if (i.job === 'replies') await mailDone(i, false);
    return true;
  }
  const PLAN_DEMO = 15; // the AI a plan includes each month in the demo (live: ok_settings.plan_usd, set by us)
  const WORDS = {'over-plan':'That is more than your plan includes. Your plan pays for the AI up to its amount; a lower cap is fine.', 'already-sent':'That order was already sent to the vendor, so it can\'t come off here. Change it with the vendor.', 'too-old':'Undo works for 7 days.',
    'manager-only':'That needs the Store manager level or higher.', 'lead-only':'That needs the Shift lead level or higher.', 'nothing-to-add':'Every count is 0, so nothing would be added. Tap No instead.',
    'already-ok':'Someone already said OK to this one.', 'already-no':'Someone already said No to this one.', 'not-in-draft':'Only titles in Claude\'s draft can be added here.'};
  const words = m => { const k = Object.keys(WORDS).find(w => String(m).includes(w)); return k ? WORDS[k] : 'Not saved: ' + m; };

  // Expenses: put it where the same thing typed by hand goes, and hand back its id for Undo.
  function addExpense(p){
    const s = S(), id = uid();
    s.exp = s.exp || [];
    s.exp.push({id, site:s.site, date:p.date, cat:p.category || 'Other', amt:+p.amount, note:String(p.note || '').slice(0, 120), payee:p.payee || '', pay:'', by:(A.me ? A.me() : '') || 'team', status:'ok', src:'ai'});
    A.save();
    return id;
  }
  const dupExpense = p => (S().exp || []).some(e => e.date === p.date && Math.abs((+e.amt || 0) - (+p.amount || 0)) < 0.01);

  // ---------- one tap for the sure ones ----------
  // Only what Claude is sure of, only what stays inside the app and can be undone: reorder drafts go on a draft order
  // (nothing is sent) and expenses go in Expenses. A likely double, an arrival, or anything less than sure is left.
  const sure = i => i.status === 'waiting' && i.confidence === 'high' && (i.job === 'reorder' || (i.job === 'receipts' && +(i.payload || {}).amount > 0 && !!i.payload.date && !dupExpense(i.payload)));
  async function okSure(list){
    let n = 0;
    for (const i of list){
      if (!sure(i)) continue; // checked again: two emails about one purchase must not both go in
      if (i.job === 'receipts'){
        const id = addExpense(i.payload);
        if (!(await decide(i, true, null, {exp_id:id}))){ const s = S(); s.exp = (s.exp || []).filter(e => e.id !== id); A.save(); continue; }
      } else if (!(await decide(i, true, null))) continue;
      n++;
    }
    return n;
  }
  function sureCard(list, redraw){
    const mine = list.filter(sure); if (mine.length < 2 || rank() < 3) return null;
    const r = mine.filter(i => i.job === 'reorder').length, e = mine.length - r;
    const b = h('button',{class:'btn',type:'button'}, 'OK the ' + mine.length + ' sure ones');
    b.addEventListener('click', async () => { b.disabled = true; const n = await okSure(mine);
      toast(n + ' done. To undo one, tap Show the last 7 days.'); redraw(); });
    return h('div',{class:'card'}, h('h2',null, mine.length + ' that Claude is sure of'),
      h('p',{class:'small'}, [r ? r + ' reorder draft' + (r > 1 ? 's' : '') + ' go on the vendor\'s draft order' : '', e ? e + ' expense' + (e > 1 ? 's' : '') + ' ($' + mine.filter(i => i.job === 'receipts').reduce((t, i) => t + +i.payload.amount, 0).toFixed(2) + ') go in Expenses' : ''].filter(Boolean).join(', and ') + '. Nothing is sent or paid, and each one can be undone.'),
      h('div',{class:'row'}, b));
  }
  // Customer orders that need a person right now, each with its next step as a button (trace.js, customer-order.js).
  function ordersCard(){
    if (!window.SSTrace || !SSTrace.open || !A.viewOn('trace')) return null;
    let list = []; try { list = SSTrace.open().filter(x => x.verdict.level === 'red' || x.verdict.level === 'amber'); } catch(e){ return null; }
    if (!list.length) return null;
    list.sort((a, b) => (a.verdict.level === 'red' ? 0 : 1) - (b.verdict.level === 'red' ? 0 : 1));
    return h('div',{class:'card'}, h('h2',null, '📝 Customer orders to act on (' + list.length + ')'),
      h('p',{class:'small muted'}, 'The text is already written. You tap Send in your own messages, so it comes from the store.'),
      h('div',{class:'list'}, list.slice(0, 5).map(x => SSTrace.card(x))),
      list.length > 5 ? h('p',{class:'small'}, h('a',{href:'#/trace'}, 'See all ' + list.length)) : null);
  }
  function postsLine(){
    const n = window.SSAreas ? SSAreas.needsList().filter(x => x.href === '#/social' && /waiting for your OK/.test(x.t)) : [];
    return n.length ? h('div',{class:'card'}, h('h2',null, '📣 ' + n[0].t), h('div',{class:'row'}, h('a',{class:'btn sm',href:'#/social'}, 'Look at them'))) : null;
  }
  const restockLine = () => rank() >= 3 && A.viewOn('restock') ? h('p',{class:'small'}, '🔁 Want the whole restock at once? ', h('a',{href:'#/restock'}, 'Restock'), ' puts what sold on one ticked list.') : null;

  // ---------- emails to answer ----------
  // The email address book in the app stays the person's own: this only fills in a new message there.
  const storeInfo = () => { const f = k => { try { return (A.facts && A.facts.get(k)) || ''; } catch(e){ return ''; } };
    return {name:A.site().name, me:String((A.me && A.me()) || '').replace(/\s*\(.*$/, ''), address:f('business.street') && f('business.city') ? [f('business.street'), f('business.city'), [f('business.state'), f('business.zip')].filter(Boolean).join(' ')].filter(Boolean).join(', ') : ''}; };
  const mailHref = (to, subject, text) => 'mailto:' + encodeURIComponent(to || '').replace(/%40/g, '@') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(String(text).replace(/\n/g, '\r\n'));
  // "dealt with" on the supplier's page too (catalog.js reads the same tick)
  async function mailDone(i, done){ const id = i.payload && i.payload.mail_id; if (live() && id) await A.sb.from('vendor_mail').update({done}).eq('id', id); }
  // r: from SSDrafts.reply. The box to change, what to do first, and the two ways out of the app.
  function answerBox(r, onOpen){
    const ta = h('textarea',{rows:'8', maxlength:'3000', 'aria-label':'Your answer'}, r.text);
    const open = h('a',{class:'btn sm', href:mailHref(r.to, r.subject, r.text)}, 'Open in my email');
    ta.addEventListener('input', () => { open.href = mailHref(r.to, r.subject, ta.value); });
    open.addEventListener('click', () => { A.copy && r.text.length > 1500 && A.copy(ta.value); if (onOpen) onOpen(ta.value); });
    const copy = h('button',{class:'btn ghost sm', type:'button', onclick:e => A.copy(ta.value, e.target)}, 'Copy');
    return {ta, open, copy, el:h('div',null, h('p',{class:'small'}, 'To: ', r.to ? h('b',null, r.to) : 'add the address in your email', h('br'), 'Subject: ' + r.subject), ta,
      r.todo.length ? h('ul',{class:'small'}, r.todo.map(t => h('li',null, t))) : null)};
  }
  const SCAM = '⚠️ This one asks for money details or a sign-in, or says bank details changed. Don\'t answer it. Call them on a number you already have, not one in the email.';
  // Answer any email by hand: works with no AI and no internet. Nothing pasted is kept.
  function pasteCard(){
    if (rank() < 3 || !window.SSDrafts) return null;
    const ta = h('textarea',{rows:'5', maxlength:'20000', 'aria-label':'The email you got', placeholder:'Paste the email here. The From and Subject lines help.'}), out = h('div',{class:'grid', role:'status'});
    const go = h('button',{class:'btn sm', type:'button'}, 'Write my answer');
    go.addEventListener('click', async () => {
      const m = SSDrafts.parsePaste(ta.value); if (m.body.length < 10) return toast('Paste the email first');
      let r = SSDrafts.reply(m, storeInfo()), note = r.known ? '' : 'This isn\'t one of the usual asks, so here is a start to finish yourself.';
      if (r.scam) return out.replaceChildren(h('p',{class:'msg small'}, SCAM));
      if (!r.known && live() && A.ai && A.ai.ready()){
        go.disabled = true; go.textContent = 'Writing…';
        try { const {data, error} = await A.sb.functions.invoke('claude-nightly', {body:{action:'reply', text:ta.value}});
          if (!error && data && data.scam) return out.replaceChildren(h('p',{class:'msg small'}, SCAM));
          if (!error && data && data.reply){ r = SSDrafts.reply(Object.assign({text:data.reply}, m), storeInfo()); note = 'Claude wrote this one. Fill in anything in [brackets] and check every fact.'; }
        } catch(e){ /* the start above still works */ } finally { go.disabled = false; go.textContent = 'Write my answer'; }
      }
      const b = answerBox(r); out.replaceChildren(...[note ? h('p',{class:'small muted'}, note) : null, b.el, h('div',{class:'row'}, b.open, b.copy)].filter(Boolean));
    });
    return h('details',{class:'card'}, h('summary',null, '✉️ Got an email to answer? Paste it'), h('p',{class:'small muted'}, 'Works without AI or internet for the usual asks. What you paste isn\'t kept.'), ta, h('div',{class:'row'}, go), out);
  }

  // ---------- telling people ----------
  function addPost(p, caption, usd){
    const x = S().social = S().social || {}, id = uid(); x.posts = x.posts || [];
    const nets = ((x.settings || {})[S().site] || {}).nets || {facebook:true, instagram:true};
    x.posts.push({id, site:S().site, by:A.me ? A.me() : 'team', at:new Date().toISOString(), kind:'pick', item:p.title, caption, photo:null, nets:Object.keys(nets).filter(n => nets[n]), status:'waiting', note:'', boost:usd > 0 ? {usd, days:p.days || 4, need:SSDrafts.payback(p, usd).need} : null});
    A.save(); return id;
  }
  function dropPost(id){ const x = S().social || {}, p = (x.posts || []).find(y => y.id === id); if (p && p.status === 'posted') return false;
    if (p){ x.posts = x.posts.filter(y => y !== p); A.save(); } return true; }

  // ---------- one item ----------
  function itemCard(i, redraw){
    const J = JOBS[i.job] || {ic:'•', ok:'OK', no:'No'}, c = CONF[i.confidence] || CONF.medium, done = i.status !== 'waiting';
    const box = h('div',{class:'item'});
    box.append(h('div',{class:'row'}, h('b',null, J.ic + ' ' + i.title), done ? h('span',{class:'chip ' + (i.status === 'ok' ? 'calm' : 'grey')}, i.status === 'ok' ? 'OK' : 'No') : i.job === 'replies' || i.job === 'ads' ? null : h('span',{class:'chip ' + c[0]}, c[1])));
    if (i.detail && i.job !== 'reorder') box.append(h('p',{class:'small', style:'white-space:pre-line'}, i.detail));
    if (i.why) box.append(h('p',{class:'small muted'}, 'Why: ' + i.why));
    if ((i.sources || []).length) box.append(h('p',{class:'small muted'}, 'From: ', ...i.sources.map((s, k) => [k ? ' · ' : '', s.href ? h('a',{href:s.href}, s.t) : s.t]).flat()));
    if (done){
      box.append(h('p',{class:'small muted'}, (i.status === 'ok' ? 'OK' : 'No') + (i.decided_by ? ' by ' + i.decided_by : '') + (i.decided_at ? ' · ' + when(i.decided_at) : '')));
      if (i.status === 'ok' && i.job === 'replies') box.append(h('p',{class:'small muted'}, 'Undo puts it back on this list. It can\'t take back an email you sent.'));
      if (i.status === 'ok' && i.job !== 'arrivals') box.append(h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:async () => { if (await undo(i)){ toast('Undone. It\'s waiting again.'); redraw(); } }}, 'Undo')));
      return box;
    }

    // what the person can change before OK
    let read = () => null;
    if (i.job === 'reorder'){
      const lines = (i.payload && i.payload.lines) || [], ins = {};
      box.append(h('div',{class:'list small'}, lines.map(l => {
        const q = h('input',{type:'number', min:'0', max:'99', value:String(l.qty), 'aria-label':'Copies of ' + l.title, style:'width:4.5em'}); ins[l.item_key] = q;
        return h('label',{class:'row'}, q, ' ', h('span',null, l.title), h('span',{class:'muted'}, ' · ' + l.sold30 + ' sold, ' + l.available + ' left'));
      })));
      read = () => { const ch = lines.some(l => +ins[l.item_key].value !== +l.qty); return ch ? {lines:lines.map(l => ({item_key:l.item_key, qty:Math.max(0, Math.min(99, Math.round(+ins[l.item_key].value || 0)))}))} : null; };
    }
    let rec = null;
    if (i.job === 'receipts'){
      const p = i.payload || {};
      const amt = h('input',{type:'number', step:'0.01', min:'0.01', value:String(p.amount), 'aria-label':'Amount', style:'width:7em'});
      const dt = h('input',{type:'date', value:p.date || '', 'aria-label':'Date paid'});
      const cat = h('select',{'aria-label':'Category'}, CATS().map(k => h('option',{value:k, selected:k === p.category}, k)));
      const who = h('input',{type:'text', value:p.payee || '', 'aria-label':'Paid to', maxlength:'80'});
      box.append(h('div',{class:'row small'}, h('label',null,'Amount ', amt), h('label',null,'Paid ', dt), h('label',null,'Category ', cat), h('label',null,'To ', who)));
      if (dupExpense(p)) box.append(h('p',{class:'msg small'}, '⚠️ Expenses already has ' + money(p.amount) + ' on ' + day(p.date) + '. If it\'s the same purchase, tap Not an expense.'));
      rec = () => ({date:dt.value || p.date, amount:+amt.value, category:cat.value, payee:who.value.trim(), note:p.note || ''});
      read = () => { const r = rec(); return r.amount !== +p.amount || r.date !== p.date || r.category !== p.category || r.payee !== (p.payee || '') ? {amount:r.amount, date:r.date, category:r.category, payee:r.payee} : null; };
    }

    if (i.job === 'replies' && window.SSDrafts){
      const p = i.payload || {}, no = h('button',{class:'btn ghost sm',type:'button'}, p.scam ? 'I took care of it' : J.no);
      no.addEventListener('click', async () => { if (await decide(i, false)){ await mailDone(i, true); toast('Set aside. It won\'t come back.'); redraw(); } });
      if (p.scam){ box.append(h('p',{class:'msg small'}, SCAM), h('div',{class:'row'}, no)); return box; }
      if (p.body) box.append(h('details',{class:'small'}, h('summary',null, 'What they wrote'), h('p',null, p.body)));
      const r = SSDrafts.reply(p, storeInfo());
      const b = answerBox(r, async text => { if (await decide(i, true, text !== r.text ? {text:text.slice(0, 1200)} : null, {opened:true})){ await mailDone(i, true); toast('It\'s in your email. Read it once and press Send there.'); redraw(); } });
      box.append(b.el, h('div',{class:'row'}, b.open, b.copy, no));
      return box;
    }
    let ad = null;
    if (i.job === 'ads' && window.SSDrafts){
      const p = i.payload || {}, it = Object.assign({store:A.site().name}, p); let k = 0;
      const ta = h('textarea',{rows:'4', maxlength:'1800', 'aria-label':'What the post says'}, SSDrafts.words(it, 0));
      const usd = h('input',{type:'number', min:'0', max:'500', step:'5', value:String(p.usd || 20), 'aria-label':'Ad budget in dollars', style:'width:6em'}), pay = h('p',{class:'small', role:'status'});
      const tell = () => { const n = +usd.value || 0, q = SSDrafts.payback(p, n);
        pay.textContent = !n ? 'No ad: just the free post.' : q.need === null ? 'This doesn\'t leave enough to pay for an ad. Keep it to the free post.'
          : 'Each sale leaves ' + money(q.each) + ' after its cost. The ad has to bring ' + q.need + ' extra sale' + (q.need > 1 ? 's' : '') + ' to pay for itself' + (q.fits ? '.' : ', and you only have ' + p.available + '. Spend less.'); };
      usd.addEventListener('input', tell); tell();
      box.append(ta, h('div',{class:'row'}, h('button',{class:'linkbtn',type:'button',onclick:() => { ta.value = SSDrafts.words(it, ++k); }}, 'Say it another way')),
        h('label',{class:'row small'}, 'If you run an ad, spend $', usd), pay);
      const usual = ta.value; ad = () => ({caption:ta.value.trim(), usd:Math.max(0, Math.min(500, +usd.value || 0))});
      read = () => { const a = ad(); return a.caption !== usual || a.usd !== +(p.usd || 20) ? a : null; };
    }

    const okBtn = h('button',{class:'btn sm',type:'button'}, J.ok), noBtn = h('button',{class:'btn ghost sm',type:'button'}, J.no);
    okBtn.addEventListener('click', async () => {
      okBtn.disabled = true;
      try {
        const fix = read();
        if (i.job === 'receipts'){
          const r = rec();
          if (!(r.amount > 0) || !r.date) return toast('Fill in the amount and the date first.');
          const id = addExpense(r);
          const x = await decide(i, true, fix, {exp_id:id});
          if (!x){ const s = S(); s.exp = (s.exp || []).filter(e => e.id !== id); A.save(); return; }
          toast('Added to Expenses. Add the receipt photo there if you have it.');
        } else if (i.job === 'reorder'){
          if (!live()){ await decide(i, true, fix); toast('Added to the vendor\'s order (sample: nothing real changes in the demo).'); }
          else { const x = await decide(i, true, fix); if (!x) return; const r = x.result || {}; toast('Added to ' + ((i.payload || {}).vendor || 'the vendor') + '\'s draft order' + (r.skipped ? ' (' + r.skipped + ' not in the title list yet, add those by hand)' : '') + '. It isn\'t sent until you send it.'); }
        } else if (i.job === 'ads'){
          const a = ad(); if (!a.caption) return toast('Write what the post says first.');
          const id = addPost(i.payload || {}, a.caption, a.usd);
          if (!(await decide(i, true, fix, {post_id:id}))){ dropPost(id); return; }
          toast('It\'s a draft post. Add a photo, then it\'s ready to go out.');
          if (A.viewOn('social')){ location.hash = '#/post/edit=' + id; return; }
        } else {
          if (!(await decide(i, true, fix))) return;
          if (i.payload && i.payload.href){ location.hash = i.payload.href; return; }
        }
        redraw();
      } finally { okBtn.disabled = false; }
    });
    noBtn.addEventListener('click', async () => { if (await decide(i, false)){ toast('Set aside. It won\'t come back.'); redraw(); } });
    box.append(h('div',{class:'row'}, okBtn, noBtn));
    return box;
  }

  // ---------- the product fixer's surest fixes ----------
  function fixCard(list, total, redraw){
    if (rank() < 3 || !total) return null;
    const card = h('div',{class:'card'}, h('h2',null,'🔧 Shopify fixes (' + total + ')'));
    card.append(h('p',{class:'small'}, 'The product fixer checks every product each hour (barcodes, costs, prices, doubles). ' + (rank() >= 4 ? 'OK sends one fix to Shopify; Undo is on the Product fixer screen.' : 'Only the owner sends fixes to Shopify; you can set one aside.')));
    const box = h('div',{class:'list'});
    list.forEach(f => {
      const ok = h('button',{class:'btn sm',type:'button', disabled:rank() < 4 ? true : null}, 'OK, send to Shopify');
      ok.addEventListener('click', async () => {
        ok.disabled = true;
        try {
          const {data:ids, error} = await A.sb.rpc('approve_fixes', {p_ids:[f.id], p_picks:{}});
          if (error) return toast('Not sent: ' + A.plain(error.message));
          if (ids && ids.length){ const {data:r, error:e2} = await A.sb.functions.invoke('shopify-sync', {body:{action:'apply', ids}}); if (e2) await A.fnToast('shopify-sync', e2); else toast(r && r.applied ? 'Sent to Shopify' : 'Queued; see the Product fixer screen'); }
          redraw();
        } finally { ok.disabled = false; }
      });
      box.append(h('div',{class:'item'}, h('b',null, f.title), h('span',{class:'small'}, ' ' + f.kind + ': ' + (f.old_value || '(blank)') + ' → ' + f.new_value), f.reason ? h('p',{class:'small muted'}, f.reason) : null,
        h('div',{class:'row'}, ok, h('button',{class:'btn ghost sm',type:'button',onclick:async () => { const {error} = await A.sb.rpc('dismiss_fixes', {p_ids:[f.id]}); if (error) toast(error.message); else { toast('Set aside'); redraw(); } }}, 'No'))));
    });
    card.append(box, h('p',{class:'small'}, h('a',{href:'#/productfix'}, total > list.length ? 'See all ' + total + ' on the Product fixer screen' : 'Open the Product fixer screen')));
    return card;
  }

  // ---------- the owner's cap and switches ----------
  function capCard(st, redraw){
    if (!st || rank() < 3) return null;
    const b = st.budget || {}, pct = b.cap ? Math.min(100, Math.round((b.spent || 0) / b.cap * 100)) : 0;
    const card = h('div',{class:'card'}, h('h2',null,'What Claude costs this month'));
    const plan = b.plan != null ? b.plan : st.plan;
    card.append(h('p',null, h('b',null, money(b.spent || 0)), ' of ' + money(b.cap || 0) + ' this month · ' + (b.calls || 0) + ' AI calls'),
      h('div',{class:'meter', role:'img', 'aria-label':pct + '% of the cap used', style:'height:8px;background:var(--line,#ddd);border-radius:4px'}, h('div',{style:'height:8px;border-radius:4px;background:var(--accent,#2f5d50);width:' + pct + '%'})),
      h('p',{class:'small muted'}, (plan != null ? 'Your plan includes ' + money(plan) + ' of AI a month; you never pay Claude yourself or need a key. ' : '') +
        'Every AI helper in the app counts here (Ask, reading photos and papers, note tidying, the phone line, these overnight drafts). Arrivals, reorder drafts, ad ideas and the usual email answers are free plain checks. At the limit each helper switches to its by-hand way until the 1st; nothing stops working.'));
    if (rank() < 4) return card;
    const most = st.plan != null ? +st.plan : 500;
    const cap = h('input',{type:'number', min:'0', max:String(most), step:'1', value:String(st.cap), 'aria-label':'Monthly AI limit in dollars', style:'width:6em'});
    const sw = k => { const c = h('input',{type:'checkbox', checked:(st.jobs || {})[k] !== false}); return [c, h('label',{class:'row small'}, c, ' ' + JOBS[k].ic + ' ' + JOBS[k].t)]; };
    const boxes = Object.keys(JOBS).map(sw);
    const save = h('button',{class:'btn sm',type:'button'}, 'Save');
    save.addEventListener('click', async () => {
      const p = {cap:+cap.value, jobs:Object.fromEntries(Object.keys(JOBS).map((k, n) => [k, boxes[n][0].checked]))};
      if (!(p.cap >= 0 && p.cap <= most)) return toast('The limit is $0 to ' + money(most) + ' a month (what your plan includes).');
      if (!live()){ Object.assign(demo(), p); A.save(true); toast('Saved'); return redraw(); }
      const {error} = await A.sb.rpc('ok_settings_set', {p}); if (error) toast(WORDS[(String(error.message).match(/over-plan|bad-cap|owner-only/) || [])[0]] || error.message); else { toast('Saved'); redraw(); }
    });
    const run = h('button',{class:'btn ghost sm',type:'button'}, 'Run tonight\'s checks now');
    run.addEventListener('click', async () => {
      if (!live()) return toast('Runs in the signed-in app (sample list here).');
      run.disabled = true; run.textContent = 'Checking…';
      try {
        const {data, error} = await A.sb.rpc('ok_run_now'); if (error) return toast(error.message);
        const {data:r, error:e2} = await A.sb.functions.invoke('claude-nightly', {body:{action:'now'}});
        if (e2) await A.fnToast('claude-nightly', e2);
        toast((data.arrivals || 0) + ' arrivals, ' + (data.reorder || 0) + ' reorder drafts, ' + (data.ads || 0) + ' ad ideas' + (r ? ', ' + (r.replies || 0) + ' email answers, ' + (r.made || 0) + ' expense drafts' + (r.why ? ' (' + r.why + ')' : '') : ''));
        redraw();
      } finally { run.disabled = false; run.textContent = 'Run tonight\'s checks now'; }
    });
    card.append(h('details',null, h('summary',null,'Owner: AI limit and nightly jobs'),
      h('label',{class:'f'}, 'Monthly AI limit ($, up to your plan)', cap), ...boxes.map(b2 => b2[1]), h('div',{class:'row'}, save, run),
      h('p',{class:'small muted'}, 'Every night at about 1 AM. Claude never sends, orders, pays, refunds or changes tax settings; it only drafts for this list.')));
    return card;
  }

  async function logCard(){
    if (rank() < 3) return null;
    let list = [];
    if (!live()) list = demo().log; else if (navigator.onLine === false) return null; else { const {data} = await A.sb.rpc('ok_log_list'); list = data || []; }
    const card = h('details',{class:'card'}, h('summary',null,'Everything that happened (log)'));
    const W = {made:'Claude drafted', ok:'OK', fix:'OK with changes', no:'No', undo:'Undone', run:'Nightly run', cap:'Stopped at the cap'};
    card.append(list.length ? h('div',{class:'list'}, list.slice(0, 80).map(l => h('div',{class:'item small'}, (W[l.action] || l.action) + ' · ' + (l.note || '') + ' · ' + (l.who || '') + ' · ' + when(l.at))))
      : h('p',{class:'small muted'},'Nothing yet. Each draft, OK, change, No and Undo shows here with who and when.'));
    return card;
  }

  function view(v){
    v.append(head('Today', 'Waiting for your OK', 'Claude did the legwork overnight. Nothing here goes anywhere until you tap OK.'));
    const body = h('div',{class:'grid'}, h('p',{class:'muted', role:'status'}, 'Checking…')); v.append(body);
    const ui = {all:false};
    const redraw = async () => {
      const more = Promise.all([settings(), fixes()]).catch(() => [null, []]), d = await load(ui.all), out = [];
      const [st, fx] = d.off || d.old ? [null, []] : await more; // with no connection those only make the list wait
      if (d.off){ const pc = pasteCard(); body.replaceChildren(A.offCard({what:'The list of things waiting for your OK', by:'nothing on it goes anywhere without you, so it can wait. You can still order, answer an email or add an expense yourself.', hand:[['Order list', '#/tobuy'], ['Add an expense', '#/expenses']].filter(x => A.viewOn(x[1].slice(2))), retry:redraw}), ...[ordersCard(), postsLine(), pc].filter(Boolean)); return; }
      if (d.error){ body.replaceChildren(h('div',{class:'card'}, h('p',{class:'small'}, 'Couldn\'t load the list. The owner may need the database update (Setup guide below).'), h('p',{class:'small muted'}, d.error))); return; }
      const items = d.items || [], waiting = items.filter(i => i.status === 'waiting'), orders = ordersCard();
      if (d.old) out.push(A.outbox.asOf(d.old));
      out.push(h('p',{class:'msg small'}, '🔒 Claude drafts, you decide. It never sends, orders, pays, refunds or changes tax settings, and every step is logged. ' + (waiting.length ? waiting.length + ' waiting.' : orders ? 'No drafts waiting.' : 'All caught up.')));
      const sc = sureCard(items, redraw); if (sc) out.push(sc);
      if (orders) out.push(orders);
      Object.keys(JOBS).forEach(k => {
        const mine = items.filter(i => i.job === k); if (!mine.length) return;
        out.push(h('div',{class:'card'}, h('h2',null, JOBS[k].ic + ' ' + JOBS[k].t + ' (' + mine.filter(i => i.status === 'waiting').length + ')'), h('p',{class:'small muted'}, JOBS[k].what), h('div',{class:'list'}, mine.map(i => itemCard(i, redraw)))));
      });
      const pl = postsLine(); if (pl) out.push(pl);
      const ec = pasteCard(); if (ec) out.push(ec);
      const rl = restockLine(); if (rl) out.push(rl);
      if (!waiting.length && !orders && !pl) out.push(h('div',{class:'card'}, h('h2',null,'Nothing waiting'), h('p',{class:'small'}, 'Each night Claude looks for boxes that have likely arrived, titles to reorder, receipts and emails to answer, and drafts them here. Check back in the morning.')));
      const fc = fixCard(fx, d.fixes || 0, redraw); if (fc) out.push(fc);
      if (d.drafts) out.push(h('p',{class:'small'}, '✳️ ' + d.drafts + ' suggestion' + (d.drafts > 1 ? 's' : '') + ' from someone\'s own AI: ', h('a',{href:'#/connectai'}, 'decide on Connect your AI')));
      const cc = capCard(st, redraw); if (cc) out.push(cc);
      const lc = d.old ? null : await logCard(); if (lc) out.push(lc);
      out.push(h('p',{class:'small'}, h('button',{class:'btn ghost sm',type:'button',onclick:() => { ui.all = !ui.all; redraw(); }}, ui.all ? 'Hide the ones decided' : 'Show the last 7 days (to undo one)'), ' · ', h('a',{href:'#/guide/oklist'},'Setup guide for the owner (one time)')));
      body.replaceChildren(...out);
    };
    redraw();
  }

  A.register({id:'okay', name:'Waiting for your OK', what:'Claude does the legwork overnight (boxes that have likely arrived, reorder drafts, expenses from receipt emails, answers to supplier emails, one thing a week to advertise) and a person taps OK before anything reaches orders, expenses or Shopify. Emails and ads are drafts only: a person sends them and pays for them. Logged, undoable, with a monthly cap.', tiers:['lead','manager','owner'],
    views:{okay:{t:'Waiting for your OK', ic:'✅', render:view, min:'lead', area:'home', group:'Start here'}}});
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => { if (t.modules && !t.modules.includes('okay')) t.modules.push('okay'); });

  // Today's "needs you": how many are waiting at your level
  let n = null, at = 0;
  if (window.SSAreas) SSAreas.needs.push(() => {
    if (rank() < 2) return [];
    if (!live()){ const d = S().okDemo; n = d ? d.items.filter(i => i.status === 'waiting' && i.min_rank <= rank()).length : rank() > 2 ? 5 : 1; }
    else if (n === null || Date.now() - at > 5 * 60e3){ at = Date.now(); if (n === null) n = 0; load(false).then(d => { n = ((d && d.items) || []).filter(i => i.status === 'waiting').length; }); }
    return n ? [{t:n + ' thing' + (n > 1 ? 's' : '') + ' Claude drafted, waiting for your OK', href:'#/okay', area:'home'}] : [];
  });
  // fixp8 (p19): the count for the owner's one inbox line on Today (glance.js): the same number as Needs you
  A.okayWaiting = () => { if (rank() < 2) return 0; if (live()) return n || 0; const d = S().okDemo; return d ? d.items.filter(i => i.status === 'waiting' && i.min_rank <= rank()).length : rank() > 2 ? 5 : 1; };
  window.SSOkay = {addExpense, dupExpense, JOBS};
})();
