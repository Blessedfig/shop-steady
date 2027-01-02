// "Are my orders all in?" Matches what vendors say (order confirmations, ship notices, cancellations) with what
// actually came through the door (Receiving), for every vendor. One answer at the top, then only what needs you:
//   - delivered but not checked in, or checked in short  -> with the claim deadline for that vendor
//   - on the way                                         -> with a tracking link; mark it delivered when it comes
//   - backordered (ordered, never shipped)               -> how long it's been waiting
//   - cancelled by the vendor (card declined, out of print) -> so it gets reordered instead of forgotten
//   - payment problems the vendor wrote about
// Getting the notices in: paste the vendor's email (Penguin Random House ship notices, order confirmations and
// cancellations are read line by line), add a PDF, or type a shipment by hand. Any vendor works by hand or CSV.
// Christian, Dec 4 2026: "check my penguinhouse and make sure they are all in? make this part of the app."
// Prices from the vendor's emails are not kept here (staff can open this screen); costs stay in Receiving.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, toast, isoDay, uid} = A;
  const say = s => (A.stockWords ? A.stockWords(s) : s); // k11: items, not books and copies, outside a bookstore
  const S = () => A.state();
  const LEAD = ['lead','manager','owner'];
  const can = () => LEAD.includes(S().tier);
  const site = () => S().site;
  function N(){ const s = S(); s.arrivals = s.arrivals || []; return s.arrivals; }
  const here = () => N().filter(x => x.site === site());
  const today = () => isoDay(new Date());
  const days = (a, b) => Math.round((new Date(b+'T12:00:00') - new Date(a+'T12:00:00')) / 864e5);
  const lc = s => String(s || '').toLowerCase();
  const ncode = c => /^t:/.test(String(c||'')) ? String(c) : String(c||'').replace(/[\s-]/g,''); // ISBNs lose spaces and dashes; title keys (t:...) stay as they are

  // ---------- claim windows ----------
  // Receiving (damage reports) keeps the vendor rules in A.claimRule(name). The vendor's own database values
  // (vendors.claim_days, claim_from, claim_how: supabase/arrivals.sql) win when the owner has set them.
  const FALLBACK = [[/penguin|random house|\bprh\b/i, 10, 'Retail terms said 10 days from receipt; PRH order confirmations (Dec 2026) say 30. The app reminds you at the shorter one.'],
    [/faire/i, 14, ''], [/amazon/i, 30, ''],
    [/ebay/i, 30, 'eBay Money Back Guarantee: open a request in Purchases within 30 days of the latest estimated delivery date.'],
    [/abebooks/i, 30, 'Contact the bookseller from My Purchases on AbeBooks first; ask AbeBooks Customer Support if they do not answer. Check the seller\'s terms on the order.']];
  A.vendorClaims = A.vendorClaims || {};
  function claimDays(ven){
    const db = A.vendorClaims[lc(ven)]; if (db && db.days) return {days:db.days, from:db.from || 'receipt', how:db.how || ''};
    const r = A.claimRule ? A.claimRule(ven) : null, f0 = FALLBACK.find(x => x[0].test(ven || ''));
    if (f0 && (!r || r.id === 'other')) return {days:f0[1], from:'receipt', how:f0[2]};
    if (r && r.days) return {days:r.days, from:'receipt', how:r.where || '', rule:r};
    const f = FALLBACK.find(x => x[0].test(ven || '')); return f ? {days:f[1], from:'receipt', how:f[2]} : {days:5, from:'receipt', how:'No window on file for this vendor; freight claims are usually due within 5 days.'};
  }
  // One source of truth: once the database has a window for a vendor, Receiving's claim rule uses it too.
  function wrapClaimRule(){
    const base = A.claimRule; if (!base || base._allin) return;
    const w = name => { const r = base(name), db = A.vendorClaims[lc(name)]; return db && db.days ? Object.assign({}, r, {days:db.days}, db.how ? {fromDb:db.how} : {}) : r; };
    w._allin = true; A.claimRule = w;
  }
  wrapClaimRule(); document.addEventListener('DOMContentLoaded', wrapClaimRule);
  let claimsLoaded = false;
  async function loadClaims(){
    if (claimsLoaded || A.demo || !A.sb) return; claimsLoaded = true;
    const r = await A.sb.from('vendor_directory').select('name, claim_days, claim_from, claim_how').then(x => x, () => ({}));
    if (r && r.data) r.data.forEach(v => { if (v.claim_days) A.vendorClaims[lc(v.name)] = {days:v.claim_days, from:v.claim_from, how:v.claim_how}; });
  }

  // ---------- reading vendor emails ----------
  const flat = t => String(t || '').replace(/<br\s*\/?>/gi,'\n').replace(/<\/(td|tr|p|div|li|table)>/gi,' \n').replace(/<[^>]+>/g,' ')
    .replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&#39;/g,"'").replace(/[ \t\r]+/g,' ');
  const one = t => flat(t).replace(/\s+/g,' ').trim();
  const mdY = s => { const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s || ''); return m ? m[3]+'-'+m[1].padStart(2,'0')+'-'+m[2].padStart(2,'0') : ''; };
  const carrierOf = t => /^1Z/i.test(t) ? 'UPS' : /^\d{12}$|^\d{15}$/.test(t) ? 'FedEx' : /^(9[1-5]\d{18,20}|[A-Z]{2}\d{9}US)$/.test(t) ? 'USPS' : '';
  const trackUrl = t => { const c = carrierOf(t); return c === 'UPS' ? 'https://www.ups.com/track?loc=en_US&tracknum='+encodeURIComponent(t)
    : c === 'FedEx' ? 'https://www.fedex.com/fedextrack/?trknbr='+encodeURIComponent(t) : c === 'USPS' ? 'https://tools.usps.com/go/TrackConfirmAction?tLabels='+encodeURIComponent(t) : ''; };
  const title = s => String(s || '').replace(/\s+/g,' ').trim().slice(0, 80);

  // Penguin Random House "Email ASN" (ship notice): one block per box, with PO, ISBN, quantity and UPS tracking.
  function prhAsn(text){
    const out = [];
    String(text).split(/PENGUIN RANDOM HOUSE EMAIL ASN/i).slice(1).forEach(b => {
      const t = one(b), date = mdY((/SHIP DATE:\s*([\d/]+)/i.exec(t) || [])[1]);
      const dlv = (/RH DELIVERY:\s*(\d+)/i.exec(t) || [])[1] || '', ship = ((/SHIPPER:\s*(.+?)\s+TOTAL BOOKS/i.exec(t) || [])[1] || '').replace(/^UPSN:/,'');
      const trk = (/Tracking:\s*([A-Z0-9]{8,30})/i.exec(t) || [])[1] || '';
      const lines = []; const re = /(\d{6,13})\s+(.+?)\s+(?:[\dX]{10}\s+)?(\d{1,4})\s+\d+\.\d\d\s+(?:\d{20}\s+)?(97[89]\d{10})\s+PO:\s*(\1)/g; let m;
      while ((m = re.exec(t))) lines.push({code:m[4], t:title(m[2]), qty:+m[3], po:m[5]});
      if (!lines.length) return; // an empty notice (PRH sends a few with no books)
      const pos = [...new Set(lines.map(l => l.po))];
      pos.forEach(po => out.push({kind:'ship', ven:'Penguin Random House', po, ref:dlv, date, tracking:trk, carrier:carrierOf(trk) || (/ups/i.test(ship) ? 'UPS' : ''), service:ship,
        lines:lines.filter(l => l.po === po).map(({code, t, qty}) => ({code, t, qty}))}));
    });
    return out;
  }
  // PRH order confirmation e-mail ("Thank you for your order!") and the attached PDF's text.
  function prhConfirm(text){
    const out = [];
    String(text).split(/Thank you for your order!/i).slice(1).forEach(b => {
      const raw = flat(b), t = one(b);
      const ord = (/Order #:\s*(\d+)/i.exec(t) || [])[1], po = (/Purchase Order #:\s*(\d+)/i.exec(t) || [])[1]; if (!ord && !po) return;
      const date = mdY((/(\d{1,2}\/\d{1,2}\/\d{4})\s+Order #/.exec(t) || [])[1]);
      const lines = []; const re = /^\s*(\d{1,4})\s+(97[89]\d{10})\s+(.+?)\s{2,}(Backordered|[\d.]+\s+[\d.]+\s+[\d.]+)\s*$/gim; let m;
      while ((m = re.exec(raw))) lines.push({code:m[2], t:title(m[3]), qty:+m[1], bo:/Backordered/i.test(m[4])});
      if (!lines.length){ const r2 = /\b(\d{1,4})\s+(97[89]\d{10})\s+(.+?)\s+(Backordered|\d+\.\d\d\s+\d+\.\d\d\s+\d+\.\d\d)(?=\s+\d{1,4}\s+97[89]|\s+Item subtotal|$)/g;
        while ((m = r2.exec(t))) lines.push({code:m[2], t:title(m[3]), qty:+m[1], bo:/Backordered/i.test(m[4])}); }
      if (lines.length) out.push({kind:'order', ven:'Penguin Random House', order:ord || '', po:po || '', date, lines});
    });
    // the PDF confirmation: "N 9780593816066 0593816064 ... US 24 3 Out of Stock B/O"
    const t = one(text), pdfPo = (/PURCHASE ORDER NO\.?\s*(\d+)/i.exec(t) || [])[1];
    if (pdfPo && !out.some(o => o.po === pdfPo)){
      const lines = []; const re = /(97[89]\d{10})\s+[\dX]{10}\s+(.*?)\s*US\s+\d+\s+(\d+)\s+(Out of Stock B\/O|\d+\.\d\d)/g; let m;
      while ((m = re.exec(t))) lines.push({code:m[1], t:title(m[2]), qty:+m[3], bo:/B\/O/.test(m[4])});
      const ord = (/Sales Order:?\s*(\d+)/i.exec(t) || [])[1] || '';
      if (lines.length) out.push({kind:'order', ven:'Penguin Random House', order:ord, po:pdfPo, date:mdY((/Date:?\s*([\d/]+)/.exec(t) || [])[1]), lines});
    }
    return out;
  }
  // PRH cancellations: the "Order Change Confirmation" table and Customer Solutions' "cancelled due to a credit card issue" list.
  function prhCancel(text){
    const out = [], t = one(text);
    if (!/cancel/i.test(t)) return out;
    if (/Order Change|have been cancelled/i.test(t)){
      const ord = (/Order #:\s*(\d+)/i.exec(t) || [])[1] || '', po = (/Purchase Order #:\s*(\d+)/i.exec(t) || [])[1] || '';
      const date = (() => { const m = /Order Change Date:\s*([A-Za-z]+)\s+(\d{1,2})\s*,\s*(\d{4})/.exec(t); if (!m) return ''; const d = new Date(m[1]+' '+m[2]+' '+m[3]); return isNaN(d) ? '' : isoDay(d); })();
      const lines = []; const re = /\b\d{2,3}\s+(\d{1,4})\s+(97[89]\d{10})\s+(.+?)\s+(Cancel[^]*?Authorization|Web Cancellation|Cancel[^\d]{0,40})(?=\s+\d{2,3}\s+\d{1,4}\s+97[89]|\s+Prices|$)/g; let m;
      while ((m = re.exec(t))) lines.push({code:m[2], t:title(m[3]), qty:+m[1], why:m[4].replace(/^Cancel\s*-?\s*/i,'').trim()});
      if (lines.length) out.push({kind:'cancel', ven:'Penguin Random House', order:ord, po, date, lines, why:lines[0].why});
    }
    if (/cancelled due to|canceled due to/i.test(t)){
      const why = (/cancell?ed due to (?:a )?(.+?):/i.exec(t) || [])[1] || '';
      const re = /\b(\d{7,8})\s+0000\d0\s+\d+\s+.+?\s+(\d{9,13})\s+(\d{1,4})\s+(97[89]\d{10})\s+(.+?)(?=\s+\d{1,2}\/\d{1,2}\/\d{4}|\s+\d{7,8}\s+0000\d0|\s+Please|$)/g; let m;
      const by = {}; while ((m = re.exec(t))){ const k = m[1]; (by[k] = by[k] || {order:k, po:m[2], lines:[]}).lines.push({code:m[4], t:title(m[5]), qty:+m[3]}); }
      Object.values(by).forEach(o => { if (!out.some(x => x.kind === 'cancel' && x.order === o.order)) out.push({kind:'cancel', ven:'Penguin Random House', order:o.order, po:o.po, date:'', lines:o.lines, why:why ? why.replace(/\s+issue$/i,' problem') : 'Cancelled by the vendor'}); });
    }
    return out;
  }
  function prhPayment(text){
    const t = one(text);
    // "Order # requires prepayment ... If payment is not received the order will cancel on 12/14/2026" (Customer Solutions,
    // subject "Cancelled Orders"): not cancelled yet. Pay by phone before that day and the books still come.
    if (/requires prepayment/i.test(t)){
      const ord = (/Order #:\s*(\d{6,9})/i.exec(t) || [])[1] || '', po = (/PO #:\s*(\d+)/i.exec(t) || [])[1] || '';
      const m = /will cancel on\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i.exec(t), cancelOn = m ? m[3]+'-'+m[1].padStart(2,'0')+'-'+m[2].padStart(2,'0') : '';
      const phone = (/call customer service at\s*([\d-]{12})/i.exec(t) || [])[1] || '';
      const lines = [...t.matchAll(/Qty:\s*(\d+)\s*\|\s*ISBN:\s*(97[89]\d{10})\s*\|\s*Title:\s*(.+?)\s*\|/gi)].map(x => ({code:x[2], t:title(x[3]), qty:+x[1]}));
      if (ord) return [{kind:'payment', ven:'Penguin Random House', order:ord, po, ref:'prepay', date:'', cancelOn, phone, lines,
        why:'Needs prepayment'+(cancelOn ? ': pay by '+A.fmtDate(cancelOn)+' or it cancels' : ' or it cancels')+'. Call '+(phone || 'customer service')+' to pay, and ask them to remove the cancel date.'}];
    }
    if (!/(credit card|payment).{0,80}(rejected|declined)/i.test(t)) return [];
    const orders = [...t.matchAll(/Order #?\s*(\d{6,9})/gi)].map(m => m[1]), dlv = (/delivery number\s*(\d+)/i.exec(t) || [])[1] || '';
    return orders.length ? [{kind:'payment', ven:'Penguin Random House', order:orders[0], po:'', ref:dlv, date:'', lines:[], why:'The card on file was declined. Call the vendor with another way to pay, or the order may be cancelled.'}] : [];
  }

  // ---------- shop emails: Amazon, eBay, AbeBooks (used copies and special orders) ----------
  // These carry no ISBN, so a line's code is made from its title: the order, ship and delivered emails all use the same title.
  const tkey = t => 't:'+String(t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(Boolean).slice(0, 8).join('-');
  const tline = (t, qty) => ({code:tkey(t), t:title(t), qty:qty || 1});
  const plain = t => String(t||'').replace(/[\u034f\u200b-\u200f\u202a-\u202e]/g,'');
  function amazonMail(text){
    const raw = plain(flat(text)), t = raw.replace(/\s+/g,' ');
    if (!/amazon/i.test(t)) return [];
    const order = (/Order\s*#\s*(\d{3}-\d{7}-\d{7})/i.exec(t) || /(\d{3}-\d{7}-\d{7})/.exec(t) || [])[1]; if (!order) return [];
    const lines = []; const re = /^\s*\*\s*(.+?)\s*\n\s*Quantity:\s*(\d+)/gm; let m;
    while ((m = re.exec(raw))) lines.push(tline(m[1], +m[2]));
    const base = {ven:'Amazon', order, po:'', date:today()};
    if (/payment declined|difficulty processing your payment/i.test(t)) return [Object.assign(base, {kind:'payment', lines:[], why:'Amazon could not charge the card. It retries on its own; update the payment in Your Orders if it keeps failing.'})];
    if (!lines.length) return [];
    // the progress bar in every Amazon email says "Ordered Shipped Out for delivery Delivered", so read the headline, not the bar
    if (/items were cancelled|items cancelled|has been cancelled/i.test(t)) return [Object.assign(base, {kind:'cancel', lines, why:'Cancelled on Amazon'})];
    if (/package was delivered|Delivered today/i.test(t)) return [Object.assign(base, {kind:'ship', lines, deliveredOn:today(), merge:true})];
    if (/package was shipped|package is out for delivery|has shipped/i.test(t)) return [Object.assign(base, {kind:'ship', lines, merge:true})];
    if (/thanks for your order|order confirmation|ordered:/i.test(t)) return [Object.assign(base, {kind:'order', lines})];
    return [];
  }
  function ebayMail(text){
    const t = plain(one(text)); if (!/ebay/i.test(t)) return [];
    const order = (/Order number:\s*([\d-]{8,20})/i.exec(t) || [])[1]; if (!order) return [];
    const at = t.search(/\s(?:Price:|Item ID:)/); if (at < 0) return [];
    const before = t.slice(0, at), cut = Math.max(...['Track your order','Track order','here to help.','Congratulations on your purchase!','View order details'].map(k => { const i = before.lastIndexOf(k); return i < 0 ? -1 : i + k.length; }));
    const item = before.slice(Math.max(0, cut)).trim().slice(-160);
    if (!item) return [];
    const carrier = (/Carrier:\s*([A-Za-z ]{2,20}?)\s+(?:For questions|Tracking|Estimated|$)/i.exec(t) || [])[1] || '';
    const trk = (/Tracking (?:number|#):?\s*([A-Z0-9]{8,34})/i.exec(t) || [])[1] || '';
    const base = {ven:'eBay', order, po:'', date:today(), lines:[tline(item, +((/Quantity:\s*(\d+)/i.exec(t) || [])[1] || 1))]};
    if (/order (?:was|has been) cancell?ed|cancellation/i.test(t)) return [Object.assign(base, {kind:'cancel', why:'Cancelled on eBay'})];
    if (/was delivered|has been delivered|Delivered:/i.test(t)) return [Object.assign(base, {kind:'ship', deliveredOn:today(), tracking:trk, carrier, merge:true})];
    if (/out for delivery|has shipped|is on its way|shipped/i.test(t)) return [Object.assign(base, {kind:'ship', tracking:trk, carrier, merge:true})];
    if (/order (?:is )?confirmed|congratulations on your purchase|you bought/i.test(t)) return [Object.assign(base, {kind:'order'})];
    return [];
  }
  function abeMail(text){
    const raw = plain(flat(text)), t = raw.replace(/\s+/g,' '); if (!/abebooks/i.test(t)) return [];
    const order = (/Sales Order (?:No\.|Number)\s*:?\s*(\d{6,12})/i.exec(t) || [])[1]; if (!order) return [];
    const lines = []; const re = /Title:\s*(.+?)\s*\n(?:[^\n]*\n){0,2}?\s*Quantity:\s*(\d+)/g; let m;
    while ((m = re.exec(raw))) lines.push(tline(m[1], +m[2]));
    if (!lines.length){ const r2 = /Title:\s*(.+?)\s+(?:Author:|Quantity:)/gi; while ((m = r2.exec(t))) lines.push(tline(m[1], 1)); }
    const seller = ((/Bookseller:\s*(.+?)\s+(?:AbeBooks|Order Date|has)/i.exec(t) || [])[1] || '').trim();
    const trk = (/Tracking Number:\s*([A-Z0-9]{8,34})/i.exec(t) || [])[1] || '';
    const base = {ven:'AbeBooks', order, po:'', ref:seller, date:today(), lines};
    if (!lines.length) return [];
    if (/cancel/i.test(t) && /order (?:has been )?cancell?ed|cancellation/i.test(t)) return [Object.assign(base, {kind:'cancel', why:'Cancelled by the bookseller'})];
    if (/Tracking Information Added|has shipped|Item Status:\s*Shipped/i.test(t)) return [Object.assign(base, {kind:'ship', tracking:trk, carrier:carrierOf(trk) || ((/Shipping Company:\s*(\w+)/i.exec(t) || [])[1] || '').toUpperCase(), merge:true})];
    if (/Order has been (?:Received|Confirmed)|Order Received|Confirmed/i.test(t)) return [Object.assign(base, {kind:'order'})];
    return [];
  }

  // Faire: "Thanks for your order", "<Brand> is working on your order ... will ship on", "has shipped", "delivered".
  // Faire's emails show at most three products (as pictures) and no quantities, so a Faire order is followed as a whole:
  // a ship notice with no product list counts the whole order as shipped. Faire's Shopify app ("Faire: Buy Wholesale")
  // adds the stock to Shopify itself when the order is delivered, so Faire boxes don't ask for "add to Shopify counts".
  function faireMail(html){
    const raw = String(html||''), t = plain(one(raw)); if (!/faire/i.test(raw)) return [];
    const order = ((/Order summary\s+#?([A-Z0-9]{10})\b/.exec(t) || /Order #?\s*([A-Z0-9]{10})\b/.exec(t) || [])[1]) || (((/\/orders\/o_([a-z0-9]{10})/i.exec(raw) || [])[1]) || '').toUpperCase();
    if (!order) return [];
    const brand = ((/([A-Z][\w&'’. -]{1,60}?) is working on your order/.exec(t) || /Your order (?:with|from) ([\w&'’. -]{2,60}?) (?:will ship|has shipped|is on its way|was delivered|has been delivered)/i.exec(t) || /as soon as ([\w&'’. -]{2,60}?)\s+confirms/i.exec(t) || [])[1] || '').trim();
    const head = raw.split(/Ideas for you/i)[0], lines = [];
    // newer order emails print "<product> $15.00 Qty: 2" next to each picture: take the quantity when it is there
    const qtyNear = name => { const i = t.indexOf(name.slice(0, 30)); const q = i >= 0 ? /Qty:\s*(\d{1,4})/.exec(t.slice(i, i + 400)) : null; return q ? +q[1] : 1; };
    for (const m of head.matchAll(/alt="([^"]{3,160})"/g)){ const full = m[1].replace(/&#x27;|&#39;/g,"'").replace(/&amp;/g,'&').trim(), name = full.split(' : ')[0].trim(); if (name && !lines.some(l => l.t === title(name))) lines.push(tline(name, qtyNear(full))); }
    const eta = (/Estimated (?:arrival|delivery)(?: is)?:?\s*([A-Z][a-z]{2} \d{1,2}(?:\s*-\s*\d{1,2})?)/.exec(t) || [])[1] || '';
    const trk = (/Tracking (?:number|#)?:?\s*([A-Z0-9]{8,34})/i.exec(t) || [])[1] || '';
    const size = +((/\b(\d{1,4}) items? ·/.exec(t) || [])[1]) || null; // "76 items · $1,159.44" in the order summary
    const base = {ven:'Faire', order, po:'', ref:brand, date:today(), eta, whole:true, autoCounted:true};
    if (/order (?:was|has been) cancell?ed|cancelled your order/i.test(t)) return [Object.assign(base, {kind:'cancel', lines, why:'Cancelled on Faire'})];
    if (/(?:was|has been) delivered/i.test(t)) return [Object.assign(base, {kind:'ship', lines:[], deliveredOn:today(), tracking:trk, carrier:carrierOf(trk), merge:true})];
    if (/has shipped|is on its way|shipped your order|tracking/i.test(t) && trk) return [Object.assign(base, {kind:'ship', lines:[], tracking:trk, carrier:carrierOf(trk), merge:true})];
    if (/working on your order|will ship on|received your order|thanks for your order/i.test(t)) return [Object.assign(base, size ? {size} : {}, {kind:'order', lines:lines.length ? lines : [tline('Faire order '+order, 1)]})];
    return [];
  }
  // Faire's own order page (faire.com > Orders > View details), selected and copied whole: the ONLY place with every
  // product of a Faire order (the emails stop at 5). Each product prints its name, then "SKU <isbn>" twice (or SKU then GTIN), then the
  // quantity and the price. A 0 quantity is a product the brand took off. The notice is marked full, so it replaces
  // the email's partial list instead of adding to it.
  function faireOrderPage(text){
    const L = String(text||'').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    const oi = L.findIndex(x => /^Order #[A-Z0-9]{10}$/.test(x)); if (oi < 0 || !L.some(x => /^SKU \S+$/.test(x))) return [];
    const order = L[oi].slice(7), brand = L[oi+1] && !/^(Shipment|Order|Ship to)\b/.test(L[oi+1]) ? L[oi+1] : '', lines = [];
    for (let i = 1; i < L.length; i++){
      const m = /^SKU (\S+)$/.exec(L[i]); if (!m || (L[i+1] !== L[i] && !/^GTIN \S+$/.test(L[i+1] || ''))) continue;
      let j = i + 2; while (j < L.length && j < i + 8 && !/^\d{1,4}$/.test(L[j])) j++;
      if (!/^\d{1,4}$/.test(L[j] || '')) continue;
      const qty = +L[j], name = L[i-1] || m[1]; i = j;
      if (qty > 0) lines.push({code:ncode(m[1]), t:title(name), qty});
    }
    if (!lines.length) return [];
    const placed = (/^Ordered ([A-Z][a-z]+ \d{1,2})/m.exec(L.join('\n')) || [])[1] || '';
    const eta = (/estimated delivery ([A-Z][a-z]+ \d{1,2}(?:[–-]\d{1,2})?)/i.exec(L.join(' ')) || [])[1] || '';
    return [{kind:'order', ven:'Faire', order, po:'', ref:brand, date:today(), eta, whole:true, autoCounted:true, full:true, placed, lines}];
  }
  function readNotices(text){ return [...prhAsn(text), ...prhConfirm(text), ...prhCancel(text), ...prhPayment(text), ...amazonMail(text), ...ebayMail(text), ...abeMail(text), ...faireMail(text), ...faireOrderPage(text)]; }

  // same notice twice (pasted again, or in two emails) is kept once
  const keyOf = n => [n.kind, lc(n.ven), n.order || '', n.po || '', n.ref || '', n.tracking || '', n.date || '', (n.lines||[]).map(l => l.code+'x'+l.qty).join(',')].join('|');
  function addNotices(list, how){
    const have = new Set(here().map(keyOf)); let n = 0;
    const sig = n => (n.lines||[]).map(l => l.code+'x'+l.qty).sort().join(',');
    list.forEach(x => {
      // the shipped, out-for-delivery and delivered emails are one package: update it rather than count it twice
      if (x.merge){ const same = here().find(y => y.kind === 'ship' && sameVen(y.ven, x.ven) && y.order === x.order && (sig(y) === sig(x) || (x.whole && y.whole)));
        if (same){ ['deliveredOn','tracking','carrier'].forEach(k => { if (x[k] && !same[k]) { same[k] = x[k]; n++; } }); return; } }
      const r = Object.assign({id:uid(), site:site(), by:A.me(), at:new Date().toISOString(), how}, x); delete r.merge; if (have.has(keyOf(r))) return; have.add(keyOf(r)); N().push(r); n++; });
    if (n) A.save(); return n;
  }

  // ---------- matching ----------
  // Receiving records count toward an order when they are for the same vendor and carry the PO, order number,
  // vendor delivery number or tracking number, or were started from this screen.
  const sameVen = (a, b) => { a = lc(a); b = lc(b); if (!a || !b) return false; const k = s => /penguin|random house|\bprh\b/.test(s) ? 'prh' : s.replace(/[^a-z0-9]/g,'').slice(0, 12); return k(a) === k(b) || a.includes(b) || b.includes(a); };
  function received(ship){
    return (S().receiving || []).filter(r => r.site === site() && (r.fromArrival === ship.id || (sameVen(r.ven, ship.ven) && r.ref &&
      [ship.po, ship.order, ship.ref, ship.tracking].filter(Boolean).some(k => String(r.ref).replace(/\s/g,'').includes(k)))));
  }
  // ---------- after a box is in: the two things people forget ----------
  // A special order that came in means a customer to tell; everything else is stock that Shopify doesn't know about yet.
  const words = t => String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(w => w && !/^(the|a|an|of|and|vol|volume|hc|pb|tp)$/.test(w));
  function openSpecials(){
    const all = (((S().people || {}).customers || {})[site()]) || [];
    return all.flatMap(c => (c.orders || []).filter(o => ['To order','Ordered'].includes(o.status)).map(o => ({c, o})));
  }
  const normRef = x => String(x||'').replace(/[^0-9a-z]/gi,'').toLowerCase();
  function matchSpecial(line, specials, sh){
    const byRef = sh && sh.order && specials.filter(x => x.o.orderRef && normRef(x.o.orderRef) === normRef(sh.order));
    if (byRef && byRef.length){ const w0 = words(line.t).slice(0, 3); const hit = byRef.find(x => w0.every(k => (' '+words(x.o.item).join(' ')+' ').includes(' '+k+' ')));
      if (hit) return hit; if (byRef.length === 1 && (sh.lines||[]).length === 1) return byRef[0]; }
    const code = String(line.code||''), w = words(line.t).slice(0, 4);
    return specials.find(x => { const it = String(x.o.item||''), iw = ' '+words(it).join(' ')+' ';
      return (code && !/^t:/.test(code) && it.replace(/[\s-]/g,'').includes(code)) || (w.length >= 2 && w.every(k => iw.includes(' '+k+' '))); });
  }
  // What should be in a box: the ship notice's own lines, or for a Faire order followed as a whole, the order's list
  // (the full Faire order page when it was pasted, else the email's first few), less anything cancelled.
  function bestLines(g){
    const ords = g.orders.some(o => o.full) ? g.orders.filter(o => o.full).slice(-1) : g.orders, m = {};
    ords.forEach(o => (o.lines||[]).forEach(l => { const c = ncode(l.code); m[c] = m[c] || {code:c, t:l.t, qty:0}; m[c].qty += l.qty || 0; }));
    g.cancels.forEach(o => (o.lines||[]).forEach(l => { const c = ncode(l.code); if (m[c]) m[c].qty -= l.qty || 0; }));
    return Object.values(m).filter(l => l.qty > 0 && !/^t:faire order /i.test(l.code));
  }
  // Every box the vendors said is coming (or came) that nobody has started checking in yet, newest first.
  // Check in a delivery (Front desk) lists these next to the ones a manager typed in, so the list fills itself from email.
  function expected(){
    const out = [];
    check().groups.forEach(g => g.ships.forEach(sh => {
      if (sh.handled || sh.followed || sh.counted || received(sh).length) return;
      const when = sh.deliveredOn || sh.date || g.date || today(); if (days(when, today()) > 21) return;
      const own = (sh.lines||[]).length ? sh.lines.map(l => ({code:ncode(l.code), t:l.t, qty:l.qty})) : sh.whole ? bestLines(g) : [];
      const size = Math.max(0, ...g.orders.map(o => +o.size || 0)), units = own.reduce((a, l) => a + (l.qty||0), 0);
      out.push({sh, g, ven:sh.ven, brand:sh.ven === 'Faire' ? (sh.ref || (g.orders.find(o => o.ref) || {}).ref || '') : '', ref:g.order || g.po || '',
        lines:own, units, size, partial:!!sh.whole && !g.orders.some(o => o.full), delivered:sh.deliveredOn || '',
        eta:sh.eta || (g.orders.map(o => o.eta).filter(Boolean).slice(-1)[0] || ''), tracking:sh.tracking || ''});
    }));
    return out.sort((a, b) => (b.delivered ? 1 : 0) - (a.delivered ? 1 : 0) || String(b.sh.date||'').localeCompare(String(a.sh.date||'')));
  }
  // The list for a check-in started from a notice, read again later (a Faire order page pasted after the box was opened)
  function linesFor(arrivalId){
    const sh = here().find(n => n.id === arrivalId); if (!sh) return null;
    const g = check().groups.find(x => x.ships.includes(sh)); return g ? ((sh.lines||[]).length ? sh.lines : bestLines(g)) : null;
  }
  function followUps(sh, got, g){
    const sp = openSpecials(), specials = [], stock = [];
    const lines = (sh.lines||[]).length ? sh.lines : sh.whole && g ? bestLines(g) : [];
    lines.forEach(l => { const m = matchSpecial(l, sp, sh); if (m){ specials.push({line:l, c:m.c, o:m.o}); sp.splice(sp.indexOf(m), 1); } else if (!sh.counted && !sh.autoCounted) stock.push(l); });
    return {specials, stock};
  }
  // fixp12 (p26): Receiving records for an order: started from it, or typed with the same order number
  function orderRecs(g){
    const ids = new Set([...g.orders, ...g.ships].map(n => n.id)), keys = [g.order, g.po].map(normRef).filter(k => k.length >= 3);
    return (S().receiving || []).filter(r => r.site === site() && (ids.has(r.fromArrival) || (r.ref && keys.includes(normRef(r.ref)))));
  }
  const codeIn = (l, ordered, names) => { const c = ncode(l.code), w = words(l.t).join(' ');
    return c in ordered ? c : (w && Object.keys(ordered).find(k => words(names[k]).join(' ') === w)) || ''; };
  // the vendor's usual days to arrive (the order list's vendor settings), else a week
  function usualDays(ven){
    const U = window.SSListOrder, st = U && U.ui ? U.ui.set() : null;
    if (!U || !U.CHANNELS || !U.chan) return 7;
    const id = Object.keys(U.CHANNELS).concat(Object.keys((st && st.channels) || {})).find(k => sameVen(U.chan(st, k).t, ven));
    return (id && +U.chan(st, id).lead) || 7;
  }
  // placed orders nothing has been checked in for yet (Receiving offers them when a box comes)
  function openOrders(){
    return check().groups.filter(g => g.orders.length && !orderRecs(g).length && !g.ships.some(sh => received(sh).length) && days(g.date || today(), today()) <= 90)
      .map(g => ({g, ven:g.ven, ref:g.order || g.po || '', date:g.date || '', lines:bestLines(g)})).filter(o => o.lines.length)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }
  const startOrder = (o, stay) => startCheckIn(o.g.orders[0], o.lines, stay);
  // the placed order with this order number, checked in or not (Receiving fills in a shipment typed by hand)
  function orderFor(no){
    const k = normRef(no); if (k.length < 3) return null;
    const g = check().groups.find(y => y.orders.length && [y.order, y.po].some(r => normRef(r) === k));
    return g ? {g, ven:g.ven, ref:g.order || g.po || '', date:g.date || '', lines:bestLines(g)} : null;
  }
  function check(){
    const list = here(), groups = {};
    const gk = n => lc(n.ven)+'|'+(n.po || n.order);
    // a cancellation or payment notice may name only the order number: find its PO from the confirmation
    const poByOrder = {}; list.forEach(n => { if (n.order && n.po) poByOrder[lc(n.ven)+'|'+n.order] = n.po; });
    list.forEach(n => { if (!n.po && n.order && poByOrder[lc(n.ven)+'|'+n.order]) n = Object.assign({}, n, {po:poByOrder[lc(n.ven)+'|'+n.order]});
      const g = groups[gk(n)] = groups[gk(n)] || {ven:n.ven, po:n.po, order:n.order, date:n.date, orders:[], ships:[], cancels:[], pays:[]};
      if (n.order && !g.order) g.order = n.order; if (n.date && (!g.date || n.date < g.date)) g.date = n.date;
      ({order:g.orders, ship:g.ships, cancel:g.cancels, payment:g.pays})[n.kind].push(n); });
    const res = {ontheway:[], tocheck:[], after:[], back:[], cancelled:[], payments:[], allin:[], groups:Object.values(groups)};
    Object.values(groups).forEach(g => {
      const sum = (arr, f) => arr.reduce((m, n) => { (n.lines||[]).forEach(l => { m[l.code] = (m[l.code]||0) + l.qty; if (f) f(l); }); return m; }, {});
      const names = {}, nm = l => { if (l.t && !names[l.code]) names[l.code] = l.t; };
      // a full list (the Faire order page) replaces the emails' partial ones, so the 5 email items aren't counted twice
      const ords = g.orders.some(o => o.full) ? g.orders.filter(o => o.full).slice(-1) : g.orders;
      const ordered = sum(ords, nm), shipped = sum(g.ships, nm), cancelled = sum(g.cancels, nm);
      if (g.ships.some(x => x.whole && !(x.lines||[]).length)) Object.keys(ordered).forEach(c => { shipped[c] = Math.max(shipped[c]||0, ordered[c] - (cancelled[c]||0)); });
      let open = 0;
      // fixp12 (p26): a box checked in on Receiving for this order counts, even with no ship email; same title is enough
      const rgot = {}, bo = {};
      orderRecs(g).filter(r => r.status !== 'ordered').forEach(r => (r.lines||[]).forEach(l => { const c = codeIn(l, ordered, names); if (c) rgot[c] = (rgot[c]||0) + (l.got||0); }));
      ords.forEach(o => (o.lines||[]).forEach(l => { if (l.bo) bo[l.code] = true; }));
      // what never shipped and wasn't cancelled: "Ordered, waiting" until past the vendor's usual days
      const lastConf = g.orders.map(o => o.date).sort().slice(-1)[0] || g.date, lead = usualDays(g.ven);
      Object.keys(ordered).forEach(code => { const left = ordered[code] - Math.max(shipped[code]||0, rgot[code]||0) - (cancelled[code]||0), age = lastConf ? days(lastConf, today()) : null;
        if (left > 0){ open++; res.back.push({g, code, t:names[code] || code, qty:left, since:lastConf, age, lead, bo:!!bo[code], wait:!bo[code] && age != null && age <= lead}); } });
      // each box: on the way, or delivered and matched against Receiving
      g.ships.forEach(sh => {
        const recs = received(sh), got = {}; let checked = false;
        recs.forEach(r => { if (r.status !== 'ordered') checked = true; (r.lines||[]).forEach(l => { const c = ncode(l.code); got[c] = (got[c]||0) + Math.max(0, (l.got||0) - (l.bad||0)); }); });
        const delivered = sh.deliveredOn || (checked ? (recs.map(r => r.arrivedAt || r.doneAt || r.at).filter(Boolean).sort()[0] || '').slice(0,10) : '');
        if (!delivered){ open++; res.ontheway.push({g, sh, age:sh.date ? days(sh.date, today()) : null}); return; }
        const short = sh.handled || (sh.whole && !(sh.lines||[]).length) ? [] : (sh.lines||[]).map(l => ({code:l.code, t:l.t, qty:l.qty, got:got[l.code]||0})).filter(l => l.got < l.qty);
        if (!short.length && !sh.followed){ const f = followUps(sh, got, g); if (f.specials.length || f.stock.length){ open++; res.after.push(Object.assign({g, sh, recs, delivered}, f)); } }
        if (short.length){ open++; const c = claimDays(sh.ven), by = A.addDays(delivered, c.days);
          res.tocheck.push({g, sh, recs, delivered, short, checked, claim:c, by, left:days(today(), by)}); }
      });
      g.cancels.forEach(c => { if (!c.done){ open++; res.cancelled.push({g, n:c}); } });
      g.pays.forEach(p => { if (!p.done){ open++; res.payments.push({g, n:p}); } });
      if (!open) res.allin.push(g);
    });
    res.tocheck.sort((a, b) => a.by.localeCompare(b.by));
    res.back.sort((a, b) => (b.age||0) - (a.age||0));
    res.waiting = res.back.filter(b => b.wait); res.late = res.back.filter(b => !b.wait); // back: both (keepstock's on-order guard)
    return res;
  }
  // ---------- order mistakes that cost a customer (Dec 18: a paid order that was never placed) ----------
  // paid: money taken, nothing ordered yet (red from day one). late: not paid, not ordered for 3+ days.
  // cancelled: the vendor cancelled the order a special order was on (by order number or by title), so it is not coming.
  // noref: marked ordered 2+ days ago with no order number, so nothing can follow it.
  function orderRisks(){
    const sp = openSpecials(), cancels = here().filter(n => n.kind === 'cancel' && !n.done), out = {paid:[], late:[], cancelled:[], noref:[]};
    sp.forEach(x => { const o = x.o, age = o.at ? days(o.at, today()) : 0;
      // round 2 (k02, k10): made here, or not needed for weeks: on its list, not a mistake
      if (o.status === 'To order' && window.SSTrace && SSTrace.calm){ const it = {stage:'asked', basket:o.basket, ven:o.ven, needBy:o.needBy}; if ((SSTrace.madeHere(it) && !(o.needBy && o.needBy < today())) || SSTrace.calm(it, today())) return; }
      if (o.status === 'To order'){ if ((+o.paid || 0) > 0) out.paid.push(Object.assign({age}, x)); else if (age >= 3) out.late.push(Object.assign({age}, x)); return; }
      const ref = normRef(o.orderRef), at = (o.when && o.when.Ordered) || o.at || '';
      const hit = cancels.find(n => (ref && (normRef(n.order) === ref || normRef(n.po) === ref)) ||
        (!ref && (!at || !n.date || n.date >= at) && (n.lines||[]).some(l => matchSpecial(l, [x], null) === x)));
      if (hit){ out.cancelled.push(Object.assign({n:hit, age}, x)); return; }
      const oage = at ? days(String(at).slice(0, 10), today()) : age;
      if (!ref && oage >= 2) out.noref.push(Object.assign({age:oage}, x)); });
    // money taken on the Order-a-book screen (waiting for the owner's OK) or on a customer's list, with lines not placed
    const wants = ((S().wants || {}).list || []).filter(w => w.site === site() && w.status === 'request' && (+w.paid || 0) > 0);
    wants.forEach(w => out.paid.push({c:{n:w.name || 'Counter customer'}, o:{item:w.title || w.text || 'Book', paid:+w.paid, at:String(w.at||'').slice(0,10)}, age:w.at ? days(String(w.at).slice(0,10), today()) : 0, via:'wantbook'}));
    const lo = ((S().listorders || {})[site()] || {}).lists || [];
    lo.filter(x => (+x.paid || 0) > 0).forEach(x => { const left = (x.lines||[]).filter(l => l.do === 'order' && !l.placed);
      if (left.length) out.paid.push({c:{n:x.cust || 'Customer'}, o:{item:left.map(l => l.title || l.ask || l.isbn).join(', '), paid:+x.paid, at:x.at || ''}, age:x.at ? days(String(x.at).slice(0,10), today()) : 0, via:'listorder'}); });
    out.count = out.paid.length + out.cancelled.length; // the two that break a promise
    return out;
  }
  const riskLine = k => ({paid:'Paid, never ordered', late:'Not ordered yet', cancelled:'Vendor cancelled it', noref:'No order number'})[k];
  const answer = r => { const n = r.after.length + r.tocheck.length + r.ontheway.length + r.back.length + r.cancelled.length + r.payments.length;
    if (!n) return here().length ? 'Yes. Everything the vendors said they sent is in.' : 'Nothing to check yet. Add your vendor emails below.';
    const units = a => a.reduce((s, x) => s + (x.qty || 0), 0);
    return 'Not yet: '+[r.tocheck.length ? r.tocheck.length+' box'+(r.tocheck.length>1?'es':'')+' to check' : '', r.after.length ? r.after.length+' box'+(r.after.length>1?'es':'')+' to finish up' : '', r.ontheway.length ? r.ontheway.length+' on the way' : '',
      r.waiting.length ? units(r.waiting)+say(' book')+(units(r.waiting)>1?'s':'')+' ordered, waiting' : '', r.late.length ? units(r.late)+say(' book')+(units(r.late)>1?'s':'')+' late' : '', r.cancelled.length ? r.cancelled.length+' cancelled by the vendor' : '', r.payments.length ? r.payments.length+' payment problem'+(r.payments.length>1?'s':'') : ''].filter(Boolean).join(', ')+'.'; };

  // ---------- Shopify counts, after someone counted the box ----------
  // Only what was counted at check-in (got minus damaged), never what the email said. One press per box and title:
  // the server logs each one (stock_adds), so a second press or a retry doesn't add twice. Faire boxes never come here
  // (Faire's own Shopify app adds them).
  function countedLines(x){
    const got = {}; x.recs.forEach(r => (r.lines||[]).forEach(l => { const c = ncode(l.code); got[c] = (got[c]||0) + Math.max(0, (l.got||0) - (l.bad||0)); }));
    return x.stock.map(l => ({code:ncode(l.code), t:l.t, qty:got[ncode(l.code)] || 0})).filter(l => l.qty > 0 && !/^t:/.test(l.code));
  }
  async function toShopify(x, btn){
    const lines = countedLines(x), skipped = x.stock.length - lines.length;
    if (!lines.length) return toast(say('Nothing counted with an ISBN in this box. Check it in first, or use the Shopify file.'));
    if (!confirm('Add these to Shopify\'s counts now?\n\n' + lines.map(l => '+' + l.qty + '  ' + (l.t || l.code)).join('\n') + (skipped ? '\n\n(' + skipped + ' without an ISBN or not counted are left out.)' : ''))) return;
    btn.disabled = true; btn.textContent = 'Adding…';
    try {
      const {data, error} = await A.sb.functions.invoke('shopify-sync', {body:{action:'receive', box:x.sh.id, ref:x.sh.ven + ' ' + (x.g.order || x.g.po || ''), lines:lines.map(l => ({code:l.code, qty:l.qty}))}});
      if (error) throw error; if (data && data.error) throw new Error(data.error === 'not-connected' ? 'Shopify is not connected yet' : data.error);
      const bad = (data.lines || []).filter(l => !l.ok);
      if (!bad.length){ x.sh.counted = {at:new Date().toISOString(), by:A.me(), shopify:true}; A.timing && A.timing.unit(1); A.save(); toast('Added to Shopify at ' + data.location); A.route(); return; }
      btn.disabled = false; btn.textContent = 'Add to Shopify now';
      alert('Added ' + ((data.lines || []).length - bad.length) + ' of ' + (data.lines || []).length + '. Not added:\n' + bad.map(l => l.code + ': ' + l.note).join('\n') + '\n\nPress again after fixing; titles already added are skipped.');
    } catch (e){ btn.disabled = false; btn.textContent = 'Add to Shopify now'; toast('Could not add: ' + (e.message || e)); }
  }

  // ---------- screen ----------
  // "Your book is in": one tap opens the phone's Messages app with the number and text filled in. The owner taps Send,
  // so the text comes from the store's own phone. Shown only after the box is checked in, never on a tracking update.
  function specialText(sp){
    const first = String(sp.c.n||'').split(' ')[0], what = sp.line.t || sp.o.item || 'Your order',
      due = Math.max(0, +((+sp.o.price||0) - (+sp.o.paid||0)).toFixed(2));
    return 'Hi'+(first ? ' '+first : '')+', good news from '+((A.site()||{}).name || 'the store')+': '+what+' is in and waiting for you at the counter. '+
      (sp.o.price > 0 && due > 0 ? 'The balance is $'+due.toFixed(2)+(A.salesTax() === 0 ? '. ' : ' plus tax. ') : sp.o.price > 0 ? 'It is already paid for. ' : '')+'See you soon!';
  }
  function tellSpecial(sp){
    const first = String(sp.c.n||'').split(' ')[0] || 'them', t = specialText(sp),
      phone = sp.c.phone && sp.c.updates !== false ? String(sp.c.phone).replace(/[^\d+]/g,'') : '';
    const arrived = told => { const w = sp.o.when = sp.o.when || {}; w['Arrived'] = w['Arrived'] || today(); sp.o.status = told ? 'Customer told' : 'Arrived'; if (told){ w['Customer told'] = today();
      (sp.o.contacts = sp.o.contacts || []).push({id:'c'+Date.now().toString(36), at:new Date().toISOString(), k:'sent', by:A.me()}); } A.timing && A.timing.unit(1); A.save(); toast(told ? first+' texted' : sp.c.n+'\'s order marked arrived'); };
    if (phone) return h('span',{class:'row'},
      h('a',{class:'btn sm',href:'sms:'+phone+'?&body='+encodeURIComponent(t),onclick:()=>{ arrived(true); setTimeout(() => A.route(), 400); }},'Text '+first),
      h('button',{class:'btn ghost sm',type:'button',onclick:e => A.copy ? A.copy(t, e.target) : null},'Copy message'));
    return h('button',{class:'btn sm',type:'button',onclick:()=>{ arrived(false); A.go(A.custLink && A.custLink(sp.c) ? 'regular/'+encodeURIComponent(sp.c.id) : 'customers'); }},'Tell '+first+' (add a phone number)');
  }
  const ref = g => [g.po ? 'PO '+g.po : '', g.order ? 'order '+g.order : ''].filter(Boolean).join(' · ');
  const chip = (txt, cls) => h('span',{class:'chip '+(cls||'')}, txt);
  function startCheckIn(sh, lines, stay){
    const id = uid(), g = lines ? null : check().groups.find(x => x.ships.includes(sh));
    lines = lines || ((sh.lines||[]).length ? sh.lines : g && sh.whole ? bestLines(g) : []);
    (S().receiving = S().receiving || []).unshift({id, site:site(), ven:sh.ven === 'Faire' && sh.ref ? 'Faire · '+sh.ref : sh.ven, ref:sh.po || sh.order || sh.ref, eta:'', at:today(), status:'ordered', fromArrival:sh.id,
      tracking:sh.tracking || '', lines:lines.map(l => ({id:uid(), code:l.code, t:l.t, a:'', qty:l.qty, cost:null, price:null, got:0, bad:0, quote:'', check:''})), charges:[], by:A.me()});
    A.save(); if (!stay) A.go('shipment/'+id); return id;
  }
  function view(v){
    loadClaims().then(() => {}, () => {});
    v.append(head('Stock · '+A.site().name, 'Are my orders all in?', 'What vendors said they ordered, shipped and cancelled, matched to what you checked in. Only what needs you shows up.'));
    if (!can()){ v.append(h('div',{class:'card'},'A shift lead, manager or owner checks orders.')); return; }
    const r = check(), ok = !(r.after.length + r.tocheck.length + r.ontheway.length + r.back.length + r.cancelled.length + r.payments.length);
    v.append(h('div',{class:'card '+(ok && here().length ? 'calm' : '')}, h('p',{class:'big'}, (ok && here().length ? '✅ ' : '📦 ')+answer(r))));

    if (r.tocheck.length) v.append(h('div',{class:'card'}, h('h2',null,'Delivered: check these in'),
      h('p',{class:'small muted'},'Count the box against the list. Anything short or damaged gets claimed by the date shown, or the credit is lost.'),
      h('div',{class:'list'}, r.tocheck.map(x => h('div',{class:'item'},
        h('b',null, x.sh.ven+(ref(x.g) ? ' · '+ref(x.g) : '')),
        h('span',{class:'small muted'}, 'Delivered '+A.fmtDate(x.delivered)+(x.sh.tracking ? ' · '+x.sh.tracking : '')),
        h('p',null, x.short.map(l => (l.t || l.code)+' '+(x.checked ? l.got+' of '+l.qty : '×'+l.qty)).join(' · ')),
        h('p',null, chip(x.left < 0 ? 'Claim date passed '+A.fmtDate(x.by) : 'Claim by '+A.fmtDate(x.by)+' ('+x.left+' day'+(x.left===1?'':'s')+' left)', x.left < 0 ? 'red' : x.left <= 3 ? 'amber' : ''),
          ' ', h('span',{class:'small muted'}, x.claim.days+' days from delivery'+(x.claim.how ? '. '+x.claim.how : ''))),
        h('div',{class:'row'},
          x.recs[0] ? h('a',{class:'btn sm',href:'#/shipment/'+x.recs[0].id}, x.checked ? 'Open the check-in' : 'Check it in') : h('button',{class:'btn sm',type:'button',onclick:()=>startCheckIn(x.sh)},'Check it in'),
          x.checked && x.recs[0] && A.VIEWS.damage ? h('a',{class:'btn ghost sm',href:'#/damage/'+x.recs[0].id+(() => { const l = (x.recs[0].lines||[]).find(y => x.short.some(sl => sl.code === ncode(y.code))); return l ? '?line='+l.id : ''; })()},'Report short or damaged') : null,
          h('button',{class:'linkbtn small',type:'button',onclick:()=>{ x.sh.handled = {at:new Date().toISOString(), by:A.me()}; if (!x.sh.deliveredOn) x.sh.deliveredOn = x.delivered; A.timing && A.timing.unit(1); A.save(); toast('Marked all here'); A.route(); }},'It\'s all here'),
          h('button',{class:'linkbtn small',type:'button',onclick:()=>{ x.sh.deliveredOn = ''; A.save(); A.route(); }},'Not delivered yet')))))));

    if (r.after.length) v.append(h('div',{class:'card'}, h('h2',null,'Came in: finish up'),
      h('p',{class:'small muted'},'Two things that are easy to forget once the box is open: tell the customer their special order is here, and add the rest to Shopify so the counts don\'t go negative when they sell.'),
      h('div',{class:'list'}, r.after.map(x => h('div',{class:'item'},
        h('b',null, x.sh.ven+(ref(x.g) ? ' · '+ref(x.g) : '')), h('span',{class:'small muted'}, 'In since '+A.fmtDate(x.delivered)),
        x.specials.map(sp => h('div',{class:'row'}, chip('Special order', 'amber'), h('span',null, ' '+(sp.line.t || sp.line.code)+' for '+sp.c.n+' '),
          tellSpecial(sp))),
        // someone asked to hear when this came in (customer memory, managers and owner)
        (A.custWatchMatch ? x.stock.flatMap(l => A.custWatchMatch(l.t || '').map(m => ({l, m}))) : []).map(({l, m}) => h('div',null, chip('Notify me', 'amber'),
          h('span',null, ' '+m.c.n+' asked for '+m.w.t+' ('+(l.t || l.code)+')'), A.custTellRow(m.c, m.w, l.t || m.w.t))),
        x.stock.length ? h('div',null, h('p',{class:'small'}, 'For the shelf: '+x.stock.map(l => (l.t || l.code)+' ×'+l.qty).join(' · ')),
          h('div',{class:'row'}, x.recs[0] ? h('a',{class:'btn ghost sm',href:'#/shipment/'+x.recs[0].id},'Get the Shopify file') : h('button',{class:'btn ghost sm',type:'button',onclick:()=>startCheckIn(x.sh)},'Check it in for the Shopify file'),
            x.recs.some(r0 => r0.status !== 'ordered') && !A.demo && A.sb ? h('button',{class:'btn sm',type:'button',onclick:e => toShopify(x, e.target)},'Add to Shopify now') : null,
            h('button',{class:'btn '+(!A.demo && A.sb ? 'ghost ' : '')+'sm',type:'button',onclick:()=>{ x.sh.counted = {at:new Date().toISOString(), by:A.me()}; A.timing && A.timing.unit(1); A.save(); toast('Shopify counts noted'); A.route(); }},'Added to Shopify counts'),
            A.VIEWS.customers ? h('a',{class:'linkbtn small',href:'#/customers'},'One of these is a special order') : null)) : null,
        !x.specials.length ? null : h('button',{class:'linkbtn small',type:'button',onclick:()=>{ x.sh.followed = {at:new Date().toISOString(), by:A.me()}; A.save(); A.route(); }},'All done with this box'))))));

    { // first: the mistakes that break a promise to a customer
      const k = orderRisks(), rows = [...k.paid.map(x => ['paid', x]), ...k.cancelled.map(x => ['cancelled', x])];
      if (rows.length) v.append(h('div',{class:'card warn','data-risk':'orders'}, h('h2',null,'Fix these first: a customer is counting on them'),
        h('p',{class:'small'},say('The customer paid or was promised a date, but the book is not on its way. Order it now (or tell them today), then mark it Ordered with the order number on Customers.')),
        h('div',{class:'list'}, rows.map(([kind, x]) => h('div',{class:'item'}, h('b',null, x.o.item+' · for '+x.c.n),
          h('span',{class:'small muted'}, kind === 'paid' ? 'Paid $'+(+x.o.paid).toFixed(2)+(x.age ? ' · '+x.age+' day'+(x.age>1?'s':'')+' ago' : ' · today')+' · nothing ordered'
            : x.n.ven+' cancelled order '+(x.n.order || x.n.po || '')+(x.n.why ? ' ('+x.n.why+')' : '')),
          chip(riskLine(kind), 'red'), h('a',{class:'linkbtn small',href:x.via === 'wantbook' ? '#/wantbook' : x.via === 'listorder' ? '#/listorder' : '#/customers'},'Open'))))));
    }
    { // every special order, wherever it was bought, until it comes in and the customer is told
      const sp = openSpecials().filter(x => x.o.status === 'Ordered' || x.o.status === 'To order');
      if (sp.length) v.append(h('div',{class:'card'}, h('h2',null,'Special orders not in yet'),
        h('p',{class:'small muted'},'When the box comes in, this screen asks you to tell the customer. Add the order number from the Amazon, eBay, AbeBooks or vendor email so it can follow each one.'),
        h('div',{class:'list'}, sp.map(({c, o}) => { const seen = o.orderRef && here().find(n => normRef(n.order) === normRef(o.orderRef) || normRef(n.po) === normRef(o.orderRef));
          const w = o.at ? days(o.at, today()) : null;
          return h('div',{class:'item'}, h('b',null, o.item+' · for '+c.n), h('span',{class:'small muted'}, (o.ven || 'Vendor?')+' · '+o.status+(w != null ? ' · '+w+' days' : '')),
            o.status === 'To order' ? ((+o.paid||0) > 0 ? chip('Paid, never ordered', 'red') : chip('Not ordered yet', w >= 3 ? 'amber' : '')) : !o.orderRef ? chip('No order number', 'amber') : seen ? chip(seen.kind === 'ship' ? (seen.deliveredOn ? 'Delivered' : 'Shipped') : 'Vendor has it') : chip('No email added yet'),
            h('a',{class:'linkbtn small',href:'#/customers'},'Open')); }))));
    }
    if (r.ontheway.length) v.append(h('div',{class:'card'}, h('h2',null,'On the way'),
      h('div',{class:'list'}, r.ontheway.map(x => { const u = trackUrl(x.sh.tracking||''), d = h('input',{type:'date',value:today(),'aria-label':'Delivered on',max:today()});
        return h('div',{class:'item'}, h('b',null, x.sh.ven+(ref(x.g) ? ' · '+ref(x.g) : '')),
          h('span',{class:'small muted'}, 'Shipped '+(x.sh.date ? A.fmtDate(x.sh.date) : '?')+(x.sh.service ? ' · '+x.sh.service : '')+' · '+(n => n+(n === 1 ? ' item' : ' items'))((x.sh.lines||[]).reduce((a,l) => a + l.qty, 0))+(x.age > 10 ? ' · ' : '')), x.age > 10 ? chip(x.age+' days since it shipped: check tracking', 'amber') : null,
          h('p',{class:'small'}, (x.sh.lines||[]).map(l => (l.t || l.code)+' ×'+l.qty).join(' · ')),
          h('div',{class:'row'}, u ? h('a',{class:'btn ghost sm',href:u,target:'_blank',rel:'noopener'},'Track it ('+carrierOf(x.sh.tracking)+')') : null,
            h('label',{class:'small'},'Came on ', d), h('button',{class:'btn sm',type:'button',onclick:()=>{ x.sh.deliveredOn = d.value || today(); A.save(); toast('Marked delivered. Check it in next.'); A.route(); }},'It came'))); }))));

    if (r.payments.length) v.append(h('div',{class:'card'}, h('h2',null,'Payment problems'),
      r.payments.map(x => h('div',{class:'item'}, h('b',null, x.n.ven+' · order '+x.n.order), h('p',{class:'small'}, x.n.why),
        (x.n.lines||[]).length ? h('p',{class:'small muted'}, x.n.lines.map(l => (l.t || l.code)+' ×'+l.qty).join(' · ')) : null,
        x.n.phone ? h('a',{class:'btn sm',href:'tel:'+x.n.phone.replace(/[^\d]/g,'')},'Call '+x.n.phone) : null,
        h('button',{class:'btn ghost sm',type:'button',onclick:()=>{ x.n.done = {at:new Date().toISOString(), by:A.me()}; A.timing && A.timing.unit(1); A.save(); A.route(); }},'Sorted it out')))));

    if (r.cancelled.length) v.append(h('div',{class:'card'}, h('h2',null,'Cancelled by the vendor'),
      h('p',{class:'small muted'},'These are not coming. Reorder what you still want (from this vendor or another), then clear it.'),
      h('div',{class:'list'}, r.cancelled.map(x => h('div',{class:'item'}, h('b',null, x.n.ven+(ref(x.g) ? ' · '+ref(x.g) : '')+(x.n.date ? ' · '+A.fmtDate(x.n.date) : '')),
        x.n.why ? h('span',{class:'small muted'}, 'Why: '+x.n.why) : null,
        h('p',{class:'small'}, (x.n.lines||[]).map(l => (l.t || l.code)+' ×'+l.qty).join(' · ')),
        h('div',{class:'row'}, A.VIEWS.titles ? h('a',{class:'btn ghost sm',href:'#/titles'},'Reorder in Title search') : null,
          h('button',{class:'btn sm',type:'button',onclick:()=>{ x.n.done = {at:new Date().toISOString(), by:A.me()}; A.save(); toast('Cleared'); A.route(); }},'Reordered or not needed')))))));

    if (r.late.length){ const byG = {}; r.late.forEach(b => { const k = lc(b.g.ven)+'|'+(b.g.po||b.g.order); (byG[k] = byG[k] || {g:b.g, rows:[], age:b.age}).rows.push(b); });
      v.append(h('div',{class:'card'}, h('h2',null,'Late: ordered, not in yet'),
        h('p',{class:'small muted'},'Past the vendor\'s usual time. Backordered ones ship when stock comes in. Past about 30 days, ask the vendor for a date or cancel and buy elsewhere, so the money and the customer aren\'t stuck.'),
        h('div',{class:'list'}, Object.values(byG).map(b => h('div',{class:'item'}, h('b',null, b.g.ven+(ref(b.g) ? ' · '+ref(b.g) : '')),
          h('span',{class:'small muted'}, 'Ordered '+(b.rows[0].since ? A.fmtDate(b.rows[0].since) : '?')), b.rows.some(x => x.bo) ? chip('Backordered', 'amber') : null, b.age >= 30 ? chip(b.age+' days waiting', 'amber') : b.age != null ? chip(b.age+' days') : null,
          h('p',{class:'small'}, b.rows.map(x => x.t+' ×'+x.qty).join(' · ')),
          h('button',{class:'linkbtn small',type:'button',onclick:()=>{ addNotices([{kind:'cancel', ven:b.g.ven, order:b.g.order||'', po:b.g.po||'', date:today(), why:'Cancelled by the store', lines:b.rows.map(x => ({code:x.code, t:x.t, qty:x.qty}))}], 'manual'); toast('Marked as cancelled'); A.route(); }},'I cancelled these')))))); }

    // fixp12 (p26): a same-day order read "Backordered, never shipped". Not late until past the vendor's usual days.
    if (r.waiting.length){ const byW = {}; r.waiting.forEach(b => { const k = lc(b.g.ven)+'|'+(b.g.po||b.g.order); (byW[k] = byW[k] || {g:b.g, rows:[]}).rows.push(b); });
      v.append(h('details',{class:'card aiwait'}, h('summary',null, '📦 Ordered, waiting: '+Object.keys(byW).length+' order'+(Object.keys(byW).length>1?'s':'')),
        h('div',{class:'list'}, Object.values(byW).map(b => h('div',{class:'item'}, h('b',null, b.g.ven+(ref(b.g) ? ' · '+ref(b.g) : '')),
          h('span',{class:'small muted'}, 'Ordered '+(b.rows[0].since ? A.fmtDate(b.rows[0].since) : '?')+' · usually about '+b.rows[0].lead+' days'),
          h('p',{class:'small'}, b.rows.map(x => x.t+' ×'+x.qty).join(' · '))))))); }

    if (r.allin.length) v.append(h('details',{class:'card'}, h('summary',null, '✅ '+r.allin.length+' order'+(r.allin.length>1?'s':'')+' all in'),
      h('div',{class:'list'}, r.allin.slice().sort((a,b) => String(b.date).localeCompare(String(a.date))).map(g => h('div',{class:'item'}, h('span',null, g.ven+(ref(g) ? ' · '+ref(g) : '')+(g.date ? ' · '+A.fmtDate(g.date) : '')))))));

    v.append(addCard());
  }

  // ---------- adding notices ----------
  function addCard(){
    const ta = h('textarea',{rows:'6','aria-label':'Vendor email text',placeholder:'Paste one or more vendor emails here: ship notices, order confirmations, cancellations.'});
    const out = h('div',{'aria-live':'polite'});
    let found = [];
    const show = () => out.replaceChildren(found.length ? h('div',null,
      h('p',null, 'Found '+found.length+': '+['order','ship','cancel','payment'].map(k => { const n = found.filter(x => x.kind === k).length; return n ? n+' '+({order:'order confirmation', ship:'ship notice', cancel:'cancellation', payment:'payment problem'})[k]+(n>1?'s':'') : ''; }).filter(Boolean).join(', ')+'.'),
      h('ul',{class:'small'}, found.slice(0, 12).map(x => h('li',null, x.ven+' '+(x.po ? 'PO '+x.po : x.order ? 'order '+x.order : '')+(x.date ? ' · '+A.fmtDate(x.date) : '')+' · '+(x.lines||[]).length+' line'+((x.lines||[]).length===1?'':'s')+(x.tracking ? ' · '+x.tracking : '')))),
      h('button',{class:'btn',type:'button',onclick:()=>{ const n = addNotices(found, 'paste'); toast(n ? n+' added' : 'Already had all of these'); found = []; ta.value = ''; A.route(); }},'Add them')) :
      ta.value.trim() ? h('p',{class:'small'},'Nothing found that this screen can read yet. Use "Add by hand" below.') : '');
    const read = () => { found = readNotices(ta.value); show(); };
    ta.addEventListener('input', () => { clearTimeout(ta._t); ta._t = setTimeout(read, 300); });
    const fi = h('input',{type:'file',accept:'.pdf,.txt,.html,.htm,.eml,.json','aria-label':'Vendor email or PDF'});
    fi.addEventListener('change', async () => { const f = fi.files[0]; if (!f) return;
      try {
        if (/\.json$/i.test(f.name)){ const j = JSON.parse(await f.text()); const list = Array.isArray(j) ? j : j.notices || []; const n = addNotices(list.filter(x => x && x.kind && x.ven), 'file'); toast(n+' added'); A.route(); return; }
        let text;
        if (/pdf$/i.test(f.name)){ if (!window.pdfjsLib) await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'vendor/pdf.min.js'; sc.onload = ok; sc.onerror = no; document.head.append(sc); });
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; const doc = await window.pdfjsLib.getDocument({data:await f.arrayBuffer()}).promise; text = '';
          for (let i = 1; i <= doc.numPages; i++){ const pg = await doc.getPage(i); text += (await pg.getTextContent()).items.map(t => t.str).join(' ')+'\n'; } }
        else text = await f.text();
        ta.value = text; read();
      } catch(e){ toast('That file could not be read'); } });
    // by hand: any vendor
    const f = h('form',{class:'grid'}, h('h3',null,'Add by hand (any vendor)'),
      h('label',{class:'f'},'What happened', h('select',{name:'kind'}, [['ship','They shipped it'],['order','I ordered it'],['cancel','They cancelled it']].map(([k,t]) => h('option',{value:k},t)))),
      h('label',{class:'f'},'Vendor', h('input',{type:'text',name:'ven',required:true,maxlength:'80',list:'allinVen'})),
      h('datalist',{id:'allinVen'}, [...new Set([...here().map(x => x.ven), ...((S().people && S().people.vendors && S().people.vendors[site()]) || []).map(x => x.name)])].map(n => h('option',{value:n}))),
      h('label',{class:'f'},'Order or PO number', h('input',{type:'text',name:'po',maxlength:'40'})),
      h('label',{class:'f'},'Date', h('input',{type:'date',name:'date',value:today()})),
      h('label',{class:'f'},'Tracking number (if shipped)', h('input',{type:'text',name:'trk',maxlength:'40'})),
      h('label',{class:'f'},say('Items: one per line, ISBN or code then quantity'), h('textarea',{name:'lines',rows:'3',placeholder:'9780593853979 3'})),
      h('button',{class:'btn',type:'submit'},'Add'));
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f);
      const lines = String(d.get('lines')||'').split(/\n/).map(s => s.trim()).filter(Boolean).map(s => { const m = /^([0-9X-]{8,17}|\S+)\s*[,x×\t ]\s*(\d+)\s*(.*)$/i.exec(s); return m ? {code:m[1].replace(/-/g,''), qty:+m[2], t:title(m[3])} : {code:s.split(/\s/)[0], qty:1, t:''}; });
      if (!lines.length) return toast('Add at least one item');
      const trk = String(d.get('trk')||'').trim().replace(/\s/g,'');
      addNotices([{kind:d.get('kind'), ven:String(d.get('ven')).trim(), po:String(d.get('po')||'').trim(), order:'', date:String(d.get('date')||''), tracking:trk, carrier:carrierOf(trk), lines}], 'manual'); toast('Added'); A.route(); });
    return h('div',{class:'card grid'}, h('h2',null,'Add what the vendor told you'),
      h('p',{class:'small muted'},'Paste an order email and the app reads it: '+(!A.words || A.words().isBook ? 'Penguin Random House (ship notice, order confirmation, order change, cancelled orders), Amazon (ordered, shipped, delivered, cancelled), eBay, AbeBooks and Faire.' : 'Amazon (ordered, shipped, delivered, cancelled), eBay and Faire.')+' Open the email, select all, copy, paste here. Other vendors: add by hand or a PDF.'),
      ta, h('label',{class:'f'},'Or add the email saved as a file, the confirmation PDF, or a saved list (.json)', fi), out, f,
      here().length ? h('p',null, h('button',{class:'linkbtn small',type:'button',onclick:()=>A.download('orders-all-in-'+today()+'.json','application/json', JSON.stringify({notices:here()}, null, 1))},'Download everything here (.json)')) : null);
  }

  A.register({id:'allin', name:'Are my orders all in?', what:'Matches vendor order confirmations, ship notices and cancellations to what you checked in: what\'s on the way, short, backordered or cancelled, with claim deadlines.', tiers:['lead','manager','owner'],
    views:{allin:{t:'Orders all in?', ic:'✅', render:view}}});
  if (A.addScreenTips) A.addScreenTips({allin:'Paste vendor emails (ship notices, confirmations, cancellations). The top line tells you if everything is in; below it, only what needs you, with claim dates.'});
  // Things that need you (owner areas) and the owner's home
  if (window.SSAreas && window.SSAreas.needs) window.SSAreas.needs.push(() => { const k = orderRisks(), out = [];
    if (k.paid.length) out.push({t:k.paid.length+' paid customer order'+(k.paid.length>1?'s':'')+' never ordered', href:'#/allin', area:'stock', urgent:true});
    if (k.cancelled.length) out.push({t:k.cancelled.length+' customer order'+(k.cancelled.length>1?'s':'')+' cancelled by the vendor', href:'#/allin', area:'stock', urgent:true});
    if (!here().length) return out; const r = check();
    if (r.tocheck.length) out.push({t:r.tocheck.length+' delivered box'+(r.tocheck.length>1?'es':'')+' to check, first claim date '+A.fmtDate(r.tocheck[0].by), href:'#/allin', area:'stock'});
    if (r.cancelled.length + r.payments.length) out.push({t:(r.cancelled.length + r.payments.length)+' vendor cancellation or payment problem'+(r.cancelled.length + r.payments.length > 1 ? 's' : ''), href:'#/allin', area:'stock'});
    return out; });
  A.ownerHooks.push(v => { if (!A.viewOn || !A.viewOn('allin')) return; const k = orderRisks();
    if (k.count) v.append(h('div',{class:'card warn'}, h('h2',null,'A customer is counting on these'),
      h('p',null, [k.paid.length ? k.paid.length+' paid order'+(k.paid.length>1?'s':'')+' never ordered' : '', k.cancelled.length ? k.cancelled.length+' cancelled by the vendor' : ''].filter(Boolean).join(' · ')+'. Order or tell the customer today.'),
      h('a',{href:'#/allin'},'Fix it')));
    if (!here().length) return; const r = check();
    if (!(r.tocheck.length + r.cancelled.length + r.payments.length)) return;
    v.append(h('div',{class:'card'}, h('h2',null,'Are my orders all in?'), h('p',null, answer(r)), h('a',{href:'#/allin'},'Open'))); });

  window.SSAllIn = {openOrders, startOrder, orderFor, usualDays, countedLines, readNotices, faireMail, faireOrderPage, expected, linesFor, startCheckIn, bestLines, prhAsn, prhConfirm, prhCancel, prhPayment, amazonMail, ebayMail, abeMail, matchSpecial, openSpecials, orderRisks, check, claimDays, trackUrl, addNotices};
})();
