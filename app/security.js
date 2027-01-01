// Cameras and security (#/security): the section Christian asked for on Dec 9 2026 ("shoplifting trends, demographics,
// facts that reduce or increase that, shrinkage costs, etc"). Content lives in security-data.js; this file draws it.
//
// One screen, six parts, in the order a new owner needs them:
//   1. What theft costs you: yearly sales (from How you compare when it can add them up) x shrink % -> lost at retail,
//      at cost, and the extra sales it takes to earn the loss back; plus SSEvidence.worth's range for the 'shrink' move.
//   2. Your camera plan: the placement checklist, ticked per store (saved in state.security[site]).
//   3. Trends: police data next to the big chains' survey, with why they disagree.
//   4. Who steals: behavior, never looks.
//   5. What raises or lowers theft, and what doesn't work.
//   6. Cameras: what to buy, never-point-at list, signs, keeping footage, Wisconsin law.
//   Plus: what changes for this kind of business, the four lessons, and every source with its strength.
// New mode: the calculator, the plan and "who steals" open; every other part folded, its why shown under its title so
// you know whether to open it (teach only what's needed now). Expert mode: only the calculator and plan open, no whys.
(function(){
  const A = window.SSApp, D = window.SSSecurityData; if (!A || !D) return;
  const {h} = A;
  const S = () => A.state();
  const E = () => window.SSEvidence;
  const expert = () => A.helpLevel && A.helpLevel() === 'expert';
  const usd = n => '$' + Math.round(n).toLocaleString('en-US');
  const mine = () => { const s = S(); s.security = s.security || {}; const m = s.security[s.site] = s.security[s.site] || {}; m.placed = m.placed || {}; return m; };
  const rec = id => (E() && E().findings[id]) || null;
  const chip = id => { const f = rec(id); if (!f) return null; const lv = E().grade[f.grade] || f.grade;
    return h('a',{class:'chip' + (['solid','some'].includes(f.grade) ? ' calm' : f.grade === 'myth' ? ' amber' : ' grey'), href:f.url, target:'_blank', rel:'noopener', title:f.src}, lv); };
  const chips = ids => (ids && ids.length) ? h('span',{class:'sec-chips'}, ' ', ...ids.map(chip).filter(Boolean)) : null;

  // Which FIT entry for this store's business type (bookstore -> retail). Other threads add types; unknown ones get retail.
  function fitFor(){
    const site = (A.site && A.site()) || {}, types = (A.D && A.D.BUSINESS_TYPES) || {};
    const type = site.type || 'retail', name = (types[type] && types[type].name) || type;
    const hit = D.fitMatch.find(([re]) => re.test(type) || re.test(name));
    return {type, name, key:hit ? hit[1] : 'retail'};
  }

  // A part of the screen: open with its lede in New mode, folded to its title line in Expert mode.
  function part(id, icon, title, lede, body, o){
    o = o || {};
    const d = h('details',{class:'card sec-part', id:'sec-' + id});
    if (o.open || (o.openNew && !expert())) d.open = true;
    d.append(h('summary',null, h('h2',{style:'display:inline'}, icon + ' ' + title), o.sub ? h('span',{class:'small muted'}, ' · ' + o.sub) : null,
      lede && !expert() ? h('span',{class:'small muted sec-lede'}, lede) : null));
    [].concat(body).filter(Boolean).forEach(b => d.append(b));
    return d;
  }

  // fixp17 (p38 #7): the calculator started at $150,000 while the store's own sales said about $330,000. It starts from
  // the store's own last 12 months (typed days and Shopify's days) when there are 2+ weeks of them, and says which.
  let own = null, ownFor = '', ownP = Promise.resolve(null);
  async function ownSales(){
    const D = A.daySales; if (!D || !D.typed || (A.RANK[S().tier] || 0) < A.RANK.manager) return null;
    const t = A.isoDay(new Date()), from = A.addDays(t, -365), shop = D.shopDays ? await D.shopDays(from, t).catch(() => null) : null;
    const typed = D.typed(from, t, S().site, shop ? shop.days : null), days = typed.map(x => x.d).concat(shop ? [...shop.days] : []).sort();
    if (days.length < 14) return null;
    const total = typed.reduce((a, x) => a + (+x.net || 0), 0) + (shop ? +shop.net || 0 : 0),
      span = Math.max(1, Math.round((new Date(t + 'T12:00:00') - new Date(days[0] + 'T12:00:00')) / 864e5));
    if (!(total > 0)) return null;
    const yr = span >= 350 ? total : total / span * 365, src = shop && shop.days.size ? (typed.length ? 'Shopify and typed sales' : 'Shopify') : 'the sales typed here';
    return {sales:Math.round(yr / 1000) * 1000, say:(span >= 350 ? 'Your last 12 months' : 'Your ' + days.length + ' days of sales, made into a year') + ', from ' + src + '.'};
  }
  // fixp18 (p38 #5): after a compare on Stock count, offer its shrink (copies fewer / copies counted then), saying where from
  function fromCount(m){
    const k = A.countShrink && A.countShrink();
    if (!k || !k.fewer) return null;
    const when = A.fmtDate(k.from) + ' to ' + (k.to ? A.fmtDate(k.to) : 'now');
    return h('span',{class:'small muted'}, 'Your count: ' + k.fewer + ' fewer of ' + k.was + ' copies (' + k.secs.slice(0, 2).join(', ') + ', ' + when + ') = ' + k.pct + '%. That includes anything sold in between, so it is the most it could be. ',
      +m.rate === k.pct ? h('b',null,'Using it ✓') : h('button',{type:'button', class:'btn quiet sm', onclick:() => { m.rate = k.pct; A.save(true); A.route(); }}, 'Use ' + k.pct + '%'));
  }
  // ---------- 1. What theft costs you ----------
  function costCard(){
    const m = mine(), box = h('div',{class:'grid'});
    const num = (label, key, def, step, hint) => { const inp = h('input',{type:'number', inputmode:'decimal', min:'0', step:step || 'any', value:m[key] != null ? m[key] : def, 'aria-label':label});
      inp.addEventListener('input', () => { m[key] = inp.value === '' ? null : +inp.value; A.save(true); draw(); });
      return h('label',{class:'f'}, label, inp, hint ? h('span',{class:'small muted'}, hint) : null); };
    const out = h('div',{class:'sec-out', 'aria-live':'polite'});
    const v = k => +(m[k] != null ? m[k] : DEF[k]);
    const key = S().site + S().tier;
    if (ownFor !== key){ ownFor = key; own = null; ownP = ownSales().catch(() => null); ownP.then(x => { own = x; if (x && m.sales == null && location.hash === '#/security') A.route(); }).catch(() => {}); }
    const DEF = {sales:own ? own.sales : 150000, rate:1.5, gm:45, net:5};
    function draw(){
      const sales = v('sales'), rate = v('rate') / 100, gm = v('gm') / 100, net = v('net') / 100;
      const retail = sales * rate, cost = retail * (1 - gm), need = net > 0 ? cost / net : null;
      const w = E() && E().worth ? (E().worth(sales).find(x => x.m.id === 'shrink') || null) : null;
      out.replaceChildren(
        h('div',{class:'sec-nums'},
          h('div',null, h('b',null, usd(retail)), h('span',{class:'small muted'}, ' missing a year, at shelf price')),
          h('div',null, h('b',null, usd(cost)), h('span',{class:'small muted'}, ' what you paid for it: straight out of profit')),
          need ? h('div',null, h('b',{class:'sec-big'}, usd(need)), h('span',{class:'small muted'}, ' of extra sales to earn that back at a ' + (net * 100).toFixed(0) + '% profit margin')) : null),
        w ? h('p',{class:'small'}, '📈 A camera with a public screen and nobody out of view could be worth ', h('b',null, usd(w.lo) + ' to ' + usd(w.hi)), ' a year on your sales. ',
          h('details',{class:'sec-why'}, h('summary',{class:'small muted'}, 'How that\'s worked out'), h('p',{class:'small muted'}, w.m.why))) : '',
        h('p',{class:'small muted'}, 'Shrink at big chains averaged 1.6% of sales (2022); two in three small and midsize retailers said theirs was above 1.5%. Your own count is the number to trust: ', h('a',{href:'#/count'}, 'count a section'), '.'));
    }
    const x = expert();
    box.append(h('div',{class:'sec-inputs'},
      num('Sales a year', 'sales', DEF.sales, '1000', m.sales == null ? (own ? own.say : 'Not known yet: $150,000 is a starting guess. Type yours.') : m.salesFrom || (x ? null : 'Type yours, or it fills in from How you compare.')),
      num('Shrink, % of sales', 'rate', DEF.rate, '0.1', fromCount(m) || (x ? null : 'From your count. Not counted yet? 1.5% is the industry figure.')),
      num('Gross margin %', 'gm', DEF.gm, '1', x ? null : 'Left of a sale after what you paid for it.'),
      num('Profit margin %', 'net', DEF.net, '0.5', x ? null : 'Left after every bill. Many small shops: 2% to 10%.')), out);
    draw();
    // Fill sales and margin from How you compare once, if the owner hasn't typed them.
    if (m.sales == null && !own && A.compare && A.compare.gather){
      ownP.then(o => o ? null : A.compare.gather(new Date().getFullYear())).then(g => { if (!g || !g.sales || mine().sales != null) return;
        m.sales = Math.round(g.sales); if (g.gm && m.gm == null) m.gm = Math.round(g.gm); m.salesFrom = g.sample ? 'Sample store numbers (demo).' : 'From How you compare (' + ((g.so.sales || {}).from || 'your sales') + ').';
        A.save(true); if (location.hash === '#/security') A.route(); }).catch(() => {});
    }
    return part('cost', '💸', 'What theft costs you', 'A missing book costs what you paid for it, and that comes straight out of profit. This shows how many extra sales it takes to earn it back.', box, {open:true});
  }

  // ---------- 2. Your camera plan ----------
  function planCard(){
    const m = mine(), done = D.places.filter(p => m.placed[p.id]).length;
    const list = h('ul',{class:'sec-plan'}, D.places.map(p => {
      const cb = h('input',{type:'checkbox', checked:!!m.placed[p.id], 'aria-label':p.t});
      cb.addEventListener('change', () => { m.placed[p.id] = cb.checked ? new Date().toISOString().slice(0, 10) : null; if (!cb.checked) delete m.placed[p.id]; A.save(true); A.route(); });
      return h('li',null, h('label',null, cb, ' ', h('b',null, p.t)), expert() ? null : h('div',{class:'small muted'}, p.why, chips(p.ids)));
    }));
    const never = h('div',{class:'sec-never'}, h('p',null, h('b',null,'🚫 Never point a camera at:')), h('ul',{class:'small'}, D.never.map(n => h('li',null,n))));
    return part('plan', '📹', 'Your camera plan', 'Tick each spot once a camera covers it. Door first; if you can afford only one camera, that\'s the one.',
      [list, never, h('p',{class:'small'}, h('a',{href:'#/lesson/cameras'}, '🎓 Cameras that actually help'), ' (4 minutes)')], {open:true, sub:done + ' of ' + D.places.length + ' covered'});
  }

  // ---------- 3. Trends ----------
  function trendsCard(){
    const rows = D.trends.map(t => h('li',null, h('b',null, t.t + ': '), t.n, chips([t.id])));
    return part('trends', '📊', 'Is theft going up or down?', 'Two counters, and they don\'t always agree. Both say 2025 was down.',
      [h('ul',{class:'small'}, rows), h('details',null, h('summary',{class:'small'}, 'Why the numbers disagree'), ...D.trendDispute.map(p => h('p',{class:'small'}, p)), chips(['orcmyth']))],
      {sub:'2025: down'});
  }

  // ---------- 4. Who steals ----------
  function whoCard(){
    return part('who', '👀', 'Who steals: watch what people do, not who they are', 'This is the part most people get wrong, and getting it wrong costs good customers.',
      [...D.who.map(w => h('div',{class:'sec-who'}, h('p',null, h('b',null, w.t)), h('p',{class:'small'}, w.p, chips([w.id])))),
        h('div',{class:'sec-two'},
          h('div',null, h('p',null, h('b',null,'Watch for (any one alone means nothing)')), h('ul',{class:'small'}, D.behaviors.map(b => h('li',null,b)))),
          h('div',null, h('p',null, h('b',null,'Not a sign')), h('ul',{class:'small'}, D.notSigns.map(b => h('li',null,b))))),
        h('p',{class:'small'}, '🛑 The store\'s rule: greet, offer help, stay near. Never accuse, chase, grab or search. Tell the person in charge. ', h('a',{href:'#/lesson/watch'}, '🎓 Lesson (3 min)'))],
      {sub:'behavior, never looks', openNew:true});
  }

  // ---------- 5. What raises or lowers theft ----------
  function factorsCard(){
    const col = dir => D.factors.filter(f => f.dir === dir).map(f => h('li',null, h('b',null, f.t), expert() ? chips(f.ids) : [h('br'), h('span',{class:'small'}, f.p), chips(f.ids)]));
    return part('factors', '⚖️', 'What raises theft, and what lowers it', 'What a store sells and how it\'s laid out matter more than who walks in.',
      [h('div',{class:'sec-two'},
        h('div',null, h('p',null, h('b',null,'⬆️ Raises it')), h('ul',{class:'small'}, col('up'))),
        h('div',null, h('p',null, h('b',null,'⬇️ Lowers it')), h('ul',{class:'small'}, col('down')))),
       h('details',null, h('summary',{class:'small'}, '❌ What doesn\'t work, or is a myth'), h('ul',{class:'small'}, D.myths.map(x => h('li',null, h('b',null, x.t + ': '), x.p, chips(x.ids)))))]);
  }

  // ---------- 6. Cameras: buy, signs, footage, law ----------
  function camerasCard(){
    const buy = h('ul',{class:'small'}, D.buy.map(b => h('li',null, h('b',null, b.t + ': '), b.p, b.est ? h('span',{class:'chip'}, 'Our estimate') : null,
      b.src ? [' ', h('a',{href:b.src[0], target:'_blank', rel:'noopener'}, b.src[1])] : null, chips(b.ids))));
    const signs = h('ul',{class:'small'}, D.signs.map(s => h('li',null,s)));
    const keep = h('ul',{class:'small'}, D.keep.map(k => h('li',null, h('b',null, k.t + ': '), k.p, chips(k.ids))));
    const law = h('ul',{class:'small'},
      h('li',null, h('b',null,'Video in the store\'s open areas: '), 'allowed. ', chips(['wis94208'])),
      h('li',null, h('b',null,'Sound: '), 'turn it off. Recording conversations you\'re not part of is a felony in Wisconsin. ', chips(['wis96831'])),
      h('li',null, h('b',null,'Restrooms and changing areas: '), 'never. A crime in Wisconsin. ', chips(['wis94208'])),
      h('li',null, h('b',null,'Holding someone: '), 'the law allows a reasonable detention by you or an adult employee; the store\'s rule is still don\'t. ', chips(['wis94350'])),
      h('li',null, h('b',null,'Face-matching software: '), 'don\'t. A national chain was banned from it after thousands of false matches. ', chips(['riteaid2023'])),
      h('li',null, h('b',null,'Suing for it: '), 'value plus damages, capped at $500 a theft ($300 for a minor). ', chips(['wis94351'])));
    return part('cameras', '🛒', 'Cameras: what to buy, signs, footage and the law', 'Wired, local, video only, a strong password, and a screen people can see.',
      [h('h3',null,'What to buy'), buy, h('h3',null,'Signs and telling people'), signs, h('h3',null,'Keeping and sharing footage'), keep,
       h('p',{class:'small'}, h('a',{href:'#/lesson/footage'}, '🎓 Save and share footage the right way'), ' (3 minutes)'),
       h('h3',null,'Wisconsin law in six lines'), law, h('p',{class:'small muted'}, 'Checked ' + D.checked + ' on the statutes and official pages linked. Not legal advice; laws change, and the app re-checks each January.')],
      {sub:'wired, local, video only'});
  }

  // ---------- For this kind of business ----------
  function fitCard(){
    const f = fitFor(), x = D.fit[f.key];
    const others = Object.entries(D.fit).filter(([k]) => k !== f.key);
    return part('fit', '🏪', 'For your kind of business', null,
      [h('p',null, h('b',null, x.t), h('span',{class:'small muted'}, ' (this store: ' + f.name + ')')), h('ul',{class:'small'}, x.p.map(p => h('li',null,p))), chips(x.ids),
       h('details',null, h('summary',{class:'small'}, 'Other kinds of business'), ...others.map(([, o]) => h('div',null, h('p',{class:'small'}, h('b',null, o.t)), h('ul',{class:'small'}, o.p.map(p => h('li',null,p))), chips(o.ids))))],
      {sub:x.t});
  }

  // ---------- Lessons and sources ----------
  function learnCard(){
    const B = window.SSBasicsData, ls = D.lessons.map(id => B.lessons[id]).filter(Boolean);
    const srcs = D.rows.map(r => rec(r[0])).filter(Boolean);
    return part('learn', '🎓', 'Lessons and sources', null,
      [h('ul',{class:'sec-lessons'}, ls.map(l => h('li',null, h('a',{href:'#/lesson/' + l.id}, l.ic + ' ' + l.t), h('span',{class:'small muted'}, ' · ' + l.min + ' min')))),
       h('p',{class:'small'}, 'Also: ', h('a',{href:'#/lesson/shrink'}, 'Shrink: where stock disappears'), ' · ', h('a',{href:'#/lesson/theft'}, 'Theft, insurance and write-offs'), ' · ', h('a',{href:'#/shelf'}, 'Shelf count from photos')),
       h('details',null, h('summary',{class:'small'}, srcs.length + ' sources checked ' + D.checked),
         h('ul',{class:'small'}, srcs.map(f => h('li',null, f.claim + ' ', h('a',{href:f.url, target:'_blank', rel:'noopener'}, f.src), ' ', chip(f.id)))))],
      {sub:ls.length + ' short lessons'});
  }

  function view(v){
    v.append(h('div',{class:'head'}, h('span',{class:'eyebrow'}, 'Stock · keep what you bought'), h('h1',null,'Cameras and security'),
      h('p',{class:'muted'}, expert() ? 'Theft costs, your camera plan, trends, who steals, what works, cameras and the law.'
        : 'What theft really costs, who steals and why (it isn\'t who you think), what cuts it, and how to set up cameras that help without breaking the law or your customers\' trust.')));
    if ((A.RANK[S().tier] || 0) < (A.RANK.lead || 2)){ v.append(h('div',{class:'card'}, h('p',null,'Your part: greet everyone, stay near, never confront. '), h('a',{class:'btn', href:'#/lesson/watch'}, '👀 Watch what people do, not who they are'))); return; }
    if (!expert()) v.append(h('div',{class:'card sec-start'}, h('p',null, h('b',null,'New here? Three steps:')),
      h('ol',{class:'small'}, h('li',null, 'Put your numbers in "What theft costs you" below.'), h('li',null, 'Walk the floor from the counter and tick your camera plan.'), h('li',null, 'Have everyone take the 3-minute ', h('a',{href:'#/lesson/watch'}, 'Watch what people do'), ' lesson.'))));
    v.append(costCard(), planCard(), whoCard(), factorsCard(), camerasCard(), trendsCard(), fitCard(), learnCard());
  }

  A.register({id:'security', name:'Cameras and security', what:'What theft costs you, a camera plan, shoplifting trends, who steals (behavior, never looks), what raises or lowers theft, and cameras set up within the law.', tiers:['staff','lead','manager','owner'],
    views:{security:{t:'Cameras and security', ic:'📹', render:view, area:'stock', group:'Theft and cameras'}}});
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => { if (t.modules && !t.modules.includes('security')) t.modules.push('security'); });
  if (A.addScreenTips) A.addScreenTips({security:'What theft costs you, your camera plan, who steals and why, what cuts it, and cameras within the law.'});
  window.SSSecurity = {fitFor, mine};
})();
