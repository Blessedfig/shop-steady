// store.html: type a store code, or arrive from a link with ?store=code, and this device opens that store from then on.
// Codes come only from app/stores/ (our own list), so a link can never point the sign-in screen at someone else's server.
(function(){
  const T = window.STUBE, $ = id => document.getElementById(id), q = new URLSearchParams(location.search);
  const to = ['index.html','jot.html','rewards.html','connect-ai.html'].includes(q.get('to')) ? q.get('to') : 'index.html';
  const asked = (q.get('store') || '').trim().toLowerCase();
  const say = t => { $('msg').textContent = t; $('msg').className = 'msg err'; $('msg').hidden = false; };
  // Has the store this device opens now ever been used here? (localStorage is already that store's own; see stores.js)
  const used = () => { try { return !!localStorage.getItem('shop-steady-v1'); } catch(e){ return false; } };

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
    try { s ? T.raw.setItem(T.KEY, JSON.stringify({code, url:s.url, key:s.key})) : T.raw.removeItem(T.KEY); }
    catch(e){ return say('This browser won\'t save the store. Turn off private browsing and try again.'); }
    location.replace(to + (s ? '?store=' + code : '') + location.hash); // the # part can hold a sign-in link: pass it on
  }

  $('f').addEventListener('submit', e => { e.preventDefault(); $('msg').hidden = true; open($('code').value.trim().toLowerCase()); });
  if (asked) $('code').value = asked;
  // A device already in use never changes store without a tap; a new one goes straight in.
  if (asked && asked !== T.code && used()){
    $('now').textContent = 'This device is set up for another store. Opening "' + asked + '" switches it. Nothing already saved here is deleted, and you can switch back.';
    $('now').hidden = false;
  } else if (asked) open(asked);
})();
