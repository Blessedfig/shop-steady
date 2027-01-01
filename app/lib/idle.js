// Shared safety guard for the Owner Desk and the test app.
// 1) Automatic sign-out after a long stretch without use (security habit; set to one shift for now).
//    Activity is shared across tabs on this device. Sign-out is "local": other devices stay signed in.
//    "Stay signed in on this device" (on by default, Sign-in safety screen) skips it on a personal phone or
//    computer. A shared device (store mode, or marked shared on the time clock) always keeps the limit.
//    One exception (Jan 2027): a tablet locked in Store mode, signed in with a login of the lowest level (staff), goes
//    7 days. It opens on the PIN pad, and it signed itself out every night, so the opener could not clock in. See week().
// 2) Refuses to run inside another site's frame (clickjacking guard; GitHub Pages cannot send a frame header).
(function () {
  if (window.top !== window.self) {
    document.documentElement.style.display = 'none';
    try {
      window.top.location = window.self.location.href;
    } catch (e) {}
  }
  const LIMIT_MS = 12 * 60 * 60 * 1000; // 12 hours. Shorten (for example to 15 minutes plus a quick unlock) before storing any customer or payment data.
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000; // only for week(), below
  const KEY = 'ss-last-active';
  const WEEK = 'ss-store-week'; // the sign-in (user id) the database said is staff, while this tablet stood locked in Store mode
  const NOTE = 'ss-idle-signed-out';
  const STAY = 'ss-stay-signed-in'; // '0' = off. Missing = on.
  const flag = k => {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  };
  const shared = () => !!flag('shop-steady-kiosk') || flag('shop-steady-shared') === '1';
  const stayOn = () => flag(STAY) !== '0';
  const keeps = () => stayOn() && !shared();
  const setStay = on => {
    try {
      on ? localStorage.removeItem(STAY) : localStorage.setItem(STAY, '0');
    } catch (e) {}
  };
  const now = () => Date.now();
  const drop = k => {
    try {
      localStorage.removeItem(k);
    } catch (e) {}
  };
  // Someone's PIN is open on this tablet: then it is not locked, and the 12 hours count.
  const pinOpen = () => {
    try {
      return !!(window.SSApp && SSApp.state && SSApp.state().kioskWho);
    } catch (e) {
      return true;
    }
  };
  const week = () => !!flag('shop-steady-kiosk') && !!flag(WEEK) && !pinOpen();
  const limit = () => (week() ? WEEK_MS : LIMIT_MS);
  const last = () => {
    try {
      return +localStorage.getItem(KEY) || 0;
    } catch (e) {
      return 0;
    }
  };
  // Is a sign-in kept on this device, readable right now or not (offline, an old one can't be renewed)?
  const kept = () => {
    try {
      for (let i = 0; i < localStorage.length; i++)
        if (/^sb-.+-auth-token$/.test(localStorage.key(i) || '') && localStorage.getItem(localStorage.key(i)))
          return true;
      return false;
    } catch (e) {
      return true;
    }
  };
  let wrote = 0;
  // The idle timer keeps its time while offline: past the limit, a tap does not start it again.
  const touch = () => {
    const t = now();
    if (t - wrote < 60000) return;
    if (stale() && kept()) return;
    wrote = t;
    try {
      localStorage.setItem(KEY, String(t));
    } catch (e) {}
  };
  const stale = () => {
    const l = last();
    return !keeps() && l > 0 && now() - l > limit();
  };

  // Said once, on the sign-in page. The line used to wait in this tab when the sign-out happened while the app opened, and
  // came up hours later, with someone signed in and working (Jan 2027): with a session it is dropped.
  async function notice(sb) {
    let seen = null;
    try {
      seen = sessionStorage.getItem(NOTE);
      sessionStorage.removeItem(NOTE);
    } catch (e) {}
    if (!seen || (await hasSession(sb))) return;
    const n = document.createElement('div');
    n.setAttribute('role', 'status');
    n.textContent =
      'You were signed out after ' + (seen === 'week' ? '7 days' : '12 hours') + ' without use. Please sign in again.';
    n.style.cssText =
      'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);max-width:calc(100% - 32px);background:#E4EEE7;color:#1A2A22;border:1px solid #BFD2C5;border-radius:12px;padding:.8rem 1rem;font:inherit;z-index:1500;box-shadow:0 10px 30px -15px rgba(20,50,35,.5)';
    document.body.appendChild(n);
    setTimeout(() => n.remove(), 12000);
  }

  async function sessionOf(sb) {
    try {
      const { data } = await sb.auth.getSession();
      return (data && data.session) || null;
    } catch (e) {
      return null;
    }
  }
  const hasSession = async sb => !!(await sessionOf(sb));
  const uidOf = s => (s && s.user && s.user.id) || '';
  // Is this sign-in's own level staff? true or false from the database; null when it can't say right now. It asks for the
  // listed level: my_role also answers staff for an owner who still owes the two-step code.
  async function lowest(sb) {
    try {
      const r = await Promise.race([sb.rpc('mfa_status'), new Promise(ok => setTimeout(() => ok(null), 5000))]);
      if (!r || r.error) return null;
      return !!r.data && r.data.listed_role === 'staff';
    } catch (e) {
      return null;
    }
  }
  // The store tablet says it is locked on the PIN pad (shifts.js). locked: store mode is on and an owner or a manager has
  // a PIN, so nobody leaves store mode without one.
  let asked = 0;
  async function storeLocked(sb, locked) {
    if (!locked || !flag('shop-steady-kiosk')) return drop(WEEK);
    if (flag(WEEK) && now() - asked < 10 * 60 * 1000) return;
    asked = now();
    const low = await lowest(sb);
    if (low === null) return;
    const id = low ? uidOf(await sessionOf(sb)) : '';
    if (!id || !flag('shop-steady-kiosk')) return drop(WEEK);
    try {
      localStorage.setItem(WEEK, id);
    } catch (e) {}
  }
  // Time to sign out? Past 12 hours the longer limit holds only for the very sign-in it was given to, and only while the
  // database still says staff (raised to a higher level or taken off the team meanwhile: the 12 hours count).
  async function lapsed(sb) {
    if (stale()) return true;
    if (!week() || !(last() > 0) || now() - last() <= LIMIT_MS) return false;
    const s = await sessionOf(sb);
    if (!s) return false;
    if (uidOf(s) === flag(WEEK) && (await lowest(sb)) !== false) return false;
    drop(WEEK);
    return true;
  }
  async function signOutIdle(sb) {
    if (!(await hasSession(sb))) {
      if (kept()) return false; // can't be read now: the time stands, and the next check signs out
      try {
        localStorage.setItem(KEY, String(now()));
      } catch (e) {}
      return false;
    }
    try {
      sessionStorage.setItem(NOTE, week() ? 'week' : '1');
    } catch (e) {}
    drop(KEY);
    drop(WEEK);
    try {
      await sb.auth.signOut({ scope: 'local' });
    } catch (e) {}
    return true;
  }

  // Call right after createClient and before reading the session. Resolves once a stale session is cleared.
  async function guard(sb) {
    const say = () => notice(sb);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', say);
    else say();
    ['pointerdown', 'keydown', 'touchstart', 'scroll'].forEach(ev => addEventListener(ev, touch, { passive: true }));
    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState !== 'visible') return;
      if (await lapsed(sb)) {
        if (await signOutIdle(sb)) location.reload();
      } else touch();
    });
    const check = async () => {
      if ((await lapsed(sb)) && (await signOutIdle(sb))) location.reload();
    };
    setInterval(check, 5 * 60 * 1000);
    addEventListener('online', check);
    // A fresh sign-in link in the address counts as activity, so it is never undone.
    if (/access_token=/.test(location.hash)) {
      try {
        localStorage.setItem(KEY, String(now()));
      } catch (e) {}
      return;
    }
    if (await lapsed(sb)) {
      if (await signOutIdle(sb)) say();
    } else if (!last()) {
      try {
        localStorage.setItem(KEY, String(now()));
      } catch (e) {}
    }
  }
  window.SSIdle = { guard, LIMIT_MS, WEEK_MS, stayOn, setStay, shared, keeps, week, storeLocked };
})();
