// Special-order receipt page (receipt.html#r=...). Everything on it comes from the link the store texted or printed:
// people.js packs the receipt into the address after #, which browsers never send to the server.
(function(){
  const slip = document.getElementById('slip');
  const money = n => '$' + (+n || 0).toFixed(2);
  const day = s => { if (!s) return ''; const d = new Date(s + 'T12:00:00'); return isNaN(d) ? s : d.toLocaleDateString(undefined, {month:'long', day:'numeric', year:'numeric'}); };
  function el(tag, cls, text){ const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function read(){
    const m = /[#&]r=([A-Za-z0-9_-]+)/.exec(location.hash); if (!m) return null;
    try { const b = atob(m[1].replace(/-/g,'+').replace(/_/g,'/')), u = Uint8Array.from(b, ch => ch.charCodeAt(0));
      const r = JSON.parse(new TextDecoder().decode(u)); return r && typeof r === 'object' && r.i ? r : null; } catch (e) { return null; }
  }
  const r = read(); slip.textContent = '';
  if (!r){ slip.append(el('h1', null, 'Receipt not found'), el('p', 'muted', 'This link looks cut short. Ask the store to send it again.')); return; }
  const row = (k, v, cls) => { const d = el('div', 'slip-line' + (cls ? ' ' + cls : '')); d.append(el('span', null, k), el('b', null, v)); return d; };
  document.title = 'Receipt #' + r.no + ' · ' + r.s;
  slip.append(el('span', 'eyebrow', 'Special order receipt'), el('h1', null, String(r.s || 'Your store')),
    el('p', 'muted', 'Receipt #' + r.no + ' · ' + day(r.d)), el('p', null, 'For ' + r.n),
    el('h2', 'slip-item', r.i));
  const lines = el('div', 'slip-lines');
  lines.append(row('Price', money(r.pr)));
  if (r.tp) lines.append(row('Sales tax (' + r.tp + '%)', money(r.tx)), row('Total', money(r.t), 'total'));
  else lines.append(row('Sales tax', 'added at pickup'));
  lines.append(row('Paid', money(r.pd)), row('Due at pickup', r.du > 0 ? money(r.du) + (r.tp ? '' : ' + tax') : 'Nothing, paid in full', 'due'));
  slip.append(lines);
  const here = r.st === 'Arrived' || r.st === 'Customer told';
  slip.append(el('p', null, here ? 'Your order is here and waiting at the counter.' : (r.e ? 'We expect it about ' + day(r.e) + '. ' : '') + 'We\'ll text you when it arrives.'));
  if (r.nr) slip.append(el('p', 'small', 'Special orders like this one can\'t be returned.'));
  if (r.p) slip.append(el('p', 'small muted', 'Questions? Call or text ' + r.p + '.'));
  slip.append(el('p', 'slip-thanks', 'Thank you for ordering through a local store!'));
  document.getElementById('print').addEventListener('click', () => window.print());
})();
