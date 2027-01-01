// Expert mode ("I know my way (Expert: less help)"), p2 (bot p07, a 15-year bookstore manager). Christian's rule:
// every role has New and Expert; Expert hides the hand-holding but keeps the "?" help wherever an expert could get stuck.
// Only for someone who picked Expert (A.expertOn, ramp.js), never for "not chosen yet".
//   1. Tucked help: anything marked class "teach" (how-to lines, timing notes, Learn links, tips) hides behind a small
//      "?" next to where it was. A "teach" line in the title block (a long intro) and the "🎓 Learn this" line open with
//      the title's "?" instead. Intros are marked one by one: many carry facts (an event's time and place).
//      Warnings, numbers, errors and due dates are never marked.
//   2. Pin to Today: a small Pin on each tile puts it in "Your shortcuts" on Today (per person, ramp.pins).
//   3. Keys on a computer: g t Today, g p People, g s Stock, g m Money, g g Grow, g l Learn, r Receiving, n a new shift
//      (on Schedule), / Ask, ? the list. Never while typing in a box,
//      and never on a shared tablet.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, toast} = A;
  const on = () => !!(A.expertOn && A.expertOn());
  const shared = () => !!((A.clockShared && A.clockShared()) || (A.whoNow && A.whoNow()));

  // ---------- 1. tucked help ----------
  const TITLE = '.view > .head > .teach, .lt-mini';
  function fold(root){
    if (!on() || !root || !root.querySelectorAll) return;
    const hasQ = !!document.querySelector('#main .helpq');
    (hasQ ? [...root.querySelectorAll(TITLE)] : []).concat(root.matches && root.matches(TITLE) && hasQ ? [root] : []).forEach(el => {
      if (el.classList.contains('teachdone') || el.closest('.helpbox')) return;
      el.classList.add('teach', 'teachdone'); el.dataset.teach = 'title'; el.hidden = true; });
    [...root.querySelectorAll('.teach:not(.teachdone)')].concat(root.matches && root.matches('.teach:not(.teachdone)') ? [root] : []).forEach(el => {
      el.classList.add('teachdone'); el.hidden = true;
      // a run of tucked lines shares one "?"
      const prev = el.previousElementSibling;
      if (prev && prev.classList.contains('teachdone') && prev._teachQ){ prev._teachQ._els.push(el); el._teachQ = prev._teachQ; return; }
      const q = h('button',{class:'teachq',type:'button','aria-expanded':'false','aria-label':'Show the help here',title:'Show the help here',onclick:() => {
        const open = q.getAttribute('aria-expanded') !== 'true'; q.setAttribute('aria-expanded', String(open)); q._els.forEach(x => { x.hidden = !open; }); }}, h('span',{'aria-hidden':'true'},'?'));
      q._els = [el]; el._teachQ = q;
      // a tucked block after a line of text gets its "?" at the end of that line ("Getting orders in ?"), not on a line of its own
      const inline = el.tagName === 'SPAN' || el.tagName === 'A';
      if (!inline && prev && /^(P|H2|H3|B|LABEL)$/.test(prev.tagName) && !prev.hidden && !prev.querySelector('input,select,textarea,button')) prev.append(' ', q); else el.before(q); });
  }
  A.teachFold = fold;
  // Screens draw first and add parts a moment later (a sync, a Shopify number): every new part is checked as it lands.
  const main = document.getElementById('main');
  if (main) new MutationObserver(ms => { if (!on()) return; ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) fold(n); })); }).observe(main, {childList:true, subtree:true});
  // a tile or line marked in code: A.teach(el) is the same as class "teach"
  A.teach = el => { if (el && el.classList) el.classList.add('teach'); return el; };

  // ---------- 2. Pin to Today ----------
  const title = k => (A.VIEWS[k] || {}).t || k;
  const canOpen = k => !!A.VIEWS[k] && (A.listed(k) || A.viewOn(k));
  A.pinTile = (k, a) => {
    if (!on() || !A.myPins) return a;
    const say = p => [p ? '📌' : 'Pin', (p ? 'Unpin ' : 'Pin ') + title(k) + (p ? ' from Today' : ' to Today')];
    const b = h('button',{class:'tilepin',type:'button'});
    const show = () => { const p = A.myPins().includes(k), s = say(p); b.textContent = s[0]; b.setAttribute('aria-label', s[1]); b.title = s[1]; b.setAttribute('aria-pressed', String(p)); b.classList.toggle('on', p); };
    b.onclick = () => { const L = A.myPins(), p = L.includes(k);
      A.setPins(p ? L.filter(x => x !== k) : L.concat(k)); show();
      toast(p ? 'Unpinned: ' + title(k) + '.' : 'Pinned to Today: ' + title(k) + '.');
      const row = document.querySelector('#main .pinrow'); if (row && location.hash.replace(/^#\/?/, '').split('/')[0] === 'home') A.route(); };
    show();
    return h('div',{class:'tilewrap'}, a, b);
  };
  A.pinRow = () => {
    if (!on() || !A.myPins) return null;
    const L = A.myPins().filter(canOpen); if (!L.length) return null;
    return h('section',{class:'areagroup pinrow','aria-label':'Your shortcuts'}, h('h2',null,'Your shortcuts', fine() && !shared() ? h('span',{class:'small muted pinrowkeys'},' · Keys: press ?') : null),
      h('div',{class:'grid g3 tiles'}, L.map(k => A.pinTile(k, h('a',{class:'tile',href:'#/' + k}, h('span',{class:'ic','aria-hidden':'true'}, A.VIEWS[k].ic), h('b',null, title(k)))))));
  };

  // ---------- 3. keys on a computer ----------
  const fine = () => { try { return matchMedia('(pointer: fine)').matches; } catch(e){ return false; } };
  const GO = {t:['#/home','Today'], p:['#/people','People'], s:['#/stock','Stock'], m:['#/money','Money'], g:['#/grow','Grow'], l:['#/learn','Learn']};
  const can = id => A.VIEWS[id] && (!A.viewOn || A.viewOn(id));
  // fixp3 (p07): n opens Add a shift on the first day still to come (Schedule only)
  const newShift = () => { const b = document.querySelector('#main .addonday'); if (b){ b.click(); return; }
    const f = document.querySelector('#main input[name=start]'); if (f){ f.closest('form').scrollIntoView({block:'start'}); f.focus(); } };
  let gAt = 0, panel = null;
  const closeKeys = () => { if (panel){ panel.remove(); panel = null; } };
  function showKeys(){
    if (panel && panel.isConnected) return closeKeys();
    const v = document.querySelector('#main .view'); if (!v) return;
    panel = h('section',{class:'card keyhelp',role:'note','aria-label':'Keys'}, h('h2',null,'Keys (Expert)'),
      h('ul',{class:'small'}, Object.keys(GO).map(k => h('li',null, h('kbd',null,'g'), ' ', h('kbd',null,k), ' ' + GO[k][1])),
        can('receiving') ? h('li',null, h('kbd',null,'r'), ' Receiving') : null, can('schedule') ? h('li',null, h('kbd',null,'n'), ' New shift (on Schedule)') : null,
        h('li',null, h('kbd',null,'/'), ' Ask the app'), h('li',null, h('kbd',null,'?'), ' Show or hide this list')),
      h('p',{class:'small muted'},'Keys never fire while you type in a box.'),
      h('button',{class:'btn quiet sm',type:'button',onclick:closeKeys},'Close'));
    const hd = v.querySelector('.head'); if (hd) hd.after(panel); else v.prepend(panel);
  }
  window.addEventListener('hashchange', () => { panel = null; gAt = 0; });
  document.addEventListener('keydown', e => {
    if (!on() || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || shared() || !fine()) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || (t.closest && t.closest('dialog, [role=dialog]')))) return;
    const k = e.key;
    if (gAt && Date.now() - gAt < 1500 && GO[k]){ gAt = 0; e.preventDefault(); location.hash = GO[k][0]; return; }
    gAt = k === 'g' ? Date.now() : 0; if (gAt) return;
    if (k === 'r' && can('receiving')){ e.preventDefault(); location.hash = '#/receiving'; return; }
    if (k === 'n' && /^#\/schedule\b/.test(location.hash)){ e.preventDefault(); newShift(); return; }
    if (k === '/'){ e.preventDefault(); const i = document.querySelector('#main .askline input'); if (i) i.focus(); else if (window.SSJune && SSJune.openSheet) SSJune.openSheet(null); return; }
    if (k === '?'){ e.preventDefault(); showKeys(); return; }
    if (k === 'Escape' && panel) closeKeys();
  });
})();
