// "Guide me in Shopify POS" (#/posguide) and "Where people get stuck" (#/stuckmap).
// Christian, Dec 19 2026: walk people through register tasks so they are done right in Shopify, pick up wherever they
// are stuck (guide, don't take over), and show the owner where people struggle. Built as its own module (id 'posguide')
// so it can also be sold on its own as a Shopify POS add-on.
//   Guide me: pick a task (return, exchange, gift card, discount, take something off). One step at a time, in Shopify's own
//     button words, with why it matters. "Where are you?" lists what each step's screen looks like: tap the one in front
//     of you and the guide starts there. "I'm stuck" shows what to try, then hands the question to Ask.
//   Done right?: after a return or exchange, type the order number; the app reads the order back from Shopify (shopify-sync
//     action order-check, read-only) and checks: refund recorded, money back the way it was paid, restocked or not,
//     return reason, store's return window. Anything off says how to fix it, while the customer is still there.
//   Where people get stuck (manager, owner): per guide, how many start and finish, the steps where people tap "I'm stuck"
//     or quit, and Done-right results; plus the "Something here confusing?" notes and Shopify's own POS Activity log.
//     No names: only the level (Front desk, Lead...) is kept, like the store trial counts.
// Data: shared area 'posguide' = {set:{pro, days, rules:{return, giftcard, discount}}, ev:[{g, s, k, d, at, r}]} (ev capped at 3000).
// Rules and step text: app/posguide-data.js (SSPosGuide).
(function(){
  'use strict';
  const A = window.SSApp; if (!A) return;
  const P = window.SSPosGuide; if (!P) return;
  const {h, head, toast} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const isOwner = () => S().tier === 'owner';
  const newMode = () => !A.helpLevel || A.helpLevel() !== 'expert';
  function M(){ const s = S(); s.posguide = s.posguide || {}; const m = s.posguide; m.set = Object.assign({pro:false, days:30, rules:{}}, m.set || {}); m.set.rules = Object.assign({}, P.RULE_STARTERS, m.set.rules || {}); m.ev = m.ev || []; return m; }
  const LEVEL = {staff:'Front desk', lead:'Lead', manager:'Manager', owner:'Owner'};

  // ---------- counting (no names) ----------
  let run = null; // {g, d, i}
  function log(k, g, s){
    const m = M(); m.ev.push({g, s:s || '', k, d:run && run.g === g ? run.d : '', at:new Date().toISOString(), r:S().tier || ''});
    if (m.ev.length > 3000) m.ev.splice(0, m.ev.length - 3000);
    A.save(true); A.trialDirty = true;
  }
  function begin(g, i){ run = {g:g.id, d:'r' + Math.random().toString(36).slice(2, 8), i:i || 0}; log('start', g.id); log('step', g.id, P.stepsFor(g, M().set.pro)[run.i].id); }

  // ---------- Done right? ----------
  const DEMO_ORDER = {name:'#1042', createdAt:new Date(Date.now() - 6 * 86400000).toISOString(),
    transactions:[{kind:'SALE', status:'SUCCESS', gateway:'shopify_payments', amount:21.38}],
    refunds:[{createdAt:new Date().toISOString(), note:'', transactions:[{kind:'REFUND', status:'SUCCESS', gateway:'shopify_payments', amount:10.69}],
      lines:[{qty:1, restock:'NO_RESTOCK', title:'Spy x Family, Vol. 1', amount:9.99}]}],
    returns:[{status:'CLOSED', lines:[{qty:1, reason:'UNKNOWN'}]}]};
  async function fetchOrder(name){
    if (A.demo){ await new Promise(ok => setTimeout(ok, 300)); return Object.assign({}, DEMO_ORDER, {name:'#' + String(name).replace(/^#/, '')}); }
    if (!A.sb) throw new Error('Checking needs you signed in.');
    const {data, error} = await A.sb.functions.invoke('shopify-sync', {body:{action:'order-check', name}});
    let msg = data && data.error;
    if (error && !msg){ try { msg = (await error.context.json()).error; } catch(_){ msg = error.message; } }
    if (msg === 'not-connected') throw Object.assign(new Error('Shopify is not connected yet.'), {fix:'#/shopify'});
    if (msg === 'manager-only') throw new Error('This store\'s server is older than this check. Ask the owner to update the app (redeploy shopify-sync).');
    if (msg) throw new Error(msg);
    return data.order;
  }
  function checkCard(g){
    const box = h('div',{class:'card', id:'pg-check'}, h('h2',null,'Done right?'),
      h('p',{class:'small muted'}, 'Type the order number from the receipt or the order screen. The app reads it back from Shopify and checks it. It only reads; it can\'t change anything.'));
    const inp = h('input',{type:'text', inputmode:'numeric', placeholder:'#1042', 'aria-label':'Order number', style:'max-width:9em'});
    const out = h('div',{'aria-live':'polite'});
    const go = async btn => {
      const name = inp.value.trim(); if (!/\d/.test(name)){ toast('Type the order number, like #1042.'); return; }
      btn.disabled = true; out.replaceChildren(h('p',{class:'small'},'Reading the order from Shopify…'));
      try {
        const o = await fetchOrder(name);
        const list = P.checkReturn(o, {days:M().set.days});
        const v = P.verdict(list);
        log('check', g ? g.id : 'return', v);
        out.replaceChildren(h('p',null, h('b',null, v === 'good' ? '✅ Done right.' : v === 'look' ? '👀 Done. A few things to look at:' : '⚠️ Something to fix:')),
          h('ul',{class:'pg-checks'}, ...list.map(x => h('li',null, (x.ok === true ? '✅ ' : x.ok === false ? '⚠️ ' : '👀 ') + x.t, x.fix ? h('div',{class:'small muted'}, x.fix) : ''))),
          v !== 'good' ? h('p',{class:'small'}, 'Not sure how to fix it? ', h('button',{class:'linkbtn small', type:'button', onclick:() => askAbout('I just did a return on order ' + o.name + ' in Shopify POS and the check says: ' + list.filter(x => x.ok !== true).map(x => x.t).join(' ') + ' What should I do?')}, 'Ask'), ' or tell a manager.') : '');
      } catch(e){ out.replaceChildren(h('p',{class:'small'}, '⚠️ ' + e.message, e.fix ? h('a',{href:e.fix, style:'margin-left:.4rem'}, 'Fix it') : '')); }
      finally { btn.disabled = false; }
    };
    const btn = h('button',{class:'btn', type:'button', onclick:e => go(e.target)}, 'Check it');
    inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); go(btn); } });
    box.append(h('div',{class:'row'}, inp, btn), out);
    return box;
  }

  // Hand a question to Ask, already typed.
  function askAbout(q){ log('ask', run ? run.g : '', run ? stepOf(run) : ''); A.askDraft = q; location.hash = '#/ask'; }
  const stepOf = r => { const g = P.guideById(r.g), st = P.stepsFor(g, M().set.pro); return st[r.i] ? st[r.i].id : ''; };

  // ---------- voice: say what you need, hear the steps ----------
  // Christian, Dec 20 2026: "an audio rundown of what to do next if stuck with a voice command". Shopify POS buttons
  // can't use the microphone or speak, so the talking part lives here, on a phone or tablet next to the register.
  // Speech is turned into words by the browser (no audio is kept); steps are read with the device's own voice.
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canHear = !!Rec, canSpeak = 'speechSynthesis' in window;
  let handsFree = false, rec = null;
  function speak(text, then){
    if (!canSpeak || !text) { if (then) then(); return; }
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 0.95; u.onend = () => { if (then) then(); }; speechSynthesis.speak(u); } catch(_){ if (then) then(); }
  }
  function listen(onText, onEnd){
    if (!canHear) { toast('This browser can\'t listen. Type it instead (on iPhone, use Safari).'); return; }
    try { if (rec) rec.abort(); } catch(_){}
    rec = new Rec(); rec.lang = 'en-US'; rec.interimResults = false; rec.maxAlternatives = 1;
    rec.onresult = e => { const t = e.results[0] && e.results[0][0] ? e.results[0][0].transcript : ''; if (t) onText(t); };
    rec.onerror = () => { if (onEnd) onEnd(); }; rec.onend = () => { if (onEnd) onEnd(); };
    try { rec.start(); } catch(_){}
  }
  const stopVoice = () => { handsFree = false; try { if (rec) rec.abort(); } catch(_){} try { speechSynthesis.cancel(); } catch(_){} };
  // The order guide opens the store's own book-order screen; other kinds take an order in the app (#/neworder)
  const guides = () => A.words().isBook ? P.GUIDES : P.GUIDES.filter(g => g.id !== 'order');
  function goCommand(text, out){
    const m = P.matchCommand(text);
    if (!m) { out.textContent = 'Heard "' + text + '". Try: gift card, return, check out, look up' + (A.words().isBook ? ', order a book.' : '.'); speak('Sorry, try saying gift card, return, check out, or look up.'); return; }
    if (!m.guide) { const msg = 'Use the ' + m.tile + ' tile on the Shopify POS home screen.'; out.textContent = msg; speak(msg); return; }
    if (m.guide.id === 'order' && !A.words().isBook && A.viewOn('neworder')) { location.hash = '#/neworder'; return; }
    run = null; location.hash = '#/posguide/' + m.guide.id;
  }
  function askBox(){
    const out = h('p',{class:'small', 'aria-live':'polite'});
    const inp = h('input',{type:'text', placeholder:A.words().isBook ? 'Like: gift card, return, order a book for a guest' : 'Like: gift card, return, discount', 'aria-label':'What do you need?'});
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && inp.value.trim()){ e.preventDefault(); goCommand(inp.value, out); } });
    const mic = h('button',{class:'btn', type:'button', onclick:() => { out.textContent = 'Listening…'; listen(t => { inp.value = t; goCommand(t, out); }, () => { if (out.textContent === 'Listening…') out.textContent = ''; }); }}, '🎤 Say what you need');
    return h('div',{class:'card'}, h('h2',null,'What do you need?'), h('div',{class:'row'}, canHear ? mic : '', inp,
      h('button',{class:'btn ghost', type:'button', onclick:() => inp.value.trim() && goCommand(inp.value, out)}, 'Go')), out,
      h('p',{class:'small muted'}, canSpeak ? 'In a guide, turn on 🔊 Talk me through it: it reads each step and listens for "next", "back", "I\'m stuck" and "say it again".' : ''));
  }

  // ---------- the list ----------
  function listView(v){
    v.append(head('Register · Shopify POS', 'Guide me', 'Step by step through the register jobs people get wrong, in Shopify\'s own button words. Stuck partway? Pick what\'s on your screen and it starts there.'));
    if (newMode()) v.append(h('div',{class:'card soft small'}, h('b',null,'How it works'), h('ol',null,
      h('li',null,'Pick the job. Keep this open next to the register (phone or tablet).'),
      h('li',null,'Do each step in Shopify POS, then tap Next here.'),
      h('li',null,'Already partway in? Tap "Where are you?" and pick what your screen shows.'),
      h('li',null,'After a return or exchange, "Done right?" reads the order back from Shopify and checks it.'))));
    v.append(askBox());
    v.append(h('div',{class:'list'}, ...guides().map(g => h('a',{class:'item', href:'#/posguide/' + g.id, style:'display:block;text-decoration:none;color:inherit'},
      h('b',{style:'font-size:1.1rem'}, g.ic + ' ' + g.t), h('span',{class:'small muted', style:'display:block'}, g.when)))));
    v.append(checkCard(null));
    if (isMgr()) v.append(h('p',{class:'small'}, h('a',{href:'#/stuckmap'}, '📍 Where people get stuck'), ' · ', h('a',{href:'#/posguide/settings'}, 'Settings')));
  }

  // ---------- one guide ----------
  function guideView(v, g){
    const set = M().set, steps = P.stepsFor(g, set.pro);
    if (!run || run.g !== g.id) begin(g, 0);
    const i = Math.min(run.i, steps.length - 1), st = steps[i];
    v.append(head('Guide me · Shopify POS', g.ic + ' ' + g.t, g.when));
    const rule = g.rule && set.rules[g.rule];
    if (rule) v.append(h('div',{class:'card soft small'}, h('b',null,'Our rule: '), rule));
    // where are you?
    const where = h('details',{class:'card soft'}, h('summary',null, h('b',null,'📍 Where are you? Pick what your screen shows')),
      h('div',{class:'list'}, ...steps.map((s, j) => h('button',{type:'button', class:'item', style:'text-align:left;width:100%;' + (j === i ? 'font-weight:700' : ''), 'aria-current':j === i ? 'step' : null,
        onclick:() => { run.i = j; log('step', g.id, s.id); A.route(); }}, (j + 1) + '. ' + s.see))));
    v.append(where);
    // the step
    const stuck = h('div',{'aria-live':'polite'});
    const art = P.artFor(g, st);
    const card = h('div',{class:'card pg-step'},
      h('p',{class:'small muted'}, 'Step ' + (i + 1) + ' of ' + steps.length + ' · On your screen: ' + st.see),
      art ? h('img',{src:art, alt:'Simplified picture of the Shopify POS screen with the button to tap circled', loading:'lazy', style:'width:100%;max-width:560px;border-radius:12px;display:block;margin:.4rem 0'}) : '',
      h('p',{style:'font-size:1.15rem;line-height:1.45'}, st.do),
      st.why && newMode() ? h('p',{class:'small'}, h('b',null,'Why: '), st.why) : st.why ? h('details',{class:'small'}, h('summary',null,'Why'), st.why) : '',
      h('div',{class:'row'},
        i > 0 ? h('button',{class:'btn ghost', type:'button', onclick:() => { run.i = i - 1; log('step', g.id, steps[i - 1].id); A.route(); }}, '← Back') : '',
        i < steps.length - 1 ? h('button',{class:'btn', type:'button', onclick:() => { run.i = i + 1; log('step', g.id, steps[i + 1].id); A.route(); }}, 'Done, next →') :
          h('button',{class:'btn', type:'button', onclick:() => { log('done', g.id); run.i = steps.length; toast('Nice work. ' + (g.check ? 'Check it below.' : ''), {mood:'celebrating'}); finish(v, g); }}, '✓ Finished'),
        h('button',{class:'btn quiet', type:'button', onclick:() => { log('stuck', g.id, st.id); showStuck(stuck, g, st); }}, '😕 I\'m stuck')),
      stuck);
    v.append(card);
    // talk me through it: read the step, then listen for next / back / stuck / again / stop
    const goTo = j => { run.i = j; log('step', g.id, steps[j].id); A.route(); };
    const heard = t => {
      const k = P.matchMove(t);
      if (k === 'next') { if (i < steps.length - 1) goTo(i + 1); else { log('done', g.id); handsFree = false; speak('All done. Nice work.'); finish(v, g); } }
      else if (k === 'back') { if (i > 0) goTo(i - 1); else readNow(); }
      else if (k === 'stuck') { log('stuck', g.id, st.id); showStuck(stuck, g, st); speak(P.sayStep(g, st, i, steps.length, true), loop); }
      else if (k === 'again') readNow();
      else if (k === 'stop') { stopVoice(); A.route(); }
      else { const m = P.matchCommand(t); if (m && m.guide && m.guide.id !== g.id) { run = null; location.hash = '#/posguide/' + m.guide.id; } else loop(); }
    };
    const loop = () => { if (handsFree && location.hash.indexOf('#/posguide/' + g.id) === 0) listen(heard); };
    const readNow = () => speak(P.sayStep(g, st, i, steps.length), loop);
    if (canSpeak) v.append(h('div',{class:'row'},
      h('button',{class:'btn ghost', type:'button', onclick:readNow}, '🔊 Read it'),
      canHear ? h('button',{class:handsFree ? 'btn' : 'btn ghost', type:'button', 'aria-pressed':String(handsFree), onclick:() => { if (handsFree) { stopVoice(); A.route(); } else { handsFree = true; A.route(); } }},
        handsFree ? '⏹ Stop talking' : '🎧 Talk me through it') : ''));
    if (handsFree) setTimeout(readNow, 150);
    if (g.check) v.append(checkCard(g));
    v.append(h('p',{class:'small muted'}, 'Steps ', ...(g.src ? ['from ', h('a',{href:g.src, target:'_blank', rel:'noopener'}, 'Shopify\'s help page')] : ['for this app\'s own button']), ', checked ' + g.checked + '. Shopify changes POS often; if a button looks different, tap I\'m stuck.'));
  }
  function showStuck(box, g, st){
    box.replaceChildren(h('div',{class:'card soft small'},
      (st.stuck || []).length ? h('div',null, h('b',null,'Try this:'), h('ul',null, ...st.stuck.map(x => h('li',null,x)))) : '',
      h('p',null,'Screen looks different? Open "Where are you?" above and pick what you see.'),
      h('div',{class:'row'},
        h('button',{class:'btn sm', type:'button', onclick:() => askAbout('In Shopify POS I\'m doing "' + g.t + '". I\'m at: ' + st.see + '. I was told: ' + st.do + ' But I\'m stuck. What do I do?')}, '🙋 Ask about this step'),
        h('span',{class:'small muted'}, 'or get a manager. Don\'t guess with money.'))));
  }
  function finish(v, g){
    run = null;
    v.replaceChildren(head('Guide me · Shopify POS', '✓ ' + g.t, 'Finished.'));
    if (g.check) v.append(checkCard(g));
    v.append(h('div',{class:'row'}, h('a',{class:'btn ghost', href:'#/posguide'}, 'All guides'), h('button',{class:'btn quiet', type:'button', onclick:() => { begin(g, 0); A.route(); }}, 'Do another')));
  }

  // ---------- settings (owner) ----------
  function settingsView(v){
    v.append(head('Guide me · Settings', 'How your register is set up', 'The guides change a little with these. Your rules show at the top of each guide.'));
    if (!isOwner()){ v.append(A.needLevel('owner','Changing the POS guide settings')); return; }
    const set = M().set;
    const pro = h('input',{type:'checkbox', checked:set.pro}); pro.addEventListener('change', () => { set.pro = pro.checked; A.save(); });
    const days = h('input',{type:'number', min:'0', max:'365', step:'1', value:String(set.days), style:'max-width:5em', 'aria-label':'Return window in days'});
    days.addEventListener('change', () => { set.days = Math.max(0, Math.min(365, Math.round(+days.value || 0))); A.save(); });
    const rules = ['return', 'giftcard', 'discount'].map(k => { const t = h('textarea',{rows:2, maxlength:'500', 'aria-label':'Rule: ' + k}, set.rules[k] || '');
      t.addEventListener('change', () => { set.rules[k] = t.value.trim(); A.save(); }); return h('label',{class:'small', style:'display:block'}, ({return:'Returns and exchanges', giftcard:'Gift cards', discount:'Discounts'})[k], t); });
    v.append(h('div',{class:'card'},
      h('label',{class:'small', style:'display:block'}, pro, ' This store has Shopify POS Pro (exchanges in one step)'),
      h('label',{class:'small', style:'display:block'}, 'Return window: ', days, ' days (0 = no limit). "Done right?" points out returns older than this.'),
      h('h3',null,'Our rules'), ...rules,
      h('h3',null,'In Shopify, once'),
      h('ul',{class:'small'},
        h('li',null,'Make return reasons required: Shopify admin › Point of Sale › Settings › Require return reasons.'),
        h('li',null,'Give the Front desk role only the permissions it needs: Point of Sale › Roles. Returns need "Return, exchange, and cancel orders".'),
        h('li',null,'Add the "Add gift card" and "Apply discount" tiles: Point of Sale › POS editor › smart grid.'),
        h('li',null,'Connect Shopify again once after updating, so "Done right?" can read return reasons.'))));
  }

  // ---------- where people get stuck (manager, owner) ----------
  function mapView(v){
    v.append(head('People · Training', 'Where people get stuck', 'Which register jobs people finish, where they tap "I\'m stuck" or give up, and what the checks catch. No names, only the level.'));
    if (!isMgr()){ v.append(A.needLevel('manager','Where people get stuck')); return; }
    const m = M(), since = Date.now() - 30 * 86400000, st = P.stats(m.ev, since);
    const rows = P.GUIDES.map(g => ({g, x:st[g.id]})).filter(r => r.x && r.x.starts);
    const card = h('div',{class:'card'}, h('h2',null,'Last 30 days'));
    if (!rows.length) card.append(h('p',{class:'muted'}, 'Nobody has used a POS guide yet. Show it to the team at the next shift change: Today › Guide me.'));
    rows.sort((a, b) => (a.x.rate ?? 101) - (b.x.rate ?? 101)).forEach(({g, x}) => {
      const steps = P.stepsFor(g, true), name = id => { const s = steps.find(z => z.id === id); return s ? s.see : id === 'start' ? 'right at the start' : id; };
      const ch = x.checks, checked = ch.good + ch.look + ch.fix;
      card.append(h('div',{class:'item'}, h('b',null, g.ic + ' ' + g.t),
        h('span',{class:'small'}, ' ' + x.starts + ' started · ' + x.done + ' finished' + (x.rate != null ? ' (' + x.rate + '%)' : '') + (x.asks ? ' · ' + x.asks + ' asked for help' : '')),
        x.hardest.length ? h('p',{class:'small'}, 'Hardest: ', x.hardest.map(s => name(s.s) + ' (' + s.n + ')').join('; ')) : '',
        checked ? h('p',{class:'small'}, 'Done right? ' + ch.good + ' good, ' + ch.look + ' to look at, ' + ch.fix + ' to fix') : ''));
    });
    v.append(card);
    // Christian, Dec 20 2026: what people said that Help me didn't understand, so the words list can learn them.
    const misses = (m.ev || []).filter(e => e.k === 'miss' && Date.parse(e.at) >= since).slice(-15).reverse();
    if (misses.length) v.append(h('div',{class:'card'}, h('h2',null,'Help me didn\'t understand'),
      h('p',{class:'small muted'}, 'What staff said or typed that didn\'t match a guide. Send these to us and they become words it knows.'),
      h('ul',{class:'small'}, ...misses.map(e => h('li',null, '"' + e.s + '"')))));
    // the store trial's "confusing" notes and screen counts, if that module is on
    const t = S().trial;
    if (t && Array.isArray(t.notes)){
      const open = t.notes.filter(n => !n.done), by = {};
      open.forEach(n => { by[n.v] = (by[n.v] || 0) + 1; });
      const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 5);
      v.append(h('div',{class:'card'}, h('h2',null,'"Something here confusing?" in the app'),
        top.length ? h('ul',{class:'small'}, ...top.map(([vw, n]) => h('li',null, ((A.VIEWS[vw] && A.VIEWS[vw].t) || vw) + ': ' + n))) : h('p',{class:'small muted'},'No open notes.'),
        h('a',{href:'#/trial', class:'small'}, 'All notes')));
    }
    v.append(h('div',{class:'card soft small'}, h('h2',null,'Shopify\'s own record'),
      h('p',null,'Shopify keeps who did voids, refunds and manual discounts, and who opened customer records, for a year: Shopify admin › Point of Sale › Settings › Activity log. It can\'t be downloaded. Look there when a check here says "tell the owner".'),
      h('p',null,'Hard step for one person? Do the guide together once at a quiet time. Hard for everyone? The step itself needs to change: tell us with "Something here confusing?".')));
  }

  function render(v, arg){
    const id = (location.hash.split('/')[2] || arg || '').replace(/[^a-z]/g, '');
    if (id === 'settings') return settingsView(v);
    const g = id && P.guideById(id);
    if (g) return guideView(v, g);
    run = null; listView(v);
  }

  A.register({id:'posguide', name:'Guide me in Shopify POS', what:'Step-by-step help for register jobs in Shopify POS (returns, exchanges, gift cards, discounts), picks up wherever someone is stuck, checks the order afterwards, and shows managers where people get stuck.', tiers:['staff','lead','manager','owner'],
    views:{posguide:{t:'Guide me (Shopify POS)', ic:'🧭', render, area:'home', group:'Run the shift'},
      stuckmap:{t:'Where people get stuck', ic:'📍', render:mapView, min:'manager', area:'people', group:'Training and files'}}});
  if (A.addScreenTips) A.addScreenTips({posguide:'Pick a register job. Do each step in Shopify POS, then tap Next. Stuck? "Where are you?" or "I\'m stuck".', stuckmap:'Which register jobs people finish and where they get stuck. No names.'});
  // No counter, no register (cleaning, lawn, contractor): the register guide and the how-to for ringing up wait until turned on
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.fam === 'away' && (t.hide || []).includes('till')) t.hideViews = (t.hideViews || []).concat('posguide', 'ringup', 'scanner'); });
})();
