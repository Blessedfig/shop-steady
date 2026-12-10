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
    home:   {'Start here':['glance','duties','ramp','handbook','rules','handover'], 'Run the shift':['away','handoff','checklists','kiosk','till','pickup','checkin','out'], 'Coming up':['calendar'], 'Write it down':['notes','ask'], 'This device':['alerts']},
    money:  {'How it\'s going':['week','compare','heading','cashflow','bills','yearend'], 'Books and taxes':['books','taxsum','taxlog','expenses','mileage','equipment','records','importrec'],
             'Loans and owner pay':['loans','ownerpay'], 'Cash':['safe']},
    people: {'Schedule and time clock':['schedule','timesheets','team'], 'Pay':['payroll','payrollpaid','payrollsetup'],
             'Hiring':['hire'], 'Training and files':['training','skills','independence','hr'], 'Fair and clear':['calls'], 'Quests and bonuses':['quests'], 'Hear from the team':['teamvoice','voicesum']},
    stock:  {'Shelves':['inventory','stack','usedin','intake','count','shelf','shopify','productfix','onlinestore'], 'Ordering':['order','receiving','damage','titles','orders','catalogs','pricing','allin','talk','wantbook','listorder','tobuy','testbuys','orderlog','keepstock','trends','bookmix','reinvest','mailwatch'],
             'Vendors':['vendors','vendorsetup'], 'Theft and cameras':['security']},
    grow:   {'Customers and community':['whois','customers','phone','custvoice','events','impact'], 'Get the word out':['social','post'], 'Plans':['decide','ripple','opps'], 'Your space':['space'], 'More':[]},
    learn:  {'Lessons':['basics','checkup','stories'], 'Why it works':['why','backing']},
    settings: {'This store':['golive','start','setup','storeway','facts','bizinfo','papers','govpath','modules','logins','access','ownerexit','connectai','safety','scanner'], 'About this app':['credits']}
  };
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
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager;

  // ---------- one Order door (Christian picked it Dec 10, after the section check run) ----------
  // Stock had 14 ordering tiles a new person couldn't tell apart (Orders, Order log, Running order list, Orders all in?...).
  // Now the Stock door shows one "Order something" tile that asks what you're ordering and opens the right screen.
  // The screens themselves are unchanged and stay one tap away from it; their back link returns here.
  const ORDER_WAYS = [
    {ic:'📚', t:'One book, for a customer', d:'They want a book you don\'t have. Price it and give them a date before they leave.', go:['wantbook','talk']},
    {ic:'🎁', t:'A customer\'s whole list', d:'A Christmas list, a class list. Shelf first, then the right vendor for each book.', go:['listorder']},
    {ic:'🔁', t:'Restock what sold', d:'Everything waiting to be ordered, by vendor. Refills what sold below your keep-in-stock numbers by itself.', go:['tobuy','orders','keepstock']},
    {ic:'🌱', t:'Something new to try', d:'What\'s selling out there that you don\'t carry yet, and where the next stock money should go.', go:['trends','testbuys','reinvest','bookmix']},
    {ic:'📦', t:'Where\'s my order?', d:'What each vendor said they ordered, shipped or cancelled, matched to what came in.', go:['allin','orderlog','mailwatch','buyhistory']},
    {ic:'🔎', t:'Look up a title', d:'Who has it, their stock, and what to charge.', go:['titles']}
  ];
  const ORDER_RULES = ['pricing','catalogs'];
  const BEHIND = [].concat(...ORDER_WAYS.map(w => w.go), ORDER_RULES);
  const orderOn = () => BEHIND.some(k => A.listed(k));
  function orderDoor(v){
    v.append(A.head('Stock · ordering', 'What are you ordering?', 'Pick the closest one. The right screen opens.'));
    const name = k => (VIEWS[k] && VIEWS[k].t) || k;
    const list = h('div',{class:'grid orderways'});
    ORDER_WAYS.forEach(w => {
      const on = w.go.filter(k => A.listed(k)); if (!on.length) return;
      const [main, ...also] = on;
      list.append(h('div',{class:'card orderway'},
        h('a',{class:'orderway-main',href:'#/'+main}, h('span',{class:'ic','aria-hidden':'true'}, w.ic), h('span',null, h('b',null,w.t), h('span',{class:'small muted'}, w.d))),
        also.length ? h('p',{class:'small orderway-also'}, 'Also: ', ...also.flatMap((k, i) => [i ? ' · ' : '', h('a',{href:'#/'+k}, name(k))])) : null));
    });
    v.append(list);
    const rules = ORDER_RULES.filter(k => A.listed(k));
    if (rules.length) v.append(h('p',{class:'small muted'}, 'Your ordering rules: ', ...rules.flatMap((k, i) => [i ? ' · ' : '', h('a',{href:'#/'+k}, name(k))]),
      ' · Vendors are on the ', h('a',{href:'#/stock'},'Stock'), ' screen.'));
  }
  VIEWS.order = {t:'Order something', ic:'🛒'}; R.order = orderDoor;

  // Screens in an area this person can open, grouped in order.
  function screens(area){
    const out = {}; Object.keys(GROUPS[area] || {}).forEach(g => out[g] = []);
    const order = k => { const g = GROUPS[area] && GROUPS[area][groupOf(k)]; const i = g ? g.indexOf(k) : -1; return i < 0 ? 99 : i; };
    Object.keys(VIEWS).filter(k => k !== 'home' && !AREAS.some(a => a.id === k) && (A.listed(k) || (PROMOTE.includes(k) && A.viewOn(k))) && areaOf(k) === area)
      .filter(k => k !== 'modules' || isOwner())
      .filter(k => k === 'order' ? orderOn() : !(BEHIND.includes(k) && orderOn())) // behind the Order door
      .sort((a,b) => order(a) - order(b)).forEach(k => (out[groupOf(k)] = out[groupOf(k)] || []).push(k));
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
    return out.filter(x => !x.href || A.listed((x.href.match(/^#\/([a-z]+)/) || [])[1]));
  }
  // Today opens warm (Christian, Dec 6: "good news line, then next step"): a greeting and what went right lately,
  // never a count of problems. weekly.js swaps in yesterday's Shopify sales once they sync. The waiting list sits lower.
  const greeting = () => { const hr = new Date().getHours(), n = A.firstName ? A.firstName() : ''; return (hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening')+(n ? ', '+n : ''); };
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
    return {n:'', label:greeting()+'.', sub: w.length ? w.join(', ')+'. Nice work.' : isOwner() && A.quickStartLeft && A.quickStartLeft() ? 'One step to get your store going. Everything else can wait.' : isOwner() ? 'Here\'s what needs you today. Yesterday\'s sales show here once Shopify sales come in.' : 'Here\'s the one next step. Everything else can wait a minute.'}; };
  // Money: weekly.js replaces this with "left over so far this month" once Shopify sales come in.
  HEAD.money = () => { const list = (S().exp || []).filter(x => x.site === site() && String(x.date).startsWith(thisMonth())), ex = list.reduce((t,x) => t + (+x.amt || 0), 0);
    return {n:'$'+Math.round(ex).toLocaleString(), label:'spent this month', sub:list.length ? 'From the expenses logged for this store.' : 'Nothing logged this month yet.',
      act:list.length ? null : {t:'Log an expense', href:'#/expenses'}}; };
  HEAD.people = () => { const x = S().shifts || {}, on = ((x.punches && x.punches[site()]) || []).filter(p => !p.out).length;
    let hrs = 0; try { const d = new Date(); const wk = addDays(isoDay(d), -d.getDay()); const by = window.SSShifts ? window.SSShifts.weekHours(site(), wk) : {}; hrs = Object.values(by).reduce((t,v) => t + (+v || 0), 0) / 60; } catch(e){} // weekHours gives minutes
    const people = ((x.team && x.team[site()]) || []).filter(p => p.tier !== 'owner').length;
    if (!people) return {n:'0', label:'people on the team yet', sub:'Add each person with a PIN for the store tablet, and their schedule and pay follow.', act:{t:'Add your team', href:'#/team'}};
    return {n:String(on), label: on === 1 ? 'person on the clock' : 'people on the clock', sub: Math.round(hrs*10)/10+' hours worked this week so far.'}; };
  HEAD.stock = () => { const low = inv().filter(i => (i.min || 0) > 0 && (i.have || 0) < i.min).length, val = inv().reduce((t,i) => t + (i.have||0) * (i.cost||0), 0);
    if (!inv().length) return {n:'0', label:'items in the app yet', sub:'Bring your products and stock in from Shopify, or count the shelves.', act:{t:'Connect Shopify', href:'#/shopify'}};
    return {n:String(low), label: low === 1 ? 'item to reorder' : 'items to reorder', sub:'Stock on hand is worth '+money(val)+' at cost.'}; };
  HEAD.grow = () => { const ds = (S().decisions || []).filter(x => x.site === site()), open = ds.filter(x => x.status !== 'decided' && x.status !== 'done').length;
    const asked = ((S().voice && S().voice.cust) || []).filter(x => x.site === site() && x.kind === 'asked' && x.at >= addDays(isoDay(new Date()), -30)).length;
    return {n:String(open), label: open === 1 ? 'decision in the works' : 'decisions in the works', sub: asked+' customer request'+(asked === 1 ? '' : 's')+' for things we don\'t carry in the last 30 days.',
      act:ds.length ? null : {t:'Plan your first decision', href:'#/decide'}}; };
  HEAD.learn = () => { const B = window.SSBasicsData, ids = B ? Object.keys(B.lessons || {}) : [];
    const done = ids.filter(id => { const p = A.basicsProgress && A.basicsProgress(id); return p && p.total && p.done >= p.total; }).length;
    return {n:done+' of '+ids.length, label:'lessons done', sub:'Each one is 30 seconds on top, and as deep as you want below.'}; };
  HEAD.settings = () => ({n:A.site().name, label:'', sub:A.btype().name});

  // ---------- things that need you (Today) ----------
  const needs = [];
  // The hand-over is a 20-minute job: for a store that's already running it waits in this list, not as the big card.
  needs.push(() => { const hb = A.handbook && A.handbook.HB(); return isOwner() && hb && !hb.who && A.viewOn('handover') && A.storeRunning && A.storeRunning()
    ? [{t:'Write down how the store runs, so anyone can step in (20 minutes)', href:'#/handover', area:'settings'}] : []; });
  needs.push(() => { const n = inv().filter(i => (i.min || 0) > 0 && (i.have || 0) < i.min).length; return n ? [{t:n+' item'+(n>1?'s':'')+' below the reorder point', href:'#/inventory', area:'stock'}] : []; });
  needs.push(() => { const n = (S().requests || []).filter(r => r.site === site() && r.status === 'open').length; return n ? [{t:n+' "we\'re out of" note'+(n>1?'s':'')+' from the counter', href:'#/out', area:'stock'}] : []; });
  needs.push(() => { const n = (S().receiving || []).filter(x => x.site === site() && x.status !== 'done').length; return n ? [{t:n+' shipment'+(n>1?'s':'')+' not checked in yet', href:'#/receiving', area:'stock'}] : []; });
  needs.push(() => { const st = S().till && S().till.sites && S().till.sites[site()]; if (!st || !st.sessions) return [];
    const n = st.sessions.filter(x => x.closeAt && Math.abs(x.diff) > (st.allow == null ? 5 : st.allow) && !x.note).length; return n ? [{t:n+' drawer count'+(n>1?'s':'')+' over or short', href:'#/till', area:'home'}] : []; });
  needs.push(() => { const today = isoDay(new Date()), n = (S().decisions || []).filter(x => x.site === site() && x.status === 'decided' && x.reviewAt && x.reviewAt <= today && !x.outcome).length;
    return n ? [{t:n+' decision'+(n>1?'s':'')+' to look back on', href:'#/decide', area:'grow'}] : []; });
  needs.push(() => { if (!isMgr()) return []; const n = ((S().voice && S().voice.staff) || []).filter(x => x.site === site() && x.status === 'open').length;
    return n ? [{t:n+' team post'+(n>1?'s':'')+' waiting for an answer', href:'#/teamvoice', area:'people'}] : []; });

  // ---------- drawing ----------
  // A headline can come back later (a Promise, e.g. sales from Shopify): the default shows until then.
  function headData(area, draw){
    let x = null; try { x = (SSAreas.heads[area] || HEAD[area])(); } catch(e){ console.error(e); }
    if (x && typeof x.then === 'function'){ const p = x; x = SSAreas.heads[area] && HEAD[area] ? HEAD[area]() : null;
      p.then(y => { if (y) draw(y); }).catch(() => {}); }
    if (!x && SSAreas.heads[area] && HEAD[area]) try { x = HEAD[area](); } catch(e){ console.error(e); }
    return x;
  }
  function headEl(x){
    const act = x.act && A.listed((x.act.href.match(/^#\/([a-z]+)/) || [])[1]) ? x.act : null;
    return h('div',{class:'headline'}, x.n ? h('span',{class:'bignum'}, x.n) : null, x.label ? h('span',{class:'biglabel'}, x.label) : null, x.sub ? h('p',{class:'small muted'}, x.sub) : null,
      act ? h('a',{class:'btn sm act',href:act.href}, act.t) : null);
  }
  function headline(area){
    let el = null;
    const x = headData(area, y => { const n = headEl(y); if (el && el.isConnected) el.replaceWith(n); el = n; });
    if (!x) return null;
    el = headEl(x); return el;
  }
  const tileGrid = list => h('div',{class:'grid g3 tiles'}, list.map(k => h('a',{class:'tile',href:'#/'+k}, h('span',{class:'ic','aria-hidden':'true'},VIEWS[k].ic), h('b',null,VIEWS[k].t))));
  function groupTiles(sc){
    const wrap = h('div',{class:'areagroups'});
    for (const g in sc) wrap.append(h('section',{class:'areagroup','aria-label':g}, h('h2',null,g), tileGrid(sc[g])));
    return wrap;
  }
  const tiles = area => groupTiles(screens(area));
  function cards(v, area){
    const box = h('div',{class:'grid g2 glance'});
    const run = f => { const a = MOD_AREA[f.mod] || modArea(f.mod) || 'home'; if (a !== area) return; try { f(box); } catch(e){ console.error(e); } };
    if (area === 'home') A.homeHooks.forEach(f => { try { f(box); } catch(e){ console.error(e); } });
    if (isOwner()) A.ownerHooks.forEach(run);
    v.append(box);
  }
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
    // (the one-time technical setup clicks stay under it while any are left: Shopify can't connect without them)
    if (isOwner() && A.quickStartLeft && A.quickStartLeft()){ add(card()); if (A.goliveCard) A.goliveCard(v); if (A.ownerStart) A.ownerStart(v); later(); return; }
    const cs = A.clockState ? A.clockState() : null, starting = !!(cs && !cs.in && cs.shiftToday);
    if (starting) add(cs.card(true));
    const big = nx && (isOwner() ? ['start','plan'].includes(nx.kind) : nx.kind !== 'clear') ? nx : null; // the owner's checklist is a line in Needs you
    if (big) add(card());
    if (!big && !isOwner() && A.quickJot) add(A.quickJot()); // the counter: nothing waiting, so the customer box leads
    if (A.handoffCard){ const ho = A.handoffCard(); if (ho) v.append(ho); } // the last shift's note (handoff.js)
    if (!starting && A.myClock){ const mc = A.myClock(); if (mc) v.append(mc); } // shift leads and managers: clock in from their own phone
    let list = needsList();
    if (nx && nx.kind === 'need' && big) list = list.slice(1); // already the big card above
    if (nx && ['list','rhythm','gap'].includes(nx.kind) && !big) list.unshift({t:nx.t, href:nx.href || '#/checklists', area:'home'});
    // On someone's first days (guided), the plan leads: the rest of the list and the setup list fold away, one tap to open.
    const focusing = !!(window.SSRamp && SSRamp.focusing && SSRamp.focusing());
    // Calm opening (Christian, Dec 9: "a lot for opening the app"): the top three, the rest one tap away.
    const SHOW = 3;
    const li = x => h('li',null, h('a',{href:x.href}, h('span',null,x.t), h('span',{class:'chip grey'}, (AREAS.find(y => y.id === x.area) || a).t)));
    const shortList = () => [h('ul',{class:'needlist'}, list.slice(0, SHOW).map(li)),
      list.length > SHOW ? h('details',{class:'needmore'}, h('summary',null, (list.length - SHOW)+' more'), h('ul',{class:'needlist'}, list.slice(SHOW).map(li))) : null];
    const ul = () => h('ul',{class:'needlist'}, list.map(x => h('li',null, h('a',{href:x.href}, h('span',null,x.t), h('span',{class:'chip grey'}, (AREAS.find(y => y.id === x.area) || a).t)))));
    if (list.length) v.append(focusing ? h('details',{class:'card needs'}, h('summary',null, h('b',null, list.length+' more thing'+(list.length > 1 ? 's' : '')+' waiting'), h('span',{class:'small muted'},' when you have a minute')), ul())
      : h('div',{class:'card needs'}, h('h2',null, isOwner() ? 'Needs you' : 'When you have a minute'), shortList()));
    if ((big || isOwner()) && A.quickJot) add(A.quickJot());
    later(); // the one-time "how much help?" choice and the end-of-day recap come after the main thing
    if (A.glanceLine) A.glanceLine(v); // managers and the owner: everything the app watches, one tap (glance.js)
    if (isOwner() && !focusing && A.goliveCard) A.goliveCard(v); // one-time setup clicks still left (golive.js)
    // The "Get set up" list only for a store that isn't running yet; once it is, it lives under Settings (Dec 9).
    if (isOwner() && !focusing && !(A.ownerStart && A.ownerStart(v)) && !(A.storeRunning && A.storeRunning())) setupCard(v);
    // Someone on their first-days plan sees only the tools the plan has reached (ramp.js); the rest is one tap away.
    if (window.SSRamp && SSRamp.focus(v)) return;
    // About six everyday buttons, the area doors with their one number each, and everything else folded under
    // "More on Today" (Christian's plan, Dec 6: each role's home is ~6 daily buttons plus More). Nothing is removed:
    // every screen is still one tap away here and in its area.
    const sc = screens('home'), all = [].concat(...Object.values(sc));
    const daily = DAILY.filter(k => all.includes(k)).slice(0, 6), rest = {};
    for (const g in sc){ const l = sc[g].filter(k => !daily.includes(k)); if (l.length) rest[g] = l; }
    if (daily.length) v.append(h('section',{class:'areagroup','aria-label':'Every day'}, h('h2',null,'Every day'), tileGrid(daily)));
    v.append(h('nav',{class:'areadoors','aria-label':'Areas'}, visibleAreas().filter(x => x.id !== 'home' && !x.owner).map(x => door(x))));
    const more = h('details',{class:'card todaymore'}), box = h('div',{class:'grid g2 glance'});
    const n = Object.values(rest).reduce((t, l) => t + l.length, 0);
    more.append(h('summary',null, h('b',null,'More on Today'), h('span',{class:'small muted'},' '+n+' more tools, the team inbox, the drawer and who\'s working')),
      groupTiles(rest), box);
    A.homeHooks.forEach(f => { try { f(box); } catch(e){ console.error(e); } });
    if (isOwner()) A.ownerHooks.forEach(f => { const a = MOD_AREA[f.mod] || modArea(f.mod) || 'home'; if (a !== 'home') return; try { f(box); } catch(e){ console.error(e); } });
    try { if (sessionStorage.getItem(MORE_OPEN) === '1') more.open = true; } catch(e){}
    more.addEventListener('toggle', () => { try { sessionStorage.setItem(MORE_OPEN, more.open ? '1' : '0'); } catch(e){} });
    v.append(more);
  }
  // The everyday buttons on Today for shift leads, managers and the owner, in order; the first six that this person can open show.
  const DAILY = ['checklists','till','pickup','checkin','handoff','calendar','notes','out'];
  const MORE_OPEN = 'shop-steady-today-more';
  // ---------- getting started (owner, Today) ----------
  // A short list for a new store, ticked off by itself as things get done. Hidden for good once done or dismissed.
  const HIDE = 'shop-steady-setup-hidden';
  const hidden = () => { try { return localStorage.getItem(HIDE) === S().site; } catch(e){ return false; } };
  let remote = null; // {shopify, logins} from the database, checked once per page load
  function setupSteps(){
    const x = S().shifts || {}, team = ((x.team && x.team[site()]) || []).filter(p => p.tier !== 'owner');
    const st = S().setup && S().setup[site()];
    const hb = A.handbook ? A.handbook.HB() : {};
    return [
      {t:'Quick start: store, you, a helper, your register', href:'#/start', done:!!(st && st.quick && st.quick.done)},
      {t:'Hand the store over, or plan a new one', href:'#/handover', done:!!hb.who},
      {t:'Name your store and pick its type', href:'#/setup', done:!!(st && (st.name || st.type))},
      {t:'Connect Shopify for sales and stock', href:'#/shopify', done:!!(remote && remote.shopify)},
      {t:'Add your team, each with a PIN', href:'#/team', done:team.length > 0},
      {t:'Give your team their sign-ins', href:'#/logins', done:!!(remote && remote.logins)},
      {t:'Make the opening and closing checklist yours', href:'#/checklists', done:!!(x.lists && x.lists[site()])},
      {t:'Set up the store tablet: open the app there and tap Store mode', done:!!((x.punches && x.punches[site()]) || []).length},
      {t:'Download your first backup', href:'#/setup', done:!!S().lastExport}
    ];
  }
  function setupCard(v){
    if (hidden()) return;
    const card = h('div',{class:'card'});
    const draw = () => {
      const steps = setupSteps(), left = steps.filter(s => !s.done).length;
      if (!left){ card.remove(); return; }
      card.replaceChildren(h('h2',null,'Get set up'), h('p',{class:'small muted'}, (steps.length - left)+' of '+steps.length+' done. Each one ticks itself off.'),
        h('ul',{class:'setuplist'}, steps.map(s => h('li',null, s.done || !s.href || !A.listed(s.href.slice(2))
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
    const line = hd => hd ? h('span',null, h('strong',null,hd.n), ' '+hd.label) : h('span',null,x.what);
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
      v.append(tiles(id));
      cards(v, id);
    };
  }
  AREAS.filter(a => a.id !== 'home').forEach(a => { VIEWS[a.id] = {t:a.t, ic:a.ic, hidden:true}; R[a.id] = areaView(a.id); });

  function nav(el, view){
    const cur = view === 'home' || AREAS.some(a => a.id === view) ? view : areaOf(view);
    visibleAreas().forEach(a => el.append(h('a',{href:'#/'+a.id,class:a.owner?'settings':null,'aria-current':a.id===cur?'page':null}, A.icon(a.id, a.ic), a.t)));
  }
  function crumb(v, view){
    if (view === 'home' || AREAS.some(a => a.id === view)) return;
    if (BEHIND.includes(view) && orderOn()) return v.append(h('a',{class:'crumb',href:'#/order'}, '← Order something'));
    const a = AREAS.find(x => x.id === areaOf(view)); if (!a) return;
    v.append(h('a',{class:'crumb',href:'#/'+a.id}, '← '+a.t));
  }

  const SSAreas = window.SSAreas = {greeting, AREAS, GROUPS, AREA_OF, areaOf, today, nav, crumb, needs, needsList, heads:{}, headline:(area, f) => { SSAreas.heads[area] = f; }};
})();
