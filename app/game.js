// Game look (opt-in, Dec 2026). A switch in the top menu turns the app into a full-screen, visual-novel style game:
// the painted store sets fill the screen behind everything, the set follows the area you're in (counter for Today,
// back room for Stock, reading nook for People, Augustus's den for Money, Margot's office for Grow, Roscoe's office
// for rules and safety, the storefront at sign-in), the light follows the real time of day, and tips speak from a
// dialogue box with the guide's face. Off by default. Saved per device. Plain look and reduced motion always win.
(function(){
  'use strict';
  const KEY = 'ss.look';
  const $ = id => document.getElementById(id);
  const on = () => { try { return localStorage.getItem(KEY) === 'game'; } catch(e){ return false; } };

  // Which painted set sits behind each area. Every set is a locked set from art/sets (same room, same shelves).
  const SET_OF_AREA = {home:'shop-C', stock:'shop-D', people:'shop-B', money:'den-A', grow:'margot-A', settings:'shop-A'};
  // Screens about rules, safety and the law play in Roscoe's office whatever area they sit in.
  const ROSCOE = ['safety','access','hr','hrfile','hire','hirecand','papers','logins','legal'];

  function setFor(){
    if ($('app') && $('app').hidden) return 'shop-E';             // sign-in: out front of the store
    const m = (location.hash || '').match(/^#\/([a-z]+)/), v = m ? m[1] : 'home';
    if (ROSCOE.includes(v)) return 'roscoe-A';
    if (SET_OF_AREA[v]) return SET_OF_AREA[v];
    const area = window.SSAreas && window.SSAreas.areaOf ? window.SSAreas.areaOf(v) : 'home';
    return SET_OF_AREA[area] || 'shop-C';
  }
  // Morning, day, evening, night by the device's own clock (the window light in the set changes with it).
  function timeOfDay(){
    const hr = new Date().getHours();
    return hr < 5 ? 'night' : hr < 10 ? 'morning' : hr < 17 ? 'day' : hr < 20 ? 'evening' : 'night';
  }

  let scene = null, clock = null;
  function paint(){
    if (!on()) return;
    if (!scene){
      scene = document.createElement('div'); scene.className = 'gscene'; scene.setAttribute('aria-hidden','true');
      document.body.prepend(scene);
    }
    const set = setFor();
    if (scene.dataset.set !== set){
      scene.dataset.set = set;
      scene.style.backgroundImage = 'url("art/sets/set-' + set + '.webp")';
      if (window.SSMusic) SSMusic.place(set);
    }
    document.body.dataset.tod = timeOfDay();
    if (clock){
      const d = new Date();
      clock.textContent = d.toLocaleDateString(undefined, {weekday:'short'}) + ' ' + d.toLocaleTimeString(undefined, {hour:'numeric', minute:'2-digit'});
    }
  }

  function apply(){
    const g = on();
    document.body.classList.toggle('game', g);
    const fs = $('gameFs'); if (fs) fs.hidden = !g || !document.fullscreenEnabled;
    if (clock) clock.hidden = !g;
    const mb = $('gameMusic'); if (mb) mb.hidden = !g;
    if (window.SSMusic){ if (!g && !document.querySelector('.play')) SSMusic.pause(); else if (g) SSMusic.resume(); }
    if (g) paint();
    else { if (scene){ scene.remove(); scene = null; } delete document.body.dataset.tod; }
    const sel = $('lookSel'); if (sel) sel.value = g ? 'game' : 'plain';
  }

  function set(v){
    try { if (v === 'game') localStorage.setItem(KEY, 'game'); else localStorage.removeItem(KEY); } catch(e){}
    apply();
  }

  function fullscreen(){
    const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({navigationUI:'hide'});
    if (p && p.catch) p.catch(() => {});
  }

  // The switch sits in the top menu next to "Help", so it's one tap away on every level and every device.
  function controls(){
    const more = $('topMore'); if (!more || $('lookSel')) return;
    const lab = document.createElement('label'); lab.className = 'switch';
    lab.append('Look');
    const sel = document.createElement('select'); sel.id = 'lookSel'; sel.setAttribute('aria-label','How the app looks');
    [['plain','Plain'],['game','Game']].forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.append(o); });
    sel.addEventListener('change', e => set(e.target.value));
    lab.append(sel);
    const help = $('helpSel'); const after = help && help.closest('.switch');
    if (after) after.after(lab); else more.prepend(lab);

    const brand = document.querySelector('header.top .brand');
    clock = document.createElement('span'); clock.className = 'gclock'; clock.hidden = true; clock.setAttribute('aria-hidden','true');
    const fs = document.createElement('button'); fs.type = 'button'; fs.id = 'gameFs'; fs.className = 'gfs'; fs.hidden = true;
    fs.title = 'Full screen (Esc to leave)'; fs.setAttribute('aria-label','Full screen'); fs.textContent = '⛶';
    fs.addEventListener('click', fullscreen);
    if (brand){ brand.after(clock); clock.after(fs); }
    // Music for the place you're in (music.js): off until tapped, shown only in the game look.
    if (window.SSMusic && brand){ const mb = SSMusic.button('gfs'); mb.id = 'gameMusic'; mb.hidden = true; fs.after(mb); }
  }

  function start(){
    controls(); apply();
    window.addEventListener('hashchange', paint);
    // Sign-in finishing un-hides #app: move from the storefront to the counter.
    const app = $('app'); if (app && window.MutationObserver) new MutationObserver(paint).observe(app, {attributes:true, attributeFilter:['hidden']});
    setInterval(paint, 60 * 1000);
  }
  window.SSGame = {on, set};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
