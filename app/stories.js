// "Owners who lived it": real small-business stories next to the textbook view and the evidence (data: stories-data.js).
//   #/stories        all of them, filter by Clash / Agree / Depends
//   #/story/<id>     one: Veronica (textbook) and Augustus (owners) side by side, the evidence, the real story, what it means here
//   A.storyCard({course|lesson}, compact)  a small "Owners who lived this" card for a training course or a lesson
// Nothing here is invented: every story links to where it was published, and each entry says what we couldn't confirm.
(function(){
  const A = window.SSApp, D = window.SSStories; if (!A || !D) return;
  const {h, head} = A;
  // Jan 1 2027 (k04): a story about bookstores is a bookstore's; one about how many people to hire is the boss's, not a new
  // hire's first course. The data says only:/not: (A.suits) and boss:true; a bookstore's list stays as it was.
  const suits = s => A.suits(s) && !(s.boss && !A.words().isBook && !['manager','owner'].includes(A.state().tier));
  // "Fig Rewards" is one store's rewards program: its name shows only there, everyone else reads "your rewards program"
  const own = t => { const r = String((A.site() || {}).name || ''); t = /\bFig\b/i.test(r) ? t : t.replace(/\bFig Rewards\b/g, 'Your rewards program'); return A.plainLine ? A.plainLine(t) : t; };
  const ST = D.stories, MENT = () => (window.SSBasicsData && SSBasicsData.mentors) || {};
  const ext = (label, url) => h('a',{href:url, target:'_blank', rel:'noopener'}, label);
  const fmtDay = d => { try { return new Date(d+'T12:00:00').toLocaleDateString(undefined,{month:'short', day:'numeric', year:'numeric'}); } catch(e){ return d; } };
  function face(id){ const m = MENT()[id]; const badge = h('span',{class:'bas-face','aria-hidden':'true'}, m ? m.ic : '•');
    if (m && m.art){ const [fx, fy] = m.face || [360, 120], Z = 4.8, u = fx/720, v = fy/480, img = new Image();
      img.onload = () => { badge.textContent = ''; badge.style.cssText = 'background-image:url("'+m.art+'");background-size:'+(Z*100)+'% auto;background-position:'
        +Math.max(0, Math.min(100, (Z*u - .5)/(Z - 1)*100)).toFixed(1)+'% '+Math.max(0, Math.min(100, (Z*2/3*v - .5)/(Z*2/3 - 1)*100)).toFixed(1)+'%'; };
      img.src = m.art; }
    return badge; }
  const said = (id, label, t) => { const m = MENT()[id]; return h('div',{class:'bas-say'}, face(id), h('div',null, h('b',{class:'small'}, (m ? m.name.split(' ')[0]+' · ' : '')+label), h('p',null, t))); };
  const chip = s => { const [t, c] = D.verdict[s.verdict] || ['','grey']; return h('span',{class:'chip '+c}, t); };

  function listView(v){
    v.append(head('Grow', 'Owners who lived it', 'Real small-business stories next to the textbook advice and the research, and where they disagree.'));
    const f = listView.f || 'all', all = Object.values(ST).filter(suits), n = k => all.filter(s => s.verdict === k).length;
    v.append(h('div',{class:'chips',role:'group','aria-label':'Show'}, [['all','All '+all.length], ['conflict','Clash '+n('conflict')], ['agree','Agree '+n('agree')], ['depends','Depends '+n('depends')]]
      .map(([k, t]) => h('button',{class:'chip'+(f === k ? ' calm' : ' grey'), type:'button', 'aria-pressed':String(f === k), onclick:()=>{ listView.f = k; A.route(); }}, t))));
    v.append(h('div',{class:'list'}, all.filter(s => f === 'all' || s.verdict === f).map(s =>
      h('a',{class:'item', href:'#/story/'+s.id, style:'display:block;text-decoration:none;color:inherit;padding:.9rem'},
        h('b',{style:'font-size:1.05rem'}, s.ic+' '+s.t), h('div',{class:'row',style:'margin-top:.35rem'}, chip(s), s.story ? h('span',{class:'small muted'},'📖 '+s.story.who) : null)))));
    v.append(h('p',{class:'small muted'},'Every story links to where it was published. We never make up owners or quotes. Sample set: more on the way.'));
  }

  function storyView(v){
    const s = ST[A.param()];
    v.append(h('a',{class:'small', href:'#/stories'},'← Owners who lived it'));
    if (!s){ v.append(h('div',{class:'card'},'That story was not found.')); return; }
    v.append(head('Owners who lived it', s.ic+' '+s.t, ''), h('div',{class:'row'}, chip(s), h('span',{class:'chip grey'}, D.strength[s.strength] || '')));
    v.append(h('div',{class:'bas-mentors stvs'}, said('margot','The textbook says', s.mba), said('augustus','What owners found', s.owner)));
    const still = A.sitcomAt && A.sitcomAt('story:'+A.param(),'now'); if (still) v.append(still);
    v.append(h('div',{class:'card'}, h('h2',null,'🔬 What the research shows'), h('p',{class:'small'}, s.evidence),
      h('p',{class:'small muted'}, 'Source: ', ...s.evSrc.map(([t, u], i) => [i ? ' · ' : '', ext(t, u)]).flat())));
    if (s.story) v.append(h('div',{class:'card ststory'}, h('h2',null,'📖 '+s.story.who), h('p',{class:'small muted'}, s.story.where), h('p',{class:'small'}, s.story.what),
      h('p',{class:'small muted'}, 'Source: ', ...s.story.src.map(([t, u], i) => [i ? ' · ' : '', ext(t, u)]).flat())));
    v.append(h('div',{class:'gpart'}, h('div',null, h('b',null,'What it means for your store'), h('p',{class:'small'}, own(s.forYou)))));
    const L = (window.SSBasicsData && SSBasicsData.lessons) || {}, links = [
      ...s.lessons.filter(id => L[id] && A.VIEWS.lesson && !(A.lessonFits && !A.lessonFits(id))).map(id => [L[id].ic+' '+L[id].t, '#/lesson/'+id]),
      ...s.courses.map(id => A.trainingCourse && A.trainingCourse(id)).filter(Boolean).map(c => [(c.ic || '🎓')+' Training: '+c.t, '#/course/'+c.id])];
    if (links.length) v.append(h('div',{class:'row bas-links'}, links.map(([t, href]) => h('a',{class:'chip', href}, t))));
    if (s.unsure && s.unsure.length) v.append(h('div',{class:'gunsure small'}, h('b',null,'What we couldn\'t confirm: '), h('ul',null, s.unsure.map(x => h('li',null,own(x))))));
    v.append(h('p',{class:'small muted'},'Checked '+fmtDay(s.checked)+'.'));
  }

  // A small card for a course or lesson page. compact: one line per story.
  A.storyCard = (where, compact) => {
    const hits = Object.values(ST).filter(suits).filter(s => (where.course && s.courses.includes(where.course)) || (where.lesson && s.lessons.includes(where.lesson)));
    if (!hits.length || !A.VIEWS.story) return null;
    return h('div',{class:'card ststrip'}, h('h2',null, compact ? 'The research behind it' : 'Owners who lived this'),
      h('div',{class:'list'}, hits.map(s => h('a',{class:'item', href:'#/story/'+s.id, style:'display:block;text-decoration:none;color:inherit'},
        h('b',null, s.ic+' '+s.t), ' ', chip(s), compact ? null : h('div',{class:'small muted'}, own(s.forYou))))));
  };
  A.stories = () => ST;

  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('stories')) t.modules.push('stories'); });
  A.register({id:'stories', name:'Owners who lived it', what:'Real small-business owner stories next to the textbook (MBA) advice and the research, marking where they agree and where they clash. Every story is cited.', tiers:['staff','lead','manager','owner'],
    views:{stories:{t:'Owners who lived it', ic:'📖', render:listView, area:'learn', group:'Lessons'},
           story:{t:'Story', ic:'📖', render:storyView, hidden:true, area:'learn'}}});
})();
