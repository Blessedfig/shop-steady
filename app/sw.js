// Service worker for the installed app. Network first (revalidating with the server every time), so staff always get the latest version;
// the cached copy is used only when the device is offline. Sign-in and data calls (other origins) are never cached.
// Bump CACHE every release, and list every file the app needs offline in SHELL.
const CACHE = 'shop-steady-v341';
const SHELL = ['./samename.js', './listen.js', './fastorder.js', './fastscreen.js', './desk.js', './plancost.js', './plancal.js', './meetings-data.js', './lib/minutes.js', './meetings.js', './heard-data.js', './heard.js', './access.js', './easysetup.js', './okdrafts.js', './posguide-data.js', './posguide.js', './customer-order.js', './sale-ask.js', './trace.js', './restock.js', './household.js', './socialhub.js', './website.js', './receiptread.js', './evidence-data.js', './backing.js', './credits-data.js', './credits.js', './knowhow-data.js', './knowhow.js', './facts-data.js', './facts.js', './space-data.js', './space.js', './wantbook.js', './art/emotes/june-happy.webp', './art/emotes/june-thinking.webp', './art/emotes/june-worried.webp', './art/emotes/june-celebrating.webp', './reorder.js', './reinvest.js', './', './index.html', './styles.css', './config.js', './shell.js', './areas.js', './scan.js', './data.js', './inventory.js', './setup.js', './start.js', './checkout.js', './shifts.js', './payperiod.js', './voice.js', './count.js', './people.js', './notes.js', './taxlog.js', './receive.js', './allin.js', './keepstock.js', './trends-data.js', './trends.js', './bookmix.js', './shelf.js', './till.js', './inbox.js', './shopify.js', './ask.js', './hr.js', './hiretrust-data.js', './hiretrust.js', './decide.js', './weekly.js', './daysales.js', './frontdesk.js', './training.js', './books.js', './events.js', './calendar.js', './quests.js', './social.js', './safety.js', './trial.js', './handoff.js', './skills.js', './cashflow.js', './compare-data.js', './compare.js', './bills.js', './mailwatch.js', './custmem.js', './listorder.js', './independence.js', './sync.js', './sw-register.js', './payroll.js', './ripple.js', './opps-data.js', './opportunities.js', './yearend.js', './records.js', './takeover.js', './ramp.js', './june.js', './fix.js', './catalog.js', './orders.js', './jot.js', './notify.js', './jot.html', './jot-link.js', './rewards.js', './rewards.html', './rewards-app.js', './rewards.css', './rewards.webmanifest', './bizinfo.js', './guides-data.js', './guides.js', './papers-data.js', './papers.js', './sitcom-data.js', './sitcom-episodes.js', './sitcom-guides.js', './sitcom-ramp.js', './why-data.js', './why.js', './fillin-data.js', './fillin.js', './sitcom.js', './basics-data.js', './cues-data.js', './counter-data.js', './backroom-data.js', './counter.js', './basics.js', './learn-data.js', './learnkit.js', './region-data.js', './stories-data.js', './stories.js', './shift-data.js', './lib/ripple.js', './lib/ripple.css', './lib/pw.js', './lib/fixrules.js', './lib/idle.js', './vendor/supabase-js-2.118.0.js', './manifest.webmanifest', './icons/icon-192.png', './icons/favicon-32.png', './icons/favicon-16.png', './icons/apple-touch-icon.png', './lib/code128.js', './art/faces/walt.webp', './art/faces/sam.webp', './art/faces/june.webp', './art/faces/margot.webp', './art/faces/roscoe.webp', './art/faces/augustus.webp', './ownerexit.js', './security-data.js', './security.js', './connectai.js', './connectai-data.js', './okay.js', './okay-data.js', './connect-ai.html', './connect-ai.js', './biztypes-data.js', './biztypes.js', './later.js', './phone.js', './storeway.js', './art/icons/home.webp', './art/icons/money.webp', './art/icons/people.webp', './art/icons/stock.webp', './art/icons/grow.webp', './art/icons/learn.webp', './art/icons/settings.webp', './art/icons/checklists.webp', './art/icons/cwant.webp', './art/icons/pickup.webp', './art/icons/checkin.webp', './art/icons/till.webp', './art/icons/schedule.webp', './art/icons/clock.webp', './art/icons/jot.webp', './art/icons/ask.webp', './art/icons/handoff.webp', './art/icons/teamvoice.webp', './art/icons/quests.webp', './art/icons/training.webp', './art/icons/knowhow.webp', './art/icons/skills.webp', './art/icons/handbook.webp', './art/icons/scan.webp', './art/icons/orders.webp', './art/icons/vendors.webp', './art/icons/custmem.webp', './art/icons/bills.webp', './art/icons/taxlog.webp', './art/icons/safety.webp', './golive.js', './stock-data.js', './choose-data.js', './counter-rules-data.js', './neighbors-data.js', './wisdom-data.js', './kidstore-data.js', './lib/ripple-owner.js', './basics-owner-data.js', './sitcom-owner-episodes.js', './govpath-data.js', './govpath.js', './social-learn-data.js', './setup-learn-data.js', './glance.js', './duties-data.js', './duties.js', './changeline-data.js', './changeline.js', './staysafe.js', './staysafe-data.js', './emergency-data.js', './timing.js', './referee-data.js', './referee.js', './away.js', './intake-data.js', './intake.js', './usedin.js', './oneoff.js', './talkorder.js', './aichats-data.js', './aichats.js', './rental-data.js', './units.js', './upkeep-data.js', './upkeep.js', './turnover.js', './staymoney.js', './stack.js', './runweek.js', './capital-data.js', './capital.js', './bizplan-data.js', './bizplan.js', './buybudget.js', './storesim.js', './register.js', './booklookup.js', './stores.js', './store.html', './store-open.js'];

self.addEventListener('install', e => {
  // One missing file makes addAll fail as a whole, so cache each file on its own: a bad entry can't empty the offline copy.
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(err => console.warn('Offline copy skipped', u, err)))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    // no-cache: always ask the server whether the file changed, so a new release shows on the next load
    // instead of waiting out the browser's 10-minute GitHub Pages cache.
    // A page navigation can't be re-wrapped with options, so fetch it by URL.
    (req.mode === 'navigate' ? fetch(req.url, {cache: 'no-cache', credentials: 'same-origin'}) : fetch(req, {cache: 'no-cache'})).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, {ignoreSearch: true}).then(r => r || caches.match('./index.html')))
  );
});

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
