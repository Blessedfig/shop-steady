// Cleaning and upkeep (#/upkeep): what's due, how to clean each thing, and the building's schedule.
// Christian, Dec 6 2026: cleaning and maintenance know-how that doubles as the cleaning guide for the services app.
// Content: upkeep-data.js (shared, no store in it). This file is the store-side screen:
//   1. Due now: recurring upkeep that's due or late, one tap "Done" (who and when are logged), and its how-to.
//   2. How to clean it: every technique guide, opening as a lesson (#/lesson/<id>), with "Add to the checklist" for
//      managers on the daily ones.
//   3. The schedule: every task with how often, last done and next; managers change how often or say "We don't have
//      this" (gutters, gas...). Changes are this store's, kept in the shared doc 'upkeep':
//      upkeep[site] = {done:{taskId:{d, by}}, hist:{taskId:[{d, by}]}, every:{taskId:days}, off:{taskId:true}}.
// Also: "how?" next to a checklist step that matches a guide, a line on Today's checklist when upkeep is due, Things
// that need you for managers, and the two technique diagrams (sweep path, mop path) drawn in SVG inside lessons.
(function(){
  const A = window.SSApp, U = window.SSUpkeepData; if (!A || !U) return;
  const {h, head, toast, isoDay} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const rank = () => Math.max(RANK[S().tier] || 1, A.inChargeMe && A.inChargeMe() ? RANK.lead : 1); // fixp13 (p29): named in charge today: the lead's jobs
  const isMgr = () => rank() >= 3;
  // the store tablet: the person tapped in on "Who's working?" decides, not the tablet's login (wave 6)
  const tabMgr = () => { if (!A.sharedTablet || !A.sharedTablet()) return isMgr(); const kw = A.whoNow && A.whoNow();
    return !!kw && (RANK[A.levelOf(kw)] || 1) >= 3; };
  const today = () => isoDay(new Date());
  const kind = () => (A.btype && A.btype().usesIsbn) ? 'books' : A.modOn && (A.modOn('units') || A.modOn('turnover')) ? 'rooms' : 'other';
  const X = () => { const s = S(); s.upkeep = s.upkeep || {}; const x = s.upkeep[s.site] = s.upkeep[s.site] || {};
    x.done = x.done || {}; x.hist = x.hist || {}; x.every = x.every || {}; x.off = x.off || {}; x.left = x.left || {}; return x; };
  const peek = () => ((S().upkeep || {})[S().site]) || {done:{}, hist:{}, every:{}, off:{}, left:{}};
  const WHO = {staff:'Anyone', lead:'Shift lead', manager:'Manager', owner:'Owner', pro:'Book a pro'};
  const suits = x => !A.suits || A.suits({only:Array.isArray(x.only) ? x.only : null, not:x.not});
  const tasks = () => U.TASKS.filter(t => U.fits(t, kind()) && suits(t));
  const guides = () => U.GUIDES.filter(g => U.fits(g, kind()) && suits(g));
  const fmt = d => { try { return new Date(d + 'T12:00:00').toLocaleDateString(undefined, {month:'short', day:'numeric'}); } catch(e){ return d; } };
  const stat = (t, x) => U.status(t, ((x.done || {})[t.id] || {}).d || null, today(), (x.every || {})[t.id]);
  // due or late tasks this person can see, most late first
  function dueList(x){ x = x || peek();
    return tasks().filter(t => !(x.off || {})[t.id]).map(t => ({t, s:stat(t, x)})).filter(o => o.s.state === 'due').sort((a, b) => b.s.late - a.s.late); }

  function markDone(t){ const x = X(), e = {d:today(), by:A.me(), at:new Date().toISOString()};
    x.done[t.id] = e; delete x.left[t.id]; (x.hist[t.id] = x.hist[t.id] || []).unshift(e); if (x.hist[t.id].length > 6) x.hist[t.id].length = 6;
    A.save(true); toast('✓ ' + t.t); }

  // ---------- diagrams: the path, nothing decorative (PURPOSE RULE) ----------
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
  function diagram(id){
    const svg = sv('svg', {viewBox:'0 0 320 200', class:'up-pic', role:'img'});
    const room = sv('rect', {x:10, y:10, width:300, height:170, rx:6, fill:'#f7f1e3', stroke:'#2f4f3a', 'stroke-width':3});
    const door = sv('rect', {x:130, y:176, width:60, height:8, fill:'#c9832e'});
    const label = (x, y, t, a) => { const e = sv('text', Object.assign({x, y, 'font-size':12, fill:'#2f4f3a', 'font-family':'system-ui, sans-serif'}, a || {})); e.textContent = t; return e; };
    const defs = sv('defs', {}), mk = sv('marker', {id:'up-arr-' + id, viewBox:'0 0 10 10', refX:8, refY:5, markerWidth:6, markerHeight:6, orient:'auto'});
    mk.append(sv('path', {d:'M0,0 L10,5 L0,10 z', fill:'#b5512a'})); defs.append(mk);
    svg.append(defs, room, door, label(138, 196, 'door'));
    const line = (d, extra) => sv('path', Object.assign({d, fill:'none', stroke:'#b5512a', 'stroke-width':3, 'stroke-linecap':'round', 'marker-end':'url(#up-arr-' + id + ')'}, extra || {}));
    if (id === 'sweep'){
      svg.setAttribute('aria-label', 'Sweeping path: start in the far corner, sweep along the walls, then sweep lanes across the room, each one moving toward a pile by the door.');
      svg.append(label(16, 28, '1 start'));
      svg.append(line('M20,40 L20,160'), line('M300,40 L300,160'));             // along the walls first
      [40, 80, 120].forEach((y, i) => svg.append(line(i % 2 ? 'M290,' + y + ' L40,' + y : 'M40,' + y + ' L290,' + y, {'stroke-dasharray':'6 5'})));
      svg.append(line('M60,150 L145,165'), line('M260,150 L175,165'));          // everything to one pile
      svg.append(sv('circle', {cx:160, cy:165, r:8, fill:'#6b4f2a'}), label(176, 150, 'pile', {'font-weight':'bold'}));
    } else if (id === 'mop'){
      svg.setAttribute('aria-label', 'Mopping path: edge along the walls first, then figure-eight strokes in squares, starting in the far corner and backing toward the door.');
      svg.append(sv('rect', {x:16, y:16, width:288, height:158, rx:4, fill:'none', stroke:'#7aa38a', 'stroke-width':4, 'stroke-dasharray':'2 6'}), label(22, 32, '1 edges'));
      // a sideways 8 (two loops crossing in the middle), numbered in the order the squares are done
      const eight = (cx, cy, n) => { svg.append(sv('path', {d:'M' + cx + ',' + cy + ' C' + (cx + 14) + ',' + (cy - 22) + ' ' + (cx + 38) + ',' + (cy - 22) + ' ' + (cx + 38) + ',' + cy +
        ' C' + (cx + 38) + ',' + (cy + 22) + ' ' + (cx + 14) + ',' + (cy + 22) + ' ' + cx + ',' + cy + ' C' + (cx - 14) + ',' + (cy - 22) + ' ' + (cx - 38) + ',' + (cy - 22) + ' ' + (cx - 38) + ',' + cy +
        ' C' + (cx - 38) + ',' + (cy + 22) + ' ' + (cx - 14) + ',' + (cy + 22) + ' ' + cx + ',' + cy, fill:'none', stroke:'#b5512a', 'stroke-width':2.5}),
        label(cx - 46, cy - 14, String(n), {'font-weight':'bold', 'font-size':13})); };
      eight(78, 72, 2); eight(166, 72, 3); eight(254, 72, 4); eight(254, 130, 5); eight(78, 130, 6);
      svg.append(line('M112,150 L148,170'), label(196, 168, 'back out the door'));
    } else return null;
    return h('figure', {class:'up-fig'}, svg, h('figcaption', {class:'small muted'}, id === 'sweep' ? 'One pass, one pile: walls first, then lanes, all moving toward the door.' : 'Edges first, then figure 8s square by square, backing out the door.'));
  }
  A.upkeepDiagram = diagram;

  // Wave 2 (zv267, council r120 B14): a closer with nobody above them on the clock marks a lead or owner job "left for
  // the owner"; the job stays due, and its row says who left it and when.
  const who = n => String(n || '').replace(/ \(sample\)$/, '');
  const leftText = (x, t) => { const l = ((x || {}).left || {})[t.id];
    return l && l.d === today() ? 'left for the owner by ' + who(l.by) + ' at ' + A.fmtTime(l.at) : ''; };
  function markLeft(t){ X().left[t.id] = {d:today(), by:A.me(), at:new Date().toISOString()}; A.save(true); toast('↷ Left for the owner: ' + t.t); } // anchor 10 (a12): the same kind of word as Done's ✓

  // ---------- the screen ----------
  function taskRow(t, x, redraw, pre){
    const s = stat(t, x), last = (x.done || {})[t.id], own = (x.every || {})[t.id];
    const n = U.everyOf(t, today(), own);
    const sub = [U.everyLabel(n) + (t.season ? ' (' + U.seasonLabel(t.season) + ')' : ''), WHO[t.who] || '',
      last ? 'last ' + fmt(last.d) + ' by ' + String(last.by || '').replace(/ \(sample\)$/, '') : 'not logged yet',
      s.state === 'due' && s.late > 0 ? s.late + ' days late' : s.next && s.state !== 'due' ? 'next ' + fmt(s.next) : '', leftText(x, t)].filter(Boolean).join(' · ');
    const chip = s.state === 'due' ? h('span', {class:'chip amber'}, 'Due') : s.state === 'new' ? h('span', {class:'chip grey'}, 'Not started') : s.state === 'soon' ? h('span', {class:'chip grey'}, 'Soon') : s.state === 'off' ? h('span', {class:'chip grey'}, 'Not in season') : h('span', {class:'chip calm'}, '✓');
    const d = h('details', {class:'card up-task', id:(pre || 'up-') + t.id, 'data-task':t.id},
      h('summary', null, h('b', null, t.t), ' ', chip, h('div', {class:'small muted'}, sub)));
    if (t.why) d.append(h('p', {class:'small'}, t.why));
    if (t.how) d.append(h('ol', {class:'small'}, t.how.map(x => h('li', null, x))));
    const g = t.guide && window.SSBasicsData && SSBasicsData.lessons[t.guide];
    const row = h('div', {class:'row'});
    if (t.who !== 'pro' || isMgr()) row.append(h('button', {type:'button', class:'btn sm', onclick:() => { markDone(t); redraw(t.id); }}, t.who === 'pro' ? 'Done (booked and finished)' : 'Done'));
    if (g) row.append(h('a', {class:'btn quiet sm', href:'#/lesson/' + g.id}, 'How to do it'));
    d.append(row);
    const src = (t.src || []).map(k => U.SRC[k]).filter(Boolean)[0];
    if (src) d.append(h('p', {class:'small muted'}, 'Why this often: ' + src[0] + ' ', h('a', {href:src[2], target:'_blank', rel:'noopener'}, src[1])));
    const hist = (x.hist || {})[t.id] || [];
    if (hist.length > 1) d.append(h('p', {class:'small muted'}, 'Before: ' + hist.slice(1).map(e => fmt(e.d)).join(', ')));
    // Wave 6 (zv304, council B14): on the store tablet a Front desk tap-in can't change or drop a safety check
    // a tap-in lowers S.tier to that person's level (shell.js tapSync); the tablet's own level is kept in S.ownTier
    if ((isMgr() || (RANK[S().ownTier] || 1) >= 3) && t.area === 'safety' && !tabMgr()) d.append(h('p', {class:'small muted up-locked'}, '🔒 How often and "We don\'t have this" on a safety check need a manager. ', h('a', {href:'#/kiosk'}, 'Tap in with a PIN')));
    else if (isMgr()){
      const opts = [1, 3, 7, 14, 30, 90, 182, 365];
      const sel = h('select', {'aria-label':'How often: ' + t.t}, h('option', {value:''}, 'Suggested: ' + U.everyLabel(t.every)),
        ...opts.map(o => h('option', {value:o, selected:own === o ? '' : null}, U.everyLabel(o))));
      sel.addEventListener('change', () => { const x2 = X(); if (sel.value) x2.every[t.id] = Number(sel.value); else delete x2.every[t.id]; A.save(true); redraw(t.id); });
      d.append(h('div', {class:'row up-mgr'}, h('label', {class:'small'}, 'How often here ', sel),
        h('button', {type:'button', class:'btn quiet sm', onclick:() => { X().off[t.id] = true; A.save(true); toast('Taken off this store\'s list'); redraw(); }}, 'We don\'t have this')));
    }
    return d;
  }

  function guideCard(g){
    const daily = g.part && isMgr() && A.checklistAdd;
    const label = g.check || g.t;
    const has = daily && A.checklistHas && A.checklistHas(g.part, label);
    return h('div', {class:'card up-guide'},
      h('a', {class:'up-guide-a', href:'#/lesson/' + g.id}, h('span', {class:'bas-ic', 'aria-hidden':'true'}, g.ic), h('div', null, h('b', null, g.t), h('div', {class:'small muted'}, g.gem))),
      daily ? h('div', {class:'row'}, has ? h('span', {class:'chip calm'}, '✓ On the ' + (g.part === 'open' ? 'opening' : 'closing') + ' checklist')
        : h('button', {type:'button', class:'btn quiet sm', onclick:() => { A.checklistAdd(g.part, label); toast('Added to the ' + (g.part === 'open' ? 'opening' : 'closing') + ' checklist'); A.route(); }},
          '+ Add "' + label + '" to the ' + (g.part === 'open' ? 'opening' : 'closing') + ' checklist')) : null);
  }

  function view(v){
    v.append(head('Today · everyone', 'Cleaning and upkeep', 'How to clean each thing properly, and what the building needs and when.'));
    const body = h('div', {class:'grid'}); v.append(body);
    const redraw = id => { body.replaceChildren(...draw());
      const el = id && (document.getElementById('upy-' + id) || document.getElementById('up-' + id) || document.getElementById('upn-' + id) || document.getElementById('ups-' + id));
      if (el){ for (let a = el; a; a = a.parentElement) if (a.tagName === 'DETAILS') a.open = true; el.scrollIntoView({block:'nearest'}); } };
    // Wave 2 (zv266, zv267): "1 thing due for you" on the checklist opens #/upkeep/mine: that job first, the rest folded.
    const mineMode = (A.param ? A.param() : '') === 'mine' && !isMgr();
    const draw = () => {
      const x = peek(), out = [], MAX = 5, yours = mineMode ? dueList(x).filter(o => mineTo(o.t)) : [];
      const due = dueList(x).filter(o => !yours.includes(o));
      if (A.noCounter && A.noCounter()) out.push(h('p', {class:'small muted'}, 'The building jobs are for your own office or supply room. No building? Take them off below, or skip them: they are never on the crew\'s checklist.'));
      const how = () => out.push(h('h2', null, 'How to clean it'), h('p', {class:'small muted'}, 'The methods professional custodians use, a couple of minutes each. Tap one for the steps.'), h('div', {class:'grid g2 up-guides'}, guides().map(guideCard)));
      const crew = !!(A.noCounter && A.noCounter()); if (crew) how(); // round 3: the crew came for the guides, under a page of building jobs
      out.push(h('h2', null, 'Due now'));
      out.push(due.length ? h('div', {class:'grid'}, due.slice(0, MAX).map(o => taskRow(o.t, x, redraw)))
        : h('p', {class:'msg small'}, '✓ Nothing due. The building\'s in good shape.'));
      if (due.length > MAX) out.push(h('details', {class:'card'}, h('summary', null, h('span', {class:'small'}, due.length - MAX + ' more due')),
        h('div', {class:'grid'}, due.slice(MAX).map(o => taskRow(o.t, x, redraw)))));
      const fresh = tasks().filter(t => !(x.off || {})[t.id] && stat(t, x).state === 'new');
      if (fresh.length) out.push(h('details', {class:'card up-new'}, h('summary', null, h('b', null, 'Not started yet'), h('span', {class:'small muted'}, ' · ' + fresh.length)),
        h('p', {class:'small'}, 'Tap Done the next time each one gets done. From then on the app keeps the dates and tells you when it\'s due again.'),
        h('div', {class:'grid'}, fresh.map(t => taskRow(t, x, redraw, 'upn-')))));
      if (!crew) how();
      out.push(h('h2', null, 'The schedule'));
      out.push(h('p', {class:'small muted'}, 'Everything the building needs and how often. Tap one to see how, log it, ' + (isMgr() ? 'or change how often it\'s done here.' : 'or find the steps.')));
      const all = tasks().filter(t => !(x.off || {})[t.id]);
      Object.entries(U.AREAS).forEach(([k, [ic, t]]) => { const list = all.filter(z => z.area === k); if (!list.length) return;
        out.push(h('details', {class:'card up-area'}, h('summary', null, h('b', null, ic + ' ' + t), h('span', {class:'small muted'}, ' · ' + list.length)),
          h('div', {class:'grid'}, list.map(z => taskRow(z, x, redraw, 'ups-'))))); });
      const off = tasks().filter(t => (x.off || {})[t.id]);
      if (off.length && isMgr()) out.push(h('details', {class:'card'}, h('summary', null, h('span', {class:'small'}, 'Taken off this store\'s list (' + off.length + ')')),
        ...off.map(t => h('div', {class:'row'}, h('span', {class:'small'}, t.t), h('button', {type:'button', class:'btn quiet sm', onclick:() => { delete X().off[t.id]; A.save(true); redraw(t.id); }}, 'Put it back')))));
      if (!mineMode) return out;
      const top = [h('h2', null, 'Yours today'), yours.length ? h('div', {class:'grid'}, yours.map(o => { const r = taskRow(o.t, x, redraw, 'upy-'); r.open = true; return r; }))
        : h('p', {class:'msg small'}, '✓ Nothing due for you. Thank you!')];
      return top.concat(h('details', {class:'card up-rest'}, h('summary', null, h('b', null, 'Everything else'), h('span', {class:'small muted'}, ' · other people\'s jobs, how to clean, the schedule')), ...out));
    };
    redraw(mineMode ? '' : A.param ? A.param() : '');
  }

  A.register({id:'upkeep', name:'Cleaning and upkeep', what:'How to clean each thing properly (sweep, mop, dust, glass, restroom, kids\' area, mats, winter salt, books), and the building\'s upkeep schedule: smoke alarms, extinguishers, filters, leaks, lights, gutters, with who did it last.', tiers:['staff','lead','manager','owner'],
    views:{upkeep:{t:'Cleaning and upkeep', ic:'🧹', render:view, area:'home', group:'Run the shift'}}});
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => { if (t.modules && !t.modules.includes('upkeep')) t.modules.push('upkeep'); });

  // "how?" next to a checklist step that matches a cleaning guide, when the store hasn't written its own how-to
  const MATCH = [[/\bsweep/i, 'sweep'], [/\bmop/i, 'mop'], [/\bdust/i, 'dust'], [/glass|window|front door/i, 'glass'], [/restroom|bathroom|toilet/i, 'restroom'],
    [/kids|play ?(forest|area)|toys/i, 'kidswipe'], [/vacuum/i, 'vacuum'], [/\bmats?\b/i, 'mats'], [/snow|salt|ice\b|shovel/i, 'winter']];
  // k08 (round 2): "Load the car: … mops" and "Wash the cloths and mop heads" opened the mopping lesson
  const NOTHOW = /^\s*(load|pack)\b|\b(wash|launder|dry)\b[^.;]*\b(cloths?|mop heads?|rags?)\b/i;
  A.upkeepFor = task => { if (NOTHOW.test(String(task || ''))) return null; const m = MATCH.find(([re]) => re.test(String(task || ''))); return m ? '#/lesson/' + m[1] : null; };
  const own = A.knowFor;
  A.knowFor = task => (own && own(task)) || A.upkeepFor(task);

  // k04 (round 2): "How" on the coffee steps a first-timer can't do (upkeep-data.js HOWS), folded under the step
  A.stepHow = task => { if (!suits({only:['cafe']}) || (own && own(task))) return null; const m = U.HOWS.find(x => x[0].test(String(task || ''))); if (!m) return null; const src = U.SRC[m[2]];
    return h('details', {class:'small cl-how'}, h('summary', {'aria-label':'How: ' + task}, 'How'), h('ol', null, m[1].map(x => h('li', null, x))),
      src ? h('p', {class:'muted'}, 'From: ', h('a', {href:src[2], target:'_blank', rel:'noopener'}, src[1])) : null); };

  // k02, k04 (round 2): "log the waste" had nowhere to log it. A small form under that step; managers and the owner see
  // the week's total on Checklists. upkeep[site].waste = [{id, d, at, by, item, n, why, cost}], the newest 400.
  // Security (Jan 1 2027): an entry is never deleted, only marked gone {by, at, back: how many went back on the stock list}.
  const WHY = ['Past its date', 'Too warm or left out', 'Dropped or spilled', 'Made wrong', 'Made too much', 'Something else'];
  const WASTE_STEP = /\blog\b[^.]*\bwaste\b|\bwaste (log|sheet)\b/i;
  const wasteOf = from => (peek().waste || []).filter(w => w && !w.gone && w.d >= from);
  const wasteGone = w => { const r = findW(w.id); if (!r || r.gone) return; const c = r.off && isMgr() && stockFor(r.item); if (c) c.have = (+c.have || 0) + r.off;
    r.gone = Object.assign({by:A.me(), at:new Date().toISOString()}, c ? {back:r.off} : {}); if (c) delete r.off; A.save(true); };
  // once it came off the stock list, only a manager or the owner takes it back
  const canDrop = w => isMgr() || (!w.off && A.samePerson && A.samePerson(w.by, A.me()));
  const wasteLine = w => w.item + (w.n ? ', ' + w.n : '') + ' · ' + w.why + (w.cost ? ' · about $' + w.cost.toFixed(2) : '');
  // Round 3: what was thrown out comes off the app's own stock list. Managers and the owner take it off (with Undo); what
  // staff log waits for them in the week's list, because staff don't change counts.
  const stockFor = t => { if (!(A.ownStock && A.ownStock())) return null; const k = String(t || '').trim().toLowerCase(), L = ((S().inv || {})[S().site] || []).filter(x => x && x.t && x.src !== 'consign'), nm = x => String(x.t).trim().toLowerCase(); if (k.length < 3) return null;
    const hit = L.filter(x => nm(x) === k); if (hit.length === 1) return hit[0]; const near = L.filter(x => nm(x).split(',')[0].trim() === k || nm(x).startsWith(k + ' ') || nm(x).startsWith(k + ',')); return near.length === 1 ? near[0] : null; };
  const wasteQty = n => { const m = /^\s*(\d+(?:\.\d+)?)/.exec(String(n || '')); return m && +m[1] >= 1 ? Math.floor(+m[1]) : 0; };
  const canTake = w => { if (!isMgr() || w.off) return null; const it = stockFor(w.item), q = wasteQty(w.n); return it && q && +it.have > 0 ? {it, q:Math.min(q, +it.have)} : null; };
  const findW = id => (X().waste || []).find(y => y.id === id);
  function takeOff(w, after){ const c = canTake(w); if (!c) return; const key = c.it.sku || c.it.t, cur = () => ((S().inv || {})[S().site] || []).find(x => (x.sku || x.t) === key); c.it.have = +c.it.have - c.q; const r = findW(w.id); if (r) r.off = c.q; A.save(); after();
    A.undoToast(c.q + ' ' + c.it.t + ' taken off. ' + c.it.have + ' left.', () => { const i = cur(), y = findW(w.id); if (i) i.have = (+i.have || 0) + c.q; if (y) delete y.off; A.save(); after(); }, 12000); }
  const offBtn = (w, after) => { const c = canTake(w); return c ? h('button', {type:'button', class:'linkbtn small', 'aria-label':'Take ' + c.q + ' ' + c.it.t + ' off Inventory', onclick:() => takeOff(w, after)}, 'Take ' + c.q + ' off Inventory (' + c.it.have + ' there)') : w.off ? h('span', {class:'small muted'}, w.off + ' off Inventory') : null; };
  const wasteKind = () => suits({only:['cafe']});
  A.wasteStock = () => { if (!wasteKind()) return null; return [h('div', {class:'card up-wastelog'}, A.wasteBox('log waste', {stock:true})), A.wasteCard()].filter(Boolean); };
  A.wasteBox = (task, o) => { if (!WASTE_STEP.test(String(task || ''))) return null;
    const item = h('input', {type:'text', maxlength:'80', placeholder:'e.g. whole milk'}), n = h('input', {type:'text', maxlength:'30', placeholder:'e.g. 2 gallons'}), why = h('select', null, WHY.map(x => h('option', {value:x}, x))),
      cost = h('input', {type:'number', min:'0', max:'9999', step:'0.01', inputmode:'decimal'}), list = h('ul'), sum = h('summary', null, '');
    const draw = () => { const L = wasteOf(today()); sum.textContent = 'Log waste' + (L.length ? ' · ' + L.length + ' today' : '');
      list.replaceChildren(...L.map(w => h('li', null, wasteLine(w) + ' ', canDrop(w) ? h('button', {type:'button', class:'linkbtn small', 'aria-label':'Remove from the list: ' + w.item, onclick:() => { if (!canDrop(findW(w.id) || w)) toast('It is already off the stock list. Ask a manager.'); else wasteGone(w); draw(); }}, 'Remove') : null, ' ', offBtn(w, draw)))); };
    const save = () => { const t = item.value.trim(), c = cost.value.trim() === '' ? null : +cost.value; if (!t){ item.focus(); return toast('Type what you threw out.'); }
      if (c != null && !(c >= 0 && c < 10000)){ cost.focus(); return toast('Check the cost.'); }
      const x = X(), L = x.waste = x.waste || []; L.push({id:A.uid(), d:today(), at:new Date().toISOString(), by:A.me(), item:t, n:n.value.trim(), why:why.value, cost:c});
      if (L.length > 400) L.splice(0, L.length - 400); A.save(true); item.value = n.value = cost.value = ''; draw(); toast(o && o.stock ? 'Logged.' : 'Logged. Tick the step when you are done.'); item.focus(); };
    draw(); return h('details', {class:'cl-waste'}, sum, h('label', {class:'f small'}, 'What', item), h('label', {class:'f small'}, 'How many or how much', n), h('label', {class:'f small'}, 'Why', why),
      h('label', {class:'f small'}, 'What it cost, in $ (leave it empty if you don\'t know)', cost), h('button', {type:'button', class:'btn sm', onclick:save}, 'Save'), list); };
  A.wasteCard = () => { if (!isMgr()) return null; const d = new Date(today() + 'T12:00:00'); d.setDate(d.getDate() - 6);
    const L = wasteOf(isoDay(d)).slice().reverse(), out = (peek().waste || []).filter(w => w && w.gone && w.d >= isoDay(d)).reverse(); if (!L.length && !out.length) return null; const c = L.filter(w => w.cost), by = {};
    L.forEach(w => { const k = w.item.toLowerCase(), b = by[k] = by[k] || {t:w.item, n:0, c:0}; b.n++; b.c += w.cost || 0; });
    return h('details', {class:'card up-waste'}, h('summary', null, h('b', null, '🗑️ Thrown out, last 7 days'), h('span', {class:'small muted'}, ' · ' + L.length + (L.length > 1 ? ' entries' : ' entry') + (c.length ? ' · about $' + c.reduce((a, w) => a + w.cost, 0).toFixed(2) : ''))),
      c.length < L.length ? h('p', {class:'small muted'}, (L.length - c.length) + ' of ' + L.length + ' had no cost typed, so the real number is higher.') : null,
      !L.length ? null : h('p', {class:'small'}, h('b', null, 'Most often: '), Object.values(by).sort((a, b) => b.c - a.c || b.n - a.n).slice(0, 3).map(b => b.t + ' (' + b.n + (b.n > 1 ? ' times' : ' time') + ')').join(', ')),
      h('ul', {class:'small'}, L.slice(0, 40).map(w => h('li', null, fmt(w.d) + ' · ' + wasteLine(w) + ' · ' + who(w.by) + ' ', offBtn(w, () => A.route())))),
      out.length ? h('details', {class:'small up-wastegone'}, h('summary', null, 'Removed from the list: ' + out.length), h('ul', null, out.slice(0, 40).map(w => h('li', null, fmt(w.d) + ' · ' + wasteLine(w) + ' · ' + who(w.by) + (w.gone.by ? ' · removed by ' + who(w.gone.by) + (w.gone.back ? ', ' + w.gone.back + ' put back in stock' : '') : ''))))) : null); };

  // Today's checklist: one line when upkeep is due (shifts.js shows it under the steps)
  // Round 56 (zv261, council r119 #13): a first-week closer read smoke alarms and extinguishers (shift lead and owner
  // jobs) as theirs to do before going home. The checklist line counts only the jobs this person's level does, and says
  // plainly that the rest are not theirs.
  const mineTo = t => t.who !== 'pro' && (RANK[t.who] || 1) <= rank();
  // Wave 2 (zv267, council r120 B14): the "more for the shift lead or owner" part opens to list those jobs. Closing with
  // nobody of a higher level on the clock, the closer marks each "Done" or "Left for the owner" (name and time kept).
  let othersOpen = false; // the list stays open while the closer works down it (this device only)
  // w31 (a08): a manager whose start time went to the owner (clock-in refused) is working too (SSShifts.workingNow)
  const higherOn = () => { try { const SH = window.SSShifts; return (SH && SH.workingNow ? SH.workingNow() : SH && SH.onClock ? SH.onClock() : []).some(p => (RANK[p.tier] || 1) > rank()); } catch(e){ return false; } };
  // Anchor 6 (a10): once this person has clocked out for the day, "Nobody above you is on the clock" is not for them
  // w28 (a10): "Nobody above you" next to "Still on the clock: Sam" read as wrong. It names who is meant.
  const noneOn = () => rank() >= RANK.lead ? 'No manager or owner' : 'No shift lead, manager or owner';
  const leftToday = () => { try { return !!(window.SSShifts && SSShifts.outToday && SSShifts.outToday(SSShifts.meName())); } catch(e){ return false; } };
  // Wave 3 (zv277): each button names its job, a marked row folds to one line, a job marked Done tonight stays on the
  // list (so the count holds), and the end reads "All N marked ✓". Done redraws the list in place (no page redraw).
  const doneText = (x, t) => { const d = ((x || {}).done || {})[t.id];
    return d && d.d === today() ? 'done by ' + who(d.by) + (d.at ? ' at ' + A.fmtTime(d.at) : '') : ''; };
  // numbered lines, not a list inside the list (the closing list counts its rows)
  const howBox = t => { const ol = h('div', {class:'small up-howsteps', hidden:true}, t.how.map((x, i) => h('p', null, (i + 1) + '. ' + x)));
    return h('div', {class:'up-how'}, h('button', {type:'button', class:'linkbtn small', 'aria-expanded':'false', 'aria-label':'How to do it: ' + t.t,
      onclick:e => { ol.hidden = !ol.hidden; e.currentTarget.setAttribute('aria-expanded', String(!ol.hidden)); }}, 'How to do it'), ol); };
  const tonight = o => o.t.who !== 'pro' && (U.everyOf(o.t, today(), (peek().every || {})[o.t.id]) < 90 || (((peek().done || {})[o.t.id] || {}).d && o.s.late === 0));
  // Wave 6 (zv304, council B14): a safety check due tonight shows on the closing list itself, with who may do it
  // fixw33 (anchor 21, a12): "· Left for a shift lead, manager or owner" beside a "Left for the owner" button read as done.
  // The row says who does it; the button says what tapping it does (Leave for the owner); each row is its own box.
  // fixw38 (anchor 26, a10): four alike "Leave for the owner" buttons: each one now names its check, like Done does.
  const WHOUP = {lead:'shift lead or above', manager:'manager or owner', owner:'the owner'};
  // fixw34 (anchor 22, a10): one "Who:" wording for every safety row, in the box and in the list below it
  const whoSay = w => w === 'staff' ? 'Anyone' : WHOUP[w] || 'the owner';
  // Anchor 7 (a10): "Walk the exit routes" (anyone) gets Done and Left for the owner right here, like the lead jobs below
  // Dec 27 anchor 14 (a10, a12): a check above this person's level has no Done: its row says who it is left for. Rows keep
  // the schedule's order, so a row marked Done stays in place as one line (with Undo for 2 minutes).
  function safetyBox(all, act){ const x = peek(), order = tasks().map(t => t.id);
    const due = all.filter(o => o.t.area === 'safety' && tonight(o)).map(o => o.t), done = tasks().filter(t => t.area === 'safety' && doneText(x, t) && !due.includes(t));
    if (!due.length && !done.length) return null;
    const rows = due.concat(done).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    return h('div', {class:'msg up-safety'}, h('b', null, '🔥 Safety check' + (rows.length > 1 ? 's' : '') + ' due tonight'),
      // w28 (a10): a screen reader read a check's buttons with the next check's name: each row is one named group
      h('div', {class:'small'}, rows.map(t => doneText(x, t) ? h('p', {class:'up-done', 'data-task':t.id, role:'group', 'aria-label':t.t}, '✓ ' + t.t + ' · ' + doneText(x, t), undoBtn(x, t))
        : leftText(x, t) ? h('p', {class:'up-left', 'data-task':t.id, role:'group', 'aria-label':t.t}, '↷ ' + t.t + ' · ' + leftText(x, t), undoBtn(x, t, 'left'))
        : !mineTo(t) ? h('p', {class:'up-notmine up-saferow', 'data-task':t.id, role:'group', 'aria-label':t.t}, h('b', null, t.t), h('span', {class:'muted'}, ' · Who: ' + (WHOUP[t.who] || 'the owner')),
          act && !leftToday() ? h('span', {class:'row up-safebtns'}, h('button', {type:'button', class:'btn quiet sm', 'aria-label':'Leave for the owner: ' + t.t, onclick:e => { markLeft(t); redo(e); }}, 'Leave for the owner: ' + t.t)) : null)
        // fixw37 (anchor 25, a10): which rows are yours, at a glance: a "You" tag by the check's name
        // fixw39 (anchor 27, a10, a12): "Who:" is its own part after the name, so a reader that lists the row's words in
        // order never puts "Who: Anyone" before this row's name (it read as the row above)
        : h('p', {class:'up-saferow', 'data-task':t.id, role:'group', 'aria-label':t.t}, h('b', null, t.t), ' ', h('span', {class:'chip calm up-you'}, 'You'), h('span', {class:'up-who'}, ' · Who: ' + whoSay(t.who) + '. '), h('a', {href:'#/upkeep/' + t.id}, 'How ›'),
          // fixw34 (anchor 22, a10, a12): a bare "Done" was tapped for the row above. The button names its own check.
          // fixw42 (b02): "You can do this one:" read on into the next row's name, so it names its own check too
          h('span', {class:'row up-safebtns'}, h('span', {class:'small up-yours'}, 'You can do this one: ' + t.t + '.'), h('button', {type:'button', class:'btn sm', 'aria-label':'Done: ' + t.t, onclick:e => { markDone(t); redo(e); }}, 'Done: ' + t.t),
            h('button', {type:'button', class:'btn quiet sm', 'aria-label':'Leave for the owner: ' + t.t, onclick:e => { markLeft(t); redo(e); }}, 'Leave for the owner: ' + t.t))))),
      due.some(t => !mineTo(t) && !leftText(x, t)) && !(act && leftToday()) ? h('p', {class:'small muted' + (act ? ' up-above' : '')}, act ? noneOn() + ' is on the clock: do yours, and tap Leave for the owner on the others.' : 'The ones for a shift lead or owner are not yours tonight.') : null); }
  // Undo on a Done for 2 minutes, for the person who did it (or a manager), at a level that may do it
  // fixw35 (anchor 23, a10): "Leave for the owner" gets the same Undo. Never on the store tablet's lock screen, and once
  // the person who tapped it has clocked out, only a manager's or the owner's PIN takes it back (as on the checklist).
  const lockScreen = () => !!(A.sharedTablet && A.sharedTablet()) && !(A.whoNow && A.whoNow());
  function undoBtn(x, t, k){ k = k || 'done'; const d = (x[k] || {})[t.id], left = d && d.at ? 120000 - (Date.now() - Date.parse(d.at)) : 0;
    if (!d || left <= 0 || lockScreen() || (k === 'done' && !mineTo(t)) || !(isMgr() || (A.samePerson ? A.samePerson(d.by, A.me()) : d.by === A.me()))) return null;
    const undo = e => { const y = X(), cur = y[k][t.id];
      if (!cur || Date.now() - Date.parse(cur.at) > 120000) return toast('Too late to undo. Tell the owner if it was not done.');
      if (k === 'left') delete y.left[t.id];
      else { const hs = y.hist[t.id] || []; if (hs[0] && hs[0].at === cur.at) hs.shift();
        if (hs[0]) y.done[t.id] = hs[0]; else delete y.done[t.id]; }
      A.save(true); toast('Undone: ' + t.t); redo(e); };
    const b = h('button', {type:'button', class:'linkbtn small up-undo', 'aria-label':(k === 'left' ? 'Undo Left for the owner: ' : 'Undo Done: ') + t.t, onclick:e => {
      if (!isMgr() && A.tickerOut && A.tickerOut(d) && A.pinAsk){ const row = e.target.closest('[data-task]'), n = who(d.by);
        return A.pinAsk(row, null, [h('b', null, n + ' did this and has clocked out.'), ' To undo it, a manager or the owner types their PIN.'], 'Manager PIN to undo', () => undo({target:row})); }
      undo(e); }}, 'Undo');
    setTimeout(() => b.remove(), left); return h('span', null, ' ', b); }
  // Dec 27 (a10): a row that folds to one line keeps its height, so the rows under it don't move up under the next tap
  const redo = e => { const old = e.target.closest('.up-safety'), act = !higherOn(), nb = old && safetyBox(dueList(), act); if (!old) return;
    const hs = {}; old.querySelectorAll('[data-task]').forEach(r => { hs[r.dataset.task] = Math.max(r.offsetHeight, parseFloat(r.style.minHeight) || 0); });
    old.replaceWith(nb || ''); if (nb) nb.querySelectorAll('[data-task]').forEach(r => { const hh = hs[r.dataset.task]; if (hh && r.offsetHeight < hh) r.style.minHeight = hh + 'px'; }); };
  // Work done at the client's place (cleaning, lawn): the crew's closing list had smoke alarms, exits and extinguishers of a
  // building nobody closes (k05-k08). The schedule stays on #/upkeep for a company with its own shop or office.
  A.upkeepDueLine = part => { if (!A.viewOn || !A.viewOn('upkeep') || (A.noCounter && A.noCounter())) return null;
    // Dec 27 anchor 11 (a10): a safety check due tonight is in the safety box only, not counted again below it
    const inBox = t => part === 'close' && t.area === 'safety', all = dueList().filter(o => !(inBox(o.t) && tonight(o)));
    const n = isMgr() ? all.length : all.filter(o => mineTo(o.t)).length;
    const doneOthers = part === 'close' && !isMgr() ? tasks().filter(t => !mineTo(t) && !inBox(t) && doneText(peek(), t) && !all.some(o => o.t.id === t.id)).map(t => ({t})) : [];
    // Wave 4 (zv284, council r122 #16): a 9 pm closer saw yearly and book-a-pro jobs every night. Pro jobs go to the
    // owner, never the closing list; a job done every 3 months or less often shows only on the night it falls due.
    // Rows keep the schedule's order, so a row marked Done stays where it was.
    const order = tasks().map(t => t.id), others = all.filter(o => !isMgr() && !mineTo(o.t) && (part !== 'close' || tonight(o))).concat(doneOthers)
      .sort((a, b) => order.indexOf(a.t.id) - order.indexOf(b.t.id)), rest = others.length;
    const safe = part === 'close' ? safetyBox(dueList(), !higherOn()) : null;
    if (!n && !rest) return safe ? h('div', {class:'small up-dueline'}, safe) : null;
    const s = k => k + ' thing' + (k > 1 ? 's' : ''), above = rank() >= RANK.lead ? 'the owner' : 'the shift lead or owner';
    const line = h('div', {class:'small up-dueline'}, n ? h('a', {href:n === 1 && isMgr() ? '#/upkeep/' + all[0].t.id : rest ? '#/upkeep/mine' : '#/upkeep'}, '🧹 Cleaning and upkeep: ' + s(n) + ' due' + (rest ? ' for you' : '') + (n === 1 ? ': ' + (isMgr() ? all[0] : all.find(o => mineTo(o.t))).t.t : '') + ' →')
      : '🧹 Cleaning and upkeep: ' + s(rest) + ' for ' + above + '.');
    if (safe) line.firstChild.after(safe);
    if (!rest) return line;
    const act = part === 'close' && !higherOn();
    const marked = o => doneText(peek(), o.t) || leftText(peek(), o.t);
    // Wave 4 (zv284): "Nothing more before you leave" while the drawer, doors and clock out were still open. It counts the
    // closing steps left first.
    const stepsLeft = () => { const c = window.SSShifts && SSShifts.checkCount ? SSShifts.checkCount('close') : {done:0, total:0}; return Math.max(0, c.total - c.done); };
    // Anchor 7 (a10): "Left for the owner" read as ✓ done. Done and left are counted apart, and "N more" counts down.
    const tally = () => { const d = others.filter(o => doneText(peek(), o.t)).length, l = others.filter(o => !doneText(peek(), o.t) && leftText(peek(), o.t)).length;
      return [d ? d + ' done ✓' : '', l ? l + ' left for the owner ↷' : ''].filter(Boolean).join(', ') + '. '; };
    const sum = () => act && others.every(marked) ? (stepsLeft() ? 'All ' + rest + ' lead jobs marked: ' + tally() + stepsLeft() + ' closing step' + (stepsLeft() > 1 ? 's' : '') + ' left.' : 'All ' + rest + ' marked: ' + tally() + 'Nothing more before you leave.')
      : (n ? others.filter(o => !marked(o)).length + ' more for ' + above + '. ' : 'See them. ') + (!act ? 'Not yours: nothing to do before you leave.' : line.querySelector('.up-above') ? 'Tap to mark each one.' : noneOn() + ' is on the clock: tap to mark each one.'); // Dec 27 anchor 8 (a10): said once
    const head = h('summary', {class:'muted'}, sum()), box = h('details', {class:'up-notyours', open:othersOpen || null}, head);
    box.addEventListener('toggle', () => { othersOpen = box.open; });
    // Dec 27 anchor 8 (a10): the list stays open after each Done or Left for the owner, across a redraw too
    // (data-keepopen: a background sync waits for 5 seconds after the tap, so the list doesn't redraw under the next tap)
    let kt = 0; const keepOpen = () => { othersOpen = true; box.open = true; box.dataset.keepopen = 'upothers'; clearTimeout(kt); kt = setTimeout(() => { delete box.dataset.keepopen; }, 5000); };
    // Anchor 3 (a10): marking the last job folded the rows, the page moved up, and the next tap hit "Lights off". The list
    // keeps its height (with "All N marked ✓" on top) until the person taps somewhere else.
    const hold = () => { if (box.style.minHeight) return; box.style.minHeight = box.offsetHeight + 'px'; box.style.overflowAnchor = 'none'; // no scroll jump either
      const off = e => { if (box.contains(e.target)) return; document.removeEventListener('click', off, true); setTimeout(() => { box.style.minHeight = ''; box.style.overflowAnchor = ''; }, 0); };
      document.addEventListener('click', off, true); };
    const draw = () => { head.textContent = sum(); box.replaceChildren(head,
      act ? h('p', {class:'small'}, 'For each one, tap Done if you did it, or Leave for the owner. Your name and the time are kept.')
        : h('p', {class:'small muted'}, 'The shift lead or owner does these. Ask the owner if you are not sure they are yours.'),
      h('ul', {class:'up-others'}, others.map(o => { const mk = marked(o);
        if (mk) return h('li', {class:'up-marked'}, doneText(peek(), o.t) ? '✓ ' : '↷ ', h('b', null, o.t.t), h('span', {class:'muted'}, ' · ' + mk));
        // council r123 B17: the closer sees how to do it, what to see and hear, and what to do if it fails
        return h('li', null, h('b', null, o.t.t), h('span', {class:'muted'}, ' · ' + (o.t.area === 'safety' ? 'Who: ' + whoSay(o.t.who) : WHO[o.t.who] || '')),
          act && o.t.how ? howBox(o.t) : null,
          // Wave 12 (a10): a safety check above this person's level. Dec 27 anchor 11 (a10): neither button looks picked
          act ? h('div', {class:'row'}, o.t.who !== 'pro' ? h('button', {type:'button', class:o.t.area === 'safety' ? 'btn quiet sm' : 'btn sm', 'aria-label':'Done: ' + o.t.t, onclick:() => { hold(); markDone(o.t); draw(); keepOpen(); }}, o.t.area === 'safety' ? 'Done: ' + o.t.t : 'Done') : null,
            h('button', {type:'button', class:o.t.area === 'safety' ? 'btn quiet sm up-leftmain' : 'btn quiet sm', 'aria-label':'Leave for the owner: ' + o.t.t, onclick:() => { hold(); markLeft(o.t); draw(); safeNow(); keepOpen(); }}, 'Leave for the owner')) : null); }))); };
    const safeNow = () => { const sb = line.querySelector('.up-safety'); if (sb) sb.replaceWith(safetyBox(dueList(), act) || ''); }; // the box above says ↷ too
    box.refresh = () => { head.textContent = sum(); }; // shifts.js calls it when a closing step is ticked
    draw(); line.append(box); return line; };

  if (window.SSAreas) SSAreas.needs.push(() => { if (!isMgr() || (A.noCounter && A.noCounter()) || !A.viewOn || !A.viewOn('upkeep')) return [];
    const safety = dueList().filter(o => o.t.area === 'safety' && o.s.late > 7);
    return safety.length ? [{t:safety.length + ' safety check' + (safety.length > 1 ? 's' : '') + ' overdue (alarms, extinguishers, exits)', href:'#/upkeep', area:'home'}] : []; });

  const help = () => A.addScreenTips && A.addScreenTips({upkeep:'Due now is what the building needs today. Tap Done when it\'s done (your name and the date are kept). How to clean it has the steps for each job.'});
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', help); else help();

  window.SSUpkeep = {dueList, diagram};
})();
