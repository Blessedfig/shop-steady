// The no-sign-in quick note page (jot.html#k=<link secret>). It can only call jot_add() (supabase/jot.sql),
// which adds one note and answers ok, slow or no. The secret stays in the # part of the address, which browsers
// never send to any server; it is kept on this device so the home-screen icon keeps working.
(function () {
  if (window.STUBE && window.STUBE.hold) return; // another store's page is opening (stores.js)
  const $ = id => document.getElementById(id);
  const cfg = window.DESK_CONFIG || {};
  const KEY = 'shop-steady-jot-link';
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
      r.onend = r.onerror = () => {
        clearTimeout(quiet);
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
  $('f').addEventListener('submit', async e => {
    e.preventDefault();
    const text = $('what').value.trim();
    if (!text || !k) return;
    const btn = $('f').querySelector('[type=submit]');
    btn.disabled = true;
    try {
      const r = await fetch(cfg.supabaseUrl + '/rest/v1/rpc/jot_add', {
        method: 'POST',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.supabaseKey,
          Authorization: 'Bearer ' + cfg.supabaseKey,
        },
        body: JSON.stringify({
          p_key: k,
          p_text: text,
          p_name: $('name').value.trim(),
          p_contact: $('contact').value.trim(),
        }),
      });
      const ans = r.ok ? await r.json() : 'error';
      if (ans === 'ok') {
        say('Saved. Thanks!');
        $('f').reset();
        $('what').focus();
      } else if (ans === 'slow') say("That's a lot of notes this hour. Try again in a bit.", true);
      else if (ans === 'no') say('This link has been stopped or is not right. Ask the owner for a new one.', true);
      else say('Could not save. Check the internet connection and try again.', true);
    } catch (err) {
      say('Could not save. Check the internet connection and try again.', true);
    }
    btn.disabled = false;
  });
  $('what').focus();
})();
