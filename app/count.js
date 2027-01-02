// Stock count: scan everything you actually have, compare it with Shopify, and make a file Shopify imports
// to set the real counts (items you didn't find go to 0). Works with no Shopify connection at all:
//   1. In Shopify admin, export Products (for barcodes and vendors) and Inventory ("All states" format).
//   2. Load both files here, then scan with a barcode scanner, the phone camera, or by typing.
//   3. Download the corrected inventory file and import it in Shopify (Products > Inventory > Import).
// Shopify's inventory import sets "On hand (new)"; rows left blank stay as they are.
// Each item also gets a supplier and origin here (Faire, Amazon, a publisher...) for reorders.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, download, toCsv, isoDay } = A;
  const say = s => (A.stockWords ? A.stockWords(s) : s); // k11: items, not books and copies, outside a bookstore
  const S = () => A.state();
  const MGR = ['lead', 'manager', 'owner'];

  // ---------- CSV reading (handles quotes, commas and line breaks inside quotes) ----------
  function parseCsv(text) {
    const rows = [];
    let row = [],
      cell = '',
      q = false;
    text = text.replace(/^\ufeff/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') {
          if (text[i + 1] === '"') {
            cell += '"';
            i++;
          } else q = false;
        } else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') {
        row.push(cell);
        cell = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length) {
      row.push(cell);
      rows.push(row);
    }
    const hdr = (rows.shift() || []).map(x => x.trim());
    return { hdr, rows: rows.filter(r => r.some(x => x.trim() !== '')) };
  }
  const col = (hdr, ...names) => {
    for (const n of names) {
      const i = hdr.findIndex(x => x.toLowerCase() === n.toLowerCase());
      if (i >= 0) return i;
    }
    return -1;
  };
  const norm = s =>
    String(s || '')
      .trim()
      .replace(/^'/, '')
      .replace(/^(gtin|upc|ean|isbn):/i, '')
      .replace(/[\s-]/g, '')
      .toUpperCase();
  const keyOf = (handle, sku) => handle + '|' + (sku || '');

  // ---------- storage ----------
  // The Shopify catalog can be tens of thousands of rows (megabytes), too big for the app's main saved state,
  // so it lives in this browser's IndexedDB. Scans are small and stay in the main state as raw codes.
  // Phones that only scan don't need the catalog at all: their scans are merged on the device that has it.
  const IDB = {
    db: null,
    open() {
      return (
        this.db ||
        (this.db = new Promise((ok, no) => {
          try {
            const r = indexedDB.open('shop-steady-count', 1);
            r.onupgradeneeded = () => r.result.createObjectStore('kv');
            r.onsuccess = () => ok(r.result);
            r.onerror = () => no(r.error);
          } catch (e) {
            no(e);
          }
        }))
      );
    },
    async get(k) {
      const db = await this.open();
      return new Promise((ok, no) => {
        const q = db.transaction('kv').objectStore('kv').get(k);
        q.onsuccess = () => ok(q.result);
        q.onerror = () => no(q.error);
      });
    },
    async set(k, v) {
      const db = await this.open();
      return new Promise((ok, no) => {
        const t = db.transaction('kv', 'readwrite');
        t.objectStore('kv').put(v, k);
        t.oncomplete = () => ok();
        t.onerror = () => no(t.error);
      });
    },
  };
  let CAT = null; // {items:{key:{handle,sku,t,vendor,onhand}}, codes:{code:key}, inv:{hdr,rows}|null, location}
  const emptyCat = () => ({ items: {}, codes: {}, inv: null, location: '' });
  async function loadCat() {
    if (own()) return (ownCat(), CAT);
    if (CAT && !CAT.own) return CAT;
    try {
      CAT = (await IDB.get('catalog')) || emptyCat();
    } catch (e) {
      CAT = emptyCat();
    }
    const s = S();
    if (s.count && s.count.items) {
      // move an older, smaller catalog out of the main state
      Object.assign(CAT.items, s.count.items);
      Object.assign(CAT.codes, s.count.codes || {});
      if (s.count.inv) CAT.inv = s.count.inv;
      if (s.count.location) CAT.location = s.count.location;
      const old = s.count;
      s.count = { raw: {}, zeroMissing: false, src: old.src || {}, merged: [] };
      Object.entries(old.counts || {}).forEach(([k, n]) => {
        const it = CAT.items[k],
          code = (it && (it.codes || [])[0]) || (it && it.sku);
        if (code) s.count.raw[norm(code)] = n;
      });
      Object.entries(old.unknown || {}).forEach(([code, n]) => (s.count.raw[code] = (s.count.raw[code] || 0) + n));
      A.save();
      saveCat();
    }
    return CAT;
  }
  // Round 2 (k09, k10): with no Shopify the count had nothing to compare with. The app's own stock list stands in.
  const own = () => !!(A.ownStock && A.ownStock());
  const ownItems = () => (A.state().inv || {})[S().site] || [];
  function ownCat() {
    CAT = Object.assign(emptyCat(), { own: true });
    ownItems().forEach((it, i) => {
      if (!it || it.src === 'used') return;
      const k = it.sku || it.isbn || it.barcode || 'n' + i;
      CAT.items[k] = { sku: it.sku || '', t: it.t, vendor: '', onhand: Math.max(0, +it.have || 0), it };
      [it.sku, it.isbn, it.barcode].filter(Boolean).forEach(x => (CAT.codes[norm(x)] = k));
    });
  }
  // Security (Jan 1 2027): the store manager or the owner only (a lead's count waits), and every update is kept: who,
  // when, and the old and new count of each item (S().scans.stockLog, the newest 20; "Start a new count" leaves it).
  const canOwn = () => ['manager', 'owner'].includes(S().tier) && !(A.lowLogin && A.lowLogin());
  const stockLog = () => ((S().scans || {}).stockLog || []).filter(x => x.site === S().site);
  function logEl() {
    const L = canOwn() ? stockLog() : [];
    return L.length
      ? h(
          'details',
          { class: 'small stocklog' },
          h('summary', null, 'Past stock updates: ' + L.length),
          L.map(x =>
            h(
              'details',
              null,
              h(
                'summary',
                null,
                A.fmtDate(x.at.slice(0, 10)) +
                  ', ' +
                  A.fmtTime(x.at) +
                  ' · ' +
                  x.by +
                  ' · ' +
                  x.was.length +
                  (x.was.length === 1 ? ' count' : ' counts') +
                  (x.zero ? ' · what nobody counted was set to 0' : '') +
                  (x.undone ? ' · undone' : ''),
              ),
              h(
                'ul',
                null,
                x.was.map(w => h('li', null, w[0] + ': ' + (w[1] == null ? 'no count' : w[1]) + ' → ' + w[2])),
              ),
            ),
          ),
        )
      : null;
  }
  function ownUpdate(zero) {
    if (!canOwn()) return toast('A store manager or the owner updates the stock list.');
    const { counts } = resolve(),
      ch = Object.entries(CAT.items).filter(([k, x]) => (counts[k] || zero) && (counts[k] || 0) !== x.onhand),
      was = ch.map(([, x]) => [x.it, x.it.have]);
    if (!ch.length) return toast('Nothing to change.');
    if (zero && !confirm('Items nobody counted will be set to 0. Is the whole store counted?')) return;
    const sc = SC(),
      entry = {
        id: A.uid(),
        site: S().site,
        at: new Date().toISOString(),
        by: A.me(),
        was: ch.map(([k, x]) => [String(x.it.t || k), x.it.have == null ? null : x.it.have, counts[k] || 0]),
      };
    if (zero) entry.zero = true;
    sc.stockLog = [entry].concat(sc.stockLog || []).slice(0, 20);
    ch.forEach(([k, x]) => (x.it.have = counts[k] || 0));
    A.save();
    A.route();
    A.undoToast(ch.length + (ch.length === 1 ? ' count' : ' counts') + ' updated on your stock list', () => {
      was.forEach(([it, n]) => (it.have = n));
      const e = (SC().stockLog || []).find(x => x.id === entry.id);
      if (e) e.undone = new Date().toISOString();
      A.save();
      A.route();
    });
  }
  const saveCat = () =>
    IDB.set('catalog', CAT).catch(() =>
      toast('This browser could not save the Shopify files. They work until you close the page.'),
    );

  function C() {
    const s = S();
    s.count = s.count || { raw: {}, zeroMissing: false, src: {}, merged: [] };
    const c = s.count;
    c.raw = c.raw || {};
    c.merged = c.merged || [];
    c.src = c.src || {};
    return c;
  }
  // ---------- shared count (signed in): every device's tally lands in one place ----------
  // S().scans = {round, devices:{deviceId:{who, area, raw:{code:n}, at}}}. Each device writes only its own entry,
  // so phones never overwrite each other; the totals are the sum. "Start a new count" begins a new round everywhere.
  const shared = () => !A.demo && !!A.sb;
  const DEV = (() => {
    try {
      let d = localStorage.getItem('shop-steady-dev');
      if (!d) {
        d = Math.random().toString(36).slice(2, 10);
        localStorage.setItem('shop-steady-dev', d);
      }
      return d;
    } catch (e) {
      return 'dev';
    }
  })();
  function SC() {
    const s = S();
    s.scans = s.scans || { round: '', devices: {} };
    s.scans.devices = s.scans.devices || {};
    return s.scans;
  }
  function syncRound() {
    const c = C(),
      sc = SC();
    if (shared() && (c.round || '') !== (sc.round || '')) {
      c.raw = {};
      c.merged = [];
      c.last = null;
      c.done = [];
      c.round = sc.round || '';
      delete sc.devices[DEV];
    }
  }
  function publish() {
    if (!shared()) return;
    const c = C(),
      sc = SC();
    sc.devices[DEV] = {
      who: A.me(),
      area: c.area || '',
      raw: Object.assign({}, c.raw),
      done: (c.done || []).slice(),
      at: new Date().toISOString(),
    };
  }
  function allRaw() {
    if (!shared()) return C().raw;
    const tot = {};
    Object.values(SC().devices).forEach(d =>
      Object.entries(d.raw || {}).forEach(([k, n]) => (tot[k] = (tot[k] || 0) + n)),
    );
    return tot;
  }
  // counts per Shopify product, from raw scanned codes ("KEY:" means picked by name, for items with no barcode)
  function resolve() {
    const counts = {},
      unknown = {};
    Object.entries(allRaw()).forEach(([code, n]) => {
      const k = code.startsWith('KEY:') ? code.slice(4) : CAT && CAT.codes[code];
      if (k) counts[k] = (counts[k] || 0) + n;
      else unknown[code] = n;
    });
    return { counts, unknown };
  }

  // Products export: one row per variant. Columns: Handle (or URL handle), Title, Vendor, Variant SKU (or SKU), Variant Barcodes (or Barcodes).
  // Big stores get the export split into several files; load them all.
  function loadProducts(text) {
    const { hdr, rows } = parseCsv(text);
    const iH = col(hdr, 'URL handle', 'Handle'),
      iT = col(hdr, 'Title'),
      iV = col(hdr, 'Vendor'),
      iS = col(hdr, 'Variant SKU', 'SKU'),
      iB = col(hdr, 'Variant Barcodes', 'Barcodes', 'Variant Barcode', 'Barcode');
    if (iH < 0) return 'That does not look like a Shopify products export (no handle column).';
    let n = 0;
    const lastTitle = {},
      lastVendor = {};
    rows.forEach(r => {
      const handle = r[iH];
      if (!handle) return;
      if (iT >= 0 && r[iT]) lastTitle[handle] = r[iT];
      if (iV >= 0 && r[iV]) lastVendor[handle] = r[iV];
      const sku = iS >= 0 ? String(r[iS]).trim().replace(/^'/, '') : '',
        codes = [sku]
          .concat(iB >= 0 ? String(r[iB] || '').split(/[;,]/) : [])
          .map(norm)
          .filter(Boolean);
      if (!codes.length && !(iT >= 0 && r[iT])) return; // image-only rows
      const k = keyOf(handle, sku),
        it = (CAT.items[k] = CAT.items[k] || { handle, sku });
      it.t = lastTitle[handle] || it.t || handle;
      it.vendor = lastVendor[handle] || it.vendor || '';
      codes.forEach(code => (CAT.codes[code] = k));
      n++;
    });
    return n ? null : 'No products found in that file.';
  }
  // Inventory export, "All states" format: Handle, Title, Option..., SKU, ..., Location, ..., On hand (current), On hand (new).
  function loadInventory(text) {
    const { hdr, rows } = parseCsv(text);
    const iH = col(hdr, 'Handle'),
      iS = col(hdr, 'SKU'),
      iL = col(hdr, 'Location'),
      iOn = col(hdr, 'On hand (current)'),
      iNew = col(hdr, 'On hand (new)'),
      iT = col(hdr, 'Title');
    if (iH < 0 || iL < 0 || iOn < 0 || iNew < 0)
      return 'Use Shopify\'s inventory export in the "All states" format (it has On hand (current) and On hand (new) columns).';
    CAT.inv = { hdr, rows };
    const locs = [...new Set(rows.map(r => r[iL]).filter(Boolean))];
    if (!locs.includes(CAT.location)) CAT.location = locs[0] || '';
    rows.forEach(r => {
      const sku = iS >= 0 ? r[iS] : '',
        k = keyOf(r[iH], sku);
      CAT.items[k] = CAT.items[k] || { handle: r[iH], sku, t: r[iT] || r[iH], vendor: '' };
      if (sku) CAT.codes[norm(sku)] = CAT.codes[norm(sku)] || k;
    });
    setOnhand();
    return null;
  }
  function setOnhand() {
    // current Shopify counts for the chosen location
    if (!CAT.inv) return;
    const { hdr, rows } = CAT.inv,
      iH = col(hdr, 'Handle'),
      iS = col(hdr, 'SKU'),
      iL = col(hdr, 'Location'),
      iOn = col(hdr, 'On hand (current)');
    Object.values(CAT.items).forEach(it => delete it.onhand);
    rows.forEach(r => {
      if (r[iL] !== CAT.location) return;
      const it = CAT.items[keyOf(r[iH], iS >= 0 ? r[iS] : '')];
      if (it) it.onhand = parseInt(r[iOn], 10) || 0;
    });
  }

  // ---------- scanning ----------
  let ctx; // short beep and buzz so counters can keep their eyes on the shelf
  function feedback(ok) {
    try {
      navigator.vibrate && navigator.vibrate(ok ? 30 : [60, 40, 60]);
    } catch (e) {}
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(),
        g = ctx.createGain();
      o.frequency.value = ok ? 1200 : 300;
      g.gain.value = 0.08;
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + (ok ? 0.06 : 0.25));
    } catch (e) {}
  }
  function scan(raw) {
    const code = norm(raw);
    if (!code) return;
    const c = C();
    c.raw[code] = (c.raw[code] || 0) + 1;
    c.last = { code, at: Date.now() };
    c.n = (c.n || 0) + 1;
    publish();
    A.timing && A.timing.unit(1);
    A.save();
    const known = !CAT || !Object.keys(CAT.codes).length ? null : !!CAT.codes[code];
    feedback(known !== false);
    return known;
  }

  function pick(key) {
    const c = C(),
      code = 'KEY:' + key;
    c.raw[code] = (c.raw[code] || 0) + 1;
    c.last = { code, at: Date.now() };
    publish();
    A.timing && A.timing.unit(1);
    A.save();
    feedback(true);
  }

  // The product list is shared through the database too, so phones can look up items with no barcode by name.
  async function shareCat() {
    if (!shared() || !CAT) return;
    const items = Object.entries(CAT.items).map(([k, it]) => [k, it.t, it.vendor || '']);
    const { data: row } = await A.sb.from('app_docs').select('version').eq('key', 'catalog').maybeSingle();
    const { error } = await A.sb.rpc('save_doc', {
      p_key: 'catalog',
      p_data: { items, codes: CAT.codes, at: new Date().toISOString() },
      p_base: row ? row.version : 0,
    });
    if (error) toast('The product list could not be shared with the other phones: ' + error.message);
  }
  async function fetchCat() {
    if (CAT.own || !shared() || Object.keys(CAT.items).length) return false;
    const { data: row } = await A.sb.from('app_docs').select('data').eq('key', 'catalog').maybeSingle();
    if (!row || !row.data || !row.data.items) return false;
    row.data.items.forEach(([k, t, vendor]) => {
      const [handle, sku] = k.split('|');
      CAT.items[k] = { handle, sku, t, vendor };
    });
    Object.assign(CAT.codes, row.data.codes || {});
    await saveCat();
    return true;
  }

  // ---------- several phones at once ----------
  // Each phone scans its own section, then taps "Send my scans" (a small CSV). The device with the Shopify files
  // adds every phone's file. Each file carries an id, so adding the same file twice is caught.
  function myScansCsv() {
    const c = C();
    c.dev = c.dev || Math.random().toString(36).slice(2, 8);
    const id = c.dev + '-' + Date.now(),
      who = A.me() + (c.area ? ' · ' + c.area : '');
    return (
      '# shop-steady-scans,' +
      id +
      ',' +
      who.replace(/[,\n]/g, ' ') +
      '\r\nBarcode,Copies\r\n' +
      Object.entries(c.raw)
        .map(([k, n]) => k + ',' + n)
        .join('\r\n') +
      '\r\n'
    );
  }
  function addScans(text, name) {
    const lines = text.replace(/^\ufeff/, '').split(/\r?\n/),
      c = C();
    const m = /^# shop-steady-scans,([^,]+),?(.*)$/.exec(lines[0] || '');
    if (!m) return "That isn't a scans file from this app.";
    if (c.merged.some(x => x.id === m[1])) return 'Those scans were already added.';
    let n = 0;
    lines.slice(2).forEach(l => {
      const [code, k] = l.split(',');
      const v = parseInt(k, 10);
      if (code && v > 0) {
        c.raw[code] = (c.raw[code] || 0) + v;
        n += v;
      }
    });
    c.merged.push({ id: m[1], who: m[2] || name, n, at: new Date().toISOString() });
    publish();
    A.save();
    return null;
  }

  function exportInventory() {
    if (!CAT || !CAT.inv) return toast('Load the Shopify inventory export first');
    const { counts } = resolve(),
      c = C();
    // A few scans against a full store wrote thousands of zeros (stress test, Dec 24): say how many before it happens.
    if (c.zeroMissing) {
      const h0 = CAT.inv.hdr,
        n = CAT.inv.rows.filter(
          r =>
            r[col(h0, 'Location')] === CAT.location &&
            counts[keyOf(r[col(h0, 'Handle')], col(h0, 'SKU') >= 0 ? r[col(h0, 'SKU')] : '')] == null,
        ).length;
      if (
        n &&
        !confirm(n.toLocaleString() + ' items nobody scanned will be set to 0 in Shopify. Is the whole store counted?')
      )
        return;
    }
    const { hdr, rows } = CAT.inv,
      iH = col(hdr, 'Handle'),
      iS = col(hdr, 'SKU'),
      iL = col(hdr, 'Location'),
      iNew = col(hdr, 'On hand (new)');
    const out = rows.map(r => {
      r = r.slice();
      while (r.length < hdr.length) r.push('');
      if (r[iL] === CAT.location) {
        const n = counts[keyOf(r[iH], iS >= 0 ? r[iS] : '')];
        r[iNew] = n != null ? String(n) : c.zeroMissing ? '0' : '';
      } else r[iNew] = '';
      return r;
    });
    // Shopify reads this file as-is, so cells are written plainly (no spreadsheet-formula guard on numbers or handles).
    const esc = s => {
      s = String(s == null ? '' : s);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    download(
      'shopify-inventory-counted-' + isoDay(new Date()) + '.csv',
      'text/csv',
      [hdr, ...out].map(r => r.map(esc).join(',')).join('\r\n') + '\r\n',
    );
  }

  // Camera scanning lives in scan.js (A.scanner), shared with every screen.

  const SOURCES = [
    'Publisher (direct)',
    'Faire',
    'Amazon',
    'Distributor',
    'Local maker or consignor',
    'Used buyback',
    'Other',
  ];

  function count(v) {
    v.append(
      head(
        'Stock · ' + A.site().name,
        own() ? 'Stock count' : 'Count and sync with Shopify',
        own()
          ? 'Count what you actually have, on as many phones as you like, then put the real numbers on your stock list.'
          : "Scan what you actually have, on as many phones as you like, then send Shopify the real numbers. Anything you don't find can be set to 0.",
      ),
    );
    const wait = h('p', { class: 'muted' }, 'Loading…');
    v.append(wait);
    loadCat()
      .then(() => fetchCat().catch(() => false))
      .then(() => {
        wait.remove();
        syncRound();
        render(v);
      });
  }
  function render(v) {
    const c = C(),
      isMgr = MGR.includes(S().tier),
      nItems = Object.keys(CAT.items).length;
    // step 1: files
    const pf = h('input', {
        type: 'file',
        multiple: true,
        accept: '.csv,text/csv',
        'aria-label': 'Shopify products export',
      }),
      inf = h('input', { type: 'file', accept: '.csv,text/csv', 'aria-label': 'Shopify inventory export' });
    const read = (inp, fn) =>
      inp.addEventListener('change', async () => {
        const fs = [...inp.files];
        if (!fs.length) return;
        toast('Reading… big files take a few seconds');
        let err = null;
        for (const f of fs) {
          err = fn(await f.text()) || err;
        }
        await saveCat();
        toast(err || 'Loaded ' + fs.map(f => f.name).join(', '));
        shareCat().catch(() => {});
        A.route();
      });
    read(pf, loadProducts);
    read(inf, loadInventory);
    if (CAT.own && !nItems)
      v.append(
        h(
          'div',
          { class: 'card' },
          h('p', null, 'Your stock list is empty, so there is nothing to compare a count with yet.'),
          h(
            'a',
            { class: 'btn', href: '#/inventory/add' },
            A.site().type === 'games' ? 'Add a game or item' : 'Add an item',
          ),
        ),
      );
    if (isMgr && !CAT.own)
      v.append(
        h(
          'details',
          { class: 'card', open: !nItems || !CAT.inv },
          h(
            'summary',
            null,
            h('b', null, '1. Load your Shopify files'),
            nItems
              ? ' · ' + nItems.toLocaleString() + ' products' + (CAT.inv ? ', counts for ' + CAT.location : '')
              : '',
          ),
          h(
            'p',
            { class: 'small muted' },
            'Only the device that makes the final Shopify file needs these. Phones that only scan can skip this step.',
          ),
          h(
            'ol',
            { class: 'small' },
            h(
              'li',
              null,
              'Shopify admin > Products > Export > All products, CSV for Excel or Numbers. Big stores get several files: load them all.',
            ),
            h('li', null, 'Shopify admin > Products > Inventory > Export > All states.'),
          ),
          h('label', { class: 'f' }, 'Products export files (barcodes and vendors)', pf),
          h('label', { class: 'f' }, 'Inventory export (current counts)', inf),
          CAT.inv
            ? h(
                'label',
                { class: 'f' },
                'Location being counted',
                h(
                  'select',
                  {
                    onchange: async e => {
                      CAT.location = e.target.value;
                      setOnhand();
                      await saveCat();
                      A.route();
                    },
                  },
                  [...new Set(CAT.inv.rows.map(r => r[col(CAT.inv.hdr, 'Location')]).filter(Boolean))].map(l =>
                    h('option', { value: l, selected: l === CAT.location }, l),
                  ),
                ),
              )
            : null,
        ),
      );
    // step 1b: scan-in day. The whole-store count doubles as a new person's tour of the store:
    // they pick the next section, read what the manager wrote about it, scan it shelf by shelf, then say one thing they noticed.
    scanDay(v, c, isMgr);
    // step 2: scan
    // a paired scanner counts here even when the box doesn't have focus; the camera button uses scan.js
    const scanF = A.scanner.field(code => doScan(code), {
        placeholder: say('Scan or type a barcode, ISBN or SKU, then Enter'),
        inputmode: 'text',
      }),
      inp = scanF.input,
      camBox = scanF.box;
    const title = code => {
      const k = code.startsWith('KEY:') ? code.slice(4) : CAT.codes[code],
        it = k && CAT.items[k];
      return it ? it.t : null;
    };
    const lastLine = () => {
      const l = c.last;
      if (!l) return 'Ready to scan.';
      const t = title(l.code);
      if (t) return '✓ ' + t + ' · ' + c.raw[l.code] + ' scanned';
      return nItems
        ? '⚠ ' +
            l.code +
            (CAT.own
              ? ' is not on your stock list. Set it aside to add later.'
              : ' is not in Shopify. Set it aside to add later.')
        : '✓ ' + l.code + ' · ' + c.raw[l.code] + ' scanned';
    };
    const status = h('p', { class: 'msg big', 'aria-live': 'polite' }, lastLine());
    const summaryText = () => {
      const mine = Object.values(c.raw).reduce((a, b) => a + b, 0),
        all = Object.values(allRaw()).reduce((a, b) => a + b, 0),
        nd = shared() ? Object.keys(SC().devices).length : 0;
      return shared()
        ? 'You: ' +
            mine.toLocaleString() +
            ' · everyone: ' +
            all.toLocaleString() +
            ' items scanned on ' +
            nd +
            ' device' +
            (nd === 1 ? '' : 's')
        : mine.toLocaleString() +
            ' items scanned · ' +
            Object.keys(c.raw).length.toLocaleString() +
            ' different codes' +
            (c.merged.length
              ? ' · includes ' + c.merged.length + ' other device' + (c.merged.length > 1 ? 's' : '')
              : '');
    };
    const totals = h('p', { class: 'small muted' }, summaryText());
    const doScan = raw => {
      const known = scan(raw);
      status.textContent = lastLine();
      status.className = 'msg big' + (known === false ? ' err' : '');
      totals.textContent = summaryText();
    };
    const area = h('input', {
      type: 'text',
      maxlength: '40',
      value: c.area || '',
      placeholder: 'e.g. ' + (A.words().isBook ? 'Manga wall' : kindSections()[0][0]) + ', back room shelf 3',
      'aria-label': 'Section you are scanning',
      onchange: e => {
        c.area = e.target.value.trim();
        A.save();
      },
    });
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, '2. Scan'),
        h(
          'p',
          { class: 'small muted' },
          say(
            'Fastest: a Bluetooth or USB barcode scanner (about $30 to $60) types into this box by itself. Scan every copy once. The count saves as you go.',
          ),
        ),
        h('label', { class: 'f' }, 'Section you are scanning (optional)', area),
        inp,
        status,
        totals,
        h(
          'div',
          { class: 'row' },
          scanF.cam,
          h(
            'button',
            {
              class: 'btn quiet sm',
              type: 'button',
              onclick: () => {
                const l = c.last;
                if (!l || !c.raw[l.code]) return toast('Nothing to undo');
                c.raw[l.code]--;
                if (c.raw[l.code] <= 0) delete c.raw[l.code];
                c.last = null;
                publish();
                A.save();
                A.route();
              },
            },
            'Undo last scan',
          ),
        ),
        camBox,
      ),
    );
    const carried = A.scanner.take();
    if (carried) doScan(carried); // "Count it" from a scan on another screen
    // items with no barcode (food, pens, statues...): find by name and tap +1 per item
    const q = h('input', {
      type: 'search',
      autocomplete: 'off',
      placeholder: nItems
        ? 'Type part of the name, e.g. mug, fig jam, pen'
        : CAT.own
          ? 'Your stock list is empty'
          : 'Load the Shopify files first',
      'aria-label': 'Find an item by name',
      disabled: !nItems,
    });
    const hits = h('div', { class: 'list' });
    q.addEventListener('input', () => {
      const t = q.value.trim().toLowerCase();
      if (t.length < 2) return hits.replaceChildren();
      const words = t.split(/\s+/),
        found = [];
      for (const [k, it] of Object.entries(CAT.items)) {
        const name = (it.t + ' ' + (it.vendor || '')).toLowerCase();
        if (words.every(w => name.includes(w))) {
          found.push([k, it]);
          if (found.length >= 12) break;
        }
      }
      hits.replaceChildren(
        ...(found.length
          ? found.map(([k, it]) => {
              const n = () => c.raw['KEY:' + k] || 0,
                lab = h('span', { class: 'small muted' }, n() ? n() + ' counted here' : '');
              return h(
                'div',
                { class: 'item' },
                h('b', null, it.t),
                it.vendor ? h('span', { class: 'small muted' }, it.vendor) : null,
                lab,
                h(
                  'div',
                  { class: 'row' },
                  h(
                    'button',
                    {
                      class: 'btn sm',
                      type: 'button',
                      onclick: () => {
                        pick(k);
                        lab.textContent = n() + ' counted here';
                        status.textContent = lastLine();
                        totals.textContent = summaryText();
                      },
                    },
                    '+1',
                  ),
                  h(
                    'button',
                    {
                      class: 'btn quiet sm',
                      type: 'button',
                      onclick: () => {
                        const kk = 'KEY:' + k;
                        if (!c.raw[kk]) return;
                        c.raw[kk]--;
                        if (!c.raw[kk]) delete c.raw[kk];
                        publish();
                        A.save();
                        lab.textContent = n() ? n() + ' counted here' : '';
                        totals.textContent = summaryText();
                      },
                    },
                    '−1',
                  ),
                ),
              );
            })
          : [
              h(
                'p',
                { class: 'small muted' },
                CAT.own
                  ? 'Nothing matches. Set it aside. '
                  : 'Nothing matches. Set it aside and add it in Shopify later.',
                CAT.own && isMgr ? h('a', { href: '#/inventory/add' }, 'Add it to your stock list ›') : null,
              ),
            ]),
      );
    });
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'No barcode? Find it by name'),
        h(
          'p',
          { class: 'small muted' },
          CAT.own
            ? 'For anything without a code. Tap +1 for each one you count.'
            : "For food, pens, statues, cards and anything else without a code. Tap +1 for each one you count. Tip: Shopify's Multi Barcode Labels app can print labels so next time they scan.",
        ),
        q,
        hits,
      ),
    );
    setTimeout(() => inp.focus(), 50);
    // step 2b: more phones
    const sf = h('input', {
      type: 'file',
      multiple: true,
      accept: '.csv,text/csv',
      'aria-label': 'Scans from other devices',
    });
    sf.addEventListener('change', async () => {
      const msgs = [];
      for (const f of sf.files) {
        const e = addScans(await f.text(), f.name);
        msgs.push(e ? f.name + ': ' + e : 'Added ' + f.name);
      }
      toast(msgs.join(' · '));
      A.route();
    });
    const sendScans = async () => {
      const text = myScansCsv(),
        name =
          'scans-' +
          (c.area || A.tier().name).replace(/[^\w-]+/g, '-').toLowerCase() +
          '-' +
          isoDay(new Date()) +
          '.csv';
      try {
        const file = new File([text], name, { type: 'text/csv' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: 'Stock count scans' });
          return;
        }
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
      download(name, 'text/csv', text);
    };
    const devs = shared()
      ? Object.entries(SC().devices).sort((a, b) => String(b[1].at).localeCompare(String(a[1].at)))
      : [];
    if (shared())
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Everyone counting now'),
          h(
            'p',
            { class: 'small muted' },
            "Each signed-in phone's scans arrive here by themselves within about 30 seconds. Nothing to send.",
          ),
          devs.length
            ? h(
                'ul',
                { class: 'small' },
                devs.map(([id, d]) =>
                  h(
                    'li',
                    null,
                    (d.who || 'Someone') +
                      (d.area ? ' · ' + d.area : '') +
                      ' · ' +
                      Object.values(d.raw || {})
                        .reduce((a, b) => a + b, 0)
                        .toLocaleString() +
                      ' items · ' +
                      A.fmtTime(d.at) +
                      (id === DEV ? ' (this device)' : ''),
                  ),
                ),
              )
            : h('p', { class: 'muted' }, 'No scans yet.'),
        ),
      );
    v.append(
      h(
        'details',
        { class: 'card', open: !shared() },
        h(
          'summary',
          null,
          h('b', null, shared() ? 'No internet? Send scans as a file' : 'Counting with several phones'),
        ),
        h(
          'ol',
          { class: 'small' },
          h(
            'li',
            null,
            'Each person opens this page on their phone, types their section, and scans.' +
              (CAT.own ? '' : ' No Shopify files needed on the phones.'),
          ),
          h(
            'li',
            null,
            'When a section is done, they tap Send my scans and text, email or AirDrop the file to the person running the count.',
          ),
          h('li', null, "On the main device, add each file below. The same file can't be added twice."),
        ),
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn ghost sm', type: 'button', onclick: sendScans }, 'Send my scans'),
        ),
        isMgr ? h('label', { class: 'f' }, 'Add scans from other phones', sf) : null,
        c.merged.length
          ? h(
              'ul',
              { class: 'small' },
              c.merged.map(x =>
                h('li', null, x.who + ' · ' + x.n.toLocaleString() + say(' copies · ') + A.fmtTime(x.at)),
              ),
            )
          : null,
      ),
    );
    // step 3: review and export
    const { counts, unknown } = resolve(),
      counted = Object.keys(counts).length;
    const items = Object.entries(CAT.items);
    const diffs = items.filter(([k, it]) => it.onhand != null && (counts[k] || 0) !== it.onhand);
    const missing = items.filter(([k, it]) => (it.onhand || 0) > 0 && !counts[k]);
    const tb = h('tbody');
    diffs
      .slice(0, 200)
      .forEach(([k, it]) =>
        tb.append(
          h(
            'tr',
            null,
            h('td', null, it.t, h('div', { class: 'small muted' }, it.sku || '')),
            h('td', null, String(it.onhand)),
            h('td', null, String(counts[k] || 0)),
            h(
              'td',
              null,
              (counts[k] || 0) > it.onhand
                ? h('span', { class: 'chip calm' }, '+' + ((counts[k] || 0) - it.onhand))
                : h('span', { class: 'chip amber' }, String((counts[k] || 0) - it.onhand)),
            ),
          ),
        ),
      );
    if (isMgr && CAT.own) v.append(ownReview(counts, unknown, tb, diffs, missing, counted));
    if (isMgr && !CAT.own)
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, '3. Check the differences and update Shopify'),
          CAT.inv
            ? h(
                'p',
                null,
                diffs.length.toLocaleString() +
                  ' products differ from Shopify. ' +
                  missing.length.toLocaleString() +
                  ' that Shopify says you have were not scanned.' +
                  (diffs.length > 200 ? ' Showing the first 200.' : ''),
              )
            : h('p', { class: 'muted' }, 'Load the inventory export to compare.'),
          diffs.length
            ? h(
                'div',
                { class: 'tablewrap', tabindex: '0', role: 'region', 'aria-label': 'Differences' },
                h(
                  'table',
                  { class: 't' },
                  h(
                    'thead',
                    null,
                    h(
                      'tr',
                      null,
                      h('th', null, 'Product'),
                      h('th', null, 'Shopify'),
                      h('th', null, 'Counted'),
                      h('th', null, 'Change'),
                    ),
                  ),
                  tb,
                ),
              )
            : null,
          h(
            'label',
            { class: 'checkrow' },
            h('input', {
              type: 'checkbox',
              checked: c.zeroMissing,
              onchange: e => {
                c.zeroMissing = e.target.checked;
                A.save();
              },
            }),
            'Set anything nobody scanned to 0 at this location',
          ),
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              { class: 'btn', type: 'button', disabled: !CAT.inv || !counted, onclick: exportInventory },
              'Download file for Shopify',
            ),
            !CAT.inv
              ? h('span', { class: 'small muted' }, 'Needs the Shopify inventory file from step 1.')
              : !counted
                ? h('span', { class: 'small muted' }, 'Scan or count something first.')
                : null,
            Object.keys(unknown).length
              ? h(
                  'button',
                  {
                    class: 'btn ghost sm',
                    type: 'button',
                    onclick: () =>
                      download(
                        'not-in-shopify-' + isoDay(new Date()) + '.csv',
                        'text/csv',
                        toCsv([['Barcode or code', 'Copies found'], ...Object.entries(unknown)]),
                      ),
                  },
                  'Download ' + Object.keys(unknown).length + ' unknown codes',
                )
              : null,
          ),
          h(
            'p',
            { class: 'small muted' },
            "Then in Shopify: Products > Inventory > Import, choose this file, review, and confirm. Only the location above changes. Add every phone's scans first, and avoid selling during the count, or recount what sold.",
          ),
          h(
            'button',
            {
              class: 'btn quiet sm',
              type: 'button',
              onclick: newCount,
            },
            'Start a new count (clears scans)',
          ),
        ),
      );
    // step 4: where each product comes from
    const vendors = [...new Set(items.map(([, it]) => it.vendor).filter(Boolean))].sort();
    if (vendors.length && isMgr && !CAT.own) {
      const per = {};
      items.forEach(([, it]) => {
        if (it.vendor) per[it.vendor] = (per[it.vendor] || 0) + 1;
      });
      v.append(
        h(
          'details',
          { class: 'card' },
          h('summary', null, h('b', null, '4. Where you buy from')),
          h(
            'p',
            { class: 'small muted' },
            'Tell the app how you order from each Shopify vendor. Reorder lists group by this.',
          ),
          vendors.slice(0, 80).map(ven =>
            h(
              'label',
              { class: 'f' },
              ven + ' (' + per[ven] + ' products)',
              h(
                'select',
                {
                  onchange: e => {
                    c.src[ven] = e.target.value;
                    A.save();
                  },
                },
                h('option', { value: '' }, 'How do you order this?'),
                SOURCES.map(s => h('option', { value: s, selected: c.src[ven] === s }, s)),
              ),
            ),
          ),
        ),
      );
    }
  }

  function newCount() {
    const c = C();
    if (
      !confirm(
        shared()
          ? "Start a new count for everyone? All phones' scans for this count are cleared."
          : 'Clear all scans on this device, including added phones?',
      )
    )
      return;
    c.raw = {};
    c.merged = [];
    c.last = null;
    c.n = 0;
    c.done = [];
    if (shared()) {
      const sc = SC();
      sc.round = Math.random().toString(36).slice(2, 10);
      sc.devices = {};
      c.round = sc.round;
    }
    A.save();
    toast('Count cleared');
    A.route();
  }
  function ownReview(counts, unknown, tb, diffs, missing, counted) {
    const c = C(),
      n = diffs.filter(([k]) => counts[k]).length;
    return h(
      'div',
      { class: 'card owncount' },
      h('h2', null, 'Check the differences'),
      !counted
        ? h('p', { class: 'muted' }, 'Count something first. Then this compares it with your stock list.')
        : h(
            'p',
            null,
            (n
              ? n + (n === 1 ? ' count is' : ' counts are') + ' different from your stock list. '
              : 'What you counted matches your stock list. ') +
              (missing.length
                ? missing.length + ' on the list ' + (missing.length === 1 ? 'was' : 'were') + ' not counted.'
                : ''),
          ),
      counted && diffs.length
        ? h(
            'div',
            { class: 'tablewrap', tabindex: '0', role: 'region', 'aria-label': 'Differences' },
            h(
              'table',
              { class: 't' },
              h(
                'thead',
                null,
                h('tr', null, ...['Item', 'Stock list', 'Counted', 'Change'].map(t => h('th', null, t))),
              ),
              tb,
            ),
          )
        : null,
      canOwn()
        ? h(
            'label',
            { class: 'checkrow' },
            h('input', {
              type: 'checkbox',
              checked: c.zeroMissing,
              onchange: e => {
                c.zeroMissing = e.target.checked;
                A.save();
              },
            }),
            'Set anything nobody counted to 0 (only after counting the whole store)',
          )
        : h(
            'p',
            { class: 'msg small' },
            'Your count is saved. A store manager or the owner updates the stock list from it.',
          ),
      h(
        'div',
        { class: 'row' },
        canOwn()
          ? h(
              'button',
              { class: 'btn', type: 'button', disabled: !counted, onclick: () => ownUpdate(c.zeroMissing) },
              'Update my stock list',
            )
          : null,
        h('button', { class: 'btn quiet sm', type: 'button', onclick: newCount }, 'Start a new count (clears scans)'),
      ),
      Object.keys(unknown).length
        ? h('p', { class: 'small' }, 'Codes not on your stock list: ' + Object.keys(unknown).slice(0, 10).join(', '))
        : null,
      logEl(),
    );
  }

  // ---------- scan-in day (the count as an onboarding ritual) ----------
  // Sections and their "learn while you scan" notes live in S().scans.plan (shared, written by managers).
  // Each phone keeps its own finished sections in c.done and publishes them with its scans, so two people
  // finishing sections at the same moment never overwrite each other.
  const DEFAULT_SECTIONS = [
    [
      'Front table and new releases',
      'What we feature and why. Notice which books have the most copies: those are the bets.',
    ],
    ['Manga', 'Shelved by publisher, then series, then volume number. Gaps in a series are the reorder list.'],
    ['Graphic novels and comics', 'Notice which series have volume 1 in stock. New readers always start there.'],
    [
      'Kids and young adult',
      'Picture books, early readers, middle grade, teen. Parents ask by age, so learn the age bands.',
    ],
    ['Fiction', 'By author last name. Notice the authors with a whole run of books: regulars ask for them by name.'],
    ['Mystery, sci-fi and fantasy', 'By author. Series order matters here, the same as manga.'],
    [
      'Nonfiction sections',
      'History, local and Wisconsin, nature, faith, self-help. Learn which shelf answers which question.',
    ],
    [
      'Gifts and non-book items',
      'Most have no barcode: use "Find it by name" and tap +1. Notice what is priced where.',
    ],
    [
      'Back stock and holds',
      'Extra copies and customer holds. Holds get counted too: they are still ours until picked up.',
    ],
    [
      'Used books (stickered)',
      'Only books with a used sticker. Unstickered used books are not in Shopify yet: leave them.',
    ],
  ];
  // k09, k11 (Jan 1 2027): a game shop and a café were told to count Manga and Fiction. Each kind starts with its own.
  const HOLDS = [
    'Back stock and holds',
    'Extra stock and customer holds. Holds get counted too: they are still ours until picked up.',
  ];
  const SECTIONS = {
    games: [
      ['Board games', 'Count sealed boxes only. Demo copies have their own section.'],
      ['Sealed cards', 'Booster boxes, packs and decks. Count packs as packs and boxes as boxes.'],
      ['Singles case', 'Count by binder or tray. Two people together is best: small and costly.'],
      ['Miniatures and paints', 'By brand, then line. Gaps in the paint rack are the reorder list.'],
      ['Role-playing books and dice', 'By game system. Notice which systems have the starter set in stock.'],
      ['Accessories', 'Sleeves, deck boxes, playmats. They sell with everything else.'],
      ['Demo library', 'Open games people play here. Not for sale, so keep them out of the count to sell.'],
      HOLDS,
    ],
    food: [
      ['Dry goods', 'Coffee, flour, sugar, syrups. Oldest in front. Count part bags as part bags.'],
      ['Fridge', 'Milk and food. Check each date label while you count.'],
      ['Freezer', 'Count with the door shut between shelves, so it stays cold.'],
      ['Cups, lids and paper goods', 'Count full sleeves. Notice which size runs out first.'],
      ['Cleaning supplies', 'Keep them away from food. Note what is low.'],
      ['Things we sell off the shelf', 'Bags of beans, mugs, bottled drinks.'],
    ],
    retail: [
      ['Front tables and window', 'What we feature and why. Notice what has the most on hand: those are the bets.'],
      ['Main shelves', 'Left to right, top to bottom. Gaps are the reorder list.'],
      ['By the register', 'Small things people add at the end.'],
      ['Locked case', 'Small and costly: count with a second person.'],
      HOLDS,
    ],
    services: [
      ['Supplies we use', 'What the work uses up. Note what is low.'],
      ['Products we sell', 'Anything with a price on it.'],
      ['Back stock', 'Unopened boxes.'],
    ],
  };
  const kindSections = () => {
    const w = A.words();
    return w.isBook ? DEFAULT_SECTIONS : SECTIONS[A.site().type] || SECTIONS[w.kind] || SECTIONS.retail;
  };
  const namesOf = L => L.map(x => (Array.isArray(x) ? x[0] : x.n)).join('|');
  function plan() {
    const sc = SC(),
      fill = () => (sc.plan = { sections: kindSections().map(([n, tip]) => ({ n, tip })) });
    if (!sc.plan || !Array.isArray(sc.plan.sections)) return fill();
    // The bookstore list saved before the kind was picked, never edited: this kind's list takes its place.
    if (!A.words().isBook && namesOf(sc.plan.sections) === namesOf(DEFAULT_SECTIONS) && !Object.keys(doneMap()).length)
      return fill();
    return sc.plan;
  }
  function doneMap() {
    const out = {};
    const add = d =>
      (d.done || []).forEach(x => {
        if (x && x.n) out[x.n] = x;
      });
    if (shared()) Object.values(SC().devices).forEach(add);
    else add(C());
    return out;
  }
  function scanDay(v, c, isMgr) {
    const p = plan(),
      done = doneMap(),
      secs = p.sections,
      left = secs.filter(x => !done[x.n]),
      cur = secs.find(x => x.n === c.area);
    const startN = () => Object.values(c.raw).reduce((a, b) => a + b, 0);
    const choose = x => {
      c.area = x.n;
      c.secStart = startN();
      c.secAt = Date.now();
      publish();
      A.save();
      A.route();
    };
    const card = h(
      'details',
      { class: 'card', open: !!cur || left.length > 0 },
      h(
        'summary',
        null,
        h('b', null, 'Scan-in day: learn the store by counting it'),
        ' · ' + Object.keys(done).length + ' of ' + secs.length + ' sections done',
      ),
      h(
        'p',
        { class: 'small muted' },
        say(
          'New on the team? Counting the store is how you learn it. Take the next section, read the note, scan every copy shelf by shelf, then tell us one thing you noticed. By the end you will know where everything lives.',
        ),
      ),
    );
    if (cur && !done[cur.n]) {
      const note = h('textarea', {
        rows: '2',
        maxlength: '300',
        placeholder: A.words().isBook
          ? 'e.g. Volume 3 of Spy x Family is missing; three cookbooks were in fiction'
          : 'e.g. two were on the wrong shelf; one box was open',
        'aria-label': 'One thing you noticed',
      });
      const n = startN() - (c.secStart || 0);
      card.append(
        h(
          'div',
          { class: 'item' },
          h('b', null, 'Now scanning: ' + cur.n),
          cur.tip ? h('p', null, cur.tip) : null,
          h(
            'ul',
            { class: 'small' },
            h('li', null, 'Go left to right, top shelf to bottom, the way people read.'),
            h('li', null, "Anything in the wrong section: put it on the cart, don't scan it here."),
            h(
              'li',
              null,
              'A beep means it counted. A low buzz means it is not ' +
                (CAT && CAT.own ? 'on your stock list' : 'in Shopify') +
                ': set it aside.',
            ),
          ),
          h('p', { class: 'small muted' }, n.toLocaleString() + ' scanned in this section so far.'),
          h('label', { class: 'f' }, 'One thing you noticed (optional)', note),
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                class: 'btn',
                type: 'button',
                onclick: () => {
                  c.done = (c.done || [])
                    .filter(x => x.n !== cur.n)
                    .concat([
                      {
                        n: cur.n,
                        who: A.me(),
                        items: startN() - (c.secStart || 0),
                        min: c.secAt ? Math.round((Date.now() - c.secAt) / 60000) : null,
                        note: note.value.trim(),
                        at: new Date().toISOString(),
                      },
                    ]);
                  c.area = '';
                  publish();
                  A.save();
                  toast(cur.n + ' done. Thank you!');
                  A.route();
                },
              },
              'This section is done',
            ),
            h(
              'button',
              {
                class: 'btn quiet sm',
                type: 'button',
                onclick: () => {
                  c.area = '';
                  A.save();
                  A.route();
                },
              },
              'Pick a different one',
            ),
          ),
        ),
      );
    } else if (left.length) {
      card.append(
        h('p', null, 'Pick a section nobody has done yet:'),
        h(
          'div',
          { class: 'row' },
          left.map(x => h('button', { class: 'btn ghost sm', type: 'button', onclick: () => choose(x) }, x.n)),
        ),
      );
    } else
      card.append(
        h(
          'p',
          { class: 'msg' },
          'Every section is counted. A manager can now check the differences below and update ' +
            (CAT && CAT.own ? 'your stock list.' : 'Shopify.'),
        ),
      );
    const fin = secs.filter(x => done[x.n]);
    if (fin.length)
      card.append(
        h(
          'ul',
          { class: 'small' },
          fin.map(x => {
            const d = done[x.n];
            return h(
              'li',
              null,
              '✓ ' +
                x.n +
                ' · ' +
                (d.who || 'Someone') +
                ' · ' +
                (d.items || 0).toLocaleString() +
                ' scanned' +
                (d.min ? ' in ' + d.min + ' min' : '') +
                (isMgr && d.note ? ' · "' + d.note + '"' : ''),
            );
          }),
        ),
      );
    if (isMgr) {
      const ta = h(
        'textarea',
        { rows: '8', 'aria-label': 'Sections, one per line' },
        secs.map(x => x.n + (x.tip ? ' | ' + x.tip : '')).join('\n'),
      );
      card.append(
        h(
          'details',
          null,
          h('summary', { class: 'small' }, 'Change the sections and notes (managers)'),
          h(
            'p',
            { class: 'small muted' },
            'One section per line, in the order you want them counted. After a | write what a new person should learn while scanning it.',
          ),
          ta,
          h(
            'button',
            {
              class: 'btn sm',
              type: 'button',
              onclick: () => {
                const rows = ta.value
                  .split('\n')
                  .map(l => l.split('|'))
                  .map(([n, ...t]) => ({
                    n: String(n || '')
                      .trim()
                      .slice(0, 40),
                    tip: t.join('|').trim().slice(0, 300),
                  }))
                  .filter(x => x.n);
                if (!rows.length) return toast('Add at least one section');
                SC().plan = { sections: rows };
                A.save();
                toast('Sections saved');
                A.route();
              },
            },
            'Save sections',
          ),
        ),
      );
    }
    v.append(card);
  }

  A.countCatalog = async () => {
    await loadCat();
    if (!CAT.own && !Object.keys(CAT.items).length) await fetchCat().catch(() => {});
    return CAT;
  }; // used by Receiving
  A.normCode = norm;
  A.register({
    id: 'count',
    name: 'Stock count and Shopify sync',
    what: "Scan everything you have, compare with Shopify, set the real counts (missing items to 0) with a Shopify import file, and record where you buy each vendor's products.",
    tiers: ['lead', 'manager', 'owner'],
    views: { count: { t: 'Stock count', ic: '🔎', render: count } },
  });
  window.SSCount = { parseCsv, loadProducts, loadInventory, scan, norm };
})();
