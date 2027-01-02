// Start or register a business (owner only, Settings › This store). Content: govpath-data.js.
//   #/govpath   pick the kind of business, answer a few chip questions, and get the federal, state, county and city
//               paperwork in the order you do it ("In order"), or sorted by who you deal with ("By government").
//   Each step: why it helps you, cost and time, "Just the clicks" or "Walk me through it", your own answers from
//   Business details with Copy buttons, the official page, an example, what we couldn't confirm, sources
//   and the day it was checked. Done / I already have this / Doesn't apply, with renewal dates and a calendar file.
//   New: the next step opens with everything. Expert: a short checklist per step, "Explain this" folded.
// Nothing is ever filed for you: the owner opens the official page and presses Submit.
// Answers and ticks live in state.govpath (this device and the owner's synced state); numbers stay in Business details.
// A.govpathNext() -> {t, href} for the next unfinished step, or null.
(function(){
  const A = window.SSApp, D = window.SSGovData; if (!A || !D) return;
  const {h, head, toast} = A;
  const S = () => A.state();
  const isOwner = () => S().tier === 'owner' && (A.demo || A.myRole === 'owner');
  const expert = () => !!(A.helpLevel && A.helpLevel() === 'expert');
  const today = () => A.isoDay(new Date());
  const G = () => { const s = S(); const g = s.govpath = s.govpath && typeof s.govpath === 'object' ? s.govpath : {};
    g.a = g.a || {}; g.done = g.done || {}; g.view = g.view || 'order'; g.tab = g.tab || {};
    if (!g.a.type){ const st = A.site && A.site().type, gv = A.btype && A.btype().gov, t = (gv && D.TYPES.find(x => x.id === gv)) || D.TYPES.find(x => x.site && x.site === st); if (t) g.a.type = t.id; }
    return g; };
  const answers = () => { const g = G(), a = Object.assign({}, g.a);
    D.QUESTIONS.forEach(q => { if (!(q[0] in a) || !q[3](a)) a[q[0]] = q[3](a) ? q[4] : undefined; });
    (D.EXTRAS || []).forEach(x => { a[x[0]] = a[x[0]] === true && x[2](a); }); return a; };
  // w35 (a03, a01): the state and city steps are Wisconsin's. Any other state (or none picked yet) gets only the
  // federal steps written without Wisconsin forms, plus links to its own offices (stateBox).
  const ts = () => (A.taxState ? A.taxState() : {wi:true, picked:true, code:'WI', label:'Wisconsin'});
  const US_ONLY = ['ein','boi','tmus','music'];
  const steps = () => { const a = answers(), wi = ts().wi; return a.type ? D.STEPS.filter(s => s.show(a) && (wi || US_ONLY.includes(s.id))) : []; };
  const status = s => (G().done[s.id] || {}).st || '';
  const finished = s => ['done','have','na'].includes(status(s));
  const LV = Object.fromEntries(D.LEVELS.map(l => [l[0], l]));
  const STG = Object.fromEntries(D.STAGES.map(st => [st[0], st]));

  // ---------- your answers, from Business details ----------
  const FIELDS = {legal_name:'Legal business name', dba:'Store name', ein:'EIN', seller_permit:'Seller\'s permit number', street:'Street', city:'City', zip:'ZIP',
    contact_name:'Your name', contact_title:'Your title', phone:'Phone', email:'Email'};
  const SECRET = ['ein','seller_permit'];
  const DEMO = {legal_name:'Sample Books LLC', dba:'Sample Books', ein:'12-3456789', seller_permit:'456-1234567890-02', street:'100 Main St', city:'Anytown', zip:'54999',
    contact_name:'Sam Sample', contact_title:'Owner', phone:'(715) 555-0100', email:'owner@example.com'};
  let prof = null, profLoading = null;
  function loadProfile(){
    if (prof) return Promise.resolve(prof);
    if (A.demo || !A.sb){ prof = Object.assign({}, DEMO); return Promise.resolve(prof); }
    if (profLoading) return profLoading;
    profLoading = A.sb.rpc('business_profile_get', {p_site:'app', p_purpose:'view'}).then(r => { prof = r.error ? {} : (r.data || {}); profLoading = null; return prof; }, () => { prof = {}; profLoading = null; return prof; });
    return profLoading;
  }
  const FX = () => A.facts && A.facts.ready && A.facts.ready() ? A.facts : null;
  function fieldVal(k){
    const fx = FX(); if (fx && ['street','city','zip'].includes(k)){ const v = fx.get('business.' + k); if (v) return String(v); }
    return prof && prof[k] != null ? String(prof[k]) : '';
  }
  const city = () => { const fx = FX(), c = (fx && fx.get('business.city')) || (prof && prof.city) || '', st = (fx && fx.get('business.state')) || (prof && prof.state) || 'WI';
    return {c:String(c).trim(), st:String(st).trim()}; };
  const local = () => { const x = city(); return x.c ? D.LOCAL[(x.c + ',' + x.st).toLowerCase()] : null; };
  const mask = v => v.replace(/[0-9](?=[0-9-]{4})/g, '•');
  function copyPanel(s){
    if (!s.copy || !s.copy.length) return null;
    const rows = s.copy.map(k => { const v = fieldVal(k);
      return h('div',{class:'gp-copy'}, h('span',{class:'small muted'}, FIELDS[k]),
        v ? h('span',{class:'gp-val'}, SECRET.includes(k) ? mask(v) : v) : h('a',{class:'small', href:'#/bizinfo'}, 'Add it in Business details'),
        v ? h('button',{type:'button', class:'btn quiet sm', 'aria-label':'Copy ' + FIELDS[k], onclick:e => A.copy(v, e.currentTarget)}, 'Copy') : h('span')); });
    return h('div',{class:'card soft'}, h('b',{class:'small'}, '📋 What the form asks for, from your Business details'), ...rows,
      h('p',{class:'small muted'}, 'Copy each one into the official form yourself. Nothing is sent from here.'));
  }

  // ---------- one step ----------
  const says = ([who, line]) => { const C = (window.SSHireData && window.SSHireData.CAST) || {}, m = C[who] || {name:who, role:'', ic:'💬'};
    return h('div',{class:'bas-say'}, h('span',{class:'bas-face','aria-hidden':'true'}, m.ic), h('div',null, h('b',{class:'small'}, m.name + (m.role ? ' · ' + m.role + (m.ic === '⚖️' && A.mentorNote ? A.mentorNote('roscoe') : '') : '')), h('p',null, '“' + line + '”'))); };
  // one town's own checklist is shown in that town only
  const townOk = k => k !== 'antigo' || !!(local() && local().src === k);
  const sources = s => h('p',{class:'small muted'}, 'Checked ' + A.fmtDate(D.CHECKED) + ' on the official pages: ',
    (s.src || []).filter(townOk).map((k, i) => [i ? ' · ' : '', h('a',{href:D.SRC[k].u, target:'_blank', rel:'noopener'}, D.SRC[k].t)]));
  const lvChip = s => { const l = LV[s.lv]; return h('span',{class:'chip gp-' + s.lv, title:l[3]}, l[1] + ' ' + l[2]); };
  const OPEN = new Map();

  function stepBody(s){
    const g = G(), tab = g.tab[s.id] || (expert() ? 'simple' : 'guided');
    const loc = local(), localLine = loc && (s.lv === 'city' ? (/zoning|building|sign/.test(s.id) ? loc.zoning : loc.clerk) : (s.lv === 'county' ? loc.health : null));
    const seg = h('div',{class:'seg', role:'group', 'aria-label':'How much detail'}, [['simple','Just the clicks'],['guided','Walk me through it']].map(([k, l]) =>
      h('button',{type:'button', 'aria-pressed':String(tab === k), onclick:() => { g.tab[s.id] = k; A.save(); A.route(); }}, l)));
    const list = tab === 'simple' ? h('ol',{class:'gp-list'}, s.simple.map(t => h('li',null, t)))
      : h('ol',{class:'gp-list'}, s.guided.map(([t, why]) => h('li',null, t, h('div',{class:'small muted'}, 'Why: ' + why))));
    return [
      h('div',{class:'row gp-facts'}, s.cost ? h('span',{class:'chip grey'}, '💲 ' + s.cost) : null, s.time ? h('span',{class:'chip grey'}, '⏱️ ' + s.time) : null, s.renew ? h('span',{class:'chip grey'}, '🔁 ' + s.renew) : null),
      localLine ? h('p',{class:'small'}, h('b',null, '📍 Here: '), localLine) : null,
      s.kind === 'clear' ? null : seg, list,
      s.url && (s.url !== D.SRC.antigo.u || townOk('antigo')) ? h('p',null, h('a',{class:'btn sm', href:s.url, target:'_blank', rel:'noopener'}, 'Open the official page ↗'), h('span',{class:'small muted'}, ' ' + s.urlT)) : null,
      copyPanel(s),
      s.guide || s.paper ? h('p',{class:'small'}, s.guide ? h('a',{href:'#/guide/' + s.guide}, 'Full how-to guide') : null, s.guide && s.paper ? ' · ' : null,
        s.paper ? h('a',{href:'#/papers/' + s.paper}, 'Keep the paper in your papers kit') : null) : null,
      s.example && ts().wi ? h('p',{class:'small'}, h('b',null, '🏪 For example: '), s.example) : null,
      s.unsure && s.unsure.length ? h('div',{class:'small gp-unsure'}, h('b',null, 'We couldn\'t confirm: '), s.unsure.join(' ')) : null,
      sources(s)];
  }

  function actions(s){
    const g = G(), d = g.done[s.id] || {}, st = d.st || '';
    const set = (val) => { if (!val){ delete g.done[s.id]; } else { g.done[s.id] = Object.assign({}, d, {st:val, on:d.on || today()}); } A.save(); A.route();
      if (val && val !== 'na') toast(s.kind === 'clear' ? 'Got it' : '✓ ' + s.t); };
    if (s.kind === 'clear') return h('div',{class:'row'}, st ? h('button',{type:'button', class:'btn quiet sm', onclick:() => set('')}, 'Undo') :
      h('button',{type:'button', class:'btn sm', onclick:() => set('done')}, 'Got it, nothing to do'));
    if (st) {
      const out = h('div',{class:'grid'}, h('div',{class:'row'}, h('span',{class:'chip calm'}, st === 'na' ? '– Doesn\'t apply' : st === 'have' ? '✓ Already had it' : '✓ Done'),
        h('button',{type:'button', class:'btn quiet sm', onclick:() => set('')}, 'Undo')));
      if (st !== 'na') out.append(h('div',{class:'grid g2'},
        h('label',{class:'f'}, 'Done on', h('input',{type:'date', value:d.on || '', onchange:e => { d.on = e.target.value; g.done[s.id] = d; A.save(); }})),
        s.renew ? h('label',{class:'f'}, 'Next due or expires', h('input',{type:'date', value:d.exp || '', onchange:e => { d.exp = e.target.value; g.done[s.id] = d; A.save(); A.route(); }}),
          h('span',{class:'small muted'}, s.renew)) : null));
      return out;
    }
    return h('div',{class:'row'}, h('button',{type:'button', class:'btn sm', onclick:() => set('done')}, '✓ Done'),
      h('button',{type:'button', class:'btn quiet sm', onclick:() => set('have')}, 'I already have this'),
      h('button',{type:'button', class:'btn quiet sm', onclick:() => set('na')}, 'Doesn\'t apply'));
  }

  function stepCard(s, isNext){
    const st = status(s), ex = expert(), d = G().done[s.id] || {}, due = dueChip(d);
    const open = OPEN.has(s.id) ? OPEN.get(s.id) : (isNext && !ex);
    const explain = [h('p',null, h('b',null, 'Why it helps you: '), s.why), s.say ? says(s.say) : null];
    return h('details',{class:'card gp-step' + (finished(s) ? ' done' : ''), id:'gp-' + s.id, open:open || null, ontoggle:e => OPEN.set(s.id, e.target.open)},
      h('summary',null, h('span',{'aria-hidden':'true'}, s.ic), h('b',null, s.t), lvChip(s),
        st ? h('span',{class:'chip calm'}, st === 'na' ? '–' : '✓') : isNext ? h('span',{class:'chip amber'}, 'Next') : null, due),
      h('p',{class:'small muted'}, s.who),
      ...(ex ? [h('details',null, h('summary',{class:'small'}, 'Explain this'), ...explain)] : explain),
      ...stepBody(s), actions(s));
  }
  function dueChip(d){
    if (!d || !d.exp) return null;
    const t = today(); if (d.exp < t) return h('span',{class:'chip red'}, 'Overdue ' + A.fmtDate(d.exp));
    if (d.exp <= A.addDays(t, 45)) return h('span',{class:'chip amber'}, 'Due ' + A.fmtDate(d.exp));
    return null;
  }

  // ---------- the screen ----------
  function main(v){
    v.append(head('Settings · owner only', 'Start or register a business', 'The federal, state, county and city paperwork for your kind of business, in the order you do it. Each step shows the official form and what to type. You press Submit yourself; nothing is filed from here.'));
    if (!isOwner()){ v.append(A.needLevel('owner', 'Business registration')); return; }
    const g = G();
    if (!prof){ loadProfile().then(() => { if (location.hash.startsWith('#/govpath')) A.route(); }); }

    // 1. what kind of business
    v.append(h('div',{class:'card'}, h('h2',null, 'What kind of business?'),
      h('p',{class:'small muted'}, (ts().wi ? 'Wisconsin rules. ' : '') + 'Pick the closest; you can change it any time.'),
      h('div',{class:'seg gp-types', role:'group', 'aria-label':'Kind of business'}, D.TYPES.map(t =>
        h('button',{type:'button', 'aria-pressed':String(g.a.type === t.id), onclick:() => { g.a.type = t.id; A.save(); A.route(); }}, t.ic + ' ' + t.t)))));
    if (!g.a.type){ v.append(h('p',{class:'muted'}, 'Pick one above and your list appears.')); return; }

    // 2. a few questions
    const a = answers();
    const qs = D.QUESTIONS.filter(q => q[3](a)), extras = (D.EXTRAS || []).filter(x => x[2](a));
    // open until the first step is ticked; after that it folds to one line so the list comes first
    const started = Object.keys(g.done).length > 0;
    const summary = qs.map(([id, , opts]) => (opts.find(o => o[0] === a[id]) || [null, ''])[1]).concat(extras.filter(x => a[x[0]] === true).map(x => x[1])).filter(Boolean).join(' · ');
    v.append(h('details',{class:'card gp-qs', open:(!started || OPEN.get('_qs')) || null, ontoggle:e => OPEN.set('_qs', e.target.open)},
      h('summary',null, h('h2',{style:'display:inline'}, 'A few quick questions'), started ? h('div',{class:'small muted'}, summary) : null),
      h('p',{class:'small muted'}, 'Each answer adds or removes steps. Not sure? Leave the first choice; you can change it later.'),
      ...qs.map(([id, q, opts]) => h('div',{class:'gp-q'}, h('b',{class:'small'}, q),
        h('div',{class:'seg', role:'group', 'aria-label':q}, opts.map(([k, l]) =>
          h('button',{type:'button', 'aria-pressed':String(a[id] === k), onclick:() => { g.a[id] = k; A.save(); A.route(); }}, l))))),
      extras.length ? h('div',{class:'gp-q'}, h('b',{class:'small'}, 'Anything else you do or sell? Tap all that fit.'),
        h('div',{class:'seg', role:'group', 'aria-label':'Anything else you do or sell'}, extras.map(([k, l]) =>
          h('button',{type:'button', 'aria-pressed':String(a[k] === true), onclick:() => { g.a[k] = !(a[k] === true); A.save(); A.route(); }}, l)))) : null));

    if (!ts().wi) v.append(stateBox());
    const list = steps(), left = list.filter(s => !finished(s)), next = left[0];
    const pct = list.length ? Math.round((list.length - left.length) / list.length * 100) : 0;
    const stageNow = next ? D.STAGES.findIndex(st => st[0] === next.stage) + 1 : D.STAGES.length;
    v.append(h('div',{class:'card gp-progress'},
      h('div',{class:'row'}, h('b',null, (list.length - left.length) + ' of ' + list.length + ' done'),
        h('span',{class:'chip ' + (next ? 'amber' : 'calm')}, next ? 'Stage ' + stageNow + ' of ' + D.STAGES.length + ': ' + STG[next.stage][2] : '🎉 All done')),
      h('div',{class:'gp-bar', role:'progressbar', 'aria-valuemin':'0', 'aria-valuemax':'100', 'aria-valuenow':String(pct), 'aria-label':'Paperwork done'}, h('span',{style:'width:' + pct + '%'})),
      next ? h('p',{class:'small'}, 'Next: ', h('a',{href:'#/govpath', onclick:e => { e.preventDefault(); OPEN.set(next.id, true); A.route(); setTimeout(() => { const el = document.getElementById('gp-' + next.id); if (el) el.scrollIntoView({behavior:'smooth'}); }, 50); }}, next.t)) :
        h('p',{class:'small'}, 'Everything on your list is done. Renewals stay below so nothing lapses.')));

    const loc = local(), wiNow = ts().wi; // other states: stateBox above says where to ask
    if (wiNow && loc) v.append(h('div',{class:'card soft'}, h('h2',null, '📍 Your local offices'), h('ul',{class:'small'}, [loc.zoning, loc.clerk, loc.health, loc.help].map(t => h('li',null, t))),
      h('p',{class:'small muted'}, 'From the city\'s new-business checklist. ', h('a',{href:D.SRC[loc.src].u, target:'_blank', rel:'noopener'}, D.SRC[loc.src].t))));
    else if (wiNow) v.append(h('p',{class:'small muted'}, city().c ? 'We haven\'t checked ' + city().c + '\'s offices yet: city and county steps say who to ask, and your city hall can tell you the rest.' : 'Add your city in Business details or Store facts to see your local offices where we have them.'));

    v.append(h('div',{class:'seg', role:'group', 'aria-label':'Sort the list'}, [['order','In order'],['gov','By government']].map(([k, l]) =>
      h('button',{type:'button', 'aria-pressed':String(g.view === k), onclick:() => { g.view = k; A.save(); A.route(); }}, l))));
    const groups = g.view === 'gov'
      ? D.LEVELS.map(l => [l[1] + ' ' + l[2], l[3], list.filter(s => s.lv === l[0])])
      : D.STAGES.map(st => [st[1] + '. ' + st[2], st[3], list.filter(s => s.stage === st[0])]);
    groups.filter(x => x[2].length).forEach(([t, sub, items]) => {
      const n = items.filter(finished).length;
      v.append(h('h2',{class:'gp-stage'}, t, h('span',{class:'small muted'}, ' · ' + n + ' of ' + items.length)), h('p',{class:'small muted'}, sub));
      items.forEach(s => v.append(stepCard(s, s === next)));
    });

    v.append(renewals(list), h('div',{class:'row'},
      h('button',{type:'button', class:'btn quiet sm', onclick:() => printList(list)}, '🖨️ Print my list'),
      h('a',{class:'btn quiet sm', href:'#/papers'}, '🗂️ Business papers'), h('a',{class:'btn quiet sm', href:'#/bizinfo'}, '🏷️ Business details')),
      h('p',{class:'small muted'}, 'Rules change. Every step says the day we last checked it against the official page. This is a guide, not legal advice: when a step says "ask", ask that office.'));
  }

  // w35: a state we have not written yet: say so, and link its own offices (official pages, checked Dec 28, 2026)
  const SOS = {MN:'https://www.sos.mn.gov/business-liens', OH:'https://www.ohiosos.gov/businesses/', TX:'https://www.sos.texas.gov/corp/index.shtml'};
  const SBA = 'https://www.sba.gov/business-guide/launch-your-business/register-your-business';
  function stateBox(){
    const x = ts(), dor = A.stateTaxHelp ? A.stateTaxHelp(x.code).site : null, ext = {target:'_blank', rel:'noopener'};
    if (!x.picked) return h('div',{class:'card soft'}, h('h2',null, 'Which state is your store in?'),
      h('p',{class:'small'}, 'The state and city steps depend on it. Below are only the federal steps.'),
      h('a',{class:'btn sm', href:'#/bizinfo'}, 'Add your state in Business details'));
    return h('div',{class:'card soft'}, h('h2',null, 'We don\'t have ' + x.label + ' steps yet'),
      h('p',{class:'small'}, 'Below are only the federal steps. For the state steps (forming an LLC, a sales tax permit, hiring), use ' + x.label + '\'s own offices:'),
      h('ul',{class:'small'},
        dor ? h('li',null, h('a',Object.assign({href:dor}, ext), x.label + ' tax department ↗'), ': sales tax permit and filing.') : null,
        // fixp5 (p11): the resale certificate each vendor asks for, for any state
        h('li',null, 'Resale certificate: your state\'s form, one for each vendor. ', h('a',{href:'#/papers/s211'}, 'Business papers ›')),
        h('li',null, h('a',Object.assign({href:SOS[x.code] || SBA}, ext), SOS[x.code] ? x.label + ' Secretary of State ↗' : 'Find your state\'s business office (SBA) ↗'), ': form an LLC and check a name.')),
      h('p',{class:'small muted'}, 'Never pay a website to file for you. The official pages end in .gov or are linked from one.'));
  }

  function renewals(list){
    const g = G(), due = list.filter(s => s.renew && (g.done[s.id] || {}).exp).map(s => ({s, exp:g.done[s.id].exp})).sort((x, y) => x.exp < y.exp ? -1 : 1);
    const box = h('div',{class:'card'}, h('h2',null, '🔁 Renewals and reports'));
    if (!due.length){ box.append(h('p',{class:'small muted'}, 'Mark a step done and add its next due date: it shows here, and you can put them all on your calendar.')); return box; }
    box.append(h('ul',null, due.map(x => h('li',null, h('b',null, A.fmtDate(x.exp)), ' · ' + x.s.t + ' ', dueChip({exp:x.exp})))));
    if (A.toIcs && A.download) box.append(h('button',{type:'button', class:'btn quiet sm', onclick:() => A.download('business-renewals.ics', 'text/calendar',
      A.toIcs(due.map(x => ({id:'gov-' + x.s.id, date:x.exp, title:x.s.t, note:x.s.who + (x.s.url ? ' · ' + x.s.url : '')}))))}, '📅 Add them to my calendar'));
    return box;
  }

  function printList(list){
    const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print');
    const g = G(), type = D.TYPES.find(t => t.id === g.a.type);
    w.document.write('<!doctype html><meta charset="utf-8"><title>Business paperwork</title><style>body{font:13px/1.5 system-ui;max-width:720px;margin:1.5rem auto;padding:0 1rem}h1{font-size:19px}h2{font-size:15px;margin:1.2rem 0 .3rem}li{margin:.4rem 0}small{color:#555}</style>' +
      '<h1>Paperwork for: ' + esc(type ? type.t : '') + '</h1><p><small>' + esc(ts().wi ? 'Wisconsin' : 'Federal steps only') + '. Checked ' + esc(A.fmtDate(D.CHECKED)) + '. Official pages only; nothing filed for you.</small></p>' +
      D.STAGES.map(st => { const items = list.filter(s => s.stage === st[0]); return items.length ? '<h2>' + st[1] + '. ' + esc(st[2]) + '</h2><ol>' + items.map(s =>
        '<li>' + (finished(s) ? '☑ ' : '☐ ') + '<b>' + esc(s.t) + '</b> · ' + esc(LV[s.lv][2]) + ', ' + esc(s.who) + '<br><small>' + esc(s.cost || '') + (s.url ? ' · ' + esc(s.url) : '') + '</small></li>').join('') + '</ol>' : ''; }).join(''));
    w.document.close(); w.focus(); w.print();
  }

  A.govpathNext = () => { try { if (!isOwner() || !G().a.type) return null; const s = steps().find(x => !finished(x)); return s ? {t:s.t, href:'#/govpath'} : null; } catch(e){ return null; } };
  A.register({id:'govpath', name:'Start or register a business', what:'The federal, state, county and city paperwork for your kind of business (bookstore, café, cleaning, used cars, short-term rentals), in order, with the official forms, your details ready to copy, and renewal dates. Nothing is filed for you.', tiers:['owner'],
    views:{govpath:{t:'Start or register a business', ic:'🏛️', render:main, min:'owner', area:'settings', group:'This store'}}});
})();
