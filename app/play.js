// Opening Day (#/play): the store's setup played as a short visual-novel game (Christian, Dec 26 2026: "if I can
// onboard like a little game like this, and then I can move into using the app ... with all the information uploaded
// into it"; "we want people to do less work, not more").
//
// How it works
//   - Scenes in the painted, locked sets (art/sets). Characters step on stage one at a time, the moment they start
//     talking; whoever isn't talking dims. Standing cut-outs where we have them (art/cast), framed faces until then.
//   - Every answer is saved where the app already keeps it (store setup, team, store facts), the moment it's given.
//     Nothing lives only in the game, so the player walks straight into a filled-in app at the end.
//   - Less work: a step the app already knows (from Shopify, an earlier answer, a fact) is shown for a one-tap "keep",
//     or skipped. Every question has "Skip for now". Progress is saved, so it can be left and picked up again.
//   - "Get to know yourself" uses the owner's short personality check (A.knowMe, knowme.js) when that file is loaded.
//     Its answers stay with that owner on this device: the game only reads its result to show it.
//   - Voices: "Read aloud" uses the device's own speech for now (off by default). A line may name a recorded file
//     (voice:'art/voice/<id>.mp3'); when one exists it plays instead. Everything works with no sound at all.
//   - Keys: Enter or Space for the next line, 1-9 for choices, Esc to leave (progress kept).
(function(){
  'use strict';
  const A = window.SSApp; if (!A) return;
  const {h, toast} = A;
  const S = () => A.state();
  const site = () => A.site();
  const isOwner = () => S().tier === 'owner';
  const SETUP = () => { const s = S().setup[site().id] = S().setup[site().id] || {}; return s; };
  const P = () => { const s = SETUP(); s.play = s.play || {i:0, did:{}}; s.play.did = s.play.did || {}; return s.play; };
  const real = p => !/\(sample\)/.test(p.n);
  const ownerOnTeam = () => A.teamNow().some(p => p.tier === 'owner' && real(p) && p.n !== 'Owner');
  const helpers = () => A.teamNow().filter(p => p.tier !== 'owner' && real(p));
  const sampleName = n => /Blessed Fig|Upstairs stays|Sample/i.test(n || '') && !A.demo;
  const fact = k => { try { return A.facts && A.facts.has && A.facts.has(k) ? A.facts.get(k) : null; } catch(e){ return null; } };
  const setFact = async (k, v) => { if (!A.facts) return false; try { await A.facts.set(k, v, {source:'typed'}); return true; } catch(e){ toast(e.message); return false; } };
  const first = s => String(s || '').trim().split(/\s+/)[0];

  // ---------- the cast ----------
  const NAMES = {walt:'Walt', sam:'Sam', june:'June', margot:'Margot', augustus:'Augustus', roscoe:'Roscoe'};
  // Standing cut-outs (see-through webp, made with tools/cut-figure.py). Everyone else shows their framed face for now.
  const STAND = {margot:{ask:'art/cast/margot-ask.webp', thanks:'art/cast/margot-thanks.webp'}};

  // ---------- hours presets ----------
  const DAYS = ['mon','tue','wed','thu','fri','sat','sun'];
  const week = (open, from, to) => { const w = {}; DAYS.forEach(d => { w[d] = open.includes(d) ? [from, to] : null; }); return w; };
  const HOURS = [
    ['Tuesday to Saturday, 10 to 6', week(['tue','wed','thu','fri','sat'], '10:00', '18:00')],
    ['Monday to Saturday, 9 to 5', week(['mon','tue','wed','thu','fri','sat'], '09:00', '17:00')],
    ['Every day, 10 to 8', week(DAYS, '10:00', '20:00')]];

  // ---------- the scenes ----------
  // A step: {set, who, mood, say, pose?, ask?, when?(), voice?}. say may be a function (it reads live data).
  // ask: {kind:'text'|'choice'|'pin'|'custom', ...}. A step whose when() is false is passed over.
  const STEPS = [
    // 1. Out front
    {set:'shop-E', who:'walt', mood:'happy', say:'Well, look at that. A storefront with your name on it. Or it will be.'},
    {set:'shop-E', who:'walt', mood:'proud', say:'I\'m Walt. I\'ve run a shop on Main Street longer than I\'ve had this mustache. Let\'s get yours open. It takes about ten minutes, and you can stop any time.'},
    {set:'shop-E', who:'walt', mood:'thinking', id:'name',
      say:() => SETUP().name && !sampleName(SETUP().name) ? 'I see the sign says "' + SETUP().name + '". Keep it?' : 'First things first. What\'s the shop called?',
      ask:{kind:'text', ph:'Main Street Books', max:60, val:() => sampleName(site().name) ? '' : site().name,
        save:v => { if (!v) return false; SETUP().name = v; A.fillSwitchers(); return true; }}},
    {set:'shop-E', who:'walt', mood:'happy', id:'type', say:'And what kind of business is it? This picks the words the app uses and which tools start switched on.',
      ask:{kind:'choice', opts:() => Object.entries(A.D.BUSINESS_TYPES).map(([id, t]) => [id, t.name]), cur:() => site().type,
        save:v => { const st = SETUP(); if (v !== st.type && S().mods[site().id]) delete S().mods[site().id]; st.type = v; A.fillSwitchers(); return true; }}},

    // 2. At the counter: the register
    {set:'shop-C', who:'june', mood:'happy', say:'Hi! June. I do the techy stuff so you don\'t have to.'},
    {set:'shop-C', who:'june', mood:'thinking', id:'pos', say:() => SETUP().pos === 'shopify' ? 'You told me Shopify rings up your sales. Still right?' : 'What rings up your sales? If it\'s Shopify, I can pull your products, sales and stock in by myself, so you don\'t type any of it.',
      ask:{kind:'choice', opts:() => [['shopify','Shopify'],['shopify-later','Shopify, but connect later'],['none','Something else, or nothing yet']], cur:() => SETUP().pos,
        save:v => { SETUP().pos = v; return true; }}},
    {set:'shop-C', who:'june', mood:'celebrating', when:() => SETUP().pos === 'shopify', say:'Perfect. When we\'re done here I\'ll hand you the 2-minute connect. After that, sales and stock just show up.'},
    {set:'shop-C', who:'june', mood:'happy', when:() => SETUP().pos === 'none', say:'No problem. The schedule, time clock, checklists and training all work without a register.'},

    // 3. You
    {set:'shop-C', who:'walt', mood:'happy', id:'you', when:() => !ownerOnTeam(), say:'Now, who\'s the boss? Your first name, and a PIN for the store tablet. Four to six digits. You\'ll clock in with it.',
      ask:{kind:'pin', ph:'Your first name', save:async (n, pin) => { const r = await A.teamAdd({n, tier:'owner', pin, email:A.myEmail || ''}); if (r !== 'ok'){ toast(r); return false; } return true; }}},
    {set:'shop-C', who:'walt', mood:'proud', when:() => ownerOnTeam(), say:() => 'And you\'re already on the team, ' + first((A.teamNow().filter(p => p.tier === 'owner' && real(p) && p.n !== 'Owner').pop() || {}).n) + '. Your PIN works on the store tablet.'},

    // 4. Margot's office: where and when
    {set:'margot-A', who:'margot', pose:'ask', say:'Margot Vance. I keep things on paper so they don\'t live only in your head. Two quick ones, and then you never type them again.'},
    {set:'margot-A', who:'margot', pose:'ask', id:'place', say:() => fact('business.city') ? 'You\'re in ' + fact('business.city') + (fact('business.state') ? ', ' + fact('business.state') : '') + '. Still right?' : 'Where is the shop? Town and state is plenty, like "Antigo, WI".',
      ask:{kind:'text', ph:'Town, ST', max:60, val:() => fact('business.city') ? fact('business.city') + (fact('business.state') ? ', ' + fact('business.state') : '') : '',
        save:async v => { const m = /^\s*(.+?)\s*,\s*([A-Za-z]{2})\s*$/.exec(v || ''); if (!m) { toast('Type it like "Antigo, WI".'); return false; }
          return (await setFact('business.city', m[1])) && (await setFact('business.state', m[2].toUpperCase())); }}},
    {set:'margot-A', who:'margot', pose:'ask', id:'hours', say:() => fact('hours.week') ? 'I have your hours as ' + A.facts.hoursText(fact('hours.week')) + '. Keep them?' : 'When are you open? Pick one, or tell me in your own words, like "Tuesday to Saturday 10 to 6".',
      ask:{kind:'hours', save:async w => setFact('hours.week', w)}},
    {set:'margot-A', who:'margot', pose:'thanks', say:'Your checklists, the staff handbook and the time clock all use those now. That\'s the point of writing it down once.'},

    // 5. The reading nook: your first helper
    {set:'shop-B', who:'sam', mood:'happy', id:'helper', say:() => helpers().length ? 'Hey! I see ' + helpers().map(p => first(p.n)).join(' and ') + ' on the team already. Anyone else helping out?' : 'Hi, I\'m Sam! I\'m the new guy. Is there someone who helps you at the shop? I can save them a spot.',
      ask:{kind:'helper', save:async (n, tier, pin) => { const r = await A.teamAdd({n, tier, pin, email:''}); if (r !== 'ok'){ toast(r); return false; } return true; }}},

    // 6. The back room: the opening list
    {set:'shop-D', who:'sam', mood:'thinking', id:'open', when:() => !!openList().length,
      say:() => 'This is the opening list I follow every morning: ' + openList().slice(0, 4).join(', ') + (openList().length > 4 ? ', and ' + (openList().length - 4) + ' more.' : '.') + ' Does that sound like your shop?',
      ask:{kind:'choice', opts:() => [['keep','Sounds right'],['later','I\'ll change it later']], save:v => { if (v === 'later') P().did.fixOpen = true; return true; }}},

    // 7. The den: money, and getting to know yourself
    {set:'den-A', who:'augustus', mood:'happy', say:'Ah. Sit, sit. Augustus Harlan. I\'ve opened more shops than I\'ve had hot dinners, and I\'ve had a lot of hot dinners.'},
    {set:'den-A', who:'augustus', mood:'thinking', id:'margin', say:'One number before you order a single book for a customer: what margin do you need? Under that, the app gives you a nudge.',
      ask:{kind:'choice', opts:() => [['0.4','40%'],['0.5','50% (most shops)'],['0.6','60%']], cur:() => { const m = fact('money.margin_target'); return m != null ? String(m) : null; },
        save:async v => setFact('money.margin_target', +v)}},
    {set:'den-A', who:'augustus', mood:'proud', id:'knowme', when:() => !!(A.knowMe && A.knowMe.status() !== 'done' && A.knowMe.status() !== 'skipped'),
      say:'Now, the thing nobody tells you. Knowing how you work matters as much as knowing your shop. Twenty quick statements, about three minutes. What you answer stays with you on this device. Nobody else sees it, not even your staff.',
      ask:{kind:'knowme'}},
    {set:'den-A', who:'augustus', mood:'happy', when:() => !!(A.knowMe && A.knowMe.status() === 'done' && A.knowMe.result()), ask:{kind:'knowmeResult'},
      say:'Here\'s what I see. It\'s not a verdict, just a mirror.'},

    // 8. Roscoe: the papers, once
    {set:'roscoe-A', who:'roscoe', mood:'happy', say:'Roscoe Pell. I know where the lines are, and I know why you stay on the right side of them.'},
    {set:'roscoe-A', who:'roscoe', mood:'thinking', id:'papers', say:'Got your business papers handy? Your registration, tax number, seller\'s permit. Snap them once and the app fills in the forms vendors ask for. No rush. I\'ll put it on your list.',
      ask:{kind:'choice', opts:() => [['now','Put it on my list'],['skip','I\'ll find them later']], save:v => { P().did.papers = v === 'now'; return true; }}},

    // 9. Out front, lights on
    {set:'shop-E', who:'walt', mood:'celebrating', id:'done', say:() => 'That\'s it. ' + (site().name || 'Your shop') + ' is open for business. Everything you told us is already in the app. Here\'s what\'s left, in order:', ask:{kind:'finish'}}
  ];
  const openList = () => { try { return (A.facts && A.facts.checklist && A.facts.checklist('open')) || []; } catch(e){ return []; } };

  // ---------- voices ----------
  const VOICE = 'ss.playvoice';
  const voiceOn = () => { try { return localStorage.getItem(VOICE) === 'on'; } catch(e){ return false; } };
  const PITCH = {walt:0.8, sam:1.1, june:1.25, margot:1.0, augustus:0.7, roscoe:0.9};
  let audio = null;
  function speak(step, text){
    if (audio){ audio.pause(); audio = null; }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (!voiceOn()) return;
    if (step.voice){ audio = new Audio(step.voice); audio.play().catch(() => {}); return; }
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text); u.pitch = PITCH[step.who] || 1; u.rate = 1.02; speechSynthesis.speak(u);
  }

  // ---------- the stage ----------
  let root = null, stage = null, box = null, keyFn = null;
  const reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function sprite(who, step){
    const pose = step.pose && STAND[who] && STAND[who][step.pose];
    const el = h('div',{class:'plspr' + (pose ? ' stand' : ' face'), 'data-who':who});
    if (pose) el.append(h('img',{src:pose, alt:'', decoding:'async'}));
    else el.append(h('img',{src:'art/emotes/' + who + '-' + (step.mood || 'happy') + '.webp', alt:'', decoding:'async'}));
    return el;
  }
  // The speaker steps on; the last speaker stays at the side, dimmed; anyone older steps off.
  function cast(step){
    const now = [...stage.querySelectorAll('.plspr')];
    let me = now.find(x => x.dataset.who === step.who);
    const fresh = sprite(step.who, step);
    if (me){ me.replaceWith(fresh); fresh.className = me.className.replace(/ (stand|face)/, '') + (fresh.className.includes('stand') ? ' stand' : ' face'); fresh.classList.remove('dim','enter'); me = fresh; }
    else { me = fresh; me.classList.add('enter'); stage.append(me); requestAnimationFrame(() => me.classList.add('in')); }
    [...stage.querySelectorAll('.plspr')].forEach(x => { if (x !== me) x.classList.add('dim'); else x.classList.add('in'); });
    const others = [...stage.querySelectorAll('.plspr')].filter(x => x !== me);
    others.slice(0, -1).forEach(x => x.remove());
    me.classList.remove('left'); others.slice(-1).forEach(x => x.classList.add('left'));
  }

  function setScene(set){
    if (root.dataset.set === set) return;
    root.dataset.set = set;
    root.style.backgroundImage = 'url("art/sets/set-' + set + '.webp")';
    if (window.SSMusic) SSMusic.place(set); // each place has its own tune (music.js), when music is on
    stage.textContent = ''; // a new room: everyone steps off
  }

  function close(){
    if (window.SSMusic){ const g = document.querySelector('.gscene'); if (g && window.SSGame && SSGame.on()) SSMusic.place(g.dataset.set); else SSMusic.pause(); }
    if ('speechSynthesis' in window) speechSynthesis.cancel(); if (audio) audio.pause();
    document.removeEventListener('keydown', onKey); if (root) root.remove(); root = null;
    document.body.classList.remove('playing');
  }
  function onKey(e){ if (keyFn) keyFn(e); }

  function next(){ P().i++; A.save(); show(); }
  function back(){ let i = P().i - 1; while (i > 0 && STEPS[i].when && !STEPS[i].when()) i--; P().i = Math.max(0, i); A.save(); show(); }

  function show(){
    if (!root) return;
    let i = P().i;
    while (i < STEPS.length && STEPS[i].when && !STEPS[i].when()) i++;
    if (i >= STEPS.length) i = STEPS.length - 1;
    P().i = i;
    const step = STEPS[i], text = typeof step.say === 'function' ? step.say() : step.say;
    setScene(step.set); cast(step);
    const bar = root.querySelector('.plprog i'); if (bar) bar.style.width = Math.round(100 * i / (STEPS.length - 1)) + '%';
    box.textContent = '';
    const line = h('p',{class:'plline','aria-live':'polite'});
    box.append(h('span',{class:'plname'}, NAMES[step.who] || step.who), line);
    const act = h('div',{class:'plact'});
    box.append(act);
    // Lines appear quickly letter by letter; a tap shows the whole line. Reduced motion shows it at once.
    let shown = reduce() ? text.length : 0, timer = null;
    const done = () => shown >= text.length;
    const tick = () => { shown = Math.min(text.length, shown + 2); line.textContent = text.slice(0, shown); if (!done()) timer = setTimeout(tick, 16); else ready(); };
    const finish = () => { clearTimeout(timer); shown = text.length; line.textContent = text; ready(); };
    line.addEventListener('click', () => { if (!done()) finish(); });
    speak(step, text);
    let built = false;
    function ready(){ if (built) return; built = true; buildAsk(step, act); }
    keyFn = e => {
      if (e.key === 'Escape'){ e.preventDefault(); leave(); return; }
      if (!done() && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); finish(); return; }
      const n = +e.key; const opts = act.querySelectorAll('.plopt');
      if (n >= 1 && n <= opts.length && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')){ e.preventDefault(); opts[n - 1].click(); }
    };
    if (shown >= text.length){ line.textContent = text; ready(); } else tick();
  }

  // ---------- questions ----------
  function row(...k){ return h('div',{class:'plrow'}, ...k); }
  const nextBtn = (label, fn) => h('button',{class:'btn',type:'button',onclick:fn || next}, label || 'Next ▸');
  const skipBtn = () => h('button',{class:'linkbtn',type:'button',onclick:next}, 'Skip for now');
  const busy = async (btn, fn) => { btn.disabled = true; try { if (await fn()) next(); } finally { if (root) btn.disabled = false; } };

  function buildAsk(step, act){
    const a = step.ask;
    if (!a){ const b = nextBtn(); act.append(row(b)); b.focus({preventScroll:true}); return; }
    if (a.kind === 'text'){
      const inp = h('input',{type:'text', maxlength:String(a.max || 60), placeholder:a.ph || '', value:(a.val && a.val()) || '', 'aria-label':NAMES[step.who] + ' asks'});
      const go = h('button',{class:'btn',type:'button',onclick:() => busy(go, async () => a.save(inp.value.trim()))}, inp.value ? 'Keep it ▸' : 'Next ▸');
      inp.addEventListener('input', () => { go.textContent = 'Next ▸'; });
      inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); go.click(); } });
      act.append(inp, row(go, skipBtn())); inp.focus({preventScroll:true});
    }
    else if (a.kind === 'choice'){
      const cur = a.cur && a.cur();
      const list = h('div',{class:'plopts'}, a.opts().map(([v, t], k) => h('button',{class:'plopt' + (String(cur) === String(v) ? ' cur' : ''), type:'button',
        onclick:async e => { e.currentTarget.disabled = true; if (await a.save(v)) next(); else e.currentTarget.disabled = false; }}, h('kbd',null, String(k + 1)), t, String(cur) === String(v) ? h('span',{class:'plnow'},' (now)') : null)));
      act.append(list, row(skipBtn())); const f = list.querySelector('.cur') || list.querySelector('.plopt'); if (f) f.focus({preventScroll:true});
    }
    else if (a.kind === 'pin'){
      const n = h('input',{type:'text', maxlength:'40', autocomplete:'given-name', placeholder:a.ph, 'aria-label':'Your first name'});
      const pin = h('input',{type:'password', inputmode:'numeric', pattern:'\\d{4,6}', maxlength:'6', autocomplete:'off', placeholder:'PIN', 'aria-label':'Your PIN, 4 to 6 digits'});
      const go = h('button',{class:'btn',type:'button',onclick:() => busy(go, async () => a.save(n.value.trim(), pin.value.trim()))}, 'Next ▸');
      act.append(row(n, pin), row(go, skipBtn())); n.focus({preventScroll:true});
    }
    else if (a.kind === 'hours'){
      const cur = fact('hours.week');
      const list = h('div',{class:'plopts'},
        cur ? h('button',{class:'plopt cur',type:'button',onclick:next}, h('kbd',null,'1'), 'Keep ' + A.facts.hoursText(cur)) : null,
        HOURS.map(([t, w], k) => h('button',{class:'plopt',type:'button',onclick:async e => { e.currentTarget.disabled = true; if (await a.save(w)) next(); else e.currentTarget.disabled = false; }}, h('kbd',null, String(k + (cur ? 2 : 1))), t)));
      const say = h('input',{type:'text', maxlength:'120', placeholder:'Or say it: Tuesday to Saturday 10 to 6, closed Sunday', 'aria-label':'Your hours in your own words'});
      const go = h('button',{class:'btn ghost',type:'button',onclick:() => busy(go, async () => {
        const hit = (A.facts.parse(say.value, {}) || []).find(x => x.key === 'hours.week');
        if (!hit){ toast('I didn\'t catch the hours. Try "Monday to Friday 9 to 5".'); return false; }
        return a.save(hit.val); })}, 'Use these');
      say.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); go.click(); } });
      act.append(list, row(say, go), row(skipBtn()));
      const f = list.querySelector('.plopt'); if (f) f.focus({preventScroll:true});
    }
    else if (a.kind === 'helper'){
      const n = h('input',{type:'text', maxlength:'40', placeholder:'Their first name', 'aria-label':'Their first name'});
      const lvl = h('select',{'aria-label':'Their level'}, ['staff','lead','manager'].map(t => h('option',{value:t}, A.tierName(t))));
      const pin = h('input',{type:'password', inputmode:'numeric', maxlength:'6', autocomplete:'off', placeholder:'Their PIN', 'aria-label':'Their PIN, 4 to 6 digits'});
      const go = h('button',{class:'btn',type:'button',onclick:() => busy(go, async () => a.save(n.value.trim(), lvl.value, pin.value.trim()))}, 'Add them ▸');
      act.append(row(n, lvl, pin), row(go, h('button',{class:'linkbtn',type:'button',onclick:next}, helpers().length ? 'That\'s everyone' : 'Just me for now')));
      n.focus({preventScroll:true});
    }
    else if (a.kind === 'knowme') knowme(step, act);
    else if (a.kind === 'knowmeResult'){
      const r = A.knowMe.result() || [];
      act.append(h('ul',{class:'plknow'}, r.map(x => h('li',null, h('b',null, x.name + ' (' + x.level + '): '), x.good, x.watch ? h('span',null,' Watch for: ' + x.watch) : null,
        x.hire ? h('span',{class:'small muted'},' Hire beside you: ' + x.hire + '.') : null))),
        h('p',{class:'small muted'}, '🔒 Only you see this. It stays on this device. It isn\'t shared with staff, sent to an AI or used in hiring.'));
      const sug = (A.knowMe.suggest && A.knowMe.suggest()) || [];
      if (sug.length) act.append(h('p',{class:'small'}, 'Settings that may suit you (nothing changes unless you tick it):'),
        h('div',{class:'plopts'}, sug.map(s => s.set ? h('label',{class:'plopt'}, h('input',{type:'checkbox', checked:!!s.on, onchange:e => s.set(e.target.checked)}), ' ' + s.t, h('span',{class:'small muted'}, ' ' + s.why))
          : h('p',{class:'small'}, h('a',{href:s.href, onclick:() => close()}, s.t), ' ', h('span',{class:'muted'}, s.why)))));
      const b = nextBtn(); act.append(row(b)); b.focus({preventScroll:true});
    }
    else if (a.kind === 'finish') finale(act);
  }

  // The owner's short personality check, one statement at a time, in the den.
  function knowme(step, act){
    const K = A.knowMe;
    const start = h('button',{class:'btn',type:'button',onclick:() => ask()}, 'Let\'s do it ▸');
    act.append(row(start, h('button',{class:'linkbtn',type:'button',onclick:() => { K.skip(); next(); }}, 'Not now')));
    start.focus({preventScroll:true});
    function ask(){
      const it = K.next(); if (!it){ next(); return; }
      const line = box.querySelector('.plline'); const total = K.items.length, at = K.items.findIndex(x => x.id === it.id) + 1;
      line.textContent = '"' + it.t + '"';
      act.textContent = '';
      act.append(h('p',{class:'small muted'}, at + ' of ' + total + ' · How much is this you?'),
        h('div',{class:'plopts scale'}, K.scale.map(([v, t]) => h('button',{class:'plopt',type:'button',onclick:() => { K.answer(it.id, v); ask(); }}, h('kbd',null, String(v)), t))),
        row(h('button',{class:'linkbtn',type:'button',onclick:() => next()}, 'Finish later')));
      const f = act.querySelector('.plopt'); if (f) f.focus({preventScroll:true});
    }
  }

  // The end: what was filled in, and the short list of what's left, each one tap away.
  function finale(act){
    const st = SETUP(); st.quick = st.quick || {}; st.quick.done = true; P().done = true; A.save(true);
    if (A.trial) try { A.trial.setupDone(); } catch(e){}
    const left = [];
    if (st.pos === 'shopify') left.push(['Connect Shopify (2 minutes)', '#/shopify']);
    if (P().did.papers) left.push(['Snap your business papers', '#/papers']);
    if (P().did.fixOpen) left.push(['Make the opening list yours', '#/checklists']);
    left.push(['Set up the store tablet', '#/start']);
    act.append(h('ol',{class:'plleft'}, left.map(([t, href]) => h('li',null, h('a',{href, onclick:() => close()}, t)))),
      row(h('a',{class:'btn',href:'#/home',onclick:() => close()}, 'Go to my shop ▸'), h('button',{class:'linkbtn',type:'button',onclick:() => { P().i = 0; P().done = false; A.save(); show(); }}, 'Play it again')));
  }

  function leave(){ close(); if (location.hash.startsWith('#/play')) location.hash = '#/home'; }

  function open(){
    if (root) return;
    root = h('div',{class:'play', role:'dialog', 'aria-modal':'true', 'aria-label':'Opening Day'});
    stage = h('div',{class:'plstage','aria-hidden':'true'});
    box = h('section',{class:'plbox'});
    const vbtn = h('button',{class:'plbtn',type:'button','aria-pressed':String(voiceOn()), title:'Read lines aloud',
      onclick:() => { try { localStorage.setItem(VOICE, voiceOn() ? 'off' : 'on'); } catch(e){} vbtn.setAttribute('aria-pressed', String(voiceOn())); vbtn.textContent = voiceOn() ? '🔊' : '🔈'; if (!voiceOn() && 'speechSynthesis' in window) speechSynthesis.cancel(); }}, voiceOn() ? '🔊' : '🔈');
    const top = h('div',{class:'pltop'},
      h('span',{class:'pltitle'}, 'Opening Day'),
      h('span',{class:'plprog','aria-hidden':'true'}, h('i')),
      h('button',{class:'plbtn',type:'button',title:'Back one line',onclick:back}, '◂'),
      vbtn,
      window.SSMusic ? SSMusic.button('plbtn') : null,
      h('button',{class:'plbtn',type:'button',title:'Leave (your progress is saved)',onclick:leave}, '✕'));
    root.append(top, stage, box);
    document.body.append(root); document.body.classList.add('playing');
    document.addEventListener('keydown', onKey);
    show();
  }

  function view(v){
    if (!isOwner()){ v.append(A.needLevel('owner','Opening Day')); return; }
    v.append(h('div',{class:'head'}, h('span',{class:'eyebrow'},'Set up your store'), h('h1',null,'Opening Day')),
      h('div',{class:'card'}, h('p',null,'Your store\'s setup, played as a short story with the cast. About ten minutes. Everything you answer goes straight into the app, and you can leave and come back.'),
        h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:open}, P().i ? 'Keep playing' : 'Play'), h('a',{class:'btn ghost',href:'#/start'}, 'Plain setup instead'))));
    open();
  }

  // Leaving by the back button or a link closes the game (progress is kept).
  window.addEventListener('hashchange', () => { if (root && !location.hash.startsWith('#/play')) close(); });
  A.play = {open, steps:STEPS};
  A.register({id:'setup', name:'Setup', what:'Location name, business type and role names.', tiers:['owner'],
    views:{play:{t:'Opening Day', ic:'🎬', render:view, area:'settings', group:'This store'}}});
})();
