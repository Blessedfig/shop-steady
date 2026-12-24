/* global shopify */
// Downtown Stube inside Shopify admin, for stores on the public app: connect this Shopify shop to its store, then see
// what needs the owner. Shopify's App Bridge signs a token for this shop; shopify-hub checks it on every call.
(function(){
  const meta = n => document.querySelector('meta[name="' + n + '"]').content, HUB = meta('stube-hub'), $ = document.getElementById('page');
  const WORDS = {'bad-code':'That code didn\'t work. Codes last 15 minutes and work once. Get a new one in Downtown Stube and type it here.',
    'slow-down':'Too many tries. Wait 15 minutes, then get a new code.', 'store-taken':'That store is already connected to a different Shopify shop. Remove the app there first.',
    'shop-taken':'This shop still belongs to another Downtown Stube store. Its data is deleted 48 hours after the app is removed; try again after that.',
    busy:'Your store is renewing its Shopify access right now. Try again in a minute.', 'token-failed':'Shopify didn\'t give access. Close this page, open the app again and retry.', 'store-down':'Your store\'s server didn\'t answer. Try again in a minute.',
    'not-linked':'This shop isn\'t connected yet.', signin:'Shopify\'s sign-in ran out. Reload this page.', 'not-configured':'The app isn\'t switched on yet.'};
  const words = e => WORDS[e] || 'Something went wrong (' + e + '). Try again in a minute.';
  // el('s-button', {variant:'primary', onclick:f}, 'text', child...). Text is always set as text, never as HTML.
  function el(tag, at, ...kids){
    const n = document.createElement(tag);
    Object.entries(at || {}).forEach(([k, v]) => { if (k === 'onclick') n.addEventListener('click', v); else if (v != null && v !== false) n.setAttribute(k, v === true ? '' : v); });
    kids.flat().forEach(k => { if (k != null && k !== false) n.append(k); }); return n;
  }
  const show = (...kids) => $.replaceChildren(...kids.filter(Boolean));
  const p = (...t) => el('s-paragraph', null, ...t), money = n => n == null ? '?' : '$' + (+n).toFixed(2);
  const problem = e => el('s-banner', {tone:'critical', heading:'That didn\'t work'}, p(words(e)));

  async function call(body){
    if (!window.shopify || !shopify.idToken) return {error:'signin'};
    try {
      const r = await fetch(HUB, {method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer ' + await shopify.idToken()}, body:JSON.stringify(body)});
      const j = await r.json().catch(() => ({})); return r.ok ? j : {error:j.error || String(r.status)};
    } catch(e){ return {error:'store-down'}; }
  }

  function askCode(err){
    const field = el('s-text-field', {label:'Connect code', placeholder:'ABCD-EFGH', autocomplete:'off', maxlength:'12'});
    const go = async () => {
      const code = field.value || ''; if (!code.trim()) return;
      const r = await call({action:'hub-link', code}); if (r.linked) return home(r); if (r.error) return askCode(r.error);
      confirm(r.confirm, {action:'hub-link', code, yes:true});
    };
    show(err && problem(err), el('s-section', {heading:'Connect your store'},
      p('Downtown Stube keeps your special orders in your own private store. Connect it once and the buttons work on every register.'),
      el('s-ordered-list', null, el('s-list-item', null, 'Open Downtown Stube and sign in as the owner.'), el('s-list-item', null, 'Go to Stock, then Shopify, and tap Get a connect code.'), el('s-list-item', null, 'Type the code here.')),
      field, el('s-button', {variant:'primary', onclick:go}, 'Continue')));
  }
  function confirm(name, body, err){
    show(err && problem(err), el('s-section', {heading:'Connect this shop to ' + name + '?'},
      p('Products, stock and orders from this Shopify shop will show in ' + name + ', to the people the owner lets in. Only continue if ' + name + ' is your store.'),
      el('s-button', {variant:'primary', onclick:async () => { const r = await call(body); r.linked ? home(r) : body.code && r.error === 'bad-code' ? askCode(r.error) : confirm(name, body, r.error); }}, 'Yes, connect'), ' ',
      el('s-button', {onclick:() => askCode()}, 'Not my store')));
  }
  async function home(st){
    const open = (hash, text) => el('s-button', {href:new URL('./?store=' + encodeURIComponent(st.code) + '#/' + hash, location.href).href, target:'_blank'}, text);
    show(el('s-section', {heading:'Loading your orders…'}));
    // If the store's access to Shopify stopped working, opening this page puts it right.
    const fix = await call({action:'hub-renew'}), bad = fix.error !== 'busy' && fix.error, j = await call({action:'summary'}), waiting = j.open || [], late = j.alarms || [];
    const row = (x, more) => el('s-list-item', null, el('s-text', {type:'strong'}, x.title), (x.name ? ' for ' + x.name : '') + more);
    show((j.error || bad) && problem(j.error || bad),
      !j.error && late.length ? el('s-section', {heading:'Special orders that need someone (' + late.length + ')'}, el('s-unordered-list', null, late.map(x => row(x, ': ' + x.alarms.map(a => a.t).join(' '))))) : null,
      !j.error ? el('s-section', {heading:'Customer orders waiting for your OK (' + waiting.length + ')'},
        waiting.length ? el('s-unordered-list', null, waiting.map(x => row(x, ' · ' + money(x.price) + (x.needBy ? ' · needs it by ' + x.needBy : '')))) : p('Nothing waiting. Requests taken on the register show up here.'), open('wantbook', 'Open customer orders')) : null,
      el('s-section', {heading:'Put the buttons on your register'}, el('s-ordered-list', null,
        el('s-list-item', null, 'On the register, open Shopify POS and touch and hold an empty spot on the home screen.'), el('s-list-item', null, 'Tap Add tile, then App, then Downtown Stube.'),
        el('s-list-item', null, 'Add Stock check, Special orders, Customer order, Help me and Ready to open?'))),
      el('s-section', {heading:'Your store'}, p('Connected to ' + st.store + '.'), open('home', 'Open Downtown Stube')));
  }
  (async () => {
    const s = await call({action:'hub-status'});
    if (s.error) return show(problem(s.error));
    if (s.linked) return home(s);
    s.again ? confirm(s.again, {action:'hub-link', yes:true}) : askCode();
  })();
})();
