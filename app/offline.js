// Bad signal, said honestly (pass 2, p05: a clerk whose wifi kept dropping). Signed in, a save that only sits on this
// device until the signal is back no longer says "Sent to the owner ✓" or "Passed on ✓".
//   A.savedWord(text)  every toast goes through it (shell.js): while changes wait, "Sent…/Passed on/Saved…" becomes
//                      "Saved on this phone. Sends when the signal is back." Online, the words don't change.
//   A.netbar(bar)      draws the offline banner (shell.js asks it): one save = one item, "See them" lists what waits with
//                      its time and has Try now; "All sent ✓" once the last one goes; an app opened from this phone's own
//                      copy with no connection says "Showing what this phone last saw".
//   Clock out, Finish my drawer and the drawer result get one line while something waits (it turns green once sent).
// Only labels and times are kept (shop-steady-offq), never what was typed. It comes off with the rest at sign-out (sync.js).
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h } = A;
  const KEY = 'shop-steady-offq';
  const on = () => !!(A.sb && !A.demo && A.sync);
  const queued = () => on() && (navigator.onLine === false || A.sync.failing());
  const dev = () => (A.sharedTablet && A.sharedTablet() ? 'tablet' : 'phone');
  // Storage full (shell.js save): what is typed is only on the screen, and closing the app loses it. Never say "saved" then.
  const full = () => !!(A.storageFull && A.storageFull());
  const WORD = () =>
    full()
      ? 'NOT saved yet: this ' + dev() + ' is full. Keep the app open until the signal is back.'
      : 'Saved on this ' + dev() + '. Sends when the signal is back.';

  // ---------- the toast words ----------
  const CLAIM = /^✓?\s*(?:Sent|Passed on|Saved|Test sent)\b.*?(?:[.!]|\s*✓)(?=\s|$)\s*/;
  function savedWord(t) {
    t = String(t == null ? '' : t);
    if (!queued()) return t;
    note(t);
    if (/this (device|phone|tablet)|kept here|signal is back|NOT saved|not saved/i.test(t)) return t;
    let m = /^Saved:\s*/.exec(t);
    if (m) return WORD() + ' ' + t.slice(m[0].length);
    m = /^(Clocked (?:in|out)\b[^.!]*[.!])\s*/.exec(t);
    if (m) return m[1] + ' ' + WORD() + ' ' + t.slice(m[0].length);
    m = CLAIM.exec(t);
    if (m) return t.length > m[0].length ? WORD() + ' ' + t.slice(m[0].length) : WORD();
    return t;
  }

  // ---------- what waits: one item per save ----------
  const who = () => (A.sync.tag ? A.sync.tag(A.myEmail) : '');
  const read = () => {
    try {
      const x = JSON.parse(localStorage.getItem(KEY) || 'null');
      return x && x.who === who() && Array.isArray(x.list) ? x.list : [];
    } catch (e) {
      return [];
    }
  };
  let list = null,
    listWho = '';
  const items = () => {
    if (!list || listWho !== who()) {
      listWho = who(); // read again once the app knows who signed in
      list = read();
    }
    return list;
  };
  const keep = () => {
    try {
      if (items().length) localStorage.setItem(KEY, JSON.stringify({ who: who(), list: items() }));
      else localStorage.removeItem(KEY);
    } catch (e) {}
  };
  const pageName = () => {
    const t = document.querySelector('main h1');
    return ((t && t.textContent) || 'A change').trim().slice(0, 40);
  };
  // what a toast says the save was (never the words typed)
  const LABELS = [
    [/^Clocked in/, 'Clock-in'],
    [/^Clocked out/, 'Clock-out'],
    [/^(Passed on|Note for next shift)/i, 'Note for the next shift'],
    [/\bhold\b/i, 'Hold'],
    [/drawer|count(ed)? (in|out)|recount/i, 'Drawer count'],
    [/owner/i, 'Note to the owner'],
  ];
  let lastToast = null,
    prevC = 0; // what waited before the first item here
  function note(t) {
    const hit = LABELS.find(([re]) => re.test(t));
    if (!hit) return;
    lastToast = { l: hit[1], at: Date.now() };
    const it = items()[items().length - 1];
    if (it && !it.fix && Date.now() - it.at < 3000) {
      it.l = hit[1];
      it.fix = 1;
      keep();
    }
  }
  // shell.js save() calls this after every save that goes to the server
  function saved() {
    if (!on()) return;
    const page = location.hash,
      before = prevC; // taken now: a redraw right after this save counts it already
    setTimeout(() => {
      if (!A.sync.changes()) return;
      const L = items(),
        last = L[L.length - 1],
        now = Date.now();
      // one tap can save more than once: same page within 4 seconds is the same thing
      if (last && last.p === page && now - last.at < 4000) return;
      const t = lastToast && now - lastToast.at < 1500 ? lastToast.l : '';
      if (!L.length && before > 0) L.push({ at: now, p: '', l: 'Changes from earlier', n: before, fix: 1 }); // made before this list started
      L.push({ at: now, p: page, l: t || pageName(), fix: t ? 1 : 0 });
      L.splice(0, L.length - 30);
      keep();
      paint();
    }, 0);
  }
  const count = () => {
    if (!on()) return 0;
    const c = A.sync.changes();
    if (!c && items().length) {
      list = [];
      keep(); // all of it went
    }
    if (!items().length) prevC = c;
    return c ? items().reduce((n, x) => n + (x.n || 1), 0) || c : 0;
  };

  // ---------- the banner ----------
  let seenOk = false,
    allSentAt = 0,
    backAt = 0,
    open = false,
    had = 0,
    tryMsg = '';
  const fresh = () => {
    const s = document.querySelector('.syncst');
    if (s && /Up to date/.test(s.textContent) && !A.sync.failing()) seenOk = true;
    return seenOk;
  };
  const stamp = at => (A.clockAt ? A.clockAt(new Date(at).toISOString()) : new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  function netbar(bar) {
    if (!on()) {
      bar.hidden = navigator.onLine !== false;
      bar.className = 'netbar';
      if (!bar.hidden) bar.textContent = "You're offline. Keep working: everything is saved on this device. It sends by itself when the internet is back.";
      return;
    }
    const off = navigator.onLine === false,
      failing = A.sync.failing(),
      n = count(),
      stale = !fresh();
    if (!off && !failing && n) {
      bar.hidden = true; // sending as usual
      return;
    }
    if (!off && !failing) {
      if (had) allSentAt = Date.now();
      had = 0;
      open = false;
      tryMsg = '';
      const ok = Date.now() - allSentAt < 4000;
      bar.hidden = !ok;
      bar.className = 'netbar' + (ok ? ' ok' : '');
      if (ok) {
        bar.textContent = 'All sent ✓';
        setTimeout(() => A.netbar && paint(), 4100);
      }
      return;
    }
    had = had || n;
    bar.hidden = false;
    bar.className = 'netbar';
    const back = !off && Date.now() - backAt < 20000;
    const lead = full()
      ? 'This ' + dev() + ' is full and can’t reach the server, so the newest changes are not saved yet. Keep the app open until the signal is back.'
      : off
      ? "You're offline. Keep working: everything is saved on this " + dev() + '.'
      : back
        ? 'Back online. Sending now…'
        : "Can't reach the server right now. Your work is saved on this " + dev() + '.';
    const words = [lead, stale ? 'Showing what this ' + dev() + ' last saw.' : '', n ? n + (n === 1 ? ' change is' : ' changes are') + ' waiting to send.' : '', off ? 'It sends by itself when the internet is back.' : back ? '' : 'It will try again.'];
    const see = n
      ? h('button', { class: 'linkbtn offsee', type: 'button', 'aria-expanded': String(open), onclick: () => { open = !open; paint(); } }, open ? 'Hide' : 'See them ›')
      : null;
    const L = items();
    const box =
      open && n
        ? h(
            'div',
            { class: 'offlist' },
            h(
              'ul',
              null,
              L.length ? L.map(x => h('li', null, x.n ? x.l + ' (' + x.n + ')' : stamp(x.at) + ' ' + x.l)) : h('li', null, n + ' change' + (n === 1 ? '' : 's') + ' from earlier'),
            ),
            h('button', { class: 'btn sm offtry', type: 'button', onclick: tryNow }, 'Try now'),
            tryMsg ? h('span', { class: 'small', role: 'status' }, ' ' + tryMsg) : null,
          )
        : null;
    bar.replaceChildren(h('span', null, words.filter(Boolean).join(' ') + ' '), see || '', box || '');
  }
  function tryNow() {
    tryMsg = 'Trying…';
    paint();
    Promise.resolve(A.sync.push())
      .catch(() => {})
      .then(() => {
        tryMsg = A.sync.changes() ? 'Still not sent. It keeps trying by itself.' : '';
        paint();
      });
  }
  const paint = () => {
    const bar = document.getElementById('netbar');
    if (bar) netbar(bar);
    lines();
  };

  // ---------- a line by Clock out and Finish my drawer while something waits ----------
  const SPOT = /^(Clock out|Finish my drawer)/;
  let green = 0;
  function lines() {
    const main = document.getElementById('main');
    if (!main) return;
    const n = count(),
      wait = n > 0 && (navigator.onLine === false || A.sync.failing() || !fresh());
    if (wait) green = -1;
    else if (green === -1) {
      green = n ? 0 : Date.now(); // it just went: green for half a minute
      setTimeout(lines, 30100);
    }
    const say = wait
      ? n + (n === 1 ? " thing hasn't" : " things haven't") + ' reached the store yet. Stay until this turns green, or text the owner.'
      : green > 0 && Date.now() - green < 30000
        ? '✓ Everything reached the store.'
        : '';
    main.querySelectorAll('.offwait').forEach(x => {
      if (!say) x.remove();
      else if (x.textContent !== say) {
        x.textContent = say;
        x.className = 'small offwait ' + (wait ? 'warn' : 'ok');
      }
    });
    if (!say) return;
    const spots = [...main.querySelectorAll('button')].filter(b => SPOT.test((b.textContent || '').trim()) && b.offsetParent !== null);
    main.querySelectorAll('.tillresult').forEach(c => spots.push(c.querySelector('h2') || c));
    spots.forEach(b => {
      const at = b.parentNode && b.parentNode.classList && b.parentNode.classList.contains('row') ? b.parentNode : b;
      if (at.nextElementSibling && at.nextElementSibling.classList.contains('offwait')) return;
      at.after(h('p', { class: 'small offwait ' + (wait ? 'warn' : 'ok'), role: 'status' }, say));
    });
  }
  let soon = 0;
  const later = () => {
    if (soon) return;
    soon = requestAnimationFrame(() => {
      soon = 0;
      lines();
    });
  };
  const watch = () => {
    const main = document.getElementById('main');
    if (main) new MutationObserver(later).observe(main, { childList: true, subtree: true });
  };

  // ---------- back online: send now, not on the next timer ----------
  function back() {
    backAt = Date.now();
    paint();
    if (!on()) return;
    [1500, 5000].forEach(ms =>
      setTimeout(() => {
        if (navigator.onLine !== false && A.sync.changes()) A.sync.push();
      }, ms),
    );
  }
  window.addEventListener('online', back);
  window.addEventListener('offline', paint);
  document.addEventListener('ss-sync', paint);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && on() && navigator.onLine !== false && A.sync.changes()) setTimeout(() => A.sync.push(), 800);
  });
  window.addEventListener('hashchange', later);

  Object.assign(A, { savedWord, netbar, onSaved: saved });
  A.offline = { queued, count, items: () => items().slice(), word: () => (queued() ? WORD() : '') };
  watch();
  paint();
})();
