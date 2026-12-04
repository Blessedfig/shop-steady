// Functions the helper runs INSIDE the vendor page, only when the panel asks (reading) or you click (filling).
// Each function must stand on its own: the browser copies it into the page, so it cannot use anything outside itself.
//
//   readPage()        finds ISBNs, UPCs, the product name, author, the wholesale price and the list price on the page.
//   fillForm(p, map)  types your business details into EMPTY form boxes it recognises, outlines each one it filled,
//                     and never presses Submit, Next or anything else. Never fills passwords, card, bank or SSN boxes.
//   undoFill()        puts back what was in the boxes before the last fill.

function readPage() {
  const out = { url: location.href, host: location.hostname, codes: [], title: '', by: '', publisher: '', cost: null, list: null, sku: '', items: [] };
  const seen = new Map(); // code -> score
  const add = (c, s) => { if (c) seen.set(c, (seen.get(c) || 0) + s); };
  const digits = s => String(s || '').replace(/[^0-9Xx]/g, '').toUpperCase();
  const ok13 = d => /^97[89]\d{10}$/.test(d) && [...d.slice(0, 12)].reduce((a, ch, i) => a + (+ch) * (i % 2 ? 3 : 1), 0) % 10 === (10 - +d[12]) % 10;
  const ok10 = d => /^\d{9}[\dX]$/.test(d) && [...d].reduce((a, ch, i) => a + (ch === 'X' ? 10 : +ch) * (10 - i), 0) % 11 === 0;
  const to13 = d => { const b = '978' + d.slice(0, 9); const s = [...b].reduce((a, ch, i) => a + (+ch) * (i % 2 ? 3 : 1), 0); return b + ((10 - s % 10) % 10); };
  const isbn = (raw, score) => { const d = digits(raw); if (ok13(d)) { add(d, score); return d; } if (ok10(d)) { const t = to13(d); add(t, score); return t; } return null; };
  const money = s => { const m = String(s || '').replace(/,/g, '').match(/\$\s?(\d{1,5}(?:\.\d{2})?)/); return m ? +m[1] : null; };
  const text = el => (el && (el.innerText || el.textContent) || '').replace(/\s+/g, ' ').trim();

  // 1. Structured data the site gives search engines (most reliable).
  const ld = [];
  document.querySelectorAll('script[type="application/ld+json"]').forEach(s => { try { const j = JSON.parse(s.textContent); (Array.isArray(j) ? j : [j]).forEach(x => { ld.push(x); (x['@graph'] || []).forEach(g => ld.push(g)); }); } catch (e) {} });
  ld.forEach(x => {
    const ty = [].concat(x['@type'] || []).join(' ');
    if (!/Product|Book/i.test(ty)) return;
    ['isbn', 'gtin13', 'gtin', 'gtin12', 'productID'].forEach(k => { if (x[k]) { if (!isbn(x[k], 50)) { const d = digits(x[k]); if (/^\d{12,14}$/.test(d)) add(d, 30); } } });
    [].concat(x.workExample || []).forEach(w => w && w.isbn && isbn(w.isbn, 50));
    if (x.sku && !out.sku) out.sku = String(x.sku).slice(0, 80);
    if (x.name && !out.title) out.title = String(x.name);
    const au = [].concat(x.author || []).map(a => typeof a === 'string' ? a : a && a.name).filter(Boolean).join(', ');
    if (au && !out.by) out.by = au;
    const pub = x.publisher && (typeof x.publisher === 'string' ? x.publisher : x.publisher.name);
    if (pub && !out.publisher) out.publisher = pub;
  });

  // 2. Meta tags and the address bar.
  const meta = n => { const m = document.querySelector(`meta[property="${n}"],meta[name="${n}"]`); return m && m.content; };
  isbn(meta('books:isbn') || meta('book:isbn'), 40);
  (location.pathname.match(/97[89][\d-]{10,14}/g) || []).forEach(x => isbn(x, 25));
  const asin = location.pathname.match(/\/(?:dp|gp\/product)\/(\d{9}[\dX])/i); if (asin) isbn(asin[1], 25); // Amazon book pages: the ASIN is the ISBN-10
  if (!out.title) out.title = meta('og:title') || text(document.querySelector('h1')) || document.title;

  // 3. Labels on the page: "ISBN-13: 978…", "UPC 0123…", "SKU: …", "Wholesale $5.50", "MSRP $11.99".
  const body = text(document.body).slice(0, 400000);
  for (const m of body.matchAll(/ISBN(?:-?1[03])?\s*[:#]?\s*((?:97[89][\s-]?)?\d[\d\s-]{8,15}[\dX])/gi)) isbn(m[1], 20);
  for (const m of body.matchAll(/\b(97[89][\s-]?\d{1,5}[\s-]?\d{1,7}[\s-]?\d{1,7}[\s-]?\d)\b/g)) isbn(m[1], 3);
  for (const m of body.matchAll(/\bUPC\s*[:#]?\s*(\d{12})\b/gi)) add(m[1], 10);
  if (!out.sku) { const m = body.match(/\b(?:SKU|Item\s*(?:#|No\.?|number)|Product\s*code)\s*[:#]?\s*([A-Z0-9][A-Z0-9._-]{2,40})/i); if (m) out.sku = m[1]; }
  const label = (re) => { const m = body.match(re); return m ? money(m[0]) : null; };
  out.cost = label(/(?:wholesale(?: price)?|your (?:price|cost)|net (?:price|cost)|unit cost|dealer price|retailer price)\s*:?\s*(?:from\s*)?\$\s?[\d,]+(?:\.\d{2})?/i);
  out.list = label(/(?:MSRP|list price|retail price|suggested retail|SRP|cover price|US\$?\s*price)\s*:?\s*\$\s?[\d,]+(?:\.\d{2})?/i);
  if (!out.by) { const m = body.match(/\bby\s+([A-Z][\w.'-]+(?:\s+[A-Z][\w.'-]+){0,3})\b/); if (m) out.by = m[1]; }

  // Faire: the product id in the address is the best item code there.
  const fp = location.hostname.endsWith('faire.com') && location.pathname.match(/\/product\/(p_[a-z0-9]+)/i);
  if (fp) out.sku = out.sku || fp[1];

  out.codes = [...seen.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]).slice(0, 40);
  if (out.sku) out.codes.push(out.sku);
  // A list page (search results, cart, catalog): many different ISBNs and none clearly the main one.
  const top = [...seen.values()].sort((a, b) => b - a);
  out.many = seen.size > 2 && !(top[0] >= 20 && top[0] > 2 * (top[1] || 0));
  out.title = String(out.title || '').replace(/\s*[|:-]\s*(Amazon\.com|Faire|Penguin Random House).*$/i, '').trim().slice(0, 300);
  out.by = String(out.by || '').slice(0, 200);
  return out;
}

function fillForm(p, opts) {
  opts = opts || {};
  const STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };
  // Never touch these, whatever they are called.
  const NEVER = /pass(word|code)?|pwd|card|cvv|cvc|expir|security code|routing|aba\b|bank|account (no|num|#)|acct|iban|swift|ssn|social security|\bsin\b|date of birth|\bdob\b|driver|license (no|num|#)|captcha|search|coupon|promo|gift/i;
  // Field: [what the label/name/id/autocomplete must match, what it must NOT match]
  const RULES = [
    ['ein', /\bf?ein\b|employer ident|federal (tax|id|employer)|fed(eral)? ?tax ?id|\btin\b|tax ?id|taxpayer id/i, /state|resale|sales tax|seller/i],
    ['seller_permit', /resale|re-sale|seller'?s? permit|sales (and use )?tax (id|no|num|#|permit|cert|account|exempt)|state tax (id|no|num)|exemption (cert|no|num)|reseller|wholesale (id|cert|license)|tax exempt/i, null],
    ['resale_state', /(resale|permit|tax|exempt).{0,20}state|state.{0,10}(of|issu).{0,10}(resale|permit|exempt|tax)/i, null],
    ['san', /\bsan\b|standard address/i, null],
    ['duns', /\bd-?u-?n-?s\b/i, null],
    ['dba', /\bdba\b|d\/b\/a|doing business|trade name|store name|shop name|storefront name|retail name|assumed name/i, null],
    ['legal_name', /legal.{0,15}name|company( name)?$|^company|business name|company name|organi[sz]ation|account name|retailer name|entity name|name of (business|company|firm)|firm name/i, /contact|person|first|last|your name|ship|bank/i],
    ['entity_type', /entity type|business type|type of (business|entity|organi[sz]ation)|legal structure|ownership type|incorporat/i, /store|retail/i],
    ['store_type', /store type|type of (store|retail|outlet)|retail(er)? type|business category|primary category|what (do|does) (you|your (store|shop|business)) sell/i, null],
    ['year_started', /year.{0,12}(established|founded|started|opened|began|in business)|(established|founded|date opened)|years? in business/i, null],
    ['square_feet', /square f(ee|oo)t|sq\.? ?ft|store size|selling space/i, null],
    ['contact_first', /first ?name|given name|fname/i, /business|company|last/i],
    ['contact_last', /last ?name|surname|family name|lname/i, /business|company|first/i],
    ['contact_title', /(job|your|contact).{0,6}(title|position|role)|^title$|^position$/i, /book|product|item|page/i],
    ['contact_name', /contact( person)?( name)?|your (full )?name|full name|^name$|owner name|buyer name|authorized (person|signer|signature name)|principal|signer name|print(ed)? name|attention|\battn\b/i, /business|company|store|legal|account|user/i],
    ['email', /e-?mail/i, /confirm|verify|re-?enter/i],
    ['phone', /phone|telephone|\btel\b|mobile|cell/i, /fax|ext(ension)?\b/i],
    ['website', /web ?site|\burl\b|homepage|web address|online store|store link/i, /social|facebook|instagram/i],
    ['street2', /address ?(line)? ?2|street ?2|suite|apt|unit|building|addr2|address2/i, null],
    ['street', /street|address ?(line)? ?1|address1|addr1|^address$|mailing address|business address|physical address|billing address|addr\b/i, /e-?mail|web|ip|2|city|state|zip|country/i],
    ['city', /\bcity\b|town|locality/i, null],
    ['state', /\bstate\b|province|region/i, /tax|resale|permit|exempt|united|statement/i],
    ['zip', /\bzip|postal|post ?code/i, null],
    ['country', /country/i, null]
  ];
  const AUTO = { 'organization': 'legal_name', 'given-name': 'contact_first', 'family-name': 'contact_last', 'name': 'contact_name', 'email': 'email', 'tel': 'phone',
    'tel-national': 'phone', 'url': 'website', 'address-line1': 'street', 'street-address': 'street', 'address-line2': 'street2', 'address-level2': 'city',
    'address-level1': 'state', 'postal-code': 'zip', 'country': 'country', 'country-name': 'country', 'organization-title': 'contact_title' };

  const val = { ...p };
  if (!val.contact_first && val.contact_name) val.contact_first = val.contact_name.split(/\s+/)[0];
  if (!val.contact_last && val.contact_name) val.contact_last = val.contact_name.split(/\s+/).slice(1).join(' ');
  if (!val.contact_name && (val.contact_first || val.contact_last)) val.contact_name = [val.contact_first, val.contact_last].filter(Boolean).join(' ');
  if (!val.dba) val.dba = val.legal_name;
  const shipping = el => /ship/i.test(describe(el)) && !val.ship_same;
  const shipVal = (k, el) => {
    if (!shipping(el)) return val[k];
    return ({ street: val.ship_street, city: val.ship_city, state: val.ship_state, zip: val.ship_zip })[k] ?? val[k];
  };

  function labelText(el) {
    let t = '';
    if (el.id) { try { document.querySelectorAll(`label[for="${CSS.escape(el.id)}"]`).forEach(l => t += ' ' + l.textContent); } catch (e) {} }
    const wrap = el.closest('label'); if (wrap) t += ' ' + wrap.textContent;
    const by = el.getAttribute('aria-labelledby'); if (by) by.split(/\s+/).forEach(id => { const n = document.getElementById(id); if (n) t += ' ' + n.textContent; });
    if (!t.trim()) { // the text just before the box (forms that don't use <label>)
      let n = el; for (let i = 0; i < 4 && n && !t.trim(); i++) { let s = n.previousElementSibling; while (s && !t.trim()) { t = s.textContent; s = s.previousElementSibling; } n = n.parentElement; }
    }
    return t.replace(/\s+/g, ' ').trim().slice(0, 160);
  }
  function describe(el) {
    return [el.getAttribute('aria-label'), labelText(el), el.name, el.id, el.placeholder, el.getAttribute('data-label'), el.title].filter(Boolean).join(' | ').replace(/[_[\]]/g, ' ');
  }
  function which(el) {
    const ac = (el.getAttribute('autocomplete') || '').toLowerCase().split(/\s+/).filter(x => !/^(section-|shipping|billing|work|home)/.test(x)).pop();
    if (ac && AUTO[ac]) return AUTO[ac];
    const d = describe(el); if (!d || NEVER.test(d)) return null;
    const label = labelText(el) || el.getAttribute('aria-label') || el.placeholder || '';
    for (const [k, yes, no] of RULES) { if (yes.test(label) && !(no && no.test(label))) return k; }
    for (const [k, yes, no] of RULES) { if (yes.test(d) && !(no && no.test(d))) return k; }
    return null;
  }
  const visible = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  function setValue(el, v) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set; setter.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }
  function pickOption(sel, k, v) {
    const want = [String(v).toLowerCase()];
    if (k === 'state' || k === 'resale_state') { const up = String(v).toUpperCase(); if (STATES[up]) want.push(STATES[up].toLowerCase()); for (const a in STATES) if (STATES[a].toLowerCase() === want[0]) want.push(a.toLowerCase()); }
    if (k === 'country' && /united states|^us(a)?$/i.test(v)) want.push('united states', 'united states of america', 'us', 'usa');
    if (k === 'entity_type' && /llc/i.test(v)) want.push('llc', 'limited liability company', 'limited liability company (llc)');
    for (const o of sel.options) { const a = o.value.toLowerCase().trim(), b = o.text.toLowerCase().trim(); if (want.includes(a) || want.includes(b)) return o.value; }
    for (const o of sel.options) { const b = o.text.toLowerCase(); if (want.some(w => w.length > 3 && b.includes(w))) return o.value; }
    return null;
  }

  window.__stubeFill = window.__stubeFill || [];
  const done = [], skipped = [];
  const fields = [...document.querySelectorAll('input, textarea, select')].filter(el => {
    if (el.disabled || el.readOnly) return false;
    if (el.tagName === 'INPUT' && !/^(text|email|tel|url|number|search|)$/i.test(el.type || '')) return false;
    if (el.type === 'search') return false;
    return visible(el);
  });
  const used = new Set();
  for (const el of fields) {
    const k = which(el); if (!k) continue;
    let v = shipVal(k, el); if (v == null || v === '') { skipped.push({ key: k, label: describe(el).slice(0, 60), why: 'no value saved' }); continue; }
    v = String(v);
    if (k === 'phone' && el.type === 'tel' && el.maxLength > 0 && el.maxLength <= 12) v = v.replace(/\D/g, '').slice(-10);
    if (k === 'ein' && el.maxLength === 9) v = v.replace(/\D/g, '');
    if (el.tagName === 'SELECT') {
      const o = pickOption(el, k, v); if (o == null) { skipped.push({ key: k, label: describe(el).slice(0, 60), why: 'no matching choice' }); continue; }
      if (el.value && el.selectedIndex > 0 && !opts.overwrite) { skipped.push({ key: k, label: describe(el).slice(0, 60), why: 'already chosen' }); continue; }
      window.__stubeFill.push({ el, old: el.value, style: el.getAttribute('style') }); setValue(el, o);
    } else {
      if (el.value && !opts.overwrite) { skipped.push({ key: k, label: describe(el).slice(0, 60), why: 'already filled in' }); continue; }
      if (el.maxLength > 0 && v.length > el.maxLength) v = v.slice(0, el.maxLength);
      window.__stubeFill.push({ el, old: el.value, style: el.getAttribute('style') }); setValue(el, v);
    }
    el.style.outline = '3px solid #F2C14E'; el.style.outlineOffset = '1px'; el.style.backgroundColor = '#FFF8E1';
    done.push({ key: k, label: (labelText(el) || el.name || el.id || k).slice(0, 60) }); used.add(k);
  }
  return { filled: done, skipped: skipped.slice(0, 30), frame: location.hostname, top: window === window.top };
}

function undoFill() {
  const list = window.__stubeFill || []; let n = 0;
  for (const x of list.reverse()) {
    try {
      const proto = x.el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : x.el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(x.el, x.old);
      x.el.dispatchEvent(new Event('input', { bubbles: true })); x.el.dispatchEvent(new Event('change', { bubbles: true }));
      if (x.style == null) x.el.removeAttribute('style'); else x.el.setAttribute('style', x.style); n++;
    } catch (e) {}
  }
  window.__stubeFill = []; return n;
}


function pageText() {
  // The visible text of the page, for "Bring this page into the app". Form boxes' typed values are left out.
  const t = (document.body && document.body.innerText || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return { url: location.href, host: location.hostname, title: document.title, text: t.slice(0, 60000) };
}

// Little store badges next to each ISBN on the page: "📚 2 on shelf · 5 sold/30d · 1 on order · 1 waiting".
// data: {isbn13: {on_hand, sold30, on_order, waiting, known}}. Only adds small labels; never changes the vendor's page otherwise.
function markPage(data) {
  document.querySelectorAll('.stube-badge').forEach(b => b.remove());
  const want = data || {}; if (!Object.keys(want).length) return 0;
  const to13 = d => { const b = '978' + d.slice(0, 9); const s = [...b].reduce((a, ch, i) => a + (+ch) * (i % 2 ? 3 : 1), 0); return b + ((10 - s % 10) % 10); };
  const norm = raw => { const d = String(raw).replace(/[^0-9Xx]/g, '').toUpperCase(); return d.length === 13 ? d : d.length === 10 ? to13(d) : null; };
  const badge = x => {
    const b = document.createElement('span'); b.className = 'stube-badge';
    b.setAttribute('style', 'all:initial;display:inline-block;margin:0 0 0 6px;padding:1px 7px;border-radius:999px;font:600 11.5px/1.6 system-ui,sans-serif;' +
      'background:' + (!x.known ? '#EEE' : x.on_hand > 0 ? '#E4EEE7' : '#FFF8E1') + ';color:#1A2A22;border:1px solid ' + (x.waiting ? '#A8461A' : '#C9D6CD') + ';vertical-align:middle;white-space:nowrap');
    const bits = [];
    if (!x.known) bits.push('new to you');
    else { bits.push((x.on_hand || 0) + ' on shelf'); if (x.sold30 != null) bits.push(x.sold30 + ' sold/30d'); }
    if (x.on_order) bits.push(x.on_order + ' on order'); if (x.waiting) bits.push(x.waiting + ' waiting');
    b.textContent = '📚 ' + bits.join(' · '); b.title = 'Downtown Stube: your store'; return b;
  };
  const done = new Map(); let n = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: t => /\d{9}/.test(t.nodeValue.replace(/[\s-]/g, '')) && !t.parentElement.closest('script,style,textarea,input,.stube-badge') ? 1 : 3 });
  const nodes = []; while (walker.nextNode() && nodes.length < 2000) nodes.push(walker.currentNode);
  for (const t of nodes) {
    for (const m of t.nodeValue.matchAll(/(?:97[89][\s-]?)?\d[\d\s-]{8,15}[\dX]/g)) {
      const k = norm(m[0]); if (!k || !want[k]) continue;
      const host = t.parentElement; const box = host.closest('li,tr,article,[class*="product"],[class*="item"],[class*="card"]') || host;
      const got = done.get(box) || new Set(); if (got.has(k) || done.has(host)) continue;
      host.after(badge(want[k])); got.add(k); done.set(box, got); done.set(host, got); n++;
    }
  }
  // Product page whose ISBN is not printed as text (Amazon's address bar, data only): put one badge by the main heading.
  const single = Object.keys(want).length === 1 && !n && document.querySelector('h1');
  if (single) { single.append(badge(want[Object.keys(want)[0]])); n++; }
  return n;
}


// Damage claims: types the claim text (copied from the app's Report damage screen) into the vendor's own
// description box, e.g. Faire's Report issue form. Fills the box you clicked last, or else the first visible empty
// text area. Outlines it and never presses Submit.
function fillClaim(text) {
  const vis = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const act = document.activeElement;
  const box = (act && act.tagName === 'TEXTAREA' && vis(act)) ? act : [...document.querySelectorAll('textarea')].find(t => vis(t) && !t.value.trim());
  if (!box) return { filled: false };
  const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
  set.call(box, String(text || '').slice(0, 2000));
  box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true }));
  box.style.outline = '3px solid #C8932B'; box.scrollIntoView({ block: 'center' });
  return { filled: true };
}

if (typeof globalThis !== 'undefined') globalThis.StubePage = { readPage, fillForm, undoFill, pageText, markPage, fillClaim };
