// Lets the two pages people keep on their home screen without the app (the quick note, jot.html, and the customer's
// rewards card, rewards.html) open with no internet. sw.js does this for the whole app, but it also brings down every
// file of it, which is far too much for a customer's phone. Each page registers this one for itself only:
// page-sw.js?p=jot with the scope jot.html. Online the newest file always wins; the kept copy is only for no signal.
const PAGES = {
  jot: ['./jot.html', './styles.css', './config.js', './stores.js', './jot-link.js', './icons/icon-192.png'],
  rewards: [
    './rewards.html',
    './rewards.css',
    './rewards-app.js',
    './rewards.webmanifest',
    './config.js',
    './stores.js',
    './lib/linkask.js',
    './lib/code128.js',
    './vendor/supabase-js-2.118.0.js',
    './icons/icon-192.png',
  ],
};
const page = new URL(self.location.href).searchParams.get('p'),
  FILES = PAGES[page] || [],
  CACHE = 'stube-page-' + page;
const at = u => new URL(u, self.registration.scope).href;
const plain = u => u.replace(/[?#].*$/, '');

self.addEventListener('install', e => {
  // one file at a time: a missing one must not empty the rest
  const keep = c => Promise.all(FILES.map(u => c.add(new Request(at(u), { cache: 'no-cache' })).catch(() => {})));
  e.waitUntil(
    caches
      .open(CACHE)
      .then(keep)
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request;
  // only this page's own files; a question to the store's server is never answered from a copy
  if (req.method !== 'GET' || !FILES.some(u => at(u) === plain(req.url))) return;
  e.respondWith(answer(req));
});
async function answer(req) {
  const url = plain(req.url);
  const kept = () => caches.match(url, { ignoreSearch: true });
  const fresh = fetch(req.mode === 'navigate' ? req.url : req, { cache: 'no-cache' }).then(res => {
    if (res.ok) {
      const copy = res.clone();
      caches
        .open(CACHE)
        .then(c => c.put(url, copy))
        .catch(() => {});
    }
    return res;
  });
  // a weak signal can hang for a minute with a customer waiting: after 4 seconds the kept copy opens
  const slow = new Promise(r => setTimeout(r, 4000)).then(kept);
  const first = await Promise.race([fresh.catch(() => null), slow]);
  return first || (await kept()) || fresh;
}
