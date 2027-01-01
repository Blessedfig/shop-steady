// Connect your AI (#/connectai): hook up your own Claude or ChatGPT to the store.
// Christian, Dec 6 2026: "hook up and integrate your Claude, go for it."
//   1. The owner's switch: on or off, the highest level an AI connection may act at, and whether it may suggest changes.
//   2. Waiting for you: changes an AI suggested (a customer note, an order-list line, an expense). Nothing reaches the
//      store's records until a person taps Accept here (Christian's data rule: AI only fills fixed fields, a person
//      confirms). Accept puts it where the app puts the same thing typed by hand: Quick notes, the running order list,
//      Expenses. Shift leads and up see notes and order lines; managers and up see expenses.
//   3. Connect it: step by step for Claude and for ChatGPT, with the address to paste and things to ask.
//   4. Your connections (disconnect one) and, for the owner, the log of what each AI looked at.
// Server: supabase/functions/store-mcp; database: supabase/ai-connect.sql; the "Allow?" page: connect-ai.html.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, isoDay} = A;
  const S = () => A.state();
  const T = () => window.SSConnectAI || {APPS:{}, TRY:[], CAN:{}, SERVER:() => ''};
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const LEVEL = {staff:'Front desk', lead:'Shift lead', manager:'Store manager', owner:'Owner'};
  const rank = () => RANK[S().tier] || 1;
  const uid = () => (A.uid ? A.uid() : 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  const live = () => !A.demo && A.sb;

  // ---------- demo: the same shapes, kept in this browser ----------
  function demoData(){ const s = S(); if (!s.aiDemo){ const t = isoDay(new Date());
    s.aiDemo = {on:true, cap:'owner', suggest:true, log:[], drafts:[
      {id:1, site:s.site, kind:'note', note_text:'Wants a 1000-piece puzzle of Antigo (sample)', cust_name:'Cal (sample)', by_name:'Pat', client_id:'claude', made_at:t + 'T15:04:00Z', status:'waiting'},
      {id:2, site:s.site, kind:'order_line', item:'Spy x Family, Vol. 2', isbn:'9780000000217', qty:2, vendor_name:'VIZ Media (Faire)', why:'Vol. 1 sold 14 in 30 days (sample)', by_name:'Owner', client_id:'claude', made_at:t + 'T15:10:00Z', status:'waiting'},
      {id:3, site:s.site, kind:'expense', exp_date:t, exp_amount:42.5, exp_cat:'Supplies', exp_payee:'Menards (sample)', why:'Shelf brackets', by_name:'Owner', client_id:'chatgpt', made_at:t + 'T15:20:00Z', status:'waiting'}]};
    A.save(true); } return s.aiDemo; }

  async function settings(){
    if (!live()){ const d = demoData(); return {on:d.on, cap:d.cap, suggest:d.suggest}; }
    const {data, error} = await A.sb.rpc('ai_connect_get'); if (error && A.netFail(error)) return {off:true}; return data || {on:false, cap:'owner', suggest:true, missing:true};
  }
  async function setSettings(p){
    if (!live()){ Object.assign(demoData(), p); A.save(true); return true; }
    const {error} = await A.sb.rpc('ai_connect_set', {p}); if (error){ toast(error.message); return false; } return true;
  }
  async function drafts(){
    if (!live()) return demoData().drafts.filter(d => d.status === 'waiting' && d.site === S().site && (d.kind !== 'expense' || rank() >= 3));
    const {data, error} = await A.sb.rpc('ai_drafts_list', {p_site:S().site}); return error ? (A.netFail(error) ? {off:true} : null) : (data || []);
  }
  async function decide(d, ok){
    if (!live()){ const x = demoData().drafts.find(z => z.id === d.id); if (x) x.status = ok ? 'accepted' : 'dismissed'; A.save(true); return true; }
    const {error} = await A.sb.rpc('ai_draft_decide', {p_id:d.id, p_accept:ok}); if (error){ toast(error.message); return false; } return true;
  }

  // Accept: put it where the same thing typed by hand goes.
  function apply(d){
    const s = S(), who = (A.me ? A.me() : '') || 'team';
    if (d.kind === 'note'){
      s.wants = s.wants || {list:[]}; s.wants.list = s.wants.list || [];
      s.wants.list.unshift({id:uid(), site:d.site, at:new Date().toISOString(), by:(d.by_name || 'AI') + ' (via AI, accepted by ' + who + ')', via:'ai', text:d.note_text, name:d.cust_name || '', contact:d.cust_contact || '', status:'new'});
      return 'Added to Quick notes.';
    }
    if (d.kind === 'order_line'){
      const LO = window.SSListOrder; if (!LO || !LO.ui) return null;
      const st = LO.ui.set(), isbn = d.isbn || '';
      LO.ui.Q().push({id:uid(), at:isoDay(new Date()), by:who, isbn, title:d.item || isbn, qty:+d.qty || 1, forWho:d.cust_name || '', ch:LO.preferred ? LO.preferred(isbn, '', st) : undefined,
        src:'Your AI (' + (d.by_name || 'team') + ')', status:'', note:[d.vendor_name ? 'Suggested vendor: ' + d.vendor_name : '', d.why || ''].filter(Boolean).join(' · '), cost:null});
      return 'Added to the running order list.';
    }
    if (d.kind === 'expense'){
      s.exp = s.exp || [];
      s.exp.push({id:uid(), site:d.site, date:d.exp_date, cat:d.exp_cat || 'Other', amt:+d.exp_amount, note:(d.why || '').slice(0, 120), payee:d.exp_payee || '', pay:'', by:who, status:'ok', src:'ai'});
      return 'Added to Expenses. Add the receipt photo there if you have it.';
    }
    return null;
  }
  const ICON = {note:'📝', order_line:'🧺', expense:'🧾'};
  function draftText(d){
    if (d.kind === 'note') return [h('b',null, d.note_text), d.cust_name ? h('span',{class:'small'}, ' · for ' + d.cust_name + (d.cust_contact ? ' (' + d.cust_contact + ')' : '')) : null];
    if (d.kind === 'order_line') return [h('b',null, (d.qty > 1 ? d.qty + ' × ' : '') + (d.item || d.isbn)), h('span',{class:'small'}, [d.isbn, d.vendor_name ? 'from ' + d.vendor_name : '', d.cust_name ? 'for ' + d.cust_name : ''].filter(Boolean).map(x => ' · ' + x).join(''))];
    return [h('b',null, A.money ? A.money(+d.exp_amount) : '$' + (+d.exp_amount).toFixed(2)), h('span',{class:'small'}, ' · ' + d.exp_cat + (d.exp_payee ? ' · ' + d.exp_payee : '') + ' · ' + (A.fmtDate ? A.fmtDate(d.exp_date) : d.exp_date))];
  }

  function waitingCard(list, redraw){
    const card = h('div',{class:'card'}, h('h2',null,'Waiting for you'));
    if (list && list.off){ card.append(h('p',{class:'small muted'},'Can\'t reach the server, so what\'s waiting can\'t show right now.'), h('button',{class:'btn sm ghost',type:'button',onclick:redraw},'Try again')); return card; }
    if (list === null){ card.append(h('p',{class:'small muted'},'Couldn\'t load the suggestions. The owner may need to run the database update (Setup guide below).')); return card; }
    if (!list.length){ card.append(h('p',{class:'small muted'},'Nothing waiting. When someone\'s AI suggests a note, an order line or an expense, it shows up here first.')); return card; }
    card.append(h('p',{class:'small'},'Each one came from someone\'s AI. Check it, then Accept (it goes into the store\'s records) or Dismiss.'));
    const box = h('div',{class:'list'});
    list.forEach(d => box.append(h('div',{class:'item'},
      h('div',null, h('span',{'aria-hidden':'true'}, ICON[d.kind] + ' '), ...draftText(d)),
      d.why && d.kind !== 'expense' ? h('span',{class:'small muted'}, d.why) : null,
      h('span',{class:'small muted'}, 'Suggested by ' + (d.by_name || 'someone') + '\'s ' + (/gpt|openai/i.test(d.client_id || '') ? 'ChatGPT' : /claude|anthropic/i.test(d.client_id || '') ? 'Claude' : 'AI') + (d.made_at ? ' · ' + (A.fmtTime ? A.fmtTime(d.made_at) : d.made_at) : '')),
      h('div',{class:'row'},
        h('button',{class:'btn sm',type:'button',onclick:async e => { const b = e.currentTarget; if (d.kind === 'order_line' && !(window.SSListOrder && window.SSListOrder.ui)) return toast('Open the Running order list once, then try again.');
          // the server says yes first: an Accept that did not get through used to leave the note here, and Try again made two
          b.disabled = true; if (await decide(d, true)){ const msg = apply(d); A.save(); toast(msg || 'Accepted'); redraw(); } else b.disabled = false; }}, 'Accept'),
        h('button',{class:'btn ghost sm',type:'button',onclick:async () => { if (await decide(d, false)){ toast('Dismissed'); redraw(); } }}, 'Dismiss')))));
    card.append(box); return card;
  }

  function switchCard(st, redraw){
    const card = h('div',{class:'card'}, h('div',{class:'row'}, h('h2',null,'AI connections'), h('span',{class:'chip ' + (st.on ? 'calm' : 'grey')}, st.on ? 'On' : 'Off')));
    if (st.missing) card.append(h('p',{class:'msg small'},'The store\'s database doesn\'t have AI connections yet. The owner runs the update once (see the guide below).'));
    if (rank() < 4){
      card.append(h('p',{class:'small'}, st.on ? 'The owner has turned this on. ' + (st.cap && st.cap !== 'owner' ? 'AI connections act at ' + LEVEL[st.cap] + ' level at most.' : 'Your AI acts at your level.') : 'The owner hasn\'t turned this on yet. Ask them if you\'d like to use it.'));
      return card;
    }
    card.append(h('p',{class:'small'},'When it\'s on, each person can connect their own Claude or ChatGPT. It signs in as them and sees only what they see.'));
    const cap = h('select',{'aria-label':'Highest level an AI may act at'}, Object.keys(LEVEL).map(k => h('option',{value:k, selected:k === (st.cap || 'owner')}, LEVEL[k] + (k === 'owner' ? ' (no limit)' : ''))));
    cap.addEventListener('change', async () => { if (await setSettings({cap:cap.value})){ toast('Saved'); redraw(); } });
    const sug = h('input',{type:'checkbox', checked:st.suggest !== false, 'aria-label':'Let AI suggest changes'});
    sug.addEventListener('change', async () => { if (await setSettings({suggest:sug.checked})){ toast('Saved'); redraw(); } });
    card.append(
      h('div',{class:'row'}, h('button',{class:'btn' + (st.on ? ' ghost' : ''),type:'button',onclick:async () => { if (await setSettings({on:!st.on})){ toast(st.on ? 'Turned off: AI connections can\'t read anything now.' : 'Turned on 🎉'); redraw(); } }}, st.on ? 'Turn off' : 'Turn on')),
      h('label',{class:'f'}, 'Highest level an AI may act at', cap),
      h('p',{class:'small muted'}, 'Each person\'s AI acts at their own level, never above this. Pick Shift lead to keep costs, pay and expenses away from every AI.'),
      h('label',{class:'row small'}, sug, ' Let AI suggest changes (they still wait here for Accept)'));
    return card;
  }

  function connectCard(){
    const C = T(), url = C.SERVER(), card = h('div',{class:'card'}, h('h2',null,'Connect it'));
    card.append(h('p',{class:'small'},'Add the store to your own AI app. You need the app\'s sign-in (your store email); nobody types a password into the AI.'),
      h('div',{class:'row'}, h('code',{class:'small', style:'word-break:break-all'}, url), h('button',{class:'btn ghost sm',type:'button',onclick:e => A.copy(url, e.target)}, 'Copy the address')));
    Object.entries(C.APPS).forEach(([k, a], i) => {
      const d = h('details',{open:i === 0 ? true : null, id:'ai-' + k}, h('summary',null, a.ic + ' ' + a.t));
      d.append(h('p',{class:'small muted'}, a.plan),
        h('ol',null, a.steps.map(s => h('li',null, s.t, s.path ? h('span',{class:'small muted'}, ' (' + s.path.join(' › ') + ')') : null,
          s.code ? h('div',{class:'row'}, h('code',{class:'small', style:'word-break:break-all'}, s.code()), h('button',{class:'btn ghost sm',type:'button',onclick:e => A.copy(s.code(), e.target)}, 'Copy')) : null))),
        h('p',{class:'small'}, a.after),
        h('p',{class:'small muted'}, 'Last checked ' + (A.fmtDate ? A.fmtDate(C.CHECKED) : C.CHECKED) + ' against ', a.src.map((u, j) => [j ? ', ' : '', h('a',{href:u, target:'_blank', rel:'noopener'}, j ? 'more' : a.t + '\'s own guide')]).flat(), '. If a menu looks different, tell the owner.'));
      card.append(d);
    });
    return card;
  }

  function tryCard(){
    const C = T(), card = h('div',{class:'card'}, h('h2',null,'Things to ask'));
    card.append(h('ul',null, C.TRY.filter(([r]) => r <= rank()).map(([, q]) => h('li',null, '"' + q + '"'))),
      h('p',{class:'small muted'}, 'What your level\'s AI can do: ' + (C.CAN[rank()] || '')));
    return card;
  }

  async function connectionsCard(){
    if (A.loginIsMine && !A.loginIsMine()) return null; // the store tablet's login belongs to someone else
    if (!live() || !A.sb.auth.oauth || !A.sb.auth.oauth.listGrants) return null;
    const card = h('div',{class:'card'}, h('h2',null,'Your connections'));
    let grants = [];
    try { const {data, error} = await A.sb.auth.oauth.listGrants(); grants = Array.isArray(data) ? data : (data && data.grants) || []; if (error) throw error; }
    catch(e){ card.append(h('p',{class:'small muted'},'Couldn\'t look up your connections right now.')); return card; }
    if (!grants.length){ card.append(h('p',{class:'small muted'},'None yet. Follow "Connect it" above.')); return card; }
    const box = h('div',{class:'list'}); card.append(box);
    grants.forEach(g => { const c = g.client || {}, name = c.name || c.client_name || 'An AI app', cid = c.id || c.client_id || g.client_id;
      box.append(h('div',{class:'item'}, h('b',null, name), g.created_at ? h('span',{class:'small muted'}, 'Since ' + (A.fmtDate ? A.fmtDate(String(g.created_at).slice(0, 10)) : g.created_at)) : null,
        h('button',{class:'btn ghost sm',type:'button',onclick:async () => { if (!confirm('Disconnect ' + name + '? It will have to sign in again to read the store.')) return;
          const {error} = await A.sb.auth.oauth.revokeGrant({clientId:cid}); if (error) return toast(error.message); toast('Disconnected'); A.route(); }}, 'Disconnect'))); });
    return card;
  }

  async function logCard(){
    if (rank() < 4) return null;
    let list = [];
    if (!live()) list = demoData().log; else { const {data, error} = await A.sb.rpc('ai_log_list'); if (error && A.netFail(error)) return null; list = data || []; }
    const card = h('details',{class:'card'}, h('summary',null,'What AI connections looked at (owner)'));
    if (!list.length){ card.append(h('p',{class:'small muted'},'Nothing yet. Each time an AI uses a tool, a line shows here: who, which AI, which tool. Questions and answers are never kept.')); return card; }
    card.append(h('div',{class:'list'}, list.slice(0, 60).map(l => h('div',{class:'item small'}, (l.ok ? '✓ ' : '✗ ') + l.tool + ' · ' + (l.email || '') + ' · ' + (/gpt|openai/i.test(l.client_id || '') ? 'ChatGPT' : /claude|anthropic/i.test(l.client_id || '') ? 'Claude' : (l.client_id || 'AI')) + ' · ' + (A.fmtTime ? A.fmtTime(l.at) : l.at)))));
    return card;
  }

  // The store's AI help setting (fact ai.help, Dec 18 2026: "we need an option for a non AI build and an AI built in").
  // Same setting as Your store, once > AI help; every AI feature and the server check it.
  const AI_SAY = {
    built:'The app\'s own AI reads receipt and shelf photos, tidies notes, answers Ask and runs the phone robot, on the store\'s AI key. Every AI step still has a by-hand way.',
    off:'No AI anywhere. You type or scan what AI would have read, Ask answers from your guides, lessons and know-how, and the server refuses AI calls. Your own AI can\'t connect either.',
    own:'The app\'s own AI is off (same as No AI), but your own Claude or ChatGPT may connect below and suggest changes for a person to accept.'
  };
  function aiHelpCard(){
    const F = A.facts, k = 'ai.help', cur = A.ai ? A.ai.mode() : 'built', may = F && F.canWrite && F.canWrite(k);
    const opts = ((window.SSFactsData || {}).FACTS || {})[k];
    return h('div',{class:'card'}, h('h2',null,'How the app uses AI'),
      h('div',{class:'list', role:'radiogroup', 'aria-label':'How the app uses AI'}, (opts ? opts.opts : [['built','Built-in AI helps'],['off','No AI'],['own','Only my own AI']]).map(([val, t]) =>
        h('label',{class:'checkrow'}, h('input',{type:'radio', name:'aihelp', value:val, checked:cur === val, disabled:!may, onchange:async () => {
          try { await F.set(k, val); toast('Saved: ' + t); A.route(); } catch(e){ toast(e.message); A.route(); } }}),
          h('span',null, h('b',null,t), h('br'), h('span',{class:'small muted'}, AI_SAY[val]))))),
      may ? null : h('p',{class:'small muted'}, F && F.ready && !F.ready() ? 'This setting needs supabase/facts.sql run once in Supabase.' : 'A store manager or the owner can change this.'));
  }
  function view(v){
    v.append(head('Settings · everyone', 'Connect your AI', 'Ask your own Claude or ChatGPT about the store: what\'s on today, what needs reordering, who\'s this customer. It answers from the records, as you.'));
    const body = h('div',{class:'grid'}); v.append(body);
    const redraw = async () => {
      const st = await settings(), out = [];
      out.push(h('p',{class:'msg small'}, '🔒 Your AI sees only what your login sees, and it can\'t change anything by itself: its suggestions wait here for a person\'s Accept.'));
      out.push(aiHelpCard());
      if (st.off){ // can't look: never "off" or "nothing waiting"
        out.push(A.offCard({what:'Connecting your own AI', by:'ask the app itself, from your guides, lessons and know-how.', hand:[['Ask a question', '#/ask']], retry:redraw}));
        return body.replaceChildren(...out);
      }
      out.push(switchCard(st, redraw));
      if (rank() >= 2) out.push(waitingCard(await drafts(), redraw));
      if (st.on || rank() >= 4) out.push(connectCard(), tryCard());
      const cc = await connectionsCard(); if (cc) out.push(cc);
      const lc = await logCard(); if (lc) out.push(lc);
      out.push(h('p',{class:'small'}, h('a',{href:'#/guide/aiconnect'},'Setup guide for the owner (one time)'), ' · ', h('a',{href:'#/safety'},'Sign-in safety')));
      body.replaceChildren(...out);
    };
    redraw();
  }

  A.register({id:'connectai', name:'Connect your AI', what:'Each person can hook up their own Claude or ChatGPT to the store. It reads at their level and only suggests changes (customer notes, order lines, expenses), which wait for a person to tap Accept. The owner turns it on, caps its level and sees a log.', tiers:['staff','lead','manager','owner'],
    views:{connectai:{t:'Connect your AI', ic:'✳️', render:view, min:'staff', area:'settings', group:'This store'}}});
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => { if (t.modules && !t.modules.includes('connectai')) t.modules.push('connectai'); });

  // Things that need you: AI suggestions waiting (leads and up)
  let waitingN = null;
  if (window.SSAreas) SSAreas.needs.push(() => {
    if (rank() < 2) return [];
    if (!live()){ const d = S().aiDemo; waitingN = d ? d.drafts.filter(x => x.status === 'waiting' && x.site === S().site && (x.kind !== 'expense' || rank() >= 3)).length : 0; }
    else if (waitingN === null){ waitingN = 0; drafts().then(l => { waitingN = (l && l.length) || 0; }); }
    return waitingN ? [{t:waitingN + ' AI suggestion' + (waitingN > 1 ? 's' : '') + ' to accept or dismiss', href:'#/connectai', area:'settings'}] : [];
  });
  window.SSConnectAIView = {apply};
})();
