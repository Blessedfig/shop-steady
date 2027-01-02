// The five areas: how shift leads, managers and the owner find things. (Front desk keeps its own big-button home.)
// Laws of UX behind it: few choices at the top (Hick's law), related screens chunked together, detail only after a tap
// (progressive disclosure), and one headline number per area so you can tell at a glance if you need to go in.
//
//   Today   what needs you now, and the shift's everyday jobs
//   Money   how the week went, books and taxes, loans and owner pay, cash
//   People  schedule and time clock, pay, training and HR files, what the team says
//   Stock   shelves and counts, ordering and receiving, vendors, the online store
//   Grow    customers and community, plans, decisions, opportunities and "what if"
//   Settings (owner) store setup, modules, logins
//
// Where a screen goes: AREA_OF below, or the screen says it itself in SSApp.register (views:{x:{..., area:'stock', group:'Ordering'}}).
// A screen nobody placed yet shows under its module's area, else under Grow > More, so it never disappears.
// A Home card (ownerHooks / homeHooks) shows on the area of the module that added it; MOD_AREA overrides that.
// Headline numbers: SSAreas.headline(area, () => ({n:'12', label:'to reorder', sub:'…'})) replaces the default one.
// Things that need you: SSAreas.needs.push(() => [{t:'3 shipments to check in', href:'#/receiving', area:'stock'}]).
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, money, isoDay, addDays, VIEWS, R} = A;
  const S = () => A.state();

  const AREAS = [
    {id:'home',   t:'Today',  ic:'☀️', what:'What needs you now'},
    {id:'money',  t:'Money',  ic:'💰', what:'How the week went, books, taxes, loans and owner pay'},
    {id:'people', t:'People', ic:'👥', what:'Schedule, time clock, pay, training and HR files'},
    {id:'stock',  t:'Stock',  ic:'📚', what:'Shelves, counts, ordering, receiving and vendors'},
    {id:'grow',   t:'Grow',   ic:'🌱', what:'Customers, getting the word out, plans and your space'},
    {id:'learn',  t:'Learn',  ic:'🎓', what:'Lessons on running a business, owners\' stories and why the app works this way'},
    {id:'settings', t:'Settings', ic:'⚙️', what:'Store setup, modules and logins', owner:true}
  ];
  // Group order inside each area. Screens listed here that are not built yet (open pull requests) are simply skipped.
  const GROUPS = {
    home:   {'Start here':['okay','glance','changes','duties','ramp','handbook','rules','handover'], 'Run the shift':['away','doors','handoff','checklists','kiosk','till','myday','pickup','checkin','out'], 'Coming up':['calendar'], 'Write it down':['notes','ask'], 'This device':['alerts']},
    money:  {'How it\'s going':['sales','week','compare','heading','moneymap','cashflow','bills','yearend','household'], 'Books and taxes':['books','yearpack','taxlog','expenses','mileage','equipment','records','importrec'],
             'Loans and owner pay':['bizplan','loanready','loans','ownerpay'], 'Cash':['safe']},
    people: {'Schedule and time clock':['schedule','timesheets','team'], 'Pay':['payperiod','payroll','payrollpaid','payrollsetup'],
             'Hiring':['hire'], 'Training and files':['training','skills','independence','hr'], 'Fair and clear':['calls'], 'Quests and bonuses':['quests'], 'Hear from the team':['teamvoice','voicesum','meetings']},
    stock:  {'Shelves':['inventory','stack','usedin','oneoff','intake','count','shelf','shopify','productfix','onlinestore'], 'Ordering':['trace','neworder','restock','titles','orders','catalogs','pricing','receiving','allin','fast','talk','wantbook','listorder','tobuy','testbuys','orderlog','keepstock','trends','series','bookmix','buybudget','reinvest','firststock','mailwatch'],
             'Vendors':['vendors','vendorsetup'], 'Theft and cameras':['security']},
    grow:   {'Customers and community':['whois','customers','phone','custvoice','events','impact'], 'Get the word out':['socialhub','website','social','post'], 'Plans':['decide','ripple','opps'], 'Your space':['space','building'], 'More':[]},
    learn:  {'Lessons':['basics','checkup','stories'], 'Why it works':['why','backing']},
    settings: {'This store':['easysetup','bringin','golive','start','setup','storeway','facts','bizinfo','papers','govpath','modules','logins','access','ownerexit','connectai','safety','backups','scanner'], 'About this app':['credits']}
  };
  // Screens that live in another area but get a second tile here. Wave 5 (zv292, zv294): owners look in Settings for Store rules.
  // Dec 27 (a05): Drawer counts (no tile of its own) sits next to the Safe log under Money > Cash.
  // w33 (a01): Store mode (setting up the counter tablet) was only on Today, the wizard's last screen or Ask the app
  // p30: a store manager has no Settings tab, so Keys and access (keep it current when someone leaves) is under People too
  const ALSO = {settings:{'This store':['rules','kiosk']}, money:{'Cash':['drawerlog']}, people:{'Training and files':['access']}}, ALSO_HIDDEN = ['drawerlog'];
  // Screens reached by link only, so the right area lights up and the back link goes there.
  const HIDDEN_AREA = {lesson:'learn', story:'learn', shipment:'stock', decision:'grow', hrfile:'people', hirecand:'people', purchases:'money', course:'people', courseedit:'people', cashtrain:'home', opp:'grow', regular:'grow'};
  // Home cards whose module lives elsewhere but belong on Today ("this week's money in one line", who's working, the drawer).
  const MOD_AREA = {weekly:'home', shifts:'home', till:'home', frontdesk:'home'};
  // Screens their module reaches by link only, worth a tile of their own in an area.
  const PROMOTE = ['loans','equipment'];

  const AREA_OF = {}; const GROUP_OF = {};
  for (const a in GROUPS) for (const g in GROUPS[a]) GROUPS[a][g].forEach(v => { AREA_OF[v] = a; GROUP_OF[v] = g; });
  const areaOf = v => (VIEWS[v] && VIEWS[v].area) || AREA_OF[v] || HIDDEN_AREA[v] || modArea(VIEWS[v] && VIEWS[v].mod) || 'grow';
  const groupOf = v => (VIEWS[v] && VIEWS[v].group) || GROUP_OF[v] || 'More';
  // A module's area is where its first placed screen sits.
  function modArea(m){ if (!m) return null; for (const k in VIEWS) if (VIEWS[k].mod === m && (VIEWS[k].area || AREA_OF[k])) return VIEWS[k].area || AREA_OF[k]; return null; }
  const isOwner = () => S().tier === 'owner';
  const shopReg = () => !A.usesShopify || A.usesShopify();
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager;

  // Screens in an area this person can open, grouped in order.
  function screens(area){
    const out = {}; Object.keys(GROUPS[area] || {}).forEach(g => out[g] = []);
    const order = k => { const g = GROUPS[area] && GROUPS[area][groupOf(k)]; const i = g ? g.indexOf(k) : -1; return i < 0 ? 99 : i; };
    Object.keys(VIEWS).filter(k => k !== 'home' && !AREAS.some(a => a.id === k) && (A.listed(k) || (PROMOTE.includes(k) && A.viewOn(k))) && areaOf(k) === area)
      .filter(k => k !== 'modules' || isOwner())
      .filter(k => k !== 'posguide' || !A.tileGate || !A.tileGate.posguide || A.tileGate.posguide()) // wave 4: not for a Square store
      .sort((a,b) => order(a) - order(b)).forEach(k => (out[groupOf(k)] = out[groupOf(k)] || []).push(k));
    for (const g in ALSO[area] || {}) ALSO[area][g].forEach(k => { if (VIEWS[k] && (A.listed(k) || (ALSO_HIDDEN.includes(k) && A.viewOn(k))) && !(out[g] = out[g] || []).includes(k)) out[g].push(k); });
    for (const g in out) if (!out[g].length) delete out[g];
    return out;
  }
  const count = area => Object.values(screens(area)).reduce((n, l) => n + l.length, 0);
  const visibleAreas = () => AREAS.filter(a => a.id === 'home' || (a.owner ? isOwner() : count(a.id) > 0));

  // ---------- headline numbers (one per area) ----------
  const HEAD = {};
  const site = () => S().site;
  const inv = () => (S().inv && S().inv[site()]) || [];
  const thisMonth = () => isoDay(new Date()).slice(0,7);
  function needsList(){
    const out = [];
    SSAreas.needs.forEach(f => { try { (f() || []).forEach(x => out.push(x)); } catch(e){ console.error(e); } });
    // Wave 4 (zv286, council r122 #19): marked first (a leaver's keys and logins) goes to the top, above tax and the rest.
    // fixw42 (b03): marked last (calm, nothing to do yet) goes to the bottom
    // fixp1 (p04): a tax due today or past due went grey under "11 clock times to check". Due now leads (oldest first).
    const now = isoDay(new Date()), due = x => !!x.dueOn && x.dueOn <= now;
    const dueL = out.filter(due).sort((a, b) => a.dueOn.localeCompare(b.dueOn)), rest = out.filter(x => !due(x));
    return dueL.concat(rest.filter(x => x.first), rest.filter(x => !x.first && !x.last), rest.filter(x => !x.first && x.last)).filter(x => { const k = x.href && (x.href.match(/^#\/([a-z]+)/) || [])[1]; return !x.href || A.listed(k) || (x.hiddenOk && A.viewOn(k)) || AREAS.some(a => a.id === k); }); // hiddenOk: a screen with no tile (e.g. Drawer counts); an area page (#/money)
  }
  // Today opens warm (Christian, Dec 6: "good news line, then next step"): a greeting and what went right lately,
  // never a count of problems. weekly.js swaps in yesterday's Shopify sales once they sync. The waiting list sits lower.
  const greeting = () => { if (A.site && A.site().named === false) return 'Welcome'; const hr = new Date().getHours(), n = A.firstName ? A.firstName() : ''; return (hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening')+(n ? ', '+n : ''); };
  function wins(){
    const since = A.addDays(isoDay(new Date()), -7), out = [];
    const cust = ((S().people || {}).customers || {})[site()] || [];
    const picked = cust.reduce((n, c) => n + (c.orders || []).filter(o => o.status === 'Picked up' && String(o.pickedAt || '').slice(0,10) >= since).length, 0);
    if (picked) out.push(picked+' special order'+(picked > 1 ? 's' : '')+' picked up this week');
    const shipped = (S().receiving || []).filter(x => x.site === site() && x.status === 'done' && String(x.doneAt || '').slice(0,10) >= since).length;
    if (shipped) out.push(shipped+' deliver'+(shipped > 1 ? 'ies' : 'y')+' checked in');
    return out;
  }
  HEAD.home = () => { const w = wins();
    return {n:'', label:greeting()+'.', sub: w.length ? w.join(', ')+'. Nice work.' : isOwner() && A.quickStartLeft && A.quickStartLeft() ? 'One step to get your store going. Everything else can wait.' : isOwner() ? A.books && A.books.notOpenYet && A.books.notOpenYet() ? 'Here\'s what needs you today.' : 'Here\'s what needs you today. Yesterday\'s sales show here once '+(shopReg() ? 'Shopify sales come in or you type them.' : 'you type or ring them up.') : 'Here\'s the one next step. Everything else can wait a minute.'}; };
  // Money: weekly.js replaces this with "left over so far this month" once Shopify sales come in.
  // fixp12 (p28 #1): owner draws are not spending (cash you took out), for the owner too
  HEAD.money = () => { const list = (S().exp || []).filter(x => x.site === site() && String(x.date).startsWith(thisMonth()) && x.cat !== 'Owner draw or personal'), ex = list.reduce((t,x) => t + (+x.amt || 0), 0);
    return {n:'$'+Math.round(ex).toLocaleString(), label:'spent this month', sub:list.length ? 'From the expenses logged for '+A.site().name+' (this store).' : 'Nothing logged this month yet.',
      act:list.length ? null : {t:'Log an expense', href:'#/expenses'}}; };
  // The People numbers (on the clock, hours this week, last week's, open clock-ins from earlier days this week), for
  // the People card and Ask the app (anchor 20, a09).
  A.peopleNums = () => { const x = S().shifts || {}, pu = (x.punches && x.punches[site()]) || [], SH = window.SSShifts, stale = p => !!(SH && SH.staleOpen && SH.staleOpen(p));
    const on = pu.filter(p => !p.out && !stale(p)).length; // Dec 27: a missed clock-out is not on the clock
    let hrs = 0, last = 0, wk = ''; const sum = w => { const by = SH ? SH.weekHours(site(), w) : {}; return Object.values(by).reduce((t,v) => t + (+v || 0), 0) / 60; }; // weekHours gives minutes
    try { const d = new Date(); wk = addDays(isoDay(d), -d.getDay()); hrs = sum(wk); if (!hrs) last = sum(addDays(wk, -7)); } catch(e){}
    const open = pu.filter(p => !p.out && stale(p) && (SH.dayOf ? SH.dayOf(p.in) : String(p.in).slice(0, 10)) >= wk).length;
    return {on, hrs:Math.round(hrs*10)/10, last:Math.round(last*10)/10, wk, open}; };
  // Anchor 20 (a08): "This week so far: 0 h" while Sam's clock-in from Sunday was still open. It counts 0 until fixed, and says so.
  A.openSay = n => n ? ' + '+n+' open clock-in'+(n === 1 ? '' : 's')+' (not counted until fixed)' : '';
  HEAD.people = () => { const x = S().shifts || {}, N = A.peopleNums(), on = N.on, hrs = N.hrs, last = N.last, wk = N.wk, os = A.openSay(N.open);
    // Anchor 9 (a05, a09): on Sunday "0 hours this week" hid last week's real hours
    const hsub = !hrs && last ? (isoDay(new Date()) === wk ? 'Week started today. ' : 'No hours this week yet. ')+'Last week: '+last+' hours. This week so far: 0 h'+os+'.' : hrs+' hours worked this week so far'+os+'.';
    const people = ((x.team && x.team[site()]) || []).filter(p => p.tier !== 'owner' && !p.left).length;
    // ozzie: "0 people on the team yet" right after "You're on the team"
    const own = ((x.team && x.team[site()]) || []).filter(p => p.tier === 'owner' && !p.left).length;
    if (!people) return {n:String(own), label:!own ? 'people on the team yet' : isOwner() && own === 1 ? 'person on the team: you' : own === 1 ? 'person on the team: the owner' : 'owners on the team, nobody else yet', sub:'Add each person with a PIN for the store tablet, and their schedule and pay follow.', act:{t:'Add your team', href:'#/team'}};
    const offs = A.askedOpen ? A.askedOpen().filter(a => a.off).length : 0; // anchor 11 (a09): time off asks, one tap away
    // w24 (a06): "0 on the clock" while Timesheets showed Sam still clocked in since yesterday: say so, with the fix one tap away
    const SH = window.SSShifts, old = !on && isMgr() && SH && SH.staleOpen ? ((x.punches && x.punches[site()]) || []).filter(p => !p.out && SH.staleOpen(p)) : [];
    // Dec 27 (a09): "2 people on the clock" names who, one tap from their times
    const who = on && isMgr() && SH && SH.onClock ? [...new Set(SH.onClock().map(p => p.n.replace(' (sample)','')))] : [];
    const link = !old.length && who.length ? {t:'Who: '+who.join(', ')+' ›', href:'#/timesheets', hiddenOk:true} : old.length ? {t:(old.length > 1 ? old.length+' open clock-ins from earlier days need fixing' : String(SH.whoOf(site(), old[0])).replace(' (sample)','')+'\'s open clock-in from '+new Date(old[0].in).toLocaleDateString('en-US', {weekday:'short'})+' needs fixing')+' ›', href:'#/timesheets/fix.'+old[0].id} : null;
    // w24 (a09): a manager's Note to the owner, one tap from People
    const note = isMgr() && !isOwner() ? {t:'Note to the owner', href:'#/needowner', hiddenOk:true} : null;
    return {n:String(on), label: on === 1 ? 'person on the clock' : 'people on the clock', link, sub: hsub, act:offs ? {t:'Time off asks ('+offs+')', href:'#/asked', hiddenOk:true} : note, act2:offs ? note : null}; };
  HEAD.stock = () => { const low = inv().filter(i => (i.min || 0) > 0 && (i.have || 0) < i.min).length, val = inv().reduce((t,i) => t + (i.have||0) * (i.cost||0), 0);
    // fixp2 (b04): after a delivery "0 items in the app yet" read as if the check-in was lost. Counts live in Shopify.
    const day = isoDay(new Date()), on = (t, d) => !!t && (d ? isoDay(new Date(t)) : String(t).slice(0,10)) === day;
    const inToday = (S().receiving || []).filter(x => x.site === site() && (on(x.doneAt, 1) || on(x.desk && x.desk.at, 1) || on(x.arrivedAt))).reduce((a, x) => a + (x.lines || []).reduce((b, l) => b + (l.got || 0), 0), 0);
    if (!inv().length && inToday && shopReg()) return {n:String(inToday), label:(A.words && A.words().isBook ? (inToday === 1 ? 'book' : 'books') : (inToday === 1 ? 'item' : 'items'))+' checked in today', sub:'Counts live in Shopify, not in the app.', act:{t:'See deliveries', href:A.RANK[S().tier] >= A.RANK.lead ? '#/receiving' : '#/checkin'}};
    if (!inv().length) return shopReg() ? {n:'0', label:'items in the app yet', sub:'Bring your products and stock in from Shopify, or count the shelves.', act:{t:'Connect Shopify', href:'#/shopify'}}
      : {n:'0', label:'items in the app yet', sub:'Add the products you sell, or count the shelves.', act:A.viewOn('count') ? {t:'Count a shelf', href:'#/count'} : {t:'Open Inventory', href:'#/inventory'}};
    return {n:String(low), label: low === 1 ? 'item to reorder' : 'items to reorder', sub:'Stock on hand is worth '+money(val)+' at cost.'+(A.noCostSay && A.noCostSay(inv()) ? ' '+A.noCostSay(inv()) : '')}; };
  HEAD.grow = () => { const ds = (S().decisions || []).filter(x => x.site === site()), open = ds.filter(x => x.status !== 'decided' && x.status !== 'done').length;
    const asked = ((S().voice && S().voice.cust) || []).filter(x => x.site === site() && x.kind === 'asked' && x.at >= addDays(isoDay(new Date()), -30)).length;
    return {n:String(open), label: open === 1 ? 'decision in the works' : 'decisions in the works', sub: asked+' customer request'+(asked === 1 ? '' : 's')+' for things we don\'t carry in the last 30 days.',
      act:ds.length ? null : {t:'Plan your first decision', href:'#/decide'}}; };
  HEAD.learn = () => { const B = window.SSBasicsData, ids = B ? Object.keys(B.lessons || {}) : [];
    const done = ids.filter(id => { const p = A.basicsProgress && A.basicsProgress(id); return p && p.total && p.done >= p.total; }).length;
    return {n:done+' of '+ids.length, label:'lessons done', teach:'Each one is 30 seconds on top, and as deep as you want below.'}; }; // fixp3: Expert tucks it
  // w18 (a03): the sales tax rate is one line here too, with a link to the box next to the state (Business details)
  HEAD.settings = () => { const r = A.storeTax ? A.storeTax() : null;
    const none = A.noSalesTax && A.noSalesTax();
    return {n:A.site().name, label:'', sub:A.btype().name + (none ? '. No sales tax in ' + A.taxState().label + '.' : '. Sales tax rate: ' + (r == null ? 'not set yet' : r + '%') + '.'), act:none ? null : VIEWS.bizinfo ? {t:r == null ? 'Set the sales tax rate' : 'Change the sales tax rate', href:'#/bizinfo/rate'} : null}; }; // w35 (a03): the rate box alone

  // ---------- things that need you (Today) ----------
  const needs = [];
  // The hand-over is a 20-minute job: for a store that's already running it waits in this list, not as the big card.
  needs.push(() => { const hb = A.handbook && A.handbook.HB(); return isOwner() && hb && !hb.who && A.viewOn('handover') && A.storeRunning && A.storeRunning()
    ? [{t:'Write down how the store runs, so anyone can step in (20 minutes)', href:'#/handover', area:'settings'}] : []; });
  needs.push(() => { const n = inv().filter(i => (i.min || 0) > 0 && (i.have || 0) < i.min).length; return n ? [{t:n+' item'+(n>1?'s':'')+' below the reorder point', href:'#/inventory', area:'stock'}] : []; });
  needs.push(() => { const n = (S().requests || []).filter(r => r.site === site() && r.status === 'open').length; return n ? [{t:n+' "we\'re out of" note'+(n>1?'s':'')+' from the counter', href:'#/out', area:'stock'}] : []; });
  needs.push(() => { const n = (S().receiving || []).filter(x => x.site === site() && x.status !== 'done').length; return n ? [{t:n+' shipment'+(n>1?'s':'')+' not checked in yet', href:'#/receiving', area:'stock'}] : []; });
  // Anchor 9 (a05): count-outs over or short now join till.js's one "Drawer: ..." line
  needs.push(() => { const today = isoDay(new Date()), n = (S().decisions || []).filter(x => x.site === site() && x.status === 'decided' && x.reviewAt && x.reviewAt <= today && !x.outcome).length;
    return n ? [{t:n+' decision'+(n>1?'s':'')+' to look back on', href:'#/decide', area:'grow'}] : []; });
  needs.push(() => { if (!isMgr()) return []; const n = ((S().voice && S().voice.staff) || []).filter(x => x.site === site() && x.status === 'open').length;
    return n ? [{t:n+' team post'+(n>1?'s':'')+' waiting for an answer', href:'#/teamvoice', area:'people'}] : []; });

  // ---------- drawing ----------
  // A headline can come back later (a Promise, e.g. sales from Shopify): the default shows until then.
  function headData(area, draw){
    let x = null; try { x = (SSAreas.heads[area] || HEAD[area])(); } catch(e){ console.error(e); }
    // fixw37 (a06): a headline may say what to show while it adds up (p.wait), so no other number shows first
    if (x && typeof x.then === 'function'){ const p = x; x = p.wait || (SSAreas.heads[area] && HEAD[area] ? HEAD[area]() : null);
      p.then(y => { if (y) draw(y); }).catch(() => {}); }
    if (!x && SSAreas.heads[area] && HEAD[area]) try { x = HEAD[area](); } catch(e){ console.error(e); }
    return x;
  }
  const actOk = a => { const ak = a && (a.href.match(/^#\/([a-z]+)/) || [])[1]; return a && (A.listed(ak) || (a.hiddenOk && A.viewOn(ak))) ? a : null; }; // hiddenOk: a screen with no tile
  function headEl(x){
    const act = actOk(x.act), act2 = actOk(x.act2), link = actOk(x.link);
    // fixp9 (p21): the big figure and its label are the page's heading, so a screen reader can jump to them
    return h('div',{class:'headline'}, x.n || x.label ? h('span',{class:'headfact',role:'heading','aria-level':'1'}, x.n ? h('span',{class:'bignum'+(x.wait ? ' adding' : '')}, x.n) : null, x.n && x.label ? ' ' : null, x.label ? h('span',{class:'biglabel'}, x.label) : null) : null,
      x.line2 ? h('span',{class:'biglabel line2',style:'display:block'}, x.line2) : null, // w32: a second line, label size
      x.note ? x.note() : null, x.how ? x.how() : null, // fixw35: a note next to the figure, and its "How we got this ›" fold
      link ? h('span',{class:'small headlink'}, ' (', h('a',{href:link.href}, link.t), ')') : null, x.sub || x.teach ? h('p',{class:'small muted'}, x.sub || '', x.teach ? [' ', h('span',{class:'teach'}, x.teach)] : null) : null, // p2: teach = how-to words Expert tucks behind "?"
      act ? h('a',{class:'btn sm act',href:act.href}, act.t) : null, act2 ? [' ', h('a',{class:'btn ghost sm act2',href:act2.href}, act2.t)] : null);
  }
  function headline(area){
    let el = null;
    const x = headData(area, y => { const n = headEl(y); if (el && el.isConnected) el.replaceWith(n); el = n; });
    if (!x) return null;
    el = headEl(x); return el;
  }
  // p2 (p07): Expert hides the learning tiles here (still in the Menu and Ask), and each tile gets a small Pin (expert.js)
  const LEARNISH = ['learn','basics','lesson','stories','ramp','guides','vendorbasics','posguide','oldway','teach','capture','talk','runweek','storesim'];
  const forMe = list => A.expertOn && A.expertOn() ? list.filter(k => !LEARNISH.includes(k)) : list;
  const tileGrid = (list, say, noPin) => h('div',{class:'grid g3 tiles'}, forMe(list).map(k => { const a = h('a',{class:'tile',href:'#/'+k}, h('span',{class:'ic','aria-hidden':'true'},VIEWS[k].ic), h('b',null,(say && say[k]) || VIEWS[k].t));
    return A.pinTile && !noPin ? A.pinTile(k, a) : a; }));
  // Dec 27 (a07): two lookalike tiles under People > Pay, named by their job (the screens keep their names)
  const TILE_SAY = {payroll:'Pay the team (Payroll)', payperiod:'Hours for this pay period'};
  // w33 (a01): Store mode's second tile in Settings says what it sets up (the Today tile keeps its name)
  const AREA_SAY = {settings:{kiosk:'Store tablet (Store mode)'}};
  function groupTiles(sc, area){
    const wrap = h('div',{class:'areagroups'}), say = Object.assign({}, TILE_SAY, AREA_SAY[area] || {});
    for (const g in sc) if (forMe(sc[g]).length) wrap.append(h('section',{class:'areagroup','aria-label':g}, h('h2',null,g), tileGrid(sc[g], say)));
    return wrap;
  }
  // fixw36 (a04): Money was a wall of tiles. The four used most come first; the rest fold under "More (N)", open when a
  // group has a line that needs you (Money > Cash: drawer days not counted).
  const TOP = {money:['sales','expenses','week','books']};
  function tiles(area){
    const sc = screens(area), top = (TOP[area] || []).filter(k => Object.values(sc).some(l => l.includes(k)));
    // fixp11 (p26): a manager never found Series on the shelf (tile 18 of 24 under Ordering) when setting up a regular's holds
    const hold = area === 'stock' && Object.values(sc).some(l => l.includes('series')) && forMe(['series']).length ? h('p',{class:'small banklink'}, 'Regulars who collect a series? ', h('a',{href:'#/series'}, 'Series on the shelf and holds ›')) : null;
    // fixp12 (p27): a gift side (candles, cards, snacks) priced from the case cost: "New gift line" on Add a one-off item
    const gift = area === 'stock' && forMe(['oneoff']).length && isMgr() ? h('p',{class:'small banklink giftline'}, 'Candles, cards or snacks by the case? ', h('a',{href:'#/oneoff/line'}, 'New gift line ›'),
      Object.values(sc).some(l => l.includes('changeline')) && forMe(['changeline']).length ? [' · Adding a new side or dropping one? ', h('a',{href:'#/changeline'}, 'Changing what you sell ›')] : null) : null; // fixp13 (p27)
    if (hold || gift) return h('div',null, hold, gift, groupTiles(sc, area));
    if (top.length < 2) return groupTiles(sc, area);
    const rest = {}; let n = 0;
    for (const g in sc){ const l = sc[g].filter(k => !top.includes(k)); if (l.length){ rest[g] = l; n += forMe(l).length; } }
    const say = Object.assign({}, TILE_SAY, AREA_SAY[area] || {});
    // fixw38 (a02): Get loan-ready sat under More (20); a short link under the top tiles finds it
    const bank = area === 'money' && Object.values(sc).some(l => l.includes('loanready')) ? h('p',{class:'small banklink'}, 'Bank meeting coming? ', h('a',{href:'#/loanready'}, 'Get loan-ready ›')) : null;
    return h('div',null, h('section',{class:'areagroup areatop','aria-label':'Most used'}, tileGrid(top, say)), bank,
      n ? h('details',{class:'areamore', open:moreOpen[area] || null, ontoggle:e => { if (e.target === e.currentTarget) moreOpen[area] = e.target.open; }}, h('summary',null,'More ('+n+')'), groupTiles(rest, area)) : null);
  }
  const moreOpen = {}; // fixp11 (p24): "More (N)" stays open after a tile under it (Owner pay) and back, until the page reloads
  function cards(v, area){
    const box = h('div',{class:'grid g2 glance'});
    const run = f => { const a = MOD_AREA[f.mod] || modArea(f.mod) || 'home'; if (a !== area) return; try { f(box); } catch(e){ console.error(e); } };
    if (area === 'home') A.homeHooks.forEach(f => { try { f(box); } catch(e){ console.error(e); } });
    if (isOwner()) A.ownerHooks.forEach(run);
    v.append(box);
  }
  // fixp1 (website demo): visitors land here first. One card shows the app as each person, using View as (hidden in
  // the Menu on a phone).
  const SEE_AS = [['owner','Owner'], ['manager','Manager'], ['staff','New hire']];
  function seeAs(){
    const sel = document.getElementById('tierSel'); if (!A.demo || !sel) return null;
    const pick = t => { sel.value = t; sel.dispatchEvent(new Event('change')); };
    return h('div',{class:'card seeas'}, h('b',null,'See it as:'),
      h('div',{class:'row'}, SEE_AS.map(([t, n]) => h('button',{class:'btn sm'+(S().tier === t ? '' : ' ghost'),type:'button','aria-pressed':String(S().tier === t),onclick:() => pick(t)}, n))));
  }
  // fixp1: the Ask box comes with a later file; until then an empty space its size holds its place, so nothing below jumps
  const askLine = () => window.SSJune && SSJune.askLine ? SSJune.askLine() : A.allLoaded && !A.allLoaded() ? h('div',{class:'askhold','aria-hidden':'true'}) : null;
  function today(v){
    const a = AREAS[0];
    v.append(h('div',{class:'head'}, h('span',{class:'eyebrow'}, A.site().name+' · Today'), headline('home')));
    // "What do I do right now?" one answer, by moment (Christian, Dec 9):
    //   a brand-new store       -> one step: Connect Shopify (everything else stays in the tabs)
    //   starting a shift        -> a big Clock in, then the checklist
    //   the owner               -> yesterday's sales vs last week (above), then at most 3 "Needs you" lines
    //   a job waiting           -> the one next step;  nothing waiting -> "A customer wants…" with Scan
    let nx = null; try { nx = window.SSRamp && SSRamp.nextUp(); } catch(e){}
    const card = () => window.SSJune ? SSJune.home() : window.SSRamp ? SSRamp.card() : null;
    const add = el => { if (el) v.append(el); };
    const later = () => { if (!window.SSRamp) return; add(SSRamp.askMode && SSRamp.askMode()); add(SSRamp.recap()); };
    // Wave 1 (zv259, zv260; council r119 items 1, 2, 11): the last shift's note, then what the team asked of you, lead Today
    // Wave 7 (zv306 #1, zv314 #3): the owner's "From your team" line and, back after 2+ days, "Changes while you were away"
    // fixp8 (p19): the owner's inbox counts in one line (glance.js A.inboxLine); fixp9: From your team folded into it
    const tops = () => { if (isOwner()){ add(A.inboxLine && A.inboxLine()); add(A.changesLine && A.changesLine()); }
      if (A.roleNote) add(A.roleNote()); if (A.handoffCard) add(A.handoffCard()); if (A.tellCard) add(A.tellCard()); if (A.askedCard) add(A.askedCard()); if (A.recapPeople) add(A.recapPeople()); // Dec 27 (a09): a schedule change told in the app
      if (isOwner() && A.drawerTop && (drawerUp = A.drawerTop())) add(drawerUp); }; // w28 (a05): 2+ worked days with no drawer count (till.js)
    let drawerUp = null;
    add(seeAs()); // fixp1: the demo's first card (in place of Connect Shopify)
    add(A.awayPin && A.awayPin()); // fixw40 (r06): the owner is away: who's in charge leads Today for everyone (away.js)
    // fixp4 (p11): "We're not open yet": the opening path leads Today; register and Shopify steps come later
    const osFirst = isOwner() && A.books && A.books.notOpenYet && A.books.notOpenYet() && A.openShopCard ? A.openShopCard(true) : null;
    add(osFirst);
    tops();
    if (!osFirst) add(A.sellBtn && A.sellBtn()); // round 4 (lena 047): this app is the register, and it was under Money > More (register.js)
    if (isOwner() && A.siteSetupBanner) A.siteSetupBanner(v); // wave 4 (zv285): a location with no name or kind yet
    // (the one-time technical setup clicks stay under it while any are left: Shopify can't connect without them)
    // fixp5 (p11): not open yet: the opening path is the one "Start here"; app setup waits as a quiet link
    // "Nothing waiting on you" never sits over a card or a list that does need the owner
    const noQuiet = () => { const q = v.querySelector('.glnone'); if (q) q.remove(); };
    if (isOwner() && A.quickStartLeft && A.quickStartLeft()){ if (!A.demo) noQuiet(); if (!A.demo) add(osFirst ? h('p',{class:'small'}, 'Setting up the app itself (register, helper): ', h('a',{href:'#/start'},'Quick start ›')) : card()); add(askLine()); add(A.workingLine && A.workingLine()); add(A.goalCard && A.goalCard()); if (A.goliveCard) A.goliveCard(v); if (A.backupLine) A.backupLine(v); if (A.ownerStart) A.ownerStart(v); if (!osFirst) add(A.openShopCard && A.openShopCard()); add(A.pwLine && A.pwLine()); later(); return; }
    // w33 (a08): a manager saw the ask box on the first load, then not: notes and questions that arrive with the sync
    // (and the clock card) pushed it below the fold. For a manager it sits right under those, with
    // Need a decision? (refund and discount limits) next to it.
    const askUp = isMgr() && !isOwner(); if (askUp){ add(askLine()); if (A.viewOn('away')) add(h('p',{class:'small decideline'}, 'A refund or a discount? ', h('a',{href:'#/away'},'Need a decision? ›'), h('span',{class:'teach'},' says what you can OK.'))); }
    const cs = A.clockState ? A.clockState() : null, starting = !!(cs && !cs.in && cs.shiftToday);
    if (starting) add(cs.card(true));
    const big = nx && !(osFirst && nx.kind === 'start') && (isOwner() ? ['start','plan'].includes(nx.kind) : nx.kind !== 'clear') ? nx : null; // the owner's checklist is a line in Needs you
    if (big) add(card());
    const team = A.teamToday && A.teamToday(); if (team && A.teamFirst && A.teamFirst()) add(team); // fixp14 (p29): a call-out morning: above "A customer wants"
    if (!big && !isOwner() && A.quickJot) add(A.quickJot()); // the counter: nothing waiting, so the customer box leads
    if (!askUp) add(askLine()); // one slim line to ask anything (Dec 11)
    if (!starting && A.myClock){ const mc = A.myClock(); if (mc) v.append(mc); } // shift leads and managers: clock in from their own phone
    add(A.workingLine && A.workingLine()); // wave 9 (zv329 #5): managers and the owner see who works today (shifts.js)
    if (team && !team.parentNode) add(team); // fixp13 (p29): shift leads and whoever is in charge: who is in, who called out (shifts.js)
    add(A.salesBtn && A.salesBtn()); // w32 (a01, a04): no register sends sales in: "Type today's sales ›" (daysales.js)
    add(A.goalCard && A.goalCard()); // fixp12 (p27): "January: $X of $Y" once a monthly goal is set (daysales.js)
    if (isOwner() && !osFirst) add(A.openShopCard && A.openShopCard()); // feature 5: opening a new store: "Stage 3 of 8 · 11 of 40 steps" until the first sale (openshop.js)
    let list = needsList();
    if (drawerUp) list = list.filter(x => !(x.top && x.href === '#/drawerlog')); // already in the top block
    if (nx && nx.kind === 'need' && big) list = list.slice(1); // already the big card above
    // Wave 7 (zv314 #5): "Close the store: 0 of 7" led Needs you on a day nobody clocked in; then it goes last.
    const nobodyIn = () => { const d = isoDay(new Date()); return !(((S().shifts || {}).punches || {})[site()] || []).some(p => p.in && isoDay(new Date(p.in)) === d); };
    // w28 (a06): "Open the store: 0 of 7" led on a day with no shifts and nobody in (closed, but not marked closed): last too.
    // A day marked closed (A.storeShut) never gets it (ramp.js).
    const noShifts = () => { const d = isoDay(new Date()); return !(((S().shifts || {}).sched || {})[site()] || []).some(x => x.date === d && x.who); };
    if (nx && ['list','rhythm','gap'].includes(nx.kind) && !big) list.splice(nx.kind === 'list' && nobodyIn() && (/^Close/.test(nx.t) || (/^Open/.test(nx.t) && noShifts())) ? list.length : list.filter(x => x.first).length, 0, {t:nx.t, href:nx.href || '#/checklists', area:'home'});
    if (openingTime(nx)) list.sort((x, y) => (y.t === nx.t) - (x.t === nx.t));
    // On someone's first days (guided), the plan leads: the rest of the list and the setup list fold away, one tap to open.
    const focusing = !!(window.SSRamp && SSRamp.focusing && SSRamp.focusing());
    // Calm opening (Christian, Dec 9: "a lot for opening the app"): the top three, the rest one tap away.
    const SHOW = 3;
    // fixp1 (p04): due today or past due: a red date badge in place of the grey area chip
    const now = isoDay(new Date()), chip = x => x.dueOn && x.dueOn <= now ? h('span',{class:'chip duebadge'}, x.dueOn === now ? 'Due today' : 'Past due') : h('span',{class:'chip grey'}, (AREAS.find(y => y.id === x.area) || a).t);
    const li = x => h('li',{class:x.dueOn && x.dueOn <= now ? 'needdue' : null}, h('a',{href:x.href}, h('span',null,x.t), chip(x)));
    // Wave 7 (zv314 #7): "5 more" says "Show fewer" while open, and stays open when you come back.
    const moreList = () => { const sm = h('summary',null), d = h('details',{class:'needmore'}, sm, h('ul',{class:'needlist'}, list.slice(SHOW).map(li)));
      const say = () => { sm.textContent = d.open ? 'Show fewer' : (list.length - SHOW)+' more'; };
      try { d.open = sessionStorage.getItem(NEEDS_OPEN) === '1'; } catch(e){}
      say(); d.addEventListener('toggle', () => { say(); try { sessionStorage.setItem(NEEDS_OPEN, d.open ? '1' : '0'); } catch(e){} }); return d; };
    const shortList = () => [h('ul',{class:'needlist'}, list.slice(0, SHOW).map(li)), list.length > SHOW ? moreList() : null];
    const ul = () => h('ul',{class:'needlist'}, list.map(li));
    if (list.length) noQuiet();
    if (list.length) v.append(focusing ? h('details',{class:'card needs'}, h('summary',null, h('b',null, list.length+' more thing'+(list.length > 1 ? 's' : '')+' waiting'), h('span',{class:'small muted'},' when you have a minute')), ul())
      : h('div',{class:'card needs'}, h('h2',null, isOwner() ? 'Needs you' : 'When you have a minute'), shortList()));
    add(A.pwLine && A.pwLine()); // the password ask, as a line, never a pop-up over Today
    // w35 (a01): a new store's first 14 days (until its setup list is done): the next 3 setup steps, then every other
    // tool folded under "More tools (N)". Stores set up before this (no quick.doneAt) keep their Today as it was.
    const fresh = isOwner() && !focusing && newStore(), home0 = v;
    if (fresh){ setupCard(v, 3); v = h('div',{class:'grid'}); }
    if (isOwner() && A.tabletCard) add(A.tabletCard()); // wave 8: until the store tablet is set up
    if ((big || isOwner()) && A.quickJot) add(A.quickJot());
    later(); // the one-time "how much help?" choice and the end-of-day recap come after the main thing
    if (A.glanceLine) A.glanceLine(v); // managers and the owner: everything the app watches, one tap (glance.js)
    if (isOwner() && !focusing && A.goliveCard) A.goliveCard(v); // one-time setup clicks still left (golive.js)
    if (isOwner() && A.backupLine) A.backupLine(v); // until nightly backups run, with "Download a copy now" (safety.js)
    // The "Get set up" list only for a store that isn't running yet; once it is, it lives under Settings (Dec 9).
    if (!fresh && isOwner() && !focusing && !(A.ownerStart && A.ownerStart(v)) && !(A.storeRunning && A.storeRunning())) setupCard(v);
    // Someone on their first-days plan sees only the tools the plan has reached (ramp.js); the rest is one tap away.
    if (window.SSRamp && SSRamp.focus(v)) return;
    // About six everyday buttons, the area doors with their one number each, and everything else folded under
    // "More on Today" (Christian's plan, Dec 6: each role's home is ~6 daily buttons plus More). Nothing is removed:
    // every screen is still one tap away here and in its area.
    const sc = screens('home'), all = [].concat(...Object.values(sc));
    const daily = DAILY.filter(k => all.includes(k)).slice(0, 6), rest = {};
    // Anchor 9 (a09): a manager had to dig under More for I need the owner. It is one more everyday button for them.
    if (isMgr() && !isOwner() && all.includes('needowner')) daily.push('needowner');
    // Anchor 10 (a08): Need a decision? (refunds and limits) sat under More. An everyday button for anyone but the owner.
    if (!isOwner() && all.includes('away') && !daily.includes('away')) daily.push('away');
    for (const g in sc){ const l = sc[g].filter(k => !daily.includes(k)); if (l.length) rest[g] = l; }
    add(A.pinRow && A.pinRow()); // p2 (p07): Expert's pinned tiles ("Your shortcuts", expert.js)
    if (daily.length) v.append(h('section',{class:'areagroup','aria-label':'Every day'}, h('h2',null,'Every day'), tileGrid(daily, {needowner:'Message the owner'}, true))); // already on Today: no Pin
    v.append(h('nav',{class:'areadoors','aria-label':'Areas'}, visibleAreas().filter(x => x.id !== 'home' && !x.owner && !(x.id === 'learn' && A.expertOn && A.expertOn())).map(x => door(x))));
    const more = h('details',{class:'card todaymore'}), box = h('div',{class:'grid g2 glance'});
    const n = Object.values(rest).reduce((t, l) => t + forMe(l).length, 0);
    more.append(h('summary',null, h('b',null,'More on Today'), h('span',{class:'small muted'},' '+n+' more tools, the drawer and who\'s working'+(isOwner() ? ', and the team\'s messages (Inbox)' : '')+(A.askedOpen && A.askedOpen().length ? '. Questions for you: Asked of you, at the top' : ''))),
      groupTiles(rest), box);
    A.homeHooks.forEach(f => { try { f(box); } catch(e){ console.error(e); } });
    if (isOwner()) A.ownerHooks.forEach(f => { const a = MOD_AREA[f.mod] || modArea(f.mod) || 'home'; if (a !== 'home') return; try { f(box); } catch(e){ console.error(e); } });
    try { if (sessionStorage.getItem(MORE_OPEN) === '1') more.open = true; } catch(e){}
    more.addEventListener('toggle', () => { try { sessionStorage.setItem(MORE_OPEN, more.open ? '1' : '0'); } catch(e){} });
    v.append(more);
    if (fresh) foldNew(home0, v, n + daily.length);
  }
  // w35 (a01): Quick start finished in the last 14 days (quick.doneAt, start.js) and the setup list not all done
  function newStore(){
    const q = ((S().setup || {})[site()] || {}).quick, at = q && q.done && q.doneAt;
    if (!at || isoDay(new Date()) > A.addDays(at, 13)) return false;
    return setupSteps().some(x => !x.done) && !hidden();
  }
  function foldNew(home, inner, n){
    const d = h('details',{class:'card todaynew'}, h('summary',null, h('b',null, 'More tools (' + n + ')'), h('span',{class:'small muted'}, ' Everything else, for when you need it.')), inner);
    try { d.open = sessionStorage.getItem(NEW_OPEN) === '1'; } catch(e){}
    d.addEventListener('toggle', () => { try { sessionStorage.setItem(NEW_OPEN, d.open ? '1' : '0'); } catch(e){} });
    home.append(d);
  }
  // The everyday buttons on Today for shift leads, managers and the owner, in order; the first six that this person can open show.
  const DAILY = ['checklists','till','pickup','checkin','handoff','calendar','notes','out'];
  const MORE_OPEN = 'shop-steady-today-more', NEEDS_OPEN = 'shop-steady-today-needs', NEW_OPEN = 'shop-steady-today-new';
  // ---------- getting started (owner, Today) ----------
  // A short list for a new store, ticked off by itself as things get done. Hidden for good once done or dismissed.
  const HIDE = 'shop-steady-setup-hidden';
  const hidden = () => { try { return localStorage.getItem(HIDE) === S().site; } catch(e){ return false; } };
  let remote = null; // {shopify, logins} from the database, checked once per page load
  function setupSteps(){
    const x = S().shifts || {}, team = ((x.team && x.team[site()]) || []).filter(p => p.tier !== 'owner' && !p.left);
    const st = S().setup && S().setup[site()];
    const hb = A.handbook ? A.handbook.HB() : {};
    // fixw42 (b03): not open yet: Shopify waits until the rest is set up (before the first sale)
    const notOpen = !!(A.books && A.books.notOpenYet && A.books.notOpenYet());
    const shopStep = {t:notOpen ? 'Connect Shopify before your first sale' : 'Connect Shopify for sales and stock', href:'#/shopify', done:!!(remote && remote.shopify)};
    return [
      {t:'Quick start: store, you, a helper, your register', href:'#/start', done:!!(st && st.quick && st.quick.done)},
      {t:'Hand the store over, or plan a new one', href:'#/handover', done:!!hb.who},
      {t:'Name your store and pick its type', href:'#/setup', done:!!(st && (st.name || st.type))},
      shopReg() && !notOpen ? shopStep : null,
      {t:'Add your team, each with a PIN', href:'#/team', done:team.length > 0},
      {t:'Give your team their sign-ins', href:'#/logins', done:!!(remote && remote.logins)},
      {t:'Make the opening and closing checklist yours', href:'#/checklists', done:!!(x.lists && x.lists[site()])},
      {t:'Set up the store tablet: open the app there and tap Store mode', href:'#/kiosk', done:!!((x.punches && x.punches[site()]) || []).length || !!(A.tabletDone && A.tabletDone())},
      {t:'Download your first backup', href:'#/setup', done:!!(S().lastExport || (A.lastDownload && A.lastDownload()))},
      shopReg() && notOpen ? shopStep : null,
      // w37 (a02): open before this year with nothing typed for last year: straight to its month boxes
      A.books && A.books.lastYearAsk && A.books.lastYearAsk() ? {t:'Type '+(new Date().getFullYear() - 1)+' by month (for taxes and the bank)', href:'#/books/months', done:false} : null
    ].filter(Boolean);
  }
  function setupCard(v, only){
    if (hidden()) return;
    const card = h('div',{class:'card'});
    const draw = () => {
      const steps = setupSteps(), left = steps.filter(s => !s.done).length;
      if (!left){ card.remove(); return; }
      // w35 (a01): a new store sees only its next few steps (only), not the whole list
      const shown = only ? steps.filter(s => !s.done).slice(0, only) : steps;
      card.replaceChildren(h('h2',null, only ? 'Your next steps' : 'Get set up'), h('p',{class:'small muted'}, (steps.length - left)+' of '+steps.length+' done. Each one ticks itself off.'),
        h('ul',{class:'setuplist'}, shown.map(s => h('li',null, s.done || !s.href || !A.listed(s.href.slice(2).split('/')[0])
          ? h('span',{class:'done'+(s.done ? '' : ' todo')}, h('span',{class:'tick','aria-hidden':'true'}, s.done ? '✓' : ''), s.t, s.done ? h('span',{class:'sr'},' (done)') : null)
          : h('a',{href:s.href}, h('span',{class:'tick','aria-hidden':'true'}), s.t)))),
        h('button',{class:'linkbtn',type:'button',onclick:()=>{ try { localStorage.setItem(HIDE, S().site); } catch(e){} card.remove(); }},'Hide this list'));
    };
    draw(); v.append(card);
    if (!remote && A.sb && !A.demo){ remote = {};
      Promise.all([A.sb.rpc('shopify_status').then(r => !!(r.data && r.data.connected), () => false), A.sb.rpc('list_members').then(r => ((r.data || []).length > 1), () => false)])
        .then(([shopify, logins]) => { remote = {shopify, logins}; if (card.isConnected) draw(); }); }
  }

  function door(x){
    // anchor 18 (a06): a headline can give its tile a shorter figure (Money: left after income tax, before tax small)
    const line = hd => hd && hd.door ? h('span',null, h('strong',null,hd.door.n), ' '+hd.door.label, hd.door.small ? [' ', h('small',{class:'muted doorsmall'},'('+hd.door.small+')')] : null)
      : hd ? h('span',null, h('strong',null,hd.n), ' '+hd.label) : h('span',null,x.what);
    let sp = null;
    const hd = headData(x.id, y => { const n = line(y); if (sp && sp.isConnected) sp.replaceWith(n); sp = n; });
    sp = line(hd);
    return h('a',{class:'tile door',href:'#/'+x.id}, A.icon(x.id, x.ic), h('b',null,x.t), sp);
  }
  function areaView(id){
    return v => {
      if (A.simple()) return A.go('home');
      const a = AREAS.find(x => x.id === id);
      v.append(h('div',{class:'head'}, h('span',{class:'eyebrow'}, a.t), headline(id) || h('h1',null,a.t)));
      if (id === 'money' && A.siteSetupBanner) A.siteSetupBanner(v); // wave 4 (zv285): before any money is read as a rental's
      if (id === 'people' && A.workingLine){ const w = A.workingLine(); if (w) v.append(w); } // w33 (a06): who is scheduled today, same line as Today
      if (id === 'people' && A.noClockWeek){ const w = A.noClockWeek(); if (w) v.append(w); } // fixw36 (a09): on this week's schedule, can't clock in
      if (id === 'people' && isOwner() && A.viewOn('away') && !(A.awayNow && A.awayNow())) v.append(h('p',{class:'small goinglink'}, 'Going away? ', h('a',{href:'#/away/going'},'Pick who\'s in charge ›'))); // fixw40 (r06)
      if (id === 'people' && A.awayPin){ const p = A.awayPin(); if (p) v.append(p); } // fixw40 (r06): away now: the card, with Change or end it
      if (A.areaTop && A.areaTop[id]) try { A.areaTop[id](v); } catch(e){ console.error(e); } // Money: "This month" (daysales.js)
      v.append(id === 'stock' && stockEmpty() ? stockTiles() : tiles(id));
      // fixw32 (a03): Stock had no "I bought stock": one tile opens Expenses with Inventory purchases picked
      if (id === 'stock' && isMgr() && A.viewOn('expenses')){ const g = v.querySelector('.areagroups .tiles');
        if (g) g.append(h('a',{class:'tile buystock',href:'#/expenses',onclick:() => { try { sessionStorage.setItem('ss-exp-prefill', JSON.stringify({cat:'Inventory purchases', from:'stock'})); } catch(e){} }},
          h('span',{class:'ic','aria-hidden':'true'},'🧾'), h('b',null,'Log stock you bought'))); }
      // w28 (a05): Money > Cash says when worked days have no drawer count (till.js)
      if (id === 'money' && A.drawerTop){ const c = v.querySelector('section.areagroup[aria-label="Cash"]'), l = A.drawerTop(true); if (c && l){ c.append(l); const d = c.closest('details.areamore'); if (d) d.open = true; } }
      cards(v, id);
    };
  }
  AREAS.filter(a => a.id !== 'home').forEach(a => { VIEWS[a.id] = {t:a.t, ic:a.ic, hidden:true}; R[a.id] = areaView(a.id); });

  function nav(el, view){
    const cur = view === 'home' || AREAS.some(a => a.id === view) ? view : (fromArea(view) || {}).id || areaOf(view);
    visibleAreas().forEach(a => el.append(h('a',{href:'#/'+a.id,class:a.owner?'settings':null,'aria-current':a.id===cur?'page':null}, A.icon(a.id, a.ic), a.t)));
  }
  // w25 (a05, a09): Drawer counts opened from Money said "← Today". Opened from another tab, it goes back to that tab.
  // w27 (a09, a05): the bottom bar lit Today there too. It lights the same tab as the back link (the nav draws first).
  let cameFrom = null;
  const fromArea = view => { const ev = window.event, here = location.hash;
    if (ev && ev.type === 'hashchange' && ev.oldURL){ const old = '#' + (ev.oldURL.split('#')[1] || ''), ov = (old.match(/^#\/([a-z]+)/) || [])[1] || 'home';
      // fixp5 (p11): a page that sends you straight on (#/decide/open -> #/decision/<id>, A.crumbHop) keeps its crumb
      const prev = cameFrom, hop = prev && (prev.to === old || prev.to === here) && Date.now() - (A.crumbHop || 0) < 1500;
      cameFrom = hop ? Object.assign({}, prev, {to:here}) : {to:here, hash:old, area:AREAS.find(x => x.id === ov && x.id !== areaOf(view)),
        // fixp4 (p11): a step opened from the opening path goes back to it (fixp5: its own cards too, #/openshop/afford)
        path:ov === 'openshop' && (view !== 'openshop' || here !== '#/openshop') && A.VIEWS.openshop ? A.VIEWS.openshop.t : null}; }
    return cameFrom && cameFrom.to === here ? cameFrom.area : null; };
  function crumb(v, view){
    if (view === 'home' || AREAS.some(a => a.id === view)) return;
    const from = fromArea(view);
    if (cameFrom && cameFrom.to === location.hash && cameFrom.path) return v.append(h('a',{class:'crumb',href:'#/openshop'}, '← '+cameFrom.path));
    const a = from || AREAS.find(x => x.id === areaOf(view)); if (!a) return;
    v.append(h('a',{class:'crumb',href:from ? cameFrom.hash : '#/'+a.id}, '← '+a.t));
  }

  // Around opening time (2 hours before to 90 minutes after, on a day with open hours saved) "Open the store" is the
  // first line of Needs you, even with no shifts typed and nobody clocked in yet: that is when it is needed.
  const openingTime = nx => { if (!nx || nx.kind !== 'list' || !/^Open/.test(nx.t)) return false;
    const hrs = A.handbook && A.handbook.todayHours(), d = new Date(), m = d.getHours() * 60 + d.getMinutes(); return !!hrs && m >= hrs.open - 120 && m < hrs.open + 90; };
  // A manager arriving for work: Clock in, then who is working, come right after the greeting (they were below the fold on
  // a phone). "Asked of you" with nothing in it is one quiet line lower down, not a card that counts zero.
  function arriving(v){
    if (!isMgr()) return;
    // a store still being set up has no team to hear from: "From your team: nothing new" sat above the card that needs the owner
    const news = v.querySelector(':scope > .teamline'); if (news && isOwner() && A.quickStartLeft && A.quickStartLeft() && !news.querySelector('a')) news.remove();
    const head = v.querySelector(':scope > .head'), clock = v.querySelector(':scope > .myclock'), working = v.querySelector(':scope > .workingline');
    const cs = A.clockState ? A.clockState() : null, up = !isOwner() && !!head && !!clock && !!cs && !cs.in;
    if (up){ head.after(clock); if (working) clock.after(working); }
    const none = v.querySelector(':scope > .askedempty'); if (!none || none.querySelector('.ownfixline')) return;
    const line = h('p',{class:'small muted askedempty'}, 'Questions from your team come to ', h('a',{href:'#/asked'},'Asked of you ›'));
    none.remove(); const at = up ? null : working || v.querySelector(':scope > .askline'); if (at) at.after(line);
    else { const next = v.querySelector(':scope > .needs, :scope > .areagroup, :scope > .areadoors, :scope > details'); if (next) next.before(line); else v.append(line); }
  }
  // Stock with nothing in it yet (owner, no Shopify, no items, no deliveries): the few tools that get stock in, then the rest folded.
  const STOCK_START = ['firststock', 'vendors', 'orders', 'receiving', 'inventory', 'count'];
  const stockEmpty = () => { if (A.demo || !isOwner() || inv().length || (S().receiving || []).some(x => x.site === site())) return false;
    try { return localStorage.getItem('stube-shopify-connected') !== S().site; } catch(e){ return false; } };
  function stockTiles(){
    const have = Object.values(screens('stock')).flat(), top = STOCK_START.filter(k => have.includes(k)); if (top.length < 3) return tiles('stock');
    return h('div',null, h('section',{class:'areagroup areatop','aria-label':'Start here'}, h('h2',null,'Start here'), tileGrid(top)),
      h('details',{class:'areamore'}, h('summary',null,'All stock tools ('+have.length+')'), tiles('stock')));
  }

  const SSAreas = window.SSAreas = {greeting, AREAS, GROUPS, AREA_OF, areaOf, today:v => { today(v); arriving(v); }, nav, crumb, needs, needsList, heads:{}, headline:(area, f) => { SSAreas.heads[area] = f; }};
})();
