// "What it takes": for someone still planning a business, or choosing what to open (Christian, Dec 9 2026: the kind of
// business is "a choice at the beginning, and a potential business they want to do"). One page per kind from
// biztypes-data.js: a normal day, what it takes to open, the money (each number with its source and how solid it is),
// where you buy, who you'd hire, what trips new owners, and what Stube turns on for it. "This is mine" sets the kind and
// opens Quick start; "Still planning" keeps it on Today as a card until the owner is ready.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, D, toast} = A;
  const S = () => A.state();
  const ST = () => (S().setup[S().site] = S().setup[S().site] || {});
  const T = () => D.BUSINESS_TYPES;
  const STRENGTH = {strong:['Official rule', 'Read on the agency\'s own page'], solid:['Solid', 'A real count or survey'],
    rough:['Rough guide', 'A company\'s guide or a range with no study behind it'], owner:['Owner\'s own', 'From a real store\'s books']};
  const expert = () => (A.helpLevel ? A.helpLevel() : 'new') === 'expert';
  const list = (items, cls) => h('ul',{class:cls || ''}, items.map(x => h('li',null,x)));
  const sect = (title, body, fold) => fold ? h('details',{class:'card'}, h('summary',null, h('b',null,title)), body) : h('div',{class:'card'}, h('h2',null,title), body);

  function chooser(v){
    v.append(A.head('What it takes', 'What kind of business?', 'Pick one to see a normal day, what it takes to open, the money and what trips new owners. Nothing gets set up until you say so.'));
    ((D.BIZ && D.BIZ.FAMILIES) || []).forEach(([f, label]) => {
      const ids = Object.keys(T()).filter(id => T()[id].fam === f); if (!ids.length) return;
      v.append(h('h3',{class:'bizfam'}, label), h('div',{class:'qstypes'}, ids.map(id => { const t = T()[id];
        return h('a',{class:'qstype',href:'#/whatittakes/' + id}, h('span',{class:'ic','aria-hidden':'true'}, t.ic || '🏪'), t.name,
          h('span',{class:'small muted'}, t.depth === 'full' ? ((t.plan || {}).line || '') : 'Starter version')); })));
    });
    // Wave 8 (zv318): one line on what "Starter version" means
    // w30 (a01, a02, a03): say what is unfinished, not "money numbers" (money works the same for every store)
    v.append(h('p',{class:'small muted'}, h('b',null,'Starter version: '), 'checklists and guides made for that kind of business are coming. Money and tax numbers work the same for every store.'));
  }

  // fixp4 (p11): a store in another state reads its own state's rules line and tax department, not Wisconsin's
  const stateNote = () => { const ts = A.taxState ? A.taxState() : {wi:true}; if (ts.wi) return 'Rules shown are Wisconsin\'s; other states are coming.';
    const x = (A.stateTaxHelp && ts.code && A.stateTaxHelp(ts.code)) || {};
    return h('span',null, 'Permits and forms differ by state. ', x.site ? h('a',{href:x.site,target:'_blank',rel:'noopener'}, (x.label || 'Your state') + '\'s tax department ↗') : 'Your state\'s tax department has yours.'); };
  // kinds (k05): the same lines for a store outside Wisconsin (or with no state picked): "your state", never Wisconsin's rule
  // as if it were theirs. Workers' comp rule: dwd.wisconsin.gov/wc/employers (read Jan 1, 2027).
  const STATE_SAY = [[/(Workers' compensation once you hire): required in Wisconsin with.*$/, '$1. Your state sets when it is required; many states need it from the first employee.'],
    [/A Wisconsin retail food establishment license from DATCP or your county's health agent/, 'A food license from your state or county health department'],
    [/ within 90 days of opening \(an approved exam, renewed every 5 years\)/, ', if your state asks for one (many do)'],
    [/ \(Wisconsin's rules follow it\)/, ''], [/A Wisconsin seller's permit/, 'A seller\'s permit from your state (if it has a sales tax)']];
  const stSay = t => (A.taxState && A.taxState().wi) || typeof t !== 'string' ? t : STATE_SAY.reduce((a, [re, to]) => a.replace(re, to), t);
  function page(v, id){
    const t = T()[id], p = t.plan || {}, fold = false; // a reading page: open for everyone
    v.append(h('p',{class:'small'}, h('a',{href:'#/whatittakes'},'‹ All kinds of business')),
      A.head('What it takes', (t.ic ? t.ic + ' ' : '') + t.name, p.line || ''));
    if (t.depth !== 'full') v.append(h('div',{class:'card soft'}, h('b',null,'Starter version. '),
      'Checklists, guides and startup numbers made for this kind of business are coming, so this page only says what we\'re sure of. Money and tax numbers in the app work the same for every store.'));
    if (p.day && p.day.length) v.append(sect('A normal day', list(p.day), fold));
    if (p.open && p.open.length || t.gov) v.append(sect('To open one', h('div',null,
      p.open && p.open.length ? list((A.resaleFix ? A.resaleFix(p.open) : p.open).map(stSay)) : null,
      p.open && p.open.length ? h('p',{class:'small muted'}, stateNote()) : null,
      t.gov ? h('p',null, h('a',{class:'btn ghost sm',href:'#/govpath'},'Every government step, in order')) : null)));
    // feature 5: someone not open yet gets the whole path, in order (openshop.js, owner only)
    // fixp5 (p11): the owner's own kind read here ticks "Read what it takes" on the opening path, however they came
    const kindMine = ((S().setup || {})[S().site] || {}).type;
    if (A.openShop && A.openShop.tick && id === (D.BUSINESS_TYPES[kindMine] ? kindMine : 'bookstore')) A.openShop.tick('what');
    if (A.viewOn('openshop') && A.openShop && A.openShop.notSelling()) v.append(h('p',{class:'card'}, 'Opening one? ', h('a',{href:'#/openshop'}, (A.VIEWS.openshop || {}).t || 'Opening a bookstore'), ': every step from the idea to your first 90 days, in order.'));
    if (p.money && p.money.length){
      const wi = A.taxState && A.taxState().wi, rows = p.money.filter(r => wi || !/^Wisconsin/.test(r[2])).map(([what, num, src, url, str]) => { const s = STRENGTH[str] || STRENGTH.rough;
        return h('tr',null, h('th',{scope:'row'}, what), h('td',null, stSay(num), h('div',{class:'small muted'}, url ? h('a',{href:url,target:'_blank',rel:'noopener'}, stSay(src)) : stSay(src), ' · ', h('span',{title:s[1]}, s[0])))); });
      v.append(sect('The money', h('div',null, h('table',{class:'biztable'}, h('tbody',null, rows)),
        h('p',{class:'small muted'},'Averages from the sources named. Your town, rent and prices will differ, so use them to check a plan, not to make one. Checked ' + (p.checked || (D.BIZ || {}).CHECKED || '') + '.'))));
    }
    if (p.vendors && p.vendors.length) v.append(sect('Where you buy', list(p.vendors.map(([who, what]) => h('span',null, h('b',null, who), ': ' + what))), fold));
    if (!(t.hide || []).includes('firststock') && A.viewOn('firststock')) v.append(h('p',{class:'card'}, 'Not sure what to stock first? ', h('a',{href:'#/firststock'},'Choosing what to sell')));
    const tiers = t.tiers || {};
    v.append(sect('Who you\'d hire', h('div',null, p.hire ? h('p',null, p.hire) : null,
      h('p',{class:'small'}, 'The app\'s levels for this kind: ' + ['staff','lead','manager','owner'].map(k => tiers[k]).filter(Boolean).join(', ') + '. You can rename them.')), fold));
    if (p.hard && p.hard.length) v.append(sect('What trips new owners', list(p.hard)));
    const on = Object.keys(D.MODULES).filter(m => (t.modules || []).includes(m) && !(t.hide || []).includes(m)).length;
    const off = (t.hide || []).map(m => m === 'shelfcount' ? 'Counting from photos of book spines' : (D.MODULES[m] || {}).name).filter(Boolean);
    v.append(sect('What Stube sets up for it', h('div',null,
      h('p',null, on + ' tools start on' + (t.checklists ? ', with today\'s checklist already written for it' : '') + '.'),
      off.length ? h('p',{class:'small muted'}, 'Off to start, because they\'re for bookstores or shop shelves: ' + off.join(', ') + '. Any of them can be turned on under Modules.') : null), expert()));
    const mine = ST().type === id && !ST().planning;
    v.append(h('div',{class:'row'},
      mine ? h('a',{class:'btn',href:'#/home'},'This is already your business') :
        h('button',{class:'btn',type:'button',onclick:() => { const st = ST();
          if (st.type !== id && S().mods[S().site]) delete S().mods[S().site];
          st.type = id; delete st.planning; const q = st.quick = st.quick || {}; q.step = 0; A.save(); A.fillSwitchers && A.fillSwitchers(); location.hash = '#/start'; }},
          'Set up my business: ' + t.name),
      ST().planning === id ? null : h('button',{class:'btn ghost',type:'button',onclick:() => { ST().planning = id; A.save(); toast('Saved. It\'s on Today when you\'re ready.'); A.go ? A.go('home') : (location.hash = '#/home'); }},'I\'m still planning')));
  }

  function view(v){ const id = A.param(); if (id && T()[id]) page(v, id); else chooser(v); }

  // Today: a planner's card until they set up or let it go.
  // Shown at the top of Today, next to the quick start card (areas.js calls A.ownerStart there).
  const planCard = v => { const id = ST().planning, t = id && T()[id]; if (!t || !A.viewOn('whatittakes')) return;
    if (ST().type === id && (ST().quick || {}).done) return; // k09: Quick start finished as this kind: nothing left to plan
    v.append(h('div',{class:'card'}, h('h2',null, (t.ic || '') + ' Planning: ' + t.name),
      h('p',null,'A normal day, what it takes to open, the money and what trips new owners, on one page.'),
      h('div',{class:'row'}, h('a',{class:'btn',href:'#/whatittakes/' + id},'See what it takes'), A.viewOn('openshop') ? h('a',{class:'btn ghost',href:'#/openshop'},'Every step to open') : null,
        h('button',{class:'linkbtn',type:'button',onclick:() => { delete ST().planning; A.save(); A.route(); }},'Not planning this anymore')))); };
  const start0 = A.ownerStart;
  A.ownerStart = v => { planCard(v); return start0 ? start0(v) : false; };

  A.register({id:'plantype', name:'What it takes', what:'For someone planning a business: what each kind takes to open and run.', tiers:['owner','manager'],
    views:{whatittakes:{t:'What it takes to run one', ic:'🧭', render:view, area:'settings', group:'This store'}}});
  Object.values(D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('plantype')) t.modules.push('plantype'); });
})();
