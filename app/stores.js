// Which store this device belongs to. Runs right after config.js and before anything reads settings or saved data.
//
// Every store has its own private database (its own Supabase project), so one store's records are never in the same
// place as another's. This file points the app at the right one:
//   - No store saved on this device: the home store in config.js, exactly as before.
//   - A store opened with its code (store.html, or a link with ?store=code): that store's address and public key, looked
//     up once in app/stores/<code>.json and remembered on this device.
// For any store but the home store, everything the app keeps in the browser (localStorage, sessionStorage, IndexedDB)
// goes under that store's own name, so a phone used at two stores can't mix them. The wrapper is here, in one place, so
// every present and future feature file is covered without knowing about it.
// The demo (?demo in the address, or an app with no database set up) is kept apart the same way: it has its own names, so
// it never reads or changes a real store's copy on this device, and nothing made up in it is there when someone signs in.
// Each tab keeps the store it opened with (sessionStorage 'tab-store'): switching this device in one tab never changes
// what another open tab shows, not even after a reload.
// New stores are made with tools/new-store.mjs. How it all fits: docs/STORES.md.
(function(){
  const KEY = 'stube-store', CODE = /^[a-z0-9][a-z0-9-]{2,23}$/;
  const URL_OK = /^https:\/\/[a-z0-9]{20}\.supabase\.co$/, KEY_OK = /^sb_publishable_[A-Za-z0-9_-]{10,}$/;
  const valid = s => !!s && CODE.test(s.code || '') && s.code !== 'home' && URL_OK.test(s.url || '') && KEY_OK.test(s.key || '');
  const raw = window.localStorage, page = location.pathname.split('/').pop() || 'index.html';
  const read = () => { try { const s = JSON.parse(raw.getItem(KEY)); return valid(s) ? s : null; } catch(e){ return null; } };
  // The store this tab opened with, if it is known; else the one this device opens.
  const TAB = 'tab-store', ses = (() => { try { return window.sessionStorage; } catch(e){ return null; } })();
  const inTab = () => { try { const s = JSON.parse(ses.getItem(TAB)); return s && s.code === 'home' ? 'home' : valid(s) ? s : null; } catch(e){ return null; } };
  const stay = s => { try { ses.setItem(TAB, JSON.stringify(s ? {code:s.code, url:s.url, key:s.key} : {code:'home'})); } catch(e){} };
  const cfg = window.DESK_CONFIG || {}, shows = ['index.html','rewards.html','connect-ai.html'].includes(page);
  const demo = shows && (/[?&]demo\b/.test(location.search) || !cfg.supabaseUrl || /YOUR-PROJECT/.test(cfg.supabaseUrl));
  const t = demo ? 'home' : inTab(), store = t === 'home' ? null : t || read(), code = store ? store.code : 'home', other = code !== 'home';
  if (!demo) stay(store);

  // hold: this page is about to leave for another one; nothing may read or write any store's data meanwhile.
  const STUBE = window.STUBE = {code, other, demo, hold:false, valid, CODE, KEY, raw, stay,
    // A link to one of the app's pages that opens this same store on any device: link('jot.html').
    link:p => { const u = new URL(p || './', location.href); u.hash = ''; u.search = other ? '?store=' + code : ''; return u.href; }};

  // An emailed sign-in link of the home store has no ?store= in it (adding one could keep the email from sending people
  // here at all), but the sign-in it holds says which database made it. On a device last used for another store it opens home.
  const fromHome = () => { try { const t = new URLSearchParams(location.hash.slice(1)).get('access_token').split('.')[1];
    return String(JSON.parse(atob(t.replace(/-/g, '+').replace(/_/g, '/'))).iss || '').startsWith(cfg.supabaseUrl.replace(/\/$/, '') + '/'); } catch(e){ return false; } };
  const want = (new URLSearchParams(location.search).get('store') || (other && shows && fromHome() ? 'home' : '')).toLowerCase();
  if (!demo && want && want !== code && page !== 'store.html'){
    STUBE.hold = true; window.DESK_CONFIG = {};
    location.replace('store.html?store=' + encodeURIComponent(want) + '&to=' + encodeURIComponent(page) + location.hash);
    return;
  }
  if (!other && !demo) return;

  if (other) window.DESK_CONFIG = {supabaseUrl:store.url, supabaseKey:store.key};
  const PRE = demo ? 'demo:' : 'store:' + code + ':';
  function scoped(real){
    const names = () => { const out = []; for (let i = 0; i < real.length; i++){ const k = real.key(i); if (k.startsWith(PRE)) out.push(k.slice(PRE.length)); } return out; };
    const api = {getItem:k => real.getItem(PRE + k), setItem:(k, v) => real.setItem(PRE + k, v), removeItem:k => real.removeItem(PRE + k),
      clear:() => names().forEach(k => real.removeItem(PRE + k)), key:i => { const n = names(); return i < n.length ? n[i] : null; }, get length(){ return names().length; }};
    // Object.keys(localStorage) and localStorage.name work as they do on the browser's own
    const has = k => typeof k === 'string' && real.getItem(PRE + k) !== null;
    return new Proxy(api, {get:(o, k) => k in o ? o[k] : has(k) ? real.getItem(PRE + k) : undefined, has:(o, k) => k in o || has(k), ownKeys:names,
      set:(o, k, v) => { real.setItem(PRE + String(k), v); return true; }, deleteProperty:(o, k) => { real.removeItem(PRE + String(k)); return true; },
      getOwnPropertyDescriptor:(o, k) => has(k) ? {value:real.getItem(PRE + k), enumerable:true, configurable:true, writable:true} : undefined,
      defineProperty:() => false});
  }
  try {
    const db = window.indexedDB;
    const put = (name, value) => { Object.defineProperty(window, name, {value, configurable:true}); if (window[name] !== value) throw new Error(name); };
    put('localStorage', scoped(raw)); put('sessionStorage', scoped(window.sessionStorage));
    if (db) put('indexedDB', {open:(n, v) => v === undefined ? db.open(PRE + n) : db.open(PRE + n, v), deleteDatabase:n => db.deleteDatabase(PRE + n), cmp:(a, b) => db.cmp(a, b)});
  } catch(e){ // better no app than two stores' records in one place
    STUBE.hold = true; window.DESK_CONFIG = {};
    document.addEventListener('DOMContentLoaded', () => { document.body.textContent = 'This browser can\'t keep two stores (or the demo and a real store) apart, so the app won\'t open here. Please update the browser or use another one.'; });
    return;
  }
  if (demo) return;

  // Installed on a home screen, the app must open this store (an iPhone gives the installed app its own empty storage).
  const man = document.querySelector('link[rel=manifest]');
  if (man) man.href = 'stores/' + code + (page === 'rewards.html' ? '-rewards' : '') + '.webmanifest';
  // If the store's address or public key was changed, pick it up for the next time the app opens.
  if (page !== 'jot.html') window.addEventListener('load', () => fetch('stores/' + code + '.json', {cache:'no-store'}).then(r => r.ok ? r.json() : null).then(s => {
    if (valid(s) && s.code === code && (s.url !== store.url || s.key !== store.key)) { const d = read(); if (d && d.code === code) raw.setItem(KEY, JSON.stringify({code, url:s.url, key:s.key})); stay(s); } }).catch(() => {}));
})();
