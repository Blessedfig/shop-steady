// Your register: which system rings up sales here, and a simple register of our own for stores that have none.
// Christian, Dec 20-22 2026: Downtown Stube should be a standalone "point of management" system that also plugs into
// Shopify, Square and the rest, instead of a Shopify-only add-on. Step one is a version that works with no register
// system connected at all, so a brand-new owner can start on day one.
//
//   #/register  "Your register" (owner): pick Shopify POS, Square, another register, or "No register: use this app".
//               Also the sales tax rate and the card reader's name. Picking "No register" switches on Ring up a sale
//               and Sales and returns, and switches off the Shopify screens for this store; picking Shopify again
//               puts them back.
//   #/sell      "Ring up a sale" (every level): scan or search items from Inventory, or type a one-off line. The item
//               count is big on the screen (a miscount there is a checkout mistake). Pay with cash (quick amounts and
//               the change), card on your own card reader (this app never touches card numbers: you charge the reader,
//               then tap Paid), or other (check, gift card, store credit). Ends on a receipt and a big Next customer.
//               Scanning here adds to the sale; nowhere else does.
//   #/receipts    "Sales and returns" (store manager and owner): the day, how people paid, by hour, every receipt.
//               Returns pick items (or All, or by scan), say the refund before it's given, and put the items back
//               on the shelf unless they're damaged. A sale can be voided the same day.
// Money: card payments stay with the card reader's company (Square, Helcim, Stripe, Clover...). Handling card numbers
// ourselves would bring card-security audits and payment laws; a reader keeps all of that on their side.
// Stock: a sale takes the items off Inventory (S().inv), a return puts them back. Cash sales fill the cash drawer's
// count-out (till.js) automatically.
// Data: S().register = {sites:{[site]:{set, sales:[...newest last], days:{[YYYY-MM-DD]: totals}}}}, shared (sync.js).
// The newest 5,000 sales are kept whole; every day keeps its totals forever.
// Next: Square (docs/register-connectors.md): pull its sales and stock like Shopify's, and send card payments from
// Ring up a sale to the Square app on the same tablet.
(function(){
  'use strict';
  const KEEP = 5000;
  const KINDS = {
    shopify:{ic:'🛍️', t:'Shopify POS', line:'Ring sales in Shopify POS. Sales, stock and customers come into this app every few minutes.'},
    square:{ic:'⬛', t:'Square', line:'Ring sales in Square. Bring in Square\'s daily sales by pasting them on Today\'s sales (Bring in days from another register). A live link to Square is coming next.'},
    other:{ic:'🧮', t:'Another register or card machine', line:'Keep using it. At the end of a shift, type its cash total into the drawer count. Stock is counted in this app.'},
    none:{ic:'🧾', t:'No register: use this app', line:'Ring sales right here on a tablet or phone. Take cards on any card reader; this app keeps the receipt, the stock and the cash drawer.'}};
  const PAY = ['Cash', 'Card', 'Check', 'Gift card', 'Store credit', 'Other'];
  const r2 = n => Math.round((Number(n) || 0) * 100 + 1e-9) / 100;
  const num = x => { const n = Number(String(x == null ? '' : x).replace(/[$,\s]/g, '')); return isFinite(n) ? n : NaN; };

  // ---------- the cart ----------
  // lines: [{t, qty, price, tax:true|false}]; disc: {kind:'pct'|'amt', v}; rate: sales tax %; exempt: no tax at all.
  // The discount is spread over the lines by their share of the subtotal, so a return gives back the price really paid.
  function totals(lines, rate, disc, exempt){
    lines = (lines || []).filter(l => l && l.qty > 0);
    const sub = r2(lines.reduce((t, l) => t + l.qty * l.price, 0));
    let d = 0; if (disc && disc.v > 0) d = disc.kind === 'pct' ? r2(sub * Math.min(disc.v, 100) / 100) : Math.min(r2(disc.v), sub);
    const share = lines.map(l => sub ? r2(d * (l.qty * l.price) / sub) : 0);
    if (share.length){ const off = r2(d - share.reduce((a, b) => a + b, 0)); share[share.length - 1] = r2(share[share.length - 1] + off); } // pennies land on the last line
    const taxable = exempt ? 0 : r2(lines.reduce((t, l, i) => t + (l.tax === false ? 0 : l.qty * l.price - share[i]), 0));
    const tax = r2(taxable * (Number(rate) || 0) / 100);
    const items = lines.reduce((t, l) => t + (l.price < 0 ? 0 : l.qty), 0); // a deposit taken off is not an item
    return {sub, disc:d, share, taxable, tax, total:r2(sub - d + tax), items};
  }
  // Quick cash buttons: exact, the next dollar, and the next $5, $10, $20, $50, $100 above the total.
  function quickCash(total){
    const out = [r2(total)], up = (n, s) => Math.ceil(r2(n) / s - 1e-9) * s;
    [1, 5, 10, 20, 50, 100].forEach(s => { const v = up(total, s); if (v > total && !out.includes(v)) out.push(v); });
    return out.slice(0, 5);
  }
  const change = (total, tendered) => r2(tendered - total);
  const pad = (n, w) => String(n).padStart(w, '0');
  const dayOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2);
  // Receipt number: R + YYMMDD + 4 digits, made on the device so a sale never waits for the internet.
  function receiptNo(sales, when, rand){
    const d = when instanceof Date ? when : new Date(), used = new Set((sales || []).map(x => x.no));
    for (let i = 0; i < 50; i++){ const r = rand != null && i === 0 ? rand : Math.floor(Math.random() * 10000);
      const no = 'R' + pad(d.getFullYear() % 100, 2) + pad(d.getMonth() + 1, 2) + pad(d.getDate(), 2) + '-' + pad(Math.abs(r) % 10000, 4); if (!used.has(no)) return no; }
    return 'R' + Date.now();
  }
  // A finished sale. cart = {lines, disc, exempt, exemptWhy}; pay = {method, tendered?, ref?}.
  function makeSale(cart, rate, pay, who, when, no){
    const d = when instanceof Date ? when : new Date(), t = totals(cart.lines, rate, cart.disc, cart.exempt);
    const lines = cart.lines.filter(l => l.qty > 0).map((l, i) => ({code:l.code || '', t:String(l.t || '').trim().slice(0, 120) || 'Item', qty:l.qty, price:r2(l.price),
      tax:l.tax !== false, off:t.share[i], cost:l.cost == null ? null : r2(l.cost), stock:!!l.stock, back:0, ...(l.dep ? {dep:true} : {})}));
    const method = PAY.includes(pay.method) ? pay.method : 'Other';
    const p = {method, amt:t.total}; if (method === 'Cash' && pay.tendered != null){ p.tendered = r2(pay.tendered); p.change = change(t.total, p.tendered); }
    if (pay.ref) p.ref = String(pay.ref).trim().slice(0, 40);
    return {id:no, no, at:d.toISOString(), day:dayOf(d), who:who || '', lines, sub:t.sub, disc:t.disc, rate:Number(rate) || 0, exempt:!!cart.exempt,
      exemptWhy:cart.exempt ? String(cart.exemptWhy || '').trim().slice(0, 80) : '', tax:t.tax, total:t.total, items:t.items, pay:p, refunds:[], voided:null};
  }
  // What is still returnable on each line.
  const left = s => s.lines.map(l => l.qty - (l.back || 0));
  // The refund for picks = {lineIndex: qty}: the price paid after the discount, plus its tax. Returning everything that
  // is left gives back exactly what is left of the total, so pennies never go missing.
  function refundFor(s, picks){
    const lf = left(s); let amt = 0, any = false, all = true;
    s.lines.forEach((l, i) => { const q = Math.max(0, Math.min(lf[i], Math.floor(picks[i] || 0))); if (q) any = true; if (q < lf[i]) all = false;
      if (!q) return; const net = (l.qty * l.price - (l.off || 0)) * q / l.qty; amt += net + (l.tax && !s.exempt ? net * s.rate / 100 : 0); });
    if (!any) return 0;
    const already = r2((s.refunds || []).reduce((t, r) => t + r.amt, 0));
    return all ? r2(s.total - already) : Math.min(r2(amt), r2(s.total - already));
  }
  function applyRefund(s, picks, method, who, why, when){
    const amt = refundFor(s, picks); if (!amt) return null;
    const lf = left(s), lines = [];
    s.lines.forEach((l, i) => { const q = Math.max(0, Math.min(lf[i], Math.floor(picks[i] || 0))); if (q){ l.back = (l.back || 0) + q; lines.push({i, qty:q}); } });
    const r = {id:'f' + Date.now().toString(36) + Math.floor(Math.random() * 1e4), at:(when || new Date()).toISOString(), who:who || '', lines, amt,
      method:PAY.includes(method) ? method : s.pay.method, why:String(why || '').trim().slice(0, 120)};
    s.refunds = s.refunds || []; s.refunds.push(r); return r;
  }
  // How much of a refund was sales tax: the refund less the before-tax price of what came back.
  function refundTax(s, r){
    if (s.exempt || !s.tax) return 0;
    const net = (r.lines || []).reduce((t, x) => { const l = s.lines[x.i]; return t + (l.qty * l.price - (l.off || 0)) * x.qty / l.qty; }, 0);
    return Math.max(0, r2(r.amt - net));
  }
  // The day, the way checkout.js adds up Shopify's: money taken, sales before tax, tax, discounts, refunds, by payment.
  function dayTotals(sales, day){
    const t = {orders:0, items:0, sales:0, untaxed:0, tax:0, discounts:0, refunded:0, refundTax:0, taken:0, pay:{}, hours:{}};
    const add = (m, v) => { t.pay[m] = r2((t.pay[m] || 0) + v); t.taken = r2(t.taken + v); };
    (sales || []).forEach(s => {
      if (s.day === day && !s.voided){ t.orders++; t.items += s.items; t.sales = r2(t.sales + s.sub - s.disc); t.tax = r2(t.tax + s.tax); t.discounts = r2(t.discounts + s.disc);
        t.untaxed = r2(t.untaxed + s.lines.reduce((a, l) => a + (l.tax === false ? l.qty * l.price - (l.off || 0) : 0), 0)); // fixw22 (a03): services
        add(s.pay.method, s.total); const hr = new Date(s.at).getHours(); t.hours[hr] = r2((t.hours[hr] || 0) + s.sub - s.disc); }
      (s.refunds || []).forEach(r => { if (dayOf(new Date(r.at)) === day){ t.refunded = r2(t.refunded + r.amt); t.refundTax = r2(t.refundTax + refundTax(s, r)); add(r.method, -r.amt); } });
    });
    return t;
  }
  // Cash in and out of the drawer between two moments (for the drawer count-out).
  function cashBetween(sales, from, to){
    const a = new Date(from).getTime(), b = to ? new Date(to).getTime() : Infinity, inn = x => { const m = new Date(x).getTime(); return m >= a && m <= b; };
    let sales$ = 0, refunds$ = 0;
    (sales || []).forEach(s => { if (!s.voided && s.pay.method === 'Cash' && inn(s.at)) sales$ += s.total;
      (s.refunds || []).forEach(r => { if (r.method === 'Cash' && inn(r.at)) refunds$ += r.amt; }); });
    return {sales:r2(sales$), refunds:r2(refunds$)};
  }
  // Stock: a sale takes items off the shelf count, a return (or a void) puts them back. Only lines that matched an
  // Inventory item (stock:true) move anything.
  const sameCode = (it, code) => { const c = String(code || '').toUpperCase(); return !!c && (String(it.isbn || '').toUpperCase() === c || String(it.sku || '').toUpperCase() === c || String(it.barcode || '').toUpperCase() === c); };
  function moveStock(inv, lines, sign){
    let n = 0; (lines || []).forEach(l => { if (!l.stock || !l.code) return; const it = (inv || []).find(x => sameCode(x, l.code)); if (!it) return;
      it.have = Math.max(0, (Number(it.have) || 0) + sign * l.qty); n++; });
    return n;
  }
  function find(inv, q){
    q = String(q || '').trim().toLowerCase(); if (!q) return [];
    const code = q.replace(/[\s-]/g, '').toUpperCase();
    const hit = (inv || []).filter(it => sameCode(it, code)); if (hit.length) return hit;
    const words = q.split(/\s+/);
    return (inv || []).filter(it => { const s = (it.t + ' ' + (it.a || '') + ' ' + (it.cat || '')).toLowerCase(); return words.every(w => s.includes(w)); }).slice(0, 8);
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const $ = n => { n = +n || 0; return (n < 0 ? '-$' : '$') + Math.abs(n).toFixed(2); };
  // Plain-text receipt (copy into a text or email) and a printable one (receipt printer or paper).
  function receiptText(s, store){
    const L = [store || 'Receipt', s.no + ' · ' + new Date(s.at).toLocaleString(), ''];
    s.lines.forEach(l => L.push(l.qty + ' × ' + l.t + '  ' + $(l.qty * l.price)));
    L.push('', 'Subtotal ' + $(s.sub)); if (s.disc) L.push('Discount -' + $(s.disc));
    L.push((s.exempt ? 'Tax exempt' : 'Tax (' + s.rate + '%) ') + ' ' + $(s.tax), 'Total ' + $(s.total), 'Paid: ' + s.pay.method + (s.pay.tendered != null ? ' ' + $(s.pay.tendered) + ', change ' + $(s.pay.change) : ''));
    (s.refunds || []).forEach(r => L.push('Refund ' + new Date(r.at).toLocaleDateString() + ': -' + $(r.amt) + ' (' + r.method + ')'));
    if (s.voided) L.push('VOIDED');
    L.push('', 'Thank you!');
    return L.join('\n');
  }
  function receiptHtml(s, store){
    const rows = s.lines.map(l => '<tr><td>' + (+l.qty || 0) + ' × ' + esc(l.t) + '</td><td class="r">' + $(l.qty * l.price) + '</td></tr>').join('');
    const extra = (s.disc ? '<tr><td>Discount</td><td class="r">-' + $(s.disc) + '</td></tr>' : '') +
      '<tr><td>' + (s.exempt ? 'Tax exempt' : 'Tax (' + esc(s.rate) + '%)') + '</td><td class="r">' + $(s.tax) + '</td></tr>';
    return '<div class="rcpt"><h1>' + esc(store) + '</h1><p>' + esc(s.no) + '<br>' + esc(new Date(s.at).toLocaleString()) + '</p><table>' + rows +
      '<tr class="sep"><td>Subtotal</td><td class="r">' + $(s.sub) + '</td></tr>' + extra + '<tr class="tot"><td>Total</td><td class="r">' + $(s.total) + '</td></tr>' +
      '<tr><td>' + esc(s.pay.method) + (s.pay.tendered != null ? ' ' + $(s.pay.tendered) : '') + '</td><td class="r">' + (s.pay.change != null ? 'change ' + $(s.pay.change) : '') + '</td></tr></table>' +
      (s.voided ? '<p><b>VOIDED</b></p>' : '') + '<p>Thank you!</p></div>';
  }
  const RCPT_CSS = '@page{margin:4mm}body{font:13px/1.35 system-ui,sans-serif;margin:0}.rcpt{max-width:72mm;margin:0 auto}h1{font-size:16px;text-align:center;margin:0 0 4px}p{text-align:center;margin:4px 0}table{width:100%;border-collapse:collapse}td{padding:2px 0;vertical-align:top}.r{text-align:right;white-space:nowrap}.sep td{border-top:1px dashed #000}.tot td{font-weight:700;font-size:15px}';
  // Keep the newest KEEP sales whole; days keep their totals.
  function trim(st){ if (st.sales.length > KEEP) st.sales.splice(0, st.sales.length - KEEP); }

  // fixw22 (a03): kinds whose one-off lines are services with no sales tax unless someone ticks Taxed. Auto repair,
  // fitness and lawn care are left out: many states (Wisconsin too) tax those.
  const SERVICE_KINDS = ['salon', 'daycare', 'cleaning', 'contractor', 'services'];
  const api = {KINDS, PAY, SERVICE_KINDS, totals, quickCash, change, receiptNo, makeSale, left, refundFor, applyRefund, dayTotals, cashBetween, moveStock, find, receiptText, receiptHtml, dayOf, KEEP};
  if (typeof module !== 'undefined' && module.exports){ module.exports = api; return; }
  window.SSRegister = api;

  // ================= in the app =================
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, money} = A;
  const S = () => A.state();
  const RANK = {staff:1, lead:2, manager:3, owner:4};
  const rank = () => RANK[S().tier] || 1;
  const R = () => { const s = S(); s.register = s.register || {}; const g = s.register; g.sites = g.sites || {};
    const st = g.sites[s.site] = g.sites[s.site] || {}; st.set = st.set || {}; st.sales = st.sales || []; st.days = st.days || {}; return st; };
  // Stores that already ring sales in Shopify keep doing that until the owner picks something else.
  const kind = () => { const k = R().set.kind; return KINDS[k] ? k : 'shopify'; };
  A.registerKind = kind;
  // Wave 5 (zv287): screens offer "Connect Shopify" only to a store that rings up in Shopify POS.
  A.usesShopify = () => kind() === 'shopify';
  // Anchor 19 (a11): "the register" meant nothing to a new clerk. Named when it is Shopify POS; otherwise "your register".
  // fixw36 (anchor 24, a06, a08): picked by the owner (here or in Quick start). Until then no screen names Shopify POS.
  A.registerPicked = () => !!KINDS[R().set.kind];
  A.regSay = () => (!A.registerPicked() ? 'the register' : kind() === 'shopify' ? 'the register (the POS app you ring sales on)' : 'your register');
  // fixw34 (anchor 22, a11): where a refund is done, with the app named first: Shopify only for Shopify stores
  A.regApp = () => (!A.registerPicked() ? 'the register' : kind() === 'shopify' ? 'the Shopify POS app (the register)' : 'your register');
  // no register at all: sales and returns are in this app
  const regWord = A.regSay;
  A.regSay = () => (kind() === 'none' ? 'this app\'s own sales screens' : regWord());
  const inv = () => { const s = S(); s.inv = s.inv || {}; return (s.inv[s.site] = s.inv[s.site] || []); };
  // Round 3 (priya 023, mabel 034, 046): gift lines and bought used books sold here too. They live on their own lists
  // (oneoff.js, usedin.js), so each is handed over in the shape of an Inventory item; a sale or a return moves its own qty.
  // Only where Shopify doesn't keep the counts: there, they arrive in Inventory with everything else.
  const asItem = (l, t, cat) => ({sku:l.code, t, cat, price:+l.price || 0, cost:l.cost == null ? null : +l.cost, src:'oneoff', get have(){ return +l.qty || 0; }, set have(n){ l.qty = n; }});
  A.alsoHere = () => { if (A.usesShopify()) return []; const s = S(), one = ((s.oneoff || {})[s.site] || {}).lines || [], u = (s.usedin || {})[s.site] || {}, ask = new Set((u.visits || []).filter(v => v.status === 'ask').map(v => v.id));
    return one.filter(l => l.code).map(l => asItem(l, l.title, l.cat || 'One-off')).concat((u.lines || []).filter(l => l.code && ['pile', 'sent'].includes(l.status) && !(l.visit && ask.has(l.visit))).map(l => asItem(l, l.title, 'Used book'))); };
  const sellable = () => inv().concat(A.alsoHere());
  const store = () => A.site().name;
  const who = () => { const k = A.whoNow(); return k ? k.n : A.me(); };
  const today = () => dayOf(new Date());
  const rate = () => { const r = A.storeTax ? A.storeTax() : Number(R().set.tax); return r != null && isFinite(r) && r >= 0 ? r : null; }; // wave 9: the store's one saved rate
  function remember(day){ const st = R(); st.days[day] = (({orders, items, sales, untaxed, tax, discounts, refunded, refundTax, taken, pay}) => ({orders, items, sales, untaxed, tax, discounts, refunded, refundTax, taken, pay}))(dayTotals(st.sales, day)); }
  // Each day rung up here, for the money screens (daysales.js): {site: {day: {total, refunds, tax, ...}}}.
  A.registerDays = site => { const st = ((S().register || {}).sites || {})[site], out = {};
    Object.entries((st && st.days) || {}).forEach(([d, t]) => { if (!t.orders && !t.refunded) return;
      const p = t.pay || {}; out[d] = {total:r2(t.sales + t.tax), refunds:t.refunded, tax:r2(t.tax - (t.refundTax || 0)), cash:p.Cash || 0, card:p.Card || 0, rung:true};
      if (t.untaxed) out[d].untaxed = t.untaxed; });
    return out; };
  // Deposits rung up in [from, to), less the ones taken off when the rest was rung: money in, but nothing sold yet, so
  // Money's item-cost estimate leaves them out (daysales.js itemGuess).
  A.registerDeposits = (from, to, site) => r2(((((S().register || {}).sites || {})[site || S().site] || {}).sales || []).reduce((t, s) => t + (s.voided || s.day < from || s.day >= to ? 0 : s.lines.reduce((a, l) => a + (l.dep ? (l.qty - (l.back || 0)) * l.price : 0), 0)), 0));
  A.serviceKind = () => SERVICE_KINDS.includes(A.site().type);
  A.registerCash = (from, to) => kind() === 'none' ? cashBetween(R().sales, from, to) : null;

  // Switching modules with the register: "none" turns Ring up and Sales on and Shopify's screens off; anything else undoes it.
  const SHOPIFY_MODS = ['shopify', 'posguide'];
  function setKind(k){
    const s = S(), st = R(), was = kind(); if (k === was && st.set.kind) return;
    st.set.kind = k; s.mods = s.mods || {}; const m = s.mods[s.site] = s.mods[s.site] || {};
    const all = A.D.TIERS.map(t => t.id);
    if (k === 'none'){
      st.set.before = st.set.before || {}; SHOPIFY_MODS.forEach(id => { if (!(id in st.set.before)) st.set.before[id] = m[id] || null; m[id] = {on:false, tiers:(m[id] && m[id].tiers) || all}; });
      m.sell = {on:true, tiers:all};
    } else {
      m.sell = {on:false, tiers:(m.sell && m.sell.tiers) || all};
      if (k === 'shopify' && st.set.before){ SHOPIFY_MODS.forEach(id => { const b = st.set.before[id]; if (b) m[id] = b; else delete m[id]; }); delete st.set.before; }
    }
    A.save(); if (A.renderNav) A.renderNav();
  }

  A.setRegister = k => { if (KINDS[k]) setKind(k); }; // the quick start (start.js) picks it too

  const hint = t => h('p',{class:'small muted'}, t);
  const big = (t, attrs) => h('button', Object.assign({class:'btn', type:'button', style:'min-height:52px;font-size:1.1rem'}, attrs || {}), t);

  // ---------- Your register (owner) ----------
  function settings(v){
    v.append(head('Owner · ' + store(), 'Your register', 'Which system rings up sales here. Everything else in the app (stock, staff, money, training) works the same with any of them.'));
    if (rank() < 4){ v.append(A.needLevel ? A.needLevel('owner', 'Choosing the register') : hint('Only the owner picks the register.')); return; }
    // zv303 #4: nothing is ticked until the owner picks (the app still treats an unpicked store as Shopify elsewhere)
    const st = R(), cur = st.set.kind ? kind() : '';
    const pick = h('div',{class:'grid g2'});
    Object.keys(KINDS).forEach(k => { const x = KINDS[k], on = k === cur;
      pick.append(h('button',{class:'card' + (on ? ' good' : ''), type:'button', 'aria-pressed':on ? 'true' : 'false', style:'text-align:left;cursor:pointer;min-height:44px',
        onclick:() => { setKind(k); toast(on ? 'Already set' : x.t + ' it is'); A.route(); }},
        h('b',null, x.ic + ' ' + x.t + (on ? ' ✓' : '')), h('p',{class:'small'}, x.line))); });
    v.append(h('div',{class:'card'}, h('h2',null,'Where do sales ring up?'), pick,
      hint('Card payments always stay with a card company (Shopify, Square, Helcim, Stripe, Clover...). This app never sees card numbers, so you skip the card-security audits that come with handling them.')));

    const tax = h('input',{type:'number', min:'0', max:'20', step:'0.001', inputmode:'decimal', value:rate() == null ? '' : rate(), style:'max-width:8em', 'aria-label':'Sales tax percent'});
    tax.addEventListener('change', () => { const n = num(tax.value); if (tax.value === '' ){ A.setStoreTax(null); return; } if (!(n >= 0 && n <= 20)) return toast('Type the rate as a percent, like 5.5');
      A.setStoreTax(n); toast('Sales tax ' + rate() + '%'); });
    const reader = h('input',{type:'text', value:st.set.reader || '', maxlength:'40', placeholder:'Square Reader, Helcim, Stripe, Clover…', style:'max-width:20em', 'aria-label':'Card reader'});
    reader.addEventListener('change', () => { st.set.reader = reader.value.trim().slice(0, 40); A.save(); });
    v.append(h('div',{class:'card grid'}, h('h2',null,'Ringing up in this app'),
      h('label',{class:'f'}, 'Sales tax (%)', tax),
      hint('Your state and county rate together. ' + (A.taxState().wi ? 'Wisconsin is 5% plus 0.5% in most counties (5.5%); check yours on the Department of Revenue site. ' : 'Your state\'s tax department has it. ') + 'Ring up a sale won\'t charge tax until this is filled in.'),
      rate() == null && A.taxSuggest ? A.taxSuggest(n => { A.setStoreTax(n); A.route(); }) : null,
      h('label',{class:'f'}, 'Card reader', reader),
      hint('Staff see this name on the Card button ("Charge it on the Square Reader"). Any reader works; pick on fees. The Money area\'s card-fee lesson compares them.')));
    if (cur === 'none') v.append(h('div',{class:'card soft'}, h('div',{class:'row'}, h('a',{class:'btn', href:'#/sell'}, '🧾 Ring up a sale'), h('a',{class:'btn quiet', href:'#/receipts'}, 'Sales and returns'))));
    if (cur === 'square') v.append(h('div',{class:'card warn'}, h('h2',null,'Square is next on the list'), h('p',null,'Until it\'s connected, ring sales in Square as usual. Bring in Square\'s sales on Today\'s sales: paste Square\'s daily sales report, one day per line. Type Square\'s cash total into the drawer count, and count stock in Inventory.'),
      h('div',{class:'row'}, h('a',{class:'btn', href:'#/sales/import'}, 'Bring in Square sales'))));
  }

  // ---------- Ring up a sale ----------
  let cart = null, done = null;
  const blank = () => ({lines:[], disc:null, exempt:false, exemptWhy:''});
  // ---------- a customer's order, rung up here (round 4, lena 058 to 063) ----------
  // The deposit, then the rest: the order says what is owed, the sale says it was paid, and each is linked to the other.
  // A deposit is rung with no tax. The rest is the whole price with its tax, less the deposit, so $75 with $30 down is
  // $30 one day and $45 (plus the tax on $75) the other. o.rung = [{no, amt, k, was, at, by}]; o.rungOk: rung up before.
  const sumRung = o => r2((o.rung || []).reduce((t, x) => t + (+x.amt || 0), 0));
  // the ordered thing on the stock list, once it came in: its price for a series hold, and the count the sale takes it off
  const itemOf = o => { const t = String(o.item || '').trim().toLowerCase(), ib = (t.match(/97[89]\d{10}/) || [])[0]; return o.make ? null : inv().find(i => String(i.t || '').trim().toLowerCase() === t || (ib && i.isbn === ib)) || null; };
  A.holdPrice = o => { if (o.hold && !(+o.price > 0)){ const i = itemOf(o); if (i && +i.price > 0) o.price = r2(i.price); } return o; };
  function orderDue(o){
    if (!o || kind() !== 'none' || !A.viewOn('sell') || ['Back to stock', 'Not coming'].includes(o.status)) return null;
    const it = itemOf(A.holdPrice(o)), price = r2(o.price), paid = r2(o.paid), rung = sumRung(o), open = o.rungOk ? 0 : r2(paid - rung), name = String(o.item || 'Order').trim().slice(0, 90), line = (t, p, more) => Object.assign({code:'', t, qty:1, price:p, tax:false, cost:0, stock:false, oid:o.id}, more);
    const whole = off => [line(name, price, Object.assign({tax:!it || it.tax !== false, cost:+o.cost > 0 ? +o.cost : it && +it.cost > 0 ? +it.cost : null}, it && (it.isbn || it.sku) ? {code:it.isbn || it.sku, stock:true} : null))].concat(off > 0 ? line('Deposit already paid', -off, {dep:true}) : []);
    if (paid > 0 && open > 0 && !(price > 0 && paid >= price)) return {k:'dep', amt:open, open, lines:[line('Deposit: ' + name, open, {dep:true})]};
    if (!(price > 0)) return null;
    if (open > 0) return {k:'all', amt:r2(price - rung), open, lines:whole(rung)};
    return paid < price ? {k:paid ? 'rest' : 'all', amt:r2(price - paid), open:0, lines:whole(paid)} : null;
  }
  function ringOrder(c, L){
    done = null; cart = cart || blank(); const ids = L.map(x => x.o.id);
    cart.orders = (cart.orders || []).filter(x => !ids.includes(x.id)); cart.lines = cart.lines.filter(l => !l.oid || !ids.includes(l.oid));
    L.forEach(({o, d}) => { cart.lines.push(...d.lines); cart.orders.push({cust:c.id, id:o.id, k:d.k, amt:d.amt}); }); location.hash = '#/sell';
  }
  const custOf = id => ((((S().people || {}).customers || {})[S().site]) || []).find(c => c.id === id), orderOf = x => ((custOf(x.cust) || {}).orders || []).find(o => o.id === x.id);
  function orderPaid(s, refs){ (refs || []).forEach(x => { const o = orderOf(x); if (!o) return;
    (o.rung = o.rung || []).push({no:s.no, amt:x.amt, k:x.k, was:+o.paid || 0, at:s.at, by:s.who}); if (x.k !== 'dep') o.paid = r2(o.price); (s.orders = s.orders || []).push({cust:x.cust, id:x.id}); }); }
  function orderUnpaid(s){ (s.orders || []).forEach(x => { const o = orderOf(x), e = o && (o.rung || []).find(y => y.no === s.no); if (!e) return;
    o.rung = o.rung.filter(y => y !== e); o.paid = e.k !== 'dep' && e.was < r2(o.price) ? e.was : o.rungOk ? Math.max(0, r2(o.paid - e.amt)) : sumRung(o); }); }
  // The button an order carries on Where is it? and Customer pickup. Nothing where another register rings sales up.
  // os: one order, or the items taken together (each keeps its own price and share of the deposit).
  A.orderRing = (c, os, again) => { const L = [].concat(os).map(o => ({o, d:orderDue(o)})).filter(x => x.d); if (!L.length) return null;
    const all = k => L.every(x => x.d.k === k), t = money(totals(L.flatMap(x => x.d.lines), rate() || 0).total), what = L.length > 1 ? L.length + ' items' : L[0].o.item || 'order', open = r2(L.reduce((n, x) => n + x.d.open, 0));
    const say = all('dep') ? 'Ring up the ' + t + ' deposit' : all('rest') ? 'Ring up the rest: ' + t : 'Ring up ' + t, draw = again || A.route;
    return h('span',{class:'row orderring'}, h('button',{class:'btn sm', type:'button', onclick:() => ringOrder(c, L)}, '🧾 ' + say, L.length > 1 ? ' (' + what + ')' : '', h('span',{class:'sr'}, ', ' + what + ', for ' + c.n)),
      open ? h('button',{class:'linkbtn small', type:'button', onclick:() => { const M = L.filter(x => x.d.open).map(x => x.o); M.forEach(o => { o.rungOk = {at:new Date().toISOString(), by:who()}; }); A.save(); draw();
        A.undoToast(money(open) + ' marked as rung up before.', () => { M.forEach(o => { delete o.rungOk; }); A.save(); draw(); }); }}, 'Already rung up') : null); };

  function addItem(it){
    cart = cart || blank();
    const code = it.isbn || it.sku || '';
    const same = code && cart.lines.find(l => l.code === code);
    if (same) same.qty++;
    else cart.lines.push({code, t:it.t, qty:1, price:Number(it.price) || 0, tax:it.tax !== false && !/gift card/i.test(it.cat || ''), cost:it.cost == null ? null : it.cost, stock:true, ask:!(Number(it.price) > 0)});
  }
  function sell(v){
    done = done && Date.now() - done.at < 10 * 60000 ? done : null;
    if (done) return receiptView(v, done.sale);
    cart = cart || blank();
    v.append(head(store(), 'Ring up a sale', 'Scan or search, take the money, hand over the receipt.'));
    if (kind() !== 'none'){ v.append(h('div',{class:'card warn'}, h('p',null,'This store rings sales in ' + KINDS[kind()].t + '. ', rank() >= 4 ? h('a',{href:'#/register'},'Change the register') : 'The owner can change that under Your register.'))); return; }
    const tr = rate();
    if (tr == null) v.append(h('div',{class:'card warn'}, h('p',null,'Sales tax isn\'t set yet, so no tax is added. ', rank() >= 4 ? h('a',{href:'#/register'},'Set it under Your register') : 'Tell the owner.')));
    const t = totals(cart.lines, tr || 0, cart.disc, cart.exempt);

    // find
    const res = h('div',{class:'grid'}), q = h('input',{type:'search', placeholder:'Scan, or type a title or barcode', autocomplete:'off', 'aria-label':'Find an item', style:'min-height:44px'});
    const show = list => { res.textContent = ''; list.forEach(it => res.append(h('button',{class:'btn quiet', type:'button', style:'justify-content:space-between;min-height:44px', onclick:() => { addItem(it); A.route(); }},
      h('span',null, it.t + (it.a ? ' · ' + it.a : '')), h('b',null, (Number(it.price) > 0 ? money(Number(it.price)) : 'No price yet') + (it.have != null && !(A.notCounted && A.notCounted(it)) ? '  (' + it.have + ' here)' : ''))))); };
    q.addEventListener('input', () => show(find(sellable(), q.value)));
    q.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); const hit = find(sellable(), q.value); if (hit.length === 1){ addItem(hit[0]); A.route(); } else if (!hit.length) toast('Not in Inventory. Add it as a one-off line below.'); } });
    if (A.scanner) A.scanner.listen(q, code => { const hit = find(sellable(), code); if (hit.length){ addItem(hit[0]); A.route(); } else { toast('Not in Inventory: ' + code + '. Add it as a one-off line.'); if (A.scanner.beep) A.scanner.beep(false); } });
    const cam = A.scanner && A.scanner.camButton ? A.scanner.camButton(code => { const hit = find(sellable(), code); if (hit.length){ addItem(hit[0]); A.route(); } else toast('Not in Inventory: ' + code); }, h('div'), {}) : null;
    // one-off line
    const ot = h('input',{type:'text', placeholder:'What is it?', maxlength:'120', 'aria-label':'One-off item'}), op = h('input',{type:'number', min:'0', step:'0.01', inputmode:'decimal', placeholder:'Price', 'aria-label':'Price', style:'max-width:7em'});
    // fixw22 (a03): a one-off line can be a service with no sales tax; service kinds start with it ticked
    if (!cart.svcSet) cart.svc = A.serviceKind();
    const osv = h('input',{type:'checkbox', checked:cart.svc}); osv.addEventListener('change', () => { cart.svc = osv.checked; cart.svcSet = true; });
    const addOne = () => { const p = num(op.value); if (!ot.value.trim()) return ot.focus(); if (!(p >= 0)) return op.focus(); cart.lines.push({code:'', t:ot.value.trim(), qty:1, price:r2(p), tax:!cart.svc, cost:null, stock:false}); A.route(); };
    op.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); addOne(); } });
    v.append(h('div',{class:'card grid'}, q, cam, res,
      h('details',{open:A.serviceKind() ? '' : null}, h('summary',null, A.serviceKind() ? 'A service, or something not in Inventory' : 'Something not in Inventory'),
        h('div',{class:'row'}, ot, op, h('button',{class:'btn quiet', type:'button', onclick:addOne}, 'Add')),
        tr === 0 ? null : h('label',{class:'small', style:'display:block'}, osv, ' Service (not taxed)'))));

    // the cart
    const c = h('div',{class:'card'});
    c.append(h('div',{class:'row', style:'justify-content:space-between;align-items:baseline'}, h('h2',null,'This sale'),
      h('b',{style:'font-size:1.4rem', 'aria-live':'polite'}, t.items + ' item' + (t.items === 1 ? '' : 's'))));
    if (!cart.lines.length) c.append(hint('Nothing yet. Scan a barcode, or search above.'));
    cart.lines.forEach((l, i) => {
      const qb = (d, lab) => h('button',{class:'btn quiet sm', type:'button', 'aria-label':lab + ' ' + l.t, style:'min-width:44px;min-height:44px', onclick:() => { l.qty += d; if (l.qty <= 0) cart.lines.splice(i, 1); A.route(); }}, d > 0 ? '+' : '−');
      c.append(h('div',{class:'row', style:'justify-content:space-between;border-top:1px solid var(--line,#ddd);padding:.3rem 0'},
        h('span',null, l.t, tr === 0 || l.dep ? '' : l.stock ? (l.tax ? '' : h('span',{class:'small muted'}, ' · no tax'))
          : h('button',{class:'linkbtn small', type:'button', 'aria-label':l.t + (l.tax ? ': taxed. Tap to make it a service with no tax' : ': service, not taxed. Tap to tax it'), onclick:() => { l.tax = !l.tax; A.route(); }}, l.tax ? ' · taxed' : ' · service, no tax')),
        l.ask ? askPrice(l) : null,
        l.oid ? h('span',{class:'row'}, h('button',{class:'linkbtn small', type:'button', 'aria-label':'Take the order off this sale: ' + l.t, onclick:() => { cart.lines = cart.lines.filter(x => x.oid !== l.oid); cart.orders = (cart.orders || []).filter(x => x.id !== l.oid); A.route(); }}, l.price < 0 ? '' : 'Take off'), h('span',{style:'min-width:5.5em;text-align:right'}, money(l.price))) :
        h('span',{class:'row'}, qb(-1, 'One less'), h('b',null, String(l.qty)), qb(1, 'One more'), h('span',{style:'min-width:5.5em;text-align:right'}, money(r2(l.qty * l.price))))));
    });
    if (cart.lines.length){
      const dv = h('input',{type:'number', min:'0', step:'0.01', inputmode:'decimal', value:cart.disc ? cart.disc.v : '', style:'max-width:6em', 'aria-label':'Discount'});
      const dk = h('select',{'aria-label':'Discount kind'}, h('option',{value:'pct', selected:!cart.disc || cart.disc.kind === 'pct'}, '%'), h('option',{value:'amt', selected:cart.disc && cart.disc.kind === 'amt'}, '$ off'));
      const setD = () => { const n = num(dv.value); cart.disc = n > 0 ? {kind:dk.value, v:n} : null; A.route(); };
      dv.addEventListener('change', setD); dk.addEventListener('change', setD);
      const ex = h('input',{type:'checkbox', checked:cart.exempt}); ex.addEventListener('change', () => { cart.exempt = ex.checked; A.route(); });
      const exw = h('input',{type:'text', value:cart.exemptWhy, placeholder:'Certificate or reason', maxlength:'80', style:'max-width:16em', 'aria-label':'Tax exempt reason'}); exw.addEventListener('change', () => { cart.exemptWhy = exw.value; });
      c.append(h('details',{style:'margin-top:.5rem'}, h('summary',null,'Discount or tax exempt'),
        h('div',{class:'row'}, h('label',{class:'small'}, 'Discount ', dv, ' ', dk)),
        h('label',{class:'small', style:'display:block'}, ex, ' Tax exempt (a school, church or reseller) ', cart.exempt ? exw : null),
        cart.exempt ? hint('Keep their exemption certificate' + (A.taxState().wi ? ' (in Wisconsin, form S-211)' : '') + ' with your records.') : null));
      c.append(h('table',{class:'tbl', style:'margin-top:.5rem'}, h('tbody',null,
        h('tr',null, h('td',null,'Subtotal'), h('td',{style:'text-align:right'}, money(t.sub))),
        t.disc ? h('tr',null, h('td',null,'Discount'), h('td',{style:'text-align:right'}, '-' + money(t.disc))) : null,
        h('tr',null, h('td',null, cart.exempt ? 'Tax exempt' : 'Tax (' + (tr || 0) + '%)'), h('td',{style:'text-align:right'}, money(t.tax))),
        h('tr',null, h('td',null, h('b',null,'Total')), h('td',{style:'text-align:right'}, h('b',{style:'font-size:1.6rem'}, money(t.total)))))));
    }
    v.append(c);
    if (cart.lines.some(l => l.ask)) v.append(h('p',{class:'msg'}, 'Type the price first, then take the payment.')); else if (cart.lines.length) v.append(payCard(t));
    if (cart.lines.length) v.append(h('p',null, h('button',{class:'linkbtn small', type:'button', onclick:() => { cart = blank(); A.route(); }}, 'Clear this sale')));
    setTimeout(() => { if (document.activeElement === document.body || !document.activeElement) q.focus(); }, 0);
  }

  // an item that came in with no selling price (receive.js): asked here, never sold for $0
  function askPrice(l){ const p = h('input',{type:'number', min:'0', step:'0.01', inputmode:'decimal', placeholder:'Price', 'aria-label':'Price of ' + l.t, style:'max-width:7em'});
    p.addEventListener('change', () => { const n = num(p.value); if (!(n > 0)) return; l.price = r2(n); delete l.ask; A.route(); }); return p; }
  function payCard(t){
    const c = h('div',{class:'card grid'}, h('h2',null,'Take payment'));
    const finish = pay => {
      const st = R(), s = makeSale(cart, rate() || 0, pay, who(), new Date(), receiptNo(st.sales));
      st.sales.push(s); moveStock(sellable(), s.lines, -1); orderPaid(s, cart.orders); trim(st); remember(s.day); A.save();
      cart = null; done = {sale:s, at:Date.now()}; A.route();
    };
    // cash
    const quick = h('div',{class:'row'});
    quickCash(t.total).forEach((v, i) => quick.append(big(i ? money(v) : 'Exact ' + money(v), {class:'btn' + (i ? ' quiet' : ''), onclick:() => finish({method:'Cash', tendered:v})})));
    const other = h('input',{type:'number', min:'0', step:'0.01', inputmode:'decimal', placeholder:'Other amount', 'aria-label':'Cash given', style:'max-width:9em'});
    const go = () => { const n = num(other.value); if (!(n >= t.total)) return toast('That\'s less than ' + money(t.total)); finish({method:'Cash', tendered:n}); };
    other.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); go(); } });
    c.append(h('div',null, h('b',null,'💵 Cash: what did they hand you?'), quick, h('div',{class:'row'}, other, h('button',{class:'btn quiet', type:'button', onclick:go}, 'Take it'))));
    // card
    const rd = R().set.reader || 'your card reader';
    const ref = h('input',{type:'text', maxlength:'40', placeholder:'Last 4 or approval code (optional)', 'aria-label':'Card reference', style:'max-width:16em'});
    c.append(h('div',null, h('b',null,'💳 Card'), hint('Charge ' + money(t.total) + ' on ' + rd + ' first. Tap Paid only after the reader says Approved.'),
      h('div',{class:'row'}, big('Card paid ' + money(t.total), {onclick:() => finish({method:'Card', ref:ref.value})}), ref)));
    // other
    const om = h('select',{'aria-label':'Other way to pay'}, PAY.filter(p => p !== 'Cash' && p !== 'Card').map(p => h('option',{value:p}, p)));
    const oref = h('input',{type:'text', maxlength:'40', placeholder:'Check number or gift card code', 'aria-label':'Reference', style:'max-width:14em'});
    c.append(h('details',null, h('summary',null,'Check, gift card or store credit'), h('div',{class:'row'}, om, oref,
      h('button',{class:'btn quiet', type:'button', onclick:() => finish({method:om.value, ref:oref.value})}, 'Paid ' + money(t.total)))));
    return c;
  }

  function printReceipt(s){
    const w = window.open('', '_blank', 'width=380,height=600'); if (!w) return toast('Allow pop-ups to print the receipt');
    w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>' + esc(s.no) + '</title><style>' + RCPT_CSS + '</style></head><body>' + receiptHtml(s, store()) + '</body></html>');
    w.document.close(); w.focus(); setTimeout(() => { try { w.print(); } catch(e){} }, 250);
  }
  function receiptView(v, s){
    v.append(head(store(), 'Sale done 🎉', s.items + ' item' + (s.items === 1 ? '' : 's') + ' · ' + money(s.total) + ' · ' + s.pay.method));
    if (s.pay.method === 'Cash' && s.pay.change != null) v.append(h('div',{class:'card good'}, h('p',{style:'font-size:1.6rem;margin:0'}, 'Change: ', h('b',null, money(s.pay.change)))));
    v.append(h('div',{class:'row'}, big('Next customer', {onclick:() => { done = null; A.route(); }}),
      h('button',{class:'btn quiet', type:'button', onclick:() => printReceipt(s)}, '🖨️ Print receipt'),
      h('button',{class:'btn quiet', type:'button', onclick:e => A.copy(receiptText(s, store()), e.target)}, 'Copy receipt to text or email')));
    (s.orders || []).forEach(x => { const o = orderOf(x), c = custOf(x.cust); if (!o) return; const left = orderDue(o);
      v.append(h('p',{class:'card soft'}, '✓ ' + c.n + "'s order: " + o.item + ' is marked paid' + (left ? ' ' + money(o.paid) + (+o.price > 0 ? ' of ' + money(o.price) : '') : ' in full') + '. ', h('a',{href:'#/pickup', onclick:() => { A.pickupFind = c.n; }}, 'See it in Customer pickup ›'))); });
    v.append(h('pre',{class:'card small', style:'white-space:pre-wrap'}, receiptText(s, store())));
  }

  // ---------- Sales and returns ----------
  let salesDay = null, open = null, asked = '';
  function salesView(v){
    v.append(head('Money · ' + store(), 'Sales and returns', 'Every sale rung up in this app: the day, how people paid, and returns.'));
    if (rank() < 3){ v.append(A.needLevel ? A.needLevel('manager', 'Sales and returns') : hint('Store managers and the owner see this.')); return; }
    const st = R(), want = (A.param && A.param()) || ''; if (/^\d{4}-\d\d-\d\d$/.test(want) && want !== asked) salesDay = want; asked = want; salesDay = salesDay || today();
    const picker = h('input',{type:'date', value:salesDay, max:today(), 'aria-label':'Day'}); picker.addEventListener('change', () => { if (picker.value){ salesDay = picker.value; A.route(); } });
    v.append(h('div',{class:'card row'}, picker, h('a',{class:'btn', href:'#/sell'}, '🧾 Ring up a sale')));
    const t = dayTotals(st.sales, salesDay), kept = !st.sales.some(s => s.day === salesDay) && st.days[salesDay];
    const T = kept || t;
    const stat = (l, val, sub) => h('div',{class:'stat'}, h('span',{class:'small muted'}, l), h('b',{style:'display:block;font-size:1.5rem'}, val), sub ? h('span',{class:'small muted'}, sub) : null);
    v.append(h('div',{class:'card'}, h('h2',null,'The day'), h('div',{class:'grid g3'},
      stat('Money taken', money(T.taken), 'after change and refunds'), stat('Sales', money(T.sales), 'after discounts, before tax'),
      stat('Receipts', String(T.orders), T.items + ' items'), stat('Sales tax collected', money(r2(T.tax - (T.refundTax || 0))), 'after refunds; owed to the state'),
      stat('Discounts', money(T.discounts)), stat('Refunds', money(T.refunded)))));
    const pays = Object.keys(T.pay || {});
    if (pays.length) v.append(h('div',{class:'card'}, h('h2',null,'How people paid'), h('table',{class:'tbl'}, h('tbody',null, pays.map(k => h('tr',null, h('td',null,k), h('td',null, h('b',null, money(T.pay[k]))),
      h('td',{class:'small muted'}, k === 'Cash' ? A.viewOn('till') ? h('a',{href:'#/till'}, 'Should be in the drawer') : 'Cash you took in' : k === 'Card' ? 'Your card company pays this to the bank' : '')))))));
    if (kept && kept.orders){ v.append(hint('Receipts from this day are no longer kept one by one; the totals are.')); return; }
    const list = st.sales.filter(s => s.day === salesDay || (s.refunds || []).some(r => dayOf(new Date(r.at)) === salesDay)).slice().reverse();
    const box = h('div',{class:'card'}, h('h2',null,'Receipts (' + list.length + ')'));
    if (!list.length) box.append(hint('No sales this day.'));
    list.forEach(s => box.append(saleRow(s)));
    v.append(box);
  }
  function saleRow(s){
    const lf = left(s), canReturn = !s.voided && lf.some(x => x > 0);
    const row = h('details',{open:open === s.id}, h('summary',null, A.clockAt(s.at) + ' · ' + s.no + ' · ' + s.items + ' item' + (s.items === 1 ? '' : 's') + ' · ',
      h('b',null, money(s.total)), ' · ' + s.pay.method + (s.voided ? ' · VOIDED' : '') + ((s.refunds || []).length ? ' · returns ' + money(r2(s.refunds.reduce((a, r) => a + r.amt, 0))) : '')));
    row.addEventListener('toggle', () => { if (row.open) open = s.id; });
    row.append(h('pre',{class:'small', style:'white-space:pre-wrap'}, receiptText(s, store())),
      h('div',{class:'row'}, h('button',{class:'btn quiet sm', type:'button', onclick:() => printReceipt(s)}, '🖨️ Print')));
    if (canReturn) row.append(returnForm(s));
    if (!s.voided && s.day === today() && !(s.refunds || []).length) row.append(h('p',null, h('button',{class:'linkbtn small', type:'button', onclick:() => voidSale(s)}, 'Void this sale (rung up by mistake)')));
    return row;
  }
  function returnForm(s){
    const lf = left(s), f = h('div',{class:'card soft grid'}, h('b',null,'Return items'));
    const boxes = s.lines.map((l, i) => { const inp = h('input',{type:'number', min:'0', max:String(lf[i]), step:'1', value:'0', inputmode:'numeric', style:'max-width:5em', 'aria-label':'How many ' + l.t});
      return {i, inp, row:lf[i] ? h('label',{class:'row small'}, inp, ' of ' + lf[i] + ' × ' + l.t + ' (' + money(l.price) + ')') : null}; });
    const say = h('p',{class:'big'}), method = h('select',{'aria-label':'Refund to'}, PAY.map(p => h('option',{value:p, selected:p === s.pay.method}, p)));
    const shelf = h('input',{type:'checkbox', checked:true}), why = h('input',{type:'text', maxlength:'120', placeholder:'Why (optional)', 'aria-label':'Why'});
    const picks = () => { const p = {}; boxes.forEach(b => { p[b.i] = Math.floor(num(b.inp.value) || 0); }); return p; };
    const upd = () => { const a = refundFor(s, picks()); say.textContent = a ? 'Refund ' + money(a) + ' as ' + method.value + '.' : 'Pick what comes back.'; };
    boxes.forEach(b => b.inp.addEventListener('input', upd)); method.addEventListener('change', upd);
    const all = h('button',{class:'btn quiet sm', type:'button', onclick:() => { boxes.forEach(b => { b.inp.value = String(lf[b.i]); }); upd(); }}, 'All of it');
    const scan = h('input',{type:'text', placeholder:'Or scan each item', 'aria-label':'Scan returned item', style:'max-width:14em'});
    const onCode = code => { const b = boxes.find(x => s.lines[x.i].code && s.lines[x.i].code.toUpperCase() === String(code).toUpperCase() && +x.inp.value < lf[x.i]);
      if (b){ b.inp.value = String(+b.inp.value + 1); upd(); } else toast('That isn\'t on this receipt, or all of it is back already'); };
    scan.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); onCode(scan.value.trim()); scan.value = ''; } });
    if (A.scanner) A.scanner.listen(scan, onCode);
    f.append(h('div',{class:'row'}, all, scan), boxes.map(b => b.row),
      h('label',{class:'small'}, 'Refund to ', method), h('label',{class:'small'}, shelf, ' Back on the shelf (untick if damaged)'), why, say,
      h('button',{class:'btn', type:'button', onclick:() => {
        const p = picks(), a = refundFor(s, p); if (!a) return toast('Pick what comes back first');
        const backLines = s.lines.map((l, i) => Object.assign({}, l, {qty:Math.min(p[i] || 0, lf[i])}));
        const r = applyRefund(s, p, method.value, who(), why.value); if (!r) return;
        if (shelf.checked) moveStock(sellable(), backLines, 1);
        if (!left(s).some(x => x > 0)) orderUnpaid(s);
        remember(dayOf(new Date(r.at))); A.save(); open = s.id;
        toast('Give back ' + money(r.amt) + (r.method === 'Card' ? ' on ' + (R().set.reader || 'the card reader') + ' (use its Refund button)' : ' as ' + r.method) + '.'); A.route();
      }}, 'Record the return'));
    upd();
    return f;
  }
  function voidSale(s){
    if (!confirm('Void ' + s.no + ' for ' + money(s.total) + '? Give the money back the way it was paid (' + s.pay.method + '). The items go back on the shelf.')) return;
    s.voided = {at:new Date().toISOString(), who:who()}; moveStock(sellable(), s.lines, 1); orderUnpaid(s); remember(s.day); A.save(); toast('Voided. Give back ' + money(s.total) + ' as ' + s.pay.method + '.'); A.route();
  }

  A.register({id:'register', name:'Your register', what:'Pick which system rings up sales here: Shopify POS, Square, another register, or none (ring sales in this app).', tiers:['owner'],
    views:{register:{t:'Your register', ic:'🧾', render:settings, min:'owner', area:'money', group:'Setup'}}});
  A.register({id:'sell', name:'Ring up sales in this app', what:'For stores with no register system: ring up sales, take cash or cards on any card reader, print receipts, and do returns. Stock and the cash drawer update by themselves.', tiers:['staff','lead','manager','owner'],
    views:{sell:{t:'Ring up a sale', ic:'🧾', render:sell, area:'money', group:'How it\'s going'},
           receipts:{t:'Sales and returns', ic:'📒', render:salesView, min:'manager', area:'money', group:'How it\'s going'}}});
  if (A.addScreenTips) A.addScreenTips({register:'Pick where sales ring up. "No register" turns on Ring up a sale.', sell:'Scan, take the money, Next customer. Card? Charge the reader first, then tap Paid.', receipts:'Open a receipt to return items or void a sale rung by mistake.'});
  // One "Ring up a sale" button on Home: this screen for a store with no register, the register's own steps for the rest.
  if (A.tileGate) { A.tileGate.sell = () => kind() === 'none'; A.tileGate.ringup = () => kind() !== 'none';
    A.tileGate.posguide = () => kind() === 'shopify'; } // wave 4 (zv279): no Shopify guide for a Square or other register
  A.sellBtn = () => kind() === 'none' && A.viewOn('sell') ? h('p',{class:'sellbtn'}, big('🧾 Ring up a sale', {onclick:() => { location.hash = '#/sell'; }})) : null; // Today, above everything else
  // Owner home: until a register is picked, one card asks (stores already on Shopify can just tap Shopify).
  if (window.SSAreas && SSAreas.needs) SSAreas.needs.push(() => rank() >= 4 && A.viewOn('register') && !R().set.kind ? [{t:'Pick where your sales ring up (Shopify, Square, another register, or this app)', href:'#/register', area:'money'}] : []);
  A.ownerHooks.push(v => { if (R().set.kind || window.SSAreas || !A.viewOn('register')) return;
    v.append(h('div',{class:'card soft'}, h('h2',null,'Where do your sales ring up?'), h('p',{class:'small'}, 'Shopify POS, Square, another register, or right here in this app. One tap sets it.'), h('a',{class:'btn quiet', href:'#/register'}, 'Pick your register'))); });
  if (kind() === 'none'){ const d = today(); if (!R().days[d]) remember(d); }
})();
