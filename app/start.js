// Quick start (Dec 4 2026 review): a new store is running in about 5 minutes, one small step per screen, like a game's
// first level. Every step can be skipped and done later; nothing here can't be changed afterwards.
//   1. Your store (name and type)   2. You (your name and a PIN for the store tablet)   3. Your first helper (optional)
//   4. Your register (Shopify or not)   5. Done: what to do first, and the link for the store tablet.
// The owner's Today shows a "Start here" card until it's finished or hidden. Time from first open to done is the
// store trial's "first useful result" target (trial.js).
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, toast, D} = A;
  const S = () => A.state();
  const isOwner = () => S().tier === 'owner';
  const Q = () => { const st = S().setup[S().site] = S().setup[S().site] || {}; st.quick = st.quick || {step:0}; return st.quick; };
  const STEPS = ['Your store', 'You', 'A helper', 'Your register', 'Done'];
  const real = p => !/\(sample\)/.test(p.n);
  const meRow = () => { const o = A.teamNow().filter(p => p.tier === 'owner' && real(p)); return o.find(p => A.samePerson && A.samePerson(p.n, A.me())) || o[0]; }; // the owner doing the setup, not a second one
  const helper = {}; // step 3, typed and not yet added
  // Dec 27 anchor 14 (a01): a refused add ("Type a name") came back with the PIN empty. The PIN waits here, in memory
  // only (never saved), until the person is added or the step changes; the box that needs fixing is marked.
  let helperPin = '', helperBad = null, justAdded = ''; // w30 (a03): name of the helper just added, for "Add another"
  // w29 (a02): step 2 the same way. A redraw emptied the owner's PIN with no word (password boxes are not kept on a
  // redraw), and a refused PIN said nothing in place. Name and PIN wait here (memory only) until saved or the step changes.
  let ownPin = '', ownName = null, ownBad = '';
  // An invite that did not go out: its card (Copy, Try again, Go on) is kept here and drawn again on every redraw, until
  // one of them is used or the step changes. A sync used to wipe it within seconds.
  let trouble = null;
  document.addEventListener('ss-lock', () => { helperPin = ''; ownPin = ''; justAdded = ''; });
  const one = {}; // step 1, typed and picked, not yet saved (w15)
  // Leaving for "Type month totals" and coming back through a reload lost the typed tax rate (the opening day stayed: that
  // one is saved). What is typed here waits in this tab until Next. No PIN is in it.
  const ONE = 'ss-quickstart-step1';
  try { Object.assign(one, JSON.parse(sessionStorage.getItem(ONE) || '{}')); } catch(e){}
  window.addEventListener('pagehide', () => { try { Object.keys(one).some(k => k !== 'site') ? sessionStorage.setItem(ONE, JSON.stringify(one)) : sessionStorage.removeItem(ONE); } catch(e){} });
  const ownerOnTeam = () => A.teamNow().some(p => p.tier === 'owner' && real(p) && p.n !== 'Owner');
  // w15 (a02): the owner name(s) typed in step 2, for Business details and the lender package when none is saved there
  A.ownerNames = () => [...new Set(A.teamNow().filter(p => p.tier === 'owner' && real(p) && p.n !== 'Owner').map(p => p.n))];

  // Wave 4 (zv280): a step already done can be opened again (tap its dot, or its name on the last screen)
  function dots(i){
    return h('ol',{class:'qsdots','aria-label':'Step '+(i+1)+' of '+STEPS.length}, STEPS.map((t, k) =>
      h('li',{class:k < i ? 'done' : k === i ? 'here' : '', 'aria-current':k === i ? 'step' : null},
        k < i ? h('button',{type:'button',class:'qsdot',title:'Change: '+t,'aria-label':'Change step '+(k+1)+': '+t+(k === 1 && !ownerPinSet() ? ' (no PIN yet)' : k === 2 && !A.teamNow().some(p => p.tier !== 'owner' && real(p)) ? ' (skipped)' : ' (done)'),onclick:() => go(k)}) : h('span',{class:'sr'}, t))));
  }
  // w29 (a02): "You (done)" only once the owner is on the team with a PIN; a skipped step says so
  const ownerPinSet = () => A.teamNow().some(p => p.tier === 'owner' && real(p) && p.n !== 'Owner' && (p.pinSet || p.pinHash));
  // anchor 19 (a01): after Add the page stayed scrolled to the bottom (only the nav bar): show the step's top
  const toTop = () => { const c = document.querySelector('main .card.qs'); if (c && c.getBoundingClientRect().top < 0) c.scrollIntoView({block:'start'}); };
  function go(i){ if (i === 3 && Q().regSaid && (Q().step || 0) < 3) i = 4; helperPin = ''; helperBad = null; justAdded = ''; trouble = null; ownPin = ''; ownName = null; ownBad = ''; Q().step = i; A.save(); A.route(); window.scrollTo(0, 0); }
  const reopen = () => h('p',{class:'small qsreopen'}, 'Change a step: ', STEPS.slice(0, -1).map((t, k) => [k ? ' · ' : '', h('button',{class:'linkbtn',type:'button',onclick:() => go(k)}, t)]));
  const skip = (i, label) => h('button',{class:'linkbtn',type:'button',onclick:() => go(i + 1)}, label || 'Skip for now');

  function view(v){
    if (!isOwner()){ v.append(A.needLevel('owner','Quick start')); return; }
    if (A.trial) A.trial.setupStart();
    const i = Math.min(Q().step || 0, STEPS.length - 1), here = A.site();
    const card = h('div',{class:'card qs'}, dots(i), h('span',{class:'eyebrow'}, 'Step '+(i+1)+' of '+STEPS.length+' · '+STEPS[i]));
    v.append(h('div',{class:'head'}, h('span',{class:'eyebrow'},'Quick start'), h('h1',null,'Get your business running')), card);
    if (i > 0 && i < STEPS.length - 1) card.append(h('p',{class:'small'}, h('button',{class:'linkbtn qsback',type:'button',onclick:() => go(i - 1)},'‹ Back to '+STEPS[i - 1])));

    // Wave 11 (zv340, zv347): the three "how your store talks" questions were drawn in place of step 1, so any redraw
    // (a sync, the store facts arriving) put step 1 back under the finger, and a tap meant for an answer picked another
    // kind. They are now their own page of step 1, kept across redraws; answers only highlight, Next goes on.
    if (i === 0 && Q().way && A.storeWay && !A.storeWay.answered()){
      card.append(h('p',{class:'small'}, h('button',{class:'linkbtn qsback',type:'button',onclick:() => { delete Q().way; A.save(); A.route(); }},'‹ Back to your store')),
        h('p',{class:'small qsway'}, 'Saved. Three quick questions about how your store talks. Then: '+STEPS.slice(1, -1).join(', ')+'.'),
        A.storeWay.form(() => { delete Q().way; go(1); }, 'Next'));
      return;
    }
    if (i === 0){
      // w15 (a03, a04): a redraw (a sync landing) put step 1 back as it was drawn: the state stayed picked but the
      // rate box hid again, and a picked kind was lost. What is typed and picked here is kept in `one` until Next.
      if (one.site !== here.id) Object.keys(one).forEach(k => delete one[k]);
      one.site = here.id;
      const st0 = S().setup[here.id] || {}, tx = S().tax || {};
      // w24 (a04): a new store starts with no kind picked (it was pre-set to Bookstore); a saved or named one keeps its kind
      let type = one.type || (D.BUSINESS_TYPES[st0.type] || here.named ? here.type : '');
      // Store-type words (Dec 24): the example name fits the kind picked ("Main Street Books" only for a bookstore)
      const phFor = id => { const t = D.BUSINESS_TYPES[id] || {}, p = (t.words || {}).place || 'shop';
        return t.base === 'bookstore' || id === 'bookstore' ? 'Main Street Books' : 'Main Street ' + p.charAt(0).toUpperCase() + p.slice(1); };
      const name = h('input',{type:'text',maxlength:'60',value:one.name != null ? one.name : !here.named || (D.SITES.some(x => x.name === here.name) && !A.demo) ? '' : here.name,placeholder:phFor(type),'aria-label':'Business name'});
      name.addEventListener('input', () => { one.name = name.value; });
      // What do you run? Grouped by family (biztypes-data.js), with an honest tag on kinds still in their starter version.
      // Wave 10 (zv337, zv333): the tiles are shared with Today's setup card (setup.js); the pick is checked and said
      const pick = A.kindPicker(type, id => { type = one.type = id; name.placeholder = phFor(id); svcQ.hidden = !SVC().includes(id); svcSay(); },
        {t:'On to your state ›', fn:() => { stPick.scrollIntoView({block:'center'}); stPick.focus({preventScroll:true}); }}); // w29 (a02)
      // w15 (a03, a04): a kind already picked on Today's card shows folded here, with Change (not asked twice)
      const kindName = (D.BUSINESS_TYPES[type] || {}).name;
      const folded = st0.kindOnToday && kindName && !one.kindOpen;
      const kindPart = folded ? [h('p',{class:'qskind'}, kindName+((D.BUSINESS_TYPES[type] || {}).depth === 'starter' ? ' (Starter version)' : '')+'. ', h('button',{class:'linkbtn',type:'button',onclick:() => { one.kindOpen = true; A.route(); }},'Change'))]
        : [h('p',{class:'small'}, 'Not open yet? ', h('a',{href:'#/whatittakes'},'See what it takes to run one'), ' before you set anything up.'), pick,
          h('p',{class:'small muted'},'This picks the words the app uses, today\'s checklist and which tools start switched on. You can change it later under Setup.')];
      // Wave 8 (zv315 #5, zv318 #2; council r125 B): which state, for tax. With no rate, tax screens say "can't tell yet".
      // Wave 10 (zv331, zv334, zv337; council r127 A): only a saved state is picked; nothing starts as Wisconsin.
      const ts = A.taxState ? A.taxState() : {code:'', picked:false}, US = A.US_STATES || {WI:'Wisconsin'};
      const mine = ts.picked ? ts.code : '', code0 = one.state != null ? one.state : mine;
      const stPick = h('select',{'aria-label':'State the store is in'}, code0 ? null : h('option',{value:'', selected:''}, 'Pick your state'),
        Object.keys(US).map(k => h('option',{value:k, selected:code0 === k ? '' : null}, US[k])));
      const saved = A.storeTax ? A.storeTax(here.id) : null;
      const rate = h('input',{type:'number',min:'0',max:'20',step:'0.01',inputmode:'decimal',placeholder:'like 6.25','aria-label':'Sales tax rate (%), optional',value:one.rate != null ? one.rate : saved != null ? String(saved) : ''});
      // w15 (a01): the box shows for every state, right under it. The state's own rate is only words: a county or
      // city often adds to it (Ohio's 5.75% alone collects too little), so there is no one-tap state-only rate here.
      const hint = h('span',{class:'small muted'});
      // The town, kept with the state in Store facts (opening paperwork, grants and vendor forms read it)
      const town0 = (A.facts && A.facts.get('business.city', here.id)) || '', town = h('input',{type:'text',class:'qstown',maxlength:'80',autocomplete:'address-level2',value:one.town != null ? one.town : town0});
      town.addEventListener('input', () => { one.town = town.value; });
      const suggest = () => { const x = stPick.value && A.stateTaxHelp ? A.stateTaxHelp(stPick.value) : null;
        // Dec 27 (a04): the state's part stays under the box after a rate is typed, to check the total against
        const typed = rate.value !== '';
        hint.textContent = !x || x.base == null ? (typed ? '' : 'Optional. Leave it empty if you don\'t know yet.')
          : A.stateRateSay(x.code)+(x.base && !x.noLocal && !typed ? ' Look up your total rate.' : '');
        if (x && x.license) hint.textContent += ' ' + x.license; // Dec 27 (a01): a state's license step
        // Jan 1 2027 (round 3): no rate box in a state with no sales tax, unless a rate is in it already
        const none = !!(A.noSalesTaxIn && A.noSalesTaxIn(stPick.value)) && !(+rate.value > 0);
        rateL.hidden = none; taxFree.hidden = !none; taxFree.textContent = none ? A.noSalesTaxSay(stPick.value) : '';
        look.replaceChildren(!none && stPick.value && A.rateLookup ? A.rateLookup(stPick.value) || '' : ''); }; // w35 (a04)
      const look = h('span',{class:'ratelook'}), taxFree = h('p',{class:'small qsnotax'}), rateL = h('label',{class:'f'},'Sales tax rate, state and local together (%)', rate, hint);
      rate.addEventListener('input', () => { one.rate = rate.value; suggest(); });
      stPick.addEventListener('change', () => { one.state = stPick.value;
        if (mine && stPick.value !== mine && saved != null && rate.value === String(saved)) one.rate = rate.value = ''; // the old state's rate
        suggest(); });
      suggest();
      // fixw38 (a03): a service kind says once whether its services are taxed. "No": the day's sales form asks for
      // Services (not taxed) and Products (taxed) instead of a total and a part not taxed (same saved numbers).
      const SVC = () => (window.SSRegister && SSRegister.SERVICE_KINDS) || ['salon', 'daycare', 'cleaning', 'contractor', 'services'];
      const svc0 = one.svcTax != null ? one.svcTax : st0.svcTax || '';
      const svcR = v => h('label',{class:'checkrow'}, h('input',{type:'radio',name:'svctax',value:v,checked:svc0 === v ? '' : null,onchange:() => { one.svcTax = v; }}), v === 'no' ? 'No' : 'Yes');
      const svcLeg = h('legend',null,'');
      // Whether a service is taxed is each state's own rule, so there is no "usually". Texas is the one read on its own
      // site (docs/improve/state-tax-sources.md); any other state gets its tax department's link. No answer is fine.
      const svcHint = h('p',{class:'small muted'}), ext = (href, t) => h('a',{href,target:'_blank',rel:'noopener'}, t+' ↗');
      const svcSay = () => { const code = stPick.value, nm = US[code], dor = code && A.stateTaxHelp ? A.stateTaxHelp(code).site : null, TX = 'https://comptroller.texas.gov/taxes/publications/';
        svcLeg.textContent = 'Are your services taxed in '+(nm || 'your state')+'?';
        svcHint.replaceChildren(...(code === 'TX' && type === 'cleaning'
          ? ['Texas taxes cleaning a home, office or other building. The exception: one self-employed person a household hires directly. ', ext(TX+'94-111.php', 'Read the Texas rule')]
          : code === 'TX' ? ['Texas taxes some services and not others. ', ext(TX+'96-259.php', 'See the Texas list')]
          : ['It depends on the state and the service. ', dor ? ext(dor, nm+'\'s tax department') : (nm || 'Your state')+'\'s tax department', ' can tell you.']), ' Not sure? Leave this blank until you have checked.'); };
      svcSay(); stPick.addEventListener('change', svcSay);
      const svcQ = h('fieldset',{class:'svctax',hidden:!SVC().includes(type)}, svcLeg, h('div',{class:'row'}, svcR('no'), svcR('yes')), svcHint);
      // w15 (a02, a03, a04): the opening day, the same one Settings › Business details keeps (S().tax.opened).
      // "Not open yet" keeps today (S().tax.notOpen) so no tax period or payment before it is counted.
      const today = A.isoDay(new Date());
      // Two plain answers. A store marked not open that has since had a first sale reads as open, from that day.
      const B = A.books || {}, waiting = B.notOpenYet ? B.notOpenYet() : !tx.opened && !!tx.notOpen;
      const began = tx.opened || (tx.notOpen && !waiting && B.openedFor ? B.openedFor(0) : '') || '';
      const isOpen = one.isOpen != null ? one.isOpen : waiting ? 'no' : began || st0.openNow ? 'yes' : '';
      const opened = h('input',{type:'date',max:today,'aria-label':'Day the store opened',value:one.opened != null ? one.opened : began});
      const plan = h('input',{type:'date',min:today,'aria-label':'Day you plan to open',value:one.plan != null ? one.plan : tx.planOpen || ''});
      const radio = v => h('input',{type:'radio',name:'isopen',value:v,checked:isOpen === v ? '' : null});
      const openYes = radio('yes'), notYet = radio('no');
      const openedL = h('label',{class:'f'},'What day did it open? (optional)', opened, h('span',{class:'small muted'},'Tax dates count from this day.'));
      const planL = h('label',{class:'f'},'What day do you plan to open? (optional)', plan, h('span',{class:'small muted'},'A guess is fine. You can change it.'));
      // fixw39 (anchor 27, a02): open before this year: last year's month totals have a place (Tax year's month boxes)
      const yr = today.slice(0, 4), paper = h('p',{class:'small qspaper'}, 'Have last year on paper by month? ',
        h('a',{href:'#/books/months',onclick:() => { const s = S(); s.tax = s.tax || {}; if (opened.value && opened.value < yr && openYes.checked){ s.tax.opened = opened.value; delete s.tax.notOpen; A.save(); } }},'Type month totals ›'));
      const paperSay = () => { openedL.hidden = !openYes.checked; planL.hidden = !notYet.checked; paper.hidden = !openYes.checked || !opened.value || opened.value.slice(0, 4) >= yr; };
      paperSay();
      opened.addEventListener('change', () => { one.opened = opened.value; paperSay(); });
      plan.addEventListener('change', () => { one.plan = plan.value; });
      [openYes, notYet].forEach(r => r.addEventListener('change', () => { one.isOpen = r.value; paperSay(); }));
      card.append(h('h2',null,'What\'s your business called?'), name, h('h2',null,'What do you run?'), ...kindPart,
        h('h2',null,'Which state is it in?'), stPick, h('label',{class:'f'},'Town or city', town),
        rateL, taxFree, look, svcQ,
        h('fieldset',{class:'svctax qsopen'}, h('legend',null, h('h2',null,'Are you open yet?')),
          h('div',{class:'row'}, h('label',{class:'checkrow'}, openYes, 'Open now'), h('label',{class:'checkrow'}, notYet, 'Not open yet'))), openedL, planL, paper,
        // Wave 8 (zv317, zv318): say what "Starter version" means (w36: the open picker says it above its tiles)
        !folded || (D.BUSINESS_TYPES[type] || {}).depth !== 'starter' ? '' : h('p',{class:'small muted'}, h('b',null,'Starter version: '), 'checklists and guides made for this kind of business are coming. Money and tax numbers work the same for every store.'), // w30 (a01-a03)
        h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:() => {
          const st = S().setup[here.id] = S().setup[here.id] || {};
          const code = stPick.value, r = rate.value.trim(), day = openYes.checked ? opened.value : '', soon = notYet.checked ? plan.value : '';
          if (!D.BUSINESS_TYPES[type]){ pick.scrollIntoView({block:'center'}); return toast('Pick what you run first. Not on the list? Pick "Another kind of shop".'); }
          if (!code){ stPick.focus(); return toast('Pick your state first. It sets your sales tax and tax dates.'); }
          if (r !== '' && !(+r >= 0 && +r <= 20)){ rate.focus(); return toast('Type the rate as a percent, like 7.25, or leave it empty.'); }
          if (day && day > today){ opened.focus(); return toast('That day has not happened yet. Pick "Not open yet" instead.'); }
          if (!A.demo && !openYes.checked && !notYet.checked){ openYes.scrollIntoView({block:'center'}); openYes.focus({preventScroll:true}); return toast('Are you open yet? Pick Open now or Not open yet.'); }
          if (soon && soon < today && soon !== tx.planOpen){ plan.focus(); return toast('That opening day has passed. Pick a later day, or leave it empty.'); }
          // Wave 11 (zv340): a saved kind changes only when the owner says so
          const was = st.type && D.BUSINESS_TYPES[st.type];
          if (was && type !== st.type && !confirm('Change your kind of store from "'+was.name+'" to "'+((D.BUSINESS_TYPES[type] || {}).name || type)+'"? It changes the words, checklists and tools.')){ type = one.type = st.type; return A.route(); }
          // Wave 10 (zv331): saved even before the store facts have loaded (facts.js keeps it waiting, then sends it).
          // The state first: a new state drops the old state's rate, then the rate typed here is saved at once, the
          // same way Money's rate box saves it (A.setStoreTax). Wave 11 (zv342): and again once the state is in.
          const keepRate = () => { if (r !== '' && A.setStoreTax && A.storeTax(here.id) !== Math.round(+r * 1000) / 1000) A.setStoreTax(+r, here.id); };
          if (A.facts && code !== mine) A.facts.set('business.state', code, {site:here.id}).then(keepRate, e => toast(e.message || String(e)));
          keepRate();
          if (A.facts && town.value.trim() !== town0) A.facts.set('business.city', town.value.trim() || null, {site:here.id}).catch(e => toast(e.message || String(e)));
          // "Open now" with no day is kept as its own answer (setup[site].openNow), so the opening steps stay off Today
          if (openYes.checked || notYet.checked){ const s = S(), x = s.tax = s.tax || {};
            if (openYes.checked){ st.openNow = true; delete x.notOpen; delete x.planOpen; if (day) x.opened = day; }
            else { delete st.openNow; delete x.opened; if (!waiting) x.notOpen = today; if (soon) x.planOpen = soon; else delete x.planOpen; } }
          if (name.value.trim()) st.name = name.value.trim();
          if (type !== st.type && S().mods[here.id]) delete S().mods[here.id];
          if (one.svcTax && SVC().includes(type)) st.svcTax = one.svcTax;
          st.type = type; delete st.kindOnToday; A.fillSwitchers();
          Object.keys(one).forEach(k => delete one[k]);
          // Then the three questions for how the store talks (storeway.js), on the same step.
          // zv299 #7: say it's still setup, and what comes next, so three questions about lessons don't read as a lesson.
          if (A.storeWay && !A.storeWay.answered()){ Q().way = 1; return go(0); }
          go(1); }},'Next'), skip(0)));
    }
    else if (i === 1){
      if (ownerOnTeam()){ card.append(h('h2',null,'You\'re already on the team'), h('p',null,'Your PIN works on the store tablet. Change it any time under People › Team.'),
        h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:() => go(2)},'Next'))); return; }
      const n = h('input',{type:'text',maxlength:'40',autocomplete:'given-name',placeholder:'Your first name','aria-label':'Your name',value:ownName != null ? ownName : (A.firstName && A.firstName()) || ''}); // w36 (a01): the name the app greets you with
      const pin = h('input',{type:'password',inputmode:'numeric',pattern:'\\d{4,6}',maxlength:'6',autocomplete:'off','aria-label':'Your PIN, 4 to 6 digits',value:ownPin});
      const bad = h('p',{class:'msg err small qsbad',role:'alert',hidden:!ownBad}, ownBad);
      const say = m => { ownBad = m; bad.textContent = m; bad.hidden = !m; }, aboutName = m => /name|already a /i.test(m);
      n.addEventListener('input', () => { ownName = n.value; if (aboutName(ownBad)) say(''); });
      pin.addEventListener('input', () => { ownPin = pin.value; if (ownBad && !aboutName(ownBad)) say(''); });
      let nextBtn;
      card.append(h('h2',null,'And you are?'), n,
        h('h2',null,'Pick a PIN for the store tablet'), pin, bad,
        h('p',{class:'small muted'},'4 to 6 digits. You use it to clock in and to open owner tools on the shared tablet. Nobody can read it, not even you, so pick one you\'ll remember.'),
        h('div',{class:'row'}, nextBtn = h('button',{class:'btn',type:'button',onclick:async e => { const b = e.currentTarget; b.disabled = true; b.textContent = 'Saving…'; // Dec 27 (a03): the tap shows at once
          const r = await A.teamAdd({n:n.value, tier:'owner', pin:pin.value, email:A.myEmail || ''}); b.disabled = false; b.textContent = 'Next';
          // w29 (a02): why it was refused, under the boxes; the name and PIN stay as typed
          // w33 (a01): said once, under the boxes (a toast and "Not saved" by the button made it three times)
          if (r !== 'ok'){ say(r); (aboutName(r) ? n : pin).focus(); return; }
          // The name typed here is the owner's name everywhere (playtest Dec 9: the login kept showing an old name).
          if (A.sb && !A.demo && A.myEmail && A.myRole === 'owner'){ A.myName = n.value.trim(); A.sb.rpc('set_member', {p_email:A.myEmail, p_role:'owner', p_name:n.value.trim()}).then(() => {}, () => {}); }
          toast('You\'re on the team. PIN saved.'); go(2); }},'Next'), skip(1)));
      [n, pin].forEach(el => el.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); nextBtn.click(); } }));
    }
    else if (i === 2 && trouble){
      card.append(h('h2',null,'Added '+trouble.name+' ✓'), trouble.el);
    }
    else if (i === 2 && justAdded){
      // w30 (a03): one helper added: offer another in the same step, or go on
      const others = A.teamNow().filter(p => (p.tier !== 'owner' || p !== meRow()) && real(p));
      card.append(h('h2',null,'Added '+justAdded+' ✓'),
        others.length > 1 ? h('p',{class:'small'},'On the team: '+others.map(p => p.n).join(', ')+'.') : '', (A.hireTopAsk && A.hireTopAsk()) || '',
        h('p',null,'Anyone else who helps you?'),
        h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:() => go(3)},'Next ›'),
          h('button',{class:'btn ghost',type:'button',onclick:() => { justAdded = ''; A.route(); toTop(); }},'Add another')));
    }
    else if (i === 2){
      // Wave 5 (zv294): a redraw emptied the typed name. What is typed here stays until it is added (the PIN is never kept).
      const keep = el => { const v = () => el.type === 'checkbox' ? el.checked : el.value; el.addEventListener('input', () => { helper[el.dataset.k] = v(); }); el.addEventListener('change', () => { helper[el.dataset.k] = v(); }); return el; };
      const n = keep(h('input',{type:'text',maxlength:'40',placeholder:'Their first name','aria-label':'Their name','data-k':'n',value:helper.n || ''}));
      const lvl = keep(h('select',{'aria-label':'Their level','data-k':'lvl'}, ['staff','lead','manager','owner'].map(t => h('option',{value:t,selected:t === helper.lvl}, A.tierName(t)))));
      // Two owners (ozzie, bea): the step had no Owner level, and nothing said where a partner goes
      const coOwn = h('p',{class:'small msg warn coowner',hidden:helper.lvl !== 'owner'}, h('b',null,'A second owner? '), 'They see and change everything you can, pay and logins too, and could remove you. Pick this for a partner who owns the store with you, and type their email below so they can sign in.');
      lvl.addEventListener('change', () => { coOwn.hidden = lvl.value !== 'owner'; });
      const pin = h('input',{type:'password',inputmode:'numeric',pattern:'\\d{4,6}',maxlength:'6',autocomplete:'off','aria-label':'Their PIN, 4 to 6 digits',value:helperPin,oninput:() => { helperPin = pin.value; }});
      const u16 = keep(h('input',{type:'checkbox','data-k':'u16',checked:!!helper.u16})); // wave 8 (zv322 #5)
      const teen = keep(h('input',{type:'checkbox','data-k':'teen',checked:!!helper.teen})); // wave 9 (zv330 #2)
      u16.addEventListener('change', () => { if (u16.checked){ teen.checked = false; helper.teen = false; } });
      teen.addEventListener('change', () => { if (teen.checked){ u16.checked = false; helper.u16 = false; } });
      const em = keep(h('input',{type:'email',maxlength:'120',autocomplete:'off',placeholder:'name@example.com (optional)','aria-label':'Their email, optional','data-k':'em',value:helper.em || ''}));
      const pay = keep(h('input',{type:'text',inputmode:'decimal',placeholder:'15.00','aria-label':'Their hourly pay in dollars, optional','data-k':'pay',value:helper.pay || ''}));
      const others = A.teamNow().filter(p => (p.tier !== 'owner' || p !== meRow()) && real(p));
      const fields = {n, pin, em, pay}, mark = () => { for (const k in fields) fields[k].removeAttribute('aria-invalid'); card.querySelectorAll('.qsbad').forEach(x => x.remove());
        const el = helperBad && fields[helperBad.k]; if (!el) return; el.setAttribute('aria-invalid', 'true'); el.closest('label').append(h('span',{class:'msg err small qsbad',role:'alert'}, helperBad.msg)); };
      for (const k in fields) fields[k].addEventListener('input', () => { if (helperBad && helperBad.k === k){ helperBad = null; mark(); } });
      const refuse = msg => { helperBad = {k:/name|already a /i.test(msg) && !/email/i.test(msg) ? 'n' : /email|already on the team/i.test(msg) ? 'em' : /pay/i.test(msg) ? 'pay' : 'pin', msg}; mark(); fields[helperBad.k].focus(); }; // w33 (a01): one message, by the box
      A.add(card, A.hireTopAsk ? A.hireTopAsk() : null, h('h2',null, others.length ? 'Add another person who helps you' : 'Add the first person who helps you'),
        others.length ? h('p',{class:'small'},'Already on the team: '+others.map(p => p.n).join(', ')+'.') : null,
        h('label',{class:'f'},'Name', n), h('label',{class:'f'},'Level', lvl), coOwn,
        h('label',{class:'checkrow'}, u16, 'Under 16 (the schedule keeps to the hour limits for young workers)'),
        h('label',{class:'checkrow'}, teen, '16 or 17 (we note it; check '+(A.teenRule ? A.teenRule().nm : 'your state')+'\'s rules for that age)'),
        A.teenLink ? h('p',{class:'small teenline'}, A.teenLink()) : null, // fixw38 (a01): the state's own rules, one tap
        h('label',{class:'f'},'Their PIN for the store tablet (optional, you can set it later)', pin),
        h('label',{class:'f'},'Their email, if they\'ll use their own phone', em),
        h('label',{class:'f'},'Hourly pay in $ (optional)', pay),
        h('p',{class:'small muted'},'Only you and managers see pay. More people and sign-ins are under People › Team whenever you\'re ready.'),
        h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:async e => { e.target.disabled = true;
          // Dec 27 (a03): "$15" works; anything not added keeps every box and says why (an error never empties them)
          const rate = A.amt(pay.value) || 0; if (Number.isNaN(A.amt(pay.value)) || rate < 0){ e.target.disabled = false; return refuse('Type the pay as a number, like 15.50, or leave it empty.'); }
          let r; try { r = await A.teamAdd({n:n.value, tier:lvl.value, pin:pin.value, email:em.value, rate, login:true, under16:u16.checked, teen:teen.checked}); }
          catch(err){ r = 'Not added: '+((err && err.message) || err)+'. What you typed is still here; try again.'; }
          e.target.disabled = false;
          if (r !== 'ok') return refuse(r);
          const L = A.teamAdd.last, got = A.teamAdd.added || {n:n.value.trim(), rate};
          const noPay = rate > 0 && Math.abs((+got.rate || 0) - rate) > 0.004 ? ' The pay did not save: set it on People › Team.' : '';
          Object.keys(helper).forEach(k => delete helper[k]); helperPin = ''; helperBad = null;
          toast('Added '+got.n+(got.rate ? ', '+A.money(got.rate)+'/h' : ', no pay yet')+'.'+noPay+(L ? L.msg : ''));
          const more = () => { justAdded = got.n; A.route(); toTop(); }; // w30 (a03): stay here and offer "Add another"
          if (L && L.trouble && A.inviteTrouble){ const t = L.trouble, role = lvl.value, done = () => { trouble = null; more(); };
            const again = async () => { const x = await A.makeLogin({email:t.email, role, name:t.name}); if (x.ok) setTimeout(done, 0); return x; };
            trouble = {name:got.n, el:A.inviteTrouble(t.email, t.name, again, done)}; A.route(); return toTop(); }
          more(); }},'Add'), skip(2, others.length ? 'Next' : 'Just me for now')));
      mark(); // a redraw keeps the mark on the box to fix
    }
    else if (i === 3){
      const st = S().setup[here.id] = S().setup[here.id] || {};
      const reg = k => { if (A.setRegister) A.setRegister(k); }; // register.js: turns the right Ring up a sale screen on
      card.append(h('h2',null,'What rings up your sales?'),
        h('div',{class:'qstypes'},
          h('button',{type:'button',class:'qstype',onclick:() => { st.pos = 'shopify'; reg('shopify'); A.save(); location.hash = '#/shopify'; Q().step = 4; A.save(); }}, h('span',{class:'ic','aria-hidden':'true'},'🟢'), 'Shopify POS', h('span',{class:'small'},'Connect it now (about 5 minutes)')),
          h('button',{type:'button',class:'qstype',onclick:() => { st.pos = 'shopify-later'; reg('shopify'); go(4); }}, h('span',{class:'ic','aria-hidden':'true'},'⏳'), 'Shopify, but later'),
          h('button',{type:'button',class:'qstype',onclick:() => { st.pos = 'none'; reg('none'); go(4); }}, h('span',{class:'ic','aria-hidden':'true'},'🧾'), 'No register yet', h('span',{class:'small'},'Cash, checks or any card reader: ring up sales in this app')),
          h('button',{type:'button',class:'qstype',onclick:() => { st.pos = 'none'; reg('other'); go(4); }}, h('span',{class:'ic','aria-hidden':'true'},'🧮'), 'Another register', h('span',{class:'small'},'The app still runs the schedule, time clock, checklists and training'))),
        h('p',{class:'small muted'},'The app never handles card numbers: your register or card reader does that. With Shopify connected, sales and stock show up here by themselves.'));
    }
    else {
      if (A.trial) A.trial.setupDone();
      Q().done = true; if (!Q().doneAt) Q().doneAt = A.isoDay(new Date()); A.save(true); // w35: Today folds tools for 14 days (areas.js newStore)
      const url = A.storeLink();
      const kindName = (D.BUSINESS_TYPES[here.type] || {}).name;
      // "Not open yet" in step 1: nothing is running, so it says what comes next
      const notOpen = !!(A.books && A.books.notOpenYet && A.books.notOpenYet());
      const path = A.VIEWS.openshop ? '#/openshop' : A.VIEWS.whatittakes && A.viewOn('whatittakes') ? '#/whatittakes/'+here.type : '', permits = A.VIEWS.govpath && A.viewOn('govpath');
      card.append(h('h2',null, notOpen ? '🎉 You\'re set up. Next: opening steps' : '🎉 Your '+A.word('place')+' is running'),
        notOpen && (path || permits) ? h('div',{class:'row qsopening'}, path ? h('a',{class:'btn',href:path},'See what it takes to open') : null,
          permits ? h('a',{class:'btn ghost',href:'#/govpath'},'Permits and paperwork') : null) : '',
        // Wave 10 (zv337): say which kind it was set up as, with a way to change it
        kindName ? h('p',{class:'qskind'}, h('b',null,'Set up as: '), kindName+'. ', h('button',{class:'linkbtn',type:'button',onclick:() => go(0)},'Change')) : '',
        // Wave 11 (zv342): the sales tax rate typed in step 1, said back (or where to type it)
        A.noSalesTax && A.noSalesTax(here.id) ? h('p',{class:'qstax'}, h('b',null,'Sales tax: '), A.noSalesTaxSay()) : h('p',{class:'qstax'}, h('b',null,'Sales tax: '), A.storeTax(here.id) != null ? A.storeTax(here.id)+'%'+(A.taxState().picked ? ' ('+A.taxState().label+')' : '')+'. ' : 'no rate yet. ',
          h('button',{class:'linkbtn',type:'button',onclick:() => go(0)}, A.storeTax(here.id) != null ? 'Change' : 'Type it')),
        // Another register picked: its files were only ever offered under Settings. Not for a Shopify store (bringin.js).
        A.VIEWS.bringin && A.usesShopify && !A.usesShopify() ? h('p',{class:'qsbring'}, h('b',null,'Coming from another system? '), 'Bring in your items, customers, team and past sales from the files it gives you (Square, Homebase or a spreadsheet). ', h('a',{class:'btn ghost sm',href:'#/bringin'},'Bring it in'), ' It stays under Settings for later.') : '',
        A.easySetupLeft && A.easySetupLeft() ? h('p',null, h('b',null,'One tap more: '), 'store rules with the reasons, your hours, sales tax and what your team can decide alone. ', h('a',{class:'btn sm',href:'#/easysetup'},'Set it up for me')) : '',
        h('ol',{class:'qsnext'},
          h('li',null, h('b',null, notOpen ? 'Look over the opening and closing checklist. ' : 'Open today\'s checklist. '), 'It\'s already filled in for '+(A.aKind ? A.aKind(here.type) : 'your '+A.word('place'))+'. Change any checklist step to match how you do it. ', h('a',{href:'#/checklists'},'Open it')),
          // Wave 8 (zv317 #4): "tap Store mode" named a button hidden under "More on Today". Today now shows a
          // "Set up the store tablet" card with it, and here is the same button.
          h('li',null, h('b',null,'Set up the store tablet. '), 'First give it its own '+A.tierName('staff')+' login under ', h('a',{href:'#/logins'},'Team logins'), ' (an email you can open that nobody else signs in with). Then open this link on the tablet and sign in with that login, not yours. Store mode opens there by itself: tap "Make this the store tablet". Everyone clocks in there with their PIN. ',
            h('button',{class:'btn ghost sm',type:'button',onclick:e => A.copy(url, e.target)},'Copy the link'), ' ',
            h('a',{class:'btn ghost sm',href:'#/kiosk'},'Store mode')),
          h('li',null, h('b',null,'Tell your team about the link at the bottom of every screen. '), '"Something here confusing?" sends you a note, so you find out what to explain or fix.')),
        h('div',{class:'row'}, h('a',{class:'btn',href:'#/home'},'Go to Today')), reopen());
    }
  }

  // Shopify connected = the first step is done (Christian, Dec 28: Today still said "Connect Shopify" after he had).
  // The answer comes from the database, so it is remembered on this device and Today redraws once when it changes.
  const SHOP = 'stube-shopify-connected';
  let shopAsked = 0;
  const shopOn = () => { try { return localStorage.getItem(SHOP) === S().site; } catch(e){ return false; } };
  function askShop(){
    if (A.demo || !A.sb || !isOwner() || Date.now() - shopAsked < 60000) return;
    shopAsked = Date.now();
    A.sb.rpc('shopify_status').then(({data, error}) => { if (error) return;
      const on = !!(data && data.connected); if (on === shopOn()) return;
      try { if (on) localStorage.setItem(SHOP, S().site); else localStorage.removeItem(SHOP); } catch(e){ return; }
      if (/^#?\/?(home)?$/.test(location.hash)) A.route();
    }, () => {});
  }
  // Today: "Start here" until quick start is done or hidden
  const HIDE = 'stube-quickstart-hidden';
  const hidden = () => { try { return localStorage.getItem(HIDE) === S().site; } catch(e){ return false; } };
  // One path for a new owner (critique Dec 6): June's "Start here" card leads to quick start first (step 1 of 2),
  // then the hand-over (step 2 of 2). Today keeps only a quiet "I'm already set up" link here.
  // A store that is clearly already running (signed in, with its owner or a helper on the team, or Shopify sales coming in)
  // counts as set up: no "Start here" for an owner who has been running it for years (Christian, Dec 9: "a lot for opening").
  const running = () => !A.demo && (shopOn() || ownerOnTeam() || A.teamNow().some(p => p.tier !== 'owner' && real(p)) || !!(S().sales && Object.keys(S().sales).length));
  // storeRunning: already running before this app (so skip "Start here" and the big hand-over card);
  // storeSetUp: that, or quick start finished (then the hand-over is step 2 of 2).
  A.storeRunning = () => !!(hidden() || running());
  A.storeSetUp = () => !!(Q().done || A.storeRunning());
  A.quickStartLeft = () => { askShop(); return isOwner() && !A.storeSetUp() ? {step:Q().step || 0, of:STEPS.length} : null; };
  // Today's "Connect Shopify" card: "Later" keeps Shopify as the register and lets Quick start lead; "another register" is kept too,
  // so the card does not come back (ramp.js, june.js).
  A.registerLater = other => { const st = S().setup[S().site] = S().setup[S().site] || {}; st.pos = other ? 'none' : 'shopify-later'; if (A.setRegister) A.setRegister(other ? 'other' : 'shopify'); A.save(); };
  // The first question on Today (ramp.js): 'shopify', 'other' or 'none', the same answers as step 4 of Quick start
  A.registerSay = k => { const st = S().setup[S().site] = S().setup[S().site] || {}; st.pos = k === 'shopify' ? 'shopify' : 'none'; if (A.setRegister) A.setRegister(k);
    // Answered here, so Quick start doesn't ask it again, and a store already named, with its kind, state and "open yet?", starts at "You"
    const tx = S().tax || {}, q = Q(), stt = A.facts && A.facts.get ? A.facts.get('business.state') : '';
    q.regSaid = true; if (!(q.step > 0) && st.name && st.type && stt && (st.openNow || tx.opened || tx.notOpen)) q.step = 1;
    A.save(); };
  // Round 2 (carla, dev): connecting Shopify counts as set up, so Quick start and its "Are you open yet?" never came. Asked here once.
  const openAsk = v => { const st = (S().setup || {})[S().site] || {}, tx = S().tax || {};
    if (A.demo || !isOwner() || !(window.STUBE && window.STUBE.other) || Q().done || !shopOn() || st.openNow || tx.opened || tx.notOpen) return;
    const say = yes => { const s = S(), x = s.setup[s.site] = s.setup[s.site] || {}; s.tax = s.tax || {}; if (yes) x.openNow = true; else s.tax.notOpen = A.isoDay(new Date()); A.save(); A.route(); };
    v.append(h('div',{class:'card soft openask',role:'group','aria-label':'Are you open yet?'}, h('h2',null,'Are you open yet?'), h('div',{class:'row'},
      h('button',{class:'btn ghost',type:'button',onclick:() => say(true)},'Open now'), h('button',{class:'btn ghost',type:'button',onclick:() => say(false)},'Not open yet')))); };
  A.ownerStart = v => {
    openAsk(v);
    if (!A.quickStartLeft()) return false;
    // fixp1: not in the demo, where it only flashed while the page was still loading (See it as leads there)
    if (!A.demo && !window.SSJune && !window.SSRamp) v.append(h('div',{class:'card qsstart'}, h('h2',null,'Start here: get your store running'),
      h('p',null,'Five short steps, about 5 minutes. Skip anything and come back to it later.'), h('a',{class:'btn',href:'#/start'},'Start')));
    v.append(h('p',{class:'small'}, h('button',{class:'linkbtn',type:'button',onclick:() => { try { localStorage.setItem(HIDE, S().site); } catch(e){} A.route(); }},'Already set up? Hide the quick start')));
    return true;
  };
  A.register({id:'setup', name:'Setup', what:'Location name, business type and role names.', tiers:['owner'],
    views:{start:{t:'Quick start', ic:'🚀', render:view, area:'settings', group:'This store'}}});
})();
