// Story mode for the game look (Dec 20 2026). Christian: "everything we set up and populate should affect the game and
// change the dialogue." The AI council (ChatGPT, Gemini, Claude; docs/STORY-MODE.md) agreed on a thin story layer:
//   facts   small pure functions over the store's real records. A fact that can't be known yet is UNKNOWN (null),
//           never false or zero, and a scene that needs it simply waits.
//   scenes  plain data in story-data.js. "when" names a fact; choices only open the real screen (nothing is changed here).
//   engine  picks at most one scene: not seen before, owner only, not on a shared counter device, and calm pacing
//           (one unprompted scene a day; a scene about something you just did may add up to 3 a day).
//   log     what was shown, chosen or dismissed, on this device (S.story.log). The chapter is worked out from the log.
// Turning the game look on in a store that already has history shows ONE catch-up scene and files the rest as caught up,
// so nobody gets a pile of scenes at once. "Game, story off" in the Look menu keeps the painted look with no scenes.
(function(root){
  'use strict';
  const DATA = (typeof module !== 'undefined' && module.exports) ? require('./story-data.js') : root.SSStoryData;
  const DAY = 86400000;
  const isoDay = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };

  // ---------- facts: real records in, a value or null (unknown) out ----------
  // ctx: {site, now, openLen (steps on the opening list), quickHidden ("I'm already set up" on this device)}
  const FACTS = {
    // Quick start finished, or the owner said "I'm already set up".
    'setup.done': (s, c) => { const q = ((s.setup || {})[c.site] || {}).quick; return !!((q && q.done) || c.quickHidden); },
    // Mornings in the last 14 days with every opening step ticked. A count, not a streak. Unknown with no opening list.
    'checklist.open_done_days': (s, c) => {
      const x = s.shifts; if (!x || x.v !== 1 || !x.checks || !(c.openLen > 0)) return null;
      let n = 0;
      for (let i = 0; i < 14; i++){
        const done = x.checks[c.site + ':' + isoDay(c.now - i * DAY)] || {};
        let all = true; for (let k = 0; k < c.openLen; k++) if (!done['open' + k]){ all = false; break; }
        if (all) n++;
      }
      return n;
    },
    // Paid customer special orders, from both places the app keeps them (Customers and Order a book).
    'orders.paid_count': (s, c) => paidOrders(s, c.site).length
  };
  function paidOrders(s, site){
    const out = [];
    const cust = (((s.people || {}).customers || {})[site]) || [];
    cust.forEach(p => (p.orders || []).forEach(o => { if ((+o.paid || 0) > 0) out.push({at:o.at || '', where:'customers'}); }));
    const wants = ((s.wants || {}).list) || [];
    wants.forEach(x => { if (x.site === site && x.paid && x.status !== 'declined' && !x.cancelledAt) out.push({at:x.paidAt || x.at || '', where:'wantbook'}); });
    return out.sort((a, b) => String(a.at).localeCompare(String(b.at)));
  }
  function facts(s, c){ const out = {}; for (const k in FACTS){ let v = null; try { v = FACTS[k](s || {}, c); } catch(e){ v = null; } out[k] = v === undefined ? null : v; } return out; }

  // ---------- conditions: unknown never fires ----------
  function holds(w, f, seen){
    if (!w) return false;
    if (w.seen) return w.seen.every(id => seen.has(id));
    const v = f[w.fact]; if (v === null || v === undefined) return false;
    if ('eq' in w) return v === w.eq;
    if ('gte' in w) return typeof v === 'number' && v >= w.gte;
    return false;
  }

  // ---------- engine ----------
  // ctx: {tier, shared, quiet, now}. Returns {scene, backfill:[ids]} or null.
  function pick(f, log, ctx, scenes){
    scenes = scenes || DATA.scenes; log = log || [];
    if (ctx.quiet || ctx.shared || ctx.tier !== 'owner') return null;
    const seen = new Set(log.map(e => e.id));
    const ready = scenes.filter(sc => sc.audience === 'owner' && !seen.has(sc.id) && holds(sc.when, f, seen))
      .sort((a, b) => b.priority - a.priority || a.order - b.order);
    if (!ready.length) return null;
    // First time on a store with history: one catch-up scene, the rest filed as caught up.
    if (!log.length) return {scene:ready[0], backfill:ready.slice(1).map(sc => sc.id)};
    const today = isoDay(ctx.now), shownToday = log.filter(e => e.st === 'shown' && e.day === today).length;
    if (shownToday >= 3) return null;
    const sc = shownToday >= 1 ? ready.find(x => x.priority >= 90) : ready[0];
    return sc ? {scene:sc, backfill:[]} : null;
  }
  // The chapter you're in: the first one with a scene not yet seen or caught up.
  function chapterOf(log){ const seen = new Set((log || []).map(e => e.id));
    const open = DATA.chapters.find(ch => DATA.scenes.some(sc => sc.chapter === ch.id && !seen.has(sc.id)));
    return open ? open.id : DATA.chapters[DATA.chapters.length - 1].id + 1; }
  const fill = (t, v) => String(t).replace(/\{store\}/g, v.store || 'The store');

  const api = {FACTS, facts, holds, pick, chapterOf, paidOrders, fill, isoDay};
  if (typeof module !== 'undefined' && module.exports){ module.exports = api; return; }
  root.SSStory = api;

  // ---------- in the app ----------
  const A = root.SSApp; if (!A) return;
  const {h, emote} = A;
  const S = () => A.state();
  const LOOK = 'ss.look';
  const look = () => { try { return localStorage.getItem(LOOK) || 'plain'; } catch(e){ return 'plain'; } };
  const ST = () => { const s = S(); s.story = s.story || {log:[]}; s.story.log = s.story.log || []; return s.story; };
  const quickHidden = () => { try { return localStorage.getItem('stube-quickstart-hidden') === S().site; } catch(e){ return false; } };
  function ctxNow(){
    const now = Date.now(), openLen = A.checklistLen ? A.checklistLen('open') : 0;
    return {site:S().site, now, openLen, quickHidden:quickHidden(), tier:S().tier, shared:!!(A.sharedDevice && A.sharedDevice()), quiet:look() !== 'game'};
  }
  function note(id, st, extra){ ST().log.push(Object.assign({id, st, at:new Date().toISOString(), day:isoDay(Date.now())}, extra || {})); A.save(true); }

  let box = null, busy = false;
  function close(){ if (box){ box.remove(); box = null; } document.removeEventListener('keydown', keys); busy = false; }
  let keyHandler = null;
  function keys(e){ if (keyHandler) keyHandler(e); }

  function where(go){
    if (go !== '@order') return go;
    const p = paidOrders(S(), S().site); return p.length ? p[0].where : 'wantbook';
  }
  function play(sc){
    busy = true; let i = 0;
    const vars = {store:A.site().name};
    box = h('section',{class:'gstory', role:'dialog', 'aria-modal':'false', 'aria-label':'Story: ' + sc.t});
    const face = h('div',{class:'gsface'}), who = h('span',{class:'gswho'}), line = h('p',{class:'gsline','aria-live':'polite'}), act = h('div',{class:'gsact'});
    const title = h('span',{class:'gstitle'}, 'Chapter ' + sc.chapter + ' · ' + sc.t);
    box.append(title, face, h('div',{class:'gsbody'}, who, line, act));
    const NAMES = {walt:'Walt', sam:'Sam', june:'June', margot:'Margot', augustus:'Augustus', roscoe:'Roscoe'};
    function choose(c){ note(sc.id, c.go ? 'chose' : 'dismissed', c.go ? {go:c.label} : null); close(); if (c.go) A.go(where(c.go)); }
    function show(){
      const L = sc.lines[i];
      face.textContent = ''; face.append(emote(L.who, L.mood, 96));
      who.textContent = NAMES[L.who] || L.who; line.textContent = fill(L.text, vars); act.textContent = '';
      if (i < sc.lines.length - 1){
        const next = h('button',{class:'btn sm',type:'button',onclick:() => { i++; show(); }}, 'Next ▸');
        act.append(next, h('button',{class:'linkbtn',type:'button',onclick:() => choose({go:null})}, 'Skip'));
        keyHandler = e => { if (e.key === 'Escape') choose({go:null}); else if ((e.key === 'Enter' || e.key === ' ') && document.activeElement === next){ /* the button handles it */ } };
        next.focus({preventScroll:true});
      } else {
        const ol = h('ol',{class:'gschoices'}, sc.choices.map((c, k) => h('li',null, h('button',{class:k === 0 ? 'btn sm' : 'btn ghost sm',type:'button',onclick:() => choose(c)}, (k + 1) + '. ' + c.label))));
        act.append(ol);
        keyHandler = e => { const n = +e.key; if (n >= 1 && n <= sc.choices.length){ e.preventDefault(); choose(sc.choices[n - 1]); } else if (e.key === 'Escape') choose({go:null}); };
        const first = ol.querySelector('button'); if (first) first.focus({preventScroll:true});
      }
    }
    document.addEventListener('keydown', keys);
    document.body.append(box); show();
  }

  function check(){
    if (busy || !root.SSGame || !root.SSGame.on() || ($('app') && $('app').hidden)) return;
    const c = ctxNow(), st = ST();
    const r = pick(facts(S(), c), st.log, c); if (!r) return;
    r.backfill.forEach(id => note(id, 'caughtup'));
    note(r.scene.id, 'shown');
    play(r.scene);
  }
  function $(id){ return document.getElementById(id); }
  let t = null; const soon = () => { clearTimeout(t); t = setTimeout(check, 700); };
  function start(){
    const main = $('main'); if (main && root.MutationObserver) new MutationObserver(soon).observe(main, {childList:true});
    root.addEventListener('hashchange', soon); soon();
  }
  root.SSStory.check = check;
  root.SSStory.reset = () => { ST().log = []; A.save(true); }; // for testing on a device
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : this);
