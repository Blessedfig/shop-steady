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
// New stores are made with tools/new-store.mjs. How it all fits: docs/STORES.md.
(function(){
  const KEY = 'stube-store', CODE = /^[a-z0-9][a-z0-9-]{2,23}$/;
  const URL_OK = /^https:\/\/[a-z0-9]{20}\.supabase\.co$/, KEY_OK = /^sb_publishable_[A-Za-z0-9_-]{10,}$/;
  const valid = s => !!s && CODE.test(s.code || '') && s.code !== 'home' && URL_OK.test(s.url || '') && KEY_OK.test(s.key || '');
  const raw = window.localStorage, page = location.pathname.split('/').pop() || 'index.html';
  const read = () => { try { const s = JSON.parse(raw.getItem(KEY)); return valid(s) ? s : null; } catch(e){ return null; } };
  const store = read(), code = store ? store.code : 'home', other = code !== 'home';

  // hold: this page is about to leave for another one; nothing may read or write any store's data meanwhile.
  const STUBE = window.STUBE = {code, other, hold:false, valid, CODE, KEY, raw,
    // A link to one of the app's pages that opens this same store on any device: link('jot.html').
    link:p => { const u = new URL(p || './', location.href); u.hash = ''; u.search = other ? '?store=' + code : ''; return u.href; }};

  const want = (new URLSearchParams(location.search).get('store') || '').toLowerCase();
  if (want && want !== code && page !== 'store.html'){
    STUBE.hold = true; window.DESK_CONFIG = {};
    location.replace('store.html?store=' + encodeURIComponent(want) + '&to=' + encodeURIComponent(page) + location.hash);
    return;
  }
  if (!other) return;

  window.DESK_CONFIG = {supabaseUrl:store.url, supabaseKey:store.key};
  const PRE = 'store:' + code + ':';
  function scoped(real){
    const names = () => { const out = []; for (let i = 0; i < real.length; i++){ const k = real.key(i); if (k.startsWith(PRE)) out.push(k.slice(PRE.length)); } return out; };
    return Object.freeze({getItem:k => real.getItem(PRE + k), setItem:(k, v) => real.setItem(PRE + k, v), removeItem:k => real.removeItem(PRE + k),
      clear:() => names().forEach(k => real.removeItem(PRE + k)), key:i => { const n = names(); return i < n.length ? n[i] : null; }, get length(){ return names().length; }});
  }
  try {
    const db = window.indexedDB, ses = window.sessionStorage;
    const put = (name, value) => { Object.defineProperty(window, name, {value, configurable:true}); if (window[name] !== value) throw new Error(name); };
    put('localStorage', scoped(raw)); put('sessionStorage', scoped(ses));
    if (db) put('indexedDB', {open:(n, v) => v === undefined ? db.open(PRE + n) : db.open(PRE + n, v), deleteDatabase:n => db.deleteDatabase(PRE + n), cmp:(a, b) => db.cmp(a, b)});
  } catch(e){ // better no app than two stores' records in one place
    STUBE.hold = true; window.DESK_CONFIG = {};
    document.addEventListener('DOMContentLoaded', () => { document.body.textContent = 'This browser can\'t keep two stores apart, so the app won\'t open here. Please update the browser or use another one.'; });
    return;
  }

  // Installed on a home screen, the app must open this store (an iPhone gives the installed app its own empty storage).
  const man = document.querySelector('link[rel=manifest]');
  if (man) man.href = 'stores/' + code + (page === 'rewards.html' ? '-rewards' : '') + '.webmanifest';
  // If the store's address or public key was changed, pick it up for the next time the app opens.
  if (page !== 'jot.html') window.addEventListener('load', () => fetch('stores/' + code + '.json', {cache:'no-store'}).then(r => r.ok ? r.json() : null).then(s => {
    if (valid(s) && s.code === code && (s.url !== store.url || s.key !== store.key)) raw.setItem(KEY, JSON.stringify({code, url:s.url, key:s.key})); }).catch(() => {}));
})();
