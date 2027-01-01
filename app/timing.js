// Time back (Dec 7 2026): how much time the app really saves, measured, never claimed.
//   - "Time the old way" (#/oldway): a stopwatch for the 10 busy-work tasks done the way the store does them today.
//     Tap the task, Start, Stop, type how many (books, orders, posts). Paper timings can be typed in too.
//   - Quiet timing in the app: on a timed screen, the clock starts at the first tap or scan and stops at the last
//     finished item (a saved order, a checked-in box, a posted post). Idle gaps over 3 minutes don't count.
//     Screens call SSApp.timing.unit(n) when n items are finished; the task comes from the screen.
//   - The owner's "Time back" screen (#/timeback): old time per item vs app time per item, times the items done,
//     only once both sides have 10 timings. Setup and fixing time in the app counts against it.
// Privacy: a timing keeps the task, seconds, the count and the level (front desk, lead, manager, owner). No name,
// no login, no device. Totals are on the owner's screen only; nothing ranks or compares people.
// Shared area 'timing' = {recs:[{id, at, day, task, mode:'old'|'app', src:'stopwatch'|'paper'|'auto'|'tap', sec, units, done, tier}]}
(function(){
  const A = window.SSApp;
  const IDLE = 180;        // seconds: a longer gap without a tap is a walk-away and counts as zero
  const STALE = 30 * 60;   // seconds without a tap closes an open timing
  const MIN_N = 10;        // timings each side before a number is shown

  // ---------- the 10 tasks, and which screens time them ----------
  const TASKS = [
    {id:'price',   t:'Pricing and stickering',      unit:'book',      units:'books',     start:'Pick up the first book',         stop:'Last sticker on, all in Shopify'},
    {id:'stock',   t:'Entering stock',              unit:'book',      units:'books',     start:'Open the box or start the count', stop:'Counts right in Shopify'},
    {id:'reorder', t:'Reordering',                  unit:'line',      units:'lines',     start:'Start checking what sold',       stop:'Order sent'},
    {id:'custord', t:'Customer orders',             unit:'order',     units:'orders',    start:'Customer asks',                  stop:'Order placed and customer told'},
    {id:'arrive',  t:'"Did my order come in?"',     unit:'check',     units:'checks',    start:'Start checking mail or boxes',   stop:'You know, and the customer is told'},
    {id:'ask',     t:'Asking the owner',            unit:'question',  units:'questions', start:'Someone needs an answer',        stop:'They have it (count both people\'s time)'},
    {id:'train',   t:'Training',                    unit:'topic',     units:'topics',    start:'Start showing something',        stop:'They can do it alone'},
    {id:'paper',   t:'Paperwork',                   unit:'paper',     units:'papers',    start:'Start a receipt, timesheet or bill', stop:'Filed or entered'},
    {id:'sched',   t:'Schedules and checklists',    unit:'item',      units:'shifts or lists', start:'Start the schedule or list', stop:'Posted'},
    {id:'social',  t:'Social posts',                unit:'post',      units:'posts',     start:'Start the post',                 stop:'Posted'}];
  const TASK = Object.fromEntries(TASKS.map(x => [x.id, x]));
  // The tasks this kind of business has, in its words (k08: a cleaner was asked to time pricing books)
  const SHELF = ['price', 'stock', 'reorder', 'arrive'];
  const mine = () => TASKS.filter(t => !(A.noCounter && A.noCounter() && SHELF.includes(t.id)))
    .map(t => !A.ownWords || A.words().isBook ? t : Object.assign({}, t, {unit:A.ownWords(t.unit), units:A.ownWords(t.units), start:A.ownWords(t.start)}));
  // screen -> task. 'overhead' = time spent setting up or fixing the app: it counts against the time back.
  const SCREENS = {usedin:'price', stack:'price', count:'stock', receiving:'stock', shipment:'stock', checkin:'stock', shelf:'stock',
    tobuy:'reorder', keepstock:'reorder', testbuys:'reorder',
    wantbook:'custord', listorder:'custord', jot:'custord', orders:'custord',
    allin:'arrive', mailwatch:'arrive', pickup:'arrive',
    ask:'ask', knowhow:'train', training:'train', lesson:'train',
    expenses:'paper', taxlog:'paper', timesheets:'paper', bills:'paper', mileage:'paper',
    schedule:'sched', checklists:'sched', social:'social',
    setup:'overhead', start:'overhead', shopify:'overhead', scanner:'overhead', logins:'overhead', safety:'overhead', backups:'overhead',
    productfix:'overhead', modules:'overhead', bizinfo:'overhead', access:'overhead'};

  // ---------- the math (no browser needed; tests/timing-test.js runs it) ----------
  const q = (a, p) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
    return s[lo] + (s[hi] - s[lo]) * (i - lo); };
  // recs: the shared list; opt.from/opt.to: ISO days for "this period" (app items counted in it)
  function compute(recs, opt){
    opt = opt || {}; recs = (recs || []).filter(r => r && (TASK[r.task] || r.task === 'overhead'));
    // the first day of old-way timing is practice: people work differently the day they start being timed
    // (only once timing has run on 2 or more days, so a store that timed everything in one day keeps it)
    const oldDays = [...new Set(recs.filter(r => r.mode === 'old').map(r => r.day))].sort(), warm = oldDays.length > 1 ? oldDays[0] : '';
    const inPeriod = r => (!opt.from || r.day >= opt.from) && (!opt.to || r.day <= opt.to);
    const rows = TASKS.map(t => {
      const old = recs.filter(r => r.task === t.id && r.mode === 'old' && r.units > 0 && r.sec > 0 && r.day !== warm).map(r => r.sec / r.units);
      const fin = recs.filter(r => r.task === t.id && r.mode === 'app' && r.done !== false && r.units > 0 && r.sec >= 0);
      const app = fin.map(r => r.sec / r.units);
      const left = recs.filter(r => r.task === t.id && r.mode === 'app' && r.done === false).length;
      const items = fin.filter(inPeriod).reduce((a, r) => a + r.units, 0);
      const row = {id:t.id, t:t.t, unit:t.unit, units:t.units, nOld:old.length, nApp:app.length, left, items,
        oldMid:q(old, .5), oldLo:q(old, .25), oldHi:q(old, .75), appMid:q(app, .5), appLo:q(app, .25), appHi:q(app, .75)};
      row.measured = old.length >= MIN_N && app.length >= MIN_N;
      if (row.measured){
        row.backSec = (row.oldMid - row.appMid) * items;
        row.backLo = (row.oldLo - row.appHi) * items;   // careful end: a fast old timing against a slow app timing
        row.backHi = (row.oldHi - row.appLo) * items;
      }
      return row; });
    const measured = rows.filter(r => r.measured);
    const overhead = recs.filter(r => r.task === 'overhead' && inPeriod(r)).reduce((a, r) => a + (r.sec || 0), 0);
    const sum = k => measured.reduce((a, r) => a + r[k], 0);
    const total = measured.length ? {mid:sum('backSec') - overhead, lo:sum('backLo') - overhead, hi:sum('backHi') - overhead} : null;
    return {rows, total, overhead, warm, minN:MIN_N};
  }
  const hrs = s => { const a = Math.abs(s), sign = s < 0 ? '−' : ''; return a < 3600 ? sign + Math.round(a / 60) + ' min' : sign + (a / 3600).toFixed(a < 36000 ? 1 : 0) + ' h'; };
  const per = s => s == null ? '–' : s < 90 ? Math.round(s) + ' s' : (s / 60).toFixed(s < 600 ? 1 : 0) + ' min';
  window.SSTiming = {TASKS, SCREENS, compute, MIN_N, hrs, per};
  if (!A || !A.register) return;

  const {h, head, toast, isoDay} = A;
  const S = () => A.state();
  const T = () => { const s = S(); s.timing = s.timing || {}; s.timing.recs = s.timing.recs || []; return s.timing; };
  const isOwner = () => S().tier === 'owner';
  function add(r){
    const t = T(); r = Object.assign({id:A.uid(), at:new Date().toISOString(), day:isoDay(new Date()), tier:S().tier}, r);
    r.sec = Math.max(0, Math.round(r.sec)); t.recs.push(r);
    if (t.recs.length > 5000) t.recs.splice(0, t.recs.length - 5000);
    A.save(); return r;
  }

  // ---------- quiet timing in the app ----------
  // One open timing per device, kept in localStorage so a reload or a screen change doesn't lose it.
  const OPEN_KEY = 'stube-timing-open';
  let open = null, current = '';
  try { open = JSON.parse(localStorage.getItem(OPEN_KEY)) || null; } catch(e){ open = null; }
  const keep = () => { try { if (open) localStorage.setItem(OPEN_KEY, JSON.stringify(open)); else localStorage.removeItem(OPEN_KEY); } catch(e){} };
  const now = () => Date.now() / 1000;
  const enabled = () => { const m = (S().mods && S().mods[S().site] || {}).timing; return !m || m.on; };
  function close(){
    if (!open) return; const o = open; open = null; keep();
    if (o.task === 'overhead'){ if (o.active >= 10) add({task:'overhead', mode:'app', src:'auto', sec:o.active, units:0}); return; }
    if (o.units > 0) add({task:o.task, mode:'app', src:'auto', sec:o.atUnit, units:o.units, done:true});
    else if (o.active >= 30) add({task:o.task, mode:'app', src:'auto', sec:o.active, units:0, done:false}); // started, not finished
  }
  function tick(){
    if (!open) return; const t = now(), gap = t - open.last;
    if (gap > STALE){ close(); return; }
    if (gap <= IDLE) open.active += gap; // a longer gap is a walk-away: it doesn't count
    open.last = t; keep();
  }
  function activity(){
    if (A.demo || !enabled()) return;
    const task = SCREENS[current]; if (!task) return;
    if (open && (open.task !== task || now() - open.last > STALE)) close();
    if (!open){ open = {task, t0:now(), last:now(), active:0, units:0, atUnit:0}; keep(); return; }
    tick();
  }
  // a screen finished n items: an order saved, a box checked in, a post sent
  function unit(n){
    if (A.demo || !enabled()) return; n = Math.max(0, +n || 0); if (!n) return;
    if (!open && SCREENS[current] && SCREENS[current] !== 'overhead') activity();
    if (!open || open.task === 'overhead') return;
    tick(); open.units += n; open.atUnit = open.active; keep();
  }
  ['pointerdown','keydown','input'].forEach(ev => document.addEventListener(ev, activity, {capture:true, passive:true}));
  window.addEventListener('pagehide', () => { if (open) tick(); });
  if (open && now() - open.last > STALE) close();

  // called by shell.js after every screen it draws
  function decorate(view, v){
    if (SCREENS[current] !== SCREENS[v] && open) close();
    current = v;
    const task = SCREENS[v];
    if (!task || task === 'overhead' || A.demo || !enabled()) return;
    if (IN_HELP.has(v)) return; // w33 (a09): on Schedule the line lives in the "?" box (helpLine)
    // Anchor 18 (a03, a12): the same long line on every screen. Once per person (on this device), then a small ⏱ link.
    const k = A.personKey ? A.personKey('ss-timingseen:'+A.me()) : 'ss-timingseen';
    // a redraw of that first screen (a sync) keeps it for 10 minutes, so it isn't gone before it is read
    let seen = false; try { const was = String(localStorage.getItem(k) || '').split('|');
      if (!was[0]) localStorage.setItem(k, v+'|'+Date.now()); else seen = was[0] !== v || Date.now() - (+was[1] || 0) > 6e5; } catch(e){}
    // p2 (p07): Expert gets the small ⏱ link from the first visit
    if (seen || (A.expertOn && A.expertOn())) return view.append(h('p',{class:'small muted timingnote timingmini'}, h('a',{href:'#/timingwhy'}, h('span',{'aria-hidden':'true'},'⏱'), h('span',{class:'sr'},'Why this screen is timed'))));
    view.append(h('p',{class:'small muted timingnote'}, '⏱ This screen also times how long the task takes, to find slow steps. The timing has no names on it (your name only shows where you did the work, like any record). ', h('a',{href:'#/timingwhy'},'Why?')));
  }

  // ---------- "Time the old way" ----------
  const RUN_KEY = 'stube-oldway-run';
  const run = () => { try { return JSON.parse(localStorage.getItem(RUN_KEY)) || null; } catch(e){ return null; } };
  const setRun = r => { try { if (r) localStorage.setItem(RUN_KEY, JSON.stringify(r)); else localStorage.removeItem(RUN_KEY); } catch(e){} };
  const clock = s => { s = Math.max(0, Math.floor(s)); const m = Math.floor(s / 60), x = s % 60; return (m >= 60 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  let ticker = null;
  function oldView(v){
    v.append(head('Time back', 'Time the old way', 'Time a task the way the store does it today, start to done, and say how many it covered. Later the app compares this with the same task done in the app.'));
    const counts = {}; T().recs.filter(r => r.mode === 'old').forEach(r => counts[r.task] = (counts[r.task] || 0) + 1);
    const r = run(), card = h('div',{class:'card'});
    if (ticker){ clearInterval(ticker); ticker = null; }
    if (r && r.stopped == null){
      const t = TASK[r.task], shown = h('p',{class:'bigclock',role:'timer','aria-live':'off'}, clock(now() - r.t0));
      ticker = setInterval(() => { if (!document.body.contains(shown)){ clearInterval(ticker); ticker = null; return; } shown.textContent = clock(now() - r.t0); }, 1000);
      card.append(h('h2',null,'Timing: ' + t.t), shown, h('p',{class:'small muted'},'Stop when: ' + t.stop + '. Include lookups, walking to the back, and fixing mistakes.'),
        h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:() => { r.stopped = now(); setRun(r); A.route(); }},'Stop'),
          h('button',{class:'btn ghost sm',type:'button',onclick:() => { setRun(null); A.route(); }},'Cancel')));
      v.append(card); return;
    }
    if (r && r.stopped != null){
      const t = TASK[r.task], sec = r.stopped - r.t0;
      const n = h('input',{type:'number',min:'1',step:'1',inputmode:'numeric',required:true,style:'max-width:7rem','aria-label':'How many ' + t.units});
      const f = h('form',{class:'card grid'}, h('h2',null, t.t + ': ' + clock(sec)),
        h('label',{class:'f'}, 'How many ' + t.units + ' did that cover?', n),
        h('div',{class:'row'}, h('button',{class:'btn',type:'submit'},'Save'), h('button',{class:'btn ghost sm',type:'button',onclick:() => { setRun(null); A.route(); }},'Throw it out')));
      f.addEventListener('submit', e => { e.preventDefault(); const k = +n.value; if (!(k > 0)) return toast('Type how many');
        add({task:r.task, mode:'old', src:'stopwatch', sec, units:k}); setRun(null); toast('Saved. ' + ((counts[r.task] || 0) + 1) + ' of ' + MIN_N + ' timings for ' + t.t.toLowerCase() + '.'); A.route(); });
      v.append(f); setTimeout(() => n.focus(), 0); return;
    }
    card.append(h('h2',null,'Pick the task you\'re about to do'), h('p',{class:'small muted'},'Times belong to the store, not the person. Aim for ' + MIN_N + ' timings of each task. The first day is treated as practice.'));
    card.append(h('div',{class:'list'}, mine().map(t => h('div',{class:'item'},
      h('b',null, t.t), h('span',{class:'small muted'}, 'Start: ' + t.start + ' · Stop: ' + t.stop + ' · ' + (counts[t.id] || 0) + ' of ' + MIN_N + ' timed'),
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:() => { setRun({task:t.id, t0:now()}); A.route(); }},'▶ Start'))))));
    // timed on paper
    const ps = h('select',{'aria-label':'Task'}, mine().map(t => h('option',{value:t.id}, t.t)));
    const pm = h('input',{type:'number',min:'0.1',step:'0.1',style:'max-width:6rem','aria-label':'Minutes'}), pn = h('input',{type:'number',min:'1',step:'1',style:'max-width:6rem','aria-label':'How many'});
    const pf = h('form',{class:'grid'}, h('label',{class:'f'},'Task', ps), h('div',{class:'row'}, h('label',{class:'f'},'Minutes', pm), h('label',{class:'f'},'How many', pn)), h('button',{class:'btn sm',type:'submit'},'Add'));
    pf.addEventListener('submit', e => { e.preventDefault(); if (!(+pm.value > 0) || !(+pn.value > 0)) return toast('Type the minutes and how many');
      add({task:ps.value, mode:'old', src:'paper', sec:+pm.value * 60, units:+pn.value}); toast('Added'); A.route(); });
    v.append(card, h('details',{class:'card soft'}, h('summary',null,'Timed it on paper or a phone stopwatch? Type it in'), pf));
    if (isOwner()) v.append(h('p',{class:'small'}, h('a',{href:'#/timeback'},'See your Time back numbers ›')));
  }

  // ---------- the owner's Time back screen ----------
  function monthStart(){ const d = new Date(); return isoDay(new Date(d.getFullYear(), d.getMonth(), 1)); }
  function backView(v){
    v.append(head('Owner', 'Time back', 'How much time the app gives back, measured at your store: the old way timed by stopwatch, the app timed by itself. No measurement, no number.'));
    if (!isOwner()){ v.append(A.needLevel('owner','Time back totals')); return; }
    const res = compute(T().recs, {from:monthStart()});
    const top = h('div',{class:'card'});
    if (res.total){
      const weeks = Math.max(1, (Date.now() - new Date(monthStart()).getTime()) / (7 * 86400000));
      const best = res.rows.filter(r => r.measured).sort((a, b) => b.backSec - a.backSec)[0];
      top.append(h('h2',null, hrs(res.total.mid) + ' back this month'),
        h('p',null, 'Somewhere between ' + hrs(res.total.lo) + ' and ' + hrs(res.total.hi) + ', after ' + hrs(res.overhead) + ' spent setting up and fixing things in the app. That\'s about ' + hrs(res.total.mid / weeks) + ' a week' + (best && best.backSec > 0 ? ', mostly from ' + best.t.toLowerCase() : '') + '.'),
        h('p',{class:'small muted'}, 'Only tasks with ' + MIN_N + ' or more timings on both sides are added up.'));
    } else {
      top.append(h('h2',null,'Not measured yet'),
        h('p',null,'Time each task the old way about ' + MIN_N + ' times, then use the app for it. A number appears for a task once both sides have ' + MIN_N + ' timings.'),
        h('div',{class:'row'}, h('a',{class:'btn sm',href:'#/oldway'},'⏱ Time the old way')));
    }
    // one line per task (reads on a phone; a table would be six squeezed columns)
    const row = r => h('div',{class:'item'}, h('b',null, r.t),
      h('span',null, r.measured ? hrs(r.backSec) + ' back this month' + h_range(r) : 'Not measured yet: needs ' + [MIN_N - r.nOld > 0 ? (MIN_N - r.nOld) + ' more old-way' : '', MIN_N - r.nApp > 0 ? (MIN_N - r.nApp) + ' more app' : ''].filter(Boolean).join(' and ') + ' timing' + (Math.max(MIN_N - r.nOld, MIN_N - r.nApp) === 1 ? '' : 's')),
      h('span',{class:'small muted'}, 'Per ' + r.unit + ': old way ' + per(r.oldMid) + ' (' + r.nOld + ' timed) · in the app ' + per(r.appMid) + ' (' + r.nApp + ' timed) · ' + r.items + ' done this month'));
    const h_range = r => ' (range ' + hrs(r.backLo) + ' to ' + hrs(r.backHi) + ')';
    const table = h('div',{class:'card'}, h('h2',null,'Task by task'),
      h('div',{class:'list'}, res.rows.slice().sort((x, y) => (y.measured - x.measured) || ((y.backSec || 0) - (x.backSec || 0))).map(row)),
      h('p',{class:'small muted'}, 'Per item = the middle timing (half faster, half slower). The range runs from a fast old-way timing against a slow app timing to the other way round. Idle gaps over 3 minutes don\'t count.' + (res.warm ? ' Old-way timings from ' + res.warm + ', the first day, are left out as practice.' : '')));
    const left = res.rows.filter(r => r.left);
    const ask = h('div',{class:'card soft'}, h('h2',null,'Someone still asked you?'),
      h('p',{class:'small'},'Each question that reaches you counts as app time for "Asking the owner", so the app doesn\'t get credit for questions it didn\'t answer. Tap how long it took.'),
      h('div',{class:'row'}, [1, 2, 5, 10, 15].map(m => h('button',{class:'btn ghost sm',type:'button',onclick:() => { add({task:'ask', mode:'app', src:'tap', sec:m * 60, units:1, done:true}); toast('Counted: ' + m + ' min'); A.route(); }}, m + ' min'))));
    v.append(...[top, table, ask,
      left.length ? h('div',{class:'card'}, h('h2',null,'Started but not finished'), h('p',{class:'small muted'},'Someone began the task in the app and left without finishing. A lot of these on one screen usually means the screen is confusing.'),
        h('ul',null, left.map(r => h('li',null, r.t + ': ' + r.left)))) : null,
      h('div',{class:'row'}, h('a',{class:'btn ghost sm',href:'#/oldway'},'⏱ Time the old way'),
        h('button',{class:'btn ghost sm',type:'button',onclick:() => A.download('time-back.csv','text/csv', A.toCsv([['Day','Task','Way','How','Seconds','Count','Finished','Level']].concat(T().recs.map(r => [r.day, (TASK[r.task] || {t:r.task}).t, r.mode === 'old' ? 'old way' : 'app', r.src, r.sec, r.units, r.done === false ? 'no' : 'yes', A.tierName(r.tier)]))))},'Download the timings (CSV)')),
      h('p',{class:'small muted'}, 'For scale: across 25,000 Danish workers, AI chatbots saved 2.8% of work hours and made new work for 17% of users (Humlum and Vestergaard 2025). Most of this app is plain automation (scanning, syncing, watching email), so your number may be bigger, or smaller. That\'s why it is measured here.')].filter(Boolean));
  }
  function whyView(v){
    v.append(head('Time back', 'Why some screens time the task', 'So the store can see, honestly, whether the app saves time, task by task.'),
      h('div',{class:'card'}, h('ul',null,
        h('li',null,'The clock starts at your first tap or scan on the screen and stops when an item is finished (an order saved, a box checked in, a post sent).'),
        h('li',null,'It keeps the task, the seconds, how many items and your level. Not your name, your login or your phone.'),
        h('li',null,'Breaks over 3 minutes don\'t count, so helping a customer never makes you look slow.'),
        h('li',null,'Only the owner sees totals, and only per task. Nothing ranks or compares people.'),
        h('li',null,'If the app turns out slower for a task, that shows too. Then the screen gets fixed, not you.'))));
  }

  A.register({id:'timing', name:'Time back', what:'Measures how much time the app saves: a stopwatch for the old way, quiet per-task timing in the app (no names), and the owner\'s Time back screen.', tiers:['staff','lead','manager','owner'],
    views:{oldway:{t:'Time the old way', ic:'⏱️', render:oldView, area:'home', group:'Start here'},
      timeback:{t:'Time back', ic:'⌛', render:backView, min:'owner', area:'home', group:'Start here'},
      timingwhy:{t:'Why screens are timed', ic:'⏱️', render:whyView, hidden:true}}});
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('timing')) t.modules.push('timing'); });
  // w33 (a09): "⏱ This screen also times…" sat on Schedule between the week and the shifts. There it is in "?".
  const IN_HELP = new Set(['schedule']);
  const helpLine = v => IN_HELP.has(v) && SCREENS[v] && SCREENS[v] !== 'overhead' && !A.demo && enabled()
    ? h('p',{class:'small muted timingnote timinghelp'}, '⏱ This screen also times how long the task takes, to find slow steps. The timing has no names on it. ', h('a',{href:'#/timingwhy'},'Why?')) : null;
  A.timing = {helpLine, decorate(view, v){ try { decorate(view, v); } catch(e){ console.error(e); } }, unit(n){ try { unit(n); } catch(e){ console.error(e); } }, compute};
})();
