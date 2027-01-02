// The app's help, as a conversation. Like texting someone who knows the store.
// No character on the opening screen (Christian, Dec 9: "who the hell is June?"): the cast is met in the lessons, so
// the helper here is plain and generic. The file keeps its old name (SSJune) so the rest of the app needs no change.
// - On Today and the Front desk home: a "Next up" card (ramp.js nextUp, with Go), and one slim "Ask anything" line (Dec 11) that opens the sheet.
// - On every screen, Today included, a small round "?" button in the corner opens the same conversation in a sheet. It tucks
//   away while the page scrolls so it never sits on a lesson, a comic or a quote (Christian, Dec 9: "it's in the way").
// - Answers come instantly from what the app already knows (no internet or AI needed): the person's plan, "How this
//   store runs" (hours, who to call, what the old manager knew), each screen's how-to, the guides and the lessons.
//   When none of that fits and the person is signed in, June hands the question to the Ask assistant (store data, AI).
// The conversation lives on this device for the session only; nothing is saved to the shared data.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, toast} = A;
  const S = () => A.state();
  let log = []; // {who:'june'|'me', t, acts:[[label, href | fn]]}
  let busy = false;
  // On the store tablet the conversation belongs to the person tapped in: the next person starts empty (as on Ask a question).
  let logFor = null;
  const whoKey = () => { const kw = A.sharedTablet && A.sharedTablet() && A.whoNow(); return kw ? kw.id : ''; };
  const freshFor = () => { const k = whoKey(); if (k === logFor) return; if (logFor !== null){ log = []; busy = false; } logFor = k; };

  // ---------- the cast ----------
  // June is the guide. The mentors from "How business works" (basics-data.js) chime in on their topics, each with a face.
  const MENT = () => (window.SSBasicsData && SSBasicsData.mentors) || {};
  const LESS = () => (window.SSBasicsData && SSBasicsData.lessons) || {};
  const ABOUT = {margot:'money: prices, cash, loans and the numbers', augustus:'forty years of running stores: what actually happens', roscoe:'the legal side: contracts, leases, insurance and rules'};
  function faceOf(id){
    const m = MENT()[id];
    if (!m) return h('span',{class:'coachface','aria-hidden':'true'},'J');
    const badge = h('span',{class:'coachface juneface','aria-hidden':'true'}, m.ic);
    if (m.art){ const [fx, fy] = m.face || [360, 120], Z = 4.8, u = fx/720, v = fy/480, img = new Image();
      img.onload = () => { badge.textContent = ''; badge.style.cssText = 'background-image:url("'+m.art+'");background-size:'+(Z*100)+'% auto;background-position:'
        +Math.max(0, Math.min(100, (Z*u - .5)/(Z - 1)*100)).toFixed(1)+'% '+Math.max(0, Math.min(100, (Z*2/3*v - .5)/(Z*2/3 - 1)*100)).toFixed(1)+'%'; };
      img.src = m.art; }
    return badge; }
  const nameOf = id => { const m = MENT()[id]; return m ? m.name.split(' ')[0]+' · '+m.role : ''; };
  // A mentor's line for a lesson that came up, as its own bubble.
  function mentorFor(lessonId){ const l = LESS()[lessonId], x = l && l.mentor; if (!x || !MENT()[x.lead] || !A.VIEWS.lesson) return null;
    return {who:'june', as:x.lead, t:'“'+x.say+'”', acts:[[lessonName(l), '#/lesson/'+lessonId]]}; }
  // fixp17 (p37 #5): a lesson's link says which lesson ("Lesson: Reviews and your Google listing"), not "The 5-minute lesson"
  function lessonName(l){ const t = String(l.t || '').replace(/\s*\(.*\)$/, ''), c = t.split(/: /)[0]; return 'Lesson: '+(c.length >= 12 ? c : t)+' ('+(l.min || 5)+' min)'; }
  function mentorIntro(id){ const m = MENT()[id]; if (!m) return {t:'I don\'t know who that is.'};
    const mine = Object.entries(LESS()).filter(([, l]) => l.mentor && l.mentor.lead === id).slice(0, 4);
    return {as:id, t:'Hi, I\'m '+m.name.split(' ')[0]+'. I can help with '+(ABOUT[id] || 'what I know')+'. What\'s on your mind?',
      acts:A.VIEWS.lesson ? mine.map(([lid, l]) => [l.t.replace(/\s*\(.*\)$/,''), '#/lesson/'+lid]) : []}; }

  // ---------- what June knows ----------
  const STOP = new Set('a an the to of and or for in on at is are do does did i me my we our you your it this that how what when where who why can could should would will with be am was get got have has there here about from up out please just any some need want know tell'.split(' '));
  const words = s => String(s || '').toLowerCase().replace(/[^a-z0-9' ]/g,' ').split(/\s+/).map(w => w.replace(/'s$/,'').replace(/s$/,'')).filter(w => w.length > 2 && !STOP.has(w));
  const wordsOf = words; // answer() has its own "words" (a count)
  const kindOk = g => { const w = A.words ? A.words() : {isBook:true}; return !g.types || w.isBook || g.types.includes((A.site && A.site().type) || '') || g.types.includes(w.kind); };
  function corpus(){
    const out = [], VI = A.VIEWS;
    const add = (t, body, href, label, lesson) => out.push({t, body:body || '', href, label, lesson, w:new Set(words(t+' '+(body||''))), tw:new Set(words(t))});
    // each screen's how-to
    const R = window.SSRamp, help = R && R.helpLines ? R.helpLines() : {};
    for (const k in help){ if (!VI[k] || !A.viewOn(k)) continue; const x = help[k]; add(VI[k].t, typeof x === 'string' ? x : x.t, '#/'+k, 'Open '+VI[k].t); }
    // the person's plan
    const p = R && R.myPlan(); if (p){ const st = R.status(p); st.days.forEach(d => d.ts.forEach(t => add(t.t, t.why, t.href || '#/ramp', 'Go'))); }
    // the store's own ways
    const hb = A.handbook && A.handbook.HB();
    if (hb){ hb.know.filter(k => k.a).forEach(k => add(k.q, k.a, null)); hb.contacts.filter(c => c.name).forEach(c => add('Call the '+c.role, c.role+': '+c.name, null)); }
    // guides and lessons
    // fixw32 (a03): a guide made for some kinds (PRH, publishers: bookstores) shows only for those; a bookstore sees all (as on Guides)
    const G = window.SSGuideData && SSGuideData.guides; if (G && VI.guide) for (const id in G) if (kindOk(G[id])) add(G[id].name, G[id].what, '#/guide/'+id, 'Open the guide');
    // fixw32 (a03): a lesson that is also a tool (listorder) shows only while that tool is on for this kind of store
    const lessonOk = id => !(A.D && A.D.MODULES && A.D.MODULES[id] && A.modOn) || A.modOn(id);
    const L = window.SSBasicsData && SSBasicsData.lessons; if (L && VI.lesson) for (const id in L) if (lessonOk(id)) add(L[id].t, L[id].now, '#/lesson/'+id, lessonName(L[id]), id);
    // training steps, with why they help the person doing it and the owner's own reason
    const TC = A.trainingCourse, TRN = S().training || {};
    if (TC && VI.course) ['frontdesk','specialorders','service','openclose','safety','pos','ordering','policies'].map(TC).filter(Boolean).forEach(c => (c.lessons || []).forEach(([t, b, why]) => {
      const r = (TRN.reasons || {})[c.id+'|'+t]; add(t, b+(why ? '\nWhy it helps you: '+why : '')+(r && r.t ? '\nWhy we do it this way: '+r.t : ''), '#/course/'+c.id, 'The '+c.t+' course'); }));
    // this store's own know-how (Teach your store), first in line: the store's way beats the general advice
    if (A.knowCorpus && VI.know) A.knowCorpus().forEach(k => { add(k.t, k.body, k.href, k.label); out[out.length - 1].own = true; });
    // owners who lived it: textbook vs owners vs the research
    const SS = window.SSStories && SSStories.stories; if (SS && VI.story) for (const id in SS){ add(SS[id].t, SS[id].forYou, '#/story/'+id, 'Read the story'); const x = out[out.length - 1]; words(SS[id].tags).forEach(w => { x.w.add(w); x.tw.add(w); }); }
    return out;
  }
  // Dec 27 anchor 17 (a06): "hide my money stuff" got the active-shooter lesson from the one word "hide". Those answers
  // show only for clear emergency words (shooter, gun, robbery, fire...), never for a lone "hide".
  // fixp17 (p37 #5): "bad review" opened "Plan your building for a bad day" (hide rooms, active shooter). Those two lessons
  // come up only for emergency words too.
  const GRIM = new Set(['shooter', 'emergplan']);
  const SCARY = /\b(shoot\w*|gun|guns|weapon\w*|robb\w*|hold-?up|held up|bomb\w*|knife|stab\w*)\b/i;
  function search(q){
    const qw = words(q); if (!qw.length) return [];
    const calm = !SCARY.test(q) && !/\b(fire|smoke|emergency|attack\w*|danger\w*|threat\w*|911)\b/i.test(q);
    return corpus().filter(x => !calm || (!SCARY.test(x.t) && !GRIM.has(x.lesson))).map(x => { let s = 0; qw.forEach(w => { if (x.tw.has(w)) s += 3; else if (x.w.has(w)) s += 2; else if ([...x.w].some(y => y.startsWith(w) || w.startsWith(y))) s += 1; }); return {x, s: s / Math.sqrt(qw.length) + (x.own && s ? .5 : 0)}; })
      .filter(r => r.s >= 1.4).sort((a, b) => b.s - a.s).slice(0, 3).map(r => r.x);
  }
  A.helpSearch = search; // Ask uses the same search when the store runs without AI (fact ai.help)
  // fixp10 (p24 #5): the month a question names ("December", "Dec 2025", "last month", "this month") as 'YYYY-MM',
  // the latest one that is not in the future; null when none is named. "may" only as "in May" or "May 2026".
  const MONS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
  function monthAsked(s){
    const t = A.isoDay(new Date()), y = +t.slice(0, 4), mo = +t.slice(5, 7);
    if (/\blast month\b/.test(s)) return A.addDays(t.slice(0, 8) + '01', -1).slice(0, 7);
    if (/\bthis month\b|\bso far this month\b/.test(s)) return t.slice(0, 7);
    const x = s.match(/\b(?:(in|for|of|during|since|from) )?(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\b\.?(?:,? (20\d\d))?/);
    if (!x || (x[2] === 'may' && !x[1] && !x[3])) return null;
    const k = MONS.indexOf(x[2].slice(0, 3)) + 1, yr = x[3] ? +x[3] : k <= mo ? y : y - 1;
    return yr + '-' + String(k).padStart(2, '0');
  }
  const monthName = mk => new Date(mk + '-15T12:00:00').toLocaleString('en-US', {month:'long'})+(mk.slice(0, 4) === A.isoDay(new Date()).slice(0, 4) ? '' : ' '+mk.slice(0, 4));
  const HOWTO = /\bhow (do|to|can|should) (i|we|you)\b|\bwhat do i do\b/;
  // fixp16 (p36 #6): "remind me in 60 days to check spring sales": the owner's own dated to-do (Owner duties, owner
  // only), on their Today that day. Asked first, never set without a tap.
  const NUMW = {a:1, an:1, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, twelve:12, thirty:30, sixty:60, ninety:90};
  function remindWhen(s){
    const t0 = A.isoDay(new Date()), m = s.match(/\bin (\d{1,3}|a|an|one|two|three|four|five|six|seven|eight|nine|ten|twelve|thirty|sixty|ninety) (days?|weeks?|months?)\b/);
    if (m){ const n = /^\d+$/.test(m[1]) ? +m[1] : NUMW[m[1]]; return /^day/.test(m[2]) ? A.addDays(t0, n) : /^week/.test(m[2]) ? A.addDays(t0, 7 * n) : A.addMonths(t0, n); }
    if (/\btomorrow\b/.test(s)) return A.addDays(t0, 1);
    const d = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})\b/);
    if (d){ const mo = MONS.indexOf(d[1]) + 1, y = +t0.slice(0, 4); let x = y+'-'+String(mo).padStart(2, '0')+'-'+String(+d[2]).padStart(2, '0');
      if (x <= t0) x = (y + 1)+x.slice(4); return /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x) ? x : null; }
    return null;
  }
  // fixp17 (p38 #5): a store manager's own reminder ("recount manga in two weeks"). Kept in the manager-only area
  // 'checkup' (the database lets only managers and the owner read or save it: private_doc), S().checkup.remind[site],
  // and shown only to the person who set it, on their Today from that day until Done.
  const RM = () => { const s = S(); s.checkup = s.checkup && typeof s.checkup === 'object' ? s.checkup : {a:{}};
    const r = s.checkup.remind = s.checkup.remind && typeof s.checkup.remind === 'object' ? s.checkup.remind : {};
    return (r[S().site] = Array.isArray(r[S().site]) ? r[S().site] : []); };
  const rmMe = () => (window.SSShifts && SSShifts.meName && SSShifts.meName()) || A.me();
  const rmPid = () => { const n = rmMe(), p = ((((S().shifts || {}).team || {})[S().site]) || []).find(x => x.n === n); return p ? p.id : ''; };
  const rmMine = x => x.pid && rmPid() ? x.pid === rmPid() : A.samePerson(x.by, rmMe());
  const rmCan = () => S().tier === 'manager' && A.RANK[S().tier] >= A.RANK.manager;
  function rmAdd(t, due){ t = String(t || '').trim().slice(0, 140); if (!t || !due) return null;
    const x = {id:A.uid(), t, due, by:rmMe(), pid:rmPid(), created:A.isoDay(new Date()), done:''}; RM().push(x); A.save(); return x; }
  A.mgrRemind = {add:rmAdd, mine:() => RM().filter(rmMine), can:rmCan};
  if (window.SSAreas && SSAreas.needs) SSAreas.needs.push(() => { if (!rmCan()) return []; const t0 = A.isoDay(new Date());
    return RM().filter(x => rmMine(x) && !x.done && x.due <= t0).slice(0, 3).map(x => ({t:'⏰ Your reminder'+(x.due < t0 ? ' (from '+A.fmtDate(x.due)+')' : '')+': '+x.t, href:'#/myremind', dueOn:x.due, hiddenOk:true, area:'home'})); });
  function remindView(v){
    v.append(A.head('Today', 'My reminders', 'Your own reminders. Each shows on your Today from its day until you tap Done.'));
    if (!rmCan()){ v.append(h('p',{class:'msg'}, S().tier === 'owner' ? 'Your reminders are under Owner duties › My to-dos.' : 'Reminders here are for store managers.'), S().tier === 'owner' ? h('a',{class:'btn',href:'#/duties'},'Owner duties') : ''); return; }
    const inp = h('input',{type:'text',maxlength:'140',placeholder:'e.g. Recount the manga shelf','aria-label':'Remind me to',autocomplete:'off'}),
      dt = h('input',{type:'date','aria-label':'On',value:A.addDays(A.isoDay(new Date()), 14)});
    const f = h('form',{class:'card'}, h('label',{class:'f'},'Remind me to', inp), h('label',{class:'f'},'On', dt), h('button',{class:'btn',type:'submit'},'Add reminder'),
      h('p',{class:'small muted'},'Only you see it on Today. Staff and shift leads can\'t read it. It is kept with the store\'s manager records.'));
    f.addEventListener('submit', e => { e.preventDefault(); if (!dt.value) return toast('Pick a day'); const x = rmAdd(inp.value, dt.value); if (!x) return toast('Type what to remind you of');
      toast('Reminder set for '+A.fmtDate(x.due)+' ✓'); A.route(); });
    v.append(f);
    const L = RM().filter(rmMine).sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || a.due.localeCompare(b.due));
    v.append(h('div',{class:'card'}, h('h2',null,'Yours'), L.length ? h('ul',{class:'gllist'}, L.map(x => h('li',{class:'dtrow'+(x.done ? ' did' : '')},
      h('div',{class:'dttext'}, h('b',null,(x.done ? '✓ ' : '')+x.t), h('span',{class:'small muted'}, x.done ? 'Done '+A.fmtDate(x.done) : 'On '+A.fmtDate(x.due))),
      h('div',{class:'row dtacts'}, x.done ? h('button',{class:'btn quiet sm',type:'button',onclick:() => { x.done = ''; A.save(); A.route(); }},'Undo')
        : h('button',{class:'btn sm',type:'button',onclick:() => { x.done = A.isoDay(new Date()); A.save(); toast('Done: '+x.t); A.route(); }},'Done'),
        h('button',{class:'btn quiet sm',type:'button',onclick:() => { if (!confirm('Remove "'+x.t+'"?')) return; const l = RM(), i = l.indexOf(x); if (i >= 0) l.splice(i, 1); A.save(); A.route(); }},'Remove'))))) : h('p',{class:'small muted'},'None yet.')));
  }
  A.register({id:'myremind', name:'My reminders', what:'A store manager\'s own dated reminders, shown on their Today from that day until done.', tiers:['manager','owner'],
    views:{myremind:{t:'My reminders', ic:'⏰', render:remindView, hidden:true, min:'manager', area:'home'}}});
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => { if (t.modules && !t.modules.includes('myremind')) t.modules.push('myremind'); });
  function remindReply(q, s){
    const due = remindWhen(s), what = (q.match(/\bto (.{3,140})$/i) || [])[1];
    const t = String(what || q.replace(/^\s*(please |can you |could you )?(remind me|set (a |me a )?reminder)\s*/i, '')).replace(/\s*\b(in \S+ (days?|weeks?|months?)|tomorrow|on \w+\.? \d{1,2})\b\s*/ig, ' ').replace(/[?.!]+$/, '').trim();
    const text = (t || 'Reminder').charAt(0).toUpperCase() + (t || 'Reminder').slice(1);
    if (rmCan() && A.viewOn('myremind')){
      if (!due) return {t:'⏰ When? Say it like: "remind me in two weeks to recount the manga shelf".', acts:[['My reminders', '#/myremind']]};
      return {t:'⏰ Remind you on '+A.fmtDate(due)+': "'+text+'"?\nIt shows on your Today that day. Staff and shift leads can\'t see it.',
        acts:[['Yes, remind me on '+A.fmtDate(due), () => { rmAdd(text, due); toast('Reminder set for '+A.fmtDate(due)+' ✓'); }], ['My reminders', '#/myremind']]}; }
    if (S().tier !== 'owner' || !window.SSDuties || !SSDuties.addTodo || !A.viewOn('duties'))
      return {t:'Private reminders are for the owner and store managers. For something the team should see, put it on the Store calendar.', acts:A.viewOn('calendar') ? [['Store calendar', '#/calendar/list']] : []};
    if (!due) return {t:'⏰ When? Say it like: "remind me in 60 days to check spring sales" or "remind me on March 2 to call the rep".', acts:[['Owner duties', '#/duties']]};
    return {t:'⏰ Remind you on '+A.fmtDate(due)+': "'+text+'"?\nOnly you see it. It shows on your Today that day, and under Owner duties › My to-dos.',
      acts:[['Yes, remind me on '+A.fmtDate(due), () => { SSDuties.addTodo(text, due, 'From Ask the app'); toast('Reminder set for '+A.fmtDate(due)+' ✓ Only you see it.'); }], ['Owner duties', '#/duties']]};
  }
  // fixp17 (p38 #3): "the manga shelf looks thin, are books going missing?" got "Not sure". Missing stock, shrink and a
  // thin shelf go to the Shrink lesson, Stock count and (managers) Drawer counts, never to blaming anyone.
  const SHRINK = /\b(shrink\w*|(going|gone|go|goes|went) missing|(books?|stock|copies|items?|titles?|manga|inventory|products?|merch\w*) (are |is |keep |keeps |have been |has been )?(missing|disappear\w*|vanish\w*|walking off|walk(ing)? out)|disappear\w* (books?|stock|copies|items?)|missing (books?|stock|copies|items?|titles?|inventory|manga)|thin (shelf|shelves|section)|(shelf|shelves|section) (looks? |is |are |seems? )?(thin|bare|emptier))\b/;
  function shrinkReply(){
    const mgr = A.RANK[S().tier] >= A.RANK.manager, cnt = A.viewOn('count'), L = window.SSBasicsData && SSBasicsData.lessons;
    const acts = (L && L.shrink && A.VIEWS.lesson ? [['Shrink: where stock disappears', '#/lesson/shrink']] : []).concat(cnt ? [['Stock count: compare', '#/count/compare']] : [],
      mgr && A.viewOn('drawerlog') ? [['Drawer counts', '#/drawerlog']] : [], A.viewOn('security') ? [['Cameras and security', '#/security']] : []);
    if (mgr) return {t:'🧮 Missing or miscounted? Find out before you suspect anyone:\n1. Count the section on Stock count. It is saved; count it again in 2 weeks and tap Compare with last count.\n2. Get what sold in between (the register\'s sales-by-item report, or Shopify once it is connected).\n3. Check Drawer counts for worked days nobody counted.\n4. Fix the process first: paperwork and vendor mistakes cause over a quarter of losses. Never accuse: watch what people do, not who they are.', acts};
    return {t:'🧮 A shelf that looks thin is worth checking, calmly:\n1. '+(cnt ? 'Count the section on Stock count and tell your manager the number.' : 'Tell your manager which shelf and what looks short.')+'\n2. Don\'t guess who: books get sold, moved and miscounted too.\nSeeing someone take something right now? Stay safe and tell the person in charge.',
      acts:acts.concat(A.needOwnerDraft && A.viewOn('needowner') && S().tier !== 'owner' ? [['Note to the owner', Object.assign(() => A.needOwnerDraft('A shelf looks thin. Can we count it and check what sold?'), {href:'#/needowner'})]] : [])};
  }
  const YEARQ = q => /\b(sales|store|shop|business|we|i|money|growth|grow\w*|doing|did)\b/.test(q) && (/\bthis year\b.*\b(last|previous) year\b|\b(last|previous) year\b.*\bthis year\b|\byear over year\b|\bbetter than last year\b|\b(up|down|ahead|behind) (on|from|of) last year\b/.test(q) || (/\b(sales|doing|done|going)\b/.test(q) && /\b(this year|year so far|so far this year|all year|year to date)\b/.test(q))) && !/\b(tax\w*|order\w*|books? sold|best|worst|event\w*|return\w*|donat\w*|profit)\b/.test(q);
  // fixp17 (p40 #1): "what were my busiest days last November and December" goes to Last holiday season (plancal.js)
  const SEASON = q => (/\b(busiest|slowest|busy|rush|crazy|peak)\b/.test(q) && /\b(nov\w*|dec\w*|holidays?|christmas|season|black friday|thanksgiving|small business saturday)\b/.test(q)) || /\b(last|past) (holiday|christmas) season\b|\bholiday (season )?plan\w*\b|\bplan\w* (for )?the (holidays?|christmas)( season| rush)?\b|\bsold (last|in) nov\w* and dec|\bhire\w* (\w+ )?for (the )?(holidays?|christmas)\b|\bholiday season (sales|staff\w*|busy|last year)\b/.test(q);
  // fixp16 (p36 #7): best and worst sellers, by section: honest about where that comes from
  const SELLERS = /\b(best|worst|top|bottom|slowest|fastest)[- ]?(sell\w*|sections?|categor\w*|departments?|genres?)\b|\bsold (the )?(most|least|best|worst)\b|\b(books?|stock|titles?) that (sat|didn'?t sell|don'?t sell|won'?t sell)\b|\bsales by (section|category|genre)\b/;
  function sellersReply(){
    if (A.RANK[S().tier] < A.RANK.manager) return {t:'Sales by section are for the owner and managers.', acts:[]};
    const x = A.sectionSales && A.sectionSales(), sat = ['Books that sat: what to do', '#/buybudget/sat'];
    if (x){ const f = r => r.n+' '+A.money(r.s).replace(/\.\d\d$/, '')+' ('+r.share+'%)';
      return {t:'📊 '+(x.y ? x.y+' ' : '')+'by section, from the register report you loaded:\nBest: '+x.rank.best.map(f).join(' · ')+(x.rank.worst.length ? '\nWorst: '+x.rank.worst.map(f).join(' · ') : ''),
        acts:[['Sales by section', '#/buybudget/sections'], sat]}; }
    const shop = !A.usesShopify || A.usesShopify();
    return {t:'📊 Best and worst sellers need sales by section or by title. '+(shop ? 'Shopify sends those once it is connected. Without it, load' : 'Load')+' last year\'s sales by category from your register (a CSV file from Square, Lightspeed or any other) and this shows your best and worst sections.\nBooks that sat: the steps to get money back are in "Books that sat".',
      acts:[['Load last year\'s sales by section', '#/buybudget/sections'], sat].concat(shop && S().tier === 'owner' && A.viewOn('shopify') ? [['Connect Shopify', '#/shopify']] : [])};
  }
  function evMonthSay(g, mk){
    const nm = monthName(mk), L = g.ev.slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
    if (!L.length) return '🎤 No events logged in '+nm+'.'+(g.plans ? ' '+g.plans+(g.plans === 1 ? ' planned one was' : ' planned ones were')+' not logged: open it on Events and fill in "How did it go?".' : '');
    return '🎤 Events in '+nm+': '+L.length+' logged · '+g.people+' came'+(g.copies ? ' · '+g.copies+(g.copies === 1 ? ' copy' : ' copies')+' sold' : '')+'.\n'
      +L.slice(0, 6).map(x => A.fmtDate(x.date).replace(/, \d{4}$/, '')+' '+x.title+': '+(x.people || 0)+' came'+(x.copiesSold ? ', '+x.copiesSold+(x.copiesSold === 1 ? ' copy' : ' copies') : '')).join('\n')+(L.length > 6 ? '\n…and '+(L.length - 6)+' more.' : '')
      +'\n'+(g.sales > 0 ? 'Sales typed at them: '+A.money(g.sales)+'.' : 'No sales were typed for them ("Sales at the event" is optional on How it went), so the app can\'t say what they earned.')
      +(g.raised > 0 ? ' Raised for a cause: '+A.money(g.raised)+'.' : '')+(g.plans ? '\n'+g.plans+' more planned, not logged yet.' : ''); }
  const DAYN = d => (A.handbook ? A.handbook.DAYS : []).find(x => x[0] === d);
  function hoursReply(){
    const hrs = A.handbook && A.handbook.hoursOf(); if (!hrs && !(A.handbook && A.handbook.hoursAltOn && A.handbook.hoursAltOn(A.isoDay(new Date())))) return {t:'Nobody has written the hours down yet.', acts:A.RANK[S().tier] >= 3 ? [['Add the hours','#/handover/hours']] : []};
    const today = A.handbook.DAYKEY[new Date().getDay()], t12 = s => { const [hh, mm] = s.split(':').map(Number); return ((hh % 12) || 12)+(mm ? ':'+String(mm).padStart(2,'0') : '')+(hh < 12 ? ' AM' : ' PM'); };
    const alt = A.handbook.hoursAltOn ? A.handbook.hoursAltOn(A.isoDay(new Date())) : null, x = alt ? [alt.open, alt.close] : (hrs || {})[today]; // fixp18 (p40 #4): holiday hours
    return {t: x ? 'Today we\'re open '+t12(x[0])+' to '+t12(x[1])+'.'+(alt ? ' (Holiday hours, '+A.fmtDate(alt.from).replace(/, \d{4}$/, '')+' to '+A.fmtDate(alt.to).replace(/, \d{4}$/, '')+'.)' : '') : 'We\'re closed today.', acts:[['All the hours','#/handbook']]};
  }
  // w24 (a06, a08): a day the store was closed is marked on Today's sales (the same "Closed that day" as Weekly)
  function closedReply(s){
    const D = A.daySales, mgr = A.RANK[S().tier] >= A.RANK.manager, t = A.isoDay(new Date()), y = +t.slice(0, 4);
    const day = /christmas/.test(s) ? (t >= y + '-12-25' ? y : y - 1) + '-12-25' : /yesterday/.test(s) ? A.isoDay(new Date(Date.now() - 864e5)) : '';
    if (!mgr || !(D && D.canShut && D.canShut())) return {t:'The owner marks closed days. Tell them which day: they tap "Closed that day" on Today\'s sales.'};
    return {t:'1. Open Today\'s sales'+(day ? ' for '+A.fmtDate(day) : ' and pick the day')+'.\n2. Tap "Closed that day".\nThat day stops counting as missing sales. Closed the same day every week? Set regular closed days once on Store facts.',
      acts:[['Today\'s sales','#/sales'+(day ? '/'+day : '')]].concat(A.viewOn('facts') ? [['Regular closed days','#/facts/closed']] : [])};
  }
  // w24 (a08): "sales today": what is in for today (Today's sales), or where to look when the register isn't connected
  async function salesTodayReply(){
    const D = A.daySales;
    if (A.RANK[S().tier] < A.RANK.manager || !D || !D.soFar) return {t:A.drawerOn() ? 'Your cash sales are on Cash drawer when you count out. A manager sees all of today\'s sales.' : 'Ask a manager: they see today\'s sales.', acts:A.viewOn('till') ? [['Cash drawer','#/till']] : []};
    const x = await D.soFar().catch(() => null), acts = [['Today\'s sales','#/sales']];
    if (x && x.typed) return {t:x.t, acts};
    if (x) return {t:'Your register isn\'t connected, so today\'s sales are not in the app yet. Check the register\'s reports screen for today\'s total. Type it on Today\'s sales at closing.', acts};
    return {t:A.usesShopify && A.usesShopify() ? 'Shopify sends today\'s sales in. The total so far is on Money.' : 'Nothing rung up here yet today.', acts:A.usesShopify && A.usesShopify() ? [['Money','#/money']] : acts};
  }
  // w33 (a06): one line on today's sales for the who's-working answer: typed so far, else on the register until close
  async function salesLine(){
    const D = A.daySales; if (!D || !D.soFar) return '';
    const x = await D.soFar().catch(() => null); if (x && x.typed) return x.t;
    if (!x) return 'Sales today: '+(A.usesShopify && A.usesShopify() ? 'Shopify sends them in; the total so far is on Money.' : 'nothing rung up here yet.');
    const d0 = A.isoDay(new Date()), last = D.typed ? D.typed(A.addDays(d0, -60), d0, S().site).slice(-1)[0] : null;
    return 'Sales today: on the register until close.'+(last ? ' Last typed day: '+A.fmtDate(last.d)+', '+A.money(last.net)+'.' : '');
  }
  // The answer to one message: instant when the app knows it, else the Ask assistant (signed in), else an honest "don't know".
  // fixp14 (p32): a clerk alone typed "i think someone put a book in their bag" and got "Not sure", then a special-order
  // lesson. Theft, a yelling customer and "I'm shaken" (A.safeTopic, away.js) get the safety steps first, the right
  // lesson, and the owner. "Shaken" gets kind words, never wage or insurance lessons.
  // fixp17 (p37 #4): "how do I answer a one-star review" got "Not sure", and "send a message to all my staff" got the
  // Facebook message card. The owner and managers get the Reviews card and the lesson; staff tell the owner.
  const REVIEW = /\b(one|1|two|2)[- ]?stars?\b|\b(bad|negative|angry|mean|nasty|awful|google|yelp|online|facebook) reviews?\b|\byelp\b|\b(answer|reply|respond)\w* (to )?(a |the |this |that |my |our )?(\w+ )?reviews?\b|\breviews?\b.*\b(answer|reply|respond)/;
  function reviewReply(s){
    if (!REVIEW.test(s)) return null;
    const boss = A.RANK[S().tier] >= A.RANK.manager, les = A.VIEWS.lesson ? [['Lesson: Reviews and your Google listing (3 min)', '#/lesson/reviews']] : [];
    if (!boss) return {t:'⭐ Reviews are answered by the owner or a manager. Don\'t reply yourself. Tell them which review and what you know about it.',
      acts:(A.viewOn('needowner') && A.needOwnerDraft ? [['Tell the owner', Object.assign(() => A.needOwnerDraft('A review to answer: '), {href:'#/needowner'})]] : []).concat(les)};
    return {t:'⭐ A bad review:\n1. Wait until you are calm.\n2. Thank them, and say sorry for what went wrong.\n3. Say what you will do, or what you changed.\n4. Take it offline: ask them to call the store.\n5. Never argue, and never offer a reward to change it.\nThen mark it Replied on Reviews.',
      acts:(A.VIEWS.reviews && A.viewOn('reviews') ? [['Reviews: the reply, ready to copy', '#/reviews']] : []).concat(les)};
  }
  const TEAMTELL = /\b(message|tell|text|note|announce\w*|let)\b.{0,30}\b(all|whole|every(one|body)?|entire)\b.{0,12}\b(staff|team|employees?|crew|people)\b|\b(team|staff) (announcement|message|note)\b|\bannounce\w*\b.*\b(staff|team)\b|\btell (the |my )?(team|staff)\b/;
  function teamReply(s){
    if (!TEAMTELL.test(s) || !A.VIEWS.handoff || !A.viewOn('handoff') || /\b(shifts?|schedule)\b/.test(s)) return null;
    if (A.RANK[S().tier] < A.RANK.manager) return {t:'🔁 For the next person on shift, leave a Note for next shift. For everyone, ask the owner or a manager.', acts:[['Note for next shift', '#/handoff']]};
    return {t:'📣 Tell the whole team: write it once. It shows on everyone\'s Today until each person taps Got it, and you see who has seen it.', acts:[['Tell the whole team', '#/handoff/team']]};
  }
  // fixp18 (p37 #1): "make it right with an upset customer", "apologize", "give store credit" found the yelling-customer
  // card (staff words, "text the owner", shown to the owner). They mean Make something right; the owner decides any amount.
  const RIGHT = /\bmake (it|things|this|that) right\b|\b(upset|unhappy|disappointed) customer\b|\bcustomer (is |was |got )?(upset|unhappy|disappointed)\b|\bapologi[sz]\w*\b|\bsay sorry\b/;
  const CREDIT = /\b(give|giving|offer|offering)\b[^?.!]{0,20}\bstore credit\b|^\s*store credit\s*[?.!]*\s*$/;
  function rightReply(s){
    const mgr = A.RANK[S().tier] >= A.RANK.manager, sit = A.situationInfo && A.situationInfo('comp');
    if (!sit || !A.viewOn('away') || /\b(yell\w*|scream\w*|swear\w*|shout\w*|abusive|threat\w*|steal\w*|hit me)\b/.test(s)) return null;
    if (!RIGHT.test(s) && !(mgr && CREDIT.test(s) && !/\b(return\w*|refund\w*|receipts?|exchange\w*|swap\w*|balance|slip)\b/.test(s))) return null;
    const own = S().tier === 'owner', L = A.awayLim ? A.awayLim('comp') : 0, gift = A.VIEWS.gift && A.viewOn('gift') && mgr;
    const lead = own ? 'You\'re the owner: you decide any amount.' : L ? 'You may give up to '+A.money(L)+' on your own.' : 'The owner hasn\'t set a limit for this, so ask first.';
    return {t:'🎁 Make something right\n'+lead+'\n1. Say sorry and listen. Don\'t argue.\n2. Offer the fix: store credit, a free item, or a fee waived.\n3. Write it down on Make something right'+(own ? ', so it is on record.' : '. Over your limit, it goes to the owner from there.')+(gift ? '\n4. Store credit: give it in the app from there, with the amount already filled in.' : ''),
      acts:[['🎁 Make something right','#/away/comp']].concat(gift ? [['🎁 Give store credit','#/gift']] : [], !own && A.viewOn('needowner') ? [['I need the owner','#/needowner']] : [])};
  }
  // fixp18 (p39 #4): a swap question says which answer to tap, and opens the card with it picked
  const SWAPQ = /\b(exchange|swap)\w*\b|\b(different|other|wrong) (edition|copy|book|size|color|colour)\b/;
  function swapReply(s){
    if (!SWAPQ.test(s) || !A.retSwapGo || !A.viewOn('away') || /\b(gift ?cards?|books? (we|you) (buy|trade)|trade[- ]?in)\b/.test(s)) return null;
    const one = A.words && A.words().isBook ? 'book' : 'item';
    return {t:'🧾 A swap (exchange)\n1. Open the return card below: "Swapping for another '+one+'" is already picked.\n2. Answer the questions, and type the price of the one coming back.\n3. New one costs a different price? Type it in the swap box.\n4. Tap '+(S().tier === 'owner' ? 'Write it down' : 'Check my limit')+', then ring the return and the new '+one+' together on the register.',
      acts:[['Open it with Swap picked', A.retSwapGo]]};
  }
  // fixp18 (p40 #3): "should I stay open later in December", "change store hours for the holidays"
  // Customer orders that will miss Christmas, a day, or their own needed-by day (trace.js A.willMiss)
  const MISS = s => /\b(won'?t|will not|not going to|not gonna|might not|may not|isn'?t going to|aren'?t going to|doesn'?t|didn'?t|can'?t)\b[^?.!]{0,40}\b(make it|arrive|get here|be here|come in|in time|on time|by christmas|before christmas)\b|\b(orders?|books?)\b[^?.!]{0,40}\b(make it|arrive|get here|be here|come in|in time|on time)\b[^?.!]{0,20}\b(by|before|for|in time|on time)\b|\b(which|what|any|whose) (customer |special )?orders? (are |is |will be |be |running )*(late|at risk|in trouble)\b|\bmiss (christmas|their (date|day))\b/.test(s);
  function missReply(s){
    if (!MISS(s) || !A.willMiss || !A.viewOn('trace') || /\b(paycheck|payroll|shift|work|employee|staff)\b/.test(s)) return null;
    const t = A.isoDay(new Date()), xmas = /christmas|xmas|holidays?\b/.test(s), by = xmas ? (t > t.slice(0, 4)+'-12-25' ? +t.slice(0, 4) + 1 : t.slice(0, 4))+'-12-25' : '';
    const L = A.willMiss(by), what = by ? 'Christmas' : 'the day they need it by';
    if (!L.length) return {t:'Every open order'+(by ? '' : ' with a needed-by day')+' looks set to make '+what+'.', acts:[['Where is it?','#/trace']]};
    const sh = d => A.fmtDate(d).replace(/, \d{4}$/, ''), say = x => ({past:'needed by '+sh(x.need)+', still not here', late:'due '+(x.due ? sh(x.due) : '')+(by && x.need === by ? '' : ', needed by '+sh(x.need)), overdue:'was due '+(x.due ? sh(x.due) : '')+' and hasn\'t come', notordered:'not ordered yet', noday:'no arrival day written down'})[x.k];
    return {t:L.length+(L.length === 1 ? ' order' : ' orders')+' may not make '+what+':\n'+L.slice(0, 8).map(x => '• '+(x.it.who || 'No name')+', '+x.it.what+': '+say(x)).join('\n')+(L.length > 8 ? '\nAnd '+(L.length - 8)+' more.' : '')+'\nCall them before they have to call you.', acts:[['Where is it?','#/trace']]};
  }
  const HOLIHRS = /\b(stay|be|keep|open)\b[^?.!]{0,20}\b(open )?(later|longer|late|earlier|extra hours)\b|\b(change|extend|longer|extra|special|holiday|seasonal|december|november)\b[^?.!]{0,25}\b(store |shop |open )?hours\b|\bhours\b[^?.!]{0,25}\b(holidays?|christmas|december|november|season)\b/;
  function holiHoursReply(s){
    if (!HOLIHRS.test(s) || A.RANK[S().tier] < A.RANK.manager || /\b(my|staff'?s?|team'?s?|worked|timesheets?|pay)\s+(work |shift )?hours\b/.test(s)) return null;
    const rp = A.VIEWS.ripple && A.viewOn('ripple');
    return {t:'🕰️ Longer hours for the holidays:\n1. Check Last holiday season: which weeks, days and hours were busy.\n2. See what the extra hours cost and must sell (Change store hours).\n3. Set the holiday hours for those dates only. Your usual week stays as it is.',
      acts:[].concat(rp ? [['🕰️ Change store hours (cost)','#/ripple/hours.season']] : [['Decision planner','#/decide']], [['Holiday hours (dates only)','#/handover/hours']], A.VIEWS.season && A.viewOn('season') ? [['🎄 Last holiday season','#/season']] : [])};
  }
  function safeReply(q){
    const k = A.safeTopic && A.safeTopic(q); if (!k) return null;
    const owner = A.viewOn('needowner') && S().tier !== 'owner' ? [['I need the owner','#/needowner']] : [], away = A.VIEWS.away && A.viewOn('away'), txt = A.textOwnerSay ? A.textOwnerSay() : '';
    if (k === 'shaken') return {t:'Sorry. That sounds hard. You did nothing wrong.\n1. Take a minute in the back if you can. Breathe slowly.\n2. Tell the owner what happened. You don\'t have to handle it alone.'+(txt ? '\n'+txt : '')
      +'\n3. Write down what happened while you remember it.\nIf you feel unsafe, call 911.', acts:(away ? [['😣 Rough moment with a customer','#/away/rudeme']] : []).concat(owner)};
    const sid = k === 'creep' ? 'uncomfortable' : k, sit = A.situationInfo && A.situationInfo(sid), r = sit && A.situationRule(sid); if (!r) return null; // fixp15 (p32 #3)
    const st = A.splitSteps(r.t), own = S().tier === 'owner';
    // fixp18 (p37 #1): the owner is never told to text or tell the owner
    if (own) st.steps = st.steps.map(x => x.replace(/,? and (call|text|call or text) the owner( \(or tap I need the owner\))?/i, '').replace(/ ?\(or tap I need the owner\)/i, '').replace(/I'll have the owner call you\./, 'I\'ll call you back.')).filter(x => !/^Tell the owner\b/i.test(x));
    const body = st.steps.length ? (st.intro ? st.intro.replace(/[:.]\s*$/, '')+':\n' : '')+st.steps.map((x, i) => (i + 1)+'. '+x).join('\n') : r.t;
    const L = window.SSBasicsData && SSBasicsData.lessons, les = k === 'theft' && A.VIEWS.lesson && L && L.caught ? [[lessonName(L.caught),'#/lesson/caught']] : [];
    // the rest of the question ("…and wants a refund") keeps its own answer, one tap away
    const also = away && /\b(refund|return|exchange|money back)/i.test(q) ? A.situationInfo('refund') : null;
    return {t:sit.ic+' '+sit.t+(k === 'rudeme' ? '\nSorry that happened. You did nothing wrong.' : '')+(r.starter && A.RANK[S().tier] >= A.RANK.manager ? '\nFollow this. '+A.STARTER_SAY : '')+'\n'+body+(txt && !own ? '\n'+txt : ''),
      acts:(away ? [['Open the full answer','#/away/'+sid]] : []).concat(les, owner, also ? [['Also: '+also.t,'#/away/'+also.id]] : [])};
  }
  // fixp16 (p34 #4): "make an invoice for the school, 647.40 net 30" opened a blank form. The amount, the terms and a
  // named customer ("for Lincoln Middle School") go into Add (A.owedPre, owed.js), and an open entry for them is named.
  function invPre(q){
    const pre = {by:A.me ? A.me() : ''}, t = String(q).replace(/\bnet[- ]?(\d+)( days?)?/ig, (m0, n) => { const d = +n;
      if ([15, 30, 60].includes(d)) pre.terms = String(d); else if (d > 0 && d < 181){ pre.terms = 'date'; pre.due = A.addDays(A.isoDay(new Date()), d); } return ' '; });
    const m = /\$?\s?(\d{1,3}(?:,\d{3})+(?:\.\d\d)?|\d+\.\d\d|\$\s?\d+)(?![\d%])/.exec(t); if (m) pre.amt = +m[1].replace(/[$,\s]/g, '');
    const w = /\b(?:for|to|bill)\s+((?:[A-Z][\w'&.-]*\s?){1,5})/.exec(t); if (w) pre.who = w[1].trim().replace(/[.,]$/, '');
    return pre; }
  function invHad(pre){
    const L = A.owedOpen ? A.owedOpen() : [], k = n => String(n || '').trim().toLowerCase();
    const same = pre.who ? L.filter(x => k(x.who).includes(k(pre.who)) || k(pre.who).includes(k(x.who))) : L.filter(x => pre.amt && Math.abs(x.amt - pre.amt) < 0.005);
    const l = same.length ? same : pre.who ? [] : L; if (!l.length) return '';
    return 'Already on Owed to us, not paid: '+l.slice(0, 3).map(x => x.who+' '+A.money(x.amt)+(A.owedDue ? ' ('+A.owedDue(x)+')' : '')).join('; ')+(l.length > 3 ? '; and '+(l.length - 3)+' more' : '')+'. Check it isn\'t the same one before you add another.'; }
  // fixp16 (p34 #4): pricing a school's bulk order got the book-club answer. The cost share and what the store keeps,
  // worked out from the numbers in the question (copies, cover price, % off). Managers and the owner.
  const BULK = q => /\b(price|pricing|margin|quote|discount|charge|how much)\b/.test(q) && /\b(schools?|class(room)?|library|district|bulk|\d+ copies|many copies|teachers?|pta)\b/.test(q);
  function bulkSay(q){
    const g = A.cogsGuess ? A.cogsGuess(100) : null, keep = g ? g.pct / 100 : 0.4, cost = 1 - keep, pc = n => Math.round(n * 100)+'%';
    const n = +((/\b(\d{1,4})\s*(copies|books|students|kids)\b/.exec(q) || [])[1] || 0), p = +((/\$\s?(\d+(?:\.\d\d)?)/.exec(q) || /\b(\d+\.\d\d)\b/.exec(q) || [])[1] || 0),
      off = +((/\b(\d{1,2})\s*%/.exec(q) || [])[1] || 0) / 100;
    const head = 'Pricing a school or group order: the store pays about '+pc(cost)+' of the cover price for a book'+(g ? ' ('+g.say+')' : '')+'. Your supplier invoice has the real cost.';
    if (!(n > 0 && p > 0)) return head+'\n1. Cover price × copies = full price.\n2. Full price × '+pc(cost)+' = about what the books cost the store.\n3. Take your discount off the full price. What is left after the cost is what the store keeps.\n4. Every 5% off takes 5% of the full price straight off what the store keeps.\nAdd the cover price, copies and % off to your question and I\'ll do the math.';
    const full = n * p, c = full * cost, sale = full * (1 - off), k = sale - c;
    return head+'\n1. '+n+' × '+A.money(p)+' = '+A.money(full)+' full price.\n2. Cost to the store: about '+A.money(c)+'.\n3. '+(off ? pc(off)+' off: '+A.money(sale)+'. ' : 'At full price. ')+'The store keeps about '+A.money(k)+' ('+(sale > 0 ? pc(k / sale) : '0%')+' of the sale).\n4. Each 5% more off takes about '+A.money(full * 0.05)+' off that.'+(k < 0 ? '\nThat is below cost: ask the owner first.' : ''); }
  const INV_CUST = /\b(make|send|create|write|draw up|print|email|schools?|library|libraries|customers?|church|district|fair|club|teachers?|class|tax[- ]?exempt)\b/,
    INVOICE = { test: q => /\b(net[- ]?(10|15|30|45|60|90)( days?)?|(owes?|owed|owing) (us|the store)|accounts? receivable|bill (the|a|our) (school|library|customer|district))\b/.test(q)
      || (/\b(invoic\w*|purchase orders?|p\.?o\.? (number|#|no\.?))\b/.test(q) && INV_CUST.test(q)) };
  // fixp15 (p31 #3): online orders in the last 7 days, from Shopify's orders (Checkout marks them Online). Managers and the owner.
  async function onlineCount(){
    const no = {t:'Shopify isn\'t connected, so no online orders are counted yet. Once it is, Checkout marks each order Online or In store. The app can\'t tell pickup from delivery.', acts:[['Online orders, pickup and delivery', '#/guide/online']]};
    if (A.RANK[S().tier] < A.RANK.manager) return {t:'The owner and managers see online orders on Checkout. Pickup and delivery happen in Shopify.', acts:[['Online orders, pickup and delivery', '#/guide/online']]};
    if (A.demo || !A.sb) return no;
    const d0 = A.isoDay(new Date()), from = A.addDays(d0, -6);
    try { const r = await A.sb.from('shopify_orders').select('total,source').eq('cancelled', false).gte('day', A.addDays(d0, -59)).lte('day', d0).limit(1); // only "any at all?"
      if (r.error || !(r.data || []).length) return no;
      const wk = await A.allRows(() => A.sb.from('shopify_orders').select('total,source').eq('cancelled', false).eq('source', 'web').gte('day', from).lte('day', d0).order('order_id')); if (wk.error) return no;
      const L = wk.data || [], sum = L.reduce((a, o) => a + (Number(o.total) || 0), 0);
      return {t:(L.length ? L.length+' online order'+(L.length === 1 ? '' : 's')+' in the last 7 days, '+A.money(sum)+' taken (with tax).' : 'No online orders in the last 7 days.')+' Pickup and delivery aren\'t told apart here: Shopify has that.', acts:A.viewOn('checkout') ? [['Checkout', '#/checkout']] : []};
    } catch(e){ return no; } }
  const ONLINE = /\b(online (orders?|store|shop|sales?|ordering)|orders? (placed |made )?online|(buy|order|ordering|shop|shopping|bought|ordered) online|pick ?-?ups? in[- ]store|in[- ]store pick ?-?ups?|curbside|local deliver(y|ies)|we deliver\b|deliver (books |orders |it |them )?to (customers|people|their homes?|homes?)|deliver(y|ies) (area|zone|radius|fee|charge)s?|(ship|shipping) (orders )?to customers|e-?commerce)\b/;
  async function answer(q){
    const s = q.toLowerCase(), here = A.VIEWS[curView()] ? curView() : 'home';
    // Wave 10 (zv338 #2): when the app can't answer, the person's own words go to I need the owner, ready to send
    const toOwner = A.needOwnerDraft && A.viewOn('needowner') && S().tier !== 'owner' ? [['Send this to the owner', Object.assign(() => A.needOwnerDraft(q), {href:'#/needowner'})]] : [];
    { const u = A.emergency && A.emergency(q); if (u) return u; } // safety and scams before any word matching
    { const u = reviewReply(s) || teamReply(s); if (u) return u; } // fixp17 (p37): a bad review, or a note to the whole team
    { const u = rightReply(s) || (!(A.safeTopic && A.safeTopic(q)) && swapReply(s)); if (u) return u; } // fixp18 (p37, p39): make something right; a swap
    { const u = safeReply(q); if (u) return u; } // fixp14 (p32): theft, a yelling customer or "I'm shaken", in her own words
    { const u = holiHoursReply(s); if (u) return u; } // fixp18 (p40 #3)
    { const u = A.fairAsk && A.fairAsk(q); if (u) return u; } // fixp16 (p35): a book fair or other off-site sale, before buying books
    { const u = A.teenAsk && A.teenAsk(s, A.myBand ? A.myBand() : ''); if (u) return u; } // fixp18 (p41): work rules at 14-17, with or without AI
    { const u = staffBasics(s); if (u) return u; } // fixp18 (p41 #7): payday and who to ask, from the app's own records
    if (/^\s*(please |can you |could you )?(remind me|set (a |me a )?reminder)\b/.test(s)) return remindReply(q, s); // fixp16 (p36 #6)
    if (SHRINK.test(s)) return shrinkReply(); // fixp17 (p38 #3)
    if (/\bw-?2s?\b/.test(s) && !/\bw-?4\b/.test(s)) return A.VIEWS.payrollpaid && S().tier === 'owner'
      ? {t:'📄 W-2s go to everyone you paid in the year, also the ones who left, by January 31. Paid pay runs lists each person with their wages and a tick when it is sent.', acts:[['W-2s and wages by person', '#/payrollpaid/w2.'+(new Date().getFullYear() - (new Date().getMonth() < 10 ? 1 : 0))]]}
      : {t:'📄 Your W-2 for last year comes from the owner by January 31, even if you left. Moved? Give them your mailing address.', acts:A.viewOn('myhours') ? [['My hours and pay', '#/myhours']] : []};
    // the year run: "how have sales been this year", "this year compared to last year" answered "I don't want to guess"
    if (YEARQ(s) && A.VIEWS.yearsofar && A.viewOn('yearsofar')) return (A.yearSay ? A.yearSay().catch(() => null) : Promise.resolve(null)).then(t => ({t:'📆 '+(t || 'This year next to last year, month by month.'), acts:[['This year next to last year', '#/yearsofar']]}));
    { const u = missReply(s); if (u) return u; } // the year run: "what won't make it by Christmas" got last season's sales
    if (SEASON(s) && A.VIEWS.season && A.viewOn('season')) return {t:'📅 Last holiday season (Nov 15 to Dec 31): sales by week and weekday, the 10 busiest days, the same weeks the year before, and who was on the clock by hour.', acts:[['Last holiday season', '#/season']]}; // fixp17 (p40 #1)
    if (SELLERS.test(s) && A.VIEWS.buybudget) return sellersReply(); // fixp16 (p36 #7)
    // fixp14 (p31): "online orders with pickup and local delivery" got special orders, and "local delivery fee and driver" got
    // a vendor's cash-on-delivery driver. Our own online, pickup-in-store and delivery orders are Shopify's: say so plainly.
    // fixp15 (p31 #2, #3): "who on my staff gets told" and "how many online orders this week" get a sentence, not links
    const onl = ONLINE.test(s) || (/\b(online|web ?site|shopify)\b/.test(s) && /\borders?\b/.test(s));
    if (onl && /\b(who|staff|team|employees?)\b/.test(s) && /\b(told|tell|notif\w*|alert\w*|emails?|knows?|hears?)\b/.test(s))
      return {t:'Shopify emails the people on its staff list for new orders (in Shopify: Settings › Notifications › Staff notifications › Add recipient). This app doesn\'t alert anyone about online orders.', acts:[['Online orders, pickup and delivery', '#/guide/online']]};
    if (onl && /\b(online|web ?site)\b/.test(s) && /\b(how many|count|number of|earn\w*|made|brought in|total)\b/.test(s)) return onlineCount();
    if (ONLINE.test(s) && !/\b(products?|listings?|publish\w*|rules?|photos?)\b/.test(s)){ const dl = A.deliveryLine ? A.deliveryLine() : '';
      return {t:'Online orders, pickup in store and local delivery happen in Shopify, not in this app. The owner sets them up in Shopify (Settings › Shipping and delivery: Pickup in store, Local delivery), including the delivery area and fee.'
        + '\nThis app counts Shopify online orders in sales once Shopify is connected. It does not list them in Customer pickup: that list is for special orders and holds made here.' + (dl ? '\n' + dl : ''),
        acts:[['Online orders, pickup and delivery', '#/guide/online']].concat(A.viewOn('pickup') ? [['Customer pickup', '#/pickup']] : [])}; }
    // fixp15 (p34): "make an invoice for the school, 647.40 net 30" got a cash count-back. Invoices, net terms and purchase
    // orders (a customer paying the store later) go to Owed to us, before any change counting.
    if (BULK(s) && A.RANK[S().tier] >= A.RANK.manager && !/\b(vendors?|suppliers?|publishers?|wholesale)\b/.test(s)){
      const note = S().tier !== 'owner' && A.needOwnerDraft && A.viewOn('needowner') ? [['Note to the owner', Object.assign(() => A.needOwnerDraft('Group order to price: '+q), {href:'#/needowner'})]] : [];
      return {t:bulkSay(s)+'\nMore off than your discount limit? The owner sets group prices.'+(A.viewOn('owed') ? '\nThey pay later (net 30, a purchase order)? Add it to Owed to us.' : ''),
        acts:(A.viewOn('owed') ? [['Owed to us', '#/owed']] : []).concat(A.viewOn('away') ? [['My discount limit', '#/away/discount']] : [], note)}; }
    if (INVOICE.test(s) && !/\b(vendors?|suppliers?|publishers?|distributors?|ingram|we owe|packing slip|receiv\w*|check(ing)? (it |them )?in)\b/.test(s)){
      const exAct = /\btax[- ]?exempt|\bexemption\b|\bs-?211\b/.test(s) && A.viewOn('away') ? [['Tax-exempt customer', '#/away/taxexempt']] : [];
      if (A.viewOn('owed')){ const pre = invPre(q), had = invHad(pre), add = ['Add what someone owes'+(pre.amt ? ': '+A.money(pre.amt)+(pre.terms && pre.terms !== 'date' ? ', net '+pre.terms : '') : ''), Object.assign(() => { A.owedPre = pre; goTo('#/owed/new'); }, {href:'#/owed/new'})];
        return {t:(had ? had+'\n' : '')+'Owed to us keeps what schools, libraries and others owe the store on terms (net 30, a purchase order).\n1. Add who, what for, the amount, their PO number and when it is due.\n2. Tick Tax-exempt if they gave you the form.\n3. Print or copy the invoice and send it.\n4. Tap Mark paid when the money comes.',
          acts:[add, ['Owed to us', '#/owed']].concat(exAct)}; }
      return {t:'Invoices and paying later (net 30, a purchase order) are for the manager or the owner. Write down who it is for, what they want, their purchase order number and how to reach them, and pass it on.', acts:exAct.concat(toOwner)}; }
    if (S().tier === 'owner' && A.viewOn('yearpack') && /\b(accountant|cpa|bookkeeper|year[- ]?end (package|packet|pack|papers))\b/.test(s) && /\b(send|give|package|packet|pack|everything|files?|ready|needs?|wants?|year[- ]?end|papers)\b/.test(s)) return {t:'Year-end for your accountant: one list of what is done and what is missing for the year, and one download (zip) to send yourself.', acts:[['📦 Year-end for your accountant', '#/yearpack']]}; // fixp12 (p28)
    // fixp1 (p01): "declined but they say the money was taken": check Orders first, before any decline steps (ask.js)
    if (A.askCharged && A.askCharged(q) && A.askLocal){ const l = A.askLocal(q); if (l) return {t:l.say(), acts:[['Open Stuck? on Ring up a sale', l.href]].concat(toOwner)}; }
    // fixp11 (p24): "How did event nights do in December?" got the next planned one. A month named (not a how-to): that
    // month's logged events from "How it went" (managers and the owner).
    { const mk0 = monthAsked(s), past = mk0 && (mk0 < A.isoDay(new Date()).slice(0, 7) || /\b(did|went|came|was|were)\b/.test(s)),
        g = past && A.eventsIn && A.eventAsk && A.eventAsk.re.test(q) && !HOWTO.test(s) ? A.eventsIn(mk0) : null;
      if (g) return {t:evMonthSay(g, mk0), acts:[['Open Events', '#/events']].concat(A.viewOn('impact') ? [['Community impact report', '#/impact']] : [])}; }
    if (A.eventAsk && A.eventAsk.re.test(q)) return {t:A.eventAsk.say(), acts:[['Open '+A.eventAsk.t(), A.eventAsk.href()]]}; // fixp8 (p20): events before "check" or "sign"
    // p2 (p07): "expert mode" found Store mode. Expert, less help, beginner, more help: the help level, with one tap to switch.
    if (A.setHelpLevel && /\bexpert( mode)?\b|\b(less|fewer|more) (help|tips|hand-?holding)\b|\bbeginner( mode)?\b|\bi know my way\b|\bshow me around\b|\bhelp level\b/.test(s) && !/\b(tax|taxes|account\w*|lawyer|hire|hiring|pricing|appraisal)\b/.test(s)){
      const ex = A.expertOn ? A.expertOn() : A.helpLevel() === 'expert', to = ex ? ['new', 'Show me around'] : ['expert', 'Expert (less help)'];
      const unset = A.helpChosen && !A.helpChosen(); // fixp3 (p07): the same words as the Help menu
      return {t:'Help level now: '+(ex ? 'I know my way (Expert: less help)' : unset ? 'Not chosen yet (showing everything)' : 'Show me around')+'.\nExpert tucks tips and how-to lines behind a small "?", lets you pin tiles to Today, and adds keys on a computer (press ? to see them).\nShow me around gives a tip the first time each screen opens.\nChange it any time: Help, in the menu at the top.',
        acts:[['Switch to '+to[1], () => { A.setHelpLevel(to[0]); toast('Help: '+to[1]+'.'); }]]}; }
    // Round 19 (zv109): "the card reader restarted mid-sale, what do I do" got "Close the store". Only a short ask means "what's next".
    const words = s.split(/\s+/).filter(Boolean).length;
    // Council r25: a topic in the question (reader, refund...) always beats the generic what's-next.
    const topic = () => (A.askLocal && (A.askLocal(q) || {}).say) || (A.findSituations && A.findSituations(q, 2).some(x => x.strong >= 1));
    if (words <= 6 && /\b(what'?s next|what (do|should) i do|what now|next step|where do i start|i'?m lost)\b/.test(s) && !topic()) return nextReply();
    // Round 20 (zv114, council r30): "$50 cash for an $18.25 book" got "not sure". Two amounts and a cash word: work it out.
    { const am = (q.match(/\$?\d+(?:\.\d{1,2})?/g) || []).map(x => +x.replace('$', '')).filter(n => n > 0 && n < 10000);
      if (A.changeFor && am.length === 2 && /\b(change|cash|paid|pays|paying|gave|gives|hand(s|ed)?|bill|owe)\b/.test(s) && !/\b(refund\w*|discount|deposit|return\w*|off|percent|limit|split|half|each|invoic\w*)\b|\bnet[- ]?\d+\b|%/.test(s)){
        const g = Math.max(...am), t = Math.min(...am), r = A.changeFor(t, g); A.changePre = {t, g};
        const acts = A.viewOn('ringup') ? [['🧮 Open the change helper','#/ringup/change'], ['Other way round? (total '+A.money(g)+')', () => { A.changePre = {t:g, g:t}; location.hash = '#/ringup/change'; A.route(); }]] : [];
        if (r && r.change != null) return {t:'Change: '+A.money(r.change)+'\n(Total '+A.money(t)+', they handed you '+A.money(g)+'.)'+(r.change ? '\nGive: '+r.parts.join(', ')+'.' : '\nIt\'s exact: no change.')
          +(r.steps.length ? '\nCount it back (say it, or show each piece): "'+A.money(t)+'... '+r.steps.join('... ')+'."' : ''), acts}; }
      if (A.changeFor && am.length === 1 && /\b(work out|give|make|count|what) (the )?change\b|\bchange (for|from)\b/.test(s))
        return {t:'I need two amounts: the total, and what they handed you. For example: "$18.25, they gave $50".', acts:A.viewOn('ringup') ? [['🧮 Open the change helper','#/ringup/change']] : []}; }
    // Round 19 (zv107): "what-ifs" and "practice room" found nothing; list the three rooms.
    if (A.runWeek && A.runWeek.ROOMS && A.viewOn('runweek') && /\bwhat[- ]?ifs?\b|\bpractice rooms?\b/.test(s)){ const R2 = A.runWeek.ROOMS;
      return {t:'Three practice rooms. Made-up numbers, nothing real changes:', acts:Object.keys(R2).map(k => [R2[k].ic+' '+R2[k].t, '#/room/'+k])}; }
    // Round 21 (zv118, council r33): "do we have Return of the King" got refunds. A stock question is about the shelf.
    // Round 22 (zv119, council r35): answer it from the store's stock list (count, section), then the shelf.
    if (/^(do|does|did|would) (we|you|the store|y'?all) (have|carry|stock|sell|got)\b|\b(in stock|on the shelf|have any copies)\b/.test(s)){ const on2 = k => A.VIEWS[k] && A.viewOn(k);
      const title = q.replace(/^\s*(do|does|did|would) (we|you|the store|y'?all) (still )?(have|carry|stock|sell|got)( any( copies of)?)?\s*/i, '').replace(/\b(is|are)\b|\b(in stock|on the shelf|any copies)\b|[?.!]+/gi, ' ').trim();
      const live = A.haveLive ? await A.haveLive(title) : null;
      const hits = live && live.length ? live : A.haveIt ? A.haveIt(title) : [], any = (live && live.length) || ((S().inv || {})[S().site] || []).length || live;
      const acts = [...(on2('cwant') ? [['🔎 Do we have it?','#/cwant']] : []), ...(on2('wantbook') || A.words().isBook ? [[A.words().dontHave,'#/wantbook']] : []), ...(on2('away') ? [['A refund or return instead?','#/away/refund']] : [])];
      if (hits.length) return {t:(hits[0].live ? 'Shopify\'s stock count'+(A.haveAsOf ? A.haveAsOf(hits) : '')+' says:\n' : 'Our stock list says:\n')+hits.slice(0, 3).map(it => '• '+A.haveLine(it)).join('\n')+'\nThe list is not a live count and can be a few copies off: walk to the section and check the shelf.', acts};
      const W = A.words(), notHere = on2('wantbook') || W.isBook ? 'Tap "'+W.dontHave+'" to see how fast it can come and take their name.' : 'Take their name and number for the owner.';
      return {t:(any && title ? 'Not in our stock list ("'+title+'").\n1. Check the shelf where it would go, once.\n2. Not there? '+notHere
        : 'To see if we have '+W.a+':\n1. '+(A.REG_LOOKUP || 'Look it up on the register (search the title, check the count).')+'\n2. Check the shelf where it should be.\n3. Not here? '+notHere), acts}; }
    if (/\b(this screen|what is this|what'?s this|where am i)\b/.test(s)) return screenReply(here);
    // Wave 7 (zv309 #1): "when i work this week how many hours" got the store's hours. "I / my" means your own schedule.
    if (/\bmy (hours|shifts?|schedule)\b|\bwhen (do |am |will )?i (work|start|on)\b|\bhow many hours (do|did|have|will) i\b|\b(do|am) i work\b/.test(s) && A.myShiftsText){
      const t = A.myShiftsText(); if (t) return {t, acts:[['My hours and pay','#/myhours']].concat(A.VIEWS.schedule ? [['My schedule','#/schedule']] : [])}; }
    // Dec 27 (a09): "who is working right now" got lessons. Who is on the clock is on People; hours are on Timesheets.
    { const mgr = A.RANK[S().tier] >= A.RANK.manager, ts = mgr && A.viewOn('timesheets') ? [['⏱️ Timesheets','#/timesheets']] : [];
      if (/\bwho(?:'?s| is| are)? (?:working|on the clock|clocked in|in today|here|on today|on now|on shift|in the store|at work)\b|\b(?:anyone|anybody|someone) (?:on the clock|clocked in)\b/.test(s)){
        // Anchor 20 (a09): "who is working now and hours this week" got only Schedule. "Now", "clocked in" or "hours" is
        // answered from the People numbers; a day ahead without any of those is Schedule's.
        const nowQ = /\b(now|right now|currently|on the clock|clocked in|hours)\b/.test(s);
        if (!mgr && A.teamTodayText && !/\b(tomorrow|tonight|sunday|monday|tuesday|wednesday|thursday|friday|saturday|next|this week|weekend)\b/.test(s)) return {t:A.teamTodayText(), acts:A.VIEWS.schedule ? [['📅 Schedule','#/schedule']] : []}; // fixp13 (p29): today's team
        if ((!nowQ && /\b(tomorrow|tonight|sunday|monday|tuesday|wednesday|thursday|friday|saturday|next|this week|weekend)\b/.test(s)) || !mgr) return {t:'Who works when is on Schedule.', acts:A.VIEWS.schedule ? [['📅 Schedule','#/schedule']] : []};
        const on = window.SSShifts && SSShifts.onClock ? [...new Set(SSShifts.onClock().map(p => p.n.replace(' (sample)','')))] : [], N = A.peopleNums ? A.peopleNums() : null;
        // w33 (a06): "who is working today and how much have we sold" got only the clock. Today's schedule too, and the
        // sales part when it was asked (managers and the owner only, like the rest of this answer).
        const plan = window.SSShifts && SSShifts.todayPlan ? SSShifts.todayPlan() : [], sold = /\b(sold|sales|made|took in|brought in|selling)\b/.test(s) ? await salesLine() : '';
        return {t:(on.length ? 'On the clock now: '+on.join(', ')+'.' : 'Nobody is on the clock right now.')+'\n'+(plan.length ? 'Scheduled today: '+plan.join(', ')+'.' : 'Nobody is scheduled today.')
          +(N ? '\n'+on.length+' on the clock · '+N.hrs+' h worked this week'+(A.openSay ? A.openSay(N.open) : '')+'.' : '')+(sold ? '\n'+sold : ''),
          acts:[['👥 People','#/people']].concat(ts, A.VIEWS.schedule ? [['📅 Schedule','#/schedule']] : [], sold && A.viewOn('sales') ? [['Today\'s sales','#/sales']] : [])}; }
      if (ts.length && /\bhow (many|much) hours\b|\bhours (worked|this week|last week)\b|\b(team|staff|their|his|her)(?:'s)? hours\b/.test(s))
        return {t:'Everyone\'s hours, week by week, are on Timesheets.', acts:ts}; }
    // fixp11 (p25 #2): "does the gift card expire / work online / give cash back": the owner's gift card rules (gift.js)
    if (A.giftRules && A.viewOn('gift') && /\bgift ?cards?\b/.test(s) && (/\b(expir\w*|online|web ?site|internet|events?|cash (back|out)|change back|good for|use (it|them) for|used for)\b/.test(s) || /\b(return|refund)\w* (a |the |their |my )?gift ?cards?\b|\bgift ?cards?\b[^?.]{0,20}\b(returned|refunded|refundable|returnable)\b/.test(s))){
      const g = A.giftRules(s);
      return {t:'🎁 '+g.hit.join('.\n')+'.'+(g.ok ? '' : '\n(Starter rules: the owner hasn\'t checked them yet.)')+'\nAll the rules are under Sell a new gift card.', acts:[['🎁 Gift card or store credit','#/gift/new']].concat(S().tier === 'owner' ? [['Change the rules','#/giftlist/rules']] : [])}; }
    // w24 (a06, a08): "we were closed on Christmas, how do I tell it" got nothing useful; "sales today" got the deposit rule
    if (/\bclosed\b/.test(s) && /\b(tell|mark\w*|log|record|missing|were closed|christmas|thanksgiving|holiday|new year'?s|easter|that day|all day)\b/.test(s) && !/\b(drawer|safe|door|alarm)\b/.test(s)) return closedReply(s);
    if (/\bsales (so far )?(for )?today\b|\b(sold|made|taken|took in|brought in) (so far )?today\b|\btoday'?s sales\b(?!.*\b(share|send|tell)\b)/.test(s) && !/\b(share|send)\b/.test(s)) return salesTodayReply();
    if (/\b(hours|open today|close today|when (do|are) we (open|close))\b/.test(s)) return hoursReply();
    // Round 18 (council r21): fixed intents first, then a Need a decision? answer only on a clear match; otherwise "not
    // sure" with the closest few. (Round 17: "dog in a vest" got Dog Man books; round 18: "what's left" got gift cards.)
    if (A.VIEWS.runweek && A.viewOn('runweek') && /\b(what'?s|what is|whats) (still )?left\b|\brun (the store|it) (alone|on my own|by myself)\b|\bbefore i can run\b|\bsolo day\b/.test(s))
      return {t:'What\'s left is the first list on the week page: one line per day, with the day check and the jobs left.', acts:[['What\'s left','#/runweek']]};
    if (/\b(share|send|tell|say)\b.*\b(today'?s |the day'?s |day'?s )?numbers\b|\b(today'?s|the day'?s) (numbers|sales)\b/.test(s)){ const w = A.runWeek && (A.runWeek.DAYS[4].tasks || []).find(x => x.id === 'wnum');
      return {t:w ? w.why : A.drawerOn() ? 'Today\'s cash sales are on Cash drawer when you count out.' : 'Ask a manager: they see today\'s sales on Today.', acts:A.viewOn('till') ? [['Cash drawer','#/till']] : []}; }
    // fixw40 (r06): the owner asking about a vacation, a trip or a week off gets the Going away page (who's in charge, dates)
    if (A.VIEWS.away && A.viewOn('away') && S().tier === 'owner' && /\b(vacation|trip|week off|weeks off|days off|going away|go away|be away|away for|out of town|leave the store|honeymoon)\b/.test(s))
      return {t:'Going away? Pick who\'s in charge and the dates. Staff see it at the top of Today, and the app answers them the way you set it up.', acts:[['Going away','#/away/going'], ['Your limits','#/away']]};
    if (A.VIEWS.away && A.viewOn('away') && (/\b(owner|boss)('?s)?\b.*\b(away|gone|out|off|not here)\b|^need a decision|\bcan i (give|do|refund|discount|close|comp)\b(?!.*\b(number|phone|cell|address)\b)|\b(close early|called in sick)\b/.test(s)))
      return {t:(A.awayLine && A.awayLine() ? A.awayLine()+'Over a limit it\'s still the owner\'s call. ' : '')+'Tap what\'s going on: inside the owner\'s limits the answer is yes, and over them I\'ll tell you who to ask. Not on the list? Send it to the owner.', acts:[['Need a decision?','#/away']].concat(toOwner, [['Store rules','#/rules']])};
    // Wave 5 (zv290, zv292, zv294; council r123 B12): handoff notes and store rules got a customer answer from one word
    // ("coworker", "leave", "change"). They are app screens, so they are answered here first.
    if (A.VIEWS.handoff && A.viewOn('handoff') && /\b(notes?|hand-?offs?)\b/.test(s) && /\b(shift|coworkers?|co-workers?|anyone|anybody|someone|somebody|left me|for me|next person|last person|hand-?offs?)\b/.test(s)){
      const n = A.handoffNotes ? A.handoffNotes()[0] : null;
      return {t:n ? 'The newest note is from '+n.by+', '+A.fmtTime(n.at)+'. A new note also shows at the top of Today until you tap Got it.'
        : 'No notes yet. When someone leaves one, it shows at the top of Today until you tap Got it.', acts:[['🔁 Read or leave a note','#/handoff']]}; }
    // Wave 7 (zv306 #1): "what did Max change", "what changed while I was away" open the Changes list.
    { const m = s.match(/\bwhat (?:did|has) ([a-z]+) (?:change|changed|do|done)\b|\bwhat(?:'s| has)? changed\b|\bwho changed\b|\bchanges? (?:while|since)\b|\bwhile i was (?:away|gone|out)\b/);
      if (m && A.VIEWS.changes && A.RANK[S().tier] >= A.RANK.manager && A.changesList){
        const who = m[1] && !/^(you|i|we|they|someone|anyone|anybody|staff|people|the)$/.test(m[1]) ? m[1] : '', n = A.changesList().filter(c => !who || c.by.split(' ')[0].toLowerCase() === who).length;
        const nm = who ? who.charAt(0).toUpperCase() + who.slice(1) : '';
        return {t:'🕘 Changes: '+(who ? n ? nm+' made '+n+' change'+(n === 1 ? '' : 's')+' to records.' : nm+' changed no records. Their hours, sales, counts and orders are on the same screen.' : n+' change'+(n === 1 ? '' : 's')+' on record.')+'\nTime fixes, pay and PINs, people added, notes, drawer reasons and store rules, with who and when, newest first.',
          acts:[['🕘 Changes'+(who ? ' by '+nm : ''), '#/changes'+(who ? '/'+encodeURIComponent(nm) : '')]]}; } }
    // Dec 27 (a05): the owner's "drawer counts this week" opens Drawer counts, not the staff how-to on counting.
    if (A.RANK[S().tier] >= A.RANK.manager && A.viewOn('drawerlog') && /\bdrawer counts\b|\bdrawer counts? (this|last|for|from|on|by)\b|\b(over|short) (this|last) week\b/.test(s))
      return {t:'🧾 Drawer counts: each count-out and late count, over or short, and the days with no count.', acts:[['🧾 Drawer counts','#/drawerlog']]};
    // w23 (a06): "lock the tablet for the counter", "staff can't see the money" mean Store mode (owner or manager)
    // Dec 27 anchor 17 (a06): "leaving this tablet at the counter for staff, how do I hide my money stuff" is Store mode too
    if (A.RANK[S().tier] >= A.RANK.manager && A.VIEWS.kiosk && (/\b(lock|set up|turn)\b[^?.!]{0,30}\b(tablet|ipad|counter|device|screen)\b|\bstore mode\b|\bkiosk\b/.test(s) ||
      /\b(hide|hidden|private|keep (it |them )?(away|out of sight))\b[^?.!]{0,40}\b(money|numbers|sales|profit|pay|books|stuff|screens?)\b|\b(leav\w*|put|set|give|hand)\b[^?.!]{0,20}\b(tablet|ipad|device)\b[^?.!]{0,30}\b(counter|staff|employees?|clerks?)\b/.test(s) || /\b(staff|employees?|clerks?|team|workers?|kids?)\b[^?.!]{0,25}\b(can'?t|cannot|not|don'?t|won'?t)\b[^?.!]{0,15}\bsee\b[^?.!]{0,25}\b(money|numbers|sales|profit|pay|books)\b/.test(s)))
      return {t:'🔢 Store mode locks this device for the counter.\n1. On the counter tablet, open Store mode and tap Make this the store tablet.\n2. Staff tap their PIN: they see only their own work, never Money, pay or profit.\n3. To leave it, an owner or manager types their PIN.', acts:[['🔢 Store mode','#/kiosk']]};
    // fixp9 (p22): "how much did I spend buying used books this month" got the staff how-to on sellers. An owner or
    // manager gets the month's number from Buying from the public (visits and lot credits); staff go on to the how-to.
    if (S().tier !== 'owner' && A.viewOn('notes') && /\b(leave|send|write|give|tell)\b[^?.!]{0,25}\bowner\b[^?.!]{0,15}\b(a )?(note|summary|message)\b|\b(note|summary|message) (to|for) the owner\b/.test(s)) return {t:'📝 A note for the owner:\n1. Open Notes and write it.\n2. Tick "For the owner". It shows on the owner\'s Today.', acts:[['📝 Notes','#/notes']]}; // fixp12 (p26)
    // fixp11 (p26): "standing order", "subscription", "series hold", "pull list" got "Not sure". They mean a series hold.
    if (A.words && A.words().isBook && (/\bstanding orders?\b|\bseries holds?\b|\bpull ?lists?\b|\bhold (every|each|all)( the)?( new)? (volume|vol|issue|book)s?\b/.test(s) || (/\bsubscri\w*/.test(s) && /\b(manga|comics?|series|volumes?|vols?|customers?|regulars?)\b/.test(s)))){
      const m3 = A.RANK[S().tier] >= A.RANK.manager;
      return {t:m3 ? '📌 Series hold (a standing order): every new volume of a series, held for one regular.\n1. Open their card on Who\'s this?. Under Collects, tap "Hold every new volume of …". Or on Series on the shelf, open the series and tap "Hold every new volume for a customer".\n2. When the next volume is set or shows on the shelf, tap "Add N to the order list for holds" there.\n3. When the box comes in, Done checking in shows who it\'s for. Put it on the hold shelf and tap Text them.'
        : '📌 Series holds are set by a manager or the owner. When a box comes in, Done checking in says how many are held: set those aside for the hold shelf. A manager texts the customer.',
        acts:m3 ? [['🙋 Who\'s this?','#/whois']].concat(A.viewOn('series') ? [['📚 Series on the shelf','#/series']] : []) : A.viewOn('checkin') ? [['📦 Check in a delivery','#/checkin']] : []}; }
    // fixp12 (p27): margin math ("what price for 50% margin on a $9.25 cost", keystone), the monthly goal, non-book
    // sales this month, and "are snacks taxed" (the Money goal card and the department split on Today's sales)
    { const cost = (s.match(/\$\s?(\d+(?:\.\d+)?)\s*(?:cost|wholesale|each|a piece|apiece)?/) || s.match(/\b(?:costs?|cost me|paid|wholesale)\s*(?:is|of|at)?\s*\$?\s?(\d+(?:\.\d+)?)/) || [])[1],
        pm = (s.match(/(\d+(?:\.\d+)?)\s?%\s*(?:gross )?margin|margin (?:of )?(\d+(?:\.\d+)?)\s?%/) || []).slice(1).find(Boolean), key = /\bkeystone\b|\bdouble (the )?cost\b/.test(s);
      if (cost && (pm || key) && /\b(price|charge|sell|retail|shelf|what|how much)\b/.test(s)){
        const c = +cost, m = key ? 50 : +pm;
        if (m > 0 && m < 100){ const p = Math.round(c / (1 - m / 100) * 100) / 100;
          return {t:'🏷️ Price for a '+m+'% margin on a '+A.money(c)+' cost: '+A.money(p)+'.\nPrice = cost ÷ (1 − margin). '+A.money(c)+' ÷ '+(1 - m / 100).toFixed(2).replace(/0$/, '')+' = '+A.money(p)+'. You keep '+A.money(p - c)+' a piece.'+(m === 50 ? '\nThat is keystone: twice the cost.' : '\nKeystone (twice the cost) would be '+A.money(c * 2)+'.'),
            acts:A.viewOn('oneoff') ? [['🎁 New gift line','#/oneoff/line']] : []}; } }
      const mg = A.RANK[S().tier] >= A.RANK.manager && A.daySales && A.daySales.goalNow;
      if (/\b(monthly|sales|month'?s?)\b[^?.!]{0,20}\b(goal|target)s?\b|\b(goal|target)s?\b[^?.!]{0,25}\b(month|sales)\b|\bhow are we doing on\b[^?.!]{0,15}\bgoal\b/.test(s)){
        if (!mg) return {t:'The monthly goal is set by the owner or a manager, on Money.', acts:[]};
        const x = /\b(set|make|add|change|create|new)\b/.test(s) ? null : await A.daySales.goalNow().catch(() => null);
        if (!x) return {t:'🎯 Set a monthly goal on Money: type a sales goal (and, if you like, a share, like Gifts & cards 20% or Everything but Books 20%). Money and Today then show "January: $X of $Y".', acts:[['🎯 Set the goal','#/money/goal']]};
        return {t:'🎯 '+A.daySales.goalText(x).join('\n')+(x.pace && x.g.amt ? '\nAt this pace: about '+A.money(x.pace).replace(/\.\d\d$/, '')+' by the end of '+x.name+'.' : ''), acts:[['🎯 Money','#/money/goal']]}; }
      if (/\b(non-?book|sidelines?|gifts?( side| and cards)?|department|food and drink|snacks?)\b[^?.!]{0,30}\b(sales|sold|sell|share|percent|%)\b|\bsales by department\b/.test(s) && !/\btax(ed|es)?\b/.test(s)){
        if (!mg) return {t:'Sales by department are for the owner and managers, on Money.', acts:[]};
        const t0 = A.isoDay(new Date()), ly = /\blast year\b/.test(s) ? +t0.slice(0, 4) - 1 : +((s.match(/\b(20\d\d)\b/) || [])[1] || 0);
        // fixp13 (p27): "last year" (or a year) reads that year: the daily split or the year totals typed on Tax year
        if (ly){ const dy = A.daySales.deptYearAny && A.daySales.deptYearAny(ly, S().site);
          if (!dy) return {t:'📊 No department split was typed for '+ly+'. On Tax year ('+ly+'), type the year\'s totals by department from your register\'s yearly report.', acts:A.RANK[S().tier] >= A.RANK.owner ? [['📒 Tax year','#/books']] : []};
          const bk = dy.rows.find(x => x.id === 'books'), nb = Math.round((dy.tot - (bk ? bk.amt : 0)) * 100) / 100;
          return {t:'📊 '+ly+(dy.year ? ', from the year totals you typed:\n' : ', on the '+dy.days+(dy.days === 1 ? ' day' : ' days')+' split by department:\n')+dy.rows.map(x => x.n+' '+A.money(x.amt)+' ('+x.share+'%)').join(' · ')+(bk ? '\nNot books: '+A.money(nb)+' ('+(dy.tot > 0 ? Math.round(1000 * nb / dy.tot) / 10 : 0)+'%).' : ''), acts:A.RANK[S().tier] >= A.RANK.owner ? [['📒 Tax year','#/books']] : []}; }
        const ds = A.daySales.deptSum(t0.slice(0, 8) + '01', A.addDays(t0, 1), S().site);
        if (!ds) return {t:'📊 No split by department typed this month yet. On Today\'s sales, open "Split by department (optional)" under the total and type Books, Gifts & cards and Food & drink from your register\'s report.', acts:[['💵 Today\'s sales','#/sales']]};
        const bk = ds.rows.find(x => x.id === 'books'), nb = Math.round((ds.tot - (bk ? bk.amt : 0)) * 100) / 100;
        return {t:'📊 This month ('+new Date().toLocaleString('en-US', { month: 'long' })+'), on the '+ds.days+(ds.days === 1 ? ' day' : ' days')+' split by department:\n'+ds.rows.map(x => x.n+' '+A.money(x.amt)+' ('+x.share+'%)').join(' · ')+(bk ? '\nNot books: '+A.money(nb)+' ('+(ds.tot > 0 ? Math.round(1000 * nb / ds.tot) / 10 : 0)+'%).' : ''), acts:[['💵 Money','#/money']]}; }
      if (/\b(snacks?|candy|soda|pop|food|drinks?|candles?|gift cards?)\b[^?.!]{0,30}\btax(ed|able|es)?\b|\btax(ed|able)?\b[^?.!]{0,30}\b(snacks?|candy|soda|food|drinks?)\b/.test(s) && A.taxDiffer)
        return {t:'🧾 '+A.taxDiffer({own:true}).textContent.replace(/\s*\S+'s tax site ›$|\s*Your state's tax site ›$/, '')+'\nRing it up with the right tax setting on each product, and check your register\'s tax settings once.', acts:A.viewOn('pricecheck') ? [['🧾 Price and tax check','#/pricecheck']] : []}; }
    // fixp10 (p22 #2): "which used books sold" can't be known here: the register sends totals, not titles
    if (/\bused[- ]?books?\b/.test(s) && /\b(sold|sell[- ]?through|selling)\b/.test(s) && !/\b(sold|sell\w*) (it |them |books )?(to )?(us|the store)\b|\bto sell\b/.test(s))
      return {t:'📚 The app can\'t see which used books sold: '+(A.usesShopify && A.usesShopify() ? 'Shopify sends sales in as totals, not titles.\nTo see them, open Shopify\'s "Sales by product" report and search "used".' : 'the register keeps that, not the app.\nTo see them, open your register\'s sales by item report.')
        +'\nWhat you bought is on Buying from the public.', acts:A.viewOn('usedin') ? [['📚 Buying from the public','#/usedin/visits']] : []};
    const mgr2 = A.RANK[S().tier] >= A.RANK.manager, mk = monthAsked(s), mkNow = A.isoDay(new Date()).slice(0, 7);
    // fixp9 (p22): "how much did I spend buying used books this month" got the staff how-to on sellers. An owner or
    // manager gets the month's number from Buying from the public (visits and lot credits); staff go on to the how-to.
    // fixp10 (p24): the month asked ("in December"), not always this one
    // fixp11 (p24): "used books in December" (a month named, not a how-to) is the same question
    if (A.usedMonth && mgr2 && /\bused[- ]?books?\b/.test(s) && (/\b(spen[dt]|spending|bought|buy|buys|paid|cost|total|how much did)\b/.test(s) || (mk && !HOWTO.test(s))) && !/\bhow much (will|do|should) (you|we|i) pay\b/.test(s)){
      const m1 = mk || mkNow, t = A.usedMonth(m1) || {n:0}, nm = monthName(m1);
      return {t:t.n ? '📚 Used books bought in '+nm+': '+A.money(t.cash)+' cash · '+A.money(t.credit)+' store credit ('+t.n+(t.n === 1 ? ' visit' : ' visits')+').\nCash buys are in Expenses; store credit is owed until it is spent.'
        : '📚 No used-book buys recorded in '+nm+(m1 === mkNow ? ' yet' : '')+'. Each one is recorded on Price used books ("Record the visit").', acts:[['📚 Buying from the public','#/usedin/visits']]}; }
    // fixp10 (p22 #1, p24 #5): gift cards and store credit: what the store owes, or the credit given in a month, from the
    // Gift cards list's own totals. One customer's card ("on this card") is the look-up, below.
    const giftQ = /\bgift ?cards?\b|\bstore credits?\b/.test(s) && !/\b(this|her|his|their|my|a|one|the customer'?s?) (gift )?card\b|\bcard number\b|\blook ?up\b/.test(s);
    if (giftQ && mk && /\b(give|gave|given|giving|issued|hand(ed)? out)\b/.test(s) && /\bstore credits?\b/.test(s)){
      const g = mgr2 && A.giftCreditIn ? A.giftCreditIn(mk) : null;
      if (!g) return {t:'Store credit totals are for managers and the owner. Ask a manager.', acts:A.viewOn('needowner') && S().tier !== 'owner' ? [['I need the owner','#/needowner']] : []};
      return {t:'🎁 Store credit given in '+monthName(mk)+': '+A.money(g.sum)+' ('+g.n+(g.n === 1 ? ' credit' : ' credits')+')'+(g.ret.n ? ', '+A.money(g.ret.sum)+' of it for returns ('+g.ret.n+')' : '')+'.\nTaken-back credits are left out. Each one is on Gift cards and store credit.',
        acts:A.viewOn('giftlist') ? [['🎁 Gift cards and store credit','#/giftlist']] : []}; }
    if (giftQ && /\b(owe|owed|owing|unused|unspent|outstanding|sitting|liabilit(y|ies)|not (been |yet )?used|total|all together|altogether)\b/.test(s)){
      const g = mgr2 && A.giftOwedNow ? A.giftOwedNow() : null;
      if (!g) return {t:'The total owed on gift cards is for managers and the owner. To check one card: Gift card or store credit > Look up a card.', acts:A.viewOn('gift') ? [['🎁 Look up a card','#/gift']] : []};
      return {t:'🎁 Owed on gift cards and store credit: '+A.money(g.sum)+' ('+g.n+(g.n === 1 ? ' card' : ' cards')+').\nGift cards '+A.money(g.gift.sum)+' · Store credit '+A.money(g.credit.sum)+(g.reg ? ' · Sold on the register (not numbered) '+A.money(g.reg) : '')+'.'
        +(g.old.n ? '\nUnused 1 year or more: '+A.money(g.old.sum)+' ('+g.old.n+')'+(g.old3.n ? ' · 3 years or more: '+A.money(g.old3.sum)+' ('+g.old3.n+')' : '')+'.' : '')
        +'\nIt is money you owe customers, not income, until they use it.', acts:A.viewOn('giftlist') ? [['🎁 Gift cards and store credit','#/giftlist']] : []}; }
    // fixp10 (p24 #5): "December sales", "how much did we sell last month", "refunds in December": Money's own month
    // figures (A.daySales.month, the same sum as Money > Last month). Managers and the owner; staff are told where.
    const salesQ = /\b(sell|sold|sales|revenue|we made|(did|do) we make|take in|took in|brought in|spent|spend|profit|left over|refunds?|returns?|refunded)\b/.test(s) && !/\bsales tax\b|\bhow (do|to|can|should) (i|we|you)\b|\b(type|enter|record|log|add)\b|\bspen[dt] on\b|\b(gift ?cards?|store credits?|used[- ]?books?|events?|rules?|polic(y|ies))\b/.test(s);
    if (salesQ && (mk || /\bhow much did we (sell|make|take in|spend)\b/.test(s))){
      const m1 = mk || mkNow, nm = monthName(m1), retQ = /\b(refunds?|returns?|refunded)\b/.test(s) && !/\b(sell|sold|sales)\b/.test(s);
      if (!mgr2 || !A.daySales || !A.daySales.month) return {t:'Sales totals are for the owner and managers, on Money. Ask a manager.', acts:A.viewOn('needowner') && S().tier !== 'owner' ? [['I need the owner','#/needowner']] : []};
      if (m1 > mkNow) return {t:nm+' hasn\'t started yet.', acts:[['💵 Money','#/money']]};
      const m = await A.daySales.month(m1).catch(() => null), last = m1 === A.addDays(mkNow + '-01', -1).slice(0, 7);
      const go = m1 === mkNow ? [['💵 Money','#/money']] : last && A.daySales.showLast ? [['💵 Money: '+nm.replace(/ \d{4}$/, ''), Object.assign(() => { A.daySales.showLast(); location.hash = '#/money'; A.route(); }, {href:'#/money'})]]
        : A.viewOn('books') ? [['🧮 Tax year, by month','#/books']] : [['💵 Money','#/money']];
      if (!m) return {t:'Money couldn\'t add up '+nm+' just now. Open it to see.', acts:go};
      const ret = m.returns ? 'Refunds and returns: '+A.money(m.returns)+', already taken out of Sales in.' : 'No refunds typed for '+nm+'.';
      if (retQ) return {t:'↩️ '+nm+': '+ret, acts:go};
      const out = m.left, spent = 'Spent '+A.money(m.spent + m.pay);
      return {t:'💵 '+nm+(m1 === mkNow ? ' so far' : '')+', from Money:\n'+(!m.src ? 'No sales in for '+nm+'. '+spent+'.'
        : 'Sales in '+A.money(m.sales)+' · '+spent+(m.gap ? '.\nSales missing for '+m.gap.miss+' of '+m.gap.of+' days, so no Left figure yet.' : ' · '+(out >= 0 ? 'Left ' : 'Short ')+A.money(Math.abs(out))+(m.cogsEst ? ' (estimate)' : '')+'.'))
        +(m.returns ? '\n'+ret : ''), acts:go}; }
    // w23 (a03): "how much should I set aside for taxes" gets the set-aside number from Money, with the link to it (owner)
    if (/\b(set|put|keep|save)( it)? (aside|away)\b[^?.!]{0,30}\btax(es)?\b|\btax(es)?\b[^?.!]{0,30}\b(set|put|keep|save) (aside|away)\b|\bhow much\b[^?.!]{0,20}\b(save|keep)\b[^?.!]{0,20}\btax(es)?\b/.test(s)){
      if (S().tier !== 'owner' || !A.daySales || !A.daySales.taxOwed || !A.books) return {t:'Tax money is the owner\'s job. I won\'t guess a number.', acts:A.viewOn('needowner') ? [['I need the owner','#/needowner']] : []};
      const o = await A.daySales.taxOwed().catch(() => null), go = [['💵 Where it comes from: Money','#/money']];
      if (!o || !o.known || o.st.unknown) return {t:'Money works out what to set aside once your sales and sales tax rate are in. I won\'t guess a number.', acts:go};
      return {t:'Set aside about '+A.money(o.left)+' for tax.\n'+A.money(o.sales)+' sales tax not paid + '+A.money(o.inc)+' income tax for '+o.d.y+(o.paid > 0 ? ' − '+A.money(o.paid)+' estimated tax paid' : '')+'.'
        +(o.hi - o.lo >= 1 ? '\nIf your earlier payments were made: '+A.money(o.lo)+' · if not: '+A.money(o.hi)+'. Answer the questions on Money to be sure.' : ''), acts:go}; }
    // fixp4 (p09): "how much can I take home this month" got "Not sure". The owner gets Money's safe-to-take line.
    if (/\b(take home|take out|pay myself|draw|take for myself|keep for myself)\b/.test(s) && /\b(how much|can i|safe|should i|much)\b/.test(s) && !/\b(tax(es)?|bills?)\b[^?.!]{0,10}\b(take out|draw)\b/.test(s)){
      if (S().tier !== 'owner' || !A.daySales || !A.daySales.safeTake) return {t:'What the owner takes out is the owner\'s call. I won\'t guess a number.', acts:A.viewOn('needowner') ? [['I need the owner','#/needowner']] : []};
      const t = await A.daySales.safeTake().catch(() => null);
      if (!t) return {t:'Owner pay works it out once last month\'s sales are in. I won\'t guess a number.', acts:[['Owner pay','#/ownerpay']]};
      return {t:A.daySales.safeSay(t)+'\nA rough guide, not a rule. The cushion is the bills and staff pay in Can I pay my bills?', acts:[['Owner pay','#/ownerpay'],['Can I pay my bills?','#/cashflow']]}; }
    // Dec 27 (a07): "close last month", "month end" open the Close <Month> card on Money > Last month (owner only).
    if (/\b(close|closing)( out)? (the |last |this |my )?(month|books)\b|\bmonth[- ]end\b/.test(s)){
      const nm = new Date(A.addDays(A.isoDay(new Date()).slice(0, 8) + '01', -1) + 'T12:00:00').toLocaleString('en-US', {month:'long'});
      if (S().tier !== 'owner' || !A.daySales || !A.daySales.showLast) return {t:'Closing the month is the owner\'s job, on Money.', acts:A.viewOn('needowner') ? [['I need the owner','#/needowner']] : []};
      return {t:'📅 Close '+nm+' is on Money, under Last month. It lists days with no sales, usual bills not logged, pay and stock. Then tap Close '+nm+'.',
        acts:[['📅 Close '+nm, Object.assign(() => { A.daySales.showLast(); location.hash = '#/money'; A.route(); }, {href:'#/money'})]]}; }
    // Wave 6 (zv302 #2, council r124 B12): "time fix" and "what did staff ask" mean Asked of you (a manager's list).
    if (/\btime[- ]?fix(es)?\b|\b(staff|team|clerks?|employees?|someone|anyone|anybody|people)\b[^?.!]{0,20}\b(asked|ask|sent|requests?|questions?)\b|\basked (of )?(me|you)\b|\b(fix|change)(es)? (to|in|on) (their|his|her|the) (hours|times?|punch\w*|clock\w*)\b/.test(s)){
      if (A.askedOpen && A.RANK[S().tier] >= A.RANK.manager){ const n = A.askedOpen().length;
        return {t:'✋ Asked of you: '+n+' waiting.\nStaff questions and time fixes land there, at the top of Today. '+(n ? 'Reply to each, or tap Done.' : 'Nothing is waiting right now.'), acts:[['✋ Asked of you','#/asked']]}; }
      if (/\btime[- ]?fix|\bclock/.test(s) && A.viewOn('needowner')) return {t:'Forgot to clock in or out? Open I need the owner and tap "Ask the owner to fix my start time". The owner fixes it; you never change punches yourself.', acts:[['I need the owner','#/needowner']]}; }
    // Wave 6 (zv295 #2, council r124 B13): "what is my pay" goes to the person's own pay, never to a money guide.
    if (/\bmy (pay|paycheck|pay ?check|wages?|hours|check|pay ?stub|pay rate)\b|\bhow much (do|did|will|have) i (get paid|make|made|earn|earned)\b|\bwhen (do|will) i get paid\b/.test(s) && !/\b(sales tax|bills?)\b/.test(s)){
      const t = S().tier;
      if (t === 'owner') return {t:'Your own pay as the owner is on Owner pay. I won\'t guess a number.', acts:A.viewOn('ownerpay') ? [['Owner pay','#/ownerpay']] : []};
      if (A.RANK[t] >= A.RANK.manager) return {t:'Your hours and pay this week are on Timesheets, on your own line. I won\'t guess a number.', acts:A.viewOn('timesheets') ? [['⏱️ Timesheets','#/timesheets']] : []};
      return {t:'Your hours and pay this week are on Schedule, at the bottom: "Your hours and pay". Only you, managers and the owner see it. Pay day or your rate: ask the owner.', acts:[['📅 Your hours and pay','#/schedule']].concat(A.viewOn('needowner') ? [['I need the owner','#/needowner']] : [])}; }
    // Wave 6 (zv303 #5, council r124 B13): "how much sales tax do I owe" never gets "not sure". It names the screen with
    // the app's own total (Tax year), and says the due date comes from the state. No number is said here: a figure from
    // typed days only could be short when sales also come from the register (council r124: never guess on money).
    // w33 (a04, a05): "I won't guess it" while Money said "$3,551 by Feb 1 (guess)". The owner now gets Money's own
    // "Still to send" figure and date (A.daySales.sendParts), marked "(our guess)" the same way; never another number.
    const incQ = /\b(income|estimated|quarterly) tax(es)?\b|\birs\b/.test(s) && !/\bsales tax\b/.test(s);
    if ((/\bsales tax\b/.test(s) || incQ) && /\b(owe|owed|due|pay|send|file|how much|when)\b/.test(s)){
      if (!A.viewOn('books')) return {t:(incQ ? 'Income tax' : 'Sales tax')+' is the owner\'s job. I won\'t guess a number.', acts:A.viewOn('needowner') ? [['I need the owner','#/needowner']] : []};
      const o = S().tier === 'owner' && A.daySales && A.daySales.sendParts ? await A.daySales.taxOwed().catch(() => null) : null,
        ok = o && o.known && !o.st.unknown && !o.d.noSales, how = [['How we got this ›','#/money/setaside']];
      if (ok){ const ps = A.daySales.sendParts(o).filter(x => x.k === (incQ ? 'inc' : 'st')).map(x => x.t.replace(' (guess)', ' (our guess)'));
        return {t:ps.length ? 'Money says: '+ps.join(' · ')+'.'+(/our guess/.test(ps.join()) ? '\n"Our guess" means you haven\'t told us how often you file. Pick it on Money.' : '')
          : (incQ ? 'Money shows no income tax to send right now.' : 'Money shows no sales tax to send right now.'), acts:how.concat(incQ ? [] : [['🧮 Tax year','#/books']])}; }
      if (incQ) return {t:'Money shows your next income tax payment once your sales and tax rate are in. I won\'t guess a number.', acts:[['💵 Money','#/money']]};
      return {t:'Tax year and Tax summary show the sales tax collected this year. That is the state\'s money, not yours: keep it aside.\n'
        +'What you owe for each period, and when it is due, is on your state sales tax account (the filing schedule the state gave you). I won\'t guess it.', acts:[['🧮 Tax year','#/books']].concat(A.viewOn('taxsum') ? [['📒 Tax summary','#/taxsum']] : [])}; }
    // Wave 6 (zv298 #3): a return with no receipt gets the short rule right here, and a button with "No receipt" picked.
    if (A.noReceipt && A.viewOn('away') && /\b(no|without( a| the)?|lost( the| their| her| his)?|forgot( the| their| her| his)?|didn'?t keep( the)?) receipts?\b/.test(s) && !/\b(we|you|the store|store) (buy|trade)\b/.test(s)){
      const r = A.noReceipt();
      return {t:'↩️ A return with no receipt\n'+r.rule+(r.starter && A.RANK[S().tier] >= A.RANK.manager ? ' ('+A.STARTER_SAY.replace(/^It's /, 'This is ')+')' : '')+'\n'+r.steps.map((x, k) => (k + 1)+'. '+x).join('\n'),
        acts:[['Open it with "No receipt" picked', r.go]].concat(A.viewOn('needowner') && S().tier !== 'owner' ? [['I need the owner','#/needowner']] : [])}; }
    if (A.VIEWS.rules && A.viewOn('rules') && (/\b(change|edit|write|add|update|set|make|fix|remove|delete)\b[^?.!]{0,30}\b(rules?|polic(y|ies))\b/.test(s) || /\b(store|shop) rules?\b|\b(where|find|see|read|list)\b[^?.!]{0,20}\brules\b/.test(s))){
      const mgr = A.RANK[S().tier] >= A.RANK.manager;
      return {t:mgr ? 'Store rules has every rule with its why.\n1. To change one, tap Edit under it.\n2. To add one, use Write your own rule at the bottom.'
        : 'Store rules has every rule with its why. Only the owner or a manager can change one: ask them.', acts:[['⚖️ Store rules','#/rules']].concat(mgr ? [] : [['I need the owner','#/needowner']])}; }
    // The store's own know-how (Teach your store) answers first when it matches: "where are the cleaning supplies"
    // is the owner's written answer, not the "ran out of supplies" limit.
    { const own = search(q).filter(x => x.own); if (own.length && /\b(where|how do (i|we)|how to)\b/.test(s)) return {t:own.length === 1 ? 'Here\'s what I have:' : 'Here\'s what I found:', list:own.slice(0, 3)}; }
    // fixp18 (p37 #4): the store's own published lesson answers when its title matches the question ("a special order is late")
    const ownHits = search(q).filter(x => x.own), qw2 = wordsOf(q).filter(w => w.length > 3);
    const ownTop = ownHits.find(x => [...x.tw].filter(w => w.length > 3 && qw2.includes(w)).length >= 2);
    if (ownTop) return {t:'Your store\'s own way: '+ownTop.t, list:[ownTop]};
    if (!/^something'?s broken$/.test(s) && A.findSituations && A.viewOn('away')){
      const all = A.findSituations(q, 2).sort((a, b) => b.strong - a.strong || b.sc - a.sc), top = all[0], next = all[1];
      // Wave 5 (council r123 B12): one specific word in a long question ("keep" in "keep track of what I owe my
      // consignors") is a weak match, not an answer. At least a third of the question's words must hit.
      const fits = x => x.strong >= 2 || x.strong * 3 >= x.n;
      const sure = top && top.strong >= 1 && top.sc >= 2 && fits(top) && (!next || next.strong < top.strong);
      if (sure && top.kind === 'limit') return {t:top.ic+' '+top.t+'\nThis one has a limit the owner set. Open it to check the amount: it says what you can do on your own and what to say.', acts:[['Open it','#/away/'+top.id]]};
      // Wave 5 (zv294, council r123 B14): "the owner hasn't written their own rule" now links to writing it (owner or
      // manager), or to asking the owner, with the topic filled in (staff).
      const ownRule = sit => { const st = (window.SSReferee.SITUATIONS || []).find(x => x[0] === sit.id), key = st && (st[4] || st[0]);
        if (A.RANK[S().tier] >= A.RANK.manager) return A.viewOn('rules') ? [['✍️ Write the store\'s own rule','#/rules/'+key]] : [];
        return A.needOwnerDraft ? [askOwnerAct(sit)] : []; };
      // Wave 6 (zv298 #1, #4): a question about one customer's card asks for the facts, not the store's rule. When the
      // question itself says "ask the owner" (or the owner's name), Ask the owner leads.
      const DRAFT = {giftcard:'A customer is asking what\'s left on their gift card: name / last 4 / amount / when bought'};
      const askOwnerAct = sit => ['Ask the owner', () => A.needOwnerDraft(DRAFT[sit.id] || 'What is our store rule for "'+sit.t+'"?', true)];
      const bossNames = (A.teamNow ? A.teamNow() : []).filter(p => p.tier === 'owner').map(p => String(p.n || '').split(' ')[0].toLowerCase()).filter(n => /^[a-z]{2,}$/.test(n));
      const wantsOwner = new RegExp('\\b(ask|text|call|tell|check with|message)\\b[^?.!]{0,12}\\b(owner|boss'+bossNames.map(n => '|'+n).join('')+')\\b').test(s);
      const leadOwner = (r, sit) => { if (!r || !wantsOwner || !A.needOwnerDraft) return r;
        return Object.assign({}, r, {acts:[askOwnerAct(sit)].concat(r.acts.filter(a => a[0] !== 'Ask the owner'))}); };
      // fixp9 (p21): "look up a gift card by name" got only the register's order history. With Gift cards on, the app's
      // own list leads (by number; managers also by name), then the rule.
      const giftFirst = sit => sit.id === 'giftcard' && A.VIEWS.gift && A.viewOn('gift') ? 'This app keeps the store\'s gift cards and store credit. Look it up first: Gift card or store credit > Look up a card, by '+(A.RANK[S().tier] >= A.RANK.manager ? 'number or name' : 'number')+'. Not there? Then:\n' : '';
      const ruleReply = sit => { const r = sit && A.situationRule(sit.id); if (!r) return null; const st = A.splitSteps(r.t), gf = giftFirst(sit);
        if (gf) return {t:sit.ic+' '+sit.t+(r.starter && A.RANK[S().tier] >= A.RANK.manager ? '\nFollow this. '+A.STARTER_SAY : '')+'\n'+gf+(st.steps.length ? st.steps.map((x, k) => (k + 1)+'. '+x).join('\n') : r.t), acts:[['Look up a card','#/gift'], ['Open the full answer','#/away/'+sit.id]].concat(r.starter ? ownRule(sit) : [])};
        return {t:sit.ic+' '+sit.t+(r.starter && A.RANK[S().tier] >= A.RANK.manager ? '\nFollow this. '+A.STARTER_SAY : '')+'\n'+(st.steps.length ? (st.intro ? st.intro.replace(/:$/, '')+':\n' : '')+st.steps.map((x, k) => (k + 1)+'. '+x).join('\n') : r.t),
          acts:[['Open the full answer','#/away/'+sit.id]].concat(r.starter ? ownRule(sit) : [])}; };
      const rr = sure && leadOwner(ruleReply(top), top);
      if (rr) return rr;
      // Round 19 (zv109): the app's own how-to answers (card reader down, big bill...) beat a loose situation guess.
      // One that points at a store rule is shown the same way as above, starter mark included (council r28).
      const loc = !sure && A.askLocal && A.askLocal(q);
      // council r61: a "maybe" match is never the answer: say there's no rule yet, put it on the owner's list, offer it as related
      if (loc && loc.maybe){ if (A.knowAsk) A.knowAsk(q);
        return {t:'Nothing is written about this yet, so don\'t guess. It\'s on the owner\'s list now. If a customer is waiting, say: '+(A.SAFE_SAY || '"Let me check with the owner and get back to you."'), acts:(toOwner.length ? toOwner : needLinks(q)).concat(loc.href ? [['Maybe related (not an answer): '+loc.t, loc.href]] : [])}; }
      if (loc){ const m = /^#\/away\/(\w+)$/.exec(loc.href || ''), sit = m && A.situationInfo && A.situationInfo(m[1]);
        const viaRule = sit && sit.kind === 'rule' && ruleReply(sit);
        return viaRule || {t:loc.say(), acts:loc.href ? [['Open '+loc.t, loc.href]] : []}; }
      if (all.length && !sure){ const hits = search(q).slice(0, 3);
        // Only everyday words matched a situation ("small" in "grow or stay small"): the handbook answers instead.
        if (!(top.strong >= 1) && hits.length) return {t:hits.length === 1 ? 'Here\'s what I have:' : 'Here\'s what I found:', list:hits};
        // Wave 5 (council r123 B12): a weak guess is never the answer. Say "not sure" and link the closest screens first.
        // Wave 6 (zv298 #2, council r124 B13): I need the owner comes first, and guides that share no real word with the
        // question (damaged shipment, keep in stock) are left out, so the way to the owner stays on the screen.
        const close = screenHits(q).concat(all.filter(fits).map(x => [x.ic+' '+x.t, '#/away/'+x.id])).slice(0, 3);
        const need = toOwner.length ? toOwner : A.viewOn('needowner') && S().tier !== 'owner' ? [['I need the owner','#/needowner']] : [];
        const COMMON = new Set('keep track find make take give need want know tell show help work much many like time today thing'.split(' ')), qw = wordsOf(q).filter(w => w.length > 3 && !COMMON.has(w)), rel = hits.filter(x => wordsOf(x.t).some(w => qw.includes(w)));
        const ownL = ownHits.slice(0, 1).map(x => ['How we do it here: '+x.t, x.href]); // fixp18 (p37 #4): the store's own lesson, linked first
        return {t:'Not sure. I don\'t want to guess.'+(need.length ? ' The owner can answer it.' : '')+(close.length || ownL.length ? ' Closest screens:' : ''), acts:ownL.concat(need, close).slice(0, 4), list:rel.filter(x => !ownHits.includes(x) || !ownL.length), actsFirst:true}; } // anchor 17 (a06): the screens right under "Closest screens:"
    }
    if (/\b(broke|broken|leak|alarm|lock|power|internet|wifi|wi-fi|flood|emergency)\b/.test(s)) return brokenReply(q);
    if (/^a customer (is asking|wants)/.test(s)) return customerReply();
    if (/^ask a mentor/.test(s)) return {t:'Who would you like? Each one has a different angle.', acts:Object.keys(MENT()).map(id => [MENT()[id].name.split(' ')[0]+' ('+MENT()[id].role.replace(/^The /,'')+')', {say:'Ask '+MENT()[id].name.split(' ')[0]}])};
    const who = Object.keys(MENT()).find(id => s === 'ask '+MENT()[id].name.split(' ')[0].toLowerCase()); if (who) return mentorIntro(who);
    const hits = search(q);
    if (hits.length){ const r = {t: hits.length === 1 ? 'Here\'s what I have:' : 'Here\'s what I found:', list:hits};
      const les = hits.find(x => x.lesson), m = les && mentorFor(les.lesson); if (m) r.more = [m]; return r; }
    if (!A.demo && A.sb && A.viewOn('ask') && (!A.ai || A.ai.ready())) return askAI(q);
    return {t:'I don\'t know that one yet. '+(A.demo ? 'Once you\'re signed in, I can look it up in the store\'s own records.' : 'A manager will, and if it\'s something people ask a lot, it belongs in "How this store runs".'),
      acts:A.knowAsk && A.viewOn('knowhow') ? [['Ask the owner to write it down', () => { A.knowAsk(q); toast('Sent. The owner sees it under Asked of you on Today, and the answer lands in How we do it here.'); }], ['How this store runs','#/handbook']]
        : (toOwner.length ? toOwner : S().tier === 'owner' ? screenHits(q) : [['I need the owner','#/needowner']]).concat([['How this store runs','#/handbook']])};
  }
  // fixw40 (r01, r06): the owner is never told to use "I need the owner". They get the screens that fit instead.
  const ownerLinks = q => { const hs = screenHits(q || ''); return hs.length ? hs : [['How this store runs','#/handbook']]; };
  const needLinks = q => S().tier === 'owner' ? ownerLinks(q) : [['I need the owner','#/needowner']];
  // Wave 5 (council r123 B12): screens whose name or how-to line shares words with the question, best first.
  function screenHits(q){
    const qw = words(q); if (!qw.length) return [];
    const help = (window.SSRamp && SSRamp.helpLines && SSRamp.helpLines()) || {};
    return Object.keys(A.VIEWS).filter(k => k !== 'home' && A.listed(k)).map(k => { const VI = A.VIEWS[k], x = help[k], tw = words(VI.t), bw = words(typeof x === 'string' ? x : x && x.t);
      return {k, s:qw.filter(w => tw.includes(w)).length * 2 + qw.filter(w => !tw.includes(w) && bw.includes(w)).length}; })
      .filter(r => r.s >= 2).sort((a, b) => b.s - a.s).slice(0, 3).map(r => [A.VIEWS[r.k].ic+' '+A.VIEWS[r.k].t, '#/'+r.k]);
  }
  // fixp18 (p41 #7): "when is payday" and "who do I ask if I'm not sure" got "Full answers isn't switched on". The app knows both.
  const PAYQ = /\bpay ?days?\b|\bwhen (do|will|am|are) (i|we) (get(ting)? )?paid\b|\bget paid\b|\b(my |next |first )?pay ?checks?\b/;
  const WHOQ = /\bwho (do|should|can|would) i (ask|talk to|go to|call|text|tell)\b|\bwho(?:'s| is) (in charge|my (boss|manager|supervisor))\b|\bwho to ask\b/;
  function staffBasics(s){ const mine = A.VIEWS.myhours ? [['My hours and pay','#/myhours']] : [];
    if (PAYQ.test(s) && !/\b(run|payroll|deposit|taxes?|941|gusto|employees?|staff|team)\b/.test(s)){ const P = A.payPeriods, t0 = A.isoDay(new Date());
      if (!P || !P.isSet || !P.isSet()) return {t:'The pay schedule isn\'t in the app yet, so I can\'t say when payday is. Ask '+(A.askWho ? A.askWho() : 'the owner')+'.', acts:mine};
      const day = d => new Date(d+'T12:00:00').toLocaleDateString('en-US', {weekday:'short', month:'short', day:'numeric'});
      const cur = P.periodOf(t0), back = new Date(cur.start+'T12:00:00'); back.setDate(back.getDate() - 1);
      const prev = P.periodOf(A.isoDay(back)), x = P.payday(prev) >= t0 ? prev : cur, pd = P.payday(x);
      return {t:(pd === t0 ? 'Payday is today' : 'Next payday: '+day(pd))+', for work from '+day(x.start)+' to '+day(x.end)+'.\nYour hours so far are on My hours and pay. Taxes come out first, so the check is less than hours x rate.', acts:mine}; }
    if (WHOQ.test(s) && S().tier !== 'owner'){ const now = A.dutyWho ? A.dutyWho() : '';
      return {t:'Ask '+(A.askWho ? A.askWho() : 'the owner')+'.'+(now ? ' Here now: '+now+'.' : '')+'\nNot sure and it can wait? Send it on I need the owner: the answer comes back there. "Let me find out" is always fine to say to a customer.',
        acts:A.viewOn('needowner') ? [['I need the owner','#/needowner']] : []}; }
    return null; }
  A.askBasics = q => { const s = String(q || '').toLowerCase(); return (A.teenAsk && A.teenAsk(s, A.myBand ? A.myBand() : '')) || staffBasics(s); }; // ask.js
  function nextReply(){ const R = window.SSRamp, x = R && R.nextUp(); if (!x) return {t:'Nothing waiting. Nice.'};
    return {t:(x.kicker ? x.kicker+': ' : '')+x.t+(x.why ? '\n'+x.why : ''), acts:x.href && x.href !== '#/home' ? [['Go', x.href]] : []}; }
  function screenReply(id){ const R = window.SSRamp, line = R && R.helpLines ? R.helpLines()[id] : null, VI = A.VIEWS[id] || {};
    const t = typeof line === 'string' ? line : line && line.t; if (!t) return {t:'This is '+(VI.t || 'the app')+'. Tap the ? next to the title for more.'};
    const why = A.whyLine && A.whyLine(id);
    return {t:(VI.t ? VI.t+': ' : '')+t+(why ? '\nWhy it matters: '+why : ''), acts:line && line.href ? [[line.label || 'Learn more', line.href]] : []}; }
  function brokenReply(q){
    const hb = A.handbook && A.handbook.HB(), rest = q.replace(/\b(something'?s?|is|broken?|broke)\b/gi,' ').trim(), hits = rest ? search(rest) : [];
    const calls = hb ? hb.contacts.filter(c => c.name) : [];
    const lines = ['If anyone could get hurt, or there\'s fire, gas or water near power: call 911 first.'];
    if (calls.length) lines.push('Who to call: '+calls.map(c => c.role+' '+c.name).join(' · '));
    return {t:lines.join('\n'), list:hits, acts:needLinks(rest)};
  }
  function customerReply(){
    const acts = [['They want '+A.words().a+' we don\'t have','#/jot'], ['They\'re picking up an order','#/pickup'], ['They asked for something we don\'t carry','#/custvoice']];
    return {t:'Happy to help. What are they asking for?', acts:acts.filter(([, href]) => A.viewOn(href.slice(2)))};
  }
  async function askAI(q){
    const msgs = log.filter(m => m.who !== 'june' || m.ai).slice(-8).map(m => ({role:m.who === 'me' ? 'user' : 'assistant', content:m.t}));
    msgs.push({role:'user', content:q});
    try {
      const now = new Date();
      const {data, error} = await A.sb.functions.invoke('ask', {body:{messages:msgs, site:S().site, today:now.toDateString()+' '+now.toTimeString().slice(0,5)}});
      if (error){ const r = await A.fnErr('ask', error, {}), own = S().tier === 'owner';
        return {t:'I couldn\'t look that up just now ('+r.msg+').'+(own ? ' These screens may have it:' : ''), acts:own ? ownerLinks(q).concat(A.ai && A.ai.settingHref ? [['AI help setting', A.ai.settingHref]] : []) : needLinks(q)}; }
      return {t:data.answer, ai:true};
    } catch(e){ return {t:'I couldn\'t reach the store\'s records. Try again in a minute.'}; }
  }

  // ---------- prompts (tap to reply) ----------
  function curView(){ const m = (location.hash || '').match(/^#\/([a-z]+)/); return m ? m[1] : 'home'; }
  function prompts(where){
    const p = [];
    if (where === 'home'){ p.push('What\'s next?'); if (A.awayNow && A.awayNow()) p.push('Need a decision');
      if (A.simple()) p.push('A customer is asking…', 'Something\'s broken', 'When do we close?');
      // fixw32 (a03): ordering stock is a shop's question; a salon, café or service gets the hours instead
      else p.push('A customer is asking…', 'Something\'s broken', A.words && !['bookstore', 'retail'].includes(A.words().kind) ? 'When do we close?' : 'How do I place an order?');
      if (Object.keys(MENT()).length && A.RANK[S().tier] >= A.RANK.manager) p.push('Ask a mentor');
    } else p.push('What is this screen for?', 'What\'s next?', 'Something\'s broken');
    return p;
  }

  // ---------- drawing ----------
  // fixw40 (r06): an answer's link always goes there: the sheet closes, and a link to the screen you are on redraws it.
  function goLink(e){ const href = e.currentTarget.getAttribute('href') || ''; if (!/^#\//.test(href)) return;
    e.preventDefault(); if (sheet && !sheet.hidden) closeSheet(); if (location.hash === href) A.route(); else location.hash = href; }
  // a link that sets something up first (fixp16: Add prefilled from the question), then goes there like goLink
  function goTo(href){ if (sheet && !sheet.hidden) closeSheet(); if (location.hash === href) A.route(); else location.hash = href; }
  // fixp9 (p21, screen reader): numbered steps in an answer are a real list ("list, 5 items"), not one long paragraph
  function stepText(t){ const ls = String(t == null ? '' : t).split('\n'); if (ls.filter(l => /^\d+\. /.test(l)).length < 2) return t;
    const out = []; let ol = null;
    ls.forEach((l, i) => { if (/^\d+\. /.test(l)){ if (!ol) out.push(ol = h('ol',{class:'bubsteps'})); ol.append(h('li',null,l)); } else { ol = null; out.push(l+(i < ls.length - 1 && !/^\d+\. /.test(ls[i + 1] || '') ? '\n' : '')); } });
    return out; }
  // fixp16 (p34 #4): a manager's button to the owner is "Note to the owner" (the clerk's is I need the owner), in the
  // buttons and in rule text that says "Tap I need the owner"
  const mgrNote = () => S().tier === 'manager';
  const mgrLab = l => (mgrNote() && l === 'I need the owner' ? 'Note to the owner' : l);
  const mgrText = t => (mgrNote() && typeof t === 'string' ? t.replace(/\b(Tap|tap|Open|open|Use|use) I need the owner\b/g, '$1 Note to the owner') : t);
  function bubble(m, old){
    if (m.who === 'me') return h('div',{class:'bub me'}, m.t);
    if (old && (m.acts || m.list)) m = Object.assign({}, m, {acts:null, list:(m.list || []).map(x => Object.assign({}, x, {href:null}))}); // fixp18 (p37 #5): only the newest answer keeps its links
    const b = h('div',{class:'bub bot'+(m.as ? ' mentor' : '')}, stepText(mgrText(m.t)));
    const row = h('div',{class:'junerow'}, m.as ? faceOf(m.as) : null, h('div',{class:'junebody'}, m.as ? h('span',{class:'junewho'}, nameOf(m.as)) : null, b));
    const body = row.lastChild;
    const hits = () => (m.list || []).forEach(x => body.append(h('div',{class:'junehit'}, h('b',null,x.t), x.body ? h('span',{class:'small'}, x.body) : null, x.href ? h('a',{class:'btn ghost sm',href:x.href,onclick:goLink}, x.label || 'Go') : null)));
    if (!m.actsFirst) hits();
    if (m.acts && m.acts.length) body.append(h('div',{class:'row'}, m.acts.map(([label, act, cls], i) => [mgrLab(label), act, cls, i]).map(([label, act, cls, i]) => typeof act === 'function' && act.href
      // a link that also sets something up first (Wave 6 no-receipt: the return questions with "No receipt" picked)
      ? h('a',{class:'btn sm'+(i ? ' ghost' : '')+(cls ? ' '+cls : ''),href:act.href,onclick:e => { e.preventDefault(); act(); }}, label)
      : typeof act === 'function'
      ? h('button',{class:'btn sm'+(i ? ' quiet' : ''),type:'button',onclick:act}, label)
      : act && act.say ? h('button',{class:'btn ghost sm',type:'button',onclick:() => m.say && m.say(act.say)}, label)
      : h('a',{class:'btn sm'+(i ? ' ghost' : '')+(cls ? ' '+cls : ''),href:act,onclick:goLink}, label))));
    if (m.actsFirst) hits();
    return row;
  }
  // A conversation panel (used inline on Home and in the sheet). opener: the first messages June says here.
  function panel(where, opener, o){
    o = o || {};
    const box = h('div',{class:'junelog',role:'log','aria-live':'off','aria-label':'Questions and answers'});
    // Round 18 (zv103, VoiceOver): the whole log was redrawn, so answers were never read out. One status line reads the newest.
    const said = h('div',{class:'sr',role:'status','aria-live':'polite'});
    const chips = h('div',{class:'chat-chips', hidden:!!o.chipsLater});
    const reveal = () => { chips.hidden = false; };
    const input = h('input',{type:'text',maxlength:'500',placeholder:'Ask a question…','aria-label':'Ask a question',enterkeyhint:'send',autocomplete:'off'});
    const send = h('button',{class:'btn sm',type:'submit'},'Send');
    const draw = () => { const lastBot = log.map(m => m.who).lastIndexOf('june');
      box.replaceChildren(...opener().map(m => bubble(m)), ...log.map((m, i) => bubble(Object.assign(m, {say}), i < lastBot && log.length > 1))); chips.replaceChildren(...prompts(where).filter(t => !(o.noNext && t === 'What\'s next?')).map(t => h('button',{type:'button',onclick:() => say(t)}, t))); };
    async function say(t){
      t = String(t || '').trim(); freshFor(); if (!t || busy) return; busy = true; input.value = '';
      const mine = log; // an answer that comes in after someone else tapped in stays with the person who asked
      reveal(); mine.push({who:'me', t}); const think = {who:'june', t:'…'}; mine.push(think); draw(); box.lastChild && box.lastChild.scrollIntoView({block:'nearest'});
      try { const r = await answer(t); Object.assign(think, {t:r.t, acts:r.acts, list:r.list, ai:r.ai, as:r.as, actsFirst:r.actsFirst}); (r.more || []).forEach(x => mine.push(x)); }
      catch(e){ console.error(e); think.t = 'Something went wrong on my side. Try again?'; }
      if (mine !== log) return;
      // fixp18 (p39 #4): the question stays in view above its answer (the answer alone was shown, cut off)
      busy = false; draw(); const qs = box.querySelectorAll('.bub.me'), qEl = qs[qs.length - 1], last = box.lastChild;
      if (qEl && box.scrollHeight > box.clientHeight) box.scrollTop = Math.max(0, qEl.offsetTop - box.offsetTop - 8); else if (last) last.scrollIntoView({block:'nearest'});
      said.textContent = ''; setTimeout(() => { said.textContent = [think.t].concat((think.list || []).map(x => x.t || x), (think.acts || []).length ? ['Links: '+think.acts.map(a => a[0]).join(', ')] : []).filter(x => typeof x === 'string').map(x => x.trim()).reduce((t, x) => !t ? x : t+(/[.!?:]$/.test(t) ? ' ' : '. ')+x, '') /* w33 (a08): no ".." */.replace(/:\. /g, ': ').replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').replace(/\s+/g, ' ').trim(); }, 60);
    }
    draw();
    input.addEventListener('focus', reveal);
    const form = h('form',{class:'chat-input junein','data-noscan':'',onsubmit:e => { e.preventDefault(); say(input.value); }}, input, send);
    return {el:h('div',{class:'junepanel'}, o.inputFirst ? [form, chips, box, said] : [box, chips, form, said]), say};
  }

  // Home: the one next step in plain words, then a one-line "Ask a question" box. No character, no chat bubbles to start.
  function home(){
    const R = window.SSRamp; let x = null; try { x = R && R.nextUp(); } catch(e){}
    const wrap = h('div',{class:'todayhelp'});
    if (x){
      const clear = x.kind === 'clear', acts = [];
      if (x.href && x.href !== '#/home') acts.push(h('a',{class:'btn nextgo',href:x.href,'aria-label':clear || x.go ? null : 'Go: '+String(x.t).replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, '')}, clear ? 'How this store runs' : x.go || ['Go', h('span',{class:'sr'}, ': '+x.t)])); // fixp9 (p21): read "Go: Open the store", not "Go : Open"
      if (x.kind === 'plan') acts.push(h('button',{class:'btn ghost nextdid',type:'button',onclick:() => { R.tick(x.plan, x.task.id, true); toast('Ticked off. On to the next one.'); A.route(); }}, x.task.href === '#/home' ? 'Done for today' : 'I did this'));
      if (x.kind === 'rhythm') acts.push(h('button',{class:'btn ghost nextdid',type:'button',onclick:() => { A.handbook.HB().rhythmDone[x.rhythm.id] = A.isoDay(new Date()); A.save(); A.route(); }}, 'Done'));
      const why = clear ? x.why : [x.why, x.min ? 'About '+x.min+' minutes.' : '', x.more ? 'Then '+x.more+' more after this.' : ''].filter(Boolean).join(' ');
      const pr = x.progress;
      wrap.append(h('section',{class:'card nextup'+(clear ? ' calm' : ''),'aria-label':'Next up'},
        h('span',{class:'nextkick'}, clear ? 'All caught up' : (x.kicker || 'Next up')),
        h('h2',{class:'nexttitle'}, clear ? 'Nothing waiting right now' : x.t),
        why ? h('p',{class:'nextwhy'+(x.teach ? ' teach' : '')}, why) : '',
        pr ? h('div',{class:'nextbar'}, h('span',{class:'bar','aria-hidden':'true'}, h('i',{style:'width:'+Math.round(100*pr.done/pr.all)+'%'})), h('a',{href:'#/ramp',class:'small'}, pr.done+' of '+pr.all+' done')) : '',
        acts.length ? h('div',{class:'row'}, acts, x.alt ? h('a',{class:x.altBtn ? 'btn ghost nextalt' : 'nextalt small',href:x.alt[1]}, x.alt[0]) : '') : ''));
    }
    // Questions go through the small "?" in the corner, on Today too: one main thing on the opening screen (Dec 9).
    return wrap.childNodes.length ? wrap : null;
  }

  // Every other screen: a small round "?" in the corner opens the same conversation in a sheet.
  let sheet = null, fab = null;
  // Today: one slim line to ask anything (Christian, Dec 11: the chat on the first screen should be minimal).
  // No title, no bubbles, no chips: typing and sending opens the full conversation in the sheet with the answer.
  function askLine(){
    setTimeout(placeFab, 0);
    const input = h('input',{type:'text',maxlength:'500',placeholder:'Ask the app, like "what\'s next?"','aria-label':'Ask the app',enterkeyhint:'send',autocomplete:'off'});
    return h('form',{class:'askline',role:'search','aria-label':'Ask the app','data-noscan':'',onsubmit:e => { e.preventDefault(); const q = input.value.trim(); input.value = ''; input.blur(); openSheet(q || null); }},
      h('span',{class:'askline-ic','aria-hidden':'true'},'?'), input, h('button',{class:'askline-go',type:'submit','aria-label':'Ask',onmousedown:e => document.activeElement === input && e.preventDefault()},'→'));
  }
  function openSheet(q){
    freshFor();
    if (!sheet){
      sheet = h('div',{class:'chat junesheet',role:'dialog','aria-label':'Ask the app',hidden:true});
      document.body.append(sheet);
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheet && !sheet.hidden) closeSheet(); });
    }
    const where = curView(), VI = A.VIEWS[where] || {};
    const pn = panel(where === 'home' ? 'home' : 'screen', () => [{who:'june', t:(VI.t && where !== 'home' ? 'You\'re on '+VI.t+'. ' : '')+'What do you need?'}]);
    sheet.replaceChildren(h('div',{class:'chat-head'}, h('div',null, h('b',{tabindex:'-1',class:'sheettitle',role:'heading','aria-level':'2'},'Ask the app'), h('span',{class:'small muted'}, S().tier === 'owner' ? 'The app answers from your store\'s own screens.' : 'The app answers. To reach the owner, use I need the owner.')),
      h('button',{class:'btn quiet sm',type:'button',onclick:closeSheet,'aria-label':'Close'},'Close')), pn.el);
    // fixp18 (p39 #4): with big text on a tablet the 400px sheet squeezed the answer: it opens full width
    sheet.classList.toggle('bigsheet', parseFloat(getComputedStyle(document.documentElement).fontSize) >= 20 && innerWidth > 560);
    sheet.hidden = false; if (fab) fab.hidden = true;
    const inp = sheet.querySelector('input');
    // fixp2 (p06): the focus lands on the sheet's heading ("Ask the app"), read as a heading
    // Anchor 2 (a11): after Enter on Today's ask line the focus fell to the page, so a screen reader heard nothing.
    // It moves into the sheet, and the sheet's status line reads the answer out.
    if (typeof q === 'string' && q){ sheet.querySelector('.sheettitle').focus({preventScroll:true}); pn.say(q); } else if (inp && matchMedia('(pointer:fine)').matches) inp.focus();
  }
  function closeSheet(){ if (sheet) sheet.hidden = true; placeFab(); if (fab && !fab.hidden) fab.focus(); }
  function placeFab(){
    if (!fab){ fab = h('button',{class:'btn fab junefab',type:'button','aria-label':'Ask a question',title:'Ask a question',onclick:openSheet}, h('span',{'aria-hidden':'true'},'?')); }
    // In the top bar, so it never sits on the page (council r123 #9); the store tablet has no top bar, so the corner there.
    const dock = (!document.body.classList.contains('kiosk') && document.getElementById('topDock')) || document.body;
    if (fab.parentNode !== dock) dock.append(fab);
    const app = document.getElementById('app');
    fab.hidden = !app || app.hidden || !!(sheet && !sheet.hidden) || !!document.querySelector('main form.askline'); // Today has its own ask line
  }
  // Tuck the corner buttons away while the page moves, so they never sit on top of what someone is reading;
  // they come back when scrolling stops (and at the very bottom of the page, where nothing is left under them).
  let lastY = scrollY, still = null;
  addEventListener('scroll', () => {
    const y = scrollY, down = y > lastY + 2; lastY = y;
    if (down) document.body.classList.add('fabsaway');
    clearTimeout(still); still = setTimeout(() => document.body.classList.remove('fabsaway'), 900);
  }, {passive:true});
  window.addEventListener('hashchange', () => { if (sheet && !sheet.hidden) sheet.hidden = true; setTimeout(placeFab, 0); });
  window.SSApp.afterAll(() => setTimeout(placeFab, 300));
  setTimeout(placeFab, 600);
  // a lock (or a tap-in) while it is open closes it, also when the page behind it stays the same
  setInterval(() => { if (sheet && !sheet.hidden && whoKey() !== logFor){ sheet.replaceChildren(); sheet.hidden = true; placeFab(); } }, 1000);

  window.SSJune = {home, askLine, openSheet:q => openSheet(q), answer, search, prompts};
})();
