// Paper asks (OWNER ONLY), #/asks: the cast asks for the business forms one at a time, like a scene in a visual novel, and
// you fill each one in right there. Christian, Dec 22 2026: "they're helping you, you're in the business with them."
//   #/asks         the next form nobody has handed over yet        #/asks/<id>   one ask from asks-data.js
//   A.askCard()    Today: one small card, one ask ("Margot has a form for you"). Never pops up over your work.
// Nothing new is stored: papers go to the Business papers kit (papers.js) and typed details to Business details (bizinfo.js),
// so anything already there is never asked for again. Only "ask me later" dates are kept here (S.asks).
(function(){
  const A = window.SSApp, ASKS = window.SSAsks, P = window.SSPapers; if (!A || !ASKS || !P || !A.papers || !A.bizDetails) return;
  const {h, toast, emote} = A;
  const S = () => A.state();
  const NAMES = {walt:'Walt', sam:'Sam', june:'June', margot:'Margot', augustus:'Augustus', roscoe:'Roscoe'};
  const today = () => A.isoDay(new Date());
  const ST = () => { const s = S(); s.asks = s.asks || {}; s.asks.later = s.asks.later || {}; return s.asks; };
  const byId = id => ASKS.find(a => a.id === id);
  const paper = a => P.byId[a.id];
  const title = a => a.t || paper(a).name;

  // ---------- what's done ----------
  let det = {}, ready = false, err = '';
  async function load(){
    const [d] = await Promise.all([A.bizDetails.get().catch(e => { err = e.message || String(e); return {}; }), A.papers.load()]);
    det = d || {}; err = err || A.papers.error(); ready = true;
  }
  const missing = a => (a.fields || []).filter(([k]) => !String(det[k] == null ? '' : det[k]).trim());
  const applies = a => !paper(a) || A.papers.wanted(paper(a));
  const list = () => ASKS.filter(applies);
  // A paper is handed over once it's on file, kept on paper, or marked not needed. Details, once every box is filled.
  const done = a => paper(a) ? A.papers.status(a.id) !== 'missing' : !missing(a).length;
  const waiting = a => (ST().later[a.id] || '') > today();
  const next = after => { const open = list().filter(a => !done(a) && a.id !== after); return open.find(a => !waiting(a)) || null; };
  const count = () => { const l = list(); return {n:l.filter(done).length, of:l.length}; };
  function later(a, days){ ST().later[a.id] = A.addDays(today(), days); A.save(true); }

  // ---------- the person asking ----------
  // Margot has full pictures (art/cast, drawn from the locked sheet). The others use their emotes until theirs are drawn.
  const FIGURES = {margot:{ask:'margot-ask', thanks:'margot-thanks'}};
  function figure(who, mood, pose){
    const f = FIGURES[who]; if (!f) return h('div',{class:'askfig bust'}, emote(who, mood, 192));
    return h('div',{class:'askfig'}, h('img',{src:'art/cast/' + f[pose] + '.webp', alt:'', width:'720', height:'720', decoding:'async',
      onerror:e => { const fig = e.target.parentNode; fig.className = 'askfig bust'; fig.replaceChildren(emote(who, mood, 192)); }}));
  }
  function stage(a, o){
    const c = count();
    return h('section',{class:'askstage', style:'background-image:url("art/sets/set-' + a.set + '.webp")', 'aria-label':NAMES[a.who] + ' asks: ' + title(a)},
      figure(a.who, o.mood, o.pose),
      h('div',{class:'askbox'}, h('span',{class:'askwho'}, NAMES[a.who]), h('span',{class:'askcount'}, c.n + ' of ' + c.of + ' done'),
        h('p',{class:'askline', tabindex:'-1'}, o.line), ...[].concat(o.body || [])));
  }

  // ---------- one ask ----------
  function form(a, finish, redraw){
    const p = paper(a), out = [], boxes = missing(a).map(([k, label, ph, attrs]) => {
      const i = h('input',Object.assign({type:'text', name:k, placeholder:ph || '', maxlength:'120'}, attrs || {})); i.dataset.label = label; return i; });
    out.push(h('p',{class:'askwhy'}, a.why));
    boxes.forEach(i => out.push(h('label',{class:'f'}, i.dataset.label, i)));
    if (a.fields && p && !boxes.length) out.push(h('p',{class:'small'}, '✓ The number is already in your Business details.'));
    // Saves only what was typed. Boxes that already hold something are never shown, so nothing gets overwritten.
    const saveBoxes = async need => {
      const v = {}; for (const i of boxes){ const x = i.value.trim(); if (x) v[i.name] = x; }
      const bad = A.bizDetails.problem(v); if (bad){ toast(bad); return false; }
      if (!Object.keys(v).length){ if (need){ toast('Fill in at least one box, or tap "Ask me later".'); if (boxes[0]) boxes[0].focus(); } return !need; }
      try { await A.bizDetails.save(v); } catch(e){ toast(e.message || String(e)); return false; }
      Object.assign(det, v); boxes.forEach(i => { if (v[i.name]) i.value = v[i.name]; }); return true;
    };
    const busy = fn => async e => { const b = e && e.currentTarget && e.currentTarget.tagName === 'BUTTON' ? e.currentTarget : null; if (b) b.disabled = true; try { await fn(); } finally { if (b) b.disabled = false; } };

    if (!p){
      out.push(h('div',{class:'askact'}, h('button',{type:'button', class:'btn', onclick:busy(async () => { if (!await saveBoxes(true)) return;
        if (missing(a).length){ toast('Saved. Here\'s what\'s left.'); redraw(); } else finish(); })}, 'Here you go'), laterBtn(a)));
      out.push(skipNote(a)); return out;
    }
    const vendor = p.per === 'vendor' ? h('input',{type:'text', placeholder:'For example: Faire', maxlength:'80'}) : null;
    const exp = p.expires ? h('input',{type:'date'}) : null;
    if (vendor) out.push(h('label',{class:'f'}, 'Which vendor?', vendor));
    if (exp) out.push(h('label',{class:'f'}, 'Runs out on (if it does)', exp));
    const hand = async (files, status) => {
      const row = {}; if (vendor && status !== 'skip'){ row.vendor = vendor.value.trim(); if (!row.vendor){ toast('Type the vendor\'s name first.'); vendor.focus(); return; } }
      if (exp && exp.value) row.expires = exp.value;
      if (!await saveBoxes(false)) return;
      let ok = 0; for (const f of files || [null]) if (await A.papers.add(Object.assign({paper:a.id, status}, row), f)) ok++;
      if (ok) finish(status);
    };
    const pick = h('input',{type:'file', accept:p.kind === 'photo' ? 'image/*' : 'application/pdf,image/*', multiple:p.kind === 'photo', class:'hide', 'aria-label':'Choose a file', onchange:e => { if (e.target.files.length) hand([...e.target.files], 'file'); }});
    const cam = h('input',{type:'file', accept:'image/*', capture:'environment', class:'hide', 'aria-label':'Take a picture', onchange:e => { if (e.target.files.length) hand([...e.target.files], 'file'); }});
    if (p.kind === 'sign') out.push(A.papers.signPad(f => hand([f], 'file')));
    out.push(h('div',{class:'askact'},
      h('button',{type:'button', class:p.kind === 'sign' ? 'btn ghost' : 'btn', onclick:() => pick.click()}, p.kind === 'photo' ? 'Choose photos' : p.kind === 'sign' ? 'Use a photo of it' : 'Hand over a PDF or photo'),
      h('button',{type:'button', class:'btn ghost', onclick:() => cam.click()}, '📷 Take a picture')), pick, cam,
      h('div',{class:'askact'},
        h('button',{type:'button', class:'linkbtn', onclick:busy(() => hand(null, 'paper'))}, 'I keep it on paper'),
        h('button',{type:'button', class:'linkbtn', onclick:busy(() => hand(null, 'skip'))}, 'Don\'t need it'), laterBtn(a)));
    out.push(h('details',{class:'askhow'}, h('summary',null, 'I don\'t have it. Where do I get it?'), h('p',null, p.get),
      h('div',{class:'row'}, ...(p.links || []).map(([t, u]) => h('a',{class:'small', href:u, target:'_blank', rel:'noopener'}, t)), p.guide && A.guideLink ? A.guideLink(p.guide, 'Step by step') : null)));
    if (p.keep) out.push(h('p',{class:'small'}, '🔒 ' + p.keep));
    out.push(skipNote(a)); return out;
  }
  const skipNote = a => h('p',{class:'askskip small'}, h('b',null, 'When to skip it: '), a.skip);
  let show = null;
  const laterBtn = a => h('button',{type:'button', class:'linkbtn', onclick:() => { later(a, 3); toast('No rush. ' + NAMES[a.who] + ' will ask again in a few days.'); show(next(a.id), 'ask'); }}, 'Ask me later');

  function everything(cur){
    return h('details',{class:'card askall'}, h('summary',null, h('b',null, 'Everything we\'re gathering')),
      h('ul',null, list().map(a => h('li',null, h('a',{href:'#/asks/' + a.id, 'aria-current':a === cur ? 'true' : null, onclick:e => { e.preventDefault(); show(a, 'ask'); }},
        h('span',{class:'chip ' + (done(a) ? 'calm' : 'grey')}, done(a) ? '✓ Done' : waiting(a) ? 'Later' : 'To do'), ' ' + title(a)), h('span',{class:'small muted'}, ' ' + NAMES[a.who])))),
      h('label',{class:'checkrow'}, h('input',{type:'checkbox', checked:S().papersPrepay !== false, onchange:e => { S().papersPrepay = e.target.checked; A.save(true); show(next(), 'ask'); }}), 'I pay vendors up front (leaves out the credit forms)'),
      h('p',{class:'small'}, h('a',{href:'#/papers'}, 'Open Business papers'), ' · ', h('a',{href:'#/bizinfo'}, 'Open Business details')));
  }

  async function view(v){
    if (!A.papers.mine()){ v.append(A.needLevel('owner','The paperwork')); return; }
    const box = h('div',{class:'askview'}, h('p',{class:'muted'}, 'Getting your file…'));
    v.append(h('div',{class:'head'}, h('span',{class:'eyebrow'}, 'Owner only'), h('h1',null, 'The paperwork, together')), box);
    err = ''; await load(); if (!box.isConnected) return;
    show = (a, step, status) => {
      const redraw = () => show(a, 'ask'), out = [];
      if (err) out.push(h('div',{class:'card'}, h('p',null, 'Some of this can\'t be saved yet: ' + A.plain(err)), A.sqlLinks ? A.sqlLinks('papers.sql') : null));
      if (!a){
        const c = count(), all = c.n === c.of, m = byId('d-name');
        out.push(stage(m, {mood:all ? 'celebrating' : 'happy', pose:'thanks', line:all ? 'That\'s the whole file. You did that. Any vendor form from here on is a few minutes.' : 'That\'s plenty for now. I\'ll have the rest ready when you are.',
          body:h('div',{class:'askact'}, h('a',{class:'btn', href:all ? '#/vendors' : '#/home'}, all ? 'Pick a vendor to apply to' : 'Back to Today'), all ? h('a',{class:'btn ghost', href:'#/home'}, 'Back to Today') : null)}));
      } else if (step === 'thanks'){
        const n = next(a.id), skipped = status === 'skip';
        out.push(stage(a, {mood:skipped ? 'happy' : a.thanks.mood, pose:'thanks', line:skipped ? 'Fair enough. One less thing to carry.' : a.thanks.text,
          body:h('div',{class:'askact'}, h('button',{type:'button', class:'btn', onclick:() => show(n, 'ask')}, n ? 'What\'s next?' : 'Is that everything?'), n ? h('a',{class:'btn ghost', href:'#/home'}, 'That\'s enough for today') : null)}));
      } else if (done(a)){
        out.push(stage(a, {mood:'happy', pose:'thanks', line:'I already have this one from you. Thank you.',
          body:h('div',{class:'askact'}, h('button',{type:'button', class:'btn', onclick:() => show(next(), 'ask')}, 'What else do you need?'), h('a',{class:'btn ghost', href:paper(a) ? '#/papers/' + a.id : '#/bizinfo'}, 'Look at it or change it'))}));
      } else out.push(stage(a, {mood:a.mood, pose:'ask', line:a.hi, body:form(a, st => { delete ST().later[a.id]; A.save(true); show(a, 'thanks', st); }, redraw)}));
      out.push(everything(a)); box.replaceChildren(...out);
      const l = box.querySelector('.askline'); if (l && shown) l.focus({preventScroll:true}); // read out the new line, not the first one
      if (shown) box.scrollIntoView({block:'start'}); shown = true;
    };
    let shown = false;
    const want = byId(A.param ? A.param() : '');
    show(want && applies(want) ? want : next(), 'ask');
  }

  // ---------- Today ----------
  A.askCard = () => {
    if (!A.papers.mine() || ST().off || (ST().quiet || '') >= today()) return null;
    const slot = h('div',{class:'askslot'});
    load().then(() => {
      const a = next(); if (!a || err || !slot.isConnected) return;
      const hush = (fn, say) => () => { fn(); A.save(true); slot.remove(); toast(say); };
      slot.append(h('div',{class:'card askcard'}, emote(a.who, a.mood, 72),
        h('div',null, h('b',null, NAMES[a.who] + (paper(a) ? ' has a form for you' : ' has a question for you')), h('p',null, '“' + a.hi + '”'),
          h('div',{class:'askact'}, h('a',{class:'btn sm', href:'#/asks/' + a.id}, 'Do it together'),
            h('button',{type:'button', class:'linkbtn', onclick:hush(() => { ST().quiet = today(); }, 'Okay, not today.')}, 'Not today'),
            h('button',{type:'button', class:'linkbtn', onclick:hush(() => { ST().off = true; }, 'We\'ll stop asking here. It\'s always under Settings, This store.')}, 'Stop asking')))));
    }).catch(() => {});
    return slot;
  };

  A.register({id:'bizinfo', name:'Business details', what:'Your business details for vendor forms (EIN, seller\'s permit, SAN, address), filled into vendor sites by the browser helper only when you click.', tiers:['owner'],
    views:{asks:{t:'The paperwork, together', ic:'🤝', render:view, min:'owner', area:'settings', group:'This store'}}});
})();
