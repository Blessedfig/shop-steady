// How this store talks (Christian, Dec 6 2026: "3 setup questions per store"). No single persona per town:
// each store answers three questions once, in quick start or under Settings, and the app follows them.
//   joke   'full' (every comic scene), 'some' (one scene per lesson, the rest one tap away), 'none' (no comic scenes)
//   names  'first' ("Hi Margaret, ...") or 'formal' ("Hello Margaret Kowalski, ...") in messages to customers
//   money  'cash' (pay as you go) or 'borrow' (open to borrowing to grow): sets the opening note on the loans lesson
// Saved per store in the shared 'setup' area (S().setup[site].way), so every phone and the tablet agree.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast} = A;
  const S = () => A.state();
  const DEFAULT = {joke:'full', names:'first', money:'cash'};
  const Q = [
    ['joke', 'How much joking do you want in the lessons?', [['full','The full comics','Every scene, with the cast.'],['some','A little','One scene per lesson, the rest one tap away.'],['none','None','Straight to the point.']]],
    ['names', 'How do you talk to customers in messages?', [['first','First names','"Hi Margaret, your book is in."'],['formal','Full names, a bit formal','"Hello Margaret Kowalski, your book is in."']]],
    ['money', 'How do you like to handle money?', [['cash','Pay as I go','Save up, prepay, borrow only if I must.'],['borrow','Borrow to grow','Open to a loan when it pays for itself.']]]
  ];
  const way = () => Object.assign({}, DEFAULT, ((S().setup || {})[S().site] || {}).way || {});
  const answered = () => !!(((S().setup || {})[S().site] || {}).way);
  function set(k, v){ const st = S().setup[S().site] = S().setup[S().site] || {}; st.way = Object.assign({}, way(), st.way, {[k]:v}); A.save(); }

  // The three questions as one form; onDone runs after "Save".
  function form(onDone, label){
    const pick = Object.assign({}, way());
    const box = h('div',{class:'storeway'});
    Q.forEach(([k, q, opts]) => {
      const g = h('div',{class:'qstypes',role:'radiogroup','aria-label':q}, opts.map(([v, t, sub]) => {
        const b = h('button',{type:'button',class:'qstype',role:'radio','aria-checked':String(pick[k] === v),onclick:() => { pick[k] = v; g.querySelectorAll('.qstype').forEach(x => x.setAttribute('aria-checked', String(x === b))); }},
          h('b',null,t), h('span',{class:'small'}, A.word ? sub.replace('your book is in', A.word('ready')) : sub)); return b; }));
      box.append(h('h2',null,q), g);
    });
    box.append(h('p',{class:'small muted'},'Every person in the store sees the app this way. Change it any time under Settings › How your store talks.'),
      h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:() => { const st = S().setup[S().site] = S().setup[S().site] || {}; st.way = Object.assign({}, pick); A.save(); if (onDone) onDone(); else toast('Saved'); }}, label || 'Save')));
    return box;
  }

  // Greeting for a message to a customer, by the store's choice.
  const greet = n => { const full = String(n || '').trim(), first = full.split(/\s+/)[0];
    return way().names === 'formal' ? 'Hello' + (full ? ' ' + full : '') : 'Hi ' + (first || 'there'); };

  // Opening note on the loans lesson, by the store's money habit.
  function moneyNote(id){
    if (id !== 'loans' || !answered()) return null;
    return way().money === 'cash'
      ? h('p',{class:'card soft small'}, 'Your store pays as it goes. This lesson is here so you can size up a loan or an advance if one is ever offered, not to talk you into one. Cash and slow months come first: ', h('a',{href:'#/lesson/cash'},'Cash: why profit isn\'t money in the bank'), '.')
      : h('p',{class:'card soft small'}, 'Your store is open to borrowing to grow. Before you sign, put the real yearly cost next to what the loan will earn. The calculator below does it with your numbers.');
  }

  function view(v){
    v.append(head('This store', 'How your store talks', 'Three answers, and every screen follows them: the lessons, the messages to customers and the money lessons.'));
    v.append(h('div',{class:'card'}, form(() => { toast('Saved'); A.route(); })));
    if (A.VIEWS.brandvoice) v.append(h('p',null, h('a',{href:'#/brandvoice'},'✍️ How it writes posts and emails: Your store\'s voice ›')));
  }

  A.storeWay = {get:way, set, answered, form, greet, moneyNote, DEFAULT};
  A.register({id:'storeway', name:'How your store talks', what:'How much joking, how to greet customers, and your money habit, set once for the store.', tiers:['owner','manager'],
    views:{storeway:{t:'How your store talks', ic:'🗣️', render:view, area:'settings', group:'This store', min:'manager'}}});
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('storeway')) t.modules.push('storeway'); });
})();
