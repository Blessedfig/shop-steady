// The no-sign-in quick note page (jot.html#k=<link secret>). It can only call jot_add() (supabase/jot.sql),
// which adds one note and answers ok, slow or no. The secret stays in the # part of the address, which browsers
// never send to any server; it is kept on this device so the home-screen icon keeps working.
// With no internet the page still opens (page-sw.js), a note waits on this phone and goes by itself once there is signal,
// and what is half typed comes back if the page is closed.
(function () {
  if (window.STUBE && window.STUBE.hold) return; // another store's page is opening (stores.js)
  const $ = id => document.getElementById(id);
  const cfg = window.DESK_CONFIG || {};
  const KEY = 'shop-steady-jot-link',
    WAIT = 'shop-steady-jot-wait', // notes not sent yet: [{k, text, name, contact, at, no}]
    DRAFT = 'shop-steady-jot-draft';
  let k = (location.hash.match(/k=([0-9a-f]{36})/) || [])[1] || '';
  try {
    if (k) localStorage.setItem(KEY, k);
    else k = localStorage.getItem(KEY) || '';
  } catch (e) {}
  const say = (t, err) => {
    const m = $('msg');
    m.textContent = t;
    m.hidden = false;
    m.className = 'msg' + (err ? ' err' : '');
  };
  if (!k)
    say(
      'This link is missing its key. Ask the owner for a quick-note link (in the app: Customer wants › Quick-note link).',
      true,
    );

  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (Rec) {
    const b = $('mic');
    b.hidden = false;
    b.addEventListener('click', () => {
      const r = new Rec();
      r.lang = navigator.language || 'en-US';
      b.textContent = '🎙️ Listening…';
      b.disabled = true;
      r.onresult = e => {
        const s = e.results[0][0].transcript;
        $('what').value = ($('what').value ? $('what').value + ' ' : '') + s;
      };
      // no internet: the browser may never answer, so the button lets go by itself
      const quiet = setTimeout(() => {
        try {
          r.abort();
        } catch (e) {
          // it never started
        }
        r.onend();
      }, 20000);
      r.onerror = e => {
        if (e.error === 'network' || navigator.onLine === false)
          say('Talking needs the internet. Type it, or try the 🎤 on your keyboard.', true);
      };
      r.onend = () => {
        clearTimeout(quiet);
        draft();
        b.textContent = '🎙️ Talk';
        b.disabled = false;
        $('what').focus();
      };
      try {
        r.start();
      } catch (e) {
        r.onend();
      }
    });
  }

  $('what').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      $('f').requestSubmit();
    }
  });
  // ---------- what waits on this phone ----------
  const read = (key, none) => {
    try {
      return JSON.parse(localStorage.getItem(key)) || none;
    } catch (e) {
      return none;
    }
  };
  // false when it could not be kept (private window, full phone): then the note must stay on the screen
  const keep = (key, v) => {
    try {
      if (v && (!Array.isArray(v) || v.length)) localStorage.setItem(key, JSON.stringify(v));
      else localStorage.removeItem(key);
      return true;
    } catch (e) {
      return false;
    }
  };
  const FIELDS = ['what', 'name', 'contact'];
  const typed = () => Object.fromEntries(FIELDS.map(id => [id, $(id).value]));
  const draft = () => keep(DRAFT, FIELDS.some(id => $(id).value.trim()) ? typed() : null);
  const had = read(DRAFT, null);
  if (had) FIELDS.forEach(id => ($(id).value = had[id] || ''));
  $('f').addEventListener('input', draft);

  // 'ok', 'slow' (too many this hour), 'no' (the link was stopped) or 'net' (it did not get there)
  async function post(x) {
    const ctl = new AbortController(),
      timer = setTimeout(() => ctl.abort(), 12000);
    const ask = more =>
      fetch(cfg.supabaseUrl + '/rest/v1/rpc/jot_add', {
        method: 'POST',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: ctl.signal,
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.supabaseKey,
          Authorization: 'Bearer ' + cfg.supabaseKey,
        },
        body: JSON.stringify(Object.assign({ p_key: x.k, p_text: x.text, p_name: x.name, p_contact: x.contact }, more)),
      });
    try {
      // the note's own number: when an answer got lost and the note goes again, the store adds it once
      let r = await ask({ p_ref: x.id });
      if (r.status === 404) r = await ask(); // a store whose database doesn't take the number yet: nothing was added
      const ans = r.ok ? await r.json() : 'net';
      return ['ok', 'slow', 'no'].includes(ans) ? ans : 'net';
    } catch (e) {
      return 'net';
    } finally {
      clearTimeout(timer);
    }
  }

  const box = document.createElement('div');
  box.className = 'card';
  box.hidden = true;
  $('f').after(box);
  function paint() {
    const list = read(WAIT, []);
    box.hidden = !list.length;
    box.replaceChildren();
    if (!list.length) return;
    const line = (tag, t) => {
      const e = document.createElement(tag);
      e.textContent = t;
      box.append(e);
    };
    line('b', list.length === 1 ? '1 note waiting on this phone' : list.length + ' notes waiting on this phone');
    line(
      'p',
      list.some(x => x.no)
        ? 'This link was stopped, so these can’t go. Show or read them to someone at the store, then remove them.'
        : 'Not at the store yet. They go by themselves when this page is open and there is internet.',
    );
    list.forEach(x => {
      line(
        'p',
        '“' +
          x.text +
          '”' +
          [x.name, x.contact]
            .filter(Boolean)
            .map(t => ' · ' + t)
            .join(''),
      );
      if (!x.no) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn ghost sm';
      b.textContent = 'Remove';
      b.setAttribute('aria-label', 'Remove “' + x.text + '” from this phone');
      b.addEventListener('click', () => {
        keep(
          WAIT,
          read(WAIT, []).filter(y => y.id !== x.id),
        );
        paint();
      });
      box.append(b);
    });
  }
  // Sends what waits, oldest first, one at a time, also when the page is open twice. A note comes off only after the store
  // said it has it.
  let sending = null;
  const sendAll = () => sending || (sending = alone(run).finally(() => (sending = null)));
  const alone = f => (navigator.locks ? navigator.locks.request('jot-send', f) : f());
  async function run() {
    for (const x of read(WAIT, [])) {
      if (x.no && x.k === k) continue;
      const ans = await post(x.no ? Object.assign({}, x, { k }) : x); // a new link sends what the stopped one could not
      const at = y => y.id === x.id;
      if (ans === 'ok')
        keep(
          WAIT,
          read(WAIT, []).filter(y => !at(y)),
        );
      else if (ans === 'no')
        keep(
          WAIT,
          read(WAIT, []).map(y => (at(y) ? Object.assign(y, { no: true, k: x.no ? k : y.k }) : y)),
        );
      else {
        paint();
        return ans;
      }
    }
    paint();
    return 'ok';
  }

  $('f').addEventListener('submit', async e => {
    e.preventDefault();
    const text = $('what').value.trim();
    if (!text) return;
    if (!k)
      return say('This link is missing its key, so the note can’t go. Ask the owner for a quick-note link.', true);
    const x = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      k,
      text,
      name: $('name').value.trim(),
      contact: $('contact').value.trim(),
      at: new Date().toISOString(),
    };
    const btn = $('f').querySelector('[type=submit]');
    btn.disabled = true;
    // kept first, then sent: a phone that closes the page halfway still has it
    const kept = keep(WAIT, read(WAIT, []).concat([x]));
    const done = () => {
      $('f').reset();
      draft();
      $('what').focus();
    };
    const mine = () => read(WAIT, []).find(y => y.id === x.id);
    let ans = kept ? await sendAll() : await post(x);
    if (kept && ans === 'ok' && mine() && !mine().no) ans = await sendAll(); // a send already on its way didn't have this one yet
    const waits = mine();
    if (kept ? !waits : ans === 'ok') {
      say('Saved. Thanks!');
      done();
    } else if (waits ? waits.no : ans === 'no') {
      keep(
        WAIT,
        read(WAIT, []).filter(y => y.id !== x.id), // it is still in the boxes above
      );
      say('This link has been stopped or is not right. Ask the owner for a new one.', true);
    } else if (kept) {
      say(
        ans === 'slow'
          ? "That's a lot of notes this hour. It is kept on this phone and goes in a bit, when this page is open."
          : 'No internet: kept on this phone, not at the store yet. It goes by itself when this page is open and there is signal.',
      );
      done();
    } else say('Could not save, and this phone can’t keep it. Leave this page open and try again with signal.', true);
    paint();
    btn.disabled = false;
  });
  paint();
  sendAll();
  window.addEventListener('online', sendAll);
  setInterval(() => read(WAIT, []).some(x => !x.no) && sendAll(), 30000);
  if ('serviceWorker' in navigator)
    window.addEventListener('load', () =>
      navigator.serviceWorker.register('page-sw.js?p=jot', { scope: './jot.html' }).catch(() => {}),
    );
  $('what').focus();
})();
