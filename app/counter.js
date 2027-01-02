// "Learn this": an optional strip under the title of the everyday Front desk screens (cash drawer, cash training,
// checklists, customer pickup, customer wants a book, customer notes, Ask). Christian, Dec 5 2026: training and
// comics "as an option" on these screens, with evidence-backed tips, body language and what to get for orders.
//   Guided ("Show me around"): a folded card. Closed, it shows the one-line tip; open, the comic still, quick tips,
//                              body language, what to get (orders), the research in one line, and links to the full
//                              lesson and the matching course.
//   Expert ("I know my way"), or "Don't show this here": one quiet line with the lesson link and "Show here".
// Never blocks the screen and never required. Data: SSBasicsData.learnAt / learnCourse (counter-data.js).
// Hidden screens are kept on this device (localStorage), like the other tip switches.
(function(){
  const A = window.SSApp, B = window.SSBasicsData; if (!A || !B) return;
  const {h} = A;
  const HIDE = 'shop-steady-learnthis-hide';
  const hidden = () => { try { return JSON.parse(localStorage.getItem(HIDE)) || {}; } catch(e){ return {}; } };
  const setHidden = (id, on) => { const x = hidden(); if (on) x[id] = 1; else delete x[id]; try { localStorage.setItem(HIDE, JSON.stringify(x)); } catch(e){} };
  // fixw33 (anchor 21, a11): a lesson opened once and closed (or left open when leaving the screen) is a one-line link for
  // that person after that (per person on a store tablet: A.personKey), so it never opens over the Clock in button again.
  const SEEN = 'ss-learn-closed', seenKey = id => A.personKey ? A.personKey(id) : id;
  const seen = id => { try { return !!(JSON.parse(localStorage.getItem(SEEN)) || {})[seenKey(id)]; } catch(e){ return false; } };
  const setSeen = k => { try { const x = JSON.parse(localStorage.getItem(SEEN)) || {}; x[k] = 1; localStorage.setItem(SEEN, JSON.stringify(x)); } catch(e){} };
  let openOn = null; // {id, hash, k}: the strip open now (k: the person's key, taken while they are tapped in)
  addEventListener('hashchange', () => { if (openOn && openOn.hash !== location.hash) setSeen(openOn.k); openOn = null; });
  document.addEventListener('ss-lock', () => { if (openOn) setSeen(openOn.k); openOn = null; });
  addEventListener('pagehide', () => { if (openOn) setSeen(openOn.k); });
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const forMe = l => !(A.lessonFits && !A.lessonFits(l.id)) && ((RANK[A.state().tier] || 1) >= (RANK[l.who] || 3) || !!(l.roles && l.roles[A.state().tier]));
  // Wave 3 (zv275): a lesson written for managers can carry a tip for staff (tipStaff); staff see that one instead.
  // w24 (a01): a tip about one job (a fire, "profit is on paper") showed on screens it doesn't fit (Team logins, Today's
  // sales). A lesson with tipOn shows its tip only on those screens; elsewhere the strip names the lesson.
  // fixp5 (p13): tipOff [view ids]: screens where the tip is off-topic (gift cards and the drawer's bill tip)
  const tipOf = (l, id) => (l.tipOn && !l.tipOn.includes(id)) || (l.tipOff && l.tipOff.includes(id)) ? l.t : (l.tipStaff && (RANK[A.state().tier] || 1) < (RANK[l.who] || 3) ? l.tipStaff : l.tip);
  const learn = id => (window.SSLearnData || {})['lesson:'+id] || {};
  // Store-type words (Dec 24): lines about books in general read in this store's words; a bookstore's stay as written
  // anchor 17 (a09): a missing line never prints as "null" under Learn this
  const ow = t => t == null ? '' : A.ownWords ? A.ownWords(t) : t;
  const STR = {strong:'Strong evidence', some:'Some evidence', thin:'Thin evidence'};

  function full(view, id, ls, l){
    if (A.resaleLesson) l = A.resaleLesson(l); // fixp5 (p11): not Wisconsin: no S-211 in the strip's tip
    const x = learn(l.id), course = B.learnCourse && B.learnCourse[id], c = course && A.viewOn && A.viewOn('training') && !(A.courseName && !A.courseName(course)) ? course : null;
    // fixp11 (p25 #6): on Cash training the quiz is needed to run the register, so "optional" read wrong there
    const box = h('details',{class:'card learnthis', 'data-lesson':l.id},
      h('summary',null, h('span',{class:'lt-ic','aria-hidden':'true'},'🎓'),
        h('span',{class:'lt-head'}, h('b',null,'Learn this'), h('span',{class:'small muted'}, (id === 'cashtrain' ? ' · needed for the drawer' : ' · optional')+(l.min ? ' · '+l.min+' min' : '')), h('span',{class:'lt-tip small'}, ow(tipOf(l, id))))));
    let drawn = false;
    // the inside is drawn on first open, so the screen stays light until someone asks
    box.addEventListener('toggle', () => { if (box.open) openOn = {id, hash:location.hash, k:seenKey(id)}; else if (drawn){ setSeen(seenKey(id)); openOn = null; }
      if (!box.open || drawn) return; drawn = true;
      const still = A.sitcomAt && A.sitcomAt('lesson:'+l.id, 'now'); if (still) box.append(still);
      if (x.exec && x.exec.length) box.append(h('div',{class:'lt-part'}, h('h3',null,'Quick tips'), h('ul',{class:'small'}, x.exec.map(t => h('li',null,ow(t))))));
      if (l.get && l.get.length) box.append(h('div',{class:'lt-part lt-get'}, h('h3',null,'What to get for an order'),
        h('ol',{class:'small'}, l.get.map(([w, y]) => h('li',null, h('b',null,ow(w)), ' ', h('span',{class:'muted'}, ow(y)))))));
      if (l.body && l.body.length) box.append(h('div',{class:'lt-part'}, h('h3',null,'Body language'), h('ul',{class:'small'}, l.body.map(t => h('li',null,ow(t))))));
      const ev = (l.ev || [])[0];
      if (A.researchLine) box.append(A.researchLine('lesson:'+l.id));
      else if (ev) box.append(h('p',{class:'small muted lt-ev'}, h('span',{class:'chip '+(ev[3] === 'strong' ? 'calm' : 'grey')}, STR[ev[3]] || ''), ' ', ev[0], ' ', h('a',{href:ev[2], target:'_blank', rel:'noopener'}, ev[1])));
      box.append(h('div',{class:'row lt-links'},
        h('a',{class:'btn sm', href:'#/lesson/'+l.id}, 'Full lesson ('+l.min+' min)'),
        c ? h('a',{class:'btn quiet sm', href:'#/course/'+c}, 'Take the course') : null,
        ...ls.slice(1).map(o => h('a',{class:'chip', href:'#/lesson/'+o.id}, o.ic+' '+o.t))),
        h('p',{class:'small muted'}, h('button',{class:'linkbtn small', type:'button', onclick:() => { setHidden(id, true); A.route(); }}, 'Don\'t show this here'),
          ' · Comic scenes can be hidden in any lesson.'));
    });
    return box;
  }
  function mini(id, l){
    return h('p',{class:'small muted lt-mini'}, '🎓 Learn this: ', h('a',{href:'#/lesson/'+l.id}, ow(l.t)),
      hidden()[id] ? [' · ', h('button',{class:'linkbtn small', type:'button', onclick:() => { setHidden(id, false); A.route(); }}, 'Show here')] : null);
  }
  const LEARN_FOR = [
    {fits:{only:['nocounter']}, at:{handbook:['oneboss'], knowhow:['oneboss'], timeback:['oneboss'], oldway:['oneboss'], away:['oneboss'], phone:['dayoff'], oneoff:['writeoffs'], teach:['oneboss'], openshop:['insurance', 'cash', 'structure'], owed:['cash'], lines:['cash'], calendar:['schedule']}},
    {fits:{only:['cafe']}, at:{handbook:['oneboss'], knowhow:['oneboss'], timeback:['oneboss'], oldway:['oneboss'], turnover:['sweep'], oneoff:['writeoffs'], lines:['cash'], titles:[]}},
    {fits:{not:['bookstore']}, at:{handbook:['oneboss'], knowhow:['oneboss'], timeback:['oneboss'], oldway:['oneboss'], oneoff:['writeoffs'], lines:['cash'], titles:[]}}];
  A.learnThis = (view, id) => {
    // fixp12 (p27): the store's own lessons for this job (knowhow.js), right under the title
    { const k = A.knowOn && A.knowOn(id), hd = k && view.querySelector('.head'); if (k){ if (hd) hd.after(k); else view.prepend(k); } }
    // Jan 1 2027 (k01-k12): a card that is about another screen's job for this kind is swapped or left out
    const swap = A.words && !A.words().isBook && (LEARN_FOR.find(x => A.suits(x.fits) && id in x.at) || {at:{}}).at[id];
    const ids = swap || (B.learnAt || {})[id]; if (!ids || !ids.length) return;
    if (id === 'oneoff' && A.param && A.param() === 'line') return; // fixp13 (p27): a gift line is not buying used books
    if (id === 'away' && A.param && A.param()) return; // anchor 10 (a11): a refund opened with the day-off lesson; one topic shows none
    const ls = ids.map(k => B.lessons[k]).filter(l => l && forMe(l)); if (!ls.length) return;
    const l = ls[0], expert = A.helpLevel && A.helpLevel() === 'expert', faded = !expert && A.helpFaded && A.helpFaded();
    // anchor 3: one line after the screen's first visit (A.whyFirst, fillin.js)
    const keep = openOn && openOn.id === id && openOn.hash === location.hash; // open now: a redraw keeps it
    const el = !keep && (expert || hidden()[id] || seen(id) || (A.whyFirst && !A.whyFirst('learn:'+id))) ? mini(id, l) : faded ? h('div',null, mini(id, l), A.fadeNote()) : full(view, id, ls, l);
    // fixw33 (a11): on the store tablet's Hi screen and the clock page the clock card comes first; the lesson goes under it
    if (id === 'kiosk' || id === 'clock'){ view.append(el); // the clock card draws a moment later (after the team list)
      const put = () => { const c = view.querySelector('.myclock, .kioskcard'); if (c && c.nextElementSibling !== el) c.after(el); return !!c; };
      if (!put()){ const mo = new MutationObserver(() => { if (put()) mo.disconnect(); }); mo.observe(view, {childList:true, subtree:true}); setTimeout(() => mo.disconnect(), 5000); }
      return; }
    const hd = view.querySelector('.head'); if (hd) hd.after(el); else view.prepend(el);
  };
})();
