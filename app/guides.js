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
  function stepList(steps, g, base){
    const done = g ? doneOf(g.id) : {};
    return h('ol',{class:'gsteps'}, steps.map((st, i) => {
      const k = (base || 's') + i, o = typeof st === 'string' ? {t:st} : st;
      const code = o.code ? (typeof o.code === 'function' ? o.code() : o.code) : null;
      const li = h('li',{class:done[k] ? 'done' : ''});
      const cb = g ? h('input',{type:'checkbox', class:'gtick', checked:!!done[k], 'aria-label':'Done: '+o.t}) : null;
      if (cb) cb.addEventListener('change', () => { done[k] = cb.checked; li.classList.toggle('done', cb.checked); A.save(true);
        const box = li.closest('.gbody-root'), bar = box && box.querySelector('.gprog'); if (bar) bar.replaceWith(progressBar(g));
        if (cb.checked && doneCount(g) === stepCount(g)) A.toast('🎉 '+g.name+': all done!'); });
      li.append(...[h('label',{class:'gstep'}, cb, h('span',null, o.t)),
        code ? h('div',{class:'gcode-row'}, h('code',{class:'gcode'}, code), h('button',{class:'btn quiet sm', type:'button', onclick:e => A.copy ? A.copy(code, e.target) : navigator.clipboard && navigator.clipboard.writeText(code)}, 'Copy')) : null,
        o.url ? ext(o.url) : null, pic(o)].filter(Boolean));
      return li; }));
  }

  // ---------- one guide ----------
  function docChips(needs){
    return h('div',{class:'row gneeds'}, needs.map(k => { const d = G[k]; if (!d) return null;
      return h('a',{class:'chip', href:'#/guide/'+k, title:d.what}, (d.ic || '📄')+' '+d.short); }));
  }
  function body(g, opts){
    opts = opts || {};
    const r = opts.role || myRole(), fullBox = h('div',{class:'gbody'}), full = {append:(...xs) => fullBox.append(...xs.flat(9).filter(x => x != null && x !== false))};
    const out = h('div',{class:'gbody gbody-root'});
    if (g.what) out.append(h('p',{class:'small'}, g.what));
    const part = yourPart(g, r);
    if (part) out.append(part);
    if (r === 'customer') return out; // customers see their part only
    // online form first; email only as the fallback (the store's rule for every vendor)
    const links = h('div',{class:'row'});
    if (g.apply) links.append(ext(g.apply.url, g.apply.t || 'Open the online sign-up form', 'btn sm'));
    if (g.site && !g.apply) links.append(ext(g.site.url, g.site.t || 'Open their site', 'btn sm'));
    if (g.email) links.append(h('a',{class:'btn quiet sm', href:'mailto:'+g.email.to}, (g.apply ? 'Only if the form fails: email ' : 'No online form: email ')+g.email.to));
    full.append(progressBar(g));
    if (links.childNodes.length) full.append(links);
    if (g.needs && g.needs.length) full.append(h('p',{class:'small'}, h('b',null,'Have these ready: ')), docChips(g.needs));
    if (g.fields && g.fields.length) full.append(h('h3',null,'Where each answer is'),
      h('table',{class:'tbl small gfields'}, h('thead',null, h('tr',null, h('th',null,'The box asks for'), h('th',null,'Where to find it'))),
        h('tbody',null, g.fields.map(([f, w]) => h('tr',null, h('td',null, f), h('td',null, w))))));
    if (g.steps && g.steps.length) full.append(h('h3',null, g.stepsTitle || 'Step by step'), stepList(g.steps, g, 's'));
    (g.more || []).forEach((m, j) => full.append(h('h3',null, m.t), m.steps ? stepList(m.steps, g, 'm'+j+'-') : null, m.p ? h('p',{class:'small'}, m.p) : null, pic(m)));
    if (g.expect && g.expect.length) full.append(h('h3',null,'What to expect'), h('ul',{class:'small'}, g.expect.map(x => h('li',null, x))));
    if (g.keep) full.append(h('p',{class:'small msg'}, '🔒 '+g.keep));
    if (g.unsure && g.unsure.length) full.append(h('div',{class:'gunsure small'}, h('b',null,'Couldn\'t confirm (ask them): '), h('ul',null, g.unsure.map(x => h('li',null, x)))));
    if (g.checked) full.append(h('p',{class:'small muted'}, 'Steps checked '+fmtChecked(g.checked)+' against ', ...(g.sources || []).map((u, i) => [i ? ', ' : '', ext(u)]).flat(), '. Sites change: if a button has moved, the steps above still tell you what it does.'));
    // the owner (and anyone with no part of their own) sees every step open; everyone else can still open them
    if (part && r !== 'owner') out.append(h('details',{class:'gfull'}, h('summary',{class:'small'}, 'The full steps (the owner does these)'), fullBox));
    else out.append(fullBox);
    if (!opts.page) out.append(h('p',{class:'small'}, h('a',{href:'#/guide/'+g.id},'Open this guide on its own page'), ' · ', h('a',{href:'#/vendorbasics'},'How vendor accounts work')));
    return out;
  }
  A.guide = (id, label) => { const g = G[id]; if (!g) return null; viewRole = null;
    return h('details',{class:'card gbox'}, h('summary',null, h('b',null, label || 'Where to find this info'), h('span',{class:'small muted'}, ' · '+g.name)), body(g)); };
  A.guideFor = name => { const n = String(name || '').toLowerCase(); if (!n) return null;
    const g = Object.values(G).find(x => x.match && new RegExp(x.match, 'i').test(n)); return g ? A.guide(g.id, 'How to open this account') : null; };
  A.guideData = D;
  A.guideProgress = id => G[id] ? {done:Math.min(doneCount(G[id]), stepCount(G[id])), total:stepCount(G[id])} : null; // for ramp plans and checklists

  // ---------- the list of every guide ----------
  const GROUPS = [['customers','Helping customers'],['docs','Papers every vendor asks for'],['books','Book vendors'],['retail','Retail vendors and marketplaces'],['connect','Connect the app to your services']];
  const chipFor = g => { const n = stepCount(g), d = doneCount(g); return !n || !d ? null : d >= n ? h('span',{class:'chip calm'},' ✓ Done') : h('span',{class:'chip amber'},' '+d+' of '+n); };
  function listView(v){
    viewRole = null;
    v.append(head('How-to', 'How-to guides', 'Every vendor and every connection, step by step: where each answer is, what papers to have ready, and what to expect. Each guide starts with your part for your job ('+roleName(myRole())+').'));
    const cast = artImg('cast', 'Walt, Sam and June, the people in these guides'); if (cast) v.append(cast);
    v.append(h('a',{class:'card', href:'#/vendorbasics', style:'display:block;text-decoration:none;color:inherit'},
      h('h2',null,'🤝 How vendor accounts work'), h('p',{class:'small'}, 'The basics in plain words: applications, prepay or terms, references, resale certificates, who sells what, discounts, returns and co-op. Read this first.')));
    const q = h('input',{type:'search', placeholder:'Search guides (Faire, resale, Twilio…)', 'aria-label':'Search guides'});
    const box = h('div',{class:'grid'});
    const isBook = A.site && A.site().type === 'bookstore';
    const draw = () => { const t = q.value.trim().toLowerCase(); box.replaceChildren();
      GROUPS.forEach(([k, title]) => {
        const list = Object.values(G).filter(g => g.group === k && (!g.types || !A.site || g.types.includes(A.site().type) || isBook)
          && (!t || (g.name+' '+(g.what||'')+' '+(g.tags||'')).toLowerCase().includes(t)));
        if (!list.length) return;
        box.append(h('div',{class:'card'}, artImg('group-'+k), h('h2',null, title), h('div',{class:'list'}, list.map(g => h('a',{class:'item', href:'#/guide/'+g.id, style:'display:block;text-decoration:none;color:inherit'},
          h('b',null, (g.ic || '📄')+' '+g.name), chipFor(g), g.what ? h('div',{class:'small muted'}, g.what) : null)))));
      });
      if (!box.childNodes.length) box.append(h('p',{class:'muted'},'No guide matches. Try another word.')); };
    const started = Object.values(G).filter(g => { const d = doneCount(g); return d && d < stepCount(g); });
    if (started.length) v.append(h('div',{class:'card'}, h('h2',null,'Pick up where you left off'), h('div',{class:'list'}, started.map(g => h('a',{class:'item', href:'#/guide/'+g.id, style:'display:block;text-decoration:none;color:inherit'}, h('b',null,(g.ic || '📄')+' '+g.name), chipFor(g))))));
    q.addEventListener('input', draw); v.append(q, box); draw();
  }
  function pageView(v){
    const g = G[A.param()];
    v.append(h('a',{class:'small', href:'#/guides'},'← All how-to guides'));
    if (!g){ v.append(h('div',{class:'card'},'That guide was not found.')); return; }
    v.append(head('How-to', (g.ic || '📄')+' '+g.name, ''));
    // Show the version for another job: handy for training someone, or reading what a customer is told.
    if (viewFor !== g.id){ viewRole = null; viewFor = g.id; } // a new guide opens in my own version
    const roles = ROLES.filter(([r]) => r === 'owner' || r === 'customer' ? (r === 'owner' || partFor(g, r)) : partFor(g, r) || r === S().tier);
    const sel = h('select',{'aria-label':'Show the version for'}, roles.map(([r]) => h('option',{value:r, selected:r === myRole()}, roleName(r))));
    sel.addEventListener('change', () => { viewRole = sel.value; draw(); });
    const card = h('div',{class:'card'});
    const draw = () => card.replaceChildren(body(g, {page:true, role:myRole()}));
    v.append(h('label',{class:'row small'}, 'Show the version for ', sel), card); draw();
  }

  // ---------- how vendor accounts work ----------
  function basicsView(v){
    v.append(head('How-to', 'How vendor accounts work', 'Buying wholesale in plain words, for new owners and new staff. General to any shop, with bookstore notes where books work differently. New on the counter? Read the "At the counter" line in each part.'));
    const top = artImg('basics', 'June explains how vendors work to Walt'); if (top) v.append(top);
    const toc = h('ol',{class:'small'}, D.basics.map((s, i) => h('li',null, h('a',{href:'#/vendorbasics', onclick:e => { e.preventDefault(); const el = document.getElementById('vb'+i); if (el){ el.open = true; el.scrollIntoView({behavior:'smooth'}); } }}, s.t))));
    v.append(h('div',{class:'card'}, h('h2',null,'In this guide'), toc));
    D.basics.forEach((s, i) => {
      const d = h('details',{class:'card gbox', id:'vb'+i, open:i === 0},
        h('summary',null, h('b',null, (s.ic || '•')+' '+s.t)),
        artImg(s.art), ...(s.p || []).map(x => h('p',{class:'small'}, x)), pic(s),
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
