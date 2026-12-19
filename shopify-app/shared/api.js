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
