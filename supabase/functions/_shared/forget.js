// One customer inside the app's shared records: find what is kept on them, or take it out. No database here, so it can
// be tested alone (tests/shopify-hub-test.mjs). Used for Shopify's privacy requests (functions/shopify-link).
//   people  : customers[site] = [{id, n, email, phone, notes, orders...}]     custmem : [site].cards[customer id]
//   wants   : list = [{name, contact, text, said...}]
// Matched by Shopify's customer id, email, or the last 10 digits of a phone; never by name alone (two people can share
// one). Past orders keep the item and the money, with no person on them. Staff records are never touched.
export const AREAS = ['people', 'custmem', 'wants'];
const last10 = x => { const d = String(x || '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; };
const mail = x => String(x || '').trim().toLowerCase();
export function matcher(who) {
  const em = mail(who.email), ph = last10(who.phone);
  return (...vals) => vals.some(v => v && ((em && mail(v) === em) || (ph && last10(v) === ph)));
}
// Which customers in the app's own list are this person: [site, id]
function theirs(docs, who) {
  const hit = matcher(who), out = [], people = (docs.people || {}).customers || {}, mem = docs.custmem || {};
  for (const [site, list] of Object.entries(people)) for (const c of Array.isArray(list) ? list : []) {
    const card = ((mem[site] || {}).cards || {})[c.id] || {};
    if (hit(c.email, c.phone) || (who.id && String(card.shopId || '') === String(who.id))) out.push([site, c.id]);
  }
  return out;
}
export function find(docs, who) {
  const hit = matcher(who), ids = theirs(docs, who), out = { customers: [], memory: [], wants: [] };
  for (const [site, id] of ids) {
    out.customers.push(docs.people.customers[site].find(c => c.id === id));
    const card = (((docs.custmem || {})[site] || {}).cards || {})[id]; if (card) out.memory.push(card);
  }
  out.wants = ((docs.wants || {}).list || []).filter(x => x && hit(x.contact));
  return out;
}
// Returns new copies of the areas that changed, and how many records were cleaned. ids: customers already found (used for older copies).
export function forget(docs, who, ids) {
  const hit = matcher(who), gone = ids || theirs(docs, who), out = {}; let n = 0;
  const copy = k => out[k] || (out[k] = JSON.parse(JSON.stringify(docs[k])));
  for (const [site, id] of gone) {
    const list = ((docs.people || {}).customers || {})[site] || [], i = list.findIndex(c => c.id === id);
    if (i >= 0) { const c = list[i]; n++;
      copy('people').customers[site][i] = { id, n: 'Removed customer', email: '', phone: '', bday: '', likes: '', consent: false, updates: false, notes: '', since: c.since || '',
        orders: (c.orders || []).map(o => ({ id: o.id, at: o.at, item: String(o.item || '').replace(/\) for .*$/, ')'), ven: o.ven, cost: o.cost, ship: o.ship, price: o.price, status: o.status, paid: o.paid, noret: o.noret, when: o.when, contacts: [], orderRef: o.orderRef })) }; }
    if ((((docs.custmem || {})[site] || {}).cards || {})[id]) { delete copy('custmem')[site].cards[id]; n++; }
  }
  ((docs.wants || {}).list || []).forEach((x, i) => { if (!x || !hit(x.contact)) return; n++;
    Object.assign(copy('wants').list[i], { name: '', contact: '', text: x.title || 'Removed at the customer\'s request', said: '', agreedBy: '' }); });
  return { docs: out, ids: gone, n };
}
// The app was removed from Shopify: requests taken with its buttons lose the customer's name and contact.
export function forgetPos(wants) {
  let n = 0; const d = JSON.parse(JSON.stringify(wants || { list: [] }));
  (d.list || []).forEach(x => { if (x && x.via === 'Shopify POS' && (x.name || x.contact || x.said)) { n++; Object.assign(x, { name: '', contact: '', text: x.title || '', said: '', agreedBy: '' }); } });
  return { doc: d, n };
}
