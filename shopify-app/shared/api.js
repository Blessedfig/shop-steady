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
// Shopify can't tell an app about the card reader; the rest it can. results: {internet, printer, scanner, reader, drawer}
// (true / false / null = not checked). Returns the line to show and what to do for each problem.
export const OPEN_FIX = {
  internet: 'No internet: check the Wi-Fi on this iPad (Settings > Wi-Fi). Card payments need it.',
  printer: 'Printer not found: turn it off and on, then in POS go to Settings > Hardware > Printers and connect it again.',
  scanner: 'Scanner didn\'t answer: wake it (pull the trigger), check the battery, then pair it again in iPad Settings > Bluetooth.',
  reader: 'Card reader: in POS go to Settings > Hardware > Card readers. Not "Connected"? Hold its button 10 seconds, then connect it again.',
  drawer: 'Cash drawer didn\'t open: check its cable to the printer, and that the printer is connected.',
};
// Tap-by-tap fixes. Shopify doesn't let add-ons open its own Settings screens or the iPad's Settings app, so these
// say exactly where to tap instead of "check the settings".
export const OPEN_STEPS = {
  internet: ['Swipe down from the top-right corner of the iPad', 'Tap and hold the Wi-Fi square', 'Pick the shop Wi-Fi', 'Come back here: this turns green by itself'],
  reader: ['Close this check (X, top left)', 'In POS, tap Settings', 'Tap Hardware', 'Tap Card readers', 'Not "Connected"? Hold the reader\'s button 10 seconds, then tap Connect', 'Come back here and tap "It says Connected"'],
  scanner: ['Pull the scanner trigger once to wake it', 'No light? Charge it or swap the battery', 'Still nothing: iPad Settings app > Bluetooth, tap the scanner\'s name', 'Scan a book here: this turns green by itself'],
  printer: ['Turn the printer off, wait 5 seconds, turn it on', 'Close this check, then in POS tap Settings > Hardware > Printers', 'Tap the printer and tap Connect', 'Come back here: it re-checks every few seconds'],
  drawer: ['Check the drawer cable is plugged into the back of the printer', 'Make sure the printer above is green', 'Tap "Pop the drawer" again'],
};
// What to do next: the first check that still needs a person, in the order you'd walk the counter.
export function openNext(r) {
  const x = r || {};
  return ['internet', 'printer', 'drawer', 'scanner', 'reader'].find(k => x[k] === false) ||
    ['reader', 'scanner', 'drawer', 'printer', 'internet'].find(k => x[k] == null) || null;
}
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
