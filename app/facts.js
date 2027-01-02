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
    // Texas: "A child who is 16 or 17 has no restrictions on the number of hours or times of day they may work" (read Jan 1, 2027)
    if (st.code === 'TX') return {nm, t:'Texas sets no limit on hours or times of day for 16 and 17 year olds. Dangerous jobs, and driving on public roads for work, are not allowed under 18. Your city may have a curfew.',
      u:'https://www.twc.texas.gov/programs/wage-and-hour/texas-child-labor-law', link:'Texas rules for workers under 18 ›'};
    return {nm, t:'Check '+nm+'\'s rules for 16 and 17 year olds (hours, late nights, breaks)'+(TEEN_AGENCY[st.code] ? ', set by the '+TEEN_AGENCY[st.code] : '')+'.',
      u:'https://www.dol.gov/agencies/whd/state/child-labor'}; };
  A.teenLink = () => { const r = A.teenRule(); return A.h('a',{href:r.u,target:'_blank',rel:'noopener',class:'teenlink'}, r.link || r.nm+'\'s rules for minors\' hours ›'); };

  // Wave 9 (zv323, zv324; council r126 A): one sales tax rate per store, read by every screen (customer orders, Ring
  // up a sale, Money, Today's sales, Set it up for me). Saved in the three places older screens kept it, so they agree.
  // storeTax: the saved rate or null. Nothing is guessed here.
  A.storeTax = site => {
    const s = A.state(); site = site || s.site;
    const r = ((((s.register || {}).sites || {})[site] || {}).set || {}).tax,
      c = ((s.cashflow || {})[site] || {}).taxPct, o = ((s.people || {}).margin || {}).taxPct;
    return [r, c, o].map(num).find(x => x != null) ?? (noSalesTax(site) ? 0 : null);
  };
  // Jan 1 2027 (round 3, an Oregon store): states with no sales tax. Nothing to collect or file, so no screen asks for a
  // rate, a schedule or a due day. Read that day: sos.oregon.gov/business/information-center/pages/relocating-business.aspx
  // ("Oregon has no sales tax"); revenue.mt.gov/taxes/general-sales-tax; revenue.delaware.gov (Step 4: Gross Receipts
  // Taxes); gc.nh.gov RSA 78-E:1 ("does not impose a
  // traditional broad-based sales and use tax"). Alaska is not here: many of its cities have one.
  // A rate over 0 the owner saved wins (a Montana resort town, a second state's permit).
  const NO_SALES = ['DE', 'MT', 'NH', 'OR'];
  const noSalesTax = site => { const s = A.state(), id = site || s.site;
    if (!NO_SALES.includes(taxState().code)) return false;
    const own = ((((s.register || {}).sites || {})[id] || {}).set || {}).tax, cf = ((s.cashflow || {})[id] || {}).taxPct, m = ((s.people || {}).margin || {}).taxPct;
    return ![own, cf, m].some(x => num(x) > 0); };
  A.noSalesTax = noSalesTax;
  // "Oregon has no sales tax: nothing to collect, file or pay." Delaware's own tax on sales is the seller's, so it is named.
  A.noSalesTaxIn = code => NO_SALES.includes(code); // the state alone, whatever rate is saved
  A.noSalesTaxSay = code => { const c = code || taxState().code;
    return US[c] + ' has no sales tax, so there is nothing to collect, file or pay for it here.' +
      (c === 'DE' ? ' Delaware does have a gross receipts tax, which the business pays itself: see revenue.delaware.gov.' : '') +
      (c === 'MT' ? ' A few Montana resort towns have a tax of their own: ask your city clerk.' : ''); };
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
  // Iowa: rule 701-202.1 (monthly from $1,200 of tax a year, else yearly by Jan 31). Michigan: yearly by Feb 28.
  DUE.IA = {day:'last', url:'https://www.legis.iowa.gov/docs/iac/chapter/12-13-2023.701.202.pdf', checked:'Jan 1, 2027', freqs:['month','year'], monQ:300};
  DUE.MI = {day:'20', url:'https://www.michigan.gov/taxes/business-taxes/sales-use-tax', checked:'Jan 1, 2027', yearDay:'02-28', freqs:['month','quarter','year']};
  // Georgia: "no later than the 20th day of the month following the period", "for most taxpayers ... every month" (most).
  // Pennsylvania REV-588: monthly and quarterly the 20th; quarterly under $600 a quarter; twice a year (Aug 20, Feb 20)
  // at $300 a year or less, which one day of the next month can't show, so no half. Vermont: the 25th for all three.
  DUE.GA = {day:'20', url:'https://dor.georgia.gov/taxes/business-taxes/sales-use-tax/file-pay', checked:'Jan 1, 2027', most:'month'};
  DUE.PA = {day:'20', url:'https://www.pa.gov/content/dam/copapwp-pagov/en/revenue/documents/formsandpublications/formsforbusinesses/businessregistration/documents/rev-588.pdf', checked:'Jan 1, 2027', freqs:['month','quarter','half'], monQ:600};
  DUE.VT = {day:'25', url:'https://tax.vermont.gov/business/sales-and-use-tax', checked:'Jan 1, 2027', freqs:['month','quarter','year']};
  const DUE_CHECKED = 'Dec 25, 2026';
  // States where no city or county adds a sales tax of its own (the state's rate is the whole rate). Sources in
  // docs/improve/state-tax-sources.md, read Jan 1, 2027.
  const NO_LOCAL = ['CT', 'IN', 'KY', 'ME', 'MD', 'MA', 'MI', 'NJ', 'RI'];
  // Where only a few places add to the state's rate (pa.gov and tax.vermont.gov, read Jan 1, 2027)
  const LOCAL_SAY = {PA:'Only Philadelphia (2% more) and Allegheny County (1% more) add to it.', VT:'Some towns add 1%. Counties add nothing.'};
  // What the state's rate is, and whether a place can add to it. '' when no one state rate is known.
  A.stateRateSay = code => { const c = String(code || '').toUpperCase(), b = BASE[c], n = US[c];
    return b == null || !n ? NO_LOCAL.includes(c) ? n + ' has no city or county sales tax, only the state\'s.' : ''
      : !b ? (c === 'AK' ? 'Alaska has no state sales tax. Many cities and boroughs have their own.' : c === 'DE' ? 'Delaware has no state or local sales tax.' : n + ' has no state sales tax.')
      : NO_LOCAL.includes(c) ? n + ': ' + b + '%. No city or county adds to it.' : LOCAL_SAY[c] ? n + ': ' + b + '%. ' + LOCAL_SAY[c] : n + ': state ' + b + '% + your county or city.'; };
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
    return {code, noLocal:NO_LOCAL.includes(code), base:BASE[code] != null ? BASE[code] : null, site:DOR[code] || null, label:US[code] || '', lookup:LOOKUP[code] || null,
      due:d ? d.day : null, dueUrl:d ? d.url : null, dueChecked:d ? d.checked || DUE_CHECKED : null, city:n.city || '', license:n.license || ''}; };
  // The store's sales tax due day from its saved state ('' when not verified for that state).
  A.salesDueDay = () => { const ts = taxState(); return (DUE[ts.code] || {}).day || ''; };
  // Anchor 15 (a01): the same day for twice-a-year filers, only where the state's source says so (half)
  // w33 (a04): the state's monthly line ({q: tax a quarter, name}) or null where no limit was read on its site
  A.salesMonQ = () => { const ts = taxState(), d = DUE[ts.code]; return d && d.monQ ? {q:d.monQ, name:US[ts.code] || ts.code} : null; };
  // Jan 1 2027: the schedule most stores there have, where the state's site says so and names no limit (Georgia: monthly)
  A.salesMost = () => (DUE[taxState().code] || {}).most || '';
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
  // Round 3 (Jan 1, 2027): every other state from the US Labor Department's list, in force Jan 1, 2027 (MW_SRC), read that
  // day. States it lists at the federal figure, or with none or a lower one of their own, are the federal $7.25.
  const MINW = {WI:[['2009-07-24', 7.25]], TX:[['2009-07-24', 7.25]], IL:[['2025-01-01', 15]],
    MN:[['2026-01-01', 11.41], ['2027-01-01', 11.87]], OH:[['2027-01-01', 11.40]], MI:[['2027-01-01', 15]]};
  const MW_SRC = 'https://www.dol.gov/agencies/whd/mw-consolidated';
  const LIST27 = {AK:14, AR:11, AZ:15.65, CA:17.4, CO:15.71, CT:17.48, DC:18.4, DE:15, FL:15, HI:16, MA:15, MD:15, ME:15.7, MO:15, MT:11.2, NE:15.26, NJ:16.48,
    NM:12, NV:12, NY:16, OR:15.55, RI:17, SD:12.3, VA:13.75, VT:14.91, WA:17.73, WV:8.75};
  Object.keys(LIST27).forEach(k => { MINW[k] = [['2027-01-01', LIST27[k]]]; });
  ['AL','GA','IA','ID','IN','KS','KY','LA','MS','NC','ND','NH','OK','PA','SC','TN','UT','WY'].forEach(k => { MINW[k] = [['2009-07-24', 7.25]]; });
  // What the one figure leaves out, from the same list (Oregon's areas: oregon.gov/boli, minimum wage schedule)
  const MW_NOTE = {OR:'It is $16.80 in the Portland area and $14.55 in nonurban counties, and changes each July 1.', NY:'It is $17.00 in New York City, Long Island and Westchester.',
    OH:'A store grossing under $419,000 a year may pay the federal $7.25.', MO:'A shop selling under $500,000 a year may be exempt.', NJ:'Small employers: $16.25.',
    AK:'It changes each July 1.', DC:'It changes each July 1.', MT:'Some very small businesses have a lower one.', NE:'It is for employers of 4 or more.', AR:'It is for employers of 4 or more.',
    VT:'It is for employers of 2 or more.', WV:'It is for employers of 6 or more at one place.'};
  A.minWageNote = code => MW_NOTE[String(code || taxState().code || '').toUpperCase()] || '';
  A.minWageSrc = () => MW_SRC;
  // Round 4 (Jan 2, 2027): overtime owed by the day, only for states read on their own labor site. Colorado: after 12 hours in
  // a workday or 12 in a row (cdle.colorado.gov/dlss-home-page/wage-and-hour-law/compensatory-comp-time); California: after 8 in
  // a workday (www.dir.ca.gov/dlse/faq_overtime.htm). {nm, day} or null. The app adds only the weekly overtime.
  const OT_DAY = {CO:'after 12 hours in a day, or 12 hours in a row', CA:'after 8 hours in a day'};
  A.dayOvertime = () => { const ts = taxState(), t = ts.picked && OT_DAY[ts.code]; return t ? {nm:US[ts.code], day:t} : null; };
  A.dayOvertimeSay = () => { const o = A.dayOvertime(), ts = taxState();
    return o ? o.nm+' also owes overtime '+o.day+', and the app does not add that' : ts.wi || !ts.picked ? 'some states, like California, also owe overtime after 8 hours in a day: check yours before you pay'
      : 'some states also owe overtime by the day: check '+(US[ts.code] || 'your state')+'\'s rule before you pay'; };
  // Each state's labor office: name and site as the US Labor Department lists them (dol.gov/agencies/whd/state/contacts,
  // read Jan 1, 2027)
  const LABOR = {AL:['Department of Labor','www.labor.alabama.gov'],AK:['Department of Labor and Workforce Development','www.labor.state.ak.us'],AZ:['Industrial Commission of Arizona','www.azica.gov'],
    AR:['Department of Labor and Licensing','www.labor.arkansas.gov'],CA:['Labor and Workforce Development Agency','www.dir.ca.gov'],CO:['Department of Labor and Employment','cdle.colorado.gov/dlss'],
    CT:['Department of Labor','www.ct.gov/dol'],DE:['Department of Labor','labor.delaware.gov'],DC:['Department of Employment Services','www.does.dc.gov'],FL:['Department of Business and Professional Regulation','www.myfloridalicense.com/DBPR/'],
    GA:['Department of Labor','dol.georgia.gov'],HI:['Department of Labor and Industrial Relations','www.labor.hawaii.gov'],ID:['Department of Labor','www.labor.idaho.gov'],IL:['Department of Labor','labor.illinois.gov'],
    IN:['Department of Labor','www.in.gov/dol'],IA:['Division of Labor','www.iowadivisionoflabor.gov'],KS:['Department of Labor','www.dol.ks.gov'],KY:['Education and Labor Cabinet','elc.ky.gov'],
    LA:['Workforce Commission','www.laworks.net'],ME:['Department of Labor','www.maine.gov/labor'],MD:['Department of Labor','www.labor.maryland.gov'],MA:['Executive Office of Labor and Workforce Development','www.mass.gov/orgs/executive-office-of-labor-and-workforce-development'],
    MI:['Department of Labor and Economic Opportunity','www.michigan.gov/leo'],MN:['Department of Labor and Industry','www.dli.mn.gov'],MS:['Department of Employment Security','www.mdes.ms.gov'],MO:['Department of Labor and Industrial Relations','www.labor.mo.gov'],
    MT:['Department of Labor and Industry','www.dli.mt.gov'],NE:['Department of Labor','www.dol.nebraska.gov'],NV:['Department of Business and Industry','labor.nv.gov'],NH:['Department of Labor','dol.nh.gov'],
    NJ:['Department of Labor and Workforce Development','www.nj.gov/labor/'],NM:['Department of Workforce Solutions','www.dws.state.nm.us'],NY:['Department of Labor','www.labor.ny.gov'],NC:['Department of Labor','www.labor.nc.gov'],
    ND:['Department of Labor and Human Rights','www.nd.gov/labor'],OH:['Department of Commerce','www.com.ohio.gov'],OK:['Department of Labor','www.oklahoma.gov/labor'],OR:['Bureau of Labor and Industries','www.oregon.gov/boli'],
    PA:['Department of Labor and Industry','www.pa.gov/agencies/dli'],RI:['Department of Labor and Training','www.dlt.ri.gov'],SC:['Department of Labor, Licensing and Regulation','llr.sc.gov'],SD:['Department of Labor and Regulation','www.dlr.sd.gov'],
    TN:['Department of Labor and Workforce Development','www.tn.gov/workforce'],TX:['Texas Workforce Commission','www.twc.texas.gov'],UT:['Labor Commission','www.laborcommission.utah.gov'],VT:['Department of Labor','www.labor.vermont.gov'],
    VA:['Department of Labor and Industry','www.doli.virginia.gov'],WA:['Department of Labor and Industries','www.lni.wa.gov'],WV:['Division of Labor','labor.wv.gov'],WI:['Department of Workforce Development','dwd.wisconsin.gov'],WY:['Department of Workforce Services','dws.wyo.gov']};
  A.laborOffice = code => { const c = String(code || taxState().code || '').toUpperCase(), l = LABOR[c];
    return l ? {name:(l[0].includes(US[c]) ? '' : US[c] + ' ') + l[0], url:'https://' + l[1]} : {name:'your state\'s labor office', url:'https://www.dol.gov/agencies/whd/state/contacts'}; };
  A.laborLink = () => { const o = A.laborOffice(); return h('a',{href:o.url, target:'_blank', rel:'noopener', class:'laborlink'}, o.name + ' ↗'); };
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
      (A.minWageNote() ? ' ' + A.minWageNote() : ''); };
  // ---------- other states read their own state, not Wisconsin (Jan 1 2027, round 3) ----------
  // The lessons, guides, handbook rules and answers were first written for a Wisconsin store. This is the one place that
  // decides what another state's store reads (a store with no state picked reads "your state"):
  //   1. SAY: a line with a national version is reworded, naming the store's own state or its own office where we know it.
  //   2. Any sentence, table row or web address that is still Wisconsin's alone is left out. A list step is never left out
  //      (ticks are kept by number): it says to ask the state's office instead.
  // Data files stay as written, so a Wisconsin store sees every word it always did. New Wisconsin-only text needs nothing
  // more than the word Wisconsin (or its office's name) in the sentence. Undone if the store's state becomes Wisconsin.
  // Left alone: research sources, the town comparison data, Start a business and Owner duties (they sort by state already).
  const WI_RX = /Wisconsin|\bWis\. |\bDWD\b|\bDFI\b|\bDATCP\b|\bWWBIC\b|\bOCI\b|\bDOR\b|My Tax Account|BadgerCare|Antigo|Langlade|UCT-101|\bWT-[467]\b|ST-12/,
    WI_URL = /^https?:\/\/[^/]*(wisconsin|\.wi\.gov|\.wi\.us|wwbic|wislawjournal)/i;
  const WI_IN = ['SSBasicsData', 'SSLearnData', 'SSGuideData', 'SSReferee', 'SSHeard', 'SSEmergencyData', 'SSSecurityData', 'SSStaySafeData', 'SSChangeLine', 'SSSpaceData', 'SSWhy', 'SSUpkeepData', 'SSRentalData', 'SSStepPics', 'SSMeetingsData', 'SSSitcomData', 'SSPapers', 'SSConnectAI', 'SSCuesLearn', 'SSBackroomLearn'];
  const WI_SAY = [
    // business structure, permits and papers
    [/^File your LLC's Wisconsin annual report with DFI every year: \$25 online \(\$40 on paper\)\. /, 'Have an LLC? Many states want a regular report and a fee. Ask the state office where you registered it what {S} wants, and when. '],
    [/ and DFI annual report receipts/, ' and any state report receipts'],
    [/^Wisconsin LLC annual report( \(DFI\))?$/, 'State LLC report'], [/^\$25 online, \$40 paper \(DFI\)$/, 'Each state sets its own fee and date'],
    [/^\$25 report in Wisconsin; other states differ/, 'Each state sets its own'],
    [/ \(in Wisconsin: the Department of Financial Institutions\)/, ''], [/^Wisconsin LLC filing online \(DFI\)$/, 'LLC filing with the state'],
    [/, and Wisconsin's business office warns about/, ', and state offices warn about'],
    [/^Fees and office names here are Wisconsin's[^.]*\./, 'Each state has its own fees and office names.'],
    // insurance, building, theft
    [/^Wisconsin insurance help line$/, 'Insurance help'], [/^OCI complaints: 1-800-236-8517$/, 'Your state\'s insurance department takes complaints at no cost'],
    [/^OCI insurance complaints$/, 'Insurance complaints'], [/^1-800-236-8517$/, 'Your state\'s insurance department'],
    [/the Wisconsin Office of the Commissioner of Insurance \(OCI\)/g, 'your state\'s insurance department'], [/^OCI \(free\)$/, 'Your state\'s insurance department (free)'],
    [/^Wisconsin requires it once you have 3 employees.*$/, 'Your state sets when you need it; some start at the first employee. Ask {LAB}'],
    [/Snow and ice: Wisconsin owners are expected to keep walks safe\./, 'Snow and ice: many places expect owners to keep walks safe.'],
    [/ \(Wisconsin bills come in December; first payment by January 31, or installments\)/, ' (they are printed on the bill)'],
    [/^Wisconsin civil recovery from a shoplifter$/, 'Getting paid back by a shoplifter'], [/^The goods' value \+ up to \$500 \(minors \$300\).*$/, 'Each state sets what a store can claim. Ask the police or a lawyer'],
    [/^Stopping a shoplifter: what Wisconsin allows$/, 'Stopping a shoplifter: each state has its own rule'],
    [/^Wisconsin law lets a merchant or adult employee.*$/, 'Each state has its own rule on whether a store may hold a suspected shoplifter, and for how long. Getting it wrong can hurt someone or get the store sued, so ask the police what {S} allows before you need to know.'],
    [/^Wisconsin does let a store hold.*?\(943\.50\(3\)\)\. /, 'States differ on whether a store may hold someone. '],
    [/^Wisconsin (lets a merchant|lets a merchant or adult employee) .*$/, 'States differ on whether a store may hold a suspected shoplifter.'],
    [/^Wisconsin law does let a store hold a suspected shoplifter[^.]*\./, 'States differ on whether a store may hold a suspected shoplifter.'],
    [/^Wisconsin allows a reasonable detention, but/, 'Some states let a store hold someone, but'],
    [/In Wisconsin you can send a civil demand to an adult, or to a child's parents, for the value plus a capped penalty\. No conviction is needed\. Other states set different amounts and steps, so check yours first\./, 'Many states let a store ask for the value, and sometimes more, in a letter. Each sets its own amounts and steps, so check yours first.'],
    [/^Wisconsin lets a store sue a shoplifter.*$/, 'A store can often sue a shoplifter for what was taken. Each state sets the amounts.'],
    // taxes and records
    [/^Wisconsin: repealed, none since the January 1, 2024 assessment\. Some other states/, 'Some states'],
    [/,? ?(but )?Wisconsin does not allow bonus depreciation but does follow federal Section 179\.?/g, ' Your state may have its own rule'],
    [/ \(Wisconsin's rule; the federal period is usually 3\)/, ' (the federal period is usually 3; states set their own)'], [/States can go back further: Wisconsin usually has four years\./, 'States can go back further.'],
    [/the IRS usually has 3 years, Wisconsin usually has 4, and other states set their own/, 'the IRS usually has 3 years, and states set their own'], [/\(IRS usually 3, Wisconsin usually 4; check your state\)/, '(IRS usually 3; check your state)'],
    [/^Wisconsin DOR \(free\), \(608\) 266-2776$/, '{DOR} (free)'], [/\(income \+ self-employment \+ Wisconsin\)/, '(income + self-employment + an example state tax)'],
    [/\(federal plus Wisconsin\)/, '(federal plus any state income tax)'], [/5\.3% Wisconsin/g, 'an example 5.3% state tax'], [/5\.3 percent Wisconsin/g, 'an example 5.3 percent state tax'], [/a 12% federal and an example 5\.3% state tax bracket/, 'a 12% federal and an example 5.3% state rate'],
    // people
    [/^DWD \(free\); payroll service$/, '{LAB} (free); payroll service'], [/DWD has a separate page for sole proprietors and LLC members we did not open\./, 'each state has its own rule.'],
    [/^Wisconsin minimum wage$/, '{S\'s} minimum wage'], [/^\$7\.25 an hour, the same as federal, unchanged since 2009$/, '{MIN}'], [/^Nearby on Jan 1, 2027$/, 'Some others on Jan 1, 2027'], [/; not Wisconsin$/, ''],
    [/Payroll taxes, workers' comp \(Wisconsin: from \$500 a quarter; other states differ\)/, 'Payroll taxes, workers\' comp (your state sets when)'],
    [/ \(Wisconsin DWD; EEOC\)/, ' (EEOC)'], [/^Who Wisconsin's law covers$/, 'Who the law covers'], [/^Wisconsin Equal Rights Division, \(608\) 266-6860\.$/, '{LAB}, or the EEOC.'],
    [/, but Wisconsin has its own rules against punishing wage complaints/, ', but many states have their own rules against punishing wage complaints'],
    [/^Wisconsin, like most states, is at-will \(Montana is not, once probation ends\)/, 'Most states are at-will (Montana is not, once probation ends)'], [/\(in Wisconsin, the Department of Workforce Development\)/, '({LAB})'],
    [/In Wisconsin the law can require this when 3 or more of us are working and no public restroom is close by\./, 'Some states require this for certain medical needs, so the owner should check {S\'s} rule.'],
    [/Outside Wisconsin, ask for your state's sales tax exemption form, filled in and signed; not sure it's right, ring it up with tax and tell the owner\.[\s\S]*$/, '{EXEMPT}'],
    [/ \(Wisconsin DOR, S-211 instructions\)/, ''],
    // help and money
    [/^Wisconsin has free business help most owners never use\./, 'There is free business help in every state that most owners never use.'], [/Wisconsin's Small Business Development Center gives/, 'Your state\'s Small Business Development Center gives'],
    [/the Wisconsin SBDC \(free, confidential consulting\), SCORE \(free mentors\), and WWBIC \(loans and free training, statewide\)/, 'your Small Business Development Center, or SBDC (free, confidential advice), and SCORE (free mentors)'],
    [/the Wisconsin SBDC \(wisconsinsbdc\.org\)/, 'your nearest SBDC (americassbdc.org finds it)'], [/The Wisconsin SBDC/g, 'Your state\'s SBDC'], [/^Wisconsin SBDC$/, 'Your SBDC'],
    [/Wisconsin's State Bar runs a lawyer referral service\./, 'Many state bars have a lawyer referral service.'], [/the SBDC \(free\) or WWBIC/, 'the SBDC (free)'], [/\(SBA, WWBIC, CDFIs\)/, '(SBA, CDFIs)'],
    [/ \(Covering Wisconsin, or HealthCare\.gov's "find local help"\)/, ' (HealthCare.gov\'s "find local help")'],
    [/^BadgerCare \(Wisconsin\), adults and parents$/, 'Medicaid: your state sets the line'],
    [/In Wisconsin it comes in three tiers, set by your household income: BadgerCare \(free state coverage\) for adults up to the poverty line and kids up to about three times it; Marketplace/, 'It depends on your household income: your state\'s Medicaid at the low end (each state sets its own line), Marketplace'],
    // safety and the law
    [/^Protecting yourself: options and Wisconsin law$/, 'Protecting yourself: options, and your state\'s law'], [/the Wisconsin rules, side by side/, 'what to ask about {S\'s} rules'], [/^A Wisconsin lawyer before/, 'A lawyer in your state before'],
    [/is a felony in Wisconsin, even/, 'is a serious crime in many states, even'], [/Recording conversations you're not part of is a felony in Wisconsin\./, 'Recording conversations you\'re not part of can be a crime.'], [/^In Wisconsin, recording talk you're not part of is a felony\./, 'Recording talk you\'re not part of can be a crime.'],
    [/\(a crime in Wisconsin\)/, '(a crime)'], [/We found no Wisconsin rule on how long a store keeps video\./, 'We don\'t know of a rule in your state on how long a store keeps video.'], [/We found no Wisconsin rule on how long a store must keep video; 30/, 'Your state may have a rule on how long a store keeps video; 30'],
    [/We found no Wisconsin law that requires a sign for video in a store's open areas\./, 'Your state may have a rule about camera signs, so a sign is the safe choice.'], [/no Wisconsin rule sets how long/, 'check if your state sets how long'],
    [/^No Wisconsin law stops a store from posting its own video\./, 'Posting your own video has risks.'],
    [/Wisconsin's lodging rule asks/g, 'a lodging rule in your state may ask'], [/Wisconsin's lodging rule says it/, 'a lodging rule in your state may say it'], [/Wisconsin's lodging rule says close/, 'the careful way is to close'], [/Smoking anything is banned inside Wisconsin stores, and the law asks the store to tell the smoker to stop or leave, and to call police if they refuse\./, 'Many states ban smoking inside stores. Ask the smoker to put it out or step outside.'],
    [/Never because of race, color, religion or creed, sex, sexual orientation, disability, national origin or ancestry \(Wisconsin's list\)\./, 'Never because of race, color, religion, sex, sexual orientation, disability or where someone is from.'],
    // used goods, resale and vendors (the S-211 words are RESALE's, above)
    [/ \(for Wisconsin, your S-211\)/, ''], [/ \(Wisconsin: (your |form )?S-211\)/g, ''], [/^Your Wisconsin seller's permit/, 'Your seller\'s permit'], [/(type|Type) your Wisconsin seller's permit/, '$1 your seller\'s permit'],
    [/, state WI\.$/, ' and your state.'], [/^Choose Wisconsin and type Resale\.$/, 'Choose your state and type Resale.'], [/\(in Wisconsin most grocery food is; books, gifts, candy and soda are not\)/, '(your state\'s tax site lists what is)'],
    [/^In Wisconsin, books, magazines and most gifts are taxable when you sell them\.$/, 'Your state decides what is taxed when you sell it.'], [/^Wisconsin taxes books, magazines, candy and soft drinks; most other grocery food is exempt\.$/, 'Your state decides what is taxed: many leave most grocery food out.'],
    [/^Search your county name plus "GIS parcel map" \(in Wisconsin: the statewide parcel map below\)\./, 'Search your county name plus "GIS parcel map".'], [/^ACD Distribution \(Wisconsin\)$/, 'ACD Distribution'],
    [/^Wisconsin has its own rules too/, 'Your state may have its own rules too'], [/about Wisconsin law/, 'about federal law and one state\'s'],
    [/^Wisconsin asks how many/, 'A license form may ask how many'],
    // the comic strips, the papers list and the what-if calculators
    [/^Easy\. Wisconsin!$/, 'Easy. {SHOP}!'], [/ in a hundred-year-old building in Wisconsin/, ' in a hundred-year-old building'], [/the SBDC or WWBIC \(both free\)/, 'the SBDC (free)'],
    [/Wisconsin pays experts to help shops like yours\./, 'Every state has experts who help shops like yours.'], [/^Wisconsin has free business help/, 'There is free business help'],
    [/ \(Wisconsin renews every two years for \$10; other states differ: check yours\)/, ''], [/^Wisconsin mails the permit after you register online \(BTR\)\. .*$/, 'Register on your state\'s tax site and keep the permit it gives you. Lost it? {DOR} can send another.'],
    [/^In Wisconsin, the Department of Financial Institutions \(DFI\) keeps it\. .*$/, 'The state office where you formed your LLC keeps it, often the Secretary of State. Look up your LLC there and order a copy, or find the one it sent when you filed.'],
    [/puzzle of Antigo/, 'puzzle of our town'], [/a rough Wisconsin guess/, 'a rough guess'], [/A rough Wisconsin 2027 guess/, 'A rough 2027 guess'], [/\(federal and Wisconsin, never/, '(income tax only, never'], [/in many Wisconsin counties/, 'in many counties'],
    [/2027 Wisconsin rules\. HealthCare\.gov and access\.wisconsin\.gov give/, '2027, with Wisconsin\'s, as an example. HealthCare.gov gives'], [/\(WT-4 in Wisconsin\)/, '(if yours has one)'],
    [/^Required in Wisconsin once you .*$/, 'Each state sets when you need it. Ask {LAB}.'], [/^Wisconsin requires workers' comp once you pay \$500 in wages in a quarter, so it starts almost at once\.$/, 'Most states want workers\' comp from the first hires, so ask before the first day.'],
    [/^Today's Wisconsin rules$/, 'Federal rules today'], [/ Wisconsin has none today$/, ''], [/^A health, retirement or leave rule\. None is required of a shop this size in Wisconsin today$/, 'A health, retirement or leave rule. Check if your state has one'], [/ Wisconsin does not\. Counted as/, ' Counted as'],
    [/Sources: Wisconsin DWD minimum wage page, /, 'Sources: US Department of Labor, '],
    [/Wisconsin generally bans selling below cost, but clearance sales, damaged goods and matching a direct competitor's price are exceptions: run it as a real clearance sale and say so\. Other states have their own rules\./, 'Some states limit selling below cost, often with an exception for clearance sales: run it as a real clearance sale and say so.'],
    [/^Holding someone is legal in Wisconsin\. Getting it wrong is what costs you\.$/, 'Holding someone and getting it wrong is what costs you.'], [/Wisconsin lets a store sue for what was taken plus damages\./, 'many stores can ask to be paid back.'],
    [/^What a properly formed Wisconsin business must buy to stay valid$/, 'What a properly formed business must buy to stay valid'],
    [/; (Wisconsin still \$600|\$600 for Wisconsin)\)/, '; your state may differ)'], [/; Wisconsin \$600; other states set their own/, '; states set their own'], [/ In Wisconsin, disability law covers employers with even one employee\./, ' Some states\' disability laws cover even the smallest shops.'],
  ];
  const WI_KEEP = /in Middleton, Wisconsin|is a Wisconsin game distributor|order dice from Wisconsin|A Wisconsin bookstore owner who moved|uses Wisconsin rules|Wisconsin's, as an example/; // where a vendor or a story is from, or a worked example that says whose rules it uses
  let wiUndo = null, wiFor = '';
  function stateWords(){
    const ts = taxState(), nm = ts.picked && US[ts.code] ? US[ts.code] : '', lab = A.laborOffice(), m = A.stateMinWage();
    const fill = {'{EXEMPT}':noSalesTax() ? US[ts.code] + ' has no sales tax, so there is nothing to take off. Ring it up as usual.' // round 4 (a New Hampshire shop)
        : 'Ask for ' + (nm ? nm + '\'s' : 'your state\'s') + ' sales tax exemption form, filled in and signed, and keep a copy. Not sure it\'s right? Ring it up with tax and tell the owner.',
      "{S}":nm || 'your state', '{SHOP}':nm || 'A shop', "{S's}":(nm || 'your state') + '\'s', '{LAB}':lab.name, '{DOR}':nm ? nm + '\'s tax department' : 'your state\'s tax department',
      '{MIN}':m && m.r ? '$' + m.r.toFixed(2) + ' an hour.' + (A.minWageNote() ? ' ' + A.minWageNote() : '') + ' Your city may be higher' : 'The federal $7.25 an hour, or more if your state sets one'};
    const put = s => s.replace(/\{[A-Z]+('s)?\}/g, x => fill[x] || x), cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    // the rest of a text once Wisconsin's own sentences are out ('' when nothing is left)
    const say = s => { if (/^https?:/.test(s)) return WI_URL.test(s) ? '' : s;
      if (!WI_RX.test(s) && !/S-211/.test(s) || WI_KEEP.test(s)) return s;
      let t = s; for (const [re, to] of WI_SAY) if (re.test(t)) t = put(t.replace(re, to)).replace(/^[a-z]/, c => /^[a-z]/.test(s) ? c : c.toUpperCase());
      t = A.resaleSay(t);
      return WI_RX.test(t) ? cap(t.split(/(?<=[.?!])\s+(?=["(A-Z0-9])/).filter(x => !WI_RX.test(x)).join(' ')) : t; };
    return {say, ask:'Ask ' + lab.name + ' or your state\'s tax department what ' + (nm || 'your state') + ' wants here.'};
  }
  A.stateSay = s => typeof s !== 'string' || !WI_RX.test(s) || taxState().wi ? s : stateWords().say(s);
  function wiOff(){ (wiUndo || []).reverse().forEach(([o, k, was, now]) => { if (o[k] === now) o[k] = was; }); wiUndo = null; }
  function stateLayer(){
    const ts = taxState(), key = ts.wi ? 'WI' : (ts.code || '?') + (noSalesTax() ? ' no tax' : '');
    if (key !== wiFor){ wiOff(); wiFor = key; }
    if (ts.wi) return;
    const W = stateWords(), lab = () => A.laborOffice(), nmOf = () => ts.picked && US[ts.code] || ''; wiUndo = wiUndo || [];
    const put = (o, k, v) => { if (o[k] === v) return; wiUndo.push([o, k, o[k], v]); o[k] = v; };
    const gone = Symbol('gone'), seen = new Map(), skip = x => seen.set(x, x);
    // returns gone when nothing of x is left to show
    const fix = (x, steps) => {
      if (typeof x === 'string'){ const t = W.say(x); return t === x ? x : t || (steps ? W.ask : gone); }
      if (!x || typeof x !== 'object' || x instanceof RegExp) return x;
      // a list two places share (a lesson and its screen) gets the same answer in both: the second kept Wisconsin's words
      if (seen.has(x)) return seen.get(x);
      skip(x); const v = fixIn(x, steps); seen.set(x, v); return v; };
    const fixIn = (x, steps) => {
      if (Array.isArray(x)){
        // a fact and its value, or a table row: a label or a source that is Wisconsin's takes the whole row with it
        const row = x.length > 1 && x.length < 6 && x.every(y => typeof y === 'string' || typeof y === 'number') && typeof x[0] === 'string' && x[0].length < 400;
        const out = x.map((y, i) => fix(y, steps));
        if (out.every((y, i) => y === x[i])) return x;
        if (row && !steps && (out[0] === gone || out[1] === gone)) return gone;
        return row && !steps ? out.map(y => y === gone ? '' : y) : out.filter(y => y !== gone);
      }
      if (Object.getPrototypeOf(x) !== Object.prototype) return x;
      for (const k of Object.keys(x)){ if (['wi', 'id', 'href', 'art', 'match', 'url'].includes(k) || k === 'src' && typeof x[k] === 'string') continue;
        if (k === 'numbers' && /S-211/.test(JSON.stringify(x[k]))) continue; // A.resaleLesson puts this state's rate in as it is shown (sitcom.js)
        const d = Object.getOwnPropertyDescriptor(x, k); if (!d || d.get || !d.writable) continue;
        const v = fix(x[k], ['steps', 'items', 'simple', 'guided'].includes(k)); if (v !== x[k]) put(x, k, v === gone ? Array.isArray(x[k]) ? [] : '' : v); }
      // an item whose own words are all gone goes with them, and a heading with nothing left under it
      const under = ['p', 'list', 'table'].filter(k => Array.isArray(x[k]));
      if (under.length && 't' in x && !x.steps && under.every(k => !x[k].length)) return gone;
      return ('t' in x && x.t === '') || ('q' in x && x.q === '') ? gone : x; };
    // lessons first: one that left something out says whom to ask. The ones with the S-211 in them are A.resaleLesson's.
    const LS = (window.SSBasicsData || {}).lessons || {};
    for (const id of Object.keys(LS)){ const l = LS[id]; if (!l || /S-211/.test(JSON.stringify(Object.assign({}, l, {wi:0, st:0})))){ skip(l); continue; }
      const n = wiUndo.length; fix(l); if (wiUndo.length === n || l.ownState) continue;
      put(l, 'ownState', true);
      put(l, 'unsure', (l.unsure || []).concat((nmOf() || 'Your state') + ' has its own rules here. Ask ' + lab().name + ' about pay and hiring, and your state\'s tax department about taxes.')); }
    // the graded research rows (rows, SRC) stay whole: evidence-data.js reads them by position, backing.js leaves Wisconsin's out
    for (const n of WI_IN){ const root = window[n]; if (!root || typeof root !== 'object') continue; [root.rows, root.SRC].forEach(t => t && skip(t)); fix(root); }
    const P = ((window.SSGuideData || {}).guides || {}).permit;
    if (P && !P.ownState){ const x = A.stateTaxHelp(ts.code), nm = ts.picked && x.label ? x.label : '';
      const set = o => Object.keys(o).forEach(k => put(P, k, o[k])); put(P, 'ownState', true);
      set({name:'Seller\'s permit (' + (nm || 'your state') + ')', apply:x.site ? {url:x.site, t:(nm || 'Your state') + '\'s tax site'} : null, more:null, sources:x.site ? [x.site] : [], unsure:[],
        fields:[['Seller\'s permit number / sales tax number / state tax ID', 'The permit your state sent you, or your account on your state\'s tax site.'], ['State of issue', nm || 'Your state']],
        steps:noSalesTax() ? [A.noSalesTaxSay() + ' A vendor asks for a resale or tax number? Tell them your state has no sales tax, and ask what they take instead.'] : [x.site ? {t:'Open ' + (nm || 'your state') + '\'s tax site and look for "register a business" or "sales tax permit":', url:x.site} : 'Pick your state in Settings > Business details, then open its tax site and look for "sales tax permit".',
          'Have your EIN ready. Your state says what it costs and how long it takes.', 'Keep the permit number. Ask if your state wants the permit posted where customers can see it.', 'Type its number into Settings > Business details.']}); }
  }
  A.stateLayer = stateLayer;
  let layerT = 0;
  const layer = () => { try { stateLayer(); } catch(e){ console.error(e); } };
  document.addEventListener('ss-facts', layer);
  // the content files arrive after this one: each is read once it is in (later.js adds them as scripts)
  document.addEventListener('load', e => { if (e.target && e.target.tagName === 'SCRIPT' && /(-data|\/sitcom-[a-z-]+)\.js/.test(e.target.src || '')){ if (!layerT) layerT = setTimeout(() => { layerT = 0; layer(); }, 0); } }, true);

  // The suggestion line, for a store with no saved rate. use(rate) runs only when the owner taps the button.
  A.taxSuggest = (use, code) => {
    const ts = taxState(), x = A.stateTaxHelp(code || (ts.wi ? 'WI' : ts.code));
    if (x.base == null) return null;
    return h('p',{class:'small taxsuggest'}, x.base && !x.noLocal ? x.label + '\'s state rate is ' + x.base + '%. Your city or county may add to it, so check your total rate. '
        : A.stateRateSay(x.code) + ' ',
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
  // (said in a toast, except in a store nobody has named yet: nothing of theirs moved)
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
    if (live){ const n = await migrate().catch(() => 0); if (n && !(A.siteUnset && A.siteUnset(site0()))) toast('Moved ' + n + ' store fact' + (n === 1 ? '' : 's') + ' into one place. See Store facts.'); }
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
  // A value saved as typed with nobody's name on it came with the store (tools/new-store.mjs). Only managers and the owner get
  // the name from the server, so only they can tell.
  SRCTXT.made = 'Set when your store was made';
  const cameWith = x => x.src === 'typed' && x.at && !x.by && !A.demo && sb && rankNow() >= 3 ? Object.assign({}, x, {src:'made'}) : x;
  // No list of its own yet: the starter list the checklist screen shows, counted the same way.
  const stepSay = (k, n) => { const part = {'routines.open':'open', 'routines.close':'close'}[k], SH = window.SSShifts; if (!part || n || !SH || !SH.lists) return show(k, n);
    try { const c = SH.lists()[part].filter(t => !SH.stepOff(t)).length; return c ? show(k, c) + ' (starter list)' : show(k, n); } catch(e){ return 'Starter list'; } }; // no schedule made yet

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
      keys.forEach(k => { const f = F[k], x = cameWith(info(k)), slot = h('div');
        const value = f.secret ? h('span',{class:'muted'}, 'Kept private') : h('b',null, stepSay(k, x.val));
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
          h('p',{class:'small muted factmeta'}, where && x.src === 'linked' ? ['🔗 Changed on ', h('a',{href:link}, (A.VIEWS[lid].area === 'settings' || lid === 'setup' ? 'Settings › ' : '') + where)] : SRCTXT[x.src] || '', x.at && x.src !== 'linked' ? ' · ' + A.fmtDate(A.dayOf(x.at)) : '',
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
