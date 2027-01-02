// Quests: small jobs that help the store, each worth points and, if the owner wants, a bonus on the next paycheck.
// The first kind is social media posts (staff snap a photo, write two lines, the owner says OK before it goes out:
// see social.js). Others: freshen a display, finish a training course, anything the owner adds. Every store makes
// its own list: what each quest is, its points, its bonus and how often it can be done.
//   #/quests  everyone: open quests, my points and bonuses, the team board (if on). Managers check what was done.
//             The owner adds an approved bonus to that person's next pay run (payroll.js reads it from the owner-only
//             payroll area, so nothing anyone else saves can put money on a paycheck).
// Data: S().quests (shared area 'quests'): {list:[quest], done:[record], settings:{[site]:{board, cap}}}
//   quest  {id, site, cat, t, what, pts, bonus, per:'day'|'week'|'month'|'any', max, photo, on}
//   record {id, site, qid, by, at, date, note, photo, postId, calId, status:'waiting'|'ok'|'no', pts, bonus, checkedBy, why}
// Bonus to pay: S().payroll.bonuses [{id, site, pid, name, amt, date, why, src:'quest:'+record id}] (owner only).
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, money, isoDay, addDays, uid} = A;
  const S = () => A.state();
  const MGR = ['manager','owner'];
  const isMgr = () => MGR.includes(S().tier), isOwner = () => S().tier === 'owner';
  // Off for new stores: workplace games help only when people opt in (Mollick & Rothbard, "Mandatory Fun"). The owner switches it on under Modules.
  if (A.D.PAUSED) A.D.PAUSED.quests = 'Off until you turn it on: small jobs with points and an optional thank-you bonus. Games at work help only when the team wants them, so ask first. Progress stays private to each person unless you show the team board.';

  const CATS = {social:['📣','Social media posts'], display:['🪴','Displays and the shop floor'], customer:['🤝','Customers'], learn:['🎓','Learning'], other:['⭐','Other']};
  const PER = {day:'a day', week:'a week', month:'a month', any:'no limit'};
  // Starting quests for a new store. Same ids on every device, so two phones opening Quests at once can't double them.
  const STARTERS = [
    {k:'new',     cat:'social',  t:'Post something new on the shelf', what:'Snap a new arrival where customers will find it and write two lines about why someone would love it.', pts:10, bonus:2, per:'week', max:3, photo:true},
    {k:'pick',    cat:'social',  t:'Staff pick post', what:'Your favorite thing in the store and why, in your own words. People follow people.', pts:15, bonus:3, per:'week', max:2, photo:true},
    {k:'event',   cat:'social',  t:'Get the word out about an event', what:'A post about something coming up on the store calendar: what, when, and why come.', pts:10, bonus:2, per:'week', max:2, photo:true},
    {k:'behind',  cat:'social',  t:'Behind the scenes', what:'Unboxing a delivery, building a display, the morning setup. Show what a day here looks like.', pts:10, bonus:1, per:'week', max:2, photo:true},
    {k:'display', cat:'display', t:'Freshen a display', what:'Rebuild a table, shelf end or window. Take a photo when it\'s done.', pts:15, bonus:0, per:'week', max:2, photo:true},
    {k:'course',  cat:'learn',   t:'Finish a training course', what:'Finish one course under Training and say which one.', pts:10, bonus:0, per:'any', max:0, photo:false}
  ];

  function Q(){ const s = S(); s.quests = s.quests || {}; const q = s.quests; q.list = q.list || []; q.done = q.done || []; q.settings = q.settings || {}; return q; }
  const site = () => S().site;
  const st = () => { const q = Q(); return q.settings[site()] || (q.settings[site()] = {board:false, cap:0}); };
  function seed(){ const q = Q(); if (st().seeded) return;
    STARTERS.forEach(x => { const id = 'qs-'+site()+'-'+x.k; if (!q.list.some(y => y.id === id)) q.list.push({id, site:site(), cat:x.cat, t:x.t, what:x.what, pts:x.pts, bonus:x.bonus, per:x.per, max:x.max, photo:x.photo, on:true}); });
    st().seeded = true; A.save(); }
  const quests = () => Q().list.filter(x => x.site === site());
  const done = () => Q().done.filter(x => x.site === site());
  const byId = id => Q().list.find(x => x.id === id);
  const today = () => isoDay(new Date());
  const periodStart = per => { const t = today(); if (per === 'day') return t; if (per === 'week') return addDays(t, -new Date(t+'T12:00:00').getDay()); if (per === 'month') return t.slice(0,8)+'01'; return '0000'; };
  const usedBy = (q, who) => done().filter(x => x.qid === q.id && x.by === who && x.status !== 'no' && x.date >= periodStart(q.per)).length;
  const left = (q, who) => (!q.max || q.per === 'any') ? Infinity : Math.max(0, q.max - usedBy(q, who || A.me()));
  const reward = q => [q.pts ? q.pts+' points' : '', q.bonus ? money(q.bonus)+' bonus' : ''].filter(Boolean).join(' + ') || 'For the good of the store';
  const monthOf = d => String(d || '').slice(0,7);
  // The hidden cost of a bonus: it's wages, so the store also pays its share of Social Security and Medicare and the
  // unemployment taxes. Same rates as payroll.js.
  function bonusCost(amt){ const R = (A.payroll && A.payroll.RATES) || {ss:0.062, med:0.0145, futa:0.006, suiNew:3.05};
    const sui = (A.payroll && A.payroll.suiNow ? A.payroll.suiNow().pct || 0 : R.suiNew) / 100; // another state's: 0 until typed
    return Math.round(amt * (1 + R.ss + R.med + R.futa + sui) * 100) / 100; }

  // Record a quest as done (social.js calls this when a post is sent for OK).
  // o.by: who did it, taken when they opened the form (on the store tablet a PIN tap only lasts two minutes).
  // The owner's own quests count for points but never put a bonus on a pay run.
  function submit(qid, o){ const q = byId(qid); if (!q) return null;
    const rec = {id:uid(), site:site(), qid, by:o.by || A.me(), at:new Date().toISOString(), date:today(), note:o.note || '', photo:o.photo || null, postId:o.postId || null, calId:o.calId || null,
      status:'waiting', pts:+q.pts || 0, bonus:+q.bonus || 0};
    if (isOwner()) rec.bonusSkip = true;
    Q().done.push(rec); A.save(); return rec; }
  // Mark a record checked (OK or not). Owner OK with a bonus also offers to add it to pay.
  function check(rec, ok, why){ rec.status = ok ? 'ok' : 'no'; rec.checkedBy = A.me(); rec.checkedAt = new Date().toISOString(); if (why) rec.why = why; A.save(); }
  const recFor = postId => Q().done.find(x => x.postId === postId);

  // ---------- bonuses into pay (owner only) ----------
  const PAY = () => { const s = S(); s.payroll = s.payroll || {}; s.payroll.bonuses = s.payroll.bonuses || []; return s.payroll.bonuses; };
  const team = () => (((S().shifts || {}).team || {})[site()] || []).filter(p => p.tier !== 'owner');
  const inPay = rec => !!(S().payroll && (S().payroll.bonuses || []).some(b => b.src === 'quest:'+rec.id));
  const toPay = () => isOwner() ? done().filter(x => x.status === 'ok' && x.bonus > 0 && !x.bonusSkip && !inPay(x)) : [];
  const first = s => String(s || '').toLowerCase().split(/[ @(]/)[0];
  const matchPerson = who => team().find(p => p.n === who) || team().find(p => A.samePerson(p.n, who));
  const bonusMonth = (pid, m) => PAY().filter(b => b.site === site() && b.pid === pid && monthOf(b.date) === m).reduce((t,b) => t + b.amt, 0);
  function payBox(rec, after){
    const q = byId(rec.qid) || {t:'Quest'}, p0 = matchPerson(rec.by), cap = +st().cap || 0;
    const sel = h('select',{'aria-label':'Who gets it'}, h('option',{value:''},'Pick the person'), team().map(p => h('option',{value:p.id, selected:p0 && p0.id === p.id}, p.n)));
    const amt = h('input',{type:'number',min:'0',step:'0.5',value:rec.bonus,'aria-label':'Bonus ($)',style:'max-width:7rem'});
    const hint = h('p',{class:'small muted'});
    const calc = () => { const a = +amt.value || 0, pid = sel.value, so = pid ? bonusMonth(pid, monthOf(today())) : 0;
      hint.textContent = 'Costs the store about '+money(bonusCost(a))+' with your share of Social Security, Medicare and unemployment tax. It\'s wages: taxed on their paycheck, and a business expense for you.'+
        (cap && pid ? ' This month so far: '+money(so)+' of the '+money(cap)+' limit.' : ''); };
    sel.addEventListener('change', calc); amt.addEventListener('input', calc); calc();
    return h('div',{class:'grid'}, h('div',{class:'row'}, sel, amt,
      h('button',{class:'btn sm',type:'button',onclick:()=>{
        const p = team().find(x => x.id === sel.value), a = Math.round((+amt.value || 0) * 100) / 100;
        if (!p) return toast('Pick who gets the bonus (people come from Team)');
        if (!(a > 0)) return toast('Enter the bonus amount');
        if (cap && bonusMonth(p.id, monthOf(today())) + a > cap && !confirm('That puts '+p.n+' over the '+money(cap)+' monthly bonus limit. Add it anyway?')) return;
        PAY().push({id:uid(), site:site(), pid:p.id, name:p.n, amt:a, date:today(), why:'Quest: '+q.t, src:'quest:'+rec.id});
        rec.bonusPaid = a; A.save(); toast(money(a)+' added to '+p.n+'\'s next pay run'); (after || A.route)(); }},'Add to their next pay'),
      h('button',{class:'linkbtn',type:'button',onclick:()=>{ rec.bonusSkip = true; A.save(); (after || A.route)(); }},'No bonus this time')), hint,
      !team().length ? h('p',{class:'small'},'Add your team under People › Team first, so the bonus has someone\'s pay to go on.') : null);
  }

  // ---------- the screen ----------
  let editing = null;
  function questCard(q){
    const n = left(q), [ic] = CATS[q.cat] || CATS.other;
    const lim = q.per === 'any' || !q.max ? '' : (q.max - Math.min(q.max, usedBy(q, A.me())))+' of '+q.max+' left '+({day:'today', week:'this week', month:'this month'}[q.per]);
    const go = q.cat === 'social' && A.viewOn('post') ? h('a',{class:'btn sm',href:'#/post/q='+encodeURIComponent(q.id)},'Make the post')
      : h('button',{class:'btn sm',type:'button',onclick:e=>{ e.target.replaceWith(doneForm(q)); }},'I did it');
    return h('div',{class:'item quest'}, h('b',null, ic+' '+q.t), h('span',{class:'small'}, q.what),
      h('div',{class:'row'}, h('span',{class:'chip calm'}, reward(q)), lim ? h('span',{class:'chip grey'}, lim) : null),
      n > 0 ? go : h('span',{class:'small muted'},'Done for now. Nice work.'));
  }
  function doneForm(q){
    let photo = null; const prev = h('div'), who = A.me();
    const f = h('form',{class:'grid'},
      h('label',{class:'f'},'What did you do?', h('input',{type:'text',name:'note',maxlength:'200',required:true,placeholder:q.cat === 'learn' ? 'Which course' : 'A line about it'})),
      q.photo && A.scanner ? h('button',{class:'btn ghost sm',type:'button',onclick:async()=>{ const d = await A.scanner.photo({max:900, quality:0.7}); if (d){ photo = d; prev.replaceChildren(h('img',{src:d,alt:'Your photo',class:'questphoto'})); } }},'📷 Add a photo') : null,
      prev, h('button',{class:'btn sm',type:'submit'},'Send it in'));
    f.addEventListener('submit', e => { e.preventDefault(); if (q.photo && !photo && !confirm('Send it without a photo?')) return;
      submit(q.id, {note:String(new FormData(f).get('note')).trim(), photo, by:who}); toast('Sent in. A manager will check it.'); A.route(); });
    return f;
  }
  function recLine(x, opts){
    const q = byId(x.qid) || {t:'A quest that was removed'}, chip = {waiting:['Waiting for a check','amber'], ok:['Done','calm'], no:['Not this time','grey']}[x.status] || ['', 'grey'];
    const post = x.postId && S().social ? (S().social.posts || []).find(p => p.id === x.postId) : null;
    return h('div',{class:'item'}, h('b',null, q.t), h('span',{class:'small muted'}, (opts && opts.who ? x.by+' · ' : '')+A.fmtDate(x.date)+' · '+[x.pts ? x.pts+' pts' : '', x.bonus ? money(x.bonus)+' bonus' : ''].filter(Boolean).join(' + ')),
      x.note ? h('span',{class:'small'}, x.note) : null,
      x.photo ? h('img',{src:x.photo,alt:'Photo for '+q.t,class:'questphoto'}) : null,
      h('div',{class:'row'}, h('span',{class:'chip '+chip[1]}, chip[0]), post && post.status === 'changes' ? h('a',{class:'chip amber',href:'#/post/edit='+post.id},'Fix the post: '+(post.note || 'see note')) : null,
        x.status === 'ok' && x.bonus && inPay(x) ? h('span',{class:'chip calm'},'Bonus on the next pay run') : null),
      x.why ? h('span',{class:'small muted'},'Note: '+x.why) : null);
  }
  function checkCard(v){
    const wait = done().filter(x => x.status === 'waiting' && !x.postId);
    const posts = done().filter(x => x.status === 'waiting' && x.postId).length;
    if (!wait.length && !posts) return;
    v.append(h('div',{class:'card'}, h('h2',null,'Check what the team did ('+(wait.length + posts)+')'),
      posts ? h('p',null, h('a',{href:'#/social'}, posts+' post'+(posts > 1 ? 's' : '')+' waiting for your OK'), h('span',{class:'small muted'},' (OK the post and the quest counts)')) : null,
      h('div',{class:'list'}, wait.map(x => { const why = h('input',{type:'text',maxlength:'160',placeholder:'Note (optional)','aria-label':'Note'});
        return h('div',null, recLine(x, {who:true}), h('div',{class:'row'}, why,
          h('button',{class:'btn sm',type:'button',onclick:()=>{ check(x, true, why.value.trim()); toast('Checked. '+x.by+' gets '+x.pts+' points.'); A.route(); }},'Looks good'),
          h('button',{class:'btn ghost sm',type:'button',onclick:()=>{ check(x, false, why.value.trim()); A.route(); }},'Not this time'))); }))));
  }
  function payCard(v){
    const list = toPay(); if (!list.length) return;
    v.append(h('div',{class:'card'}, h('h2',null,'💵 Bonuses to OK ('+list.length+')'),
      h('p',{class:'small muted'},'Each one goes on that person\'s next pay run as a bonus, after you say so. Nothing is paid until you tap.'),
      h('div',{class:'list'}, list.map(x => h('div',null, recLine(x, {who:true}), payBox(x))))));
  }
  function board(v){
    if (!st().board) return;
    const m = monthOf(today()), by = {};
    done().filter(x => x.status === 'ok' && monthOf(x.date) === m).forEach(x => { by[x.by] = (by[x.by] || 0) + (x.pts || 0); });
    const rows = Object.entries(by).sort((a,b) => b[1] - a[1]);
    v.append(h('div',{class:'card'}, h('h2',null,'This month\'s board'), rows.length ? h('ol',null, rows.slice(0, 10).map(([n, p]) => h('li',null, n+': '+p+' points')))
      : h('p',{class:'muted small'},'No quests checked off yet this month.')));
  }
  function suggested(){
    const social = quests().find(q => q.on && q.id === 'qs-'+site()+'-event') || quests().find(q => q.on && q.cat === 'social');
    if (!social || !window.SSCalendar || !A.viewOn('post')) return [];
    return window.SSCalendar.items(today(), addDays(today(), 8)).filter(x => x.promote && !done().some(d => d.calId === x.id && d.by === A.me()))
      .map(x => h('div',{class:'item quest'}, h('b',null,'📣 Post about '+x.t), h('span',{class:'small'}, window.SSCalendar.when(x.date)+(x.time ? ' at '+window.SSCalendar.fmtTime(x.time) : '')+'. The owner asked the team to spread the word.'),
        h('div',{class:'row'}, h('span',{class:'chip calm'}, reward(social))), left(social) > 0 ? h('a',{class:'btn sm',href:'#/post/q='+encodeURIComponent(social.id)+'&cal='+encodeURIComponent(x.id)},'Make the post') : null));
  }
  function editForm(q){
    q = q || {cat:'social', pts:10, bonus:0, per:'week', max:2, photo:true, on:true};
    const f = h('form',{class:'card grid g2'}, h('h2',null, q.id ? 'Change the quest' : 'Add a quest'),
      h('label',{class:'f'},'Name', h('input',{type:'text',name:'t',value:q.t || '',required:true,maxlength:'80',placeholder:'Post a photo of the window display'})),
      h('label',{class:'f'},'Kind', h('select',{name:'cat'}, Object.entries(CATS).map(([k,[ic,t]]) => h('option',{value:k, selected:q.cat === k}, ic+' '+t)))),
      h('label',{class:'f'},'What to do', h('input',{type:'text',name:'what',value:q.what || '',maxlength:'200'})),
      h('label',{class:'f'},'Points', h('input',{type:'number',name:'pts',min:'0',step:'1',value:q.pts})),
      h('label',{class:'f'},'Bonus on their pay ($, 0 for none)', h('input',{type:'number',name:'bonus',min:'0',step:'0.5',value:q.bonus})),
      h('label',{class:'f'},'How often', h('select',{name:'per'}, Object.entries(PER).map(([k,t]) => h('option',{value:k, selected:q.per === k}, t)))),
      h('label',{class:'f'},'Times per person in that time (0 for no limit)', h('input',{type:'number',name:'max',min:'0',step:'1',value:q.max})),
      h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'photo',checked:!!q.photo}),'Ask for a photo'),
      h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'on',checked:q.on !== false}),'On (the team sees it)'),
      h('div',{class:'row'}, h('button',{class:'btn',type:'submit'}, q.id ? 'Save' : 'Add it'),
        h('button',{class:'btn ghost',type:'button',onclick:()=>{ editing = null; A.route(); }},'Cancel'),
        q.id ? h('button',{class:'linkbtn',type:'button',onclick:()=>{ if (!confirm('Remove "'+q.t+'"? What people already did stays in their history.')) return; Q().list = Q().list.filter(x => x.id !== q.id); editing = null; A.save(); A.route(); }},'Remove') : null));
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f);
      const rec = {t:String(d.get('t')).trim(), cat:d.get('cat'), what:String(d.get('what') || '').trim(), pts:Math.max(0, parseInt(d.get('pts'),10) || 0), bonus:Math.max(0, Math.round((+d.get('bonus') || 0)*100)/100),
        per:d.get('per'), max:Math.max(0, parseInt(d.get('max'),10) || 0), photo:!!d.get('photo'), on:!!d.get('on')};
      if (q.id) Object.assign(byId(q.id), rec); else Q().list.push({id:uid(), site:site(), ...rec});
      editing = null; A.save(); toast('Saved'); A.route(); });
    return f;
  }
  function ownerCard(v){
    const s = st();
    const set = h('form',{class:'grid g2'},
      h('label',{class:'checkrow'}, h('input',{type:'checkbox',name:'board',checked:!!s.board}),'Show a team board (points this month, by name). Off by default: some people like it, some would rather keep it to themselves. Ask the team first.'),
      h('label',{class:'f'},'Bonus limit per person per month ($, 0 for none)', h('input',{type:'number',name:'cap',min:'0',step:'5',value:s.cap || 0})),
      h('button',{class:'btn sm',type:'submit'},'Save'));
    set.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(set); s.board = !!d.get('board'); s.cap = Math.max(0, +d.get('cap') || 0); A.save(); toast('Saved'); A.route(); });
    const m = monthOf(today()), paid = PAY().filter(b => b.site === site() && monthOf(b.date) === m).reduce((t,b) => t + b.amt, 0);
    v.append(h('details',{class:'card'}, h('summary',null,'Your quests and bonus rules'),
      h('p',{class:'small muted'},'Bonuses added to pay this month: '+money(paid)+' (about '+money(bonusCost(paid))+' with employer taxes).'),
      h('div',{class:'list'}, quests().map(q => h('div',{class:'item'}, h('b',null,(CATS[q.cat] || CATS.other)[0]+' '+q.t+(q.on === false ? ' (off)' : '')),
        h('span',{class:'small muted'}, reward(q)+' · '+(q.per === 'any' || !q.max ? 'no limit' : q.max+' '+PER[q.per])),
        h('button',{class:'linkbtn',type:'button',onclick:()=>{ editing = q.id; A.route(); }},'Change')))),
      h('button',{class:'btn ghost sm',type:'button',onclick:()=>{ editing = 'new'; A.route(); }},'Add a quest'),
      h('h3',null,'Rules'), set));
  }
  function view(v){
    seed();
    v.append(head('People · '+A.site().name, 'Quests', 'Small jobs that help the store. Each earns points, and some earn a bonus the owner adds to your pay.'));
    if (editing && isOwner()){ v.append(editForm(editing === 'new' ? null : byId(editing))); return; }
    const me = A.me(), m = monthOf(today()), mine = done().filter(x => x.by === me);
    const pts = mine.filter(x => x.status === 'ok' && monthOf(x.date) === m).reduce((t,x) => t + (x.pts || 0), 0);
    const bon = mine.filter(x => x.status === 'ok' && monthOf(x.date) === m && x.bonus && !x.bonusSkip).reduce((t,x) => t + (x.bonusPaid || x.bonus), 0);
    const wait = mine.filter(x => x.status === 'waiting').length;
    v.append(h('div',{class:'card'}, h('h2',null,'Your month'), h('p',null, h('b',null, pts+' points'), bon ? ' · '+money(bon)+' in bonuses' : '', wait ? ' · '+wait+' waiting for a check' : ''),
      h('p',{class:'small muted'},'Bonuses are paid with your regular pay once the owner OKs them, and taxed like the rest of your pay.')));
    if (isMgr()) checkCard(v);
    payCard(v);
    const sug = suggested();
    const open = quests().filter(q => q.on !== false);
    v.append(h('div',{class:'card'}, h('h2',null,'Open quests'), sug.length || open.length ? h('div',{class:'list'}, sug,
      Object.keys(CATS).map(c => open.filter(q => q.cat === c).map(questCard))) : h('p',{class:'muted'}, isOwner() ? 'No quests yet. Add one below.' : 'No quests right now.')));
    if (mine.length) v.append(h('div',{class:'card'}, h('h2',null,'What you sent in'), h('div',{class:'list'}, mine.slice().sort((a,b) => b.at.localeCompare(a.at)).slice(0, 8).map(x => recLine(x)))));
    board(v);
    if (isOwner()) ownerCard(v);
    // tidy: photos on checked quests are dropped after three weeks so the shared copy stays small
    if (isMgr()){ const old = addDays(today(), -21); let n = 0; done().forEach(x => { if (x.photo && x.status !== 'waiting' && x.date < old){ x.photo = null; n++; } }); if (n) A.save(); }
  }

  A.register({id:'quests', name:'Quests and bonuses', what:'Small jobs for the team, like a social media post or a fresh display, each worth points and an optional bonus. A manager checks each one; the owner adds bonuses to the next pay run.', tiers:['staff','lead','manager','owner'],
    views:{quests:{t:'Quests', ic:'⭐', render:view, area:'people', group:'Quests and bonuses'}}});

  A.badges.quests = () => { if (!Q().list.length) return null;
    const fix = done().filter(x => x.by === A.me() && x.postId && S().social && (S().social.posts || []).some(p => p.id === x.postId && p.status === 'changes')).length;
    if (fix) return {t:fix+' to fix', hot:true};
    const n = quests().filter(q => q.on !== false && left(q) > 0).length; return n ? {t:n+' open'} : null; };
  if (window.SSAreas){
    SSAreas.needs.push(() => { if (!isMgr() || !A.viewOn('quests')) return []; const n = done().filter(x => x.status === 'waiting' && !x.postId).length;
      return n ? [{t:n+' quest'+(n > 1 ? 's' : '')+' to check', href:'#/quests', area:'people'}] : []; });
    SSAreas.needs.push(() => { const n = toPay().length; return n ? [{t:n+' quest bonus'+(n > 1 ? 'es' : '')+' to OK for pay', href:'#/quests', area:'people'}] : []; });
  }
  A.quests = {submit, check, recFor, byId, left, reward, payBox, bonusCost, seed, list:quests};
})();
