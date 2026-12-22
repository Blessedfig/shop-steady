// Shared by the Downtown Stube POS buttons: talking to the backend (Supabase Edge Function pos-api) and the plain-words
// helpers the screens use. No Shopify or Preact imports here, so tests run it in Node.
export const API = 'https://rtgpxuiwcdfdpnepfnoy.supabase.co/functions/v1/pos-api';

// One call to the backend. getToken = shopify.session.getSessionToken (Shopify signs it for our app and this store).
export async function call(getToken, body, fetchFn) {
  const f = fetchFn || fetch;
  let token = '';
  try { token = await getToken(); } catch (e) { token = ''; }
  if (!token) return { error: 'Shopify didn\'t give this button a sign-in. Close it and open it again.' };
  let r;
  try { r = await f(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body) }); }
  catch (e) { return { error: 'No internet right now. Write it down and try again in a minute.' }; }
  let j = {};
  try { j = await r.json(); } catch (e) { j = {}; }
  if (!r.ok || j.error) return { error: WORDS[j.error] || ('Something went wrong (' + (j.error || r.status) + '). Write it down and tell the owner.') };
  return j;
}
export const WORDS = {
  'not-configured': 'The store\'s server isn\'t set up for the POS buttons yet. Tell the owner.',
  signin: 'Shopify\'s sign-in for this button didn\'t check out. Close it and open it again.',
  'wrong-store': 'This button is connected to a different store. Tell the owner.',
  busy: 'Someone saved at the same moment. Tap Save again.',
  'no-title': 'Type what they want first.',
  plan: 'Your Downtown Stube plan doesn\'t include this button. The owner can change the plan in Shopify admin > Apps > Downtown Stube.',
  'not-found': 'That order isn\'t on the list any more. Close this and open it again.',
  'bad-move': 'That step doesn\'t fit where this order is. Close this and open it again.',
};

export const money = n => n == null || isNaN(n) ? '?' : '$' + (+n).toFixed(2);
export const pct = m => m == null ? '?' : Math.round(m * 100) + '%';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function day(iso) { if (!iso) return ''; const d = new Date(iso + 'T12:00:00'); return DAY[d.getDay()] + ' ' + MON[d.getMonth()] + ' ' + d.getDate(); }

// One option, said plainly: "Faire · costs $13.49 with shipping · 46% margin · here about Fri Jan 2 · in time"
export function optionLine(o) {
  if (!o) return '';
  const bits = [o.t];
  bits.push(o.cost == null ? 'type the price with shipping' : 'costs ' + money(o.cost) + (o.ship ? ' (incl. ' + money(o.ship) + ' shipping)' : ' with shipping'));
  if (o.margin != null) bits.push(pct(o.margin) + ' margin' + (o.margin < 0.5 ? ' (under 50%)' : ''));
  if (o.at) bits.push('here about ' + day(o.at));
  if (o.fit) bits.push(o.fit === 'late' ? 'TOO LATE' : o.fit === 'tight' ? 'just in time' : 'in time');
  return bits.join(' · ');
}

// The quote screen, worked out from the backend's answer: what to show first and what to say.
export function quoteView(q, chosenId) {
  if (!q) return null;
  const opts = q.options || [];
  const chosen = opts.find(o => o.id === (chosenId || q.pick)) || null;
  const charge = chosen ? chosen.charge : q.price;
  const shelf = q.shelf && q.shelf.here > 0 ? q.shelf.here + ' on the shelf now. Walk them to it before ordering.' : '';
  const warn = q.noneInTime && q.needBy ? 'Nothing gets here by ' + day(q.needBy) + '. Tell them the soonest date, or offer something on the shelf.'
    : q.noneOk ? 'Nothing keeps a 50% margin at the cover price. The price shown is raised to keep it; the owner can OK less.' : '';
  const tags = [q.needBy ? 'Needs it by ' + day(q.needBy) : 'No rush', q.usedOk ? 'Used is OK' : 'New only'];
  const say = chosen ? 'It\'s ' + money(charge) + (chosen.used ? ' for a used copy' : ' new') + ', and it should be here about ' + day(chosen.at) + '.' : '';
  return { chosen, charge, shelf, warn, tags, say, others: opts.filter(o => o !== chosen), raised: chosen && q.list && charge > q.list + 0.001 };
}

// Deposit: the store's share of the price, rounded to whole dollars (easy to ring), never more than the price.
export const depositFor = (price, share) => Math.min(+price || 0, Math.ceil((+price || 0) * (share == null ? 0.5 : share)));

// ---------- Special orders board ----------
// The next step for an order at each stage: [move, button words]. Money never moves here: the deposit is rung in POS.
export const NEXT = {
  request: [['ordered', 'I ordered it'], ['paid', 'Deposit paid']],
  buying: [['ordered', 'I ordered it'], ['paid', 'Deposit paid']],
  ordered: [['here', 'It came in']],
  here: [['told', 'I told them'], ['picked', 'Picked up']],
  told: [['picked', 'Picked up']],
};
// One line under the title: who, price, where it's coming from and when.
export function orderLine(o) {
  const bits = [];
  if (o.name) bits.push(o.name);
  if (o.price) bits.push(money(o.price) + (o.deposit ? (o.paid ? ', ' + money(o.deposit) + ' paid' : ', deposit ' + money(o.deposit) + ' not paid') : ''));
  if (o.from) bits.push(o.from + (o.ref ? ' #' + o.ref : ''));
  if (o.due && (o.stage === 'ordered' || o.stage === 'buying')) bits.push('due ' + day(o.due));
  if (o.needBy) bits.push('needs it by ' + day(o.needBy));
  return bits.join(' · ');
}
// Tile words: the alarms count, or how many are open.
export function tileLine(t) {
  if (!t || t.error) return 'Every customer order, start to pickup';
  if (t.red) return t.red + ' need' + (t.red === 1 ? 's' : '') + ' you now' + (t.amber ? ', ' + t.amber + ' to check' : '');
  if (t.amber) return t.amber + ' to check';
  const n = (t.open || []).length;
  return n ? n + ' open, all on track' : 'No open orders';
}

// ---------- Return or exchange guide ----------
// Shopify POS's return screen has no "select all" and no scanning, and the blue Refund bar refunds at once to the way
// they paid. This works out, BEFORE anyone taps it: what to tap for each item, where the money will go, and what to
// watch for. The guide never moves money; staff finish on Shopify's own screens.
const GATE = g => { const x = String(g || '').toLowerCase();
  return /gift/.test(x) ? 'gift' : /cash/.test(x) ? 'cash' : /shopify_payments|card|stripe|tap|visa|master|amex|discover/.test(x) ? 'card' : /store.?credit/.test(x) ? 'credit' : 'other'; };
export function returnPlan(order, today, days, want) {
  const o = order || {}, lines = o.lines || [], w = want || 'all';
  const left = lines.filter(l => (l.left || 0) > 0);
  const taps = left.map(l => ({ title: l.title, n: l.left, t: l.title + ': tap + ' + l.left + ' time' + (l.left === 1 ? '' : 's') }));
  const total = left.reduce((s, l) => s + (l.left || 0) * (l.price || 0), 0);
  const ways = Array.from(new Set((o.paid || []).map(p => GATE(p.gateway))));
  const warn = [], say = [];
  const age = o.createdAt && today ? Math.round((Date.parse(today + 'T12:00:00Z') - Date.parse(o.createdAt)) / 86400000) : null;
  if (!left.length) warn.push({ level: 'red', t: 'Everything on ' + (o.name || 'this order') + ' was already returned. Nothing to refund.' });
  if (o.openReturns) warn.push({ level: 'red', t: 'This order has an open return started in Shopify admin. Close it there first, or POS will block the return.' });
  if (age != null && days && age > days) warn.push({ level: 'amber', t: 'Bought ' + age + ' days ago. The store rule is ' + days + ' days: offer store credit, or ask the owner.' });
  if (ways.includes('gift')) warn.push({ level: 'red', t: 'They paid with a gift card. The Refund bar puts the money back on that gift card. No card with them? Under Options tap Refund to store credit, before tapping Refund.' });
  if (ways.length > 1) warn.push({ level: 'amber', t: 'They paid two ways (' + ways.join(' + ') + '). Check the split on the refund screen before tapping Refund.' });
  if (ways.includes('card')) say.push('The money goes back to their card. It can take 5 to 10 days to show up.');
  if (ways.includes('cash')) say.push('Cash comes out of the drawer. Count it back to them.');
  const steps = [
    'Tap Return (or Return or exchange) on this order.',
    ...(w === 'all' ? taps.map(t => t.t) : ['Tap + on each item they brought back.']),
    'Tap Next, pick the reason, tap Next.',
    w === 'exchange'
      ? 'Under Options tap Refund to store credit (the order needs a customer; POS asks to add one). Tap Refund. Then start a new sale, add the new item, and pay with their store credit. Any difference they pay as usual.'
      : 'Before tapping Refund, read where the money goes (below). Store credit instead? Under Options tap Refund to store credit. After Refund it can\'t be undone.',
    'Done? Tap the X until you\'re back home for the next customer.',
  ];
  // the other exchange path Shopify documents for stores without POS Pro (council, Dec 20 2026: show both)
  const alt = w === 'exchange' ? 'Or a manager can do it in one go in Shopify admin: Orders › this order › Return › add exchange items. Use that when the new item costs more and they pay the difference, or online orders are involved.' : '';
  return { alt, taps, total: Math.round(total * 100) / 100, ways, age, warn, say, steps, can: left.length > 0 && !o.openReturns };
}

// ---------- Ready to open? ----------
// Christian, Dec 20 2026: "make it self-checking", a green/yellow/red status on each thing, tested on its own where the
// devices allow. What the button can test by itself (POS APIs and our server), and what stays a look-and-tap:
//   by itself: internet (POS connectivity), how fast the server answers, our server, the Shopify link + how fresh the
//     stock counts are, the receipt printer (POS printing API lists printers and whether each is connected), whether a
//     Bluetooth scanner is paired (POS scanner sources), today's opening checklist and schedule, the last backup, the
//     desk station.
//   by hand: the card reader (Shopify tells apps nothing about it), the cash drawer (POS can pop it but can't see it
//     open), a real scan (a paired scanner can still be asleep).
// Status: 'ok' green, 'warn' yellow (look at it, doesn't stop you opening), 'bad' red (fix before customers),
// 'hand' (check it by hand: a step to do), 'wait' (still checking). Owner items (backups) never hold up opening.
export const OPEN_FIX = {
  internet: 'No internet: check the Wi-Fi on this iPad (Settings > Wi-Fi). Card payments need it.',
  speed: 'The internet is slow. Move the iPad closer to the router or restart the router. Card payments may take longer.',
  server: 'The Downtown Stube server didn\'t answer. Shopify checkout still works; Customer order, Special orders and Stock check won\'t until it\'s back. Tell the owner.',
  shopify: 'The app lost its link to Shopify. Owner: open Downtown Stube > Settings > Shopify and connect again.',
  stale: 'Stock counts in the app are old. Owner: open Downtown Stube > Settings > Shopify and tap Sync now. Shopify\'s own counts at the register are still right.',
  printer: 'Printer not found: turn it off and on, then in POS go to Settings > Hardware > Printers and connect it again.',
  scanner: 'Scanner didn\'t answer: wake it (pull the trigger), check the battery, then pair it again in iPad Settings > Bluetooth.',
  reader: 'Card reader: in POS go to Settings > Hardware > Card readers. Not "Connected"? Hold its button 10 seconds, then connect it again.',
  drawer: 'Cash drawer didn\'t open: check its cable to the printer, and that the printer is connected.',
  list: 'No opening checklist yet. Owner: Downtown Stube > Shifts > Checklists > Edit lists.',
  sched: 'Nobody is on today\'s schedule. If you\'re working, that\'s fine; the owner can add the shift in Downtown Stube > Shifts.',
  backup: 'Backups haven\'t run lately. Owner: see "Backups" in Downtown Stube > Settings (docs/BACKUPS.md). Opening isn\'t affected.',
  desk: 'The desk screen isn\'t open. Open Downtown Stube > Desk on the back computer or a manager\'s phone, so "Send to desk" gets answered.',
};
export const OPEN_LABEL = { internet: 'Internet', speed: 'Internet speed', server: 'Downtown Stube server', shopify: 'Shopify connection', reader: 'Card reader', scanner: 'Barcode scanner',
  printer: 'Receipt printer', drawer: 'Cash drawer', list: 'Today\'s opening checklist', sched: 'Today\'s schedule', desk: 'Desk station', backup: 'Backups' };
const ago = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m < 2 ? 'just now' : m < 90 ? m + ' min ago' : m < 48 * 60 ? Math.round(m / 60) + ' hours ago' : Math.round(m / 1440) + ' days ago'; };
const secs = ms => (ms / 1000).toFixed(ms < 10000 ? 1 : 0) + ' s';

// x: what the button found. {internet: true|false|null, ping: {ms, ok, error?} | null, health: (pos-api "health") | null,
//   printers: [{name, connected}] | null, printed: true|false|null, sources: ['external',...] | null, scanned, noScan,
//   reader: true|false|null, drawerTry: 'ok'|'fail'|null, drawer: true|false|null}. now = Date.now().
// Returns {items: [{k, label, st, line, fix, auto, owner}], ready, bad, warn, hand, wait, line}.
export function openCheck(x, now) {
  x = x || {}; now = now || Date.now();
  const H = x.health || null, items = [];
  const add = (k, st, line, auto, owner) => items.push({ k, label: OPEN_LABEL[k], st, line, fix: st === 'bad' || st === 'warn' ? OPEN_FIX[k === 'shopify' && st === 'warn' ? 'stale' : k] : '', auto: !!auto, owner: !!owner });
  // internet + speed (the round trip to our server is the speed test: it's the path the buttons use)
  add('internet', x.internet == null ? 'wait' : x.internet ? 'ok' : 'bad', x.internet == null ? 'Checking…' : x.internet ? 'This iPad is online.' : 'This iPad is offline.', true);
  const p = x.ping;
  if (x.internet === false) add('speed', 'bad', 'No internet, so no speed.', true);
  else if (!p) add('speed', 'wait', 'Timing the server…', true);
  else if (p.ms == null) add('speed', 'bad', 'Nothing came back.', true);
  else add('speed', p.ms < 1500 ? 'ok' : p.ms < 4000 ? 'warn' : 'bad', 'The server answered in ' + secs(p.ms) + (p.ms < 1500 ? '.' : ': slow.'), true);
  // our server and Shopify
  if (!p) add('server', 'wait', 'Checking…', true);
  else if (!H) add('server', 'bad', p.error ? p.error : 'No answer.', true);
  else add('server', 'ok', 'Answering.', true);
  if (!H) add('shopify', p ? 'hand' : 'wait', p ? 'Can\'t check without the server. Ring up a test item and void it.' : 'Checking…', true);
  else {
    const s = H.shopify || {};
    const syncAge = s.syncAt ? now - Date.parse(s.syncAt) : null;
    if (!s.ok) add('shopify', 'bad', s.why || 'Shopify didn\'t answer the app.', true);
    else if (syncAge == null || syncAge > 26 * 3600000) add('shopify', 'warn', 'Connected to ' + (s.name || 'your shop') + '. ' + (syncAge == null ? 'The app has no stock counts from Shopify yet.' : 'Stock counts last updated ' + ago(syncAge) + '.'), true);
    else add('shopify', 'ok', 'Connected to ' + (s.name || 'your shop') + '. Stock counts updated ' + ago(syncAge) + '.', true);
  }
  // hardware
  add('reader', x.reader == null ? 'hand' : x.reader ? 'ok' : 'bad', 'Shopify doesn\'t let apps see the reader. In POS: Settings > Hardware > Card readers. Does it say Connected?');
  const ext = (x.sources || []).includes('external');
  if (x.scanned) add('scanner', 'ok', 'Got a scan.', true);
  else if (x.noScan) add('scanner', 'bad', 'It won\'t scan.');
  else if (x.sources == null) add('scanner', 'hand', 'Scan any book now. Nothing is added to a sale.');
  else if (ext) add('scanner', 'hand', 'A scanner is paired with this iPad. Scan any book to finish the check (nothing is added to a sale).', true);
  else add('scanner', 'warn', 'No Bluetooth scanner is paired with this iPad. The camera still scans. Using one? Pull its trigger to wake it, then scan a book.', true);
  const ps = x.printers;
  if (x.printed === false) add('printer', 'bad', 'Nothing printed.');
  else if (x.printed === true) add('printer', 'ok', 'Test slip printed.');
  else if (ps == null) add('printer', 'wait', 'Looking for printers…', true);
  else if (!ps.length) add('printer', 'warn', 'No receipt printer is set up on this iPad. Using one? POS: Settings > Hardware > Printers.', true);
  else if (ps.some(q => q.connected)) add('printer', 'ok', ps.filter(q => q.connected).map(q => q.name).join(', ') + ' connected.', true);
  else add('printer', 'bad', ps.map(q => q.name).join(', ') + ': not connected.', true);
  if (x.drawerTry === 'fail' || x.drawer === false) add('drawer', 'bad', 'The drawer didn\'t open.');
  else add('drawer', x.drawer ? 'ok' : 'hand', x.drawer ? 'Opened.' : x.drawerTry === 'ok' ? 'POS sent "open". Did it open?' : 'Tap to pop it open, then say if it opened.');
  // the day, from the app
  if (H) {
    const L = H.list || {};
    const has = L.total || L.std, done = L.done ? ', ' + L.done + ' done so far' : '';
    add('list', has ? 'ok' : 'warn', L.total ? L.total + ' steps loaded' + done + '. Tick them off in Downtown Stube > Checklists.' : L.std ? 'The standard opening list is ready' + done + '. Tick it off in Downtown Stube > Checklists.' : 'No opening checklist set up.', true);
    const S = H.sched || {};
    add('sched', S.n ? 'ok' : 'warn', S.n ? (S.lines || []).join('; ') + '.' : 'Nobody is on the schedule today.', true);
    if (H.desk && H.desk.used) { const age = H.desk.seen ? now - Date.parse(H.desk.seen) : null;
      add('desk', age != null && age < 3 * 60000 ? 'ok' : 'warn', age == null ? 'The desk screen hasn\'t been opened yet.' : age < 3 * 60000 ? 'Open (seen ' + ago(age) + ').' : 'Last open ' + ago(age) + '.', true); }
    const b = H.backup || {}, bAge = b.at ? now - Date.parse(b.at) : null;
    add('backup', bAge != null && bAge < 36 * 3600000 ? 'ok' : 'warn', bAge == null ? 'No backup has run yet.' : 'Last backup ' + ago(bAge) + '.', true, true);
  } else if (p) {
    add('list', 'hand', 'Can\'t load it without the server. Open Downtown Stube > Checklists on a phone.');
    add('sched', 'hand', 'Can\'t load it without the server. Check who\'s on in Downtown Stube > Shifts.');
  }
  const mine = items.filter(i => !i.owner);
  const bad = mine.filter(i => i.st === 'bad'), warn = items.filter(i => i.st === 'warn'), hand = mine.filter(i => i.st === 'hand'), wait = mine.filter(i => i.st === 'wait');
  const n = (k, w) => k + ' ' + w + (k === 1 ? '' : 's');
  const line = bad.length ? n(bad.length, 'problem') + ' to fix before customers come in'
    : wait.length ? 'Checking…' : hand.length ? n(hand.length, 'thing') + ' to check by hand' : warn.length ? 'Ready to open. ' + n(warn.length, 'thing') + ' to look at when you can.' : 'All set. Have a good day!';
  return { items, ready: !bad.length && !hand.length && !wait.length, bad: bad.map(i => i.k), warn: warn.map(i => i.k), hand: hand.map(i => i.k), wait: wait.map(i => i.k), line,
    fixes: bad.map(i => i.fix) };
}
export const OPEN_TONE = { ok: 'success', warn: 'caution', bad: 'critical', hand: 'info', wait: 'neutral' };
export const OPEN_WORD = { ok: 'Good', warn: 'Look', bad: 'Fix', hand: 'Check by hand', wait: 'Checking' };
// Kept for older callers: the yes/no results only ({internet, reader, scanner, printer, drawer}).
export function openSummary(r) {
  const keys = ['internet', 'reader', 'scanner', 'printer', 'drawer'], x = r || {};
  const bad = keys.filter(k => x[k] === false), left = keys.filter(k => x[k] == null);
  return { ready: !bad.length && !left.length, bad, left, fixes: bad.map(k => OPEN_FIX[k]),
    line: bad.length ? bad.length + ' problem' + (bad.length === 1 ? '' : 's') + ' to fix before customers come in' : left.length ? left.length + ' still to check' : 'All set. Have a good day!' };
}

// ---------- Stock check from POS itself ----------
// POS's own product search (shopify.productSearch) answers from the iPad, with Shopify's live counts for this
// location: faster than our server and always current (STOCK RULE: live Shopify stock, never an old copy).
// products = searchProducts(...).items. Exact barcode/SKU matches first, then in-stock first.
export function stockRows(products, q) {
  const code = String(q || '').replace(/[\s-]/g, '').toLowerCase(), rows = [];
  (products || []).forEach(p => (p.variants || []).forEach(v => rows.push({
    title: p.title + (v.title && v.title !== 'Default Title' && !p.hasOnlyDefaultVariant ? ' · ' + v.title : ''),
    price: +v.price, here: v.inventoryIsTracked === false ? null : (v.inventoryAtLocation != null ? v.inventoryAtLocation : null),
    all: v.inventoryAtAllLocations != null ? v.inventoryAtAllLocations : null, code: v.barcode || v.sku || '',
    exact: !!code && [v.barcode, v.sku].some(x => x && String(x).replace(/[\s-]/g, '').toLowerCase() === code) })));
  rows.sort((a, b) => (b.exact - a.exact) || ((b.here > 0) - (a.here > 0)));
  return rows.slice(0, 8);
}
export const hereWords = it => it.here == null ? 'not counted' : it.here > 0 ? it.here + ' here' : 'none here' + (it.all > 0 ? ' (' + it.all + ' at other locations)' : '');
