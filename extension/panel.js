// Downtown Stube Helper: the panel beside the vendor site.
// Signs in like the app (email + 6-digit code), reads the page you are on (only on your ordering sites), and shows what
// the store knows about that item. Every change goes through the same database functions the app uses
// (supabase/extension.sql), so the app's roles apply: staff see stock and orders; managers and the owner also see
// sales and cost; only the owner can fill business details.
// Nothing here logs in to a vendor site, stores a vendor password, or presses a vendor's Submit/Checkout button.
(function () {
  const B = globalThis.browser || globalThis.chrome;
  const DEFAULT = { url: 'https://rtgpxuiwcdfdpnepfnoy.supabase.co', key: 'sb_publishable_lwwKrczqNXcR-E1pFlUM3w_Gk2Sn889' };
  const APP = 'https://blessedfig.github.io/shop-steady/app/';
  const $ = id => document.getElementById(id);
  const main = $('main');

  // ---------- tiny helpers ----------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k]; if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    kids.flat(9).forEach(c => { if (c != null && c !== false) el.append(c.nodeType ? c : String(c)); });
    return el;
  }
  const money = n => n == null || n === '' || isNaN(n) ? '–' : '$' + Number(n).toFixed(2);
  const pct = n => n == null || isNaN(n) ? '–' : Math.round(Number(n) * 100) + '%';
  const day = s => s ? new Date(s.length === 10 ? s + 'T12:00' : s).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '–';
  let toastT; function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 3200); }
  const RANK = { staff: 1, lead: 2, manager: 3, owner: 4 };

  // ---------- settings and sign-in (Supabase Auth, same email code as the app) ----------
  let cfg = { ...DEFAULT }, sess = null, me = { email: '', role: '' };
  async function loadStore() {
    const s = await B.storage.local.get(['cfg', 'sess', 'extraSites', 'badgesOn']);
    if (s.badgesOn === false) badgesOn = false;
    if (s.cfg && s.cfg.url && s.cfg.key) cfg = s.cfg; sess = s.sess || null; extraSites = s.extraSites || [];
  }
  let extraSites = [];
  const saveSess = () => B.storage.local.set({ sess });

  async function api(path, opts = {}, retry = true) {
    if (sess && sess.expires_at && sess.expires_at * 1000 < Date.now() + 60e3) await refresh();
    const r = await fetch(cfg.url + path, { ...opts, headers: { apikey: cfg.key, 'Content-Type': 'application/json',
      ...(sess ? { Authorization: 'Bearer ' + sess.access_token } : {}), ...(opts.headers || {}) } });
    if (r.status === 401 && sess && retry) { await refresh(); return api(path, opts, false); }
    const txt = await r.text(); let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = txt; }
    if (!r.ok) throw new Error((j && (j.message || j.msg || j.error_description || j.error)) || ('Error ' + r.status));
    return j;
  }
  const rpc = (fn, args) => api('/rest/v1/rpc/' + fn, { method: 'POST', body: JSON.stringify(args || {}) });
  async function refresh() {
    if (!sess || !sess.refresh_token) return;
    const r = await fetch(cfg.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: cfg.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: sess.refresh_token }) });
    if (!r.ok) { sess = null; await saveSess(); return; }
    sess = await r.json(); await saveSess();
  }
  async function signOut() {
    try { if (sess) await fetch(cfg.url + '/auth/v1/logout', { method: 'POST', headers: { apikey: cfg.key, Authorization: 'Bearer ' + sess.access_token } }); } catch (e) {}
    sess = null; me = { email: '', role: '' }; await saveSess(); render();
  }

  function signInView() {
    $('who').textContent = 'Not signed in';
    let email = '';
    const box = h('div', { class: 'card' },
      h('h2', null, 'Sign in with your store email'),
      h('p', { class: 'small muted' }, 'Same as the app: we email you a 6-digit code. The helper only works for people on your store\'s staff list.'));
    const f1 = h('form', { class: 'row' }, h('label', null, 'Email', h('input', { type: 'email', required: true, autocomplete: 'email', id: 'em' })),
      h('button', { class: 'btn', type: 'submit' }, 'Email me a code'));
    const f2 = h('form', { class: 'row hide' }, h('label', null, 'Code from the email', h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', id: 'code', maxlength: 10 })),
      h('button', { class: 'btn', type: 'submit' }, 'Sign in'));
    f1.addEventListener('submit', async e => {
      e.preventDefault(); email = $('em').value.trim().toLowerCase();
      try {
        const r = await fetch(cfg.url + '/auth/v1/otp', { method: 'POST', headers: { apikey: cfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, create_user: false }) });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).msg || 'Could not send the code');
        f2.classList.remove('hide'); $('code').focus(); toast('Code sent. Check your email.');
      } catch (err) { toast(err.message); }
    });
    f2.addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const r = await fetch(cfg.url + '/auth/v1/verify', { method: 'POST', headers: { apikey: cfg.key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'email', email, token: $('code').value.replace(/\D/g, '') }) });
        const j = await r.json(); if (!r.ok) throw new Error(j.msg || j.error_description || 'That code did not work');
        sess = j; await saveSess(); render();
      } catch (err) { toast(err.message); }
    });
    box.append(f1, f2);
    main.replaceChildren(box);
  }

  // ---------- which tab, and can we read it ----------
  const KNOWN = (B.runtime.getManifest().host_permissions || []).filter(x => !/supabase/.test(x));
  async function activeTab() {
    // ?tab=<id> pins the panel to one tab (used by the automated test, which opens the panel as a page).
    const pin = +new URLSearchParams(location.search).get('tab');
    if (pin) { try { return await B.tabs.get(pin); } catch (e) {} }
    const [t] = await B.tabs.query({ active: true, currentWindow: true }); return t;
  }
  const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };

  // ---------- state ----------
  let tab = 'item', ai = null, badgesOn = true, page = null, look = null, tabInfo = null, vendors = null, filled = null, pickedKey = null, err = null, busy = false;

  async function readPage() {
    err = null; page = null; look = null; pickedKey = null; ai = null; lastBadges = null;
    tabInfo = await activeTab();
    if (!tabInfo || !tabInfo.url || !/^https:/.test(tabInfo.url)) { tabInfo = tabInfo ? { ...tabInfo, unreadable: true } : null; return; }
    try {
      const [res] = await B.scripting.executeScript({ target: { tabId: tabInfo.id }, func: StubePage.readPage });
      page = res && res.result;
    } catch (e) { tabInfo.unreadable = true; return; }
    if (page) { await lookup(); badges(); }
  }
  // Store numbers next to each ISBN on the vendor's page (one call for up to 60 ISBNs).
  async function badges() {
    if (!badgesOn || !page || !tabInfo || tabInfo.unreadable) return;
    const codes = page.codes.filter(x => /^97[89]\d{10}$/.test(x)).slice(0, 60);
    if (!codes.length) return;
    try {
      const data = await rpc('ext_badges', { p_codes: codes });
      await B.scripting.executeScript({ target: { tabId: tabInfo.id }, func: StubePage.markPage, args: [data] });
      lastBadges = data;
    } catch (e) { console.warn('badges', e && e.message); }
  }
  let lastBadges = null;
  async function lookup(codes) {
    if (!sess || !page) return;
    try {
      look = await rpc('ext_lookup', { p_codes: codes || page.codes, p_title: page.title || null, p_host: page.host, p_cost: page.cost });
    } catch (e) { err = e.message; look = null; }
  }

  // ---------- main render ----------
  async function render() {
    if (!sess) return signInView();
    if (!me.role) {
      try { me.role = await rpc('my_role'); me.email = (sess.user && sess.user.email) || ''; }
      catch (e) { me.role = ''; }
      if (!me.role) { main.replaceChildren(h('div', { class: 'err' }, 'This email is not on your store\'s staff list, or the helper is not set up in the database yet (supabase/extension.sql).'),
        h('button', { class: 'btn alt', type: 'button', onclick: signOut }, 'Sign out')); return; }
    }
    $('who').textContent = me.email + ' · ' + me.role;
    main.replaceChildren(h('p', { class: 'muted small' }, 'Reading the page…'));
    if (!page && !busy) { busy = true; try { await readPage(); } finally { busy = false; } }
    draw();
  }

  function draw() {
    const out = [];
    out.push(siteBar());
    const tabs = [['item', 'This item']];
    if (RANK[me.role] >= 2) tabs.push(['ai', '✨ Bring in']);
    tabs.push(['order', 'Open order']);
    if (me.role === 'owner') tabs.push(['biz', 'Business details']);
    out.push(h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([k, t]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; draw(); } }, t))));
    if (err) out.push(h('div', { class: 'err' }, err));
    const body = h('div', { style: 'display:grid;gap:10px' });
    out.push(body);
    main.replaceChildren(...out);
    if (tab === 'item') itemView(body); else if (tab === 'ai') aiView(body); else if (tab === 'order') orderView(body); else bizView(body);
    if (RANK[me.role] >= 2 && tabInfo && !tabInfo.unreadable) main.append(claimCard());
  }

  // ---------- Damage claim: put the app's claim text into the vendor's Report issue box ----------
  function claimCard() {
    const ta = h('textarea', { rows: '4', 'aria-label': 'Claim text', placeholder: 'In the app: Receiving > Report damage > Copy the claim text. Paste it here.' });
    const faire = /faire\.com$/.test(hostOf(tabInfo.url));
    return h('details', { class: 'card' }, h('summary', null, h('b', null, '🩹 Damaged or missing items?')),
      h('p', { class: 'small muted' }, faire ? 'On Faire: Orders > the order > Report issue > Issues with items > Damaged in transit. Add your photos there, then click in the description box.' : 'Open the vendor\'s claim or contact form and click in its message box.'),
      ta,
      h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: async () => {
        if (!ta.value.trim()) return toast('Paste the claim text first');
        try {
          const [res] = await B.scripting.executeScript({ target: { tabId: tabInfo.id }, func: StubePage.fillClaim, args: [ta.value] });
          toast(res && res.result && res.result.filled ? 'Filled. Check it, add photos, then press Submit yourself.' : 'No message box found. Click in the description box and try again.');
        } catch (e) { toast('Could not reach the page: ' + e.message); }
      } }, 'Fill the description box')),
      h('p', { class: 'small muted' }, 'The helper never presses Submit and can\'t add photos for you: attach them on the vendor\'s form.'));
  }

  function siteBar() {
    const c = h('div', { class: 'card' });
    if (!tabInfo) { c.append(h('p', { class: 'muted' }, 'Open a vendor\'s website in this window.')); return c; }
    if (tabInfo.unreadable) {
      c.append(h('p', null, 'The helper only reads your ordering sites.'),
        h('p', { class: 'small muted' }, 'To use it here, add this site under ⚙ Settings > Other ordering sites.'));
      return c;
    }
    const v = look && look.vendor;
    const row = h('div', { class: 'site' }, h('span', { class: 'muted' }, page ? page.host : ''));
    if (v) row.append(h('span', { class: 'pill' + (v.status === 'Active' ? '' : ' warn') }, v.name + (v.status === 'Active' ? '' : ' · ' + v.status)));
    else row.append(h('span', { class: 'pill warn' }, 'Not linked to a vendor'));
    c.append(row);
    if (!v && RANK[me.role] >= 3) {
      const sel = h('select', { 'aria-label': 'Vendor' }, h('option', { value: '' }, 'Which vendor is this site?'));
      (async () => { try { vendors = vendors || await api('/rest/v1/vendors?select=id,name,status&order=name'); vendors.forEach(x => sel.append(h('option', { value: x.id }, x.name))); } catch (e) {} })();
      c.append(h('div', { class: 'row' }, sel, h('button', { class: 'btn alt', type: 'button', onclick: async () => {
        if (!sel.value) return toast('Pick a vendor');
        try { await rpc('ext_link_site', { p_vendor: sel.value, p_host: page.host }); toast('Linked. The helper will remember this site.'); await lookup(); draw(); } catch (e) { toast(e.message); }
      } }, 'Link')));
    } else if (v) {
      const bits = [];
      if (v.lead_days) bits.push('usually ' + v.lead_days + ' days');
      if (v.min_order) bits.push('minimum ' + v.min_order);
      if (v.free_freight_over) bits.push('free freight over ' + money(v.free_freight_over));
      if (v.default_discount) bits.push(pct(v.default_discount) + ' off list');
      if (bits.length) c.append(h('p', { class: 'small muted' }, bits.join(' · ')));
    }
    return c;
  }

  // ---------- This item ----------
  function itemView(body) {
    if (!tabInfo || tabInfo.unreadable || !page) return;
    if (page.many && !pickedKey) {
      body.append(manyView());
    }
    if (!look) { body.append(h('p', { class: 'muted small' }, page.codes.length ? 'Looking it up…' : 'No ISBN, UPC or item code found on this page. Open a product page.')); return; }
    if (!look.found) return body.append(notFound());
    const L = look, mgr = RANK[me.role] >= 3, s = L.store || {}, sl = L.sales || {};
    const card = h('div', { class: 'card' },
      h('h2', null, L.title || page.title), L.by ? h('p', { class: 'small muted' }, L.by) : null,
      h('p', { class: 'small muted' }, L.item_key + (L.in_catalog ? '' : ' · only in Shopify')));
    const onhand = s.on_hand == null ? null : Number(s.on_hand);
    const stats = [
      [onhand == null ? '–' : onhand, 'on the shelf', onhand == null ? '' : onhand <= 0 ? 'bad' : onhand <= 1 ? 'warn' : 'good'],
      [money(L.price), 'your price', '']
    ];
    if (mgr && L.sales) stats.push([sl.d30, 'sold 30 days', sl.d30 > 0 ? 'good' : ''], [sl.d90, 'sold 90 days', ''], [sl.d365, 'sold this year', ''], [sl.last_sold ? day(sl.last_sold) : 'never', 'last sold', '']);
    card.append(h('div', { class: 'stats' }, stats.map(([b, t, cl]) => h('div', { class: 'stat ' + cl }, h('b', null, String(b)), h('span', null, t)))));
    if (mgr && L.cost) {
      const C = L.cost;
      const costIn = h('input', { type: 'number', step: '0.01', min: '0', value: page.cost != null ? page.cost : (C.this_vendor != null ? C.this_vendor : ''), 'aria-label': 'Cost here' });
      const mOut = h('b'), soOut = h('b');
      const calc = () => {
        const c = parseFloat(costIn.value), p = Number(L.price);
        mOut.textContent = c > 0 && p > 0 ? pct(1 - c / p) : '–';
        mOut.parentElement && (mOut.parentElement.className = 'stat ' + (c > 0 && p > 0 ? (1 - c / p >= 0.4 ? 'good' : 1 - c / p >= 0.25 ? 'warn' : 'bad') : ''));
      };
      costIn.addEventListener('input', calc);
      card.append(h('h3', null, 'Cost and margin'),
        h('div', { class: 'row' }, h('label', null, 'Cost at this vendor', costIn)),
        h('div', { class: 'stats' },
          h('div', { class: 'stat' }, mOut, h('span', null, 'margin at your price')),
          h('div', { class: 'stat' }, h('b', null, money(C.shopify)), h('span', null, 'cost in Shopify now')),
          h('div', { class: 'stat' }, soOut, h('span', null, 'special-order price'))));
      soOut.textContent = money(C.special_order_price);
      setTimeout(calc);
      card.dataset.costInput = '1'; card._costIn = costIn;
    }
    if (L.offer && (L.offer.availability && L.offer.availability !== 'unknown')) card.append(h('p', { class: 'small' }, 'Last stock check here: ' + L.offer.availability.replace('_', ' ') + (L.offer.qty != null ? ' (' + L.offer.qty + ')' : '') + ' · ' + day(L.offer.checked_at)));
    body.append(card);

    if (L.waiting.length) body.append(h('div', { class: 'card' }, h('h3', null, 'Customers waiting for it'),
      h('ul', { class: 'list' }, L.waiting.map(w => h('li', null, h('span', { class: 'v' }, (w.who || 'Customer') + ' · ' + w.qty), h('span', { class: 'small muted' }, w.how + ' · ' + day(w.since)))))));
    if (L.orders.length) body.append(h('div', { class: 'card' }, h('h3', null, 'Already on order'),
      h('ul', { class: 'list' }, L.orders.map(o => h('li', null, h('span', { class: 'v' }, o.qty + ' · ' + o.vendor + (o.customer ? ' (for ' + o.customer + ')' : '')),
        h('span', { class: 'small muted' }, o.po_number + ' · ' + (o.status === 'draft' ? 'not sent yet' : o.status)))))));
    body.append(addForm(card._costIn));
  }

  function manyView() {
    const c = h('div', { class: 'card items' }, h('h3', null, 'Items on this page'), h('p', { class: 'small muted' }, 'Your numbers are also on the page, next to each ISBN. Tap one to see it below.'));
    const ul = h('ul', { class: 'list' }); c.append(ul);
    const codes = page.codes.filter(x => /^97[89]\d{10}$/.test(x)).slice(0, 60);
    const fill = data => ul.replaceChildren(...codes.map(code => { const x = (data || {})[code] || {};
      return h('li', null, h('button', { class: 'item', type: 'button', onclick: async () => { pickedKey = code; await lookup([code]); draw(); } },
        h('span', { class: 't' }, (x.title || code) + (x.known ? '' : ' (new to you)')),
        h('span', { class: 'small muted' }, x.known ? (x.on_hand || 0) + ' on shelf' + (x.sold30 != null ? ' · ' + x.sold30 + ' sold/30d' : '') + (x.on_order ? ' · ' + x.on_order + ' on order' : '') + (x.waiting ? ' · ' + x.waiting + ' waiting' : '') : ''))); }));
    if (lastBadges) fill(lastBadges);
    else rpc('ext_badges', { p_codes: codes }).then(d => { lastBadges = d; fill(d); }).catch(e => { console.warn('list', e && e.message); fill({}); });
    return c;
  }

  function notFound() {
    const c = h('div', { class: 'card' }, h('h2', null, page.title || 'This item'),
      page.by ? h('p', { class: 'small muted' }, page.by) : null,
      h('p', null, 'Your store has never had this one.'),
      h('p', { class: 'small muted' }, (look.isbn ? 'ISBN ' + look.isbn : page.sku ? 'Item code ' + page.sku : 'No ISBN found') + (page.cost != null ? ' · cost on page ' + money(page.cost) : '') + (page.list != null ? ' · list ' + money(page.list) : '')));
    if (look.guesses && look.guesses.length) {
      c.append(h('h3', null, 'Did you mean'), h('ul', { class: 'list' }, look.guesses.map(g => h('li', null,
        h('button', { class: 'link', type: 'button', onclick: async () => { await lookup([g.item_key]); draw(); } }, g.title), h('span', { class: 'small muted' }, (g.on_hand != null ? g.on_hand + ' on shelf' : ''))))));
    }
    const wrap = h('div', { style: 'display:grid;gap:10px' }, c);
    let costIn = null;
    if (RANK[me.role] >= 3) { costIn = h('input', { type: 'number', step: '0.01', min: '0', value: page.cost != null ? page.cost : '' }); c.append(h('label', null, 'Cost at this vendor', costIn)); }
    wrap.append(addForm(costIn));
    return wrap;
  }

  function addForm(costIn) {
    const v = look && look.vendor;
    const c = h('form', { class: 'card' }, h('h3', null, v ? 'Add to ' + v.name + '\'s open order' : 'Add to an open order'));
    if (!v) { c.append(h('p', { class: 'small muted' }, RANK[me.role] >= 3 ? 'Link this site to a vendor above first.' : 'Ask a manager to link this site to a vendor.')); return c; }
    const qty = h('input', { type: 'number', min: '1', max: '9999', value: '1', 'aria-label': 'How many' });
    const who = h('input', { type: 'text', maxlength: '80', placeholder: 'Optional: customer name', 'aria-label': 'For a customer' });
    const note = h('input', { type: 'text', maxlength: '200', placeholder: 'Optional note', 'aria-label': 'Note' });
    const go = h('button', { class: 'btn', type: 'submit' }, 'Add to open order');
    c.append(h('div', { class: 'row' }, h('label', { style: 'flex:0 0 80px' }, 'How many', qty), h('label', null, 'Special order for', who)), h('label', null, 'Note', note), go,
      h('p', { class: 'small muted' }, 'This puts it on the order in the app. Nothing is sent to ' + v.name + ': you still place the order on their site.'));
    c.addEventListener('submit', async e => {
      e.preventDefault(); go.disabled = true;
      try {
        const r = await rpc('ext_add_to_order', { p: {
          vendor_id: v.id, item_key: look.found ? look.item_key : null, isbn: look.isbn || null, code: page.sku || null,
          title: page.title, by: page.by, publisher: page.publisher, list_price: page.list != null ? String(page.list) : null,
          cost: costIn && costIn.value ? String(Number(costIn.value).toFixed(2)) : null, vendor_sku: page.sku || null,
          qty: String(Math.max(1, parseInt(qty.value, 10) || 1)), customer: who.value, note: note.value, url: page.url } });
        toast('Added. ' + r.po_number + ' now has ' + r.lines + ' item' + (r.lines === 1 ? '' : 's') + '.');
        await lookup(look.found ? [look.item_key] : [r.item_key]); draw();
      } catch (err2) { toast(err2.message); go.disabled = false; }
    });
    return c;
  }


  // ---------- ✨ Bring this page into the app (AI reads the page; you check it; then you press save) ----------
  const KIND = { order: 'An order you placed', cart: 'A cart (not placed yet)', product: 'One product', list: 'A list of products',
    vendor: 'Vendor terms', form: 'A form asking for your business details', other: 'Something else' };
  async function aiView(body) {
    if (!tabInfo || tabInfo.unreadable) return body.append(h('p', { class: 'muted small' }, 'Open one of your ordering sites first.'));
    const go = h('button', { class: 'btn gold', type: 'button' }, ai ? 'Read the page again' : '✨ Read this page');
    go.addEventListener('click', async () => {
      go.disabled = true; go.textContent = 'Reading the page…';
      try {
        const [res] = await B.scripting.executeScript({ target: { tabId: tabInfo.id }, func: StubePage.pageText });
        const t = res.result;
        const r = await api('/functions/v1/page-assist', { method: 'POST', body: JSON.stringify({ ...t, vendor: look && look.vendor ? look.vendor.name : '' }) });
        ai = { ...r, rows: (r.items || []).map(i => ({ ...i, on: true, qty: i.qty || 1 })) };
      } catch (e) {
        const m = { 'daily-limit': 'Today\'s page reads are used up. More tomorrow.', 'lead-only': 'Shift leads and up can use this.', 'not-configured': 'The AI key is not set up yet: add ANTHROPIC_API_KEY under Supabase > Edge Functions > Secrets (see extension/README.md).', 'not-set-up': 'Run supabase/extension.sql first.' };
        toast(m[e.message] || e.message); ai = null;
      }
      draw();
    });
    body.append(h('div', { class: 'card' }, h('h2', null, 'Bring this page into the app'),
      h('p', { class: 'small muted' }, 'AI reads this page and lays out what it would save: an order with its costs, new items for your catalog, or vendor terms. You check and change it here. Nothing is saved until you press a save button.'), go));
    if (!ai) return;
    const v = look && look.vendor, mgr = RANK[me.role] >= 3;
    const card = h('div', { class: 'card' }, h('h3', null, KIND[ai.kind] || ai.kind), h('p', null, ai.summary));
    if (ai.cut) card.append(h('p', { class: 'small muted' }, 'Long page: only the first part was read.'));
    if (ai.tips && ai.tips.length) card.append(h('ul', { class: 'list' }, ai.tips.map(t => h('li', { class: 'small' }, '💡 ' + t))));
    body.append(card);

    if (ai.kind === 'form') { body.append(h('div', { class: 'note' }, me.role === 'owner' ? 'Use the Business details tab to fill this form.' : 'Only the owner fills business forms. This login (' + me.email + ') is set as ' + me.role + '. If you are the owner, open the app\'s Business details screen: it shows the one-line fix.')); return; }
    if (ai.kind === 'vendor') {
      const T = ai.terms || {};
      body.append(h('div', { class: 'card' }, h('h3', null, 'Terms on this page'), h('ul', { class: 'list' },
        [['Payment', T.payment], ['Minimum order', T.minimum], ['Free freight', T.free_freight], ['Returns', T.returns]].filter(x => x[1]).map(([k, x]) => h('li', null, h('span', { class: 'k' }, k), h('span', { class: 'v' }, x)))),
        h('p', { class: 'small muted' }, 'Copy these into the vendor in the app (Stock > Vendors) if they are new.')));
    }
    if (!ai.rows.length) return;

    // Editable items
    const isOrder = ai.kind === 'order';
    const tbl = h('div', { class: 'card' }, h('h3', null, ai.rows.length + ' item' + (ai.rows.length === 1 ? '' : 's') + ' found'));
    ai.rows.forEach(r => {
      const on = h('input', { type: 'checkbox', checked: r.on, 'aria-label': 'Include', style: 'width:auto;min-height:0' }); on.addEventListener('change', () => r.on = on.checked);
      const code = h('input', { type: 'text', value: r.code, 'aria-label': 'ISBN or item code' }); code.addEventListener('input', () => r.code = code.value);
      const qty = h('input', { type: 'number', min: '1', value: r.qty, 'aria-label': 'Quantity', style: 'width:64px' }); qty.addEventListener('input', () => r.qty = parseInt(qty.value, 10) || 1);
      const cost = h('input', { type: 'number', step: '0.01', min: '0', value: r.cost != null ? r.cost : '', 'aria-label': 'Cost each', style: 'width:84px' }); cost.addEventListener('input', () => r.cost = cost.value === '' ? null : Number(cost.value));
      tbl.append(h('div', { style: 'display:grid;gap:4px;border-top:1px dashed var(--line);padding-top:6px' },
        h('div', { class: 'row' }, on, h('b', { style: 'flex:1 1 60%' }, r.title || '(no title)')),
        h('div', { class: 'row' }, h('label', { style: 'flex:1 1 40%' }, 'ISBN / code', code), h('label', { style: 'flex:0 0 auto' }, 'Qty', qty), mgr ? h('label', { style: 'flex:0 0 auto' }, 'Cost each', cost) : null)));
    });
    const T = ai.totals || {};
    if (T.total != null) tbl.append(h('p', { class: 'small muted' }, 'Page total ' + money(T.total) + (T.shipping != null ? ' · shipping ' + money(T.shipping) : '') + (T.tax != null ? ' · tax ' + money(T.tax) : '')));
    body.append(tbl);

    if (!v) return body.append(h('div', { class: 'note' }, 'Link this site to a vendor (top of the panel) to save these.'));
    const rows = () => ai.rows.filter(r => r.on && r.code).map(r => ({ code: r.code, title: r.title, by: r.by, qty: String(r.qty || 1), cost: r.cost != null ? String(r.cost) : null, list_price: r.list_price != null ? String(r.list_price) : null }));
    const acts = h('div', { class: 'card' }, h('h3', null, 'Save to the app'));
    if (isOrder) {
      const ref = h('input', { type: 'text', value: ai.order_ref || '', maxlength: '60' }), dt = h('input', { type: 'date', value: ai.order_date || '' });
      const arrived = h('input', { type: 'checkbox', style: 'width:auto;min-height:0' });
      const save = h('button', { class: 'btn', type: 'button' }, 'Record as an order from ' + v.name);
      save.addEventListener('click', async () => {
        save.disabled = true;
        try {
          const r = await rpc('ext_record_order', { p: { vendor_id: v.id, ref: ref.value, day: dt.value || null, received: arrived.checked, rows: rows() } });
          toast(r.already ? 'Already recorded as ' + r.po_number + '.' : 'Saved as ' + r.po_number + ' (' + r.lines + ' items' + (r.off_draft ? ', ' + r.off_draft + ' taken off your open order' : '') + ').');
        } catch (e) { toast(e.message); save.disabled = false; }
      });
      acts.append(h('div', { class: 'row' }, h('label', null, 'Their order number', ref), h('label', null, 'Order date', dt)),
        h('label', { class: 'row', style: 'display:flex;color:var(--ink)' }, arrived, 'It already arrived (count it as received)'), save,
        h('p', { class: 'small muted' }, 'Receiving can check it in when the box comes. Items also on your open order with ' + v.name + ' are taken off it so they aren\'t ordered twice.'));
    } else {
      const add = h('button', { class: 'btn', type: 'button' }, 'Add checked items to ' + v.name + '\'s open order');
      add.addEventListener('click', async () => {
        add.disabled = true; let ok = 0, bad = 0;
        for (const r of rows()) {
          try { await rpc('ext_add_to_order', { p: { vendor_id: v.id, code: r.code, isbn: r.code, title: r.title, by: r.by, list_price: r.list_price, cost: r.cost, qty: r.qty } }); ok++; }
          catch (e) { bad++; }
        }
        toast('Added ' + ok + (bad ? ', ' + bad + ' could not be added (check the codes)' : '') + '.'); add.disabled = false;
      });
      acts.append(add);
      if (mgr) {
        const sc = h('button', { class: 'btn alt', type: 'button' }, 'Save these costs for ' + v.name);
        sc.addEventListener('click', async () => {
          try { const n = await rpc('ext_save_costs', { p_vendor: v.id, p_rows: rows() }); toast('Saved ' + n + ' cost' + (n === 1 ? '' : 's') + '.'); } catch (e) { toast(e.message); }
        });
        acts.append(sc, h('p', { class: 'small muted' }, 'Saving costs adds new items to your catalog too, so you can search and special-order them in the app.'));
      }
    }
    body.append(acts);
  }

  // ---------- Open order at this vendor ----------
  async function orderView(body) {
    const v = look && look.vendor;
    if (!v) return body.append(h('p', { class: 'muted small' }, 'Open a linked vendor site to see its open order.'));
    body.append(h('p', { class: 'muted small' }, 'Loading…'));
    let o; try { o = await rpc('ext_open_order', { p_vendor: v.id }); } catch (e) { body.replaceChildren(h('div', { class: 'err' }, e.message)); return; }
    body.replaceChildren();
    if (!o || !o.lines.length) return body.append(h('div', { class: 'card' }, h('p', null, 'Nothing on ' + v.name + '\'s open order yet.')));
    const mgr = RANK[me.role] >= 3;
    const total = o.lines.reduce((a, l) => a + (l.unit_cost || 0) * l.qty, 0);
    const lines = o.lines.map(l => (l.item_key.startsWith('sku:') ? (l.vendor_sku || l.item_key.slice(4)) : l.item_key) + '\t' + l.qty);
    body.append(h('div', { class: 'card' },
      h('h2', null, o.po_number + ' · ' + o.lines.length + ' item' + (o.lines.length === 1 ? '' : 's') + (mgr && total ? ' · about ' + money(total) : '')),
      h('ul', { class: 'list' }, o.lines.map(l => h('li', null, h('span', { class: 'v' }, l.qty + ' × ' + l.title + (l.customer ? ' (for ' + l.customer + ')' : '')),
        h('span', { class: 'small muted' }, l.item_key.replace(/^sku:/, ''))))),
      h('div', { class: 'row' },
        h('button', { class: 'btn alt', type: 'button', onclick: async () => { await navigator.clipboard.writeText(lines.join('\n')); toast('Copied: one line per item, code then quantity. Paste into the vendor\'s quick order box.'); } }, 'Copy codes and quantities'),
        h('a', { class: 'btn alt', href: APP + '#/orders', target: '_blank', rel: 'noopener', style: 'text-align:center;text-decoration:none' }, 'Open in the app')),
      h('p', { class: 'small muted' }, 'When you place it on ' + v.name + '\'s site, mark it sent in the app (Orders) so receiving can check it in.')));
  }

  // ---------- Business details (owner) ----------
  const BIZ = [['legal_name', 'Legal name'], ['dba', 'Store name (DBA)'], ['entity_type', 'Business type'], ['ein', 'EIN', true], ['seller_permit', 'Seller\'s permit / resale no.', true],
    ['resale_state', 'Resale state'], ['san', 'SAN'], ['duns', 'DUNS'], ['contact_name', 'Contact'], ['contact_title', 'Contact title'], ['email', 'Email'], ['phone', 'Phone'],
    ['website', 'Website'], ['street', 'Street'], ['street2', 'Suite / unit'], ['city', 'City'], ['state', 'State'], ['zip', 'ZIP'], ['country', 'Country'],
    ['year_started', 'Year started'], ['store_type', 'Store type'], ['square_feet', 'Square feet'], ['notes', 'Other notes']];
  const mask = v => String(v).replace(/\d(?=[\d-]{4})/g, '•');

  function bizView(body) {
    if (me.role !== 'owner') return body.append(h('p', { class: 'muted' }, 'Only the owner can use business details. This login (' + me.email + ') is set as ' + me.role + '. If you are the owner, open the app\'s Business details screen: it shows the one-line fix.'));
    const can = tabInfo && !tabInfo.unreadable;
    const fillBtn = h('button', { class: 'btn gold', type: 'button', disabled: !can }, 'Fill this form with my business details');
    const undoBtn = h('button', { class: 'btn alt', type: 'button', disabled: !filled }, 'Undo');
    const res = h('div');
    fillBtn.addEventListener('click', async () => {
      fillBtn.disabled = true;
      try {
        const host = page ? page.host : hostOf(tabInfo.url);
        let p = await rpc('business_profile_get', { p_site: host, p_purpose: 'autofill' });
        if (!p || !Object.keys(p).some(k => p[k])) { toast('Add your business details in the app first (Settings > Business details).'); fillBtn.disabled = false; return; }
        const r = await B.scripting.executeScript({ target: { tabId: tabInfo.id, allFrames: true }, func: StubePage.fillForm, args: [p, {}] });
        p = null; // not kept in memory
        filled = r.map(x => x.result).filter(Boolean);
        const n = filled.reduce((a, x) => a + x.filled.length, 0);
        toast(n ? 'Filled ' + n + ' box' + (n === 1 ? '' : 'es') + '. Check them, then press the site\'s own button.' : 'No boxes on this page matched your details.');
        draw();
      } catch (e) { toast(e.message); fillBtn.disabled = false; }
    });
    undoBtn.addEventListener('click', async () => {
      try { await B.scripting.executeScript({ target: { tabId: tabInfo.id, allFrames: true }, func: StubePage.undoFill }); filled = null; toast('Put back what was there.'); draw(); } catch (e) { toast(e.message); }
    });
    body.append(h('div', { class: 'card' }, h('h2', null, 'Fill a vendor form'),
      h('p', { class: 'small muted' }, 'Fills only empty boxes it recognises, outlines each one in gold, and never presses Submit. Passwords, card, bank and Social Security boxes are never touched. Each fill is logged in the app.'),
      h('div', { class: 'row' }, fillBtn, undoBtn), res));
    if (filled) {
      const got = filled.flatMap(x => x.filled), miss = filled.flatMap(x => x.skipped);
      res.append(got.length ? h('ul', { class: 'list' }, got.map(g => h('li', null, h('span', { class: 'k' }, (BIZ.find(b => b[0] === g.key) || [null, g.key])[1]), h('span', { class: 'v small' }, g.label)))) : h('p', { class: 'small' }, 'Nothing matched on this page.'));
      if (miss.length) res.append(h('p', { class: 'small muted' }, 'Left alone: ' + miss.map(m => m.label + ' (' + m.why + ')').join('; ')));
    }
    // Copy one detail at a time, for boxes the filler did not recognise.
    const list = h('ul', { class: 'list' });
    const show = h('button', { class: 'btn alt', type: 'button' }, 'Show my details to copy');
    show.addEventListener('click', async () => {
      try {
        const p = await rpc('business_profile_get', { p_site: (page && page.host) || 'helper', p_purpose: 'copy' });
        list.replaceChildren(...BIZ.filter(([k]) => p[k] != null && p[k] !== '').map(([k, t, secret]) => {
          const val = String(p[k]); const vs = h('span', { class: 'v' }, secret ? mask(val) : val);
          return h('li', null, h('span', { class: 'k' }, t), vs,
            secret ? h('button', { class: 'link', type: 'button', onclick: e => { vs.textContent = vs.textContent === val ? mask(val) : val; e.target.textContent = vs.textContent === val ? 'Hide' : 'Show'; } }, 'Show') : null,
            h('button', { class: 'link', type: 'button', onclick: async () => { await navigator.clipboard.writeText(val); toast(t + ' copied'); } }, 'Copy'));
        }));
        if (!list.children.length) list.append(h('li', null, 'Nothing saved yet. Add them in the app: Settings > Business details.'));
        show.remove();
      } catch (e) { toast(e.message); }
    });
    body.append(h('div', { class: 'card' }, h('h3', null, 'Copy one at a time'), show, list,
      h('a', { href: APP + '#/bizinfo', target: '_blank', rel: 'noopener', class: 'small' }, 'Change them in the app')));
  }

  // ---------- settings ----------
  async function settingsView() {
    const url = h('input', { type: 'url', value: cfg.url }), key = h('input', { type: 'text', value: cfg.key });
    const site = h('input', { type: 'text', placeholder: 'e.g. lunardistribution.com' });
    const list = h('ul', { class: 'list' }, extraSites.map(s => h('li', null, h('span', { class: 'v' }, s), h('button', { class: 'link', type: 'button', onclick: async () => {
      await B.permissions.remove({ origins: ['https://*.' + s + '/*', 'https://' + s + '/*'] }).catch(() => {});
      extraSites = extraSites.filter(x => x !== s); await B.storage.local.set({ extraSites }); settingsView(); } }, 'Remove'))));
    main.replaceChildren(
      h('div', { class: 'card' }, h('h2', null, 'Other ordering sites'),
        h('p', { class: 'small muted' }, 'The helper can read: ' + KNOWN.map(x => x.replace(/^https:\/\/\*\./, '').replace(/\/\*$/, '')).join(', ') + '. Add another vendor\'s site here. Your browser will ask you to allow it.'),
        h('div', { class: 'row' }, site, h('button', { class: 'btn alt', type: 'button', onclick: () => {
          const s = site.value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
          if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s)) return toast('Type a site like vendorname.com');
          // Must be called straight from the click, or the browser refuses.
          B.permissions.request({ origins: ['https://*.' + s + '/*', 'https://' + s + '/*'] }).then(async ok => {
            if (!ok) return toast('Not allowed');
            extraSites = [...new Set([...extraSites, s])]; await B.storage.local.set({ extraSites }); toast('Added ' + s); settingsView();
          });
        } }, 'Add')), list),
      h('div', { class: 'card' }, h('h2', null, 'On the page'),
        h('label', { class: 'row', style: 'display:flex;color:var(--ink)' }, h('input', { type: 'checkbox', checked: badgesOn, style: 'width:auto;min-height:0', onchange: async e => { badgesOn = e.target.checked; await B.storage.local.set({ badgesOn }); } }),
          'Show my store numbers next to each ISBN on vendor pages')),
      h('div', { class: 'card' }, h('h2', null, 'Store connection'),
        h('p', { class: 'small muted' }, 'Leave as is for your store. These are the public app address and key from app/config.js, never a secret key.'),
        h('label', null, 'Database address', url), h('label', null, 'Public key', key),
        h('div', { class: 'row' }, h('button', { class: 'btn alt', type: 'button', onclick: async () => {
          cfg = { url: url.value.trim().replace(/\/$/, ''), key: key.value.trim() }; await B.storage.local.set({ cfg }); await signOut(); } }, 'Save and sign in again'),
          h('button', { class: 'btn alt', type: 'button', onclick: async () => { cfg = { ...DEFAULT }; await B.storage.local.set({ cfg }); await signOut(); } }, 'Reset'))),
      h('div', { class: 'card' }, h('p', { class: 'small' }, sess ? 'Signed in as ' + me.email : 'Not signed in'),
        h('div', { class: 'row' }, sess ? h('button', { class: 'btn alt', type: 'button', onclick: signOut }, 'Sign out') : null,
          h('button', { class: 'btn', type: 'button', onclick: () => render() }, 'Back'))));
  }

  // ---------- wiring ----------
  $('gear').addEventListener('click', settingsView);
  $('refresh').addEventListener('click', async () => { page = null; filled = null; render(); });
  // Read the page again only when you switch tabs or the address changes (not on every focus change), so Undo keeps working.
  let t; const again = () => { clearTimeout(t); t = setTimeout(async () => {
    if (!sess || !me.role) return;
    const now = await activeTab().catch(() => null);
    if (now && tabInfo && now.id === tabInfo.id && now.url === tabInfo.url) return;
    page = null; filled = null; render();
  }, 400); };
  B.tabs.onActivated.addListener(again);
  B.tabs.onUpdated.addListener((id, info, tb) => { if (tb.active && (info.status === 'complete' || info.url)) again(); });
  if (B.windows && B.windows.onFocusChanged) B.windows.onFocusChanged.addListener(again);
  loadStore().then(render);
})();
