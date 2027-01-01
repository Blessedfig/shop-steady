// Business plan (#/bizplan, print #/bizplanprint) and Your building (#/building). Christian, Dec 20 2026: "a damn good
// business plan ... for an angel investor and a loan, that we can keep as a master one", and "a section in the app that
// goes over this building ... what's needed for it ... What are they looking for?"
//
// One owner screen that teaches the plan while it fills it in:
//   - pick the reader (a loan, an investor, the master copy); "What they look for" and the sections follow the pick
//   - each section: what goes in it, why (New mode open, Expert mode behind "Explain this"), what that reader looks for,
//     the short answers (fixed fields), and gray "From your app" lines filled from the books (A.capital.storeNumbers, the
//     same numbers Get loan-ready and the lender package use), store facts and Your building
//   - a 3-year projection (first year by month) that keeps coverage in view, and an investor-deal cost next to a loan
//   - print: the version for the reader picked, blanks marked "to follow"
// Storage: state.bizplan and state.building (and state.loanready) are owner-only shared areas in sync.js since
// Dec 20 (round 54: owners lost their plan on a new device); until household.sql of Dec 20 runs they stay on this device. The nine short-plan answers live in state.loanready[site].plan, shared with Get loan-ready (data rule:
// one home per answer). Own or rent lives in store facts (building.ownership).
(function(){
  'use strict';
  const W = typeof window !== 'undefined' ? window : globalThis;
  const D = () => W.SSBizPlanData;
  const r2 = n => Math.round(n * 100) / 100;
  const isNum = x => x != null && x !== '' && isFinite(+x);

  // ---------- pure math (tests/bizplan-test.js) ----------
  // Three years ahead from a base year. base: {sales, cogs, profit, interest, dep, debtYear}. o: {g:[3 growth %], extra:[3 new
  // yearly costs], infl: % yearly rise in running costs, loanYear: new loan payments a year}. Cost of goods keeps its share of sales.
  function project(base, o){
    o = o || {}; const g = o.g || [0, 0, 0], extra = o.extra || [0, 0, 0], infl = (+o.infl || 0) / 100;
    const sales0 = +base.sales || 0, cogsPct = sales0 ? (+base.cogs || 0) / sales0 : 0, fixed0 = sales0 - (+base.cogs || 0) - (+base.profit || 0);
    const out = []; let s = sales0;
    for (let i = 0; i < 3; i++){
      s = s * (1 + (+g[i] || 0) / 100);
      const cogs = s * cogsPct, opex = fixed0 * Math.pow(1 + infl, i + 1) + (+extra[i] || 0), profit = s - cogs - opex;
      const cf = profit + (+base.interest || 0) + (+base.dep || 0), ds = (+base.debtYear || 0) + (+o.loanYear || 0);
      out.push({y:i + 1, sales:r2(s), cogs:r2(cogs), gp:r2(s - cogs), opex:r2(opex), profit:r2(profit), cf:r2(cf), ds:r2(ds), dscr:ds > 0 ? cf / ds : null});
    }
    return out;
  }
  // The first projected year by month, shaped like last year's months (equal months when there's no full year to copy).
  function byMonth(yearSales, months){
    const got = (months || []).map(m => m && m.sales != null ? +m.sales : null), tot = got.reduce((a, x) => a + (x || 0), 0);
    const full = got.length === 12 && got.every(x => x != null) && tot > 0;
    return Array.from({length:12}, (_, i) => r2(yearSales * (full ? got[i] / tot : 1 / 12)));
  }
  // Yearly rate for money in now and payments later (monthly). Bisection on the monthly rate.
  function irr(amount, pays){
    if (!(amount > 0) || !pays.length || pays.reduce((a, x) => a + x, 0) <= amount) return 0;
    let lo = 0, hi = 1;
    for (let k = 0; k < 200; k++){ const m = (lo + hi) / 2; let pv = 0, d = 1; for (const p of pays){ d /= 1 + m; pv += p * d; } if (pv > amount) lo = m; else hi = m; }
    return (Math.pow(1 + (lo + hi) / 2, 12) - 1) * 100;
  }
  // A revenue share: pct of monthly sales until multiple x amount is repaid. growth: % a year. Capped at 15 years.
  function revShare(amount, multiple, pct, monthlySales, growth){
    const owe = amount * multiple, pays = []; let paid = 0, s = +monthlySales || 0;
    if (!(amount > 0) || !(pct > 0) || !(s > 0)) return {months:null, owe:r2(owe), apr:null, first:0};
    while (paid < owe - 0.005 && pays.length < 180){ if (pays.length && pays.length % 12 === 0) s *= 1 + (+growth || 0) / 100; const p = Math.min(owe - paid, s * pct / 100); pays.push(p); paid += p; }
    return {months:paid >= owe - 0.005 ? pays.length : null, owe:r2(owe), apr:irr(amount, pays), first:r2(pays[0])};
  }
  // Selling a share: what share x profit costs over `years` (profit growing `growth` % a year). Not a rate: a share has no end.
  function equityCost(sharePct, profit, years, growth){
    let t = 0, p = +profit || 0; for (let i = 0; i < years; i++){ t += Math.max(0, p) * sharePct / 100; p *= 1 + (+growth || 0) / 100; } return r2(t);
  }
  // Building systems: when each is due and what to set aside. rows: [{id, done (year), cost}], sys: D().systems, year: now.
  function reserve(rows, sys, year, repairs){
    const byId = {}; (rows || []).forEach(r => byId[r.id] = r);
    const list = sys.filter(s => s[2][1] > 1).map(([id, t, life]) => {
      const r = byId[id] || {}, done = isNum(r.done) ? +r.done : null, cost = isNum(r.cost) ? +r.cost : null, mid = (life[0] + life[1]) / 2;
      // Round 54 (zv248): a roof marked Poor with a quote and no year was "Nothing dated yet": Poor is due now, dated or not.
      if (done == null) return r.cond === 'poor' ? {id, t, life, done:null, cost, due:year, dueLo:year, left:0, status:'now', monthly:cost == null ? null : r2(cost / 12)}
        : {id, t, life, done:null, cost, status:'unknown', left:null, monthly:null};
      const dueLo = done + life[0], dueMid = Math.round(done + mid), left = dueMid - year;
      const status = r.cond === 'poor' || year >= done + life[1] ? 'now' : year >= dueLo || left <= 3 ? 'soon' : 'later';
      const monthly = cost == null ? null : r2(cost / Math.max(1, status === 'now' ? 1 : left) / 12);
      return {id, t, life, done, cost, due:dueMid, dueLo, left, status, monthly};
    });
    // Other repairs (round 55: a broken lock or a cracked window had nowhere to go): open ones only; a past year stays due now.
    (repairs || []).filter(x => !x.done && String(x.t || '').trim()).forEach(x => {
      const due = isNum(x.year) ? +x.year : year, left = Math.max(0, due - year), cost = isNum(x.cost) ? +x.cost : null, status = left === 0 ? 'now' : left <= 3 ? 'soon' : 'later';
      list.push({id:x.id, t:String(x.t).trim(), extra:true, urgent:!!x.urgent, done:null, cost, due, dueLo:due, left, status, monthly:cost == null ? null : r2(cost / Math.max(1, left) / 12)});
    });
    const order = {now:0, soon:1, later:2, unknown:3};
    list.sort((a, b) => order[a.status] - order[b.status] || (a.due || 9e9) - (b.due || 9e9));
    return {list, monthly:r2(list.reduce((a, x) => a + (x.monthly || 0), 0)), unknown:list.filter(x => x.status === 'unknown').length, unpriced:list.filter(x => x.extra && x.cost == null).length,
      systems:list.filter(x => !x.extra).length};
  }
  // Which fields a reader needs filled, and how many are.
  function needed(aud, sections, get){
    const f = sections.filter(s => s.aud.includes(aud)).flatMap(s => s.fields.filter(x => (!x.aud || x.aud.includes(aud)) && (x.need || (x.needFor || []).includes(aud))).map(x => ({s, x})));
    const done = f.filter(o => String(get(o.x) || '').trim());
    return {total:f.length, done:done.length, missing:f.filter(o => !String(get(o.x) || '').trim())};
  }
  // A hire: the new costs by year with and without it (it starts in year `from`), and the extra monthly sales that pay for it.
  function withHire(extra, hire, from){ return [0, 1, 2].map(i => (+(extra || [])[i] || 0) + (hire > 0 && i + 1 >= (from || 1) ? +hire : 0)); }
  const hireSales = (hire, margin) => hire > 0 && margin > 0 ? r2(hire / 12 / margin) : null;
  const PURE = {project, byMonth, irr, revShare, equityCost, reserve, needed, withHire, hireSales};
  if (!W.SSApp || !W.document){ W.SSBizPlan = PURE; if (typeof module !== 'undefined') module.exports = PURE; return; }

  // ---------- the screens ----------
  const A = W.SSApp, {h} = A;
  // kinds: the grey examples in the plan boxes (Business plan and Get loan-ready) for a store that isn't a bookstore.
  // Made up, no real store and no figure to lean on. An id with no example here shows none when the shared one is about books.
  const EG = {
    cafe:{ask:'We are asking for $25,000 over 5 years for a second espresso machine and a pastry case. It pays back from faster mornings: about $1,400 a month in gross profit against a $522 payment.',
      whynow:'The morning line turns people away: we count about 15 walk-outs a week.', biz:'A coffee shop on Main Street since 2022, one owner: espresso, breakfast and bagged beans.',
      mission:'A warm room where people in a small town can sit down, eat something good and be known by name.', legal:'Sample Coffee LLC, single-member, owned 100% by the founder.',
      lines:'Drinks 60% of sales, food 30%, beans and mugs 10%. What each keeps after its cost: from your recipes.', edge:'The same drink every time, baked here each morning, and we know our regulars.',
      customers:'Commuters before 9, families on weekends, and a few offices that order trays.', competition:'The nearest coffee shop is 4 miles away; the gas station sells brewed coffee only.',
      marketing:'Photos of the day\'s bake, a rewards card and trays for local offices, about $150 a month.', keep:'Rewards card, a drink of the month, names on cups.',
      ops:'Card reader and register; roaster and dairy deliver weekly; written opening and closing lists; temperatures logged twice a day.', team:'Owner runs the bar and the ordering, 4 years in food; a part-time baker; free SBDC advice each year.',
      bplan:'Roof in 2028 from savings; finish the back room as more seating this spring.', use:'Espresso machine $12,000; pastry case $5,000; wiring $2,000; cushion $6,000.',
      risks:'If a machine fails, the old one is the backup; the payment is under 10% of a slow month\'s sales.'},
    cleaning:{ask:'We are asking for $25,000 over 5 years for a van and a second crew\'s equipment. It pays back from about 8 more homes: about $1,400 a month after pay and supplies against a $522 payment.',
      whynow:'We have a waiting list for weekday mornings and turn away office work.', biz:'A home and office cleaning company since 2022, one owner and two part-time cleaners.',
      mission:'Homes people are glad to come back to, cleaned by someone they trust with a key.', legal:'Sample Cleaning LLC, single-member, owned 100% by the founder.', goal3:'Two full crews, 60 regular homes, and the owner out of the daily cleaning.',
      lines:'Regular homes 70% of sales, one-time cleans 20%, offices 10%. What each keeps after pay and supplies.', edge:'The same cleaner each visit, photos when we finish, insured and bonded.',
      customers:'Working families every two weeks, older couples monthly, three small offices weekly.', competition:'Two national franchises and many people on their own; we answer the same day and bring the same crew.',
      marketing:'Google reviews, a thank-you for each referral, yard signs, about $150 a month.', keep:'The same day and crew each time, a check-in after the first visit, easy rescheduling.',
      ops:'Jobs on the calendar; a checklist for each house; keys in a locked box with numbered tags; supplies restocked each Friday.', team:'Owner runs scheduling and quality, 4 years cleaning; one crew lead; free SBDC advice each year.',
      backup:'The crew lead has the schedule and the key list; the hand-over plan names who steps in.', place:'Run from a home office with a storage unit; jobs within 20 minutes.', bplan:'No building. A bigger storage unit when the second crew starts.',
      use:'Used van $16,000; two vacuums and a carpet machine $4,000; insurance $2,000; cushion $3,000.', ownin:'$5,000 cash from savings plus $4,000 of equipment already owned.',
      assume:'Sales +8% next year from the second crew, then +5%; one more part-time cleaner from year 2.', risks:'If a customer stops, the waiting list fills the day; the payment is under 10% of a slow month\'s sales.'},
    games:{ask:'We are asking for $25,000 over 5 years for play tables and a deeper board game wall. It pays back from event nights and the sales they bring: about $1,400 a month in gross profit against a $522 payment.',
      whynow:'Friday events are full and we turn players away for lack of seats.', biz:'A game and hobby shop on Main Street since 2022, one owner: cards, board games, minis and paints, with play tables.',
      mission:'A friendly table in a small town where anyone can learn a game and find people to play with.', legal:'Sample Games LLC, single-member, owned 100% by the founder.',
      lines:'Cards 50% of sales, board games 25%, minis and paints 15%, events and snacks 10%. What each keeps after cost.', edge:'Tables to play at, staff who teach the game, and preorders held by name.',
      customers:'Regulars who come for a weekly event, families near the holidays, and parents buying gifts.', competition:'The nearest game shop is 45 minutes away; big-box stores have no tables and no one to teach.',
      marketing:'A Discord for players, event posts weekly, school game nights, about $150 a month.', keep:'Weekly events, preorders, store credit for prizes.',
      ops:'Register, two distributors and direct accounts; written opening and closing lists; an events calendar.', team:'Owner runs buying and events, 4 years in retail; a part-time judge; free SBDC advice each year.',
      bplan:'Roof in 2028 from savings; finish the back room as more play space this spring.', use:'Tables and chairs $4,000; opening stock $17,000; signs $1,000; cushion $3,000.',
      risks:'If one game slows, we order less of it and run events for another; the payment is under 10% of a slow month\'s sales.'}};
  A.planEg = x => { if (A.words().isBook) return x.eg; const k = EG[(A.site() || {}).type], id = x.id === 'market' ? 'competition' : x.id;
    return k && k[id] ? k[id] : /book|manga|series|titles|Faire|publishers|clerk|wall/i.test(x.eg || '') ? null : x.eg; };
  const S = () => A.state();
  const save = () => A.save();
  const usd = n => n == null || !isFinite(n) ? '—' : (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toLocaleString('en-US');
  const pct = n => n == null || !isFinite(n) ? '—' : Math.round(n * 1000) / 10 + '%';
  const cov = x => x == null || !isFinite(x) ? '—' : x < 0 ? 'below 0' : x.toFixed(2);
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.sb || A.myRole === 'owner');
  const expert = () => A.helpLevel && A.helpLevel() === 'expert';
  const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter(k => k != null && k !== false));
  // Redraws after an edit run after the event, never inside it: a change fired by blur while the page is swapping screens
  // would otherwise redraw a box that is being removed. The field the person moved to keeps its focus.
  const after = (...fns) => setTimeout(() => { const a = W.document.activeElement, key = a && a.getAttribute && a.getAttribute('aria-label');
    fns.forEach(f => f()); if (key){ const nx = W.document.querySelector('[aria-label="' + key.replace(/"/g, '\\"') + '"]'); if (nx && nx !== a) nx.focus({preventScroll:true}); } }, 0);
  const site = () => S().site;
  const whereKept = () => A.plansShared ? 'Saved to your login, owner only: it opens on your other devices, and managers and staff never see it.' : 'Stays on this device for now. Once the Dec 20 setup file has run, it follows your login (owner only).';
  const BP = () => { const s = S(); s.bizplan = s.bizplan || {}; const m = s.bizplan[site()] = s.bizplan[site()] || {};
    m.f = m.f || {}; m.ticks = m.ticks || {}; m.path = m.path || {}; m.proj = m.proj || {g:[5, 4, 3], extra:[0, 0, 0], infl:3}; m.deal = m.deal || {kind:'rev', multiple:1.5, pct:5, share:20, rate:8, years:5}; m.aud = m.aud || 'master'; return m; };
  const BLD = () => { const s = S(); s.building = s.building || {}; const m = s.building[site()] = s.building[site()] || {}; m.sys = m.sys || {}; m.ticks = m.ticks || {}; return m; };
  // Get loan-ready's own home for the nine short answers and the loan (same object capital.js keeps).
  const LRM = () => { if (A.capital && A.capital.LR) return A.capital.LR(); const s = S(); s.loanready = s.loanready || {}; const m = s.loanready[site()] = s.loanready[site()] || {}; m.plan = m.plan || {}; m.over = m.over || {}; m.pfs = m.pfs || {}; return m; };
  const getF = x => x.lr ? LRM().plan[x.lr] : BP().f[x.id];
  // Papers: one mark shared with Get loan-ready's "What to gather" (round 55), stored there; other lines keep their own tick.
  const paperKey = t => (window.SSCapitalData && window.SSCapitalData.paperKey) ? window.SSCapitalData.paperKey(t) : null;
  const paperOn = t => { const pk = paperKey(t); return pk && A.capital && A.capital.hasPaper ? A.capital.hasPaper(LRM(), pk) : !!BP().ticks[t]; };
  const setF = (x, v) => { if (x.lr) LRM().plan[x.lr] = v; else BP().f[x.id] = v; BP().updated = A.isoDay(new Date()); save(); };
  const fact = k => A.facts && A.facts.get ? A.facts.get(k) : undefined;
  const factHas = k => A.facts && A.facts.has ? A.facts.has(k) : false;
  const factShow = k => { const v = fact(k); return A.facts && A.facts.show && v != null ? A.facts.show(k, v) : null; };
  const srcChip = id => { const s = D().src[id]; return s ? h('a', {class:'chip ' + (['official','research'].includes(s[4]) ? 'calm' : 'grey'), href:s[2], target:'_blank', rel:'noopener', title:s[1]}, D().grade[s[4]] || s[4]) : null; };
  const chips = ids => h('span', {class:'sec-chips'}, ...(ids || []).map(srcChip).filter(Boolean));
  const yearNow = () => new Date().getFullYear();

  // The store's numbers: the same ones Get loan-ready and the lender package use.
  async function numbers(){
    let N = {};
    const lr = LRM();
    try { if (A.capital && A.capital.storeNumbers) N = await A.capital.storeNumbers(lr.year); } catch (e){ N = {}; }
    const o = lr.over || {}, val = (k, d) => isNum(o[k]) ? +o[k] : d;
    const sales = val('sales', N.sales), cogs = val('cogs', N.cogs), profit = val('profit', N.profit);
    let debtYear = isNum(o.debtYear) ? +o.debtYear : 0;
    if (!isNum(o.debtYear) && A.capital && A.capital.debtYear) (N.loans || []).forEach(x => { try { debtYear += A.capital.debtYear(x, lr, sales); } catch (e){} });
    debtYear += +o.otherDebtYear || 0;
    // only what the owner set on Get loan-ready, never the starting slider values (wave 8, zv320 #1)
    const ak = A.capital && A.capital.asked ? A.capital.asked(lr) : lr;
    const amount = isNum(ak.amount) ? +ak.amount : null, rate = isNum(ak.rate) ? +ak.rate : null, years = isNum(ak.years) ? +ak.years : null;
    const pay = amount && rate != null && years && A.capital && A.capital.pmt ? A.capital.pmt(amount, rate, years) : null;
    return {N, sales, cogs, profit, interest:val('interest', N.interest || 0), dep:val('dep', N.dep || 0), debtYear:r2(debtYear), amount, rate, years, pay,
      purpose:((A.capital && A.capital.purposes) || []).find(p => p[0] === ak.purpose), typed:['sales','cogs','profit'].some(k => isNum(o[k])), src:N.src || null,
      months:N.c ? N.c.months : null, now:N.now || null, loans:N.loans || []};
  }
  const yearsOpen = () => { const y = fact('business.year_started'); return isNum(y) ? Math.max(0, yearNow() - +y) : null; };

  // "From your app" lines for each section: [text, link] pairs. Each comes from one home; the link goes there to fix it.
  function auto(key, n, aud){
    const out = [], add = (t, href, lab) => out.push({t, href, lab});
    const b = BLD(), r = reserve(Object.entries(b.sys).map(([id, x]) => Object.assign({id}, x)), D().systems, yearNow(), b.repairs);
    if (key === 'headline'){
      if (n.sales != null) add('Sales ' + usd(n.sales) + (n.cogs != null && n.sales ? ', gross margin ' + pct(1 - n.cogs / n.sales) : '') + (n.profit != null ? ', profit ' + usd(n.profit) : '') + (n.src ? ' (' + n.src + ')' : n.typed ? ' (typed on Get loan-ready)' : ''), '#/books', 'Tax year');
      else add('No sales numbers yet. Fill Tax year, or type them under Your numbers on Get loan-ready.', '#/loanready', 'Get loan-ready');
      if (n.amount && aud !== 'master') add('Asking ' + usd(n.amount) + (n.purpose ? ' for ' + n.purpose[1].toLowerCase() : '') + (n.pay ? ', ' + usd(n.pay) + ' a month over ' + n.years + ' years' : ''), '#/loanready', 'Change the loan');
    }
    if (key === 'identity'){
      const nm = (A.site() || {}).name, st = fact('business.store_type'), city = fact('business.city'), state = fact('business.state'), yo = yearsOpen();
      add([nm, st].filter(Boolean).join(': ') || 'Name the store in Store facts.', '#/facts', 'Store facts');
      if (city || state) add('In ' + [city, state].filter(Boolean).join(', ') + (fact('business.downtown') === 'yes' ? ', downtown' : ''), '#/facts', 'Store facts');
      add(yo != null ? 'Open ' + (yo === 0 ? 'less than a year' : yo + (yo === 1 ? ' year' : ' years')) + ' (since ' + fact('business.year_started') + ')' : 'Year you started: not filled in yet', '#/facts', 'Store facts');
    }
    if (key === 'margin' && n.sales && n.cogs != null){
      add('Gross margin from your books: ' + pct(1 - n.cogs / n.sales) + (A.words().isBook ? '. A typical independent bookstore keeps about 46.6% (ABA, 2018 data).' : '. How you compare shows figures for your kind of store where there are checked ones.'), '#/compare', 'How you compare');
    }
    if (key === 'compare') add('How you compare sets your numbers next to stores like yours, with sources: use one line of it here.', '#/compare', 'How you compare');
    if (key === 'ops'){
      const hrs = factShow('hours.week'), op = fact('routines.open'), cl = fact('routines.close'), v = fact('vendors.list');
      if (hrs && hrs !== '—') add('Open ' + hrs, '#/facts', 'Store facts');
      if (op || cl) add('Written routines: opening ' + (op || 0) + ' steps, closing ' + (cl || 0) + ' steps', '#/checklists', 'Checklists');
      if (v) add(v + ' active vendors on file', '#/vendors', 'Vendors');
    }
    if (key === 'people'){ const t = fact('people.team'); add(t ? t + (t === 1 ? ' person' : ' people') + ' on the team' : 'No team listed yet', '#/team', 'Team'); add('Hand-over plan: who steps in, and where everything is', '#/handover', 'Hand-over'); }
    if (key === 'building'){
      const own = fact('building.ownership'), sq = factShow('building.total_sqft');
      add(own === 'own' ? 'You own the building' : own === 'rent' ? 'You rent the space' + (isNum(b.rent) ? ', ' + usd(+b.rent) + ' a month' : '') + (b.leaseEnd ? ', lease to ' + A.fmtDate(b.leaseEnd) : '') : 'Own or rent: not filled in yet', '#/building', 'Your building');
      if (sq && sq !== '—') add('Size: ' + sq + (isNum(b.built) ? ', built about ' + b.built : '') + (isNum(b.units) && +b.units ? ', ' + b.units + ' rental ' + (+b.units === 1 ? 'unit' : 'units') + ' upstairs' : ''), '#/facts/rooms', 'Rooms');
      const due = r.list.filter(x => x.status === 'now' || x.status === 'soon');
      if (due.length) add('Coming due: ' + due.slice(0, 3).map(x => x.t.toLowerCase() + (x.status === 'now' ? ' (now' + (x.cost != null ? ', about ' + usd(x.cost) : '') + ')' : ' (about ' + x.due + ')')).join(', ') + (r.monthly ? '. Set aside ' + usd(r.monthly) + ' a month for all of it.' : ''), '#/building', 'Your building');
      else if (r.unknown === r.systems) add('The big systems (roof, heat, water heater...) aren\'t dated yet', '#/building', 'Your building');
      if (b.notes && String(b.notes).trim()) add('Notes: ' + String(b.notes).trim().slice(0, 400), '#/building', 'Your building');
      if (own === 'own' && isNum(b.value)) add('Worth about ' + usd(+b.value) + (isNum(b.owed) ? ', ' + usd(+b.owed) + ' owed on it' : ''), '#/building', 'Your building');
    }
    if (key === 'loan'){
      if (n.amount) add('From Get loan-ready: ' + usd(n.amount) + (n.purpose ? ' for ' + n.purpose[1].toLowerCase() : '') + ' at ' + n.rate + '% for ' + n.years + ' years: ' + usd(n.pay) + ' a month', '#/loanready', 'Change the loan');
      else add('Set the amount and what it\'s for on Get loan-ready.', '#/loanready', 'Get loan-ready');
    }
    if (key === 'history'){
      if (n.sales != null) add((n.typed ? 'Your figures (typed on Get loan-ready)' : 'Last full year') + ': sales ' + usd(n.sales) + ', cost of goods ' + usd(n.cogs) + ', profit ' + usd(n.profit) + '. Existing loan payments ' + usd(n.debtYear) + ' a year.', '#/books', 'Tax year');
      if (!n.typed && n.now && n.now.months && n.src && !/so far/.test(n.src)) { const m = n.now.months.filter(x => x.sales != null).length; if (m) add('This year so far (' + m + ' months): sales ' + usd(n.now.salesTotal) + ', profit ' + usd(n.now.profit), '#/books', 'Tax year'); }
    }
    if (key === 'stress' && n.sales && n.profit != null){
      const ds = n.debtYear + (n.pay ? n.pay * 12 : 0), mg = n.cogs != null ? 1 - n.cogs / n.sales : 0.45, cf = n.profit + n.interest + n.dep;
      // w23 (a02): income tax (or owner draws, when more) comes off first, as on Get loan-ready
      const out = p => (A.capital && A.capital.cashOut ? A.capital.cashOut(n.N, p, LRM()) : 0), low = n.profit - n.sales * 0.15 * mg;
      if (ds > 0) add('If sales fell 15%, coverage would be ' + cov((cf - n.sales * 0.15 * mg - out(low)) / ds) + ' (now ' + cov((cf - out(n.profit)) / ds) + '), after income tax.', '#/loanready', 'Get loan-ready');
    }
    return out;
  }
  const autoBox = items => items.length ? h('ul', {class:'bp-auto small'}, ...items.map(a => h('li', null, h('span', {class:'muted'}, '↳ '), a.t, a.href ? h('span', null, ' · ', h('a', {href:a.href}, a.lab || 'Fix it')) : null))) : null;

  function head(v, t, lede){ v.append(A.head('Money · ' + ((A.site() || {}).name || ''), t, lede)); }

  // ---------- #/bizplan ----------
  async function view(v){
    head(v, 'Business plan', 'One plan, kept current, printed for a loan, an investor or yourself. The app fills what it knows from your books, facts and building; you write the short answers.');
    if (!isOwner()){ v.append(h('div', {class:'card'}, h('p', null, 'The business plan is for the owner: it reads the books and holds the owner\'s plans.'))); return; }
    const m = BP(), wait = h('p', {class:'small muted'}, 'Reading your books…'); v.append(wait);
    const n = await numbers(); wait.remove();
    const top = h('div', {class:'card', id:'bp-aud'}), list = h('div', {id:'bp-sections'});
    v.append(h('p', {class:'small muted'}, whereKept() + ' The short answers are shared with Get loan-ready, so you never write them twice.'), pathCard(m), top, list);

    function drawTop(){
      const a = D().aud[m.aud], need = needed(m.aud, D().sections, getF);
      const pick = h('div', {class:'row bp-pick', role:'radiogroup', 'aria-label':'Who the plan is for'}, ...Object.entries(D().aud).map(([k, x]) => {
        const b = h('button', {type:'button', class:'btn' + (k === m.aud ? '' : ' ghost'), role:'radio', 'aria-checked':String(k === m.aud)}, x.ic + ' ' + x.t);
        b.onclick = () => { m.aud = k; save(); drawTop(); drawList(); }; return b; }));
      const next = need.missing.slice(0, 3);
      fill(top, h('h2', null, 'Who is it for?'), pick,
        h('p', {class:'small'}, h('b', null, a.who + '. '), a.reads),
        h('details', {class:'bp-wants', open:!expert()}, h('summary', null, h('b', null, 'What they look for')), h('ul', null, ...a.wants.map(w => h('li', null, w))), chips(a.src)),
        a.honest ? h('div', {class:'bp-honest'}, h('b', null, 'Honest fit: '), a.honest, ' ', h('a', {href:'#/lesson/investorfit'}, 'Read the lesson')) : null,
        h('div', {class:'bp-ready'}, h('div', {class:'lr-gauge', role:'img', 'aria-label':need.done + ' of ' + need.total + ' answers written'}, h('span', {class:'lr-g-strong', style:'width:' + Math.round(need.done / Math.max(1, need.total) * 100) + '%'})),
          h('p', {class:'small'}, need.done + ' of ' + need.total + ' answers this version needs' + (m.updated ? ' · last changed ' + A.fmtDate(m.updated) : '')),
          next.length ? h('p', {class:'small'}, h('b', null, 'Do this next: '), ...next.map((o, i) => h('span', null, i ? ', ' : '', h('a', {href:'#bp-' + o.s.id, onclick:e => { e.preventDefault(); openSec(o.s.id); }}, o.x.t)))) : h('p', {class:'small'}, '✓ Every answer this version needs is written. ', h('a', {href:'#/bizplanprint'}, 'Print it')),
          m.aud === 'master' && m.updated && (Date.now() - new Date(m.updated)) / 864e5 > 90 ? h('p', {class:'small bp-stale'}, 'Over three months since the last change: read it through and update what moved.') : null),
        h('div', {class:'row'}, h('a', {class:'btn', href:'#/bizplanprint'}, 'Print or save as PDF'), h('a', {class:'btn ghost', href:'#/building'}, 'Your building'), h('a', {class:'btn ghost', href:'#/loanready'}, 'Get loan-ready')));
    }
    function openSec(id){ const d = list.querySelector('#bp-' + id); if (d){ d.open = true; d.scrollIntoView({block:'start'}); const t = d.querySelector('textarea'); if (t) t.focus({preventScroll:true}); } }

    function drawList(){
      const secs = D().sections.filter(s => s.aud.includes(m.aud));
      fill(list, ...secs.map(s => section(s)));
    }
    function section(s){
      const fields = s.fields.filter(x => !x.aud || x.aud.includes(m.aud));
      const filled = () => fields.filter(x => String(getF(x) || '').trim()).length;
      const cnt = h('span', {class:'small muted'}, fields.length ? ' · ' + filled() + ' of ' + fields.length : '');
      const look = m.aud === 'master' ? [['A lender', s.look.lender], ['An investor', s.look.investor]] : [[D().aud[m.aud].t, s.look[m.aud]]];
      const explain = [h('p', {class:'small'}, h('b', null, 'What goes here: '), s.what), h('p', {class:'small'}, h('b', null, 'Why: '), A.words && !A.words().isBook ? s.why.replace('the book business', 'your kind of business') : s.why),
        ...look.filter(x => x[1]).map(([w, t]) => h('p', {class:'small bp-look'}, h('b', null, w + ' looks for: '), t))];
      const d = h('details', {class:'card bp-sec', id:'bp-' + s.id},
        h('summary', null, h('h2', {style:'display:inline'}, s.ic + ' ' + s.t), cnt),
        expert() ? h('details', {class:'bp-explain'}, h('summary', {class:'small'}, 'Explain this'), ...explain) : h('div', {class:'bp-explain'}, ...explain),
        autoBox(s.auto.flatMap(k => auto(k, n, m.aud))),
        ...fields.map(x => { const t = h('textarea', {rows:'3', placeholder:A.planEg(x), 'aria-label':x.t}, getF(x) || '');
          t.addEventListener('change', () => { setF(x, t.value); cnt.textContent = ' · ' + filled() + ' of ' + fields.length; after(drawTop); });
          return h('label', {class:'f'}, h('b', null, x.t, x.need || (x.needFor || []).includes(m.aud) ? '' : h('span', {class:'small muted'}, ' (optional)')), h('span', {class:'small muted'}, x.q), t,
            x.lr ? h('span', {class:'small muted'}, 'Also on Get loan-ready\'s short plan.') : null); }),
        s.id === 'financials' ? projCard() : null,
        s.id === 'funding' && m.aud !== 'lender' ? dealCard() : null,
        s.id === 'appendix' ? attachCard() : null);
      return d;
    }

    // ---------- projection ----------
    function projCard(){
      const box = h('div', {class:'bp-proj', id:'bp-proj'}), p = m.proj;
      const base = {sales:n.sales, cogs:n.cogs, profit:n.profit, interest:n.interest, dep:n.dep, debtYear:n.debtYear};
      function draw(){
        if (n.sales == null || n.profit == null){ fill(box, h('p', {class:'small'}, 'The projection starts from last year\'s sales, cost of goods and profit. ', h('a', {href:'#/books'}, 'Fill Tax year'), ' or type them on ', h('a', {href:'#/loanready'}, 'Get loan-ready'), ' (a first-year guess works if you just opened).')); return; }
        const sl = (i) => { const r = h('input', {type:'range', min:'-20', max:'40', step:'1', value:String(p.g[i]), 'aria-label':'Sales growth, year ' + (i + 1)}), o = h('output', null, (p.g[i] > 0 ? '+' : '') + p.g[i] + '%');
          r.addEventListener('input', () => { p.g[i] = +r.value; o.textContent = (p.g[i] > 0 ? '+' : '') + p.g[i] + '%'; tbl(); }); r.addEventListener('change', save);
          return h('label', {class:'f lr-sl'}, 'Year ' + (i + 1) + ' sales: ', o, r); };
        const ex = (i) => { const x = h('input', {type:'number', inputmode:'numeric', min:'0', step:'500', value:p.extra[i] || '', placeholder:'0', class:'lr-in', 'aria-label':'New yearly costs, year ' + (i + 1)});
          x.addEventListener('change', () => { p.extra[i] = Math.max(0, +x.value || 0); save(); after(tbl); }); return h('label', {class:'small lr-numl'}, 'New costs, year ' + (i + 1), x); };
        const inf = h('input', {type:'number', min:'0', max:'15', step:'0.5', value:String(p.infl), class:'lr-nin', 'aria-label':'Running costs rise, % a year'});
        inf.addEventListener('change', () => { p.infl = Math.max(0, Math.min(15, +inf.value || 0)); save(); after(tbl); });
        const hi = h('input', {type:'number', inputmode:'numeric', min:'0', step:'1000', value:p.hire || '', placeholder:'0', class:'lr-in', 'aria-label':'A hire: yearly cost with taxes'});
        hi.addEventListener('change', () => { p.hire = Math.max(0, +hi.value || 0); save(); after(tbl); });
        const hy = h('select', {'aria-label':'The hire starts in'}, ...[1, 2, 3].map(y => h('option', {value:String(y), selected:(p.hireYr || 1) === y}, 'Year ' + y)));
        hy.onchange = () => { p.hireYr = +hy.value; save(); after(tbl); };
        const tb = h('div', {class:'lr-scroll'}), note = h('p', {class:'small', role:'status'});
        function tbl(){
          const opt = x => ({g:p.g, extra:x, infl:p.infl, loanYear:n.pay ? n.pay * 12 : 0});
          const rs = project(base, opt(withHire(p.extra, p.hire, p.hireYr))), m1 = byMonth(rs[0].sales, n.months), no = p.hire > 0 ? project(base, opt(p.extra)) : null;
          fill(tb, h('table', {class:'lr-num bp-ptable'}, h('thead', null, h('tr', null, h('th', null, ''), h('th', null, 'Last year'), ...rs.map(r => h('th', null, 'Year ' + r.y)))),
            h('tbody', null,
              h('tr', null, h('td', null, 'Sales'), h('td', {class:'num'}, usd(n.sales)), ...rs.map(r => h('td', {class:'num'}, usd(r.sales)))),
              h('tr', null, h('td', null, 'Gross profit'), h('td', {class:'num'}, usd(n.sales - (n.cogs || 0))), ...rs.map(r => h('td', {class:'num'}, usd(r.gp)))),
              h('tr', null, h('td', null, 'Running costs'), h('td', {class:'num'}, usd(n.sales - (n.cogs || 0) - n.profit)), ...rs.map(r => h('td', {class:'num'}, usd(r.opex)))),
              h('tr', {class:'sub'}, h('td', null, 'Profit'), h('td', {class:'num'}, usd(n.profit)), ...rs.map(r => h('td', {class:'num'}, usd(r.profit)))),
              h('tr', null, h('td', null, 'Loan payments' + (n.pay ? ' (with the new loan)' : '')), h('td', {class:'num'}, usd(n.debtYear)), ...rs.map(r => h('td', {class:'num'}, usd(r.ds)))),
              h('tr', {class:'sub'}, h('td', null, 'Coverage'), h('td', {class:'num'}, n.debtYear ? cov((n.profit + n.interest + n.dep) / n.debtYear) : '—'), ...rs.map(r => h('td', {class:'num'}, cov(r.dscr)))),
              no ? h('tr', null, h('td', null, 'Coverage without the hire'), h('td', {class:'num'}, ''), ...no.map(r => h('td', {class:'num'}, cov(r.dscr)))) : null))),
            h('details', {class:'small'}, h('summary', null, 'Year 1 by month (shaped like ' + (n.months && n.months.filter(x => x && x.sales != null).length === 12 ? 'last year' : 'equal months: no full year in the books yet') + ')'),
              h('div', {class:'lr-scroll'}, h('table', {class:'lr-num'}, h('tbody', null, ...['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map((mn, i) => h('tr', null, h('td', null, mn), h('td', {class:'num'}, usd(m1[i]))))))));
          const low = rs.filter(r => r.dscr != null && r.dscr < 1.25), neg = rs.find(r => r.profit < 0), big = p.g.some(g => g > 15);
          fill(note, low.length ? '⚠ Coverage under 1.25 in year ' + low.map(r => r.y).join(', ') + '. A lender will ask how; borrow less, longer, or grow first.' : rs.some(r => r.dscr != null) ? '✓ Coverage stays at 1.25 or more in all three years.' : '',
            neg ? ' A loss in year ' + neg.y + ': say why and how it turns.' : '', big ? ' Growth over 15% a year needs a clear reason in "What the projection assumes".' : '',
            p.hire > 0 && n.cogs != null && n.sales ? ' The hire pays for itself once sales run about ' + usd(hireSales(p.hire, 1 - n.cogs / n.sales)) + ' a month above today (its cost ÷ your ' + pct(1 - n.cogs / n.sales) + ' margin). Plan it for when sales get there, and show a lender both coverage lines.' : '');
        }
        fill(box, h('h3', null, 'Your projection'), h('p', {class:'small muted'}, 'From last year\'s books. Cost of goods keeps its share of sales; running costs rise ' + p.infl + '% a year unless you change it. Readers trust a modest, explained guess.'),
          h('div', {class:'grid'}, sl(0), sl(1), sl(2)), h('div', {class:'row'}, ex(0), ex(1), ex(2), h('label', {class:'small lr-numl'}, 'Running costs rise, % a year', inf)),
          h('div', {class:'row'}, h('label', {class:'small lr-numl'}, 'Planning a hire? Yearly cost with taxes', hi), h('label', {class:'small lr-numl'}, 'Starts in', hy)), tb, note);
        tbl();
      }
      draw(); return box;
    }

    // ---------- the investor deal, priced next to a loan ----------
    function dealCard(){
      const box = h('div', {class:'bp-deal', id:'bp-deal'}), dl = m.deal;
      function draw(){
        const amt = n.amount || 25000, msales = n.sales ? n.sales / 12 : null, g = m.proj.g[0] || 0;
        const kinds = [['rev','A share of sales until a set amount is repaid'],['note','A note: fixed payments with interest'],['equity','A share of the business']];
        const sel = h('select', {'aria-label':'Kind of deal'}, ...kinds.map(([k, t]) => h('option', {value:k, selected:dl.kind === k}, t))); sel.onchange = () => { dl.kind = sel.value; save(); after(draw); };
        const num = (k, label, lo, hi, step) => { const i = h('input', {type:'number', min:String(lo), max:String(hi), step:String(step), value:String(dl[k]), class:'lr-nin', 'aria-label':label});
          i.addEventListener('change', () => { dl[k] = Math.max(lo, Math.min(hi, +i.value || lo)); save(); after(draw); }); return h('label', {class:'small lr-numl'}, label, i); };
        const res = [];
        const loanInt = n.pay && n.years ? n.pay * n.years * 12 - amt : null;
        if (dl.kind === 'rev'){
          const r = revShare(amt, dl.multiple, dl.pct, msales, g);
          res.push(msales == null ? 'Needs last year\'s sales to work out.' : r.months == null ? 'At ' + dl.pct + '% of sales it would take over 15 years: raise the share or lower the multiple.' :
            'You pay back ' + usd(r.owe) + ' at about ' + usd(r.first) + ' a month, done in about ' + r.months + ' months: roughly ' + Math.round(r.apr) + '% a year. Slow months pay less, good months more.');
        } else if (dl.kind === 'note'){
          const p = A.capital && A.capital.pmt ? A.capital.pmt(amt, dl.rate, dl.years) : 0;
          res.push(usd(p) + ' a month for ' + dl.years + ' years; ' + usd(p * dl.years * 12 - amt) + ' in interest. Like a loan, without a bank\'s collateral rules; put it in writing.');
        } else {
          const c5 = n.profit != null ? equityCost(dl.share, n.profit, 5, g) : null;
          res.push(n.profit == null ? 'Needs last year\'s profit to work out.' : 'A ' + dl.share + '% share costs about ' + usd(c5) + ' of profit over 5 years at today\'s profit and your year-1 growth, then keeps going, plus ' + dl.share + '% of any sale. It also gives them a say.');
        }
        if (loanInt != null) res.push('Next to the loan on Get loan-ready: ' + usd(loanInt) + ' in interest over ' + n.years + ' years at ' + n.rate + '%.');
        fill(box, h('h3', null, 'Price the deal'), h('p', {class:'small muted'}, 'For ' + usd(amt) + (n.amount ? ' (the amount on Get loan-ready)' : ' (an example: set the amount on Get loan-ready)') + '. Any investment is a securities sale: a lawyer writes the terms. ', chips(['secfam','rbf'])),
          h('label', {class:'f'}, 'Kind of deal', sel),
          h('div', {class:'row'}, ...(dl.kind === 'rev' ? [num('pct', '% of monthly sales', 1, 25, 0.5), num('multiple', 'Repay how many times the money', 1.1, 3, 0.1)] :
            dl.kind === 'note' ? [num('rate', 'Yearly rate %', 0, 30, 0.25), num('years', 'Years', 1, 15, 1)] : [num('share', 'Share of the business %', 1, 90, 1)])),
          h('ul', {class:'small lr-out', role:'status'}, ...res.map(t => h('li', null, t))));
      }
      draw(); return box;
    }

    function attachCard(){
      const box = h('div', {class:'bp-attach'});
      const draw = () => { const items = D().attach.filter(a => a[1].includes(m.aud)), done = items.filter(a => paperOn(a[0])).length;
        fill(box, h('p', {class:'small'}, done + ' of ' + items.length + ' ready'), h('ul', {class:'ticklist'}, ...items.map(([t]) => { const pk = paperKey(t), b = h('input', {type:'checkbox', checked:paperOn(t)});
          b.onchange = () => { m.ticks[t] = b.checked; if (pk){ const lr = LRM(); lr.have = lr.have || {}; lr.have[pk] = b.checked; } save(); after(draw); };
          return h('li', null, h('label', null, b, ' ' + t), pk ? h('span', {class:'small muted'}, ' · also on Get loan-ready\'s list') : null); })),
          h('p', {class:'small muted'}, 'Your lender\'s or lawyer\'s list wins. ', h('a', {href:'#/papers'}, 'Business papers'), ' · ', h('a', {href:'#/loanpack'}, 'Lender package (prints the debt schedule and statements)'))); };
      draw(); return box;
    }

    drawTop(); drawList();
  }

  // The tutorial card: seven steps, ticked by number, each with its lesson and where to do it.
  function pathCard(m){
    const P = D().path, L = (W.SSBasicsData && W.SSBasicsData.lessons) || {};
    const done = () => P.filter((p, i) => m.path[i]).length;
    const cnt = h('span', {class:'small muted'}, ' · ' + done() + ' of ' + P.length + ' done');
    const go = href => href.startsWith('#/') ? href : null;
    return h('details', {class:'card lr-path', open:!expert() && !done()},
      h('summary', null, h('h2', {style:'display:inline'}, 'Write your plan, step by step'), cnt),
      h('ol', {class:'lr-steps'}, ...P.map((p, i) => { const b = h('input', {type:'checkbox', checked:!!m.path[i], 'aria-label':'Done: ' + p.t}); b.onchange = () => { m.path[i] = b.checked; save(); cnt.textContent = ' · ' + done() + ' of ' + P.length + ' done'; };
        const l = P.findIndex(q => q.id === p.id) === i ? L[p.id] : null; // each lesson linked once, at its first step
        return h('li', {class:p.side ? 'side' : ''}, h('div', {class:'row'}, h('label', null, b, ' ', h('b', null, p.t)), l ? h('a', {class:'small', href:'#/lesson/' + p.id}, 'Lesson: ' + l.t) : null),
          h('p', {class:'small'}, p.do, ' ', go(p.go) ? h('a', {href:p.go}, 'Go there') : h('a', {href:p.go, onclick:e => { e.preventDefault(); const t = W.document.querySelector(p.go); if (t){ if (t.tagName === 'DETAILS') t.open = true; t.scrollIntoView({block:'start'}); } }}, 'Show me'))); })));
  }

  // ---------- #/bizplanprint ----------
  async function print(v){
    head(v, 'Business plan', 'Ready to print or save as a PDF.');
    if (!isOwner()){ v.append(h('div', {class:'card'}, h('p', null, 'The business plan is for the owner.'))); return; }
    if (v.firstElementChild) v.firstElementChild.classList.add('noprint');
    const m = BP(), n = await numbers(), a = D().aud[m.aud], name = (A.site() || {}).name || 'The store', today = A.isoDay(new Date());
    const doc = h('div', {class:'lr-pack bp-doc'});
    const pick = h('select', {'aria-label':'Version'}, ...Object.entries(D().aud).map(([k, x]) => h('option', {value:k, selected:k === m.aud}, x.t)));
    pick.onchange = () => { m.aud = pick.value; save(); A.go ? A.go('#/bizplanprint') : (W.location.hash = '#/bizplanprint'); if (!A.go) W.dispatchEvent(new HashChangeEvent('hashchange')); };
    v.append(h('div', {class:'card noprint'}, h('label', {class:'f'}, 'Version', pick), h('p', {class:'small'}, 'Blanks print as "to follow". Attach the papers on the list at the end.'),
      h('div', {class:'row'}, h('button', {class:'btn', type:'button', onclick:() => W.print()}, 'Print or save as PDF'), h('a', {class:'btn ghost', href:'#/bizplan'}, 'Back to the plan'))), doc);
    const todo = t => h('p', {class:'small bp-todo'}, t || 'To follow.');
    const secs = D().sections.filter(s => s.aud.includes(m.aud) && s.id !== 'appendix');
    const T = rows => h('table', null, h('tbody', null, ...rows.filter(Boolean).map(r => h('tr', {class:r[2] || ''}, h('td', null, r[0]), h('td', {class:'num'}, r[1])))));
    const body = secs.map((s, i) => {
      const fields = s.fields.filter(x => !x.aud || x.aud.includes(m.aud)), facts = s.auto.flatMap(k => auto(k, n, m.aud)).filter(x => !/not filled|No sales numbers|Set the amount|aren't dated|Name the store|sets your numbers/.test(x.t));
      const extra = [];
      if (s.id === 'financials' && n.sales != null && n.profit != null){
        const pb = {sales:n.sales, cogs:n.cogs, profit:n.profit, interest:n.interest, dep:n.dep, debtYear:n.debtYear}, po = x => ({g:m.proj.g, extra:x, infl:m.proj.infl, loanYear:n.pay ? n.pay * 12 : 0});
        const rs = project(pb, po(withHire(m.proj.extra, m.proj.hire, m.proj.hireYr))), noH = m.proj.hire > 0 ? project(pb, po(m.proj.extra)) : null;
        extra.push(h('table', null, h('thead', null, h('tr', null, h('th', null, ''), h('th', null, 'Last year'), ...rs.map(r => h('th', null, 'Year ' + r.y)))),
          h('tbody', null, ...[['Sales', n.sales, 'sales'], ['Gross profit', n.sales - (n.cogs || 0), 'gp'], ['Running costs', n.sales - (n.cogs || 0) - n.profit, 'opex'], ['Profit', n.profit, 'profit'], ['Loan payments', n.debtYear, 'ds']].map(([t, last, k]) => h('tr', {class:k === 'profit' ? 'sub' : ''}, h('td', null, t), h('td', {class:'num'}, usd(last)), ...rs.map(r => h('td', {class:'num'}, usd(r[k]))))),
            h('tr', {class:'sub'}, h('td', null, 'Coverage'), h('td', {class:'num'}, n.debtYear ? cov((n.profit + n.interest + n.dep) / n.debtYear) : '—'), ...rs.map(r => h('td', {class:'num'}, cov(r.dscr)))),
            noH ? h('tr', null, h('td', null, 'Coverage without the hire'), h('td', {class:'num'}, ''), ...noH.map(r => h('td', {class:'num'}, cov(r.dscr)))) : null)),
          h('p', {class:'small'}, (m.proj.hire > 0 ? 'Includes a hire costing ' + usd(m.proj.hire) + ' a year from year ' + (m.proj.hireYr || 1) + '. ' : '') + 'Growth: ' + m.proj.g.map((g, j) => 'year ' + (j + 1) + ' ' + (g > 0 ? '+' : '') + g + '%').join(', ') + '; running costs +' + m.proj.infl + '% a year. Source: ' + (n.src || (n.typed ? 'owner\'s figures' : 'owner\'s books')) + '.'));
      }
      if (s.id === 'funding' && n.amount) extra.unshift(T([['Amount', usd(n.amount)], n.purpose ? ['For', n.purpose[1]] : null, m.aud !== 'investor' ? ['Term', n.years + ' years at ' + n.rate + '%'] : null, m.aud !== 'investor' && n.pay ? ['Payment', usd(n.pay) + ' a month'] : null]));
      return h('section', null, h('h2', null, (i + 1) + '. ' + s.t),
        facts.length ? h('ul', {class:'small'}, ...facts.map(x => h('li', null, x.t))) : null, ...extra,
        ...fields.map(x => { const t = String(getF(x) || '').trim(); return h('div', null, fields.length > 1 ? h('h3', null, x.t) : null, t ? h('p', null, t) : todo()); }));
    });
    const att = D().attach.filter(x => x[1].includes(m.aud));
    fill(doc, h('header', {class:'lr-cover'}, h('h1', null, name), h('p', null, 'Business plan' + (m.aud === 'master' ? ' (master copy)' : m.aud === 'lender' ? ' for a loan request' : ' for investors') + ' · ' + A.fmtDate(today)),
        h('p', {class:'small'}, 'Prepared by the owner from the store\'s own books and records. Figures are not audited. ' + (m.aud === 'investor' ? 'This is not an offer to sell securities; any investment will be made only under written terms that meet securities law.' : ''))),
      h('section', null, h('h2', null, 'Contents'), h('ol', {class:'small'}, ...secs.map(s => h('li', null, s.t)), h('li', null, 'Attached papers'))),
      ...body,
      h('section', null, h('h2', null, (secs.length + 1) + '. Attached papers'), h('ul', {class:'small'}, ...att.map(([t]) => h('li', null, (paperOn(t) ? '☑ ' : '☐ ') + t)))),
      h('p', {class:'small muted lr-foot'}, a.t + ' version.')); // Dec 27 (a02): no app name on papers for a bank
  }

  // ---------- #/building ----------
  function building(v){
    v.append(A.head('Grow · ' + ((A.site() || {}).name || ''), 'Your building', 'What your building is, what it costs, what it needs and when, and what a lender or investor will ask about it.'));
    if (!isOwner()){ v.append(h('div', {class:'card'}, h('p', null, 'Your building is for the owner: it holds the building\'s money and repair plans.'))); return; }
    const b = BLD(), yr = yearNow();
    const c1 = h('div', {class:'card', id:'bd-basics'}), c2 = h('div', {class:'card', id:'bd-systems'}), c3 = h('details', {class:'card', id:'bd-upkeep'}), c4 = h('details', {class:'card', id:'bd-lender'}), c5 = h('details', {class:'card', id:'bd-help'});
    v.append(h('p', {class:'small muted'}, whereKept() + ' Your rooms and sizes live in ', h('a', {href:'#/facts/rooms'}, 'Store facts'), '; your layout in ', h('a', {href:'#/space'}, 'Your space'), '.'), c1, c2, c3, c4, c5);
    const inp = (k, label, o) => { o = o || {}; const i = h('input', {type:o.type || 'number', inputmode:o.type ? null : 'numeric', value:b[k] != null ? b[k] : '', placeholder:o.ph || '', class:'lr-in', 'aria-label':label});
      i.addEventListener('change', () => { b[k] = i.value === '' ? null : (o.type ? i.value : +i.value); save(); if (o.redraw) after(o.redraw); }); return h('label', {class:'f'}, label, i, o.help ? h('span', {class:'small muted'}, o.help) : null); };

    function drawBasics(){
      const own = fact('building.ownership') || 'unsure';
      const sel = h('select', {'aria-label':'Own or rent'}, ...[['own','We own it'],['rent','We rent or lease it'],['unsure','Not sure']].map(([k, t]) => h('option', {value:k, selected:own === k}, t)));
      sel.onchange = async () => { try { await A.facts.set('building.ownership', sel.value); } catch (e){ A.toast && A.toast(String(e.message || e)); } after(drawBasics); };
      const sq = factShow('building.total_sqft');
      fill(c1, h('h2', null, 'The basics'), h('label', {class:'f'}, 'Own or rent?', sel, h('span', {class:'small muted'}, 'Saved in store facts, so every screen reads the same answer.')),
        h('p', {class:'small'}, 'Size: ', sq && sq !== '—' ? sq : 'not filled in yet', ' · ', h('a', {href:'#/facts/rooms'}, factHas('building.total_sqft') ? 'Rooms' : 'Add your rooms')),
        h('div', {class:'grid'}, inp('built', 'Year built (about)', {ph:'e.g. 1920'}), inp('floors', 'Floors, basement included', {ph:'e.g. 2'}), inp('units', 'Apartments or other tenants', {ph:'e.g. 2'}),
          ...(own === 'rent' ? [inp('rent', 'Rent, a month', {ph:'e.g. 1200'}), inp('leaseEnd', 'Lease ends', {type:'date'}), h('label', {class:'f'}, 'Who fixes the roof and heat?', (() => { const s = h('select', {'aria-label':'Who fixes the roof and heat'}, ...[['','Pick one'],['landlord','The landlord'],['me','I do (check the lease)'],['split','It depends (read the lease)']].map(([k, t]) => h('option', {value:k, selected:(b.fixes || '') === k}, t))); s.onchange = () => { b.fixes = s.value; save(); }; return s; })())] :
            [inp('value', 'What it\'s worth, about', {ph:'e.g. 150000', help:'An assessment or appraisal; say which in your notes.'}), inp('owed', 'Owed on it', {ph:'e.g. 0'}), inp('mortgage', 'Mortgage payment, a month', {ph:'e.g. 0'})]),
          inp('tax', 'Property tax, a year', {ph:'e.g. 2700'}), inp('ins', 'Building insurance, a year', {ph:'e.g. 1900'}), inp('util', 'Heat, power and water, a year', {ph:'e.g. 4800'})),
        h('label', {class:'f'}, 'Notes (assessment vs appraisal, history, quirks)', (() => { const t = h('textarea', {rows:'2', 'aria-label':'Building notes'}, b.notes || ''); t.onchange = () => { b.notes = t.value; save(); }; return t; })()),
        costLine());
    }
    function costLine(){
      const own = fact('building.ownership'), r = reserve(Object.entries(b.sys).map(([id, x]) => Object.assign({id}, x)), D().systems, yr, b.repairs);
      const parts = [own === 'rent' && isNum(b.rent) ? +b.rent * 12 : 0, own !== 'rent' && isNum(b.mortgage) ? +b.mortgage * 12 : 0, +b.tax || 0, +b.ins || 0, +b.util || 0, r.monthly * 12];
      const tot = parts.reduce((a, x) => a + x, 0);
      return tot ? h('p', {class:'lr-answer'}, h('b', null, 'The building costs about ' + usd(tot / 12) + ' a month'), ' including ' + usd(r.monthly) + ' set aside for repairs coming due.' + (isNum(b.units) && +b.units ? ' Rentals upstairs help carry it: see Your units.' : '')) : null;
    }

    function drawSystems(){
      const r = reserve(Object.entries(b.sys).map(([id, x]) => Object.assign({id}, x)), D().systems, yr, b.repairs);
      const row = ([id, t, life, note]) => { const x = b.sys[id] = b.sys[id] || {};
        const yrIn = h('input', {type:'number', min:'1850', max:String(yr), value:x.done != null ? x.done : '', placeholder:'Year', class:'lr-nin', 'aria-label':t + ': year last done'});
        yrIn.addEventListener('change', () => { const v2 = yrIn.value === '' ? null : Math.max(1850, Math.min(yr, Math.round(+yrIn.value))); x.done = v2; save(); after(drawSystems, drawBasics); });
        const cost = h('input', {type:'number', min:'0', step:'100', value:x.cost != null ? x.cost : '', placeholder:'$', class:'lr-nin', 'aria-label':t + ': cost to replace'});
        cost.addEventListener('change', () => { x.cost = cost.value === '' ? null : Math.max(0, +cost.value); save(); after(drawSystems, drawBasics); });
        const cond = h('select', {'aria-label':t + ': condition'}, ...[['','Condition?'],['good','Good'],['fair','Fair'],['poor','Poor'],['unknown','Don\'t know']].map(([k, tt]) => h('option', {value:k, selected:(x.cond || '') === k}, tt)));
        cond.onchange = () => { x.cond = cond.value; save(); after(drawSystems); };
        const lifeTxt = life[1] <= 1 ? 'yearly inspection' : life[1] === 0 ? '' : life[0] === life[1] ? life[0] + ' years' : life[0] + ' to ' + life[1] + ' years';
        const it = r.list.find(z => z.id === id);
        const tag = !it ? null : it.status === 'now' ? h('span', {class:'chip bd-now'}, 'Due now') : it.status === 'soon' ? h('span', {class:'chip bd-soon'}, 'Due about ' + it.due) : it.status === 'later' ? h('span', {class:'chip calm'}, 'About ' + it.due) : null;
        return h('tr', null, h('td', null, h('b', null, t), ' ', tag, h('div', {class:'small muted'}, lifeTxt ? 'Typical life: ' + lifeTxt + '. ' : '', note)),
          life[1] > 1 ? h('td', null, yrIn) : h('td', null, (() => { const c = h('input', {type:'checkbox', checked:!!b.ticks['sys_' + id], 'aria-label':t + ' done this year'}); c.onchange = () => { b.ticks['sys_' + id] = c.checked; save(); }; return h('label', {class:'small'}, c, life[1] === 1 ? ' Done this year' : ' Listed'); })()),
          h('td', null, cond), h('td', null, life[1] > 1 ? cost : null));
      };
      const due = r.list.filter(x => x.status === 'now' || x.status === 'soon');
      fill(c2, h('h2', null, 'The big systems'),
        h('p', {class:'small'}, 'Type the year each was last replaced (a guess is fine; leave it blank if you don\'t know) and what a replacement would cost. The app works out when each comes due and what to set aside. ', chips(['nachi'])),
        h('div', {class:'lr-scroll'}, h('table', {class:'lr-collat-t bd-sys'}, h('thead', null, h('tr', null, h('th', null, 'System'), h('th', null, 'Last done'), h('th', null, 'Condition'), h('th', null, 'Cost to replace'))), h('tbody', null, ...D().systems.map(row)))),
        h('div', {class:'bd-due', role:'status'}, h('h3', null, 'Coming due'),
          due.length ? h('ul', null, ...due.map(x => h('li', null, h('b', null, x.t), ': ' + (x.status === 'now' ? (x.urgent ? 'fix now: a safety or security problem shouldn\'t wait for savings' : 'due now') : x.left <= 0 ? 'past its usual life (about ' + x.due + '): plan for it now' : 'about ' + x.due + ' (' + x.left + (x.left === 1 ? ' year' : ' years') + ' left)') + (x.monthly != null ? (x.urgent && x.status === 'now' ? '; about ' + usd(x.cost) : '; set aside ' + usd(x.monthly) + ' a month') : x.extra ? '; no cost yet: get a quote' : '; type a cost to see the monthly set-aside')))) :
            h('p', {class:'small'}, r.unknown === r.systems && !r.list.some(x => x.extra) ? 'Nothing dated yet. Start with the roof and the heat: they cost the most.' : 'Nothing due in the next 3 years.'),
          r.monthly ? h('p', null, h('b', null, 'Set aside about ' + usd(r.monthly) + ' a month'), ' for every dated system and repair with a cost. ', h('a', {href:'#/cashflow'}, 'Add it to Can I pay my bills?')) : null,
          r.unpriced ? h('p', {class:'small muted'}, r.unpriced + (r.unpriced === 1 ? ' repair has' : ' repairs have') + ' no cost yet, so the set-aside leaves ' + (r.unpriced === 1 ? 'it' : 'them') + ' out: get a quote.') : null,
          r.unknown && r.unknown < r.systems ? h('p', {class:'small muted'}, r.unknown + ' systems not dated yet: the set-aside leaves them out.') : null),
        repairsBox());
    }

    // Other repairs: what, the year it's needed (this year by default), cost (blank = get a quote), safety/security, Done, Remove.
    function repairsBox(){
      const list = b.repairs = b.repairs || [], open = list.filter(x => !x.done), done = list.filter(x => x.done);
      const redo = () => { save(); after(drawSystems, drawBasics); };
      const line = x => {
        const t = h('input', {value:x.t || '', placeholder:'What needs fixing', 'aria-label':'Repair: what needs fixing'}); t.addEventListener('change', () => { x.t = t.value; redo(); });
        const y = h('input', {type:'number', min:String(yr - 5), max:String(yr + 30), value:isNum(x.year) ? x.year : yr, class:'lr-nin', 'aria-label':'Repair: year needed'}); y.addEventListener('change', () => { x.year = y.value === '' ? yr : Math.round(+y.value); redo(); });
        const c = h('input', {type:'number', min:'0', step:'50', value:isNum(x.cost) ? x.cost : '', placeholder:'Get a quote', class:'lr-nin', 'aria-label':'Repair: cost'}); c.addEventListener('change', () => { x.cost = c.value === '' ? null : Math.max(0, +c.value); redo(); });
        const u = h('input', {type:'checkbox', checked:!!x.urgent}); u.onchange = () => { x.urgent = u.checked; redo(); };
        return h('li', {class:'bd-repair'}, h('div', {class:'row'}, h('label', {class:'f'}, 'What', t), h('label', {class:'f'}, 'Year needed', y), h('label', {class:'f'}, 'Cost ($)', c)), h('div', {class:'row small'}, h('label', null, u, ' Safety or security (a lock, a step, wiring)'),
          h('button', {class:'btn ghost', type:'button', onclick:() => { x.done = A.isoDay(new Date()); redo(); }}, 'Done'),
          h('button', {class:'btn ghost', type:'button', onclick:() => { b.repairs = list.filter(z => z !== x); redo(); }}, 'Remove')));
      };
      return h('div', {class:'bd-repairs'}, h('h3', null, 'Other repairs'),
        h('p', {class:'small muted'}, 'A broken lock, a cracked window, a leak: anything you know needs fixing. Each joins Coming due and the set-aside.'),
        open.length ? h('ul', {class:'ticklist'}, ...open.map(line)) : null,
        h('button', {class:'btn ghost', type:'button', onclick:() => { list.push({id:'rp' + Date.now().toString(36), t:'', year:yr, cost:null}); save(); after(drawSystems); }}, '+ Add a repair'),
        done.length ? h('p', {class:'small muted'}, 'Done: ' + done.map(x => x.t + ' (' + A.fmtDate(x.done) + ')').join(', ') + '.') : null);
    }

    function drawUpkeep(){
      const U = D().upkeep, done = U.filter((u, i) => b.ticks['up' + i]).length;
      fill(c3, h('summary', null, h('h2', {style:'display:inline'}, 'Upkeep on a schedule'), h('span', {class:'small muted'}, ' · ' + done + ' of ' + U.length + ' in your routine')),
        h('ul', {class:'ticklist'}, ...U.map(([w, t, why], i) => { const c = h('input', {type:'checkbox', checked:!!b.ticks['up' + i]}); c.onchange = () => { b.ticks['up' + i] = c.checked; save(); after(drawUpkeep); };
          return h('li', null, h('label', null, c, ' ', h('b', null, w + ': '), t), h('div', {class:'small muted'}, why)); })),
        h('p', {class:'small'}, 'Tick what you already do. Put the rest in ', h('a', {href:'#/calendar'}, 'the calendar'), ' or ', h('a', {href:'#/upkeep'}, 'Cleaning and upkeep'), '.'));
      if (!expert()) c3.open = c3.open || false;
    }

    function drawLender(){
      const L = D().lenderBuilding, done = L.filter((x, i) => b.ticks['ln' + i]).length;
      fill(c4, h('summary', null, h('h2', {style:'display:inline'}, 'What a lender or investor will ask'), h('span', {class:'small muted'}, ' · ' + done + ' of ' + L.length + ' ready')),
        h('p', {class:'small'}, 'When the building is part of a loan (buying, refinancing, or offered as collateral), lenders ask for these. Tick what you have.'),
        h('ul', {class:'ticklist'}, ...L.map(([t, why, src], i) => { const c = h('input', {type:'checkbox', checked:!!b.ticks['ln' + i]}); c.onchange = () => { b.ticks['ln' + i] = c.checked; save(); after(drawLender); };
          return h('li', null, h('label', null, c, ' ' + t), h('div', {class:'small muted'}, why, ' ', src ? chips([src]) : null)); })),
        h('h3', null, 'An investor will ask'), h('ul', {class:'small'}, ...D().investorBuilding.map(t => h('li', null, t))),
        h('p', {class:'small'}, h('a', {href:'#/lesson/buildingneeds'}, 'Lesson: what your building needs, and what a lender checks'), ' · ', h('a', {href:'#/bizplan'}, 'Business plan')));
    }
    function drawHelp(){
      fill(c5, h('summary', null, h('h2', {style:'display:inline'}, 'Money that can help')),
        h('ul', null, ...D().buildingHelp.map(([t, d, src, href]) => h('li', null, h('b', null, t + ': '), d, ' ', src ? chips([src]) : null, href ? h('a', {href}, 'Open') : null))));
    }
    drawBasics(); drawSystems(); drawUpkeep(); drawLender(); drawHelp();
  }

  A.register({id:'bizplan', name:'Business plan', what:'Owner only. A business plan that teaches each section and fills in from your books, facts and building, printed for a loan, an investor or kept as your master copy. Plus Your building: what it needs and when.', tiers:['owner'],
    views:{bizplan:{t:'Business plan', ic:'📘', render:view, min:'owner'}, bizplanprint:{t:'Business plan to print', ic:'🖨️', render:print, min:'owner', hidden:true},
      building:{t:'Your building', ic:'🏠', render:building, min:'owner'}}});
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => { if (t.modules && !t.modules.includes('bizplan')) t.modules.push('bizplan'); });
  W.SSBizPlan = PURE;
})();
