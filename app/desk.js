// Desk station (#/desk). Christian, Dec 20 2026: "two designs, one that is all within a tablet and one that is a remote
// station for the desktop ... most of the front desk people would be communicating through that", and "some businesses
// ... are just phones and tablets". So: the counter iPad asks with the "Send to desk" button in Shopify POS; this screen
// is where the owner or a manager answers, on any computer (two at once is fine: the first answer wins) or on a phone.
// The answer shows on the iPad with what to do next. The same screen also puts the things only the desk can fix on top:
// paid-but-not-ordered alarms, customer orders waiting for an OK, and this morning's "Ready to open?" check.
// Heavy work (sourcing, margins, Shopify reads) runs on the server and here, never on the counter iPad.
// Data: shared area 'posdesk' = {list:[ask], names:{posStaffId:name}} (rules in wantbook.js: deskAsk/deskAnswer/deskBoard).
// Legal notes: docs/DESK-STATION-LEGAL.md (first names only, nothing recorded, kept 90 days, paid time off the clock).
(function(){
  'use strict';
  const A = window.SSApp; if (!A) return;
  const WB = window.SSWantBook; if (!WB) return;
  const {h, head, toast} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const FAST = 5000; // while this screen is open, pick up new questions every 5 seconds

  function D(){ const s = S(); if (!s.posdesk || typeof s.posdesk !== 'object') s.posdesk = {list:[], names:{}}; const d = s.posdesk;
    if (!Array.isArray(d.list)) d.list = []; if (!d.names || typeof d.names !== 'object') d.names = {}; return d; }
  const wants = () => { const s = S(); return (s.wants && Array.isArray(s.wants.list) ? s.wants.list : []).filter(x => x && (!x.site || x.site === s.site)); };
  const loSet = () => { const s = S(); return ((s.listorders || {})[s.site] || {}).set || {}; };
  const lastOpen = () => { const o = S().posopen; return o && Array.isArray(o.list) ? o.list[0] : null; };
  const ago = m => m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.floor(m / 60) + ' h ago';
  const money = n => n == null || isNaN(n) ? '' : '$' + (+n).toFixed(2);
  const phoneOf = c => { const d = String(c || '').replace(/\D/g, ''); return d.length === 10 ? d : d.length === 11 && d[0] === '1' ? d.slice(1) : ''; };

  // off the clock? (hourly people are paid for answering from their phone; owners aren't on the clock)
  function offClock(){
    if (S().tier === 'owner') return false;
    const sh = S().shifts, me = A.me ? A.me() : '';
    const list = sh && sh.punches ? (sh.punches[S().site] || []) : [];
    return !list.some(p => p && !p.out && (p.who === me || p.email === me));
  }

  function answer(a, text){
    const d = D(), got = WB.deskAnswer(d, a.id, {text, by:(A.me && A.me()) || 'The desk'}, Date.now());
    if (!got){ const now = d.list.find(x => x.id === a.id); toast(now && now.status === 'answered' ? 'Already answered' + (now.by ? ' by ' + now.by : '') + ': ' + now.answer : 'That question is gone.'); A.route(); return; }
    A.save(); if (!A.demo && A.sync && A.sync.push) A.sync.push().catch(() => {});
    toast('Sent to the counter: ' + got.answer, {who:'june', mood:'happy'}); A.route();
  }

  function askCard(a){
    const box = h('div',{class:'card', style:'border:' + (a.late ? '3px solid #a3261b' : '2px solid #d9a21b')});
    const reply = h('input',{type:'text', placeholder:'Or type an answer', 'aria-label':'Your answer', maxlength:'300', style:'flex:1 1 180px;min-height:44px'});
    const sendTyped = () => { const t = reply.value.trim(); if (t) answer(a, t); };
    reply.addEventListener('keydown', e => { if (e.key === 'Enter') sendTyped(); });
    const naming = h('details',{class:'small'}, h('summary',null,'Who is this?'), (() => {
      const i = h('input',{type:'text', placeholder:'First name', 'aria-label':'Their first name', maxlength:'30'});
      return h('div',{class:'row'}, i, h('button',{class:'btn sm', type:'button', onclick:() => { const n = i.value.trim(); if (!n || !a.staff) return; D().names[a.staff] = n; A.save(); A.route(); }}, 'Save'));
    })());
    box.append(
      h('div',{class:'small', style:'font-weight:800;letter-spacing:.05em;color:' + (a.late ? '#a3261b' : '#7a5a00')}, (WB.DESK_KINDS[a.kind] || 'Question').toUpperCase() + ' · ' + a.who.toUpperCase() + ' · ' + ago(a.mins).toUpperCase()),
      h('p',{style:'font-size:1.15em;font-weight:700;margin:.35em 0'}, a.text),
      h('div',{class:'row', style:'flex-wrap:wrap;gap:8px'}, (WB.DESK_QUICK[a.kind] || WB.DESK_QUICK.other).map((t, i) =>
        h('button',{class:'btn' + (i ? ' ghost' : ''), type:'button', style:'min-height:44px', onclick:() => answer(a, t)}, t))),
      h('div',{class:'row', style:'flex-wrap:wrap;gap:8px;margin-top:8px'}, reply, h('button',{class:'btn ghost', type:'button', style:'min-height:44px', onclick:sendTyped}, 'Send')),
      ...(a.staff && !D().names[a.staff] ? [naming] : []));
    return box;
  }

  function alarmCards(){
    const b = WB.track(wants(), Date.now(), loSet());
    const hot = b.open.filter(r => r.alarms.length).slice(0, 6);
    const ok = b.open.filter(r => r.stage === 'request' && !r.alarms.length).slice(0, 6);
    const out = [];
    hot.forEach(r => {
      const x = r.x, red = r.alarms.some(a => a.level === 'red'), ph = phoneOf(x.contact);
      out.push(h('div',{class:'card', style:'border:' + (red ? '3px solid #a3261b' : '2px solid #d9a21b')},
        h('div',{class:'small', style:'font-weight:800;color:' + (red ? '#a3261b' : '#7a5a00')}, red ? 'NEEDS YOU NOW' : 'CHECK TODAY'),
        h('p',{style:'font-weight:700;margin:.3em 0'}, (x.title || x.text || 'Customer order') + (x.name ? ' · ' + x.name : '')),
        h('ul',{class:'small'}, r.alarms.map(a => h('li',null,a.t))),
        h('div',{class:'row', style:'flex-wrap:wrap;gap:8px'},
          r.stage === 'request' || r.stage === 'buying' ? h('button',{class:'btn', type:'button', style:'min-height:44px', onclick:() => { const ch = WB.move(x, 'ordered', new Date().toISOString()); if (ch){ Object.assign(x, ch); A.save(); toast('Marked ordered'); A.route(); } }}, 'Mark ordered') : null,
          h('a',{class:'btn ghost', href:'#/wantbook', style:'min-height:44px'}, 'Open it'),
          ph ? h('a',{class:'btn ghost', href:'sms:' + ph, style:'min-height:44px'}, 'Text ' + (x.name || 'them')) : null,
          ph ? h('a',{class:'btn ghost', href:'tel:' + ph, style:'min-height:44px'}, 'Call') : null)));
    });
    ok.forEach(r => { const x = r.x, p = x.pick || {};
      out.push(h('div',{class:'card', style:'border:2px solid #d9a21b'},
        h('div',{class:'small', style:'font-weight:800;color:#7a5a00'}, 'WAITING FOR YOUR OK'),
        h('p',{style:'font-weight:700;margin:.3em 0'}, (x.title || x.text) + (x.name ? ' for ' + x.name : '')),
        h('p',{class:'small'}, [p.t, p.cost != null ? 'cost ' + money(p.cost) : '', x.price ? 'charge ' + money(x.price) : '', p.margin != null ? Math.round(p.margin * 100) + '% margin' : '', p.at ? 'here ' + p.at : ''].filter(Boolean).join(' · ')),
        h('a',{class:'btn', href:'#/wantbook', style:'min-height:44px'}, 'Review and OK'))); });
    return {cards:out, red:b.red, waiting:ok.length};
  }

  let sig = '', timer = null;
  const stamp = () => JSON.stringify([D().list.map(a => a.id + a.status), (S().wants || {}).list ? S().wants.list.length : 0]);
  function watch(){
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      if (location.hash.indexOf('#/desk') !== 0){ clearInterval(timer); timer = null; return; }
      if (document.visibilityState !== 'visible' || A.demo || !A.sync || !A.sync.pull) return;
      A.sync.pull().then(() => {
        const now = stamp(); if (now === sig) return;
        const typing = document.activeElement && document.activeElement.tagName === 'INPUT' && document.activeElement.closest('#view, main');
        if (!typing) { A.keepTyped = true; A.route(); } // w29: keep what was typed in a box not in focus
      }).catch(() => {});
    }, FAST);
  }

  function render(v){
    v.append(head('Run the shift', 'Desk', 'Answer the counter, and fix what only you can fix. Works on a computer or your phone.'));
    if (!isMgr()){ v.append(h('p',{class:'card soft'}, 'The desk is for the owner and managers. At the counter, use the Send to desk button in Shopify POS.')); return; }
    const d = D(); WB.deskTidy(d, Date.now());
    const board = WB.deskBoard(d, Date.now()), al = alarmCards(), op = lastOpen();
    sig = stamp();
    const note = offClock() ? WB.deskWorkNote(true, false).replace('You\'re', 'If you\'re paid by the hour, you\'re') : '';
    v.append(h('div',{class:'card soft small', style:'display:flex;flex-wrap:wrap;gap:12px'},
      h('span',null, board.open.length ? '📨 ' + board.open.length + ' from the counter' + (board.late ? ' (' + board.late + ' waiting over ' + WB.DESK_LATE_MIN + ' min)' : '') : '📨 Nothing from the counter'),
      h('span',null, op ? 'Opening check ' + A.fmtDate(op.at.slice(0, 10)) + ': ' + ((b => b.length ? 'problem with ' + b.join(', ') : (n => n ? n + ' of 5 not checked' : 'all OK')(['internet','printer','scanner','reader','drawer'].filter(k => op[k] == null).length))(['internet','printer','scanner','reader','drawer'].filter(k => op[k] === false).map(k => k === 'reader' ? 'card reader' : k === 'drawer' ? 'cash drawer' : k))) : 'No opening check yet today'),
      h('span',null, al.red ? '🚨 ' + al.red + ' alarm' + (al.red === 1 ? '' : 's') : '')));
    if (note) v.append(h('p',{class:'card soft small'}, '⏱️ ' + note));
    const cols = h('div',{style:'display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;align-items:start'});
    const left = h('div',null, h('h2',null,'From the counter'));
    if (board.open.length) board.open.forEach(a => left.append(askCard(a)));
    else left.append(h('p',{class:'muted'}, 'No questions right now. When someone at the counter taps Send to desk in Shopify POS, it shows here within a few seconds.'));
    if (board.done.length) left.append(h('details',{class:'card soft'}, h('summary',null, 'Answered today (' + board.done.length + ')'),
      h('div',{class:'list'}, board.done.slice(0, 30).map(a => h('div',{class:'item small'}, a.text + ' → ' + a.answer + (a.by ? ' (' + a.by + ')' : ''))))));
    const right = h('div',null, h('h2',null,'Only you can fix'));
    if (al.cards.length) al.cards.forEach(c => right.append(c)); else right.append(h('p',{class:'muted'}, 'No customer orders need you.'));
    right.append(h('div',{class:'card soft'}, h('strong',null,'Desk tools'), h('div',{class:'list'},
      h('a',{class:'item', href:'#/wantbook'}, '⚡ Customer orders'), h('a',{class:'item', href:'#/stuckmap'}, '📍 Where people get stuck'),
      h('a',{class:'item', href:'#/posguide'}, '🧭 Guide me in Shopify POS'))));
    cols.append(left, right); v.append(cols);
    v.append(h('p',{class:'small muted'}, 'Questions and answers are kept ' + WB.DESK_KEEP_DAYS + ' days, then deleted. Phone numbers and emails typed at the counter are taken out before they get here. Two desks can be open at once: the first answer counts.'));
    watch();
  }

  A.register({id:'desk', name:'Desk station', what:'Where the owner or a manager answers questions from the counter (the Send to desk button in Shopify POS), on a computer or a phone, with alarms and customer orders that need an OK on the same screen.', tiers:['manager','owner'],
    views:{desk:{t:'Desk', ic:'🖥️', render, min:'manager', area:'home', group:'Run the shift'}}});
  if (A.addScreenTips) A.addScreenTips({desk:'Questions from the counter show up here within seconds. Tap an answer and it pops up on the iPad. Alarms and orders waiting for your OK are on the right (below on a phone).'});
  if (window.SSAreas && SSAreas.needs) SSAreas.needs.push(() => { if (!isMgr()) return []; const n = WB.deskBoard(D(), Date.now()).open.length;
    return n ? [{t:'📨 ' + n + ' question' + (n === 1 ? '' : 's') + ' from the counter', href:'#/desk', area:'home'}] : []; });
})();
