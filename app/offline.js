// Bad signal, said honestly (pass 2, p05: a clerk whose wifi kept dropping). Signed in, a save that only sits on this
// device until the signal is back no longer says "Sent to the owner ✓" or "Passed on ✓".
//   A.savedWord(text)  every toast goes through it (shell.js): while changes wait, "Sent…/Passed on/Saved…" becomes
//                      "Saved on this phone. Sends when the signal is back." Online, the words don't change.
//   A.netbar(bar)      draws the offline banner (shell.js asks it): one save = one item, "See them" lists what waits with
//                      its time and has Try now; "All sent ✓" once the last one goes; an app opened from this phone's own
//                      copy with no connection says "Showing what this phone last saw".
//   Clock out, Finish my drawer and the drawer result get one line while something waits (it turns green once sent).
// Only labels and times are kept (shop-steady-offq), never what was typed (on someone's own phone, a request keeps its
// first 3 words). It comes off with the rest at sign-out (sync.js).
// Pass 3 (p05 again): the first save after the signal drops said "Sent" before it failed: those words change once it
// fails (unsay). Screens name what they save (A.offline.label); A.offline.notSent(area, id) lets a line say "not sent
// yet". Stuck after the signal came back: the sign-in is renewed (shell.js A.renewSignIn) and a read that works sends now.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h } = A;
  const KEY = 'shop-steady-offq';
  const on = () => !!(A.sb && !A.demo && A.sync);
  // pass 3 (p05): sync.js says "Saving…" (not failing) while it tries again, which can take 30 s with no signal (renewing a
  // sign-in), so the banner went away. A failure counts until a send works or nothing waits.
  let bad = false,
    savingAt = 0;
  const syncTxt = () => ((document.querySelector('.syncst') || {}).textContent || '').trim();
  // pass 8 (p20): signal gone but the phone still says online: the sign-in library retries for half a minute while the
  // header says "Saving…", and nothing said "not sent". "Saving…" for over 8 seconds with changes waiting counts too.
  const slowSave = () => savingAt > 0 && Date.now() - savingAt > 8000 && A.sync.changes() > 0;
  const failing = () => {
    if (A.sync.failing() || slowSave()) bad = true;
    else if (bad && (!A.sync.changes() || !/^Saving/.test(syncTxt()))) bad = false;
    return bad;
  };
  // fixp9 (p20): an earlier change still waiting after 4 s means this one waits too (the first seconds before a failure)
  const behind = () => on() && A.sync.changes() > 0 && items().some(x => Date.now() - x.at > 4000);
  const queued = () => on() && (navigator.onLine === false || failing() || behind());
  const dev = () => (A.sharedTablet && A.sharedTablet() ? 'tablet' : 'phone');
  // Storage full (shell.js save): what is typed is only on the screen, and closing the app loses it. Never say "saved" then.
  const full = () => !!(A.storageFull && A.storageFull());
  const WORD = () =>
    full()
      ? 'NOT saved yet: this ' + dev() + ' is full. Keep the app open until the signal is back.'
      : 'Saved on this ' + dev() + '. Sends when the signal is back.';

  // ---------- the toast words ----------
  const CLAIM = /^✓?\s*(?:Sent|Passed on|Saved|Test sent)\b.*?(?:[.!]|\s*✓)(?=\s|$)\s*/;
  // pass 3 (p05): "Stop time sent to the owner." and "✓ Today's numbers passed on." say it later in the first sentence
  const CLAIM2 = /^[^.!✓]*?\b(?:sent|passed on)\b[^.!]*?(?:[.!]|\s*✓)(?=\s|$)\s*/i;
  let said = []; // claims shown while nothing looked wrong: the first save after the signal drops, before it fails
  function savedWord(t) {
    t = String(t == null ? '' : t);
    const kept = /this (device|phone|tablet)|kept here|signal is back|NOT saved|not saved|not sent/i.test(t);
    if (!queued()) {
      if (on() && !kept && (CLAIM.test(t) || CLAIM2.test(t))) said = said.filter(x => Date.now() - x.at < 20000).concat({ t, at: Date.now() });
      return t;
    }
    note(t);
    if (kept) return t;
    t = t.replace(/gets a ping now/, 'gets a ping once it sends');
    let m = /^Saved:\s*/.exec(t);
    if (m) return WORD() + ' ' + t.slice(m[0].length);
    m = /^((?:Clocked (?:in|out)|Logged|Walk-in added|Added)\b[^.!]*[.!])\s*/.exec(t); // fixp9 (p20): "Logged: Author night, 7 came." too
    if (m) return m[1] + ' ' + WORD() + ' ' + t.slice(m[0].length);
    m = CLAIM.exec(t) || CLAIM2.exec(t);
    if (m) return t.length > m[0].length ? WORD() + ' ' + t.slice(m[0].length) : WORD();
    return t;
  }
  // the save just failed: those words change where they still show (a message, a line on the screen)
  function unsay() {
    const L = said.filter(x => Date.now() - x.at < 20000);
    said = [];
    document.querySelectorAll('#toasttray .toast').forEach(el => {
      const s = [...el.childNodes].find(n => n.nodeType === 3 || n.tagName === 'SPAN'),
        x = s && L.find(y => s.textContent.trim() === (A.plain ? A.plain(y.t) : y.t).trim());
      if (x) s.textContent = savedWord(x.t) + (s.nodeType === 3 ? ' ' : '');
    });
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return; // never redraw under someone typing
    A.keepTyped = true;
    A.route();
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
  // pass 3 (p05): not the page's heading ("Good afternoon, Kayla"): the part of the app, in plain words
  const pageName = () => {
    const v = (/^#\/([\w-]+)/.exec(location.hash) || [])[1] || 'home',
      t = A.VIEWS && A.VIEWS[v] && A.VIEWS[v].t;
    return 'A change on ' + String(t || 'Home').replace(/^[^\w]+/, '').slice(0, 30);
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
    named = null, // A.offline.label() from the screen that saves: "Tick: Clock out", "Stop time 5:10 PM"
    prevC = 0; // what waited before the first item here
  // words: a short title (the first 3 words of a request). Kept only on someone's own phone, never on a shared tablet.
  function label(kind, words, anyDevice) {
    const w = String(words || '').trim();
    named = { l: w && (anyDevice || dev() === 'phone') ? kind + ': ' + w.slice(0, 40) : kind, at: Date.now() };
  }
  // fixp9 (p20): one line per part of the app, counted: "Event sign-ups: 2 Here ticks, 1 walk-in" (never names)
  function tally(kind, unit) {
    named = { l: kind, k: kind, u: unit, at: Date.now() };
  }
  const tallySay = x => x.k + ': ' + Object.entries(x.c || {}).map(([u, n]) => n + ' ' + u + (n === 1 ? '' : 's')).join(', ');
  const sizeOf = x => x.n || Object.values(x.c || {}).reduce((a, n) => a + n, 0) || 1;
  function note(t) {
    const hit = LABELS.find(([re]) => re.test(t));
    if (!hit) return;
    lastToast = { l: hit[1], at: Date.now() };
    const it = items()[items().length - 1];
    if (it && !it.fix && it.p === location.hash && Date.now() - it.at < 3000) {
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
        now = Date.now(),
        tl = named && named.k && now - named.at < 1500 ? named : null;
      if (tl) {
        named = null;
        if (!L.length && before > 0) L.push({ at: now, p: '', l: 'Changes from earlier', n: before, fix: 1 });
        let it = L.find(x => x.k === tl.k);
        if (!it) L.push((it = { at: now, p: page, l: tl.k, k: tl.k, c: {}, fix: 1 }));
        it.c[tl.u] = (it.c[tl.u] || 0) + 1;
        it.at = now;
        keep();
        return paint();
      }
      // one tap can save more than once: same page within 4 seconds is the same thing
      if (last && last.p === page && now - last.at < 4000) return;
      const t = named && now - named.at < 1500 ? named.l : lastToast && now - lastToast.at < 1500 ? lastToast.l : '';
      named = null;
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
    return c ? items().reduce((n, x) => n + sizeOf(x), 0) || c : 0;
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
    if (s && /Up to date/.test(s.textContent) && !failing()) seenOk = true;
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
      fails = failing(),
      n = count(),
      stale = !fresh();
    const no = A.outbox ? A.outbox.refused() : 0; // the server turned these down: they stay until someone deals with them
    if (!off && !fails && no) {
      bar.hidden = false;
      bar.className = 'netbar';
      bar.replaceChildren(h('span', null, no + (no === 1 ? ' entry was' : ' entries were') + ' not saved to the store.'), h('div', { class: 'offlist' }, h('ul', null, A.outbox.refusedList())));
      return;
    }
    if (!off && !fails && n) {
      bar.hidden = true; // sending as usual
      return;
    }
    if (!off && !fails) {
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
    // fixp9 (p20): a send on its way after the server answered again says so (not "Can't reach" and "Still not sent")
    const back = !off && (Date.now() - backAt < 20000 || (/^Saving/.test(syncTxt()) && Date.now() - okAt < 15000));
    if (back && /^Still not sent/.test(tryMsg)) tryMsg = '';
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
              L.length ? L.map(x => h('li', null, x.n ? earlier(x.l + ' (' + x.n + ')') : stamp(x.at) + ' ' + (x.k ? tallySay(x) : x.l))) : h('li', null, earlier(n + ' change' + (n === 1 ? '' : 's') + ' from earlier')),
            ),
            h('button', { class: 'btn sm offtry', type: 'button', onclick: tryNow }, 'Try now'),
            tryMsg ? h('span', { class: 'small', role: 'status' }, ' ' + tryMsg) : null,
          )
        : null;
    bar.replaceChildren(h('span', null, words.filter(Boolean).join(' ') + ' '), see || '', box || '');
  }
  // fixp9 (p20): "Changes from earlier" opens to say which parts of the app they are in (made before this list started)
  const AREA = { shifts: 'Clock and schedule', till: 'Drawer', events: 'Events', gift: 'Gift cards and credit', handoff: 'Notes for the next shift', knowhow: 'Questions for the owner', custmem: 'Customer contacts', listorders: 'Holds and orders', requests: 'Requests', inv: 'Stock', exp: 'Expenses', usedin: 'Used books bought', upkeep: 'Checklists', wants: 'Customer wants', notes: 'Notes', people: 'Team' };
  function earlier(t) {
    const ks = A.sync.areas ? A.sync.areas() : [];
    if (!ks.length) return t;
    return h('details', { class: 'offearly' }, h('summary', null, t), h('p', { class: 'small' }, 'Waiting to send from: ' + [...new Set(ks.map(k => AREA[k] || 'other parts'))].join(', ') + '.'));
  }
  // pass 3 (p05): back online, saves were still turned down for a minute ("permission denied"): the sign-in had run
  // out while offline and the sign-in library waits a minute after a failed renewal. shell.js renews it now.
  const renew = () => Promise.resolve(A.renewSignIn ? A.renewSignIn() : 0).catch(() => {});
  // fixp9 (p20): can the server be reached? A small request that needs no sign-in (it never waits on a renewal)
  let okAt = 0;
  const reach = () => {
    const c = window.DESK_CONFIG || {};
    if (navigator.onLine === false || !c.supabaseUrl) return Promise.resolve(false);
    return fetch(String(c.supabaseUrl).replace(/\/$/, '') + '/auth/v1/health', { headers: { apikey: c.supabaseKey || '' }, cache: 'no-store' }).then(
      r => (r.status < 500 ? (okAt = Date.now()) > 0 : false),
      () => false,
    );
  };
  // fixp9 (p20): a Try now with no signal no longer starts a send that fails (each failed send made the next automatic
  // try wait longer, and a sign-in renewal started with no signal held up the send once it was back)
  function tryNow() {
    tryMsg = 'Checking…';
    paint();
    reach().then(ok => {
      if (!ok) {
        tryMsg = 'No signal yet. It sends by itself as soon as it is back.';
        return paint();
      }
      tryMsg = 'Sending…';
      paint();
      renew()
        .then(() => A.sync.push())
        .catch(() => {})
        .then(() => {
          tryMsg = A.sync.changes() ? 'Still not sent. It keeps trying by itself.' : '';
          paint();
        });
    });
  }
  const paint = () => {
    const bar = document.getElementById('netbar');
    if (bar) netbar(bar);
    lines();
  };

  // ---------- a line by Clock out and Finish my drawer while something waits ----------
  const SPOT = /^(Clock out|Finish my drawer|Send my stop time)/; // pass 3 (p05): the checklist's Clock out step too
  let green = 0;
  function lines() {
    const main = document.getElementById('main');
    if (!main) return;
    const n = count(),
      wait = n > 0 && (navigator.onLine === false || failing() || !fresh());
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
    main.querySelectorAll('.checkrow').forEach(r => /\bclock out\b/i.test(r.textContent) && r.offsetParent !== null && spots.push(r));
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
        if (navigator.onLine !== false && A.sync.changes()) renew().then(() => A.sync.push());
      }, ms),
    );
  }
  window.addEventListener('online', back);
  window.addEventListener('offline', paint);
  // pass 3 (p05): some phones and tablets never send the online/offline events: look every 3 seconds too
  let wasOn = navigator.onLine !== false;
  setInterval(() => {
    const now = navigator.onLine !== false;
    if (now === wasOn) return;
    wasOn = now;
    if (now) back();
    else paint();
  }, 3000);
  // a save just failed: what said "Sent" a moment ago says where it really is; a sign-in that ran out is renewed
  let wasQ = false,
    renewAt = 0;
  const onSync = () => {
    if (!/^Saving/.test(syncTxt())) savingAt = 0;
    else if (!savingAt) {
      savingAt = Date.now();
      setTimeout(onSync, 8100);
    }
    const q = queued();
    if (q && !wasQ && said.length) unsay();
    wasQ = q;
    if (q && navigator.onLine !== false && Date.now() - renewAt > 10000) {
      renewAt = Date.now();
      renew();
    }
    paint();
  };
  document.addEventListener('ss-sync', onSync);
  // pass 3 (p05): "Can't reach the server" stayed long after the signal came back (sync.js waits longer after each failed
  // try, up to 2 minutes). fixp9 (p20): while sending fails, a small request every 5 s (every 15 s after 2 minutes) asks
  // whether the server answers; once it does, renew the sign-in, read, and send right away (the browser often never says
  // "online" again when only the signal went).
  let failAt = 0,
    probeAt = 0,
    probing = false;
  setInterval(() => {
    if (!on() || !failing() || !A.sync.changes()) return (failAt = 0);
    const now = Date.now();
    failAt = failAt || now;
    if (probing || navigator.onLine === false || document.visibilityState === 'hidden' || now - probeAt < (now - failAt > 120000 ? 15000 : 4900)) return;
    probeAt = now;
    probing = true;
    reach()
      .then(ok => {
        if (!ok) return;
        backAt = Date.now(); // the banner says "Back online. Sending now…"
        paint();
        return renew()
          .then(() => A.sync.pull())
          .then(() => A.sync.push());
      })
      .catch(() => {})
      .then(() => (probing = false));
  }, 5000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && on() && navigator.onLine !== false && A.sync.changes()) setTimeout(() => A.sync.push(), 800);
  });
  window.addEventListener('hashchange', later);

  Object.assign(A, { savedWord, netbar, onSaved: saved });
  // notSent(area, id): the signal is out and this record is only on this device (a line on the screen says "not sent yet")
  const notSent = (k, id) => queued() && !!id && !!A.sync.onServer && !A.sync.onServer(k, id);
  const held = () => queued() && count() > 0;
  A.offline = { queued, held, notSent, reach, label, tally, where: () => 'this ' + dev(), count, items: () => items().slice(), word: () => (queued() ? WORD() : '') };
  watch();
  paint();

  // ---------- Talk buttons ----------
  // In most browsers talking is turned into words on the internet, and with none the browser may never answer, so a button
  // stayed on "Listening…" for good. Every screen's Talk button goes through here: no answer, it lets go and says to type.
  // It still tries when offline, because some phones turn speech into words by themselves.
  (function talk() {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition,
      P = Rec && Rec.prototype;
    if (!P || typeof P.start !== 'function' || typeof P.addEventListener !== 'function' || P.ssTalk) return;
    const start = P.start;
    let said = 0; // one message, also when a screen starts listening again by itself
    const say = m => {
      if (Date.now() - said < 8000) return;
      said = Date.now();
      setTimeout(() => A.toast(m), 0); // after the screen's own message, so this one stays
    };
    const typeIt = 'Type it instead, or use the microphone on your keyboard.';
    P.ssTalk = true;
    P.start = function () {
      const r = this;
      if (!r.ssWatch) {
        const w = (r.ssWatch = { t: 0 });
        w.wait = ms => {
          clearTimeout(w.t);
          w.t = setTimeout(() => {
            // gone to another screen meanwhile: nothing to say there
            if (location.hash === w.page) say((navigator.onLine === false ? 'Talking needs the internet here. ' : 'Talking is not working right now. ') + typeIt);
            w.ended = false;
            try {
              r.abort();
            } catch (e) {
              // it never started
            }
            // a browser that says nothing at all: tell the screen it is over, so its button comes back
            setTimeout(() => {
              if (w.ended) return;
              r.dispatchEvent(Object.assign(new Event('error'), { error: 'network' }));
              r.dispatchEvent(new Event('end'));
            }, 400);
          }, ms);
        };
        ['start', 'audiostart', 'soundstart', 'speechstart'].forEach(n => r.addEventListener(n, () => (r.continuous ? clearTimeout(w.t) : w.wait(20000))));
        r.addEventListener('result', () => clearTimeout(w.t));
        r.addEventListener('error', e => {
          clearTimeout(w.t);
          if (e.error === 'network') say('Talking needs the internet here. ' + typeIt);
          else if (!r.continuous && (e.error === 'not-allowed' || e.error === 'service-not-allowed')) say('The microphone is blocked. Allow it in the browser. ' + typeIt);
        });
        r.addEventListener('end', () => {
          w.ended = true;
          clearTimeout(w.t);
        });
      }
      r.ssWatch.page = location.hash;
      const out = start.apply(r, arguments);
      r.ssWatch.wait(navigator.onLine === false ? 6000 : 20000); // online: time to read and allow the microphone question
      return out;
    };
  })();
})();
