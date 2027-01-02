// "What the research says": the evidence behind every tutorial (Christian, Dec 5 2026: "We need to have this evidence
// to back up every tutorial", and each executive summary "should show the collective consensus or contradicting parts").
//   A.researchBox(key)   the box under each tutorial's executive summary: what most checked studies agree on, where
//                        studies or experts disagree (or a myth the lesson avoids), and how strong it all is.
//                        key = 'lesson:<id>' | 'course:<id>' | 'guide:<id>'. Status comes from SSEvidence.backing()
//                        (fixed records + the fixed LINKS table in evidence-data.js); nothing is written by AI.
//   A.researchLine(key)  one line with the strength chip, for the folded "Learn this" strips.
//   #/backing            owner and managers: every tutorial, its evidence strength, and the ones that need research.
(function(){
  const A = window.SSApp, E = window.SSEvidence; if (!A || !E) return;
  const {h, head} = A;
  const lessonOf = key => { const B = window.SSBasicsData; return key.indexOf('lesson:') === 0 && B ? B.lessons[key.slice(7)] : null; };
  // fixp5 (p11): Wisconsin's S-211 findings are not shown to a store in another state (its own form differs)
  const notWI = b => !(A.taxState && !A.taxState().wi && b.agree && b.agree.some(f => /S-211/.test(f.claim + f.src))) ? b
    : Object.assign({}, b, {agree:b.agree.filter(f => !/S-211/.test(f.claim + f.src))});
  const back = key => { const l = lessonOf(key); return notWI(E.backing(key, l ? {ev:l.ev, ch:l.ch} : {})); };
  const chip = b => h('span',{class:'chip '+b.cls}, b.label);
  const gradeChip = f => h('span',{class:'chip '+(f.grade === 'solid' || f.grade === 'some' ? 'calm' : 'grey')+' small'}, E.grade[f.grade] || f.grade);
  const plain = t => A.plainLine ? A.plainLine(t) : t; // the app's own notes in this kind's words; a study's finding stays as written
  const finding = f => h('li',null, f.claim, ' ', h('a',{href:f.url, target:'_blank', rel:'noopener'}, f.src), ' ', gradeChip(f),
    f.fit === 'weak' ? h('span',{class:'small muted'}, ' (different setting; use with care)') : null);

  A.researchBox = (key, open) => {
    const b = back(key);
    if (b.kind === 'howto' || b.kind === 'rule') return h('p',{class:'small muted lk-research-line'}, chip(b), ' ', b.says);
    const kids = [h('summary',null, h('b',null,'🔬 What the research says'), ' ', chip(b))];
    kids.push(h('p',{class:'small muted'}, b.says));
    if (b.agree.length) kids.push(h('div',{class:'lt-part'}, h('h3',null,'Most checked studies agree'), h('ul',{class:'small'}, b.agree.slice(0, 3).map(finding))));
    kids.push(h('div',{class:'lt-part'}, h('h3',null,'Where it is disputed'),
      b.vs.length || b.note ? h('ul',{class:'small'}, b.note ? h('li',null, plain(b.note)) : null, b.vs.map(finding)) : h('p',{class:'small muted'},'No checked study disagrees so far.')));
    if (b.unchecked.length) kids.push(h('p',{class:'small muted'}, b.unchecked.length+' source'+(b.unchecked.length > 1 ? 's' : '')+' in this lesson not graded yet.'));
    if (b.gap) kids.push(h('p',{class:'small muted'}, 'Still to research: '+E.topics[b.gap].t+'.'));
    if (A.VIEWS.backing && A.viewOn('backing')) kids.push(h('a',{class:'small', href:'#/backing'},'The evidence behind every tutorial'));
    return h('details',{class:'card lk-research', 'data-level':b.level, open:open ? '' : null}, ...kids);
  };
  A.researchLine = key => { const b = back(key), f = b.agree[0];
    return h('p',{class:'small muted lt-ev'}, chip(b), ' ', f ? [f.claim, ' ', h('a',{href:f.url, target:'_blank', rel:'noopener'}, f.src)] : b.says,
      b.vs.length || b.note ? h('span',null, ' · Disputed: ', b.note ? plain(b.note) : b.vs[0].claim) : null); };

  // Every tutorial in the app, for the coverage list and the test.
  A.allTutorials = () => {
    const out = [], B = window.SSBasicsData, G = window.SSGuideData;
    // only what suits this kind of business (A.suits), in its words
    const fits = l => !(A.lessonFits && !A.lessonFits(l.id)), say = A.plainLine || (t => t);
    if (B) Object.values(B.lessons).filter(fits).forEach(l => out.push({key:'lesson:'+l.id, t:say(l.t), ic:l.ic, href:'#/lesson/'+l.id, what:'Lesson'}));
    Object.keys(E.links).filter(k => k.indexOf('course:') === 0).forEach(k => { const c = A.trainingCourse && A.trainingCourse(k.slice(7)); if (!c && A.courseName && !A.courseName(k.slice(7)) && !A.words().isBook) return;
      out.push({key:k, t:c ? c.t : k.slice(7), ic:c ? c.ic : '🎓', href:'#/course/'+k.slice(7), what:'Course'}); });
    if (G) Object.entries(G.guides).filter(([id, g]) => !A.guideFits || A.guideFits(g)).forEach(([id, g]) => out.push({key:'guide:'+id, t:A.guideName ? A.guideName(g) : g.name, ic:g.ic, href:'#/guide/'+id, what:'How-to guide'}));
    return out;
  };

  const ORDER = ['none','weak','some','strong','official','fact','howto','rule'];
  // kinds: what is about books (or, with no shop floor, about shelves and the counter) is left out for the other kinds
  const fits = t => (!A.words || A.words().isBook || !/\b(books?|manga|S-211)\b|shelf on purpose/i.test(t)) && (!A.noCounter || !A.noCounter() || !/\b(shelf|shelves|counter|eye level|browse)\b/i.test(t));
  const own = t => (!A.words || A.words().isBook || typeof t !== 'string' ? t : A.ownWords(t.replace(/, not bookstores/g, '').replace(/\bfor a bookstore\b/g, 'for a small store').replace(/\ba bookstore's\b/g, "a small store's").replace(/\bbookstore special orders\b/g, 'special orders').replace(/\bbookstore/g, 'store').replace(/\bbook customers\b/g, 'store customers')));
  function view(v){
    v.append(head('Grow', 'The evidence behind every tutorial', 'Each lesson, course and guide, with how strong the research behind it is. The ones that need work are first.'));
    const rows = A.allTutorials().filter(t => fits(t.t)).map(t => Object.assign(t, {b:back(t.key)})).sort((a, b) => ORDER.indexOf(a.b.level) - ORDER.indexOf(b.b.level));
    const count = lv => rows.filter(r => r.b.level === lv).length;
    v.append(h('div',{class:'card'}, h('p',null, h('b',null, rows.length+' tutorials. '),
      count('strong')+' strong, '+count('some')+' some evidence, '+count('weak')+' weak, '+count('none')+' not backed yet. ',
      (count('fact') + count('official'))+' rest on law, tax or vendor rules checked on official pages, and '+(count('howto') + count('rule'))+' are how-to steps or store rules.'),
      h('p',{class:'small muted'}, Object.keys(E.findings).length+' studies and sources read and graded, each on its own page. Weak and unbacked ones are next in line for a research round. ', h('a',{href:'#/designwhy'},'Why the app is built this way'))));
    const group = (title, list) => list.length ? h('section',{class:'grid'}, h('h2',null, title), h('div',{class:'list'}, list.map(r =>
      h('a',{class:'item', href:r.href, 'data-key':r.key, style:'display:block;text-decoration:none;color:inherit'},
        h('div',{class:'row'}, h('b',null, r.ic+' '+r.t), chip(r.b)),
        h('p',{class:'small muted'}, r.what+(r.b.gap ? ' · still to research: '+E.topics[r.b.gap].t : '')+(r.b.note ? ' · '+own(r.b.note) : '')))))) : null;
    if (A.state().tier === 'owner' || A.state().tier === 'manager') v.append(worthCard());
    v.append(...[group('Needs research', rows.filter(r => E.needsWork.includes(r.b.level))),
      group('Backed by studies', rows.filter(r => r.b.level === 'strong' || r.b.level === 'some')),
      group('Rules, facts and how-to steps', rows.filter(r => ['official','fact','howto','rule'].includes(r.b.level)))].filter(Boolean)); // an empty group printed "null"
  }
  // What the strongest moves could be worth a year, on this store's own sales (How you compare: A.compare.gather).
  const usd = n => '$'+Math.round(n).toLocaleString('en-US');
  function worthCard(){
    const box = h('div',{class:'card ev-worth'}, h('h2',null,'💵 What it could be worth a year'), h('p',{class:'small muted'},'Working out your sales…'));
    const draw = (sales, gm, from) => {
      const rows = E.worth(sales).filter(r => fits(r.m.t)), count = rows.filter(r => r.m.sure === 'count'), gmf = gm ? gm / 100 : null;
      const sum = k => count.reduce((t, r) => t + r[k], 0);
      box.replaceChildren(h('h2',null,'💵 What it could be worth a year'),
        h('p',{class:'small'}, 'On '+usd(sales)+' of yearly sales ('+from+'). Extra sales = your sales × the share a move touches × the lift the studies found. Ranges run from cautious to what the studies saw.'),
        h('div',{class:'list'}, rows.map(r => h('div',{class:'item', 'data-move':r.m.id},
          h('div',{class:'row'}, h('b',null, own(r.m.t)), h('span',{class:'chip '+(r.m.sure === 'count' ? 'calm' : 'grey')}, r.m.sure === 'count' ? 'Backed by studies' : 'Our estimate')),
          h('p',null, usd(r.lo)+' to '+usd(r.hi)+' more sales'+(gmf ? ' · '+usd(r.lo * gmf)+' to '+usd(r.hi * gmf)+' more gross profit' : '')+(r.m.when ? ' · '+r.m.when : '')),
          h('p',{class:'small muted'}, own(r.m.why), ' ', ...r.m.ids.filter(id => E.findings[id]).map((id, i) => [i ? ', ' : 'Sources: ', h('a',{href:E.findings[id].url, target:'_blank', rel:'noopener'}, E.findings[id].src.split(',')[0])]).flat())))),
        h('p',null, h('b',null,'The study-backed moves together: '+usd(sum('lo'))+' to '+usd(sum('hi'))+' more sales a year'), gmf ? ' ('+usd(sum('lo') * gmf)+' to '+usd(sum('hi') * gmf)+' gross profit).' : '.'),
        h('p',{class:'small muted'},'Our estimates are not added in. Effects can overlap, so treat the total as a ceiling, not a promise. It grows with your sales: the same moves at five times the sales are worth five times as much.'));
    };
    if (A.compare && A.compare.gather) A.compare.gather(new Date().getFullYear()).then(o => {
      if (o && o.sales) draw(o.sales, o.gm, o.sample ? 'the sample store' : (o.so.sales && o.so.sales.from) || 'your books');
      else draw(100000, null, 'an example; connect Shopify or type sales on Tax year to use yours');
    }).catch(() => draw(100000, null, 'an example')); else draw(100000, null, 'an example');
    return box;
  }
  // Why the app is built this way: each design choice with its research box (SSEvidence.design + LINKS 'design:*').
  function designView(v){
    v.append(head('Grow', 'Why the app is built this way', 'The research behind how the app teaches and looks: what each choice is, what the studies found, and where they disagree.'));
    const n = Object.values(E.findings).filter(f => f.topic === 'design').length;
    v.append(h('div',{class:'card'}, h('p',{class:'small muted'}, n+' studies on learning, design and behavior, each read on its own page and graded. Most were done in schools, labs or other apps, so they show the direction, not the exact size for a store.')));
    v.append(h('div',{class:'list'}, E.design.map(d => h('div',{class:'item', 'data-design':d.id},
      h('b',null, d.ic+' '+d.t),
      h('p',{class:'small'}, d.app),
      A.researchBox('design:'+d.id)))));
  }
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('backing')) t.modules.push('backing'); });
  A.register({id:'backing', name:'The evidence behind every tutorial', what:'Every lesson, course and guide with how strong its research is, and which still need checking.', tiers:['manager','owner'],
    views:{backing:{t:'The evidence behind every tutorial', ic:'🔬', render:view, area:'learn', group:'Why it works'},
      designwhy:{t:'Why the app is built this way', ic:'🧪', render:designView, area:'learn', group:'Why it works'}}});
})();
