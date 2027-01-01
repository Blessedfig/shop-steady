// How-to guides: the store's own manual, so a new owner, a new hire or an AI can finish any setup from the app alone.
//   A.guide(id)            a tap-to-open "Where to find this info" box for one vendor, service or document.
//                          Every vendor, integration and setup screen puts one next to its form.
//   A.guideFor(vendorName) the same, matched from a vendor's name (Vendor setup, Vendors). Null when there's no guide.
//   #/guides               every guide in one list, with a search box: documents, book vendors, retail vendors, connections.
//   #/guide/<id>           one guide on its own page (links from chat, training or another guide).
//   #/vendorbasics         "How vendor accounts work": plain-language basics of buying wholesale, with pictures.
// Content lives in guides-data.js (window.SSGuideData). Each guide says when its steps were checked and against which
// pages, and lists what we could NOT confirm, so nobody mistakes a guess for a fact.
(function(){
  const A = window.SSApp, D = window.SSGuideData; if (!A || !D) return;
  const {h, head} = A;
  const S = () => A.state();
  const G = D.guides; Object.keys(G).forEach(k => { G[k].id = k; });
  const fmtChecked = d => { try { return new Date(d+'T12:00:00').toLocaleDateString(undefined,{month:'short', day:'numeric', year:'numeric'}); } catch(_){ return d; } };
  // New or Expert: everyone picks how much help they want, at any role. New = every step with pictures, open.
  // Expert = the short checklist and where each answer is; the full walkthrough stays one tap away.
  // The setting itself lives with each person's first-days plan (ramp.js: A.helpLevel / A.setHelpLevel); 'new' until it loads.
  // A guide you have opened often enough fades to the short version by itself (ramp.js A.helpFaded).
  // fixp15 (p31 #6): "Not chosen yet" opens the beginner steps (ramp.js mode() says expert when nothing is chosen)
  let picked = false; // tapped here, even where the choice can't be kept for a person (a shared device)
  const level = () => A.helpLevel && A.helpLevel() === 'expert' && (picked || !A.helpChosen || A.helpChosen()) ? 'expert' : A.helpFaded && A.helpFaded() && /^#\/guide\//.test(location.hash) ? 'expert' : 'new';
  function levelSwitch(onChange){
    if (!A.setHelpLevel) return null;
    const mk = (l, t) => h('button',{type:'button', class:'gseg'+(level() === l ? ' on' : ''), 'aria-pressed':String(level() === l),
      onclick:e => { e.preventDefault(); if (l === 'new' && A.helpFaded && A.helpFaded()) return A.keepHelp(null, true); picked = true; A.setHelpLevel(l); onChange && onChange(); }}, t);
    const seg = h('div',{class:'gsegs', role:'group', 'aria-label':'How much help'}, mk('new','🌱 New to this'), mk('expert','⚡ I know this'));
    return A.helpFaded && A.helpFaded() && A.helpLevel() !== 'expert' && /^#\/guide\//.test(location.hash) ? h('div',null, seg, A.fadeNote()) : seg;
  }
  // A small "How-to" link to drop next to any button or heading anywhere in the app.
  A.guideLink = (id, label) => { const g = G[id] || (id === 'vendorbasics' ? {name:'How vendor accounts work'} : null); if (!g) return null;
    return h('a',{class:'glink small', href:id === 'vendorbasics' ? '#/vendorbasics' : '#/guide/'+id, title:g.name}, '🧭 '+(label || 'How-to')); };
  // Vendor sites move their buttons. Each guide shows when it was last checked; past STALE_DAYS it says so plainly.
  const STALE_DAYS = 60;
  const ageDays = d => { const t = Date.parse(d+'T12:00:00'); return isNaN(t) ? 0 : Math.floor((Date.now() - t) / 864e5); };
  const R = () => { const s = S(); return s.guideReports = s.guideReports || []; };
  function freshLine(g){
    if (!g.checked) return null;
    const old = ageDays(g.checked) > STALE_DAYS, open = R().filter(x => x.id === g.id && !x.done).length;
    // "This looks different now": one line of what moved, saved for the owner and the next monthly check.
    const btn = h('button',{type:'button', class:'btn quiet sm', onclick:() => {
      const inp = h('input',{type:'text', placeholder:'What looks different? e.g. "Resale is now under Account"', 'aria-label':'What looks different'});
      const send = h('button',{type:'button', class:'btn sm', onclick:() => {
        R().push({id:g.id, at:new Date().toISOString().slice(0,10), note:inp.value.trim(), by:A.me ? String(A.me() || '') : ''});
        A.save(true); A.toast('Thanks! The owner will see it, and the next monthly check fixes this guide.');
        form.replaceWith(h('span',{class:'small'},'✓ Noted. Thank you.')); }}, 'Send');
      const form = h('div',{class:'row'}, inp, send); btn.replaceWith(form); inp.focus(); }}, 'This looks different now');
    return h('div',{class:'gfresh small'+(old ? ' old' : '')},
      h('span',null, old ? '⚠️ Last checked '+fmtChecked(g.checked)+'. Sites change often, so a button may have moved.' : '✓ Checked '+fmtChecked(g.checked)+' against their live site.'),
      open ? h('span',{class:'muted'}, ' '+open+' note'+(open > 1 ? 's' : '')+' waiting.') : null, ' ', btn);
  }
  const ext = (url, t, cls) => h('a',{href:url, target:'_blank', rel:'noopener', class:cls || ''}, t || url.replace(/^https?:\/\/(www\.)?/,'').replace(/\/$/,''));

  // ---------- pictures ----------
  // A click path drawn like a row of buttons: Shopify admin › Settings › Domains. Used on any step with path:[...].
  function pathPic(path){
    return h('div',{class:'gpath', role:'img', 'aria-label':'Click path: '+path.join(', then ')},
      path.map((p, i) => [i ? h('span',{class:'gpath-arrow','aria-hidden':'true'},'›') : null, h('span',{class:'gpath-step'+(i === path.length-1 ? ' last' : '')}, p)]).flat().filter(Boolean));
  }
  // A small "this is the box" picture: a form with the field to fill highlighted.
  function formPic(title, rows){
    return h('div',{class:'gform', role:'img', 'aria-label':title+': '+rows.map(r => r[0]+(r[1] ? ' (fill this)' : '')).join(', ')},
      h('div',{class:'gform-title'}, title),
      rows.map(([label, hot, val]) => h('div',{class:'gform-row'+(hot ? ' hot' : '')}, h('span',{class:'gform-label'}, label), h('span',{class:'gform-box'}, val || ''), hot ? h('span',{class:'gform-tag'}, hot === true ? 'you fill this' : hot) : null)));
  }
  // A ChatGPT picture (art/guides/prompts.json) once its file is saved and listed; nothing until then.
  const artImg = (id, alt) => { const src = id && D.art(id); return src ? h('img',{class:'gart', src, alt:alt || '', loading:'lazy', onerror:e => e.target.remove()}) : null; };
  const pic = p => !p ? null : p.path ? pathPic(p.path) : p.form ? formPic(p.form, p.rows) : p.svg ? D.pictures[p.svg] && D.pictures[p.svg]() : null;

  // ---------- who is reading ----------
  // Part-timers and front desk are the "staff" level. Customers only see guides meant for them.
  const ROLES = [['staff','Part-timer / front desk'],['lead','Shift lead'],['manager','Manager'],['owner','Owner'],['customer','Customer']];
  const roleName = r => { const t = (ROLES.find(x => x[0] === r) || [r, r])[1]; return r !== 'customer' && A.tierName && r !== 'staff' ? A.tierName(r) || t : t; };
  let viewRole = null, viewFor = null; // the version picked on a guide page (and for which guide); null = my own level
  const myRole = () => viewRole || S().tier || 'staff';
  const partFor = (g, r) => { if (r === 'owner') return null; const own = g.roles && g.roles[r];
    if (own !== undefined) return own; const def = D.roles[g.group]; return def ? def[r] : null; };
  function yourPart(g, r){
    const t = partFor(g, r); if (!t) return null;
    return h('div',{class:'gpart'}, artImg(g.art && r === 'customer' ? g.art : 'role-' + (r === 'lead' ? 'manager' : r)),
      h('div',null, h('b',null, r === 'customer' ? 'For customers' : 'Your part ('+roleName(r)+')'), h('p',{class:'small'}, t)));
  }

  // ---------- progress: tick each step as you go (kept on this device), so a setup can be done in pieces ----------
  const P = () => { const s = S(); return s.guideDone = s.guideDone || {}; };
  const doneOf = id => P()[id] || (P()[id] = {});
  const stepCount = g => (g.steps || []).length + (g.more || []).reduce((n, m) => n + (m.steps || []).length, 0);
  const doneCount = g => Object.values(P()[g.id] || {}).filter(Boolean).length;
  function progressBar(g){
    const n = stepCount(g), d = Math.min(doneCount(g), n); if (!n) return null;
    const all = d === n;
    return h('div',{class:'gprog'+(all ? ' all' : ''), role:'status'},
      h('div',{class:'gprog-bar'}, h('span',{style:'width:'+Math.round(d / n * 100)+'%'})),
      h('span',{class:'small'}, all ? '🎉 All done. Nice work: that one is off your list for good.' : d ? d+' of '+n+' steps done. Pick up right where you left off.' : n+' short steps'+(g.min ? ', about '+g.min+' minutes' : '')+'. Tick each one as you go.'));
  }
  // Each step: a big tick box, the words, and a Copy button for anything you'd otherwise type out.
  function stepList(steps, g, base, compact){
    const done = g ? doneOf(g.id) : {};
    return h('ol',{class:'gsteps'+(compact ? ' compact' : '')}, steps.map((st, i) => {
      const k = (base || 's') + i, o = typeof st === 'string' ? {t:st} : st;
      const code = o.code ? (typeof o.code === 'function' ? o.code() : o.code) : null;
      const li = h('li',{class:done[k] ? 'done' : ''});
      const cb = g ? h('input',{type:'checkbox', class:'gtick', checked:!!done[k], 'aria-label':'Done: '+o.t}) : null;
      if (cb) cb.addEventListener('change', () => { done[k] = cb.checked; li.classList.toggle('done', cb.checked); A.save(true);
        const box = li.closest('.gbody-root'), bar = box && box.querySelector('.gprog'); if (bar) bar.replaceWith(progressBar(g));
        if (cb.checked && doneCount(g) === stepCount(g)) A.toast('🎉 '+g.name+': all done!'); });
      li.append(...[h('label',{class:'gstep'}, cb, h('span',null, o.t)),
        code ? h('div',{class:'gcode-row'}, h('code',{class:'gcode'}, code), h('button',{class:'btn quiet sm', type:'button', onclick:e => A.copy ? A.copy(code, e.target) : navigator.clipboard && navigator.clipboard.writeText(code)}, 'Copy')) : null,
        o.url && !compact ? ext(o.url) : null, compact ? null : pic(o)].filter(Boolean));
      // optional extras (learnkit.js): fill it in here, connect, show me, and a playtest note
      if (g && cb){ const tick = () => { if (!cb.checked){ cb.checked = true; cb.dispatchEvent(new Event('change')); } };
        const act = A.stepActions && A.stepActions('guide:'+g.id, k, tick); if (act) li.append(act);
        const nb = A.learnNoteBtn && A.learnNoteBtn('guide:'+g.id, g.name, k.replace(/^s/, '').replace(/^(\d+)$/, n => String(+n + 1)), o.t); if (nb) li.append(nb); }
      return li; }));
  }

  // ---------- one guide ----------
  function docChips(needs){
    return h('div',{class:'row gneeds'}, needs.map(k => { const d = G[k]; if (!d) return null;
      return h('a',{class:'chip', href:'#/guide/'+k, title:d.what}, (d.ic || '📄')+' '+(A.resaleSay ? A.resaleSay(d.short) : d.short)); }));
  }
  // the guide as plain text, for the "Ask about this" assistant
  function guideText(g){
    const st = o => typeof o === 'string' ? o : o.t;
    return [g.what, ...(g.fields || []).map(([f, w]) => 'The form asks for '+f+': '+w), 'Steps:', ...(g.steps || []).map((o, i) => (i+1)+'. '+st(o)),
      ...(g.more || []).map(m => m.t+': '+(m.steps || []).map(st).join(' ')+(m.p ? ' '+m.p : '')), ...(g.always || []).map(m => m.t+': '+m.p), ...(g.expect || []), g.keep || '', ...(g.unsure || []).map(x => 'Not confirmed: '+x)].filter(Boolean).join('\n'); }
  function body(g, opts){
    opts = opts || {};
    // fixp4 (p11): the S-211 is Wisconsin's: another state's store reads "resale certificate" (facts.js A.resaleFix)
    const wiForm = g.id === 's211' && A.taxState && !A.taxState().wi;
    if (A.resaleFix && !wiForm) g = A.resaleFix(g);
    const r = opts.role || myRole(), expert = level() === 'expert', fullBox = h('div',{class:'gbody'}), full = {append:(...xs) => fullBox.append(...xs.flat(9).filter(x => x != null && x !== false))};
    const out = h('div',{class:'gbody gbody-root'});
    if (wiForm){ const ts = A.taxState(), x = A.stateTaxHelp && ts.code ? A.stateTaxHelp(ts.code) : {};
      out.append(h('div',{class:'msg'}, 'This guide is for Wisconsin\'s form. ' + (ts.picked ? ts.label : 'Your state') + ' has its own resale certificate: get it from ' + (ts.picked ? ts.label + '\'s' : 'your state\'s') + ' tax department. ',
        x.site ? ext(x.site, (x.label || 'Your state') + '\'s tax department') : 'Or ask your accountant.')); }
    if (g.what && !expert) out.append(h('p',{class:'small'}, g.what));
    // fixp14 (p31): a guide can add one line from the store's own facts (online: the local delivery area, fee and driver)
    { const lv = g.live && g.live(); if (lv) out.append(h('p',{class:'msg small glive'}, lv)); }
    const part = expert && r !== 'customer' ? (partFor(g, r) ? h('p',{class:'small'}, h('b',null,'Your part: '), partFor(g, r)) : null) : yourPart(g, r);
    if (part) out.append(part);
    // fixp14: what the app does and doesn't do stays in sight at every help level and for every job (not in the fine print)
    (g.always || []).forEach(x => out.append(h('h3',null, x.t), h('p',{class:'small galways'}, x.p)));
    // the guide's comic still (sitcom-guides.js), on the guide's own page only
    const still = opts.page && A.sitcomAt ? A.sitcomAt('guide:'+g.id, 'now') : null; if (still) out.append(still);
    if (r === 'customer') return out; // customers see their part only
    // Simple steps (learnkit.js, optional), on the guide's own page
    const key = 'guide:'+g.id, sw = opts.page && A.learnSwitch && A.learnSwitch(key, () => A.route());
    if (sw) out.append(sw);
    if (sw && A.learnSimpleOn(key)){
      out.append(A.learnSimple(key, g.name, k => { doneOf(g.id)[k] = true; A.save(true); }), A.learnEnd(key, g.name, () => guideText(g)));
      return out; }
    // online form first; email only as the fallback (the store's rule for every vendor)
    const links = h('div',{class:'row'});
    if (g.apply) links.append(ext(g.apply.url, g.apply.t || 'Open the online sign-up form', 'btn sm'));
    if (g.site && !g.apply) links.append(ext(g.site.url, g.site.t || 'Open their site', 'btn sm'));
    if (g.email) links.append(h('a',{class:'btn quiet sm', href:'mailto:'+g.email.to}, (g.apply ? 'Only if the form fails: email ' : 'No online form: email ')+g.email.to));
    A.add(full, freshLine(g), progressBar(g));
    if (links.childNodes.length) full.append(links);
    // papers.js: each paper this vendor asks for, why this vendor asks, and (for the owner) a tick for what's on file
    const papers = g.needs && g.needs.length && A.papersPanel ? A.papersPanel(g) : null;
    if (papers) full.append(papers);
    else if (g.needs && g.needs.length) full.append(h('p',{class:'small'}, h('b',null,'Have these ready: ')), docChips(g.needs));
    const extra = expert ? h('div') : null, more = expert ? {append:(...xs) => extra.append(...xs.flat(9).filter(x => x != null && x !== false))} : full;
    if (g.fields && g.fields.length) full.append(h('h3',null,'Where each answer is'),
      h('table',{class:'tbl small gfields'}, h('thead',null, h('tr',null, h('th',null,'The box asks for'), h('th',null,'Where to find it'))),
        h('tbody',null, g.fields.map(([f, w]) => h('tr',null, h('td',null, f), h('td',null, w,
          /^Years in business/.test(f) && A.openShop && A.openShop.notSelling() ? h('div',{class:'muted'}, 'Not open yet: pick the lowest choice and write "new store, opening soon" where they let you.') : null))))));
    if (g.steps && g.steps.length) full.append(h('h3',null, expert ? 'Quick steps' : g.stepsTitle || 'Step by step'), stepList(g.steps, g, 's', expert));
    (g.more || []).forEach((m, j) => full.append(h('h3',null, m.t), m.steps ? stepList(m.steps, g, 'm'+j+'-', expert) : '', m.p && !expert ? h('p',{class:'small'}, m.p) : '', expert ? null : pic(m)));
    if (expert){ (g.steps || []).concat(...(g.more || []).map(m => m.steps || [])).forEach(st => { if (st && (st.path || st.form || st.svg)) more.append(h('p',{class:'small'}, st.t), pic(st)); });
      (g.more || []).forEach(m => { if (m.p) more.append(h('p',{class:'small'}, h('b',null, m.t+': '), m.p)); if (m.svg) more.append(pic(m)); }); }
    if (g.expect && g.expect.length) more.append(h('h3',null,'What to expect'), h('ul',{class:'small'}, g.expect.map(x => h('li',null, x))));
    if (g.keep) full.append(h('p',{class:'small msg'}, '🔒 '+g.keep));
    if (g.unsure && g.unsure.length) more.append(h('div',{class:'gunsure small'}, h('b',null,'Couldn\'t confirm (ask them): '), h('ul',null, g.unsure.map(x => h('li',null, x)))));
    if (extra && extra.childNodes.length) full.append(h('details',{class:'gfull'}, h('summary',{class:'small'}, 'Pictures, what to expect and the fine print'), extra));
    if (g.checked) full.append(h('p',{class:'small muted'}, 'Steps checked '+fmtChecked(g.checked)+' against ', ...(g.sources || []).map((u, i) => [i ? ', ' : '', ext(u)]).flat(), '. Sites change: if a button has moved, the steps above still tell you what it does.'));
    // the owner (and anyone with no part of their own) sees every step open; everyone else can still open them
    if (part && r !== 'owner') out.append(h('details',{class:'gfull'}, h('summary',{class:'small'}, 'The full steps (the owner does these)'), fullBox));
    else out.append(fullBox);
    if (opts.page && A.learnEnd) out.append(A.learnEnd(key, g.name, () => guideText(g)));
    if (!opts.page) out.append(h('p',{class:'small'}, h('a',{href:'#/guide/'+g.id},'Open this guide on its own page'), ' · ', h('a',{href:'#/vendorbasics'},'How vendor accounts work')));
    return out;
  }
  // Developer setup (API consoles, tokens, Supabase secrets, GitHub, Developer mode) is for whoever set up the app:
  // owners only, folded under its own heading (zv258, zv259 met Zoho and Supabase steps as owner and manager on Orders).
  const DEV = /Supabase|Verify JWT|Developer mode|GitHub|API Console|refresh token|_SECRET/i;
  const isDev = g => !!g && (g.dev || DEV.test(guideText(g)));
  const ownerNow = () => S().tier === 'owner';
  const devFold = (kids, what) => h('details',{class:'card devfold'}, h('summary',null, h('b',null,'For whoever set up the app'), h('span',{class:'small muted'},' · '+(what || 'technical steps, owner only'))), kids);
  A.devFold = devFold; A.isDevGuide = id => isDev(G[id]);
  // Jan 1 2027 (k04, k08, k09, k12): which guides suit this kind of business (types), and the Wisconsin permit papers by state.
  // types: the kinds it's for; a game shop gets the game vendors too. A Wisconsin-only paper shows in Wisconsin.
  const inWI = () => !(A.taxState && !A.taxState().wi);
  const fits = g => { const t = A.site ? A.site().type : 'bookstore';
    return t === 'bookstore' || ((!g.types || g.types.includes(t) || (t === 'games' && g.group === 'games')) && A.suits(g)); };
  const PERMIT = () => { const ts = A.taxState ? A.taxState() : {}, x = A.stateTaxHelp && ts.code ? A.stateTaxHelp(ts.code) : {}, url = x.site ? (/^https?:/.test(x.site) ? x.site : 'https://'+x.site) : '';
    return {name:'Seller\'s permit (your state'+(ts.picked && x.label ? ': '+x.label : '')+')', apply:url ? {url, t:'Your state\'s tax site'} : null,
      fields:[['Seller\'s permit number / sales tax number / state tax ID','The permit your state sent you, or your account on your state\'s tax site.'], ['State of issue','Your state']],
      steps:[url ? {t:'Open your state\'s tax site and look for "register a business" or "sales tax permit":', url} : 'Pick your state in Settings > Business details, then open its tax site and look for "register a business" or "sales tax permit".',
        'Have your EIN ready. Your state says what it costs and how long it takes.', 'Keep the permit number. Ask if your state wants the permit posted where customers can see it.', 'Type its number into Settings > Business details.'],
      more:null, sources:url ? [url] : [], tags:'sales tax license permit'}; };
  const say = t => A.plainLine && typeof t === 'string' && !A.words().isBook ? A.plainLine(t.replace('(comics distributors, Faire, some publishers)', '(Faire, some distributors)').replace('Comics distributors and some vendors', 'Some vendors')) : t;
  // a whole guide in this kind's words; addresses, matching words and keys stay as they are
  const KEEP = ['id','group','match','url','to','tags','checked','sources','art','ic','svg','types','href','form'];
  const sayAll = x => typeof x === 'string' ? (/^(https?:|#|mailto:)/.test(x) ? x : say(x)) : Array.isArray(x) ? x.map(sayAll)
    : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, KEEP.includes(k) ? y : sayAll(y)])) : x;
  const local = g => { if (!g) return g; const x = g.id === 'permit' && !inWI() ? Object.assign({}, g, PERMIT()) : g; return A.words().isBook ? x : sayAll(x); };
  // the S-211 page itself already tells another state's store it is Wisconsin's (A.resaleFix); the list leaves it out
  A.guideFits = g => fits(g) && !(g.id === 's211' && !inWI());
  A.guideName = g => say(local(g).name);
  // (a guide another screen asks for that isn't this kind's comes back empty, so nothing is shown there)
  A.guide = (id, label) => { const g = local(G[id]); if (!g) return null; if (!fits(g)) return document.createDocumentFragment(); viewRole = null;
    const box = h('details',{class:'card gbox'}, h('summary',null, h('b',null, label || 'Where to find this info'), h('span',{class:'small muted'}, ' · '+say(g.name))), body(g));
    if (!isDev(g)) return box;
    return ownerNow() ? devFold(box, (label || 'Where to find this info')+' (technical steps, owner only)') : null; };
  A.guideFor = name => { const n = String(name || '').toLowerCase(); if (!n) return null;
    const g = Object.values(G).find(x => x.match && new RegExp(x.match, 'i').test(n)); return g && A.guideFits(g) ? A.guide(g.id, 'How to open this account') : null; };
  A.guideData = D;
  A.guideProgress = id => G[id] ? {done:Math.min(doneCount(G[id]), stepCount(G[id])), total:stepCount(G[id])} : null; // for ramp plans and checklists

  // ---------- the list of every guide ----------
  const GROUPS = [['customers','Helping customers'],['docs','Papers every vendor asks for'],['books','Book vendors'],['games','Game and hobby vendors (D&D, Warhammer, dice)'],['retail','Retail vendors and marketplaces'],['connect','Connect the app to your services']];
  const chipFor = g => { const n = stepCount(g), d = doneCount(g); return !n || !d ? null : d >= n ? h('span',{class:'chip calm'},' ✓ Done') : h('span',{class:'chip amber'},' '+d+' of '+n); };
  function listView(v){
    viewRole = null;
    v.append(head('How-to', 'How-to guides', 'Every vendor and every connection, step by step: where each answer is, what papers to have ready, and what to expect. Each guide starts with your part for your job ('+roleName(myRole())+').'));
    const cast = level() === 'new' && artImg('cast', 'Walt, Sam and June, the people in these guides'); if (cast) v.append(cast);
    const notes = R().filter(x => !x.done);
    if (notes.length && S().tier === 'owner') v.append(h('div',{class:'card'}, h('h2',null,'📝 Staff say these look different now'),
      h('p',{class:'small muted'},'The monthly check re-verifies every guide against the live sites. These notes help it find what moved. Tick one off when it is fixed.'),
      h('div',{class:'list'}, notes.map(x => { const g = G[x.id]; return h('div',{class:'item'}, h('a',{href:'#/guide/'+x.id}, g ? g.name : x.id), h('div',{class:'small'}, (x.note || '(no details)')+' · '+x.at+(x.by ? ' · '+x.by : '')),
        h('button',{class:'btn quiet sm', type:'button', onclick:e => { x.done = true; A.save(true); e.target.closest('.item').remove(); }}, 'Fixed')); }))));
    v.append(h('a',{class:'card', href:'#/vendorbasics', style:'display:block;text-decoration:none;color:inherit'},
      h('h2',null,'🤝 How vendor accounts work'), h('p',{class:'small'}, 'The basics in plain words: applications, prepay or terms, references, resale certificates, who sells what, discounts, returns and co-op. Read this first.')));
    const q = h('input',{type:'search', placeholder:'Search guides (Faire, resale, Twilio…)', 'aria-label':'Search guides'});
    const box = h('div',{class:'grid'});
    const draw = () => { const t = q.value.trim().toLowerCase(); box.replaceChildren();
      GROUPS.forEach(([k, title]) => {
        const list = Object.values(G).filter(g => g.group === k && (ownerNow() || !isDev(g)) && A.guideFits(g)).map(local).filter(g =>
          (!t || (g.name+' '+(g.what||'')+' '+(g.tags||'')).toLowerCase().includes(t)));
        if (!list.length) return;
        box.append(h('div',{class:'card'}, artImg('group-'+k), h('h2',null, title), h('div',{class:'list'}, list.map(g => h('a',{class:'item', href:'#/guide/'+g.id, style:'display:block;text-decoration:none;color:inherit'},
          h('b',null, (g.ic || '📄')+' '+say(g.name)), chipFor(g), g.what ? h('div',{class:'small muted'}, say(g.what)) : null)))));
      });
      if (!box.childNodes.length) box.append(h('p',{class:'muted'},'No guide matches. Try another word.')); };
    const started = Object.values(G).filter(A.guideFits).filter(g => { const d = doneCount(g); return d && d < stepCount(g); });
    if (started.length) v.append(h('div',{class:'card'}, h('h2',null,'Pick up where you left off'), h('div',{class:'list'}, started.map(g => h('a',{class:'item', href:'#/guide/'+g.id, style:'display:block;text-decoration:none;color:inherit'}, h('b',null,(g.ic || '📄')+' '+g.name), chipFor(g))))));
    q.addEventListener('input', draw); v.append(q, box); draw();
  }
  function pageView(v){
    const g = local(G[A.param()]);
    v.append(h('a',{class:'small', href:'#/guides'},'← All how-to guides'));
    if (!g){ v.append(h('div',{class:'card'},'That guide was not found.')); return; }
    v.append(head('How-to', (g.ic || '📄')+' '+g.name, ''));
    if (isDev(g) && !ownerNow()){ v.append(h('div',{class:'card'}, h('p',null,'The owner, or whoever set up the app, does this one. Nothing to do here for your job.'))); return; }
    // Show the version for another job: handy for training someone, or reading what a customer is told.
    if (viewFor !== g.id){ viewRole = null; viewFor = g.id; } // a new guide opens in my own version
    const roles = ROLES.filter(([r]) => r === 'owner' || r === 'customer' ? (r === 'owner' || partFor(g, r)) : partFor(g, r) || r === S().tier);
    const sel = h('select',{'aria-label':'Show the version for'}, roles.map(([r]) => h('option',{value:r, selected:r === myRole()}, roleName(r))));
    sel.addEventListener('change', () => { viewRole = sel.value; draw(); });
    const card = h('div',{class:'card'});
    const draw = () => card.replaceChildren(body(g, {page:true, role:myRole()}));
    const sw = h('span'), drawSw = () => sw.replaceChildren(...[levelSwitch(() => { drawSw(); draw(); })].filter(Boolean)); drawSw();
    v.append(h('div',{class:'row'}, h('label',{class:'row small'}, 'Show the version for ', sel), sw), card); draw();
  }

  // ---------- how vendor accounts work ----------
  function basicsView(v){
    // k04, k08, k12: other kinds read each part's plain version (other:{...} in guides-data.js) without the publisher parts
    const isBook = A.words().isBook, parts = D.basics.filter(s => A.suits(s)).map(s => isBook ? s : Object.assign({}, s, {books:null}, s.other || {})).map(s => isBook || !s.table ? s
      : Object.assign({}, s, {table:s.table.filter((r, i) => i === 0 || /Faire/.test(r[0]) || (A.suits({only:['games']}) && /Games|games/.test(r[0])))}));
    v.append(head('How-to', 'How vendor accounts work', isBook ? 'Buying wholesale in plain words, for new owners and new staff. General to any shop, with bookstore notes where books work differently. New on the counter? Read the "At the counter" line in each part.'
      : 'Buying wholesale in plain words, for owners and managers.'));
    const top = artImg('basics', 'June explains how vendors work to Walt'); if (top) v.append(top);
    const toc = h('ol',{class:'small'}, parts.map((s, i) => h('li',null, h('a',{href:'#/vendorbasics', onclick:e => { e.preventDefault(); const el = document.getElementById('vb'+i); if (el){ el.open = true; el.scrollIntoView({behavior:'smooth'}); } }}, s.t))));
    v.append(h('div',{class:'card'}, h('h2',null,'In this guide'), toc));
    parts.forEach((s, i) => {
      const d = h('details',{class:'card gbox', id:'vb'+i, open:i === 0},
        h('summary',null, h('b',null, (s.ic || '•')+' '+s.t)),
        artImg(s.art), ...(s.p || []).map(x => h('p',{class:'small'}, inWI() ? x : x.replace(' (Wisconsin: S-211)', ''))), pic(s),
        s.counter ? h('p',{class:'small gpart-line'}, h('b',null,'🛎️ At the counter: '), s.counter) : null,
        s.list ? h('ul',{class:'small'}, s.list.map(x => h('li',null, x))) : null,
        s.table ? h('div',{style:'overflow-x:auto'}, h('table',{class:'tbl small'}, h('thead',null, h('tr',null, s.table[0].map(c => h('th',null,c)))), h('tbody',null, s.table.slice(1).map(r => h('tr',null, r.map(c => h('td',null,c))))))) : null,
        s.books ? h('p',{class:'small gbook'}, h('b',null,'📚 Bookstores: '), s.books) : null,
        s.app ? h('p',{class:'small'}, h('b',null,'In this app: '), s.app) : null,
        s.guides ? docChips(s.guides) : null);
      v.append(d);
    });
    v.append(h('p',{class:'small muted'}, 'Written '+fmtChecked(D.basicsChecked)+'. Discounts, terms and minimums differ by vendor and change; the vendor\'s own paperwork wins. This is general business information, not legal or tax advice.'));
  }

  A.register({id:'guides', name:'How-to guides', what:'Step-by-step guides for every vendor account and every connection (where each answer is, papers to have ready, what to expect), and how vendor accounts work in plain words.', tiers:['staff','lead','manager','owner'],
    views:{guides:{t:'How-to guides', ic:'🧭', render:listView, area:'stock', group:'Vendors'},
           vendorbasics:{t:'How vendor accounts work', ic:'🤝', render:basicsView, area:'stock', group:'Vendors'},
           guide:{t:'How-to guide', ic:'🧭', render:pageView, hidden:true, area:'stock'}}});
})();
