// Owner duties (#/duties, owner only): the standing checklist of everything the owner has to keep doing, plus the
// owner's own to-dos. Content: duties-data.js (shared, no store named). Christian, Dec 9 2026: "a checklist that
// doesn't go away but has buildups".
//
//   Agenda     Missed (stacked: every missed time is its own line until done or skipped), Today, This week, Coming up,
//              My to-dos, and "Set these up" (dates only the owner knows). Each line: Done, Skip this one, open its screen.
//   All duties every duty by how often, with how far the app takes it (Runs by itself / App helps / By hand for now),
//              what it would take to automate it more, the by-hand steps, the official page and its sources.
//              Turn one off ("Not mine"), move its day, or add your own recurring duty.
//   Your answers a few chips decide which duties apply (sales tax schedule, LLC month, rentals, staff...).
//
// Nothing disappears: a recurring duty comes back every period, a missed one waits in Missed, a to-do stays until
// it's done. Some tick themselves when the app can see they happened (detect: receipts logged, estimated tax
// recorded on Owner pay, a bank deposit on the Safe log, bills paid, bookings seen, Everything at a glance opened).
// Everything at a glance shows what's missed and due this week, so the owner sees it from Today.
// Data: state.duties[site] (owner-only area 'duties', supabase/duties.sql): a (answers), done, dates, day, off, mine,
// todos, seen, since. Nothing here pays, files or sends anything.
(function(){
  'use strict';
  const A = window.SSApp, DD = window.SSDutiesData; if (!A || !DD) return;
  const {h, head, toast, isoDay, addDays} = A;
  const S = () => A.state();
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.sb || A.myRole === 'owner');
  const today = () => isoDay(new Date());
  const ymd = (y, m, d) => y+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');
  const wdOf = iso => new Date(iso+'T12:00:00').getDay();
  const days = (a, b) => Math.round((new Date(b+'T12:00:00') - new Date(a+'T12:00:00')) / 864e5);
  const WD = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

  // ---------- state ----------
  const ST = () => { const s = S(); s.duties = s.duties && typeof s.duties === 'object' ? s.duties : {};
    const d = s.duties[s.site] = s.duties[s.site] || {};
    d.a = d.a || {}; d.done = d.done || {}; d.dates = d.dates || {}; d.day = d.day || {}; d.off = d.off || {}; d.givenTo = d.givenTo || {};
    d.mine = d.mine || []; d.todos = d.todos || []; d.seen = d.seen || {}; if (!d.since) d.since = today();
    return d; };

  // ---------- business days (law dates that land on a weekend or federal holiday move to the next business day) ----------
  const nth = (y, m, wd, n) => { const f = new Date(y, m - 1, 1, 12); const d = 1 + ((wd - f.getDay() + 7) % 7) + (n - 1) * 7; return ymd(y, m, d); };
  const lastWd = (y, m, wd) => { const l = new Date(y, m, 0, 12); return ymd(y, m, l.getDate() - ((l.getDay() - wd + 7) % 7)); };
  const observed = iso => { const w = wdOf(iso); return w === 6 ? addDays(iso, -1) : w === 0 ? addDays(iso, 1) : iso; };
  const HOL = {};
  function holidays(y){
    if (HOL[y]) return HOL[y];
    return HOL[y] = new Set([ymd(y,1,1), nth(y,1,1,3), nth(y,2,1,3), ymd(y,4,16), lastWd(y,5,1), ymd(y,6,19), ymd(y,7,4), nth(y,9,1,1), nth(y,10,1,2), ymd(y,11,11), nth(y,11,4,4), ymd(y,12,25)]
      .map(observed)); // Apr 16: DC Emancipation Day, which moves the IRS's April 15 when it lands next to a weekend
  }
  function bizDay(iso){ let d = iso; for (let i = 0; i < 10; i++){ const w = wdOf(d); if (w !== 0 && w !== 6 && !isHol(d)) return d; d = addDays(d, 1); } return d; }
  // Jan 1 on a Saturday is kept on Dec 31 of the year before, so the next year's list is read too
  const isHol = iso => holidays(+iso.slice(0,4)).has(iso) || holidays(+iso.slice(0,4) + 1).has(iso);
  // One rule for every screen's due dates (Jan 17, 2028 is Martin Luther King Day, and Money and Tax year still said it was
  // the day a payment is due). state: a state's own date: DC's Emancipation Day is the IRS's alone, and not every state
  // keeps Columbus Day or Juneteenth, so those don't move it (the earlier day is the safe one to show).
  A.bizDay = (iso, state) => { if (!state) return bizDay(iso); let d = iso;
    const feds = x => { const y = +x.slice(0,4); return isHol(x) && x.slice(5) !== '12-31' && ![ymd(y,4,16), ymd(y,6,19)].map(observed).concat(nth(y,10,1,2)).includes(x); };
    for (let i = 0; i < 10; i++){ const w = wdOf(d); if (w !== 0 && w !== 6 && !feds(d)) return d; d = addDays(d, 1); } return d; };

  // ---------- what applies ----------
  // ns4 (grace): not answered yet, this list said quarterly (past due Jan 20) while Money guessed monthly (due Feb 22). One
  // guess for every screen: the owner's pick, else Money's (daysales.js stFreqUse), else quarterly
  const salesFreq = () => { const a = ST().a.salesTax; if (a && a !== 'unsure') return a;
    try { return (A.daySales && A.daySales.stFreqUse && A.daySales.stFreqUse()) || 'quarter'; } catch(e){ return 'quarter'; } };
  const FREQ_SAY = {month:'monthly', quarter:'quarterly', half:'twice-a-year', year:'once-a-year'};
  // Wave 11 (zv341 #2): "Anyone on payroll?" is guessed from the team list: people (not owners) with a pay rate
  const paidStaff = () => { const pp = ((S().pay || {}).people) || {};
    return (((S().shifts || {}).team || {})[S().site] || []).filter(p => p.tier !== 'owner' && !p.left && +((pp[p.id] || {}).rate != null ? pp[p.id].rate : p.rate) > 0).length; };
  function ctx(){
    const a = ST().a, g = ((S().govpath || {}).a) || {}, st = (S().stays || {})[S().site], units = ((S().upkeep || {})[S().site] || {}).units;
    const pay = (S().payroll || {}).settings || {}, type = (A.site && A.site().type) || '';
    const yes = (k, dflt) => (a[k] || dflt) === 'yes';
    const rentalsGuess = (st && (st.inc || []).length) || (units && units.length) || g.type === 'stays' ? 'yes' : 'no';
    // Wave 10 (zv334 #5; council r127 A): an entity nobody gave (not here, not on Start a business) is a guess. Until
    // it is confirmed, LLC, partnership and S-corp duties stay out, so a guess never sets a date.
    const given = a.entity || (g.entity === 'sole' ? 'sole' : g.entity === 'llc' || g.entity === 'have' ? 'llc' : ''),
      entity = given || 'sole';
    const month = +(a.llcMonth || 0);
    const c = {sells:yes('sells', type === 'services' ? 'no' : 'yes'), cash:yes('cash', 'yes'), rentals:yes('rentals', rentalsGuess),
      staff:yes('staff', g.hire === 'yes' || pay.anchor || paidStaff() ? 'yes' : 'no'), food:yes('food', g.food === 'made' || type === 'cafe' ? 'yes' : 'no'),
      llc:entity === 'llc', owner:entity !== 'corp' && entity !== 'ccorp', scorp:entity === 'corp', multi:entity === 'llc' && a.owners === 'more', llcQ:month ? Math.ceil(month / 3) : 0,
      salesTax:a.salesTax || 'unsure', salesFreq:salesFreq(), shopifyFiles:a.shopifyFiles || 'unsure', wi:!!(A.taxState && A.taxState().wi), entityGuess:!given,
      noTax:!!(A.noSalesTax && A.noSalesTax())}; // a state with no sales tax: no returns, no questions about them
    // the state's own day only where read on its site (facts.js); else none until the owner picks it
    c.salesDay = a.salesDay || (A.salesDueDay && !(a.salesTax === 'half' && !(A.salesDueHalf && A.salesDueHalf())) ? A.salesDueDay() : ''); // anchor 15: twice a year only where checked
    c.building = yes('building', c.rentals ? 'yes' : 'no') || c.rentals;
    return c;
  }
  const all = () => DD.DUTIES.concat(ST().mine.map(m => Object.assign({area:'me', level:'hand', custom:true, show:() => true,
    steps:String(m.steps || '').split('\n').map(x => x.trim()).filter(Boolean), why:m.why || '', auto:'Your own duty: the app reminds you.', next:''}, m,
    m.every === 'week' ? {due:{wd:+(m.wd != null ? m.wd : 1)}} : m.every === 'month' ? {due:{md:+(m.md || 1)}} : {})));
  const duties = () => { const c = ctx(), d = ST(); return all().filter(x => (!d.off[x.id] || giveBad(x.id)) && x.show(c)); }; // fixw41: a given duty nobody gets is back
  // A store that files sales tax every month read "every quarter" over it: the heading follows the answer
  const everyOf = x => { const s = /^salestax/.test(x.id) ? salesFreq() : ''; return ['month','year'].includes(s) ? s : x.every; };
  const everySay = x => /^salestax/.test(x.id) && salesFreq() === 'half' ? 'twice a year' : (DD.EVERY[everyOf(x)] || '').toLowerCase();
  const lead = x => x.lead || {day:0, week:6, month:10, quarter:30, year:45, years:60}[x.every] || 14;

  // the due dates of duty x between from and to (inclusive), oldest first
  function dueDates(x, from, to){
    const d = ST(), c = ctx(), out = [];
    if (x.every === 'day'){ for (let t = from; t <= to; t = addDays(t, 1)) out.push(t); return out; }
    if (x.every === 'week'){ const wd = d.day[x.id] != null ? +d.day[x.id] : x.due.wd; let t = addDays(from, (wd - wdOf(from) + 7) % 7); for (; t <= to; t = addDays(t, 7)) out.push(t); return out; }
    if (x.every === 'month'){ const md = d.day[x.id] != null ? d.day[x.id] : x.due.md;
      for (let y = +from.slice(0,4), m = +from.slice(5,7); ymd(y, m, 1) <= to; m === 12 ? (y++, m = 1) : m++){
        const last = new Date(y, m, 0).getDate(), t = ymd(y, m, md === 'last' ? last : Math.min(+md || 1, last)); if (t >= from && t <= to) out.push(t); }
      return out; }
    if (x.ownDate || x.every === 'years' || x.custom && x.every === 'year'){ const t = d.dates[x.id]; if (t && t <= to) out.push(t); return out; } // one at a time: ticking it rolls the date on
    if (x.dates){ for (let y = +from.slice(0,4) - 1; y <= +to.slice(0,4) + 1; y++) (x.dates(y, c) || []).forEach(t => { const b = /^salestax|^estwi$/.test(x.id) ? A.bizDay(t, true) : bizDay(t); if (b >= from && b <= to) out.push(b); }); }
    return out.sort();
  }

  // ---------- can the app tell it happened? ----------
  const DETECT = {
    glance:(due) => (ST().seen.glance || []).includes(due) ? 'You opened Everything at a glance' : '',
    deposit:(due) => { const sf = ((S().safe || {})[S().site] || {}).log || []; const x = sf.find(e => e.k === 'deposit' && String(e.at || '').slice(0,10) === due);
      return x ? 'Bank deposit logged on the Safe log' : ''; },
    receipts:(due) => { const n = (S().exp || []).filter(e => (!e.site || e.site === S().site) && e.cat !== 'Owner draw' && e.date >= addDays(due, -6) && e.date <= addDays(due, 6)).length;
      return n ? n+' expense'+(n > 1 ? 's' : '')+' logged that week' : ''; },
    bills:(due) => { const c = (S().cashflow || {})[S().site]; if (!c || !(c.accounts || []).length || due > today()) return '';
      const acc = c.accounts, from = addDays(due, -6);
      if (acc.some(a => a.history && a.history.some(p => p.d >= from && p.d <= addDays(due, 6)))) return 'A payment was logged on Bills';
      if (due !== today() && due < addDays(today(), -6)) return '';
      const open = acc.filter(a => a.status === 'past-due' || a.status === 'paused' || (a.due && a.due <= addDays(due, 7) && a.autopay !== 'on' && (+a.min || 0) > 0));
      return open.length ? '' : 'Nothing on Bills is due or past due without AutoPay'; },
    bookings:(due) => { const st = (S().stays || {})[S().site]; if (!st) return ''; if (due > today()) return '';
      return (st.inc || []).some(r => r.seen === false && !r.cancelled) ? '' : 'Every booking has been seen'; },
    estfed:(due) => est(due, 'fed'), estwi:(due) => est(due, 'wi')
  };
  function est(due, to){ const p = (S().payroll || {}).est || [], y = +due.slice(0,4), m = +due.slice(5,7);
    const [yy, q] = m === 1 ? [y - 1, 'Q4'] : [y, m <= 4 ? 'Q1' : m <= 6 ? 'Q2' : 'Q3'];
    const x = p.find(e => e.y === yy && e.q === q && (e.to === to || e.to === 'both')); return x ? 'Payment recorded on Owner pay ('+A.money(x.amt)+')' : ''; }

  const key = (x, due) => x.id+'|'+due;
  function stateOf(x, due){
    const d = ST(), mark = d.done[key(x, due)];
    if (mark) return {st:mark.skip ? 'skipped' : 'done', by:mark.by || 'you', at:mark.at};
    const auto = x.detect && DETECT[x.detect] ? DETECT[x.detect](due) : '';
    return auto ? {st:'done', by:'app', note:auto} : {st:'open'};
  }
  function mark(x, due, skip){
    const d = ST(); d.done[key(x, due)] = {at:today(), by:A.me ? A.me() : 'you', skip:!!skip};
    if (x.ownDate || x.every === 'years' || (x.custom && x.every === 'year')){ const n = x.n || 1, t = d.dates[x.id]; if (t){ const nx = new Date(t+'T12:00:00'); nx.setFullYear(nx.getFullYear() + n); d.dates[x.id] = isoDay(nx); } }
    A.save();
  }
  function unmark(x, due){ delete ST().done[key(x, due)]; A.save(); }

  // ---------- the agenda ----------
  // [{x, due, st, kind:'missed'|'today'|'week'|'later'}]; daily duties: today, and missed days of the last week stacked as one line
  function agenda(horizon){
    const t0 = today(), d = ST(), out = [], start = d.since > addDays(t0, -400) ? d.since : addDays(t0, -400);
    duties().forEach(x => {
      if (x.every === 'day'){
        const miss = dueDates(x, start > addDays(t0, -7) ? start : addDays(t0, -7), addDays(t0, -1)).filter(due => stateOf(x, due).st === 'open');
        if (miss.length) out.push({x, due:miss[0], dues:miss, st:{st:'open'}, kind:'missed'});
        out.push({x, due:t0, st:stateOf(x, t0), kind:'today'}); return;
      }
      const s0 = d.givenTo[x.id] && start < addDays(t0, -7) ? addDays(t0, -7) : start; // fixw41: back from someone: the last week only
      dueDates(x, s0, addDays(t0, Math.max(horizon || 0, lead(x)))).forEach(due => {
        const st = stateOf(x, due);
        if (due < t0){ if (st.st === 'open') out.push({x, due, st, kind:'missed'}); return; }
        if (due === t0) out.push({x, due, st, kind:'today'});
        else if (due <= addDays(t0, 7)) out.push({x, due, st, kind:'week'});
        else if (days(t0, due) <= Math.max(lead(x), horizon || 0)) out.push({x, due, st, kind:'later'});
      });
    });
    return out.sort((a, b) => a.due.localeCompare(b.due) || a.x.t.localeCompare(b.x.t));
  }
  // what still needs the owner before some duties can come due: a date only they know, or an answer
  function setupNeeded(){
    const d = ST(), c = ctx(), out = [];
    duties().forEach(x => { if ((x.ownDate || x.every === 'years') && !d.dates[x.id]) out.push({x, t:x.t, need:'date'}); });
    if (c.llc && c.wi !== false && !c.llcQ && !d.off.llc) out.push({t:'Which month was the LLC formed? (for the annual report date)', need:'answer', q:'llcMonth'});
    if (c.sells && !c.noTax && c.salesTax === 'unsure' && !d.off.salestax) out.push({t:'How often do you file sales tax? Until you say, the list uses '+FREQ_SAY[c.salesFreq]+' dates, which is a guess.'+(c.salesFreq === 'month' ? ' Check your state sales tax account.' : ' You may owe a return every month, so check your state sales tax account.'), need:'answer', q:'salesTax',
      help:c.wi ? 'It\'s on your My Tax Account home page, or the letter that came with your seller\'s permit.' : 'It\'s in your state sales tax account, or the letter that came with your permit.'});
    if (c.sells && !c.noTax && !c.salesDay && !d.off.salestaxother) out.push({t:'What day is your sales tax due? Confirm it with your state: it sets the day.', need:'answer', q:'salesDay',
      help:'Look it up in your state sales tax account.'});
    if (c.entityGuess) out.push({t:'How is the business set up (LLC, just you, S-corp)? Until you say, LLC and corporation dates are left out.', need:'answer', q:'entity'});
    return out;
  }

  // ---------- to-dos ----------
  const TD = () => ST().todos;
  function addTodo(t, due, note){ t = String(t || '').trim(); if (!t) return null; const x = {id:A.uid(), t, due:due || '', note:note || '', created:today(), done:''}; TD().push(x); A.save(); return x; }
  // "Bring in a list": one per line, "what to do | 2026-12-20 | note" (date and note optional). Same line twice adds once.
  function importTodos(text){
    let n = 0; const have = new Set(TD().map(x => x.t.toLowerCase()));
    String(text || '').split(/\r?\n/).forEach(line => {
      const [t, d, note] = line.replace(/^\s*(?:[-*•]|\[ ?\]|\d+[.)])\s*/, '').split('|').map(s => (s || '').trim());
      if (!t || have.has(t.toLowerCase())) return;
      const due = /^\d{4}-\d\d-\d\d$/.test(d || '') ? d : '';
      addTodo(t, due, due ? note : [d, note].filter(Boolean).join(' · ')); have.add(t.toLowerCase()); n++; });
    return n;
  }

  // ---------- screen pieces ----------
  const areaOf = id => DD.AREAS.find(a => a[0] === id) || ['', '•', ''];
  const lvChip = x => h('span',{class:'chip '+(x.level === 'auto' ? 'calm' : x.level === 'half' ? 'amber' : 'grey'), title:DD.LEVEL[x.level][1]}, DD.LEVEL[x.level][0]);
  const when = (due) => { const n = days(today(), due); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n < 0 ? A.fmtDate(due)+' ('+(-n)+' days ago)' : WD[wdOf(due)].slice(0,3)+' '+A.fmtDate(due); };
  const go = x => x.href && A.VIEWS[x.href.slice(2).split('/')[0]] ? h('a',{class:'btn ghost sm',href:x.href},'Open') : x.url ? h('a',{class:'btn ghost sm',href:x.url,target:'_blank',rel:'noopener noreferrer'},(x.urlT || 'Official page')+' ↗') : null;

  function dutyRow(r){
    const x = r.x, done = r.st.st !== 'open', many = r.dues && r.dues.length > 1;
    const acts = [];
    if (!done){
      acts.push(h('button',{class:'btn sm',type:'button',onclick:() => { (r.dues || [r.due]).forEach(d => mark(x, d)); toast(many ? 'All '+r.dues.length+' marked done' : 'Done. It comes back '+everySay(x)+'.'); A.route(); }}, many ? 'Did them all' : 'Done'));
      if (many && x.every !== 'day') acts.push(h('button',{class:'btn ghost sm',type:'button',onclick:() => { mark(x, r.dues[0]); toast('The oldest is done; '+(r.dues.length - 1)+' still waiting.'); A.route(); }},'Did the oldest'));
      if (r.kind === 'missed') acts.push(h('button',{class:'btn quiet sm',type:'button',onclick:() => { (r.dues || [r.due]).forEach(d => mark(x, d, true)); toast('Skipped. It stays in the record as skipped.'); A.route(); }}, many ? 'Skip these' : 'Skip this one'));
    } else if (r.st.by !== 'app') acts.push(h('button',{class:'btn quiet sm',type:'button',onclick:() => { unmark(x, r.due); A.route(); }},'Undo'));
    const g = go(x); if (g && !done) acts.push(g);
    return h('li',{class:'dtrow'+(r.kind === 'missed' ? ' late' : '')+(done ? ' did' : '')},
      h('div',{class:'dttext'}, h('span',{class:'glfrom'}, areaOf(x.area)[1]+' '+areaOf(x.area)[2]+' · '+everySay(x)),
        h('b',null, (done ? '✓ ' : '')+x.t),
        h('span',{class:'small muted'}, many ? (x.every === 'day' ? 'Missed '+r.dues.length+' days: '+r.dues.map(d => WD[wdOf(d)].slice(0,3)).join(', ') : 'Missed '+r.dues.length+' times: '+r.dues.map(d => A.fmtDate(d)).join(' · ')) : 'Due '+when(r.due)),
        done ? h('span',{class:'small dtok'}, r.st.by === 'app' ? '🤖 '+r.st.note : r.st.st === 'skipped' ? 'Skipped' : 'Done') : null,
        !done && x.detect ? h('span',{class:'small muted'}, '🤖 Ticks itself when the app sees it done') : null),
      acts.length ? h('div',{class:'row dtacts'}, acts) : null);
  }
  function todoRow(x){
    const late = x.due && x.due < today() && !x.done;
    return h('li',{class:'dtrow'+(late ? ' late' : '')+(x.done ? ' did' : '')},
      h('div',{class:'dttext'}, h('span',{class:'glfrom'}, '🧭 My to-do'+(x.created ? ' · added '+A.fmtDate(x.created) : '')),
        h('b',null, (x.done ? '✓ ' : '')+x.t), x.note ? h('span',{class:'small muted'}, x.note) : null,
        x.due ? h('span',{class:'small muted'}, (x.done ? 'Done '+A.fmtDate(x.done) : 'By '+when(x.due))) : null),
      h('div',{class:'row dtacts'},
        x.done ? h('button',{class:'btn quiet sm',type:'button',onclick:() => { x.done = ''; A.save(); A.route(); }},'Undo')
          : h('button',{class:'btn sm',type:'button',onclick:() => { x.done = today(); A.save(); toast('Done'); A.route(); }},'Done'),
        !x.done ? h('label',{class:'small dtdate'}, 'By ', h('input',{type:'date',value:x.due || '','aria-label':'Do by date for '+x.t,onchange:e => { x.due = e.target.value; A.save(); A.route(); }})) : null,
        h('button',{class:'btn quiet sm',type:'button',onclick:() => { if (!confirm('Remove "'+x.t+'" from your to-dos?')) return; ST().todos = TD().filter(y => y !== x); A.save(); A.route(); }},'Remove')));
  }
  function list(title, rows, empty, note){
    return h('section',{class:'card glsec','aria-label':title}, h('h2',null, title, rows.length ? h('span',{class:'glcount'}, ' '+rows.length) : null),
      note ? h('p',{class:'small muted'}, note) : null,
      rows.length ? h('ul',{class:'gllist'}, rows) : h('p',{class:'small glclear'}, empty));
  }

  function tabs(on){
    return h('div',{class:'gsegs dtseg',role:'tablist','aria-label':'Owner duties'}, [['agenda','Agenda'],['all','All duties'],['answers','Your answers']].map(([k, l]) =>
      h('a',{class:'gseg'+(on === k ? ' on' : ''),role:'tab','aria-selected':String(on === k),href:'#/duties'+(k === 'agenda' ? '' : '/'+k)}, l)));
  }

  function agendaView(v){
    const ag = agenda(), t0 = today();
    const tds = TD().filter(x => !x.done), tdLate = tds.filter(x => x.due && x.due < t0), tdToday = tds.filter(x => x.due === t0), tdWeek = tds.filter(x => x.due > t0 && x.due <= addDays(t0, 7));
    const byDuty = {}; ag.filter(r => r.kind === 'missed').forEach(r => { const g = byDuty[r.x.id];
      if (!g) byDuty[r.x.id] = Object.assign({}, r, {dues:(r.dues || [r.due]).slice()}); else g.dues.push(...(r.dues || [r.due])); });
    const missed = Object.values(byDuty).sort((a, b) => a.due.localeCompare(b.due)), tday = ag.filter(r => r.kind === 'today'), week = ag.filter(r => r.kind === 'week'), later = ag.filter(r => r.kind === 'later');
    const nMiss = missed.reduce((s, r) => s + (r.dues ? r.dues.length : 1), 0) + tdLate.length, nToday = tday.filter(r => r.st.st === 'open').length + tdToday.length;
    v.append(h('p',{class:'glsum'}, !nMiss && !nToday ? 'Nothing missed, nothing left for today.' : [nMiss ? nMiss+' missed' : '', nToday ? nToday+' for today' : ''].filter(Boolean).join(' · ')+'.'));

    // quick add
    const inp = h('input',{type:'text',name:'t',placeholder:'Add a to-do: call the bank, sign the form…','aria-label':'New to-do',maxlength:'160',autocomplete:'off'});
    const dt = h('input',{type:'date',name:'d','aria-label':'Do it by (optional)'});
    const f = h('form',{class:'row dtadd'}, inp, dt, h('button',{class:'btn sm',type:'submit'},'Add'));
    f.addEventListener('submit', e => { e.preventDefault(); if (addTodo(inp.value, dt.value)){ toast('Added to your to-dos'); A.route(); } });
    v.append(h('div',{class:'card'}, f, h('p',{class:'small muted'}, 'Only you see your to-dos and duties: they are kept with the owner\'s private records, not shown to managers or staff.')));

    if (missed.length || tdLate.length) v.append(list('Missed', [...tdLate.map(todoRow), ...missed.map(dutyRow)], '', 'Each stays until it\'s done or skipped; a duty missed more than once shows how many times. Nothing drops off by itself.'));
    v.append(list('Today', [...tdToday.map(todoRow), ...tday.map(dutyRow)], 'Nothing for today.'));
    v.append(list('This week', [...tdWeek.map(todoRow), ...week.map(dutyRow)], 'A quiet week.'));
    const su = setupNeeded();
    if (su.length) v.append(list('Set these up', su.map(s => h('li',{class:'dtrow'}, h('div',{class:'dttext'}, h('b',null, s.t), s.help ? h('span',{class:'small muted'}, s.help) : null),
      h('div',{class:'row dtacts'}, s.need === 'date' ? dateField(s.x) : h('a',{class:'btn ghost sm',href:'#/duties/answers'},'Answer')))), '', 'A date or answer only you know. Then the reminder comes by itself.'));
    const anytime = tds.filter(x => !x.due);
    v.append(list('My to-dos', anytime.map(todoRow), 'No open to-dos without a date. Add one above.', anytime.length ? 'No date yet. Give one a date and it moves into the agenda.' : null));
    v.append(list('Coming up', [...tds.filter(x => x.due > addDays(t0, 7)).map(todoRow), ...later.map(dutyRow)], 'Nothing in the next few weeks.', 'Bigger deadlines show up early: quarterly ones a month ahead, licenses two months ahead.'));
    v.append(importBox());
    const doneTd = TD().filter(x => x.done).sort((a, b) => b.done.localeCompare(a.done));
    if (doneTd.length) v.append(h('details',{class:'card'}, h('summary',null,'Done to-dos ('+doneTd.length+')'), h('ul',{class:'gllist'}, doneTd.slice(0, 40).map(todoRow))));
    const next12 = agenda(365).filter(r => r.x.every !== 'day' && r.x.every !== 'week' && r.due >= t0);
    v.append(h('div',{class:'card'}, h('h2',null,'On your phone\'s calendar'),
      h('p',{class:'small muted'}, 'The monthly, quarterly and yearly duties for the next 12 months ('+next12.length+'), as one calendar file. Your phone then reminds you even with the app closed.'),
      h('button',{class:'btn ghost sm',type:'button',onclick:() => A.download('owner-duties.ics','text/calendar',A.toIcs(next12.map(r => ({id:'duty-'+r.x.id, date:r.due, title:r.x.t, note:(r.x.steps || []).join(' · '), link:'#/duties'}))))},'Add the next 12 months to my calendar (.ics)')));
  }
  function importBox(){
    const ta = h('textarea',{rows:'4','aria-label':'To-dos, one per line',placeholder:'One per line. Optional: | YYYY-MM-DD | note\nCall the bank about the old card | 2026-12-15\nSign the vendor form'});
    const b = h('button',{class:'btn ghost sm',type:'button',onclick:() => { const n = importTodos(ta.value); toast(n ? n+' to-do'+(n > 1 ? 's' : '')+' added' : 'Nothing new to add'); if (n) A.route(); }},'Add these');
    return h('details',{class:'card'}, h('summary',null,'Bring in a list of to-dos'), h('p',{class:'small muted'}, 'Paste a list from notes or an email. Lines you already have are skipped.'), ta, b);
  }
  function dateField(x){
    const d = ST();
    return h('label',{class:'small dtdate'}, x.every === 'years' ? 'Expires ' : 'Next due ', h('input',{type:'date',value:d.dates[x.id] || '','aria-label':'Next date for '+x.t,
      onchange:e => { if (e.target.value) d.dates[x.id] = e.target.value; else delete d.dates[x.id]; A.save(); A.route(); }}));
  }

  function allView(v){
    const d = ST(), c = ctx();
    v.append(h('p',{class:'small muted'}, 'Every duty the app knows for a business like yours. Each one says how far the app takes it today, and what it would take to automate it more. Dates and rules checked '+A.fmtDate(DD.CHECKED)+'; re-checked each December.'));
    const counts = {auto:0, half:0, hand:0}; duties().forEach(x => counts[x.level]++);
    v.append(h('div',{class:'card dtlevels'}, Object.entries(DD.LEVEL).map(([k, [t, why]]) => h('p',{class:'small'}, lvChip({level:k}), ' '+counts[k]+' · '+why))));
    Object.entries(DD.EVERY).forEach(([ev, label]) => {
      const xs = all().filter(x => everyOf(x) === ev && x.show(c)); if (!xs.length) return;
      v.append(h('section',{class:'card glsec','aria-label':label}, h('h2',null, label),
        h('div',{class:'dtcat'}, xs.map(x => dutyCard(x, d)))));
    });
    const hidden = all().filter(x => !x.show(c));
    if (hidden.length) v.append(h('p',{class:'small muted'}, 'Not shown, from Your answers: '+hidden.filter(x => A.taxState().wi || !/Wisconsin/.test(x.t)).map(x => x.t).join(' · ')+'.'));
    v.append(addOwn());
  }
  // fixw40 (r06): "Give to <person>" hands a daily or weekly duty over. It becomes that person's job on Today on its
  // day (the weekly rhythm in handbook[site], which everyone reads, so it holds only that one duty's title and day),
  // and it leaves the owner's list (off). Take it back undoes both.
  // fixw41 (security read v428): who it went to, and when, is kept here (d.givenTo[duty] = {id, name, at, rid, day},
  // owner only). The rhythm entry is only a copy anyone can edit. A copy that's gone or changed, or a person who left,
  // is gone or can't sign in, puts the duty back on the owner's list with Take it back / Give to someone else. A copy is
  // only made again when the owner taps Give it again on their own device.
  const RH = () => { const s = S(); s.handbook = s.handbook || {}; const x = s.handbook[s.site] = s.handbook[s.site] || {}; x.rhythm = Array.isArray(x.rhythm) ? x.rhythm : []; return x; };
  const teamAll = () => (((S().shifts || {}).team || {})[S().site] || []); // people who left too
  const DAYKEY = ['sun','mon','tue','wed','thu','fri','sat'];
  function givenOf(id){
    const d = ST(); let g = d.givenTo[id];
    if (!g && d.off[id] && isOwner()){ // given before fixw41: the copy is all there was, so it becomes the record
      const r = RH().rhythm.find(x => x.duty === id && x.who), p = r && teamAll().find(q => A.samePerson(q.n, r.who));
      if (r){ g = d.givenTo[id] = {id:p ? p.id : '', name:r.who, at:r.at || '', rid:r.id, day:r.day}; A.save(); } }
    return g || null;
  }
  // {g, p, r, n (first name), why: '' ok | 'gone' | 'left' | 'nologin' | 'nocopy' | 'changed'}, or null if not given
  function giveState(id){
    const g = givenOf(id); if (!g) return null;
    const p = teamAll().find(q => (g.id ? q.id === g.id : A.samePerson(q.n, g.name))), r = RH().rhythm.find(x => x.duty === id), SH = window.SSShifts;
    const why = !p ? 'gone' : p.left || (p.leaving && p.leaving < today()) ? 'left' : SH && SH.noWayIn && SH.noWayIn(p) ? 'nologin'
      : !r ? 'nocopy' : r.id !== g.rid || r.day !== g.day || !r.who || !A.samePerson(r.who, p.n) ? 'changed' : '';
    return {g, p, r, n:String((p || g).n || g.name).replace(' (sample)','').split(' ')[0], why};
  }
  const giveBad = id => { const st = ST().givenTo[id] || ST().off[id] ? giveState(id) : null; return !!(st && st.why); };
  const giveSay = (st, t) => ({gone:st.n+' is no longer on the team, so nobody does "'+t+'".', left:st.n+' has left, so nobody does "'+t+'".',
    nologin:st.n+' can\'t sign in or clock in, so "'+t+'" doesn\'t reach them.', nocopy:st.n+'\'s copy of "'+t+'" is gone. Someone removed it from the weekly list.',
    changed:st.n+'\'s copy of "'+t+'" was changed (its day or who).'})[st.why];
  function giveTo(x, d, p){
    const wd = d.day[x.id] != null ? +d.day[x.id] : (x.due || {}).wd, daily = x.every === 'day', hb = RH(), at = new Date().toISOString(), rid = A.uid(), day = daily ? 'daily' : DAYKEY[wd];
    hb.rhythm = hb.rhythm.filter(r => r.duty !== x.id).concat({id:rid, t:x.t, href:x.href || '', day, who:p.n, duty:x.id, at});
    d.givenTo[x.id] = {id:p.id, name:p.n, at, rid, day}; d.off[x.id] = true; A.save();
    toast('Given to '+p.n+'. It shows on their Today '+(daily ? 'every day' : 'on '+WD[wd]+'s')+'.'); A.route();
  }
  function takeBack(x, d){ const hb = RH(); hb.rhythm = hb.rhythm.filter(r => r.duty !== x.id); delete d.off[x.id]; delete d.givenTo[x.id]; A.save(); toast('Yours again: '+x.t); A.route(); }
  function giveBox(x, d, skip, label){
    if (!['day','week'].includes(x.every)) return null;
    const ppl = (A.teamNow ? A.teamNow() : []).filter(p => p.tier !== 'owner' && !p.left && !(skip && p.id === skip.id));
    if (!ppl.length) return null;
    return h('label',{class:'small givebox'}, (label || 'Give to')+' ', h('select',{'aria-label':(label || 'Give')+' '+x.t+' to',onchange:e => { const p = ppl.find(q => q.id === e.target.value); if (p) giveTo(x, d, p); }},
      h('option',{value:''},'Pick someone'), ppl.map(p => h('option',{value:p.id}, p.n))));
  }
  // what to do about a given duty nobody gets: Take it back (one tap), Give it again (owner's own device), Give to someone else
  function giveFix(x, d, st){
    const again = (st.why === 'nocopy' || st.why === 'changed') && st.p;
    return h('div',{class:'msg warn small givefix'}, h('p',null, giveSay(st, x.t), ' It\'s back on your list until you choose.'),
      h('div',{class:'row'}, h('button',{class:'btn sm',type:'button',onclick:() => takeBack(x, d)},'Take it back'),
        again ? A.clockShared && A.clockShared() ? h('span',{class:'muted'},'Give it again from your own phone.')
          : h('button',{class:'btn ghost sm',type:'button',onclick:() => giveTo(x, d, st.p)},'Give it again to '+st.n) : null,
        st.why === 'nologin' && A.VIEWS.team ? h('a',{class:'btn ghost sm',href:'#/team'},'Set a PIN for '+st.n) : null,
        giveBox(x, d, st.p, 'Give to someone else')));
  }
  const givenBad = () => all().map(x => ({x, st:giveState(x.id)})).filter(o => o.st && o.st.why);
  // Only copies that still reach someone (Could it run without you?). Off the owner's device the copies are all there is.
  A.dutiesGiven = () => RH().rhythm.filter(r => r.duty && r.who && (!isOwner() || !giveBad(r.duty)));
  function dutyCard(x, d){
    const gs = giveState(x.id), off = !!d.off[x.id] && !(gs && gs.why), gv = gs && {who:gs.n};
    const src = (x.src || []).map(k => DD.SRC[k]).filter(Boolean);
    const dayPick = x.every === 'week' ? h('label',{class:'small'}, 'Day ', h('select',{'aria-label':'Day of the week for '+x.t, onchange:e => { d.day[x.id] = +e.target.value; A.save(); A.route(); }},
        WD.map((w, i) => h('option',{value:i, selected:(d.day[x.id] != null ? +d.day[x.id] : x.due.wd) === i}, w))))
      : x.every === 'month' ? h('label',{class:'small'}, 'Day of the month ', h('select',{'aria-label':'Day of the month for '+x.t, onchange:e => { d.day[x.id] = e.target.value === 'last' ? 'last' : +e.target.value; A.save(); A.route(); }},
        [...Array.from({length:28}, (_, i) => i + 1), 'last'].map(n => h('option',{value:n, selected:String(d.day[x.id] != null ? d.day[x.id] : x.due.md) === String(n)}, n === 'last' ? 'Last day' : n))))
      : x.ownDate || x.every === 'years' || (x.custom && x.every === 'year') ? dateField(x) : null;
    const next = dueDates(x, today(), addDays(today(), 400))[0];
    return h('details',{class:'dtduty'+(off ? ' off' : '')},
      h('summary',null, h('span',null, areaOf(x.area)[1]+' ', h('b',null, x.t), gv ? h('span',{class:'small muted dtgiven'},' (given to '+gv.who+(gs.why ? ': needs you' : '')+')') : off ? h('span',{class:'small muted'},' (not mine)') : next ? h('span',{class:'small muted'},' · next '+when(next)) : null), lvChip(x)),
      gs && gs.why ? giveFix(x, d, gs) : null,
      x.why ? h('p',null, h('b',null,'Why: '), A.stateSay(x.why)) : null,
      h('p',{class:'small'}, h('b',null,'What the app does: '), x.auto || ''),
      x.next ? h('p',{class:'small'}, h('b',null,'Automate it: '), x.next) : null,
      (x.steps || []).length ? h('div',null, h('b',{class:'small'}, x.level === 'auto' ? 'If you ever do it by hand:' : 'By hand, for now:'), h('ol',{class:'small'}, x.steps.map(s => h('li',null,A.stateSay(s))))) : null,
      h('div',{class:'row dtacts'}, dayPick, go(x),
        gs && gs.why ? null : gv ? h('button',{class:'btn quiet sm',type:'button',onclick:() => takeBack(x, d)}, 'Take it back from '+gv.who)
          : h('button',{class:'btn quiet sm',type:'button',onclick:() => { if (off) delete d.off[x.id]; else d.off[x.id] = true; A.save(); A.route(); }}, off ? 'Turn back on' : 'Not mine'),
        gv || off ? null : giveBox(x, d),
        x.custom ? h('button',{class:'btn quiet sm',type:'button',onclick:() => { if (!confirm('Delete your duty "'+x.t+'"?')) return; d.mine = d.mine.filter(m => m.id !== x.id); A.save(); A.route(); }},'Delete') : null),
      src.length ? h('div',{class:'small muted'}, 'Sources, checked '+A.fmtDate(DD.CHECKED)+':', h('ul',{class:'dtsrc'}, src.map(s => h('li',null, h('a',{href:s.u,target:'_blank',rel:'noopener noreferrer'}, s.t))))) : null);
  }
  function addOwn(){
    const t = h('input',{type:'text',name:'t',required:true,maxlength:'120',placeholder:'Water the plants, check the basement sump…','aria-label':'Your duty'});
    const ev = h('select',{name:'e','aria-label':'How often'}, ['week','month','year'].map(k => h('option',{value:k}, DD.EVERY[k])));
    const steps = h('textarea',{name:'s',rows:'2',placeholder:'Steps, one per line (optional)','aria-label':'Steps'});
    const f = h('form',{class:'dtown'}, t, h('div',{class:'row'}, ev, h('button',{class:'btn sm',type:'submit'},'Add my duty')), steps);
    f.addEventListener('submit', e => { e.preventDefault(); const x = {id:'my-'+A.uid(), t:t.value.trim(), every:ev.value, steps:steps.value, wd:1, md:1};
      if (!x.t) return; if (x.every === 'year') ST().dates[x.id] = addDays(today(), 30); ST().mine.push(x); A.save(); toast('Added. It comes back '+DD.EVERY[x.every].toLowerCase()+'.'); A.route(); });
    return h('section',{class:'card','aria-label':'Add your own duty'}, h('h2',null,'Add your own recurring duty'), h('p',{class:'small muted'}, 'For anything that comes back on a schedule and isn\'t listed. It joins the agenda and stacks up if missed, like the others.'), f);
  }

  // Wave 10 (zv334 #3): the due-day question follows the saved state; a day only where read on the state's own site
  function dayQuestion(){
    const ts = A.taxState ? A.taxState() : {}, x = A.stateTaxHelp ? A.stateTaxHelp(ts.code) : {}, q = 'What day of the next month is your sales tax due?';
    if (ts.wi) return q + ' (Wisconsin: the last day, or the 20th if the state calls you an early monthly filer. From its tax site, checked ' + x.dueChecked + '.)';
    if (x.due) return q + ' (' + x.label + ': the ' + (x.due === 'last' ? 'last day' : nth1(x.due)) + ', from its tax site, checked ' + x.dueChecked + '.)';
    return q + ' (Confirm it with ' + (ts.picked ? x.label || ts.label : 'your state') + '\'s tax department.)';
  }
  const nth1 = d => d + (['', 'st', 'nd', 'rd'][+d % 100 > 10 && +d % 100 < 14 ? 0 : +d % 10] || 'th');
  // Roadmap step 2 (a01): any day of the month, not just the four listed (Ohio: the 23rd). A day picked here or read
  // from the state's site shows as its own button.
  function dayOpts(opts, cur){
    const o = opts.slice();
    if (cur && cur !== 'last' && !o.some(x => String(x[0]) === String(cur))) o.splice(o.length - 1, 0, [String(cur), 'The ' + nth1(cur)]);
    return o;
  }
  function otherDay(a){
    const inp = h('input',{type:'number',min:'1',max:'31',step:'1',inputmode:'numeric','aria-label':'Another day of the month',style:'width:4.5rem'});
    return h('p',{class:'small row'}, 'Another day: ', inp, ' ', h('button',{class:'btn sm',type:'button',onclick:() => {
      const n = Math.round(+inp.value); if (!(n >= 1 && n <= 31)) return toast('Type a day from 1 to 31.');
      a.salesDay = n === 31 ? 'last' : String(n); A.save(); toast('Saved: the ' + (n === 31 ? 'last day' : nth1(n)) + '.'); A.route(); }}, 'Save'));
  }
  function answersView(v){
    const a = ST().a, c = ctx();
    v.append(h('p',{class:'small muted'}, 'These decide which duties show and their dates. The app guesses from your other screens until you answer.'));
    DD.QUESTIONS.forEach(([k, q, opts]) => {
      if (k === 'llcMonth' && (!c.llc || c.wi === false)) return; if (k === 'owners' && !c.llc) return; if ((k === 'salesTax' || k === 'salesDay' || k === 'shopifyFiles') && (!c.sells || c.noTax)) return;
      // Wave 10 (zv334 #5): an answer the owner never gave shows as a guess to confirm, not as their answer
      const guess = a[k] == null;
      const cur = a[k] != null ? a[k] : k === 'sells' ? (c.sells ? 'yes' : 'no') : k === 'rentals' ? (c.rentals ? 'yes' : 'no') : k === 'staff' ? (c.staff ? 'yes' : 'no') : k === 'building' ? (c.building ? 'yes' : 'no') : k === 'food' ? (c.food ? 'yes' : 'no') : k === 'cash' ? (c.cash ? 'yes' : 'no') : k === 'entity' ? (c.llc ? 'llc' : c.owner ? 'sole' : 'corp') : k === 'owners' ? 'one' : k === 'salesDay' ? c.salesDay : k === 'salesTax' ? c.salesTax : k === 'shopifyFiles' ? c.shopifyFiles : '';
      const ql = k === 'salesDay' ? dayQuestion() : q, gl = guess && cur !== '' && !(k === 'entity' && c.entityGuess) ? ((k === 'salesDay' ? dayOpts(opts, cur) : opts).find(o => String(o[0]) === String(cur)) || [])[1] : '';
      const note = k === 'entity' && c.entityGuess ? 'Not answered yet. Until you say, LLC and corporation dates are left out.'
        : gl ? (k === 'salesDay' ? 'From your state\'s tax site: ' : 'Guessed: ') + (k === 'staff' && cur === 'yes' && paidStaff() ? 'yes, ' + paidStaff() + (paidStaff() === 1 ? ' person' : ' people') + ' with pay rates' : gl) + '. Confirm it: tap your answer.' : '';
      v.append(h('div',{class:'card dtq'}, h('b',null, ql), note ? h('p',{class:'small dtguess'}, note) : null,
        h('div',{class:'seg',role:'group','aria-label':ql}, (k === 'salesDay' ? dayOpts(opts, cur) : k === 'salesTax' && A.salesFreqOk ? opts.filter(o => A.salesFreqOk(o[0]) || o[0] === a[k]) : opts).map(([val, l]) =>
        h('button',{type:'button','aria-pressed':String(!(guess && note) && String(cur) === String(val)),onclick:() => { a[k] = val; A.save(); A.route(); }}, l))),
        k === 'salesDay' ? otherDay(a) : null));
    });
  }

  function view(v){
    const sub = (location.hash.split('/')[2] || 'agenda');
    v.append(head('Owner · '+A.site().name, 'Owner duties', 'The standing list of what you keep doing to run the business, the building and the taxes, plus your own to-dos. Missed ones stay until done.'));
    if (!isOwner()){ v.append(A.needLevel('owner', 'Owner duties')); return; }
    v.append(tabs(sub));
    // fixw40 (r06): going away starts here too
    if (A.VIEWS.away && A.viewOn('away')) v.append(h('p',{class:'small goinglink'}, 'Going away? Give daily and weekly jobs to someone under All duties, then ', h('a',{href:'#/away/going'},'pick who\'s in charge ›')));
    // fixw41: a given duty nobody gets leads the screen, on every tab
    const bad = givenBad(); if (bad.length) v.append(h('section',{class:'card givebad','aria-label':'Given jobs that need you'}, h('h2',null,'Given jobs that need you'), bad.map(o => giveFix(o.x, ST(), o.st))));
    if (sub === 'all') allView(v); else if (sub === 'answers') answersView(v); else agendaView(v);
  }

  // ---------- for Everything at a glance (owner only): missed, today and this week ----------
  function forGlance(){
    if (!isOwner() || !A.viewOn('duties')) return [];
    const t0 = today(), out = [];
    const miss = {};
    agenda().filter(r => r.st.st === 'open' && r.kind !== 'later' && r.x.id !== 'glance').forEach(r => {
      if (r.kind === 'missed'){ const m = miss[r.x.id] = miss[r.x.id] || {x:r.x, n:0, first:r.due}; m.n += r.dues ? r.dues.length : 1; return; }
      if (r.x.every !== 'day') out.push({kind:'do', due:r.due, from:'Owner duties', href:'#/duties', t:r.x.t}); });
    // missed ones as one line, so they don't crowd out a vendor's cancel date; the duties screen has them all
    const ms = Object.values(miss).sort((a, b) => a.first.localeCompare(b.first)), n = ms.reduce((s, m) => s + m.n, 0);
    if (n) out.push({kind:'problem', due:'', from:'Owner duties', href:'#/duties', t:'Missed: '+n+' owner dut'+(n > 1 ? 'ies' : 'y'),
      sub:ms.slice(0, 3).map(m => m.x.t+(m.n > 1 ? ' ×'+m.n : '')).join(' · ')+(ms.length > 3 ? ' · and '+(ms.length - 3)+' more' : '')});
    TD().filter(x => !x.done && x.due && x.due <= addDays(t0, 7)).forEach(x => out.push({kind:x.due < t0 ? 'problem' : 'do', due:x.due < t0 ? '' : x.due, from:'My to-dos', href:'#/duties', t:x.t}));
    return out;
  }
  function saw(what){ const d = ST(), t = today(), l = d.seen[what] = d.seen[what] || []; if (l.includes(t)) return; l.push(t); d.seen[what] = l.slice(-14); A.save(); }

  // fixw41: Needs you (owner): a given duty that no longer reaches anyone
  // Jan 1 2027 (round 3): on Feb 1, Today left out Form 941, Form 940 and the W-2s due that day, the sales tax return a week
  // late and January's 1040-ES, all listed here. Filings with a date set by law, due today or up to 30 days late, get one
  // line each way, with a date badge. One that Money or Payroll already puts on Today isn't said twice.
  const FILINGS = ['estfed','estwi','salestax','salestaxother','f941','necs','w2','f940','return','f1065','f1120s','llc','trh','food'];
  const SHORT = {estfed:'federal estimated tax (1040-ES)', estwi:'Wisconsin estimated tax (1-ES)', salestax:'sales tax return', salestaxother:'sales tax return', f941:'Form 941 and the state unemployment report',
    necs:'1099-NEC forms, if you paid anyone that much', w2:'W-2s', f940:'Form 940', return:'income tax return', f1065:'Form 1065', f1120s:'Form 1120-S', llc:'LLC annual report', trh:'rooming house license', food:'food license'};
  function filingNeeds(){
    if (!isOwner() || !A.viewOn('duties')) return [];
    const t0 = today(), said = [A.salesTaxNeeds, A.books && A.books.taxNeeds, A.payroll && A.payroll.taxNeeds].flatMap(f => { try { return f ? f() : []; } catch(e){ return []; } }).filter(x => x && x.dueOn && x.dueOn <= t0);
    const has = (re, due) => said.some(x => re.test(x.t) && (!due || x.dueOn === due));
    const dup = r => /^salestax/.test(r.x.id) ? has(/sales tax/i) : r.x.id === 'estfed' || r.x.id === 'estwi' ? has(/^(estimated|income) tax|^pay about/i) : r.x.id === 'f941' ? has(/Form 941/, r.due) : r.x.id === 'f940' ? has(/Form 940/, r.due) : false;
    const rows = agenda().filter(r => FILINGS.includes(r.x.id) && r.st.st === 'open' && r.due <= t0 && r.due >= addDays(t0, -30) && !dup(r));
    // which sales the return is for: "for December" (Money's own line is for the months since)
    const forMonth = r => /^salestax/.test(r.x.id) && salesFreq() === 'month' ? ' for '+new Date(addDays(r.due.slice(0,8)+'01', -1)+'T12:00:00').toLocaleString('en-US', {month:'long'}) : '';
    const one = (l, pre, day) => !l.length ? [] : [{t:pre+l.map(r => SHORT[r.x.id]+forMonth(r)+(day ? ' ('+A.fmtDate(r.due).replace(/, \d{4}$/, '')+')' : '')).join(', ')+'. Did it, or your payroll service did? Tick it ›', href:'#/duties', area:'home', hiddenOk:true, duty:true, dueOn:l[0].due}];
    return one(rows.filter(r => r.due < t0), 'Past due, not ticked: ', true).concat(one(rows.filter(r => r.due === t0), 'Due today: ', false));
  }
  if (window.SSAreas && SSAreas.needs) SSAreas.needs.push(filingNeeds);
  if (window.SSAreas && SSAreas.needs) SSAreas.needs.push(() => { if (!isOwner() || !A.viewOn('duties')) return [];
    return givenBad().map(o => ({t:giveSay(o.st, o.x.t), href:'#/duties', hiddenOk:true, area:'home'})); });
  A.register({id:'duties', name:'Owner duties', what:'Owner only. The standing checklist of everything the owner keeps doing (daily to yearly: deposits, receipts, bills, estimated and sales tax, licenses, rentals), with missed ones stacked until done, what ticks itself, what it would take to automate each, and the owner\'s own to-dos.', tiers:['owner'],
    views:{duties:{t:'Owner duties', ic:'📋', render:view, area:'home', group:'Start here', min:'owner'}}});
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('duties')) t.modules.push('duties'); });
  if (A.addScreenTips) A.addScreenTips({duties:'Missed ones stay until you do or skip them. All duties says how to automate each one.'});
  window.SSDuties = {ctx, duties, dueDates, agenda, stateOf, mark, setupNeeded, addTodo, importTodos, forGlance, saw, bizDay, holidays, DETECT};
})();
