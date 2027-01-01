// Store facts (#/facts, "Your store, once"): every fact about the store is kept in one place and every feature reads
// it from there. Christian, Dec 5 2026: "backend add it to a structure that is automated into its cross use that
// the ai doesn't have to manage and keep personalized structure for".
//
// Read API for features (use these instead of keeping your own copy):
//   A.facts.get('building.sales_floor_sqft')      the value (or the default), for the location being viewed
//   A.facts.info(key)                              {val, src, at} src: typed, voice, migrated, rooms, linked, default, missing
//   A.facts.set(key, value, {source})              manager/owner (owner-only facts: owner); checked like the database does
//   A.facts.spaces({kind, use}) / saveSpace(o) / removeSpace(id) / floorZones()   rooms and sections (store_spaces)
//   A.facts.shelfFeet('Manga') / setShelfFeet('Manga', 24)                          shelf feet by section
//   A.facts.routines({when, role}) / saveRoutine(o) / removeRoutine(id)             jobs that repeat (store_routines)
//   A.facts.checklist('open') / setChecklist('open', titles)                        opening and closing lists
//   A.facts.usedBy(key) / A.facts.usedLine(key)                                     "Where this is used"
// Facts and their types: app/facts-data.js. Database: supabase/facts.sql (typed tables, read by level, written by
// managers and the owner). Signed in, a copy of what this login may read is kept on the device (not a shared area)
// so screens work offline; changes made offline wait and go up when the connection is back.
// Demo: everything stays in this browser (state 'facts').
// Before supabase/facts.sql has run, features fall back to where each fact used to live (LEGACY below), and nothing
// is moved. Once it has run, the first manager or owner device copies those old values in once (never over a value
// that is already set), and from then on the fact lives only here.
(function(){
  const A = window.SSApp, FD = window.SSFactsData; if (!A || !FD) return;
  const {h, head, toast} = A;
  const S = () => A.state();
  const F = FD.FACTS, RANK = {staff:1, lead:2, manager:3, owner:4};
  const CKEY = 'shop-steady-facts';
  const site0 = () => S().site;
  const round1 = n => Math.round(n * 10) / 10;
  let sb = null, live = false, cache = null;
  try { cache = JSON.parse(localStorage.getItem(CKEY)) || null; } catch(e){ cache = null; }
  const blank = () => ({rank:0, facts:{}, spaces:[], routines:[], pending:[], migrated:{}});
  if (!cache || typeof cache !== 'object') cache = blank();
  ['facts','migrated'].forEach(k => { if (!cache[k] || typeof cache[k] !== 'object') cache[k] = {}; });
  ['spaces','routines','pending'].forEach(k => { if (!Array.isArray(cache[k])) cache[k] = []; });
  // where the data is: the browser in the demo, the device copy of the server signed in
  const store = () => { if (A.demo){ const s = S(); s.facts = s.facts || blank(); ['facts','migrated'].forEach(k => s.facts[k] = s.facts[k] || {}); ['spaces','routines'].forEach(k => s.facts[k] = s.facts[k] || []); return s.facts; } return cache; };
  const keep = () => { if (A.demo) A.save(true); else try { localStorage.setItem(CKEY, JSON.stringify(cache)); } catch(e){} changed(); };
  const ready = () => A.demo || live;
  let fireT = null;
  const changed = () => { clearTimeout(fireT); fireT = setTimeout(() => { try { document.dispatchEvent(new Event('ss-facts')); } catch(e){} }, 0); };

  // the level used for showing and editing: the level you're viewing as, never above your real login
  const rankNow = () => Math.min(RANK[S().tier] || 1, A.demo || !A.myRole ? 4 : (RANK[A.myRole] || 1));
  const canSee = k => !F[k] || rankNow() >= (RANK[F[k].see] || 3);
  const canWrite = k => ready() && rankNow() >= Math.max(3, RANK[(F[k] || {}).see] || 3);
  const canEditPlaces = () => ready() && rankNow() >= 3;

  // ---------- values: checked the same way the database checks them (supabase/facts.sql fact_problem) ----------
  const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
  function problem(k, v){
    const f = F[k]; if (!f) return 'The app doesn\'t know a fact called ' + k + '.';
    if (v == null) return null;
    // fixp1: a "where is it" fact never keeps a safe or door code (only where things are, and who can get them)
    if (f.nocode && typeof v === 'string' && /\b(code|combo|combination|pin)\s*(is|=|:)?\s*\d|\b\d{1,2}\s*-\s*\d{1,2}\s*-\s*\d{1,2}\b|\d{4,}/i.test(v)) return 'That looks like a code. Write only where things are and who can get them.';
    if (f.kind === 'text') return typeof v === 'string' && v.length <= 400 ? null : f.t + ' takes words (400 letters at most).';
    if (['number','sqft','money','percent'].includes(f.kind)){
      if (typeof v !== 'number' || !isFinite(v)) return f.t + ' takes a number.';
      if (f.kind === 'sqft' && (v < 0 || v > 1e7)) return f.t + ' must be between 0 and 10,000,000 square feet.';
      if (f.kind === 'percent' && (v < (f.min ?? 0) || v > (f.max ?? 1))) return f.t + ' must be between ' + Math.round((f.min ?? 0) * 100) + '% and ' + Math.round((f.max ?? 1) * 100) + '%.';
      if ((f.min != null && v < f.min) || (f.max != null && v > f.max)) return f.t + ' must be between ' + f.min + ' and ' + f.max + '.';
      return null; }
    if (f.kind === 'boolean') return typeof v === 'boolean' ? null : f.t + ' takes yes or no.';
    if (f.kind === 'choice') return f.opts.some(o => o[0] === v) ? null : f.t + ' takes one of: ' + f.opts.map(o => o[1]).join(', ') + '.';
    if (f.kind === 'hours'){
      if (!v || typeof v !== 'object' || Array.isArray(v)) return f.t + ' takes a week of open and close times.';
      for (const d in v){ if (!FD.DAYS.some(x => x[0] === d)) return 'Unknown day ' + d + '.';
        const x = v[d]; if (x === null) continue;
        if (!Array.isArray(x) || x.length !== 2 || !TIME.test(x[0]) || !TIME.test(x[1])) return 'Each open day needs an opening and closing time like 10:00.'; }
      return null; }
    return null;
  }

  // ---------- where each fact used to live (read before facts.sql runs, and copied in once after) ----------
  const prof = () => { const o = S().opps; return (o && o.profile && o.profile[site0()]) || {}; };
  const cmp = () => (S().compare || {})[site0()] || {};
  const LEGACY = {
    'business.state': () => prof().state || (/^[A-Z]{2}$/.test(cmp().state || '') ? cmp().state : null),
    'business.county': () => prof().county || ((cmp().county || '').split('/')[1] || null),
    'business.city': () => prof().city || null,
    'business.downtown': () => ['yes','no'].includes(prof().downtown) ? prof().downtown : null,
    'building.historic': () => ['yes','no'].includes(prof().historic) ? prof().historic : null,
    'building.sales_floor_sqft': () => +cmp().sqft || null,
    'hours.week': () => { const hb = (S().handbook || {})[site0()]; return (hb && hb.hours) || null; },
    'money.margin_target': () => { const l = (S().listorders || {})[site0()]; return l && l.set && typeof l.set.target === 'number' ? l.set.target : null; },
    'owner.hours_per_week': () => +cmp().hours || null
  };
  const legacyChecklist = () => { const sh = S().shifts; return (sh && sh.lists && sh.lists[site0()]) || null; };

  // ---------- rooms and sections ----------
  const num = x => x === '' || x == null || !isFinite(+x) ? null : +x;
  const spacesOf = site => store().spaces.filter(x => x.site === (site || site0()));
  function spaces(o){ o = o || {}; return spacesOf(o.site).filter(x => (!o.kind || x.kind === o.kind) && (!o.use || x.use === o.use))
    .sort((a, b) => (a.sort || 0) - (b.sort || 0) || String(a.name).localeCompare(b.name)); }
  const AREA_KINDS = ['room','floor'];
  const rooms = site => spacesOf(site).filter(x => AREA_KINDS.includes(x.kind) && x.sqft != null);
  const taxOf = x => x.taxUse || (FD.SPACE_USES[x.use] || FD.SPACE_USES.other).tax;
  const sqftOf = x => x.sqft != null ? +x.sqft : (x.len && x.wid ? round1(x.len * x.wid) : null);
  const CALC = {
    'building.total_sqft': s => { const r = rooms(s); return r.length ? round1(r.reduce((t, x) => t + sqftOf(x), 0)) : undefined; },
    'building.sales_floor_sqft': s => { const r = rooms(s).filter(x => x.use === 'sales'); return r.length ? round1(r.reduce((t, x) => t + sqftOf(x), 0)) : undefined; },
    'building.shelf_ft': s => { const r = spacesOf(s).filter(x => x.shelfFt != null); return r.length ? round1(r.reduce((t, x) => t + +x.shelfFt, 0)) : undefined; },
    'building.sqft_by_use': s => { const out = {}; rooms(s).forEach(x => out[x.use] = round1((out[x.use] || 0) + sqftOf(x))); return Object.keys(out).length ? out : undefined; },
    'building.sqft_by_tax_use': s => { const out = {}; rooms(s).forEach(x => { const t = taxOf(x); out[t] = round1((out[t] || 0) + sqftOf(x)); }); return Object.keys(out).length ? out : undefined; }
  };
  const fromSpace = x => ({id:x.id, site:x.site, parent:x.parent_id ?? x.parent ?? null, kind:x.kind, name:x.name, use:x.use, sqft:num(x.sq_ft ?? x.sqft), shelfFt:num(x.shelf_ft ?? x.shelfFt),
    len:num(x.len_ft ?? x.len), wid:num(x.wid_ft ?? x.wid), level:x.level ?? null, customer:!!(x.customer_facing ?? x.customer), taxUse:x.tax_use ?? x.taxUse ?? null,
    ic:x.ic || null, notes:x.notes || '', photos:x.photos || [], meta:x.meta || {}, sort:x.sort || 0});
  function floorZones(site){
    const all = spacesOf(site), byId = {}; all.forEach(x => byId[x.id] = x);
    return all.filter(x => ['room','section','spot'].includes(x.kind)).map(x => { const p = x.parent && byId[x.parent];
      return {id:x.id, name:x.name, room:x.kind === 'room' ? x.name : (p ? p.name : ''), ic:x.ic || (FD.SPACE_USES[x.use] || {}).ic || '📍', kind:x.kind}; });
  }
  const norm = s => String(s || '').trim().toLowerCase();
  const sectionFor = (name, site) => spacesOf(site).find(x => x.kind === 'section' && (norm(x.name) === norm(name) || ((x.meta && x.meta.types) || []).some(t => norm(t) === norm(name))));
  const shelfFeet = (name, site) => { const x = sectionFor(name, site); return x && x.shelfFt != null ? +x.shelfFt : null; };
  async function setShelfFeet(name, ft, site){
    const x = sectionFor(name, site);
    if (x) return saveSpace(Object.assign({}, x, {shelfFt:ft}));
    if (ft == null) return null;
    return saveSpace({site:site || site0(), kind:'section', name:String(name).slice(0, 80), use:'sales', shelfFt:ft, meta:{types:[name]}});
  }

  // ---------- routines ----------
  const fromRoutine = x => ({id:x.id, site:x.site, title:x.title, when:x.when_kind ?? x.when, day:x.day || null, role:x.role || 'staff',
    zone:x.space_id ?? x.zone ?? null, whereText:x.where_text ?? x.whereText ?? '', where:{zone:x.space_id ?? x.zone ?? null, text:x.where_text ?? x.whereText ?? ''},
    area:x.area || '', minutes:x.minutes ?? null, why:x.why || '', steps:Array.isArray(x.steps) ? x.steps : [], check:x.done_check ?? x.check ?? '', whatif:x.whatif || '',
    photo:x.photo || '', active:x.active !== false, source:x.source || 'typed', sort:x.sort || 0});
  function routines(o){ o = o || {};
    return store().routines.filter(x => x.site === (o.site || site0()) && (o.all || x.active !== false) && (!o.when || x.when === o.when) && (!o.role || (RANK[x.role] || 1) <= (RANK[o.role] || 4)))
      .sort((a, b) => (a.sort || 0) - (b.sort || 0) || String(a.title).localeCompare(b.title)); }
  // Opening and closing checklists are the routines marked open / close, in order. Before facts.sql, the old list.
  const hasChecklist = () => ready() && store().routines.some(x => x.site === site0() && (x.when === 'open' || x.when === 'close'));
  function checklist(part){
    if (hasChecklist()) return routines({when:part}).map(x => x.title);
    const l = legacyChecklist(); return l ? (l[part] || []).slice() : null;
  }
  // Save a checklist from a one-step-per-line editor: same titles keep their steps, why and where; new ones are added;
  // ones taken off are switched off (their know-how stays, so putting a step back brings it all back).
  async function setChecklist(part, titles){
    if (!ready()){ const sh = S().shifts || (S().shifts = {}); sh.lists = sh.lists || {}; const cur = sh.lists[site0()] || {open:[], close:[]}; cur[part] = titles.slice(); sh.lists[site0()] = cur; A.save(); return; }
    const all = store().routines.filter(x => x.site === site0() && x.when === part), used = new Set();
    const jobs = titles.map((t, i) => { const old = all.find(x => !used.has(x.id) && norm(x.title) === norm(t));
      if (old){ used.add(old.id); return old.active !== false && old.sort === i ? null : saveRoutine(Object.assign({}, old, {active:true, sort:i})); }
      return saveRoutine({site:site0(), title:t, when:part, role:'staff', sort:i, source:'typed'}); });
    all.filter(x => !used.has(x.id) && x.active !== false).forEach(x => jobs.push(saveRoutine(Object.assign({}, x, {active:false}))));
    await Promise.all(jobs.filter(Boolean));
  }

  // ---------- reading ----------
  // A store not named yet has no name here (shell.js shows "Your store" as a placeholder only)
  const siteName = s => { const o = A.setupOf ? A.setupOf(s || site0()) : null; return o && o.named !== false ? o.name : null; };
  const LINKED = {
    'business.name': s => siteName(s),
    'business.type': s => { const t = A.setupOf ? A.setupOf(s || site0()).type : ''; return ((A.D.BUSINESS_TYPES[t] || {}).name) || t; },
    'people.team': s => { const x = S().shifts; return ((x && x.team && x.team[s || site0()]) || []).length; },
    'vendors.list': s => { const p = S().people; return ((p && p.vendors && p.vendors[s || site0()]) || []).filter(v => !v.status || v.status === 'Active').length; },
    'routines.open': () => (checklist('open') || []).length,
    'routines.close': () => (checklist('close') || []).length,
    'building.spaces': s => spacesOf(s).length
  };
  function info(k, site){
    const f = F[k], s = site || site0(); if (!f) return {val:undefined, src:'missing'};
    if (LINKED[k]) return {val:LINKED[k](s), src:'linked'};
    if (f.linked) return {val:undefined, src:'linked'};
    if (ready() && CALC[k]){ const v = CALC[k](s); if (v !== undefined) return {val:v, src:'rooms'}; }
    if (ready()){ const x = (store().facts[s] || {})[k]; if (x && x.val != null) return {val:x.val, src:x.source || 'typed', at:x.at, by:x.by}; }
    else {
      // Wave 10 (zv331): a change still waiting to be sent counts before the server copy has loaded
      const w = cache.pending.filter(op => op.fn === 'fact_set' && op.args.p_site === s && op.args.p_key === k).pop();
      if (w) return w.args.p_val == null ? {val:undefined, src:'missing'} : {val:w.args.p_val, src:w.args.p_source || 'typed'};
      if (LEGACY[k]){ const v = LEGACY[k](); if (v != null) return {val:v, src:'legacy'}; }
    }
    if (f.def !== undefined) return {val:f.def, src:'default'};
    return {val:undefined, src:'missing'};
  }
  const get = (k, site) => info(k, site).val;
  const has = (k, site) => !['missing','default'].includes(info(k, site).src);
  // The store's state for tax and permit wording (council r119 #6, zv255): Wisconsin text only for a Wisconsin store.
  // No state typed yet keeps the Wisconsin text (the first store is there); any other state gets federal plus a neutral line.
  // Wave 8 (zv315, zv318): the state's own name, to show beside tax numbers ("Taxes for: Texas"). picked: typed or chosen.
  const US = {AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'District of Columbia',
    FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',
    MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',
    NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',
    PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',
    WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming'};
  A.US_STATES = US;
  // Wave 10 (zv331, zv334, zv337; council r127 A): no store falls back to Wisconsin, the home store included (an empty
  // store opened without a store code is the "home store" too). With no state saved: "your state" until one is picked.
  // States with no state income tax (IRS Tax Tip 2023-20; New Hampshire's interest and dividends tax ended Jan 1, 2025,
  // revenue.nh.gov). Sources: docs/improve/state-tax-sources.md
  const NO_INCOME = ['AK','FL','NH','NV','SD','TN','TX','WA','WY'];
  function taxState(){
    let s = ''; try { s = String(get('business.state') || '').trim(); } catch(e){}
    // w13 (a04): a state typed out in full ("Texas") is the same as its two letters
    const full = Object.keys(US).find(k => US[k].toLowerCase() === s.toLowerCase());
    const wi = /^(wi|wis|wisc|wisconsin)$/i.test(s), code = wi ? 'WI' : full || s.toUpperCase(), label = wi ? 'Wisconsin' : US[code] || s;
    const noInc = NO_INCOME.includes(code);
    return {code, wi, picked:!!s, label, noIncome:noInc,
      name:wi ? 'Wisconsin' : 'your state', fedAnd:wi ? 'federal and Wisconsin' : noInc ? 'federal only (' + label + ' has no state income tax)' : 'federal and your state',
      fedTax:wi ? 'federal and Wisconsin' : noInc ? 'federal' : 'federal and your state',
      check:'Check your state\'s rules: your state\'s tax department sets its own forms, due dates and rates. Its website has them, or ask your accountant.'};
  }
  A.taxState = taxState;
  // fixw38 (a01): the 16-or-17 box names the store's state and links its rules for minors' hours. The app checks no
  // rules for that age; the US Department of Labor's page lists every state's (agency named for the states we know).
  const TEEN_AGENCY = {OH:'Ohio Department of Commerce', WI:'Wisconsin DWD', TX:'Texas Workforce Commission', MN:'Minnesota Department of Labor and Industry',
    MI:'Michigan Department of Labor', IL:'Illinois Department of Labor', IA:'Iowa Division of Labor', IN:'Indiana Department of Labor'};
  A.teenRule = () => { const st = taxState(), nm = st.picked ? st.label : 'your state';
    return {nm, t:'Check '+nm+'\'s rules for 16 and 17 year olds (hours, late nights, breaks)'+(TEEN_AGENCY[st.code] ? ', set by the '+TEEN_AGENCY[st.code] : '')+'.',
      u:'https://www.dol.gov/agencies/whd/state/child-labor'}; };
  A.teenLink = () => { const r = A.teenRule(); return A.h('a',{href:r.u,target:'_blank',rel:'noopener',class:'teenlink'}, r.nm+'\'s rules for minors\' hours ›'); };
  // fixp18 (p41, a 16-year-old's first week): what the law says at 14-15 and 16-17, in plain words. Checked Jan 2027 on:
  // Wisconsin DWD "Hours and Times of Day Minors May Work" (ERD-9212-P), DWD Work Permits page, DWD Index of Prohibited
  // Work, 2017 Wisconsin Act 11 (no permit at 16+), and US DOL YouthRules "When and where is your teen allowed to work?".
  // Outside Wisconsin only the federal rules are said, with the state's own page one tap away. band: '14-15' or '16-17'.
  const TEEN_SRC = {wi:'https://dwd.wisconsin.gov/dwd/publications/erd/pdf/erd-9212-p.pdf', fed:'https://www.dol.gov/agencies/whd/youthrules'};
  A.teenFacts = band => { const st = taxState(), wi = st.wi, nm = st.picked ? st.label : 'your state', y = band === '14-15';
    const hrs = y ? ['Only between 7 AM and 7 PM (9 PM from June 1 to Labor Day), never during school hours.',
        'Up to 3 hours on a school day and 18 in a school week. Up to 8 hours on other days and 40 in other weeks.'+(wi ? ' At most 6 days a week.' : '')]
      : [wi ? 'No hour limits at 16 or 17, but never during school hours when you have to be in school.' : 'Federal law sets no hour limits at 16 or 17. '+nm+' may have its own.',
        wi ? 'Work after 11 PM? You need 8 hours off before your next shift.' : null].filter(Boolean);
    const brk = wi ? 'Working more than 6 hours in a row? You get a 30-minute meal break, free of work.' : null;
    const permit = y ? (wi ? 'You need a work permit before you start. A parent applies online with Wisconsin DWD.' : 'You may need a work permit: check '+nm+'\'s rules.')
      : wi ? 'No work permit needed at 16 or 17 in Wisconsin.' : 'Some states want a permit at 16 or 17: check '+nm+'\'s rules.';
    const jobs = ['Never run or empty a cardboard baler or box compactor.', 'No driving for work'+(y ? '.' : ' (at 17, only short daytime trips the owner OKs).'), 'No power saws or meat slicers.']
      .concat(y ? ['No ladders, no cooking or baking, and no power machines (a vacuum is fine).'] : []);
    return {wi, nm, hrs, brk, permit, jobs, ask:'Not sure a job is OK for your age? Ask the owner before you do it. "Let me check first" is always fine.',
      checked:'Checked Jan 2027'+(wi ? ' (Wisconsin DWD and US Department of Labor)' : ' (US Department of Labor)'), u:wi ? TEEN_SRC.wi : TEEN_SRC.fed}; };
  // The meal break rule (Wisconsin: 30 minutes, free of work, past 6 hours in a row) applies to every minor there
  A.teenMeal = () => taxState().wi;
  // "Working at 16 or 17": the card on the teen's own screens (folded), and the same words for the training lesson
  A.teenCard = (band, open) => { if (!band) return null; const f = A.teenFacts(band), ul = L => h('ul',{class:'small'}, L.map(t => h('li',null,t)));
    return h('details',{class:'card soft teencard',open:open || null}, h('summary',null, h('b',null,'Working at '+(band === '14-15' ? '14 or 15' : '16 or 17')+': your rules')),
      h('p',{class:'small'}, h('b',null,'Hours: ')), ul(f.hrs), f.brk ? h('p',{class:'small'}, h('b',null,'Meal break: '), f.brk) : null,
      h('p',{class:'small'}, h('b',null,'Work permit: '), f.permit), h('p',{class:'small'}, h('b',null,'Jobs you can\'t do under 18: ')), ul(f.jobs),
      h('p',{class:'small'}, h('b',null,'Working alone or locking up: '), 'only with the owner\'s OK.'),
      h('p',{class:'small'}, f.ask), h('p',{class:'small muted'}, f.checked+'. ', h('a',{href:f.u,target:'_blank',rel:'noopener'},'The rules ›'), f.wi ? null : [' · ', A.teenLink()])); };
  // Ask the app, with or without AI: "how late can I work", "what jobs can't I do at 16", "do I need a work permit".
  // band: the asker's own (shifts.js A.myBand), or '' (both ages are said).
  const TEENQ = /\bwork(ing)? permits?\b|\bchild labou?r\b|\bunder (18|eighteen)\b|\b(i'?m|i am|at|age|aged) 1[4-7]\b|\b1[4-7][- ]?(years?|yrs?)[- ]?old\b|\bminors?\b.*\b(work|job|hours?|shift|allowed)\b|\bhow late can i (work|stay)\b|\bschool nights?\b|\bteens?\b.*\b(work|job|hours?|rules?|allowed)\b/;
  A.teenAsk = (s, band) => { if (!TEENQ.test(s)) return null; const one = b => A.teenFacts(b), acts = A.VIEWS.course ? [['Lesson: Working at 14 to 17', '#/course/teen']] : [];
    const age = (s.match(/\b1([4-7])\b/) || [])[1], b = band || (age ? (+age >= 6 ? '16-17' : '14-15') : '');
    let t;
    if (/\bpermit\b/.test(s)) t = b ? one(b).permit : 'At 14 or 15: '+one('14-15').permit+'\nAt 16 or 17: '+one('16-17').permit;
    else if (/\b(job|jobs|tasks?|do|allowed|can'?t|cannot|not allowed)\b/.test(s) && !/\b(late|hours?|night)\b/.test(s)) t = 'Under 18, the law says:\n'+one(b || '16-17').jobs.map((x, i) => (i+1)+'. '+x).join('\n')+'\nWorking alone or locking up: only with the owner\'s OK.';
    else { const f = b ? [[one(b), '']] : [[one('14-15'), 'At 14 or 15'], [one('16-17'), 'At 16 or 17']];
      t = f.map(([x, lab]) => (lab ? lab+': ' : '')+x.hrs.join(' ')).join('\n')+(one(b || '16-17').brk ? '\n'+one(b || '16-17').brk : ''); }
    const f0 = one(b || '16-17');
    return {t:t+'\n'+f0.ask+'\n('+f0.checked+'.)', acts}; };

  // Wave 9 (zv323, zv324; council r126 A): one sales tax rate per store, read by every screen (customer orders, Ring
  // up a sale, Money, Today's sales, Set it up for me). Saved in the three places older screens kept it, so they agree.
  // storeTax: the saved rate or null. Nothing is guessed here.
  A.storeTax = site => {
    const s = A.state(); site = site || s.site;
    const r = ((((s.register || {}).sites || {})[site] || {}).set || {}).tax,
      c = ((s.cashflow || {})[site] || {}).taxPct, o = ((s.people || {}).margin || {}).taxPct;
    return [r, c, o].map(num).find(x => x != null) ?? null;
  };
  // The rate to use: the saved one. Wave 10 (council r127 A): no store gets a guessed rate, Wisconsin's 5.5% included;
  // with none saved it is null ("can't tell yet") until the owner types or confirms it.
  A.salesTax = site => A.storeTax(site);
  // n = null clears it everywhere.
  A.setStoreTax = (n, site) => {
    const s = A.state(); site = site || s.site;
    const own = (o, k) => (o[k] = o[k] && typeof o[k] === 'object' ? o[k] : {});
    const reg = own(own(own(own(s, 'register'), 'sites'), site), 'set'), cf = own(own(s, 'cashflow'), site), m = own(own(s, 'people'), 'margin');
    if (n == null){ delete reg.tax; delete cf.taxPct; delete m.taxPct; }
    else { n = Math.round(+n * 1000) / 1000; reg.tax = n; cf.taxPct = n; m.taxPct = n; }
    A.save();
  };
  // A starting point for a store with no rate: the state's own base rate, for the owner to confirm (never used by
  // itself). Only rates we are sure of; local tax often adds to it. 0 = no state sales tax.
  // Checked against each state's own tax site on 2026-12-24; see docs/improve/state-tax-sources.md
  const BASE = {AL:4, AK:0, AZ:5.6, AR:6.5, CA:7.25, CO:2.9, CT:6.35, DE:0, DC:6, FL:6, GA:4, ID:6, IL:6.25, IN:7, IA:6, KS:6.5,
    KY:6, LA:5, ME:5.5, MA:6.25, MI:6, MN:6.875, MS:7, MO:4.225, MT:0, NE:5.5, NV:6.85, NH:0, NJ:6.625, NY:4, NC:4.75, ND:5, OH:5.75,
    OK:4.5, OR:0, PA:6, RI:7, SC:6, SD:4.2, TN:7, TX:6.25, VT:6, WA:6.5, WV:6, WI:5, WY:4};
  // Each state's tax department, for due dates and rates (only ones confirmed on the department's own site).
  const DOR = {AL:'https://www.revenue.alabama.gov', AZ:'https://azdor.gov', AR:'https://www.dfa.arkansas.gov',
    CA:'https://www.cdtfa.ca.gov', CO:'https://tax.colorado.gov', CT:'https://portal.ct.gov/drs', DE:'https://revenue.delaware.gov',
    DC:'https://otr.cfo.dc.gov', FL:'https://floridarevenue.com', GA:'https://dor.georgia.gov', HI:'https://tax.hawaii.gov',
    ID:'https://tax.idaho.gov', IL:'https://tax.illinois.gov', IN:'https://www.in.gov/dor/', IA:'https://revenue.iowa.gov',
    KS:'https://www.ksrevenue.gov', KY:'https://revenue.ky.gov', LA:'https://revenue.louisiana.gov', ME:'https://www.maine.gov/revenue',
    MA:'https://www.mass.gov/orgs/massachusetts-department-of-revenue', MD:'https://www.marylandcomptroller.gov', MI:'https://www.michigan.gov/taxes',
    MN:'https://www.revenue.state.mn.us', MS:'https://www.dor.ms.gov', MO:'https://dor.mo.gov', MT:'https://revenue.mt.gov',
    NE:'https://revenue.nebraska.gov', NV:'https://tax.nv.gov', NH:'https://www.revenue.nh.gov', NJ:'https://www.nj.gov/treasury/taxation/',
    NM:'https://www.tax.newmexico.gov', NY:'https://www.tax.ny.gov', NC:'https://www.ncdor.gov', ND:'https://www.tax.nd.gov',
    OH:'https://tax.ohio.gov', OK:'https://oklahoma.gov/tax.html', OR:'https://www.oregon.gov/dor', PA:'https://www.pa.gov/agencies/revenue',
    RI:'https://tax.ri.gov', SC:'https://dor.sc.gov', SD:'https://dor.sd.gov', TN:'https://www.tn.gov/revenue',
    TX:'https://comptroller.texas.gov', UT:'https://tax.utah.gov', VT:'https://tax.vermont.gov', VA:'https://www.tax.virginia.gov',
    WA:'https://dor.wa.gov', WV:'https://tax.wv.gov', WI:'https://www.revenue.wi.gov', WY:'https://revenue.wyo.gov'};
  // Wave 10 (council r127 A): the day of the next month sales tax is due, only where read on the state's own site
  // (most filers; 'last' = the month's last day). Any other state: "confirm with your state". Checked 2026-12-25;
  // sources in docs/improve/state-tax-sources.md
  // w33 (a04): monQ = sales tax a quarter from which the state has you file monthly (TX 34 TAC 3.94: under $1,500 a
  // quarter may file quarterly; WI: monthly from $1,201 a quarter; OH rule 5703-9-13: $200 a month or more)
  const DUE = {WI:{day:'last', url:'https://www.revenue.wi.gov/Pages/FAQS/pcs-sales.aspx', monQ:1201},
    TX:{day:'20', url:'https://comptroller.texas.gov/taxes/sales/', freqs:['month','quarter','year'], monQ:1500},
    TN:{day:'20', url:'https://www.tn.gov/revenue/taxes/sales-and-use-tax/due-dates-and-tax-rates.html'},
    ME:{day:'15', url:'https://www.maine.gov/revenue/taxes/sales-use-service-provider-tax/rates-due-dates'},
    // fixw34 (a01): OAC 5703-9-13(A): vendors file monthly, or twice a year under $200 a month (no quarterly for vendors)
    OH:{day:'23', url:'https://codes.ohio.gov/oac/5703-9-13', checked:'Dec 26, 2026', half:true, monQ:600, freqs:['month','half']},
    // fixw40 (r01, r03): MN monthly/quarterly the 20th, yearly Feb 5 (yearDay); IL the 20th, yearly Jan 20
    MN:{day:'20', url:'https://www.revenue.state.mn.us/sales-tax-return-filing-due-dates', checked:'Dec 31, 2026', yearDay:'02-05', freqs:['month','quarter','year']},
    IL:{day:'20', url:'https://tax.illinois.gov/research/taxinformation/sales/rot.html', checked:'Dec 31, 2026', freqs:['month','quarter','year']}};
  const DUE_CHECKED = 'Dec 25, 2026';
  // Dec 27 (a01): a state's own extra steps, one line each. city: on the tax due lists; license: by the sales tax setup.
  const NOTES = {OH:{city:'City income tax: most Ohio cities tax business profit; check your city (due with your city return, often Apr 15).',
    license:'Ohio needs a vendor\'s license from your county auditor.'}};
  // w35 (a04): the state's own rate lookup by address, where it has local rates (checked on each page, Dec 28, 2026).
  // Other states: the tax department's site (DOR) is the link.
  const LOOKUP = {MN:'https://www.revenue.state.mn.us/sales-tax-rate-calculator', TX:'https://gis.cpa.texas.gov/search/',
    OH:'https://thefinder.tax.ohio.gov/', WI:'https://revenue.wi.gov/Pages/FAQS/pcs-county.aspx'};
  // fixp4 (p11): the S-211 is Wisconsin's resale certificate. Any other state reads "resale certificate" (its own form).
  // Text only, for vendor guides, papers and What it takes; links stay as written.
  const RESALE = [[/\s*\((?:(?:in|for) )?Wisconsin[:,]? (?:form |your )?S-211\)/g, ''], [/\(Wisconsin S-211\)/g, '(your state\'s form)'],
    [/ The S-211 is Wisconsin's\./g, ''], [/Resale cert \(S-211\)/g, 'Resale certificate'], [/(resale certificate) \(S-211\)/gi, '$1'],
    [/\bWisconsin seller's permit\b/g, 'seller\'s permit'], [/\bS-211E?\b/g, 'resale certificate']];
  A.resaleSay = s => typeof s !== 'string' || taxState().wi || !/S-211|Wisconsin seller's/.test(s) ? s : RESALE.reduce((t, [a, b]) => t.replace(a, b), s);
  A.resaleFix = o => taxState().wi ? o : (function fix(x){ return typeof x === 'string' ? A.resaleSay(x) : Array.isArray(x) ? x.map(fix)
    : x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, fix(v)])) : x; })(o);
  // fixp5 (p11): a lesson (and its comic numbers) for a store outside Wisconsin: its own state's rate and tax department
  // in place of Wisconsin's 5% and the S-211 page, then the resale words above. Wisconsin and lessons with no S-211 stay.
  const WI211 = 'https://www.revenue.wi.gov/DORForms/s-211-inst.pdf';
  A.resaleLesson = o => {
    const ts = taxState();
    if (ts.wi || !/S-211/.test(JSON.stringify(o) || '')) return o;
    const nm = ts.picked && US[ts.code] ? US[ts.code] : '', b = BASE[ts.code] || 0, site = DOR[ts.code] || '';
    const rate = b ? nm + '\'s ' + b + '%' : 'a 5%', dol = '$' + Math.round((b || 5) * 10);
    const SAY = [[/Wisconsin's 5% state sales tax/g, rate + ' sales tax' + (b ? '' : ' (example)')], [/Wisconsin state sales tax/g, (nm || 'Your state') + ' sales tax'],
      [/^5%: on a \$1,000 order, \$50/, (b || 5) + '%: on a $1,000 order, ' + dol], [/^In Wisconsin, every sale is taxable until proven otherwise\. /, 'Most states tax every sale until the buyer proves otherwise. '],
      [/^Example: Wisconsin's 5% state rate on a \$1,000 order \(county tax can add more\)\..*$/, 'Example: ' + rate + ' state rate on a $1,000 order (local tax can add more). Your state sets when the vendor must have the certificate.'],
      [/^A complete certificate received within 90 days of the sale relieves the seller of the tax$/, 'Your state sets it: ask its tax department'],
      [/^Wisconsin DOR: S-211 instructions$/, (nm || 'Your state') + '\'s tax department']];
    const fix = x => typeof x === 'string' ? (x === WI211 ? site || x : A.resaleSay(SAY.reduce((t, [a, r]) => t.replace(a, r), x)))
      : Array.isArray(x) ? (x.length === 3 && typeof x[2] === 'number' && /Wisconsin's 5%/.test(x[1]) ? [x[0], fix(x[1]), Math.round((b || 5) * 10)]
        : x.filter(e => !(typeof e === 'string' && /Wisconsin Department of Revenue/.test(e))).map(fix).filter(e => !(e && Array.isArray(e.list) && !e.list.length && !e.p)))
      : x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'ev' ? (v || []).filter(e => !/S-211/.test(e[0])) : fix(v)])) : x;
    return fix(o);
  };
  A.stateTaxHelp = code => { code = String(code || '').toUpperCase(); const d = DUE[code], n = NOTES[code] || {};
    return {base:BASE[code] != null ? BASE[code] : null, site:DOR[code] || null, label:US[code] || '', lookup:LOOKUP[code] || null,
      due:d ? d.day : null, dueUrl:d ? d.url : null, dueChecked:d ? d.checked || DUE_CHECKED : null, city:n.city || '', license:n.license || ''}; };
  // The store's sales tax due day from its saved state ('' when not verified for that state).
  A.salesDueDay = () => { const ts = taxState(); return (DUE[ts.code] || {}).day || ''; };
  // Anchor 15 (a01): the same day for twice-a-year filers, only where the state's source says so (half)
  // w33 (a04): the state's monthly line ({q: tax a quarter, name}) or null where no limit was read on its site
  A.salesMonQ = () => { const ts = taxState(), d = DUE[ts.code]; return d && d.monQ ? {q:d.monQ, name:US[ts.code] || ts.code} : null; };
  // fixw40 (r01): a yearly return due on its own day of the next year ('02-05' in Minnesota), else '' (the usual day)
  A.salesDueYear = () => (DUE[taxState().code] || {}).yearDay || '';
  A.salesDueHalf = () => { const ts = taxState(); return !!(DUE[ts.code] || {}).half; };
  // Anchor 19 (a04): only the filing schedules the state uses, where its site was read (freqs); else every choice
  A.salesFreqOk = k => { const f = (DUE[taxState().code] || {}).freqs; return !f || f.includes(k) || k === 'unsure'; };
  // w35 (a04): "Look up your total rate ↗" for the store's state: its lookup page, else its tax department, else null
  A.rateLookup = code => { const ts = taxState(), x = A.stateTaxHelp(code || ts.code), u = x.lookup || x.site;
    return u ? h('a',{class:'small ratelookup', href:u, target:'_blank', rel:'noopener'}, (x.lookup ? 'Look up your rate by address' : 'Your state\'s tax department') + (x.label ? ' (' + x.label + ')' : '') + ' ↗') : null; };
  // fixw40 (r01): state minimum wage per hour, only where read on the state's own labor site (Dec 31, 2026; sources
  // in docs/improve/labor-sources.md). [from, rate] oldest first. Others: the federal $7.25 and "check yours".
  const MINW = {WI:[['2009-07-24', 7.25]], TX:[['2009-07-24', 7.25]], IL:[['2025-01-01', 15]],
    MN:[['2026-01-01', 11.41], ['2027-01-01', 11.87]], OH:[['2027-01-01', 11.40]]};
  // {r, from, next: {r, from} | null, label} for the store's state on day d (today), or null when not known
  A.stateMinWage = (code, d) => { const ts = taxState(), c = String(code || ts.code || '').toUpperCase(), l = MINW[c];
    if (!l) return null; d = d || A.isoDay(new Date());
    const now = l.filter(x => x[0] <= d).pop(), nx = l.find(x => x[0] > d);
    return {r:now ? now[1] : null, from:now ? now[0] : null, next:nx ? {r:nx[1], from:nx[0]} : null, label:US[c] || c}; };
  // "Minnesota's minimum wage is $11.41 ($11.87 from Jan 1, 2027). Your city may be higher." or the federal line
  A.minWageSay = () => { const m = A.stateMinWage(), f = x => '$' + x.toFixed(2), dt = x => A.fmtDate(x);
    if (!m) return 'The federal minimum wage is $7.25. Many states and some cities are higher, so check yours.';
    const nx = m.next ? f(m.next.r) + ' from ' + dt(m.next.from) : '';
    return (m.r == null ? m.label + '\'s minimum wage goes to ' + nx + '. Your city may be higher.'
      : m.label + '\'s minimum wage is ' + f(m.r) + (nx ? ' (' + nx + ')' : '') + '. Your city may be higher.') +
      (m.label === 'Ohio' ? ' A store grossing under $419,000 a year may pay the federal $7.25.' : ''); };
  // The suggestion line, for a store with no saved rate. use(rate) runs only when the owner taps the button.
  A.taxSuggest = (use, code) => {
    const ts = taxState(), x = A.stateTaxHelp(code || (ts.wi ? 'WI' : ts.code));
    if (x.base == null) return null;
    return h('p',{class:'small taxsuggest'}, x.base ? x.label + '\'s state rate is ' + x.base + '%. Your city or county may add to it, so check your total rate. '
        : x.label + ' has no state sales tax. A city may still have one. ',
      h('button',{type:'button',class:'btn sm ghost',onclick:() => use(x.base)}, 'Use ' + x.base + '%'));
  };

  // ---------- writing ----------
  const errText = e => A.plain(String((e && e.message) || e || '')).replace(/^fact-(type|range|unknown): /, '');
  async function call(fn, args){
    if (!sb) throw new Error('Not signed in');
    const r = await sb.rpc(fn, args); if (r.error) throw r.error; return r.data; }
  const offline = e => navigator.onLine === false || /failed to fetch|network|load failed/i.test(String((e && e.message) || e));
  async function send(op){
    // Wave 10 (zv331): the store facts not loaded yet (sign-in still loading): keep it waiting, like offline, and show
    // it meanwhile (info); start() sends it once the server copy is in
    if (!sb || !live){ cache.pending.push(op); keep(); return op.args.p && op.args.p.id; }
    try { return await call(op.fn, op.args); }
    catch(e){ if (offline(e)){ cache.pending.push(op); keep(); return op.args.p && op.args.p.id; } throw e; }
  }
  async function set(k, v, o){ o = o || {};
    const s = o.site || site0(), f = F[k];
    if (!f || f.linked || (f.calc && f.kind === 'map')) throw new Error(f ? f.t + ' is changed on its own screen.' : 'Unknown fact ' + k);
    if (v === '' || (typeof v === 'number' && !isFinite(v))) v = null;
    const why = problem(k, v); if (why) throw new Error(why);
    // Wave 10 (zv331): a change made while the facts still load waits (send) instead of being refused; the server checks the level too
    if (!(ready() || sb) || rankNow() < Math.max(3, RANK[f.see] || 3)) throw new Error(f.see === 'owner' ? 'Only the owner can change ' + f.t.toLowerCase() + '.' : 'A store manager or the owner can change this.');
    // Dec 27 anchor 12 (a06): new open hours can turn old clock-outs into "after closing" checks; the save says so
    const late0 = k === 'hours.week' && A.lateChecks ? A.lateChecks() : null, lateSay = () => { if (late0) setTimeout(() => A.hoursFlagsSay(late0), 400); };
    const st = store(), by = st.facts[s] = st.facts[s] || {}, before = by[k];
    if (v == null) delete by[k]; else by[k] = {val:v, source:o.source || 'typed', at:new Date().toISOString(), by:A.myEmail || null};
    keep();
    // Wave 10: a store that moves to another state drops the old state's sales tax rate (it was for the old state)
    if (k === 'business.state' && before && before.val && v && String(before.val).toUpperCase() !== String(v).toUpperCase() && A.setStoreTax) A.setStoreTax(null, s);
    if (A.demo){ lateSay(); return true; }
    try { await send({fn:'fact_set', args:{p_site:s, p_key:k, p_val:v, p_source:o.source || 'typed'}}); lateSay(); return true; }
    catch(e){ if (before) by[k] = before; else delete by[k]; keep(); throw new Error(errText(e)); }
  }
  const toSpaceRow = x => ({id:x.id, site:x.site || site0(), parent:x.parent || '', kind:x.kind || 'room', name:x.name, use:x.use || 'other', sqft:x.sqft ?? '', shelfFt:x.shelfFt ?? '',
    len:x.len ?? '', wid:x.wid ?? '', level:x.level ?? '', customer:!!x.customer, taxUse:x.taxUse || '', ic:x.ic || '', notes:x.notes || '', photos:x.photos || [], meta:x.meta || {}, sort:x.sort || 0});
  async function saveSpace(o){
    if (!canEditPlaces()) throw new Error('A store manager or the owner can change rooms.');
    const x = fromSpace(Object.assign({}, o, {id:o.id || (crypto.randomUUID ? crypto.randomUUID() : A.uid()), site:o.site || site0()}));
    if (!x.name || !String(x.name).trim()) throw new Error('Give it a name first.');
    if (x.sqft == null && x.len && x.wid) x.sqft = round1(x.len * x.wid);
    const st = store(), i = st.spaces.findIndex(y => y.id === x.id), before = i >= 0 ? st.spaces[i] : null;
    if (i >= 0) st.spaces[i] = x; else st.spaces.push(x); keep();
    if (A.demo) return x.id;
    try { await send({fn:'space_save', args:{p:toSpaceRow(x)}}); return x.id; }
    catch(e){ if (before) st.spaces[i] = before; else st.spaces = st.spaces.filter(y => y.id !== x.id); keep(); throw new Error(errText(e)); }
  }
  async function removeSpace(id){
    if (!canEditPlaces()) throw new Error('A store manager or the owner can change rooms.');
    const st = store(), x = st.spaces.find(y => y.id === id); if (!x) return;
    st.spaces.forEach(y => { if (y.parent === id) y.parent = x.parent; }); st.spaces = st.spaces.filter(y => y.id !== id);
    st.routines.forEach(r => { if (r.zone === id){ r.zone = null; r.where = {zone:null, text:r.whereText}; } }); keep();
    if (!A.demo) await send({fn:'space_remove', args:{p_id:id}});
  }
  const toRoutineRow = x => ({id:x.id, site:x.site || site0(), title:x.title, when:x.when || 'daily', day:x.day || '', role:x.role || 'staff', zone:x.zone || '', whereText:x.whereText || '', area:x.area || '',
    minutes:x.minutes ?? '', why:x.why || '', steps:x.steps || [], check:x.check || '', whatif:x.whatif || '', photo:x.photo || '', active:x.active !== false, source:x.source || 'typed', sort:x.sort || 0});
  async function saveRoutine(o){
    if (!canEditPlaces()) throw new Error('A store manager or the owner can change routines.');
    const z = o.where && o.where.zone !== undefined ? o.where.zone : o.zone, t = o.where && o.where.text !== undefined ? o.where.text : o.whereText;
    const x = fromRoutine(Object.assign({}, o, {id:o.id || (crypto.randomUUID ? crypto.randomUUID() : A.uid()), site:o.site || site0(), zone:z ?? null, whereText:t || ''}));
    if (!x.title || !String(x.title).trim()) throw new Error('Give the job a name first.');
    if (!FD.WHEN.some(w => w[0] === x.when)) x.when = 'daily';
    const st = store(), i = st.routines.findIndex(y => y.id === x.id), before = i >= 0 ? st.routines[i] : null;
    if (i >= 0) st.routines[i] = x; else st.routines.push(x); keep();
    if (A.demo) return x.id;
    try { await send({fn:'routine_save', args:{p:toRoutineRow(x)}}); return x.id; }
    catch(e){ if (before) st.routines[i] = before; else st.routines = st.routines.filter(y => y.id !== x.id); keep(); throw new Error(errText(e)); }
  }
  async function removeRoutine(id){
    if (!canEditPlaces()) throw new Error('A store manager or the owner can change routines.');
    const st = store(); st.routines = st.routines.filter(y => y.id !== id); keep();
    if (!A.demo) await send({fn:'routine_remove', args:{p_id:id}});
  }

  // ---------- server copy ----------
  async function pull(){
    if (!sb || A.demo) return false;
    const r = await sb.rpc('facts_read');
    if (r.error){ if (/could not find the function|schema cache|does not exist/i.test(r.error.message || '')){ live = false; return false; } throw r.error; }
    const d = r.data || {}, facts = {}, wasLive = live, before = JSON.stringify([cache.facts, cache.spaces, cache.routines]);
    (d.facts || []).forEach(x => { (facts[x.site] = facts[x.site] || {})[x.key] = {val:x.val, source:x.source, at:x.at, by:x.by || null}; });
    // anything still waiting to go up stays on top of the server copy
    const wait = cache.pending.slice();
    cache.rank = d.rank || 0; cache.facts = facts; cache.spaces = (d.spaces || []).map(fromSpace); cache.routines = (d.routines || []).map(fromRoutine);
    live = true;
    wait.forEach(op => { const a = op.args;
      if (op.fn === 'fact_set'){ const by = cache.facts[a.p_site] = cache.facts[a.p_site] || {}; if (a.p_val == null) delete by[a.p_key]; else by[a.p_key] = {val:a.p_val, source:a.p_source}; }
      if (op.fn === 'space_save'){ const x = fromSpace(a.p); cache.spaces = cache.spaces.filter(y => y.id !== x.id).concat([x]); }
      if (op.fn === 'routine_save'){ const x = fromRoutine(Object.assign({}, a.p, {when_kind:a.p.when, space_id:a.p.zone || null, where_text:a.p.whereText, done_check:a.p.check})); cache.routines = cache.routines.filter(y => y.id !== x.id).concat([x]); }
      if (op.fn === 'space_remove') cache.spaces = cache.spaces.filter(y => y.id !== a.p_id);
      if (op.fn === 'routine_remove') cache.routines = cache.routines.filter(y => y.id !== a.p_id); });
    keep();
    // The screen may have been drawn from the older device copy (or before the facts arrived at all): draw it again,
    // unless someone is typing (then the next screen change shows it). Playtest Dec 9: a saved checklist looked lost after reopening.
    if (!wasLive || before !== JSON.stringify([cache.facts, cache.spaces, cache.routines])) setTimeout(() => {
      const a = document.activeElement, typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'button' && a.value;
      // w29 (a07, a11, a12): this redraw kept nothing typed in a box no longer in focus; it now keeps it, like a sync redraw
      const app = document.getElementById('app'); if (!typing && app && !app.hidden) { try { A.keepTyped = true; A.route(); } catch(e){ console.error(e); } } }, 0);
    return true;
  }
  async function flush(){
    if (!sb || !cache.pending.length) return;
    const ops = cache.pending.splice(0); keep();
    for (const op of ops){ try { await call(op.fn, op.args); } catch(e){ if (offline(e)){ cache.pending.push(op); } else toast('A change to your store facts could not be saved: ' + errText(e)); } }
    keep();
  }

  // ---------- one-time move of old values into the facts ----------
  async function migrate(){
    if (!ready()) return 0;
    const s = site0(), st = store(), mark = st.migrated[s] || {};
    let n = 0;
    for (const k in LEGACY){
      if (mark[k] || !canWrite(k)) continue;
      const v = LEGACY[k](), cur = (st.facts[s] || {})[k];
      if (v != null && !cur && !problem(k, v)){ try { await set(k, v, {source:'migrated'}); n++; } catch(e){ continue; } }
      mark[k] = 1;
    }
    if (!mark.checklist && canEditPlaces()){
      const l = legacyChecklist();
      if (l && !st.routines.some(x => x.site === s && (x.when === 'open' || x.when === 'close'))){
        for (const part of ['open','close']) for (const [i, t] of (l[part] || []).entries()){ try { await saveRoutine({site:s, title:t, when:part, role:'staff', sort:i, source:'migrated'}); n++; } catch(e){} } }
      mark.checklist = 1;
    }
    // rooms the Space screen (space.js) kept on this device before facts.sql ran: state.spaces[site]
    if (!mark.spaces && canEditPlaces()){
      const loc = ((S().spaces || {})[s] || []).filter(x => x && x.name), ids = {};
      for (const x of loc){ if (st.spaces.some(y => y.id === x.id || (y.site === s && norm(y.name) === norm(x.name) && y.kind === (x.kind || 'room')))) continue;
        const id = crypto.randomUUID ? crypto.randomUUID() : A.uid(); ids[x.id] = id; }
      for (const x of loc){ if (!ids[x.id]) continue;
        try { await saveSpace(Object.assign({}, x, {id:ids[x.id], site:s, parent:x.parent ? (ids[x.parent] || x.parent) : null, source:'migrated'})); n++; } catch(e){} }
      mark.spaces = 1;
    }
    if (!mark.shelf && canEditPlaces()){
      const sh = cmp().shelf || {};
      for (const sec in sh){ if (sh[sec] != null && shelfFeet(sec) == null){ try { await setShelfFeet(sec, +sh[sec]); n++; } catch(e){} } }
      mark.shelf = 1;
    }
    st.migrated[s] = mark; keep();
    return n;
  }

  // ---------- start (called by sync.js once the login's level is known) ----------
  async function start(client){
    sb = client;
    // a staff login never keeps a copy of facts above its level (for example after a manager used this phone)
    try { await flush(); await pull(); await flush(); } catch(e){ /* offline: the device copy keeps working */ live = !!(cache.rank); }
    if (live){ const n = await migrate().catch(() => 0); if (n) toast('Moved ' + n + ' store fact' + (n === 1 ? '' : 's') + ' into one place. See Store facts.'); }
    setInterval(() => { if (document.visibilityState === 'visible') pull().catch(() => {}); }, 60000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') flush().then(pull).catch(() => {}); });
    window.addEventListener('online', () => flush().then(pull).catch(() => {}));
  }
  if (A.demo) A.afterAll(() => { migrate().catch(() => {}); });

  // ---------- "Where this is used" ----------
  // Wave 8 (zv317): only tools this store has on (no "Order a book for a customer" in a fabric shop)
  function usedBy(k){ const at = (FD.USEAT || {})[k] || {}; return (FD.USED[k] || []).filter(v => A.VIEWS[v] && (!A.viewOn || A.viewOn(v))).map(v => ({id:v, t:at[v] ? at[v][1] : A.VIEWS[v].t, ic:A.VIEWS[v].ic, href:at[v] ? at[v][0] : '#/'+v})); }
  function usedLine(k, here){
    const u = usedBy(k).filter(x => x.id !== here); if (!u.length) return null;
    return h('p',{class:'small muted factused'}, h('span',{'aria-hidden':'true'},'🔗 '), 'Also used by ', u.map((x, i) => [i ? (i === u.length - 1 ? ' and ' : ', ') : '', A.viewOn(x.id) ? h('a',{href:x.href}, x.t) : x.t]), '. Change it once and they all follow.');
  }

  // ---------- showing values ----------
  const t12 = t => { if (!t) return ''; const [hh, mm] = t.split(':').map(Number); return ((hh % 12) || 12) + (mm ? ':' + String(mm).padStart(2,'0') : '') + (hh < 12 ? ' AM' : ' PM'); };
  // Dec 27 (a04, a05, a06, a08): regular closed days. A week with open hours: a day with no hours is closed. No hours
  // typed yet: only the closed days are kept ({sun:null}) and the other days are left open. Screens ask closedDay(d)
  // (or A.storeShut(d), which adds "Closed that day"), never their own copy of the week.
  const WK = ['sun','mon','tue','wed','thu','fri','sat'];
  const anyOpen = w => !!w && typeof w === 'object' && WK.some(k => w[k]);
  function closedKeys(w){
    w = w === undefined ? get('hours.week') : w; if (!w || typeof w !== 'object') return [];
    const ks = anyOpen(w) ? WK.filter(k => !w[k]) : WK.filter(k => k in w && w[k] === null);
    return ks.length < 7 ? ks : [];
  }
  const closedDay = d => closedKeys().includes(WK[new Date(d + 'T12:00:00').getDay()]);
  // the week the hours editors start from: the typed hours, or a usual week with the closed days applied
  const weekFor = dflt => { const w = get('hours.week'); if (anyOpen(w)) return JSON.parse(JSON.stringify(w));
    const out = Object.assign({}, dflt); closedKeys(w).forEach(k => out[k] = null); return out; };
  async function setClosedDays(keys){
    if (keys.length >= 7) throw new Error('Tick only the days you are closed.');
    const had = get('hours.week'); let w;
    if (anyOpen(had)){ w = Object.assign({}, had);
      const n = {}; WK.forEach(k => { if (w[k]) n[JSON.stringify(w[k])] = (n[JSON.stringify(w[k])] || 0) + 1; });
      const pair = JSON.parse(Object.keys(n).sort((a, b) => n[b] - n[a])[0]);
      WK.forEach(k => { if (keys.includes(k)) w[k] = null; else if (!w[k]) w[k] = pair.slice(); }); }
    else { w = {}; keys.forEach(k => w[k] = null); }
    await set('hours.week', Object.keys(w).length ? w : null);
  }
  function hoursText(w){
    if (!w) return '';
    if (!anyOpen(w)){ const c = closedKeys(w); return c.length ? 'Closed ' + FD.DAYS.filter(x => c.includes(x[0])).map(x => x[1]).join(', ') + ' (open hours not typed yet)' : ''; }
    const parts = []; let i = 0; const D = FD.DAYS;
    while (i < D.length){ const x = w[D[i][0]], key = JSON.stringify(x || null); let j = i; while (j + 1 < D.length && JSON.stringify(w[D[j + 1][0]] || null) === key) j++;
      const days = D[i][1].slice(0, 3) + (j > i ? '–' + D[j][1].slice(0, 3) : '');
      parts.push(days + ' ' + (x ? t12(x[0]) + '–' + t12(x[1]) : 'closed')); i = j + 1; }
    return parts.join(', ');
  }
  function show(k, v){
    const f = F[k]; if (v == null || v === '') return '—';
    if (f.kind === 'sqft') return Math.round(v).toLocaleString() + ' sq ft';
    if (f.kind === 'percent') return Math.round(v * 1000) / 10 + '%';
    if (f.kind === 'money') return '$' + (+v).toLocaleString();
    if (f.kind === 'boolean') return v ? 'Yes' : 'No';
    if (f.kind === 'choice') return (f.opts.find(o => o[0] === v) || [v, v])[1];
    if (f.kind === 'hours') return hoursText(v);
    if (f.kind === 'map') return Object.entries(v).map(([u, n]) => ((FD.SPACE_USES[u] || {}).t || (FD.TAX_USES.find(t => t[0] === u) || [u, u])[1]) + ' ' + Math.round(n).toLocaleString()).join(' · ') + ' sq ft';
    if (k === 'people.team') return v + (v === 1 ? ' person' : ' people');
    if (k === 'vendors.list') return v + ' active';
    if (k === 'routines.open' || k === 'routines.close') return v + (v === 1 ? ' step' : ' steps');
    if (k === 'building.spaces') return v ? v + (v === 1 ? ' place' : ' places') : 'None yet';
    return String(v);
  }
  const SRCTXT = {typed:'✎ You typed it', voice:'🎙️ From what you said', photo:'📷 From a photo', import:'📥 Imported', migrated:'↪ Moved from an older screen', records:'🗂️ From your records',
    rooms:'🏠 Added up from your rooms', linked:'🔗 Kept on its own screen', default:'Starting value', legacy:'Still on an older screen', missing:'○ Not set yet'};

  // a small editor for one fact; calls done() after saving
  function editor(k, done){
    const f = F[k], cur = get(k), wrap = h('div',{class:'row facted'});
    let inp;
    if (f.kind === 'choice') inp = h('select',{'aria-label':f.t}, h('option',{value:''},'—'), f.opts.map(o => h('option',{value:o[0], selected:o[0] === cur}, o[1])));
    else if (f.kind === 'percent') inp = h('input',{type:'number', min:'0', max:'95', step:'1', value:cur != null ? Math.round(cur * 100) : '', 'aria-label':f.t + ' (percent)', style:'width:6rem'});
    else if (['number','sqft','money'].includes(f.kind)) inp = h('input',{type:'number', min:String(f.min ?? 0), step:'any', value:cur ?? '', 'aria-label':f.t, style:'width:8rem'});
    else if (f.kind === 'hours') return hoursEditor(k, done);
    else inp = h('input',{type:'text', maxlength:'400', value:cur ?? '', 'aria-label':f.t});
    const save = async () => {
      let v = inp.value.trim();
      v = v === '' ? null : f.kind === 'percent' ? +v / 100 : ['number','sqft','money'].includes(f.kind) ? +v : v;
      try { await set(k, v); toast('Saved. Everything that uses it now has it.'); done && done(); } catch(e){ said(msg, e); }
    };
    const msg = h('p',{class:'small savestate', role:'status'});
    inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); save(); } });
    wrap.append(inp, f.kind === 'percent' ? h('span',{class:'small'},'%') : f.kind === 'sqft' ? h('span',{class:'small'},'sq ft') : '', h('button',{class:'btn sm', type:'button', onclick:save}, 'Save'), msg);
    return wrap;
  }
  function hoursEditor(k, done){
    const cur = weekFor({mon:['10:00','18:00'], tue:['10:00','18:00'], wed:['10:00','18:00'], thu:['10:00','18:00'], fri:['10:00','18:00'], sat:['10:00','16:00'], sun:null});
    const w = JSON.parse(JSON.stringify(cur)), grid = h('div',{class:'hohours'});
    FD.DAYS.forEach(([d, name]) => { const x = w[d];
      const o = h('input',{type:'time', value:x ? x[0] : '10:00', 'aria-label':name + ' opens', disabled:!x}), c = h('input',{type:'time', value:x ? x[1] : '18:00', 'aria-label':name + ' closes', disabled:!x});
      const cb = h('input',{type:'checkbox', checked:!!x});
      const sync = () => { w[d] = cb.checked ? [o.value || '10:00', c.value || '18:00'] : null; o.disabled = c.disabled = !cb.checked; };
      cb.onchange = o.onchange = c.onchange = sync;
      grid.append(h('label',{class:'checkrow'}, cb, name), o, c); });
    const msg = h('p',{class:'small savestate', role:'status'});
    return h('div',{class:'grid'}, grid, h('div',{class:'row'}, h('button',{class:'btn sm', type:'button', onclick:async () => { msg.textContent = 'Saving…';
      try { await set(k, w); msg.textContent = '✓ Saved'; toast('Hours saved. Checklists, the handbook and Ask a question use them now.'); done && done(); } catch(e){ said(msg, e); } }}, 'Save hours'), msg));
  }
  // Wave 5 (zv294): every Save says how it went. A failure stays next to the button, not only in a passing toast.
  const said = (el, e) => { el.textContent = 'Not saved: ' + e.message; toast('Not saved: ' + e.message); };

  // ---------- "Say it": typed or spoken sentences into fields, with plain rules (no AI) ----------
  const DAYIX = {mon:0, tue:1, wed:2, thu:3, fri:4, sat:5, sun:6};
  const dayKey = w => { const m = String(w).toLowerCase().slice(0, 3); return m in DAYIX ? m : (m === 'thr' || m === 'thu' ? 'thu' : null); };
  const to24 = (hh, mm, ap, close, openH) => { hh = +hh; mm = +(mm || 0);
    if (ap) { ap = ap.toLowerCase(); if (ap.startsWith('p') && hh < 12) hh += 12; if (ap.startsWith('a') && hh === 12) hh = 0; }
    else if (close ? (hh <= 11 && (openH == null || hh <= openH)) || hh <= 9 : hh <= 6) hh += 12; // "10 to 6" means 10 AM to 6 PM
    return String(hh).padStart(2,'0') + ':' + String(mm).padStart(2,'0'); };
  const DAYRE = '(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*';
  const TRE = '(\\d{1,2})(?::(\\d{2}))?\\s*(a\\.?m\\.?|p\\.?m\\.?)?';
  function parse(text, base){
    // Wave 5 (zv294): "Sunday noon to 5pm" was read as closed on Sunday. Noon is 12 PM.
    const t = ' ' + String(text || '').replace(/\s+/g, ' ').replace(/\b(?:12\s*)?(?:noon|midday)\b/gi, '12pm') + ' ', low = t.toLowerCase(), out = [];
    const add = (key, val, said) => { if (F[key] && !problem(key, val) && !out.some(x => x.key === key)) out.push({key, val, said:said.trim()}); };
    const numOf = s => +String(s).replace(/,/g, '');
    // square feet
    const sq = /(\d[\d,]*(?:\.\d+)?)\s*(?:sq\.?\s*f(?:ee)?t\.?|square\s*f(?:ee|oo)t|sf\b)/gi; let m;
    while ((m = sq.exec(t))){ const before = low.slice(Math.max(0, m.index - 60), m.index), n = numOf(m[1]);
      if (/sell|sales|store floor|shop floor|retail/.test(before)) add('building.sales_floor_sqft', n, m[0]);
      else if (/building|total|whole|all/.test(before)) add('building.total_sqft', n, m[0]); }
    // rooms: "the front room is 20 by 30"
    const rm = /\b(?:the\s+)?([a-z][a-z ]{1,30}?\s(?:room|area|office|kitchen|basement|attic|apartment(?: [a-c])?|stockroom|back room))\s+(?:is\s+)?(?:about\s+)?(\d+(?:\.\d+)?)\s*(?:ft|feet|')?\s*(?:x|by)\s*(\d+(?:\.\d+)?)/gi;
    while ((m = rm.exec(t))){ const name = m[1].trim().replace(/^((the|our|my|and|then|also|plus|a|an)\s+)+/i, ''); const len = +m[2], wid = +m[3];
      if (len > 0 && wid > 0 && len < 1000 && wid < 1000) out.push({space:{name:name.charAt(0).toUpperCase() + name.slice(1), kind:'room', len, wid, sqft:round1(len * wid),
        use:/apartment|airbnb|rental/i.test(name) ? 'rental' : /office/i.test(name) ? 'office' : /stock|back room|storage|basement|attic/i.test(name) ? 'stock' : /kitchen/i.test(name) ? 'kitchen' : 'sales'}, said:m[0].trim()}); }
    // hours: "Monday through Friday 10 to 6", "Saturday 10-4", "closed Sundays"
    const g0 = get('hours.week'), had = base || (anyOpen(g0) ? g0 : null), w = Object.assign({}, had || g0 || {}); let hoursHit = [], spans = 0;
    const span = new RegExp(DAYRE + '(?:\\s*(?:-|–|to|through|thru)\\s*' + DAYRE + ')?\\s*(?:from\\s*)?' + TRE + '\\s*(?:-|–|to|until|till)\\s*' + TRE, 'gi');
    while ((m = span.exec(t))){ const a = dayKey(m[1]), b = m[2] ? dayKey(m[2]) : a; if (a == null || b == null) continue;
      const o = to24(m[3], m[4], m[5], false), c = to24(m[6], m[7], m[8], true, +o.slice(0, 2));
      for (let i = DAYIX[a]; ; i = (i + 1) % 7){ w[FD.DAYS[i][0]] = [o, c]; if (i === DAYIX[b]) break; }
      hoursHit.push(m[0]); spans++; }
    // Dec 27 (a05): times before days, "open 10 to 6 Monday to Saturday" (only when no day-first hours were heard)
    const span2 = new RegExp(TRE + '\\s*(?:-|–|to|until|till)\\s*' + TRE + '\\s*(?:on\\s+|every\\s+|,\\s*)?' + DAYRE + '(?:\\s*(?:-|–|to|through|thru)\\s*' + DAYRE + ')?', 'gi');
    const dayFirst = spans;
    while (!dayFirst && (m = span2.exec(t))){ const a = dayKey(m[7]), b = m[8] ? dayKey(m[8]) : a; if (a == null || b == null) continue;
      const o = to24(m[1], m[2], m[3], false), c = to24(m[4], m[5], m[6], true, +o.slice(0, 2));
      for (let i = DAYIX[a]; ; i = (i + 1) % 7){ w[FD.DAYS[i][0]] = [o, c]; if (i === DAYIX[b]) break; }
      hoursHit.push(m[0]); spans++; }
    const shut = new RegExp('closed\\s+(?:on\\s+)?' + DAYRE + '(?:\\s*(?:and|&|,)\\s*' + DAYRE + ')?', 'gi');
    while ((m = shut.exec(t))){ [m[1], m[2]].filter(Boolean).forEach(d => { const k = dayKey(d); if (k) w[k] = null; }); hoursHit.push(m[0]); }
    // "closed Monday" alone, with no hours known yet, must not mark every other day closed
    if (hoursHit.length && (spans || had)){ FD.DAYS.forEach(([d]) => { if (!(d in w)) w[d] = null; }); add('hours.week', w, hoursHit.join('; ')); }
    // margin
    if ((m = /(\d{1,2}(?:\.\d)?)\s*%\s*(?:gross\s*)?margin|margin\s*(?:target\s*)?(?:of|is|at|to)?\s*(?:at\s*least\s*)?(\d{1,2}(?:\.\d)?)\s*%/i.exec(t))) add('money.margin_target', +(m[1] || m[2]) / 100, m[0]);
    // place
    if ((m = /\b([A-Z][a-z]+)\s+County\b/.exec(t))) add('business.county', m[1], m[0]);
    if ((m = /\bin\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?),?\s+(A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\b/.exec(t))){ add('business.city', m[1], m[0]); add('business.state', m[2], m[0]); }
    if ((m = /(?:opened|started|founded|since|open since)\s+(?:in\s+)?((?:18|19|20)\d\d)\b/i.exec(t))) add('business.year_started', +m[1], m[0]);
    if ((m = /\bi\s+(?:usually\s+)?work\s+(?:about\s+|around\s+)?(\d{1,3})\s*hours/i.exec(t))) add('owner.hours_per_week', +m[1], m[0]);
    if ((m = /\b(?:we|i)\s+own\s+(?:the|our|this)\s+building/i.exec(t))) add('building.ownership', 'own', m[0]);
    else if ((m = /\b(?:we|i)\s+(?:rent|lease)\b/i.exec(t))) add('building.ownership', 'rent', m[0]);
    if ((m = /\b(?:in|inside)\s+(?:the\s+)?downtown/i.exec(t))) add('business.downtown', 'yes', m[0]);
    if ((m = /\bhistoric\s+(?:building|district)/i.exec(t))) add('building.historic', 'yes', m[0]);
    // fixp14 (p31): "We deliver within 5 miles for $5, Sam drives Saturdays" (local delivery the store does itself)
    if (/\bdeliver(?:s|y|ies|ing)?\b/i.test(t)){
      if ((m = /\b(?:within|up to|inside)\s+(\d{1,3}(?:\.\d)?)\s*(miles?|mi\b|km\b|kilometers?)/i.exec(t))) add('delivery.area', 'Within ' + m[1] + ' ' + (/^k/i.test(m[2]) ? 'km' : +m[1] === 1 ? 'mile' : 'miles') + ' of the store', m[0]);
      if ((m = /\bfree\s+(?:local\s+)?delivery\b|\bdeliver\w*\b[^.$]{0,40}?\bfree\b/i.exec(t))) add('delivery.fee', 0, m[0]);
      else if ((m = /\bdeliver\w*\b[^.$]{0,40}?\b(?:for|costs?|is|fee(?: is| of)?)\s*\$\s*(\d{1,3}(?:\.\d{2})?)|\$\s*(\d{1,3}(?:\.\d{2})?)\s*(?:for\s+)?(?:local\s+)?deliver/i.exec(t))) add('delivery.fee', +(m[1] || m[2]), m[0]);
      if ((m = /\b([A-Z][a-z]+)\s+(?:drives|delivers|does (?:the )?deliver(?:y|ies))\b(?:\s+(?:on\s+|every\s+)?(\b(?:[Mm]on|[Tt]ue|[Ww]ed|[Tt]hu|[Ff]ri|[Ss]at|[Ss]un)[a-z]*(?:\s*(?:,|and|&)\s*(?:[Mm]on|[Tt]ue|[Ww]ed|[Tt]hu|[Ff]ri|[Ss]at|[Ss]un)[a-z]*)*))?/.exec(t)))
        add('delivery.who', m[1] + (m[2] ? ' drives on ' + m[2].replace(/\b[a-z]/g, c => c.toUpperCase()) : ' drives'), m[0]); }
    return out;
  }

  function sayCard(done){
    const ta = h('textarea',{rows:'3', maxlength:'2000', placeholder:'For example: The front room is 20 by 30, the back room is 12 by 15. We\'re open Tuesday through Friday 9 to 5, Saturday 9 to 3, closed Sunday and Monday. We aim for 45% margin. We rent the building, in Pine Falls, WI, Birch County.', 'aria-label':'Say or type facts about your store'});
    const res = h('div',{class:'grid'});
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const mic = Rec ? h('button',{class:'btn ghost sm', type:'button', onclick:() => { try { const r = new Rec(); r.lang = 'en-US'; r.interimResults = false;
      r.onresult = e => { ta.value = (ta.value ? ta.value + ' ' : '') + e.results[0][0].transcript; read(); }; r.onerror = () => toast('Couldn\'t hear that. Try again, or type it.'); r.start(); mic.textContent = '🎙️ Listening…'; r.onend = () => mic.textContent = '🎙️ Say it'; } catch(e){ toast('Talking isn\'t available in this browser. Type it instead.'); } }}, '🎙️ Say it') : null;
    function read(){
      const found = parse(ta.value); res.replaceChildren();
      if (!ta.value.trim()) return;
      if (!found.length){ res.append(h('p',{class:'small'},'Nothing the app recognizes yet. Try a size ("the front room is 20 by 30"), hours ("open Monday to Friday 10 to 6"), a margin ("50% margin") or delivery ("we deliver within 5 miles for $5").')); return; }
      const ticks = found.map(x => { const cb = h('input',{type:'checkbox', checked:true}); const ok = x.key ? canWrite(x.key) : canEditPlaces();
        if (!ok) cb.checked = cb.disabled = true;
        return {x, cb, row:h('label',{class:'checkrow'}, cb, h('span',null, h('b',null, x.key ? F[x.key].t + ': ' : 'New room: '), x.key ? show(x.key, x.val) : x.space.name + ', ' + x.space.len + ' × ' + x.space.wid + ' ft = ' + x.space.sqft.toLocaleString() + ' sq ft (' + FD.SPACE_USES[x.space.use].t.toLowerCase() + ')',
          h('span',{class:'small muted'}, ' · heard "' + x.said + '"'), ok ? null : h('span',{class:'small'}, ' (a manager or the owner saves this)')))}; });
      res.append(h('p',{class:'small'}, h('b',null,'Here\'s what the app heard.'), ' Untick anything that\'s wrong, then save. Nothing is saved until you do.'), ...ticks.map(x => x.row),
        h('button',{class:'btn', type:'button', onclick:async () => { let n = 0;
          for (const {x, cb} of ticks){ if (!cb.checked || cb.disabled) continue;
            try { if (x.key) await set(x.key, x.val, {source:'voice'}); else await saveSpace(Object.assign({site:site0(), source:'voice'}, x.space)); n++; } catch(e){ toast(e.message); } }
          if (n){ toast('Saved ' + n + '. Every screen that uses them has them now.'); ta.value = ''; done && done(); }
          else if (!ticks.some(t => t.cb.checked && !t.cb.disabled)) toast('Nothing saved: tick a line first.'); }}, 'Save these'));
    }
    ta.addEventListener('input', () => { clearTimeout(ta._t); ta._t = setTimeout(read, 500); });
    return h('div',{class:'card grid factsay'}, h('h2',null,'Tell the app in your own words'),
      h('p',{class:'small muted'}, 'Talk or type the way you\'d tell a new manager. The app picks out sizes, hours, margin and place with plain rules, shows you what it heard, and saves only what you tick.'),
      ta, h('div',{class:'row'}, mic, h('button',{class:'btn ghost sm', type:'button', onclick:read}, 'Read it')), res);
  }

  // ---------- rooms editor (#/facts/rooms) ----------
  function roomsView(v){
    v.append(head('This store · ' + siteName(), 'Rooms and sections', 'Each room once, with its size and what it\'s used for. Every screen that needs a size adds it up from here: How you compare, the tax split, licenses, and where things are for training.'));
    const back = h('p',null, h('a',{href:'#/facts'},'← All store facts'));
    v.append(back);
    if (!ready()){ v.append(notReady()); return; }
    const list = spaces(), edit = canEditPlaces(), byId = {}; list.forEach(x => byId[x.id] = x);
    const top = list.filter(x => !x.parent || !byId[x.parent]), kids = id => list.filter(x => x.parent === id);
    const tot = info('building.total_sqft'), sales = info('building.sales_floor_sqft'), shelf = info('building.shelf_ft');
    v.append(h('div',{class:'card factsum'}, h('div',{class:'row'},
      h('div',null, h('span',{class:'small muted'},'Whole building'), h('b',{class:'big'}, show('building.total_sqft', tot.val))),
      h('div',null, h('span',{class:'small muted'},'Selling floor'), h('b',{class:'big'}, show('building.sales_floor_sqft', sales.val))),
      h('div',null, h('span',{class:'small muted'},'Feet of shelf'), h('b',{class:'big'}, shelf.val != null ? Math.round(shelf.val) + ' ft' : '—'))),
      get('building.sqft_by_use') ? h('p',{class:'small'}, show('building.sqft_by_use', get('building.sqft_by_use'))) : null,
      canSee('building.sqft_by_tax_use') && get('building.sqft_by_tax_use') ? h('p',{class:'small'}, h('b',null,'For the tax split: '), show('building.sqft_by_tax_use', get('building.sqft_by_tax_use')), h('span',{class:'muted'},' (ask your tax preparer before you rely on it)')) : null,
      usedLine('building.sales_floor_sqft', 'facts')));
    const row = (x, depth) => { const u = FD.SPACE_USES[x.use] || FD.SPACE_USES.other;
      const bits = [x.sqft != null ? Math.round(x.sqft).toLocaleString() + ' sq ft' : null, x.len && x.wid ? x.len + ' × ' + x.wid + ' ft' : null, x.shelfFt != null ? x.shelfFt + ' ft of shelf' : null,
        x.level != null ? (x.level <= 0 ? 'basement' : 'floor ' + x.level) : null, x.customer ? 'customers come here' : null].filter(Boolean).join(' · ');
      return h('div',{class:'item factroom', style:'margin-left:' + (depth * 1.2) + 'rem'}, h('div',{class:'row'}, h('b',null, (x.ic || u.ic) + ' ' + x.name), h('span',{class:'chip'}, u.t)),
        bits ? h('span',{class:'small muted'}, bits) : null, x.notes ? h('span',{class:'small'}, x.notes) : null,
        edit ? h('div',{class:'row'}, h('button',{class:'linkbtn small', type:'button', onclick:() => form(x)}, 'Change'),
          x.kind !== 'section' && x.kind !== 'spot' ? h('button',{class:'linkbtn small', type:'button', onclick:() => form({parent:x.id, kind:'section', use:x.use})}, '+ Section inside') : null,
          h('button',{class:'linkbtn small', type:'button', onclick:async () => { if (!confirm('Remove ' + x.name + '? Anything inside it moves up a level.')) return; try { await removeSpace(x.id); A.route(); } catch(e){ toast(e.message); } }}, 'Remove')) : null); };
    const tree = h('div',{class:'list'});
    const walk = (x, d) => { tree.append(row(x, d)); kids(x.id).forEach(k => walk(k, d + 1)); };
    top.forEach(x => walk(x, 0));
    if (!list.length) tree.append(h('p',{class:'muted'}, 'No rooms yet. Start with the room customers walk into first. A tape measure and two numbers (length and width) is all it takes.'));
    const box = h('div');
    function form(x){
      x = Object.assign({kind:'room', use:'sales'}, x || {});
      const f = h('form',{class:'card grid'}, h('h2',null, x.id ? 'Change ' + x.name : x.kind === 'section' ? 'Add a section' : 'Add a room'),
        h('div',{class:'grid g2'},
          h('label',{class:'f'},'Name', h('input',{name:'name', type:'text', maxlength:'80', required:true, value:x.name || '', placeholder:x.kind === 'section' ? 'Manga wall' : 'Front room'})),
          h('label',{class:'f'},'What it is', h('select',{name:'kind'}, FD.SPACE_KINDS.map(([k, t]) => h('option',{value:k, selected:k === x.kind}, t)))),
          h('label',{class:'f'},'Used for', h('select',{name:'use'}, Object.entries(FD.SPACE_USES).map(([k, u]) => h('option',{value:k, selected:k === x.use}, u.ic + ' ' + u.t)))),
          h('label',{class:'f'},'Inside', h('select',{name:'parent'}, h('option',{value:''},'Nothing (top level)'), list.filter(y => y.id !== x.id).map(y => h('option',{value:y.id, selected:y.id === x.parent}, y.name)))),
          h('label',{class:'f'},'Length (ft)', h('input',{name:'len', type:'number', min:'0', step:'0.5', value:x.len ?? ''})),
          h('label',{class:'f'},'Width (ft)', h('input',{name:'wid', type:'number', min:'0', step:'0.5', value:x.wid ?? ''})),
          h('label',{class:'f'},'Square feet', h('input',{name:'sqft', type:'number', min:'0', step:'1', value:x.sqft ?? '', placeholder:'Length × width'}), h('span',{class:'small muted'},'Leave empty and the app multiplies length by width. Sections inside a room don\'t add to the building.')),
          h('label',{class:'f'},'Feet of shelf', h('input',{name:'shelfFt', type:'number', min:'0', step:'1', value:x.shelfFt ?? ''}), h('span',{class:'small muted'},'Add up the shelf runs, one shelf high (a 3 ft bay with 6 shelves = 18 ft).')),
          h('label',{class:'f'},'Floor', h('input',{name:'level', type:'number', min:'-3', max:'30', step:'1', value:x.level ?? '', placeholder:'1 = street level, 0 = basement'})),
          canSee('building.sqft_by_tax_use') ? h('label',{class:'f'},'For taxes it counts as', h('select',{name:'taxUse'}, h('option',{value:''},'Same as its use'), FD.TAX_USES.map(([k, t]) => h('option',{value:k, selected:k === x.taxUse}, t)))) : null),
        h('label',{class:'checkrow'}, h('input',{type:'checkbox', name:'customer', checked:!!x.customer}), 'Customers come in here'),
        h('label',{class:'f'},'Notes', h('textarea',{name:'notes', rows:'2', maxlength:'1000'}, x.notes || '')),
        h('div',{class:'row'}, h('button',{class:'btn', type:'submit'},'Save'), h('button',{class:'btn quiet', type:'button', onclick:() => box.replaceChildren()},'Cancel')));
      f.addEventListener('submit', async e => { e.preventDefault(); const d = new FormData(f), n = k => d.get(k) === '' || d.get(k) == null ? null : +d.get(k);
        const o = Object.assign({}, x, {name:String(d.get('name')).trim(), kind:d.get('kind'), use:d.get('use'), parent:d.get('parent') || null, len:n('len'), wid:n('wid'), sqft:n('sqft'),
          shelfFt:n('shelfFt'), level:n('level'), customer:!!d.get('customer'), notes:String(d.get('notes') || '').trim()});
        if (d.has('taxUse')) o.taxUse = d.get('taxUse') || null;
        if (o.sqft == null && o.len && o.wid) o.sqft = round1(o.len * o.wid);
        try { await saveSpace(o); toast('Saved. Sizes everywhere add up from it now.'); A.route(); } catch(err){ toast(err.message); } });
      box.replaceChildren(f); f.querySelector('input[name=name]').focus();
    }
    v.append(h('div',{class:'card'}, h('h2',null,'Your building'), tree, edit ? h('div',{class:'row'}, h('button',{class:'btn', type:'button', onclick:() => form()}, '+ Add a room')) : h('p',{class:'small muted'},'A store manager or the owner adds and changes rooms.')), box);
    if (edit) v.append(sayCard(() => A.route()));
  }

  function notReady(){
    return h('div',{class:'card warn', role:'note'}, h('p',null, h('b',null,'One step left: '), 'store facts need their place in your database. The owner runs supabase/facts.sql once in Supabase (2 minutes). Until then each screen keeps using its own copy, and nothing is lost.'),
      A.sqlLinks ? A.sqlLinks('facts.sql') : null);
  }

  // ---------- the screen ----------
  let closedGo = false;
  window.addEventListener('hashchange', () => { closedGo = false; });
  function view(v){
    if (A.param() === 'rooms') return roomsView(v);
    v.append(head('This store · ' + (siteName() || A.site().name), 'Your store, once', 'Tell the app each thing about your store one time. Every screen that needs it reads it from here, so nothing is typed twice and nothing drifts.'));
    if (!ready()) v.append(notReady());
    const mine = rankNow(), open = openFacts;
    // Wave 5 (zv294): "Add" opened the editor, and the next redraw closed it, so Add seemed to do nothing. Saving closes it.
    const draw = () => { Object.keys(open).forEach(k => delete open[k]); A.route(); };
    // how much the app knows: warm, never a scold
    const told = Object.keys(F).filter(k => !F[k].linked && !F[k].secret && !(F[k].calc && F[k].kind === 'map') && canSee(k));
    const have = told.filter(k => has(k)).length;
    if (ready()) v.append(h('div',{class:'card factprog'}, h('div',{class:'row'}, h('b',null, have === told.length ? 'The app knows your store. 🎉' : 'The app knows ' + have + ' of ' + told.length + ' things about your store'),
      h('span',{class:'bar','aria-hidden':'true'}, h('i',{style:'width:' + Math.round(100 * have / Math.max(1, told.length)) + '%'}))),
      h('p',{class:'small muted'}, have === told.length ? 'Change anything here and every screen that uses it follows.' : 'No rush. Each one you add fills in the screens that use it, and you never type it again.')));
    if (ready() && mine >= 3) v.append(sayCard(draw));
    FD.GROUPS.forEach(g => {
      const keys = Object.keys(F).filter(k => F[k].g === g.id && canSee(k) && !(F[k].calc && F[k].kind === 'map'));
      if (!keys.length) return;
      const card = h('div',{class:'card factgroup', id:'facts-' + g.id}, h('h2',null, h('span',{'aria-hidden':'true'}, g.ic + ' '), g.t), h('p',{class:'small muted'}, g.what));
      if (g.id === 'building') card.append(h('p',null, h('a',{class:'btn ghost sm', href:A.VIEWS.space && A.viewOn('space') ? '#/space' : '#/facts/rooms'}, '🏠 Rooms and sections (' + spaces().length + ')'), ' ', h('span',{class:'small muted'}, 'Sizes below add up from your rooms.')));
      keys.forEach(k => { const f = F[k], x = info(k), slot = h('div');
        const value = f.secret ? h('span',{class:'muted'}, 'Kept private') : h('b',null, show(k, x.val));
        const link = k === 'building.spaces' && A.VIEWS.space && A.viewOn('space') ? '#/space' : f.linked;
        // Wave 4 (zv280): a fact kept on another screen names that screen and links to it ("Kept on its own screen" said neither)
        const lid = (f.linked && (f.linked.match(/^#\/([a-z]+)/) || [])[1]) || '', lon = f.linked && (A.viewOn(lid) || f.linked.startsWith('#/facts'));
        const where = lon && A.VIEWS[lid] && lid !== 'facts' ? A.VIEWS[lid].t : null;
        const act = f.linked ? (lon ? h('a',{class:'linkbtn small', href:link, 'aria-label':(where ? 'Change it on ' + where : 'Open')}, where && x.src === 'linked' && LINKED[k] ? 'Change' : 'Open') : null)
          : (canWrite(k) && !(x.src === 'rooms') ? h('button',{class:'linkbtn small', type:'button', 'aria-expanded':String(!!open[k]), onclick:e => { const on = !open[k]; open[k] = on; e.target.setAttribute('aria-expanded', String(on));
            e.target.textContent = on ? 'Close' : x.val == null ? 'Add' : 'Change'; slot.replaceChildren(on ? editor(k, draw) : ''); const f = on && slot.querySelector('input,select'); if (f) f.focus(); }}, open[k] ? 'Close' : x.val == null ? 'Add' : 'Change') : null);
        if (act && open[k] && !f.linked) slot.append(editor(k, draw));
        const u = usedBy(k).filter(y => y.id !== 'facts');
        // Wave 8 (zv317): book-trade words (SAN, a bookstore example) only for a bookstore
        const book = A.words().isBook, lbl = !book && f.tAny ? f.tAny : f.t, help = !book && f.helpAny ? f.helpAny : f.help;
        card.append(h('div',{class:'factrow'}, h('div',{class:'factline'}, h('span',{class:'factlbl'}, lbl), value, act),
          h('p',{class:'small muted factmeta'}, where && x.src === 'linked' ? ['🔗 Changed on ', h('a',{href:link}, (A.VIEWS[lid].area === 'settings' || lid === 'setup' ? 'Settings › ' : '') + where)] : SRCTXT[x.src] || '', x.at && x.src !== 'linked' ? ' · ' + A.fmtDate(String(x.at).slice(0, 10)) : '',
            u.length ? [' · 🔗 Used by ', u.map((y, i) => [i ? ', ' : '', A.viewOn(y.id) ? h('a',{href:y.href}, y.t) : y.t])] : null),
          help && helpNew() && !f.linked ? h('p',{class:'small factmeta'}, help) : null, slot)); });
      if (keys.includes('hours.week')) card.append(closedRow(draw));
      v.append(card);
    });
    // w24 (a05, a06, a08): "Set regular closed days ›" (#/facts/closed) opens on that row, once per visit
    if (A.param() === 'closed' && !closedGo) setTimeout(() => { const r = document.getElementById('facts-closed');
      if (r && !closedGo){ closedGo = true; r.scrollIntoView({block:'center'}); const b = r.querySelector('input'); if (b) b.focus({preventScroll:true}); } }, 0);
    v.append(h('p',{class:'small muted'}, '🔒 Each fact shows only to the levels that need it: open hours and rooms to everyone, the margin target to shift leads and up, your own hours and whether you own the building to you only. Passwords, bank and card numbers never go here.'));
  }
  // Dec 27 (a04, a05, a06, a08): "We're closed Sundays", said once. Weekly, Today, drawer reminders, the Close card and
  // the Schedule all believe it.
  function closedRow(done){
    const on = closedKeys(), can = canWrite('hours.week'), msg = h('p',{class:'small savestate', role:'status'});
    const nm = FD.DAYS.filter(x => on.includes(x[0])).map(x => x[1]).join(', ') || 'None';
    const boxes = FD.DAYS.map(([d, n]) => h('label',{class:'checkrow'}, h('input',{type:'checkbox', value:d, checked:on.includes(d)}), n.slice(0, 3)));
    const save = async () => { msg.textContent = 'Saving…';
      try { await setClosedDays(boxes.map(b => b.firstChild).filter(c => c.checked).map(c => c.value)); msg.textContent = '✓ Saved';
        toast('Saved. Those days are not counted as missing, and the Schedule shows them closed.'); done && done(); } catch(e){ said(msg, e); } };
    return h('div',{class:'factrow closeddays', id:'facts-closed'}, h('div',{class:'factline'}, h('span',{class:'factlbl'}, 'Regular closed days'), h('b',null, nm)),
      can ? h('div',{class:'row'}, boxes, h('button',{class:'btn sm', type:'button', onclick:save}, 'Save closed days'), msg) : null);
  }
  const openFacts = {}; // editors open on Store facts, kept across a redraw
  const helpNew = () => !(A.helpLevel && A.helpLevel() === 'expert');

  // ---------- AI help: one store setting every AI feature checks (fact ai.help; the Edge Functions check it too) ----------
  const aiMode = () => { const v = get('ai.help'); return v === 'off' || v === 'own' ? v : 'built'; };
  // The plan pays for the app's AI up to a monthly budget (supabase/functions/_shared/aimeter.mjs). When the server
  // answers "ai-cap" this device remembers it for the rest of the month, so screens go straight to the by-hand way.
  const month = () => new Date().toISOString().slice(0, 7), CAPKEY = 'shop-steady-ai-cap';
  const capped = () => { try { return localStorage.getItem(CAPKEY) === month(); } catch(e){ return false; } };
  const noNet = () => typeof navigator !== 'undefined' && navigator.onLine === false;
  A.ai = {
    mode: aiMode,
    builtIn: () => aiMode() === 'built',
    // Built in AND reachable right now: online and inside this month's AI budget. Every AI button checks this, and
    // every one of them has a by-hand way that works with no AI and no internet.
    ready: () => aiMode() === 'built' && !noNet() && !capped(),
    capped,
    // why the by-hand way is showing, as the start of a sentence
    why: () => aiMode() === 'built' && noNet() ? 'You\'re offline' : aiMode() === 'built' && capped() ? 'This month\'s AI help is used up' : 'This store runs without AI',
    noteCap: () => { try { localStorage.setItem(CAPKEY, month()); } catch(e){} },
    // the plain line a screen shows in place of its AI button
    offLine: what => aiMode() === 'built' && noNet()
      ? (what ? what + ' needs the internet. ' : '') + 'You\'re offline: do it by hand here, nothing is lost. It comes back when you\'re online.'
      : aiMode() === 'built' && capped()
      ? (what ? what + ' uses AI, and ' : '') + 'this month\'s AI help is used up (it comes back on the 1st). Do it by hand here; nothing is lost.'
      : (what ? what + ' uses AI, and this store runs without the app\'s AI. ' : 'This store runs without the app\'s AI. ') +
      (aiMode() === 'own' ? 'Use your own AI on Connect your AI, or do it by hand here.' : 'Do it by hand here; nothing is lost.'),
    settingHref: '#/facts'
  };

  A.storeShut = d => closedDay(d) || !!((((S().shifts || {}).closed || {})[S().site] || {})[d] || (((S().duties || {})[S().site] || {}).shut || {})[d]);
  // fixp14 (p31): the store's local delivery in one line, for the Online orders guide and Ask the app ('' when not told)
  A.deliveryLine = () => { if (!ready()) return ''; const ar = get('delivery.area'), fee = get('delivery.fee'), who = get('delivery.who');
    if (!ar && fee == null && !who) return '';
    return 'Our local delivery: ' + [ar, fee == null ? '' : +fee === 0 ? 'free' : A.money(+fee) + ' fee', who].filter(Boolean).join(' · ') + '. Orders and the fee go through Shopify.'; };
  A.facts = {get, info, has, set, ready, problem, parse, show, hoursText, closedKeys, closedDay, setClosedDays, weekFor, spaces, saveSpace, removeSpace, floorZones, shelfFeet, setShelfFeet, sectionFor,
    routines, saveRoutine, removeRoutine, checklist, setChecklist, usedBy, usedLine, canWrite, canEditPlaces, start, pull, flush, migrate, editor};
  A.floorZones = floorZones;
  A.register({id:'facts', name:'Store facts', what:'Everything about your store told once (rooms and sizes, hours, place, margin target, routines) and reused by every screen.', tiers:['staff','lead','manager','owner'],
    views:{facts:{t:'Store facts', ic:'🧱', render:view, min:'lead', area:'settings', group:'This store'}}});
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('facts')) t.modules.push('facts'); });
  A.afterAll(() => { if (A.addScreenTips) A.addScreenTips({facts:'Each thing about your store, told once. Change it here and every screen that uses it follows. "Also used by" shows where.'}); });
})();
