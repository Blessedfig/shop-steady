// "I broke something" (Christian, Dec 10 2026): staff tell the owner about a break safely, and the owner answers it
// the just-culture way. Lessons and sources: brokeit-data.js.
//   #/broke   Everyone: the store's promise (honest mistakes told right away are never punished and never come out of
//             pay; the owner writes it in their own words and can add a break of their own), "make it safe first",
//             a one-tap report (what broke, a photo, one sentence), your own reports with the owner's thanks and the
//             fix, and "Fixes we made after a break" (no names) so the whole team sees the loop close.
//             Manager and owner, on each report: 1) say thanks first, 2) sort it (honest mistake / risky shortcut /
//             a careless choice or hiding it), 3) what would stop it next time, then mark the fix done, 4) the money:
//             cost, insurance, what the write-off gives back at the owner's tax rate, and what the store is still
//             out ("still a loss"), the proof to keep, and where to log it (receipt under Repairs with the reader,
//             a damaged book as a write-off at cost, a broken shipment as a vendor claim on #/damage).
// Data: broke[site] = {promise:{text, story, by, at}, reports:[{id, at, by, what, how, kind, unsafe, photo,
//         thanks:{text, by, at}, fix:{text, by, at, done, doneAt}}]} (shared: the reporter sees the thanks and the fix)
//       handmoney[site].broke = {rate, items:{<id>:{sort, cost, ins, how}}} (private: sorting and money stay with
//         managers and the owner, never on staff phones). Expenses logged from here carry exp.broke = <report id>.
// Estimates for learning, not tax advice.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => (RANK[S().tier] || 1) >= 3;
  const site = () => S().site;
  const uid = () => (A.uid ? A.uid() : 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  const me = () => (A.me ? A.me() : '');
  const $ = n => (A.money ? A.money(n) : '$' + (+n || 0).toFixed(2)).replace(/\.00$/, '');
  const X = () => { const s = S(); s.broke = s.broke && typeof s.broke === 'object' ? s.broke : {};
    const x = s.broke[site()] = s.broke[site()] || {}; x.promise = x.promise || {}; x.reports = Array.isArray(x.reports) ? x.reports : []; return x; };
  const M = () => { const s = S(); s.handmoney = s.handmoney || {}; const m = s.handmoney[site()] = s.handmoney[site()] || {};
    m.broke = m.broke || {}; m.broke.items = m.broke.items || {}; return m.broke; };
  const item = id => { const it = M().items; return it[id] = it[id] || {}; };
  const put = (el, ...kids) => { el.append(...kids.filter(k => k != null && k !== false)); return el; }; // append() would print "null"
  const helpNew = () => !(A.helpLevel && A.helpLevel() === 'expert');

  const DEFAULT_PROMISE = 'Everybody breaks things. If you break something by accident and tell me right away, you won\'t get in trouble and it will never come out of your pay. I\'ll say thanks, and we\'ll figure out what would stop it next time. Hiding a break, or blaming someone else, is the only thing that makes it a problem.';
  const DEFAULT_THANKS = 'Thanks for telling me right away. That\'s exactly what I want. Are you OK?';
  const KINDS = {equip:'Store equipment or furniture (shelf, tablet, register, sign)', stock:'Something we sell (a book, a gift)', building:'Part of the building (window, door, light, sink)', shipment:'It came in a shipment already broken', other:'Something else'};
  const SORTS = {
    mistake:{t:'An honest mistake', d:'Slipped, dropped, didn\'t know. Console, fix the setup, nothing in the file.'},
    shortcut:{t:'A risky shortcut', d:'A habit everybody drifts into. Coach the habit, and ask why the shortcut was easier than the right way.'},
    choice:{t:'A careless choice, or it was hidden', d:'Knew the risk and did it anyway, or hid it or blamed someone. Consequences by the store rules, after the "Performance or personal?" check.'}};

  // The owner's tax picture, the same default as Ripple effects: federal 12% after QBI, Wisconsin 4.4%, self-employment (about 28%).
  const RATES = [[0, 'No profit this year (saves nothing now)'], [20, 'About 20% (low income)'], [28, 'About 28% (typical owner)'], [40, 'About 40% (high income)']];
  const defaultRate = () => { try { if (window.Ripple) return Math.round(100 * Ripple.taxRate(Object.assign({}, Ripple.DEFAULTS)).all); } catch(e){} return 28; };
  const rate = () => { const r = M().rate; return r == null ? defaultRate() : +r; };
  // the money math, plain: what insurance doesn't pay, what the write-off gives back, what the store is still out
  function moneyOf(cost, ins, r){
    cost = Math.max(0, +cost || 0); ins = Math.min(cost, Math.max(0, +ins || 0));
    const out = cost - ins, saved = Math.round(out * r) / 100;
    return {cost, ins, out, saved, real:out - saved};
  }
  A.brokeMoney = moneyOf;

  async function showPhoto(id){
    const d = A.photos ? await A.photos.get(id).catch(() => null) : null;
    if (!d) return toast('That photo is on the phone that took it.');
    const dl = h('dialog',{class:'rule-show','aria-label':'Photo of the break'}, h('img',{src:d, alt:'Photo of the break', style:'max-width:100%;border-radius:8px'}),
      h('button',{class:'btn',type:'button',onclick:() => { dl.close(); dl.remove(); }},'Close'));
    document.body.append(dl); dl.showModal ? dl.showModal() : dl.setAttribute('open','');
  }

  // ---------- the promise ----------
  let editPromise = false;
  function promiseCard(){
    const p = X().promise, owner = S().tier === 'owner';
    if (editPromise && owner){
      const f = h('form',{class:'card grid'}, h('h2',null,'The store\'s promise, in your words'),
        h('label',{class:'f'},'What you promise', h('textarea',{name:'text', rows:'5', maxlength:'800', required:true}, p.text || DEFAULT_PROMISE)),
        h('label',{class:'f'},'A time you broke something (optional)', h('textarea',{name:'story', rows:'3', maxlength:'600', placeholder:'The time you dropped something, what it cost, and what you wish you\'d done. Staff believe what you\'ve lived.'}, p.story || '')),
        h('div',{class:'row'}, h('button',{class:'btn sm',type:'submit'},'Save the promise'), h('button',{class:'linkbtn small',type:'button',onclick:() => { editPromise = false; A.route(); }},'Cancel')));
      f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f);
        Object.assign(p, {text:String(d.get('text') || '').trim(), story:String(d.get('story') || '').trim(), by:me(), at:new Date().toISOString()});
        editPromise = false; A.save(); toast('Saved. Everyone sees it here.'); A.route(); });
      return f;
    }
    return h('div',{class:'card ok'}, h('h2',null,'🤝 Our promise'), h('p',null, p.text || DEFAULT_PROMISE),
      p.story ? h('p',{class:'small'}, h('b',null, (p.by || 'The owner') + ', in their own words: '), p.story) : null,
      owner ? h('button',{class:'linkbtn small',type:'button',onclick:() => { editPromise = true; A.route(); }}, p.at ? 'Change the words' : 'Write it in your own words') : null);
  }

  // ---------- the report (anyone) ----------
  function reportForm(){
    let photo = null;
    const pv = h('span',{class:'small muted'}, 'No photo yet.');
    const f = h('form',{class:'card grid'}, h('h2',null, isMgr() ? 'Log a break (yours or the team\'s)' : 'Tell the person in charge'),
      h('label',{class:'f'},'What broke', h('input',{name:'what', maxlength:'120', required:true, placeholder:'e.g. the glass on the front display case'})),
      h('div',{class:'row'}, h('button',{class:'btn ghost',type:'button',onclick:async () => {
        photo = A.scanner ? await A.scanner.photo({max:1400}) : null; pv.textContent = photo ? '✓ Photo added' : 'No photo yet.'; }},'📷 Photo of it'), pv),
      h('label',{class:'f'},'How it happened, in one sentence (optional)', h('input',{name:'how', maxlength:'200', placeholder:'e.g. I turned with a box and bumped it'})),
      h('label',{class:'f'},'What is it', h('select',{name:'kind'}, Object.entries(KINDS).map(([k, t]) => h('option',{value:k}, t)))),
      h('label',{class:'checkrow'}, h('input',{type:'checkbox', name:'unsafe'}), 'It isn\'t safe yet (glass, water, a cord, a wobbly shelf)'),
      h('button',{class:'btn',type:'submit'}, isMgr() ? 'Save it' : 'Send it'),
      helpNew() ? h('p',{class:'small muted'}, 'Photo before you clean up, and keep the pieces. The photo is the proof the store needs for the books or insurance.') : null);
    f.addEventListener('submit', async e => { e.preventDefault(); const d = new FormData(f), id = uid();
      let pid = null;
      if (photo && A.photos){ try { await A.photos.put(id, photo); pid = id; } catch(err){ toast('The photo could not be saved on this device'); } }
      const r = {id, at:new Date().toISOString(), by:me(), what:String(d.get('what') || '').trim(), how:String(d.get('how') || '').trim(), kind:String(d.get('kind') || 'other'), unsafe:!!d.get('unsafe'), photo:pid};
      // the owner logging their own break: no thanks to wait for
      if (S().tier === 'owner') r.thanks = {text:'Logged by the owner. Owners break things too.', by:me(), at:r.at};
      X().reports.push(r); A.save();
      toast(isMgr() ? 'Saved.' : 'Sent. Thanks for telling. That\'s the right move.');
      if (r.kind === 'shipment') toast('Came in broken? Report it to the vendor too, on Report damage.');
      A.route(); });
    return f;
  }

  function safeFirst(){
    return h('div',{class:'card'}, h('h2',null,'Make it safe first'),
      h('ul',null, h('li',null,'Someone hurt? Help them first, then tell the person in charge.'),
        h('li',null,'Glass, water or a cord? Block the spot so nobody walks into it.'),
        h('li',null,'Take the photo before you clean up. Keep the pieces.')),
      h('a',{class:'small',href:'#/safetyplan'},'Where the first aid kit is (store safety plan)'));
  }

  // ---------- the owner's side of one report ----------
  function moneyCard(r){
    const it = item(r.id), c = h('div',{class:'grid'});
    const draw = () => {
      const logged = (S().exp || []).filter(x => x.broke === r.id);
      const loggedAmt = logged.reduce((a, x) => a + (+x.amt || 0), 0);
      c.replaceChildren(
        h('div',{class:'grid g2'},
          h('label',{class:'f'},'Cost to fix or replace ($)', h('input',{type:'number', min:'0', step:'0.01', value:it.cost || '', oninput:e => { it.cost = +e.target.value || 0; A.save(true); out(); }})),
          h('label',{class:'f'},'Insurance pays ($)', h('input',{type:'number', min:'0', step:'0.01', value:it.ins || '', oninput:e => { it.ins = +e.target.value || 0; A.save(true); out(); }})),
          h('label',{class:'f'},'Fix or replace?', h('select',{onchange:e => { it.how = e.target.value; A.save(true); out(); }},
            [['repair','Fix it back the way it was'],['replace','Replace it'],['better','Replace it with something better']].map(([k, t]) => h('option',{value:k, selected:(it.how || 'repair') === k}, t)))),
          h('label',{class:'f'},'Your tax rate', h('select',{onchange:e => { M().rate = +e.target.value; A.save(true); out(); }},
            RATES.concat(RATES.some(x => x[0] === rate()) ? [] : [[rate(), 'About ' + rate() + '% (from Ripple effects)']]).map(([v, t]) => h('option',{value:String(v), selected:v === rate()}, t))))),
        box);
      out();
      function out(){
        const m2 = moneyOf(it.cost, it.ins, rate()), r2 = rate(), how = it.how || 'repair';
        box.replaceChildren();
        if (!m2.cost){ put(box, h('p',{class:'small muted'},'Type the cost from the estimate or receipt to see what the break really costs.')); return; }
        if (r.kind === 'stock') put(box, h('p',{class:'small'}, h('b',null,'Something you sell: '), 'write it off at what you paid for it (cost), not the price, under Tax records > Write-off > Damaged. It counts as lost stock.'));
        if (r.kind === 'shipment') put(box, h('p',{class:'small'}, h('b',null,'Came in broken: '), 'the vendor usually replaces it or credits you, so claim it first. ', h('a',{href:'#/damage'},'Report damage to the vendor')));
        const bar = (lbl, v, cls) => h('div',{class:'item'}, h('span',{class:'small'}, lbl), h('b',{class:cls || null}, $(v)));
        put(box, h('div',{class:'list', role:'status'},
          bar('The bill', m2.cost),
          m2.ins ? bar('Insurance pays', -m2.ins, 'ok') : null,
          bar('The write-off gives back at tax time (' + r2 + '%)', -m2.saved, 'ok'),
          bar('Still a loss: the store is out', m2.real, 'warn')));
        put(box, h('p',null, h('b',null,'It softens the blow, but it\'s still a loss. '),
          r2 ? 'A write-off lowers the profit you pay tax on; it doesn\'t pay the bill. Every $1 of this costs about ' + Math.round(100 - r2) + '¢ after tax.' : 'With no profit this year the write-off saves nothing now (it can carry to a later year), so the store pays all of it.'),
          m2.ins ? h('p',{class:'small muted'},'You write off only the part insurance doesn\'t pay.') : null);
        if (how === 'better' || m2.cost > 2500 || r.kind === 'building')
          put(box, h('p',{class:'small'}, h('b',null,'Ask your accountant: '),
            how === 'better' ? 'replacing it with something better can be an improvement, written off over years instead of all now.' :
            m2.cost > 2500 ? 'over $2,500 for one item or invoice may be spread over years (or taken at once under other rules). The total is the same; the timing changes.' :
            'putting the building back the way it was is a repair; making it better than before is an improvement, spread over years.'));
        put(box, h('h3',null,'Proof to keep'), h('ul',{class:'small'},
          h('li',null, (r.photo ? '✓ ' : '○ ') + 'A photo of the damage' + (r.photo ? ' (with the report)' : '')),
          h('li',null, (logged.length ? '✓ ' : '○ ') + 'The receipt or invoice for the fix' + (logged.length ? ' (' + $(loggedAmt) + ' logged)' : '')),
          h('li',null, '✓ This note: what broke, when, and how'),
          m2.ins ? h('li',null,'○ The insurance letter saying what they paid') : null));
        put(box, h('div',{class:'row'},
          r.kind === 'stock' ? h('a',{class:'btn sm',href:'#/taxlog'},'Write it off at cost') :
            h('button',{class:'btn sm',type:'button',onclick:() => {
              try { sessionStorage.setItem('ss-exp-prefill', JSON.stringify({tab:'receipt', cat:'Repairs', amt:m2.out || '', note:('Repair: ' + r.what).slice(0, 120), broke:r.id})); } catch(e){}
              A.go('taxlog'); }}, logged.length ? 'Log another receipt' : 'Log the receipt (Repairs)'),
          h('a',{class:'btn ghost sm',href:'#/lesson/writeoffs'},'Write-offs: what they really save')));
        put(box, h('p',{class:'small muted'},'Don\'t take it out of their pay. In Wisconsin that needs their written OK after it happened, a joint finding of carelessness, or a court, and a wrong deduction can cost twice the amount (Wis. Stat. 103.455). Estimates for learning, not tax advice.'));
      }
    };
    const box = h('div');
    draw();
    return h('details',{class:'card'}, h('summary',null, '💵 The money side' + (item(r.id).cost ? ': still a loss of ' + $(moneyOf(item(r.id).cost, item(r.id).ins, rate()).real) : '')), c);
  }

  function ownerCard(r){
    const it = item(r.id), c = h('div',{class:'card' + (!r.thanks ? ' warn' : '')});
    put(c, h('h3',null, r.what), h('p',{class:'small muted'}, (r.by || 'Someone') + ' · ' + A.fmtDate(r.at) + ' · ' + (KINDS[r.kind] || r.kind).replace(/ \(.*\)$/, '')),
      r.how ? h('p',null, '"' + r.how + '"') : null,
      r.unsafe ? h('p',{class:'warn small'}, '⚠ They said it isn\'t safe yet. Check the spot first.') : null,
      r.photo ? h('button',{class:'btn quiet sm',type:'button',onclick:() => showPhoto(r.photo)},'See the photo') : null);
    // 1) thanks first
    if (!r.thanks){
      const ta = h('textarea',{rows:'2', maxlength:'400'}, DEFAULT_THANKS);
      put(c, h('h4',null,'1. Say thanks first'), h('p',{class:'small muted'},'Before anything else. How you answer the first one decides whether you hear about the next one.'), ta,
        h('button',{class:'btn sm',type:'button',onclick:() => { r.thanks = {text:ta.value.trim() || DEFAULT_THANKS, by:me(), at:new Date().toISOString()}; A.save(); toast('Sent. They\'ll see it on this screen.'); A.route(); }},'Send thanks'));
      return c;
    }
    put(c, h('p',{class:'small'}, '✓ Thanked: "' + r.thanks.text + '"'));
    // 2) sort it (private)
    put(c, h('h4',null,'2. What kind was it?'), h('div',{class:'grid', role:'radiogroup', 'aria-label':'What kind was it'},
      Object.entries(SORTS).map(([k, s]) => h('label',{class:'checkrow'}, h('input',{type:'radio', name:'sort-' + r.id, value:k, checked:it.sort === k, onchange:() => { it.sort = k; A.save(true); A.route(); }}),
        h('span',null, h('b',null, s.t + ': '), s.d)))));
    if (it.sort === 'choice'){
      const p = (A.teamNow ? A.teamNow() : []).find(x => x.n === r.by);
      put(c, h('p',{class:'small'}, 'Reported right away? Then it was told, not hidden: lean toward coaching. ',
        p && A.VIEWS.fair ? h('a',{href:'#/fair/' + encodeURIComponent(p.id)},'Run "Performance or personal?" first') : h('a',{href:'#/rules'},'Check the store rules')));
    }
    if (it.sort) put(c, h('p',{class:'small muted'}, 'Only you and managers see this. The team sees the thanks and the fix.'));
    // 3) the fix
    const fx = r.fix || {};
    put(c, h('h4',null,'3. What would stop it next time?'));
    if (fx.done) put(c, h('p',{class:'ok'}, '✓ Fixed: ' + fx.text + ' (' + A.fmtDate(fx.doneAt) + ')'));
    else {
      const inp = h('input',{maxlength:'200', value:fx.text || '', placeholder:'e.g. move the case 2 feet from the door; a step stool in the back'});
      put(c, h('p',{class:'small muted'}, 'Ask ' + ((A.firstName && r.by && A.firstName(r.by)) || r.by || 'them') + ': they were there. Most breaks come from the setup.'), inp,
        h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:() => { if (!inp.value.trim()) return toast('Write the fix first'); r.fix = {text:inp.value.trim(), by:me(), at:new Date().toISOString()}; A.save(); toast('Saved'); A.route(); }},'Save the plan'),
          h('button',{class:'btn sm',type:'button',onclick:() => { if (!inp.value.trim()) return toast('Write the fix first'); r.fix = {text:inp.value.trim(), by:me(), at:fx.at || new Date().toISOString(), done:true, doneAt:new Date().toISOString()}; A.save(); toast('Done. The team sees it under "Fixes we made".'); A.route(); }},'It\'s done')));
    }
    put(c, moneyCard(r));
    return c;
  }

  // ---------- the screen ----------
  function view(v){
    const x = X(), mgr = isMgr(), mine = x.reports.filter(r => r.by === me());
    v.append(head('Write it down', 'I broke something', 'Tell the person in charge in a minute: what broke and a photo. Honest mistakes, told right away, are never punished.'));
    v.append(promiseCard());
    if (!mgr) v.append(safeFirst());
    v.append(reportForm());
    if (!mgr && mine.length) v.append(h('div',{class:'card'}, h('h2',null,'What you told us'),
      h('div',{class:'list'}, mine.slice().reverse().map(r => h('div',{class:'item'}, h('b',null, r.what), h('span',{class:'small muted'}, ' · ' + A.fmtDate(r.at)),
        r.thanks ? h('p',{class:'small'}, '💬 ' + r.thanks.text) : h('p',{class:'small muted'}, 'Sent. The person in charge will answer here.'),
        r.fix ? h('p',{class:'small'}, (r.fix.done ? '✓ Fixed: ' : '🛠 Plan: ') + r.fix.text) : null)))));
    if (mgr){
      const open = x.reports.filter(r => !r.thanks || !(r.fix && r.fix.done)).slice().reverse();
      v.append(h('h2',{class:'sect'}, open.length ? 'Reports to answer (' + open.length + ')' : 'No reports waiting'));
      open.forEach(r => v.append(ownerCard(r)));
      if (!open.length) v.append(h('p',{class:'muted'},'Nothing waiting. Broke something yourself? Log it above: it shows the team that telling is normal.'));
    }
    const fixed = x.reports.filter(r => r.fix && r.fix.done).sort((a, b) => String(b.fix.doneAt).localeCompare(String(a.fix.doneAt)));
    v.append(h('div',{class:'card'}, h('h2',null,'Fixes we made after a break'),
      h('p',{class:'small muted'}, x.reports.length + ' break' + (x.reports.length === 1 ? '' : 's') + ' told, ' + fixed.length + ' fix' + (fixed.length === 1 ? '' : 'es') + ' made. Telling is how the store gets better.'),
      fixed.length ? h('ul',null, fixed.slice(0, 12).map(r => h('li',null, r.fix.text, h('span',{class:'small muted'}, ' (after ' + r.what + ', ' + A.fmtDate(r.fix.doneAt) + ')'),
        mgr ? h('button',{class:'linkbtn small',type:'button',onclick:() => { r.fix.done = false; A.save(); A.route(); }},'Reopen') : null)))
        : h('p',{class:'muted'}, 'None yet.')));
  }

  A.register({id:'broke', name:'I broke something', what:'A no-blame way to tell the owner about a break (what, a photo, one sentence), the owner\'s thanks-first reply, the fix shown to the team, and what the break really costs after the write-off.', tiers:['staff','lead','manager','owner'],
    views:{broke:{t:'I broke something', ic:'🫣', render:view, area:'home', group:'Write it down'}}});
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => { if (Array.isArray(t.modules) && !t.modules.includes('broke')) t.modules.push('broke'); });
  const tips = () => A.addScreenTips && A.addScreenTips({broke:'What broke, a photo before you clean up, one sentence. Send it. Owner: thanks first, then the fix, then the money.'});
  if (A.addScreenTips) tips(); else document.addEventListener('DOMContentLoaded', tips);
  if (window.SSAreas) SSAreas.needs.push(() => { if (!isMgr()) return [];
    const n = X().reports.filter(r => !r.thanks).length;
    return n ? [{t:n + ' break report' + (n > 1 ? 's' : '') + ' to thank', href:'#/broke', area:'home'}] : []; });
  window.SSBroke = {KINDS, SORTS, DEFAULT_PROMISE, moneyOf, defaultRate};
})();
