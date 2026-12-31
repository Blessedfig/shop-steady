// A link that holds a sign-in (the emailed kind) asks "Sign in as ...?" before it signs this device in or changes who is
// signed in. No question when it is the person's own: they asked for the email here (Email me a sign-in code) and nobody
// is signed in, or the link is for the person already signed in. Runs after stores.js and before the page's own script.
(function () {
  const T = window.STUBE;
  if (!T || T.hold || T.demo) return;
  const ASKED = 'ss-link-asked',
    OK = 'ss-link-ok',
    DAY = 864e5;
  const get = (st, k) => {
    try {
      return st.getItem(k);
    } catch (e) {
      return null;
    }
  };
  const json = s => {
    try {
      return JSON.parse(s);
    } catch (e) {
      return null;
    }
  };
  const low = s =>
    String(s || '')
      .trim()
      .toLowerCase();
  window.SSLink = {
    asked(email) {
      try {
        localStorage.setItem(ASKED, JSON.stringify({ e: low(email), at: Date.now() }));
      } catch (e) {}
    },
  };

  // Read the address the same way the sign-in library does: the # part, then the ? part, the last one of a name wins.
  const url = new URL(location.href),
    got = {};
  new URLSearchParams(url.hash.slice(1)).forEach((v, k) => (got[k] = v));
  url.searchParams.forEach((v, k) => (got[k] = v));
  const token = got.access_token;
  if (!token) return;
  const clean = () => {
    ['access_token', 'refresh_token', 'expires_in', 'expires_at', 'token_type', 'type'].forEach(k =>
      url.searchParams.delete(k),
    );
    history.replaceState(null, '', url.pathname + url.search + '#/home');
  };
  let who = null;
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    who = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), c => c.charCodeAt(0))));
  } catch (e) {}
  const email = low(who && who.email);
  if (!who || !who.sub || !email) return clean(); // no telling whose it is: not used

  const okd = get(sessionStorage, OK);
  try {
    sessionStorage.removeItem(OK);
  } catch (e) {}
  if (okd === token) return; // they said yes a moment ago

  const mine = /\/rewards\.html$/.test(location.pathname) ? /^fig-rewards-auth$/ : /^sb-.+-auth-token$/;
  let now = null;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (mine.test(k)) now = (json(get(localStorage, k)) || {}).user || now;
  }
  if (now && now.id === who.sub) return;
  const req = json(get(localStorage, ASKED));
  if (!now && req && req.e === email && Date.now() - req.at < DAY) return;

  // Ask. Nothing else on this page starts until they answer (hold), then it opens again.
  T.hold = true;
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    e.className = cls;
    e.textContent = text;
    return e;
  };
  const box = el('div', 'gate', ''),
    card = el('div', 'card', ''),
    row = el('div', 'row', ''),
    yes = el('button', 'btn', 'Yes, sign in'),
    no = el('button', 'btn ghost', now ? 'No, stay as I am' : 'No');
  box.setAttribute('role', 'main');
  box.id = 'linkAsk';
  yes.type = no.type = 'button';
  yes.addEventListener('click', () => {
    try {
      sessionStorage.setItem(OK, token);
    } catch (e) {}
    location.reload();
  });
  no.addEventListener('click', () => {
    clean();
    location.reload();
  });
  row.append(yes, no);
  const h1 = el('h1', '', 'Sign in as ' + email + '?');
  h1.style.overflowWrap = 'anywhere';
  card.append(
    h1,
    el(
      'p',
      '',
      now
        ? 'This device is signed in as ' + (now.email || 'someone else') + '. This link changes that.'
        : 'This link signs this device in.',
    ),
    el('p', '', 'Say yes only if this is your own email and you were expecting the link.'),
    row,
  );
  box.append(card);
  [...document.body.children].forEach(x => {
    if (x.tagName !== 'SCRIPT') x.remove();
  });
  document.body.append(box);
})();
