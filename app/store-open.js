// store.html: type a store code, or arrive from a link with ?store=code, and this device opens that store from then on.
// Codes come only from app/stores/ (our own list), so a link can never point the sign-in screen at someone else's server.
(function(){
  const T = window.STUBE, $ = id => document.getElementById(id), q = new URLSearchParams(location.search);
  const to = ['index.html','jot.html','rewards.html','connect-ai.html'].includes(q.get('to')) ? q.get('to') : 'index.html';
  const asked = (q.get('store') || '').trim().toLowerCase();
  const say = t => { $('msg').textContent = t; $('msg').className = 'msg err'; $('msg').hidden = false; };
  // Has the store this device opens now ever been used here? (localStorage is already that store's own; see stores.js)
  // The app, a Quick notes link, or a saved sign-in (the app's or Rewards') all count.
  const used = () => { try { for (let i = 0; i < localStorage.length; i++) if (/^(shop-steady-v1|shop-steady-jot-link|fig-rewards-auth|sb-.+-auth-token)$/.test(localStorage.key(i))) return true; } catch(e){} return false; };

  // Phone alerts belong to the store being left: this device's row there is deleted (with the sign-in still kept here)
  // and the browser drops the address, so the old store's alerts stop coming. Never holds up opening the new store long.
  async function alertsOff(){
    const wait = (p, ms) => Promise.race([p, new Promise(ok => setTimeout(ok, ms))]);
    try {
      const reg = 'serviceWorker' in navigator && await wait(navigator.serviceWorker.getRegistration(), 1500);
      const sub = reg && reg.pushManager && await wait(reg.pushManager.getSubscription(), 1500);
      if (!sub) return;
      const c = window.DESK_CONFIG || {}; let tok = '';
      for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (/^sb-.+-auth-token$/.test(k)) try { tok = JSON.parse(localStorage.getItem(k)).access_token || ''; } catch(e){} }
      if (tok && c.supabaseUrl) try { await wait(fetch(c.supabaseUrl + '/rest/v1/push_subs?endpoint=eq.' + encodeURIComponent(sub.endpoint), {method:'DELETE', headers:{apikey:c.supabaseKey, authorization:'Bearer ' + tok}}), 3000); } catch(e){}
      await wait(sub.unsubscribe(), 3000);
      const p = JSON.parse(localStorage.getItem('shop-steady-alerts') || 'null'); if (p){ p.push = null; localStorage.setItem('shop-steady-alerts', JSON.stringify(p)); }
    } catch(e){}
  }

  async function open(code){
    if (!T.CODE.test(code)) return say('A store code is letters, numbers and dashes, like maple-42. Check it and try again.');
    let s = null;
    if (code !== 'home'){
      try {
        const r = await fetch('stores/' + code + '.json', {cache:'no-store'});
        if (r.status === 404) return say('We don\'t have a store with the code "' + code + '". Check it with the owner.');
        s = r.ok ? await r.json() : null;
      } catch(e){ return say('Could not look that up. Check the internet connection and try again.'); }
      if (!T.valid(s) || s.code !== code) return say('That store isn\'t ready yet. Try again in a few minutes.');
    }
    if (code !== T.code) await alertsOff();
    try { s ? T.raw.setItem(T.KEY, JSON.stringify({code, url:s.url, key:s.key})) : T.raw.removeItem(T.KEY); }
    catch(e){ return say('This browser won\'t save the store. Turn off private browsing and try again.'); }
    T.stay(s); // this tab too
    location.replace(to + (s ? '?store=' + code : '') + location.hash); // the # part can hold a sign-in link: pass it on
  }

  $('f').addEventListener('submit', e => { e.preventDefault(); $('msg').hidden = true; open($('code').value.trim().toLowerCase()); });
  if (asked) $('code').value = asked;
  // A device already in use never changes store without a tap; a new one goes straight in.
  if (asked && asked !== T.code && used()){
    $('now').textContent = 'This device is set up for another store. Opening ' + (asked === 'home' ? 'the one this link is for' : '"' + asked + '"') + ' switches it. Nothing already saved here is deleted, and you can switch back.';
    $('now').hidden = false;
  } else if (asked) open(asked);
})();
