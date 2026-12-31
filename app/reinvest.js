// Reorder and reinvest (#/reinvest): one list for "what should the next money go into?", built from what the store
// already carries. Christian, Dec 6 2026: "Can you make a reorder profile of new releases or needed copies of my existing
// collections on reorder or reinvestment? ... I do plan to enhance categories in the store".
//   1. Manga vol 1 and 2 : missing while later volumes are on the shelf (the manga rule, from reorder.js)
//   2. Refills           : below the Keep in stock number (reorder.js refillNeeds, the same rule as auto-refill)
//   3. New editions      : new and coming volumes in series you carry (vendor title lists, supabase/bookmix.sql
//                          series_releases), series that sold here first
//   4. Room to grow      : categories under your book mix aim, with series from What will sell that fit them
// Within each step, picks that move the book mix toward its aim come first. With a budget, the list is filled top
// down until the money runs out. Every line keeps the already-ordered guard and the margin rule (books 50%, games 40%
// by default, the owner can change them). Nothing is ordered here: ticked lines go on the running order list (#/tobuy).
// No AI: the store's numbers, the vendors' lists and fixed rules.
(function(){
  'use strict';
  const W = typeof window !== 'undefined' ? window : globalThis;
  const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const STEP = {
    manga12:{n:1, t:'Manga vol 1 and 2', ic:'📚'},
    refill:{n:2, t:'Refill what you carry', ic:'🔁'},
    newsells:{n:3, t:'New volumes in series that sell', ic:'🆕'},
    newcarry:{n:4, t:'New volumes in other series you carry', ic:'🆕'},
    grow:{n:5, t:'Room to grow', ic:'🌱'}
  };
  const isGame = l => /\bgames?\b|board game|card game|puzzle|dice|tabletop/i.test([l.cat, l.cls, l.title].join(' '));
  // input: {refill:[{isbn,title,qty,why,series,core}], releases:[{isbn,title,series,pub,list,cost,costEst,have,cat}],
  //   carried:[{series, sold}], grow:[{series, qty, why, cat}], onOrder(line)->copies, queued(line)->copies,
  //   mixDir(line)->'toward'|'away'|..., margins:{book, game}, budget (null = no limit), now}
  function plan(input){
    const m = Object.assign({book:0.5, game:0.4}, input.margins || {}), lines = [];
    const onOrder = input.onOrder || (() => 0), queued = input.queued || (() => 0), mixDir = input.mixDir || (() => 'none');
    const carried = new Map((input.carried || []).map(c => [norm(c.series), c]));
    const seriesHit = title => { let best = null, len = 0; carried.forEach((c, k) => { const t = ' ' + norm(title) + ' '; if (k && t.includes(' ' + k + ' ') && k.length > len){ best = c; len = k.length; } }); return best; };
    (input.refill || []).forEach(r => lines.push({step:/^Manga rule/.test(r.why || '') ? 'manga12' : 'refill', isbn:r.isbn || '', title:r.title, series:r.series || '', want:+r.qty || 1, why:r.why, cost:r.cost == null ? null : +r.cost, list:r.list == null ? null : +r.list, core:!!r.core, noIsbn:!!r.noIsbn, cat:r.cat || ''}));
    const seen = new Set(lines.map(l => l.isbn).filter(Boolean));
    (input.releases || []).forEach(r => { if (!r.isbn || seen.has(r.isbn) || (+r.have || 0) > 0) return; const c = seriesHit(r.series || r.title); if (!c) return; seen.add(r.isbn);
      const sells = (+c.sold || 0) > 0, soon = r.pub && r.pub > input.now;
      lines.push({step:sells ? 'newsells' : 'newcarry', isbn:r.isbn, title:r.title, series:c.series, want:sells && (+c.sold || 0) >= 4 ? 2 : 1, pub:r.pub || '', vendor:r.vendor || '',
        why:(soon ? 'Comes out ' : 'Came out ') + (r.pub || '') + '. You carry ' + c.series + (sells ? ' (' + c.sold + ' sold lately)' : '') + '.', cost:r.cost == null ? null : +r.cost, costEst:!!r.costEst, list:r.list == null ? null : +r.list, cat:r.cat || r.cls || ''}); });
    (input.grow || []).forEach(g => lines.push({step:'grow', isbn:'', title:g.series + ', Vol. 1', series:g.series, want:+g.qty || 1, why:g.why, cost:null, list:null, cat:g.cat || '', noIsbn:true}));
    lines.forEach(l => {
      l.onOrder = Math.max(0, +onOrder(l) || 0); l.queued = Math.max(0, +queued(l) || 0);
      l.qty = Math.max(0, l.want - l.onOrder - l.queued); l.dir = mixDir(l) || 'none';
      l.min = isGame(l) ? m.game : m.book; l.margin = l.cost != null && l.list > 0 ? Math.round((1 - l.cost / l.list) * 1000) / 1000 : null;
      l.state = l.qty === 0 ? (l.queued ? 'listed' : 'ordered') : l.noIsbn || !l.isbn ? 'find' : l.cost == null ? 'noprice' : l.margin != null && l.margin < l.min - 0.0005 ? 'margin' : 'ok';
      l.total = l.cost != null ? Math.round(l.cost * l.qty * 100) / 100 : null; });
    const DIR = {toward:0, mixed:1, same:1, none:1, away:2};
    lines.sort((a, b) => STEP[a.step].n - STEP[b.step].n || ((b.core ? 1 : 0) - (a.core ? 1 : 0)) || DIR[a.dir] - DIR[b.dir] || String(a.pub || '').localeCompare(String(b.pub || '')) || a.title.localeCompare(b.title));
    // the budget, top down; a line that doesn't fit whole takes as many copies as fit
    const budget = input.budget == null || input.budget === '' ? null : Math.max(0, +input.budget || 0);
    let spent = 0;
    lines.forEach(l => { l.inBudget = false; if (l.state !== 'ok') return;
      if (budget == null){ l.inBudget = true; spent += l.total; return; }
      const fit = l.cost > 0 ? Math.min(l.qty, Math.floor((budget - spent + 1e-9) / l.cost)) : l.qty;
      if (fit > 0){ l.inBudget = true; if (fit < l.qty){ l.cut = l.qty - fit; l.qty = fit; l.total = Math.round(l.cost * fit * 100) / 100; } spent += l.total; } });
    spent = Math.round(spent * 100) / 100;
    return {lines, spent, budget, left:budget == null ? null : Math.round((budget - spent) * 100) / 100, counts:Object.fromEntries(Object.keys(STEP).map(k => [k, lines.filter(l => l.step === k).length]))};
  }
  const PURE = {plan, STEP, isGame, norm};

  const A = W.SSApp;
  if (!A || !A.h){ W.SSReinvest = PURE; return; }

  // ---------- in the app ----------
  const {h, head, toast} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const isOwner = () => (RANK[S().tier] || 0) >= 4;
  const site = () => S().site;
  const today = () => A.isoDay(new Date());
  const money = n => A.money ? A.money(n) : '$' + (+n).toFixed(2);
  function R(){ const s = S(); s.bookmix = s.bookmix || {}; s.bookmix.sites = s.bookmix.sites || {}; const x = s.bookmix.sites[site()] = s.bookmix.sites[site()] || {};
    x.reinvest = Object.assign({budget:'', book:50, game:40, back:30, ahead:90}, x.reinvest || {}); return x.reinvest; }
  const LO = () => W.SSListOrder, U = () => LO() && LO().ui;
  const inv = () => { const x = (S().inv && S().inv[site()]) || []; return Array.isArray(x) ? x : []; };

  // series the store carries: Keep in stock, and every series with a volume on the shelf; sales from What will sell
  function carried(){
    const RO = W.SSReorder, out = new Map(), add = (series, o) => { const k = norm(series); if (!k || k.length < 3) return; const c = out.get(k) || {series, sold:0, core:false}; Object.assign(c, o || {}); out.set(k, c); };
    (S().keep || []).filter(x => x.site === site()).forEach(x => add(x.series, {core:x.tier === 'Core'}));
    inv().filter(it => (+it.have || 0) > 0 && RO && RO.volOf(it.t) != null).forEach(it => add(RO.seriesOf(it.t)));
    let rows = []; try { rows = W.SSTrends && W.SSTrends.current ? W.SSTrends.current().rows : []; } catch(e){}
    rows.forEach(r => { const c = out.get(norm(r.series)); if (c) c.sold = Math.max(c.sold, +r.sold || 0); });
    return [...out.values()];
  }
  // new editions: the vendors' title lists (live), or a tiny sample in the demo
  let relCache = null;
  async function releases(set){
    const from = A.addDays(today(), -(+set.back || 30)), to = A.addDays(today(), +set.ahead || 90), key = site() + from + to;
    if (relCache && relCache.key === key && Date.now() - relCache.at < 10 * 60e3) return relCache;
    let rows = [], src = 'none';
    if (A.demo){ rows = [{isbn:'9780000000217', title:'Sample Manga, Vol. 2', series:'Sample Manga', pub:A.addDays(today(), 12), list:11.99, cost:5.99, have:0},
      {isbn:'9780000000224', title:'Sample Manga, Vol. 3', series:'Sample Manga', pub:A.addDays(today(), 40), list:11.99, cost:6.95, have:0}]; src = 'sample'; }
    else if (A.sb){ try { const r = await A.sb.rpc('series_releases', {p_from:from, p_to:to}); if (!r.error && Array.isArray(r.data)){ src = 'catalog';
      rows = r.data.map(x => ({isbn:x.k, title:x.title, series:x.series || '', pub:x.pub || '', list:x.list == null ? null : +x.list, cost:x.cost == null ? null : +x.cost, vendor:x.vendor || '', have:+x.have || 0, cls:x.cls || ''})); } else src = 'missing'; } catch(e){ src = 'missing'; } }
    // no vendor cost yet: estimate it from list price and the vendor this ISBN would be ordered through
    const st = U() ? U().set() : null;
    rows.forEach(r => { if (r.cost == null && r.list > 0 && LO() && st){ const k = LO().preferred(r.isbn, '', st), c = U().chan(k); if (c && c.off != null){ r.cost = Math.round(r.list * (1 - c.off) * 100) / 100; r.costEst = true; } } });
    relCache = {key, at:Date.now(), rows, src}; return relCache;
  }
  function refillLines(){
    const RO = W.SSReorder, K = W.SSKeep; if (!RO) return [];
    const keep = new Map((S().keep || []).filter(x => x.site === site()).map(x => [norm(x.series), x]));
    return RO.refillNeeds(inv(), {manga12:true, targetFor:t => K && K.targetFor ? K.targetFor(t) : null}).map(l => {
      const it = inv().find(x => (l.isbn && x.isbn === l.isbn) || norm(x.t) === norm(l.title)) || {};
      return Object.assign(l, {cost:it.cost > 0 ? +it.cost : null, list:it.price > 0 ? +it.price : null, cat:it.cat || '', core:!!(keep.get(norm(l.series)) || {}).tier && keep.get(norm(l.series)).tier === 'Core'}); });
  }
  // room to grow: categories under the book mix aim, and What will sell series new to the store that would help
  function growLines(){
    const X = W.SSMix; if (!X || !X.hasAim || !X.hasAim()) return {under:[], lines:[]};
    const m = X.current(), set = X.mySet(), under = (m.axes.cat || []).filter(r => r.aimed && r.gap != null && r.gap <= -5);
    let rows = []; try { rows = W.SSTrends && W.SSTrends.current ? W.SSTrends.current().rows : []; } catch(e){}
    const lines = rows.filter(r => r.isNew && r.conf !== 'low').map(r => { const p = X.profile({title:r.series + ' Vol. 1'}, X.tags(), X.cats(), new Date().getFullYear()), e = X.effect(m, p, r.keep, set.targets);
      return e.dir === 'toward' ? {series:r.series, qty:r.keep, cat:p.cat, why:'What will sell #' + r.rank + ' (' + (r.conf === 'high' ? 'sure' : 'fairly sure') + '), and ' + (p.cat || 'its category') + ' is under your aim'} : null; }).filter(Boolean).slice(0, 8);
    return {under, lines};
  }
  const guard = l => W.SSKeep && W.SSKeep.alreadyFor ? W.SSKeep.alreadyFor({code:l.isbn, title:l.title}).reduce((a, x) => a + (+x.qty || 0), 0) : 0;
  const queuedFor = l => U() ? U().Q().filter(x => !x.placed && !x.gone && ((l.isbn && x.isbn === l.isbn) || (!l.isbn && norm(x.title) === norm(l.title)))).reduce((a, x) => a + (+x.qty || 1), 0) : 0;
  const mixDir = l => { const X = W.SSMix; if (!X || !X.hasAim || !X.hasAim()) return 'none'; const p = X.profile({title:l.title, isbn:l.isbn}, X.tags(), X.cats(), new Date().getFullYear()); if (l.cat && !p.cat) p.cat = l.cat; return X.effect(X.current(), p, l.want, X.mySet().targets).dir; };

  // fixw42 (b01): the app can't see any stock: no stock list here and no series kept
  const blind = () => !A.demo && !inv().length && !(S().keep || []).some(x => x.site === site());
  let shopLinked = null; // live: is Shopify connected? (asked once per load)
  async function linked(){
    if (shopLinked != null || A.demo || !A.sb) return !!shopLinked;
    try { const r = await A.sb.rpc('shopify_status'); shopLinked = !!(r.data && r.data.connected); } catch(e){ shopLinked = false; }
    return shopLinked;
  }
  function noStock(){
    const shop = !A.usesShopify || A.usesShopify(), cnt = A.VIEWS.count && A.viewOn('count');
    // Shopify connected: its counts are read on Restock; this list reads the app's own stock list
    if (shopLinked) return h('div',{class:'card rv-nostock'}, h('p',null, 'Refills from Shopify\'s counts are on ', h('a',{href:'#/restock'},'Restock'), '. This list adds the manga rule and new volumes once you keep series in stock (',
      h('a',{href:'#/keepstock'},'Keep in stock'), ').'));
    return h('div',{class:'card warn rv-nostock'}, h('h2',null,'I can\'t see your stock yet'),
      h('p',null, 'So I can\'t tell what to refill. ' + (shop ? 'Connect Shopify and your counts come in by themselves, or count a shelf.' : 'Count a shelf, or add what you sell on Inventory.')),
      h('div',{class:'row'}, shop ? h('a',{class:'btn',href:'#/shopify'},'Connect Shopify') : h('a',{class:'btn',href:'#/inventory'},'Open Inventory'), cnt ? h('a',{class:'btn ghost',href:'#/count'},'Count a shelf') : null));
  }
  const STATE = {ok:['', ''], listed:['Already on the running order list', 'calm'], ordered:['Already ordered', 'calm'], find:['Find the ISBN and price', 'grey'], noprice:['No price yet', 'grey'], margin:['Under your margin', 'amber']};
  async function view(v){
    v.append(head('Stock · ' + A.site().name, 'Reorder and reinvest', 'Where the next money for stock should go: refills, manga vol 1 and 2, new volumes in series you carry, then categories you want to grow. Fill it to a budget, then put it on the running order list.'));
    if (!isMgr()){ v.append(h('div',{class:'card'}, 'A manager or the owner plans reorders and reinvesting.')); return; }
    const set = R();
    const budget = h('input',{type:'number', min:'0', step:'10', value:String(set.budget), placeholder:'No limit', style:'width:8em', 'aria-label':'Money to put back into stock, in dollars'});
    budget.addEventListener('change', () => { set.budget = budget.value === '' ? '' : Math.max(0, Math.round(+budget.value || 0)); A.save(); A.route(); });
    const mIn = (k, label) => { const i = h('input',{type:'number', min:'0', max:'95', value:String(set[k]), style:'width:4.5em', disabled:!isOwner(), 'aria-label':label});
      i.addEventListener('change', () => { set[k] = Math.max(0, Math.min(95, Math.round(+i.value || 0))); A.save(); A.route(); }); return i; };
    const ahead = h('select',{'aria-label':'New volumes coming out in the next'}, [[30,'30 days'],[60,'60 days'],[90,'90 days'],[180,'6 months']].map(([d, t]) => h('option',{value:String(d), selected:+set.ahead === d}, t)));
    ahead.addEventListener('change', () => { set.ahead = +ahead.value; relCache = null; A.save(); A.route(); });
    v.append(h('div',{class:'card'}, h('div',{class:'row'}, h('label',{class:'f'}, 'Money to put back into stock ($)', budget), h('label',{class:'f'}, 'New volumes out in the next', ahead)),
      h('div',{class:'row small'}, h('label',null, 'Margin at least: books ', mIn('book', 'Lowest margin for books, percent'), '%'), h('label',null, ' games ', mIn('game', 'Lowest margin for games, percent'), '%'),
        isOwner() ? null : h('span',{class:'muted'}, ' (the owner sets these)')),
      h('p',{class:'small muted'}, 'Nothing is ordered here. Ticked lines go on the running order list, where you place the order with each vendor. Copies already ordered or already on the list are taken off first.')));
    const out = h('div'); v.append(out);
    out.append(h('p',{class:'small muted'}, 'Working out the list…'));
    const rel = await releases(set);
    if (blind()) await linked();
    const p = plan({refill:refillLines(), releases:rel.rows, carried:carried(), grow:growLines().lines, onOrder:guard, queued:queuedFor, mixDir,
      margins:{book:(+set.book || 0) / 100, game:(+set.game || 0) / 100}, budget:set.budget === '' ? null : +set.budget, now:today()});
    const g = growLines();
    out.replaceChildren();
    if (p.lines.length || !blind()) out.append(h('div',{class:'card'}, h('h2',null, p.budget == null ? 'Everything worth buying: ' + money(p.spent) : money(p.spent) + ' of ' + money(p.budget) + ' planned'),
      h('p',{class:'small'}, p.lines.filter(l => l.inBudget).length + ' lines fit' + (p.budget == null ? '' : ', ' + money(p.left) + ' left') + '. ' +
        (Object.entries(p.counts).filter(e => e[1]).map(e => e[1] + ' ' + STEP[e[0]].t.toLowerCase()).join(', ') + '.').replace(/^\.$/, '')),
      rel.src === 'missing' ? h('p',{class:'small muted'}, 'New volumes need the vendors\' title lists (Catalog imports) and supabase/bookmix.sql. Until then the list shows refills and the manga rule.') :
        rel.src === 'sample' ? h('p',{class:'small muted'}, 'Sample store: the new volumes are made up.') : null));
    if (g.under.length) out.append(h('div',{class:'card'}, h('h3',null, '🌱 Categories under your aim'), h('ul',{class:'small'}, g.under.map(r => h('li',null, r.l + ': aim ' + r.target + '%, ordering ' + Math.round(r.share) + '%'))),
      h('p',{class:'small muted'}, 'Within each step below, picks that move you toward your aim come first. Set the aim on ', h('a',{href:'#/bookmix'}, 'Your book mix'), '.')));
    const ticks = [];
    Object.keys(STEP).forEach(k => {
      const ls = p.lines.filter(l => l.step === k); if (!ls.length) return;
      const card = h('div',{class:'card'}, h('h2',null, STEP[k].ic + ' ' + STEP[k].t));
      ls.forEach(l => {
        const st = STATE[l.state], can = l.state === 'ok' || l.state === 'margin';
        const tick = h('input',{type:'checkbox', checked:l.inBudget, disabled:!can, 'aria-label':'Put ' + l.title + ' on the running order list'});
        const qty = h('input',{type:'number', min:'1', max:'99', value:String(Math.max(1, l.qty)), style:'width:4em', disabled:!can, 'aria-label':'Copies of ' + l.title});
        if (can) ticks.push({l, tick, qty});
        card.append(h('div',{class:'item'}, h('div',{class:'row'}, can ? tick : null, h('b',null, l.title), st[0] ? h('span',{class:'chip ' + st[1]}, st[0]) : null,
            l.inBudget && l.cut ? h('span',{class:'chip amber'}, l.cut + ' more if the budget allows') : null, !l.inBudget && l.state === 'ok' ? h('span',{class:'chip grey'}, 'Over the budget') : null,
            W.SSMix && W.SSMix.chip ? W.SSMix.chip(l.title, l.isbn, l.qty || l.want) : null),
          h('span',{class:'small muted'}, l.why),
          h('span',{class:'small'}, [l.isbn, l.cost != null ? (l.costEst ? 'about ' : '') + money(l.cost) + ' each' + (l.costEst ? ' (estimated from list price)' : '') : '', l.list ? 'list ' + money(l.list) : '',
            l.margin != null ? Math.round(l.margin * 100) + '% margin' + (l.state === 'margin' ? ' (under ' + Math.round(l.min * 100) + '%: ask for a better discount, or skip)' : '') : '', l.vendor ? 'best from ' + l.vendor : ''].filter(Boolean).join(' · ')),
          l.onOrder || l.queued ? h('p',{class:'small guard-line'}, '⚠ ' + [l.onOrder ? l.onOrder + ' already ordered' : '', l.queued ? l.queued + ' already on the running order list' : ''].filter(Boolean).join(', ') + ': taken off.') : null,
          can ? h('label',{class:'small'}, 'Copies ', qty) : l.state === 'find' ? h('a',{class:'small', href:'#/titles/' + encodeURIComponent(l.series || l.title)}, 'Find it in Title search') : null));
      });
      out.append(card);
    });
    // fixw42 (b01): no stock in the app means nothing can be checked: say so and how to fill it, never "all good"
    if (!p.lines.length) out.append(blind() ? noStock() : h('div',{class:'card'}, h('p',null, 'Nothing to refill and no new volumes in your series right now.')));
    else if (blind()) out.prepend(noStock());
    if (ticks.length) out.append(h('div',{class:'row'}, h('button',{class:'btn', type:'button', onclick:() => {
      const pick = ticks.filter(t => t.tick.checked && +t.qty.value > 0); if (!pick.length) return toast('Tick at least one line');
      const q = U().Q(), st = U().set();
      pick.forEach(({l, qty}) => q.push({id:A.uid(), at:today(), isbn:l.isbn, title:l.title, qty:Math.min(99, Math.round(+qty.value)), ch:LO().preferred(l.isbn, '', st), src:'Reinvest', status:'Order',
        note:STEP[l.step].t + ': ' + l.why, cost:l.cost}));
      A.save(); toast(pick.length + ' line' + (pick.length === 1 ? '' : 's') + ' added to the running order list'); location.hash = '#/tobuy'; }}, 'Put ticked lines on the running order list'),
      h('a',{class:'btn ghost', href:'#/tobuy'}, 'Open the running order list')));
  }

  A.register({id:'reinvest', name:'Reorder and reinvest', what:'Where the next money for stock should go: refills, manga vol 1 and 2, new volumes in series you carry and categories to grow, filled to a budget.', tiers:['manager','owner'],
    views:{reinvest:{t:'Reorder and reinvest', ic:'💸', render:view}}});
  if (A.addScreenTips) A.addScreenTips({reinvest:'Type what you can spend; the list fills top down: manga vol 1 and 2, refills, new volumes in series you carry, then categories to grow. Tick and put them on the running order list.'});
  W.SSReinvest = Object.assign({}, PURE, {carried, refillLines, growLines, releases, guard, queuedFor, mixDir, settings:R});
})();
