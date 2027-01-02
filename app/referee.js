// The app as the neutral referee (Christian, Dec 7 2026): "show them why", so the owner isn't always the bad guy.
//   #/rules       Store rules, each with the why for the person following it, the why for the store, and what happens
//                 when it's broken. Everyone reads them; the store manager and the owner write them. "Show this" turns
//                 one rule into a big card to hand someone, so the rule does the talking.
//   #/calls       Explain a decision that lands on someone (hours cut, raise not now, a rule enforced): the options and
//                 what each costs the store and the person, the money (Ripple effects), the reason, what would change it
//                 and when it gets looked at again. "Share with them" makes a plain page in the store's voice.
//   #/fair/<id>   Performance or personal? Before a warning or a separation: the person's own numbers for 90 days
//                 (on time, checklists, skills, reviews), then five honest questions. Good numbers and a bad feeling
//                 means a talk and maybe making amends, not a write-up. Clear facts and a clear rule means go ahead,
//                 by the steps, with the HR file entry filled in.
// Storage: rules in handbook[site].rules (everyone reads, like "How this store runs"); decisions and checks in the
// private area 'hr' (hr.calls, hr.people[id].fair), so staff phones never get them. Same law note as hr.js:
// learning and record keeping, not legal advice.
(function(){
  const A = window.SSApp, R = window.SSReferee; if (!A || !R) return;
  const {h, head, toast, uid, isoDay, addDays} = A;
  const S = () => A.state();
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager && (A.demo || !A.myRole || A.RANK[A.myRole] >= A.RANK.manager);
  const today = () => isoDay(new Date());
  const HB = () => { const s = S(); s.handbook = s.handbook || {}; const x = s.handbook[s.site] = s.handbook[s.site] || {}; x.rules = Array.isArray(x.rules) ? x.rules : [];
    // a starter rule once had another rule inside it: a store that kept it shows its own three reasons again
    x.rules.forEach(r => { if (r && Array.isArray(r.you)){ r.you = String(r.store || ''); r.store = String(r.broken || ''); r.broken = 'Not a discipline rule.'; } }); x.rulesSkip = x.rulesSkip || {}; return x; };
  const rules = () => HB().rules;
  const HR = () => { const s = S(); s.hr = s.hr && typeof s.hr === 'object' ? s.hr : {}; s.hr.people = s.hr.people || {}; s.hr.calls = Array.isArray(s.hr.calls) ? s.hr.calls : []; return s.hr; };
  // fixp13: reading a file doesn't make one (a manager's copy has no owner's file and no checks about themselves; an empty
  // one sent back would read as a change the server put back). Only saving a check writes.
  const file = id => { const f = HR().people[id] || {}; return {fair:f.fair || [], reviews:f.reviews || [], actions:f.actions || []}; };
  const team = () => (A.teamNow ? A.teamNow() : []).filter(p => !/\(sample\)/.test(p.n) || A.demo);
  const findP = id => team().find(p => p.id === id);
  const STARTER = Object.fromEntries(R.RULES.map(r => [r[0], r]));
  const ruleText = id => { const r = rules().find(x => x.id === id); return r ? r.rule : ''; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  // ---------- one person's numbers, from what the app already records ----------
  // late: clocked in more than 5 minutes after a scheduled start; missed: a past scheduled shift with no punch that day.
  function numbers(p, days){
    days = days || 90; const from = addDays(today(), -days), x = S().shifts || {}, site = S().site;
    const sched = ((x.sched || {})[site] || []).filter(s => s.who === p.n && s.date >= from && s.date < today());
    const pun = ((x.punches || {})[site] || []).filter(pu => pu.pid ? pu.pid === p.id : pu.who === p.n);
    const clockOn = ((x.punches || {})[site] || []).length > 0;
    let late = 0, missed = 0, onTime = 0;
    if (clockOn) sched.forEach(s => {
      const first = pun.filter(pu => isoDay(new Date(pu.in)) === s.date).sort((a,b) => a.in.localeCompare(b.in))[0];
      if (!first){ missed++; return; }
      const d = new Date(first.in), mins = d.getHours() * 60 + d.getMinutes(), [sh, sm] = s.start.split(':').map(Number);
      if (mins > sh * 60 + sm + 5) late++; else onTime++; });
    let ticks = 0; for (const k in (x.checks || {})){ if (!k.startsWith(site+':') || k.slice(site.length + 1) < from) continue;
      for (const t in x.checks[k]) if (x.checks[k][t] && x.checks[k][t].by === p.n) ticks++; }
    const sk = A.skills ? A.skills.TASKS.filter(t => A.skills.levelOf(p.n, t[0]) >= 3).length : 0;
    const teach = A.skills ? A.skills.TASKS.filter(t => A.skills.levelOf(p.n, t[0]) >= 4).length : 0;
    const f = file(p.id), last = f.reviews.slice().sort((a,b) => String(b.at).localeCompare(String(a.at)))[0];
    const open = f.actions.filter(a => ['verbal','written','final'].includes(a.kind) && !a.closed && a.at >= from).length;
    const praise = f.actions.filter(a => a.kind === 'praise' && a.at >= from).length;
    const flags = [], goods = [];
    if (clockOn && sched.length){ const rate = onTime / sched.length;
      (rate >= .9 ? goods : rate < .8 ? flags : []).push('On time '+onTime+' of '+sched.length+' shifts'); if (missed) flags.push(missed+' scheduled shift'+(missed > 1 ? 's' : '')+' with no clock-in'); }
    if (ticks >= 10) goods.push(ticks+' checklist steps ticked');
    if (sk) goods.push(sk+' task'+(sk > 1 ? 's' : '')+' they can do alone');
    if (last && last.rating) (last.rating >= 3 ? goods : flags).push('Last review: '+['','Needs a lot of work','Needs some work','Meets expectations','Above expectations','Outstanding'][last.rating]);
    if (open) flags.push(open+' open warning'+(open > 1 ? 's' : ''));
    const known = (clockOn && sched.length) || ticks || sk || last;
    const weeks = f.start ? Math.floor((Date.now() - new Date(f.start+'T12:00:00')) / 6048e5) : null;
    return {days, shifts:sched.length, clockOn, onTime, late, missed, ticks, skills:sk, teach, weeks, ontimePct:clockOn && sched.length ? Math.round(100 * onTime / sched.length) : null, last, open, praise, flags, goods,
      verdict: !known ? 'none' : flags.length ? 'concern' : goods.length ? 'good' : 'none'};
  }
  A.personNumbers = numbers;

  function numbersCard(p, n){
    const row = (k, v, cls) => h('div',{class:'item'}, h('span',{class:'small muted'}, k), h('b',{class:cls || null}, v));
    const c = h('div',{class:'card'}, h('h2',null, p.n+'\'s numbers, last '+n.days+' days'),
      h('p',{class:'small muted'},'From the time clock, checklists, skill levels and the HR file. Numbers don\'t tell the whole story, but they don\'t have moods either.'),
      h('div',{class:'list'},
        row('Shifts on the schedule', n.shifts ? String(n.shifts) : 'none recorded'),
        n.clockOn ? row('On time (within 5 min)', n.shifts ? n.onTime+' of '+n.shifts : '—', n.shifts && n.onTime / n.shifts < .8 ? 'warn' : null) : row('On time', 'no time clock records yet'),
        n.clockOn && n.missed ? row('Scheduled, no clock-in', String(n.missed), 'warn') : null,
        row('Checklist steps they ticked', String(n.ticks)),
        row('Tasks they can do alone', String(n.skills)),
        row('Last review', n.last ? A.fmtDate(n.last.at)+(n.last.rating ? ' · '+n.last.rating+' of 5' : '') : 'none yet'),
        row('Open warnings', String(n.open)), row('Recognition given', String(n.praise))));
    c.append(h('p',{class:'small'}, h('b',null, n.verdict === 'good' ? '✓ The numbers look good. ' : n.verdict === 'concern' ? '⚠ The numbers show something: ' : 'Not enough numbers yet. '),
      n.verdict === 'good' ? n.goods.join(' · ') : n.verdict === 'concern' ? n.flags.join(' · ') : 'Lean on the facts you write below.'));
    return c;
  }

  // ---------- pay steps: raises follow the work ----------
  // Raises given before the work can feel random. Each step says what earns
  // it, read from the app's own numbers; the owner keeps the dollar amounts on the Team pay screen.
  const steps = () => { const x = HB(); if (!Array.isArray(x.paySteps) || !x.paySteps.length) x.paySteps = R.PAY_STEPS.map(s => Object.assign({}, s));
    const s2 = x.paySteps.find(s => s.id === 's2'), own = R.PAY_STEPS[1]; if (s2 && own.NOTES.includes(s2.note)) s2.note = own.note; // still the starter's words: this kind's version
    return x.paySteps; };
  function stepCheck(n, s){ // [{t, ok}] for one step's needs, from numbers()
    const out = [];
    if (s.tasks) out.push({t:s.tasks+' tasks they can do alone (has '+n.skills+')', ok:n.skills >= s.tasks});
    if (s.teach) out.push({t:s.teach+' tasks they can teach (has '+n.teach+')', ok:n.teach >= s.teach});
    if (s.ontime) out.push({t:s.ontime+'% on time (has '+(n.ontimePct == null ? 'no clock records yet' : n.ontimePct+'%')+')', ok:n.ontimePct == null ? null : n.ontimePct >= s.ontime});
    if (s.weeks) out.push({t:s.weeks+' weeks on the team (has '+(n.weeks == null ? 'no start date in the HR file' : n.weeks)+')', ok:n.weeks == null ? null : n.weeks >= s.weeks});
    if (s.tasks || s.teach) out.push({t:'No open warnings', ok:!n.open});
    return out;
  }
  // The highest step whose needs are all met (unknowns don't count as met), and what the next one still needs.
  function earned(p){
    const n = numbers(p), L = steps(); let at = 0;
    L.forEach((s, i) => { if (stepCheck(n, s).every(c => c.ok === true)) at = i; });
    const next = L[at + 1] || null;
    return {n, at:L[at], next, missing:next ? stepCheck(n, next).filter(c => c.ok !== true) : []};
  }
  A.payEarned = earned;
  function earnedCard(p){
    const e = earned(p);
    return h('div',{class:'card '+(e.next && !e.missing.length ? 'ok' : ''),role:'status'}, h('h3',null,'Has the work earned it?'),
      h('p',null, h('b',null, p.n+' has reached: '+e.at.t+'. '), e.next ? (e.missing.length ? 'For '+e.next.t+' they still need: ' : 'Everything for '+e.next.t+' is met.') : 'That\'s the top step.'),
      e.missing.length ? h('ul',null, e.missing.map(c => h('li',null, (c.ok === null ? '? ' : '○ ')+c.t))) : null,
      h('p',{class:'small muted'},'From skill levels, the time clock and the HR file. A raise for a step not reached yet has nothing to point to, so it reads as a favor. Say what\'s missing instead.'));
  }
  function stepsCard(){
    const L = steps(), mgr = isMgr();
    const c = h('div',{class:'card'}, h('h2',null,'How raises are earned'),
      h('p',{class:'small muted'},'The same steps for everyone. Reach a step and keep it up, and the raise comes at the next review, if the store\'s numbers can carry it.'),
      h('ol',null, L.map(s => h('li',null, h('b',null, s.t+': '), s.note || '', h('span',{class:'small muted'}, [s.tasks ? ' · '+s.tasks+' tasks alone' : '', s.teach ? ' · teaches '+s.teach : '', s.ontime ? ' · '+s.ontime+'% on time' : '', s.weeks ? ' · '+s.weeks+' weeks' : ''].join(''))))));
    if (A.skills && A.VIEWS.skills) c.append(h('a',{class:'btn ghost sm',href:'#/skills'},'See your skill levels'));
    if (mgr){ const f = h('form',{class:'grid'}, L.map((s, i) => h('fieldset',{class:'grid g2'}, h('legend',null, 'Step '+(i+1)),
        h('label',{class:'f'},'Name', h('input',{name:'t'+i,value:s.t,maxlength:'30'})), h('label',{class:'f'},'What it looks like', h('input',{name:'note'+i,value:s.note||'',maxlength:'120'})),
        ...['tasks','teach','ontime','weeks'].map(k => h('label',{class:'f'}, {tasks:'Tasks alone',teach:'Tasks they teach',ontime:'% on time',weeks:'Weeks on the team'}[k], h('input',{type:'number',min:'0',name:k+i,value:String(s[k]||0)}))))),
        h('button',{class:'btn sm',type:'submit'},'Save the steps'));
      f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f); L.forEach((s, i) => { s.t = String(d.get('t'+i)||s.t).trim() || s.t; s.note = String(d.get('note'+i)||'').trim(); ['tasks','teach','ontime','weeks'].forEach(k => s[k] = Math.max(0, +d.get(k+i) || 0)); }); A.save(); toast('Saved'); A.route(); });
      c.append(h('details',null, h('summary',null,'Change the steps'), f)); }
    return c;
  }

  // ---------- store rules ----------
  // Wave 7 (zv313 #1): the staff refund helper (Need a decision?) builds its "In the last N days" button from the
  // owner's Returns rule. returnFit reads the day count and says where the helper can't follow the rule's words.
  const NUMW = {a:1, one:1, two:2, three:3, four:4, six:6, seven:7, ten:10, fourteen:14, thirty:30, sixty:60, ninety:90};
  function returnFit(text){
    const t = String(text || '').toLowerCase(), n = w => NUMW[w] || +w;
    const d = t.match(/\b(\d{1,3}|seven|ten|fourteen|thirty|sixty|ninety)[\s-]*(?:business )?days?\b/),
      w = t.match(/\b(\d{1,2}|a|one|two|three|four|six)[\s-]*weeks?\b/), m = t.match(/\b(\d{1,2}|a|one|two|three)[\s-]*months?\b/);
    const days = d ? n(d[1]) : w ? n(w[1]) * 7 : m ? n(m[1]) * 30 : null, off = [];
    if (!days) off.push('It has no number of days, so the refund helper still asks staff "In the last 30 days?". Add one, like "within 14 days".');
    const except = /\b(no (refunds?|returns?|cash)|final sale|non-?(refundable|returnable)|not (refundable|returnable)|(can'?t|cannot|can not) be (returned|refunded)|store credit only|exchanges? only|only (store credit|exchanges?))\b/.test(t);
    if (except) off.push('It names things with no refund. The helper shows staff your rule first and asks "Is it something your rule says can\'t be returned?" Tell them about these items too.');
    return {days:days && days > 0 && days <= 400 ? days : null, off, except};
  }
  A.returnFit = returnFit;
  function ruleCard(r, edit){
    const c = h('div',{class:'card rulecard','data-rid':r.id}, h('div',{class:'row'}, h('span',{class:'chip grey'}, areaOf(r) || 'Rule'), r.mgr ? h('span',{class:'chip amber'},'🔒 Managers only') : null, h('h2',{style:'margin:0'}, r.rule)),
      r.you ? h('p',null, h('b',null,'Why it helps you: '), r.you) : null,
      r.store && isMgr() ? h('p',{class:'small'}, h('b',null,'Why it helps the store: '), r.store) : r.store ? h('p',{class:'small'}, h('b',null,'Why the store needs it: '), r.store) : null,
      r.reason ? h('p',{class:'small'}, h('b',null,'In the owner\'s words: '), r.reason) : null,
      r.broken ? h('p',{class:'small muted'}, h('b',null,'If it\'s broken: '), r.broken) : null,
      edit && A.storeRule('returns') === r ? fitNote(r) : null,
      h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:() => show(r)},'Show this'),
        edit ? h('button',{class:'linkbtn small',type:'button',onclick:() => { editing = r.id; A.route(); }},'Edit') : null),
      edit && A.handoffAdd ? tellRow(r) : null); // fixp8 (p17): on every rule card, not only the one just saved
    return c;
  }
  // fixp7 (p17): nobody was told a rule was new. After a save, "Tell the team ›" posts it as a Note for next shift (the one
  // note the whole team sees: top of Today until each person taps Got it). Undo takes the note back.
  // fixp8 (p17): "Shows at the top…" only once it was sent; the button stays for telling again after a change
  let justSaved = null;
  const toldOf = r => (A.handoffNotes ? A.handoffNotes() : []).find(n => n.rule === r.rule) || null;
  function tellRow(r){
    const told = toldOf(r);
    return h('p',{class:'small ruletell'}, told ? h('span',{class:'ruletold'},'✓ Told the team '+A.fmtTime(told.at)+'. It shows at the top of everyone\'s Today until they tap Got it. ') : null,
      h('button',{class:(told || justSaved !== r.id ? 'btn ghost sm' : 'btn sm')+' ruletellbtn',type:'button',onclick:() => { justSaved = null;
        const n = A.handoffAdd({rule:r.rule}); A.route();
        A.undoToast('Sent as a Note for next shift. Staff see "New store rule: '+r.rule.slice(0, 60)+(r.rule.length > 60 ? '…' : '')+'" at the top of Today until they tap Got it.', () => {
          const s = A.state(); s.handoff = (s.handoff || []).filter(x => x.id !== n.id); A.save(); A.route(); }, 15000); }}, told ? 'Tell them again ›' : 'Tell the team ›'));
  }
  // What the staff refund helper does with this rule, and a warning where it can't follow it (owner and managers only)
  function fitNote(r){
    const f = returnFit(r.rule);
    return h('div',{class:'small retfit '+(f.off.length ? 'msg warn' : 'muted')},
      h('b',null,'Staff refund helper: '), f.days ? 'asks "In the last '+f.days+' days?" (from this rule).' : 'asks "In the last 30 days?".',
      f.off.length ? h('ul',null, f.off.map(x => h('li',null,x))) : null);
  }
  // Big, calm card for showing a rule to someone on the phone or tablet: the rule does the talking.
  function show(r){
    const d = h('dialog',{class:'rule-show','aria-label':'Store rule'},
      h('p',{class:'eyebrow'}, A.site().name+' · store rule'), h('h1',null, r.rule),
      r.you ? h('p',null, h('b',null,'Why: '), r.you) : null, r.store ? h('p',null, r.store) : null,
      r.broken ? h('p',{class:'small'}, h('b',null,'If it\'s broken: '), r.broken) : null,
      h('p',{class:'small muted'},'Same rule for everyone. Questions about it are welcome.'),
      h('button',{class:'btn',type:'button',onclick:() => { d.close(); d.remove(); }},'Close'));
    document.body.append(d); d.showModal ? d.showModal() : d.setAttribute('open','');
  }
  // Wave 8 (zv316, zv318): starter rules in this store's words. Rules about books only, or Wisconsin's forms, are
  // "off kind" for other stores. Rules an owner already kept are never touched.
  const BOOK_RULES = ['agecontent', 'buyused', 'paidorder', 'orderin', 'group', 'online', 'spill'];
  // Jan 1 2027 (k01-k12): rules about the register, the drawer and the sales floor don't fit work done at the client's place
  const COUNTER_RULES = ['drawer', 'bathroom', 'wrongchange', 'lostchild', 'theft', 'registerdown', 'pickupother', 'webreturn', 'declined', 'lowchange', 'holds', 'giftwrap', 'pricetag', 'giftcard', 'coupon', 'cod', 'favor', 'notours', 'pets', 'filming', 'returns', 'whereorder', 'broke', 'building', 'lockout', 'weather', 'taxexempt'];
  const noCounter = () => !!(A.noCounter && A.noCounter());
  // Starters that say something else at a client's place. Checks are how many cleaning clients pay, so "staff don't take a
  // check" is turned around; "stay behind the counter" is no help alone in someone's house. The owner decides on each.
  const AWAY = {
    check:['check', 'Money', 'A client pays by check: you can take it. 1. It is made out to the company, never to you. 2. The date and amount are filled in and it is signed. 3. Write the client\'s name and the amount in the app, or text the owner, before you leave. 4. Give the check to the owner the same day. Anything looks off? Say "Let me check with the owner," and call.',
      'Following the same four steps every time means a missing check is never on you.', 'The owner deposits it right away and knows who has paid.', 'Not a discipline rule.'],
    upset:['upset', 'Customers', 'If a customer is upset: 1. Let them finish. 2. Say "I\'m sorry that happened. Let me see what I can do." 3. Something missed? Offer to fix it now, before you leave. 4. Anything more, like money back: promise a call by a set time and tell the manager. If they\'re rude or threatening, step outside and call the person in charge.',
      'You\'re never expected to take abuse to keep a job.', 'Most upset customers stay if they feel heard quickly.', 'Not a discipline rule. Write down what happened so the owner can follow up.'],
    phone:['phone', 'At the job', 'Phones stay put away while you work in a client\'s home, unless you\'re using one for work or an emergency. Never photograph a client\'s things except for the job.',
      'The client sees someone they can trust in their home.', 'People hire a company again when they trust the person it sends.', 'A reminder in private. If it keeps happening: a coaching talk.'],
    uncomfortable:['uncomfortable', 'Safety', 'Someone at a client\'s place makes you uncomfortable (personal comments, asks where you live, stands too close): you can leave at any time. 1. Say "I have to step out." 2. Go outside or to your car. 3. Call or text the owner or manager. 4. Feel unsafe? Call 911 first. Leave the work and the supplies; you are never in trouble for leaving.',
      'Your safety comes before any job.', 'The owner can only protect you, and the next person, if they know.', 'Not a discipline rule.']};
  const isBook = () => !A.words || A.words().isBook;
  const offKind = r => !isBook() && BOOK_RULES.includes(r[0]);
  const FOOD_OFF = ['giftwrap', 'webreturn', 'pricetag', 'holds'];
  // not offered at all: counter rules with no counter, book rules in a food business or with no counter
  const notHere = r => noCounter() && COUNTER_RULES.includes(r[0]) || !isBook() && BOOK_RULES.includes(r[0]) && !!A.suits && A.suits({only:['cafe', 'nocounter', 'games']}) || FOOD_OFF.includes(r[0]) && !!A.suits && A.suits({only:['cafe']}); // k01, k10: gift wrap and price tags are not a cafe's
  // w35 (a01): Wisconsin rules are not offered at all to a store in another state
  // fixw40 (r03): rules about returns are filed under Returns (a new rule with no area gets it; old ones show there)
  const RET_TEXT = /\b(returns?|returned|refunds?|refunded|final sale|exchanges?)\b/i;
  // fixp8 (p17): a gift card rule that says "no refunds" was filed under Returns. A gift card rule with no word "return"
  // goes under Gift cards; the owner picks the area when saving anyway (this guess preselected).
  const guessArea = t => /\bgift ?cards?\b/i.test(t || '') && !/\breturn(s|ed)?\b/i.test(t || '') ? 'Gift cards'
    : /\bused books?\b|\bbuy(ing)? (used )?books\b/i.test(t || '') ? 'Used books' : RET_TEXT.test(t || '') ? 'Returns' : '';
  const areaOf = r => r.area || guessArea(r.rule);
  const offState = r => !!(A.taxState && !A.taxState().wi && /Wisconsin/.test(r.slice(2).join(' ')));
  const fitRule = r => noCounter() && AWAY[r[0]] ? AWAY[r[0]] : isBook() || BOOK_RULES.includes(r[0]) ? r : r.map((t, i) => i < 2 || typeof t !== 'string' ? t : A.ownWords(t.replace(/^A book is/, 'Stock is').replace(/looks read/g, 'looks used')));
  let editing = null, drafting = null; // drafting: a starter rule being reworded, not the store's until Save rule (Cancel used to keep it)
  // fixp7 (p17): a new rule's typing is kept on this device for the person who typed it (this tab, gone on a lock) until
  // it is saved, and the new-rule form has its Save right under the rule box.
  const RDK = 'ss-ruledraft', rdKey = () => RDK+':'+S().site+':'+(A.personKey ? A.personKey(A.me()) : A.me());
  const rdGet = () => { try { return JSON.parse(sessionStorage.getItem(rdKey()) || 'null') || {}; } catch(e){ return {}; } };
  const rdDrop = () => { try { Object.keys(sessionStorage).filter(k => k.startsWith(RDK)).forEach(k => sessionStorage.removeItem(k)); } catch(e){} };
  document.addEventListener('ss-lock', rdDrop);
  function ruleForm(r, linked){
    const back = () => { editing = null; if (linked) location.hash = '#/rules'; else A.route(); }; // linked: opened from #/rules/<id>
    const v0 = r || rdGet();
    const ruleBox = h('label',{class:'f'},'The rule, in one or two sentences', h('textarea',{name:'rule',rows:'2',maxlength:'400',required:true}, v0.rule || ''));
    // fixp8 (p17): a new rule picks its area by Save (the guess from its words preselected, until a pick)
    const AREAS = (noCounter() ? ['Money','Time','At the job','Customers','Safety'] : ['Returns','Gift cards','Money','Time','Floor','Customers']).concat(isBook() ? ['Used books'] : [], rules().map(x => x.area).filter(Boolean)).filter((x, i, L) => x !== 'Other' && L.indexOf(x) === i);
    let picked = !!(v0.area);
    const areaSel = r ? null : h('select',{name:'area',class:'ruleareasel',onchange:() => { picked = true; }}, AREAS.concat(v0.area && !AREAS.includes(v0.area) && v0.area !== 'Other' ? [v0.area] : []).map(a => h('option',{value:a}, a)), h('option',{value:'Other'},'Other'));
    const areaGuess = () => { if (!areaSel || picked) return; const g = guessArea(f.querySelector('textarea[name="rule"]').value); areaSel.value = g || 'Other'; };
    // fixp13 (p30): a rule only managers and the owner see (r.mgr; the server keeps it off staff logins, secure.sql rules_mask)
    const mgrBox = h('label',{class:'checkrow small rulemgr'}, h('input',{type:'checkbox',name:'mgr',checked:!!v0.mgr}), 'Only managers and the owner see this');
    const saveRow = h('div',{class:'row'}, h('button',{class:'btn sm',type:'submit'}, 'Save rule'),
        r && !r.draft ? h('button',{class:'linkbtn small',type:'button',onclick:() => { if (!confirm('Remove this rule?')) return; HB().rules = rules().filter(x => x !== r); A.save(); back(); }},'Remove') : null,
        r ? h('button',{class:'linkbtn small',type:'button',onclick:back},'Cancel') : null);
    const f = h('form',{class:'card grid'}, r ? h('h2',null, r.draft ? 'Write a rule' : 'Edit rule') : null, // a new rule: its fold says it
      r && r.draft ? h('p',{class:'small muted'},'This is the app\'s starter rule. Change the words to fit your store, then save.') : null,
      // w36 (a01): only the rule is needed; on a new rule the area and why boxes fold under one optional line
      ...(why => r ? [why[0], ruleBox, why.slice(1), mgrBox, saveRow] : [ruleBox, h('label',{class:'f rulearea'},'Area', areaSel), mgrBox, saveRow, h('details',Object.assign({class:'rulewhy'}, ['you','store','reason','broken'].some(k => v0[k]) ? {open:''} : {}), h('summary',null,'Add the why (optional) ›'), why.slice(1), h('div',{class:'row'}, h('button',{class:'btn sm',type:'submit'}, 'Save rule')))])([
      h('label',{class:'f'},'Area', h('input',{name:'area',value:v0.area || '',maxlength:'30',placeholder:'Time, Money, Floor, Customers…'})),
      h('label',{class:'f'},'Why it helps the person following it', h('textarea',{name:'you',rows:'2',maxlength:'400'}, v0.you || '')),
      h('label',{class:'f'},'Why the store needs it', h('textarea',{name:'store',rows:'2',maxlength:'400'}, v0.store || '')),
      h('label',{class:'f'},'Your own reason (optional, in your words)', h('textarea',{name:'reason',rows:'2',maxlength:'600'}, v0.reason || '')),
      h('label',{class:'f'},'What happens if it\'s broken', h('textarea',{name:'broken',rows:'2',maxlength:'400'}, v0.broken || ''))]));
    const KEYS = ['area','rule','you','store','reason','broken'];
    if (areaSel){ if (v0.area) areaSel.value = v0.area; else areaGuess(); f.addEventListener('input', e => { if (e.target && e.target.name === 'rule') areaGuess(); }); }
    if (!r) f.addEventListener('input', () => { const d = new FormData(f), o = {}; KEYS.forEach(k => { const x = String(d.get(k) || ''); if (x.trim() && (k !== 'area' || picked)) o[k] = x; });
      try { Object.keys(o).length ? sessionStorage.setItem(rdKey(), JSON.stringify(o)) : sessionStorage.removeItem(rdKey()); } catch(e){} });
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f), o = r || {id:'r'+uid(), at:new Date().toISOString(), by:A.me()};
      KEYS.forEach(k => o[k] = String(d.get(k) || '').trim()); o.upd = new Date().toISOString(); if (!o.area) o.area = areaOf(o);
      if (d.get('mgr')) o.mgr = true; else delete o.mgr;
      if (!r){ try { sessionStorage.removeItem(rdKey()); } catch(e){} }
      if (!r || r.draft){ delete o.draft; rules().push(o); } justSaved = o.id; A.save(); back(); toast(o.mgr ? 'Saved. Managers and the owner see it under Store rules.' : 'Saved. Everyone sees it under Store rules.');
      // Wave 2 (zv269): after Save, focus lands on the saved rule (the message above is read out: it is a live region)
      setTimeout(() => { const el = document.querySelector('main .rulecard[data-rid="'+o.id+'"] h2');
        if (el){ el.setAttribute('tabindex','-1'); el.scrollIntoView({block:'center'}); el.focus({preventScroll:true}); } }, 80); });
    // Wave 2 (zv269): "Change the words" opens with the rule's own box ready, not the bottom of the form
    if (r) setTimeout(() => { const ta = f.querySelector('textarea[name="rule"]'); if (ta && ta.isConnected){ ta.scrollIntoView({block:'center'}); ta.focus({preventScroll:true}); } }, 80);
    return f;
  }
  function rulesView(v){
    v.append(head('How this store runs', 'Store rules, with the why', 'The rules everyone works by, each with the reason. When a rule has to be enforced, show the rule, not your mood.'));
    const mgr = isMgr(), mine = rules().filter(r => mgr || !r.mgr);
    if (editing){ const r = mine.find(x => x.id === editing) || (drafting && drafting.id === editing ? drafting : null); v.append(ruleForm(r)); return; }
    // Wave 5 (zv294, council r123 B14): #/rules/<starter id> opens that rule ready to write (from Ask or Need a decision?)
    const sr = mgr && A.param() && R.RULES.filter(x => x[0] === A.param()).map(fitRule)[0];
    if (sr){ const [sid, area, rule, you, store, broken] = sr, r = mine.find(x => x.sid === sid);
      v.append(ruleForm(r || {draft:true, id:'r'+uid(), sid, area, rule, you, store, broken, at:new Date().toISOString(), by:A.me()}, true)); return; }
    // w36 (a01): "Write a rule" and the topic buttons come first, above the search and the money limits
    const left = mgr ? R.RULES.filter(r => !mine.some(x => x.sid === r[0]) && !HB().rulesSkip[r[0]] && !offState(r) && !notHere(r)).map(fitRule) : [];
    const fits = left.filter(r => !offKind(r)), far = left.filter(offKind);
    const topics = {}; fits.forEach(r => (topics[r[1] || 'Other'] = topics[r[1] || 'Other'] || []).push(r));
    // fixw38 (a01): "Write a rule" is open on top; the suggestions fold into one "Ideas (N)" row right under it
    let ideas = null;
    if (mgr){ v.append(h('details',{class:'card ownrule',open:''}, h('summary',null,'Write a rule'), ruleForm(null)));
      if (left.length){ ideas = h('details',{class:'card rulesug'}, h('summary',null,'Ideas ('+left.length+')'), h('p',{class:'small muted'},'Suggested rules: common small-store rules with the reasons written for the person following them. Keep one as it is, change the words, or skip it.'));
        v.append(ideas); } }
    // w33 (a01): the page ran very long. A search box and a Returns shortcut at the top; suggestions fold by topic.
    if (mine.length || mgr){ const find = h('input',{type:'search',class:'rulefind','aria-label':'Search the rules',placeholder:'Search, like "refund" or "late"'}),
        also = {return:['refund','exchange'], refund:['return']},
        filter = () => { const q = find.value.trim().toLowerCase(), ws = q ? [q].concat(also[q] || []) : [], hit = el => !q || ws.some(w => el.textContent.toLowerCase().includes(w));
          v.querySelectorAll('.rulecard, .rulesug .item').forEach(el => { el.style.display = hit(el) ? '' : 'none'; });
          v.querySelectorAll('.rulegrp').forEach(g => { g.style.display = [...g.querySelectorAll('.rulecard')].some(c => c.style.display !== 'none') ? '' : 'none'; });
          v.querySelectorAll('.rulesug details').forEach(d => { const any = [...d.querySelectorAll('.item')].some(x => x.style.display !== 'none'); d.style.display = any ? '' : 'none'; if (q && any) d.open = true; });
          if (ideas && q && [...ideas.querySelectorAll('.item')].some(x => x.style.display !== 'none')) ideas.open = true; };
      find.addEventListener('input', filter);
      v.append(h('div',{class:'row rulefindrow'}, find, h('button',{class:'btn ghost sm rulesreturns',type:'button',onclick:() => { find.value = 'return'; filter(); find.focus(); }},'Returns'))); }
    if (A.limitsLine) v.append(A.limitsLine());
    if (!mine.length) v.append(h('div',{class:'card'}, h('p',null, mgr ? 'No rules written yet. Start from Ideas above: keep, change or skip each one.' : 'The owner hasn\'t written the store rules down yet. Ask them, or use "Message the owner".'), mgr ? null : h('p',null,'Until then, ', h('a',{href:'#/away'},'Need a decision?'),' has a ready answer for common things (a spill, a refund, a package, a declined card), with search.')));
    const byArea = {}; mine.forEach(r => (byArea[areaOf(r) || 'Other'] = byArea[areaOf(r) || 'Other'] || []).push(r));
    for (const a in byArea){ const g = h('div',{class:'rulegrp'}, h('h2',{class:'sect'}, a)); byArea[a].forEach(r => g.append(ruleCard(r, mgr))); v.append(g); }
    v.append(stepsCard());
    if (!mgr) return;
    // Wave 8 (zv316, zv318): book-only rules wait in a closed box for other stores (still one tap away)
    const suggest = (box, list) => list.forEach(([sid, area, rule, you, store, broken]) => box.append(h('div',{class:'item'}, h('b',null, rule), h('p',{class:'small'}, 'Why it helps them: '+you),
        h('div',{class:'row'}, h('button',{class:'btn sm',type:'button','aria-label':'Keep rule: '+rule,onclick:() => { rules().push({id:'r'+uid(), sid, area, rule, you, store, broken, at:new Date().toISOString(), by:A.me()}); A.save(); A.route(); }},'Keep'),
          h('button',{class:'btn ghost sm',type:'button','aria-label':'Change the words of rule: '+rule,onclick:() => { drafting = {draft:true, id:'r'+uid(), sid, area, rule, you, store, broken, at:new Date().toISOString(), by:A.me()}; editing = drafting.id; A.route(); }},'Change the words'),
          h('button',{class:'btn quiet sm',type:'button','aria-label':'Skip rule: '+rule,onclick:() => { HB().rulesSkip[sid] = true; A.save(); A.route(); }},'Skip')))));
    if (left.length && ideas){
      const box = ideas;
      // w33 (a01): one closed fold per topic
      Object.keys(topics).forEach(a => { const d = h('details',{class:'rulesugtopic','data-topic':a}, h('summary',null, a+' ('+topics[a].length+')')); suggest(d, topics[a]); box.append(d); });
      if (far.length){ const more = h('details',null, h('summary',null, 'Rules written for bookstores ('+far.length+')'),
        h('p',{class:'small muted'},'Left out above because they may not fit your store. Keep any that do.')); suggest(more, far); box.append(more); }
    }
  }

  // ---------- explain a decision ----------
  const calls = () => HR().calls.filter(c => c.site === S().site);
  function shareText(c){
    const K = R.CALLS[c.kind] || R.CALLS.other, lines = [A.site().name+' · '+K.t.replace(/^A raise: /,'Pay: ')+(c.pname ? ' · for '+c.pname : ''), 'Date: '+A.fmtDate(c.at.slice(0,10)), '',
      'What was decided: '+c.what];
    if (c.reason) lines.push('', 'Why: '+c.reason);
    if (c.nums) lines.push('', 'The numbers behind it: '+c.nums);
    if (c.step) lines.push('', 'Pay step reached: '+c.step.at+'.'+(c.step.next ? (c.step.missing.length ? ' For '+c.step.next+', still to do: '+c.step.missing.join('; ')+'.' : ' Everything for '+c.step.next+' is met.') : ''));
    if (c.rid && ruleText(c.rid)){ const r = rules().find(x => x.id === c.rid); lines.push('', 'The store rule: '+r.rule+(r.you ? ' (Why: '+r.you+')' : '')); }
    if (c.change) lines.push('', 'What would change it: '+c.change);
    if (c.revisit) lines.push('We\'ll look at it again by: '+A.fmtDate(c.revisit));
    lines.push('', 'This was decided the same way it would be for anyone in the same spot. Questions are welcome, and you can write your side on the back.');
    return lines.join('\n');
  }
  function callsView(v){
    v.append(head('People · fair decisions', 'Explain a decision', 'Hours cut, a raise that has to wait, a rule enforced: weigh the options with clear eyes, then let the reason and the numbers do the talking.'));
    if (!isMgr()){ v.append(A.needLevel('manager','Explaining decisions')); return; }
    const kind = A.param() && R.CALLS[A.param()] ? A.param() : null;
    if (!kind){
      v.append(h('div',{class:'tiles'}, Object.entries(R.CALLS).map(([k, x]) => h('a',{class:'tile',href:'#/calls/'+k}, h('span',{class:'ic','aria-hidden':'true'}, x.ic), h('b',null, x.t)))));
      const past = calls().slice().reverse();
      if (past.length) v.append(h('div',{class:'card'}, h('h2',null,'Decisions you\'ve explained'), h('div',{class:'list'}, past.map(c => h('div',{class:'item'},
        h('span',{class:'small muted'}, A.fmtDate(c.at.slice(0,10))+' · '+(R.CALLS[c.kind] || R.CALLS.other).t+(c.pname ? ' · '+c.pname : '')+(c.told ? ' · ✓ explained '+A.fmtDate(c.told) : '')+(c.revisit ? ' · look again '+A.fmtDate(c.revisit) : '')),
        h('p',null, c.what), h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:() => printCall(c)},'Print or share'),
          h('button',{class:'btn quiet sm',type:'button',onclick:e => A.copy(shareText(c), e.target)},'Copy the text'),
          !c.told ? h('button',{class:'linkbtn small',type:'button',onclick:() => { c.told = today(); A.save(); A.route(); }},'Mark explained') : null))))));
      v.append(guideCard()); return;
    }
    const K = R.CALLS[kind], ppl = team().filter(p => p.tier !== 'owner');
    const f = h('form',{class:'card grid'}, h('h2',null, K.ic+' '+K.t),
      kind !== 'change' ? h('label',{class:'f'},'Who it affects', h('select',{name:'pid'}, h('option',{value:''},'(everyone, or nobody in particular)'), ppl.map(p => h('option',{value:p.id}, p.n)))) : null,
      h('div',{class:'why small',role:'note'}, h('b',null,'Think it through: '), h('ul',null, K.ask.map(q => h('li',null,q)))),
      h('label',{class:'f'},'Option A', h('input',{name:'oa',maxlength:'200',placeholder:'e.g. Cut Tuesday evenings for everyone in January'})),
      h('label',{class:'f'},'Option B', h('input',{name:'ob',maxlength:'200',placeholder:'e.g. Cut one person\'s hours more'})),
      h('label',{class:'f'},'If nothing changes', h('input',{name:'on',maxlength:'200',placeholder:'e.g. Payroll is $400 over what January sales carry'})),
      h('label',{class:'f'},'What it costs the store, and what it costs them', h('textarea',{name:'cost',rows:'3',maxlength:'1000',placeholder:'Store: saves $180 a month. Them: about $90 less a month; they may look for a second job.'})));
    if (kind === 'raiseyes' || kind === 'raiseno'){ const slot = h('div'), sel = f.querySelector('select[name="pid"]');
      const draw = () => { const p = findP(sel.value); slot.replaceChildren(p ? earnedCard(p) : h('p',{class:'small muted'},'Pick the person to see whether the work has earned the next pay step.')); };
      sel.addEventListener('change', draw); draw(); f.insertBefore(slot, sel.closest('label').nextSibling); }
    const money = K.ripple && A.ripplePanel ? h('div') : null; let rv = null;
    if (money){ f.append(h('details',null, h('summary',null,'See the money (Ripple effects)'), money)); A.ripplePanel(money, K.ripple, null, vals => { rv = vals; }); }
    f.append(
      h('label',{class:'f'},'What you decided', h('textarea',{name:'what',rows:'2',maxlength:'600',required:true})),
      h('label',{class:'f'},'Why, in plain words they\'ll read', h('textarea',{name:'reason',rows:'3',maxlength:'1200',placeholder:'January sales are about a third lower every year, and payroll has to follow sales.'})),
      h('label',{class:'f'},'Numbers you\'re OK sharing with them', h('textarea',{name:'nums',rows:'2',maxlength:'600',placeholder:'Last January: $6,100 in sales. Payroll target: under 25% of sales.'})),
      rules().length ? h('label',{class:'f'},'The store rule it follows (if any)', h('select',{name:'rid'}, h('option',{value:''},'(none)'), rules().map(r => h('option',{value:r.id}, r.rule.slice(0,80))))) : '',
      h('label',{class:'f'},'What would change it', h('textarea',{name:'change',rows:'2',maxlength:'600',placeholder:'If February sales are back over $8,000, the hours come back.'})),
      h('label',{class:'f'},'Look at it again by', h('input',{type:'date',name:'revisit',value:addDays(today(), 60)})),
      h('label',{class:'f'},'Would you decide the same for anyone else in their spot?', h('select',{name:'same',required:true}, ['','Yes','Not sure','No'].map(x => h('option',{value:x}, x || '(pick one)')))),
      h('button',{class:'btn',type:'submit'},'Save and make the page to share'));
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f), g = k => String(d.get(k) || '').trim(), p = findP(g('pid'));
      if (g('same') === 'No' && !confirm('You said you wouldn\'t decide the same for someone else. That\'s the moment to stop and ask why. Save anyway?')) return;
      const c = {id:'c'+uid(), site:S().site, kind, pid:p ? p.id : '', pname:p ? p.n : '', at:new Date().toISOString(), by:A.me(),
        options:{a:g('oa'), b:g('ob'), none:g('on'), cost:g('cost')}, what:g('what'), reason:g('reason'), nums:g('nums'), rid:g('rid'), change:g('change'), revisit:g('revisit'), same:g('same'), ripple:rv || null};
      if (p && (kind === 'raiseyes' || kind === 'raiseno')){ const e = earned(p); c.step = {at:e.at.t, next:e.next ? e.next.t : '', missing:e.missing.map(m => m.t)}; }
      HR().calls.push(c); A.save(); toast('Saved. Share the page, then mark it explained.'); printCall(c); A.go('calls'); });
    v.append(f, guideCard());
  }
  function printCall(c){
    const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print, or use Copy the text');
    w.document.write('<!doctype html><meta charset="utf-8"><title>'+esc(A.site().name)+'</title><style>body{font:15px/1.55 system-ui;max-width:640px;margin:2rem auto;padding:0 1rem}h1{font-size:20px}p{white-space:pre-wrap}.box{height:7rem;border:1px solid #bbb}</style>'+
      '<h1>'+esc(A.site().name)+'</h1><p>'+esc(shareText(c))+'</p><h2>Your side (optional)</h2><div class="box"></div>');
    w.document.close(); w.focus();
  }
  function guideCard(){
    return h('details',{class:'card'}, h('summary',null,'Being your own HR: 8 plain rules'),
      h('ol',null, R.HR_GUIDE.map(([t, b]) => h('li',null, h('b',null,t+'. '), b))),
      A.whyDeep ? A.whyDeep('fairness', 'The research behind this') : null,
      h('p',{class:'small muted'},'Learning and record keeping, not legal advice. For anything that could end up in court, talk to an employment lawyer first.'));
  }

  // ---------- performance or personal? ----------
  function fairView(v){
    const p = findP(A.param());
    v.append(h('a',{class:'small',href:p ? '#/hrfile/'+encodeURIComponent(p.id) : '#/hr'},'← '+(p ? p.n+'\'s HR file' : 'HR files')));
    v.append(head('Before a write-up', 'Performance or personal?', 'Two minutes to separate how the work is going from how you feel right now. Both are real; only one belongs in a write-up.'));
    if (!isMgr()){ v.append(A.needLevel('manager','This check')); return; }
    if (!p){ v.append(h('div',{class:'card'}, h('p',null,'Pick a person on the HR files screen first.'), h('a',{href:'#/hr'},'Open HR files'))); return; }
    const n = numbers(p); v.append(numbersCard(p, n));
    const f = h('form',{class:'card grid'}, h('h2',null,'Five honest questions'), h('p',{class:'small muted'},'Only you and other managers see these answers.'));
    R.FAIR.forEach(([k, q, hint, type], i) => {
      const lab = h('div',{class:'f'}, h('b',null,(i+1)+'. '+q), h('p',{class:'small muted'}, hint));
      if (type === 'text') lab.append(h('textarea',{name:k,rows:'3',maxlength:'1500',placeholder:'e.g. 12/3, 4:15 PM: told a customer "that\'s not my job" and walked away.'}));
      else if (type === 'rule') lab.append(rules().length ? h('select',{name:k}, h('option',{value:''},'(no written rule covers it)'), rules().map(r => h('option',{value:r.id}, r.rule.slice(0,90)))) : h('p',{class:'small'},'No rules written yet. ', h('a',{href:'#/rules'},'Write the store rules'), h('input',{type:'hidden',name:k,value:''})));
      else lab.append(h('div',{class:'seg',role:'radiogroup'}, type.map((o, j) => h('label',{class:'checkrow'}, h('input',{type:'radio',name:k,value:o,required:true,checked:j === 0 && k === 'timing' ? false : null}), o))));
      f.append(lab);
    });
    const out = h('div');
    f.append(h('button',{class:'btn',type:'submit'},'See what the answers say'));
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f), a = {}; R.FAIR.forEach(([k]) => a[k] = String(d.get(k) || '').trim());
      const res = judge(a, n), rec = {id:'f'+uid(), at:new Date().toISOString(), by:A.me(), a, verdict:res.k, nums:{goods:n.goods, flags:n.flags}};
      const fw = HR().people[p.id] = HR().people[p.id] || {}; (fw.fair = Array.isArray(fw.fair) ? fw.fair : []).push(rec); A.save(); out.replaceChildren(result(p, res, a, n)); out.scrollIntoView({behavior:'smooth', block:'start'}); });
    v.append(f, out, guideCard());
  }
  // The answer: wait (timing), facts first, rule first, personal, not sure, or performance.
  function judge(a, n){
    const feelOff = a.feel && a.feel !== R.FAIR[4][3][0];
    if (a.timing === 'Yes') return {k:'wait', t:'Pause. Get advice before any discipline.', b:'Discipline soon after a complaint, a request or leave can look like payback even when it isn\'t, and the law treats payback as its own violation. Write down only facts with dates, wait a few days, and if it still needs a warning, talk to an employment lawyer first.'};
    if (a.facts.length < 20) return {k:'facts', t:'There\'s nothing to write up yet.', b:'Without dates and what was seen or said, a write-up is an opinion. Next time it happens, write the facts the same day. If it\'s already bothering you, have a plain talk instead.'};
    if (a.same === 'No, probably not') return {k:'personal', t:'This looks more personal than performance.', b:'You said you wouldn\'t write up someone else for the same thing. That\'s the sign. Have a plain talk about the behavior instead, and look at what\'s making this person different for you.'};
    if (!a.rule) return {k:'rule', t:'Write the rule first.', b:'If no written rule covers it, the fair first step is to write the rule, show it to everyone, and start counting from there. A coaching talk is fine; a warning is not, yet.'};
    if (n.verdict === 'good' && feelOff) return {k:'personal', t:'The numbers are good, and the feeling is strong. Look twice.', b:'Their work numbers say they\'re doing the job. If this is one moment, a short private talk fixes it. If you\'ve been short with them lately, making amends now keeps a good worker.'};
    if (a.same === 'Not sure') return {k:'coach', t:'Start with a coaching talk.', b:'You weren\'t sure you\'d do the same for anyone else. A coaching talk is fair either way: it names the rule and what\'s expected, and it goes in the file as a talk, not a warning.'};
    return {k:'go', t:'This is about the work. Go ahead, by the steps.', b:'Clear facts, a written rule, and you\'d do the same for anyone. Write it as facts, say what\'s expected from now on and by when, and tell them in person. Signing means they received it, not that they agree.'};
  }
  function result(p, res, a, n){
    const c = h('div',{class:'card '+(res.k === 'go' ? 'ok' : res.k === 'wait' ? 'warn' : ''),role:'status'}, h('h2',null, res.t), h('p',null, res.b));
    const pre = kind => { try { sessionStorage.setItem('ss-hr-prefill', JSON.stringify({pid:p.id, kind, what:a.facts, expect:ruleText(a.rule)})); } catch(e){} A.go('hrfile/'+encodeURIComponent(p.id)); };
    if (res.k === 'go') c.append(h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:() => pre('written')},'Write it in the HR file'), h('button',{class:'btn ghost',type:'button',onclick:() => pre('verbal')},'Make it a verbal warning')));
    if (res.k === 'coach' || res.k === 'rule') c.append(h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:() => pre('coach')},'Note a coaching talk'), res.k === 'rule' ? h('a',{class:'btn ghost',href:'#/rules'},'Write the rule') : null));
    if (res.k === 'personal'){
      const good = n.goods.length ? n.goods.join(', ').toLowerCase() : 'the work you do here';
      const script = 'Hey, can I grab you for a minute? I\'ve been short with you lately, and that\'s on me, not you. '+
        'I looked at the numbers: '+good+'. That\'s good work, and I should say so more. If something\'s bugging you about the job, I\'d like to hear it.';
      c.append(h('h3',null,'Making amends, if it fits'), h('p',{class:'small muted'},'Short, private, specific, and no "but" at the end. Then let it go: nothing goes in the file.'),
        h('blockquote',null, script), h('div',{class:'row'}, h('button',{class:'btn ghost sm',type:'button',onclick:e => A.copy(script, e.target)},'Copy'),
          h('button',{class:'btn sm',type:'button',onclick:() => { try { sessionStorage.setItem('ss-hr-prefill', JSON.stringify({pid:p.id, kind:'praise', what:'Thanked them for '+good+'.', expect:''})); } catch(e){} A.go('hrfile/'+encodeURIComponent(p.id)); }},'Log some recognition instead')));
    }
    if (res.k === 'wait') c.append(h('p',null, h('a',{href:'https://www.eeoc.gov/employers/small-business/8-what-retaliation-and-how-can-i-prevent-it',target:'_blank',rel:'noopener'},'What counts as retaliation (EEOC, for small businesses)')));
    c.append(h('p',{class:'small muted'},'Saved in '+p.n+'\'s HR file, so the next check can see this one.'));
    return c;
  }

  A.fairLink = pid => h('a',{class:'btn ghost sm',href:'#/fair/'+encodeURIComponent(pid)},'⚖️ Performance or personal? (2 min)');
  A.fairLast = pid => { const f = file(pid).fair; return f[f.length - 1] || null; };
  A.storeRules = rules;
  // Anchor 5 (a01): an owner who wrote their own rule under the area "Returns" (not from the starter) never reached the
  // staff refund card. The starter's rule first, else the newest own rule in a Returns or Refunds area.
  const AREA_OF = {returns:/^\s*(returns?|refunds?)\b/i};
  // fixw40 (r03): a rule the owner wrote with no area ("Anything tagged Vintage is final sale. No cash refunds.") is the
  // returns rule too, so Need a decision? shows it first instead of the starter rule
  const seeRules = () => rules().filter(x => !x.mgr || isMgr()); // fixp13: a rule for managers never answers at the counter
  A.storeRule = sid => seeRules().find(x => x.sid === sid) || (AREA_OF[sid] ? seeRules().slice().reverse().find(x => !x.sid && AREA_OF[sid].test(x.area || '')) : null)
    || (sid === 'returns' ? seeRules().slice().reverse().find(x => !x.sid && !x.draft && RET_TEXT.test(x.rule || '') && areaOf(x) === 'Returns') : null) || null; // fixp8 (p17): not one filed under Gift cards
  A.register({id:'referee', name:'Fair and clear', what:'Store rules with the why, a page that explains decisions about hours and pay, and a "performance or personal?" check before any write-up.', tiers:['staff','lead','manager','owner'],
    views:{rules:{t:'Store rules', ic:'⚖️', render:rulesView, area:'home', group:'Start here'},
           calls:{t:'Explain a decision', ic:'🧭', render:callsView, min:'manager', area:'people', group:'Fair and clear'},
           fair:{t:'Performance or personal?', ic:'⚖️', render:fairView, min:'manager', hidden:true}}});
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('referee')) t.modules.push('referee'); });
  if (A.addScreenTips) A.addScreenTips({rules:'Every rule with its reason. Tap "Show this" to hand someone the rule on screen, so the rule does the talking.',
    calls:'Pick the kind of decision. Weigh the options, write the reason and what would change it, then share the page with the person.'});
})();
