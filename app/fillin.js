// "What fills this screen" and "Why this section is here", on every number screen (data: fillin-data.js).
// Christian, Dec 9 2026, on the weekly summary showing only $0.00: "How do I populate this page?" and
// "perhaps a guide to why it's even a section".
//   Why card  : folded strip under the title. The tip shows; tap for the 30-second version, what good looks like,
//               and a go-deeper with the research (why-data.js theme). Expert mode: one line.
//   Fill card : each source this screen reads (Shopify, time clock, Expenses, ...) with its live status and one
//               button to connect or fill it. All connected: one quiet line, "Filled from ...".
// shell.js calls A.fillIn.decorate(view, id) after each screen draws. Screens can also call A.fillIn.status(id)
// to swap a table of zeros for an empty state (weekly.js does).
(function(){
  'use strict';
  const A = window.SSApp, D = window.SSFillIn; if (!A || !D) return;
  const {h, isoDay, addDays} = A;
  const S = () => A.state();
  // Wave 5 (zv287): a store with another register is not asked to connect Shopify or bring in Shopify's old months
  const shopReg = () => !A.usesShopify || A.usesShopify();
  const SHOP_ONLY = ['shopify', 'history'];
  const site = () => S().site;
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const LS = 'ss-fillin-folded';
  const folded = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch(e){ return {}; } };
  const setFolded = (id, on) => { const f = folded(); if (on) f[id] = on; else delete f[id]; try { localStorage.setItem(LS, JSON.stringify(f)); } catch(e){} };
  // Anchor 3 (a01, a05; roadmap step 4): the why card (and Learn this, counter.js) shows as a card on a screen's first
  // visit only. After that it starts as one "Why" row, so the form or the number comes first. Redraws during that first
  // visit keep the card. Nothing is removed: the row opens to the same words.
  const SEEN = 'ss-why-seen', firstAt = {}; // key -> the screen it was first shown on, until someone leaves that screen
  addEventListener('hashchange', () => { for (const k in firstAt) if (firstAt[k] !== location.hash) delete firstAt[k]; });
  A.whyFirst = key => { if (firstAt[key]) return true;
    let seen = {}; try { seen = JSON.parse(localStorage.getItem(SEEN)) || {}; } catch(e){}
    if (seen[key]) return false;
    seen[key] = 1; try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch(e){}
    firstAt[key] = location.hash || '#/home'; return true; };

  // ---------- live status per source: {state:'ok'|'missing'|'na'|'optional', note} ----------
  let shopCache = null;
  async function shopify(){
    if (A.demo) return {state:'ok', note:'Demo: made-up sales.'};
    if (!A.sb) return {state:'missing', note:'Sign in to your store first.'};
    if (shopCache && Date.now() - shopCache.at < 3*60000) return shopCache.x;
    let x;
    try { const r = await A.sb.rpc('shopify_status');
      if (r.error) x = {state:'missing', note:'Shopify isn\'t set up in the database yet. It is part of the merge-day setup.'};
      else { const st = r.data || {};
        x = st.connected ? {state:'ok', note:'Connected'+(st.shop ? ' to '+st.shop : '')+(st.orders_at ? ', sales checked '+A.fmtDate(st.orders_at) : '')+'.'}
          : {state:'missing', note:A.ownStock && A.ownStock() ? 'Not connected. That is fine: sales and stock are the ones typed or rung up here.' : 'Not connected yet, so sales, orders and item costs stay at zero.'}; } }
    catch(e){ x = {state:'missing', note:'Couldn\'t check Shopify just now.'}; }
    shopCache = {at:Date.now(), x}; return x;
  }
  const team = () => ((S().shifts && S().shifts.team && S().shifts.team[site()]) || []);
  const helpers = () => team().filter(p => p.tier !== 'owner' && !p.left);
  function clock(){
    const since = addDays(isoDay(new Date()), -14);
    const punches = ((S().shifts && S().shifts.punches && S().shifts.punches[site()]) || []).filter(p => String(p.in || '').slice(0,10) >= since);
    if (punches.length) return {state:'ok', note:punches.length+' clock-in'+(punches.length > 1 ? 's' : '')+' in the last two weeks.'};
    if (!helpers().length) return {state:'na', note:'No one else is on the team, so labor is $0. Running it yourself, that is right, not missing.'};
    return {state:'missing', note:'Nobody has clocked in during the last two weeks.'};
  }
  function teamSt(){
    if (!helpers().length) return {state:'na', note:'Just you for now. Add people when you hire.'};
    const pay = (S().pay && S().pay.people) || {}, noRate = helpers().filter(p => !(pay[p.id] && +pay[p.id].rate));
    return noRate.length && isOwner() ? {state:'missing', note:'No pay rate yet for '+noRate.map(p => String(p.n).split(' ')[0]).join(', ')+'.'}
      : {state:'ok', note:helpers().length+' on the team.'};
  }
  async function expenses(sec){
    const since = addDays(isoDay(new Date()), -45), n = (S().exp || []).filter(x => x.site === site() && x.date >= since).length;
    if (n) return {state:'ok', note:n+' logged in the last six weeks.'};
    // fixw38 (a02): rent, payroll and other bills typed as month totals on Tax year count too
    if (['books', 'taxsum', 'compare'].includes(sec) && A.books && A.books.isOwner && A.books.isOwner()) try {
      const y0 = new Date().getFullYear();
      for (const y of [y0, y0 - 1]){ const Y = await A.books.DB.year(y), ks = new Set();
        ['rentTypedBy', 'payTypedBy', 'billsTypedBy'].forEach(key => Object.keys((Y[key] || {})[site()] || {}).forEach(m => ks.add(m)));
        if (ks.size) return {state:'ok', note:'Rent, payroll or bills typed as month totals on Tax year: '+ks.size+' month'+(ks.size > 1 ? 's' : '')+' of '+y+'.'}; }
    } catch(e){}
    return {state:'missing', note:'Nothing logged in the last six weeks.'};
  }
  function stays(){
    const x = (S().stays || {})[site()] || {};
    return (x.inc || []).length ? {state:'ok', note:(x.inc || []).length+' stays brought in.'} : {state:'missing', note:'No Airbnb or Vrbo download brought in yet.'};
  }
  // Sales: Shopify when it is connected, else the days typed or brought in on Today's sales (daysales.js).
  async function sales(){
    const sh = await shopify(); if (A.daySales ? await A.daySales.shopOn() : sh.state === 'ok') return sh;
    const n = A.daySales ? A.daySales.recent(45) : 0;
    // wave 7 (zv308 F3): whole months typed on Tax year count as sales too
    // Anchor 11 (a02): last year's months too (a store typing its first year's totals in December)
    if (!n && A.books && A.books.isOwner && A.books.isOwner()) try {
      const y0 = new Date().getFullYear();
      for (const y of [y0, y0 - 1]){ const Y = await A.books.DB.year(y),
        k = Array.from({length:12}, (_, i) => y+'-'+String(i+1).padStart(2, '0')).filter(m => A.books.typedFor(Y, m, 'all') != null).length;
        if (k) return {state:'ok', note:'Typed as month totals on Tax year: '+k+' month'+(k > 1 ? 's' : '')+' of '+y+'.'}; }
    } catch(e){}
    return n ? {state:'ok', note:(A.registerKind && A.registerKind() === 'none' ? 'Rung up here, typed or brought in: ' : 'Typed or brought in: ')+n+' day'+(n > 1 ? 's' : '')+' in the last six weeks.'+(shopReg() ? ' Connect Shopify any time; it takes over the days it has.' : '')}
      : {state:'missing', note:shopReg() ? 'Shopify isn\'t connected and no sales are typed yet.' : 'No sales are typed yet.'};
  }
  const CHECK = {shopify, sales, clock, team:teamSt, expenses, stays,
    history:() => ({state:'optional', note:'Only for months before Shopify was connected.'}),
    bank:() => ({state:'optional', note:'Typed on that screen, a minute a week.'})};

  async function status(id){
    const sec = D.sections[id]; if (!sec) return [];
    return Promise.all(sec.sources.filter(([src]) => shopReg() || !SHOP_ONLY.includes(src)).map(async ([src, fills]) => {
      const s = D.sources[src]; let st;
      try { st = await CHECK[src](id); } catch(e){ st = {state:'missing', note:''}; }
      return Object.assign({id:src, fills, src:s}, st); }));
  }

  // ---------- drawing ----------
  const CHIP = {ok:['✓ In', 'calm'], missing:['Not yet', 'amber'], na:['Not needed', 'grey'], optional:['Optional', 'grey']};
  function srcRow(x, here){
    const [t, cls] = CHIP[x.state] || CHIP.missing, s0 = x.src;
    const s = !shopReg() && s0.alt && s0.act && /shopify/.test(s0.act.href) ? Object.assign({}, s0, {act:s0.alt, alt:null, how:s0.how.filter(l => !/Shopify/.test(l))}) : s0;
    const canAct = s.act && x.state !== 'ok' && x.state !== 'na' && !(s.act.href === '#/'+here);
    const ownerOnly = s.owner && !isOwner();
    return h('div',{class:'item fillrow'},
      h('div',null, h('span',{class:'chip '+cls}, t), ' ', h('b',null, s.ic+' '+s.name),
        h('div',{class:'small'}, 'Fills: '+x.fills+'.'),
        x.note ? h('div',{class:'small muted'}, x.note) : null,
        x.state === 'missing' || x.state === 'optional' ? h('details',{class:'small'}, h('summary',null,'How'), h('ol',null, s.how.map(t => h('li',null,t))), s.fix ? h('p',{class:'muted'}, s.fix) : null) : null),
      canAct ? h('div',{class:'row'}, ownerOnly ? (s.alt ? null : h('span',{class:'small muted'}, 'The owner does this one.')) : h('a',{class:'btn sm', href:s.act.href}, s.act.t),
        s.alt && s.alt.href !== '#/'+here ? h('a',{class:'btn sm ghost', href:s.alt.href}, s.alt.t) : null) : null);
  }
  // The card itself. opts.title overrides the heading (weekly.js uses it for its empty state).
  function card(id, list, opts){
    opts = opts || {};
    const need = list.filter(x => x.state === 'missing');
    if (!need.length && !opts.force){
      const ins = list.filter(x => x.state === 'ok').map(x => x.src.name);
      return h('p',{class:'small muted fillok'}, ins.length ? '✓ Filled from '+ins.join(', ')+'.' : '', ' ',
        h('details',{class:'inline'}, h('summary',null,'Where these numbers come from'), h('div',{class:'list'}, list.map(x => srcRow(x, id)))));
    }
    return h('div',{class:'card soft fillcard', role:'note'},
      h('h2',null, opts.title || 'What fills this screen'),
      opts.lede ? h('p',{class:'small'}, opts.lede) : need.length ? h('p',{class:'small'}, 'Some numbers here stay at zero until '+(need.length === 1 ? 'this is' : 'these are')+' in. Nothing for you to fix by hand: connect or add it once, and the screen fills itself from then on.') : null,
      h('div',{class:'list'}, list.map(x => srcRow(x, id))));
  }

  function whyCard(id, foot){
    const sec = D.sections[id]; if (!sec) return null;
    const expert = A.helpLevel && A.helpLevel() === 'expert', f = folded()[id], fold = f === 1, keep = f === 'open';
    const mini = !foot && (expert || fold || (!keep && !A.whyFirst('why:'+id)));
    const th = sec.theme && A.whyDeep ? A.whyDeep(sec.theme, 'The research behind it') : null;
    // fixw38 (a05): a store whose sales are typed (no register sends them in) reads the typed-sales words too
    const typedReg = !shopReg() || !!(A.daySales && A.daySales.noSync && A.daySales.noSync());
    const other = sec.goodOther && A.words && !A.words().isBook, good = typedReg && sec.goodNoShop ? sec.goodNoShop : other ? sec.goodOther : sec.good; // Store-type words (Dec 24); w27 (a04): no Shopify words for another register
    const ev = other ? sec.evOther : sec.ev; // wave 8 (zv315 #10): the bookstore study only for a bookstore
    const solo = !helpers().length; // wave 8 (zv315 #10): "running it yourself" lines only when nobody else is on the team
    const body = [
      ...(solo && sec.shortSolo ? sec.shortSolo : typedReg && sec.shortOther ? sec.shortOther : sec.short).map(p => h('p',{class:'small'}, A.words && !A.words().isBook ? p.replace('46% margin is fine for books and thin for gifts.', 'A margin that is fine for one kind of business is thin for another.') : p)), // a07: the "alone" line only with no team
      good && good.length ? h('div',null, h('h3',{class:'whyh'},'What good looks like'),
        h('table',{class:'tbl small'}, h('tbody',null, good.map(([k, v, alone]) => h('tr',null, h('td',null, h('b',null,k)), h('td',null, alone && solo ? v+' '+alone : v)))))) : null,
      h('details',{class:'whydeep'}, h('summary',{class:'small'}, h('b',null,'Go deeper')),
        ...sec.deep.map(p => h('p',{class:'small'}, p)),
        ev ? h('ul',{class:'whyev'}, ev.map(([f, label, url]) => h('li',{class:'small'}, f, ' ', h('span',{class:'muted'},'Source: '), h('a',{href:url, target:'_blank', rel:'noopener'}, label)))) : null,
        th),
      expert || foot ? null : h('p',{class:'small'}, h('button',{class:'linkbtn small', type:'button', onclick:() => { setFolded(id, mini ? 'open' : 1); A.route(); }}, mini ? 'Show the tip open on this screen' : 'Fold this to one line'))];
    if (foot) return [h('p',{class:'small'}, sec.tip), ...body];
    if (mini) return h('details',{class:'small fillwhy-mini'}, h('summary',null, '💡 Why '+sec.t+' is here'), h('p',{class:'small'}, sec.tip), ...body);
    return h('details',{class:'card gbox fillwhy'},
      h('summary',null, h('b',null,'💡 Why '+sec.t+' is here'), h('span',{class:'small', style:'flex-basis:100%'}, sec.tip), h('span',{class:'small muted'},'30 seconds ▾')),
      ...body);
  }

  // After a screen draws: why first, then what fills it (async; a quiet line once everything is in).
  function decorate(view, id){
    const sec = D.sections[id]; if (!sec) return;
    if (!A.demo && !A.sb && !id) return;
    if ((RANK[S().tier] || 1) < 3 && id !== 'timesheets') return; // money screens are manager and owner
    const hd = view.querySelector('.head'); if (!hd) return;
    if (FOOT.includes(id)) return foot(view, id);
    const why = whyCard(id), slot = h('div',{class:'fillslot'});
    hd.after(slot); if (why) hd.after(why);
    status(id).then(list => { slot.append(card(id, list)); }).catch(() => {});
  }

  // Anchor 6 (a03, a04, a05): on these screens the form or the numbers come first. The why, what good looks like, the
  // research and what fills the screen sit in one closed "Why this screen" row at the foot. Nothing is removed.
  const FOOT = ['expenses', 'payroll', 'timesheets', 'week'];
  function foot(view, id){
    const slot = h('div',{class:'fillslot'}),
      box = h('details',{class:'whyfoot fillwhy-mini'}, h('summary',null, h('b',null,'Why this screen ›')), ...whyCard(id, true), slot);
    // screens that draw after loading (Payroll, Timesheets) add below it, so it moves back to the foot,
    // just above "Something here confusing?" (trial.js)
    let fc = null;
    const toFoot = () => { const w = [...view.children].find(c => c.classList.contains('confusedwrap'));
      if (!w){ if (view.lastChild !== box) view.append(box); }
      else { if (view.lastChild !== w) view.append(w);
        if (w.previousSibling !== box) view.insertBefore(box, w); }
      if (fc && fc.nextSibling !== box) view.insertBefore(fc, box); };
    toFoot(); new MutationObserver(toFoot).observe(view, {childList:true});
    // something still missing (like "Type your sales instead"): that card stays open, just above the row
    status(id).then(list => { const c = card(id, list); if (c.classList.contains('fillcard')){ fc = c; toFoot(); } else slot.append(c); }).catch(() => {});
  }

  A.fillIn = {decorate, status, shopify, card, whyCard, sections:D.sections, sources:D.sources, reset:() => { shopCache = null; }};
})();
