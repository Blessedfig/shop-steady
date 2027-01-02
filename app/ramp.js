// First days: a day-by-day plan for whoever takes over, and "Do this next" on Today and the Front desk home.
// Plans (shared area 'ramp'): ramp[site] = [{id, who, tier, track, start, done:{task id: ISO time}}].
// Per-person help choice (round 56): ramp.modes = {<team id, email fingerprint, or name in the demo>: {m:'new'|'expert', at}}.
// Tracks: owner (5 days, someone taking over a running store), manager (4), staff (3, a new hire), and founder
// (6 stages for a first-time owner opening a new store, each step with the plain-words "why").
// A task ticks itself off when the app can see it is done (a course passed, a checklist finished, a screen visited,
// a guide finished); anything else has an "I did this" tick. Days never lock: people can go ahead or fall behind.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, isoDay, addDays, uid} = A;
  const S = () => A.state();
  const RANK = A.RANK;
  const isMgr = () => RANK[S().tier] >= RANK.manager;

  // ---------- what the app can see ----------
  // Training and the till save the full name ("Kayla Berg"); a plan may say "Kayla" (bot playtest Dec 10). Match the first name too.
  const byName = (o, who) => !!o && (!!o[who] || Object.keys(o).some(k => o[k] && A.samePerson(k, who)));
  const trained = id => c => byName(((S().training || {}).done || {})[id], c.who);
  const cashOk = c => byName((S().till || {}).trained, c.who);
  // Done when a whole opening (or closing) list was ticked on one day, not one step (round 3: counting the drawer in
  // ticked "Open the store" before the store was opened).
  const checklist = part => () => { const ch = (S().shifts || {}).checks || {}, site = S().site;
    const n = window.SSShifts && SSShifts.lists ? (SSShifts.lists()[part] || []).filter(t => !SSShifts.stepOff(t)).length : 0;
    return Object.keys(ch).some(k => k.startsWith(site+':') && Object.keys(ch[k] || {}).filter(x => x.startsWith(part)).length >= Math.max(1, n)); };
  const lastExport = () => !!(S().lastExport || (A.lastDownload && A.lastDownload()));
  const decided = () => (S().decisions || []).some(x => x.site === S().site);
  const teamAdded = () => (((S().shifts || {}).team || {})[S().site] || []).some(p => p.tier !== 'owner' && !/\(sample\)/.test(p.n));
  const ho = step => () => !!(A.handbook && A.handbook.filled(step));
  const guideDone = id => () => { try { const g = A.guideProgress && A.guideProgress(id); return !!(g && g.total && g.done >= g.total); } catch(e){ return false; } };

  // t: the job, why: one plain sentence on why it matters, href: where it is done, min: about how long,
  // auto: how the app knows it is done, visit: done once the screen is opened, guide: a step-by-step guide id (#/guide/x).
  // Store-type words (Dec 24): the why line reads in this store's words when it's drawn ("a $20 book" -> "a $20 item")
  const T = (id, t, why, href, min, o) => Object.defineProperty(Object.assign({id, t, href, min}, o || {}), 'why', {get:() => A.ownWords ? A.ownWords(why) : why, enumerable:true});
  // A "How business works" lesson (basics.js): its own one-line "why it matters now" when it has one. Dropped if not in this build.
  const lessonDone = id => () => { try { const g = A.basicsProgress && A.basicsProgress(id); return !!(g && g.total && g.done >= g.total); } catch(e){ return false; } };
  const L = (id, t, why, min) => T('L'+id, t, why, '#/lesson/'+id, min, {lesson:id, basic:true, auto:lessonDone(id)});
  const TRACKS = {
    owner: {t:'Taking over the store', unit:'Day', days:[
      {t:'Get your bearings', tasks:[
        T('handbook','Read "How this store runs"','The old manager\'s head, written down: hours, the weekly rhythm, vendors, regulars and who to call.','#/handbook',10,{auto:c => !!c.plan.done.handbook}),
        T('money1','Look at the money picture','Five numbers tell you whether the store is healthy. Most owners who fall behind lost track of these first.','#/week',10,{visit:true}),
        T('open1','Open the store with the checklist','Doing the opening once yourself shows you what the team does every morning.','#/checklists',15,{auto:checklist('open')}),
        T('team1','See who works when','Know your people by name before you change anything.','#/schedule',5,{visit:true})]},
      {t:'Stock and vendors', tasks:[
        T('reorder','See what needs reordering','The reorder list is built from what sold. Empty shelves are lost sales you never see.','#/inventory',10,{not:['nocounter'],visit:true}),
        T('vendors','Learn how each vendor takes orders','Every vendor works differently: a website, an email to a rep, Faire. This is the list.','#/vendors',10,{visit:true}),
        T('order1','Build one order','Start one order from the reorder list. It waits as a draft until you send it.','#/orders',15,{visit:true}),
        T('receive1','Check in a delivery','Counting boxes against the packing slip is how you catch short or damaged shipments in time to claim them.','#/receiving',10,{not:['nocounter'],visit:true}),
        T('scanday','Run a scan-in day with a new person','Counting the store section by section teaches a new person where everything lives, and fixes the numbers your reorder list is built from.','#/count',240,{not:['nocounter','cafe'],visit:true})]},
      {t:'Customers', tasks:[
        T('so','Take the special orders course','Ordering a book in for someone is the quickest way to win a regular.','#/course/specialorders',4,{basic:true,auto:trained('specialorders')}),
        T('asked','Read what customers asked for','The things people asked for and you didn\'t have are your next best sellers.','#/voicesum',5,{visit:true}),
        T('rewards','See the rewards program','Regulars who earn points come back more often.','#/rewards',5,{not:['nocounter'],visit:true}),
        T('close1','Close the store with the checklist','Closing is where money and keys go missing. Do it once yourself.','#/checklists',15,{auto:checklist('close')})]},
      {t:'Money', tasks:[
        T('cash','Pass the cash training','So you can check a drawer count, and spot when one is off.','#/cashtrain',5,{auto:cashOk}),
        T('exp','Log one receipt','Every receipt logged the day it happens is a write-off you won\'t lose in April.','#/expenses',3,{visit:true}),
        T('ownerpay','Set up your own pay','Owners get paid through draws and save for quarterly taxes. This shows how much is safe.','#/ownerpay',10,{visit:true}),
        T('books','See where the tax year stands','No surprises at year end.','#/books',10,{visit:true}),
        T('checkup','Run the "What am I missing?" checkup','Insurance, licenses, a cash cushion: the gaps an absent owner tends to leave.','#/checkup',10,{visit:true})]},
      {t:'Run it', tasks:[
        T('voice','Ask the team what is in their way','They know where the store hurts. Asking on day 5 earns trust fast.','#/teamvoice',5,{visit:true}),
        T('decide1','Think one decision through','Hiring, a raise, a big order: the planner shows the effects you can\'t see.','#/decide',15,{auto:decided}),
        T('backup','Download a backup','Your records belong to you. Keep a copy somewhere safe.','#/setup',2,{auto:lastExport}),
        T('runday','Run a whole day from the Today screen','Do what "Do this next" says, all day. That is the job.','#/home',0)]}
    ]},
    manager: {t:'New manager', unit:'Day', days:[
      {t:'Get your bearings', tasks:[
        T('handbook','Read "How this store runs"','Hours, the weekly rhythm, vendors, regulars and who to call, in one page.','#/handbook',10,{auto:c => !!c.plan.done.handbook}),
        T('open1','Open the store with the checklist','You will train others on this, so do it yourself first.','#/checklists',15,{auto:checklist('open')}),
        T('team1','See the schedule','Know who works when, and who is short on hours.','#/schedule',5,{visit:true}),
        T('cash','Pass the cash training','You will check everyone\'s drawer counts.','#/cashtrain',5,{auto:cashOk})]},
      {t:'Stock and vendors', tasks:[
        T('reorder','See what needs reordering','Built from what sold, so you order what actually moves.','#/inventory',10,{not:['nocounter'],visit:true}),
        T('vendors','Learn how each vendor takes orders','A website, a rep, Faire: each one is different.','#/vendors',10,{visit:true}),
        T('ordering','Take the ordering course','Minimums, terms and when to order for the holidays.','#/course/ordering',4,{basic:true,auto:trained('ordering')}),
        T('scanday','Run a scan-in day with a new person','Each new person counts a few sections: they learn the store, and Shopify\'s numbers get fixed.','#/count',240,{not:['nocounter','cafe'],visit:true}),
        T('receive1','Check in a delivery','Catch short or damaged boxes while you can still claim them.','#/receiving',10,{not:['nocounter'],visit:true})]},
      {t:'Your team', tasks:[
        T('training','See who has finished which training','Gaps here are the mistakes you will see at the counter.','#/training',5,{visit:true}),
        T('times','Look over this week\'s timesheets','Missed punches are easier to fix the same week.','#/timesheets',5,{visit:true}),
        T('voice','Read what the team has said','Answer one post. People notice.','#/teamvoice',5,{visit:true}),
        T('close1','Close the store with the checklist','Closing is where money and keys go missing.','#/checklists',15,{auto:checklist('close')})]},
      {t:'Run it', tasks:[
        T('week','Read the weekly money summary','Sales, costs and labor at a glance, every Monday.','#/week',5,{visit:true}),
        T('runday','Run a whole day from the Today screen','Do what "Do this next" says, all day. That is the job.','#/home',0)]}
    ]},
    // fixp13 (p30): an owner stepping back hands the running of the store to a manager over two weeks (ten work days).
    // The owner picks the person from Team, can add their own step to any day, or skip one (p.extra, p.skip).
    handoff: {t:'Hand over to a manager', unit:'Day', days:[
      {t:'Who decides what', tasks:[
        T('rules','Read the store rules together','The rules are the answers you won\'t have to give. Say which ones the manager now decides.','#/rules',15,{visit:true}),
        T('limits','Go over the limits and what comes to the owner','Need a decision? shows what anyone may decide alone, and what still goes to the owner.','#/away',10,{visit:true}),
        T('handbook','Read "How this store runs"','Hours, the weekly rhythm, vendors, regulars and who to call.','#/handbook',10,{auto:c => !!c.plan.done.handbook})]},
      {t:'Scheduling', tasks:[
        T('sched','Make next week\'s schedule','Who works when, posted early, is most of a manager\'s week.','#/schedule',20,{visit:true}),
        T('tell','Tell everyone their shifts','People plan their week around it.','#/schedule',5)]},
      {t:'Timesheets', tasks:[
        T('times','Look over this week\'s timesheets','Missed punches are easier to fix the same week.','#/timesheets',10,{visit:true}),
        T('fix','Fix one missed clock-out with the owner','Pay comes from these hours, so a fix is done carefully.','#/timesheets',10)]},
      {t:'Vendors', tasks:[
        T('vendors','Go through each vendor','How each one takes orders, minimums and lead times. Fill in what is missing.','#/vendors',20,{visit:true}),
        T('reps','Meet or call the main reps','Tell them who orders now.','',15)]},
      {t:'Ordering', tasks:[
        T('budget','See the stock money for this month','What the manager may order without asking, and what is left.','#/moneymap',5,{visit:true}),
        T('buy','Plan one order with the buying budget','What sold comes back first, then new stock.','#/buybudget',15,{visit:true}),
        T('order1','Place one order, owner watching','The first one together; after that, alone.','',20)]},
      {t:'Deliveries', tasks:[
        T('receive1','Check in a delivery','Catch short or damaged boxes while you can still claim them.','#/receiving',15,{not:['nocounter'],visit:true})]},
      {t:'Cash and deposits', tasks:[
        T('cash','Pass the cash training','The manager checks everyone\'s drawer counts.','#/cashtrain',5,{auto:cashOk}),
        T('deposit','Check the envelopes and log a deposit','Cash waiting for the bank is the easiest money to lose.','#/safe',15,{visit:true})]},
      {t:'The week in numbers', tasks:[
        T('week','Read the weekly money summary','Sales, costs and labor at a glance, every Monday.','#/week',10,{visit:true}),
        T('exp','Log one receipt','Every receipt logged the day it happens is a write-off you won\'t lose in April.','#/expenses',3,{visit:true})]},
      {t:'Month-end close', tasks:[
        T('close','Close the month on Money, together','Sales typed, drawer counts and bills checked: the month is ready for taxes.','#/money',20,{visit:true})]},
      {t:'Run it alone', tasks:[
        T('runday','Run a whole day with the owner only on call','Do what "Do this next" says, all day. Write down each time you had to call.','#/home',0),
        T('talk','Talk over the two weeks','What went well, what still goes to the owner, and when you check in.','',20)]}
    ]},
    staff: {get t(){ return A.noCounter() ? 'First days on the job' : 'First days at the counter'; }, unit:'Day', days:[
      {t:'Welcome', tasks:[
        T('handbook','Read "How this store runs"','Hours, how we open and close, and the regulars to greet by name.','#/handbook',10,{auto:c => !!c.plan.done.handbook}),
        T('fd','Front desk basics','The everyday counter jobs, in 5 minutes.','#/course/frontdesk',5,{basic:true,auto:trained('frontdesk')}),
        T('cash','Cash handling','Pass it and the cash drawer opens for you.','#/cashtrain',5,{auto:cashOk}),
        T('open1','Open the store with someone','Tap each step on the checklist as you go.','#/checklists',15,{auto:checklist('open')}),
        T('safety','Safety','What to do if something goes wrong in a customer\'s home.','#/course/safety',3,{only:['cleaning'],auto:trained('safety')}), // round 3: before the first house, not on day 3
        T('drinks','Make the drinks with someone beside you','Watch each one once, then make it from the store\'s own recipe card. Ask for help any time.','#/knowhow',20,{only:['cafe']})]},
      {get t(){ return A.noCounter() ? 'The job' : 'The counter'; }, tasks:[
        T('pos','The register','Ringing up cash and card sales on the register.','#/course/pos',3,{auto:trained('pos')}),
        T('svc','Customer service','How we greet, help and say no kindly.','#/course/service',4,{basic:true,auto:trained('service')}),
        T('so','Special orders and pickups','Ordering a book in for someone, and handing it over.','#/course/specialorders',4,{auto:trained('specialorders')}),
        T('checkin','Check in a delivery','Count the boxes against the slip and tap what came.','#/checkin',10,{not:['nocounter'],visit:true})]},
      {t:'On your own', tasks:[
        T('oc','Opening and closing','The order matters at close: money, then doors, then alarm.','#/course/openclose',3,{auto:trained('openclose')}),
        T('safety','Safety','What to do if something goes wrong.','#/course/safety',3,{not:['cleaning'],auto:trained('safety')}),
        T('policies','Store policies','Returns, holds and discounts, the way this store does them.','#/course/policies',3,{auto:trained('policies')}),
        T('close1','Close the store with the checklist','Your first close. Take your time.','#/checklists',15,{auto:checklist('close')})]}
    ]},
    founder: {t:'Opening your own store', unit:'Stage', days:[
      {t:'Is this a business?', intro:'Before you sign a lease, check that the numbers can work. Most new stores that close never ran these.', tasks:[
        T('money','Write down your money picture','Your starting money, rent and costs. The app turns them into the sales you need each week.','#/handover/money',15,{auto:ho('money')}),
        T('ripple','See how prices and margins work','A $20 book might leave you $8. This shows where the rest goes.','#/ripple/price',15,{basic:true,visit:true,tip:'Move a slider and watch every number it touches. Nothing here is saved or spent.'}),
        T('firststock','Choose what to sell first','Compare what you could sell, test one line, then size the first order, so a wrong guess stays small.','#/firststock',20,{auto:() => !!(A.firststock && A.firststock.started())}),
        T('decide0','Plan the decision to open','Opening costs, monthly costs and your pay: the sales you need, and what is deducted when.','#/decide/open',20,{auto:decided}),
        L('property','Lease or own the building?','The lease is the biggest contract you will sign. Know what to ask before you do.',5)]},
      {t:'Money to start', intro:'How much you need, where it comes from, and how to not run out in month three.', tasks:[
        L('cash','Cash flow and a safety cushion','Profitable stores still close when the cash runs out. Here is how to see it coming.',5),
        L('loans','How small-business loans work','What a bank looks for, and the cheaper local money most people never hear about.',5),
        T('opps','Look for grants and loans','Small towns often set money aside for new downtown stores.','#/opps',15,{visit:true}),
        T('bank','Open a business bank account','Keep the store\'s money apart from yours: it protects you and makes taxes simple.','',30)]},
      {t:'Make it legal', intro:'The paperwork that lets you buy wholesale and collect sales tax. Each guide says exactly where to click.', tasks:[
        L('structure','Pick your business structure','LLC, sole owner or something else: it decides your taxes and what is at risk.',5),
        T('ein','Get your EIN (federal tax number)','Free from the IRS, about 10 minutes online. Vendors and banks ask for it.','#/guide/ein',15,{guide:'ein',auto:guideDone('ein')}),
        T('permit','Get your seller\'s permit','It lets you collect sales tax, and buy stock without paying tax on it.','#/guide/permit',20,{guide:'permit',auto:guideDone('permit')}),
        L('salestax','How sales tax works','You collect it for the state. Here is when and how you send it in.',5)]},
      {t:'Protect it', intro:'The things nobody thinks about until the day they matter.', tasks:[
        L('insurance','Get the right insurance','What a small store needs, what it costs, and what the landlord will ask for.',5),
        L('licenses','Local licenses and permits','The city may want its own license or sign permit. Check before opening day.',5),
        T('biz','Save your business details','Saved once, filled into every vendor form for you.','#/bizinfo',10,{visit:true})]},
      {t:'Find your stock', intro:'Vendors want to see a real store. These steps get your accounts open.', tasks:[
        T('papers','Gather your business papers','EIN letter, resale certificate, signature and storefront photos in one place, each with why vendors ask. Every application after that is quick.','#/papers',20,{visit:true}),
        T('vb','Learn how vendor accounts work','Terms, minimums, discounts and returns, in plain words.','#/vendorbasics',10,{basic:true,visit:true}),
        T('pick','Pick your vendors','Tick the ones you will use and how each one takes orders.','#/handover/vendors',15,{auto:ho('vendors')}),
        T('faire','Open a Faire account','Gifts and goods from small makers, with easy first orders.','#/guide/faire',15,{guide:'faire',auto:guideDone('faire')}),
        T('titles','Search titles across your vendors','One search, with cost, stock and your margin.','#/titles',10,{only:['bookstore'],visit:true,tip:'Type a title, an author or scan a barcode. Each vendor\'s cost and your margin show side by side.'})]},
      {t:'Set up the shop', intro:'The systems that run every day.', tasks:[
        T('shopify','Connect Shopify (your register)','Sales and stock flow into the app by themselves.','#/shopify',20,{not:['nocounter'],guide:'shopify',visit:true}),
        T('hours','Set your hours and weekly rhythm','Order days, deposit days, delivery days: the app reminds you on the day.','#/handover/hours',10,{auto:ho('hours')}),
        T('oc','Write your opening and closing lists','Your team taps through these every day.','#/handover/openclose',10,{auto:ho('openclose')}),
        T('scan','Set up a barcode scanner','Checking in and counting go five times faster.','#/scanner',10,{not:['nocounter'],visit:true})]},
      {t:'Your team', intro:'Hiring is the biggest money decision a small store makes. Take it slowly.', tasks:[
        T('hire','Think through your first hire','The real cost of a part-timer, with taxes, and the sales it takes to cover it.','#/decide',15,{auto:decided}),
        L('hiring','What the law asks of a first hire','Workers\' comp, unemployment insurance and the paperwork, in order.',5),
        T('team','Add your team: link each login and set a PIN','Linked people clock in with one tap on their own phone; the PIN works on the store tablet.','#/team',10,{auto:teamAdded}),
        T('payroll','Set up payroll','Gusto or QuickBooks Payroll does the withholding and filing. This connects it.','#/payrollsetup',15,{visit:true})]},
      {t:'Open the doors', intro:'You are ready. These make the first weeks feel good.', tasks:[
        T('rewards','Turn on store rewards','Points from day one turn first visits into regulars.','#/rewards',10,{not:['nocounter'],visit:true}),
        T('social','Make your first social post','Tell the town you are open. A photo of the front door is enough.','#/social',10,{visit:true}),
        T('event','Plan an opening event','Small towns show up for a ribbon cutting and cookies.','#/events',10,{visit:true}),
        L('records','What records to keep, and for how long','A shoebox of receipts is fine if you know which ones matter.',5),
        T('runday','Run your first day from the Today screen','Do what "Do this next" says. That is the whole job.','#/home',0)]}
    ]}
  };

  // ---------- plans ----------
  function plans(){ const s = S(); s.ramp = s.ramp || {}; return s.ramp[s.site] = s.ramp[s.site] || []; }
  function add(o){ const list = plans(), same = list.find(p => p.who.toLowerCase() === o.who.toLowerCase());
    if (same){ Object.assign(same, {tier:o.tier, track:o.track, start:o.start, mode:o.mode || same.mode, closed:false}); A.save(); return same; }
    const p = {id:uid(), who:o.who, tier:o.tier, track:o.track, start:o.start || isoDay(new Date()), mode:o.mode || 'new', done:{}, made:new Date().toISOString()};
    list.push(p); A.save(); return p; }
  const first = s => String(s || '').toLowerCase().split(/[ @]/)[0];
  // The plan for the person using the app: their name, or (demo, or a shared tablet with no name) the level being viewed.
  function myPlan(){ const list = plans().filter(p => !p.closed); if (!list.length) return null;
    const byName = list.find(p => A.samePerson(p.who, A.me())); if (byName) return byName;
    if (!A.myRole || A.demo) return list.find(p => p.tier === S().tier) || null;
    return null; }
  // A view this person can open (unlisted screens like #/course/x count when the module is on).
  const canOpen = href => { if (!href) return true; const v = (href.match(/^#\/([a-z]+)/) || [])[1]; if (!v) return true;
    if (v === 'guide' || v === 'vendorbasics') return !!A.VIEWS[v] && A.viewOn(v); return !!A.VIEWS[v] && A.viewOn(v); };
  // Tasks shown for a plan: drop the ones this store can't do (a module switched off, a guide not installed).
  // A guide this build doesn't have yet (or a vendor-basics page) stays on the plan as a plain tick, without the Go button.
  // Jan 1 2027 (k04, k08, k12): a task fits the kind of business (only / not, A.suits), a course this kind doesn't have
  // drops off, and a course task reads by the name this kind sees ("First days behind the counter").
  const fits = t => { if (!A.suits(t)) return false; const c = /^#\/course\/([a-z]+)$/.exec(t.href || ''); return !(c && A.courseName && !A.courseName(c[1])); };
  const COUNTER = 'The everyday counter jobs, in 5 minutes.', FDNAME = () => (A.courseName && A.courseName('frontdesk')) || 'Front desk basics';
  // no store to open or close: the same checklists start and finish the day
  const AWAYT = {open1:'Start the day with the checklist', close1:'Finish the day with the checklist', close0:'Finish the day with someone'};
  const named = t => A.noCounter() && AWAYT[t.id] ? Object.assign({}, t, {t:AWAYT[t.id]}) : t.href !== '#/course/frontdesk' || FDNAME() === 'Front desk basics' ? t : Object.assign({}, t, {t:FDNAME(), why:t.why === COUNTER ? 'Your everyday jobs, in 5 minutes.' : t.why});
  const live = t => { if (!t.lesson || !A.basicsLesson) return t; try { const l = A.basicsLesson(t.lesson); return l ? Object.assign({}, t, {why:l.now || t.why, min:l.min || t.min}) : t; } catch(e){ return t; } };
  // fixp13: the owner's own steps (p.extra [{id, day, t}]) and skipped ones (p.skip {task id: true}) on a plan
  const ownSteps = (p, i) => (Array.isArray(p.extra) ? p.extra : []).filter(x => x.day === i).map(x => T(x.id, x.t, p.track === 'handoff' ? 'Added by the owner.' : 'Added for this store.', '', 0, {own:true}));
  // fixp15 (p33 #4): a new hire whose shifts all start in the afternoon learns the closing list first, not "Open the store"
  const lateOnly = p => { const sc = ((((S().shifts || {}).sched) || {})[S().site] || []).filter(s => s.who && s.start && A.samePerson(s.who, p.who) && s.date >= (p.start || ''));
    return sc.length > 0 && sc.every(s => String(s.start) >= '12:00'); };
  const CLOSE_WITH = T('close0','Close the store with someone','Your shifts start in the afternoon, so you learn the closing list first. Tap each step as you go.','#/checklists',15,{auto:checklist('close')});
  const shiftFit = (p, t) => t.id === 'open1' && p.track === 'staff' && lateOnly(p) ? CLOSE_WITH : t;
  const tasksOf = (p, day, i) => day.tasks.map(t => shiftFit(p, t)).concat(i == null ? [] : ownSteps(p, i)).filter(t => !(p.skip || {})[t.id] && fits(t)).map(live).map(named).map(t => /^#\/(guide|vendorbasics)\b/.test(t.href) && !canOpen(t.href) ? Object.assign({}, t, {href:'', auto:t.visit ? null : t.auto, visit:false}) : t).filter(t => canOpen(t.href) && !(t.basic && p.mode === 'expert'));
  function ctx(p){ return {who:p.who, plan:p}; }
  const isDone = (p, t) => { if (p.done[t.id]) return true; try { return !!(t.auto && t.auto(ctx(p))); } catch(e){ return false; } };
  function status(p){
    const tr = TRACKS[p.track] || TRACKS.staff, days = tr.days.map((d, i) => { const ts = tasksOf(p, d, i); return {d, ts, left:ts.filter(t => !isDone(p, t))}; });
    const cur = days.findIndex(x => x.left.length), all = days.reduce((n, x) => n + x.ts.length, 0), done = all - days.reduce((n, x) => n + x.left.length, 0);
    const cal = Math.max(1, Math.floor((new Date(isoDay(new Date())+'T12:00:00') - new Date(p.start+'T12:00:00')) / 864e5) + 1);
    return {tr, days, cur, finished:cur < 0, all, done, cal};
  }
  // fixp15 (p33 #1): "Hired" on a candidate makes the plan with the name and first day already filled in
  A.rampAdd = add;
  A.rampPlanOf = who => plans().find(p => !p.closed && A.samePerson(p.who, who)) || null;
  function tick(p, id, on){ if (on) p.done[id] = new Date().toISOString(); else delete p.done[id]; A.save(); }
  // Opened a screen that a "visit" task points to: that task is done.
  function visit(){
    const p = myPlan(); if (!p) return; const here = location.hash || '#/home';
    const st = status(p); let changed = false, dayDone = null;
    st.days.forEach((x, i) => x.ts.forEach(t => { if (t.visit && !p.done[t.id] && (here === t.href || here.startsWith(t.href+'/'))){ p.done[t.id] = new Date().toISOString(); changed = true; if (x.left.length === 1) dayDone = i; } }));
    if (changed){ A.save(); if (dayDone != null) toast(st.tr.unit+' '+(dayDone+1)+' done. Nice work!'); }
  }
  window.addEventListener('hashchange', () => setTimeout(visit, 0));
  // handbook.js marks reading the handbook
  function mark(id){ const p = myPlan(); if (p && !p.done[id]){ p.done[id] = new Date().toISOString(); A.save(); } }

  // ---------- "Do this next" ----------
  function rhythmToday(){ const hb = A.handbook && A.handbook.HB(), d = A.handbook ? A.handbook.DAYKEY[new Date().getDay()] : '';
    if (!hb) return []; hb.rhythmDone = hb.rhythmDone || {}; const today = isoDay(new Date());
    // fixw40 (r06): an owner duty given to someone (Owner duties > Give to) is that person's job only
    return hb.rhythm.filter(r => (r.day === d || r.day === 'daily') && hb.rhythmDone[r.id] !== today && (!r.who || A.samePerson(r.who, A.me()))); }
  function nextUp(){
    // 1. Your plan's next job.
    const p = myPlan();
    if (p){ const st = status(p); if (!st.finished){ const x = st.days[st.cur], t = x.left[0];
      return {kind:'plan', kicker:st.tr.unit+' '+(st.cur+1)+' of '+st.days.length+' · '+x.d.t, t:t.t, why:t.why, href:t.href || '#/ramp', min:t.min, task:t, plan:p,
        progress:{done:st.done, all:st.all}}; } }
    // 1a. A new owner: quick start first (5 minutes), then the hand-over. One "Start here", never two.
    const qs = A.quickStartLeft && A.quickStartLeft();
    // A brand-new store (Christian, Dec 9): one step, connect the register; sales, stock and the store's name come in with it.
    // w35 (a01, a04): not for a food counter, a store whose register isn't Shopify, or one that already began Quick start
    // ("No Shopify? Set up without it"): there Quick start leads and Shopify waits as the small link
    // fixw39 (anchor 27, a02): the other way in is an equal button beside Connect Shopify: "I use another register or paper"
    if (qs){ const shopOn = A.VIEWS.shopify && A.viewOn('shopify'),
        // w37 (a02): "Another register" or "nothing yet" said anywhere (the register, or Quick start's answer) counts too
        pos = ((S().setup || {})[S().site] || {}).pos,
        // fixw38 (a01, a03): a service, rental or "another kind of shop" with no register picked: Quick start leads, and
        // its register step offers Shopify (not asked twice)
        bt = (A.btype && A.btype()) || {}, ty = ((S().setup || {})[S().site] || {}).type,
        unlikely = !!ty && !pos && ((bt.fam && bt.fam !== 'shop' && bt.fam !== 'food') || ty === 'retail' || !!(A.serviceKind && A.serviceKind())),
        shop = shopOn && !unlikely && !(bt.fam === 'food') && !(A.usesShopify && !A.usesShopify()) && !(pos && pos !== 'shopify') && !(qs.step > 0)
          && !(A.books && A.books.notOpenYet && A.books.notOpenYet()); // fixw42 (b03): not open yet: Quick start leads
      if (!shop && shopOn) return {kind:'start', kicker:'Start here', t:'Get your store running', why:'Five short steps, about 5 minutes: your store, you, a helper and your register.',
        href:'#/start', go:qs.step > 0 ? 'Go on' : 'Start', alt:unlikely ? null : ['Use Shopify? Connect it', '#/shopify']};
      return {kind:'start', kicker:'Start here', t:shop ? 'Connect Shopify' : 'Get your store running',
        why:shop ? 'Your sales and stock come in by themselves, so the app knows your store from day one. About 5 minutes.' : 'Five short steps, about 5 minutes: your store, you, a helper and your register.',
        href:shop ? '#/shopify' : '#/start', go:shop ? 'Connect Shopify' : 'Start', alt:shop ? ['I use another register or paper', '#/start'] : null, altBtn:shop}; }
    // 1b. A store nobody has written down yet: the hand-over is the first thing to do (owner and managers).
    if (isMgr() && !plans().length && A.handbook && !A.handbook.HB().who && A.viewOn('handover') && !(A.storeRunning && A.storeRunning()))
      return {kind:'start', kicker:'Start here', t:'Set the store up so anyone can run it', why:'About 20 minutes. For taking over a store, opening a new one, or someone new joining.', href:'#/handover'};
    // 2. The checklist the time of day calls for.
    const hrs = A.handbook && A.handbook.todayHours(), now = new Date(), m = now.getHours()*60 + now.getMinutes();
    // w22 (a06): not on a day the store is closed (regular closed day or "Closed that day")
    // k09 (Jan 1 2027): a store that told us it isn't open yet has no opening checklist to do
    const preOpen = !A.demo && isMgr() && !!(A.books && A.books.notOpenYet && A.books.notOpenYet());
    if (!preOpen && A.viewOn('checklists') && window.SSShifts && SSShifts.checkCount && !(A.storeShut && A.storeShut(A.isoDay(now)))){ const part = hrs ? (m < hrs.open + 90 ? 'open' : m > hrs.close - 60 ? 'close' : null) : (now.getHours() < 12 ? 'open' : now.getHours() >= 16 ? 'close' : null);
      // Wave 3 (zv275): a new clerk with no shift at 4 PM was told to close the store. Below manager, the closing card is
      // for whoever closes today (shifts.js); the list stays one tap away on Checklists.
      if (part && !(part === 'close' && !isMgr() && A.closingToday && !A.closingToday())){ const c = SSShifts.checkCount(part); if (c.total && c.done < c.total) return {kind:'list', kicker:A.noCounter() ? 'Today\'s checklist' : part === 'open' ? 'Opening time' : 'Closing time', t:(A.noCounter() ? (part === 'open' ? 'Start the day' : 'End the day') : part === 'open' ? 'Open the store' : 'Close the store')+': '+c.done+' of '+c.total+' steps done', why:'Tap each step as you go.', teach:true, href:'#/checklists/'+part}; } }
    // 3. What needs you (managers and up).
    if (!A.simple() && window.SSAreas){ const n = SSAreas.needsList(); if (n.length) return {kind:'need', kicker:'Needs you', t:n[0].t, href:n[0].href, more:n.length - 1}; }
    // 3b. The most urgent gap from the "What am I missing?" checkup (basics.js), managers and up.
    if (isMgr() && A.checkupGaps){ try { const g = A.checkupGaps().filter(x => x.level === 'urgent' || x.level === 'soon');
      if (g.length) return {kind:'gap', kicker:g[0].level === 'urgent' ? 'Worth doing this week' : 'Coming up', t:g[0].t, why:g[0].why, href:g[0].href, more:g.length - 1}; } catch(e){} }
    // 3b. Nobody can open alone until the owner writes where the key is and how the alarm works (round 5: every bot
    // stalled at the door). Managers and the owner see this until it's filled in.
    if (isMgr() && window.SSShifts && SSShifts.openNoteMissing && A.viewOn('checklists')){ try { if (SSShifts.openNoteMissing())
      return {kind:'gap', kicker:'Before anyone opens alone', t:'Fill in the Opening alone card', why:'Where the key is, the alarm panel and how many seconds, how staff get the code, who to text. Two minutes, and nobody stands at a locked door.', href:'#/checklists'}; } catch(e){} }
    // 4. Today's part of the weekly rhythm.
    const r = rhythmToday(); if (r.length) return {kind:'rhythm', kicker:'Today\'s job', t:r[0].t, href:r[0].href || '', rhythm:r[0], more:r.length - 1};
    return {kind:'clear', kicker:'All caught up', t:'Nothing waiting right now.', why:'Help a customer, face a shelf, or read how this store runs.', href:'#/handbook'};
  }
  // ---------- "Your first week" (wave 3, zv275; council r121: short, dismissible) ----------
  // A clerk new to the store (no Cash handling or Front desk basics yet, or a first clock-in this week) gets three
  // numbered steps at the top of Home: the two courses and who to ask. A first-days plan already does this job.
  const FW = () => 'ss-firstweek-hide:'+A.me();
  // Who a clerk asks: the owner and the first manager, by first name. Dec 27 anchor 13 (a11, a12): a stand-in name like
  // "Store Owner" read as "Store (owner)": it says "the owner".
  const bosses = () => { const team = (((S().shifts || {}).team || {})[S().site] || []).filter(x => !x.left), nm = x => String(x.n || '').replace(' (sample)','').split(' ')[0];
    const stand = x => /^(store|shop|the|my|owner|manager|boss|admin|test)$/i.test(nm(x)) || /\b(owner|manager)\b/i.test(x.n || '');
    // fixp14 (p29): not a manager who called out today (shifts.js A.outTodayName)
    const out = x => x.tier === 'manager' && A.outTodayName && A.outTodayName(x.n);
    return ['owner','manager'].map(t => team.find(x => x.tier === t && !out(x))).filter(Boolean).map(x => stand(x) ? 'the '+x.tier : nm(x)+' ('+x.tier+')'); };
  A.askWho = () => bosses().join(' or ') || 'the owner';
  // Anchor 18 (a12): it said when, not why. The why is short: the register needs it.
  const CASHFIRST = 'Cash training (5 min). Do this before your first shift: the register needs it';
  function firstWeek(){
    if (S().tier !== 'staff') return null;
    try { if (localStorage.getItem(FW())) return null; } catch(e){}
    const me = A.me(), c = {who:me}, cash = cashOk(c), fd = trained('frontdesk')(c), site = S().site;
    const ins = (((S().shifts || {}).punches || {})[site] || []).filter(x => window.SSShifts && A.samePerson(SSShifts.whoOf(site, x), me)).map(x => x.in).sort();
    const p = myPlan(); if (p && !status(p).finished){
      // Dec 27 anchor 14 (a10, a12): with a first-days plan, nothing on Home said the cash training comes before the first shift
      return A.drawerOn() && !cash && !ins.length && A.VIEWS.cashtrain && A.viewOn('cashtrain') ? h('p',{class:'msg cashfirst'}, h('a',{href:'#/cashtrain'}, CASHFIRST+' ›')) : null; }
    const recent = ins.length && Date.now() - new Date(ins[0]) < 7 * 864e5;
    if (cash && fd && !recent) return null;
    const boss = bosses().concat(A.chargeWho && A.chargeWho() ? [A.chargeWho()] : []); // fixp14 (p29): and who is in charge today
    const on = k => A.VIEWS[k] && A.viewOn(k);
    const step = (done, t, href, min) => h('li',{class:done ? 'done' : null}, done ? '✓ ' : '', href && on(href.slice(2).split('/')[0]) ? h('a',{href}, t) : h('span',null,t), min ? h('span',{class:'small muted'},' · about '+min+' min') : null);
    return h('section',{class:'card firstweek','aria-label':'Your first week'}, h('h2',null,'Your first week'),
      h('ol',null, A.drawerOn() ? step(cash, cash ? 'Cash handling course' : ins.length ? 'Take the cash training' : CASHFIRST, '#/cashtrain', cash || ins.length ? 5 : 0) : null, step(fd, FDNAME(), '#/course/frontdesk', 5),
        h('li',null, 'Who to ask: '+(boss.length ? boss.join(' or ') : 'the owner')+'. ', on('needowner') ? h('a',{href:'#/needowner'},'I need the owner ›') : null)),
      h('button',{class:'linkbtn small',type:'button',onclick:() => { try { localStorage.setItem(FW(), new Date().toISOString()); } catch(e){} toast('Hidden. Training is under More on Today.'); A.route(); }},'Hide this'));
  }
  function card(){
    let x; try { x = nextUp(); } catch(e){ console.error(e); return null; }
    if (!x) return null;
    const go = x.href && x.href !== '#/home' ? h('a',{class:'btn nextgo',href:x.href,'aria-label':x.kind === 'clear' ? null : 'Go: '+String(x.t).replace(EMO, '')}, x.kind === 'clear' ? 'How this store runs' : ['Go', h('span',{class:'sr'}, ': '+x.t)]) : null;
    const el = h('section',{class:'card nextup'+(x.kind === 'clear' ? ' calm' : ''),'aria-label':'Do this next'},
      h('span',{class:'nextkick'}, x.kicker), h('h2',{class:'nexttitle'}, x.t), x.why ? h('p',{class:'nextwhy'+(x.teach ? ' teach' : '')}, x.why) : null,
      h('div',{class:'row'}, go,
        x.kind === 'plan' && !(x.task.auto && !x.task.visit) ? h('button',{class:'btn quiet sm nextdid',type:'button',onclick:() => { tick(x.plan, x.task.id, true); toast('Ticked off. On to the next one.'); A.route(); }}, x.task.href === '#/home' ? 'Done for today' : 'I did this') : null,
        x.kind === 'rhythm' ? h('button',{class:'btn quiet sm nextdid',type:'button',onclick:() => { A.handbook.HB().rhythmDone[x.rhythm.id] = isoDay(new Date()); A.save(); A.route(); }}, 'Done') : null,
        x.min ? h('span',{class:'small nextmin'}, 'About '+x.min+' min') : null,
        A.runWeek && A.runWeek.myWeek() ? h('button',{class:'btn quiet sm nextdid',type:'button',onclick:e => A.runWeek.askHere(e.currentTarget)}, '🙋 I had to ask the owner') : null),
      x.progress ? h('div',{class:'nextbar'}, h('span',{class:'bar','aria-hidden':'true'}, h('i',{style:'width:'+Math.round(100*x.progress.done/x.progress.all)+'%'})),
        h('a',{class:'small',href:'#/ramp'}, x.progress.done+' of '+x.progress.all+' done · see the whole plan')) : null,
      x.more ? h('p',{class:'small nextmore'}, '+ '+x.more+' more after this') : null);
    return el;
  }

  // ---------- the plan screen ----------
  function rampView(v){
    const list = plans().filter(p => !p.closed), pick = A.param() && list.find(p => p.id === A.param());
    const p = pick || myPlan() || (isMgr() ? null : list[0]);
    if (p) planView(v, p);
    else { v.append(head('Start here · '+A.site().name, 'First days', 'A day-by-day plan for someone new: a few short jobs a day, each with the reason it matters.'));
      const still = A.sitcomAt && A.sitcomAt('ramp:mode','now'); if (still) v.append(still); }
    if (isMgr()){
      const others = list.filter(x => x !== p);
      if (others.length) v.append(h('div',{class:'card grid'}, h('h2',null, p ? 'Everyone\'s plans' : 'Plans in progress'), h('div',{class:'list'}, others.map(x => { const st = status(x);
        return h('a',{class:'item rampitem',href:'#/ramp/'+x.id}, h('b',null, x.who), h('span',{class:'small muted'}, st.tr.t+' · '+(st.finished ? 'finished' : st.tr.unit+' '+(st.cur+1)+' of '+st.days.length)),
          h('span',{class:'bar','aria-hidden':'true'}, h('i',{style:'width:'+Math.round(100*st.done/st.all)+'%'})), h('span',{class:'small'}, st.done+' of '+st.all)); }))));
      addForm(v, !!p);
    }
  }
  function addForm(v, fold){
    const team = ((S().shifts && S().shifts.team && S().shifts.team[S().site]) || []).map(p => p.n.replace(' (sample)',''));
    const n = h('input',{type:'text',maxlength:'60',placeholder:'Their first name',list:'rampteam',required:true});
    // fixp13 (p30): a hand-over is for someone already on Team: picked from the list, not typed
    const ppl = ((S().shifts && S().shifts.team && S().shifts.team[S().site]) || []).filter(p => p.tier !== 'owner' && !p.left).map(p => p.n.replace(' (sample)',''));
    const np = h('select',{'aria-label':'Who takes over'}, ppl.map(x => h('option',{value:x}, x))), npL = h('label',{class:'f',style:'display:none'},'Who takes over', np), nL = h('label',{class:'f'},'Name', n);
    const tr = h('select',{onchange:() => { const ho = tr.value === 'handoff' && ppl.length; nL.style.display = ho ? 'none' : ''; n.required = !ho; npL.style.display = ho ? '' : 'none'; }}, [['staff','New hire (3 days)'],['manager','New manager (4 days)'],['handoff','Hand over to a manager (2 weeks)'],['owner','Taking over as owner (5 days)'],['founder','Opening a new store (6 stages)']].concat(TRACKS.week ? [['week','Run the store in a week (7 days, ends with a solo day)']] : []).map(([k, t]) => h('option',{value:k}, t)));
    const d = h('input',{type:'date',value:isoDay(new Date())});
    const md = h('select',null, h('option',{value:'new'},'New to this: show them around'), h('option',{value:'expert'},'Has done this job before: skip the basics'));
    const out = fold ? h('details',{class:'card'}, h('summary',{class:'rampadd'},'Someone new starting? Make them a plan')) : null;
    (out ? (v.append(out), out) : v).append(h('form',{class:fold ? 'grid' : 'card grid',onsubmit:e => { e.preventDefault(); const who = (npL.style.display === 'none' ? n.value : np.value).trim(); if (!who) return;
      const tier = tr.value === 'founder' || tr.value === 'owner' ? 'owner' : tr.value === 'week' ? 'staff' : tr.value === 'handoff' ? 'manager' : tr.value; const p = add({who, tier, track:tr.value, start:d.value, mode:md.value});
      toast(who+'\'s plan is ready'); A.go('ramp/'+p.id); }},
      h('h2',null,'Someone new starting?'), h('p',{class:'small muted'},'Taking over a whole store? Use the ', h('a',{href:'#/handover'},'hand-over'), ' first: it writes down how the store runs, then makes the plan.'),
      h('div',{class:'grid g3'}, nL, h('datalist',{id:'rampteam'}, team.map(x => h('option',{value:x}))), h('label',{class:'f'},'Plan', tr), npL, h('label',{class:'f'},'First day', d)), h('label',{class:'f'},'Experience', md),
      h('div',{class:'row'}, h('button',{class:'btn',type:'submit'},'Make the plan'))));
  }
  function planView(v, p){
    // fixp15 (p33 #4): managers and the owner add store steps to anyone else's plan (the hand-over stays the owner's)
    const st = status(p), mine = p === myPlan(), edits = p.track === 'handoff' ? S().tier === 'owner' : isMgr() && !mine;
    v.append(h('div',{class:'head'}, h('span',{class:'eyebrow'}, 'Start here · '+st.tr.t),
      h('h1',null, p.track === 'handoff' ? (mine ? 'Your hand-over' : p.who+'\'s hand-over') : mine ? 'Your first '+(st.tr.unit === 'Day' ? 'days' : 'steps') : p.who+'\'s first '+(st.tr.unit === 'Day' ? 'days' : 'steps')),
      h('div',{class:'ramphead'}, ring(st.done, st.all),
        h('p',{class:'muted'}, st.finished ? 'All done.' : st.tr.unit === 'Day'
          ? (st.cur + 1 < st.cal ? 'You\'re on day '+(st.cur+1)+'\'s list. No rush: go at the pace the store allows.' : st.cur + 1 > st.cal ? 'You\'re ahead of plan. Nice.' : 'Day '+(st.cur+1)+' of '+st.days.length+'. A few short jobs, each one ticks itself off.')
          : 'Stage '+(st.cur+1)+' of '+st.days.length+'. Every step says why it matters. Take them in order, or jump around.'))));
    // Comic still: the plan's own kind before the first tick, then "one at a time" while it is under way.
    const still = A.sitcomAt && !st.finished && A.sitcomAt(st.done ? 'ramp:next' : 'ramp:'+(p.track === 'founder' ? 'new' : p.track),'now'); if (still) v.append(still);
    v.append(h('div',{class:'seg modeseg',role:'group','aria-label':'How much help'}, [['new','🌱 Show me around'],['expert','🧭 I know my way (Expert: less help)']].map(([k, t]) =>
      h('button',{type:'button','aria-pressed':String((p.mode || 'new') === k),onclick:() => { p.mode = k; A.save(); if (mine) setMode(k); else A.route(); }}, t))),
      ...(p.mode === 'expert' ? [h('p',{class:'small muted'},'Expert: the basics are skipped and tips stay hidden. The "?" by any title still explains that screen.')] : []));
    if (p.track === 'week' && A.VIEWS.runweek) v.append(h('div',{class:'card'}, h('b',null,'🏁 Daily checks, practice rooms and the scorecard are on '), h('a',{href:'#/runweek/'+p.id},'the challenge page'), '.'));
    if (st.finished) v.append(h('div',{class:'card rampdone'}, h('h2',null,'🎉 '+(mine ? 'You\'re ready' : p.who+' is ready')),
      h('p',null, p.track === 'founder' ? 'You have built the store most people only dream about, and you know how every part of it works.'
        : 'You know how this store runs, and it\'s written down, so it never depends on one person\'s memory again.'),
      h('div',{class:'row'}, h('a',{class:'btn',href:'#/home'},'Go to Today'), isMgr() ? h('button',{class:'btn quiet sm',type:'button',onclick:() => { p.closed = true; A.save(); A.go('ramp'); }},'Put this plan away') : null)));
    st.days.forEach((x, i) => {
      const doneDay = !x.left.length, open = i === st.cur || (st.finished && false);
      const det = h('details',{class:'card rampday'+(doneDay ? ' done' : '')+(i === st.cur ? ' now' : ''),open:open || null},
        h('summary',null, h('span',{class:'rampnum','aria-hidden':'true'}, doneDay ? '✓' : String(i+1)),
          h('span',null, h('b',null, st.tr.unit+' '+(i+1)+': '+x.d.t), h('span',{class:'small muted'}, (p.track === 'week' && A.runWeek ? (A.runWeek.passed(p, i) ? ' · Day check passed ✓' : ' · Day check not passed yet') + ' · Jobs: ' : ' · ')+(x.ts.length - x.left.length)+' of '+x.ts.length+' done'))));
      if (x.d.intro) det.append(h('p',{class:'small muted'}, x.d.intro));
      // A task the app can check (a quiz, a practice room, a checklist) ticks only from the real thing (round 4: one tap
      // marked What-ifs done after 1 of 5 answers).
      det.append(h('ul',{class:'ramptasks'}, x.ts.map(t => { const d = isDone(p, t), auto = !p.done[t.id] && d, self = !!t.auto && !t.visit && !d;
        return h('li',{class:d ? 'done' : null},
          h('input',{type:'checkbox',checked:d,disabled:auto || self,'aria-label':(d ? 'Done: ' : self ? 'Ticks itself when done: ' : 'Mark done: ')+t.t,onchange:e => { tick(p, t.id, e.target.checked); A.route(); }}),
          h('div',null, h('b',null, t.t), h('p',{class:'small muted'}, t.why, t.min ? ' About '+t.min+' min.' : '', auto ? ' Done in the app.' : self ? ' Ticks itself when you finish it.' : ''),
            // council r99: what ticked it (or why not yet), said on the job itself
            (() => { let w = ''; try { w = t.autoSay ? t.autoSay(ctx(p)) : ''; } catch(e){} return w ? h('p',{class:'small autosay'}, w) : ''; })(),
            edits ? h('button',{class:'linkbtn small rampskip',type:'button','aria-label':'Take off the plan: '+t.t,onclick:() => { if (t.own) p.extra = p.extra.filter(y => y.id !== t.id); else (p.skip = p.skip || {})[t.id] = true; A.save(); A.route(); }}, 'Take off') : null),
          t.href && t.href !== '#/home' && !d ? h('a',{class:'btn ghost sm',href:t.href}, 'Go') : null); })));
      // fixp13 (p30): the owner makes the hand-over their own: a step of their own on any day
      if (edits){ const box = h('input',{type:'text',maxlength:'120',placeholder:p.track === 'handoff' ? 'e.g. Call the landlord together' : 'e.g. Where the returns shelf is','aria-label':'Add your own step to '+st.tr.unit+' '+(i+1)});
        det.append(h('div',{class:'row rampown'}, box, h('button',{class:'btn quiet sm',type:'button',onclick:() => { const t = box.value.trim(); if (!t) return toast('Type the step first.');
          p.extra = (Array.isArray(p.extra) ? p.extra : []).concat({id:'x'+uid(), day:i, t}); A.save(); toast('Added to '+st.tr.unit+' '+(i+1)+'.'); A.route(); }}, 'Add step'))); }
      v.append(det);
    });
    const off = Object.keys(p.skip || {}).length;
    if (edits && off) v.append(h('p',{class:'small'}, h('button',{class:'linkbtn',type:'button',onclick:() => { delete p.skip; A.save(); A.route(); }}, 'Put back the '+off+' step'+(off > 1 ? 's' : '')+' you took off')));
  }
  // Progress ring: done of all, drawn with plain SVG (no library).
  function ring(done, all){
    const pct = all ? done / all : 0, r = 26, c = 2 * Math.PI * r, NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox','0 0 64 64'); svg.setAttribute('class','ring'); svg.setAttribute('aria-hidden','true');
    const mk = (cls, extra) => { const e = document.createElementNS(NS, 'circle'); e.setAttribute('cx','32'); e.setAttribute('cy','32'); e.setAttribute('r', String(r)); e.setAttribute('class', cls); for (const k in extra) e.setAttribute(k, extra[k]); return e; };
    svg.append(mk('bg', {}), mk('fg', {'stroke-dasharray':String(c), 'stroke-dashoffset':String(c * (1 - pct))}));
    return h('div',{class:'ringwrap'}, svg, h('span',{class:'ringnum'}, Math.round(pct*100)+'%'), h('span',{class:'sr'}, done+' of '+all+' done'));
  }

  // ---------- tutorial pacing (see docs/TUTORIAL-DESIGN.md) ----------
  // Like a good game tutorial: teach by doing the real thing, one new thing at a time, the tip appears on the screen
  // where it is needed (not in a text wall before), nothing is locked or forced, and each day ends with a short recap.
  const TIPS = {
    '#/checklists':'Tap each step as you do it. If one can\'t be done, say why: it goes to the manager, not the void.',
    // fixp1 (p01): counted from the real cards and questions (it said nine and six while the page had other numbers)
    get '#/cashtrain'(){ const n = A.cashTrainSize ? A.cashTrainSize() : null, w = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
      const say = k => w[k] || String(k), up = t => t.charAt(0).toUpperCase() + t.slice(1);
      return (n ? up(say(n.cards))+' short cards and '+say(n.qs)+' quick questions, about 5 minutes.' : 'Short cards and a few quick questions, about 5 minutes.')+' Pass it and the cash drawer opens for you.'; },
    '#/orders':'Start from "what needs reordering" and the order fills itself. Nothing goes to the vendor until you press Send.',
    '#/receiving':'Open a shipment, tap each line that arrived. Short or damaged? Mark it here and the claim date is tracked.',
    '#/inventory':'Red rows sold faster than they were restocked. That\'s your reorder list.',
    '#/vendors':'Each card says how that vendor takes orders and how long it takes. You don\'t need to remember any of it.',
    '#/schedule':'Tap a day to see who works. Posting two weeks ahead keeps people happy.',
    '#/week':'Read the top line first: what was left over. Everything below explains it.',
    '#/expenses':'Snap the receipt, pick a category, done. The year-end tax file builds itself from these.',
    '#/teamvoice':'Answer one post today, even with "thanks, looking into it". People notice.',
    '#/decide':'Pick the kind of decision, move the sliders, and read the hidden effects at the bottom.',
    '#/checkin':'Count the boxes against the packing slip and tap what came. A manager finishes the rest.',
    '#/training':'Each course is a few cards and a quick check. Ticks show who has finished what.'
  };
  const TIPKEY = 'shop-steady-tips';
  const seen = () => { try { return JSON.parse(localStorage.getItem(TIPKEY)) || {}; } catch(e){ return {}; } };
  // ---------- New or Expert ----------
  // Guided ("new to this"): "Do this next", the starting area, a tip the first time each screen opens, recaps.
  // Expert ("done this before"): no tips or starting area, and the plan skips the basics; "?" still explains any screen.
  // A plan carries its person's choice; otherwise this device remembers it. Switch any time (top menu, or the plan).
  const MODEKEY = 'shop-steady-mode';
  const devMode = () => { try { return localStorage.getItem(MODEKEY); } catch(e){ return null; } };
  // Round 56 (zv261, zv259, council r119 #15): the choice stayed on one device, so a second device asked again. It is
  // kept on the person's login now (in the synced 'ramp' area, by sign-in email, or by name in the demo and for whoever
  // tapped in on the store tablet). A shared device never falls back to the last person's choice on this device.
  // The key is the team id when the login is linked, else a short fingerprint of the email (never the email itself:
  // this area is shared with every staff phone).
  const fp = t => { let x = 5381; for (const c of t) x = (x * 33 + c.charCodeAt(0)) >>> 0; return 'e' + x.toString(36); };
  // Wave 8 (zv317, zv318): a sign-in has two keys (its email, and its team id once linked; the team id also loads a
  // moment later). A choice saved under one was "not chosen yet" under the other, so a second device asked again.
  // It is read under any of them and saved under all of them.
  // Dec 27 (a11): on the store tablet the choice is kept under the tapped person's id and name both, so a tap-in
  // with or without the id finds it and "How much help?" is not asked again.
  const whoKeys = () => { const tapped = A.whoNow(), nk = tapped && String(tapped.n || '').trim().toLowerCase();
    if (tapped) return [tapped.id ? 'p' + tapped.id : '', nk].filter(Boolean);
    const out = [];
    if (!A.demo && A.myPay && A.myPay.id) out.push('p' + A.myPay.id);
    if (!A.demo && A.myEmail) out.push(fp(String(A.myEmail).trim().toLowerCase()));
    return out.length ? out : [String(A.me() || '').trim().toLowerCase()]; };
  const modes = () => { const s = S(); s.ramp = s.ramp || {}; return (s.ramp.modes = s.ramp.modes || {}); };
  // Dec 27 anchor 13 (a10, a11): the choice is also kept on this device under the person's key, so it is never asked
  // again here even before (or without) the synced copy arriving.
  const WHOKEY = 'shop-steady-helpwho';
  const whoLocal = () => { try { return JSON.parse(localStorage.getItem(WHOKEY) || '{}') || {}; } catch(e){ return {}; } };
  const myMode = () => { const all = (S().ramp || {}).modes || {}, k = whoKeys().find(x => x && all[x] && all[x].m); if (k) return all[k].m;
    const lo = whoLocal(), j = whoKeys().find(x => x && lo[x]); return j ? lo[j] : null; };
  const shared = () => !!(A.clockShared && A.clockShared()) || !!A.whoNow();
  const localMode = () => shared() ? null : devMode();
  const chosen = () => !!(myMode() || myPlan() || localMode());
  function mode(){ const p = myPlan(); return myMode() || (p && p.mode) || localMode() || (p ? 'new' : 'expert'); }
  function setMode(m){ const p = myPlan(); if (p) p.mode = m; const at = new Date().toISOString(); whoKeys().forEach(k => { if (k) modes()[k] = {m, at}; }); A.save();
    try { const lo = whoLocal(); whoKeys().forEach(k => { if (k) lo[k] = m; }); localStorage.setItem(WHOKEY, JSON.stringify(lo)); } catch(e){}
    if (!shared()) try { localStorage.setItem(MODEKEY, m); } catch(e){} A.route(); }
  // One line per screen: what it is for and the first thing to do. "?" shows it; guided mode shows it once by itself.
  const HELP = Object.assign({}, ...Object.entries(TIPS).map(([k, v]) => ({[k.slice(2)]:v})), {
    home:'The one thing to do next is at the top. Below it are the everyday jobs.',
    money:'How the store is doing, in one number up top. Tap a tile for the detail.', people:'Schedule, time clock, pay and training for the team.',
    stock:() => A.noCounter() ? 'Supplies, what to reorder, and who you buy from.' : 'What is on the shelves, what to reorder, and who you buy from.', grow:'Customers, plans and decisions.',
    handbook:'Read it top to bottom once: ten minutes. Anything wrong or missing? Tell a manager, or tap Edit if you are one.',
    ramp:'A few short jobs a day. Each ticks itself off when you do it in the app.', handover:'Set the store up once, so anyone can run it within days.',
    shopify:'Connect once and sales, stock and vendors come in every 15 minutes.', titles:'One search across every vendor: cost, stock and your margin side by side.',
    count:() => A.ownStock && A.ownStock() ? 'Count what is on the shelf, then set the app\'s counts to match.' : 'Scan everything on the shelf, then set Shopify\'s counts to match.', pickup:'Find the customer, hand it over, tap Picked up.',
    out:'Scan or type what ran out. A manager sees it on their list.', custvoice:'Write down what a customer asked for, even if we don\'t carry it.',
    till:'Count the drawer at the start and end of your shift. The app does the math.', payroll:'Pay runs come from the time clock. Gusto or QuickBooks Payroll does the taxes.',
    books:() => 'The tax year in one place' + (!A.usesShopify || A.usesShopify() ? ', tied to Shopify sales.' : ', from the days you type.') /* w27 (a04) */, social:'Draft a post with a photo; the owner says OK; it goes out.',
    openshop:'Every step from the idea to your first 90 days, in order. Tick each one; steps done on another screen tick themselves.',
    rewards:'Points on every sale, rewards customers use at the register.', gift:'Look up a card by number or name, use part of it, or sell a new one. The app keeps the balance.', giftlist:'Every gift card and store credit, what the store owes on them, and old unused ones.',
    events:'Plan events ahead with sign-ups and reminders, then log how it went; the impact report builds itself.',
    opps:'Grants, loans and credits that fit this store, with deadlines.', ripple:'Move a slider and see every effect a money decision has.',
    quests:'Small jobs worth points and sometimes a bonus.', storeway:'Three answers about how your store talks; every screen follows them.', cwant:'Pick the closest kind of ask and the right screen opens.', calendar:'Who works, what arrives and what is on, in one place. Managers drag shifts and see the full cost before saving.',
    team:'Add each person, link their login so they clock in with one tap on their phone, and give them a PIN for the store tablet.', clock:'Tap Clock in when you start working. Your pay comes from these times.', timesheets:'Fix missed punches, then export for payroll.', myhours:'Only your own shifts, hours and pay. Something looks wrong? Ask for a time fix from the clock card.', payperiod:'Check each person\'s hours, fixes and days off for the pay period, then download one file for payroll.',
    backups:'Is a backup running? Download a copy, or put back an earlier copy of one area.', logins:'Who can sign in, and at what level.', access:'Every account, key and code, who can get in, and where each one is kept. Never the password itself. Someone leaving? Make their checklist here.', setup:'The store\'s name, type and role names, and a download of all your data.',
    bizinfo:'Your business numbers, saved once, filled into vendor forms when you click.', papers:'The papers vendors ask for (EIN letter, resale certificates, signature, storefront photos), each with why they ask. Upload once, attach anywhere.', records:'Leases, loans, insurance and tax papers, sorted.',
    importrec:'Drop a folder of papers; each file is sorted for you to check.', notes:'Write it your way; the app makes it professional.',
    taxlog:'Log mileage, receipts and write-offs as they happen.', vendorsetup:'Open a new vendor account, step by step.', catalogs:'Load vendor title lists so Title search covers them.',
    // Dec 27 (a04): the owner and managers make the shifts, so they get their own line
    schedule:() => isMgr() ? 'Your team\'s shifts and hours. Tap a day to add or change who works.' : 'Your shifts and hours. No shifts? Ask the owner or a manager.', kiosk:() => S().tier === 'owner' ? 'Turn this device into the store tablet: people clock in with a PIN.' : 'The store tablet: tap your name and PIN to clock in or out.',
    week:'Last week\'s sales, costs and what was left over.', hr:'One file per person. Medical papers stay out of the app.',
    ask:'Ask anything about the store or the app. It answers from the store\'s own records.', alerts:'Get a notice on this device when something needs you.'
  });
  // A step-by-step guide that fits the screen (guides.js), when this build has it.
  const GUIDE_OF = {papers:'s211', shopify:'shopify', productfix:'shopify', bizinfo:'ein', social:'facebook', phone:'twilio', books:'quickbooks', records:'quickbooks', importrec:'quickbooks', payroll:'quickbooks', inbox:'mailbox', orders:'orderin'};
  const BASICS_OF = {vendors:'#/vendorbasics', vendorsetup:'#/vendorbasics'};
  // Other modules add their own one-liners (basics.js: a lesson link on Loans, Expenses...). One tip system, so a screen never gets two.
  const tipText = x => typeof x === 'function' ? x() : typeof x === 'string' ? x : x && x.t;
  A.addScreenTips = map => { for (const k in map) HELP[k] = typeof HELP[k] === 'string' && typeof map[k] !== 'string' && !map[k].t ? HELP[k] : map[k]; };
  function explain(id){
    const VI = A.VIEWS[id] || {}, mod = VI.mod && A.D.MODULES[VI.mod], x = HELP[id];
    const box = h('div',{class:'card helpbox',role:'note'}, h('h2',{class:'sr helphead',tabindex:'-1'}, 'About '+(VI.t || 'this screen')), h('p',null, tipText(x) || (mod && mod.what) || 'This screen is part of '+(VI.t || 'the app')+'.'));
    const why = A.whyBlock && A.whyBlock(id); if (why) box.append(why);
    const tm = A.timing && A.timing.helpLine && A.timing.helpLine(id); if (tm) box.append(tm);
    if (x && x.href) box.append(h('div',{class:'row'}, h('a',{class:'btn sm',href:x.href}, x.label || 'Learn more')));
    const g = GUIDE_OF[id] ? (() => { try { return A.guideLink ? A.guideLink(GUIDE_OF[id], 'Step-by-step guide') : A.guide ? A.guide(GUIDE_OF[id], 'Step-by-step guide') : null; } catch(e){ return null; } })() : null;
    const row = h('div',{class:'row'});
    if (g) box.append(g);
    if (BASICS_OF[id] && A.VIEWS.vendorbasics) row.append(h('a',{class:'btn ghost sm',href:BASICS_OF[id]},'How vendor accounts work'));
    if (A.VIEWS.guides && A.viewOn('guides')) row.append(h('a',{class:'btn ghost sm',href:'#/guides'},'All guides'));
    if (A.VIEWS.ask && A.viewOn('ask') && id !== 'ask') row.append(h('a',{class:'btn ghost sm',href:'#/ask'},'Ask a question'));
    if (row.children.length) box.append(row);
    return box;
  }
  // Help that fades as you learn (expertise reversal: the step-by-step that helps a beginner slows an expert down;
  // Kalyuga 2007, evidence-data 'design:newexpert'). In guided mode, each person's uses of each screen are counted
  // (at most once per 10 minutes); from the FADE_AT-th use the long help tucks itself away behind one tap. Per device.
  const USEKEY = 'shop-steady-uses', KEEPKEY = 'shop-steady-keephelp', FADE_AT = 5, GAP = 10 * 60e3;
  const ld = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch(e){ return {}; } };
  const sv = (k, o) => { try { localStorage.setItem(k, JSON.stringify(o)); } catch(e){} };
  const who = () => { try { return String((A.me && A.me()) || 'me'); } catch(e){ return 'me'; } };
  const hereKey = () => (location.hash || '#/home').split('?')[0];
  const uk = k => who()+'|'+k;
  function noteUse(k){ const u = ld(USEKEY), x = u[uk(k)] || {n:0, t:0}, now = Date.now(); if (now - x.t < GAP) return; u[uk(k)] = {n:x.n + 1, t:now}; sv(USEKEY, u); }
  const uses = k => (ld(USEKEY)[uk(k || hereKey())] || {n:0}).n;
  A.helpUses = uses;
  A.helpFaded = k => { k = k || hereKey(); return mode() === 'new' && uses(k) >= FADE_AT && !ld(KEEPKEY)[uk(k)]; };
  A.keepHelp = (k, on) => { k = k || hereKey(); const x = ld(KEEPKEY); if (on) x[uk(k)] = 1; else delete x[uk(k)]; sv(KEEPKEY, x); A.route(); };
  A.fadeNote = k => { k = k || hereKey();
    return h('p',{class:'small muted fadenote'}, 'You have used this '+uses(k)+' times, so the step-by-step is tucked away. ',
      h('button',{class:'linkbtn small',type:'button',onclick:() => A.keepHelp(k, true)},'Show the full help again')); };
  // Once several screens have faded, Today offers Expert mode (dismissable).
  const FADEOFFER = 'shop-steady-fadeoffer';
  function fadeOffer(){
    if (mode() !== 'new') return null; try { if (localStorage.getItem(FADEOFFER)) return null; } catch(e){}
    const me = who()+'|', n = Object.entries(ld(USEKEY)).filter(([k, x]) => k.indexOf(me) === 0 && x.n >= FADE_AT).length; if (n < 6) return null;
    const el = h('aside',{class:'card fadeoffer',role:'note'}, h('p',null, h('b',null,'You know your way around now. '), n+' screens have their long help tucked away already. Switch to "I know my way (Expert: less help)" to hide the rest of the tips?'),
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:() => { try { localStorage.setItem(FADEOFFER, '1'); } catch(e){} setMode('expert'); }},'Switch to Expert (less help)'),
        h('button',{class:'btn quiet sm',type:'button',onclick:() => { try { localStorage.setItem(FADEOFFER, '1'); } catch(e){} el.remove(); }},'Keep the tips')));
    return el;
  }
  // fixp2 (p06, VoiceOver): an emoji at the start of a title, link, fold or menu line was read out first
  // ("package, Check in a delivery"). It stays on screen, hidden from screen readers.
  // fixp3 (p06 rescore): buttons, menu items, tiles and messages too ("🎙️ Talk" is read "Talk"), also when a screen
  // redraws part of itself or a button's words change (one watcher on the page, below).
  const EMO = /^\s*(?:(?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\uFE0F|\u200D|\u20E3|\p{Emoji_Modifier}|\p{Extended_Pictographic}|\p{Regional_Indicator}|\+)*\s*)+/u;
  const EMO_SEL = 'h1,h2,h3,h4,[role=heading],summary,a,legend,label,button,[role=button],[role=menuitem],.tile b,.toast,.toast > span';
  function emoHide(root){ if (!root || !root.querySelectorAll) return;
    (root.matches && root.matches(EMO_SEL) ? [root] : []).concat([...root.querySelectorAll(EMO_SEL)]).forEach(el => { let n = el.firstChild;
      while (n && n.nodeType === 1 && /^(B|STRONG|SPAN|EM)$/.test(n.tagName) && !n.hasAttribute('aria-hidden')) n = n.firstChild;
      const m = n && n.nodeType === 3 && EMO.exec(n.data); if (!m || !n.data.slice(m[0].length).trim()) return;
      n.replaceWith(h('span',{class:'emo'}, h('span',{'aria-hidden':'true'}, m[0]), n.data.slice(m[0].length))); }); }
  A.emoHide = emoHide;
  // fixp9 (p21): one quiet status line for screen readers, for a result that shows without a page change ("Found 1 card").
  // Short words only; the screen keeps the full answer.
  // fixp12 (p21): one message at a time: a newer one replaces one still waiting, and the line empties after a few seconds,
  // so an old one ("Sent to the owner.") isn't there to be read again on the next action. srSay('') only clears it.
  let srT = 0, srOff = 0;
  A.srSay = t => { let el = document.getElementById('srsay'); if (!el){ el = h('div',{id:'srsay',class:'sr',role:'status','aria-live':'polite'}); document.body.append(el); }
    clearTimeout(srT); clearTimeout(srOff); el.textContent = ''; const say = String(t || '').replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').trim(); if (!say) return;
    srT = setTimeout(() => { el.textContent = say; srOff = setTimeout(() => { el.textContent = ''; }, 7000); }, 60); };
  // fixp10 (p21): an old line ("Sent to the owner.") is not read again on the next screen
  if (typeof window !== 'undefined') window.addEventListener('hashchange', () => { const el = document.getElementById('srsay'); if (el) el.textContent = ''; });
  if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined' && document.body){ let todo = new Set();
    new MutationObserver(ms => { const was = todo.size; ms.forEach(m => m.addedNodes.forEach(n => { const el = n.nodeType === 1 ? n : n.parentElement; if (el) todo.add(el); }));
      if (!was && todo.size) queueMicrotask(() => { const all = todo; todo = new Set(); all.forEach(el => { if (el.isConnected) emoHide(el.nodeType === 1 && !el.matches(EMO_SEL) && el.closest(EMO_SEL) || el); }); });
    }).observe(document.body, {childList:true, subtree:true}); }
  // Called by shell.js on every screen it draws: the "?" on the title, and (guided) the tip for this screen.
  function decorate(view, id){
    try { noteUse(hereKey()); } catch(e){}
    queueMicrotask(() => { emoHide(view); emoHide(document.getElementById('topMore')); }); // after the screen and Menu are drawn
    const h1 = view.querySelector('.head h1, .simplehead h1, h1');
    if (h1 && id !== 'home'){ let open = null;
      // fixp3 (p06): named by words inside it (a driver reading the visible text heard only "?")
      const q = h('button',{class:'helpq',type:'button','aria-expanded':'false',title:'Help for this screen',onclick:() => {
        const tops = () => view.querySelectorAll('.teachdone[data-teach="title"]'); // p2 (p07): Expert's tucked intro lines open with it
        if (open){ open.remove(); open = null; q.setAttribute('aria-expanded','false'); tops().forEach(x => { x.hidden = true; }); return; }
        open = explain(id); (h1.closest('.head') || h1).after(open); q.setAttribute('aria-expanded','true'); tops().forEach(x => { x.hidden = false; });
        const hd = open.querySelector('.helphead'); if (hd) hd.focus({preventScroll:true}); }}, h('span',{'aria-hidden':'true'},'?'), h('span',{class:'sr'},'Help for this screen')); // fixp2 (p06): a screen reader goes to it
      h1.append(' ', q); }
    const hs = document.getElementById('helpSel'); if (hs){
      // Until someone picks, the menu says so instead of showing a choice they never made.
      const unset = !chosen(); let o0 = hs.querySelector('option[value=""]');
      if (unset && !o0){ o0 = document.createElement('option'); o0.value = ''; o0.disabled = true; o0.textContent = 'Not chosen yet'; hs.prepend(o0); }
      if (!unset && o0) o0.remove();
      hs.value = unset ? '' : mode(); if (!hs.dataset.on){ hs.dataset.on = '1'; hs.addEventListener('change', e => setMode(e.target.value)); } }
    if (mode() !== 'new') return;
    if (id === 'home'){ const fo = fadeOffer(); if (fo){ const hd = view.querySelector('.head, h1'); if (hd) hd.after(fo); else view.prepend(fo); } }
    if (A.helpFaded()) return; // used it enough: no first-time tip
    if (A.skills && A.skills.knows(id)) return; // they can already do this job alone (skills.js)
    const p = myPlan(), here = location.hash || '#/home';
    let hit = null;
    // Only today's day or earlier: never a later day's tip (bot playtest round 2: a Day 7 tip on Day 1).
    if (p){ const st = status(p); st.days.some((x, i) => (st.cur < 0 || i <= Math.max(st.cur, st.cal - 1)) && x.left.some(t => { if (t.href && t.href !== '#/home' && (here === t.href || here.startsWith(t.href+'/'))){ hit = {t, i, st}; return true; } return false; })); }
    if (id === 'kiosk' && S().tier !== 'owner') return; // anchor 14 (a11): setting up the store tablet is the owner's job
    // Anchor 14 (a11): Got it is kept for this person (here, and synced to their other devices); older device-wide marks still count
    const k = hit ? p.id+':'+hit.t.id : 'screen:'+id, s0 = seen(), pk = whoKeys()[0] || '', mine = ((S().ramp || {}).tips || {})[pk] || {};
    if (s0[k] || s0[pk+'|'+k] || mine[k]) return;
    const hx = id !== 'home' ? HELP[id] : null, tip = hit ? (hit.t.tip || TIPS[hit.t.href] || hit.t.why) : tipText(hx); if (!tip) return;
    const el = h('aside',{class:'coach',role:'note','aria-label':'Tip'}, h('span',{class:'coachface','aria-hidden':'true'},'💡'),
      h('div',null, h('span',{class:'coachwho'}, hit ? 'Tip · '+hit.st.tr.unit+' '+(hit.i+1)+': '+hit.t.t : 'Tip · first time here'), h('p',null, tip, !hit && hx && hx.href ? [' ', h('a',{href:hx.href}, hx.label || 'Learn more')] : null)),
      h('button',{class:'linkbtn small',type:'button',onclick:() => { const s1 = seen(); s1[pk+'|'+k] = 1; try { localStorage.setItem(TIPKEY, JSON.stringify(s1)); } catch(e){}
        if (pk){ const r = S().ramp = S().ramp || {}, t = (r.tips = r.tips || {}); (t[pk] = t[pk] || {})[k] = 1; A.save(); } el.remove(); }},'Got it'));
    const after = view.querySelector('.crumb, .backhome, .viewbar'); if (after) after.after(el); else view.prepend(el);
  }
  // The first time Today opens on a device with no choice yet: pick how much help, like a game's first menu. One tap.
  // w29 (a11): on a new device the Home card asked before this person's synced pick arrived, and the screen waits for a
  // tap to redraw, so it looked asked again. Once the pick is here, an open "How much help?" card goes away by itself.
  document.addEventListener('ss-sync', () => { try { if (chosen()) document.querySelectorAll('.modeask:not(.modedone)').forEach(c => c.remove()); } catch(e){} });
  function askMode(){
    if (chosen()) return null;
    // w28 (a11): the first tap seemed not to take (the card stayed until a redraw). The card folds to "✓ Show me around" at once.
    const pick = (m, t) => e => { const c = e.currentTarget.closest('.modeask'); if (c){ c.className = 'card modeask modedone'; c.replaceChildren(h('p',{role:'status'}, h('b',null,'✓ '+t))); } setMode(m); };
    return h('section',{class:'card modeask','aria-label':'How much help do you want?'}, h('h2',null,'How much help would you like?'),
      h('p',{class:'small muted'},'You can change this any time in the menu at the top.'),
      h('div',{class:'grid g2'},
        h('button',{class:'hocard',type:'button',onclick:pick('new', 'Show me around')}, h('span',{class:'ic','aria-hidden':'true'},'🌱'), h('b',null,'Show me around'), h('span',{class:'small'},'A tip the first time each screen opens, and one clear next step.')),
        h('button',{class:'hocard',type:'button',onclick:pick('expert', 'I know my way (Expert: less help)')}, h('span',{class:'ic','aria-hidden':'true'},'🧭'), h('b',null,'I know my way (Expert: less help)'), h('span',{class:'small'},'No tips, shorter screens, Pin to Today. The "?" next to any title explains that screen when you want it.'))));
  }
  // The starting area: while someone is on their plan, Today shows only the tools their plan has reached so far
  // (a game's first island before the world opens). Everything is one tap away under "Show the whole app".
  const FULLKEY = 'shop-steady-fullapp';
  const full = () => { try { return localStorage.getItem(FULLKEY) === '1'; } catch(e){ return false; } };
  function reached(p){ const st = status(p), upto = st.finished ? st.days.length - 1 : st.cur, out = [], fresh = new Set();
    st.days.slice(0, upto + 1).forEach((x, i) => x.ts.forEach(t => { const v = (t.href.match(/^#\/([a-z]+)/) || [])[1]; if (v && v !== 'home' && !out.includes(v)){ out.push(v); if (i === upto && upto > 0) fresh.add(v); } }));
    return {st, views:out, fresh}; }
  function focus(v){
    const p = myPlan(); if (!p || full() || mode() === 'expert') return false; const {st, views, fresh} = reached(p); if (st.finished) return false;
    const tiles = views.filter(k => A.VIEWS[k] && A.viewOn(k)).map(k => h('a',{class:'tile',href:'#/'+k}, h('span',{class:'ic','aria-hidden':'true'}, A.VIEWS[k].ic), h('b',null, A.VIEWS[k].t), fresh.has(k) ? h('span',{class:'chip newchip'},'New') : null));
    v.append(h('section',{class:'areagroup','aria-label':'Your tools so far'}, h('h2',null,'Your tools so far'),
      h('p',{class:'small muted'}, 'More open up as your plan goes. Nothing is locked: '),
      h('div',{class:'grid g3 tiles'}, tiles),
      h('button',{class:'linkbtn small',type:'button',onclick:() => { try { localStorage.setItem(FULLKEY,'1'); } catch(e){} A.route(); }},'Show the whole app')));
    return true;
  }
  // Front desk: which big buttons wait in "More" until the plan reaches them.
  const DESK_DAY = {checklists:0, till:0, training:0, ask:0, teamvoice:0, schedule:0, jot:0, pickup:1, checkin:1, custvoice:1, out:1, quests:2};
  function simpleLater(){
    const p = myPlan(); if (!p || full() || mode() === 'expert') return null; const st = status(p); if (st.finished || p.track !== 'staff') return null;
    return new Set(Object.keys(DESK_DAY).filter(k => DESK_DAY[k] > st.cur));
  }
  const focusing = () => { const p = myPlan(); return !!(p && !full() && mode() !== 'expert' && !status(p).finished); };
  const showAll = () => { try { localStorage.setItem(FULLKEY,'1'); } catch(e){} A.route(); };
  // End of a day: what you can now do, and what's next. Shown once, on the day it was finished.
  function recap(){
    const p = myPlan(); if (!p) return null; const st = status(p); p.recap = p.recap || {};
    const today = isoDay(new Date());
    const i = st.days.findIndex((x, k) => !x.left.length && !p.recap[k] && x.ts.some(t => (p.done[t.id] || '').slice(0,10) === today) );
    if (i < 0) return null; const x = st.days[i], nx = st.days[i+1];
    return h('section',{class:'card recap','aria-label':st.tr.unit+' '+(i+1)+' done'},
      h('h2',null,'🎉 '+st.tr.unit+' '+(i+1)+' done: '+x.d.t),
      h('p',{class:'small'}, 'You can now: '+x.ts.map(t => t.t.replace(/^(Read|Take|Pass|Look at|See|Learn) (the )?/i,'').replace(/^./, c => c.toLowerCase())).join(' · ')),
      nx ? h('p',{class:'small muted'}, 'Next up: '+nx.d.t+'. Start now, or come back tomorrow.') : null,
      h('div',{class:'row'}, h('button',{class:'btn quiet sm',type:'button',onclick:() => { p.recap[i] = today; A.save(); A.route(); }},'Nice')));
  }

  // Front desk tile badge: how far along their plan is.
  A.badges.ramp = () => { const p = myPlan(); if (!p) return null; const st = status(p); return st.finished ? null : {t:st.tr.unit+' '+(st.cur+1)+' of '+st.days.length, hot:true}; };

  // p2 (p07): Expert's own changes (tucked help, Pin to Today, keys) only once the person picked it, never for "not chosen yet"
  A.expertOn = () => chosen() && mode() === 'expert';
  A.helpChosen = chosen; // fixp3 (p07): Ask says "Not chosen yet" like the Help menu
  // Pinned tiles ("Your shortcuts" on Today), kept with the help choice: ramp.pins[<the same person keys>] = [screen ids]
  A.myPins = () => { const all = (S().ramp || {}).pins || {}, k = whoKeys().find(x => x && Array.isArray(all[x])); return k ? all[k].slice() : []; };
  A.setPins = list => { const s = S(); s.ramp = s.ramp || {}; const all = (s.ramp.pins = s.ramp.pins || {}); whoKeys().forEach(k => { if (k) all[k] = list.slice(0, 12); }); A.save(); };
  A.helpLevel = mode; A.setHelpLevel = setMode; // guides.js reads this: full steps (new) or a short checklist (expert)
  window.SSRamp = {firstWeek, fadeOffer, FADE_AT, TRACKS, plans, add, myPlan, status, nextUp, card, mark, visit, focus, focusing, simpleLater, showAll, recap, decorate, explain, mode, setMode, askMode, tick, helpLines:() => Object.fromEntries(Object.entries(HELP).map(([k, x]) => [k, typeof x === 'function' ? x() : x]))};
  A.register({id:'handover', views:{ramp:{t:'First days', ic:'🧭', render:rampView, area:'home', group:'Start here'}}});
})();
