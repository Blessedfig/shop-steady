// Registers the service worker so the app can be installed (PWA) and opens offline.
if ('serviceWorker' in navigator)
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

// For whoever opens the developer console: a hello from the back room, and the way to the code.
// (A tip of the hat to `hello, world`, Kernighan and Ritchie, 1978.)
console.info(
  '%cDowntown Stube%c\nPull up a chair, the back room is open.\n\nCurious how it works? Start with docs/ARCHITECTURE.md:\nhttps://github.com/Blessedfig/shop-steady/blob/main/docs/ARCHITECTURE.md\nThe people this stands on: THANKS.md. Prost!',
  'font:20px Shrikhand, Georgia, serif; color:#F2C14E; background:#1B4332; padding:4px 12px; border-radius:6px',
  'font:14px/1.5 system-ui, sans-serif; color:inherit',
);

// A tab left open for hours keeps running the version it loaded. Every few minutes, and when the app comes back to
// the screen, check whether a new release is out (sw.js names it) and offer a one-tap update. Updating keeps your
// place: the screen, where you were on it and the sections you opened come back after the reload (shell.js).
// Pull down from the top of any screen (phones) to check for a new version and fetch the latest shared records.
(function () {
  const rel = () =>
    fetch('sw.js', { cache: 'no-store' })
      .then(r => (r.ok ? r.text() : ''))
      .then(t => (t.match(/CACHE = '([^']+)'/) || [])[1] || '')
      .catch(() => '');
  let mine = null,
    shown = false;
  const update = () => {
    const go = () => location.reload();
    if (!('serviceWorker' in navigator)) return go();
    navigator.serviceWorker
      .getRegistration()
      .then(r => (r ? r.update() : null))
      .catch(() => {})
      .then(go, go);
  };
  // true when a newer release than the one running is out
  async function check() {
    const r = await rel();
    if (!r) return false;
    if (mine === null) {
      mine = r;
      return false;
    }
    if (r === mine) return false;
    if (!shown) banner();
    return true;
  }
  function banner() {
    shown = true;
    const bar = document.createElement('div');
    bar.className = 'ss-update';
    bar.setAttribute('role', 'status');
    bar.style.cssText =
      'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;background:#1c3d2e;color:#fff;padding:.7rem 1rem;border-radius:12px;box-shadow:0 4px 18px rgba(0,0,0,.25);display:flex;gap:.8rem;align-items:center;max-width:calc(100% - 32px);font:600 .95rem/1.3 system-ui,sans-serif';
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Update now';
    b.style.cssText =
      'background:#e8b84a;color:#1c3d2e;border:0;border-radius:99px;padding:.5rem 1rem;font:inherit;cursor:pointer;white-space:nowrap';
    b.addEventListener('click', update);
    bar.append('A new version of the app is ready. You stay on this screen.', b);
    document.body.append(bar);
  }
  window.addEventListener('load', check);
  setInterval(check, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });

  // ---- pull down to refresh (phones) ----
  async function refresh() {
    if (await check()) return update();
    const A = window.SSApp;
    try {
      if (A && A.sync && A.sync.pull) await A.sync.pull();
    } catch (e) {}
    if (A && A.route) A.route();
    if (A && A.toast) A.toast('Up to date.');
  }
  let y0 = null,
    tip = null,
    far = 0;
  const NEED = 80;
  const busy = t => t && t.closest && t.closest('input,textarea,select,[contenteditable],.sc-track,.tablewrap,dialog');
  document.addEventListener(
    'touchstart',
    e => {
      y0 = window.scrollY <= 0 && e.touches.length === 1 && !busy(e.target) ? e.touches[0].clientY : null;
      far = 0;
    },
    { passive: true },
  );
  document.addEventListener(
    'touchmove',
    e => {
      if (y0 == null) return;
      far = e.touches[0].clientY - y0;
      if (far < 10 || window.scrollY > 0) {
        if (tip) tip.style.opacity = '0';
        return;
      }
      if (!tip) {
        tip = document.createElement('div');
        tip.className = 'ss-pull';
        tip.setAttribute('aria-hidden', 'true');
        tip.style.cssText =
          'position:fixed;left:50%;top:calc(env(safe-area-inset-top, 0px) + 8px);transform:translateX(-50%);z-index:9999;background:#1c3d2e;color:#fff;padding:.4rem .9rem;border-radius:99px;font:600 .85rem/1.3 system-ui,sans-serif;transition:opacity .15s;pointer-events:none';
        document.body.append(tip);
      }
      tip.style.opacity = '1';
      tip.textContent = far >= NEED ? 'Let go to refresh' : 'Pull to refresh';
    },
    { passive: true },
  );
  document.addEventListener('touchend', () => {
    if (tip) tip.style.opacity = '0';
    const go = y0 != null && far >= NEED && window.scrollY <= 0;
    y0 = null;
    far = 0;
    if (go) refresh();
  });
  window.SSUpdate = { check, refresh, update };
})();
