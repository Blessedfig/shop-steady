// Service worker for the installed app. Every opening asks the server one small question: is this release still the
// newest? If so, the whole app comes from this device at once; if a newer one is out, every file comes from the server,
// so staff always get the latest version on the next load, as before. No internet: the copy on the device.
// (Until Dec 24 2026 each opening asked about all 200 files one by one.) Sign-in and data calls (other origins) are never cached.
//
// Every release: list each file the app needs offline in SHELL, then run  node tools/stamp-release.mjs . It raises the
// number in CACHE and writes STAMP, the fingerprint of all SHELL files together. The copy on a device is trusted only
// after its files add up to that fingerprint (seal), so a half-updated or mixed copy is never used while online.
const CACHE = 'shop-steady-v477';
const STAMP = 'df67d2770859f060';
const SHELL = ['./offline.js', './outbox.js', './samename.js', './listen.js', './fastorder.js', './sellers.js', './findit.js', './hearing.js', './paylink.js', './hear-worklet.js', './fastscreen.js', './desk.js', './plancost.js', './plancal.js', './meetings-data.js', './lib/minutes.js', './lib/linkask.js', './lib/bankfile.js', './moneymap.js', './myday.js', './meetings.js', './heard-data.js', './heard.js', './access.js', './doors.js', './easysetup.js', './lib/bringin-read.js', './bringin.js', './okdrafts.js', './posguide-data.js', './posguide.js', './customer-order.js', './sale-ask.js', './trace.js', './restock.js', './household.js', './socialhub.js', './website.js', './receiptread.js', './evidence-data.js', './backing.js', './credits-data.js', './credits.js', './knowhow-data.js', './knowhow.js', './facts-data.js', './facts.js', './space-data.js', './space.js', './wantbook.js', './art/emotes/june-happy.webp', './art/emotes/june-thinking.webp', './art/emotes/june-worried.webp', './art/emotes/june-celebrating.webp', './reorder.js', './reinvest.js', './', './index.html', './styles.css', './config.js', './shell.js', './areas.js', './scan.js', './data.js', './inventory.js', './takeout.js', './setup.js', './start.js', './checkout.js', './shifts.js', './payperiod.js', './voice.js', './count.js', './people.js', './notes.js', './taxlog.js', './receive.js', './allin.js', './keepstock.js', './trends-data.js', './trends.js', './bookmix.js', './shelf.js', './till.js', './inbox.js', './shopify.js', './ask.js', './hr.js', './hiretrust-data.js', './hiretrust.js', './decide.js', './weekly.js', './daysales.js', './frontdesk.js', './training.js', './books.js', './events.js', './calendar.js', './quests.js', './social.js', './safety.js', './trial.js', './handoff.js', './skills.js', './cashflow.js', './compare-data.js', './compare.js', './bills.js', './owed.js', './mailwatch.js', './custmem.js', './listorder.js', './independence.js', './sync.js', './sw-register.js', './payroll.js', './ripple.js', './opps-data.js', './opportunities.js', './yearend.js', './records.js', './takeover.js', './ramp.js', './june.js', './fix.js', './catalog.js', './orders.js', './jot.js', './notify.js', './jot.html', './jot-link.js', './rewards.js', './rewards.html', './rewards-app.js', './rewards.css', './rewards.webmanifest', './bizinfo.js', './guides-data.js', './guides.js', './papers-data.js', './papers.js', './sitcom-data.js', './sitcom-episodes.js', './sitcom-guides.js', './sitcom-ramp.js', './why-data.js', './why.js', './fillin-data.js', './fillin.js', './sitcom.js', './basics-data.js', './cues-data.js', './counter-data.js', './backroom-data.js', './counter.js', './basics.js', './learn-data.js', './learnkit.js', './region-data.js', './stories-data.js', './stories.js', './shift-data.js', './lib/ripple.js', './lib/ripple.css', './lib/pw.js', './lib/fixrules.js', './lib/idle.js', './vendor/supabase-js-2.118.0.js', './manifest.webmanifest', './icons/icon-192.png', './icons/favicon-32.png', './icons/favicon-16.png', './icons/apple-touch-icon.png', './lib/code128.js', './art/faces/walt.webp', './art/faces/sam.webp', './art/faces/june.webp', './art/faces/margot.webp', './art/faces/roscoe.webp', './art/faces/augustus.webp', './ownerexit.js', './security-data.js', './security.js', './connectai.js', './connectai-data.js', './okay.js', './okay-data.js', './connect-ai.html', './connect-ai.js', './biztypes-data.js', './biztypes.js', './later.js', './phone.js', './storeway.js', './art/icons/home.webp', './art/icons/money.webp', './art/icons/people.webp', './art/icons/stock.webp', './art/icons/grow.webp', './art/icons/learn.webp', './art/icons/settings.webp', './art/icons/checklists.webp', './art/icons/cwant.webp', './art/icons/pickup.webp', './art/icons/checkin.webp', './art/icons/till.webp', './art/icons/schedule.webp', './art/icons/clock.webp', './art/icons/jot.webp', './art/icons/ask.webp', './art/icons/handoff.webp', './art/icons/teamvoice.webp', './art/icons/quests.webp', './art/icons/training.webp', './art/icons/knowhow.webp', './art/icons/skills.webp', './art/icons/handbook.webp', './art/icons/scan.webp', './art/icons/orders.webp', './art/icons/vendors.webp', './art/icons/custmem.webp', './art/icons/bills.webp', './art/icons/taxlog.webp', './art/icons/safety.webp', './golive.js', './stock-data.js', './lib/ripple-owner.js', './basics-owner-data.js', './sitcom-owner-episodes.js', './govpath-data.js', './govpath.js', './social-learn-data.js', './setup-learn-data.js', './glance.js', './duties-data.js', './duties.js', './changeline-data.js', './changeline.js', './staysafe.js', './staysafe-data.js', './emergency-data.js', './timing.js', './referee-data.js', './referee.js', './away.js', './intake-data.js', './intake.js', './usedin.js', './gift.js', './oneoff.js', './talkorder.js', './aichats-data.js', './aichats.js', './rental-data.js', './units.js', './upkeep-data.js', './upkeep.js', './turnover.js', './staymoney.js', './stack.js', './runweek.js', './capital-data.js', './capital.js', './bizplan-data.js', './bizplan.js', './buybudget.js', './storesim.js', './register.js', './booklookup.js', './stores.js', './store.html', './store-open.js', './firststock-data.js', './firststock.js', './step-pics-data.js', './expert.js', './series.js', './openshop.js'];

const at = u => new URL(u, self.registration.scope).href;
const OURS = new Set(SHELL.map(at));
const SEAL = at('./sealed-' + STAMP); // a note in the cache: these files are exactly this release
const plain = url => url.split(/[?#]/)[0]; // icons carry ?v=, pages ?store= or ?demo

// All SHELL files read back in order and fingerprinted, the same way tools/stamp-release.mjs does it.
async function seal() {
  const c = await caches.open(CACHE);
  const files = await Promise.all(SHELL.map(async u => { const r = await c.match(at(u)); return r ? r.arrayBuffer() : null; }));
  if (files.includes(null)) return false;
  const hex = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
  const each = await Promise.all(files.map(hex));
  if ((await hex(new TextEncoder().encode(each.join('\n')))).slice(0, 16) !== STAMP) return false;
  await c.put(SEAL, new Response('ok'));
  return true;
}
let sealed = null; // remembered while this worker runs; the note in the cache outlives it
const isSealed = () => sealed || (sealed = caches.open(CACHE).then(c => c.match(SEAL)).then(r => !!r, () => false));
// The first try at install can miss (a file from the last release was still on its way out of the web host): try again
// once per run, a little after an opening, when the files fetched by that opening are in the cache.
let retried = false;
async function sealLater() {
  if (retried || await isSealed()) return;
  retried = true;
  await new Promise(r => setTimeout(r, 8000));
  if (await seal().catch(() => false)) sealed = Promise.resolve(true);
}

// Is this release still the newest? Asked at each opening and remembered for a minute for the files that follow.
// No answer in time, no internet, or an answer that isn't our file (a hotel's sign-in page): use the copy we have.
let asked = null;
function newest(fresh) {
  if (!fresh && asked && Date.now() - asked.when < 60000) return asked.answer;
  const look = fetch(at('./sw.js'), {cache: 'no-cache'}).then(r => (r.ok ? r.text() : ''))
    .then(t => { const m = t.match(/STAMP = '([^']+)'/); return !m || m[1] === STAMP; }).catch(() => true);
  const answer = Promise.race([look, new Promise(r => setTimeout(() => r(true), 2500))]);
  asked = {when: Date.now(), answer};
  return answer;
}

self.addEventListener('install', e => {
  // One missing file makes addAll fail as a whole, so cache each file on its own: a bad entry can't empty the offline copy.
  // no-cache: never an older file out of the browser's own cache.
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, {cache: 'no-cache'})).catch(err => console.warn('Offline copy skipped', u, err)))))
    .then(() => seal().catch(() => false)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && !k.startsWith('stube-page-')).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const page = req.mode === 'navigate';
  e.respondWith(answer(req, page));
  if (page) e.waitUntil(sealLater());
});
async function answer(req, page) {
  const url = plain(req.url), ours = OURS.has(url), whole = ours && await isSealed();
  if (whole && await newest(page)) {
    const kept = await caches.open(CACHE).then(c => c.match(url)).catch(() => null);
    if (kept) return kept;
  }
  try {
    // no-cache: always ask the server whether the file changed, so a new release shows on the next load
    // instead of waiting out the browser's 10-minute GitHub Pages cache.
    // A page navigation can't be re-wrapped with options, so fetch it by URL.
    const res = await (page ? fetch(req.url, {cache: 'no-cache', credentials: 'same-origin'}) : fetch(req, {cache: 'no-cache'}));
    // A newer release's files stay out of this release's copy: the new worker keeps its own.
    if (res.ok && !whole) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(ours ? url : req, copy)).catch(() => {}); }
    return res;
  } catch (err) {
    return (await caches.match(req, {ignoreSearch: true})) || caches.match('./index.html');
  }
}

// Phone alerts with the app closed (Web Push, supabase/functions/push-send): show what the server sent.
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch(err) { d = {body: e.data && e.data.text()}; }
  e.waitUntil(self.registration.showNotification(d.title || 'Downtown Stube', {body: d.body || '', tag: d.tag || 'stube',
    icon: 'icons/icon-192.png?v=lit', badge: 'icons/favicon-32.png?v=lit', data: {href: d.href || '#/home'}}));
});

// Alerts (notify.js): tapping one opens the app, or brings it forward, on the right screen.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const href = (e.notification.data && e.notification.data.href) || '#/home';
  const url = new URL(self.registration.scope).href.replace(/#.*$/, '') + href;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(list => {
    const win = list.find(c => c.url.startsWith(self.registration.scope));
    if (win) { win.navigate ? win.navigate(url).catch(() => {}) : null; return win.focus(); }
    return self.clients.openWindow(url);
  }));
});
