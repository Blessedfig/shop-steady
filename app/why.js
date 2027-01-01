// The why behind every screen (data: why-data.js). Three layers, never more than one tap deep at a time:
//   1. The "?" on every title now opens with "Why it matters" in one line, for the person on that screen.
//   2. "Go deeper": the reasoning, the research with links, how strong it is and what we couldn't confirm.
//   3. The owner's own reason ("Why we do it this way · Christian"), added from #/reasons like the training steps.
// #/why lists every theme: the reasoning library behind the whole app.
// A.whyBlock(screenId) is used by ramp.js explain(); A.whyDeep(themeId) by training courses.
(function(){
  const A = window.SSApp, D = window.SSWhy; if (!A || !D) return;
  const {h, head} = A;
  const ext = (label, url) => h('a',{href:url, target:'_blank', rel:'noopener'}, label);
  const STRENGTH = {strong:['Strong evidence','calm'], some:['Some evidence','amber'], thin:['Thin evidence','grey']};
  const fmtDay = d => { try { return new Date(d+'T12:00:00').toLocaleDateString(undefined,{month:'short', day:'numeric', year:'numeric'}); } catch(e){ return d; } };
  const isOwner = () => A.state().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');

  // Wave 9 (zv324): outside Wisconsin, "your state" (A.taxState, facts.js)
  const stw = t => !A.taxState || A.taxState().wi ? t : t.replace(/^Wisconsin has its own rules too/, 'Your state may have its own rules too').replace(/about Wisconsin law/, 'about federal and Wisconsin law; check your state\'s rule');
  function deepBody(th, inLib){
    const [st, cls] = STRENGTH[th.strength] || STRENGTH.some, SS = window.SSStories && SSStories.stories;
    return [
      ...th.deep.map(p => h('p',{class:'small'}, p)),
      h('h3',{class:'whyh'}, '🔬 The evidence ', h('span',{class:'chip '+cls}, st)),
      h('ul',{class:'whyev'}, th.ev.map(([finding, label, url]) => h('li',{class:'small'}, finding, ' ', h('span',{class:'muted'},'Source: '), ext(label, url)))),
      th.unsure && th.unsure.length ? h('div',{class:'gunsure small'}, h('b',null,'How far it carries: '), stw(th.unsure.join(' '))) : null,
      th.story && SS && SS[th.story] && A.VIEWS.story ? h('a',{class:'chip', href:'#/story/'+th.story}, '📖 Owners who lived it: '+SS[th.story].t) : null,
      h('p',{class:'small muted'}, 'Checked '+fmtDay(D.checked)+'. ', A.VIEWS.why && !inLib ? h('a',{href:'#/why'},'All the reasons behind the app') : null)];
  }
  // A folded "Go deeper" for a theme.
  A.whyDeep = (id, title) => { const th = D.themes[id]; if (!th) return null;
    return h('details',{class:'card gbox whydeep'}, h('summary',null, h('b',null, title || ('Go deeper: '+th.t.toLowerCase()))), ...deepBody(th)); };

  // The block on a screen's "?".
  // fixp18 (p41 #6): staff opening Schedule got "Steady schedules sell more" (owner talk). Their own line, no research.
  const STAFF_WHY = {schedule:'Your shifts in one place, so you can plan school and the rest of your week around them.'};
  A.whyBlock = id => {
    const x0 = D.screens[id]; if (!x0) return null;
    const staff = STAFF_WHY[id] && (A.RANK[A.tierHere ? A.tierHere() : A.state().tier] || 1) < A.RANK.manager;
    const x = staff ? [STAFF_WHY[id], null] : x0;
    const [line, theme] = x, th = theme && D.themes[theme];
    const r = A.ownerReason ? A.ownerReason('screen|'+id) : null;
    return h('div',{class:'whyblock'},
      h('p',{class:'small'}, h('b',null,'Why it matters: '), line),
      r && r.t ? h('p',{class:'small trmine'}, h('b',null,'Why we do it this way'+(r.by ? ' · '+r.by : '')+': '), r.t) : null,
      th ? h('details',{class:'whydeep'}, h('summary',{class:'small'}, h('b',null,'Go deeper: '), th.t), ...deepBody(th)) : null,
      isOwner() && A.VIEWS.reasons && !(r && (r.t || r.ok)) ? h('a',{class:'small', href:'#/reasons/'+encodeURIComponent('screen|'+id)},'✍️ Add your own reason') : null);
  };
  A.whyLine = id => D.screens[id] ? D.screens[id][0] : null;

  function libView(v){
    v.append(head('Grow', 'The reasons behind the app', 'Why the store does things the way it does, with the research behind each one. Tap any to go deeper.'));
    const uses = id => Object.entries(D.screens).filter(([k, x]) => x[1] === id && A.VIEWS[k] && A.viewOn(k)).map(([k]) => k);
    v.append(h('div',{class:'grid'}, Object.values(D.themes).map(th => { const sc = uses(th.id), [st, cls] = STRENGTH[th.strength] || STRENGTH.some;
      return h('details',{class:'card gbox whydeep', id:'why-'+th.id}, h('summary',null, h('b',null, th.ic+' '+th.t), ' ', h('span',{class:'chip '+cls}, st)),
        ...deepBody(th, true),
        sc.length ? h('div',{class:'row bas-links'}, sc.map(k => h('a',{class:'chip grey', href:'#/'+k}, A.VIEWS[k].t))) : null); })));
    v.append(h('p',{class:'small muted'},'Every finding links to where it was published, and each says how far it carries to a small store. Nothing is made up.'));
  }

  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('why')) t.modules.push('why'); });
  A.register({id:'why', name:'The reasons behind the app', what:'Why the store does each thing the way it does, with the research and sources behind it.', tiers:['staff','lead','manager','owner'],
    views:{why:{t:'The reasons behind the app', ic:'🔬', render:libView, area:'learn', group:'Why it works'}}});
})();
