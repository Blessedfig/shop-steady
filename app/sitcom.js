// Sitcom stills: draws the scenes in sitcom-data.js between a lesson's sections.
//   A.sitcomAt(key, at)  -> a node with that spot's scene(s), or null.  key: 'lesson:insurance', at: 'now' | 'short' | 'steps' | 'end'
//   A.sitcomRoscoe(key)  -> Roscoe's "two shops" card for that topic, or null
//   A.sitcomTopics()     -> keys that have scenes (for tests and the scene list)
// Balloons stack in a band above the picture in speaking order, each leaning toward its speaker, so they never cover the art and
// stay readable on a phone. A scene with no picture yet shows
// as a script card. Anyone can hide the scenes ("Hide comic scenes", kept on this device) and bring them back.
(function(){
  const A = window.SSApp, D = window.SSSitcomData; if (!A || !D) return;
  const {h} = A;
  const S = () => A.state();
  // Hidden on this device, or the store chose no comics (How your store talks); "Show them" on a device wins.
  const way = () => (A.storeWay ? A.storeWay.get().joke : 'full');
  const off = () => S().sitcomOff === true || (S().sitcomOff !== false && way() === 'none');
  // 'A little': only the opening scene, the rest one tap away.
  const fewer = () => way() === 'some' && !S().sitcomAll;
  // fixp16 (p33 #7): a store with a real Sam on the team read the comic's new kid "Sam" as their Sam. A cast name that
  // matches someone on the team is swapped for a spare name, in the name tag and in the lines.
  const SPARE = ['Theo', 'Nell', 'Otis', 'Ruby', 'Milo', 'Ivy'];
  function swaps(){
    const s = S(), tm = (((s.shifts || {}).team || {})[s.site] || []).filter(p => !/\(sample\)/.test(p.n || '')).map(p => String(p.n || '').trim().split(/\s+/)[0].toLowerCase()).filter(Boolean);
    const cast = Object.values(D.WHO), used = new Set(tm.concat(cast.map(n => n.toLowerCase()))), out = {};
    cast.forEach(n => { if (!tm.includes(n.toLowerCase())) return; const sp = SPARE.find(x => !used.has(x.toLowerCase())); if (sp){ out[n] = sp; used.add(sp.toLowerCase()); } });
    return out; }
  const swapText = t => { const m = swaps(), ks = Object.keys(m); return ks.length && typeof t === 'string' ? t.replace(new RegExp('\\b(' + ks.join('|') + ')\\b', 'g'), k => m[k]) : t; };
  A.castName = swapText;
  const name = who => swapText(D.WHO[who] || who);

  function balloons(say, cap){
    const list = say || [];  // speaking order, top to bottom; each balloon leans toward its speaker's side of the picture
    return h('div',{class:'sc-band'}, cap ? h('div',{class:'sc-cap'}, cap) : null, h('div',{class:'sc-bals'}, list.map(([who, t, x, mood]) => h('div',{class:'sc-msg '+((x || 50) > 55 ? 'sc-r' : 'sc-l')},
      mood && A.emote ? Object.assign(A.emote(who, mood, 40), {className:'sc-face emote'}) : h('img',{class:'sc-face', src:'art/faces/'+who+'.webp', alt:'', width:'40', height:'40', loading:'lazy'}),
      h('div',{class:'sc-bal sc-'+who}, h('b',{class:'sc-who'}, name(who)), h('span',null, swapText(t)))))));
  }
  function still(sc, n){
    const src = D.art(sc.art);
    const alt = 'Comic still: ' + (sc.say || []).map(([who, t]) => name(who)+' says "'+swapText(t)+'"').join(' ');
    const pic = src ? h('div',{class:'sc-frame'}, h('img',{src, alt, loading:'lazy', onerror:e => e.target.closest('.sc-frame').classList.add('sc-noart')}))
      : h('div',{class:'sc-frame sc-noart'}, h('span',{class:'sc-soon'}, '🎬 Picture on the way. Here\'s the script.'));
    return h('figure',{class:'sc-still'},
      h('div',{class:'sc-slate'}, h('span',{class:'sc-ep'}, (n.ep ? '“'+n.ep+'” · ' : '') + 'Scene ' + n.i), h('b',null, swapText(sc.title)),
        n.trope && n.i === 1 ? h('span',{class:'sc-trope', title:'The classic sitcom setup this episode is built on'}, 'A classic: ' + n.trope) : null),
      balloons(sc.say, sc.cap), pic,
      sc.after && sc.after.length ? h('div',{class:'sc-after'}, sc.after.map(([who, t]) => h('p',null, h('b',{class:'sc-'+who}, name(who)+': '), swapText(t)))) : null,
      // w18 (a03): Wisconsin-only numbers ("wi": true) show only to a Wisconsin store
      sc.numbers && !(sc.numbers.wi && A.taxState && !A.taxState().wi) ? numbers(A.resaleLesson ? A.resaleLesson(sc.numbers) : sc.numbers) : null,
      sc.learn ? h('figcaption',{class:'sc-learn'}, h('span',{class:'sc-learn-ic','aria-hidden':'true'}, '💡'),
        h('div',null, h('b',null,'What this means for you'), h('p',null, swapText(sc.learn)), sc.step ? h('a',{class:'small', href:'#sc-step-'+sc.step, onclick:e => { e.preventDefault(); goStep(sc.step); }}, 'Go to step '+sc.step+' →') : null)) : null);
  }
  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  // The numbers next to the picture: one headline, then one bar per row, every bar labeled with its words and its value
  // (so the colors are never the only clue). 'good' = what doing it right costs or pays you, 'bad' = what skipping it costs.
  // Bars are true to scale: a percent fills out of 100, "out of 7" out of 7; other units compare the rows with each
  // other. One number alone is shown big with its words, never as a bar (Christian, Dec 9: a 9% bar drawn full read as 90%).
  const UNIT_WORD = {x:'×', times:' times'};
  function fmtFor(unit){
    if (unit === '%') return v => v + '%';
    if (!unit || unit === '$') return money;
    const w = UNIT_WORD[unit];
    return v => (+v).toLocaleString('en-US') + (w != null ? w : ' ' + unit);
  }
  function scaleMax(n){
    if (n.unit === '%') return 100;
    const of = /^out of (\d+(?:\.\d+)?)$/.exec(n.unit || ''); if (of) return +of[1];
    return Math.max(...n.rows.map(r => r[2])) || 1;
  }
  function numbers(n){
    const fmt = fmtFor(n.unit), max = scaleMax(n), one = n.rows.length === 1;
    const legend = one ? [] : [['good','Doing it right'], ['bad','Skipping it']].filter(([k]) => n.rows.some(r => r[0] === k));
    const tag = k => (k === 'good' ? 'Doing it right. ' : k === 'bad' ? 'Skipping it. ' : '');
    const body = one
      ? (([k, t, v]) => h('div',{class:'sc-big sc-'+k, tabindex:'0', 'aria-label':tag(k)+(n.big || fmt(v))+' '+t},
          h('b',{class:'sc-big-n'}, n.big || fmt(v)), h('span',{class:'sc-big-t'}, t)))(n.rows[0])
      : h('ul',{class:'sc-bars'}, n.rows.map(([k, t, v]) => h('li',{class:'sc-row sc-'+k, tabindex:'0', title:t+': '+fmt(v), 'aria-label':tag(k)+t+': '+fmt(v)},
          h('span',{class:'sc-row-t'}, t),
          h('span',{class:'sc-track'}, h('span',{class:'sc-lane'}, h('span',{class:'sc-fill', style:'width:'+Math.min(100, Math.max(2, v / max * 100)).toFixed(1)+'%'})), h('b',{class:'sc-val'}, fmt(v))))));
    return h('div',{class:'sc-nums'},
      h('p',{class:'sc-nums-head'}, n.head),
      legend.length ? h('div',{class:'sc-nums-key small', 'aria-hidden':'true'}, legend.map(([k, t]) => h('span',null, h('i',{class:'sc-sw sc-'+k}), t))) : null,
      body,
      n.note ? h('p',{class:'small muted sc-nums-note'}, n.note) : null,
      n.src && n.src.length ? h('p',{class:'small muted sc-nums-src'}, 'Sources: ', n.src.map(([t, u]) => h('a',{href:u, target:'_blank', rel:'noopener'}, t))) : null);
  }
  A.sitcomNumbers = numbers; // for tests
  function goStep(i){ const el = document.querySelectorAll('.bas-lesson .gsteps li, .bas-lesson ol li, .bas-lesson .gstep')[i-1]; if (el){ el.scrollIntoView({behavior:'smooth', block:'center'}); el.classList.add('sc-flash'); setTimeout(() => el.classList.remove('sc-flash'), 1600); } }

  A.sitcomAt = (key, at) => {
    const ep = D.SCENES[key]; if (!ep) return null;
    if (off()) return at === 'now' ? h('p',{class:'small muted sc-toggle'}, '🎬 Comic scenes are hidden. ', h('button',{class:'linkbtn small',type:'button',onclick:() => { S().sitcomOff = false; A.save(true); A.route(); }}, 'Show them')) : null;
    const list = ep.scenes.map((sc, i) => [sc, i+1]).filter(([sc]) => sc.at === at); if (!list.length) return null;
    if (fewer() && at !== 'now') return at === 'steps' ? h('p',{class:'small muted sc-toggle'}, h('button',{class:'linkbtn small',type:'button',onclick:() => { S().sitcomAll = true; A.save(true); A.route(); }}, '🎬 Show the rest of the comic scenes')) : null;
    const box = h('div',{class:'sc-wrap'}, list.map(([sc, i]) => still(sc, {ep:ep.ep, trope:ep.trope, i})));
    if (at === 'now') box.append(h('p',{class:'small muted sc-toggle'}, h('button',{class:'linkbtn small',type:'button',onclick:() => { S().sitcomOff = true; A.save(true); A.route(); }}, 'Hide comic scenes')));
    return box;
  };
  A.sitcomRoscoe = key => {
    const ep = D.SCENES[key], r = ep && ep.roscoe; if (!r || off()) return null;
    const side = (cls, x) => h('div',{class:'sc-shop '+cls}, h('b',null, x.t), h('p',{class:'small'}, h('span',{class:'sc-k'},'Gains: '), x.gain), h('p',{class:'small'}, h('span',{class:'sc-k'},'Costs: '), x.cost));
    return h('div',{class:'card sc-twoshops'},
      h('div',{class:'sc-twoshops-h'}, h('span',{class:'bas-face bas-face-roscoe','aria-hidden':'true'}, '⚖️'), h('div',null, h('span',{class:'small muted'},'Roscoe\'s two shops'), h('h2',null, r.q))),
      h('div',{class:'sc-shops'}, side('cut', r.cut), side('keep', r.keep)),
      r.speech ? h('blockquote',{class:'sc-speech'}, h('p',null, '“'+r.speech+'”'), h('cite',{class:'small'}, '— Roscoe Pell, attorney at law')) : null);
  };
  A.sitcomTopics = () => Object.keys(D.SCENES);
})();
