// Staying safe at the store (Christian, Dec 7 2026): the tools behind the "Staying safe and well thought of" lessons
// (staysafe-data.js).
//   #/downstairs  "Going downstairs" check-in. Tap before taking someone to the basement or a back room: a timer runs
//                 (a bar stays on top of every screen). Not back by the end, the phone buzzes and asks "Are you OK?",
//                 with one tap to text your check-in person (the phone's own Messages, with the words filled in) or
//                 call 911. Also "I've opened" / "I've locked up" texts. The person and minutes stay on this device.
//                 The app can't send a text by itself: it opens Messages with the words ready, and says so.
//   #/safetyplan  The store safety plan: exits, first aid, panic buttons, cameras, cash limit, who staff text, the
//                 basement rule, the store's weapons policy (owner picks; the app never recommends one), whether the
//                 store carries 18+ items. Everyone can read it; a manager or the owner edits it (weapons policy: owner).
//   #/safetyprint One-page emergency plan to print: 911 address line, shooter / fire / robbery / theft / hurt, and this
//                 store's exits, hide room, meet spot and people upstairs from the plan (Dec 9 2026).
//   #/safetysign  The no-weapons sign at the size Wisconsin law needs (at least 5 x 7 inches), to print.
//   #/incidents   Incident and trespass log. Managers and the owner keep the full log (private area: handmoney, never
//                 on staff phones). Staff see only the "Please get a manager" list (a short description, no notes),
//                 and can write a quick report that a manager moves into the private log.
//   A.edgyWatch(textarea)  under a post's caption: a warning (never a block) when the words read political or edgy.
// Data: staysafe[site] = {plan, dontServe:[{id, since, desc}], reports:[{id, at, by, kind, what}]} (shared);
//       handmoney[site].incidents = [{id, date, time, kind, what, desc, toldLeave, police, report, by, at}] (private).
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, isoDay} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => (RANK[S().tier] || 1) >= 3;
  const isOwner = () => S().tier === 'owner';
  const today = () => isoDay(new Date());
  const uid = () => (A.uid ? A.uid() : 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  const site = () => S().site;
  const X = () => { const s = S(); s.staysafe = s.staysafe || {}; const x = s.staysafe[site()] = s.staysafe[site()] || {};
    x.plan = x.plan || {}; x.dontServe = x.dontServe || []; x.reports = x.reports || []; return x; };
  const LOG = () => { const s = S(); s.handmoney = s.handmoney || {}; const m = s.handmoney[site()] = s.handmoney[site()] || {};
    m.incidents = m.incidents || []; return m.incidents; };
  const put = (el, ...kids) => { el.append(...kids.filter(k => k != null)); return el; };
  const helpNew = () => !(A.helpLevel && A.helpLevel() === 'expert');

  // ---------- Going downstairs (this device only) ----------
  const DKEY = 'ss-downstairs';
  const D = () => { try { return JSON.parse(localStorage.getItem(DKEY)) || {}; } catch(e){ return {}; } };
  const saveD = d => { try { localStorage.setItem(DKEY, JSON.stringify(d)); } catch(e){} };
  const fmtClock = ms => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const hhmm = t => A.clockAt(t);
  const left = r => r.start + r.mins * 60000 - Date.now();
  const smsHref = (phone, body) => 'sms:' + String(phone || '').replace(/[^\d+]/g, '') + '?&body=' + encodeURIComponent(body);
  const storeName = () => (A.site && A.site().name) || 'the store';
  const overdueText = r => 'Checking in from ' + storeName() + ': I went downstairs at ' + hhmm(r.start) + (r.note ? ' (' + r.note + ')' : '') + ' and haven\'t tapped back up. Please call me.';

  function startDown(mins, note){ const d = D(); d.running = {start:Date.now(), mins, note:note || ''}; d.mins = mins; d.alerted = false; saveD(d); tick(); }
  function stopDown(){ const d = D(); delete d.running; d.alerted = false; saveD(d); tick(); }
  function moreTime(n){ const d = D(); if (d.running){ d.running.mins += n; d.alerted = false; saveD(d); } tick(); }
  function beep(){ try { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = new C(), o = c.createOscillator(), g = c.createGain();
    o.frequency.value = 880; o.connect(g); g.connect(c.destination); g.gain.value = 0.2; o.start(); o.stop(c.currentTime + 0.6); } catch(e){} }

  let bar = null, timer = null;
  function tick(){
    const d = D(), r = d.running;
    if (!r){ if (bar){ bar.remove(); bar = null; } if (timer){ clearInterval(timer); timer = null; } return; }
    if (!timer) timer = setInterval(tick, 1000);
    if (bar && !bar.isConnected) bar = null;
    if (!bar){ bar = h('div',{class:'downbar', role:'status'}); document.body.append(bar); }
    const ms = left(r), late = ms <= 0;
    bar.classList.toggle('late', late);
    bar.replaceChildren(...[
      h('span',null, late ? '⏰ Are you OK? You went downstairs at ' + hhmm(r.start) + '.' : '🔦 Downstairs · ' + fmtClock(ms) + ' left'),
      h('button',{class:'btn sm', type:'button', onclick:() => { stopDown(); toast('Welcome back up.'); if (location.hash === '#/downstairs') A.route(); }}, 'I\'m back up'),
      late && d.person && d.person.phone ? h('a',{class:'btn ghost sm', href:smsHref(d.person.phone, overdueText(r))}, 'Text ' + (d.person.name || 'my person')) : null,
      !late ? h('button',{class:'linkbtn small', type:'button', onclick:() => moreTime(5)}, '+5 min') : null].filter(Boolean));
    if (late && !d.alerted){ d.alerted = true; saveD(d);
      try { navigator.vibrate && navigator.vibrate([400, 200, 400, 200, 400]); } catch(e){}
      beep();
      try { if (window.Notification && Notification.permission === 'granted') new Notification('Are you OK?', {body:'You went downstairs at ' + hhmm(r.start) + '. Tap I\'m back up, or text your person.'}); } catch(e){} }
  }

  function downView(v){
    const d = D(), r = d.running, p = d.person || {}, plan = X().plan;
    v.append(head('Run the shift', 'Going downstairs', 'Tap before you take someone to the basement or a back room. If you\'re not back up in time, your phone asks if you\'re OK.'));
    if (r){
      const late = left(r) <= 0;
      v.append(h('div',{class:'card' + (late ? ' warn' : ''), role:late ? 'alert' : null},
        h('h2',null, late ? 'Are you OK?' : 'You\'re downstairs'),
        h('p',null, 'Since ' + hhmm(r.start) + (r.note ? ' · ' + r.note : '') + '. ' + (late ? 'Your time is up.' : fmtClock(left(r)) + ' left.')),
        h('div',{class:'row'},
          h('button',{class:'btn', type:'button', onclick:() => { stopDown(); toast('Welcome back up.'); A.route(); }}, 'I\'m back up'),
          h('button',{class:'btn ghost', type:'button', onclick:() => { moreTime(5); A.route(); }}, '+5 minutes'),
          p.phone ? h('a',{class:'btn ghost', href:smsHref(p.phone, overdueText(r))}, 'Text ' + (p.name || 'my person')) : null,
          h('a',{class:'btn ghost', href:'tel:911'}, 'Call 911')),
        helpNew() && p.phone ? h('p',{class:'small muted'}, 'The text button opens your phone\'s Messages with the words filled in; you tap Send. The app can\'t send a text by itself.') : null));
    } else {
      const note = h('input',{type:'text', maxlength:'80', placeholder:A.words().isBook ? 'Optional: who with, what for ("customer, manga order")' : 'Optional: who with, what for ("customer, looking for a chair")', 'aria-label':'Who with or what for'});
      const minsSel = h('select',{'aria-label':'Minutes'}, [5, 10, 15, 20, 30].map(m => h('option',{value:m, selected:(d.mins || 15) === m}, m + ' minutes')));
      v.append(h('div',{class:'card'},
        h('h2',null,'Start the timer'), h('label',{class:'f'}, 'Back up within', minsSel), note,
        h('div',{class:'row'}, h('button',{class:'btn', type:'button', onclick:() => {
          startDown(+minsSel.value, note.value.trim());
          try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch(e){}
          toast('Timer on. Tap I\'m back up when you\'re back.'); A.route(); }}, '🔦 Going downstairs')),
        plan.basement ? h('p',{class:'small'}, h('b',null,'Store rule: '), BASEMENT[plan.basement] || plan.basement) : null,
        helpNew() ? h('p',{class:'small muted'}, 'Not comfortable with this person? Bring the book up instead: "Let me grab it for you, it\'s a maze down there." That\'s always allowed.') : null));
    }
    // check-in person + open/close texts
    const pf = h('form',{class:'card grid'}, h('h2',null,'Your check-in person'),
      h('p',{class:'small muted'}, 'Someone who\'d come or call if you didn\'t check in. Saved on this device only.' + (plan.checkin ? ' The store suggests: ' + plan.checkin + '.' : '')),
      h('label',{class:'f'}, 'Name', h('input',{type:'text', name:'name', maxlength:'40', value:p.name || ''})),
      h('label',{class:'f'}, 'Phone (for texts)', h('input',{type:'tel', name:'phone', maxlength:'20', value:p.phone || ''})),
      h('div',{class:'row'}, h('button',{class:'btn ghost sm', type:'submit'}, 'Save')));
    pf.addEventListener('submit', e => { e.preventDefault(); const f = new FormData(pf), dd = D();
      dd.person = {name:String(f.get('name') || '').trim(), phone:String(f.get('phone') || '').trim()}; saveD(dd); toast('Saved on this phone.'); A.route(); });
    v.append(pf);
    if (p.phone) v.append(h('div',{class:'card'}, h('h2',null,'Open and close'), h('p',{class:'small muted'}, 'One tap each: somebody knows when you\'re alone in the store.'),
      h('div',{class:'row'},
        h('a',{class:'btn ghost sm', href:smsHref(p.phone, 'Opened ' + storeName() + ' at ' + hhmm(Date.now()) + '. All good.')}, 'Text: I\'ve opened'),
        h('a',{class:'btn ghost sm', href:smsHref(p.phone, 'Locked up ' + storeName() + ' at ' + hhmm(Date.now()) + '. Heading home.')}, 'Text: I\'ve locked up'))));
  }

  // ---------- Store safety plan ----------
  const BASEMENT = {any:'Anyone may take customers to the basement and back rooms (timer on).', two:'Take customers down only when two people are working; alone, bring the book up.',
    none:'No customers downstairs: bring the book up.'};
  const WEAPONS = {none:['No weapons in the store','The sign is posted at every entrance.'], owner:['Owner\'s choice only','Staff and customers: no weapons while working here; the owner decides for themselves.'],
    licensed:['Licensed carry allowed','Anyone with a Wisconsin carry license may carry, concealed. Staff tell the owner if they do.'], unset:['Not decided yet','']};
  const FIELDS = [['exits','Exits','Front door; back door to the alley'],['firstAid','First aid kit','Under the counter'],['extinguisher','Fire extinguishers','By the back door and at the basement stairs'],
    ['panic','Panic buttons or alarm','Under the counter; basement stairs'],['cameras','Cameras','Front door, counter, basement stairs (screen at the counter)'],
    ['cashLimit','Most cash in the drawer','$100; extra goes in the drop safe'],['checkin','Who staff text at open and close','The owner'],
    ['address','Address to tell 911','100 Main St, at the corner of Elm; front door on Main'],['policeLine','Police non-emergency number','555-555-0100'],
    ['hide','Hide room (locks from inside)','Back office: solid door, lock, desk to push against it'],['basementHide','If you\'re downstairs','Far corner behind the last shelf, out of sight of the stairs'],
    ['meet','Meet spot outside','Across the street by the bank'],['upstairs','People upstairs or next door, and how to warn them','Guests in the apartments: text them, knock on their door']];
  // The one-page emergency plan (#/safetyprint, Dec 9 2026): what to do, with this store's own places filled in.
  const PRINT_DO = [
    ['🚨 Someone shooting or threatening with a gun', ['Run: get out the nearest safe way. Leave your things.', 'Can\'t? Hide: lock and block the door, lights off, phone silent, stay quiet.', 'Fight only as a last resort, with others, all in.', 'Call 911 when safe. Police come: empty hands up, do what they say.'], ['hide','basementHide','exits']],
    ['🔥 Fire or smoke', ['Get everyone out, people upstairs too. Don\'t stop for stock.', 'Call 911 from outside.', 'Go to the meet spot and count heads.'], ['exits','meet','extinguisher']],
    ['💵 Robbery', ['Hand it over. Stay calm, hands visible.', 'Call 911 when they\'re gone, then the manager.', 'Write down what they looked like and which way they went.'], ['panic']],
    ['🫳 Someone pockets something', ['Offer: "Want me to ring that up, or should I put it back?"', 'They run? Let them go. Never grab, block or chase.', 'Write it down, save the clip, tell the person in charge.'], []],
    ['🩹 Someone is hurt', ['Call 911 for anything serious.', 'Bleeding: press hard with anything and keep pressing.', 'Tell the manager the same day.'], ['firstAid']]];
  function printView(v){
    const P = X().plan, lbl = Object.fromEntries(FIELDS.map(([k, t]) => [k, t]));
    v.classList.add('signview', 'planprint');
    v.append(h('div',{class:'row noprint'}, h('button',{class:'btn', type:'button', onclick:() => window.print()}, '🖨️ Print'),
      h('a',{class:'btn ghost', href:'#/safetyplan'}, 'Back to the plan'), isMgr() ? h('a',{class:'btn ghost', href:'#/safetyplan/edit'}, 'Fill in the blanks') : null));
    const missing = ['address','exits','hide','meet'].filter(k => !P[k]);
    if (missing.length && isMgr()) v.append(h('p',{class:'small muted noprint'}, 'Still blank: ' + missing.map(k => lbl[k].toLowerCase()).join(', ') + '. Fill them in on the safety plan so the printed page shows them.'));
    const blank = '____________________';
    const sheet = h('div',{class:'signsheet pp'},
      h('h1',{class:'pp-t'}, 'Emergency plan: ' + storeName()),
      h('div',{class:'pp-911'}, h('b',null,'911: '), 'say "', h('b',null, P.address || blank), '"', P.policeLine ? h('span',null, ' · Police non-emergency: ', h('b',null, P.policeLine)) : null),
      h('div',{class:'pp-grid'}, PRINT_DO.map(([t, list, keys]) => h('section',{class:'pp-box'}, h('h2',null,t), h('ol',null, list.map(x => h('li',null,x))),
        keys.filter(k => P[k]).map(k => h('p',{class:'pp-here'}, h('b',null, lbl[k] + ': '), P[k]))))),
      h('div',{class:'pp-where'}, h('h2',null,'Where things are'), h('dl',null,
        ['exits','hide','basementHide','meet','firstAid','extinguisher','panic','upstairs','checkin'].flatMap(k => [h('dt',null,lbl[k]), h('dd',null, P[k] || blank)]))),
      h('p',{class:'pp-rules'}, h('b',null,'Always: '), 'Never alone with a child out of sight. ', A.words().isBook || P.basement ? A.ownWords(BASEMENT[P.basement] || 'Use the Going downstairs timer.') : '', ' Exits are never locked or blocked while people are inside.'),
      h('p',{class:'pp-foot'}, (P.reviewed ? 'Plan last looked over ' + P.reviewed + '. ' : '') + 'Walk it through with every new person, and once a year.'));
    v.append(sheet);
  }

  function planView(v){
    const x = X(), P = x.plan, edit = isMgr() && (A.param && A.param() === 'edit');
    v.append(head('This store', 'Store safety plan', 'Where everything is, what we do, and the store\'s rules. Everyone can read it.'));
    if (!edit){
      const filled = FIELDS.filter(([k]) => P[k]);
      const card = h('div',{class:'card'}, h('h2',null,'Where things are'),
        filled.length ? h('dl',{class:'kv'}, filled.flatMap(([k, t]) => [h('dt',null,t), h('dd',null,P[k])])) : h('p',{class:'muted'}, isMgr() ? 'Nothing filled in yet. Tap Edit the plan.' : 'The manager hasn\'t filled this in yet.'));
      v.append(card);
      const W = WEAPONS[P.weapons || 'unset'];
      v.append(h('div',{class:'card'}, h('h2',null,'Store rules'),
        ...(A.noCounter() ? [ // k08: there is no store to keep safe, so the plan says what to do at someone's home
          h('p',null, h('b',null,'Unsafe home: '), 'Leave. You don\'t need a reason. Get to your car, call your boss. In danger: 911.'),
          h('p',null, h('b',null,'Check in and out: '), 'Text your check-in person at each address, when you get there and when you leave.')]
        : A.words().isBook ? [
          h('p',null, h('b',null,'Basement and back rooms: '), BASEMENT[P.basement] || 'Use the Going downstairs timer; bring the book up when in doubt.'),
          h('p',null, h('b',null,'Kids: '), 'Never alone with a child in the basement or a closed room. Bring the parent, or bring the book up.')]
        : [P.basement ? h('p',null, h('b',null,'Basement and back rooms: '), A.ownWords(BASEMENT[P.basement] || '')) : null,
          h('p',null, h('b',null,'Kids: '), 'Never alone with a child in a back room or a closed room. Bring the parent.')]),
        h('p',null, h('b',null,'Robbery: '), 'Hand it over. Stay safe. Call 911 when it\'s safe, then the manager.'),
        h('p',null, h('b',null,'Weapons: '), W[0] + (W[1] ? '. ' + W[1] : '')),
        P.adult ? h('p',null, h('b',null,'18+ section: '), 'Nobody under 18 in it; ID anyone who looks under 25 buying from it.') : null,
        h('p',{class:'small muted'}, [P.reviewed ? 'Last looked over ' + P.reviewed + '.' : null, P.police ? 'Police security walk-through: ' + P.police + '.' : null].filter(Boolean).join(' ') || null),
        h('div',{class:'row'},
          A.viewOn('downstairs') ? h('a',{class:'btn ghost sm', href:'#/downstairs'}, '🔦 Going downstairs') : null,
          h('a',{class:'btn ghost sm', href:'#/safetyprint'}, '🗺️ One-page emergency plan'),
          isMgr() ? h('a',{class:'btn ghost sm', href:'#/incidents'}, 'Incident log') : null,
          P.weapons === 'none' && isMgr() ? h('a',{class:'btn ghost sm', href:'#/safetysign'}, '🖨️ Print the no-weapons sign') : null,
          isMgr() ? h('a',{class:'btn sm', href:'#/safetyplan/edit'}, 'Edit the plan') : null)));
      if (isMgr() && helpNew() && !P.police) v.append(h('p',{class:'small muted'}, 'Free help: many police departments will walk through a store and suggest lighting, camera and layout fixes. Call the non-emergency line and ask for a business security check. CISA also does a free walk-through (SAFE), and local police can teach a free Avoid, Deny, Defend class. ', h('a',{href:'#/lesson/emergplan'}, 'Plan your building')));
      return;
    }
    const f = h('form',{class:'card grid'}, h('h2',null,'Edit the plan'),
      ...FIELDS.map(([k, t, ph]) => h('label',{class:'f'}, t, h('input',{type:'text', name:k, maxlength:'160', value:P[k] || '', placeholder:'e.g. ' + ph}))),
      h('label',{class:'f'}, 'Basement and back rooms', h('select',{name:'basement'}, h('option',{value:''}, 'Pick one'), Object.entries(BASEMENT).map(([k, t]) => h('option',{value:k, selected:P.basement === k}, t)))),
      h('fieldset',{class:'f'}, h('legend',null, 'Weapons policy' + (isOwner() ? '' : ' (the owner sets this)')),
        h('p',{class:'small muted'}, 'Your choice. The app doesn\'t recommend one. ', h('a',{href:'#/lesson/protect'}, 'Options and Wisconsin law')),
        Object.entries(WEAPONS).map(([k, w]) => h('label',{class:'checkrow'}, h('input',{type:'radio', name:'weapons', value:k, checked:(P.weapons || 'unset') === k, disabled:!isOwner()}), w[0]))),
      h('label',{class:'checkrow'}, h('input',{type:'checkbox', name:'adult', checked:!!P.adult}), 'We carry 18+ items'),
      h('label',{class:'f'}, 'Police security walk-through (date, optional)', h('input',{type:'date', name:'police', value:P.police || ''})),
      h('div',{class:'row'}, h('button',{class:'btn', type:'submit'}, 'Save the plan'), h('a',{class:'btn ghost', href:'#/safetyplan'}, 'Cancel')));
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f);
      FIELDS.forEach(([k]) => { P[k] = String(d.get(k) || '').trim(); });
      P.basement = d.get('basement') || ''; P.adult = !!d.get('adult'); P.police = d.get('police') || '';
      if (isOwner()) P.weapons = d.get('weapons') || 'unset';
      P.reviewed = today(); P.by = A.me ? A.me() : '';
      A.save(); toast(P.adult ? 'Saved. Check your town\'s zoning code for its "adult business" line too.' : 'Saved. Everyone can read it now.'); A.go('safetyplan'); });
    v.append(f);
  }

  function signView(v){
    v.classList.add('signview');
    v.append(head('This store', 'No-weapons sign', 'Wisconsin: at least 5 by 7 inches, in a prominent place near every entrance, where people will see it. Print one per entrance.'));
    v.append(h('div',{class:'signsheet'}, h('div',{class:'nosign'},
      h('div',{class:'nosign-ic', 'aria-hidden':'true'}, '🚫'),
      h('div',{class:'nosign-t'}, 'No weapons'),
      h('div',{class:'nosign-s'}, 'Firearms and other weapons are not allowed in this store.'),
      h('div',{class:'nosign-n'}, storeName()))));
    v.append(h('div',{class:'row noprint'}, h('button',{class:'btn', type:'button', onclick:() => window.print()}, '🖨️ Print'), h('a',{class:'btn ghost', href:'#/safetyplan'}, 'Back to the plan')));
    if (helpNew()) v.append(h('p',{class:'small muted noprint'}, 'This is Wisconsin\'s sign; other states set their own wording and size. It prints at 5 x 7 inches; check the printed size with a ruler. It doesn\'t cover guns left in cars in your lot (Wis. Stat. 943.13).'));
  }

  // ---------- Incident and trespass log ----------
  const KINDS = {minor:'Under 18 in the 18+ area', smoke:'Smoking or drugs inside', unruly:'Unruly or threatening', theft:'Theft or suspected theft',
    trespass:'Came back after being told not to', pushback:'Harassment, vandalism or threats against the store',
    hurt:'Someone got hurt', broke:'Something broke in a client\'s home', sick:'Customer got sick', temp:'Equipment or temperature problem', other:'Something else'};
  // k03, k06 (Jan 1 2027): a café and a cleaning company had no kind that fit, and "Under 18 in the 18+ area" was picked
  // for everyone. Each business sees its own kinds first, nothing is picked, and the new ones say what to do now.
  const KIND_FOR = {hurt:{not:['bookstore']}, minor:{only:['bookstore']}, broke:{only:['nocounter']}, sick:{only:['cafe']}, temp:{only:['cafe']}};
  const kindsHere = () => { const L = Object.keys(KINDS).filter(k => A.suits(KIND_FOR[k]));
    return L.filter(k => KIND_FOR[k] && k !== 'minor').concat(L.filter(k => !KIND_FOR[k] || k === 'minor')); };
  // The local health department: dhs.wisconsin.gov/foodborne (report suspected food poisoning to it). Cold food 41°F or
  // colder: FDA Food Code, already on the café's What it takes page.
  // When to call OSHA (8 hours for a death; 24 hours for a hospital stay, amputation or eye loss): https://www.osha.gov/report
  const KIND_NOW = {
    hurt:['Bad injury, or not sure? Call 911 first.', 'Stay with them. Bleeding: press hard with a clean cloth and keep pressing.', 'Get the first aid kit. Move them only if it isn\'t safe where they are.', 'Tell the manager now, even if it seems small.', 'Then write down what happened here, while you remember.'],
    broke:['Stop and take a photo before you clean it up.', 'Tell the manager now, today at the latest.', 'The manager calls the client the same day. Don\'t promise to pay or replace it yourself.', 'Keep the pieces until the manager says.'],
    sick:['Be kind. Don\'t guess the cause and don\'t argue.', 'Write down what they ate or drank, the day and time, and a phone number if they offer it.', 'Set the same food aside, marked "Do not use". Don\'t throw it out yet.', 'Tell the manager now. The manager calls the local health department for what to do next.'],
    temp:['Take the temperature and write it down with the time.', 'Move cold food to a fridge that reads 41°F or colder.', 'Not sure how long it was warm? Don\'t serve it. Set it aside and ask the manager.', 'Put a note on the machine so nobody uses it, and tell the manager now.']};

  // k06 (round 2): the owner was told to "call the manager or the owner". What the person in charge does next.
  const KIND_BOSS = {
    hurt:['911 first if it is bad or you are not sure.', 'Fix or block off what hurt them, and take a photo.', 'Was it someone who works here? Call your workers\' compensation insurance today.', 'A worker who dies: call OSHA within 8 hours. A worker who stays in the hospital, or loses a body part or an eye: within 24 hours. 1-800-321-6742.', 'Was it a customer? Call your insurance agent today. Don\'t promise to pay.'],
    broke:['Call the customer today, before they find it. Say what happened and that you will make it right.', 'See it or get a photo, and agree: repair, replace or pay. Get a price first.', 'More than you want to pay? Ask your insurance agent before you promise anything.', 'Put what you agreed in a text or email, and keep the receipt.', 'Come back here and mark it settled.'],
    sick:['Ask kindly what they had, when, and when they felt sick. Don\'t say it was your food, and don\'t say it wasn\'t.', 'Set the same food aside, marked "Do not use", and check today\'s fridge readings on Checklists.', 'Call your local health department and do what they say.', 'Anyone on the team sick too? They go home.'],
    temp:['Move cold food to a fridge that reads 41°F or colder.', 'Decide on the food: the steps are in the full answer below.', 'Put a note on the machine and call for the repair.', 'Write the next good reading on Checklists.']};
  const BOSS_LINK = {hurt:['#/away/hurt', 'Someone got hurt: the steps ›'], broke:['#/away/brokehome', 'What to say to the customer ›'], temp:['#/away/coolwarm', 'The cooler is too warm: the full answer ›']};
  // k03, k06 (round 2): a broken lamp asked what the person looked like. Each of these kinds asks its own questions; the
  // ones about a person (looks, told to leave, police) stay for the rest. [key, label, type, managers only].
  const SETTLED = {'':'Not settled yet', repaired:'Repaired', replaced:'Replaced', paid:'Paid them', insurance:'With the insurance', none:'They asked for nothing'};
  const KIND_F = {
    hurt:[['client', 'Who got hurt (name, and if they work here)', 'text'], ['item', 'What got hurt, like left hand', 'text'], ['place', 'Where it happened', 'text'], ['aid', 'What was done (first aid, 911, went home)', 'text']],
    broke:[['client', 'Which customer or house', 'house'], ['address', 'Address', 'text', 1], ['item', 'What broke', 'text'], ['cost', 'What it costs to fix or replace, in $', 'money', 1], ['settled', 'Settled?', 'settled', 1]],
    sick:[['item', 'What they ate or drank', 'text'], ['ate', 'When they had it (day and time)', 'text'], ['felt', 'When they started to feel sick', 'text'], ['phone', 'Their phone number, if they gave it', 'tel', 1]],
    temp:[['item', 'Which fridge or machine', 'text'], ['temp', 'What it read, in °F', 'text']]};
  const houses = () => (((S().upkeep || {})[site()] || {}).units || []);
  const houseAddr = n => ((((S().upkeep || {})[site()] || {}).info || {})[n] || {}).address || '';
  function kindFields(k, was){ const f = {}, els = (KIND_F[k] || []).filter(x => !x[3] || isMgr()).map(([key, label, type]) => {
      const val = (was || {})[key] == null ? '' : String(was[key]);
      const el = f[key] = type === 'settled' ? h('select', null, Object.entries(SETTLED).map(([x, t]) => h('option', {value:x, selected:x === val}, t)))
        : h('input', Object.assign({type:type === 'money' ? 'number' : type === 'tel' ? 'tel' : 'text', maxlength:'160', value:val}, type === 'money' ? {min:'0', step:'0.01', inputmode:'decimal'} : {}, type === 'house' ? {list:'inc-houses'} : {}));
      if (type === 'house') el.addEventListener('change', () => { if (f.address && !f.address.value) f.address.value = houseAddr(el.value.trim()); });
      return h('label', {class:'f'}, label, el); });
    if (k === 'broke') els.push(h('datalist', {id:'inc-houses'}, houses().map(n => h('option', {value:n}))));
    return {els, read:() => { const o = {}; Object.entries(f).forEach(([key, el]) => { const x = el.value.trim(); if (x) o[key] = key === 'cost' ? Math.max(0, +x || 0) : x; }); return o; }}; }
  const moreSay = r => { const m = r.more || {}; return (KIND_F[r.kind] || []).filter(([key]) => m[key] != null && m[key] !== '' && key !== 'settled').map(([key, label]) => label.replace(/,? in \$$|, if they gave it$| \(day and time\)$/, '') + ': ' + (key === 'cost' ? '$' + (+m[key]).toFixed(2) : m[key])).join(' · '); };
  const whenSay = r => A.fmtDate(r.date || String(r.at || '').slice(0, 10)) + (r.at ? ', ' + A.clockAt(r.at) : r.time ? ', ' + r.time : '');

  function incView(v){
    const x = X();
    v.append(head('Write it down', A.noCounter() ? 'Incidents' : 'Incidents and trespass', isMgr() ? 'What happened, who was asked to leave, and who isn\'t welcome back. The full log is for managers and the owner only.' : 'Who to get a manager for, and a quick way to tell them what happened.'));
    const ds = x.dontServe.filter(z => !z.until || z.until >= today());
    v.append(h('div',{class:'card'}, h('h2',null,'Please get a manager if you see'),
      ds.length ? h('div',{class:'list'}, ds.map(z => h('div',{class:'item'}, h('span',null, z.desc), h('span',{class:'small muted'}, ' · since ' + z.since),
        isMgr() ? h('button',{class:'linkbtn small', type:'button', onclick:() => { if (!confirm('Take them off this list?')) return; x.dontServe = x.dontServe.filter(y => y.id !== z.id); A.save(); A.route(); }}, 'Take off the list') : null)))
        : h('p',{class:'muted'}, 'Nobody right now.'),
      h('p',{class:'small muted'}, 'Don\'t confront them. Be polite, and get a manager or call.')));

    // quick report (anyone)
    const now = h('div',{class:'card soft incnow',role:'status',hidden:true});
    const own = h('div',{class:'grid inc-own'}), person = h('div',{class:'grid inc-person'}); let kf = kindFields(''), more0 = null;
    const kindSel = h('select',{name:'kind', required:true, onchange:e => { const k = e.target.value, L = (isMgr() && KIND_BOSS[k]) || KIND_NOW[k], lk = BOSS_LINK[k]; now.hidden = !L;
      now.replaceChildren(...(L ? [h('b',null,'Do this now'), h('ol',null, L.map(t => h('li',null,t))), lk && A.VIEWS.away && A.viewOn('away') ? h('a',{class:'small', href:lk[0]}, lk[1]) : ''] : []));
      kf = kindFields(k, more0); own.replaceChildren(...kf.els, k === 'sick' && !isMgr() ? h('p',{class:'small muted'}, 'They gave a phone number? Hand it to the manager, don\'t type it here.') : ''); person.hidden = !!KIND_F[k]; }},
    h('option',{value:''}, 'Pick one'), kindsHere().map(k => h('option',{value:k}, KINDS[k])));
    const rf = h('form',{class:'card grid'}, h('h2',null, isMgr() ? 'Add to the log' : 'Tell a manager what happened'),
      h('label',{class:'f'}, 'What kind', kindSel), now, own,
      h('label',{class:'f'}, 'What happened', h('textarea',{name:'what', rows:'3', maxlength:'800', required:true, placeholder:A.noCounter() ? 'What happened, which room, what you did next.' : 'What they did, what you said, what happened next.'})),
      isMgr() ? person : null,
      h('div',{class:'row'}, h('button',{class:'btn', type:'submit'}, isMgr() ? 'Save to the log' : 'Send to the manager')),
      isMgr() && helpNew() ? h('p',{class:'small muted'}, 'Describe what they did and what they look like, not who you think they are. A written "don\'t come back", with the date, is what makes a later visit trespass.') : null);
    if (isMgr()) person.append(h('label',{class:'f'}, 'What they look like (for the "get a manager" list)', h('input',{type:'text', name:'desc', maxlength:'120', placeholder:'e.g. tall man, gray beard, red Packers jacket'})),
      h('label',{class:'checkrow'}, h('input',{type:'checkbox', name:'toldLeave'}), 'Told them not to come back (adds them to the list above)'),
      h('label',{class:'f'}, 'Police report number (if called)', h('input',{type:'text', name:'report', maxlength:'40'})));
    // Round 3 (k05): a half-typed report was lost on leaving the page. Kept per person, in this tab only, for 8 hours; on the
    // store tablet only the person who typed it gets it back.
    const dk = 'ss-incdraft:' + site() + ':' + String((A.me && A.me()) || ''), drop = () => { try { sessionStorage.removeItem(dk); } catch(e){} };
    const keep = () => { const o = {at:Date.now(), kind:kindSel.value, more:kf.read(), f:{}}; ['what', 'desc', 'report'].forEach(k => { if (rf.elements[k]) o.f[k] = rf.elements[k].value; }); if (rf.elements.toldLeave) o.told = rf.elements.toldLeave.checked;
      if (!o.kind && !Object.values(o.f).some(x => x.trim())) return drop(); try { sessionStorage.setItem(dk, JSON.stringify(o)); } catch(e){} };
    rf.addEventListener('input', keep); rf.addEventListener('change', keep);
    let dr = null; try { dr = JSON.parse(sessionStorage.getItem(dk) || 'null'); } catch(e){}
    if (dr && Date.now() - dr.at > 8 * 36e5){ drop(); dr = null; }
    if (dr && A.me && A.me()){ if (dr.kind && kindsHere().includes(dr.kind)){ kindSel.value = dr.kind; more0 = dr.more; kindSel.dispatchEvent(new Event('change')); more0 = null; }
      Object.entries(dr.f || {}).forEach(([k, x]) => { if (rf.elements[k]) rf.elements[k].value = x; }); if (rf.elements.toldLeave) rf.elements.toldLeave.checked = !!dr.told;
      rf.firstChild.after(h('p',{class:'small inckept',role:'status'}, 'Your half-typed report is back. ', h('button',{class:'linkbtn small',type:'button',onclick:() => { drop(); A.route(); }},'Start over'))); }
    rf.addEventListener('submit', e => { e.preventDefault(); drop(); const d = new FormData(rf), now = new Date();
      const rec = {id:uid(), date:today(), time:now.toTimeString().slice(0, 5), kind:d.get('kind'), what:String(d.get('what') || '').trim(), by:A.me ? A.me() : '', at:now.toISOString()}, more = kf.read(), ppl = !KIND_F[rec.kind]; // what was typed about a person goes only with a kind that asks it
      if (Object.keys(more).length) rec.more = more;
      if (isMgr()){ rec.desc = ppl ? String(d.get('desc') || '').trim() : ''; rec.toldLeave = ppl && !!d.get('toldLeave'); rec.report = ppl ? String(d.get('report') || '').trim() : '';
        LOG().push(rec);
        if (rec.toldLeave) x.dontServe.push({id:rec.id, since:rec.date, desc:rec.desc || KINDS[rec.kind]});
        A.save(); toast(rec.toldLeave ? 'Saved, and added to the "get a manager" list.' : 'Saved to the log.'); }
      else { x.reports.push(Object.assign({id:rec.id, at:rec.at, by:rec.by, kind:rec.kind, what:rec.what}, rec.more ? {more:rec.more} : {})); A.save(); toast('Sent. A manager will see it on this screen.'); }
      A.route(); });
    v.append(rf);
    if (!isMgr()) return;

    if (x.reports.length) v.append(h('div',{class:'card'}, h('h2',null,'Reports from the team'),
      h('div',{class:'list'}, x.reports.map(r => h('div',{class:'item'},
        h('span',null, h('b',null, KINDS[r.kind] || r.kind), ' · ' + r.what), moreSay(r) ? h('span',{class:'small'}, ' ' + moreSay(r)) : null, h('span',{class:'small muted'}, ' ' + (r.by || '') + ', ' + A.fmtDate(r.at) + ', ' + A.clockAt(r.at)),
        h('button',{class:'btn ghost sm', type:'button', onclick:() => {
          const t0 = new Date(r.at); LOG().push(Object.assign({id:r.id, date:A.isoDay(t0), time:t0.toTimeString().slice(0, 5), kind:r.kind, what:r.what, by:r.by, at:r.at}, r.more ? {more:r.more} : {})); // its own day and time here, not the server's
          x.reports = x.reports.filter(y => y.id !== r.id); A.save(); toast('Moved into the private log.'); A.route(); }}, 'Move to the log'))))));

    const log = LOG().slice().sort((a, b) => (b.at || '').localeCompare(a.at || ''));
    v.append(h('div',{class:'card'}, h('h2',null,'The log (' + log.length + ')'),
      log.length ? h('div',{class:'list'}, log.map(r => h('div',{class:'item'},
        h('span',null, h('b',null, whenSay(r) + ' · ' + (KINDS[r.kind] || r.kind)), ' ', r.what),
        moreSay(r) ? h('span',{class:'small'}, ' ' + moreSay(r)) : null,
        KIND_F[r.kind] && KIND_F[r.kind].some(x => x[2] === 'settled') ? h('span',{class:'chip ' + ((r.more || {}).settled ? 'calm' : 'amber')}, SETTLED[(r.more || {}).settled || ''] || 'Not settled yet') : null,
        KIND_F[r.kind] ? h('details',{class:'small'}, h('summary',null,'Change'), (() => { const k = kindFields(r.kind, r.more); return h('div',{class:'grid'}, ...k.els.filter(x => x.tagName !== 'DATALIST'), h('button',{class:'btn sm', type:'button', onclick:() => {
          const y = LOG().find(z => z.id === r.id); if (!y) return; y.more = k.read(); A.save(); toast('Saved.'); A.route(); }}, 'Save')); })()) : null,
        r.desc ? h('span',{class:'small'}, ' Looks: ' + r.desc) : null,
        r.toldLeave ? h('span',{class:'chip'}, 'Told not to come back') : null,
        r.report ? h('span',{class:'small muted'}, ' Police report ' + r.report) : null,
        h('button',{class:'linkbtn small', type:'button', onclick:() => { if (!confirm('Delete this entry? It can\'t be undone.')) return;
          const m = S().handmoney[site()]; m.incidents = m.incidents.filter(y => y.id !== r.id); A.save(); A.route(); }}, 'Delete'))))
        : h('p',{class:'muted'}, 'Nothing logged. Good.')));
  }

  // ---------- Edgy-post warning (social.js) ----------
  const POLITICS = /\b(trump|biden|harris|vance|obama|maga|democrats?|republicans?|liberals?|libs|conservatives?|leftists?|right[- ]wing|left[- ]wing|socialis[mt]s?|communis[mt]s?|fascis[mt]s?|woke|election|ballot|abortion|pro[- ]life|pro[- ]choice|gun control|2a|second amendment|immigra\w*|protest\w*|boycott\w*|transgender|pronouns|antifa|politic\w*|senator|congress\w*|governor)\b/i;
  const EDGE = /\b(f+u+c+k\w*|sh[i1]t\w*|bitch\w*|damn|hell|ass(hole)?s?|wtf|idiots?|stupid|morons?|snowflakes?|triggered|haters?|cope|seethe|libtards?|crybab\w*|karens?|clowns?)\b/i;
  A.edgyCheck = text => {
    const t = String(text || ''), out = [];
    if (POLITICS.test(t)) out.push('politics');
    if (EDGE.test(t)) out.push('edge');
    const letters = t.replace(/[^A-Za-z]/g, ''); if (letters.length > 20 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.6) out.push('shouting');
    return out;
  };
  A.edgyWatch = ta => {
    if (!ta || ta.dataset.edgy) return; ta.dataset.edgy = '1';
    const box = h('p',{class:'small edgy', role:'status', hidden:true});
    ta.insertAdjacentElement('afterend', box);
    const upd = () => { const k = A.edgyCheck(ta.value);
      if (!k.length){ box.hidden = true; return; }
      box.hidden = false;
      box.replaceChildren('🌶️ ', h('b',null, k.includes('politics') ? 'This reads political. ' : k.includes('edge') ? 'This reads edgy. ' : 'This reads like shouting. '),
        'Edgy posts can draw eyes and enemies, and in a small town both last. Still want to post it? That\'s your call. ',
        h('a',{href:'#/lesson/edgeposts'}, 'Posting near the edge')); };
    ta.addEventListener('input', upd); upd();
  };

  // ---------- register ----------
  A.register({id:'staysafe', name:'Staying safe', what:'Going downstairs check-in timer, the store safety plan (exits, hide room, panic buttons, basement rule, weapons policy), the one-page emergency plan to print, the no-weapons sign, and the incident and trespass log.', tiers:['staff','lead','manager','owner'],
    views:{downstairs:{t:'Going downstairs', ic:'🔦', render:downView, area:'home', group:'Run the shift'},
      safetyplan:{t:'Store safety plan', ic:'🧯', render:planView, area:'settings', group:'This store'},
      safetysign:{t:'No-weapons sign', ic:'🚫', render:signView, min:'manager', hidden:true, area:'settings'},
      safetyprint:{t:'One-page emergency plan', ic:'🗺️', render:printView, area:'settings', group:'This store'},
      incidents:{t:'Incidents and trespass', ic:'📋', render:incView, area:'home', group:'Write it down'}}});
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => { if (Array.isArray(t.modules) && !t.modules.includes('staysafe')) t.modules.push('staysafe'); });
  // Going downstairs is for a shop with a basement: other kinds (food, services, crews) start without it, and can turn it on
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => { if (t.fam !== 'shop') t.hideViews = (t.hideViews || []).concat('downstairs'); });
  if (window.SSAreas) SSAreas.needs.push(() => { if (!isMgr()) return [];
    const x = X(), out = [];
    if (x.reports.length) out.push({t:x.reports.length + ' incident report' + (x.reports.length > 1 ? 's' : '') + ' from the team', href:'#/incidents', area:'home'});
    if (isOwner() && !x.plan.reviewed) out.push({t:'Make your store safety plan (5 minutes)', href:'#/safetyplan/edit', area:'settings'});
    return out; });
  tick(); window.addEventListener('load', tick); window.addEventListener('hashchange', tick);
  window.SSStaySafe = {startDown, stopDown, KINDS, WEAPONS};
})();
