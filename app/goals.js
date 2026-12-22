// Your goal (#/goal), OWNER ONLY. What do you want from this business, and is it getting you there?
//   Set it up : one question at a time: four taps about the life you want, then your own "enough" money, your hours
//               limit, your weeks off, and how it ends. It suggests one of five ways to run a business; the owner picks.
//   Your goal : enough vs take-home now (Household money), hours limit vs hours now (store facts), weeks off, what this
//               way asks of you, and three next steps in the app.
//   Fit check : an idea's extra profit and hours against the goal: after tax, pay per hour, hours over the limit.
//   Full?     : hours of work against hours you have, what the limit is, a kind way to say no, and how many sales a
//               price rise could lose and still make the same money.
//   Best work : for owners staying this size: list the jobs, choose what matters (pay, ease, people, another goal), and see
//               which to keep and which to reprice or let go first.
//   Check in  : every three months, save where things stand and say if this is still the goal.
// A one-line reminder (A.goals.line) shows on Household money, Where this is heading and the Decision planner.
// Data lives inside the owner-only 'household' area (state.household.goal), so it follows the same privacy gate and
// needs no new SQL. Fixed text and plain math only: works offline and without AI.
(function(){
  const A = window.SSApp, G = window.SSGoalsData; if (!A || !G) return;
  const {h, head, uid, isoDay, addDays, toast} = A;
  const {PATHS, QUESTIONS, ENDINGS, LIMITS, AIMS, FULL, FULL_BY_PATH, KIND_NO, EVIDENCE} = G;
  const S = () => A.state();
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const usd = n => (n < 0 ? '-$' : '$') + Math.round(Math.abs(+n || 0)).toLocaleString();
  const today = () => isoDay(new Date());
  const CHECK_DAYS = 91;

  // ---------- data ----------
  const read = () => (S().household || {}).goal || null; // never creates anything, safe from any screen
  const goal = () => { const s = S(); s.household = s.household || {}; const g = s.household.goal = s.household.goal || {}; g.ans = g.ans || {}; g.log = g.log || []; return g; };
  const isSet = g => !!(g && g.path && PATHS[g.path] && g.done);
  const save = () => A.save();
  const redraw = () => setTimeout(() => A.route(), 0); // after the change event, so the field can lose focus first

  const FX = () => A.facts && A.facts.ready() ? A.facts : null;
  const legacy = () => { const s = S(); s.compare = s.compare || {}; return s.compare[s.site] = s.compare[s.site] || {}; };
  const hoursNow = () => +(FX() ? FX().get('owner.hours_per_week') : legacy().hours) || null;
  const setHoursNow = v => { const f = FX(); if (f) return f.set('owner.hours_per_week', v).then(redraw, e => toast(e.message)); legacy().hours = v; save(); redraw(); };

  // Household money's own totals: take-home and basics a year, or null while there's no income in the app yet.
  async function moneyNow(){
    const H = A.household; if (!H) return null;
    let books = null; try { books = A.books && A.books.isOwner() ? await A.books.compute(new Date().getFullYear()) : null; } catch(e){ books = null; }
    const T = H.totals(books), known = T.st.from !== 'none' || T.rentals + T.otherMine > 0;
    const kids = H.kidsFor(T.d, T.y).filter(k => k.mine).length, other = (T.rentals + T.otherMine) * 12, profit = T.st.m * 12;
    const taxOn = more => Math.max(0, H.taxYear(T.y, profit + more, other, T.fs, kids).total);
    return {known, take:known ? T.takeHome * 12 : null, basics:T.basics * 12, keep:more => more - (taxOn(more) - taxOn(0))}; }

  // Extra profit before tax it takes to keep `need` more dollars after tax.
  function profitFor(need, keep){ let lo = 0, hi = Math.max(1000, need * 4); for (let i = 0; i < 40; i++){ const mid = (lo + hi) / 2; if (keep(mid) < need) lo = mid; else hi = mid; } return Math.ceil(hi / 100) * 100; }

  function suggest(ans){
    const pts = {}; Object.keys(PATHS).forEach(k => pts[k] = 0);
    QUESTIONS.forEach(q => { const a = q.a[ans[q.id]]; if (a) Object.keys(a[1]).forEach(k => pts[k] += a[1][k]); });
    return Object.keys(pts).map(k => ({k, n:pts[k]})).sort((a, b) => b.n - a.n); }

  // ---------- does an idea fit? ----------
  // o: {profit: extra a year before tax, hours: extra of the owner's own hours a week}
  function fit(g, now, o){
    const kept = now ? now.keep(o.profit) : o.profit, weeks = 52 - Math.min(26, +g.off || 0), perHour = o.hours > 0 ? kept / (o.hours * weeks) : null;
    const have = now && now.take != null ? now.take : null, enough = +g.enough || null, cap = +g.cap || null, hrs = hoursNow();
    const over = cap && hrs != null && o.hours > 0 ? Math.max(0, hrs + o.hours - cap) : 0;
    const there = have != null && enough ? have >= enough : null, after = have != null ? have + kept : null;
    let v;
    if (kept <= 0) v = o.hours < 0 ? ['amber', 'You\'d be buying time', 'It costs you ' + usd(-kept) + ' a year and gives back ' + -o.hours + ' hours a week. ' + (there ? 'You\'re past enough, so that may be a good trade.' : 'Make sure the bills are still covered first.')]
      : ['amber', 'It doesn\'t pay you', 'As typed, this leaves you with less money. It would need another reason, like testing an idea you can afford to lose.'];
    else if (o.hours <= 0) v = ['calm', 'This fits', 'More money without more of your time fits any of the five ways.'];
    else if (over && there) v = ['amber', 'This works against your goal', 'You\'re already at enough, and this puts you ' + over + ' hours a week over your limit. It only fits if someone else does the hours.'];
    else if (over) v = ['amber', 'Good for the money, hard on your time', 'It moves you toward enough but puts you ' + over + ' hours a week over your limit. Could someone else do those hours, and would it still pay?'];
    else if (there) v = ['calm', 'You could, but you don\'t need to', 'You\'re already at enough and it stays inside your hours. Do it because you want to.'];
    else v = ['calm', 'This fits', cap && hrs != null ? 'It moves you toward enough and stays inside your hours limit.' : 'It moves you toward enough. Fill in your hours above to check it against your limit.'];
    return {kept, perHour, over, after, cls:v[0], t:v[1], p:v[2]}; }

  // ---------- how full is the business? ----------
  function fullness(have, busy){ if (!(have > 0) || !(busy >= 0)) return null;
    const pct = Math.round(busy / have * 100), zone = FULL.find(z => pct < z.to);
    return Object.assign({pct, stretch:pct < 100 ? 1 / (1 - pct / 100) : null}, zone); } // stretch: time in line plus the job, in job lengths
  // Share of sales you could lose after a price rise and still make the same gross profit.
  const canLose = (rise, margin) => rise > 0 && margin > 0 ? rise / (margin + rise) * 100 : null;

  // ---------- staying this size: which work to keep ----------
  // jobs: [{n, pay, hrs, times, ease, nice, helps}] pay and hrs are for one visit, times is visits a month.
  function sortWork(jobs, aim){
    const list = jobs.filter(j => +j.pay > 0 && +j.hrs > 0).map(j => Object.assign({}, j, {rate:j.pay / j.hrs, times:+j.times || 1}));
    const hours = list.reduce((a, j) => a + j.hrs * j.times, 0), avg = hours ? list.reduce((a, j) => a + j.pay * j.times, 0) / hours : 0;
    const by = {pay:() => 0, easy:j => +j.ease || 2, nice:j => +j.nice || 2, goal:j => j.helps ? 1 : 0}[aim] || (() => 0);
    list.sort((a, b) => by(b) - by(a) || b.rate - a.rate);
    const last = list.length >= 3 ? list[list.length - 1] : null;
    return {list, avg, last, ask:last && last.rate < avg ? Math.ceil(avg * last.hrs / 5) * 5 : null}; } // ask: the price that matches your average

  // ---------- pieces ----------
  const num = (label, val, set, o = {}) => h('label',{class:'f'}, label, h('input',{type:'number', min:o.min ?? '0', step:o.step || '1', max:o.max, value:val == null ? '' : String(val), placeholder:o.ph, style:'max-width:12rem', onchange:e => set(e.target.value === '' ? null : +e.target.value)}), o.help ? h('span',{class:'small muted'}, o.help) : null);
  const link = (id, label) => A.VIEWS[id] ? h('a',{href:'#/' + id}, label) : label;
  function evidence(ids){ return h('ul',{class:'small'}, ids.map(k => EVIDENCE[k]).map(([t, src, url, fits]) => h('li',null, t + ' ', h('a',{href:url, target:'_blank', rel:'noopener'}, src), h('span',{class:'muted'}, '. ' + fits)))); }
  function progress(label, sub, share, good){ const pct = Math.max(0, Math.min(100, Math.round(share * 100)));
    return h('div',{style:'display:grid;gap:.3rem'}, h('div',{style:'display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap'}, h('b',null, label), h('span',null, sub)), h('div',{class:'bar ' + (good ? 'calm' : 'amber'), role:'img', 'aria-label':label + ': ' + sub}, h('i',{style:'width:' + pct + '%'}))); }

  // ---------- setting it up, one question at a time ----------
  const STEPS = QUESTIONS.map(q => q.id).concat(['enough','time','end','pick']);
  function setup(g, now){
    const i = Math.max(0, STEPS.indexOf(g.step)), id = STEPS[i], q = QUESTIONS[i];
    const move = n => { g.step = STEPS[Math.max(0, Math.min(STEPS.length - 1, i + n))]; save(); redraw(); window.scrollTo(0, 0); };
    const card = h('div',{class:'card'}, h('div',{class:'small muted'}, 'Question ' + (i + 1) + ' of ' + STEPS.length), h('div',{class:'bar'}, h('i',{style:'width:' + Math.round((i + 1) / STEPS.length * 100) + '%'})));
    const next = label => h('button',{class:'btn', type:'button', onclick:() => move(1)}, label || 'Next');
    if (q) card.append(h('h2',null, q.q), h('div',{class:'grid', style:'gap:.6rem'}, q.a.map(([t], n) => h('button',{class:'btn ' + (g.ans[q.id] === n ? '' : 'quiet'), type:'button', style:'justify-content:flex-start;text-align:left;line-height:1.3;border-radius:16px', 'aria-pressed':String(g.ans[q.id] === n), onclick:() => { g.ans[q.id] = n; move(1); }}, t))));
    if (id === 'enough') card.append(h('h2',null, 'How much is enough?'),
      h('p',null, 'What you\'d need to bring home in a year, after tax, to feel comfortable. It\'s your number. For one owner that\'s $40,000, for another it\'s $100,000.'),
      num('My enough, a year after tax ($)', g.enough, v => { g.enough = v; save(); }, {step:'1000', ph:'e.g. 50000'}),
      now && now.basics > 0 ? h('p',{class:'small'}, 'Your bare minimum on Household money comes to ' + usd(now.basics) + ' a year, so enough is probably above that.')
        : h('p',{class:'small muted'}, 'Not sure? ', link('household', 'Add up your bare minimum'), ' first, then come back. This page keeps your place.'), next());
    if (id === 'time') card.append(h('h2',null, 'How much of your life should it take?'),
      num('Most hours a week I want to work', g.cap, v => { g.cap = v; save(); }, {max:'120', ph:'e.g. 40'}),
      num('Hours I work now in a usual week', hoursNow(), setHoursNow, {max:'120', ph:'e.g. 55'}),
      num('Weeks off a year I want', g.off, v => { g.off = v; save(); }, {max:'52', ph:'e.g. 3'}), next());
    if (id === 'end') card.append(h('h2',null, 'How would you like it to end?'), h('p',null, 'Every owner leaves sometime. Knowing how changes what\'s worth doing now.'),
      h('div',{class:'grid', style:'gap:.6rem'}, ENDINGS.map(([k, t]) => h('button',{class:'btn ' + (g.end === k ? '' : 'quiet'), type:'button', style:'justify-content:flex-start;border-radius:16px', 'aria-pressed':String(g.end === k), onclick:() => { g.end = k; move(1); }}, t))));
    if (id === 'pick'){ const rank = suggest(g.ans), top = rank[0].n > 0 ? rank[0].n : null, best = rank.filter(x => x.n === top);
      card.append(h('h2',null, 'Which one is you?'),
        h('p',null, best.length === 1 ? 'Your answers lean toward "' + PATHS[best[0].k].t + '". ' : best.length > 1 ? 'Your answers lean toward ' + best.map(x => '"' + PATHS[x.k].t + '"').join(' and ') + '. ' : '', 'Pick the one that feels right. None is better than the others, and you can change it any time.'));
      return [card, ...rank.map(x => { const p = PATHS[x.k], lean = best.includes(x); return h('div',{class:'card' + (lean ? ' calm' : '')}, h('h3',null, p.ic + ' ' + p.t), lean ? h('span',{class:'chip calm', style:'justify-self:start'}, 'Closest to your answers') : null,
        h('p',null, p.line), h('p',{class:'small'}, h('b',null,'Gives you: '), p.gives), h('p',{class:'small'}, h('b',null,'Asks of you: '), p.costs),
        h('button',{class:'btn' + (lean ? '' : ' ghost'), type:'button', onclick:() => { if (g.path !== x.k) g.ticks = {}; g.path = x.k; g.done = true; g.at = today(); delete g.step; save(); redraw(); window.scrollTo(0, 0); }}, 'This is me')); }),
        h('p',{class:'small muted'}, 'These five are our own plain-word grouping, drawn from research on owners. It isn\'t a personality test.'), back()]; }
    function back(){ return h('div',{class:'row'}, i > 0 ? h('button',{class:'btn quiet', type:'button', onclick:() => move(-1)}, 'Back') : null, g.done ? h('button',{class:'btn quiet', type:'button', onclick:() => { delete g.step; save(); redraw(); }}, 'Keep my goal as it was') : null); }
    return [card, back()]; }

  // ---------- the goal ----------
  function whereYouAre(g, now){
    const card = h('div',{class:'card'}, h('h2',null, 'Where you are now')), hrs = hoursNow(), enough = +g.enough || null, cap = +g.cap || null, take = now && now.take;
    if (enough && take != null){ const gap = enough - take;
      card.append(progress('Money', usd(take) + ' of ' + usd(enough) + ' a year', take / enough, gap <= 0),
        h('p',null, gap <= 0 ? 'You\'re at enough. From here, more is a choice, not a need.' : 'You\'re ' + usd(gap) + ' a year short of enough. That takes about ' + usd(profitFor(gap, now.keep)) + ' more profit before tax.')); }
    else if (enough) card.append(h('p',null, 'Your enough is ' + usd(enough) + ' a year after tax. ', link('household', 'Add your income on Household money'), ' to see how close you are.'));
    else card.append(h('p',null, 'You haven\'t set an enough number yet. ', h('button',{class:'linkbtn', type:'button', onclick:() => { g.step = 'enough'; save(); redraw(); }}, 'Set it')));
    if (cap && hrs != null) card.append(progress('Hours', hrs + ' now, ' + cap + ' is your limit', hrs / Math.max(cap, hrs), hrs <= cap),
      h('p',null, hrs <= cap ? 'You\'re inside your limit.' : 'You\'re ' + (hrs - cap) + ' hours a week over. ', hrs > cap ? link('independence', 'See what someone else could take on') : null));
    else card.append(num('Hours I work now in a usual week', hrs, setHoursNow, {max:'120', ph:'e.g. 55'}));
    if (take != null && hrs) card.append(h('p',{class:'small muted'}, 'Money is your take-home from Household money: store profit and other income, after the tax set-aside. A partner\'s income isn\'t counted.'));
    return card; }

  function wayCard(g){
    const p = PATHS[g.path], end = ENDINGS.find(x => x[0] === g.end), t = g.ticks = g.ticks || {};
    return h('div',{class:'card'}, h('h2',null, 'What this way asks of you'),
      h('p',null, h('b',null,'Say yes to: '), p.yes), h('p',null, h('b',null,'Say no to: '), p.no), h('p',null, h('b',null,'The hard part: '), p.costs),
      h('h3',null, 'Three next steps'), h('div',{class:'grid', style:'gap:.2rem'}, p.steps.filter(([, id]) => A.VIEWS[id]).map(([text, id]) => h('div',{class:'row', style:'align-items:center;flex-wrap:nowrap'},
        h('input',{type:'checkbox', checked:!!t[id], 'aria-label':'Done: ' + text, style:'width:24px;height:24px;flex:none', onchange:e => { t[id] = e.target.checked; save(); }}), link(id, text)))),
      h('h3',null, 'Numbers to keep an eye on'), h('ul',null, p.watch.map(x => h('li',null, x))),
      end && g.end !== 'unsure' ? h('p',null, h('b',null,'How it ends: '), end[1] + '. ', g.end === 'keep' ? null : link('handover', 'Start getting it ready to hand over')) : null); }

  function fitCard(g, now){
    const o = g.idea = g.idea || {}, out = h('div',{'aria-live':'polite'});
    const draw = () => { out.replaceChildren(); if (o.profit == null) return;
      const r = fit(g, now, {profit:+o.profit || 0, hours:+o.hours || 0});
      out.append(h('div',{class:'card inset'}, h('h3',null, h('span',{class:'chip ' + r.cls}, r.t)), h('p',null, r.p),
        h('p',{class:'small'}, 'You\'d keep about ' + usd(r.kept) + ' a year after tax' + (r.perHour != null ? ', or ' + usd(r.perHour) + ' for each extra hour you work' : '') + (r.after != null ? '. That brings your take-home to about ' + usd(r.after) + '.' : '.')))); };
    const set = k => v => { o[k] = v; save(); draw(); };
    draw();
    return h('div',{class:'card'}, h('h2',null, 'Does this idea fit?'), h('p',null, 'A second location, a new line, a hire: put in what it would add and see it against your goal.'),
      h('div',{class:'row', style:'align-items:end'}, num('Extra profit a year, before tax ($)', o.profit, set('profit'), {step:'500', min:null, ph:'e.g. 12000'}), num('Extra hours a week from you', o.hours, set('hours'), {min:'-80', max:'80', ph:'e.g. 10'})),
      out, h('p',{class:'small muted'}, 'Use a minus number if it costs money or saves you hours. For every hidden cost, use the ', link('decide', 'Decision planner'), '.')); }

  function fullCard(g){
    const f = g.full = g.full || {}, out = h('div',{class:'grid', style:'gap:.75rem', 'aria-live':'polite'}), price = h('p',{'aria-live':'polite'});
    const draw = () => { const r = fullness(+f.have, f.busy == null ? NaN : +f.busy), L = LIMITS[f.limit];
      out.replaceChildren(...[r ? progress('How full', r.pct + '%', r.pct / 100, r.cls === 'calm') : null,
        r ? h('p',null, h('b',null, r.t + '. '), r.p, r.pct >= 85 ? ' ' + FULL_BY_PATH[g.path] : '') : null,
        r && f.unit !== 'spots' && r.pct >= 60 && r.stretch ? h('p',{class:'small muted'}, 'By the basic math of waiting lines, a one-hour job now takes about ' + Math.round(r.stretch) + ' hours to get done, counting the wait.') : null,
        r && f.unit === 'spots' && r.pct < 85 ? h('p',{class:'small muted'}, 'An empty spot costs almost nothing to fill. Before adding a class or a room, fill the slow times.') : null,
        L ? h('p',null, h('b',null, 'If you want to move that limit: '), L.up + ' ', A.VIEWS[L.go[0]] ? h('a',{href:'#/' + L.go[0]}, L.go[1]) : null) : null].filter(Boolean));
      const lose = canLose(+f.rise, +f.margin);
      price.textContent = lose == null ? '' : 'Raise prices ' + f.rise + '% and you could lose up to ' + Math.floor(lose) + '% of those sales and still make the same money, with less work.'; };
    const set = k => v => { f[k] = v; save(); draw(); };
    draw();
    return h('details',{class:'card', open:f.have || f.limit || f.unit ? true : null}, h('summary',null, h('b',null, 'Are you full?')), h('div',{class:'grid', style:'gap:1rem;margin-top:.75rem'},
      h('p',null, 'Every business has a most it can do well. When you\'re there, turning work down isn\'t bad service. Saying yes and doing it late is.'),
      h('label',{class:'f'}, 'What do you sell?', h('select',{onchange:e => { f.unit = e.target.value; f.have = f.busy = null; save(); redraw(); }}, h('option',{value:'hours', selected:f.unit !== 'spots'}, 'Work: jobs, orders, a store'), h('option',{value:'spots', selected:f.unit === 'spots'}, 'Spots: classes, tables, rooms'))),
      h('div',{class:'row', style:'align-items:end'}, ...(f.unit === 'spots' ? [num('Spots you have in a week (seats or places, times sessions)', f.have, set('have'), {ph:'e.g. 200'}), num('Spots filled in a usual week', f.busy, set('busy'), {ph:'e.g. 140'})]
        : [num('Hours of work you and your team can do in a good week', f.have, set('have'), {ph:'e.g. 60'}), num('Hours the work you have now really takes', f.busy, set('busy'), {ph:'e.g. 55'})])),
      h('label',{class:'f'}, 'What stops you from doing more?', h('select',{onchange:e => set('limit')(e.target.value || null)}, h('option',{value:'', selected:!f.limit}, 'Pick one'), Object.keys(LIMITS).map(k => h('option',{value:k, selected:f.limit === k}, LIMITS[k].t)))),
      out, h('h3',null, 'Saying no and keeping the customer'), h('ul',null, KIND_NO.map(x => h('li',null, x))),
      h('p',{class:'small muted'}, 'Quoting a silly price so they go away works once. In a small town, people remember the price and not the reason.'),
      h('h3',null, 'Or charge more and do less'), h('div',{class:'row', style:'align-items:end'}, num('Raise prices by (%)', f.rise, set('rise'), {ph:'e.g. 10'}), num('What you keep of each sale now (margin, %)', f.margin, set('margin'), {max:'100', ph:'e.g. 45'})), price,
      h('p',{class:'small muted'}, 'This is for things you set the price on, like services, used books and gifts. New books have a price printed on them.'))); }

  function workCard(g){
    const w = g.work = g.work || {}, out = h('div',{class:'grid', style:'gap:.75rem', 'aria-live':'polite'}), rows = h('div',{class:'grid', style:'gap:1rem'}); w.jobs = w.jobs || [];
    const LEVEL = [['3','Good'],['2','OK'],['1','Hard']];
    const pick = (label, j, k) => h('label',{class:'f'}, label, h('select',{onchange:e => { j[k] = +e.target.value; save(); draw(); }}, LEVEL.map(([v, t]) => h('option',{value:v, selected:String(j[k] || 2) === v}, t))));
    const draw = () => { const r = sortWork(w.jobs, w.aim || 'pay'), name = j => j.n || 'Unnamed job';
      if (r.list.length < 2){ out.replaceChildren(h('p',{class:'small muted'}, 'Add at least three jobs with pay and hours to see them sorted.')); return; }
      out.replaceChildren(...[h('h3',null, 'Best first, by ' + AIMS[w.aim || 'pay'].by), h('ol',null, r.list.map(j => h('li',null, h('b',null, name(j)), ': ' + usd(j.rate) + ' an hour'))),
        h('p',{class:'small muted'}, 'Your average is ' + usd(r.avg) + ' an hour. Ties go to the better pay.'),
        r.last ? h('p',null, h('b',null, 'Change ' + name(r.last) + ' first. '), r.ask ? 'At ' + usd(r.ask) + ' a visit it would match your average. If they say yes, good. If they say no, you have room for a better one.'
          : 'It comes last on what matters to you, but it pays at least your average. Only let it go if that trade is worth it.') : null].filter(Boolean)); };
    const drawRows = () => { rows.replaceChildren(...w.jobs.map((j, i) => { const set = k => v => { j[k] = v; save(); draw(); };
      return h('div',{class:'card inset', role:'group', 'aria-label':'Job ' + (i + 1)}, h('label',{class:'f'}, 'Job or customer', h('input',{type:'text', value:j.n || '', onchange:e => set('n')(e.target.value.trim())})),
        h('div',{class:'row', style:'align-items:end'}, num('Pay each visit, after supplies ($)', j.pay, set('pay')), num('Hours each visit, with driving', j.hrs, set('hrs'), {step:'0.25'}), num('Visits a month', j.times, set('times'), {ph:'1'})),
        h('div',{class:'row', style:'align-items:end'}, pick('How easy', j, 'ease'), pick('The people', j, 'nice'), h('label',{class:'small'}, h('input',{type:'checkbox', checked:!!j.helps, onchange:e => set('helps')(e.target.checked)}), ' Helps my other goal')),
        h('button',{class:'linkbtn small', type:'button', style:'justify-self:start', 'aria-label':'Remove ' + (j.n || 'job ' + (i + 1)), onclick:() => { w.jobs.splice(w.jobs.indexOf(j), 1); save(); drawRows(); draw(); }}, 'Remove')); })); };
    drawRows(); draw();
    return h('details',{class:'card', open:w.jobs.length ? true : null}, h('summary',null, h('b',null, 'Staying this size? Keep your best work')), h('div',{class:'grid', style:'gap:1rem;margin-top:.75rem'},
      h('p',null, 'If you\'re full and don\'t want to add people, you still get to choose which work fills your week. Decide what matters most, then swap your worst job for a better one.'),
      h('label',{class:'f'}, 'What matters most to you?', h('select',{onchange:e => { w.aim = e.target.value; save(); draw(); }}, Object.keys(AIMS).map(k => h('option',{value:k, selected:(w.aim || 'pay') === k}, AIMS[k].t)))),
      h('label',{class:'f'}, 'My other goal, if I have one', h('input',{type:'text', value:w.other || '', placeholder:'e.g. a business my kids can take over', onchange:e => { w.other = e.target.value; save(); }})),
      rows, h('button',{class:'btn ghost', type:'button', style:'justify-self:start', onclick:() => { w.jobs.push({id:uid(), n:''}); save(); drawRows(); draw(); }}, '+ Add a job'), out,
      h('p',{class:'small muted'}, 'Works for regular customers, kinds of jobs, or product lines.'))); }

  const lastCheck = g => (g.log.length ? g.log[g.log.length - 1].d : g.at) || today();
  const due = g => isSet(g) && addDays(lastCheck(Object.assign({log:[]}, g)), CHECK_DAYS) <= today();
  function checkCard(g, now){
    const snap = still => { g.log.push({d:today(), take:now && now.take != null ? Math.round(now.take) : null, hrs:hoursNow(), path:g.path}); if (!still) g.step = STEPS[0]; save(); toast(still ? 'Saved. See you in three months.' : 'Saved. Let\'s look again.'); redraw(); };
    return h('div',{class:'card' + (due(g) ? ' warn' : '')}, h('h2',null, due(g) ? 'Time to check in' : 'Check in'), h('p',null, 'Is this still what you want?' + (due(g) ? '' : ' Next check-in: ' + A.fmtDate(addDays(lastCheck(g), CHECK_DAYS)) + '.')),
      h('div',{class:'row'}, h('button',{class:'btn', type:'button', onclick:() => snap(true)}, 'Yes, save where I am'), h('button',{class:'btn quiet', type:'button', onclick:() => snap(false)}, 'No, it\'s changed')),
      g.log.length ? h('div',{class:'tablewrap'}, h('table',{class:'t'}, h('thead',null, h('tr',null, ['Date','Take-home','Hours a week','Goal'].map(x => h('th',null, x)))),
        h('tbody',null, g.log.slice(-8).reverse().map(x => h('tr',null, h('td',null, A.fmtDate(x.d)), h('td',null, x.take == null ? '—' : usd(x.take)), h('td',null, x.hrs == null ? '—' : String(x.hrs)), h('td',null, (PATHS[x.path] || {}).t || '')))))) : null); }

  async function view(v){
    v.append(head('Owner only', 'Your goal', 'What do you want from this business? Not everyone wants it big. Pick your kind of life, and the app measures by that.'));
    if (!isOwner()){ v.append(A.needLevel('owner', 'Your goal')); return; }
    const box = h('div',{class:'grid'}, h('p',{class:'muted'}, 'Adding it up…')); v.append(box);
    const g = goal(), now = await moneyNow();
    if (!isSet(g) || g.step){ box.replaceChildren(...setup(g, now).filter(Boolean)); return; }
    const p = PATHS[g.path];
    box.replaceChildren(
      h('div',{class:'card calm'}, h('h2',null, p.ic + ' ' + p.t), h('p',null, p.line), h('button',{class:'btn quiet sm', type:'button', style:'justify-self:start', onclick:() => { g.step = STEPS[0]; save(); redraw(); }}, 'Change my goal')),
      due(g) ? checkCard(g, now) : '', whereYouAre(g, now), wayCard(g), fitCard(g, now), fullCard(g), workCard(g), due(g) ? '' : checkCard(g, now),
      h('details',{class:'card'}, h('summary',null, h('b',null, 'The research behind this')), evidence(p.ev.concat('queue', 'highway', 'bresnahan', 'harkin')), h('p',{class:'small muted'}, 'Checked ' + A.fmtDate(G.CHECKED) + '. The five ways are our own grouping, not a tested scale.')),
      h('p',{class:'small muted'}, '🔒 Only you (the owner) can see this. Estimates to help you think, not financial or tax advice.')); }

  // ---------- the one-line reminder on other money screens ----------
  function line(){
    if (!isOwner()) return null; const g = read();
    if (!isSet(g)) return h('p',{class:'small'}, '🎯 ', h('a',{href:'#/goal'}, 'What do you want from this business?'), ' Set your goal and this screen can be read against it.');
    return h('p',{class:'small'}, '🎯 Your goal: ', h('a',{href:'#/goal'}, PATHS[g.path].t), g.enough ? '. Enough is ' + usd(g.enough) + ' a year after tax' : '', g.cap ? ', at ' + g.cap + ' hours a week or less.' : '.'); }

  A.register({id:'goals', name:'Your goal', what:'Owner only. What you want from the business: your own enough number, your hours limit, which of five ways to run it fits you, and whether a new idea fits.', tiers:['owner'],
    views:{goal:{t:'Your goal', ic:'🎯', render:v => { view(v); }, min:'owner', area:'grow', group:'Plans'}}});
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('goals')) t.modules.push('goals'); });
  if (window.SSAreas && window.SSAreas.needs) window.SSAreas.needs.push(() => isOwner() && due(read()) ? [{t:'Is your goal still your goal? Three-month check-in', href:'#/goal', area:'grow'}] : []);
  A.goals = {line, fit, fullness, canLose, sortWork, suggest, profitFor, moneyNow, due};
})();
