// Voice: what customers ask for, pass on or dislike, and what staff want, worry about or complain about.
// Customer notes and the summary for decisions live here; what staff say (rants, ideas, check-ins) and the answers they
// get live in heard.js, in a private table. V().staff and V().checkins hold posts from before Dec 24 2026.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, download, toCsv, isoDay, addDays, uid} = A;
  const S = () => A.state();
  const MGR = ['manager','owner'];
  const isMgr = () => MGR.includes(S().tier);

  const CUST = {asked:'Asked for something we don\'t carry', passed:'Passed on a product (price, condition, other)', disliked:'Disliked something', praised:'Praised something', question:'Asked a question we couldn\'t answer'};
  const STAFF = {idea:'Idea', concern:'Concern', want:'Something I need or want', gripe:'Gripe (let it out)', question:'Question', praise:'Shout-out'};

  function V(){ const s = S(); s.voice = s.voice || {cust:[], staff:[], checkins:[]};
    if (!s.voice.seeded && A.demo){ s.voice.seeded = true; const d = isoDay(new Date()), site = 'main';
      s.voice.cust.push({id:uid(), site, at:addDays(d,-3), kind:'asked', what:'Asked for volume 12 of a manga series (sample)', cat:'Manga', by:'Staff'},
                        {id:uid(), site, at:addDays(d,-2), kind:'passed', what:'Put back a hardcover at $32, said too pricey (sample)', cat:'Fiction', by:'Staff'},
                        {id:uid(), site, at:addDays(d,-1), kind:'asked', what:'Asked for volume 12 again, different customer (sample)', cat:'Manga', by:'Staff'});
      A.save(); }
    return s.voice; }
  const me = () => A.me();
  const here = list => list.filter(x => x.site === S().site);

  function customers(v){
    v.append(head('Voice · '+A.site().name, 'What customers tell us', 'Log it in a few taps when a customer asks for something, passes on something, or tells you what they think. It adds up into what to stock and change.'));
    const f = h('form',{class:'card grid'},
      h('label',{class:'f'},'What happened', h('select',{name:'kind'}, Object.entries(CUST).map(([k,t]) => h('option',{value:k},t)))),
      h('label',{class:'f'},'Details', h('input',{type:'text',name:'what',maxlength:'160',required:true,placeholder:A.words().isBook ? 'Title, product or what they said' : 'What they asked for or said'})),
      h('label',{class:'f'},'Section or category (optional)', h('input',{type:'text',name:'cat',maxlength:'40'})),
      h('p',{class:'small muted'},'Don\'t write customer names or contact details here. Use a customer\'s account for special orders.'),
      h('button',{class:'btn',type:'submit'},'Log it'));
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f);
      V().cust.push({id:uid(), site:S().site, at:isoDay(new Date()), kind:d.get('kind'), what:String(d.get('what')).trim(), cat:String(d.get('cat')||'').trim(), by:me()}); A.save(); toast('Logged. Thanks!'); A.route(); });
    v.append(f);
    const list = here(V().cust).sort((a,b) => b.at.localeCompare(a.at));
    v.append(h('div',{class:'card'}, h('h2',null,'Recent'), list.length ? h('div',{class:'list'}, list.slice(0,30).map(x => h('div',{class:'item'},
      h('b',null,x.what), h('span',{class:'small muted'}, CUST[x.kind]+(x.cat?' · '+x.cat:'')+' · '+A.fmtDate(x.at))))) : h('p',{class:'muted'},'Nothing logged yet.'),
      isMgr() ? h('div',{class:'row'}, h('button',{class:'btn quiet sm',type:'button',onclick:()=>download('customer-voice-'+isoDay(new Date())+'.csv','text/csv',toCsv([['Date','Type','Details','Category'], ...list.map(x=>[x.at,CUST[x.kind],x.what,x.cat])]))},'Download (.csv)')) : null));
  }

  // Summary for owners and managers: patterns, not single complaints.
  function summary(v){
    v.append(head('Voice · '+A.site().name, 'Summary for decisions', 'What customers and staff keep telling you, counted. Use it for ordering, pricing, scheduling and reviews.'));
    if (!isMgr()){ v.append(A.needLevel('manager','The summary')); return; }
    const since = addDays(isoDay(new Date()), -30), cust = here(V().cust).filter(x => x.at >= since);
    // older posts plus the ones in the private table (heard.js), read fresh each time this opens
    const box = h('div',{class:'grid'}); v.append(box);
    const now = () => A.heard.current().map(x => Object.assign({at:x.day}, x)).filter(x => x.at >= since);
    const draw = () => numbers(box, cust, [...here(V().staff).filter(x => x.at >= since), ...now().filter(x => x.kind !== 'checkin')], [...here(V().checkins).filter(x => x.at >= since), ...now().filter(x => x.kind === 'checkin')]);
    draw(); if (!A.demo) A.heard.load().then(draw).catch(() => {});
  }
  function numbers(v, cust, st, ci){
    v.replaceChildren();
    const count = (arr, key) => { const m = {}; arr.forEach(x => { const k = key(x); if (k) m[k] = (m[k]||0)+1; }); return Object.entries(m).sort((a,b) => b[1]-a[1]); };
    const asked = count(cust.filter(x => x.kind==='asked'), x => x.what.replace(/\s*\(sample\)$/,'').replace(/, different customer$/,'').replace(/ again$/,'').toLowerCase());
    const byKind = count(cust, x => CUST[x.kind]), byCat = count(cust.filter(x => x.kind==='passed'||x.kind==='disliked'), x => x.cat || 'No category');
    const scores = ci.map(x => x.score).filter(Boolean), avg = scores.length ? (scores.reduce((a,b)=>a+b,0)/scores.length).toFixed(1) : '—';
    const li = arr => arr.length ? h('ul',null, arr.slice(0,8).map(([k,n]) => h('li',null, k+' ('+n+')'))) : h('p',{class:'muted'},'Nothing in the last 30 days.');
    v.append(h('div',{class:'grid g3'},
      h('div',{class:'card stat'}, h('b',null,String(cust.length)), h('span',null,'customer notes, 30 days')),
      h('div',{class:'card stat warnc'}, h('b',null,String(st.filter(x => x.status==='open').length)), h('span',null,'team posts waiting for an answer')),
      h('div',{class:'card stat good'}, h('b',null,avg), h('span',null,'team check-in score (1 to 5)'))));
    v.append(h('div',{class:'card'}, h('h2',null,'Most asked for'), li(asked)),
             h('div',{class:'card'}, h('h2',null,'Customer notes by type'), li(byKind)),
             h('div',{class:'card'}, h('h2',null,'Where customers pass or complain'), li(byCat)),
             h('div',{class:'card'}, h('h2',null,'Team posts by type'), li(count(st, x => STAFF[x.kind]))));
  }

  A.register({id:'voice', name:'Customer and team voice', what:'Log what customers ask for or pass on, hear staff out (rants, ideas, worries, weekly check-ins, name optional), answer each one with a reason, and see what keeps coming up.', tiers:['staff','lead','manager','owner'],
    views:{custvoice:{t:'Customer notes', ic:'🗣️', render:customers}, teamvoice:{t:'Team voice', ic:'💬', render:v => A.heard.render(v)}, voicesum:{t:'Voice summary', ic:'📊', render:summary, min:'manager'}}});
  A.ownerHooks.push(v => { const open = here(V().staff).filter(x => x.status==='open').length + A.heard.current().filter(x => x.status==='open').length, asked = here(V().cust).filter(x => x.kind==='asked' && x.at >= addDays(isoDay(new Date()),-7)).length;
    v.append(h('div',{class:'card'}, h('h2',null,'Voice this week'), h('p',null, asked+' customer requests for things we don\'t '+(A.noCounter() ? 'offer' : 'carry')+' · '+open+' team posts waiting for an answer'), h('a',{href:'#/voicesum'},'See the summary'))); });
})();
