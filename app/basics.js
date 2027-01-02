// How business works: plain-language lessons for people new to running a business, and the "What am I missing?" checkup.
// Paced like a good game tutorial: nothing up front, one idea at a time, taught on the screen where you need it,
// learn by doing (your own numbers in the sliders, ticks that link to the real screen), and depth only if you ask.
//   #/basics          every lesson by chapter, with the checkup at the top. Never required reading.
//   #/lesson/<id>     one lesson: why now, the 30-second version, 3-5 "do this" steps to tick, your numbers,
//                     proof to keep, when to get a professional, then optional "go deeper" parts and sources.
//   #/checkup         "What am I missing?": one tap-to-answer question at a time, then what to look at first.
//   Tips: the first time someone opens a screen in SSBasicsData.tipAt (Loans, Expenses, Till...), one line from the
//   matching lesson shows at the top, once, with "Show me (N min)" and "Got it". When ramp.js's coach is in the build
//   (A.addScreenTips), the coach shows them instead, so a screen never gets two tips. Tips can be turned off on #/basics.
// For other screens and the new-owner plans (ramp.js):
//   A.basicsLesson(id)   -> {id, t, ic, now, min} or null
//   A.basicsProgress(id) -> {done, total} (core steps only; "go deeper" never counts)
//   A.checkupGaps()      -> [{id, t, why, href, level}] most urgent first; level 'urgent' | 'soon' | 'later'
//   A.basicsTip(id)      -> the tip card for a lesson, to drop into any screen by hand
// Content: basics-data.js. Lesson ticks, tips seen and checkup answers stay on this device (like guide progress).
(function(){
  const A = window.SSApp, D = window.SSBasicsData; if (!A || !D) return;
  const {h, head} = A;
  const S = () => A.state();
  const L = D.lessons;
  // State layer (wave 12, a03/a04): a lesson's Wisconsin-only lines sit in l.wi and show only for a Wisconsin store;
  // any other store keeps the plain lines. Redone when the store's state changes (facts.js fires ss-facts).
  const plainOf = {}, inWI = () => !!(A.taxState && A.taxState().wi);
  const stateLayer = () => { const wi = inWI();
    for (const k in L){ const l = L[k]; if (!l || !l.wi) continue;
      if (!plainOf[k]) plainOf[k] = Object.fromEntries(Object.keys(l.wi).map(f => [f, l[f]]));
      Object.assign(l, wi ? l.wi : plainOf[k]);
      // w18 (a03): l.st(ts, help) fills the plain lines with the store's own state (name, rate, due day) where the app knows them
      if (!wi && l.st && A.taxState) { const ts = A.taxState(); Object.assign(l, l.st(ts, A.stateTaxHelp ? A.stateTaxHelp(ts.code) : {})); } } };
  stateLayer(); document.addEventListener('ss-facts', stateLayer);
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const myRank = () => RANK[S().tier] || 1;
  const usd = n => (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toLocaleString();
  const ext = (url, t) => h('a',{href:url, target:'_blank', rel:'noopener'}, t || url.replace(/^https?:\/\/(www\.)?/,'').replace(/\/$/,''));
  const fmtDay = d => { try { return new Date(d+'T12:00:00').toLocaleDateString(undefined,{month:'short', day:'numeric', year:'numeric'}); } catch(_){ return d; } };
  const SHOPNOTE = 'General education, not legal, tax or insurance advice. Your own policy, lease, lender and accountant have the last word.',
    AWAYNOTE = 'General education, not legal, tax or insurance advice. Your own policy, agent and accountant have the last word.',
    NOTE = () => A.noCounter && A.noCounter() ? AWAYNOTE : SHOPNOTE;

  // ---------- who sees what ----------
  // Jan 1 2027 (k04, k08, k12: a coffee shop, a cleaning company and a game shop got "Is this book rare?" and the basement):
  // which lessons are for which kind of business (A.suits, shell.js). Not listed = every kind. A lesson that doesn't fit is
  // left out of the list, the counts, tips and "Learn this"; its ticks stay saved, and a link to it still opens it.
  const BOOK = {only:['bookstore']}, SHOPS = {only:['bookstore','retail']}, COUNTER = {not:['nocounter']};
  const FIT = {};
  ['listorder','wantbook','orderonce','bookmix','trends','shelfphoto','buyused','rarebooks','books','adult18','downstairs'].forEach(k => { FIT[k] = BOOK; });
  ['keepmin','space','damage','kidsback','caught','aftertheft','kidswipe','watch'].forEach(k => { FIT[k] = SHOPS; });
  ['takeorder','findout','pickup','drawer','greet','approach','talkers','checkin','outlist','allin','scanner','shopifyconnect','shopcapital','rewards','events','shrink','shrinkcost','theft','cameras',
    'footage','alone','shooter','emergplan','mats','winter','sickclean','restroom','vacuum','regulars','buybudget','vendormeet','sellsocial'].forEach(k => { FIT[k] = COUNTER; });
  ['restroom','vacuum'].forEach(k => { delete FIT[k]; }); // how to clean suits a cleaning company too
  A.lessonFits = id => A.suits(FIT[id]);
  // A lesson in this kind's words: "a book" -> "a game". Sources, numbers from studies and links stay as written.
  const SMALL = s => s.replace(/\b(a|an|small|independent) bookstore\b/gi, 'a small store').replace(/\b(independent |small )?bookstores\b/gi, 'small stores').replace(/\bbookstore\b/gi, 'store');
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  A.plainLine = s => { if (typeof s !== 'string') return s; const w = A.words(); if (w.isBook) return s;
    return A.ownWords(SMALL(s.replace(/Customer wants a book/g, (A.VIEWS.jot || {}).t || 'Customer wants…'))).replace(/\bBooks\b/g, cap(w.things)).replace(/\bBook\b/g, cap(w.thing)); };
  const inWords = l => { if (!l || A.words().isBook) return l;
    const P1 = A.plainLine, list = x => Array.isArray(x) ? x.map(y => typeof y === 'string' ? P1(y) : y && typeof y === 'object' && !Array.isArray(y) && typeof y.t === 'string' ? Object.assign({}, y, {t:P1(y.t)}) : y) : x;
    const pairs = x => Array.isArray(x) ? x.map(y => Array.isArray(y) ? y.map(P1) : y) : x;
    return Object.assign({}, l, {t:P1(l.t), now:P1(l.now), tip:P1(l.tip), gem:P1(l.gem), short:list(l.short), steps:list(l.steps), proof:list(l.proof), unsure:list(l.unsure), body:list(l.body), get:pairs(l.get), numbers:pairs(l.numbers),
      deep:Array.isArray(l.deep) ? l.deep.map(d => Object.assign({}, d, {t:P1(d.t), p:list(d.p), list:list(d.list)})) : l.deep,
      roles:l.roles ? Object.fromEntries(Object.entries(l.roles).map(([k, x]) => [k, P1(x)])) : l.roles}); };
  // Jan 1 2027 (k05, k06, k11): lines that are wrong for a kind, not only in the wrong words (basics-data.js KINDS). Same
  // number of steps as the lesson itself, so a tick stays on its step.
  const byKind = l => { const o = l && (D.KINDS || []).find(k => k.id === l.id && A.suits(k.fits)); return o ? Object.assign({}, l, o.set, {forKind:true, deep:(l.deep || []).filter(d => !(o.drop || []).includes(d.t)).map(d => (o.deep || {})[d.t] || d).concat(o.add || [])}) : l; };
  // The state this store picked comes first; Wisconsin's own numbers only show for a Wisconsin store (or with no state picked yet).
  const byState = l => { const ts = A.taxState && A.taxState(); if (!l || !['insurance', 'hiring'].includes(l.id) || !ts || ts.wi || !ts.picked) return l;
    const nm = ts.label, WC = 'Every state sets its own rule, and some start at the first employee. Search "' + nm + ' workers\' compensation requirements" and use the state\'s own .gov page, or ask your agent';
    const SAY = [[/Wisconsin requires it once you have 3 employees.*$/, WC], [/^OCI complaints: 1-800-236-8517$/, 'Your state\'s insurance department takes complaints at no cost'], [/^Wisconsin insurance help line$/, nm + ' insurance help'],
      [/the Wisconsin Office of the Commissioner of Insurance \(OCI\)/g, nm + '\'s insurance department'], [/Snow and ice: Wisconsin owners are expected to keep walks safe\./, 'Snow and ice: many places expect owners to keep walks safe.'],
      [/^Workers' comp required \(Wisconsin\)$/, 'Workers\' comp in ' + nm], [/^3\+ employees, or \$500 in wages in any quarter\..*$/, WC],
      [/: DWD has a separate page for sole proprietors and LLC members we did not open\./, ': each state has its own rule for owners.']];
    const fix = x => typeof x === 'string' ? SAY.reduce((t, [a, r]) => t.replace(a, r), x) : Array.isArray(x) ? x.map(fix) : x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, fix(v)])) : x;
    return Object.assign({}, fix(l), {sources:(l.sources || []).filter(u => !/\/\/(oci\.wi|(www\.)?dwd\.wisconsin)\.gov/.test(u))}); };
  const forMe = l => A.lessonFits(l.id) && (myRank() >= (RANK[l.who] || 3) || !!(l.roles && l.roles[S().tier]));
  A.lessonForMe = id => !!L[id] && forMe(L[id]);
  // fixp15 (p32 #2): the theft note lives on Need a decision? (hint + gentle check); Incidents if that screen is off
  const goTo = href => /^#\/away\//.test(href) && !(A.VIEWS.away && A.viewOn && A.viewOn('away')) ? '#/incidents' : href;
  const artImg = (id, alt) => { const src = id && D.art(id); return src ? h('img',{class:'gart', src, alt:alt || '', loading:'lazy', onerror:e => e.target.remove()}) : null; };

  // ---------- progress (ticks), kept on this device ----------
  const P = () => { const s = S(); return s.basicsDone = s.basicsDone || {}; };
  const doneOf = id => P()[id] || (P()[id] = {});
  const total = l => (l.steps || []).length;
  const doneN = l => Math.min(Object.values(P()[l.id] || {}).filter(Boolean).length, total(l));
  const finished = l => total(l) > 0 && doneN(l) >= total(l);
  function progressBar(l){
    const n = total(l), d = doneN(l), all = d === n;
    return h('div',{class:'gprog'+(all ? ' all' : ''), role:'status'},
      h('div',{class:'gprog-bar'}, h('span',{style:'width:'+Math.round(d / Math.max(1, n) * 100)+'%'})),
      h('span',{class:'small'}, all ? '🎉 Done. You now know more about this than most new owners.' : d ? d+' of '+n+' done. Come back any time; your ticks are saved.' : n+' small steps, about '+l.min+' minutes. Tick each one as you go.'));
  }
  // Example pictures under a step (Christian, Dec 29: "Just having the checkboxes isn't good enough. We need to have
  // representations of things."). They come from step-pics-data.js (or the step's own pics:[{src, alt, cap, key}]); key
  // explains the numbered dots in the picture, as real text people can read at any size.
  const picsOf = (l, o) => l.forKind ? [] : window.SSStepPics ? window.SSStepPics.of(l.id, o) : [];
  const stepPics = (l, o) => picsOf(l, o).map(p => h('figure',{class:'step-pic'},
    h('figcaption',{class:'small'}, p.cap),
    h('img',{src:window.SSStepPics.file(p), alt:p.alt, ...window.SSStepPics.box(p), loading:'lazy', onerror:e => e.target.remove()}),
    h('ol',{class:'small step-key'}, p.key.map(k => h('li',null, A.ownWords ? A.ownWords(k) : k)))));
  function stepList(l){
    const done = doneOf(l.id);
    // fixp15 (p33 #2): a step added later carries its own key (k), so ticks saved as s0, s1... stay on their steps
    let n = 0;
    return h('ol',{class:'gsteps'}, l.steps.map((st, i) => {
      const o = typeof st === 'string' ? {t:st} : st, k = o.k || 's'+(n++);
      const li = h('li',{class:done[k] ? 'done' : ''});
      const cb = h('input',{type:'checkbox', class:'gtick', checked:!!done[k], 'aria-label':'Done: '+o.t});
      cb.addEventListener('change', () => { done[k] = cb.checked; li.classList.toggle('done', cb.checked); A.save(true);
        const bar = li.closest('.bas-lesson') && li.closest('.bas-lesson').querySelector('.gprog'); if (bar) bar.replaceWith(progressBar(l));
        if (cb.checked && finished(l)) A.toast('🎉 '+l.t+': done!'); });
      li.append(h('label',{class:'gstep'}, cb, h('span',null, o.t)), ...stepPics(l, o));
      if (o.href) li.append(h('a',{class:'small bas-go', href:goTo(o.href)}, 'Open it in the app →'));
      // optional extras (learnkit.js): fill it in here, show me, and a playtest note
      const tick = () => { if (!cb.checked){ cb.checked = true; cb.dispatchEvent(new Event('change')); } };
      const act = A.stepActions && A.stepActions('lesson:'+l.id, k, tick); if (act) li.append(act);
      const nb = A.learnNoteBtn && A.learnNoteBtn('lesson:'+l.id, l.t, String(i+1), o.t); if (nb) li.append(nb);
      return li; }));
  }

  // ---------- "try it with your numbers" ----------
  // Small sandboxes: move a slider, nothing real changes. The money ones (loan, hire, order, price, purchase) use the
  // shared Ripple engine so the taxes, write-offs, break-even and risk match every other money screen.
  function slider(label, min, max, step, val, fmt, hint){
    const out = h('b',{class:'bas-val'}), r = h('input',{type:'range', min:String(min), max:String(max), step:String(step), value:String(val), 'aria-label':label});
    const show = () => { out.textContent = fmt(+r.value); }; show();
    r.addEventListener('input', show);
    const wrap = h('label',{class:'bas-slider'}, h('span',{class:'bas-lab'}, label, ' ', out), r, hint ? h('span',{class:'small muted'}, hint) : null);
    wrap.input = r; return wrap;
  }
  const pct = v => v+'%', dollars = v => usd(v), mo = v => v+(v === 1 ? ' month' : ' months');
  const row = (k, v, cls) => h('div',{class:'bas-row'+(cls ? ' '+cls : '')}, h('span',null, k), h('b',null, v));
  function sandbox(title, sliders, calc){
    const out = h('div',{class:'bas-out', 'aria-live':'polite'});
    const draw = () => out.replaceChildren(...calc(sliders.map(s => s.input ? +s.input.value : s.value)).filter(Boolean));
    sliders.forEach(s => s.input && s.input.addEventListener('input', draw)); draw();
    return h('div',{class:'card bas-calc'}, h('h3',null,'🎚️ '+title), h('p',{class:'small muted'},'Move the sliders. Nothing real changes; it\'s a safe place to try.'), h('div',{class:'bas-sliders'}, sliders), out);
  }
  const CALCS = {
    // theft or damage: what insurance pays, what counts on your taxes, what it really costs
    claim: () => { const cb = h('input',{type:'checkbox', checked:true});
      const ins = h('label',{class:'checkrow'}, cb, 'This loss is covered by insurance (break-in, fire, burst pipe)');
      ins.input = {get value(){ return cb.checked ? 1 : 0; }, addEventListener:(e, f) => cb.addEventListener('change', f)};
      return sandbox('A loss: insurance, write-off and real cost', [
        slider('What was lost, at your cost', 100, 20000, 100, 2000, dollars, 'Your cost, not the retail price'),
        slider('Your deductible', 0, 5000, 250, 500, dollars), slider('Your tax rate on profit', 10, 45, 1, 30, pct, 'One-owner LLC: income tax + self-employment tax, often 25-35%'), ins],
        ([loss, ded, rate, covered]) => { const pays = covered ? Math.max(0, loss - ded) : 0, wo = loss - pays, saved = wo*rate/100, real = loss - pays - saved;
          return [row('Insurance pays', usd(pays), pays ? 'good' : ''), row('You can write off (the part insurance didn\'t pay)', usd(wo)), row('Tax that saves you', usd(saved), 'good'), row('What the loss really costs you', usd(real), 'total'),
            h('p',{class:'small'}, covered ? (pays > 0 && pays < 1000 ? 'Small claim: it pays '+usd(pays)+' but may raise your premium for a few years. Ask your agent before filing. If you skip a claim on covered property, the IRS won\'t let you write off the part insurance would have paid.' : 'File promptly and keep the police report and receipts. Write off only after you know what insurance will pay.') : 'Not covered (for example shoplifting found at count time): the missing stock lowers your profit through cost of goods sold, so the write-off happens on its own at your year-end count. Don\'t also list it as a theft loss.')]; }); },
    // three months of fixed costs, and how long to get there
    reserve: () => sandbox('Your safety cushion', [
        slider('Fixed costs a month (rent, utilities, insurance, loans, payroll)', 500, 30000, 100, 4000, dollars),
        slider('Months of cushion you want', 1, 6, 1, 3, mo), slider('Saved for emergencies now', 0, 60000, 250, 1000, dollars), slider('You set aside each week', 0, 2000, 10, 75, dollars)],
      ([fixed, months, have, week]) => { const goal = fixed*months, gap = Math.max(0, goal - have), weeks = week > 0 ? Math.ceil(gap/week) : Infinity;
        return [row('Your goal', usd(goal), 'total'), row('Still to save', usd(gap)), row('At this pace', gap === 0 ? 'Done! 🎉' : !isFinite(weeks) ? 'Pick a weekly amount' : weeks < 104 ? weeks+' weeks' : (weeks/52).toFixed(1)+' years', gap === 0 ? 'good' : ''),
          h('p',{class:'small'}, have >= fixed ? 'You could cover '+(have/fixed).toFixed(1)+' months of bills with no sales at all.' : 'Right now a slow month would come straight out of your pocket or a credit card. Even $25 a week builds up.')]; }),
    // coinsurance: insure too little and every claim is cut
    coins: () => sandbox('Coinsurance: are you insured enough?', [
        slider('What your stock, fixtures and equipment are really worth', 5000, 300000, 1000, 80000, dollars), slider('Your policy\'s limit for them', 5000, 300000, 1000, 50000, dollars),
        slider('Coinsurance clause', 80, 100, 10, 80, pct), slider('A loss (fire, water)', 500, 100000, 500, 10000, dollars), slider('Deductible', 0, 5000, 250, 500, dollars)],
      ([worth, limit, ci, loss, ded]) => { const need = worth*ci/100, share = Math.min(1, limit/need), pays = Math.max(0, Math.min(limit, loss*share) - ded), cut = Math.max(0, Math.min(limit, loss) - ded - pays);
        return [row('You need to insure at least', usd(need)), row('Insurance pays', usd(pays), share < 1 ? '' : 'good'), row('Cut for being under-insured', usd(cut), cut > 0 ? 'bad' : 'good'),
          h('p',{class:'small'}, share < 1 ? 'You are insured for '+Math.round(share*100)+'% of what the policy expects, so every claim is cut to that share, even small ones. Raising the limit to '+usd(need)+' usually costs far less than one cut claim.' : 'You are insured enough: claims are paid in full, minus your deductible, up to the limit.')]; }),
    // quarterly estimates: what to set aside
    estimate: () => sandbox('Your quarterly tax payments', [
        slider('Profit you expect this year', 0, 200000, 1000, 40000, dollars), slider('Set-aside rate', 10, 40, 1, 28, pct, 'A rough share for federal, ' + (inWI() ? 'Wisconsin' : 'state') + ' and self-employment tax; the Year-end plan figures yours exactly')],
      ([profit, rate]) => { const se = profit*0.9235*0.153, all = profit*rate/100;
        return [row('Self-employment tax alone', usd(se)), row('Set aside for the year', usd(all), 'total'), row('Each quarter', usd(all/4)), row('Each week', usd(all/52), 'good'),
          h('p',{class:'small'}, 'Moving '+usd(all/52)+' into a tax savings account every week means April is just a transfer. Safe and simple: pay last year\'s total tax in four equal parts, and there\'s no penalty.')]; })
  };
  function calcFor(kind){
    if (!kind) return null;
    if (kind.startsWith('ripple:')){
      if (!A.ripplePanel) return null;
      const k = kind.slice(7), box = h('div',{class:'bas-ripple'});
      A.ripplePanel(box, k, (S().basicsRipple || {})[k], v => { (S().basicsRipple = S().basicsRipple || {})[k] = v; A.save(true); }, 'Try it with your numbers');
      return box;
    }
    return CALCS[kind] ? CALCS[kind]() : null;
  }

  // ---------- the mentors: one line in the lead mentor's voice, plus an optional add-on from a second ----------
  const M = D.mentors || {};
  function face(id){ const m = M[id]; if (!m) return null;
    const badge = h('span',{class:'bas-face bas-face-'+id, 'aria-hidden':'true'}, m.ic);
    if (!m.art) return badge;
    // The pictures are wide scenes (720x480): zoom the round badge onto the face. Until it loads, the emoji shows.
    const [fx, fy] = m.face || [360, 120], Z = 4.8, u = fx/720, v = fy/480;
    const img = new Image(); img.onload = () => { badge.textContent = ''; badge.style.cssText = 'background-image:url("'+m.art+'");background-size:'+(Z*100)+'% auto;background-position:'
      +Math.max(0, Math.min(100, (Z*u - .5)/(Z - 1)*100)).toFixed(1)+'% '+Math.max(0, Math.min(100, (Z*2/3*v - .5)/(Z*2/3 - 1)*100)).toFixed(1)+'%'; };
    img.src = m.art; return badge; }
  function mentorSays(l){ const x = l.mentor, m = x && M[x.lead]; if (!m) return null;
    const line = (id, t, small) => h('div',{class:'bas-say'+(small ? ' add' : '')}, face(id), h('div',null, h('b',{class:'small'}, M[id].name+' · '+M[id].role), h('p',null, '“'+t+'”')));
    return h('div',{class:'bas-mentors'}, line(x.lead, x.say), x.add && M[x.add.id] ? line(x.add.id, x.add.say, true) : null); }

  // ---------- one lesson ----------
  function table(t){ return h('div',{style:'overflow-x:auto'}, h('table',{class:'tbl small'}, h('thead',null, h('tr',null, t[0].map(c => h('th',null,c)))), h('tbody',null, t.slice(1).map(r => h('tr',null, r.map(c => h('td',null,c))))))); }
  // the lesson as plain text, for the "Ask about this" assistant
  function lessonText(l){
    const st = o => [typeof o === 'string' ? o : o.t, ...picsOf(l, o).flatMap(p => p.key)].join(' ');
    return [l.now, ...(l.short || []), 'Steps:', ...(l.steps || []).map((o, i) => (i+1)+'. '+st(o)), ...(l.numbers || []).map(([k, v]) => k+': '+v),
      l.pro ? 'When to get a professional: '+l.pro : '', ...(l.unsure || []).map(x => 'Not confirmed: '+x),
      ...(l.deep || []).map(d => d.t+': '+(d.p || []).join(' ')+(d.list ? ' '+d.list.join('; ') : ''))].filter(Boolean).join('\n'); }
  // The gem: a lesson's own one-liner if it has one, else the first sentence of its 30-second version.
  function gemOf(l){ if (l.gem) return l.gem; const t = (l.short || [])[0] || l.now || ''; const m = t.match(/^.*?[.!?](\s|$)/); return (m ? m[0] : t).trim(); }
  function lessonBody(l){
    const out = h('div',{class:'bas-lesson grid'});
    // Simple steps (learnkit.js, optional): plain words, one step at a time, no pictures or jokes
    const key = 'lesson:'+l.id+(l.forKind ? ':kind' : ''), sw = A.learnSwitch && A.learnSwitch(key, () => A.route());
    if (sw) out.append(sw);
    if (A.learnSimpleOn && A.learnSimpleOn(key) && myRank() >= (RANK[l.who] || 3)){
      out.append(A.learnSimple(key, l.t, k => { doneOf(l.id)[k] = true; A.save(true); }), A.learnEnd(key, l.t, () => lessonText(l)));
      return out; }
    // Gem first (Christian, Dec 6): the point in one line, the steps, one comic strip. Everything else, every bit of
    // the depth, sits one tap below under "Tell me more"; nothing is cut.
    const scene = at => !l.forKind && A.sitcomAt && /* the pictures and the comic tell the shop's version */ A.sitcomAt('lesson:'+l.id, at), put = (at, into) => { const n = scene(at); if (n) (into || out).append(n); };
    const lp = A.lessonParts && A.lessonParts[l.id], part = (lp && lp(S().tier)) || (l.roles && l.roles[S().tier]); // fixp6: a part that follows a store setting
    if (myRank() < (RANK[l.who] || 3)) {
      out.append(h('div',{class:'bas-now'}, h('span',{class:'bas-now-ic','aria-hidden':'true'}, l.ic), h('div',null, h('b',null,'Why it matters now'), h('p',null, l.now))));
      put('now');
      if (part) out.append(h('div',{class:'gpart'}, h('div',null, h('b',null,'Your part'), h('p',{class:'small'}, part))));
      out.append(h('p',{class:'small muted'},'The rest of this lesson is for the owner and managers.')); return out; }
    out.append(h('div',{class:'card bas-gem'}, h('span',{class:'eyebrow'},'In one line'), h('p',{class:'bas-gem-t'}, gemOf(l)),
      h('h2',null,'Do this'), progressBar(l), stepList(l),
      l.pic && A.upkeepDiagram ? A.upkeepDiagram(l.pic) : null)); // a technique diagram (cleaning guides), only where the picture shows the method
    if (part) out.append(h('div',{class:'gpart'}, h('div',null, h('b',null,'Your part'), h('p',{class:'small'}, part))));
    put('now');
    const more = h('details',{class:'bas-more'}, h('summary',{class:'btn ghost'}, 'Tell me more: why, the numbers, the stories and the deep parts'));
    out.append(more);
    // w18 (a03): a store outside Wisconsin is told once when a lesson still carries Wisconsin facts
    if (!inWI() && /Wisconsin/.test(lessonText(l))) more.append(h('p',{class:'small warnc bas-wionly'}, 'Some facts below are Wisconsin\'s, where the app started. Your state\'s rules may differ: check them.'));
    more.append(h('div',{class:'bas-now'}, h('span',{class:'bas-now-ic','aria-hidden':'true'}, l.ic), h('div',null, h('b',null,'Why it matters now'), h('p',null, l.now))));
    const say = mentorSays(l); if (say) more.append(say);
    // the owner's own reasoning behind a lesson (WHY rule), when a lesson carries it
    if (l.owner) more.append(h('div',{class:'gpart bas-owner'}, h('div',null, h('b',null,'Why we do it this way'), h('span',{class:'small muted'}, ' · '+l.owner.by), ...l.owner.say.map(p => h('p',{class:'small'}, p)))));
    more.append(h('div',{class:'card bas-short'}, h('h2',null,'The 30-second version'), ...l.short.map(p => h('p',null,p))));
    put('short', more);
    put('steps', more);
    const c = calcFor(l.calc); if (c) more.append(c);
    const two = !l.forKind && A.sitcomRoscoe && A.sitcomRoscoe('lesson:'+l.id); if (two) more.append(two);
    const fold = (cls, title, sub, ...kids) => h('details',{class:'card gbox '+cls}, h('summary',null, h('b',null, title), h('span',{class:'small muted'}, ' · '+sub)), ...kids);
    if (l.numbers && l.numbers.length) more.append(fold('bas-numcard', '📊 The real numbers', l.numbers.length+' facts', h('div',{class:'bas-nums'}, l.numbers.map(([k, v]) => row(k, v)))));
    if (l.proof && l.proof.length) more.append(fold('bas-proof', '🔒 Proof to keep', l.proof.length+' things', h('ul',{class:'small'}, l.proof.map(x => h('li',null,x))), h('p',{class:'small muted'},'Why: if insurance, a lender or the IRS ever asks, this is what makes the answer "yes". Snap it into Business records or Expenses.')));
    if (l.pro) more.append(fold('bas-pro', '🧑‍⚖️ When to get a professional', 'and free help', h('p',{class:'small'}, l.pro), h('a',{class:'small', href:'#/lesson/help'},'Free and low-cost help' + (inWI() ? ' in Wisconsin' : '') + ' →')));
    const st = A.storyCard && A.storyCard({lesson:l.id}); if (st) more.append(st);
    put('end', more);
    if (l.deep && l.deep.length){
      more.append(h('h2',{class:'bas-deep-h'},'Go deeper'));
      l.deep.forEach(d => more.append(h('details',{class:'card gbox'}, h('summary',null, h('b',null, d.t)),
        ...(d.p || []).map(p => h('p',{class:'small'}, p)), d.list ? h('ul',{class:'small'}, d.list.map(x => h('li',null,x))) : null, d.table ? table(d.table) : null, d.calc && d.calc !== l.calc ? calcFor(d.calc) : null)));
    }
    // A deep link (a step's "Go to step", a test, a search) can open "Tell me more" straight away.
    if (/[?&]more\b/.test(location.hash) || S().lessonMore) more.open = true;
    if (A.learnEnd) out.append(A.learnEnd(key, l.t, () => lessonText(l)));
    if (l.links && l.links.length) out.append(h('div',{class:'row bas-links'}, l.links.map(([t, href]) => h('a',{class:'chip', href}, t))));
    if (l.unsure && l.unsure.length) out.append(h('div',{class:'gunsure small'}, h('b',null,'What we couldn\'t confirm: '), h('ul',null, l.unsure.map(x => h('li',null,x)))));
    out.append(h('p',{class:'small muted'}, 'Checked '+fmtDay(l.checked)+' against ', ...(l.sources || []).map((u, i) => [i ? ', ' : '', ext(u)]).flat(), '. '+NOTE()));
    return out;
  }
  // Region layer (region-data.js): say when a lesson is tuned to a region, with a one-tap switch to the plain version.
  function regionLine(v, id){
    const R = window.SSRegion; if (!R) return;
    const tuned = Object.keys(R.REGIONS).filter(k => ((R.REGIONS[k].lessons || {})[id]));
    if (!tuned.length) return;
    const cur = R.current(), other = cur === 'neutral' ? tuned[0] : 'neutral';
    const lab = cur === 'neutral' ? 'Plain version' : 'Tuned for ' + R.REGIONS[cur].name.replace(/^[^:]*:\s*/, '');
    v.append(h('p',{class:'small muted bas-region'}, lab + ' · ',
      h('a',{href:location.hash, onclick:e => { e.preventDefault(); R.set(other); window.dispatchEvent(new HashChangeEvent('hashchange')); }},
        other === 'neutral' ? 'Show the plain version' : 'Show the ' + R.REGIONS[other].name.split(':')[0] + ' version')));
  }

  // fixp12 (p28 #7): a store that doesn't ring up in Shopify isn't told to use Shopify's sales tax report
  const SHOPW = [[/Shopify's sales tax report/g, 'your register\'s sales tax report'], [/Shopify sales tax reports/g, 'Your register\'s sales tax reports'], [/Shopify collects the tax at the register/g, 'Your register collects the tax']];
  const noShop = l => { if (!l || (((S().setup || {})[S().site] || {}).pos !== 'none' && (!A.usesShopify || A.usesShopify()))) return l; // daysales.js demoShop's rule
    const fix = x => typeof x === 'string' ? SHOPW.reduce((t, [re, w]) => t.replace(re, w), x) : Array.isArray(x) ? x.map(fix) : x && typeof x === 'object' && typeof x.t === 'string' ? Object.assign({}, x, {t:fix(x.t)}) : x;
    return Object.assign({}, l, {short:fix(l.short), steps:fix(l.steps), proof:fix(l.proof)}); };
  function lessonView(v){
    const l = inWords(byState(byKind(noShop(A.resaleLesson ? A.resaleLesson(L[A.param()]) : L[A.param()])))); // fixp5 (p11): not Wisconsin: own state's forms
    v.append(h('a',{class:'small', href:'#/basics'},'← How business works'));
    if (!l){ v.append(h('div',{class:'card'},'That lesson was not found.')); return; }
    seen(l.id);
    v.append(head('How business works', l.ic+' '+l.t, '')); if (!l.forKind) regionLine(v, l.id); const mn = A.storeWay && A.storeWay.moneyNote(l.id); if (mn) v.append(mn); const pic = artImg(l.id, ''); if (pic) v.append(pic); v.append(lessonBody(l));
    const ids = Object.keys(L).filter(k => forMe(L[k])), i = ids.indexOf(l.id), next = L[ids[i+1]];
    // fixp15 (p32 #4): not "If someone starts shooting" right after a theft: the lesson's own next step
    const nl = l.next && L[l.next] && forMe(L[l.next]) ? L[l.next] : null, nx = nl ? ['#/lesson/'+nl.id, nl.ic+' '+A.plainLine(nl.t)] : l.nextDo ? [goTo(l.nextDo[1]), l.nextDo[0]] : next ? ['#/lesson/'+next.id, next.ic+' '+A.plainLine(next.t)] : null;
    if (nx) v.append(h('a',{class:'card bas-next', href:nx[0]}, h('span',{class:'small muted'},'Next, when you\'re ready'), h('b',null, nx[1])));
  }

  // ---------- the "What am I missing?" checkup ----------
  // Each check: a one-tap question (or something the app can already see), and when the answer means a gap.
  const team = () => (((S().shifts || {}).team || {})[S().site] || []).filter(p => p.tier !== 'owner').length;
  const paidInsurance = () => { const since = A.addDays(A.isoDay(new Date()), -400); return (S().exp || []).some(x => x.site === S().site && x.cat === 'Insurance' && String(x.date) >= since); };
  const guideDone = id => { const p = A.guideProgress && A.guideProgress(id); return !!(p && p.total && p.done >= p.total); };
  const YN = [['yes','Yes'],['no','No'],['unsure','Not sure']];
  const CHECKS = [
    {id:'insurance', lesson:'insurance', t:'Business insurance', q:'Do you have business insurance (a BOP, or property + liability)?', o:YN, gap:['no','unsure'], level:'urgent',
      why:'Without it, one fire, burst pipe or slip-and-fall can close the store.', seen:() => paidInsurance() ? 'We see insurance payments in Expenses.' : null},
    {id:'space', lesson:'property', t:'Your space', q:'Do you rent or own your store\'s space?', o:[['rent','Rent'],['own','Own the building'],['home','Run it from home']], gap:[]},
    {id:'building', lesson:'insurance', t:'Building insured to rebuild', if:a => a.space === 'own', q:'Is the building insured for what it would cost to rebuild, with "ordinance or law" coverage?', o:YN, gap:['no','unsure'], level:'urgent',
      why:'Older buildings must be rebuilt to today\'s code, which can cost far more than the building sells for.'},
    {id:'lease', lesson:'property', t:'Know your lease', if:a => a.space === 'rent', q:'Do you know when your lease ends and who pays for repairs?', o:YN, gap:['no','unsure'], level:'later',
      why:'A surprise roof bill or rent jump is easier to plan for a year ahead.'},
    {id:'permit', lesson:'salestax', t:'Seller\'s permit', get q(){ return 'Do you have a ' + (inWI() ? 'Wisconsin' : 'state') + ' seller\'s permit?'; }, o:YN, gap:['no','unsure'], level:'urgent',
      why:'Selling taxable goods without one can mean back tax and penalties.', auto:() => guideDone('permit') ? 'yes' : null},
    {id:'salestax', lesson:'salestax', t:'Sales tax due dates', q:'Do you know how often you file sales tax, and is the next due date on your calendar?', o:YN, gap:['no','unsure'], level:'soon',
      why:'Late returns cost interest even when you owe nothing.', auto:() => { const a = ((S().duties || {})[S().site] || {}).a || {}; // roadmap step 2: already answered on Money or Owner duties
        return ['month','quarter','half','year'].includes(a.salesTax) && (a.salesDay || (A.salesDueDay && A.salesDueDay())) ? 'yes' : null; }},
    {id:'bank', lesson:'structure', t:'Separate business bank account', q:'Does the business have its own bank account, used only for the business?', o:YN, gap:['no','unsure'], level:'soon',
      why:'Mixing money weakens your LLC\'s protection and makes taxes harder.'},
    {id:'annual', lesson:'structure', t:'LLC annual report', get q(){ return 'Did you file your LLC\'s annual report with ' + (inWI() ? 'Wisconsin DFI' : 'your state') + ' this year?'; }, o:[['yes','Yes'],['no','No'],['unsure','Not sure'],['na','Not an LLC']], gap:['no','unsure'], level:'soon',
      why:'A missed report can end the LLC, and its protection with it.'},
    {id:'estimates', lesson:'incometax', t:'Quarterly tax payments', q:'Are you paying estimated income tax each quarter?', o:[['yes','Yes'],['no','No'],['unsure','Not sure'],['na','No profit yet']], gap:['no','unsure'], level:'soon',
      why:'Skipping them means a big April bill plus an underpayment penalty.'},
    {id:'reserve', lesson:'cash', t:'Cash cushion', q:'How much emergency cash could the store live on?', o:[['0','None yet'],['1','About a month'],['3','3 months or more']], gap:['0','1'], level:a => a.reserve === '0' ? 'soon' : 'later',
      why:'Half of small businesses hold less than a month of cash. A cushion buys time.'},
    {id:'loans', lesson:'loans', t:'Loans and advances', q:'Do you have any loans, advances (like Shopify Capital) or card balances?', o:[['yes','Yes'],['no','No']], gap:[]},
    {id:'apr', lesson:'loans', t:'True cost of each loan', if:a => a.loans === 'yes', q:'Do you know the yearly rate (APR) of each one?', o:YN, gap:['no','unsure'], level:'soon',
      why:'Fast-repaid advances can cost 30% a year or more; paying the priciest first saves real money.'},
    {id:'wc', lesson:'hiring', t:'Workers\' comp', if:a => team() > 0 || a.hire === 'yes', q:'Do you have workers\' compensation insurance?', o:YN, gap:['no','unsure'], level:'urgent',
      get why(){ return inWI() ? 'Wisconsin requires it once you pay $500 in a quarter or have 3 employees.' : 'Most states require it once you have staff; check your state\'s rule.'; }, seen:() => team() ? 'You have '+team()+' '+(team() === 1 ? 'person' : 'people')+' on the Team.' : null},
    {id:'hire', lesson:'hiring', t:'Planning to hire', if:() => team() === 0, q:'Are you planning to hire anyone in the next few months?', o:[['yes','Yes'],['no','No']], gap:[]},
    {id:'ui', lesson:'hiring', t:'Unemployment insurance account', if:() => team() > 0, get q(){ return 'Are you registered with ' + (inWI() ? 'Wisconsin' : 'your state') + ' for unemployment insurance and withholding?'; }, o:YN, gap:['no','unsure'], level:'soon',
      why:'Required once you pay $1,500 in a quarter; coverage counts back to January 1.'},
    {id:'crime', lesson:'theft', t:'Employee theft coverage', if:() => team() > 0, q:'Does your insurance cover theft by an employee (crime coverage)?', o:YN, gap:['no','unsure'], level:'later',
      why:'Most property policies don\'t; it\'s usually a cheap add-on.'},
    {id:'video', lesson:'disaster', t:'Proof of what\'s in the store', q:'Do you have a recent video or photos of your stock and fixtures, saved off-site?', o:YN, gap:['no','unsure'], level:'later',
      why:'After a fire, it\'s the fastest way to prove your claim.'},
    {id:'backup', lesson:'disaster', t:'Records backed up', q:'Are your records and the app\'s data backed up somewhere outside the store?', o:YN, gap:['no','unsure'], level:'later',
      why:'A dead laptop shouldn\'t erase your tax records.'},
    {id:'contracts', lesson:'contracts', t:'Contracts in one place', q:'Do you have copies of your lease, loans and vendor agreements in one place?', o:YN, gap:['no','unsure'], level:'later',
      why:'You can\'t cancel on time what you can\'t find.'},
    {id:'retire', lesson:'ownerpay', t:'Saving for your own retirement', q:'Are you putting money into a retirement account for yourself?', o:YN, gap:['no','unsure'], level:'later',
      why:'Contributions lower this year\'s tax, and no employer is doing it for you.'},
    {id:'advisor', lesson:'help', t:'Someone to call about taxes', q:'Do you have an accountant or tax preparer you can call?', o:YN, gap:['no','unsure'], level:'later',
      why:'Find one before you need one. The SBDC is free in the meantime.'}
  ];
  const ANS = () => { const s = S(); return (s.checkup = s.checkup || {a:{}}).a; };
  const LEVELS = ['urgent','soon','later'];
  const levelOf = (c, a) => typeof c.level === 'function' ? c.level(a) : c.level || 'later';
  const answerOf = (c, a) => a[c.id] != null ? a[c.id] : c.auto ? c.auto() : null;
  const active = a => CHECKS.filter(c => !c.if || c.if(a));
  function status(c, a){ const x = answerOf(c, a); if (x == null) return 'ask'; return c.gap.includes(String(x)) ? 'gap' : 'ok'; }
  A.checkupGaps = () => { const a = ANS();
    return active(a).filter(c => c.gap.length && status(c, a) === 'gap').map(c => ({id:c.id, t:c.t, why:c.why, href:'#/lesson/'+c.lesson, level:levelOf(c, a)}))
      .sort((x, y) => LEVELS.indexOf(x.level) - LEVELS.indexOf(y.level)); };

  function checkupView(v){
    v.append(h('a',{class:'small', href:'#/basics'},'← How business works'));
    v.append(head('How business works', '🩺 What am I missing?', 'A quick look at the protections and paperwork a shop needs. No judgment: almost every owner finds a few. Tap an answer; we\'ll show what to look at first.'));
    if (myRank() < RANK.manager){ v.append(A.needLevel('manager','The checkup')); return; }
    const box = h('div',{class:'grid'}); v.append(box, h('p',{class:'small muted'}, 'Your answers stay on this device. '+NOTE()));
    const draw = () => {
      const a = ANS(), list = active(a), ask = list.filter(c => status(c, a) === 'ask'), done = list.length - ask.length;
      box.replaceChildren();
      // one question at a time, like a game's next prompt: never the whole form at once
      if (ask.length){
        const c = ask[0];
        const card = h('div',{class:'card bas-q'}, h('div',{class:'gprog'}, h('div',{class:'gprog-bar'}, h('span',{style:'width:'+Math.round(done/list.length*100)+'%'})), h('span',{class:'small'}, 'Question '+(done+1)+' of '+list.length+' · about '+Math.max(1, Math.ceil(ask.length/6))+' min left')),
          h('h2',null, c.q), c.seen && c.seen() ? h('p',{class:'small muted'}, c.seen()) : null,
          h('div',{class:'bas-opts'}, c.o.map(([val, t]) => h('button',{class:'btn'+(val === 'unsure' ? ' ghost' : ''), type:'button', onclick:() => { a[c.id] = val; A.save(true); draw(); }}, t))),
          h('button',{class:'linkbtn small', type:'button', onclick:() => { a[c.id] = 'unsure'; A.save(true); draw(); }}, 'Skip for now'));
        box.append(card);
      }
      const gaps = A.checkupGaps(), ok = list.filter(c => status(c, a) === 'ok' && c.gap.length);
      if (!ask.length && !gaps.length) box.append(h('div',{class:'card bas-allgood'}, h('h2',null,'🎉 Nothing missing'), h('p',null,'You\'ve covered the basics most shops miss. Check back after big changes: a new hire, a loan, a move.')));
      if (gaps.length){
        const by = l => gaps.filter(g => g.level === l), T = {urgent:['Look at these first','Protections the law or a single bad day can demand.'], soon:['Soon','Worth an hour in the next few weeks.'], later:['When you have a moment','Good habits that pay off over time.']};
        LEVELS.forEach(l => { const g = by(l); if (!g.length) return;
          box.append(h('div',{class:'card bas-gaps '+l}, h('h2',null, T[l][0]), h('p',{class:'small muted'}, T[l][1]),
            h('div',{class:'list'}, g.map(x => { const les = L[CHECKS.find(c => c.id === x.id).lesson];
              return h('div',{class:'item bas-gap'}, h('div',null, h('b',null, x.t), h('div',{class:'small'}, x.why)),
                h('div',{class:'row'}, h('a',{class:'btn sm', href:x.href}, 'Learn how ('+les.min+' min)'), h('button',{class:'linkbtn small', type:'button', onclick:() => { delete a[x.id]; A.save(true); draw(); }}, 'Change answer'))); })))); });
      }
      if (ok.length) box.append(h('details',{class:'card gbox'}, h('summary',null, h('b',null,'✓ Looking good ('+ok.length+')')),
        h('div',{class:'list'}, ok.map(c => h('div',{class:'item row', style:'justify-content:space-between'}, h('span',null,'✓ '+c.t), h('button',{class:'linkbtn small', type:'button', onclick:() => { delete a[c.id]; A.save(true); draw(); }}, 'Change'))))));
    };
    draw();
  }

  // ---------- the list of lessons ----------
  const chip = l => { const d = doneN(l), n = total(l); return d >= n ? h('span',{class:'chip calm'},'✓ Done') : d ? h('span',{class:'chip amber'}, d+' of '+n) : h('span',{class:'chip grey'}, l.min+' min'); };
  function listView(v){
    v.append(head('Learn the business', 'How business works', 'Insurance, loans, write-offs, taxes and the rest, in plain words, for people new to running a business. Take one when it comes up; nothing here is homework.'));
    const cast = artImg('cast', 'Walt, Sam and June'); if (cast) v.append(cast);
    // The mentors, one friendly line each: experts most towns don't have walking around, on your side.
    const ms = Object.entries(M).filter(([, m]) => m.bio);
    if (ms.length) v.append(h('div',{class:'card bas-cast'}, h('h2',null,'Who\'s helping you'), h('ul',{class:'small'}, ms.map(([id, m]) => h('li',null, h('b',null, m.name), ' · '+m.role+'. '+m.bio)))));
    if (myRank() >= RANK.manager){
      const a = ANS(), list = active(a), asked = list.filter(c => status(c, a) !== 'ask').length, gaps = A.checkupGaps();
      v.append(h('a',{class:'card bas-checkcard', href:'#/checkup'}, h('span',{class:'bas-now-ic','aria-hidden':'true'},'🩺'),
        h('div',null, h('b',null,'What am I missing?'), h('div',{class:'small'}, !asked ? 'A 2-minute checkup: one tap per question. We\'ll show what to look at first.' : gaps.length ? gaps.length+' thing'+(gaps.length === 1 ? '' : 's')+' to look at'+(gaps[0].level === 'urgent' ? ', starting with '+gaps[0].t.toLowerCase() : '')+'. '+(list.length - asked ? (list.length - asked)+' questions left.' : '') : asked < list.length ? (list.length - asked)+' questions left.' : 'Nothing missing right now. 🎉'))));
    }
    // One clear next step (like a game's next objective), then the chapters folded up until you want them.
    const mine = Object.values(L).filter(forMe).map(l => Object.assign({}, l, {t:A.plainLine(l.t), now:A.plainLine(l.now)})), gapL = myRank() >= RANK.manager ? A.checkupGaps().map(g => CHECKS.find(c => c.id === g.id).lesson) : [];
    const next = mine.find(l => gapL.includes(l.id) && !finished(l)) || mine.find(l => doneN(l) && !finished(l)) || mine.find(l => !finished(l));
    if (next) v.append(h('a',{class:'card bas-nextup', href:'#/lesson/'+next.id}, h('span',{class:'bas-now-ic','aria-hidden':'true'}, next.ic),
      h('div',null, h('span',{class:'eyebrow'}, gapL.includes(next.id) ? 'Next for you (from your checkup)' : doneN(next) ? 'Pick up where you left off' : 'A good one to start with'),
        h('b',{class:'bas-nextup-t'}, next.t), h('div',{class:'small'}, next.now), h('span',{class:'small muted'}, next.min+' minutes'))));
    // a chapter's own line, where its first version is a bookstore's
    const CHW = A.words().isBook ? {} : {stock:'Used stock, buy offers, and what to turn down.'};
    D.chapters.forEach(([k, t, what0], i) => { const what = A.plainLine(CHW[k] || what0);
      const ls = mine.filter(l => l.ch === k); if (!ls.length) return;
      const d = ls.filter(finished).length;
      v.append(h('details',{class:'card gbox bas-ch'}, h('summary',null, h('b',null, t), h('span',{class:'small muted'}, ' · '+(d ? d+' of '+ls.length+' done' : ls.length+' lesson'+(ls.length === 1 ? '' : 's')))),
        h('p',{class:'small muted'}, what), h('div',{class:'list'}, ls.map(l => h('a',{class:'item bas-item', href:'#/lesson/'+l.id},
        h('span',{class:'bas-ic','aria-hidden':'true'}, l.ic), h('div',null, h('b',null, l.t), h('div',{class:'small muted'}, l.now)), chip(l))))));
    });
    const T = tips(), off = h('label',{class:'checkrow small'}, h('input',{type:'checkbox', checked:!T.off, onchange:e => { T.off = !e.target.checked; A.save(true); }}), 'Show a one-line tip the first time I open a screen where a lesson helps (for example Loans or the Cash drawer)');
    v.append(h('div',{class:'card'}, off, h('button',{class:'linkbtn small', type:'button', onclick:() => { T.seen = {}; A.save(true); A.toast('Tips will show again.'); }}, 'Show tips I\'ve already seen again')),
      h('p',{class:'small muted'}, NOTE()+(inWI() ? ' Wisconsin and federal rules' : ' Federal rules (check your state\'s own)')+', checked '+fmtDay(D.checked)+'.'));
  }

  // ---------- tips on the screen where they matter (once each) ----------
  // w37 (a03): a tip in this store's words ("every shelf" read odd for a salon)
  const say = t => A.ownWords ? A.ownWords(t) : t;
  const tips = () => { const s = S(); return s.basicsTips = s.basicsTips || {seen:{}}; };
  function seen(id){ tips().seen[id] = 1; A.save(true); }
  A.basicsTip = id => { const l = L[id]; if (!l || !forMe(l)) return null;
    const card = h('div',{class:'bas-tip', role:'note'}, h('span',{class:'bas-tip-ic','aria-hidden':'true'},'💡'),
      h('div',null, h('p',null, say(l.tip)), h('div',{class:'row'}, h('a',{class:'btn sm', href:'#/lesson/'+id, onclick:() => seen(id)}, 'Show me ('+l.min+' min)'),
        h('button',{class:'btn quiet sm', type:'button', onclick:() => { seen(id); card.remove(); }}, 'Got it'))));
    return card; };
  function maybeTip(){
    const m = (location.hash || '').match(/^#\/([a-z]+)/), view = m && m[1], id = view && D.tipAt[view];
    const T = tips(); if (!id || !A.lessonFits(id) || T.off || T.seen[id] || A.simple && A.simple() && !(L[id].roles && L[id].roles.staff)) return;
    const main = document.getElementById('main'), at = main && main.querySelector('.view'); if (!at || at.querySelector('.bas-tip')) return;
    const card = A.basicsTip(id); if (!card) return;
    const hd = at.querySelector('.head'); if (hd) hd.after(card); else at.prepend(card);
  }
  // One tip system for the whole app: when the new-owner coach (ramp.js) is loaded it shows these, once per screen,
  // in "Show me around" mode, never stacked with a plan step, and always in that screen's "?" box. Our own card is only
  // the fallback for builds without it. Registered after every script has loaded, since ramp.js may load after this one.
  const coach = () => typeof A.addScreenTips === 'function';
  setTimeout(() => { if (!coach()) return; const map = {};
    Object.entries(D.tipAt).forEach(([view, id]) => { const l = L[id]; if (l) map[view] = Object.defineProperty({href:'#/lesson/'+id, label:'The '+l.min+'-minute lesson'}, 't', {get:() => say(l.tip), enumerable:true}); });
    A.addScreenTips(map); }, 0);
  // after the screen has drawn (shell.js routes on the same event, and registered first)
  window.addEventListener('hashchange', () => setTimeout(() => { if (!coach()) maybeTip(); }, 0));
  setTimeout(() => { if (!coach()) maybeTip(); }, 600);

  // ---------- for other screens and the new-owner plans ----------
  A.basicsLesson = id => { const l = L[id]; return l ? {id:l.id, t:l.t, ic:l.ic, now:l.now, min:l.min} : null; };
  A.basicsProgress = id => L[id] ? {done:doneN(L[id]), total:total(L[id])} : null;
  A.basicsData = D;

  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('basics')) t.modules.push('basics'); });
  A.register({id:'basics', name:'How business works', what:'Plain-language lessons for new owners and staff: insurance, loans, write-offs, theft, taxes, hiring and more, with your state\'s numbers where the app has them, what proof to keep, and a "What am I missing?" checkup.', tiers:['staff','lead','manager','owner'],
    views:{basics:{t:'How business works', ic:'🎓', render:listView, area:'learn', group:'Lessons'},
           checkup:{t:'What am I missing?', ic:'🩺', render:checkupView, area:'learn', group:'Lessons', min:'manager'},
           lesson:{t:'Lesson', ic:'🎓', render:lessonView, hidden:true, area:'learn'}}});
})();
